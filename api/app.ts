/**
 * Mijozlar uchun API: katalog, buyurtma berish, mening buyurtmalarim, promo-kod, rasm (zaxira), Google uchun sitemap.
 *   GET  /api/app?r=catalog
 *   POST /api/app?r=order          — yangi buyurtma (naqd yoki onlayn)
 *   GET  /api/app?r=orders         — mening buyurtmalarim
 *   GET  /api/app?r=order&id=…     — bitta buyurtma
 *   POST /api/app?r=order-action   — bekor qilish / qayta to'lash / naqdga o'tkazish / "oldim" / "olmadim"
 *   POST /api/app?r=promo          — promo-kodni tekshirish
 *   GET  /api/app?r=me             — admin ekanini bilish
 *   GET  /api/app?r=reviews&id=…   — mahsulot sharhlari (umumiy baho, taqsimot, ro'yxat; &offset=…)
 *   POST /api/app?r=review         — sharh qoldirish yoki o'zgartirish (faqat yetkazilgan buyurtmadagi mahsulotga)
 *   GET  /sitemap.xml, /robots.txt — qidiruv tizimlari uchun (vercel.json → r=sitemap, r=robots)
 *   GET  /p/<id>, /s/<id> — ulashish sahifalari (mahsulot / aksiya: Open Graph, JSON-LD) → r=page; /google-feed.xml → r=feed
 *
 * Mijoz ikki xil bo'ladi: Telegram ichida (`Authorization: tma …`) yoki oddiy brauzerda — saytda
 * (`X-Web-Key`: brauzer o'zi yaratgan maxfiy kalit). Saytda faqat naqd to'lov; buyurtma adminlarga botdan keladi.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { waitUntil } from '@vercel/functions';
import { saleState } from '../shared/sale.js';
import { calcTotals, checkPromo, deliveryFee, REGIONS, reviewable } from '../shared/shop.js';
import type { Lang, Order, OrderItem } from '../shared/types.js';
import { clientIpHash, type Customer, getTgUser, ownsOrder, requireCustomer, webStartPayload } from './_lib/auth.js';
import { type Db, getDb, requireDb } from './_lib/db.js';
import {
  deleteOrder, getOrder, getPricedProducts, getProduct, getPromo, insertOrder, invalidateCatalogCache, isAdmin, loadSettings, newOrderId,
  normCode, paymentToken, publicCatalog, recentOrderCount, recentWebOrders, setOrderStatus, userOrders, usePromo, webOrders,
} from './_lib/data.js';
import { afterNewOrder, afterReceipt, confirmReceipt, reportNotReceived } from './_lib/flow.js';
import { body, handle, HttpError, method, noStore, q, str, text } from './_lib/http.js';
import { readImage } from './_lib/media.js';
import { adminTargets, notifyNewReview, refreshAdminMessages } from './_lib/notify.js';
import { orderReviews, productReviews, saveReview } from './_lib/reviews.js';
import { createInvoiceLink } from './_lib/pay.js';
import { googleFeed, sharePage } from './_lib/pages.js';
import { maybeSetupBot } from './_lib/setup.js';
import { appUrl, esc, tg } from './_lib/tg.js';

type Settings = Awaited<ReturnType<typeof loadSettings>>;
/** Saytdan kelgan buyurtmada qo'shimcha: IP xeshi (faqat serverda, soxta buyurtmalarni cheklash uchun) */
type ServerOrder = Order & { adminMsgs?: unknown; ipH?: string; linkedAt?: string };

/** Saytdan (Telegram'siz) buyurtma cheklovlari — 1 soatda: bitta brauzerdan, bitta IP dan va jami */
const WEB_LIMIT = { key: 5, ip: 10, total: 60 };

/**
 * Mijozga ko'rsatiladigan buyurtma (admin izohi va xizmat ma'lumotlarisiz).
 * Saytdagi mijozga, Telegram hali ulanmagan bo'lsa — chekni botda olish havolasi uchun kod (tgStart).
 */
const publicOrder = (o: Order, c?: Customer) => {
  const { note: _n, adminMsgs: _m, payment: _p, web: _w, ipH: _i, linkedAt: _l, tgStart: _t, reviews: _r, ...rest } = o as ServerOrder;
  const out = { ...rest, canReview: reviewable(o) };
  return c?.web && o.web === c.web && !o.userId ? { ...out, tgStart: webStartPayload(o.id) } : out;
};

