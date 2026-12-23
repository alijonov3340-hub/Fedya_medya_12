/**
 * Ilovaning umumiy holati: katalog, savat, sevimlilar, til, mavzu, mijoz ma'lumotlari.
 * Savat va sevimlilar telefonda (localStorage) va Telegram bulutida saqlanadi.
 */
import { useSyncExternalStore } from 'react';
import { applySales, liveBanners, nextBoundary } from '../shared/sale';
import { checkPromo } from '../shared/shop';
import type { CartLine, CatalogPayload, Color, Lang, Product } from '../shared/types';
import { ApiError, api } from './lib/api';
import { cloud, inTelegram, tgUser } from './lib/telegram';

export type ThemePref = 'auto' | 'light' | 'dark';
export interface Profile { name: string; phone: string; method: 'city' | 'region'; region: number; address: string }
export interface AppliedPromo { code: string; type: 'percent' | 'fixed'; value: number }
export interface Toast { id: number; text: string; kind?: 'ok' | 'error'; action?: { label: string; run: () => void } }

export interface AppState {
  catalog: CatalogPayload | null;
  catalogError: string | null;
  cart: CartLine[];
  favs: string[];
  recent: string[];
  lang: Lang;
  theme: ThemePref;
  profile: Profile;
  promo: AppliedPromo | null;
  admin: boolean;
  toast: Toast | null;
}

const LS = 'am:';
function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(LS + key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, v: unknown) {
  try {
    if (v === null || v === undefined) localStorage.removeItem(LS + key);
    else localStorage.setItem(LS + key, JSON.stringify(v));
  } catch {
    /* xotira to'la */
  }
}

function detectLang(): Lang {
  const code = (tgUser?.language_code || navigator.language || 'uz').slice(0, 2).toLowerCase();
  return code === 'ru' ? 'ru' : code === 'en' ? 'en' : 'uz';
}

function initialLang(): Lang {
  const saved = load<string | null>('lang', null);
  return saved === 'uz' || saved === 'ru' || saved === 'en' ? saved : detectLang();
}

const sanitizeCart = (v: unknown): CartLine[] =>
  (Array.isArray(v) ? v : [])
    .filter((l) => l && typeof l.id === 'string' && typeof l.size === 'string' && typeof l.color === 'string')
    .map((l) => ({ id: l.id, size: l.size, color: l.color, qty: Math.max(1, Math.min(99, Math.floor(Number(l.qty)) || 1)) }))
    .slice(0, 50);

const sanitizeIds = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 300) : []);

const savedProfile = load<Partial<Profile>>('profile', {});
const tgName = [tgUser?.first_name, tgUser?.last_name].filter(Boolean).join(' ');

/* Katalog serverdan asl narxlar bilan keladi; aksiya chegirmasi va bannerlar muddati shu telefon vaqtiga qarab qo'llanadi
   (aksiya boshlanganda/tugaganda sahifani yangilamasdan narx o'zgaradi — `scheduleBoundary`). */
let rawCatalog = load<CatalogPayload | null>('catalog', null);

function withSales(c: CatalogPayload | null): CatalogPayload | null {
  if (!c) return c;
  const now = Date.now();
  return { ...c, products: applySales(c.products, c.sales, c.categories, now), banners: liveBanners(c.banners, now) };
}

let state: AppState = {
  catalog: withSales(rawCatalog),
  catalogError: null,
  cart: sanitizeCart(load('cart', [])),
  favs: sanitizeIds(load('favs', [])),
  recent: sanitizeIds(load('recent', [])),
  lang: initialLang(),
  theme: load<ThemePref>('theme', 'auto'),
  profile: {
    name: savedProfile.name || tgName,
    phone: savedProfile.phone || '',
    method: savedProfile.method === 'region' ? 'region' : 'city',
    region: typeof savedProfile.region === 'number' ? savedProfile.region : -1,
    address: savedProfile.address || '',
  },
  promo: load<AppliedPromo | null>('promo', null),
  admin: load<boolean>('admin', false),
  toast: null,
};

const PERSIST = new Set<keyof AppState>(['cart', 'favs', 'recent', 'lang', 'theme', 'profile', 'promo', 'admin']);
const CLOUD = new Set<keyof AppState>(['cart', 'favs']);
const cloudTimers: Record<string, number> = {};
const listeners = new Set<() => void>();

export const getState = () => state;

