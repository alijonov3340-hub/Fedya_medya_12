/**
 * Rasm yuklash diagnostikasi: nechta rasm yuklandi va oxirgi xatolar (shaxsiy ma'lumotsiz).
 * Vercel bepul tarifida jurnal 30 daqiqa saqlanadi, shuning uchun oxirgi xatolar bazada turadi
 * va /api/setup sahifasida ko'rinadi.
 */
import { type Db, kvGet, kvSet } from './db.js';
import { str } from './http.js';

export interface UploadIssue {
  at: string;
  /** client — telefonda (rasmni o'qish/yuborish), server — serverda, blob — Vercel Blob (rasm bazaga saqlandi) */
  where: 'client' | 'server' | 'blob';
  code: string;
  stage?: string;
  detail?: string;
  kind?: string;
  mime?: string;
  kb?: number;
  platform?: string;
  version?: string;
}

export interface UploadDiag {
  ok: number;
  failed: number;
  lastOkAt?: string;
  issues: UploadIssue[];
}

const KEY = 'diag:uploads';

export const getUploadDiag = (d: Db) => kvGet<UploadDiag>(d, KEY, { ok: 0, failed: 0, issues: [] });

async function update(d: Db, fn: (x: UploadDiag) => void) {
  try {
    const cur = await getUploadDiag(d);
    cur.issues ||= [];
    fn(cur);
    await kvSet(d, KEY, cur);
  } catch (e) {
    console.error('[diag] saqlab bo\'lmadi', e);
  }
}

export const noteUploadOk = (d: Db) =>
  update(d, (x) => {
    x.ok = (x.ok || 0) + 1;
    x.lastOkAt = new Date().toISOString();
  });

/** fatal=false — muammo bo'ldi, lekin rasm baribir saqlandi (masalan, Blob o'rniga bazaga) */
export function noteUploadIssue(d: Db, raw: Omit<UploadIssue, 'at'>, fatal = true) {
  const issue: UploadIssue = {
    at: new Date().toISOString(),
    where: raw.where,
    code: str(raw.code, 40) || 'unknown',
  };
  for (const k of ['stage', 'kind', 'platform', 'version'] as const) if (raw[k]) issue[k] = str(raw[k], 24);
  if (raw.mime) issue.mime = str(raw.mime, 40);
  if (raw.detail) issue.detail = str(raw.detail, 200);
  if (Number.isFinite(raw.kb)) issue.kb = Math.max(0, Math.round(Number(raw.kb)));
  console.error('[upload]', JSON.stringify(issue));
  return update(d, (x) => {
    if (fatal) x.failed = (x.failed || 0) + 1;
    x.issues = [issue, ...x.issues].slice(0, 12);
  });
}

export const errMessage = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 200);
