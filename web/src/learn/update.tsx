// Update this lesson, at the lesson's foot: a quiet action that has kestrel check the web for what changed on the
// lesson's topic. While it works, its steps (News' steps, as all work at work reads); then its proposal, in place:
// each change with why and its pages, the lesson's part before and after, the pages read as links and the words it
// searched, with Approve and Discard; or, when nothing changed, what it checked. Earlier versions fold out under it,
// each with Restore. A lesson of my own has none of it: it stays off the web.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import type {
  LessonVersion,
  UpdateChange,
  UpdateProposal,
  UpdateSource,
  UpdateView,
} from "../../../src/shared/lesson-update.ts";
import { Card } from "../ui/card.tsx";
import { useConfirm } from "../ui/confirm.tsx";
import { Diff } from "../ui/diff.tsx";

// the job's steps, in order; the one at work shows in its own words ("Reading 5 pages")
const STEPS = ["Searching the web", "Reading", "Comparing with the lesson"];
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n: number, one: string) => `${one}${n === 1 ? "" : "s"}`;
const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
};
const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const at = (id: string) => `/api/learn/lessons/${encodeURIComponent(id)}`;

async function send(url: string, method: string) {
  const res = await fetch(url, { method });
  const j = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(j.error ?? `the server answered ${res.status}`);
  return j;
}

// the lesson's update, at work, waiting or failed (null: none); asked every 2 seconds while it works. The page's head
// reads it too, to say an update waits
export function useLessonUpdate(id: string, enabled = true) {
  return useQuery({
    queryKey: ["lesson-update", id],
    queryFn: async () => {
      const res = await fetch(`${at(id)}/update`);
      if (!res.ok) throw new Error(String(res.status));
      return ((await res.json()) as { update: UpdateView | null }).update;
    },
    enabled,
    refetchInterval: (q) => (q.state.data?.state === "running" ? 2000 : false),
  });
}

// the pages a line came from, each a quiet link named for its site, as Research cites
function Cites({ ns, sources }: { ns: number[]; sources: UpdateSource[] }) {
  const pages = ns.map((n) => sources.find((s) => s.n === n)).filter((s) => s !== undefined);
  return (
    <>
      {pages.map((s, i) => (
        <Fragment key={s.n}>
          {i > 0 && (
            <span className="cite-sep" aria-hidden="true">
              {" "}
              ·{" "}
            </span>
          )}
          <a href={s.url} target="_blank" rel="noopener noreferrer" className="cite" title={s.title}>
            {host(s.url)}
          </a>
        </Fragment>
      ))}
    </>
  );
}

// one change: the part it touches, why, its pages, and the line before and after (a new line under the one it follows)
function Change({ c, sources }: { c: UpdateChange; sources: UpdateSource[] }) {
  return (
    <li className="grid gap-1.5">
      <span className="eyebrow">
        {c.label}
        {c.kind === "added" ? " · a new line" : ""}
      </span>
      {/* its pages show even when the model gave no reason: every change placed has a page read behind it */}
      <p className="m-0 text-detail text-ink">
        {c.why && `${c.why} `}
        <Cites ns={c.sources} sources={sources} />
      </p>
      <Diff old={c.before} now={c.kind === "added" ? `${c.before}\n${c.after}` : c.after} />
    </li>
  );
}

// what both outcomes show under their words: the pages read, as links, and the searches' exact words, folded
function Read({ p }: { p: UpdateProposal }) {
  return (
    <>
      <div className="grid gap-1.5">
        <span className="eyebrow">
          {p.sources.length} {plural(p.sources.length, "page")} read
        </span>
        <ul className="m-0 grid list-none gap-1 p-0 text-detail">
          {p.sources.map((s) => (
            <li key={s.n} className="min-w-0 truncate">
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-accent">
                {s.title || s.url}
              </a>{" "}
              <span className="font-mono text-small text-muted">{host(s.url)}</span>
            </li>
          ))}
        </ul>
      </div>
      {p.queries.length > 0 && (
        <details className="grid gap-1">
          <summary className="disclosure">
            The searches <span className="font-mono text-small text-muted">{p.queries.length}</span>
          </summary>
          <ul className="m-0 grid list-none gap-1 p-0 text-small text-muted">
            {p.queries.map((q) => (
              <li key={q}>“{q}”</li>
            ))}
          </ul>
          <p className="m-0 text-small text-muted">
            Only the lesson's title and terms go into a search, never its examples.
          </p>
        </details>
      )}
      {p.leftOut.length > 0 && (
        <p className="m-0 text-small text-muted">
          {p.leftOut.length} {plural(p.leftOut.length, "change")} left out: {[...new Set(p.leftOut)].join("; ")}.
        </p>
      )}
    </>
  );
}

