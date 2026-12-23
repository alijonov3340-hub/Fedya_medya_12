/**
 * Jadval faylini o'qish (brauzerda): .xlsx (Excel, Google Sheets, WPS) va .csv (vergul, nuqtali vergul yoki tab;
 * UTF-8 yoki Windows-1251 — ruscha Excel shunday saqlaydi). Natija — varaqlar, har biri qatorlar (matn) ro'yxati.
 */
import { unzipSync } from 'fflate';

export interface SheetData { name: string; rows: string[][] }

const dec = new TextDecoder('utf-8');

const parseXml = (s: string) => new DOMParser().parseFromString(s, 'application/xml');
const all = (n: Document | Element, tag: string) => Array.from(n.getElementsByTagNameNS('*', tag));
const first = (n: Element, tag: string) => n.getElementsByTagNameNS('*', tag)[0] as Element | undefined;

/** "AB12" → 27 (0 dan) */
function colIndex(ref: string): number {
  const m = /^([A-Z]+)/i.exec(ref);
  if (!m) return -1;
  let n = 0;
  for (const ch of m[1].toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** <si> yoki <is>: barcha <t> matnlari (fonetik <rPh> siz) */
function richText(el: Element): string {
  return all(el, 't')
    .filter((t) => t.parentElement?.localName !== 'rPh')
    .map((t) => t.textContent || '')
    .join('');
}

export function readXlsx(data: Uint8Array): SheetData[] {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(data);
  } catch {
    throw new Error('not_xlsx');
  }
  const get = (p: string) => {
    const k = Object.keys(files).find((x) => x.toLowerCase() === p.toLowerCase());
    return k ? dec.decode(files[k]) : null;
  };
  const wb = get('xl/workbook.xml');
  if (!wb) throw new Error('not_xlsx');
  const rels = new Map<string, string>();
  const relXml = get('xl/_rels/workbook.xml.rels');
  if (relXml) for (const r of all(parseXml(relXml), 'Relationship')) rels.set(r.getAttribute('Id') || '', r.getAttribute('Target') || '');
  const shared: string[] = [];
  const ss = get('xl/sharedStrings.xml');
  if (ss) for (const si of all(parseXml(ss), 'si')) shared.push(richText(si));

  const out: SheetData[] = [];
  for (const sh of all(parseXml(wb), 'sheet')) {
    const rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || '';
    let target = rels.get(rid) || '';
    if (!target) continue;
    target = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
    const xml = get(target.replace(/\/\.\//g, '/'));
    if (!xml) continue;
    const rows: string[][] = [];
    for (const row of all(parseXml(xml), 'row')) {
      const ri = Number(row.getAttribute('r') || rows.length + 1) - 1;
      if (ri < 0 || ri > 20000) continue;
      const cells: string[] = [];
      let next = 0;
      for (const c of all(row, 'c')) {
        const ref = c.getAttribute('r');
        const ci = ref ? colIndex(ref) : next;
        next = ci + 1;
        if (ci < 0 || ci > 200) continue;
        const t = c.getAttribute('t');
        const v = first(c, 'v')?.textContent ?? '';
        let val = '';
        if (t === 's') val = shared[Number(v)] ?? '';
        else if (t === 'inlineStr') val = first(c, 'is') ? richText(first(c, 'is')!) : '';
        else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
        else if (t === 'e') val = '';
        else val = v;
        cells[ci] = val;
      }
      rows[ri] = Array.from(cells, (x) => x ?? '');
    }
    out.push({ name: sh.getAttribute('name') || `Sheet${out.length + 1}`, rows: Array.from(rows, (r) => r ?? []) });
  }
  return out;
}

/** CSV: ajratuvchi sarlavha qatoridan aniqlanadi; qo'shtirnoq ichidagi qatorlar va "" saqlanadi */
export function readCsv(data: Uint8Array): SheetData[] {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    text = new TextDecoder('windows-1251').decode(data);
  }
  text = text.replace(/^\ufeff/, '');
  const head = text.slice(0, text.indexOf('\n') > 0 ? text.indexOf('\n') : text.length);
  const delim = [';', ',', '\t'].map((d) => [d, head.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') q = true;
    else if (ch === delim) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return [{ name: 'CSV', rows }];
}

/** Fayl mazmuni bo'yicha: .xlsx — zip (PK..); .xls (eski format) — qo'llab-quvvatlanmaydi; qolgani — CSV */
export function readSheetBytes(buf: Uint8Array): SheetData[] {
  if (buf[0] === 0x50 && buf[1] === 0x4b) return readXlsx(buf);
  if (buf[0] === 0xd0 && buf[1] === 0xcf) throw new Error('xls_old');
  if (buf.subarray(0, 512).some((b) => b === 0)) throw new Error('not_xlsx'); // matn emas
  return readCsv(buf);
}

export async function readSheetFile(file: File): Promise<SheetData[]> {
  if (file.size > 8 * 1024 * 1024) throw new Error('too_big');
  return readSheetBytes(new Uint8Array(await file.arrayBuffer()));
}

export const SHEET_ERRORS: Record<string, string> = {
  not_xlsx: "Fayl o'qilmadi. Excel (.xlsx) yoki CSV fayl ekanini tekshiring.",
  xls_old: "Bu eski Excel formati (.xls). Excel'da «Saqlash › Boshqa format › Excel kitobi (.xlsx)» qilib, qayta tanlang.",
  too_big: 'Fayl juda katta (8 MB dan oshmasin).',
};
