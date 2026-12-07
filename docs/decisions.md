# Decisions

Newest first. Record a decision the moment it is made.

## 2026-12-07 — Starting stack and scope

- **Single-user, local-only for now.** First user is one reviewer (the owner's boss). No accounts, no server:
  the web app reads drafts in the browser and saves nothing. Confidential drafts never leave the machine.
- **TypeScript everywhere, one npm-workspaces monorepo.** Same conventions as easement-map (Node 24+, TypeScript 6,
  React 19, Vite, Vitest). TypeScript is pinned to 6.0: 7.x ships a native compiler binary, and Smart App Control
  on the work laptop blocks unsigned native code.
- **The engine is a pure package** (`@redline/diff-core`) with no DOM or Node APIs, so the web app, a future
  React Native app, a Word add-in and a server can all run the same code. `@redline/docx` uses fflate and
  @xmldom/xmldom (not the browser's DOMParser) for the same reason.
- **Mobile: React Native via Expo, later.** The app is styled text in a scrolling view; native Swift/Kotlin isn't
  worth two codebases. Individual native modules (e.g. Apple Pencil markup) can be added to the Expo app if needed.
- **Desktop: web app first, then a Word add-in** (lawyers live in Word; add-ins are web tech). A standalone
  Electron/Tauri app only if offline or on-prem use is asked for.
- **Design system v1.1.0** (`~/.claude/design-system`): `tokens.css` and `scrollbars.js` are copied into
  `apps/web/src/styles`. Redline colors reuse existing tokens: insertions `--color-info` (blue, double underline),
  deletions `--color-error` (red, strikethrough). Primary-button text uses `--color-bg` because the system has no
  "on-primary" token yet.

## Engine behaviour (v0.1)

- Paragraphs are aligned first (identical paragraphs, ignoring whitespace, anchor the alignment). Inside each gap,
  removed and added paragraphs that share enough words (≥ 50%, or ≥ 30% when exactly one replaced one) are shown as
  one edited paragraph with a word-level diff; the rest are whole-paragraph additions and removals.
- Words keep punctuation that sits between letters or digits, so `$1,000 → $1,200` and `3.1 → 3.2` change as whole
  words, not as `000 → 200`.
- Blank paragraphs are dropped. Existing tracked changes in an input are read as if accepted.

## Later (not built)

- **Change history across people ("git log" for drafts), with SSO.** Needs accounts and a server: Postgres,
  encrypted file storage, SSO/SAML (WorkOS or Auth0). Each upload becomes a version with an author; any two versions
  can be compared.
- **Export:** `.docx` with real tracked changes (accept/reject in Word) and PDF. Open-Xml-PowerTools' WmlComparer
  (MIT) is the quality bar to compare against.
- **Engine gaps:** automatic list numbering (`1.`, `(a)`) isn't in the text yet, so renumbering isn't detected;
  moved paragraphs show as removed + added; headers, footers, footnotes and comments are skipped; formatting-only
  changes are not reported. PDF input needs text extraction (and OCR for scans).
