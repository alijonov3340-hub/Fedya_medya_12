/**
 * Rasm yuklash: Vercel Blob (BLOB_READ_WRITE_TOKEN bo'lsa) yoki zaxira sifatida ma'lumotlar bazasi.
 * Rasm brauzerda allaqachon kichraytirilgan bo'ladi (WebP/JPEG, ~150 KB).
 */
import crypto from 'node:crypto';
import { put } from '@vercel/blob';
import type { Db } from './db.js';
import { errMessage, noteUploadIssue } from './diag.js';
import { HttpError } from './http.js';

const MAX = 3 * 1024 * 1024;

function sniff(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const;

/**
 * Rasm o'lchamini fayl sarlavhasidan o'qiydi. null — fayl buzilgan (tuzilmasi noto'g'ri).
 * Telefon o'qiy olmagan rasm o'zgarishsiz yuborilganda, buzuq fayl do'konga tushib qolmasligi uchun.
 */
export function imageSize(b: Buffer, mime: keyof typeof EXT): { w: number; h: number } | null {
  try {
    if (mime === 'image/png') {
      if (b.toString('ascii', 12, 16) !== 'IHDR') return null;
      return dims(b.readUInt32BE(16), b.readUInt32BE(20));
    }
    if (mime === 'image/webp') {
      const chunk = b.toString('ascii', 12, 16);
      if (chunk === 'VP8 ') {
        if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
        return dims(b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff);
      }
      if (chunk === 'VP8L') {
        if (b[20] !== 0x2f) return null;
        const bits = b.readUInt32LE(21);
        return dims((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
      }
      if (chunk === 'VP8X') return dims(b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1);
      return null;
    }
    // JPEG: bo'laklar (segment) bo'ylab SOF (o'lcham) bo'lagigacha yuramiz
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const m = b[i + 1];
      if (m === 0xff) {
        i += 1;
        continue;
      }
      if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) {
        i += 2;
        continue;
      }
      if (m === 0xd9 || m === 0xda) return null;
      const len = b.readUInt16BE(i + 2);
      if (len < 2) return null;
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return dims(b.readUInt16BE(i + 7), b.readUInt16BE(i + 5));
      i += 2 + len;
    }
    return null;
  } catch {
    return null;
  }
}

const dims = (w: number, h: number) => (w > 0 && h > 0 && w <= 20000 && h <= 20000 ? { w, h } : null);

export const blobEnabled = () => !!(process.env.BLOB_READ_WRITE_TOKEN || '').trim();

/** Blob ishlamay qolsa, keyingi 5 daqiqa unga urinmasdan to'g'ridan-to'g'ri bazaga saqlanadi */
let blobDownUntil = 0;

export function decodeImage(b64: unknown): { buf: Buffer; mime: keyof typeof EXT } {
  const s = String(b64 || '').replace(/^data:[^,]*,/, '');
  if (!s) throw new HttpError(400, 'no_file');
  const buf = Buffer.from(s, 'base64');
  if (!buf.length || buf.length > MAX) throw new HttpError(413, 'too_large');
  const mime = sniff(buf);
  if (!mime) throw new HttpError(415, 'not_image');
  if (!imageSize(buf, mime)) throw new HttpError(415, 'broken');
  return { buf, mime };
}

export async function storeImage(d: Db, buf: Buffer, mime: keyof typeof EXT, folder = 'p'): Promise<string> {
  const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 24);
  const name = `${folder}/${hash}.${EXT[mime]}`;
  if (blobEnabled() && Date.now() > blobDownUntil) {
    // Blob o'zi ko'p marta qayta urinadi (urinishlar orasida kutadi) — shuning uchun 15 soniyadan
    // keyin kutmasdan bazaga o'tamiz. abort() sababsiz: Blob faqat "AbortError"ni bekor qilish deb biladi.
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        ctrl.abort();
        reject(new Error('Blob 15 soniyada javob bermadi'));
      }, 15_000);
    });
    const job = put(name, buf, {
      access: 'public',
      contentType: mime,
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 31536000,
      abortSignal: ctrl.signal,
    });
    job.catch(() => {}); // kechikib kelgan xato e'tiborsiz qolsin
    try {
      const r = await Promise.race([job, timeout]);
      return r.url;
    } catch (e) {
      // Blob ishlamasa ham rasm yo'qolmasin: bazaga saqlaymiz
      blobDownUntil = Date.now() + 5 * 60_000;
      await noteUploadIssue(d, { where: 'blob', code: 'blob_put', detail: errMessage(e), mime, kb: buf.length / 1024 }, false);
    } finally {
      clearTimeout(timer);
    }
  }
  await d.query(`insert into media (id, mime, data) values ($1, $2, $3) on conflict (id) do nothing`, [
    hash,
    mime,
    buf.toString('base64'),
  ]);
  return `/api/app?r=media&id=${hash}`;
}

export async function readImage(d: Db, id: string): Promise<{ mime: string; buf: Buffer } | null> {
  if (!/^[0-9a-f]{24}$/.test(id)) return null;
  const r = await d.query<{ mime: string; data: string }>(`select mime, data from media where id = $1`, [id]);
  return r[0] ? { mime: r[0].mime, buf: Buffer.from(r[0].data, 'base64') } : null;
}
