import { useCallback, useEffect, useRef, useState } from 'react';
import { formatSum, pick, REGIONS, STATUS_TEXT, variantText } from '../../shared/shop';
import { type MyReview, type Order, ORDER_FLOW, type OrderItem, type OrderStatus } from '../../shared/types';
import { Icon } from '../components/Icons';
import { LineThumb } from '../components/Media';
import { ReviewSheet, StarInput, Stars } from '../components/Reviews';
import { Screen } from '../components/Screen';
import { TgReceiptCard } from '../components/TgReceipt';
import { Button, Empty, Skeleton, Spinner, TopBar } from '../components/ui';
import { errorText, useT } from '../i18n';
import { ApiError, api } from '../lib/api';
import { formatDate } from '../lib/format';
import { navigate } from '../lib/router';
import { confirmDialog, haptic, inTelegram, openInvoice, openTgLink } from '../lib/telegram';
import { addToCart, toast, useStore } from '../store';

let ordersCache: Order[] | null = null;

export function StatusPill({ status }: { status: OrderStatus }) {
  const lang = useStore((s) => s.lang);
  return <span className={`status status--${status}`}>{pick(STATUS_TEXT[status], lang)}</span>;
}

export function Orders() {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const [orders, setOrders] = useState<Order[] | null>(ordersCache);
  const [err, setErr] = useState('');

  useEffect(() => {
    api<{ orders: Order[] }>('/api/app?r=orders')
      .then((r) => {
        ordersCache = r.orders;
        setOrders(r.orders);
      })
      .catch((e) => !ordersCache && setErr(e instanceof ApiError ? e.code : 'network'));
  }, []);

  return (
    <Screen className="orders">
      <TopBar title={t.orders_title} />
      {err && !orders ? (
        <Empty icon="receipt" title={t.orders_title} text={errorText(t, err)} />
      ) : !orders ? (
        <div className="pad stack">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="skel-order" />
          ))}
        </div>
      ) : !orders.length ? (
        <Empty icon="receipt" title={t.orders_empty} text={t.orders_empty_hint} action={<Button size="md" onClick={() => navigate.tab('catalog')}>{t.to_catalog}</Button>} />
      ) : (
        <div className="pad stack">
          {orders.map((o) => {
            const n = o.items.reduce((s, i) => s + i.qty, 0);
            const toRate = o.canReview && o.items.some((i) => !o.reviews?.[i.id]);
            return (
              <button
                key={o.id}
                type="button"
                className="order-card"
                onClick={() => {
                  haptic.tap();
                  navigate.push({ name: 'order', id: o.id });
                }}
              >
                <span className="order-top">
                  <b>#{o.id}</b>
                  <StatusPill status={o.status} />
                </span>
                <span className="order-date">{formatDate(o.createdAt, lang)}</span>
                <span className="order-thumbs">
                  {o.items.slice(0, 4).map((i, k) => (
                    <LineThumb key={k} image={i.image} art={i.art} hex={i.colorHex} />
                  ))}
                  {o.items.length > 4 && <span className="thumb thumb--more">+{o.items.length - 4}</span>}
                </span>
                <span className="order-bottom">
                  {toRate ? (
                    <span className="order-rate">
                      <Icon name="star" size={13} />
                      {t.rate_nudge}
                    </span>
                  ) : (
                    <span>{t.items_n(n)}</span>
                  )}
                  <b>{formatSum(o.total, lang)}</b>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </Screen>
  );
}

function Timeline({ o }: { o: Order }) {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const labels: Record<string, string> = { new: t.step_new, confirmed: t.step_confirmed, shipping: t.step_shipping, delivered: t.step_delivered };
  const idx = ORDER_FLOW.indexOf(o.status);
  return (
    <ol className="timeline">
      {ORDER_FLOW.map((st, i) => {
        const h = [...o.history].reverse().find((x) => x.status === st);
        const state = i < idx ? 'done' : i === idx ? 'current' : 'todo';
        return (
          <li key={st} className={`tl-step is-${state}`}>
            <span className="tl-dot">{i <= idx && <Icon name="check" size={13} stroke={3} />}</span>
            <span className="tl-text">
              <b>{labels[st]}</b>
              {h && i <= idx && <small>{formatDate(h.at, lang)}</small>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function OrderDetail({ id, rate }: { id: string; rate?: boolean }) {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const settings = useStore((s) => s.catalog?.settings);
  const catalog = useStore((s) => s.catalog);
  const [o, setO] = useState<Order | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [checking, setChecking] = useState(false);
  const [rating, setRating] = useState<{ item: OrderItem; initial?: number } | null>(null);
  const autoRate = useRef(!!rate);
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const r = await api<{ order: Order }>(`/api/app?r=order&id=${encodeURIComponent(id)}`);
      if (alive.current) setO(r.order);
      return r.order;
    } catch (e) {
      if (alive.current) setErr(e instanceof ApiError ? e.code : 'network');
      return null;
    }
  }, [id]);

  useEffect(() => {
    alive.current = true;
    void load();
    const onVis = () => !document.hidden && void load();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      alive.current = false;
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [load]);

  /** To'lovdan keyin bot to'lovni qayd qilguncha bir necha soniya kutamiz. */
  const waitPaid = async () => {
    setChecking(true);
    for (let i = 0; i < 12 && alive.current; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const x = await load();
      if (x && (x.paid || x.status !== 'pending_payment')) break;
    }
    if (alive.current) setChecking(false);
  };

  const action = async (a: 'pay' | 'cash' | 'cancel' | 'received' | 'not_received') => {
    if (!o) return;
    if (a === 'cancel' && !(await confirmDialog(t.cancel_confirm, t.cancel_yes, true))) return;
    if (a === 'received' && o.status === 'shipping' && !(await confirmDialog(t.receive_confirm, t.receive_confirm_yes))) return;
    if (a === 'not_received' && !(await confirmDialog(t.not_received_confirm, t.not_received_yes, true))) return;
    setBusy(a);
    try {
      const r = await api<{ order?: Order; invoiceUrl?: string }>('/api/app?r=order-action', { body: { id: o.id, action: a } });
      if (r.order) {
        setO(r.order);
        if (ordersCache) ordersCache = ordersCache.map((x) => (x.id === r.order!.id ? r.order! : x));
      }
      if (a === 'cancel') {
        haptic.success();
        toast(t.cancelled_ok);
      }
      if (a === 'received' || a === 'not_received') {
        haptic.success();
        toast(a === 'received' ? t.received_ok : t.issue_sent);
      }
      if (a === 'cash') haptic.success();
      if (r.invoiceUrl) {
        const st = await openInvoice(r.invoiceUrl);
        if (st === 'paid') void waitPaid();
        else if (st === 'failed') toast(t.pay_failed, { kind: 'error' });
      }
    } catch (e) {
      haptic.error();
      toast(errorText(t, e instanceof ApiError ? e.code : 'network'), { kind: 'error' });
      void load();
    } finally {
      setBusy('');
    }
  };

  /** Bitta mahsulotni bir marta baholash (bir xil mahsulot turli o'lchamda bo'lsa ham) */
  const rateItems = o ? o.items.filter((i, k) => o.items.findIndex((x) => x.id === i.id) === k) : [];
  const unrated = o?.canReview ? rateItems.filter((i) => !o.reviews?.[i.id]) : [];

  // botdagi "Baho qo'yish" tugmasidan: birinchi baholanmagan mahsulot oynasi o'zi ochiladi
  useEffect(() => {
    if (!autoRate.current || !o) return;
    autoRate.current = false;
    if (unrated.length) setRating({ item: unrated[0] });
  }, [o]); // eslint-disable-line react-hooks/exhaustive-deps

  const onReviewSaved = (productId: string, r: MyReview) => {
    if (!o) return;
    const next = { ...o, reviews: { ...o.reviews, [productId]: r } };
    setO(next);
    if (ordersCache) ordersCache = ordersCache.map((x) => (x.id === next.id ? next : x));
    setRating(null);
    // keyingi baholanmagan mahsulot — oyna yopilgach o'zi ochiladi
    const left = rateItems.filter((i) => i.id !== productId && !next.reviews[i.id]);
    if (left.length) setTimeout(() => alive.current && setRating({ item: left[0] }), 420);
  };

  const reorder = () => {
    if (!o || !catalog) return;
    const map = new Map(catalog.products.map((p) => [p.id, p]));
    let n = 0;
    for (const i of o.items) {
      const p = map.get(i.id);
      if (p && p.inStock && (p.sizes.length ? p.sizes.includes(i.size) : !i.size) && (p.colors.length ? p.colors.some((c) => c.id === i.color) : !i.color)) {
        addToCart(i.id, i.size, i.color, i.qty);
        n++;
      }
    }
    if (n) {
      haptic.success();
      toast(t.reorder_done);
      navigate.tab('cart');
    } else toast(t.err_out_of_stock, { kind: 'error' });
  };

  if (!o) {
    return (
      <Screen>
        <TopBar title={`#${id}`} />
        {err ? (
          <Empty icon="receipt" title={t.order_not_found} text={err === 'not_found' ? undefined : errorText(t, err)} />
        ) : (
          <div className="pad stack">
            <Skeleton className="skel-order" />
            <Skeleton className="skel-order" />
          </div>
        )}
      </Screen>
    );
  }

  const n = o.items.reduce((s, i) => s + i.qty, 0);
  const canCancel = !o.paid && (o.status === 'new' || o.status === 'pending_payment');
  const regionIdx = REGIONS.findIndex((r) => r.uz === o.delivery.region);
  const contact = settings?.telegram ? `https://t.me/${settings.telegram}` : '';

  return (
    <Screen className="order-detail">
      <TopBar title={`#${o.id}`} />

      <section className="card status-card">
        <div className="status-head">
          <StatusPill status={o.status} />
          <span className="order-date">{formatDate(o.createdAt, lang)}</span>
        </div>
        {o.status === 'pending_payment' ? (
          <div className="pay-wait">
            {checking ? (
              <p className="pay-checking"><Spinner size={18} /> {t.pay_checking}</p>
            ) : (
              <>
                <p>{t.pay_waiting_hint}</p>
                <div className="stack">
                  {settings?.payments.online && (
                    <Button block icon="card" loading={busy === 'pay'} onClick={() => action('pay')}>
                      {t.pay_online} · {formatSum(o.total, lang)}
                    </Button>
                  )}
                  {settings?.payments.cash && (
                    <Button block variant="secondary" icon="cash" loading={busy === 'cash'} onClick={() => action('cash')}>
                      {t.switch_cash}
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        ) : o.status === 'cancelled' ? (
          <p className="cancel-note">
            <Icon name="alert" size={18} />
            {formatDate(o.updatedAt, lang)}
          </p>
        ) : (
          <Timeline o={o} />
        )}

        {o.courier && (o.status === 'shipping' || o.status === 'delivered') && (
          <div className="courier-box">
            <span className="courier-icon">
              <Icon name="truck" size={20} />
            </span>
            <span className="courier-main">
              <small>{t.courier}</small>
              <b>{o.courier.name || o.courier.phone}</b>
              {o.courier.name && o.courier.phone && <span>{o.courier.phone}</span>}
              {o.courier.note && <span className="courier-note">{o.courier.note}</span>}
            </span>
            {o.courier.phone && (
              <a className="courier-call" href={`tel:${o.courier.phone.replace(/[^\d+]/g, '')}`} aria-label={t.call}>
                <Icon name="phone" size={19} />
              </a>
            )}
          </div>
        )}

        {o.received ? (
          <p className="receipt-done">
            <Icon name="check" size={16} stroke={2.6} />
            <span>
              {t.received_note} · {formatDate(o.received.at, lang)}
            </span>
          </p>
        ) : o.status === 'shipping' ? (
          <div className="receipt">
            <p>{t.receive_wait}</p>
            <Button block icon="check" loading={busy === 'received'} disabled={!!busy && busy !== 'received'} onClick={() => action('received')}>
              {t.receive_got}
            </Button>
          </div>
        ) : o.status === 'delivered' && o.receiveIssue ? (
          <div className="receipt is-issue">
            <p className="receipt-issue">
              <Icon name="alert" size={18} />
              <span>{t.issue_note}</span>
            </p>
            <Button block variant="secondary" icon="check" loading={busy === 'received'} disabled={!!busy && busy !== 'received'} onClick={() => action('received')}>
              {t.receive_got}
            </Button>
          </div>
        ) : o.status === 'delivered' ? (
          <div className="receipt">
            <b className="receipt-q">{t.receive_title}</b>
            <div className="receipt-btns">
              <Button size="md" icon="check" loading={busy === 'received'} disabled={!!busy && busy !== 'received'} onClick={() => action('received')}>
                {t.receive_yes}
              </Button>
              <Button size="md" variant="secondary" loading={busy === 'not_received'} disabled={!!busy && busy !== 'not_received'} onClick={() => action('not_received')}>
                {t.receive_no}
              </Button>
            </div>
          </div>
        ) : null}
      </section>

      {/* saytdagi (Telegram'siz) mijoz: chek va holat xabarlarini Telegram'da olish */}
      {!inTelegram && o.tgStart && o.status !== 'cancelled' && <TgReceiptCard start={o.tgStart} />}
      {!inTelegram && !o.tgStart && o.userId > 0 && (
        <p className="tg-linked">
          <Icon name="check" size={15} stroke={2.6} />
          <span>{t.tg_linked}</span>
        </p>
      )}

      <section className="card">
        <h3 className="card-title">
          {t.goods} <span className="muted">· {t.items_n(n)}</span>
        </h3>
        {unrated.length > 0 && (
          <div className="rate-hint">
            <Icon name="star" size={20} />
            <span>
              <b>{t.rate_items}</b>
              {t.rate_items_hint}
            </span>
          </div>
        )}
        <div className="mini-lines">
          {o.items.map((i, k) => {
            const mine = o.reviews?.[i.id];
            const first = o.items.findIndex((x) => x.id === i.id) === k;
            return (
              <div key={k}>
                <button type="button" className="mini-line" onClick={() => navigate.push({ name: 'product', id: i.id, color: i.color })}>
                  <LineThumb image={i.image} art={i.art} hex={i.colorHex} />
                  <span className="mini-main">
                    <b>{pick(i.name, lang)}</b>
                    <small>
                      {[variantText(i.colorName, i.size, lang), `${i.qty} ${t.qty_short}`].filter(Boolean).join(' · ')}
                    </small>
                  </span>
                  <span className="mini-sum">{formatSum(i.price * i.qty, lang)}</span>
                </button>
                {o.canReview && first && (
                  <div className="line-rate">
                    {mine ? (
                      <>
                        <span className="line-rate-done">
                          <Stars value={mine.rating} size={15} />
                          {t.rate_labels[mine.rating - 1]}
                        </span>
                        <button type="button" className="link-btn" onClick={() => setRating({ item: i })}>
                          {t.rate_edit}
                        </button>
                      </>
                    ) : (
                      <>
                        <StarInput value={0} size={24} label={t.rate_btn} onChange={(n) => setRating({ item: i, initial: n })} />
                        <button type="button" className="link-btn" onClick={() => setRating({ item: i })}>
                          {t.rate_btn}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="summary summary--flat">
          <div className="sum-row">
            <span>{t.goods}</span>
            <span>{formatSum(o.subtotal, lang)}</span>
          </div>
          {o.discount > 0 && (
            <div className="sum-row is-discount">
              <span>
                {t.discount}
                {o.promo ? ` · ${o.promo}` : ''}
              </span>
              <span>−{formatSum(o.discount, lang)}</span>
            </div>
          )}
          <div className="sum-row">
            <span>{t.delivery}</span>
            <span>{o.deliveryFee == null ? t.fee_operator : o.deliveryFee === 0 ? t.free : formatSum(o.deliveryFee, lang)}</span>
          </div>
          <div className="sum-row is-total">
            <span>{t.total}</span>
            <span>{formatSum(o.total, lang)}</span>
          </div>
        </div>
      </section>

      <section className="card info-card">
        <div className="info-row">
          <Icon name={o.delivery.method === 'city' ? 'truck' : 'box'} size={20} />
          <span>
            <b>
              {o.delivery.method === 'city' ? t.delivery_city : t.delivery_region}
              {o.delivery.region ? ` · ${regionIdx >= 0 ? pick(REGIONS[regionIdx], lang) : o.delivery.region}` : ''}
            </b>
            <small>{o.delivery.address}</small>
          </span>
        </div>
        <div className="info-row">
          <Icon name="user" size={20} />
          <span>
            <b>{o.customer.name}</b>
            <small>{o.customer.phone}</small>
          </span>
        </div>
        <div className="info-row">
          <Icon name={o.payMethod === 'online' ? 'card' : 'cash'} size={20} />
          <span>
            <b>{o.payMethod === 'online' ? settings?.payments.onlineLabel || t.pay_online : t.cash}</b>
            <small className={o.paid ? 'is-ok' : ''}>{o.paid ? t.paid : t.not_paid}</small>
          </span>
        </div>
        {o.comment && (
          <div className="info-row">
            <Icon name="edit" size={20} />
            <span>
              <b>{t.comment}</b>
              <small>{o.comment}</small>
            </span>
          </div>
        )}
      </section>

      <div className="pad stack">
        {(o.status === 'delivered' || o.status === 'cancelled') && (
          <Button block variant="secondary" icon="refresh" onClick={reorder}>
            {t.reorder}
          </Button>
        )}
        {contact && (
          <Button block variant="secondary" icon="send" onClick={() => openTgLink(contact)}>
            {t.contact_shop}
          </Button>
        )}
        {settings?.phone && (
          <a className="btn btn--secondary btn--lg btn--block" href={`tel:${settings.phone.replace(/[^\d+]/g, '')}`}>
            <Icon name="phone" size={20} />
            <span className="btn-label">{settings.phone}</span>
          </a>
        )}
        {canCancel && (
          <Button block variant="danger" loading={busy === 'cancel'} onClick={() => action('cancel')}>
            {t.cancel_order}
          </Button>
        )}
      </div>

      <ReviewSheet
        open={!!rating}
        onClose={() => setRating(null)}
        orderId={o.id}
        item={rating?.item || null}
        mine={rating ? o.reviews?.[rating.item.id] : undefined}
        initial={rating?.initial}
        onSaved={onReviewSaved}
      />
    </Screen>
  );
}
