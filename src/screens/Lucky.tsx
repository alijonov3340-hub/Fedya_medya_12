/**
 * "Tasodifiy topilma" — bosh sahifadagi o'yin-blok: mahsulot rasmlari ruletka kabi aylanib, bittasida to'xtaydi
 * ("Nima olsam ekan?"). Faqat ilova ichida ishlaydi (serverga so'rov yo'q, chegirma va'da qilinmaydi).
 * Telegram'da aylanish paytida har plitkada yengil tebranish (haptic), to'xtaganda — "muvaffaqiyat".
 * Harakatni kamaytirish (prefers-reduced-motion) yoqilgan bo'lsa — darhol to'xtaydi.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { pick } from '../../shared/shop';
import type { Product } from '../../shared/types';
import { Icon } from '../components/Icons';
import { defaultColor, ProductMedia } from '../components/Media';
import { Button, Price } from '../components/ui';
import { useT } from '../i18n';
import { navigate } from '../lib/router';
import { haptic } from '../lib/telegram';
import { useStore } from '../store';

/** Plitka eni va oralig'i (px) — styles.css dagi .lucky-tile bilan bir xil */
const TILE = 84;
const GAP = 10;
const STEP = TILE + GAP;
/** lentadagi plitkalar soni, aylanish boshida va oxirida markazda turadigan plitka */
const LEN = 36;
const START = 3;
const TARGET = LEN - 4;
/** Lentada ishlatiladigan turli mahsulotlar (rasmlar oldindan yuklanadi) */
const REEL_MAX = 24;
const SPIN_MS = 3600;
const SETTLE_MS = 320;

type Phase = 'idle' | 'spin' | 'done';

const rand = (n: number) => Math.floor(Math.random() * n);
const centerX = (i: number) => -(i * STEP + TILE / 2);
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Aylanish lentasi: START da hozir ko'rinib turgan mahsulot, TARGET da yangi topilma, qolgani — tasodifiy (yonma-yon takrorsiz) */
function buildStrip(reel: Product[], first: Product, target: Product): Product[] {
  const out: Product[] = [];
  for (let i = 0; i < LEN; i++) {
    if (i === START) out.push(first);
    else if (i === TARGET) out.push(target);
    else {
      const avoid = new Set([out[i - 1]?.id, i + 1 === START ? first.id : i + 1 === TARGET ? target.id : '']);
      let p = reel[rand(reel.length)];
      for (let k = 0; k < 6 && avoid.has(p.id) && reel.length > 2; k++) p = reel[rand(reel.length)];
      out.push(p);
    }
  }
  return out;
}

function thumbOf(p: Product): string | undefined {
  const img = p.images.find((i) => i.color === defaultColor(p)) || p.images[0];
  return img ? img.thumb || img.url : undefined;
}

