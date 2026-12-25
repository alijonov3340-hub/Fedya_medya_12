/**
 * Telegram kanal: kanalni ulash, mahsulotni bir tugma bilan kanalga joylash (rasm, narx, ranglar, "Buyurtma berish" tugmasi),
 * joylangan postlar ro'yxati. Post oynasi (ChannelPostSheet) mahsulotlar ro'yxati va tahrirlash sahifasidan ham ochiladi.
 */
import { useEffect, useMemo, useState } from 'react';
import { channelLink, POST_MAX, postLength, postSegments, postText } from '../../shared/post';
import type { Lang, Product } from '../../shared/types';
import { Icon } from '../components/Icons';
import { Img, ProductMedia } from '../components/Media';
import { Button, IconButton, Sheet, Spinner } from '../components/ui';
import { confirmDialog, haptic, openTgLink } from '../lib/telegram';
import { toast, useStore } from '../store';
import { adminError, adminGet, adminPost, type ChannelInfo, type ChannelPost, errorCode, loadAdmin, patchData, sum, useAdmin } from './data';
import { Card, EmptyBox, Field, Page, Segmented, TextInput } from './kit';
import { useAdminNav } from './nav';

const LANGS: { value: Lang; label: string }[] = [
  { value: 'uz', label: "O'zbekcha" },
  { value: 'ru', label: 'Русский' },
  { value: 'en', label: 'English' },
];

const when = (t: number) =>
  new Date(t).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '');

const setChannel = (channel: ChannelInfo | null) => patchData((d) => ({ ...d, channel }));

