/**
 * Admin: bo'limlar daraxti (Uzum kabi: Kiyim › Erkaklar kiyimi › Futbolkalar) va bo'lim tanlash oynasi.
 */
import { useEffect, useMemo, useState } from 'react';
import { buildTree, pathLabel, type Tree } from '../../shared/tree';
import { type Art, CAT_ICONS, type Category, type CatIcon as CatIconName, type L10n } from '../../shared/types';
import { CAT_ICON_NAMES, CatIcon } from '../components/CatIcons';
import { Icon } from '../components/Icons';
import { Img } from '../components/Media';
import { ProductArt } from '../components/ProductArt';
import { Button, Sheet, Spinner } from '../components/ui';
import { norm } from '../lib/catalog';
import { confirmDialog, haptic } from '../lib/telegram';
import { toast } from '../store';
import { adminError, adminPost, loadAdmin, patchData, refreshShop, useAdmin } from './data';
import { ArtPicker, EmptyBox, Field, L10nInput, MoveButtons, moveItem, Page, SwitchRow, uploadErrorText, uploadImage, useFilePicker } from './kit';

export function useAdminTree(): Tree {
  const cats = useAdmin((s) => s.data?.categories);
  return useMemo(() => buildTree(cats || []), [cats]);
}

/** Kichik bo'lim belgisi (ro'yxatlarda) */
export function CatThumb({ c, tree }: { c: Category; tree?: Tree }) {
  // belgisi yo'q ichki bo'lim — ota bo'limning belgisini oladi (xiraroq)
  const up = !c.image && !c.icon && !c.art ? tree?.path(c.id).slice(0, -1).reverse().find((x) => x.icon)?.icon : null;
  return (
    <span className={`adm-cat-ico ${c.image ? 'has-image' : c.icon ? 'has-icon' : up ? 'has-icon is-inherited' : ''}`}>
      {c.image ? <Img src={c.image} /> : c.icon ? <CatIcon name={c.icon} size={22} /> : c.art ? <ProductArt art={c.art} color="#3e5c82" /> : <CatIcon name={up || 'tag'} size={up ? 22 : 20} />}
    </span>
  );
}

/* =================== bo'lim tanlash oynasi =================== */

/**
 * Bo'lim tanlash: daraxt ko'rinishida, qidiruv bilan. Mahsulot istalgan bo'limga qo'yiladi.
 * root — "yuqori bo'lim" (ota bo'limsiz) varianti; all — "barcha bo'limlar" (filtr uchun); exclude — tanlab bo'lmaydiganlar.
 */