/** Mijozning buyurtmalariga uning sharhlarini qo'shadi (faqat yetkazilganlar uchun so'raladi) */
async function withReviews(d: Db, list: Order[], c: Customer) {
  const done = list.filter((o) => o.status === 'delivered').map((o) => o.id);
  const map = await orderReviews(d, done);
  return list.map((o) => ({ ...publicOrder(o, c), ...(map.get(o.id) ? { reviews: map.get(o.id) } : {}) }));
}

async function catalog(req: VercelRequest, res: VercelResponse) {
  method(req, 'GET');
  const fresh = !!q(req, 't');
  const data = await publicCatalog(fresh);
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.setHeader('CDN-Cache-Control', fresh ? 'no-store' : 'public, s-maxage=60, stale-while-revalidate=86400');
  waitUntil(maybeSetupBot(req).catch((e) => console.warn('bot setup', (e as Error).message)));
  return data;
}

/** Rangi yo'q tovar uchun buyurtma qatoridagi "rang" */
const NO_COLOR = { id: '', name: { uz: '' }, hex: '' };

async function buildOrder(d: Db, b: any, c: Customer, s: Settings) {
  const user = c.user;
  const lang: Lang = ['uz', 'ru', 'en'].includes(b?.lang) ? b.lang : 'uz';
  const raw: any[] = Array.isArray(b?.items) ? b.items.slice(0, 50) : [];
  if (!raw.length) throw new HttpError(400, 'empty');
  const products = await getPricedProducts(d, [...new Set(raw.map((x) => String(x?.id || '')))]);
  const items: OrderItem[] = [];
  for (const it of raw) {
    const p = products.get(String(it?.id || ''));
    const qty = Math.floor(Number(it?.qty));
    // rangi/o'lchami yo'q tovarda (telefon, idish...) ular bo'sh satr bo'ladi
    const color = p?.colors.length ? p.colors.find((c) => c.id === it?.color) : it?.color === '' || it?.color == null ? NO_COLOR : undefined;
    const sizeOk = p && (p.sizes.length ? p.sizes.includes(String(it?.size)) : !it?.size);
    if (!p || p.active === false || !color || !sizeOk || !(qty >= 1 && qty <= 99)) {
      throw new HttpError(400, 'item', { id: it?.id });
    }
    if (!p.inStock) throw new HttpError(409, 'out_of_stock', { id: p.id });
    const img = (color.id && p.images.find((i) => i.color === color.id)) || p.images[0];
    items.push({
      id: p.id, name: p.name, size: p.sizes.length ? String(it.size) : '', color: color.id, colorName: color.name, colorHex: color.hex,
      qty, price: p.price, image: img?.thumb || img?.url, art: p.art ?? null,
    });
  }
  const subtotal = items.reduce((sum, l) => sum + l.price * l.qty, 0);

  const name = str(b?.customer?.name, 80);
  const phone = str(b?.customer?.phone, 30);
  if (name.length < 2) throw new HttpError(400, 'name');
  if (phone.replace(/\D/g, '').length < 9) throw new HttpError(400, 'phone');

  const dm = b?.delivery?.method === 'region' ? 'region' : 'city';
  if (!s.stored.delivery[dm].enabled) throw new HttpError(400, 'delivery');
  const region = dm === 'region' ? REGIONS[Number(b?.delivery?.region)]?.uz : undefined;
  if (dm === 'region' && !region) throw new HttpError(400, 'region');
  const address = text(b?.delivery?.address, 300);
  if (address.length < 3) throw new HttpError(400, 'address');

  const pay = b?.pay === 'online' ? 'online' : 'cash';
  if (pay === 'online' ? !s.pub.payments.online : !s.pub.payments.cash) throw new HttpError(400, 'pay_unavailable');
  // saytda (Telegram'siz) faqat naqd: Telegram to'lov oynasi oddiy brauzerda ochilmaydi
  if (pay === 'online' && !user) throw new HttpError(400, 'pay_unavailable');

  let discount = 0;
  let promo: string | null = null;
  const code = normCode(b?.promo);
  if (code) {
    const pr = await getPromo(d, code);
    const chk = checkPromo(pr, subtotal);
    if (!chk.ok) throw new HttpError(400, 'promo_' + chk.error, { minTotal: chk.minTotal });
    discount = chk.discount;
    promo = chk.promo.code;
  }
  const totals = calcTotals(subtotal, discount, deliveryFee(s.pub, dm, subtotal - discount));
  const now = new Date().toISOString();
  const status = pay === 'online' ? 'pending_payment' : 'new';
  const order: ServerOrder = {
    id: newOrderId(),
    userId: user?.id || 0,
    status,
    payMethod: pay,
    paid: false,
    items,
    ...totals,
    promo,
    customer: {
      name, phone,
      ...(user?.username ? { username: user.username } : {}),
      ...(user ? { tgName: [user.first_name, user.last_name].filter(Boolean).join(' ') } : {}),
    },
    delivery: { method: dm, ...(region ? { region } : {}), address },
    comment: text(b?.comment, 500),
    lang,
    note: '',
    createdAt: now,
    updatedAt: now,
    history: [{ status, at: now }],
    ...(c.web ? { web: c.web } : {}),
  };
  return order;
}

