/**
 * Botni ilovaga ulash: webhook, menyu tugmasi, buyruqlar, tavsif.
 * Har bir yangi deploydan keyin (production'da) birinchi so'rovda o'zi bajariladi.
 */
import crypto from 'node:crypto';
import type { VercelRequest } from '@vercel/node';
import { type Db, getDb, kvGet, kvSet } from './db.js';
import { type BotState, loadSettings } from './data.js';
import { appUrl, botToken, tg, webhookSecret } from './tg.js';
import { pick } from '../../shared/shop.js';

const SETUP_VERSION = 4;
let checkedThisInstance = false;

const tokenTag = () => crypto.createHash('sha256').update(botToken()).digest('hex').slice(0, 10);

export async function botInfo(d: Db | null): Promise<BotState | null> {
  return d ? kvGet<BotState | null>(d, 'bot', null) : null;
}

/** Fon rejimida chaqiriladi: kerak bo'lsa botni sozlaydi, getMe ma'lumotini yangilab turadi. */
export async function maybeSetupBot(req: VercelRequest) {
  if (checkedThisInstance || process.env.VERCEL_ENV !== 'production' || !botToken()) return;
  checkedThisInstance = true;
  const d = await getDb();
  if (!d) return;
  const url = appUrl(req);
  const st = (await botInfo(d)) || {};
  const ver = `${SETUP_VERSION}|${url}|${tokenTag()}`;
  const now = Date.now();
  if (st.setupVer !== ver) {
    if (st.tryAt && now - st.tryAt < 60_000) return;
    await setupBot(d, url, false);
  } else if (!st.meAt || now - st.meAt > 6 * 3600e3) {
    await refreshMe(d, st);
  }
}

async function refreshMe(d: Db, st: BotState) {
  try {
    const me = await tg<{ id: number; username: string; first_name: string; has_main_web_app?: boolean }>('getMe');
    await kvSet(d, 'bot', { ...st, id: me.id, username: me.username, name: me.first_name, mainApp: !!me.has_main_web_app, meAt: Date.now() });
  } catch (e) {
    console.warn('getMe failed', (e as Error).message);
  }
}

export async function setupBot(d: Db | null, url: string, force: boolean) {
  const steps: string[] = [];
  // Sinov (preview) deploylarida bot asosiy saytdan tortib olinmasin
  if (process.env.VERCEL_ENV === 'preview') {
    return { ok: false, steps, error: "Bu sinov (preview) manzili. Botni faqat asosiy (production) manzildan ulang.", force };
  }
  const st: BotState = (d && (await botInfo(d))) || {};
  if (d) await kvSet(d, 'bot', { ...st, tryAt: Date.now() });
  try {
    const me = await tg<{ id: number; username: string; first_name: string; has_main_web_app?: boolean }>('getMe');
    steps.push(`Bot: @${me.username}`);
    await tg('setWebhook', {
      url: `${url}/api/bot`,
      secret_token: webhookSecret(),
      allowed_updates: ['message', 'callback_query', 'pre_checkout_query'],
      max_connections: 40,
    });
    steps.push(`Webhook → ${url}/api/bot`);
    const s = d ? (await loadSettings(d)).stored : null;
    const shop = s?.shopName || 'Alif Market';
    await tg('setChatMenuButton', { menu_button: { type: 'web_app', text: "Do'kon", web_app: { url } } });
    steps.push(`Menyu tugmasi "Do'kon" → ${url}`);
    const cmds: Record<string, [string, string, string]> = {
      '': ["Do'konni ochish", 'Mening buyurtmalarim', 'Yordam va aloqa'],
      uz: ["Do'konni ochish", 'Mening buyurtmalarim', 'Yordam va aloqa'],
      ru: ['Открыть магазин', 'Мои заказы', 'Помощь и контакты'],
      en: ['Open the store', 'My orders', 'Help & contacts'],
    };
    for (const [lang, [a, b, c]] of Object.entries(cmds)) {
      await tg('setMyCommands', {
        commands: [
          { command: 'start', description: a },
          { command: 'orders', description: b },
          { command: 'help', description: c },
        ],
        ...(lang ? { language_code: lang } : {}),
      });
    }
    steps.push('Buyruqlar: /start, /orders, /help');
    const tag = (l: 'uz' | 'ru' | 'en') => (s ? pick(s.tagline, l) : '');
    const desc: Record<string, [string, string]> = {
      '': [
        `${shop} — ${tag('uz') || "erkaklar kiyimlari do'koni"}. Onlayn buyurtma va yetkazib berish.`,
        `${shop} — ${tag('uz') || "erkaklar kiyimlari do'koni"}.\n\n🛍 Katalog, qulay qidiruv va filtrlar\n🚚 Peshku tumani bo'ylab kuryer, viloyatlarga pochta\n💳 Onlayn yoki naqd to'lov\n\n«Start» ni bosing va do'konni oching!`,
      ],
      ru: [
        `${shop} — ${tag('ru') || 'магазин мужской одежды'}. Онлайн-заказ и доставка.`,
        `${shop} — ${tag('ru') || 'магазин мужской одежды'}.\n\n🛍 Каталог, удобный поиск и фильтры\n🚚 Курьером по Пешкунскому району, в регионы — почтой\n💳 Онлайн-оплата или наличными\n\nНажмите «Старт» и откройте магазин!`,
      ],
      en: [
        `${shop} — ${tag('en') || 'menswear store'}. Order online with delivery.`,
        `${shop} — ${tag('en') || 'menswear store'}.\n\n🛍 Catalog with search and filters\n🚚 Courier in Peshku district, regions by post\n💳 Pay online or cash\n\nTap “Start” to open the store!`,
      ],
    };
    for (const [lang, [short, long]] of Object.entries(desc)) {
      const lc = lang ? { language_code: lang } : {};
      await tg('setMyShortDescription', { short_description: short.slice(0, 120), ...lc }).catch(() => {});
      await tg('setMyDescription', { description: long.slice(0, 512), ...lc }).catch(() => {});
    }
    steps.push('Bot tavsifi (uz/ru/en)');
    const next: BotState = {
      ...st,
      setupVer: `${SETUP_VERSION}|${url}|${tokenTag()}`,
      at: Date.now(),
      meAt: Date.now(),
      tryAt: undefined,
      id: me.id,
      username: me.username,
      name: me.first_name,
      mainApp: !!me.has_main_web_app,
      webhook: `${url}/api/bot`,
      error: undefined,
    };
    if (d) await kvSet(d, 'bot', next);
    return { ok: true, steps, bot: next, force };
  } catch (e) {
    const error = (e as Error).message;
    if (d) await kvSet(d, 'bot', { ...st, tryAt: Date.now(), error });
    return { ok: false, steps, error, force };
  }
}
