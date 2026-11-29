// Learn's evals, end to end: Ask on a lesson page (each case's lesson made into the page the app builds, through Ask's
// real prompt and the conversation client) and Update this lesson (each case's lesson and made-up pages through the
// update's real prompt, the client and the code that places the changes). --stand-in inside the check (the default):
// a stand-in model answers each case with its good answer, and each update case again with its guard answer, which
// breaks a rule the code keeps. --live for the record (docs/eval/): Ask on the fast model and the update on the
// careful one unless --model picks (fast, careful or both), --runs N times each.
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { ASK_MAX_TOKENS, askMessages } from "../../src/ai/ask/prompt.ts";
import { callModel, chatModel, type ModelSettings } from "../../src/ai/client.ts";
import { SYSTEM as UPDATE_SYSTEM, updatePrompt } from "../../src/ai/lesson/prompt.ts";
import { UpdateAnswer } from "../../src/ai/lesson/shape.ts";
import { startStandIn } from "../../src/ai/stand-in.ts";
import { lessonAskPage } from "../../src/domain/learn/ask.ts";
import { buildProposal, promptLines } from "../../src/domain/learn/update.ts";
import { liveModels } from "../../src/platform/config.ts";
import { type Case, score } from "./score.ts";
import { lessonOf, pagesOf, scoreGuard, scoreUpdate, type UpdateCase } from "./update-score.ts";

const cases = JSON.parse(readFileSync(new URL("./cases.json", import.meta.url), "utf8")) as Case[];
const updates = JSON.parse(readFileSync(new URL("./update.json", import.meta.url), "utf8")) as UpdateCase[];
const { values } = parseArgs({
  options: {
    live: { type: "boolean", default: false },
    "stand-in": { type: "boolean", default: false },
    url: { type: "string" },
    model: { type: "string" },
    runs: { type: "string", default: "1" },
    md: { type: "boolean", default: false },
  },
});
const TODAY = "2026-11-29"; // the update prompt's today, fixed so a run reads the same tomorrow

type Result = { name: string; model: string; run: number; pass: boolean; why: string; ms: number };

async function runCase(c: Case, settings: ModelSettings, model: string, run: number): Promise<Result> {
  const page = lessonAskPage(
    {
      id: c.lesson.id,
      title: c.lesson.title,
      text: [...c.lesson.say, ...c.lesson.explain, ...c.lesson.words.map((w) => `${w.w}: ${w.m}`)],
    },
    c.packMap,
  );
  const { system, messages } = askMessages(page, [], c.question);
  // the app's own budget for an answer
  const got = await chatModel(settings, { model, system, messages, maxTokens: ASK_MAX_TOKENS, thinking: true });
  if (!got.ok)
    return { name: c.name, model, run, pass: false, why: `${got.why}: ${got.detail.slice(0, 60)}`, ms: got.ms };
  const judged = score(c, got.value);
  return { name: c.name, model, run, pass: judged.pass, why: judged.reasons.join("; ").slice(0, 120), ms: got.ms };
}

// an update case: its lesson as numbered lines and its pages through the real prompt and client, then the code that
// places the changes, as the job runs them (guard: the stand-in's rule-breaking answer, judged on what the code kept)
async function runUpdate(c: UpdateCase, settings: ModelSettings, model: string, run: number, guard = false) {
  const lesson = lessonOf(c);
  const pages = pagesOf(c);
  const name = `update/${c.name}${guard ? " (guard)" : ""}`;
  const got = await callModel(
    settings,
    {
      model,
      system: UPDATE_SYSTEM,
      prompt: updatePrompt({ title: lesson.title, today: TODAY, lines: promptLines(lesson.body), pages }),
      maxTokens: 10_000,
      thinking: true,
    },
    UpdateAnswer,
  );
  if (!got.ok) return { name, model, run, pass: false, why: `${got.why}: ${got.detail.slice(0, 60)}`, ms: got.ms };
  const sources = pages.map(({ n, title, url }) => ({ n, title, url }));
  const proposal = buildProposal(lesson, got.value, sources, [], model);
  const judged = guard ? scoreGuard(c, proposal) : scoreUpdate(c, proposal);
  return { name, model, run, pass: judged.pass, why: judged.reasons.join("; ").slice(0, 160), ms: got.ms };
}

const results: Result[] = [];
const report = (r: Result) => {
  results.push(r);
  if (values.live)
    console.error(
      `${r.pass ? "pass" : "FAIL"}  ${r.model}  ${r.name}  run ${r.run}  ${(r.ms / 1000).toFixed(1)}s${r.pass ? "" : `  ${r.why}`}`,
    );
};
if (values.live) {
  const settings = liveModels(values.url); // the real door on purpose, never the made-up folder's dead one
  const pick = (fallback: "fast" | "careful") => {
    const m = values.model ?? fallback;
    return m === "both" ? [settings.careful, settings.fast] : [m === "careful" ? settings.careful : settings.fast];
  };
  const runs = Number(values.runs);
  for (const model of pick("fast"))
    for (const c of cases) for (let run = 1; run <= runs; run++) report(await runCase(c, settings, model, run));
  for (const model of pick("careful"))
    for (const c of updates) for (let run = 1; run <= runs; run++) report(await runUpdate(c, settings, model, run));
} else {
  // what the stand-in answers next for an update case: its good answer, or its guard
  let guard = false;
  const standIn = await startStandIn((body) => {
    const asked = body.messages.at(-1)?.content ?? "";
    if (body.messages[0]?.content === UPDATE_SYSTEM) {
      const c = updates.find((x) => asked.includes(`THE LESSON: ${x.lesson.title}\n`));
      return { content: JSON.stringify(c ? (guard ? c.guard : c.good) : {}) };
    }
    const c = cases.find((x) => asked === x.question);
    return { content: c?.good ?? "" };
  });
  const settings: ModelSettings = {
    url: standIn.url,
    careful: "careful-model",
    fast: "fast-model",
    contextChars: 200_000,
  };
  for (const c of cases) report(await runCase(c, settings, "fast-model", 1));
  for (const c of updates) report(await runUpdate(c, settings, "careful-model", 1));
  guard = true;
  for (const c of updates) report(await runUpdate(c, settings, "careful-model", 1, true));
  await standIn.close();
}
if (values.md) {
  console.log("| case | model | run | result | time |");
  console.log("| --- | --- | --- | --- | --- |");
  for (const r of results)
    console.log(
      `| ${r.name} | ${r.model} | ${r.run} | ${r.pass ? "pass" : `fail — ${r.why}`} | ${(r.ms / 1000).toFixed(1)}s |`,
    );
}
const failed = results.filter((r) => !r.pass);
if (!values.live) for (const r of failed) console.error(`FAIL  ${r.name}: ${r.why}`);
console.error(`${results.length - failed.length} of ${results.length} runs pass`);
if (failed.length) process.exit(1);
