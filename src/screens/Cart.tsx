import { useEffect, useMemo, useState } from 'react';
import { formatSum, pick } from '../../shared/shop';
import { Icon } from '../components/Icons';
import { ProductMedia } from '../components/Media';
import { Screen } from '../components/Screen';
import { Button, Empty, Price, Stepper } from '../components/ui';
import { errorText, useT } from '../i18n';
import { ApiError, api } from '../lib/api';
import { navigate } from '../lib/router';
import { useWide } from '../lib/wide';
import { confirmDialog, haptic } from '../lib/telegram';
import { type CartRow, cartRows, clearCart, promoDiscount, rowsSubtotal, setLineQty, setState, toast, useStore } from '../store';

function CartLineView({ r }: { r: CartRow }) {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const p = r.product;
  const open = () => p && navigate.push({ name: 'product', id: p.id, color: r.color });
  return (
    <div className={`cart-line ${r.ok ? '' : 'is-bad'}`}>
      <button type="button" className="cart-thumb" onClick={open} aria-label={p ? pick(p.name, lang) : ''}>
        {p ? <ProductMedia product={p} color={r.color} /> : <span className="thumb-missing"><Icon name="image" /></span>}
      </button>
      <div className="cart-info">
        <button type="button" className="cart-name" onClick={open}>
          {p ? pick(p.name, lang) : t.not_available}
        </button>
        <div className="cart-meta">
          {r.colorObj && (
            <>
              <i style={{ background: r.colorObj.hex }} />
              {pick(r.colorObj.name, lang)}
              {r.size ? ' · ' : ''}
            </>
          )}
          {r.size}
        </div>
        {!r.ok && <div className="cart-warn">{t.out_of_stock}</div>}
        <div className="cart-bottom">
          {p && r.ok ? <Price price={p.price * r.qty} old={p.oldPrice ? p.oldPrice * r.qty : null} lang={lang} size="sm" /> : <span />}
          {r.ok ? (
            <Stepper value={r.qty} onChange={(v) => setLineQty(r.key, v)} />
          ) : (
            <Button variant="ghost" size="sm" icon="trash" onClick={() => setLineQty(r.key, 0)}>
              {t.remove}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function PromoBox({ subtotal, discount }: { subtotal: number; discount: number }) {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const promo = useStore((s) => s.promo);
  const cart = useStore((s) => s.cart);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const promoError = (e: unknown) => {
    const c = e instanceof ApiError ? e.code : 'network';
    return c === 'min' ? t.promo_min(formatSum(Number((e as ApiError).data?.minTotal) || 0, lang)) : errorText(t, c);
  };

  // Savat o'zgarganda promo-kod hali amal qilishini tekshirib turamiz
  useEffect(() => {
    if (!promo || !subtotal) return;
    const timer = setTimeout(async () => {
      try {
        await api('/api/app?r=promo', { body: { code: promo.code, items: cart } });
      } catch (e) {
        if (e instanceof ApiError && ['invalid', 'expired', 'used', 'min'].includes(e.code)) {
          setState({ promo: null });
          setCode(promo.code);
          setOpen(true);
          setErr(promoError(e));
        }
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [subtotal, promo?.code]); // eslint-disable-line react-hooks/exhaustive-deps

  const apply = async () => {
    const c = code.trim().toUpperCase();
    if (!c) return;
    setBusy(true);
    setErr('');
    try {
      const r = await api<{ code: string; type: 'percent' | 'fixed'; value: number }>('/api/app?r=promo', { body: { code: c, items: cart } });
      setState({ promo: { code: r.code, type: r.type, value: r.value } });
      haptic.success();
      toast(t.promo_ok(r.code));
      setCode('');
      setOpen(false);
    } catch (e) {
      haptic.error();
      setErr(promoError(e));
    } finally {
      setBusy(false);
    }
  };

  if (promo) {
    return (
      <div className="promo-applied">
        <span className="promo-tag"><Icon name="tag" size={18} /></span>
        <span className="promo-main">
          <b>{promo.code}</b>
          <small>{promo.type === 'percent' ? `−${promo.value}%` : `−${formatSum(promo.value, lang)}`}</small>
        </span>
        <span className="promo-sum">−{formatSum(discount, lang)}</span>
        <button type="button" className="icon-btn" aria-label={t.remove} onClick={() => setState({ promo: null })}>
          <Icon name="x" size={18} />
        </button>
      </div>
    );
  }
  return (
    <div className={`promo ${open ? 'is-open' : ''}`}>
      {!open ? (
        <button type="button" className="promo-toggle" onClick={() => setOpen(true)}>
          <Icon name="tag" size={20} />
          <span>{t.promo}</span>
          <Icon name="plus" size={18} />
        </button>
      ) : (
        <div className="promo-form">
          <input
            autoFocus
            value={code}
            placeholder={t.promo_ph}
            autoCapitalize="characters"
            autoComplete="off"
            enterKeyHint="done"
            onChange={(e) => {
              setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''));
              setErr('');
            }}
            onKeyDown={(e) => e.key === 'Enter' && apply()}
          />
          <Button size="md" variant="primary" loading={busy} disabled={!code.trim()} onClick={apply}>
            {t.apply}
          </Button>
        </div>
      )}
      {err && <div className="field-err">{err}</div>}
    </div>
  );
}

export function Cart() {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const cart = useStore((s) => s.cart);
  const catalog = useStore((s) => s.catalog);
  const promo = useStore((s) => s.promo);
  const wide = useWide();
  const rows = useMemo(() => cartRows(cart, catalog), [cart, catalog]);
  const subtotal = rowsSubtotal(rows);
  const discount = promoDiscount(promo, subtotal);
  const count = rows.reduce((s, r) => (r.ok ? s + r.qty : s), 0);
  const invalid = rows.some((r) => !r.ok);
  const total = subtotal - discount;
  const st = catalog?.settings;
  const freeFrom = st?.delivery.freeFrom;
  const hasFee = !!st && ((st.delivery.city.enabled && !!st.delivery.city.fee) || (st.delivery.region.enabled && !!st.delivery.region.fee));

  const checkout = () => {
    if (invalid) {
      haptic.error();
      toast(t.unavailable_lines, { kind: 'error' });
      return;
    }
    navigate.push({ name: 'checkout' });
  };

  if (!cart.length) {
    return (
      <Screen tab="cart">
        <header className="page-head">
          <h1>{t.cart_title}</h1>
        </header>
        <Empty icon="bag" title={t.cart_empty} text={t.cart_empty_hint} action={<Button size="md" onClick={() => navigate.tab('catalog')}>{t.to_catalog}</Button>} />
      </Screen>
    );
  }

  const go = (
    <Button block onClick={checkout} disabled={!catalog || !count}>
      {t.checkout}
      <span className="btn-sub">{formatSum(total, lang)}</span>
    </Button>
  );

  return (
    <Screen tab="cart" className="cart" bar={wide ? undefined : go}>
      <header className="page-head">
        <h1>{t.cart_title}</h1>
        <span className="page-count">{count}</span>
        <button
          type="button"
          className="link-btn page-head-action"
          onClick={async () => {
            if (await confirmDialog(t.clear_confirm, t.clear_cart, true)) {
              clearCart();
              haptic.success();
            }
          }}
        >
          {t.clear_cart}
        </button>
      </header>

      <div className="split">
        <div className="split-main">
          {freeFrom != null && hasFee && subtotal > 0 && (
            <div className="free-bar">
              <div className="free-text">
                <Icon name="truck" size={18} />
                {total >= freeFrom ? t.free_ok : t.free_left(formatSum(freeFrom - total, lang))}
              </div>
              <div className="free-track">
                <i style={{ width: `${Math.min(100, (total / freeFrom) * 100)}%` }} />
              </div>
            </div>
          )}

          <div className="cart-lines">
            {rows.map((r) => (
              <CartLineView key={r.key} r={r} />
            ))}
          </div>
        </div>

        <aside className="pad split-side">
          <PromoBox subtotal={subtotal} discount={discount} />
          <div className="summary">
            <div className="sum-row">
              <span>{t.goods} ({count})</span>
              <span>{formatSum(subtotal, lang)}</span>
            </div>
            {discount > 0 && (
              <div className="sum-row is-discount">
                <span>{t.discount}</span>
                <span>−{formatSum(discount, lang)}</span>
              </div>
            )}
            <div className="sum-row is-muted">
              <span>{t.delivery}</span>
              <span>{t.delivery_next}</span>
            </div>
            <div className="sum-row is-total">
              <span>{t.total}</span>
              <span>{formatSum(total, lang)}</span>
            </div>
          </div>
          {wide && <div className="split-go">{go}</div>}
        </aside>
      </div>
    </Screen>
  );
}
