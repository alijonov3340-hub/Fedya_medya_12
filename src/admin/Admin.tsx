/**
 * Admin panel: do'kon egasi buyurtmalar, mahsulotlar, bannerlar, promo-kodlar va sozlamalarni shu yerdan boshqaradi.
 * Faqat o'zbek tilida.
 */
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Icon, type IconName } from '../components/Icons';
import { ProductMedia } from '../components/Media';
import { Button, IconButton, Spinner } from '../components/ui';
import { navigate } from '../lib/router';
import { haptic, useBackHandler } from '../lib/telegram';
import { toast } from '../store';
import './admin.css';
import { CategoriesPage } from './Categories';
import { ChannelPage } from './Channel';
import { BannerEditor, BannersPage, PromosPage } from './Content';
import { ExcelPage } from './Excel';
import { compact, loadAdmin, loadStats, type Stats, sum, useAdmin } from './data';
import { Card, EmptyBox, Page, StatusDot } from './kit';
import { saleState } from '../../shared/sale';
import { type AdminNav, AdminNavCtx, type AdminPage, useAdminNav } from './nav';
import { OrderPage, OrdersPage } from './Orders';
import { ProductEditor, ProductsPage } from './Products';
import { ReviewsPage } from './Reviews';
import { SaleEditor, SalesPage } from './Sales';
import { AdminsPage, BotPage, PaymentsPage, SettingsPage } from './Settings';

type Entry = AdminPage & { key: number };
let seq = 0;

function renderPage(p: AdminPage): ReactNode {
  switch (p.name) {
    case 'home':
      return <Dashboard />;
    case 'orders':
      return <OrdersPage initial={p.filter} />;
    case 'order':
      return <OrderPage id={p.id} />;
    case 'products':
      return <ProductsPage />;
    case 'product':
      return <ProductEditor id={p.id} />;
    case 'categories':
      return <CategoriesPage />;
    case 'reviews':
      return <ReviewsPage product={p.product} />;
    case 'banners':
      return <BannersPage />;
    case 'banner':
      return <BannerEditor id={p.id} />;
    case 'promos':
      return <PromosPage />;
    case 'sales':
      return <SalesPage />;
    case 'sale':
      return <SaleEditor id={p.id} />;
    case 'settings':
      return <SettingsPage />;
    case 'payments':
      return <PaymentsPage />;
    case 'admins':
      return <AdminsPage />;
    case 'bot':
      return <BotPage />;
    case 'channel':
      return <ChannelPage />;
    case 'excel':
      return <ExcelPage file={p.file} />;
  }
}

/** "658 ming" → ["658", "ming so'm"]: katta raqam va kichik birlik alohida qatorda */
function kpiParts(n: number): [string, string] {
  const c = compact(n);
  const m = c.match(/^(.*?)\s(ming|mln|mlrd)$/);
  return m ? [m[1], `${m[2]} so'm`] : [c, "so'm"];
}

/**
 * order — bot xabaridagi «Panelda ochish» tugmasidan: shu buyurtma sahifasi darhol ochiladi;
 * reviews — «Sharhlar» tugmasidan (yangi sharh haqida xabar): sharhlar sahifasi.
 * channel — bot xabaridagi «Telegram kanal» tugmasidan (kanal ulanganda): kanal sahifasi.
 * excel — botga yuborilgan Excel fayl (kalit) yoki '1': Excel sahifasi.
 */
