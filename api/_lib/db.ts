/**
 * Ma'lumotlar bazasi: Vercel'dagi Neon Postgres (DATABASE_URL).
 * Lokal ishga tushirishda dev-server o'rniga PGlite (xotiradagi Postgres) beradi.
 * Jadvallar birinchi so'rovda o'zi yaratiladi va boshlang'ich ma'lumotlar yoziladi.
 */
import { neon } from '@neondatabase/serverless';
import {
  DEFAULT_PRIVATE,
  DEFAULT_SETTINGS,
  LEGACY_CATEGORIES,
  LEGACY_SHOP_TEXT,
  PHOTO_BANNERS,
  PRODUCT_PHOTOS,
  PRODUCT_PHOTOS_V1,
  PRODUCT_PHOTOS_V2,
  SEED_BANNERS,
  SEED_CATEGORIES,
  SEED_PROMOS,
  seedProducts,
  SHOP_TEXT,
} from '../../shared/seed.js';
import { HttpError } from './http.js';

export type Row = Record<string, any>;
export interface Db {
  query<T = Row>(text: string, params?: unknown[]): Promise<T[]>;
  tx(queries: [string, unknown[]?][]): Promise<Row[][]>;
}

declare global {
  // eslint-disable-next-line no-var
  var __LOCAL_DB__: Db | undefined;
}

export const dbUrl = () =>
  (process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.NEON_DATABASE_URL || '').trim();

function create(): Db | null {
  if (globalThis.__LOCAL_DB__) return globalThis.__LOCAL_DB__;
  const url = dbUrl();
  if (!url) return null;
  const sql = neon(url);
  return {
    query: <T,>(text: string, params: unknown[] = []) => sql.query(text, params) as unknown as Promise<T[]>,
    tx: (qs) => sql.transaction(qs.map(([t, p]) => sql.query(t, p ?? []))) as unknown as Promise<Row[][]>,
  };
}

const SCHEMA_VERSION = 10;

const DDL = [
  `create table if not exists kv (
     key text primary key,
     value jsonb not null,
     updated_at timestamptz not null default now())`,
  `create table if not exists items (
     kind text not null,
     id text not null,
     sort int not null default 0,
     data jsonb not null,
     updated_at timestamptz not null default now(),
     primary key (kind, id))`,
  `create table if not exists orders (
     id text primary key,
     user_id bigint not null,
     status text not null,
     pay_method text not null,
     paid boolean not null default false,
     total bigint not null default 0,
     data jsonb not null,
     created_at timestamptz not null default now(),
     updated_at timestamptz not null default now())`,
  `create index if not exists orders_user_idx on orders (user_id, created_at desc)`,
  `create index if not exists orders_created_idx on orders (created_at desc)`,
  `create table if not exists media (
     id text primary key,
     mime text not null,
     data text not null,
     created_at timestamptz not null default now())`,
  // 2: olib tashlangan SMS (Eskiz) imkoniyatidan qolgan ma'lumotlarni tozalash
  `delete from kv where key in ('sms:token', 'sms:alert')`,
  `update kv set value = value - 'sms' where key = 'private' and value->'sms' is not null`,
  `update orders set data = data - 'sms' where data->'sms' is not null`,
  // 3: saytdan (Telegram'siz) berilgan buyurtmalar — brauzer kaliti bo'yicha tez topish
  `create index if not exists orders_web_idx on orders ((data->>'web'), created_at desc) where data ? 'web'`,
  // 4: bepul rasmli bannerlar — ishlayotgan do'konga bir marta qo'shiladi
  photoBannersSql(),
  // 5: namuna mahsulotlarga rangli fotolar — bir marta, faqat egasi rasm qo'ymagan va nomini o'zgartirmaganlarga
  productPhotosSql(),
  // 6: har rang uchun alohida foto — bir marta, faqat rasmlari hali schema 5 dagidek turgan namunalarga
  productColorPhotosSql(),
  // 7: aniqroq bo'yalgan (-v2) fotolar — bir marta, faqat rasmlari hali schema 6 dagidek turgan namunalarga
  productColorPhotos2Sql(),
  // 8: bo'limlar daraxti (Uzum kabi) — bir marta: yangi bo'limlar qo'shiladi, eski 7 ta kategoriya daraxtga joylanadi
  categoryTreeSql(),
  `create index if not exists items_kind_sort_idx on items (kind, sort, id)`,
  // 9: mijozlar sharhlari va bahosi — bitta buyurtmadagi bitta mahsulotga bitta sharh (id = "<buyurtma>:<mahsulot>")
  `create table if not exists reviews (
     id text primary key,
     product_id text not null,
     order_id text not null,
     user_id bigint not null default 0,
     rating smallint not null check (rating between 1 and 5),
     hidden boolean not null default false,
     data jsonb not null,
     created_at timestamptz not null default now(),
     updated_at timestamptz not null default now())`,
  `create index if not exists reviews_product_idx on reviews (product_id, created_at desc)`,
  `create index if not exists reviews_order_idx on reviews (order_id)`,
  `create index if not exists reviews_created_idx on reviews (created_at desc)`,
  // 10: do'kon — ommaviy bozor: eski "Erkaklar kiyimlari do'koni" shiori va tavsifi yangisiga (faqat egasi o'zgartirmagan bo'lsa)
  shopTextSql(),
];

