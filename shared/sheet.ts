/**
 * Mahsulotlar Excel jadvali: yuklab olish uchun varaqlar (server) va yuklangan jadvalni tekshirib,
 * yangi / yangilanadigan / xato qatorlar rejasini tuzish (admin panel). Fayl o'qish — src/admin/sheetRead.ts.
 *
 * Qoidalar:
 * - ID ustuni to'ldirilgan qator — o'sha mahsulotni yangilaydi, bo'sh — yangi mahsulot qo'shadi.
 * - Faylda yo'q ustun — mahsulotda o'zgarmaydi; ustun bor-u katak bo'sh — ixtiyoriy maydon tozalanadi
 *   (nomi, bo'limi, narxi bo'sh bo'lsa — eskisi qoladi).
 * - Fayldan o'chirilgan mahsulot do'kondan o'chmaydi.
 * - Bo'lim: ID, to'liq yo'l ("Kiyim › Erkaklar kiyimi") yoki nomi; topilmagan bo'lim yangi yaratiladi.
 */
import { COLOR_PRESETS, SIZE_PRESETS, slug } from './shop.js';
import { buildTree, type Tree } from './tree.js';
import type { Badge, Category, Color, L10n, Product, ProductImage, SizeChartId } from './types.js';
import type { Cell, SheetSpec } from './xlsx.js';

type Lang = 'uz' | 'ru' | 'en';
export type Field = 'id' | 'name' | 'category' | 'price' | 'oldPrice' | 'sizes' | 'colors' | 'images' | 'desc' | 'badge' | 'inStock' | 'active' | 'sizeChart';
export interface Column { field: Field; lang?: Lang }

export const SHEET_NAME = 'Mahsulotlar';
export const MAX_IMPORT_ROWS = 2000;

/** Yuklab olinadigan fayl ustunlari (tartib bo'yicha) */
const COLUMNS: { title: string; col: Column; width: number; wrap?: boolean }[] = [
  { title: 'Nomi (uz) *', col: { field: 'name', lang: 'uz' }, width: 34 },
  { title: 'Название (ru)', col: { field: 'name', lang: 'ru' }, width: 30 },
  { title: 'Name (en)', col: { field: 'name', lang: 'en' }, width: 28 },
  { title: "Bo'lim *", col: { field: 'category' }, width: 36 },
  { title: 'Narx *', col: { field: 'price' }, width: 12 },
  { title: 'Eski narx', col: { field: 'oldPrice' }, width: 12 },
  { title: "O'lchamlar", col: { field: 'sizes' }, width: 22 },
  { title: 'Ranglar', col: { field: 'colors' }, width: 24 },
  { title: 'Rasmlar', col: { field: 'images' }, width: 48, wrap: true },
  { title: 'Tavsif (uz)', col: { field: 'desc', lang: 'uz' }, width: 48, wrap: true },
  { title: 'Описание (ru)', col: { field: 'desc', lang: 'ru' }, width: 40, wrap: true },
  { title: 'Description (en)', col: { field: 'desc', lang: 'en' }, width: 40, wrap: true },
  { title: 'Belgi', col: { field: 'badge' }, width: 10 },
  { title: 'Sotuvda', col: { field: 'inStock' }, width: 10 },
  { title: "Ko'rinadi", col: { field: 'active' }, width: 10 },
  { title: "ID (o'zgartirmang)", col: { field: 'id' }, width: 26 },
];

/* ---------------- yordamchilar ---------------- */

