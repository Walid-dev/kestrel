// The run on a stand-in model and a stand-in web: a want end to end; a second one queued and started by the first's
// end; an offers job for two products; a restart (the running want failed, a queued offers job kept and started); a
// failure keeps the last result; a run again keeps my marks and logs a change; one mode finds its offers before it
// reads a review, its card leads with the named product and its log counts those offers; a reader out of room is
// logged and the run goes on; with store reading off a price check reads no page; a kind only editors cover gives a
// list of editors' picks (v1.3); a brand's pieces come first from its own store, the other brands in bands around them,
// and stay first through a re-rank, even when the drafted kind's words are oddly written; a kind nobody tests or picks
// ends done with words that say what to try; no page
// read fails the run and keeps the last good list. Made-up pages, stores, brands and products only.
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { StoreRead } from "../../ai/shopping/product-data.ts";
import { startStandIn } from "../../ai/stand-in.ts";
import type { Hit } from "../../ai/web.ts";
import { migrate } from "../../db/migrate.ts";
import { finished } from "../../platform/activity.ts";
import type { Settings } from "../../platform/config.ts";
import { sectionsOf } from "../../shared/shopping.ts";
import type { Region } from "./region.ts";
import { checked, idle, type RunDeps, shoppingTick, startNext } from "./run.ts";
import {
  addWant,
  claimNext,
  getProduct,
  getWant,
  offersOf,
  productsOf,
  queueJob,
  setProductMarks,
  setWantMarks,
  setWatch,
  sweepWants,
} from "./store.ts";
import { rerank, wantView } from "./view.ts";

// a made-up paragraph: a gathered page must read past 300 characters to count
const FILLER =
  "\nEach robot vacuum ran the same course in the same rooms, on the same made-up carpet and tile, over two weeks of daily runs, with the bin emptied and the brushes cleaned between runs so that no unit had an edge.";
