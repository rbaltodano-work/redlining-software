// A phone's menu from the bottom bar (owner, 2026-12-22): a button at the bar's left, across from the lens's next
// step, that opens a list as a menu rising from it. Read's clauses and Compare's changes. Picking from it goes there
// and closes it (the list's own buttons call `close`); so does a press outside it, or Escape.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { formatCount } from './ui.tsx';

export function BarMenu({
  icon,
  label,
  count,
  head,
  className,
  children,
}: {
  icon: ReactNode;
  label: string;
  count: number;
  /** A line at the top of the menu (Compare's progress through the changes). */
  head?: ReactNode;
  className?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; bottom: number } | null>(null);

  const close = (refocus = false) => {
    if (!open || leaving) return;
    setLeaving(true);
    if (refocus) button.current?.focus({ preventScroll: true });
  };

  // Gone once its way out has played (or at once where motion is off and nothing plays).
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => (setOpen(false), setLeaving(false)), 400);
    return () => clearTimeout(t);
  }, [leaving]);

  // Above the button, left edges lined up; the item last gone to (or the first) has the focus, in view.
  useLayoutEffect(() => {
    if (!open) return;
    const a = button.current?.getBoundingClientRect();
    if (a) setAt({ left: Math.max(8, a.left), bottom: window.innerHeight - a.top + 8 });
    const items = menu.current?.querySelector<HTMLElement>('.bar-menu-items');
    const on = items?.querySelector<HTMLButtonElement>('[aria-current="true"], .on') ?? items?.querySelector<HTMLButtonElement>('button');
    on?.focus({ preventScroll: true });
    on?.scrollIntoView({ block: 'center' });
  }, [open]);

  useEffect(() => {
    if (!open || leaving) return;
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (menu.current?.contains(t) || button.current?.contains(t)) return;
      close();
    };
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      close(true);
    };
    document.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', esc, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', esc, true);
    };
  });

  // ↑ ↓ Home End move between the list's buttons that can be pressed (a folded section's are inert).
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const opts = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('.bar-menu-items button') ?? []).filter((b) => !b.closest('[inert]'));
    const i = opts.indexOf(document.activeElement as HTMLButtonElement);
    const n = opts.length;
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : e.key === 'ArrowDown' ? (i + 1) % n : (i - 1 + n) % n;
    opts[to]?.focus();
  }

  return (
    <>
      <button
        ref={button}
        className="btn bar-menu-btn"
        aria-haspopup="menu"
        aria-expanded={open && !leaving}
        onClick={() => (open ? close() : (setLeaving(false), setOpen(true)))}
      >
        {icon}
        {label}
        <span className="bar-menu-count">{formatCount(count)}</span>
      </button>
      {open &&
        createPortal(
          <div
            ref={menu}
            className={['select-menu bar-menu', className, leaving && 'leaving'].filter(Boolean).join(' ')}
            role="dialog"
            aria-label={label}
            style={at ? { left: at.left, bottom: at.bottom } : { left: -9999, bottom: 0 }}
            onKeyDown={onKey}
          >
            {head && <div className="bar-menu-head">{head}</div>}
            <div className="bar-menu-items">{children(() => close())}</div>
          </div>,
          document.body,
        )}
    </>
  );
}
