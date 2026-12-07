# Decisions

Newest first. Record a decision the moment it is made.

## 2026-12-07 — Changes as soft highlights

- **Insertions and deletions are tinted highlights** (owner's request, from a reference screenshot): insertions
  green text on a pale green ground, no underline; deletions red text on a pale red ground, struck through. Small
  rounded pills, a hairline gap between a deletion and the insertion that replaces it. Uses the tag palette
  (`--t-green-*`, `--t-red-*`), with the background tints at 60% strength (owner found the full tint harsh). The text is
  darker than the tag ink (owner: green on green was hard to read): each tag ink mixed toward `--ink`, set so green
  and red have about the same lightness (#25522e and #73271e in light mode, both above 8:1 contrast). This replaces the blue double-underline insertions of the original legal-redline
  convention; deletions keep the strikethrough so the two still differ without colour.

## 2026-12-07 — Every small edit is tracked, never a whole-paragraph replacement

- **A paragraph with many small edits must show each one** (owner's boss's requirement: an earlier home-made tool
  struck out a paragraph with ~20 edits and retyped it, hiding the edits). The word-level diff already did this;
  the failure was in pairing, which decides whether an old and a new paragraph are "the same paragraph, edited".
  Two fixes: (1) pairing is an order-preserving best-total match instead of first-come greedy, so one paragraph
  can't take another's partner; (2) the ≥ 30% bar, which applied only when exactly one paragraph replaced one,
  now applies in any short stretch (≤ 3 paragraphs a side) between two fixed points (unchanged paragraphs or
  confident pairs), so a heavily negotiated clause next to another edited clause is still one edited paragraph.
- **A wholesale rewrite stays deletions + insertions**: stretches longer than 3 paragraphs a side keep the ≥ 50%
  bar, and paragraphs sharing < 30% of their words are never paired, because an inline diff of unrelated text is
  noise. Unrelated legal paragraphs score about 25% on shared words like "the" and "shall".

## 2026-12-07 — Activity tab

- **Activity is a timeline of comparisons** (owner's request, after a CRM-style activity feed): a fourth tab on the
  result screen, read like a chat (owner's request): oldest at the top, newest just above the note box, grouped by day (Today · Yesterday · month). Each entry: a generic person icon, "**You**
  compared **draft 2** with **draft 1** · 8 changes", the time (UTC), the first two changes one line each (clause,
  then the words struck → inserted), "Show N more changes", and any notes saved under it. Clicking a change opens it
  in place, as the Changes tab does; clicking an older entry's draft name reopens that comparison.
- **The author is "You"** until there are accounts; each run stores its author so SSO can fill in real names later.
- **Notes**: a box pinned to the bottom of the tab, as in a chat, saves a note under the comparison being viewed
  (Enter saves, Shift+Enter starts a new line, as in a chat). The timeline scrolls on its own above it and opens scrolled to the newest entry. A comparison
  can have several notes; they aren't editable yet.
- **Kept until the tab closes**, like the sidebar's comparisons, because the app saves nothing (see "Starting stack").
  Keeping activity between visits means storing excerpts of the drafts, so it waits for that decision.
- **Change summaries come from the engine** (`summarizeChanges` in `@redline/diff-core`), so a mobile app or Word
  add-in shows the same lines. A clause is "number. Heading." at the start of a paragraph; without one the paragraph
  number is shown ("¶ 2"). An edit shows its first change only, with attached symbols ("$4,500") and, for a bare
  number, the next word ("1 March → 15 March"). Excerpts are cut at 60 characters.

## 2026-12-07 — Real-size pages, design system v2, no disclaimers

- **Drafts are drawn on real pages** (owner's request): each draft at its own page size and margins, font and
  paragraph spacing (line spacing, space after), read from the .docx (`w:sectPr`, `docDefaults`, the Normal style).
  **A4 with 1-inch margins when a file doesn't say**; the samples are A4, Times New Roman 12pt, 1.08 lines, 8pt
  after. Pages break between lines the way Word does (a paragraph can run onto the next page) and are scaled down
  as a whole to fit the window; the title bar says "N pages · A4 · 63%". Word's exact line breaks aren't promised:
  fonts the machine lacks fall back, and widow/orphan control and keep-with-next aren't applied yet.
- **Side by side is two independent documents**, each in its own scrolling desk, kept in step by matching
  paragraphs (the same text sits at the same height a third of the way down; in between, positions are
  interpolated, so text only one draft has simply takes its own room). Pointing at a paragraph lights up its
  counterpart. This replaces the single grid with hatched gaps. Inline redline is one paginated document too.
- **Design system v2 ("Hours Check style")**: the system was brought in line with hours-recon's web screen (the
  reference app) and easement-map: Inter, warm monochrome, ink primary button, white cards, pill tabs, KPI cards,
  table cards. The app now uses its shell (sidebar navigation, top bar, head, tabs, cards); the drafts are chosen in
  a card in the main area, not the sidebar. Motion tokens moved into the design system.
- **Ink sidebar** (owner's choice of direction, same day): tools share one style, but Redline and Hours Check looked
  identical side by side. Rather than accent colours (the owner prefers monochrome), the design system (v2.3.0) lets
  each tool pick its sidebar tone; Redline's is inverted ink, Hours Check keeps the default. Distinct logo marks later.
- **No "synthetic data" or "private to this computer" labels** (owner's request). This departs from the design
  system's rule that synthetic data is labelled on every results view; the sample drafts are named "Equipment lease –
  draft 1/2" and the sample file says the text is invented.

## 2026-12-07 — Light mode, side-by-side view, motion

- **Light mode only for now** (owner's request). `apps/web/index.html` sets `data-theme="light"` and
  `color-scheme: light`; the design system's dark tokens stay unused. Remove both to follow the OS again.
- **Side by side looks like two Word documents** (owner's request, same day): two white pages with a soft shadow on a
  grey desk, each with a title bar (file name, Original / Revised), Word-like margins with paragraph numbers and a
  change bar in the left margin, and each page in its own document's body font and size (read from the .docx's
  default paragraph style and theme; samples and unknowns fall back to Times New Roman 12pt). Paragraph formatting
  (bold, indents, alignment, list numbers) is not reproduced yet.
- **Side by side is the default view.** Tabs: Side by side · Inline redline · Changes. Side by side puts the original
  (deletions struck) on the left and the revised (insertions underlined) on the right, one grid row per paragraph so
  both columns line up and scroll together, with each draft's paragraph numbers and a hatched gap where a paragraph
  exists in only one draft. The column headers stick to the top. The app remembers the last document view; a row in
  Changes opens it at that paragraph, which flashes.
- **Motion follows easement-map**, because the design system (v1.1.0) specifies only the scrollbar fade, and that
  fade came from easement-map. Curves `--ease` `cubic-bezier(0.55, 0, 0.17, 1)` and `--ease-back` (its reverse, for
  exits); 220 / 480 / 820ms. Hover colors ease (220ms); buttons press to 97%; sections rise 10px and fade in, 60ms
  apart; rows fade in one after another (first screenful); the tab underline slides (380ms); a new tab's content
  slides 20px in from its side (360ms); the expander opens on `--ease` and folds on `--ease-back` (340ms). All of it
  off under the system's reduce-motion setting. These tokens live in `apps/web/src/styles/app.css` until they are
  added to the design system.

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
  removed and added paragraphs that share enough words (≥ 50%, or ≥ 30% within a short stretch between fixed points;
  see "Every small edit is tracked") are shown as one edited paragraph with a word-level diff; the rest are
  whole-paragraph additions and removals.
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
