// Layout follows the company design system (DESIGN.md §3): the sidebar navigates, the main area works.
// Top bar with breadcrumbs, page head with one primary action, pill tabs, then cards.
import { compareDocuments, type Block, type DocumentText, type Redline } from '@redline/diff-core';
import { A4, DocxReadError, readDocx } from '@redline/docx';
import { useState, type ReactNode } from 'react';
import { Activity, type ActivityNote } from './components/Activity.tsx';
import type { DocLayout } from './components/Pages.tsx';
import { BlockText } from './components/RedlineView.tsx';
import { InlineView, SideBySideView, type Focus } from './components/Viewers.tsx';
import { Kpi, Notice, Tabs, formatCount, formatUtc, plural } from './components/ui.tsx';
import { sampleLayout, sampleOriginal, sampleRevised } from './samples.ts';

interface Draft {
  name: string;
  doc: DocumentText;
  layout: DocLayout;
}

interface Result {
  redline: Redline;
  original: Draft;
  revised: Draft;
  comparedAt: Date;
}

/** A comparison run in this tab, with who ran it and the notes saved under it (the Activity tab). */
interface Run extends Result {
  id: number;
  author: string;
  notes: ActivityNote[];
}

/** The reviewer's name in Activity until there are accounts. */
const CURRENT_USER = 'You';

type Slot = 'original' | 'revised';
type Screen = 'new' | 'result';
type TabId = 'side' | 'inline' | 'changes' | 'activity';
type DocView = Exclude<TabId, 'changes' | 'activity'>;
type ChangeKind = Exclude<Block['kind'], 'equal'>;

const SLOT_LABEL: Record<Slot, string> = { original: 'Original draft', revised: 'Revised draft' };
const CHANGE_LABEL: Record<ChangeKind, string> = { modify: 'Edited', insert: 'Added', delete: 'Removed' };
const CHANGE_COLOR: Record<ChangeKind, string> = { modify: 'blue', insert: 'green', delete: 'red' };

