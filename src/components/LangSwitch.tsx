import { useEffect, useRef, useState } from 'react';
import { LANGS } from '../i18n';
import { useStore } from '../store';
import { haptic } from '../lib/telegram';
import { IconCheck } from './Icons';

export function LangSwitch() {
  const { lang, setLang } = useStore();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  const cur = LANGS.find((l) => l.id === lang)!;
  return (
    <div className="lang" ref={ref}>
      <button className="lang-btn" onClick={() => { haptic.tap(); setOpen((o) => !o); }}>
        {cur.id.toUpperCase()}
      </button>
      {open && (
        <div className="lang-menu">
          {LANGS.map((l) => (
            <button key={l.id} className={l.id === lang ? 'on' : ''} onClick={() => { haptic.select(); setLang(l.id); setOpen(false); }}>
              <span>{l.flag}</span>
              <span className="grow">{l.label}</span>
              {l.id === lang && <IconCheck size={18} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
