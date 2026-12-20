# Alif Market — ishga tushirish bo'yicha qo'llanma

Dasturlash bilish shart emas. Hammasi brauzer va Telegram orqali qilinadi, taxminan 10 daqiqa ketadi.

Sizga kerak bo'ladi:
- **Bot tokeni**: @BotFather bergan uzun kod (`9194…:AAH…`);
- **Telegram ID'ingiz**: raqam (Claude chatda yozib bergan; yoki botga `/id` yozing). Buyurtmalar shu raqamga keladi;
- GitHub akkaunti: kod shu yerda turibdi (`Fedya_medya_12` repozitoriysi).

---

## 1-qadam. Ilovani Vercel'ga chiqarish

1. **vercel.com** saytini oching va **Sign Up** (yoki **Log In**) ni bosing → **Continue with GitHub**.
   Bepul **Hobby** tarifini tanlang.
2. Kirgach, yuqori o'ng burchakdagi **Add New…** → **Project** ni bosing.
3. **Import Git Repository** ro'yxatida `Fedya_medya_12` ni toping va yonidagi **Import** ni bosing.
   - Agar ro'yxatda bo'lmasa: **Adjust GitHub App Permissions** ni bosing va shu repozitoriyga ruxsat bering.
4. Ochilgan sahifada:
   - **Project Name** maydoniga `alif-market` deb yozing.
   - **Framework Preset**: `Vite` (o'zi tanlanadi, tegmang).
   - **Environment Variables** bo'limini oching va ikkita qator qo'shing:

     | Key (nomi) | Value (qiymati) |
     |---|---|
     | `BOT_TOKEN` | bot tokeningiz (to'liq, bo'sh joysiz) |
     | `ADMIN_CHAT_ID` | Telegram ID'ingiz (faqat raqam) |

     Har bir qatordan keyin **Add** ni bosing.
5. **Deploy** tugmasini bosing va 1–2 daqiqa kuting.
6. "Congratulations!" yozuvi chiqadi. **Continue to Dashboard** ni bosing.
   **Domains** qismida ilovangiz manzili turadi, masalan **`https://alif-market.vercel.app`**.
   Shu manzilni nusxalab oling.

> Agar `alif-market` nomi band bo'lsa, Vercel boshqa manzil beradi (masalan `alif-market-abc.vercel.app`).
> Keyingi qadamlarda **o'zingizning** manzilingizni ishlating.

---

## 2-qadam. Botni ilovaga ulash (bitta havola bilan)

Brauzerda quyidagi manzilni oching. `MANZIL` va `TOKEN` o'rniga o'zingiznikini qo'ying:

```
https://MANZIL/api/setup?token=TOKEN
```

Masalan: `https://alif-market.vercel.app/api/setup?token=9194358640:AAH...`

Sahifada **"✅ Bot ulandi"** yozuvi chiqishi kerak. Bu havola botingizda quyidagilarni avtomatik sozlaydi:
- chap pastdagi **"Do'kon"** menyu tugmasini (u ilovani ochadi);
- **/start** buyrug'iga salomlashish xabari va **"Do'konni ochish"** tugmasini;
- bot tavsifi va buyruqlar ro'yxatini.

---

## 3-qadam. Asosiy Mini App qilib belgilash (tavsiya etiladi)

Shunda bot profilida katta **"Ochish / Open"** tugmasi paydo bo'ladi.

1. Telegram'da **@BotFather** ni oching va `/mybots` deb yozing.
2. **@Aylankiyim_bot** ni tanlang.
3. **Bot Settings** → **Configure Mini App** → **Enable Mini App** ni bosing.
4. BotFather manzil so'raydi: ilova manzilingizni yuboring (masalan `https://alif-market.vercel.app`).

> Agar 2-qadam ishlamasa, menyu tugmasini qo'lda shunday ulash mumkin:
> @BotFather → `/mybots` → bot → **Bot Settings** → **Menu Button** → **Configure menu button** →
> ilova manzilini yuboring → tugma nomini yozing (`Do'kon`).

---

## 4-qadam. Tekshirish

1. Botingizni oching: **t.me/Aylankiyim_bot** → **/start**.
2. **"Do'konni ochish"** tugmasini bosing. Katalog ochiladi.
3. Biror mahsulotni savatga qo'shing → **Savat** → **Rasmiylashtirish** → formani to'ldiring → **Buyurtma berish**.
4. Bir necha soniyada bot sizga **"🛍 Yangi buyurtma"** xabarini yuboradi. Unda mahsulotlar, mijoz ma'lumotlari va manzil bo'ladi.

---

## Ko'p beriladigan savollar

**Buyurtma kelmayapti.**
Vercel → loyihangiz → **Settings** → **Environment Variables** bo'limini oching va `ADMIN_CHAT_ID` (Telegram ID'ingiz) hamda `BOT_TOKEN` to'g'ri yozilganini tekshiring.
O'zgartirgan bo'lsangiz: **Deployments** → oxirgi deploy yonidagi **⋯** → **Redeploy**.
Telegram ID'ingizni bilish uchun botga **/id** deb yozing.

**Buyurtmalar boshqa odamga (masalan, sotuvchiga) kelsin.**
U odam botga **/start**, keyin **/id** yozsin. Chiqqan raqamni `ADMIN_CHAT_ID` ga qo'ying va **Redeploy** qiling.
Guruhga kelishi uchun: botni guruhga qo'shing, guruh ID'sini (u `-100…` bilan boshlanadi) qo'ying.

**Mahsulot, narx yoki rasmni o'zgartirmoqchiman.**
Barcha mahsulotlar bitta faylda: `shared/catalog.ts`. Claude'ga "falon mahsulotni qo'sh / narxini o'zgartir" deb yozsangiz kifoya.
GitHub'ga yangi o'zgarish tushishi bilan Vercel ilovani o'zi yangilaydi.

**Bot tokeni begona qo'lga tushdi.**
@BotFather → `/mybots` → bot → **API Token** → **Revoke current token**.
Yangi tokenni Vercel'dagi `BOT_TOKEN` ga qo'ying → **Redeploy** → 2-qadamdagi havolani yangi token bilan qayta oching.
