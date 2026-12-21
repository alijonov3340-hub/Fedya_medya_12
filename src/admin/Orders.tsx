/**
 * Admin: buyurtmalar ro'yxati va bitta buyurtma sahifasi.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { NEXT_STATUS, pick, STATUS_TEXT } from '../../shared/shop';
import type { Order, OrderStatus } from '../../shared/types';
import { Icon } from '../components/Icons';
import { LineThumb } from '../components/Media';
import { Button, IconButton, Spinner } from '../components/ui';
import { formatDate } from '../lib/format';
import { confirmDialog, copyText, haptic, openTgLink } from '../lib/telegram';
import { toast } from '../store';
import { adminError, adminGet, adminPost, errorCode, loadStats, type OrderFilter, sum } from './data';
import { Card, EmptyBox, Page } from './kit';
import { useAdminNav } from './nav';

/* ---------------- buyurtma o'zgarganda ro'yxatni yangilash ---------------- */

const orderSubs = new Set<(o: Order) => void>();
function emitOrder(o: Order) {
  orderSubs.forEach((f) => f(o));
  void loadStats();
}

const FILTERS: { id: OrderFilter; label: string }[] = [
  { id: 'all', label: 'Hammasi' },
  { id: 'new', label: 'Yangi' },
  { id: 'active', label: 'Jarayonda' },
  { id: 'delivered', label: 'Yetkazilgan' },
  { id: 'cancelled', label: 'Bekor qilingan' },
  { id: 'unpaid', label: "To'lov kutilmoqda" },
];

export const StatusTag = ({ status }: { status: OrderStatus }) => <span className={`status status--${status}`}>{STATUS_TEXT[status].uz}</span>;

/** Serverda viloyat nomi o'zbekcha saqlanadi */
const regionName = (o: Order) => (o.delivery.method === 'city' ? 'Peshku' : o.delivery.region || 'Viloyat');

const itemsCount = (o: Order) => o.items.reduce((n, i) => n + i.qty, 0);

const payText = (o: Order) => (o.payMethod === 'online' ? (o.paid ? "Onlayn to'langan" : "Onlayn — to'lanmagan") : o.paid ? "Naqd — to'langan" : 'Naqd');

