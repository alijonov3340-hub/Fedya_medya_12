/**
 * Botni ilovaga ulash: webhook, menyu tugmasi, buyruqlar, tavsif.
 * Har bir yangi deploydan keyin (production'da) birinchi so'rovda o'zi bajariladi.
 */
import crypto from 'node:crypto';
import type { VercelRequest } from '@vercel/node';
import { type Db, getDb, kvDel, kvGet, kvSet } from './db.js';
import { type BotState, loadSettings } from './data.js';
import { appUrl, botToken, oldBotToken, tg, tgUpload, tgWith, webhookSecret } from './tg.js';
import { SHOP_TEXT } from '../../shared/seed.js';
import { pick } from '../../shared/shop.js';
import { channelProfileOnce, connectEnvChannel } from './channel.js';
import { pingIndexNow } from './indexnow.js';

const SETUP_VERSION = 8; // 6: webhook my_chat_member ham oladi (bot kanalga admin qilinganini bilish uchun); 7: tavsif — ommaviy bozor;
// 8: tavsifda yetkazish/to'lov qatorlari yo'q, kanalga tavsif va logo (bir marta)
/** Botga qo'yiladigan do'kon rasmi (public/brand). Almashsa — nomini ham o'zgartiring (-v2). */
const AVATAR = { tag: 'v1', path: '/brand/bot-avatar-v1.jpg' };
let checkedThisInstance = false;

const tokenTag = (legacy: string) => crypto.createHash('sha256').update(`${botToken()}|${legacy}`).digest('hex').slice(0, 10);

/** Eski bot tokeni: Vercel'dagi OLD_BOT_TOKEN, bo'lmasa admin panelda kiritilgani (`kv` → `legacy-bot`). */
export async function legacyToken(d: Db | null): Promise<{ token: string; fromEnv: boolean }> {
  const env = oldBotToken();
  if (env) return { token: env, fromEnv: true };
  const st = d ? await kvGet<{ token?: string } | null>(d, 'legacy-bot', null) : null;
  const token = (st?.token || '').trim();
  return { token: token && token !== botToken() ? token : '', fromEnv: false };
}

export async function saveLegacyToken(d: Db, token: string) {
  if (token) await kvSet(d, 'legacy-bot', { token, at: Date.now() });
  else await kvDel(d, 'legacy-bot');
}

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
  const ver = `${SETUP_VERSION}|${url}|${tokenTag((await legacyToken(d)).token)}`;
  const now = Date.now();
  if (st.setupVer !== ver) {
    if (st.tryAt && now - st.tryAt < 60_000) return;
    await setupBot(d, url, false);
  } else {
    if (!st.meAt || now - st.meAt > 6 * 3600e3) await refreshMe(d, st);
    await connectEnvChannel(d).catch((e) => console.warn('env channel', e));
    // yangi mahsulotlar bo'lsa — Bing/Yandex'ga xabar (ko'pi bilan 6 soatda bir marta)
    await pingIndexNow(d, url).catch((e) => console.warn('indexnow', (e as Error).message));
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
      allowed_updates: ['message', 'callback_query', 'pre_checkout_query', 'my_chat_member'],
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
    await setBotDescriptions(d);
    steps.push('Bot tavsifi (uz/ru/en)');
    const avatar = await setAvatar(url, me.id, st.avatar, steps);
    const lt = (await legacyToken(d)).token;
    const legacy = lt ? await setupLegacyBot(lt, url, me.username, shop, steps) : undefined;
    const next: BotState = {
      ...st,
      avatar,
      legacy,
      setupVer: `${SETUP_VERSION}|${url}|${tokenTag(lt)}`,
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
    // Vercel'dagi SHOP_CHANNEL — do'kon kanali (bir marta)
    const ch = d ? await connectEnvChannel(d).catch((e) => `Kanal ulanmadi: ${(e as Error).message}`) : null;
    if (ch) steps.push(ch);
    // kanalga tavsif va do'kon logosi — bir marta
    const prof = d ? await channelProfileOnce(d, url, me.username).catch((e) => `Kanal tavsifi/logosi: ${(e as Error).message}`) : null;
    if (prof) steps.push(prof);
    // qidiruv tizimlariga (Bing, Yandex) sahifalar ro'yxati — o'zgargan bo'lsa
    const ix = d ? await pingIndexNow(d, url).catch((e) => `Qidiruv tizimlari: ${(e as Error).message}`) : null;
    if (ix) steps.push(ix);
    return { ok: true, steps, bot: next, force };
  } catch (e) {
    const error = (e as Error).message;
    if (d) await kvSet(d, 'bot', { ...st, tryAt: Date.now(), error });
    return { ok: false, steps, error, force };
  }
}

