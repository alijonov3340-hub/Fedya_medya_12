import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PRODUCTS, REGIONS } from '../shared/catalog.js';
import { ADMIN_CHAT_ID, BOT_TOKEN, esc, money, tg, validateInitData } from './_lib/telegram.js';

interface OrderItemIn { id: string; size: string; color: string; qty: number }
interface OrderIn {
  initData: string;
  items: OrderItemIn[];
  customer: { name: string; phone: string };
  delivery: { method: 'city' | 'region'; region?: number; address: string };
  comment?: string;
  lang?: string;
}

const clean = (s: unknown, max = 300) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method' });
  if (!BOT_TOKEN || !ADMIN_CHAT_ID) {
    console.error('BOT_TOKEN yoki ADMIN_CHAT_ID sozlanmagan');
    return res.status(500).json({ ok: false, error: 'not_configured' });
  }

  const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as OrderIn;
  const user = validateInitData(body?.initData);
  if (!user) return res.status(401).json({ ok: false, error: 'auth' });

  // Narxlar faqat serverdagi katalogdan olinadi — mijoz narxni o'zgartira olmaydi.
  const lines: { name: string; size: string; color: string; qty: number; sum: number; price: number }[] = [];
  for (const it of Array.isArray(body.items) ? body.items.slice(0, 50) : []) {
    const p = PRODUCTS.find((x) => x.id === it.id);
    const qty = Math.floor(Number(it.qty));
    const color = p?.colors.find((c) => c.id === it.color);
    if (!p || !color || !p.sizes.includes(it.size) || !(qty >= 1 && qty <= 99)) {
      return res.status(400).json({ ok: false, error: 'item' });
    }
    lines.push({ name: p.name.uz, size: it.size, color: color.name.uz, qty, price: p.price, sum: p.price * qty });
  }
  if (!lines.length) return res.status(400).json({ ok: false, error: 'empty' });

  const name = clean(body.customer?.name, 80);
  const phone = clean(body.customer?.phone, 30);
  const address = clean(body.delivery?.address, 300);
  const comment = clean(body.comment, 500);
  const method = body.delivery?.method === 'region' ? 'region' : 'city';
  const region = method === 'region' ? REGIONS[Number(body.delivery?.region)]?.uz : undefined;
  if (!name || phone.replace(/\D/g, '').length < 9 || !address || (method === 'region' && !region)) {
    return res.status(400).json({ ok: false, error: 'fields' });
  }

  const total = lines.reduce((s, l) => s + l.sum, 0);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const orderId = 'AM-' + Date.now().toString(36).toUpperCase().slice(-6);
  const tgName = [user.first_name, user.last_name].filter(Boolean).join(' ');
  const now = new Date().toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent' });

  const text = [
    `🛍 <b>Yangi buyurtma #${esc(orderId)}</b>`,
    `<i>${esc(now)}</i>`,
    '',
    ...lines.map(
      (l, i) =>
        `${i + 1}. <b>${esc(l.name)}</b>\n    ${esc(l.color)} · ${esc(l.size)} · ${l.qty} × ${money(l.price)} = <b>${money(l.sum)}</b>`,
    ),
    '',
    `📦 Jami: <b>${count} dona — ${money(total)}</b>`,
    '',
    `👤 <b>${esc(name)}</b>`,
    `📞 ${esc(phone)}`,
    method === 'city'
      ? `🚚 Toshkent shahri bo'ylab yetkazib berish`
      : `📮 Viloyatga pochta orqali — <b>${esc(region)}</b>`,
    `📍 ${esc(address)}`,
    comment ? `💬 ${esc(comment)}` : '',
    '',
    `Telegram: ${user.username ? '@' + esc(user.username) : esc(tgName)} (ID <code>${user.id}</code>)`,
    `To'lov: qabul qilganda (naqd)`,
  ]
    .filter((l) => l !== null)
    .join('\n');

  const contactUrl = user.username ? `https://t.me/${user.username}` : `tg://user?id=${user.id}`;
  try {
    await tg('sendMessage', {
      chat_id: ADMIN_CHAT_ID,
      text,
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: [[{ text: '💬 Mijozga yozish', url: contactUrl }]] },
    });
  } catch (e) {
    // tg:// havola ba'zi holatlarda qabul qilinmaydi — tugmasiz qayta urinib ko'ramiz
    try {
      await tg('sendMessage', { chat_id: ADMIN_CHAT_ID, text, parse_mode: 'HTML' });
    } catch (e2) {
      console.error(e, e2);
      return res.status(502).json({ ok: false, error: 'telegram' });
    }
  }
  return res.status(200).json({ ok: true, orderId, total });
}
