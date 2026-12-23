/**
 * Telegram bot webhook'i.
 *  - /start (va havola orqali: p_<mahsulot>, s_<aksiya>, o_<buyurtma>, adm_<taklif>, w_<saytdagi buyurtma>_<kod>), /orders, /help, /admin, /id
 *  - admin xabaridagi holat tugmalari (callback_query)
 *  - mijoz xabaridagi "Buyurtmani oldim / Olmadim" tugmalari (r:<id>:y|n)
 *  - onlayn to'lov: pre_checkout_query va successful_payment
 *  - eski bot (OLD_BOT_TOKEN, o'z maxfiy kaliti bilan): har qanday xabarga "yangi botga ko'chdik" + havola (onLegacyUpdate)
 *  - do'kon kanali: bot kanalga admin qilinsa (my_chat_member) yoki admin kanal postini botga forward qilsa — kanal ulanadi
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { NEXT_STATUS, pick, STATUS_TEXT } from '../shared/shop.js';
import type { Lang, Order } from '../shared/types.js';
import { type Db, getDb, kvDel, kvGet, kvSet } from './_lib/db.js';
import { webLinkOk } from './_lib/auth.js';
import { type AdminEntry, dbAdmins, getOrder, getPricedProducts, isAdmin, linkWebOrder, loadSettings, setOrderPaid, setOrderStatus } from './_lib/data.js';
import { afterNewOrder, afterReceipt, afterStatus, confirmReceipt, reportNotReceived } from './_lib/flow.js';
import { absImage } from './_lib/pay.js';
import { body, HttpError } from './_lib/http.js';
import { adminKeyboard, adminTargets, customerKeyboard, notifyCustomer, refreshAdminMessages, SHORT, showReceiptResult } from './_lib/notify.js';
import { appUrl, botToken, envAdminChats, esc, isHttps, tg, tgWith, webhookSecret } from './_lib/tg.js';
import { legacyToken } from './_lib/setup.js';
import { checkChannel, getChannel, markChannelError, saveChannel } from './_lib/channel.js';
import { isSheetName, rememberImportFile } from './_lib/excel.js';

type OrderX = Order & { adminMsgs?: { chat: string; id: number }[] };
type TgChat = { id: number; type: string; title?: string; username?: string };
type Msg = {
  message_id: number;
  chat: { id: number; type: string };
  from?: { id: number; first_name?: string; last_name?: string; username?: string; language_code?: string };
  text?: string;
  /** kanal postidan forward qilingan xabar (do'kon kanalini ulash uchun) */
  forward_origin?: { type: string; chat?: TgChat };
  forward_from_chat?: TgChat;
  /** fayl (admin Excel jadvalini yuborsa — mahsulotlarni yuklash) */
  document?: { file_id: string; file_name?: string; mime_type?: string; file_size?: number };
  successful_payment?: {
    currency: string;
    total_amount: number;
    invoice_payload: string;
    telegram_payment_charge_id: string;
    provider_payment_charge_id: string;
  };
};

const langOf = (code?: string): Lang => {
  const c = String(code || '').slice(0, 2);
  return c === 'ru' ? 'ru' : c === 'en' ? 'en' : 'uz';
};

