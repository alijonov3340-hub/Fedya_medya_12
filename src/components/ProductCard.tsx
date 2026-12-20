import type { ReactNode } from 'react';
import type { Product } from '../../shared/catalog';
import { formatPrice } from '../i18n';
import { useStore } from '../store';
import { haptic } from '../lib/telegram';
import { ProductArt } from './ProductArt';
import { IconHeart, IconPlus } from './Icons';

export function Badge({ kind }: { kind: NonNullable<Product['badge']> }) {
  const { t } = useStore();
  return <span className={`pbadge pbadge-${kind}`}>{t[`badge_${kind}`]}</span>;
}

export function Price({ p, big }: { p: Product; big?: boolean }) {
  const { lang } = useStore();
  return (
    <div className={`price ${big ? 'big' : ''}`}>
      <span className="now">{formatPrice(p.price, lang)}</span>
      {p.oldPrice && <span className="old">{formatPrice(p.oldPrice, lang)}</span>}
    </div>
  );
}

export function FavButton({ id, className = '' }: { id: string; className?: string }) {
  const { favs, toggleFav } = useStore();
  const on = favs.includes(id);
  return (
    <button
      className={`fav ${on ? 'on' : ''} ${className}`}
      aria-label="favorite"
      onClick={(e) => {
        e.stopPropagation();
        haptic.tap();
        toggleFav(id);
      }}
    >
      <IconHeart size={19} filled={on} />
    </button>
  );
}

export function ProductCard({ p, onOpen, index = 0 }: { p: Product; onOpen: (p: Product, color?: string) => void; index?: number }) {
  const { lang } = useStore();
  return (
    <article className="card" style={{ animationDelay: `${Math.min(index, 10) * 30}ms` }} onClick={() => onOpen(p)}>
      <div className="card-img">
        <ProductArt art={p.art} color={p.colors[0].hex} className="art" />
        {p.badge && <Badge kind={p.badge} />}
        <FavButton id={p.id} />
      </div>
      <div className="card-body">
        <h3 className="card-title">{p.name[lang]}</h3>
        <Price p={p} />
        <div className="card-foot">
          <div className="dots">
            {p.colors.map((c) => (
              <span key={c.id} className="cdot" style={{ background: c.hex }} />
            ))}
          </div>
          <button className="add-mini" aria-label="add" onClick={(e) => { e.stopPropagation(); onOpen(p); }}>
            <IconPlus size={18} />
          </button>
        </div>
      </div>
    </article>
  );
}

export function Empty({ icon, title, hint, action }: { icon: ReactNode; title: string; hint: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-ic">{icon}</div>
      <h3>{title}</h3>
      <p>{hint}</p>
      {action}
    </div>
  );
}
