# Update this lesson — the build plan

**Status: built and merged** (2026-11-29, a95edac). Its live eval hasn't run: `node evals/learn/run.ts --live` runs
it.

## What it is

A lesson can go out of date: a new version ships, a spec moves, a default changes. "Update this lesson" checks the
web for what changed on the lesson's topic and proposes an updated lesson, each change with the page that says so. I
approve it or discard it. Approve keeps the version it replaces, and any earlier version can come back.

It looks for what is new, not for what agrees with the lesson. A chat once called a lesson on a fast-moving topic up to
date, and found the latest change only after three pushes. So the searches ask for the latest version, what's new, this
year's news and the official docs, and the model lists the newest facts the pages state before it compares them with
the lesson.

## The design

- **Only lessons that teach the field.** My prepared answers (Interview prep) and my own packs (the Personal group)
  hold my own words: they stay off the web, as Ask's free searches do (`isMine`, `src/domain/learn/ask.ts`).
- **The searches, built in code.** Their words come from the lesson's title and its terms (the Words list, a guide's
  entry terms), never from its examples, explanations or anything else: lessons hold personal examples. Code builds
  four queries from those topic words: the latest version this year, what's new, this year's news, the official
  documentation. Code checks each query again before it goes: a word that is neither a topic word nor one of those
  angle words stops it. The prompt alone is not enough.
- **The web: kestrel's own.** The search is the model door's (`webSearch`); a page is read by kestrel's public fetch
  (`fetchPublic`, the public-web guard on every hop), the door's reader when kestrel can't read it. Two hits from each
  search, so every angle gets read; five pages kept, three spare.
- **The model: the careful one,** through kestrel's client (`callModel`), never throwing, each call recorded (the
  model, the prompt version, the time, the tokens). Its use is `learn-update` on the Models page. The prompt sits beside
  the other prompts, in `src/ai/lesson/` (`UPDATE_VERSION`).
- **Changes, placed by code.** The model sees the lesson as numbered lines (`L1`, `L2`…: the lede, Say it, What it
  means, the example, the words, the checks; a guide's lines, entries, callouts and table rows). It answers with
  changes: a line as it should read now, or a new line after a line in a list, each with its reason and the numbers of
  the pages that say so. Code applies them to a copy of the lesson and checks the result with zod (`LessonBody`), so
  the proposal is the same lesson shape. Diagrams, code and terms stay as written (a word line's meaning can change,
  never its term: the next update searches with the terms, so a rename is left out), and a line too long to show whole
  (over 2,000 characters) is never offered, so a change can't keep half of it. A change lands only on a line the
  prompt showed (a long guide's last lines may not fit its room), and whole: words too long for a line are refused,
  never cut. A new line after an analogy is a plain line, and a table row with an empty cell can change too.
- **Sources that were read.** Only the pages kestrel read are numbered. A source that wasn't fetched (a number out of
  range, an address no page had) is dropped; a change left with none is dropped too, and the proposal says how many
  were left out and why. "No change needed" is a real answer: it says what was checked and the newest thing found.
- **Approve, Discard, Restore.** A proposal waits for me (one per lesson). Approve writes the new body only if the
  lesson hasn't changed since the proposal was made, and keeps the body it replaces in `lesson_versions`. Discard
  drops the proposal. Restore puts an earlier version back and keeps the current one as a version too. Migration 032
  adds the two tables.
- **A background job,** as Research's: its row holds its state and step, Live shows each step ("Searching the web",
  "Reading 5 pages", "Comparing with the lesson"), a restart marks a running one failed. One update per lesson at a time.
- **The page.** At the lesson's foot, a quiet "Update this lesson". While it runs, its steps (News' steps). Then the
  proposal in place: what changed, each change's part before and after (the shared diff), the sources as links, the
  exact search words, Approve and Discard. "Earlier versions" folds out under it, each with Restore. A waiting
  proposal shows in the head's line, so a long lesson still says so at its top.

## The steps

1. **The tables and the rules** — migration 032 (`lesson_updates`, `lesson_versions`), the topic words and the queries,
   the numbered lines, applying changes, approve, discard, restore. Check: domain tests on an in-memory database.
2. **The job** — the prompt and its shape, the web, the careful model, the proposal saved, the routes, the sweep on a
   restart, the Models page's use. Check: domain tests with the stand-in model and a made-up web (the proposal saved,
   a source not read dropped, a personal example never in a query) and a route test.
3. **The eval** — made-up cases in `evals/learn/update.json` through the real prompt, client and code: on the stand-in
   inside the check (each case's good answer, then its guard answer, which breaks a rule the code keeps), `--live` on
   the careful model for the record.
4. **The page** — the action, the steps, the proposal, the earlier versions; the diff moves into `web/src/ui/` and
   shows on /design. Check: the design check at zero, both widths in a browser on made-up data.

## The checks

`node --run check`: lint, types, tests (the update's domain and route tests), the boundaries, the design check, and
the evals on the stand-in (the lesson update's cases join `evals/learn/run.ts`). A live run, for the record in
`docs/eval/`, waits for the computer's models: `node evals/learn/run.ts --live` runs the update's cases on the careful
model (and Ask's on the fast one, as before).

The page was checked at a phone's width and a computer's, in both themes, on the dev server with made-up data: the
quiet action, the steps while it works, a proposal, "no change needed", a failure, and the earlier versions after an
approve.

## Out of scope

- Updating my own lessons or my prepared answers.
- Changing a lesson's title, its terms, its diagrams or its code.
- Updating lessons on a timer; each update starts on my tap.
- Editing a lesson by hand.
