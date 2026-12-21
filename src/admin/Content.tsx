/**
 * Admin: kategoriyalar, bannerlar va promo-kodlar.
 */
import { useEffect, useMemo, useState } from 'react';
import { COLOR_PRESETS } from '../../shared/shop';
import type { Art, Banner, BannerAction, Category, L10n, Promo } from '../../shared/types';
import { Icon } from '../components/Icons';
import { Img } from '../components/Media';
import { ProductArt } from '../components/ProductArt';
import { Button, Sheet } from '../components/ui';
import { formatDate } from '../lib/format';
import { confirmDialog, haptic } from '../lib/telegram';
import { BannerCard } from '../screens/Home';
import { toast } from '../store';
import { adminError, adminPost, loadAdmin, patchData, refreshShop, sum, useAdmin } from './data';
import {
  ArtPicker, ART_NAMES, Card, EmptyBox, Field, L10nInput, MoneyInput, MoveButtons, moveItem, Page, Segmented, Select, same, SwitchRow,
  TextInput, uploadErrorText, uploadImage, useFilePicker, useLeaveGuard,
} from './kit';
import { useAdminNav } from './nav';

/** Tartibni o'zgartirish (kategoriya yoki banner) */
async function saveOrder(kind: 'category' | 'banner', ids: string[]) {
  try {
    await adminPost('sort', { kind, ids });
    refreshShop();
  } catch (e) {
    toast(adminError(e), { kind: 'error' });
    void loadAdmin();
  }
}

/* =================== kategoriyalar =================== */

export function CategoriesPage() {
  const data = useAdmin((s) => s.data)!;
  const [edit, setEdit] = useState<Category | 'new' | null>(null);
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const p of data.products) m[p.category] = (m[p.category] || 0) + 1;
    return m;
  }, [data.products]);

  const move = (from: number, to: number) => {
    const next = moveItem(data.categories, from, to).map((c, i) => ({ ...c, sort: (i + 1) * 10 }));
    patchData((d) => ({ ...d, categories: next }));
    void saveOrder('category', next.map((c) => c.id));
  };

  return (
    <Page
      title="Kategoriyalar"
      bar={
        <Button block icon="plus" onClick={() => setEdit('new')}>
          Kategoriya qo'shish
        </Button>
      }
    >
      <p className="adm-note-line">Do'konda shu tartibda ko'rinadi. Strelkalar bilan tartibni o'zgartiring.</p>
      {!data.categories.length ? (
        <EmptyBox icon="grid" title="Kategoriya yo'q" text="Masalan: Futbolkalar, Shimlar, Oyoq kiyim." />
      ) : (
        <div className="adm-list">
          {data.categories.map((c, i) => (
            <div key={c.id} className={`adm-prow ${c.active ? '' : 'is-off'}`}>
              <button type="button" className="adm-prow-main" onClick={() => setEdit(c)}>
                <span className="adm-cat-art">
                  <ProductArt art={c.art || 'tshirt'} color="#3e5c82" />
                </span>
                <span className="adm-prow-text">
                  <b>{c.name.uz}</b>
                  <span className="adm-tags">
                    <span>{counts[c.id] || 0} ta mahsulot</span>
                    {!c.active && <span className="adm-tag is-off">Yashirin</span>}
                  </span>
                </span>
              </button>
              <MoveButtons index={i} count={data.categories.length} onMove={move} />
            </div>
          ))}
        </div>
      )}
      <CategorySheet value={edit} count={edit && edit !== 'new' ? counts[edit.id] || 0 : 0} onClose={() => setEdit(null)} />
    </Page>
  );
}

