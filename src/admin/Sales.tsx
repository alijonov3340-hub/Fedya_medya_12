/**
 * Admin: aksiyalar — muddatli chegirmalar. Boshlanish va tugash vaqti (Toshkent vaqti), chegirma foizi, mahsulotlar
 * (tanlab yoki butun bo'lim), bosh sahifada kartasi. Narx aksiya vaqtida o'zi pasayadi va tugagach qaytadi.
 */
import { useMemo, useState } from 'react';
import { applySales, saleProductIds, salePrice, saleState, type SaleState } from '../../shared/sale';
import type { L10n, Product, Sale } from '../../shared/types';
import { Icon } from '../components/Icons';
import { ProductMedia } from '../components/Media';
import { Button, Sheet } from '../components/ui';
import { confirmDialog, haptic } from '../lib/telegram';
import { SaleHero, useNow } from '../screens/Sale';
import { toast } from '../store';
import { adminError, adminPost, patchData, refreshShop, sum, useAdmin } from './data';
import { Card, EmptyBox, Field, L10nInput, Page, Segmented, same, SwitchRow, uploadErrorText, uploadImage, useFilePicker, useLeaveGuard } from './kit';
import { CategoryPicker, useAdminTree } from './Categories';
import { pathLabel } from '../../shared/tree';
import { useAdminNav } from './nav';

/* ---------------- vaqt: Toshkent (UTC+5) ---------------- */

