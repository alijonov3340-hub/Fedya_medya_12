import { type ButtonHTMLAttributes, type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatSum } from '../../shared/shop';
import type { Lang } from '../../shared/types';
import { useNav } from '../lib/router';
import { goBack, haptic, inTelegram, useBackHandler } from '../lib/telegram';
import { useStore } from '../store';
import { Icon, type IconName } from './Icons';

/* ---------------- tugmalar ---------------- */

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'outline' | 'danger' | 'gold';
  size?: 'lg' | 'md' | 'sm';
  block?: boolean;
  loading?: boolean;
  icon?: IconName;
};

export function Button({ variant = 'primary', size = 'lg', block, loading, icon, children, className = '', disabled, onClick, ...rest }: BtnProps) {
  return (
    <button
      type="button"
      className={`btn btn--${variant} btn--${size} ${block ? 'btn--block' : ''} ${loading ? 'is-loading' : ''} ${className}`}
      disabled={disabled || loading}
      onClick={(e) => {
        haptic.tap();
        onClick?.(e);
      }}
      {...rest}
    >
      {loading ? <Spinner /> : icon ? <Icon name={icon} size={size === 'sm' ? 17 : 20} /> : null}
      {children != null && <span className="btn-label">{children}</span>}
    </button>
  );
}

export function IconButton({ icon, label, onClick, className = '', fill, badge, size = 22 }: { icon: IconName; label: string; onClick: () => void; className?: string; fill?: boolean; badge?: number; size?: number }) {
  return (
    <button
      type="button"
      className={`icon-btn ${className}`}
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        haptic.tap();
        onClick();
      }}
    >
      <Icon name={icon} fill={fill} size={size} />
      {!!badge && <span className="icon-badge">{badge > 99 ? '99+' : badge}</span>}
    </button>
  );
}

export const Spinner = ({ size = 20 }: { size?: number }) => <span className="spinner" style={{ width: size, height: size }} aria-hidden="true" />;

export function Chip({ active, onClick, children, icon, removable }: { active?: boolean; onClick: () => void; children: ReactNode; icon?: ReactNode; removable?: boolean }) {
  return (
    <button
      type="button"
      className={`chip ${active ? 'is-active' : ''}`}
      onClick={() => {
        haptic.select();
        onClick();
      }}
    >
      {icon}
      <span>{children}</span>
      {removable && <Icon name="x" size={14} stroke={2.2} />}
    </button>
  );
}

export function Stepper({ value, onChange, min = 0, max = 99, size = 'md' }: { value: number; onChange: (v: number) => void; min?: number; max?: number; size?: 'md' | 'lg' }) {
  const set = (v: number) => {
    haptic.select();
    onChange(Math.max(min, Math.min(max, v)));
  };
  return (
    <div className={`stepper stepper--${size}`} onClick={(e) => e.stopPropagation()}>
      <button type="button" aria-label="−" onClick={() => set(value - 1)} disabled={value <= min}>
        <Icon name={value <= 1 && min === 0 ? 'trash' : 'minus'} size={size === 'lg' ? 20 : 17} />
      </button>
      <span className="stepper-val" key={value}>{value}</span>
      <button type="button" aria-label="+" onClick={() => set(value + 1)} disabled={value >= max}>
        <Icon name="plus" size={size === 'lg' ? 20 : 17} />
      </button>
    </div>
  );
}

export function Price({ price, old, lang, size = 'md' }: { price: number; old?: number | null; lang: Lang; size?: 'sm' | 'md' | 'lg' }) {
  const sale = !!old && old > price;
  return (
    <span className={`price price--${size}`}>
      <b className={sale ? 'is-sale' : ''}>{formatSum(price, lang)}</b>
      {sale && <s>{formatSum(old!, lang)}</s>}
    </span>
  );
}

export const discountPct = (price: number, old?: number | null) => (old && old > price ? Math.round((1 - price / old) * 100) : 0);

/* ---------------- bo'sh holat, yuklanish ---------------- */

export function Empty({ icon, title, text, action }: { icon: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} size={34} stroke={1.5} />
      </div>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export const Skeleton = ({ className = '', style }: { className?: string; style?: CSSProperties }) => <div className={`skel ${className}`} style={style} />;

export function GridSkeleton({ n = 4 }: { n?: number }) {
  return (
    <div className="grid">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="pcard">
          <Skeleton className="skel-media" />
          <Skeleton className="skel-line" style={{ width: '45%', marginTop: 10 }} />
          <Skeleton className="skel-line" style={{ width: '80%' }} />
        </div>
      ))}
    </div>
  );
}

/* ---------------- sarlavhalar va ro'yxatlar ---------------- */

export function SectionHead({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <div className="section-head">
      <h2>{title}</h2>
      {action && onAction && (
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            haptic.tap();
            onAction();
          }}
        >
          {action}
          <Icon name="chevron" size={16} stroke={2} />
        </button>
      )}
    </div>
  );
}

