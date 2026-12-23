// The viewer's settings: the app's theme and whether documents follow it. Kept per viewer in localStorage and put on
// <html> before first paint (restoreSettings): data-theme="light|dark" (none follows the OS, tokens.css) and
// data-doc-theme="app" when documents may turn dark with the app (app.css "Paper").
import { useState } from 'react';

export type Theme = 'system' | 'light' | 'dark';
export interface Settings {
  theme: Theme;
  /** Off: documents stay white paper with black ink in dark mode too. */
  docDark: boolean;
  /** The name on the viewer's comments; empty until the first one asks for it. */
  author: string;
}

const KEY = 'redline.settings.v1';
const DEFAULTS: Settings = { theme: 'system', docDark: false, author: '' };

function read(): Settings {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Settings> | null;
    return {
      theme: v?.theme === 'light' || v?.theme === 'dark' ? v.theme : 'system',
      docDark: v?.docDark === true,
      author: typeof v?.author === 'string' ? v.author : '',
    };
  } catch {
    return DEFAULTS;
  }
}

/** An installed app's title bar (index.html): the canvas colours, app.css --parchment and --dark-page. */
const BAR = { light: '#f7f3e9', dark: '#120f0c' };

function apply(s: Settings) {
  const root = document.documentElement;
  if (s.theme === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', s.theme);
  if (s.docDark) root.setAttribute('data-doc-theme', 'app');
  else root.removeAttribute('data-doc-theme');
  // One for each of the system's themes; a theme chosen here is the same in both.
  for (const m of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    m.content = BAR[s.theme === 'system' ? (m.media.includes('dark') ? 'dark' : 'light') : s.theme];
  }
}

export function restoreSettings() {
  apply(read());
}

/** The settings, and a setter that saves them and eases every colour to the new theme (.theme-fade, tokens.css). */
export function useSettings() {
  const [settings, setSettings] = useState(read);
  function update(patch: Partial<Settings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Blocked storage: the choice holds until the tab closes.
    }
    if (next.theme === settings.theme && next.docDark === settings.docDark) return;
    const root = document.documentElement;
    root.classList.add('theme-fade');
    apply(next);
    window.setTimeout(() => root.classList.remove('theme-fade'), 600);
  }
  return { settings, update };
}
