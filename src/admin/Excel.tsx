/**
 * Excel: mahsulotlarni faylga yuklab olish (fayl bot chatiga keladi) va jadvaldan ko'plab mahsulot qo'shish/yangilash.
 * Fayl tanlanadi (yoki botga yuborilgan fayl `?admin=1&ax=<kalit>` orqali ochiladi) → nima o'zgarishi ko'rsatiladi →
 * tasdiqlangach bo'limlar yaratiladi va mahsulotlar 50 tadan saqlanadi.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { buildPlan, findProductTable, type ImportPlan, type PlanRow, type ProductDraft } from '../../shared/sheet';
import type { Category } from '../../shared/types';
import { Icon } from '../components/Icons';
import { Button } from '../components/ui';
import { haptic } from '../lib/telegram';
import { toast } from '../store';
import { adminError, adminPost, loadAdmin, num, refreshShop, sum, useAdmin } from './data';
import { Card, Page, Segmented, useFilePicker } from './kit';
import { useAdminNav } from './nav';
import { readSheetBytes, readSheetFile, SHEET_ERRORS, type SheetData } from './sheetRead';

const ACCEPT = '.xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/comma-separated-values';
const BATCH = 50;

const ROW_ERRORS: Record<string, string> = {
  name: 'nomi yozilmagan',
  category: "bo'lim topilmadi",
  price: "narx noto'g'ri",
  server: 'serverda xatolik',
};

type Filter = 'all' | 'error' | 'new' | 'update';
type Result = { saved: number; created: number; updated: number; failed: { row: number; name: string; error: string }[]; stopped?: string };

const FIELD_NAMES: [keyof ProductDraft, string][] = [
  ['name', 'nomi'], ['description', 'tavsifi'], ['category', "bo'limi"], ['oldPrice', 'eski narxi'], ['sizes', "o'lchamlari"],
  ['colors', 'ranglari'], ['images', 'rasmlari'], ['badge', 'belgisi'], ['inStock', 'sotuvda'], ['active', "ko'rinishi"],
];

/** Yangilanadigan mahsulotda nima o'zgaradi: "Narx: 189 000 → 199 000 · rasmlari, ranglari" */
function changes(r: PlanRow): string {
  const e = r.existing;
  const d = r.draft;
  if (!e || !d) return '';
  const parts: string[] = [];
  if (e.price !== d.price) parts.push(`Narx: ${num(e.price)} → ${num(d.price)}`);
  const other = FIELD_NAMES.filter(([k, _]) => {
    const a = k === 'images' ? e.images.map((i) => i.url) : k === 'colors' ? e.colors.map((c) => [c.id, c.hex, c.name.uz]) : (e as any)[k] ?? null;
    const b = k === 'images' ? d.images.map((i) => i.url) : k === 'colors' ? d.colors.map((c) => [c.id, c.hex, c.name.uz]) : (d as any)[k] ?? null;
    return JSON.stringify(a) !== JSON.stringify(b);
  }).map(([, n]) => n);
  if (other.length) parts.push(`${parts.length ? '' : "O'zgaradi: "}${other.join(', ')}`);
  return parts.join(' · ');
}

