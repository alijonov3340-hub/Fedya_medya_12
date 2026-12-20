import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { findProduct, type Lang } from '../shared/catalog';
import { DICTS, type Dict } from './i18n';
import { tg } from './lib/telegram';

export interface CartItem { key: string; id: string; size: string; color: string; qty: number }

function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem('am:' + key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function usePersisted<T>(key: string, initial: () => T) {
  const [v, setV] = useState<T>(() => load(key, initial()));
  useEffect(() => {
    try {
      localStorage.setItem('am:' + key, JSON.stringify(v));
    } catch {
      /* xotira to'la */
    }
  }, [key, v]);
  return [v, setV] as const;
}

function detectLang(): Lang {
  const code = (tg?.initDataUnsafe?.user?.language_code || navigator.language || 'uz').slice(0, 2);
  return code === 'ru' ? 'ru' : code === 'en' ? 'en' : 'uz';
}

function useStoreValue() {
  const [lang, setLang] = usePersisted<Lang>('lang', detectLang);
  const [cart, setCart] = usePersisted<CartItem[]>('cart', () => []);
  const [favs, setFavs] = usePersisted<string[]>('favs', () => []);

  // Katalogdan o'chirilgan mahsulotlarni savatdan olib tashlash
  const validCart = useMemo(() => cart.filter((c) => {
    const p = findProduct(c.id);
    return p && p.sizes.includes(c.size) && p.colors.some((x) => x.id === c.color);
  }), [cart]);

  const add = (id: string, size: string, color: string, qty: number) =>
    setCart((prev) => {
      const key = `${id}|${size}|${color}`;
      const ex = prev.find((c) => c.key === key);
      if (ex) return prev.map((c) => (c.key === key ? { ...c, qty: Math.min(99, c.qty + qty) } : c));
      return [...prev, { key, id, size, color, qty }];
    });
  const setQty = (key: string, qty: number) =>
    setCart((prev) => (qty <= 0 ? prev.filter((c) => c.key !== key) : prev.map((c) => (c.key === key ? { ...c, qty: Math.min(99, qty) } : c))));
  const clear = () => setCart([]);
  const toggleFav = (id: string) => setFavs((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const count = validCart.reduce((s, c) => s + c.qty, 0);
  const total = validCart.reduce((s, c) => s + (findProduct(c.id)?.price || 0) * c.qty, 0);

  return {
    lang, setLang, t: DICTS[lang] as Dict,
    cart: validCart, add, setQty, clear, count, total,
    favs, toggleFav,
  };
}

type Store = ReturnType<typeof useStoreValue>;
const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const value = useStoreValue();
  useEffect(() => {
    document.documentElement.lang = value.lang;
  }, [value.lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
};
