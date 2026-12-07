# Redline

Redlining tool: compares two drafts of a legal document and shows the changes. Currently single-user and
local-only (one reviewer); see `docs/decisions.md` for the stack, scope and what's planned.

Design system: v1.1.0 — follow ~/.claude/design-system/DESIGN.md; theme file is a copy, don't edit it here.
(Copies: `apps/web/src/styles/tokens.css` and `scrollbars.js`.)

## Working rules
- Keep `docs/decisions.md` current: record a decision the moment it is made.
- `packages/diff-core` and `packages/docx` must stay free of DOM and Node APIs so they also run in React Native.
- Engine changes come with tests (`npm test`). Use invented text in tests and samples; never commit real drafts
  (`samples/private/` is git-ignored for local trials).
- Environment: Windows 11, no admin rights, Smart App Control on (blocks unsigned native binaries). TypeScript is
  pinned to 6.0 for that reason. Dev server: `npm run dev` → http://localhost:5174.
