/**
 * Kompyuter (keng ekran) rejimi: 1024 px dan keng oynada ilova kompyuter ko'rinishida chiziladi —
 * tepada menyu va qidiruv, pastki menyu o'rniga; mahsulot, savat va rasmiylashtirish ikki ustunli.
 */
import { useSyncExternalStore } from 'react';

export const WIDE_QUERY = '(min-width: 1024px)';
const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(WIDE_QUERY) : null;

export const isWide = () => !!mq?.matches;

export const useWide = () =>
  useSyncExternalStore(
    (f) => {
      mq?.addEventListener('change', f);
      return () => mq?.removeEventListener('change', f);
    },
    isWide,
    () => false,
  );