const TXT = {
  open: { uz: "🛍 Do'konni ochish", ru: '🛍 Открыть магазин', en: '🛍 Open the store' },
  orders: { uz: '📦 Buyurtmalarim', ru: '📦 Мои заказы', en: '📦 My orders' },
  view: { uz: "👀 Ko'rish", ru: '👀 Смотреть', en: '👀 View' },
  admin: { uz: '⚙️ Admin panel', ru: '⚙️ Админ-панель', en: '⚙️ Admin panel' },
  ordersText: {
    uz: "Buyurtmalaringiz va ularning holatini ko'rish uchun tugmani bosing 👇",
    ru: 'Нажмите кнопку, чтобы посмотреть свои заказы и их статус 👇',
    en: 'Tap the button to see your orders and their status 👇',
  },
  notFound: { uz: 'Mahsulot topilmadi.', ru: 'Товар не найден.', en: 'Product not found.' },
  sale: { uz: 'Aksiya', ru: 'Акция', en: 'Sale' },
  saleText: { uz: "🔥 Aksiya! Chegirmali mahsulotlarni ko'rish uchun tugmani bosing 👇", ru: '🔥 Акция! Нажмите кнопку, чтобы посмотреть товары со скидкой 👇', en: '🔥 Sale! Tap the button to see the discounted products 👇' },
  saleOpen: { uz: "🔥 Aksiyani ko'rish", ru: '🔥 Смотреть акцию', en: '🔥 See the sale' },
  payFail: {
    uz: "Buyurtma o'zgargan yoki bekor qilingan. Ilovani qayta oching.",
    ru: 'Заказ изменился или отменён. Откройте приложение заново.',
    en: 'The order has changed or was cancelled. Please reopen the app.',
  },
  receivedOk: { uz: 'Rahmat! Tasdiqlandi ✅', ru: 'Спасибо! Подтверждено ✅', en: 'Thank you! Confirmed ✅' },
  issueOk: {
    uz: "Xabaringiz yuborildi. Operatorimiz siz bilan bog'lanadi.",
    ru: 'Сообщение отправлено. Наш оператор свяжется с вами.',
    en: 'Reported. Our operator will contact you.',
  },
  already: { uz: 'Siz buni allaqachon tasdiqlagansiz ✅', ru: 'Вы уже подтвердили получение ✅', en: 'You have already confirmed it ✅' },
  receiptNA: {
    uz: 'Bu buyurtma uchun bu amal hozir mavjud emas.',
    ru: 'Это действие сейчас недоступно для этого заказа.',
    en: 'This action is not available for this order now.',
  },
  notYours: { uz: 'Bu tugma boshqa buyurtma uchun.', ru: 'Эта кнопка для другого заказа.', en: 'This button is for another order.' },
  linkBad: {
    uz: "⚠️ Havola noto'g'ri yoki buyurtma topilmadi.",
    ru: '⚠️ Ссылка неверная или заказ не найден.',
    en: '⚠️ The link is invalid or the order was not found.',
  },
  linkTaken: {
    uz: "⚠️ Bu buyurtma boshqa Telegram hisobiga ulangan. Savollar bo'lsa, do'konga murojaat qiling.",
    ru: '⚠️ Этот заказ уже привязан к другому аккаунту Telegram. Если есть вопросы, свяжитесь с магазином.',
    en: '⚠️ This order is already linked to another Telegram account. Please contact the shop if you have questions.',
  },
};

function greeting(lang: Lang, name: string, s: Awaited<ReturnType<typeof loadSettings>> | null) {
  const shop = s?.stored.shopName || 'Alif Market';
  // shior oxiridagi nuqta/undov olib tashlanadi — gap ichida keladi
  const tag = s ? pick(s.stored.tagline, lang).trim().replace(/[.!]+$/, '') : '';
  const city = s?.stored.delivery.city.enabled !== false;
  const region = s?.stored.delivery.region.enabled !== false;
  const online = !!s?.pub.payments.online;
  const L = {
    uz: {
      hi: `Assalomu alaykum, ${name}! 👋`,
      // shior har xil bo'lishi mumkin — "...ga" qo'shimchasi faqat do'kon nomiga qo'yiladi
      intro: tag ? `<b>${esc(shop)}</b> — ${esc(tag)}. Xush kelibsiz!` : `<b>${esc(shop)}</b>ga xush kelibsiz!`,
      d: [city && "🚚 Peshku tumani bo'ylab kuryer orqali yetkazib berish", region && '📮 Viloyatlarga pochta orqali'],
      p: online ? `💳 ${esc(s?.pub.payments.onlineLabel || 'Click / Payme')} yoki naqd to'lov` : "💵 To'lov — mahsulotni qabul qilganda",
      end: "Do'konni ochish uchun pastdagi tugmani bosing 👇",
    },
    ru: {
      hi: `Здравствуйте, ${name}! 👋`,
      intro: tag ? `<b>${esc(shop)}</b> — ${esc(tag)}. Добро пожаловать!` : `Добро пожаловать в <b>${esc(shop)}</b>!`,
      d: [city && '🚚 Доставка курьером по Пешкунскому району', region && '📮 В регионы — почтой'],
      p: online ? `💳 Оплата ${esc(s?.pub.payments.onlineLabel || 'Click / Payme')} или наличными` : '💵 Оплата при получении',
      end: 'Нажмите кнопку ниже, чтобы открыть магазин 👇',
    },
    en: {
      hi: `Hello, ${name}! 👋`,
      intro: tag ? `<b>${esc(shop)}</b> — ${esc(tag)}. Welcome!` : `Welcome to <b>${esc(shop)}</b>!`,
      d: [city && '🚚 Courier delivery in Peshku district', region && '📮 Regions — by post'],
      p: online ? `💳 Pay with ${esc(s?.pub.payments.onlineLabel || 'Click / Payme')} or cash` : '💵 Pay on delivery',
      end: 'Tap the button below to open the store 👇',
    },
  }[lang];
  return [L.hi, '', L.intro, '', ...L.d.filter(Boolean), L.p, '', L.end, s?.stored.phone ? `📞 ${esc(s.stored.phone)}` : '']
    .filter((x, i, a) => x !== '' || (i > 0 && a[i - 1] !== ''))
    .join('\n')
    .trim();
}

