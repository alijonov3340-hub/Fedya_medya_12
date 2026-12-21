/**
 * SMS matni: andozadan (shablondan) tayyor matn, belgilar soni va telefon raqamni tekshirish.
 * Admin panel (ko'rib chiqish) va server (yuborish) bir xil funksiyalardan foydalanadi.
 */
import type { SmsSettings } from './types.js';

export const SMS_VARS = [
  { key: 'dokon', label: "Do'kon nomi", fixed: true },
  { key: 'tel', label: "Do'kon telefoni", fixed: true },
  { key: 'raqam', label: 'Buyurtma raqami', fixed: false },
  { key: 'summa', label: 'Jami summa', fixed: false },
  { key: 'ism', label: 'Mijoz ismi', fixed: false },
] as const;

export type SmsVars = Partial<Record<(typeof SMS_VARS)[number]['key'], string>>;

export const SMS_DEFAULT_TEXT: Record<SmsSettings['trigger'], string> = {
  confirmed: '{dokon}: buyurtmangiz qabul qilindi va tez orada yetkazib beriladi. Savollar uchun: {tel}',
  new: "{dokon}: buyurtmangiz qabul qilindi. Operatorimiz tez orada siz bilan bog'lanadi. Tel: {tel}",
};

export const DEFAULT_SMS: SmsSettings = {
  enabled: false,
  email: '',
  password: '',
  from: '4546',
  trigger: 'confirmed',
  template: SMS_DEFAULT_TEXT.confirmed,
};

/** Telefonda yoziladigan "o‘", "g‘" va qo'shtirnoqlarni oddiy belgiga almashtiradi (SMS arzonroq va shablonga mos). */
export const smsSafe = (s: string) =>
  s
    .replace(/[\u02BB\u02BC\u2018\u2019\u0060\u00B4]/g, "'")
    .replace(/[\u201C\u201D\u00AB\u00BB\u201E]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();

/** Andozadagi {o'zgaruvchi} larni qiymat bilan almashtiradi. */
export function renderSms(template: string, vars: SmsVars): string {
  const v = vars as Record<string, string | undefined>;
  return smsSafe(template.replace(/\{(\w+)\}/g, (m, k: string) => (k.toLowerCase() in v ? v[k.toLowerCase()] ?? '' : m)));
}

/** Matnda buyurtmaga qarab o'zgaradigan qism bormi ({raqam}, {summa}, {ism}) */
export const smsHasVars = (template: string) =>
  SMS_VARS.some((x) => !x.fixed && new RegExp(`\\{${x.key}\\}`, 'i').test(template));

const GSM = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM_EXT = '^{}\\[~]|€\f';

/** Belgilar soni va nechta SMS bo'lishi (lotin — 160/153, kirill yoki maxsus belgi — 70/67). */
export function smsInfo(text: string) {
  let len = 0;
  let unicode = false;
  for (const ch of text) {
    if (GSM.includes(ch)) len += 1;
    else if (GSM_EXT.includes(ch)) len += 2;
    else unicode = true;
  }
  if (unicode) len = [...text].length;
  const one = unicode ? 70 : 160;
  const many = unicode ? 67 : 153;
  return { chars: len, unicode, parts: len === 0 ? 0 : len <= one ? 1 : Math.ceil(len / many) };
}

/** O'zbekiston raqami: "+998 90 123-45-67", "90 123 45 67" → "998901234567". Boshqa raqam — null. */
export function smsPhone(raw: string): string | null {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.length === 9) d = '998' + d;
  return /^998\d{9}$/.test(d) ? d : null;
}

/** 998901234567 → "+998 90 123 45 67" */
export const prettyPhone = (d: string) =>
  /^998\d{9}$/.test(d) ? `+998 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10)}` : d;
