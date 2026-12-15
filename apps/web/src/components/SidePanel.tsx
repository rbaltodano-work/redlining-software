// The head of the side panel that Review and the draft editor share, so the two read as two modes of one screen:
// back to where Review was opened from, the document (an icon, its name, which drafts), and a switch between
// reviewing the changes and editing the next draft. Only what is under it differs: the list of changes in Review,
// the editing tools in Edit.
import { ArrowLeft, Eye, FileText, PenLine } from 'lucide-react';
import type { ReactNode } from 'react';
import { Segmented, titleCase } from './ui.tsx';

export type PanelMode = 'review' | 'edit';

export function PanelHead({
  back,
  title,
  sub,
  actions,
  mode,
  onMode,
}: {
  back: { label: string; onBack: () => void };
  /** The document's name: a heading in Review, a field in Edit. */
  title: ReactNode;
  /** Under the name: which drafts. */
  sub: ReactNode;
  /** Beside the name (Review's Export). */
  actions?: ReactNode;
  mode: PanelMode;
  onMode: (mode: PanelMode) => void;
}) {
  return (
    <div className="side-head">
      <button className="btn ghost page-back side-back" onClick={back.onBack}>
        <ArrowLeft size={15} strokeWidth={1.7} aria-hidden="true" />
        {titleCase(back.label)}
      </button>
      <div className="side-doc">
        <span className="side-doc-icon" aria-hidden="true">
          <FileText size={20} strokeWidth={1.5} />
        </span>
        <div className="side-doc-text">
          {title}
          <p className="side-sub">{sub}</p>
        </div>
        {actions}
      </div>
      <Segmented
        label="Mode"
        value={mode}
        onChange={onMode}
        options={[
          { id: 'review', label: 'Review', icon: <Eye size={14} strokeWidth={1.7} aria-hidden="true" /> },
          { id: 'edit', label: 'Edit', icon: <PenLine size={14} strokeWidth={1.7} aria-hidden="true" /> },
        ]}
      />
    </div>
  );
}
