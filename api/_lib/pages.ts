/**
 * Ulashish sahifalari: /p/<id> (mahsulot) va /s/<id> (aksiya). Ilovaning o'sha index.html'i, lekin sarlavha, tavsif va rasm
 * (Open Graph) shu mahsulotniki — Instagram, Telegram, WhatsApp havola ko'rinishida mahsulot rasmi va narxi chiqadi;
 * Google uchun JSON-LD (Product: narx, mavjudligi, baho). Odam uchun — oddiy ilova (App.tsx yo'ldan mahsulotni ochadi).
 * Google Merchant Center uchun mahsulotlar lentasi: /google-feed.xml.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { applySales, saleProductIds, saleState } from '../../shared/sale.js';
import { formatSum, pick } from '../../shared/shop.js';
import type { CatalogPayload, Product } from '../../shared/types.js';
import { publicCatalog } from './data.js';
import { appUrl } from './tg.js';

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

let tpl: { at: number; base: string; html: string } | null = null;

/** Ilovaning index.html'i (CDN'dagi statik fayl) — 5 daqiqa xotirada */
async function template(base: string): Promise<string | null> {
  if (tpl && tpl.base === base && Date.now() - tpl.at < 300_000) return tpl.html;
  try {
    const r = await fetch(`${base}/index.html`, { signal: AbortSignal.timeout(5000), headers: { 'User-Agent': 'alif-market-pages' } });
    const html = await r.text();
    if (!r.ok || !html.includes('<div id="root">')) return tpl?.html || null;
    tpl = { at: Date.now(), base, html };
    return html;
  } catch {
    return tpl?.html || null;
  }
}

interface Meta {
  title: string;
  description: string;
  image: string;
  url: string;
  type: 'product' | 'website';
  jsonLd?: unknown;
  /** JavaScript'siz ko'rinadigan qisqa matn */
  body: string;
}

const abs = (u: string | undefined, base: string) => {
  if (!u) return '';
  try {
    const x = new URL(u, base + '/');
    return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : '';
  } catch {
    return '';
  }
};

/** index.html'dagi umumiy teglarni shu sahifaniki bilan almashtirish */
function inject(html: string, m: Meta): string {
  const set = (re: RegExp, tag: string) => (re.test(html) ? (html = html.replace(re, tag)) : (html = html.replace('</head>', `    ${tag}\n  </head>`)));
  set(/<title>[\s\S]*?<\/title>/, `<title>${esc(m.title)}</title>`);
  set(/<meta\s+name="description"[\s\S]*?\/>/, `<meta name="description" content="${esc(m.description)}" />`);
  set(/<meta\s+property="og:type"[\s\S]*?\/>/, `<meta property="og:type" content="${m.type}" />`);
  set(/<meta\s+property="og:title"[\s\S]*?\/>/, `<meta property="og:title" content="${esc(m.title)}" />`);
  set(/<meta\s+property="og:description"[\s\S]*?\/>/, `<meta property="og:description" content="${esc(m.description)}" />`);
  set(/<meta\s+property="og:image"\s[\s\S]*?\/>/, `<meta property="og:image" content="${esc(m.image)}" />`);
  // mahsulot rasmi 4:5 — umumiy rasmning 1200×630 o'lchamlari olib tashlanadi
  html = html.replace(/\s*<meta\s+property="og:image:(width|height)"[\s\S]*?\/>/g, '');
  set(/<meta\s+property="og:url"[\s\S]*?\/>/, `<meta property="og:url" content="${esc(m.url)}" />`);
  set(/<link\s+rel="canonical"[\s\S]*?\/>/, `<link rel="canonical" href="${esc(m.url)}" />`);
  if (m.jsonLd) html = html.replace('</head>', `    <script type="application/ld+json">${JSON.stringify(m.jsonLd).replace(/</g, '\\u003c')}</script>\n  </head>`);
  html = html.replace(/<noscript>[\s\S]*?<\/noscript>/, `<noscript>${m.body}</noscript>`);
  return html;
}

function productMeta(p: Product, data: CatalogPayload, base: string): Meta {
  const s = data.settings;
  const shop = s.shopName || 'Alif Market';
  const name = pick(p.name, 'uz');
  const price = formatSum(p.price, 'uz');
  const old = p.oldPrice && p.oldPrice > p.price ? ` (${formatSum(p.oldPrice, 'uz')} o'rniga)` : '';
  const desc = oneLine(pick(p.description, 'uz'));
  const url = `${base}/p/${encodeURIComponent(p.id)}`;
  const images = [...new Set(p.images.map((i) => abs(i.url, base)).filter(Boolean))];
  const offer: Record<string, unknown> = {
    '@type': 'Offer',
    price: p.price,
    priceCurrency: 'UZS',
    availability: p.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    itemCondition: 'https://schema.org/NewCondition',
    url,
    seller: { '@type': 'Organization', name: shop },
  };
  if (p.sale?.end) offer.priceValidUntil = p.sale.end.slice(0, 10);
  return {
    title: `${name} — ${price} | ${shop}`,
    description: clip(`${name}: ${price}${old}. ${desc ? desc + ' ' : ''}${s.phone ? `Tel: ${s.phone}. ` : ''}Telegram yoki saytda buyurtma bering.`, 300),
    image: images[0] || `${base}/og-v3.jpg`,
    url,
    type: 'product',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name,
      ...(desc ? { description: clip(desc, 5000) } : {}),
      ...(images.length ? { image: images.slice(0, 5) } : {}),
      sku: p.id,
      brand: { '@type': 'Brand', name: shop },
      offers: offer,
      ...(p.rating?.count ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: p.rating.avg, reviewCount: p.rating.count, bestRating: 5, worstRating: 1 } } : {}),
    },
    body: `<h1>${esc(name)}</h1><p>${esc(price)}${esc(old)}</p>${desc ? `<p>${esc(clip(desc, 600))}</p>` : ''}<p>${esc(shop)} — onlayn do'kon.</p>`,
  };
}

