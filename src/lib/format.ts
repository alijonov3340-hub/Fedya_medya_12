import type { Lang } from '../../shared/types';
import { DICTS } from '../i18n';

/** Telefon raqamini yozish paytida chiroyli ko'rinishga keltiradi: +998 90 123 45 67 */
export function formatPhoneInput(v: string): string {
  const plus = v.trim().startsWith('+');
  let d = v.replace(/\D/g, '');
  if (!d) return plus ? '+' : '';
  if (!plus && !d.startsWith('998')) d = '998' + d;
  if (d.startsWith('998')) {
    d = d.slice(0, 12);
    return '+' + [d.slice(0, 3), d.slice(3, 5), d.slice(5, 8), d.slice(8, 10), d.slice(10, 12)].filter(Boolean).join(' ');
  }
  return '+' + d.slice(0, 15);
}

export function phoneValid(v: string): boolean {
  const d = v.replace(/\D/g, '');
  return d.startsWith('998') ? d.length === 12 : d.length >= 10 && d.length <= 15;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function formatDate(iso: string, lang: Lang, withTime = true): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const t = DICTS[lang];
  const now = new Date();
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  let day: string;
  if (same(d, now)) day = t.today;
  else if (same(d, yest)) day = t.yesterday;
  else {
    const m = t.months[d.getMonth()];
    day = lang === 'uz' ? `${d.getDate()}-${m}` : `${d.getDate()} ${m}`;
    if (d.getFullYear() !== now.getFullYear()) day += ` ${d.getFullYear()}`;
  }
  return withTime ? `${day}, ${pad(d.getHours())}:${pad(d.getMinutes())}` : day;
}
