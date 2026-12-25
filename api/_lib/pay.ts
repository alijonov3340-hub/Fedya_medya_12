/**
 * Onlayn to'lov: Telegram Payments orqali Click / Payme (kalit @BotFather → Payments bo'limidan olinadi).
 * Summalar tiyinda yuboriladi (1 so'm = 100 tiyin).
 */
import { pick, variantText } from '../../shared/shop.js';
import type { Order } from '../../shared/types.js';
import { tg } from './tg.js';

const LABEL = {
  goods: { uz: 'Mahsulotlar', ru: 'Товары', en: 'Items' },
  delivery: { uz: 'Yetkazib berish', ru: 'Доставка', en: 'Delivery' },
};

/** Rasm manzilini to'liq (https://...) qiladi: ilova bilan keladigan fotolar "/products/..." ko'rinishida saqlanadi. */
export function absImage(u: string | undefined | null, base: string): string {
  if (!u) return '';
  if (/^https:\/\//.test(u)) return u;
  return u.startsWith('/') && /^https:\/\//.test(base) ? base.replace(/\/+$/, '') + u : '';
}

/** base — ilova manzili (appUrl): nisbiy rasm manzillarini to'liq qilish uchun. */
export async function createInvoiceLink(o: Order, shopName: string, token: string, base = ''): Promise<string> {
  const lang = o.lang;
  const goods = o.subtotal - o.discount;
  const prices = [{ label: pick(LABEL.goods, lang) + (o.discount ? ` (−${o.discount})` : ''), amount: goods * 100 }];
  if (o.deliveryFee) prices.push({ label: pick(LABEL.delivery, lang), amount: o.deliveryFee * 100 });
  const description = o.items
    .map((l) => `${pick(l.name, lang)}${variantText(l.colorName, l.size, lang) ? ` (${variantText(l.colorName, l.size, lang, ', ')})` : ''} ×${l.qty}`)
    .join('; ')
    .slice(0, 250);
  const photo = o.items.map((l) => absImage(l.image, base)).find(Boolean);
  return tg<string>('createInvoiceLink', {
    title: `${shopName} #${o.id}`.slice(0, 32),
    description: description || `#${o.id}`,
    payload: o.id,
    provider_token: token,
    currency: 'UZS',
    prices,
    ...(photo ? { photo_url: photo, photo_width: 480, photo_height: 600 } : {}),
  });
}

/** Admin kalitni saqlaganda tekshirib ko'rish uchun: kichik sinov hisob-fakturasi yaratiladi (to'lanmaydi). */
export async function testPaymentToken(token: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await tg<string>('createInvoiceLink', {
      title: 'Test',
      description: 'Token check',
      payload: 'token-check',
      provider_token: token,
      currency: 'UZS',
      prices: [{ label: 'Test', amount: 5_000_000 }],
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message.replace(/^Telegram createInvoiceLink: /, '') };
  }
}