/**
 * Shior va tavsif (schema 10), bir marta: belgi — kv 'upgrade:shop-text'. Sozlamalardagi shior/tavsifning o'zbekchasi
 * hali eski namunadagidek (LEGACY_SHOP_TEXT) turgan bo'lsa — uch tildagisi ham yangisiga (SHOP_TEXT) almashadi.
 * Egasi o'zi yozgan matnga tegilmaydi. Yangi bazada seed() yangisini o'zi yozadi.
 */
function shopTextSql() {
  const lit = (v: string) => `'${v.replace(/'/g, "''")}'`;
  const j = (v: unknown) => `${lit(JSON.stringify(v))}::jsonb`;
  return `with flag as (
     insert into kv (key, value) values ('upgrade:shop-text', 'true'::jsonb) on conflict do nothing returning 1)
   update kv set value = value
       || case when value->'tagline'->>'uz' = ${lit(LEGACY_SHOP_TEXT.tagline.uz)} then jsonb_build_object('tagline', ${j(SHOP_TEXT.tagline)}) else '{}'::jsonb end
       || case when value->'about'->>'uz' = ${lit(LEGACY_SHOP_TEXT.about.uz)} then jsonb_build_object('about', ${j(SHOP_TEXT.about)}) else '{}'::jsonb end,
     updated_at = now()
   where key = 'settings' and exists (select 1 from flag)`;
}

/**
 * Rasmli bannerlarni (PHOTO_BANNERS) faqat bir marta qo'shadi: belgi — kv 'upgrade:photo-banners'.
 * Egasi keyin ularni o'chirsa yoki o'zgartirsa, keyingi sxema yangilanishlarida qayta qo'shilmaydi.
 * Yangi bazada (hali 'seeded' yo'q) qo'shmaydi — u yerda seed() ularni o'zi qo'shadi.
 * Ma'lumotlar koddagi o'zgarmas qiymatlar (foydalanuvchi kiritgani emas), shuning uchun SQL ichiga yoziladi.
 */
function photoBannersSql() {
  const lit = (v: string) => `'${v.replace(/'/g, "''")}'`;
  const rows = PHOTO_BANNERS.map((b) => `(${lit(b.id)}, ${Number(b.sort)}, ${lit(JSON.stringify(b))}::jsonb)`).join(',\n       ');
  return `with flag as (
     insert into kv (key, value) values ('upgrade:photo-banners', 'true'::jsonb) on conflict do nothing returning 1)
   insert into items (kind, id, sort, data)
   select 'banner', v.id, v.sort, v.data from (values ${rows}) as v(id, sort, data)
   where exists (select 1 from flag) and exists (select 1 from kv where key = 'seeded')
   on conflict do nothing`;
}

/**
 * Namuna mahsulotlarga (PRODUCT_PHOTOS) rangli fotolarni faqat bir marta qo'yadi: belgi — kv 'upgrade:product-photos'.
 * Faqat: mahsulot bor, unda hali birorta rasm yo'q va nomi (uz) seed'dagidek — ya'ni egasi uni o'zgartirmagan.
 * Egasi yuklagan rasmlarga va o'zi qo'shgan mahsulotlarga tegmaydi. Yangi bazada seed() fotolarni o'zi qo'yadi.
 */
function productPhotosSql() {
  const lit = (v: string) => `'${v.replace(/'/g, "''")}'`;
  const rows = seedProducts()
    .filter((p) => p.images.length)
    .map((p) => `(${lit(p.id)}, ${lit(p.name.uz)}, ${lit(JSON.stringify(p.images))}::jsonb)`)
    .join(',\n       ');
  return `with flag as (
     insert into kv (key, value) values ('upgrade:product-photos', 'true'::jsonb) on conflict do nothing returning 1)
   update items i set data = jsonb_set(i.data, '{images}', v.images), updated_at = now()
   from (values ${rows}) as v(id, name, images)
   where i.kind = 'product' and i.id = v.id
     and exists (select 1 from flag) and exists (select 1 from kv where key = 'seeded')
     and i.data->'name'->>'uz' = v.name
     and (case when jsonb_typeof(i.data->'images') = 'array' then jsonb_array_length(i.data->'images') = 0 else true end)`;
}

