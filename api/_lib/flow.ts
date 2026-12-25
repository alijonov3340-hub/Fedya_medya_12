/**
 * Buyurtma bosqichlaridan keyingi ishlar — admin panel, bot va ilova birga ishlatadi:
 *  - holat o'zgargach: admin xabarlarini yangilash, mijozga Telegram xabari;
 *  - yetkazib beruvchi (kuryer) ma'lumoti;
 *  - mijozning "buyurtmani oldim / olmadim" tasdig'i.
 */
import type { Courier, Order, OrderStatus, ReceiptMark } from '../../shared/types.js';
import { type Db, kvGet, kvSet } from './db.js';
import { getOrder, loadSettings, setOrderStatus, updateOrder } from './data.js';
import { HttpError } from './http.js';
import { customerContact, notifyAdmins, notifyCustomer, panelButton, refreshAdminMessages, sendAdminOrder } from './notify.js';
import { esc } from './tg.js';

export type OrderX = Order & { adminMsgs?: { chat: string; id: number }[] };

const now = () => new Date().toISOString();
/** Tarixda "kim" — mijozning Telegram ID si (saytdagi, Telegram'siz mijozda — yozilmaydi) */
const byCustomer = (o: Order) => o.userId || undefined;

/* ---------------- holat va yangi buyurtma ---------------- */

/** Holat o'zgargach: admin xabarlari va mijozga xabar. */
export async function afterStatus(d: Db, o: OrderX, to: OrderStatus, url: string) {
  const s = await loadSettings(d);
  await refreshAdminMessages(o, s.stored.shopName);
  await notifyCustomer(o, to, url, s.stored.phone);
}

/** Yangi (naqd) yoki to'langan (onlayn) buyurtma: adminlarga va mijozga xabar. */
export async function afterNewOrder(d: Db, o: Order, url: string, event: 'new' | 'paid' = 'new') {
  const s = await loadSettings(d);
  await sendAdminOrder(d, o, s.stored.shopName).catch((e) => console.error('admin notify', e));
  await notifyCustomer(o, event, url, s.stored.phone);
}

/* ---------------- yetkazib beruvchi ---------------- */

const courierKey = (c: Courier) => `${c.name.trim().toLowerCase()}|${c.phone.replace(/\D/g, '')}`;

/** Oxirgi yetkazib beruvchilar ro'yxati (tez tanlash uchun) */
export const recentCouriers = (d: Db) => kvGet<Courier[]>(d, 'couriers', []);

export async function rememberCourier(d: Db, c: Courier): Promise<Courier[]> {
  const list = await recentCouriers(d);
  const next = [c, ...list.filter((x) => courierKey(x) !== courierKey(c))].slice(0, 8);
  await kvSet(d, 'couriers', next);
  return next;
}

export async function forgetCourier(d: Db, c: Courier): Promise<Courier[]> {
  const next = (await recentCouriers(d)).filter((x) => courierKey(x) !== courierKey(c));
  await kvSet(d, 'couriers', next);
  return next;
}

/** Yetkazib beruvchini saqlaydi (null — olib tashlaydi). notify — buyurtma yo'lda bo'lsa mijozga xabar. */
export async function saveCourier(d: Db, o: Order, courier: Courier | null, by: number, notify: boolean, url: string) {
  if (o.status === 'cancelled' || o.status === 'pending_payment') throw new HttpError(409, 'bad_transition');
  const u = (await updateOrder(
    d,
    o.id,
    courier ? { set: { courier }, event: { status: 'courier', at: now(), by } } : { unset: ['courier'] },
  )) as OrderX | null;
  if (!u) throw new HttpError(404, 'not_found');
  const couriers = courier ? await rememberCourier(d, courier) : await recentCouriers(d);
  const job = (async () => {
    const s = await loadSettings(d);
    await refreshAdminMessages(u, s.stored.shopName);
    if (courier && notify && u.status === 'shipping') await notifyCustomer(u, 'courier', url, s.stored.phone);
  })();
  return { order: u, couriers, job };
}

