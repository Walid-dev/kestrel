// Update this lesson, on an in-memory database with the stand-in model and a made-up web: the proposal is saved with
// its changes placed on the lesson's own shape; a source that wasn't read is dropped, and a change left with none goes;
// a change lands only on a line the model was shown, whole and in its line's form; nothing of a lesson's examples
// reaches a search; Approve keeps the old version and Restore brings it back; my own
// lessons stay off the web; a restart never leaves an update spinning. Made-up lessons and pages only.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { startStandIn } from "../../ai/stand-in.ts";
import type { Hit } from "../../ai/web.ts";
import { migrate } from "../../db/migrate.ts";
import type { Settings } from "../../platform/config.ts";
import { addLesson, addPack, getLesson, LessonBody, setPackGroup } from "./lessons.ts";
import {
  approveUpdate,
  checkQuery,
  discardUpdate,
  getUpdate,
  lessonSlots,
  listVersions,
  placeChanges,
  restoreVersion,
  startUpdate,
  sweepUpdates,
  topicWords,
  type UpdateWeb,
  updateQueries,
} from "./update.ts";

function memory() {
  const db = new DatabaseSync(":memory:");
  migrate(db, ":memory:");
  return db;
}

// a made-up lesson that teaches the field, with a personal example in it, as real lessons have
const BODY = {
  short: "Wrenline lets a model call tools through one small protocol.",
  say: ["Wrenline has two transports: pipe and stream.", "A tool answers with one JSON object."],
  explain: ["The pipe transport runs the tool on the same computer as the model."],
  example: "My cat Pixel naps on the router while my laptop on Rue Imaginaire asks a weather tool.",
  words: [
    { w: "pipe", m: "the transport for a tool on the same computer" },
    { w: "stream", m: "the transport for a tool across the network" },
  ],
  check: [{ q: "Which transports does Wrenline have?", a: "Pipe and stream." }],
};
// L1 the lede, L2 and L3 Say it, L4 What it means, L5 the example, L6 and L7 the words, L8 and L9 the check

const pad = (s: string) => `${s} ${"The release notes list every change in this version, with its date. ".repeat(6)}`;
const PAGES: Record<string, string> = {
  "https://wrenline.example/releases": pad("Wrenline 3.0, released on 2026-10-14, retires the stream transport."),
  "https://news.example/wrenline-3": pad("Wrenline 3.0 is out: the push transport replaces stream."),
};
// the web as a test sees it: every search finds the two pages, and each search's words are kept
function madeUpWeb(asked: string[]): UpdateWeb {
  const hits: Hit[] = Object.keys(PAGES).map((url, i) => ({ title: `Made-up page ${i + 1}`, url, snippet: "" }));
  return {
    search: async (q) => {
      asked.push(q);
      return hits;
    },
    read: async (url) => PAGES[url] ?? "",
  };
}

const GOOD = {
  newest: [{ fact: "Wrenline 3.0 (2026-10-14) retired the stream transport for push", sources: [1, 2] }],
  verdict: "update",
  checked: "Read the release notes and a news story on Wrenline 3.0.",
  changes: [
    {
      line: "L2",
      text: "Wrenline has two transports: pipe and push.",
      why: "Wrenline 3.0 replaced stream with push.",
      sources: [1],
    },
    { line: "L9", text: "Pipe and push.", why: "The check's answer follows the new transport.", sources: [2] },
    {
      after: "L7",
      text: "push: the transport that replaced stream in Wrenline 3.0",
      why: "A word for the new transport.",
      sources: [1],
    },
    // a page that was never read: dropped, and the change with it
    { line: "L4", text: "The pipe transport is gone.", why: "Made up.", sources: [3, "https://unread.example/x"] },
  ],
};

async function setup(answer: unknown = GOOD) {
  const db = memory();
  const standIn = await startStandIn(() => ({ content: JSON.stringify(answer) }));
  const settings = {
    models: { url: standIn.url, careful: "careful-model", fast: "fast-model", contextChars: 200_000 },
  } as Settings;
  const pack = addPack(db, "Made-up tools");
  const lesson = addLesson(db, pack, "Wrenline transports", BODY, 1, "made-up:wrenline/transports");
  const asked: string[] = [];
  const deps = { web: madeUpWeb(asked), gapMs: 0, now: () => new Date("2026-11-29T10:00:00Z") };
  return { db, settings, standIn, pack, lesson, asked, deps };
}