/**
 * Namuna mahsulotlarda schema 5 fotolari (PRODUCT_PHOTOS_V1) turgan bo'lsa, ularni har rang uchun fotolarga
 * (PRODUCT_PHOTOS) bir marta almashtiradi: belgi — kv 'upgrade:product-colors'.
 * Faqat rasmlar ro'yxati aynan eski namunaga teng bo'lsa (egasi rasm qo'shmagan, o'chirmagan, rangini bog'lamagan).
 * Mahsulotda endi yo'q ranglarning fotolari qo'shilmaydi (egasi rangni olib tashlagan bo'lishi mumkin).
 * Yangi bazada seed() yangi fotolarni o'zi qo'yadi; schema 5 ham endi to'g'ridan-to'g'ri yangilarini qo'yadi.
 */
function productColorPhotosSql() {
  const lit = (v: string) => `'${v.replace(/'/g, "''")}'`;
  const rows = Object.entries(PRODUCT_PHOTOS_V1)
    .filter(([id]) => PRODUCT_PHOTOS[id])
    .map(([id, old]) => `(${lit(id)}, ${lit(JSON.stringify(old))}::jsonb, ${lit(JSON.stringify(PRODUCT_PHOTOS[id]))}::jsonb)`)
    .join(',\n       ');
  return `with flag as (
     insert into kv (key, value) values ('upgrade:product-colors', 'true'::jsonb) on conflict do nothing returning 1),
   v(id, old, images) as (values ${rows}),
   n as (
     select i.id, (
       select jsonb_agg(x.e order by x.o) from jsonb_array_elements(v.images) with ordinality as x(e, o)
       where x.e->>'color' is null
          or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(i.data->'colors') = 'array'
                                                            then i.data->'colors' else '[]'::jsonb end) c
                     where c->>'id' = x.e->>'color')) as images
     from items i join v on i.kind = 'product' and i.id = v.id and i.data->'images' = v.old)
   update items i set data = jsonb_set(i.data, '{images}', n.images), updated_at = now()
   from n
   where i.kind = 'product' and i.id = n.id and n.images is not null
     and exists (select 1 from flag) and exists (select 1 from kv where key = 'seeded')`;
}

/**
 * Namuna mahsulotlarda schema 6 fotolari (PRODUCT_PHOTOS_V2) turgan bo'lsa, ularni aniqroq bo'yalgan fotolarga
 * (PRODUCT_PHOTOS) bir marta almashtiradi: belgi — kv 'upgrade:product-colors-2'.
 * Bazadagi ro'yxat V2 ga (to'liq yoki schema 6 dagidek mahsulot ranglari bo'yicha saralangan holda) aynan teng bo'lsagina —
 * egasi rasm qo'shgan, o'chirgan yoki tartibini o'zgartirgan bo'lsa tegmaydi. Yangi ro'yxat ham mahsulot ranglari bo'yicha saralanadi.
 */
function productColorPhotos2Sql() {
  const lit = (v: string) => `'${v.replace(/'/g, "''")}'`;
  const rows = Object.entries(PRODUCT_PHOTOS_V2)
    .filter(([id]) => PRODUCT_PHOTOS[id])
    .map(([id, old]) => `(${lit(id)}, ${lit(JSON.stringify(old))}::jsonb, ${lit(JSON.stringify(PRODUCT_PHOTOS[id]))}::jsonb)`)
    .join(',\n       ');
  const byColors = (list: string) => `(
       select jsonb_agg(x.e order by x.o) from jsonb_array_elements(${list}) with ordinality as x(e, o)
       where x.e->>'color' is null
          or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(i.data->'colors') = 'array'
                                                            then i.data->'colors' else '[]'::jsonb end) c
                     where c->>'id' = x.e->>'color'))`;
  return `with flag as (
     insert into kv (key, value) values ('upgrade:product-colors-2', 'true'::jsonb) on conflict do nothing returning 1),
   v(id, old, images) as (values ${rows}),
   n as (
     select i.id, v.old, ${byColors('v.old')} as old_f, ${byColors('v.images')} as images
     from items i join v on i.kind = 'product' and i.id = v.id)
   update items i set data = jsonb_set(i.data, '{images}', n.images), updated_at = now()
   from n
   where i.kind = 'product' and i.id = n.id and n.images is not null
     and (i.data->'images' = n.old or i.data->'images' = n.old_f)
     and exists (select 1 from flag) and exists (select 1 from kv where key = 'seeded')`;
}

/**
 * Bo'limlar daraxti (schema 8), bir marta: belgi — kv 'upgrade:category-tree'.
 * 1) SEED_CATEGORIES dagi yangi bo'limlar qo'shiladi (shu ID li bo'lim bo'lsa — tegmaydi).
 * 2) Eski 7 ta kategoriyaga (LEGACY_CATEGORIES) ota bo'lim qo'yiladi — faqat hali ota bo'limi yo'q bo'lsa;
 *    o'zbekcha nomi o'sha paytdagidek turgan bo'lsa, yangi nom ham qo'yiladi ("Oyoq kiyim" → "Erkaklar poyabzali").
 * Tartib (sort), yashirin/faol holati va mahsulotlar o'zgarmaydi. Yangi bazada seed() daraxtni o'zi yozadi.
 */