function CategorySheet({ value, count, onClose }: { value: Category | 'new' | null; count: number; onClose: () => void }) {
  const existing = value && value !== 'new' ? value : null;
  const [name, setName] = useState<L10n>({ uz: '' });
  const [art, setArt] = useState<Art | null>('tshirt');
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!value) return;
    setName(existing ? existing.name : { uz: '' });
    setArt(existing ? existing.art || null : 'tshirt');
    setActive(existing ? existing.active : true);
    setErr('');
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    if (!name.uz.trim()) return setErr("Nomini o'zbekcha kiriting");
    setBusy(true);
    try {
      const r = await adminPost<{ category: Category }>('category.save', { category: { ...(existing || {}), name, art, active } });
      patchData((d) => ({
        ...d,
        categories: existing ? d.categories.map((c) => (c.id === r.category.id ? r.category : c)) : [...d.categories, r.category],
      }));
      refreshShop();
      haptic.success();
      toast(existing ? 'Saqlandi' : "Kategoriya qo'shildi");
      onClose();
    } catch (e) {
      toast(adminError(e), { kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing) return;
    if (count) return toast(`Bu kategoriyada ${count} ta mahsulot bor. Avval ularni boshqa kategoriyaga o'tkazing yoki o'chiring.`, { kind: 'error' });
    if (!(await confirmDialog(`«${existing.name.uz}» kategoriyasi o'chirilsinmi?`, "O'chirish", true))) return;
    try {
      await adminPost('category.delete', { id: existing.id });
      patchData((d) => ({ ...d, categories: d.categories.filter((c) => c.id !== existing.id) }));
      refreshShop();
      toast("O'chirildi");
      onClose();
    } catch (e) {
      toast(adminError(e), { kind: 'error' });
    }
  };

  return (
    <Sheet
      open={!!value}
      onClose={onClose}
      title={existing ? 'Kategoriya' : 'Yangi kategoriya'}
      footer={
        <Button block loading={busy} onClick={save}>
          Saqlash
        </Button>
      }
    >
      <Field id="cat-name" label="Nomi" error={err}>
        <L10nInput
          required
          id="cat-name"
          value={name}
          onChange={(v) => {
            setName(v);
            setErr('');
          }}
          placeholder="Masalan: Kurtkalar"
          maxLength={60}
        />
      </Field>
      <Field label="Rasm (illyustratsiya)">
        <ArtPicker value={art} color="#3e5c82" onChange={setArt} />
      </Field>
      <SwitchRow label="Do'konda ko'rsatish" checked={active} onChange={setActive} />
      {existing && (
        <button type="button" className="adm-delete-link" onClick={remove}>
          <Icon name="trash" size={18} />
          Kategoriyani o'chirish
        </button>
      )}
    </Sheet>
  );
}

/* =================== bannerlar =================== */

export function BannersPage() {
  const nav = useAdminNav();
  const data = useAdmin((s) => s.data)!;

  const move = (from: number, to: number) => {
    const next = moveItem(data.banners, from, to).map((b, i) => ({ ...b, sort: (i + 1) * 10 }));
    patchData((d) => ({ ...d, banners: next }));
    void saveOrder('banner', next.map((b) => b.id));
  };

  const toggle = async (b: Banner) => {
    try {
      const r = await adminPost<{ banner: Banner }>('banner.save', { banner: { ...b, active: !b.active } });
      patchData((d) => ({ ...d, banners: d.banners.map((x) => (x.id === b.id ? r.banner : x)) }));
      refreshShop();
      toast(r.banner.active ? "Banner ko'rsatildi" : 'Banner yashirildi');
    } catch (e) {
      toast(adminError(e), { kind: 'error' });
    }
  };

  return (
    <Page
      title="Bannerlar"
      bar={
        <Button block icon="plus" onClick={() => nav.push({ name: 'banner' })}>
          Banner qo'shish
        </Button>
      }
    >
      <p className="adm-note-line">Bannerlar bosh sahifaning yuqorisida aylanib turadi: aksiyalar, yangi kolleksiyalar va h.k.</p>
      {!data.banners.length ? (
        <EmptyBox icon="megaphone" title="Banner yo'q" text="Birinchi banneringizni qo'shing." />
      ) : (
        <div className="adm-banners">
          {data.banners.map((b, i) => (
            <div key={b.id} className={`adm-brow ${b.active ? '' : 'is-off'}`}>
              <button type="button" className="adm-banner-preview" onClick={() => nav.push({ name: 'banner', id: b.id })}>
                <BannerCard b={b} lang="uz" />
              </button>
              <div className="adm-brow-foot">
                <label className="adm-mini-switch">
                  <input type="checkbox" className="switch" checked={b.active} onChange={() => void toggle(b)} />
                  {b.active ? 'Faol' : 'Yashirin'}
                </label>
                <MoveButtons index={i} count={data.banners.length} onMove={move} />
              </div>
            </div>
          ))}
        </div>
      )}
    </Page>
  );
}

type ActionType = BannerAction['type'];
const ACTIONS: { value: ActionType; label: string }[] = [
  { value: 'none', label: 'Hech narsa' },
  { value: 'collection', label: "To'plam (yangi / xit / chegirma)" },
  { value: 'category', label: 'Kategoriya' },
  { value: 'product', label: 'Mahsulot' },
  { value: 'url', label: 'Havola (sayt yoki kanal)' },
];

