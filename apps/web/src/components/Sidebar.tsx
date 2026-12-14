// The sidebar (design system §3 "The sidebar navigates", from Prodometer): Redline's mark and name, then Projects with
// the projects hanging under it, each opening its Home tab; a project's own pages are its tabs (ProjectHeader). The
// plus beside Projects starts a new one on the Compare page. Its edge resizes it or folds it to its icons
// (sidebarWidth.ts); folded, each row's name shows beside it.
import { FolderOpen, Plus, Settings } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { projectUnreviewed, type Project, type Run } from '../model.ts';
import { FOLDED, useSidebarWidth } from './sidebarWidth.ts';
import { useFold } from './useFold.ts';
import { formatCount, plural } from './ui.tsx';

export type Place = 'compare' | 'project' | 'activity' | 'settings';

export function Sidebar({
  place,
  projects,
  runs,
  currentProjectId,
  onNewProject,
  onOpenProject,
  onSettings,
}: {
  place: Place;
  projects: Project[];
  runs: Run[];
  /** The project open. */
  currentProjectId: number | null;
  /** The plus beside Projects: the Compare page with both slots empty, for a new project. */
  onNewProject: () => void;
  onOpenProject: (id: number) => void;
  onSettings: () => void;
}) {
  const { folded, unfold, handleProps } = useSidebarWidth();
  const list = useFold<HTMLUListElement>();
  const tip = useSidebarTip(folded);
  const waiting = projects.reduce((n, p) => n + projectUnreviewed(p, runs), 0);
  // Newest first, like Prodometer's projects: the project just started is at the top.
  const newestFirst = [...projects].reverse();
  const inProject = place === 'project';

  // Folded, there's no room for the projects: pressing Projects unfolds the sidebar with them open.
  function pressProjects() {
    if (folded) {
      unfold();
      if (!list.open) list.toggle();
    } else {
      list.toggle();
    }
  }

  return (
    <>
      <nav
        className={folded ? 'sidebar sidebar-folded' : 'sidebar'}
        aria-label="Places"
        onPointerOver={(e) => tip.show(e.target)}
        onPointerLeave={tip.hide}
        onFocus={(e) => tip.show(e.target)}
        onBlur={tip.hide}
        onScroll={tip.hide}
      >
        <div className="sidebar-brand">
          <span className="sidebar-mark" aria-hidden="true">
            R
          </span>
          <span className="sidebar-name">Redline</span>
        </div>

        <ul className="nav">
          <li className="nav-group">
            <div className="nav-parent">
              <button
                className="nav-item"
                aria-expanded={list.open}
                aria-controls="nav-projects"
                onClick={pressProjects}
                data-tip={waiting > 0 ? `Projects · ${formatCount(waiting)} to review` : 'Projects'}
              >
                <FolderOpen className="nav-icon" aria-hidden="true" />
                <span className="nav-label">Projects</span>
                {waiting > 0 && (folded || !list.open) && (
                  <span className="nav-count attention" aria-label={`${plural(waiting, 'change')} to review`}>
                    {waiting > 99 ? '99+' : waiting}
                  </span>
                )}
              </button>
              <button className="nav-add" aria-label="New project" title="New project" onClick={onNewProject}>
                <Plus aria-hidden="true" />
              </button>
            </div>
            {list.shown && !folded && (
              <ul
                ref={list.ref}
                id="nav-projects"
                aria-label="Projects"
                className="nav nav-sub"
                data-motion={list.motion ?? undefined}
                style={{ '--n': Math.max(newestFirst.length, 1) } as CSSProperties}
              >
                {newestFirst.length === 0 ? (
                  <li style={{ '--i': 0 } as CSSProperties}>
                    <span className="nav-item faint">None yet</span>
                  </li>
                ) : (
                  newestFirst.map((project, i) => {
                    const left = projectUnreviewed(project, runs);
                    return (
                      <li key={project.id} style={{ '--i': i } as CSSProperties}>
                        <button
                          className="nav-item"
                          aria-current={inProject && project.id === currentProjectId ? 'page' : undefined}
                          onClick={() => onOpenProject(project.id)}
                          title={`${project.name || 'New Project'} · ${plural(project.drafts.length, 'draft')}`}
                        >
                          <span className="nav-label">{project.name || 'New Project'}</span>
                          {left > 0 && (
                            <span className="status-dots sm">
                              <span className="status-dot warn" title={`${plural(left, 'change')} to review`}>
                                {left > 99 ? '99+' : left}
                                <span className="sr-only"> to review</span>
                              </span>
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
            )}
          </li>
        </ul>

        <ul className="nav sidebar-foot">
          <li>
            <button
              className="nav-item"
              aria-current={place === 'settings' ? 'page' : undefined}
              onClick={onSettings}
              data-tip="Settings"
            >
              <Settings className="nav-icon" aria-hidden="true" />
              <span className="nav-label">Settings</span>
            </button>
          </li>
        </ul>
      </nav>
      {/* The sidebar's edge, outside it so its scrolling can't move or clip it. */}
      <div className="sidebar-handle" {...handleProps} />
      <span className={tip.at ? 'sidebar-tip shown' : 'sidebar-tip'} style={{ top: tip.at?.y ?? 0, left: FOLDED + 8 }} aria-hidden="true">
        {tip.at?.text}
      </span>
    </>
  );
}

/**
 * While the sidebar is folded, the name of the row under the pointer or the keyboard (its data-tip) and where to show
 * it. Each row's name is still its button's own text for screen readers; this is only the picture of it.
 */
function useSidebarTip(folded: boolean) {
  const [at, setAt] = useState<{ text: string; y: number } | null>(null);
  useEffect(() => {
    if (!folded) setAt(null);
  }, [folded]);
  const show = (target: EventTarget) => {
    const row = target instanceof Element ? target.closest<HTMLElement>('[data-tip]') : null;
    if (!folded || !row) return setAt(null);
    const box = row.getBoundingClientRect();
    setAt({ text: row.dataset.tip ?? '', y: box.top + box.height / 2 });
  };
  return { at, show, hide: () => setAt(null) };
}
