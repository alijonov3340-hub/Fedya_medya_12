/**
 * Holat sahifasi va botni qayta ulash.
 * Brauzerda oching: https://<manzil>/api/setup  — bot, baza, rasmlar ombori va to'lov holatini ko'rsatadi
 * hamda botni shu manzilga ulaydi (webhook, menyu tugmasi, buyruqlar, tavsif).
 * Natija JSON ko'rinishida kerak bo'lsa: /api/setup?format=json
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getDb, kvGet } from './_lib/db.js';
import { type BotState, dbAdmins, loadSettings, paymentToken } from './_lib/data.js';
import { getUploadDiag, type UploadDiag } from './_lib/diag.js';
import { blobEnabled } from './_lib/media.js';
import { legacyToken, setupBot } from './_lib/setup.js';
import { getChannel, getChannelProfile } from './_lib/channel.js';
import { getIndexNow, type IndexNowState } from './_lib/indexnow.js';
import { appUrl, botToken, envAdminChats, esc, tg } from './_lib/tg.js';

const row = (ok: boolean | null, title: string, detail: string) =>
  `<li><span class="i">${ok === null ? '•' : ok ? '✅' : '⚠️'}</span><div><b>${title}</b><br><small>${detail}</small></div></li>`;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  const url = appUrl(req);
  const out: Record<string, unknown> = { url };
  let d = null;
  try {
    d = await getDb();
    out.db = !!d;
  } catch (e) {
    out.db = false;
    out.dbError = (e as Error).message;
  }
  out.blob = blobEnabled();
  out.botToken = !!botToken();
  out.adminChats = envAdminChats().length;

  const legacy = await legacyToken(d).catch(() => ({ token: '', fromEnv: false }));
  out.oldBotToken = !!legacy.token;
  out.oldBotTokenFrom = legacy.token ? (legacy.fromEnv ? 'vercel' : 'panel') : null;
  let setup: Awaited<ReturnType<typeof setupBot>> | null = null;
  if (botToken()) {
    const st = d ? await kvGet<BotState | null>(d, 'bot', null) : null;
    // tez-tez bosilsa Telegram cheklovlariga tushmaslik uchun: 20 soniyada bir marta
    if (!st?.tryAt || Date.now() - st.tryAt > 20_000 || !d) setup = await setupBot(d, url, true);
    out.setup = setup ? { ok: setup.ok, steps: setup.steps, error: 'error' in setup ? setup.error : undefined } : 'skipped';
    try {
      const w = await tg<{ url: string; pending_update_count: number; last_error_message?: string; last_error_date?: number }>('getWebhookInfo');
      out.webhook = { url: w.url, pending: w.pending_update_count, lastError: w.last_error_message || null };
    } catch (e) {
      out.webhook = { error: (e as Error).message };
    }
  }
  let bot: BotState | null = null;
  if (d) {
    const s = await loadSettings(d);
    bot = s.bot;
    const n = await d.query<{ n: unknown }>(`select count(*) as n from items where kind = 'product'`);
    out.products = Number(n[0]?.n || 0);
    out.payments = { online: s.pub.payments.online, token: !!paymentToken(s.priv), cash: s.pub.payments.cash };
    out.admins = envAdminChats().length + (await dbAdmins(d)).length;
    out.bot = bot
      ? {
          username: bot.username,
          mainApp: !!bot.mainApp,
          avatar: bot.avatar || null,
          legacy: legacy.token && bot.legacy ? { username: bot.legacy.username || null, error: bot.legacy.error || null } : null,
        }
      : null;
    // do'kon kanali (ochiq ma'lumot: nomi va manzili)
    const ch = await getChannel(d);
    const prof = ch ? await getChannelProfile(d) : null;
    out.channel = ch
      ? {
          title: ch.title,
          username: ch.username || null,
          error: ch.error || null,
          profile: prof && prof.chat === ch.id ? { description: prof.desc, photo: prof.photo } : null,
        }
      : null;
    // Rasm yuklash: nechtasi yuklandi va oxirgi xatolar (shaxsiy ma'lumotsiz)
    out.uploads = await getUploadDiag(d);
    // Bing/Yandex'ga oxirgi marta qachon va nechta sahifa yuborilgani
    const ix = await getIndexNow(d);
    out.indexnow = ix ? { at: ix.at, count: ix.count, status: ix.status, error: ix.error || null } : null;
  }

  if (req.query.format === 'json') return res.status(200).json(out);

  const w = out.webhook as { url?: string; lastError?: string | null; error?: string } | undefined;
  const pay = out.payments as { online: boolean; token: boolean } | undefined;
  const up = out.uploads as UploadDiag | undefined;
  const ix = out.indexnow as Pick<IndexNowState, 'at' | 'count' | 'status' | 'error'> | null | undefined;
  const ch = out.channel as
    | { title: string; username: string | null; error: string | null; profile: { description: string; photo: string } | null }
    | null
    | undefined;
  const profWord = (v: string) => (v === 'ok' ? 'bor' : v === 'no_rights' ? "botda huquq yo'q" : v || '—');
  const profText = ch?.profile ? ` · tavsif: ${profWord(ch.profile.description)}, logo: ${profWord(ch.profile.photo)}` : '';
  const tashkent = (iso: string) =>
    new Date(iso).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const upDetail = up
    ? [
        `Yuklandi: ${up.ok} ta${up.lastOkAt ? ` (oxirgisi ${tashkent(up.lastOkAt)})` : ''} · xato: ${up.failed} ta`,
        ...up.issues.slice(0, 5).map((i) => esc(`${tashkent(i.at)} — ${i.where}: ${i.code}${i.stage ? ` / ${i.stage}` : ''}${i.platform ? ` · ${i.platform}` : ''}${i.detail ? ` · ${i.detail}` : ''}`)),
      ].join('<br>')
    : '—';
  const html = `<!doctype html><html lang="uz"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Alif Market — holat</title>
<style>
body{font:15px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;margin:0;background:#f5f3ef;color:#121212}
main{max-width:620px;margin:0 auto;padding:32px 20px}h1{font-size:24px;margin:0 0 4px}p{color:#57534e;margin:0 0 20px}
ul{list-style:none;padding:0;margin:0;background:#fff;border-radius:18px;box-shadow:0 8px 30px rgba(0,0,0,.06)}
li{display:flex;gap:12px;padding:14px 18px;border-bottom:1px solid #eee}li:last-child{border:0}.i{font-size:18px}
small{color:#77716a}code{background:#f1efe9;padding:1px 6px;border-radius:6px}
@media(prefers-color-scheme:dark){body{background:#0d0d0e;color:#f4f1ea}ul{background:#161618}li{border-color:#222}code{background:#222}p,small{color:#a8a29a}}
</style><main><h1>Alif Market — holat</h1><p>${esc(url)}</p><ul>
${row(!!out.botToken, 'Bot tokeni', out.botToken ? 'Vercel sozlamalarida bor (BOT_TOKEN)' : "Yo'q — Vercel → Settings → Environment Variables → BOT_TOKEN qo'shing va Redeploy qiling")}
${row(setup ? setup.ok : null, 'Botni ulash', setup ? (setup.ok ? setup.steps.map(esc).join('<br>') : esc(('error' in setup && setup.error) || 'xato')) : "Yaqinda bajarilgan — 20 soniyadan keyin qayta urinib ko'ring")}
${row(w ? !w.error && !w.lastError && !!w.url : null, 'Webhook', w ? esc(w.error || (w.lastError ? `Oxirgi xato: ${w.lastError}` : w.url || "o'rnatilmagan")) : '—')}
${ch ? row(!ch.error, 'Telegram kanal', esc(`${ch.title}${ch.username ? ` (@${ch.username})` : ''}${ch.error ? ' — bot kanalda admin emas' : ''}${profText}`)) : ''}
${legacy.token ? row(bot?.legacy ? !bot.legacy.error : null, 'Eski bot', bot?.legacy ? esc(bot.legacy.error ? `Xato: ${bot.legacy.error}` : `@${bot.legacy.username} — "yangi botga ko'chdi" deb javob beradi`) : '—') : ''}
${row(bot ? !!bot.mainApp : null, 'Asosiy Mini App (BotFather)', bot?.mainApp ? 'Yoqilgan — mahsulot havolalari ilovani to‘g‘ridan-to‘g‘ri ochadi' : "Yoqilmagan: @BotFather → /mybots → bot → Bot Settings → Configure Mini App → Enable Mini App → manzilni yuboring")}
${row(!!out.db, "Ma'lumotlar bazasi", out.db ? `Ulangan · mahsulotlar: ${out.products ?? 0}` : esc(String(out.dbError || 'Ulanmagan (DATABASE_URL yo‘q)')))}
${row(!!out.blob, 'Rasmlar ombori', out.blob ? 'Vercel Blob ulangan' : 'Ulanmagan — rasmlar bazada saqlanadi')}
${row(up ? !up.issues.some((i) => i.where !== 'blob' && Date.now() - Date.parse(i.at) < 864e5) : null, 'Rasm yuklash', upDetail)}
${row(ix ? ix.status !== null && ix.status < 300 : null, 'Qidiruv tizimlari (Bing, Yandex)', ix ? esc(ix.status !== null && ix.status < 300 ? `${tashkent(ix.at)} — ${ix.count} ta sahifa yuborildi` : `${tashkent(ix.at)} — yuborilmadi: ${ix.error || ix.status}`) : "Hali yuborilmagan (bot sozlanganda yuboriladi)")}
${row(Number(out.admins || 0) > 0, 'Adminlar', `${out.admins ?? out.adminChats} ta`)}
${row(pay ? pay.online : null, "Onlayn to'lov (Click/Payme)", pay?.online ? 'Yoqilgan' : pay?.token ? "Kalit bor, lekin o'chirilgan" : "Kalit qo'yilmagan — Admin panel → Sozlamalar → To'lov")}
</ul></main></html>`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(200).send(html);
}
