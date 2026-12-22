# Redline

Redlining tool: compares two drafts of a legal document and shows the changes. Currently single-user and
local-only (one reviewer); see `docs/decisions.md` for the stack, scope and what's planned.

Design system: v3.8.1 — follow ~/.claude/design-system/DESIGN.md; the copies are not edited here.
(Copies: `apps/web/src/styles/tokens.css`, `components.css`, `scrollbars.js` and `segmented.js`; app styles in `app.css`.)

## Working rules
- Keep `docs/decisions.md` current: record a decision the moment it is made.
- `packages/diff-core` and `packages/docx` must stay free of DOM and Node APIs so they also run in React Native.
- Engine changes come with tests (`npm test`). Use invented text in tests and samples; never commit real drafts
  (`samples/private/` is git-ignored for local trials).
- Environment: Windows 11, no admin rights, Smart App Control on (blocks unsigned native binaries). TypeScript is
  pinned to 6.0 for that reason. Dev server: `npm run dev` → http://localhost:5174.
- The owner's everyday copy is the built one, `npm start`, on that same port (saved projects belong to the address), so only
  one of the two runs at a time. While it runs, work on port 5175 (`web-5175`); it shows code changes once restarted.
