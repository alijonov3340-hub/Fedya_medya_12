/**
 * Buyurtma bosqichlaridan keyingi ishlar — admin panel, bot va ilova birga ishlatadi:
 *  - holat o'zgargach: admin xabarlarini yangilash, mijozga Telegram xabari, SMS (sozlamaga ko'ra);
 *  - yetkazib beruvchi (kuryer) ma'lumoti;
 *  - mijozning "buyurtmani oldim / olmadim" tasdig'i.
 */
import { renderSms, smsPhone } from '../../shared/sms.js';
import type { Courier, Order, OrderSms, OrderStatus, ReceiptMark } from '../../shared/types.js';
import { type Db, kvGet, kvSet } from './db.js';
import { getOrder, loadSettings, setOrderStatus, updateOrder } from './data.js';
import { HttpError } from './http.js';
import { notifyAdmins, notifyCustomer, panelButton, refreshAdminMessages, sendAdminOrder } from './notify.js';
import { eskizSend, orderSmsVars, smsCallbackUrl, smsCreds, smsErrorText } from './sms.js';
import { esc } from './tg.js';

export type OrderX = Order & { adminMsgs?: { chat: string; id: number }[] };
type Settings = Awaited<ReturnType<typeof loadSettings>>;

const now = () => new Date().toISOString();

/* ---------------- SMS ---------------- */

/**
 * Buyurtma bo'yicha SMS yuboradi va natijani buyurtmaga yozadi.
 * Avtomatik (new / confirmed) — faqat SMS yoqilgan, vaqti mos va oldin yuborilmagan bo'lsa. manual — admin "Qayta yuborish" bosganda.
 */
export async function orderSms(d: Db, o: Order, event: OrderSms['event'], url: string, s?: Settings): Promise<OrderX | null> {
  const st = s || (await loadSettings(d));
  const cfg = st.priv.sms;
  if (event !== 'manual' && (!cfg.enabled || cfg.trigger !== event || o.sms?.ok)) return null;
  const creds = smsCreds(cfg);
  const phone = smsPhone(o.customer.phone);
  const at = now();
  let rec: OrderSms;
  if (!creds) rec = { at, ok: false, event, phone: o.customer.phone, error: 'Eskiz ulanmagan (Admin panel → SMS)' };
  else if (!phone) rec = { at, ok: false, event, phone: o.customer.phone, error: "Telefon raqam O'zbekiston raqami emas" };
  else {
    const text = renderSms(cfg.template, orderSmsVars(o, st.stored.shopName, st.stored.phone));
    try {
      const id = await eskizSend(d, creds, phone, text, cfg.from, smsCallbackUrl(url, o.id));
      rec = { at, ok: true, event, phone, ...(id ? { id } : {}) };
    } catch (e) {
      rec = { at, ok: false, event, phone, error: smsErrorText(e) };
    }
  }
  const u = (await updateOrder(d, o.id, { set: { sms: rec } })) as OrderX | null;
  if (u) await refreshAdminMessages(u, st.stored.shopName);
  if (!rec.ok && event !== 'manual' && phone) await alertSmsFailure(d, u || o, rec.error || '');
  return u;
}

/** SMS yuborilmasa adminlarga xabar (bir xil xato 6 soatda bir martadan ko'p emas). */
async function alertSmsFailure(d: Db, o: Order, error: string) {
  const last = await kvGet<{ at: number; error: string } | null>(d, 'sms:alert', null);
  if (last && last.error === error && Date.now() - last.at < 6 * 3600e3) return;
  await kvSet(d, 'sms:alert', { at: Date.now(), error });
  await notifyAdmins(d, `📩 <b>SMS yuborilmadi</b> · #${esc(o.id)}\n${esc(error)}\n\nAdmin panel → «SMS xabarlar» bo'limini tekshiring.`);
}

/* ---------------- holat va yangi buyurtma ---------------- */

/** Holat o'zgargach: admin xabarlari, mijozga xabar va (sozlamaga ko'ra) SMS. */
export async function afterStatus(d: Db, o: OrderX, to: OrderStatus, url: string) {
  const s = await loadSettings(d);
  await refreshAdminMessages(o, s.stored.shopName);
  await notifyCustomer(o, to, url, s.stored.phone);
  if (to === 'confirmed') await orderSms(d, o, 'confirmed', url, s).catch((e) => console.error('sms', e));
}

/** Yangi (naqd) yoki to'langan (onlayn) buyurtma: adminlarga xabar, mijozga xabar va (sozlamaga ko'ra) SMS. */
export async function afterNewOrder(d: Db, o: Order, url: string, event: 'new' | 'paid' = 'new') {
  const s = await loadSettings(d);
  await sendAdminOrder(d, o, s.stored.shopName).catch((e) => console.error('admin notify', e));
  await notifyCustomer(o, event, url, s.stored.phone);
  await orderSms(d, o, 'new', url, s).catch((e) => console.error('sms', e));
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
  if (o.status === 'shipping') u = await setOrderStatus(d, o.id, 'shipping', 'delivered', o.userId, { data: { received: mark } });
  if (!u) {
    // allaqachon "Yetkazildi" (yoki shu lahzada admin o'zgartirdi)
    u = await updateOrder(d, o.id, {
      set: { received: mark },
      unset: ['receiveIssue'],
      event: { status: 'received', at: mark.at, by: o.userId },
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
    event: { status: 'issue', at: mark.at, by: o.userId },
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
  const contact = u.customer.username ? `https://t.me/${u.customer.username}` : `tg://user?id=${u.userId}`;
  const panel = panelButton(u);
  await notifyAdmins(
    d,
    `⚠️ <b>#${esc(u.id)} — mijoz buyurtmani olmaganini aytdi!</b>\n${who}\n` +
      (u.courier ? `🛵 Yetkazib beruvchi: ${esc(u.courier.name || '—')}${u.courier.phone ? ` · ${esc(u.courier.phone)}` : ''}\n` : '') +
      `\nTezda bog'laning. Masala hal bo'lgach, panelda «Hal qilindi» tugmasini bosing.`,
    [[{ text: '💬 Mijozga yozish', url: contact }, ...(panel ? [panel] : [])]],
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
