// Finding offers on a made-up region, a stand-in search and the store fixtures: a link store gets its search link with
// no search; a mismatch is kept apart; a blocked store keeps its link; a brand store the region doesn't list is never
// read; the run's search cap leaves unsearched rows; Best price goes only to a verified new total from the page's data,
// never to a price read from its words; every reading is kept; Run again while a page doesn't open keeps its reading.
// A store the plain reader turned away is read once in the agent's Chrome (one tab, a few at most): a price read there
// becomes the row, a human check sets the store aside with its link, a tab that could not read the page leaves the row
// as it was, and a robots.txt ask is never read there. The door is asked before the first second read, so a browser
// that is not running reads nothing, and a product with no maker code takes the second read page's codes.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { none, Pacer, readStorePage, type StoreRead, type Wanted } from "../../ai/shopping/product-data.ts";
import type { Hit, Reach } from "../../ai/web.ts";
import { migrate } from "../../db/migrate.ts";
import { MADE_UP_NEED } from "./made-up.ts";
import { findOffers, type OfferDeps, type ShopStore } from "./offers.ts";
import type { Region } from "./region.ts";
import { scrubContext } from "./scrub.ts";
import { addWant, getProduct, offersOf, productsOf, readingsOf, saveProduct, updateWant } from "./store.ts";
import { wantView } from "./view.ts";

const fixture = (name: string) => readFileSync(new URL(`../../ai/shopping/fixtures/${name}`, import.meta.url), "utf8");
const store = (d: string, read: "page" | "link" = "page") => ({
  domain: d,
  name: d.split(".")[0].replace("store-", "Store ").toUpperCase(),
  groups: ["electronics"],
  read,
  searchUrl: `https://${d}/search?q={q}`,
  ...(read === "link" ? { why: "turned a plain reader away" } : {}),
});
const REGION: Region = {
  key: "xx",
  name: "Made-up",
  currency: "CAD",
  searchWords: "",
  stores: [
    store("store-a.example"),
    store("store-b.example"),
    store("store-c.example"),
    store("store-d.example", "link"),
    store("store-e.example"),
    store("store-f.example"),
  ],
  brandStores: {},
  tagRules: {},
  linkTools: [],
  modelRules: [],
  reviewSources: [],
};
const PAGES: Record<string, { status?: number; body: string }> = {
  "https://store-a.example/p/brisk-r7-c": { body: fixture("jsonld-sale.html") },
  "https://store-b.example/brisk-r7": {
    body: '<html lang="en"><head><title>Brisk R7-C | Store B</title></head><body><h1>Brisk R7-C Robot Vacuum</h1><p>Now $399.99 Was $599.99</p></body></html>',
  },
  "https://store-c.example/item/r7c": { status: 403, body: "no" },
  "https://store-e.example/p/brisk-r7-plus": {
    body: '<html lang="en"><head><title>Brisk R7 Plus | Store E</title><script type="application/ld+json">{"@type":"Product","name":"Brisk R7 Plus","sku":"R7P","offers":{"@type":"Offer","price":"529","priceCurrency":"CAD"}}</script></head><body><h1>Brisk R7 Plus</h1></body></html>',
  },
  "https://brisk.example/r7": { body: fixture("jsonld-sale.html") },
};
const HITS: Record<string, Hit> = {
  "store-a.example": {
    title: "Brisk R7-C Robot Vacuum | Store A",
    url: "https://store-a.example/p/brisk-r7-c",
    snippet: "$1 today only",
  },
  "store-b.example": { title: "Brisk R7-C | Store B", url: "https://store-b.example/brisk-r7", snippet: "" },
  "store-c.example": { title: "Brisk R7-C", url: "https://store-c.example/item/r7c", snippet: "" },
  "store-e.example": { title: "Brisk R7 Plus", url: "https://store-e.example/p/brisk-r7-plus", snippet: "" },
};

