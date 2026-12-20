import { useEffect, useRef, useState } from 'react';
import type { Product } from '../../shared/catalog';
import { useStore } from '../store';
import { haptic } from '../lib/telegram';
import { ProductArt } from '../components/ProductArt';
import { Badge, FavButton, Price } from '../components/ProductCard';
import { IconClose, IconMinus, IconPlus } from '../components/Icons';

interface Sel { size: string | null; color: string; qty: number }

export function ProductSheet({ product: p, initialColor, onChange, onClose }: {
  product: Product;
  initialColor?: string;
  onChange: (s: Sel | null) => void;
  onClose: () => void;
}) {
  const { t, lang, cart } = useStore();
  const [color, setColor] = useState(initialColor || p.colors[0].id);
  const [size, setSize] = useState<string | null>(p.sizes.length === 1 ? p.sizes[0] : null);
  const [qty, setQty] = useState(1);
  const [closing, setClosing] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number } | null>(null);

  useEffect(() => { onChange({ size, color, qty }); }, [size, color, qty]);
  useEffect(() => () => onChange(null), []);

  const close = () => {
    setClosing(true);
    window.setTimeout(onClose, 220);
  };

  const colorObj = p.colors.find((c) => c.id === color)!;
  const inCart = cart.filter((c) => c.id === p.id).reduce((s, c) => s + c.qty, 0);

  // Pastga tortib yopish
  const onTouchStart = (e: React.TouchEvent) => {
    if ((panel.current?.scrollTop || 0) > 0) return;
    drag.current = { y: e.touches[0].clientY, dy: 0 };
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (!drag.current || !panel.current) return;
    const dy = Math.max(0, e.touches[0].clientY - drag.current.y);
    drag.current.dy = dy;
    panel.current.style.transform = `translateY(${dy}px)`;
  };
  const onTouchEnd = () => {
    if (!drag.current || !panel.current) return;
    const { dy } = drag.current;
    drag.current = null;
    panel.current.style.transform = '';
    if (dy > 110) close();
  };

  return (
    <div className={`sheet-root ${closing ? 'closing' : ''}`}>
      <div className="sheet-backdrop" onClick={close} />
      <div className="sheet" ref={panel} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
        <div className="grabber" />
        <div className="sheet-img" style={{ ['--tint' as string]: colorObj.hex }}>
          <ProductArt art={p.art} color={colorObj.hex} className="art" />
          {p.badge && <Badge kind={p.badge} />}
          <button className="sheet-x" onClick={close} aria-label="close"><IconClose size={18} /></button>
          <FavButton id={p.id} className="sheet-fav" />
        </div>

        <div className="sheet-body">
          <h2 className="sheet-title">{p.name[lang]}</h2>
          <div className="sheet-price-row">
            <Price p={p} big />
            {inCart > 0 && <span className="incart">{t.inCart(inCart)}</span>}
          </div>

          <div className="opt">
            <div className="opt-label">{t.color}: <b>{colorObj.name[lang]}</b></div>
            <div className="swatches">
              {p.colors.map((c) => (
                <button
                  key={c.id}
                  className={`swatch ${c.id === color ? 'on' : ''}`}
                  style={{ background: c.hex }}
                  aria-label={c.name[lang]}
                  onClick={() => { haptic.select(); setColor(c.id); }}
                />
              ))}
            </div>
          </div>

          <div className="opt">
            <div className="opt-label">{t.size}{size ? <>: <b>{size}</b></> : ''}</div>
            <div className="sizes">
              {p.sizes.map((sz) => (
                <button key={sz} className={`size ${sz === size ? 'on' : ''}`} onClick={() => { haptic.select(); setSize(sz); }}>
                  {sz}
                </button>
              ))}
            </div>
          </div>

          <div className="opt opt-row">
            <div className="opt-label">{t.qty}</div>
            <div className="stepper">
              <button disabled={qty <= 1} onClick={() => { haptic.tap(); setQty((q) => Math.max(1, q - 1)); }}><IconMinus size={18} /></button>
              <span>{qty}</span>
              <button disabled={qty >= 99} onClick={() => { haptic.tap(); setQty((q) => Math.min(99, q + 1)); }}><IconPlus size={18} /></button>
            </div>
          </div>

          <div className="desc">
            <div className="opt-label">{t.description}</div>
            <p>{p.description[lang]}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
