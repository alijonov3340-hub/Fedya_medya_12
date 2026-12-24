import { type ReactNode, useMemo, useState } from 'react';
import { calcTotals, deliveryFee, formatSum, pick, REGION_ORDER, REGIONS, variantText } from '../../shared/shop';
import type { Order } from '../../shared/types';
import { Icon } from '../components/Icons';
import { ProductMedia } from '../components/Media';
import { Screen } from '../components/Screen';
import { Button, Empty, OptionList, Sheet, TopBar } from '../components/ui';
import { errorText, useT } from '../i18n';
import { ApiError, api } from '../lib/api';
import { formatPhoneInput, phoneValid } from '../lib/format';
import { navigate } from '../lib/router';
import { useWide } from '../lib/wide';
import {
  canRequestPhone, haptic, inTelegram, openInvoice, requestPhone, requestWriteAccess, useClosingConfirmation,
} from '../lib/telegram';
import { cartRows, clearCart, promoDiscount, rowsSubtotal, setState, toast, useStore } from '../store';

function Field({ label, error, children, id, aside }: { label: string; error?: string; children: ReactNode; id: string; aside?: ReactNode }) {
  return (
    <div className={`field ${error ? 'has-error' : ''}`} data-field={id}>
      <div className="field-head">
        <label className="field-label" htmlFor={id}>
          {label}
        </label>
        {aside}
      </div>
      {children}
      {error && <span className="field-err">{error}</span>}
    </div>
  );
}

function RadioCard({ active, onClick, icon, title, text, right }: { active: boolean; onClick: () => void; icon: ReactNode; title: string; text?: string; right?: ReactNode }) {
  return (
    <button
      type="button"
      className={`radio-card ${active ? 'is-active' : ''}`}
      onClick={() => {
        haptic.select();
        onClick();
      }}
    >
      <span className="radio-icon">{icon}</span>
      <span className="radio-main">
        <b>{title}</b>
        {text && <small>{text}</small>}
        {right && <span className="radio-fee">{right}</span>}
      </span>
      <span className="radio-dot" />
    </button>
  );
}

