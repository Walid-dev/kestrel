// Update this lesson: kestrel searches the web for what is new on a lesson's topic, the careful model compares the pages
// it read with the lesson, and code places the changes it proposes on a copy of the lesson, each tied to the pages it
// read. I approve the proposal or discard it; Approve keeps the body it replaces, and Restore brings an earlier one back
// (keeping the current one too). A background job, as Research's: its row holds its state and step, Live follows each
// step, a restart marks it failed. One update per lesson, and only on a lesson that teaches the field: my prepared
// answers and my own packs hold my words, and stay off the web.
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { callModel, failureWords } from "../../ai/client.ts";
import { SYSTEM, UPDATE_VERSION, type UpdateLine, updatePrompt } from "../../ai/lesson/prompt.ts";
import { type ProposedChange, UpdateAnswer } from "../../ai/lesson/shape.ts";
import { fetchPage, fetchPublic, type Hit, pageText, searchWeb } from "../../ai/web.ts";
import { tx } from "../../db/db.ts";
import { begin, record } from "../../platform/activity.ts";
import type { Settings } from "../../platform/config.ts";
import { plainWords } from "../../platform/plain.ts";
import type {
  LessonVersion,
  UpdateChange,
  UpdateFact,
  UpdateProposal,
  UpdateSource,
  UpdateView,
} from "../../shared/lesson-update.ts";
import { STOPPED } from "../../shared/stopped.ts";
import { recordCall } from "../calls.ts";
import { modelFor } from "../models.ts";
import { Refused } from "../notes/documents.ts";
import { gatherPages } from "../web-pages.ts";
import { isMine } from "./ask.ts";
import { getLesson, type Lesson, LessonBody } from "./lessons.ts";

const PAGES = 5; // pages kept for the model
const PER_SEARCH = 2; // hits taken from each search, so every angle gets read
const SPARE = 3; // pages opened beyond the need, for the ones that fail
const PAGE_CHARS = 6000; // a page's words, from its top: a changelog and a news page put the newest first
const MAX_TOKENS = 10_000; // the room for thinking and the answer together, as a deep Research
const GAP_MS = 2000; // the door's search drops requests sent faster
const LINE_CHARS = 2000; // a lesson's line is a sentence or two: a longer one is offered whole or not at all
const ALL_LINES_CHARS = 16_000; // a long guide still leaves the pages their room

// ── The searches ─────────────────────────────────────────────────────────────────────────────────────────────────
// Their words come from the lesson's title and its terms, never from its examples or explanations: lessons hold
// personal examples. Code builds every query and checks it again before it goes.