const THEMES = [
  { value: 'dark' as const, label: 'Qora' },
  { value: 'light' as const, label: 'Oq' },
  { value: 'gold' as const, label: 'Oltin' },
];

type BannerDraft = Omit<Banner, 'id' | 'sort'> & { id?: string };

export function BannerEditor({ id }: { id?: string }) {
  const nav = useAdminNav();
  const data = useAdmin((s) => s.data)!;
  const existing = id ? data.banners.find((b) => b.id === id) : undefined;
  const initial = useMemo<BannerDraft>(
    () =>
      existing
        ? { id: existing.id, title: existing.title, subtitle: existing.subtitle || { uz: '' }, cta: existing.cta || { uz: '' }, image: existing.image || null, arts: existing.arts || [], theme: existing.theme, action: existing.action, active: existing.active }
        : { title: { uz: '' }, subtitle: { uz: '' }, cta: { uz: "Ko'rish" }, image: null, arts: [{ art: 'hoodie', color: '#5d6443' }], theme: 'dark', action: { type: 'collection', value: 'new' }, active: true },
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const [d, setD] = useState<BannerDraft>(initial);
  const [err, setErr] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [artSlot, setArtSlot] = useState<number | null>(null);
  const dirty = !same(d, initial);
  useLeaveGuard(dirty, nav.pop);
  const set = (patch: Partial<BannerDraft>) => setD((x) => ({ ...x, ...patch }));

  const pickImage = useFilePicker(async ([f]) => {
    setUploading(true);
    setUploadErr(null);
    try {
      const img = await uploadImage(f, 'b', false);
      set({ image: img.url });
    } catch (e) {
      const msg = uploadErrorText(e);
      setUploadErr(msg);
      toast(msg, { kind: 'error' });
      haptic.error();
    } finally {
      setUploading(false);
    }
  }, false);

  const setAction = (type: ActionType) => {
    const a: BannerAction =
      type === 'none' ? { type } : type === 'collection' ? { type, value: 'new' } : type === 'category' ? { type, value: data.categories[0]?.id || '' } : type === 'product' ? { type, value: data.products[0]?.id || '' } : { type, value: 'https://' };
    set({ action: a });
  };

  const save = async () => {
    const e: Record<string, string> = {};
    if (!d.title.uz.trim()) e.title = "Sarlavhani o'zbekcha kiriting";
    if (d.action.type === 'url' && !/^https:\/\/\S+\.\S+/.test(d.action.value)) e.action = 'Havola https:// bilan boshlansin, masalan: https://t.me/kanal';
    setErr(e);
    if (Object.keys(e).length) return haptic.error();
    setSaving(true);
    try {
      const r = await adminPost<{ banner: Banner }>('banner.save', { banner: { ...(existing || {}), ...d } });
      patchData((x) => ({ ...x, banners: existing ? x.banners.map((b) => (b.id === r.banner.id ? r.banner : b)) : [...x.banners, r.banner] }));
      refreshShop();
      haptic.success();
      toast(existing ? 'Saqlandi' : "Banner qo'shildi");
      nav.pop();
    } catch (e2) {
      toast(adminError(e2), { kind: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!existing || !(await confirmDialog("Banner o'chirilsinmi?", "O'chirish", true))) return;
    try {
      await adminPost('banner.delete', { id: existing.id });
      patchData((x) => ({ ...x, banners: x.banners.filter((b) => b.id !== existing.id) }));
      refreshShop();
      toast("O'chirildi");
      nav.pop();
    } catch (e) {
      toast(adminError(e), { kind: 'error' });
    }
  };

  const a = d.action;
  return (
    <Page
      title={existing ? 'Banner' : 'Yangi banner'}
      bar={
        <Button block loading={saving} disabled={(!!existing && !dirty) || uploading} onClick={save}>
          Saqlash
        </Button>
      }
    >
      <div className="adm-banner-live">
        <BannerCard b={{ ...d, id: 'preview', sort: 0, title: d.title.uz ? d.title : { uz: 'Sarlavha' } }} lang="uz" />
        <span className="adm-muted">Ko'rinishi</span>
      </div>

      <Card title="Matn">
        <Field id="title" label="Sarlavha" error={err.title}>
          <L10nInput id="title" required value={d.title} onChange={(title) => set({ title })} placeholder="Masalan: Qishki chegirmalar" maxLength={60} />
        </Field>
        <Field label="Qo'shimcha matn" hint="Qisqa bo'lsin">
          <L10nInput value={d.subtitle || { uz: '' }} onChange={(subtitle) => set({ subtitle })} placeholder="Masalan: 30% gacha arzon" maxLength={120} />
        </Field>
        <Field label="Tugma matni" hint="Bo'sh qolsa — tugma ko'rinmaydi">
          <L10nInput value={d.cta || { uz: '' }} onChange={(cta) => set({ cta })} placeholder="Masalan: Ko'rish" maxLength={30} />
        </Field>
      </Card>

      <Card title="Dizayn">
        <Field label="Fon rangi">
          <Segmented options={THEMES} value={d.theme} onChange={(theme) => set({ theme })} />
        </Field>
        <Field label="Rasm" hint={d.image ? 'Rasm bo\'lsa, matn uning ustida chiqadi.' : 'Ixtiyoriy. Keng (gorizontal) rasm yaxshi chiqadi.'}>
          {d.image ? (
            <div className="adm-banner-image">
              <span className="adm-banner-preview">
                <Img src={d.image} />
              </span>
              <div className="adm-banner-image-actions">
                <Button size="md" variant="secondary" onClick={pickImage} loading={uploading}>
                  Almashtirish
                </Button>
                <Button size="md" variant="ghost" onClick={() => set({ image: null })}>
                  Olib tashlash
                </Button>
              </div>
            </div>
          ) : (
            <Button size="md" variant="secondary" icon="upload" loading={uploading} onClick={pickImage}>
              Rasm yuklash
            </Button>
          )}
          {uploadErr && (
            <p className="adm-upload-err" role="alert">
              <Icon name="alert" size={16} />
              <span>{uploadErr}</span>
            </p>
          )}
        </Field>
        {!d.image && (
          <Field label="Illyustratsiyalar" hint="Rasm bo'lmasa — bannerda kiyim rasmlari chiziladi (2 tagacha)">
            <div className="adm-art-slots">
              {(d.arts || []).map((x, i) => (
                <div key={i} className="adm-art-slot">
                  <button type="button" className="adm-art-box" onClick={() => setArtSlot(i)} aria-label="Almashtirish">
                    <ProductArt art={x.art} color={x.color} />
                  </button>
                  <div className="adm-art-slot-main">
                    <b>{ART_NAMES[x.art]}</b>
                    <div className="adm-dots">
                      {COLOR_PRESETS.slice(0, 8).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          aria-label={c.name.uz}
                          className={x.color === c.hex ? 'is-active' : ''}
                          style={{ background: c.hex }}
                          onClick={() => set({ arts: d.arts!.map((y, j) => (j === i ? { ...y, color: c.hex } : y)) })}
                        />
                      ))}
                    </div>
                  </div>
                  <button type="button" className="adm-icon-btn" aria-label="Olib tashlash" onClick={() => set({ arts: d.arts!.filter((_, j) => j !== i) })}>
                    <Icon name="x" size={17} />
                  </button>
                </div>
              ))}
              {(d.arts || []).length < 2 && (
                <Button size="md" variant="secondary" icon="plus" onClick={() => set({ arts: [...(d.arts || []), { art: 'tshirt', color: '#1f2023' }] })}>
                  Illyustratsiya qo'shish
                </Button>
              )}
            </div>
          </Field>
        )}
      </Card>

      <Card title="Bosilganda">
        <Field id="action" error={err.action}>
          <Select title="Banner bosilganda" value={a.type} options={ACTIONS} onChange={setAction} />
        </Field>
        {a.type === 'collection' && (
          <Field label="Qaysi to'plam">
            <Segmented
              options={[
                { value: 'new', label: 'Yangi' },
                { value: 'hit', label: 'Xit' },
                { value: 'sale', label: 'Chegirma' },
              ]}
              value={a.value}
              onChange={(value) => set({ action: { type: 'collection', value } })}
            />
          </Field>
        )}
        {a.type === 'category' && (
          <Field label="Kategoriya">
            <Select title="Kategoriya" value={a.value || null} options={data.categories.map((c) => ({ value: c.id, label: c.name.uz }))} onChange={(value) => set({ action: { type: 'category', value } })} />
          </Field>
        )}
        {a.type === 'product' && (
          <Field label="Mahsulot">
            <Select title="Mahsulot" value={a.value || null} options={data.products.map((p) => ({ value: p.id, label: p.name.uz, hint: sum(p.price) }))} onChange={(value) => set({ action: { type: 'product', value } })} />
          </Field>
        )}
        {a.type === 'url' && (
          <Field label="Havola" hint="Masalan: https://t.me/kanalingiz yoki https://instagram.com/...">
            <TextInput value={a.value} inputMode="url" maxLength={500} onChange={(value) => set({ action: { type: 'url', value: value.trim() } })} placeholder="https://" />
          </Field>
        )}
        <SwitchRow label="Do'konda ko'rsatish" checked={d.active} onChange={(active) => set({ active })} />
      </Card>

      {existing && (
        <div className="pad adm-danger-zone">
          <Button block variant="danger" icon="trash" onClick={remove}>
            Bannerni o'chirish
          </Button>
        </div>
      )}

      <Sheet open={artSlot != null} onClose={() => setArtSlot(null)} title="Illyustratsiya">
        {artSlot != null && d.arts?.[artSlot] && (
          <ArtPicker
            value={d.arts[artSlot].art}
            color={d.arts[artSlot].color}
            onChange={(art) => {
              if (art) set({ arts: d.arts!.map((y, j) => (j === artSlot ? { ...y, art } : y)) });
              setArtSlot(null);
            }}
          />
        )}
      </Sheet>
    </Page>
  );
}

/* =================== promo-kodlar =================== */

const promoState = (p: Promo): { text: string; kind: 'ok' | 'off' | 'warn' } => {
  if (!p.active) return { text: "O'chirilgan", kind: 'off' };
  if (p.expiresAt && Date.parse(p.expiresAt) < Date.now()) return { text: "Muddati o'tgan", kind: 'warn' };
  if (p.maxUses && p.used >= p.maxUses) return { text: 'Limit tugagan', kind: 'warn' };
  return { text: 'Faol', kind: 'ok' };
};

export function PromosPage() {
  const data = useAdmin((s) => s.data)!;
  const [edit, setEdit] = useState<Promo | 'new' | null>(null);

  return (
    <Page
      title="Promo-kodlar"
      bar={
        <Button block icon="plus" onClick={() => setEdit('new')}>
          Promo-kod yaratish
        </Button>
      }
    >
      <p className="adm-note-line">Mijoz savatda promo-kodni kiritsa, chegirma oladi. Kodni Instagram yoki kanalda ulashing.</p>
      {!data.promos.length ? (
        <EmptyBox icon="percent" title="Promo-kod yo'q" text="Masalan: YANGI10 — 10% chegirma." />
      ) : (
        <div className="adm-list">
          {data.promos.map((p) => {
            const st = promoState(p);
            return (
              <button key={p.code} type="button" className="adm-promo" onClick={() => setEdit(p)}>
                <span className="adm-promo-head">
                  <b className="adm-mono">{p.code}</b>
                  <span className={`adm-tag is-${st.kind}`}>{st.text}</span>
                </span>
                <span className="adm-promo-val">{p.type === 'percent' ? `−${p.value}%` : `−${sum(p.value)}`}</span>
                <span className="adm-promo-meta">
                  {[
                    p.minTotal ? `${sum(p.minTotal)} dan` : '',
                    `${p.used}${p.maxUses ? `/${p.maxUses}` : ''} marta ishlatilgan`,
                    p.expiresAt ? `${formatDate(p.expiresAt, 'uz', false)} gacha` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                {p.note && <span className="adm-promo-note">{p.note}</span>}
              </button>
            );
          })}
        </div>
      )}
      <PromoSheet value={edit} onClose={() => setEdit(null)} />
    </Page>
  );
}

interface PromoDraft { code: string; type: 'percent' | 'fixed'; value: number | null; minTotal: number | null; maxUses: string; expiresAt: string; active: boolean; note: string }

function PromoSheet({ value, onClose }: { value: Promo | 'new' | null; onClose: () => void }) {
  const existing = value && value !== 'new' ? value : null;
  const blank: PromoDraft = { code: '', type: 'percent', value: 10, minTotal: null, maxUses: '', expiresAt: '', active: true, note: '' };
  const [d, setD] = useState<PromoDraft>(blank);
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!value) return;
    setErr({});
    setD(
      existing
        ? {
            code: existing.code, type: existing.type, value: existing.value, minTotal: existing.minTotal || null, maxUses: existing.maxUses ? String(existing.maxUses) : '',
            expiresAt: existing.expiresAt ? existing.expiresAt.slice(0, 10) : '', active: existing.active, note: existing.note || '',
          }
        : blank,
    );
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (patch: Partial<PromoDraft>) => {
    setD((x) => ({ ...x, ...patch }));
    setErr({});
  };

  const save = async () => {
    const e: Record<string, string> = {};
    if (d.code.length < 3) e.code = 'Kamida 3 ta belgi (lotin harflari va raqamlar)';
    if (!d.value || (d.type === 'percent' && d.value > 100)) e.value = d.type === 'percent' ? '1 dan 100 gacha' : 'Summani kiriting';
    setErr(e);
    if (Object.keys(e).length) return haptic.error();
    setBusy(true);
    try {
      const promo = {
        code: d.code, type: d.type, value: d.value, minTotal: d.minTotal || 0, maxUses: Number(d.maxUses) || null,
        // muddat — tanlangan kunning oxirigacha (Toshkent vaqti)
        expiresAt: d.expiresAt ? `${d.expiresAt}T23:59:59+05:00` : null,
        active: d.active, note: d.note,
      };
      const r = await adminPost<{ promo: Promo }>('promo.save', { promo, original: existing?.code || '' });
      patchData((x) => ({
        ...x,
        promos: existing ? x.promos.map((p) => (p.code === existing.code ? r.promo : p)) : [...x.promos, r.promo],
      }));
      haptic.success();
      toast(existing ? 'Saqlandi' : 'Promo-kod yaratildi');
      onClose();
    } catch (e2) {
      toast(adminError(e2), { kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing || !(await confirmDialog(`${existing.code} promo-kodi o'chirilsinmi?`, "O'chirish", true))) return;
    try {
      await adminPost('promo.delete', { code: existing.code });
      patchData((x) => ({ ...x, promos: x.promos.filter((p) => p.code !== existing.code) }));
      toast("O'chirildi");
      onClose();
    } catch (e) {
      toast(adminError(e), { kind: 'error' });
    }
  };

  return (
    <Sheet
      open={!!value}
      onClose={onClose}
      title={existing ? 'Promo-kod' : 'Yangi promo-kod'}
      footer={
        <Button block loading={busy} onClick={save}>
          Saqlash
        </Button>
      }
    >
      <Field id="promo-code" label="Kod" error={err.code} hint="Mijoz shu kodni kiritadi. Faqat lotin harflari va raqamlar.">
        <TextInput id="promo-code" mono value={d.code} maxLength={24} placeholder="YANGI10" onChange={(v) => set({ code: v.toUpperCase().replace(/[^A-Z0-9_-]/g, '') })} />
      </Field>
      <Field label="Chegirma turi">
        <Segmented
          options={[
            { value: 'percent', label: 'Foiz (%)' },
            { value: 'fixed', label: "Summa (so'm)" },
          ]}
          value={d.type}
          onChange={(type) => set({ type, value: type === 'percent' ? 10 : 20000 })}
        />
      </Field>
      <Field id="promo-value" label={d.type === 'percent' ? 'Necha foiz' : 'Necha so\'m'} error={err.value}>
        {d.type === 'percent' ? (
          <MoneyInput id="promo-value" value={d.value} suffix="%" onChange={(v) => set({ value: v == null ? null : Math.min(100, v) })} />
        ) : (
          <MoneyInput id="promo-value" value={d.value} onChange={(v) => set({ value: v })} />
        )}
      </Field>
      <Field label="Eng kam buyurtma summasi" hint="Ixtiyoriy. Masalan: 300 000 so'mdan oshsa ishlaydi.">
        <MoneyInput value={d.minTotal} placeholder="Cheklovsiz" onChange={(v) => set({ minTotal: v })} />
      </Field>
      <div className="adm-two">
        <Field label="Necha marta" hint="Bo'sh — cheksiz">
          <TextInput value={d.maxUses} inputMode="numeric" maxLength={6} placeholder="∞" onChange={(v) => set({ maxUses: v.replace(/\D/g, '') })} />
        </Field>
        <Field label="Amal qilish muddati" hint="Shu kun oxirigacha">
          <input className="input" type="date" value={d.expiresAt} onChange={(e) => set({ expiresAt: e.target.value })} />
        </Field>
      </div>
      <Field label="Izoh (faqat sizga)">
        <TextInput value={d.note} maxLength={120} placeholder="Masalan: Instagram uchun" onChange={(note) => set({ note })} />
      </Field>
      <SwitchRow label="Faol" hint={existing ? `${existing.used} marta ishlatilgan` : undefined} checked={d.active} onChange={(active) => set({ active })} />
      {existing && (
        <button type="button" className="adm-delete-link" onClick={remove}>
          <Icon name="trash" size={18} />
          Promo-kodni o'chirish
        </button>
      )}
    </Sheet>
  );
}

