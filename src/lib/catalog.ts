/**
 * Katalog bilan ishlash: to'plamlar (yangi, xit, chegirma), qidiruv, saralash.
 */
import { useMemo } from 'react';
import { buildTree, type Tree } from '../../shared/tree';
import type { Category, Product } from '../../shared/types';
import { useStore } from '../store';
import type { Collection } from './router';

/** Mijozga ko'rinadigan bo'limlar daraxti (katalogdagi bo'limlardan) */
export function useTree(): Tree {
  const cats = useStore((s) => s.catalog?.categories);
  return useMemo(() => buildTree(cats || []), [cats]);
}

/** Har bir bo'lim ichidagi (ichki bo'limlari bilan) mahsulotlar soni */
export function subtreeCounts(tree: Tree, products: Product[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of products) for (const c of tree.path(p.category)) m.set(c.id, (m.get(c.id) || 0) + 1);
  return m;
}

/**
 * Bosh sahifadagi bo'limlar qatori: yuqori bo'limlar; ular kam bo'lsa (masalan, faqat Kiyim, Poyabzallar),
 * ichidagi bo'limlar ochib ko'rsatiladi — mijoz bitta bosishda kerakli joyga tushsin.
 */
export function homeCategories(tree: Tree, max = 10): Category[] {
  let list = tree.children(null);
  for (let guard = 0; guard < 6; guard++) {
    // bitta ichki bo'limi bor bo'lim — o'sha ichki bo'lim bilan almashtiriladi (ma'lumot yo'qolmaydi)
    list = list.flatMap((c) => (tree.children(c.id).length === 1 ? tree.children(c.id) : [c]));
    if (list.length >= 5) break;
    const i = list.findIndex((c) => tree.children(c.id).length > 1 && list.length - 1 + tree.children(c.id).length <= max);
    if (i < 0) break;
    list = [...list.slice(0, i), ...tree.children(list[i].id), ...list.slice(i + 1)];
  }
  return list.slice(0, max);
}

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

export function haystack(p: Product, tree: Tree): string {
  const parts = [
    p.name.uz, p.name.ru, p.name.en,
    // bo'lim va uning ota bo'limlari: "kiyim" so'zi bilan barcha kiyimlar topiladi
    ...tree.path(p.category).flatMap((c) => [c.name.uz, c.name.ru, c.name.en]),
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

export type SortKey = 'default' | 'popular' | 'new' | 'cheap' | 'expensive' | 'discount' | 'rating';

export function sortProducts(list: Product[], key: SortKey): Product[] {
  const a = [...list];
  switch (key) {
    case 'popular': return a.sort((x, y) => y.popularity - x.popularity);
    case 'new': return a.sort((x, y) => Date.parse(y.createdAt) - Date.parse(x.createdAt));
    case 'cheap': return a.sort((x, y) => x.price - y.price);
    case 'expensive': return a.sort((x, y) => y.price - x.price);
    case 'discount': return a.sort((x, y) => discountOf(y) - discountOf(x));
    // baholanganlar oldin: o'rtacha baho, keyin sharhlar soni
    case 'rating': return a.sort((x, y) => (y.rating?.avg || 0) - (x.rating?.avg || 0) || (y.rating?.count || 0) - (x.rating?.count || 0));
    default: return a.sort((x, y) => Number(y.inStock) - Number(x.inStock) || x.sort - y.sort);
  }
}

/** Mahsulotning t.me havolasi (ulashish uchun). */
export function productLink(botUsername: string, mainApp: boolean, id: string, fallbackUrl: string) {
  if (!botUsername) return fallbackUrl;
  return mainApp ? `https://t.me/${botUsername}?startapp=p_${id}` : `https://t.me/${botUsername}?start=p_${id}`;
}
