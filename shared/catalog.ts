/**
 * ALIF MARKET — MAHSULOTLAR KATALOGI
 * Mahsulot qo'shish, narxini o'zgartirish yoki o'chirish shu faylda qilinadi.
 * Bu fayl ham ilova, ham server (buyurtma narxini tekshirish) tomonidan ishlatiladi.
 */

export type Lang = 'uz' | 'ru' | 'en';
export type L10n = Record<Lang, string>;

export type Art =
  | 'tshirt' | 'polo' | 'shirt' | 'hoodie' | 'sweater' | 'jacket' | 'puffer' | 'coat'
  | 'jeans' | 'pants' | 'joggers' | 'shorts' | 'sneakers' | 'shoes' | 'cap' | 'belt';

export interface Color { id: string; name: L10n; hex: string }
export interface Category { id: string; name: L10n; emoji: string }
export interface Product {
  id: string;
  category: string;
  name: L10n;
  description: L10n;
  price: number;
  oldPrice?: number;
  sizes: string[];
  colors: Color[];
  art: Art;
  badge?: 'new' | 'hit' | 'sale';
  popularity: number;
}

export const SHOP = {
  name: 'Alif Market',
  phone: '+998 93 152 54 65',
  phoneRaw: '+998931525465',
  currency: { uz: "so'm", ru: 'сум', en: 'UZS' } as L10n,
};

const C = {
  black: { id: 'black', name: { uz: 'Qora', ru: 'Чёрный', en: 'Black' }, hex: '#1f2023' },
  white: { id: 'white', name: { uz: 'Oq', ru: 'Белый', en: 'White' }, hex: '#f1f0ec' },
  beige: { id: 'beige', name: { uz: 'Bej', ru: 'Бежевый', en: 'Beige' }, hex: '#d4bf9f' },
  navy: { id: 'navy', name: { uz: "To'q ko'k", ru: 'Тёмно-синий', en: 'Navy' }, hex: '#1f2b46' },
  olive: { id: 'olive', name: { uz: 'Zaytun', ru: 'Оливковый', en: 'Olive' }, hex: '#5d6443' },
  grey: { id: 'grey', name: { uz: 'Kulrang', ru: 'Серый', en: 'Grey' }, hex: '#8b8f95' },
  brown: { id: 'brown', name: { uz: 'Jigarrang', ru: 'Коричневый', en: 'Brown' }, hex: '#6a4a34' },
  denim: { id: 'denim', name: { uz: 'Jinsi ko\'k', ru: 'Деним', en: 'Denim' }, hex: '#3e5c82' },
  sky: { id: 'sky', name: { uz: "Havorang", ru: 'Голубой', en: 'Light blue' }, hex: '#a9c0dc' },
  burgundy: { id: 'burgundy', name: { uz: 'Bordo', ru: 'Бордовый', en: 'Burgundy' }, hex: '#6b2333' },
} satisfies Record<string, Color>;

const CLOTH = ['S', 'M', 'L', 'XL', 'XXL'];
const WAIST = ['29', '30', '31', '32', '33', '34', '36'];
const SHOE = ['39', '40', '41', '42', '43', '44', '45'];

export const CATEGORIES: Category[] = [
  { id: 'tshirts', emoji: '👕', name: { uz: 'Futbolkalar', ru: 'Футболки', en: 'T-shirts' } },
  { id: 'shirts', emoji: '👔', name: { uz: "Ko'ylaklar", ru: 'Рубашки', en: 'Shirts' } },
  { id: 'knit', emoji: '🧥', name: { uz: 'Hudi va sviter', ru: 'Худи и свитеры', en: 'Hoodies & knit' } },
  { id: 'outer', emoji: '🧥', name: { uz: 'Ustki kiyim', ru: 'Верхняя одежда', en: 'Outerwear' } },
  { id: 'pants', emoji: '👖', name: { uz: 'Shimlar', ru: 'Брюки', en: 'Trousers' } },
  { id: 'shoes', emoji: '👟', name: { uz: 'Oyoq kiyim', ru: 'Обувь', en: 'Shoes' } },
  { id: 'acc', emoji: '🧢', name: { uz: 'Aksessuarlar', ru: 'Аксессуары', en: 'Accessories' } },
];

