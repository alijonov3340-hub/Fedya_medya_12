/**
 * Boshlang'ich ma'lumotlar: baza bo'sh bo'lsa, shular yoziladi.
 * Keyin barcha o'zgarishlar admin paneldan qilinadi (bu fayl faqat birinchi ishga tushishda ishlatiladi).
 */
import { COLOR_PRESETS } from './shop.js';
import type { Banner, Category, Color, PrivateSettings, Product, ProductImage, Promo, PublicSettings, SizeChartId } from './types.js';

const C = Object.fromEntries(COLOR_PRESETS.map((c) => [c.id, c])) as Record<string, Color>;
const CLOTH = ['S', 'M', 'L', 'XL', 'XXL'];
const WAIST = ['29', '30', '31', '32', '33', '34', '36'];
const SHOE = ['39', '40', '41', '42', '43', '44', '45'];

const RAW_CATEGORIES: Omit<Category, 'sort' | 'active'>[] = [
  { id: 'tshirts', emoji: '👕', art: 'tshirt', name: { uz: 'Futbolkalar', ru: 'Футболки', en: 'T-shirts' } },
  { id: 'shirts', emoji: '👔', art: 'shirt', name: { uz: "Ko'ylaklar", ru: 'Рубашки', en: 'Shirts' } },
  { id: 'knit', emoji: '🧶', art: 'hoodie', name: { uz: 'Hudi va sviter', ru: 'Худи и свитеры', en: 'Hoodies & knit' } },
  { id: 'outer', emoji: '🧥', art: 'puffer', name: { uz: 'Ustki kiyim', ru: 'Верхняя одежда', en: 'Outerwear' } },
  { id: 'pants', emoji: '👖', art: 'jeans', name: { uz: 'Shimlar', ru: 'Брюки', en: 'Trousers' } },
  { id: 'shoes', emoji: '👟', art: 'sneakers', name: { uz: 'Oyoq kiyim', ru: 'Обувь', en: 'Shoes' } },
  { id: 'acc', emoji: '🧢', art: 'cap', name: { uz: 'Aksessuarlar', ru: 'Аксессуары', en: 'Accessories' } },
];
export const SEED_CATEGORIES: Category[] = RAW_CATEGORIES.map((c, i) => ({ ...c, sort: (i + 1) * 10, active: true }));

type P = Omit<Product, 'images' | 'inStock' | 'active' | 'sort' | 'createdAt' | 'sizeChart'> & { sizeChart?: SizeChartId; daysAgo: number };