async function reply(chat: number, text: string, buttons?: { text: string; web_app?: { url: string }; url?: string }[][]) {
  await tg('sendMessage', {
    chat_id: chat,
    text,
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}),
  });
}

async function onMessage(msg: Msg, req: VercelRequest) {
  const chat = msg.chat;
  const text = (msg.text || '').trim();
  const [cmdRaw, payload = ''] = text.split(/\s+/);
  const cmd = cmdRaw.split('@')[0].toLowerCase();
  if (chat.type !== 'private') {
    if (cmd === '/id') await reply(chat.id, `Chat ID: <code>${chat.id}</code>`);
    return;
  }
  const from = msg.from || { id: chat.id };
  const lang = langOf(from.language_code);
  const d = await getDb();
  const s = d ? await loadSettings(d) : null;
  const url = appUrl(req);
  const web = (path = '') => ({ web_app: { url: `${url}/${path}` } });

  if (cmd === '/id') return reply(chat.id, `Sizning Telegram ID: <code>${chat.id}</code>`);

  // admin kanal postini forward qildi — do'kon kanalini ulaymiz (yopiq kanallar uchun ham ishlaydi)
  const fwd = msg.forward_origin?.type === 'channel' ? msg.forward_origin.chat : msg.forward_from_chat?.type === 'channel' ? msg.forward_from_chat : null;
  if (fwd && d && (await isAdmin(from.id))) return connectForwarded(d, chat.id, from.id, fwd, url);

  // admin Excel/CSV jadval yubordi — panelda ko'rib chiqib yuklash tugmasi
  if (msg.document && d && (await isAdmin(from.id))) return onSheetFile(d, chat.id, from.id, msg.document, url);

  if (cmd === '/start' && payload.startsWith('adm_') && d) return claimAdmin(d, msg, payload.slice(4), url);

  if (cmd === '/start' && payload.startsWith('w_') && d) return linkFromWeb(d, msg, payload.slice(2), url);

  if (cmd === '/start' && payload.startsWith('p_') && d) {
    const id = payload.slice(2);
    // hozirgi narx — aksiya davom etayotgan bo'lsa, chegirmali
    const p = (await getPricedProducts(d, [id])).get(id);
    if (!p || p.active === false) return reply(chat.id, pick(TXT.notFound, lang), [[{ text: pick(TXT.open, lang), ...web() }]]);
    const money = (n: number) => `${n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ${lang === 'ru' ? 'сум' : lang === 'en' ? 'UZS' : "so'm"}`;
    const price = p.oldPrice && p.oldPrice > p.price ? `<s>${esc(money(p.oldPrice))}</s> <b>${esc(money(p.price))}</b>` : esc(money(p.price));
    const sale = p.sale ? `\n🔥 ${pick(TXT.sale, lang)} −${p.sale.discount}%` : '';
    const caption = `<b>${esc(pick(p.name, lang))}</b>\n${price}${sale}\n\n${esc(pick(p.description, lang)).slice(0, 700)}`;
    const kb = { inline_keyboard: [[{ text: pick(TXT.view, lang), ...web(`?p=${encodeURIComponent(id)}`) }]] };
    const photo = absImage(p.images?.[0]?.url, url);
    if (isHttps(photo)) {
      try {
        await tg('sendPhoto', { chat_id: chat.id, photo, caption, parse_mode: 'HTML', reply_markup: kb });
        return;
      } catch {
        /* rasmsiz yuboramiz */
      }
    }
    return tg('sendMessage', { chat_id: chat.id, text: caption, parse_mode: 'HTML', reply_markup: kb });
  }

  if (cmd === '/start' && /^s_[\w-]{1,60}$/.test(payload)) {
    return reply(chat.id, pick(TXT.saleText, lang), [[{ text: pick(TXT.saleOpen, lang), ...web(`?s=${encodeURIComponent(payload.slice(2))}`) }]]);
  }

  if ((cmd === '/start' && payload.startsWith('o_')) || cmd === '/orders' || (cmd === '/start' && payload === 'orders')) {
    const path = payload.startsWith('o_') ? `?o=${encodeURIComponent(payload.slice(2))}` : '?tab=orders';
    return reply(chat.id, pick(TXT.ordersText, lang), [[{ text: pick(TXT.orders, lang), ...web(path) }]]);
  }

  if (cmd === '/admin') {
    if (await isAdmin(from.id)) return reply(chat.id, 'Admin panelni ochish uchun tugmani bosing 👇', [[{ text: pick(TXT.admin, 'uz'), ...web('?admin=1') }]]);
    return reply(chat.id, "Bu buyruq faqat do'kon adminlari uchun.");
  }

  if (cmd === '/help') {
    const st = s?.stored;
    const lines = [
      `<b>${esc(st?.shopName || 'Alif Market')}</b>`,
      st?.phone ? `📞 ${esc(st.phone)}` : '',
      st && pick(st.hours, lang) ? `🕘 ${esc(pick(st.hours, lang))}` : '',
      st && pick(st.address, lang) ? `📍 ${esc(pick(st.address, lang))}` : '',
      st?.instagram ? `📸 instagram.com/${esc(st.instagram)}` : '',
      st?.telegram ? `✈️ t.me/${esc(st.telegram)}` : '',
    ].filter(Boolean);
    return reply(chat.id, lines.join('\n'), [[{ text: pick(TXT.open, lang), ...web() }]]);
  }

  const name = esc(from.first_name || '');
  return reply(chat.id, greeting(lang, name, s), [
    [{ text: pick(TXT.open, lang), ...web() }],
    [{ text: pick(TXT.orders, lang), ...web('?tab=orders') }],
  ]);
}

