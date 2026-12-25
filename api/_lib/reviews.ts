/**
 * Mijozlar sharhlari va bahosi.
 * Sharhni faqat buyurtmasi yetkazilgan mijoz qoldiradi: bitta buyurtmadagi bitta mahsulotga — bitta sharh
 * (id = "<buyurtma>:<mahsulot>"), keyin uni o'zgartirishi mumkin. Admin javob yozadi, yashiradi yoki o'chiradi.
 * Yashirilgan sharh bahoga ham, ro'yxatga ham kirmaydi.
 */
import { REVIEW_MAX, reviewable } from '../../shared/shop.js';
import type { AdminReview, L10n, MyReview, Order, RatingInfo, Review, ReviewPage, ReviewReply } from '../../shared/types.js';
import type { Db } from './db.js';
import { HttpError, text } from './http.js';

/** Bazadagi sharh ma'lumotlari (data ustuni) */
interface ReviewData {
  text: string;
  anon: boolean;
  /** mijoz ismi va telefoni buyurtmadan (faqat admin ko'radi) */
  customer: { name: string; phone: string };
  size: string;
  colorName: L10n | null;
  reply?: ReviewReply | null;
}

type Row = {
  id: string;
  product_id: string;
  order_id: string;
  user_id: unknown;
  rating: unknown;
  hidden: boolean;
  data: ReviewData;
  created_at: unknown;
  updated_at: unknown;
};

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString());

/** Ochiq ko'rinadigan ism: "Alisher Karimov" → "Alisher K." (mijoz yashirgan bo'lsa — bo'sh) */
export function publicName(full: string, anon: boolean): string {
  if (anon) return '';
  const parts = full.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!parts.length) return '';
  const first = parts[0].slice(0, 24);
  const last = parts[1] ? ` ${[...parts[1]][0].toUpperCase()}.` : '';
  return first + last;
}

const toPublic = (r: Row): Review => ({
  id: r.id,
  rating: Number(r.rating),
  text: r.data.text || '',
  name: publicName(r.data.customer?.name || '', !!r.data.anon),
  size: r.data.size || '',
  colorName: r.data.colorName || null,
  reply: r.data.reply || null,
  createdAt: iso(r.created_at),
});

const toAdmin = (r: Row): AdminReview => ({
  ...toPublic(r),
  productId: r.product_id,
  orderId: r.order_id,
  userId: Number(r.user_id),
  hidden: !!r.hidden,
  anon: !!r.data.anon,
  customer: r.data.customer || { name: '', phone: '' },
  updatedAt: iso(r.updated_at),
});

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Katalog uchun: har mahsulotning bahosi (yashirilganlarsiz) va nechta buyurtmada olingani */
export async function catalogStats(d: Db): Promise<{ rating: Map<string, RatingInfo>; orders: Map<string, number> }> {
  const [rs, os] = await Promise.all([
    d.query<{ id: string; avg: unknown; n: unknown }>(
      `select product_id as id, avg(rating) as avg, count(*) as n from reviews where not hidden group by product_id`,
    ),
    d.query<{ id: string; n: unknown }>(
      `select item->>'id' as id, count(distinct o.id) as n
       from orders o, jsonb_array_elements(o.data->'items') as item
       where o.status not in ('cancelled', 'pending_payment') group by 1`,
    ),
  ]);
  return {
    rating: new Map(rs.map((r) => [r.id, { avg: round1(Number(r.avg)), count: Number(r.n) }])),
    orders: new Map(os.map((r) => [r.id, Number(r.n)])),
  };
}

/** Mahsulot sahifasi: umumiy baho, yulduzlar taqsimoti va sharhlar (yangilari oldin; matnlilari ustun) */
export async function productReviews(d: Db, productId: string, offset = 0, limit = 10): Promise<ReviewPage> {
  const [dist, rows] = await Promise.all([
    d.query<{ rating: unknown; n: unknown }>(
      `select rating, count(*) as n from reviews where product_id = $1 and not hidden group by rating`,
      [productId],
    ),
    d.query<Row>(
      `select * from reviews where product_id = $1 and not hidden
       order by (data->>'text' <> '') desc, created_at desc, id limit $2 offset $3`,
      [productId, limit + 1, offset],
    ),
  ]);
  const dd: ReviewPage['dist'] = [0, 0, 0, 0, 0];
  for (const r of dist) dd[Number(r.rating) - 1] = Number(r.n);
  const count = dd.reduce((a, b) => a + b, 0);
  const avg = count ? round1(dd.reduce((s, n, i) => s + n * (i + 1), 0) / count) : 0;
  return { avg, count, dist: dd, items: rows.slice(0, limit).map(toPublic), more: rows.length > limit };
}

/** Mijozning buyurtmalaridagi o'z sharhlari: buyurtma ID → (mahsulot ID → sharh) */
export async function orderReviews(d: Db, orderIds: string[]): Promise<Map<string, Record<string, MyReview>>> {
  const out = new Map<string, Record<string, MyReview>>();
  if (!orderIds.length) return out;
  const rows = await d.query<Row>(`select * from reviews where order_id = any($1::text[])`, [orderIds]);
  for (const r of rows) {
    const m = out.get(r.order_id) || {};
    m[r.product_id] = { rating: Number(r.rating), text: r.data.text || '', anon: !!r.data.anon, reply: r.data.reply || null };
    out.set(r.order_id, m);
  }
  return out;
}

