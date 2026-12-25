import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DeskHeader } from './components/DeskHeader';
import { Icon, type IconName } from './components/Icons';
import { Spinner, ToastHost } from './components/ui';
import { useT } from './i18n';
import { navigate, type StackEntry, type Tab, useNav } from './lib/router';
import { useWide } from './lib/wide';
import { haptic, onSystemSchemeChange, setChromeColors, startParam, systemScheme, useBackHandler, useSettingsButton } from './lib/telegram';
import { Cart } from './screens/Cart';
import { Catalog } from './screens/Catalog';
import { Checkout } from './screens/Checkout';
import { Favorites } from './screens/Favorites';
import { Home } from './screens/Home';
import { OrderDetail, Orders } from './screens/Orders';
import { ProductScreen } from './screens/Product';
import { SaleScreen } from './screens/Sale';
import { About, Profile } from './screens/Profile';
import { Success } from './screens/Success';
import { getState, refreshCatalogIfStale, type ThemePref, useStore } from './store';

const AdminApp = lazy(() => import('./admin/Admin'));

const BG = { light: '#f6f4f0', dark: '#0f0f10' } as const;

export function applyTheme(pref: ThemePref) {
  const scheme = pref === 'auto' ? systemScheme() : pref;
  const root = document.documentElement;
  root.dataset.theme = scheme;
  root.style.colorScheme = scheme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BG[scheme]);
  setChromeColors(BG[scheme]);
}

/** Bot yuborgan tugma yoki havola orqali kerakli ekranni ochadi. */
let booted = false;

