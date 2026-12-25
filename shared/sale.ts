/**
 * Aksiyalar (muddatli chegirmalar): boshlanish/tugash vaqti, tanlangan mahsulotlar yoki butun bo'limlar, chegirma foizi.
 * Narx aksiya vaqtida o'zi pasayadi va tugagach qaytadi. Ilova (ko'rsatish) va server (buyurtma narxi, bot, Google sahifasi)
 * bir xil hisoblashi uchun hammasi shu yerda. Katalogda mahsulot narxi asl holida keladi — `applySales` qo'llanadi.
 */
import { buildTree } from './tree.js';
import type { Banner, Category, Product, Sale } from './types.js';

export type SaleState = 'live' | 'scheduled' | 'ended' | 'off';

const ts = (s?: string | null) => (s ? Date.parse(s) : NaN);

/** Vaqt oralig'i: boshlanishi kelgan va tugashi kelmagan (bo'sh — chegarasiz) */
export function inWindow(start: string | null | undefined, end: string | null | undefined, now: number) {
  return !(ts(start) > now) && !(ts(end) <= now);
}

export function saleState(s: Pick<Sale, 'active' | 'start' | 'end'>, now = Date.now()): SaleState {
  if (!s.active) return 'off';
  if (ts(s.start) > now) return 'scheduled';
  if (ts(s.end) <= now) return 'ended';
  return 'live';
}

/** Aksiyadagi mahsulotlar: tanlanganlari va tanlangan bo'limlar ichidagilari (ichki bo'limlari bilan) */
export function saleProductIds(s: Pick<Sale, 'products' | 'categories'>, products: Product[], categories: Category[]): Set<string> {
  const out = new Set(s.products);
  if (s.categories.length) {
    const tree = buildTree(categories);
    const cats = new Set(s.categories.flatMap((c) => [...tree.subtree(c)]));
    for (const p of products) if (cats.has(p.category)) out.add(p.id);
  }
  return out;
}

/** Chegirmali narx: katta narxlar 100 so'mgacha yaxlitlanadi (151 200, 151 237 emas) */
export function salePrice(price: number, discount: number): number {
  const x = (price * (100 - discount)) / 100;
  return Math.max(1, price >= 10000 ? Math.round(x / 100) * 100 : Math.round(x));
}

/**
 * Hozir davom etayotgan chegirmali aksiyalarni narxlarga qo'llash. Mahsulot bir nechta aksiyada bo'lsa — eng katta chegirma.
 * Eski narx (chizilgan) — mahsulotning o'z eski narxi yoki aksiyadan oldingi narxi (qaysi katta bo'lsa).
 * Aksiya yo'q bo'lsa — o'sha massiv qaytadi (React uchun o'zgarmagan bo'ladi).
 */
export function applySales(products: Product[], sales: Sale[] | undefined, categories: Category[], now = Date.now()): Product[] {
  const live = (sales || []).filter((s) => s.discount > 0 && saleState(s, now) === 'live');
  if (!live.length) return products;
  const best = new Map<string, Sale>();
  for (const s of live) {
    for (const id of saleProductIds(s, products, categories)) {
      const b = best.get(id);
      if (!b || s.discount > b.discount || (s.discount === b.discount && ts(s.end) < ts(b.end))) best.set(id, s);
    }
  }
  if (!best.size) return products;
  return products.map((p) => {
    const s = best.get(p.id);
    if (!s) return p;
    return { ...p, price: salePrice(p.price, s.discount), oldPrice: Math.max(p.oldPrice || 0, p.price), sale: { id: s.id, discount: s.discount, end: s.end } };
  });
}

/** Ko'rsatish muddati kelgan bannerlar */
export const liveBanners = (banners: Banner[], now = Date.now()) => banners.filter((b) => inWindow(b.start, b.end, now));

/** Keyingi o'zgarish vaqti (aksiya yoki banner boshlanishi/tugashi) — ilova shu paytda narxlarni qayta hisoblaydi */
export function nextBoundary(sales: Sale[] | undefined, banners: Banner[], now = Date.now()): number | null {
  let next = Infinity;
  for (const x of [...(sales || []).filter((s) => s.active), ...banners]) {
    for (const t of [ts(x.start), ts(x.end)]) if (t > now && t < next) next = t;
  }
  return Number.isFinite(next) ? next : null;
}

/** Qolgan vaqt: kun, soat, daqiqa, soniya */
export function timeLeft(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}
