/**
 * Baho va sharhlar: yulduzlar, mahsulot sahifasidagi sharhlar bo'limi, buyurtmadagi baho qo'yish oynasi.
 */
import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import { pick, REVIEW_MAX, variantText } from '../../shared/shop';
import type { MyReview, OrderItem, Product, Review, ReviewPage } from '../../shared/types';
import { errorText, useT } from '../i18n';
import { ApiError, api } from '../lib/api';
import { formatDate } from '../lib/format';
import { haptic } from '../lib/telegram';
import { toast, useStore } from '../store';
import { LineThumb } from './Media';
import { Button, Sheet, Skeleton } from './ui';

const STAR = 'M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z';

const StarSvg = ({ size }: { size: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path d={STAR} />
  </svg>
);

/** "4.8" (ruscha/o'zbekcha — vergul bilan: "4,8") */
export const fmtRating = (n: number, lang: string) => (lang === 'en' ? n.toFixed(1) : n.toFixed(1).replace('.', ','));

/** Yulduzlar (kasr qiymat ham: 4.5 — to'rt yarim yulduz) */
export function Stars({ value, size = 14, className = '' }: { value: number; size?: number; className?: string }) {
  const pct = Math.max(0, Math.min(5, value)) * 20;
  const row = [0, 1, 2, 3, 4].map((i) => <StarSvg key={i} size={size} />);
  return (
    <span className={`stars ${className}`} role="img" aria-label={`${value} / 5`} style={{ '--star-size': `${size}px` } as CSSProperties}>
      <span className="stars-bg">{row}</span>
      <span className="stars-fg" style={{ width: `${pct}%` }}>
        {row}
      </span>
    </span>
  );
}

/** Baho tanlash: 5 ta yulduz tugmasi */
export function StarInput({ value, onChange, size = 38, label }: { value: number; onChange: (n: number) => void; size?: number; label?: string }) {
  return (
    <div className="star-input" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n}`}
          className={`star-btn ${n <= value ? 'is-on' : ''}`}
          onClick={() => {
            haptic.select();
            onChange(n);
          }}
        >
          <StarSvg size={size} />
        </button>
      ))}
    </div>
  );
}

/* ---------------- mahsulot sahifasi ---------------- */

function ReviewItem({ r }: { r: Review }) {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const variant = variantText(r.colorName, r.size, lang);
  return (
    <article className="review">
      <div className="review-head">
        <span className="review-avatar" aria-hidden="true">
          {(r.name || t.buyer).slice(0, 1).toUpperCase()}
        </span>
        <span className="review-who">
          <b>{r.name || t.buyer}</b>
          <small>
            {formatDate(r.createdAt, lang, false)} · {t.verified}
          </small>
        </span>
        <Stars value={r.rating} size={13} />
      </div>
      {variant && <p className="review-variant">{variant}</p>}
      {r.text && <p className="review-text">{r.text}</p>}
      {r.reply && (
        <div className="review-reply">
          <b>{t.shop_reply}</b>
          <p>{r.reply.text}</p>
        </div>
      )}
    </article>
  );
}

function Distribution({ page }: { page: ReviewPage }) {
  const lang = useStore((s) => s.lang);
  const t = useT();
  return (
    <div className="rv-summary">
      <div className="rv-score">
        <b>{fmtRating(page.avg, lang)}</b>
        <Stars value={page.avg} size={15} />
        <small>{t.reviews_n(page.count)}</small>
      </div>
      <div className="rv-bars">
        {[5, 4, 3, 2, 1].map((n) => {
          const c = page.dist[n - 1];
          return (
            <div key={n} className="rv-bar">
              <span>{n}</span>
              <i>
                <i style={{ width: page.count ? `${(c / page.count) * 100}%` : 0 }} />
              </i>
              <small>{c}</small>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const pageCache = new Map<string, ReviewPage>();

/** Mahsulot sahifasidagi "Sharhlar" bo'limi: umumiy baho, taqsimot, oxirgi 3 ta sharh va hammasi — oynada */
export function ProductReviews({ p }: { p: Product }) {
  const t = useT();
  const [page, setPage] = useState<ReviewPage | null>(() => pageCache.get(p.id) || null);
  const [all, setAll] = useState(false);
  const [more, setMore] = useState<Review[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const count = p.rating?.count || 0;

  useEffect(() => {
    if (!count) {
      setPage(null);
      return;
    }
    let alive = true;
    api<ReviewPage>(`/api/app?r=reviews&id=${encodeURIComponent(p.id)}`)
      .then((r) => {
        pageCache.set(p.id, r);
        if (alive) setPage(r);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [p.id, count]);

  const openAll = () => {
    haptic.tap();
    setMore(page?.items || []);
    setHasMore(!!page?.more);
    setAll(true);
  };
  const loadMore = async () => {
    setBusy(true);
    try {
      const r = await api<ReviewPage>(`/api/app?r=reviews&id=${encodeURIComponent(p.id)}&offset=${more.length}`);
      setMore((m) => [...m, ...r.items.filter((x) => !m.some((y) => y.id === x.id))]);
      setHasMore(r.more);
    } catch (e) {
      toast(errorText(t, e instanceof ApiError ? e.code : 'network'), { kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rv" id="reviews">
      <h4 className="rv-title">
        {t.reviews_title}
        {count > 0 && <span>{count}</span>}
      </h4>
      {!count ? (
        <div className="rv-empty">
          <Stars value={0} size={18} />
          <b>{t.no_reviews}</b>
          <small>{t.no_reviews_hint}</small>
        </div>
      ) : !page ? (
        <Skeleton className="skel-reviews" />
      ) : (
        <>
          <Distribution page={page} />
          <div className="rv-list">
            {page.items.slice(0, 3).map((r) => (
              <ReviewItem key={r.id} r={r} />
            ))}
          </div>
          {page.count > 3 && (
            <Button block variant="secondary" onClick={openAll}>
              {t.all_reviews(page.count)}
            </Button>
          )}
        </>
      )}
      <Sheet open={all} onClose={() => setAll(false)} title={t.reviews_title}>
        {page && <Distribution page={page} />}
        <div className="rv-list">
          {more.map((r) => (
            <ReviewItem key={r.id} r={r} />
          ))}
        </div>
        {hasMore && (
          <Button block variant="secondary" loading={busy} onClick={loadMore}>
            {t.load_more}
          </Button>
        )}
      </Sheet>
    </section>
  );
}

/* ---------------- baho qo'yish (buyurtmada) ---------------- */

/** Baho qo'yish oynasi: yulduzlar, matn, ismni yashirish */
export function ReviewSheet({ open, onClose, orderId, item, mine, initial, onSaved }: {
  open: boolean;
  onClose: () => void;
  orderId: string;
  item: OrderItem | null;
  mine?: MyReview;
  /** yulduzni bosib ochilganda — tanlangan baho */
  initial?: number;
  onSaved: (productId: string, r: MyReview) => void;
}) {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [anon, setAnon] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    setRating(initial || mine?.rating || 0);
    setText(mine?.text || '');
    setAnon(!!mine?.anon);
    setErr('');
  }, [open, item?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = useCallback(async () => {
    if (!item) return;
    if (!rating) {
      setErr(t.review_pick);
      haptic.error();
      return;
    }
    setBusy(true);
    try {
      const r = await api<{ review: MyReview }>('/api/app?r=review', { body: { order: orderId, product: item.id, rating, text, anon } });
      haptic.success();
      toast(t.review_thanks);
      pageCache.delete(item.id);
      onSaved(item.id, r.review);
    } catch (e) {
      haptic.error();
      setErr(errorText(t, e instanceof ApiError ? e.code : 'network'));
    } finally {
      setBusy(false);
    }
  }, [item, rating, text, anon, orderId, onSaved, t]);

  const variant = item ? variantText(item.colorName, item.size, lang) : '';
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t.rate_title}
      footer={
        <Button block loading={busy} onClick={send}>
          {t.review_send}
        </Button>
      }
    >
      {item && (
        <div className="rate-item">
          <LineThumb image={item.image} art={item.art} hex={item.colorHex} />
          <span>
            <b>{pick(item.name, lang)}</b>
            {variant && <small>{variant}</small>}
          </span>
        </div>
      )}
      <div className="rate-stars">
        <StarInput
          value={rating}
          label={t.rate_title}
          onChange={(n) => {
            setRating(n);
            setErr('');
            if (!text) setTimeout(() => area.current?.focus({ preventScroll: true }), 50);
          }}
        />
        <span className={`rate-label ${rating ? '' : 'is-muted'}`}>{rating ? t.rate_labels[rating - 1] : t.review_pick}</span>
      </div>
      <div className="field">
        <textarea
          ref={area}
          className="input"
          rows={4}
          maxLength={REVIEW_MAX}
          placeholder={t.review_text_ph}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {text.length > REVIEW_MAX * 0.8 && (
          <small className="hint">
            {text.length} / {REVIEW_MAX}
          </small>
        )}
      </div>
      <label className="switch-row">
        <span>{t.review_anon}</span>
        <input type="checkbox" className="switch" checked={anon} onChange={(e) => setAnon(e.target.checked)} />
      </label>
      {err && <small className="field-err">{err}</small>}
    </Sheet>
  );
}
