/**
 * Ma'lumotlar bilan ishlash: katalog, sozlamalar, promo-kodlar, buyurtmalar, adminlar, statistika.
 */
import crypto from 'node:crypto';
import { DEFAULT_PRIVATE, DEFAULT_SETTINGS, SEED_BANNERS, SEED_CATEGORIES, seedProducts } from '../../shared/seed.js';
import { applySales, inWindow, saleProductIds, saleState } from '../../shared/sale.js';
import { visibleCatalog } from '../../shared/tree.js';
import type {
  Banner, CatalogPayload, Category, Order, OrderHistory, OrderStatus, PrivateSettings, Product, Promo, PublicSettings, Sale,
} from '../../shared/types.js';
import { type Db, getDb, kvGet, kvSet } from './db.js';
import { catalogStats } from './reviews.js';
import { envAdminUsers } from './tg.js';

export type StoredSettings = typeof DEFAULT_SETTINGS;

export interface BotState {
  setupVer?: string;
  at?: number;
  meAt?: number;
  tryAt?: number;
  id?: number;
  username?: string;
  name?: string;
  mainApp?: boolean;
  webhook?: string;
  error?: string;
  /** botga do'kon rasmi qo'yilganmi: 'v1' — qo'yildi, 'own' — egasining rasmi bor edi, tegilmadi */
  avatar?: string;
  /** eski bot (OLD_BOT_TOKEN): ko'chish xabari sozlangani */
  legacy?: { id?: number; username?: string; at?: number; error?: string };
}

export interface AdminEntry { id: number; name: string; username?: string; addedAt: string; by?: number }

/* ---------------- sozlamalar ---------------- */

export function mergeSettings(s: Partial<StoredSettings> | null | undefined): StoredSettings {
  const d = DEFAULT_SETTINGS;
  const x = (s || {}) as Partial<StoredSettings>;
  const del = (x.delivery || {}) as Partial<StoredSettings['delivery']>;
  return {
    ...d,
    ...x,
    delivery: {
      city: { ...d.delivery.city, ...(del.city || {}) },
      region: { ...d.delivery.region, ...(del.region || {}) },
      freeFrom: 'freeFrom' in del ? (del.freeFrom ?? null) : d.delivery.freeFrom,
    },
    payments: { ...d.payments, ...(x.payments || {}) },
  };
}

export const paymentToken = (priv: PrivateSettings) => (priv.paymentToken || process.env.PAYMENT_PROVIDER_TOKEN || '').trim();

export function publicSettings(stored: StoredSettings, priv: PrivateSettings, bot: BotState | null): PublicSettings {
  const online = !!paymentToken(priv) && priv.onlineEnabled !== false;
  return {
    ...stored,
    payments: {
      // hech bo'lmasa bitta to'lov usuli doim yoqiq bo'ladi
      cash: stored.payments.cash !== false || !online,
      online,
      onlineLabel: priv.onlineLabel || DEFAULT_PRIVATE.onlineLabel,
    },
    bot: { username: bot?.username || '', mainApp: !!bot?.mainApp },
  };
}

export async function loadSettings(d: Db) {
  const rows = await d.query<{ key: string; value: any }>(
    `select key, value from kv where key in ('settings', 'private', 'bot', 'catalog_v')`,
  );
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const stored = mergeSettings(m.settings);
  const priv: PrivateSettings = { ...DEFAULT_PRIVATE, ...(m.private || {}) };
  const bot: BotState | null = m.bot || null;
  return { stored, priv, bot, v: Number(m.catalog_v) || 0, pub: publicSettings(stored, priv, bot) };
}

/* ---------------- katalog ---------------- */

export async function loadItems<T>(d: Db, kind: string): Promise<T[]> {
  const rows = await d.query<{ data: T }>(`select data from items where kind = $1 order by sort, id`, [kind]);
  return rows.map((r) => r.data);
}

let cache: { at: number; data: CatalogPayload } | null = null;

export function invalidateCatalogCache() {
  cache = null;
}

/**
 * Mijozlar uchun katalog: faqat faol mahsulotlar va ko'rinadigan bo'limlar
 * (bo'lim va uning barcha ota bo'limlari faol, ichida kamida bitta mahsulot bor).
 */
