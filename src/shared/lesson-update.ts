// Update this lesson, as the lesson page reads it: the update at work, its proposal, why it failed, and the lesson's
// earlier versions. The server keeps the new lesson body with the proposal; the page needs only each change's part
// before and after. Types only: the server builds these (src/domain/learn/update.ts), the page reads them.

// a page kestrel read, by the number the changes cite it with
export type UpdateSource = { n: number; title: string; url: string };

// one change, placed: the line it touches (L4), the lesson's part by name ("Say it", a guide entry's term), the line as
// it was and as it would read ("added": a new line after `before`), why, and the pages that say so
export type UpdateChange = {
  line: string;
  label: string;
  kind: "changed" | "added";
  before: string;
  after: string;
  why: string;
  sources: number[];
};

// a recent fact the pages state (a version, a release, a date), newest first, with the pages that say it
export type UpdateFact = { fact: string; sources: number[] };

export type UpdateProposal = {
  // update: changes to approve; current: nothing on the pages changes the lesson
  verdict: "update" | "current";
  checked: string; // what was checked and what was found, in a sentence or two
  newest: UpdateFact[];
  changes: UpdateChange[];
  sources: UpdateSource[]; // the pages read, numbered
  queries: string[]; // the exact words each search sent
  leftOut: string[]; // why each change the model wrote was left out, in plain words
  model: string;
};

export type UpdateView = {
  id: string;
  lesson: string;
  state: "running" | "ready" | "failed";
  step: string;
  started: string;
  finished: string | null;
  error: string;
  proposal: UpdateProposal | null;
};

// a body the lesson had before an update or a restore replaced it
export type LessonVersion = {
  id: string;
  savedAt: string;
  reason: "update" | "restore";
  note: string; // what the update that replaced it changed
  short: string; // how it began: its lede, or its first line
};
