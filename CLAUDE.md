# Alif Market — Telegram Mini App

**Loyiha nomi (Vercel):** `alif-market`
**Bot:** [@Aylankiyim_bot](https://t.me/Aylankiyim_bot)
**Til:** interfeys 3 tilda (uz / ru / en), foydalanuvchi bilan muloqot o'zbek tilida.
Egasi dasturchi emas — tushuntirishlar oddiy, qadamma-qadam bo'lsin.

## Nima bu
Erkaklar kiyimlari onlayn do'koni (Telegram Mini App): katalog, qidiruv, saralash, sevimlilar,
savat, buyurtma formasi (Toshkent — kuryer, viloyatlar — pochta), to'lov qabul qilganda (naqd).
Buyurtma `/api/order` orqali bot yordamida admin (ADMIN_CHAT_ID) ga Telegram xabar bo'lib keladi.

## Tuzilma
- `shared/catalog.ts` — **mahsulotlar, narxlar, kategoriyalar, telefon, viloyatlar** (ilova va server birga ishlatadi).
- `src/` — React + Vite frontend (`screens/`, `components/`, `i18n.ts` — tarjimalar, `lib/telegram.ts` — Telegram WebApp API).
- `api/order.ts` — buyurtmani qabul qiladi: `initData` imzosini tekshiradi, narxni serverdagi katalogdan qayta hisoblaydi, adminga yuboradi.
- `api/bot.ts` — bot webhook'i: `/start` ga salomlashish + "Do'konni ochish" tugmasi, `/id` — chat ID ni ko'rsatadi.
- `api/setup.ts` — botni bir marta ulash: `https://<manzil>/api/setup?token=<BOT_TOKEN>` (webhook, menyu tugmasi, buyruqlar, tavsif).
- `api/_lib/telegram.ts` — umumiy yordamchilar (imzo tekshiruvi, webhook secret = sha256("webhook:"+BOT_TOKEN) ning birinchi 48 belgisi).

## Muhit o'zgaruvchilari (Vercel → Project → Settings → Environment Variables, Production)
| Nomi | Qiymat |
|---|---|
| `BOT_TOKEN` | @BotFather bergan bot tokeni |
| `ADMIN_CHAT_ID` | buyurtmalar keladigan Telegram ID (egasi botga /start bosgach `getUpdates` yoki `/id` orqali olinadi) |
| `APP_URL` | (ixtiyoriy) ilova manzili; bo'lmasa so'rov host'idan olinadi |

## Lokal tekshirish
```bash
npm install
npm run build        # tsc + vite build — xatosiz o'tishi shart
npx vite preview     # brauzerda ko'rish (Telegram'dan tashqarida ilova o'z tugmasini chizadi)
```

## Deploy tartibi (production)
**A) CLI orqali (VERCEL_TOKEN bo'lsa):**
```bash
npm run build                                   # avval build xatosiz o'tsin
npx vercel link --yes --project alif-market --token "$VERCEL_TOKEN"   # faqat birinchi marta
# env o'zgaruvchilar (birinchi marta yoki o'zgarganda):
printf '%s' "$BOT_TOKEN"     | npx vercel env add BOT_TOKEN production --token "$VERCEL_TOKEN"
printf '%s' "$ADMIN_CHAT_ID" | npx vercel env add ADMIN_CHAT_ID production --token "$VERCEL_TOKEN"
# deploy:
npx vercel deploy --prod --yes --token "$VERCEL_TOKEN"
```
**B) Tokensiz (egasi o'zi qiladi):** vercel.com → Add New → Project → GitHub'dan `Fedya_medya_12` ni Import →
Project Name `alif-market` → Environment Variables: `BOT_TOKEN`, `ADMIN_CHAT_ID` → Deploy.
Keyin GitHub'dagi production branch'ga har bir push avtomatik deploy bo'ladi. Batafsil: `QOLLANMA.md`.

Deploydan keyin (manzil o'zgarsa yoki birinchi marta) botni ulash — eng osoni brauzerda
`https://<manzil>/api/setup?token=<BOT_TOKEN>` ni ochish. Yoki qo'lda:
```bash
URL=https://alif-market.vercel.app   # haqiqiy production manzil
SECRET=$(printf 'webhook:%s' "$BOT_TOKEN" | sha256sum | cut -c1-48)
curl -s "https://api.telegram.org/bot$BOT_TOKEN/setWebhook" -d url="$URL/api/bot" -d secret_token="$SECRET" -d 'allowed_updates=["message"]'
curl -s "https://api.telegram.org/bot$BOT_TOKEN/setChatMenuButton" -H 'Content-Type: application/json' \
  -d "{\"menu_button\":{\"type\":\"web_app\",\"text\":\"Do'kon\",\"web_app\":{\"url\":\"$URL\"}}}"
```
Eslatma: webhook o'rnatilgach `getUpdates` ishlamaydi — admin ID kerak bo'lsa botga `/id` yozing.
Qo'lda ulash bo'yicha qo'llanma (egasi uchun): `QOLLANMA.md`.
