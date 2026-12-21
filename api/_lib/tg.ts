import crypto from 'node:crypto';
import type { VercelRequest } from '@vercel/node';

export const botToken = () => (process.env.BOT_TOKEN || '').trim();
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

export async function tg<T = any>(method: string, body: Record<string, unknown> = {}): Promise<T> {
  const token = botToken();
  if (!token) throw new TgError(method, 0, 'BOT_TOKEN is not set');
  const res = await fetch(`${apiBase()}/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(9000),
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
export function webhookSecret(): string {
  return crypto.createHash('sha256').update('webhook:' + botToken()).digest('hex').slice(0, 48);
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