function setup(cap = 24) {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  migrate(db, ":memory:");
  const want = addWant(db, { words: "a robot vacuum", budget: 600, note: "made-up note" });
  updateWant(db, want, { state: "done", need: MADE_UP_NEED, job: null });
  saveProduct(db, want, {
    key: "brisk r7",
    name: "Brisk R7",
    brand: "Brisk",
    models: ["R7-C"],
    facts: {},
    words: { why: [], tradeoff: null, notFor: null, pros: [], cons: [], skip: [] },
    usual: null,
    evidence: { sources: 2, a: 1, b: 1, newest: null, thin: false, old: false, refs: [] },
  });
  const asked: string[] = [];
  const fetched: string[] = [];
  let left = cap;
  const reach: Reach = { resolve: async () => ["93.184.215.14"], head: async () => ({ status: 200, location: null }) };
  const get = (async (input: string | URL | Request) => {
    const url = String(input);
    fetched.push(url);
    const page = PAGES[url] ?? { status: 404, body: "" };
    return new Response(page.body, { status: page.status ?? 200 });
  }) as typeof fetch;
  const pacer = new Pacer({ sleep: async () => {} });
  const deps: OfferDeps = {
    region: REGION,
    read: true,
    search: async (q) => {
      if (left-- <= 0) return null;
      asked.push(q);
      const site = /site:(\S+)/.exec(q)?.[1];
      return site
        ? HITS[site]
          ? [HITS[site]]
          : []
        : [{ title: "Brisk R7 by Brisk", url: "https://brisk.example/r7", snippet: "" }];
    },
    readPage: (url, wanted, s): Promise<StoreRead> =>
      readStorePage(url, wanted, {
        currency: "CAD",
        storeName: s.name,
        net: { reach, fetch: get },
        pacer,
        textPrice: async () => ({
          price: { amount: 399.99, words: "Now $399.99" },
          regular: { amount: 599.99, words: "Was $599.99" },
          currency: "CAD",
        }),
      }),
    scrub: scrubContext({ words: "a robot vacuum", budget: 600, note: "made-up note" }, MADE_UP_NEED),
    now: () => new Date("2026-11-25T12:00:00Z"),
  };
  return { db, want, deps, asked, fetched };
}

test("each store in its state: read, link, blocked, mismatch; a brand store nobody listed is never read", async () => {
  const { db, want, deps, asked, fetched } = setup();
  const [p] = productsOf(db, want);
  const got = await findOffers(db, [p], MADE_UP_NEED, deps);
  assert.deepEqual(got, { read: 2, links: 2, blocked: 1, unsearched: 0, mismatch: 1 });
  const rows = Object.fromEntries(offersOf(db, p.id).map((o) => [o.store, o]));
  assert.equal(rows["store-d.example"].read, "link");
  // its link searches the brand and the model, never a bare code
  assert.equal(rows["store-d.example"].url, "https://store-d.example/search?q=Brisk%20R7-C");
  assert.ok(!asked.some((q) => q.includes("store-d")), "a link store costs no search");
  assert.equal(rows["store-c.example"].read, "blocked");
  assert.equal(rows["store-c.example"].url, "https://store-c.example/item/r7c");
  assert.equal(rows["store-e.example"].read, "mismatch");
  assert.equal(rows["store-a.example"].method, "jsonld");
  assert.equal(rows["store-b.example"].method, "text");
  // Store F has no page in its search; the first, open search found only the brand's own site, which the region
  // doesn't list, so it is never read and Store F keeps its search link
  assert.equal(rows["store-f.example"].read, "link");
  assert.match(rows["store-f.example"].why, /no page/);
  assert.ok(!fetched.some((u) => u.includes("brisk.example")), "an open search's brand store is never read");
  // the searches: one open search first (the brand and the model), then one per readable store, scrubbed (nothing of
  // my budget or note)
  assert.deepEqual(asked, [
    '"Brisk R7-C"',
    '"Brisk R7-C" site:store-a.example',
    '"Brisk R7-C" site:store-b.example',
    '"Brisk R7-C" site:store-c.example',
    '"Brisk R7-C" site:store-e.example',
    '"Brisk R7-C" site:store-f.example',
  ]);
  // Best price: the verified total from the page's data, never the cheaper price read from the words
  const view = wantView(db, want);
  const r7 = [...(view?.products ?? []), ...(view?.also ?? [])][0];
  assert.equal(r7.best?.store, "store-a.example");
  assert.equal(r7.best?.total, 44999);
  // every reading kept: the data price and the words' price, each with its method
  assert.deepEqual(
    readingsOf(db, p.id)
      .map((r) => [r.store, r.method, r.price])
      .sort(),
    [
      ["store-a.example", "jsonld", 44999],
      ["store-b.example", "text", 39999],
    ],
  );
  // Run again while Store A's page doesn't open: the offer already read there keeps its reading
  const timedOut: StoreRead = {
    read: "unreadable",
    method: "",
    price: null,
    regular: null,
    shipping: null,
    currency: "",
    stock: "unknown",
    condition: "new",
    seller: "",
    pickup: null,
    validUntil: null,
    gtin: null,
    words: "",
    why: "the page didn't open (a time-out)",
    offline: true,
  };
  await findOffers(db, [p], MADE_UP_NEED, {
    ...deps,
    readPage: async (url, wanted, s) => (url.includes("store-a") ? timedOut : deps.readPage(url, wanted, s)),
  });
  const kept = offersOf(db, p.id).find((o) => o.store === "store-a.example");
  assert.deepEqual([kept?.read, kept?.price], ["ok", 44999]);
});