/** GET /p/<id>, /s/<id> (vercel.json → /api/app?r=page&p=… yoki &s=…) */
export async function sharePage(req: VercelRequest, res: VercelResponse) {
  const base = appUrl(req);
  const [raw, html] = await Promise.all([publicCatalog(), template(base)]);
  if (!html) {
    res.setHeader('Cache-Control', 'no-store');
    res.redirect(302, '/');
    return;
  }
  const data = { ...raw, products: applySales(raw.products, raw.sales, raw.categories) };
  const shop = data.settings.shopName || 'Alif Market';
  const pid = String(req.query.p || '');
  const sid = String(req.query.s || '');
  let meta: Meta | null = null;
  if (pid) {
    const p = data.products.find((x) => x.id === pid);
    if (p) meta = productMeta(p, data, base);
  } else if (sid) {
    const s = data.sales?.find((x) => x.id === sid);
    if (s && saleState(s) !== 'ended') {
      const ids = saleProductIds(s, data.products, data.categories);
      const items = data.products.filter((p) => ids.has(p.id));
      const title = `${pick(s.title, 'uz')}${s.discount ? ` — ${s.discount}% chegirma` : ''} | ${shop}`;
      const end = s.end ? ` ${new Date(Date.parse(s.end) + 5 * 3600_000).toISOString().slice(0, 10).split('-').reverse().join('.')} gacha.` : '';
      meta = {
        title,
        description: clip(`${oneLine(pick(s.subtitle, 'uz') || '')} ${items.length} ta mahsulot.${end} ${items.slice(0, 6).map((p) => pick(p.name, 'uz')).join(', ')}`.trim(), 300),
        image: abs(s.image || items.find((p) => p.images[0])?.images[0]?.url, base) || `${base}/og-v3.jpg`,
        url: `${base}/s/${encodeURIComponent(s.id)}`,
        type: 'website',
        body: `<h1>${esc(pick(s.title, 'uz'))}</h1><ul>${items.slice(0, 30).map((p) => `<li><a href="/p/${esc(encodeURIComponent(p.id))}">${esc(pick(p.name, 'uz'))} — ${esc(formatSum(p.price, 'uz'))}</a></li>`).join('')}</ul>`,
      };
    }
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.setHeader('CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=86400');
  if (!meta) {
    // topilmadi — oddiy ilova (bosh sahifa), qidiruv tizimlari uchun 404
    res.status(404).send(html);
    return;
  }
  res.status(200).send(inject(html, meta));
}

const xml = (s: unknown) => esc(s).replace(/'/g, '&apos;');

/** /google-feed.xml — Google Merchant Center (bepul Google Shopping) uchun mahsulotlar lentasi */
export async function googleFeed(req: VercelRequest, res: VercelResponse) {
  const base = appUrl(req);
  const raw = await publicCatalog();
  const now = Date.now();
  const shop = raw.settings.shopName || 'Alif Market';
  const priced = applySales(raw.products, raw.sales, raw.categories, now);
  const items = priced
    .filter((p) => p.images.length)
    .map((p) => {
      const base0 = raw.products.find((x) => x.id === p.id)!;
      const regular = Math.max(p.oldPrice || 0, base0.price, p.price);
      const onSale = p.price < regular;
      const imgs = p.images.map((i) => abs(i.url, base)).filter(Boolean);
      const cats = raw.categories;
      const path: string[] = [];
      for (let c = cats.find((x) => x.id === p.category); c && path.length < 6; c = c.parent ? cats.find((x) => x.id === c!.parent) : undefined) path.unshift(pick(c.name, 'uz'));
      return [
        '<item>',
        `<g:id>${xml(p.id)}</g:id>`,
        `<title>${xml(clip(pick(p.name, 'uz'), 150))}</title>`,
        `<description>${xml(clip(oneLine(pick(p.description, 'uz')) || pick(p.name, 'uz'), 5000))}</description>`,
        `<link>${xml(`${base}/p/${encodeURIComponent(p.id)}`)}</link>`,
        `<g:image_link>${xml(imgs[0])}</g:image_link>`,
        ...imgs.slice(1, 10).map((u) => `<g:additional_image_link>${xml(u)}</g:additional_image_link>`),
        `<g:availability>${p.inStock ? 'in_stock' : 'out_of_stock'}</g:availability>`,
        `<g:price>${regular} UZS</g:price>`,
        ...(onSale ? [`<g:sale_price>${p.price} UZS</g:sale_price>`] : []),
        ...(onSale && p.sale?.end ? [`<g:sale_price_effective_date>${new Date(now).toISOString().slice(0, 19)}Z/${p.sale.end.slice(0, 19)}Z</g:sale_price_effective_date>`] : []),
        `<g:condition>new</g:condition>`,
        `<g:brand>${xml(shop)}</g:brand>`,
        `<g:identifier_exists>no</g:identifier_exists>`,
        ...(path.length ? [`<g:product_type>${xml(path.join(' > '))}</g:product_type>`] : []),
        '</item>',
      ].join('');
    });
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.setHeader('CDN-Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400');
  res.status(200).send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>` +
      `<title>${xml(shop)}</title><link>${xml(base + '/')}</link><description>${xml(shop)} — onlayn bozor</description>\n` +
      items.join('\n') +
      `\n</channel></rss>\n`,
  );
}