export function App() {
  const [drafts, setDrafts] = useState<Record<Slot, Draft | null>>({ original: null, revised: null });
  const [loadError, setLoadError] = useState<{ slot: Slot; message: string } | null>(null);
  // Every comparison run in this tab, oldest first; the one on screen is currentId.
  const [runs, setRuns] = useState<Run[]>([]);
  const [currentId, setCurrentId] = useState<number | null>(null);
  const result = runs.find((r) => r.id === currentId) ?? null;
  const [screen, setScreen] = useState<Screen>('new');
  // The document view last used, so the next comparison opens in it.
  const [docView, setDocView] = useState<DocView>('side');

  async function loadFile(slot: Slot, file: File | undefined) {
    setLoadError(null);
    if (!file) return;
    try {
      const doc = readDocx(new Uint8Array(await file.arrayBuffer()));
      const layout: DocLayout = { font: doc.font, page: doc.page ?? A4, spacing: doc.spacing };
      setDrafts((d) => ({ ...d, [slot]: { name: file.name, doc, layout } }));
    } catch (err) {
      const message = err instanceof DocxReadError ? err.message : 'The file couldn’t be opened. Try saving it again in Word.';
      setDrafts((d) => ({ ...d, [slot]: null }));
      setLoadError({ slot, message });
    }
  }

  function loadSamples() {
    setLoadError(null);
    setDrafts({
      original: { name: 'Equipment lease – draft 1', doc: sampleOriginal, layout: sampleLayout },
      revised: { name: 'Equipment lease – draft 2', doc: sampleRevised, layout: sampleLayout },
    });
  }

  function compare() {
    const { original, revised } = drafts;
    if (!original || !revised) return;
    const id = (runs.at(-1)?.id ?? 0) + 1;
    const run: Run = {
      id,
      author: CURRENT_USER,
      notes: [],
      redline: compareDocuments(original.doc, revised.doc),
      original,
      revised,
      comparedAt: new Date(),
    };
    setRuns((rs) => [...rs, run]);
    setCurrentId(id);
    setScreen('result');
  }

  function addNote(runId: number, text: string) {
    setRuns((rs) => rs.map((r) => (r.id === runId ? { ...r, notes: [...r.notes, { text, at: new Date() }] } : r)));
  }

  const showing = screen === 'result' && result ? result : null;

  return (
    <div className="shell">
      {/* Ink sidebar: the design system's tone that tells Redline apart from Hours Check (DESIGN.md §3). */}
      <aside className="sidebar ink">
        <div>
          <div className="wordmark">
            <span className="logo-mark" aria-hidden="true">
              <Icon d="M4 3h6l4 4v10H4z M10 3v4h4 M7 10h4 M7 13h2" size={16} />
            </span>
            <span className="wordmark-text">
              <b>Redline</b>
            </span>
          </div>
          <nav className="side-links">
            <button className="side-link" aria-current={screen === 'new' ? 'page' : undefined} onClick={() => setScreen('new')}>
              <Icon d="M10 4v12 M4 10h12" />
              New Comparison
            </button>
          </nav>
          <div className="side-section">
            {result ? (
              <button
                className="side-link"
                aria-current={screen === 'result' ? 'page' : undefined}
                onClick={() => setScreen('result')}
                title={`${result.revised.name} compared with ${result.original.name}`}
              >
                <span className={`side-dot ${changeCount(result.redline) > 0 ? 'blue' : 'green'}`} aria-hidden="true" />
                <span className="side-text">
                  <span className="side-name">{result.revised.name}</span>
                  <span className="side-sub">{plural(changeCount(result.redline), 'change')}</span>
                </span>
              </button>
            ) : (
              <p className="side-empty">Comparisons you run show here until you close the tab.</p>
            )}
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <nav className="crumbs" aria-label="Breadcrumbs">
            <span className="crumb">
              <span className="crumb-mark" aria-hidden="true" />
              Redline
            </span>
            <span className="crumb-sep">/</span>
            {showing ? (
              <>
                <span className="crumb">Comparison</span>
                <span className="crumb-sep">/</span>
                <span className="crumb">
                  <span aria-current="page">{showing.revised.name}</span>
                </span>
              </>
            ) : (
              <span className="crumb">
                <span aria-current="page">New Comparison</span>
              </span>
            )}
          </nav>
        </header>
        {showing ? (
          // Keyed by the run, so every comparison plays its entrance again.
          <Results
            key={showing.comparedAt.getTime()}
            result={showing}
            runs={runs}
            docView={docView}
            onDocView={setDocView}
            onAddNote={addNote}
            onOpen={setCurrentId}
          />
        ) : (
          <NewComparison
            drafts={drafts}
            loadError={loadError}
            onFile={(slot, file) => void loadFile(slot, file)}
            onSamples={loadSamples}
            onCompare={compare}
          />
        )}
      </main>
    </div>
  );
}

function NewComparison({
  drafts,
  loadError,
  onFile,
  onSamples,
  onCompare,
}: {
  drafts: Record<Slot, Draft | null>;
  loadError: { slot: Slot; message: string } | null;
  onFile: (slot: Slot, file: File | undefined) => void;
  onSamples: () => void;
  onCompare: () => void;
}) {
  const ready = drafts.original !== null && drafts.revised !== null;
  return (
    <>
      <div className="head">
        <div className="head-text">
          <h1>Compare Drafts</h1>
          <p className="sub">Marks every change between two drafts of a document: insertions highlighted green, deletions red and struck through.</p>
        </div>
      </div>
      <div className="content">
        <section className="card drafts-card">
          <div className="card-head">
            <div>
              <h2>Drafts</h2>
            </div>
            <button className="text-btn" onClick={onSamples}>
              Use sample drafts
            </button>
          </div>
          <div className="card-body grid-2">
            {(['original', 'revised'] as const).map((slot) => (
              <FilePick key={slot} slot={slot} draft={drafts[slot]} onFile={(f) => onFile(slot, f)} />
            ))}
          </div>
          <div className="card-foot">
            <span className="dim small">
              {!ready && 'Choose both drafts to compare them.'}
            </span>
            <button className="btn primary lg" disabled={!ready} onClick={onCompare}>
              Compare Drafts
            </button>
          </div>
        </section>
        {loadError && (
          <Notice kind="err" lead={`Couldn’t read the ${SLOT_LABEL[loadError.slot].toLowerCase()}.`}>
            {loadError.message}
          </Notice>
        )}
      </div>
    </>
  );
}