test("the run's search cap leaves the stores after it unsearched, each with its search link", async () => {
  const { db, want, deps, asked } = setup(2);
  const [p] = productsOf(db, want);
  const got = await findOffers(db, [p], MADE_UP_NEED, deps);
  assert.equal(asked.length, 2);
  assert.equal(got.unsearched, 4);
  const unsearched = offersOf(db, p.id).filter((o) => o.read === "unsearched");
  assert.deepEqual(unsearched.map((o) => o.store).sort(), [
    "store-b.example",
    "store-c.example",
    "store-e.example",
    "store-f.example",
  ]);
  assert.match(unsearched[0].url, /\/search\?q=Brisk%20R7-C$/);
  // with store reading off, every store is a link at once, and nothing is searched
  const off = setup();
  const [q] = productsOf(off.db, off.want);
  const none = await findOffers(off.db, [q], MADE_UP_NEED, { ...off.deps, read: false });
  assert.deepEqual([none.links, off.asked.length], [6, 0]);
});

test("a verified brand store is searched in the second pass and read; a look-alike, another region's page or a redirect off its set never counts", async () => {
  const { db, want, deps, asked, fetched } = setup();
  const [p] = productsOf(db, want);
  const reach: Reach = { resolve: async () => ["93.184.215.14"], head: async () => ({ status: 200, location: null }) };
  const pages: Record<string, { status?: number; location?: string; body?: string }> = {
    "https://brisk.example/xx/en/p/r7-c": { body: fixture("jsonld-sale.html") },
  };
  const get = (async (input: string | URL | Request) => {
    const url = String(input);
    fetched.push(url);
    const page = pages[url];
    if (!page) return new Response("", { status: 404 });
    return new Response(page.body ?? "", {
      status: page.status ?? 200,
      headers: page.location ? { location: page.location } : {},
    });
  }) as typeof fetch;
  const site = {
    brand: "Brisk",
    how: "wikidata" as const,
    store: "https://brisk.example/xx/en/",
    domains: ["brisk.example"],
    path: "/xx/en/",
    local: true,
    readable: true,
    checked: "2026-11-25T12:00:00.000Z",
  };
  const brand: OfferDeps = {
    ...deps,
    site: (b) => (b === "Brisk" ? site : null),
    search: async (q) => {
      asked.push(q);
      if (q.includes("site:brisk.example"))
        return [
          { title: "Brisk R7-C | Brisk US", url: "https://brisk.example/us/en/p/r7-c", snippet: "" },
          { title: "Brisk R7-C | Brisk deals", url: "https://brisk-deals.example/p/r7-c", snippet: "" },
          { title: "Brisk R7-C | Brisk", url: "https://brisk.example/xx/en/p/r7-c", snippet: "" },
        ];
      return q.includes("site:") ? [] : [{ title: "Brisk R7 by Brisk", url: "https://brisk.example/r7", snippet: "" }];
    },
    readPage: (url, wanted, s) =>
      readStorePage(url, wanted, {
        currency: "CAD",
        storeName: s.name,
        net: { reach, fetch: get },
        pacer: new Pacer({ sleep: async () => {} }),
        ...(s.sites ? { sites: s.sites } : {}),
      }),
  };
  await findOffers(db, [p], MADE_UP_NEED, brand);
  // the first pass is the open search, never the brand's store; the store is searched in the second, before the others
  assert.equal(asked[0], '"Brisk R7-C"');
  assert.equal(asked[1], '"Brisk R7-C" site:brisk.example');
  const row = () => offersOf(db, p.id).find((o) => o.store === "brisk.example");
  // only its page under the region's path was read; its row is read like any store's
  assert.deepEqual([row()?.url, row()?.read, row()?.price], ["https://brisk.example/xx/en/p/r7-c", "ok", 44999]);
  assert.ok(!fetched.some((u) => u.includes("/us/en/") || u.includes("brisk-deals") || u.endsWith("/r7")));
  // the same page, moved off the brand's official set: a mismatch, never a price
  pages["https://brisk.example/xx/en/p/r7-c"] = { status: 301, location: "https://brisk-outlet.example/p/r7-c" };
  pages["https://brisk-outlet.example/p/r7-c"] = { body: fixture("jsonld-sale.html") };
  await findOffers(db, [p], MADE_UP_NEED, brand);
  assert.deepEqual([row()?.read, row()?.why], ["mismatch", "the page's redirects end outside the brand's own site"]);
});

