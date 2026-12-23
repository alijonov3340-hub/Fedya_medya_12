/**
 * Admin paneldan kelgan ma'lumotlarni tekshirish va tozalash.
 */
import crypto from 'node:crypto';
import { slug } from '../../shared/shop.js';
import { buildTree } from '../../shared/tree.js';
import { ARTS, type Art, type Banner, type BannerAction, CAT_ICONS, type Category, type CatIcon, type Color, type Courier, type Product, type ProductImage, type Promo, type Sale } from '../../shared/types.js';
import type { StoredSettings } from './data.js';
import { normCode } from './data.js';
import { bool, HttpError, int, l10n, str } from './http.js';

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const HEX = /^#[0-9a-f]{6}$/i;
const rand = (n = 4) => crypto.randomBytes(n).toString('hex').slice(0, n);

export const safeUrl = (u: unknown): string => {
  const s = String(u ?? '').trim();
  if (/^https:\/\/[^\s"'<>]+$/i.test(s) && s.length < 600) return s;
  if (/^\/api\/app\?r=media&id=[0-9a-f]{24}$/.test(s)) return s;
  if (/^\/(banners|products)\/[a-z0-9-]{1,60}\.(jpg|webp)$/.test(s)) return s; // ilova bilan birga keladigan rasmlar (public/banners, public/products)
  return '';
};

const art = (v: unknown): Art | null => (ARTS.includes(v as Art) ? (v as Art) : null);

export function cleanProduct(x: any, existing: Product | null, categories: Set<string>): Product {
  const name = l10n(x?.name, 120);
  if (!name.uz) throw new HttpError(400, 'name');
  const category = str(x?.category, 40);
  if (!categories.has(category)) throw new HttpError(400, 'category');
  const price = int(x?.price, 0, 1_000_000_000, 0);
  if (price <= 0) throw new HttpError(400, 'price');
  let oldPrice: number | null = x?.oldPrice ? int(x.oldPrice, 0, 1_000_000_000, 0) : null;
  if (!oldPrice || oldPrice <= price) oldPrice = null;
  // o'lcham va rang ixtiyoriy: kiyim-poyabzal bo'lmagan tovarlarda (telefon, idish...) ular bo'lmaydi
  const sizes = [...new Set(arr(x?.sizes).map((s) => str(s, 16)).filter(Boolean))].slice(0, 30);
  const seen = new Set<string>();
  const colors: Color[] = arr(x?.colors)
    .slice(0, 24)
    .map((c, i) => {
      const nm = l10n(c?.name, 40);
      let id = slug(str(c?.id, 30)) || slug(nm.uz) || `c${i}`;
      while (seen.has(id)) id = `${id}-${i}`;
      seen.add(id);
      return { id, name: nm, hex: HEX.test(c?.hex) ? String(c.hex).toLowerCase() : '#888888' };
    })
    .filter((c) => c.name.uz);
  const images: ProductImage[] = arr(x?.images)
    .slice(0, 12)
    .map((i) => {
      const img: ProductImage = { url: safeUrl(i?.url) };
      const thumb = safeUrl(i?.thumb);
      if (thumb) img.thumb = thumb;
      if (HEX.test(i?.tone)) img.tone = String(i.tone).toLowerCase();
      if (colors.some((c) => c.id === i?.color)) img.color = String(i.color);
      return img;
    })
    .filter((i) => i.url);
  const badge = ['new', 'hit', 'sale'].includes(x?.badge) ? x.badge : null;
  const sizeChart = ['tops', 'waist', 'shoes', 'none'].includes(x?.sizeChart) ? x.sizeChart : 'none';
  const id = existing?.id || slug(str(x?.id, 40)) || `${slug(name.uz) || 'p'}-${rand()}`;
  return {
    id,
    category,
    name,
    description: l10n(x?.description, 2000, true),
    price,
    oldPrice,
    sizes,
    colors,
    images,
    art: art(x?.art),
    badge,
    sizeChart,
    inStock: bool(x?.inStock, true),
    active: bool(x?.active, true),
    sort: int(x?.sort, -1e6, 1e6, existing?.sort ?? 0),
    popularity: existing?.popularity ?? int(x?.popularity, 0, 1e6, 50),
    createdAt: existing?.createdAt || new Date().toISOString(),
  };
}

/**
 * Bo'lim: ota bo'lim mavjud bo'lishi va o'zi yoki o'zining ichki bo'limi bo'lmasligi kerak (aylanma bog'lanish bo'lmasin).
 * all — bazadagi barcha bo'limlar.
 */
export function cleanCategory(x: any, existing: Category | null, all: Category[]): Category {
  const name = l10n(x?.name, 60);
  if (!name.uz) throw new HttpError(400, 'name');
  const id = existing?.id || slug(str(x?.id, 30)) || slug(name.uz) || `cat-${rand()}`;
  let parent: string | null = str(x?.parent, 40) || null;
  if (parent) {
    if (!all.some((c) => c.id === parent)) throw new HttpError(400, 'parent');
    if (existing && buildTree(all).subtree(existing.id).has(parent)) throw new HttpError(400, 'parent_loop');
  }
  return {
    id,
    name,
    parent,
    icon: CAT_ICONS.includes(x?.icon) ? (x.icon as CatIcon) : null,
    image: safeUrl(x?.image) || null,
    emoji: str(x?.emoji, 8),
    art: art(x?.art),
    sort: int(x?.sort, -1e6, 1e6, existing?.sort ?? 0),
    active: bool(x?.active, true),
  };
}

export function cleanBanner(x: any, existing: Banner | null): Banner {
  const title = l10n(x?.title, 60);
  if (!title.uz) throw new HttpError(400, 'title');
  const a = x?.action || {};
  let action: BannerAction = { type: 'none' };
  if (a.type === 'category' && str(a.value, 40)) action = { type: 'category', value: str(a.value, 40) };
  else if (a.type === 'product' && str(a.value, 60)) action = { type: 'product', value: str(a.value, 60) };
  else if (a.type === 'collection' && ['new', 'hit', 'sale'].includes(a.value)) action = { type: 'collection', value: a.value };
  else if (a.type === 'sale' && str(a.value, 40)) action = { type: 'sale', value: str(a.value, 40) };
  else if (a.type === 'url' && safeUrl(a.value)) action = { type: 'url', value: safeUrl(a.value) };
  const arts = arr(x?.arts)
    .slice(0, 3)
    .map((v) => ({ art: art(v?.art), color: HEX.test(v?.color) ? String(v.color) : '#1f2023' }))
    .filter((v): v is { art: Art; color: string } => !!v.art);
  return {
    id: existing?.id || slug(str(x?.id, 30)) || `b-${rand()}`,
    title,
    subtitle: l10n(x?.subtitle, 120),
    cta: l10n(x?.cta, 30),
    image: safeUrl(x?.image) || null,
    arts,
    theme: ['dark', 'light', 'gold'].includes(x?.theme) ? x.theme : 'dark',
    action,
    active: bool(x?.active, true),
    start: isoOrNull(x?.start),
    end: isoOrNull(x?.end),
    sort: int(x?.sort, -1e6, 1e6, existing?.sort ?? 0),
  };
}

/** ISO vaqt yoki null (2000–2100 yillar oralig'ida) */
function isoOrNull(v: unknown): string | null {
  const t = v ? Date.parse(String(v)) : NaN;
  return Number.isFinite(t) && t > 946684800000 && t < 4102444800000 ? new Date(t).toISOString() : null;
}

/** Aksiya: nomi, chegirma 0–90%, mahsulotlar (mavjudlari) va bo'limlar, muddat (tugashi boshlanishidan keyin) */
export function cleanSale(x: any, existing: Sale | null, products: Set<string>, categories: Set<string>): Sale {
  const title = l10n(x?.title, 60);
  if (!title.uz) throw new HttpError(400, 'title');
  const start = isoOrNull(x?.start);
  const end = isoOrNull(x?.end);
  if (start && end && Date.parse(end) <= Date.parse(start)) throw new HttpError(400, 'sale_dates');
  const ids = [...new Set(arr(x?.products).map((v) => str(v, 60)))].filter((id) => products.has(id)).slice(0, 2000);
  const cats = [...new Set(arr(x?.categories).map((v) => str(v, 40)))].filter((id) => categories.has(id)).slice(0, 50);
  if (!ids.length && !cats.length) throw new HttpError(400, 'sale_products');
  return {
    id: existing?.id || `${slug(title.uz).slice(0, 30) || 'aksiya'}-${rand(4)}`,
    title,
    subtitle: l10n(x?.subtitle, 120),
    discount: int(x?.discount, 0, 90, 0),
    products: ids,
    categories: cats,
    start,
    end,
    theme: ['dark', 'light', 'gold'].includes(x?.theme) ? x.theme : 'gold',
    image: safeUrl(x?.image) || null,
    home: bool(x?.home, true),
    active: bool(x?.active, true),
    sort: existing?.sort ?? 0,
    createdAt: existing?.createdAt || new Date().toISOString(),
  };
}

export function cleanPromo(x: any, existing: Promo | null): Promo {
  const code = normCode(x?.code);
  if (code.length < 3) throw new HttpError(400, 'code');
  const type = x?.type === 'fixed' ? 'fixed' : 'percent';
  const value = type === 'percent' ? int(x?.value, 1, 100, 0) : int(x?.value, 1, 1_000_000_000, 0);
  if (!value) throw new HttpError(400, 'value');
  const exp = x?.expiresAt ? Date.parse(String(x.expiresAt)) : NaN;
  return {
    code,
    type,
    value,
    minTotal: int(x?.minTotal, 0, 1_000_000_000, 0),
    maxUses: x?.maxUses ? int(x.maxUses, 1, 1_000_000, 1) : null,
    used: existing?.used ?? 0,
    expiresAt: Number.isFinite(exp) ? new Date(exp).toISOString() : null,
    active: bool(x?.active, true),
    note: str(x?.note, 120),
  };
}

const fee = (v: unknown): number | null => (v === null || v === '' || v === undefined ? null : int(v, 0, 100_000_000, 0));

export function cleanSettings(x: any, prev: StoredSettings): StoredSettings {
  const d = x?.delivery || {};
  const opt = (o: any, p: StoredSettings['delivery']['city']) => ({
    enabled: bool(o?.enabled, p.enabled),
    fee: o && 'fee' in o ? fee(o.fee) : p.fee,
    eta: o?.eta ? l10n(o.eta, 60) : p.eta,
  });
  const out: StoredSettings = {
    shopName: str(x?.shopName, 60) || prev.shopName,
    tagline: x?.tagline ? l10n(x.tagline, 80) : prev.tagline,
    phone: str(x?.phone, 30),
    about: x?.about ? l10n(x.about, 800, true) : prev.about,
    hours: x?.hours ? l10n(x.hours, 120) : prev.hours,
    address: x?.address ? l10n(x.address, 200) : prev.address,
    instagram: str(x?.instagram, 80).replace(/^@/, ''),
    telegram: str(x?.telegram, 80).replace(/^@/, ''),
    delivery: {
      city: opt(d.city, prev.delivery.city),
      region: opt(d.region, prev.delivery.region),
      freeFrom: 'freeFrom' in d ? fee(d.freeFrom) : prev.delivery.freeFrom,
    },
    payments: { cash: bool(x?.payments?.cash, prev.payments.cash) },
  };
  if (!out.delivery.city.enabled && !out.delivery.region.enabled) throw new HttpError(400, 'delivery_off');
  return out;
}

/** Yetkazib beruvchi: ism yoki telefon bo'lishi shart; hammasi bo'sh bo'lsa — null (olib tashlash). */
export function cleanCourier(x: any): Courier | null {
  if (!x || typeof x !== 'object') return null;
  const name = str(x.name, 60);
  const phone = str(x.phone, 30);
  const note = str(x.note, 200);
  if (!name && !phone) {
    if (note) throw new HttpError(400, 'courier_name');
    return null;
  }
  if (phone && phone.replace(/\D/g, '').length < 7) throw new HttpError(400, 'courier_phone');
  return { name, phone, ...(note ? { note } : {}) };
}
