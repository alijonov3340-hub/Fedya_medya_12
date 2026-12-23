/**
 * Boshlang'ich ma'lumotlar: baza bo'sh bo'lsa, shular yoziladi.
 * Keyin barcha o'zgarishlar admin paneldan qilinadi (bu fayl faqat birinchi ishga tushishda ishlatiladi).
 */
import { COLOR_PRESETS } from './shop.js';
import type { Art, Banner, Category, CatIcon, Color, PrivateSettings, Product, ProductImage, Promo, PublicSettings, SizeChartId } from './types.js';

const C = Object.fromEntries(COLOR_PRESETS.map((c) => [c.id, c])) as Record<string, Color>;
const CLOTH = ['S', 'M', 'L', 'XL', 'XXL'];
const WAIST = ['29', '30', '31', '32', '33', '34', '36'];
const SHOE = ['39', '40', '41', '42', '43', '44', '45'];

/* ---------------- bo'limlar daraxti (Uzum Market bo'limlari tartibida) ---------------- */

type L = [uz: string, ru: string, en: string];
interface Node { id: string; n: L; icon?: CatIcon; emoji?: string; art?: Art; kids?: Node[] }
const n = (id: string, names: L, kids?: Node[], extra?: Partial<Node>): Node => ({ id, n: names, kids, ...extra });

/**
 * Do'kon ochilganda tayyor turadigan bo'limlar. Mahsuloti yo'q bo'lim mijozga ko'rinmaydi —
 * egasi mahsulot qo'shishi bilan o'zi paydo bo'ladi. Admin panelda nomini o'zgartirish, yashirish, o'chirish mumkin.
 * Eski 7 ta kategoriya (tshirts, shirts, knit, outer, pants, shoes, acc) shu daraxtga joylashgan (schema 8).
 */
