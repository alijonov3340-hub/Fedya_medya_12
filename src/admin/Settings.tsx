/**
 * Admin: do'kon sozlamalari, to'lov, adminlar va bot.
 */
import { useEffect, useMemo, useState } from 'react';
import type { DeliveryOption } from '../../shared/types';
import { Icon } from '../components/Icons';
import { Button, Sheet, Spinner } from '../components/ui';
import { formatDate } from '../lib/format';
import { confirmDialog, copyText, haptic, openTgLink, shareViaTelegram } from '../lib/telegram';
import { toast } from '../store';
import { adminError, adminGet, adminPost, loadAdmin, patchData, refreshShop, type StoredSettings, sum, useAdmin } from './data';
import { Card, EmptyBox, Field, L10nInput, MoneyInput, Page, Segmented, same, StatusDot, SwitchRow, TextInput, useLeaveGuard } from './kit';
import { useAdminNav } from './nav';

/* =================== sozlamalar =================== */

type FeeMode = 'op' | 'fixed' | 'free';
const feeMode = (o: DeliveryOption): FeeMode => (o.fee == null ? 'op' : o.fee === 0 ? 'free' : 'fixed');

function DeliveryBlock({ title, hint, value, onChange, defFee }: { title: string; hint: string; value: DeliveryOption; onChange: (v: DeliveryOption) => void; defFee: number }) {
  const mode = feeMode(value);
  return (
    <div className="adm-delivery">
      <SwitchRow label={title} hint={hint} checked={value.enabled} onChange={(enabled) => onChange({ ...value, enabled })} />
      {value.enabled && (
        <>
          <Field label="Yetkazish narxi">
            <Segmented
              options={[
                { value: 'op', label: 'Kelishiladi' },
                { value: 'fixed', label: 'Belgilangan' },
                { value: 'free', label: 'Bepul' },
              ]}
              value={mode}
              onChange={(m) => onChange({ ...value, fee: m === 'op' ? null : m === 'free' ? 0 : value.fee || defFee })}
            />
          </Field>
          {mode === 'fixed' && (
            <Field>
              <MoneyInput value={value.fee} onChange={(fee) => onChange({ ...value, fee: fee || 0 })} />
            </Field>
          )}
          {mode === 'op' && <p className="adm-hint">Mijozga «Narxini operator aytadi» deb ko'rsatiladi, narxni telefonda aytasiz.</p>}
          <Field label="Yetkazish muddati" hint="Masalan: 1–2 kun">
            <L10nInput value={value.eta} onChange={(eta) => onChange({ ...value, eta })} placeholder="1–2 kun" maxLength={60} />
          </Field>
        </>
      )}
    </div>
  );
}

export function SettingsPage() {
  const nav = useAdminNav();
  const data = useAdmin((s) => s.data)!;
  const initial = useMemo(() => data.settings, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [s, setS] = useState<StoredSettings>(initial);
  const [saving, setSaving] = useState(false);
  const dirty = !same(s, initial);
  useLeaveGuard(dirty, nav.pop);
  const set = (patch: Partial<StoredSettings>) => setS((x) => ({ ...x, ...patch }));
  const setDelivery = (patch: Partial<StoredSettings['delivery']>) => setS((x) => ({ ...x, delivery: { ...x.delivery, ...patch } }));

  const save = async () => {
    if (!s.delivery.city.enabled && !s.delivery.region.enabled) return toast("Kamida bitta yetkazib berish usulini yoqing", { kind: 'error' });
    setSaving(true);
    try {
      const r = await adminPost<{ settings: StoredSettings }>('settings.save', { settings: s });
      patchData((d) => ({ ...d, settings: r.settings }));
      refreshShop();
      haptic.success();
      toast('Sozlamalar saqlandi');
      nav.pop();
    } catch (e) {
      toast(adminError(e), { kind: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page
      title="Sozlamalar"
      bar={
        <Button block loading={saving} disabled={!dirty} onClick={save}>
          Saqlash
        </Button>
      }
    >
      <Card title="Do'kon">
        <Field label="Do'kon nomi">
          <TextInput value={s.shopName} maxLength={60} onChange={(shopName) => set({ shopName })} />
        </Field>
        <Field label="Qisqa tavsif" hint="Nom ostida chiqadi">
          <L10nInput value={s.tagline} onChange={(tagline) => set({ tagline })} maxLength={80} placeholder="Hamma narsa bor onlayn bozor" />
        </Field>
        <Field label="Do'kon haqida">
          <L10nInput value={s.about} onChange={(about) => set({ about })} multiline rows={3} maxLength={800} placeholder="Do'kon haqida bir necha gap" />
        </Field>
      </Card>

      <Card title="Aloqa">
        <Field label="Telefon raqam">
          <TextInput value={s.phone} type="tel" inputMode="tel" maxLength={30} placeholder="+998 90 123 45 67" onChange={(phone) => set({ phone })} />
        </Field>
        <Field label="Ish vaqti">
          <L10nInput value={s.hours} onChange={(hours) => set({ hours })} maxLength={120} placeholder="Har kuni 9:00–21:00" />
        </Field>
        <Field label="Manzil" hint="Agar do'koningiz bo'lsa">
          <L10nInput value={s.address} onChange={(address) => set({ address })} maxLength={200} placeholder="Peshku tumani, ..." />
        </Field>
        <div className="adm-two">
          <Field label="Instagram">
            <TextInput value={s.instagram} maxLength={80} placeholder="username" onChange={(v) => set({ instagram: v.replace(/^@/, '').trim() })} />
          </Field>
          <Field label="Telegram">
            <TextInput value={s.telegram} maxLength={80} placeholder="kanal" onChange={(v) => set({ telegram: v.replace(/^@/, '').replace(/^https?:\/\/t\.me\//, '').trim() })} />
          </Field>
        </div>
      </Card>

      <Card title="Yetkazib berish">
        <DeliveryBlock title="Peshku tumani bo'ylab" hint="Buxoro viloyati · kuryer orqali" value={s.delivery.city} defFee={25000} onChange={(city) => setDelivery({ city })} />
        <DeliveryBlock title="Viloyatlarga" hint="Pochta orqali" value={s.delivery.region} defFee={40000} onChange={(region) => setDelivery({ region })} />
        <div className="adm-delivery">
          <SwitchRow
            label="Katta xaridda bepul yetkazish"
            hint={s.delivery.freeFrom ? `${sum(s.delivery.freeFrom)} dan oshsa — bepul` : "Ma'lum summadan oshsa, yetkazish bepul bo'ladi"}
            checked={s.delivery.freeFrom != null}
            onChange={(on) => setDelivery({ freeFrom: on ? 500000 : null })}
          />
          {s.delivery.freeFrom != null && (
            <Field>
              <MoneyInput value={s.delivery.freeFrom} onChange={(freeFrom) => setDelivery({ freeFrom: freeFrom || 0 })} />
            </Field>
          )}
        </div>
      </Card>
      <p className="adm-note-line">To'lov usullari — «To'lov» bo'limida.</p>
    </Page>
  );
}

/* =================== to'lov =================== */

export function PaymentsPage() {
  const nav = useAdminNav();
  const data = useAdmin((s) => s.data)!;
  const pay = data.payments;
  const init = useMemo(() => ({ cash: data.settings.payments.cash, onlineEnabled: pay.onlineEnabled, label: pay.onlineLabel }), [data.settings.payments.cash, pay.onlineEnabled, pay.onlineLabel]);
  const [v, setV] = useState(init);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState('');
  useEffect(() => setV(init), [init]);
  const dirty = !same(v, init) || !!token.trim();
  useLeaveGuard(dirty, nav.pop);
  const online = pay.hasToken && v.onlineEnabled;

  const save = async (extra: Record<string, unknown> = {}, key = 'save') => {
    setBusy(key);
    try {
      await adminPost(
        'settings.save',
        {
          settings: { ...data.settings, payments: { cash: v.cash || !online } },
          payments: { onlineEnabled: v.onlineEnabled, onlineLabel: v.label, ...(token.trim() ? { token: token.trim() } : {}), ...extra },
        },
        40000,
      );
      setToken('');
      await loadAdmin();
      refreshShop();
      haptic.success();
      toast(extra.clearToken ? "Token o'chirildi" : token.trim() ? "Token tekshirildi va saqlandi" : 'Saqlandi');
    } catch (e) {
      haptic.error();
      toast(adminError(e), { kind: 'error' });
    } finally {
      setBusy('');
    }
  };

  return (
    <Page
      title="To'lov"
      bar={
        <Button block loading={busy === 'save'} disabled={!dirty || !!busy} onClick={() => void save()}>
          {token.trim() ? 'Tokenni tekshirish va saqlash' : 'Saqlash'}
        </Button>
      }
    >
      <Card title="Naqd pul">
        <SwitchRow
          label="Qabul qilganda naqd to'lash"
          hint={online ? 'Mijoz mahsulotni olganda to\'laydi' : "Onlayn to'lov ulanmaguncha naqd to'lov doim yoqiq turadi"}
          checked={v.cash || !online}
          disabled={!online}
          onChange={(cash) => setV({ ...v, cash })}
        />
      </Card>

      <Card
        title="Onlayn to'lov (Click / Payme)"
        aside={
          <span className={`adm-tag is-${pay.hasToken ? (pay.tokenKind === 'test' ? 'warn' : 'ok') : 'off'}`}>
            {pay.hasToken ? (pay.tokenKind === 'test' ? 'Test rejimi' : 'Ulangan') : 'Ulanmagan'}
          </span>
        }
      >
        {pay.hasToken ? (
          <>
            <SwitchRow label="Onlayn to'lovni yoqish" hint="Mijoz buyurtma berishda karta orqali to'lay oladi" checked={v.onlineEnabled} onChange={(onlineEnabled) => setV({ ...v, onlineEnabled })} />
            <Field label="Tugmadagi nom" hint="Mijozga shunday ko'rinadi">
              <TextInput value={v.label} maxLength={30} placeholder="Click / Payme" onChange={(label) => setV({ ...v, label })} />
            </Field>
            {pay.tokenKind === 'test' && (
              <p className="adm-callout is-warn">
                <Icon name="alert" size={18} />
                <span>Hozir <b>test token</b> o'rnatilgan — haqiqiy pul yechilmaydi. Sinab bo'lgach, BotFather'dan <b>LIVE</b> token olib, pastga kiriting.</span>
              </p>
            )}
            {pay.fromEnv && <p className="adm-hint">Token Vercel sozlamalarida (PAYMENT_TOKEN) saqlangan.</p>}
          </>
        ) : (
          <ol className="adm-steps">
            <li>
              Telegram'da <b>@BotFather</b> ni oching → <b>/mybots</b> → botingizni tanlang → <b>Payments</b>.
            </li>
            <li>
              <b>Click</b> yoki <b>Payme</b> ni tanlang. Avval <b>Test</b> tokenni olib sinab ko'rish mumkin, keyin <b>Live</b> (haqiqiy) token oling.
            </li>
            <li>BotFather bergan tokenni nusxalab, pastdagi maydonga qo'ying va «Tokenni tekshirish va saqlash» ni bosing.</li>
          </ol>
        )}
        <Field label={pay.hasToken ? 'Yangi token (almashtirish uchun)' : 'To\'lov tokeni'} hint="Masalan: 123456789:TEST:abc… yoki 123456789:LIVE:abc…">
          <TextInput value={token} mono maxLength={300} placeholder="Tokenni shu yerga qo'ying" onChange={setToken} />
        </Field>
        {pay.hasToken && !pay.fromEnv && (
          <button
            type="button"
            className="adm-delete-link"
            disabled={!!busy}
            onClick={async () => {
              if (await confirmDialog("Onlayn to'lov tokeni o'chirilsinmi? Mijozlar faqat naqd to'lay oladi.", "O'chirish", true)) void save({ clearToken: true }, 'clear');
            }}
          >
            {busy === 'clear' ? <Spinner size={16} /> : <Icon name="trash" size={18} />}
            Tokenni o'chirish
          </button>
        )}
      </Card>
      <p className="adm-note-line">
        Mijoz onlayn to'laganda pul to'g'ridan-to'g'ri Click/Payme hisobingizga tushadi, buyurtma esa avtomatik «To'langan» bo'ladi.
      </p>
    </Page>
  );
}

/* =================== adminlar =================== */

interface AdminEntry { id: number; name: string; username?: string; addedAt: string; by?: number }

export function AdminsPage() {
  const nav = useAdminNav();
  const [list, setList] = useState<{ env: number[]; admins: AdminEntry[] } | null>(null);
  const [err, setErr] = useState('');
  const [invite, setInvite] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const r = await adminGet<{ env: number[]; admins: AdminEntry[] }>('admins');
      setList({ env: r.env, admins: r.admins });
      setErr('');
    } catch (e) {
      setErr(adminError(e));
    }
  };
  useEffect(() => {
    void load();
  }, []);

  const createInvite = async () => {
    setBusy(true);
    try {
      const r = await adminPost<{ link: string }>('admin.invite');
      setInvite(r.link);
    } catch (e) {
      toast(adminError(e), { kind: 'error' });
      if (adminError(e).includes('Bot hali')) nav.push({ name: 'bot' });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (a: AdminEntry) => {
    if (!(await confirmDialog(`${a.name || a.id} adminlikdan olib tashlansinmi?`, 'Olib tashlash', true))) return;
    try {
      const r = await adminPost<{ admins: AdminEntry[] }>('admin.remove', { id: a.id });
      setList((l) => (l ? { ...l, admins: r.admins } : l));
      patchData((d) => ({ ...d, adminCount: Math.max(1, d.adminCount - 1) }));
      toast('Olib tashlandi');
    } catch (e) {
      toast(adminError(e), { kind: 'error' });
    }
  };

  return (
    <Page
      title="Adminlar"
      bar={
        <Button block icon="plus" loading={busy} onClick={createInvite}>
          Admin qo'shish
        </Button>
      }
    >
      <p className="adm-note-line">Adminlar buyurtmalar haqida Telegram'da xabar oladi va shu panelni ocha oladi.</p>
      {err && !list ? (
        <EmptyBox icon="alert" title="Yuklab bo'lmadi" text={err} action={<Button size="md" onClick={() => void load()}>Qayta urinish</Button>} />
      ) : !list ? (
        <div className="adm-loading"><Spinner size={26} /></div>
      ) : (
        <div className="list-group">
          {list.env.map((id) => (
            <div key={`e${id}`} className="list-item">
              <span className="list-icon">
                <Icon name="shield" size={20} />
              </span>
              <span className="list-main">
                <span className="list-label">Asosiy admin</span>
                <span className="list-hint">Telegram ID: {id} · Vercel sozlamalarida</span>
              </span>
            </div>
          ))}
          {list.admins.map((a) => (
            <div key={a.id} className="list-item">
              <span className="list-icon">
                <Icon name="user" size={20} />
              </span>
              <span className="list-main">
                <span className="list-label">{a.name || `ID ${a.id}`}</span>
                <span className="list-hint">
                  {a.username ? `@${a.username} · ` : ''}
                  {formatDate(a.addedAt, 'uz', false)} dan beri
                </span>
              </span>
              <button type="button" className="adm-icon-btn is-danger" aria-label="Olib tashlash" onClick={() => void remove(a)}>
                <Icon name="trash" size={18} />
              </button>
            </div>
          ))}
        </div>
      )}

      <Sheet open={!!invite} onClose={() => setInvite(null)} title="Taklif havolasi">
        {invite && (
          <>
            <p className="adm-text">
              Shu havolani yangi adminga yuboring. U havolani ochib, botda <b>«Start»</b> ni bossa — admin bo'ladi. Havola <b>48 soat</b> amal qiladi va faqat <b>bir marta</b> ishlaydi.
            </p>
            <div className="adm-linkbox adm-mono">{invite}</div>
            <div className="stack">
              <Button block icon="send" onClick={() => shareViaTelegram(invite, "Do'kon admin paneliga taklif")}>
                Telegram orqali yuborish
              </Button>
              <Button
                block
                variant="secondary"
                icon="copy"
                onClick={async () => {
                  if (await copyText(invite)) toast('Nusxalandi');
                }}
              >
                Nusxalash
              </Button>
            </div>
          </>
        )}
      </Sheet>
    </Page>
  );
}

/* =================== bot =================== */

export function BotPage() {
  const data = useAdmin((s) => s.data)!;
  const bot = data.bot;
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState<{ ok: boolean; steps: string[]; error?: string } | null>(null);
  const appUrl = window.location.origin;
  const ok = !!bot?.username && !!bot.webhook && !bot.error;

  const setup = async () => {
    setBusy(true);
    try {
      const r = await adminPost<{ ok: boolean; steps: string[]; error?: string }>('bot.setup', {}, 40000);
      setSteps(r);
      haptic.success();
    } catch (e) {
      const d = (e as { data?: { steps?: string[]; error?: string } }).data;
      setSteps({ ok: false, steps: d?.steps || [], error: d?.error || adminError(e) });
      haptic.error();
    } finally {
      setBusy(false);
      void loadAdmin();
    }
  };

  return (
    <Page
      title="Bot"
      bar={
        <Button block icon="refresh" loading={busy} onClick={setup}>
          {ok ? 'Botni qayta ulash' : 'Botni ulash'}
        </Button>
      }
    >
      <Card title="Holati" aside={<span className={`adm-tag is-${ok ? 'ok' : 'warn'}`}>{ok ? 'Ishlayapti' : 'Ulanmagan'}</span>}>
        <div className="adm-kv">
          <Icon name="bot" size={19} />
          <span>
            <b>{bot?.username ? `@${bot.username}` : "Noma'lum"}</b>
            <small>Bot</small>
          </span>
          {bot?.username && (
            <button type="button" className="adm-mini-btn" onClick={() => openTgLink(`https://t.me/${bot.username}`)}>
              Ochish
            </button>
          )}
        </div>
        <div className="adm-kv">
          <Icon name="link" size={19} />
          <span>
            <b className="adm-break">{bot?.webhook || "Ulanmagan"}</b>
            <small>Buyurtmalar shu manzil orqali keladi{bot?.at ? ` · ${formatDate(new Date(bot.at).toISOString(), 'uz')}` : ''}</small>
          </span>
        </div>
        <div className="adm-kv">
          <StatusDot kind={bot?.mainApp ? 'ok' : 'warn'} />
          <span>
            <b>{bot?.mainApp ? 'Asosiy ilova sozlangan' : 'Asosiy ilova sozlanmagan'}</b>
            <small>{bot?.mainApp ? "Bot profilida «Ochish» tugmasi bor" : 'Pastdagi qo\'llanmaga qarang (ixtiyoriy, lekin tavsiya etiladi)'}</small>
          </span>
        </div>
        {bot?.error && (
          <p className="adm-callout is-warn">
            <Icon name="alert" size={18} />
            <span>Oxirgi xatolik: {bot.error}</span>
          </p>
        )}
      </Card>

      {steps && (
        <Card title={steps.ok ? 'Bot ulandi' : 'Ulab bo\'lmadi'}>
          <ul className="adm-steps-done">
            {steps.steps.map((s, i) => (
              <li key={i}>
                <Icon name="check" size={16} stroke={2.6} />
                {s}
              </li>
            ))}
            {steps.error && (
              <li className="is-error">
                <Icon name="alert" size={16} />
                {steps.error}
              </li>
            )}
          </ul>
        </Card>
      )}

      <LegacyBotCard newBot={bot?.username} />

      <Card title="Asosiy ilovani sozlash (BotFather)">
        <ol className="adm-steps">
          <li>
            Telegram'da <b>@BotFather</b> → <b>/mybots</b> → botingiz → <b>Bot Settings</b> → <b>Configure Mini App</b> → <b>Enable Mini App</b>.
          </li>
          <li>
            Manzil so'ralganda shuni yuboring:
            <button
              type="button"
              className="adm-linkbox adm-mono"
              onClick={async () => {
                if (await copyText(appUrl)) toast('Nusxalandi');
              }}
            >
              {appUrl}
              <Icon name="copy" size={16} />
            </button>
          </li>
          <li>Tayyor! Endi bot profilida «Ochish» tugmasi chiqadi va ulashilgan mahsulot havolalari to'g'ridan-to'g'ri ilovada ochiladi.</li>
        </ol>
      </Card>
    </Page>
  );
}

/**
 * Eski bot: do'kon yangi botga ko'chganda eski botning tokeni shu yerga qo'yiladi — eski bot unga yozganlarga
 * "yangi botga ko'chdik" deb javob beradi. Token bazaga yoziladi, panelga qaytib kelmaydi.
 */
function LegacyBotCard({ newBot }: { newBot?: string }) {
  const legacy = useAdmin((s) => s.data?.bot?.legacy) || null;
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState<'save' | 'remove' | null>(null);
  const [err, setErr] = useState('');

  const save = async () => {
    setBusy('save');
    setErr('');
    try {
      const r = await adminPost<{ ok: boolean; legacy: { username: string; error: string | null } }>('bot.legacy', { token: token.trim() }, 40000);
      setToken('');
      if (r.legacy.error) {
        setErr(`Token saqlandi, lekin eski botni sozlab bo'lmadi: ${r.legacy.error}`);
        haptic.error();
      } else {
        toast(`@${r.legacy.username} endi yangi botga yo'naltiradi`);
        haptic.success();
      }
    } catch (e) {
      setErr(adminError(e));
      haptic.error();
    } finally {
      setBusy(null);
      void loadAdmin();
    }
  };

  const remove = async () => {
    if (!(await confirmDialog("Eski bot endi javob bermaydi. Davom etilsinmi?", "Olib tashlash", true))) return;
    setBusy('remove');
    try {
      await adminPost('bot.legacy', { remove: true });
      toast('Eski bot uzildi');
    } catch (e) {
      toast(adminError(e));
    } finally {
      setBusy(null);
      void loadAdmin();
    }
  };

  const okNow = !!legacy && !legacy.error;
  return (
    <Card
      title="Eski bot"
      aside={<span className={`adm-tag is-${legacy ? (okNow ? 'ok' : 'warn') : 'off'}`}>{legacy ? (okNow ? "Yo'naltiryapti" : 'Xato') : 'Ulanmagan'}</span>}
    >
      {legacy ? (
        <>
          <div className="adm-kv">
            <Icon name="bot" size={19} />
            <span>
              <b>{legacy.username ? `@${legacy.username}` : 'Eski bot'}</b>
              <small>
                {okNow
                  ? `Unga yozganlarga «Do'kon yangi botga ko'chdi${newBot ? `: @${newBot}` : ''}» deb javob beradi`
                  : `Xato: ${legacy.error}`}
              </small>
            </span>
          </div>
          {legacy.from === 'vercel' ? (
            <p className="adm-hint">Token Vercel sozlamalarida (OLD_BOT_TOKEN) turibdi.</p>
          ) : (
            <Button variant="ghost" size="sm" icon="trash" loading={busy === 'remove'} onClick={remove}>
              Olib tashlash
            </Button>
          )}
        </>
      ) : (
        <>
          <p className="adm-hint">
            Do'kon yangi botga ko'chgan bo'lsa, eski botning tokenini shu yerga qo'ying. Shunda eski bot o'chib qolmaydi: unga kim
            yozsa yoki eski tugmani bossa, «Do'kon yangi botga ko'chdi» deb javob beradi va yangi botga havola yuboradi.
          </p>
          <ol className="adm-steps">
            <li>
              Telegram'da <b>@BotFather</b> → <b>/mybots</b> → <b>eski botni</b> tanlang → <b>API Token</b>. Chiqqan tokenni nusxalang
              (<b>Revoke</b> ni bosmang).
            </li>
            <li>Pastdagi maydonga qo'ying va «Saqlash» ni bosing. Token hech kimga ko'rinmaydi.</li>
          </ol>
          <Field label="Eski botning tokeni" hint="Masalan: 7123456789:AAH…" error={err || undefined}>
            <TextInput value={token} mono maxLength={120} placeholder="Tokenni shu yerga qo'ying" onChange={(v) => { setToken(v); setErr(''); }} />
          </Field>
          <Button block icon="check" disabled={!token.trim()} loading={busy === 'save'} onClick={save}>
            Saqlash
          </Button>
        </>
      )}
    </Card>
  );
}

