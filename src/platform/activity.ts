// What runs now, for Live: each long piece of work registers, writes its steps with their time as it goes, and ends
// with how it went. Kept in memory (the last day's endings too); the server rings the live stream on every change.
// Watching costs nothing: no model, no file, just this list. Each piece of work also gets a stop switch: Stop on Live,
// or on the page where the work runs, flips it (stopWork). The work hands the switch to its model and web calls, which
// end at once, and it ends as stopped, whatever its own ending says.
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";

export type Kind =
  | "search"
  | "deep"
  | "model"
  | "mirror"
  | "backup"
  | "lesson"
  | "task"
  | "apply"
  | "notes"
  | "listing"
  | "research"
  | "quiz"
  | "letter"
  | "news";
export type Activity = {
  id: string;
  kind: Kind;
  title: string;
  link: string; // where the page can open it
  started: string;
  steps: { at: string; text: string }[];
  ended: string | null;
  outcome: "done" | "failed" | "stopped" | null;
  note: string;
  stoppable: boolean; // Stop reaches it; work that writes a file in seconds (the nightly copy, the mirror) has none
  stopping: boolean; // Stop was pressed, and the work is ending
};

export const activity = new EventEmitter();
activity.setMaxListeners(20);
const live = new Map<string, Activity>();
const switches = new Map<string, AbortController>(); // each running piece of work's stop switch
const ended: Activity[] = []; // newest first; the last day, 200 at most
const DAY = 86_400_000;
// the note a stopped piece of work ends with on Live, whatever its own ending said
const STOPPED_NOTE = "you pressed Stop";

// id: the work's own id when it has one (a research's, a draft's), so its page can stop it by the id it knows
export function begin(kind: Kind, title: string, link = "", opts: { id?: string; stoppable?: boolean } = {}) {
  const a: Activity = {
    id: opts.id ?? randomUUID(),
    kind,
    title,
    link,
    started: new Date().toISOString(),
    steps: [],
    ended: null,
    outcome: null,
    note: "",
    stoppable: opts.stoppable ?? true,
    stopping: false,
  };
  const stop = new AbortController();
  live.set(a.id, a);
  switches.set(a.id, stop);
  activity.emit("change");
  return {
    id: a.id,
    // the switch to hand to the work's model and web calls (client.ts, web.ts): flipped, they end at once
    signal: stop.signal,
    get stopped() {
      return stop.signal.aborted;
    },
    // again: the last step, further along (a search's count as its collector reports it), takes the last step's place
    // instead of adding a line per count
    step(text: string, again = false) {
      if (a.ended) return;
      const step = { at: new Date().toISOString(), text };
      if (again && a.steps.length) a.steps[a.steps.length - 1] = step;
      else a.steps.push(step);
      if (a.steps.length > 60) a.steps.shift();
      activity.emit("change");
    },
    end(outcome: "done" | "failed", note = "") {
      if (a.ended) return;
      a.ended = new Date().toISOString();
      a.outcome = stop.signal.aborted ? "stopped" : outcome;
      a.note = (stop.signal.aborted ? STOPPED_NOTE : note).slice(0, 200);
      a.stopping = false;
      live.delete(a.id);
      switches.delete(a.id);
      ended.unshift(a);
      activity.emit("ended", a);
      const cut = Date.now() - DAY;
      while (ended.length > 200 || (ended.length && Date.parse(ended[ended.length - 1].started) < cut)) ended.pop();
      activity.emit("change");
    },
  };
}

// Stop: true when the work was running and listens, false when it has ended or has no Stop. The work ends on its own
// next beat: at once while it waits on the model or the web, else at its next step
export function stopWork(id: string): boolean {
  const a = live.get(id);
  const stop = switches.get(id);
  if (!a || !stop || !a.stoppable) return false;
  a.stopping = true;
  stop.abort();
  activity.emit("change");
  return true;
}

export const running = (): Activity[] => [...live.values()];
export const finished = (): Activity[] => ended.filter((a) => Date.parse(a.started) >= Date.now() - DAY);

// a mark that takes no time (a lesson graded, a task done, a stage set): it lands in the log as it happens
export function record(kind: Kind, title: string, link = "", note = "") {
  const a = begin(kind, title, link);
  a.end("done", note);
}
