// What Triage makes, once every card is sorted: the issues list. The changes pushed back, in the deck's order (the
// weightiest first), each with the clause, the change marked up and our position on it (the note typed on the card,
// written here in full). It can be copied as text, to send or paste into an email, and it makes the response: the
// later draft with the changes pushed back taken back out and the rest accepted, opened in Write.
import type { Block, ChangeSummary } from '@redline/diff-core';
import { ArrowRight, Check, Copy, FileText } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { KIND_COLOR, KIND_LABEL } from '../Changes.tsx';
import { BlockText } from '../RedlineView.tsx';
import { formatCount, plural } from '../ui.tsx';

/** A change pushed back (or, for edits that change no words, several on one card). */
export interface Issue {
  id: string;
  blocks: number[];
  title: string;
  /** The change itself, for one change; none for the card of edits that change no words. */
  summary?: ChangeSummary;
  block?: Block;
  /** In place of the change, for the card of edits that change no words. */
  line?: string;
  position: string;
}

export function IssuesList({
  issues,
  accepted,
  draftName,
  numbers,
  vars,
  seen,
  replacing,
  onPosition,
  onOpen,
  onRespond,
}: {
  issues: Issue[];
  /** How many cards were accepted. */
  accepted: number;
  draftName: string;
  /** The two drafts' numbers. */
  numbers: { original: number; revised: number };
  /** The draft's font (docVars), for the changes as they read on the page. */
  vars: CSSProperties;
  seen: Set<number>;
  /** A next draft is already being written from this one: the response would replace it. */
  replacing: boolean;
  onPosition: (blocks: number[], position: string) => void;
  onOpen: (block: number) => void;
  onRespond: () => void;
}) {
  const [copied, setCopied] = useState<boolean | 'failed'>(false);
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(t);
  }, [copied]);

  /** To the clipboard; where the browser refuses that, the older way (a selected field, copied), else says so. */
  function copy() {
    const text = asText(issues, draftName, numbers.original);
    navigator.clipboard.writeText(text).then(
      () => setCopied(true),
      () => {
        const field = document.createElement('textarea');
        field.value = text;
        field.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
        document.body.append(field);
        field.select();
        const ok = document.execCommand('copy');
        field.remove();
        setCopied(ok || 'failed');
      },
    );
  }
  function respond() {
    if (replacing && !sure) return setSure(true);
    onRespond();
  }

  return (
    <section className="issues" aria-label="Issues list">
      <header className="issues-head">
        <h2>Issues List</h2>
        <p className="dim">
          {issues.length === 0
            ? `Nothing pushed back: all ${formatCount(accepted)} accepted.`
            : `${plural(issues.length, 'change')} to push back · ${formatCount(accepted)} accepted`}
        </p>
      </header>

      {issues.length > 0 && (
        <ol className="issues-items" style={vars}>
          {issues.map((x, i) => (
            <li key={x.id} className="issue">
              <span className="issue-num" aria-hidden="true">
                {formatCount(i + 1)}
              </span>
              <div className="issue-body">
                <h3 className="issue-title">
                  <span className="change-kind" style={{ '--c': x.summary ? KIND_COLOR[x.summary.kind] : 'var(--t-gray-dot)' } as CSSProperties} aria-hidden="true" />
                  {x.title}
                  {x.summary && <span className="mini-tag">{KIND_LABEL[x.summary.kind]}</span>}
                </h3>
                {x.block ? (
                  <p className="issue-text">
                    <BlockText block={x.block} />
                  </p>
                ) : (
                  <p className="issue-line dim">{x.line}</p>
                )}
                <label className="issue-position">
                  <span>Our position</span>
                  <textarea
                    rows={1}
                    value={x.position}
                    onChange={(e) => onPosition(x.blocks, e.target.value)}
                    placeholder="Why it goes back, or what we’d take instead"
                  />
                </label>
                <div className="issue-foot">
                  <button className="text-btn" onClick={() => onOpen(x.blocks[0]!)}>
                    Read in Compare
                  </button>
                  {x.blocks.every((b) => seen.has(b)) && (
                    <span className="issue-read">
                      <Check size={13} strokeWidth={2} aria-hidden="true" />
                      Read
                    </span>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}

      <footer className="issues-foot">
        {issues.length > 0 && (
          <button className="btn" onClick={copy}>
            {copied === true ? <Check size={15} strokeWidth={2} aria-hidden="true" /> : <Copy size={15} strokeWidth={1.7} aria-hidden="true" />}
            {copied === true ? 'Copied' : copied === 'failed' ? 'The browser wouldn’t copy' : 'Copy as text'}
          </button>
        )}
        <button className="btn primary" onClick={respond} onBlur={() => setSure(false)}>
          <FileText size={15} strokeWidth={1.7} aria-hidden="true" />
          {sure ? 'Replace the draft being written?' : 'Write the response draft'}
          {!sure && <ArrowRight size={15} strokeWidth={1.7} aria-hidden="true" />}
        </button>
        <p className="issues-explain dim">
          {issues.length === 0
            ? `Draft ${formatCount(numbers.revised)} as it stands, to carry on from.`
            : `Draft ${formatCount(numbers.revised)} with ${issues.length === 1 ? 'this change' : 'these changes'} taken back out and the rest kept.`}
        </p>
      </footer>
    </section>
  );
}

/** The list as plain text, to paste into an email or a document. */
function asText(issues: Issue[], draftName: string, against: number): string {
  const lines = [`Issues list: ${draftName}, compared with Draft ${against}`, ''];
  issues.forEach((x, i) => {
    lines.push(`Issue ${i + 1}: ${x.title}${x.summary ? ` (${KIND_LABEL[x.summary.kind].toLowerCase()})` : ''}`);
    const s = x.summary;
    if (s?.removed) lines.push(`   Taken out: “${s.removed}”`);
    if (s?.added) lines.push(`   Put in: “${s.added}”`);
    if (x.line) lines.push(`   ${x.line}`);
    lines.push(`   Our position: ${x.position.trim() || '(to follow)'}`, '');
  });
  return lines.join('\n').trimEnd() + '\n';
}
