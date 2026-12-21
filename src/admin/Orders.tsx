/**
 * Admin: buyurtmalar ro'yxati va bitta buyurtma sahifasi.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { NEXT_STATUS, pick, STATUS_TEXT } from '../../shared/shop';
import { prettyPhone } from '../../shared/sms';
import type { Courier, Order, OrderStatus } from '../../shared/types';
import { Icon } from '../components/Icons';
import { LineThumb } from '../components/Media';
import { Button, IconButton, Sheet, Spinner } from '../components/ui';
import { formatDate } from '../lib/format';
import { confirmDialog, copyText, haptic, openTgLink } from '../lib/telegram';
import { toast } from '../store';
import { adminError, adminGet, adminPost, errorCode, loadStats, type OrderFilter, sum } from './data';
import { Card, EmptyBox, Field, Page, SwitchRow, TextInput } from './kit';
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
  { id: 'issues', label: 'Muammoli' },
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
  const chipsRef = useRef<HTMLDivElement>(null);
  const firstChip = useRef(true);

  // Tanlangan filtr tugmasi ko'rinib tursin (masalan, «Muammoli» ro'yxat oxirida)
  useEffect(() => {
    const box = chipsRef.current;
    const el = box?.querySelector<HTMLElement>('.chip.is-active');
    if (box && el) {
      const d = el.getBoundingClientRect().left - box.getBoundingClientRect().left;
      const left = Math.max(0, box.scrollLeft + d - (box.clientWidth - el.offsetWidth) / 2);
      box.scrollTo({ left, behavior: firstChip.current ? 'auto' : 'smooth' });
    }
    firstChip.current = false;
  }, [filter]);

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
      <div className="chips" ref={chipsRef}>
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
              {o.status === 'delivered' && (o.received || o.receiveIssue) && (
                <span className={`adm-order-flag ${o.received ? 'is-ok' : 'is-issue'}`}>
                  <Icon name={o.received ? 'check' : 'alert'} size={14} stroke={2.4} />
                  {o.received ? 'Mijoz qabul qilganini tasdiqladi' : 'Mijoz olmaganini aytdi'}
                </span>
              )}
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

const HISTORY_TEXT: Record<string, string> = {
  ...Object.fromEntries(Object.entries(STATUS_TEXT).map(([k, v]) => [k, v.uz])),
  paid: "To'landi",
  new: 'Buyurtma berildi',
  courier: 'Yetkazib beruvchi yozildi',
  received: 'Mijoz qabul qilganini tasdiqladi',
  issue: 'Mijoz olmaganini aytdi',
  resolved: 'Muammo hal qilindi',
};

/** Eskiz yetkazish hisobotidagi holatlar */
const SMS_STATUS: Record<string, string> = {
  DELIVRD: 'telefonga yetib bordi',
  UNDELIV: 'telefonga yetmadi',
  REJECTED: 'operator rad etdi',
  EXPIRED: "muddati o'tdi",
};

type SmsMeta = { enabled: boolean; connected: boolean; trigger: 'new' | 'confirmed' };
type OrderResp = { order: Order; couriers?: Courier[]; sms?: SmsMeta };

const viaText = (v?: string) => (v === 'bot' ? 'Telegram tugmasi orqali' : 'ilovada');
const telHref = (p: string) => `tel:${p.replace(/[^\d+]/g, '')}`;
const sameCourier = (a: Courier, b: { name: string; phone: string }) =>
  a.name.trim().toLowerCase() === b.name.trim().toLowerCase() && a.phone.replace(/\D/g, '') === b.phone.replace(/\D/g, '');