export function ListItem({ icon, label, value, hint, onClick, badge, danger, accent, right }: {
  icon?: IconName; label: ReactNode; value?: ReactNode; hint?: ReactNode; onClick?: () => void; badge?: number; danger?: boolean; accent?: boolean; right?: ReactNode;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      className={`list-item ${danger ? 'is-danger' : ''} ${accent ? 'is-accent' : ''} ${onClick ? 'is-click' : ''}`}
      onClick={
        onClick
          ? () => {
              haptic.tap();
              onClick();
            }
          : undefined
      }
    >
      {icon && (
        <span className="list-icon">
          <Icon name={icon} size={20} />
        </span>
      )}
      <span className="list-main">
        <span className="list-label">{label}</span>
        {hint && <span className="list-hint">{hint}</span>}
      </span>
      {value != null && <span className="list-value">{value}</span>}
      {!!badge && <span className="count-badge">{badge}</span>}
      {right}
      {onClick && !right && <Icon name="chevron" size={18} className="list-chevron" />}
    </Tag>
  );
}

/** Ichki ekranlar sarlavhasi. Telegram ichida "orqaga" tugmasini Telegram o'zi ko'rsatadi. */
export function TopBar({ title, right, transparent }: { title?: ReactNode; right?: ReactNode; transparent?: boolean }) {
  return (
    <header className={`topbar ${transparent ? 'is-transparent' : ''}`}>
      {!inTelegram ? <IconButton icon="back" label="Back" onClick={goBack} className="topbar-back" /> : <span className="topbar-spacer" />}
      <div className="topbar-title">{title}</div>
      <div className="topbar-right">{right}</div>
    </header>
  );
}

/* ---------------- pastdan chiqadigan oyna ---------------- */

export function Sheet({ open, onClose, title, children, footer, className = '' }: {
  open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; footer?: ReactNode; className?: string;
}) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const [dy, setDy] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ y0: number; t0: number } | null>(null);

  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
      setDy(0);
      return;
    }
    if (!mounted) return;
    setClosing(true);
    const t = setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, 260);
    return () => clearTimeout(t);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useBackHandler(open ? onClose : null);

  if (!mounted) return null;
  const end = () => {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (!d) return;
    const v = dy / Math.max(1, Date.now() - d.t0);
    if (dy > 90 || (v > 0.5 && dy > 20)) onClose();
    else setDy(0);
  };
  return createPortal(
    <div className={`sheet-root ${closing ? 'is-closing' : ''}`}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className={`sheet ${className} ${dragging ? 'is-dragging' : ''}`} role="dialog" aria-modal="true" style={{ '--dy': `${dy}px` } as CSSProperties}>
        <div
          className="sheet-grab"
          onPointerDown={(e) => {
            if ((e.target as Element).closest('button')) return;
            (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
            drag.current = { y0: e.clientY, t0: Date.now() };
            setDragging(true);
          }}
          onPointerMove={(e) => drag.current && setDy(Math.max(0, e.clientY - drag.current.y0))}
          onPointerUp={end}
          onPointerCancel={end}
        >
          <span />
          {title != null && (
            <div className="sheet-head">
              <h3>{title}</h3>
              <IconButton icon="x" label="Close" onClick={onClose} className="sheet-close" size={20} />
            </div>
          )}
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** Tanlov ro'yxati (til, mavzu, viloyat va h.k.) */
export function OptionList<T extends string | number>({ options, value, onPick }: { options: { value: T; label: ReactNode; hint?: ReactNode }[]; value: T; onPick: (v: T) => void }) {
  return (
    <div className="option-list">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          className={`option ${o.value === value ? 'is-active' : ''}`}
          onClick={() => {
            haptic.select();
            onPick(o.value);
          }}
        >
          <span className="option-main">
            <span>{o.label}</span>
            {o.hint && <small>{o.hint}</small>}
          </span>
          <span className="option-check">{o.value === value && <Icon name="check" size={18} stroke={2.4} />}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------------- xabarnoma ---------------- */

export function ToastHost() {
  const toast = useStore((s) => s.toast);
  const [shown, setShown] = useState(toast);
  const [leaving, setLeaving] = useState(false);
  const nav = useNav();
  const where = `${nav.tab}:${nav.stack.map((e) => e.key).join(',')}`;
  const hide = () => {
    setLeaving(true);
    setTimeout(() => setShown(null), 260);
  };
  // Boshqa ekranga o'tilganda tugmali xabar (masalan, "Savatga o'tish") yopiladi
  const firstWhere = useRef(where);
  useEffect(() => {
    if (firstWhere.current === where) return;
    firstWhere.current = where;
    if (shown?.action) hide();
  }, [where]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!toast) return;
    setShown(toast);
    setLeaving(false);
    // Xato matni uzunroq bo'lsa, o'qib olishga ulgurish uchun ko'proq turadi
    const ms = toast.action ? 3600 : toast.kind === 'error' ? Math.min(7000, 2400 + toast.text.length * 35) : 2400;
    const t1 = setTimeout(() => setLeaving(true), ms);
    const t2 = setTimeout(() => setShown(null), ms + 300);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [toast]);
  if (!shown) return null;
  return (
    <div className={`toast toast--${shown.kind || 'ok'} ${leaving ? 'is-leaving' : ''}`} key={shown.id} role="status" onClick={hide}>
      <span className="toast-icon">
        <Icon name={shown.kind === 'error' ? 'alert' : 'check'} size={18} stroke={2.2} />
      </span>
      <span className="toast-text">{shown.text}</span>
      {shown.action && (
        <button
          type="button"
          className="toast-action"
          onClick={(e) => {
            e.stopPropagation();
            haptic.tap();
            setShown(null);
            shown.action!.run();
          }}
        >
          {shown.action.label}
        </button>
      )}
    </div>
  );
}
