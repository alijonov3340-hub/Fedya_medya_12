import crypto from 'node:crypto';
import type { VercelRequest } from '@vercel/node';
import { isAdmin } from './data.js';
import { HttpError } from './http.js';
import { botToken, type TgUser, validateInitData } from './tg.js';

/** Ilova har bir so'rovda `Authorization: tma <initData>` sarlavhasini yuboradi. */
export function getTgUser(req: VercelRequest): TgUser | null {
  const h = String(req.headers.authorization || '');
  if (!h.startsWith('tma ')) return null;
  return validateInitData(h.slice(4))?.user || null;
}

export function requireUser(req: VercelRequest): TgUser {
  const u = getTgUser(req);
  if (!u) throw new HttpError(401, 'auth');
  return u;
}

export async function requireAdmin(req: VercelRequest): Promise<TgUser> {
  const u = requireUser(req);
  if (!(await isAdmin(u.id))) throw new HttpError(403, 'forbidden');
  return u;
}

/* ---------------- saytdagi (Telegram'siz) mijoz ---------------- */

/**
 * Oddiy brauzerda ilova o'zi tasodifiy maxfiy kalit yaratib saqlaydi va `X-Web-Key` sarlavhasida yuboradi.
 * Bazaga kalitning o'zi emas, faqat xeshi yoziladi — "mening buyurtmalarim" shu kalit bilan ochiladi.
 */
export function getWebId(req: VercelRequest): string | null {
  const k = String(req.headers['x-web-key'] || '');
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(k)) return null;
  return crypto.createHash('sha256').update('web:' + k).digest('hex').slice(0, 32);
}

/** Buyurtma beruvchi: Telegram foydalanuvchisi yoki saytdagi mijoz (brauzer kaliti). */
export interface Customer {
  user: TgUser | null;
  web: string | null;
}

export function requireCustomer(req: VercelRequest): Customer {
  const user = getTgUser(req);
  if (user) return { user, web: null };
  const web = getWebId(req);
  if (!web) throw new HttpError(401, 'auth');
  return { user: null, web };
}

/** Buyurtma shu mijozniki-mi (Telegram ID yoki brauzer kaliti bo'yicha) */
export const ownsOrder = (o: { userId: number; web?: string }, c: Customer) =>
  (!!c.user && o.userId === c.user.id) || (!!c.web && o.web === c.web);

/**
 * Mijoz IP manzilining qisqa xeshi — saytdan ko'p soxta buyurtma yuborilmasligi uchun (IP ning o'zi saqlanmaydi).
 * Vercel `x-real-ip` / `x-forwarded-for` ni o'zi qo'yadi, mijoz uni soxtalashtira olmaydi.
 */
export function clientIpHash(req: VercelRequest): string {
  const ip = String(req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0] || req.socket?.remoteAddress || '').trim();
  if (!ip) return '';
  return crypto.createHmac('sha256', 'ip:' + botToken()).update(ip).digest('hex').slice(0, 16);
}

/* ---------------- saytdagi buyurtmani Telegram'ga ulash ---------------- */

/** Bot havolasidagi kod: buyurtma raqamidan bot tokeni bilan hosil qilinadi (soxtalashtirib bo'lmaydi). */
export function webLinkToken(orderId: string): string {
  return crypto.createHmac('sha256', 'wlink:' + botToken()).update(orderId).digest('hex').slice(0, 16);
}

export function webLinkOk(orderId: string, token: string): boolean {
  const a = Buffer.from(webLinkToken(orderId));
  const b = Buffer.from(String(token));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** `/start w_<buyurtma>_<kod>` — Telegram start parametri (faqat A-Z a-z 0-9 _ -, 64 belgigacha) */
export const webStartPayload = (orderId: string) => `w_${orderId}_${webLinkToken(orderId)}`;