/**
 * Mijoz sharhi: yangi yoki o'zgartirilgan. Faqat buyurtma egasi, yetkazilgan buyurtma va undagi mahsulot uchun.
 * Admin yashirgan sharh o'zgartirilsa ham yashirin qoladi; admin javobi saqlanadi.
 */
export async function saveReview(
  d: Db,
  o: Order,
  productId: string,
  input: { rating: unknown; text: unknown; anon: unknown },
): Promise<{ review: AdminReview; created: boolean }> {
  if (!reviewable(o)) throw new HttpError(409, 'cannot_review');
  const item = o.items.find((i) => i.id === productId);
  if (!item) throw new HttpError(404, 'not_found');
  const rating = Math.round(Number(input.rating));
  if (!(rating >= 1 && rating <= 5)) throw new HttpError(400, 'rating');
  const data: ReviewData = {
    text: text(input.text, REVIEW_MAX),
    anon: input.anon === true,
    customer: { name: o.customer.name, phone: o.customer.phone },
    size: item.size || '',
    colorName: item.color ? item.colorName : null,
  };
  const id = `${o.id}:${productId}`;
  const rows = await d.query<Row & { created: boolean }>(
    `insert into reviews (id, product_id, order_id, user_id, rating, data)
     values ($1, $2, $3, $4, $5, $6::jsonb)
     on conflict (id) do update set
       rating = excluded.rating,
       data = excluded.data || jsonb_build_object('reply', reviews.data->'reply'),
       updated_at = now()
     returning *, (xmax = 0) as created`,
    [id, productId, o.id, o.userId || 0, rating, JSON.stringify(data)],
  );
  const r = rows[0];
  return { review: toAdmin(r), created: !!r.created };
}

/* ---------------- admin ---------------- */

export type ReviewFilter = 'all' | 'unanswered' | 'low' | 'hidden';

export async function listReviews(d: Db, opts: { filter: ReviewFilter; product?: string; before?: string; limit?: number }) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.filter === 'unanswered') where.push(`not hidden and coalesce(data->'reply'->>'text', '') = ''`);
  if (opts.filter === 'low') where.push(`not hidden and rating <= 3`);
  if (opts.filter === 'hidden') where.push(`hidden`);
  if (opts.product) {
    params.push(opts.product);
    where.push(`product_id = $${params.length}`);
  }
  if (opts.before && !Number.isNaN(Date.parse(opts.before))) {
    params.push(new Date(opts.before).toISOString());
    where.push(`created_at < $${params.length}`);
  }
  params.push(opts.limit || 30);
  const rows = await d.query<Row>(
    `select * from reviews ${where.length ? 'where ' + where.join(' and ') : ''} order by created_at desc, id limit $${params.length}`,
    params,
  );
  return rows.map(toAdmin);
}

export async function reviewCounts(d: Db) {
  const [r] = await d.query<{ total: unknown; unanswered: unknown; avg: unknown; week: unknown }>(
    `select count(*) filter (where not hidden) as total,
            count(*) filter (where not hidden and coalesce(data->'reply'->>'text', '') = '') as unanswered,
            avg(rating) filter (where not hidden) as avg,
            count(*) filter (where created_at >= now() - interval '7 days') as week
     from reviews`,
  );
  return {
    total: Number(r?.total || 0),
    unanswered: Number(r?.unanswered || 0),
    avg: r?.avg == null ? 0 : round1(Number(r.avg)),
    week: Number(r?.week || 0),
  };
}

export async function getReview(d: Db, id: string): Promise<AdminReview | null> {
  const rows = await d.query<Row>(`select * from reviews where id = $1`, [id]);
  return rows[0] ? toAdmin(rows[0]) : null;
}

/** Do'kon javobi (bo'sh matn — javobni olib tashlaydi) */
export async function replyReview(d: Db, id: string, reply: string): Promise<AdminReview | null> {
  const value = reply ? JSON.stringify({ text: reply, at: new Date().toISOString() }) : 'null';
  const rows = await d.query<Row>(
    `update reviews set data = jsonb_set(data, '{reply}', $2::jsonb), updated_at = now() where id = $1 returning *`,
    [id, value],
  );
  return rows[0] ? toAdmin(rows[0]) : null;
}

export async function hideReview(d: Db, id: string, hidden: boolean): Promise<AdminReview | null> {
  const rows = await d.query<Row>(`update reviews set hidden = $2, updated_at = now() where id = $1 returning *`, [id, hidden]);
  return rows[0] ? toAdmin(rows[0]) : null;
}

export async function deleteReview(d: Db, id: string): Promise<boolean> {
  const rows = await d.query(`delete from reviews where id = $1 returning id`, [id]);
  return rows.length > 0;
}

/** Yulduzlar matni: 4 → "★★★★☆" */
export const stars = (n: number) => '★'.repeat(Math.max(0, Math.min(5, n))) + '☆'.repeat(Math.max(0, 5 - Math.min(5, n)));
