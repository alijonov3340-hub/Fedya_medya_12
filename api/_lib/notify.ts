/**
 * Telegram xabarlari: adminga buyurtma (holat tugmalari bilan) va mijozga holat haqida xabar.
 */
import { formatSum, pick, REGIONS, STATUS_EMOJI, STATUS_TEXT } from '../../shared/shop.js';
import type { Lang, Order, OrderStatus } from '../../shared/types.js';
import type { Db } from './db.js';
import { dbAdmins, patchOrder } from './data.js';
import { appUrl, envAdminChats, esc, isHttps, tg, TgError } from './tg.js';

type Btn = { text: string; callback_data?: string; url?: string; web_app?: { url: string } };
type Kb = Btn[][];

/** web_app tugmasi faqat shaxsiy chatda ishlaydi; guruhda va xatoda (400) — olib tashlanadi */
const risky = (b: Btn) => !!b.web_app || !!b.url?.startsWith('tg://');
const stripRisky = (kb: Kb) => kb.map((r) => r.filter((b) => !risky(b))).filter((r) => r.length);
const forChat = (kb: Kb, chat: string | number) => (String(chat).startsWith('-') ? kb.map((r) => r.filter((b) => !b.web_app)).filter((r) => r.length) : kb);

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
    o.courier
      ? `🛵 Yetkazib beruvchi: <b>${esc(o.courier.name || '—')}</b>${o.courier.phone ? ` · ${esc(o.courier.phone)}` : ''}${o.courier.note ? `\n    ${esc(o.courier.note)}` : ''}`
      : null,
    '',
    `Telegram: ${tgLine} (ID <code>${o.userId}</code>)`,
    `Holat: ${STATUS_EMOJI[o.status]} <b>${esc(pick(STATUS_TEXT[o.status], 'uz'))}</b>`,
    o.received
      ? `🤝 Mijoz qabul qilganini tasdiqladi · ${esc(fmtDate(o.received.at))}`
      : o.receiveIssue
        ? `⚠️ <b>Mijoz buyurtmani olmaganini aytdi</b> · ${esc(fmtDate(o.receiveIssue.at))}`
        : null,
    o.sms ? (o.sms.ok ? `📩 SMS yuborildi${smsState(o.sms.status)}` : `📩 SMS yuborilmadi: ${esc(o.sms.error || '')}`) : null,
  ]
    .filter((l) => l !== null)
    .join('\n');
}

const smsState = (st?: string) =>
  !st ? '' : st === 'DELIVRD' ? ' · yetkazildi ✅' : /UNDELIV|REJECT|EXPIRED|FAIL/i.test(st) ? ` · yetkazilmadi (${esc(st)})` : '';

/** Admin panelda shu buyurtmani ochadigan tugma (faqat https manzilda) */
export function panelButton(o: Order, text = '⚙️ Panelda ochish'): Btn | null {
  const url = appUrl();
  return isHttps(url) ? { text, web_app: { url: `${url}/?admin=1&ao=${encodeURIComponent(o.id)}` } } : null;
}

export function adminKeyboard(o: Order, confirmCancel = false): Kb {
  const rows: Kb = [];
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
  const panel = panelButton(o);
  rows.push([{ text: '💬 Mijozga yozish', url: contact }, ...(panel ? [panel] : [])]);
  return rows;
}

/** Buyurtma xabari yuboriladigan chatlar: ADMIN_CHAT_ID + admin paneldan qo'shilgan adminlar. */
export async function adminTargets(d: Db | null): Promise<string[]> {
  const set = new Set(envAdminChats());
  for (const a of await dbAdmins(d)) set.add(String(a.id));
  return [...set];
}

async function sendWithFallback(chat: string | number, text: string, keyboard: Kb) {
  const kb = forChat(keyboard, chat);
  try {
    return await tg<{ message_id: number }>('sendMessage', {
      chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true },
      reply_markup: { inline_keyboard: kb },
    });
  } catch (e) {
    // tg://user havolasi yoki web_app tugmasi ba'zan rad etiladi — ularsiz qayta yuboramiz
    if (e instanceof TgError && e.code === 400 && kb.some((r) => r.some(risky))) {
      return tg<{ message_id: number }>('sendMessage', {
        chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true },
        reply_markup: { inline_keyboard: stripRisky(kb) },
      });
    }
    throw e;
  }
}

