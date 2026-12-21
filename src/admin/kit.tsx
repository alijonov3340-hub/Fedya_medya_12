/**
 * Admin panel uchun umumiy shakl (forma) elementlari.
 */
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ARTS, type Art, type L10n } from '../../shared/types';
import { Icon } from '../components/Icons';
import { ProductArt } from '../components/ProductArt';
import { Screen } from '../components/Screen';
import { OptionList, Sheet, TopBar } from '../components/ui';
import { confirmDialog, haptic, useBackHandler, useClosingConfirmation } from '../lib/telegram';
import { adminPost, num, parseNum } from './data';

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

async function loadImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    } catch {
      /* eski brauzerlar — pastdagi usul */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function render(src: ImageBitmap | HTMLImageElement, max: number, quality: number): string {
  const w0 = 'naturalWidth' in src ? src.naturalWidth : src.width;
  const h0 = 'naturalHeight' in src ? src.naturalHeight : src.height;
  const k = Math.min(1, max / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * k));
  const h = Math.max(1, Math.round(h0 * k));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, w, h);
  const webp = c.toDataURL('image/webp', quality);
  if (webp.startsWith('data:image/webp')) return webp;
  return c.toDataURL('image/jpeg', quality + 0.04);
}

function toneOf(src: ImageBitmap | HTMLImageElement): string {
  const c = document.createElement('canvas');
  c.width = c.height = 8;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, 8, 8);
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
}

export interface Uploaded { url: string; thumb?: string; tone?: string }

/** Rasmni kichraytirib (1400px va 560px), serverga yuklaydi */
export async function uploadImage(file: File, folder: 'p' | 'b', withThumb = true): Promise<Uploaded> {
  const img = await loadImage(file);
  const main = render(img, folder === 'b' ? 1600 : 1400, 0.84);
  const thumb = withThumb ? render(img, 560, 0.8) : undefined;
  const tone = toneOf(img);
  if ('close' in img) img.close();
  const r = await adminPost<{ ok: true } & Uploaded>('upload', { file: main, thumb, tone, folder }, 60000);
  return { url: r.url, thumb: r.thumb, tone: r.tone };
}

/** Fayl tanlash oynasini ochadi */
export function useFilePicker(onFiles: (files: File[]) => void, multiple = true) {
  const ref = useRef<HTMLInputElement | null>(null);
  const cb = useRef(onFiles);
  cb.current = onFiles;
  useEffect(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = multiple;
    input.style.display = 'none';
    input.addEventListener('change', () => {
      const files = Array.from(input.files || []);
      input.value = '';
      if (files.length) cb.current(files);
    });
    document.body.appendChild(input);
    ref.current = input;
    return () => input.remove();
  }, [multiple]);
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