export default function AdminApp({ order, reviews, channel, excel }: { order?: string; reviews?: boolean; channel?: boolean; excel?: string }) {
  const data = useAdmin((s) => s.data);
  const error = useAdmin((s) => s.error);
  const [stack, setStack] = useState<Entry[]>(() => [
    { name: 'home', key: ++seq },
    ...(order ? [{ name: 'order' as const, id: order, key: ++seq }] : []),
    ...(reviews && !order ? [{ name: 'reviews' as const, key: ++seq }] : []),
    ...(channel && !order && !reviews ? [{ name: 'channel' as const, key: ++seq }] : []),
    ...(excel && !order && !reviews && !channel ? [{ name: 'excel' as const, ...(excel !== '1' ? { file: excel } : {}), key: ++seq }] : []),
  ]);
  const [leaving, setLeaving] = useState<Entry[]>([]);
  const stackRef = useRef(stack);

  const nav = useMemo<AdminNav>(() => {
    const commit = (next: Entry[]) => {
      stackRef.current = next;
      setStack(next);
    };
    return {
      push(p) {
        haptic.tap();
        commit([...stackRef.current, { ...p, key: ++seq }]);
      },
      pop() {
        const s = stackRef.current;
        if (s.length <= 1) return;
        const out = s[s.length - 1];
        commit(s.slice(0, -1));
        setLeaving((l) => [...l, out]);
        setTimeout(() => setLeaving((l) => l.filter((e) => e.key !== out.key)), 300);
      },
      replace(p) {
        commit([...stackRef.current.slice(0, -1), { ...p, key: ++seq }]);
      },
    };
  }, []);

  useEffect(() => {
    void loadAdmin();
  }, []);
  useBackHandler(stack.length > 1 ? nav.pop : null);

  if (!data) {
    return (
      <div className="adm-root">
        <Page title="Admin panel">
          {error ? <LoadError code={error} /> : <div className="adm-loading"><Spinner size={28} /></div>}
        </Page>
      </div>
    );
  }

  const items = [...stack.map((e) => ({ e, out: false })), ...leaving.map((e) => ({ e, out: true }))];
  return (
    <AdminNavCtx.Provider value={nav}>
      <div className="adm-root">
        {items.map(({ e, out }, i) => (
          <div
            key={e.key}
            className={`layer adm-layer ${i === 0 ? 'is-base' : ''} ${out ? 'is-leaving' : ''} ${!out && i === stack.length - 1 ? 'is-top' : ''}`}
            style={{ zIndex: i + 1 }}
            aria-hidden={out || i !== stack.length - 1}
          >
            {renderPage(e)}
          </div>
        ))}
      </div>
    </AdminNavCtx.Provider>
  );
}

