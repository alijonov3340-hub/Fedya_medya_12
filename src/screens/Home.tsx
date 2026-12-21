import { useEffect, useMemo, useRef, useState } from 'react';
import { formatSum, pick } from '../../shared/shop';
import type { Banner, Category, Lang, Product } from '../../shared/types';
import { Icon } from '../components/Icons';
import { Img } from '../components/Media';
import { ProductArt } from '../components/ProductArt';
import { ProductGrid, ProductRail } from '../components/ProductCard';
import { Screen } from '../components/Screen';
import { Button, Empty, GridSkeleton, SectionHead, Skeleton } from '../components/ui';
import { useT } from '../i18n';
import { collection } from '../lib/catalog';
import { navigate } from '../lib/router';
import { haptic, openExternal, openTgLink, tgUser } from '../lib/telegram';
import { loadCatalog, useStore } from '../store';
import { openSearch } from './Catalog';

const CAT_COLORS = ['#3e5c82', '#5d6443', '#b08457', '#8b8f95', '#6b2333', '#2f5d46', '#d4bf9f', '#6a4a34'];

export function runBannerAction(b: Banner) {
  const a = b.action;
  if (a.type === 'category') navigate.catalog({ category: a.value });
  else if (a.type === 'collection') navigate.catalog({ collection: a.value });
  else if (a.type === 'product') navigate.push({ name: 'product', id: a.value });
  else if (a.type === 'url') (/^https:\/\/t\.me\//.test(a.value) ? openTgLink : openExternal)(a.value);
}

/** Banner kartochkasi (bosh sahifada va admin paneldagi ko'rinishda) */
export function BannerCard({ b, lang, eager, onClick }: { b: Banner; lang: Lang; eager?: boolean; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} className={`banner banner--${b.theme} ${b.image ? 'has-image' : ''}`} onClick={onClick}>
      {b.image ? (
        <Img src={b.image} eager={eager} />
      ) : (
        <span className="banner-arts" aria-hidden="true">
          {(b.arts || []).slice(0, 2).map((a, j) => (
            <span key={j} className={`banner-art banner-art--${j}`}>
              <ProductArt art={a.art} color={a.color} />
            </span>
          ))}
        </span>
      )}
      <span className="banner-text">
        <span className="banner-title">{pick(b.title, lang)}</span>
        {pick(b.subtitle, lang) && <span className="banner-sub">{pick(b.subtitle, lang)}</span>}
        {pick(b.cta, lang) && (
          <span className="banner-cta">
            {pick(b.cta, lang)}
            <Icon name="arrowRight" size={16} stroke={2} />
          </span>
        )}
      </span>
    </Tag>
  );
}

function Banners({ banners }: { banners: Banner[] }) {
  const lang = useStore((s) => s.lang);
  const ref = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(0);
  const paused = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || banners.length < 2) return;
    const timer = setInterval(() => {
      if (Date.now() < paused.current || document.hidden) return;
      const slides = el.children;
      const cur = Math.round(el.scrollLeft / ((slides[0] as HTMLElement).offsetWidth + 10));
      const next = slides[(cur + 1) % slides.length] as HTMLElement;
      el.scrollTo({ left: next.offsetLeft - el.offsetLeft - 16, behavior: 'smooth' });
    }, 5000);
    return () => clearInterval(timer);
  }, [banners.length]);

  if (!banners.length) return null;
  return (
    <div className="banners-wrap">
      <div
        className="banners"
        ref={ref}
        onPointerDown={() => (paused.current = Date.now() + 8000)}
        onScroll={(e) => {
          const el = e.currentTarget;
          const w = (el.children[0] as HTMLElement).offsetWidth + 10;
          setIdx(Math.min(banners.length - 1, Math.round(el.scrollLeft / w)));
        }}
      >
        {banners.map((b, i) => (
          <BannerCard
            key={b.id}
            b={b}
            lang={lang}
            eager={i === 0}
            onClick={() => {
              haptic.tap();
              runBannerAction(b);
            }}
          />
        ))}
      </div>
      {banners.length > 1 && (
        <div className="dots" aria-hidden="true">
          {banners.map((b, i) => (
            <i key={b.id} className={i === idx ? 'is-active' : ''} />
          ))}
        </div>
      )}
    </div>
  );
}

function Categories({ categories, products }: { categories: Category[]; products: Product[] }) {
  const lang = useStore((s) => s.lang);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of products) m.set(p.category, (m.get(p.category) || 0) + 1);
    return m;
  }, [products]);
  const list = categories.filter((c) => counts.get(c.id));
  if (!list.length) return null;
  return (
    <div className="cats">
      {list.map((c, i) => (
        <button
          key={c.id}
          type="button"
          className="cat"
          onClick={() => {
            haptic.tap();
            navigate.catalog({ category: c.id });
          }}
        >
          <span className="cat-art">
            {c.art ? <ProductArt art={c.art} color={CAT_COLORS[i % CAT_COLORS.length]} /> : <span className="cat-emoji">{c.emoji || '🛍️'}</span>}
          </span>
          <span className="cat-name">{pick(c.name, lang)}</span>
        </button>
      ))}
    </div>
  );
}