async function onSheetFile(d: Db, chat: number, by: number, doc: NonNullable<Msg['document']>, url: string) {
  const name = doc.file_name || 'fayl';
  if (/\.xls$/i.test(name)) {
    return reply(chat, "Bu eski Excel formati (.xls). Excel'da «Saqlash › Boshqa format › Excel kitobi (.xlsx)» qilib, qayta yuboring.");
  }
  if (!isSheetName(name)) {
    return reply(chat, "Mahsulotlarni yuklash uchun Excel (.xlsx) yoki CSV fayl yuboring. Namuna: admin panel → Mahsulotlar → Excel → «Bo'sh shablon».");
  }
  if ((doc.file_size || 0) > 3 * 1024 * 1024) return reply(chat, 'Fayl juda katta (3 MB dan ortiq). Rasmlarni fayl ichiga qo\'ymang — faqat havolasini yozing.');
  const f = await rememberImportFile(d, { fileId: doc.file_id, name, size: doc.file_size || 0, by });
  return reply(chat, `📥 <b>${esc(name)}</b> qabul qilindi.\n\nTugmani bosing — nechta mahsulot qo'shilishi va yangilanishini ko'rsataman, tasdiqlasangiz yuklanadi.`, [
    [{ text: "📥 Ko'rib chiqish va yuklash", web_app: { url: `${url}/?admin=1&ax=${f.k}` } }],
  ]);
}

const channelPanel = (url: string) => [[{ text: '📢 Telegram kanal', web_app: { url: `${url}/?admin=1&ac=1` } }]];

async function connectForwarded(d: Db, chatId: number, by: number, fwd: TgChat, url: string) {
  try {
    const cur = await getChannel(d);
    const ch = await saveChannel(d, await checkChannel(d, fwd.id), by);
    const was = cur && cur.id !== ch.id ? `\n(Oldingi kanal — ${esc(cur.title)} — uzildi.)` : '';
    return reply(
      chatId,
      `✅ <b>${esc(ch.title)}</b> kanali do'konga ulandi.${was}\n\nEndi mahsulotlarni bir tugma bilan kanalga joylashingiz mumkin: Boshqaruv paneli → Telegram kanal.`,
      channelPanel(url),
    );
  } catch (e) {
    const code = e instanceof HttpError ? e.code : '';
    const title = esc(fwd.title || 'Kanal');
    const me = (await botUsername()) || 'bot';
    return reply(
      chatId,
      code === 'channel_no_post'
        ? `❗ Bot <b>${title}</b> kanalida admin, lekin «Xabar joylash» ruxsati o'chiq.\nKanal → Administratorlar → @${esc(me)} → «Post messages» ni yoqing va postni qayta forward qiling.`
        : `❗ Bot <b>${title}</b> kanalida admin emas.\nKanal → Sozlamalar → Administratorlar → Admin qo'shish → @${esc(me)} ni tanlang («Xabar joylash» ruxsati bilan), so'ng postni qayta forward qiling.`,
    );
  }
}

