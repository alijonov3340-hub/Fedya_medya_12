/**
 * Telegram kanalga mahsulot posti: boshlang'ich matn, oddiy belgilash (*qalin*, ~ustidan chizilgan~),
 * tugmalar va havolalar. Admin panel (ko'rinish) va server (yuborish) birga ishlatadi.
 */
import { formatSum, pick } from './shop.js';
import type { Lang, Product, RatingInfo } from './types.js';

/** Telegram rasm izohi 1024 belgigacha; zaxira bilan */
export const POST_MAX = 1000;

const T = {
  colors: { uz: 'Ranglar', ru: 'Цвета', en: 'Colours' },
  sizes: { uz: "O'lchamlar", ru: 'Размеры', en: 'Sizes' },
  reviews: { uz: 'ta sharh', ru: 'отз.', en: 'reviews' },
  soldOut: { uz: '⏳ Hozircha qolmagan — tez orada keladi', ru: '⏳ Сейчас нет в наличии — скоро будет', en: '⏳ Out of stock — back soon' },
  cta: {
    uz: '👇 Buyurtma berish uchun pastdagi tugmani bosing',
    ru: '👇 Чтобы заказать, нажмите кнопку ниже',
    en: '👇 Tap the button below to order',
  },
  order: { uz: '🛍 Buyurtma berish', ru: '🛍 Заказать', en: '🛍 Order now' },
  shop: { uz: "🏪 Do'konga o'tish", ru: '🏪 Весь магазин', en: '🏪 Visit the store' },
} as const;

const BADGE: Record<string, string> = { new: '✨', hit: '🔥', sale: '🏷' };

const percentOff = (p: Product) => (p.oldPrice && p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0);

/** Tavsifning boshi: ~max belgigacha, gap yoki so'z oxirida kesiladi */
function excerpt(s: string, max: number): string {
  const t = s.replace(/\s+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const dot = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '), cut.lastIndexOf('\n'));
  if (dot > max * 0.5) return cut.slice(0, dot + 1).trim();
  const sp = cut.lastIndexOf(' ');
  return `${(sp > max * 0.5 ? cut.slice(0, sp) : cut).replace(/[\s,;:–-]+$/, '')}…`;
}

/** Postning boshlang'ich matni (admin o'zgartirishi mumkin) */
const SALE_UNTIL: Record<Lang, (d: string) => string> = {
  uz: (d) => `Aksiya ${d} gacha`,
  ru: (d) => `Акция до ${d}`,
  en: (d) => `Sale until ${d}`,
};

export function postText(p: Product, lang: Lang, rating?: RatingInfo | null): string {
  const lines: string[] = [];
  const badge = p.badge ? BADGE[p.badge] : percentOff(p) ? BADGE.sale : '';
  lines.push(`${badge ? `${badge} ` : ''}*${pick(p.name, lang).replace(/[*~]/g, '')}*`, '');
  const off = percentOff(p);
  lines.push(off ? `💰 ~${formatSum(p.oldPrice!, lang)}~ → *${formatSum(p.price, lang)}* (−${off}%)` : `💰 *${formatSum(p.price, lang)}*`);
  if (p.sale?.end) {
    // Toshkent vaqti bo'yicha kun.oy
    const d = new Date(Date.parse(p.sale.end) + 5 * 3600_000);
    lines.push(`⏳ ${SALE_UNTIL[lang](`${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}`)}`);
  }
  const colors = (p.colors || []).map((c) => pick(c.name, lang)).filter(Boolean);
  if (colors.length) lines.push(`🎨 ${T.colors[lang]}: ${colors.join(', ')}`);
  if (p.sizes?.length) lines.push(`📏 ${T.sizes[lang]}: ${p.sizes.join(', ')}`);
  if (rating?.count) lines.push(`⭐ ${rating.avg.toFixed(1).replace('.', lang === 'en' ? '.' : ',')} · ${rating.count} ${T.reviews[lang]}`);
  if (!p.inStock) lines.push(T.soldOut[lang]);
  const desc = excerpt(pick(p.description, lang).replace(/[*~]/g, ''), 360);
  if (desc) lines.push('', desc);
  lines.push('', T.cta[lang]);
  return lines.join('\n');
}

export interface PostSeg { text: string; b?: boolean; s?: boolean }

/** "*qalin*" va "~chizilgan~" — bir qator ichida, ichi bo'sh joy bilan boshlanmasa/tugamasa */
const MARK = /\*(\S(?:[^*\n]*?\S)?)\*|~(\S(?:[^~\n]*?\S)?)~/g;

export function postSegments(text: string): PostSeg[] {
  const out: PostSeg[] = [];
  let last = 0;
  for (const m of text.matchAll(MARK)) {
    if (m.index! > last) out.push({ text: text.slice(last, m.index) });
    out.push(m[1] != null ? { text: m[1], b: true } : { text: m[2], s: true });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** Telegram'da ko'rinadigan uzunlik (belgilash belgilarisiz) */
export const postLength = (text: string) => postSegments(text).reduce((n, s) => n + [...s.text].length, 0);

/** Mahsulotning Telegram havolasi: asosiy ilova yoqilgan bo'lsa — to'g'ridan-to'g'ri ilovada ochiladi */
export function productDeepLink(bot: string, mainApp: boolean, id: string): string {
  return `https://t.me/${bot}?${mainApp ? 'startapp' : 'start'}=p_${id}`;
}

export function shopDeepLink(bot: string, mainApp: boolean): string {
  return mainApp ? `https://t.me/${bot}?startapp` : `https://t.me/${bot}`;
}

/** Post ostidagi tugmalar (kanalda faqat URL tugmalari ishlaydi) */
export function postButtons(bot: string, mainApp: boolean, productId: string, lang: Lang) {
  return [
    [{ text: T.order[lang], url: productDeepLink(bot, mainApp, productId) }],
    [{ text: T.shop[lang], url: shopDeepLink(bot, mainApp) }],
  ];
}

/** Kanal yoki post havolasi: ochiq kanal — t.me/<nom>, yopiq kanal — t.me/c/<id>/<post> (faqat a'zolarga ochiladi; postsiz — '') */
export function channelLink(ch: { id: number; username?: string | null }, message?: number): string {
  if (ch.username) return message ? `https://t.me/${ch.username}/${message}` : `https://t.me/${ch.username}`;
  return message ? `https://t.me/c/${String(ch.id).replace(/^-100/, '')}/${message}` : '';
}
