/**
 * Telegram kanal: do'kon kanaliga mahsulot postlarini joylash.
 *  - kanal ulash: admin panelda @manzil (yoki havola) yoziladi, yoki bot kanalga admin qilinganda (my_chat_member)
 *    o'zi ulanadi, yoki kanaldagi postni botga forward qilinadi (yopiq kanallar uchun);
 *  - post: rasm + matn (*qalin*, ~chizilgan~) + "Buyurtma berish" tugmasi (mahsulot havolasi);
 *  - joylangan postlar ro'yxati (oxirgi 100 ta) va o'chirish.
 * Bazada: kv → `channel` (ulangan kanal), kv → `channel:posts` (postlar).
 * Vercel'dagi SHOP_CHANNEL (masalan @alifmarket_uz) — bot sozlanganda kanal shu manzilga bir marta ulanadi
 * (har qiymat uchun bir marta, kv → `channel:env`; keyin panelda uzilsa yoki almashtirilsa — qayta ulanmaydi).
 * Kanal "yuzi": bot sozlanganda ulangan kanalga bir marta tavsif va do'kon logosi qo'yiladi (kv → `channel:profile`).
 */
import crypto from 'node:crypto';
import { POST_MAX, postButtons, postLength, postSegments, postText } from '../../shared/post.js';
import type { Lang, Product } from '../../shared/types.js';
import { type Db, kvGet, kvSet } from './db.js';
import { type BotState, getProduct, loadSettings } from './data.js';
import { SHOP_TEXT } from '../../shared/seed.js';
import { pick } from '../../shared/shop.js';
import { HttpError } from './http.js';
import { absImage } from './pay.js';
import { esc, isHttps, tg, TgError, tgUpload } from './tg.js';

export interface Channel {
  id: number;
  title: string;
  username?: string;
  at: number;
  /** kim ulagan (Telegram ID) */
  by?: number;
  /** 'not_admin' — bot kanaldan chiqarilgan yoki post joylash huquqi olingan */
  error?: string;
}

export interface ChannelPost {
  id: string;
  product: string;
  /** mahsulot nomi (joylangan paytdagi) — mahsulot o'chirilsa ham ro'yxatda ko'rinsin */
  name: string;
  thumb?: string;
  chat: number;
  message: number;
  lang: Lang;
  photo: boolean;
  at: number;
  by: number;
}

const POSTS_KEY = 'channel:posts';
const POSTS_MAX = 100;

export const getChannel = (d: Db) => kvGet<Channel | null>(d, 'channel', null);
const botInfo = (d: Db) => kvGet<BotState | null>(d, 'bot', null);
export const listPosts = (d: Db) => kvGet<ChannelPost[]>(d, POSTS_KEY, []);