test("the proposal is saved: each change placed on the lesson's own shape, tied to a page read", async () => {
  const { db, settings, standIn, lesson, deps } = await setup();
  const { done } = startUpdate(db, settings, lesson.id, deps);
  assert.equal(getUpdate(db, lesson.id)?.state, "running");
  await done;
  await standIn.close();
  const u = getUpdate(db, lesson.id);
  assert.equal(u?.state, "ready");
  const p = u?.proposal;
  assert.equal(p?.verdict, "update");
  assert.deepEqual(
    p?.changes.map((c) => [c.line, c.label, c.kind, c.after, c.sources]),
    [
      ["L2", "Say it", "changed", "Wrenline has two transports: pipe and push.", [1]],
      ["L9", "Check: the answer", "changed", "Pipe and push.", [2]],
      ["L7", "Words", "added", "push: the transport that replaced stream in Wrenline 3.0", [1]],
    ],
  );
  assert.deepEqual(p?.leftOut, ["a change with no page it read behind it"]);
  assert.deepEqual(
    p?.sources.map((s) => [s.n, s.url]),
    [
      [1, "https://wrenline.example/releases"],
      [2, "https://news.example/wrenline-3"],
    ],
  );
  // the new body waits with the proposal, the lesson's shape again; the lesson itself is untouched until Approve
  const row = db.prepare("SELECT proposal FROM lesson_updates WHERE lesson = ?").get(lesson.id) as { proposal: string };
  const body = LessonBody.parse(JSON.parse(row.proposal).body);
  assert.equal(body.say[0], "Wrenline has two transports: pipe and push.");
  assert.deepEqual(
    body.words.map((w) => w.w),
    ["pipe", "stream", "push"],
  );
  assert.equal(body.example, BODY.example); // its example kept
  assert.equal(getLesson(db, lesson.id)?.body.say[0], BODY.say[0]);
  // the call is on record, on the careful model, with no words
  const call = db.prepare("SELECT model, purpose, outcome FROM model_calls").get() as Record<string, string>;
  assert.deepEqual({ ...call }, { model: "careful-model", purpose: "learn-update:v2", outcome: "ok" });
});

test("a source that wasn't read is dropped; a change left with none, that doesn't fit its line or renames a term, is left out", () => {
  const pages = [{ n: 1, title: "Made-up notes", url: "https://wrenline.example/releases/" }];
  const placed = placeChanges(
    LessonBody.parse(BODY),
    [
      { line: "L1", text: "Wrenline 3.0 lets a model call tools.", why: "A new version.", sources: [1, 7] },
      { line: "L3", text: "A tool answers with JSON.", why: "Made up.", sources: ["https://unread.example/x"] },
      // the page read, by its address (its trailing slash aside)
      {
        line: "L4",
        text: "The pipe transport runs the tool locally.",
        why: "Docs.",
        sources: ["wrenline.example/releases"],
      },
      { after: "L5", text: "A second example.", why: "The example is one line, not a list.", sources: [1] },
      { line: "L6", text: "pipe without its meaning", why: "No colon.", sources: [1] },
      { line: "L42", text: "A line the lesson doesn't have.", why: "Made up.", sources: [1] },
      { line: "L1", text: "A second take on the lede.", why: "Twice.", sources: [1] },
      // a word's meaning can change; its term stays as written (in the lesson's case), so a rename is left out
      { line: "L6", text: "Pipe: the transport for a tool on one computer", why: "Docs.", sources: [1] },
      { line: "L7", text: "Pixel: the transport across the network", why: "Renamed.", sources: [1] },
    ],
    pages,
  );
  assert.deepEqual(
    placed.changes.map((c) => [c.line, c.sources]),
    [
      ["L1", [1]], // page 7 was never read: dropped from the change
      ["L4", [1]],
      ["L6", [1]],
    ],
  );
  assert.deepEqual(placed.leftOut, [
    "a change with no page it read behind it",
    "a new line after a line that isn't in a list",
    "a change that doesn't fit its line (a word without its meaning, a table row with the wrong number of cells, words too long for a line)",
    "a change for a line the lesson doesn't have",
    "a second change for the same line",
    "a change that renames a term (a term stays as written; its meaning can change)",
  ]);
  assert.equal(placed.body.short, "Wrenline 3.0 lets a model call tools.");
  assert.equal(placed.body.say[1], BODY.say[1]); // its source was never read: the line stays
  assert.equal(placed.body.explain[0], "The pipe transport runs the tool locally.");
  assert.deepEqual(placed.body.words, [
    { w: "pipe", m: "the transport for a tool on one computer" },
    BODY.words[1], // the next update searches with its terms: none renamed
  ]);
  assert.equal(placed.changes[2].after, "pipe: the transport for a tool on one computer"); // shown as it will be kept
});

