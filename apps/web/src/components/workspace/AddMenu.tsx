// The strip's "Next draft": a small menu over its button with the ways a draft joins the project: a Word file
// received, the next draft written here from the one on the page, or (for trying things out) a made-up one. Escape or
// a press elsewhere closes it; arrows move between its items.
import { FlaskConical, PenLine, Upload } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface AddItem {
  label: string;
  note: string;
  icon: ReactNode;
  onSelect: () => void;
}

export const addIcons = {
  upload: <Upload aria-hidden="true" />,
  write: <PenLine aria-hidden="true" />,
  sample: <FlaskConical aria-hidden="true" />,
};

export function AddMenu({ anchor, items, onClose }: { anchor: HTMLElement; items: AddItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);

  // Above its button, right edges lined up; kept inside the window.
  useLayoutEffect(() => {
    const put = () => {
      const a = anchor.getBoundingClientRect();
      const m = ref.current;
      if (!m) return;
      const left = Math.min(Math.max(8, a.right - m.offsetWidth), window.innerWidth - m.offsetWidth - 8);
      setAt({ left, top: Math.max(8, a.top - m.offsetHeight - 8) });
    };
    put();
    window.addEventListener('resize', put);
    return () => window.removeEventListener('resize', put);
  }, [anchor]);

  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('.select-option')?.focus({ preventScroll: true });
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !anchor.contains(t)) onClose();
    };
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
      anchor.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', esc, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', esc, true);
    };
  }, [anchor, onClose]);

  function onKey(e: KeyboardEvent) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const opts = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('.select-option') ?? []);
    const i = opts.indexOf(document.activeElement as HTMLButtonElement);
    opts[(i + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length]?.focus();
  }

  return createPortal(
    <div ref={ref} className="select-menu ws-add-menu" role="menu" aria-label="Add the next draft" style={at ?? { left: -9999, top: 0 }} onKeyDown={onKey}>
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          className="select-option"
          onClick={() => {
            onClose();
            item.onSelect();
          }}
        >
          <span className="select-option-icon">{item.icon}</span>
          <span className="select-option-text">
            {item.label}
            <span className="select-option-note">{item.note}</span>
          </span>
        </button>
      ))}
    </div>,
    document.body,
  );
}
