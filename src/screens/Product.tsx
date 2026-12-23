import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatSum, pick, SIZE_CHARTS } from '../../shared/shop';
import type { Product, ProductImage } from '../../shared/types';
import { Icon } from '../components/Icons';
import { ArtBox, defaultColor, Img, imagesFor } from '../components/Media';
import { Badges, FavButton, ProductRail } from '../components/ProductCard';
import { fmtRating, ProductReviews, Stars } from '../components/Reviews';
import { Screen } from '../components/Screen';
import { Button, Empty, IconButton, OptionList, Price, SectionHead, Sheet, Skeleton, Stepper, TopBar } from '../components/ui';
import { useT } from '../i18n';
import { productLink, sortSizes, useTree } from '../lib/catalog';
import { navigate } from '../lib/router';
import { copyText, haptic, inTelegram, shareViaTelegram, useBackHandler } from '../lib/telegram';
import { addToCart, lineKey, pushRecent, setLineQty, toast, useStore } from '../store';
import { SaleTimer } from './Sale';

/** O'lchami yo'q tovar — '' (tanlash shart emas), bitta o'lchamli — o'sha, aks holda mijoz tanlaydi (null) */
const firstSize = (p: Product): string | null => (!p.sizes.length ? '' : p.sizes.length === 1 ? p.sizes[0] : null);