async function botUsername(): Promise<string> {
  try {
    return (await tg<{ username: string }>('getMe')).username;
  } catch {
    return '';
  }
}

/** Bot biror kanalda admin qilindi / chiqarildi */
async function onMyChatMember(u: any, req: VercelRequest) {
  const chat = u?.chat as TgChat | undefined;
  if (!chat || chat.type !== 'channel') return;
  const d = await getDb();
  if (!d) return;
  const nm = u.new_chat_member || {};
  const canPost = nm.status === 'administrator' && nm.can_post_messages !== false;
  const cur = await getChannel(d);
  const by = Number(u.from?.id) || 0;
  const url = appUrl(req);
  const title = esc(chat.title || chat.username || 'Kanal');
  if (canPost) {
    if (cur?.id === chat.id) {
      // huquq qaytarildi yoki kanal nomi o'zgardi
      await saveChannel(d, { id: chat.id, title: (chat.title || cur.title).slice(0, 128), ...(chat.username ? { username: chat.username } : {}) }, cur.by);
      return;
    }
    if (!by || !(await isAdmin(by))) return; // begona odam botni o'z kanaliga qo'shgan — e'tibor bermaymiz
    if (!cur) {
      await saveChannel(d, { id: chat.id, title: (chat.title || 'Kanal').slice(0, 128), ...(chat.username ? { username: chat.username } : {}) }, by);
      await reply(by, `✅ <b>${title}</b> kanali do'konga ulandi.\n\nEndi mahsulotlarni bir tugma bilan kanalga joylashingiz mumkin: Boshqaruv paneli → Telegram kanal.`, channelPanel(url)).catch(() => {});
    } else {
      await reply(
        by,
        `ℹ️ Bot <b>${title}</b> kanaliga admin qilindi, lekin do'konga hozir <b>${esc(cur.title)}</b> kanali ulangan.\n\nAlmashtirish uchun yangi kanaldagi istalgan postni shu botga forward qiling.`,
        channelPanel(url),
      ).catch(() => {});
    }
    return;
  }
  if (cur?.id === chat.id && !cur.error) {
    await markChannelError(d, chat.id, 'not_admin');
    const text = `⚠️ Bot <b>${title}</b> kanalida endi post joylay olmaydi: admin emas yoki «Xabar joylash» ruxsati olingan.\n\nQayta ulash uchun botni kanalga yana admin qiling.`;
    for (const t of await adminTargets(d)) await reply(Number(t), text).catch(() => {});
  }
}

async function claimAdmin(d: Db, msg: Msg, code: string, url: string) {
  const from = msg.from!;
  const inv = await kvGet<{ by: number; exp: number } | null>(d, `inv:${code.replace(/[^\w-]/g, '')}`, null);
  if (!inv || inv.exp < Date.now()) return reply(msg.chat.id, "⚠️ Taklif havolasi eskirgan yoki noto'g'ri. Admindan yangi havola so'rang.");
  const admins = await dbAdmins(d);
  if (!admins.some((a) => a.id === from.id)) {
    const entry: AdminEntry = {
      id: from.id,
      name: [from.first_name, from.last_name].filter(Boolean).join(' ') || String(from.id),
      ...(from.username ? { username: from.username } : {}),
      addedAt: new Date().toISOString(),
      by: inv.by,
    };
    await kvSet(d, 'admins', [...admins, entry]);
  }
  await kvDel(d, `inv:${code}`);
  await reply(
    msg.chat.id,
    "✅ <b>Siz endi do'kon adminisiz!</b>\n\nYangi buyurtmalar shu chatga keladi. Mahsulotlar, buyurtmalar va sozlamalarni admin paneldan boshqarasiz.",
    [[{ text: pick(TXT.admin, 'uz'), web_app: { url: `${url}/?admin=1` } }]],
  );
  await tg('sendMessage', {
    chat_id: inv.by,
    text: `👤 Yangi admin qo'shildi: <b>${esc(from.first_name || '')}</b>${from.username ? ` (@${esc(from.username)})` : ''}`,
    parse_mode: 'HTML',
  }).catch(() => {});
}

