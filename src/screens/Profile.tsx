import { useEffect, useState } from 'react';
import { formatSum, pick } from '../../shared/shop';
import type { Lang } from '../../shared/types';
import { Icon } from '../components/Icons';
import { Screen } from '../components/Screen';
import { ListItem, OptionList, Sheet, TopBar } from '../components/ui';
import { LANG_NAMES, useT } from '../i18n';
import { navigate } from '../lib/router';
import { addToHomeScreen, canAddToHome, copyText, haptic, homeScreenStatus, inTelegram, openExternal, openTgLink, tgUser } from '../lib/telegram';
import { setState, type ThemePref, toast, useStore } from '../store';

export const APP_VERSION = '2.0';

function callShop(phone: string, copiedText: string) {
  void copyText(phone).then((ok) => ok && toast(copiedText));
  window.location.href = `tel:${phone.replace(/[^\d+]/g, '')}`;
}

export function Profile() {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const theme = useStore((s) => s.theme);
  const admin = useStore((s) => s.admin);
  const favCount = useStore((s) => s.favs.length);
  const s = useStore((st) => st.catalog?.settings);
  const [sheet, setSheet] = useState<'lang' | 'theme' | null>(null);
  const [home, setHome] = useState('unsupported');

  useEffect(() => {
    void homeScreenStatus().then(setHome);
  }, []);

  const name = tgUser ? [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ') : t.guest;
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const themes: { value: ThemePref; label: string }[] = [
    { value: 'auto', label: t.theme_auto },
    { value: 'light', label: t.theme_light },
    { value: 'dark', label: t.theme_dark },
  ];

  return (
    <Screen tab="profile" className="profile">
      <header className="page-head">
        <h1>{t.profile_title}</h1>
      </header>

      <div className="profile-card">
        <span className="avatar">{tgUser?.photo_url ? <img src={tgUser.photo_url} alt="" /> : initials || <Icon name="user" />}</span>
        <span className="profile-main">
          <b>{name}</b>
          {tgUser?.username && <small>@{tgUser.username}</small>}
        </span>
      </div>

      {admin && (
        <button
          type="button"
          className="admin-card"
          onClick={() => {
            haptic.tap();
            navigate.push({ name: 'admin' });
          }}
        >
          <span className="admin-card-icon">
            <Icon name="shield" />
          </span>
          <span className="admin-card-main">
            <b>{t.admin_panel}</b>
            <small>{t.admin_hint}</small>
          </span>
          <Icon name="chevron" size={20} />
        </button>
      )}

      <div className="list-group">
        <ListItem icon="receipt" label={t.my_orders} onClick={() => navigate.push({ name: 'orders' })} />
        <ListItem icon="heart" label={t.tab_favs} value={favCount || undefined} onClick={() => navigate.tab('favs')} />
      </div>

      <h4 className="list-title">{t.settings}</h4>
      <div className="list-group">
        <ListItem icon="globe" label={t.language} value={LANG_NAMES[lang]} onClick={() => setSheet('lang')} />
        <ListItem icon="moon" label={t.theme} value={themes.find((x) => x.value === theme)?.label} onClick={() => setSheet('theme')} />
        {canAddToHome() && home !== 'added' && <ListItem icon="phoneScreen" label={t.home_screen} onClick={addToHomeScreen} />}
      </div>

      <h4 className="list-title">{t.shop}</h4>
      <div className="list-group">
        <ListItem icon="info" label={t.about} onClick={() => navigate.push({ name: 'about' })} />
        {s?.phone && <ListItem icon="phone" label={t.call} hint={s.phone} onClick={() => callShop(s.phone, t.copied)} />}
        {s?.telegram && <ListItem icon="send" label={t.write_tg} value={`@${s.telegram}`} onClick={() => openTgLink(`https://t.me/${s.telegram}`)} />}
        {!inTelegram && s?.bot.username && (
          <ListItem
            icon="send"
            label={t.open_bot}
            value={`@${s.bot.username}`}
            onClick={() => openTgLink(`https://t.me/${s.bot.username}${s.bot.mainApp ? '?startapp' : ''}`)}
          />
        )}
        {s?.instagram && <ListItem icon="instagram" label={t.instagram} value={`@${s.instagram}`} onClick={() => openExternal(`https://instagram.com/${s.instagram}`)} />}
      </div>

      <footer className="app-foot">
        {s?.shopName || 'Alif Market'} · v{APP_VERSION}
      </footer>

      <Sheet open={sheet === 'lang'} onClose={() => setSheet(null)} title={t.language}>
        <OptionList
          options={(Object.keys(LANG_NAMES) as Lang[]).map((l) => ({ value: l, label: LANG_NAMES[l] }))}
          value={lang}
          onPick={(v) => {
            setState({ lang: v });
            setSheet(null);
          }}
        />
      </Sheet>
      <Sheet open={sheet === 'theme'} onClose={() => setSheet(null)} title={t.theme}>
        <OptionList
          options={themes}
          value={theme}
          onPick={(v) => {
            setState({ theme: v });
            setSheet(null);
          }}
        />
      </Sheet>
    </Screen>
  );
}

export function About() {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const s = useStore((st) => st.catalog?.settings);
  if (!s) return <Screen><TopBar title={t.about} /></Screen>;
  const del = (m: 'city' | 'region') => {
    const o = s.delivery[m];
    if (!o.enabled) return null;
    const fee = o.fee == null ? t.fee_operator : o.fee === 0 ? t.free : formatSum(o.fee, lang);
    return (
      <div className="info-row">
        <Icon name={m === 'city' ? 'truck' : 'box'} size={20} />
        <span>
          <b>{m === 'city' ? t.delivery_city : t.delivery_region}</b>
          <small>{[m === 'city' ? t.by_courier : t.by_post, pick(o.eta, lang), fee].filter(Boolean).join(' · ')}</small>
        </span>
      </div>
    );
  };
  return (
    <Screen className="about">
      <TopBar title={t.about} />
      <div className="about-hero">
        <span className="brand-mark brand-mark--lg">{s.shopName.trim()[0]}</span>
        <h1>{s.shopName}</h1>
        <p>{pick(s.tagline, lang)}</p>
      </div>
      {pick(s.about, lang) && <p className="about-text">{pick(s.about, lang)}</p>}

      <section className="card info-card">
        <h3 className="card-title">{t.delivery_pay}</h3>
        {del('city')}
        {del('region')}
        {s.delivery.freeFrom != null && (
          <div className="info-row">
            <Icon name="gift" size={20} />
            <span>
              <b>{t.free}</b>
              <small>{t.free_from(formatSum(s.delivery.freeFrom, lang))}</small>
            </span>
          </div>
        )}
        <div className="info-row">
          <Icon name="wallet" size={20} />
          <span>
            <b>{t.payment_methods}</b>
            <small>{[s.payments.cash ? `${t.cash} — ${t.cash_d.toLowerCase()}` : '', s.payments.online ? s.payments.onlineLabel : ''].filter(Boolean).join(' · ')}</small>
          </span>
        </div>
      </section>

      <section className="card info-card">
        <h3 className="card-title">{t.contacts}</h3>
        {pick(s.hours, lang) && (
          <div className="info-row">
            <Icon name="clock" size={20} />
            <span>
              <b>{t.hours}</b>
              <small>{pick(s.hours, lang)}</small>
            </span>
          </div>
        )}
        {pick(s.address, lang) && (
          <div className="info-row">
            <Icon name="pin" size={20} />
            <span>
              <b>{t.shop_address}</b>
              <small>{pick(s.address, lang)}</small>
            </span>
          </div>
        )}
        {s.phone && (
          <button type="button" className="info-row is-click" onClick={() => callShop(s.phone, t.copied)}>
            <Icon name="phone" size={20} />
            <span>
              <b>{t.call}</b>
              <small>{s.phone}</small>
            </span>
          </button>
        )}
        {s.telegram && (
          <button type="button" className="info-row is-click" onClick={() => openTgLink(`https://t.me/${s.telegram}`)}>
            <Icon name="send" size={20} />
            <span>
              <b>Telegram</b>
              <small>@{s.telegram}</small>
            </span>
          </button>
        )}
        {s.instagram && (
          <button type="button" className="info-row is-click" onClick={() => openExternal(`https://instagram.com/${s.instagram}`)}>
            <Icon name="instagram" size={20} />
            <span>
              <b>Instagram</b>
              <small>@{s.instagram}</small>
            </span>
          </button>
        )}
      </section>
    </Screen>
  );
}
