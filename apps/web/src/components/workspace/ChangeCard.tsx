// A change as a card, as Triage deals them: where it is, its kind, what makes it matter and the paragraph marked up.
import type { Block, ChangeSummary, Signal, TriageItem } from '@redline/diff-core';
import { ChevronDown } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { KIND_COLOR, KIND_LABEL, NOISE_LABEL } from '../Changes.tsx';
import { BlockText, SideText } from '../RedlineView.tsx';
import { formatCount, plural } from '../ui.tsx';

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** One change: where, its kind, what it touches, and the paragraph marked up; the clauses either side on request. */
export function ChangeCard({ item, blocks, context, onContext }: { item: TriageItem; blocks: Block[]; context: boolean; onContext: () => void }) {
  const s = item.summary;
  const block = blocks[s.block]!;
  const near = (step: number) => {
    for (let i = s.block + step; i >= 0 && i < blocks.length; i += step) {
      const b = blocks[i]!;
      if (b.kind !== 'delete') return b;
    }
    return null;
  };
  // Always there, folded shut until asked for, so they open and close rather than appear (workspace.css .tri-near-fold).
  const before = near(-1);
  const after = near(1);
  const nearFold = (b: Block) => (
    <div className={context ? 'fold tri-near-fold' : 'fold out tri-near-fold'} aria-hidden={!context || undefined} inert={!context}>
      <div className="fold-inner">
        <p className="tri-near">
          <SideText block={b} side="revised" />
        </p>
      </div>
    </div>
  );
  return (
    <>
      <header className="tri-card-head">
        <span className="change-kind" style={{ '--c': s.moved ? 'var(--t-purple-dot)' : KIND_COLOR[s.kind] } as CSSProperties} aria-hidden="true" />
        <h3 className="tri-card-title">{s.clause ?? `Paragraph ${formatCount(s.paragraph)}`}</h3>
        <span className="mini-tag">{s.moved ? (s.kind === 'insert' ? 'Moved here' : 'Moved away') : s.noise ? NOISE_LABEL[s.noise] : KIND_LABEL[s.kind]}</span>
      </header>
      <Signals signals={item.signals} />
      <div className="tri-text">
        {before && nearFold(before)}
        <ChangeText s={s} block={block} />
        {after && nearFold(after)}
      </div>
      <button className="text-btn tri-context" onClick={onContext} aria-expanded={context}>
        <ChevronDown size={14} strokeWidth={1.8} aria-hidden="true" />
        {context ? 'Hide the clauses around it' : 'Show the clauses around it'}
      </button>
    </>
  );
}

/** A change's paragraph, marked up as on the page. */
function ChangeText({ s, block }: { s: ChangeSummary; block: Block }) {
  return (
    <p className="tri-para">
      {s.moved ? (
        <>
          <span className="tri-moved-note">
            {s.kind === 'insert' ? `From paragraph ${formatCount(s.moved.paragraph)} of the earlier draft` : `To paragraph ${formatCount(s.moved.paragraph)} of the later draft`}
          </span>
          <SideText block={block} side={s.kind === 'insert' ? 'revised' : 'original'} />
        </>
      ) : (
        <BlockText block={block} />
      )}
    </p>
  );
}

/** What a change touches: a defined term, money, time, risk. */
function Signals({ signals }: { signals: Signal[] }) {
  if (signals.length === 0) return null;
  return (
    <ul className="tri-signals" aria-label="What it touches">
      {signals.map((g, i) => (
        <li key={i} className={`tri-signal ${g.kind}${g.kind === 'definition' && g.change === 'removed' ? ' warn' : ''}`}>
          {signalText(g)}
        </li>
      ))}
    </ul>
  );
}

function signalText(g: Signal): ReactNode {
  switch (g.kind) {
    case 'definition': {
      const uses = g.uses === 0 ? 'used nowhere else' : `used in ${plural(g.uses, 'other paragraph')}`;
      if (g.change === 'removed') return <>No longer defines “{g.term}”, {g.uses ? `still ${uses}` : uses}</>;
      if (g.change === 'changed') return <>Changes what “{g.term}” means, {uses}</>;
      return <>Defines “{g.term}”, {uses}</>;
    }
    case 'term':
      return <>Brings in “{g.term}”{g.definedIn ? <>, defined in {g.definedIn}</> : null}</>;
    case 'money':
      return 'Money';
    case 'time':
      return 'Time or dates';
    case 'risk':
      return 'Liability or risk';
    case 'modal':
      return <>“{g.from}” becomes “{g.to}”</>;
  }
}
