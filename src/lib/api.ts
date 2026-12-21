import { initData } from './telegram';

export class ApiError extends Error {
  constructor(public code: string, public status: number, public data?: any) {
    super(code);
  }
}

/** Server bilan so'rovlar. Telegram imzosi (initData) har bir so'rovga qo'shiladi. */
export async function api<T = any>(path: string, opts: { body?: unknown; method?: 'GET' | 'POST'; timeout?: number } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const auth = initData();
  if (auth) headers.Authorization = `tma ${auth}`;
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