/* ---------------- mijoz tasdig'i ---------------- */

/** Mijoz "buyurtmani oldim" dedi: yo'lda bo'lsa — "Yetkazildi" ga o'tadi. */
export async function confirmReceipt(d: Db, o: Order, via: ReceiptMark['via']): Promise<{ order: OrderX; changed: boolean }> {
  if (o.received) return { order: o, changed: false };
  if (o.status !== 'shipping' && o.status !== 'delivered') throw new HttpError(409, 'cannot_receive');
  const mark: ReceiptMark = { at: now(), via };
  let u: OrderX | null = null;
  if (o.status === 'shipping') u = await setOrderStatus(d, o.id, 'shipping', 'delivered', byCustomer(o), { data: { received: mark } });
  if (!u) {
    // allaqachon "Yetkazildi" (yoki shu lahzada admin o'zgartirdi)
    u = await updateOrder(d, o.id, {
      set: { received: mark },
      unset: ['receiveIssue'],
      event: { status: 'received', at: mark.at, by: byCustomer(o) },
      status: ['delivered'],
    });
  }
  if (!u) {
    const fresh = await getOrder(d, o.id);
    if (fresh?.received) return { order: fresh, changed: false };
    throw new HttpError(409, 'cannot_receive');
  }
  return { order: u, changed: true };
}

/** Mijoz "olmadim" dedi (faqat "Yetkazildi" holatida). */
export async function reportNotReceived(d: Db, o: Order, via: ReceiptMark['via']): Promise<{ order: OrderX; changed: boolean }> {
  if (o.received) throw new HttpError(409, 'already_received');
  if (o.status !== 'delivered') throw new HttpError(409, 'cannot_receive');
  if (o.receiveIssue) return { order: o, changed: false };
  const mark: ReceiptMark = { at: now(), via };
  const u = await updateOrder(d, o.id, {
    set: { receiveIssue: mark },
    event: { status: 'issue', at: mark.at, by: byCustomer(o) },
    status: ['delivered'],
  });
  if (!u || u.received) throw new HttpError(409, 'cannot_receive');
  return { order: u, changed: true };
}

/** Mijoz tasdig'idan keyin: admin xabarlarini yangilash va adminlarga alohida xabar. */
export async function afterReceipt(d: Db, u: OrderX, kind: 'received' | 'issue') {
  const s = await loadSettings(d);
  await refreshAdminMessages(u, s.stored.shopName);
  const who = `👤 ${esc(u.customer.name)} · 📞 ${esc(u.customer.phone)}`;
  if (kind === 'received') {
    await notifyAdmins(d, `🤝 <b>#${esc(u.id)}</b> — mijoz buyurtmani olganini tasdiqladi.\n${who}`);
    return;
  }
  const contact = customerContact(u);
  const panel = panelButton(u);
  const row = [...(contact ? [{ text: '💬 Mijozga yozish', url: contact }] : []), ...(panel ? [panel] : [])];
  await notifyAdmins(
    d,
    `⚠️ <b>#${esc(u.id)} — mijoz buyurtmani olmaganini aytdi!</b>\n${who}\n` +
      (u.courier ? `🛵 Yetkazib beruvchi: ${esc(u.courier.name || '—')}${u.courier.phone ? ` · ${esc(u.courier.phone)}` : ''}\n` : '') +
      `\nTezda bog'laning. Masala hal bo'lgach, panelda «Hal qilindi» tugmasini bosing.`,
    row.length ? [row] : [],
  );
}

/** Admin: "olmadim" muammosi hal qilindi. */
export async function resolveIssue(d: Db, o: Order, by: number) {
  if (!o.receiveIssue) return o as OrderX;
  const u = (await updateOrder(d, o.id, { unset: ['receiveIssue'], event: { status: 'resolved', at: now(), by } })) as OrderX | null;
  if (!u) throw new HttpError(404, 'not_found');
  const s = await loadSettings(d);
  await refreshAdminMessages(u, s.stored.shopName);
  return u;
}