// the job at work: its steps, each done, now or next, over a bar that sweeps
function Working({ step }: { step: string }) {
  const now = Math.max(
    0,
    STEPS.findIndex((s) => step.startsWith(s)),
  );
  return (
    <div className="card card-tone tone-green news-running" role="status">
      <ol className="news-steps" aria-label="Where the update stands">
        {STEPS.map((name, i) => {
          const state = i < now ? "done" : i === now ? "now" : "next";
          return (
            <li key={name} className="news-step" data-state={state}>
              <span className="news-step-mark" aria-hidden="true">
                {state === "done" ? "✓" : state === "now" ? <span className="dot tone-green pulse" /> : "○"}
              </span>
              {state === "now" && step && step !== "Starting" ? step : name}
            </li>
          );
        })}
      </ol>
      <div className="loading-bar" aria-hidden="true" />
    </div>
  );
}

export function LessonUpdate({ id, pack }: { id: string; pack: string }) {
  const queryClient = useQueryClient();
  const sure = useConfirm();
  const update = useLessonUpdate(id);
  const versions = useQuery({
    queryKey: ["lesson-versions", id],
    queryFn: async () => {
      const res = await fetch(`${at(id)}/versions`);
      if (!res.ok) throw new Error(String(res.status));
      return ((await res.json()) as { versions: LessonVersion[] }).versions;
    },
  });
  // what just happened, said once under the action (an approve or a restore changes the lesson above), or why the last
  // action failed: each new action clears both, so an old refusal never lingers under a newer outcome
  const [said, setSaid] = useState("");
  const [error, setError] = useState("");
  const begin = () => {
    setSaid("");
    setError("");
  };
  const failed = (e: Error) => setError(sentence(e.message));
  // returned, so each button stays disabled until the page has caught up: a second tap on Update while the first's
  // answer loads would be refused as an update already running
  const settle = () =>
    Promise.all(
      [["lesson-update", id], ["lesson-versions", id], ["lesson", id], ["pack", pack], ["learn-overview"]].map((key) =>
        queryClient.invalidateQueries({ queryKey: key }),
      ),
    );
  const start = useMutation({
    mutationFn: () => send(`${at(id)}/update`, "POST"),
    onMutate: begin,
    onError: failed,
    onSettled: settle,
  });
  const approve = useMutation({
    mutationFn: () => send(`${at(id)}/update/approve`, "POST"),
    onMutate: begin,
    onSuccess: () => setSaid("Updated. The lesson as it was is kept under Earlier versions."),
    onError: failed,
    onSettled: settle,
  });
  const discard = useMutation({
    mutationFn: () => send(`${at(id)}/update`, "DELETE"),
    onMutate: begin,
    onError: failed,
    onSettled: settle,
  });
  const restore = useMutation({
    mutationFn: (vid: string) => send(`${at(id)}/versions/${encodeURIComponent(vid)}/restore`, "POST"),
    onMutate: begin,
    onSuccess: () => setSaid("Restored. The lesson as it was before is kept as a version too."),
    onError: failed,
    onSettled: settle,
  });
  const u = update.data ?? null;
  const p = u?.state === "ready" ? u.proposal : null;
  const kept = versions.data ?? [];

  return (
    <section id="lesson-update" className="grid gap-3" aria-label="Update this lesson">
      {!u && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button
            type="button"
            className="btn btn-quiet"
            disabled={start.isPending || update.isLoading}
            aria-busy={start.isPending}
            onClick={() => start.mutate()}
          >
            ↻ Update this lesson
          </button>
          <span className="text-small text-muted">Checks the web for what changed, and proposes the changes.</span>
        </div>
      )}
      {u?.state === "running" && <Working step={u.step} />}
      {u?.state === "failed" && (
        <Card>
          <p className="m-0 text-detail text-red">{sentence(u.error)}</p>
          <div className="card-actions">
            <button type="button" className="btn" disabled={start.isPending} onClick={() => start.mutate()}>
              Try again
            </button>
            <button
              type="button"
              className="btn btn-quiet"
              disabled={discard.isPending}
              onClick={() => discard.mutate()}
            >
              Dismiss
            </button>
          </div>
        </Card>
      )}
      {p?.verdict === "update" && (
        <Card tone="pink">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="eyebrow tone-pink">Proposed update</span>
            <span className="text-small text-muted">
              <b className="font-mono font-medium text-ink">{p.changes.length}</b> {plural(p.changes.length, "change")}
              {u?.finished && (
                <>
                  {" "}
                  · <span className="font-mono">{when(u.finished)}</span>
                </>
              )}
            </span>
          </div>
          <h3 className="font-cond m-0 text-head">What changed</h3>
          <ul className="m-0 grid list-none gap-4 p-0">
            {p.changes.map((c) => (
              <Change key={`${c.kind}:${c.line}:${c.after}`} c={c} sources={p.sources} />
            ))}
          </ul>
          <Read p={p} />
          <div className="card-actions">
            <button type="button" className="btn" disabled={approve.isPending} onClick={() => approve.mutate()}>
              ✓ Approve
            </button>
            <button
              type="button"
              className="btn btn-quiet"
              disabled={discard.isPending}
              onClick={async () => {
                const yes = await sure({
                  title: "Discard this update?",
                  body: "The proposed changes go; the lesson stays as it is.",
                  yes: "Discard",
                  danger: true,
                });
                if (yes) discard.mutate();
              }}
            >
              Discard
            </button>
          </div>
        </Card>
      )}
      {p?.verdict === "current" && (
        <Card tone="green">
          <span className="eyebrow tone-green">
            {p.leftOut.length ? "No change it could back with a page" : "No change needed"}
          </span>
          <p className="m-0 text-detail text-ink">{p.checked}</p>
          {p.newest.length > 0 && (
            <div className="grid gap-1.5">
              <span className="eyebrow">Newest on the web</span>
              <ul className="m-0 grid list-none gap-1 p-0 text-detail">
                {p.newest.map((f) => (
                  <li key={f.fact}>
                    {f.fact} <Cites ns={f.sources} sources={p.sources} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Read p={p} />
          <div className="card-actions">
            <button
              type="button"
              className="btn btn-quiet"
              disabled={discard.isPending}
              onClick={() => discard.mutate()}
            >
              Dismiss
            </button>
          </div>
        </Card>
      )}
      {said && (
        <p className="m-0 text-detail text-green" role="status">
          {said}
        </p>
      )}
      {error && (
        <p className="m-0 text-detail text-red" role="alert">
          {error}
        </p>
      )}
      {kept.length > 0 && (
        // a fold-out at the foot, as Notes' earlier versions: closed, one quiet row
        <details className="grid gap-2">
          <summary className="disclosure">
            Earlier versions <span className="font-mono text-small text-muted tabular-nums">{kept.length}</span>
          </summary>
          <p className="m-0 text-small text-muted">
            The lesson as it was before each update or restore. Restore brings one back.
          </p>
          <ul className="m-0 grid list-none gap-2 p-0">
            {kept.map((v) => (
              <li key={v.id} className="inner flex items-center gap-3">
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="text-small text-strong">
                    <span className="font-mono tabular-nums">{when(v.savedAt)}</span>
                    <span className="text-muted">
                      {" "}
                      · {v.reason === "update" ? "before an update" : "before a restore"}
                    </span>
                  </span>
                  <span className="truncate text-small text-muted">{v.note || v.short}</span>
                </span>
                <button
                  type="button"
                  className="btn btn-sm shrink-0"
                  disabled={restore.isPending}
                  onClick={async () => {
                    const yes = await sure({
                      title: "Bring this version back?",
                      body: "What the lesson says now is kept as a version too.",
                      yes: "Restore",
                    });
                    if (yes) restore.mutate(v.id);
                  }}
                >
                  Restore
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