function categoryTreeSql() {
  const lit = (v: string) => `'${v.replace(/'/g, "''")}'`;
  const fresh = SEED_CATEGORIES.filter((c) => !(c.id in LEGACY_CATEGORIES));
  const ins = fresh.map((c) => `(${lit(c.id)}, ${Number(c.sort)}, ${lit(JSON.stringify(c))}::jsonb)`).join(',\n       ');
  const moves = SEED_CATEGORIES.filter((c) => c.id in LEGACY_CATEGORIES && c.parent)
    .map((c) => `(${lit(c.id)}, ${lit(c.parent!)}, ${lit(LEGACY_CATEGORIES[c.id])}, ${lit(JSON.stringify(c.name))}::jsonb)`)
    .join(',\n       ');
  return `with flag as (
     insert into kv (key, value) values ('upgrade:category-tree', 'true'::jsonb) on conflict do nothing returning 1),
   ok as (select 1 as x where exists (select 1 from flag) and exists (select 1 from kv where key = 'seeded')),
   added as (
     insert into items (kind, id, sort, data)
     select 'category', v.id, v.sort, v.data from (values ${ins}) as v(id, sort, data)
     where exists (select 1 from ok)
     on conflict do nothing returning 1)
   update items i set
     data = i.data || jsonb_build_object('parent', m.parent)
            || case when i.data->'name'->>'uz' = m.old_name then jsonb_build_object('name', m.name) else '{}'::jsonb end,
     updated_at = now()
   from (values ${moves}) as m(id, parent, old_name, name)
   where i.kind = 'category' and i.id = m.id and exists (select 1 from ok)
     and coalesce(i.data->>'parent', '') = ''`;
}

async function seed(d: Db) {
  const done = await d.query(`select 1 from kv where key = 'seeded'`);
  if (done.length) return;
  const qs: [string, unknown[]?][] = [];
  const item = (kind: string, id: string, sort: number, data: unknown) =>
    qs.push([
      `insert into items (kind, id, sort, data) values ($1, $2, $3, $4::jsonb) on conflict do nothing`,
      [kind, id, sort, JSON.stringify(data)],
    ]);
  SEED_CATEGORIES.forEach((c) => item('category', c.id, c.sort, c));
  seedProducts().forEach((p) => item('product', p.id, p.sort, p));
  SEED_BANNERS.forEach((b) => item('banner', b.id, b.sort, b));
  SEED_PROMOS.forEach((p, i) => item('promo', p.code, i * 10, p));
  const kv = (key: string, value: unknown) =>
    qs.push([`insert into kv (key, value) values ($1, $2::jsonb) on conflict do nothing`, [key, JSON.stringify(value)]]);
  kv('settings', DEFAULT_SETTINGS);
  kv('private', DEFAULT_PRIVATE);
  kv('catalog_v', Date.now());
  kv('seeded', true);
  await d.tx(qs);
}

let ready: Promise<Db | null> | null = null;

/** Baza ulanmagan bo'lsa null qaytaradi (ilova namunaviy katalog bilan ishlayveradi). */
export function getDb(): Promise<Db | null> {
  if (!ready) {
    ready = (async () => {
      const d = create();
      if (!d) return null;
      try {
        const r = await d.query<{ value: unknown }>(`select value from kv where key = 'schema'`);
        if (Number(r[0]?.value) === SCHEMA_VERSION) return d;
      } catch {
        /* jadval hali yo'q */
      }
      for (const s of DDL) await d.query(s);
      await seed(d);
      await d.query(
        `insert into kv (key, value) values ('schema', $1::jsonb) on conflict (key) do update set value = excluded.value`,
        [JSON.stringify(SCHEMA_VERSION)],
      );
      return d;
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}

export async function requireDb(): Promise<Db> {
  const d = await getDb();
  if (!d) throw new HttpError(503, 'no_db');
  return d;
}

/* ---------- kalit-qiymat (sozlamalar va h.k.) ---------- */

export async function kvGet<T>(d: Db, key: string, fallback: T): Promise<T> {
  const r = await d.query<{ value: T }>(`select value from kv where key = $1`, [key]);
  return r.length ? (r[0].value as T) : fallback;
}

export async function kvSet(d: Db, key: string, value: unknown) {
  await d.query(
    `insert into kv (key, value, updated_at) values ($1, $2::jsonb, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [key, JSON.stringify(value)],
  );
}

export async function kvDel(d: Db, key: string) {
  await d.query(`delete from kv where key = $1`, [key]);
}
