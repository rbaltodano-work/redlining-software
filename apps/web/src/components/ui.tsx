// Small building blocks that follow the company design system (DESIGN.md §4–5). Colors come from tokens.css only.
import type { ReactNode } from 'react';

export type BannerKind = 'success' | 'info' | 'warning' | 'error';

/** Status message: bold lead phrase, then a plain explanation of what to do. */
export function Banner({ kind, lead, children }: { kind: BannerKind; lead: string; children?: ReactNode }) {
  return (
    <div className={`banner banner-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <strong>{lead}</strong> {children}
    </div>
  );
}

export function Metric({ label, value, help }: { label: string; value: string; help?: string }) {
  return (
    <div className="metric" title={help}>
      <div className="metric-label">{label}</div>
      <div className="metric-value">{value}</div>
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: { id: T; label: string }[];
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={t.id === active}
          className={t.id === active ? 'tab tab-active' : 'tab'}
          onClick={() => onChange(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

const numberFormat = new Intl.NumberFormat('en-US');

/** Whole numbers with thousands separators (DESIGN.md §6). */
export function formatCount(n: number): string {
  return numberFormat.format(n);
}

/** "2026-12-07 14:03 UTC" */
export function formatUtc(date: Date): string {
  return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}
