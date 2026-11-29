// Update this lesson's doors, called as the lesson page calls them, with a lesson id that holds ":" and "/" as the
// imported ones do: the proposal reads back, Approve writes it and keeps the old version, Restore brings that back, a
// lesson of my own is refused in words, and a door with nothing to act on says so. Made-up lessons and pages only.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { Hono } from "hono";
import { startStandIn } from "../ai/stand-in.ts";
import { migrate } from "../db/migrate.ts";
import { addLesson, addPack } from "../domain/learn/lessons.ts";
import { startUpdate } from "../domain/learn/update.ts";
import type { Settings } from "../platform/config.ts";
import type { LessonVersion, UpdateView } from "../shared/lesson-update.ts";
import { mountLearn } from "./learn.ts";

const PAGE = `Fenwick 2.0 renames the warm tier to the near tier. ${"Every change is listed with its date. ".repeat(12)}`;

test("the proposal reads back, Approve keeps the old version, Restore brings it back; refusals come in words", async () => {
  const db = new DatabaseSync(":memory:");
  migrate(db, ":memory:");
  const standIn = await startStandIn(() => ({
    content: JSON.stringify({
      verdict: "update",
      checked: "Read the release notes of Fenwick 2.0.",
      changes: [{ line: "L2", text: "Fenwick keeps a near tier.", why: "2.0 renamed it.", sources: [1] }],
    }),
  }));
  const settings = {
    models: { url: standIn.url, careful: "careful-model", fast: "fast-model", contextChars: 200_000 },
  } as Settings;
  const app = new Hono();
  mountLearn(app, db, settings);
  const pack = addPack(db, "Made-up caches");
  const id = "guide:made-up-caches/fenwick";
  addLesson(
    db,
    pack,
    "Fenwick cache tiers",
    { short: "Fenwick keeps two tiers.", say: ["Fenwick keeps a warm tier."] },
    1,
    id,
  );
  const at = `/api/learn/lessons/${encodeURIComponent(id)}`;
  const call = async <T>(path: string, method = "GET") => {
    const res = await app.request(path, { method });
    return { status: res.status, body: (await res.json()) as T & { error?: string } };
  };

  assert.deepEqual((await call<{ update: UpdateView | null }>(`${at}/update`)).body, { update: null });
  assert.equal((await call<{ mine: boolean }>(at)).body.mine, false);
  const web = {
    search: async () => [{ title: "Made-up notes", url: "https://fenwick.example/releases", snippet: "" }],
    read: async () => PAGE,
  };
  await startUpdate(db, settings, id, { web, gapMs: 0 }).done;
  await standIn.close();
  const ready = (await call<{ update: UpdateView }>(`${at}/update`)).body.update;
  assert.equal(ready.state, "ready");
  assert.deepEqual(
    ready.proposal?.changes.map((c) => [c.before, c.after]),
    [["Fenwick keeps a warm tier.", "Fenwick keeps a near tier."]],
  );
  assert.equal("body" in (ready.proposal ?? {}), false); // the page gets the changes, never the whole new body

  const approved = await call<{ lesson: { body: { say: string[] } } }>(`${at}/update/approve`, "POST");
  assert.equal(approved.status, 200);
  assert.deepEqual(approved.body.lesson.body.say, ["Fenwick keeps a near tier."]);
  const versions = (await call<{ versions: LessonVersion[] }>(`${at}/versions`)).body.versions;
  assert.deepEqual(
    versions.map((v) => [v.reason, v.short]),
    [["update", "Fenwick keeps two tiers."]],
  );
  const restored = await call<{ lesson: { body: { say: string[] } } }>(
    `${at}/versions/${versions[0].id}/restore`,
    "POST",
  );
  assert.deepEqual(restored.body.lesson.body.say, ["Fenwick keeps a warm tier."]);

  // nothing to act on, a version that isn't there, a lesson of my own: each refused with its reason
  assert.deepEqual(await call(`${at}/update`, "DELETE"), { status: 400, body: { error: "no update to discard" } });
  assert.equal((await call(`${at}/versions/nope/restore`, "POST")).body.error, "no such version of this lesson");
  const answers = addPack(db, "A made-up interview", "answer-pack");
  addLesson(db, answers, "Why did you pick cedar?", { say: ["Cedar stays light."] }, 1, "answers:made-up/cedar");
  const mine = `/api/learn/lessons/${encodeURIComponent("answers:made-up/cedar")}`;
  assert.equal((await call<{ mine: boolean }>(mine)).body.mine, true);
  const refused = await call(`${mine}/update`, "POST");
  assert.equal(refused.status, 400);
  assert.match(refused.body.error ?? "", /a lesson of my own stays off the web/);
});
