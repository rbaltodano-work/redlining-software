# Redline

Compares two drafts of a legal document and marks every change: insertions underlined, deletions struck
through. Drafts are read in the browser and never uploaded.

## Run it

Needs Node 24 or later.

```powershell
npm install
npm run dev
```

Then open http://localhost:5174. Choose an original and a revised `.docx`, then **Compare drafts**.
No files handy? Choose **Try it with sample drafts** under the drafts card. After comparing, step through the changes with **Next change** (or J and K).

```powershell
npm test           # engine tests
npm run typecheck  # all packages
npm run build      # production build of the web app (apps/web/dist)
```

## Layout

| Folder | What it is |
|---|---|
| `packages/diff-core` | The redline engine. Pure TypeScript: two drafts in, a change model out. Runs in the browser, React Native and Node. |
| `packages/docx` | Reads a Word `.docx` into paragraphs for the engine. |
| `apps/web` | The web app (React + Vite), styled with the company design system. |

Planned: `apps/mobile` (Expo / React Native), `apps/word-addin` (Office.js), and an API once there is more than one
user. See [docs/decisions.md](docs/decisions.md).

Real client drafts never go in the repo. To try one locally, put it in `samples/private/` (ignored by git).
