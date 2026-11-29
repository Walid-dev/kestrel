// The model each use runs on: the Models screen's pick in the database first, the settings file as the fallback.
// One place answers every caller, so switching a use is one row.
import type { DatabaseSync } from "node:sqlite";
import type { Settings } from "../platform/config.ts";

export type Use =
  | "notes-careful"
  | "notes-fast"
  | "ask"
  | "search-deep"
  | "research"
  | "research-ask"
  | "quiz"
  | "quiz-explain"
  | "learn-update"
  | "letter"
  | "news-pick"
  | "news-write"
  | "shopping"
  | "shopping-check";
export const USES: { use: Use; what: string }[] = [
  { use: "notes-careful", what: "Notes' careful asks: changes written with time to think" },
  { use: "notes-fast", what: "Notes' fast asks: changes in seconds" },
  { use: "ask", what: "Ask, on a page (a lesson, a quiz question): a conversation about what it shows" },
  { use: "search-deep", what: "Searches' deep check: a longer look at one job or one deal" },
  { use: "research", what: "Research: a question answered from the web, quick or deep" },
  { use: "research-ask", what: "Research: the questions it asks me first, on Research's model unless picked apart" },
  { use: "quiz", what: "Quiz: marking my answer to a lesson's question" },
  { use: "quiz-explain", what: "Quiz: the rich explanation after each question" },
  {
    use: "learn-update",
    what: "Learn: a lesson brought up to date from what changed on the web, its changes proposed",
  },
  { use: "letter", what: "Cover letters: a letter written the way an application writes it" },
  { use: "news-pick", what: "The morning news: choosing the day's stories from what the feeds brought" },
  { use: "news-write", what: "The morning news: the brief, written in plain words" },
  { use: "shopping", what: "Shopping: understanding a want, reading reviews and store pages, writing the reasons" },
  {
    use: "shopping-check",
    what: "Shopping: checking each reason against its quotes, on Shopping's model unless picked apart",
  },
];

// the fast model for what wants speed: Notes' fast asks, the quiz's explanations (written while I answer), and Ask's
// conversation (an answer that streams while I wait; docs/eval/2026-11-22-ask.md)
const FAST: Use[] = ["notes-fast", "quiz-explain", "ask"];
// a use with no pick of its own that runs on another use's model, picked or not. Research's questions follow the
// research: the two models don't fit in the computer's memory together, so a switch between the two steps costs about
// 25 s to swap and 25 s more for the first answer
// Shopping's checker follows Shopping's model the same way
const FOLLOWS: Partial<Record<Use, Use>> = { "research-ask": "research", "shopping-check": "shopping" };

export function fallbackFor(db: DatabaseSync, settings: Settings, use: Use): string {
  const lead = FOLLOWS[use];
  if (lead) return modelFor(db, settings, lead);
  return FAST.includes(use) ? settings.models.fast : settings.models.careful;
}

export function modelFor(db: DatabaseSync, settings: Settings, use: Use): string {
  const row = db.prepare("SELECT model FROM model_settings WHERE use = ?").get(use) as { model: string } | undefined;
  if (row?.model) return row.model;
  return fallbackFor(db, settings, use);
}

export function setModelFor(db: DatabaseSync, use: Use, model: string): void {
  db.prepare(
    `INSERT INTO model_settings (use, model, set_at) VALUES (?, ?, ?)
     ON CONFLICT (use) DO UPDATE SET model = excluded.model, set_at = excluded.set_at`,
  ).run(use, model, new Date().toISOString());
}

export function listUses(
  db: DatabaseSync,
  settings: Settings,
): { use: Use; what: string; model: string; fallback: string }[] {
  return USES.map(({ use, what }) => ({
    use,
    what,
    model: modelFor(db, settings, use),
    fallback: fallbackFor(db, settings, use),
  }));
}

// the models the door offers right now, for the screen's choices; [] when the door is down or slow
export async function doorModels(settings: Settings): Promise<string[]> {
  try {
    const res = await fetch(`${settings.models.url}/models`, { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return [];
    const data = (await res.json()) as { data?: { id?: string }[] };
    return (data.data ?? []).map((m) => String(m.id ?? "")).filter(Boolean);
  } catch {
    return [];
  }
}
