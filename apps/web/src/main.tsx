import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
// Design system v2.3.0 (copies; don't edit here: change ~/.claude/design-system and sync). Font first, then the
// system's tokens and components, then this app's own styles.
import '@fontsource-variable/inter';
import './styles/tokens.css';
import './styles/components.css';
import './styles/scrollbars.js';
import './styles/app.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