async function createOrder(req: VercelRequest) {
  method(req, 'POST');
  const c = requireCustomer(req);
  const d = await requireDb();
  const s = await loadSettings(d);
  let ipH = '';
  if (c.user) {
    if ((await recentOrderCount(d, c.user.id, 60)) >= 15) throw new HttpError(429, 'too_many');
  } else {
    ipH = clientIpHash(req);
    const n = await recentWebOrders(d, c.web!, ipH, 60);
    if (n.byKey >= WEB_LIMIT.key || n.byIp >= WEB_LIMIT.ip || n.total >= WEB_LIMIT.total) throw new HttpError(429, 'too_many');
  }
  const order = await buildOrder(d, body(req), c, s);
  if (ipH) order.ipH = ipH;
  await insertOrder(d, order);
  let invoiceUrl: string | undefined;
  if (order.payMethod === 'online') {
    try {
      invoiceUrl = await createInvoiceLink(order, s.stored.shopName, paymentToken(s.priv), appUrl(req));
    } catch (e) {
      console.error('invoice', (e as Error).message);
      await deleteOrder(d, order.id);
      throw new HttpError(502, 'payment_error');
    }
  }
  if (order.promo) await usePromo(d, order.promo);
  // "Ommabop" saralash haqiqiy sotuvlarga qarab o'zgarib boradi
  const sold = new Map<string, number>();
  for (const l of order.items) sold.set(l.id, (sold.get(l.id) || 0) + l.qty);
  await d.query(
    `update items set data = jsonb_set(data, '{popularity}', to_jsonb(coalesce((data->>'popularity')::int, 0) + s.qty))
     from (select unnest($1::text[]) as id, unnest($2::int[]) as qty) s
     where items.kind = 'product' and items.id = s.id`,
    [[...sold.keys()], [...sold.values()]],
  ).catch((e) => console.warn('popularity', (e as Error).message));
  if (order.payMethod === 'cash') waitUntil(afterNewOrder(d, order, appUrl(req)).catch((e) => console.error('after order', e)));
  return { ok: true, order: publicOrder(order, c), invoiceUrl };
}

async function myOrders(req: VercelRequest, res: VercelResponse) {
  method(req, 'GET');
  noStore(res);
  const c = requireCustomer(req);
  const d = await getDb();
  if (!d) return { ok: true, orders: [] };
  const list = c.user ? await userOrders(d, c.user.id) : await webOrders(d, c.web!);
  return { ok: true, orders: await withReviews(d, list, c) };
}

async function oneOrder(req: VercelRequest, res: VercelResponse) {
  method(req, 'GET');
  noStore(res);
  const c = requireCustomer(req);
  const d = await requireDb();
  const o = await getOrder(d, q(req, 'id'));
  if (!o || !(ownsOrder(o, c) || (c.user && (await isAdmin(c.user.id))))) throw new HttpError(404, 'not_found');
  return { ok: true, order: (await withReviews(d, [o], c))[0] };
}

