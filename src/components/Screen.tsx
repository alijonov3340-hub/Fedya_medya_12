import { forwardRef, type ReactNode, type UIEvent, useEffect, useImperativeHandle, useRef } from 'react';
import { type Tab, useNav } from '../lib/router';

/**
 * Har bir ekranning o'ralmasi: o'z aylantirish (scroll) maydoni va pastki tugmalar paneli.
 * Tab ekranida tab qayta bosilsa — tepaga qaytadi.
 */
export const Screen = forwardRef<HTMLDivElement | null, {
  children: ReactNode;
  bar?: ReactNode;
  tab?: Tab;
  className?: string;
  onScroll?: (e: UIEvent<HTMLDivElement>) => void;
}>(function Screen({ children, bar, tab, className = '', onScroll }, ref) {
  const scroller = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => scroller.current!, []);
  const nav = useNav();
  const tapKey = nav.tapKey;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (tab && nav.tab === tab) scroller.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [tapKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`screen ${tab ? 'has-tabbar' : ''} ${bar ? 'has-bar' : ''} ${className}`}>
      <div className="screen-scroll" ref={scroller} onScroll={onScroll}>
        {children}
      </div>
      {bar && <div className="action-bar">{bar}</div>}
    </div>
  );
});
