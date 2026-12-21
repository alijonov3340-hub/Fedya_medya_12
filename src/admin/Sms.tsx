/**
 * Admin: SMS xabarlar (Eskiz.uz) — hisobni ulash, qachon va qanday matn yuborilishi, sinov SMS, Eskiz shablonlari.
 * Parol faqat serverga yuboriladi va bu yerga qaytib kelmaydi.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatSum } from '../../shared/shop';
import { renderSms, SMS_DEFAULT_TEXT, SMS_VARS, smsHasVars, smsInfo, smsSafe } from '../../shared/sms';
import { Icon } from '../components/Icons';
import { Button, Spinner } from '../components/ui';
import { confirmDialog, copyText, haptic } from '../lib/telegram';
import { toast } from '../store';
import { adminError, adminGet, adminPost, loadAdmin, num, type SmsInfo, useAdmin } from './data';
import { Card, Field, Page, Segmented, same, SwitchRow, TextInput, useLeaveGuard } from './kit';
import { useAdminNav } from './nav';

interface EskizTemplate { id: string; text: string; status: string }
interface SmsStatus { balance: number | null; templates: EskizTemplate[] | null; error?: string }

const TPL_STATUS: Record<string, { text: string; kind: 'ok' | 'warn' | 'off' }> = {
  approved: { text: 'Tasdiqlangan', kind: 'ok' },
  active: { text: 'Tasdiqlangan', kind: 'ok' },
  moderation: { text: 'Tekshirilmoqda', kind: 'warn' },
  pending: { text: 'Tekshirilmoqda', kind: 'warn' },
  rejected: { text: 'Rad etilgan', kind: 'off' },
};
const tplStatus = (s: string) => TPL_STATUS[s.toLowerCase()] || { text: s || "Noma'lum", kind: 'off' as const };
const norm = (s: string) => smsSafe(s).toLowerCase().replace(/\s+/g, ' ').trim();

export function SmsPage() {
  const nav = useAdminNav();
  const data = useAdmin((s) => s.data)!;
  const info: SmsInfo = data.sms;
  const shop = data.settings;
  const init = useMemo(() => ({ enabled: info.enabled, trigger: info.trigger, template: info.template, from: info.from }), [info]);
  const [v, setV] = useState(init);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState('');
  const [status, setStatus] = useState<SmsStatus | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [phone, setPhone] = useState('');
  const [result, setResult] = useState<{ ok: boolean; title: string; text: string } | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => setV(init), [init]);

  const creds = !!(email.trim() || password);
  const dirty = !same(v, init) || creds;
  useLeaveGuard(dirty, nav.pop);

  const preview = renderSms(v.template, { dokon: shop.shopName, tel: shop.phone, raqam: 'AM-7K2PX', summa: formatSum(349000), ism: 'Aziz' });
  const meta = smsInfo(preview);
  const hasVars = smsHasVars(v.template);
  const noPhone = /\{tel\}/i.test(v.template) && !shop.phone.trim();
  const approved = status?.templates?.filter((t) => tplStatus(t.status).kind === 'ok') || [];
  const matches = approved.some((t) => norm(t.text) === norm(preview));

  const loadStatus = async () => {
    if (!info.connected) return setStatus(null);
    setStatusBusy(true);
    try {
      const r = await adminGet<SmsStatus & { ok: true }>('sms');
      setStatus({ balance: r.balance ?? null, templates: r.templates ?? null, error: r.error });
    } catch (e) {
      setStatus({ balance: null, templates: null, error: adminError(e) });
    } finally {
      setStatusBusy(false);
    }
  };
  useEffect(() => {
    void loadStatus();
  }, [info.connected]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (extra: Record<string, unknown> = {}, key = 'save', done = 'Saqlandi') => {
    setBusy(key);
    try {
      await adminPost(
        'sms.save',
        { ...v, ...(creds ? { email: email.trim() || info.email, password } : {}), ...extra },
        40000,
      );
      setEmail('');
      setPassword('');
      await loadAdmin();
      haptic.success();
      toast(key === 'save' && creds ? "Eskiz ulandi — login va parol to'g'ri" : done);
      return true;
    } catch (e) {
      haptic.error();
      toast(adminError(e), { kind: 'error' });
      return false;
    } finally {
      setBusy('');
    }
  };

  const insert = (key: string) => {
    const el = area.current;
    const token = `{${key}}`;
    const t = v.template;
    const at = el && document.activeElement === el ? el.selectionStart : t.length;
    const next = t.slice(0, at) + token + t.slice(at);
    setV({ ...v, template: next.slice(0, 600) });
    haptic.select();
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(at + token.length, at + token.length);
    });
  };

  const sendTest = async (kind: 'template' | 'eskiz') => {
    setBusy(`test-${kind}`);
    setResult(null);
    try {
      const r = await adminPost<{ text: string }>('sms.test', { phone, kind, template: v.template }, 40000);
      haptic.success();
      setResult({ ok: true, title: 'SMS yuborildi', text: `Matn: «${r.text}». Telefoningizga kelganini tekshiring (1–2 daqiqa).` });
    } catch (e) {
      haptic.error();
      setResult({ ok: false, title: 'SMS yuborilmadi', text: adminError(e) });
    } finally {
      setBusy('');
    }
  };

  const submitTemplate = async () => {
    setBusy('tpl');
    try {
      const r = await adminPost<{ message: string }>('sms.template', { text: preview }, 40000);
      haptic.success();
      toast(r.message ? `Eskiz: ${r.message}` : "Shablon Eskiz'ga yuborildi");
      void loadStatus();
    } catch (e) {
      haptic.error();
      toast(adminError(e), { kind: 'error' });
    } finally {
      setBusy('');
    }
  };

  const tag = !info.connected
    ? { text: 'Ulanmagan', kind: 'off' }
    : status?.error
      ? { text: 'Xatolik', kind: 'warn' }
      : info.enabled
        ? { text: 'Yoqilgan', kind: 'ok' }
        : { text: "O'chirilgan", kind: 'off' };

  return (
    <Page
      title="SMS xabarlar"
      bar={
        <Button block loading={busy === 'save'} disabled={!dirty || !!busy} onClick={() => void save()}>
          {creds ? 'Tekshirish va saqlash' : 'Saqlash'}
        </Button>
      }
    >
      <p className="adm-note-line">
        Buyurtma qabul qilinganda mijozning telefoniga SMS boradi. SMS <b>Eskiz.uz</b> orqali yuboriladi — hisob va balans sizniki bo'ladi.
      </p>

      <Card
        title="Holati"
        aside={
          <span className="adm-head-aside">
            {info.connected && (
              <button type="button" className="adm-icon-btn" aria-label="Yangilash" disabled={statusBusy} onClick={() => void loadStatus()}>
                {statusBusy ? <Spinner size={16} /> : <Icon name="refresh" size={17} />}
              </button>
            )}
            <span className={`adm-tag is-${tag.kind}`}>{tag.text}</span>
          </span>
        }
      >
        {info.connected ? (
          <>
            <div className="adm-kv">
              <Icon name="user" size={19} />
              <span>
                <b className="adm-break">{info.email}</b>
                <small>Eskiz hisobi{info.fromEnv ? ' · Vercel sozlamalarida' : ''}</small>
              </span>
            </div>
            <div className="adm-kv">
              <Icon name="wallet" size={19} />
              <span>
                <b>{status ? (status.balance == null ? '—' : num(status.balance)) : '…'}</b>
                <small>Eskiz hisobidagi balans</small>
              </span>
            </div>
            <div className="adm-kv">
              <Icon name="send" size={19} />
              <span>
                <b>{info.from || '4546'}</b>
                <small>Jo'natuvchi nomi (SMS kimdan kelgani)</small>
              </span>
            </div>
            {status?.error && (
              <p className="adm-callout is-warn">
                <Icon name="alert" size={18} />
                <span>{status.error}</span>
              </p>
            )}
          </>
        ) : (
          <ol className="adm-steps">
            <li>
              <b>my.eskiz.uz</b> saytida ro'yxatdan o'ting.
            </li>
            <li>
              Eskiz bilan shartnoma tuzing va balansni to'ldiring — SMS pullik. Shartnomagacha (test rejimida) faqat «Bu Eskiz dan test» matni yuboriladi.
            </li>
            <li>
              Eskiz kabinetidagi <b>SMS shablonlar</b> bo'limida pastdagi «SMS matni»ni yuboring va tasdiqlanishini kuting — Eskiz faqat tasdiqlangan matnni yuboradi.
            </li>
            <li>
              Eskiz email va parolingizni pastdagi «Eskiz hisobi» bo'limiga kiriting va «Tekshirish va saqlash» ni bosing.
            </li>
          </ol>
        )}
      </Card>

      <Card title="Yuborish">
        <SwitchRow
          label="SMS yuborishni yoqish"
          hint={info.connected || creds ? 'Har bir buyurtma uchun bitta SMS' : 'Avval Eskiz hisobini ulang'}
          checked={v.enabled}
          disabled={!info.connected && !creds}
          onChange={(enabled) => setV({ ...v, enabled })}
        />
        <Field label="Qachon yuboriladi">
          <Segmented
            options={[
              { value: 'confirmed', label: 'Admin qabul qilganda' },
              { value: 'new', label: 'Buyurtma berilganda' },
            ]}
            value={v.trigger}
            onChange={(trigger) =>
              setV({
                ...v,
                trigger,
                // matn o'zgartirilmagan bo'lsa — yangi holatga mos odatiy matn
                template: v.template === SMS_DEFAULT_TEXT[v.trigger] ? SMS_DEFAULT_TEXT[trigger] : v.template,
              })
            }
          />
        </Field>
        <p className="adm-hint">
          {v.trigger === 'confirmed'
            ? "Siz (yoki boshqa admin) buyurtmani «Qabul qilish» tugmasi bilan tasdiqlaganda mijozga SMS boradi."
            : "Mijoz buyurtma berishi bilan (onlayn to'lovda — to'lovdan keyin) SMS boradi."}
        </p>
      </Card>

      <Card
        title="SMS matni"
        aside={
          v.template !== SMS_DEFAULT_TEXT[v.trigger] ? (
            <button type="button" className="adm-link" onClick={() => setV({ ...v, template: SMS_DEFAULT_TEXT[v.trigger] })}>
              <Icon name="refresh" size={15} />
              Asl matn
            </button>
          ) : undefined
        }
      >
        <textarea
          ref={area}
          className="input"
          rows={4}
          maxLength={600}
          value={v.template}
          placeholder={SMS_DEFAULT_TEXT[v.trigger]}
          onChange={(e) => setV({ ...v, template: e.target.value })}
        />
        <div className="adm-var-chips">
          {SMS_VARS.map((x) => (
            <button key={x.key} type="button" className="adm-var" onClick={() => insert(x.key)}>
              {`{${x.key}}`}
              <small>{x.label}</small>
            </button>
          ))}
        </div>

        <div className="adm-sms-preview">
          <span className="adm-sms-from">{info.from || '4546'}</span>
          <p>{preview || '—'}</p>
          <small>
            {meta.chars} belgi · {meta.parts} ta SMS{meta.unicode ? ' · kirill yoki maxsus belgi bor (1 SMS = 70 belgi)' : ''}
          </small>
        </div>

        {hasVars ? (
          <p className="adm-callout is-warn">
            <Icon name="alert" size={18} />
            <span>
              Matnda <b>{'{raqam}'}</b>, <b>{'{summa}'}</b> yoki <b>{'{ism}'}</b> bor — har bir mijozga matn har xil bo'ladi. Eskiz'da bunday shablon o'zgaruvchi joylari
              bilan tasdiqlanishi kerak, aks holda SMS yuborilmaydi. Eng oson yo'li — ularni olib tashlash.
            </span>
          </p>
        ) : (
          <p className="adm-hint">Eskiz'ga aynan shu matnni shablon sifatida yuboring (tasdiqlangach, SMS shu matnda boradi).</p>
        )}
        {noPhone && <p className="adm-hint adm-err">Do'kon telefoni sozlanmagan — «Sozlamalar» bo'limida kiriting yoki matndan {'{tel}'} ni olib tashlang.</p>}
        {info.connected && status?.templates && !hasVars && (
          <p className={`adm-match ${matches ? 'is-ok' : ''}`}>
            <Icon name={matches ? 'check' : 'info'} size={16} stroke={matches ? 2.6 : 1.8} />
            {matches ? "Bu matn Eskiz'da tasdiqlangan" : "Tasdiqlangan shablonlar orasida aynan shu matn topilmadi"}
          </p>
        )}
        <div className="adm-row-2">
          <Button
            size="md"
            variant="secondary"
            icon="copy"
            onClick={async () => {
              if (await copyText(preview)) toast('Matn nusxalandi');
            }}
          >
            Nusxalash
          </Button>
          {info.connected && (
            <Button size="md" variant="secondary" icon="send" loading={busy === 'tpl'} disabled={hasVars || !!busy} onClick={() => void submitTemplate()}>
              Eskiz'ga yuborish
            </Button>
          )}
        </div>
      </Card>

      <Card title="Eskiz hisobi">
        <Field label="Email" hint={info.connected && !info.fromEnv ? `Hozir: ${info.email}` : 'my.eskiz.uz dagi email'}>
          <TextInput value={email} type="email" maxLength={120} placeholder={info.email || 'email@example.com'} onChange={setEmail} />
        </Field>
        <Field label="Parol yoki API kaliti" hint="Eskiz kabinetidagi parol (yoki «API» bo'limidagi maxfiy kalit). Saqlangach, bu yerda ko'rinmaydi.">
          <input
            className="input"
            type="password"
            value={password}
            maxLength={200}
            autoComplete="new-password"
            placeholder={info.connected && !info.fromEnv ? '•••••••• (saqlangan)' : 'Parol'}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <Field label="Jo'natuvchi nomi" hint="Odatda 4546. Eskiz'dan o'z nomingizni (masalan, do'kon nomi) olgan bo'lsangiz — shuni yozing.">
          <TextInput value={v.from} maxLength={11} placeholder="4546" onChange={(from) => setV({ ...v, from: from.replace(/[^\w .-]/g, '') })} />
        </Field>
        {info.connected && !info.fromEnv && (
          <button
            type="button"
            className="adm-delete-link"
            disabled={!!busy}
            onClick={async () => {
              if (await confirmDialog("Eskiz hisobi uzilsinmi? SMS yuborish to'xtaydi.", 'Uzish', true)) {
                await save({ clear: true, enabled: false, email: '', password: '' }, 'clear', 'Eskiz hisobi uzildi');
              }
            }}
          >
            {busy === 'clear' ? <Spinner size={16} /> : <Icon name="trash" size={18} />}
            Hisobni uzish
          </button>
        )}
      </Card>

      {info.connected && (
        <Card title="Sinov SMS">
          <Field label="Telefon raqam" hint="O'zingizning raqamingizni yozing">
            <TextInput value={phone} type="tel" inputMode="tel" maxLength={20} placeholder="+998 90 123 45 67" onChange={setPhone} />
          </Field>
          <div className="adm-row-2">
            <Button size="md" icon="send" loading={busy === 'test-template'} disabled={!phone.trim() || !!busy} onClick={() => void sendTest('template')}>
              Shu matn bilan
            </Button>
            <Button size="md" variant="secondary" loading={busy === 'test-eskiz'} disabled={!phone.trim() || !!busy} onClick={() => void sendTest('eskiz')}>
              Eskiz test matni
            </Button>
          </div>
          <p className="adm-hint">«Eskiz test matni» — shartnoma tuzilmagan (test) hisobda ham ishlaydi: login va parol to'g'riligini tekshiradi.</p>
          {result && (
            <p className={`adm-callout ${result.ok ? 'is-ok' : 'is-warn'}`} role="status">
              <Icon name={result.ok ? 'check' : 'alert'} size={18} />
              <span>
                <b>{result.title}.</b> {result.text}
              </span>
            </p>
          )}
        </Card>
      )}

      {info.connected && (
        <Card title="Eskiz'dagi shablonlar" aside={status?.templates ? <span className="adm-muted">{status.templates.length} ta</span> : undefined}>
          {!status ? (
            <div className="adm-loading adm-loading--sm"><Spinner size={22} /></div>
          ) : !status.templates ? (
            <p className="adm-hint">Shablonlar ro'yxatini olib bo'lmadi.</p>
          ) : !status.templates.length ? (
            <p className="adm-hint">Hali shablon yo'q. Yuqoridagi «Eskiz'ga yuborish» tugmasi bilan matnni moderatsiyaga yuboring.</p>
          ) : (
            <ul className="adm-tpls">
              {status.templates.map((t, i) => {
                const st = tplStatus(t.status);
                return (
                  <li key={t.id || i}>
                    <span className={`adm-tag is-${st.kind}`}>{st.text}</span>
                    <p>{t.text}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}
    </Page>
  );
}
