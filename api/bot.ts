import type { VercelRequest, VercelResponse } from '@vercel/node';
import { SHOP } from '../shared/catalog.js';
import { BOT_TOKEN, tg, webhookSecret } from './_lib/telegram.js';

const TEXT: Record<string, { hi: (n: string) => string; btn: string }> = {
  uz: {
    hi: (n) =>
      `Assalomu alaykum, ${n}! 👋\n\n<b>${SHOP.name}</b> — erkaklar kiyimlari do'koniga xush kelibsiz.\n\n` +
      `🚚 Toshkent bo'ylab yetkazib berish\n📮 Viloyatlarga pochta orqali\n\n` +
      `Katalogni ochish uchun pastdagi tugmani bosing 👇\n📞 ${SHOP.phone}`,
    btn: "🛍 Do'konni ochish",
  },
  ru: {
    hi: (n) =>
      `Здравствуйте, ${n}! 👋\n\nДобро пожаловать в <b>${SHOP.name}</b> — магазин мужской одежды.\n\n` +
      `🚚 Доставка по Ташкенту\n📮 В регионы — почтой\n\n` +
      `Нажмите кнопку ниже, чтобы открыть каталог 👇\n📞 ${SHOP.phone}`,
    btn: '🛍 Открыть магазин',
  },
  en: {
    hi: (n) =>
      `Hello, ${n}! 👋\n\nWelcome to <b>${SHOP.name}</b> — menswear store.\n\n` +
      `🚚 Delivery across Tashkent\n📮 Regions — by post\n\n` +
      `Tap the button below to open the catalog 👇\n📞 ${SHOP.phone}`,
    btn: '🛍 Open the store',
  },
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(200).send('ok');
  if (!BOT_TOKEN || req.headers['x-telegram-bot-api-secret-token'] !== webhookSecret()) {
    return res.status(401).send('unauthorized');
  }
  const msg = req.body?.message;
  const text: string = msg?.text || '';
  const chatId = msg?.chat?.id;
  if (!chatId || msg?.chat?.type !== 'private') return res.status(200).send('ok');

  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  const appUrl = process.env.APP_URL || `https://${host}`;
  const code = String(msg.from?.language_code || 'uz').slice(0, 2);
  const t = TEXT[code] || TEXT.uz;

  try {
    if (text.startsWith('/id')) {
      await tg('sendMessage', { chat_id: chatId, text: `Sizning Telegram ID: <code>${chatId}</code>`, parse_mode: 'HTML' });
    } else {
      await tg('sendMessage', {
        chat_id: chatId,
        text: t.hi(esc(msg.from?.first_name || '')),
        parse_mode: 'HTML',
        reply_markup: { inline_keyboard: [[{ text: t.btn, web_app: { url: appUrl } }]] },
      });
    }
  } catch (e) {
    console.error(e);
  }
  return res.status(200).send('ok');
}
