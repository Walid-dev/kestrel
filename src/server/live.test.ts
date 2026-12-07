// Stop and Pause on Live go through to the old setup's server, which runs the applications: a stand-in server plays
// it and keeps what it was asked. Stop all pauses the queue before it stops the chat, so nothing new starts between;
// a chat id that isn't one is refused before anything is sent. The old setup's search shows on Now as one card.
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { Hono } from "hono";
import { migrate } from "../db/migrate.ts";
import { begin, finished } from "../platform/activity.ts";
import { mountLive, oldRound } from "./live.ts";

const CHAT = "session-0123abcd-0000-4000-8000-000000000001";

test("Stop, Stop all and Pause reach the old setup in order; a bad chat id is refused first", async () => {
  const asked: string[] = [];
  let paused = false;
  const old = createServer((req, res) => {
    let body = "";
    req.on("data", (b) => {
      body += b;
    });
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      if (req.method === "GET") return res.end(JSON.stringify({ chats: [], queuePaused: paused }));
      asked.push(`${req.url} ${body}`);
      if (req.url === "/api/queue/pause") paused = (JSON.parse(body) as { paused: boolean }).paused;
      res.end(JSON.stringify(req.url === "/api/chat/stop" ? { stopped: true } : { paused }));
    });
  });
  await new Promise<void>((ok) => old.listen(0, "127.0.0.1", ok));
  const oldLive = `http://127.0.0.1:${(old.address() as AddressInfo).port}/api/live`;
  try {
    const base = mkdtempSync(join(tmpdir(), "kestrel-liveapi-"));
    const db = new DatabaseSync(join(base, "t.db"));
    migrate(db, join(base, "t.db"));
    const app = new Hono();
    mountLive(app, db, oldLive);
    const post = (path: string, body: unknown) =>
      app.request(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });

    assert.equal((await post("/api/live/stop", { chat: "rm -rf" })).status, 400);
    assert.deepEqual(asked, []);

    assert.deepEqual(await (await post("/api/live/stop", { chat: CHAT })).json(), { stopped: true });
    assert.deepEqual(asked, [`/api/chat/stop {"chat":"${CHAT}"}`]);

    asked.length = 0;
    await post("/api/live/stop", { chat: CHAT, all: true });
    assert.deepEqual(asked, ['/api/queue/pause {"paused":true}', `/api/chat/stop {"chat":"${CHAT}"}`]);
    const live = (await (await app.request("/api/live")).json()) as { paused: boolean; at: string };
    assert.equal(live.paused, true);
    assert.match(live.at, /^\d{4}-/); // the page's own time, not the cache's

    assert.deepEqual(await (await post("/api/live/pause", { paused: false })).json(), { paused: false });
  } finally {
    old.close();
  }
});

test("Stop reaches kestrel's own work at once; the nightly copy has none; the old setup's search goes to its server", async () => {
  const asked: string[] = [];
  const old = createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      if (req.method === "GET") return res.end(JSON.stringify({ chats: [] }));
      asked.push(String(req.url));
      res.writeHead(202).end(JSON.stringify({ stopping: true }));
    });
  });
  await new Promise<void>((ok) => old.listen(0, "127.0.0.1", ok));
  try {
    const base = mkdtempSync(join(tmpdir(), "kestrel-livestop-"));
    const db = new DatabaseSync(join(base, "t.db"));
    migrate(db, join(base, "t.db"));
    const app = new Hono();
    mountLive(app, db, `http://127.0.0.1:${(old.address() as AddressInfo).port}/api/live`);
    const stop = (work: string) =>
      app.request("/api/live/stop", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ work }),
      });
    const work = begin("research", "Research: a made-up question", "/research", { id: "made-up-research" });
    const copy = begin("backup", "The nightly copy of the database", "", { stoppable: false });
    const now = (await (await app.request("/api/live")).json()) as { now: { id: string; stoppable: boolean }[] };
    assert.deepEqual(
      now.now.map((a) => [a.id, a.stoppable]),
      [
        ["made-up-research", true],
        [copy.id, false],
      ],
    );

    assert.deepEqual(await (await stop("made-up-research")).json(), { stopped: true });
    assert.ok(work.signal.aborted, "its model and web calls end at once");
    work.end("failed", "the web search found nothing");
    assert.deepEqual([finished()[0]?.outcome, finished()[0]?.note], ["stopped", "you pressed Stop"]);
    assert.equal((await stop("made-up-research")).status, 409); // ended: nothing to stop

    assert.equal((await stop(copy.id)).status, 409);
    assert.ok(!copy.signal.aborted, "the copy is never left half made");
    copy.end("done");

    assert.equal((await stop("old-setup-search")).status, 202);
    assert.deepEqual(asked, ["/api/stop"]);
    assert.equal((await stop("../etc")).status, 400);
  } finally {
    old.close();
  }
});