const PAGES: Record<string, { title: string; text: string; answer: unknown }> = {
  "https://labs.example/best": {
    title: "The best robot vacuums, tested",
    text: `## The best robot vacuums, tested\nWe buy every robot vacuum we test and measure each one.\nModel | Carpet | Hard floors | Noise\nBrisk R7 | 92% | 95% | 64 dB\nFen Clean 3 | 88% | 90% | 61 dB\nOrla S20 | 85% | 86% | 66 dB${FILLER}`,
    answer: {
      method: { buysOwn: true, numbers: true, date: "2026-10" },
      products: [
        {
          name: "Brisk R7",
          brand: "Brisk",
          models: ["R7-C"],
          label: "",
          facts: {
            "pickup-carpet": { v: 92, quote: "92%" },
            "pickup-hard": { v: 95, quote: "95%" },
            noise: { v: 64, quote: "64 dB" },
          },
        },
        {
          name: "Fen Clean 3",
          brand: "Fen",
          models: ["FC3"],
          label: "",
          facts: {
            "pickup-carpet": { v: 88, quote: "88%" },
            "pickup-hard": { v: 90, quote: "90%" },
            noise: { v: 61, quote: "61 dB" },
          },
        },
        {
          name: "Orla S20",
          brand: "Orla",
          models: ["S20-CA"],
          label: "",
          facts: {
            "pickup-carpet": { v: 85, quote: "85%" },
            "pickup-hard": { v: 86, quote: "86%" },
            noise: { v: 66, quote: "66 dB" },
          },
        },
      ],
    },
  },
  "https://bench.example/runtime": {
    title: "Robot vacuum runtimes, measured",
    text: `## Robot vacuum runtimes, measured\nWe bought each robot vacuum and timed it.\nModel | Runtime\nFen Clean 3 | 150 min\nOrla S20 | 200 min\nBrisk R7 | 180 min${FILLER}`,
    answer: {
      method: { buysOwn: true, numbers: true, date: "2026-09" },
      products: [
        { name: "Fen Clean 3", brand: "Fen", models: [], label: "", facts: { battery: { v: 150, quote: "150 min" } } },
        { name: "Orla S20", brand: "Orla", models: [], label: "", facts: { battery: { v: 200, quote: "200 min" } } },
        { name: "Brisk R7", brand: "Brisk", models: [], label: "", facts: { battery: { v: 180, quote: "180 min" } } },
      ],
    },
  },
};
// two editors' roundups the region lists (tier E): no tester among them, so their picks make the list
const EDITORS: Record<string, { title: string; text: string; answer: unknown }> = {
  "https://picks-one.example/robot-vacuums": {
    title: "The robot vacuums our editors like",
    text: `## The robot vacuums our editors like\nOur editors picked these from what readers bought this year.\n## Kelo K1\nIt handles pet hair without a fuss.\n## Mira M3\nA small one for a small flat.${FILLER}`,
    answer: {
      method: { buysOwn: false, numbers: false, date: "2026-11" },
      products: [
        { name: "Kelo K1", brand: "Kelo", models: [], label: "", facts: {} },
        { name: "Mira M3", brand: "Mira", models: [], label: "", facts: {} },
      ],
    },
  },
  "https://picks-two.example/robot-vacuums": {
    title: "Robot vacuums to buy now",
    text: `## Robot vacuums to buy now\nOur shopping desk's picks.\n## Kelo K1\nOur favourite for pet hair.\n## Lumo L5\nThe one to splurge on.${FILLER}`,
    answer: {
      method: { buysOwn: false, numbers: false, date: "2026-11" },
      products: [
        { name: "Kelo K1", brand: "Kelo", models: [], label: "", facts: {} },
        { name: "Lumo L5", brand: "Lumo", models: [], label: "", facts: {} },
      ],
    },
  },
};
// a brand want's world: a made-up brand's store (under /xx/en/, the made-up region's path), editors' sweater roundups,
// and a kind nobody covers (a listicle on an unknown host, which never brings a product)
const SWEATERS: Record<string, { title: string; text: string; answer: unknown }> = {
  "https://picks-one.example/wool-sweaters": {
    title: "The wool sweaters our editors wear",
    text: `## The wool sweaters our editors wear\nOur editors picked these wool sweaters.\n## Brisk Cable Knit\nThe one to buy.\n## Orla Merino V\nA thin one.\n## Fen Merino Crew\nSoft and warm.${FILLER}`,
    answer: {
      method: { buysOwn: false, numbers: false, date: "2026-11" },
      products: [
        { name: "Brisk Cable Knit", brand: "Brisk", models: [], label: "", facts: {} },
        { name: "Orla Merino V", brand: "Orla", models: [], label: "", facts: {} },
        { name: "Fen Merino Crew", brand: "Fen", models: [], label: "", facts: {} },
      ],
    },
  },
  "https://picks-two.example/wool-sweaters": {
    title: "Wool sweaters to buy now",
    text: `## Wool sweaters to buy now\nOur shopping desk's wool sweaters.\n## Brisk Cable Knit\nOur favourite.\n## Tidal Shetland\nThe one to splurge on.${FILLER}`,
    answer: {
      method: { buysOwn: false, numbers: false, date: "2026-11" },
      products: [
        { name: "Brisk Cable Knit", brand: "Brisk", models: [], label: "", facts: {} },
        { name: "Tidal Shetland", brand: "Tidal", models: [], label: "", facts: {} },
      ],
    },
  },
};
const NOBODY: Record<string, { title: string; text: string; answer: unknown }> = {
  "https://listicle.example/best-widgets": {
    title: "10 best made-up widgets",
    text: `## 10 best made-up widgets\nOur list of the made-up widget picks.\n## Zed Widget\nThe best one.${FILLER}`,
    answer: {
      method: { buysOwn: false, numbers: false, date: "2026-11" },
      products: [{ name: "Zed Widget", brand: "Zed", models: [], label: "", facts: {} }],
    },
  },
};
// the brand's store: two pieces under its region path; a page outside it, a look-alike host's and a page of no
// sweater are never read
const FEN_HITS: Hit[] = [
  { title: "Merino Crew Sweater | Fen", url: "https://fen.example/xx/en/products/merino-crew", snippet: "" },
  { title: "Cable Crew Sweater | Fen", url: "https://fen.example/xx/en/products/cable-crew", snippet: "" },
  { title: "Merino Crew Sweater | Fen US", url: "https://fen.example/us/en/products/merino-crew", snippet: "" },
  { title: "Fen sweaters on sale", url: "https://fen-store.example/products/fen-sweater", snippet: "" },
  { title: "Gift cards | Fen", url: "https://fen.example/xx/en/products/gift-card", snippet: "" },
];
const FEN_PIECES: Record<string, { name: string; price: number }> = {
  "https://fen.example/xx/en/products/merino-crew": { name: "Fen Merino Crew", price: 12_900 },
  "https://fen.example/xx/en/products/cable-crew": { name: "Fen Cable Crew", price: 14_900 },
};
// the other brands' prices at the made-up store, by the name searched
const SWEATER_PRICES: Record<string, number> = {
  "brisk cable knit": 18_900,
  "orla merino v": 8_900,
  "tidal shetland": 42_000,
};
const SWEATER_KIND = {
  key: "made-up-sweater",
  name: "Wool sweater",
  words: ["wool sweater", "sweater"],
  criteria: ["warmth", "softness", "pilling", "itch"].map((key, i) => ({
    key,
    label: key,
    type: "score",
    better: "higher",
    weight: 40 - i * 10,
  })),
  storeGroups: ["clothing"],
};
const REGION: Region = {
  key: "xx",
  name: "Made-up",
  currency: "CAD",
  searchWords: "made-up",
  stores: [
    {
      domain: "store-a.example",
      name: "Store A",
      groups: ["electronics", "appliances"],
      read: "page",
      searchUrl: "https://store-a.example/s?q={q}",
    },
    {
      domain: "store-d.example",
      name: "Store D",
      groups: ["electronics", "appliances"],
      read: "link",
      searchUrl: "https://store-d.example/s?q={q}",
      why: "made-up block",
    },
  ],
  brandStores: {},
  tagRules: {},
  linkTools: [],
  modelRules: [],
  reviewSources: [
    { host: "picks-one.example", tier: "E", access: "plain", family: "picks-one" },
    { host: "picks-two.example", tier: "E", access: "plain", family: "picks-two" },
  ],
};