const TZ = 5 * 3600_000;
/** ISO → "2026-12-25T10:00" (Toshkent vaqti, datetime-local uchun) */
export const toLocal = (iso: string | null | undefined) => (iso ? new Date(Date.parse(iso) + TZ).toISOString().slice(0, 16) : '');
/** "2026-12-25T10:00" (Toshkent) → ISO */
export const fromLocal = (v: string) => (v ? new Date(`${v}:00+05:00`).toISOString() : null);
const MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek'];
/** "25-dek, 10:00" (Toshkent vaqti) */
export function tashkent(iso: string): string {
  const d = new Date(Date.parse(iso) + TZ);
  return `${d.getUTCDate()}-${MONTHS[d.getUTCMonth()]}, ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}
/** Bugun 23:59 (Toshkent) / N kundan keyin 23:59 */
const endOfDay = (days: number) => {
  const d = new Date(Date.now() + TZ + days * 864e5);
  return `${d.toISOString().slice(0, 10)}T23:59`;
};

const STATE: Record<SaleState, { text: string; kind: 'ok' | 'warn' | 'off' }> = {
  live: { text: 'Davom etmoqda', kind: 'ok' },
  scheduled: { text: 'Rejada', kind: 'warn' },
  ended: { text: 'Tugagan', kind: 'off' },
  off: { text: "O'chirilgan", kind: 'off' },
};

export function period(s: { start?: string | null; end?: string | null }) {
  if (s.start && s.end) return `${tashkent(s.start)} — ${tashkent(s.end)}`;
  if (s.end) return `${tashkent(s.end)} gacha`;
  if (s.start) return `${tashkent(s.start)} dan`;
  return 'Muddatsiz';
}

/* =================== ro'yxat =================== */

export function SalesPage() {
  const nav = useAdminNav();
  const data = useAdmin((s) => s.data)!;
  const now = useNow(true, 30000);
  const sales = data.sales || [];
  const order: SaleState[] = ['live', 'scheduled', 'off', 'ended'];
  const list = [...sales].sort((a, b) => order.indexOf(saleState(a, now)) - order.indexOf(saleState(b, now)) || b.createdAt.localeCompare(a.createdAt));
  return (
    <Page
      title="Aksiyalar"
      bar={
        <Button block icon="plus" onClick={() => nav.push({ name: 'sale' })}>
          Aksiya qo'shish
        </Button>
      }
    >
      <p className="adm-note-line">
        Aksiya — muddatli chegirma: belgilangan vaqtda tanlangan mahsulotlar narxi o'zi pasayadi, tugagach qaytadi. Bosh sahifada qolgan vaqt
        hisoblagichi bilan chiqadi.
      </p>
      {!list.length ? (
        <EmptyBox icon="tag" title="Aksiya yo'q" text="Masalan: «Yangi yil chegirmasi — 20%, 31-dekabrgacha»." />
      ) : (
        <div className="adm-sales">
          {list.map((s) => {
            const st = STATE[saleState(s, now)];
            const n = saleProductIds(s, data.products, data.categories).size;
            return (
              <button key={s.id} type="button" className={`adm-sale-row is-${saleState(s, now)}`} onClick={() => nav.push({ name: 'sale', id: s.id })}>
                <span className="adm-sale-pct">{s.discount > 0 ? `−${s.discount}%` : <Icon name="tag" size={20} />}</span>
                <span className="adm-sale-main">
                  <b>{s.title.uz}</b>
                  <small>
                    {period(s)} · {n} ta mahsulot
                  </small>
                </span>
                <span className={`adm-sale-state is-${st.kind}`}>{st.text}</span>
              </button>
            );
          })}
        </div>
      )}
    </Page>
  );
}

/* =================== tahrirlash =================== */

type Draft = Omit<Sale, 'id' | 'sort' | 'createdAt'> & { id?: string };

const THEMES = [
  { value: 'gold' as const, label: 'Oltin' },
  { value: 'dark' as const, label: 'Qora' },
  { value: 'light' as const, label: 'Oq' },
];
const QUICK = [10, 15, 20, 25, 30, 40, 50];

export function SaleEditor({ id }: { id?: string }) {
  const nav = useAdminNav();
  const data = useAdmin((s) => s.data)!;
  const tree = useAdminTree();
  const existing = id ? (data.sales || []).find((s) => s.id === id) : undefined;
  const initial = useMemo<Draft>(
    () =>
      existing
        ? { ...existing, subtitle: existing.subtitle || { uz: '' } }
        : { title: { uz: '' }, subtitle: { uz: '' }, discount: 20, products: [], categories: [], start: null, end: fromLocal(endOfDay(6)), theme: 'gold', image: null, home: true, active: true },
    [existing],
  );
  const [d, setD] = useState<Draft>(initial);
  const [err, setErr] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState('');
  const dirty = !same(initial, d);
  useLeaveGuard(dirty, () => nav.pop());
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const now = useNow(true, 30000);

  const ids = useMemo(() => saleProductIds(d, data.products, data.categories), [d, data.products, data.categories]);
  const chosen = data.products.filter((p) => ids.has(p.id));
  // boshqa (davom etayotgan) aksiyadagi mahsulotlar — eng katta chegirma amal qiladi
  const others = useMemo(() => {
    const live = (data.sales || []).filter((s) => s.id !== existing?.id);
    const priced = applySales(data.products, live, data.categories, now);
    return new Map(priced.filter((p) => p.sale).map((p) => [p.id, p.sale!]));
  }, [data.sales, data.products, data.categories, existing?.id, now]);

  const pickImage = useFilePicker(async (files) => {
    setUploading(true);
    setUploadErr('');
    try {
      const r = await uploadImage(files[0], 'b', false);
      set({ image: r.url });
    } catch (e) {
      setUploadErr(uploadErrorText(e));
    } finally {
      setUploading(false);
    }
  }, false);

  const save = async () => {
    const e: Record<string, string> = {};
    if (!d.title.uz.trim()) e.title = "Aksiya nomini o'zbekcha yozing";
    if (d.start && d.end && Date.parse(d.end) <= Date.parse(d.start)) e.end = "Tugash vaqti boshlanishidan keyin bo'lsin";
    else if (d.end && Date.parse(d.end) <= Date.now() && d.active) e.end = "Tugash vaqti o'tib ketgan — keyingi sanani tanlang";
    if (!ids.size) e.products = 'Kamida bitta mahsulot yoki bo\'lim tanlang';
    setErr(e);
    if (Object.keys(e).length) return haptic.error();
    setSaving(true);
    try {
      const r = await adminPost<{ sale: Sale }>('sale.save', { sale: { ...(existing || {}), ...d } });
      patchData((x) => ({ ...x, sales: existing ? (x.sales || []).map((s) => (s.id === r.sale.id ? r.sale : s)) : [...(x.sales || []), r.sale] }));
      refreshShop();
      haptic.success();
      toast(existing ? 'Saqlandi' : "Aksiya qo'shildi");
      nav.pop();
    } catch (e2) {
      toast(adminError(e2), { kind: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!existing || !(await confirmDialog("Aksiya o'chirilsinmi? Narxlar asl holiga qaytadi.", "O'chirish", true))) return;
    try {
      await adminPost('sale.delete', { id: existing.id });
      patchData((x) => ({ ...x, sales: (x.sales || []).filter((s) => s.id !== existing.id) }));
      refreshShop();
      toast("O'chirildi");
      nav.pop();
    } catch (e) {
      toast(adminError(e), { kind: 'error' });
    }
  };

  const preview: Sale = { ...d, id: 'preview', sort: 0, createdAt: '', title: d.title.uz ? d.title : { uz: 'Aksiya nomi' } };
  const st = saleState(d, now);
  return (
    <Page
      title={existing ? 'Aksiya' : 'Yangi aksiya'}
      bar={
        <Button block loading={saving} disabled={!!existing && !dirty} onClick={save}>
          Saqlash
        </Button>
      }
    >
      <div className="adm-banner-live">
        <SaleHero sale={preview} lang="uz" />
        <span className="adm-muted">
          Ko'rinishi · <b className={`adm-sale-state is-${STATE[st].kind}`}>{STATE[st].text}</b>
        </span>
      </div>

      <Card title="Nomi">
        <Field id="title" label="Aksiya nomi" error={err.title}>
          <L10nInput id="title" required value={d.title} onChange={(title) => set({ title })} placeholder="Masalan: Yangi yil chegirmasi" maxLength={60} />
        </Field>
        <Field label="Qo'shimcha matn" hint="Ixtiyoriy">
          <L10nInput value={d.subtitle || { uz: '' }} onChange={(subtitle: L10n) => set({ subtitle })} placeholder="Masalan: Barcha kurtkalarga" maxLength={120} />
        </Field>
      </Card>

      <Card title="Chegirma">
        <div className="adm-sale-quick" role="radiogroup">
          {QUICK.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={d.discount === n} className={d.discount === n ? 'is-active' : ''} onClick={() => set({ discount: n })}>
              −{n}%
            </button>
          ))}
          <button type="button" role="radio" aria-checked={d.discount === 0} className={d.discount === 0 ? 'is-active' : ''} onClick={() => set({ discount: 0 })}>
            Chegirmasiz
          </button>
        </div>
        <Field label="Boshqa foiz" hint={d.discount ? `Masalan: 200 000 so'm → ${sum(salePrice(200000, d.discount))}` : "Narx o'zgarmaydi — faqat mahsulotlar to'plami (masalan, «Bayram sovg'alari»)"}>
          <label className="adm-money adm-sale-pct-input">
            <input
              className="input"
              inputMode="numeric"
              value={d.discount || ''}
              placeholder="0"
              onChange={(e) => set({ discount: Math.min(90, Math.max(0, Number(e.target.value.replace(/\D/g, '')) || 0)) })}
            />
            <span>%</span>
          </label>
        </Field>
      </Card>

      <Card title="Muddat" aside={<span className="adm-muted">Toshkent vaqti</span>}>
        <Field label="Boshlanishi" hint={d.start ? undefined : 'Bo\'sh — saqlangan zahoti boshlanadi'}>
          <input className="input" type="datetime-local" value={toLocal(d.start)} onChange={(e) => set({ start: fromLocal(e.target.value) })} />
        </Field>
        <Field id="end" label="Tugashi" error={err.end} hint={d.end ? undefined : "Bo'sh — o'zingiz o'chirmaguningizcha davom etadi"}>
          <input id="end" className="input" type="datetime-local" value={toLocal(d.end)} onChange={(e) => set({ end: fromLocal(e.target.value) })} />
        </Field>
        <div className="adm-sale-quick is-small">
          {[
            ['Bugun oxirigacha', 0],
            ['3 kun', 2],
            ['1 hafta', 6],
            ['2 hafta', 13],
            ['1 oy', 29],
          ].map(([label, days]) => (
            <button key={label} type="button" onClick={() => set({ end: fromLocal(endOfDay(days as number)) })}>
              {label}
            </button>
          ))}
          {(d.start || d.end) && (
            <button type="button" onClick={() => set({ start: null, end: null })}>
              Muddatsiz
            </button>
          )}
        </div>
      </Card>

      <Card title="Mahsulotlar" aside={<span className="adm-muted">{ids.size} ta</span>}>
        {err.products && !ids.size && <p className="field-err adm-sale-err">{err.products}</p>}
        {d.categories.length > 0 && (
          <div className="adm-sale-cats">
            {d.categories.map((c) => (
              <span key={c} className="adm-sale-cat">
                <Icon name="grid" size={14} />
                {tree.byId.has(c) ? pathLabel(tree, c) : c}
                <button type="button" aria-label="Olib tashlash" onClick={() => set({ categories: d.categories.filter((x) => x !== c) })}>
                  <Icon name="x" size={14} />
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="adm-xl-actions">
          <Button size="md" variant="secondary" icon="plus" onClick={() => setPicking(true)}>
            Mahsulot tanlash
          </Button>
          <Button size="md" variant="secondary" icon="grid" onClick={() => setCatOpen(true)}>
            Butun bo'lim
          </Button>
        </div>
        {chosen.length > 0 && (
          <div className="adm-sale-list">
            {chosen.slice(0, 30).map((p) => {
              const other = others.get(p.id);
              return (
                <div key={p.id} className="adm-sale-item">
                  <span className="thumb adm-thumb">
                    <ProductMedia product={p} />
                  </span>
                  <span className="adm-sale-item-text">
                    <b>{p.name.uz}</b>
                    <small>
                      {d.discount > 0 ? (
                        <>
                          <s>{sum(p.price)}</s> → <b>{sum(salePrice(p.price, d.discount))}</b>
                        </>
                      ) : (
                        sum(p.price)
                      )}
                      {other && other.discount > d.discount && ` · boshqa aksiyada −${other.discount}% (o'sha amal qiladi)`}
                    </small>
                  </span>
                  {d.products.includes(p.id) && (
                    <button type="button" className="adm-icon-btn" aria-label="Olib tashlash" onClick={() => set({ products: d.products.filter((x) => x !== p.id) })}>
                      <Icon name="x" size={17} />
                    </button>
                  )}
                </div>
              );
            })}
            {chosen.length > 30 && <p className="adm-note-line">va yana {chosen.length - 30} ta</p>}
          </div>
        )}
      </Card>

      <Card title="Ko'rinish">
        <Field label="Karta rangi">
          <Segmented options={THEMES} value={d.theme} onChange={(theme) => set({ theme })} />
        </Field>
        <Field label="Rasm" hint="Ixtiyoriy. Keng (gorizontal) rasm yaxshi chiqadi.">
          <div className="adm-xl-actions">
            <Button size="md" variant="secondary" icon="upload" loading={uploading} onClick={pickImage}>
              {d.image ? 'Almashtirish' : 'Rasm yuklash'}
            </Button>
            {d.image && (
              <Button size="md" variant="ghost" onClick={() => set({ image: null })}>
                Olib tashlash
              </Button>
            )}
          </div>
          {uploadErr && (
            <p className="adm-upload-err" role="alert">
              <Icon name="alert" size={16} />
              <span>{uploadErr}</span>
            </p>
          )}
        </Field>
        <SwitchRow label="Bosh sahifada ko'rsatish" hint="Aksiya kartasi va mahsulotlari bosh sahifada chiqadi" checked={d.home} onChange={(home) => set({ home })} />
        <SwitchRow label="Faol" hint="O'chirilsa — narxlar darhol asl holiga qaytadi" checked={d.active} onChange={(active) => set({ active })} />
      </Card>

      {existing && (
        <div className="pad adm-danger-zone">
          <Button block variant="danger" icon="trash" onClick={remove}>
            Aksiyani o'chirish
          </Button>
        </div>
      )}

      <ProductMultiPicker open={picking} onClose={() => setPicking(false)} value={d.products} onChange={(products) => set({ products })} />
      <CategoryPicker
        open={catOpen}
        onClose={() => setCatOpen(false)}
        value={null}
        title="Qaysi bo'lim aksiyada?"
        onPick={(c) => {
          setCatOpen(false);
          if (c && !d.categories.includes(c)) set({ categories: [...d.categories, c] });
        }}
      />
    </Page>
  );
}

/** Bir nechta mahsulotni tanlash oynasi: qidiruv, belgilash, ko'rinayotganlarning hammasini tanlash */
function ProductMultiPicker({ open, onClose, value, onChange }: { open: boolean; onClose: () => void; value: string[]; onChange: (ids: string[]) => void }) {
  const products = useAdmin((s) => s.data?.products) || [];
  const [q, setQ] = useState('');
  const sel = new Set(value);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? products.filter((p) => [p.name.uz, p.name.ru, p.name.en].some((n) => n?.toLowerCase().includes(s))) : products;
  }, [products, q]);
  const allOn = list.length > 0 && list.every((p) => sel.has(p.id));
  const toggle = (p: Product) => onChange(sel.has(p.id) ? value.filter((x) => x !== p.id) : [...value, p.id]);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Mahsulotlarni tanlang"
      className="adm-picker-sheet"
      footer={
        <Button block onClick={onClose}>
          Tayyor ({value.length})
        </Button>
      }
    >
      <label className="search adm-picker-search">
        <Icon name="search" size={18} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Mahsulot nomi" inputMode="search" />
        {q && (
          <button type="button" className="search-clear" aria-label="Tozalash" onClick={() => setQ('')}>
            <Icon name="x" size={14} />
          </button>
        )}
      </label>
      <button
        type="button"
        className="adm-link adm-sale-all"
        onClick={() => onChange(allOn ? value.filter((x) => !list.some((p) => p.id === x)) : [...new Set([...value, ...list.map((p) => p.id)])])}
      >
        <Icon name={allOn ? 'x' : 'check'} size={16} />
        {allOn ? 'Belgilarni olib tashlash' : `Hammasini belgilash (${list.length})`}
      </button>
      <div className="adm-ch-pick">
        {list.map((p) => (
          <button key={p.id} type="button" className={`adm-ch-pick-row ${p.active ? '' : 'is-off'}`} onClick={() => toggle(p)} aria-pressed={sel.has(p.id)}>
            <span className="thumb adm-thumb">
              <ProductMedia product={p} />
            </span>
            <span className="adm-ch-post-text">
              <b>{p.name.uz}</b>
              <small>
                {sum(p.price)}
                {!p.active ? ' · yashirin' : !p.inStock ? ' · tugagan' : ''}
              </small>
            </span>
            <span className={`adm-check ${sel.has(p.id) ? 'is-on' : ''}`} aria-hidden="true">
              {sel.has(p.id) && <Icon name="check" size={15} stroke={2.4} />}
            </span>
          </button>
        ))}
        {!list.length && <p className="adm-note-line">Topilmadi</p>}
      </div>
    </Sheet>
  );
}