const RAW: P[] = [
  {
    id: 'tee-oversize', category: 'tshirts', art: 'tshirt', badge: 'hit', popularity: 98, daysAgo: 40,
    name: { uz: 'Oversize futbolka', ru: 'Футболка оверсайз', en: 'Oversize T-shirt' },
    description: {
      uz: "100% paxta, zich 220 g/m² mato. Erkin bichim, yelka tushgan. Yuvilganda shaklini yo'qotmaydi.",
      ru: '100% хлопок, плотность 220 г/м². Свободный крой, спущенное плечо. Не теряет форму после стирки.',
      en: '100% cotton, heavy 220 gsm. Relaxed fit with dropped shoulders. Keeps its shape after washing.',
    },
    price: 129000, sizes: CLOTH, colors: [C.black, C.white, C.beige],
  },
  {
    id: 'tee-premium', category: 'tshirts', art: 'tshirt', popularity: 80, daysAgo: 60,
    name: { uz: 'Premium paxta futbolka', ru: 'Футболка из премиум-хлопка', en: 'Premium cotton tee' },
    description: {
      uz: 'Yumshoq penye paxta, klassik bichim. Har kuni kiyish uchun ideal asos.',
      ru: 'Мягкий хлопок пенье, классический крой. Идеальная база на каждый день.',
      en: 'Soft combed cotton, classic fit. The perfect everyday essential.',
    },
    price: 149000, sizes: CLOTH, colors: [C.navy, C.grey, C.olive],
  },
  {
    id: 'polo-classic', category: 'tshirts', art: 'polo', popularity: 85, daysAgo: 55,
    name: { uz: 'Klassik polo', ru: 'Классическое поло', en: 'Classic polo' },
    description: {
      uz: "Pike to'qima, nafas oladigan mato. Ofis va dam olish uchun birdek mos.",
      ru: 'Ткань пике, дышащий материал. Подходит и для офиса, и для отдыха.',
      en: 'Breathable piqué knit. Works for the office and the weekend alike.',
    },
    price: 189000, sizes: CLOTH, colors: [C.navy, C.white, C.olive],
  },
  {
    id: 'shirt-oxford', category: 'shirts', art: 'shirt', badge: 'hit', popularity: 90, daysAgo: 35,
    name: { uz: "Oxford ko'ylak", ru: 'Рубашка Oxford', en: 'Oxford shirt' },
    description: {
      uz: "Oxford matosidan klassik ko'ylak. Tugmali yoqa, slim bichim.",
      ru: 'Классическая рубашка из ткани Oxford. Воротник на пуговицах, приталенный крой.',
      en: 'Classic Oxford cloth shirt with button-down collar and slim fit.',
    },
    price: 249000, sizes: CLOTH, colors: [C.white, C.sky],
  },
  {
    id: 'shirt-linen', category: 'shirts', art: 'shirt', badge: 'new', popularity: 70, daysAgo: 6,
    name: { uz: "Zig'ir ko'ylak", ru: 'Льняная рубашка', en: 'Linen shirt' },
    description: {
      uz: "Tabiiy zig'ir matosi — issiq kunlarda yengil va salqin.",
      ru: 'Натуральный лён — лёгкая и прохладная в жаркие дни.',
      en: 'Natural linen — light and cool on hot days.',
    },
    price: 279000, sizes: CLOTH, colors: [C.beige, C.white],
  },
  {
    id: 'hoodie-urban', category: 'knit', art: 'hoodie', badge: 'hit', popularity: 95, daysAgo: 25,
    name: { uz: 'Urban hudi', ru: 'Худи Urban', en: 'Urban hoodie' },
    description: {
      uz: "Ichi tukli futer, kenguru cho'ntak, ikki qavatli kapyushon.",
      ru: 'Футер с начёсом, карман-кенгуру, двойной капюшон.',
      en: 'Brushed fleece, kangaroo pocket, double-layer hood.',
    },
    price: 329000, sizes: CLOTH, colors: [C.black, C.grey, C.olive],
  },
  {
    id: 'sweater-knit', category: 'knit', art: 'sweater', badge: 'new', popularity: 66, daysAgo: 4,
    name: { uz: "To'qilgan sviter", ru: 'Вязаный свитер', en: 'Knit sweater' },
    description: {
      uz: 'Yung aralash iliq sviter. Yumshoq, tanaga yoqimli.',
      ru: 'Тёплый свитер из смесовой шерсти. Мягкий и приятный к телу.',
      en: 'Warm wool-blend sweater. Soft and comfortable.',
    },
    price: 299000, sizes: CLOTH, colors: [C.brown, C.grey, C.burgundy],
  },
  {
    id: 'jacket-bomber', category: 'outer', art: 'jacket', badge: 'hit', popularity: 88, daysAgo: 20,
    name: { uz: 'Bomber kurtka', ru: 'Куртка-бомбер', en: 'Bomber jacket' },
    description: {
      uz: "Suv o'tkazmaydigan mato, yengil uteplitel. Kuz-bahor mavsumi uchun.",
      ru: 'Водоотталкивающая ткань, лёгкий утеплитель. Для весны и осени.',
      en: 'Water-repellent shell with light insulation. For spring and autumn.',
    },
    price: 549000, sizes: CLOTH, colors: [C.black, C.olive],
  },
  {
    id: 'puffer-winter', category: 'outer', art: 'puffer', badge: 'sale', popularity: 92, daysAgo: 12,
    name: { uz: 'Qishki puxovik', ru: 'Зимний пуховик', en: 'Winter puffer' },
    description: {
      uz: "-20°C gacha issiq saqlaydi. Yengil, shamol o'tkazmaydi.",
      ru: 'Сохраняет тепло до −20°C. Лёгкий и ветрозащитный.',
      en: 'Keeps you warm down to −20°C. Lightweight and windproof.',
    },
    price: 789000, oldPrice: 899000, sizes: CLOTH, colors: [C.black, C.navy],
  },
  {
    id: 'coat-wool', category: 'outer', art: 'coat', badge: 'new', popularity: 60, daysAgo: 2,
    name: { uz: 'Yungli palto', ru: 'Шерстяное пальто', en: 'Wool coat' },
    description: {
      uz: 'Klassik uzun palto, 60% yung. Kostyum va kundalik kiyim bilan mos.',
      ru: 'Классическое длинное пальто, 60% шерсть. Подходит к костюму и повседневному образу.',
      en: 'Classic long coat, 60% wool. Pairs with suits and casual wear.',
    },
    price: 1190000, sizes: CLOTH, colors: [C.grey, C.black, C.beige],
  },
  {
    id: 'jeans-slim', category: 'pants', art: 'jeans', badge: 'hit', popularity: 94, daysAgo: 45, sizeChart: 'waist',
    name: { uz: 'Slim jinsi', ru: 'Джинсы slim', en: 'Slim jeans' },
    description: {
      uz: "Biroz cho'ziluvchan denim, qulay slim bichim.",
      ru: 'Деним с небольшой эластичностью, удобный зауженный крой.',
      en: 'Denim with a touch of stretch, comfortable slim fit.',
    },
    price: 349000, sizes: WAIST, colors: [C.denim, C.black],
  },
  {
    id: 'pants-chino', category: 'pants', art: 'pants', popularity: 78, daysAgo: 50, sizeChart: 'waist',
    name: { uz: 'Chinos shim', ru: 'Брюки чинос', en: 'Chino trousers' },
    description: {
      uz: 'Paxta twill matosi. Ofis va kundalik uslub uchun universal.',
      ru: 'Хлопковый твил. Универсальны для офиса и повседневного стиля.',
      en: 'Cotton twill. Versatile for office and everyday style.',
    },
    price: 289000, sizes: WAIST, colors: [C.beige, C.navy, C.olive],
  },
  {
    id: 'joggers', category: 'pants', art: 'joggers', popularity: 74, daysAgo: 30,
    name: { uz: 'Jogger shim', ru: 'Джоггеры', en: 'Joggers' },
    description: {
      uz: 'Rezinkali bel va manjet, sport va dam olish uchun qulay.',
      ru: 'Резинка на поясе и манжетах, удобны для спорта и отдыха.',
      en: 'Elastic waist and cuffs — comfy for sport and lounging.',
    },
    price: 239000, sizes: CLOTH, colors: [C.black, C.grey],
  },
  {
    id: 'shorts', category: 'pants', art: 'shorts', popularity: 55, daysAgo: 90,
    name: { uz: 'Yozgi shortik', ru: 'Летние шорты', en: 'Summer shorts' },
    description: {
      uz: "Yengil paxta shortik, yon cho'ntaklar bilan.",
      ru: 'Лёгкие хлопковые шорты с боковыми карманами.',
      en: 'Light cotton shorts with side pockets.',
    },
    price: 159000, sizes: CLOTH, colors: [C.beige, C.navy, C.black],
  },
  {
    id: 'sneakers-street', category: 'shoes', art: 'sneakers', badge: 'hit', popularity: 97, daysAgo: 15, sizeChart: 'shoes',
    name: { uz: 'Street krossovka', ru: 'Кроссовки Street', en: 'Street sneakers' },
    description: {
      uz: "Yumshoq taglik, tabiiy charm ust qismi. Kun bo'yi qulay.",
      ru: 'Мягкая подошва, верх из натуральной кожи. Комфорт весь день.',
      en: 'Cushioned sole with a genuine leather upper. All-day comfort.',
    },
    price: 459000, sizes: SHOE, colors: [C.white, C.black],
  },
  {
    id: 'shoes-classic', category: 'shoes', art: 'shoes', popularity: 62, daysAgo: 70, sizeChart: 'shoes',
    name: { uz: 'Klassik tufli', ru: 'Классические туфли', en: 'Classic shoes' },
    description: {
      uz: 'Tabiiy charm, rasmiy tadbirlar va ofis uchun.',
      ru: 'Натуральная кожа, для официальных мероприятий и офиса.',
      en: 'Genuine leather, for formal events and the office.',
    },
    price: 599000, sizes: SHOE, colors: [C.black, C.brown],
  },
  {
    id: 'cap', category: 'acc', art: 'cap', badge: 'new', popularity: 58, daysAgo: 8, sizeChart: 'none',
    name: { uz: 'Beysbolka', ru: 'Бейсболка', en: 'Baseball cap' },
    description: {
      uz: "Paxta kepka, o'lchamni sozlash tasmasi bilan.",
      ru: 'Хлопковая кепка с регулируемым ремешком.',
      en: 'Cotton cap with an adjustable strap.',
    },
    price: 99000, sizes: ['One size'], colors: [C.black, C.beige, C.navy],
  },
  {
    id: 'belt', category: 'acc', art: 'belt', popularity: 50, daysAgo: 80, sizeChart: 'none',
    name: { uz: 'Charm kamar', ru: 'Кожаный ремень', en: 'Leather belt' },
    description: {
      uz: "Tabiiy charm, metall to'qa. Kengligi 3,5 sm.",
      ru: 'Натуральная кожа, металлическая пряжка. Ширина 3,5 см.',
      en: 'Genuine leather with a metal buckle. 3.5 cm wide.',
    },
    price: 149000, sizes: ['95', '105', '115'], colors: [C.black, C.brown],
  },
];