async function setup(t: { after: (fn: () => Promise<void>) => void }) {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  migrate(db, ":memory:");
  const calls: string[] = [];
  const state = { down: false, room: "", price: 44_900, editors: false, world: "" as "" | "sweaters" | "nobody" };
  const worldPages = () => (state.world === "sweaters" ? SWEATERS : state.world === "nobody" ? NOBODY : null);
  const looked: string[] = [];
  const brandRead: string[] = [];
  const standIn = await startStandIn((body) => {
    const prompt = body.messages?.at(-1)?.content ?? "";
    if (state.down) return { status: 500 };
    if (prompt.startsWith("I need to buy something")) {
      calls.push("understand");
      if (/MY WANT: a Fen wool sweater/.test(prompt))
        return {
          content: JSON.stringify({
            mode: "compare",
            category: "made-up-sweater",
            newCategory: SWEATER_KIND,
            brand: "Fen",
            questions: [],
            searchWords: "Fen wool sweater",
          }),
        };
      // a drafted kind whose words the model wrote oddly: a word that ends in an open bracket
      if (/MY WANT: a Fen merino sweater/.test(prompt))
        return {
          content: JSON.stringify({
            mode: "compare",
            category: "made-up-merino",
            newCategory: {
              ...SWEATER_KIND,
              key: "made-up-merino",
              name: "Merino sweater",
              words: ["merino sweater", "sweater (crew"],
            },
            brand: "Fen",
            questions: [],
            searchWords: "Fen merino sweater",
          }),
        };
      if (/MY WANT: a made-up widget/.test(prompt))
        return {
          content: JSON.stringify({
            mode: "compare",
            category: "made-up-widget",
            newCategory: { ...SWEATER_KIND, key: "made-up-widget", name: "Made-up widget", words: ["made-up widget"] },
            questions: [],
            searchWords: "made-up widget",
          }),
        };
      const one = /MY WANT: the Brisk R7/.test(prompt);
      return {
        content: JSON.stringify({
          mode: one ? "one" : "compare",
          category: "robot-vacuum",
          product: one ? "Brisk R7" : "",
          questions: [],
          searchWords: "robot vacuum",
        }),
      };
    }
    const page = /<<<THE PAGE: .* \((https:\/\/[^)]+)\) \(data/.exec(prompt)?.[1];
    if (prompt.startsWith("Below is a web page") && page) {
      calls.push("read");
      if (state.room && page.includes(state.room)) return { content: "", finish: "length" };
      return {
        content: JSON.stringify(
          { ...PAGES, ...EDITORS, ...SWEATERS, ...NOBODY }[page]?.answer ?? { method: {}, products: [] },
        ),
      };
    }
    if (prompt.startsWith("Write short reasons")) {
      calls.push("write");
      const id = /^(p\d+) · /m.exec(prompt)?.[1];
      const q = /^ {2}\[(q\d+)\] .+?: "([^"]+)"/m.exec(prompt);
      return {
        content: JSON.stringify({
          products: id && q ? [{ id, why: [{ text: `It reached ${q[2]}.`, refs: [q[1]] }] }] : [],
        }),
      };
    }
    if (prompt.startsWith("Each sentence below")) {
      calls.push("check");
      return { content: JSON.stringify({ verdicts: [{ n: 1, supported: true }] }) };
    }
    return { content: "{}" };
  });
  const order: string[] = [];
  const searched: string[] = [];
  const deps: RunDeps = {
    region: REGION,
    drafts: mkdtempSync(join(tmpdir(), "kestrel-run-")),
    gapMs: 0,
    web: {
      search: async (q): Promise<Hit[]> => {
        searched.push(q);
        const code = /"([^"]+)" site:store-a\.example/.exec(q)?.[1];
        if (code)
          return [
            { title: `Made-up ${code} | Store A`, url: `https://store-a.example/p/${code.toLowerCase()}`, snippet: "" },
          ];
        if (q.startsWith("site:fen.example")) return FEN_HITS;
        if (q.includes("site:")) return [];
        return Object.entries(worldPages() ?? (state.editors ? EDITORS : PAGES)).map(([url, p]) => ({
          title: p.title,
          url,
          snippet: "",
        }));
      },
      page: async (url) => ({ ...PAGES, ...EDITORS, ...SWEATERS, ...NOBODY })[url]?.text ?? "",
      store: async (url): Promise<StoreRead> => {
        order.push("store");
        calls.push("store");
        const sweater = SWEATER_PRICES[decodeURIComponent(url.split("/p/")[1] ?? "")];
        return {
          read: "ok",
          method: "jsonld",
          price: url.includes("r7") ? state.price : (sweater ?? 39_900),
          regular: null,
          shipping: 0,
          currency: "CAD",
          stock: "in",
          condition: "new",
          seller: "",
          pickup: null,
          validUntil: null,
          gtin: null,
          words: "",
          why: "",
        };
      },
      // the made-up brand's store, by its official set; Wikidata knows no other brand
      lookup: async (brand) => {
        looked.push(brand);
        return brand === "Fen"
          ? {
              ok: true,
              found: {
                entity: "Q9000001",
                name: "Fen",
                names: ["Fen"],
                domains: ["fen.example"],
                store: "https://fen.example/xx/en/",
                local: true,
              },
            }
          : { ok: true, found: null };
      },
      brandPage: async (url) => {
        brandRead.push(url);
        const p = FEN_PIECES[url];
        return p
          ? {
              ok: true,
              piece: {
                name: p.name,
                brand: "Fen",
                price: p.price,
                regular: null,
                stock: "in",
                method: "jsonld",
                codes: [],
                gtin: null,
                rating: 4.6,
                ratings: 128,
                material: "100% merino wool",
                url,
              },
            }
          : { ok: false, read: "unreadable", why: "the page shows no price in its data" };
      },
    },
  };
  const settings = {
    models: { url: standIn.url, careful: "careful-model", fast: "fast-model", contextChars: 400_000 },
    shopping: { read: true },
  } as Settings;
  // closed whatever the test does: a failed assertion must never leave the stand-in holding the check open
  t.after(() => standIn.close());
  return { db, deps, settings, calls, state, searched, looked, brandRead };
}

