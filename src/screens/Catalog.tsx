import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { formatSum, pick } from '../../shared/shop';
import type { Color, Product } from '../../shared/types';
import { Icon } from '../components/Icons';
import { ProductGrid } from '../components/ProductCard';
import { Screen } from '../components/Screen';
import { Button, Chip, Empty, GridSkeleton, OptionList, Sheet } from '../components/ui';
import { useT } from '../i18n';
import { haystack, inCollection, isSale, matches, type SortKey, sortProducts, sortSizes } from '../lib/catalog';
import { type Collection, navigate, useNav } from '../lib/router';
import { haptic } from '../lib/telegram';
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
  flushSync(() => navigate.catalog({ focus: true }));
  (document.getElementById('catalog-q') as HTMLInputElement | null)?.focus({ preventScroll: true });
}

export function Catalog() {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const catalog = useStore((s) => s.catalog);
  const preset = useNav().preset;

  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [col, setCol] = useState<Collection | null>(null);
  const [f, setF] = useState<Filters>(EMPTY);
  const [draft, setDraft] = useState<Filters>(EMPTY);
  const [sort, setSort] = useState<SortKey>('default');
  const [sheet, setSheet] = useState<'filter' | 'sort' | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!preset) return;
    setCat(preset.category || 'all');
    setCol(preset.collection || null);
    setQ('');
    setF(EMPTY);
    setSort(preset.collection === 'new' ? 'new' : preset.collection === 'sale' ? 'discount' : preset.collection === 'hit' ? 'popular' : 'default');
    scroller.current?.scrollTo({ top: 0 });
    if (preset.focus) input.current?.focus({ preventScroll: true });
  }, [preset?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const products = catalog?.products;
  const categories = catalog?.categories;
  const cats = useMemo(() => new Map((categories || []).map((c) => [c.id, c])), [categories]);
  const hay = useMemo(() => new Map((products || []).map((p) => [p.id, haystack(p, cats)])), [products, cats]);
  const usedCats = useMemo(() => (categories || []).filter((c) => (products || []).some((p) => p.category === c.id)), [categories, products]);

  const dq = useDeferredValue(q);
  const base = useMemo(
    () => (products || []).filter((p) => (cat === 'all' || p.category === cat) && (!col || inCollection(p, col)) && (!dq.trim() || matches(hay.get(p.id) || '', dq))),
    [products, cat, col, dq, hay],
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

  const SORTS: { value: SortKey; label: string }[] = [
    { value: 'default', label: t.sort_default },
    { value: 'popular', label: t.sort_popular },
    { value: 'new', label: t.sort_new },
    { value: 'cheap', label: t.sort_cheap },
    { value: 'expensive', label: t.sort_expensive },
    { value: 'discount', label: t.sort_discount },
  ];
  const colLabel = col === 'new' ? t.col_new : col === 'sale' ? t.col_sale : col === 'hit' ? t.col_hit : '';

  const resetAll = () => {
    setQ('');
    setCat('all');
    setCol(null);
    setF(EMPTY);
  };

  return (
    <Screen tab="catalog" ref={scroller} className="catalog">
      <div className="catalog-top">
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
              placeholder={t.search_ph}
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
        </div>
        <div className="chips">
          {col && (
            <Chip active removable onClick={() => setCol(null)}>
              {colLabel}
            </Chip>
          )}
          <Chip active={cat === 'all'} onClick={() => setCat('all')}>
            {t.all}
          </Chip>
          {usedCats.map((c) => (
            <Chip key={c.id} active={cat === c.id} onClick={() => setCat(cat === c.id ? 'all' : c.id)}>
              {pick(c.name, lang)}
            </Chip>
          ))}
        </div>
      </div>

      <div className="catalog-meta">
        <span>{catalog ? t.n_products(result.length) : ''}</span>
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
              <Button variant="secondary" size="md" onClick={resetAll}>
                {t.reset_filters}
              </Button>
            }
          />
        )}
      </div>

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