async function orderAction(req: VercelRequest) {
  method(req, 'POST');
  const c = requireCustomer(req);
  const by = c.user?.id;
  const d = await requireDb();
  const b = body(req);
  const o = await getOrder(d, str(b.id, 20));
  if (!o || !ownsOrder(o, c)) throw new HttpError(404, 'not_found');
  const s = await loadSettings(d);
  const url = appUrl(req);

  if (b.action === 'cancel') {
    if (o.paid || !['pending_payment', 'new'].includes(o.status)) throw new HttpError(409, 'cannot_cancel');
    const u = await setOrderStatus(d, o.id, o.status, 'cancelled', by);
    if (!u) throw new HttpError(409, 'changed');
    if (o.status === 'new') {
      waitUntil(
        (async () => {
          await refreshAdminMessages(u as Order & { adminMsgs?: { chat: string; id: number }[] }, s.stored.shopName);
          for (const chat of await adminTargets(d)) {
            await tg('sendMessage', { chat_id: chat, text: `❌ Mijoz buyurtmani bekor qildi: <b>#${esc(o.id)}</b>`, parse_mode: 'HTML' }).catch(() => {});
          }
        })(),
      );
    }
    return { ok: true, order: publicOrder(u, c) };
  }
  if (b.action === 'pay') {
    if (o.status !== 'pending_payment' || !s.pub.payments.online || !c.user) throw new HttpError(409, 'cannot_pay');
    try {
      return { ok: true, invoiceUrl: await createInvoiceLink(o, s.stored.shopName, paymentToken(s.priv), appUrl(req)) };
    } catch (e) {
      console.error('invoice', (e as Error).message);
      throw new HttpError(502, 'payment_error');
    }
  }
  if (b.action === 'cash') {
    if (o.status !== 'pending_payment' || !s.pub.payments.cash) throw new HttpError(409, 'cannot_cash');
    const u = await setOrderStatus(d, o.id, 'pending_payment', 'new', by, { payMethod: 'cash' });
    if (!u) throw new HttpError(409, 'changed');
    waitUntil(afterNewOrder(d, u, url).catch((e) => console.error('after order', e)));
    return { ok: true, order: publicOrder(u, c) };
  }
  if (b.action === 'received' || b.action === 'not_received') {
    const r = b.action === 'received' ? await confirmReceipt(d, o, 'app') : await reportNotReceived(d, o, 'app');
    if (r.changed) waitUntil(afterReceipt(d, r.order, b.action === 'received' ? 'received' : 'issue').catch((e) => console.error('receipt', e)));
    return { ok: true, order: publicOrder(r.order, c) };
  }
  throw new HttpError(400, 'action');
}

/** Mahsulot sharhlari (ochiq): CDN'da qisqa kesh, `t` bilan — yangisi */
async function reviews(req: VercelRequest, res: VercelResponse) {
  method(req, 'GET');
  const id = str(q(req, 'id'), 60);
  const offset = Math.max(0, Math.min(5000, Math.floor(Number(q(req, 'offset'))) || 0));
  const d = await getDb();
  const page = d && id ? await productReviews(d, id, offset, 10) : { avg: 0, count: 0, dist: [0, 0, 0, 0, 0], items: [], more: false };
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.setHeader('CDN-Cache-Control', q(req, 't') ? 'no-store' : 'public, s-maxage=30, stale-while-revalidate=600');
  return { ok: true, ...page };
}

/** Mijoz sharhi: { order, product, rating 1–5, text, anon } — faqat o'z buyurtmasi, yetkazilgan bo'lsa */
async function reviewSave(req: VercelRequest) {
  method(req, 'POST');
  const c = requireCustomer(req);
  const d = await requireDb();
  const b = body(req);
  const o = await getOrder(d, str(b.order, 20));
  if (!o || !ownsOrder(o, c)) throw new HttpError(404, 'not_found');
  const productId = str(b.product, 60);
  const r = await saveReview(d, o, productId, { rating: b.rating, text: b.text, anon: b.anon });
  invalidateCatalogCache();
  if (r.created) {
    const url = appUrl(req);
    waitUntil(
      (async () => {
        const p = await getProduct(d, productId);
        const item = o.items.find((i) => i.id === productId);
        await notifyNewReview(d, r.review, (p?.name || item?.name)?.uz || productId, url);
      })().catch((e) => console.error('review notify', e)),
    );
  }
  const mine = { rating: r.review.rating, text: r.review.text, anon: r.review.anon, reply: r.review.reply };
  return { ok: true, review: mine, created: r.created };
}