test("a want end to end: understood, compared, written, checked, its offers found; every call recorded", async (t) => {
  const { db, deps, settings, calls, searched } = await setup(t);
  const id = addWant(db, {
    words: "a robot vacuum for pet hair",
    budget: 600,
    note: "made-up note: the hall is narrow",
  });
  assert.equal(startNext(db, settings, deps), id);
  await idle();
  const w = getWant(db, id);
  assert.equal(w?.state, "done", w?.error ?? "");
  const products = productsOf(db, id);
  assert.deepEqual(products.map((p) => p.name).sort(), ["Brisk R7", "Fen Clean 3", "Orla S20"]);
  assert.ok(products.some((p) => p.labels.some((l) => l.key === "overall")));
  const r7 = products.find((p) => p.name === "Brisk R7");
  assert.equal(r7?.evidence.sources, 2);
  // no review page states a price: every finalist's offers are read, so the rerank can name best value by price
  assert.ok(
    products.every((p) => offersOf(db, p.id).some((o) => o.read === "ok")),
    JSON.stringify(products.map((p) => [p.name, offersOf(db, p.id).map((o) => o.read)])),
  );
  assert.ok(
    products.some((p) => p.labels.some((l) => l.key === "value")),
    JSON.stringify(products.map((p) => [p.name, p.score, p.labels])),
  );
  assert.ok(products.some((p) => offersOf(db, p.id).some((o) => o.read === "link" && o.store === "store-d.example")));
  // nothing of mine in a search: no budget, no note word
  assert.ok(
    searched.every((q) => !/600|narrow|hall/.test(q)),
    searched.join(" | "),
  );
  assert.deepEqual([...new Set(calls)].sort(), ["check", "read", "store", "understand", "write"]);
  const purposes = (
    db.prepare("SELECT DISTINCT purpose FROM model_calls ORDER BY purpose").all() as { purpose: string }[]
  ).map((r) => r.purpose);
  assert.deepEqual(purposes, ["shopping-check:v3", "shopping-read:v3", "shopping-understand:v3", "shopping-write:v3"]);
  assert.ok(
    w?.log.some((l) => l.kind === "run" && /^Compared 3 products from 2 pages/.test(l.text)),
    JSON.stringify(w?.log),
  );
  assert.ok(finished().some((a) => a.kind === "shopping" && a.outcome === "done" && a.link === `/shopping/${id}`));
});

