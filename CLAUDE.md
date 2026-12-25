# Alif Market — Telegram Mini App

**Loyiha nomi (Vercel):** `alif-market`
**Production manzil:** https://alif-market-rho.vercel.app
**Bot:** [@AlifMarketUz_bot](https://t.me/AlifMarketUz_bot) (2026-12 dan; eski @Aylankiyim_bot dan ko'chirildi — Telegram bot
@manzilini o'zgartirib bo'lmaydi, shuning uchun yangi bot ochilib, Vercel'da `BOT_TOKEN` almashtirildi)
**Til:** interfeys 3 tilda (uz / ru / en), foydalanuvchi bilan muloqot o'zbek tilida.
Egasi dasturchi emas — tushuntirishlar oddiy, qadamma-qadam bo'lsin. Egasi uchun qo'llanma: `QOLLANMA.md`.

## Nima bu
Ommaviy onlayn bozor (Telegram Mini App) — hamma turdagi mahsulot sotiladi (faqat kiyim emas!), Uzum Market kabi bo'limlar
daraxti (namuna mahsulotlar hozircha kiyim-poyabzal), premium dizayn, yorug'/qorong'i mavzu. Sotuvchi bitta — egasi va adminlar.
Shior: "Hamma narsa bor onlayn bozor" (`shared/seed.ts` → `SHOP_TEXT`; egasi admin panel → Sozlamalar'da o'zgartiradi).
Matnlarda do'konni "erkaklar kiyimi do'koni" deb yozmang.
- **Mijoz qismi:** bosh sahifa (bannerlar, kategoriyalar, yangi/xit/aksiya), katalog (bo'limlar ro'yxati → bo'lim →
  ichki bo'lim, chiplar, yo'l "Kiyim › Erkaklar kiyimi"), qidiruv (bo'lim nomi bo'yicha ham), filtr va saralash,
  mahsulot sahifasi (rasmlar, rang/o'lcham, o'lchamlar jadvali, ulashish, baho va sharhlar), sevimlilar, savat, promo-kod,
  buyurtma formasi (Buxoro viloyati, Peshku tumani — kuryer; boshqa viloyatlar va Toshkent shahri — pochta), to'lov: naqd yoki onlayn (Telegram Payments → Click/Payme),
  "Mening buyurtmalarim" va buyurtma holati, yetkazib beruvchi ma'lumoti (qo'ng'iroq tugmasi bilan),
  "Buyurtmani oldim / Olmadim" tasdig'i (ilovada va bot tugmalarida), yetkazilgan buyurtmadagi mahsulotlarga baho (1–5 ★) va sharh,
  aksiyalar (bosh sahifa kartasi, qolgan vaqt hisoblagichi, aksiya sahifasi),
  "Tasodifiy topilma" (`src/screens/Lucky.tsx`, "Barcha mahsulotlar" oldida): "Aylantirish" — mavjud mahsulotlar rasmlari ruletka
  kabi aylanib, bittasida to'xtaydi (Telegram'da tebranish, faqat ilovada, chegirma va'da qilinmaydi). Avvalgi "Yetkazib berish /
  Qulay to'lov / Ishonchli xizmat" bloki egasining iltimosi bilan olib tashlangan.
  **Yetkazish va to'lov haqidagi ma'lumot bloki yo'q** (egasining iltimosi): mahsulot sahifasidagi "Peshku — kuryer /
  Viloyatlarga — pochta / To'lov — naqd" kartasi va "Do'kon haqida"dagi "Yetkazib berish va to'lov" bo'limi olib tashlangan,
  sahifa pastida (`SiteFooter`) ham yo'q — qaytarmang. Faqat buyurtma formasida (`Checkout.tsx`) manzil turi va to'lov
  tanlovi qoladi (buyurtma uchun kerak).
- **Kompyuter ko'rinishi (1024 px dan keng):** alohida sayt emas — o'sha ilova `@media (min-width: 1024px)` bilan
  (`styles.css` oxiridagi blok, 1240 px dan yana keng). `src/lib/wide.ts` → `useWide()`/`isWide()` (matchMedia).
  Pastki menyu o'rniga tepa menyu `src/components/DeskHeader.tsx` (belgi, "Katalog", qidiruv `#dk-q`, Sevimli/Savat/Profil
  sonlari bilan); qidiruv matni umumiy — `src/lib/search.ts` (katalog ham shuni ishlatadi; tepadan yozilsa butun do'kon
  bo'yicha qidiradi: `navigate.catalog({search: true})`, Esc — tozalash). Sahifa kengligi `--page` (1240 px; profil,
  buyurtmalar kabi sahifalar 760 px), `.tabs`/`.layer` tepa menyu ostidan (`--dk-top`) boshlanadi. Bosh sahifa: 2 ta banner
  yonma-yon, kategoriyalar plitka, qatorlar 4–5 ustun, ruletka gorizontal, pastda `src/components/SiteFooter.tsx`
  (kategoriyalar, "Xaridorlarga", aloqa). Mahsulot sahifasi ikki ustun (galereya strelka va kichik rasmlar bilan, tugma
  o'ng ustunda `.pdp-buy` — pastki panel yo'q), savat va rasmiylashtirish `.split` (chapda ro'yxat/forma, o'ngda jami va
  tugma `.split-go`), oynalar (filtr, saralash) — ekran markazida. Telefon ko'rinishi o'zgarmagan.
  **Telegram Desktop / macOS** (`tg.platform` `tdesktop|macos|unigram`, Bot API 8.0+): ilova ochilganda `requestFullscreen()`
  (`telegram.ts` → `initTelegram`) — kichik oyna o'rniga butun ekran, kompyuter ko'rinishi chiqadi; tepada Telegram
  tugmalari uchun joy `--tg-content-safe-area-inset-top` bilan qoladi.