/**
 * Bot profilidagi tavsif (uz/ru/en): do'kon nomi va shiori sozlamalardan (yetkazish va to'lov qatorlari yo'q).
 * Bot sozlanganda va admin panelda do'kon nomi yoki shiori o'zgarganda yangilanadi.
 */
export async function setBotDescriptions(d: Db | null) {
  const s = d ? await loadSettings(d) : null;
  const shop = s?.stored.shopName || 'Alif Market';
  const tag = (l: 'uz' | 'ru' | 'en') => (s ? pick(s.stored.tagline, l).trim().replace(/[.!]+$/, '') : '') || pick(SHOP_TEXT.tagline, l);
  const lines = {
    uz: {
      short: 'Onlayn buyurtma bering.',
      body: "🛍 Elektronika, texnika, kiyim-kechak, uy-ro'zg'or buyumlari va boshqalar\n🔎 Qulay qidiruv va filtrlar",
      go: "«Start» ni bosing va do'konni oching!",
    },
    ru: {
      short: 'Заказывайте онлайн.',
      body: '🛍 Электроника, техника, одежда, товары для дома и многое другое\n🔎 Удобный поиск и фильтры',
      go: 'Нажмите «Старт» и откройте магазин!',
    },
    en: {
      short: 'Order online.',
      body: '🛍 Electronics, appliances, clothing, home goods and more\n🔎 Easy search and filters',
      go: 'Tap “Start” to open the store!',
    },
  };
  const desc: Record<string, [string, string]> = {};
  for (const l of ['uz', 'ru', 'en'] as const) {
    const x = lines[l];
    desc[l === 'uz' ? '' : l] = [`${shop} — ${tag(l)}. ${x.short}`, `${shop} — ${tag(l)}.\n\n${x.body}\n\n${x.go}`];
  }
  desc.uz = desc[''];
  for (const [lang, [short, long]] of Object.entries(desc)) {
    const lc = lang ? { language_code: lang } : {};
    await tg('setMyShortDescription', { short_description: short.slice(0, 120), ...lc }).catch(() => {});
    await tg('setMyDescription', { description: long.slice(0, 512), ...lc }).catch(() => {});
  }
}

/**
 * Botga do'kon rasmini bir marta qo'yadi — faqat botning hali rasmi bo'lmasa (egasi @BotFather'da qo'ygan rasmga tegilmaydi).
 * Rasm qo'yilgach (yoki egasiniki topilgach) boshqa urinilmaydi: egasi rasmni olib tashlasa, qaytadan qo'yilmaydi.
 */
async function setAvatar(url: string, botId: number, done: string | undefined, steps: string[]): Promise<string | undefined> {
  if (done) return done;
  try {
    const photos = await tg<{ total_count?: number }>('getUserProfilePhotos', { user_id: botId, limit: 1 });
    if (typeof photos?.total_count !== 'number') throw new Error("botning rasmlarini o'qib bo'lmadi");
    if (photos.total_count > 0) {
      steps.push('Bot rasmi: egasining rasmi bor — tegilmadi');
      return 'own';
    }
    const file = await fetch(url + AVATAR.path, { signal: AbortSignal.timeout(8000) });
    if (!file.ok) throw new Error(`rasm topilmadi (${file.status})`);
    const data = new Blob([await file.arrayBuffer()], { type: 'image/jpeg' });
    await tgUpload('setMyProfilePhoto', { photo: JSON.stringify({ type: 'static', photo: 'attach://avatar' }) }, { avatar: { data, name: 'avatar.jpg' } });
    steps.push("Bot rasmi qo'yildi (do'kon belgisi)");
    return AVATAR.tag;
  } catch (e) {
    steps.push(`Bot rasmi qo'yilmadi: ${(e as Error).message}`);
    return undefined;
  }
}

