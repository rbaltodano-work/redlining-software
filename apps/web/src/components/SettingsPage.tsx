// Settings: the app's theme (System · Light · Dark), and under it whether documents follow a dark theme. Comments: the
// name on the viewer's comments. Then Data:
// starting over with every project cleared (asked twice: the button turns into a confirm).
import { Monitor, Moon, Sun } from 'lucide-react';
import { useId, useState, type FocusEvent, type PointerEvent } from 'react';
import { useSettings, type Theme } from '../settings.ts';
import { Segmented } from './ui.tsx';

export function SettingsPage({ onStartOver }: { onStartOver: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const { settings, update } = useSettings();
  const docTip = useCursorTip();
  const tipId = useId();

  return (
    <main className="page">
      <div className="page-inner settings">
        <header className="page-head">
          <div className="page-head-text">
            <h1 className="page-title">Settings</h1>
            <p className="page-sub">Kept in this browser.</p>
          </div>
        </header>

        <section className="card">
          <div className="card-head">
            <h2>Appearance</h2>
          </div>
          <div className="card-body settings-list">
            <div className="settings-row">
              <span>Theme</span>
              <Segmented<Theme>
                label="Theme"
                value={settings.theme}
                onChange={(theme) => update({ theme })}
                options={[
                  { id: 'system', label: 'System', icon: <Monitor size={15} strokeWidth={1.7} aria-hidden="true" /> },
                  { id: 'light', label: 'Light', icon: <Sun size={15} strokeWidth={1.7} aria-hidden="true" /> },
                  { id: 'dark', label: 'Dark', icon: <Moon size={15} strokeWidth={1.7} aria-hidden="true" /> },
                ]}
              />
            </div>
            <label className="switch-row" {...docTip.props}>
              <span>Document Dark Mode</span>
              <input
                type="checkbox"
                role="switch"
                className="switch"
                checked={settings.docDark}
                onChange={(e) => update({ docDark: e.target.checked })}
                aria-describedby={tipId}
              />
            </label>
            <span id={tipId} className="sr-only">
              Allow Documents to match app theme
            </span>
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Comments</h2>
          </div>
          <div className="card-body settings-list">
            <label className="settings-row">
              <span>
                Your Name
                <span className="settings-hint">On the comments you write, and seen by whoever opens the Word file. Those already written keep the name they have.</span>
              </span>
              <input className="settings-name" value={settings.author} placeholder="Not set" autoComplete="name" onChange={(e) => update({ author: e.target.value })} />
            </label>
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Data</h2>
          </div>
          <div className="card-body settings-list">
            <div className="settings-row">
              <span>
                Start Over
                <span className="settings-hint">Clears every project and comparison, then opens one project with a single sample draft.</span>
              </span>
              {confirming ? (
                <span className="settings-confirm">
                  <button className="btn small ghost" onClick={() => setConfirming(false)}>
                    Cancel
                  </button>
                  <button className="btn small danger" onClick={onStartOver} autoFocus>
                    Clear Everything
                  </button>
                </span>
              ) : (
                <button className="btn small" onClick={() => setConfirming(true)}>
                  Start Over
                </button>
              )}
            </div>
          </div>
        </section>
      </div>
      <span
        className={docTip.on ? 'cursor-tip shown' : 'cursor-tip'}
        style={{ left: docTip.at?.x ?? 0, top: docTip.at?.y ?? 0 }}
        aria-hidden="true"
      >
        Allow Documents to match app theme
      </span>
    </main>
  );
}

/**
 * A tip that follows the pointer while it's over the element (keyboard focus shows it under the element). Only the
 * picture of the tip: screen readers get the same text through aria-describedby.
 */
function useCursorTip() {
  // Where it is, kept when it's put away so it fades out in place rather than from the window's corner.
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const [on, setOn] = useState(false);
  const show = (x: number, y: number) => {
    setAt({ x, y });
    setOn(true);
  };
  const follow = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    show(e.clientX + 14, e.clientY + 18);
  };
  return {
    at,
    on,
    props: {
      onPointerEnter: follow,
      onPointerMove: follow,
      onPointerLeave: () => setOn(false),
      onFocus: (e: FocusEvent<HTMLElement>) => {
        if (!e.target.matches(':focus-visible')) return;
        const box = e.currentTarget.getBoundingClientRect();
        show(box.left + 12, box.bottom + 6);
      },
      onBlur: () => setOn(false),
    },
  };
}
