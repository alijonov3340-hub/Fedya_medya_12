import { forwardRef, useImperativeHandle, useState } from 'react';
import { REGIONS, findProduct } from '../../shared/catalog';
import { formatPrice } from '../i18n';
import { useStore } from '../store';
import { haptic, inTelegram, tg } from '../lib/telegram';
import { IconCash, IconMail, IconPhone, IconPin, IconTruck, IconUser } from '../components/Icons';

export interface CheckoutHandle { submit: () => void }

/** +998 XX XXX XX XX ko'rinishida formatlash */
function formatPhone(digits: string) {
  const d = digits.replace(/\D/g, '').replace(/^998/, '').slice(0, 9);
  const parts = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean);
  return '+998 ' + parts.join(' ');
}

export const Checkout = forwardRef<CheckoutHandle, { onDone: (id: string, total: number) => void; onSubmitting: (b: boolean) => void }>(
  function Checkout({ onDone, onSubmitting }, ref) {
    const { t, lang, cart, total, count, clear } = useStore();
    const user = tg?.initDataUnsafe?.user;
    const saved = (() => { try { return JSON.parse(localStorage.getItem('am:customer') || '{}'); } catch { return {}; } })();

    const [name, setName] = useState<string>(saved.name || [user?.first_name, user?.last_name].filter(Boolean).join(' '));
    const [phone, setPhone] = useState<string>(saved.phone || '+998 ');
    const [method, setMethod] = useState<'city' | 'region'>(saved.method || 'city');
    const [region, setRegion] = useState<number>(saved.region ?? -1);
    const [address, setAddress] = useState<string>(saved.address || '');
    const [comment, setComment] = useState('');
    const [tried, setTried] = useState(false);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState<string | null>(null);

    const phoneDigits = phone.replace(/\D/g, '').replace(/^998/, '');
    const errors = {
      name: !name.trim() ? t.required : null,
      phone: phoneDigits.length < 9 ? t.phoneInvalid : null,
      region: method === 'region' && region < 0 ? t.required : null,
      address: !address.trim() ? t.required : null,
    };
    const valid = !Object.values(errors).some(Boolean);

    const shareContact = () => {
      haptic.tap();
      tg?.requestContact?.((ok, res) => {
        const num = res?.responseUnsafe?.contact?.phone_number;
        if (ok && num) setPhone(formatPhone(num));
      });
    };

    const submit = async () => {
      if (busy) return;
      setTried(true);
      setErr(null);
      if (!valid) {
        haptic.error();
        document.querySelector('.field.invalid')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      if (!inTelegram) {
        haptic.error();
        setErr(t.orderNotTg);
        return;
      }
      setBusy(true);
      onSubmitting(true);
      localStorage.setItem('am:customer', JSON.stringify({ name, phone, method, region, address }));
      try {
        const r = await fetch('/api/order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            initData: tg!.initData,
            items: cart.map(({ id, size, color, qty }) => ({ id, size, color, qty })),
            customer: { name: name.trim(), phone },
            delivery: { method, region: method === 'region' ? region : undefined, address: address.trim() },
            comment: comment.trim(),
            lang,
          }),
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok || !data.ok) throw new Error(data.error || 'fail');
        haptic.success();
        clear();
        onDone(data.orderId, data.total);
      } catch {
        haptic.error();
        setErr(t.orderError);
      } finally {
        setBusy(false);
        onSubmitting(false);
      }
    };

    useImperativeHandle(ref, () => ({ submit }));
    const show = (k: keyof typeof errors) => (tried ? errors[k] : null);

    return (
      <main className="page checkout">
        <h1 className="page-title">{t.checkoutTitle}</h1>

        <div className="mini-order">
          {cart.map((c) => {
            const p = findProduct(c.id)!;
            return (
              <div key={c.key} className="mo-row">
                <span className="mo-name">{p.name[lang]} <span className="muted">· {c.size} · ×{c.qty}</span></span>
                <span>{formatPrice(p.price * c.qty, lang)}</span>
              </div>
            );
          })}
          <div className="mo-row total"><span>{t.total} ({count})</span><span>{formatPrice(total, lang)}</span></div>
        </div>

        <div className="group-title">{t.contact}</div>
        <section className="group form">
          <label className={`field ${show('name') ? 'invalid' : ''}`}>
            <span className="field-ic"><IconUser size={19} /></span>
            <span className="field-main">
              <span className="field-label">{t.name}</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t.namePh} autoComplete="name" maxLength={80} />
            </span>
          </label>
          <label className={`field ${show('phone') ? 'invalid' : ''}`}>
            <span className="field-ic"><IconPhone size={19} /></span>
            <span className="field-main">
              <span className="field-label">{t.phone}</span>
              <input
                value={phone}
                inputMode="tel"
                autoComplete="tel"
                onChange={(e) => setPhone(formatPhone(e.target.value))}
                onFocus={(e) => { const v = e.target.value; requestAnimationFrame(() => e.target.setSelectionRange(v.length, v.length)); }}
              />
            </span>
          </label>
          {inTelegram && tg?.requestContact && (
            <button className="share-contact" onClick={shareContact}>{t.shareContact}</button>
          )}
        </section>
        {(show('name') || show('phone')) && <div className="field-err">{show('name') || show('phone')}</div>}

        <div className="group-title">{t.deliveryMethod}</div>
        <div className="methods">
          <button className={`method ${method === 'city' ? 'on' : ''}`} onClick={() => { haptic.select(); setMethod('city'); }}>
            <IconTruck size={22} />
            <b>{t.methodCity}</b>
            <span className="muted sm">{t.methodCityHint}</span>
          </button>
          <button className={`method ${method === 'region' ? 'on' : ''}`} onClick={() => { haptic.select(); setMethod('region'); }}>
            <IconMail size={22} />
            <b>{t.methodRegion}</b>
            <span className="muted sm">{t.methodRegionHint}</span>
          </button>
        </div>

        <section className="group form">
          {method === 'region' && (
            <label className={`field ${show('region') ? 'invalid' : ''}`}>
              <span className="field-ic"><IconMail size={19} /></span>
              <span className="field-main">
                <span className="field-label">{t.region}</span>
                <select value={region} onChange={(e) => setRegion(Number(e.target.value))}>
                  <option value={-1} disabled>{t.chooseRegion}</option>
                  {REGIONS.map((r, i) => <option key={i} value={i}>{r[lang]}</option>)}
                </select>
              </span>
            </label>
          )}
          <label className={`field ${show('address') ? 'invalid' : ''}`}>
            <span className="field-ic"><IconPin size={19} /></span>
            <span className="field-main">
              <span className="field-label">{t.address}</span>
              <textarea
                rows={2}
                value={address}
                maxLength={300}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={method === 'city' ? t.addressCityPh : t.addressRegionPh}
              />
            </span>
          </label>
          <label className="field">
            <span className="field-main">
              <span className="field-label">{t.comment}</span>
              <textarea rows={2} value={comment} maxLength={500} onChange={(e) => setComment(e.target.value)} placeholder={t.commentPh} />
            </span>
          </label>
        </section>
        {(show('region') || show('address')) && <div className="field-err">{show('region') || show('address')}</div>}

        <div className="group-title">{t.payment}</div>
        <section className="group">
          <div className="row"><span className="row-ic"><IconCash size={20} /></span><b>{t.paymentCash}</b></div>
        </section>

        {err && <div className="alert">{err}</div>}
      </main>
    );
  },
);
