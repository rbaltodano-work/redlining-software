// Layout follows the company design system: sidebar holds inputs, main area holds results (DESIGN.md §3).
import { compareDocuments, type Block, type DocumentText, type Redline } from '@redline/diff-core';
import { DocxReadError, readDocx } from '@redline/docx';
import { useState } from 'react';
import { BlockText, RedlineView, blockId } from './components/RedlineView.tsx';
import { Banner, Metric, Tabs, formatCount, formatUtc } from './components/ui.tsx';
import { sampleOriginal, sampleRevised } from './samples.ts';

interface Draft {
  name: string;
  doc: DocumentText;
  synthetic: boolean;
}

interface Result {
  redline: Redline;
  original: Draft;
  revised: Draft;
  comparedAt: Date;
}

type Slot = 'original' | 'revised';
type TabId = 'redline' | 'changes';
type ChangeKind = Exclude<Block['kind'], 'equal'>;

const SLOT_LABEL: Record<Slot, string> = { original: 'original draft', revised: 'revised draft' };
const CHANGE_LABEL: Record<ChangeKind, string> = { modify: 'Edited', insert: 'Added', delete: 'Removed' };

export function App() {
  const [drafts, setDrafts] = useState<Record<Slot, Draft | null>>({ original: null, revised: null });
  const [loadError, setLoadError] = useState<{ slot: Slot; message: string } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [tab, setTab] = useState<TabId>('redline');

  async function loadFile(slot: Slot, file: File | undefined) {
    setResult(null);
    setDrafts((d) => ({ ...d, [slot]: null }));
    setLoadError(null);
    if (!file) return;
    try {
      const doc = readDocx(new Uint8Array(await file.arrayBuffer()));
      setDrafts((d) => ({ ...d, [slot]: { name: file.name, doc, synthetic: false } }));
    } catch (err) {
      const message = err instanceof DocxReadError ? err.message : 'The file couldn’t be opened. Try saving it again in Word.';
      setLoadError({ slot, message });
    }
  }

  function loadSamples() {
    setLoadError(null);
    setResult(null);
    setDrafts({
      original: { name: 'Sample lease – v1', doc: sampleOriginal, synthetic: true },
      revised: { name: 'Sample lease – v2', doc: sampleRevised, synthetic: true },
    });
  }

  function compare() {
    const { original, revised } = drafts;
    if (!original || !revised) return;
    setResult({ redline: compareDocuments(original.doc, revised.doc), original, revised, comparedAt: new Date() });
    setTab('redline');
  }

  const ready = drafts.original !== null && drafts.revised !== null;

  return (
    <div className="layout">
      <aside className="sidebar">
        <h2>Compare two drafts</h2>
        <Banner kind="info" lead="Private to this computer.">
          Drafts are read in your browser and never uploaded.
        </Banner>
        {(['original', 'revised'] as const).map((slot) => (
          <label key={slot} className="field">
            <span className="field-label">{slot === 'original' ? 'Original draft' : 'Revised draft'} (.docx)</span>
            <input
              type="file"
              accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={(e) => void loadFile(slot, e.target.files?.[0])}
            />
            {drafts[slot] && (
              <span className="caption">
                {drafts[slot].name} · {formatCount(drafts[slot].doc.paragraphs.length)} paragraphs
              </span>
            )}
          </label>
        ))}
        {loadError && (
          <Banner kind="error" lead={`Couldn’t read the ${SLOT_LABEL[loadError.slot]}.`}>
            {loadError.message}
          </Banner>
        )}
        <button className="button-primary" disabled={!ready} onClick={compare}>
          Compare drafts
        </button>
        <hr />
        <details className="expander">
          <summary>Try it with sample drafts</summary>
          <p className="caption">Two short invented lease drafts with a few edits, for seeing how the redline looks.</p>
          <button className="button-secondary" onClick={loadSamples}>
            Load sample drafts
          </button>
        </details>
        <p className="caption">
          Data folder: <code>none</code> · nothing is saved when you close the tab
        </p>
      </aside>

      <main className="main">{result ? <Results result={result} tab={tab} onTab={setTab} /> : <EmptyState />}</main>
    </div>
  );
}

