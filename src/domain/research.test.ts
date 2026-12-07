// Research keeps each link once across searches, numbers its pages so the report can cite them, reads a near-miss
// answer, and a restart never leaves a report spinning. Made-up pages only.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { askPrompt, planPrompt, reportPrompt } from "../ai/research/prompt.ts";
import { ResearchReport } from "../ai/research/shape.ts";
import { startStandIn } from "../ai/stand-in.ts";
import { migrate } from "../db/migrate.ts";
import { stopWork } from "../platform/activity.ts";
import type { Settings } from "../platform/config.ts";
import { dataDir } from "../platform/paths.ts";
import { STOPPED } from "../shared/stopped.ts";
import {
  againResearch,
  answersText,
  contextText,
  deleteResearch,
  getResearch,
  listResearch,
  mergeHits,
  newestAnswers,
  researchContext,
  saveAbout,
  startResearch,
  sweepResearch,
} from "./research.ts";

const hit = (n: number) => ({ title: `Page ${n}`, url: `https://example.com/${n}`, snippet: `About ${n}` });

test("each link once, in the order found, a few from each search", () => {
  const merged = mergeHits(
    [
      [hit(1), hit(2), hit(3)],
      [hit(2), hit(4), hit(5)],
    ],
    2,
  );
  assert.deepEqual(
    merged.map((h) => h.url),
    ["https://example.com/1", "https://example.com/2", "https://example.com/4"],
  );
});

test("the report prompt numbers the pages as the hits are numbered, and asks for the lesson's shape", () => {
  const p = reportPrompt(
    "Why do teapots drip?",
    "quick",
    [hit(1), hit(2)],
    [{ n: 2, title: "Page 2", url: "https://example.com/2", text: "Drips come from the spout's lip." }],
  );
  assert.match(p, /\[1\] Page 1/);
  assert.match(p, /\[2\] Page 2 \(https:\/\/example.com\/2\)\nDrips come/);
  assert.match(p, /"type": "lines"/);
  assert.match(p, /8 to 15 lines/);
});

test("a near-miss answer still lands: a lone string in a list, numbers as text", () => {
  const r = ResearchReport.parse({
    title: "Drips",
    short: "The lip's shape.",
    unsure: "Glaze matters?",
    sources: ["2"],
  });
  assert.deepEqual(r.unsure, ["Glaze matters?"]);
  assert.deepEqual(r.sources, [2]);
  assert.deepEqual(r.blocks, []);
});

test("a report left running by a restart is marked failed; a finished one lists, opens and deletes", () => {
  const base = mkdtempSync(join(tmpdir(), "kestrel-research-"));
  const db = new DatabaseSync(join(base, "t.db"));
  migrate(db, join(base, "t.db"));
  const put = db.prepare(
    "INSERT INTO research (id, question, level, state, step, started, report) VALUES (?, ?, ?, ?, ?, ?, ?)",
  );
  put.run("r1", "Why do teapots drip?", "quick", "running", "Reading", "2026-11-22T10:00:00Z", null);
  const report = {
    title: "Drips",
    short: "The lip.",
    blocks: [],
    words: [],
    unsure: [],
    sources: [1],
    refs: [],
    read: [],
  };
  put.run("r2", "What is a kettle?", "deep", "done", "", "2026-11-22T11:00:00Z", JSON.stringify(report));
  sweepResearch(db);
  assert.equal(getResearch(db, "r1")?.state, "failed");
  assert.match(getResearch(db, "r1")?.error ?? "", /restarted/);
  const list = listResearch(db);
  assert.deepEqual(
    list.map((r) => [r.id, r.title]),
    [
      ["r2", "Drips"],
      ["r1", ""],
    ],
  );
  assert.equal(getResearch(db, "r2")?.report?.short, "The lip.");
  deleteResearch(db, "r2");
  assert.equal(getResearch(db, "r2"), null);
  assert.throws(() => deleteResearch(db, "nope"), /no such research/);
});

