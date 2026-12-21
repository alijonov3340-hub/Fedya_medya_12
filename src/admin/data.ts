/**
 * Admin panel uchun ma'lumotlar: server bilan aloqa va umumiy holat (store).
 */
import { useSyncExternalStore } from 'react';
import type { Banner, Category, Order, Product, Promo, PublicSettings } from '../../shared/types';
import { api, ApiError } from '../lib/api';
import { loadCatalog } from '../store';

export type StoredSettings = Omit<PublicSettings, 'bot' | 'payments'> & { payments: { cash: boolean } };

export interface PaymentsInfo {
  hasToken: boolean;
  tokenKind: 'test' | 'live' | 'other' | null;
  fromEnv: boolean;
  onlineEnabled: boolean;
  onlineLabel: string;
}

export interface BotStatus {
  username?: string;
  mainApp?: boolean;
  webhook?: string;
  error?: string;
  at?: number;
}

/** SMS (Eskiz) sozlamalari — parolsiz */
export interface SmsInfo {
  enabled: boolean;
  connected: boolean;
  email: string;
  fromEnv: boolean;
  from: string;
  trigger: 'confirmed' | 'new';
  template: string;
}

export interface AdminData {
  products: Product[];
  categories: Category[];
  banners: Banner[];
  promos: Promo[];
  settings: StoredSettings;
  payments: PaymentsInfo;
  bot: BotStatus | null;
  sms: SmsInfo;
  blob: boolean;
  adminCount: number;
}

export interface Stats {
  today: { n: number; sum: number };
  week: { n: number; sum: number };
  month: { n: number; sum: number };
  newCount: number;
  activeCount: number;
  /** mijoz "olmadim" degan, hal qilinmagan buyurtmalar */
  issueCount: number;
  series: { day: string; n: number; sum: number }[];
  top: { id: string; qty: number }[];
}

export type AdminOrder = Order;
export type OrderFilter = 'all' | 'new' | 'active' | 'delivered' | 'cancelled' | 'unpaid' | 'issues';

/* ---------------- server bilan aloqa ---------------- */

export function adminGet<T = any>(a: string, params: Record<string, string | number | undefined> = {}) {
  const qs = new URLSearchParams({ a });
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') qs.set(k, String(v));
  return api<T>(`/api/admin?${qs}`);
}

export function adminPost<T = any>(a: string, body: Record<string, unknown> = {}, timeout?: number) {
  return api<T>('/api/admin', { body: { a, ...body }, timeout });
}

/* ---------------- holat (store) ---------------- */

interface AdminState {
  data: AdminData | null;
  error: string | null;
  stats: Stats | null;
}

let state: AdminState = { data: null, error: null, stats: null };
const subs = new Set<() => void>();

function set(patch: Partial<AdminState>) {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
}

export const getAdmin = () => state;

export function useAdmin<T>(sel: (s: AdminState) => T): T {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => sel(state),
  );
}

let loading: Promise<void> | null = null;
export function loadAdmin(): Promise<void> {
  if (loading) return loading;
  loading = adminGet<AdminData & { ok: true }>('catalog')
    .then((d) => {
      const { ok: _ok, ...data } = d;
      set({ data, error: null });
    })
    .catch((e) => set({ error: e instanceof ApiError ? e.code : 'network' }))
    .finally(() => {
      loading = null;
    });
  return loading;
}

export async function loadStats() {
  try {
    const s = await adminGet<Stats & { ok: true }>('stats');
    set({ stats: s });
  } catch {
    /* statistika muhim emas — keyingi safar yuklanadi */
  }
}

/** Ma'lumotni joyida yangilash (serverdan qaytgan javob asosida) */
export function patchData(fn: (d: AdminData) => AdminData) {
  if (state.data) set({ data: fn(state.data) });
}

let shopTimer: ReturnType<typeof setTimeout> | undefined;
/** O'zgarishdan keyin do'kon (mijozlar ko'radigan) katalogini yangilash */
export function refreshShop() {
  clearTimeout(shopTimer);
  shopTimer = setTimeout(() => void loadCatalog(true), 400);
}

/* ---------------- xatolar ---------------- */

