import { pick } from '../../shared/shop';
import { useT } from '../i18n';
import { useTree } from '../lib/catalog';
import { navigate } from '../lib/router';
import { inTelegram, openExternal, openTgLink } from '../lib/telegram';
import { useStore } from '../store';
import { Icon } from './Icons';

/** Kompyuterdagi sahifa pasti: do'kon, bo'limlar, xaridorlarga havolalar va aloqa. */
export function SiteFooter() {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const s = useStore((st) => st.catalog?.settings);
  const tree = useTree();
  if (!s) return null;
  const roots = tree.children(null).slice(0, 7);
  const about = pick(s.about, lang);
  const bot = s.bot.username ? `https://t.me/${s.bot.username}${s.bot.mainApp ? '?startapp' : ''}` : '';
  return (
    <footer className="site-foot">
      <div className="site-foot-in">
        <div className="site-foot-brand">
          <span className="brand-mark" aria-hidden="true">{s.shopName.trim()[0]}</span>
          <b>{s.shopName}</b>
          <p>{pick(s.tagline, lang)}</p>
          {about && <p className="site-foot-about">{about}</p>}
        </div>

        {roots.length > 0 && (
          <nav className="site-foot-col" aria-label={t.categories}>
            <h4>{t.categories}</h4>
            {roots.map((c) => (
              <button key={c.id} type="button" onClick={() => navigate.catalog({ category: c.id })}>
                {pick(c.name, lang)}
              </button>
            ))}
          </nav>
        )}

        <nav className="site-foot-col" aria-label={t.foot_customers}>
          <h4>{t.foot_customers}</h4>
          <button type="button" onClick={() => navigate.push({ name: 'orders' })}>{t.my_orders}</button>
          <button type="button" onClick={() => navigate.tab('favs')}>{t.tab_favs}</button>
          <button type="button" onClick={() => navigate.tab('cart')}>{t.tab_cart}</button>
          <button type="button" onClick={() => navigate.push({ name: 'about' })}>{t.about}</button>
        </nav>

        <div className="site-foot-col">
          <h4>{t.contacts}</h4>
          {s.phone && (
            <a href={`tel:${s.phone.replace(/[^\d+]/g, '')}`}>
              <Icon name="phone" size={16} />
              {s.phone}
            </a>
          )}
          {s.telegram && (
            <button type="button" onClick={() => openTgLink(`https://t.me/${s.telegram}`)}>
              <Icon name="send" size={16} />@{s.telegram}
            </button>
          )}
          {s.instagram && (
            <button type="button" onClick={() => openExternal(`https://instagram.com/${s.instagram}`)}>
              <Icon name="instagram" size={16} />@{s.instagram}
            </button>
          )}
          {pick(s.hours, lang) && (
            <span>
              <Icon name="clock" size={16} />
              {pick(s.hours, lang)}
            </span>
          )}
          {!inTelegram && bot && (
            <a href={bot} target="_blank" rel="noopener noreferrer">
              <Icon name="bot" size={16} />
              {t.open_bot}
            </a>
          )}
        </div>
      </div>
      <div className="site-foot-bottom">
        © {new Date().getFullYear()} {s.shopName}
      </div>
    </footer>
  );
}