/**
 * Saytdan (Telegram'siz) berilgan buyurtma: mijoz "Chekni Telegram'da olish" tugmasini bosib botga keldi.
 * Buyurtma shu Telegram hisobiga ulanadi, chek yuboriladi, keyingi holat xabarlari ham shu yerga keladi.
 */
async function linkFromWeb(d: Db, msg: Msg, rest: string, url: string) {
  const from = msg.from!;
  const lang = langOf(from.language_code);
  const open = [[{ text: pick(TXT.open, lang), web_app: { url: `${url}/` } }]];
  const m = /^([A-Z0-9-]{4,20})_([0-9a-f]{16})$/.exec(rest);
  if (!m || !webLinkOk(m[1], m[2])) return reply(msg.chat.id, pick(TXT.linkBad, lang), open);
  let o = await getOrder(d, m[1]);
  if (!o?.web) return reply(msg.chat.id, pick(TXT.linkBad, lang), open);
  const s = await loadSettings(d);
  if (!o.userId) {
    const u = (await linkWebOrder(d, o.id, from)) as OrderX | null;
    if (u) await refreshAdminMessages(u, s.stored.shopName).catch((e) => console.warn('link refresh', (e as Error).message));
    o = u || (await getOrder(d, o.id));
  }
  if (!o || o.userId !== from.id) return reply(msg.chat.id, pick(TXT.linkTaken, lang), open);
  await notifyCustomer(o, 'linked', url, s.stored.phone);
}

/** Mijoz: "Buyurtmani oldim" (y) yoki "Olmadim" (n). Faqat buyurtma egasi bosishi mumkin. */
async function onReceipt(cq: any, req: VercelRequest, id: string, code: string, answer: (t: string, alert?: boolean) => Promise<unknown>) {
  const d = await getDb();
  const lang = langOf(cq.from?.language_code);
  if (!d) return answer(pick(TXT.receiptNA, lang), true);
  const o = await getOrder(d, id);
  if (!o || o.userId !== cq.from.id) return answer(pick(TXT.notYours, lang), true);
  const L = o.lang || lang;
  const url = appUrl(req);
  const chat = cq.message?.chat?.id as number | undefined;
  const mid = cq.message?.message_id as number | undefined;
  const s = await loadSettings(d);
  try {
    const r = code === 'n' ? await reportNotReceived(d, o, 'bot') : await confirmReceipt(d, o, 'bot');
    await answer(code === 'n' ? pick(TXT.issueOk, L) : r.changed ? pick(TXT.receivedOk, L) : pick(TXT.already, L));
    if (chat && mid) await showReceiptResult(chat, mid, r.order, url, s.stored.phone);
    if (r.changed) await afterReceipt(d, r.order, code === 'n' ? 'issue' : 'received');
  } catch (e) {
    const code2 = e instanceof HttpError ? e.code : '';
    await answer(code2 === 'already_received' ? pick(TXT.already, L) : pick(TXT.receiptNA, L), code2 !== 'already_received');
    const fresh = await getOrder(d, id);
    if (chat && mid && fresh) {
      if (fresh.received) await showReceiptResult(chat, mid, fresh, url, s.stored.phone);
      else {
        await tg('editMessageReplyMarkup', { chat_id: chat, message_id: mid, reply_markup: { inline_keyboard: customerKeyboard(fresh, url) } }).catch(() => {});
      }
    }
    if (!(e instanceof HttpError)) console.error('receipt', e);
  }
}

