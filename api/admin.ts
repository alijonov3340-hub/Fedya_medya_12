/**
 * Admin panel API. Faqat adminlar (ADMIN_CHAT_ID yoki taklif havolasi orqali qo'shilganlar) uchun.
 *   GET  /api/admin?a=stats | orders | order | catalog | admins | reviews | channel
 *   POST excel.export {template} (fayl admin chatiga), excel.import {products ≤ 50}, excel.file {k} (botga yuborilgan jadval)
 *   POST /api/admin  { a: 'order.status' | 'order.paid' | 'order.note' | 'product.save' | ... }
 */
import crypto from 'node:crypto';
import type { VercelRequest } from '@vercel/node';
import { waitUntil } from '@vercel/functions';
import { NEXT_STATUS } from '../shared/shop.js';
import type { Banner, Category, Order, OrderStatus, Product, Promo, Sale } from '../shared/types.js';
import { requireAdmin } from './_lib/auth.js';
import { cleanBanner, cleanCategory, cleanCourier, cleanProduct, cleanPromo, cleanSale, cleanSettings } from './_lib/clean.js';
import { type Db, kvDel, kvSet, requireDb } from './_lib/db.js';
import {
  type AdminEntry, bumpCatalog, dbAdmins, deleteItem, getOrder, getProduct, invalidateCatalogCache, listOrders, loadItems, loadSettings,
  type OrderFilter, patchOrder, paymentToken, saveItem, setOrderPaid, setOrderStatus, stats,
} from './_lib/data.js';
import { body, bool, handle, HttpError, noStore, q, str, text } from './_lib/http.js';
import { errMessage, noteUploadIssue, noteUploadOk } from './_lib/diag.js';
import { afterStatus, forgetCourier, recentCouriers, rememberCourier, resolveIssue, saveCourier } from './_lib/flow.js';
import { blobEnabled, decodeImage, storeImage } from './_lib/media.js';
import { notifyReviewReply, refreshAdminMessages } from './_lib/notify.js';
import { deleteReview, getReview, hideReview, listReviews, replyReview, reviewCounts, type ReviewFilter } from './_lib/reviews.js';
import { testPaymentToken } from './_lib/pay.js';
import { botInfo, legacyToken, saveLegacyToken, setBotDescriptions, setupBot } from './_lib/setup.js';
import { checkChannel, deletePost, getChannel, listPosts, parseChannelRef, postProduct, saveChannel } from './_lib/channel.js';
import { importProducts, loadImportFile, sendProductsFile } from './_lib/excel.js';
import { appUrl, botToken, envAdminUsers, isBotToken, tg, tgWith } from './_lib/tg.js';

type OrderX = Order & { adminMsgs?: { chat: string; id: number }[] };

const tokenKind = (t: string) => (/:TEST:/i.test(t) ? 'test' : /:LIVE:/i.test(t) ? 'live' : 'other');

/** Admin xabarlarini yangilash (to'lov belgisi, izoh va h.k. o'zgarganda) */
async function orderUpdated(d: Db, o: OrderX) {
  const s = await loadSettings(d);
  await refreshAdminMessages(o, s.stored.shopName);
}

async function nextSort(d: Db, kind: string) {
  const r = await d.query<{ m: unknown }>(`select coalesce(max(sort), 0) as m from items where kind = $1`, [kind]);
  return Number(r[0]?.m || 0) + 10;
}