function LoadError({ code }: { code: string }) {
  if (code === 'forbidden' || code === 'auth') {
    return (
      <EmptyBox
        icon="shield"
        title="Ruxsat yo'q"
        text={code === 'auth' ? 'Admin panel faqat Telegram ichida, bot orqali ochiladi.' : "Bu bo'lim faqat do'kon adminlari uchun."}
        action={<Button size="md" onClick={() => navigate.pop()}>Do'konga qaytish</Button>}
      />
    );
  }
  if (code === 'no_db') {
    return <EmptyBox icon="alert" title="Ma'lumotlar bazasi ulanmagan" text="Vercel'da Neon (Postgres) ulanganini tekshiring — qo'llanmadagi «Ma'lumotlar bazasi» bo'limi." />;
  }
  return <EmptyBox icon="alert" title="Yuklab bo'lmadi" text="Internet aloqasini tekshirib, qayta urinib ko'ring." action={<Button size="md" icon="refresh" onClick={() => void loadAdmin()}>Qayta urinish</Button>} />;
}

/* =================== Bosh sahifa (statistika) =================== */

const WD = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const dateOf = (day: string) => new Date(`${day}T00:00:00Z`);
const dayShort = (day: string) => `${WD[dateOf(day).getUTCDay()]} ${dateOf(day).getUTCDate()}`;
const dayLong = (day: string) => `${dateOf(day).getUTCDate()}-${MONTHS[dateOf(day).getUTCMonth()]}`;

function niceMax(v: number) {
  if (v <= 0) return 0;
  const exp = 10 ** Math.floor(Math.log10(v));
  const f = v / exp;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * exp;
}

function RevenueChart({ series }: { series: Stats['series'] }) {
  const [table, setTable] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const maxV = Math.max(0, ...series.map((s) => s.sum));
  const top = niceMax(maxV);
  const peak = maxV > 0 ? series.findIndex((s) => s.sum === maxV) : -1;
  const total = series.reduce((a, s) => a + s.sum, 0);
  const orders = series.reduce((a, s) => a + s.n, 0);
  const last = series.length - 1;
  return (
    <Card
      title="So'nggi 7 kun"
      aside={
        <button type="button" className="adm-link" onClick={() => setTable(!table)}>
          <Icon name={table ? 'chart' : 'layers'} size={16} />
          {table ? 'Grafik' : 'Jadval'}
        </button>
      }
    >
      <p className="adm-chart-sub">
        Tushum <b>{sum(total)}</b> · {orders} ta buyurtma
      </p>
      {table ? (
        <table className="adm-table">
          <thead>
            <tr>
              <th>Kun</th>
              <th>Buyurtma</th>
              <th>Tushum</th>
            </tr>
          </thead>
          <tbody>
            {series.map((s, i) => (
              <tr key={s.day}>
                <td>{i === last ? 'Bugun' : dayLong(s.day)}</td>
                <td>{s.n}</td>
                <td>{sum(s.sum)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="adm-chart" onPointerLeave={() => setHover(null)}>
          <div className="adm-chart-y" aria-hidden="true">
            {top > 0 && (
              <>
                <span style={{ top: '0%' }}>{compact(top)}</span>
                <span style={{ top: '50%' }}>{compact(top / 2)}</span>
              </>
            )}
            <span style={{ top: '100%' }}>0</span>
          </div>
          <div className="adm-chart-plot">
            <div className="adm-chart-grid" aria-hidden="true">
              <i style={{ top: '0%' }} />
              <i style={{ top: '50%' }} />
              <i className="is-base" style={{ top: '100%' }} />
            </div>
            <div className="adm-chart-bars">
              {series.map((s, i) => {
                const h = top ? (s.sum / top) * 100 : 0;
                return (
                  <button
                    key={s.day}
                    type="button"
                    className={`adm-bar ${hover === i ? 'is-hover' : ''} ${i === 0 ? 'is-first' : ''} ${i === last ? 'is-last' : ''}`}
                    aria-label={`${i === last ? 'Bugun' : dayLong(s.day)}: ${sum(s.sum)}, ${s.n} ta buyurtma`}
                    onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(i)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    onClick={() => setHover(hover === i ? null : i)}
                  >
                    <span className="adm-bar-col">
                      <span className={`adm-bar-fill ${s.sum ? '' : 'is-zero'}`} style={{ height: s.sum ? `${h}%` : undefined }}>
                        {i === peak && hover == null && <em className="adm-bar-val">{compact(s.sum)}</em>}
                      </span>
                    </span>
                    <span className={`adm-bar-x ${i === last ? 'is-today' : ''}`}>{i === last ? 'Bugun' : dayShort(s.day)}</span>
                    {hover === i && (
                      <span className="adm-tip" role="tooltip">
                        <b>{sum(s.sum)}</b>
                        <small>
                          {i === last ? 'Bugun' : dayLong(s.day)} · {s.n} ta buyurtma
                        </small>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {maxV === 0 && <div className="adm-chart-empty">Bu hafta hali buyurtma yo'q</div>}
          </div>
        </div>
      )}
    </Card>
  );
}

function Tile({ icon, title, sub, onClick, badge, dot }: { icon: IconName; title: string; sub: ReactNode; onClick: () => void; badge?: number; dot?: 'ok' | 'warn' | 'off' }) {
  return (
    <button type="button" className="adm-tile" onClick={onClick}>
      <span className="adm-tile-icon">
        <Icon name={icon} size={21} />
        {!!badge && <span className="count-badge">{badge}</span>}
      </span>
      <b>{title}</b>
      <small>
        {dot && <StatusDot kind={dot} />}
        {sub}
      </small>
    </button>
  );
}

function Dashboard() {
  const data = useAdmin((s) => s.data)!;
  const stats = useAdmin((s) => s.stats);
  const nav = useAdminNav();
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    void loadStats();
    const t = setInterval(() => !document.hidden && void loadStats(), 30000);
    const onVis = () => !document.hidden && void loadStats();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([loadAdmin(), loadStats()]);
    setRefreshing(false);
    toast('Yangilandi');
  };

  const bot = data.bot;
  const botOk = !!bot?.username && !!bot.webhook && !bot.error;
  const pay = data.payments;
  const online = pay.hasToken && pay.onlineEnabled;
  const productsById = useMemo(() => new Map(data.products.map((p) => [p.id, p])), [data.products]);
  const newCount = stats?.newCount ?? 0;
  const issueCount = stats?.issueCount ?? 0;

  return (
    <Page
      title="Admin panel"
      right={refreshing ? <span className="adm-topspin"><Spinner size={20} /></span> : <IconButton icon="refresh" label="Yangilash" onClick={refresh} />}
    >
      <div className="adm-hello">
        <span className="adm-hello-mark">{(data.settings.shopName || 'A').trim().charAt(0).toUpperCase()}</span>
        <span>
          <b>{data.settings.shopName}</b>
          <small>Boshqaruv paneli</small>
        </span>
      </div>

      {!botOk && (
        <button type="button" className="adm-alert" onClick={() => nav.push({ name: 'bot' })}>
          <Icon name="alert" size={20} />
          <span>
            <b>Bot to'liq ulanmagan</b>
            <small>{bot?.error ? 'Ulashda xatolik bo\'ldi. Bosing va «Qayta ulash» tugmasini bosing.' : 'Buyurtmalar Telegram\'ga kelishi uchun botni ulang.'}</small>
          </span>
          <Icon name="chevron" size={18} />
        </button>
      )}

      {issueCount > 0 && (
        <button type="button" className="adm-alert is-danger" onClick={() => nav.push({ name: 'orders', filter: 'issues' })}>
          <Icon name="alert" size={20} />
          <span>
            <b>{issueCount === 1 ? 'Mijoz buyurtmani olmaganini aytdi' : `${issueCount} ta mijoz buyurtmani olmaganini aytdi`}</b>
            <small>Tezda bog'laning. Hal bo'lgach, buyurtmada «Hal qilindi» ni bosing.</small>
          </span>
          <Icon name="chevron" size={18} />
        </button>
      )}

      <button type="button" className={`adm-new ${newCount ? 'has-new' : ''}`} onClick={() => nav.push({ name: 'orders', filter: newCount ? 'new' : 'all' })}>
        <span className="adm-new-icon">
          <Icon name="receipt" size={22} />
        </span>
        <span className="adm-new-text">
          <b>{stats ? (newCount ? `${newCount} ta yangi buyurtma` : "Yangi buyurtma yo'q") : 'Buyurtmalar'}</b>
          <small>{stats ? `Jarayonda: ${stats.activeCount} ta` : 'Yuklanmoqda…'}</small>
        </span>
        <Icon name="chevron" size={18} />
      </button>

      {stats ? (
        <>
          <div className="adm-kpis">
            {([
              ['Bugun', stats.today],
              ['7 kun', stats.week],
              ['30 kun', stats.month],
            ] as const).map(([label, v]) => (
              <div className="adm-kpi" key={label}>
                <span className="adm-kpi-label">{label}</span>
                <b className="adm-kpi-value">{kpiParts(v.sum)[0]}</b>
                <small className="adm-kpi-unit">{kpiParts(v.sum)[1]}</small>
                <span className="adm-kpi-sub">{v.n} ta buyurtma</span>
              </div>
            ))}
          </div>
          <RevenueChart series={stats.series} />
          {stats.top.length > 0 && (
            <Card title="Ko'p sotilganlar" aside={<span className="adm-muted">30 kun</span>}>
              <div className="adm-top">
                {stats.top.map((t, i) => {
                  const p = productsById.get(t.id);
                  return (
                    <button key={t.id} type="button" className="adm-top-row" disabled={!p} onClick={() => p && nav.push({ name: 'product', id: p.id })}>
                      <span className="adm-rank">{i + 1}</span>
                      <span className="thumb adm-thumb">{p && <ProductMedia product={p} />}</span>
                      <span className="adm-top-name">{p ? p.name.uz : "O'chirilgan mahsulot"}</span>
                      <b>{t.qty} dona</b>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}
        </>
      ) : (
        <div className="adm-kpis">
          {[0, 1, 2].map((i) => (
            <div className="adm-kpi skel" key={i} />
          ))}
        </div>
      )}

      <h3 className="adm-section-title">Boshqaruv</h3>
      <div className="adm-tiles">
        <Tile icon="receipt" title="Buyurtmalar" sub={stats ? `${newCount} ta yangi` : '—'} badge={newCount} onClick={() => nav.push({ name: 'orders' })} />
        <Tile icon="store" title="Mahsulotlar" sub={`${data.products.length} ta`} onClick={() => nav.push({ name: 'products' })} />
        <Tile icon="grid" title="Bo'limlar" sub={`${data.categories.length} ta`} onClick={() => nav.push({ name: 'categories' })} />
        <Tile
          icon="star"
          title="Sharhlar"
          sub={stats?.reviews ? (stats.reviews.total ? `${stats.reviews.total} ta · ★ ${stats.reviews.avg.toFixed(1).replace('.', ',')}` : "Hali yo'q") : '—'}
          badge={stats?.reviews?.unanswered || 0}
          onClick={() => nav.push({ name: 'reviews' })}
        />
        <Tile
          icon="send"
          title="Telegram kanal"
          sub={data.channel ? data.channel.title : 'Ulanmagan'}
          dot={data.channel ? (data.channel.error ? 'warn' : 'ok') : 'off'}
          onClick={() => nav.push({ name: 'channel' })}
        />
        <Tile
          icon="tag"
          title="Aksiyalar"
          sub={(() => {
            const n = (data.sales || []).filter((s) => saleState(s) === 'live').length;
            return n ? `${n} ta davom etmoqda` : 'Muddatli chegirma';
          })()}
          dot={(data.sales || []).some((s) => saleState(s) === 'live') ? 'ok' : undefined}
          onClick={() => nav.push({ name: 'sales' })}
        />
        <Tile icon="megaphone" title="Bannerlar" sub={`${data.banners.filter((b) => b.active).length} ta faol`} onClick={() => nav.push({ name: 'banners' })} />
        <Tile icon="percent" title="Promo-kodlar" sub={`${data.promos.filter((p) => p.active).length} ta faol`} onClick={() => nav.push({ name: 'promos' })} />
        <Tile
          icon="wallet"
          title="To'lov"
          sub={online ? (data.settings.payments.cash ? 'Naqd + onlayn' : 'Faqat onlayn') : 'Faqat naqd'}
          dot={online ? (pay.tokenKind === 'test' ? 'warn' : 'ok') : 'off'}
          onClick={() => nav.push({ name: 'payments' })}
        />
        <Tile icon="sliders" title="Sozlamalar" sub="Do'kon, yetkazish" onClick={() => nav.push({ name: 'settings' })} />
        <Tile icon="users" title="Adminlar" sub={`${data.adminCount} ta`} onClick={() => nav.push({ name: 'admins' })} />
        <Tile icon="bot" title="Bot" sub={bot?.username ? `@${bot.username}` : 'Ulanmagan'} dot={botOk ? 'ok' : 'warn'} onClick={() => nav.push({ name: 'bot' })} />
        <Tile icon="eye" title="Do'konni ko'rish" sub="Mijoz ko'rinishi" onClick={() => navigate.pop()} />
      </div>
    </Page>
  );
}
