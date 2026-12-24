/**
 * Telegram Mini App API bilan ishlash uchun yordamchilar.
 * Ilova Telegram'dan tashqarida (oddiy brauzerda) ochilsa ham ishlayveradi — o'rniga brauzer funksiyalari ishlatiladi.
 */
import { useEffect, useRef } from 'react';

export interface TgUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
  allows_write_to_pm?: boolean;
}

type Inset = { top: number; bottom: number; left: number; right: number };
type PopupButton = { id?: string; type?: 'default' | 'ok' | 'close' | 'cancel' | 'destructive'; text?: string };
export type InvoiceStatus = 'paid' | 'cancelled' | 'failed' | 'pending' | 'external';

interface Haptic {
  impactOccurred(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void;
  notificationOccurred(type: 'error' | 'success' | 'warning'): void;
  selectionChanged(): void;
}

interface SimpleButton { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void }

export interface WebApp {
  initData: string;
  initDataUnsafe: { user?: TgUser; start_param?: string };
  version: string;
  platform: string;
  colorScheme: 'light' | 'dark';
  themeParams: Record<string, string | undefined>;
  safeAreaInset?: Inset;
  contentSafeAreaInset?: Inset;
  ready(): void;
  expand(): void;
  close(): void;
  isVersionAtLeast(v: string): boolean;
  setHeaderColor(c: string): void;
  setBackgroundColor(c: string): void;
  setBottomBarColor?(c: string): void;
  disableVerticalSwipes?(): void;
  requestFullscreen?(): void;
  isFullscreen?: boolean;
  enableClosingConfirmation(): void;
  disableClosingConfirmation(): void;
  onEvent(e: string, cb: (...a: any[]) => void): void;
  offEvent(e: string, cb: (...a: any[]) => void): void;
  openTelegramLink(url: string): void;
  openLink(url: string, opts?: { try_instant_view?: boolean }): void;
  openInvoice(url: string, cb?: (status: InvoiceStatus) => void): void;
  showPopup(p: { title?: string; message: string; buttons?: PopupButton[] }, cb?: (id: string) => void): void;
  showAlert(msg: string, cb?: () => void): void;
  showConfirm(msg: string, cb?: (ok: boolean) => void): void;
  requestContact?(cb: (ok: boolean, res?: { responseUnsafe?: { contact?: { phone_number?: string } } }) => void): void;
  requestWriteAccess?(cb?: (ok: boolean) => void): void;
  addToHomeScreen?(): void;
  checkHomeScreenStatus?(cb: (status: 'unsupported' | 'unknown' | 'added' | 'missed') => void): void;
  HapticFeedback?: Haptic;
  BackButton: SimpleButton;
  SettingsButton?: SimpleButton;
  CloudStorage?: {
    setItem(k: string, v: string, cb?: (err: unknown, ok?: boolean) => void): void;
    getItems(keys: string[], cb: (err: unknown, values?: Record<string, string>) => void): void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: WebApp };
  }
}

export const tg: WebApp | undefined = window.Telegram?.WebApp;
/** Ilova haqiqatan Telegram ichida ochilganmi */
export const inTelegram = !!tg?.initData;
export const supports = (v: string) => !!tg && inTelegram && tg.isVersionAtLeast(v);
export const tgUser: TgUser | undefined = inTelegram ? tg!.initDataUnsafe.user : undefined;
export const startParam: string = (inTelegram && tg!.initDataUnsafe.start_param) || '';
export const initData = (): string => (inTelegram ? tg!.initData : '');

/** Kompyuterdagi Telegram ilovalari: Windows/Linux (tdesktop), macOS, Unigram */
const DESKTOP_PLATFORMS = new Set(['tdesktop', 'macos', 'unigram']);
export const onDesktopTelegram = inTelegram && DESKTOP_PLATFORMS.has(tg!.platform);