export const PRODUCTS: Product[] = [
  {
    id: 'tee-oversize', category: 'tshirts', art: 'tshirt', badge: 'hit', popularity: 98,
    name: { uz: 'Oversize futbolka', ru: 'Футболка оверсайз', en: 'Oversize T-shirt' },
    description: {
      uz: "100% paxta, zich 220 g/m² mato. Erkin bichim, yelka tushgan. Yuvilganda shaklini yo'qotmaydi.",
      ru: '100% хлопок, плотность 220 г/м². Свободный крой, спущенное плечо. Не теряет форму после стирки.',
      en: '100% cotton, heavy 220 gsm. Relaxed fit with dropped shoulders. Keeps its shape after washing.',
    },
    price: 129000, sizes: CLOTH, colors: [C.black, C.white, C.beige],
  },
  {
    id: 'tee-premium', category: 'tshirts', art: 'tshirt', popularity: 80,
    name: { uz: 'Premium paxta futbolka', ru: 'Футболка из премиум-хлопка', en: 'Premium cotton tee' },
    description: {
      uz: 'Yumshoq penye paxta, klassik bichim. Har kuni kiyish uchun ideal asos.',
      ru: 'Мягкий хлопок пенье, классический крой. Идеальная база на каждый день.',
      en: 'Soft combed cotton, classic fit. The perfect everyday essential.',
    },
    price: 149000, sizes: CLOTH, colors: [C.navy, C.grey, C.olive],
  },
  {
    id: 'polo-classic', category: 'tshirts', art: 'polo', popularity: 85,
    name: { uz: 'Klassik polo', ru: 'Классическое поло', en: 'Classic polo' },
    description: {
      uz: "Pike to'qima, nafas oladigan mato. Ofis va dam olish uchun birdek mos.",
      ru: 'Ткань пике, дышащий материал. Подходит и для офиса, и для отдыха.',
      en: 'Breathable piqué knit. Works for the office and the weekend alike.',
    },
    price: 189000, sizes: CLOTH, colors: [C.navy, C.white, C.olive],
  },
  {
    id: 'shirt-oxford', category: 'shirts', art: 'shirt', badge: 'hit', popularity: 90,
    name: { uz: "Oxford ko'ylak", ru: 'Рубашка Oxford', en: 'Oxford shirt' },
    description: {
      uz: "Oxford matosidan klassik ko'ylak. Tugmali yoqa, slim bichim.",
      ru: 'Классическая рубашка из ткани Oxford. Воротник на пуговицах, приталенный крой.',
      en: 'Classic Oxford cloth shirt with button-down collar and slim fit.',
    },
    price: 249000, sizes: CLOTH, colors: [C.white, C.sky],
  },
  {
    id: 'shirt-linen', category: 'shirts', art: 'shirt', badge: 'new', popularity: 70,
    name: { uz: "Zig'ir ko'ylak", ru: 'Льняная рубашка', en: 'Linen shirt' },
    description: {
      uz: "Tabiiy zig'ir matosi — issiq kunlarda yengil va salqin.",
      ru: 'Натуральный лён — лёгкая и прохладная в жаркие дни.',
      en: 'Natural linen — light and cool on hot days.',
    },
    price: 279000, sizes: CLOTH, colors: [C.beige, C.white],
  },
  {
    id: 'hoodie-urban', category: 'knit', art: 'hoodie', badge: 'hit', popularity: 95,
    name: { uz: 'Urban hudi', ru: 'Худи Urban', en: 'Urban hoodie' },
    description: {
      uz: "Ichi tukli futer, kenguru cho'ntak, ikki qavatli kapyushon.",
      ru: 'Футер с начёсом, карман-кенгуру, двойной капюшон.',
      en: 'Brushed fleece, kangaroo pocket, double-layer hood.',
    },
    price: 329000, sizes: CLOTH, colors: [C.black, C.grey, C.olive],
  },
  {
    id: 'sweater-knit', category: 'knit', art: 'sweater', badge: 'new', popularity: 66,
    name: { uz: "To'qilgan sviter", ru: 'Вязаный свитер', en: 'Knit sweater' },
    description: {
      uz: "Yung aralash iliq sviter. Yumshoq, tanaga yoqimli.",
      ru: 'Тёплый свитер из смесовой шерсти. Мягкий и приятный к телу.',
      en: 'Warm wool-blend sweater. Soft and comfortable.',
    },
    price: 299000, sizes: CLOTH, colors: [C.brown, C.grey, C.burgundy],
  },
  {
    id: 'jacket-bomber', category: 'outer', art: 'jacket', badge: 'hit', popularity: 88,
    name: { uz: 'Bomber kurtka', ru: 'Куртка-бомбер', en: 'Bomber jacket' },
    description: {
      uz: "Suv o'tkazmaydigan mato, yengil uteplitel. Kuz-bahor mavsumi uchun.",
      ru: 'Водоотталкивающая ткань, лёгкий утеплитель. Для весны и осени.',
      en: 'Water-repellent shell with light insulation. For spring and autumn.',
    },
    price: 549000, sizes: CLOTH, colors: [C.black, C.olive],
  },
  {
    id: 'puffer-winter', category: 'outer', art: 'puffer', badge: 'sale', popularity: 92,
    name: { uz: 'Qishki puxovik', ru: 'Зимний пуховик', en: 'Winter puffer' },
    description: {
      uz: "-20°C gacha issiq saqlaydi. Yengil, shamol o'tkazmaydi.",
      ru: 'Сохраняет тепло до −20°C. Лёгкий и ветрозащитный.',
      en: 'Keeps you warm down to −20°C. Lightweight and windproof.',
    },
    price: 789000, oldPrice: 899000, sizes: CLOTH, colors: [C.black, C.navy],
  },
  {
    id: 'coat-wool', category: 'outer', art: 'coat', popularity: 60,
    name: { uz: 'Yungli palto', ru: 'Шерстяное пальто', en: 'Wool coat' },
    description: {
      uz: "Klassik uzun palto, 60% yung. Kostyum va kundalik kiyim bilan mos.",
      ru: 'Классическое длинное пальто, 60% шерсть. Подходит к костюму и повседневному образу.',
      en: 'Classic long coat, 60% wool. Pairs with suits and casual wear.',
    },
    price: 1190000, sizes: CLOTH, colors: [C.grey, C.black, C.beige],
  },
  {
    id: 'jeans-slim', category: 'pants', art: 'jeans', badge: 'hit', popularity: 94,
    name: { uz: 'Slim jinsi', ru: 'Джинсы slim', en: 'Slim jeans' },
    description: {
      uz: "Biroz cho'ziluvchan denim, qulay slim bichim.",
      ru: 'Деним с небольшой эластичностью, удобный зауженный крой.',
      en: 'Denim with a touch of stretch, comfortable slim fit.',
    },
    price: 349000, sizes: WAIST, colors: [C.denim, C.black],
  },
  {
    id: 'pants-chino', category: 'pants', art: 'pants', popularity: 78,
    name: { uz: 'Chinos shim', ru: 'Брюки чинос', en: 'Chino trousers' },
    description: {
      uz: "Paxta twill matosi. Ofis va kundalik uslub uchun universal.",
      ru: 'Хлопковый твил. Универсальны для офиса и повседневного стиля.',
      en: 'Cotton twill. Versatile for office and everyday style.',
    },
    price: 289000, sizes: WAIST, colors: [C.beige, C.navy, C.olive],
  },
  {
    id: 'joggers', category: 'pants', art: 'joggers', popularity: 74,
    name: { uz: 'Jogger shim', ru: 'Джоггеры', en: 'Joggers' },
    description: {
      uz: "Rezinkali bel va manjet, sport va dam olish uchun qulay.",
      ru: 'Резинка на поясе и манжетах, удобны для спорта и отдыха.',
      en: 'Elastic waist and cuffs — comfy for sport and lounging.',
    },
    price: 239000, sizes: CLOTH, colors: [C.black, C.grey],
  },
  {
    id: 'shorts', category: 'pants', art: 'shorts', popularity: 55,
    name: { uz: 'Yozgi shortik', ru: 'Летние шорты', en: 'Summer shorts' },
    description: {
      uz: "Yengil paxta shortik, yon cho'ntaklar bilan.",
      ru: 'Лёгкие хлопковые шорты с боковыми карманами.',
      en: 'Light cotton shorts with side pockets.',
    },
    price: 159000, sizes: CLOTH, colors: [C.beige, C.navy, C.black],
  },
  {
    id: 'sneakers-street', category: 'shoes', art: 'sneakers', badge: 'hit', popularity: 97,
    name: { uz: 'Street krossovka', ru: 'Кроссовки Street', en: 'Street sneakers' },
    description: {
      uz: "Yumshoq taglik, tabiiy charm ust qismi. Kun bo'yi qulay.",
      ru: 'Мягкая подошва, верх из натуральной кожи. Комфорт весь день.',
      en: 'Cushioned sole with a genuine leather upper. All-day comfort.',
    },
    price: 459000, sizes: SHOE, colors: [C.white, C.black],
  },
  {
    id: 'shoes-classic', category: 'shoes', art: 'shoes', popularity: 62,
    name: { uz: 'Klassik tufli', ru: 'Классические туфли', en: 'Classic shoes' },
    description: {
      uz: "Tabiiy charm, rasmiy tadbirlar va ofis uchun.",
      ru: 'Натуральная кожа, для официальных мероприятий и офиса.',
      en: 'Genuine leather, for formal events and the office.',
    },
    price: 599000, sizes: SHOE, colors: [C.black, C.brown],
  },
  {
    id: 'cap', category: 'acc', art: 'cap', badge: 'new', popularity: 58,
    name: { uz: 'Beysbolka', ru: 'Бейсболка', en: 'Baseball cap' },
    description: {
      uz: "Paxta kepka, o'lchamni sozlash tasmasi bilan.",
      ru: 'Хлопковая кепка с регулируемым ремешком.',
      en: 'Cotton cap with an adjustable strap.',
    },
    price: 99000, sizes: ['One size'], colors: [C.black, C.beige, C.navy],
  },
  {
    id: 'belt', category: 'acc', art: 'belt', popularity: 50,
    name: { uz: 'Charm kamar', ru: 'Кожаный ремень', en: 'Leather belt' },
    description: {
      uz: "Tabiiy charm, metall to'qa. Kengligi 3,5 sm.",
      ru: 'Натуральная кожа, металлическая пряжка. Ширина 3,5 см.',
      en: 'Genuine leather with a metal buckle. 3.5 cm wide.',
    },
    price: 149000, sizes: ['95', '105', '115'], colors: [C.black, C.brown],
  },
];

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
];

export const findProduct = (id: string) => PRODUCTS.find((p) => p.id === id);