async function promoCheck(req: VercelRequest) {
  method(req, 'POST');
  requireCustomer(req);
  const d = await requireDb();
  const b = body(req);
  const raw: any[] = Array.isArray(b.items) ? b.items.slice(0, 50) : [];
  const products = await getPricedProducts(d, [...new Set(raw.map((x) => String(x?.id || '')))]);
  const subtotal = raw.reduce((sum, it) => {
    const p = products.get(String(it?.id || ''));
    const qty = Math.max(0, Math.min(99, Math.floor(Number(it?.qty)) || 0));
    return p && p.active !== false ? sum + p.price * qty : sum;
  }, 0);
  const code = normCode(b.code);
  const chk = checkPromo(code ? await getPromo(d, code) : null, subtotal);
  return chk.ok ? { ok: true, code: chk.promo.code, type: chk.promo.type, value: chk.promo.value, discount: chk.discount } : chk;
}

async function me(req: VercelRequest, res: VercelResponse) {
  noStore(res);
  const u = getTgUser(req);
  return { ok: true, user: u ? { id: u.id } : null, admin: u ? await isAdmin(u.id) : false };
}

async function media(req: VercelRequest, res: VercelResponse) {
  const d = await requireDb();
  const img = await readImage(d, q(req, 'id'));
  if (!img) throw new HttpError(404, 'not_found');
  res.setHeader('Content-Type', img.mime);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.status(200).send(img.buf);
  return undefined;
}

/* ---------------- qidiruv tizimlari (Google) ---------------- */

const xmlEsc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** /sitemap.xml — bosh sahifa va har bir mahsulot sahifasi (rasmlari bilan) */
async function sitemap(req: VercelRequest, res: VercelResponse) {
  method(req, 'GET', 'HEAD');
  const base = appUrl(req);
  const data = await publicCatalog();
  const abs = (u?: string) => {
    if (!u) return '';
    try {
      const x = new URL(u, base + '/');
      return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : '';
    } catch {
      return '';
    }
  };
  const urls = [
    `  <url><loc>${xmlEsc(base + '/')}</loc><changefreq>daily</changefreq></url>`,
    ...data.products.map((p) => {
      const imgs = [...new Set(p.images.map((i) => abs(i.url)).filter(Boolean))].slice(0, 5);
      return (
        `  <url><loc>${xmlEsc(`${base}/p/${encodeURIComponent(p.id)}`)}</loc>` +
        imgs.map((i) => `<image:image><image:loc>${xmlEsc(i)}</image:loc></image:image>`).join('') +
        `</url>`
      );
    }),
    ...(data.sales || []).filter((x) => saleState(x) === 'live').map((x) => `  <url><loc>${xmlEsc(`${base}/s/${encodeURIComponent(x.id)}`)}</loc></url>`),
  ];
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.setHeader('CDN-Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  res.status(200).send(
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n` +
      urls.join('\n') +
      `\n</urlset>\n`,
  );
  return undefined;
}

/** /robots.txt — hamma sahifalar ochiq, faqat xizmat manzillari yopiq */
async function robots(req: VercelRequest, res: VercelResponse) {
  method(req, 'GET', 'HEAD');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.setHeader('CDN-Cache-Control', 'public, s-maxage=86400');
  res
    .status(200)
    .send(['User-agent: *', 'Allow: /', 'Disallow: /api/admin', 'Disallow: /api/bot', 'Disallow: /api/setup', '', `Sitemap: ${appUrl(req)}/sitemap.xml`, ''].join('\n'));
  return undefined;
}

const routes: Record<string, (req: VercelRequest, res: VercelResponse) => Promise<unknown>> = {
  catalog,
  order: (req, res) => (req.method === 'POST' ? createOrder(req) : oneOrder(req, res)),
  orders: myOrders,
  'order-action': orderAction,
  promo: promoCheck,
  reviews,
  review: reviewSave,
  me,
  media,
  sitemap,
  robots,
  page: sharePage,
  feed: googleFeed,
};

export default handle(async (req, res) => {
  const fn = routes[q(req, 'r')];
  if (!fn) throw new HttpError(404, 'route');
  return fn(req, res);
});
