import { useEffect, useRef, type ReactNode } from 'react';
import { lockScroll } from '../engine/input';
import { isBack } from '../engine/remote';

interface DialogProps {
  label: string;
  onClose: () => void;
  className: string;
  children: ReactNode;
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Modal shell: Escape or a remote’s Back button, focus trap, focus return, scroll lock and an inert page behind it. */
export function Dialog({ label, onClose, className, children }: DialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const previous = document.activeElement as HTMLElement | null;
    const page = document.getElementById('page');
    const unlock = lockScroll();
    page?.setAttribute('inert', '');
    const first = el.querySelector<HTMLElement>('[data-autofocus]') ?? el.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus({ preventScroll: true });

    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || isBack(e)) {
        e.preventDefault();
        close.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => n.offsetParent !== null);
      if (!items.length) return;
      const start = items[0];
      const end = items[items.length - 1];
      const at = document.activeElement;
      if (e.shiftKey && (at === start || !el.contains(at))) {
        e.preventDefault();
        end.focus();
      } else if (!e.shiftKey && (at === end || !el.contains(at))) {
        e.preventDefault();
        start.focus();
      }
    };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      page?.removeAttribute('inert');
      unlock();
      previous?.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div className={`dialog ${className}`} ref={ref} role="dialog" aria-modal="true" aria-label={label}>
      <div className="scrim" onClick={onClose} />
      {children}
    </div>
  );
}
