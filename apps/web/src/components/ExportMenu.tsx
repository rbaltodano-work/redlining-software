// Review's Export button: a menu to download the comparison as a PDF or a Word document with tracked changes, to
// download the draft itself as a clean Word document, or to email the comparison. Read's button (DownloadDraft) has
// the clean one alone. The files are made in the browser (exportRedline.ts). What happened is said in a line under the
// button for a few seconds (the download's name, or that the email is waiting for its attachment).
import { Download, FileText, LoaderCircle, Mail, Share } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { downloadFile, emailFile, exportClean, exportFile, type ExportFormat } from '../exportRedline.ts';
import type { Draft, Run } from '../model.ts';

type Action = { send: 'download' | 'email'; format: ExportFormat } | { send: 'download'; format: 'clean' };
const key = (a: Action) => `${a.send}-${a.format}`;

interface Status {
  kind: 'ok' | 'err';
  text: string;
}

const STATUS_MS = 8000;
/** The menu's exit (components.css settle-back, --t-popup). */
const LEAVE_MS = 180;

export function ExportMenu({ run }: { run: Run }) {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!status) return;
    const t = setTimeout(() => setStatus(null), STATUS_MS);
    return () => clearTimeout(t);
  }, [status]);
  // A different comparison: whatever was said was about the last one.
  useEffect(() => setStatus(null), [run.id]);

  function close(refocus: boolean) {
    if (!open || leaving) return;
    setLeaving(true);
    setTimeout(() => {
      setOpen(false);
      setLeaving(false);
    }, LEAVE_MS);
    if (refocus) trigger.current?.focus();
  }

  async function act(a: Action) {
    if (busy) return;
    setBusy(key(a));
    setStatus(null);
    try {
      const file = a.format === 'clean' ? exportClean(run.revised) : await exportFile(run, a.format);
      if (a.send === 'download') {
        downloadFile(file);
        setStatus({ kind: 'ok', text: `Saved ${file.name} to your downloads.` });
      } else {
        const result = await emailFile(run, file);
        if (result === 'drafted') setStatus({ kind: 'ok', text: `Saved ${file.name} to your downloads. Attach it to the new email.` });
      }
      close(true);
    } catch (e) {
      console.error('Export failed', e);
      setStatus({ kind: 'err', text: 'The file couldn’t be made. Try again, or the other format.' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="export">
      <button
        ref={trigger}
        className={open && !leaving ? 'icon-btn export-trigger on' : 'icon-btn export-trigger'}
        aria-label="Export or email"
        aria-haspopup="menu"
        aria-expanded={open && !leaving}
        title="Export or email"
        onClick={() => (open ? close(false) : setOpen(true))}
      >
        <Share size={16} strokeWidth={1.7} aria-hidden="true" />
      </button>
      {open && <Menu anchor={trigger} leaving={leaving} busy={busy} onAct={act} onClose={close} />}
      <div className="export-status" role="status" aria-live="polite">
        {status && <span className={status.kind === 'err' ? 'export-status-text err' : 'export-status-text'}>{status.text}</span>}
      </div>
    </div>
  );
}

/** Read's button beside the draft's name: the draft as a clean Word document, there being nothing to compare. */
export function DownloadDraft({ draft }: { draft: Draft }) {
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    if (!status) return;
    const t = setTimeout(() => setStatus(null), STATUS_MS);
    return () => clearTimeout(t);
  }, [status]);
  function download() {
    try {
      const file = exportClean(draft);
      downloadFile(file);
      setStatus({ kind: 'ok', text: `Saved ${file.name} to your downloads.` });
    } catch (e) {
      console.error('Export failed', e);
      setStatus({ kind: 'err', text: 'The file couldn’t be made. Try again.' });
    }
  }
  return (
    <div className="export">
      <button className="icon-btn export-trigger" aria-label="Download as a clean Word document" title="Download as a clean Word document" onClick={download}>
        <Download size={16} strokeWidth={1.7} aria-hidden="true" />
      </button>
      <div className="export-status" role="status" aria-live="polite">
        {status && <span className={status.kind === 'err' ? 'export-status-text err' : 'export-status-text'}>{status.text}</span>}
      </div>
    </div>
  );
}