/** Solishtirish uchun: kichik harf, ё→е, apostrof turlari bir xil, ortiqcha bo'shliqlarsiz */
export const norm = (s: string) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[ʻʼ’‘`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

/** Sarlavha kaliti: faqat harf va raqamlar ("Bo'lim *" → "bolim") */
const headKey = (s: string) => norm(s).replace(/\([^)]*\)/g, '').replace(/[^\p{L}\p{N}]+/gu, '');

const ALIASES: Record<string, { field: Field; lang?: Lang }> = {};
const alias = (field: Field, lang: Lang | undefined, ...names: string[]) => names.forEach((n) => (ALIASES[n] = { field, lang }));
alias('id', undefined, 'id', 'mahsulotid', 'productid');
alias('name', 'uz', 'nomi', 'nom', 'nomlanishi', 'mahsulot', 'mahsulotnomi', 'tovar', 'tovarnomi');
alias('name', 'ru', 'название', 'наименование', 'товар', 'наименованиетовара', 'названиетовара');
alias('name', 'en', 'name', 'productname', 'title');
alias('category', undefined, 'bolim', 'bolimi', 'kategoriya', 'toifa', 'category', 'категория', 'раздел');
alias('price', undefined, 'narx', 'narxi', 'narxsom', 'sotuvnarxi', 'price', 'цена', 'ценасум', 'стоимость');
alias('oldPrice', undefined, 'eskinarx', 'eskinarxi', 'chegirmasiznarx', 'oldprice', 'compareatprice', 'стараяцена', 'ценадоскидки', 'ценабезскидки');
alias('sizes', undefined, 'olchamlar', 'olcham', 'razmer', 'razmerlar', 'sizes', 'size', 'размеры', 'размер');
alias('colors', undefined, 'ranglar', 'rang', 'colors', 'color', 'colours', 'colour', 'цвета', 'цвет');
alias('images', undefined, 'rasmlar', 'rasm', 'foto', 'fotolar', 'rasmhavolasi', 'images', 'image', 'photos', 'photo', 'imageurl', 'фото', 'изображения', 'изображение', 'картинки');
alias('desc', 'uz', 'tavsif', 'tavsifi', 'izoh');
alias('desc', 'ru', 'описание');
alias('desc', 'en', 'description');
alias('badge', undefined, 'belgi', 'yorliq', 'badge', 'label', 'метка', 'бейдж');
alias('inStock', undefined, 'sotuvda', 'mavjud', 'bor', 'instock', 'stock', 'вналичии', 'наличие');
alias('active', undefined, 'korinadi', 'faol', 'active', 'visible', 'активен', 'видимый', 'показывать');
alias('sizeChart', undefined, 'olchamjadvali', 'sizechart', 'таблицаразмеров');

/** Sarlavha qatoridagi ustunlar: tanilmagan ustun — null */
export function headerColumns(row: string[]): (Column | null)[] {
  const seen = new Set<string>();
  const cols = row.map((h): Column | null => {
    const a = ALIASES[headKey(h)];
    if (!a) return null;
    const m = /\((uz|ru|en)\)|\b(uz|ru|en)$/i.exec(norm(h));
    const lang = (m ? (m[1] || m[2]).toLowerCase() : a.lang) as Lang | undefined;
    const col: Column = a.field === 'name' || a.field === 'desc' ? { field: a.field, lang: lang || 'uz' } : { field: a.field };
    const key = `${col.field}:${col.lang || ''}`;
    if (seen.has(key)) return null; // takroriy ustun — birinchisi olinadi
    seen.add(key);
    return col;
  });
  // o'zbekcha nomi bo'lmasa — birinchi nom ustuni asosiy nom bo'ladi (masalan, faqat "Название" bo'lsa)
  for (const f of ['name', 'desc'] as const) {
    if (!cols.some((c) => c?.field === f && c.lang === 'uz')) {
      const c = cols.find((x) => x?.field === f);
      if (c) c.lang = 'uz';
    }
  }
  return cols;
}

/** Varaqlar ichidan mahsulotlar jadvalini topish: birinchi 15 qatorda nomi va narxi ustunlari bo'lgan sarlavha */
export function findProductTable(sheets: { name: string; rows: string[][] }[]): { sheet: string; head: number; cols: (Column | null)[]; rows: string[][] } | null {
  const ordered = [...sheets].sort((a, b) => Number(norm(b.name) === norm(SHEET_NAME)) - Number(norm(a.name) === norm(SHEET_NAME)));
  for (const sh of ordered) {
    for (let i = 0; i < Math.min(15, sh.rows.length); i++) {
      const cols = headerColumns(sh.rows[i] || []);
      const has = (f: Field) => cols.some((c) => c?.field === f);
      if (has('name') && (has('price') || has('id'))) return { sheet: sh.name, head: i, cols, rows: sh.rows };
    }
  }
  return null;
}

/** "189 000 so'm", "189,000", "189000.00" → 189000 */
export function parseMoney(v: string): number | null {
  const s = String(v ?? '').replace(/[\s\u00a0\u202f]/g, '').replace(/so'?m|сум|uzs|sum/gi, '');
  if (!s) return null;
  const n = /^\d+([.,]\d{1,2})?$/.test(s) ? Number(s.replace(',', '.')) : Number(s.replace(/[^\d]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

/** ha/yo'q; bo'sh yoki tanilmagan — null */
export function parseYes(v: string): boolean | null {
  const s = norm(v).replace(/[.!]/g, '');
  if (!s) return null;
  if (['ha', 'xa', 'bor', 'yes', 'y', 'true', '1', '+', 'да', 'есть', 'on', 'sotuvda', "ko'rinadi"].includes(s)) return true;
  if (["yo'q", 'yoq', "yo'k", 'no', 'n', 'false', '0', '-', 'нет', 'off', 'tugagan', 'yashirin'].includes(s)) return false;
  return null;
}

const BADGES: Record<string, Badge> = {
  yangi: 'new', new: 'new', новинка: 'new', новое: 'new', нов: 'new',
  xit: 'hit', hit: 'hit', хит: 'hit', top: 'hit', 'ommabop': 'hit',
  aksiya: 'sale', chegirma: 'sale', sale: 'sale', скидка: 'sale', акция: 'sale',
};
const BADGE_NAMES: Record<Badge, string> = { new: 'Yangi', hit: 'Xit', sale: 'Aksiya' };

const CHARTS: Record<string, SizeChartId> = {
  tops: 'tops', waist: 'waist', shoes: 'shoes', none: 'none',
  'ustki kiyim': 'tops', kiyim: 'tops', shim: 'waist', poyabzal: 'shoes', "yo'q": 'none',
};

/** Faqat import uchun qo'shimcha ranglar (admin paneldagi tayyor ranglar ro'yxatidan tashqari) */
const EXTRA_COLORS: { id: string; name: L10n; hex: string }[] = [
  { id: 'red', name: { uz: 'Qizil', ru: 'Красный', en: 'Red' }, hex: '#c0392b' },
  { id: 'blue', name: { uz: "Ko'k", ru: 'Синий', en: 'Blue' }, hex: '#2f5fb3' },
  { id: 'yellow', name: { uz: 'Sariq', ru: 'Жёлтый', en: 'Yellow' }, hex: '#e8c547' },
  { id: 'orange', name: { uz: "To'q sariq", ru: 'Оранжевый', en: 'Orange' }, hex: '#e07b2a' },
  { id: 'pink', name: { uz: 'Pushti', ru: 'Розовый', en: 'Pink' }, hex: '#e8a0b4' },
  { id: 'purple', name: { uz: 'Binafsha', ru: 'Фиолетовый', en: 'Purple' }, hex: '#6b4fa0' },
  { id: 'silver', name: { uz: 'Kumush', ru: 'Серебристый', en: 'Silver' }, hex: '#c0c4c8' },
  { id: 'gold', name: { uz: 'Oltin', ru: 'Золотой', en: 'Gold' }, hex: '#c9a54a' },
  { id: 'khaki', name: { uz: 'Xaki', ru: 'Хаки', en: 'Khaki' }, hex: '#8f8a5e' },
];
const KNOWN_COLORS = [...COLOR_PRESETS, ...EXTRA_COLORS];

const colorNames = (c: { id: string; name: L10n }) => [c.id, c.name.uz, c.name.ru, c.name.en].filter(Boolean).map((x) => norm(x!));

function parseColors(v: string, existing: Color[], warn: (s: string) => void): Color[] {
  const out: Color[] = [];
  for (const raw of String(v).split(/[,;\n]+/)) {
    const tok = raw.trim();
    if (!tok) continue;
    const hm = /#([0-9a-f]{6}|[0-9a-f]{3})\b/i.exec(tok);
    let hex = hm ? `#${hm[1].toLowerCase()}` : '';
    if (hex.length === 4) hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
    const name = tok.replace(/\(?\s*#[0-9a-f]{3,6}\b\s*\)?/i, '').trim();
    if (!name) continue;
    const key = norm(name);
    const own = existing.find((c) => colorNames(c).includes(key));
    const known = own || KNOWN_COLORS.find((c) => colorNames(c).includes(key));
    let c: Color;
    if (known) c = { id: known.id, name: { ...known.name }, hex: hex || known.hex };
    else {
      if (!hex) warn(`«${name}» rangi tanilmadi — kulrang ko'rsatiladi (kodini qo'shing, masalan: ${name} #aabbcc)`);
      c = { id: slug(name) || `c${out.length}`, name: { uz: name }, hex: hex || '#888888' };
    }
    if (!out.some((x) => x.id === c.id)) out.push(c);
  }
  return out.slice(0, 24);
}

function parseSizes(v: string): string[] {
  const s = String(v).trim();
  const preset = SIZE_PRESETS.find((p) => norm(p.label).replace(/[–-]/g, '-') === norm(s).replace(/[–-]/g, '-'));
  if (preset) return [...preset.sizes];
  return [...new Set(s.split(/[,;\n|]+/).map((x) => x.trim().slice(0, 16)).filter(Boolean))].slice(0, 30);
}

/** O'lchamlarga qarab o'lcham jadvali: hammasi bitta andozada bo'lsa — o'sha jadval */
export function chartFor(sizes: string[]): SizeChartId {
  if (!sizes.length) return 'none';
  for (const p of SIZE_PRESETS) if (p.chart !== 'none' && sizes.every((x) => p.sizes.includes(x.toUpperCase()) || p.sizes.includes(x))) return p.chart;
  if (sizes.every((x) => /^(XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL)$/i.test(x))) return 'tops';
  return 'none';
}

/** Ilova bilan birga keladigan yoki do'konga yuklangan rasm — nisbiy yo'l; boshqasi — to'liq havola */
const absUrl = (u: string, origin: string) => (u.startsWith('/') ? `${origin}${u}` : u);
const OWN_PATH = /^\/(products|banners)\/[a-z0-9-]{1,60}\.(jpg|webp)$|^\/api\/app\?r=media&id=[0-9a-f]{24}$/;

/**
 * Yuklab olingan fayldagi to'liq havola (https://<do'kon>/products/…) yana nisbiy yo'lga qaytariladi:
 * manzil shu ilovaniki bo'lsa yoki mahsulotda aynan shu rasm bo'lsa (do'kon manzili o'zgargan bo'lsa ham rasm "o'zgarmagan" bo'ladi).
 */
function relUrl(u: string, origin: string, own: string[]): string {
  const m = /^https?:\/\/[^/]+(\/.*)$/i.exec(u);
  if (!m || !OWN_PATH.test(m[1])) return u;
  return u.startsWith(origin + '/') || own.includes(m[1]) ? m[1] : u;
}

function parseImages(v: string, origin: string, own: string[], warn: (s: string) => void): string[] {
  const out: string[] = [];
  for (const tok of String(v).split(/[\s,;]+/)) {
    const u = relUrl(tok.trim(), origin, own);
    if (!u) continue;
    if (/^http:\/\//i.test(u)) {
      warn(`Rasm havolasi https:// bilan boshlanishi kerak: ${u.slice(0, 60)}`);
      continue;
    }
    if (!/^https:\/\//i.test(u) && !OWN_PATH.test(u)) continue;
    if (/drive\.google\.com|docs\.google\.com/i.test(u)) warn("Google Drive havolasi rasm sifatida ochilmasligi mumkin — rasmni ilovada yuklagan ma'qul");
    if (!out.includes(u)) out.push(u);
  }
  if (out.length > 12) warn(`Rasmlar ko'p (${out.length}) — birinchi 12 tasi olinadi`);
  return out.slice(0, 12);
}

/* ---------------- yuklab olish ---------------- */

export function productSheets(products: Product[], categories: Category[], origin: string): SheetSpec[] {
  const tree = buildTree(categories);
  const path = (id: string) => tree.path(id).map((c) => c.name.uz).join(' › ');
  const cname = (c: Color) => {
    const k = KNOWN_COLORS.find((x) => x.id === c.id || norm(x.name.uz) === norm(c.name.uz));
    return k && k.hex === c.hex ? c.name.uz : `${c.name.uz} ${c.hex}`;
  };
  const yes = (b: boolean) => (b ? 'Ha' : "Yo'q");
  const rows: Cell[][] = [COLUMNS.map((c) => c.title)];
  for (const p of [...products].sort((a, b) => a.sort - b.sort)) {
    const v: Record<string, Cell> = {
      'name:uz': p.name.uz,
      'name:ru': p.name.ru,
      'name:en': p.name.en,
      category: path(p.category) || p.category,
      price: p.price,
      oldPrice: p.oldPrice || null,
      sizes: p.sizes.join(', '),
      colors: p.colors.map(cname).join(', '),
      images: p.images.map((i) => absUrl(i.url, origin)).join('\n'),
      'desc:uz': p.description.uz,
      'desc:ru': p.description.ru,
      'desc:en': p.description.en,
      badge: p.badge ? BADGE_NAMES[p.badge] : '',
      inStock: yes(p.inStock),
      active: yes(p.active),
      id: p.id,
    };
    rows.push(COLUMNS.map((c) => v[c.col.lang ? `${c.col.field}:${c.col.lang}` : c.col.field] ?? ''));
  }
  const cats: Cell[][] = [["To'liq yo'l (Bo'lim ustuniga shuni yozing)", 'ID', "Ko'rinadi"]];
  const walk = (parent: string | null) => {
    for (const c of tree.children(parent)) {
      cats.push([path(c.id), c.id, yes(c.active)]);
      walk(c.id);
    }
  };
  walk(null);
  const colors: Cell[][] = [['Nomi (uz)', 'Название (ru)', 'Name (en)', 'Kodi']];
  for (const c of KNOWN_COLORS) colors.push([c.name.uz, c.name.ru, c.name.en, c.hex]);
  const help: Cell[][] = [
    ['Qanday to\'ldiriladi'],
    ["• Har qator — bitta mahsulot. «Mahsulotlar» varag'idagi sarlavhalarni o'zgartirmang."],
    ['• Majburiy: Nomi (uz), Bo\'lim, Narx. Qolganlari ixtiyoriy.'],
    ["• ID ustuni to'la qator — o'sha mahsulotni yangilaydi. Yangi mahsulot uchun ID ni bo'sh qoldiring."],
    ["• Bo'lim: «Bo'limlar» varag'idagi to'liq yo'lni yozing (masalan: Kiyim › Erkaklar kiyimi › Futbolkalar). Yo'q bo'lim yangi yaratiladi."],
    ["• Narx — faqat raqam, so'mda: 189000. Eski narx — chegirmadan oldingi narx (yangi narxdan katta)."],
    ["• O'lchamlar — vergul bilan: S, M, L, XL. Ranglar — vergul bilan: Qora, Oq, Bej (boshqa rang: Mint #9fe2bf)."],
    ["• Rasmlar — https:// bilan boshlanadigan rasm havolalari, har biri yangi qatorda yoki vergul bilan."],
    ["• Belgi: Yangi, Xit yoki Aksiya. Sotuvda / Ko'rinadi: Ha yoki Yo'q."],
    ["• Matnni qalin qilish kerak emas — oddiy yozing. Fayldan o'chirilgan mahsulot do'kondan o'chmaydi."],
    ["• Tayyor faylni admin panel → Mahsulotlar → Excel orqali yuklang yoki shu botga yuboring."],
  ];
  return [
    { name: SHEET_NAME, rows, widths: COLUMNS.map((c) => c.width), header: true, wrap: COLUMNS.flatMap((c, i) => (c.wrap ? [i] : [])) },
    { name: "Bo'limlar", rows: cats, widths: [60, 28, 12], header: true },
    { name: 'Ranglar', rows: colors, widths: [18, 18, 18, 12], header: true },
    { name: "Yo'riqnoma", rows: help, widths: [120], header: true },
  ];
}

/* ---------------- yuklash rejasi ---------------- */

/** Serverga yuboriladigan mahsulot (api/_lib/clean.ts → cleanProduct qabul qiladi) */
export interface ProductDraft {
  id?: string;
  category: string;
  name: L10n;
  description: L10n;
  price: number;
  oldPrice: number | null;
  sizes: string[];
  colors: Color[];
  images: ProductImage[];
  art: Product['art'];
  badge: Badge | null;
  sizeChart: SizeChartId;
  inStock: boolean;
  active: boolean;
}

export interface PlanRow {
  /** Excel'dagi qator raqami (1 dan) */
  row: number;
  kind: 'new' | 'update' | 'same' | 'error';
  name: string;
  draft?: ProductDraft;
  existing?: Product;
  /** yangi yaratiladigan bo'lim kaliti (draft.category = 'new:<kalit>') */
  newCategory?: string;
  categoryLabel: string;
  errors: string[];
  warnings: string[];
}

export interface NewCategory {
  key: string;
  name: string;
  /** ota bo'lim: mavjud ID yoki yangi bo'lim kaliti ('new:<kalit>'), yuqori bo'lim — null */
  parent: string | null;
  label: string;
}

export interface ImportPlan {
  sheet: string;
  rows: PlanRow[];
  newCategories: NewCategory[];
  /** fayldagi tanilgan ustunlar */
  fields: Field[];
  /** tanilmagan ustun sarlavhalari */
  unknown: string[];
  /** qatorlar ko'pligi sababli tashlab ketilganlari */
  truncated: number;
}

const l10nKey = (v: L10n | undefined) => {
  const o: Record<string, string> = {};
  for (const k of ['uz', 'ru', 'en'] as const) if (v?.[k]) o[k] = v[k]!;
  return o;
};

/** Mahsulot o'zgargan-o'zgarmaganini solishtirish uchun kalit */
export function draftKey(p: Product | ProductDraft): string {
  return JSON.stringify([
    l10nKey(p.name), l10nKey(p.description), p.category, p.price, p.oldPrice || null, p.sizes,
    p.colors.map((c) => [c.id, l10nKey(c.name), c.hex]), p.images.map((i) => [i.url, i.thumb || '', i.color || '', i.tone || '']),
    p.badge || null, p.sizeChart || 'none', p.inStock, p.active,
  ]);
}

export const toDraft = (p: Product): ProductDraft => ({
  id: p.id,
  category: p.category,
  name: { ...p.name },
  description: { ...p.description },
  price: p.price,
  oldPrice: p.oldPrice ?? null,
  sizes: [...p.sizes],
  colors: p.colors.map((c) => ({ ...c, name: { ...c.name } })),
  images: p.images.map((i) => ({ ...i })),
  art: p.art ?? null,
  badge: p.badge ?? null,
  sizeChart: p.sizeChart || 'none',
  inStock: p.inStock,
  active: p.active,
});

const SPLIT_PATH = /\s*(?:›|»|>|\/|\\|\|)\s*/;

/** Bo'limni topish yoki yaratiladigan yangi bo'limlar ro'yxatiga qo'shish */
class CategoryResolver {
  private tree: Tree;
  private byPath = new Map<string, string>();
  private byName = new Map<string, Set<string>>();
  readonly created: NewCategory[] = [];
  private createdKeys = new Map<string, string>();

  constructor(private categories: Category[]) {
    this.tree = buildTree(categories);
    for (const c of categories) {
      const p = this.tree.path(c.id);
      for (const lang of ['uz', 'ru', 'en'] as const) {
        const names = p.map((x) => norm(x.name[lang] || x.name.uz));
        this.byPath.set(names.join('>'), c.id);
        const n = norm(c.name[lang] || '');
        if (n) {
          if (!this.byName.has(n)) this.byName.set(n, new Set());
          this.byName.get(n)!.add(c.id);
        }
      }
    }
  }

  label = (id: string) => this.tree.path(id).map((c) => c.name.uz).join(' › ');

  resolve(cell: string): { id: string; label: string; created?: string } | { error: string } {
    const raw = cell.trim();
    if (this.tree.byId.has(raw)) return { id: raw, label: this.label(raw) };
    const segs = raw.split(SPLIT_PATH).map((s) => s.trim()).filter(Boolean);
    if (!segs.length) return { error: "Bo'lim yozilmagan" };
    const keys = segs.map(norm);
    const full = this.byPath.get(keys.join('>'));
    if (full) return { id: full, label: this.label(full) };
    if (segs.length === 1) {
      const ids = [...(this.byName.get(keys[0]) || [])];
      if (ids.length === 1) return { id: ids[0], label: this.label(ids[0]) };
      if (ids.length > 1) return { error: `«${segs[0]}» nomli bo'lim bir nechta: ${ids.slice(0, 3).map(this.label).join('; ')} — to'liq yo'lini yozing` };
    } else {
      // yo'lning oxirgi qismi yozilgan bo'lishi mumkin: "Erkaklar kiyimi › Futbolkalar"
      const tail = keys.join('>');
      const hits = [...this.byPath.entries()].filter(([k]) => k.endsWith('>' + tail)).map(([, id]) => id);
      const uniq = [...new Set(hits)];
      if (uniq.length === 1) return { id: uniq[0], label: this.label(uniq[0]) };
    }
    // topilmadi — eng uzun mavjud boshidan qolganini yangi bo'lim qilib yaratamiz
    let parent: string | null = null;
    let i = 0;
    for (let k = segs.length - 1; k >= 1; k--) {
      const id = this.byPath.get(keys.slice(0, k).join('>'));
      if (id) {
        parent = id;
        i = k;
        break;
      }
    }
    let label = parent ? this.label(parent) : '';
    for (; i < segs.length; i++) {
      const key = keys.slice(0, i + 1).join('>');
      label = label ? `${label} › ${segs[i]}` : segs[i];
      let ref = this.createdKeys.get(key);
      if (!ref) {
        ref = `new:${key}`;
        this.createdKeys.set(key, ref);
        this.created.push({ key, name: segs[i].slice(0, 60), parent, label });
      }
      parent = ref;
    }
    return { id: parent!, label, created: parent! };
  }
}

export interface PlanCtx {
  products: Product[];
  categories: Category[];
  /** ilova manzili (https://…): o'z rasmlarimiz havolasini nisbiy yo'lga qaytarish uchun */
  origin: string;
}

export function buildPlan(table: NonNullable<ReturnType<typeof findProductTable>>, ctx: PlanCtx): ImportPlan {
  const { cols } = table;
  const byId = new Map(ctx.products.map((p) => [p.id, p]));
  const byName = new Map<string, Product>();
  for (const p of ctx.products) byName.set(norm(p.name.uz), p);
  const cats = new CategoryResolver(ctx.categories);
  const seenIds = new Map<string, number>();
  const has = (f: Field, lang?: Lang) => cols.some((c) => c?.field === f && (!lang || c.lang === lang));
  const body = table.rows.slice(table.head + 1);
  const truncated = Math.max(0, body.length - MAX_IMPORT_ROWS);
  const rows: PlanRow[] = [];

  body.slice(0, MAX_IMPORT_ROWS).forEach((cells, idx) => {
    const rowNo = table.head + idx + 2;
    const get = (f: Field, lang?: Lang) => {
      const i = cols.findIndex((c) => c?.field === f && (!lang || c.lang === lang));
      return i < 0 ? '' : String(cells[i] ?? '').trim();
    };
    if (!cols.some((c, i) => c && c.field !== 'id' && String(cells[i] ?? '').trim())) return; // bo'sh qator
    const errors: string[] = [];
    const warnings: string[] = [];
    const warn = (s: string) => warnings.push(s);

    const idCell = get('id');
    let existing = idCell ? byId.get(idCell) : undefined;
    if (idCell) {
      if (seenIds.has(idCell)) errors.push(`Bu ID faylda takrorlangan (${seenIds.get(idCell)}-qator)`);
      seenIds.set(idCell, rowNo);
      if (!existing) warn("Bu ID do'konda topilmadi — yangi mahsulot qo'shiladi");
    }
    const base: ProductDraft = existing
      ? toDraft(existing)
      : { category: '', name: { uz: '' }, description: { uz: '' }, price: 0, oldPrice: null, sizes: [], colors: [], images: [], art: null, badge: null, sizeChart: 'none', inStock: true, active: true };
    if (!existing && idCell) base.id = slug(idCell) || undefined;
    const d = base;

    // nomi va tavsifi
    for (const lang of ['uz', 'ru', 'en'] as const) {
      if (has('name', lang)) {
        const v = get('name', lang).slice(0, 120);
        if (v) d.name[lang] = v;
        else if (lang !== 'uz') delete d.name[lang];
      }
      if (has('desc', lang)) {
        const v = get('desc', lang).slice(0, 2000);
        if (v) d.description[lang] = v;
        else if (lang === 'uz') d.description.uz = '';
        else delete d.description[lang];
      }
    }
    if (!d.name.uz) errors.push('Nomi yozilmagan');
    if (!existing && d.name.uz && !idCell && byName.has(norm(d.name.uz))) {
      warn("Shu nomli mahsulot do'konda bor — yana bittasi qo'shiladi. Uni yangilash uchun ID ustunini to'ldiring");
    }

    // bo'lim
    let newCategory: string | undefined;
    let categoryLabel = existing ? cats.label(existing.category) : '';
    if (has('category') && get('category')) {
      const r = cats.resolve(get('category'));
      if ('error' in r) errors.push(r.error);
      else {
        d.category = r.id;
        categoryLabel = r.label;
        newCategory = r.created;
      }
    } else if (!existing) errors.push("Bo'lim yozilmagan");

    // narx
    if (has('price') && get('price')) {
      const n = parseMoney(get('price'));
      if (n) d.price = n;
      else errors.push(`Narx noto'g'ri: «${get('price')}»`);
    } else if (!existing) errors.push('Narx yozilmagan');
    if (has('oldPrice')) {
      const raw = get('oldPrice');
      const n = raw ? parseMoney(raw) : null;
      if (raw && !n) warn(`Eski narx tushunarsiz: «${raw}» — e'tiborsiz qoldirildi`);
      if (n && d.price && n <= d.price) warn("Eski narx yangi narxdan katta bo'lishi kerak — e'tiborsiz qoldirildi");
      d.oldPrice = n && n > d.price ? n : null;
    } else if (d.oldPrice && d.oldPrice <= d.price) d.oldPrice = null;

    // o'lcham, rang, rasm
    if (has('sizes')) {
      const sizes = parseSizes(get('sizes'));
      if (JSON.stringify(sizes) !== JSON.stringify(d.sizes)) {
        d.sizes = sizes;
        if (!has('sizeChart')) d.sizeChart = chartFor(sizes);
      }
    }
    if (has('sizeChart')) {
      const v = norm(get('sizeChart'));
      d.sizeChart = CHARTS[v] || (v ? d.sizeChart : chartFor(d.sizes));
    }
    if (has('colors')) d.colors = parseColors(get('colors'), existing?.colors || [], warn);
    if (has('images')) {
      const old = existing?.images || [];
      const urls = parseImages(get('images'), ctx.origin, old.map((i) => i.url), warn);
      d.images = urls.map((u) => old.find((i) => i.url === u) || { url: u });
    }
    // rangga bog'langan rasm: rang olib tashlansa — bog'lanish ham olinadi
    d.images = d.images.map((i) => (i.color && !d.colors.some((c) => c.id === i.color) ? (({ color: _c, ...rest }) => rest)(i) : i));

    // belgi va holat
    if (has('badge')) {
      const v = norm(get('badge'));
      d.badge = v ? BADGES[v] ?? null : null;
      if (v && !BADGES[v]) warn(`Belgi tanilmadi: «${get('badge')}» (Yangi, Xit yoki Aksiya)`);
    }
    for (const f of ['inStock', 'active'] as const) {
      if (!has(f)) continue;
      const y = parseYes(get(f));
      if (y !== null) d[f] = y;
      else if (get(f)) warn(`«${get(f)}» — Ha yoki Yo'q yozing`);
    }

    const kind: PlanRow['kind'] = errors.length ? 'error' : !existing ? 'new' : draftKey(existing) === draftKey(d) ? 'same' : 'update';
    rows.push({ row: rowNo, kind, name: d.name.uz || existing?.name.uz || '—', draft: errors.length ? undefined : d, existing, newCategory, categoryLabel, errors, warnings });
  });

  // faqat xatosiz qatorlarga kerak bo'lgan yangi bo'limlar yaratiladi
  const needed = new Set<string>();
  const byKey = new Map(cats.created.map((c) => [`new:${c.key}`, c]));
  for (const r of rows) {
    for (let ref = r.kind === 'error' ? undefined : r.newCategory; ref && byKey.has(ref); ref = byKey.get(ref)!.parent || undefined) needed.add(ref);
  }
  const unknown = table.rows[table.head].filter((h, i) => String(h ?? '').trim() && !cols[i]).map(String);
  return {
    sheet: table.sheet,
    rows,
    newCategories: cats.created.filter((c) => needed.has(`new:${c.key}`)),
    fields: [...new Set(cols.filter(Boolean).map((c) => c!.field))],
    unknown,
    truncated,
  };
}
