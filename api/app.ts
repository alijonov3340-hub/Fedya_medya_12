/**
 * Mijozlar uchun API: katalog, buyurtma berish, mening buyurtmalarim, promo-kod, rasm (zaxira).
 *   GET  /api/app?r=catalog
 *   POST /api/app?r=order          — yangi buyurtma (naqd yoki onlayn)
 *   GET  /api/app?r=orders         — mening buyurtmalarim
 *   GET  /api/app?r=order&id=…     — bitta buyurtma
 *   POST /api/app?r=order-action   — bekor qilish / qayta to'lash / naqdga o'tkazish / "oldim" / "olmadim"
 *   POST /api/app?r=promo          — promo-kodni tekshirish
 *   GET  /api/app?r=me             — admin ekanini bilish
 *   POST /api/app?r=sms-cb         — Eskiz SMS yetkazish hisoboti (imzolangan manzil)
 */
import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { waitUntil } from '@vercel/functions';
import { calcTotals, checkPromo, deliveryFee, REGIONS } from '../shared/shop.js';
import type { Lang, Order, OrderItem } from '../shared/types.js';
import { getTgUser, requireUser } from './_lib/auth.js';
import { type Db, getDb, requireDb } from './_lib/db.js';
import {
  deleteOrder, getOrder, getProducts, getPromo, insertOrder, isAdmin, loadSettings, newOrderId, normCode, paymentToken,
  publicCatalog, recentOrderCount, setOrderStatus, updateOrder, userOrders, usePromo,
} from './_lib/data.js';
import { afterNewOrder, afterReceipt, confirmReceipt, reportNotReceived } from './_lib/flow.js';
import { body, handle, HttpError, method, noStore, q, str, text } from './_lib/http.js';
import { readImage } from './_lib/media.js';
import { adminTargets, refreshAdminMessages } from './_lib/notify.js';
import { createInvoiceLink } from './_lib/pay.js';
import { maybeSetupBot } from './_lib/setup.js';
import { smsKey } from './_lib/sms.js';
import { appUrl, esc, tg } from './_lib/tg.js';

type Settings = Awaited<ReturnType<typeof loadSettings>>;

/** Mijozga ko'rsatiladigan buyurtma (admin izohi va xizmat ma'lumotlarisiz). */
const publicOrder = (o: Order) => {
  const { note: _n, adminMsgs: _m, payment: _p, sms: _s, ...rest } = o as Order & { adminMsgs?: unknown };
  return rest;
};

async function catalog(req: VercelRequest, res: VercelResponse) {
  method(req, 'GET');
  const fresh = !!q(req, 't');
  const data = await publicCatalog(fresh);
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.setHeader('CDN-Cache-Control', fresh ? 'no-store' : 'public, s-maxage=60, stale-while-revalidate=86400');
  waitUntil(maybeSetupBot(req).catch((e) => console.warn('bot setup', (e as Error).message)));
  return data;
}

