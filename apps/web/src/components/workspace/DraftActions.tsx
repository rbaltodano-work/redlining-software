// The "…" at the top right of a draft's page: rename it, move it to another project, or delete it. On the Table it comes
// up with the pointer on the page; on the chooser it is always there (owner, 2026-12-23). Move to Project opens a second
// menu beside the first, of the other projects. Delete asks first, in a dialog over the whole window (Modal.tsx). A project on the
// Shelf has the same menu on its pile, without the move (ProjectActions).
import { ChevronRight, Ellipsis, FolderInput, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { Project } from '../../model.ts';
import { Modal } from '../Modal.tsx';
import { plural, titleCase } from '../ui.tsx';

/** What a draft's menu does, for the draft it is given. */
export interface DraftActs {
  /** The projects it could move to: all but its own. */
  projects: Project[];
  /** Its project's only draft: the project goes with it. */
  only: boolean;
  onMove: (draftId: number, toProject: number) => void;
  onDelete: (draftId: number) => void;
}

/** The menu's exit (components.css settle-back, --t-popup). */
const LEAVE_MS = 180;
/** How long the pointer can be off Move to Project, on its way over to the projects, before they close (ms). */
const LINGER_MS = 220;

const options = (menu: HTMLElement | null) => [...(menu?.querySelectorAll<HTMLButtonElement>('.select-option') ?? [])];

/** ↑ ↓ Home End along a menu's options. */
function step(e: KeyboardEvent, menu: HTMLElement | null) {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault();
  const opts = options(menu);
  const n = opts.length;
  const i = opts.indexOf(document.activeElement as HTMLButtonElement);
  opts[e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : e.key === 'ArrowDown' ? (i + 1) % n : (i - 1 + n) % n]?.focus();
}

/** Keeps a menu where `at` puts it as the window changes or the row scrolls. */
function usePlace(menu: RefObject<HTMLElement | null>, at: (menu: HTMLElement) => { left: number; top: number } | null) {
  const [spot, setSpot] = useState<{ left: number; top: number } | null>(null);
  const work = useRef(at);
  work.current = at;
  useLayoutEffect(() => {
    const place = () => {
      const to = menu.current && work.current(menu.current);
      if (to) setSpot(to);
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [menu]);
  return spot ?? { left: -9999, top: 0 };
}

export function DraftActions({
  draftId,
  name,
  writing,
  onRename,
  projects,
  only,
  onMove,
  onDelete,
}: DraftActs & {
  draftId: number;
  name: string;
  /** The next draft is being written from it, and goes with it. */
  writing: boolean;
  /** Starts typing over its name, where that is. */
  onRename: () => void;
}) {
  return (
    <More
      name={name}
      loses={only ? 'It’s the only draft here, so the project goes too.' : writing ? 'The draft being written from it goes too.' : 'Its comments and review progress go too.'}
      move={{ projects, only, onMove: (to) => onMove(draftId, to) }}
      onRename={onRename}
      onDelete={() => onDelete(draftId)}
    />
  );
}

/** A project's "…", on its pile on the Shelf: rename it, or delete it with everything in it. */
export function ProjectActions({ project, name, onRename, onDelete }: { project: Project; name: string; onRename: () => void; onDelete: () => void }) {
  const n = project.drafts.length;
  const drafts = n === 1 ? 'Its draft' : `Its ${plural(n, 'draft')}`;
  const loses = project.inProgress?.length
    ? `${drafts} and what is being written go too, with all comments and review progress.`
    : `${drafts} ${n === 1 ? 'goes' : 'go'} too, with all comments and review progress.`;
  return <More name={name} loses={loses} onRename={onRename} onDelete={onDelete} />;
}

/** Where a draft can go: a project's menu has none. */
interface Move {
  projects: Project[];
  only: boolean;
  onMove: (toProject: number) => void;
}

/** The "…" and its menu. */
function More({
  name,
  loses,
  move,
  onRename,
  onDelete,
}: {
  name: string;
  /** What goes with it, said before it is deleted. */
  loses: string;
  move?: Move;
  onRename: () => void;
  onDelete: () => void;
}) {
  const does = move ? 'Rename, move or delete' : 'Rename or delete';
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function close(refocus: boolean) {
    if (!open || leaving) return;
    setLeaving(true);
    timer.current = window.setTimeout(() => {
      setOpen(false);
      setLeaving(false);
    }, LEAVE_MS);
    if (refocus) trigger.current?.focus({ preventScroll: true });
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="icon-btn draft-more"
        aria-label={`${does} ${name}`}
        title={does}
        aria-haspopup="menu"
        aria-expanded={open && !leaving}
        onClick={() => {
          if (open) return close(false);
          setOpen(true);
        }}
      >
        <Ellipsis size={16} strokeWidth={1.7} aria-hidden="true" />
      </button>
      {open && (
        <Menu
          anchor={trigger}
          name={name}
          leaving={leaving}
          move={
            move && {
              ...move,
              onMove: (to) => {
                close(false);
                move.onMove(to);
              },
            }
          }
          onClose={close}
          onRename={() => {
            close(false);
            onRename();
          }}
          onDelete={() => {
            close(false);
            setAsking(true);
          }}
        />
      )}
      {asking && (
        <Modal title={move ? 'Delete Draft' : 'Delete Project'} about={name} back={trigger} onClose={() => setAsking(false)}>
          <p>{loses} This can’t be undone.</p>
          <div className="modal-foot">
            {/* Keep has the focus, so a second Enter doesn't delete. */}
            <button type="button" className="btn" data-autofocus="" onClick={() => setAsking(false)}>
              Keep
            </button>
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                setAsking(false);
                onDelete();
              }}
            >
              Delete
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

function Menu({
  anchor,
  name,
  leaving,
  move,
  onClose,
  onRename,
  onDelete,
}: {
  anchor: RefObject<HTMLButtonElement | null>;
  name: string;
  leaving: boolean;
  move?: Move;
  onClose: (refocus: boolean) => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mover = useRef<HTMLButtonElement>(null);
  // The projects, open beside Move to Project; with the keys, the first of them takes the focus.
  const [moving, setMoving] = useState<{ keyed: boolean } | null>(null);
  const linger = useRef(0);
  const stay = () => window.clearTimeout(linger.current);
  useEffect(() => stay, []);

  // Under the button, right edges lined up, kept inside the window; over it where there is no room below.
  const spot = usePlace(ref, (m) => {
    const a = anchor.current?.getBoundingClientRect();
    if (!a) return null;
    const below = a.bottom + 6;
    return {
      left: Math.max(8, Math.min(a.right, window.innerWidth - 8) - m.offsetWidth),
      top: below + m.offsetHeight > window.innerHeight - 8 ? Math.max(8, a.top - 6 - m.offsetHeight) : below,
    };
  });

  // The first option to start with.
  useEffect(() => options(ref.current)[0]?.focus({ preventScroll: true }), []);

  // A press outside closes it (one on the button toggles it, there), and so does Escape, before App takes it as Back:
  // from the projects, a step at a time.
  useEffect(() => {
    if (leaving) return;
    const down = (e: PointerEvent) => {
      const t = e.target as Element;
      if (t.closest('.draft-acts') || anchor.current?.contains(t)) return;
      onClose(false);
    };
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      if (moving) closeProjects();
      else onClose(true);
    };
    document.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', esc, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', esc, true);
    };
  });

  function closeProjects() {
    setMoving(null);
    mover.current?.focus({ preventScroll: true });
  }
  /** Pointed at: the option is the one in focus, and the projects close if it isn't theirs (once the pointer has had time
   * to get to them). */
  const point = (el: HTMLElement) => {
    stay();
    if (!moving) return el.focus({ preventScroll: true });
    linger.current = window.setTimeout(() => {
      setMoving(null);
      el.focus({ preventScroll: true });
    }, LINGER_MS);
  };

  const elsewhere = !!move?.projects.length;
  return createPortal(
    <div
      ref={ref}
      className={['select-menu draft-acts', leaving && 'leaving'].filter(Boolean).join(' ')}
      role="menu"
      aria-label={name}
      style={spot}
      onKeyDown={(e) => {
        // The page's own keys (← and → between drafts, R T C W) are not for a menu.
        e.stopPropagation();
        if (e.key === 'Tab') return onClose(false);
        if (e.key === 'ArrowRight' && document.activeElement === mover.current && elsewhere) {
          e.preventDefault();
          return setMoving({ keyed: true });
        }
        step(e, ref.current);
      }}
    >
      <button type="button" role="menuitem" className="select-option" onPointerEnter={(e) => point(e.currentTarget)} onClick={onRename}>
        <span className="select-option-icon">
          <Pencil aria-hidden="true" />
        </span>
        <span className="select-option-text">Rename</span>
      </button>
      {move && (
        <button
          ref={mover}
          type="button"
          role="menuitem"
          className={moving ? 'select-option active' : 'select-option'}
          aria-haspopup="menu"
          aria-expanded={!!moving}
          aria-disabled={elsewhere ? undefined : true}
          onPointerEnter={(e) => {
            stay();
            if (!moving) e.currentTarget.focus({ preventScroll: true });
            if (elsewhere && !moving && e.pointerType === 'mouse') setMoving({ keyed: false });
          }}
          // A click with no pointer (Enter or Space) has no detail.
          onClick={(e) => elsewhere && setMoving({ keyed: e.detail === 0 })}
        >
          <span className="select-option-icon">
            <FolderInput aria-hidden="true" />
          </span>
          <span className="select-option-text">
            Move to Project
            {!elsewhere && <span className="select-option-note">There’s no other project yet</span>}
          </span>
          {elsewhere && <ChevronRight className="draft-acts-more" size={16} strokeWidth={1.7} aria-hidden="true" />}
        </button>
      )}
      <button
        type="button"
        role="menuitem"
        className="select-option action danger"
        onPointerEnter={(e) => point(e.currentTarget)}
        onClick={onDelete}
      >
        <span className="select-option-icon">
          <Trash2 aria-hidden="true" />
        </span>
        <span className="select-option-text">Delete</span>
      </button>
      {move && moving && (
        <Projects beside={mover} keyed={moving.keyed} leaving={leaving} projects={move.projects} only={move.only} onStay={stay} onBack={closeProjects} onClose={() => onClose(false)} onPick={move.onMove} />
      )}
    </div>,
    document.body,
  );
}

/** The projects a draft can move to, beside the option that opened them. */
function Projects({
  beside,
  keyed,
  leaving,
  projects,
  only,
  onStay,
  onBack,
  onClose,
  onPick,
}: {
  beside: RefObject<HTMLButtonElement | null>;
  keyed: boolean;
  leaving: boolean;
  projects: Project[];
  only: boolean;
  /** The pointer has got here. */
  onStay: () => void;
  onBack: () => void;
  onClose: () => void;
  onPick: (project: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // To the right of the first menu, else to its left; on a phone, with room at neither side, under the option.
  const spot = usePlace(ref, (m) => {
    const a = beside.current?.getBoundingClientRect();
    if (!a) return null;
    const w = m.offsetWidth;
    const right = a.right + 8;
    const left = a.left - 8 - w;
    const room = right + w <= window.innerWidth - 8 || left >= 8;
    const top = room ? a.top - 7 : a.bottom + 4;
    return {
      left: right + w <= window.innerWidth - 8 ? right : left >= 8 ? left : Math.max(8, window.innerWidth - w - 8),
      top: Math.max(8, Math.min(top, window.innerHeight - m.offsetHeight - 8)),
    };
  });
  useEffect(() => {
    if (keyed) options(ref.current)[0]?.focus({ preventScroll: true });
  }, [keyed]);
  return createPortal(
    <div
      ref={ref}
      className={['select-menu draft-acts draft-projects', leaving && 'leaving'].filter(Boolean).join(' ')}
      role="menu"
      aria-label="Move to project"
      style={spot}
      onPointerEnter={onStay}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onBack();
        } else if (e.key === 'Tab') onClose();
        else step(e, ref.current);
      }}
    >
      {only && <span className="select-menu-head">It’s the only draft here, so this project goes once it moves.</span>}
      {projects.map((p) => (
        <button key={p.id} type="button" role="menuitem" className="select-option" onPointerEnter={(e) => e.currentTarget.focus({ preventScroll: true })} onClick={() => onPick(p.id)}>
          <span className="select-option-text">{titleCase(p.name) || 'New Project'}</span>
          {/* Two can share a name. */}
          <span className="select-option-meta">{plural(p.drafts.length, 'draft')}</span>
        </button>
      ))}
    </div>,
    document.body,
  );
}