async function onCallback(cq: any, req: VercelRequest) {
  const data = String(cq.data || '');
  const answer = (text: string, alert = false) =>
    tg('answerCallbackQuery', { callback_query_id: cq.id, text, show_alert: alert }).catch(() => {});
  const [kind, id, code] = data.split(':');
  if (kind === 'r') return onReceipt(cq, req, id, code, answer);
  const chatId = cq.message?.chat?.id;
  const allowed = (await isAdmin(cq.from.id)) || envAdminChats().includes(String(chatId));
  if (!allowed) return answer("Ruxsat yo'q", true);
  const d = await getDb();
  if (!d) return answer("Ma'lumotlar bazasi ulanmagan", true);
  const o = (await getOrder(d, id)) as OrderX | null;
  if (!o) return answer('Buyurtma topilmadi', true);
  const s = await loadSettings(d);
  const here = cq.message ? [{ chat: String(chatId), id: cq.message.message_id as number }] : [];
  const msgs = (o.adminMsgs || []).concat(here.filter((h) => !(o.adminMsgs || []).some((m) => m.chat === h.chat && m.id === h.id)));

  if (kind === 'x' || kind === 'k') {
    await tg('editMessageReplyMarkup', {
      chat_id: chatId,
      message_id: cq.message.message_id,
      reply_markup: { inline_keyboard: adminKeyboard(o, kind === 'x').filter((r) => !r.some((b) => b.url?.startsWith('tg://'))) },
    }).catch(() => {});
    return answer(kind === 'x' ? 'Tasdiqlang' : '');
  }

  if (kind === 's') {
    const to = SHORT[code];
    if (!to || !NEXT_STATUS[o.status].includes(to)) {
      await refreshAdminMessages({ ...o, adminMsgs: msgs }, s.stored.shopName);
      return answer(`Holat allaqachon: ${pick(STATUS_TEXT[o.status], 'uz')}`);
    }
    const u = (await setOrderStatus(d, o.id, o.status, to, cq.from.id)) as OrderX | null;
    if (!u) return answer("Holat boshqa admin tomonidan o'zgartirildi");
    await answer(`✅ ${pick(STATUS_TEXT[to], 'uz')}`);
    await afterStatus(d, { ...u, adminMsgs: msgs }, to, appUrl(req));
    return;
  }

  if (kind === 'p') {
    const u = (await setOrderPaid(d, o.id, true, cq.from.id)) as OrderX | null;
    if (u) await refreshAdminMessages({ ...u, adminMsgs: msgs }, s.stored.shopName);
    return answer("💵 To'lov belgilandi");
  }
  return answer('');
}

async function onPreCheckout(pq: any) {
  const d = await getDb();
  const o = d ? await getOrder(d, String(pq.invoice_payload || '')) : null;
  const ok = !!o && o.status === 'pending_payment' && !o.paid && pq.currency === 'UZS' && Number(pq.total_amount) === o.total * 100;
  await tg(
    'answerPreCheckoutQuery',
    ok
      ? { pre_checkout_query_id: pq.id, ok: true }
      : { pre_checkout_query_id: pq.id, ok: false, error_message: pick(TXT.payFail, langOf(pq.from?.language_code)) },
  );
}

async function onPaid(msg: Msg, req: VercelRequest) {
  const sp = msg.successful_payment!;
  const d = await getDb();
  if (!d) return;
  const s = await loadSettings(d);
  const o = await getOrder(d, sp.invoice_payload);
  if (!o) {
    for (const chat of await adminTargets(d)) {
      await tg('sendMessage', {
        chat_id: chat,
        text: `⚠️ Noma'lum buyurtma uchun to'lov keldi: ${esc(sp.invoice_payload)} · ${sp.total_amount / 100} ${esc(sp.currency)}\nCharge: <code>${esc(sp.provider_payment_charge_id)}</code>`,
        parse_mode: 'HTML',
      }).catch(() => {});
    }
    return;
  }
  if (o.paid) return;
  const payment = {
    chargeId: sp.telegram_payment_charge_id,
    providerChargeId: sp.provider_payment_charge_id,
    paidAt: new Date().toISOString(),
  };
  let u = (await setOrderPaid(d, o.id, true, msg.from?.id, payment)) as OrderX | null;
  if (u && u.status === 'pending_payment') u = ((await setOrderStatus(d, o.id, 'pending_payment', 'new', msg.from?.id)) as OrderX | null) || u;
  if (!u) return;
  if (u.status === 'cancelled') {
    for (const chat of await adminTargets(d)) {
      await tg('sendMessage', {
        chat_id: chat,
        text: `⚠️ Bekor qilingan buyurtma <b>#${esc(o.id)}</b> uchun to'lov keldi. Mijoz bilan bog'lanib, pulni qaytaring yoki buyurtmani tiklang.`,
        parse_mode: 'HTML',
      }).catch(() => {});
    }
    await notifyCustomer(u, 'paid', appUrl(req), s.stored.phone);
    return;
  }
  await afterNewOrder(d, u, appUrl(req), 'paid');
}