test("a change lands only on a line the prompt showed, whole, in its line's own form", () => {
  const pages = [{ n: 1, title: "Made-up notes", url: "https://wrenline.example/releases" }];
  // twelve long lines: the prompt's room ends before the last of them, which the model never sees
  const long = LessonBody.parse({
    short: "Wrenline in short.",
    say: Array.from({ length: 12 }, (_, i) => `${"word ".repeat(300)}${i}`),
  });
  const hidden = lessonSlots(long).at(-1)?.id ?? "";
  const blind = placeChanges(long, [{ line: hidden, text: "Written blind.", why: "Made up.", sources: [1] }], pages);
  assert.deepEqual(blind.leftOut, ["a change for a line it wasn't shown (the lesson is too long to show whole)"]);
  assert.deepEqual(blind.body, long);

  const guide = LessonBody.parse({
    short: "Wrenline in short.",
    blocks: [
      { type: "lines", lines: ["Wrenline calls tools.", { like: "Like a plug that fits every tool." }] },
      { type: "table", head: ["Version", "Note", "Transports"], rows: [["2.0", "", "pipe, stream"]] },
    ],
  });
  // L1 the lede, L2 the line, L3 the analogy, L4 the table's row, shown as "2.0 | | pipe, stream"
  const placed = placeChanges(
    guide,
    [
      { after: "L3", text: "Wrenline 3.0 adds push.", why: "3.0 shipped.", sources: [1] },
      { line: "L4", text: "2.0 | | pipe, push", why: "3.0 retired stream.", sources: [1] },
      { line: "L2", text: "Wrenline calls tools.", why: "The line as it is.", sources: [] },
      { line: "L1", text: "word ".repeat(450), why: "Too long for a line.", sources: [1] },
    ],
    pages,
  );
  assert.deepEqual(placed.body.blocks[0].lines, [
    "Wrenline calls tools.",
    { like: "Like a plug that fits every tool." },
    "Wrenline 3.0 adds push.", // a plain line: a fact from the web is no analogy
  ]);
  assert.deepEqual(placed.body.blocks[1].rows, [["2.0", "", "pipe, push"]]); // its empty cell kept
  // the line as it is changes nothing and isn't left out; words too long for a line are refused, never cut
  assert.deepEqual(placed.leftOut, [
    "a change that doesn't fit its line (a word without its meaning, a table row with the wrong number of cells, words too long for a line)",
  ]);
  assert.equal(placed.body.short, "Wrenline in short.");
});

test("nothing of a lesson's examples reaches a search: the words come from its title and terms, checked in code", async () => {
  const { db, settings, standIn, lesson, asked, deps } = await setup();
  await startUpdate(db, settings, lesson.id, deps).done;
  await standIn.close();
  assert.equal(asked.length, 4);
  const personal = ["pixel", "cat", "router", "laptop", "rue", "imaginaire", "weather", "computer", "json"];
  for (const q of asked) for (const w of personal) assert.ok(!q.toLowerCase().includes(w), `"${w}" went into: ${q}`);
  assert.deepEqual(topicWords(lesson), ["Wrenline", "transports", "pipe", "stream"]);
  assert.deepEqual(updateQueries(["Wrenline", "transports"], 2026), [
    "Wrenline transports latest version 2026",
    "Wrenline transports what's new",
    "Wrenline transports news 2026",
    "Wrenline transports official documentation",
  ]);
  // a query with any other word in it never goes, whatever built it
  assert.equal(checkQuery("Wrenline transports Pixel", ["Wrenline", "transports"], 2026), null);
  assert.equal(checkQuery("Wrenline what's new", ["Wrenline"], 2026), "Wrenline what's new");
});

test("Approve keeps the old version; Restore brings it back and keeps the current one; Discard drops a proposal", async () => {
  const { db, settings, standIn, lesson, deps } = await setup();
  await startUpdate(db, settings, lesson.id, deps).done;
  // a proposal waits: a second update is refused until it is approved or discarded
  assert.throws(() => startUpdate(db, settings, lesson.id, deps), /approve it or discard it first/);
  const approved = approveUpdate(db, lesson.id);
  assert.equal(approved.body.say[0], "Wrenline has two transports: pipe and push.");
  assert.equal(getLesson(db, lesson.id)?.body.check[0].a, "Pipe and push.");
  assert.equal(getUpdate(db, lesson.id), null);
  const kept = listVersions(db, lesson.id);
  assert.deepEqual(
    kept.map((v) => [v.reason, v.short]),
    [["update", BODY.short]],
  );
  assert.match(kept[0].note, /replaced stream with push/);
  // Restore: the old body back, the updated one kept as a version too
  restoreVersion(db, lesson.id, kept[0].id);
  assert.equal(getLesson(db, lesson.id)?.body.say[0], BODY.say[0]);
  assert.deepEqual(
    listVersions(db, lesson.id).map((v) => v.reason),
    ["restore", "update"],
  );
  // a proposal made from a lesson that changed since is never written over it; Discard drops it
  await startUpdate(db, settings, lesson.id, deps).done;
  await standIn.close();
  db.prepare("UPDATE lessons SET body = ? WHERE id = ?").run(JSON.stringify({ ...BODY, short: "Changed." }), lesson.id);
  assert.throws(() => approveUpdate(db, lesson.id), /changed since this update was made/);
  discardUpdate(db, lesson.id);
  assert.equal(getUpdate(db, lesson.id), null);
  assert.equal(getLesson(db, lesson.id)?.body.short, "Changed.");
});

