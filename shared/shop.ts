/**
 * Ilova va server uchun umumiy hisob-kitoblar: narx, chegirma, yetkazib berish, viloyatlar, holatlar.
 * Narxlar faqat shu funksiyalar bilan hisoblanadi — server buyurtmani ham shular bilan tekshiradi.
 */
import type { L10n, Lang, Order, OrderStatus, Promo, PublicSettings, SizeChartId } from './types.js';

export const pick = (t: L10n | undefined | null, lang: Lang): string =>
  !t ? '' : (lang !== 'uz' && t[lang]?.trim()) || t.uz || t.ru || t.en || '';

/** Buyurtma qatorining varianti: "Qora · XL", rangi yoki o'lchami yo'q tovarda — bori, hech biri bo'lmasa — bo'sh */
export const variantText = (colorName: L10n | undefined | null, size: string | undefined | null, lang: Lang, sep = ' · '): string =>
  [pick(colorName, lang), size || ''].filter(Boolean).join(sep);

/** Sharh qoldirish mumkin: buyurtma yetkazilgan va mijoz "olmadim" demagan (yoki muammo hal qilingan) */
export const reviewable = (o: Pick<Order, 'status' | 'receiveIssue'>) => o.status === 'delivered' && !o.receiveIssue;

/** Sharh matni uzunligi chegarasi */
export const REVIEW_MAX = 1000;

export const CURRENCY: Record<Lang, string> = { uz: "so'm", ru: 'сум', en: 'UZS' };

