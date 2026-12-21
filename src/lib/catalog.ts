/**
 * Katalog bilan ishlash: to'plamlar (yangi, xit, chegirma), qidiruv, saralash.
 */
import type { Category, Product } from '../../shared/types';
import type { Collection } from './router';

const DAY = 864e5;

export const discountOf = (p: Product) => (p.oldPrice && p.oldPrice > p.price ? (p.oldPrice - p.price) / p.oldPrice : 0);
export const isNew = (p: Product) => p.badge === 'new' || Date.now() - Date.parse(p.createdAt) < 14 * DAY;
export const isSale = (p: Product) => discountOf(p) > 0 || p.badge === 'sale';
export const isHit = (p: Product) => p.badge === 'hit';

export function inCollection(p: Product, c: Collection) {
  return c === 'new' ? isNew(p) : c === 'sale' ? isSale(p) : isHit(p);
}

export function collection(products: Product[], c: Collection): Product[] {
  const list = products.filter((p) => inCollection(p, c));
  if (c === 'new') return list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  if (c === 'sale') return list.sort((a, b) => discountOf(b) - discountOf(a));
  return list.sort((a, b) => b.popularity - a.popularity);
}

/** Qidiruv uchun matnni bir xil ko'rinishga keltiradi (katta-kichik harf, apostroflar, urg'ular). */
export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[‘’ʻʼ`´']/g, '')
    .replace(/ё/g, 'е')
    .trim();

export function haystack(p: Product, cats: Map<string, Category>): string {
  const c = cats.get(p.category);
  const parts = [
    p.name.uz, p.name.ru, p.name.en,
    c?.name.uz, c?.name.ru, c?.name.en,
    ...p.colors.flatMap((x) => [x.name.uz, x.name.ru, x.name.en]),
    p.description.uz, p.description.ru, p.description.en,
  ];
  return norm(parts.filter(Boolean).join(' '));
}

export const matches = (hay: string, q: string) => {
  const words = norm(q).split(/\s+/).filter(Boolean);
  return words.every((w) => hay.includes(w));
};

const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '3XL', '4XL'];
export function sortSizes(sizes: string[]): string[] {
  return [...sizes].sort((a, b) => {
    const ia = SIZE_ORDER.indexOf(a.toUpperCase());
    const ib = SIZE_ORDER.indexOf(b.toUpperCase());
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    const na = parseFloat(a);
    const nb = parseFloat(b);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
    return a.localeCompare(b);
  });
}

export type SortKey = 'default' | 'popular' | 'new' | 'cheap' | 'expensive' | 'discount';

export function sortProducts(list: Product[], key: SortKey): Product[] {
  const a = [...list];
  switch (key) {
    case 'popular': return a.sort((x, y) => y.popularity - x.popularity);
    case 'new': return a.sort((x, y) => Date.parse(y.createdAt) - Date.parse(x.createdAt));
    case 'cheap': return a.sort((x, y) => x.price - y.price);
    case 'expensive': return a.sort((x, y) => y.price - x.price);
    case 'discount': return a.sort((x, y) => discountOf(y) - discountOf(x));
    default: return a.sort((x, y) => Number(y.inStock) - Number(x.inStock) || x.sort - y.sort);
  }
}

/** Mahsulotning t.me havolasi (ulashish uchun). */
export function productLink(botUsername: string, mainApp: boolean, id: string, fallbackUrl: string) {
  if (!botUsername) return fallbackUrl;
  return mainApp ? `https://t.me/${botUsername}?startapp=p_${id}` : `https://t.me/${botUsername}?start=p_${id}`;
}
