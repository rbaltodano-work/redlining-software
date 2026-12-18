// The draft compared against, in Compare and Triage: "vs" and its name, on the stage with the draft rather than in
// the bar (owner, 2026-12-18). Above the page in Compare, in the heading over the deck in Triage. Any earlier draft
// can be picked from it; with only one earlier draft it just says which.
import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Project, ProjectDraft } from '../../model.ts';
import { DraftMenu, popupMs } from '../DraftPage.tsx';
import { shortName } from '../TimelinePage.tsx';
import { titleCase } from '../ui.tsx';

export function AgainstPicker({
  project,
  subject,
  against,
  onAgainst,
}: {
  project: Project;
  subject: ProjectDraft;
  against: ProjectDraft;
  onAgainst: (id: number) => void;
}) {
  const earlier = project.drafts.slice(0, project.drafts.indexOf(subject));
  const btn = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<'open' | 'leaving' | null>(null);
  useEffect(() => {
    if (menu !== 'leaving') return;
    const t = window.setTimeout(() => setMenu(null), popupMs());
    return () => window.clearTimeout(t);
  }, [menu]);
  const close = () => setMenu((m) => (m === 'open' ? 'leaving' : m));
  const name = (d: ProjectDraft) => titleCase(shortName(d.name, project.name));

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={menu === 'open' ? 'ws-against on' : 'ws-against'}
        aria-haspopup="listbox"
        aria-expanded={menu === 'open'}
        aria-label={`Compared against ${name(against)}. Choose another draft`}
        onClick={() => (menu === 'open' ? close() : setMenu('open'))}
        disabled={earlier.length < 2}
      >
        <span className="ws-against-vs">vs</span>
        {name(against)}
        {earlier.length > 1 && <ChevronDown size={14} strokeWidth={1.7} aria-hidden="true" />}
      </button>
      {menu && (
        <DraftMenu
          anchor={btn}
          place="below"
          leaving={menu === 'leaving'}
          label="Compared"
          name="Compare against"
          choices={{
            drafts: earlier,
            otherId: null,
            numberOf: (d) => project.drafts.indexOf(d) + 1,
            nameOf: (d) => shortName(d.name, project.name),
            onChoose: () => {},
            onPoint: () => {},
          }}
          current={against.id}
          onChoose={(d) => {
            onAgainst(d.id);
            close();
          }}
          onClose={(refocus) => {
            close();
            if (refocus) btn.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </>
  );
}