async function buildOrder(d: Db, b: any, user: { id: number; username?: string; first_name?: string; last_name?: string }, s: Settings) {
  const lang: Lang = ['uz', 'ru', 'en'].includes(b?.lang) ? b.lang : 'uz';
  const raw: any[] = Array.isArray(b?.items) ? b.items.slice(0, 50) : [];
  if (!raw.length) throw new HttpError(400, 'empty');
  const products = await getProducts(d, [...new Set(raw.map((x) => String(x?.id || '')))]);
  const items: OrderItem[] = [];
  for (const it of raw) {
    const p = products.get(String(it?.id || ''));
    const qty = Math.floor(Number(it?.qty));
    const color = p?.colors.find((c) => c.id === it?.color);
    if (!p || p.active === false || !color || !p.sizes.includes(String(it?.size)) || !(qty >= 1 && qty <= 99)) {
      throw new HttpError(400, 'item', { id: it?.id });
    }
    if (!p.inStock) throw new HttpError(409, 'out_of_stock', { id: p.id });
    const img = p.images.find((i) => i.color === color.id) || p.images[0];
    items.push({
      id: p.id, name: p.name, size: String(it.size), color: color.id, colorName: color.name, colorHex: color.hex,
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
  const order: Order = {
    id: newOrderId(),
    userId: user.id,
    status,
    payMethod: pay,
    paid: false,
    items,
    ...totals,
    promo,
    customer: {
      name, phone,
      ...(user.username ? { username: user.username } : {}),
      tgName: [user.first_name, user.last_name].filter(Boolean).join(' '),
    },
    delivery: { method: dm, ...(region ? { region } : {}), address },
    comment: text(b?.comment, 500),
    lang,
    note: '',
    createdAt: now,
    updatedAt: now,
    history: [{ status, at: now }],
  };
  return order;
}

async function createOrder(req: VercelRequest) {
  method(req, 'POST');
  const user = requireUser(req);
  const d = await requireDb();
  const s = await loadSettings(d);
  if ((await recentOrderCount(d, user.id, 60)) >= 15) throw new HttpError(429, 'too_many');
  const order = await buildOrder(d, body(req), user, s);
  await insertOrder(d, order);
  let invoiceUrl: string | undefined;
  if (order.payMethod === 'online') {
    try {
      invoiceUrl = await createInvoiceLink(order, s.stored.shopName, paymentToken(s.priv));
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
  return { ok: true, order: publicOrder(order), invoiceUrl };
}

async function myOrders(req: VercelRequest, res: VercelResponse) {
  method(req, 'GET');
  noStore(res);
  const user = requireUser(req);
  const d = await getDb();
  if (!d) return { ok: true, orders: [] };
  return { ok: true, orders: (await userOrders(d, user.id)).map(publicOrder) };
}

async function oneOrder(req: VercelRequest, res: VercelResponse) {
  method(req, 'GET');
  noStore(res);
  const user = requireUser(req);
  const d = await requireDb();
  const o = await getOrder(d, q(req, 'id'));
  if (!o || (o.userId !== user.id && !(await isAdmin(user.id)))) throw new HttpError(404, 'not_found');
  return { ok: true, order: publicOrder(o) };
}

async function orderAction(req: VercelRequest) {
  method(req, 'POST');
  const user = requireUser(req);
  const d = await requireDb();
  const b = body(req);
  const o = await getOrder(d, str(b.id, 20));
  if (!o || o.userId !== user.id) throw new HttpError(404, 'not_found');
  const s = await loadSettings(d);
  const url = appUrl(req);

  if (b.action === 'cancel') {
    if (o.paid || !['pending_payment', 'new'].includes(o.status)) throw new HttpError(409, 'cannot_cancel');
    const u = await setOrderStatus(d, o.id, o.status, 'cancelled', user.id);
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
    return { ok: true, order: publicOrder(u) };
  }
  if (b.action === 'pay') {
    if (o.status !== 'pending_payment' || !s.pub.payments.online) throw new HttpError(409, 'cannot_pay');
    try {
      return { ok: true, invoiceUrl: await createInvoiceLink(o, s.stored.shopName, paymentToken(s.priv)) };
    } catch (e) {
      console.error('invoice', (e as Error).message);
      throw new HttpError(502, 'payment_error');
    }
  }
  if (b.action === 'cash') {
    if (o.status !== 'pending_payment' || !s.pub.payments.cash) throw new HttpError(409, 'cannot_cash');
    const u = await setOrderStatus(d, o.id, 'pending_payment', 'new', user.id, { payMethod: 'cash' });
    if (!u) throw new HttpError(409, 'changed');
    waitUntil(afterNewOrder(d, u, url).catch((e) => console.error('after order', e)));
    return { ok: true, order: publicOrder(u) };
  }
  if (b.action === 'received' || b.action === 'not_received') {
    const r = b.action === 'received' ? await confirmReceipt(d, o, 'app') : await reportNotReceived(d, o, 'app');
    if (r.changed) waitUntil(afterReceipt(d, r.order, b.action === 'received' ? 'received' : 'issue').catch((e) => console.error('receipt', e)));
    return { ok: true, order: publicOrder(r.order) };
  }
  throw new HttpError(400, 'action');
}

/** Eskiz SMS yetkazish hisoboti: faqat biz imzolagan manzil (o + k) qabul qilinadi. */
async function smsCallback(req: VercelRequest, res: VercelResponse) {
  noStore(res);
  const id = str(q(req, 'o'), 20);
  const k = Buffer.from(q(req, 'k'));
  const want = Buffer.from(id ? smsKey(id) : '');
  if (!id || k.length !== want.length || !crypto.timingSafeEqual(k, want)) throw new HttpError(403, 'forbidden');
  // hisobot JSON yoki forma (x-www-form-urlencoded) ko'rinishida kelishi mumkin
  let b: any = {};
  const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : req.body;
  if (typeof raw === 'string' && raw.trim() && !raw.trim().startsWith('{')) b = Object.fromEntries(new URLSearchParams(raw));
  else {
    try {
      b = body(req);
    } catch {
      /* bo'sh yoki noto'g'ri JSON */
    }
  }
  const status = str(b?.status ?? q(req, 'status'), 20).toUpperCase();
  const d = await requireDb();
  const o = await getOrder(d, id);
  if (o?.sms && /^[A-Z_]{3,20}$/.test(status) && o.sms.status !== status) {
    const u = await updateOrder(d, id, { set: { sms: { ...o.sms, status, statusAt: new Date().toISOString() } } });
    if (u) {
      const s = await loadSettings(d);
      waitUntil(refreshAdminMessages(u as Order & { adminMsgs?: { chat: string; id: number }[] }, s.stored.shopName).catch(() => {}));
    }
  }
  return { ok: true };
}

async function promoCheck(req: VercelRequest) {
  method(req, 'POST');
  requireUser(req);
  const d = await requireDb();
  const b = body(req);
  const raw: any[] = Array.isArray(b.items) ? b.items.slice(0, 50) : [];
  const products = await getProducts(d, [...new Set(raw.map((x) => String(x?.id || '')))]);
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

const routes: Record<string, (req: VercelRequest, res: VercelResponse) => Promise<unknown>> = {
  catalog,
  order: (req, res) => (req.method === 'POST' ? createOrder(req) : oneOrder(req, res)),
  orders: myOrders,
  'order-action': orderAction,
  'sms-cb': smsCallback,
  promo: promoCheck,
  me,
  media,
};

export default handle(async (req, res) => {
  const fn = routes[q(req, 'r')];
  if (!fn) throw new HttpError(404, 'route');
  return fn(req, res);
});
