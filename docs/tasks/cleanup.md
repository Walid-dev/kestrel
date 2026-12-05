# Cleanup — the plan

**Status: done 2026-12-05, steps 1 to 6 and every question. Step 7, the half-moved apps, comes next: one at a time,
each with a short plan.**
A review of all of kestrel: what it found, how we build from now on, and the steps to clean it.

## Why

kestrel grew fast: 15 apps in 19 days, 365 commits, 135 of them fixes. Too many fixes answered one failure with one
more rule, one more test and one more eval case shaped like that failure. The next case fails another way, and the
loop starts again. It has no end.

Prices shows it best. A real run priced a cheaper version of the product I named. The fix wrote that product's version
words into the prompts as examples and added a made-up case built the same way. The made-up case passes, but nothing
shows that a product of another kind would. The real problem was elsewhere: the search never shows the discount shops
where the product costs least. So Prices can't meet its goal, whatever its prompts say.

## At the review (2026-12-04), in numbers

|          | At the review                                                               |
| -------- | --------------------------------------------------------------------------- |
| Code     | 40,000 lines; the stylesheet alone 5,900                                    |
| Tests    | 10,600 lines in 74 files, about 370 tests                                   |
| Evals    | 7, each run inside the check against a stand-in model                       |
| Docs     | 458 KB: the decision log 145 KB (173 entries), an unbuilt plan 81 KB        |
| Branches | clean: main, `shopping`, and the two `old/*` that never leave this computer |

## What the review found

### 1. Rules written for one case

- **Prices.** Its prompts name the version words of one failure (Parfum, EDP, Elixir, Intense; Pro, Pro Max). Its
  number check grew a rule after each live run: a budget written bare, a gap between two sizes, each currency's
  prefixes, "$16 over your $90".
- **Notes' PDF reading.** It joins a PDF's wrapped lines (general), with guards tuned to one CV: a role's dates, a
  contact line, "iOS" starting a line.
- **Elsewhere, general.** The prompts of News, Research, Learn, Quiz, Writing, Notes and Ask state rules about kinds
  of things, not about one case. The few patches there are worded for every case.

### 2. Tests and evals built around one incident

- 32 tests carry an incident in their names (a bug, a review finding, a live run). Most guard a real behaviour, such
  as "no job gets two applications". A few only replay one case's numbers.
- Every eval runs inside the check against a stand-in model. The stand-in replays an answer written by hand for each
  case. That tests the scorer, not the model, and every new case needs one more hand-written answer. Only a live run
  measures the model. Prices' live runs were two to six, on a case shaped after the failure.

### 3. Apps that are half moved

Searches, Applications, Writing and part of Live still run through the old setup:

- kestrel has no collectors of its own: a mirror copies the old database in after each round;
- Search now starts the old engine;
- the old runner sends kestrel's applications;
- Writing reads the old applications folder and runs its tools.

That is about 2,000 lines of import and sync code. Every sync edge case became a rule and a test (a ghosted job, a
mark made on one side, a delete on the other). Tasks exists twice: the agents still post to the old Hub's list.

### 4. Leftovers

- One-time imports that are done: Learn's, Tasks', and the old search specs' converter.
- The list engine built for Shopping: only Prices used it, and the homes hunt was never built. It went with Prices.
- The homes plan: 889 lines for an app that was never built.
- A real product from my own hunt, named in a code comment.
- Stale docs: the v0.1 runbook and its review rounds, and AGENTS.md's step-and-gate rules, which the work no longer
  follows. One status line still says "waiting for its review" after its merge.

### 5. Overlaps

- Learn has Practice (I grade myself) and Quiz (the model grades me): two ways to drill the same lessons.

### 6. What is sound

One process, one database, zod at every edge, model calls that never throw, the privacy guard, the boundaries between
the layers, one web reader shared by every app, and one design system. There is little dead code (one unused type).
The cleanup keeps all of that.

## Each app

| App                      | On its own?                     | My read                                                       | Proposal                    |
| ------------------------ | ------------------------------- | ------------------------------------------------------------- | --------------------------- |
| Home                     | yes                             | the start page                                                | keep                        |
| Notes                    | yes                             | works; its PDF guards are tuned to one CV                     | keep, drop those guards     |
| Learn and Interview prep | yes                             | works; the helper's ear last failed to load in oMLX           | keep; check the ear by hand |
| Quiz                     | yes                             | overlaps with Practice                                        | question 3                  |
| News                     | yes                             | general rules; the most tested AI app                         | keep                        |
| Research                 | yes                             | works                                                         | keep                        |
| Ask                      | yes                             | works, on every page                                          | keep                        |
| Tasks                    | yes, but agents use the old one | two lists                                                     | question 4                  |
| Models and Cost          | yes                             | work                                                          | keep                        |
| Chat                     | opens dsh's page                | a door                                                        | keep                        |
| Searches                 | no: the old engine              | half moved                                                    | question 2                  |
| Applications             | no: the old runner              | half moved                                                    | question 2                  |
| Writing                  | no: the old folder and tools    | half moved                                                    | question 2                  |
| Live                     | partly: the old Live            | half moved                                                    | question 2                  |
| Prices                   | yes                             | misses its goal: no discount shops, and a version taken wrong | removed 2026-12-05          |

