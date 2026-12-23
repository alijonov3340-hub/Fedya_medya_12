/**
 * Excel: mahsulotlarni faylga yozib admin chatiga yuborish, jadvaldan kelgan mahsulotlarni birdan saqlash,
 * adminning botga yuborgan jadval fayllari (`kv` → `import:files`, oxirgi 10 ta).
 * Jadval tuzilishi — shared/sheet.ts, .xlsx yozuvchi — shared/xlsx.ts.
 */
import crypto from 'node:crypto';
import { productSheets } from '../../shared/sheet.js';
import type { Category, Product } from '../../shared/types.js';
import { writeXlsx } from '../../shared/xlsx.js';
import { cleanProduct } from './clean.js';
import { type Db, kvGet, kvSet } from './db.js';
import { bumpCatalog, loadItems, loadSettings, saveItem } from './data.js';
import { HttpError, str } from './http.js';
import { esc, TgError, tgDownload, tgUpload } from './tg.js';

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** bir so'rovda saqlanadigan mahsulotlar */
export const IMPORT_BATCH = 50;
/** botdan olinadigan fayl hajmi (javob base64 bo'lib boradi; Vercel javobi 4.5 MB gacha) */
const FILE_MAX = 3 * 1024 * 1024;

const today = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10); // Toshkent vaqti

/** Mahsulotlar (yoki bo'sh shablon) .xlsx faylini adminning bot chatiga yuborish */
export async function sendProductsFile(d: Db, chatId: number, origin: string, template: boolean) {
  const [products, categories, s] = await Promise.all([loadItems<Product>(d, 'product'), loadItems<Category>(d, 'category'), loadSettings(d)]);
  const data = writeXlsx(productSheets(template ? [] : products, categories, origin));
  const shop = s.stored.shopName || 'Alif Market';
  const base = shop.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'shop';
  const name = template ? `${base}-shablon.xlsx` : `${base}-mahsulotlar-${today()}.xlsx`;
  const caption = template
    ? `📄 <b>Bo'sh shablon</b>\n\nHar qatorga bitta mahsulot yozing (nomi, bo'limi, narxi — majburiy). «Yo'riqnoma» varag'ida qoidalar bor.\n\nTayyor faylni shu chatga yuboring — yuklash tugmasi chiqadi.`
    : `📦 <b>${esc(shop)}: ${products.length} ta mahsulot</b>\n\nExcel yoki Google Sheets'da tahrirlang (narx, nom, yangi qatorlar), keyin faylni shu chatga qayta yuboring — yuklashni tasdiqlash tugmasi chiqadi.`;
  try {
    await tgUpload('sendDocument', { chat_id: String(chatId), caption, parse_mode: 'HTML' }, { document: { data: new Blob([data as BlobPart], { type: XLSX_MIME }), name } });
  } catch (e) {
    if (e instanceof TgError && (e.code === 403 || e.code === 400)) throw new HttpError(409, 'bot_chat');
    throw new HttpError(502, 'send_failed');
  }
  return { name, count: template ? 0 : products.length, size: data.length };
}

/**
 * Jadvaldan kelgan mahsulotlarni saqlash (bir so'rovda IMPORT_BATCH tagacha). ID si bor mahsulot yangilanadi,
 * yangilari ro'yxat boshiga, fayldagi tartibda qo'yiladi. Har qator uchun natija qaytadi — biri xato bo'lsa, qolganlari saqlanadi.
 */
export async function importProducts(d: Db, list: unknown[]) {
  if (!list.length) throw new HttpError(400, 'empty');
  if (list.length > IMPORT_BATCH) throw new HttpError(400, 'too_many');
  const [products, categories] = await Promise.all([loadItems<Product>(d, 'product'), loadItems<Category>(d, 'category')]);
  const byId = new Map(products.map((p) => [p.id, p]));
  const cats = new Set(categories.map((c) => c.id));
  const found = (x: any) => (x?.id ? byId.get(str(x.id, 60)) || null : null);
  const fresh = list.filter((x) => !found(x)).length;
  let sort = products.reduce((m, p) => Math.min(m, p.sort), 0) - 10 * fresh;
  const results: ({ ok: true; id: string; created: boolean } | { ok: false; error: string })[] = [];
  const saved: Product[] = [];
  for (const x of list) {
    try {
      const existing = found(x);
      const p = cleanProduct(x, existing, cats);
      if (!existing) {
        if (byId.has(p.id)) p.id = `${p.id.slice(0, 34)}-${crypto.randomBytes(2).toString('hex')}`;
        p.sort = sort;
        sort += 10;
      }
      await saveItem(d, 'product', p.id, p.sort, p, false);
      byId.set(p.id, p);
      saved.push(p);
      results.push({ ok: true, id: p.id, created: !existing });
    } catch (e) {
      results.push({ ok: false, error: e instanceof HttpError ? e.code : 'server' });
    }
  }
  if (saved.length) await bumpCatalog(d);
  return { results, products: saved };
}

/* ---------------- botga yuborilgan jadval fayllari ---------------- */

export interface ImportFile { k: string; fileId: string; name: string; size: number; at: string; by: number }

export const isSheetName = (name: string) => /\.(xlsx|csv)$/i.test(name);

export async function rememberImportFile(d: Db, f: Omit<ImportFile, 'k' | 'at'>): Promise<ImportFile> {
  const file: ImportFile = { ...f, k: crypto.randomBytes(9).toString('base64url'), at: new Date().toISOString() };
  const list = await kvGet<ImportFile[]>(d, 'import:files', []);
  await kvSet(d, 'import:files', [file, ...list].slice(0, 10));
  return file;
}

/** Fayl mazmuni (base64) — admin panel uni o'qib, yuklash rejasini ko'rsatadi */
export async function loadImportFile(d: Db, k: string) {
  const f = (await kvGet<ImportFile[]>(d, 'import:files', [])).find((x) => x.k === k);
  if (!f) throw new HttpError(404, 'file_gone');
  try {
    const data = await tgDownload(f.fileId, FILE_MAX);
    return { name: f.name, size: data.length, at: f.at, data: Buffer.from(data).toString('base64') };
  } catch (e) {
    if (e instanceof TgError && e.code === 413) throw new HttpError(413, 'file_big');
    throw new HttpError(502, 'file_failed');
  }
}