export function setState(patch: Partial<AppState>) {
  const prev = state;
  state = { ...state, ...patch };
  for (const k of Object.keys(patch) as (keyof AppState)[]) {
    if (prev[k] === state[k]) continue;
    if (PERSIST.has(k)) save(k, state[k]);
    if (CLOUD.has(k)) {
      window.clearTimeout(cloudTimers[k]);
      const value = JSON.stringify(state[k]);
      cloudTimers[k] = window.setTimeout(() => cloud.set(k, value), 700);
    }
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Holatning bir qismini o'qiydi va o'zgarganda komponentni yangilaydi. */
export function useStore<T>(sel: (s: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => sel(state));
}

/* ---------------- katalog ---------------- */

let loadedAt = 0;
let loading: Promise<void> | null = null;

export function loadCatalog(fresh = false): Promise<void> {
  if (loading && !fresh) return loading;
  loading = (async () => {
    try {
      const data = await api<CatalogPayload>(`/api/app?r=catalog${fresh ? `&t=${Date.now()}` : ''}`);
      loadedAt = Date.now();
      rawCatalog = data;
      setState({ catalog: withSales(data), catalogError: null });
      save('catalog', data);
      scheduleBoundary();
    } catch (e) {
      if (!state.catalog) setState({ catalogError: e instanceof ApiError ? e.code : 'network' });
    } finally {
      loading = null;
    }
  })();
  return loading;
}

let boundaryTimer: ReturnType<typeof setTimeout> | undefined;

/** Keyingi aksiya/banner boshlanishi yoki tugashida narxlarni qayta hisoblash */
function scheduleBoundary() {
  clearTimeout(boundaryTimer);
  const next = rawCatalog ? nextBoundary(rawCatalog.sales, rawCatalog.banners) : null;
  if (next == null) return;
  // uzoq muddatda ham ishonchli bo'lsin: ko'pi bilan 6 soatdan keyin qayta tekshiriladi
  boundaryTimer = setTimeout(() => {
    setState({ catalog: withSales(rawCatalog) });
    scheduleBoundary();
  }, Math.min(Math.max(next - Date.now() + 500, 1000), 6 * 3600_000));
}
scheduleBoundary();

/** Ilovaga qaytilganda katalogni yangilab qo'yadi (narxlar o'zgargan bo'lishi mumkin). */
export function refreshCatalogIfStale() {
  if (Date.now() - loadedAt > 60_000) void loadCatalog();
}

export async function checkAdmin() {
  if (!inTelegram) return;
  try {
    const r = await api<{ admin: boolean }>('/api/app?r=me');
    setState({ admin: !!r.admin });
  } catch {
    /* */
  }
}

/** Savat va sevimlilarni Telegram bulutidan tiklaydi (boshqa qurilmada qo'shilgan bo'lsa). */
export async function syncFromCloud() {
  if (!cloud.ok()) return;
  const v = await cloud.get(['cart', 'favs']);
  const patch: Partial<AppState> = {};
  try {
    if (v.cart && !state.cart.length) {
      const c = sanitizeCart(JSON.parse(v.cart));
      if (c.length) patch.cart = c;
    }
    if (v.favs) {
      const f = sanitizeIds(JSON.parse(v.favs));
      const merged = [...new Set([...state.favs, ...f])];
      if (merged.length !== state.favs.length) patch.favs = merged;
    }
  } catch {
    /* */
  }
  if (Object.keys(patch).length) setState(patch);
}

/* ---------------- savat ---------------- */

export const lineKey = (l: Pick<CartLine, 'id' | 'size' | 'color'>) => `${l.id}|${l.size}|${l.color}`;

export function addToCart(id: string, size: string, color: string, qty = 1) {
  const key = lineKey({ id, size, color });
  const ex = state.cart.find((l) => lineKey(l) === key);
  setState({
    cart: ex
      ? state.cart.map((l) => (l === ex ? { ...l, qty: Math.min(99, l.qty + qty) } : l))
      : [...state.cart, { id, size, color, qty: Math.min(99, qty) }],
  });
}

export function setLineQty(key: string, qty: number) {
  setState({
    cart: qty <= 0 ? state.cart.filter((l) => lineKey(l) !== key) : state.cart.map((l) => (lineKey(l) === key ? { ...l, qty: Math.min(99, qty) } : l)),
  });
}

export const clearCart = () => setState({ cart: [], promo: null });

export interface CartRow extends CartLine {
  key: string;
  product?: Product;
  colorObj?: Color;
  ok: boolean;
}

export function cartRows(cart: CartLine[], catalog: CatalogPayload | null): CartRow[] {
  const map = new Map((catalog?.products || []).map((p) => [p.id, p]));
  return cart.map((l) => {
    const product = map.get(l.id);
    const colorObj = product?.colors.find((c) => c.id === l.color);
    // rangi yoki o'lchami yo'q tovar (telefon, idish...) — qatorda ular bo'sh
    const colorOk = product && (product.colors.length ? !!colorObj : !l.color);
    const sizeOk = product && (product.sizes.length ? product.sizes.includes(l.size) : !l.size);
    const ok = !!product && product.inStock && !!colorOk && !!sizeOk;
    return { ...l, key: lineKey(l), product, colorObj, ok };
  });
}

export const rowsSubtotal = (rows: CartRow[]) => rows.reduce((s, r) => (r.ok ? s + r.product!.price * r.qty : s), 0);

/** Promo-kod chegirmasini hisoblaydi (yakuniy hisobni server qayta tekshiradi). */
export function promoDiscount(p: AppliedPromo | null, subtotal: number): number {
  if (!p) return 0;
  const chk = checkPromo({ ...p, minTotal: 0, maxUses: null, used: 0, expiresAt: null, active: true }, subtotal);
  return chk.ok ? chk.discount : 0;
}

/* ---------------- sevimlilar va ko'rilganlar ---------------- */

export function toggleFav(id: string): boolean {
  const has = state.favs.includes(id);
  setState({ favs: has ? state.favs.filter((x) => x !== id) : [id, ...state.favs] });
  return !has;
}

export function pushRecent(id: string) {
  if (state.recent[0] === id) return;
  setState({ recent: [id, ...state.recent.filter((x) => x !== id)].slice(0, 20) });
}

/* ---------------- xabarnoma (toast) ---------------- */

let toastSeq = 0;
export function toast(text: string, opts: Omit<Toast, 'id' | 'text'> = {}) {
  setState({ toast: { id: ++toastSeq, text, ...opts } });
}