test("the newest answer to a question asked word for word; asking one again waits for it, and a gone one can't", () => {
  const base = mkdtempSync(join(tmpdir(), "kestrel-research-"));
  const db = new DatabaseSync(join(base, "t.db"));
  migrate(db, join(base, "t.db"));
  const put = db.prepare(
    "INSERT INTO research (id, question, level, state, step, started) VALUES (?, ?, 'quick', ?, '', ?)",
  );
  put.run("a1", "Why do teapots drip?", "done", "2026-11-22T10:00:00Z");
  put.run("a2", "Why do teapots drip?", "running", "2026-11-22T11:00:00Z");
  assert.deepEqual(newestAnswers(db, ["Why do teapots drip?", " Why do teapots drip? ", "What is a kettle?"]), [
    "a2",
    "a2",
    null,
  ]);
  const settings = {} as Settings; // both refuse before a model is asked
  assert.throws(() => againResearch(db, settings, "a2"), /still running/);
  assert.throws(() => againResearch(db, settings, "nope"), /no such research/);
});

test("what it knows about me: About me and the context files, cut to fit; the searches never see it", () => {
  saveAbout("I am a made-up gardener who grows teapots.");
  mkdirSync(join(dataDir(), "research", "context"), { recursive: true });
  writeFileSync(join(dataDir(), "research", "context", "garden.md"), "The garden is made up too.");
  const ctx = researchContext();
  assert.match(ctx.about, /made-up gardener/);
  assert.ok(ctx.files.some((f) => f.name === "garden.md"));
  const text = contextText();
  assert.match(text, /made-up gardener[\s\S]*\(garden\.md\)\nThe garden is made up too\./);
  // the plan's prompt takes the question and my answers only: nothing kept about me reaches a search
  const plan = planPrompt("Which watering can?", answersText([{ q: "Budget?", a: "Under 20" }]));
  assert.match(plan, /Budget\? Under 20/);
  assert.doesNotMatch(plan, /gardener/);
  // the report and the questions do know me
  assert.match(reportPrompt("Which watering can?", "quick", [], [], { about: text }), /made-up gardener/);
  assert.match(askPrompt("Which watering can?", text), /made-up gardener/);
  assert.match(askPrompt("Which watering can?", ""), /\(nothing yet\)/);
  assert.equal(answersText([{ q: "Budget?", a: "  " }]), "");
});

test("Stop on a research ends it at once, says so, and the next one can start", async () => {
  const base = mkdtempSync(join(tmpdir(), "kestrel-research-"));
  const db = new DatabaseSync(join(base, "t.db"));
  migrate(db, join(base, "t.db"));
  // the stand-in model takes its time over everything: a Stop lands while it plans the searches
  const door = await startStandIn(() => ({ content: '{"queries": ["made-up"]}', delayMs: 3000 }));
  const settings = {
    models: { url: door.url, careful: "careful-model", fast: "fast-model", contextChars: 100_000 },
  } as Settings;
  const tick = () => new Promise((r) => setTimeout(r, 10));
  const question = "Why do made-up teapots drip?";
  try {
    const id = startResearch(db, settings, { question, level: "deep" });
    // the model has the request (it is planning the searches) when Stop comes
    for (let i = 0; i < 100 && door.calls() === 0; i++) await tick();
    assert.equal(getResearch(db, id)?.step, "Planning the searches");
    const pressed = Date.now();
    assert.ok(stopWork(id));
    for (let i = 0; i < 100 && getResearch(db, id)?.state === "running"; i++) await tick();
    const r = getResearch(db, id);
    assert.deepEqual([r?.state, r?.error, r?.report], ["failed", STOPPED, null]);
    assert.ok(Date.now() - pressed < 1000, "it ended with the Stop, not when the model finished");
    for (let i = 0; i < 50 && door.hungUp() === 0; i++) await tick();
    assert.equal(door.hungUp(), 1); // the model was told to stop, not left writing
    assert.equal(door.calls(), 1); // no search after the Stop
    assert.deepEqual(newestAnswers(db, [question]), [null]); // its story offers Look deeper again
    // the next research can start: the stopped one gave its place back
    const next = startResearch(db, settings, { question: "What is a made-up kettle?", level: "deep" });
    assert.ok(stopWork(next));
    for (let i = 0; i < 100 && getResearch(db, next)?.state === "running"; i++) await tick();
  } finally {
    await door.close();
  }
});
