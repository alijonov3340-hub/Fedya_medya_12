/**
 * Telegram xabarlari: adminga buyurtma (holat tugmalari bilan) va mijozga holat haqida xabar.
 */
import { formatSum, pick, REGIONS, reviewable, STATUS_EMOJI, STATUS_TEXT, variantText } from '../../shared/shop.js';
import type { AdminReview, Lang, Order, OrderItem, OrderStatus } from '../../shared/types.js';
import type { Db } from './db.js';
import { dbAdmins, patchOrder } from './data.js';
import { appUrl, envAdminChats, esc, isHttps, tg, TgError } from './tg.js';

/** "Qora · XL · " — rang/o'lcham bo'lmasa bo'sh */
const variantPrefix = (l: OrderItem, lang: Lang) => {
  const v = variantText(l.colorName, l.size, lang);
  return v ? `${v} · ` : '';
};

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
      `${i + 1}. <b>${esc(pick(l.name, 'uz'))}</b>\n    ${esc(variantPrefix(l, 'uz'))}${l.qty} × ${formatSum(l.price)} = <b>${formatSum(
        l.price * l.qty,
      )}</b>`,
  );
  const fee = o.deliveryFee == null ? 'operator aytadi' : o.deliveryFee === 0 ? 'bepul' : formatSum(o.deliveryFee);
  const pay =
    o.payMethod === 'online'
      ? `💳 To'lov: onlayn — ${o.paid ? "✅ <b>to'langan</b>" : "⏳ to'lanmagan"}`
      : `💵 To'lov: naqd, qabul qilganda${o.paid ? " — ✅ <b>to'langan</b>" : ''}`;
  const tgUser = o.customer.username
    ? `@${esc(o.customer.username)}`
    : `<a href="tg://user?id=${o.userId}">${esc(o.customer.tgName || 'profil')}</a>`;
  const tgLine = !o.userId
    ? `🌐 <b>Saytdan berilgan</b> — mijoz Telegram'ini ulamagan, telefon orqali bog'laning`
    : `${o.web ? '🌐 Saytdan · ' : ''}Telegram: ${tgUser} (ID <code>${o.userId}</code>)`;
  return [
    head,
    `<i>${esc(fmtDate(o.createdAt))} · ${esc(shopName)}${o.web ? ' · 🌐 sayt' : ''}</i>`,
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
    tgLine,
    `Holat: ${STATUS_EMOJI[o.status]} <b>${esc(pick(STATUS_TEXT[o.status], 'uz'))}</b>`,
    o.received
      ? `🤝 Mijoz qabul qilganini tasdiqladi · ${esc(fmtDate(o.received.at))}`
      : o.receiveIssue
        ? `⚠️ <b>Mijoz buyurtmani olmaganini aytdi</b> · ${esc(fmtDate(o.receiveIssue.at))}`
        : null,
  ]
    .filter((l) => l !== null)
    .join('\n');
}

/** Mijozga Telegram'da yozish havolasi (saytdan berilgan va Telegram ulanmagan buyurtmada — yo'q) */
export const customerContact = (o: Order): string | null =>
  o.customer.username ? `https://t.me/${o.customer.username}` : o.userId ? `tg://user?id=${o.userId}` : null;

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
  const contact = customerContact(o);
  const panel = panelButton(o);
  const last = [...(contact ? [{ text: '💬 Mijozga yozish', url: contact }] : []), ...(panel ? [panel] : [])];
  if (last.length) rows.push(last);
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

type CustomerEvent = 'new' | 'paid' | OrderStatus | 'courier' | 'linked';
type Fn = (o: Order, extra: { phone: string }) => string;

