import { useEffect, useMemo, useRef, useState } from 'react';
import { findProduct, type Product } from '../shared/catalog';
import { formatPrice } from './i18n';
import { useStore } from './store';
import { haptic, nativeMainButton, useBackButton, useMainButton } from './lib/telegram';
import { IconBag, IconGrid, IconHeart, IconInfo } from './components/Icons';
import { Home } from './screens/Home';
import { ProductSheet } from './screens/ProductSheet';
import { Cart } from './screens/Cart';
import { Checkout, type CheckoutHandle } from './screens/Checkout';
import { Success } from './screens/Success';
import { Info } from './screens/Info';
import { Favorites } from './screens/Favorites';

export type Tab = 'home' | 'favs' | 'cart' | 'info';
type Screen = { name: 'tabs' } | { name: 'checkout' } | { name: 'success'; orderId: string; total: number };

export default function App() {
  const s = useStore();
  const { t, lang } = s;
  const [tab, setTab] = useState<Tab>('home');
  const [screen, setScreen] = useState<Screen>({ name: 'tabs' });
  const [sheet, setSheet] = useState<{ id: string; color?: string } | null>(null);
  const [sheetSel, setSheetSel] = useState<{ size: string | null; color: string; qty: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const checkoutRef = useRef<CheckoutHandle>(null);
  const toastTimer = useRef<number>();

  const product = sheet ? findProduct(sheet.id) : undefined;

  const showToast = (m: string) => {
    setToast(m);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1800);
  };

  const go = (next: Tab) => {
    if (next !== tab) haptic.select();
    setTab(next);
    setScreen({ name: 'tabs' });
    window.scrollTo({ top: 0 });
  };

  const openProduct = (p: Product, color?: string) => {
    haptic.tap();
    setSheet({ id: p.id, color });
  };

  const addFromSheet = () => {
    if (!product || !sheetSel) return;
    if (!sheetSel.size) {
      haptic.error();
      document.querySelector('.sizes')?.classList.remove('shake');
      void (document.querySelector('.sizes') as HTMLElement | null)?.offsetWidth;
      document.querySelector('.sizes')?.classList.add('shake');
      return;
    }
    s.add(product.id, sheetSel.size, sheetSel.color, sheetSel.qty);
    haptic.success();
    setSheet(null);
    showToast(t.added);
  };

  // Telegram "Orqaga" tugmasi
  const back = sheet
    ? () => setSheet(null)
    : screen.name === 'checkout'
      ? () => setScreen({ name: 'tabs' })
      : screen.name === 'success'
        ? () => go('home')
        : tab !== 'home'
          ? () => go('home')
          : null;
  useBackButton(back);

  // Telegram'ning pastki asosiy tugmasi (MainButton) — har bir ekran uchun
  const sheetSize = sheetSel?.size;
  const mb = useMemo(() => {
    if (sheet && product && sheetSel)
      return { text: `${t.addToCart} · ${formatPrice(product.price * sheetSel.qty, lang)}`, visible: true, onClick: addFromSheet, active: true };
    if (screen.name === 'checkout')
      return { text: submitting ? t.sending : t.confirm(formatPrice(s.total, lang)), visible: true, onClick: () => checkoutRef.current?.submit(), progress: submitting };
    if (screen.name === 'success') return { text: t.continueShopping, visible: true, onClick: () => go('home') };
    if (tab === 'cart' && s.count > 0)
      return { text: `${t.checkout} · ${formatPrice(s.total, lang)}`, visible: true, onClick: () => { haptic.medium(); setScreen({ name: 'checkout' }); window.scrollTo({ top: 0 }); } };
    return { text: '', visible: false, onClick: () => {} };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet, product, sheetSel?.qty, sheetSize, sheetSel?.color, screen, tab, s.count, s.total, lang, submitting]);
  useMainButton(mb);

  useEffect(() => {
    document.body.classList.toggle('lock', !!sheet);
  }, [sheet]);

  const showTabs = screen.name === 'tabs';

  return (
    <div className={`app ${showTabs ? 'with-tabs' : ''} ${mb.visible && !nativeMainButton ? 'with-fallback' : ''}`}>
      {screen.name === 'tabs' && tab === 'home' && <Home onOpen={openProduct} />}
      {screen.name === 'tabs' && tab === 'favs' && <Favorites onOpen={openProduct} onBrowse={() => go('home')} />}
      {screen.name === 'tabs' && tab === 'cart' && <Cart onOpen={openProduct} onBrowse={() => go('home')} />}
      {screen.name === 'tabs' && tab === 'info' && <Info />}
      {screen.name === 'checkout' && (
        <Checkout
          ref={checkoutRef}
          onSubmitting={setSubmitting}
          onDone={(orderId, total) => {
            setScreen({ name: 'success', orderId, total });
            window.scrollTo({ top: 0 });
          }}
        />
      )}
      {screen.name === 'success' && <Success orderId={screen.orderId} total={screen.total} />}

      {showTabs && (
        <nav className="tabbar">
          {([
            ['home', t.tabHome, <IconGrid key="i" />],
            ['favs', t.tabFav, <IconHeart key="i" />],
            ['cart', t.tabCart, <IconBag key="i" />],
            ['info', t.tabInfo, <IconInfo key="i" />],
          ] as const).map(([id, label, icon]) => (
            <button key={id} className={`tab ${tab === id ? 'on' : ''}`} onClick={() => go(id)}>
              <span className="tab-ic">
                {icon}
                {id === 'cart' && s.count > 0 && <span className="badge-count">{s.count > 99 ? '99+' : s.count}</span>}
                {id === 'favs' && s.favs.length > 0 && <span className="badge-dot" />}
              </span>
              <span className="tab-lb">{label}</span>
            </button>
          ))}
        </nav>
      )}

      {product && (
        <ProductSheet
          key={product.id}
          product={product}
          initialColor={sheet?.color}
          onChange={setSheetSel}
          onClose={() => setSheet(null)}
        />
      )}

      {/* Telegram'dan tashqarida ochilganda o'rniga ilovaning o'z tugmasi */}
      {!nativeMainButton && mb.visible && (
        <div className={`fallback-mb ${sheet ? 'over-sheet' : ''}`}>
          <button className="btn-primary" disabled={submitting} onClick={mb.onClick}>{mb.text}</button>
        </div>
      )}

      <div className={`toast ${toast ? 'show' : ''}`} onClick={() => { setToast(null); go('cart'); }}>
        <span className="toast-ic">✓</span>
        <span>{toast}</span>
        <b>{t.goCart}</b>
      </div>
    </div>
  );
}