// a plain reader over made-up pages: the same reader the run uses, its fetch made up here (the run's readPage reads the
// module's pages; a test that changes a page builds its reader on the changed set)
const readerOn = (pages: Record<string, { status?: number; body: string }>) => {
  const reach: Reach = { resolve: async () => ["93.184.215.14"], head: async () => ({ status: 200, location: null }) };
  const get = (async (input: string | URL | Request) => {
    const url = String(input);
    const page = pages[url] ?? { status: 404, body: "" };
    return new Response(page.body, { status: page.status ?? 200 });
  }) as typeof fetch;
  return (url: string, wanted: Wanted, s: ShopStore): Promise<StoreRead> =>
    readStorePage(url, wanted, {
      currency: "CAD",
      storeName: s.name,
      net: { reach, fetch: get },
      pacer: new Pacer({ sleep: async () => {} }),
      textPrice: async () => ({
        price: { amount: 399.99, words: "Now $399.99" },
        regular: { amount: 599.99, words: "Was $599.99" },
        currency: "CAD",
      }),
    });
};
// what the agent's Chrome comes back with: a price read on the page it opened
const okInBrowser = (url: string, price: number): StoreRead => ({
  read: "ok",
  method: "jsonld",
  price,
  regular: null,
  shipping: null,
  currency: "CAD",
  stock: "in",
  condition: "new",
  seller: "",
  pickup: null,
  validUntil: null,
  gtin: null,
  words: "",
  why: "",
  url,
});