const L: Record<Lang, Record<'courier' | 'yes' | 'no' | 'got' | 'btn' | 'rate' | 'rateText' | 'product', string>> = {
  uz: {
    courier: 'Yetkazib beruvchi', yes: '✅ Ha, oldim', no: '❌ Olmadim', got: '✅ Buyurtmani oldim', btn: "📦 Buyurtmani ko'rish",
    rate: "⭐ Baho qo'yish", rateText: "⭐ Mahsulotlarga baho qo'ying — fikringiz boshqa xaridorlarga yordam beradi.", product: "🛍 Mahsulotni ko'rish",
  },
  ru: {
    courier: 'Курьер', yes: '✅ Да, получил', no: '❌ Не получил', got: '✅ Я получил заказ', btn: '📦 Посмотреть заказ',
    rate: '⭐ Оценить товары', rateText: '⭐ Оцените товары — ваш отзыв поможет другим покупателям.', product: '🛍 Открыть товар',
  },
  en: {
    courier: 'Courier', yes: '✅ Yes, received', no: '❌ Not received', got: '✅ I received my order', btn: '📦 View order',
    rate: '⭐ Rate your items', rateText: '⭐ Rate your items — your review helps other shoppers.', product: '🛍 View product',
  },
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
    new: (o) => `✅ <b>Buyurtmangiz qabul qilindi!</b>\n\n${receipt(o, 'uz')}\n\nOperatorimiz tez orada siz bilan bog'lanadi.`,
    paid: (o) => `💳 <b>To'lov qabul qilindi!</b>\n\n${receipt(o, 'uz')}\n\nOperatorimiz tez orada siz bilan bog'lanadi.`,
    linked: (o) =>
      `🔗 <b>Saytdagi buyurtmangiz Telegram'ga ulandi.</b>\n\n${receipt(o, 'uz', true)}\n\n🔔 Buyurtma holati o'zgarsa, shu yerga xabar keladi.`,
    pending_payment: () => '',
    confirmed: (o) => `✅ Buyurtmangiz <b>#${o.id}</b> tasdiqlandi. Tez orada yo'lga chiqadi.`,
    shipping: (o) =>
      `🚚 Buyurtmangiz <b>#${o.id}</b> yo'lga chiqdi!${courierBlock(o, 'uz')}\n\nBuyurtmani olganingizda pastdagi tugma orqali tasdiqlang.`,
    delivered: (o) =>
      o.received
        ? `📦 Buyurtmangiz <b>#${o.id}</b> yetkazildi. Xaridingiz uchun rahmat! 🙌\n\n${L.uz.rateText}`
        : `📦 Buyurtmangiz <b>#${o.id}</b> yetkazildi.\n\nBuyurtmani oldingizmi? Iltimos, tasdiqlang 👇`,
    cancelled: (o, x) => `❌ Buyurtmangiz <b>#${o.id}</b> bekor qilindi.${x.phone ? `\nSavollar bo'lsa: ${esc(x.phone)}` : ''}`,
    courier: (o) => `🛵 Buyurtmangiz <b>#${o.id}</b> — yetkazib beruvchi ma'lumotlari:${courierBlock(o, 'uz')}`,
    receivedDone: (o) => `✅ Buyurtma <b>#${o.id}</b> qabul qilinganini tasdiqladingiz. Xaridingiz uchun rahmat! 🙌\n\n${L.uz.rateText}`,
    issueDone: (o, x) =>
      `⚠️ Buyurtma <b>#${o.id}</b>ni olmaganingiz haqida xabar berdingiz. Operatorimiz tez orada siz bilan bog'lanadi.` +
      `${x.phone ? `\n📞 ${esc(x.phone)}` : ''}\n\nBuyurtmani olsangiz, pastdagi tugmani bosing.`,
  },
  ru: {
    new: (o) => `✅ <b>Ваш заказ принят!</b>\n\n${receipt(o, 'ru')}\n\nНаш оператор скоро свяжется с вами.`,
    paid: (o) => `💳 <b>Оплата получена!</b>\n\n${receipt(o, 'ru')}\n\nНаш оператор скоро свяжется с вами.`,
    linked: (o) =>
      `🔗 <b>Ваш заказ с сайта привязан к Telegram.</b>\n\n${receipt(o, 'ru', true)}\n\n🔔 Когда статус заказа изменится, мы напишем сюда.`,
    pending_payment: () => '',
    confirmed: (o) => `✅ Ваш заказ <b>#${o.id}</b> подтверждён. Скоро отправим.`,
    shipping: (o) => `🚚 Ваш заказ <b>#${o.id}</b> в пути!${courierBlock(o, 'ru')}\n\nКогда получите заказ, подтвердите это кнопкой ниже.`,
    delivered: (o) =>
      o.received
        ? `📦 Ваш заказ <b>#${o.id}</b> доставлен. Спасибо за покупку! 🙌\n\n${L.ru.rateText}`
        : `📦 Ваш заказ <b>#${o.id}</b> доставлен.\n\nВы получили заказ? Пожалуйста, подтвердите 👇`,
    cancelled: (o, x) => `❌ Ваш заказ <b>#${o.id}</b> отменён.${x.phone ? `\nЕсли есть вопросы: ${esc(x.phone)}` : ''}`,
    courier: (o) => `🛵 Ваш заказ <b>#${o.id}</b> — данные курьера:${courierBlock(o, 'ru')}`,
    receivedDone: (o) => `✅ Вы подтвердили получение заказа <b>#${o.id}</b>. Спасибо за покупку! 🙌\n\n${L.ru.rateText}`,
    issueDone: (o, x) =>
      `⚠️ Вы сообщили, что не получили заказ <b>#${o.id}</b>. Наш оператор скоро свяжется с вами.` +
      `${x.phone ? `\n📞 ${esc(x.phone)}` : ''}\n\nЕсли получите заказ — нажмите кнопку ниже.`,
  },
  en: {
    new: (o) => `✅ <b>Your order is placed!</b>\n\n${receipt(o, 'en')}\n\nOur operator will contact you shortly.`,
    paid: (o) => `💳 <b>Payment received!</b>\n\n${receipt(o, 'en')}\n\nOur operator will contact you shortly.`,
    linked: (o) =>
      `🔗 <b>Your website order is now linked to Telegram.</b>\n\n${receipt(o, 'en', true)}\n\n🔔 We'll message you here when the order status changes.`,
    pending_payment: () => '',
    confirmed: (o) => `✅ Your order <b>#${o.id}</b> is confirmed and will ship soon.`,
    shipping: (o) => `🚚 Your order <b>#${o.id}</b> is on its way!${courierBlock(o, 'en')}\n\nOnce you receive it, please confirm with the button below.`,
    delivered: (o) =>
      o.received
        ? `📦 Your order <b>#${o.id}</b> was delivered. Thank you for shopping with us! 🙌\n\n${L.en.rateText}`
        : `📦 Your order <b>#${o.id}</b> was delivered.\n\nDid you receive it? Please confirm 👇`,
    cancelled: (o, x) => `❌ Your order <b>#${o.id}</b> was cancelled.${x.phone ? `\nQuestions? ${esc(x.phone)}` : ''}`,
    courier: (o) => `🛵 Your order <b>#${o.id}</b> — courier details:${courierBlock(o, 'en')}`,
    receivedDone: (o) => `✅ You confirmed receiving order <b>#${o.id}</b>. Thank you for shopping with us! 🙌\n\n${L.en.rateText}`,
    issueDone: (o, x) =>
      `⚠️ You reported that order <b>#${o.id}</b> was not received. Our operator will contact you shortly.` +
      `${x.phone ? `\n📞 ${esc(x.phone)}` : ''}\n\nIf you receive it, tap the button below.`,
  },
};

