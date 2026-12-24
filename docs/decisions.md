# Decisions

Newest first. Record a decision the moment it is made.

## 2026-12-12 — Settings: theme and Document Dark Mode

- **A Settings place** at the foot of the sidebar (owner's request). Appearance card: **Theme** (System · Light ·
  Dark, a segmented control; System follows the OS as before) and under it a **Document Dark Mode** switch.
- **Documents are white paper by default**, even in dark mode; Document Dark Mode (off by default) lets them take the
  app's theme. Replaces "the drafts' pages turn charcoal in dark mode too" below. Hovering the switch shows a tip that
  follows the pointer: "Allow Documents to match app theme" (also its accessible description).
- Kept per viewer in localStorage (`redline.settings.v1`), put on `<html>` before first paint (`data-theme`,
  `data-doc-theme="app"`). Changing the theme eases every colour over 600ms (`.theme-fade`).
- The pointer-following tip (`.cursor-tip`) is Redline's own for now; not yet in the design system.

## 2026-12-12 — Draft pages and the flight into review

- **The drafts are chosen as pages** (owner's idea): two blank A4 pages, Original and Revised, with a dashed edge,
  faint placeholder lines and a small "Drop a .docx here · Choose file" card. Choosing a draft fills its page with
  the draft's real first page (its own size, margins and font), the text fading in line by line. The page to fill
  next breathes, in the draft tag's sage green at 60% (owner's call; it was the focus blue). A swap button sits between them; dropping two files at once still fills both.
- **Compare carries the pages into the review**: copies of the two pages fly onto the first pages of the side-by-side
  view (inline: both onto the one page, the original fading) in 560ms while the changes list rises in; the real
  pages cross-fade in, then the view glides to the first change. About 0.9s in all. Nothing moves under
  reduce-motion. Added to the design system as "a carried thing" (v3.6.0).

## 2026-12-12 — Prodometer's grounds, light and dark

- **Background colours match Prodometer** (owner's request): the design system's neutral ground (v3.5.0,
  `data-ground="neutral"` on `<html>`): white cards on `#f5f4f1` in light mode, charcoal `#151515` / `#1d1d1d` in dark.
  Accents, status and change colours stay the design system's.
- **Dark mode is back**, following the OS. Replaces "light mode only" from 2026-12-07; the drafts' pages turn
  charcoal in dark mode too.

## 2026-12-12 — Prodometer's sidebar, now in the design system (v3.4.0)

- **The sidebar replaces the icon rail** (owner's request: look and work like Prodometer's, and be part of the design
  system). Places: Compare drafts, Comparisons, History. The comparisons of this session hang under Comparisons, newest
  first, each with an orange status dot counting its changes still to review; pressing Comparisons folds them open or
  closed (the plus beside it starts a new comparison with empty slots). With the list closed or the sidebar folded,
  Comparisons shows a red count of everything still to review.
- **Resize and fold** as in Prodometer: drag the edge (200–360px), past 132px it folds to its icons; double-click,
  or ←/→, Enter, Home, End on the focused edge. Kept per viewer in localStorage (`redline.sidebar-width.v1`).
  Always folded under 800px. Folded, each row's name shows beside it.
- **Not ported**: Prodometer's drag-to-reorder of places and projects (few places here), its search button (nothing
  to search yet) and workspace menu.

## 2026-12-12 — Guided review flow, design system v3.3.0

- **Every screen's primary button is the next step** (owner's request: Litera's UI is archaic, the next step should
  be obvious). The flow is choose drafts → **Compare drafts** → **Next change** (repeated) → **Compare next draft**.
- **Review is one screen, no tabs**: the changes listed on the left (clause, the words struck → inserted, a tick once
  opened), the drafts on the right. A comparison opens on its first change. **Next change** / J and K step through;
  the change being read stays tinted in both drafts, and clicking a changed paragraph in a draft selects it. A meter
  counts "N of M reviewed"; the rail's Review button carries a red badge with the changes still unopened. Side by
  side / Inline is a segmented control in the head. Replaces the Side by side · Inline redline · Changes · Activity
  tabs and the KPI cards.
- **"Reviewed" means opened**, kept per comparison until the tab closes. No explicit accept/reject yet.
- **Compare next draft** puts the draft just reviewed in the Original slot, the usual next round of a negotiation.
- **Compare page**: numbered slots (1 Original · 2 Revised), a swap button, dropping two files at once fills both
  (older file = original), a line under the slots saying what's left to do, and the comparisons from this session
  in a table. The primary button takes focus once both drafts are in.
- **Activity moved to History** (a rail place); notes are saved there under the comparison open in Review.
- **Sample drafts are tagged** ("Sample drafts", orange) in the review head, per the design system's
  synthetic-data rule.
- **Design system v3.3.0** (Palatinate style): the ink sidebar, top bar and breadcrumbs are replaced by the 64px icon
  rail; icons are Lucide (`lucide-react`). The document page class is now `.doc-page`, because v3 uses `.page` for
  the page layout.

## 2026-12-07 — Changes as soft highlights

