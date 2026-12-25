import { useT } from '../i18n';
import { haptic } from '../lib/telegram';
import { useStore } from '../store';
import { Icon } from './Icons';

/** Saytdagi (Telegram'siz) buyurtma uchun: chekni bot orqali Telegram'da olish havolasi. */
export function tgReceiptLink(bot: string | undefined, start: string | undefined) {
  return bot && start ? `https://t.me/${bot}?start=${encodeURIComponent(start)}` : '';
}

/** "Chekni Telegram'da oling" kartasi — oddiy havola (brauzer uni bloklamaydi), yangi oynada ochiladi. */
export function TgReceiptCard({ start }: { start?: string }) {
  const t = useT();
  const bot = useStore((s) => s.catalog?.settings.bot.username);
  const link = tgReceiptLink(bot, start);
  if (!link) return null;
  return (
    <div className="tg-card">
      <span className="tg-card-icon" aria-hidden="true">
        <Icon name="send" size={22} />
      </span>
      <span className="tg-card-main">
        <b>{t.tg_receipt_title}</b>
        <small>{t.tg_receipt_text}</small>
      </span>
      <a className="btn btn--tg btn--md btn--block" href={link} target="_blank" rel="noopener noreferrer" onClick={() => haptic.tap()}>
        <Icon name="send" size={18} />
        <span className="btn-label">{t.tg_receipt_btn}</span>
      </a>
    </div>
  );
}