export function LuckyPick() {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const products = useStore((s) => s.catalog?.products);
  const pool = useMemo(() => (products || []).filter((p) => p.inStock), [products]);
  const reel = useMemo(() => shuffle(pool).slice(0, REEL_MAX), [pool]);

  const [phase, setPhase] = useState<Phase>('idle');
  const [tiles, setTiles] = useState<Product[]>([]);
  const [x, setX] = useState(centerX(START));
  const [transition, setTransition] = useState('none');
  const [near, setNear] = useState(false);
  const box = useRef<HTMLElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  const raf = useRef(0);

  // boshlang'ich lenta (aylanmasdan oldin ham rasmlar ko'rinib tursin)
  useEffect(() => {
    if (reel.length < 2) return;
    setTiles((cur) => (cur.length ? cur : buildStrip(reel, reel[0], reel[1])));
  }, [reel]);

  // blok ko'rinishga yaqinlashganda rasmlarni yuklaymiz (aylanayotganda bo'sh plitka chiqmasin)
  useEffect(() => {
    const el = box.current;
    if (!el || near) return;
    if (typeof IntersectionObserver !== 'function') return setNear(true);
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNear(true), { rootMargin: '500px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near, tiles.length]);

  useEffect(() => {
    if (!near) return;
    for (const p of reel) {
      const src = thumbOf(p);
      if (src) new Image().src = src;
    }
  }, [near, reel]);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      cancelAnimationFrame(raf.current);
    },
    [],
  );

  if (reel.length < 2 || !tiles.length) return null;

  const found = phase === 'done' ? (products || []).find((p) => p.id === tiles[TARGET].id) || tiles[TARGET] : null;

  const open = () => {
    if (!found) return;
    haptic.tap();
    navigate.push({ name: 'product', id: found.id });
  };

  /** Har plitka markazdan o'tganda — yengil tebranish (tez-tez bo'lsa, 45 ms da bittadan ko'p emas) */
  const ticks = () => {
    let last = -1;
    let at = 0;
    const loop = () => {
      const el = strip.current;
      if (el) {
        const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
        const idx = Math.floor((-m.m41 + GAP / 2) / STEP);
        const now = performance.now();
        if (idx !== last && now - at > 45) {
          if (last !== -1) haptic.select();
          last = idx;
          at = now;
        }
      }
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
  };

  const spin = () => {
    if (phase === 'spin') return;
    haptic.medium();
    timers.current.forEach(clearTimeout);
    timers.current = [];
    const prev = phase === 'done' ? tiles[TARGET] : tiles[START];
    let target = pool[rand(pool.length)];
    for (let k = 0; k < 8 && target.id === prev.id; k++) target = pool[rand(pool.length)];
    const src = thumbOf(target);
    if (src) new Image().src = src;
    setNear(true);
    setTransition('none');
    setTiles(buildStrip(reel, prev, target));
    setX(centerX(START));
    setPhase('spin');
    const quick = reducedMotion();
    const spinMs = quick ? 1 : SPIN_MS;
    const settleMs = quick ? 1 : SETTLE_MS;
    // ikki kadr kutamiz — lenta boshlang'ich joyida chizilsin, keyin aylanish boshlansin
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        // to'xtash nuqtasi markazdan biroz chetda, keyin joyiga "tushadi" — haqiqiy g'ildirakdek
        const jitter = quick ? 0 : (Math.random() - 0.5) * TILE * 0.6;
        setTransition(`transform ${spinMs}ms cubic-bezier(0.12, 0.72, 0.1, 1)`);
        setX(centerX(TARGET) + jitter);
        if (!quick) ticks();
        timers.current.push(
          window.setTimeout(() => {
            cancelAnimationFrame(raf.current);
            setTransition(`transform ${settleMs}ms cubic-bezier(0.3, 1.4, 0.5, 1)`);
            setX(centerX(TARGET));
          }, spinMs),
          window.setTimeout(() => {
            setPhase('done');
            haptic.success();
          }, spinMs + settleMs),
        );
      }),
    );
  };

  return (
    <section ref={box} className={`lucky is-${phase}`}>
      <div className="lucky-head">
        <span className="lucky-eyebrow">
          <Icon name="sparkles" size={14} stroke={2} />
          {t.lucky_eyebrow}
        </span>
        <h2 className="lucky-title">{t.lucky_title}</h2>
        <p className="lucky-text">{t.lucky_text}</p>
      </div>

      <div className="lucky-reel" aria-hidden="true">
        <div className="lucky-strip" ref={strip} style={{ transform: `translate3d(${x}px, 0, 0)`, transition }}>
          {tiles.map((p, i) => (
            <span key={i} className={`lucky-tile ${phase === 'done' && i === TARGET ? 'is-win' : ''}`} onClick={phase === 'done' && i === TARGET ? open : undefined}>
              {near && <ProductMedia product={p} color={defaultColor(p)} eager />}
            </span>
          ))}
        </div>
        <span className="lucky-frame" />
        {phase === 'idle' && <span className="lucky-q">?</span>}
      </div>

      <div className="lucky-result" aria-live="polite">
        {found && (
          <>
            <span className="lucky-found">{t.lucky_found}</span>
            <button type="button" className="lucky-name" onClick={open}>
              {pick(found.name, lang)}
            </button>
            <Price price={found.price} old={found.oldPrice} lang={lang} />
          </>
        )}
      </div>

      <div className="lucky-actions">
        {found ? (
          <>
            <Button variant="gold" size="md" icon="eye" onClick={open}>
              {t.lucky_open}
            </Button>
            <Button variant="outline" size="md" icon="refresh" onClick={spin}>
              {t.lucky_again}
            </Button>
          </>
        ) : (
          <Button variant="gold" size="md" block icon="sparkles" disabled={phase === 'spin'} onClick={spin}>
            {phase === 'spin' ? t.lucky_spinning : t.lucky_spin}
          </Button>
        )}
      </div>
    </section>
  );
}
