import { findProduct, type Product } from '../../shared/catalog';
import { formatPrice } from '../i18n';
import { useStore } from '../store';
import { haptic } from '../lib/telegram';
import { ProductArt } from '../components/ProductArt';
import { Empty } from '../components/ProductCard';
import { IconBag, IconMinus, IconPlus, IconTrash } from '../components/Icons';

export function Cart({ onOpen, onBrowse }: { onOpen: (p: Product, color?: string) => void; onBrowse: () => void }) {
  const { t, lang, cart, setQty, clear, total, count } = useStore();

  if (!cart.length)
    return (
      <main className="page">
        <h1 className="page-title">{t.cart}</h1>
        <Empty
          icon={<IconBag size={30} />}
          title={t.cartEmpty}
          hint={t.cartEmptyHint}
          action={<button className="btn-secondary" onClick={onBrowse}>{t.toCatalog}</button>}
        />
      </main>
    );

  return (
    <main className="page">
      <div className="title-row">
        <h1 className="page-title">{t.cart} <span className="muted">· {count}</span></h1>
        <button className="link-danger" onClick={() => { haptic.medium(); clear(); }}>{t.clear}</button>
      </div>

      <div className="cart-list">
        {cart.map((c) => {
          const p = findProduct(c.id)!;
          const col = p.colors.find((x) => x.id === c.color)!;
          return (
            <div className="cart-item" key={c.key}>
              <button className="ci-img" onClick={() => onOpen(p, c.color)}>
                <ProductArt art={p.art} color={col.hex} className="art" />
              </button>
              <div className="ci-main">
                <div className="ci-name">{p.name[lang]}</div>
                <div className="ci-meta">
                  <span className="cdot" style={{ background: col.hex }} /> {col.name[lang]} · {c.size}
                </div>
                <div className="ci-bottom">
                  <b>{formatPrice(p.price * c.qty, lang)}</b>
                  <div className="stepper sm">
                    <button onClick={() => { haptic.tap(); setQty(c.key, c.qty - 1); }} aria-label="minus">
                      {c.qty === 1 ? <IconTrash size={16} /> : <IconMinus size={16} />}
                    </button>
                    <span>{c.qty}</span>
                    <button disabled={c.qty >= 99} onClick={() => { haptic.tap(); setQty(c.key, c.qty + 1); }} aria-label="plus">
                      <IconPlus size={16} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <section className="summary">
        <div className="sum-row"><span>{t.subtotal} ({count})</span><span>{formatPrice(total, lang)}</span></div>
        <div className="sum-row"><span>{t.delivery}</span><span className="muted">{t.deliveryAgreed}</span></div>
        <div className="sum-row total"><span>{t.total}</span><span>{formatPrice(total, lang)}</span></div>
      </section>
    </main>
  );
}