const ERRORS: Record<string, string> = {
  network: "Internet bilan aloqa yo'q. Qayta urinib ko'ring.",
  timeout: "Internet sekin — javob kelmadi. Qayta urinib ko'ring.",
  server: "Serverda xatolik. Birozdan so'ng qayta urinib ko'ring.",
  auth: "Telegram orqali kirish tasdiqlanmadi. Ilovani bot orqali qayta oching.",
  forbidden: "Sizda admin huquqi yo'q.",
  not_found: 'Topilmadi (o\'chirilgan bo\'lishi mumkin).',
  name: 'Nomini kiriting (o\'zbekcha).',
  title: 'Sarlavhani kiriting.',
  category: 'Kategoriyani tanlang.',
  price: "Narxni to'g'ri kiriting.",
  sizes: "Kamida bitta o'lcham qo'shing.",
  colors: "Kamida bitta rang qo'shing.",
  code: 'Promo-kod kamida 3 ta belgidan iborat bo\'lsin (harf va raqam).',
  value: "Chegirma miqdorini kiriting.",
  exists: 'Bunday promo-kod allaqachon bor.',
  in_use: "Bu kategoriyada mahsulotlar bor. Avval ularni boshqa kategoriyaga o'tkazing.",
  bad_transition: "Bu holatga o'tkazib bo'lmaydi. Sahifani yangilang.",
  changed: "Buyurtma boshqa admin tomonidan o'zgartirildi. Ma'lumot yangilandi.",
  delivery_off: "Kamida bitta yetkazib berish usuli yoqilgan bo'lishi kerak.",
  token_format: "To'lov tokeni noto'g'ri ko'rinishda. BotFather bergan tokenni to'liq nusxalang.",
  token_invalid: "Token ishlamadi: Telegram uni qabul qilmadi. Tokenni tekshirib, qayta kiriting.",
  too_large: 'Rasm juda katta (3 MB dan oshmasin).',
  not_image: 'Bu fayl rasm emas (JPG, PNG yoki WEBP bo\'lsin).',
  broken: "Rasm fayli buzilgan. Boshqa rasm tanlang.",
  no_file: 'Rasm tanlanmadi.',
  bot_unknown: "Bot hali ulanmagan. Avval «Bot» bo'limida botni ulang.",
  env_admin: "Asosiy adminni bu yerdan o'chirib bo'lmaydi (u Vercel sozlamalarida).",
  self: "O'zingizni adminlikdan o'chira olmaysiz.",
  no_db: "Ma'lumotlar bazasi ulanmagan. Qo'llanmadagi «Neon» bo'limini bajaring.",
  courier_phone: "Yetkazib beruvchining telefon raqamini to'g'ri kiriting.",
  courier_name: 'Yetkazib beruvchining ismi yoki telefonini kiriting.',
  sms_template: 'SMS matnini kiriting (kamida 5 ta belgi).',
  sms_from: "Jo'natuvchi nomi 2–11 ta lotin harfi yoki raqamdan iborat bo'lsin.",
  sms_email: "Eskiz'dagi email manzilingizni to'g'ri kiriting.",
  sms_password: "Eskiz parolini (yoki maxfiy kalitini) kiriting.",
  sms_auth: "Eskiz'ga kirib bo'lmadi — email yoki parol noto'g'ri.",
  sms_not_connected: "Avval Eskiz hisobini ulang (email va parol).",
  sms_phone: "Telefon raqam O'zbekiston raqami bo'lsin: +998 XX XXX XX XX.",
  sms_failed: 'SMS yuborilmadi.',
};

export function adminError(e: unknown): string {
  const code = e instanceof ApiError ? e.code : 'network';
  if (code === 'in_use' && e instanceof ApiError && e.data?.count) {
    return `Bu kategoriyada ${e.data.count} ta mahsulot bor. Avval ularni boshqa kategoriyaga o'tkazing.`;
  }
  // Eskiz qaytargan aniq sabab
  if (e instanceof ApiError && typeof e.data?.detail === 'string' && code.startsWith('sms_')) {
    return code === 'sms_auth' ? `Eskiz'ga kirib bo'lmadi: ${e.data.detail}` : `${ERRORS[code] || 'Xatolik.'} Sabab: ${e.data.detail}`;
  }
  return ERRORS[code] || `Xatolik: ${code}`;
}

export const errorCode = (e: unknown) => (e instanceof ApiError ? e.code : 'network');

/* ---------------- formatlash ---------------- */

const nf = new Intl.NumberFormat('ru-RU');
/** 1250000 → "1 250 000" */
export const num = (n: number) => nf.format(Math.round(n)).replace(/\u00a0/g, ' ');
export const sum = (n: number) => `${num(n)} so'm`;

/** Qisqa ko'rinish: 1 250 000 → "1,25 mln", 45 000 → "45 ming" */
export function compact(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e9) return `${trim(n / 1e9)} mlrd`;
  if (a >= 1e6) return `${trim(n / 1e6)} mln`;
  if (a >= 1e4) return `${trim(n / 1e3)} ming`;
  return num(n);
}
const trim = (v: number) => (Math.abs(v) >= 100 ? Math.round(v).toString() : v.toFixed(Math.abs(v) >= 10 ? 1 : 2).replace(/\.?0+$/, '')).replace('.', ',');

/** Kiritilgan matndan raqam: "1 250 000" → 1250000 */
export const parseNum = (s: string): number | null => {
  const d = s.replace(/[^\d]/g, '');
  return d ? Number(d) : null;
};