test("Stop and Pause take only their own shapes; the old setup's chats are read leniently, one by one", async () => {
  const asked: string[] = [];
  const at = new Date().toISOString();
  const old = createServer((req, res) => {
    let body = "";
    req.on("data", (b) => {
      body += b;
    });
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      if (req.method !== "GET") {
        asked.push(`${req.url} ${body}`);
        return res.end("{}");
      }
      res.end(
        JSON.stringify({
          chats: [
            { id: "c1", title: "Made-up chat without steps", working: true, started: at, updated: at },
            {
              id: "c2",
              title: "Made-up chat",
              working: true,
              started: at,
              updated: at,
              steps: [{ at, kind: "say", text: "Hi" }],
            },
            "not a chat",
          ],
        }),
      );
    });
  });
  await new Promise<void>((ok) => old.listen(0, "127.0.0.1", ok));
  try {
    const base = mkdtempSync(join(tmpdir(), "kestrel-livezod-"));
    const db = new DatabaseSync(join(base, "t.db"));
    migrate(db, join(base, "t.db"));
    const app = new Hono();
    mountLive(app, db, `http://127.0.0.1:${(old.address() as AddressInfo).port}/api/live`);
    const post = (path: string, body: unknown) =>
      app.request(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    assert.equal((await post("/api/live/pause", { paused: "yes" })).status, 400);
    assert.equal((await post("/api/live/stop", { chat: CHAT, all: "yes" })).status, 400);
    assert.deepEqual(asked, []); // nothing reached the old setup
    const live = (await (await app.request("/api/live")).json()) as { chats: { id: string; steps: unknown[] }[] };
    assert.deepEqual(
      live.chats.map((c) => [c.id, c.steps.length]),
      [
        ["c1", 0],
        ["c2", 1],
      ],
    );
    // another address that doesn't answer shows nothing, not the first address's chats
    const other = new Hono();
    mountLive(other, db, "http://127.0.0.1:9/api/live");
    const none = (await (await other.request("/api/live")).json()) as { chats: unknown[]; queuePaused?: unknown };
    assert.deepEqual(none.chats, []);
  } finally {
    old.close();
  }
});

test("the old setup's search shows on Now as one card: its newest step, since its round began", async () => {
  const at = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
  const lines = [
    { at: at(70), text: "Search time done" },
    { at: at(9), text: "Search time (Search now): 2 searches to run" },
    { at: at(8), text: "made-up-site: searching Made-up market" },
    { at: at(1), text: "made-up-site: made-up-market: 2 scrolls for more, 40 ads" },
  ];
  // two addresses of one stand-in: the first searching, the second not
  const old = createServer((req, res) => {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ chats: [], queuePaused: false, searching: req.url === "/api/live", lines }));
  });
  await new Promise<void>((ok) => old.listen(0, "127.0.0.1", ok));
  try {
    const base = mkdtempSync(join(tmpdir(), "kestrel-oldsearch-"));
    const db = new DatabaseSync(join(base, "t.db"));
    migrate(db, join(base, "t.db"));
    const port = (old.address() as AddressInfo).port;
    const now = async (path: string) => {
      const app = new Hono();
      mountLive(app, db, `http://127.0.0.1:${port}${path}`);
      return ((await (await app.request("/api/live")).json()) as { now: Record<string, unknown>[] }).now;
    };
    assert.deepEqual(
      (await now("/api/live")).map((a) => [a.kind, a.title, a.started, a.steps]),
      [["search", "Search: The old setup's searches", lines[1].at, [lines[3]]]],
    );
    assert.deepEqual(await now("/api/live?idle"), []);
  } finally {
    old.close();
  }
  // a job search writes no round line: its steps count back to a pause of a quarter hour
  const steps = [
    { at: at(90), text: "Made-up jobs: 3 new jobs" },
    { at: at(4), text: "Made-up jobs: searching made-up-board" },
    { at: at(2), text: "Made-up jobs: made-up-board: 25 found (ok)" },
  ];
  assert.deepEqual(oldRound(steps), { started: steps[1].at, step: steps[2] });
  // a deep check or a follow-up that runs meanwhile writes to the same log: never the search's step
  const mixed = [
    ...steps,
    { at: at(1), text: "Deep check (job 42): reading the page" },
    { at: at(0), text: "Follow-up (job 7): starting" },
  ];
  assert.deepEqual(oldRound(mixed), { started: steps[1].at, step: steps[2] });
});
