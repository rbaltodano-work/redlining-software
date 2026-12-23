// A full-screen dialog (design system §4 "Dialogs", as in Prodometer): a card in the middle of the window over a dimmed
// backdrop that covers everything. It settles in from slightly large and leaves the same way backwards. Esc, the close
// button and a press on the backdrop close it; focus goes in, stays in, and goes back to what opened it.
//
// It is on the page only while it is open (`{asking && <Modal …>}`), and always plays its exit: as it is removed, even
// along with what opened it, a copy of it takes its place, inert, leaves and removes itself.
import { X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, type ReactNode, type RefObject, type SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';
import { time } from '../motion.ts';

function playExit(backdrop: HTMLElement) {
  const ms = time('--t-popup');
  if (!ms) return;
  const copy = backdrop.cloneNode(true) as HTMLElement;
  copy.classList.add('leaving');
  copy.querySelector('.modal')?.classList.add('leaving');
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  // Once the dialog has really gone (React's development double mount runs the cleanup with it still there), and before
  // the next paint.
  queueMicrotask(() => {
    if (backdrop.isConnected) return;
    document.body.append(copy);
    // Up to its last frame, which is held: gone in time, whether or not the page is on show to animate.
    window.setTimeout(() => copy.remove(), ms + 40);
  });
}

/** What happens in the dialog is not for the page behind it: React would pass it on to what the dialog was opened from. */
const keep = (e: SyntheticEvent) => e.stopPropagation();

export function Modal({
  title,
  about,
  back,
  onClose,
  children,
}: {
  /** A verb and the thing: "Delete Draft". */
  title: string;
  /** What it acts on. */
  about: string;
  /** Takes the focus back, if it is still there. */
  back: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** Its text, and its buttons in a `.modal-foot`; `data-autofocus` on the one to start on. */
  children: ReactNode;
}) {
  const backdrop = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = useRef(onClose);
  close.current = onClose;

  useLayoutEffect(() => {
    const el = backdrop.current!;
    return () => playExit(el);
  }, []);

  useEffect(() => {
    const opener = back.current;
    (card.current?.querySelector<HTMLElement>('[data-autofocus]') ?? card.current)?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Before App takes it as Back.
        e.preventDefault();
        e.stopPropagation();
        close.current();
      } else if (e.key === 'Tab') {
        const stops = [...(card.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), a[href]') ?? [])];
        const at = stops.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [back]);

  return createPortal(
    <div
      ref={backdrop}
      className="modal-backdrop"
      onPointerDown={keep}
      onKeyDown={keep}
      onWheel={keep}
      onClick={(e) => {
        keep(e);
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={card} className="modal" role="alertdialog" aria-modal="true" aria-labelledby={`${id}t`} aria-describedby={`${id}d`} tabIndex={-1}>
        <div className="modal-head">
          <div>
            <h2 id={`${id}t`}>{title}</h2>
            <p className="modal-sub">{about}</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close" title="Close (Esc)">
            <X size={16} strokeWidth={1.7} aria-hidden="true" />
          </button>
        </div>
        <div className="modal-text" id={`${id}d`}>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