const actions: Record<string, (req: VercelRequest, d: Db, b: any, me: { id: number }) => Promise<unknown>> = {
  /* ---------- statistika va buyurtmalar ---------- */
  stats: async (_req, d) => {
    const [s, reviews] = await Promise.all([stats(d), reviewCounts(d)]);
    return { ok: true, ...s, reviews };
  },

  orders: async (req, d) => {
    const filter = (['all', 'new', 'active', 'delivered', 'cancelled', 'unpaid', 'issues'].includes(q(req, 'f')) ? q(req, 'f') : 'all') as OrderFilter;
    const orders = await listOrders(d, { filter, q: str(q(req, 'q'), 60), before: q(req, 'before') || undefined, limit: 30 });
    return { ok: true, orders };
  },

  order: async (req, d) => {
    const o = await getOrder(d, q(req, 'id'));
    if (!o) throw new HttpError(404, 'not_found');
    return { ok: true, order: o, couriers: await recentCouriers(d) };
  },

  'order.status': async (req, d, b, me) => {
    const o = await getOrder(d, str(b.id, 20));
    if (!o) throw new HttpError(404, 'not_found');
    const to = b.status as OrderStatus;
    if (!NEXT_STATUS[o.status].includes(to)) throw new HttpError(409, 'bad_transition');
    // "Yo'lga chiqarish" bilan birga yetkazib beruvchi ma'lumoti ham kelishi mumkin
    const courier = to === 'shipping' ? cleanCourier(b.courier) : null;
    const u = (await setOrderStatus(d, o.id, o.status, to, me.id, courier ? { data: { courier } } : undefined)) as OrderX | null;
    if (!u) throw new HttpError(409, 'changed');
    const couriers = courier ? await rememberCourier(d, courier) : undefined;
    waitUntil(afterStatus(d, u, to, appUrl(req)).catch((e) => console.error('after status', e)));
    return { ok: true, order: u, couriers };
  },

  'order.paid': async (_req, d, b, me) => {
    const u = (await setOrderPaid(d, str(b.id, 20), bool(b.paid, true), me.id)) as OrderX | null;
    if (!u) throw new HttpError(404, 'not_found');
    waitUntil(orderUpdated(d, u));
    return { ok: true, order: u };
  },

  'order.note': async (_req, d, b) => {
    const id = str(b.id, 20);
    await patchOrder(d, id, { note: text(b.note, 500) });
    const u = (await getOrder(d, id)) as OrderX | null;
    if (!u) throw new HttpError(404, 'not_found');
    waitUntil(orderUpdated(d, u));
    return { ok: true, order: u };
  },

  /** Yetkazib beruvchi (kuryer): saqlash yoki olib tashlash (courier: null) */
  'order.courier': async (req, d, b, me) => {
    const o = await getOrder(d, str(b.id, 20));
    if (!o) throw new HttpError(404, 'not_found');
    const r = await saveCourier(d, o, cleanCourier(b.courier), me.id, bool(b.notify, true), appUrl(req));
    waitUntil(r.job.catch((e) => console.error('courier notify', e)));
    return { ok: true, order: r.order, couriers: r.couriers };
  },

  /** Tez tanlash ro'yxatidan yetkazib beruvchini o'chirish */
  'courier.forget': async (_req, d, b) => {
    const c = cleanCourier(b.courier);
    return { ok: true, couriers: c ? await forgetCourier(d, c) : await recentCouriers(d) };
  },

  /** Mijoz "olmadim" degan muammo hal qilindi */
  'order.resolve': async (_req, d, b, me) => {
    const o = await getOrder(d, str(b.id, 20));
    if (!o) throw new HttpError(404, 'not_found');
    return { ok: true, order: await resolveIssue(d, o, me.id) };
  },

  /* ---------- sharhlar ---------- */
  reviews: async (req, d) => {
    const f = q(req, 'f');
    const filter = (['all', 'unanswered', 'low', 'hidden'].includes(f) ? f : 'all') as ReviewFilter;
    const [reviews, counts] = await Promise.all([
      listReviews(d, { filter, product: str(q(req, 'product'), 60) || undefined, before: q(req, 'before') || undefined, limit: 30 }),
      reviewCounts(d),
    ]);
    return { ok: true, reviews, counts };
  },

  /** Do'kon javobi (bo'sh — olib tashlaydi). Yangi javob mijozga botdan boradi. */
  'review.reply': async (req, d, b) => {
    const before = await getReview(d, str(b.id, 90));
    if (!before) throw new HttpError(404, 'not_found');
    const reply = text(b.text, 1000);
    const r = await replyReview(d, before.id, reply);
    if (!r) throw new HttpError(404, 'not_found');
    invalidateCatalogCache();
    if (reply && reply !== before.reply?.text && !r.hidden) {
      const url = appUrl(req);
      waitUntil(
        (async () => {
          const [o, p] = await Promise.all([getOrder(d, r.orderId), getProduct(d, r.productId)]);
          if (o) await notifyReviewReply(o, r, (p?.name || o.items.find((i) => i.id === r.productId)?.name)?.[o.lang] || p?.name.uz || r.productId, url);
        })().catch((e) => console.error('reply notify', e)),
      );
    }
    return { ok: true, review: r };
  },

  'review.hide': async (_req, d, b) => {
    const r = await hideReview(d, str(b.id, 90), bool(b.hidden, true));
    if (!r) throw new HttpError(404, 'not_found');
    invalidateCatalogCache();
    return { ok: true, review: r };
  },

  'review.delete': async (_req, d, b) => {
    if (!(await deleteReview(d, str(b.id, 90)))) throw new HttpError(404, 'not_found');
    invalidateCatalogCache();
    return { ok: true };
  },

  /* ---------- katalog ---------- */
  catalog: async (_req, d) => {
    const [products, categories, banners, promos, s, admins, bot, legacy, channel, sales] = await Promise.all([
      loadItems<Product>(d, 'product'),
      loadItems<Category>(d, 'category'),
      loadItems<Banner>(d, 'banner'),
      loadItems<Promo>(d, 'promo'),
      loadSettings(d),
      dbAdmins(d),
      botInfo(d),
      legacyToken(d),
      getChannel(d),
      loadItems<Sale>(d, 'sale'),
    ]);
    const token = paymentToken(s.priv);
    return {
      ok: true,
      products, categories, banners, promos, sales,
      settings: s.stored,
      payments: {
        hasToken: !!token,
        tokenKind: token ? tokenKind(token) : null,
        fromEnv: !s.priv.paymentToken && !!token,
        onlineEnabled: s.priv.onlineEnabled !== false,
        onlineLabel: s.priv.onlineLabel,
      },
      bot: bot
        ? {
            username: bot.username,
            mainApp: !!bot.mainApp,
            webhook: bot.webhook,
            error: bot.error,
            at: bot.at,
            // eski bot: tokenning o'zi hech qachon qaytarilmaydi
            legacy: legacy.token
              ? { username: bot.legacy?.username || null, error: bot.legacy?.error || null, from: legacy.fromEnv ? 'vercel' : 'panel' }
              : null,
          }
        : null,
      blob: blobEnabled(),
      adminCount: new Set([...envAdminUsers(), ...admins.map((a) => a.id)]).size,
      channel,
    };
  },

  /* ---------- Telegram kanal (reklama) ---------- */
  channel: async (_req, d) => {
    const [channel, posts] = await Promise.all([getChannel(d), listPosts(d)]);
    return { ok: true, channel, posts };
  },

  'channel.connect': async (_req, d, b, me) => {
    const ch = await checkChannel(d, parseChannelRef(b.chat));
    return { ok: true, channel: await saveChannel(d, ch, me.id) };
  },

  'channel.disconnect': async (_req, d) => {
    await kvDel(d, 'channel');
    return { ok: true, channel: null };
  },

  'channel.post': async (req, d, b, me) => {
    const lang = (['uz', 'ru', 'en'].includes(b.lang) ? b.lang : 'uz') as 'uz' | 'ru' | 'en';
    const image = Number.isInteger(b.image) && b.image >= 0 && b.image < 30 ? (b.image as number) : 0;
    const post = await postProduct(d, { product: str(b.product, 60), text: typeof b.text === 'string' ? b.text.slice(0, 4000) : '', image, lang }, appUrl(req), me.id);
    return { ok: true, post, channel: await getChannel(d) };
  },

  'channel.delete': async (_req, d, b) => {
    const posts = await deletePost(d, str(b.id, 20), bool(b.forget, false));
    return { ok: true, posts };
  },

  /* ---------- Excel ---------- */
  'excel.export': async (req, d, b, me) => ({ ok: true, ...(await sendProductsFile(d, me.id, appUrl(req), bool(b.template, false))) }),
  'excel.import': async (_req, d, b) => ({ ok: true, ...(await importProducts(d, Array.isArray(b.products) ? b.products : [])) }),
  'excel.file': async (_req, d, b) => ({ ok: true, ...(await loadImportFile(d, str(b.k, 20))) }),

  'product.save': async (_req, d, b) => {
    const existing = b.product?.id ? await getProduct(d, str(b.product.id, 60)) : null;
    const cats = new Set((await loadItems<Category>(d, 'category')).map((c) => c.id));
    const p = cleanProduct(b.product, existing, cats);
    if (!existing) {
      const r = await d.query<{ m: unknown }>(`select coalesce(min(sort), 0) as m from items where kind = 'product'`);
      p.sort = Number(r[0]?.m || 0) - 10; // yangi mahsulot ro'yxat boshida
    }
    await saveItem(d, 'product', p.id, p.sort, p);
    return { ok: true, product: p };
  },

  'product.delete': async (_req, d, b) => {
    await deleteItem(d, 'product', str(b.id, 60));
    return { ok: true };
  },

  'category.save': async (_req, d, b) => {
    const rows = await loadItems<Category>(d, 'category');
    const existing = rows.find((c) => c.id === b.category?.id) || null;
    const c = cleanCategory(b.category, existing, rows);
    if (!existing) {
      if (rows.some((x) => x.id === c.id)) c.id = `${c.id}-${crypto.randomBytes(2).toString('hex')}`;
      c.sort = await nextSort(d, 'category');
    } else if ((existing.parent || null) !== c.parent) {
      // boshqa bo'limga ko'chirildi — yangi joyida oxirida turadi
      c.sort = await nextSort(d, 'category');
    }
    await saveItem(d, 'category', c.id, c.sort, c);
    return { ok: true, category: c };
  },

  'category.delete': async (_req, d, b) => {
    const id = str(b.id, 40);
    const rows = await loadItems<Category>(d, 'category');
    const kids = rows.filter((c) => c.parent === id).length;
    if (kids) throw new HttpError(409, 'has_children', { count: kids });
    const used = (await loadItems<Product>(d, 'product')).filter((p) => p.category === id).length;
    if (used) throw new HttpError(409, 'in_use', { count: used });
    await deleteItem(d, 'category', id);
    return { ok: true };
  },

  'banner.save': async (_req, d, b) => {
    const rows = await loadItems<Banner>(d, 'banner');
    const existing = rows.find((x) => x.id === b.banner?.id) || null;
    const x = cleanBanner(b.banner, existing);
    if (!existing) x.sort = await nextSort(d, 'banner');
    await saveItem(d, 'banner', x.id, x.sort, x);
    return { ok: true, banner: x };
  },

  'banner.delete': async (_req, d, b) => {
    await deleteItem(d, 'banner', str(b.id, 40));
    return { ok: true };
  },

  /* ---------- aksiyalar ---------- */
  'sale.save': async (_req, d, b) => {
    const [rows, products, categories] = await Promise.all([loadItems<Sale>(d, 'sale'), loadItems<Product>(d, 'product'), loadItems<Category>(d, 'category')]);
    const existing = rows.find((x) => x.id === b.sale?.id) || null;
    const x = cleanSale(b.sale, existing, new Set(products.map((p) => p.id)), new Set(categories.map((c) => c.id)));
    if (!existing) x.sort = await nextSort(d, 'sale');
    await saveItem(d, 'sale', x.id, x.sort, x);
    return { ok: true, sale: x };
  },

  'sale.delete': async (_req, d, b) => {
    await deleteItem(d, 'sale', str(b.id, 60));
    return { ok: true };
  },

  /** Kategoriya yoki bannerlar tartibini saqlash: ids — yangi tartib */
  sort: async (_req, d, b) => {
    const kind = ['category', 'banner', 'product'].includes(b.kind) ? b.kind : null;
    if (!kind || !Array.isArray(b.ids)) throw new HttpError(400, 'bad');
    const ids = b.ids.slice(0, 500).map((x: unknown) => str(x, 60));
    await d.query(
      `update items set sort = s.ord * 10, data = jsonb_set(data, '{sort}', to_jsonb(s.ord * 10))
       from (select id, ord from unnest($2::text[]) with ordinality as t(id, ord)) s
       where items.kind = $1 and items.id = s.id`,
      [kind, ids],
    );
    await bumpCatalog(d);
    return { ok: true };
  },

  'promo.save': async (_req, d, b) => {
    const original = str(b.original, 24);
    const rows = await loadItems<Promo>(d, 'promo');
    const existing = rows.find((x) => x.code === (original || b.promo?.code)) || null;
    const p = cleanPromo(b.promo, existing);
    if (p.code !== original && rows.some((x) => x.code === p.code)) throw new HttpError(409, 'exists');
    if (original && original !== p.code) await deleteItem(d, 'promo', original);
    const sort = existing ? rows.indexOf(existing) * 10 : await nextSort(d, 'promo');
    await saveItem(d, 'promo', p.code, sort, p);
    return { ok: true, promo: p };
  },

  'promo.delete': async (_req, d, b) => {
    await deleteItem(d, 'promo', str(b.code, 24));
    return { ok: true };
  },

  /* ---------- sozlamalar ---------- */
  'settings.save': async (_req, d, b) => {
    const s = await loadSettings(d);
    const next = cleanSettings(b.settings || s.stored, s.stored);
    const priv = { ...s.priv };
    const p = b.payments || {};
    if (typeof p.onlineEnabled === 'boolean') priv.onlineEnabled = p.onlineEnabled;
    if (typeof p.onlineLabel === 'string') priv.onlineLabel = str(p.onlineLabel, 30) || 'Click / Payme';
    if (p.clearToken) priv.paymentToken = '';
    if (typeof p.token === 'string' && p.token.trim()) {
      const token = p.token.trim();
      if (!/^\S{10,300}$/.test(token)) throw new HttpError(400, 'token_format');
      const t = await testPaymentToken(token);
      if (!t.ok) throw new HttpError(400, 'token_invalid', { detail: t.error });
      priv.paymentToken = token;
    }
    if (!next.payments.cash && !(paymentToken(priv) && priv.onlineEnabled)) next.payments.cash = true;
    // bot profilidagi tavsifda: do'kon nomi, shiori, yetkazish va to'lov — o'zgarsa, tavsif ham yangilanadi
    const sig = (x: typeof next, p: typeof priv) =>
      JSON.stringify([x.shopName, ...(['uz', 'ru', 'en'] as const).map((l) => x.tagline?.[l] || ''), x.delivery.city.enabled, x.delivery.region.enabled, !!paymentToken(p) && p.onlineEnabled !== false]);
    const describe = sig(next, priv) !== sig(s.stored, s.priv);
    await kvSet(d, 'settings', next);
    await kvSet(d, 'private', priv);
    await bumpCatalog(d);
    if (describe && botToken()) waitUntil(setBotDescriptions(d).catch((e) => console.warn('bot description', e)));
    return { ok: true, settings: next };
  },

  /* ---------- rasm yuklash ---------- */
  upload: async (_req, d, b) => {
    const folder = b.folder === 'b' ? 'b' : 'p';
    try {
      const main = decodeImage(b.file);
      const url = await storeImage(d, main.buf, main.mime, folder);
      let thumb: string | undefined;
      if (b.thumb) {
        const t = decodeImage(b.thumb);
        thumb = await storeImage(d, t.buf, t.mime, folder);
      }
      const tone = /^#[0-9a-f]{6}$/i.test(b.tone) ? String(b.tone) : undefined;
      await noteUploadOk(d);
      return { ok: true, url, thumb, tone };
    } catch (e) {
      const kb = typeof b.file === 'string' ? (b.file.length * 3) / 4 / 1024 : undefined;
      await noteUploadIssue(d, { where: 'server', code: e instanceof HttpError ? e.code : 'server', detail: errMessage(e), kb });
      throw e;
    }
  },

  /** Telefonda bo'lgan xato (rasmni o'qish yoki yuborish) — faqat diagnostika uchun yoziladi */
  'upload.fail': async (_req, d, b) => {
    await noteUploadIssue(d, {
      where: 'client',
      code: str(b.code, 40),
      stage: str(b.stage, 24),
      detail: str(b.detail, 200),
      kind: str(b.kind, 12),
      mime: str(b.mime, 40),
      kb: Number(b.size) / 1024,
      platform: str(b.platform, 24),
      version: str(b.version, 12),
    });
    return { ok: true };
  },

  /* ---------- adminlar ---------- */
  admins: async (_req, d) => {
    const admins = await dbAdmins(d);
    return { ok: true, env: envAdminUsers(), admins };
  },

  'admin.invite': async (_req, d, _b, me) => {
    const bot = await botInfo(d);
    if (!bot?.username) throw new HttpError(409, 'bot_unknown');
    const code = crypto.randomBytes(9).toString('base64url');
    await kvSet(d, `inv:${code}`, { by: me.id, exp: Date.now() + 48 * 3600e3 });
    return { ok: true, link: `https://t.me/${bot.username}?start=adm_${code}`, hours: 48 };
  },

  'admin.remove': async (_req, d, b, me) => {
    const id = Number(b.id);
    if (envAdminUsers().includes(id)) throw new HttpError(409, 'env_admin');
    if (id === me.id) throw new HttpError(409, 'self');
    const admins = (await dbAdmins(d)).filter((a: AdminEntry) => a.id !== id);
    await kvSet(d, 'admins', admins);
    return { ok: true, admins };
  },

  /* ---------- bot ---------- */
  /** Eski bot tokeni (do'kon yangi botga ko'chgan): saqlash yoki olib tashlash. Token javobda qaytmaydi. */
  'bot.legacy': async (req, d, b) => {
    const cur = await legacyToken(d);
    if (cur.fromEnv) throw new HttpError(409, 'legacy_env');
    const st = await botInfo(d);
    if (b.remove) {
      if (cur.token) await tgWith(cur.token, 'deleteWebhook', {}).catch(() => {});
      await saveLegacyToken(d, '');
      if (st) await kvSet(d, 'bot', { ...st, legacy: undefined });
      return { ok: true, legacy: null };
    }
    const token = str(b.token, 120).replace(/\s+/g, '');
    if (token === botToken()) throw new HttpError(400, 'same_bot');
    if (!isBotToken(token)) throw new HttpError(400, 'bot_token_format');
    let me: { id: number; username: string };
    try {
      me = await tgWith(token, 'getMe');
    } catch {
      throw new HttpError(400, 'bot_token_invalid');
    }
    if (st?.id && me.id === st.id) throw new HttpError(400, 'same_bot');
    await saveLegacyToken(d, token);
    const r = await setupBot(d, appUrl(req), true);
    const next = await botInfo(d);
    return {
      ok: r.ok && !next?.legacy?.error,
      steps: r.steps,
      error: 'error' in r ? r.error : undefined,
      legacy: { username: next?.legacy?.username || me.username, error: next?.legacy?.error || null, from: 'panel' },
    };
  },

  'bot.setup': async (req, d) => {
    const r = await setupBot(d, appUrl(req), true);
    let webhook: unknown = null;
    try {
      webhook = await tg('getWebhookInfo');
    } catch {
      /* */
    }
    return { ...r, webhook };
  },

  'invite.cleanup': async (_req, d) => {
    const rows = await d.query<{ key: string; value: { exp: number } }>(`select key, value from kv where key like 'inv:%'`);
    for (const r of rows) if (r.value?.exp < Date.now()) await kvDel(d, r.key);
    return { ok: true, removed: rows.length };
  },
};

export default handle(async (req, res) => {
  noStore(res);
  const me = await requireAdmin(req);
  const d = await requireDb();
  const b = req.method === 'POST' ? body(req) : {};
  const name = String((req.method === 'POST' ? b.a : q(req, 'a')) || '');
  const fn = actions[name];
  if (!fn) throw new HttpError(404, 'action');
  const mutating = name.includes('.') || name === 'sort' || name === 'upload';
  if (mutating && req.method !== 'POST') throw new HttpError(405, 'method');
  return fn(req, d, b, me);
});

