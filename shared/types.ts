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
  /** mijozlar bahosi (faqat katalogda, serverda hisoblanadi; bazada saqlanmaydi) */
  rating?: RatingInfo | null;
  /** nechta buyurtmada olingan (faqat katalogda, bekor qilinmagan buyurtmalar) */
  orders?: number;
  /** davom etayotgan aksiya (faqat hisoblangan narxda — shared/sale.ts → applySales; bazada saqlanmaydi) */
  sale?: { id: string; discount: number; end: string | null } | null;
}

/** Mahsulot bahosi: o'rtacha (1–5) va sharhlar soni */
export interface RatingInfo { avg: number; count: number }

/** Mijozga ko'rinadigan sharh */
export interface Review {
  id: string;
  rating: number;
  text: string;
  /** "Alisher K." — yoki bo'sh (mijoz ismini yashirgan) */
  name: string;
  size: string;
  colorName: L10n | null;
  reply: ReviewReply | null;
  createdAt: string;
}

export interface ReviewReply { text: string; at: string }

/** Mahsulot sharhlari sahifasi: umumiy baho, yulduzlar taqsimoti (1★..5★) va ro'yxat */
export interface ReviewPage {
  avg: number;
  count: number;
  dist: [number, number, number, number, number];
  items: Review[];
  more: boolean;
}

/** Mijozning o'z sharhi (buyurtmada, mahsulot ID si bo'yicha) */
export interface MyReview { rating: number; text: string; anon: boolean; reply: ReviewReply | null }

/** Admin ko'radigan sharh */
export interface AdminReview extends Review {
  productId: string;
  orderId: string;
  userId: number;
  hidden: boolean;
  anon: boolean;
  /** mijozning to'liq ismi va telefoni (buyurtmadan) */
  customer: { name: string; phone: string };
  updatedAt: string;
}

/** Bo'lim belgisi (chiziqli ikonka, `src/components/CatIcons.tsx`) */
export const CAT_ICONS = [
  'phone', 'laptop', 'tablet', 'tv', 'headphones', 'camera', 'game', 'appliance', 'washer', 'kitchen', 'shirt', 'shoe',
  'cap', 'bag', 'watch', 'glasses', 'gem', 'perfume', 'beauty', 'health', 'pill', 'home', 'sofa', 'lamp', 'bed',
  'tools', 'drill', 'car', 'baby', 'toy', 'palette', 'book', 'pencil', 'sport', 'bike', 'tent', 'fish', 'food',
  'coffee', 'candy', 'clean', 'pet', 'gift', 'garden', 'flower', 'basket', 'tag',
] as const;
export type CatIcon = (typeof CAT_ICONS)[number];

/**
 * Kategoriya (bo'lim). Bo'limlar daraxt bo'ladi: `parent` — ota bo'lim (null yoki yo'q — eng yuqori bo'lim).
 * Mahsulot istalgan bo'limga qo'yiladi; bo'limni ochganda uning ichidagi barcha bo'limlarning mahsulotlari ham chiqadi.
 */
export interface Category {
  id: string;
  name: L10n;
  parent?: string | null;
  /** bo'lim belgisi (asosan yuqori bo'limlar uchun) */
  icon?: CatIcon | null;
  /** yuklangan rasm (bo'lsa — belgi o'rniga) */
  image?: string | null;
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
  | { type: 'sale'; value: string }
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
  /** ko'rsatish muddati (ixtiyoriy): shu vaqtdan / shu vaqtgacha */
  start?: string | null;
  end?: string | null;
  sort: number;
}

/** Aksiya: muddatli chegirma (shared/sale.ts) */
export interface Sale {
  id: string;
  title: L10n;
  subtitle?: L10n;
  /** chegirma foizi; 0 — narx o'zgarmaydi (faqat mahsulotlar to'plami) */
  discount: number;
  /** tanlangan mahsulotlar */
  products: string[];
  /** butun bo'limlar (ichki bo'limlari bilan) */
  categories: string[];
  /** boshlanishi (bo'sh — darhol) va tugashi (bo'sh — muddatsiz), ISO */
  start: string | null;
  end: string | null;
  theme: 'dark' | 'light' | 'gold';
  image?: string | null;
  /** bosh sahifada kartasi va mahsulotlari */
  home: boolean;
  active: boolean;
  sort: number;
  createdAt: string;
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

export interface PrivateSettings {
  paymentToken: string;
  onlineEnabled: boolean;
  onlineLabel: string;
}

export interface CatalogPayload {
  v: number;
  products: Product[];
  categories: Category[];
  banners: Banner[];
  /** faol (davom etayotgan yoki boshlanadigan) aksiyalar; narxlar ilovada applySales bilan hisoblanadi */
  sales?: Sale[];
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
  /**
   * Saytdan (oddiy brauzerdan, Telegram'siz) berilgan buyurtma: mijoz brauzeridagi maxfiy kalitning xeshi.
   * Bunday buyurtmada userId = 0, mijoz botdagi havola orqali Telegram'ini ulagach — uning Telegram ID si.
   */
  web?: string;
  /** Saytdagi mijoz uchun: chekni Telegram'da olish havolasi (`https://t.me/<bot>?start=<tgStart>`), faqat egasiga */
  tgStart?: string;
  /** mijozga: shu buyurtmadagi mahsulotlarga qoldirgan sharhlari (mahsulot ID si bo'yicha) */
  reviews?: Record<string, MyReview>;
  /** mijozga: baho qo'yish mumkinmi (yetkazilgan va muammo yo'q) */
  canReview?: boolean;
}

export interface CartLine { id: string; size: string; color: string; qty: number }
