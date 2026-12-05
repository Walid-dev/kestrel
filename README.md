# kestrel

> **This branch keeps Practice.** On 2026-12-05 Practice was removed from `main` (ef88685). This branch is `main` as
> it was just before (f65b10b), with Practice as it last ran: Learn's walk through the lessons due for review, one at
> a time. It shows a lesson's question; I answer in my head, see the real answer, then tap Knew it or Again, which
> sets when the lesson comes back (1, 1, 3, 7, 16, then 35 days). Nothing here is deployed.
>
> Why it went: Quiz drills the same lessons, and the model marks my answer in my words. On `main` a Quiz mark moves
> the lesson's next review instead: right counts as Knew it when the lesson is due or new, anything else as Again.
>
> To bring it back: its page (`web/src/learn/practice.tsx`), its route and due list (`/api/learn/due`,
> `practiceList` in `src/domain/learn/review.ts`) and their tests. It has no data of its own: the reviews it moved
> are the ones `main` keeps.

My personal app: one Node process on my computer, opened on my phone and on the computer over my private network.
It replaces my local AI setup one part at a time, starting with **Notes**: a document from my folders or an upload,
my notes on its words, and the changes the computer's own model proposes — every change shown, placed by code and
saved only when I say so. Nothing leaves the computer.

**Status:** every planned version is built and carries the old setup's own pages forward — Notes (opens on its last document, takes a PDF's text, keeps every version; Ask proposes notes on it), Searches (job and deal hunts with the old hunt page's cards, the whole listing, local deep checks, jobs open only elsewhere set aside, and Ask: find through the hunt in words, a stage, a deep check or an application on one tap), Applications (the queue, which starts by itself once nothing else is at work, the numbers and every attempt), Learn (the old method with the guides' topics and diagrams, Listen in the computer's own voice, Ask: a kept conversation with the model on every lesson, and Update: what changed on the web, proposed with its sources, approved or discarded, every earlier version kept), Interview prep with its helper, Tasks (Ask adds, changes and closes them on a tap), Live (the header's dot, an application's steps), Cost, the morning brief, Chat (the agent's chats in kestrel's look), Research (answers from the web, written like a lesson), Quiz (questions from the lessons, marked and explained by the model, kept so a started quiz continues, with Ask on every question) and Writing (a cover letter, a form's answer or any text, written and checked the way an application does it), with a dock at a computer's right edge. The old setup retires by the map in [docs/retirement.md](docs/retirement.md).

## Run it

```
npm ci
node --run check                    # style, types, tests, the boundaries and the design check
PORT=8791 node src/server/main.ts   # the API, on made-up data
node --run web                      # the screens at http://localhost:5199 (vite forwards /api)
node --run deploy                   # committed code only: builds, installs the service, publishes on the tailnet
```

## What v0.1 does

- **Documents**: a UTF-8 text file from the folders my settings allow (paths checked at their real place, symbolic
  links resolved) or an upload, up to 200 KB, shown as written. How the bytes looked — BOM, line endings, the final
  newline — is remembered, so saving changes nothing else.
- **Notes**: on some words or on the whole document. A note finds its words again when the text moves, and is kept
  as detached when they are gone. The sheet is a native dialog; words still being typed live on the device.
- **Ask for changes**: the careful or the fast local model answers in a set shape; the code alone places each change
  (once; repeats by the note's words; of two overlaps, the first), and the rest are listed with the reason.
- **Review and Save**: every change as a word diff, the target file named. Save writes only if the file hasn't
  changed since the draft, keeps its permissions and encoding, keeps one previous version for Undo, and moves the
  answered notes to Done. Several documents review together and save one by one.
- **Offline**: with the computer asleep, the phone shows the last copies and says so; nothing can be saved.
- **The eval**: labelled, made-up cases written before the feature, run live on the local models before first use
  and when a model or a prompt changes (`docs/eval/`).

- What it is, and v0.1's acceptance criteria: [docs/PLAN.md](docs/PLAN.md)
- Why it is built this way: [docs/decisions.md](docs/decisions.md)
- The runbook, step by step: [docs/tasks/kestrel-execution-plan.html](docs/tasks/kestrel-execution-plan.html)
- How it is built and reviewed: [docs/process.md](docs/process.md)
- Rules for the agents that work here: [AGENTS.md](AGENTS.md)

Privacy: the repo holds code and made-up data only. My personal data is stored on the computer, in a folder outside
the repo; the phone keeps only what it last showed, for reading while the computer sleeps. The app's AI runs on the
computer's own models.
