/**
 * Admin: mahsulotlar ro'yxati va mahsulot tahrirlash sahifasi.
 */
import { useMemo, useState } from 'react';
import { COLOR_PRESETS, SIZE_PRESETS } from '../../shared/shop';
import type { Art, Badge, Color, L10n, Product, ProductImage, SizeChartId } from '../../shared/types';
import { Icon } from '../components/Icons';
import { Img, ProductMedia } from '../components/Media';
import { Button, IconButton, Sheet, Spinner } from '../components/ui';
import { confirmDialog, haptic } from '../lib/telegram';
import { toast } from '../store';
import { adminError, adminPost, patchData, refreshShop, sum, useAdmin } from './data';
import {
  ArtPicker, Card, EmptyBox, Field, L10nInput, MoneyInput, MoveButtons, moveItem, Page, Segmented, Select, same, SwitchRow, TextInput,
  uploadErrorText, uploadImage, useFilePicker, useLeaveGuard,
} from './kit';
import { CategoryField, CategoryPicker, useAdminTree } from './Categories';
import { ChannelPostSheet } from './Channel';
import { useAdminNav } from './nav';

/* =================== ro'yxat =================== */

export function ProductsPage() {
  const nav = useAdminNav();
  const data = useAdmin((s) => s.data)!;
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [sorting, setSorting] = useState<string[] | null>(null);
  const [menu, setMenu] = useState<Product | null>(null);
  const [posting, setPosting] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);

  const tree = useAdminTree();
  const [catPick, setCatPick] = useState(false);
  const scope = useMemo(() => (cat === 'all' ? null : tree.subtree(cat)), [tree, cat]);
  const catCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of data.products) for (const c of tree.path(p.category)) m.set(c.id, (m.get(c.id) || 0) + 1);
    return m;
  }, [data.products, tree]);
  const byId = useMemo(() => new Map(data.products.map((p) => [p.id, p])), [data.products]);
  const list = useMemo(() => {
    if (sorting) return sorting.map((id) => byId.get(id)!).filter(Boolean);
    const s = q.trim().toLowerCase();
    return data.products.filter(
      (p) => (!scope || scope.has(p.category)) && (!s || [p.name.uz, p.name.ru, p.name.en, p.id].some((x) => (x || '').toLowerCase().includes(s))),
    );
  }, [data.products, q, scope, sorting, byId]);

  const quick = async (p: Product, patch: Partial<Product>, done: string) => {
    setMenu(null);
    try {
      const r = await adminPost<{ product: Product }>('product.save', { product: { ...p, ...patch } });
      patchData((d) => ({ ...d, products: d.products.map((x) => (x.id === p.id ? r.product : x)) }));
      refreshShop();
      haptic.success();
      toast(done);
    } catch (e) {
      toast(adminError(e), { kind: 'error' });
    }
  };

  const remove = async (p: Product) => {
    setMenu(null);
    if (!(await confirmDialog(`«${p.name.uz}» o'chirilsinmi? Buni qaytarib bo'lmaydi.`, "O'chirish", true))) return;
    try {
      await adminPost('product.delete', { id: p.id });
      patchData((d) => ({ ...d, products: d.products.filter((x) => x.id !== p.id) }));
      refreshShop();
      toast("O'chirildi");
    } catch (e) {
      toast(adminError(e), { kind: 'error' });
    }
  };

  const saveOrder = async () => {
    if (!sorting) return;
    setSaving(true);
    try {
      await adminPost('sort', { kind: 'product', ids: sorting });
      patchData((d) => ({ ...d, products: sorting.map((id, i) => ({ ...byId.get(id)!, sort: (i + 1) * 10 })) }));
      refreshShop();
      setSorting(null);
      toast('Tartib saqlandi');
    } catch (e) {
      toast(adminError(e), { kind: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page
      title="Mahsulotlar"
      right={
        sorting ? (
          <button type="button" className="adm-link" onClick={() => setSorting(null)}>
            Bekor
          </button>
        ) : (
          <span className="adm-head-links">
            <button type="button" className="adm-link" onClick={() => nav.push({ name: 'excel' })}>
              <Icon name="layers" size={16} />
              Excel
            </button>
            {data.products.length > 1 && (
              <button
                type="button"
                className="adm-link"
                onClick={() => {
                  setQ('');
                  setCat('all');
                  setSorting(data.products.map((p) => p.id));
                }}
              >
                <Icon name="sort" size={16} />
                Tartib
              </button>
            )}
          </span>
        )
      }
      bar={
        sorting ? (
          <Button block loading={saving} onClick={saveOrder}>
            Tartibni saqlash
          </Button>
        ) : (
          <Button block icon="plus" onClick={() => nav.push({ name: 'product' })} disabled={!data.categories.length}>
            Yangi mahsulot
          </Button>
        )
      }
    >
      {sorting ? (
        <p className="adm-note-line">Strelkalar bilan mahsulotlar tartibini o'zgartiring. Do'konda ham shu tartibda ko'rinadi.</p>
      ) : (
        <>
          <div className="adm-search">
            <label className="search">
              <Icon name="search" size={20} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Mahsulot nomi" inputMode="search" />
              {q && (
                <button type="button" className="search-clear" aria-label="Tozalash" onClick={() => setQ('')}>
                  <Icon name="x" size={16} />
                </button>
              )}
            </label>
          </div>
          <div className="chips">
            <button type="button" className={`chip ${cat === 'all' ? 'is-active' : ''}`} onClick={() => setCat('all')}>
              Hammasi · {data.products.length}
            </button>
            <button type="button" className={`chip ${cat !== 'all' ? 'is-active' : ''}`} onClick={() => setCatPick(true)}>
              {cat !== 'all' && tree.byId.has(cat) ? `${tree.byId.get(cat)!.name.uz} · ${catCounts.get(cat) || 0}` : "Bo'lim bo'yicha"}
              <Icon name="down" size={16} />
            </button>
            {/* tez tanlash: mahsuloti bor yuqori bo'limlar */}
            {cat === 'all' &&
              tree
                .children(null)
                .filter((c) => catCounts.get(c.id))
                .map((c) => (
                  <button key={c.id} type="button" className="chip" onClick={() => setCat(c.id)}>
                    {c.name.uz} · {catCounts.get(c.id)}
                  </button>
                ))}
          </div>
          <CategoryPicker
            open={catPick}
            onClose={() => setCatPick(false)}
            value={cat === 'all' ? null : cat}
            onPick={(id) => setCat(id || 'all')}
            all="Barcha bo'limlar"
            counts={catCounts}
            title="Bo'lim bo'yicha"
          />
        </>
      )}

      {!data.categories.length ? (
        <EmptyBox icon="grid" title="Avval bo'lim yarating" text="Mahsulot qo'shish uchun kamida bitta bo'lim kerak." action={<Button size="md" onClick={() => nav.replace({ name: 'categories' })}>Bo'limlar</Button>} />
      ) : !list.length ? (
        <EmptyBox icon="store" title={q ? 'Hech narsa topilmadi' : "Mahsulot yo'q"} text={q ? '' : '«Yangi mahsulot» tugmasini bosing.'} />
      ) : (
        <div className="adm-list">
          {list.map((p, i) => (
            <div key={p.id} className={`adm-prow ${p.active ? '' : 'is-off'}`}>
              <button type="button" className="adm-prow-main" onClick={() => !sorting && nav.push({ name: 'product', id: p.id })}>
                <span className="thumb adm-thumb">
                  <ProductMedia product={p} />
                </span>
                <span className="adm-prow-text">
                  <b>{p.name.uz}</b>
                  <span className="adm-prow-price">
                    {sum(p.price)}
                    {p.oldPrice ? <s>{sum(p.oldPrice)}</s> : null}
                  </span>
                  <span className="adm-tags">
                    <span>{tree.byId.get(p.category)?.name.uz || '—'}</span>
                    {!p.active && <span className="adm-tag is-off">Yashirin</span>}
                    {!p.inStock && <span className="adm-tag is-warn">Tugagan</span>}
                    {!p.images.length && <span className="adm-tag">Rasmsiz</span>}
                  </span>
                </span>
              </button>
              {sorting ? (
                <MoveButtons index={i} count={list.length} onMove={(a, b) => setSorting(moveItem(sorting, a, b))} />
              ) : (
                <IconButton icon="more" label="Amallar" onClick={() => setMenu(p)} className="adm-more" />
              )}
            </div>
          ))}
        </div>
      )}

      <Sheet open={!!menu} onClose={() => setMenu(null)} title={menu?.name.uz}>
        {menu && (
          <div className="adm-actions">
            <button type="button" onClick={() => { setMenu(null); nav.push({ name: 'product', id: menu.id }); }}>
              <Icon name="edit" size={20} />
              Tahrirlash
            </button>
            <button type="button" onClick={() => void quick(menu, { inStock: !menu.inStock }, menu.inStock ? 'Tugagan deb belgilandi' : 'Sotuvga qaytarildi')}>
              <Icon name={menu.inStock ? 'box' : 'check'} size={20} />
              {menu.inStock ? 'Tugadi deb belgilash' : 'Sotuvga qaytarish'}
            </button>
            <button type="button" onClick={() => void quick(menu, { active: !menu.active }, menu.active ? 'Yashirildi' : "Do'konda ko'rsatildi")}>
              <Icon name={menu.active ? 'eyeOff' : 'eye'} size={20} />
              {menu.active ? 'Yashirish' : "Do'konda ko'rsatish"}
            </button>
            <button type="button" onClick={() => { setMenu(null); setPosting(menu); }}>
              <Icon name="send" size={20} />
              Telegram kanalga joylash
            </button>
            <button type="button" className="is-danger" onClick={() => void remove(menu)}>
              <Icon name="trash" size={20} />
              O'chirish
            </button>
          </div>
        )}
      </Sheet>
      <ChannelPostSheet product={posting} onClose={() => setPosting(null)} />
    </Page>
  );
}

/* =================== tahrirlash =================== */

interface Draft {
  id?: string;
  name: L10n;
  description: L10n;
  category: string;
  price: number | null;
  oldPrice: number | null;
  sizes: string[];
  sizeChart: SizeChartId;
  colors: Color[];
  images: ProductImage[];
  art: Art | null;
  badge: Badge | null;
  inStock: boolean;
  active: boolean;
}

const CHARTS: { value: SizeChartId; label: string }[] = [
  { value: 'tops', label: 'Kiyim' },
  { value: 'waist', label: 'Shim' },
  { value: 'shoes', label: 'Poyabzal' },
  { value: 'none', label: "Yo'q" },
];

const BADGES: { value: string; label: string }[] = [
  { value: '', label: "Yo'q" },
  { value: 'new', label: 'Yangi' },
  { value: 'hit', label: 'Xit' },
  { value: 'sale', label: 'Aksiya' },
];

const MAX_IMAGES = 12;

export function ProductEditor({ id }: { id?: string }) {
  const nav = useAdminNav();
  const data = useAdmin((s) => s.data)!;
  const existing = id ? data.products.find((p) => p.id === id) : undefined;

  const initial = useMemo<Draft>(() => {
    if (existing) {
      const { name, description, category, price, oldPrice, sizes, sizeChart, colors, images, art, badge, inStock, active } = existing;
      return { id: existing.id, name, description, category, price, oldPrice: oldPrice ?? null, sizes, sizeChart: sizeChart || 'none', colors, images, art: art ?? null, badge: badge ?? null, inStock, active };
    }
    return {
      name: { uz: '' }, description: { uz: '' }, category: '', price: null, oldPrice: null,
      sizes: [], sizeChart: 'none', colors: [], images: [], art: null, badge: 'new', inStock: true, active: true,
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [d, setD] = useState<Draft>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [photo, setPhoto] = useState<number | null>(null);
  const [posting, setPosting] = useState(false);
  const [colorSheet, setColorSheet] = useState(false);
  const [newSize, setNewSize] = useState('');
  const dirty = !same(d, initial);
  useLeaveGuard(dirty, nav.pop);

  const set = (patch: Partial<Draft>) => {
    setD((x) => ({ ...x, ...patch }));
    setErrors((e) => {
      const next = { ...e };
      for (const k of Object.keys(patch)) delete next[k];
      return next;
    });
  };

  const pick = useFilePicker(async (files) => {
    const room = MAX_IMAGES - d.images.length - uploading;
    const list = files.slice(0, Math.max(0, room));
    if (files.length > list.length) toast(`Ko'pi bilan ${MAX_IMAGES} ta rasm`, { kind: 'error' });
    setUploadErr(null);
    // Hammasi birdan "yuklanmoqda" ko'rinadi, keyin bittadan yuboriladi
    setUploading((n) => n + list.length);
    let failed = 0;
    for (const f of list) {
      try {
        const img = await uploadImage(f, 'p');
        setD((x) => ({ ...x, images: [...x.images, img] }));
      } catch (e) {
        failed += 1;
        const msg = uploadErrorText(e);
        setUploadErr(failed > 1 ? `${failed} ta rasm yuklanmadi. ${msg}` : list.length > 1 ? `Bitta rasm yuklanmadi. ${msg}` : msg);
        toast(msg, { kind: 'error' });
        haptic.error();
      } finally {
        setUploading((n) => n - 1);
      }
    }
  });

  const discount = d.price && d.oldPrice && d.oldPrice > d.price ? Math.round((1 - d.price / d.oldPrice) * 100) : 0;
  const firstHex = d.colors[0]?.hex || '#1f2023';

  const validate = () => {
    const e: Record<string, string> = {};
    if (!d.name.uz.trim()) e.name = "Nomini o'zbekcha kiriting";
    if (!d.category) e.category = 'Kategoriyani tanlang';
    if (!d.price || d.price <= 0) e.price = 'Narxni kiriting';
    if (d.oldPrice && d.price && d.oldPrice <= d.price) e.oldPrice = 'Eski narx hozirgi narxdan katta bo\'lishi kerak';
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first) {
      haptic.error();
      const els = document.querySelectorAll(`[data-field="${first}"]`);
      els[els.length - 1]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return !first;
  };

  const save = async () => {
    if (uploading) return toast('Rasmlar yuklanib bo\'lishini kuting', { kind: 'error' });
    if (!validate()) return;
    setSaving(true);
    try {
      const body = { ...(existing || {}), ...d, oldPrice: discount ? d.oldPrice : null };
      const r = await adminPost<{ product: Product }>('product.save', { product: body });
      patchData((x) => ({
        ...x,
        products: existing ? x.products.map((p) => (p.id === r.product.id ? r.product : p)) : [r.product, ...x.products],
      }));
      refreshShop();
      haptic.success();
      toast(existing ? 'Saqlandi' : "Mahsulot qo'shildi");
      nav.pop();
    } catch (e) {
      haptic.error();
      toast(adminError(e), { kind: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!existing) return;
    if (!(await confirmDialog(`«${existing.name.uz}» o'chirilsinmi? Buni qaytarib bo'lmaydi.`, "O'chirish", true))) return;
    try {
      await adminPost('product.delete', { id: existing.id });
      patchData((x) => ({ ...x, products: x.products.filter((p) => p.id !== existing.id) }));
      refreshShop();
      toast("O'chirildi");
      nav.pop();
    } catch (e) {
      toast(adminError(e), { kind: 'error' });
    }
  };

  const addSize = () => {
    const s = newSize.trim().slice(0, 16);
    if (!s) return;
    if (!d.sizes.includes(s)) set({ sizes: [...d.sizes, s] });
    setNewSize('');
  };

  const toggleColor = (c: Color) => {
    haptic.select();
    const has = d.colors.some((x) => x.id === c.id);
    set({ colors: has ? d.colors.filter((x) => x.id !== c.id) : [...d.colors, c] });
  };

  const ph = photo != null ? d.images[photo] : null;

  return (
    <Page
      title={existing ? 'Tahrirlash' : 'Yangi mahsulot'}
      bar={
        <Button block loading={saving} disabled={!!existing && !dirty} onClick={save}>
          {existing ? "O'zgarishlarni saqlash" : "Mahsulotni qo'shish"}
        </Button>
      }
    >
      <Card title="Rasmlar" aside={<span className="adm-muted">{d.images.length}/{MAX_IMAGES}</span>}>
        <div className="adm-photos">
          {d.images.map((img, i) => {
            const c = d.colors.find((x) => x.id === img.color);
            return (
              <button key={img.url + i} type="button" className="adm-photo" onClick={() => setPhoto(i)}>
                <Img src={img.thumb || img.url} tone={img.tone} />
                {i === 0 && <span className="adm-photo-main">Asosiy</span>}
                {c && <i className="adm-photo-color" style={{ background: c.hex }} title={c.name.uz} />}
              </button>
            );
          })}
          {Array.from({ length: uploading }, (_, i) => (
            <div key={`u${i}`} className="adm-photo is-loading">
              <Spinner size={22} />
            </div>
          ))}
          {d.images.length + uploading < MAX_IMAGES && (
            <button type="button" className="adm-photo adm-photo-add" onClick={pick}>
              <Icon name="plus" size={22} />
              <span>Rasm qo'shish</span>
            </button>
          )}
        </div>
        {uploadErr && (
          <p className="adm-upload-err" role="alert">
            <Icon name="alert" size={16} />
            <span>{uploadErr}</span>
          </p>
        )}
        <p className="adm-hint">
          {d.images.length
            ? "Birinchi rasm — asosiy. Rasmni bosib, uni rangga bog'lash, asosiy qilish yoki o'chirish mumkin."
            : "Rasm bo'lmasa, do'konda pastdagi illyustratsiya ko'rsatiladi. Yaxshisi — haqiqiy rasm qo'shing."}
        </p>
      </Card>

      <Card title="Asosiy ma'lumot">
        <Field id="name" label="Nomi" error={errors.name}>
          <L10nInput id="name" required value={d.name} onChange={(name) => set({ name })} placeholder="Masalan: Qishki kurtka" maxLength={120} />
        </Field>
        <Field id="description" label="Tavsif" hint="Material, o'lcham bo'yicha maslahat va h.k.">
          <L10nInput id="description" value={d.description} onChange={(description) => set({ description })} multiline rows={4} maxLength={2000} placeholder="Mahsulot haqida" />
        </Field>
        <Field id="category" label="Bo'lim" error={errors.category} hint="Masalan: Elektronika › Smartfonlar va telefonlar">
          <CategoryField
            id="category"
            value={d.category || null}
            onChange={(category) => {
              if (!category) return;
              const c = data.categories.find((x) => x.id === category);
              set({ category, ...(!existing && !d.images.length ? { art: c?.art || null } : {}) });
            }}
          />
        </Field>
      </Card>

      <Card title="Narx">
        <Field id="price" label="Narxi" error={errors.price}>
          <MoneyInput id="price" value={d.price} onChange={(price) => set({ price })} />
        </Field>
        <Field
          id="oldPrice"
          label="Chegirmadan oldingi narx"
          error={errors.oldPrice}
          hint={discount ? `Mijozga −${discount}% chegirma bilan ko'rinadi` : "Ixtiyoriy. To'ldirilsa, eski narx chizilgan holda ko'rinadi."}
          aside={discount ? <span className="adm-badge-sale">−{discount}%</span> : undefined}
        >
          <MoneyInput id="oldPrice" value={d.oldPrice} onChange={(oldPrice) => set({ oldPrice })} placeholder="Bo'sh — chegirma yo'q" />
        </Field>
      </Card>

      <Card title="O'lchamlar" aside={<span className="adm-muted">ixtiyoriy</span>}>
        <p className="adm-hint adm-hint--top">Kiyim va poyabzal uchun. Telefon, idish kabi tovarlarda bo'sh qoldiring.</p>
        <div data-field="sizes">
          <div className="adm-presets">
            <span>Tez tanlash:</span>
            {SIZE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={same(d.sizes, p.sizes) ? 'is-active' : ''}
                onClick={() => {
                  haptic.select();
                  set({ sizes: p.sizes, sizeChart: p.chart });
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
          {d.sizes.length > 0 && (
            <div className="adm-sizes">
              {d.sizes.map((s) => (
                <span key={s} className="adm-size">
                  {s}
                  <button type="button" aria-label={`${s} ni olib tashlash`} onClick={() => set({ sizes: d.sizes.filter((x) => x !== s) })}>
                    <Icon name="x" size={14} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="adm-inline-add">
            <input
              className="input"
              value={newSize}
              maxLength={16}
              placeholder="Masalan: 3XL"
              onChange={(e) => setNewSize(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addSize();
                }
              }}
            />
            <Button size="md" variant="secondary" onClick={addSize} disabled={!newSize.trim()}>
              Qo'shish
            </Button>
          </div>
          {errors.sizes && <span className="field-err">{errors.sizes}</span>}
        </div>
        <Field label="O'lchamlar jadvali" hint="Mahsulot sahifasida «O'lchamlar jadvali» tugmasi chiqadi">
          <Segmented options={CHARTS} value={d.sizeChart} onChange={(sizeChart) => set({ sizeChart })} />
        </Field>
      </Card>

      <Card title="Ranglar" aside={<span className="adm-muted">ixtiyoriy</span>}>
        <div data-field="colors">
          {d.colors.length > 0 && (
            <div className="adm-colors">
              {d.colors.map((c) => (
                <span key={c.id} className="adm-color">
                  <i style={{ background: c.hex }} />
                  {c.name.uz}
                  <button type="button" aria-label={`${c.name.uz} rangini olib tashlash`} onClick={() => toggleColor(c)}>
                    <Icon name="x" size={14} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <Button size="md" variant="secondary" icon="plus" onClick={() => setColorSheet(true)}>
            Rang qo'shish
          </Button>
          {errors.colors && <span className="field-err">{errors.colors}</span>}
        </div>
      </Card>

      {!d.images.length && (
        <Card title="Illyustratsiya" aside={<span className="adm-muted">rasm o'rniga</span>}>
          <ArtPicker value={d.art} color={firstHex} onChange={(art) => set({ art })} allowNone />
        </Card>
      )}

      <Card title="Ko'rinish">
        <Field label="Belgi (kartochkada)">
          <Segmented options={BADGES} value={d.badge || ''} onChange={(v) => set({ badge: (v || null) as Badge | null })} />
        </Field>
        <SwitchRow label="Sotuvda bor" hint="O'chirilsa — «Tugagan» deb ko'rinadi, buyurtma qilib bo'lmaydi" checked={d.inStock} onChange={(inStock) => set({ inStock })} />
        <SwitchRow label="Do'konda ko'rsatish" hint="O'chirilsa — mijozlar bu mahsulotni ko'rmaydi" checked={d.active} onChange={(active) => set({ active })} />
      </Card>

      {existing && (
        <div className="pad">
          <Button block variant="secondary" icon="send" onClick={() => (dirty ? toast("Avval o'zgarishlarni saqlang") : setPosting(true))}>
            Telegram kanalga joylash
          </Button>
        </div>
      )}
      <ChannelPostSheet product={posting && existing ? existing : null} onClose={() => setPosting(false)} />

      {existing && (
        <div className="pad adm-danger-zone">
          <Button block variant="danger" icon="trash" onClick={remove}>
            Mahsulotni o'chirish
          </Button>
        </div>
      )}

      <Sheet open={photo != null} onClose={() => setPhoto(null)} title="Rasm">
        {ph && photo != null && (
          <div className="adm-photo-sheet">
            <div className="adm-photo-big">
              <Img src={ph.url} tone={ph.tone} fit="contain" />
            </div>
            {d.colors.length > 0 && (
              <Field label="Qaysi rang uchun?">
                <div className="adm-color-pick">
                  <button
                    type="button"
                    className={!ph.color ? 'is-active' : ''}
                    onClick={() => set({ images: d.images.map((x, i) => (i === photo ? { ...x, color: undefined } : x)) })}
                  >
                    Barcha ranglar
                  </button>
                  {d.colors.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={ph.color === c.id ? 'is-active' : ''}
                      onClick={() => set({ images: d.images.map((x, i) => (i === photo ? { ...x, color: c.id } : x)) })}
                    >
                      <i style={{ background: c.hex }} />
                      {c.name.uz}
                    </button>
                  ))}
                </div>
              </Field>
            )}
            <div className="adm-actions">
              {photo > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    set({ images: moveItem(d.images, photo, 0) });
                    setPhoto(null);
                  }}
                >
                  <Icon name="sparkles" size={20} />
                  Asosiy rasm qilish
                </button>
              )}
              <button
                type="button"
                className="is-danger"
                onClick={() => {
                  set({ images: d.images.filter((_, i) => i !== photo) });
                  setPhoto(null);
                }}
              >
                <Icon name="trash" size={20} />
                Rasmni olib tashlash
              </button>
            </div>
          </div>
        )}
      </Sheet>

      <ColorSheet open={colorSheet} onClose={() => setColorSheet(false)} colors={d.colors} onToggle={toggleColor} onAdd={(c) => set({ colors: [...d.colors, c] })} />
    </Page>
  );
}

function ColorSheet({ open, onClose, colors, onToggle, onAdd }: { open: boolean; onClose: () => void; colors: Color[]; onToggle: (c: Color) => void; onAdd: (c: Color) => void }) {
  const [name, setName] = useState('');
  const [hex, setHex] = useState('#4a6b8a');
  const custom = () => {
    const n = name.trim();
    if (!n) return;
    const id = `${n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'rang'}-${hex.slice(1, 5)}`;
    onAdd({ id, name: { uz: n }, hex });
    setName('');
    toast(`«${n}» qo'shildi`);
  };
  return (
    <Sheet open={open} onClose={onClose} title="Ranglar" footer={<Button block onClick={onClose}>Tayyor</Button>}>
      <div className="adm-swatches">
        {COLOR_PRESETS.map((c) => {
          const on = colors.some((x) => x.id === c.id);
          return (
            <button key={c.id} type="button" className={`adm-swatch ${on ? 'is-active' : ''}`} onClick={() => onToggle(c)}>
              <i style={{ background: c.hex }}>{on && <Icon name="check" size={16} stroke={3} />}</i>
              <small>{c.name.uz}</small>
            </button>
          );
        })}
      </div>
      <Field label="Boshqa rang" hint="Ro'yxatda bo'lmasa — nomini yozing va rangini tanlang">
        <div className="adm-inline-add">
          <label className="adm-hex" style={{ background: hex }}>
            <input type="color" value={hex} onChange={(e) => setHex(e.target.value)} aria-label="Rang" />
          </label>
          <input className="input" value={name} maxLength={40} placeholder="Masalan: Moviy" onChange={(e) => setName(e.target.value)} />
          <Button size="md" variant="secondary" onClick={custom} disabled={!name.trim()}>
            Qo'shish
          </Button>
        </div>
      </Field>
    </Sheet>
  );
}