function Gallery({ p, color, onOpen }: { p: Product; color?: string; onOpen: (images: ProductImage[], i: number) => void }) {
  const imgs = imagesFor(p, color);
  const ref = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  useEffect(() => {
    ref.current?.scrollTo({ left: 0 });
    setI(0);
  }, [color]);
  const hex = (p.colors.find((c) => c.id === color) || p.colors[0])?.hex || '#1f2023';
  return (
    <div className="gallery">
      <div className="gallery-track" ref={ref} onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {imgs.length ? (
          imgs.map((img, k) => (
            <button key={img.url + k} type="button" className="gallery-slide" onClick={() => onOpen(imgs, k)}>
              <Img src={img.url} tone={img.tone} eager={k === 0} alt={p.name.uz} />
            </button>
          ))
        ) : (
          <div className="gallery-slide is-art">
            <ArtBox art={p.art} color={hex} />
          </div>
        )}
      </div>
      {imgs.length > 1 && (
        <div className="gallery-dots" aria-hidden="true">
          {imgs.map((_, k) => (
            <i key={k} className={k === i ? 'is-active' : ''} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Rasmlarni to'liq ekranda ko'rish: surib almashtirish, bosib kattalashtirish. */
function Viewer({ images, start, onClose }: { images: ProductImage[]; start: number; onClose: () => void }) {
  useBackHandler(onClose);
  const ref = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(start);
  const [zoom, setZoom] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) el.scrollLeft = start * el.clientWidth;
  }, [start]);
  return createPortal(
    <div className="viewer" role="dialog" aria-modal="true">
      <div className="viewer-track" ref={ref} style={{ overflowX: zoom ? 'hidden' : undefined }} onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {images.map((img, k) => (
          <div
            key={img.url + k}
            className={`viewer-slide ${zoom && k === i ? 'is-zoomed' : ''}`}
            onClick={(e) => {
              const slide = e.currentTarget;
              if (zoom) {
                setZoom(false);
                return;
              }
              const r = slide.getBoundingClientRect();
              const fx = (e.clientX - r.left) / r.width;
              const fy = (e.clientY - r.top) / r.height;
              setZoom(true);
              requestAnimationFrame(() => {
                slide.scrollLeft = fx * slide.scrollWidth - r.width / 2;
                slide.scrollTop = fy * slide.scrollHeight - r.height / 2;
              });
            }}
          >
            <img src={img.url} alt="" draggable={false} />
          </div>
        ))}
      </div>
      <div className="viewer-top">
        <span>{i + 1} / {images.length}</span>
        <IconButton icon="x" label="Close" onClick={onClose} className="viewer-close" />
      </div>
    </div>,
    document.body,
  );
}

export function ProductScreen({ id, color: initialColor }: { id: string; color?: string }) {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const catalog = useStore((s) => s.catalog);
  const cart = useStore((s) => s.cart);
  const p = catalog?.products.find((x) => x.id === id);

  const [color, setColor] = useState<string | undefined>(initialColor || (p && defaultColor(p)));
  const [size, setSize] = useState<string | null>(p ? firstSize(p) : null);
  const [sheet, setSheet] = useState<'size' | 'share' | null>(null);
  const [descOpen, setDescOpen] = useState(false);
  const [shake, setShake] = useState(0);
  const [viewer, setViewer] = useState<{ images: ProductImage[]; i: number } | null>(null);
  const [solid, setSolid] = useState(false);
  const sizesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!p) return;
    pushRecent(p.id);
    if (!color || !p.colors.some((c) => c.id === color)) setColor(defaultColor(p));
    if (p.sizes.length <= 1) setSize(firstSize(p));
  }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sahifa sarlavhasi va tavsifi — Google qidiruvi va brauzer oynasi uchun
  const shopName = catalog?.settings.shopName || 'Alif Market';
  useEffect(() => {
    if (!p) return;
    const meta = document.querySelector('meta[name="description"]');
    const prev = { title: document.title, desc: meta?.getAttribute('content') ?? null };
    document.title = `${pick(p.name, lang)} — ${formatSum(p.price, lang)} | ${shopName}`;
    const desc = pick(p.description, lang).replace(/\s+/g, ' ').trim();
    if (desc) meta?.setAttribute('content', desc.slice(0, 160));
    return () => {
      document.title = prev.title;
      if (meta && prev.desc != null) meta.setAttribute('content', prev.desc);
    };
  }, [p?.id, p?.price, lang, shopName]); // eslint-disable-line react-hooks/exhaustive-deps

  const tree = useTree();
  const similar = useMemo(() => {
    if (!p || !catalog) return [];
    const rank = (list: Product[]) =>
      list.filter((x) => x.id !== p.id).sort((a, b) => Number(b.inStock) - Number(a.inStock) || b.popularity - a.popularity);
    const own = rank(catalog.products.filter((x) => x.category === p.category));
    if (own.length >= 4) return own.slice(0, 10);
    // shu bo'limda kam bo'lsa — ota bo'limdagi boshqa tovarlar ham
    const up = tree.parentOf(p.category);
    const scope = up ? tree.subtree(up) : null;
    const more = scope ? rank(catalog.products.filter((x) => x.category !== p.category && scope.has(x.category))) : [];
    return [...own, ...more].slice(0, 10);
  }, [catalog, p, tree]);
  const crumbs = p ? tree.path(p.category) : [];

  if (!p) {
    return (
      <Screen>
        <TopBar />
        {catalog ? (
          <Empty icon="search" title={t.not_available} text={t.not_available_hint} action={<Button variant="secondary" size="md" onClick={() => navigate.tab('catalog')}>{t.to_catalog}</Button>} />
        ) : (
          <div className="pad">
            <Skeleton className="skel-gallery" />
            <Skeleton className="skel-line" style={{ width: '60%', height: 26, marginTop: 20 }} />
            <Skeleton className="skel-line" style={{ width: '35%' }} />
          </div>
        )}
      </Screen>
    );
  }

  const s = catalog!.settings;
  const colorObj = p.colors.find((c) => c.id === color) || p.colors[0];
  const line = size != null ? cart.find((l) => l.id === p.id && l.size === size && l.color === (colorObj?.id || '')) : undefined;
  const chart = p.sizeChart && p.sizeChart !== 'none' ? SIZE_CHARTS[p.sizeChart] : null;
  const desc = pick(p.description, lang);
  // Telegram ichida — botdagi ilova havolasi, saytda — shu saytdagi mahsulot sahifasi (Telegram'siz ham ochiladi)
  // /p/<id> — ulashganda (Instagram, WhatsApp, Telegram) havola ko'rinishida mahsulot rasmi va narxi chiqadi
  const webLink = `${location.origin}/p/${encodeURIComponent(p.id)}`;
  const link = inTelegram ? productLink(s.bot.username, s.bot.mainApp, p.id, webLink) : webLink;

  const add = () => {
    if (size == null) {
      haptic.error();
      setShake((k) => k + 1);
      sizesRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      toast(t.pick_size, { kind: 'error' });
      return;
    }
    addToCart(p.id, size, colorObj?.id || '', 1);
    haptic.success();
    toast(t.added, { action: { label: t.go_cart, run: () => navigate.tab('cart') } });
  };

  const deliveryRow = (method: 'city' | 'region') => {
    const o = s.delivery[method];
    if (!o.enabled) return null;
    const fee = o.fee == null ? t.fee_operator : o.fee === 0 ? t.free : formatSum(o.fee, lang);
    const free = o.fee && s.delivery.freeFrom != null ? ` · ${t.free_from(formatSum(s.delivery.freeFrom, lang))}` : '';
    return (
      <div className="info-row">
        <Icon name={method === 'city' ? 'truck' : 'box'} size={20} />
        <span>
          <b>{method === 'city' ? t.delivery_city : t.delivery_region}</b>
          <small>
            {[method === 'city' ? t.by_courier : t.by_post, pick(o.eta, lang)].filter(Boolean).join(' · ')} — {fee}
            {free}
          </small>
        </span>
      </div>
    );
  };

  const bar = !p.inStock ? (
    <Button block disabled variant="secondary">{t.out_of_stock}</Button>
  ) : line ? (
    <>
      <Stepper size="lg" value={line.qty} onChange={(v) => setLineQty(lineKey(line), v)} />
      <Button block onClick={() => navigate.tab('cart')}>
        {t.go_cart}
      </Button>
    </>
  ) : (
    <Button block onClick={add} className="btn-add">
      {t.add_to_cart}
      <span className="btn-sub">{formatSum(p.price, lang)}</span>
    </Button>
  );

  return (
    <Screen className="pdp" bar={bar} onScroll={(e) => setSolid(e.currentTarget.scrollTop > Math.min(e.currentTarget.clientWidth, 600) * 0.9)}>
      <TopBar
        transparent={!solid}
        title={solid ? pick(p.name, lang) : undefined}
        right={
          <>
            <IconButton icon="share" label={t.share} onClick={() => setSheet('share')} className="glass" />
            <FavButton id={p.id} className="glass" />
          </>
        }
      />
      <div className="pdp-main">
        <Gallery p={p} color={colorObj?.id} onOpen={(images, i) => setViewer({ images, i })} />

        <div className="pdp-body">
          {crumbs.length > 0 && (
            <nav className="crumbs" aria-label={t.categories}>
              {crumbs.map((c, i) => (
                <span key={c.id}>
                  {i > 0 && <Icon name="chevron" size={12} stroke={2.2} />}
                  <button type="button" onClick={() => navigate.catalog({ category: c.id })}>
                    {pick(c.name, lang)}
                  </button>
                </span>
              ))}
            </nav>
          )}
          <Badges p={p} />
          <h1 className="pdp-name">{pick(p.name, lang)}</h1>
          {(p.rating?.count || (p.orders || 0) >= 5) && (
            <button
              type="button"
              className="pdp-rating"
              onClick={() => document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            >
              {p.rating?.count ? (
                <>
                  <Stars value={p.rating.avg} size={14} />
                  <b>{fmtRating(p.rating.avg, lang)}</b>
                  <span>{t.reviews_n(p.rating.count)}</span>
                </>
              ) : null}
              {p.rating?.count && (p.orders || 0) >= 5 ? <span className="dot">·</span> : null}
              {(p.orders || 0) >= 5 && <span>{t.orders_n(p.orders!)}</span>}
            </button>
          )}
          <Price price={p.price} old={p.oldPrice} lang={lang} size="lg" />
          {p.sale && (
            <button
              type="button"
              className="p-sale"
              onClick={() => {
                haptic.tap();
                navigate.push({ name: 'sale', id: p.sale!.id });
              }}
            >
              <Icon name="tag" size={17} />
              <span>{t.sale_label(p.sale.discount)}</span>
              {p.sale.end && <SaleTimer sale={{ active: true, start: null, end: p.sale.end }} lang={lang} />}
              <Icon name="chevron" size={16} />
            </button>
          )}

          {p.colors.length > 0 && (
            <div className="opt">
              <div className="opt-head">
                <span>
                  {t.color}: <b>{pick(colorObj?.name, lang)}</b>
                </span>
              </div>
              <div className="swatches">
                {p.colors.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`swatch ${c.id === colorObj?.id ? 'is-active' : ''}`}
                    aria-label={pick(c.name, lang)}
                    onClick={() => {
                      haptic.select();
                      setColor(c.id);
                    }}
                  >
                    <i style={{ background: c.hex }} />
                  </button>
                ))}
              </div>
            </div>
          )}

          {p.sizes.length > 0 && (
          <div className="opt" ref={sizesRef}>
            <div className="opt-head">
              <span>
                {t.size}
                {size ? <>: <b>{size}</b></> : ''}
              </span>
              {chart && (
                <button type="button" className="link-btn" onClick={() => setSheet('size')}>
                  <Icon name="ruler" size={16} />
                  {t.size_guide}
                </button>
              )}
            </div>
            <div className={`size-grid ${shake ? 'shake' : ''}`} key={shake}>
              {sortSizes(p.sizes).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  className={`size ${sz === size ? 'is-active' : ''}`}
                  onClick={() => {
                    haptic.select();
                    setSize(sz);
                  }}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>
          )}

          {desc && (
            <div className="pdp-desc">
              <h4>{t.description}</h4>
              <p className={descOpen || desc.length < 220 ? '' : 'is-clamped'}>{desc}</p>
              {desc.length >= 220 && (
                <button type="button" className="link-btn" onClick={() => setDescOpen(!descOpen)}>
                  {descOpen ? t.less : t.more}
                </button>
              )}
            </div>
          )}

          <div className="info-card">
            {deliveryRow('city')}
            {deliveryRow('region')}
            <div className="info-row">
              <Icon name="wallet" size={20} />
              <span>
                <b>{t.payment_methods}</b>
                <small>{[s.payments.cash ? `${t.cash} (${t.cash_d.toLowerCase()})` : '', s.payments.online ? s.payments.onlineLabel : ''].filter(Boolean).join(' · ')}</small>
              </span>
            </div>
          </div>

          <ProductReviews p={p} />
        </div>
      </div>

      {similar.length > 0 && (
        <section className="section">
          <SectionHead title={t.similar} />
          <ProductRail products={similar} />
        </section>
      )}

      <Sheet open={sheet === 'size'} onClose={() => setSheet(null)} title={chart ? pick(chart.title, lang) : t.size_guide}>
        {chart && (
          <>
            <div className="table-wrap">
              <table className="size-table">
                <thead>
                  <tr>
                    {chart.head.map((h, i) => (
                      <th key={i}>{pick(h, lang)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {chart.rows.map((r) => (
                    <tr key={r[0]} className={r[0] === size ? 'is-active' : ''}>
                      {r.map((c, i) => (
                        <td key={i}>{c}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="hint hint--box">
              <Icon name="info" size={18} />
              {pick(chart.tip, lang)}
            </p>
          </>
        )}
      </Sheet>

      <Sheet open={sheet === 'share'} onClose={() => setSheet(null)} title={t.share}>
        <OptionList
          value=""
          options={[
            { value: 'tg', label: <span className="opt-icon"><Icon name="send" size={20} />{t.share_tg}</span> },
            // saytda (telefon brauzerida) — tizimning "Ulashish" oynasi: WhatsApp, Instagram va h.k.
            ...(!inTelegram && typeof navigator.share === 'function'
              ? [{ value: 'native', label: <span className="opt-icon"><Icon name="share" size={20} />{t.share_more}</span> }]
              : []),
            { value: 'copy', label: <span className="opt-icon"><Icon name="link" size={20} />{t.copy_link}</span> },
          ]}
          onPick={async (v) => {
            setSheet(null);
            const text = `${pick(p.name, lang)} — ${formatSum(p.price, lang)}`;
            if (v === 'tg') shareViaTelegram(link, text);
            else if (v === 'native') await navigator.share({ title: pick(p.name, lang), text, url: link }).catch(() => {});
            else if (await copyText(link)) toast(t.link_copied);
          }}
        />
      </Sheet>

      {viewer && <Viewer images={viewer.images} start={viewer.i} onClose={() => setViewer(null)} />}
    </Screen>
  );
}
