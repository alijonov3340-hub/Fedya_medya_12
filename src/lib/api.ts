import { initData } from './telegram';

export class ApiError extends Error {
  constructor(public code: string, public status: number, public data?: any) {
    super(code);
  }
}

const WEB_KEY = 'am:wk';
const keyOk = (k: string | null): k is string => !!k && /^[A-Za-z0-9_-]{32,64}$/.test(k);
let memKey = '';

/**
 * Oddiy brauzerda (saytda, Telegram'siz) mijozni tanish uchun tasodifiy maxfiy kalit.
 * Shu qurilmada saqlanadi — "Buyurtmalarim" shu kalit bilan ochiladi.
 */
export function webKey(): string {
  try {
    const k = localStorage.getItem(WEB_KEY);
    if (keyOk(k)) return k;
  } catch {
    /* brauzer xotirasi yopiq */
  }
  if (!memKey) {
    const b = new Uint8Array(24);
    crypto.getRandomValues(b);
    memKey = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  try {
    localStorage.setItem(WEB_KEY, memKey);
  } catch {
    /* faqat shu sessiya uchun */
  }
  return memKey;
}

/**
 * Server bilan so'rovlar. Telegram ichida — Telegram imzosi (initData),
 * oddiy brauzerda — shu brauzerning maxfiy kaliti har bir so'rovga qo'shiladi.
 */
export async function api<T = any>(path: string, opts: { body?: unknown; method?: 'GET' | 'POST'; timeout?: number } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const auth = initData();
  if (auth) headers.Authorization = `tma ${auth}`;
  else headers['X-Web-Key'] = webKey();
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeout ?? 20000);
  let res: Response;
  try {
    res = await fetch(path, {
      method: opts.method || (opts.body !== undefined ? 'POST' : 'GET'),
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: ctrl.signal,
    });
  } catch {
    // Vaqt tugagani (sekin internet) va aloqa umuman yo'qligi — alohida xatolar
    throw new ApiError(ctrl.signal.aborted ? 'timeout' : 'network', 0);
  } finally {
    clearTimeout(timer);
  }
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* */
  }
  if (!res.ok || !data || data.ok === false) {
    // JSON bo'lmagan javob: 413 — Vercel so'rovni juda katta deb rad etdi
    const fallback = res.status === 401 ? 'auth' : res.status === 413 ? 'too_large' : res.status >= 500 ? 'server' : 'network';
    throw new ApiError(data?.error || fallback, res.status, data);
  }
  return data as T;
}