const TREE: Node[] = [
  n('electronics', ['Elektronika', 'Электроника', 'Electronics'], [
    n('phones', ['Smartfonlar va telefonlar', 'Смартфоны и телефоны', 'Smartphones & phones']),
    n('phone-acc', ['Telefon aksessuarlari', 'Аксессуары для телефонов', 'Phone accessories']),
    n('computers', ['Noutbuk va kompyuterlar', 'Ноутбуки и компьютеры', 'Laptops & computers']),
    n('tablets', ['Planshetlar', 'Планшеты', 'Tablets']),
    n('audio', ['Quloqchin va kolonkalar', 'Наушники и колонки', 'Headphones & speakers']),
    n('smartwatch', ['Smart soat va bilaguzuklar', 'Смарт-часы и браслеты', 'Smartwatches & bands']),
    n('tv', ['Televizorlar', 'Телевизоры', 'TVs']),
    n('photo-video', ['Foto va video', 'Фото и видео', 'Photo & video']),
    n('gaming', ["O'yin konsollari", 'Игровые консоли', 'Gaming']),
  ], { icon: 'phone' }),
  n('appliances', ['Maishiy texnika', 'Бытовая техника', 'Appliances'], [
    n('kitchen-appliances', ['Oshxona texnikasi', 'Техника для кухни', 'Kitchen appliances']),
    n('home-appliances', ['Uy uchun texnika', 'Техника для дома', 'Home appliances']),
    n('climate', ['Iqlim texnikasi', 'Климатическая техника', 'Climate control']),
    n('large-appliances', ['Yirik maishiy texnika', 'Крупная бытовая техника', 'Large appliances']),
    n('care-appliances', ["Go'zallik va salomatlik texnikasi", 'Техника для красоты и здоровья', 'Beauty & health devices']),
  ], { icon: 'appliance' }),
  n('clothing', ['Kiyim', 'Одежда', 'Clothing'], [
    n('men', ['Erkaklar kiyimi', 'Мужская одежда', "Men's clothing"], [
      n('tshirts', ['Futbolkalar', 'Футболки', 'T-shirts'], undefined, { emoji: '👕', art: 'tshirt' }),
      n('shirts', ["Ko'ylaklar", 'Рубашки', 'Shirts'], undefined, { emoji: '👔', art: 'shirt' }),
      n('knit', ['Hudi va sviter', 'Худи и свитеры', 'Hoodies & knit'], undefined, { emoji: '🧶', art: 'hoodie' }),
      n('outer', ['Ustki kiyim', 'Верхняя одежда', 'Outerwear'], undefined, { emoji: '🧥', art: 'puffer' }),
      n('pants', ['Shimlar', 'Брюки', 'Trousers'], undefined, { emoji: '👖', art: 'jeans' }),
      n('men-suits', ['Kostyumlar', 'Костюмы', 'Suits']),
      n('men-sport', ['Sport kiyimi', 'Спортивная одежда', 'Sportswear']),
      n('men-underwear', ['Ichki kiyim', 'Нижнее бельё', 'Underwear']),
    ]),
    n('women', ['Ayollar kiyimi', 'Женская одежда', "Women's clothing"], [
      n('dresses', ["Ko'ylaklar", 'Платья', 'Dresses']),
      n('women-tops', ['Bluzka va futbolkalar', 'Блузки и футболки', 'Tops & blouses']),
      n('women-bottoms', ['Shim va yubkalar', 'Брюки и юбки', 'Trousers & skirts']),
      n('women-outer', ['Ustki kiyim', 'Верхняя одежда', 'Outerwear']),
      n('women-knit', ['Sviter va kardiganlar', 'Свитеры и кардиганы', 'Knitwear']),
      n('women-home', ['Uy kiyimi', 'Домашняя одежда', 'Loungewear']),
      n('scarves', ["Ro'mol va hijoblar", 'Платки и хиджабы', 'Scarves & hijabs']),
    ]),
    n('kids-clothing', ['Bolalar kiyimi', 'Детская одежда', "Kids' clothing"], [
      n('boys', ["O'g'il bolalar uchun", 'Для мальчиков', 'Boys']),
      n('girls', ['Qiz bolalar uchun', 'Для девочек', 'Girls']),
      n('babies', ['Chaqaloqlar uchun', 'Для малышей', 'Babies']),
      n('school-uniform', ['Maktab formasi', 'Школьная форма', 'School uniform']),
    ]),
  ], { icon: 'shirt' }),
  n('footwear', ['Poyabzallar', 'Обувь', 'Footwear'], [
    n('shoes', ['Erkaklar poyabzali', 'Мужская обувь', "Men's shoes"], undefined, { emoji: '👟', art: 'sneakers' }),
    n('women-shoes', ['Ayollar poyabzali', 'Женская обувь', "Women's shoes"]),
    n('kids-shoes', ['Bolalar poyabzali', 'Детская обувь', "Kids' shoes"]),
  ], { icon: 'shoe' }),
  n('accessories', ['Aksessuarlar', 'Аксессуары', 'Accessories'], [
    n('acc', ['Erkaklar aksessuarlari', 'Мужские аксессуары', "Men's accessories"], undefined, { emoji: '🧢', art: 'cap' }),
    n('women-acc', ['Ayollar aksessuarlari', 'Женские аксессуары', "Women's accessories"]),
    n('bags', ['Sumka va ryukzaklar', 'Сумки и рюкзаки', 'Bags & backpacks']),
    n('wallets', ['Hamyonlar', 'Кошельки', 'Wallets']),
    n('watches', ['Soatlar', 'Часы', 'Watches']),
    n('eyewear', ["Ko'zoynaklar", 'Очки', 'Eyewear']),
    n('jewelry', ['Zargarlik va bijuteriya', 'Украшения и бижутерия', 'Jewelry']),
  ], { icon: 'bag' }),
  n('beauty', ["Go'zallik va parvarish", 'Красота и уход', 'Beauty & care'], [
    n('perfume', ['Parfyumeriya', 'Парфюмерия', 'Fragrance']),
    n('makeup', ['Kosmetika', 'Декоративная косметика', 'Makeup']),
    n('skin-care', ['Teri parvarishi', 'Уход за кожей', 'Skin care']),
    n('hair-care', ['Soch parvarishi', 'Уход за волосами', 'Hair care']),
    n('shaving', ['Soqol olish', 'Бритьё', 'Shaving']),
    n('hygiene', ['Gigiyena', 'Гигиена', 'Hygiene']),
  ], { icon: 'perfume' }),
  n('health', ['Salomatlik', 'Здоровье', 'Health'], [
    n('vitamins', ['Vitaminlar va BAD', 'Витамины и БАДы', 'Vitamins & supplements']),
    n('medical-devices', ['Tibbiy jihozlar', 'Медицинские приборы', 'Medical devices']),
    n('orthopedics', ['Ortopediya', 'Ортопедия', 'Orthopedics']),
  ], { icon: 'health' }),
  n('home', ["Uy-ro'zg'or buyumlari", 'Товары для дома', 'Home'], [
    n('dishes', ['Idish-tovoq', 'Посуда', 'Cookware & tableware']),
    n('textile', ["Uy to'qimachiligi", 'Домашний текстиль', 'Home textiles']),
    n('decor', ['Uy bezaklari', 'Декор', 'Decor']),
    n('storage', ['Saqlash va tartib', 'Хранение', 'Storage']),
    n('bathroom', ['Hammom uchun', 'Для ванной', 'Bathroom']),
    n('lighting', ['Yoritish', 'Освещение', 'Lighting']),
  ], { icon: 'home' }),
  n('construction', ["Qurilish va ta'mirlash", 'Строительство и ремонт', 'DIY & repair'], [
    n('tools', ['Asboblar', 'Инструменты', 'Tools']),
    n('plumbing', ['Santexnika', 'Сантехника', 'Plumbing']),
    n('electrical', ['Elektr jihozlari', 'Электротовары', 'Electrical']),
    n('paint', ["Bo'yoq va materiallar", 'Краски и материалы', 'Paint & materials']),
  ], { icon: 'tools' }),
  n('auto', ['Avtotovarlar', 'Автотовары', 'Auto'], [
    n('auto-acc', ['Avto aksessuarlar', 'Автоаксессуары', 'Car accessories']),
    n('auto-electronics', ['Avtoelektronika', 'Автоэлектроника', 'Car electronics']),
    n('auto-care', ['Avtokimyo va moylar', 'Автохимия и масла', 'Car care & oils']),
    n('auto-parts', ['Ehtiyot qismlar', 'Запчасти', 'Spare parts']),
  ], { icon: 'car' }),
  n('kids', ['Bolalar tovarlari', 'Детские товары', 'Kids'], [
    n('toys', ["O'yinchoqlar", 'Игрушки', 'Toys']),
    n('baby-care', ['Chaqaloq parvarishi', 'Уход за малышом', 'Baby care']),
    n('strollers', ['Aravacha va avtokreslolar', 'Коляски и автокресла', 'Strollers & car seats']),
    n('school', ['Maktab uchun', 'Товары для школы', 'School supplies']),
  ], { icon: 'baby' }),
  n('hobby', ['Xobbi va ijod', 'Хобби и творчество', 'Hobbies & crafts'], [
    n('stationery', ['Kanselyariya', 'Канцтовары', 'Stationery']),
    n('books', ['Kitoblar', 'Книги', 'Books']),
    n('crafts', ['Ijod uchun', 'Для творчества', 'Arts & crafts']),
    n('music', ['Musiqa asboblari', 'Музыкальные инструменты', 'Musical instruments']),
  ], { icon: 'palette' }),
  n('sport', ['Sport va hordiq', 'Спорт и отдых', 'Sports & leisure'], [
    n('fitness', ['Fitnes va trenajyorlar', 'Фитнес и тренажёры', 'Fitness']),
    n('team-sports', ['Jamoaviy sport', 'Командные виды спорта', 'Team sports']),
    n('bikes', ['Velosiped va samokatlar', 'Велосипеды и самокаты', 'Bikes & scooters']),
    n('camping', ['Turizm va kemping', 'Туризм и кемпинг', 'Camping']),
    n('fishing', ['Baliq ovi', 'Рыбалка', 'Fishing']),
  ], { icon: 'sport' }),
  n('food', ['Oziq-ovqat', 'Продукты питания', 'Groceries'], [
    n('sweets', ['Shirinliklar', 'Сладости', 'Sweets']),
    n('tea-coffee', ['Choy va qahva', 'Чай и кофе', 'Tea & coffee']),
    n('dried-fruits', ["Quruq meva va yong'oqlar", 'Сухофрукты и орехи', 'Dried fruit & nuts']),
    n('grocery', ['Bakaleya', 'Бакалея', 'Pantry']),
    n('drinks', ['Ichimliklar', 'Напитки', 'Drinks']),
  ], { icon: 'food' }),
  n('household', ['Maishiy kimyo', 'Бытовая химия', 'Household'], [
    n('laundry', ['Kir yuvish vositalari', 'Средства для стирки', 'Laundry']),
    n('cleaning', ['Tozalash vositalari', 'Чистящие средства', 'Cleaning']),
    n('paper-goods', ["Qog'oz mahsulotlari", 'Бумажная продукция', 'Paper goods']),
  ], { icon: 'clean' }),
  n('furniture', ['Mebel', 'Мебель', 'Furniture'], [
    n('living-room', ['Mehmonxona mebeli', 'Мебель для гостиной', 'Living room']),
    n('bedroom', ['Yotoqxona mebeli', 'Мебель для спальни', 'Bedroom']),
    n('kitchen-furniture', ['Oshxona mebeli', 'Кухонная мебель', 'Kitchen']),
    n('office-furniture', ['Ofis mebeli', 'Офисная мебель', 'Office']),
  ], { icon: 'sofa' }),
  n('pets', ['Uy hayvonlari uchun', 'Зоотовары', 'Pet supplies'], [
    n('pet-food', ['Ozuqa', 'Корм', 'Pet food']),
    n('pet-acc', ['Aksessuarlar', 'Аксессуары', 'Accessories']),
  ], { icon: 'pet' }),
];