export function initTelegram() {
  if (!inTelegram) return;
  try {
    tg!.ready();
    tg!.expand();
    if (supports('7.7')) tg!.disableVerticalSwipes?.();
  } catch {
    /* eski versiyalar */
  }
  // kompyuterda do'kon kichik telefon oynasida emas, butun ekranda ochilsin (kompyuter ko'rinishi chiqadi);
  // mijoz Telegram'ning o'z tugmasi bilan oddiy oynaga qaytarishi mumkin
  if (onDesktopTelegram && supports('8.0') && !tg!.isFullscreen) {
    try {
      tg!.requestFullscreen?.();
    } catch {
      /* eski Telegram Desktop */
    }
  }
  if (supports('6.1')) tg!.BackButton.onClick(onBackPressed);
}

/* ---------------- ranglar va mavzu ---------------- */

export const systemScheme = (): 'light' | 'dark' =>
  inTelegram ? tg!.colorScheme : window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

export function onSystemSchemeChange(cb: () => void) {
  if (inTelegram) tg!.onEvent('themeChanged', cb);
  else window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', cb);
}

/** Telegram oynasining sarlavha, fon va pastki panel ranglarini ilovaga moslaydi. */
export function setChromeColors(bg: string) {
  if (!inTelegram) return;
  try {
    if (supports('6.9')) tg!.setHeaderColor(bg);
    else if (supports('6.1')) tg!.setHeaderColor('bg_color');
    if (supports('6.1')) tg!.setBackgroundColor(bg);
    if (supports('7.10')) tg!.setBottomBarColor?.(bg);
  } catch {
    /* */
  }
}

/* ---------------- tebranish (haptic) ---------------- */

const hf = () => (supports('6.1') ? tg!.HapticFeedback : undefined);
export const haptic = {
  tap: () => hf()?.impactOccurred('light'),
  soft: () => hf()?.impactOccurred('soft'),
  medium: () => hf()?.impactOccurred('medium'),
  select: () => hf()?.selectionChanged(),
  success: () => hf()?.notificationOccurred('success'),
  warning: () => hf()?.notificationOccurred('warning'),
  error: () => hf()?.notificationOccurred('error'),
};

/* ---------------- "Orqaga" tugmasi ---------------- */

type BackEntry = { fn: () => void };
const backStack: BackEntry[] = [];
const backListeners = new Set<() => void>();

function syncBack() {
  if (supports('6.1')) {
    if (backStack.length) tg!.BackButton.show();
    else tg!.BackButton.hide();
  }
  backListeners.forEach((l) => l());
}

function onBackPressed() {
  backStack[backStack.length - 1]?.fn();
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && backStack.length) {
    e.preventDefault();
    onBackPressed();
  }
});

/**
 * Ekran yoki oyna ochiq turganda Telegram'ning "Orqaga" tugmasini ko'rsatadi.
 * Eng oxirgi ochilgan oyna birinchi yopiladi.
 */
export function useBackHandler(fn: (() => void) | null | false | undefined) {
  const ref = useRef(fn);
  ref.current = fn;
  const active = !!fn;
  useEffect(() => {
    if (!active) return;
    const entry: BackEntry = { fn: () => ref.current && ref.current() };
    backStack.push(entry);
    syncBack();
    return () => {
      const i = backStack.indexOf(entry);
      if (i >= 0) backStack.splice(i, 1);
      syncBack();
    };
  }, [active]);
}

export function goBack() {
  onBackPressed();
}

/** Telegram'ning ⋯ menyusidagi "Sozlamalar" tugmasi */
export function useSettingsButton(fn: () => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!supports('7.0') || !tg!.SettingsButton) return;
    const sb = tg!.SettingsButton;
    const h = () => ref.current();
    sb.onClick(h);
    sb.show();
    return () => {
      sb.offClick(h);
      sb.hide();
    };
  }, []);
}

export function useClosingConfirmation(active: boolean) {
  useEffect(() => {
    if (!active || !supports('6.2')) return;
    tg!.enableClosingConfirmation();
    return () => tg!.disableClosingConfirmation();
  }, [active]);
}