export function CategoryPicker({ open, onClose, value, onPick, title = "Bo'lim", root, all, exclude, counts }: {
  open: boolean;
  onClose: () => void;
  value: string | null;
  onPick: (id: string | null) => void;
  title?: string;
  root?: string;
  all?: string;
  exclude?: Set<string>;
  counts?: Map<string, number>;
}) {
  const tree = useAdminTree();
  const data = useAdmin((s) => s.data)!;
  const [q, setQ] = useState('');
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!open) return;
    setQ('');
    // tanlangan bo'limgacha bo'lgan yo'l ochiq tursin
    setOpenIds(new Set(value ? tree.path(value).map((c) => c.id) : []));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (id: string | null) => {
    haptic.select();
    onPick(id);
    onClose();
  };

  const found = useMemo(() => {
    const s = norm(q);
    if (!s) return null;
    // nomi so'z bilan boshlanganlar va yuqoriroq bo'limlar birinchi
    const rank = (c: Category) => ([c.name.uz, c.name.ru, c.name.en].some((x) => x && norm(x).startsWith(s)) ? 0 : 10) + tree.depth(c.id);
    return data.categories
      .filter((c) => !exclude?.has(c.id) && [c.name.uz, c.name.ru, c.name.en].some((x) => x && norm(x).includes(s)))
      .map((c, i) => ({ c, i, r: rank(c) }))
      .sort((a, b) => a.r - b.r || a.i - b.i)
      .slice(0, 60)
      .map((x) => x.c);
  }, [q, data.categories, exclude, tree]);

  const row = (c: Category, depth: number): JSX.Element[] => {
    if (exclude?.has(c.id)) return [];
    const kids = tree.children(c.id).filter((k) => !exclude?.has(k.id));
    const isOpen = openIds.has(c.id);
    const n = counts?.get(c.id);
    const out = [
      <div key={c.id} className={`adm-tree-pick ${c.id === value ? 'is-active' : ''}`} style={{ paddingLeft: 8 + depth * 18 }}>
        {kids.length ? (
          <button
            type="button"
            className={`adm-tree-toggle ${isOpen ? 'is-open' : ''}`}
            aria-label={isOpen ? 'Yopish' : 'Ochish'}
            onClick={() => {
              const next = new Set(openIds);
              if (isOpen) next.delete(c.id);
              else next.add(c.id);
              setOpenIds(next);
            }}
          >
            <Icon name="chevron" size={16} stroke={2.2} />
          </button>
        ) : (
          <span className="adm-tree-toggle is-leaf" />
        )}
        <button type="button" className="adm-tree-name" onClick={() => pick(c.id)}>
          <span className={depth ? '' : 'is-root'}>{c.name.uz}</span>
          {!c.active && <small className="adm-tag is-off">yashirin</small>}
          {n ? <small className="adm-muted">{n}</small> : null}
          {c.id === value && <Icon name="check" size={18} stroke={2.4} />}
        </button>
      </div>,
    ];
    if (isOpen) for (const k of kids) out.push(...row(k, depth + 1));
    return out;
  };

  return (
    <Sheet open={open} onClose={onClose} title={title} className="adm-picker-sheet">
      <label className="search adm-picker-search">
        <Icon name="search" size={18} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Bo'lim nomi" inputMode="search" />
        {q && (
          <button type="button" className="search-clear" aria-label="Tozalash" onClick={() => setQ('')}>
            <Icon name="x" size={14} />
          </button>
        )}
      </label>
      {found ? (
        <div className="adm-tree">
          {found.length ? (
            found.map((c) => (
              <button key={c.id} type="button" className={`adm-tree-found ${c.id === value ? 'is-active' : ''}`} onClick={() => pick(c.id)}>
                <b>{c.name.uz}</b>
                <small>{pathLabel(tree, c.id)}</small>
              </button>
            ))
          ) : (
            <p className="adm-note-line">Topilmadi</p>
          )}
        </div>
      ) : (
        <div className="adm-tree">
          {all && (
            <button type="button" className={`adm-tree-found ${value == null ? 'is-active' : ''}`} onClick={() => pick(null)}>
              <b>{all}</b>
            </button>
          )}
          {root && (
            <button type="button" className={`adm-tree-found ${value == null ? 'is-active' : ''}`} onClick={() => pick(null)}>
              <b>{root}</b>
              <small>Do'kon katalogida eng yuqorida turadi</small>
            </button>
          )}
          {tree.children(null).flatMap((c) => row(c, 0))}
        </div>
      )}
    </Sheet>
  );
}

/** Forma maydoni: tanlangan bo'lim yo'li + tanlash oynasi */
export function CategoryField({ id, value, onChange, root, exclude }: {
  id?: string;
  value: string | null;
  onChange: (v: string | null) => void;
  root?: string;
  exclude?: Set<string>;
}) {
  const tree = useAdminTree();
  const [open, setOpen] = useState(false);
  const label = value && tree.byId.has(value) ? pathLabel(tree, value) : value ? value : root || '';
  return (
    <>
      <button id={id} type="button" className={`input select ${label ? '' : 'is-placeholder'}`} onClick={() => setOpen(true)}>
        <span>{label || 'Tanlang'}</span>
        <Icon name="down" size={18} />
      </button>
      <CategoryPicker open={open} onClose={() => setOpen(false)} value={value} onPick={onChange} root={root} exclude={exclude} />
    </>
  );
}

/* =================== bo'limlar sahifasi =================== */