function flatten(nodes: Node[], parent: string | null, out: Category[]) {
  nodes.forEach((x, i) => {
    out.push({
      id: x.id,
      name: { uz: x.n[0], ru: x.n[1], en: x.n[2] },
      parent,
      ...(x.icon ? { icon: x.icon } : {}),
      ...(x.emoji ? { emoji: x.emoji } : {}),
      ...(x.art ? { art: x.art } : {}),
      sort: (i + 1) * 10,
      active: true,
    });
    if (x.kids) flatten(x.kids, x.id, out);
  });
  return out;
}

export const SEED_CATEGORIES: Category[] = flatten(TREE, null, []);

/**
 * Schema 8 gacha bo'lgan 7 ta kategoriya (hammasi eng yuqori bo'lim edi) va ularning o'shandagi o'zbekcha nomlari.
 * Migratsiya ularni daraxtga joylaydi; nomi o'zgartirilmagan bo'lsa — yangi nom qo'yadi (masalan "Oyoq kiyim" → "Erkaklar poyabzali").
 * O'zgartirmang: migratsiya shu bilan solishtiradi.
 */
export const LEGACY_CATEGORIES: Record<string, string> = {
  tshirts: 'Futbolkalar', shirts: "Ko'ylaklar", knit: 'Hudi va sviter', outer: 'Ustki kiyim', pants: 'Shimlar', shoes: 'Oyoq kiyim', acc: 'Aksessuarlar',
};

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
 * Ishlayotgan do'konga bir marta qo'shiladi (api/_lib/db.ts, schema 5, 6 va 7), faqat egasi rasmini o'zgartirmagan namunalarga.
 * Manbalar ro'yxati — CLAUDE.md. Fayl nomidagi -v1/-v2: foto almashtirilsa, nom ham o'zgarsin (brauzer keshi uchun).
 */
