import { useMemo } from 'react';
import type { Product } from '../../shared/types';
import { ProductGrid } from '../components/ProductCard';
import { Screen } from '../components/Screen';
import { Button, Empty } from '../components/ui';
import { useT } from '../i18n';
import { navigate } from '../lib/router';
import { useStore } from '../store';

export function Favorites() {
  const t = useT();
  const favs = useStore((s) => s.favs);
  const catalog = useStore((s) => s.catalog);
  const list = useMemo(() => {
    const m = new Map((catalog?.products || []).map((p) => [p.id, p]));
    return favs.map((id) => m.get(id)).filter((p): p is Product => !!p);
  }, [favs, catalog]);

  return (
    <Screen tab="favs">
      <header className="page-head">
        <h1>{t.favs_title}</h1>
        {list.length > 0 && <span className="page-count">{list.length}</span>}
      </header>
      {list.length ? (
        <div className="pad">
          <ProductGrid products={list} />
        </div>
      ) : (
        <Empty
          icon="heart"
          title={t.favs_empty}
          text={t.favs_empty_hint}
          action={
            <Button size="md" onClick={() => navigate.tab('catalog')}>
              {t.to_catalog}
            </Button>
          }
        />
      )}
    </Screen>
  );
}