function EmptyState() {
  return (
    <>
      <h1>Redline</h1>
      <p>Compares two drafts of a document and marks every change: insertions underlined, deletions struck through.</p>
      <p>
        Choose the original and revised drafts in the sidebar, then select <strong>Compare drafts</strong>.
      </p>
    </>
  );
}

function Results({ result, tab, onTab }: { result: Result; tab: TabId; onTab: (t: TabId) => void }) {
  const { redline, original, revised, comparedAt } = result;
  const s = redline.stats;
  const changed = s.paragraphsModified + s.paragraphsInserted + s.paragraphsDeleted;
  const unchanged = redline.blocks.length - changed;

  function jumpTo(index: number) {
    onTab('redline');
    requestAnimationFrame(() => document.getElementById(blockId(index))?.scrollIntoView({ block: 'center' }));
  }

  return (
    <>
      <h1>
        {revised.name} · compared with {original.name}
      </h1>
      <p className="caption">
        Original: {original.name} ({formatCount(original.doc.paragraphs.length)} paragraphs) · Revised: {revised.name} (
        {formatCount(revised.doc.paragraphs.length)} paragraphs) · Compared {formatUtc(comparedAt)}
      </p>
      {(original.synthetic || revised.synthetic) && (
        <Banner kind="warning" lead="SYNTHETIC DATA.">
          Invented sample drafts, not a real agreement.
        </Banner>
      )}
      <div className="kpi-row">
        <Metric label="Paragraphs changed" value={formatCount(changed)} help="Edited, added and removed paragraphs." />
        <Metric label="Words inserted" value={formatCount(s.wordsInserted)} />
        <Metric label="Words deleted" value={formatCount(s.wordsDeleted)} />
        <Metric
          label="Paragraphs unchanged"
          value={formatCount(unchanged)}
          help="Paragraphs whose text is the same in both drafts. Spacing differences are ignored."
        />
      </div>
      {changed === 0 ? (
        <Banner kind="success" lead="No differences.">
          The two drafts have the same text.
        </Banner>
      ) : (
        <p>
          <strong>Changes:</strong> {formatCount(s.paragraphsModified)} edited · {formatCount(s.paragraphsInserted)} added ·{' '}
          {formatCount(s.paragraphsDeleted)} removed
        </p>
      )}
      <Tabs
        tabs={[
          { id: 'redline', label: 'Redline' },
          { id: 'changes', label: 'Changes' },
        ]}
        active={tab}
        onChange={onTab}
      />
      {tab === 'redline' ? <RedlineView blocks={redline.blocks} /> : <ChangeList blocks={redline.blocks} onJump={jumpTo} />}
    </>
  );
}

function ChangeList({ blocks, onJump }: { blocks: Block[]; onJump: (index: number) => void }) {
  const [shown, setShown] = useState<Record<ChangeKind, boolean>>({ modify: true, insert: true, delete: true });
  const rows = blocks.flatMap((block, index) => (block.kind !== 'equal' && shown[block.kind] ? [{ block, index }] : []));

  return (
    <>
      <fieldset className="filter">
        <legend>Show</legend>
        {(Object.keys(CHANGE_LABEL) as ChangeKind[]).map((k) => (
          <label key={k}>
            <input type="checkbox" checked={shown[k]} onChange={(e) => setShown({ ...shown, [k]: e.target.checked })} />{' '}
            {CHANGE_LABEL[k]}
          </label>
        ))}
      </fieldset>
      {rows.length === 0 ? (
        <p>No changes of this kind.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th title="Paragraph number in the revised draft; for removed paragraphs, in the original">Paragraph #</th>
              <th>Change</th>
              <th>Text</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ block, index }) => (
              <tr key={index} className="row-link" onClick={() => onJump(index)}>
                <td>
                  {block.kind === 'delete'
                    ? `was ${formatCount(block.originalIndex + 1)}`
                    : formatCount(block.revisedIndex + 1)}
                </td>
                <td>{CHANGE_LABEL[block.kind as ChangeKind]}</td>
                <td className="redline-inline">
                  <BlockText block={block} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="caption">Select a row to see it in place on the Redline tab.</p>
    </>
  );
}