test("a store the plain reader turned away is read once in the agent's Chrome, and its row becomes the reading", async () => {
  const { db, want, deps } = setup();
  const [p] = productsOf(db, want);
  const calls: string[] = [];
  const got = await findOffers(db, [p], MADE_UP_NEED, {
    ...deps,
    browserGapMs: 0,
    browser: async (url) => {
      calls.push(url);
      return okInBrowser(url, 41999);
    },
  });
  // only the blocked store's page goes to the tab, once
  assert.deepEqual(calls, ["https://store-c.example/item/r7c"]);
  assert.deepEqual(got, { read: 3, links: 2, blocked: 0, unsearched: 0, mismatch: 1 });
  const row = offersOf(db, p.id).find((o) => o.store === "store-c.example");
  assert.deepEqual([row?.read, row?.url, row?.price], ["ok", "https://store-c.example/item/r7c", 41999]);
});

test("a human check, even in the agent's Chrome, sets the store aside with its link and the run goes on", async () => {
  const { db, want, deps } = setup();
  const [p] = productsOf(db, want);
  let calls = 0;
  const got = await findOffers(db, [p], MADE_UP_NEED, {
    ...deps,
    browserGapMs: 0,
    browser: async () => {
      calls++;
      return none(
        "blocked",
        "a human check stopped the page, even in the agent's browser: the store is set aside with its link",
      );
    },
  });
  assert.equal(calls, 1);
  // the other stores are read as before: the set-aside store costs the run nothing more
  assert.deepEqual(got, { read: 2, links: 2, blocked: 1, unsearched: 0, mismatch: 1 });
  const row = offersOf(db, p.id).find((o) => o.store === "store-c.example");
  // the row stays as the plain reader left it: set aside, with its link
  assert.equal(row?.read, "blocked");
  assert.equal(row?.url, "https://store-c.example/item/r7c");
  assert.match(row?.why ?? "", /it answered 403/);
});

test("a tab that could not read the page leaves the row as the plain reader left it", async () => {
  const { db, want, deps } = setup();
  const [p] = productsOf(db, want);
  let calls = 0;
  const got = await findOffers(db, [p], MADE_UP_NEED, {
    ...deps,
    browserGapMs: 0,
    browser: async () => {
      calls++;
      return null;
    },
  });
  assert.equal(calls, 1);
  assert.deepEqual(got, { read: 2, links: 2, blocked: 1, unsearched: 0, mismatch: 1 });
  const row = offersOf(db, p.id).find((o) => o.store === "store-c.example");
  assert.deepEqual([row?.read, row?.url], ["blocked", "https://store-c.example/item/r7c"]);
  assert.match(row?.why ?? "", /it answered 403/);
});

test("a store that asked readers to stay off in its robots.txt is never read in the agent's Chrome", async () => {
  const { db, want, deps } = setup();
  const [p] = productsOf(db, want);
  const pages = { ...PAGES, "https://store-c.example/robots.txt": { body: "User-agent: *\nDisallow: /\n" } };
  const calls: string[] = [];
  const got = await findOffers(db, [p], MADE_UP_NEED, {
    ...deps,
    browserGapMs: 0,
    browser: async (url) => {
      calls.push(url);
      return okInBrowser(url, 41999);
    },
    readPage: readerOn(pages),
  });
  // the ask stands: no second read
  assert.deepEqual(calls, []);
  assert.deepEqual(got, { read: 2, links: 2, blocked: 1, unsearched: 0, mismatch: 1 });
  const row = offersOf(db, p.id).find((o) => o.store === "store-c.example");
  assert.equal(row?.read, "blocked");
  assert.match(row?.why ?? "", /robots\.txt/);
});

