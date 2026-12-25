/**
 * Katalog qidiruvi matni — katalogdagi qidiruv maydoni va kompyuterdagi tepa menyu qidiruvi bitta matnni ishlatadi.
 */
import { useSyncExternalStore } from 'react';

let q = '';
const subs = new Set<() => void>();

export const getSearch = () => q;
export function setSearch(next: string) {
  if (next === q) return;
  q = next;
  subs.forEach((f) => f());
}
export const useSearch = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => q,
  );