/** Yetkazib beruvchi oynasi: "Yo'lga chiqarish" (ship) yoki keyin tahrirlash (edit) */
function CourierSheet({ mode, order, couriers, busy, onClose, onSubmit, onForget }: {
  mode: 'ship' | 'edit' | null;
  order: Order;
  couriers: Courier[];
  busy: string;
  onClose: () => void;
  onSubmit: (c: Courier | null, notify: boolean) => void;
  onForget: (c: Courier) => void;
}) {
  const [c, setC] = useState({ name: '', phone: '', note: '' });
  const [notify, setNotify] = useState(true);
  useEffect(() => {
    if (!mode) return;
    const x = order.courier;
    setC({ name: x?.name || '', phone: x?.phone || '', note: x?.note || '' });
    setNotify(true);
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const filled = !!(c.name.trim() || c.phone.trim());
  const post = order.delivery.method === 'region';
  const value = (): Courier => ({ name: c.name.trim(), phone: c.phone.trim(), ...(c.note.trim() ? { note: c.note.trim() } : {}) });

  return (
    <Sheet
      open={!!mode}
      onClose={onClose}
      title={mode === 'ship' ? "Yo'lga chiqarish" : 'Yetkazib beruvchi'}
      footer={
        mode === 'ship' ? (
          <Button block icon="truck" loading={busy === 'shipping'} onClick={() => onSubmit(filled ? value() : null, true)}>
            {filled ? "Yo'lga chiqarish" : "Ma'lumotsiz yo'lga chiqarish"}
          </Button>
        ) : (
          <Button block variant={filled ? 'primary' : 'danger'} loading={busy === 'courier'} disabled={!filled && !order.courier} onClick={() => onSubmit(filled ? value() : null, notify)}>
            {filled ? 'Saqlash' : 'Olib tashlash'}
          </Button>
        )
      }
    >
      <p className="adm-text">
        {post ? 'Pochta yoki yetkazib beruvchi kim?' : 'Buyurtmani kim yetkazib boradi?'} Mijoz bu ma'lumotni ilovada va Telegram xabarida ko'radi.
      </p>
      {couriers.length > 0 && (
        <div className="adm-recent">
          <span className="adm-recent-label">Oldingilar — bosib tanlang</span>
          <div className="adm-recent-list">
            {couriers.map((x) => (
              <span key={`${x.name}|${x.phone}`} className={`adm-rchip ${sameCourier(x, c) ? 'is-active' : ''}`}>
                <button
                  type="button"
                  onClick={() => {
                    haptic.select();
                    setC({ name: x.name, phone: x.phone, note: x.note || '' });
                  }}
                >
                  <b>{x.name || x.phone}</b>
                  {x.name && x.phone && <small>{x.phone}</small>}
                </button>
                <button type="button" className="adm-rchip-x" aria-label="Ro'yxatdan olib tashlash" onClick={() => onForget(x)}>
                  <Icon name="x" size={14} stroke={2.4} />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}
      <Field label={post ? 'Nomi' : 'Ismi'}>
        <TextInput value={c.name} maxLength={60} placeholder={post ? 'Masalan: BTS pochta' : 'Masalan: Aziz'} onChange={(name) => setC({ ...c, name })} />
      </Field>
      <Field label="Telefon raqami">
        <TextInput value={c.phone} type="tel" inputMode="tel" maxLength={30} placeholder="+998 90 123 45 67" onChange={(phone) => setC({ ...c, phone })} />
      </Field>
      <Field label="Izoh" hint={post ? 'Masalan: trek raqami, pochta bo\'limi' : 'Masalan: mashina raqami, qachon yetib borishi'}>
        <TextInput value={c.note} maxLength={200} placeholder={post ? 'Trek raqami' : 'Oq Cobalt, 80 A 123 BC'} onChange={(note) => setC({ ...c, note })} />
      </Field>
      {mode === 'edit' && order.status === 'shipping' && filled && (
        <SwitchRow label="Mijozga yuborish" hint="Yangi ma'lumot mijozga Telegram orqali boradi" checked={notify} onChange={setNotify} />
      )}
      {mode === 'ship' && !filled && <p className="adm-hint">Ma'lumotni keyin ham yozish mumkin — buyurtma sahifasidagi «Yetkazib beruvchi» bo'limida.</p>}
    </Sheet>
  );
}

export function OrderPage({ id }: { id: string }) {
  const [o, setO] = useState<Order | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const [couriers, setCouriers] = useState<Courier[]>([]);
  const [sms, setSms] = useState<SmsMeta | null>(null);
  const [sheet, setSheet] = useState<'ship' | 'edit' | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await adminGet<OrderResp>('order', { id });
      setO(r.order);
      setNote(r.order.note || '');
      if (r.couriers) setCouriers(r.couriers);
      if (r.sms) setSms(r.sms);
      setErr('');
    } catch (e) {
      setErr(adminError(e));
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Serverga amal yuboradi. done — muvaffaqiyat xabari (yoki javobga qarab [matn, xato?]). */
  const run = async (key: string, a: string, body: Record<string, unknown>, done: string | ((o: Order) => [string, boolean?])) => {
    if (!o) return false;
    setBusy(key);
    try {
      const r = await adminPost<OrderResp>(a, { id: o.id, ...body });
      setO(r.order);
      if (r.couriers) setCouriers(r.couriers);
      emitOrder(r.order);
      const [msg, bad] = typeof done === 'string' ? [done, false] : done(r.order);
      if (bad) haptic.error();
      else haptic.success();
      toast(msg, bad ? { kind: 'error' } : undefined);
      return true;
    } catch (e) {
      haptic.error();
      toast(adminError(e), { kind: 'error' });
      if (['changed', 'bad_transition'].includes(errorCode(e))) void load();
      return false;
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
  const setStatus = (status: OrderStatus, extra: Record<string, unknown> = {}) =>
    run(status, 'order.status', { status, ...extra }, `Holat: ${STATUS_TEXT[status].uz}`);
  const showCourier = !!o.courier || ['confirmed', 'shipping', 'delivered'].includes(o.status);
  const issue = !o.received && o.receiveIssue;

  const submitCourier = async (c: Courier | null, notify: boolean) => {
    const ok =
      sheet === 'ship'
        ? await setStatus('shipping', c ? { courier: c } : {})
        : await run('courier', 'order.courier', { courier: c, notify }, c ? (notify && o.status === 'shipping' ? 'Saqlandi va mijozga yuborildi' : 'Saqlandi') : 'Olib tashlandi');
    if (ok) setSheet(null);
  };

  const forgetCourier = async (c: Courier) => {
    try {
      const r = await adminPost<{ couriers: Courier[] }>('courier.forget', { courier: c });
      setCouriers(r.couriers);
      haptic.select();
    } catch (e) {
      toast(adminError(e), { kind: 'error' });
    }
  };

  const smsText = (x: Order): [string, boolean?] =>
    x.sms?.ok ? ['SMS yuborildi'] : [`SMS yuborilmadi: ${x.sms?.error || "noma'lum xato"}`, true];

  return (
    <Page
      title={`#${o.id}`}
      right={<IconButton icon="refresh" label="Yangilash" onClick={() => void load()} />}
      bar={
        fwd && NEXT_LABEL[fwd] ? (
          <Button
            block
            icon={NEXT_LABEL[fwd]!.icon}
            loading={busy === fwd}
            disabled={!!busy && busy !== fwd}
            onClick={() => (fwd === 'shipping' ? setSheet('ship') : void setStatus(fwd))}
          >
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

      {issue ? (
        <div className="adm-receipt is-issue" role="alert">
          <div className="adm-receipt-head">
            <Icon name="alert" size={20} />
            <span>
              <b>Mijoz buyurtmani olmaganini aytdi</b>
              <small>
                {formatDate(o.receiveIssue!.at, 'uz')} · {viaText(o.receiveIssue!.via)}
              </small>
            </span>
          </div>
          <p>Mijoz bilan tezda bog'laning. Masala hal bo'lgach, «Hal qilindi» ni bosing.</p>
          <div className="adm-receipt-actions">
            <a className="btn btn--secondary btn--md" href={`tel:${phoneDigits}`}>
              <Icon name="phone" size={18} />
              <span className="btn-label">Qo'ng'iroq</span>
            </a>
            <Button size="md" icon="check" loading={busy === 'resolve'} onClick={() => void run('resolve', 'order.resolve', {}, 'Hal qilindi deb belgilandi')}>
              Hal qilindi
            </Button>
          </div>
        </div>
      ) : o.received ? (
        <div className="adm-receipt is-ok">
          <div className="adm-receipt-head">
            <Icon name="check" size={20} stroke={2.4} />
            <span>
              <b>Mijoz buyurtmani olganini tasdiqladi</b>
              <small>
                {formatDate(o.received.at, 'uz')} · {viaText(o.received.via)}
              </small>
            </span>
          </div>
        </div>
      ) : o.status === 'delivered' ? (
        <p className="adm-note-line">Mijoz hali buyurtmani olganini tasdiqlamadi. Unga «Oldim / Olmadim» tugmalari yuborilgan.</p>
      ) : o.status === 'shipping' ? (
        <p className="adm-note-line">Mijoz buyurtmani olgach, o'zi ham «Buyurtmani oldim» tugmasini bosishi mumkin — shunda holat «Yetkazildi» bo'ladi.</p>
      ) : null}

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
        {(o.sms || (sms?.enabled && o.status !== 'cancelled' && o.status !== 'pending_payment')) && (
          <div className="adm-kv">
            <Icon name="message" size={19} />
            <span>
              <b className={o.sms && !o.sms.ok ? 'adm-err' : ''}>{!o.sms ? 'SMS hali yuborilmagan' : o.sms.ok ? 'SMS yuborildi' : 'SMS yuborilmadi'}</b>
              <small>
                {!o.sms
                  ? sms?.trigger === 'new'
                    ? 'Buyurtma berilganda yuboriladi'
                    : '«Qabul qilish» bosilganda yuboriladi'
                  : o.sms.ok
                    ? `${formatDate(o.sms.at, 'uz')} · ${prettyPhone(o.sms.phone)}${o.sms.status ? ` · ${SMS_STATUS[o.sms.status] || o.sms.status}` : ''}`
                    : `${o.sms.error || ''} · ${formatDate(o.sms.at, 'uz')}`}
              </small>
            </span>
            {sms?.connected && (
              <button type="button" className="adm-mini-btn" disabled={busy === 'sms'} onClick={() => void run('sms', 'order.sms', {}, smsText)}>
                {busy === 'sms' ? <Spinner size={16} /> : o.sms ? 'Qayta yuborish' : 'Yuborish'}
              </button>
            )}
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

      {showCourier && (
        <Card
          title="Yetkazib beruvchi"
          aside={
            o.courier && o.status !== 'cancelled' ? (
              <button type="button" className="adm-link" onClick={() => setSheet('edit')}>
                <Icon name="edit" size={16} />
                O'zgartirish
              </button>
            ) : undefined
          }
        >
          {o.courier ? (
            <>
              <div className="adm-kv">
                <Icon name="user" size={19} />
                <span>
                  <b>{o.courier.name || '—'}</b>
                  <small>{o.delivery.method === 'city' ? 'Kuryer' : 'Yetkazib beruvchi'}</small>
                </span>
              </div>
              {o.courier.phone && (
                <div className="adm-kv">
                  <Icon name="phone" size={19} />
                  <span>
                    <b>{o.courier.phone}</b>
                    <small>Telefon</small>
                  </span>
                  <a className="adm-mini-btn" href={telHref(o.courier.phone)}>
                    Qo'ng'iroq
                  </a>
                  <button
                    type="button"
                    className="adm-icon-btn"
                    aria-label="Nusxalash"
                    onClick={async () => {
                      if (await copyText(o.courier!.phone)) toast('Nusxalandi');
                    }}
                  >
                    <Icon name="copy" size={17} />
                  </button>
                </div>
              )}
              {o.courier.note && (
                <div className="adm-kv">
                  <Icon name="info" size={19} />
                  <span>
                    <b>Izoh</b>
                    <small className="adm-pre">{o.courier.note}</small>
                  </span>
                </div>
              )}
              <p className="adm-hint">Mijoz bu ma'lumotni ilovada ko'radi{o.status === 'shipping' || o.status === 'delivered' ? '' : " (buyurtma yo'lga chiqqach)"}.</p>
            </>
          ) : (
            <>
              <p className="adm-text adm-text--tight">
                {o.status === 'confirmed'
                  ? "«Yo'lga chiqarish» ni bosganingizda kuryerning ismi va telefoni so'raladi."
                  : "Kuryerning ismi, telefoni yoki trek raqamini yozib qo'ying — mijoz ham ko'radi."}
              </p>
              {o.status !== 'confirmed' && (
                <Button variant="secondary" size="md" block icon="plus" onClick={() => setSheet('edit')}>
                  Ma'lumot kiritish
                </Button>
              )}
            </>
          )}
        </Card>
      )}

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
                  {h.by ? (h.by === o.userId ? ' · mijoz' : ' · admin') : ''}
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

      <CourierSheet mode={sheet} order={o} couriers={couriers} busy={busy} onClose={() => setSheet(null)} onSubmit={(c, n) => void submitCourier(c, n)} onForget={(c) => void forgetCourier(c)} />
    </Page>
  );
}
