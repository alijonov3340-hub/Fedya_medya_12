import { useEffect } from 'react';
import { Screen } from '../components/Screen';
import { TgReceiptCard } from '../components/TgReceipt';
import { Button } from '../components/ui';
import { useT } from '../i18n';
import { navigate } from '../lib/router';
import { haptic, inTelegram } from '../lib/telegram';

/** tg — saytdagi buyurtma uchun chekni Telegram'da olish kodi (Telegram ichida bo'lmaydi) */
export function Success({ id, paid, tg }: { id: string; paid?: boolean; tg?: string }) {
  const t = useT();
  useEffect(() => {
    haptic.success();
  }, []);
  return (
    <Screen
      className="success"
      bar={
        <div className="bar-col">
          <Button block onClick={() => navigate.replace({ name: 'order', id })}>
            {t.track}
          </Button>
          <Button block variant="ghost" onClick={() => navigate.tab('home')}>
            {t.continue_shopping}
          </Button>
        </div>
      }
    >
      <div className="success-hero">
        <div className="success-mark" aria-hidden="true">
          <svg viewBox="0 0 52 52">
            <circle cx="26" cy="26" r="24" />
            <path d="M15 27.5 22.5 35 37.5 19" />
          </svg>
        </div>
        <h1>{t.success_title}</h1>
        <p>{paid ? t.success_paid : t.success_text}</p>
        <div className="order-no">
          <span>{t.order_no}</span>
          <b>#{id}</b>
        </div>
        <p className="hint">{inTelegram ? t.success_bot : t.success_track}</p>
      </div>
      {!inTelegram && <TgReceiptCard start={tg} />}
    </Screen>
  );
}