export async function publicCatalog(force = false): Promise<CatalogPayload> {
  if (!force && cache && Date.now() - cache.at < 5000) return cache.data;
  const d = await getDb();
  let data: CatalogPayload;
  if (!d) {
    const vis = visibleCatalog(SEED_CATEGORIES, seedProducts(Date.parse('2026-12-20T00:00:00Z')));
    data = {
      v: 1,
      ...vis,
      banners: SEED_BANNERS,
      settings: publicSettings(mergeSettings(null), DEFAULT_PRIVATE, null),
    };
  } else {
    const rows = await d.query<{ kind: string; data: any }>(
      `select kind, data from items where kind in ('product', 'category', 'banner', 'sale') order by sort, id`,
    );
    const [s, st] = await Promise.all([loadSettings(d), catalogStats(d)]);
    const vis = visibleCatalog(
      rows.filter((r) => r.kind === 'category').map((r) => r.data as Category),
      rows.filter((r) => r.kind === 'product').map((r) => r.data as Product),
    );
    // mijozlar bahosi va buyurtmalar soni (bazada saqlanmaydi — har safar hisoblanadi)
    vis.products = vis.products.map((p) => {
      const rating = st.rating.get(p.id);
      const orders = st.orders.get(p.id);
      return rating || orders ? { ...p, ...(rating ? { rating } : {}), ...(orders ? { orders } : {}) } : p;
    });
    data = {
      v: s.v,
      ...vis,
      // muddati tugagan bannerlar chiqmaydi; hali boshlanmaganlari — ilova vaqti kelganda o'zi ko'rsatadi
      banners: rows.filter((r) => r.kind === 'banner').map((r) => r.data as Banner).filter((b) => b.active !== false && inWindow(null, b.end, Date.now())),
      // davom etayotgan va boshlanadigan aksiyalar (ko'rinadigan mahsuloti borlari); narxni ilova vaqtga qarab hisoblaydi
      sales: rows
        .filter((r) => r.kind === 'sale')
        .map((r) => r.data as Sale)
        .filter((x) => ['live', 'scheduled'].includes(saleState(x)) && saleProductIds(x, vis.products, vis.categories).size > 0),
      settings: s.pub,
    };
  }
  cache = { at: Date.now(), data };
  return data;
}

export async function getProduct(d: Db, id: string): Promise<Product | null> {
  const r = await d.query<{ data: Product }>(`select data from items where kind = 'product' and id = $1`, [id]);
  return r[0]?.data || null;
}

export async function getProducts(d: Db, ids: string[]): Promise<Map<string, Product>> {
  if (!ids.length) return new Map();
  const r = await d.query<{ data: Product }>(`select data from items where kind = 'product' and id = any($1::text[])`, [ids]);
  return new Map(r.map((x) => [x.data.id, x.data]));
}

/** Davom etayotgan chegirmali aksiyalar (buyurtma narxi, bot uchun) */
export async function liveSales(d: Db, now = Date.now()): Promise<{ sales: Sale[]; categories: Category[] }> {
  const sales = (await loadItems<Sale>(d, 'sale')).filter((s) => s.discount > 0 && saleState(s, now) === 'live');
  const categories = sales.some((s) => s.categories.length) ? await loadItems<Category>(d, 'category') : [];
  return { sales, categories };
}

/** Mahsulotlar hozirgi narxi bilan (aksiya chegirmasi qo'llangan) — buyurtma shu narxda yoziladi */
export async function getPricedProducts(d: Db, ids: string[], now = Date.now()): Promise<Map<string, Product>> {
  const map = await getProducts(d, ids);
  if (!map.size) return map;
  const { sales, categories } = await liveSales(d, now);
  if (!sales.length) return map;
  return new Map(applySales([...map.values()], sales, categories, now).map((p) => [p.id, p]));
}

/** bump = false — ko'p yozuvni birdan saqlaganda (Excel): katalog versiyasi oxirida bir marta yangilanadi */
export async function saveItem(d: Db, kind: string, id: string, sort: number, data: unknown, bump = true) {
  await d.query(
    `insert into items (kind, id, sort, data, updated_at) values ($1, $2, $3, $4::jsonb, now())
     on conflict (kind, id) do update set sort = excluded.sort, data = excluded.data, updated_at = now()`,
    [kind, id, sort, JSON.stringify(data)],
  );
  if (bump) await bumpCatalog(d);
}

export async function deleteItem(d: Db, kind: string, id: string) {
  await d.query(`delete from items where kind = $1 and id = $2`, [kind, id]);
  await bumpCatalog(d);
}

export async function bumpCatalog(d: Db) {
  await kvSet(d, 'catalog_v', Date.now());
  invalidateCatalogCache();
}

/* ---------------- promo-kodlar ---------------- */

