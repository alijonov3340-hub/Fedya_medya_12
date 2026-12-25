import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { formatSum, pick } from '../../shared/shop';
import type { Category, CatIcon as CatIconKey, Color, Product } from '../../shared/types';
import type { Tree } from '../../shared/tree';
import { CatIcon } from '../components/CatIcons';
import { Icon } from '../components/Icons';
import { Img } from '../components/Media';
import { ProductArt } from '../components/ProductArt';
import { ProductGrid } from '../components/ProductCard';
import { Screen } from '../components/Screen';
import { Button, Chip, Empty, GridSkeleton, IconButton, OptionList, Sheet } from '../components/ui';
import { useT } from '../i18n';
import { haystack, inCollection, isSale, matches, type SortKey, sortProducts, sortSizes, subtreeCounts, useTree } from '../lib/catalog';
import { type Collection, navigate, type Tab, useNav } from '../lib/router';
import { setSearch, useSearch } from '../lib/search';
import { haptic, inTelegram, useBackHandler } from '../lib/telegram';
import { isWide, useWide } from '../lib/wide';
import { useStore } from '../store';

interface Filters { sizes: string[]; colors: string[]; min: number | null; max: number | null; sale: boolean; stock: boolean }
const EMPTY: Filters = { sizes: [], colors: [], min: null, max: null, sale: false, stock: false };

const activeCount = (f: Filters) => f.sizes.length + f.colors.length + (f.min != null || f.max != null ? 1 : 0) + (f.sale ? 1 : 0) + (f.stock ? 1 : 0);

function applyFilters(list: Product[], f: Filters) {
  return list.filter(
    (p) =>
      (!f.sizes.length || p.sizes.some((s) => f.sizes.includes(s))) &&
      (!f.colors.length || p.colors.some((c) => f.colors.includes(c.id))) &&
      (f.min == null || p.price >= f.min) &&
      (f.max == null || p.price <= f.max) &&
      (!f.sale || isSale(p)) &&
      (!f.stock || p.inStock),
  );
}

