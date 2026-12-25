# Alif Market — egasi uchun qo'llanma

Dasturlash bilish shart emas. Hamma ishlar Telegram va brauzer orqali qilinadi.

**Ilovangiz manzili (sayt ham shu):** https://alif-market-rho.vercel.app
**Botingiz:** [@AlifMarketUz_bot](https://t.me/AlifMarketUz_bot)
(Eski bot @Aylankiyim_bot endi ishlatilmaydi — uni **o'chirmang**. Unga kim yozsa, u o'zi "do'kon yangi botga ko'chdi"
deb javob beradi va yangi botga havola yuboradi. Buning uchun eski botning tokeni Boshqaruv paneli → **Bot** → **Eski bot**
maydoniga qo'yiladi: @BotFather → `/mybots` → @Aylankiyim_bot → **API Token** → nusxalang → maydonga qo'yib **Saqlash**.)

Do'kon ikki joyda ishlaydi: **Telegram'da** (bot orqali) va **oddiy sayt** sifatida — Google, Chrome yoki
istalgan brauzerda (pastda: «Saytdan buyurtma»). Ikkala joydan kelgan buyurtma ham sizga botga keladi.

Ilova Vercel'ga joylangan va bot unga **avtomatik ulangan**: webhook, chap pastdagi **"Do'kon"** tugmasi,
buyruqlar (`/start`, `/orders`, `/help`) va bot tavsifi allaqachon sozlangan.
Sizga faqat 1–3-qadamlarni bir marta qilish qoldi.

---

## 1-qadam. Botni tekshirish (1 daqiqa)

1. Telegram'da **t.me/AlifMarketUz_bot** ni oching va **Start** (yoki `/start`) ni bosing.
2. Bot salomlashadi va **"Do'konni ochish"** tugmasini yuboradi. Uni bosing — do'kon ochiladi.
3. Chap pastda **"Do'kon"** tugmasi ham bor — u ham do'konni ochadi.

> **Bot javob bermasa:** brauzerda **https://alif-market-rho.vercel.app/api/setup** ni oching.
> Bu sahifa botni qaytadan ulaydi va hammasi joyidaligini ko'rsatadi (✅ belgilar).
> Tokenni hech qayerga yozish shart emas.

---

## 2-qadam. "Ochish" tugmasini yoqish — Asosiy Mini App (2 daqiqa, tavsiya etiladi)

Shunda bot profilida katta **"Ochish / Open"** tugmasi chiqadi va ulashilgan mahsulot havolalari
to'g'ridan-to'g'ri ilovada ochiladi. Buni faqat siz qila olasiz:

1. Telegram'da **@BotFather** ni oching va `/mybots` deb yozing.
2. **@AlifMarketUz_bot** ni tanlang.
3. **Bot Settings** → **Configure Mini App** → **Enable Mini App** ni bosing.
4. BotFather manzil so'raydi. Shuni yuboring:
   ```
   https://alif-market-rho.vercel.app
   ```
5. Tayyor. Tekshirish: botning profilini oching — "Ochish" tugmasi paydo bo'ladi.

---

## 3-qadam. Admin panelga kirish

Admin panel ilovaning ichida. Uni faqat adminlar ko'radi (siz — asosiy adminsiz).

- Do'konni oching → pastdagi **Profil** → **"Boshqaruv paneli"** kartasini bosing.
- Yoki botga `/admin` deb yozing va tugmani bosing.

**Birinchi qilinadigan ishlar:**
1. **Sozlamalar** — do'kon shiori (hozir: "Hamma narsa bor onlayn bozor" — bot salomlashuvida, bot tavsifida va ilova
   tepasida chiqadi; o'zgartirsangiz, bot tavsifi ham o'zi yangilanadi), "Do'kon haqida" matni,
   (botning salomlashuvida yetkazish va to'lov haqida qatorlar yo'q — ular buyurtma berishda ko'rinadi)
   telefon raqam, ish vaqti, manzil, Instagram/Telegram, yetkazib berish narxlari
   (Peshku tumani bo'ylab — kuryer va viloyatlarga — pochta: "Kelishiladi", "Belgilangan" summa yoki "Bepul"),
   katta xaridda bepul yetkazish. Oxirida **Saqlash**.
2. **Mahsulotlar** — do'konda namuna uchun 18 ta mahsulot bor. Ularni o'zingiznikiga almashtiring:
   mahsulotni bosing → rasm qo'shing (telefon galereyasidan), nom, narx, bo'lim, o'lchamlar va ranglar (kiyim bo'lmasa — bo'sh qoldiring) → **Saqlash**.
   Keraksizini **⋯** → **Yashirish** yoki **O'chirish** qiling. Yangisi uchun — **"Yangi mahsulot"**.
   - *Chegirma:* "Chegirmadan oldingi narx" ga eski narxni yozing — do'konda eski narx chizilgan holda ko'rinadi.
   - *Tugagan mahsulot:* **⋯** → **"Tugadi deb belgilash"**.
   - *Namuna fotolar:* namuna mahsulotlarda Pexels saytidan olingan bepul rangli fotolar turibdi (tijoratda ishlatish mumkin).
     Har rang uchun alohida foto bor: mijoz rangni tanlasa, kiyim ham o'sha rangda ko'rinadi. Asl fotodan boshqa ranglar
     kompyuterda bo'yalgan, shuning uchun bu — faqat ko'rinish uchun: haqiqiy mahsulotingiz fotosini qo'yish yaxshiroq.
     Mahsulotni bosing → **Rasmlar** → eski fotoni bosib **O'chirish**, keyin **"Rasm qo'shish"** → **Saqlash**.
     Siz yuklagan fotolar hech qachon almashtirilmaydi. Sotmaydigan namuna mahsulotni **⋯** → **Yashirish** qiling.
   - *Har rang uchun o'z fotosi (o'z mahsulotlaringizda):* har rangdagi kiyimni alohida suratga oling va hammasini
     **"Rasm qo'shish"** bilan yuklang. Keyin har bir fotoni bosing → **"Qaysi rang uchun?"** → o'sha rangni tanlang →
     **Saqlash**. Endi mijoz rangni bossa, o'sha rangdagi foto chiqadi. **"Barcha ranglar"** belgilangan foto har qanday
     rangda ko'rinadi. Birinchi fotoning rangi — mahsulot ochilganda tanlangan turadigan rang (**"Asosiy rasm qilish"**).
3. **Bannerlar** — bosh sahifadagi katta reklama kartalari (matn, rasm, rang, bosilganda nima ochilishi).
   - Do'konda bepul rasmli 3 ta banner bor: **"Yangi kelganlar"**, **"Klassik uslub"** (ko'ylaklar) va **"Aksessuarlar"**.
     Rasmlar Pexels saytidan, tijoratda bepul ishlatish mumkin. Bannerni bosib matnini o'zgartirish, o'z rasmingizni qo'yish,
     **"Faol"** tugmasi bilan o'chirib qo'yish yoki strelkalar bilan tartibini almashtirish mumkin.
     O'chirib tashlasangiz, qaytib chiqmaydi.
