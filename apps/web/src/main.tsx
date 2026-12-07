import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
// Design system v1.1.0 (copies; don't edit here: change ~/.claude/design-system and sync).
import './styles/tokens.css';
import './styles/scrollbars.js';
import './styles/app.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
