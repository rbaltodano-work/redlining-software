# Redline

**Compare drafts of a legal document, decide on every change, and write the next draft — in the browser, without
uploading anything.**

Redline reads Word drafts, marks every change between them word by word, and keeps a negotiation's drafts together
as one project. Beyond the markup it helps with the work that follows: sorting the other side's changes into what to
accept and what to push back on, turning that into an issues list and a response draft, and keeping a record of how
each term moved from round to round.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/compare-dark.png">
  <img alt="The Compare lens: the marked-up draft beside the list of changes" src="docs/screenshots/compare-light.png">
</picture>

> **Status:** an early, working prototype for a single reviewer. Everything runs locally in the browser; there are no
> accounts and no server. See [docs/decisions.md](docs/decisions.md) for every design and engineering decision.

**Setting it up on a computer, or an AI agent asked to?** Follow [Getting started](#getting-started) from top to bottom: every
command, how to tell it worked, and what to do if it didn't.

## Contents

- [Highlights](#highlights)
- [A tour](#a-tour)
- [Getting started](#getting-started)
- [Keyboard](#keyboard)
- [How it is built](#how-it-is-built)
- [Using the engine on its own](#using-the-engine-on-its-own)
- [Privacy](#privacy)
- [Known limits and plans](#known-limits-and-plans)
- [Working on Redline](#working-on-redline)

## Highlights

- **Word-level redlines that read like a lawyer's.** Paragraphs are aligned first, then edited paragraphs are diffed
  word by word, so a negotiated clause shows as one edited paragraph rather than a deletion and a retype. Amounts and
  clause numbers change as whole words (`$4,500 → $4,200`, not `500 → 200`). Moved clauses, formatting changes
  (bold, italic, font, alignment) and whole added or removed clauses are all tracked.
- **Triage the other side's changes.** One card per change, weightiest first: changes to definitions, money, dates,
  liability language and "shall" → "may" rise to the top. Swipe or press a key to **Accept** or **Push back**, with
  your position in a sentence.
- **An issues list and a response draft, for free.** Once every card is sorted, the pushed-back changes become a
  numbered issues list (copy it into an email), and one click writes the response draft: the later draft with the
  pushed-back changes taken back out.
- **Write the next draft in place.** A formatting editor that shows what you have changed since the draft you started
  from as you type, and saves as you go.
- **Comments, as in Word's margin.** The comments in a Word file show beside the page, level with their words. Answer,
  resolve or add your own, and they go out in the Word files you export.
- **A record of the negotiation.** Open points and what the next draft did with each, every amount, rate, period and
  date as it moved from draft to draft, which clauses each round touched, and a search across every draft.
- **Export the other side can use.** A Word document with real tracked changes (accept or reject each one in Word) or
  a marked-up PDF, ready to send from your own mail app.
- **Combine Markups.** A three-way merge of two people's markups of the same draft, with conflicts laid side by side.
- **Nothing leaves the computer.** Drafts are read in the browser and kept in its own storage.

## A tour

The screenshots use the built-in sample, an invented equipment lease negotiated over three drafts. Every screen
follows the system's light or dark mode; you can also pick one in Settings.

### A project is one document over time

Drop a project's drafts in, one or many, and they line up oldest to newest, each compared with the one before. The
dotted line between two drafts shows that round's changes on hover; a red dot marks a round with changes still to
read. The next draft can be dropped in, chosen, or written here.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/table-dark.png">
  <img alt="A project's drafts in a row, with a place for the next draft" src="docs/screenshots/table-light.png">
</picture>

### Four ways into a draft

Opening a draft asks how you want to look at it, and suggests one: **Triage** for a fresh round with many changes,
**Compare** while changes are unread, **Read** for a first draft, **Write** once everything has been dealt with. The
arrows step through the project's other drafts.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/chooser-dark.png">
  <img alt="The chooser: Triage, Read, Compare and Write beside the draft's first page" src="docs/screenshots/chooser-light.png">
</picture>

### Triage: accept or push back, card by card

Each change is a card with its clause, what it touches (a defined term, money, dates, risk) and the paragraph marked
up. Press ← to accept, → to push back (or drag the card), and type your position on the card. Sorted cards collect in
the two columns, and any of them can be moved again.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/triage-dark.png">
  <img alt="Triage: a change card in the middle, Accepted on the left, Push Back on the right" src="docs/screenshots/triage-light.png">
</picture>

When the deck is empty, the pushed-back changes become the **issues list**, each with your position (still editable),
ready to **copy as text** or to turn into the **response draft**.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/issues-dark.png">
  <img alt="The issues list: numbered changes with our position on each" src="docs/screenshots/issues-light.png">
</picture>

### Compare: the redline itself

The draft on a real-size page in its own font and margins, every change marked in place, beside the sections that
changed, each with bars for how much. Step with **Next change** (J and K), and see which you have read.
Changes pushed back in Triage carry a flag. Compare against any earlier draft from the **vs** button over the page.
Export from the share button by the title: the redline, or the later draft as a clean Word document (Read has a button
for that too). Compare is the screenshot at the top of this page.

### Read: the clean draft

The draft without markup, with its date, who sent it (us or them), its milestone, its length, a summary of what
changed since the draft before, and its clauses as an outline to jump through.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/read-dark.png">
  <img alt="Read: the clean draft with its details and clause outline" src="docs/screenshots/read-light.png">
</picture>

### Write: the next draft

Start the next draft from any draft and change it on the page, with font, size, colour, alignment, find, and undo.
The panel keeps a live list of what you have changed and flags any blanks left to fill. **Finish** adds it to the
project as its newest draft, compared with the one it came from.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/write-dark.png">
  <img alt="Write: the editor, with the changes made so far in the side panel" src="docs/screenshots/write-light.png">
</picture>

### The Record

Below a project's drafts, one table: what each changed clause said in the **first draft**, what it says **now**, and which
drafts changed it. It can be narrowed to the changes left **to read**, **our points** from Triage (and whether the next
draft kept, changed or resolved each) or the clauses whose **figures** changed. A line unfolds into the clause's wording
in every draft, and a search box looks through them all. The project's name and its drafts stand beside it: scroll
down from the timeline and the pages come down into a pile there; scroll up and they go back to their places.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/record-dark.png">
  <img alt="The Record: open points and terms over time" src="docs/screenshots/record-light.png">
</picture>

## Getting started

These steps take a computer with nothing on it to Redline installed as an app. The commands are for Windows PowerShell; run them one
at a time. On a Mac or Linux they are the same with `npm` in place of `npm.cmd`, except where a step says otherwise. Nothing needs
administrator rights once Git and Node.js are there.

### 1. Check for Git and Node.js

```powershell
git --version
```
```powershell
node --version
```

Any Git will do; Node.js must be **v24 or later**. If one is missing, install it from [git-scm.com](https://git-scm.com/) or
[nodejs.org](https://nodejs.org/), then open a new PowerShell window so it is found.

### 2. Download Redline

```powershell
git clone https://github.com/rbaltodano-work/redlining-software.git
```
```powershell
cd redlining-software
```

If GitHub asks for a sign-in, it is the person's own to do, with an account that can open this repository.

### 3. Install what it needs

```powershell
npm.cmd ci
```

It ends with "found 0 vulnerabilities" or a short summary, and no line starting `npm error`.

### 4. Start it

```powershell
npm.cmd start
```

This builds the app, prints `http://localhost:5174/`, and **keeps running**: leave the window open. An agent should start it in the
background instead, in a window of its own:

```powershell
Start-Process npm.cmd -ArgumentList 'start' -WindowStyle Minimized
```

(On a Mac or Linux: `nohup npm start > redline.log 2>&1 &`.)

### 5. Check that it works

```powershell
(Invoke-WebRequest http://localhost:5174 -UseBasicParsing).Content -match '<title>Redline</title>'
```

`True` means it is being served; allow it a few seconds after starting. Then open http://localhost:5174 in Edge or Chrome and choose
**Try the Sample Lease**: a project with two drafts opens.

### 6. Install it as an app

This step is a click in the browser, so an agent should hand it to the person. With http://localhost:5174 open in Edge or Chrome,
press the install button at the right of the address bar (or, in the browser's menu, Edge: **More tools › Apps**, Chrome: **Cast, save,
and share**).

Redline then has its own window and Start menu entry, and opens without steps 4 and 5: once it has opened as an app, `npm start` can be
stopped (Ctrl+C, or close its window). The browser is the program that runs, so there is no unsigned `.exe` for Windows' Smart App Control
to block; leave Smart App Control on.

### Updating

In the `redlining-software` folder, with `npm start` stopped:

```powershell
git pull
```
```powershell
npm.cmd ci
```
```powershell
npm.cmd start
```

Then open Redline once, or reload it, so it takes the new version. After that `npm start` can be stopped again.

### If something goes wrong

| What you see | What to do |
|---|---|
| `Repository not found` when cloning | The GitHub account signed in can't open this repository, or none is. Sign in with one that can (`gh auth login`, if the GitHub CLI is there). |
| `git` or `node` "is not recognized" | It isn't installed, or this window was open before it was. Open a new one. |
| `running scripts is disabled on this system` | Use `npm.cmd` rather than `npm`, as above. There is no need to change the execution policy. |
| `Port 5174 is already in use`, or `Found another Vite … process` | Redline is probably running already: do step 5. If something else has the port, close that; saved projects belong to this address, so don't move Redline to another. |
| `npm.cmd ci` fails with `EPERM` or `EBUSY` | `npm start` is still running from this folder. Stop it and try again. |
| Projects are missing | They are kept in the browser they were made in, on that computer, and don't come with the code. Open the same browser, or add the Word files again. |

### Using it

- **Start a project:** drop `.docx` drafts anywhere on Home, or press **New Project** and choose them, then **Compare**
  (**Make Project** with three or more, which opens the project's timeline).
  They are put in order by the draft number in their names, or failing that by date; swap any two that are the wrong way
  round.
- **No drafts handy?** Choose **Try the Sample Lease**. On the project's page, **Sample** adds an invented third
  draft.
- **Add the next draft** by dropping it anywhere on the project, or with **Write It Here**.

Other scripts, from the repository root. After changing the code, stop `npm start`, start it again and refresh the page.

```powershell
npm run dev        # development server at the same address: slower, but shows code changes at once (stop npm start first)
npm test           # engine, reader and export tests (Vitest)
npm run typecheck  # every package
npm run build      # production build of the web app, in apps/web/dist
```

## Keyboard

| Where | Keys |
|---|---|
| Everywhere | **Esc** goes back to where you came from (after closing whatever is open) |
| Home | **← → ↑ ↓** move between projects, **Enter** opens one |
| A project | **← →** step through the drafts, **Enter** opens one, **↓ / ↑** to and from the Record |
| Opening a draft | **T R C W** pick a lens, **↑ ↓** and **Enter** too; **← →** other drafts |
| On a draft | **T** Triage, **R** Read, **C** Compare, **W** Write; **[ ]** previous and next draft |
| Triage | **←** accept, **→** push back, **Enter** pushes back with the note typed, **Space** shows the clauses around it, **Z** undo |
| Compare | **J** next change, **K** previous change |

## How it is built

TypeScript throughout, in one npm-workspaces monorepo: React 19 and Vite for the app, Vitest for the tests.

| Folder | What it is |
|---|---|
| [`packages/diff-core`](packages/diff-core) | The engine. Pure TypeScript: two drafts in, a change model out; also Triage's ordering, the response draft, Combine Markups, terms over time and the history tools. No DOM or Node APIs, so it runs in the browser, React Native and Node alike. |
| [`packages/docx`](packages/docx) | Reads a Word `.docx` into paragraphs with their formatting, page size, fonts and dates, and writes the redline back out as a `.docx` with tracked changes. |
| [`packages/pdf`](packages/pdf) | Lays the redline out as a PDF on the draft's own page size and margins (pdf-lib). |
| [`apps/web`](apps/web) | The web app. |

### Inside the engine

1. **Align paragraphs.** Identical paragraphs (whitespace evened out) anchor the alignment.
2. **Find moves.** A paragraph taken out in one place and put in at another with the same words (clause number
   aside) is a move, not a deletion and an insertion.
3. **Pair edits.** In each gap between anchors, removed and added paragraphs that share enough words are paired as
   one edited paragraph (with a lower bar in a short stretch between fixed points, so a heavily negotiated clause is
   still one edit). The rest are whole-paragraph additions and removals.
4. **Diff words.** Each edited paragraph is diffed word by word, formatting included, so a word made bold counts as a
   change.

## Using the engine on its own

The packages are not published to npm yet; inside this repository they can be used from any workspace or script:

```ts
import { readFile } from 'node:fs/promises';
import { readDocx } from '@redline/docx';
import { compareDocuments, triageChanges } from '@redline/diff-core';

const original = readDocx(new Uint8Array(await readFile('draft-1.docx')));
const revised = readDocx(new Uint8Array(await readFile('draft-2.docx')));

const redline = compareDocuments(original, revised);
console.log(redline.stats); // { paragraphsModified, paragraphsInserted, paragraphsDeleted, wordsInserted, wordsDeleted }

for (const block of redline.blocks) {
  if (block.kind === 'modify') console.log(block.segments); // [{ kind: 'equal' | 'insert' | 'delete', text }]
}
```

## Privacy

- Drafts are read and compared in the browser. Nothing is uploaded; there is no server.
- Projects are kept in the browser's own storage (IndexedDB) on this computer, so clearing the site's data clears
  them.
- Emailing a redline hands the file to your own mail app; Redline sends nothing itself.
- Real client drafts never go in this repository. To try one locally, put it in `samples/private/`, which git
  ignores. Every sample and test uses invented text.

## Known limits and plans

**Not yet read from Word:** tables' layout, indents, page breaks, headers, footers, footnotes, highlighting and small
capitals. Tracked changes already in a draft are read as if accepted. Clause numbers made by Word are read as typed text, so
the editor doesn't renumber them.

**Not yet in the exports:** indents, live list numbering, headers and footers in the Word files; comments in the PDF, nor
the draft's own fonts: it uses the nearest standard face (Times, Helvetica or Courier).

**Not yet built:** PDF drafts as input; moving projects to another browser or computer.

**Planned:**

- A Word add-in (Office.js), since lawyers live in Word.
- A phone app (Expo / React Native), using the same engine; Triage is already laid out for a phone.
- Accounts, shared projects and an API once there is more than one user.

## Working on Redline

- Read [docs/decisions.md](docs/decisions.md) first: it records every decision, newest first, and is kept current
  as decisions are made.
- `packages/diff-core` and `packages/docx` must stay free of DOM and Node APIs.
- Engine changes come with tests (`npm test`), written with invented text.
- TypeScript is pinned to 6.0, which compiles without a native binary.