const RC: Record<
  Lang,
  Record<'title' | 'goods' | 'discount' | 'delivery' | 'total' | 'pay' | 'cash' | 'online' | 'paid' | 'status' | 'free' | 'operator' | 'city' | 'post', string> & {
    more: (n: number) => string;
  }
> = {
  uz: {
    title: 'Buyurtma cheki', goods: 'Mahsulotlar', discount: 'Chegirma', delivery: 'Yetkazib berish', total: 'Jami', pay: "To'lov",
    cash: 'naqd, qabul qilganda', online: 'onlayn', paid: "to'langan ✅", status: 'Holat', free: 'bepul', operator: 'operator aytadi',
    city: 'Buxoro viloyati, Peshku tumani — kuryer', post: 'pochta', more: (n) => `… yana ${n} ta mahsulot`,
  },
  ru: {
    title: 'Чек заказа', goods: 'Товары', discount: 'Скидка', delivery: 'Доставка', total: 'Итого', pay: 'Оплата',
    cash: 'наличными при получении', online: 'онлайн', paid: 'оплачено ✅', status: 'Статус', free: 'бесплатно', operator: 'уточнит оператор',
    city: 'Бухарская область, Пешкунский район — курьер', post: 'почта', more: (n) => `… и ещё ${n} шт.`,
  },
  en: {
    title: 'Order receipt', goods: 'Items', discount: 'Discount', delivery: 'Delivery', total: 'Total', pay: 'Payment',
    cash: 'cash on delivery', online: 'online', paid: 'paid ✅', status: 'Status', free: 'free', operator: 'operator will confirm',
    city: 'Peshku district, Bukhara region — courier', post: 'post', more: (n) => `… and ${n} more`,
  },
};