test("a second want waits and starts when the first ends; an offers job reads only its products", async (t) => {
  const { db, deps, settings, calls } = await setup(t);
  const a = addWant(db, { words: "a robot vacuum" }, new Date("2026-11-25T10:00:00Z"));
  const b = addWant(db, { words: "a quiet robot vacuum" }, new Date("2026-11-25T10:01:00Z"));
  startNext(db, settings, deps);
  assert.equal(startNext(db, settings, deps), null); // one at a time
  await idle();
  assert.deepEqual([getWant(db, a)?.state, getWant(db, b)?.state], ["done", "done"]);
  // Find offers on two products I picked: that step alone, for those two
  const [p1, p2] = productsOf(db, a);
  calls.length = 0;
  queueJob(db, a, { do: "offers", products: [p1.id, p2.id] });
  startNext(db, settings, deps);
  await idle();
  assert.equal(getWant(db, a)?.state, "done");
  assert.equal(calls.filter((c) => c === "store").length, 2);
  assert.ok(!calls.includes("read") && !calls.includes("understand"));
});

test("a restart fails the running want and keeps a queued offers job, which then runs", async (t) => {
  const { db, deps, settings } = await setup(t);
  const a = addWant(db, { words: "a robot vacuum" });
  startNext(db, settings, deps);
  await idle();
  const [p1] = productsOf(db, a);
  const b = addWant(db, { words: "a quiet robot vacuum" });
  claimNext(db); // b runs when kestrel stops
  queueJob(db, a, { do: "offers", products: [p1.id] });
  assert.equal(sweepWants(db), 1);
  assert.match(getWant(db, b)?.error ?? "", /restarted while it ran/);
  assert.deepEqual(getWant(db, a)?.job, { do: "offers", products: [p1.id] });
  startNext(db, settings, deps);
  await idle();
  assert.equal(getWant(db, a)?.state, "done");
});

