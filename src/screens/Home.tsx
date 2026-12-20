import { useMemo, useRef, useState } from 'react';
import { CATEGORIES, PRODUCTS, SHOP, type Product } from '../../shared/catalog';
import { useStore } from '../store';
import { haptic } from '../lib/telegram';
import { Empty, ProductCard } from '../components/ProductCard';
import { ProductArt } from '../components/ProductArt';
import { LangSwitch } from '../components/LangSwitch';
import { IconClose, IconMail, IconSearch, IconTruck } from '../components/Icons';

type Sort = 'popular' | 'cheap' | 'expensive';

export function Home({ onOpen }: { onOpen: (p: Product, color?: string) => void }) {
  const { t, lang } = useStore();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [sort, setSort] = useState<Sort>('popular');
  const gridRef = useRef<HTMLDivElement>(null);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const res = PRODUCTS.filter(
      (p) =>
        (cat === 'all' || p.category === cat) &&
        (!needle || Object.values(p.name).some((n) => n.toLowerCase().includes(needle))),
    );
    return res.sort((a, b) =>
      sort === 'cheap' ? a.price - b.price : sort === 'expensive' ? b.price - a.price : b.popularity - a.popularity,
    );
  }, [q, cat, sort]);

  const searching = q.trim().length > 0;
  const cats = [{ id: 'all', name: { uz: t.all, ru: t.all, en: t.all } }, ...CATEGORIES];

  return (
    <main className="page home">
      <header className="topbar">
        <div className="brand">
          <div className="logo">A</div>
          <div>
            <div className="brand-name">{SHOP.name}</div>
            <div className="brand-sub">{t.tagline}</div>
          </div>
        </div>
        <LangSwitch />
      </header>

      <div className="search">
        <IconSearch size={19} />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t.searchPh}
          enterKeyHint="search"
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
        {q && (
          <button className="search-x" onClick={() => setQ('')} aria-label="clear">
            <IconClose size={16} />
          </button>
        )}
      </div>

      {!searching && cat === 'all' && (
        <>
          <section className="hero" onClick={() => { haptic.tap(); setCat('outer'); gridRef.current?.scrollIntoView({ behavior: 'smooth' }); }}>
            <div className="hero-text">
              <span className="hero-tag">{t.heroTag}</span>
              <h1>{t.heroTitle}</h1>
              <p>{t.heroText}</p>
              <span className="hero-cta">{t.heroCta} →</span>
            </div>
            <div className="hero-art">
              <ProductArt art="puffer" color="#e9e4da" className="hero-a1" />
              <ProductArt art="coat" color="#8b8f95" className="hero-a2" />
            </div>
          </section>
          <div className="perks">
            <div className="perk"><IconTruck size={18} /><span>{t.delivCity}</span></div>
            <div className="perk"><IconMail size={18} /><span>{t.delivRegion}</span></div>
          </div>
        </>
      )}

      <div className="cats-wrap" ref={gridRef}>
        <div className="cats">
          {cats.map((c) => (
            <button
              key={c.id}
              className={`chip ${cat === c.id ? 'on' : ''}`}
              onClick={() => { haptic.select(); setCat(c.id); }}
            >
              {c.name[lang]}
            </button>
          ))}
        </div>
      </div>

      <div className="list-head">
        <span className="muted">{t.products(list.length)}</span>
        <div className="seg">
          {(['popular', 'cheap', 'expensive'] as Sort[]).map((k) => (
            <button key={k} className={sort === k ? 'on' : ''} onClick={() => { haptic.select(); setSort(k); }}>
              {k === 'popular' ? t.sortPopular : k === 'cheap' ? t.sortCheap : t.sortExpensive}
            </button>
          ))}
        </div>
      </div>

      {list.length ? (
        <div className="grid" key={cat + sort}>
          {list.map((p, i) => <ProductCard key={p.id} p={p} onOpen={onOpen} index={i} />)}
        </div>
      ) : (
        <Empty icon={<IconSearch size={30} />} title={t.nothing} hint={t.nothingHint} />
      )}
    </main>
  );
}