const ph = (name: string, tone: string, color?: string, v = 1): ProductImage => ({
  url: `/products/${name}-v${v}.jpg`,
  thumb: `/products/${name}-v${v}-s.jpg`,
  tone,
  ...(color ? { color } : {}),
});
/** Yangilangan (aniqroq bo'yalgan yoki haqiqiy) foto: `<nom>-v2.jpg`. */
const ph2 = (name: string, tone: string, color: string): ProductImage => ph(name, tone, color, 2);

/**
 * Birinchi navbat (schema 5) fotolari — har mahsulotda 1–2 ta asl foto. O'ZGARTIRMANG: schema 6 migratsiyasi
 * bazadagi rasmlar aynan shu ro'yxatga teng bo'lsa (egasi tegmagan bo'lsa) ularni PRODUCT_PHOTOS ga almashtiradi.
 * Bu fayllar public/products/ da qoladi — eski buyurtmalar va egasi saqlab qolgan mahsulotlar ularni ishlatadi.
 */
export const PRODUCT_PHOTOS_V1: Record<string, ProductImage[]> = {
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

/**
 * Ikkinchi navbat (schema 6) fotolari — har rang uchun foto, birinchi usulda bo'yalgan. O'ZGARTIRMANG: schema 7
 * migratsiyasi bazadagi rasmlar shu ro'yxatga teng bo'lsa ularni PRODUCT_PHOTOS ga almashtiradi. Fayllar qoladi.
 */
export const PRODUCT_PHOTOS_V2: Record<string, ProductImage[]> = {
  'tee-oversize': [
    ph('tee-oversize-beige', '#e2ddd4', 'beige'),
    ph('tee-oversize-black', '#565656', 'black'),
    ph('tee-oversize-white', '#e2e1df', 'white'),
  ],
  'tee-premium': [
    ph('tee-premium-grey', '#cdc1b8', 'grey'),
    ph('tee-premium-navy', '#aba4a2', 'navy'),
    ph('tee-premium-olive', '#bbb2a1', 'olive'),
  ],
  'polo-classic': [
    ph('polo-classic-navy', '#282f38', 'navy'),
    ph('polo-classic-white', '#d2cdc8', 'white'),
    ph('polo-classic-olive', '#717353', 'olive'),
  ],
  'shirt-oxford': [ph('shirt-oxford-white', '#acbcc3', 'white'), ph('shirt-oxford-sky', '#9db0c2', 'sky')],
  'shirt-linen': [
    ph('shirt-linen-beige', '#cdc5c0', 'beige'),
    ph('shirt-linen-beige-2', '#d2c8c3', 'beige'),
    ph('shirt-linen-white', '#ccc5c1', 'white'),
    ph('shirt-linen-white-2', '#cec7c3', 'white'),
  ],
  'hoodie-urban': [
    ph('hoodie-urban-black', '#393539', 'black'),
    ph('hoodie-urban-grey', '#94959a', 'grey'),
    ph('hoodie-urban-olive', '#6e7156', 'olive'),
  ],
  'sweater-knit': [
    ph('sweater-knit-brown', '#d2b9ac', 'brown'),
    ph('sweater-knit-grey', '#cec6bf', 'grey'),
    ph('sweater-knit-burgundy', '#c7afaa', 'burgundy'),
  ],
  'jacket-bomber': [ph('jacket-bomber-black', '#2f2c2d', 'black'), ph('jacket-bomber-olive', '#464736', 'olive')],
  'puffer-winter': [
    ph('puffer-winter-black', '#9e9e9e', 'black'),
    ph('puffer-winter-black-2', '#777877', 'black'),
    ph('puffer-winter-navy', '#a3a6af', 'navy'),
    ph('puffer-winter-navy-2', '#707787', 'navy'),
  ],
  'coat-wool': [
    ph('coat-wool-beige', '#73604c', 'beige'),
    ph('coat-wool-grey', '#6f7072', 'grey'),
    ph('coat-wool-black', '#303030', 'black'),
  ],
  'jeans-slim': [ph('jeans-slim-denim', '#9ea9b9', 'denim'), ph('jeans-slim-black', '#95959b', 'black')],
  'pants-chino': [
    ph('pants-chino-beige', '#ccb99c', 'beige'),
    ph('pants-chino-navy', '#2c364e', 'navy'),
    ph('pants-chino-olive', '#63694b', 'olive'),
  ],
  'joggers': [ph('joggers-black', '#2c2c2e', 'black'), ph('joggers-grey', '#8d9094', 'grey')],
  'shorts': [
    ph('shorts-beige', '#d6c4a8', 'beige'),
    ph('shorts-navy', '#40485e', 'navy'),
    ph('shorts-black', '#424244', 'black'),
  ],
  'sneakers-street': [
    ph('sneakers-street-white', '#cac3bc', 'white'),
    ph('sneakers-street-black', '#aaa6a2', 'black'),
  ],
  'shoes-classic': [ph('shoes-classic-black', '#b7b7b7', 'black'), ph('shoes-classic-brown', '#64452f', 'brown')],
  'cap': [ph('cap-beige', '#9d9297', 'beige'), ph('cap-black', '#80787b', 'black'), ph('cap-navy', '#7f7980', 'navy')],
  'belt': [ph('belt-black', '#535254', 'black'), ph('belt-brown', '#8f796b', 'brown')],
};

/**
 * Hozirgi fotolar: mahsulotning HAR rangi uchun alohida foto. Boshqa ranglar asl fotodan kompyuterda qayta bo'yalgan
 * (faqat kiyim; chegarasi aniq, soya va tekstura saqlangan, fon o'zgarmagan) — `-v2` fayllar.
 * Shortik (bej) va jogger (kulrang) — asl fotodan kesib olingan haqiqiy kiyim, ularning boshqa ranglari shundan bo'yalgan.
 * Krossovkaning qora rangida faqat ustki qismi qora, tagligi krem rangda qolgan. Chino fotolari o'zgarmagan (v1).
 */
export const PRODUCT_PHOTOS: Record<string, ProductImage[]> = {
  'tee-oversize': [
    ph('tee-oversize-beige', '#e2ddd4', 'beige'),
    ph('tee-oversize-black', '#565656', 'black'),
    ph2('tee-oversize-white', '#e4e3e1', 'white'),
  ],
  'tee-premium': [
    ph('tee-premium-grey', '#cdc1b8', 'grey'),
    ph2('tee-premium-navy', '#aca4a2', 'navy'),
    ph2('tee-premium-olive', '#bbb2a1', 'olive'),
  ],
  'polo-classic': [
    ph('polo-classic-navy', '#282f38', 'navy'),
    ph2('polo-classic-white', '#d3cec9', 'white'),
    ph2('polo-classic-olive', '#6e7152', 'olive'),
  ],
  'shirt-oxford': [ph('shirt-oxford-white', '#acbcc3', 'white'), ph2('shirt-oxford-sky', '#9db0c1', 'sky')],
  'shirt-linen': [
    ph('shirt-linen-beige', '#cdc5c0', 'beige'),
    ph('shirt-linen-beige-2', '#d2c8c3', 'beige'),
    ph2('shirt-linen-white', '#ccc5c0', 'white'),
    ph2('shirt-linen-white-2', '#cec7c3', 'white'),
  ],
  'hoodie-urban': [
    ph('hoodie-urban-black', '#393539', 'black'),
    ph2('hoodie-urban-grey', '#969596', 'grey'),
    ph2('hoodie-urban-olive', '#6d7155', 'olive'),
  ],
  'sweater-knit': [
    ph('sweater-knit-brown', '#d2b9ac', 'brown'),
    ph2('sweater-knit-grey', '#cfc6be', 'grey'),
    ph2('sweater-knit-burgundy', '#c7afaa', 'burgundy'),
  ],
  'jacket-bomber': [ph('jacket-bomber-black', '#2f2c2d', 'black'), ph2('jacket-bomber-olive', '#464736', 'olive')],
  'puffer-winter': [
    ph('puffer-winter-black', '#9e9e9e', 'black'),
    ph('puffer-winter-black-2', '#777877', 'black'),
    ph2('puffer-winter-navy', '#a3a7af', 'navy'),
  ],
  'coat-wool': [
    ph('coat-wool-beige', '#73604c', 'beige'),
    ph2('coat-wool-grey', '#70706f', 'grey'),
    ph2('coat-wool-black', '#32312f', 'black'),
  ],
  'jeans-slim': [ph('jeans-slim-denim', '#9ea9b9', 'denim'), ph2('jeans-slim-black', '#9a9a9f', 'black')],
  'pants-chino': [
    ph('pants-chino-beige', '#ccb99c', 'beige'),
    ph('pants-chino-navy', '#2c364e', 'navy'),
    ph('pants-chino-olive', '#63694b', 'olive'),
  ],
  'joggers': [ph2('joggers-black', '#302e2c', 'black'), ph2('joggers-grey', '#999088', 'grey')],
  'shorts': [
    ph2('shorts-beige', '#bba689', 'beige'),
    ph2('shorts-navy', '#474e61', 'navy'),
    ph2('shorts-black', '#4c4b49', 'black'),
  ],
  'sneakers-street': [
    ph('sneakers-street-white', '#cac3bc', 'white'),
    ph2('sneakers-street-black', '#b4aea9', 'black'),
  ],
  'shoes-classic': [ph('shoes-classic-black', '#b7b7b7', 'black'), ph('shoes-classic-brown', '#64452f', 'brown')],
  'cap': [ph('cap-beige', '#9d9297', 'beige'), ph2('cap-black', '#80787a', 'black'), ph2('cap-navy', '#7f7980', 'navy')],
  'belt': [ph('belt-black', '#535254', 'black'), ph2('belt-brown', '#90796a', 'brown')],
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

/** Do'kon shiori va tavsifi: ommaviy bozor — hamma turdagi mahsulot */
export const SHOP_TEXT = {
  tagline: { uz: 'Hamma narsa bor onlayn bozor', ru: 'Онлайн-рынок, где есть всё', en: 'The online market for everything' },
  about: {
    uz: "Elektronika, maishiy texnika, kiyim-kechak, poyabzal, uy-ro'zg'or buyumlari va boshqa ko'plab mahsulotlar — hammasi bir joyda. Har bir buyurtma operator tomonidan tasdiqlanadi.",
    ru: 'Электроника, бытовая техника, одежда, обувь, товары для дома и многое другое — всё в одном месте. Каждый заказ подтверждается оператором.',
    en: 'Electronics, appliances, clothing, shoes, home goods and much more — all in one place. Every order is confirmed by an operator.',
  },
};

/** Oldingi shior va tavsif ("erkaklar kiyimi do'koni") — schema 10 migratsiyasi solishtiradi: o'zgartirmang */
export const LEGACY_SHOP_TEXT = {
  tagline: { uz: "Erkaklar kiyimlari do'koni", ru: 'Магазин мужской одежды', en: 'Menswear store' },
  about: {
    uz: "Erkaklar uchun sifatli va zamonaviy kiyimlar. Har bir buyurtma operator tomonidan tasdiqlanadi.",
    ru: 'Качественная и современная мужская одежда. Каждый заказ подтверждается оператором.',
    en: 'Quality, modern menswear. Every order is confirmed by an operator.',
  },
};

export const DEFAULT_SETTINGS: Omit<PublicSettings, 'bot' | 'payments'> & { payments: { cash: boolean } } = {
  shopName: 'Alif Market',
  tagline: SHOP_TEXT.tagline,
  phone: '+998 93 152 54 65',
  about: SHOP_TEXT.about,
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