// words that name no topic: a title's question words and fillers, and a page's generic names
const FILLER = new Set(
  (
    "a an the is are was were be been being do does did what why how when where who which whom whose this that these " +
    "those it its of to in on at by for from with without into over under about as and or but not no vs versus you " +
    "your my our their can could should would will may might must s t lesson lessons guide glossary references " +
    "overview introduction intro basics explained works"
  ).split(" "),
);
// a word as a search reads it: letters and digits, with the marks inside a name kept (Node.js, C++, C#, HTTP/2)
const TOKEN = /[\p{L}\p{N}](?:[\p{L}\p{N}+#./-]*[\p{L}\p{N}+#])?/gu;
const tokens = (s: string): string[] =>
  s
    .replaceAll(/`([^`]*)`/g, "$1")
    .replaceAll(/\*\*([^*]*)\*\*/g, "$1")
    .match(TOKEN) ?? [];
// a run of five digits or more is an id or a phone number, never a topic
const named = (w: string) => !FILLER.has(w.toLowerCase()) && !/\d{5,}/.test(w);

// the lesson's terms: its Words, and a guide's entries
const termsOf = (body: LessonBody): string[] => [
  ...body.words.map((w) => w.w),
  ...body.blocks.map((b) => (typeof b.term === "string" ? b.term : "")).filter(Boolean),
];

// the topic: the title's words, then up to three terms that add to them, each whole, eight words at most
export function topicWords(lesson: { title: string; body: LessonBody }, most = 8): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const w of tokens(lesson.title).filter(named)) {
    if (out.length >= most) break;
    if (seen.has(w.toLowerCase())) continue;
    seen.add(w.toLowerCase());
    out.push(w);
  }
  let terms = 0;
  for (const term of termsOf(lesson.body)) {
    if (terms >= 3) break;
    const words = tokens(term).filter((w) => named(w) && !seen.has(w.toLowerCase()));
    if (!words.length || out.length + words.length > most) continue;
    for (const w of words) {
      seen.add(w.toLowerCase());
      out.push(w);
    }
    terms++;
  }
  return out;
}

// the angles that find what is new rather than what agrees with the lesson
const angles = (year: number) => [`latest version ${year}`, "what's new", `news ${year}`, "official documentation"];

// a query goes only when every word in it is a topic word or an angle's: whatever built it, nothing else leaves
export function checkQuery(query: string, topic: string[], year: number): string | null {
  const allowed = new Set([...topic, ...angles(year).flatMap(tokens)].map((w) => w.toLowerCase()));
  const words = tokens(query);
  return words.length > 0 && words.every((w) => allowed.has(w.toLowerCase())) ? query : null;
}

export function updateQueries(topic: string[], year: number): string[] {
  if (!topic.length) return [];
  return angles(year)
    .map((a) => checkQuery(`${topic.join(" ")} ${a}`, topic, year))
    .filter((q): q is string => q !== null);
}

// ── The lesson as numbered lines ─────────────────────────────────────────────────────────────────────────────────
// What the model may change: the words of the lesson, each line by its number. A word line is "term: meaning", a
// table row its cells parted by " | ". Terms, diagrams, code and links stay as written.

type Form = "text" | "like" | "word" | "row";
export type Slot = {
  id: string;
  label: string; // the lesson's part, as the page names it
  list: boolean; // its part is a list: a new line can follow it
  text: string;
  at: (string | number)[]; // where it sits in the body
  form: Form;
  cells?: number; // a table row's width
  term?: string; // a word's term, which stays as written
};

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const obj = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
// a guide's line: a sentence, or an analogy ({ like }); code is not a line to reword
const lineOf = (v: unknown): { text: string; form: Form } | null => {
  if (typeof v === "string") return { text: v, form: "text" };
  const like = obj(v)?.like;
  if (typeof like === "string") return { text: like, form: "like" };
  return null;
};

export function lessonSlots(body: LessonBody): Slot[] {
  const out: Omit<Slot, "id">[] = [];
  const put = (
    label: string,
    at: Slot["at"],
    text: string,
    list: boolean,
    form: Form = "text",
    more: Pick<Slot, "cells" | "term"> = {},
  ) => {
    // a line too long to show whole is never offered: a change to half a line would lose the rest
    if (text.trim() && text.length <= LINE_CHARS) out.push({ label, at, text, list, form, ...more });
  };
  const each = (label: string, at: Slot["at"], v: unknown) => {
    if (Array.isArray(v))
      v.forEach((x, k) => {
        const l = lineOf(x);
        if (l) put(label, [...at, k], l.text, true, l.form);
      });
    else if (typeof v === "string") put(label, at, v, false);
  };
  put("The lede", ["short"], body.short, false);
  each("Say it", ["say"], body.say);
  each("What it means", ["explain"], body.explain);
  put("Example", ["example"], body.example, false);
  body.words.forEach((w, i) => {
    put("Words", ["words", i], `${w.w}: ${w.m}`, true, "word", { term: w.w });
  });
  // a guide's checks are its entries' own (gathered for the quiz): they change in their entry, below
  if (!body.blocks.length)
    body.check.forEach((c, i) => {
      put("Check: the question", ["check", i, "q"], c.q, false);
      put("Check: the answer", ["check", i, "a"], c.a, false);
    });
  body.blocks.forEach((b, j) => {
    const at = ["blocks", j];
    switch (b.type) {
      case "lines":
        each("Text", [...at, "lines"], b.lines);
        break;
      case "subhead":
        put("Heading", [...at, "text"], str(b.text), false);
        break;
      case "callout": {
        const name = str(b.title) || "Callout";
        put(name, [...at, "title"], str(b.title), false);
        each(name, [...at, "text"], b.text);
        break;
      }
      case "entry": {
        const name = str(b.term) || "Entry";
        each(name, [...at, "explain"], b.explain);
        each(`${name}: example`, [...at, "example"], b.example);
        const c = obj(b.check);
        if (c && typeof c.q === "string" && typeof c.a === "string") {
          put(`${name}: check`, [...at, "check", "q"], c.q, false);
          put(`${name}: check`, [...at, "check", "a"], c.a, false);
        }
        break;
      }
      case "table":
        if (Array.isArray(b.rows))
          b.rows.forEach((r, k) => {
            if (Array.isArray(r) && r.length > 1 && r.every((c) => typeof c === "string"))
              put("Table", [...at, "rows", k], r.join(" | "), true, "row", { cells: r.length });
          });
        break;
    }
  });
  return out.map((s, i) => ({ ...s, id: `L${i + 1}` }));
}

// the lines as the prompt shows them, up to their room: a line past it can't be changed this time, and the ids stay
// the ones placeChanges knows (the eval builds its prompts the same way)
export function promptLines(body: LessonBody): UpdateLine[] {
  const lines: UpdateLine[] = [];
  let room = ALL_LINES_CHARS;
  for (const s of lessonSlots(body)) {
    room -= s.text.length;
    if (room < 0) break;
    lines.push({ id: s.id, label: s.label, list: s.list, text: clean(s.text) });
  }
  return lines;
}

// ── Placing the changes ──────────────────────────────────────────────────────────────────────────────────────────

// a cited page among the pages read, by its number or its address; anything else was never fetched, and is dropped
function readSources(cited: (number | string)[], pages: UpdateSource[]): number[] {
  const out = new Set<number>();
  const has = (n: number) => pages.some((p) => p.n === n);
  for (const c of cited) {
    if (typeof c === "number") {
      if (has(c)) out.add(c);
    } else if (!/[./]/.test(c)) {
      for (const m of c.matchAll(/\d+/g)) if (has(Number(m[0]))) out.add(Number(m[0]));
    } else {
      const page = pages.find((p) => address(p.url) === address(c));
      if (page) out.add(page.n);
    }
  }
  return [...out].sort((a, b) => a - b);
}
const address = (u: string): string => {
  try {
    const x = new URL(u.trim());
    return `${x.hostname.replace(/^www\./, "")}${x.pathname.replace(/\/+$/, "")}${x.search}`.toLowerCase();
  } catch {
    return u.trim().toLowerCase();
  }
};
const clean = (s: string, max = LINE_CHARS): string => s.replaceAll(/\s+/g, " ").trim().slice(0, max);

// the value a line takes in the body, in its own form; null when the words don't fit it. Words too long for a line are
// refused, never cut: a cut line would lose its end. A new line after an analogy is a plain line: a fact from the web
// is no analogy
function formed(slot: Slot, text: string, adding: boolean): unknown {
  if (text.length > LINE_CHARS) return null;
  if (slot.form === "like") return adding ? text : { like: text };
  if (slot.form === "word") {
    // in place, a word keeps its term as written (placeChanges leaves a rename out, with its own reason); a new word
    // brings its own
    if (!adding && slot.term !== undefined) {
      const head = `${clean(slot.term)}: `;
      const m = text.startsWith(head) ? text.slice(head.length).trim() : "";
      return m ? { w: slot.term, m } : null;
    }
    const cut = text.indexOf(": ");
    const w = text.slice(0, cut).trim();
    const m = text.slice(cut + 2).trim();
    return cut > 0 && w && m ? { w, m } : null;
  }
  if (slot.form === "row") {
    // the prompt shows an empty cell as " | | " (its spaces collapsed), so a row that doesn't split into its width on
    // " | " is tried again with the spaces around each bar optional
    const strict = text.split(" | ").map((c) => c.trim());
    const loose = text.split(/ ?\| ?/).map((c) => c.trim());
    return strict.length === slot.cells ? strict : loose.length === slot.cells ? loose : null;
  }
  return text;
}

// the container a line sits in, and its key there
function parentOf(body: unknown, at: Slot["at"]): { box: Record<string | number, unknown>; key: string | number } {
  let box = body as Record<string | number, unknown>;
  for (const k of at.slice(0, -1)) box = box[k] as Record<string | number, unknown>;
  return { box, key: at[at.length - 1] };
}

// a guide's checks, gathered from its entries as the import gathers them (the quiz asks them)
function gatheredChecks(blocks: Record<string, unknown>[]): { q: string; a: string }[] {
  return blocks
    .map((b) => obj(b.check))
    .filter((c) => c !== null)
    .map((c) => ({
      q: str(c.q).trim(),
      a: Array.isArray(c.a)
        ? c.a
            .map((x) => lineOf(x)?.text.trim() ?? "")
            .filter(Boolean)
            .join(" ")
        : str(c.a).trim(),
    }))
    .filter((c) => c.q && c.a);
}

const LEFT = {
  source: "a change with no page it read behind it",
  line: "a change for a line the lesson doesn't have",
  unseen: "a change for a line it wasn't shown (the lesson is too long to show whole)",
  list: "a new line after a line that isn't in a list",
  words: "a change with no words",
  term: "a change that renames a term (a term stays as written; its meaning can change)",
  fit: "a change that doesn't fit its line (a word without its meaning, a table row with the wrong number of cells, words too long for a line)",
  twice: "a second change for the same line",
};

// why a change can't be placed, the first reason that holds; "" when it can
function whyLeft(c: {
  sources: number[];
  text: string;
  slot: Slot | undefined;
  unseen: boolean;
  adding: boolean;
  renames: boolean;
  value: unknown;
  twice: boolean;
}): string {
  if (!c.sources.length) return LEFT.source;
  if (!c.text) return LEFT.words;
  if (!c.slot) return c.unseen ? LEFT.unseen : LEFT.line;
  if (c.adding && !c.slot.list) return LEFT.list;
  if (c.renames) return LEFT.term;
  if (c.value === null) return LEFT.fit;
  if (c.twice) return LEFT.twice;
  return "";
}

// the changes on a copy of the body: each must cite a page that was read and name a line the lesson has; the result
// is the lesson's own shape again, checked by zod. What is left out says why, in plain words
export function placeChanges(
  body: LessonBody,
  proposed: ProposedChange[],
  pages: UpdateSource[],
): { body: LessonBody; changes: UpdateChange[]; leftOut: string[] } {
  const slots = lessonSlots(body);
  const byId = new Map(slots.map((s) => [s.id, s]));
  // only the lines the prompt showed: a line past its room was never seen, so a change for it would be written blind
  const shown = new Set(promptLines(body).map((l) => l.id));
  const copy = structuredClone(body);
  const changes: UpdateChange[] = [];
  const leftOut: string[] = [];
  const touched = new Set<string>();
  const adds: { slot: Slot; value: unknown; seq: number }[] = [];
  for (const [seq, p] of proposed.entries()) {
    const sources = readSources(p.sources, pages);
    let text = clean(p.text, Number.POSITIVE_INFINITY); // whole: formed refuses words too long for a line
    const adding = !p.line && Boolean(p.after);
    const id = p.line ?? p.after ?? "";
    const unseen = byId.has(id) && !shown.has(id);
    const slot = unseen ? undefined : byId.get(id);
    // a word's term stays as written: the plan keeps terms, and the next update searches with them. A term the model
    // wrote in another case ("Pipe" at the line's start) is the same term, written back as the lesson has it
    const head = !adding && slot?.term !== undefined ? `${clean(slot.term)}: ` : "";
    if (head && text.slice(0, head.length).toLowerCase() === head.toLowerCase()) text = head + text.slice(head.length);
    const renames = head !== "" && text.includes(": ") && !text.startsWith(head);
    if (!adding && slot && text === clean(slot.text)) continue; // the line as it is: nothing changes, nothing left out
    const value = slot && text ? formed(slot, text, adding) : null;
    const twice = !adding && slot !== undefined && touched.has(slot.id);
    const why = whyLeft({ sources, text, slot, unseen, adding, renames, value, twice });
    if (why || !slot) {
      leftOut.push(why || LEFT.line);
      continue;
    }
    if (adding) adds.push({ slot, value, seq });
    else {
      touched.add(slot.id);
      const { box, key } = parentOf(copy, slot.at);
      box[key] = value;
    }
    changes.push({
      line: slot.id,
      label: slot.label,
      kind: adding ? "added" : "changed",
      before: slot.text,
      after: text,
      why: clean(p.why, 300),
      sources,
    });
  }
  // new lines back to front, so each earlier place stays true; two after one line keep their order
  adds.sort((a, b) => {
    const ia = Number(a.slot.at[a.slot.at.length - 1]);
    const ib = Number(b.slot.at[b.slot.at.length - 1]);
    return ib - ia || b.seq - a.seq;
  });
  for (const a of adds) {
    const { box, key } = parentOf(copy, a.slot.at);
    (box as unknown as unknown[]).splice(Number(key) + 1, 0, a.value);
  }
  if (body.blocks.length && JSON.stringify(body.check) === JSON.stringify(gatheredChecks(body.blocks)))
    copy.check = gatheredChecks(copy.blocks);
  return { body: LessonBody.parse(copy), changes, leftOut };
}

// the proposal from the model's answer: the changes placed, the newest facts with a page read behind them, and what
// was checked; with no change left, "current", the lesson as it is
export function buildProposal(
  lesson: Lesson,
  answer: UpdateAnswer,
  pages: UpdateSource[],
  queries: string[],
  model: string,
): UpdateProposal & { body: LessonBody } {
  const placed = placeChanges(lesson.body, answer.changes, pages);
  const newest: UpdateFact[] = answer.newest
    .map((f) => ({ fact: clean(f.fact, 300), sources: readSources(f.sources, pages) }))
    .filter((f) => f.fact && f.sources.length)
    .slice(0, 8);
  const changed = placed.changes.length > 0;
  return {
    verdict: changed ? "update" : "current",
    checked:
      clean(answer.checked, 600) ||
      `Read ${pages.length} ${pages.length === 1 ? "page" : "pages"} found by searching for what is new on this topic.`,
    newest,
    changes: placed.changes,
    sources: pages.map(({ n, title, url }) => ({ n, title, url })),
    queries,
    leftOut: placed.leftOut,
    model,
    body: changed ? placed.body : lesson.body,
  };
}

// ── The job ──────────────────────────────────────────────────────────────────────────────────────────────────────

// how an update reaches the web; tests pass made-up ones
export type UpdateWeb = { search: (query: string) => Promise<Hit[]>; read: (url: string) => Promise<string> };
export type UpdateDeps = { web?: UpdateWeb; now?: () => Date; gapMs?: number };

const HTML_FIRST = "text/html,application/xhtml+xml;q=0.9,text/plain;q=0.8,*/*;q=0.5";

// the web on this computer: the door's search; a page read by kestrel's own public fetch (the public-web guard on every
// hop), the door's reader when kestrel can't read it
// signal: the update's stop switch, which ends its searches and reads at once
export function networkWeb(settings: Settings, signal?: AbortSignal): UpdateWeb {
  return {
    search: (q) => searchWeb({ ...settings.models, signal }, q),
    read: async (url) => {
      const got = await fetchPublic(url, { accept: HTML_FIRST, maxBytes: 3_000_000, net: { signal } });
      if (got.ok) {
        const type = got.headers.get("content-type") ?? "";
        const text =
          /html|xml/i.test(type) || !type ? pageText(got.text, 200_000) : /^text\//i.test(type) ? got.text : "";
        if (text.length > 600) return text.slice(0, PAGE_CHARS);
      }
      return fetchPage({ ...settings.models, signal }, url, PAGE_CHARS);
    },
  };
}

// one search at a time, two seconds apart
function spaced(search: UpdateWeb["search"], gapMs: number): UpdateWeb["search"] {
  let last = 0;
  return async (q) => {
    const wait = last + gapMs - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    try {
      return await search(q);
    } finally {
      last = Date.now();
    }
  };
}

type Row = {
  id: string;
  lesson: string;
  state: UpdateView["state"];
  step: string;
  started: string;
  finished: string | null;
  base: string;
  proposal: string | null;
  error: string;
};
type Stored = UpdateProposal & { body: LessonBody };
const rowOf = (db: DatabaseSync, lesson: string) =>
  db.prepare("SELECT * FROM lesson_updates WHERE lesson = ?").get(lesson) as Row | undefined;
const storedOf = (row: Row): Stored | null => (row.proposal ? (JSON.parse(row.proposal) as Stored) : null);
const lessonLink = (id: string) => `/learn/lesson/${encodeURIComponent(id)}`;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export function startUpdate(
  db: DatabaseSync,
  settings: Settings,
  lessonId: string,
  deps: UpdateDeps = {},
): { id: string; done: Promise<void> } {
  const lesson = getLesson(db, lessonId);
  if (!lesson) throw new Refused("no such lesson");
  if (isMine(db, lessonId))
    throw new Refused("a lesson of my own stays off the web: Update checks only the lessons that teach the field");
  const now = deps.now ?? (() => new Date());
  const topic = topicWords(lesson);
  const queries = updateQueries(topic, now().getUTCFullYear());
  if (!queries.length) throw new Refused("this lesson's title and terms give nothing to search for");
  const had = rowOf(db, lessonId);
  if (had?.state === "running") throw new Refused("this lesson is being updated already: one update at a time");
  if (had?.state === "ready" && storedOf(had)?.verdict === "update")
    throw new Refused("an update waits for this lesson: approve it or discard it first");
  const id = randomUUID();
  tx(db, () => {
    db.prepare("DELETE FROM lesson_updates WHERE lesson = ?").run(lessonId);
    db.prepare(
      "INSERT INTO lesson_updates (id, lesson, state, step, started, base) VALUES (?, ?, 'running', 'Starting', ?, ?)",
    ).run(id, lessonId, now().toISOString(), JSON.stringify(lesson.body));
  });
  const live = begin("lesson", `Update: ${lesson.title}`.slice(0, 120), lessonLink(lessonId), { id });
  const step = (s: string) => {
    db.prepare("UPDATE lesson_updates SET step = ? WHERE id = ?").run(s, id);
    live.step(s);
  };
  const finish = (got: Stored | null, said = "") => {
    // one I stopped proposes nothing, whatever its last step brought back: it says it was stopped
    const proposal = live.stopped ? null : got;
    const error = live.stopped ? STOPPED : said;
    db.prepare(
      "UPDATE lesson_updates SET state = ?, step = '', finished = ?, proposal = ?, error = ? WHERE id = ?",
    ).run(proposal ? "ready" : "failed", now().toISOString(), proposal ? JSON.stringify(proposal) : null, error, id);
    if (!proposal) return live.end("failed", error);
    live.end(
      "done",
      proposal.verdict === "update" ? `${plural(proposal.changes.length, "change")} proposed` : "no change needed",
    );
  };
  const done = (async () => {
    try {
      const web = deps.web ?? networkWeb(settings, live.signal);
      const search = spaced(web.search, deps.gapMs ?? GAP_MS);
      const { hits, pages } = await gatherPages(queries, {
        // after Stop, the searches still to come don't wait their turn: there are none
        search: (q) => (live.stopped ? Promise.resolve([]) : search(q)),
        read: (h) => web.read(h.url),
        pages: PAGES,
        perSearch: PER_SEARCH,
        spare: SPARE,
        onSearch: (n) => step(`Searching the web: ${n} searches`),
        onRead: (n) => step(`Reading ${n} pages`),
      });
      if (!hits.length) return finish(null, "the web search found nothing: is the model door's web search up?");
      if (!pages.length) return finish(null, "no page the search found could be read: try again later");
      // only the pages read are numbered, so a change can cite nothing else
      const read = pages.map((p, i) => ({ n: i + 1, title: p.title || p.url, url: p.url, text: p.text }));
      if (live.stopped) return finish(null);
      step("Comparing with the lesson");
      const model = modelFor(db, settings, "learn-update");
      const effective = { ...settings.models, careful: model, fast: model, signal: live.signal };
      const got = await callModel(
        effective,
        {
          model,
          system: SYSTEM,
          prompt: updatePrompt({
            title: lesson.title,
            today: now().toISOString().slice(0, 10),
            lines: promptLines(lesson.body),
            pages: read,
          }),
          maxTokens: MAX_TOKENS,
          thinking: true,
        },
        UpdateAnswer,
      );
      recordCall(db, `learn-update:v${UPDATE_VERSION}`, got);
      if (!got.ok) return finish(null, failureWords(got.why, "Update it again"));
      finish(buildProposal(lesson, got.value, read, queries, model));
    } catch (e) {
      finish(null, `the update stopped: ${plainWords(e instanceof Error ? e.message : String(e))}`);
    }
  })();
  return { id, done };
}

// the lesson's update as its page reads it: at work, its proposal (without the new body), or why it failed
export function getUpdate(db: DatabaseSync, lessonId: string): UpdateView | null {
  const row = rowOf(db, lessonId);
  if (!row) return null;
  const stored = storedOf(row);
  // the page needs each change's part before and after, never the whole new body
  const proposal: UpdateProposal | null = stored
    ? {
        verdict: stored.verdict,
        checked: stored.checked,
        newest: stored.newest,
        changes: stored.changes,
        sources: stored.sources,
        queries: stored.queries,
        leftOut: stored.leftOut,
        model: stored.model,
      }
    : null;
  return {
    id: row.id,
    lesson: row.lesson,
    state: row.state,
    step: row.step,
    started: row.started,
    finished: row.finished,
    error: row.error,
    proposal,
  };
}

// a body the lesson is about to lose, kept: any earlier version can come back
function keepVersion(db: DatabaseSync, lesson: string, body: LessonBody, reason: LessonVersion["reason"], note = "") {
  db.prepare("INSERT INTO lesson_versions (id, lesson, body, saved_at, reason, note) VALUES (?, ?, ?, ?, ?, ?)").run(
    randomUUID(),
    lesson,
    JSON.stringify(body),
    new Date().toISOString(),
    reason,
    note.slice(0, 300),
  );
}

// Approve writes the proposal's body over the lesson it was made from, never over one that changed since, and keeps
// the body it replaces
export function approveUpdate(db: DatabaseSync, lessonId: string): Lesson {
  const row = rowOf(db, lessonId);
  const stored = row && row.state === "ready" ? storedOf(row) : null;
  if (!row || !stored) throw new Refused("no update waits for this lesson");
  if (stored.verdict !== "update" || !stored.changes.length)
    throw new Refused("nothing to approve: the update proposed no change");
  const lesson = getLesson(db, lessonId);
  if (!lesson) throw new Refused("no such lesson");
  if (JSON.stringify(lesson.body) !== row.base)
    throw new Refused("the lesson changed since this update was made: discard it and update the lesson again");
  const body = LessonBody.parse(stored.body);
  tx(db, () => {
    // the note: what the update changed, each reason without its full stop, parted by a middle dot
    const note = stored.changes.map((c) => (c.why || c.after).replace(/[\s.;]+$/, "")).join(" · ");
    keepVersion(db, lessonId, lesson.body, "update", note);
    db.prepare("UPDATE lessons SET body = ? WHERE id = ?").run(JSON.stringify(body), lessonId);
    db.prepare("DELETE FROM lesson_updates WHERE lesson = ?").run(lessonId);
  });
  record("lesson", `Updated: ${lesson.title}`, lessonLink(lessonId), plural(stored.changes.length, "change"));
  return { ...lesson, body };
}

// Discard drops the proposal (or the note of a failed update); the lesson stays as it is
export function discardUpdate(db: DatabaseSync, lessonId: string): void {
  const row = rowOf(db, lessonId);
  if (!row) throw new Refused("no update to discard");
  if (row.state === "running") throw new Refused("the update is still running: wait for it to end");
  db.prepare("DELETE FROM lesson_updates WHERE lesson = ?").run(lessonId);
}

// the lesson's earlier versions, the newest first: when each was replaced and by what, and how it began
export function listVersions(db: DatabaseSync, lessonId: string): LessonVersion[] {
  return (
    db
      .prepare(
        "SELECT id, body, saved_at, reason, note FROM lesson_versions WHERE lesson = ? ORDER BY saved_at DESC, rowid DESC LIMIT 50",
      )
      .all(lessonId) as { id: string; body: string; saved_at: string; reason: LessonVersion["reason"]; note: string }[]
  ).map((v) => {
    const body = LessonBody.parse(JSON.parse(v.body));
    const first = lessonSlots(body)[0]?.text ?? "";
    return { id: v.id, savedAt: v.saved_at, reason: v.reason, note: v.note, short: clean(first, 160) };
  });
}

// an earlier version back in its place, the current body kept as a version first
export function restoreVersion(db: DatabaseSync, lessonId: string, versionId: string): Lesson {
  const lesson = getLesson(db, lessonId);
  if (!lesson) throw new Refused("no such lesson");
  const v = db.prepare("SELECT body FROM lesson_versions WHERE id = ? AND lesson = ?").get(versionId, lessonId) as
    | { body: string }
    | undefined;
  if (!v) throw new Refused("no such version of this lesson");
  const body = LessonBody.parse(JSON.parse(v.body));
  tx(db, () => {
    keepVersion(db, lessonId, lesson.body, "restore");
    db.prepare("UPDATE lessons SET body = ? WHERE id = ?").run(JSON.stringify(body), lessonId);
  });
  record("lesson", `Restored: ${lesson.title}`, lessonLink(lessonId), "an earlier version");
  return { ...lesson, body };
}

// kestrel restarted while an update ran: it can't finish now, so it says so instead of spinning forever
export function sweepUpdates(db: DatabaseSync): void {
  db.prepare(
    "UPDATE lesson_updates SET state = 'failed', step = '', error = 'kestrel restarted while it ran: update the lesson again' WHERE state = 'running'",
  ).run();
}