function Perks() {
  const t = useT();
  const lang = useStore((st) => st.lang);
  const s = useStore((st) => st.catalog?.settings);
  if (!s) return null;
  const pay = [s.payments.cash ? t.cash : '', s.payments.online ? s.payments.onlineLabel : ''].filter(Boolean).join(' · ');
  const del = s.delivery;
  const delText =
    del.city.enabled && del.region.enabled ? t.perk_delivery_d : del.city.enabled ? `${t.delivery_city} — ${t.by_courier.toLowerCase()}` : `${t.delivery_region} — ${t.by_post.toLowerCase()}`;
  const free = del.freeFrom != null ? ` · ${t.free_from(formatSum(del.freeFrom, lang))}` : '';
  return (
    <div className="perks">
      <div className="perk">
        <span className="perk-icon"><Icon name="truck" /></span>
        <span><b>{t.perk_delivery}</b><small>{delText}{free}</small></span>
      </div>
      <div className="perk">
        <span className="perk-icon"><Icon name="wallet" /></span>
        <span><b>{t.perk_pay}</b><small>{pay}</small></span>
      </div>
      <div className="perk">
        <span className="perk-icon"><Icon name="shield" /></span>
        <span><b>{t.perk_trust}</b><small>{t.perk_trust_d}</small></span>
      </div>
    </div>
  );
}

export function Home() {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const catalog = useStore((s) => s.catalog);
  const error = useStore((s) => s.catalogError);
  const recentIds = useStore((s) => s.recent);

  const products = catalog?.products;
  const data = useMemo(() => {
    const list = products || [];
    const byId = new Map(list.map((p) => [p.id, p]));
    return {
      fresh: collection(list, 'new').slice(0, 10),
      sale: collection(list, 'sale').slice(0, 10),
      hits: collection(list, 'hit').slice(0, 10),
      recent: recentIds.map((id) => byId.get(id)).filter((p): p is Product => !!p).slice(0, 10),
      all: [...list].sort((a, b) => Number(b.inStock) - Number(a.inStock) || a.sort - b.sort),
    };
  }, [products, recentIds]);

  const s = catalog?.settings;
  const hello = tgUser?.first_name;

  return (
    <Screen tab="home" className="home">
      <header className="home-head">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">{(s?.shopName || 'A').trim()[0]}</span>
          <span className="brand-text">
            <span className="brand-name">{s?.shopName || 'Alif Market'}</span>
            <span className="brand-tag">{hello ? `${pick({ uz: 'Salom', ru: 'Привет', en: 'Hi' }, lang)}, ${hello}` : pick(s?.tagline, lang)}</span>
          </span>
        </div>
      </header>
      <button
        type="button"
        className="searchbar"
        onClick={() => {
          haptic.tap();
          openSearch();
        }}
      >
        <Icon name="search" size={20} />
        <span>{t.search_ph}</span>
      </button>

      {!catalog ? (
        error ? (
          <Empty icon="alert" title={t.error_load} text={t.err_network} action={<Button variant="secondary" size="md" icon="refresh" onClick={() => loadCatalog(true)}>{t.retry}</Button>} />
        ) : (
          <div className="pad">
            <Skeleton className="skel-banner" />
            <div className="cats">
              {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="skel-cat" />)}
            </div>
            <GridSkeleton />
          </div>
        )
      ) : (
        <>
          <Banners banners={catalog.banners} />
          <section className="section">
            <SectionHead title={t.categories} action={t.see_all} onAction={() => navigate.catalog({})} />
            <Categories categories={catalog.categories} products={catalog.products} />
          </section>
          {data.fresh.length > 0 && (
            <section className="section">
              <SectionHead title={t.col_new} action={t.see_all} onAction={() => navigate.catalog({ collection: 'new' })} />
              <ProductRail products={data.fresh} />
            </section>
          )}
          {data.sale.length > 0 && (
            <section className="section">
              <SectionHead title={t.col_sale} action={t.see_all} onAction={() => navigate.catalog({ collection: 'sale' })} />
              <ProductRail products={data.sale} />
            </section>
          )}
          {data.hits.length > 0 && (
            <section className="section">
              <SectionHead title={t.col_hit} action={t.see_all} onAction={() => navigate.catalog({ collection: 'hit' })} />
              <ProductRail products={data.hits} />
            </section>
          )}
          {data.recent.length > 1 && (
            <section className="section">
              <SectionHead title={t.recent} />
              <ProductRail products={data.recent} />
            </section>
          )}
          <section className="section">
            <SectionHead title={t.all_products} />
            <div className="pad">
              <ProductGrid products={data.all} />
            </div>
          </section>
          <Perks />
          <footer className="home-foot">
            <span className="brand-name">{s?.shopName}</span>
            {s?.phone && <span>{s.phone}</span>}
            <span>© {new Date().getFullYear()}</span>
          </footer>
        </>
      )}
    </Screen>
  );
}
