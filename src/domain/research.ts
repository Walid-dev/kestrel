// Research: I ask anything, the local model searches the web through the model door's own tools and writes the answer
// as a lesson, kept. Quick: one search, three pages read. Deep: the model plans three or four more searches, six pages
// read. First, if it needs to, it asks me up to three questions. It writes for me: what I keep in About me and the files
// in the context folder (both in the data folder, both read only on this computer, never put into a search). One at a
// time, like the model itself; Live follows each step, and a restart marks an unfinished one failed.
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { callModel, failureWords } from "../ai/client.ts";
import { askPrompt, type Level, planPrompt, RESEARCH_VERSION, reportPrompt, SYSTEM } from "../ai/research/prompt.ts";
import { Plan, Questions, ResearchReport } from "../ai/research/shape.ts";
import { fetchPage, searchWeb } from "../ai/web.ts";
import { begin } from "../platform/activity.ts";
import type { Settings } from "../platform/config.ts";
import { aboutFile, dataDir } from "../platform/paths.ts";
import { STOPPED } from "../shared/stopped.ts";
import { recordCall } from "./calls.ts";
import { modelFor } from "./models.ts";
import { Refused } from "./notes/documents.ts";
import { gatherPages } from "./web-pages.ts";

export const LEVELS: Record<Level, { pages: number; chars: number; perSearch: number; maxTokens: number }> = {
  // the room for thinking and the answer together: a model that runs out while thinking answers nothing
  quick: { pages: 3, chars: 5000, perSearch: 6, maxTokens: 6000 },
  deep: { pages: 6, chars: 4000, perSearch: 4, maxTokens: 10_000 },
};

export type Ref = { n: number; title: string; url: string };
export type Kept = ResearchReport & { refs: Ref[]; read: number[]; model: string };
export type ResearchRow = {
  id: string;
  question: string;
  level: Level;
  state: "running" | "done" | "failed";
  step: string;
  started: string;
  finished: string | null;
  report: Kept | null;
  error: string;
  answers: string;
};

let busy = false;

// what Research knows about me: About me (one file I edit here) and the files I put in the context folder
const home = () => join(dataDir(), "research");
const CONTEXT_CHARS = 12_000;
export function researchContext(): { about: string; files: { name: string; chars: number }[] } {
  const about = existsSync(aboutFile()) ? readFileSync(aboutFile(), "utf8") : "";
  const dir = join(home(), "context");
  const files = existsSync(dir)
    ? readdirSync(dir)
        .filter((n) => /\.(md|txt)$/i.test(n))
        .sort()
        .slice(0, 20)
        .map((name) => ({ name, chars: readFileSync(join(dir, name), "utf8").length }))
    : [];
  return { about, files };
}
export function saveAbout(text: string): void {
  if (text.length > 20_000) throw new Refused("About me holds 20,000 characters at most");
  mkdirSync(home(), { recursive: true });
  const file = aboutFile();
  writeFileSync(`${file}.tmp`, text);
  renameSync(`${file}.tmp`, file);
}
// About me opens in Notes, made first (with only its title) when it isn't there yet
export function makeAbout(): string {
  if (!existsSync(aboutFile())) saveAbout("# About me\n");
  return aboutFile();
}
// About me, then each context file under its name, cut to fit
export function contextText(): string {
  const { about, files } = researchContext();
  const parts = [about.trim()];
  for (const f of files) parts.push(`(${f.name})\n${readFileSync(join(home(), "context", f.name), "utf8").trim()}`);
  return parts.filter(Boolean).join("\n\n").slice(0, CONTEXT_CHARS);
}

// before the research: up to three questions about me, when the answer depends on them; none when it doesn't. They
// run on the research's model, the careful one by default: 6000 tokens leave its thinking room, as Ask's do
export async function askFirst(db: DatabaseSync, settings: Settings, question: string): Promise<string[]> {
  const q = question.trim();
  if (!q) throw new Refused("ask something");
  const model = modelFor(db, settings, "research-ask");
  const effective = { ...settings.models, careful: model, fast: model };
  const got = await callModel(
    effective,
    { model, system: SYSTEM, prompt: askPrompt(q, contextText()), maxTokens: 6000, thinking: true },
    Questions,
  );
  recordCall(db, `research-ask:v${RESEARCH_VERSION}`, got);
  if (!got.ok) return []; // no questions this time: the research goes on without them
  return got.value.questions
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 3);
}

// the hits of every search, each link once, in the order found (the shared gathering's, web-pages.ts)
export { mergeHits } from "./web-pages.ts";

// my answers to its questions, as the prompts read them
export const answersText = (answers: { q: string; a: string }[] = []) =>
  answers
    .filter((x) => x.a.trim())
    .map((x) => `${x.q.trim()} ${x.a.trim()}`)
    .join("\n");

export function startResearch(
  db: DatabaseSync,
  settings: Settings,
  input: { question: string; level: Level; answers?: { q: string; a: string }[] },
): string {
  return start(db, settings, input.question, input.level, answersText(input.answers));
}

// the same question asked again, at its depth and with my answers as they were: a new answer, the old one kept
export function againResearch(db: DatabaseSync, settings: Settings, id: string): string {
  const r = getResearch(db, id);
  if (!r) throw new Refused("no such research");
  if (r.state === "running") throw new Refused("it is still running: wait for it to end");
  return start(db, settings, r.question, r.level, r.answers);
}

