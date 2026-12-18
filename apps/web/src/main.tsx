import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { restoreSidebar } from './components/sidebarWidth.ts';
import { restoreSettings } from './settings.ts';
// Design system v3.6.0 (copies; don't edit here: change ~/.claude/design-system and sync). Font first, then the
// system's tokens and components, then this app's own styles.
import '@fontsource-variable/inter';
// Headings are Libre Baskerville (Redline only, app.css "headings").
import '@fontsource/libre-baskerville/400.css';
import '@fontsource/libre-baskerville/600.css';
import '@fontsource/libre-baskerville/700.css'; // the pages' draft tags (Figma, Project Kepler)
import './styles/tokens.css';
import './styles/components.css';
import './styles/scrollbars.js';
import './styles/app.css';
import './styles/workspace.css';
import './styles/issues.css';
// Last, so the phone's rules win over the ones they adjust.
import './styles/phone.css';

// The remembered sidebar width, in place before the first paint.
restoreSidebar();
// The chosen theme and document setting, likewise.
restoreSettings();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
