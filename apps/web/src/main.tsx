import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { restoreSidebar } from './components/sidebarWidth.ts';
import { checkMachine } from './components/workspace/effects.ts';
import { watchThumbs } from './components/workspace/thumbBlur.ts';
import { restoreSettings } from './settings.ts';
// Design system v3.8.1 (copies; don't edit here: change ~/.claude/design-system and sync). Font first, then the
// system's tokens and components, then this app's own styles.
import '@fontsource-variable/inter';
// Headings are Libre Baskerville (Redline only, app.css "headings").
import '@fontsource/libre-baskerville/400.css';
import '@fontsource/libre-baskerville/600.css';
import '@fontsource/libre-baskerville/700.css'; // the pages' draft tags (Figma, Project Kepler)
import './styles/tokens.css';
import './styles/components.css';
import './styles/scrollbars.js';
import './styles/segmented.js';
import './styles/app.css';
import './styles/workspace.css';
import './styles/issues.css';
import './styles/points-outline.css';
// Last, so the phone's rules win over the ones they adjust.
import './styles/phone.css';

// The remembered sidebar width, in place before the first paint.
restoreSidebar();
// The chosen theme and document setting, likewise.
restoreSettings();
// A machine too slow for them does without the blurs.
checkMachine();
// Page thumbnails smear as they move, whatever moves them.
watchThumbs();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Installed as an app, Redline opens without its server (offline.ts). Not while developing, where a kept copy would get
// in the way: one left by the built app, on the same address, is let go.
if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('Not kept for offline use', e)));
  } else {
    void navigator.serviceWorker.getRegistrations().then((all) => all.forEach((r) => void r.unregister()));
  }
}
