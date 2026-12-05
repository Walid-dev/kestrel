# kestrel: rules for the agents that work here

kestrel is my personal app: one Node process on my computer, which I open on my phone and on the computer over
Tailscale.
`docs/PLAN.md` says what it is and `docs/decisions.md` why it is built this way. The first build's runbook, kept for
the record, is `docs/archive/kestrel-execution-plan.html`.

## How we work

- Work starts from a plan I approved: a short plan for anything new, with its steps. Each step is one commit, with a
  check that can fail.
- Before the commit, say in plain words what the step is for, what changed, and the check's last lines. Write it for
  someone who has never programmed, and explain each technical word the first time it appears.
- Then wait for my GO. On GO: commit, push, then deploy. Never commit or push without it, and never use
  `--no-verify`. One GO can cover several steps, each in its own commit.
- A second model reviews a new app's plan, and the app before it merges.
- Anything the plan didn't foresee: stop and ask. A decision goes to `docs/decisions.md`.
- Push main and the branches that keep a removed app (`shopping`, `prices`, `practice`): the `old/*` branches never
  leave this computer.

## How we build

1. **The cause first.** Before a fix, name its cause: the data, the search, the model's skill or the code. When the
   cause is the model's skill or missing data, a rule won't fix it: change the design, or remove the feature.
2. **No real case in code or prompts.** No product, shop, document or person as an example. A rule is about a kind
   of thing, worded for every case.
3. **A test guards a behaviour I would notice,** and is named for that behaviour. A fix adds a test only when it
   protects such a behaviour, never one that replays an incident.
4. **Evals measure; they don't chase.** Each AI feature gets a few varied cases, chosen before it is built, run live
   when its model or prompt changes. A failure in real use never becomes a case built like it.
5. **An app that misses its goal is removed** to its own branch, with a README, not patched. Its data stays.
6. **Finish before adding.** No new app while another is half moved.
7. **The decision log keeps decisions:** what was decided and why, in a few lines. A rule's wording lives in the
   code.

## Commands

- `node --run check`: lint, types, tests, the boundaries and the design check. An eval runs live only, on its own:
  `node evals/<name>/run.ts --live`. `node --run dev`: its own port, 8791, and a folder of made-up data.
- `node --run build`, and `node --run deploy` (committed code only: it builds, installs the service and waits for
  health).

## Commit messages

Conventional Commits: `<type>(<scope>): <what changed>`. Types: feat, fix, test, refactor, docs, build, chore. Scopes:
repo, plan, platform, guard, db, web, ops, notes, ai, eval, review.

## Layout and boundaries

- `src/server/` the routes; `src/domain/` each app's rules; `src/db/` the database and its migrations; `src/ai/`
  model calls and prompts; `src/platform/` the data folder, settings and secrets; `src/shared/` the zod shapes the
  phone app shares; `web/` the phone app; `evals/` the evals; `scripts/` the guard, deploy, the launchd template, the
  model probe and the made-up data for development; `.githooks/` the git hooks; `docs/`.
- Only `src/domain/` writes to the database; `src/server/main.ts` opens it and passes it in. `src/ai/` never imports
  `src/db/` or `src/domain/`. `web/` never imports server code, only `src/shared/`. `scripts/boundaries.ts`, inside the check, enforces these; step 3 proved a
  forbidden import fails.

## Code rules

- TypeScript that Node can run by stripping the types: local imports end in `.ts`, types come in with
  `import type`, and there is no enum, namespace, parameter property or decorator.
- zod checks every input: request bodies, command-line arguments, model answers, files read from disk, settings.
- A model call never throws. It returns a result or a failure with its reason, and records the model, the prompt
  version, the time and the token counts, never the words. Tests use a stand-in model.
- Dependencies are passed in (the database, the model client, the clock), so tests need no mocking tricks.
- Tests use an in-memory database built from the real migrations, and made-up data only.
- An applied migration is never edited: a fix is a new numbered migration.
- A new package only with my yes, and with what it costs (packages, MB).
- Comments say why, in plain words.

## Privacy

- Personal data lives only in the data folder, `~/Library/Application Support/kestrel/`, and only the deployed app
  uses it. The builder and the reviewer work on the repo only: they never open the data folder, my private files, the
  deployed app (its Tailscale address or port 8790) or its API. Every run they start (the dev server, tests, evals,
  screen checks) uses a folder of made-up data.
- Nothing personal in a committed file: no names, email addresses, phone numbers, employers, job-search details,
  home paths with a user name (write `~`), device or network names. Tests and evals use made-up data.
- Logs hold no personal data: ids, counts, durations and kinds of error, never a file name, a path or the words of a
  document, a note or a model's answer.
- Never read or print a secret. Secrets are in the Keychain, read by one module.
- The git hooks run the guard on every commit and push (it is the first build step, so nothing lands unguarded). It
  refuses the structured details by pattern: keys, email addresses, phone numbers, home paths, this computer's user
  and host names. Free-form details (an employer, a search's words) have no pattern: keeping them out is this rule
  and the reviews. If the guard refuses, fix the cause; never go around it.

## Models

- The app's AI runs on the computer's own models (served locally: Qwen for careful work, Ornith for fast work),
  through the setup's model queue. Only picked models run: a pick must be one the loopback door offers (the Models screen checks), and the door's address must stay on this computer. A cloud model only for a
  feature where I pick it, and that feature says on screen what it sends; Notes never uses one.

## Docs

- Plain words first, technical detail after. Explain a term where it first appears.
- First person ("my phone", "ask me") or neutral wording: never "he", "him", "his" or "the owner". No other project of
  mine is named.
- Diagrams drawn by hand, as SVG.
- In the same step, update every doc that mentions what changed.