const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
const digits = (s: string) => {
  const n = parseInt(s.replace(/\D/g, ''), 10);
  return Number.isFinite(n) ? n : null;
};
const spaced = (n: number | null) => (n == null ? '' : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '));

/** Bosh sahifadagi qidiruv maydonini bosganda katalogga o'tib, klaviaturani ochadi. */
export function openSearch() {
  if (isWide()) {
    (document.getElementById('dk-q') as HTMLInputElement | null)?.focus();
    return;
  }
  flushSync(() => navigate.catalog({ focus: true }));
  (document.getElementById('catalog-q') as HTMLInputElement | null)?.focus({ preventScroll: true });
}

/** Katalogdagi joy: bo'lim (null — barcha), to'plam (yangi/xit/chegirma) yoki "barcha mahsulotlar" */
interface View { cat: string | null; col: Collection | null; all?: boolean }

/** Bo'lim belgisi: yuklangan rasm, chizilgan belgi, illyustratsiya yoki emoji */
/** Bo'lim ko'rinishi: rasm > belgi > chizma > emoji > ota bo'limning belgisi > yorliq */
export function catLook(c: Category, tree?: Tree): { kind: 'image' | 'icon' | 'art' | 'emoji'; icon: CatIconKey } {
  if (c.image) return { kind: 'image', icon: 'tag' };
  if (c.icon) return { kind: 'icon', icon: c.icon };
  if (c.art) return { kind: 'art', icon: 'tag' };
  if (c.emoji) return { kind: 'emoji', icon: 'tag' };
  const up = tree?.path(c.id).slice(0, -1).reverse().find((x) => x.icon);
  return { kind: 'icon', icon: up?.icon || 'tag' };
}

export function CatVisual({ c, index = 0, tree }: { c: Category; index?: number; tree?: Tree }) {
  const look = catLook(c, tree);
  if (look.kind === 'image') return <Img src={c.image!} />;
  if (look.kind === 'art') return <ProductArt art={c.art!} color={CAT_COLORS[index % CAT_COLORS.length]} />;
  if (look.kind === 'emoji') return <span className="cat-emoji">{c.emoji}</span>;
  return <CatIcon name={look.icon} />;
}

export const CAT_COLORS = ['#3e5c82', '#5d6443', '#b08457', '#8b8f95', '#6b2333', '#2f5d46', '#d4bf9f', '#6a4a34'];

export function Catalog() {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const catalog = useStore((s) => s.catalog);
  const nav = useNav();
  const preset = nav.preset;
  const tree = useTree();

  const q = useSearch();
  const setQ = setSearch;
  const wide = useWide();
  const [hist, setHist] = useState<View[]>([]);
  const exitTo = useRef<Tab | null>(null);
  const [f, setF] = useState<Filters>(EMPTY);
  const [draft, setDraft] = useState<Filters>(EMPTY);
  const [sort, setSort] = useState<SortKey>('default');
  const [sheet, setSheet] = useState<'filter' | 'sort' | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const view: View = hist[hist.length - 1] || { cat: null, col: null };
  const cat = view.cat;
  const col = view.col;

  const go = (next: View[], keepQuery = false) => {
    setHist(next);
    if (!keepQuery) setQ('');
    setF(EMPTY);
    const top = next[next.length - 1];
    setSort(top?.col === 'new' ? 'new' : top?.col === 'sale' ? 'discount' : top?.col === 'hit' ? 'popular' : 'default');
    scroller.current?.scrollTo({ top: 0 });
  };

  useEffect(() => {
    if (!preset) return;
    exitTo.current = preset.from || null;
    go(preset.category || preset.collection ? [{ cat: preset.category || null, col: preset.collection || null }] : [], !!preset.search);
    if (preset.focus) input.current?.focus({ preventScroll: true });
  }, [preset?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // tab qayta bosilsa — katalog boshiga
  const tapKey = useRef(nav.tapKey);
  useEffect(() => {
    if (tapKey.current === nav.tapKey) return;
    tapKey.current = nav.tapKey;
    if (nav.tab === 'catalog' && hist.length) {
      exitTo.current = null;
      go([]);
    }
  }, [nav.tapKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const back = () => {
    haptic.tap();
    if (hist.length <= 1 && exitTo.current) {
      const to = exitTo.current;
      exitTo.current = null;
      navigate.tab(to);
      go([]);
      return;
    }
    go(hist.slice(0, -1));
  };
  // Telegram'ning "Orqaga" tugmasi: bo'limdan yuqori bo'limga (faqat katalog ochiq va ustida boshqa ekran yo'q bo'lsa)
  useBackHandler(nav.tab === 'catalog' && !nav.stack.length && hist.length > 0 ? back : null);

  const products = catalog?.products;
  const hay = useMemo(() => new Map((products || []).map((p) => [p.id, haystack(p, tree)])), [products, tree]);
  const counts = useMemo(() => subtreeCounts(tree, products || []), [tree, products]);
  const scope = useMemo(() => (cat ? tree.subtree(cat) : null), [tree, cat]);
  const node = cat ? tree.byId.get(cat) : undefined;

  const dq = useDeferredValue(q);
  const listing = !!(cat || col || view.all || dq.trim());
  const base = useMemo(
    () => (products || []).filter((p) => (!scope || scope.has(p.category)) && (!col || inCollection(p, col)) && (!dq.trim() || matches(hay.get(p.id) || '', dq))),
    [products, scope, col, dq, hay],
  );
  const facets = useMemo(() => {
    const colors = new Map<string, Color>();
    for (const p of base) for (const c of p.colors) if (!colors.has(c.id)) colors.set(c.id, c);
    const prices = base.map((p) => p.price);
    return {
      sizes: sortSizes([...new Set(base.flatMap((p) => p.sizes))]),
      colors: [...colors.values()],
      min: prices.length ? Math.min(...prices) : 0,
      max: prices.length ? Math.max(...prices) : 0,
      hasSale: base.some(isSale),
      hasOos: base.some((p) => !p.inStock),
    };
  }, [base]);
  const result = useMemo(() => sortProducts(applyFilters(base, f), sort), [base, f, sort]);
  const draftCount = useMemo(() => applyFilters(base, draft).length, [base, draft]);
  const nActive = activeCount(f);

  // bo'lim ichidagi bo'limlar; oxirgi bo'limda — yonidagi (bir ota ostidagi) bo'limlar
  const kids = cat ? tree.children(cat) : [];
  const chipsCats = cat ? (kids.length ? kids : tree.children(tree.parentOf(cat))) : [];
  const crumbs = cat ? tree.path(cat).slice(0, -1) : [];
  const roots = tree.children(null);
  const quick = (['sale', 'new', 'hit'] as Collection[]).filter((c) => (products || []).some((p) => inCollection(p, c)));

  const SORTS: { value: SortKey; label: string }[] = [
    { value: 'default', label: t.sort_default },
    { value: 'popular', label: t.sort_popular },
    { value: 'new', label: t.sort_new },
    { value: 'cheap', label: t.sort_cheap },
    { value: 'expensive', label: t.sort_expensive },
    { value: 'discount', label: t.sort_discount },
    ...(catalog?.products.some((p) => p.rating?.count) ? [{ value: 'rating' as SortKey, label: t.sort_rating }] : []),
  ];
  const colName = (c: Collection | null) => (c === 'new' ? t.col_new : c === 'sale' ? t.col_sale : c === 'hit' ? t.col_hit : '');
  const title = node ? pick(node.name, lang) : col ? colName(col) : view.all ? t.all_products : '';

  const resetAll = () => {
    setQ('');
    setF(EMPTY);
  };

  return (
    <Screen tab="catalog" ref={scroller} className="catalog">
      {/* kompyuterda qidiruv tepa menyuda — bo'lim sarlavhasi yoki chiplar bo'lmasa, bu panel chizilmaydi */}
      {(!wide || title || (listing && (chipsCats.length > 0 || (col && cat)))) && (
        <div className="catalog-top">
          {title && (
            <div className="catalog-head">
              {!inTelegram && <IconButton icon="back" label="Back" onClick={back} className="catalog-back" />}
              <div className="catalog-title">
                {crumbs.length > 0 && <small>{crumbs.map((c) => pick(c.name, lang)).join(' › ')}</small>}
                <h1>{title}</h1>
              </div>
            </div>
          )}
          <div className="search-row">
            <label className="search">
              <Icon name="search" size={20} />
              <input
                id="catalog-q"
                ref={input}
                type="search"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                placeholder={node ? t.search_in(pick(node.name, lang)) : t.search_ph}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
              {q && (
                <button type="button" className="search-clear" aria-label={t.reset} onClick={() => setQ('')}>
                  <Icon name="x" size={16} stroke={2.2} />
                </button>
              )}
            </label>
            {listing && (
              <button
                type="button"
                className={`square-btn ${nActive ? 'is-active' : ''}`}
                aria-label={t.filters}
                onClick={() => {
                  haptic.tap();
                  setDraft(f);
                  setSheet('filter');
                }}
              >
                <Icon name="filter" size={21} />
                {nActive > 0 && <span className="icon-badge">{nActive}</span>}
              </button>
            )}
          </div>
          {listing && (chipsCats.length > 0 || (col && cat)) && (
            <div className="chips">
              {col && cat && (
                <Chip active removable onClick={() => go([...hist.slice(0, -1), { cat, col: null }], true)}>
                  {colName(col)}
                </Chip>
              )}
              {chipsCats.map((c) => (
                <Chip
                  key={c.id}
                  active={c.id === cat}
                  onClick={() => {
                    if (c.id === cat) return;
                    haptic.select();
                    // ichki bo'limga — oldinga; yonidagi bo'limga — almashtirish
                    go(kids.length ? [...hist, { cat: c.id, col }] : [...hist.slice(0, -1), { cat: c.id, col }], true);
                  }}
                >
                  {pick(c.name, lang)}
                  {c.id !== cat && <span className="chip-count">{counts.get(c.id) || 0}</span>}
                </Chip>
              ))}
            </div>
          )}
        </div>
      )}

      {!listing ? (
        <div className="catalog-root">
          {wide && <h1 className="dk-title">{t.tab_catalog}</h1>}
          {quick.length > 0 && (
            <div className="quick-cols">
              {quick.map((c) => (
                <button key={c} type="button" className={`quick-col quick-col--${c}`} onClick={() => { haptic.tap(); go([{ cat: null, col: c }]); }}>
                  <Icon name={c === 'sale' ? 'tag' : c === 'new' ? 'sparkles' : 'star'} size={18} />
                  {colName(c)}
                </button>
              ))}
            </div>
          )}
          {!catalog ? (
            <div className="pad"><GridSkeleton n={4} /></div>
          ) : (
            <>
              <div className="list-title">{t.categories}</div>
              <div className="list-group cat-list">
                <button type="button" className="list-item is-click" onClick={() => { haptic.tap(); go([{ cat: null, col: null, all: true }]); }}>
                  <span className="cat-ico"><Icon name="grid" size={22} stroke={1.6} /></span>
                  <span className="list-main">
                    <span className="list-label">{t.all_products}</span>
                    <span className="list-hint">{t.n_products(catalog.products.length)}</span>
                  </span>
                  <Icon name="chevron" size={18} className="list-chevron" />
                </button>
                {roots.map((c, i) => (
                  <button key={c.id} type="button" className="list-item is-click" onClick={() => { haptic.tap(); go([{ cat: c.id, col: null }]); }}>
                    <span className={`cat-ico has-${catLook(c, tree).kind}`}>
                      <CatVisual c={c} index={i} tree={tree} />
                    </span>
                    <span className="list-main">
                      <span className="list-label">{pick(c.name, lang)}</span>
                      <span className="list-hint">{t.n_products(counts.get(c.id) || 0)}</span>
                    </span>
                    <Icon name="chevron" size={18} className="list-chevron" />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="catalog-meta">
            <span>{catalog ? t.n_products(result.length) : ''}</span>
            <span className="catalog-tools">
              {wide && (
                <button
                  type="button"
                  className={`link-btn ${nActive ? 'is-on' : ''}`}
                  onClick={() => {
                    setDraft(f);
                    setSheet('filter');
                  }}
                >
                  <Icon name="filter" size={16} />
                  {t.filters}
                  {nActive > 0 && <span className="icon-badge icon-badge--inline">{nActive}</span>}
                </button>
              )}
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  haptic.tap();
                  setSheet('sort');
                }}
              >
                <Icon name="sort" size={16} />
                {SORTS.find((s) => s.value === sort)?.label}
              </button>
            </span>
          </div>

          <div className="pad">
            {!catalog ? (
              <GridSkeleton n={6} />
            ) : result.length ? (
              <ProductGrid products={result} />
            ) : (
              <Empty
                icon="search"
                title={t.nothing}
                text={t.nothing_hint}
                action={
                  <Button variant="secondary" size="md" onClick={q || nActive ? resetAll : () => go([])}>
                    {q || nActive ? t.reset_filters : t.to_catalog}
                  </Button>
                }
              />
            )}
          </div>
        </>
      )}

      <Sheet
        open={sheet === 'filter'}
        onClose={() => setSheet(null)}
        title={t.filters}
        className="filter-sheet"
        footer={
          <div className="sheet-actions">
            <Button variant="secondary" onClick={() => setDraft(EMPTY)} disabled={!activeCount(draft)}>
              {t.reset}
            </Button>
            <Button
              block
              onClick={() => {
                setF(draft);
                setSheet(null);
                scroller.current?.scrollTo({ top: 0 });
              }}
            >
              {t.show_n(draftCount)}
            </Button>
          </div>
        }
      >
        {facets.sizes.length > 0 && (
          <div className="fgroup">
            <h4>{t.sizes}</h4>
            <div className="size-grid">
              {facets.sizes.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`size ${draft.sizes.includes(s) ? 'is-active' : ''}`}
                  onClick={() => {
                    haptic.select();
                    setDraft({ ...draft, sizes: toggle(draft.sizes, s) });
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {facets.colors.length > 1 && (
          <div className="fgroup">
            <h4>{t.colors}</h4>
            <div className="color-list">
              {facets.colors.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`color-opt ${draft.colors.includes(c.id) ? 'is-active' : ''}`}
                  onClick={() => {
                    haptic.select();
                    setDraft({ ...draft, colors: toggle(draft.colors, c.id) });
                  }}
                >
                  <i style={{ background: c.hex }} />
                  {pick(c.name, lang)}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="fgroup">
          <h4>{t.price}</h4>
          <div className="price-range">
            <label>
              <span>{t.price_from}</span>
              <input
                inputMode="numeric"
                placeholder={spaced(facets.min)}
                value={spaced(draft.min)}
                onChange={(e) => setDraft({ ...draft, min: digits(e.target.value) })}
              />
            </label>
            <span className="price-dash">—</span>
            <label>
              <span>{t.price_to}</span>
              <input
                inputMode="numeric"
                placeholder={spaced(facets.max)}
                value={spaced(draft.max)}
                onChange={(e) => setDraft({ ...draft, max: digits(e.target.value) })}
              />
            </label>
          </div>
          <div className="hint">{formatSum(facets.min, lang)} — {formatSum(facets.max, lang)}</div>
        </div>
        <div className="fgroup">
          {facets.hasSale && (
            <label className="switch-row">
              <span>{t.only_sale}</span>
              <input type="checkbox" className="switch" checked={draft.sale} onChange={(e) => setDraft({ ...draft, sale: e.target.checked })} />
            </label>
          )}
          {facets.hasOos && (
            <label className="switch-row">
              <span>{t.only_stock}</span>
              <input type="checkbox" className="switch" checked={draft.stock} onChange={(e) => setDraft({ ...draft, stock: e.target.checked })} />
            </label>
          )}
        </div>
      </Sheet>

      <Sheet open={sheet === 'sort'} onClose={() => setSheet(null)} title={t.sort}>
        <OptionList
          options={SORTS}
          value={sort}
          onPick={(v) => {
            setSort(v);
            setSheet(null);
            scroller.current?.scrollTo({ top: 0 });
          }}
        />
      </Sheet>
    </Screen>
  );
}
