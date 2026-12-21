import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { L10n } from '../../shared/types.js';

export class HttpError extends Error {
  constructor(public status: number, public code: string, public extra?: Record<string, unknown>) {
    super(code);
  }
}

export type Handler = (req: VercelRequest, res: VercelResponse) => Promise<unknown>;

/** Xatolarni bir xil JSON ko'rinishida qaytaradi. */
export function handle(fn: Handler) {
  return async (req: VercelRequest, res: VercelResponse) => {
    try {
      const out = await fn(req, res);
      if (!res.headersSent && out !== undefined) res.status(200).json(out);
    } catch (e) {
      if (res.headersSent) return;
      if (e instanceof HttpError) {
        res.status(e.status).json({ ok: false, error: e.code, ...e.extra });
      } else {
        console.error(e);
        res.status(500).json({ ok: false, error: 'server' });
      }
    }
  };
}

export function body<T = Record<string, any>>(req: VercelRequest): T {
  const b = req.body;
  if (b == null || b === '') return {} as T;
  if (typeof b === 'string') {
    try {
      return JSON.parse(b) as T;
    } catch {
      throw new HttpError(400, 'bad_json');
    }
  }
  if (Buffer.isBuffer(b)) {
    try {
      return JSON.parse(b.toString('utf8')) as T;
    } catch {
      throw new HttpError(400, 'bad_json');
    }
  }
  return b as T;
}

export const q = (req: VercelRequest, key: string): string => {
  const v = req.query[key];
  return String(Array.isArray(v) ? v[0] : v ?? '');
};

/** Bir qatorli matn: bo'sh joylar siqiladi. */
export const str = (v: unknown, max = 200): string => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Ko'p qatorli matn. */
export const text = (v: unknown, max = 2000): string =>
  String(v ?? '').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);

export const l10n = (v: unknown, max = 200, multiline = false): L10n => {
  const o = (v && typeof v === 'object' ? v : { uz: v }) as Record<string, unknown>;
  const f = multiline ? text : str;
  const out: L10n = { uz: f(o.uz, max) };
  const ru = f(o.ru, max);
  const en = f(o.en, max);
  if (ru) out.ru = ru;
  if (en) out.en = en;
  return out;
};

export const int = (v: unknown, min: number, max: number, fallback = min): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export const bool = (v: unknown, fallback = false): boolean => (typeof v === 'boolean' ? v : fallback);

export function method(req: VercelRequest, ...allowed: string[]) {
  if (!allowed.includes(req.method || 'GET')) throw new HttpError(405, 'method');
}

export function noStore(res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
}