const ITEMS: { action: Action; label: string; note: string; icon: ReactNode }[] = [
  { action: { send: 'download', format: 'pdf' }, label: 'Download PDF', note: 'Changes marked in green and red', icon: <FileText aria-hidden="true" /> },
  {
    action: { send: 'download', format: 'docx' },
    label: 'Download Word document',
    note: 'Tracked changes to accept or reject, and comments',
    icon: <FileText aria-hidden="true" />,
  },
  { action: { send: 'download', format: 'clean' }, label: 'Download clean Word document', note: 'This draft and its comments, no changes marked', icon: <FileText aria-hidden="true" /> },
  { action: { send: 'email', format: 'pdf' }, label: 'Email PDF', note: 'Send it from your mail app', icon: <Mail aria-hidden="true" /> },
  { action: { send: 'email', format: 'docx' }, label: 'Email Word document', note: 'Send it, tracked changes and all', icon: <Mail aria-hidden="true" /> },
];

const EMAIL_FROM = ITEMS.findIndex((item) => item.action.send === 'email');

function Menu({
  anchor,
  leaving,
  busy,
  onAct,
  onClose,
}: {
  anchor: RefObject<HTMLButtonElement | null>;
  leaving: boolean;
  busy: string | null;
  onAct: (a: Action) => void;
  onClose: (refocus: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);

  // Under the button, left edges lined up, kept inside the window.
  useLayoutEffect(() => {
    const place = () => {
      const a = anchor.current?.getBoundingClientRect();
      const m = ref.current;
      if (!a || !m) return;
      const left = Math.min(Math.max(8, a.left), window.innerWidth - m.offsetWidth - 8);
      const below = a.bottom + 6;
      const top = below + m.offsetHeight > window.innerHeight - 8 ? Math.max(8, a.top - 6 - m.offsetHeight) : below;
      setAt({ left, top });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchor]);

  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('.select-option')?.focus({ preventScroll: true });
  }, []);

  // A press outside closes it (one on the button toggles it, there).
  useEffect(() => {
    if (leaving) return;
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (ref.current?.contains(t) || anchor.current?.contains(t)) return;
      onClose(false);
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [leaving, anchor, onClose]);

  // Escape closes it wherever the focus is, before Review takes it as "stack the drafts".
  useEffect(() => {
    if (leaving) return;
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      onClose(true);
    };
    window.addEventListener('keydown', esc, true);
    return () => window.removeEventListener('keydown', esc, true);
  }, [leaving, onClose]);

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const opts = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('.select-option') ?? []);
      const i = opts.indexOf(document.activeElement as HTMLButtonElement);
      const n = opts.length;
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : e.key === 'ArrowDown' ? (i + 1) % n : (i - 1 + n) % n;
      opts[to]?.focus();
    } else if (e.key === 'Tab') {
      onClose(false);
    }
  }

  return createPortal(
    <div
      ref={ref}
      className={leaving ? 'select-menu export-menu leaving' : 'select-menu export-menu'}
      role="menu"
      aria-label="Export or email"
      aria-busy={busy !== null}
      style={at ? { left: at.left, top: at.top } : { left: -9999, top: 0 }}
      onKeyDown={onKey}
    >
      {ITEMS.map((item, i) => {
        const k = key(item.action);
        const working = busy === k;
        return (
          <button
            key={k}
            type="button"
            role="menuitem"
            // The email pair starts a new group, under a divider.
            className={i === EMAIL_FROM ? 'select-option action' : 'select-option'}
            aria-disabled={busy !== null && !working ? true : undefined}
            onPointerEnter={(e) => e.currentTarget.focus({ preventScroll: true })}
            onClick={() => onAct(item.action)}
          >
            <span className="select-option-icon">{working ? <LoaderCircle className="export-spin" aria-hidden="true" /> : item.icon}</span>
            <span className="select-option-text">
              {item.label}
              <span className="select-option-note">{working ? 'Making the file…' : item.note}</span>
            </span>
          </button>
        );
      })}
    </div>,
    document.body,
  );
}