/** "@nom", "nom", "https://t.me/nom", "t.me/s/nom", "-100…" → getChat uchun; yopiq taklif havolasi ishlamaydi */
export function parseChannelRef(input: unknown): string | number {
  let s = String(input ?? '').trim().slice(0, 200);
  if (/^-100\d{5,15}$/.test(s)) return Number(s);
  s = s.replace(/^https?:\/\//i, '').replace(/^(?:www\.)?(?:t|telegram)\.(?:me|dog)\//i, '');
  if (/^(?:\+|joinchat\/)/i.test(s)) throw new HttpError(400, 'channel_private_link');
  s = s.replace(/^s\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
  if (!/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(s)) throw new HttpError(400, 'channel_format');
  return '@' + s;
}

async function botId(d: Db): Promise<number> {
  const st = await botInfo(d);
  if (st?.id) return st.id;
  return (await tg<{ id: number }>('getMe')).id;
}

/** Kanal borligini va bot unda post joylay olishini tekshiradi */
export async function checkChannel(d: Db, ref: string | number): Promise<Omit<Channel, 'at'>> {
  let chat: { id: number; type: string; title?: string; username?: string };
  try {
    chat = await tg('getChat', { chat_id: ref });
  } catch (e) {
    if (e instanceof TgError && e.code === 403) throw new HttpError(400, 'channel_not_admin');
    throw new HttpError(400, 'channel_not_found');
  }
  if (chat.type !== 'channel') throw new HttpError(400, 'not_channel');
  let m: { status: string; can_post_messages?: boolean };
  try {
    m = await tg('getChatMember', { chat_id: chat.id, user_id: await botId(d) });
  } catch {
    throw new HttpError(400, 'channel_not_admin');
  }
  if (m.status !== 'administrator') throw new HttpError(400, 'channel_not_admin');
  if (m.can_post_messages === false) throw new HttpError(400, 'channel_no_post');
  return { id: chat.id, title: (chat.title || chat.username || 'Kanal').slice(0, 128), ...(chat.username ? { username: chat.username } : {}) };
}

export async function saveChannel(d: Db, ch: Omit<Channel, 'at'>, by?: number): Promise<Channel> {
  const v: Channel = { id: ch.id, title: ch.title, ...(ch.username ? { username: ch.username } : {}), at: Date.now(), ...(by ? { by } : {}) };
  await kvSet(d, 'channel', v);
  return v;
}

/** SHOP_CHANNEL (Vercel) → kanalni ulash; natija bot sozlash qadamlariga yoziladi. Ulanmasa — keyingi safar yana urinadi. */
export async function connectEnvChannel(d: Db): Promise<string | null> {
  const ref = (process.env.SHOP_CHANNEL || '').trim();
  if (!ref || (await kvGet<string>(d, 'channel:env', '')) === ref) return null;
  try {
    const ch = await saveChannel(d, await checkChannel(d, parseChannelRef(ref)));
    await kvSet(d, 'channel:env', ref);
    return `Kanal ulandi: ${ch.title}${ch.username ? ` (@${ch.username})` : ''}`;
  } catch (e) {
    return `Kanal (${ref}) ulanmadi: ${e instanceof HttpError ? e.code : (e as Error).message}`;
  }
}

/** Kanal tavsifi va logosi — bir marta (belgi `tag`); egasi keyin Telegram'da o'zgartirsa, tegilmaydi */
const PROFILE = { tag: 'v1', logo: '/brand/bot-avatar-v1.jpg' };
/** Telegram: kanal tavsifi 255 belgigacha */
const DESC_MAX = 255;

export interface ChannelProfile {
  tag: string;
  chat: number;
  /** 'ok' | 'no_rights' | xato matni */
  desc: string;
  photo: string;
  at: number;
}

export const getChannelProfile = (d: Db) => kvGet<ChannelProfile | null>(d, 'channel:profile', null);

/** Kanal tavsifi: do'kon nomi va shiori, nima sotiladi, buyurtma uchun bot (yetkazish va to'lov yozilmaydi) */
export function channelDescription(shop: string, tagline: string, bot?: string): string {
  const head = `🛍 ${shop} — ${tagline.trim().replace(/[.!]+$/, '')}.`;
  const what = "Elektronika, maishiy texnika, kiyim-kechak, poyabzal, uy-ro'zg'or buyumlari va boshqalar.";
  const news = 'Yangi mahsulotlar, aksiyalar va chegirmalar — shu kanalda.';
  const order = bot ? `🛒 Buyurtma berish: @${bot}` : '';
  const join = (parts: string[]) => parts.filter(Boolean).join('\n\n');
  for (const v of [join([head, `${what} ${news}`, order]), join([head, what, order]), join([head, order])]) {
    if (v.length <= DESC_MAX) return v;
  }
  return head.slice(0, DESC_MAX);
}

/**
 * Ulangan kanalga tavsif va logoni bir marta qo'yadi (bot sozlanganda chaqiriladi). Ikkalasi qo'yilgach — boshqa urinilmaydi;
 * biri o'tmasa (masalan, botda "Kanal ma'lumotlarini o'zgartirish" huquqi yo'q) — keyingi sozlashda faqat o'sha qism qayta urinadi.
 */
export async function channelProfileOnce(d: Db, base: string, bot?: string): Promise<string | null> {
  const ch = await getChannel(d);
  if (!ch || ch.error) return null;
  const prev = await getChannelProfile(d);
  if (prev?.tag === PROFILE.tag && prev.desc === 'ok' && prev.photo === 'ok') return null;
  const same = prev?.tag === PROFILE.tag && prev.chat === ch.id;
  const res: ChannelProfile = { tag: PROFILE.tag, chat: ch.id, desc: same ? prev.desc : '', photo: same ? prev.photo : '', at: Date.now() };
  const fail = (e: unknown) => (rightsError(e) ? 'no_rights' : ((e as Error).message || 'xato').slice(0, 120));
  let rights = true;
  try {
    const m = await tg<{ status: string; can_change_info?: boolean }>('getChatMember', { chat_id: ch.id, user_id: await botId(d) });
    rights = m.status === 'creator' || (m.status === 'administrator' && m.can_change_info !== false);
  } catch (e) {
    if (rightsError(e)) rights = false;
  }
  if (!rights) {
    if (res.desc !== 'ok') res.desc = 'no_rights';
    if (res.photo !== 'ok') res.photo = 'no_rights';
  } else {
    if (res.desc !== 'ok') {
      const s = await loadSettings(d);
      const text = channelDescription(s.stored.shopName || 'Alif Market', pick(s.stored.tagline, 'uz') || SHOP_TEXT.tagline.uz, bot);
      res.desc = await tg('setChatDescription', { chat_id: ch.id, description: text }).then(
        () => 'ok',
        (e) => (e instanceof TgError && /not modified/i.test(e.description) ? 'ok' : fail(e)),
      );
    }
    if (res.photo !== 'ok') {
      try {
        const file = await fetch(base + PROFILE.logo, { signal: AbortSignal.timeout(8000) });
        if (!file.ok) throw new Error(`logo topilmadi (${file.status})`);
        const data = new Blob([await file.arrayBuffer()], { type: 'image/jpeg' });
        await tgUpload('setChatPhoto', { chat_id: String(ch.id) }, { photo: { data, name: 'logo.jpg' } });
        res.photo = 'ok';
      } catch (e) {
        res.photo = fail(e);
      }
    }
  }
  await kvSet(d, 'channel:profile', res);
  const word = (v: string) => (v === 'ok' ? "qo'yildi" : v === 'no_rights' ? "qo'yilmadi — botda «Kanal ma'lumotlarini o'zgartirish» huquqi yo'q" : `qo'yilmadi: ${v}`);
  return `Kanal tavsifi ${word(res.desc)}; kanal logosi ${word(res.photo)}`;
}

export async function markChannelError(d: Db, chatId: number, error: string | null) {
  const cur = await getChannel(d);
  if (!cur || cur.id !== chatId || (cur.error || null) === error) return;
  const { error: _old, ...rest } = cur;
  await kvSet(d, 'channel', error ? { ...rest, error } : rest);
}

/** Telegram xatosi kanal huquqi bilan bog'liqmi (bot chiqarilgan, huquqi olingan) */
const rightsError = (e: unknown) =>
  e instanceof TgError &&
  (e.code === 403 || /rights|not enough|administrator|chat not found|CHAT_WRITE_FORBIDDEN|not a member|CHAT_ADMIN_REQUIRED/i.test(e.description));

/** Matn → Telegram HTML: faqat <b> va <s>, qolgani esc qilinadi */
export function postHtml(text: string): string {
  return postSegments(text)
    .map((s) => (s.b ? `<b>${esc(s.text)}</b>` : s.s ? `<s>${esc(s.text)}</s>` : esc(s.text)))
    .join('');
}

export function cleanPostText(v: unknown): string {
  return String(v ?? '')
    .replace(/\r\n?/g, '\n')
    // boshqaruv belgilari (qator oxiridan tashqari) olib tashlanadi
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
}

async function uploadPhoto(url: string, fields: Record<string, string>) {
  const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`photo ${r.status}`);
  const type = r.headers.get('content-type') || 'image/jpeg';
  if (!type.startsWith('image/')) throw new Error('not an image');
  const buf = await r.arrayBuffer();
  if (buf.byteLength > 10 * 1024 * 1024) throw new Error('too big');
  const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg';
  return tgUpload<{ message_id: number }>('sendPhoto', fields, { photo: { data: new Blob([buf], { type }), name: `photo.${ext}` } });
}

export interface PostInput { product: string; text?: string; image?: number; lang: Lang }

export async function postProduct(d: Db, inp: PostInput, base: string, by: number): Promise<ChannelPost> {
  const ch = await getChannel(d);
  if (!ch) throw new HttpError(400, 'no_channel');
  const p: Product | null = await getProduct(d, inp.product);
  if (!p) throw new HttpError(404, 'not_found');
  const st = await botInfo(d);
  let username = st?.username;
  if (!username) username = (await tg<{ username: string }>('getMe')).username;
  const text = cleanPostText(inp.text) || postText(p, inp.lang);
  if (postLength(text) > POST_MAX) throw new HttpError(400, 'post_too_long', { max: POST_MAX });
  const html = postHtml(text);
  const kb = { inline_keyboard: postButtons(username, !!st?.mainApp, p.id, inp.lang) };
  const img = p.images?.[inp.image ?? 0] || p.images?.[0];
  const photo = absImage(img?.url, base);

  let msg: { message_id: number } | null = null;
  let withPhoto = false;
  const fail = async (e: unknown): Promise<never> => {
    if (rightsError(e)) {
      await markChannelError(d, ch.id, 'not_admin');
      throw new HttpError(400, 'channel_not_admin');
    }
    console.error('channel post failed', e);
    throw new HttpError(502, 'post_failed');
  };
  if (isHttps(photo)) {
    try {
      msg = await tg('sendPhoto', { chat_id: ch.id, photo, caption: html, parse_mode: 'HTML', reply_markup: kb });
      withPhoto = true;
    } catch (e) {
      if (rightsError(e)) await fail(e);
      // Telegram manzildan ololmadi (format, hajm) — rasmni o'zimiz yuklab, fayl qilib yuboramiz
      try {
        msg = await uploadPhoto(photo, { chat_id: String(ch.id), caption: html, parse_mode: 'HTML', reply_markup: JSON.stringify(kb) });
        withPhoto = true;
      } catch (e2) {
        if (rightsError(e2)) await fail(e2);
        console.warn('channel photo failed, sending text', (e2 as Error).message);
      }
    }
  }
  if (!msg) {
    try {
      msg = await tg('sendMessage', { chat_id: ch.id, text: html, parse_mode: 'HTML', reply_markup: kb, link_preview_options: { is_disabled: true } });
    } catch (e) {
      await fail(e);
    }
  }
  const post: ChannelPost = {
    id: crypto.randomBytes(6).toString('hex'),
    product: p.id,
    name: p.name.uz,
    ...(img?.thumb || img?.url ? { thumb: img.thumb || img.url } : {}),
    chat: ch.id,
    message: msg!.message_id,
    lang: inp.lang,
    photo: withPhoto,
    at: Date.now(),
    by,
  };
  const posts = await listPosts(d);
  await kvSet(d, POSTS_KEY, [post, ...posts].slice(0, POSTS_MAX));
  if (ch.error) await markChannelError(d, ch.id, null);
  return post;
}

/** Postni kanaldan o'chirish. forget — faqat ro'yxatdan (Telegram o'chirishga ruxsat bermaganda) */
export async function deletePost(d: Db, id: string, forget = false): Promise<ChannelPost[]> {
  const posts = await listPosts(d);
  const post = posts.find((x) => x.id === id);
  if (!post) throw new HttpError(404, 'not_found');
  if (!forget) {
    try {
      await tg('deleteMessage', { chat_id: post.chat, message_id: post.message });
    } catch (e) {
      // allaqachon o'chirilgan bo'lsa — ro'yxatdan ham olib tashlaymiz
      if (!(e instanceof TgError && /message to delete not found|MESSAGE_ID_INVALID/i.test(e.description))) {
        throw new HttpError(409, 'post_delete_failed');
      }
    }
  }
  const next = (await listPosts(d)).filter((x) => x.id !== id);
  await kvSet(d, POSTS_KEY, next);
  return next;
}
