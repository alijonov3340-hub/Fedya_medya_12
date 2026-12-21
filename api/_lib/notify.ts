/**
 * Telegram xabarlari: adminga buyurtma (holat tugmalari bilan) va mijozga holat haqida xabar.
 */
import { formatSum, pick, REGIONS, STATUS_EMOJI, STATUS_TEXT } from '../../shared/shop.js';
import type { Lang, Order, OrderStatus } from '../../shared/types.js';
import type { Db } from './db.js';
import { dbAdmins, patchOrder } from './data.js';
import { envAdminChats, esc, tg, TgError } from './tg.js';

type Btn = { text: string; callback_data?: string; url?: string; web_app?: { url: string } };

export const SHORT: Record<string, OrderStatus> = { c: 'confirmed', s: 'shipping', d: 'delivered', x: 'cancelled' };
const CODE: Partial<Record<OrderStatus, string>> = { confirmed: 'c', shipping: 's', delivered: 'd', cancelled: 'x' };

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function adminText(o: Order, shopName: string): string {
  const head =
    o.status === 'cancelled'
      ? `❌ <b>Bekor qilingan buyurtma #${esc(o.id)}</b>`
      : `🛍 <b>${o.history.length > 1 ? 'Buyurtma' : 'Yangi buyurtma'} #${esc(o.id)}</b>`;
  const lines = o.items.map(
    (l, i) =>
      `${i + 1}. <b>${esc(pick(l.name, 'uz'))}</b>\n    ${esc(pick(l.colorName, 'uz'))} · ${esc(l.size)} · ${l.qty} × ${formatSum(l.price)} = <b>${formatSum(
        l.price * l.qty,
      )}</b>`,
  );
  const fee = o.deliveryFee == null ? 'operator aytadi' : o.deliveryFee === 0 ? 'bepul' : formatSum(o.deliveryFee);
  const pay =
    o.payMethod === 'online'
      ? `💳 To'lov: onlayn — ${o.paid ? "✅ <b>to'langan</b>" : "⏳ to'lanmagan"}`
      : `💵 To'lov: naqd, qabul qilganda${o.paid ? " — ✅ <b>to'langan</b>" : ''}`;
  const tgLine = o.customer.username
    ? `@${esc(o.customer.username)}`
    : `<a href="tg://user?id=${o.userId}">${esc(o.customer.tgName || 'profil')}</a>`;
  return [
    head,
    `<i>${esc(fmtDate(o.createdAt))} · ${esc(shopName)}</i>`,
    '',
    ...lines,
    '',
    `Mahsulotlar: ${formatSum(o.subtotal)}`,
    o.discount ? `Chegirma${o.promo ? ` (${esc(o.promo)})` : ''}: −${formatSum(o.discount)}` : null,
    `Yetkazib berish: ${fee}`,
    `💰 <b>Jami: ${formatSum(o.total)}</b>`,
    pay,
    '',
    `👤 <b>${esc(o.customer.name)}</b>`,
    `📞 ${esc(o.customer.phone)}`,
    o.delivery.method === 'city'
      ? `🚚 Buxoro viloyati, Peshku tumani — kuryer`
      : `📮 Viloyat: <b>${esc(o.delivery.region || '')}</b> — pochta`,
    `📍 ${esc(o.delivery.address)}`,
    o.comment ? `💬 ${esc(o.comment)}` : null,
    o.note ? `📝 Admin izohi: ${esc(o.note)}` : null,
    '',
    `Telegram: ${tgLine} (ID <code>${o.userId}</code>)`,
    `Holat: ${STATUS_EMOJI[o.status]} <b>${esc(pick(STATUS_TEXT[o.status], 'uz'))}</b>`,
  ]
    .filter((l) => l !== null)
    .join('\n');
}