function openDeepLink() {
  const sp = new URLSearchParams(window.location.search);
  const sp2 = startParam;
  // ulashish sahifalari: /p/<mahsulot>, /s/<aksiya> (Google, Instagram, WhatsApp havolalari)
  const path = /^\/(p|s)\/([^/?#]{1,80})\/?$/.exec(window.location.pathname);
  const fromPath = (k: 'p' | 's') => (path?.[1] === k ? decodeURIComponent(path[2]) : '');
  const product = sp.get('p') || fromPath('p') || (sp2.startsWith('p_') ? sp2.slice(2) : '');
  const sale = sp.get('s') || fromPath('s') || (sp2.startsWith('s_') ? sp2.slice(2) : '');
  const order = sp.get('o') || (sp2.startsWith('o_') ? sp2.slice(2) : '');
  if (product) navigate.push({ name: 'product', id: product });
  else if (sale) navigate.push({ name: 'sale', id: sale });
  else if (order) navigate.push({ name: 'order', id: order, ...(sp.get('rate') === '1' ? { rate: true } : {}) });
  else if (sp.get('tab') === 'orders' || sp2 === 'orders') navigate.push({ name: 'orders' });
  else if (sp.get('admin') === '1' || sp2 === 'admin')
    navigate.push({ name: 'admin', ...(sp.get('ao') ? { order: sp.get('ao')! } : {}), ...(sp.get('ar') === '1' ? { reviews: true } : {}), ...(sp.get('ac') === '1' ? { channel: true } : {}), ...(/^[\w-]{1,20}$/.test(sp.get('ax') || '') ? { excel: sp.get('ax')! } : {}) });
  else if (sp2.startsWith('c_')) navigate.catalog({ category: sp2.slice(2) });
  else if (sp2 === 'sale' || sp2 === 'new') navigate.catalog({ collection: sp2 });
}

function route(e: StackEntry) {
  switch (e.name) {
    case 'product':
      return <ProductScreen id={e.id} color={e.color} />;
    case 'checkout':
      return <Checkout />;
    case 'success':
      return <Success id={e.id} paid={e.paid} tg={e.tg} />;
    case 'orders':
      return <Orders />;
    case 'order':
      return <OrderDetail id={e.id} rate={e.rate} />;
    case 'about':
      return <About />;
    case 'sale':
      return <SaleScreen id={e.id} />;
    case 'admin':
      return (
        <Suspense fallback={<div className="center-fill"><Spinner size={28} /></div>}>
          <AdminApp order={e.order} reviews={e.reviews} channel={e.channel} excel={e.excel} />
        </Suspense>
      );
  }
}

function TabBar() {
  const nav = useNav();
  const t = useT();
  const cartCount = useStore((s) => s.cart.reduce((n, l) => n + l.qty, 0));
  const items: { tab: Tab; icon: IconName; label: string; badge?: number }[] = [
    { tab: 'home', icon: 'home', label: t.tab_home },
    { tab: 'catalog', icon: 'grid', label: t.tab_catalog },
    { tab: 'favs', icon: 'heart', label: t.tab_favs },
    { tab: 'cart', icon: 'bag', label: t.tab_cart, badge: cartCount },
    { tab: 'profile', icon: 'user', label: t.tab_profile },
  ];
  return (
    <nav className="tabbar" aria-label="Menu">
      {items.map((i) => {
        const active = nav.tab === i.tab;
        return (
          <button
            key={i.tab}
            type="button"
            className={`tabbar-item ${active ? 'is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={() => {
              haptic.select();
              navigate.tab(i.tab);
            }}
          >
            <span className="tabbar-icon">
              <Icon name={i.icon} size={24} stroke={active ? 2 : 1.7} fill={active && i.icon === 'heart'} />
              {!!i.badge && (
                <span className="tabbar-badge" key={i.badge}>
                  {i.badge > 99 ? '99+' : i.badge}
                </span>
              )}
            </span>
            <span className="tabbar-label">{i.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

function StackView() {
  const nav = useNav();
  const [leaving, setLeaving] = useState<StackEntry[]>([]);
  const prev = useRef(nav.stack);

  useLayoutEffect(() => {
    const removed = prev.current.filter((e) => !nav.stack.some((s) => s.key === e.key));
    prev.current = nav.stack;
    if (!removed.length || nav.op === 'replace') return;
    setLeaving((l) => [...l, ...removed]);
    setTimeout(() => setLeaving((l) => l.filter((e) => !removed.includes(e))), 300);
  }, [nav.stack, nav.op]);

  const items = [...nav.stack.map((e) => ({ e, out: false })), ...leaving.map((e) => ({ e, out: true }))];
  return (
    <>
      {items.map(({ e, out }, i) => (
        <div
          key={e.key}
          className={`layer ${out ? 'is-leaving' : ''} ${!out && i === nav.stack.length - 1 ? 'is-top' : ''}`}
          style={{ zIndex: 20 + i }}
          aria-hidden={out || i !== nav.stack.length - 1}
        >
          {route(e)}
        </div>
      ))}
    </>
  );
}

const TABS: Tab[] = ['home', 'catalog', 'favs', 'cart', 'profile'];
const TAB_VIEW: Record<Tab, () => JSX.Element> = { home: Home, catalog: Catalog, favs: Favorites, cart: Cart, profile: Profile };

export default function App() {
  const nav = useNav();
  const theme = useStore((s) => s.theme);
  const lang = useStore((s) => s.lang);
  const [visited, setVisited] = useState<Set<Tab>>(() => new Set(['home']));
  const wide = useWide();

  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    if (!visited.has(nav.tab)) setVisited(new Set([...visited, nav.tab]));
  }, [nav.tab]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // StrictMode (dev) effektlarni ikki marta ishga tushiradi — bir martalik ishlar faqat bir marta bajarilsin
    if (!booted) {
      booted = true;
      onSystemSchemeChange(() => applyTheme(getState().theme));
      openDeepLink();
    }
    const onVis = () => !document.hidden && refreshCatalogIfStale();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useBackHandler(nav.stack.length ? navigate.pop : null);
  useSettingsButton(() => navigate.tab('profile'));

  return (
    <div className="app">
      <main className="tabs">
        {TABS.map((tab) => {
          if (!visited.has(tab) && nav.tab !== tab) return null;
          const View = TAB_VIEW[tab];
          return (
            <div key={tab} className={`tab-view ${nav.tab === tab ? 'is-active' : ''}`} aria-hidden={nav.tab !== tab}>
              <View />
            </div>
          );
        })}
      </main>
      {wide ? <DeskHeader /> : <TabBar />}
      <StackView />
      <ToastHost />
    </div>
  );
}
