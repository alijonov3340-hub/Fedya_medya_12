import { useState } from 'react';
import type { Art, Product, ProductImage } from '../../shared/types';
import { Icon } from './Icons';
import { ProductArt } from './ProductArt';

/** Tanlangan rangga mos rasmlar (rangga bog'lanmagan rasmlar ham qo'shiladi). */
export function imagesFor(p: Product, color?: string): ProductImage[] {
  if (!p.images.length) return [];
  if (color) {
    const own = p.images.filter((i) => i.color === color);
    if (own.length) return [...own, ...p.images.filter((i) => !i.color)];
  }
  const generic = p.images.filter((i) => !i.color);
  return generic.length ? generic : p.images;
}

/** Boshlang'ich rang: birinchi rasm biror rangga bog'langan bo'lsa — o'sha (foto va tanlangan rang mos tushadi). */
export function defaultColor(p: Product): string | undefined {
  const first = p.images[0]?.color;
  return first && p.colors.some((c) => c.id === first) ? first : p.colors[0]?.id;
}

export function Img({ src, tone, alt = '', eager, fit = 'cover' }: { src: string; tone?: string; alt?: string; eager?: boolean; fit?: 'cover' | 'contain' }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <span className={`img ${loaded ? 'is-loaded' : ''}`} style={tone ? { backgroundColor: tone } : undefined}>
      <img
        ref={(el) => {
          if (el?.complete && el.naturalWidth && !loaded) setLoaded(true);
        }}
        src={src}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        style={{ objectFit: fit }}
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
      />
    </span>
  );
}

/** Chizilgan illyustratsiya; illyustratsiyasi yo'q tovarda (telefon, idish...) — oddiy "rasm yo'q" belgisi */
export function ArtBox({ art, color }: { art: Art | null | undefined; color: string }) {
  if (!art) {
    return (
      <span className="art art--none">
        <Icon name="image" size={24} stroke={1.4} />
      </span>
    );
  }
  return (
    <span className="art">
      <ProductArt art={art} color={color} />
    </span>
  );
}

/** Mahsulot rasmi; rasm yuklanmagan bo'lsa — chiroyli illyustratsiya. */
export function ProductMedia({ product, color, full, eager, index = 0 }: { product: Product; color?: string; full?: boolean; eager?: boolean; index?: number }) {
  const imgs = imagesFor(product, color);
  const img = imgs[index] || imgs[0];
  if (img) return <Img src={full ? img.url : img.thumb || img.url} tone={img.tone} alt={product.name.uz} eager={eager} />;
  const c = product.colors.find((x) => x.id === color) || product.colors[0];
  return <ArtBox art={product.art} color={c?.hex || '#1f2023'} />;
}

/** Buyurtmadagi mahsulot uchun kichik rasm */
export function LineThumb({ image, art, hex }: { image?: string; art?: Art | null; hex: string }) {
  return <span className="thumb">{image ? <Img src={image} /> : <ArtBox art={art} color={hex || '#1f2023'} />}</span>;
}