// the newest answer to each question asked word for word (News' Look deeper asks a story's headline): its id, or null.
// One I stopped doesn't count: its story offers Look deeper again
export function newestAnswers(db: DatabaseSync, questions: string[]): (string | null)[] {
  const newest = db.prepare("SELECT id FROM research WHERE question = ? AND error <> ? ORDER BY started DESC LIMIT 1");
  return questions.map((q) => (newest.get(q.trim(), STOPPED) as { id: string } | undefined)?.id ?? null);
}

function start(db: DatabaseSync, settings: Settings, asked: string, level: Level, answers: string): string {
  const question = asked.trim();
  if (!question) throw new Refused("ask something");
  if (question.length > 1000) throw new Refused("a question of 1,000 characters at most");
  if (busy) throw new Refused("a research is running: one at a time, like the model");
  const id = randomUUID();
  db.prepare(
    "INSERT INTO research (id, question, level, state, step, started, answers) VALUES (?, ?, ?, 'running', ?, ?, ?)",
  ).run(id, question, level, "Starting", new Date().toISOString(), answers);
  busy = true;
  const live = begin("research", `Research: ${question}`.slice(0, 120), `/research?open=${id}`, { id });
  const step = (s: string) => {
    db.prepare("UPDATE research SET step = ? WHERE id = ?").run(s, id);
    live.step(s);
  };
  const finish = (state: "done" | "failed", report: Kept | null, error = "") => {
    // one I stopped keeps no half answer, whatever its last step brought back: it says it was stopped
    const stopped = live.stopped;
    db.prepare("UPDATE research SET state = ?, step = '', finished = ?, report = ?, error = ? WHERE id = ?").run(
      stopped ? "failed" : state,
      new Date().toISOString(),
      report && !stopped ? JSON.stringify(report) : null,
      stopped ? STOPPED : error,
      id,
    );
    live.end(state, error);
  };
  void (async () => {
    try {
      const model = modelFor(db, settings, "research");
      // the door with the research's stop switch: Stop ends its searches, its reads and the model's answer at once
      const door = { ...settings.models, signal: live.signal };
      const effective = { ...door, careful: model, fast: model };
      const plan = LEVELS[level];
      let queries = [question];
      if (level === "deep") {
        step("Planning the searches");
        const got = await callModel(
          effective,
          { model, system: SYSTEM, prompt: planPrompt(question, answers), maxTokens: 800, thinking: false },
          Plan,
        );
        recordCall(db, `research-plan:v${RESEARCH_VERSION}`, got);
        if (got.ok) queries = [question, ...got.value.queries.slice(0, 4)];
      }
      // a few more pages than needed are opened at once; the first that read well, in the order found, are kept
      const { hits, pages } = await gatherPages(queries, {
        search: (q) => searchWeb(door, q),
        read: (h) => fetchPage(door, h.url, plan.chars),
        pages: plan.pages,
        perSearch: plan.perSearch,
        onSearch: (n) => step(n > 1 ? `Searching the web: ${n} searches` : "Searching the web"),
        onRead: (n) => step(`Reading ${n} pages`),
      });
      if (!hits.length)
        return finish("failed", null, "the web search found nothing: is the model door's web search up?");
      if (live.stopped) return finish("failed", null); // stopped while it read: no answer to write
      step("Writing the answer");
      const got = await callModel(
        effective,
        {
          model,
          system: SYSTEM,
          prompt: reportPrompt(question, level, hits, pages, { about: contextText(), answers }),
          maxTokens: plan.maxTokens,
          thinking: true,
        },
        ResearchReport,
      );
      recordCall(db, `research:v${RESEARCH_VERSION}`, got);
      if (!got.ok) return finish("failed", null, failureWords(got.why, "Ask it again"));
      finish("done", {
        ...got.value,
        refs: hits.map((h, i) => ({ n: i + 1, title: h.title, url: h.url })),
        read: pages.map((p) => p.n),
        model,
      });
    } catch (e) {
      finish("failed", null, `the research stopped: ${(e instanceof Error ? e.message : String(e)).slice(0, 120)}`);
    } finally {
      busy = false;
    }
  })();
  return id;
}

const row = (r: Record<string, unknown>): ResearchRow => ({
  id: String(r.id),
  question: String(r.question),
  level: r.level as Level,
  state: r.state as ResearchRow["state"],
  step: String(r.step),
  started: String(r.started),
  finished: r.finished == null ? null : String(r.finished),
  report: r.report ? (JSON.parse(String(r.report)) as Kept) : null,
  error: String(r.error),
  answers: String(r.answers ?? ""),
});

export function listResearch(db: DatabaseSync, limit = 100) {
  return (
    db
      .prepare(
        `SELECT id, question, level, state, step, started, finished, error,
                json_extract(report, '$.title') AS title, json_extract(report, '$.short') AS short
         FROM research ORDER BY started DESC LIMIT ?`,
      )
      .all(limit) as Record<string, unknown>[]
  ).map((r) => ({ ...row({ ...r, report: null }), title: String(r.title ?? ""), short: String(r.short ?? "") }));
}

export function getResearch(db: DatabaseSync, id: string): ResearchRow | null {
  const r = db.prepare("SELECT * FROM research WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return r ? row(r) : null;
}

export function deleteResearch(db: DatabaseSync, id: string): void {
  const r = getResearch(db, id);
  if (!r) throw new Refused("no such research");
  if (r.state === "running") throw new Refused("it is still running: wait for it to end");
  db.prepare("DELETE FROM research WHERE id = ?").run(id);
}

// kestrel restarted while one ran: it can't finish now, so it says so instead of spinning forever
export function sweepResearch(db: DatabaseSync): void {
  db.prepare(
    "UPDATE research SET state = 'failed', step = '', error = 'kestrel restarted while it ran: ask again' WHERE state = 'running'",
  ).run();
}