const LEGACY_TEXT = {
  short: {
    uz: (shop: string, nu: string) => `${shop} yangi botga ko'chdi: @${nu}`,
    ru: (shop: string, nu: string) => `${shop} переехал в новый бот: @${nu}`,
    en: (shop: string, nu: string) => `${shop} has moved to a new bot: @${nu}`,
  },
  long: {
    uz: (shop: string, nu: string) =>
      `🔔 ${shop} do'koni yangi botga ko'chdi!\n\nEndi do'kon, buyurtmalar va xabarlar shu botda: @${nu}\n\n«Start» ni bosing — yangi botga havola yuboraman.`,
    ru: (shop: string, nu: string) =>
      `🔔 Магазин ${shop} переехал в новый бот!\n\nМагазин, заказы и уведомления теперь здесь: @${nu}\n\nНажмите «Старт» — я пришлю ссылку на новый бот.`,
    en: (shop: string, nu: string) =>
      `🔔 ${shop} has moved to a new bot!\n\nThe store, orders and notifications are now here: @${nu}\n\nTap “Start” and I will send you the link.`,
  },
  cmd: { uz: "Yangi botga o'tish", ru: 'Перейти в новый бот', en: 'Go to the new bot' },
};

/**
 * Eski bot (OLD_BOT_TOKEN): webhook shu ilovaga (o'z maxfiy kaliti bilan), tavsifi "yangi botga ko'chdi",
 * "Do'kon" menyu tugmasi olib tashlanadi (eski botdan ochilgan ilova imzosi endi tekshiruvdan o'tmaydi),
 * buyruqlar — faqat /start. Javoblarni bot.ts → onLegacyUpdate beradi.
 */
async function setupLegacyBot(token: string, url: string, newUsername: string, shop: string, steps: string[]): Promise<BotState['legacy']> {
  const tgOld = <T = any>(method: string, body: Record<string, unknown> = {}) => tgWith<T>(token, method, body);
  try {
    const old = await tgOld<{ id: number; username: string }>('getMe');
    await tgOld('setWebhook', {
      url: `${url}/api/bot`,
      secret_token: webhookSecret(token),
      allowed_updates: ['message', 'callback_query', 'pre_checkout_query'],
      max_connections: 10,
    });
    await tgOld('setChatMenuButton', { menu_button: { type: 'commands' } });
    for (const lang of ['', 'uz', 'ru', 'en'] as const) {
      const l = lang || 'uz';
      const lc = lang ? { language_code: lang } : {};
      await tgOld('setMyCommands', { commands: [{ command: 'start', description: LEGACY_TEXT.cmd[l] }], ...lc });
      await tgOld('setMyShortDescription', { short_description: LEGACY_TEXT.short[l](shop, newUsername).slice(0, 120), ...lc }).catch(() => {});
      await tgOld('setMyDescription', { description: LEGACY_TEXT.long[l](shop, newUsername).slice(0, 512), ...lc }).catch(() => {});
    }
    steps.push(`Eski bot @${old.username}: "yangi botga ko'chdi" (@${newUsername}) xabari sozlandi`);
    return { id: old.id, username: old.username, at: Date.now() };
  } catch (e) {
    const error = (e as Error).message;
    steps.push(`Eski botni sozlab bo'lmadi: ${error}`);
    return { at: Date.now(), error };
  }
}
