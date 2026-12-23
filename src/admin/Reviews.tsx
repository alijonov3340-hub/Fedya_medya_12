/**
 * Admin: mijozlar sharhlari — ko'rish, javob yozish (mijozga botdan boradi), yashirish va o'chirish.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { pick, variantText } from '../../shared/shop';
import type { AdminReview } from '../../shared/types';
import { Icon } from '../components/Icons';
import { ProductMedia } from '../components/Media';
import { fmtRating, Stars } from '../components/Reviews';
import { Button, IconButton, Sheet, Spinner } from '../components/ui';
import { formatDate } from '../lib/format';
import { confirmDialog, haptic } from '../lib/telegram';
import { toast } from '../store';
import { adminError, adminGet, adminPost, loadStats, useAdmin } from './data';
import { EmptyBox, Page } from './kit';
import { useAdminNav } from './nav';

type Filter = 'all' | 'unanswered' | 'low' | 'hidden';
type Counts = { total: number; unanswered: number; avg: number; week: number };

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Hammasi' },
  { id: 'unanswered', label: 'Javobsiz' },
  { id: 'low', label: 'Past baho (1–3 ★)' },
  { id: 'hidden', label: 'Yashirilgan' },
];

export function ReviewsPage({ product }: { product?: string }) {
  const nav = useAdminNav();
  const products = useAdmin((s) => s.data?.products || []);
  const [filter, setFilter] = useState<Filter>('all');
  const [list, setList] = useState<AdminReview[] | null>(null);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [replying, setReplying] = useState<AdminReview | null>(null);
  const req = useRef(0);
  const one = product ? products.find((p) => p.id === product) : null;

  const load = useCallback(
    async (append: boolean, current?: AdminReview[] | null) => {
      const id = ++req.current;
      setBusy(true);
      setErr('');
      try {
        const before = append && current?.length ? current[current.length - 1].createdAt : undefined;
        const r = await adminGet<{ reviews: AdminReview[]; counts: Counts }>('reviews', { f: filter, product, before });
        if (id !== req.current) return;
        setList(append && current ? [...current, ...r.reviews] : r.reviews);
        setCounts(r.counts);
        setMore(r.reviews.length >= 30);
      } catch (e) {
        if (id === req.current) setErr(adminError(e));
      } finally {
        if (id === req.current) setBusy(false);
      }
    },
    [filter, product],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  const patch = (r: AdminReview) => setList((l) => l && l.map((x) => (x.id === r.id ? r : x)));
  const afterChange = () => {
    void loadStats();
    void adminGet<{ counts: Counts; reviews: AdminReview[] }>('reviews', { f: 'all', product })
      .then((r) => setCounts(r.counts))
      .catch(() => {});
  };

  const hide = async (r: AdminReview) => {
    try {
      const x = await adminPost<{ review: AdminReview }>('review.hide', { id: r.id, hidden: !r.hidden });
      haptic.success();
      toast(x.review.hidden ? 'Sharh yashirildi — mijozlarga ko\'rinmaydi' : "Sharh yana ko'rinadi");
      if (filter === 'hidden' && !x.review.hidden) setList((l) => l && l.filter((y) => y.id !== r.id));
      else patch(x.review);
      afterChange();
    } catch (e) {
      toast(adminError(e), { kind: 'error' });
    }
  };

  const remove = async (r: AdminReview) => {
    if (!(await confirmDialog("Sharhni butunlay o'chirasizmi? Uni qaytarib bo'lmaydi. (Yashirish ham mumkin.)", "O'chirish", true))) return;
    try {
      await adminPost('review.delete', { id: r.id });
      haptic.success();
      toast("Sharh o'chirildi");
      setList((l) => l && l.filter((y) => y.id !== r.id));
      afterChange();
    } catch (e) {
      toast(adminError(e), { kind: 'error' });
    }
  };

  return (
    <Page
      title={one ? `Sharhlar · ${pick(one.name, 'uz')}` : 'Sharhlar'}
      right={busy && list ? <span className="adm-topspin"><Spinner size={20} /></span> : <IconButton icon="refresh" label="Yangilash" onClick={() => void load(false)} />}
    >
      {counts && !product && (
        <div className="adm-rv-stats">
          <div>
            <b>{counts.total ? fmtRating(counts.avg, 'uz') : '—'}</b>
            <Stars value={counts.avg} size={13} />
            <small>o'rtacha baho</small>
          </div>
          <div>
            <b>{counts.total}</b>
            <small>jami sharh</small>
          </div>
          <div>
            <b>{counts.unanswered}</b>
            <small>javobsiz</small>
          </div>
          <div>
            <b>{counts.week}</b>
            <small>7 kunda</small>
          </div>
        </div>
      )}
      <div className="chips">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`chip ${filter === f.id ? 'is-active' : ''}`}
            onClick={() => {
              haptic.select();
              setFilter(f.id);
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      {err && !list ? (
        <EmptyBox icon="alert" title="Yuklab bo'lmadi" text={err} action={<Button size="md" icon="refresh" onClick={() => void load(false)}>Qayta urinish</Button>} />
      ) : !list ? (
        <div className="adm-loading"><Spinner size={26} /></div>
      ) : !list.length ? (
        <EmptyBox
          icon="star"
          title={filter === 'all' ? "Hali sharh yo'q" : "Bu bo'limda sharh yo'q"}
          text={
            filter === 'all'
              ? "Buyurtma yetkazilgach, bot mijozdan mahsulotlarga baho qo'yishni so'raydi. Sharhlar shu yerda chiqadi."
              : undefined
          }
        />
      ) : (
        <div className={`adm-reviews ${busy ? 'is-busy' : ''}`}>
          {list.map((r) => {
            const p = products.find((x) => x.id === r.productId);
            const variant = variantText(r.colorName, r.size, 'uz');
            return (
              <article key={r.id} className={`adm-review ${r.hidden ? 'is-hidden' : ''}`}>
                <div className="adm-review-head">
                  <span className="adm-review-thumb">{p ? <ProductMedia product={p} /> : <Icon name="box" size={20} />}</span>
                  <span className="adm-review-prod">
                    <b>{p ? pick(p.name, 'uz') : r.productId}</b>
                    <span>
                      <Stars value={r.rating} size={13} />
                      <small>{formatDate(r.createdAt, 'uz')}</small>
                    </span>
                  </span>
                  {r.hidden && <span className="adm-tag is-off">Yashirilgan</span>}
                </div>
                {r.text ? <p className="adm-review-text">{r.text}</p> : <p className="adm-review-text is-empty">Matnsiz baho</p>}
                <div className="adm-review-meta">
                  <span>
                    <Icon name="user" size={14} />
                    {r.customer.name}
                    {r.anon ? ' (ismini yashirgan)' : ''}
                  </span>
                  {variant && <span>{variant}</span>}
                  <button type="button" className="link-btn" onClick={() => nav.push({ name: 'order', id: r.orderId })}>
                    #{r.orderId}
                  </button>
                </div>
                {r.reply && (
                  <div className="review-reply">
                    <b>Sizning javobingiz · {formatDate(r.reply.at, 'uz', false)}</b>
                    <p>{r.reply.text}</p>
                  </div>
                )}
                <div className="adm-review-actions">
                  <Button size="sm" variant={r.reply ? 'secondary' : 'primary'} icon="send" onClick={() => setReplying(r)}>
                    {r.reply ? "Javobni o'zgartirish" : 'Javob yozish'}
                  </Button>
                  <Button size="sm" variant="secondary" icon={r.hidden ? 'eye' : 'eyeOff'} onClick={() => void hide(r)}>
                    {r.hidden ? "Ko'rsatish" : 'Yashirish'}
                  </Button>
                  <IconButton icon="trash" label="O'chirish" onClick={() => void remove(r)} />
                </div>
              </article>
            );
          })}
          {more && (
            <div className="pad">
              <Button block variant="secondary" loading={busy} onClick={() => void load(true, list)}>
                Yana yuklash
              </Button>
            </div>
          )}
        </div>
      )}

      <ReplySheet
        review={replying}
        onClose={() => setReplying(null)}
        onSaved={(r) => {
          patch(r);
          setReplying(null);
          afterChange();
        }}
      />
    </Page>
  );
}

function ReplySheet({ review, onClose, onSaved }: { review: AdminReview | null; onClose: () => void; onSaved: (r: AdminReview) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (review) setText(review.reply?.text || '');
  }, [review]);

  const save = async (value: string) => {
    if (!review) return;
    setBusy(true);
    try {
      const r = await adminPost<{ review: AdminReview }>('review.reply', { id: review.id, text: value });
      haptic.success();
      toast(value ? (review.userId ? 'Javob saqlandi va mijozga botdan yuborildi' : 'Javob saqlandi') : 'Javob olib tashlandi');
      onSaved(r.review);
    } catch (e) {
      toast(adminError(e), { kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={!!review}
      onClose={onClose}
      title="Sharhga javob"
      footer={
        <div className="stack">
          <Button block loading={busy} disabled={!text.trim()} onClick={() => void save(text.trim())}>
            Saqlash
          </Button>
          {review?.reply && (
            <Button block variant="secondary" disabled={busy} onClick={() => void save('')}>
              Javobni olib tashlash
            </Button>
          )}
        </div>
      }
    >
      {review && (
        <div className="adm-reply-quote">
          <Stars value={review.rating} size={14} />
          {review.text ? <p>{review.text}</p> : <p className="adm-muted">Matnsiz baho</p>}
        </div>
      )}
      <textarea
        className="input"
        rows={5}
        maxLength={1000}
        placeholder="Masalan: Rahmat, fikringiz biz uchun muhim! Muammoni hal qilish uchun siz bilan bog'lanamiz."
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <p className="hint">Javob mahsulot sahifasida sharh ostida «Do'kon javobi» bo'lib chiqadi. Mijoz Telegram'dan buyurtma bergan bo'lsa, unga botdan ham yuboriladi.</p>
    </Sheet>
  );
}