export function formatSum(n: number, lang: Lang = 'uz'): string {
  const num = Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${num} ${CURRENCY[lang]}`;
}

export const REGIONS: L10n[] = [
  { uz: 'Toshkent viloyati', ru: 'Ташкентская область', en: 'Tashkent region' },
  { uz: 'Andijon', ru: 'Андижан', en: 'Andijan' },
  { uz: "Farg'ona", ru: 'Фергана', en: 'Fergana' },
  { uz: 'Namangan', ru: 'Наманган', en: 'Namangan' },
  { uz: 'Samarqand', ru: 'Самарканд', en: 'Samarkand' },
  { uz: 'Buxoro', ru: 'Бухара', en: 'Bukhara' },
  { uz: 'Navoiy', ru: 'Навои', en: 'Navoi' },
  { uz: 'Qashqadaryo', ru: 'Кашкадарья', en: 'Kashkadarya' },
  { uz: 'Surxondaryo', ru: 'Сурхандарья', en: 'Surkhandarya' },
  { uz: 'Jizzax', ru: 'Джизак', en: 'Jizzakh' },
  { uz: 'Sirdaryo', ru: 'Сырдарья', en: 'Syrdarya' },
  { uz: 'Xorazm', ru: 'Хорезм', en: 'Khorezm' },
  { uz: "Qoraqalpog'iston", ru: 'Каракалпакстан', en: 'Karakalpakstan' },
  // Yangi hudud faqat oxiriga qo'shiladi: mijoz profilida tanlangan hudud indeks bilan saqlanadi
  { uz: 'Toshkent shahri', ru: 'Ташкент', en: 'Tashkent city' },
];

/** Ro'yxatda ko'rsatish tartibi (REGIONS indekslari): Toshkent shahri birinchi, qolganlari avvalgidek */
export const REGION_ORDER: number[] = [REGIONS.length - 1, ...REGIONS.slice(0, -1).map((_, i) => i)];

export const STATUS_TEXT: Record<OrderStatus, L10n> = {
  pending_payment: { uz: "To'lov kutilmoqda", ru: 'Ожидает оплаты', en: 'Awaiting payment' },
  new: { uz: 'Yangi', ru: 'Новый', en: 'New' },
  confirmed: { uz: 'Qabul qilindi', ru: 'Принят', en: 'Confirmed' },
  shipping: { uz: "Yo'lda", ru: 'В пути', en: 'On the way' },
  delivered: { uz: 'Yetkazildi', ru: 'Доставлен', en: 'Delivered' },
  cancelled: { uz: 'Bekor qilindi', ru: 'Отменён', en: 'Cancelled' },
};

export const STATUS_EMOJI: Record<OrderStatus, string> = {
  pending_payment: '⏳', new: '🆕', confirmed: '✅', shipping: '🚚', delivered: '📦', cancelled: '❌',
};

/** Admin qaysi holatdan qaysi holatga o'tkaza oladi */
export const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ['cancelled'],
  new: ['confirmed', 'cancelled'],
  confirmed: ['shipping', 'cancelled'],
  shipping: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

/* ---------------- Narx hisoblash ---------------- */

export type PromoCheck =
  | { ok: true; discount: number; promo: Pick<Promo, 'code' | 'type' | 'value'> }
  | { ok: false; error: 'invalid' | 'expired' | 'used' | 'min'; minTotal?: number };

export function checkPromo(promo: Promo | null | undefined, subtotal: number, now = Date.now()): PromoCheck {
  if (!promo || !promo.active) return { ok: false, error: 'invalid' };
  if (promo.expiresAt && Date.parse(promo.expiresAt) < now) return { ok: false, error: 'expired' };
  if (promo.maxUses != null && promo.used >= promo.maxUses) return { ok: false, error: 'used' };
  if (subtotal < (promo.minTotal || 0)) return { ok: false, error: 'min', minTotal: promo.minTotal };
  const raw = promo.type === 'percent' ? (subtotal * Math.min(100, Math.max(0, promo.value))) / 100 : promo.value;
  // chegirma 100 so'mgacha yaxlitlanadi va mahsulotlar summasidan oshmaydi
  const discount = Math.max(0, Math.min(subtotal, Math.floor(raw / 100) * 100));
  return { ok: true, discount, promo: { code: promo.code, type: promo.type, value: promo.value } };
}

/** null — narxni operator aytadi (summaga qo'shilmaydi) */
export function deliveryFee(s: PublicSettings, method: 'city' | 'region', goods: number): number | null {
  const opt = s.delivery[method];
  if (opt.fee == null) return null;
  if (s.delivery.freeFrom != null && goods >= s.delivery.freeFrom) return 0;
  return Math.max(0, opt.fee);
}

export interface Totals { subtotal: number; discount: number; deliveryFee: number | null; total: number }

export function calcTotals(subtotal: number, discount: number, fee: number | null): Totals {
  const goods = Math.max(0, subtotal - discount);
  return { subtotal, discount, deliveryFee: fee, total: goods + (fee || 0) };
}

/* ---------------- O'lcham jadvallari ---------------- */

export interface SizeChart { title: L10n; head: L10n[]; rows: string[][]; tip: L10n }

export const SIZE_CHARTS: Record<Exclude<SizeChartId, 'none'>, SizeChart> = {
  tops: {
    title: { uz: 'Kiyim o‘lchamlari', ru: 'Размеры одежды', en: 'Clothing sizes' },
    head: [
      { uz: "O'lcham", ru: 'Размер', en: 'Size' },
      { uz: 'RU', ru: 'RU', en: 'RU' },
      { uz: "Ko'krak, sm", ru: 'Грудь, см', en: 'Chest, cm' },
      { uz: 'Bel, sm', ru: 'Талия, см', en: 'Waist, cm' },
      { uz: "Bo'y, sm", ru: 'Рост, см', en: 'Height, cm' },
    ],
    rows: [
      ['S', '46', '90–94', '76–80', '170–176'],
      ['M', '48', '94–98', '80–84', '174–180'],
      ['L', '50', '98–102', '84–88', '176–182'],
      ['XL', '52', '102–106', '88–92', '178–184'],
      ['XXL', '54', '106–110', '92–96', '180–186'],
    ],
    tip: {
      uz: "Ko'krakni eng keng joyidan, belni kindik balandligida o'lchang. Ikki o'lcham orasida bo'lsangiz — kattasini tanlang.",
      ru: 'Грудь измеряйте по самой широкой части, талию — на уровне пупка. Если вы между размерами — берите больший.',
      en: 'Measure your chest at its widest point and your waist at navel height. Between sizes? Pick the larger one.',
    },
  },
  waist: {
    title: { uz: 'Shim o‘lchamlari', ru: 'Размеры брюк', en: 'Trouser sizes' },
    head: [
      { uz: 'W (dyuym)', ru: 'W (дюйм)', en: 'W (inch)' },
      { uz: 'Bel, sm', ru: 'Талия, см', en: 'Waist, cm' },
      { uz: 'Son, sm', ru: 'Бёдра, см', en: 'Hips, cm' },
      { uz: 'RU', ru: 'RU', en: 'RU' },
    ],
    rows: [
      ['29', '74', '92', '44–46'],
      ['30', '76', '94', '46'],
      ['31', '79', '97', '46–48'],
      ['32', '81', '99', '48'],
      ['33', '84', '102', '48–50'],
      ['34', '86', '104', '50'],
      ['36', '91', '109', '52'],
    ],
    tip: {
      uz: "Belni shim kiyiladigan joydan, sonni eng keng joyidan o'lchang.",
      ru: 'Талию измеряйте там, где сидят брюки, бёдра — по самой широкой части.',
      en: 'Measure your waist where trousers sit and your hips at the widest point.',
    },
  },
  shoes: {
    title: { uz: 'Oyoq kiyim o‘lchamlari', ru: 'Размеры обуви', en: 'Shoe sizes' },
    head: [
      { uz: 'EU', ru: 'EU', en: 'EU' },
      { uz: 'Oyoq uzunligi, sm', ru: 'Длина стопы, см', en: 'Foot length, cm' },
      { uz: 'US', ru: 'US', en: 'US' },
    ],
    rows: [
      ['39', '25.0', '6.5'],
      ['40', '25.7', '7'],
      ['41', '26.3', '8'],
      ['42', '27.0', '8.5'],
      ['43', '27.7', '9.5'],
      ['44', '28.3', '10'],
      ['45', '29.0', '11'],
    ],
    tip: {
      uz: "Kechqurun qog'oz ustida turib, tovondan eng uzun barmoqqacha o'lchang.",
      ru: 'Измеряйте вечером, стоя на листе бумаги: от пятки до самого длинного пальца.',
      en: 'Measure in the evening standing on paper, from heel to the longest toe.',
    },
  },
};

export const SIZE_PRESETS: { id: string; label: string; sizes: string[]; chart: SizeChartId }[] = [
  { id: 'tops', label: 'S–XXL', sizes: ['S', 'M', 'L', 'XL', 'XXL'], chart: 'tops' },
  { id: 'waist', label: '29–36', sizes: ['29', '30', '31', '32', '33', '34', '36'], chart: 'waist' },
  { id: 'shoes', label: '39–45', sizes: ['39', '40', '41', '42', '43', '44', '45'], chart: 'shoes' },
  { id: 'one', label: 'One size', sizes: ['One size'], chart: 'none' },
];

export const COLOR_PRESETS: { id: string; name: L10n; hex: string }[] = [
  { id: 'black', name: { uz: 'Qora', ru: 'Чёрный', en: 'Black' }, hex: '#1f2023' },
  { id: 'white', name: { uz: 'Oq', ru: 'Белый', en: 'White' }, hex: '#f1f0ec' },
  { id: 'beige', name: { uz: 'Bej', ru: 'Бежевый', en: 'Beige' }, hex: '#d4bf9f' },
  { id: 'navy', name: { uz: "To'q ko'k", ru: 'Тёмно-синий', en: 'Navy' }, hex: '#1f2b46' },
  { id: 'olive', name: { uz: 'Zaytun', ru: 'Оливковый', en: 'Olive' }, hex: '#5d6443' },
  { id: 'grey', name: { uz: 'Kulrang', ru: 'Серый', en: 'Grey' }, hex: '#8b8f95' },
  { id: 'brown', name: { uz: 'Jigarrang', ru: 'Коричневый', en: 'Brown' }, hex: '#6a4a34' },
  { id: 'denim', name: { uz: "Jinsi ko'k", ru: 'Деним', en: 'Denim' }, hex: '#3e5c82' },
  { id: 'sky', name: { uz: 'Havorang', ru: 'Голубой', en: 'Light blue' }, hex: '#a9c0dc' },
  { id: 'burgundy', name: { uz: 'Bordo', ru: 'Бордовый', en: 'Burgundy' }, hex: '#6b2333' },
  { id: 'green', name: { uz: 'Yashil', ru: 'Зелёный', en: 'Green' }, hex: '#2f5d46' },
  { id: 'camel', name: { uz: 'Tuya juni', ru: 'Кэмел', en: 'Camel' }, hex: '#b08457' },
];

export const slug = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
