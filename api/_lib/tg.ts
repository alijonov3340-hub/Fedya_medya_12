import crypto from 'node:crypto';
import type { VercelRequest } from '@vercel/node';

export const botToken = () => (process.env.BOT_TOKEN || '').trim();
/**
 * Eski bot tokeni (ixtiyoriy, OLD_BOT_TOKEN): do'kon yangi botga ko'chganda eski bot o'chirilmaydi —
 * u faqat "yangi botga o'ting" deb javob beradi (bot.ts → onLegacyUpdate). Yangi token bilan bir xil bo'lsa — e'tiborsiz.
 * Vercel'siz: admin panel → Bot → "Eski bot" (bazada, `kv` → `legacy-bot`); ikkalasini setup.ts → legacyToken() o'qiydi.
 */
export const oldBotToken = () => {
  const t = (process.env.OLD_BOT_TOKEN || '').trim();
  return t && t !== botToken() ? t : '';
};
const apiBase = () => (process.env.TELEGRAM_API || 'https://api.telegram.org').replace(/\/+$/, '');

export interface TgUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
  allows_write_to_pm?: boolean;
}

export class TgError extends Error {
  constructor(public method: string, public code: number, public description: string) {
    super(`Telegram ${method}: ${code} ${description}`);
  }
}

export function tg<T = any>(method: string, body: Record<string, unknown> = {}): Promise<T> {
  return tgCall<T>(botToken(), method, body);
}

/** Boshqa bot nomidan (eski bot) — faqat ko'chish xabarlari uchun. */
export function tgWith<T = any>(token: string, method: string, body: Record<string, unknown> = {}): Promise<T> {
  return tgCall<T>(token, method, body);
}

/** Bot tokeni ko'rinishi: 123456789:AA… */
export const isBotToken = (t: string) => /^\d{5,15}:[A-Za-z0-9_-]{30,60}$/.test(t);

/** Fayl bilan (multipart/form-data): masalan setMyProfilePhoto. */
export function tgUpload<T = any>(method: string, fields: Record<string, string>, files: Record<string, { data: Blob; name: string }>) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  for (const [k, f] of Object.entries(files)) form.append(k, f.data, f.name);
  return tgCall<T>(botToken(), method, form, 20000);
}

/** Botga yuborilgan faylni yuklab olish (getFile → file_path); Bot API 20 MB gacha beradi. */
export async function tgDownload(fileId: string, maxBytes: number): Promise<Uint8Array> {
  const f = await tg<{ file_path?: string; file_size?: number }>('getFile', { file_id: fileId });
  if (!f.file_path) throw new TgError('getFile', 400, 'no file_path');
  if (f.file_size && f.file_size > maxBytes) throw new TgError('getFile', 413, 'file too big');
  const res = await fetch(`${apiBase()}/file/bot${botToken()}/${f.file_path}`, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new TgError('file', res.status, 'download failed');
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length > maxBytes) throw new TgError('file', 413, 'file too big');
  return buf;
}

async function tgCall<T>(token: string, method: string, body: Record<string, unknown> | FormData, timeout = 9000): Promise<T> {
  if (!token) throw new TgError(method, 0, 'BOT_TOKEN is not set');
  const form = body instanceof FormData;
  const res = await fetch(`${apiBase()}/bot${token}/${method}`, {
    method: 'POST',
    headers: form ? undefined : { 'Content-Type': 'application/json' },
    body: form ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  });
  const json = (await res.json().catch(() => ({ ok: false, error_code: res.status, description: 'bad response' }))) as {
    ok: boolean;
    result: T;
    error_code?: number;
    description?: string;
  };
  if (!json.ok) throw new TgError(method, json.error_code || res.status, json.description || 'error');
  return json.result;
}

/** Telegram Mini App initData imzosini tekshiradi (rasmiy HMAC algoritmi). */
export function validateInitData(initData: string, maxAgeSec = 24 * 3600): { user: TgUser; startParam?: string } | null {
  const token = botToken();
  if (!initData || !token) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) return null;
  params.delete('hash');
  const dataCheck = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  const calc = crypto.createHmac('sha256', secret).update(dataCheck).digest();
  const given = Buffer.from(hash, 'hex');
  if (given.length !== calc.length || !crypto.timingSafeEqual(calc, given)) return null;
  const authDate = Number(params.get('auth_date') || 0);
  if (!authDate || Date.now() / 1000 - authDate > maxAgeSec) return null;
  try {
    const user = JSON.parse(params.get('user') || 'null') as TgUser | null;
    if (!user || typeof user.id !== 'number') return null;
    return { user, startParam: params.get('start_param') || undefined };
  } catch {
    return null;
  }
}

/** Webhook uchun maxfiy kalit: tokendan hosil qilinadi, alohida sozlash shart emas. */
export function webhookSecret(token = botToken()): string {
  return crypto.createHash('sha256').update('webhook:' + token).digest('hex').slice(0, 48);
}

/** ADMIN_CHAT_ID (va ixtiyoriy ADMIN_IDS) — vergul bilan bir nechta ID yozish mumkin. */
export function envAdminChats(): string[] {
  return `${process.env.ADMIN_CHAT_ID || ''},${process.env.ADMIN_IDS || ''}`
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter((s) => /^-?\d{3,20}$/.test(s));
}

export const envAdminUsers = (): number[] => envAdminChats().map(Number).filter((n) => n > 0);

export function appUrl(req?: VercelRequest): string {
  const fixed = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (fixed) return fixed;
  const prod = (process.env.VERCEL_PROJECT_PRODUCTION_URL || '').trim();
  if (prod && process.env.VERCEL_ENV === 'production') return `https://${prod}`;
  const host = (req?.headers['x-forwarded-host'] as string) || req?.headers.host;
  if (host) {
    const proto = (req?.headers['x-forwarded-proto'] as string) || (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https');
    return `${proto.split(',')[0]}://${host}`;
  }
  return prod ? `https://${prod}` : '';
}

export const esc = (s: unknown) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const isHttps = (u?: string | null) => !!u && /^https:\/\//.test(u);