export function ChannelPage() {
  const channel = useAdmin((s) => s.data?.channel) || null;
  const bot = useAdmin((s) => s.data?.bot);
  const products = useAdmin((s) => s.data?.products) || [];
  const [posts, setPosts] = useState<ChannelPost[] | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [posting, setPosting] = useState<Product | null>(null);

  const load = () =>
    adminGet<{ channel: ChannelInfo | null; posts: ChannelPost[] }>('channel')
      .then((r) => {
        setPosts(r.posts);
        setChannel(r.channel);
      })
      .catch((e) => toast(adminError(e)));
  useEffect(() => {
    void load();
  }, []);

  const remove = async (p: ChannelPost) => {
    if (!(await confirmDialog(`«${p.name}» posti kanaldan o'chirilsinmi?`, "O'chirish", true))) return;
    try {
      const r = await adminPost<{ posts: ChannelPost[] }>('channel.delete', { id: p.id });
      setPosts(r.posts);
      toast("Post kanaldan o'chirildi");
    } catch (e) {
      if (errorCode(e) !== 'post_delete_failed') return toast(adminError(e));
      if (!(await confirmDialog(`${adminError(e)}\n\nRo'yxatdan olib tashlansinmi?`, 'Olib tashlash'))) return;
      try {
        const r = await adminPost<{ posts: ChannelPost[] }>('channel.delete', { id: p.id, forget: true });
        setPosts(r.posts);
      } catch (e2) {
        toast(adminError(e2));
      }
    }
  };

  return (
    <Page title="Telegram kanal">
      <ChannelCard channel={channel} bot={bot?.username} />

      {channel && (
        <Card title="Kanalga joylash">
          <p className="adm-hint">
            Mahsulotni tanlang — post rasm, narx, ranglar, o'lchamlar va «Buyurtma berish» tugmasi bilan tayyorlanadi. Joylashdan oldin
            matnni o'zgartirishingiz mumkin.
          </p>
          <Button block icon="send" onClick={() => setPickOpen(true)} disabled={!products.length || !!channel.error}>
            Mahsulot tanlash
          </Button>
          {bot && !bot.mainApp && (
            <p className="adm-callout">
              <Icon name="info" size={18} />
              <span>
                Maslahat: @BotFather'da <b>Main Mini App</b> ni yoqsangiz, postdagi «Buyurtma berish» tugmasi do'konni to'g'ridan-to'g'ri
                ochadi. Hozir avval bot chati ochiladi, mijoz «Start» ni bosgach mahsulot chiqadi.
              </span>
            </p>
          )}
        </Card>
      )}

      {channel && (
        <Card title="Joylangan postlar" aside={posts ? <span className="adm-muted">{posts.length}</span> : null}>
          {!posts ? (
            <div className="adm-ch-loading">
              <Spinner />
            </div>
          ) : !posts.length ? (
            <p className="adm-hint">Hali post joylanmagan.</p>
          ) : (
            <div className="adm-ch-posts">
              {posts.map((p) => {
                const link = channelLink(channel.id === p.chat ? channel : { id: p.chat }, p.message);
                return (
                  <div key={p.id} className="adm-ch-post">
                    <span className="thumb adm-thumb">{p.thumb ? <Img src={p.thumb} /> : <Icon name="image" size={20} />}</span>
                    <span className="adm-ch-post-text">
                      <b>{p.name}</b>
                      <small>
                        {when(p.at)} · {p.lang.toUpperCase()}
                        {channel.id !== p.chat ? ' · boshqa kanal' : ''}
                      </small>
                    </span>
                    {link && <IconButton icon="external" label="Kanalda ko'rish" onClick={() => openTgLink(link)} size={19} />}
                    <IconButton icon="trash" label="O'chirish" onClick={() => void remove(p)} size={19} />
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      <ProductPicker
        open={pickOpen}
        onClose={() => setPickOpen(false)}
        onPick={(p) => {
          setPickOpen(false);
          setPosting(p);
        }}
      />
      <ChannelPostSheet
        product={posting}
        onClose={() => setPosting(null)}
        onPosted={(post) => setPosts((list) => [post, ...(list || [])])}
      />
    </Page>
  );
}

function ChannelCard({ channel, bot }: { channel: ChannelInfo | null; bot?: string }) {
  const [ref, setRef] = useState('');
  const [busy, setBusy] = useState<'connect' | 'check' | 'off' | null>(null);
  const [err, setErr] = useState('');

  const connect = async (chat: string, mode: 'connect' | 'check') => {
    setBusy(mode);
    setErr('');
    try {
      const r = await adminPost<{ channel: ChannelInfo }>('channel.connect', { chat }, 20000);
      setChannel(r.channel);
      setRef('');
      toast(mode === 'check' ? 'Bot kanalda admin — hammasi joyida' : `«${r.channel.title}» kanali ulandi`);
      haptic.success();
    } catch (e) {
      setErr(adminError(e));
      haptic.error();
    } finally {
      setBusy(null);
    }
  };

  const off = async () => {
    if (!(await confirmDialog("Kanal do'kondan uziladi (kanalning o'zi va undagi postlar qoladi). Davom etilsinmi?", 'Uzish', true))) return;
    setBusy('off');
    try {
      await adminPost('channel.disconnect');
      setChannel(null);
      toast('Kanal uzildi');
    } catch (e) {
      toast(adminError(e));
    } finally {
      setBusy(null);
    }
  };

  if (channel) {
    const link = channelLink(channel);
    return (
      <Card title="Kanal" aside={<span className={`adm-tag is-${channel.error ? 'warn' : 'ok'}`}>{channel.error ? 'Ruxsat yo\'q' : 'Ulangan'}</span>}>
        <div className="adm-kv">
          <Icon name="send" size={19} />
          <span>
            <b>{channel.title}</b>
            <small>{channel.username ? `@${channel.username}` : 'Yopiq kanal'}</small>
          </span>
        </div>
        {channel.error && (
          <>
            <p className="adm-callout is-warn">
              <Icon name="alert" size={18} />
              <span>
                Bot bu kanalda endi admin emas yoki «Xabar joylash» ruxsati olingan — post joylab bo'lmaydi. Botni{bot ? ` (@${bot})` : ''}{' '}
                kanalga yana admin qiling, so'ng «Tekshirish» ni bosing.
              </span>
            </p>
            {err && (
              <p className="adm-callout is-warn">
                <Icon name="alert" size={18} />
                <span>{err}</span>
              </p>
            )}
            <Button block icon="refresh" loading={busy === 'check'} onClick={() => void connect(String(channel.id), 'check')}>
              Tekshirish
            </Button>
          </>
        )}
        <div className="adm-row-end">
          {link && (
            <Button variant="ghost" size="sm" icon="external" onClick={() => openTgLink(link)}>
              Kanalni ochish
            </Button>
          )}
          <Button variant="ghost" size="sm" icon="x" loading={busy === 'off'} onClick={off}>
            Uzish
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card title="Kanalni ulash" aside={<span className="adm-tag is-off">Ulanmagan</span>}>
      <p className="adm-hint">Kanal ulangach, mahsulotlarni bir tugma bilan kanalga joylaysiz — post ostida «Buyurtma berish» tugmasi bo'ladi.</p>
      <ol className="adm-steps">
        <li>Telegram'da kanal oching (yoki borini tanlang).</li>
        <li>
          Kanal → <b>Sozlamalar</b> → <b>Administratorlar</b> → <b>Admin qo'shish</b> → {bot ? <b>@{bot}</b> : 'botni'} toping va «Xabar
          joylash» ruxsati bilan saqlang.
        </li>
        <li>Kanal manzilini pastga yozib, «Ulash» ni bosing.</li>
      </ol>
      <Field label="Kanal manzili" hint="Masalan: @alifmarket_uz yoki t.me/alifmarket_uz" error={err || undefined}>
        <TextInput value={ref} maxLength={120} placeholder="@kanal_manzili" onChange={(v) => { setRef(v); setErr(''); }} />
      </Field>
      <Button block icon="check" disabled={!ref.trim()} loading={busy === 'connect'} onClick={() => void connect(ref.trim(), 'connect')}>
        Ulash
      </Button>
      <p className="adm-hint">
        Kanal yopiq bo'lsa (manzili yo'q): botni admin qilgach, kanaldagi istalgan postni {bot ? `@${bot}` : 'botga'} ga forward qiling —
        kanal o'zi ulanadi.
      </p>
    </Card>
  );
}

/** Mahsulot tanlash oynasi (qidiruv bilan) */
function ProductPicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (p: Product) => void }) {
  const products = useAdmin((s) => s.data?.products) || [];
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const all = [...products].sort((a, b) => Number(b.active) - Number(a.active) || Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return s ? all.filter((p) => [p.name.uz, p.name.ru, p.name.en].some((n) => n?.toLowerCase().includes(s))) : all;
  }, [products, q]);
  return (
    <Sheet open={open} onClose={onClose} title="Qaysi mahsulot?" className="adm-picker-sheet">
      <label className="search adm-picker-search">
        <Icon name="search" size={18} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Mahsulot nomi" inputMode="search" />
        {q && (
          <button type="button" className="search-clear" aria-label="Tozalash" onClick={() => setQ('')}>
            <Icon name="x" size={14} />
          </button>
        )}
      </label>
      <div className="adm-ch-pick">
        {list.length ? (
          list.map((p) => (
            <button key={p.id} type="button" className={`adm-ch-pick-row ${p.active ? '' : 'is-off'}`} onClick={() => onPick(p)}>
              <span className="thumb adm-thumb">
                <ProductMedia product={p} />
              </span>
              <span className="adm-ch-post-text">
                <b>{p.name.uz}</b>
                <small>
                  {sum(p.price)}
                  {!p.active ? ' · yashirin' : !p.inStock ? ' · tugagan' : ''}
                </small>
              </span>
              <Icon name="chevron" size={18} />
            </button>
          ))
        ) : (
          <p className="adm-note-line">Topilmadi</p>
        )}
      </div>
    </Sheet>
  );
}

/** Post oynasi: til, rasm, matn (tahrirlanadi), Telegram'dagidek ko'rinish va «Kanalga joylash» */
export function ChannelPostSheet({ product, onClose, onPosted }: { product: Product | null; onClose: () => void; onPosted?: (p: ChannelPost) => void }) {
  const nav = useAdminNav();
  const channel = useAdmin((s) => s.data?.channel) || null;
  const bot = useAdmin((s) => s.data?.bot);
  const rated = useStore((s) => s.catalog?.products);
  const [lang, setLang] = useState<Lang>('uz');
  const [image, setImage] = useState(0);
  const [text, setText] = useState('');
  const [edited, setEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // ochilgan oxirgi mahsulot — oyna yopilayotganda ham ko'rinib tursin
  const [shown, setShown] = useState<Product | null>(product);

  const rating = (p: Product) => rated?.find((x) => x.id === p.id)?.rating || null;
  // davom etayotgan aksiya bo'lsa — postda chegirmali narx va tugash sanasi
  const live = (p: Product): Product => {
    const r = rated?.find((x) => x.id === p.id);
    return r?.sale ? { ...p, price: r.price, oldPrice: r.oldPrice, sale: r.sale } : p;
  };

  useEffect(() => {
    if (!product) return;
    setShown(product);
    setLang('uz');
    setImage(0);
    setText(postText(live(product), 'uz', rating(product)));
    setEdited(false);
    setErr('');
  }, [product]); // eslint-disable-line react-hooks/exhaustive-deps

  const p = product || shown;
  const len = postLength(text);
  const segs = useMemo(() => postSegments(text), [text]);

  const switchLang = async (l: Lang) => {
    if (!p || l === lang) return;
    if (edited && !(await confirmDialog("Matn shu tilda qaytadan yoziladi, o'zgartirishlaringiz yo'qoladi. Davom etilsinmi?", 'Ha'))) return;
    setLang(l);
    setText(postText(live(p), l, rating(p)));
    setEdited(false);
  };

  const send = async () => {
    if (!p) return;
    setBusy(true);
    setErr('');
    try {
      const r = await adminPost<{ post: ChannelPost; channel: ChannelInfo | null }>('channel.post', { product: p.id, text, image, lang }, 45000);
      setChannel(r.channel);
      haptic.success();
      toast('Kanalga joylandi ✓');
      onPosted?.(r.post);
      onClose();
    } catch (e) {
      setErr(adminError(e));
      haptic.error();
      if (errorCode(e) === 'channel_not_admin') void loadAdmin();
    } finally {
      setBusy(false);
    }
  };

  const img = p?.images[image] || p?.images[0];
  return (
    <Sheet
      open={!!product}
      onClose={onClose}
      title="Kanalga joylash"
      className="adm-ch-sheet"
      footer={
        p && channel && !channel.error ? (
          <Button block icon="send" loading={busy} disabled={len > POST_MAX || !text.trim()} onClick={send}>
            «{channel.title}» kanaliga joylash
          </Button>
        ) : null
      }
    >
      {!p ? null : !channel || channel.error ? (
        <EmptyBox
          icon="send"
          title={channel ? 'Bot kanalda admin emas' : 'Kanal ulanmagan'}
          text={channel ? 'Botni kanalga yana admin qiling va «Telegram kanal» sahifasida «Tekshirish» ni bosing.' : "Avval do'kon kanalini ulang."}
          action={
            <Button
              size="md"
              onClick={() => {
                onClose();
                nav.push({ name: 'channel' });
              }}
            >
              Telegram kanal
            </Button>
          }
        />
      ) : (
        <div className="adm-ch-compose">
          <Field label="Til">
            <Segmented options={LANGS} value={lang} onChange={(l) => void switchLang(l)} />
          </Field>
          {p.images.length > 1 && (
            <Field label="Rasm">
              <div className="adm-ch-images">
                {p.images.map((x, i) => (
                  <button key={x.url + i} type="button" className={i === image ? 'is-active' : ''} onClick={() => setImage(i)} aria-label={`Rasm ${i + 1}`}>
                    <Img src={x.thumb || x.url} tone={x.tone} />
                  </button>
                ))}
              </div>
            </Field>
          )}

          <div className="adm-ch-preview" aria-label="Kanalda shunday ko'rinadi">
            <small className="adm-ch-preview-label">Kanalda shunday ko'rinadi</small>
            <div className="adm-ch-bubble">
              {img ? (
                <div className="adm-ch-photo">
                  <Img src={img.url} tone={img.tone} />
                </div>
              ) : null}
              <div className="adm-ch-text">
                {segs.map((s, i) => (s.b ? <b key={i}>{s.text}</b> : s.s ? <s key={i}>{s.text}</s> : <span key={i}>{s.text}</span>))}
              </div>
            </div>
            <div className="adm-ch-buttons">
              <span>{lang === 'ru' ? '🛍 Заказать' : lang === 'en' ? '🛍 Order now' : '🛍 Buyurtma berish'}</span>
              <span>{lang === 'ru' ? '🏪 Весь магазин' : lang === 'en' ? '🏪 Visit the store' : "🏪 Do'konga o'tish"}</span>
            </div>
          </div>

          <Field
            label="Matn"
            hint={
              <>
                <span className={len > POST_MAX ? 'adm-over' : ''}>
                  {len}/{POST_MAX}
                </span>{' '}
                · <b>*qalin*</b> · <s>~chizilgan~</s>
              </>
            }
            error={err || undefined}
            aside={
              edited ? (
                <button
                  type="button"
                  className="adm-link"
                  onClick={() => {
                    setText(postText(live(p), lang, rating(p)));
                    setEdited(false);
                  }}
                >
                  Asl matn
                </button>
              ) : undefined
            }
          >
            <TextInput
              multiline
              rows={10}
              maxLength={1500}
              value={text}
              onChange={(v) => {
                setText(v);
                setEdited(true);
                setErr('');
              }}
            />
          </Field>
          {!p.active && (
            <p className="adm-callout is-warn">
              <Icon name="alert" size={18} />
              <span>Bu mahsulot do'konda yashirin — mijoz tugmani bossa, uni topa olmaydi.</span>
            </p>
          )}
          {bot?.username && <p className="adm-hint">Tugma @{bot.username} orqali shu mahsulotni ochadi.</p>}
        </div>
      )}
    </Sheet>
  );
}
