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
  next breathes. A swap button sits between them; dropping two files at once still fills both.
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
