import { useEffect, useRef } from 'react';

type Haptic = {
  impactOccurred(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void;
  notificationOccurred(type: 'error' | 'success' | 'warning'): void;
  selectionChanged(): void;
};

type BottomButton = {
  setParams(p: { text?: string; color?: string; text_color?: string; is_active?: boolean; is_visible?: boolean; has_shine_effect?: boolean }): void;
  onClick(cb: () => void): void;
  offClick(cb: () => void): void;
  show(): void;
  hide(): void;
  showProgress(leaveActive?: boolean): void;
  hideProgress(): void;
};

export interface WebApp {
  initData: string;
  initDataUnsafe: { user?: { id: number; first_name?: string; last_name?: string; username?: string; language_code?: string } };
  version: string;
  platform: string;
  colorScheme: 'light' | 'dark';
  themeParams: Record<string, string | undefined>;
  ready(): void;
  expand(): void;
  isVersionAtLeast(v: string): boolean;
  setHeaderColor?(c: string): void;
  setBackgroundColor?(c: string): void;
  setBottomBarColor?(c: string): void;
  disableVerticalSwipes?(): void;
  enableClosingConfirmation?(): void;
  disableClosingConfirmation?(): void;
  onEvent(e: string, cb: (...a: unknown[]) => void): void;
  offEvent(e: string, cb: (...a: unknown[]) => void): void;
  openTelegramLink(url: string): void;
  openLink(url: string): void;
  requestContact?(cb: (ok: boolean, res?: { responseUnsafe?: { contact?: { phone_number?: string } } }) => void): void;
  showAlert?(msg: string, cb?: () => void): void;
  close(): void;
  HapticFeedback?: Haptic;
  MainButton: BottomButton;
  BackButton: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: WebApp };
  }
}

export const tg: WebApp | undefined = window.Telegram?.WebApp;
/** Ilova haqiqatan Telegram ichida ochilganmi */
export const inTelegram = !!tg?.initData;
const supports = (v: string) => !!tg && inTelegram && tg.isVersionAtLeast(v);

export function initTelegram() {
  applyTheme();
  if (!tg) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
    return;
  }
  tg.ready();
  tg.expand();
  if (supports('7.7')) tg.disableVerticalSwipes?.();
  applyTheme();
  tg.onEvent('themeChanged', applyTheme);
}

function applyTheme() {
  const root = document.documentElement;
  const scheme = inTelegram ? tg!.colorScheme : window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  root.dataset.scheme = scheme;
  const p = inTelegram ? tg!.themeParams : {};
  const map: Record<string, string> = {
    bg_color: '--tg-bg',
    secondary_bg_color: '--tg-bg2',
    text_color: '--tg-text',
    hint_color: '--tg-hint',
    link_color: '--tg-link',
    button_color: '--tg-accent',
    button_text_color: '--tg-accent-text',
    section_bg_color: '--tg-section',
    destructive_text_color: '--tg-danger',
  };
  for (const [k, v] of Object.entries(map)) {
    if (p[k]) root.style.setProperty(v, p[k]!);
    else root.style.removeProperty(v);
  }
  if (supports('6.1')) {
    const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
    try {
      tg!.setHeaderColor?.(bg);
      tg!.setBackgroundColor?.(bg);
      if (supports('7.10')) tg!.setBottomBarColor?.(bg);
    } catch {
      /* eski versiyalar */
    }
  }
}

export const haptic = {
  tap: () => supports('6.1') && tg!.HapticFeedback?.impactOccurred('light'),
  medium: () => supports('6.1') && tg!.HapticFeedback?.impactOccurred('medium'),
  select: () => supports('6.1') && tg!.HapticFeedback?.selectionChanged(),
  success: () => supports('6.1') && tg!.HapticFeedback?.notificationOccurred('success'),
  error: () => supports('6.1') && tg!.HapticFeedback?.notificationOccurred('error'),
};

/** Telegram'ning tizim "Orqaga" tugmasi */
export function useBackButton(onBack: (() => void) | null) {
  const ref = useRef(onBack);
  ref.current = onBack;
  useEffect(() => {
    if (!supports('6.1')) return;
    const handler = () => ref.current?.();
    if (onBack) {
      tg!.BackButton.show();
      tg!.BackButton.onClick(handler);
    } else tg!.BackButton.hide();
    return () => tg!.BackButton.offClick(handler);
  }, [!!onBack]);
}

/**
 * Telegram'ning pastki asosiy tugmasi (MainButton).
 * Telegram'dan tashqarida (brauzerda) ilova o'z tugmasini chizadi — `nativeMainButton` false bo'ladi.
 */
export const nativeMainButton = inTelegram;

export function useMainButton(opts: { text: string; onClick: () => void; visible: boolean; active?: boolean; progress?: boolean }) {
  const ref = useRef(opts.onClick);
  ref.current = opts.onClick;
  useEffect(() => {
    if (!nativeMainButton) return;
    const mb = tg!.MainButton;
    const handler = () => ref.current();
    mb.onClick(handler);
    return () => mb.offClick(handler);
  }, []);
  useEffect(() => {
    if (!nativeMainButton) return;
    const mb = tg!.MainButton;
    if (!opts.visible) {
      mb.hide();
      return;
    }
    mb.setParams({ text: opts.text, is_active: opts.active !== false, is_visible: true });
    if (opts.progress) mb.showProgress(false);
    else mb.hideProgress();
  }, [opts.text, opts.visible, opts.active, opts.progress]);
  useEffect(() => () => { if (nativeMainButton) tg!.MainButton.hide(); }, []);
}