/** Mijozga yuboriladigan chek: mahsulotlar, narxlar, yetkazish va to'lov (Telegram xabari 4096 belgidan oshmasin) */
function receipt(o: Order, lang: Lang, withStatus = false): string {
  const r = RC[lang];
  const MAX = 20;
  const lines = o.items
    .slice(0, MAX)
    .map(
      (l, i) =>
        `${i + 1}. ${esc(pick(l.name, lang))}\n    ${esc(variantPrefix(l, lang))}${l.qty} × ${formatSum(l.price, lang)} = <b>${formatSum(l.price * l.qty, lang)}</b>`,
    );
  if (o.items.length > MAX) lines.push(r.more(o.items.length - MAX));
  const fee = o.deliveryFee == null ? r.operator : o.deliveryFee === 0 ? r.free : formatSum(o.deliveryFee, lang);
  const ri = REGIONS.findIndex((x) => x.uz === o.delivery.region);
  const region = ri >= 0 ? pick(REGIONS[ri], lang) : o.delivery.region || '';
  return [
    `🧾 <b>${r.title} #${esc(o.id)}</b>`,
    `<i>${esc(fmtDate(o.createdAt))}</i>`,
    '',
    ...lines,
    '',
    `${r.goods}: ${formatSum(o.subtotal, lang)}`,
    o.discount ? `${r.discount}${o.promo ? ` (${esc(o.promo)})` : ''}: −${formatSum(o.discount, lang)}` : null,
    `${r.delivery}: ${fee}`,
    `💰 <b>${r.total}: ${formatSum(o.total, lang)}</b>`,
    `${o.payMethod === 'online' ? '💳' : '💵'} ${r.pay}: ${o.payMethod === 'online' ? r.online : r.cash}${o.paid ? ` — ${r.paid}` : ''}`,
    '',
    `👤 ${esc(o.customer.name)} · 📞 ${esc(o.customer.phone)}`,
    o.delivery.method === 'city' ? `🚚 ${r.city}` : `📮 ${esc(region)} — ${r.post}`,
    `📍 ${esc(o.delivery.address)}`,
    withStatus ? `\n${r.status}: ${STATUS_EMOJI[o.status]} <b>${esc(pick(STATUS_TEXT[o.status], lang))}</b>` : null,
  ]
    .filter((x) => x !== null)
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
  if (url.startsWith('https://')) {
    if (o.received && reviewable(o)) rows.push([{ text: L[lang].rate, web_app: { url: `${url}/?o=${o.id}&rate=1` } }]);
    rows.push([{ text: L[lang].btn, web_app: { url: `${url}/?o=${o.id}` } }]);
  }
  return rows;
}

/* ---------------- sharhlar ---------------- */

/** Adminlarga: yangi sharh (past baho — alohida belgi bilan) */
export async function notifyNewReview(d: Db, r: AdminReview, productName: string, url: string) {
  const st = '★'.repeat(r.rating) + '☆'.repeat(5 - r.rating);
  const text =
    `${r.rating <= 2 ? '⚠️' : '⭐'} <b>Yangi sharh</b> — ${st} (${r.rating}/5)\n` +
    `🛍 <b>${esc(productName)}</b>\n` +
    (r.text ? `\n«${esc(r.text.length > 600 ? r.text.slice(0, 600) + '…' : r.text)}»\n` : '') +
    `\n👤 ${esc(r.customer.name)}${r.anon ? ' (ismsiz)' : ''} · #${esc(r.orderId)}` +
    (r.rating <= 3 ? `\n\nPanelda javob yozishingiz yoki sharhni yashirishingiz mumkin.` : '');
  const kb: Kb = isHttps(url) ? [[{ text: '💬 Sharhlar', web_app: { url: `${url}/?admin=1&ar=1` } }]] : [];
  await notifyAdmins(d, text, kb);
}

/** Mijozga: do'kon sharhiga javob berdi */
export async function notifyReviewReply(o: Order, r: AdminReview, productName: string, url: string) {
  if (!o.userId || !r.reply) return;
  const lang = langOf(o);
  const head = { uz: "💬 Do'kon sharhingizga javob berdi", ru: '💬 Магазин ответил на ваш отзыв', en: '💬 The shop replied to your review' }[lang];
  const text = `${head}\n\n🛍 <b>${esc(productName)}</b>\n${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}\n\n${esc(r.reply.text)}`;
  const kb: Kb = url.startsWith('https://') ? [[{ text: L[lang].product, web_app: { url: `${url}/?p=${encodeURIComponent(r.productId)}` } }]] : [];
  await tg('sendMessage', {
    chat_id: o.userId,
    text,
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    ...(kb.length ? { reply_markup: { inline_keyboard: kb } } : {}),
  }).catch((e) => console.warn('review reply notify failed', r.id, (e as Error).message));
}

export async function notifyCustomer(o: Order, event: CustomerEvent, url: string, phone: string) {
  // saytdan berilgan va Telegram'i ulanmagan buyurtma: botdan yozadigan joy yo'q
  if (!o.userId) return;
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