export function Checkout() {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const catalog = useStore((s) => s.catalog);
  const cart = useStore((s) => s.cart);
  const promo = useStore((s) => s.promo);
  const profile = useStore((s) => s.profile);
  const s = catalog?.settings;

  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [method, setMethod] = useState<'city' | 'region'>(profile.method);
  const [region, setRegion] = useState(profile.region);
  const [address, setAddress] = useState(profile.address);
  const [comment, setComment] = useState('');
  const [pay, setPay] = useState<'cash' | 'online'>(s?.payments.cash === false && s?.payments.online ? 'online' : 'cash');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [regionSheet, setRegionSheet] = useState(false);
  useClosingConfirmation(!busy);

  const rows = useMemo(() => cartRows(cart, catalog).filter((r) => r.ok), [cart, catalog]);
  const subtotal = rowsSubtotal(rows);
  const discount = promoDiscount(promo, subtotal);

  if (!s || !rows.length) {
    return (
      <Screen>
        <TopBar title={t.checkout_title} />
        <Empty icon="bag" title={t.cart_empty} action={<Button size="md" onClick={() => navigate.tab('catalog')}>{t.to_catalog}</Button>} />
      </Screen>
    );
  }

  const methods = (['city', 'region'] as const).filter((m) => s.delivery[m].enabled);
  const dm = methods.includes(method) ? method : methods[0];
  // Onlayn to'lov (Telegram to'lov oynasi) faqat Telegram ichida ishlaydi; saytda — naqd
  const onlineOk = s.payments.online && inTelegram;
  const payMethod: 'cash' | 'online' | null =
    pay === 'online' && onlineOk ? 'online' : s.payments.cash ? 'cash' : onlineOk ? 'online' : null;
  const fee = deliveryFee(s, dm, subtotal - discount);
  const totals = calcTotals(subtotal, discount, fee);

  const feeText = (m: 'city' | 'region') => {
    const f = deliveryFee(s, m, subtotal - discount);
    return f == null ? t.fee_operator : f === 0 ? t.free : formatSum(f, lang);
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (name.trim().length < 2) e.name = t.err_name;
    if (!phoneValid(phone)) e.phone = t.err_phone;
    if (dm === 'region' && !(region >= 0 && region < REGIONS.length)) e.region = t.err_region;
    if (address.trim().length < 5) e.address = t.err_address;
    return e;
  };

  const submit = async () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      haptic.error();
      document.querySelector(`[data-field="${Object.keys(e)[0]}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    if (!payMethod) {
      haptic.error();
      toast(t.web_cash_off, { kind: 'error' });
      return;
    }
    setBusy(true);
    if (inTelegram) await requestWriteAccess();
    try {
      const res = await api<{ order: Order; invoiceUrl?: string }>('/api/app?r=order', {
        body: {
          items: rows.map((r) => ({ id: r.id, size: r.size, color: r.color, qty: r.qty })),
          customer: { name: name.trim(), phone },
          delivery: { method: dm, region: dm === 'region' ? region : undefined, address: address.trim() },
          comment: comment.trim(),
          pay: payMethod,
          promo: promo?.code,
          lang,
        },
        timeout: 30000,
      });
      setState({ profile: { name: name.trim(), phone, method: dm, region, address: address.trim() } });
      clearCart();
      haptic.success();
      if (res.invoiceUrl) {
        const status = await openInvoice(res.invoiceUrl);
        if (status === 'paid') navigate.replace({ name: 'success', id: res.order.id, paid: true });
        else {
          navigate.replace({ name: 'order', id: res.order.id });
          if (status === 'failed') toast(t.pay_failed, { kind: 'error' });
        }
      } else navigate.replace({ name: 'success', id: res.order.id, ...(res.order.tgStart ? { tg: res.order.tgStart } : {}) });
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'network';
      haptic.error();
      if (code.startsWith('promo_')) setState({ promo: null });
      if (['name', 'phone', 'address', 'region'].includes(code)) setErrors({ [code]: errorText(t, code) });
      toast(code === 'promo_min' ? t.promo_min(formatSum(Number((err as ApiError).data?.minTotal) || 0, lang)) : errorText(t, code), { kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const wide = useWide();
  const submitBtn = (
    <Button block loading={busy} disabled={!payMethod} onClick={submit}>
      {payMethod === 'online' ? t.pay_order : t.place_order}
      <span className="btn-sub">{formatSum(totals.total, lang)}</span>
    </Button>
  );
  const botLink = s.bot.username ? `https://t.me/${s.bot.username}${s.bot.mainApp ? '?startapp' : ''}` : '';

  return (
    <Screen className="checkout" bar={wide ? undefined : submitBtn}>
      <TopBar title={t.checkout_title} />

      {!payMethod && (
        <div className="notice">
          <Icon name="info" size={20} />
          <span>{t.web_cash_off}</span>
          {botLink && (
            <a className="link-btn" href={botLink} target="_blank" rel="noopener noreferrer">
              {t.open_bot}
            </a>
          )}
        </div>
      )}

      <div className="split">
        <div className="split-main">
          <section className="card">
            <h3 className="card-title">{t.recipient}</h3>
            <Field id="name" label={t.name} error={errors.name}>
              <input id="name" className="input" value={name} autoComplete="name" placeholder={t.name_ph} maxLength={80} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field
              id="phone"
              label={t.phone}
              error={errors.phone}
              aside={
                canRequestPhone() && (
                  <button
                    type="button"
                    className="field-action"
                    onClick={async () => {
                      haptic.tap();
                      const p = await requestPhone();
                      if (p) {
                        setPhone(formatPhoneInput('+' + p.replace(/\D/g, '')));
                        setErrors((x) => ({ ...x, phone: '' }));
                      }
                    }}
                  >
                    <Icon name="send" size={14} />
                    {t.use_tg_phone}
                  </button>
                )
              }
            >
              <input
                  id="phone"
                  className="input"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+998 90 123 45 67"
                  value={phone}
                  onFocus={() => !phone && setPhone('+998 ')}
                  onBlur={() => phone.replace(/\D/g, '') === '998' && setPhone('')}
                  onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
                />
            </Field>
          </section>

          <section className="card">
            <h3 className="card-title">{t.delivery_method}</h3>
            <div className="radio-list">
              {methods.map((m) => (
                <RadioCard
                  key={m}
                  active={dm === m}
                  onClick={() => setMethod(m)}
                  icon={<Icon name={m === 'city' ? 'truck' : 'box'} />}
                  title={m === 'city' ? t.delivery_city : t.delivery_region}
                  text={[m === 'city' ? t.m_city_d : t.m_region_d, pick(s.delivery[m].eta, lang)].filter(Boolean).join(' · ')}
                  right={feeText(m)}
                />
              ))}
            </div>
            {dm === 'region' && (
              <Field id="region" label={t.region} error={errors.region}>
                <button type="button" className={`input select ${region >= 0 ? '' : 'is-placeholder'}`} onClick={() => setRegionSheet(true)}>
                  <span>{region >= 0 && REGIONS[region] ? pick(REGIONS[region], lang) : t.choose_region}</span>
                  <Icon name="down" size={18} />
                </button>
              </Field>
            )}
            <Field id="address" label={t.address} error={errors.address}>
              <textarea
                id="address"
                className="input"
                rows={2}
                maxLength={300}
                placeholder={dm === 'city' ? t.address_ph_city : t.address_ph_region}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </Field>
            <Field id="comment" label={t.comment}>
              <textarea id="comment" className="input" rows={2} maxLength={500} placeholder={t.comment_ph} value={comment} onChange={(e) => setComment(e.target.value)} />
            </Field>
          </section>

          <section className="card">
            <h3 className="card-title">{t.payment}</h3>
            <div className="radio-list">
              {s.payments.cash && (
                <RadioCard active={payMethod === 'cash'} onClick={() => setPay('cash')} icon={<Icon name="cash" />} title={t.cash} text={t.cash_d} />
              )}
              {onlineOk && (
                <RadioCard active={payMethod === 'online'} onClick={() => setPay('online')} icon={<Icon name="card" />} title={s.payments.onlineLabel} text={t.online_d} />
              )}
            </div>
            {!inTelegram && s.payments.online && s.payments.cash && (
              <p className="pay-note">
                <Icon name="info" size={16} />
                <span>
                  {t.web_online_hint(s.payments.onlineLabel)}
                  {botLink && (
                    <>
                      {' '}
                      <a className="link-btn" href={botLink} target="_blank" rel="noopener noreferrer">
                        {t.open_bot}
                      </a>
                    </>
                  )}
                </span>
              </p>
            )}
          </section>

        </div>

        <aside className="split-side">
          <section className="card">
            <h3 className="card-title">{t.summary}</h3>
            <div className="mini-lines">
              {rows.map((r) => (
                <div key={r.key} className="mini-line">
                  <span className="thumb">
                    <ProductMedia product={r.product!} color={r.color} />
                  </span>
                  <span className="mini-main">
                    <b>{pick(r.product!.name, lang)}</b>
                    <small>
                      {[variantText(r.colorObj?.name, r.size, lang), `${r.qty} ${t.qty_short}`].filter(Boolean).join(' · ')}
                    </small>
                  </span>
                  <span className="mini-sum">{formatSum(r.product!.price * r.qty, lang)}</span>
                </div>
              ))}
            </div>
            <div className="summary summary--flat">
              <div className="sum-row">
                <span>{t.goods}</span>
                <span>{formatSum(subtotal, lang)}</span>
              </div>
              {discount > 0 && (
                <div className="sum-row is-discount">
                  <span>
                    {t.discount} · {promo?.code}
                  </span>
                  <span>−{formatSum(discount, lang)}</span>
                </div>
              )}
              <div className="sum-row">
                <span>{t.delivery}</span>
                <span>{fee == null ? t.fee_operator : fee === 0 ? t.free : formatSum(fee, lang)}</span>
              </div>
              <div className="sum-row is-total">
                <span>{t.total}</span>
                <span>{formatSum(totals.total, lang)}</span>
              </div>
            </div>
            {wide && <div className="split-go">{submitBtn}</div>}
          </section>
        </aside>
      </div>

      <Sheet open={regionSheet} onClose={() => setRegionSheet(false)} title={t.choose_region}>
        <OptionList
          options={REGION_ORDER.map((i) => ({ value: i, label: pick(REGIONS[i], lang) }))}
          value={region}
          onPick={(v) => {
            setRegion(v);
            setErrors((x) => ({ ...x, region: '' }));
            setRegionSheet(false);
          }}
        />
      </Sheet>
    </Screen>
  );
}