test("no page could be read: the run fails and keeps the last good list; a run again keeps my marks, logs a change", async (t) => {
  const { db, deps, settings, state } = await setup(t);
  const id = addWant(db, { words: "a robot vacuum" });
  startNext(db, settings, deps);
  await idle();
  const r7 = productsOf(db, id).find((p) => p.name === "Brisk R7");
  assert.ok(r7);
  setProductMarks(db, r7.id, { starred: true, target: 42_000 });
  const before = getWant(db, id)?.result;
  // the model is down: the run fails with its words, and the last good run stays
  state.down = true;
  queueJob(db, id, { do: "full" });
  startNext(db, settings, deps);
  await idle();
  assert.equal(getWant(db, id)?.state, "failed");
  // the reader's words, never "no source covers this kind": the tool failed, not the kind
  assert.match(getWant(db, id)?.error ?? "", /model isn't answering/);
  assert.deepEqual(getWant(db, id)?.result?.sources, before?.sources);
  assert.equal(productsOf(db, id).length, 3);
  // again, with the price lower: my marks kept, the change logged
  state.down = false;
  state.price = 42_900;
  queueJob(db, id, { do: "full" });
  startNext(db, settings, deps);
  await idle();
  const again = productsOf(db, id).find((p) => p.name === "Brisk R7");
  assert.deepEqual([again?.id, again?.starred, again?.target], [r7.id, true, 42_000]);
  assert.ok(
    getWant(db, id)?.log.some((l) => l.text === "Brisk R7: $449 → $429"),
    JSON.stringify(getWant(db, id)?.log),
  );
});

test("one mode finds the named product's offers before any review; a reader out of room is logged", async (t) => {
  const { db, deps, settings, calls, state, searched } = await setup(t);
  state.room = "bench.example";
  const id = addWant(db, { words: "the Brisk R7 robot vacuum" });
  startNext(db, settings, deps);
  await idle();
  const w = getWant(db, id);
  assert.equal(w?.state, "done", w?.error ?? "");
  assert.equal(w?.need?.mode, "one");
  assert.ok(calls.indexOf("store") < calls.indexOf("read"), calls.join(" "));
  assert.ok(w?.result?.notes.includes("the reader ran out of room on bench.example"), JSON.stringify(w?.result?.notes));
  const named = productsOf(db, id).find((p) => p.name === "Brisk R7");
  assert.ok(named && offersOf(db, named.id).some((o) => o.read === "ok"));
  // the named product leads its list, the alternatives after it; its card shows its price, and the log counts its offers
  const view = wantView(db, id);
  assert.equal(view?.products[0]?.name, "Brisk R7");
  assert.deepEqual([view?.best?.name, view?.best?.price], ["Brisk R7", 44_900]);
  const line = w?.log.find((l) => l.kind === "run" && l.text.startsWith("Compared"))?.text ?? "";
  assert.match(line, /^Compared \d+ products? from \d+ pages?; [1-9]\d* offers? read/);
  // searched by its whole name, never a bare "R7"
  assert.ok(
    searched.some((q) => q.startsWith('"Brisk R7" site:')),
    searched.join(" | "),
  );
});

test("with store reading off, a due price check reads no page and the last reading stands", async (t) => {
  const { db, deps, settings, calls } = await setup(t);
  const id = addWant(db, { words: "a robot vacuum" });
  startNext(db, settings, deps);
  await idle();
  const [p] = productsOf(db, id);
  const before = offersOf(db, p.id).map((o) => [o.id, o.price]);
  setWatch(db, p.id, {
    until: "2026-12-31T00:00:00Z",
    everyHours: 24,
    stock: true,
    began: "2026-11-25T00:00:00Z",
    last: null,
    low: null,
    pinged: null,
    wasOut: false,
  });
  calls.length = 0;
  const off = { ...settings, shopping: { read: false } } as Settings;
  assert.equal(
    shoppingTick(db, off, new Date(), true, { ...deps, ping: async () => ({ sent: true, why: "" }) }),
    "watch",
  );
  await checked();
  assert.deepEqual(calls, []);
  assert.ok(getProduct(db, p.id)?.watch?.last);
  assert.deepEqual(
    offersOf(db, p.id).map((o) => [o.id, o.price]),
    before,
  );
});

test("the tick's hook starts a queued want and the due price checks; an application at work holds the run", async (t) => {
  const { db, deps, settings } = await setup(t);
  const first = addWant(db, { words: "a robot vacuum" });
  startNext(db, settings, deps);
  await idle();
  const [p] = productsOf(db, first);
  setWatch(db, p.id, {
    until: "2026-12-31T00:00:00Z",
    everyHours: 24,
    stock: true,
    began: "2026-11-25T00:00:00Z",
    last: null,
    low: null,
    pinged: null,
    wasOut: false,
  });
  // an application holds the model: the run waits, the price check doesn't
  db.prepare(
    "INSERT INTO applications (id, link, title, org, state, started, updated) VALUES ('a1', 'https://jobs.example/1', 'Made-up role', 'Made-up', 'applying', ?, ?)",
  ).run(new Date().toISOString(), new Date().toISOString());
  const second = addWant(db, { words: "a quiet robot vacuum" });
  const pings: string[] = [];
  const ping = async (a: { title: string }) => {
    pings.push(a.title);
    return { sent: true, why: "" };
  };
  assert.equal(shoppingTick(db, settings, new Date(), true, { ...deps, ping }), "watch");
  await checked();
  assert.equal(getWant(db, second)?.state, "queued");
  assert.ok(getProduct(db, p.id)?.watch?.last);
  db.prepare("DELETE FROM applications").run();
  assert.equal(shoppingTick(db, settings, new Date(), false, { ...deps, ping }), "run");
  await idle();
  assert.equal(getWant(db, second)?.state, "done");
});

test("a kind only editors cover: the list is editors' picks, ranked by picks, with no score and no question", async (t) => {
  const { db, deps, settings, state } = await setup(t);
  state.editors = true;
  const id = addWant(db, { words: "a robot vacuum for a small flat" });
  startNext(db, settings, deps);
  await idle();
  const w = getWant(db, id);
  assert.equal(w?.state, "done", w?.error ?? "");
  assert.equal(w?.result?.basis, "editors");
  const view = wantView(db, id);
  assert.equal(view?.basis, "editors");
  // the two editors' picks first, its two picks the best overall; no number passes for a test result
  assert.deepEqual(
    view?.products.map((p) => [p.name, p.evidence.picks, p.labels.map((l) => l.key)]),
    [
      ["Kelo K1", 2, ["overall"]],
      ["Mira M3", 1, []],
      ["Lumo L5", 1, []],
    ],
  );
  assert.ok(view?.products.every((p) => p.score === null));
  assert.ok(view?.questions.every((q) => !q.changes));
  // the sources say what each page is: an editors' roundup
  assert.deepEqual([...new Set(view?.sources.map((s) => s.tier))], ["E"]);
});

test("a brand's pieces come first, from its own store, then the other brands in bands around its prices; first after a re-rank", async (t) => {
  const { db, deps, settings, state, searched, looked, brandRead } = await setup(t);
  state.world = "sweaters";
  const id = addWant(db, { words: "a Fen wool sweater" });
  startNext(db, settings, deps);
  await idle();
  const w = getWant(db, id);
  assert.equal(w?.state, "done", w?.error ?? "");
  assert.deepEqual(w?.need?.brand, "Fen");
  assert.deepEqual(w?.result?.brand, {
    name: "Fen",
    store: "https://fen.example/xx/en/",
    how: "wikidata",
    pieces: 2,
    why: "",
  });
  // its store searched once for the kind's words, the brand left out of every review search; only its two pieces
  // under the region's path read, never a look-alike host, another region's page or a page of no sweater
  assert.ok(searched.includes("site:fen.example wool sweater"), searched.join(" | "));
  assert.ok(searched.filter((q) => !q.startsWith("site:fen") && !q.includes('"')).every((q) => !/fen/i.test(q)));
  assert.deepEqual(brandRead.sort(), Object.keys(FEN_PIECES).sort());
  const view = wantView(db, id);
  const shape = (v: typeof view) =>
    v?.products.map((p) => [p.name, p.place, p.band, p.labels.map((l) => l.key).join(" ")]);
  // the pieces first (one also an editor's pick, kept as its store's piece), out of the ranking; then the others,
  // by picks, in bands around Fen's C$129 and C$149: C$89 cheaper by a quarter, C$189 and C$420 dearer by a third
  assert.deepEqual(shape(view), [
    ["Fen Cable Crew", 0, null, ""],
    ["Fen Merino Crew", 0, null, ""],
    ["Brisk Cable Knit", 1, "premium", "overall premium"],
    ["Orla Merino V", 2, "budget", ""],
    ["Tidal Shetland", 3, "premium", ""],
  ]);
  const crew = view?.products.find((p) => p.name === "Fen Merino Crew");
  assert.equal(crew?.evidence.from, "store");
  assert.deepEqual(
    crew?.offers.map((o) => [o.store, o.price, o.rating, o.material]),
    [["fen.example", 12_900, 4.6, "100% merino wool"]],
  );
  // the other brands' stores looked up before their offers; Fen's once, in its own step, then kept
  assert.equal(looked.filter((b) => b === "Fen").length, 1);
  assert.deepEqual(looked.filter((b) => b !== "Fen").sort(), ["Brisk", "Orla", "Tidal"]);
  // the sections: the brand's first, then the bands said around its prices
  const sections = sectionsOf(view as NonNullable<typeof view>);
  assert.deepEqual(
    sections.map((s) => s.key),
    ["brand", "overall", "premium", "cheap"],
  );
  assert.match(sections[2].hint, /Dearer than Fen's pieces by a third or more/);
  // a re-rank (a budget set) keeps the pieces first and the bands around them
  setWantMarks(db, id, { budget: 300 });
  rerank(db, id);
  assert.deepEqual(shape(wantView(db, id))?.slice(0, 2), [
    ["Fen Cable Crew", 0, null, ""],
    ["Fen Merino Crew", 0, null, ""],
  ]);
  assert.equal(wantView(db, id)?.also.find((p) => p.name === "Tidal Shetland")?.out, "over the budget");
});

test("a drafted kind's oddly written word never stops a brand's run: its pieces are still found by the kind's words", async (t) => {
  const { db, deps, settings, state, brandRead } = await setup(t);
  state.world = "sweaters";
  const id = addWant(db, { words: "a Fen merino sweater" });
  startNext(db, settings, deps);
  await idle();
  const w = getWant(db, id);
  assert.equal(w?.state, "done", w?.error ?? "");
  assert.equal(w?.result?.brand?.pieces, 2);
  assert.deepEqual(brandRead.sort(), Object.keys(FEN_PIECES).sort());
});

test("a kind nobody tests or picks ends done, with words that say what to try", async (t) => {
  const { db, deps, settings, state } = await setup(t);
  state.world = "nobody";
  const id = addWant(db, { words: "a made-up widget" });
  startNext(db, settings, deps);
  await idle();
  const w = getWant(db, id);
  assert.equal(w?.state, "done", w?.error ?? "");
  // a listicle from an unknown host never brings a product: no list, and code's words for what to try
  assert.equal(productsOf(db, id).length, 0);
  assert.equal(
    w?.result?.empty,
    'No tester or editor kestrel trusts covers this kind of product yet, so there is no list. Try a brand I like, as "<a brand> made-up widget": kestrel then reads its own store. Or a wider kind of product. Or Ask below, which can search the web.',
  );
  assert.equal(wantView(db, id)?.result?.empty, w?.result?.empty);
});