/** Barcha adminlarga qisqa xabar (masalan: mijoz buyurtmani olmaganini aytdi). */
export async function notifyAdmins(d: Db | null, text: string, keyboard: Kb = []) {
  for (const chat of await adminTargets(d)) {
    await sendWithFallback(chat, text, keyboard).catch((e) => console.warn('admin alert failed', chat, (e as Error).message));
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
  const all = adminKeyboard(o);
  await Promise.all(
    (o.adminMsgs || []).map(async (m) => {
      const kb = forChat(all, m.chat);
      try {
        await tg('editMessageText', {
          chat_id: m.chat, message_id: m.id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true },
          reply_markup: { inline_keyboard: kb },
        });
      } catch (e) {
        const msg = (e as Error).message;
        if (/not modified/i.test(msg)) return;
        if (e instanceof TgError && e.code === 400 && kb.some((r) => r.some(risky))) {
          await tg('editMessageText', {
            chat_id: m.chat, message_id: m.id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true },
            reply_markup: { inline_keyboard: stripRisky(kb) },
          }).catch(() => {});
        }
      }
    }),
  );
}

/* ---------------- mijozga xabarlar ---------------- */

type CustomerEvent = 'new' | 'paid' | OrderStatus | 'courier';
type Fn = (o: Order, extra: { phone: string }) => string;

const L: Record<Lang, Record<'courier' | 'yes' | 'no' | 'got' | 'btn', string>> = {
  uz: { courier: 'Yetkazib beruvchi', yes: '✅ Ha, oldim', no: '❌ Olmadim', got: '✅ Buyurtmani oldim', btn: "📦 Buyurtmani ko'rish" },
  ru: { courier: 'Курьер', yes: '✅ Да, получил', no: '❌ Не получил', got: '✅ Я получил заказ', btn: '📦 Посмотреть заказ' },
  en: { courier: 'Courier', yes: '✅ Yes, received', no: '❌ Not received', got: '✅ I received my order', btn: '📦 View order' },
};

/** Yetkazib beruvchi haqida qatorlar (bo'sh satrdan boshlanadi) */
function courierBlock(o: Order, lang: Lang): string {
  const c = o.courier;
  if (!c) return '';
  return [
    '',
    `🛵 ${L[lang].courier}: <b>${esc(c.name || '—')}</b>`,
    c.phone ? `📞 ${esc(c.phone)}` : null,
    c.note ? `📝 ${esc(c.note)}` : null,
  ]
    .filter((x) => x !== null)
    .join('\n');
}

