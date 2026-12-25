/**
 * IndexNow — Bing, Yandex va boshqa qidiruv tizimlariga sayt sahifalari (bosh sahifa, mahsulotlar, davom etayotgan aksiyalar)
 * haqida o'zimiz xabar beramiz: ular saytni tezroq topadi. Kalit ochiq (public/<kalit>.txt da turadi) — maxfiy emas.
 * Google IndexNow'ni qabul qilmaydi: u sitemap.xml va Search Console orqali topadi.
 * Production'da bot sozlanganda va sahifalar ro'yxati o'zgarganda (ko'pi bilan 6 soatda bir marta) yuboriladi.
 */
import crypto from 'node:crypto';
import { saleState } from '../../shared/sale.js';
import type { CatalogPayload } from '../../shared/types.js';
import { type Db, kvGet, kvSet } from './db.js';
import { publicCatalog } from './data.js';

/** public/<INDEXNOW_KEY>.txt bilan bir xil bo'lishi shart */
export const INDEXNOW_KEY = 'b579782acb16381f25680e7489f41a12';
const API = () => process.env.INDEXNOW_API || 'https://api.indexnow.org/indexnow';
const MIN_GAP = 6 * 3600e3;
const WEEK = 7 * 864e5;

export interface IndexNowState {
  at: string;
  base: string;
  /** sahifalar ro'yxati xeshi — o'zgarmasa qayta yuborilmaydi */
  hash: string;
  count: number;
  /** qidiruv tizimi javobi (200/202 — qabul qilindi) */
  status: number | null;
  error?: string;
}

/** Qidiruv tizimlari uchun ochiq sahifalar (sitemap.xml dagi bilan bir xil) */
export function pageUrls(base: string, data: CatalogPayload): string[] {
  return [
    `${base}/`,
    ...data.products.map((p) => `${base}/p/${encodeURIComponent(p.id)}`),
    ...(data.sales || []).filter((x) => saleState(x) === 'live').map((x) => `${base}/s/${encodeURIComponent(x.id)}`),
  ];
}

export const getIndexNow = (d: Db) => kvGet<IndexNowState | null>(d, 'indexnow', null);

/**
 * Sahifalar ro'yxatini yuboradi — faqat ro'yxat o'zgargan bo'lsa (yoki bir haftadan beri yuborilmagan bo'lsa).
 * Faqat production'da yoki INDEXNOW_API berilganda (lokal sinov) ishlaydi. Xato ilovani to'xtatmaydi.
 */
export async function pingIndexNow(d: Db, base: string): Promise<string | null> {
  if (process.env.VERCEL_ENV !== 'production' && !process.env.INDEXNOW_API) return null;
  let host: string;
  try {
    const u = new URL(base);
    if (u.protocol !== 'https:' && !process.env.INDEXNOW_API) return null;
    host = u.host;
  } catch {
    return null;
  }
  const urls = pageUrls(base, await publicCatalog()).slice(0, 10_000);
  const hash = crypto.createHash('sha256').update(urls.join('\n')).digest('hex').slice(0, 16);
  const prev = await getIndexNow(d);
  const age = prev ? Date.now() - Date.parse(prev.at) : Infinity;
  const accepted = !!prev && prev.status !== null && prev.status >= 200 && prev.status < 300;
  if (prev && prev.base === base && age < MIN_GAP) return null;
  if (prev && prev.base === base && prev.hash === hash && accepted && age < WEEK) return null;

  const next: IndexNowState = { at: new Date().toISOString(), base, hash, count: urls.length, status: null };
  try {
    const r = await fetch(API(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host, key: INDEXNOW_KEY, keyLocation: `${base}/${INDEXNOW_KEY}.txt`, urlList: urls }),
      signal: AbortSignal.timeout(8000),
    });
    next.status = r.status;
    if (!r.ok) next.error = (await r.text().catch(() => '')).slice(0, 200) || `HTTP ${r.status}`;
  } catch (e) {
    next.error = (e as Error).message.slice(0, 200);
  }
  await kvSet(d, 'indexnow', next);
  return next.status !== null && next.status < 300
    ? `Qidiruv tizimlariga (Bing, Yandex) ${urls.length} ta sahifa yuborildi`
    : `Qidiruv tizimlariga yuborilmadi: ${next.error || next.status}`;
}
