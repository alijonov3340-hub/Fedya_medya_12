import { pick } from '../../shared/shop';
import { useT } from '../i18n';
import { navigate, type Tab, useNav } from '../lib/router';
import { setSearch, useSearch } from '../lib/search';
import { useStore } from '../store';
import { Icon, type IconName } from './Icons';

/**
 * Kompyuterdagi tepa menyu (1024 px dan keng oynada pastki menyu o'rniga):
 * do'kon nomi, katalog, qidiruv va sevimlilar / savat / profil.
 */
export function DeskHeader() {
  const t = useT();
  const nav = useNav();
  const lang = useStore((s) => s.lang);
  const settings = useStore((s) => s.catalog?.settings);
  const cartCount = useStore((s) => s.cart.reduce((n, l) => n + l.qty, 0));
  const favCount = useStore((s) => s.favs.length);
  const q = useSearch();
  const name = settings?.shopName || 'Alif Market';
  const onTab = (tab: Tab) => !nav.stack.length && nav.tab === tab;

  const search = (v: string) => {
    setSearch(v);
    // yozila boshlanganda — butun do'kon bo'yicha qidiruv natijalari katalogda chiqadi
    if (v.trim() && (!q.trim() || nav.tab !== 'catalog' || nav.stack.length)) navigate.catalog({ search: true });
  };

  const links: { tab: Tab; icon: IconName; label: string; badge?: number }[] = [
    { tab: 'favs', icon: 'heart', label: t.tab_favs, badge: favCount },
    { tab: 'cart', icon: 'bag', label: t.tab_cart, badge: cartCount },
    { tab: 'profile', icon: 'user', label: t.tab_profile },
  ];

  return (
    <header className="dk-head">
      <div className="dk-head-in">
        <button type="button" className="dk-brand" onClick={() => navigate.tab('home')} aria-label={name}>
          <span className="brand-mark" aria-hidden="true">{name.trim()[0]}</span>
          <span className="dk-brand-text">
            <b>{name}</b>
            {settings && <small>{pick(settings.tagline, lang)}</small>}
          </span>
        </button>

        <button
          type="button"
          className={`dk-catalog ${onTab('catalog') ? 'is-active' : ''}`}
          onClick={() => navigate.catalog({})}
        >
          <Icon name="grid" size={20} stroke={1.9} />
          {t.tab_catalog}
        </button>

        <form
          className="dk-search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (nav.tab !== 'catalog' || nav.stack.length) navigate.catalog({ search: true });
          }}
        >
          <Icon name="search" size={20} />
          <input
            id="dk-q"
            type="search"
            autoComplete="off"
            enterKeyHint="search"
            placeholder={t.search_ph}
            aria-label={t.search_ph}
            value={q}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && search('')}
          />
          {q && (
            <button type="button" className="dk-search-clear" aria-label={t.reset} onClick={() => search('')}>
              <Icon name="x" size={16} stroke={2.2} />
            </button>
          )}
        </form>

        <nav className="dk-nav" aria-label="Menu">
          {links.map((l) => {
            const active = onTab(l.tab);
            return (
              <button
                key={l.tab}
                type="button"
                className={`dk-link ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => navigate.tab(l.tab)}
              >
                <span className="dk-link-icon">
                  <Icon name={l.icon} size={22} stroke={active ? 2 : 1.8} fill={active && l.icon === 'heart'} />
                  {!!l.badge && <span className="tabbar-badge" key={l.badge}>{l.badge > 99 ? '99+' : l.badge}</span>}
                </span>
                <span>{l.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