/**
 * Namuna mahsulotlarning rangli fotolari (Pexels litsenziyasi: tijoratda bepul, muallifni ko'rsatish shart emas).
 * Fayllar ilova bilan birga keladi — public/products/: katta (1200×1500) va kartochka uchun kichik (560×700).
 * Rangi ko'rsatilgan foto o'sha rang tanlanganda chiqadi; birinchi fotoning rangi — boshlang'ich rang.
 * Ishlayotgan do'konga bir marta qo'shiladi (api/_lib/db.ts, schema 5), faqat egasi rasm qo'ymagan namunalarga.
 * Manbalar ro'yxati — CLAUDE.md. Fayl nomidagi -v1: foto almashtirilsa, nom ham o'zgarsin (brauzer keshi uchun).
 */
const ph = (name: string, tone: string, color?: string): ProductImage => ({
  url: `/products/${name}-v1.jpg`,
  thumb: `/products/${name}-v1-s.jpg`,
  tone,
  ...(color ? { color } : {}),
});

export const PRODUCT_PHOTOS: Record<string, ProductImage[]> = {
  'tee-oversize': [ph('tee-oversize-beige', '#e2ddd4', 'beige'), ph('tee-oversize-black', '#565656', 'black')],
  'tee-premium': [ph('tee-premium-grey', '#cdc1b8', 'grey')],
  'polo-classic': [ph('polo-classic-navy', '#282f38', 'navy')],
  'shirt-oxford': [ph('shirt-oxford-white', '#acbcc3', 'white')],
  'shirt-linen': [ph('shirt-linen-beige', '#cdc5c0', 'beige'), ph('shirt-linen-beige-2', '#d2c8c3', 'beige')],
  'hoodie-urban': [ph('hoodie-urban-black', '#393539', 'black')],
  'sweater-knit': [ph('sweater-knit-brown', '#d2b9ac', 'brown')],
  'jacket-bomber': [ph('jacket-bomber-black', '#2f2c2d', 'black')],
  'puffer-winter': [ph('puffer-winter-black', '#9e9e9e', 'black'), ph('puffer-winter-black-2', '#777877', 'black')],
  'coat-wool': [ph('coat-wool-beige', '#73604c', 'beige')],
  'jeans-slim': [ph('jeans-slim-denim', '#9ea9b9', 'denim')],
  'pants-chino': [ph('pants-chino', '#856f4f')],
  'joggers': [ph('joggers', '#6a635e')],
  'shorts': [ph('shorts', '#bdaa7c')],
  'sneakers-street': [ph('sneakers-street-white', '#cac3bc', 'white')],
  'shoes-classic': [ph('shoes-classic-black', '#b7b7b7', 'black'), ph('shoes-classic-brown', '#64452f', 'brown')],
  'cap': [ph('cap-beige', '#9d9297', 'beige')],
  'belt': [ph('belt-black', '#535254', 'black')],
};