const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function ExcelPage({ file }: { file?: string }) {
  const data = useAdmin((s) => s.data);
  const nav = useAdminNav();
  const [sending, setSending] = useState<'all' | 'tpl' | null>(null);
  const [sent, setSent] = useState<{ name: string; count: number } | null>(null);
  const [reading, setReading] = useState(false);
  const [sheets, setSheets] = useState<{ name: string; sheets: SheetData[] } | null>(null);
  const [readError, setReadError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [limit, setLimit] = useState(80);
  const [progress, setProgress] = useState<{ done: number; total: number; step: string } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const doneRows = useRef(new Set<number>());
  const catIds = useRef(new Map<string, string>());

  const open = (read: () => Promise<{ name: string; sheets: SheetData[] }>) => {
    setReading(true);
    setReadError('');
    setResult(null);
    setSheets(null);
    doneRows.current = new Set();
    catIds.current = new Map();
    read()
      .then((s) => {
        setSheets(s);
        setFilter('all');
        setLimit(80);
      })
      .catch((e) => setReadError(SHEET_ERRORS[(e as Error).message] || adminError(e)))
      .finally(() => setReading(false));
  };

  const pick = useFilePicker((files) => open(async () => ({ name: files[0].name, sheets: await readSheetFile(files[0]) })), false, ACCEPT);

  // botga yuborilgan fayl
  useEffect(() => {
    if (!file) return;
    open(async () => {
      const r = await adminPost<{ name: string; data: string }>('excel.file', { k: file }, 30000);
      return { name: r.name, sheets: readSheetBytes(b64(r.data)) };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);

  const plan = useMemo<ImportPlan | 'no_table' | null>(() => {
    if (!sheets || !data) return null;
    const table = findProductTable(sheets.sheets);
    if (!table) return 'no_table';
    return buildPlan(table, { products: data.products, categories: data.categories, origin: location.origin });
    // faqat fayl o'zgarganda qayta hisoblanadi (saqlagandan keyin katalog yangilanadi — reja o'zgarmasin)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheets, !!data]);

  const exportFile = async (template: boolean) => {
    setSending(template ? 'tpl' : 'all');
    try {
      const r = await adminPost<{ name: string; count: number }>('excel.export', { template }, 40000);
      setSent(r);
      haptic.success();
    } catch (e) {
      toast(adminError(e));
    } finally {
      setSending(null);
    }
  };

  /* ---------- saqlash ---------- */
  async function apply() {
    if (!plan || plan === 'no_table' || progress) return;
    const rows = plan.rows.filter((r) => (r.kind === 'new' || r.kind === 'update') && r.draft && !doneRows.current.has(r.row));
    const prev = result;
    setResult(null);
    const res: Result = { saved: prev?.saved || 0, created: prev?.created || 0, updated: prev?.updated || 0, failed: [] };
    const total = rows.length + plan.newCategories.filter((c) => !catIds.current.has(`new:${c.key}`)).length;
    let done = 0;
    try {
      // 1) yangi bo'limlar (ota bo'lim oldin)
      for (const c of plan.newCategories) {
        const ref = `new:${c.key}`;
        if (catIds.current.has(ref)) continue;
        setProgress({ done, total, step: `Bo'lim yaratilmoqda: ${c.name}` });
        const parent = c.parent?.startsWith('new:') ? catIds.current.get(c.parent) || null : c.parent;
        const r = await adminPost<{ category: Category }>('category.save', { category: { name: { uz: c.name }, parent, active: true } });
        catIds.current.set(ref, r.category.id);
        done++;
      }
      // 2) mahsulotlar 50 tadan; oxirgi guruh birinchi saqlanadi — yangilari ro'yxatda fayldagi tartibda turadi
      const batches: PlanRow[][] = [];
      for (let i = 0; i < rows.length; i += BATCH) batches.push(rows.slice(i, i + BATCH));
      for (const batch of batches.reverse()) {
        setProgress({ done, total, step: `Saqlanmoqda: ${Math.min(done + batch.length, total)} / ${total}` });
        const products = batch.map((r) => {
          const d = r.draft!;
          return { ...d, category: d.category.startsWith('new:') ? catIds.current.get(d.category) || '' : d.category };
        });
        const out = await adminPost<{ results: ({ ok: true; id: string; created: boolean } | { ok: false; error: string })[] }>('excel.import', { products }, 55000);
        out.results.forEach((x, i) => {
          const r = batch[i];
          doneRows.current.add(r.row);
          if (x.ok) {
            res.saved++;
            if (x.created) res.created++;
            else res.updated++;
          } else res.failed.push({ row: r.row, name: r.name, error: ROW_ERRORS[x.error] || x.error });
        });
        done += batch.length;
      }
      haptic.success();
    } catch (e) {
      res.stopped = `${adminError(e)} Saqlanganlari saqlanib qoldi.`;
      haptic.error();
    } finally {
      setProgress(null);
      res.failed.sort((a, b) => a.row - b.row);
      setResult(res);
      void loadAdmin();
      refreshShop();
    }
  }

  if (!data) return null;

  /* ---------- natija ---------- */
  if (result && sheets) {
    const ok = !result.failed.length && !result.stopped;
    return (
      <Page title="Yuklash natijasi" bar={<Button block onClick={() => nav.replace({ name: 'products' })}>Mahsulotlarga o'tish</Button>}>
        <div className={`adm-xl-result ${ok ? 'is-ok' : 'is-warn'}`}>
          <span className="adm-xl-result-icon">
            <Icon name={ok ? 'check' : 'alert'} size={28} />
          </span>
          <b>{result.saved} ta mahsulot saqlandi</b>
          <p>
            {result.created} ta yangi qo'shildi, {result.updated} ta yangilandi.
            {result.failed.length > 0 && ` ${result.failed.length} ta qator saqlanmadi.`}
          </p>
        </div>
        {result.stopped && (
          <div className="adm-callout is-warn">
            <Icon name="alert" size={18} />
            <div>
              <b>Yuklash to'xtadi:</b> {result.stopped}
              <div className="adm-xl-retry">
                <Button size="md" onClick={() => void apply()}>Qolganini yuklash</Button>
              </div>
            </div>
          </div>
        )}
        {result.failed.length > 0 && (
          <Card title="Saqlanmagan qatorlar">
            <div className="adm-xl-fails">
              {result.failed.map((f) => (
                <div key={f.row}>
                  <span className="adm-xl-rowno">{f.row}</span> {f.name} — <span className="adm-xl-err">{f.error}</span>
                </div>
              ))}
            </div>
          </Card>
        )}
      </Page>
    );
  }

  /* ---------- reja (ko'rib chiqish) ---------- */
  if (sheets && plan && plan !== 'no_table') {
    const count = (k: PlanRow['kind']) => plan.rows.filter((r) => r.kind === k).length;
    const toSave = plan.rows.filter((r) => (r.kind === 'new' || r.kind === 'update') && !doneRows.current.has(r.row));
    const shown = plan.rows.filter((r) => (filter === 'all' ? true : r.kind === filter));
    const saving = !!progress;
    return (
      <Page
        title="Yuklashni tasdiqlash"
        right={
          !saving && (
            <button type="button" className="adm-link" onClick={() => setSheets(null)}>
              Bekor
            </button>
          )
        }
        bar={
          saving ? (
            <div className="adm-xl-progress" role="status">
              <div className="adm-xl-bar">
                <i style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }} />
              </div>
              <span>{progress.step}</span>
            </div>
          ) : (
            <Button block disabled={!toSave.length} onClick={() => void apply()}>
              {toSave.length ? `${toSave.length} ta mahsulotni saqlash` : "Saqlanadigan o'zgarish yo'q"}
            </Button>
          )
        }
      >
        <div className="adm-xl-file">
          <Icon name="layers" size={18} />
          <span>
            <b>{sheets.name}</b>
            <small>
              «{plan.sheet}» varag'i · {plan.rows.length} ta qator
            </small>
          </span>
        </div>

        <div className="adm-xl-sum">
          {([
            ['new', 'Yangi', count('new')],
            ['update', 'Yangilanadi', count('update')],
            ['same', "O'zgarishsiz", count('same')],
            ['error', 'Xato', count('error')],
          ] as const).map(([k, label, n]) => (
            <div key={k} className={`adm-xl-sum-item is-${k}`}>
              <b>{n}</b>
              <span>{label}</span>
            </div>
          ))}
        </div>

        {plan.newCategories.length > 0 && (
          <div className="adm-callout">
            <Icon name="grid" size={18} />
            <div>
              <b>{plan.newCategories.length} ta yangi bo'lim yaratiladi:</b>
              <ul className="adm-xl-list">
                {plan.newCategories.slice(0, 8).map((c) => (
                  <li key={c.key}>{c.label}</li>
                ))}
                {plan.newCategories.length > 8 && <li>yana {plan.newCategories.length - 8} ta…</li>}
              </ul>
              <small className="adm-muted">Nomi yoki joyi xato bo'lsa, faylda to'g'rilang — mavjud bo'limlar ro'yxati faylning «Bo'limlar» varag'ida.</small>
            </div>
          </div>
        )}
        {count('error') > 0 && (
          <div className="adm-callout is-warn">
            <Icon name="alert" size={18} />
            <span>Xato qatorlar saqlanmaydi. Faylni to'g'rilab, qayta yuklashingiz mumkin — qolganlari hozir saqlanadi.</span>
          </div>
        )}
        {plan.unknown.length > 0 && (
          <div className="adm-callout">
            <Icon name="info" size={18} />
            <span>Bu ustunlar tanilmadi va e'tiborsiz qoldiriladi: {plan.unknown.slice(0, 6).map((u) => `«${u}»`).join(', ')}</span>
          </div>
        )}
        {plan.truncated > 0 && (
          <div className="adm-callout is-warn">
            <Icon name="alert" size={18} />
            <span>Bir faylda 2000 tagacha qator olinadi — oxirgi {plan.truncated} ta qator tashlab ketildi. Ularni alohida faylda yuklang.</span>
          </div>
        )}

        <div className="adm-xl-filter">
          <Segmented<Filter>
            value={filter}
            onChange={(f) => {
              setFilter(f);
              setLimit(80);
            }}
            options={[
              { value: 'all', label: 'Hammasi' },
              { value: 'new', label: 'Yangi' },
              { value: 'update', label: 'Yangilanadi' },
              { value: 'error', label: 'Xato' },
            ]}
          />
        </div>

        <div className="adm-xl-rows">
          {shown.slice(0, limit).map((r) => (
            <PlanRowView key={r.row} r={r} done={doneRows.current.has(r.row)} />
          ))}
          {!shown.length && <p className="adm-muted adm-xl-none">Bu turdagi qator yo'q.</p>}
          {shown.length > limit && (
            <Button variant="secondary" size="md" onClick={() => setLimit((n) => n + 200)}>
              Yana {shown.length - limit} ta qator
            </Button>
          )}
        </div>
      </Page>
    );
  }

  /* ---------- bosh sahifa ---------- */
  return (
    <Page title="Excel orqali yuklash">
      <Card title="1. Yuklab olish">
        <p className="adm-xl-text">
          Hamma mahsulotlar Excel faylga yoziladi va <b>bot chatingizga</b> yuboriladi. Uni Excel yoki Google Sheets'da oching: narxlarni o'zgartiring,
          pastiga yangi mahsulotlar qo'shing.
        </p>
        <div className="adm-xl-actions">
          <Button size="md" icon="arrowDown" loading={sending === 'all'} disabled={!!sending} onClick={() => void exportFile(false)}>
            Mahsulotlarni yuklab olish ({data.products.length})
          </Button>
          <Button size="md" variant="secondary" loading={sending === 'tpl'} disabled={!!sending} onClick={() => void exportFile(true)}>
            Bo'sh shablon
          </Button>
        </div>
        {sent && (
          <div className="adm-callout">
            <Icon name="check" size={18} />
            <span>
              <b>{sent.name}</b> bot chatingizga yuborildi. Botni oching — fayl o'sha yerda.
            </span>
          </div>
        )}
      </Card>

      <Card title="2. Yuklash">
        <p className="adm-xl-text">
          Tayyor faylni <b>botga yuboring</b> (eng oson yo'li) yoki shu yerdan tanlang. Avval nimalar qo'shilishi va o'zgarishini ko'rsatamiz —
          tasdiqlamaguningizcha hech narsa saqlanmaydi.
        </p>
        <Button size="md" variant="secondary" icon="upload" loading={reading} disabled={reading} onClick={pick}>
          Fayl tanlash (.xlsx, .csv)
        </Button>
        {readError && (
          <div className="adm-callout is-warn">
            <Icon name="alert" size={18} />
            <span>{readError}</span>
          </div>
        )}
        {plan === 'no_table' && (
          <div className="adm-callout is-warn">
            <Icon name="alert" size={18} />
            <span>
              Faylda mahsulotlar jadvali topilmadi: birinchi qatorda <b>«Nomi»</b> va <b>«Narx»</b> sarlavhalari bo'lishi kerak. Namuna uchun «Bo'sh
              shablon»ni yuklab oling.
            </span>
          </div>
        )}
      </Card>

      <Card title="Qoidalar">
        <ul className="adm-xl-rules">
          <li>
            Majburiy ustunlar: <b>Nomi</b>, <b>Bo'lim</b>, <b>Narx</b>. Qolganlari ixtiyoriy.
          </li>
          <li>
            <b>ID</b> ustuni to'la qator mahsulotni yangilaydi, bo'sh qator — yangi mahsulot qo'shadi.
          </li>
          <li>Bo'lim — to'liq yo'li bilan: «Kiyim › Erkaklar kiyimi › Futbolkalar». Yo'q bo'lim yangi yaratiladi.</li>
          <li>O'lcham va ranglar vergul bilan: «S, M, L» · «Qora, Oq, Bej». Rasmlar — https:// havolalar.</li>
          <li>Fayldan o'chirilgan mahsulot do'kondan o'chmaydi. Faylda yo'q ustun mahsulotda o'zgarmaydi.</li>
        </ul>
      </Card>
    </Page>
  );
}

function PlanRowView({ r, done }: { r: PlanRow; done: boolean }) {
  const d = r.draft;
  const label = done ? 'Saqlandi' : { new: 'Yangi', update: 'Yangilanadi', same: "O'zgarishsiz", error: 'Xato' }[r.kind];
  const ch = r.kind === 'update' ? changes(r) : '';
  return (
    <div className={`adm-xl-row is-${done ? 'done' : r.kind}`}>
      <div className="adm-xl-row-head">
        <span className="adm-xl-rowno">{r.row}</span>
        <b className="adm-xl-name">{r.name}</b>
        <span className={`adm-xl-pill is-${done ? 'done' : r.kind}`}>{label}</span>
      </div>
      {d && (
        <div className="adm-xl-meta">
          <span>{sum(d.price)}</span>
          {d.oldPrice ? <s>{sum(d.oldPrice)}</s> : null}
          {r.categoryLabel && <span className="adm-xl-cat">{r.categoryLabel}{r.newCategory ? ' (yangi)' : ''}</span>}
          {d.images.length > 0 && <span>{d.images.length} rasm</span>}
          {!d.active && <span>yashirin</span>}
          {!d.inStock && <span>tugagan</span>}
        </div>
      )}
      {ch && <div className="adm-xl-change">{ch}</div>}
      {r.errors.map((e) => (
        <div key={e} className="adm-xl-err">
          {e}
        </div>
      ))}
      {r.warnings.map((w) => (
        <div key={w} className="adm-xl-warn">
          {w}
        </div>
      ))}
    </div>
  );
}
