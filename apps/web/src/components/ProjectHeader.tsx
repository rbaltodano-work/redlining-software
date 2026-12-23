// A project's two views, Home and Review. There is no tab bar: the sidebar opens Home, and Home's buttons open Review.
// The project's name, typed into in place (EditableName), is Home's heading.
import { useEffect, useRef } from 'react';
import { titleCase } from './ui.tsx';

export type ProjectTab = 'home' | 'review';

/**
 * The project's name, in Title Case, typed into in place: a click puts the caret in the heading itself, with no box
 * around it. Enter or leaving it saves (in Title Case); Escape puts it back. Empty, it reads "New Project".
 * The chooser names a draft with it too: `fallback` is then the name it goes back to when emptied.
 */
export function EditableName({
  name,
  onRename,
  label = 'Project name',
  fallback = '',
  onKeyLeave,
}: {
  name: string;
  onRename: (name: string) => void;
  label?: string;
  fallback?: string;
  /** Left with Enter or Escape, rather than by clicking away. */
  onKeyLeave?: () => void;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = titleCase(name);
  // The text is the element's own while it's typed into; from outside, it's set only when not focused.
  useEffect(() => {
    const el = ref.current;
    if (el && document.activeElement !== el) show(el, shown);
  }, [shown]);
  function commit() {
    const el = ref.current;
    if (!el) return;
    const v = titleCase((el.textContent ?? '').replace(/\s+/g, ' ').trim()) || fallback;
    show(el, v);
    if (v !== shown) onRename(v);
  }
  return (
    <span
      ref={ref}
      className="project-name"
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      role="textbox"
      aria-label={label}
      data-placeholder={fallback || 'New Project'}
      spellCheck={false}
      onInput={(e) => mark(e.currentTarget)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          leave(e.currentTarget);
          onKeyLeave?.();
        } else if (e.key === 'Escape') {
          show(e.currentTarget, shown);
          leave(e.currentTarget);
          onKeyLeave?.();
        }
      }}
    />
  );
}

export function show(el: HTMLElement, text: string) {
  el.textContent = text;
  mark(el);
}

/** Puts the caret in a name typed into in place, all of it selected. */
export function typeOver(el: HTMLElement) {
  el.focus({ preventScroll: true });
  window.getSelection()?.selectAllChildren(el);
}

/** Leaves a field typed into in place: focus and the caret or selection go, so nothing stays highlighted. */
export function leave(el: HTMLElement) {
  el.blur();
  window.getSelection()?.removeAllRanges();
}

/** data-empty shows the placeholder; :empty can't, since a browser may leave a <br> behind. */
export function mark(el: HTMLElement) {
  if ((el.textContent ?? '').trim()) delete el.dataset.empty;
  else el.dataset.empty = '';
}