export const normCode = (c: unknown) => String(c ?? '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);

export async function getPromo(d: Db, code: string): Promise<Promo | null> {
  if (!code) return null;
  const r = await d.query<{ data: Promo }>(`select data from items where kind = 'promo' and id = $1`, [code]);
  return r[0]?.data || null;
}

export async function usePromo(d: Db, code: string) {
  await d.query(
    `update items set data = jsonb_set(data, '{used}', to_jsonb(coalesce((data->>'used')::int, 0) + 1)), updated_at = now()
     where kind = 'promo' and id = $1`,
    [code],
  );
}

/* ---------------- buyurtmalar ---------------- */

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newOrderId(): string {
  const b = crypto.randomBytes(5);
  return 'AM-' + [...b].map((x) => ALPHA[x % ALPHA.length]).join('');
}

type OrderRow = { id: string; user_id: unknown; status: string; pay_method: string; paid: boolean; total: unknown; data: any };

export function rowToOrder(r: OrderRow): Order {
  return {
    ...(r.data as Order),
    id: r.id,
    userId: Number(r.user_id),
    status: r.status as OrderStatus,
    payMethod: r.pay_method as Order['payMethod'],
    paid: !!r.paid,
    total: Number(r.total),
  };
}

const COLS = `id, user_id, status, pay_method, paid, total, data`;

function orderData(o: Order) {
  const { id: _i, userId: _u, status: _s, payMethod: _p, paid: _pd, total: _t, ...rest } = o;
  return { ...rest, total: o.total };
}

export async function insertOrder(d: Db, o: Order): Promise<Order> {
  for (let i = 0; i < 5; i++) {
    try {
      await d.query(
        `insert into orders (id, user_id, status, pay_method, paid, total, data, created_at, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $8)`,
        [o.id, o.userId, o.status, o.payMethod, o.paid, o.total, JSON.stringify(orderData(o)), o.createdAt],
      );
      return o;
    } catch (e) {
      if (!/duplicate|unique/i.test(String((e as Error).message))) throw e;
      o.id = newOrderId();
    }
  }
  throw new Error('order id collision');
}

export async function getOrder(d: Db, id: string): Promise<Order | null> {
  const r = await d.query<OrderRow>(`select ${COLS} from orders where id = $1`, [id]);
  return r[0] ? rowToOrder(r[0]) : null;
}

export async function userOrders(d: Db, userId: number, limit = 50): Promise<Order[]> {
  const r = await d.query<OrderRow>(`select ${COLS} from orders where user_id = $1 order by created_at desc limit $2`, [
    userId,
    limit,
  ]);
  return r.map(rowToOrder);
}

export async function recentOrderCount(d: Db, userId: number, minutes = 60): Promise<number> {
  const r = await d.query<{ n: unknown }>(
    `select count(*) as n from orders where user_id = $1 and created_at > now() - ($2::int * interval '1 minute')`,
    [userId, minutes],
  );
  return Number(r[0]?.n || 0);
}

/** Saytdagi mijozning buyurtmalari (brauzer kaliti xeshi bo'yicha) */
export async function webOrders(d: Db, web: string, limit = 50): Promise<Order[]> {
  const r = await d.query<OrderRow>(`select ${COLS} from orders where data ? 'web' and data->>'web' = $1 order by created_at desc limit $2`, [web, limit]);
  return r.map(rowToOrder);
}

/** Oxirgi soatda saytdan kelgan buyurtmalar: shu brauzerdan, shu IP dan va jami */
export async function recentWebOrders(d: Db, web: string, ipH: string, minutes = 60) {
  const r = await d.query<{ by_key: unknown; by_ip: unknown; total: unknown }>(
    `select count(*) filter (where data->>'web' = $1) as by_key,
            count(*) filter (where $2 <> '' and data->>'ipH' = $2) as by_ip,
            count(*) as total
     from orders where data ? 'web' and created_at > now() - ($3::int * interval '1 minute')`,
    [web, ipH, minutes],
  );
  return { byKey: Number(r[0]?.by_key || 0), byIp: Number(r[0]?.by_ip || 0), total: Number(r[0]?.total || 0) };
}

/**
 * Saytdagi buyurtmani Telegram foydalanuvchisiga ulaydi (faqat hali hech kimga ulanmagan bo'lsa).
 * Shundan keyin holat haqidagi xabarlar unga bot orqali boradi.
 */
export async function linkWebOrder(
  d: Db,
  id: string,
  user: { id: number; username?: string; first_name?: string; last_name?: string },
): Promise<Order | null> {
  const tgName = [user.first_name, user.last_name].filter(Boolean).join(' ');
  const r = await d.query<OrderRow>(
    `update orders set user_id = $2,
        data = jsonb_set(data, '{customer}', coalesce(data->'customer', '{}'::jsonb) || $3::jsonb) || jsonb_build_object('linkedAt', to_jsonb(now())),
        updated_at = now()
     where id = $1 and user_id = 0 and data ? 'web'
     returning ${COLS}`,
    [id, user.id, JSON.stringify({ ...(user.username ? { username: user.username } : {}), tgName })],
  );
  return r[0] ? rowToOrder(r[0]) : null;
}

export type OrderFilter = 'all' | 'new' | 'active' | 'delivered' | 'cancelled' | 'unpaid' | 'issues';

/** Mijoz "olmadim" degan va hali hal qilinmagan buyurtmalar */
const ISSUE_SQL = `status = 'delivered' and data->'receiveIssue' is not null and data->'received' is null`;

export async function listOrders(
  d: Db,
  opts: { filter: OrderFilter; q?: string; before?: string; limit?: number },
): Promise<Order[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  const p = (v: unknown) => {
    params.push(v);
    return `$${params.length}`;
  };
  switch (opts.filter) {
    case 'new': where.push(`status = 'new'`); break;
    case 'active': where.push(`status in ('confirmed', 'shipping')`); break;
    case 'delivered': where.push(`status = 'delivered'`); break;
    case 'cancelled': where.push(`status = 'cancelled'`); break;
    case 'unpaid': where.push(`status = 'pending_payment'`); break;
    case 'issues': where.push(ISSUE_SQL); break;
    default: where.push(`status <> 'pending_payment'`);
  }
  const q = (opts.q || '').trim();
  if (q) {
    const like = p(`%${q}%`);
    const digits = q.replace(/\D/g, '');
    where.push(
      `(id ilike ${like} or data->'customer'->>'name' ilike ${like}` +
        (digits.length >= 3 ? ` or regexp_replace(data->'customer'->>'phone', '\\D', '', 'g') like ${p(`%${digits}%`)}` : '') +
        `)`,
    );
  }
  if (opts.before) where.push(`created_at < ${p(opts.before)}::timestamptz`);
  const limit = p(Math.min(100, opts.limit || 30));
  const r = await d.query<OrderRow>(
    `select ${COLS} from orders ${where.length ? 'where ' + where.join(' and ') : ''} order by created_at desc limit ${limit}`,
    params,
  );
  return r.map(rowToOrder);
}

/** Holatni o'zgartiradi (faqat kutilgan oldingi holatdan) va tarixga yozadi. */
export async function setOrderStatus(
  d: Db,
  id: string,
  from: OrderStatus,
  to: OrderStatus,
  by?: number,
  extra?: Partial<Pick<Order, 'payMethod' | 'paid'>> & { data?: Record<string, unknown> },
): Promise<Order | null> {
  const h: OrderHistory = { status: to, at: new Date().toISOString(), ...(by ? { by } : {}) };
  const r = await d.query<OrderRow>(
    `update orders set status = $3,
        pay_method = coalesce($5, pay_method),
        paid = coalesce($6, paid),
        data = (jsonb_set(data, '{history}', coalesce(data->'history', '[]'::jsonb) || $4::jsonb)
               || jsonb_build_object('updatedAt', to_jsonb(now()))) || $7::jsonb,
        updated_at = now()
     where id = $1 and status = $2
     returning ${COLS}`,
    [id, from, to, JSON.stringify([h]), extra?.payMethod ?? null, extra?.paid ?? null, JSON.stringify(extra?.data || {})],
  );
  return r[0] ? rowToOrder(r[0]) : null;
}

export async function setOrderPaid(d: Db, id: string, paid: boolean, by?: number, payment?: Order['payment']) {
  const h: OrderHistory = { status: 'paid', at: new Date().toISOString(), ...(by ? { by } : {}) };
  const r = await d.query<OrderRow>(
    `update orders set paid = $2,
        data = case when $2 then jsonb_set(data, '{history}', coalesce(data->'history', '[]'::jsonb) || $3::jsonb) else data end
               || $4::jsonb,
        updated_at = now()
     where id = $1 returning ${COLS}`,
    [id, paid, JSON.stringify([h]), JSON.stringify(payment ? { payment } : {})],
  );
  return r[0] ? rowToOrder(r[0]) : null;
}

export async function patchOrder(d: Db, id: string, patch: Record<string, unknown>) {
  await d.query(`update orders set data = data || $2::jsonb, updated_at = now() where id = $1`, [id, JSON.stringify(patch)]);
}

/**
 * Buyurtma ma'lumotini bitta so'rovda o'zgartiradi: kalitlarni qo'shadi (set), o'chiradi (unset),
 * tarixga voqea yozadi (event). status berilsa — faqat buyurtma shu holatlardan birida bo'lsa o'zgaradi.
 */
export async function updateOrder(
  d: Db,
  id: string,
  opts: { set?: Record<string, unknown>; unset?: string[]; event?: OrderHistory; status?: OrderStatus[] },
): Promise<Order | null> {
  const params: unknown[] = [id, JSON.stringify(opts.set || {}), opts.unset || [], opts.event ? JSON.stringify([opts.event]) : null];
  if (opts.status) params.push(opts.status);
  const r = await d.query<OrderRow>(
    `update orders set
        data = ((case when $4::jsonb is null then data
                      else jsonb_set(data, '{history}', coalesce(data->'history', '[]'::jsonb) || $4::jsonb) end) - $3::text[])
               || $2::jsonb || jsonb_build_object('updatedAt', to_jsonb(now())),
        updated_at = now()
     where id = $1${opts.status ? ' and status = any($5::text[])' : ''}
     returning ${COLS}`,
    params,
  );
  return r[0] ? rowToOrder(r[0]) : null;
}

export async function deleteOrder(d: Db, id: string) {
  await d.query(`delete from orders where id = $1`, [id]);
}

/* ---------------- adminlar ---------------- */

export async function dbAdmins(d: Db | null): Promise<AdminEntry[]> {
  return d ? kvGet<AdminEntry[]>(d, 'admins', []) : [];
}

export async function isAdmin(userId: number): Promise<boolean> {
  if (envAdminUsers().includes(userId)) return true;
  const d = await getDb();
  return (await dbAdmins(d)).some((a) => a.id === userId);
}

/* ---------------- statistika ---------------- */

const TZ = 5 * 3600e3; // O'zbekiston: UTC+5

export async function stats(d: Db) {
  const now = Date.now();
  const dayStart = new Date(Math.floor((now + TZ) / 864e5) * 864e5 - TZ);
  const weekStart = new Date(dayStart.getTime() - 6 * 864e5);
  const monthStart = new Date(dayStart.getTime() - 29 * 864e5);
  const ok = `status not in ('cancelled', 'pending_payment')`;
  const [s] = await d.query<Record<string, unknown>>(
    `select
       count(*) filter (where created_at >= $1 and ${ok}) as today_n,
       coalesce(sum(total) filter (where created_at >= $1 and ${ok}), 0) as today_sum,
       count(*) filter (where created_at >= $2 and ${ok}) as week_n,
       coalesce(sum(total) filter (where created_at >= $2 and ${ok}), 0) as week_sum,
       count(*) filter (where created_at >= $3 and ${ok}) as month_n,
       coalesce(sum(total) filter (where created_at >= $3 and ${ok}), 0) as month_sum,
       count(*) filter (where status = 'new') as new_n,
       count(*) filter (where status in ('confirmed', 'shipping')) as active_n,
       count(*) filter (where ${ISSUE_SQL}) as issue_n
     from orders`,
    [dayStart.toISOString(), weekStart.toISOString(), monthStart.toISOString()],
  );
  const days = await d.query<{ day: string; n: unknown; sum: unknown }>(
    `select to_char(created_at + interval '5 hours', 'YYYY-MM-DD') as day, count(*) as n, coalesce(sum(total), 0) as sum
     from orders where created_at >= $1 and ${ok} group by 1 order by 1`,
    [weekStart.toISOString()],
  );
  const top = await d.query<{ id: string; qty: unknown }>(
    `select item->>'id' as id, sum((item->>'qty')::int) as qty
     from orders, jsonb_array_elements(data->'items') as item
     where created_at >= $1 and ${ok} group by 1 order by 2 desc limit 5`,
    [monthStart.toISOString()],
  );
  const num = (k: string) => Number(s?.[k] || 0);
  const series = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(weekStart.getTime() + i * 864e5 + TZ).toISOString().slice(0, 10);
    const f = days.find((x) => x.day === day);
    return { day, n: Number(f?.n || 0), sum: Number(f?.sum || 0) };
  });
  return {
    today: { n: num('today_n'), sum: num('today_sum') },
    week: { n: num('week_n'), sum: num('week_sum') },
    month: { n: num('month_n'), sum: num('month_sum') },
    newCount: num('new_n'),
    activeCount: num('active_n'),
    issueCount: num('issue_n'),
    series,
    top: top.map((t) => ({ id: t.id, qty: Number(t.qty) })),
  };
}