export function seedProducts(now = Date.now()): Product[] {
  return RAW.map(({ daysAgo, sizeChart, ...p }, i) => ({
    ...p,
    oldPrice: p.oldPrice ?? null,
    badge: p.badge ?? null,
    images: (PRODUCT_PHOTOS[p.id] || []).map((img) => ({ ...img })),
    sizeChart: sizeChart ?? (p.category === 'shoes' ? 'shoes' : 'tops'),
    inStock: true,
    active: true,
    sort: (i + 1) * 10,
    createdAt: new Date(now - daysAgo * 86400e3).toISOString(),
  }));
}

/**
 * Bepul rasmli bannerlar. Rasmlar Pexels'dan (Pexels litsenziyasi: tijoratda bepul, muallifni ko'rsatish
 * shart emas), ilova bilan birga keladi — public/banners/. Manbalar ro'yxati — CLAUDE.md.
 * Ishlayotgan do'konga bir marta qo'shiladi (api/_lib/db.ts, schema 4), yangi bazaga — seed orqali.
 * Fayl nomidagi -v1: rasm almashtirilsa, nom ham o'zgarsin (brauzer keshi uchun).
 */
export const PHOTO_BANNERS: Banner[] = [
  {
    id: 'photo-new', sort: 20, active: true, theme: 'dark',
    title: { uz: 'Yangi kelganlar', ru: 'Новинки', en: 'New arrivals' },
    subtitle: { uz: "Mavsumning eng so'nggi modellari", ru: 'Самые свежие модели сезона', en: 'The latest pieces of the season' },
    cta: { uz: "Ko'rish", ru: 'Смотреть', en: 'Explore' },
    image: '/banners/new-arrivals-v1.jpg',
    arts: [{ art: 'coat', color: '#8b8f95' }, { art: 'sweater', color: '#6b2333' }],
    action: { type: 'collection', value: 'new' },
  },
  {
    id: 'photo-shirts', sort: 30, active: true, theme: 'dark',
    title: { uz: 'Klassik uslub', ru: 'Классика', en: 'Classic style' },
    subtitle: { uz: "Ko'ylaklar — ish va bayramlar uchun", ru: 'Рубашки для работы и праздников', en: 'Shirts for work and special days' },
    cta: { uz: 'Tanlash', ru: 'Выбрать', en: 'Shop now' },
    image: '/banners/shirts-v1.jpg',
    arts: [{ art: 'shirt', color: '#e9e6df' }, { art: 'pants', color: '#2b2d33' }],
    action: { type: 'category', value: 'shirts' },
  },
  {
    id: 'photo-acc', sort: 40, active: true, theme: 'dark',
    title: { uz: 'Aksessuarlar', ru: 'Аксессуары', en: 'Accessories' },
    subtitle: { uz: "Obrazni to'ldiruvchi detallar", ru: 'Детали, которые завершают образ', en: 'The details that finish the look' },
    cta: { uz: "Ko'rish", ru: 'Смотреть', en: 'Explore' },
    image: '/banners/accessories-v1.jpg',
    arts: [{ art: 'belt', color: '#5a3b26' }, { art: 'cap', color: '#1f2023' }],
    action: { type: 'category', value: 'acc' },
  },
];

