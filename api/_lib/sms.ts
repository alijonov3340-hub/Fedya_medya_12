/**
 * SMS yuborish — Eskiz.uz (https://notify.eskiz.uz/api).
 *   kirish:      POST /auth/login        (email, password)         → data.token
 *   yuborish:    POST /message/sms/send  (mobile_phone, message, from, callback_url)
 *   balans:      GET  /user/get-limit                               → data.balance
 *   shablonlar:  GET  /user/templates,   POST /user/template (template)
 * Token bazada saqlanadi; muddati o'tsa (401) qayta kiriladi. Lokal sinov uchun ESKIZ_API bilan boshqa manzil beriladi.
 */
import crypto from 'node:crypto';
import { formatSum } from '../../shared/shop.js';
import type { SmsVars } from '../../shared/sms.js';
import type { Order, SmsSettings } from '../../shared/types.js';
import { type Db, kvGet, kvSet } from './db.js';
import { botToken } from './tg.js';

const API = () => (process.env.ESKIZ_API || 'https://notify.eskiz.uz/api').replace(/\/+$/, '');

export type SmsErrorCode = 'auth' | 'send' | 'network' | 'api';

export class SmsError extends Error {
  constructor(public code: SmsErrorCode, public detail: string, public http?: number) {
    super(detail || code);
  }
}

type Raw = { status: number; json: any; text: string };
const ok = (r: Raw) => r.status >= 200 && r.status < 300;

/** Eskiz javobidagi xato matni (satr yoki {maydon: [xatolar]} ko'rinishida bo'lishi mumkin) */
function messageOf(r: Raw): string {
  const j = r.json;
  const m = j?.message ?? j?.error ?? j?.errors ?? j?.data?.message;
  let out = '';
  if (typeof m === 'string') out = m;
  else if (m && typeof m === 'object') out = Object.values(m).flat().map(String).join('; ');
  else out = r.text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return (out || `HTTP ${r.status}`).slice(0, 300);
}