test("one run reads no more than a few blocked stores in the agent's Chrome, one tab at a time", async () => {
  const { db, want, deps } = setup();
  const [p] = productsOf(db, want);
  // seven stores that all turn the plain reader away
  const domains = ["store-a", "store-b", "store-c", "store-e", "store-f", "store-g", "store-h"].map(
    (n) => `${n}.example`,
  );
  const region: Region = { ...REGION, stores: domains.map((d) => store(d)) };
  const pages: Record<string, { status?: number; body: string }> = {};
  for (const d of domains) pages[`https://${d}/item/r7c`] = { status: 403, body: "no" };
  const calls: string[] = [];
  const got = await findOffers(db, [p], MADE_UP_NEED, {
    ...deps,
    region,
    browserGapMs: 0,
    search: async (q) => {
      const site = /site:(\S+)/.exec(q)?.[1];
      if (site) return [{ title: "Brisk R7-C", url: `https://${site}/item/r7c`, snippet: "" }];
      return [{ title: "Brisk R7 by Brisk", url: "https://brisk.example/r7", snippet: "" }];
    },
    readPage: readerOn(pages),
    browser: async (url) => {
      calls.push(url);
      return okInBrowser(url, 41999);
    },
  });
  // all seven were blocked with their links, then the five first got their second read: one tab at a time
  assert.equal(calls.length, 5);
  assert.deepEqual(new Set(calls), new Set(domains.slice(0, 5).map((d) => `https://${d}/item/r7c`)));
  assert.deepEqual(got, { read: 5, links: 0, blocked: 2, unsearched: 0, mismatch: 0 });
  const rows = Object.fromEntries(offersOf(db, p.id).map((o) => [o.store, o]));
  for (const d of domains.slice(0, 5)) assert.equal(rows[d].read, "ok");
  // the two the run did not get to stay set aside with their links
  for (const d of domains.slice(5)) {
    assert.equal(rows[d].read, "blocked");
    assert.equal(rows[d].url, `https://${d}/item/r7c`);
  }
});

test("a browser that is not running gets no second read: the door is asked before the run starts pacing", async () => {
  const { db, want, deps } = setup();
  const [p] = productsOf(db, want);
  let calls = 0;
  const got = await findOffers(db, [p], MADE_UP_NEED, {
    ...deps,
    browserGapMs: 0,
    browserUp: async () => false,
    browser: async (url) => {
      calls++;
      return okInBrowser(url, 41999);
    },
  });
  assert.equal(calls, 0, "a closed door reads nothing, and spends no gap between reads");
  assert.deepEqual(got, { read: 2, links: 2, blocked: 1, unsearched: 0, mismatch: 1 });
  const row = offersOf(db, p.id).find((o) => o.store === "store-c.example");
  assert.equal(row?.read, "blocked", "the row stands as the plain reader left it");
});

test("a product with no maker code takes the second read page's codes, as with the first read", async () => {
  const { db, want, deps } = setup();
  // a product kestrel has no maker code for, whose one readable store turned the plain reader away: the second
  // read is its first reading, and the page's data is where its codes come from
  const p2 = saveProduct(db, want, {
    key: "brisk r8",
    name: "Brisk R8",
    brand: "Brisk",
    models: [],
    facts: {},
    words: { why: [], tradeoff: null, notFor: null, pros: [], cons: [], skip: [] },
    usual: null,
    evidence: { sources: 2, a: 1, b: 1, newest: null, thin: false, old: false, refs: [] },
  });
  const p = getProduct(db, p2 as string);
  assert.ok(p);
  const hit: Hit = { title: "Brisk R8 | Store C", url: "https://store-c.example/item/r8", snippet: "" };
  const got = await findOffers(db, [p], MADE_UP_NEED, {
    ...deps,
    region: { ...REGION, stores: [store("store-c.example")] },
    search: async (q) => (/site:store-c\.example/.test(q) ? [hit] : []),
    readPage: readerOn({ "https://store-c.example/item/r8": { status: 403, body: "no" } }),
    browserGapMs: 0,
    browser: async (url) => ({ ...okInBrowser(url, 41999), codes: ["R8X"] }),
  });
  assert.deepEqual(got, { read: 1, links: 0, blocked: 0, unsearched: 0, mismatch: 0 });
  const row = offersOf(db, p.id).find((o) => o.store === "store-c.example");
  assert.equal(row?.read, "ok");
  // the second read's codes are the product's codes from now on: its later checks match on them
  assert.deepEqual(getProduct(db, p.id)?.models, ["R8X"]);
});
