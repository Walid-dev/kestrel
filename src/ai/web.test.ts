// The web search tries once more after a refusal, two empty answers are empty, and one refused both times says it
// failed; the page reader opens public addresses only, after resolving and through redirects, and its HEAD asks with
// the reader's own User-Agent. A made-up door on this computer, made-up names and addresses.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { fetchPage, fetchPublic, isAdUrl, publicUrl, READER_AGENT, type Reach, searchWeb, webSearch } from "./web.ts";

async function door(answers: { status: number; body: unknown }[]) {
  let calls = 0;
  const asked: unknown[] = [];
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => {
      raw += c;
    });
    req.on("end", () => {
      asked.push(JSON.parse(raw || "{}"));
      const a = answers[Math.min(calls, answers.length - 1)];
      calls++;
      res.writeHead(a.status, { "content-type": "application/json" });
      res.end(JSON.stringify(a.body));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as AddressInfo;
  return {
    settings: { url: `http://127.0.0.1:${port}/v1`, careful: "m", fast: "m", contextChars: 1000 },
    calls: () => calls,
    asked: () => asked,
    close: () => server.close(),
  };
}

test("a refused search is tried once more, and the second answer counts", async () => {
  const d = await door([
    { status: 500, body: { ok: false, error: { message: "busy" } } },
    { status: 200, body: { ok: true, results: [{ title: "Teapots", url: "https://example.com/t", snippet: "Tea." }] } },
  ]);
  const hits = await searchWeb(d.settings, "teapots", 5);
  assert.deepEqual(hits, [{ title: "Teapots", url: "https://example.com/t", snippet: "Tea." }]);
  assert.equal(d.calls(), 2);
  d.close();
});

// the first live Shopping run: DuckDuckGo answered with Bing's ads among its results, and they were read as reviews
const AD =
  "https://www.bing.com/aclick?ld=e8PKrkzBngJtbdZzo7X3T24TVUCUwt3k33-WCKF0jJIpoTiqiFpsLrzZ_4Qd1iyoyne1TZQjf9IFcvq&u=aHR0cHMlM2ElMmYlMmZ3d3cuY29uc3VtZXJwaWNrcy5vcmc";
test("ads and tracking redirects never come back from a search, for every app", async () => {
  const d = await door([
    {
      status: 200,
      body: {
        ok: true,
        results: [
          {
            title: "The Best Robot Vacuum For Pet Hair | Vacuum Wars",
            url: "https://vacuumwars.com/best/",
            snippet: "",
          },
          { title: "Robot Vacuums For Pet Hair - Top 5 Robot Vacuums 2026", url: AD, snippet: "Ad" },
          { title: "Black Friday Sale for Winter Jackets", url: "https://www.bing.com/aclk?ld=x", snippet: "" },
          { title: "Deal", url: "https://www.awin1.com/cread.php?awinmid=1", snippet: "" },
          { title: "Ad", url: "https://duckduckgo.com/y.js?ad_domain=x", snippet: "" },
        ],
      },
    },
  ]);
  const hits = await searchWeb(d.settings, "best robot vacuum pet hair", 5);
  assert.deepEqual(
    hits.map((h) => h.url),
    ["https://vacuumwars.com/best/"],
  );
  // bing.com's own pages and a review that happens to sit under a path with "url" in it are not ads
  assert.equal(isAdUrl("https://www.bing.com/search?q=x"), false);
  assert.equal(isAdUrl("https://reviews.example/url-shorteners"), false);
  assert.equal(isAdUrl("https://www.google.com/url?q=https://x.example"), true);
  d.close();
});

test("two empty answers are empty, after two tries only", async () => {
  const d = await door([{ status: 200, body: { ok: true, results: [] } }]);
  assert.deepEqual(await searchWeb(d.settings, "nothing", 5), []);
  assert.equal(d.calls(), 2);
  d.close();
});

test("a search refused both times says it failed; an empty one says only that it found nothing (the News bug)", async () => {
  // oMLX answers a failed search 200 with ok false (its search engine rate limited it): that is a failure, never
  // "nothing found", or the model says the web had nothing on it
  const refused = await door([
    { status: 200, body: { ok: false, error: { code: "rate_limited", message: "made-up engine rate limited it" } } },
  ]);
  assert.deepEqual(await webSearch(refused.settings, "teapots", 5), { hits: [], failed: "it didn't go through" });
  assert.equal(refused.calls(), 2);
  refused.close();
  const empty = await door([
    { status: 200, body: { ok: false, error: { message: "busy" } } },
    { status: 200, body: { ok: true, results: [] } },
  ]);
  assert.deepEqual(await webSearch(empty.settings, "teapots", 5), { hits: [], failed: "" });
  empty.close();
});

// a made-up internet: names resolve as listed, and a HEAD answers a redirect where one is listed
const reach = (names: Record<string, string[]>, moves: Record<string, string> = {}): Reach => ({
  resolve: async (host) => names[host] ?? [],
  head: async (url) => (moves[url] ? { status: 302, location: moves[url] } : { status: 200, location: null }),
});
const PUBLIC = { "example.com": ["93.184.215.14"], "www.example.com": ["2606:2800:21f:cb07:6820:80da:af6b:8b2c"] };

test("the page reader refuses this computer, the home network and the tailnet, by name, by address and by redirect", async () => {
  const internet = reach(
    { ...PUBLIC, "sneaky.example.com": ["93.184.215.14", "192.168.0.10"] },
    { "https://example.com/moved": "https://127.0.0.1:8790/api/live", "https://example.com/next": "/page" },
  );
  for (const url of [
    "https://localhost/",
    "https://printer.local/",
    "https://db.internal/x",
    "https://made-up.tail0000.ts.net/",
    "https://router/",
    "https://127.0.0.1:8790/",
    "https://10.0.0.5/",
    "https://172.20.1.1/",
    "https://192.168.1.2/",
    "https://169.254.169.254/latest",
    "https://100.100.1.1/",
    "https://[::1]/",
    "https://[fe80::1]/",
    "https://[fd00::1]/",
    "https://[::ffff:127.0.0.1]/",
    "http://[::127.0.0.1]/", // IPv4-compatible (review)
    "https://[::ffff:0:7f00:1]/", // IPv4-translated (review)
    "https://[2002:7f00:1::]/", // 6to4 (review)
    "https://[2001:0:4136:e378::1]/", // Teredo
    "https://sneaky.example.com/", // one of its addresses is at home
    "https://example.com/moved", // redirected home
    "https://nowhere.example.com/", // resolves to nothing
    "ftp://example.com/file",
    "not a link",
  ])
    await assert.rejects(publicUrl(url, internet), /isn't on the public web|doesn't resolve|can't be read/, url);
  assert.equal(await publicUrl("https://example.com/a", internet), "https://example.com/a");
  assert.equal(await publicUrl("https://example.com/next", internet), "https://example.com/page");
  assert.equal(await publicUrl("http://www.example.com/", internet), "http://www.example.com/");
});

test("a refused address never reaches the door; a public one goes as its redirects end", async () => {
  const d = await door([
    { status: 200, body: { ok: true, content: "A teapot is a vessel for steeping tea leaves.\n" } },
  ]);
  const internet = reach(PUBLIC, { "https://example.com/old": "https://www.example.com/new" });
  try {
    await assert.rejects(fetchPage(d.settings, "https://127.0.0.1:8790/", 8000, internet), /public web/);
    assert.equal(d.calls(), 0);
    assert.match(await fetchPage(d.settings, "https://example.com/old", 8000, internet), /steeping tea/);
    assert.equal(d.calls(), 1);
    assert.deepEqual(d.asked(), [{ url: "https://www.example.com/new" }]);
  } finally {
    d.close();
  }
});

test("the guard's HEAD asks as the reader that reads the page: its own User-Agent, never Node's default", async () => {
  const agents: string[] = [];
  const internet: Reach = {
    resolve: async () => ["93.184.215.14"],
    head: async (_url, agent) => {
      agents.push(agent);
      return { status: 200, location: null };
    },
  };
  const got = await fetchPublic("https://example.com/page", {
    agent: "made-up-reader/1.0",
    net: { reach: internet, fetch: (async () => new Response("a made-up page")) as typeof fetch },
  });
  assert.equal(got.ok, true);
  assert.deepEqual(agents, ["made-up-reader/1.0"]);
  // with no agent named, the HEAD and the read both go as the plain reader
  await fetchPublic("https://example.com/feed", {
    net: { reach: internet, fetch: (async () => new Response("a made-up feed")) as typeof fetch },
  });
  await publicUrl("https://example.com/", internet);
  assert.deepEqual(agents, ["made-up-reader/1.0", READER_AGENT, READER_AGENT]);
});
