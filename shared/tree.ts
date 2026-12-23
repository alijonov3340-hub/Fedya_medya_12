/**
 * Bo'limlar daraxti: ota-bola bog'lanishlari, yo'l (Kiyim › Erkaklar kiyimi › Futbolkalar), ichki bo'limlar.
 * Ilova ham, server ham shu funksiyalardan foydalanadi.
 * Ota bo'limi topilmagan (o'chirilgan) yoki aylanma bog'langan bo'lim eng yuqori bo'lim deb hisoblanadi.
 */
import type { Category, Product } from './types.js';

export interface Tree {
  byId: Map<string, Category>;
  /** bo'limning ota bo'limi (yuqori bo'lim uchun null) */
  parentOf: (id: string) => string | null;
  /** ichki bo'limlar, tartib bo'yicha; null — eng yuqori bo'limlar */
  children: (id: string | null) => Category[];
  /** yuqoridan shu bo'limgacha: [Kiyim, Erkaklar kiyimi, Futbolkalar] */
  path: (id: string) => Category[];
  /** bo'lim va uning ichidagi barcha bo'limlar */
  subtree: (id: string) => Set<string>;
  /** bo'lim chuqurligi (yuqori bo'lim — 0) */
  depth: (id: string) => number;
}

export function buildTree(categories: Category[]): Tree {
  const byId = new Map(categories.map((c) => [c.id, c]));
  // aylanma bog'lanishni uzish: ota zanjiri o'ziga qaytsa — bo'lim yuqori bo'lim bo'ladi
  const parent = new Map<string, string | null>();
  for (const c of categories) {
    let p = c.parent && c.parent !== c.id && byId.has(c.parent) ? c.parent : null;
    const seen = new Set([c.id]);
    for (let x = p; x; ) {
      if (seen.has(x)) {
        p = null;
        break;
      }
      seen.add(x);
      const up = byId.get(x)?.parent;
      x = up && byId.has(up) ? up : null;
    }
    parent.set(c.id, p);
  }
  const kids = new Map<string | null, Category[]>();
  for (const c of categories) {
    const p = parent.get(c.id) ?? null;
    if (!kids.has(p)) kids.set(p, []);
    kids.get(p)!.push(c);
  }
  for (const list of kids.values()) list.sort((a, b) => a.sort - b.sort);
  const parentOf = (id: string) => parent.get(id) ?? null;
  const path = (id: string) => {
    const out: Category[] = [];
    for (let x: string | null = id; x && byId.has(x) && out.length < 20; x = parentOf(x)) out.unshift(byId.get(x)!);
    return out;
  };
  const subtree = (id: string) => {
    const out = new Set<string>();
    const walk = (x: string) => {
      if (out.has(x)) return;
      out.add(x);
      for (const c of kids.get(x) || []) walk(c.id);
    };
    walk(id);
    return out;
  };
  return { byId, parentOf, children: (id) => kids.get(id) || [], path, subtree, depth: (id) => Math.max(0, path(id).length - 1) };
}

/** Bo'lim yo'li matn bo'lib: "Kiyim › Erkaklar kiyimi › Futbolkalar" */
export const pathLabel = (tree: Tree, id: string, name: (c: Category) => string = (c) => c.name.uz) =>
  tree.path(id).map(name).join(' › ');

/**
 * Mijozga ko'rinadigan katalog: bo'lim o'zi va barcha ota bo'limlari faol bo'lsa ko'rinadi,
 * mahsulot — o'zi faol va bo'limi ko'rinsa. Mahsuloti yo'q bo'limlar olib tashlanadi (mijoz bo'sh bo'limga kirmasin).
 */
export function visibleCatalog(categories: Category[], products: Product[]): { categories: Category[]; products: Product[] } {
  const tree = buildTree(categories);
  const on = new Set(categories.filter((c) => tree.path(c.id).every((x) => x.active !== false)).map((c) => c.id));
  const prods = products.filter((p) => p.active !== false && on.has(p.category));
  const used = new Set<string>();
  for (const p of prods) for (const c of tree.path(p.category)) used.add(c.id);
  return { categories: categories.filter((c) => on.has(c.id) && used.has(c.id)), products: prods };
}
