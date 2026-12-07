// Small building blocks on the design system's components.css (DESIGN.md §4–5). Colors come from tokens only.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** A message inside the page: bold lead phrase, then what to do. */
export function Notice({ kind, lead, children }: { kind?: 'ok' | 'warn' | 'err'; lead: string; children?: ReactNode }) {
  return (
    <div className={kind ? `notice ${kind}` : 'notice'} role={kind === 'err' ? 'alert' : 'status'}>
      <b>{lead}</b> {children}
    </div>
  );
}

/** A headline number: label and icon, the value, one line of context. */
export function Kpi({ label, value, sub, icon, help }: { label: string; value: string; sub: string; icon: ReactNode; help?: string }) {
  return (
    <div className="kpi" title={help}>
      <div className="kpi-head">
        {label}
        <span className="kpi-icon" aria-hidden="true">
          {icon}
        </span>
      </div>
      <div>
        <div className="kpi-value">{value}</div>
        <div className="kpi-sub">{sub}</div>
      </div>
    </div>
  );
}

/** Pill tabs whose white card slides to the selected tab (.tab-indicator, 380ms). */
export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: { id: T; label: string; count?: number }[];
  active: T;
  onChange: (id: T) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const tab = list.querySelector<HTMLElement>('[aria-selected="true"]');
      if (tab) setPill({ left: tab.offsetLeft, width: tab.offsetWidth });
    };
    measure();
    // Tab widths change when the web font arrives.
    const ro = new ResizeObserver(measure);
    for (const child of list.children) ro.observe(child);
    return () => ro.disconnect();
  }, [active]);

  return (
    <div className="tabs" role="tablist" ref={listRef}>
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={t.id === active} className="tab" onClick={() => onChange(t.id)}>
          {t.label}
          {t.count !== undefined && <span className="tab-count">{formatCount(t.count)}</span>}
        </button>
      ))}
      {/* Rendered only once measured, so it lands in place on first paint instead of sliding in from the left. */}
      {pill && <span className="tab-indicator" aria-hidden="true" style={{ left: pill.left, width: pill.width }} />}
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