function FilePick({ slot, draft, onFile }: { slot: Slot; draft: Draft | null; onFile: (f: File | undefined) => void }) {
  const [over, setOver] = useState(false);
  return (
    <div className="field">
      {SLOT_LABEL[slot]}
      <label
        className={['file-pick', draft && 'chosen', over && 'over'].filter(Boolean).join(' ')}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          onFile(e.dataTransfer.files[0]);
        }}
      >
        <input
          type="file"
          className="sr-only"
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={(e) => {
            onFile(e.target.files?.[0]);
            e.target.value = ''; // so choosing the same file again reloads it
          }}
        />
        <span className="file-icon" aria-hidden="true">
          <Icon d="M5 2.5h6.5l4 4v11H5z M11.5 2.5v4h4 M7.5 10h5 M7.5 13h5" />
        </span>
        <span className="file-text">
          <span className="file-name">{draft ? draft.name : 'Choose a .docx file'}</span>
          <span className="file-sub">
            {draft ? `${plural(draft.doc.paragraphs.length, 'paragraph')} · ${pageName(draft.layout)}` : 'or drop it here'}
          </span>
        </span>
        <span className="btn small" aria-hidden="true">
          {draft ? 'Change' : 'Browse'}
        </span>
      </label>
    </div>
  );
}

function pageName(layout: DocLayout): string {
  const { font } = layout;
  return [font.family, font.sizePt && `${font.sizePt} pt`].filter(Boolean).join(' ') || 'Default font';
}

function changeCount(redline: Redline): number {
  const s = redline.stats;
  return s.paragraphsModified + s.paragraphsInserted + s.paragraphsDeleted;
}

function Results({
  result,
  runs,
  docView,
  onDocView,
  onAddNote,
  onOpen,
}: {
  result: Run;
  runs: Run[];
  docView: DocView;
  onDocView: (v: DocView) => void;
  onAddNote: (runId: number, text: string) => void;
  onOpen: (runId: number) => void;
}) {
  const { redline, original, revised, comparedAt } = result;
  const s = redline.stats;
  const changed = changeCount(redline);
  const [tab, setTab] = useState<TabId>(docView);
  const [focus, setFocus] = useState<Focus | null>(null);

  function openTab(next: TabId) {
    if (next === tab) return;
    setTab(next);
    if (next !== 'changes' && next !== 'activity') onDocView(next);
  }

  function jumpTo(block: number) {
    openTab(docView);
    setFocus((f) => ({ block, nonce: (f?.nonce ?? 0) + 1 }));
  }

  const tabs: { id: TabId; label: string; count?: number }[] = [
    { id: 'side', label: 'Side by side' },
    { id: 'inline', label: 'Inline redline' },
    { id: 'changes', label: 'Changes', count: changed },
    { id: 'activity', label: 'Activity' },
  ];

  return (
    <>
      <div className="head">
        <div className="head-text">
          <h1>{revised.name}</h1>
          <p className="sub">
            Compared with {original.name} · {formatUtc(comparedAt)}
          </p>
        </div>
        <div className="head-actions">
          {changed === 0 ? (
            <span className="status green">No differences</span>
          ) : (
            <span className="change-tags">
              {s.paragraphsModified > 0 && <span className="tag blue">{formatCount(s.paragraphsModified)} edited</span>}
              {s.paragraphsInserted > 0 && <span className="tag green">{formatCount(s.paragraphsInserted)} added</span>}
              {s.paragraphsDeleted > 0 && <span className="tag red">{formatCount(s.paragraphsDeleted)} removed</span>}
            </span>
          )}
        </div>
      </div>
      <Tabs tabs={tabs} active={tab} onChange={openTab} />
      <div key={tab} className={tab === 'changes' ? 'content' : 'content fill'} role="tabpanel">
        {tab === 'side' && <SideBySideView blocks={redline.blocks} original={original} revised={revised} focus={focus} />}
        {tab === 'inline' && <InlineView blocks={redline.blocks} revised={revised} focus={focus} />}
        {tab === 'changes' && <ChangesTab result={result} onJump={jumpTo} docView={docView} />}
        {tab === 'activity' && (
          <Activity runs={runs} currentId={result.id} onAddNote={onAddNote} onOpen={onOpen} onJump={jumpTo} />
        )}
      </div>
    </>
  );
}

