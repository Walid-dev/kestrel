# kestrel

> **This branch keeps Prices.** On 2026-12-05 Prices was removed from `main` (e76ded0). This branch is `main` as it
> was just before (6e35524), with Prices as it last ran live (v1.5): [its plan](docs/tasks/v1.5-prices.md) and its
> live evals ([2026-12-03](docs/eval/2026-12-03-prices.md), [2026-12-04](docs/eval/2026-12-04-prices.md)). Nothing
> here is deployed.
>
> Where it fell short: it searched for the product itself, and the search (oMLX's ddgs, as a US user, no Google)
> never showed my country's specialist and discount shops, where an exact product costs least. The model doesn't
> know those shops either: asked, it named chains and shops that don't exist. So its best price came from the big
> chains. A real run also priced another version of the product I named, and its fix (PRICES_VERSION 3) wrote that
> case's version words into the prompts: the kind of fix `main`'s cleanup plan (`docs/tasks/cleanup.md`) stops.
>
> How it should work if it comes back (2026-12-05):
>
> 1. **The product, confirmed.** It says which product it understood (its full name, its version, its size), and
>    asks me only when my words could mean more than one.
> 2. **The shops first.** The first searches look for shops, not for the product: the best sites in my country for
>    this kind of product, the specialists and the discount shops as well as the big chains. The shops come from the
>    results' pages, never from the model's memory.
> 3. **Then the product on each shop.** One `site:` search per shop (in the 2026-12-04 test it found a shop's product
>    pages at once), and the reader takes each page's own price.
> 4. **Then the comparison,** as before: the offers, the best price and the notes.
>
> One limit stays: a shop that turns the reader away (one of the two discount shops tried answered 403) stays a
> link. Built again under the cleanup's rules: no product or shop named in a prompt, and a few varied cases chosen
> before building, run live.
>
> To bring it back: `main` kept its table (`prices`, migration 035) and its rows, the record of its model calls and
> Ask's threads on its results, so a return needs no migration. The list engine (`src/shared/kinds.ts`,
> `web/src/ui/kind-list.tsx`) and the violet tone are here too.

My personal app: one Node process on my computer, opened on my phone and on the computer over my private network.
It replaces my local AI setup one part at a time, starting with **Notes**: a document from my folders or an upload,
my notes on its words, and the changes the computer's own model proposes — every change shown, placed by code and
saved only when I say so. Nothing leaves the computer.

**Status:** every planned version is built and carries the old setup's own pages forward — Notes (opens on its last document, takes a PDF's text, keeps every version; Ask proposes notes on it), Searches (job and deal hunts with the old hunt page's cards, the whole listing, local deep checks, jobs open only elsewhere set aside, and Ask: find through the hunt in words, a stage, a deep check or an application on one tap), Applications (the queue, which starts by itself once nothing else is at work, the numbers and every attempt), Learn (the old method with the guides' topics and diagrams, Listen in the computer's own voice, Ask: a kept conversation with the model on every lesson, and Update: what changed on the web, proposed with its sources, approved or discarded, every earlier version kept), Interview prep with its helper, Tasks (Ask adds, changes and closes them on a tap), Live (the header's dot, an application's steps), Cost, the morning brief, Chat (the agent's chats in kestrel's look), Research (answers from the web, written like a lesson), Prices (the best price for what I want: the shops' own prices, read from their pages and compared by the model, with its notes and Ask), Quiz (questions from the lessons, marked and explained by the model, kept so a started quiz continues, with Ask on every question) and Writing (a cover letter, a form's answer or any text, written and checked the way an application does it), with a dock at a computer's right edge. The old setup retires by the map in [docs/retirement.md](docs/retirement.md).

## Run it

```
npm ci
node --run check                    # style, types, tests, boundaries, and the eval on a stand-in model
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
- **The eval**: labelled, made-up cases written before the feature, run on a stand-in model inside every check, and
  run live on both local models before first use (`docs/eval/`).

- What it is, and v0.1's acceptance criteria: [docs/PLAN.md](docs/PLAN.md)
- Why it is built this way: [docs/decisions.md](docs/decisions.md)
- The runbook, step by step: [docs/tasks/kestrel-execution-plan.html](docs/tasks/kestrel-execution-plan.html)
- How it is built and reviewed: [docs/process.md](docs/process.md)
- Rules for the agents that work here: [AGENTS.md](AGENTS.md)

Privacy: the repo holds code and made-up data only. My personal data is stored on the computer, in a folder outside
the repo; the phone keeps only what it last showed, for reading while the computer sleeps. The app's AI runs on the
computer's own models.
