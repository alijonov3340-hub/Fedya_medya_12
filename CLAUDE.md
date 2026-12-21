# Alif Market — Telegram Mini App

**Loyiha nomi (Vercel):** `alif-market`
**Production manzil:** https://alif-market-rho.vercel.app
**Bot:** [@Aylankiyim_bot](https://t.me/Aylankiyim_bot)
**Til:** interfeys 3 tilda (uz / ru / en), foydalanuvchi bilan muloqot o'zbek tilida.
Egasi dasturchi emas — tushuntirishlar oddiy, qadamma-qadam bo'lsin. Egasi uchun qo'llanma: `QOLLANMA.md`.

## Nima bu
Erkaklar kiyimlari onlayn do'koni (Telegram Mini App), premium dizayn, yorug'/qorong'i mavzu.
- **Mijoz qismi:** bosh sahifa (bannerlar, kategoriyalar, yangi/xit/aksiya), katalog, qidiruv, filtr va saralash,
  mahsulot sahifasi (rasmlar, rang/o'lcham, o'lchamlar jadvali, ulashish), sevimlilar, savat, promo-kod,
  buyurtma formasi (Buxoro viloyati, Peshku tumani — kuryer; boshqa viloyatlar va Toshkent shahri — pochta), to'lov: naqd yoki onlayn (Telegram Payments → Click/Payme),
  "Mening buyurtmalarim" va buyurtma holati, yetkazib beruvchi ma'lumoti (qo'ng'iroq tugmasi bilan),
  "Buyurtmani oldim / Olmadim" tasdig'i (ilovada va bot tugmalarida).
- **Sayt (Telegram'siz):** o'sha ilova oddiy brauzerda ham ishlaydi — buyurtma faqat naqd. Mijoz brauzer kaliti bilan tanilgan
  (`X-Web-Key`, localStorage `am:wk`; bazada faqat xeshi `order.web`, `userId = 0`). Chek adminlarga botda ("🌐 sayt").
  Mijoz "Chekni Telegram'da olish" → `/start w_<id>_<kod>` (kod = HMAC(bot tokeni, buyurtma ID)) — buyurtma uning Telegram'iga
  ulanadi, chek va holat xabarlari botda keladi. Cheklov: brauzerdan 5, IP dan 10, jami 60 buyurtma/soat (`api/app.ts` → `WEB_LIMIT`).
  SEO: `index.html` (title, description, Open Graph, `public/og.jpg`), mahsulot sahifasi sarlavhasi, `/sitemap.xml` va `/robots.txt`
  (`vercel.json` rewrites → `api/app?r=sitemap|robots`).
- **Admin panel (ilova ichida):** statistika va 7 kunlik grafik, buyurtmalar (holat o'zgartirish → mijozga bot xabari,
  to'langanini belgilash, ichki izoh, yetkazib beruvchi — ism/telefon/izoh, "Muammoli" filtri va "Hal qilindi"),
  mahsulotlar (rasm yuklash, narx/chegirma, o'lcham, rang), kategoriyalar, bannerlar, promo-kodlar,
  do'kon sozlamalari va yetkazish narxlari, to'lov tokeni, adminlar (taklif havolasi), bot holati.
  Kirish: Profil → "Boshqaruv paneli", yoki botga `/admin`, yoki `?admin=1`. Faqat adminlarga ko'rinadi.
- **Bot:** `/start` (salomlashish + "Do'konni ochish"), `/orders`, `/help`, `/admin`, `/id` (chat ID).
  Yangi buyurtma adminlarga Telegram xabar bo'lib keladi, holat o'zgarsa mijozga xabar boradi.
  Mijoz tugmalari: `r:<id>:y` (oldim) / `r:<id>:n` (olmadim) — admin tekshiruvidan oldin, faqat buyurtma egasi uchun.
  `/start w_<id>_<kod>` — saytdagi buyurtmani Telegram'ga ulash (bir marta, boshqa hisobga qayta ulanmaydi).
- **SMS yo'q:** egasi SMS yuborishni xohlamadi — Eskiz.uz integratsiyasi qo'shilib, keyin olib tashlangan
  (bazadagi qoldiqlar `db.ts` → schema 2 da tozalanadi). Mijozga xabarlar faqat Telegram bot orqali.

## Tuzilma
- `shared/` — ilova va server birga ishlatadi: `types.ts` (turlar), `shop.ts` (narx formati, viloyatlar, holatlar,
  o'lcham/rang andozalari), `seed.ts` (boshlang'ich mahsulotlar, kategoriyalar, bannerlar, sozlamalar).
- `src/` — React + Vite frontend: `App.tsx` (navigatsiya), `store.ts` (holat), `screens/` (mijoz ekranlari),
  `components/`, `lib/` (`telegram.ts` — WebApp API, `api.ts`, `router.ts`), `admin/` (admin panel, alohida yuklanadi),
  `i18n.ts` (tarjimalar), `styles.css` (dizayn tizimi).
- `api/` — Vercel funksiyalari:
  - `app.ts` — katalog, buyurtma berish (narx serverda qayta hisoblanadi, `initData` imzosi yoki saytda `X-Web-Key` tekshiriladi),
    buyurtmalarim, promo-kod, `sitemap`/`robots`.
  - `admin.ts` — admin API (`?a=stats|orders|order|catalog|admins`, POST `{a: ...}`), faqat adminlar uchun.
  - `bot.ts` — bot webhook'i (buyruqlar, to'lov `pre_checkout_query`/`successful_payment`, admin taklifi).
  - `setup.ts` — holat sahifasi va botni ulash: `https://<manzil>/api/setup` (JSON: `?format=json`).
  - `_lib/` — umumiy yordamchilar: `db.ts` (Neon Postgres, jadvallar o'zi yaratiladi: kv, items, orders, media;
    `SCHEMA_VERSION` o'zgarsa DDL bir marta qayta ishlaydi — 3: saytdagi buyurtmalar indeksi `orders_web_idx`;
    4: rasmli bannerlar ishlayotgan do'konga bir marta qo'shiladi, belgi `kv` → `upgrade:photo-banners`),
    `tg.ts` (Bot API, webhook secret = sha256("webhook:"+BOT_TOKEN) ning birinchi 48 belgisi),
    `auth.ts` (Telegram foydalanuvchisi yoki saytdagi mijoz, IP xeshi, `w_` havola kodi), `pay.ts`,
    `notify.ts`, `media.ts` (rasmlar Vercel Blob'ga; Blob bo'lmasa yoki 15 s da javob bermasa — bazaga),
    `diag.ts` (rasm yuklash diagnostikasi: soni va oxirgi xatolar, `/api/setup` da ko'rinadi), `setup.ts` (botni avtomatik sozlash),
    `flow.ts` (holat o'zgargach: admin xabarlari va mijoz xabari; yetkazib beruvchi; mijoz tasdig'i).
- Production'da bot har yangi deploydan keyingi birinchi so'rovda o'zi ulanadi (webhook, "Do'kon" menyu tugmasi,
  buyruqlar, tavsif). Preview deploylarda bot ulanmaydi.

## Muhit o'zgaruvchilari (Vercel → Project → Settings → Environment Variables, Production)
| Nomi | Qiymat |
|---|---|
| `BOT_TOKEN` | @BotFather bergan bot tokeni (bor, sensitive) |
| `ADMIN_CHAT_ID` | asosiy admin Telegram ID si (bor, sensitive). Vergul bilan bir nechta ID yozish mumkin |
| `DATABASE_URL` | Neon Postgres — Vercel Marketplace integratsiyasi o'zi qo'shgan (`alif-market-db`, fra1) |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob — `alif-market-media` (fra1, public) ombori o'zi qo'shgan |
| `ADMIN_IDS` | (ixtiyoriy) qo'shimcha adminlar ID lari; odatda admin panel orqali taklif havolasi bilan qo'shiladi |
| `PAYMENT_PROVIDER_TOKEN` | (ixtiyoriy) Click/Payme tokeni; odatda admin panel → To'lov bo'limida kiritiladi |
| `APP_URL` | (ixtiyoriy) ilova manzili; bo'lmasa production domeni ishlatiladi |

Hech qachon tokenlarni kodga yoki git'ga yozmang — repozitoriy ochiq (public).

## Banner rasmlari (`public/banners/`)
Bepul rasmli bannerlar (`shared/seed.ts` → `PHOTO_BANNERS`) ilova bilan birga keladi, `/banners/<nom>-v1.jpg`
(1600×940 JPEG, chap va pasti matn uchun biroz qoraytirilgan; `vercel.json` da 1 yillik kesh — rasm almashsa, nomini ham o'zgartiring).
`safeUrl` (`api/_lib/clean.ts`) shu yo'llarni qabul qiladi, shuning uchun admin panelda saqlaganda rasm yo'qolmaydi.
Litsenziya: [Pexels License](https://www.pexels.com/license/) — tijoratda bepul, muallifni ko'rsatish shart emas.
Yuzi taniladigan odamlar va o'qiladigan brend belgilari yo'q rasmlar tanlangan.
| Fayl | Manba |
|---|---|
| `new-arrivals-v1.jpg` | [Assorted Clothes Hanged on a Clothes Rack](https://www.pexels.com/photo/assorted-clothes-hanged-on-a-clothes-rack-6068952/) — cottonbro studio (ko'zgu, kesilgan) |
| `shirts-v1.jpg` | [Unrecognizable Man Fastening Cuff Link of White Shirt](https://www.pexels.com/photo/unrecognizable-man-fastening-cuff-link-of-white-shirt-11350587/) — Faruk Tokluoğlu |
| `accessories-v1.jpg` | [Brown Leather Brogue Shoes Beside Eyeglasses and Watch](https://www.pexels.com/photo/brown-leather-brogue-shoes-beside-eyeglasses-and-watch-1619655/) (kesilgan) |

## Lokal tekshirish
```bash
npm install
npm run build        # tsc -b + vite build — xatosiz o'tishi shart
npm run dev          # http://localhost:5173 — /api ham ishlaydi; DATABASE_URL bo'lmasa xotiradagi Postgres (PGlite)
```
Bot bilan lokal sinash uchun: `BOT_TOKEN=... ADMIN_CHAT_ID=... npm run dev`
(soxta Bot API uchun `TELEGRAM_API=http://127.0.0.1:8081`).
Telegram'dan tashqarida ilova o'z tugmalarini chizadi va sayt rejimida ishlaydi (naqd buyurtma, brauzer kaliti).
Buyurtmani to'g'ridan-to'g'ri ochish: `/?o=<id>` (mijoz), `/?admin=1&ao=<id>` (admin panelda), mahsulot: `/?p=<id>`.
`/sitemap.xml`, `/robots.txt` lokalda ham ishlaydi (`vite.config.ts` vercel.json rewrites'ni o'qiydi).

## Deploy tartibi (production)
Vercel token proksi orqali beriladi; CLI ga `--token` sifatida haqiqiy token emas, istalgan soxta qiymat
(masalan `proxyinjected`, `-` belgisisiz) beriladi. Bo'lmasa `"$VERCEL_TOKEN"`. Telemetriya: `VERCEL_TELEMETRY_DISABLED=1`.
```bash
npm run build                                                       # avval build xatosiz o'tsin
npx vercel link --yes --project alif-market --token "$VERCEL_TOKEN"   # faqat birinchi marta (.vercel/ git'ga kirmaydi)
npx vercel deploy --prod --yes --token "$VERCEL_TOKEN"
```
Deploydan keyin tekshirish: `https://alif-market-rho.vercel.app/api/setup?format=json` →
`db: true`, `blob: true`, `setup.ok: true`, `webhook.url` = `https://alif-market-rho.vercel.app/api/bot`.
Rasm yuklash muammosida: shu JSON'dagi `uploads` (yuklanganlar soni, oxirgi 12 ta xato: qayerda — client/server/blob, kod, bosqich).
Hobby tarifida Vercel jurnali faqat 30 daqiqa saqlanadi, shuning uchun xatolar bazada (`kv` → `diag:uploads`) ham turadi.
Rasmlar telefonda kichraytiriladi (`src/admin/kit.tsx` → `uploadImage`): WebP, Safari'da JPEG; o'qib bo'lmasa — kichik fayl o'zi yuboriladi.

Bir martalik sozlamalar (bajarilgan, qayta qilish shart emas):
```bash
npx vercel integration accept-terms neon --yes --token "$VERCEL_TOKEN"
npx vercel integration add neon --name alif-market-db --meta region=fra1 -e production --no-env-pull --token "$VERCEL_TOKEN"
npx vercel blob create-store alif-market-media --access public --region fra1 --yes -e production --token "$VERCEL_TOKEN"
```
`vercel.json`: funksiyalar `fra1` (Frankfurt) hududida, `/assets/*` uzoq keshlanadi.

**Git orqali:** Vercel loyihasi GitHub'dagi `Fedya_medya_12` ga ulangan. Production branch — `code/clever-ramanujan-087kpc`
(shu branch'ga push → production deploy). Boshqa branch'lar preview bo'ladi (ularda baza yo'q, bot ulanmaydi).

**Botni qo'lda qayta ulash** (manzil o'zgarsa yoki bot javob bermasa): brauzerda `https://alif-market-rho.vercel.app/api/setup`
ni oching, yoki admin panel → Bot → "Botni qayta ulash". Eslatma: webhook o'rnatilgach `getUpdates` ishlamaydi —
chat ID kerak bo'lsa botga `/id` yozing.
**Asosiy Mini App** (bot profilidagi "Ochish" tugmasi, `startapp` havolalari uchun) faqat @BotFather'da qo'lda yoqiladi:
`/mybots` → bot → Bot Settings → Configure Mini App → Enable Mini App → manzil. Batafsil: `QOLLANMA.md`.
