/**
 * Ekranlar orasida yurish: pastki tablar + ustma-ust ochiladigan ekranlar (mahsulot, rasmiylashtirish, buyurtma...).
 */
import { useSyncExternalStore } from 'react';

export type Tab = 'home' | 'catalog' | 'favs' | 'cart' | 'profile';
export type Collection = 'new' | 'hit' | 'sale';

export type Route =
  | { name: 'product'; id: string; color?: string }
  | { name: 'checkout' }
  | { name: 'success'; id: string; paid?: boolean; tg?: string }
  | { name: 'orders' }
  | { name: 'order'; id: string; rate?: boolean }
  | { name: 'about' }
  | { name: 'sale'; id: string }
  | { name: 'admin'; order?: string; reviews?: boolean; channel?: boolean; excel?: string };

export type StackEntry = Route & { key: number };
export interface CatalogPreset {
  category?: string;
  collection?: Collection;
  focus?: boolean;
  /** tepa menyudagi qidiruvdan: qidiruv matni saqlanadi */
  search?: boolean;
  /** qaysi tabdan kelindi: katalogdan "orqaga" bosilganda o'sha tabga qaytadi */
  from?: Tab;
  key: number;
}

export interface Nav {
  tab: Tab;
  stack: StackEntry[];
  preset: CatalogPreset | null;
  /** oxirgi harakat — animatsiya uchun */
  op: 'push' | 'pop' | 'replace' | 'tab';
  /** joriy tab qayta bosilganda tepaga qaytarish uchun */
  tapKey: number;
}

let nav: Nav = { tab: 'home', stack: [], preset: null, op: 'tab', tapKey: 0 };
let seq = 1;
const subs = new Set<() => void>();

function set(next: Partial<Nav>) {
  nav = { ...nav, ...next };
  subs.forEach((f) => f());
}

export const getNav = () => nav;
export const useNav = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => nav,
  );

export const navigate = {
  push(r: Route) {
    set({ stack: [...nav.stack, { ...r, key: seq++ }], op: 'push' });
  },
  pop() {
    if (nav.stack.length) set({ stack: nav.stack.slice(0, -1), op: 'pop' });
  },
  replace(r: Route) {
    set({ stack: [...nav.stack.slice(0, -1), { ...r, key: seq++ }], op: 'replace' });
  },
  tab(tab: Tab) {
    if (tab === nav.tab && !nav.stack.length) set({ tapKey: nav.tapKey + 1 });
    else set({ tab, stack: [], op: nav.stack.length ? 'pop' : 'tab' });
  },
  catalog(p: Omit<CatalogPreset, 'key' | 'from'>) {
    const from = nav.tab !== 'catalog' ? nav.tab : undefined;
    set({ tab: 'catalog', stack: [], preset: { ...p, from, key: seq++ }, op: nav.stack.length ? 'pop' : 'tab' });
  },
};
