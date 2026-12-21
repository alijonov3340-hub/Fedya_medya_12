/**
 * Rasm yuklash: Vercel Blob (BLOB_READ_WRITE_TOKEN bo'lsa) yoki zaxira sifatida ma'lumotlar bazasi.
 * Rasm brauzerda allaqachon kichraytirilgan bo'ladi (WebP/JPEG, ~150 KB).
 */
import crypto from 'node:crypto';
import { put } from '@vercel/blob';
import type { Db } from './db.js';
import { HttpError } from './http.js';

const MAX = 3 * 1024 * 1024;

function sniff(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const;

export const blobEnabled = () => !!(process.env.BLOB_READ_WRITE_TOKEN || '').trim();

export function decodeImage(b64: unknown): { buf: Buffer; mime: keyof typeof EXT } {
  const s = String(b64 || '').replace(/^data:[^,]*,/, '');
  if (!s) throw new HttpError(400, 'no_file');
  const buf = Buffer.from(s, 'base64');
  if (!buf.length || buf.length > MAX) throw new HttpError(413, 'too_large');
  const mime = sniff(buf);
  if (!mime) throw new HttpError(415, 'not_image');
  return { buf, mime };
}

export async function storeImage(d: Db, buf: Buffer, mime: keyof typeof EXT, folder = 'p'): Promise<string> {
  const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 24);
  const name = `${folder}/${hash}.${EXT[mime]}`;
  if (blobEnabled()) {
    const r = await put(name, buf, {
      access: 'public',
      contentType: mime,
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 31536000,
    });
    return r.url;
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
