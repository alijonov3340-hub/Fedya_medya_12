/**
 * Aksiyalar (mijoz tomoni): bosh sahifadagi aksiya kartasi va mahsulotlari, aksiya sahifasi (`?s=<id>`, `startapp=s_<id>`),
 * qolgan vaqt hisoblagichi. Narxlar store'da `applySales` bilan hisoblanadi (shared/sale.ts).
 */
import { useEffect, useMemo, useState } from 'react';
import { saleProductIds, saleState, timeLeft } from '../../shared/sale';
import { pick } from '../../shared/shop';
import type { Lang, Product, Sale } from '../../shared/types';
import { Icon } from '../components/Icons';
import { Img } from '../components/Media';
import { ProductGrid, ProductRail } from '../components/ProductCard';
import { Screen } from '../components/Screen';
import { Empty, TopBar } from '../components/ui';
import { useT } from '../i18n';
import { formatDate } from '../lib/format';
import { navigate } from '../lib/router';
import { haptic } from '../lib/telegram';
import { useStore } from '../store';

/** Har soniyada yangilanadigan joriy vaqt (faqat kerak bo'lganda) */
export function useNow(on = true, ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [on, ms]);
  return now;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "2 kun 04:12:33" */
export function Countdown({ to, lang }: { to: string; lang: Lang }) {
  const now = useNow();
  const l = timeLeft(Date.parse(to) - now);
  const day = { uz: 'kun', ru: 'д', en: 'd' }[lang];
  return (
    <span className="countdown" aria-live="off">
      {l.d > 0 && (
        <b>
          {l.d} {day}
        </b>
      )}
      <b className="countdown-clock">
        {pad(l.h)}:{pad(l.m)}:{pad(l.s)}
      </b>
    </span>
  );
}

/** Aksiya holati qatori: tugashiga qolgan vaqt / qachon boshlanadi / tugadi */
export function SaleTimer({ sale, lang }: { sale: Pick<Sale, 'active' | 'start' | 'end'>; lang: Lang }) {
  const t = useT();
  const now = useNow();
  const st = saleState(sale, now);
  if (st === 'scheduled' && sale.start) {
    return (
      <span className="sale-timer">
        <Icon name="clock" size={15} />
        {t.sale_starts} {formatDate(sale.start, lang)}
      </span>
    );
  }
  if (st === 'ended' || st === 'off') {
    return (
      <span className="sale-timer">
        <Icon name="clock" size={15} />
        {t.sale_ended}
      </span>
    );
  }
  if (!sale.end) return null;
  return (
    <span className="sale-timer">
      <Icon name="clock" size={15} />
      {t.sale_ends} <Countdown to={sale.end} lang={lang} />
    </span>
  );
}

/** Aksiya kartasi (bosh sahifa, aksiya sahifasi va admin paneldagi ko'rinish) */
export function SaleHero({ sale, lang, onClick, big }: { sale: Sale; lang: Lang; onClick?: () => void; big?: boolean }) {
  const t = useT();
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} className={`sale-hero sale-hero--${sale.theme} ${sale.image ? 'has-image' : ''} ${big ? 'is-big' : ''}`} onClick={onClick}>
      {sale.image && <Img src={sale.image} eager />}
      <span className="sale-hero-text">
        {sale.discount > 0 && <span className="sale-hero-badge">−{sale.discount}%</span>}
        <span className="sale-hero-title">{pick(sale.title, lang)}</span>
        {pick(sale.subtitle, lang) && <span className="sale-hero-sub">{pick(sale.subtitle, lang)}</span>}
        <SaleTimer sale={sale} lang={lang} />
        {onClick && (
          <span className="sale-hero-cta">
            {t.see_all}
            <Icon name="arrowRight" size={16} stroke={2} />
          </span>
        )}
      </span>
    </Tag>
  );
}

/** Aksiyadagi mahsulotlar: avval sotuvdagilar, chegirmasi kattalari */
function useSaleProducts(sale: Sale | undefined): Product[] {
  const products = useStore((s) => s.catalog?.products);
  const categories = useStore((s) => s.catalog?.categories);
  return useMemo(() => {
    if (!sale || !products) return [];
    const ids = saleProductIds(sale, products, categories || []);
    return products
      .filter((p) => ids.has(p.id))
      .sort((a, b) => Number(b.inStock) - Number(a.inStock) || (b.oldPrice ? 1 - b.price / b.oldPrice : 0) - (a.oldPrice ? 1 - a.price / a.oldPrice : 0) || a.sort - b.sort);
  }, [sale, products, categories]);
}

const openSale = (id: string) => {
  haptic.tap();
  navigate.push({ name: 'sale', id });
};

/** Bosh sahifa: davom etayotgan aksiyalar (bosh sahifada ko'rsatish yoqilganlari) */
export function HomeSales() {
  const lang = useStore((s) => s.lang);
  const sales = useStore((s) => s.catalog?.sales);
  const now = useNow(!!sales?.length, 30000);
  const live = (sales || []).filter((s) => s.home && saleState(s, now) === 'live');
  return (
    <>
      {live.map((s) => (
        <HomeSale key={s.id} sale={s} lang={lang} />
      ))}
    </>
  );
}

function HomeSale({ sale, lang }: { sale: Sale; lang: Lang }) {
  const list = useSaleProducts(sale);
  if (!list.length) return null;
  return (
    <section className="section home-sale">
      <div className="pad">
        <SaleHero sale={sale} lang={lang} onClick={() => openSale(sale.id)} />
      </div>
      <ProductRail products={list.slice(0, 10)} />
    </section>
  );
}

export function SaleScreen({ id }: { id: string }) {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const catalog = useStore((s) => s.catalog);
  const sale = catalog?.sales?.find((s) => s.id === id);
  const list = useSaleProducts(sale);
  return (
    <Screen className="sale-screen">
      <TopBar title={sale ? pick(sale.title, lang) : t.sale_title} />
      {!catalog ? null : !sale ? (
        <Empty icon="tag" title={t.sale_gone} text={t.sale_gone_d} />
      ) : (
        <>
          <div className="pad">
            <SaleHero sale={sale} lang={lang} big />
          </div>
          {list.length ? (
            <div className="pad sale-grid">
              <ProductGrid products={list} />
            </div>
          ) : (
            <Empty icon="tag" title={t.sale_empty} />
          )}
        </>
      )}
    </Screen>
  );
}