test("no change needed is an answer: it says what was checked, and there is nothing to approve", async () => {
  const { db, settings, standIn, lesson, deps } = await setup({
    newest: [{ fact: "Wrenline 3.0 is the latest version", sources: [1] }],
    verdict: "current",
    checked: "The release notes and the news agree with the lesson.",
    changes: [],
  });
  await startUpdate(db, settings, lesson.id, deps).done;
  await standIn.close();
  const p = getUpdate(db, lesson.id)?.proposal;
  assert.equal(p?.verdict, "current");
  assert.equal(p?.checked, "The release notes and the news agree with the lesson.");
  assert.deepEqual(p?.newest, [{ fact: "Wrenline 3.0 is the latest version", sources: [1] }]);
  assert.throws(() => approveUpdate(db, lesson.id), /nothing to approve/);
  // a new update may start over it; with the model gone, it fails in plain words, never with a crash
  await startUpdate(db, settings, lesson.id, deps).done;
  const failed = getUpdate(db, lesson.id);
  assert.equal(failed?.state, "failed");
  assert.equal(failed?.error, "The computer's model isn't answering: is oMLX open?");
});

test("my own lessons stay off the web; a restart marks a running update failed", async () => {
  const { db, settings, standIn, pack, lesson, deps } = await setup();
  await standIn.close();
  const answers = addPack(db, "A made-up interview", "answer-pack");
  const said = addLesson(db, answers, "Why did you pick cedar?", { say: ["Cedar stays light."] });
  assert.throws(() => startUpdate(db, settings, said.id, deps), /a lesson of my own stays off the web/);
  setPackGroup(db, pack, "Personal");
  assert.throws(() => startUpdate(db, settings, lesson.id, deps), /a lesson of my own stays off the web/);
  setPackGroup(db, pack, "");
  db.prepare(
    "INSERT INTO lesson_updates (id, lesson, state, step, started, base) VALUES ('u1', ?, 'running', 'Reading 5 pages', ?, '{}')",
  ).run(lesson.id, new Date().toISOString());
  assert.throws(() => startUpdate(db, settings, lesson.id, deps), /being updated already/);
  sweepUpdates(db);
  const u = getUpdate(db, lesson.id);
  assert.equal(u?.state, "failed");
  assert.match(u?.error ?? "", /restarted while it ran/);
});

test("a guide's lines: a table row keeps its width, an entry's check changes in its entry and for Practice", () => {
  const guide = LessonBody.parse({
    short: "How Wrenline versions are named.",
    blocks: [
      {
        type: "entry",
        term: "Release",
        explain: ["A release ships every spring."],
        check: { q: "When?", a: "Spring." },
      },
      { type: "table", head: ["Version", "Released"], rows: [["2.0", "2025"]] },
      { type: "diagram", diagram: { w: 100, h: 50, nodes: [] } },
    ],
    check: [{ q: "When?", a: "Spring." }],
  });
  assert.deepEqual(
    lessonSlots(guide).map((s) => [s.id, s.label, s.list]),
    [
      ["L1", "The lede", false],
      ["L2", "Release", true],
      ["L3", "Release: check", false],
      ["L4", "Release: check", false],
      ["L5", "Table", true],
    ],
  );
  const pages = [{ n: 1, title: "Made-up notes", url: "https://wrenline.example/releases" }];
  const placed = placeChanges(
    guide,
    [
      { after: "L5", text: "3.0 | 2026", why: "A new version.", sources: [1] },
      { after: "L5", text: "3.0 | 2026 | autumn", why: "Too wide.", sources: [1] },
      { line: "L4", text: "Spring and autumn.", why: "Two releases a year now.", sources: [1] },
    ],
    pages,
  );
  assert.equal(placed.leftOut.length, 1);
  assert.deepEqual(placed.body.blocks[1].rows, [
    ["2.0", "2025"],
    ["3.0", "2026"],
  ]);
  assert.deepEqual(placed.body.blocks[0].check, { q: "When?", a: "Spring and autumn." });
  assert.deepEqual(placed.body.check, [{ q: "When?", a: "Spring and autumn." }]);
  assert.deepEqual(placed.body.blocks[2], guide.blocks[2]); // the diagram as drawn
});
