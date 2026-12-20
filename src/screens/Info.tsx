import { SHOP } from '../../shared/catalog';
import { LANGS } from '../i18n';
import { useStore } from '../store';
import { haptic } from '../lib/telegram';
import { IconCash, IconGlobe, IconMail, IconPhone, IconTruck } from '../components/Icons';

export function Info() {
  const { t, lang, setLang } = useStore();
  return (
    <main className="page">
      <section className="info-hero">
        <div className="logo lg">A</div>
        <h1>{SHOP.name}</h1>
        <p className="muted">{t.infoAbout}</p>
        <a className="btn-primary inline" href={`tel:${SHOP.phoneRaw}`} onClick={() => haptic.tap()}>
          <IconPhone size={18} /> {SHOP.phone}
        </a>
      </section>

      <div className="group-title">{t.delivery}</div>
      <section className="group">
        <div className="row"><span className="row-ic"><IconTruck size={20} /></span><div><b>{t.methodCity}</b><div className="muted sm">{t.methodCityHint}</div></div></div>
        <div className="row"><span className="row-ic"><IconMail size={20} /></span><div><b>{t.methodRegion}</b><div className="muted sm">{t.methodRegionHint}</div></div></div>
        <div className="row"><span className="row-ic"><IconCash size={20} /></span><div><b>{t.payment}</b><div className="muted sm">{t.paymentCash}</div></div></div>
      </section>

      <div className="group-title">{t.howTitle}</div>
      <section className="group steps">
        {[t.how1, t.how2, t.how3, t.how4].map((s, i) => (
          <div className="row" key={i}><span className="step-n">{i + 1}</span><span>{s}</span></div>
        ))}
      </section>

      <div className="group-title"><IconGlobe size={15} /> {t.language}</div>
      <section className="group">
        <div className="seg full">
          {LANGS.map((l) => (
            <button key={l.id} className={lang === l.id ? 'on' : ''} onClick={() => { haptic.select(); setLang(l.id); }}>
              {l.flag} {l.label}
            </button>
          ))}
        </div>
      </section>
      <p className="foot muted sm">© {new Date().getFullYear()} {SHOP.name}</p>
    </main>
  );
}