export function adminKeyboard(o: Order, confirmCancel = false): Btn[][] {
  const rows: Btn[][] = [];
  if (confirmCancel) {
    rows.push([
      { text: '✅ Ha, bekor qilinsin', callback_data: `s:${o.id}:x` },
      { text: "↩️ Yo'q", callback_data: `k:${o.id}` },
    ]);
    return rows;
  }
  const act = (to: OrderStatus, label: string): Btn => ({ text: label, callback_data: `s:${o.id}:${CODE[to]}` });
  if (o.status === 'new') rows.push([act('confirmed', '✅ Qabul qilish'), { text: '❌ Bekor qilish', callback_data: `x:${o.id}` }]);
  if (o.status === 'confirmed') rows.push([act('shipping', "🚚 Yo'lga chiqdi"), { text: '❌ Bekor', callback_data: `x:${o.id}` }]);
  if (o.status === 'shipping') rows.push([act('delivered', '📦 Yetkazildi')]);
  if (o.payMethod === 'cash' && !o.paid && (o.status === 'shipping' || o.status === 'delivered')) {
    rows.push([{ text: "💵 To'lov olindi", callback_data: `p:${o.id}` }]);
  }
  const contact = o.customer.username ? `https://t.me/${o.customer.username}` : `tg://user?id=${o.userId}`;
  rows.push([{ text: '💬 Mijozga yozish', url: contact }]);
  return rows;
}

/** Buyurtma xabari yuboriladigan chatlar: ADMIN_CHAT_ID + admin paneldan qo'shilgan adminlar. */
export async function adminTargets(d: Db | null): Promise<string[]> {
  const set = new Set(envAdminChats());
  for (const a of await dbAdmins(d)) set.add(String(a.id));
  return [...set];
}

async function sendWithFallback(chat: string | number, text: string, keyboard: Btn[][]) {
  try {
    return await tg<{ message_id: number }>('sendMessage', {
      chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true },
      reply_markup: { inline_keyboard: keyboard },
    });
  } catch (e) {
    // tg://user havolasi ba'zan rad etiladi — "Mijozga yozish" tugmasisiz qayta yuboramiz
    if (e instanceof TgError && e.code === 400) {
      return tg<{ message_id: number }>('sendMessage', {
        chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true },
        reply_markup: { inline_keyboard: keyboard.filter((r) => !r.some((b) => b.url?.startsWith('tg://'))) },
      });
    }
    throw e;
  }
}

/** Yangi (yoki to'langan) buyurtmani barcha adminlarga yuboradi va xabar ID larini saqlaydi. */
export async function sendAdminOrder(d: Db, o: Order, shopName: string) {
  const text = adminText(o, shopName);
  const kb = adminKeyboard(o);
  const msgs: { chat: string; id: number }[] = [];
  for (const chat of await adminTargets(d)) {
    try {
      const m = await sendWithFallback(chat, text, kb);
      msgs.push({ chat, id: m.message_id });
    } catch (e) {
      console.error('admin notify failed', chat, (e as Error).message);
    }
  }
  await patchOrder(d, o.id, { adminMsgs: msgs });
  return msgs.length;
}

/** Holat o'zgarganda admin xabarlarini yangilaydi. */
export async function refreshAdminMessages(o: Order & { adminMsgs?: { chat: string; id: number }[] }, shopName: string) {
  const text = adminText(o, shopName);
  const kb = adminKeyboard(o);
  await Promise.all(
    (o.adminMsgs || []).map(async (m) => {
      try {
        await tg('editMessageText', {
          chat_id: m.chat, message_id: m.id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true },
          reply_markup: { inline_keyboard: kb },
        });
      } catch (e) {
        const msg = (e as Error).message;
        if (/not modified/i.test(msg)) return;
        if (/BUTTON_USER_PRIVACY|user_privacy|tg:\/\//i.test(msg)) {
          await tg('editMessageText', {
            chat_id: m.chat, message_id: m.id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true },
            reply_markup: { inline_keyboard: kb.filter((r) => !r.some((b) => b.url?.startsWith('tg://'))) },
          }).catch(() => {});
        }
      }
    }),
  );
}

/* ---------------- mijozga xabarlar ---------------- */

