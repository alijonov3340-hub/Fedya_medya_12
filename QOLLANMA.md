# Alif Market — egasi uchun qo'llanma

Dasturlash bilish shart emas. Hamma ishlar Telegram va brauzer orqali qilinadi.

**Ilovangiz manzili:** https://alif-market-rho.vercel.app
**Botingiz:** [@Aylankiyim_bot](https://t.me/Aylankiyim_bot)

Ilova Vercel'ga joylangan va bot unga **avtomatik ulangan**: webhook, chap pastdagi **"Do'kon"** tugmasi,
buyruqlar (`/start`, `/orders`, `/help`) va bot tavsifi allaqachon sozlangan.
Sizga faqat 1–3-qadamlarni bir marta qilish qoldi.

---

## 1-qadam. Botni tekshirish (1 daqiqa)

1. Telegram'da **t.me/Aylankiyim_bot** ni oching va **Start** (yoki `/start`) ni bosing.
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
2. **@Aylankiyim_bot** ni tanlang.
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
1. **Sozlamalar** — telefon raqam, ish vaqti, manzil, Instagram/Telegram, yetkazib berish narxlari
   (Peshku tumani bo'ylab — kuryer va viloyatlarga — pochta: "Kelishiladi", "Belgilangan" summa yoki "Bepul"),
   katta xaridda bepul yetkazish. Oxirida **Saqlash**.
2. **Mahsulotlar** — do'konda namuna uchun 18 ta mahsulot bor. Ularni o'zingiznikiga almashtiring:
   mahsulotni bosing → rasm qo'shing (telefon galereyasidan), nom, narx, o'lchamlar, ranglar → **Saqlash**.
   Keraksizini **⋯** → **Yashirish** yoki **O'chirish** qiling. Yangisi uchun — **"Yangi mahsulot"**.
   - *Chegirma:* "Chegirmadan oldingi narx" ga eski narxni yozing — do'konda eski narx chizilgan holda ko'rinadi.
   - *Tugagan mahsulot:* **⋯** → **"Tugadi deb belgilash"**.
3. **Bannerlar** — bosh sahifadagi katta reklama kartalari (matn, rasm, rang, bosilganda nima ochilishi).
4. **Kategoriyalar** — tartibini strelkalar bilan o'zgartirish, yangisini qo'shish.
5. **Promo-kodlar** — masalan `QISH20` → 20% chegirma. Mijoz kodni savatda kiritadi.
   Muddat, eng kam summa va necha marta ishlatilishini belgilash mumkin.

---

## Buyurtmalar bilan ishlash

1. Mijoz buyurtma bersa, bot sizga darhol **"🛍 Yangi buyurtma"** xabarini yuboradi
   (mahsulotlar, mijoz ismi, telefon, manzil).
2. Admin panel → **Buyurtmalar** → buyurtmani oching (yoki bot xabaridagi **"⚙️ Panelda ochish"** tugmasini bosing):
   - **Qo'ng'iroq** — mijozga qo'ng'iroq qilish;
   - pastdagi katta tugma holatni o'zgartiradi: **Qabul qilish** → **Yo'lga chiqarish** → **Yetkazildi**;
   - har o'zgarishda **mijozga Telegram orqali xabar boradi** (SMS ham — pastdagi «SMS xabarlar» bo'limiga qarang);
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

## Onlayn to'lovni ulash (Click / Payme)

Hozir faqat **naqd to'lov** (qabul qilganda) yoqilgan. Onlayn to'lov Telegram ichida, karta orqali bo'ladi,
pul to'g'ridan-to'g'ri Click/Payme hisobingizga tushadi.

1. **@BotFather** → `/mybots` → **@Aylankiyim_bot** → **Payments**.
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

## SMS xabarlar (Eskiz.uz)

Buyurtma qabul qilinganda mijozning telefon raqamiga SMS boradi. SMS **Eskiz.uz** orqali yuboriladi —
hisob va balans sizniki bo'ladi (SMS pullik, narxini Eskiz'dan bilasiz).

1. **my.eskiz.uz** saytida ro'yxatdan o'ting.
2. Eskiz bilan **shartnoma** tuzing va **balansni to'ldiring**. Shartnomagacha (test rejimida) Eskiz odatda faqat
   o'zining test matnini («Bu Eskiz dan test») yuboradi — aniq shartlarni Eskiz'dan so'rang.
3. **SMS matni tasdiqlanishi kerak.** O'zbekistonda SMS matni oldindan tekshiriladi (moderatsiya), Eskiz
   faqat tasdiqlangan matnni yuboradi:
   - Admin panel → **SMS xabarlar** → **«SMS matni»** — matnni ko'ring yoki o'zgartiring
     (pastida mijoz telefonida qanday ko'rinishi va necha SMS bo'lishi yoziladi);
   - **"Eskiz'ga yuborish"** tugmasi (hisob ulangandan keyin) yoki **"Nusxalash"** → Eskiz kabinetidagi
     **SMS shablonlar** bo'limiga qo'ying;
   - tasdiqlanganini **«Eskiz'dagi shablonlar»** ro'yxatida ko'rasiz (**Tasdiqlangan** belgisi).
   - Maslahat: tayyor matn har buyurtmada bir xil (do'kon nomi va telefoni bilan) — shuning uchun bir marta tasdiqlatish yetarli.
     `{raqam}`, `{summa}`, `{ism}` kabi o'zgaruvchilarni qo'shsangiz, har SMS matni boshqacha bo'ladi —
     buni Eskiz bilan alohida kelishish kerak.
4. Admin panel → **SMS xabarlar** → **«Eskiz hisobi»**: Eskiz **email** va **parolingizni** (yoki Eskiz kabinetidagi
   **API kalitini**) **o'zingiz** kiriting → **"Tekshirish va saqlash"**. Parol saqlangach panelda ko'rinmaydi.
   > ⚠️ Eskiz parolini hech kimga — **Claude'ga ham** — chatda yubormang. Faqat shu yerga o'zingiz kiriting.
5. **«Sinov SMS»** — o'z raqamingizni yozing va **"Shu matn bilan"** ni bosing: SMS telefoningizga kelishi kerak.
   Xato bo'lsa, Eskiz'ning javobi aynan ko'rsatiladi (masalan, matn tasdiqlanmagan yoki balans yetmaydi).
6. **"SMS yuborishni yoqish"** ni yoqing va **qachon** yuborilishini tanlang:
   - **Admin qabul qilganda** (tavsiya) — siz buyurtmada **"Qabul qilish"** ni bosganingizda;
   - **Buyurtma berilganda** — mijoz buyurtma bergan zahoti (onlayn to'lovda — to'langach).
   Oxirida **Saqlash**.

Har buyurtma sahifasida (Mijoz bo'limida) SMS holati ko'rinadi: **yuborildi / yetkazildi** yoki xato sababi,
kerak bo'lsa **"Qayta yuborish"**. SMS yuborilmasa, bot sizga ham xabar beradi.
Faqat O'zbekiston raqamlariga (+998) SMS yuboriladi.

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

**Mijozga SMS bormayapti.**
Admin panel → buyurtmani oching → **Mijoz** bo'limida SMS qatorida sabab yoziladi. Ko'p uchraydigan sabablar:
matn Eskiz'da tasdiqlanmagan (SMS matni Eskiz'dagi tasdiqlangan shablon bilan **harfma-harf** bir xil bo'lishi kerak),
balans tugagan yoki shartnoma hali tuzilmagan. **SMS xabarlar** bo'limida balans va shablonlar holatini ko'ring,
**«Sinov SMS»** bilan tekshiring.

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