export function OrdersPage({ initial }: { initial?: OrderFilter }) {
  const nav = useAdminNav();
  const [filter, setFilter] = useState<OrderFilter>(initial || 'all');
  const [q, setQ] = useState('');
  const [list, setList] = useState<Order[] | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const req = useRef(0);

  const load = useCallback(
    async (append: boolean, current?: Order[] | null) => {
      const id = ++req.current;
      setBusy(true);
      setErr('');
      try {
        const before = append && current?.length ? current[current.length - 1].createdAt : undefined;
        const r = await adminGet<{ orders: Order[] }>('orders', { f: filter, q: q.trim(), before });
        if (id !== req.current) return;
        setList(append && current ? [...current, ...r.orders] : r.orders);
        setMore(r.orders.length >= 30);
      } catch (e) {
        if (id === req.current) setErr(adminError(e));
      } finally {
        if (id === req.current) setBusy(false);
      }
    },
    [filter, q],
  );

  useEffect(() => {
    const t = setTimeout(() => void load(false), q ? 350 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  useEffect(() => {
    const f = (o: Order) => setList((l) => l && l.map((x) => (x.id === o.id ? o : x)));
    orderSubs.add(f);
    const onVis = () => !document.hidden && void load(false);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      orderSubs.delete(f);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [load]);

  return (
    <Page title="Buyurtmalar" right={busy && list ? <span className="adm-topspin"><Spinner size={20} /></span> : <IconButton icon="refresh" label="Yangilash" onClick={() => void load(false)} />}>
      <div className="adm-search">
        <label className="search">
          <Icon name="search" size={20} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Raqam, ism yoki telefon" inputMode="search" />
          {q && (
            <button type="button" className="search-clear" aria-label="Tozalash" onClick={() => setQ('')}>
              <Icon name="x" size={16} />
            </button>
          )}
        </label>
      </div>
      <div className="chips">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`chip ${filter === f.id ? 'is-active' : ''}`}
            onClick={() => {
              haptic.select();
              setFilter(f.id);
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      {err && !list ? (
        <EmptyBox icon="alert" title="Yuklab bo'lmadi" text={err} action={<Button size="md" icon="refresh" onClick={() => void load(false)}>Qayta urinish</Button>} />
      ) : !list ? (
        <div className="adm-loading"><Spinner size={26} /></div>
      ) : !list.length ? (
        <EmptyBox icon="receipt" title={q ? 'Hech narsa topilmadi' : "Buyurtmalar yo'q"} text={q ? "Qidiruv so'zini o'zgartirib ko'ring." : 'Bu bo\'limda hozircha buyurtma yo\'q.'} />
      ) : (
        <div className={`adm-orders ${busy ? 'is-busy' : ''}`}>
          {list.map((o) => (
            <button key={o.id} type="button" className="adm-order" onClick={() => nav.push({ name: 'order', id: o.id })}>
              <span className="adm-order-head">
                <b>#{o.id}</b>
                <StatusTag status={o.status} />
              </span>
              <span className="adm-order-who">
                {o.customer.name} · {o.customer.phone}
              </span>
              <span className="adm-order-meta">
                <Icon name={o.delivery.method === 'city' ? 'truck' : 'box'} size={15} />
                {regionName(o)}
                <i />
                <Icon name={o.payMethod === 'online' ? 'card' : 'cash'} size={15} />
                {payText(o)}
              </span>
              <span className="adm-order-foot">
                <span className="adm-order-thumbs">
                  {o.items.slice(0, 4).map((it, i) => (
                    <LineThumb key={i} image={it.image} art={it.art} hex={it.colorHex} />
                  ))}
                  {o.items.length > 4 && <em>+{o.items.length - 4}</em>}
                </span>
                <span className="adm-order-sum">
                  <b>{sum(o.total)}</b>
                  <small>{formatDate(o.createdAt, 'uz')} · {itemsCount(o)} dona</small>
                </span>
              </span>
            </button>
          ))}
          {more && (
            <div className="pad">
              <Button block variant="secondary" loading={busy} onClick={() => void load(true, list)}>
                Yana yuklash
              </Button>
            </div>
          )}
        </div>
      )}
    </Page>
  );
}

/* ---------------- bitta buyurtma ---------------- */

const NEXT_LABEL: Partial<Record<OrderStatus, { text: string; icon: Parameters<typeof Icon>[0]['name'] }>> = {
  confirmed: { text: 'Qabul qilish', icon: 'check' },
  shipping: { text: "Yo'lga chiqarish", icon: 'truck' },
  delivered: { text: 'Yetkazildi', icon: 'box' },
};

const HISTORY_TEXT: Record<string, string> = { ...Object.fromEntries(Object.entries(STATUS_TEXT).map(([k, v]) => [k, v.uz])), paid: "To'landi", new: 'Buyurtma berildi' };

export function OrderPage({ id }: { id: string }) {
  const [o, setO] = useState<Order | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await adminGet<{ order: Order }>('order', { id });
      setO(r.order);
      setNote(r.order.note || '');
      setErr('');
    } catch (e) {
      setErr(adminError(e));
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (key: string, a: string, body: Record<string, unknown>, done: string) => {
    if (!o) return;
    setBusy(key);
    try {
      const r = await adminPost<{ order: Order }>(a, { id: o.id, ...body });
      setO(r.order);
      emitOrder(r.order);
      haptic.success();
      toast(done);
    } catch (e) {
      haptic.error();
      toast(adminError(e), { kind: 'error' });
      if (['changed', 'bad_transition'].includes(errorCode(e))) void load();
    } finally {
      setBusy('');
    }
  };

  if (!o) {
    return (
      <Page title={`#${id}`}>
        {err ? <EmptyBox icon="alert" title="Yuklab bo'lmadi" text={err} action={<Button size="md" icon="refresh" onClick={() => void load()}>Qayta urinish</Button>} /> : <div className="adm-loading"><Spinner size={26} /></div>}
      </Page>
    );
  }

  const next = NEXT_STATUS[o.status].filter((s) => s !== 'cancelled');
  const canCancel = NEXT_STATUS[o.status].includes('cancelled');
  const fwd = next[0];
  const phoneDigits = o.customer.phone.replace(/[^\d+]/g, '');
  const setStatus = (status: OrderStatus) => run(status, 'order.status', { status }, `Holat: ${STATUS_TEXT[status].uz}`);

  return (
    <Page
      title={`#${o.id}`}
      right={<IconButton icon="refresh" label="Yangilash" onClick={() => void load()} />}
      bar={
        fwd && NEXT_LABEL[fwd] ? (
          <Button block icon={NEXT_LABEL[fwd]!.icon} loading={busy === fwd} disabled={!!busy && busy !== fwd} onClick={() => void setStatus(fwd)}>
            {NEXT_LABEL[fwd]!.text}
          </Button>
        ) : undefined
      }
    >
      <div className="adm-ohead">
        <StatusTag status={o.status} />
        <span>{formatDate(o.createdAt, 'uz')}</span>
      </div>
      {fwd && <p className="adm-note-line">Holat o'zgarganda mijozga Telegram orqali xabar boradi.</p>}

      <Card title="Mijoz">
        <div className="adm-kv">
          <Icon name="user" size={19} />
          <span>
            <b>{o.customer.name}</b>
            <small>{o.customer.tgName && o.customer.tgName !== o.customer.name ? `Telegram: ${o.customer.tgName}` : 'Qabul qiluvchi'}</small>
          </span>
        </div>
        <div className="adm-kv">
          <Icon name="phone" size={19} />
          <span>
            <b>{o.customer.phone}</b>
            <small>Telefon</small>
          </span>
          <a className="adm-mini-btn" href={`tel:${phoneDigits}`}>
            Qo'ng'iroq
          </a>
          <button
            type="button"
            className="adm-icon-btn"
            aria-label="Nusxalash"
            onClick={async () => {
              if (await copyText(o.customer.phone)) toast('Nusxalandi');
            }}
          >
            <Icon name="copy" size={17} />
          </button>
        </div>
        {o.customer.username && (
          <div className="adm-kv">
            <Icon name="send" size={19} />
            <span>
              <b>@{o.customer.username}</b>
              <small>Telegram</small>
            </span>
            <button type="button" className="adm-mini-btn" onClick={() => openTgLink(`https://t.me/${o.customer.username}`)}>
              Yozish
            </button>
          </div>
        )}
      </Card>

      <Card title="Yetkazib berish">
        <div className="adm-kv">
          <Icon name={o.delivery.method === 'city' ? 'truck' : 'box'} size={19} />
          <span>
            <b>{o.delivery.method === 'city' ? "Peshku tumani bo'ylab (kuryer)" : `Viloyatga pochta · ${regionName(o)}`}</b>
            <small>{o.delivery.address}</small>
          </span>
          <button
            type="button"
            className="adm-icon-btn"
            aria-label="Manzilni nusxalash"
            onClick={async () => {
              if (await copyText(`${o.delivery.method === 'region' ? regionName(o) + ', ' : ''}${o.delivery.address}`)) toast('Nusxalandi');
            }}
          >
            <Icon name="copy" size={17} />
          </button>
        </div>
        {o.comment && (
          <div className="adm-kv">
            <Icon name="edit" size={19} />
            <span>
              <b>Mijoz izohi</b>
              <small className="adm-pre">{o.comment}</small>
            </span>
          </div>
        )}
      </Card>

      <Card title={`Mahsulotlar · ${itemsCount(o)} dona`}>
        <div className="mini-lines">
          {o.items.map((it, i) => (
            <div key={i} className="mini-line">
              <LineThumb image={it.image} art={it.art} hex={it.colorHex} />
              <span className="mini-main">
                <b>{pick(it.name, 'uz')}</b>
                <small>
                  {pick(it.colorName, 'uz')} · {it.size} · {it.qty} dona
                </small>
              </span>
              <span className="mini-sum">{sum(it.price * it.qty)}</span>
            </div>
          ))}
        </div>
        <div className="summary summary--flat">
          <div className="sum-row">
            <span>Mahsulotlar</span>
            <span>{sum(o.subtotal)}</span>
          </div>
          {o.discount > 0 && (
            <div className="sum-row is-discount">
              <span>Chegirma{o.promo ? ` · ${o.promo}` : ''}</span>
              <span>−{sum(o.discount)}</span>
            </div>
          )}
          <div className="sum-row">
            <span>Yetkazib berish</span>
            <span>{o.deliveryFee == null ? 'Kelishiladi' : o.deliveryFee === 0 ? 'Bepul' : sum(o.deliveryFee)}</span>
          </div>
          <div className="sum-row is-total">
            <span>Jami</span>
            <span>{sum(o.total)}</span>
          </div>
        </div>
      </Card>

      <Card title="To'lov">
        <div className="adm-kv">
          <Icon name={o.payMethod === 'online' ? 'card' : 'cash'} size={19} />
          <span>
            <b>{o.payMethod === 'online' ? "Onlayn (Click / Payme)" : 'Naqd pul'}</b>
            <small className={o.paid ? 'adm-ok' : ''}>{o.paid ? `To'langan${o.payment?.paidAt ? ' · ' + formatDate(o.payment.paidAt, 'uz') : ''}` : "To'lanmagan"}</small>
          </span>
        </div>
        {o.status !== 'cancelled' && o.status !== 'pending_payment' && (
          <Button
            variant={o.paid ? 'ghost' : 'secondary'}
            size="md"
            block
            loading={busy === 'paid'}
            onClick={() => void run('paid', 'order.paid', { paid: !o.paid }, o.paid ? "To'lanmagan deb belgilandi" : "To'landi deb belgilandi")}
          >
            {o.paid ? "To'lanmagan deb belgilash" : "To'landi deb belgilash"}
          </Button>
        )}
      </Card>

      <Card title="Ichki izoh" aside={<span className="adm-muted">faqat adminlar ko'radi</span>}>
        <textarea className="input" rows={2} maxLength={500} value={note} placeholder="Masalan: ertaga 14:00 da yetkaziladi" onChange={(e) => setNote(e.target.value)} />
        {note !== (o.note || '') && (
          <div className="adm-row-end">
            <Button size="sm" variant="secondary" onClick={() => setNote(o.note || '')}>
              Bekor
            </Button>
            <Button size="sm" loading={busy === 'note'} onClick={() => void run('note', 'order.note', { note }, 'Izoh saqlandi')}>
              Saqlash
            </Button>
          </div>
        )}
      </Card>

      <Card title="Tarix">
        <ol className="adm-history">
          {[...o.history].reverse().map((h, i) => (
            <li key={i}>
              <i className={`adm-hdot adm-hdot--${h.status}`} />
              <span>
                <b>{HISTORY_TEXT[h.status] || h.status}</b>
                <small>
                  {formatDate(h.at, 'uz')}
                  {h.by ? ' · admin' : ''}
                </small>
              </span>
            </li>
          ))}
        </ol>
      </Card>

      {canCancel && (
        <div className="pad adm-danger-zone">
          <Button
            block
            variant="danger"
            loading={busy === 'cancelled'}
            onClick={async () => {
              if (await confirmDialog(`#${o.id} buyurtmani bekor qilasizmi? Mijozga xabar boradi.`, 'Bekor qilish', true)) void setStatus('cancelled');
            }}
          >
            Buyurtmani bekor qilish
          </Button>
        </div>
      )}
    </Page>
  );
}
