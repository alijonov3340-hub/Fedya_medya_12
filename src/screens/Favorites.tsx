import { PRODUCTS, type Product } from '../../shared/catalog';
import { useStore } from '../store';
import { Empty, ProductCard } from '../components/ProductCard';
import { IconHeart } from '../components/Icons';

export function Favorites({ onOpen, onBrowse }: { onOpen: (p: Product) => void; onBrowse: () => void }) {
  const { t, favs } = useStore();
  const list = PRODUCTS.filter((p) => favs.includes(p.id));
  return (
    <main className="page">
      <h1 className="page-title">{t.tabFav}</h1>
      {list.length ? (
        <div className="grid">{list.map((p, i) => <ProductCard key={p.id} p={p} onOpen={onOpen} index={i} />)}</div>
      ) : (
        <Empty
          icon={<IconHeart size={30} />}
          title={t.favEmpty}
          hint={t.favEmptyHint}
          action={<button className="btn-secondary" onClick={onBrowse}>{t.toCatalog}</button>}
        />
      )}
    </main>
  );
}