const T: Record<Lang, Record<CustomerEvent | 'receivedDone' | 'issueDone', Fn>> = {
  uz: {
    new: (o) =>
      `✅ <b>Buyurtmangiz qabul qilindi!</b>\nBuyurtma raqami: <b>#${o.id}</b>\n\n${itemsList(o, 'uz')}\n\nJami: <b>${formatSum(o.total, 'uz')}</b>\n` +
      `To'lov: ${o.payMethod === 'online' ? "onlayn — to'langan ✅" : 'naqd, qabul qilganda'}\n\nOperatorimiz tez orada siz bilan bog'lanadi.`,
    paid: (o) => `💳 <b>To'lov qabul qilindi!</b>\nBuyurtma <b>#${o.id}</b> · ${formatSum(o.total, 'uz')}\n\n${itemsList(o, 'uz')}\n\nOperatorimiz tez orada siz bilan bog'lanadi.`,
    pending_payment: () => '',
    confirmed: (o) => `✅ Buyurtmangiz <b>#${o.id}</b> tasdiqlandi. Tez orada yo'lga chiqadi.`,
    shipping: (o) =>
      `🚚 Buyurtmangiz <b>#${o.id}</b> yo'lga chiqdi!${courierBlock(o, 'uz')}\n\nBuyurtmani olganingizda pastdagi tugma orqali tasdiqlang.`,
    delivered: (o) =>
      o.received
        ? `📦 Buyurtmangiz <b>#${o.id}</b> yetkazildi. Xaridingiz uchun rahmat! 🙌`
        : `📦 Buyurtmangiz <b>#${o.id}</b> yetkazildi.\n\nBuyurtmani oldingizmi? Iltimos, tasdiqlang 👇`,
    cancelled: (o, x) => `❌ Buyurtmangiz <b>#${o.id}</b> bekor qilindi.${x.phone ? `\nSavollar bo'lsa: ${esc(x.phone)}` : ''}`,
    courier: (o) => `🛵 Buyurtmangiz <b>#${o.id}</b> — yetkazib beruvchi ma'lumotlari:${courierBlock(o, 'uz')}`,
    receivedDone: (o) => `✅ Buyurtma <b>#${o.id}</b> qabul qilinganini tasdiqladingiz. Xaridingiz uchun rahmat! 🙌`,
    issueDone: (o, x) =>
      `⚠️ Buyurtma <b>#${o.id}</b>ni olmaganingiz haqida xabar berdingiz. Operatorimiz tez orada siz bilan bog'lanadi.` +
      `${x.phone ? `\n📞 ${esc(x.phone)}` : ''}\n\nBuyurtmani olsangiz, pastdagi tugmani bosing.`,
  },
  ru: {
    new: (o) =>
      `✅ <b>Ваш заказ принят!</b>\nНомер заказа: <b>#${o.id}</b>\n\n${itemsList(o, 'ru')}\n\nИтого: <b>${formatSum(o.total, 'ru')}</b>\n` +
      `Оплата: ${o.payMethod === 'online' ? 'онлайн — оплачено ✅' : 'наличными при получении'}\n\nНаш оператор скоро свяжется с вами.`,
    paid: (o) => `💳 <b>Оплата получена!</b>\nЗаказ <b>#${o.id}</b> · ${formatSum(o.total, 'ru')}\n\n${itemsList(o, 'ru')}\n\nНаш оператор скоро свяжется с вами.`,
    pending_payment: () => '',
    confirmed: (o) => `✅ Ваш заказ <b>#${o.id}</b> подтверждён. Скоро отправим.`,
    shipping: (o) => `🚚 Ваш заказ <b>#${o.id}</b> в пути!${courierBlock(o, 'ru')}\n\nКогда получите заказ, подтвердите это кнопкой ниже.`,
    delivered: (o) =>
      o.received
        ? `📦 Ваш заказ <b>#${o.id}</b> доставлен. Спасибо за покупку! 🙌`
        : `📦 Ваш заказ <b>#${o.id}</b> доставлен.\n\nВы получили заказ? Пожалуйста, подтвердите 👇`,
    cancelled: (o, x) => `❌ Ваш заказ <b>#${o.id}</b> отменён.${x.phone ? `\nЕсли есть вопросы: ${esc(x.phone)}` : ''}`,
    courier: (o) => `🛵 Ваш заказ <b>#${o.id}</b> — данные курьера:${courierBlock(o, 'ru')}`,
    receivedDone: (o) => `✅ Вы подтвердили получение заказа <b>#${o.id}</b>. Спасибо за покупку! 🙌`,
    issueDone: (o, x) =>
      `⚠️ Вы сообщили, что не получили заказ <b>#${o.id}</b>. Наш оператор скоро свяжется с вами.` +
      `${x.phone ? `\n📞 ${esc(x.phone)}` : ''}\n\nЕсли получите заказ — нажмите кнопку ниже.`,
  },
  en: {
    new: (o) =>
      `✅ <b>Your order is placed!</b>\nOrder number: <b>#${o.id}</b>\n\n${itemsList(o, 'en')}\n\nTotal: <b>${formatSum(o.total, 'en')}</b>\n` +
      `Payment: ${o.payMethod === 'online' ? 'online — paid ✅' : 'cash on delivery'}\n\nOur operator will contact you shortly.`,
    paid: (o) => `💳 <b>Payment received!</b>\nOrder <b>#${o.id}</b> · ${formatSum(o.total, 'en')}\n\n${itemsList(o, 'en')}\n\nOur operator will contact you shortly.`,
    pending_payment: () => '',
    confirmed: (o) => `✅ Your order <b>#${o.id}</b> is confirmed and will ship soon.`,
    shipping: (o) => `🚚 Your order <b>#${o.id}</b> is on its way!${courierBlock(o, 'en')}\n\nOnce you receive it, please confirm with the button below.`,
    delivered: (o) =>
      o.received
        ? `📦 Your order <b>#${o.id}</b> was delivered. Thank you for shopping with us! 🙌`
        : `📦 Your order <b>#${o.id}</b> was delivered.\n\nDid you receive it? Please confirm 👇`,
    cancelled: (o, x) => `❌ Your order <b>#${o.id}</b> was cancelled.${x.phone ? `\nQuestions? ${esc(x.phone)}` : ''}`,
    courier: (o) => `🛵 Your order <b>#${o.id}</b> — courier details:${courierBlock(o, 'en')}`,
    receivedDone: (o) => `✅ You confirmed receiving order <b>#${o.id}</b>. Thank you for shopping with us! 🙌`,
    issueDone: (o, x) =>
      `⚠️ You reported that order <b>#${o.id}</b> was not received. Our operator will contact you shortly.` +
      `${x.phone ? `\n📞 ${esc(x.phone)}` : ''}\n\nIf you receive it, tap the button below.`,
  },
};

