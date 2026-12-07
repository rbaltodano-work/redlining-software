// Activity: a timeline of the comparisons run in this tab, read like a chat: oldest at the top, newest just above
// the note box at the bottom. Each entry says who compared which drafts, shows the first changes in a line each,
// and the notes saved under it.
import { summarizeChanges, type ChangeSummary, type Redline } from '@redline/diff-core';
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { formatUtc, plural } from './ui.tsx';

export interface ActivityNote {
  text: string;
  at: Date;
}

/** One comparison as the feed needs it (App's comparison runs fit this shape). */
export interface ActivityRun {
  id: number;
  /** Who ran it. "You" until there are accounts. */
  author: string;
  comparedAt: Date;
  original: { name: string };
  revised: { name: string };
  redline: Redline;
  notes: ActivityNote[];
}

/** Changes shown before “Show N more”. */
const PREVIEW = 2;

export function Activity({
  runs,
  currentId,
  onAddNote,
  onOpen,
  onJump,
}: {
  runs: ActivityRun[];
  currentId: number;
  onAddNote: (runId: number, text: string) => void;
  onOpen: (runId: number) => void;
  onJump: (block: number) => void;
}) {
  // Oldest first, like a chat: the newest entry sits just above the note box.
  const groups = groupByDay(runs);
  const logRef = useRef<HTMLDivElement>(null);
  const entries = runs.length + runs.reduce((n, r) => n + r.notes.length, 0);
  const seen = useRef(0);

  // Open at the bottom; glide there when a note or comparison is added.
  useLayoutEffect(() => {
    const log = logRef.current;
    if (!log) return;
    log.scrollTo({ top: log.scrollHeight, behavior: seen.current === 0 ? 'instant' : 'smooth' });
    seen.current = entries;
  }, [entries]);

  return (
    <section className="activity">
      <div className="activity-log" ref={logRef}>
        <p className="activity-foot">Activity is kept until you close this tab.</p>
        {groups.map(({ label, runs: dayRuns }) => (
          <div key={label} className="activity-group">
            <h3 className="activity-day">{label}</h3>
            <ol className="feed">
              {dayRuns.map((run) => (
                <FeedItem
                  key={run.id}
                  run={run}
                  current={run.id === currentId}
                  showCurrent={runs.length > 1}
                  onOpen={() => onOpen(run.id)}
                  onJump={onJump}
                />
              ))}
            </ol>
          </div>
        ))}
      </div>
      <Composer onSave={(text) => onAddNote(currentId, text)} />
    </section>
  );
}

function Composer({ onSave }: { onSave: (text: string) => void }) {
  const [text, setText] = useState('');
  const ready = text.trim().length > 0;
  function save() {
    if (!ready) return;
    onSave(text.trim());
    setText('');
  }
  return (
    <div className="composer field-box">
      <label className="sr-only" htmlFor="activity-note">
        Note about this comparison
      </label>
      <textarea
        id="activity-note"
        rows={2}
        placeholder="Write a note about these changes…"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          // Enter sends, as in a chat; Shift+Enter starts a new line. Not while an IME is composing text.
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            save();
          }
        }}
      />
      <div className="composer-foot">
        <span className="dim small">Saved under the comparison you’re viewing · Enter to save, Shift+Enter for a new line</span>
        <button className="btn primary small" disabled={!ready} onClick={save}>
          Save note
        </button>
      </div>
    </div>
  );
}

function FeedItem({
  run,
  current,
  showCurrent,
  onOpen,
  onJump,
}: {
  run: ActivityRun;
  current: boolean;
  showCurrent: boolean;
  onOpen: () => void;
  onJump: (block: number) => void;
}) {
  const summaries = useMemo(() => summarizeChanges(run.redline), [run.redline]);
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? summaries : summaries.slice(0, PREVIEW);
  const hidden = summaries.length - shown.length;

  return (
    <li className="feed-item">
      <span className="feed-icon" aria-hidden="true">
        <PersonIcon />
      </span>
      <div className="feed-body">
        <p className="feed-line">
          <span className="feed-text">
            <b>{run.author}</b> compared{' '}
            {current ? (
              <b>{run.revised.name}</b>
            ) : (
              <button className="feed-link" onClick={onOpen} title="Open this comparison">
                {run.revised.name}
              </button>
            )}{' '}
            with <b>{run.original.name}</b>
            <span className="dim"> · {summaries.length === 0 ? 'no differences' : plural(summaries.length, 'change')}</span>
          </span>
          {current && showCurrent && <span className="mini-tag feed-viewing">Viewing</span>}
          <time className="feed-time" dateTime={run.comparedAt.toISOString()}>
            {timeOfDay(run.comparedAt)}
          </time>
        </p>

        {summaries.length > 0 && (
          <ul className="feed-changes">
            {shown.map((s) => (
              <li key={s.block}>
                {current ? (
                  <button className="feed-change" onClick={() => onJump(s.block)} title="See it in place">
                    <ChangeLine s={s} />
                  </button>
                ) : (
                  <span className="feed-change">
                    <ChangeLine s={s} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {summaries.length > PREVIEW && (
          <button className="feed-more" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
            {expanded ? 'Show fewer' : `Show ${plural(hidden, 'more change', 'more changes')}`}
          </button>
        )}

        {run.notes.map((note, i) => (
          <div key={i} className="feed-note" title={`${run.author} · ${formatUtc(note.at)}`}>
            {note.text}
          </div>
        ))}
      </div>
    </li>
  );
}

/** “2. Term  thirty-six (36) → forty-eight (48)”, with the redline marks. */
function ChangeLine({ s }: { s: ChangeSummary }): ReactNode {
  const where = s.clause ?? `¶ ${s.paragraph}`;
  return (
    <>
      <span className="feed-clause">{where}</span>
      {s.kind === 'insert' && <span className="mini-tag">Added</span>}
      {s.kind === 'delete' && <span className="mini-tag">Removed</span>}{' '}
      {s.removed && <del>{s.removed}</del>}
      {s.removed && s.added && <span className="feed-arrow"> → </span>}
      {s.added && <ins>{s.added}</ins>}
    </>
  );
}

function groupByDay(runs: ActivityRun[]): { label: string; runs: ActivityRun[] }[] {
  const groups: { label: string; runs: ActivityRun[] }[] = [];
  for (const run of runs) {
    const label = dayLabel(run.comparedAt);
    const last = groups.at(-1);
    if (last && last.label === label) last.runs.push(run);
    else groups.push({ label, runs: [run] });
  }
  return groups;
}

const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Today · Yesterday · December 2026 (UTC days, like every timestamp in the app). */
function dayLabel(date: Date): string {
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const now = new Date();
  if (day(date) === day(now)) return 'Today';
  if (day(date) === day(new Date(now.getTime() - 86_400_000))) return 'Yesterday';
  return monthFormat.format(date);
}

/** "14:03 UTC" today, the full timestamp before then. */
function timeOfDay(date: Date): string {
  const full = formatUtc(date);
  return dayLabel(date) === 'Today' ? full.slice(11) : full;
}

/** A generic person: there are no accounts or avatars yet. */
function PersonIcon() {
  return (
    <svg width={16} height={16} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="10" cy="6.5" r="3" />
      <path d="M4.5 16.5c.7-3 2.9-4.75 5.5-4.75s4.8 1.75 5.5 4.75" />
    </svg>
  );
}
