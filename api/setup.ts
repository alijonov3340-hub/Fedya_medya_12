import type { VercelRequest, VercelResponse } from '@vercel/node';
import crypto from 'node:crypto';
import { ADMIN_CHAT_ID, BOT_TOKEN, tg, webhookSecret } from './_lib/telegram.js';

/**
 * Botni ilovaga bir marta ulash: brauzerda oching
 *   https://<ilova-manzili>/api/setup?token=<BOT_TOKEN>
 * Webhook, menyu tugmasi, buyruqlar va bot tavsifini o'zi sozlaydi.
 */
const page = (ok: boolean, lines: string[]) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<body style="font:16px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:40px auto;padding:0 20px">
<h2>${ok ? '✅ Bot ulandi' : '⚠️ Xatolik'}</h2><ul>${lines.map((l) => `<li>${l}</li>`).join('')}</ul></body>`;

const same = (a: string, b: string) => {
  const x = crypto.createHash('sha256').update(a).digest();
  const y = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(x, y);
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (!BOT_TOKEN) return res.status(500).send(page(false, ["Vercel'da <b>BOT_TOKEN</b> o'zgaruvchisi qo'shilmagan. Qo'shing va qayta deploy qiling (Redeploy)."]));
  if (!same(String(req.query.token || '').trim(), BOT_TOKEN)) return res.status(403).send(page(false, ["Havoladagi token noto'g'ri. Manzil oxiriga bot tokenini to'liq qo'ying."]));

  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  const url = process.env.APP_URL || `https://${host}`;
  const done: string[] = [];
  try {
    await tg('setWebhook', { url: `${url}/api/bot`, secret_token: webhookSecret(), allowed_updates: ['message'], drop_pending_updates: true });
    done.push(`Webhook: <code>${url}/api/bot</code>`);
    await tg('setChatMenuButton', { menu_button: { type: 'web_app', text: "Do'kon", web_app: { url } } });
    done.push(`Menyu tugmasi "Do'kon" → <code>${url}</code>`);
    for (const [lang, start, id] of [
      ['', "Do'konni ochish", 'Telegram ID ni ko\'rish'],
      ['ru', 'Открыть магазин', 'Узнать Telegram ID'],
      ['en', 'Open the store', 'Show Telegram ID'],
    ]) {
      await tg('setMyCommands', { commands: [{ command: 'start', description: start }, { command: 'id', description: id }], ...(lang ? { language_code: lang } : {}) });
    }
    await tg('setMyShortDescription', { short_description: "Alif Market — erkaklar kiyimlari. Toshkent bo'ylab yetkazib berish, viloyatlarga pochta." }).catch(() => {});
    await tg('setMyDescription', { description: "Alif Market — erkaklar kiyimlari do'koni.\n\n🚚 Toshkent bo'ylab yetkazib berish\n📮 Viloyatlarga pochta orqali\n\n«Start» ni bosing va katalogni oching!" }).catch(() => {});
    done.push('Buyruqlar (/start, /id) va bot tavsifi');
  } catch (e) {
    return res.status(502).send(page(false, [...done, `Telegram xatosi: ${String((e as Error).message).replace(/</g, '&lt;')}`]));
  }
  done.push(
    ADMIN_CHAT_ID
      ? `Buyurtmalar shu ID ga keladi: <code>${ADMIN_CHAT_ID}</code>`
      : "⚠️ <b>ADMIN_CHAT_ID</b> hali qo'shilmagan — buyurtmalar sizga kelmaydi. Botga <b>/id</b> yozing, raqamni Vercel'ga qo'shing va Redeploy qiling.",
  );
  return res.status(200).send(page(true, done));
}