4. **Bo'limlar** — Uzum Market kabi daraxt: **Kiyim › Erkaklar kiyimi › Futbolkalar**. Do'konda tayyor 17 ta katta bo'lim
   (Elektronika, Maishiy texnika, Kiyim, Poyabzallar, Aksessuarlar, Go'zallik, Salomatlik, Uy-ro'zg'or, Qurilish,
   Avto, Bolalar, Xobbi, Sport, Oziq-ovqat, Maishiy kimyo, Mebel, Uy hayvonlari) va 80 dan ortiq ichki bo'lim bor.
   - *Mijoz faqat mahsuloti bor bo'limlarni ko'radi.* Bo'sh bo'limlar yashirin turadi — biror bo'limga mahsulot
     qo'shsangiz, u (va uning ota bo'limlari) o'zi chiqadi. Shuning uchun keraksiz bo'limlarni o'chirish shart emas.
   - *Mahsulotni bo'limga qo'yish:* Mahsulotlar → mahsulotni bosing → **Bo'lim** → ro'yxatdan tanlang
     (yuqoridagi qidiruvga "telefon", "idish" kabi so'z yozsangiz, tezroq topiladi) → **Saqlash**.
   - *Yangi bo'lim:* bo'limni bosing → **"Ichki bo'lim qo'shish"** (masalan, Smartfonlar ichida "Samsung"). Butunlay yangi
     katta bo'lim uchun pastdagi **"Yuqori bo'lim qo'shish"**.
   - *Bo'limni boshqa joyga ko'chirish:* bo'limni bosing → **"Qaysi bo'lim ichida"** → yangi ota bo'limni tanlang → **Saqlash**.
   - *Belgi va rasm:* bo'limni bosing → **Belgi** (tayyor belgilardan biri) yoki **Rasm** (o'z rasmingiz) → **Saqlash**.
   - *Tartib:* strelkalar bilan (bir xil darajadagi bo'limlar orasida). *Yashirish:* **"Faol"** tugmasini o'chiring —
     bo'lim ichidagi hamma narsa ham yashirinadi.
   - *O'chirish:* faqat ichida mahsulot va ichki bo'lim qolmagan bo'limni o'chirish mumkin (avval ularni boshqa joyga ko'chiring).
   - *O'lcham va rang ixtiyoriy:* telefon, idish, kitob kabi tovarlarda o'lcham va rangni bo'sh qoldiring — mijoz
     "Savatga qo'shish" ni darhol bosadi.
5. **Sharhlar** — mijozlar mahsulotlarga qo'ygan baholar (1–5 ★) va fikrlari.
   - *Kim yozadi:* faqat buyurtmasi yetkazilgan mijoz. Mijoz "Buyurtmani oldim" ni bosgach, bot undan **"⭐ Baho qo'yish"** ni
     so'raydi. Saytdan buyurtma bergan mijoz esa "Buyurtmalarim" ichida baho qo'yadi.
   - *Qayerda ko'rinadi:* mahsulot kartochkasida (★ 4,8 · 12 sharh) va mahsulot sahifasining pastida ("Sharhlar").
     Mijozning familiyasi qisqartiriladi (Aziz V.), telefoni hech qachon ko'rinmaydi. Mijoz xohlasa, ismini yashiradi ("Xaridor").
   - *Yangi sharh* kelganda bot sizga xabar yuboradi. Past baho (1–2 ★) ⚠️ belgisi bilan keladi.
   - *Javob yozish:* Admin panel → **Sharhlar** → **"Javob yozish"** → **Saqlash**. Javob sharh ostida "Do'kon javobi" bo'lib
     chiqadi va mijozga botdan ham boradi. Yomon baholarga xushmuomala javob yozish — boshqa xaridorlarga ishonch beradi.
   - *Yashirish:* haqoratli yoki reklama sharhni **"Yashirish"** bilan yoping — u mijozlarga ko'rinmaydi va bahoga kirmaydi.
     Kerak bo'lsa **"Ko'rsatish"** bilan qaytarasiz. 🗑 — butunlay o'chirish.
   - Bosh sahifadagi **Sharhlar** plitkasida qizil raqam — javob yozilmagan sharhlar soni.
6. **Promo-kodlar** — masalan `QISH20` → 20% chegirma. Mijoz kodni savatda kiritadi.
   Muddat, eng kam summa va necha marta ishlatilishini belgilash mumkin.
7. **Telegram kanal** — mahsulotni bir tugma bilan do'kon kanaliga joylash (reklama).
   - *Kanalni ulash (bir marta):* kanal → **Sozlamalar** → **Administratorlar** → **Admin qo'shish** → **@AlifMarketUz_bot**
     («Xabar joylash» ruxsati yoqilgan bo'lsin). Keyin Admin panel → **Telegram kanal** → kanal manzilini yozing
     (masalan `@alifmarket_uz`) → **Ulash**. Kanal yopiq bo'lsa (manzili yo'q) — kanaldagi istalgan postni botga forward qiling.
     Botni kanalga endi admin qilsangiz, kanal o'zi ulanadi va bot sizga "✅ kanali do'konga ulandi" deb yozadi.
   - *Kanal tavsifi va logosi:* bot ulangan kanalga **bir marta** o'zi qo'yadi (do'kon logosi va "Hamma narsa bor onlayn bozor"
     tavsifi). Buning uchun botda **«Kanal ma'lumotlarini o'zgartirish»** ruxsati yoqilgan bo'lishi kerak. Keyin tavsif yoki
     rasmni o'zingiz Telegram'da o'zgartirsangiz — bot unga boshqa tegmaydi.
   - *Post joylash:* **Mahsulotlar** → mahsulot yonidagi **⋯** → **"Telegram kanalga joylash"** (yoki mahsulot sahifasining
     pastidagi tugma, yoki **Telegram kanal** → **Mahsulot tanlash**). Oynada tilni (o'zbekcha/ruscha/inglizcha) va rasmni tanlang,
     matnni xohlasangiz o'zgartiring: `*so'z*` — **qalin**, `~so'z~` — ~~ustidan chizilgan~~ (eski narx uchun).
     "Kanalda shunday ko'rinadi" qismida post qanday chiqishini ko'rasiz. **Joylash** ni bosing.
   - Post ostida **"🛍 Buyurtma berish"** tugmasi bo'ladi — mijoz bossa, shu mahsulot ochiladi.
     Asosiy Mini App yoqilgan bo'lsa (2-qadam), do'kon to'g'ridan-to'g'ri ochiladi.
   - *Joylangan postlar* ro'yxatida 🗗 — kanalda ko'rish, 🗑 — kanaldan o'chirish. Telegram eski postni o'chirishga ruxsat
     bermasa, uni kanalda qo'lda o'chirasiz.
   - Bot kanaldan chiqarilsa yoki ruxsati olinsa, bot sizga ogohlantirish yuboradi.
8. **Excel orqali yuklash** — ko'p mahsulotni birdan qo'shish yoki narxlarni o'zgartirish.
   - **Mahsulotlar** → yuqoridagi **Excel** → **"Mahsulotlarni yuklab olish"**. Bot sizga Excel fayl yuboradi: har qator — bitta
     mahsulot (nomi, bo'limi, narxi, o'lchamlari, ranglari, rasm havolalari...). Yangi do'kon uchun **"Bo'sh shablon"** ni oling.
   - Faylni Excel yoki Google Sheets'da oching: narxlarni o'zgartiring, pastiga yangi mahsulotlar yozing.
     **ID** ustuniga tegmang — u mahsulotni taniydi. Yangi mahsulotda ID bo'sh qoladi.
   - Bo'lim — to'liq yo'li bilan: `Kiyim › Erkaklar kiyimi › Futbolkalar` (ro'yxati faylning «Bo'limlar» varag'ida).
     Yo'q bo'lim yozsangiz (masalan `Elektronika › Telefonlar`), u o'zi yaratiladi.
   - Ranglar vergul bilan: `Qora, Oq, Bej`. Ro'yxatda yo'q rang — kodi bilan: `Mint #9fe2bf`.
     Rasmlar — `https://` bilan boshlanadigan rasm havolasi; rasmni keyin ilovada ham qo'shish mumkin.
   - Tayyor faylni **botga yuboring** → **"📥 Ko'rib chiqish va yuklash"** tugmasi chiqadi (yoki Excel sahifasida **"Fayl tanlash"**).
     Ilova nechta mahsulot qo'shilishi, qaysilari o'zgarishi va qaysi qatorlarda xato borligini ko'rsatadi.
     **"… ta mahsulotni saqlash"** ni bosmaguningizcha hech narsa o'zgarmaydi.
   - Fayldan qator o'chirsangiz, mahsulot do'kondan o'chmaydi (o'chirish — faqat ilovada).
9. **Aksiyalar** — muddatli chegirma: belgilangan vaqtda narx o'zi tushadi, tugagach o'zi qaytadi.
   - Admin panel → **Aksiyalar** → **"Aksiya qo'shish"**. Nomini yozing (masalan «Yangi yil chegirmasi»), chegirmani tanlang
     (−10% … −50% yoki o'zingiz yozasiz), **muddatini** belgilang: «1 hafta», «1 oy» tugmalari yoki aniq sana va soat
     (Toshkent vaqti). Boshlanishini bo'sh qoldirsangiz — darhol boshlanadi.
   - **Mahsulotlar:** **"Mahsulot tanlash"** (qidirib, belgilab) yoki **"Butun bo'lim"** (masalan, butun «Ustki kiyim» —
     keyin qo'shilgan mahsulotlar ham avtomatik kiradi).
   - Aksiya vaqtida mijoz eski narxni chizilgan holda, yangi narxni va **"Tugashiga: 2 kun 04:12:33"** hisoblagichini ko'radi.
     Bosh sahifada aksiya kartasi va mahsulotlari chiqadi. Buyurtma ham, bot ham, Telegram kanal posti ham chegirmali narxni oladi.
   - Bir mahsulot ikki aksiyada bo'lsa — kattaroq chegirma amal qiladi. **"Chegirmasiz"** tanlasangiz, narx o'zgarmaydi —
     shunchaki mahsulotlar to'plami bo'ladi (masalan «Bayram sovg'alari»).
   - Aksiyani to'xtatish — **"Faol"** ni o'chiring yoki aksiyani o'chiring: narxlar darhol qaytadi. Mahsulotning o'z narxiga tegilmaydi.
   - **Bannerlarga ham muddat** qo'yish mumkin (banner → «Ko'rsatish muddati»), banner bosilganda **aksiya sahifasi** ochilsin
     desangiz — «Bosilganda» → **Aksiya**.
   - Aksiyani reklama qilish: havolasi `https://alif-market-rho.vercel.app/s/<aksiya>` (saytda) yoki
     `https://t.me/AlifMarketUz_bot?start=s_<aksiya>` (botda). `<aksiya>` — aksiya nomidan hosil bo'lgan qisqa so'z.

---

## Buyurtmalar bilan ishlash

1. Mijoz buyurtma bersa, bot sizga darhol **"🛍 Yangi buyurtma"** xabarini yuboradi
   (mahsulotlar, mijoz ismi, telefon, manzil).
2. Admin panel → **Buyurtmalar** → buyurtmani oching (yoki bot xabaridagi **"⚙️ Panelda ochish"** tugmasini bosing):
   - **Qo'ng'iroq** — mijozga qo'ng'iroq qilish;
   - pastdagi katta tugma holatni o'zgartiradi: **Qabul qilish** → **Yo'lga chiqarish** → **Yetkazildi**;
   - har o'zgarishda **mijozga Telegram orqali xabar boradi**;
   - naqd to'lovda pulni olgach — **"To'landi deb belgilash"**;
   - **Ichki izoh** — o'zingiz uchun eslatma (mijoz ko'rmaydi);
   - kerak bo'lsa — **"Buyurtmani bekor qilish"**.
3. Bosh sahifada (admin panel) bugungi, 7 va 30 kunlik savdo hamda eng ko'p sotilgan mahsulotlar ko'rinadi.

Mijoz o'z buyurtmalarini ilovadagi **Profil → Mening buyurtmalarim** yoki botdagi `/orders` orqali kuzatadi.

### Yetkazib beruvchi (kuryer) ma'lumoti
- **"Yo'lga chiqarish"** ni bosganingizda oyna ochiladi: yetkazib beruvchining **ismi**, **telefon raqami**
  va **izoh** (masalan, mashina rangi va raqami, qachon yetib borishi) yoziladi → **"Yo'lga chiqarish"**.
- Mijoz bu ma'lumotni ilovada (qo'ng'iroq tugmasi bilan) va Telegram xabarida ko'radi.
- Oldin yozilgan yetkazib beruvchilar **"Oldingilar"** ro'yxatida turadi — bir bosishda tanlanadi
  (keraksizini **×** bilan o'chirasiz).
- Shoshilinch bo'lsa — **"Ma'lumotsiz yo'lga chiqarish"**. Keyin buyurtma sahifasidagi
  **«Yetkazib beruvchi» → "O'zgartirish"** orqali qo'shasiz yoki almashtirasiz
  ("Mijozga yuborish" yoqilgan bo'lsa, mijozga yangi ma'lumot boradi).

### Mijoz buyurtmani olganini tasdiqlaydi
- Buyurtma yo'lga chiqqach, mijozga bot xabarida **"✅ Buyurtmani oldim"** tugmasi keladi
  (ilovadagi buyurtma sahifasida ham bor). Mijoz bossa — buyurtma o'zi **"Yetkazildi"** bo'ladi
  va sizga **"🤝 mijoz buyurtmani olganini tasdiqladi"** xabari keladi.
- Siz o'zingiz **"Yetkazildi"** ni bossangiz, mijozdan so'raladi: **"Buyurtmani oldingizmi?" — "Ha, oldim" / "Olmadim"**.
- Mijoz **"Olmadim"** desa — sizga darhol **⚠️ ogohlantirish** keladi, admin panel bosh sahifasida qizil
  **"Mijoz buyurtmani olmaganini aytdi"** kartasi chiqadi (Buyurtmalar → **"Muammoli"** filtri).
  Mijoz bilan bog'laning, masala hal bo'lgach buyurtma sahifasida **"Hal qilindi"** ni bosing.
- Ro'yxatda tasdiqlangan buyurtmalar yashil **"Mijoz qabul qilganini tasdiqladi"** belgisi bilan ko'rinadi.

---

## Saytdan buyurtma (Google, Chrome va boshqa brauzerlar)

Do'kon oddiy sayt sifatida ham ochiladi: **https://alif-market-rho.vercel.app** — Telegram shart emas.
Bu havolani Instagram, Facebook, WhatsApp'ga qo'yishingiz yoki xaridorga yuborishingiz mumkin.

- Xaridor saytda mahsulot tanlaydi, savatga qo'shadi va **ismi, telefoni, manzili** bilan buyurtma beradi.
- Saytda to'lov faqat **naqd** (qabul qilganda). Click / Payme orqali onlayn to'lov faqat Telegram ilovasida ishlaydi.
- **Buyurtma cheki sizga botga keladi** — Telegram'dagi buyurtmalar kabi **"🛍 Yangi buyurtma"** xabari.
  Saytdan kelganida xabarda **"🌐 sayt"** belgisi turadi. Qabul qilish, yo'lga chiqarish va boshqa tugmalar bir xil ishlaydi.
- Saytdagi xaridorning Telegram'i bo'lmasligi mumkin, shuning uchun xabarda "Mijozga yozish" tugmasi bo'lmaydi —
  xaridorga **telefon orqali** bog'laning (raqam xabarda yozilgan).
- Buyurtmadan keyin xaridorga **"Chekni Telegram'da oling"** tugmasi chiqadi. Bossa, bot unga chekni yuboradi,
  keyingi xabarlar ("tasdiqlandi", "yo'lga chiqdi", "oldingizmi?") ham unga botda keladi.
  Sizning buyurtma xabaringizda esa uning Telegram nomi paydo bo'ladi va "Mijozga yozish" tugmasi qaytadi.
- Xaridor o'z buyurtmalarini saytdagi **"Buyurtmalarim"** bo'limida ko'radi (shu telefon/brauzerda saqlanadi)
  va u yerda **"Buyurtmani oldim / Olmadim"** ni ham bosa oladi.
- Soxta buyurtmalardan himoya: bitta brauzerdan soatiga 5 ta, bitta internet manzildan 10 ta,
  saytdan jami soatiga 60 tagacha buyurtma qabul qilinadi.

### Kompyuterda ochilganda

Do'kon kompyuterda (sayt sifatida yoki Telegram Desktop'da) **katta ekranga moslashib** ochiladi:
tepada menyu (Katalog, qidiruv, Sevimli, Savat, Profil), bir qatorda 4–5 ta mahsulot, mahsulot sahifasida
chapda katta rasm, o'ngda narx va "Savatga qo'shish". Savat va buyurtma berish ham ikki ustunli.
Telegram Desktop'da bot do'konni o'zi **butun ekranda** ochadi (kichik oynani Telegram'ning tepasidagi
tugma bilan qaytarish mumkin). Telefonda hammasi avvalgidek.

Yetkazib berish va to'lov haqidagi ma'lumot (Peshku — kuryer, viloyatlarga — pochta, naqd to'lov) do'konda
hech qayerda alohida yozilmaydi — faqat buyurtma berishda xaridor manzil turini tanlaydi.

### Instagram, WhatsApp, Telegram'da mahsulot havolasi
- Mahsulot sahifasida **ulashish** tugmasi → **"Havolani nusxalash"**. Saytda havola shunday bo'ladi:
  `https://alif-market-rho.vercel.app/p/<mahsulot>`. Uni Instagram (bio, story'dagi "Havola" stikeri), WhatsApp yoki Facebook'ga
  qo'ysangiz, havola ostida **mahsulot rasmi, nomi va narxi** chiqadi; bosilsa — shu mahsulot sahifasi ochiladi va xaridor
  saytdan buyurtma beradi. Aksiya havolasi: `/s/<aksiya>`.

### Google'da chiqishi
- Saytga Google uchun nom, tavsif va mahsulotlar ro'yxati qo'shilgan
  (**https://alif-market-rho.vercel.app/sitemap.xml**). Havola ulashilganda do'kon rasmi chiqadi.
- Har mahsulotning o'z sahifasi bor (`/p/<mahsulot>`): Google uchun narx, mavjudligi va baho ham yozilgan —
  qidiruvda narx va yulduzchalar bilan chiqishi mumkin.
- **Google Shopping (bepul):** Google Merchant Center'da (merchants.google.com) do'kon qo'shib, «Mahsulotlar» →
  «Lenta qo'shish» → «Rejalashtirilgan yuklab olish» ga `https://alif-market-rho.vercel.app/google-feed.xml` ni yozsangiz,
  mahsulotlaringiz Google'ning «Xaridlar» bo'limida chiqadi (narx va chegirmalar o'zi yangilanadi).
- Google'da sayt nomi **"Alif Market"** bo'lib chiqishi uchun maxsus belgi qo'shilgan (logotip va Telegram havolalari bilan).
  Diqqat: "Alif" nomi bilan katta kompaniya (Alif bank, Alif Shop) bor, shuning uchun "Alif market" deb qidirilganda
  ular ham chiqadi. Do'koningizni aniqroq topish uchun xaridorlar **"Alif Market onlayn bozor"** yoki **"AlifMarketUz"** deb qidirishi mumkin.
- **Bing va Yandex**ga sahifalar ro'yxati o'zi yuboriladi (yangi mahsulot qo'shilganda ham, ko'pi bilan 6 soatda bir marta).
  Holatini `https://alif-market-rho.vercel.app/api/setup` sahifasidagi «Qidiruv tizimlari» qatorida ko'rasiz.
- Kompyuterda bir marta ochilgandan keyin Chrome manzil qatoriga **"alif"** deb yozishning o'zi yetadi — Chrome saytni eslab qoladi
  va o'zi taklif qiladi. Qulaylik uchun saytni **xatcho'pga** (☆ tugmasi) qo'shib qo'ying.
- Google yangi saytni odatda **bir necha kundan bir necha haftagacha** topadi. Tezlashtirish uchun:
  1. Sayt havolasini Instagram profilingizga, Telegram kanalingizga va boshqa sahifalaringizga qo'ying.
  2. (Ixtiyoriy) **Google Search Console** (search.google.com/search-console) → **"URL prefiksi"** →
     `https://alif-market-rho.vercel.app` → tasdiqlash usuli **"HTML teg"** → berilgan kodni Claude'ga yuboring,
     u saytga qo'shadi. Tasdiqlangach, **"Sitemaplar"** bo'limida `sitemap.xml` deb yozib yuboring.
  3. Do'koningiz Google Xaritalarda bo'lsa (Google Biznes profili), u yerga ham sayt havolasini qo'ying.

---

## Onlayn to'lovni ulash (Click / Payme)

Hozir faqat **naqd to'lov** (qabul qilganda) yoqilgan. Onlayn to'lov Telegram ichida, karta orqali bo'ladi,
pul to'g'ridan-to'g'ri Click/Payme hisobingizga tushadi.

1. **@BotFather** → `/mybots` → **@AlifMarketUz_bot** → **Payments**.
2. **Click** yoki **Payme** ni tanlang. BotFather sizni to'lov tizimining botiga yo'naltiradi:
   - avval **Test** rejimini ulang — sinov tokeni beriladi (`123456789:TEST:...` ko'rinishida);
   - haqiqiy pul qabul qilish uchun **Live** rejim kerak — buning uchun Click/Payme bilan shartnoma
     (merchant hisob) talab qilinadi; ularning boti nima qilishni aytib boradi.
3. BotFather bergan tokenni nusxalang.
4. Admin panel → **To'lov** → **"To'lov tokeni"** maydoniga qo'ying → **"Tokenni tekshirish va saqlash"**.
5. **"Onlayn to'lovni yoqish"** ni yoqing. Endi mijozlar buyurtma berishda "Click / Payme" ni tanlay oladi.
   To'langan buyurtma avtomatik **"To'langan"** bo'ladi.
6. Test tokeni bilan sinab ko'ring (haqiqiy pul yechilmaydi). Keyin Live tokenni olib, xuddi shu joyga qo'ying.

> Naqd to'lovni o'chirib, faqat onlayn qoldirish ham mumkin (To'lov bo'limida).

---

## Yangi admin qo'shish (masalan, sotuvchi)

1. Admin panel → **Adminlar** → **"Admin qo'shish"**.
2. Taklif havolasi chiqadi → **"Telegram orqali yuborish"** yoki **"Nusxalash"**.
3. Yangi admin havolani ochib, botda **Start** ni bossa — admin bo'ladi: buyurtma xabarlarini oladi va panelga kira oladi.
   - Havola **48 soat** amal qiladi va **faqat bir marta** ishlaydi.
4. Adminni o'chirish: shu ro'yxatda uning yonidagi o'chirish tugmasi.

---

## Ko'p beriladigan savollar

**Buyurtma xabari kelmayapti.**
Avval botga `/start` yozganingizni tekshiring (bot sizga yoza olishi uchun). Keyin
**https://alif-market-rho.vercel.app/api/setup** ni oching — hamma qatorda ✅ bo'lishi kerak.
Asosiy admin ID si Vercel → loyiha `alif-market` → **Settings** → **Environment Variables** → `ADMIN_CHAT_ID` da turadi.
Telegram ID'ingizni bilish uchun botga `/id` yozing. O'zgartirsangiz: **Deployments** → oxirgi deploy → **⋯** → **Redeploy**.

**Saytdan kelgan buyurtmani qanday ajrataman?**
Bot xabarida **"🌐 sayt"** belgisi va **"Saytdan berilgan"** qatori bo'ladi. Xaridor chekni Telegram'da olsa,
o'sha qatorda uning Telegram nomi chiqadi. Admin panelda ham buyurtma oddiy buyurtmalar qatorida turadi.

**Bosh sahifadagi "Tasodifiy topilma" nima?**
Mijozlar uchun o'yin: "Aylantirish" bosilsa, mahsulot rasmlari ruletka kabi aylanib, bittasida to'xtaydi —
"Siz uchun topildi". U faqat sotuvda bor mahsulotlardan tanlaydi, chegirma yoki sovg'a va'da qilmaydi. Sozlash shart emas.

**Mahsulot, narx, rasm, banner, telefon raqamni qanday o'zgartiraman?**
Hammasi admin panelda (3-qadam). Kod o'zgartirish shart emas. O'zgarish darhol do'konda ko'rinadi.

**Rasm yuklanmayapti.**
Rasm yuklanmasa, rasmlar ostida qizil qutida sababi yoziladi (oxirida qisqa kod, masalan `kod: heic`).
- **HEIC** — rasm iPhone formatida va telefon uni ocha olmadi: rasmni skrinshot qilib yuklang.
- **Internet sekin / aloqa yo'q** — internetni tekshirib, qayta urinib ko'ring (ilova o'zi ham bir marta qayta urinadi).
- **Xotira yetmadi** — ilovani yopib, qayta oching.
Bo'lmasa, o'sha qizil xabarni skrinshot qilib Claude'ga yuboring. Oxirgi xatolar
**https://alif-market-rho.vercel.app/api/setup** sahifasidagi «Rasm yuklash» qatorida ham ko'rinadi.

**Ma'lumotlar qayerda saqlanadi?**
Mahsulotlar, buyurtmalar va sozlamalar — Neon ma'lumotlar bazasida, rasmlar — Vercel Blob'da.
Ikkalasi ham Vercel → loyiha → **Storage** bo'limida ko'rinadi. Bepul tarif kichik do'kon uchun yetarli.

**Bot tokeni begona qo'lga tushdi.**
1. @BotFather → `/mybots` → bot → **API Token** → **Revoke current token** — yangi token oling.
2. Vercel → loyiha `alif-market` → **Settings** → **Environment Variables** → `BOT_TOKEN` → **Edit** → yangi tokenni qo'ying → **Save**.
3. **Deployments** → oxirgi deploy → **⋯** → **Redeploy**.
4. **https://alif-market-rho.vercel.app/api/setup** ni oching — bot yangi token bilan qayta ulanadi.
   Onlayn to'lov ulangan bo'lsa, to'lov tokenini ham BotFather'dan qayta olib, admin panelga kiriting.

**Ilova dizayni yoki imkoniyatlarini o'zgartirmoqchiman.**
Claude'ga nima kerakligini yozing. U kodni o'zgartirib, qayta deploy qiladi.
GitHub'dagi production branch'ga (`code/clever-ramanujan-087kpc`) tushgan har o'zgarish ham Vercel'da avtomatik chiqadi.