export function CategoriesPage() {
  const data = useAdmin((s) => s.data)!;
  const tree = useAdminTree();
  const [edit, setEdit] = useState<Category | { parent: string | null } | null>(null);
  const [openIds, setOpenIds] = useState<Set<string> | null>(null);

  // mahsulotlar soni: bo'limning o'zida va ichidagi bo'limlar bilan birga
  const { own, total } = useMemo(() => {
    const own = new Map<string, number>();
    const total = new Map<string, number>();
    for (const p of data.products) {
      own.set(p.category, (own.get(p.category) || 0) + 1);
      for (const c of tree.path(p.category)) total.set(c.id, (total.get(c.id) || 0) + 1);
    }
    return { own, total };
  }, [data.products, tree]);

  // boshida: mahsuloti bor bo'limlar ochiq
  const expanded = openIds ?? new Set(data.categories.filter((c) => (total.get(c.id) || 0) > 0 && tree.children(c.id).length).map((c) => c.id));
  const toggle = (id: string) => {
    const next = new Set(expanded);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setOpenIds(next);
  };

  const move = async (siblings: Category[], from: number, to: number) => {
    const next = moveItem(siblings, from, to).map((c, i) => ({ ...c, sort: (i + 1) * 10 }));
    const byId = new Map(next.map((c) => [c.id, c]));
    patchData((d) => ({ ...d, categories: d.categories.map((c) => byId.get(c.id) || c) }));
    try {
      await adminPost('sort', { kind: 'category', ids: next.map((c) => c.id) });
      refreshShop();
    } catch (e) {
      toast(adminError(e), { kind: 'error' });
      void loadAdmin();
    }
  };

  const rows = (parent: string | null, depth: number): JSX.Element[] => {
    const list = tree.children(parent);
    return list.flatMap((c, i) => {
      const kids = tree.children(c.id);
      const isOpen = expanded.has(c.id);
      const n = total.get(c.id) || 0;
      const out = [
        <div key={c.id} className={`adm-prow adm-cat-row ${c.active ? '' : 'is-off'}`} style={{ marginLeft: depth * 14 }}>
          {kids.length ? (
            <button type="button" className={`adm-tree-toggle ${isOpen ? 'is-open' : ''}`} aria-label={isOpen ? 'Yopish' : 'Ochish'} onClick={() => toggle(c.id)}>
              <Icon name="chevron" size={16} stroke={2.2} />
            </button>
          ) : (
            <span className="adm-tree-toggle is-leaf" />
          )}
          <button type="button" className="adm-prow-main" onClick={() => setEdit(c)}>
            <CatThumb c={c} tree={tree} />
            <span className="adm-prow-text">
              <b>{c.name.uz}</b>
              <span className="adm-tags">
                <span>{n ? `${n} ta mahsulot` : "bo'sh"}</span>
                {kids.length > 0 && <span>· {kids.length} ta bo'lim</span>}
                {!c.active && <span className="adm-tag is-off">Yashirin</span>}
              </span>
            </span>
          </button>
          <MoveButtons index={i} count={list.length} onMove={(a, b) => void move(list, a, b)} />
        </div>,
      ];
      if (isOpen && kids.length) out.push(...rows(c.id, depth + 1));
      return out;
    });
  };

  const shown = data.categories.filter((c) => c.active && (total.get(c.id) || 0) > 0).length;

  return (
    <Page
      title="Bo'limlar"
      bar={
        <Button block icon="plus" onClick={() => setEdit({ parent: null })}>
          Yuqori bo'lim qo'shish
        </Button>
      }
    >
      <p className="adm-note-line">
        Bo'limlar daraxt bo'lib turadi: Kiyim › Erkaklar kiyimi › Futbolkalar. Mahsuloti yo'q bo'lim mijozga ko'rinmaydi — mahsulot
        qo'shsangiz, o'zi chiqadi. Hozir do'konda {shown} ta bo'lim ko'rinadi.
      </p>
      {!data.categories.length ? (
        <EmptyBox icon="grid" title="Bo'lim yo'q" text="Masalan: Elektronika, Kiyim, Uy-ro'zg'or." />
      ) : (
        <div className="adm-list adm-cat-tree">{rows(null, 0)}</div>
      )}
      <CategorySheet
        value={edit}
        own={edit && 'id' in edit ? own.get(edit.id) || 0 : 0}
        onClose={() => setEdit(null)}
        onAddChild={(parent) => setEdit({ parent })}
      />
    </Page>
  );
}

function CategorySheet({ value, own, onClose, onAddChild }: {
  value: Category | { parent: string | null } | null;
  own: number;
  onClose: () => void;
  onAddChild: (parent: string) => void;
}) {
  const tree = useAdminTree();
  const existing = value && 'id' in value ? value : null;
  const [name, setName] = useState<L10n>({ uz: '' });
  const [parent, setParent] = useState<string | null>(null);
  const [icon, setIcon] = useState<CatIconName | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [art, setArt] = useState<Art | null>(null);
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!value) return;
    setName(existing ? existing.name : { uz: '' });
    setParent(existing ? existing.parent || null : (value as { parent: string | null }).parent);
    setIcon(existing?.icon || null);
    setImage(existing?.image || null);
    setArt(existing?.art || null);
    setActive(existing ? existing.active : true);
    setErr('');
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const exclude = useMemo(() => (existing ? tree.subtree(existing.id) : undefined), [existing, tree]);
  const kids = existing ? tree.children(existing.id).length : 0;

  const pickFile = useFilePicker(async (files) => {
    const f = files[0];
    if (!f) return;
    setUploading(true);
    try {
      const img = await uploadImage(f, 'p', false);
      setImage(img.url);
    } catch (e) {
      toast(uploadErrorText(e), { kind: 'error' });
    } finally {
      setUploading(false);
    }
  }, false);

  const save = async () => {
    if (!name.uz.trim()) return setErr("Nomini o'zbekcha kiriting");
    if (uploading) return toast("Rasm yuklanib bo'lishini kuting", { kind: 'error' });
    setBusy(true);
    try {
      const r = await adminPost<{ category: Category }>('category.save', { category: { ...(existing || {}), name, parent, icon, image, art, active } });
      patchData((d) => ({
        ...d,
        categories: existing ? d.categories.map((c) => (c.id === r.category.id ? r.category : c)) : [...d.categories, r.category],
      }));
      refreshShop();
      haptic.success();
      toast(existing ? 'Saqlandi' : "Bo'lim qo'shildi");
      onClose();
    } catch (e) {
      toast(adminError(e), { kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing) return;
    if (kids) return toast(`Bu bo'lim ichida ${kids} ta bo'lim bor. Avval ularni o'chiring yoki boshqa joyga ko'chiring.`, { kind: 'error' });
    if (own) return toast(`Bu bo'limda ${own} ta mahsulot bor. Avval ularni boshqa bo'limga o'tkazing yoki o'chiring.`, { kind: 'error' });
    if (!(await confirmDialog(`«${existing.name.uz}» bo'limi o'chirilsinmi?`, "O'chirish", true))) return;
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
      title={existing ? "Bo'lim" : parent ? "Ichki bo'lim" : "Yangi bo'lim"}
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
          placeholder="Masalan: Smartfonlar"
          maxLength={60}
        />
      </Field>
      <Field label="Qaysi bo'lim ichida" hint="Bo'sh qoldirilsa — katalogdagi asosiy (yuqori) bo'lim bo'ladi">
        <CategoryField value={parent} onChange={setParent} root="Asosiy bo'lim (yuqorida)" exclude={exclude} />
      </Field>
      <Field label="Belgi" hint="Katalog ro'yxatida va bosh sahifada ko'rinadi">
        <div className="adm-icons">
          <button type="button" className={`adm-icon-opt ${!icon ? 'is-active' : ''}`} onClick={() => setIcon(null)} aria-label="Yo'q">
            <Icon name="x" size={18} />
          </button>
          {CAT_ICONS.map((k) => (
            <button
              key={k}
              type="button"
              className={`adm-icon-opt ${icon === k ? 'is-active' : ''}`}
              title={CAT_ICON_NAMES[k]}
              aria-label={CAT_ICON_NAMES[k]}
              onClick={() => {
                haptic.select();
                setIcon(k);
              }}
            >
              <CatIcon name={k} size={22} />
            </button>
          ))}
        </div>
      </Field>
      <Field label="Rasm (ixtiyoriy)" hint="Rasm bo'lsa — belgi o'rniga ko'rinadi. Kvadrat rasm yaxshi chiqadi.">
        <div className="adm-cat-image">
          {image ? (
            <>
              <span className="adm-cat-image-box">
                <Img src={image} />
              </span>
              <Button size="md" variant="secondary" icon="trash" onClick={() => setImage(null)}>
                Olib tashlash
              </Button>
            </>
          ) : (
            <Button size="md" variant="secondary" icon="image" onClick={pickFile} disabled={uploading}>
              {uploading ? <Spinner size={16} /> : 'Rasm yuklash'}
            </Button>
          )}
        </div>
      </Field>
      {art && (
        <Field label="Illyustratsiya" hint="Belgi va rasm bo'lmasa ko'rinadi">
          <ArtPicker value={art} color="#3e5c82" onChange={setArt} allowNone />
        </Field>
      )}
      <SwitchRow label="Do'konda ko'rsatish" hint="O'chirilsa — bo'lim va uning ichidagi hamma narsa yashiriladi" checked={active} onChange={setActive} />
      {existing && (
        <div className="adm-sheet-links">
          <button type="button" className="adm-link-row" onClick={() => onAddChild(existing.id)}>
            <Icon name="plus" size={18} />
            Ichki bo'lim qo'shish
          </button>
          <button type="button" className="adm-delete-link" onClick={remove}>
            <Icon name="trash" size={18} />
            Bo'limni o'chirish
          </button>
        </div>
      )}
    </Sheet>
  );
}
