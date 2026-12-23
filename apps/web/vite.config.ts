import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { offline } from './offline.ts';

export default defineConfig({
  plugins: [react(), offline()],
  // Design system: local-only. Bound to localhost; 5174 so it can run next to easement-map (5173).
  server: { host: 'localhost', port: 5174, strictPort: true },
  preview: { host: 'localhost', port: 4174, strictPort: true },
});