const T: Record<Lang, Record<string, (o: Order, extra: { phone: string }) => string>> = {
  uz: {
    new: (o) =>
      `✅ <b>Buyurtmangiz qabul qilindi!</b>\nBuyurtma raqami: <b>#${o.id}</b>\n\n${itemsList(o, 'uz')}\n\nJami: <b>${formatSum(o.total, 'uz')}</b>\n` +
      `To'lov: ${o.payMethod === 'online' ? "onlayn — to'langan ✅" : 'naqd, qabul qilganda'}\n\nOperatorimiz tez orada siz bilan bog'lanadi.`,
    paid: (o) => `💳 <b>To'lov qabul qilindi!</b>\nBuyurtma <b>#${o.id}</b> · ${formatSum(o.total, 'uz')}\n\n${itemsList(o, 'uz')}\n\nOperatorimiz tez orada siz bilan bog'lanadi.`,
    confirmed: (o) => `✅ Buyurtmangiz <b>#${o.id}</b> tasdiqlandi. Tez orada yo'lga chiqadi.`,
    shipping: (o) => `🚚 Buyurtmangiz <b>#${o.id}</b> yo'lga chiqdi!`,
    delivered: (o) => `📦 Buyurtmangiz <b>#${o.id}</b> yetkazildi. Xaridingiz uchun rahmat! 🙌`,
    cancelled: (o, x) => `❌ Buyurtmangiz <b>#${o.id}</b> bekor qilindi.${x.phone ? `\nSavollar bo'lsa: ${x.phone}` : ''}`,
    btn: () => "📦 Buyurtmani ko'rish",
  },
  ru: {
    new: (o) =>
      `✅ <b>Ваш заказ принят!</b>\nНомер заказа: <b>#${o.id}</b>\n\n${itemsList(o, 'ru')}\n\nИтого: <b>${formatSum(o.total, 'ru')}</b>\n` +
      `Оплата: ${o.payMethod === 'online' ? 'онлайн — оплачено ✅' : 'наличными при получении'}\n\nНаш оператор скоро свяжется с вами.`,
    paid: (o) => `💳 <b>Оплата получена!</b>\nЗаказ <b>#${o.id}</b> · ${formatSum(o.total, 'ru')}\n\n${itemsList(o, 'ru')}\n\nНаш оператор скоро свяжется с вами.`,
    confirmed: (o) => `✅ Ваш заказ <b>#${o.id}</b> подтверждён. Скоро отправим.`,
    shipping: (o) => `🚚 Ваш заказ <b>#${o.id}</b> в пути!`,
    delivered: (o) => `📦 Ваш заказ <b>#${o.id}</b> доставлен. Спасибо за покупку! 🙌`,
    cancelled: (o, x) => `❌ Ваш заказ <b>#${o.id}</b> отменён.${x.phone ? `\nЕсли есть вопросы: ${x.phone}` : ''}`,
    btn: () => '📦 Посмотреть заказ',
  },
  en: {
    new: (o) =>
      `✅ <b>Your order is placed!</b>\nOrder number: <b>#${o.id}</b>\n\n${itemsList(o, 'en')}\n\nTotal: <b>${formatSum(o.total, 'en')}</b>\n` +
      `Payment: ${o.payMethod === 'online' ? 'online — paid ✅' : 'cash on delivery'}\n\nOur operator will contact you shortly.`,
    paid: (o) => `💳 <b>Payment received!</b>\nOrder <b>#${o.id}</b> · ${formatSum(o.total, 'en')}\n\n${itemsList(o, 'en')}\n\nOur operator will contact you shortly.`,
    confirmed: (o) => `✅ Your order <b>#${o.id}</b> is confirmed and will ship soon.`,
    shipping: (o) => `🚚 Your order <b>#${o.id}</b> is on its way!`,
    delivered: (o) => `📦 Your order <b>#${o.id}</b> was delivered. Thank you for shopping with us! 🙌`,
    cancelled: (o, x) => `❌ Your order <b>#${o.id}</b> was cancelled.${x.phone ? `\nQuestions? ${x.phone}` : ''}`,
    btn: () => '📦 View order',
  },
};

function itemsList(o: Order, lang: Lang) {
  return o.items
    .map((l) => `• ${esc(pick(l.name, lang))} — ${esc(pick(l.colorName, lang))}, ${esc(l.size)} × ${l.qty}`)
    .join('\n');
}

export async function notifyCustomer(o: Order, event: 'new' | 'paid' | OrderStatus, appUrl: string, phone: string) {
  const lang = T[o.lang] ? o.lang : 'uz';
  const fn = T[lang][event];
  if (!fn) return;
  try {
    await tg('sendMessage', {
      chat_id: o.userId,
      text: fn(o, { phone }),
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      ...(appUrl.startsWith('https://')
        ? { reply_markup: { inline_keyboard: [[{ text: T[lang].btn(o, { phone }), web_app: { url: `${appUrl}/?o=${o.id}` } }]] } }
        : {}),
    });
  } catch (e) {
    // mijoz botni bloklagan yoki hali /start bosmagan bo'lishi mumkin
    console.warn('customer notify failed', o.id, (e as Error).message);
  }
}

export const regionName = (i: number) => REGIONS[i]?.uz;