function ChangesTab({ result, onJump, docView }: { result: Result; onJump: (block: number) => void; docView: DocView }) {
  const { redline, original, revised } = result;
  const s = redline.stats;
  const changed = changeCount(redline);
  const blocks = redline.blocks;
  const counts: Record<ChangeKind, number> = { modify: s.paragraphsModified, insert: s.paragraphsInserted, delete: s.paragraphsDeleted };
  const [shown, setShown] = useState<Record<ChangeKind, boolean>>({ modify: true, insert: true, delete: true });
  const rows = blocks.flatMap((block, index) => (block.kind !== 'equal' && shown[block.kind] ? [{ block, index }] : []));

  return (
    <>
      <div className="kpi-grid">
        <Kpi
          label="Paragraphs changed"
          value={formatCount(changed)}
          sub={`of ${plural(blocks.length, 'paragraph')} across both drafts`}
          help="Edited, added and removed paragraphs."
          icon={<Icon d="M4 5h12 M4 10h12 M4 15h7" />}
        />
        <Kpi
          label="Words inserted"
          value={formatCount(s.wordsInserted)}
          sub={`new in ${revised.name}`}
          icon={<Icon d="M10 5v10 M5 10h10" />}
        />
        <Kpi
          label="Words deleted"
          value={formatCount(s.wordsDeleted)}
          sub={`only in ${original.name}`}
          icon={<Icon d="M5 10h10" />}
        />
        <Kpi
          label="Paragraphs unchanged"
          value={formatCount(blocks.length - changed)}
          sub="same text in both drafts"
          help="Paragraphs whose text is the same in both drafts. Spacing differences are ignored."
          icon={<Icon d="M5 10.5l3 3 7-7" />}
        />
      </div>
      <section className="card table-card">
        <div className="card-head">
          <div>
            <h2>Changes</h2>
            <p className="card-sub">Every paragraph that differs, in the order it appears.</p>
          </div>
          <div className="filter-tags" role="group" aria-label="Show changes of kind">
            {(Object.keys(CHANGE_LABEL) as ChangeKind[]).map((k) => (
              <button
                key={k}
                className={`tag ${CHANGE_COLOR[k]}`}
                aria-pressed={shown[k]}
                onClick={() => setShown({ ...shown, [k]: !shown[k] })}
              >
                {CHANGE_LABEL[k]} <span className="filter-count">{formatCount(counts[k])}</span>
              </button>
            ))}
          </div>
        </div>
        {changed === 0 ? (
          <p className="card-body">The two drafts have the same text.</p>
        ) : rows.length === 0 ? (
          <p className="card-body">No changes of the kinds selected.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th className="num" title="Paragraph number in the revised draft; for removed paragraphs, in the original">
                  Paragraph
                </th>
                <th>Change</th>
                <th>Text</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ block, index }) => (
                <tr key={index} className="clickable" onClick={() => onJump(index)}>
                  <td className="num">
                    {block.kind === 'delete' ? `was ${formatCount(block.originalIndex + 1)}` : formatCount(block.revisedIndex + 1)}
                  </td>
                  <td>
                    <span className={`tag ${CHANGE_COLOR[block.kind as ChangeKind]}`}>{CHANGE_LABEL[block.kind as ChangeKind]}</span>
                  </td>
                  <td className="redline-text">
                    <BlockText block={block} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="table-caption">
          Select a row to see it in place on the {docView === 'side' ? 'Side by side' : 'Inline redline'} tab.
        </p>
      </section>
    </>
  );
}

/** A 20px outlined icon from one path. */
function Icon({ d, size = 18 }: { d: string; size?: number }): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
