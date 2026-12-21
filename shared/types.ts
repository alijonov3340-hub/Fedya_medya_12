/**
 * Ilova va server birga ishlatadigan turlar (types).
 * Matnlar 3 tilda: o'zbekcha majburiy, ruscha va inglizcha ixtiyoriy (bo'lmasa o'zbekchasi ko'rsatiladi).
 */

export type Lang = 'uz' | 'ru' | 'en';
export const LANGS: Lang[] = ['uz', 'ru', 'en'];
export type L10n = { uz: string; ru?: string; en?: string };

export type Art =
  | 'tshirt' | 'polo' | 'shirt' | 'hoodie' | 'sweater' | 'jacket' | 'puffer' | 'coat'
  | 'jeans' | 'pants' | 'joggers' | 'shorts' | 'sneakers' | 'shoes' | 'cap' | 'belt';

export const ARTS: Art[] = [
  'tshirt', 'polo', 'shirt', 'hoodie', 'sweater', 'jacket', 'puffer', 'coat',
  'jeans', 'pants', 'joggers', 'shorts', 'sneakers', 'shoes', 'cap', 'belt',
];

export type SizeChartId = 'tops' | 'waist' | 'shoes' | 'none';
export type Badge = 'new' | 'hit' | 'sale';

export interface Color { id: string; name: L10n; hex: string }

export interface ProductImage {
  url: string;
  /** kichik (kartochka uchun) nusxasi */
  thumb?: string;
  /** rasm yuklanguncha ko'rinadigan fon rangi */
  tone?: string;
  /** shu rang tanlanganda ko'rsatiladi (bo'lmasa — barcha ranglar uchun) */
  color?: string;
}

export interface Product {
  id: string;
  category: string;
  name: L10n;
  description: L10n;
  price: number;
  oldPrice?: number | null;
  sizes: string[];
  colors: Color[];
  images: ProductImage[];
  /** rasm bo'lmaganda chiziladigan illyustratsiya */
  art?: Art | null;
  badge?: Badge | null;
  sizeChart?: SizeChartId;
  inStock: boolean;
  active: boolean;
  sort: number;
  popularity: number;
  createdAt: string;
}

export interface Category {
  id: string;
  name: L10n;
  emoji?: string;
  art?: Art | null;
  sort: number;
  active: boolean;
}

export type BannerAction =
  | { type: 'none' }
  | { type: 'category'; value: string }
  | { type: 'product'; value: string }
  | { type: 'collection'; value: 'new' | 'hit' | 'sale' }
  | { type: 'url'; value: string };

export interface Banner {
  id: string;
  title: L10n;
  subtitle?: L10n;
  cta?: L10n;
  image?: string | null;
  /** rasm bo'lmasa — illyustratsiyalar */
  arts?: { art: Art; color: string }[];
  theme: 'dark' | 'light' | 'gold';
  action: BannerAction;
  active: boolean;
  sort: number;
}

export interface Promo {
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  minTotal: number;
  maxUses: number | null;
  used: number;
  expiresAt: string | null;
  active: boolean;
  note?: string;
}

export interface DeliveryOption {
  enabled: boolean;
  /** null — narxni operator aytadi (yetkazib berish alohida to'lanadi) */
  fee: number | null;
  eta: L10n;
}

export interface PublicSettings {
  shopName: string;
  tagline: L10n;
  phone: string;
  about: L10n;
  hours: L10n;
  address: L10n;
  instagram: string;
  telegram: string;
  delivery: {
    city: DeliveryOption;
    region: DeliveryOption;
    /** shu summadan boshlab yetkazib berish bepul (null — yo'q) */
    freeFrom: number | null;
  };
  payments: {
    cash: boolean;
    /** onlayn to'lov yoqilgan va kalit o'rnatilgan */
    online: boolean;
    onlineLabel: string;
  };
  bot: { username: string; mainApp: boolean };
}

/** SMS (Eskiz.uz) sozlamalari. Parol hech qachon ilovaga (brauzerga) yuborilmaydi. */
export interface SmsSettings {
  enabled: boolean;
  email: string;
  password: string;
  /** jo'natuvchi nomi (Eskiz bergan "nik"), odatiy — 4546 */
  from: string;
  /** qachon yuboriladi: admin qabul qilganda yoki buyurtma berilganda */
  trigger: 'confirmed' | 'new';
  /** matn: {dokon} {tel} {raqam} {summa} {ism} */
  template: string;
}

export interface PrivateSettings {
  paymentToken: string;
  onlineEnabled: boolean;
  onlineLabel: string;
  sms?: SmsSettings;
}

export interface CatalogPayload {
  v: number;
  products: Product[];
  categories: Category[];
  banners: Banner[];
  settings: PublicSettings;
}

export type OrderStatus = 'pending_payment' | 'new' | 'confirmed' | 'shipping' | 'delivered' | 'cancelled';
export const ORDER_FLOW: OrderStatus[] = ['new', 'confirmed', 'shipping', 'delivered'];

export interface OrderItem {
  id: string;
  name: L10n;
  size: string;
  color: string;
  colorName: L10n;
  colorHex: string;
  qty: number;
  price: number;
  image?: string;
  art?: Art | null;
}

/** Tarixdagi voqealar: holatlar + to'lov, kuryer, mijoz tasdig'i */
export type OrderEvent = OrderStatus | 'paid' | 'courier' | 'received' | 'issue' | 'resolved';
export interface OrderHistory { status: OrderEvent; at: string; by?: number }

/** Yetkazib beruvchi (kuryer yoki pochta) */
export interface Courier { name: string; phone: string; note?: string }

/** Mijozning tasdig'i: ilova yoki bot tugmasi orqali */
export interface ReceiptMark { at: string; via: 'app' | 'bot' }

export interface OrderSms {
  at: string;
  ok: boolean;
  event: 'new' | 'confirmed' | 'manual';
  phone: string;
  id?: string;
  error?: string;
  /** Eskiz yetkazish hisobotidan: DELIVRD, UNDELIV, REJECTED, EXPIRED */
  status?: string;
  statusAt?: string;
}

export interface Order {
  id: string;
  userId: number;
  status: OrderStatus;
  payMethod: 'cash' | 'online';
  paid: boolean;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  deliveryFee: number | null;
  total: number;
  promo: string | null;
  customer: { name: string; phone: string; username?: string; tgName?: string };
  delivery: { method: 'city' | 'region'; region?: string; address: string };
  comment: string;
  lang: Lang;
  note: string;
  createdAt: string;
  updatedAt: string;
  history: OrderHistory[];
  payment?: { chargeId?: string; providerChargeId?: string; paidAt?: string };
  courier?: Courier | null;
  /** mijoz buyurtmani olganini tasdiqladi */
  received?: ReceiptMark | null;
  /** mijoz buyurtmani olmaganini aytdi (admin hal qilguncha) */
  receiveIssue?: ReceiptMark | null;
  sms?: OrderSms | null;
}

export interface CartLine { id: string; size: string; color: string; qty: number }