- **Sayt (Telegram'siz):** o'sha ilova oddiy brauzerda ham ishlaydi — buyurtma faqat naqd. Mijoz brauzer kaliti bilan tanilgan
  (`X-Web-Key`, localStorage `am:wk`; bazada faqat xeshi `order.web`, `userId = 0`). Chek adminlarga botda ("🌐 sayt").
  Mijoz "Chekni Telegram'da olish" → `/start w_<id>_<kod>` (kod = HMAC(bot tokeni, buyurtma ID)) — buyurtma uning Telegram'iga
  ulanadi, chek va holat xabarlari botda keladi. Cheklov: brauzerdan 5, IP dan 10, jami 60 buyurtma/soat (`api/app.ts` → `WEB_LIMIT`).
  SEO: `index.html` (title, description, Open Graph, `public/og-v3.jpg` — yetkazish yozuvlarisiz; eski `og.jpg`, `og-v2.jpg` ham
  shu rasm bilan almashtirilgan; canonical va `og:url` — production bosh sahifa, `pages.ts` ularni almashtiradi; JSON-LD `#site-ld`:
  `WebSite` (Google'da sayt nomi "Alif Market", `alternateName`) va `OnlineStore` (logo `brand/bot-avatar-v1.jpg`, `sameAs` — bot va
  kanal). Bu teglarda production manzili yozilgan — domen o'zgarsa yangilang. Tavsiflarda yetkazish/to'lov yozilmaydi),
  IndexNow (`api/_lib/indexnow.ts`, kalit ochiq: `public/<INDEXNOW_KEY>.txt`): production'da bot sozlanganda va keyin har yangi
  instansda sahifalar ro'yxati (bosh sahifa, `/p/`, davom etayotgan `/s/`) o'zgargan bo'lsa — ko'pi bilan 6 soatda bir marta —
  Bing/Yandex'ga yuboriladi, `kv` → `indexnow`, `/api/setup` → `indexnow`; lokalda faqat `INDEXNOW_API` berilsa. Google IndexNow'ni
  olmaydi — Search Console (egasi tasdiqlaydi, HTML teg kodini `index.html` ga qo'shish kerak). Mahsulot sahifasi sarlavhasi, `/sitemap.xml` va `/robots.txt`
  (`vercel.json` rewrites → `api/app?r=sitemap|robots`), mahsulot/aksiya ulashish sahifalari `/p/<id>`, `/s/<id>` va
  Google Merchant lentasi `/google-feed.xml` (pastda "Ulashish sahifalari").
- **Admin panel (ilova ichida):** statistika va 7 kunlik grafik, buyurtmalar (holat o'zgartirish → mijozga bot xabari,
  to'langanini belgilash, ichki izoh, yetkazib beruvchi — ism/telefon/izoh, "Muammoli" filtri va "Hal qilindi"),
  mahsulotlar (rasm yuklash, narx/chegirma, o'lcham va rang — ixtiyoriy), bo'limlar daraxti, sharhlar (javob — mijozga botdan,
  yashirish, o'chirish), aksiyalar (muddatli chegirma), bannerlar (ixtiyoriy muddat bilan), promo-kodlar, Telegram kanal (mahsulotni bir tugma bilan kanalga joylash),
  do'kon sozlamalari va yetkazish narxlari, to'lov tokeni, adminlar (taklif havolasi), bot holati,
  Excel (mahsulotlarni faylga yuklab olish — fayl botga keladi; jadvaldan ko'plab qo'shish/yangilash, avval ko'rib chiqish).
  Kirish: Profil → "Boshqaruv paneli", yoki botga `/admin`, yoki `?admin=1`. Faqat adminlarga ko'rinadi.
- **Bot:** `/start` (salomlashish + "Do'konni ochish"), `/orders`, `/help`, `/admin`, `/id` (chat ID); kanalga admin qilinsa yoki admin kanal postini forward qilsa — do'kon kanali ulanadi.
  Yangi buyurtma adminlarga Telegram xabar bo'lib keladi, holat o'zgarsa mijozga xabar boradi.
  Mijoz tugmalari: `r:<id>:y` (oldim) / `r:<id>:n` (olmadim) — admin tekshiruvidan oldin, faqat buyurtma egasi uchun.
  `/start w_<id>_<kod>` — saytdagi buyurtmani Telegram'ga ulash (bir marta, boshqa hisobga qayta ulanmaydi).
  `/start p_<id>` — mahsulot kartasi (aksiya bo'lsa chegirmali narx), `/start s_<id>` — aksiyani ochish tugmasi.
  Admin Excel/CSV fayl yuborsa — "📥 Ko'rib chiqish va yuklash" tugmasi (mahsulotlarni ko'plab yuklash).
- **SMS yo'q:** egasi SMS yuborishni xohlamadi — Eskiz.uz integratsiyasi qo'shilib, keyin olib tashlangan
  (bazadagi qoldiqlar `db.ts` → schema 2 da tozalanadi). Mijozga xabarlar faqat Telegram bot orqali.

## Tuzilma
- `shared/` — ilova va server birga ishlatadi: `types.ts` (turlar), `shop.ts` (narx formati, viloyatlar, holatlar,
  o'lcham/rang andozalari), `seed.ts` (boshlang'ich mahsulotlar, bo'limlar daraxti `TREE`, bannerlar, sozlamalar),
  `tree.ts` (bo'limlar daraxti: `buildTree`, `pathLabel`, `visibleCatalog`).
- `src/` — React + Vite frontend: `App.tsx` (navigatsiya), `store.ts` (holat), `screens/` (mijoz ekranlari),
  `components/` (kompyuterda `DeskHeader`, `SiteFooter`), `lib/` (`telegram.ts` — WebApp API, `api.ts`, `router.ts`,
  `wide.ts` — kompyuter ekranimi, `search.ts` — umumiy qidiruv matni), `admin/` (admin panel, alohida yuklanadi),
  `i18n.ts` (tarjimalar), `styles.css` (dizayn tizimi).
- `api/` — Vercel funksiyalari:
  - `app.ts` — katalog, buyurtma berish (narx serverda qayta hisoblanadi, `initData` imzosi yoki saytda `X-Web-Key` tekshiriladi),
    buyurtmalarim, promo-kod, `sitemap`/`robots`.
  - `admin.ts` — admin API (`?a=stats|orders|order|catalog|admins|reviews|channel`, POST `{a: ...}`), faqat adminlar uchun.
  - `bot.ts` — bot webhook'i (buyruqlar, to'lov `pre_checkout_query`/`successful_payment`, admin taklifi).
  - `setup.ts` — holat sahifasi va botni ulash: `https://<manzil>/api/setup` (JSON: `?format=json`).
  - `_lib/` — umumiy yordamchilar: `db.ts` (Neon Postgres, jadvallar o'zi yaratiladi: kv, items, orders, media;
    `SCHEMA_VERSION` o'zgarsa DDL bir marta qayta ishlaydi — 3: saytdagi buyurtmalar indeksi `orders_web_idx`;
    4: rasmli bannerlar ishlayotgan do'konga bir marta qo'shiladi, belgi `kv` → `upgrade:photo-banners`;
    5: namuna mahsulotlarga rangli fotolar bir marta qo'yiladi — faqat rasmi yo'q va nomi (uz) seed'dagidek qolganlarga,
    belgi `kv` → `upgrade:product-photos`;
    6: namunalarda har rang uchun foto — rasmlari hali aynan `PRODUCT_PHOTOS_V1` dagidek turganlarga bir marta
    `PRODUCT_PHOTOS` qo'yiladi (mahsulotda yo'q rangning fotosi qo'shilmaydi), belgi `kv` → `upgrade:product-colors`;
    7: aniqroq bo'yalgan `-v2` fotolar — rasmlari hali aynan `PRODUCT_PHOTOS_V2` dagidek (to'liq yoki mahsulot ranglari
    bo'yicha saralangan) turganlarga bir marta `PRODUCT_PHOTOS` qo'yiladi, belgi `kv` → `upgrade:product-colors-2`;
    8: bo'limlar daraxti — `SEED_CATEGORIES` dagi yangi bo'limlar bir marta qo'shiladi (bor id lar ustiga yozilmaydi),
    eski 7 ta kategoriya (`LEGACY_CATEGORIES`, o'zgartirmang) ota bo'limga ulanadi — faqat `parent` i bo'sh bo'lsa,
    nomi faqat uz nomi eskicha qolgan bo'lsa yangilanadi; tartib, yashirish, mahsulotlar tegilmaydi; belgi `kv` → `upgrade:category-tree`;
    9: `reviews` jadvali — sharhlar;
    10: shior va "Do'kon haqida" — sozlamalarda o'zbekchasi hali eski namunadagidek (`LEGACY_SHOP_TEXT`, "Erkaklar kiyimlari
    do'koni") bo'lsa, uch tilda `SHOP_TEXT` ga almashadi; egasi yozgan matnga tegilmaydi; belgi `kv` → `upgrade:shop-text`),
    `tg.ts` (Bot API, webhook secret = sha256("webhook:"+BOT_TOKEN) ning birinchi 48 belgisi),
    `auth.ts` (Telegram foydalanuvchisi yoki saytdagi mijoz, IP xeshi, `w_` havola kodi), `pay.ts`,
    `notify.ts`, `media.ts` (rasmlar Vercel Blob'ga; Blob bo'lmasa yoki 15 s da javob bermasa — bazaga),
    `diag.ts` (rasm yuklash diagnostikasi: soni va oxirgi xatolar, `/api/setup` da ko'rinadi), `setup.ts` (botni avtomatik sozlash),
    `flow.ts` (holat o'zgargach: admin xabarlari va mijoz xabari; yetkazib beruvchi; mijoz tasdig'i).
- Production'da bot har yangi deploydan keyingi birinchi so'rovda o'zi ulanadi (webhook, "Do'kon" menyu tugmasi,
  buyruqlar, tavsif). Preview deploylarda bot ulanmaydi. Bot tavsifi (`setup.ts` → `setBotDescriptions`: nom, shior, nima
  sotiladi) admin panelda nom yoki shior o'zgarsa ham yangilanadi. `/start` salomlashuvi: shior bo'lsa
  "<b>Alif Market</b> — <shior>. Xush kelibsiz!", keyin "Do'konni ochish..." va telefon.
  Salomlashuvda ham, bot tavsifida ham yetkazish (kuryer/pochta) va to'lov qatorlari **yo'q** — egasi olib tashlashni so'ragan. Botning rasmi yo'q bo'lsa, bir marta do'kon belgisi qo'yiladi
  (`public/brand/bot-avatar-v1.jpg`, Playfair Display + Manrope, OFL; `setMyProfilePhoto`); egasining rasmiga tegilmaydi
  (`kv` → `bot.avatar`: `v1` | `own`).
- Eski bot (`OLD_BOT_TOKEN` yoki admin panel → Bot → "Eski bot", POST `bot.legacy` {token | remove} — `getMe` bilan
  tekshiriladi, javobda token qaytmaydi; `api/_lib/setup.ts` → `legacyToken`, `setupLegacyBot`): webhook o'sha `/api/bot` ga,
  lekin o'z maxfiy kaliti bilan (`webhookSecret(<eski token>)`); tavsifi "yangi botga ko'chdi", "Do'kon" tugmasi olib tashlanadi, buyruq
  faqat `/start`. Unga kelgan har xabarga `bot.ts` → `onLegacyUpdate` eski botdan javob beradi: havola tugmasi
  (`/start` parametri — `p_`, `o_`, `w_` — yangi botga o'tkaziladi), eski tugmalar faqat ogohlantiradi, to'lov rad etiladi.

## Muhit o'zgaruvchilari (Vercel → Project → Settings → Environment Variables, Production)
| Nomi | Qiymat |
|---|---|
| `BOT_TOKEN` | @BotFather bergan bot tokeni (bor, sensitive) |
| `ADMIN_CHAT_ID` | asosiy admin Telegram ID si (bor, sensitive). Vergul bilan bir nechta ID yozish mumkin |
| `DATABASE_URL` | Neon Postgres — Vercel Marketplace integratsiyasi o'zi qo'shgan (`alif-market-db`, fra1) |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob — `alif-market-media` (fra1, public) ombori o'zi qo'shgan |
| `ADMIN_IDS` | qo'shimcha adminlar ID lari (bor, sensitive: egasining hozirgi Telegram hisobi — `ADMIN_CHAT_ID` dagi ID boshqa hisobniki chiqdi). Ular ham buyurtma xabarlarini oladi. Boshqa adminlar odatda admin panel orqali taklif havolasi bilan qo'shiladi |
| `PAYMENT_PROVIDER_TOKEN` | (ixtiyoriy) Click/Payme tokeni; odatda admin panel → To'lov bo'limida kiritiladi |
| `APP_URL` | (ixtiyoriy) ilova manzili; bo'lmasa production domeni ishlatiladi |
| `SHOP_CHANNEL` | (ixtiyoriy) do'kon Telegram kanali, hozir `@alifmarket_uzz` — deploydan keyin bir marta ulanadi; odatda admin panel → Telegram kanal |
| `OLD_BOT_TOKEN` | (ixtiyoriy, sensitive) eski bot @Aylankiyim_bot tokeni — u faqat "yangi botga ko'chdik" deb javob beradi. Odatda Vercel'siz: admin panel → Bot → "Eski bot" (bazada `kv` → `legacy-bot`); Vercel'dagisi ustun |

Hech qachon tokenlarni kodga yoki git'ga yozmang — repozitoriy ochiq (public).

## Baho va sharhlar
`api/_lib/reviews.ts`, jadval `reviews` (id = `<buyurtma>:<mahsulot>`, `rating` 1–5, `hidden`, `data`: matn, `anon`, mijoz ismi/telefoni,
o'lcham/rang, do'kon javobi). Sharhni faqat buyurtma egasi qoldiradi (Telegram yoki saytdagi brauzer kaliti), buyurtma "Yetkazildi"
bo'lsa va "olmadim" muammosi ochiq bo'lmasa (`shared/shop.ts` → `reviewable`); qayta yuborilsa — o'sha sharh o'zgaradi
(admin javobi va yashirilgani saqlanadi). Ochiq ro'yxatda ism "Aziz V." ko'rinishida (yoki "Xaridor"), telefon va buyurtma ID si yo'q.
Katalogda har mahsulotga `rating {avg, count}` (yashirilganlarsiz) va `orders` (bekor qilinmagan buyurtmalar soni) qo'shiladi —
bazada saqlanmaydi. API: `GET /api/app?r=reviews&id=…&offset=…` (CDN 30 s), `POST /api/app?r=review`, buyurtmalarda `reviews` va
`canReview`; admin: `?a=reviews&f=all|unanswered|low|hidden`, POST `review.reply|review.hide|review.delete`, `stats.reviews`.
Bot: mijoz "oldim" degach (yoki "Yetkazildi" xabarida, tasdiqlagan bo'lsa) "⭐ Baho qo'yish" tugmasi → `/?o=<id>&rate=1`;
yangi sharh adminlarga keladi ("💬 Sharhlar" → `/?admin=1&ar=1`); admin javobi mijozga botdan boradi.

## Telegram kanal (reklama)
`api/_lib/channel.ts`, `shared/post.ts`, admin `src/admin/Channel.tsx` (`ChannelPage`, `ChannelPostSheet` — mahsulotlar ro'yxati
menyusidan va tahrirlash sahifasidan ham ochiladi). Bazada: `kv` → `channel` ({id, title, username?, at, by?, error?: 'not_admin'}),
`kv` → `channel:posts` (oxirgi 100 ta post: mahsulot, xabar ID, til, vaqt). Kanal ulanadi: admin panelda manzil
(`@nom`, `t.me/nom`, `t.me/s/nom`, `-100…`; yopiq taklif havolasi — `channel_private_link`) → `getChat` + `getChatMember`
(bot `administrator`, `can_post_messages` ≠ false); yoki bot kanalga admin qilinganda (`my_chat_member`, faqat do'kon admini
qo'shgan bo'lsa va boshqa kanal ulanmagan bo'lsa — avtomatik); yoki admin kanal postini botga forward qilsa (yopiq kanallar);
yoki Vercel'dagi `SHOP_CHANNEL` (bot sozlanganda, har qiymat uchun bir marta — `kv` → `channel:env`; panelda uzilsa qayta ulanmaydi,
ulanmasa keyingi sozlashda yana urinadi). `/api/setup` kanal nomi va holatini ko'rsatadi.
Webhook `allowed_updates` da `my_chat_member` bor (setup versiyasi 6).
Kanal "yuzi" (setup versiyasi 8, `channelProfileOnce`): bot sozlanganda ulangan kanalga **bir marta** tavsif (`channelDescription`:
nom — shior, nima sotiladi, "🛒 Buyurtma berish: @bot", ≤ 255 belgi, yetkazish/to'lovsiz) va logo (`public/brand/bot-avatar-v1.jpg`,
`setChatPhoto`) qo'yiladi; `kv` → `channel:profile` {tag:'v1', chat, desc, photo: 'ok' | 'no_rights' | xato}. Botda
"Kanal ma'lumotlarini o'zgartirish" (`can_change_info`) huquqi bo'lmasa — keyingi sozlashda (yoki `/api/setup` ochilganda) faqat
o'tmagan qismi qayta urinadi; ikkalasi qo'yilgach boshqa tegilmaydi (egasi Telegram'da o'zi o'zgartiradi). `/api/setup` → `channel.profile`. Huquq olinsa — `error: 'not_admin'` va adminlarga xabar.
Post: rasm (`sendPhoto` URL bilan; rad etilsa — rasm yuklab fayl qilib; bo'lmasa — matn), matn belgilash `*qalin*`, `~chizilgan~`
(`postSegments` → `<b>`/`<s>`, qolgani esc), 1000 belgigacha (`POST_MAX`), tugmalar faqat URL: "Buyurtma berish" →
`t.me/<bot>?start=p_<id>` (asosiy Mini App yoqilgan bo'lsa `startapp`), "Do'konga o'tish". Til: uz/ru/en.
Admin API: `?a=channel`, POST `channel.connect {chat}`, `channel.disconnect`, `channel.post {product, text, image, lang}`,
`channel.delete {id, forget?}` (Telegram o'chira olmasa — 409 `post_delete_failed`, `forget` — faqat ro'yxatdan).
Bot xabaridagi tugma → `/?admin=1&ac=1` (kanal sahifasi).

## Excel (mahsulotlarni ko'plab yuklash)
`shared/xlsx.ts` (.xlsx yozuvchi, `fflate` bilan zip), `shared/sheet.ts` (ustunlar, yuklab olish varaqlari `productSheets`,
sarlavhani tanish `headerColumns`/`findProductTable` — uz/ru/en nomlar, `buildPlan` — har qator: `new|update|same|error`, ogohlantirishlar,
yaratiladigan bo'limlar), `src/admin/sheetRead.ts` (brauzerda .xlsx/.csv o'qish: DOMParser, CSV — `;`/`,`/tab, UTF-8 yoki Windows-1251),
`src/admin/Excel.tsx` (sahifa: Mahsulotlar → "Excel"), `api/_lib/excel.ts`.
Qoidalar: ID bor qator — yangilash, bo'sh — yangi; faylda yo'q ustun tegilmaydi, bo'sh katak ixtiyoriy maydonni tozalaydi
(nomi/bo'limi/narxi bo'sh bo'lsa — eskisi qoladi); fayldan o'chirilgan mahsulot o'chmaydi. Bo'lim: ID, to'liq yo'l (`›`, `>`, `/`),
nomi (yagona bo'lsa) yoki yo'l oxiri; topilmasa — mavjud eng uzun boshidan qolgani yangi bo'lim (`category.save`, ota oldin).
O'z rasmlarimiz faylda to'liq havola (`APP_URL`/do'kon manzili) bo'ladi, yuklashda nisbiy yo'lga qaytadi (rasm "o'zgarmagan" bo'lsin).
Yuklab olish: POST `excel.export {template}` → fayl admin chatiga `sendDocument` (Mini App ichida yuklab olish ishonchsiz;
403 → 409 `bot_chat`). Saqlash: POST `excel.import {products ≤ 50}` — har biri `cleanProduct`, natija qatorma-qator; yangilari
ro'yxat boshiga (mijoz oxirgi guruhni birinchi yuboradi — fayl tartibi saqlanadi), `bumpCatalog` bir marta.
Bot: admin .xlsx/.csv yuborsa (`document`, ≤ 3 MB) — `kv` → `import:files` (oxirgi 10 ta, kalit `k`) va tugma `/?admin=1&ax=<k>`;
sahifa POST `excel.file {k}` (Telegram `getFile` → base64) bilan faylni oladi. `.xls` — eski format haqida javob.
Bir faylda 2000 qatorgacha (`MAX_IMPORT_ROWS`).

## Aksiyalar (muddatli chegirmalar)
`shared/sale.ts` (`saleState` live|scheduled|ended|off, `saleProductIds` — mahsulotlar + bo'limlar ichi, `salePrice` — 10 000 dan
katta narx 100 so'mgacha yaxlitlanadi, `applySales` — eng katta chegirma, teng bo'lsa ertaroq tugaydigani; `oldPrice` = max(o'z
eski narxi, asl narx); `Product.sale {id, discount, end}`), `liveBanners`, `nextBoundary`), turi `Sale` (`items` kind `sale`, migratsiya yo'q).
Katalogda narx **asl holida** keladi, `sales` — davom etayotgan va rejadagi (ko'rinadigan mahsuloti bor) aksiyalar; ilova
(`src/store.ts` → `withSales`) o'z soati bo'yicha qo'llaydi va boshlanish/tugash paytida (`scheduleBoundary`, ≤ 6 soat) qayta hisoblaydi.
Server ham shuni qiladi: buyurtma va promo tekshiruvi (`getPricedProducts`), bot `/start p_`, ulashish sahifalari, Google lentasi.
Bannerda ixtiyoriy `start`/`end` (tugaganlari katalogga kirmaydi, rejadagilari ilovada vaqti kelganda chiqadi) va amal `{type:'sale'}`.
Admin: `src/admin/Sales.tsx` (ro'yxat, tahrirlash — Toshkent vaqti `+05:00`, mahsulotlarni ko'plab tanlash, butun bo'lim),
API POST `sale.save {sale}` (`cleanSale`: nom, 0–90%, mavjud mahsulot/bo'limlar, `sale_dates`, `sale_products`), `sale.delete {id}`;
`?a=catalog` → `sales`. Mijoz: `src/screens/Sale.tsx` (`HomeSales` — bosh sahifa kartasi + mahsulotlar, `SaleScreen`,
`SaleTimer`/`Countdown`), mahsulot sahifasida `.p-sale` qatori. Havolalar: `/?s=<id>`, `/s/<id>`, `startapp`/`/start s_<id>`.
Kanal posti chegirmali narx va "Aksiya DD.MM gacha" bilan (`shared/post.ts`).

## Ulashish sahifalari va Google
`api/_lib/pages.ts`: `/p/<id>` va `/s/<id>` (`vercel.json` rewrites → `api/app?r=page&p|s=`) — ilovaning o'sha `index.html`'i
(`${appUrl}/index.html`, xotirada 5 daqiqa), lekin `<title>`, description, Open Graph (mahsulot rasmi, `og:type=product`, o'lchamlari
olib tashlanadi), canonical, `<noscript>` matni va JSON-LD `Product` (aksiya narxi, `priceValidUntil`, mavjudligi, baho) shu
mahsulotniki. Topilmasa — 404 + oddiy ilova. Ilova (`App.tsx` → `openDeepLink`) yo'ldan mahsulot/aksiyani ochadi; saytdagi
ulashish havolasi `/p/<id>`. `/google-feed.xml` → `r=feed` — Google Merchant Center lentasi (RSS 2.0, `g:price`, `g:sale_price`,
`g:sale_price_effective_date`, `g:product_type`). `sitemap.xml` — `/p/<id>` va davom etayotgan `/s/<id>`.
Lokalda `vite.config.ts` rewrite'larni `:param` bilan ham bajaradi.

## Bo'limlar daraxti
`Category.parent` (yuqori bo'lim — `null`), `icon` (`CAT_ICONS` dan), `image`. Mahsulot istalgan darajadagi bo'limga qo'yiladi;
bo'lim ochilganda uning butun ichidagi mahsulotlar chiqadi. Mijozga faqat yo'lidagi hamma bo'limlar faol va ichida ko'rinadigan
mahsulot bor bo'limlar boriladi — saralash serverda (`visibleCatalog`, `api/_lib/data.ts`). Bosh sahifa qatori
(`src/lib/catalog.ts` → `homeCategories`) bitta bolali bo'limni bolasi bilan almashtirib, kamida 5 ta plitka chiqaradi.
Admin: `src/admin/Categories.tsx` (daraxt, `CategoryPicker` — qidiruvli tanlash oynasi, `CategoryField`).
Server: ota bo'lim mavjud bo'lishi va o'z ichiga ko'chmasligi tekshiriladi (`parent`, `parent_loop`); ichki bo'limi yoki
mahsuloti bor bo'lim o'chirilmaydi (`has_children`, `in_use`). O'lcham va rang ixtiyoriy: bo'lmasa savat va buyurtmada `''`.
Bo'lim belgilari — `src/components/CatIcons.tsx`, [Lucide](https://lucide.dev) (ISC litsenziyasi) shakllaridan olingan;
belgisi yo'q bo'lim ota bo'limning belgisini ko'rsatadi.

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

## Mahsulot fotolari (`public/products/`)
18 ta namuna mahsulotning rangli fotolari (`shared/seed.ts` → `PRODUCT_PHOTOS`) ilova bilan birga keladi — har rang uchun
alohida foto (rang tanlansa, kiyim rangi ham o'zgaradi). Asl fotolar quyidagi jadvalda; qolgan ranglar ulardan kompyuterda
qayta bo'yalgan — faqat kiyim, fon o'zgarmagan. Hozirgi usul (`-v2` fayllar): kiyim chegarasi — ISNet siluet modeli
(`@imgly/background-removal-node` ichidagi `isnet` ONNX, faqat lokal ishlov uchun, loyihaga qo'shilmagan) + rang chegaralari,
chetlari yo'naltirilgan filtr (guided filter) bilan fotodagi haqiqiy chegaraga yopishtirilgan; LAB fazosida soya (silliq qism)
va tekstura alohida o'tkazilgan, oq/kulrang/qora — neytral ohangda. Qora krossovkada faqat ustki qismi qora (taglik krem rangda).
Shortik (bej) va jogger (kulrang) — asl fotodan kesib olingan haqiqiy kiyim (`shorts-beige-v2`, `joggers-grey-v2`; mayda
ip qoldiqlari o'chirilgan), ularning boshqa ranglari shu kesimdan bo'yalgan. Chino fotolari birinchi usulda qolgan (`-v1`).
Nomlash: `<mahsulot>-<rang>-v<N>.jpg`, masalan `coat-wool-grey-v2`.
`PRODUCT_PHOTOS_V1` (schema 5) va `PRODUCT_PHOTOS_V2` (schema 6, birinchi usulda bo'yalgan `-v1` fayllar) — eski ro'yxatlar,
migratsiyalar ular bilan solishtiradi: o'zgartirmang; ularning fayllari ham qoladi (eski buyurtmalar va egasi saqlab qolgan
mahsulotlar ishlatadi). Fayllar: `/products/<nom>-v<N>.jpg` (1200×1500, mahsulot sahifasi) va `/products/<nom>-v<N>-s.jpg`
(560×700, kartochkalar), 4:5 kesilgan.
Fotoning `color` i bo'lsa — o'sha rang tanlanganda chiqadi; birinchi fotoning rangi kartochka va mahsulot sahifasida
boshlang'ich rang bo'ladi (`src/components/Media.tsx` → `defaultColor`). Bot (`/start p_`) va to'lov (`createInvoiceLink`)
nisbiy yo'lni ilova manziliga qo'shib to'liq https qiladi (`api/_lib/pay.ts` → `absImage`).
`vercel.json` da 1 yillik kesh — foto almashsa, nomini ham o'zgartiring (keyingisi `-v3`) va migratsiya yozing.
Fotolar `pexels.com` dan, [Pexels License](https://www.pexels.com/license/) (tijoratda bepul, muallifni ko'rsatish shart emas).
Yuzlar kadrga kirmagan; ko'rinadigan brend yozuvlari o'chirilgan (OpenCV inpaint).
| Fayl (`<nom>`) | Manba (izoh) |
|---|---|
| `tee-oversize-beige` | [pexels.com/photo/11671275](https://www.pexels.com/photo/11671275/) |
| `tee-oversize-black` | [pexels.com/photo/8532638](https://www.pexels.com/photo/8532638/) |
| `tee-premium-grey` | [pexels.com/photo/18186107](https://www.pexels.com/photo/18186107/) |
| `polo-classic-navy` | [pexels.com/photo/35495782](https://www.pexels.com/photo/35495782/) — bo'yindan pasti kesilgan, ko'krak va etakdagi yorliqlar o'chirilgan |
| `shirt-oxford-white` | [pexels.com/photo/28576622](https://www.pexels.com/photo/28576622/) |
| `shirt-linen-beige` | [pexels.com/photo/22441291](https://www.pexels.com/photo/22441291/) |
| `shirt-linen-beige-2` | [pexels.com/photo/22441297](https://www.pexels.com/photo/22441297/) |
| `hoodie-urban-black` | [pexels.com/photo/28701959](https://www.pexels.com/photo/28701959/) — ko'krakdagi belgi o'chirilgan |
| `sweater-knit-brown` | [pexels.com/photo/4210854](https://www.pexels.com/photo/4210854/) |
| `jacket-bomber-black` | [pexels.com/photo/18590585](https://www.pexels.com/photo/18590585/) — bo'yindan pasti kesilgan, biroz yoritilgan |
| `puffer-winter-black` | [pexels.com/photo/6044973](https://www.pexels.com/photo/6044973/) — yeng va ko'krakdagi brend yozuvlari o'chirilgan |
| `puffer-winter-black-2` | [pexels.com/photo/16341730](https://www.pexels.com/photo/16341730/) |
| `coat-wool-beige` | [pexels.com/photo/5424909](https://www.pexels.com/photo/5424909/) |
| `jeans-slim-denim` | [pexels.com/photo/4546763](https://www.pexels.com/photo/4546763/) |
| `pants-chino` | [pexels.com/photo/20094389](https://www.pexels.com/photo/20094389/) — cho'ntak yorliqlari o'chirilgan |
| `joggers` | [pexels.com/photo/31961165](https://www.pexels.com/photo/31961165/) — bosma yozuvsiz qismi kesib olingan; `joggers-grey-v2`: oldingi kulrang jogger |
| `shorts` | [pexels.com/photo/30710089](https://www.pexels.com/photo/30710089/) — `shorts-beige-v2`: bej shortikning cho'ntak qismi kesib olingan |
| `sneakers-street-white` | [pexels.com/photo/28939071](https://www.pexels.com/photo/28939071/) |
| `shoes-classic-black` | [pexels.com/photo/15557047](https://www.pexels.com/photo/15557047/) — ichki tagcharmdagi yozuv o'chirilgan |
| `shoes-classic-brown` | [pexels.com/photo/298863](https://www.pexels.com/photo/298863/) |
| `cap-beige` | [pexels.com/photo/18978986](https://www.pexels.com/photo/18978986/) — yozuv o'chirilgan |
| `belt-black` | [pexels.com/photo/10340815](https://www.pexels.com/photo/10340815/) |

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