- **Insertions and deletions are tinted highlights** (owner's request, from a reference screenshot): insertions
  green text on a pale green ground, no underline; deletions red text on a pale red ground, struck through. Small
  rounded pills, a hairline gap between a deletion and the insertion that replaces it. Uses the tag palette
  (`--t-green-*`, `--t-red-*`), with the background tints at 60% strength (owner found the full tint harsh). The text is
  darker than the tag ink (owner: green on green was hard to read): each tag ink mixed toward `--ink`, set so green
  and red have about the same lightness (#25522e and #73271e in light mode, both above 8:1 contrast). This replaces the blue double-underline insertions of the original legal-redline
  convention; deletions keep the strikethrough so the two still differ without colour.

## 2026-12-07 — Every small edit is tracked, never a whole-paragraph replacement

- **A paragraph with many small edits must show each one** (the first reviewer's requirement: an earlier home-made tool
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

- **Single-user, local-only for now.** First user is one reviewer. No accounts, no server:
  the web app reads drafts in the browser and saves nothing. Confidential drafts never leave the machine.
- **TypeScript everywhere, one npm-workspaces monorepo.** Same conventions as easement-map (Node 24+, TypeScript 6,
  React 19, Vite, Vitest). TypeScript is pinned to 6.0: 7.x ships a native compiler binary, and Smart App Control
  on the development computer blocks unsigned native code.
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
- **Export, beyond the first cut** (built 2026-12-14, see "Export and email"): paragraph formatting, list numbering,
  headers and footers in the Word file; the draft's own fonts embedded in the PDF. Open-Xml-PowerTools' WmlComparer
  (MIT) is the quality bar to compare against.
- **Engine gaps:** automatic list numbering (`1.`, `(a)`) isn't in the text yet, so renumbering isn't detected;
  moved paragraphs show as removed + added; headers, footers, footnotes and comments are skipped; formatting-only
  changes are not reported. PDF input needs text extraction (and OCR for scans).

## 2026-12-12 — Compare page is a centred stage

With the sidebar in place, the Compare page's card, left-aligned head and session table made it read as a cramped
form. It is now a stage: title, the two pages (sized to the window, up to 380px wide) and one Compare button with
the next-step line, all centred in the space right of the sidebar. Dropping files anywhere on the page works. The
session table is gone: past comparisons are listed in the sidebar.

## 2026-12-12 — The two drafts are a deck

On the Compare stage the drafts are now stacked like cards: one in front, square on; the other behind, turned 4° so
its corner shows. Drag the front page aside, use the Original / Revised buttons under the deck, or click the corner
behind, to bring the other forward. After the original is chosen, the revised page comes forward by itself. Once
both are in, clicking the page compares (as does the button), and both pages fly off the deck into the side-by-side
review, turning square as they go.

## 2026-12-12 — Review: a stack beside the changes, side by side without them

The review has two views. **Changes** (the default, and where a new comparison lands): the revised draft, marked
up, lies on top of the original's first page, which is turned so its corner shows; the list of changes sits on the
right. Clicking the stack (anywhere but a change) lays the drafts **side by side** and closes the list; the
"Changes" button or Escape brings it back. The stack's two top pages fly apart into place. The Inline / Side by side
toggle is replaced by these two views (the stack's front page is the inline redline). Pages now lie straight on
the ground, with no grey desk or card around them: rounded corners, a soft shadow, and a hairline (24px either
side) between the two drafts. The columns switch at once rather than easing, since the pages rescale with them.

## 2026-12-12 — Draft pages side by side until both are in

The Compare page's two pages now start side by side, each blank but for "Click to Upload Document" and the accepted type
(.docx). They enter one after the other (120ms apart), settling from 105% to 100% on cubic-bezier(0.55, 0, 0.17, 1).
Once both drafts are chosen, the pages gather into the deck (revised in front, original turned behind), moving on
the same curve; the Original / Revised buttons appear under it. Removing a draft spreads them out again.

## 2026-12-12 — Pages stack only on Compare; changes list on the left, unstyled

The Compare page no longer gathers the drafts into a deck: the two pages stay side by side until Compare is
pressed, and only then do they stack, as they fly into the review. In the review the stack is on the right and the
list of changes on the left. The list is just its items: no card, no borders or rules, 24px between items, the
current one marked by the accent bar and the rest slightly quieter. The progress bar is gone (the "N of M reviewed"
count stays), and the kind filters are plain words with their colour dot.

## 2026-12-12 — No gestures on document text; narrower list of changes

Reviewers click and drag on a draft to select text (to copy or quote a clause), so the drafts' text carries no
gestures: clicking the top page of the stack no longer spreads it. Only the corner of the page beneath does, along
with the Changes / Side by side toggle and Escape. The list of changes is narrower (240px, from 300, with 32px
before the drafts) so the pages get the room; the sidebar keeps the design system's widths.

## 2026-12-12 — Position as "1 of 8" with a ring

The foot of the list of changes says "1 of 8" (not "Change 1 of 8") beside a small ring that fills as the reviewer
moves through the list, like a context gauge. The "N of M reviewed" count at the top of the list is gone: it said
the same thing twice.

## 2026-12-12 — Projects and the Timeline

Comparisons now belong to **projects**: one deal or document over time, listed under Projects in the sidebar.
Comparing two drafts starts a project (named from the draft names, without "draft 2", "v3", "final"); "Add next
draft" (from the review or the timeline) adds a draft to it, compared with its latest.

Each project has a **Timeline**: its drafts left to right by date, a dot each with the name and date under it, and
between two dots their comparison (number of changes, how far its review got), which a click opens. Each dot is a
ring with a dot inside; the latest draft's ring is dotted, in the accent, with a soft pulse leaving it. Pointing at
a dot raises a small card of the draft's first page above it, tipped -6° (as Easement Map shows a scan's
thumbnail); clicking opens the whole draft.

**Dates** are read from the draft itself where it can be (`findDocumentDate` in packages/docx: the opening
paragraphs, a date beside "dated", "made on", "as of", "draft" and the like winning over a bare one; numeric dates
month first unless the first number can only be a day). Failing that, Word's last-saved date (docProps/core.xml),
then the file's date. The timeline says where each date came from and a click on it edits it; a changed date
reorders the line, and the stretches between dots are the new neighbours.

**Kept in this browser** (IndexedDB, `store.ts`): projects, their drafts as read (text and page layout, not the
.docx files) and each comparison's review progress and notes. Nothing leaves the computer. Not yet: comparing any
two drafts of a project (rather than neighbours), deleting a draft or project, moving a draft between projects.

## 2026-12-12 — Project tabs: Review and History

A project is one screen with tabs, as Prodometer's project page: its name (a click renames it), a line about the
open tab, the tab's actions, then **Review** (the comparison open, or else the two latest drafts) and **History**
(the timeline), with one underline that slides between them (TabIndicator, ported from Prodometer). The header
stays put while the tabs change below it. Opening a project from the sidebar lands on History; comparing or opening
a stretch of the timeline lands on Review. The sidebar's old History (comparisons and notes across projects) is now
**Activity**, so the two don't share a name. The latest draft's ring on the timeline is round-ended dashes (SVG);
the dot inside every ring is a little larger (11px).

## 2026-12-12 — Git-style diff stats on the timeline

Under each draft on the History tab, what it changed from the draft before it, as a git log shows a commit: words
added in green and removed in red, in the mono face ("+12 −3"; the first draft says "First draft"). It's words
rather than paragraphs, since a paragraph count hides how much changed (one paragraph can carry a one-word fix or a
rewrite); the tooltip gives both. A click on it opens that comparison. The stretch of line between two drafts
carries no text (review progress lives on the Review tab and in the sidebar); pointing at it lights it, and a click
opens that comparison.

## 2026-12-12 — Projects-only sidebar; a project's Home tab

- **The sidebar shows only Projects** for now (owner's request): Compare drafts and Activity are off it. The plus
  beside Projects still starts a new project on the Compare page; Activity's screen is kept but unreachable until it
  has a place again.
- **A project's pages are tabs at the top**, as in Prodometer: Home · Review · History, the underline sliding between
  them. Review and History keep their head (name, line, actions) under the tabs.
- **Home is a landing page** and where a project opens from the sidebar: the name at 84px across the full width (a
  click renames it), a description under it (400px at most, a click edits it; stored on the project), and under that
  a primary "New draft" button as the call to action. It does nothing yet; it will take the project's next draft.
  Above the name, left-aligned in the same column, a preview of the most recent draft: its first page, 250px
  tall, tilted 3° counterclockwise, white paper with black text in both modes, with its name and date.
  Pointing at it (or tabbing to them) brings three buttons out of its right side, one after another: Review Draft (the
  Review tab), Add New Draft (the Compare page, as Add draft does; from it or the New draft button, the preview grows, straightening, into
  the Compare page's first page and the empty page for the new draft appears beside it: a view transition). Adding a draft to a project, a back button at
  the Compare page's top left (named for the project) or Escape leaves without adding, back to the project's Home; the
  first page shrinks back into the preview the same way and Compare Drafts (the History tab, to pick any
  two). Review and Compare are off while the project has one draft.
- **Draft pages are white paper in both modes** on the Compare page and in the Home preview: black ink on white, like
  a printed page (`--card` and `--ink` set to the system's fixed white and Palatinate black on the page).
- **Headings in Libre Baskerville, Title Case** (owner's request, same day): every heading (page, panel, section
  titles and the Home title) uses Libre Baskerville (`@fontsource/libre-baskerville`, 400 and 600), set in `app.css`
  over the design system's Inter; the system's copies are untouched. Project names show in Title Case wherever they
  are a heading (`titleCase` in `ui.tsx`: first letters only, small words lower case inside), stored as typed.
- **The project name is typed into in place** (owner's request, same day): a click puts the caret in the heading
  itself, with no box or hover style; Enter or clicking away saves it in Title Case, Escape puts it back. An empty name
  is allowed and reads "New Project" (faint in the heading, plain in the sidebar).
  The Home description works the same way (Shift+Enter breaks the line; empty, a faint prompt).
- **A sample next draft, for testing** (owner's request, same day): adding a draft to a project, with the latest draft
  in place and no revised file yet, "Generate a sample draft" under the Compare button fills the revised page with a
  made-up next draft (`sampleRevision.ts`): the latest's text with random edits (a number or two changed, a qualifier
  or two added, a clause dropped, an invented clause added), dated a week later and labelled as sample drafts.
- **Home carries the timeline** (owner's experiment, same day): the name, the description and New draft, then the
  project's drafts on the same line as History, with the latest draft's page (250px tall, tilted, its actions on hover)
  standing on the line above the last dot, in place of that dot's peek: the draft the project has got to. That dot
  is white. The timeline shares a row with the intro and rises behind it, so the page's top is level with
  the bottom of the name. The line keeps room at its right
  for the actions. The page's separate "Latest Draft" caption is gone; the dot's label gives its name and date.
- **Parchment page in light mode.** The light page background (`--canvas`) is a faint parchment, `#f7f3e9`, in place
  of the neutral ground's `#f5f4f1`; cards and documents stay white. Set in `app.css` (the token copies aren't
  edited); dark mode is unchanged.
- **Home without the timeline (for now).** The project's Home tab drops the timeline: the latest draft's page stands
  above the name again, at the left, with its actions on hover. History still has the timeline; TimelinePage keeps
  its `latest` option for bringing it back.
- **Home: details below a fold that takes effort.** Under the Home tab's first screen sits the project in more detail
  (ProjectDetails): the figures (drafts, last round's changes, to review, days running), what the latest draft changed
  clause by clause, every round as a table (each row opens it), and the clauses changed in more than one round. The
  fold behaves like rolling a ball up a hill (useScrollGate): scrolling at it pushes the page off its rest (the details
  peeking in) while a spring pulls it back every frame, even mid-scroll, and each scroll gives less the further it
  has got. Push faster than it rolls back (a firm swipe, about 30px a frame, or two quick wheel notches) and it tips
  past 64px: the push becomes real scrolling and the page glides on (480ms,
  `--ease`) until the details' top is at the top; the details rise in 60ms apart. The fold holds every time and both
  ways: scrolling back up from the top of the details stretches the page down the same way, and past the threshold
  glides back to the first screen. The two sections behave like two pages: a scroll (one wheel or trackpad gesture,
  momentum included, or one touch) can push through the fold only if it started resting against it, on the first
  screen or at the very top of the details. One from deeper in the details stops at their top however hard it is,
  and the rest of it is let go. Keys and the scroll bar keep to the pages too: leaving the first screen, or going up
  from the top of the details, turns the page; going up from deeper stops at the details' top. The thin arrow at the foot glides down over
  `--t-slow` on `--ease`. Reached by keyboard or the scroll bar, the
  details rise in all the same.
- **Home's first screen is exactly one screen tall.** The hero is the scroller's full visible height (not 100vh,
  which would run under the tabs), clipped if a very short window can't fit it, so the fold is always at the bottom
  of the window and nothing above it scrolls normally.
- **Fold feel, as tuned by the owner.** Tip over after 360px of scrolling (drained as the spring rolls the page back, so only scrolling faster than that adds up; 360px of page movement would be out of reach), farthest push 400px, give 1 per px scrolled, spring
  stiffness 600 with damping ratio 2 (a firm, overdamped hold), glide over 500ms. The values are in `GATE`
  (useScrollGate.ts); the development tuning panel used to find them is gone. For smoothness: the details are built
  (their drafts compared) just after the first screen paints and stay hidden until revealed, so crossing doesn't stall
  the glide; the stretch moves the two sections on their own layers rather than through a custom property (which
  restyled the whole page each frame); and the rest of a trackpad flick that crossed the fold is swallowed until the
  scrolling pauses, so the page doesn't lurch on after landing.
- **Fold: flicks and the spring back.** Chrome makes the rest of a trackpad flick unblockable when its first event
  isn't held (as for one started deep in the details), so the fold also watches the scrolling itself: scrolling
  carried on from a wheel gesture or a touch (momentum included) only ever stops at the details' top; only keys and
  the scroll bar turn the page from there. The spring is the owner's (600, damping 2) while the page is being
  pushed, and snaps it back once the scrolling stops for 60ms (1200, damping 0.9: from 100px in about 300ms, against
  about 870ms), without bouncing past the rest.
- **The details come in with the scrolling.** While the first screen is up the details are faded out, blurred 24px
  and at 75% (from their top centre); along the way to them (the rubber band's stretch included, then the glide)
  they fade in, sharpen and grow in step with the scrolling, and reverse going back. Set on the section directly each
  frame (useScrollGate's reveal); the staggered rise of their parts still plays once on the first crossing.
- **Fold: a hard enough flick carries over (owner changed their mind).** A scroll up from anywhere in the details no
  longer stops dead at their top: it runs into the fold with whatever it has left (for a flick the browser scrolls
  itself, what it overruns the top by), so a hard enough flick gets over to the first screen and a gentler one stops
  at the top. Supersedes the earlier rule that only a scroll starting at the top could cross.
- **Fold: a set distance, like a watch app's two pages (owner's choice).** Modelled on the Apple Watch (pinned
  conversations above, the rest below): crossing takes a set amount of scrolling in one go, not a speed. The page holds
  wherever the push has got for as long as the scrolling goes on (no spring pulling it back mid-scroll, so a slow
  push adds up as surely as a fast one); half a screen of wheel or trackpad, or a swipe 90% of the screen's height,
  takes it over. Stop for 150ms (or lift the finger) short of that and it springs back (1200, damping 0.9).
  Supersedes the speed-based "ball up a hill" feel and its 360px drained threshold; reach, give and glide are kept.
- **Home's scroll bar is page dots, as on a watch (owner's choice).** The browser's scroll bar is hidden on Home.
  At the right edge, centred, are two 8px dots, one per page, the current one lit. Going over to the details, the
  lower dot opens into a track 72px taller, in step with the scrolling (the push included), with a smaller thumb
  inside it showing how much of the details shows and how far down them the page is; going back it closes to a
  dot. The upper dot glides back to the first screen and the lower one over to the details.
- **Fold: a new swipe counts even while the last one's momentum runs on.** A trackpad's momentum keeps sending
  wheel events for a second or more, so a swipe started right after one that stopped at the details' top was taken
  as the same gesture and held there (until the pointer moved, which cancels the momentum). A step much bigger than
  the last (over 1.5x + 2px) after three or more shrinking ones, or a step the other way, now starts a new gesture.
- **Fold: the details sit closer and show while pushed.** The details start 24px under the first screen (was 84px)
  and rest 60px down from the top (`scroll-margin-top`, read by useScrollGate), so their heading clears the tabs as
  before; the arrow fades out as they come in. Their parts are no longer hidden until the fold is crossed: the
  section's own fade, blur and scale bring them in from the first pixel of a push, on an ease-out (1 - (1 - p)^3) so
  they're about half in at a modest push. On crossing, the parts still rise in one after another (movement only now,
  10px) and the timeline still draws in.
- **Fold: the pull back up is the reveal in reverse.** Pushing up from the details' top, the details blur, fade and
  shrink away from the first pixel (about half gone at a modest push), not just slide down as a plain rubber band.
  The reveal's curve is front-loaded from the side the page is leaving: 1 - (1 - p)^3 leaving the first screen, p^3
  leaving the details; it switches only where the page rests at either end, where the two meet.
- **Home's two sections are the Masthead and the Details.** The first screen is the Masthead (`.project-home-hero`
  in code); the section under it is the Details (ProjectDetails, `.project-home-details`).
- **Fold: a custom rubber band at the Details' top.** A scroll from deep in the Details that runs into their top no
  longer just stops there: the page carries on past it at the speed it had (6,000px a second at most) and a spring
  (stiffness 250, damping 1) brings it back in about half a second, the Details blurring, fading and shrinking as
  it goes (the reveal); the rest of that scroll is let go. Both for wheel events and for a flick the browser scrolls
  itself. A trackpad's momentum (three or more steps in a row no bigger than the recent ones) no longer holds the
  page: it pushes against the spring, so the page starts back as soon as the fingers lift instead of after the
  momentum's tail. New-swipe detection compares against the recent steps' smoothed size (over 2.5x + 4px), so one
  step doubled up by a slow frame isn't mistaken for a new swipe.
- **Fold: telling a new swipe from momentum, again.** A new trackpad swipe starts when the wheel events pause for
  50ms (the fingers landing; a mouse wheel's notches keep the 120ms pause), when they turn the other way, or, during a
  momentum tail, when a step is over twice the momentum's own step size + 3px. Measured against the momentum, not the
  steps just before, because a new swipe ramps up and its first small steps were resetting the count.
- **Fold: no dead stretch at the end of a glide.** A swipe started while the page glides over is held back only
  until it lands, then counts as starting there, so it pushes on at once (it was being let go for the rest of the
  swipe, as if it were the one that set the glide off). The glide also lands once within 1px of its target instead
  of creeping the curve's tail.
- **Fold: a hard flick carries over in one motion.** The glide over now starts at the scrolling's own speed (wheel,
  trackpad or finger; a mouse wheel's notches count as none), not the page's, which the push holds back. Going down,
  a scroll fast enough to carry well past the fold (speed × 0.35s over 1.15 × the distance) coasts on into the
  Details and slows as a flick does (speed falling by e every 0.35s), stopping wherever that takes it; a new swipe
  or touch stops the coast where it is. Going up, a scroll fast enough gets there slowing steadily from its own speed,
  over 2 × distance / speed (160ms at least); slower ones keep the eased glide, shortened by speed (500ms down to
  300ms). The rest of the scroll that took the page over, or that ran into the Details' top, is now let go for good
  (it had been scrolling on natively once the glide landed, so a flick lurched on after it).
- **Fold: a fast flick's rest no longer plays out after the glide (measured).** Replaying flicks in the browser
  (events the gate doesn't cancel scrolled as the browser would) showed two faults: a trackpad's big whole-number
  steps were taken for mouse-wheel notches, so the glide started at ~350px a second instead of the flick's ~9,000
  (the slow animation); and a pause at the crossing (a busy frame there) was taken for a new swipe, which released
  the flick's momentum once the glide landed (341px scrolled on after it). Now: mouse wheel or trackpad is told once
  per gesture, by its first step (a wheel's is a big whole one); gaps are timed by the event's own timeStamp (when
  the input was made), not when it's handled; and the rest of a scroll that went over or ran into the top is let go
  until it turns, outgrows its momentum (over 2x + 3px), or pauses 300ms (a wheel: 120ms). A coast is only stopped
  by a new swipe once it's past the fold, so it can't be left between the two. Measured after: 0px leaked, the glide
  starting at the flick's speed; a new swipe into a bounce's momentum still crosses; wheel notches as before.
- **The fold is the design system's Crown Fold (v3.7.0).** Added to the global system as a named pattern
  (`~/.claude/design-system/patterns/crown-fold/`, reference copy of useScrollGate.ts as `useCrownFold`). For that,
  going back now lands where the first section rests (its foot at the bottom; 0 here, so unchanged on Home), and
  there's no bounce under reduce-motion.
- **The fold, made cheap enough for any machine.** Each frame of the push, glide and reveal touches only the
  compositor: the two sections and each part of the details are on their own layers from the start (the details
  drawn ahead at full size and a just-visible 0.002 opacity, so the first frame of a push paints nothing new and
  the scale-up never shows a low-resolution copy); styles are written once per frame and only when they change; the
  fold's positions are kept from the last layout (ResizeObserver) instead of read mid-frame; `--t-slow` is read once.
  The spring is solved exactly each frame, so it moves the same at any frame rate and can't jitter when frames run
  long (the old step-by-step one flipped its speed every frame at 60Hz). A wheel notch comes in over about 50ms
  instead of jumping; the glide starts at the speed the push had (up to 40% of the distance, more would overshoot),
  so there's no stall at the crossing, and is timed from its first drawn frame. Revealing the details doesn't
  re-render them (memoized). If frames keep running long while the blur is on (6 of 24 over 1.7x the display's
  pace), the blur is dropped for the rest of the visit; fade and scale stay.
- **Home details: the History timeline replaces the four figures.** Under "Where Things Stand" the details now show the
  drafts on their timeline, the same component as the History tab (stretches open comparisons, dots open drafts,
  dates can be set), bare on the page with no card around it. The timeline's hover preview and draft viewer now render on the page itself (a
  portal) rather than inside the timeline, so the moving, scaled and blurred details section can't misplace them.
- **Home timeline: a New Draft stop, and the line draws in.** After the latest draft, a dotted line runs to an empty
  dotted ring labelled "New Draft" (with a file-plus icon); clicking it adds a draft (the same as New draft). The
  line draws in from left to right over `--t-draw` (1.5 × `--t-slow`) on `--ease`, and each dot comes up (with its
  label rising) just as the line reaches it, its delay worked out from the curve. Both are TimelinePage options
  (`onNewDraft`, `draws`), used only on Home; History is unchanged.
- **Home timeline: names only, details on hover.** On Home the line shows just each draft's name ("Draft 3"); its
  changes, date and where the date came from appear in a small card that follows the pointer while it's over the
  draft (TimelinePage's `compact`). Dates aren't editable there; History keeps the full labels and editable dates.
  The New Draft label's icon is centred with its text, 10px apart.
- **The timeline's hover card is a deep brown in light mode** (#1a1613, the app's dark colour `--dark`), with
  cream ink and the change colours lightened to read on it; in dark mode it stays a card.
- **The details play their entrance every time.** Each time the page crosses down to the details, their parts rise
  in one after another and the timeline draws in again; once the page is back on the first screen they're reset,
  ready to play next time. The intersection-observer fallback is gone (keys and the scroll bar turn the page
  through the fold, which reveals them), as it could reveal them during a push that never crossed.
- **The app's dark colour is #1a1613, a near-black brown, not black** (owner's choice, for now). In light mode it
  replaces the neutral ground's #1a1918 for headings, text, primary buttons, the current place in the sidebar and
  the hover card, and documents' ink (the paper, the Home thumbnail) uses it too; primary-button hover is #332b25.
  Set in `app.css` as `--dark` (the token copies aren't edited). Dark mode is unchanged.
- **Dark mode is brown too.** The page is `--dark` (#1a1613) and cards and panels are `--dark-2` (#1a1714), the
  owner's secondary dark; surfaces (#28221d, #302923), hairlines (#2e2722, #3e352e) and bars are warmed to match
  instead of the neutral ground's greys. Text stays light.
- **Pointer-following tips are the dark brown, both modes.** The timeline's hover card and Settings' cursor tip use
  `--tip-bg`: `--dark` in light mode, `--dark-2` with a hairline in dark mode (where the page itself is `--dark`),
  with cream ink. The Home timeline (compact) spaces its dots 104px apart at least, not 168px (its labels are only
  names), so it fits without scrolling sideways; that sideways scroll bar was showing under it in dark mode.

## 2026-12-13 — Timeline spacing, labels and motion
- **Dots sit by date, true to scale.** The gap between two dots follows the days between them; dots closer than the
  dot plus 8px (drafts of the same day) are pushed just far enough apart that both rings show. This replaces the
  168px / 104px minimum gaps. Dots are 14px with an 8px centre (was 20px / 11px), so the ring sits tighter on it.
- **Crowded labels alternate sides.** A label goes below the line unless it would run into the previous label there,
  then above; the latest draft's stays below on Home, where its page stands above the dot.
- **No scrollbar under the timeline.** When it scrolls sideways, an end fades out only while there's more to scroll
  that way (a scroll-driven mask).
- **The line always draws in, left to right,** on History and each time Home's details are reached. The draw had been
  invisible: it animated a clip to `none`, which can't be blended, so it only popped in halfway.
- **The hover card trails the pointer** and counts its numbers over from the last draft's (from 0 when it first shows).
- **Home's scroller fills the window top to bottom;** the tabs float over it on a frosted canvas.
- **The line between dots is inert** (no hover, no click); on History a comparison still opens from the +/− count under
  each dot. Each dot's target is 32px round, around the 14px dot.

## 2026-12-13 — Home's details: kept, made easier to scan
- **The cards under Home's timeline stay** (what the latest draft changed, every round, clauses that keep changing).
  A brief cut that left only the heading and timeline was reverted (owner's call): rework them, don't drop them.
- **Four KPI cards under the heading:** drafts, rounds (with average changes a round), days in negotiation, total
  changes (with words added and removed).
- **What changed gets a split bar:** one bar divided into added / edited / removed, in the kind labels' colours, with
  a key under it.
- **Every round gets inline bars:** changes against the busiest round (meter blue), and words as a green/red split
  sized against the round with the most words changed.

## 2026-12-13 — Review starts bare
- **Review shows no header or labels for now** (owner's call; each piece comes back one at a time, somewhere new):
  the project name, the "X compared with Y · date" line, the Sample drafts tag, the Changes / Side by side toggle
  and Add draft are gone from Review (History keeps its header); so are the "Changes" title and count above the
  list, and the bar above a draft's pages (file name, Original/Revised/Redline tag, pages · size · zoom). Side by
  side is still reached by clicking the page beneath the redline; Escape goes back.
- **First back: the document's title,** above the Edited/Added/Removed legend at the top of the changes list. It is
  the revised draft's name, 24px, in the heading serif.
- **The legend is the design system's filter chips** under a small "Show" label: on, a card with the kind's colour
  swatch and count; off, dashed and struck through. While any kind is off, a status bar says "N of M hidden · Show all".

## 2026-12-14 — Home's masthead sits at the bottom of the screen
- **The first screen's content (page, name, description, New draft) is pinned to the bottom** of the hero
  (`align-content: end`), above the arrow, whatever the window's height; the room is left empty above it.

## 2026-12-13 — Home's masthead says more
- **Above the name:** which draft the page is, its date and how long ago ("Draft 4 · Dated 2 Dec 2026 · 11 days ago").
- **Beside New draft:** "N changes since Draft 3, +words −words", a quiet button that opens Review. Taken from a
  comparison already run, or worked out just after the first screen paints (like the details), so it never slows it.
- **Behind the page:** the earlier drafts as blank sheets fanned out from under it, one per draft, at most three.
- **Changes draw in on Review, one at a time, each row joining the list as its change draws** (owner's spec). After
  the pages are in (500ms; 800ms after the flight from Compare), one change every 320ms, closer together for many so
  all are in within 6s. On the page each highlight draws in left to right over 600ms; a deletion's strike is a drawn
  line (not text-decoration) so it draws with the highlight at the same speed; an insertion's words each scale in
  from 95% out of a 4px blur and a fade, one after another. Timed against the clock from when Review opened, so a
  page drawn again (pagination, resize, switching view) carries on rather than replaying. Off under reduce-motion.
- **No following, and a quicker stagger** (owner's call, replacing the above): the page doesn't scroll along. Changes
  come in 60ms apart (all within 3s), each list row sliding 8px in from the left as its change draws on the page.
- **Changes on the page draw in as they're scrolled to** (owner's call): a mark off screen waits at its first frame
  and plays when it comes into view (60ms after any others reached together); those on screen at open keep the
  stagger. When each mark started is kept, so a redrawn page or view switch carries on rather than replaying. The
  list rows keep the opening stagger.

## 2026-12-13 — No History tab
- **A project has two tabs, Home and Review** (owner's call: History repeated Home's timeline and rounds). With no
  comparison of the project open, Review falls back to Home.
- **What History alone did, now:** a draft's date is corrected in the opened draft (click a dot; the date sits beside
  the close button). Any round opens from Home's "Every Round" table. "Compare Drafts" on the page takes you down to
  the timeline. Comparing two drafts that aren't consecutive no longer has a place; add it back to Home if missed.
- TimelinePage keeps its full (non-compact) mode for now, unused.

## 2026-12-13 — Start Over, and odometer counts
- **Settings → Data → Start Over** clears every project and comparison, then opens one project holding only the
  first sample draft (owner's call: to see a project at its start; the app otherwise can't make a one-draft project).
  The button asks once more before clearing.
- The timeline's hover card rolls its +/− counts like an odometer (each digit a 0–9 strip), up from 0 on first showing.

## 2026-12-13 — No tab bar; no KPI cards on Home
- **The Home · Review tab bar is gone** (owner's call). A project still has the two views: the sidebar opens Home,
  and Home's buttons (Review Draft, a round, Review all) open Review. Getting back to Home is the project in the
  sidebar. The unreviewed count that sat on the Review tab now shows only in the sidebar.
- **Home's details drop the four KPI cards** (Drafts, Rounds, Days in Negotiation, Changes); "Where Things Stand"
  leads straight into the timeline.
- TabIndicator stays in the code, unused.
- **Home's timeline runs edge to edge** (owner's call): the first and last dots (New Draft) touch the container's
  sides, and their labels line up with those sides instead of centring on the dot. The full timeline keeps its margins.

## 2026-12-14 — Home's timeline: labels centred under their dots
- **Supersedes "edge to edge" above** (owner's call): the end labels (Draft 1, New Draft) centre under their dots like
  the rest, so the compact line keeps half a label of margin at each end instead of touching the container's sides.
- New Draft's icon hangs 6px to the left of the text (was a 10px flex gap inside the centred label), so the text
  itself sits under the dot. The latest dot to the New Draft dot is 160px on a compact timeline (was 120).

## 2026-12-14 — Compare Existing is the Compare page, with the project's timeline
- **The page action "Compare Drafts" is now "Compare Existing"** and opens the Compare page (as New draft does, the
  Home page growing into place): the latest draft on the right, the left page empty, and the project's compact
  timeline under the button. A first take (a split container on Home: drafts list left, page right, timeline under)
  was replaced the same day at the owner's call.
- **A dot picks the other draft.** It goes on the empty page; with both emptied (their ✕), the left fills first,
  then the right, in the order picked (owner's call; the swap button turns them round). With both full, it replaces
  one beside the right page's draft, the earlier of the two on the left. The two drafts on the pages have
  their dots filled. The picked draft's page flies from the dot's peek (or the dot, by keyboard) into its place:
  the peek goes in the same frame as the page appears where it was, then the page moves, straightens and grows
  (`--t-flight`, the system's curve). The flown page skips its own entrance and text fade, so nothing replays on top.
- Compare Existing shrinks the pages (`--sheet-w`) by the timeline's height, so the screen still fits without scrolling.
- **The Compare and Add a Draft screens lose their subtitle**; the button reads "Compare Drafts" (Title Case).
- **Compare Drafts sits between the two pages** (every Compare screen), on their middle, hugging its words with 48px
  each side; the swap button sits just above it. Narrow, where the pages stack, the two sit side by side between
  them. The pages' width gives up the room (`--sheet-w`).
- **Dotted lines join each page's title to its draft's dot** (Compare Existing): from the caption's bottom centre,
  curving down to the dot, faint and behind everything. While a dot is pointed at, a darker line draws in from that
  dot up to the page it would fill (usually the left), over `--t-move` on the system's curve (a solid copy of the
  path, revealed along its length, masks the dotted one); each new dot draws its own. Measured from the page after
  layout, and again on resizes, entrances ending and the timeline scrolling.
- **The lines move** (owner's call): every line runs from the dot to the page, its dots always travelling along it
  into the page (14px a second; one shared offset set each frame). Pointed at, a dot's line draws in from it while the
  line already going to that page drains into the page; left, they swap back: the pointed-at line drains and the
  page's own draws back in from its dot. Every line is masked the same way (whole, drawing or draining), so each
  change plays afresh. A dot whose draft is already on the page it would fill draws no line. Picked, the line stays dark while the page flies in and
  its dots rush (150px a second), then they ease back to their pace and the line fades to the faint one (`--t-slow`).
  The speed eases toward each target rather than switching, so a change of pace never jumps the dots. Still under
  reduce-motion.
- **Pressed, Compare Drafts draws in to 24px each side** (from 48px), with a matching margin so its outer width, and
  the pages beside it, stay put.
- **Compare Existing has no status line** (owner's call): no "Pick an earlier draft on the timeline" and no "Ready…"
  under the pages; the lines and the timeline say it. The timeline sits 88px further down for room (the pages give
  it up).
- **The timeline's latest dot (ring, centre and pulse) is drawn in `--ink`, not `--accent`** (owner's call). The token
  copy's neutral ground sets `--accent` to near-black and its dark block never sets it back, so in dark mode the ring
  was near-black on the brown page. `--ink` is the same colour in light mode (`--dark`) and light grey in dark. Picked
  dots use `--ink` too.
- **Dark mode's accent is the light ink** (owner's call), set in `app.css`'s dark ground: `--accent` `--ink`
  (#eeeeee), `--accent-hover` #d9d9d9, `--on-accent` `--dark`, and the folded sidebar's `--rail-active` the same. Light
  mode is unchanged. Primary buttons are light grey with brown text; switches, ticks, pills, the current change's bar,
  the progress ring, meters and focus outlines all show on the brown page. Monochrome, as in light mode, rather than
  the design system's blue. Documents keep their own dark accent (the paper block).

## 2026-12-14 — The pages' tags say which draft
- **The tag in front of each page's title says "Draft N"** instead of Original / Revised (owner's call), styled from
  Figma (Project Kepler, node 154:14): Libre Baskerville Bold, #122a00 on #d8e1b1, 8px
  corners, the same in both modes. Owner's calls against the frame: the text is 11px (the serif reads bigger than the
  13px title beside it; Figma has 16px) and the padding 8px by 12px (Figma has 12px by 16px).
- **A page's caption may run past the page's edges**, up to 80px each side and centred under it, so the file name
  beside the tag isn't cut to "Equip…" on a narrow page (the space below the pages is free). A name longer than
  that, or on a phone, still ends in "…" (its full name is in the tooltip). Bold (700) is now loaded with the 400 and 600 weights. N is the draft's place in its
  project (by date, as on the timeline); a new draft for a project is the next number; with no project yet, the
  original is Draft 1 and the revised Draft 2. An empty page's caption is unchanged ("Original · The earlier
  version").
- The captions are 44px tall either way, so the pages line up whether filled or not; Compare Drafts is lifted to
  match (56px) and the pages give up the extra height.

## 2026-12-14 — The change list slides in, one row at a time
- **Each row of Review's change list slides 8px in from the left, one after another** (owner's ask, the entrance
  already specified on 2026-12-13): 240ms each, 60ms apart, starting as its change draws on the page.
- **Fix:** a row's delay is now set once, when the row appears. Recomputed on every render, it shrank whenever Review
  re-rendered during the entrance (the pages landing after the flight from Compare, a row opened), and since a
  changed delay counts from the animation's start, every row still waiting came in at once.

## 2026-12-14 — Side by side keeps the list of changes
- **Clicking the page peeking from behind lays the drafts side by side, and the list of changes stays** (owner's
  call, replacing "spreading closes the list"): the same 240px column, unchanged. The two pages shrink to fit the
  rest, 24px apart and at least 24px from either side of their area; at full size with room to spare they stay
  together in the middle. No hairline between them any more. Escape stacks them again.
- Only the revised draft's desk shows a scroll bar (the two scroll together); its 10px lies inside the right-hand 24px.
- **Wider than 1920px, a comparison opens side by side** (owner's call): new comparisons, and Review opened on a pair
  from Home. Otherwise it opens stacked; switching view by hand still carries over to the next one opened.

## 2026-12-14 — Flying pages land without a seam
- **The copies end exactly on the real pages, which are then simply there** (owner: the flight finished, the copy
  vanished and the real page appeared, a visible stutter, from Compare into Review and into side by side). Causes and
  fixes:
  - A copy kept its page's own placing: the page beneath in the stack is turned 2.5° about its foot with `rotate`, so
    its copy landed far off. Copies now drop their page's placing; the flight reads a page's turn from `rotate` too, so
    the stack's page beneath is landed on turned, as it lies.
  - The pages landed on moved under the copies: side by side scrolled to the current change mid-flight, the pages
    played their own rise-in, and a scroll bar appearing shrank a page by 10px. Now the drafts hold their scroll
    until the copies land and then glide to the change (as from Compare); pages that are flown onto skip their own
    entrance from then on; desks keep a scroll bar's room from the start. The flight starts once the pages are still,
    and if they move anyway it re-aims at where they are, so it always ends on them.
  - The hand-off dimmed: the real page faded in while the copy faded out. The real page now shows at once under the
    copy, which fades off it. A thumbnail's proportions can be a fraction off the page's, so the copy is sized to the
    page's width and height separately.

## 2026-12-14 — Pages fly as a view transition, not as copies
- **The pages themselves move; nothing is swapped in when they land** (owner: opening side by side, the page beneath
  slid over still turned, stopped, and then both pages were replaced). Replaces the copies of the entry above: a
  copy was the old page's look, so the real page taking over at the end showed as a swap however well it landed.
- **How:** a view transition (as Home ⇄ Compare). While `.page-flight` is on <html>, each draft's page is named in
  whichever view is up: the Compare page's two pages, the stack's page beneath and top page, the first page of each
  side. The browser moves each from where it was to where the next view has it, turning it level (or into the
  stack's 2.5°) on the way, and blends the old look into the new during the move. `--t-flight` on `--ease`, the
  revised page 60ms after the original; the rest of the screen crossfades over the same time.
- **Both ways now:** Escape flies the pages back into the stack. Compare → Review uses it too, into the stack or,
  wider than 1920px, side by side.
- Kept from before: the drafts hold their scroll until the pages land, then glide to the change; flown-onto pages skip
  their own entrance. Without the API or under reduce-motion, the view simply changes.

## 2026-12-14 — Olive and brown accents
- **Accents are olive, not blue** (owner's call): focus rings, menu and field icons, meters, the chosen day in a date
  picker and a drop target's edge are deep olive (#5c6b22, icons #6f7f2c) on the light page and sage (#b8c47e, icons
  #a9b56e) on the dark one. The current paragraph in a document is a warm tan tint, not blue, so it can't be read as an
  insertion. Set under "accents" in `app.css` (the token copies aren't edited).
- **The empty draft page is cream and brown**, not the neutral ground's grey: #f0e8d4 with a tan dashed edge
  (#cdbf9f, #a8957a on hover) in light mode, the brown surface (#28221d, edge #4a3f33) in dark.
- **An edit is ochre, not blue** (owner's call): the "Edited" pill, dot, filter chip and bar are #c08a1e (text #8a5a08)
  in light mode and #d9a441 (text #ecc678) in dark, warm but well apart from the delete red. The small Added / Removed
  pills in the change list and Activity are tan rather than the system's blue.
- **Green is #86803e and red #af4949 across the app** (owner's call): insertions and deletions (highlights, strikes,
  dots, bars, pills, the +/− counts, the timeline tips), done ticks, errors, danger buttons and count badges.
  Insertions then didn't stand out on white paper, so highlights, dots and bars use a brighter olive, #a19a2e (a 30%
  tint on paper, was 16%), and inserted text keeps 80% of the green rather than 60%; plain green text stays #86803e.
  In dark mode green is #c8bd6f (the owner's #b7ae78, brightened the same way); red dots, bars and tints stay
  #af4949 but red text is #e08a8a, since #af4949 on the dark page is under 3:1. The timeline's hover card is dark in both
  modes, so its +/− numbers always use the dark-mode pair (#c8bd6f, #e08a8a). In light mode #86803e text is 3.7:1 on the page, under the system's 4.5:1;
  kept as chosen. No blue is left in the app.
- **Dark mode's browns are #120f0c and #2a2520** (owner's call): `--dark-page` (#120f0c) is the page and sidebar,
  `--dark-2` (#2a2520) the cards, panels and dark tips, replacing #1a1613 / #1a1714 there (light mode's `--dark` ink
  is unchanged). Bands inside cards (#332d27, #3b342d), hairlines (#2e2823, #40372f), bars and the empty draft page
  (#2a2520) are re-warmed around them.

## 2026-12-14 — Compare Existing: a page picks its draft too
- **Clicking a page lists the project's drafts** (owner's call), in case the timeline's dots aren't obvious. Comparing
  drafts already in a project, the empty page says "Choose a Draft · or pick a dot below" rather than "Click to Upload
  Document", which made no sense for drafts already uploaded. A click (or Enter) opens a menu over the page: each draft
  by its timeline name, its number when the name doesn't say it, and its date; a check on the one on this page; the
  other page's draft listed but not choosable ("On the other page"). The chosen draft goes on that page exactly (no
  reordering by date; the swap button is there for that), its line from the dot darkens as the page settles in.
- A filled page opens the same menu, to change its draft; uploading a file there would make no sense either. Adding a
  draft and comparing new files are unchanged: their pages still choose a file.
- **A highlighted draft in the menu points at its dot** (owner's call): pointed at or focused there, the dot shows as
  if hovered (grown a little), with its page peeking above it, its card (changes, date) beside it and the line drawing
  in from the dot to the menu's page, so the menu teaches the dots. Pointing moves the menu's focus, so one row is
  lit. The timeline takes this as `pointed`.
- **The other page's draft is inert in the menu** (owner's call): listed, dimmed, "On the other page", but disabled:
  no highlight, no focus, no dot, no pick; the pointer passes over it. Escape closes the menu wherever the focus is,
  and a press on the menu's padding or that row keeps the focus in the menu, so Escape never leaves the page instead.
- The timeline's card stays inside the window: by the right edge it no longer trails off the screen.
- **Compare Existing's timeline sits on the bottom of the page** (owner's call): the labels under its line are 48px
  from the bottom edge at any window height. Its box there is 100px rather than 150px (the rail held where it was, the
  line 61px down), so nothing hangs below the page; spare height is split between above the title and above the
  timeline, which keeps the pages centred in what's left.

## 2026-12-14 — Export and email
- **Review's Export button** (owner's request): a share icon beside the document's title opens a menu: Download PDF,
  Download Word document, Email PDF, Email Word document. What happened is said in a line under the title for 8s.
- **Word: real tracked changes.** `writeRedlineDocx` (packages/docx) writes the revised draft's text with every
  insertion as `w:ins` and every deletion as `w:del` (author "Redline", the export's time), so the other side can
  accept or reject each in Word; a whole added or removed paragraph marks its paragraph mark too. Page size, margins,
  body font and spacing are the revised draft's. Accepting everything gives back the revised draft's text (tested by
  reading the file back). Not carried over yet: paragraph formatting, list numbering, headers and footers, which the
  reader doesn't keep.
- **PDF: marked up as on screen.** A new pure package, `@redline/pdf` (pdf-lib, MIT, plain JavaScript), lays out the
  inline redline on the revised draft's page size and margins: insertions olive on an olive highlight, deletions red
  on a pale red highlight and struck through (so they still differ printed in black and white), a change bar in the
  left margin beside every changed line. Page 1 opens with the draft's name, what it was compared with and the count
  of changes, and a key; each page's foot names the comparison and says "Page N of M". It uses the standard PDF
  faces nearest the draft's font (Times, Helvetica or Courier) rather than embedding it, so line breaks are close to
  Word's but not the same, and characters those faces lack print as "?". Each word is placed at its measured spot,
  since viewers draw those faces with near-alike fonts whose widths drift. pdf-lib is loaded only when a PDF is asked for.
- **Email stays on this computer.** The file is made in the browser and handed to the system share sheet (Outlook,
  Mail…) with the file attached where the browser has one (Chrome and Edge on Windows do); otherwise it is downloaded
  and a new email opens (`mailto:`) with the subject and a line saying what to attach, since a mailto link can't carry
  a file. No server sends anything, in keeping with "Starting stack and scope": a draft leaves the machine only when
  the reviewer sends it from their own mail app.
- File names are the revised draft's name plus " (redline).pdf" / ".docx".

## 2026-12-14 — Writing the next draft in Redline
- **Edit Into New Draft** (owner's request): a button floating at the bottom centre of Review's drafts opens the
  draft being reviewed (the revised one) in an editor, to write the next draft by changing it. It reads "Continue New
  Draft" while a working copy of that draft is under way.
- **The editor merges with the changes screen.** The draft is one long editable sheet in its own font, size, spacing
  and margins (not cut into pages while typing; scaled down to fit a narrow window). On the right, under the new
  draft's name (editable in place), what has changed from the draft it started from, worked out again after each
  short pause in typing (150ms): "+words −words · N changes". Clicking it opens the same list of changes as Review
  (shared in `Changes.tsx`: the kind filter and the rows); a change in the list takes the page to it and puts the
  caret there. Changed paragraphs carry a bar in the left margin, ochre for an edit, olive for a new paragraph.
- **Paste is plain text**, one paragraph per line. Blank paragraphs are left out, as when a .docx is read.
- **Save keeps a draft in progress; Finish makes it a draft** (owner's call, 2026-12-15: a saved draft should take
  the New Draft's place on the timeline, and Home should list the drafts being worked on). The editor's foot has
  Discard, Save (also Ctrl+S) and Finish Draft N, with the word count and "Saved 3:42 pm" / "Not saved" above them.
  Save keeps the text and name in the browser as the project's draft in progress (`Project.inProgress`, at most one
  per draft it was started from) and stays in the editor; saving again replaces it. Until finished, it stands on the
  timeline in the New Draft dot's place (an ochre dotted ring, its name, "In progress"; clicking it goes back to
  writing it), and the Home details list it under the timeline in **Drafts in Progress** (from which draft, when
  saved, its changes, Continue). Going back into it from Home opens the editor whose Review mode is the comparison
  ending at the draft it was started from. **Finish** adds it to the project, named "<Project> – Draft N", dated
  today (date source "Written here") with the earlier draft's page layout, opens its comparison with the draft it was
  written from, and the New Draft dot comes back. Discard (with a confirm) drops the working copy and the saved draft
  in progress. Edits after a save last while the tab is open until saved again.
- **Review and Edit are one screen** (owner's call): the page on the right, in the same place and size in both
  (the editor fits the page as Review's stacked pages do), and a 300px side panel on the left; only the panel
  changes. Its head is shared (`SidePanel.tsx`): back, the document (a sage document icon, its name, "Compared with
  Draft 3"), and a Review / Edit switch. Review keeps the floating Edit Into New Draft button too.
- **Switching modes moves nothing but what belongs to a mode** (owner's calls, 2026-12-15: the switch flashed;
  then everything of a mode should animate out and in). The two modes are still separate components, but the switch
  hands over where the reader is (`Anchor`: the paragraph at the reading line, found again by its text, and how far
  down the desk it is), and the mode switched to opens there before its first frame. The page, the panel's head and
  the screen don't move or replay their entrances; the switch's pill slides at once. What belongs to one mode goes
  out first (`useLeave`, `.review.leaving`, ~260ms): the panel's sections sink and fade 25ms apart, and on the page
  Review's paragraph numbers, change lines, current band, the original's page beneath and the floating button (or
  Edit's change bars) fade away. Then the other's come in (`.review.quiet`): sections rise 50ms apart, change lines
  grow back from their middles, numbers and the page beneath fade in. Review switched to from Edit draws its changes
  at once rather than playing them in. Any other way into Review or Edit (opening a comparison, saving a draft)
  keeps the full entrance. Leaving the editor hands the app its text first, so a word typed just before switching
  or going back isn't lost to the pause the editor waits for.
- **The draft's name wraps in both modes** (owner's call): Edit's name field is a textarea that grows to fit its
  text (`field-sizing: content`) instead of a one-line input cut off with an ellipsis, so it breaks onto two lines
  exactly as Review's heading does. It still holds one line of text: Enter finishes, pasted line breaks become
  spaces.
- **The panel's heading swaps when the mode does, and carries no draft tag** (owner's call, 2026-12-15). Under the
  name is just which drafts: "Compared with Draft 1" in Review, "Changing Draft 2" in Edit (the "Draft N" tag is
  gone). On a switch the name and that line blur out upward and the other mode's blur in from below (Review's
  Export with them), while the rest of the head stays put.
- **Edit mode is Google Docs with its controls down the side** (owner's call; superseded 2026-12-17 by the pill at
  the bottom, below): under the head, the menu bar (Edit,
  View, Insert, Format, Tools), then the toolbar as three rows on a tan group: find, undo, redo, spelling, zoom ·
  the draft's font and size (shown, set by the Word file) and B I U · symbols, today's date, capitalisation, clear
  formatting, change bars. Then "Changes since Draft N" (+words −words · N changes), opening into the list; the word
  count, Discard and Save at the foot. Find and replace (Ctrl+F / Ctrl+H) is a card over the page's top right;
  matches are lit with the CSS Custom Highlight API so the text isn't touched; each replacement can be undone, one
  at a time.
- **Review's panel restyled to match:** small uppercase section labels ("Show", "Changes 1"), the list of changes
  on a tan rounded group whose open change is a parchment card with the accent bar inside, the next step at the foot
  under a hairline.
- **Only the documents are white** (owner's call, 2026-12-15: the neutral ground's greys and white cards didn't
  match the app's palette). In light mode the cards, panels, menus, buttons and fields lie on the page's parchment
  (`--card` = `--canvas`, as on the design system's one flat ground, edged by hairlines and shadows), and the bands,
  hovers, tracks, hairlines and bars are the parchment darkened with the app's tan (`--tan`, the brown of the current
  paragraph and the pills) instead of the neutral greys. The documents (pages, the page beneath, the editor's sheet,
  previews) stay white paper, also when Document Dark Mode lets them follow the app's theme in light mode. Dark mode
  is unchanged: already the owner's browns.
- **Drafts keep bold, italic and underline** (owner's request). A paragraph may carry `runs` (text with bold,
  italic, underline) beside its text; plain paragraphs have none, so existing drafts, saved projects and samples are
  unchanged. The .docx reader reads each run's own w:b, w:i, w:u (not formatting from styles); the Word export
  writes them; the PDF uses the face's bold, italic and bold italic and draws underlines; Review, the previews and
  the editor show them. **A formatting change is a change:** a word made bold is shown as taken out plain and put
  back bold (struck, then inserted), like any edit, and counts in the change list; this is how the redline stays
  text-based while still catching formatting edits. Pasting still brings plain text.
- **Review's back button** (owner's request): above the title, top left, back to where Review was opened from: the
  project's Home (named after the project), or Activity when the comparison was opened from there.
- **84px clear above and below the document** (owner's request) in Review's drafts and in the editor, so the pages
  don't start or end against the window's edge; Review's bottom room also keeps the floating button off the text.

## 2026-12-17 — Insertions in the draft icon's sage
- **On white paper and the light page an insertion is the draft icon's sage** (owner's call): the highlight is
  `--tag-sage` (#d8e1b1) itself, the same as the icon's tile, and the text a dark sage, #475b1d (5.5:1 on the sage),
  between the tile's hue and the icon glyph's. This covers Review's highlights, the change list and anywhere else an
  insertion is marked. Set as `--ins-hl` / `--ins-fg` (`--app-green-ink`) in `app.css`.
- **The sage highlight rests at half strength** (owner's call). In Review's entrance it draws in at full strength,
  holds 150ms, then fades to 50% over 700ms (`hl-settle`, on a registered `--hl-k`); everywhere else, and with
  reduced motion, it simply shows at 50%. The dark page's insertion highlight doesn't fade.
- **How it got there:** the olive text first went darker (#3f4f14, then #2f3c0c) with the highlight at half strength,
  but dark green didn't catch the eye; a vivid leaf green (#3f7a12) came next, then the icon's sage for both.
- **The dark page is unchanged**, apart from its insertion highlight being the green tint at 30% rather than 60%.
  Deletions keep their red and their 60% highlight everywhere.

## 2026-12-17 — The editor's tools in one pill at the bottom
- **All the editing tools are at the bottom of the page, in one floating pill** (owner's call; its tools replaced
  2026-12-17 by the picture's, below: "like the document
  reader in Angrove", whose controls sit in a single pill at the bottom: the chapter before and after at its ends,
  Contents between them, its card opening above). Here: "‹ Change 1" and "Change 3 ›" at the ends, stepping through
  the changes from the one last gone to (the first when none has been; an end goes at the first or last change, and
  both with no changes); between them find (on the left, owner's call) · undo, redo · B I U · Insert, Format, View. Insert, Format and View hold
  what the side panel's menu bar and toolbar had (today's date and symbols; the font, B I U, capitalisation and clear
  formatting; change bars, the list of changes, spelling, zoom and the word count), and open as cards above the pill,
  centred on their button. The panel keeps the name, the changes and Discard, Save and Finish.
- **In Redline's colours:** the pill is the card colour with a hairline and the float shadow, as Edit Into New Draft
  is on Review; the change links are the dark sage of the insertions (#475b1d; the sage accent #b8c47e on the dark
  page) and pressed tools sit on the draft icon's sage. The pill rises in from a third of its size out of a blur, as
  the reader's does; a new change number blurs in.
- **The page fades out under it** (200px, to the page colour at 95%): the page only, not the ground or the panel
  beside it (owner's call), so the fade is placed over the part of the sheet in view and follows the zoom, the window
  and sideways scrolling. The sheet keeps 140px clear below instead of 84px, so its last lines can scroll up past
  the pill.
- **And in from the top** (owner's call): a matching fade over the top of the page, 120px (no pill there). Each fade
  goes, easing out, when the page is scrolled to its end: the top one at the very top, the bottom one at the very
  bottom. In the one-column layout, where the whole window scrolls, the top fade is held at the window's top.
- **Narrow:** the pill steps down with its width (container queries): first the menus' names and the word "Change"
  go, then the dividers; in the one-column layout (under 1000px) it stays pinned to the window's bottom.
- **In the one-column layout the side panel shows all of itself** (fix): its 46vh cap clipped the foot's buttons
  (Discard, Save and Finish; Review's Previous and Next) with no scrollbar to say so. The screen scrolls as a whole
  there, so the cap is now on the list of changes alone, which scrolls in place.

## 2026-12-17 — The draft at a glance, in Edit's panel
- **What T3 Code shows in its thread card, Edit shows in the side panel's Changes section** (owner's request, then
  call: first tried as a floating card over the top right of the page, folding into a chip; then "not a card at all",
  its content in place of the Changes section). Under "Changes since Draft N": the "+words −words · N changes" button,
  which still opens the list of changes, then the changes by kind ("5 edited · 3 added · 1 removed", each with its
  dot), then rows, label dim on the left and value on the right: **Status** (a dot, ochre while not saved, sage once it
  is: "Not saved yet", "Not saved · 2 edits", "Saved 3:42 pm"), **Compared with** Draft N, **Since saving** "+12 −3"
  (only when it has changed since the last save), and **Blanks left** (a press selects the next blank after the caret
  on the page, wrapping round to the first, so typing fills it in; "None" with a tick when there are none). The list
  of changes, when open, comes under these. The hint "Open the changes to see each one" is gone; the one for no
  changes stays.
- **The foot keeps the word count, Discard, Save and Finish**; whether it is saved moved up into Status. *(Save and
  Since saving went when the draft began to save by itself; see "Edit saves by itself" below.)*
- **No progress line** (owner's call): the strip of change ticks with "you're here" from the first sketch is left out.
- **Blanks** are found by the engine (`findBlanks` in `packages/diff-core`, tested): `[●]`, `[•]`, `[ ]`, brackets
  around a line or dots, a bare line of three or more underscores, `[insert …]`, `[TBC]`, `[TBD]`, and placeholders in
  capitals such as `[LANDLORD NAME]`. Ordinary brackets ("[Tenant]", "3[a]") aren't blanks.

## 2026-12-17 — Font, size, colour and alignment; the pill's tools as in the owner's picture
- **The pill holds the tools of the owner's picture** (a text editor's bar: font ⌄, size ⌄, a colour dot, B I U,
  left / centre / right alignment), and of what it had, only find, undo and redo (owner's call). From the left: find ·
  undo · redo | the font (its name, in it) ⌄ · the size ("12 pt") ⌄ · the colour (a dot of it in a ring) | B I U |
  left, centre, right, justified (justified added: legal drafts use it). Each shows what the caret is in, and works
  on the selection or what is typed next. The change arrows at the ends and the Insert, Format and View menus are
  gone, and with them today's date, symbols, capitalisation, the change-bars and spelling switches and zoom (the
  page fits its width; spelling and change bars stay on). Ctrl+\ still clears formatting; the list of changes opens
  from the panel.
- **Narrow:** under 680px the pill drops "pt" and shortens the font's name; under 560px the font shows as "Aa" in
  it and the four alignments fold into one menu; under 470px the dividers go.
- **Drafts store all of it** (owner's call, "everything in the picture"): a run may carry a font, a size (points)
  and a colour (six hex digits, as Word writes it) beside bold, italic and underline, and a paragraph an alignment
  (centre, right, justify; left is the default and left out). Only what differs from the draft's body font and size
  is kept, and black is no colour, so files that repeat the body font on every run don't come out "formatted".
  - **The redline:** like bold, a word put in another font, size or colour is shown as taken out and put back. A
    paragraph aligned differently is a formatting change of all of it: taken out and put back whole. Blocks carry
    their paragraph's alignment, so Review, the PDF and Word show it.
  - **Word:** the reader reads each run's own w:rFonts (ascii), w:sz and w:color, and each paragraph's w:jc (not
    styles); the writer writes them back.
  - **PDF:** a run's font picks the nearest standard face (Times, Helvetica or Courier); larger text makes its line
    taller (not under exact line spacing); lines are centred, right-aligned or justified (a paragraph's wrapped lines
    have their spaces widened; its last line isn't).
  - **Review and the previews** draw fonts and sizes as they are, and colours on unchanged text only: inserted and
    deleted text keep the redline's sage and red.
  - **The editor** sets them with the browser's own commands (fontName, foreColor, justify…; a size goes in as the
    largest step and is turned into its points) and reads them back from <font> and inline styles.
  - **A size change undoes with Ctrl+Z** (owner's call), and with the pill's undo and redo. The size command runs
    in the browser's CSS mode, so the size always lands in a style attribute, which undo puts back exactly; written
    as `<font size>`, undo left the points behind whenever the browser reused a <font> it had made for a colour or a
    font. Redo puts back the browser's step rather than the points, so the editor remembers each element's points
    and restores them after a redo. Rewriting the touched paragraphs with insertHTML was tried and dropped: the
    browser merged paragraphs and carried one's alignment onto the next.
  - **A size picked with nothing selected** waits for the next character typed (shown in the pill while the caret
    stays put), which goes in at that size as one edit; typing carries on in it. Before, the browser's own step 7
    was left waiting and the text came out huge.
- **The colours offered** are Word's darker ones: Automatic, dark grey, navy, blue, purple, dark red, orange, dark
  green. The fonts: the draft's own first, then Times New Roman, Georgia, Garamond, Cambria, Arial, Calibri,
  Helvetica, Courier New. Sizes 8 to 24 pt, with the draft's own among them.


## 2026-12-17 — Filtering the changes folds rows away, not out
- **A kind turned off in "Show" folds its rows away instead of dropping them** (owner's ask): each row fades and
  slides 8px left (the way rows come in), then its height closes and the rows below rise into the gap; turned back on,
  the gap opens first and the row slides back in. The list keeps every change and marks the hidden ones (`inert`,
  `aria-hidden`), so nothing is remounted; J/K and "1 of 6" still count only what is shown. Shared by Review and
  Edit (`ChangeItem` in `Changes.tsx`, `.fold` in app.css).
- **The "N of M hidden" bar folds the same way**, keeping its last count while it goes. With every kind off, the
  list's tan group closes and "No changes of the kinds selected" fades in.
- Exits use the quicker exit timing (--t-out fade, then --t-move collapse); entrances --t-move open, then a --t-page
  fade. All tokens, so reduce motion turns it off.

## 2026-12-17 — Edit saves by itself; Compared with picks the draft
- **The draft in progress saves by itself, as in Google Docs** (owner's call: "something they don't even need to
  think about"). It saves 2 seconds after typing stops, and at least every 5 seconds while typing goes on. It also
  saves on the way out (to Review, back) and when the tab is hidden or closed; then the app writes to the browser's
  storage at once instead of after its usual 300ms. Nothing is saved until the text differs from the draft it was
  started from (so opening Edit and leaving makes no draft in progress), and nothing is saved after Finish or
  Discard. Ctrl+S still saves at once.
  - **Status** reads "Saves as you type" (a faint dot) before there is anything to save, "Saving…" (an ochre dot,
    breathing) while a save waits, and "Saved 11:12 am" (sage) after.
  - **The Save button and the Since saving row are gone**: with saving automatic they only gave something to worry
    about. The foot is the word count, Discard and Finish; Discard always asks "Discard this draft?", since there is
    now always a saved draft to drop.
- **Compared with is a menu of the project's drafts** (owner's call), the Compare screen's own list of a project's
  drafts (`DraftMenu`, exported from `DraftPage.tsx`; owner's call, "like when selecting a draft in the Compare
  screen"): each draft's name as on the timeline, "Draft N · date" under it, a tick on the one compared with, opening
  down from its button with the right edges lined up (place "under"). The draft started from is picked to begin with. Picking another compares the page with it: the heading ("Changes since
  Draft 1"), the +/− words, the number of changes, the kinds, the list and the bars beside the page. The choice is
  only for this visit: it starts at the draft started from each time, and Finish still makes the new draft's
  comparison with that draft. Finish and Discard go by the changes from the draft started from, whichever is shown.
- **The numbers count to the new draft's** when another is picked: from those shown, or up from nought when there
  were none, easing out over about half a second (reduced motion: they change at once). While typing they simply
  change.

## 2026-12-17 — The history read as Git reads a repository's
Owner's ask: the space below the History timeline on Home should hold more useful information, taking the tools Git
has for tracking changes over to drafts. Everything already there stays (owner's call: "keep everything"); four
sections are added under it, and three tools go elsewhere. The reading is in the engine, free of DOM and Node APIs
(`packages/diff-core/src/history.ts`, `merge.ts`); a paragraph is followed from draft to draft through each round's
comparison: unchanged, edited or moved.
- **Reopened Points** (a revert): changes that put back words an earlier round took out, or take out words an earlier
  round put in, in an edited paragraph or as a whole paragraph. **"Reopened"** (orange) when the earlier change had
  stood through at least one round in between, so the point looked settled; **"Pushed back"** when it answers the
  round just before. Settled ones first. Shown from two rounds on.
- **Search Every Draft** (`git log -S`): how many times some words are in each draft (a column per draft), and each
  round that put them in or took them out, with the clause and the words around them. Case, curly quotes and spacing
  don't count; a moved paragraph is not a change.
- **Who Wrote What** (`git blame`, with `-w`): each clause of the latest draft with the draft its wording is from
  ("Unchanged since Draft 1", "Wording from Draft 3", "Put in by Draft 2"), with that draft's side, and a bar of how
  many clauses are in our wording, theirs, or the first draft's. Edits that changed no words (spacing, quotes, number,
  formatting) leave a clause's wording whose it was. Opening a clause shows it in every draft (`git log -L`), each
  change marked against the draft before and runs of unchanged drafts on one line.
  - **"Put back this wording"** (a revert of one clause): the editor opens on the next draft from the latest (or the
    one already being written from it) with that clause's earlier wording, at that clause. The clause keeps the number
    it has now.
- **Drafts and Milestones** (tags): who sent each draft, **Us** (blue) or **Them** (purple), and a milestone typed in
  or picked from the usual ones (Sent to counterparty, Agreed in principle, Execution version...). Milestones show
  under the draft's name on the timeline. Stored on the draft (`side`, `milestone` on `ProjectDraft`).
- **Moved paragraphs** (`--color-moved`), in the engine: a paragraph taken out in one place and put in at another with
  the same words (its clause number, case, quotes and spacing aside) is a move, each half naming the other
  (`movedFrom`, `movedTo`). Within one stretch of changes, the paragraphs that stay in order are only renumbered (an
  edit); the rest have moved. A move's words aren't counted as words put in or taken out. Review tags them "Moved
  here" / "Moved away" with where the other half is, and the page marks them in purple with a double underline
  (purple restated on paper, like the other tag colours).
- **Edits that change no words** (`git diff -w`): an edit that changed only formatting, spacing, quotes, capitals or
  the clause number is tagged so in the list ("Quotes only", "Number only"...), and Review's Show row has a chip,
  "No word changed", to hide them. The marks on the page stay.
- **Combine Markups** (a three-way merge), a fourth action on the Home page: pick the draft both markups were made
  from and the two markups (the last three drafts to begin with). A clause only one changed takes that change; a
  clause both edited takes both when their edits touch different words; the same edit by both is taken once; a clause
  one moved (edited or not) goes where it was moved, with the other's edits. Where edits meet, or one took out a
  clause the other edited, it is a conflict: the three versions side by side to pick from, or leave it out. Once every
  conflict is settled, the result opens in the editor as the next draft, compared with the later markup. Clauses
  combined word by word lose their character formatting.

## 2026-12-17 — The workspace: one space at three distances
Owner's ask: the UI as it stood "isn't doing it", so reimagine how the pieces fit together (projects, storing drafts,
comparing new with old, writing the next draft in the app) as something more cohesive, and not a safe version of the
same. Built as a working trial on the branch `redline-reimagined-workspace`, on top of the engine and the existing
Review, Edit and history components. **Accepted by the owner the same day** ("better than what I had before"),
merged into `redline-draft-editor-export`, and the starting point for frontend design from here on. Where it
differs from an earlier entry about navigation, Home, Compare, Activity or the Timeline page, this one stands.

**The idea.** A draft is a page, and it is the same page everywhere. There is no screen per task (Home, Compare,
Review, Edit, Timeline, Activity); there is one space looked at from three distances, and moving between them is a
zoom in which each page travels from where it was to where it is next (a view transition; straight there under
reduce-motion or without the API).
- **The Shelf** (every project): each project is a pile of its drafts, the latest on top, with its unread changes and
  a "Being written" tag. A new project is a drop or a choice of files on the first tile; there is no separate upload
  page. Most recently touched first.
- **The Table** (one project): every draft in a row as a page, oldest to newest, and between each two the round's
  changes drawn as **ribbons**: a page's edge stands for the whole draft top to bottom (by length), and each ribbon
  runs from where a change was in the earlier draft to where it is in the later. Edits in ochre, additions opening
  out in sage, removals closing in red, moves crossing in purple. A draft being written sits in the row as a ghost
  page, and the row ends in the place for the next draft (drop it, choose it, or write it here). One primary button
  names the next step (carry on writing, else read the latest changes, else write the next draft). The row takes the
  height that shows every draft at once when it can; longer rows scroll sideways from their latest end and fade at
  the end that has more. Under it, **The Record**: Clauses in Play, Reopened Points, Search Every Draft, Who Wrote
  What, and Drafts and Milestones, as tabs.
- **The Desk** (one draft): the page, with the row shrunk to a **strip** along the foot. Three **lenses** on the same
  page, which stays where it is when the lens changes (the reading position is carried across):
  **Read** (the clean draft, its facts and a clause outline), **Compare** (the marked-up page and the list of
  changes, as Review was) and **Write** (the editor, as Edit was, which makes the next draft from this one).
  - Compare is against the draft before by default; any earlier draft can be picked ("vs" above the page since 2026-12-18, or Shift+click
    on the strip). Picking a later one swaps the two.
  - The strip flips drafts by click or by dragging along it; `[` and `]` step, `R` `C` `W` pick the lens.
  - A draft joins from the strip's "+" (a Word file, written here, or a sample) or by dropping files anywhere, and
    opens compared with the one before. "Add next draft", once every change is read, opens the same menu.
  - Finishing a draft in Write makes it the draft on the page, compared with the one it came from.
- **The bar** along the top: the breadcrumb (Projects › project › draft) is the way out and the only navigation; the
  lens switch sits in its middle on the Desk; Settings at the end.

**What this replaces.** The sidebar (and with it the design system's sidebar navigation, a knowing departure), the
Home page with the Crown Fold, the Compare/upload page, the Activity page and the full Timeline page. Their files
are still in the tree, unused by the shell (`Sidebar`, `ComparePage`, `Activity`, and most of `ProjectHome` and
`TimelinePage`, which still lend the shell a few small parts); removing them is a clean-up not yet done. Combine
Markups and Settings are the same pages, opened inside the shell.

**Kept as they were.** The engine, the store and the model (nothing stored changes shape), Review's and Edit's
panels and pages, export, the history tools, the tokens and component styles. New styles are in
`apps/web/src/styles/workspace.css`, which uses the existing tokens; the design-system copies are not edited.

**Smaller decisions made on the way.**
- A draft being written carries no number on the strip or the Table until it is finished. If another draft arrives
  while one still has the name it was given ("… – Draft 3"), that name moves up with the count.
- A view arrived at by zoom never plays its own entrance, during the flight or after it.
- Not built: deleting or reordering drafts, and deleting a project (as before). "Try the Sample Lease" makes a new
  sample project each time.

## 2026-12-17 — The Crown Fold, back on the Table
Owner's ask: bring back the scroll effect from the old Home page (the Crown Fold, after the Apple Watch's digital
crown), between a project's drafts and the Record under them.
- **The Table is two pages with the fold between them**, as Home was: the drafts (heading, the row of pages with its
  ribbons, the legend) are the first screen, all of it, and **The Record** is the next. Scrolling at the fold pushes
  the page, the Record peeking in blurred and faint; far enough in one go and it glides over, short of that it
  springs back. The same going back up from the Record's top. It is the same `useScrollGate` with the feel the owner
  tuned, unchanged.
- **The first screen is at least the window's height**, so the fold is at the bottom of the window. The pages take
  the height the window leaves them under the heading (520px at most, 200px at least), and the row sits in the
  middle of that space. The Record no longer shows under the row until the fold is pushed.
- **A thin arrow at the foot** says the Record is below and glides over to it; it fades as the Record comes in.
- **The scroll bar is the page dots** at the right edge, as on Home: two dots, the lower one opening into a track
  with a thumb while the Record is up.
- **The Record's parts rise in** once the fold is crossed (movement only), each time it is reached.
- Scrolling sideways along the row of drafts doesn't push at the fold.

## 2026-12-17 — The strip floats, and rests as a line of dots
Owner's ask: the Desk's strip took a band of the window for little; float it over the page with no ground of its own,
as the old timeline's dots on a line, opening into the pages on hover.
- **The strip floats** at the foot of the Desk (`position: absolute`, no background or border); the page runs to the
  bottom of the window under it, with 72px kept clear at the end of the page so the last line isn't under the dots.
- **At rest it is the timeline's line of dots**: each draft a ring with a dot inside, joined by a line; the draft on
  the page in ink, ringed again; the draft it is compared with in sage, the line between the two in sage; a draft
  being written an ochre dashed ring, the next draft an empty dashed one; an unread round's red dot above its stretch
  of line. The counts and names fold away.
- **Pointed at, it opens** into the pages as before (each page grows out of its dot); it also opens when tabbed into,
  and stays open while its "Next draft" menu is up. It folds back 90ms after the pointer leaves, so passing out and
  back doesn't flicker it. It moves quicker than the app's other size changes (owner's call): about 210ms for the
  pages growing and shrinking, 130ms for the fades (55% and 60% of `--t-move` and `--t-fast`, so reduced motion
  still stills it).
- With no ground under it, the names and counts keep a soft halo of the canvas colour so they read over the page.
- **Opened, a gradient rises behind it** (owner's ask): the canvas colour, solid at the foot and fading out upward
  and to the sides (an ellipse centred under the strip, so the changes panel beside it is left alone). It is there
  at rest too (owner's call), smaller, just round the line of dots, and grows with the strip when it opens.
- **Open, the drafts are joined by lines, not counts** (owner's ask): the +/− between two pages is gone; the line
  between them is the line of dots' own, **the same length open and at rest** (26px; owner's call): opening, only
  the dots grow, each into its page, and the lines run between the pages with 6px clear of each (at rest they
  still touch the dots). So a draft is as wide as its page,
  and its name, wider, is centred under it without taking room (it can use about half the way to each neighbour,
  so long names are cut shorter than before). Sage between the two drafts being compared (the line that ran under the strip's names is gone
  with it). Pointed at, a line darkens and **a tip trails the pointer** above it: the round's words added and removed
  (rolling, as on the old timeline's card; but the card arrives at full strength, no fade, and the counts pop to 115%
  and back over about 420ms, in place of its blur-in),
  "→ Draft 2" (only the draft the round led to), and how many of its changes are still to read. A click still opens the round. The red "to read" dot sits
  just over its line, open or at rest.
- **Shelved for now** (owner's call, later the same day): the strip is taken off the Desk, its code kept as it is
  (`Strip.tsx` and its styles, with everything above). It is behind `SHOW_STRIP` in `App.tsx`; set it to `true` to
  bring it back. Without it, drafts are reached by the breadcrumb and `[` `]`; "Add next draft", once every change is
  read, opens the file picker instead of the strip's menu.
- **Removed** (owner's call, 2026-12-18): the strip is gone from the code, not just from the screen. `Strip.tsx`,
  its styles, `SHOW_STRIP` and the strip's "Next draft" menu (`AddMenu.tsx`, which only the strip opened) are
  deleted. The Table's gap card, which had lived in `Strip.tsx`, is kept in its own file (`GapTip.tsx`, styles
  `.gap-tip`), with its pop unchanged. The Desk is the page alone again: its 72px clear room at the foot is back to
  56px, and the workspace grid has no row for a strip. Drafts on the Desk are reached by the breadcrumb and `[` `]`;
  "Add next draft" opens the file picker, and drafts still come in by dropping files or from the Table.

## 2026-12-17 — The Table's ribbons shelved: a dotted line between the drafts
Owner's ask: take away the coloured shapes between a project's drafts on the Table, and put a dotted line with a card
that shows the diff, as the Desk's strip had; keep the code.
- **The ribbons, the figures under them and their legend are shelved**, their code kept as it is, behind
  `SHOW_RIBBONS` in `Table.tsx`; set it to `true` to bring them back. With the legend gone the pages get its room.
- **Between two pages, a dotted line** across the gap at the pages' middle, 14px clear of each page; the whole gap,
  the pages' height, is its target. Pointed at, it darkens and **the strip's card** (`GapTip`, now exported from
  `Strip.tsx`) trails the pointer: the words added and removed (rolling), "Draft 1 → Draft 2", how many changes and
  how many days later, and how many are still to read. A click opens the round, as the figures did.
- An unread round keeps its red dot, just over its line.
- A draft being written: its line is ochre, and its card says "Being written: so far". A click carries on writing.

## 2026-12-17 — Triage, a fourth lens; and a chooser in front of the Desk (a trial)
Owner's idea: a quick way through a draft's changes as cards to swipe, for a lawyer on the go (the phone app later).
Shaped in discussion before building: the cards are the round's **changes**, not passages of the draft; it is
**sorting, not reviewing**; and a change that touches a defined term says so, since a card on its own hides that.
- **Triage is a lens**, first in the switch: **Triage · Read · Compare · Write** (owner, 2026-12-18, as in the
  chooser; it was between Read and Compare), `T` for it. Off for a first
  draft, as Compare is, and compared against the same draft (the "vs" menu shows in its heading).
- **One card per change**, set in the draft's font on white paper (it follows Document Dark Mode as the pages do): the
  clause, its kind, what it touches, and the paragraph marked up; "Show the clauses around it" (or Space) adds the
  paragraphs either side. The next two cards show under it.
- **Swipe right (or →) passes it as fine, left (or ←) flags it**, with an optional note typed on the card (Enter flags
  with it). Dragged, the card leans and tilts, "Fine" or "Flag" showing through; far or fast enough and it flies off.
  Z (or Backspace, or Undo) takes the last one back. Every swipe has a button and a key.
- **Order: the weightiest first** (`triageChanges` in packages/diff-core, with tests). Signals, found in the words
  alone: a definition put in, changed or taken out (with how many other paragraphs use the term; taken out while still
  used ranks highest), a defined term brought into the clause (and where it is defined; terms in a third or more of
  the paragraphs, like the parties, are left out), money, time or dates, liability or risk words, and "shall" turned
  "may" (or back). A bracketed definition — (“Lessor”) — is the words just before it, so a date changed in the same
  sentence doesn't read as a new meaning. **Edits that change no words** (spacing, quotes, capitals, numbers,
  formatting) come last on one card, passed or flagged together.
- **Kept apart from reading**: marks are stored on the comparison (`Run.triage`), not in `seen`. A change passed as
  fine stays unticked in Compare; a flagged one shows an ochre flag in Compare's list (its note as the tip). The panel
  lists what is flagged; a click opens it in Compare, which counts as reading it. Finished, the deck offers "Read the
  flagged changes".
- **On a phone** the deck comes first and the tally and flagged list under it; the key hints hide on touch screens.
  Under 520px the bar keeps only the brand, the four lenses and Settings (the crumbs give way; the brand goes home).
- **The chooser (a trial, behind `SHOW_CHOOSER` in App.tsx; owner's call: try it, and cut it if the lenses alone are
  better).** A draft that arrives (dropped, chosen or a sample) or is picked on the Table opens on it rather than
  straight into Compare: the draft's first page on the right (the page flies there from the Table), on the left its
  number, date and what changed since the draft before, and the four ways in (Triage, Read, Compare, Write: Triage
  heads the list, owner 2026-12-18, as the first pass through a new draft), each with a line and its state ("3 of 8
  sorted", "5 of 8 read"). One is **suggested**, marked by its "Suggested" tag: Read for a first draft or one with no
  changes; Triage for 6 or more changes not yet sorted or read; Compare while any are unread; else Write.
  **One row is highlighted, and it is the focused one, so Enter opens it** (owner, 2026-12-18, replacing "the suggested
  one has the focus" and "no row is raised by default"): the top row that is open when the chooser shows a draft, then
  wherever ↑ ↓ or the pointer takes it (moving over a row focuses it). Highlighted is the card colour with the icon's
  tile in the draft tag's sage (parchment otherwise); there is no focus ring and no separate hover, so a resting
  pointer never lights a second row. R, T,
  C, W pick one; Esc goes back to the Table. The bar's lens switch is not shown on it (owner, 2026-12-18: it repeated the four ways in; it was there with none chosen). When the
  Desk opens, the switch **unfolds from the chosen lens** (owner, same day): the track hugs that lens with no padding and
  drops in with it from 16px above, fading in (`--t-panel`; first tried growing in from 60%, owner swapped it for the
  drop); after a beat the track opens to its full width and padding (`--t-move`), the lenses sliding back into
  place and the others fading in. **Leaving the Desk plays the same timeline backwards** (owner,
  same day): the bar keeps the switch, inert, until it has folded back into the chosen lens and risen away, then drops
  it; coming back before then starts a new one. Every part ends at the same time so that, reversed, they all start
  together. In a zoom the bar has its own view-transition name and is shown live, not crossfaded, so both play in
  view. Played with the Web Animations API from measured widths (TopBar.tsx `playFold`); it replaces the switch's old
  rise, and is skipped under reduced motion. It plays at 0.7 of those durations with a 100ms beat (owner, same day:
  "a bit faster"), about 680ms each way, was 975ms. **Both ways move on `--ease` (0.55, 0, 0.17, 1)** (owner, same
  day): played backwards a curve comes out mirrored, so the way out is laid down on `--ease-back` (its mirror,
  0.83, 0, 0.45, 1) and reads on screen as `--ease`, checked against the curve at a quarter, half and three quarters. Opening a change
  from the Table's Record, writing, or finishing a draft still goes straight to the Desk. Set `SHOW_CHOOSER` to false
  to go back to opening on Compare.

## 2026-12-17 — Triage in three columns, with the cards dragged between them
Owner's notes after trying Triage; this replaces the panel layout above (the panel, its tally and the stamps on the
card are gone).
- **The draft's name above the deck; Flagged on the left, Fine on the right**, each a column of the cards sorted into
  it, the latest at the top, with the note under a flagged one. Each column has a target at its top (its icon, name and
  count). **The progress under the deck**: "3 of 8", the meter, Undo and the keys.
- **The next cards are drawn whole and solid** under the top one, so nothing loads or pops in when it goes.
- **A dragged card trails the pointer**, closing a fifth of the gap each frame, as the timeline's card does, and follows
  most of the pointer's up-and-down (80%) as well as its side-to-side. It tilts with how far it has gone.
- **Far enough (30% of the deck's width, 90–200px), the side it heads for lights up**: the column's target fills with
  its colour and shows "Flag it" or "Pass as fine" with the icon, over the card. Let go there and the card flies into
  that column, shrinking as it goes in; short of it, it settles back on the deck.
- **The edges of the space fade into the canvas** (56px a side), so a card carried past them fades out instead of being
  cut off.
- **Cards can move again**: drag one out of a column back onto the deck ("Back on the deck" shows where it lands) or
  across to the other column. It trails the pointer as a small card. Each also has two buttons, for the keyboard:
  back on the deck, and to the other column. Clicking one still opens it in Compare. Undo takes back the last card sorted.
- **On a phone** it is one column: the name, the deck and its progress, then Flagged and Fine. With the columns under
  the deck, each side of the deck shows "Flag" or "Fine" with its icon as a card nears it.

## 2026-12-17 — Triage's columns use Compare's rows; sorting doesn't wait for the animation
Owner's notes on the three columns.
- **The columns' items are Compare's list of changes**: the same row (`ChangeRow`) on the same surface, with its colour
  dot, clause, the words taken out and put in, and the reviewed tick. The card of edits that change no words is one row,
  its line saying what kind of edits they are (`ChangeRow` takes a `line` for that). A flagged change's note sits under
  its row. The back-on-the-deck and other-column buttons show over the row's corner on hover. A row carried out of a
  column trails the pointer as that same row.
- **Sorting happens the moment the key is pressed** (or the card let go): the next card is up at once and can be sorted
  straight away, while a copy of the one just sent flies into its column over it. Several can be in flight at once; each
  row comes into its column as its flight lands.
- **The progress sits further under the deck** (64px) and is a fixed width, 460px (about three-quarters of the card at
  full width), not the card's width.

## 2026-12-18 — The chooser opens and closes faster, in the same time
Owner's call: clicking a draft and seeing Read · Triage · Compare · Write took too long; then, that opening and
closing it should take the same time. A zoom into or out of the chooser (back to the Table, or on to the Desk through a
lens) is marked `.ws-zoom-quick` (zoom.ts) and plays in about a third of a second instead of over half: the page's
flight is `--t-page` (320ms, was `--t-flight`, 560ms) and the view under it crossfades in `--t-popup` (200ms, was
320ms). The chooser's left column rises in `--t-popup`, and its four rows slide in over 200ms each starting at 40ms,
30ms apart (were 240ms from 120ms, 50ms apart), all in by ~330ms. Every other zoom keeps the usual flight.
- **One curve both ways**, `--ease` (0.55, 0, 0.17, 1), including when the chooser is left before it has finished
  opening. That case used to fall back to the browser's default (250ms `ease`), and the Table replayed its own
  entrance: the zoom cut short lifted `.ws-zoom` as it ended, taking it from the zoom that cut it short. Now only the
  latest zoom lifts the marks (zoom.ts `latest`); this holds for every zoom, not only the chooser's.

## 2026-12-18 — The chooser steps through the project's drafts
Owner's design: the chooser shows one draft, but every draft of the project is a step away from it.
- **The drafts sit side by side, one to a screen**, and slide sideways to the one asked for, text and page together,
  on a spring (`spring.ts`: stiffness 170, damping 20), not a timed curve: whatever moves them, they get going, carry
  their speed if sent somewhere new mid-way, run about 2% past and settle back. (Tried and dropped the same day, owner's
  call: the text gliding at an even speed with only the page on the spring, trailing it like a cursor's card.) Only
  the draft in front flies to and from the Table; the others are inert.
- **Big bare arrows with stems either side** (lucide ArrowLeft/ArrowRight, 36px, no ring or fill), none past the first
  or last. Pointed at (or focused from the keyboard), an arrow names its draft beside it in plain text ("Draft 3", and
  its date under it), on the side away from where it points, and the drafts lean 24px the other way (on the same
  spring). The name is kept short, and the sides kept wide enough (`.choose-slide` padding), so it clears
  the draft at any width; the dots' card has the whole name.
- **Each arrow's hit area is the whole side** (owner, same day): a strip the chooser's full height and as wide as the
  draft's margin (`--choose-gutter`, the same value as the slide's side padding), so anywhere beside the draft steps to
  the next and names it. The arrow mark stays where it was; the focus ring and the press go on the mark, not the strip.
  The wheel over a strip still scrolls the draft.
- **Dots along the foot**, one per draft, the one in front a longer bar; a click goes straight to one. Pointed at, the
  dark card trails the pointer naming the draft, on two springs.
- **Keys: ← and → step between drafts; ↑ and ↓ move through the ways in that are open** (stopping at the ends), and
  Enter opens the one with the focus. A draft brought to the front is against the one before it, as one opened from
  the Table is.

## 2026-12-18 — Triage: Fine on the left, the name over the deck, rows that open and close, a card on hover
Owner's notes on the three columns.
- **Fine on the left, Flagged on the right** (were the other way round), and the keys and drags follow: ← (or a drag
  left) passes a card as fine, → (or a drag right) flags it. The card's buttons swap to match (Fine on the left).
- **The draft's name sits over the deck, as the progress sits under it**: both in the middle column, the same width.
  The columns run the full height. The progress is narrower: 380px (was 460px).
- **A column grows and shrinks rather than jumping.** A card coming in opens its row's height first (so the rows under
  it slide down), sliding in as it opens; a card going out (back to the deck, or across) fades and slides away, then
  its height closes and the rows under it rise. The column's "Drag a card here" line folds away as the first card
  comes in and opens again when the last goes.
- **Hovering a row brings its whole card up beside the column**, toward the deck and level with the row (kept on the
  screen), with a flag's note under it. Moving from row to row it glides to the next; it goes when the pointer leaves,
  or as a row is pressed or carried. With no room to the side (the columns under the deck), it comes up over the row.
  Only to look at; a click on the row still opens it in Compare.
- **All sorted, the draft's name is the finished state**: a tick opens over it and, with anything flagged, "Read the
  flagged changes" opens under the "Compared with Draft N" line. The "All N Sorted" block where the card was is gone;
  the deck's space closes as the last card lands, so the name slides down to the middle while the tick and button open
  (and it all reverses if a card is taken back). "Nothing to sort" (two drafts with the same text) is unchanged.

## 2026-12-18 — Triage decides: Accept or Push back, and ends in an issues list and a response draft
Owner's notes: Triage was interesting, but useless once everything was sorted. Fine or Flag decided nothing: a flag
was an icon in Compare, and passing a change saved no work. Now each swipe is the decision a lawyer makes on the other
side's change, and the sorting adds up to something.
- **Fine becomes Accept, Flag becomes Push back** (the same keys and sides: ← accept, → push back). The note on the
  card is **our position** ("Why it goes back, or what we'd take instead"), kept with a push-back. Stored as before
  (`TriageMark` 'fine' and 'flag'), so marks already made carry over. Compare's flag now reads "Pushed back in Triage".
- **Every card sorted, the deck's place holds the issues list** (`IssuesList.tsx`, `issues.css`), replacing the
  tick and "Read the flagged changes" over the name: the changes pushed back in the deck's order (the weightiest first),
  numbered, each with its clause, the change marked up in the draft's font on white paper, our position (edited in
  place, so it can be finished after the swipe) and "Read in Compare" (with "Read" once it has been).
- **Copy as text**: the list as plain text, one issue to a paragraph with the words taken out and put in, to paste
  into an email. Where the browser refuses the clipboard, it copies the older way, and says so if that fails too.
- **Write the response draft**: the later draft with the changes pushed back taken back out and the rest kept
  (`respondTo` in diff-core, with tests: a paragraph put in comes out, one taken out comes back where it was, an edit
  gets its earlier words, and a move pushed back at either end goes back where it was), opened in Write as the next
  draft. If a next draft from it is already being written, the button asks first ("Replace the draft being written?").
- Not yet (a trial first): a third pile (ask the client); positions carried into the response draft as comments; the
  issues list exported to Word.
- **The card brought up on hover keeps a set distance (18px) from its column**, not from where the row's text ends, and
  comes and goes as a pop-up does (`settle` in, `settle-back` out: a little large to its size as it fades in, shrinking
  back as it fades out), growing from the column's side level with the row. A column's rows stay its width (a long
  clause ends in an ellipsis); they had run past it.
- **Triage's cards take the app's theme, light or dark**, not the documents' white paper (they are off the document
  surfaces in app.css, so Document Dark Mode no longer applies to them), in the colour of the lens switch's chosen
  lens (`--seg-on`): on the parchment ground #3b342d on #120f0c in dark mode, and the background itself, #f7f3e9, in
  light mode, the card set apart by its ring and shadow. (Tried the same day and changed, owner's calls: the background
  with 10% white over it, #2a2724 in dark; then with 8% parchment, #24211e.) The card on hover is the same.

## 2026-12-18 — Shadows follow the theme; the issues list in the cards' colour in dark mode
Owner's notes: in dark mode the shadows looked like a glow.
- **One shadow colour per theme** (app.css `--shade`, with `--shade-k` for strength): the warm brown (40 28 12) on the
  light grounds, as before, and black in dark mode at 2.5 times the alpha, as the design system's dark shadows are
  stronger. The brown was lighter than the dark canvas, so over it a shadow lightened the page. Every shadow written in
  that brown (the cards, the hover card, the Shelf's and the Table's pages, the strip, the chooser's page, the issues
  list) now uses `rgb(var(--shade) / calc(alpha * var(--shade-k)))`; the design system's `--shadow-*` tokens were
  already black in dark mode. A column's target lighting up in its own colour as a card nears it is a highlight, not a
  shadow, and is unchanged.
- **The issues list is in the cards' colour in dark mode** (`--seg-on`, #3b342d on the parchment ground) and takes the
  app's theme there: the colours the paper sets on it are handed back (issues.css). In light mode it is still white
  paper.

## 2026-12-18 — Pointer-following tips fade and scale in and out
Owner's request: across the app, the cards that trail the pointer come and go rather than just appearing.
- **Every pointer-following tip** (the compact timeline's card, the strip's and Table's gap card, the chooser's dot
  card, Settings' cursor tip) **comes in as Triage's hover card does**: fading in while it scales down from 104% to
  100%, and on leaving, fading out while it grows back to 104% (`--t-popup`, `--ease` in, `--ease-back` out). It
  scales from the corner nearest the pointer: top-left for the cards below and right of it, the foot for those above.
- It keeps trailing the pointer while it fades out (`tipPresence.ts` keeps it on screen until the fade ends). Pointed
  at again mid-fade, it turns round from where it had got to; moving between neighbouring gaps or dots keeps the one
  card, so it doesn't fade out and back in. Replaces "the card arrives at full strength, no fade" for the strip's tip
  (its counts still pop to 115%), and Settings' tip no longer vanishes at once.

## 2026-12-18 — The Record is one page, not five tabs
Owner's ask: the Record wasn't doing enough. It was five history tools behind tabs, one at a time, and it opened on
Clauses in Play, which is empty for any project with two drafts (as was Reopened Points). It also showed nothing of
the reviewer's own work. Where this differs from the Workspace entry's "The Record: … as tabs", this one stands.
- **One page, top to bottom; each part only once it has something to say** (`workspace/Record.tsx`):
  - **Where things stand**, a sentence under the heading: the drafts and days, the latest draft (from us or them, its
    date and milestone), whose move it is once the latest's side is set, then open points and changes not yet read.
  - **Open Points**: every change flagged in Triage, with the position typed on its card, and what the draft after it
    did with it: **Open** (no later draft yet), **Still in** / **Still out** (left as it was), **Changed again**, or
    **Resolved** (put back as it was). Open first, resolved last and quieter. A row opens where the later draft
    changed it, or the flagged change itself. Shown even before anything is flagged, saying what collects there.
    The labels don't assume who sent the later draft.
  - **Terms Over Time**: each amount, rate, period or date in the latest draft that some round changed, draft by draft
    ("$4,500 → $4,200", Draft 1 · Drafts 2–3), the current one in bold; a step opens the change that made it.
  - **Clauses by Round** (replaces Clauses in Play): a row for each numbered clause a round changed, in the latest
    draft's order, a column for each round headed by the later draft's number and side, a square in the change colours
    where the round changed it (hollow when no words changed; purple for a move), and what it touches (money, time,
    risk, an obligation, a definition, from Triage's signals). A clause is followed through the drafts, so one
    renumbered along the way is one row under its number now; clauses taken out come last. "All · In play" (changed in
    more than one round). A square opens that change. Works from two drafts.
  - **Reopened Points** (only when there are some) and **Who Wrote What**, as they were.
- **Search Every Draft is the box in the Record's head**; what it finds shows above the rest while there are words in
  it. Escape or × clears it.
- **Drafts and Milestones left the Record**: who sent a draft and its milestone are set in the Read lens.
- Engine (`@redline/diff-core`, with tests): `termsOverTime` (terms.ts; a paragraph's figures paired by position, kept
  together on one line when a draft has more or fewer of them) and `followUp` (follow.ts; what the next round did with
  a change). Triage's money and time patterns are shared from triage.ts.
- **The filter chip is not a switch**: the design system's `.chip` is a legend you click, struck through when off, so
  Who Wrote What's "Changed clauses only" chip is now a segmented control (All · Changed), as Clauses by Round's is.
- Not shown: comparison notes (the Activity page's), since nothing in the workspace writes them now.

## 2026-12-18 — The Table steps through its drafts with the arrow keys
Owner's ask: on the Table, the arrow keys should move through the drafts and Enter open the one selected.
- **← and → step along the row's pages** (the drafts, then a draft being written); Home and End go to the first and the
  latest. The first press lands on the latest draft, the end the row opens at. The page stepped to takes the focus, so
  **Enter opens it** as a click would (a draft to the chooser; a draft being written back to writing). The row scrolls
  sideways to keep it in view, with 48px to spare; the screen itself doesn't move.
- A page reached this way **looks pointed at** (it lifts, as on hover) **and is not ringed**
  (`data-keyed` on `.tb-row-wrap`, cleared when the pointer moves or Tab is pressed; Tab's own focus still rings).
- Not while the Record is up, while typing in the project's name or description, or with a modifier key held. The
  slot for the next draft is not a stop: it is a file drop, reached with Tab.
- **↓ crosses the fold to the Record, ↑ comes back up to the drafts** (owner, same day), as the arrow and the dots do;
  ↑ goes back from anywhere in the Record, not only its top. A page stepped to loses the focus on the way down, so
  Enter on the Record doesn't open it. Esc: see below.
- **Hover grows as well as lifts** (owner, same day): a page on the Table rises 6px and scales to 105%, and so does
  one stepped to with the arrows; a project's pile on the projects screen scales to 105% (the whole pile, under its
  name) along with the sheets fanning out.

## 2026-12-18 — Esc is Back, everywhere; the projects stepped through with the arrow keys
Owner's ask: Esc always goes back to the previous page; the arrow keys move through the projects.
- **Esc goes back to the page this one was reached from** (App.tsx), one key for every screen in place of the
  chooser's and the Table's own. The pages are kept as a trail in the order reached. Coming to a page already on it
  cuts the trail back to there, so after a breadcrumb Esc goes up, not round in a circle. Moving about on one page
  (another draft, another lens) only updates where it stands, and going back returns to it as it was left. So:
  Desk → the chooser (if it came that way) → the Table → the projects; Settings → wherever it was opened from; Combine
  Markups → the Table. On the projects screen Esc does nothing.
- **Whatever is open on the page has the key first**: a menu or popover closes, and the drafts side by side stack
  again (ReviewPage's key handler moved from the window to the document so it hears Esc before App does). Only the
  next Esc leaves. **In a text field Esc steps out of it** (after its own meaning, such as putting a name back); the
  next one goes back. This covers the Write lens's editor too.
- **The projects screen steps with the arrow keys** (Shelf.tsx): ← and → through the projects in order (the one
  touched last first), ↑ and ↓ to the row above or below, to the project nearest across; Home and End to the first and
  the last. The first press lands on the first project; Enter opens the one stepped to. As on the Table it looks
  pointed at (the pile fans, lifts and grows 5%) and is not ringed (`data-keyed` on `.shelf-grid`, cleared when the
  pointer moves or Tab is pressed).

## 2026-12-18 — Changing lens slides the whole lens
*Between Read, Compare and Write, replaced on 2026-12-22 ("The page stays put between Read, Compare and Write"); the
slide is now only between Triage and Compare.*

Owner's ask: switching lens in the bar cut straight to the next one. Read, Compare and Write only swapped their side
panels while the page stood still, and Triage played nothing on the way out (a quarter-second pause, then the cut).
Where this differs from the Workspace entry ("the page, which stays where it is when the lens changes"), this one
stands; the reading position is still carried across.
- **Everything on the stage slides, the way the switch reads** (`workspace/lensSlide.ts`): to a lens further right
  (Triage · Read · Compare · Write), the lens on screen goes 20px left as it fades, and the next comes in 20px from
  the right over `--t-panel`; to one further left, the other way. A panel screen's slide (DESIGN.md §6), applied to the
  whole lens, page included.
- The way out takes exactly as long as the lens's own leaving (SidePanel `leaveMs`, `--t-out` and the sections'
  stagger), so the two end together; the panel's sections still sink out and rise in inside it.
- Every change of lens on the same draft slides in; the switch, the R T C W keys, and Triage's "read it in Compare"
  and "Respond" slide the lens on screen out as well. Write's own way back to Compare (its panel's) plays the editor's
  leaving and then slides Compare in. Not a change of draft or place, which have their own motion. Off under reduced
  motion.
- The switch takes its order from `LENS_ORDER`, so the direction always matches what the reader sees.
- The draft compared against was first animated in and out beside the switch; the same day it left the bar
  altogether (next entry), so it now slides with the lens it belongs to.

## 2026-12-18 — The draft compared against is on the page, not the bar
Owner's call: the "vs" selector belongs with the draft, not beside the lens switch. Where earlier entries put it in
the bar, this one stands.
- **One selector, `workspace/AgainstPicker.tsx`**: "vs" and the draft's name, a menu of every earlier draft when there
  is more than one (it opens under the button, centred on it). The bar's middle is now only the lens switch.
- **Compare: above the page.** It floats centred over the top of the drafts, in a taller clear room above the page
  (60px rather than 40), with the floating shadow, and stays there as the page scrolls under it, so it can always be
  reached. The panel's "Compared with Draft N" stays as it was.
- **Triage: in the heading over the deck**, in place of "Compared with Draft N": the selector, then "8 cards to sort".
- It is part of the lens, so it slides in and out with it (the lens-slide entry above); it needs no motion of its own.
- Write keeps its own "Compared with" in its panel. Read has none.

## 2026-12-18 — A public README with screenshots
Owner's ask: a fuller README for GitHub, with screenshots.
- **The README is written for someone meeting Redline for the first time**: what it does, a tour of the screens
  (Table, chooser, Triage and its issues list, Compare, Read, Write, the Record), getting started, the keys, how it is
  built, the engine on its own, privacy, and known limits. It is kept to what is built; plans are marked as plans.
- **Screenshots live in `docs/screenshots/`, a light and a dark of each**, shown with `<picture>` so GitHub picks the
  one matching the reader's theme. 1440×900 at 1×, PNG (about 2.8 MB for the 16).
- **They show only the built-in sample lease** (Try the Sample Lease, Triage on Draft 2 with three changes pushed back,
  then Sample for Draft 3), with invented positions and an invented project description. Taken in a fresh headless
  Edge profile over the DevTools protocol, so no saved projects appear. Retake them when a screen they show changes.

## 2026-12-18 — Motion blur on the chooser's slide (prototype)
A trial, on the chooser only, to see whether motion blur reads well and what it costs before using it anywhere else.
Not in the design system (DESIGN.md §6 has no motion blur); if it stays, it goes there first.
- **Along the way it moves, by its speed** (`workspace/motionBlur.ts`): CSS `blur()` blurs every way at once, so each
  blurred thing gets an SVG filter of its own, an `feGaussianBlur` along x only, set each frame from the spring's
  speed (`spring.ts` now passes its speed to its callback). About what a camera with its shutter open 1/120s would see:
  a spread of 0.29 × speed / 120 px, at most 16px, none under 1px (about 400px a second), so the lean beside an arrow
  and the spring's settle back past its mark stay sharp.
- **Only the drafts on screen.** The track is every draft side by side; filtering it whole would repaint them all.
  Each draft is filtered only while some of it is in view.
- **Dropped if the machine can't keep up**, as the scrolling reveal's blur is (`useScrollGate.ts`): of 24 frames timed
  while it's on, 6 or more running 1.7 times the display's pace drop it for the rest of the visit.
- Off under reduced motion (the spring jumps there anyway, at no speed).
- Where motion blur could go next, and why most of the app's motion can't use it: most of it is too slow to show it
  (the lens slide is 20px over 360ms, under a pixel a frame), and its CSS and Web Animations keyframes have no speed
  to read, so they would have to be driven by script first. The fold's flick and the timeline are the candidates.

## 2026-12-18 — Zooming out of a draft, the Table's row scrolls to meet its page
Owner's report: after stepping to another draft in the chooser (or opening one from a scrolled row), Esc flew the page
back to a thumbnail off the edge of the window, so it vanished instead of landing.
- **The row comes back where it was left** (Table.tsx `rowAt`, kept as it scrolls), not reset to its latest end; opened
  from the projects it still opens at the latest end.
- **If the page's thumbnail isn't on show there, the row scrolls as the page flies home**, on the flight's own time
  (`--t-page` when the zoom is a quick one, else `--t-flight`) and curve (`--ease`), so the page comes to rest at the
  end of the row it was coming in from, 48px in, as the arrow keys leave a page. The flying page follows its thumbnail
  frame by frame (a view transition's pages end where their element is). Taking the row (wheel or pointer) stops it.
- These scrolls are instant (`behavior: 'instant'`): the design system's `scroll-behavior: smooth` on everything would
  turn each frame's step into a glide of its own, and had been doing so to the row's opening scroll too.
- Under 900px the chooser hides its page, so there is no flight to follow; the row still scrolls to the draft.
- **Between the Table and the chooser the zoom takes the usual flight again** (owner, same day: slow enough to see the
  row scroll, about as long as an iPhone app opening or closing): the page flies in `--t-flight` (560ms) and the view
  under it crossfades in `--t-page`, rather than the quick zoom's 320ms and 200ms. zoom.ts no longer marks it
  `.ws-zoom-quick` when the Table is either end. Between the chooser and the Desk it stays quick, as the entry above
  ("The chooser opens and closes faster") has it; that entry stands for that zoom only.
- **And on an iPhone app's curve** (owner, same day), the one exception to the design system's "one curve
  everywhere": a critically damped spring with a 0.5s response, quick off the mark and a long settle with no bounce
  (half way in a quarter of the time, where `--ease` is barely moving), scaled to land exactly at 560ms. It is the
  app's own, not a token: workspace.css has it as CSS `linear()` for the page's flight (`.ws-zoom-app`, which zoom.ts
  sets when the Table is one end and the chooser the other) and zoom.ts `appCurve` for the row's scroll, which uses it
  in the same zoom. Every other zoom, and the chooser's own entrance, keep `--ease`.
- **Picking a page on the Table, the whole Table shrinks away behind it** (owner, same day), as a phone's home screen
  does behind an app opening: everything but the picked page (the rest of the row, drafts being written, the next
  draft's slot) shrinks to 90% as it fades, and grows back from 90% as the page flies home. The bar stays put. So
  that the row's other pages go with the Table rather than fading on their own, only the page that flies keeps its
  name in that zoom: zoom.ts takes `flies` (App's openDraft and addDrafts pass it when going to the chooser) and marks
  the rest `data-vt-still`; on the way back it keeps only the name the chooser had. Classes `.ws-zoom-open` and
  `.ws-zoom-close` carry the direction. (First tried: each other page shrinking on its own; the owner preferred the
  screen as a whole.) **It blurs as it goes** (owner, same day), to match the Crown Fold: 24px fully out, as the
  fold's hidden section is, and clear again on the way back. **It takes as long as the page's flight** (owner, same
  day): `--t-flight` on the app curve, not the view's usual `--t-page`; the view coming in crossfades over the same
  time, so the two don't overlap brighter.
- **A pile on the Shelf shows at most three pages** (owner, same day; was five): the latest and two sheets' edges
  behind it. **Every draft flies**: the pile holds a sheet for each draft before the latest, oldest at the bottom,
  each named for its draft. The two nearest the top show their edges; the rest lie squarely under the second
  (`.buried`, without a shadow of their own, so a long project's pile isn't darker). Opening the project carries every
  draft onto the Table's row, each to its own page, and going back gathers them all into the pile. The sheets stay
  blank; each crossfades into its page on the way.
- **Opening a project, the pages spread out one after another, quicker than the usual flight; closing it, they
  gather back the same way** (owner, same day). Each page flies on `--ease` in 350ms (the owner's number; no token sits
  there, `--t-flight` is 560ms) and starts 70ms after the one before, oldest first both ways, so the latest lands last,
  on top of the pile; each page's crossfade waits with it. The last waits at most 420ms, so a project of more than
  seven drafts staggers closer together rather than trailing on; seven take about 0.77s in all. zoom.ts marks the zoom
  `.ws-zoom-spread` (Shelf to Table or back) and sets each page's delay. Tried on the way, and dropped by the owner: a
  bouncy underdamped spring (damping 0.65, 7% overshoot), at 560ms and then 480ms, and a 100ms stagger.

## 2026-12-18 — Phone
Owner's ask: start fitting the app to a phone, on the way to an iPhone app; "breakpointing" it first. The phone's
layout is decided here, in the web app, and is the blueprint for the iPhone app: the CSS won't carry over to React
Native (see "Starting stack and scope"), but what goes where on a phone will.
- **Three widths** (`apps/web/src/breakpoints.ts`, repeated in the CSS): **phone** up to 599px, **tablet** 600–1000px
  (the panel above the page, as before), **desktop** over 1000px (the panel beside it, as before). Only the phone is
  new; tablet and desktop are unchanged. Every phone rule is in one file, `styles/phone.css`, loaded last, so the
  phone's layout reads in one place. The older in-between steps (520, 700, 760, 800, 900px) stay for the pieces that
  use them.
- **On a phone a draft isn't drawn as pages.** An A4 page shrunk to a phone's width left its text about a third of
  its size. Read, Compare and Write show the draft's paragraphs on one sheet the screen's width instead, in the
  draft's own font, at 16px at least, with room between lines (`Pages.tsx FlowDocument`; DraftEditor's sheet gets the
  same). No page breaks, no paragraph numbers in the margin (no room); the change bars stay. As Word's mobile view.
  Compare has no page beneath (the stack's turned corner) on a phone, and side by side isn't offered.
- **One scroll on the Desk.** The screen scrolls past the panel, and the page under it fills the screen below the bar
  and scrolls on its own from there. Opening a change or a clause from the panel (or Next and Previous) brings the
  page up to fill the screen first (`showPageOnPhone`). The list of changes runs its full length rather than
  scrolling inside the panel, and no longer scrolls itself to the current change on a phone (that pulled the screen
  back up, away from the page).
- **The panel's foot is a toolbar along the bottom** of the screen in Compare (where you are in the changes,
  Previous, Next change) and Read (Write the Next Draft), translucent over the page, its controls 44px for a thumb.
  Not in Write: its formatting dock is the bar along the bottom there, and Finish stays in the panel.
- **A back button in the bar.** The crumbs have no room on a phone, which left the brand (all the way to Projects)
  as the only way out of a draft. A "‹" one step up (a draft to its project, a project to Projects) takes the brand's
  place there, as an iPhone app's back button.
- **The chooser**: see the next bullet but one (it replaced slim arrows, the first try, the same day).
- **The Record**: Open Points put the tag above the clause, and Terms Over Time puts each figure's run of values
  under its name, wrapping, instead of running off the screen.
- **For the iPhone**: the viewport covers the notch and home bar (`viewport-fit=cover`) and the bar and toolbars keep
  clear of them (`env(safe-area-inset-*)`); text fields are 16px on a phone so iOS doesn't zoom in when one is tapped;
  no grey flash on a tap.
- **A page tapped on the Table doesn't stay lifted, decided by the input last used, not `(hover: none)`** (owner,
  same day: hover should grow a page as the arrow keys do). `(hover: none)` is also true on Windows laptops with a
  touch screen, and in the desktop app's browser pane, with a mouse in hand, so the rule meant for fingers had taken
  the hover lift away there, leaving it to the arrow keys. Table.tsx marks the row `data-touch` on a touch
  pointerdown or pointermove and clears it on a mouse or pen one; phone.css flattens a hovered page only while it's on.
- **The Table's row is a carousel** (owner, same day): one draft in the middle, about three quarters of the screen
  wide, and the drafts either side showing a tenth of the screen at its edges. A swipe moves one draft and snaps it to
  the middle (CSS scroll snap, `scroll-snap-stop: always`); the row opens on the latest draft, and coming back from a
  draft centres that one. The gaps are only space on a phone: the dotted line between drafts and its card would sit
  at the screen's edge. The legend goes too. Table.tsx sizes the page, the gap and the room either side (`--tb-side`).
- **Tapping a draft opens it bigger with the ways in under it** (owner, same day): the chooser on a phone shows the
  draft's page on top (about 20% bigger than on the row, and the row's page flies up into it), its name and what
  changed under that, then Triage, Read, Compare and Write as tiles, two by two, without their descriptions, so it
  all fits on one screen. **No arrows: a swipe** sideways carries the drafts with the finger and goes on to the draft
  before or after if carried a quarter of the screen or flung, else springs back; at the first and last it gives
  like elastic (Chooser.tsx, touch and pen only: a mouse still has the arrows). The dots stay, to say where you are.
- **Tapping a draft, the drafts either side part from it** (owner, same day): as its page grows into the chooser they
  slide away outwards, half a screen, fading, on the page's own flight; going back they slide in from the sides to
  meet it. Phone only: the rest of the Table still shrinks behind (the 2026-12-18 entry above), but the drafts beside
  the tapped one are taken out of it, since shrinking towards the middle drew them in towards the page (zoom.ts
  `part`, each its own `view-transition-name` and a `view-transition-class` for its side). Browsers without
  view-transition classes fade them instead.
- **A short swipe crosses the fold** (owner, same day): on the Table a finger now takes the page over to the Record
  (and back up from the Record's top) after a tenth of the screen's height, a flick; it was nearly the whole height
  (`useScrollGate` GATE.touchPass 0.9, then 0.5, now 0.1). Short of a tenth it still springs back. The wheel and
  trackpad keep half a screen. It is the Crown Fold's own setting, so the old Home page's fold (unused) changes with it.
- **Fixed on the way**: the chooser stepped between drafts by its own width, not its drafts' (narrower by the
  scroller's scroll bar where there is one), so each draft along sat further off centre (9px a draft at phone width).
- **Triage's Issues List, once every card is sorted, is one centred column** (owner, same day: it looked lopsided):
  the heading with its count under it (side by side they wrapped into a left word and a right-aligned line), the list
  with narrower margins, then "Write the response draft" as a full-width button above "Copy as text", its line centred
  under them. With nothing pushed back there is no list, so the count sits on a sage pill with a tick. Phone only
  (`phone.css`); wider screens keep the row.
- **The lens switch shows icons, and only the chosen lens its name** (owner, same day): the others are 40px icon
  buttons (their name stays on the button for screen readers and the tooltip), and switching, the two names cross at
  once: the old one fades and folds away over the same 380ms (`--t-move`, `--ease`) that the new one fades and opens
  (owner, same day: the old name had faded on the quicker `--t-fast`, so it was gone before the new one showed). It had dropped the icons under 760px and squeezed four names in. Phone only; wider screens keep
  icon and name on every lens.
- **Not done yet**: swiping between changes in Compare (Next and Previous do it for now); the list of changes as a sheet that slides up over the page rather than a panel above it; landscape
  phones (over 599px wide) get the tablet layout. Checked in a 390×844 window (iPhone 14/15 size), not on a phone.

## 2026-12-22 — Opening Triage, the draft's page shrinks to sit over the title
Owner's call: choosing Triage on the chooser, the draft's thumbnail should shrink, go above the title and tilt 2deg
anticlockwise. It used to fade out with the chooser, as Triage drew no page for it to land on.
- **The page flies and turns on the chooser's own quick zoom** (`TriageView .tri-page`, named as every other page is,
  zoom.ts), and flies back out of Triage the same way.
- **Triage to Read, the thumbnail grows into the page** just as it does from the chooser (owner, same day), and shrinks
  back from Read to Triage, in place of the lens's slide. Read still opens at the change on the top card, so the page in
  view there is the one that flies (zoom.ts `frontPage`). Compare keeps the slide.
- **Into Write the thumbnail grows into the page too** (owner, same day: it faded away and the page faded in), from the
  chooser and from Triage ("Write the response draft" included), and back. Write's page is one sheet as tall as the
  draft, so it flies at its own shape, cropped to a page that opens downwards, not squashed (workspace.css "Write's
  sheet"); the formatting dock stays over it.
- **Its curve is `cubic-bezier(0.55, 0, 0.17, 1)`** (owner, same day), which is the design
  system's `--ease` and what the quick zoom already uses, over `--t-page` (320ms).
- It stays over the title once every card is sorted, above the issues list. It is a picture only: not a button.
- **Made room for in three columns**: a clause's text on a card is capped by the height left in the window (it was 40vh
  whatever else was there, so a long clause could cover the progress), and scrolls past that. In a window 900px high or
  less the page is 72px high rather than up to 128px, the card is tighter, and "Accepting isn't reading" under the
  progress goes. Under 1000px wide the screen scrolls, so none of that applies.

## 2026-12-22 — Quicker spread, and no waiting for a page to shrink
Owner's calls.
- **Opening a project, the pages start 35ms apart** (was 70ms), the last waiting at most 210ms (was 420ms). Closing it
  is the same, as before. Each page's own flight is still 350ms, so seven drafts take about 0.56s in all (was 0.77s).
- **Going back out, the view can be hovered and clicked while the page is still shrinking.** A view transition sends
  every pointer event to `<html>` until it ends, and `pointer-events: none` on it doesn't change that (tried), so
  zoom.ts (`passPointer`) works out which control is under the mouse from where it is laid out. That one gets
  `data-hover`, styled as `:hover` on the Table's pages and the Shelf's piles; a click ends the flight at once and goes
  through to it. A click on nothing leaves the flight alone.
- **Only on the way out** (Desk to chooser or Table, chooser to Table, Table to Shelf). On the way in, the second click
  of a double-click on a draft would pick whichever way in came up under it.

## 2026-12-22 — The chooser's motion blur no longer switches itself off
Owner's report: the blur between drafts showed sometimes and not others. Its "can the machine keep up" check took the
shortest frame seen as the display's pace, so one short frame (they follow a late one) made every ordinary frame after
it look long, and the blur went until the page was reloaded.
- **Checked against the usual pace** (`workspace/frameCheck.ts`): of 24 blurred frames, 6 or more must run past both
  25ms and 1.7 times the middle frame without the blur. So 60 frames a second is never too slow, even on a 120Hz
  display, and a display slow anyway isn't blamed on the blur. This replaces the check in the prototype's entry above.
- **Dropped only until the chooser is next opened**, not for the rest of the visit.
- The Crown Fold's reveal (`useScrollGate.ts`) still has the old check, for its own blur.
- The web app has tests now (`apps/web/test`, run by `npm test`), starting with this check.

## 2026-12-22 — The Record as a dashboard, up to 1920px
Owner's ask: most people using Redline will be on ultrawide monitors, and the Record's reading column (1040px) left
most of the screen empty. Make it a dashboard up to 1920px wide, with a switch to go between the two.
- **Page · Dashboard**, a segmented control at the Record's top right, after the search box. Kept per viewer in
  localStorage (`redline.record-layout.v1`); **Dashboard is the default**, Page as it was.
- **The dashboard is up to 1920px wide** (the design system's pages stop at 1600: a knowing departure, for these
  screens). Across the top, a row of the design system's KPI cards: Open points, Not yet read, Clauses in play,
  Figures moved, Reopened points, each with one line under it. Then three columns, laid out to come out about even:
  Open Points and Terms Over Time; Clauses by Round and Reopened Points; Who Wrote What (the longest) alone. What
  Search Every Draft finds runs across all three, above them.
- **Its own width picks the columns** (container queries): three from 1440px of room, then two with Who Wrote What
  across the foot, then one under 960px. A column with nothing in it closes up.
- In a narrow card, Terms Over Time's figures run under the clause's name instead of beside it.
- At 3440×1440 the whole Record of a three-draft project fits on one screen.

## 2026-12-22 — Shift and the wheel step through the chooser's drafts
Owner's call: on the chooser, Shift-scrolling should go sideways as it does on the Table's row.
- **Each notch of a mouse wheel goes one draft along**, on the same spring as the arrows. The Table's row scrolls freely
  as the browser scrolls it; the chooser shows one draft at a time, so it steps rather than stopping between two.
- **A trackpad** (Shift, or swiped sideways without it, as on the row) draws the drafts along and goes on to the next
  after 60px, then one more for each 40% of the screen's width; stopped short, they spring back. At the first and last
  they only give a little. The wheel without Shift still scrolls the draft up and down (Chooser.tsx `wheel`).

## 2026-12-22 — The chooser leads with "Draft 2", which can be typed over
Owner's calls: stepping fast between drafts, the number is what tells them apart, so it is the biggest thing on the
draft, not the document's name. First tried as the number alone at up to 144px; then smaller, reading "Draft 2".
- **"Draft 2" is the heading**, in the serif, 44 to 60px (38px on a phone), with "2 of 12 · 15 Mar 2026" over it. The
  document's own name is under it in the text face (16px), then what changed since the last.
- **A click types over it**, as on the project's name (the same `EditableName`): Enter or clicking away saves in Title
  Case, Escape puts it back. Emptied, or typed back to its number, it goes by its number again.
- **It is kept apart from the document's name** (`ProjectDraft.label`, unset until typed), so an unnamed draft's number
  still moves when an earlier draft is added. A typed name also shows on the chooser's arrows and dots, in the
  breadcrumb, on the Table and in "Since …". Exports, the Record and the Desk's headings still use the document's name.
- A phone's page is a little smaller, so the ways in keep their room.

## 2026-12-22 — The Record rebuilt: one compact clause ledger, details in a card at the pointer
Owner's calls: not loving the dashboard above; show only relevant details; then more compact, the detail of each point in
a card that follows the cursor, color coded, and more on the page than the timeline. **Replaces "The Record as a
dashboard" above**: its KPI cards, its overlapping lists and the Page · Dashboard switch are gone (the saved
`redline.record-layout.v1` is no longer read). It is still up to 1920px wide.
- **The heading says where things stand** ("The next move is ours.", "Waiting on them.", "N changes to read.",
  "Signed."), with a line of the facts under it, the search and a button to review the latest round with unread changes.
- **Clause by Clause**: a row per clause that changed, a point per draft that changed it: amber edited, green put in, red
  taken out, purple moved; solid until read. Clauses nobody touched are only counted. A click on a point opens that
  change in Compare; a click on the clause's name unfolds its wording in every draft, where "Put back this wording" now
  lives. The rows are worked out in packages/diff-core (`clauseLedger`, with tests).
- **Beside it**: Open Points (one line each, colored by what became of it; resolved ones behind a link) and Figures
  (first to now, with the change in percent); Round by Round (changes by kind, words in and out) and Whose Wording.
- **One dark card for everything pointed at** (`RecordTip.tsx`), trailing the pointer; reached with the keyboard, it
  stands over the thing itself. Not on touch.
- Three columns, two from 1320px of room down, one from 820px down (container queries).

## 2026-12-22 — Compare lists changed sections, with bars for how much changed
Owner's ask, after Claude Code's list of changed files: the document's title on top with the total, then each section
with its change drawn as lines; hovering shows the numbers, clicking goes there.
- **The total is under the title**: "+40 −14 words", then the draft compared with.
- **A line per section** (`SectionList.tsx`), replacing the row per change with its words under it: the name, a flag if pushed back in Triage, and at the right a green and a red bar for words put in
  and taken out. All bars share one scale, the section that changed most being 56px; the smallest show as a dot.
- **On its own ground** (owner, same day): the list is a tan rounded group like the other side lists, the open section a
  parchment card on it, and a row pointed at is lightly tinted. Having no background, padding or corners on the list or
  its rows was tried first and dropped. There is still no "Changed Sections" label.
- **No ticks** (owner, same day): a section read through is dimmer instead, so unread ones still stand out.
- **The open section's changes hang from its name by a branch line**, in place of the accent bar (owner, same day): the
  sidebar's from the design system, as Easement Map has it, drawn down from the name as the section opens and taken
  back as it closes. With several changes, each has its branch and the one on the page is the brighter.
- **Pointed at or focused, the bars fade out and the numbers fade in in their place**, the open section included; the
  two are never on screen together (owner, same day). The same everywhere, by `:hover` alone: asking the browser whether
  anything can hover (`hover`, `any-hover`) got it wrong on the owner's touchscreen PC, first hiding the bars, then
  showing both. On a phone, a tap on the row shows its numbers.
- **No Added or Removed tags** (owner, same day): the bar's color and the number's sign already say it. A section that
  only moved keeps its Moved tag, having no words for the bars to show.
- **The side panel is 350px wide**, from 300 (owner, same day, for Compare). Read and Write share it, so they widen too
  and the page stays put when the lens changes.
- **No Show filters in Compare** (owner, same day): the chips for kinds of change, and for edits that change no words, are
  gone; every change is listed. Write keeps its own.
- **Pointed at, a row brings up Triage's card for the change** (owner, same day), replacing the Record's dark card that
  followed the pointer: the paragraph marked up in the draft's font, what it touches, and the position if it was pushed
  back. It stands beside the list, level with the row, and glides from row to row (`ChangePeek.tsx`; the card itself is
  shared with Triage in `ChangeCard.tsx`). A section with several changes shows a paragraph for each, up to four, and
  each unfolded change shows its own. The card goes when a row is clicked, so the page behind it is clear to read, and
  doesn't come back for that row until the pointer leaves it.
- **The open section unfolds its changes**, each a click away; clicking its name again goes to its next change. Next
  change, J and K still go one change at a time, and the count at the foot is still of changes.
- **What a section is** (`changesBySection` in packages/diff-core, with tests): a clause and the paragraphs under it.
  Paragraphs before the first clause, and plain ones after the last (a signature block), stand alone as "Paragraph N".
- **The open section stays in line with the others** (owner, same day). Standing it 24px further in, and 16px of room
  above and below it, were both tried and dropped.
- Write keeps the row per change (so did Triage, until 2026-12-23).
- Fixed on the way: a long line in these lists widened its row past the panel, so it was cut off without an ellipsis.

## 2026-12-22 — The Record as a dashboard again: figures as tiles, the clauses in words, charts
Owner's ask: not loving Clause by Clause drawn as a timeline; make it look more like a dashboard. **Replaces the layout
and the lines and points of "The Record rebuilt" above**; its headline, the card at the pointer and what each click
opens stand. Still up to 1920px wide.
- **Every part is a card**: the figures across the top, then Clause by Clause with Open Points, Round by Round and Whose
  Wording in a column beside it; one column from 1080px of room down, Open Points then before the clauses.
- **Figures are tiles**: what each is now, large, over what it was ("Was 36 → 48 months"), money with its change in
  percent. Six, then "Show all". They are the deal's own numbers, not counts of open points and changes, which the
  headline already says (the KPI cards turned down before were those).
- **Clause by Clause says what changed, without pointing at it**: a line a clause with its latest change in words, a bar
  for words in and one for words out (all on one scale), and the number of each draft that changed it, in the colour of
  what it did, with a dot until read. The words are counted in packages/diff-core (`LedgerCell.words`, with tests).
- **Round by Round is a column chart**, a column a draft. Amber (edited) and green (put in) are close to one colour in
  dark mode, so taken out goes between them, and put in and taken out carry a + and a −.
- **Whose Wording is a map of the latest draft**, a square a clause; one changed since the first draft opens the change
  its wording dates from. Over 80 clauses the squares are small and unnumbered.

## 2026-12-22 — The page stays put between Read, Compare and Write
Owner's ask: switching between them should be the same document with the tools around it changing; no sliding. Where
the lens-slide entry of 2026-12-18 differs, this one stands.
- **Everything that differs plays, out and then in; the page never moves** (owner, same day; at first nothing played at
  all, which was too bare). As it was before the slide: the panel's sections sink out and rise in, the name and the line
  under it blur across, the change bars, page numbers, current band and the page beneath fade, and Write's dock drops
  away and comes up (app.css `.review.leaving`, `.review.quiet`; App.tsx `swapTools`).
- **New with it**, as the slide used to carry them: Compare's "vs" picker sinks and rises, its struck-out words fade, and
  its insertions gain or lose their highlight.
- **What two lenses share doesn't blink**: between Read and Compare the paragraph numbers and the draft's name stay.
- **The page is in the same place in all three**: 60px of clear room above it (it was 40 in Read, 60 in Compare, 84 in
  Write), the height Compare's "vs" picker needs.
- **At the top it stays at the top; scrolled, the paragraph being read stays where it is.** Not scrolled since the last
  switch, the next lens gets the same place again, so going back and forth doesn't drift across a page break.
- What still differs is what each lens is: Compare's struck-out words take up room, and Write is one long sheet without
  page breaks.
- **Triage keeps its motion**: its page flies to and from Read and Write, and it slides to and from Compare.
- On a phone or tablet the tools are above the page and differ in height, so the page does move there.
- Fixed on the way: a pair compared for the first time forgot where the reader was; and a page opened partway down could
  be drawn at its top for one frame first.

## 2026-12-22 — The Record: Reading and What Stuck, for Round by Round and Whose Wording
Owner's call on the dashboard above: something different for those two. They counted changes and named who made them;
what replaces them says what is left to do and how the deal is going.
- **Reading**: the drafts with changes left to read, latest first, a bar each for how far it has got; those read are
  behind "Show all". How many of each kind a draft changed, and its words in and out, are in its hover card.
- **What Stuck**: for each draft between the first and the latest, how many of the clauses it changed still read as it
  left them ("5 of 8 stand"), and the names of those changed since; in its head the same for our drafts and theirs. A
  clause is judged by what its line shows: its figure, or the draft's longest edit to it (`whatStuck` in
  packages/diff-core, with tests). The latest draft has none after it to say, so it takes three drafts to show.
- **Open Points is always there**, saying what collects in it until something is flagged.

## 2026-12-22 — No fades over Write's page
Owner's call: the gradients at the top and bottom of the page in Write are gone, so the page looks as it does in Read and
Compare. This replaces "The page fades out under it" and "And in from the top" in the entry on the editing pill. The
pill still floats over the foot of the page, on its own solid ground.

## 2026-12-22 — The Record from scratch: one table, at first and now
Owner's call on the dashboard: still not it; start again, restrained and reserved but functional. This replaces the
Record entries of today above (the dashboard, and Reading and What Stuck).
- **One question, one table**: what did each clause say in the first draft, and what does it say now? A line a clause,
  the two wordings side by side with what differs in ink and the rest grey, then the numbers of the drafts that changed
  it; a number opens that change in Compare, and a line unfolds into the clause's wording in every draft.
- **The rest are views of it, not more boxes**: All changes, To read, Our points, Figures. A point of ours stands under
  the wording it is about, with what the next draft did about it. Search results take the table's place.
- **No cards, tiles, bars, charts or hover cards.** Type, space and hairlines; the document's words in the serif, the
  app's in the sans. Unread is a dot in the margin. Colour (and a side's tag) appears only in an unfolded clause and in search results.
- **How each side's changes have held is a sentence** under the headline, no longer a panel (`whatStuck` stays).
- The comparison is packages/diff-core `net.ts` (`sinceFirst`, with tests): first draft against latest, straight across,
  so a change made and undone reads "Back as in Draft 1".
- Gone with it: `Ledger.tsx`, `RecordParts.tsx`, `RecordTip.tsx`, `figures.ts` and `LedgerCell.words`.
- **No drawing of the draft over it** (owner, same day, after seeing one): the latest draft in miniature, its changed words
  in ink, was tried above the table and taken out again.

## 2026-12-22 — The drafts gather into a pile beside the Record
Owner's call: the project's name stands beside the Record as it does above the timeline, and the drafts stack under it
the way they do when a project is left.
- **Name and pile at the left, the table at the right**; they stay put while the table scrolls. On a narrow window the
  name is above the table with the pile at its right.
- **They set off as the fold goes over** (owner, same day, after trying them tied to the push, then only once the page had
  landed), **a quarter of a second after** (owner, same day): once a scroll has gone far enough the page glides on, taking
  the timeline and its pages with it, and 250ms in they come down from the top into the pile on their own clock, oldest
  first, 35ms apart. Going up it is the same the other way, from the foot of the screen. A push let go of moves none of them, and
  turned back mid-air they go back from where they are (`usePileFlight` in `Pile.tsx`, `onTurn` in `useScrollGate`).
- **The pile is the Shelf's, at the Shelf's size** (owner, same day): 176px wide on every screen (`--pile-w`). On a phone it
  stands under the name.
- **Going up, the pile blurs, shrinks and fades with the rest of the Record** (owner, same day: it was the one thing that
  didn't), and each page comes clear and back to size as it flies to its place on the timeline, in the same movement. Going
  down the pages come from the timeline, which has no blur, and fly clear.
- Leaving a project from the Record zooms out from the pile, since that is where its pages are.
- With reduced motion nothing flies: the page just changes.
- A clause's wording in a draft, pointed at, brings that draft's page out of the pile: the entry "The pile answers what is pointed at" below.

## 2026-12-22 — The pile answers what is pointed at
Owner's ask: point at something about a draft on the Record and that draft's page comes out of the stack and over to it;
click to go into the draft and the page grows into Read.
- **Only in an unfolded clause: its wording in each draft** (owner, same day). Tried first on every name of a draft, then on
  every line, heading and sentence about one: too much came out. The whole entry brings the page, and so does the
  keyboard's focus on its name.
- **It stands right beside the entry, at its left and level with it** (owner, same day; first it stood over the words, then
  out at the table's left edge, too far from what it is about). It covers none of the entry's words, though it can lie over
  a clause's name in the column it stands in. On a narrower window it
  comes nearer the entry (from 28px down to 12px); with no room even then, it stands just under the entry or over it.
- **320ms on `--ease`** (`--t-page`; owner, same day: faster than the 560ms first tried), setting off after 40ms so that
  crossing the entries doesn't empty the pile. **The pile itself grows 5% and settles back** over the same
  time, whenever a page leaves it or comes home (owner, same day); the page keeps its size. Scrolling sends it home; it comes again for what is under the pointer once the table is still.
- **The draft's number and name stand under the page, as on the timeline** (owner, same day). Half-way there they
  scale up from 0.75 in place, fading in and clearing from a blur (owner; first they slid down from under the page); they
  go the same way, quicker, as it sets off home.
- **The timeline's labels go and come the same way** (owner, same day; tried first only while a page was pointed at). They
  stand under their pages all the time. As the fold goes over to the Record they shrink into a blur, all at once, in 320ms;
  coming back up, each grows in as its page comes down on the row. Like the pages, a push let go of moves none of them.
- **Clicking anywhere on the entry opens that draft in Read**, at that clause: the page on its way from the pile is the one
  that grows into it, with the Record shrinking away behind as the Table does behind the chooser. "Open in Review" is gone
  from the entries (owner, same day). A draft's number at the end of a clause's line still opens the change in Compare.
- Reading a draft this way does not mark its changes as read; opening them in Compare does. (Later the same day entries open
  in Compare, so they do: "A clause's wording on the Record opens in Compare".)
- It is the pile's own sheet that moves (`reach.ts`, `Pile.tsx`), so there is no copy to swap.

## 2026-12-22 — The chosen lens's rounded rectangle slides, design system v3.8.0
Owner's call: in the lens menu and every other control like it, the rectangle behind the chosen item moves to the next one
chosen instead of jumping. Made a rule of the design system (**must**), so it holds in every app.
- **`styles/segmented.js`** (a copy, like `scrollbars.js`), loaded once in `main.tsx`, gives it to every `.segmented`: the
  lens menu, Sent By, the theme, the drafts' settings. Nothing is added to the components.
- 380ms (`--t-move`), from wherever it is, also when the choice changes mid-way. On a phone it follows the names as they
  open and close. With reduced motion it does not slide.
- **It sets off at the press**: the lens on screen still leaves first, but the menu moves at once (`headed` in `App.tsx`).
  Between Triage and Read or Write it moves with the page's flight.
- While the menu unfolds or folds away, the chosen lens draws its own rectangle, as before.
- **Same day, v3.8.1**: the system's dark mode became neutral charcoal (owner: "Charcoal everywhere", about easement-map and
  the billing report). Redline keeps its own brown dark mode; only its gray tags lose their blue tint.

## 2026-12-22 — Compare's list shows changes as the Record does
Owner's call: under an open section in Compare's sidebar, its changes look just like a clause's history on the Record.
- **The same thread**: a straight line down the left, a coloured circle for each change (ochre edited, olive put in, red
  taken out, purple moved), what it did, and the paragraph's whole wording in the serif, olive and brick red marks in it.
  It replaces the curved branch lines and the one-line excerpts. It is the Record's own classes (`.clause-history`), so
  the two stay alike.
- **A size smaller than the Record's** (owner, same day: 14px was too big in the panel): wording and heading 12.5px.
- Beside "Edited" is its paragraph number, or what an edit that changed no words did ("Number only"). Moved text has no
  marks. Of several changes in a section, the one open on the page has its circle filled.
- The page and the list's hover card keep the sage insertions of 2026-12-17.

## 2026-12-22 — Page thumbnails smear as they move, whatever moves them
Owner's ask: motion blur on every transform of a page thumbnail. The prototype of 2026-12-18 blurred only the chooser's slide.
- **Everywhere a page moves**: flying between views, spreading from a pile and gathering back, going to and from the
  Record's pile and out of it, sliding in the chooser, lifting under the pointer, rising in, turning, growing. The reader's
  own scrolling and swiping stays sharp.
- **Each page is looked at every frame and smeared by how far it went** (`thumbBlur.ts`, sums in `smear.ts`, with tests), so
  nothing has to say how fast it goes. CSS transitions and animations are followed by themselves; what moves pages by script
  calls `followThumbs`.
- **A streak along its way, in any direction** (the page laid over itself 16 times along it), and a soft spread for growing
  and turning. A page over 450,000 px of its own (Read's, Write's) gets a plain blur across and down instead: the streak was
  too slow at that size.
- **How much**: 0.075 × speed^0.6 px of streak, at most 16, and at most 2.5px of spread. First 0.25, 56 and 8 (owner, same day: a
  bit aggressive), then 0.15, 32 and 5 (owner, same day: half that). Not in proportion to the speed as a camera's is: a page lifting under the pointer would show nothing. The
  chooser's text beside the pages is halved and capped to match (4.5px, was 16).
- **In a view transition the smear is on the page itself**, under the flight: Chromium draws no SVG filter on a transition's
  pictures, but the new one is live and shows it. The old picture, which can only take a plain `blur()`, hands over to it in the
  first 30% of the flight, except on the way to the Shelf's bare sheets. The 35ms between pages is now given in CSS, as a
  delay given by script was lost when the live page was drawn again.
- **Dropped when frames run long**, only until that movement is over (for how long after that, see "Smooth on any machine").
  Off with reduced motion.
- Still the app's own, not in the design system.

## 2026-12-22 — Each page from the pile comes and goes by itself
Owner's report: moving quickly between a clause's entries on the Record, a page sometimes glitched or never came. This replaces the
40ms wait and the swap in "The pile answers what is pointed at".
- **Pointing at an entry sends its page at once**, whatever the others are doing; several can be out together, the last over
  the rest. Leaving it sends it home 90ms later.
- **A page always gets where it is going before it turns round** (`reach.ts`), its name included: however brief the pointing, it
  comes all the way out, then goes all the way home. Pointed at again on its way home, it gets there and comes back out.
- The pile's 5% swell is likewise played through: pages setting off during one don't start it over.
- What passes under the pointer as the table scrolls doesn't count; once it is still, what is there does.

## 2026-12-22 — A hover card's title is the size of its text
Owner's call: in Compare's hover card and Triage's, the title looks the size of the paragraph, not 22px, which was too
large. It is set at 0.88 of the paragraph's size, as Libre Baskerville looks larger than a draft's font at the same size. The cards on Triage's deck keep the large title.

## 2026-12-22 — Compare's list without its ground, its thread drawn in
Owner's call, **kept** after seeing it. It replaces "On its own ground" above: having no ground was tried and dropped
earlier the same day, before the list took the Record's thread.
- **No background, padding, corners or shadow** on the list, the open section or a row pointed at. Names and bars are in
  line with the panel's edges; the thread alone marks the open section.
- **As a section opens, the line draws from top to bottom and each circle scales up from nothing as the line reaches it**
  (560ms, the circles 360ms, both on `--ease`), the words fading in as the room opens. Closing, it goes back, quicker. It
  also plays when Compare opens. With reduced motion it is simply there. The Record's own thread is not animated this way.

## 2026-12-22 — Smooth on any machine
Owner's report: the app suddenly got slow; it should run well on any hardware. Measured in Chrome with an invented project (8 drafts of
90 paragraphs), old build against new, on the owner's PC and on a stand-in for a slow one (4 times slower, no graphics card).
- **What made it slow** was mostly the day's page smear: 16 filtered copies of a page, and the browser asked every frame where each
  page in flight was, which lays the page out again each time. Its check for slow machines wanted 24 frames and ignored any over
  250ms, so the slower the machine, the less likely it was to switch off.
- **Lighter for everyone.** The smear draws 8 copies, not 16. A flight is read once, as it sets off, and worked out from then on. One
  approximation comes with it: when the Table's row scrolls to meet a page, its streak points where the flight first aimed.
  Pages, paragraphs and thumbnails are redrawn only when they change, and a thumbnail draws only the paragraphs that can
  fit its first page. Compare's inserted words still to come are plain styles, not one paused animation each. The Record's
  look-ups are made once for each comparison (`history.ts`), about twice as fast on a long draft.
- **Lite, for a machine that can't keep up** (`effects.ts`, `.lite` on `<html>`): no motion blur, no blur as views come and go or behind
  overlays, and Compare's inserted words appear without theirs. Everything still moves, fades and scales. On from the start
  without a graphics card, with 2 cores, or with 4 cores and 4GB. Otherwise after three struggling movements with none keeping
  up in between, for 5 minutes. Not two: on the owner's PC the first two after opening ran long while the graphics card got ready.
- **The check decides sooner** (`frameCheck.ts`): at the sixth long frame, or the third if they are very late. One effect struggling
  sits out that movement only, the Record's reveal included, which used to lose its blur for the rest of the visit.
- **Saving waits for a quiet moment** (300ms, then idle, 1s at most), and is done at once when the tab is hidden. What was only
  loaded is not written back, so a second tab opened or closed can't undo the first one's work by itself.

## 2026-12-22 — Everyday use runs the built app
Owner's call, after "Smooth on any machine": the development server took about twice the script time or more for the same steps.
- **`npm start` builds the app and serves it at http://localhost:5174**, the development server's own address, as the browser
  keeps saved projects by address. So only one of the two can run at a time; the second to start is refused.
- Code changes show once it is started again and the page refreshed. `npm run dev` stays for working on the code. `npm start` doesn't
  check types, so a half-finished change elsewhere doesn't keep the app from opening; `npm run build` still does.

## 2026-12-22 — A clause opened from the Record is lit gold in Read
Owner's ask: click a draft's wording in a clause on the Record (To read, or any of its views), and as the page grows into
Read the passage lights up in gold, then fades away over 3 seconds.
- **The whole paragraph is lit, on every page it spans, and the gold hugs its words** (owner, same day; first it filled the
  paragraph's box): each line only as wide as its words, joined in one outline (`foundShape.ts`). Lines that end within 12px
  of each other share an edge, so it has no run of tiny steps.
- **Its corners are rounded** (owner, same day; 6px), also at the top or foot of a page, and on each part of a passage split
  over two pages.
- **It starts at 25%** (owner, same day; first 50%, then 30%) and holds while the page grows (560ms); the 3s (`--t-found`)
  count from when it lands, so none of the fade is lost to the flight.
- **The fade is even, not on `--ease`**: on the system's curve the gold was all but gone half-way through the 3s.
- **The passage opens in the middle of the screen, top to bottom** (owner, same day; it was a third of the way down), or as
  near as the draft's first and last pages let it scroll. One too tall to fit opens from its first line.
- Only when a clause is opened this way (`found` on the `Anchor`): not on changing lens or draft. Read's own list of clauses
  lights them too since later the same day ("A clause picked in Read's list is lit gold").
- With reduced motion it is not shown, as the design system turns every duration off.
- On a phone Read opens on the draft's details, with the page further down, so the gold is not seen there.

## 2026-12-22 — The page lands softly in Read, and its neighbours slide in
Owner's ask: the shadow under the page growing into Read stayed until the end, then vanished at once; it should ease away. The
pages above and below should slide in from the top and the bottom of the screen.
- **The shadow fades and draws in over the flight** (560ms, `ws-shadow-out`), reaching nothing as the page lands.
- **The page's hairline edge is left off on the way** and fades in after landing (220ms): in a moving picture it is drawn
  heavier than on the desk, so it also changed at the last moment.
- **The pages in view above and below start just off the screen** and arrive with the chosen page, passing under it and
  under the bar (`besideFront` in `zoom.ts`). Only pages that will be on screen move.
- With reduced motion none of it plays: the draft simply opens.

## 2026-12-22 — Esc out of a draft opened from the Record goes back to the Record
Owner's ask: a draft entered from the section under the timeline ("N changes to read") is left, with Esc, back to that
section. It used to come out on the timeline above it.
- **As it was left**: the same scroll position, view, search and unfolded clause (Table.tsx `recordAt`). The page flies home
  to the pile, not to the row, and nothing plays an entrance. It holds however the draft was opened there (a clause's wording,
  a draft's number, a search result, "Review Draft N") and after changing lens, and for Esc out of Settings.
- **Only Esc does this.** The project's name in the bar still opens it on the timeline, and a draft opened from the timeline
  still goes back there. Kept until the page is reloaded.

## 2026-12-22 — A clause's wording on the Record opens in Compare
Owner's question, then call: what an unfolded clause shows is already a comparison, so clicking a draft's wording opens the
draft in Compare, not Read. This changes where the entries "The pile answers what is pointed at", "A clause opened from the
Record is lit gold in Read" and "The page lands softly in Read" lead; their motion, gold and centring are the same there.
- **Against the draft before**, as the entry shows it, with that change as the one open. **It counts as read**, as any change
  opened in Compare does. **The first draft still opens in Read**: there is nothing to compare it with.
- **Always stacked**, even on a wide window, where Compare otherwise opens side by side: one page grows into one page, with the
  marks the entry had, and one Esc goes back to the Record. The page beneath spreads the two as ever.
- **The gold turns into Compare's band.** The tinted band on the change being reviewed is wider than its words, so it comes in
  only as the gold goes (`found-band`). The gold isn't shown again when the drafts are stacked again.
- **The turned page beneath slides in with the first page**, and the "vs" picker stays over the pages as they come in.
- **Back in To read, the clause just read stays**, unfolded, until another view is chosen, though it is no longer counted.
  Otherwise the place Esc goes back to would be gone.
- Leaving Compare part-way down, the page in view flies home, as it did from Read, not the first page from off the screen.

## 2026-12-22 — "Saved" means saved, and a clean Word copy
Owner's call, after a check of the word-processor features.
- **Write says "Saved" only once the browser has written it** (`store.ts save` now answers whether it was kept; before, a failed
  write was dropped in silence and the panel still said "Saved"). Until then it says "Saving…".
- **When a write fails** (storage full or blocked): "Not saved, trying again" in red in Write's panel, and a notice over any screen,
  which a click puts away until the next failure. It is tried again every 5 seconds and with each change, and the browser asks before
  the tab is closed while anything is unsaved this way.
- **A clean Word copy** (`writeDocx` in packages/docx): the draft on its own, nothing tracked. In Compare's Export menu ("Download
  clean Word document", the later of the two drafts), and as a button beside the name in Read, which a first draft has too.
- **Its file name ends in "(clean)"**, so it is told from the redline and from the Word file a draft was read from. It holds what
  Redline keeps of a draft: text, character formatting, alignment, page, font and spacing. Clause numbers made by Word, headings'
  styles, tables, headers and footers are not in it, as in the redline.

## 2026-12-22 — A clause picked in Read's list is lit gold
Owner's ask: clicking a clause in Read's list scrolls to it; light it up as well. The same gold as a clause opened from the
Record: 25%, hugging its words, held for 560ms and then gone over 3s.
- **It fades in** (220ms) rather than being there at once, as the clause may be in view already. The scroll is over before
  the gold starts to go.
- **One clause is lit at a time**: picking another puts the last one out, and picking the same one again starts it over.
- Where the clause comes to rest is unchanged: about a third of the way down the page.

## 2026-12-22 — On a phone, Read's clauses are a menu in the bottom bar
Owner's ask: in Read on a phone, put Clauses at the bottom, across from Write the Next Draft, and take away the background
of the bar that holds them both.
- **Clauses is a button at the bottom left** (its icon, the word and the count), Write the Next Draft at the bottom right.
  It opens the outline as a menu rising from the button (`ReadView.tsx` ClauseMenu, the design system's menu). Picking a
  clause goes there and lights it as the list did, and closes the menu; a press outside it or Escape closes it too. The
  clause last gone to is marked with a tick when it opens again.
- **The panel no longer lists the clauses on a phone**: the screen scrolls from the draft's facts straight to the page.
- **The bar has no strip in Read**: no ground, no blur, no rule along its top. The two buttons float over the page on
  their own shadows, and the page shows between them and takes taps there. Compare's bar keeps its strip.
- Phone only; wider screens keep the list in the panel. Checked in a 390×844 window, not on a phone.

## 2026-12-22 — On a phone, the controls around the page are all 10px
Owner's ask: a flat 10px font on all the UI and navigation buttons, the ones not on the document. They had been 12.5–14px.
- **What it covers** (`phone.css`): every button in the bar (back, the lens switch, settings), the panel's buttons
  (Download, the date, Sent by, the Since row) and the bottom bar's (Clauses, Write the Next Draft; Compare's Previous
  and Next). Their icons keep their size, and so does each button's tap area.
- **Not the text fields**: Milestone stays at 16px, as an iPhone zooms the page in to type in a field under 16px and
  leaves it zoomed. Nor the lists of changes and clauses, which quote the draft.
- 10px is under Apple's smallest text style (11pt, Caption 2). Phone only; wider screens unchanged.
- **Made 12px the next day** (owner, 2026-12-23): 10px was too small once seen. Still one size for all of them.

## 2026-12-22 — On a phone, the ways in are four outlined tiles
Owner's ask: under Open With on a phone, take away the panel behind the four ways in and give each one a border in the
colour the panel had (`--surface`, 1px).
- **The border is a shade darker than the panel was** (`--surface-2`; owner, same day): as a thin line the panel's own colour
  was too faint on the parchment.
- The panel's padding went with it, so the tiles line up with the heading above; the gap between them is 8px (was 4px).
- Phone only (`phone.css`); wider screens keep the panel. Checked in a 390×844 window, not on a phone.

## 2026-12-22 — What is said of a draft comes up as one, the ways in just behind
Owner's ask: at every screen size, the whole block beside a draft's page (its name, Open With and the keys at the foot) fades
in, blurs in and scales in; the items under Open With fade and scale in inside it, a hair apart.
- The block grows in place from 95% (90%, 85% and 80% were tried; owner, same day) and an 8px blur, each item from 98% with no blur of its own (owner, same day: taken off),
  over 380ms (`--t-move`). The block starts at 120ms, so it isn't lost under the crossfade as the page flies in; the items
  from 200ms, 40ms apart (15, 30 and 150ms were tried). All in by about 0.7s.
- **The fade is quicker than the growing** (200ms, `--t-popup`): at the same pace things are nearly full size before they
  can be seen, and only seem to light up in turn.
- Tried first, the same day: only the items, 90ms apart, from 90% and then from 75%; then the items from 95%,
  40ms apart, and from 98%, 150ms apart. Before that they slid in from the left.
- It plays on arriving at a draft from the Table or the Desk, not on sliding from one draft to the next.
- With reduced motion on it is simply there.

## 2026-12-22 — On a phone, Compare's changes are a menu in the bottom bar too
Owner's ask: put Compare's changes in a button at the bottom, as Read's Clauses is, with the progress ring inside its menu.
- **Changes is a button at the bottom left** (its icon, the word and the count), across from Previous and Next change.
  Its menu rises from it: at its top the ring and the place ("3 of 5"), under that the sections as the panel lists
  them, the one on the page opened to its changes. Picking a section or a change opens it on the page and closes the
  menu; a press outside or Escape closes it too.
- **One menu for both lenses** (`components/BarMenu.tsx`): Read's Clauses now uses it as well.
- **The panel no longer lists the changes on a phone**, and the ring and place left the bar for the menu.
- **Compare's bar is no strip either**, as Read's: its buttons float over the page on their own shadows; Previous
  change, an icon, has a card behind it so it reads over the text (faint, not see-through, when there's none before).
- Phone only; wider screens keep the list and the ring in the panel. Checked in a 390×844 window, not on a phone.

## 2026-12-22 — Word files are read as Word shows them: numbers, styles, strikethrough
Found in the check of what the word processor side still lacked: clause numbers made by Word, headings' styles and
strikethrough were dropped on the way in.
- **Automatic numbers become part of the paragraph's text** ("3.1", a tab, the clause), so the clause list, the redline and
  the exports all have them. They go out as typed numbers, not Word's live numbering, and the editor doesn't renumber.
- **Styles are worked out as Word does** (the document's defaults, a style and those it is based on, then the run's own):
  bold headings, sizes, colours, alignment. Text boxes are read once.
- **A number changed on its own is "numbering"**, for letters, romans and articles too, and a number put in or taken out. The
  comparison pairs clauses that differ only in their number first: with every clause renumbered, 600 paragraphs take about
  60ms (they took 260) and 1,500 about 270ms (1.6s).
- **Strikethrough** is kept through reading, editing and every export. The editor has no button for it.
- Drafts already in a project were read before this: they need adding again from the Word file.
- Tested with Word's file format written by hand and invented text, not against Word itself.

## 2026-12-22 — Comments, as in Word's margin
Owner's ask: the two sides' lawyers send comments to each other, so opening a Word file should show its comments as Word does, and
comments left here should be in the Word files that go out.
- **Beside the page in Read, Compare and Write** (`Comments.tsx`): a card level with the words it is about, which are tinted
  periwinkle (no kind of change has it), with the writer, the date and the replies. The open card is level with its words and
  the others make way. A resolved one is a single line. In Compare they are the later draft's.
- **To add one**: select words and press the button at the page's edge, or Ctrl+Alt+M as in Word. Any comment can be answered,
  resolved, reopened or deleted (it asks first); only your own can be edited.
- **They carry a name**, asked for with the first comment and kept in Settings. It is not "You": the other side reads it.
- **The page moves over only as far as the cards need**, and shrinks only when it must; with no comments nothing changes. At
  1000px and under they are a list below the page, each with the words it is about.
- **A comment is kept on its paragraph** (characters from and to), and is no part of the wording: comparing two drafts takes no
  notice of it. While the text is edited its place is worked out from the text before and after; one whose paragraph is
  deleted goes with it, and comes back with an undo.
- **Carried on** into the next draft, Triage's response draft and Combine Markups. A next draft with only comments of its own can
  be saved and finished.
- **In both Word exports** (tracked and clean), with replies and what is resolved. Not in the PDF.
- Adding a comment isn't undone with Ctrl+Z; delete it instead.

## 2026-12-23 — A draft can be renamed, moved or deleted
Owner's ask: a wrong document uploaded to a project couldn't be got rid of.
- **A "…" at the top right of the draft's page** (`DraftActions.tsx`), a dark brown circle in both modes (owner; it was first
  a rounded square in the card's color, at the top left). On the Table it comes up with the pointer on the page,
  which stays lifted while the menu is open; Tab from the page reaches it. On the chooser (Open With) it is always there. By
  touch it is only on the chooser. (From 640 to 900px wide the chooser has no page, so it is only on the Table there.)
- **Rename** types over the name where it is: under the page, or the chooser's title. The name given now shows everywhere the
  draft is named (the Record, the Compared-against menu, Write and Combine Markups went by the file's name).
- **Move to Project** opens a second menu beside the first, of the other projects, each with how many drafts it has (two can
  share a name). The draft takes its place there by date, with the draft being written from it. Its comparisons are kept,
  so moving it back finds how far they were read. From the chooser you go with it; from the Table you stay.
- **Delete asks first**, with the focus on Keep (in the menu's place at first; now a full-screen dialog, below). The draft being written from it and its comparisons go
  too. There is no undo.
- **A project left with no drafts is gone**: the menu says so before the only one is deleted or moved.
- The rules are in `drafts.ts`, tested in `drafts.test.ts`.

## 2026-12-23 — The Record's lines are color coded
Owner's ask: see what changed in each clause from its line, without opening it. This replaces "what differs in ink and
the rest grey" and the colour rule in "The Record from scratch" (2026-12-22); the rest of that entry stands.
- **Marked as in Compare**: under the first draft, the words since taken out are red and struck; under the latest, the
  words put in are green. The words around them stay grey. A clause taken out or put in whole is marked whole.
- **"Moved, its words the same" is purple**, as a move is everywhere else. The other notes ("Taken out", "Not in Draft 1",
  "Back as in Draft 1") stay grey: the words beside them carry the color, or nothing differs.
- The same in every view (All changes, To read, Our points, Figures).

## 2026-12-23 — In Compare, the draft compared with is a thumbnail beside the page
Owner's ask: instead of the "vs" pill over the page, a small thumbnail of the draft compared with, to the left of the
document; and no page behind page one. Replaces the pill's place in "The draft compared against is on the page, not the
bar" (2026-12-18) and the stack's turned page beneath (2026-12-12).
- **The thumbnail stands level with the top of the page and stays as it scrolls.** 136px wide, down to 84px where there is
  less room beside the page.
- **A click on it opens that draft side by side**; a click on the name under it opens the list of earlier drafts.
- **Under it are the draft's number and name**, as under a page on the Table, without the date (owner, same day). The
  chevron comes up with the pointer.
- **The list scales in and out where it can be seen to** (owner, same day, twice). At the other menus' 4%, from its middle,
  its edges moved about 2px. It now grows from the corner by the name, by 12%, and is solid by halfway. Picking a draft
  drew the page anew at once and took the list with it; now the list leaves first, then the draft changes.
- **It comes out from under the page as Compare opens and goes back under it on the way to Read or Write** (owner, same
  day). Opened from the Table it waits for the page to land. Picking another draft only fades the new one in.
  Leaving from side by side, the draft is made small first (in 380ms), then goes under; Compare then opens with the
  thumbnail.
- **The next lens waits until it is under** (owner, same day: it was cut off partway). Both were timed at 260ms, and the
  clock for the lens started first. It now takes 320ms and the lens waits for the slide itself (`useLeave`'s `last`).
- **To Triage it goes under the page as that shrinks** into Triage's thumbnail (owner, same day), as the page's neighbours do
  (`zoom.ts UNDER_PAGE`); from side by side, the other draft's page in view does.
- **From a clause's wording on the Record it comes out of the pile instead** (owner, same day; only there): the draft clicked
  grows into the page and the one it is compared with leaves the pile with it, straight to its place beside the page; its
  name comes in as it lands. Under other sheets in the pile, it fades up through them (`zoom.ts outOfPile`). Not on a phone,
  which has no thumbnail.
- **Going back to that clause (Esc), it returns to the pile** (owner, same day), the same way in reverse: the page and the
  thumbnail leave together and each goes in at its own depth, under the sheets that lie over it (`zoom.ts deepInPile`).
  Only from Compare to the Record; the timeline has no pile, so there it goes with the rest of the view.
- **From the line between two drafts, both pages fly from the row to their places** (owner, same day), the later into the
  page and the earlier to its thumbnail (its page, side by side); the same from the project's Review button and the
  Record's links to a comparison (`App.tsx openPair`). Compare opens already at the change it is on: it used to glide there
  during the flight, so the page flew to page one's place, off the screen. Back to the row, by Esc or the project's name, both fly
  home (`goesHome`). Not on a phone.
- **It scrolls with the document, as side by side does** (owner, same day): it is a window the size of one page on the
  draft's own pages, marks included, the same text at the same height in both (`inStep.ts`, shared with side by side). At
  1000px and under, where the whole screen scrolls, it stays on its first page.
- **Side by side, a dark round button at that draft's top right makes it small again**, the same as the Table's "…". It
  comes up with the pointer on the draft and stays in reach as it scrolls. Escape does the same. At 1000px and under it
  is always there.
- **As it opens side by side, its pages above and below come in from the top and bottom of the screen** (owner, same day), as
  they do when a draft is opened from a clause on the Record; made small, they go back out that way. The draft being read
  has its neighbours on screen already, so they go along with its page (`pageFlight.ts markBeside`). They faded in place
  before.
- **No page only fades in, however side by side is come to** (owner, same day). Opened straight into it (a wide window, from
  the Record's links, the timeline, the chooser or Triage), the compared draft's page comes from under the one that flies and
  the pages above and below it from the top and bottom, and they go back that way (`zoom.ts besideFront`, `underPage`). As
  the thumbnail opens or closes, the page of the draft being read that was flying stays the one that flies even if another
  then shows more of itself; otherwise its neighbours had nothing to go along to, and faded.
- **From Read or Write, Compare opens with the thumbnail on a wide window too**: side by side the page would jump aside.
- **Its name is over its first page there**, with the same list, and scrolls away with the page.
- **The reader's place is kept both ways** (it went back to the open change before), and the page being read is the one
  that flies, not page one.
- **Room for it is kept in Read and Write too**, so the page still doesn't move between the three. In a window under about
  1475px wide the page therefore stands a little right of the middle, and under about 1375px it is a little smaller.
- **On a phone the pill stays**: there is no room beside the page, and no side by side. Triage's heading keeps it too.
- Wider than 1920px a comparison still opens side by side, except from Read or Write.

## 2026-12-23 — The other pages close up under the one that flies, and Triage's heading is only the name
Owner's asks. Where "Opening Triage, the draft's page shrinks to sit over the title" (2026-12-22) and the lens-slide entry
(2026-12-18) differ, this one stands.
- **Leaving Read or Compare for a thumbnail** (Triage, the chooser, the Table, the Shelf), the pages either side of the one
  that flies shrink with it and close up under it; **opening, they come out from under it** to their places. Same time and
  curve as that page (`zoom.ts underFront`, workspace.css `.ws-zoom-under`). Two pages either side go, in view or not: page 2
  is usually below the screen, and comes into sight as page 1 shrinks.
- **Triage and Compare fly too**, as Triage and Read do; the 20px slide between them is gone (`lensSlide.ts` removed).
- **Write is one long sheet**, with no pages to gather: it folds up into the thumbnail and opens out of it, as before. So does the draft
  on a phone, where it is one sheet in every lens.
- **From a clause on the Record the neighbours still come in from the top and bottom of the screen** (2026-12-22); going back
  there they close up under the page.
- **Triage's heading is only the draft's name**: the "vs" pill and "N cards to sort" are gone. The draft compared against is
  changed in Compare; the count is under the deck ("1 of 8").

## 2026-12-23 — The draft being written and the next draft's slot blur in where they stand
Owner's call: as the fold went over, or a project was opened or left, these two on the Table did nothing while the pages flew.
They don't fly to the pile, since they are no page of it.
- **They fade in, growing from 90% and clearing from a 24px blur, left to right, 0.15s apart**, on opening a project and on
  coming back up from the Record. **The first starts as the first page sets off and the last is there as the last page
  lands** (owner, same day; first they waited for the last page to set off), so how long each takes follows from how many
  drafts there are, 200ms at the least. Each goes with what is under it
  (its name, or Write It Here and Sample). workspace.css `tb-aside-in`.
- **They go the same way, both at once**, in 320ms (`--t-page`): going down to the Record as the labels do, and when the
  Table is left for anything but one draft (`zoom.ts asides`).
- Coming back out of a draft they are just there, as the rest of the Table grows back as one.
- No blur on a machine found too slow for it; no movement with reduced motion.

## 2026-12-23 — Our points is an outline
Owner's ask, tried as a test first and kept ("that's how it should look"). In the Record, Our points no longer shows the
table with fewer clauses; this replaces that part of "The Record from scratch" (2026-12-22). The other views followed the
same day (next entry).
- **By what became of each point**: I. Not taken up, II. Changed since, III. No answer yet, IV. Resolved; a group with
  nothing in it is left out and the numerals close up.
- **Then the clause, under its own number in the document** (3., 15A.), so the outline and the contract agree. Within a
  group the points go by the draft they were raised on, then in document order.
- **Then a, b, c**: what the draft changed, our point on it, what the next draft did. The words are marked as in Compare,
  and a draft's line opens that change there.
- **Two clauses abreast from 1200px of room**, one below that. Type, space and hairlines only.
- **The count is of points**, not of clauses that have one.
- A clause's wording in every draft is not unfolded from here; All changes still does that, and still shows a point under
  its clause.
- `PointsOutline.tsx`, `points-outline.css`.

## 2026-12-23 — Triage's columns list their cards as Compare lists its sections
Owner's ask: Accepted and Push Back should look like Compare's list, from the same component. Replaces the rows with a dot,
the words changed and a tick (2026-12-17, "Triage's columns use Compare's rows"), which Compare itself had since left.
- **One component draws the line in both** (`SectionList.tsx DiffRow`): the name, and a green and a red bar that give way to
  the numbers when pointed at. No ground under the list; a change already read is dimmer, with no tick. The bars share
  Compare's scale, so a change's bar is as long in either.
- **The card sorted last is unfolded, the others closed** (owner, same day): one row across the two columns. Under its line
  is what the change did, its whole wording marked up, as Compare's open section has it (`ChangeEntries`, shared), and our
  position. It folds as the next card lands; undone, the one before opens again. All closed, then all unfolded, were tried
  first. A row carried out of a column is its line only.
- **The order cards were sorted in is kept** when Triage is left and come back to (it went back to the deck's order), read
  from the saved marks. Changing a position later doesn't make that card the latest.
- **The card on hover stays** (owner, same day): it is how a closed row is read without leaving Triage. (Since removed: see "No
  card on hover in Compare or Triage" below.)
- **The columns grow with the window**, from 260px to the 350px of Compare's panel, for the wording.
- **A line for each card, not each section**: two changes in a section can be sorted apart, so its name can come up twice.
- **The edits that change no words are one line**, with a dot and 0, and each edit under it named by its clause.
- **Kept from Triage**: dragging, and a click opening the change in
  Compare.
- **The two buttons stand at the end of the line on hover**, with the numbers before them. At 1000px and under they are always
  there, by width: a touchscreen PC says it can't hover, which had them always showing.
- `ChangeRow` is now only Write's, without its tick, flag and `line`.

## 2026-12-23 — All changes, To read and Figures are outlines too, and clauses glide between the views
Owner's asks: the look of Our points everywhere on the Record ("how organized and easy to read it is"), and switching
between the views animated. The table is still there with `?table` in the address, until the owner says to drop it.
- **In the contract's order, without the numerals**: these views say what each clause says now against the start, so they
  read down beside the contract; what became of our points is Our points' question.
- **A line from the first draft to now, in one run**, where more than one draft changed the clause; under it a, b, c, only
  the words each draft changed, with our points and their answers in their place. A change of several places at once keeps
  the words around it. A clause changed once has that one line, without a letter.
- **One run of an edit's two sides** is `inOneRun` in packages/diff-core, with tests: a comma put in or taken out near a
  change had the words in the wrong order.
- **From one view to another, a clause in both glides to its new place** (`regroup.ts`), over 560ms (`--t-flight`). Only
  its number and name cross over; its text goes out before and comes back as it lands, since whole paragraphs crossing
  each other were a jumble. One that only goes up or down keeps its text. What is only in one view goes out in 160ms, and
  the other's rises in after it.
- **A click never waits**: the new view is there at once under a fading copy of the old, and a second click mid-way sets off
  from where things are. No movement with reduced motion.
- `ClauseOutline.tsx`, `outlineParts.tsx`, `regroup.ts`.

## 2026-12-23 — Home, with a quick redline above the projects
Owner's ask: call the projects page Home, and put a section above the projects for a quick redline of two documents.
**The section was replaced the same day** by the New Project page ("New Project is a page, and the page is the drop overlay"); the
name Home stands.
- **Home** is the name in the bar and on the way back. The page has two sections, Quick Redline and Projects. In the code it is
  still the Shelf.
- **Two places, Original and Revised**, the size of a pile's page. Each takes a file dropped or chosen and shows its first
  page. Compare takes the focus once both are in, and opens them straight in Compare, past the chooser.
- **The order is the one they were put in**, whatever the files are dated: a revised draft dated before its original is marked
  as following it (`follows`, model.ts), until its date is set by hand. Two dropped together go in by date, then by the number
  in the name; the button between them swaps them.
- **The pair becomes a project**, named after the original, so nothing done to it is lost. Not asked for: the alternative is
  quick redlines kept out of Projects.
- **Files held over Home light up where they would go** (a place, or New Project for anywhere else) instead of the
  full-window "Drop to start a project", which covered the places. The full-window one stays on a project's pages; it no
  longer stays up after a file is dropped on the Table's own slot.
- `QuickRedline.tsx`, `quick.test.ts`.

## 2026-12-23 — Projects can be renamed or deleted from the projects screen, and deleting is asked and shown in full
Owner's asks: the "…" on projects too; the question as a full-screen popup like Prodometer's, for drafts and projects; then
what is deleted grows, rises, blurs and fades, and the others shift over.
- **The "…" is a draft's** (`DraftActions.tsx`, `ProjectActions`), on the pile's top page, with Rename and Delete. It comes up
  with the pointer or the arrow keys. By touch, and at phone width, it is always there: a project has no other place for it.
- **Rename** types over the name under the pile. Enter leaves you on that project, so Enter again opens it.
- **Deleting a project** takes its drafts, what is being written in it, and every comparison one of its drafts is in, also with
  a draft since moved to another project (`drafts.ts deleteProject`, tested).
- **The question is the design system's dialog** (`Modal.tsx`), a card over the whole window, dimmed and slightly blurred: what is
  deleted, what goes with it, and that it can't be undone. Esc, the close button and a press outside keep it. Still no undo.
- **What is deleted goes out over 480ms**, once the dialog is nearly gone: up 32px, to 112%, blurring as it fades. The others set
  off 40% into that and glide over 380ms; on the Table their pages grow if the row now has room. (`depart.ts`; no movement with
  reduced motion, no blur on a slow screen.)
- **From Open With, or a project's only draft**, the page goes out first and then the view changes, to the Table or home.
- Moving a draft to another project is as it was.

## 2026-12-23 — New Project is a page, and the page is the drop overlay
Owner's ask, on seeing Quick Redline: a New Project page with two document rectangles and a button to compare; files dragged in
from Home or there, as many as you like, put in order for you; and the overlay that asks for them being that same page in
skeleton form, so letting go morphs into it. Replaces the Quick Redline section.
**Changed the same day** ("New Project's places draw themselves in, and Compare opens from them"): the lines on the empty places,
the Add Draft button, where three or more open, and where Esc goes.
- **Two places from the start** (`NewProject.tsx`). A click on one opens the file picker for one file; Add Draft adds more. Each
  can be taken out, and two side by side swapped.
- **Files held over Home or the page bring up the page itself**, bare: the two empty places with their lines, breathing, over
  Home blurred. With every place taken, one more waits. Let go, it is the same elements: the ground closes over Home, the words
  change, each draft fades in on the page that was waiting, and places past two slide out from under the last.
- **An empty place is US Letter**, as most drafts here are, so it seldom changes shape as it is filled.
- **The order comes from the names** (`draftOrder.ts`, tested): the draft number ("Draft 2", "v3", "2nd draft", "Lease (2)"), with
  an original first and a final last; one without a number among others that have one goes first. Else the date in the name,
  read month first; else the date in the draft; else the name. Drafts chosen into a place or swapped stay where they were put,
  and later ones go after them.
- **The project keeps the order on the page** whatever the drafts are dated (`follows`, model.ts).
- **Two drafts open straight in Compare; three or more open the project**, where each round's changes are; one starts a project
  on its own, as before.
- **Leaving for Home clears the page**; Settings doesn't. Esc from the new project goes Home, not back to an empty page.
- Files held over a project's own pages still get the full-window "Drop to add to".

## 2026-12-23 — Home recedes behind a project, as the Table does behind a draft
Owner's ask: the whole projects page fades and scales out on entering a project, and back on leaving it, as what is behind the
timeline does around a document.
- **The same motion**: Home shrinks to 90%, blurs and fades behind the project's pages, and comes back from there, over
  `--t-flight` on the app curve (`.ws-zoom-open`, `.ws-zoom-close`; no blur on a slow screen). The bar stays put. The curve is now
  one property, `--app-curve`.
- **Only the project's own pages fly**, spreading and gathering as before. The other projects' piles go with the page; they used
  to fade where they stood (`zoom.ts` `opens`).
- **From anywhere in a project**: Home comes back the same way from Open With or a draft on the page. From Open With the page
  now takes the usual flight, not the quick one, in step with it.
- Home's heading and New Project no longer rise in on their own after a zoom.
- **The project's page waits for it** (owner, same day: it didn't look the same yet). Its heading, captions and the lines between
  drafts were there at full size at once, over Home as it receded. They now come in as Open With's text does, from 95% and
  blurred, 120ms in. The pages, and the cards still being written, keep their own timing.

## 2026-12-23 — New Project's places draw themselves in, and Compare opens from them
Owner's asks, on using the New Project page.
- **An empty place is US Letter and bare**: no skeleton lines, only the upload icon in its middle, which stays while files are held
  (the words under it go). It was A4 for an hour: too tall next to the drafts that come in (owner). A draft of another shape is as
  tall and takes its own width, so an A4 one is a little narrower.
- **The border draws itself** clockwise from the top left over 900ms as it fades up, each place 160ms after the one before: a mask
  over the dashes is what is drawn, so they stay dashes. The same when files are held over Home. None of it with reduced motion.
- **Take out is the "…" button's look**, a light X on dark in both themes, with its middle on the page's top right corner.
  It leaves the place there, empty, also past the second (it used to go). Compare passes over empty places.
  Past the second an empty place has the X too, which takes the place away: its border draws back, as when the file picker is
  closed without a file, and the ones after it close up. The first two places always stay.
- **Held over the window, there is a place for each file**, two at least (`withRoom`, tested). The browser says how many there are, and
  their kind, before they are let go, not their names. On the page itself, those already empty count.
- **Pages can be carried into another order**, as well as swapped by the button: past 5px of moving the page lifts and follows the
  pointer along the row, the others make room and the numbers under them change as it passes; Esc puts it back. Near an end of
  a row that scrolls, it scrolls. By touch it is held 280ms first, so a swipe still scrolls. A plain click still chooses another
  file. Order set by hand stays, as with the button (`movePlace`, tested).
- **Add Draft is a round plus beside the last place**, hung off the end of the row so the places stay centred; on a phone it is
  under them. Pressed, a place comes up round it and glides into the row, the others moving over, as its border draws and the plus
  fades in its middle; the file picker opens as that starts, not after it. Closed without a file, the border draws back, the place goes back to where the
  plus is, and the plus has the focus again. The circle never turns into the border.
- **The row scrolls sideways once it is longer than the window**, as the Table's does: no scroll bar, its ends fading out. The pages
  keep their size however many there are (they used to shrink, then wrap). Adding from the plus goes to the end. A phone keeps
  two to a row, scrolled down.
- **Durations are read from the tokens with `time`** (motion.ts): the build shortens `560ms` to `.56s`, so a bare `parseFloat` made
  the row's glide half a millisecond long in the built copy.
- **Two drafts open in Compare; three or more open the project**, on its row (owner: for a few hours three or more opened Compare
  too). Either way the pages fly to their places there and the rest shrinks and blurs away behind: into Compare as from the
  project's row, into the row as a project opens from Home (`zoom.ts` `fromNew`).
- **The button says which**: Compare, or Make Project from the third draft. The words cross as it changes width.
- **Esc from Compare goes to the new project's own page**, then Home.
- **No white flash behind it** (owner, same day). In light mode a white sheet shrank and blurred away with Home. The browser
  crossfades views by adding their light, so if one ran a few frames behind, the two parchments added up to white. A view that
  recedes or returns, Home or the Table, now only fades over the other, on the page's colour (`ws-zoom-gone`, workspace.css).

## 2026-12-23 — A project's row scrolls along to its latest draft as it opens
Owner's ask: a project with many drafts was at its right end from the start.
- **It starts at the first draft and scrolls to the latest while the pages spread into it**, over `--t-flight` on `--ease`, coming to
  rest where it used to open (Table.tsx). On a phone it ends with the latest draft in the middle. A row that fits doesn't move.
- **Not** when coming back out of a draft (the row is where it was left), on the Record, or with reduced motion.
- The pages' motion blur allows for the row moving under them (`noteRow`, thumbBlur.ts).
- **Its time is read with `time`** (now in motion.ts, next entry): the build shortens `560ms` to `.56s`, which the Table read as half a millisecond, so in
  the built copy the row had also been jumping, not gliding, to a page flying home to it.

## 2026-12-23 — Scripts read the motion tokens in one place
The build shortens a token like `380ms` to `.38s`, and seven places read that as 0.38ms: in the built copy (the owner's everyday
one) what they timed was over at once, though right in `npm run dev`.
- **`apps/web/src/motion.ts` is the one reader** (`time`, `token`), understanding both; tested in `motion.test.ts`. Nothing else
  should parse a `--t-…` token itself. The design system's own `segmented.js` does so rightly, and is not edited here.
- **Now taking their proper time in the built copy**: the top bar's lens switch unfolding and folding, the side panel leaving, the
  sidebar's fold, menus and Triage's cards closing, and the old Compare Drafts page's flight.

## 2026-12-23 — No card on hover in Compare or Triage
Owner's call: the card that came up beside a change pointed at got in the way, and clicking to open it is better. Replaces "Hovering a
row brings its whole card up beside the column" (2026-12-18), "A hover card's title is the size of its text" (2026-12-22) and "The
card on hover stays" (above).
- **Pointing at a change in Compare's list or Triage's columns only swaps its bars for the numbers** (and, in Triage, shows its two
  buttons). A click opens it: on the page in Compare, from Triage in Compare.
- **Our position on a change pushed back no longer shows in Compare**, only its flag: the card was the one place it did. It is still
  under the card sorted last in Triage, on the issues list and in the Record's Our points.
- `ChangePeek.tsx` and `Peek` (ChangeCard.tsx) are gone. The tips that trail the pointer (timeline, Table, chooser) stay.

## 2026-12-23 — The PDF writer is part of the app's main file
Owner: Download PDF said "The file couldn't be made". It was a file of its own, loaded when first asked for, and named afresh by
each build: a tab open since before a rebuild asked for one no longer there. Replaces "pdf-lib is loaded only when a PDF is asked
for" (2026-12-14).
- **Nothing is loaded on demand.** The app is served from this computer, so the larger first load (about 425 kB more) costs little,
  and a tab goes on working whatever is built after it.
- **A line break in a draft's name** no longer stops the PDF: in the lines under its heading and at its foot it is a space (tested).
- An export that fails says why in the browser's console.

## 2026-12-23 — The PDF marks changes by colour alone, with no highlight
Owner's ask. Replaces the highlights in "PDF: marked up as on screen" (2026-12-14); the screen keeps its own.
- **Insertions are green text, deletions red text**, in the design system's green and red for text on white (`#027a40`, `#c0292f`):
  the muted olive and brick used on the highlights would look close to black without them.
- **Deletions are still struck through**, and changed lines keep the bar in the margin, so removed words can't be read as part of
  the draft, in black and white too. Insertions there are told only by the bar.

## 2026-12-23 — Installed from the browser, not packaged as a desktop app
Owner asked whether a bundled app would trip Smart App Control. An unsigned Electron or Tauri build very likely would, and one app can't be
let through; signing costs money and an identity check.
- **Redline installs from Edge or Chrome** (`public/manifest.webmanifest`): its own window and Start menu entry, run by a browser that is
  already signed. Projects are the browser's for that address, so they are the same ones as in the tab.
- **It opens with nothing serving it.** The build writes a service worker (`apps/web/offline.ts` → `/sw.js`) that keeps the page and its files
  in the browser: the app only, never drafts.
- **The server's page wins whenever it answers**, so a build still shows at the first reload; the kept copy is only for when it doesn't.
  Each build is kept whole or not at all, and replaces the last.
- **Not in development**: `npm run dev` uses the same address, and lets go of a worker the built app left there.
- **Icon**: the top bar's R, parchment on the app's dark brown, in the tab too (it was a notepad emoji). The title bar takes the page's colour, and
  a theme chosen in Settings.
- A signed desktop app only if something is needed that a browser can't do.

## 2026-12-23 — The README's screenshots are light only
Owner's ask. Replaces "a light and a dark of each" (2026-12-18).
- **One picture of each screen, in light mode**, whatever the reader's own theme. The dark ones are gone from `docs/screenshots/`.
- **All eight retaken** from the current app, the same way and with the same invented story (2026-12-18).

## 2026-12-23 — Nothing can be started until the saved projects are read
A project started in the instant before they arrived was overwritten by them, leaving a blank screen.
- **Redline reads them first, then opens** (`App` waits, `Workspace` is the app). One gate covers every way in: New Project, the sample
  lease, files dropped or chosen. Joining the two afterwards would have needed new numbers for projects already on screen.
- **The wait is normally too short to see**, and Home no longer shows "Start With a Draft" for a moment to someone who has projects. After
  0.6s it says "Opening your projects…". Files let go meanwhile are refused.

## 2026-12-24 — Every pull request is checked on GitHub
Until now the checks ran only on the computer the change was made on.
- **One Linux job** (`.github/workflows/checks.yml`) runs the type check, the tests and the build on each pull request, and on `main` after a
  merge. Standard runners are free for a public repository.
- **It can only read the code**: no secrets, nothing uploaded, packages' install scripts not run, and GitHub's own two actions pinned to exact commits.
- A newer push to the same branch stops the run before it.