/* ---------------- oynalar va havolalar ---------------- */

export const confirmDialog = (message: string, okText?: string, destructive = false) =>
  new Promise<boolean>((resolve) => {
    if (supports('6.2')) {
      if (okText) {
        tg!.showPopup(
          { message, buttons: [{ id: 'ok', type: destructive ? 'destructive' : 'default', text: okText }, { type: 'cancel' }] },
          (id) => resolve(id === 'ok'),
        );
      } else tg!.showConfirm(message, (ok) => resolve(!!ok));
    } else resolve(window.confirm(message));
  });

export const alertDialog = (message: string) =>
  new Promise<void>((resolve) => {
    if (supports('6.2')) tg!.showAlert(message, () => resolve());
    else {
      window.alert(message);
      resolve();
    }
  });

export function openTgLink(url: string) {
  if (supports('6.1')) tg!.openTelegramLink(url);
  else window.open(url, '_blank', 'noopener');
}

export function openExternal(url: string) {
  if (inTelegram) tg!.openLink(url);
  else window.open(url, '_blank', 'noopener');
}

export function shareViaTelegram(url: string, text: string) {
  openTgLink(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`);
}

export function openInvoice(url: string): Promise<InvoiceStatus> {
  return new Promise((resolve) => {
    if (supports('6.1')) tg!.openInvoice(url, (status) => resolve(status));
    else {
      window.open(url, '_blank', 'noopener');
      resolve('external');
    }
  });
}

/** Foydalanuvchidan Telegram'dagi telefon raqamini so'raydi. */
export function requestPhone(): Promise<string | null> {
  return new Promise((resolve) => {
    if (!supports('6.9') || !tg!.requestContact) return resolve(null);
    tg!.requestContact((ok, res) => resolve(ok ? res?.responseUnsafe?.contact?.phone_number || '' : null));
  });
}
export const canRequestPhone = () => supports('6.9') && !!tg!.requestContact;

/** Bot mijozga buyurtma holati haqida xabar yubora olishi uchun ruxsat so'raydi. */
export function requestWriteAccess(): Promise<boolean> {
  return new Promise((resolve) => {
    if (!supports('6.9') || !tg!.requestWriteAccess || tgUser?.allows_write_to_pm) return resolve(true);
    let done = false;
    const finish = (v: boolean) => {
      if (!done) {
        done = true;
        resolve(v);
      }
    };
    setTimeout(() => finish(false), 60000);
    try {
      tg!.requestWriteAccess((ok) => finish(!!ok));
    } catch {
      finish(false);
    }
  });
}

export const canAddToHome = () => supports('8.0') && !!tg!.addToHomeScreen;
export function addToHomeScreen() {
  if (canAddToHome()) tg!.addToHomeScreen!();
}
export function homeScreenStatus(): Promise<string> {
  return new Promise((resolve) => {
    if (!supports('8.0') || !tg!.checkHomeScreenStatus) return resolve('unsupported');
    tg!.checkHomeScreenStatus((s) => resolve(s));
  });
}

/* ---------------- bulutli xotira (savat va sevimlilar boshqa qurilmada ham saqlanadi) ---------------- */

export const cloud = {
  ok: () => supports('6.9') && !!tg!.CloudStorage,
  get(keys: string[]): Promise<Record<string, string>> {
    return new Promise((resolve) => {
      if (!cloud.ok()) return resolve({});
      const t = setTimeout(() => resolve({}), 2500);
      try {
        tg!.CloudStorage!.getItems(keys, (err, values) => {
          clearTimeout(t);
          resolve(err || !values ? {} : values);
        });
      } catch {
        clearTimeout(t);
        resolve({});
      }
    });
  },
  set(key: string, value: string) {
    if (!cloud.ok() || value.length > 4096) return;
    try {
      tg!.CloudStorage!.setItem(key, value);
    } catch {
      /* */
    }
  },
};

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      /* */
    }
    ta.remove();
    return ok;
  }
}
