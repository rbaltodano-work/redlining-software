// Small building blocks on the design system's components.css (DESIGN.md §4–5). Colors come from tokens only.
import { useRef, type KeyboardEvent, type ReactNode } from 'react';

/** A message inside the page: bold lead phrase, then what to do. */
export function Notice({ kind, lead, children }: { kind?: 'ok' | 'warn' | 'err'; lead: string; children?: ReactNode }) {
  return (
    <div className={kind ? `notice ${kind}` : 'notice'} role={kind === 'err' ? 'alert' : 'status'}>
      <b>{lead}</b> {children}
    </div>
  );
}

/**
 * Segmented control: 2–4 exclusive choices. A radio group (DESIGN.md §4 Keyboard, must): Tab reaches the chosen
 * one only; arrows, Home and End move the choice.
 */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { id: T; label: string; icon?: ReactNode }[];
  value: T;
  onChange: (id: T) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  function onKey(e: KeyboardEvent) {
    const i = options.findIndex((o) => o.id === value);
    const last = options.length - 1;
    const to =
      e.key === 'ArrowRight' || e.key === 'ArrowDown' ? Math.min(last, i + 1)
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? Math.max(0, i - 1)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : -1;
    if (to < 0) return;
    e.preventDefault();
    onChange(options[to]!.id);
    ref.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[to]?.focus();
  }
  return (
    <div className="segmented" role="radiogroup" aria-label={label} ref={ref} onKeyDown={onKey}>
      {options.map((o) => (
        <button
          key={o.id}
          role="radio"
          aria-checked={o.id === value}
          tabIndex={o.id === value ? 0 : -1}
          className={o.id === value ? 'on' : undefined}
          onClick={() => onChange(o.id)}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

const numberFormat = new Intl.NumberFormat('en-US');

/** Whole numbers with thousands separators (DESIGN.md §8). */
export function formatCount(n: number): string {
  return numberFormat.format(n);
}

/** "2026-12-07 14:03 UTC" */
export function formatUtc(date: Date): string {
  return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${formatCount(n)} ${n === 1 ? one : many}`;

// Small words stay lower case inside a title unless they come first or last (design system §2).
const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'into', 'nor', 'of', 'on', 'or', 'over', 'per', 'so', 'the', 'to', 'up', 'via', 'vs', 'with', 'yet']);

/** Text as a heading in Title Case. Only first letters change, so "LLC" or "iPhone" stay as written. */
export function titleCase(text: string): string {
  const words = text.split(/(\s+|[–—/-])/);
  const real = words.map((w, i) => (/\p{L}/u.test(w) ? i : -1)).filter((i) => i >= 0);
  const first = real[0];
  const last = real.at(-1);
  return words
    .map((w, i) => {
      if (!/\p{L}/u.test(w)) return w;
      if (i !== first && i !== last && SMALL.has(w.toLowerCase())) return w.toLowerCase();
      return w.charAt(0).toLocaleUpperCase() + w.slice(1);
    })
    .join('');
}