function itemsList(o: Order, lang: Lang) {
  return o.items
    .map((l) => `• ${esc(pick(l.name, lang))} — ${esc(pick(l.colorName, lang))}, ${esc(l.size)} × ${l.qty}`)
    .join('\n');
}

const langOf = (o: Order): Lang => (T[o.lang] ? o.lang : 'uz');

/** Mijoz xabaridagi tugmalar: buyurtma holatiga qarab "oldim / olmadim" va "Buyurtmani ko'rish" */
export function customerKeyboard(o: Order, url: string): Kb {
  const lang = langOf(o);
  const rows: Kb = [];
  if (!o.received && o.status === 'shipping') rows.push([{ text: L[lang].got, callback_data: `r:${o.id}:y` }]);
  else if (!o.received && o.status === 'delivered') {
    rows.push(
      o.receiveIssue
        ? [{ text: L[lang].got, callback_data: `r:${o.id}:y` }]
        : [
            { text: L[lang].yes, callback_data: `r:${o.id}:y` },
            { text: L[lang].no, callback_data: `r:${o.id}:n` },
          ],
    );
  }
  if (url.startsWith('https://')) rows.push([{ text: L[lang].btn, web_app: { url: `${url}/?o=${o.id}` } }]);
  return rows;
}

export async function notifyCustomer(o: Order, event: CustomerEvent, url: string, phone: string) {
  const lang = langOf(o);
  const text = T[lang][event]?.(o, { phone });
  if (!text) return;
  const kb = customerKeyboard(o, url);
  try {
    await tg('sendMessage', {
      chat_id: o.userId,
      text,
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      ...(kb.length ? { reply_markup: { inline_keyboard: kb } } : {}),
    });
  } catch (e) {
    // mijoz botni bloklagan yoki hali /start bosmagan bo'lishi mumkin
    console.warn('customer notify failed', o.id, (e as Error).message);
  }
}

/** Mijoz bot tugmasini bosgach, o'sha xabarni natija bilan almashtiradi. */
export async function showReceiptResult(chat: number, messageId: number, o: Order, url: string, phone: string) {
  const lang = langOf(o);
  const text = o.received ? T[lang].receivedDone(o, { phone }) : o.receiveIssue ? T[lang].issueDone(o, { phone }) : T[lang].delivered(o, { phone });
  const kb = customerKeyboard(o, url);
  await tg('editMessageText', {
    chat_id: chat,
    message_id: messageId,
    text,
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    reply_markup: { inline_keyboard: kb },
  }).catch((e) => {
    if (!/not modified/i.test((e as Error).message)) console.warn('receipt edit failed', o.id, (e as Error).message);
  });
}

export const regionName = (i: number) => REGIONS[i]?.uz;