async function request(path: string, init: { method?: string; form?: Record<string, string>; token?: string } = {}): Promise<Raw> {
  let res: Response;
  try {
    res = await fetch(API() + path, {
      method: init.method || 'GET',
      headers: {
        Accept: 'application/json',
        ...(init.form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.form ? new URLSearchParams(init.form).toString() : undefined,
      signal: AbortSignal.timeout(12000),
    });
  } catch (e) {
    const err = e as Error;
    throw new SmsError('network', err.name === 'TimeoutError' ? 'Eskiz 12 soniyada javob bermadi' : `Eskiz bilan aloqa yo'q (${err.message})`);
  }
  const text = await res.text().catch(() => '');
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* JSON emas */
  }
  return { status: res.status, json, text };
}

export interface Creds { email: string; password: string; fromEnv: boolean }

/** Admin paneldan kiritilgan login/parol, bo'lmasa Vercel'dagi ESKIZ_EMAIL / ESKIZ_PASSWORD */
export function smsCreds(s: SmsSettings): Creds | null {
  if (s.email && s.password) return { email: s.email, password: s.password, fromEnv: false };
  const email = (process.env.ESKIZ_EMAIL || '').trim();
  const password = (process.env.ESKIZ_PASSWORD || '').trim();
  return email && password ? { email, password, fromEnv: true } : null;
}

export async function eskizLogin(c: { email: string; password: string }): Promise<string> {
  const r = await request('/auth/login', { method: 'POST', form: { email: c.email, password: c.password } });
  const token = r.json?.data?.token;
  if (ok(r) && typeof token === 'string' && token) return token;
  throw new SmsError('auth', messageOf(r), r.status);
}

const credKey = (c: { email: string; password: string }) =>
  crypto.createHash('sha256').update(`${c.email}\n${c.password}`).digest('hex').slice(0, 16);

async function token(d: Db, c: Creds, fresh = false): Promise<string> {
  const key = credKey(c);
  if (!fresh) {
    const t = await kvGet<{ token: string; key: string; at: number } | null>(d, 'sms:token', null);
    if (t?.token && t.key === key && Date.now() - t.at < 20 * 864e5) return t.token;
  }
  const tk = await eskizLogin(c);
  await kvSet(d, 'sms:token', { token: tk, key, at: Date.now() });
  return tk;
}

/** Login va parolni tekshiradi (Eskiz'ga kirib ko'radi) va tokenni saqlab qo'yadi. */
export async function eskizCheck(d: Db, c: { email: string; password: string }) {
  const tk = await eskizLogin(c);
  await kvSet(d, 'sms:token', { token: tk, key: credKey(c), at: Date.now() });
}

/** Token bilan so'rov; token eskirgan bo'lsa (401) bir marta qayta kirib, takrorlaydi. */
async function authed(d: Db, c: Creds, path: string, init: { method?: string; form?: Record<string, string> } = {}) {
  let r = await request(path, { ...init, token: await token(d, c) });
  if (r.status === 401) r = await request(path, { ...init, token: await token(d, c, true) });
  return r;
}

/** SMS yuboradi va Eskiz bergan xabar ID sini qaytaradi. */
export async function eskizSend(d: Db, c: Creds, phone: string, message: string, from: string, callbackUrl?: string): Promise<string> {
  const form: Record<string, string> = { mobile_phone: phone, message, from: from || '4546' };
  if (callbackUrl) form.callback_url = callbackUrl;
  const r = await authed(d, c, '/message/sms/send', { method: 'POST', form });
  const id = r.json?.id ?? r.json?.data?.id ?? r.json?.message_id;
  const st = String(r.json?.status ?? '');
  if (ok(r) && (id != null || /waiting|success|accept|sent/i.test(st)) && !/error|fail/i.test(st)) return id == null ? '' : String(id);
  throw new SmsError('send', messageOf(r), r.status);
}

export async function eskizBalance(d: Db, c: Creds): Promise<number> {
  const r = await authed(d, c, '/user/get-limit');
  const b = r.json?.data?.balance ?? r.json?.balance;
  if (ok(r) && b != null && Number.isFinite(Number(b))) return Number(b);
  throw new SmsError('api', messageOf(r), r.status);
}

export interface EskizTemplate { id: string; text: string; status: string }

export async function eskizTemplates(d: Db, c: Creds): Promise<EskizTemplate[]> {
  const r = await authed(d, c, '/user/templates');
  const list = r.json?.result ?? r.json?.data;
  if (!ok(r) || !Array.isArray(list)) throw new SmsError('api', messageOf(r), r.status);
  return list
    .slice(-40)
    .reverse()
    .map((t: any) => ({ id: String(t?.id ?? ''), text: String(t?.original_text || t?.template || ''), status: String(t?.status || '') }));
}

export async function eskizAddTemplate(d: Db, c: Creds, text: string): Promise<string> {
  const r = await authed(d, c, '/user/template', { method: 'POST', form: { template: text } });
  if (ok(r) && !/error|fail/i.test(String(r.json?.status ?? ''))) return typeof r.json?.message === 'string' ? r.json.message : '';
  throw new SmsError('api', messageOf(r), r.status);
}

/** Yetkazish hisoboti (callback) manzili uchun imzo: faqat Eskiz biz bergan manzilni biladi. */
export const smsKey = (orderId: string) =>
  crypto.createHmac('sha256', 'sms-cb:' + botToken()).update(orderId).digest('hex').slice(0, 32);

export const smsCallbackUrl = (appUrl: string, orderId: string) =>
  appUrl.startsWith('https://') ? `${appUrl}/api/app?r=sms-cb&o=${encodeURIComponent(orderId)}&k=${smsKey(orderId)}` : undefined;

export const orderSmsVars = (o: Order, shopName: string, shopPhone: string): SmsVars => ({
  dokon: shopName,
  tel: shopPhone,
  raqam: o.id,
  summa: formatSum(o.total),
  ism: o.customer.name,
});

/** Xatoni admin uchun tushunarli matnga aylantiradi */
export function smsErrorText(e: unknown): string {
  if (e instanceof SmsError) {
    if (e.code === 'auth') return `Eskiz'ga kirib bo'lmadi: ${e.detail}`;
    return e.detail;
  }
  return (e as Error)?.message || 'Noma\'lum xato';
}