export const SEED_BANNERS: Banner[] = [
  {
    id: 'winter', sort: 10, active: true, theme: 'dark',
    title: { uz: 'Qish 2026', ru: 'Зима 2026', en: 'Winter 2026' },
    subtitle: { uz: 'Issiq va zamonaviy ustki kiyimlar', ru: 'Тёплая и стильная верхняя одежда', en: 'Warm, modern outerwear' },
    cta: { uz: "Kolleksiyani ko'rish", ru: 'Смотреть коллекцию', en: 'Shop the collection' },
    arts: [{ art: 'puffer', color: '#1f2023' }, { art: 'hoodie', color: '#5d6443' }],
    action: { type: 'category', value: 'outer' },
  },
  ...PHOTO_BANNERS,
];

/** Namuna promo-kod — o'chirilgan holatda. Admin panelda yoqish mumkin. */
export const SEED_PROMOS: Promo[] = [
  {
    code: 'ALIF10', type: 'percent', value: 10, minTotal: 300000, maxUses: null, used: 0,
    expiresAt: null, active: false, note: 'Namuna: 300 000 so‘mdan yuqori xaridga 10% chegirma',
  },
];

export const DEFAULT_SETTINGS: Omit<PublicSettings, 'bot' | 'payments'> & { payments: { cash: boolean } } = {
  shopName: 'Alif Market',
  tagline: { uz: "Erkaklar kiyimlari do'koni", ru: 'Магазин мужской одежды', en: 'Menswear store' },
  phone: '+998 93 152 54 65',
  about: {
    uz: "Erkaklar uchun sifatli va zamonaviy kiyimlar. Har bir buyurtma operator tomonidan tasdiqlanadi.",
    ru: 'Качественная и современная мужская одежда. Каждый заказ подтверждается оператором.',
    en: 'Quality, modern menswear. Every order is confirmed by an operator.',
  },
  hours: { uz: '' },
  address: { uz: '' },
  instagram: '',
  telegram: '',
  delivery: {
    city: { enabled: true, fee: null, eta: { uz: '' } },
    region: { enabled: true, fee: null, eta: { uz: '' } },
    freeFrom: null,
  },
  payments: { cash: true },
};

export const DEFAULT_PRIVATE: PrivateSettings = { paymentToken: '', onlineEnabled: true, onlineLabel: 'Click / Payme' };
