import { SHOP } from '../../shared/catalog';
import { formatPrice } from '../i18n';
import { useStore } from '../store';
import { IconPhone } from '../components/Icons';

export function Success({ orderId, total }: { orderId: string; total: number }) {
  const { t, lang } = useStore();
  return (
    <main className="page success">
      <div className="success-badge">
        <svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24" /><path d="M15 27l7 7 15-16" /></svg>
      </div>
      <h1>{t.successTitle}</h1>
      <p className="muted">{t.successText}</p>
      <div className="order-card">
        <div className="sum-row"><span className="muted">{t.orderNo}</span><b>#{orderId}</b></div>
        <div className="sum-row"><span className="muted">{t.total}</span><b>{formatPrice(total, lang)}</b></div>
        <div className="sum-row"><span className="muted">{t.payment}</span><span>{t.paymentCash}</span></div>
      </div>
      <a className="btn-secondary" href={`tel:${SHOP.phoneRaw}`}><IconPhone size={18} /> {SHOP.phone}</a>
    </main>
  );
}