/* ---------------- eski bot: "yangi botga ko'chdik" ---------------- */

const MOVED = {
  text: {
    uz: (nu: string) => `🔔 Do'konimiz yangi botga ko'chdi: @${nu}\n\nBuyurtma berish, buyurtmalaringiz va xabarlar endi o'sha botda. Quyidagi tugmani bosing va <b>Start</b> ni bosing.`,
    ru: (nu: string) => `🔔 Наш магазин переехал в новый бот: @${nu}\n\nЗаказы, история и уведомления теперь там. Нажмите кнопку ниже, затем <b>Старт</b>.`,
    en: (nu: string) => `🔔 Our store has moved to a new bot: @${nu}\n\nOrders, history and notifications are there now. Tap the button below, then <b>Start</b>.`,
  },
  btn: { uz: '🛍 Yangi botni ochish', ru: '🛍 Открыть новый бот', en: '🛍 Open the new bot' },
  alert: { uz: "Do'kon yangi botga ko'chdi", ru: 'Магазин переехал в новый бот', en: 'The store has moved to a new bot' },
  pay: {
    uz: "Bu bot endi ishlamaydi — to'lov olinmadi. Yangi botdan buyurtma bering: @",
    ru: 'Этот бот больше не работает — оплата не списана. Оформите заказ в новом боте: @',
    en: 'This bot is no longer used — you were not charged. Please order in the new bot: @',
  },
};

async function newBotUsername(): Promise<string> {
  const d = await getDb();
  const st = d ? await kvGet<{ username?: string } | null>(d, 'bot', null) : null;
  if (st?.username) return st.username;
  return (await tg<{ username: string }>('getMe')).username;
}

async function onLegacyUpdate(update: any, token: string) {
  const tgOld = (method: string, b: Record<string, unknown>) => tgWith(token, method, b);
  const nu = await newBotUsername();
  if (update.pre_checkout_query) {
    const pq = update.pre_checkout_query;
    await tgOld('answerPreCheckoutQuery', { pre_checkout_query_id: pq.id, ok: false, error_message: MOVED.pay[langOf(pq.from?.language_code)] + nu });
    return;
  }
  const cq = update.callback_query;
  const msg: Msg | undefined = update.message || cq?.message;
  const from = cq?.from || update.message?.from;
  const lang = langOf(from?.language_code);
  if (cq) await tgOld('answerCallbackQuery', { callback_query_id: cq.id, text: `${MOVED.alert[lang]}: @${nu}`, show_alert: true }).catch(() => {});
  if (!msg || msg.chat?.type !== 'private') return;
  // eski havola parametri (p_…, o_…, w_…) yangi botga o'tkaziladi
  const param = /^\/start(?:@\w+)?\s+([A-Za-z0-9_-]{1,64})$/.exec(update.message?.text?.trim() || '')?.[1];
  const link = `https://t.me/${nu}${param ? `?start=${param}` : ''}`;
  await tgOld('sendMessage', {
    chat_id: msg.chat.id,
    text: MOVED.text[lang](nu),
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    reply_markup: { inline_keyboard: [[{ text: MOVED.btn[lang], url: link }]] },
  });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(200).send('ok');
  const secret = req.headers['x-telegram-bot-api-secret-token'];
  if (!botToken() || !secret) return res.status(401).send('unauthorized');
  if (secret !== webhookSecret()) {
    // eski bot (ko'chgan do'kon) — o'z maxfiy kaliti bilan keladi
    const lt = typeof secret === 'string' ? (await legacyToken(await getDb())).token : '';
    if (!lt || secret !== webhookSecret(lt)) return res.status(401).send('unauthorized');
    try {
      await onLegacyUpdate(body(req), lt);
    } catch (e) {
      console.error('legacy bot update failed', e);
    }
    return res.status(200).send('ok');
  }
  let update: any = {};
  try {
    update = body(req);
  } catch {
    return res.status(200).send('ok');
  }
  try {
    if (update.pre_checkout_query) await onPreCheckout(update.pre_checkout_query);
    else if (update.callback_query) await onCallback(update.callback_query, req);
    else if (update.message?.successful_payment) await onPaid(update.message, req);
    else if (update.message) await onMessage(update.message, req);
    else if (update.my_chat_member) await onMyChatMember(update.my_chat_member, req);
  } catch (e) {
    console.error('bot update failed', e);
  }
  return res.status(200).send('ok');
}
