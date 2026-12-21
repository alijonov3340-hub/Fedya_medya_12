import type { VercelRequest } from '@vercel/node';
import { isAdmin } from './data.js';
import { HttpError } from './http.js';
import { type TgUser, validateInitData } from './tg.js';

/** Ilova har bir so'rovda `Authorization: tma <initData>` sarlavhasini yuboradi. */
export function getTgUser(req: VercelRequest): TgUser | null {
  const h = String(req.headers.authorization || '');
  if (!h.startsWith('tma ')) return null;
  return validateInitData(h.slice(4))?.user || null;
}

export function requireUser(req: VercelRequest): TgUser {
  const u = getTgUser(req);
  if (!u) throw new HttpError(401, 'auth');
  return u;
}

export async function requireAdmin(req: VercelRequest): Promise<TgUser> {
  const u = requireUser(req);
  if (!(await isAdmin(u.id))) throw new HttpError(403, 'forbidden');
  return u;
}
