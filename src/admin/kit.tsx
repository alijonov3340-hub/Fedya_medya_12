/**
 * Admin panel uchun umumiy shakl (forma) elementlari.
 */
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ARTS, type Art, type L10n } from '../../shared/types';
import { Icon } from '../components/Icons';
import { ProductArt } from '../components/ProductArt';
import { Screen } from '../components/Screen';
import { OptionList, Sheet, TopBar } from '../components/ui';
import { ApiError } from '../lib/api';
import { confirmDialog, haptic, tg, useBackHandler, useClosingConfirmation } from '../lib/telegram';
import { adminError, adminPost, num, parseNum } from './data';

/* ---------------- sahifa ---------------- */

export function Page({ title, right, bar, children, className = '' }: { title: ReactNode; right?: ReactNode; bar?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Screen className={`adm ${className}`} bar={bar}>
      <TopBar title={title} right={right} />
      {children}
      <div className="adm-bottom-space" />
    </Screen>
  );
}

export function Card({ title, aside, children, className = '' }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card adm-card ${className}`}>
      {(title || aside) && (
        <div className="adm-card-head">
          {title && <h3 className="card-title">{title}</h3>}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

export function Field({ label, hint, error, children, id, aside }: { label?: ReactNode; hint?: ReactNode; error?: string; children: ReactNode; id?: string; aside?: ReactNode }) {
  return (
    <div className={`field ${error ? 'has-error' : ''}`} data-field={id}>
      {(label || aside) && (
        <div className="field-head">
          {label && (
            <label className="field-label" htmlFor={id}>
              {label}
            </label>
          )}
          {aside}
        </div>
      )}
      {children}
      {error ? <span className="field-err">{error}</span> : hint ? <span className="adm-hint">{hint}</span> : null}
    </div>
  );
}

/* ---------------- matn maydonlari ---------------- */

export function TextInput({ id, value, onChange, placeholder, multiline, maxLength = 200, type = 'text', inputMode, rows = 3, autoFocus, mono }: {
  id?: string; value: string; onChange: (v: string) => void; placeholder?: string; multiline?: boolean; maxLength?: number;
  type?: string; inputMode?: 'text' | 'numeric' | 'tel' | 'url' | 'decimal'; rows?: number; autoFocus?: boolean; mono?: boolean;
}) {
  if (multiline) {
    return <textarea id={id} className="input" rows={rows} value={value} maxLength={maxLength} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} autoFocus={autoFocus} />;
  }
  return (
    <input
      id={id}
      className={`input ${mono ? 'adm-mono' : ''}`}
      type={type}
      inputMode={inputMode}
      value={value}
      maxLength={maxLength}
      placeholder={placeholder}
      autoComplete="off"
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

/** Narx/summa maydoni: 1250000 → "1 250 000", oxirida "so'm" */
export function MoneyInput({ id, value, onChange, placeholder = '0', suffix = "so'm" }: { id?: string; value: number | null; onChange: (v: number | null) => void; placeholder?: string; suffix?: string }) {
  return (
    <label className="adm-money">
      <input
        id={id}
        className="input"
        inputMode="numeric"
        value={value == null ? '' : num(value)}
        placeholder={placeholder}
        onChange={(e) => {
          const n = parseNum(e.target.value);
          onChange(n == null ? null : Math.min(n, 999_999_999));
        }}
      />
      <span>{suffix}</span>
    </label>
  );
}

const LANG_TABS: { id: keyof L10n; label: string; ph: string }[] = [
  { id: 'uz', label: "O'zbekcha", ph: "o'zbekcha" },
  { id: 'ru', label: 'Ruscha', ph: 'ruscha' },
  { id: 'en', label: 'Inglizcha', ph: 'inglizcha' },
];

/** 3 tilli matn: ruscha va inglizcha har doim ixtiyoriy (bo'sh bo'lsa o'zbekchasi ko'rinadi) */
export function L10nInput({ id, value, onChange, multiline, maxLength = 120, placeholder, rows, required }: {
  id?: string; value: L10n; onChange: (v: L10n) => void; multiline?: boolean; maxLength?: number; placeholder?: string; rows?: number; required?: boolean;
}) {
  const [lang, setLang] = useState<keyof L10n>('uz');
  const tab = LANG_TABS.find((t) => t.id === lang)!;
  return (
    <div className="adm-l10n">
      <div className="adm-l10n-tabs" role="tablist">
        {LANG_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={lang === t.id}
            className={`${lang === t.id ? 'is-active' : ''} ${(value[t.id] || '').trim() ? 'is-filled' : ''}`}
            onClick={() => {
              haptic.select();
              setLang(t.id);
            }}
          >
            {t.id.toUpperCase()}
            <i />
          </button>
        ))}
        <span className="adm-l10n-note">{lang !== 'uz' ? "bo'sh qolsa o'zbekchasi ko'rinadi" : required ? 'majburiy' : 'ixtiyoriy'}</span>
      </div>
      <TextInput
        id={id}
        value={value[lang] || ''}
        multiline={multiline}
        rows={rows}
        maxLength={maxLength}
        placeholder={placeholder ? `${placeholder} (${tab.ph})` : tab.label}
        onChange={(v) => onChange({ ...value, [lang]: v })}
      />
    </div>
  );
}

/* ---------------- tanlovlar ---------------- */

export function SwitchRow({ label, hint, checked, onChange, disabled }: { label: ReactNode; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={`switch-row adm-switch ${disabled ? 'is-disabled' : ''}`}>
      <span className="adm-switch-text">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </span>
      <input
        type="checkbox"
        className="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => {
          haptic.select();
          onChange(e.target.checked);
        }}
      />
    </label>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="adm-seg" role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={o.value === value ? 'is-active' : ''}
          onClick={() => {
            haptic.select();
            onChange(o.value);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Ro'yxatdan tanlash: bosilganda pastdan oyna chiqadi */
export function Select<T extends string | number>({ id, value, options, onChange, placeholder = 'Tanlang', title }: {
  id?: string; value: T | null; options: { value: T; label: ReactNode; hint?: ReactNode }[]; onChange: (v: T) => void; placeholder?: string; title: string;
}) {
  const [open, setOpen] = useState(false);
  const cur = options.find((o) => o.value === value);
  return (
    <>
      <button id={id} type="button" className={`input select ${cur ? '' : 'is-placeholder'}`} onClick={() => setOpen(true)}>
        <span>{cur ? cur.label : placeholder}</span>
        <Icon name="down" size={18} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <OptionList
          options={options}
          value={value as T}
          onPick={(v) => {
            onChange(v);
            setOpen(false);
          }}
        />
      </Sheet>
    </>
  );
}

/* ---------------- illyustratsiya tanlash ---------------- */

export const ART_NAMES: Record<Art, string> = {
  tshirt: 'Futbolka', polo: 'Polo', shirt: "Ko'ylak", hoodie: 'Hudi', sweater: 'Sviter', jacket: 'Kurtka', puffer: 'Puxovik', coat: 'Palto',
  jeans: 'Jinsi', pants: 'Shim', joggers: 'Jogger', shorts: 'Shorti', sneakers: 'Krossovka', shoes: 'Tufli', cap: 'Kepka', belt: 'Kamar',
};

export function ArtPicker({ value, color, onChange, allowNone }: { value: Art | null | undefined; color: string; onChange: (a: Art | null) => void; allowNone?: boolean }) {
  return (
    <div className="adm-arts">
      {allowNone && (
        <button type="button" className={`adm-art ${!value ? 'is-active' : ''}`} onClick={() => onChange(null)}>
          <span className="adm-art-none">
            <Icon name="x" size={18} />
          </span>
          <small>Yo'q</small>
        </button>
      )}
      {ARTS.map((a) => (
        <button
          key={a}
          type="button"
          className={`adm-art ${value === a ? 'is-active' : ''}`}
          onClick={() => {
            haptic.select();
            onChange(a);
          }}
        >
          <span className="adm-art-box">
            <ProductArt art={a} color={color} />
          </span>
          <small>{ART_NAMES[a]}</small>
        </button>
      ))}
    </div>
  );
}

/* ---------------- saqlanmagan o'zgarishlar ---------------- */

export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * O'zgarishlar saqlanmagan bo'lsa, "Orqaga" bosilganda so'raydi.
 * onLeave — sahifani yopish funksiyasi.
 */
export function useLeaveGuard(dirty: boolean, onLeave: () => void) {
  useClosingConfirmation(dirty);
  useBackHandler(
    dirty
      ? async () => {
          if (await confirmDialog("O'zgarishlar saqlanmadi. Chiqib ketasizmi?", 'Chiqish', true)) onLeave();
        }
      : null,
  );
}

/* ---------------- rasm yuklash ---------------- */

/** Rasm yuklash xatosi. code — qisqa sabab (foydalanuvchiga matn tanlash va diagnostika uchun). */
export class UploadError extends Error {
  constructor(public code: string, public detail = '') {
    super(code);
  }
}

type Kind = 'jpeg' | 'png' | 'webp' | 'gif' | 'heic' | 'avif' | 'other';

/** Telefon rasmni o'qiy olmasa, shu turdagi fayl o'zgarishsiz yuboriladi */
const RAW_KINDS: Kind[] = ['jpeg', 'png', 'webp'];
/** Server 3 MB gacha qabul qiladi; JSON (base64) va Vercel cheklovi (4,5 MB) uchun zaxira bilan */
const RAW_MAX = 2_800_000;
const MAX_B64 = 3_900_000;

const errText = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 160);

/** Faylning birinchi baytlariga qarab haqiqiy turini aniqlaydi (nomi va MIME ishonchsiz bo'lishi mumkin). */
async function sniffFile(file: File): Promise<Kind> {
  let b: Uint8Array;
  try {
    b = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  } catch {
    return 'other';
  }
  const at = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b[0] === 0x89 && at(1, 4) === 'PNG') return 'png';
  if (at(0, 4) === 'RIFF' && at(8, 12) === 'WEBP') return 'webp';
  if (at(0, 3) === 'GIF') return 'gif';
  if (at(4, 8) === 'ftyp') {
    const brand = at(8, 12);
    if (brand === 'avif' || brand === 'avis') return 'avif';
    if (/^(hei[cmsx]|hev[cmsx]|mif1|msf1)$/.test(brand)) return 'heic';
  }
  return 'other';
}

interface Decoded {
  src: CanvasImageSource;
  w: number;
  h: number;
  free: () => void;
}

/** Rasmni o'qiydi: avval createImageBitmap (EXIF bo'yicha to'g'ri burilgan), bo'lmasa oddiy <img>. */
async function decodeImage(file: File): Promise<Decoded> {
  let first: unknown = null;
  if (typeof createImageBitmap === 'function') {
    try {
      const bm = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
      if (bm.width && bm.height) return { src: bm, w: bm.width, h: bm.height, free: () => bm.close() };
      bm.close();
    } catch (e) {
      first = e;
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      const timer = setTimeout(() => reject(new Error('img timeout')), 30000);
      el.onload = () => {
        clearTimeout(timer);
        resolve(el);
      };
      el.onerror = () => {
        clearTimeout(timer);
        reject(new Error('img error'));
      };
      el.src = url;
    });
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('img empty');
    return { src: img, w: img.naturalWidth, h: img.naturalHeight, free: () => URL.revokeObjectURL(url) };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw new UploadError('decode', `${first ? `${errText(first)} | ` : ''}${errText(e)}`);
  }
}

let webpOk: boolean | undefined;
/** Canvas WebP chiqara oladimi (Safari/iPhone — yo'q, u holda JPEG). Bir marta tekshiriladi. */
function canWebp(): boolean {
  if (webpOk === undefined) {
    const c = document.createElement('canvas');
    c.width = c.height = 2;
    try {
      webpOk = c.toDataURL('image/webp', 0.8).startsWith('data:image/webp');
    } catch {
      webpOk = false;
    } finally {
      c.width = c.height = 0;
    }
  }
  return webpOk;
}

/** Rasmni kichraytirib, WebP yoki JPEG (data URL) qilib qaytaradi. */
function encode(img: Decoded, max: number, quality: number): string {
  const k = Math.min(1, max / Math.max(img.w, img.h));
  const w = Math.max(1, Math.round(img.w * k));
  const h = Math.max(1, Math.round(img.h * k));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  try {
    const ctx = c.getContext('2d');
    if (!ctx) throw new UploadError('canvas', `getContext null ${w}x${h}`);
    ctx.fillStyle = '#ffffff'; // shaffof PNG qora fon bo'lib qolmasin
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img.src, 0, 0, w, h);
    const out = canWebp() ? c.toDataURL('image/webp', quality) : c.toDataURL('image/jpeg', Math.min(0.92, quality + 0.04));
    if (!/^data:image\/(webp|jpeg);base64,./.test(out)) throw new UploadError('canvas', `toDataURL ${out.slice(0, 24)} ${w}x${h}`);
    return out;
  } finally {
    // iPhone: canvas xotirasini darhol bo'shatamiz, aks holda bir necha rasmdan keyin xotira tugaydi
    c.width = c.height = 0;
  }
}

/** Rasmning o'rtacha rangi — rasm yuklanguncha fon sifatida ko'rinadi */
function toneOf(img: Decoded): string | undefined {
  const c = document.createElement('canvas');
  c.width = c.height = 8;
  try {
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return undefined;
    ctx.fillStyle = '#ffffff'; // asosiy rasmdagi kabi oq fon
    ctx.fillRect(0, 0, 8, 8);
    ctx.drawImage(img.src, 0, 0, 8, 8);
    const d = ctx.getImageData(0, 0, 8, 8).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) {
      r += d[i];
      g += d[i + 1];
      b += d[i + 2];
    }
    const n = d.length / 4;
    const hex = (v: number) => Math.round(v / n).toString(16).padStart(2, '0');
    return `#${hex(r)}${hex(g)}${hex(b)}`;
  } catch {
    return undefined;
  } finally {
    c.width = c.height = 0;
  }
}

function readDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(r.error || new Error('read error'));
    r.readAsDataURL(file);
  });
}

export interface Uploaded { url: string; thumb?: string; tone?: string }

/** Serverga yuboradi; internet uzilib qolsa yoki server vaqtincha xato bersa — bir marta qayta urinadi. */
async function send(body: Record<string, unknown>): Promise<Uploaded> {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await adminPost<{ ok: true } & Uploaded>('upload', body, 60000);
      return { url: r.url, thumb: r.thumb, tone: r.tone };
    } catch (e) {
      const again = e instanceof ApiError && (e.code === 'network' || e.status >= 500);
      if (!again || attempt >= 2) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

/** Muvaffaqiyatsiz yuklash haqida serverga qisqa ma'lumot (sababini keyin aniqlash uchun). */
function report(e: unknown, file: File, kind: Kind, stage: string) {
  // Server javob bergan xatolarni server o'zi yozib qo'ygan
  if (e instanceof ApiError && (e.data || e.code === 'auth' || e.code === 'forbidden')) return;
  const code = e instanceof UploadError || e instanceof ApiError ? e.code : 'unknown';
  const detail = e instanceof UploadError ? e.detail : e instanceof ApiError ? `http ${e.status}` : errText(e);
  void adminPost('upload.fail', {
    code,
    stage,
    detail,
    kind,
    mime: file.type,
    size: file.size,
    platform: tg?.platform || 'web',
    version: tg?.version || '',
  }).catch(() => {});
}

/**
 * Rasmni telefonning o'zida kichraytiradi (1400/1600px va 560px), keyin serverga yuboradi.
 * Telefon rasmni qayta ishlay olmasa, kichik JPG/PNG/WEBP faylning o'zi yuboriladi.
 */
export async function uploadImage(file: File, folder: 'p' | 'b', withThumb = true): Promise<Uploaded> {
  const kind = await sniffFile(file);
  let stage = 'decode';
  try {
    let body: Record<string, unknown> | null = null;
    let failure: unknown = null;
    try {
      const img = await decodeImage(file);
      try {
        stage = 'encode';
        let main = encode(img, folder === 'b' ? 1600 : 1400, 0.84);
        if (main.length > MAX_B64) main = encode(img, 1200, 0.7);
        if (main.length > MAX_B64) throw new UploadError('too_large', `encoded ${main.length}`);
        const thumb = withThumb ? encode(img, 560, 0.8) : undefined;
        body = { file: main, thumb, tone: toneOf(img), folder };
      } finally {
        img.free();
      }
    } catch (e) {
      failure = e;
    }
    if (!body && RAW_KINDS.includes(kind) && file.size <= RAW_MAX) {
      stage = 'raw';
      body = { file: await readDataUrl(file), folder };
    }
    if (!body) {
      const f = failure instanceof UploadError ? failure : new UploadError(stage === 'encode' ? 'canvas' : 'decode', errText(failure));
      if (f.code === 'decode' && kind === 'heic') throw new UploadError('heic', f.detail);
      if (f.code === 'decode' && kind === 'other' && file.type && !file.type.startsWith('image/')) throw new UploadError('not_image', file.type);
      throw f;
    }
    stage = 'send';
    return await send(body);
  } catch (e) {
    report(e, file, kind, stage);
    throw e;
  }
}

const UPLOAD_ERRORS: Record<string, string> = {
  heic: "Bu rasm HEIC formatida — telefon uni ocha olmadi. Rasmni skrinshot qilib yoki JPG qilib saqlab, qayta yuklang.",
  decode: "Rasmni ochib bo'lmadi. Boshqa rasm tanlang yoki rasmni skrinshot qilib yuklang.",
  not_image: 'Bu fayl rasm emas. JPG yoki PNG rasm tanlang.',
  broken: "Rasm fayli buzilgan yoki oxirigacha yuklanmagan. Boshqa rasm tanlang.",
  canvas: 'Telefon xotirasi yetmadi. Ilovani yopib qayta oching, keyin rasmni yana yuklang.',
  too_large: 'Rasm juda katta. Kichikroq rasm tanlang.',
  timeout: "Internet sekin — rasm yuborib bo'lmadi. Qayta urinib ko'ring.",
  network: "Internet bilan aloqa yo'q. Aloqani tekshirib, qayta urinib ko'ring.",
  server: "Serverda xatolik. Birozdan so'ng qayta urinib ko'ring.",
};

/** Yuklash xatosini tushunarli matnga aylantiradi (oxirida — qisqa xato kodi, yordam so'rashda kerak bo'ladi). */
export function uploadErrorText(e: unknown): string {
  const code = e instanceof UploadError || e instanceof ApiError ? e.code : 'decode';
  const text = UPLOAD_ERRORS[code] || (e instanceof ApiError ? adminError(e) : UPLOAD_ERRORS.decode);
  return `${text} (kod: ${code})`;
}

/**
 * Fayl tanlash oynasini ochadi.
 * Input sahifada turadi, lekin ko'rinmaydi: display:none emas — ba'zi WebView'lar yashirin inputni ochmaydi.
 */
export function useFilePicker(onFiles: (files: File[]) => void, multiple = true, accept = 'image/*') {
  const ref = useRef<HTMLInputElement | null>(null);
  const cb = useRef(onFiles);
  cb.current = onFiles;
  useEffect(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.tabIndex = -1;
    input.setAttribute('aria-hidden', 'true');
    input.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;z-index:-1';
    const onChange = () => {
      const files = Array.from(input.files || []);
      input.value = '';
      if (files.length) cb.current(files);
    };
    input.addEventListener('change', onChange);
    document.body.appendChild(input);
    ref.current = input;
    return () => {
      input.removeEventListener('change', onChange);
      input.remove();
    };
  }, [multiple, accept]);
  return () => ref.current?.click();
}

/* ---------------- boshqa ---------------- */

export function StatusDot({ kind }: { kind: 'ok' | 'warn' | 'off' }) {
  return <i className={`adm-dot adm-dot--${kind}`} aria-hidden="true" />;
}

export function EmptyBox({ icon, title, text, action }: { icon: Parameters<typeof Icon>[0]['name']; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="adm-empty">
      <span className="adm-empty-icon">
        <Icon name={icon} size={26} />
      </span>
      <b>{title}</b>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

/** Ro'yxatda yuqoriga/pastga surish tugmalari */
export function MoveButtons({ index, count, onMove }: { index: number; count: number; onMove: (from: number, to: number) => void }) {
  return (
    <span className="adm-move" onClick={(e) => e.stopPropagation()}>
      <button type="button" aria-label="Yuqoriga" disabled={index === 0} onClick={() => onMove(index, index - 1)}>
        <Icon name="arrowUp" size={16} />
      </button>
      <button type="button" aria-label="Pastga" disabled={index === count - 1} onClick={() => onMove(index, index + 1)}>
        <Icon name="arrowDown" size={16} />
      </button>
    </span>
  );
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = list.slice();
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}
