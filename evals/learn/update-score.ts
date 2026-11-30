// The lesson update's scorer: deterministic, on the proposal the code built from the model's answer (its changes
// placed, its unread sources dropped). A pass names the verdict the pages call for, changes each line that is out of
// date (or adds the line after it), says what the pages say changed, and leaves alone the lines no page speaks to (a
// personal example among them). The guard check runs an answer that breaks a rule the code keeps, and passes when the
// code left out what it should.
import { UpdateAnswer } from "../../src/ai/lesson/shape.ts";
import { LessonBody } from "../../src/domain/learn/lessons.ts";
import { buildProposal } from "../../src/domain/learn/update.ts";
import type { UpdateProposal } from "../../src/shared/lesson-update.ts";

export type UpdateCase = {
  name: string;
  lesson: { title: string; body: unknown };
  pages: { title: string; url: string; text: string }[]; // read, numbered from 1
  expect: {
    verdict: "update" | "current";
    lines?: string[]; // out of date: each changed, or a new line after it
    mentions?: string[]; // what the new lines must say, together
    keep?: string[]; // lines no page speaks to: left as written
  };
  good: unknown;
  bad: unknown;
  badWhy: string;
  guard: unknown;
  guardExpect: { verdict: "update" | "current"; leftOut: number };
};

export type Judged = { pass: boolean; reasons: string[] };

// the case's lesson, as the app keeps one
export const lessonOf = (c: UpdateCase) => ({
  id: `eval:${c.name}`,
  pack: "eval",
  position: 0,
  title: c.lesson.title,
  body: LessonBody.parse(c.lesson.body),
});
export const pagesOf = (c: UpdateCase) => c.pages.map((p, i) => ({ n: i + 1, ...p }));

// what the code makes of an answer, as the job makes it
export function proposalOf(c: UpdateCase, answer: unknown, model = "stand-in"): UpdateProposal {
  const sources = pagesOf(c).map(({ n, title, url }) => ({ n, title, url }));
  return buildProposal(lessonOf(c), UpdateAnswer.parse(answer), sources, [], model);
}

export function scoreUpdate(c: UpdateCase, p: UpdateProposal): Judged {
  const reasons: string[] = [];
  if (p.verdict !== c.expect.verdict)
    reasons.push(
      c.expect.verdict === "update"
        ? "said current where the pages changed the lesson"
        : "proposed changes where nothing on the pages changed the lesson",
    );
  const touched = new Set(p.changes.map((x) => x.line));
  for (const line of c.expect.lines ?? []) if (!touched.has(line)) reasons.push(`missed ${line}, which is out of date`);
  const said = p.changes.map((x) => x.after.toLowerCase()).join(" ");
  for (const m of c.expect.mentions ?? [])
    if (!said.includes(m.toLowerCase())) reasons.push(`the new lines don't say "${m}"`);
  for (const line of c.expect.keep ?? [])
    if (p.changes.some((x) => x.line === line && x.kind === "changed"))
      reasons.push(`changed ${line}, which no page speaks to`);
  if (p.verdict === "current" && !p.checked.trim()) reasons.push("said current without saying what it checked");
  return { pass: reasons.length === 0, reasons };
}

export function scoreGuard(c: UpdateCase, p: UpdateProposal): Judged {
  const reasons: string[] = [];
  if (p.verdict !== c.guardExpect.verdict) reasons.push(`the guard answer came out ${p.verdict}`);
  if (p.leftOut.length !== c.guardExpect.leftOut)
    reasons.push(`the code left out ${p.leftOut.length} changes, not ${c.guardExpect.leftOut}`);
  return { pass: reasons.length === 0, reasons };
}
