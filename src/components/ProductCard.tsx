import { memo } from 'react';
import { pick } from '../../shared/shop';
import type { Product } from '../../shared/types';
import { useT } from '../i18n';
import { isNew } from '../lib/catalog';
import { navigate } from '../lib/router';
import { haptic } from '../lib/telegram';
import { toast, toggleFav, useStore } from '../store';
import { Icon } from './Icons';
import { defaultColor, ProductMedia } from './Media';
import { fmtRating } from './Reviews';
import { discountPct, Price } from './ui';

export function FavButton({ id, className = '' }: { id: string; className?: string }) {
  const t = useT();
  const on = useStore((s) => s.favs.includes(id));
  return (
    <button
      type="button"
      className={`fav-btn ${on ? 'is-on' : ''} ${className}`}
      aria-label={t.tab_favs}
      aria-pressed={on}
      onClick={(e) => {
        e.stopPropagation();
        const now = toggleFav(id);
        if (now) haptic.success();
        else haptic.tap();
        toast(now ? t.fav_add : t.fav_remove);
      }}
    >
      <Icon name="heart" fill={on} size={20} stroke={on ? 1.6 : 1.9} />
    </button>
  );
}

export function Badges({ p }: { p: Product }) {
  const t = useT();
  const pct = discountPct(p.price, p.oldPrice);
  const label = p.badge === 'new' || (!p.badge && isNew(p)) ? t.badge_new : p.badge === 'hit' ? t.badge_hit : null;
  if (!pct && !label) return null;
  return (
    <span className="badges">
      {label && <span className={`badge badge--${p.badge === 'hit' ? 'hit' : 'new'}`}>{label}</span>}
      {pct > 0 && <span className="badge badge--sale">−{pct}%</span>}
    </span>
  );
}

export const ProductCard = memo(function ProductCard({ p, rail }: { p: Product; rail?: boolean }) {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const open = () => {
    haptic.tap();
    navigate.push({ name: 'product', id: p.id });
  };
  return (
    <article
      className={`pcard ${rail ? 'pcard--rail' : ''} ${p.inStock ? '' : 'is-oos'}`}
      onClick={open}
      onKeyDown={(e) => e.key === 'Enter' && open()}
      tabIndex={0}
      role="link"
      aria-label={pick(p.name, lang)}
    >
      <div className="pcard-media">
        <ProductMedia product={p} color={defaultColor(p)} />
        <Badges p={p} />
        <FavButton id={p.id} />
        {!p.inStock && <span className="pcard-oos">{t.out_of_stock}</span>}
      </div>
      <div className="pcard-body">
        <Price price={p.price} old={p.oldPrice} lang={lang} size="sm" />
        <h3 className="pcard-name">{pick(p.name, lang)}</h3>
        {p.rating && p.rating.count > 0 && (
          <div className="pcard-rating">
            <Icon name="star" size={13} />
            <b>{fmtRating(p.rating.avg, lang)}</b>
            <span>({t.reviews_short(p.rating.count)})</span>
          </div>
        )}
        {p.colors.length > 1 && (
          <div className="pcard-colors" aria-hidden="true">
            {p.colors.slice(0, 5).map((c) => (
              <i key={c.id} style={{ background: c.hex }} />
            ))}
            {p.colors.length > 5 && <span>+{p.colors.length - 5}</span>}
          </div>
        )}
      </div>
    </article>
  );
});

export function ProductGrid({ products }: { products: Product[] }) {
  return (
    <div className="grid">
      {products.map((p) => (
        <ProductCard key={p.id} p={p} />
      ))}
    </div>
  );
}

export function ProductRail({ products }: { products: Product[] }) {
  return (
    <div className="rail">
      {products.map((p) => (
        <ProductCard key={p.id} p={p} rail />
      ))}
    </div>
  );
}
