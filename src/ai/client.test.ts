// The client against a stand-in model: every bad outcome becomes a value with its reason, and a refused call never
// reaches the door.
import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { callModel, chatModel, escapeRawBreaks, failureWords, type Outcome } from "./client.ts";
import { startStandIn } from "./stand-in.ts";

const Shape = z.object({ answer: z.string() });
const settings = (url: string) => ({ url, careful: "careful-model", fast: "fast-model", contextChars: 500 });
const ask = { model: "careful-model", system: "answer json", prompt: "made-up question", timeoutMs: 1500 };

test("Stop ends a model's answer at once, and the door hears the caller hang up", async () => {
  const s = await startStandIn(() => ({ content: '{"answer": "too late"}', delayMs: 3000 }));
  const stop = new AbortController();
  const started = Date.now();
  setTimeout(() => stop.abort(), 50);
  const got = await callModel({ ...settings(s.url), signal: stop.signal }, { ...ask, timeoutMs: 5000 }, Shape);
  assert.ok(!got.ok && got.why === "stopped");
  assert.ok(Date.now() - started < 1000, "it ended with the Stop, not at the answer");
  for (let i = 0; i < 50 && s.hungUp() === 0; i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal(s.hungUp(), 1); // oMLX ends an answer whose caller left: the model is free again
  // a call made after the Stop never reaches the door
  const after = await callModel({ ...settings(s.url), signal: stop.signal }, ask, Shape);
  assert.ok(!after.ok && after.why === "stopped");
  assert.equal(s.calls(), 1);
  await s.close();
  assert.equal(failureWords("stopped"), "You stopped it.");
});

test("a good streamed answer comes back parsed, with its time and tokens", async () => {
  const s = await startStandIn(() => ({ content: '{"answer": "made-up"}' }));
  const got = await callModel(settings(s.url), ask, Shape);
  await s.close();
  assert.ok(got.ok);
  assert.equal(got.value.answer, "made-up");
  assert.equal(got.tokensOut, 9);
});

test("an answer in the wrong shape fails with the field named", async () => {
  const s = await startStandIn(() => ({ content: '{"wrong": 1}' }));
  const got = await callModel(settings(s.url), ask, Shape);
  await s.close();
  assert.ok(!got.ok && got.why === "shape");
  assert.match(got.detail, /answer/);
});

test("raw line breaks inside a string are repaired before the parse gives up; outside strings nothing moves", async () => {
  const s = await startStandIn(() => ({ content: '{"answer": "Dear team,\n\nHello and \\"thanks\\".\tBest"}' }));
  const got = await callModel(settings(s.url), ask, Shape);
  await s.close();
  assert.ok(got.ok);
  assert.equal(got.value.answer, 'Dear team,\n\nHello and "thanks".\tBest');
  assert.equal(escapeRawBreaks('{\n "a": "x\ty",\n "b": 1\n}'), '{\n "a": "x\\ty",\n "b": 1\n}');
});

test("a model that runs out of room while thinking says so, so the budget gets raised", async () => {
  const s = await startStandIn(() => ({ content: "", finish: "length" }));
  const got = await callModel(settings(s.url), ask, Shape);
  const chat = await chatModel(settings(s.url), { ...ask, messages: [{ role: "user", content: ask.prompt }] });
  await s.close();
  assert.ok(!got.ok && got.why === "out-of-room");
  assert.match(got.detail, /whole answer thinking/); // the calls log's hint, for me as a developer
  assert.ok(!chat.ok && chat.why === "out-of-room");
});

test("an error the door sends inside the stream fails the answer, never half an answer kept as whole", async () => {
  // oMLX, once it has answered 200, reports a failure in the stream: a prompt too big for the memory left, a
  // generation that broke off. The words before it are half an answer
  const s = await startStandIn(() => ({
    content: "It reads two million words, and it",
    error: "made-up memory limit",
  }));
  const chat = await chatModel(settings(s.url), { ...ask, messages: [{ role: "user", content: ask.prompt }] });
  const shaped = await callModel(settings(s.url), ask, Shape);
  await s.close();
  assert.ok(!chat.ok && chat.why === "broke");
  assert.match(chat.detail, /after 34 characters: made-up memory limit/); // the calls log's hint, never the words
  assert.ok(!shaped.ok && shaped.why === "broke");
  assert.equal(
    failureWords("broke", "Ask again, or ask in fewer words"),
    "The computer's model stopped with an error. Ask again, or ask in fewer words.",
  );
});

test("each failure reads as plain words with what to do next, never a developer's hint", () => {
  const outcomes: Outcome[] = [
    "unlisted",
    "too-long",
    "down",
    "timeout",
    "refusal",
    "out-of-room",
    "shape",
    "broke",
    "stopped",
  ];
  for (const why of outcomes) {
    const said = failureWords(why, "Ask again");
    assert.match(said, /^[A-Z].*[.?]$/, why); // a sentence of its own
    assert.doesNotMatch(said, /max tokens|status|detail|door answered|refusal|out-of-room/i, why);
  }
  assert.equal(
    failureWords("out-of-room", "Ask again, or ask in fewer words"),
    "The model ran out of room while it thought. Ask again, or ask in fewer words.",
  );
  assert.equal(failureWords("down"), "The computer's model isn't answering: is oMLX open?");
  assert.equal(failureWords("timeout", "Check again"), "The model took too long, so kestrel stopped it. Check again.");
});

test("a slow model becomes a timeout; a refusal and a down door name themselves", async () => {
  const slow = await startStandIn(() => ({ content: '{"answer":"late"}', delayMs: 3000 }));
  const late = await callModel(settings(slow.url), ask, Shape);
  await slow.close();
  assert.ok(!late.ok && late.why === "timeout");
  const empty = await startStandIn(() => ({ content: "" }));
  const refusal = await callModel(settings(empty.url), ask, Shape);
  await empty.close();
  assert.ok(!refusal.ok && refusal.why === "refusal");
  const down = await callModel(settings("http://127.0.0.1:1"), ask, Shape);
  assert.ok(!down.ok && down.why === "down");
});

test("an unlisted model and a too-long request are refused before any call", async () => {
  const s = await startStandIn(() => ({ content: '{"answer":"never"}' }));
  const unlisted = await callModel(settings(s.url), { ...ask, model: "made-up-model" }, Shape);
  assert.ok(!unlisted.ok && unlisted.why === "unlisted");
  const long = await callModel(settings(s.url), { ...ask, prompt: "x".repeat(600) }, Shape);
  assert.ok(!long.ok && long.why === "too-long");
  assert.equal(s.calls(), 0);
  await s.close();
});