## How we build from now on

These rules replaced AGENTS.md's step-and-gate section on 2026-12-05.

1. **The cause first.** Before a fix, name its cause: the data, the search, the model's skill or the code. When the
   cause is the model's skill or missing data, a rule won't fix it: change the design, or remove the feature.
2. **No real case in code or prompts.** No product, shop, document or person as an example. A rule is about a kind
   of thing, worded for every case.
3. **A test guards a behaviour I would notice,** and is named for that behaviour. A fix adds a test only when it
   protects such a behaviour, never one that replays an incident.
4. **Evals measure; they don't chase.** Each AI feature gets a few varied cases, chosen before it is built, run live
   when its model or prompt changes. A failure in real use never becomes a case built like it.
5. **An app that misses its goal is removed** to its own branch, not patched.
6. **Finish before adding.** No new app while another is half moved.
7. **The decision log keeps decisions:** what was decided and why, in a few lines. A rule's wording lives in the
   code.

## The steps

Each step is one commit: the check passes, I give the GO, then it deploys.

1. **Prices off main. Done 2026-12-05.** It is on the branch `prices`, whose README says what it holds, why it was
   removed, how to bring it back, and the design for a comeback: the shops first, then the product on each. The list
   engine went with it, and the violet. Its table, its rows, the record of its model calls and Ask's threads stay in
   the database: nothing deleted.
2. **Evals out of the check. Done 2026-12-05.** The check runs lint, types, tests, the boundaries and the design check. The evals stay
   as live runs, and the hand-written answers for the stand-in go.
3. **Tests by rule 3. Done 2026-12-05:** 332 tests before, 329 after. 33 lost an incident's tag from their names
   (each guards a behaviour, now named for it alone), and the 3 that replayed one-time migrations (025, 034, 036)
   went. The pairs that looked alike test different layers or moments, so they stay. Practice's two tests and the
   Learn import's go with their code. File by file: a test that replays one incident goes; a test of a behaviour stays, under that
   behaviour's name; two that check the same thing become one. The commit gives the counts before and after.
4. **Rules tuned to one case. Done 2026-12-05.** Notes' PDF reading keeps its bullets and wrapped lines and drops the CV's guards.
   The real product in the comment becomes a made-up one.
5. **Leftovers. Done 2026-12-05;** the tasks import stays until its final run, the search import until the search
   cutover. The done imports and the converter go (git history keeps them). The v0.1 runbook, its review
   rounds and the homes plan move to `docs/archive/`. Every status line says what is true.
6. **AGENTS.md and the plan. Done 2026-12-05;** `docs/process.md`, the first build's loop, moved to the archive. The rules above replace the step-and-gate section. PLAN.md says what kestrel is after
   the cleanup. The decision log stays as it is and grows by rule 7 only.
7. **The half-moved apps,** after the cleanup: one at a time, each with a short plan for my GO, before any new app.

## What I decide

1. **Prices:** removed (2026-12-05).
2. **The half-moved apps.** Their screens are kestrel's, but the old setup still does their work. Its hunt tool
   collects the jobs and the deals on its own timer, and kestrel copies the finds in (the mirror); Search now on
   those hunts asks the old setup to search. The old runner sends the applications kestrel queues. Writing writes
   with the old application folder's files and tools. Live shows the old setup's searches and the agent's chats. If
   the old setup stopped, these four would stop. The choices:
   - (a) kestrel takes them over (v1.0, a big build);
   - (b) the old setup keeps them, and kestrel drops its copies;
   - (c) they stay as they are during the cleanup.

   Decided 2026-12-05: (c), then (a). They work today, and moving them is building, not cleaning. Right after the cleanup,
   one at a time, each with a short plan, before any new app (rule 6).
3. **Practice or Quiz.** Practice walks through the lessons due for review: a lesson's question, my answer in my
   head, the real one, then Knew it or Again, which sets when the lesson comes back (1, 1, 3, 7, 16, then 35 days).
   Quiz asks questions from the lessons; I answer in my words, and the model marks and explains. Quiz puts the missed
   and due lessons first, but its marks don't move a lesson's next review.

   Decided and done 2026-12-05: Quiz stays, Practice is on its branch. A Quiz mark then moves the lesson's next review (right counts
   as Knew it, anything else as Again), and Home's Lessons due opens Quiz. A lesson's own Knew it and Again stay.
4. **Tasks.** There are two lists. The agents' instructions still send their tasks to the old Hub's list. kestrel's
   list carried the old one over once (45 tasks) and has its own commands for agents (task-add, task-close, and the
   rest), but no agent uses them yet. A task an agent adds today lands in the old list only.

   Decided and done 2026-12-05: one list, kestrel's. The agents' instructions point to kestrel's commands; the tasks added to the old
   list since the carry come over once (the import updates by id, never doubles); the old Hub's Tasks stops after
   two quiet weeks, as the retirement map says.
