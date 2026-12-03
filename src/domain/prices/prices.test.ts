// Prices end to end on made-up shops and a stand-in model: my words understood, two rounds of searching, reading and
// sorting (an accessory sorted out, a page read once however often it is found), the offers ordered and numbered, a
// human check and another currency kept as links, the notes checked (a made-up number and an unknown kind left out),
// the best price on the list, Ask's page, and the run kept, searched again, swept after a restart and deleted. Then the
// note check and the best price on their own.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { internet, madeUpPacer, productPage } from "../../ai/prices/made-up.ts";
import { Notes, Sorted } from "../../ai/prices/shape.ts";
import { startStandIn } from "../../ai/stand-in.ts";
import { migrate } from "../../db/migrate.ts";
import type { Settings } from "../../platform/config.ts";
import type { PriceOffer } from "../../shared/prices.ts";
import { pricesPage } from "./ask.ts";
import { checkNotes, leadOf, marked, roundHits, tidy } from "./compare.ts";
import { againPrices, deletePrices, getPrices, lastWhere, listPrices, startPrices, sweepPrices } from "./prices.ts";

const product = (name: string, price: number, currency = "CAD") => ({
  "@type": "Product",
  name,
  offers: { price, priceCurrency: currency, availability: "https://schema.org/InStock" },
});
const shops = () =>
  internet({
    "https://shop-a.example/products/brisk-k2": {
      body: `<html><head><title>Brisk K2 Kettle</title><script src="https://cdn.shopify.com/s/x.js"></script></head><body><h1>Brisk K2 Kettle</h1></body></html>`,
    },
    "https://shop-a.example/products/brisk-k2.js": {
      body: JSON.stringify({
        title: "Brisk K2 Kettle",
        variants: [
          { id: 1, title: "1.7 L", price: 8900, compare_at_price: 9900, available: true },
          { id: 2, title: "1 L", price: 6900, available: true },
        ],
      }),
    },
    "https://shop-a.example/cart.js": { body: JSON.stringify({ currency: "CAD" }) },
    "https://shop-b.example/brisk-k2": {
      body: productPage({
        site: "Shop B",
        title: "Brisk K2 Kettle 1.7 L",
        data: product("Brisk K2 Kettle 1.7 L", 84.99),
      }),
    },
    "https://shop-c.example/k2": { body: "<html><head><title>Just a moment...</title></head></html>" },
    "https://reviews.example/kettles": { body: "<html><head><title>Quiet kettles, tested</title></head></html>" },
    "https://shop-d.example/k2": {
      body: productPage({ site: "Shop D", title: "Brisk K2 Kettle", data: product("Brisk K2 Kettle", 70, "USD") }),
    },
    "https://shop-e.example/q3": {
      body: productPage({ site: "Shop E", title: "Orla Q3 Quiet Kettle", data: product("Orla Q3 Quiet Kettle", 79) }),
    },
    "https://shop-f.example/descaler": {
      body: productPage({ site: "Shop F", title: "Brisk Descaler", data: product("Brisk Descaler", 12) }),
    },
  });
const hit = (url: string) => ({ title: `Made-up ${url.split("/")[2]}`, url, snippet: "" });
const SEARCH: Record<string, string[]> = {
  "Brisk K2 kettle 1.7 L Canada": [
    "https://shop-a.example/products/brisk-k2",
    "https://shop-b.example/brisk-k2",
    "https://shop-c.example/k2",
    "https://reviews.example/kettles",
  ],
  "quiet kettle Canada": ["https://shop-d.example/k2"],
  // the second round finds Shop B again: a page is read once
  "Brisk K2 kettle sale Canada": [
    "https://shop-b.example/brisk-k2",
    "https://shop-e.example/q3",
    "https://shop-f.example/descaler",
  ],
};
const ANSWERS = {
  understand: {
    product: "Brisk K2 kettle, 1.7 L",
    need: "",
    cares: "",
    alternatives: true,
    searches: ["Brisk K2 kettle 1.7 L Canada", "quiet kettle Canada"],
  },
  // round 1's offers, in the order read: Shop A's two sizes, then Shop B's
  round1: {
    offers: [
      { n: 1, is: "product", why: "" },
      { n: 2, is: "variant", why: "the 1 L" },
      { n: 3, is: "product", why: "" },
    ],
    searches: ["Brisk K2 kettle sale Canada"],
  },
  round2: {
    offers: [
      { n: 4, is: "alternative", why: "a quieter kettle" },
      { n: 5, is: "other", why: "an accessory" },
    ],
    searches: [],
  },
  // numbered as the notes see them: the product cheapest first (Shop B 1, Shop A 2), the 1 L (3), the Q3 (4)
  notes: {
    short: "The K2 costs least at Shop B, $84.99; the Orla Q3 at $79 is the cheaper, quieter choice.",
    notes: [
      { kind: "best-price", text: "Shop B has the K2 for $84.99, the lowest in stock.", offers: [1] },
      { kind: "sale", text: "Shop A takes 10% off: $89 instead of $99.", offers: [2] },
      { kind: "best-value", text: "The Orla Q3 is $5.99 less than the K2 at Shop B.", offers: [4, 1] },
      { kind: "watch-out", text: "Shop A's code SAVE20 takes $20 off.", offers: [2] },
      { kind: "summary", text: "A good choice.", offers: [] },
    ],
  },
};

async function standIn() {
  return startStandIn((body, path) => {
    if (path.endsWith("/web/search")) return { json: { ok: true, results: (SEARCH[body.query ?? ""] ?? []).map(hit) } };
    const p = body.messages.at(-1)?.content ?? "";
    const answer = p.includes("What I want to buy, in my words")
      ? ANSWERS.understand
      : p.includes("This is round 1")
        ? ANSWERS.round1
        : p.includes("This is round 2")
          ? ANSWERS.round2
          : ANSWERS.notes;
    return { content: JSON.stringify(answer) };
  });
}
const settingsFor = (url: string) =>
  ({ models: { url, careful: "stand-in", fast: "stand-in", contextChars: 100_000 } }) as Settings;
async function ended(db: DatabaseSync, id: string) {
  for (let i = 0; i < 500; i++) {
    const r = getPrices(db, id);
    if (r && r.state !== "running") return r;
    await new Promise((done) => setTimeout(done, 10));
  }
  throw new Error("the run didn't end");
}
const fresh = () => {
  const db = new DatabaseSync(":memory:");
  migrate(db, ":memory:");
  return db;
};

test("a run: rounds of searching, reading and sorting, the offers from the pages, the notes checked", async () => {
  const model = await standIn();
  const db = fresh();
  try {
    const where = { country: "Canada", currency: "CAD" };
    const web = { net: shops().net, pacer: madeUpPacer().pacer };
    const id = startPrices(db, settingsFor(model.url), { words: "Brisk K2 kettle 1.7 L", where }, web);
    const r = await ended(db, id);
    assert.equal(r.state, "done", r.error);
    const res = r.result;
    assert.ok(res);
    assert.equal(res.product, "Brisk K2 kettle, 1.7 L");
    assert.deepEqual(res.searches, [
      "Brisk K2 kettle 1.7 L Canada",
      "quiet kettle Canada",
      "Brisk K2 kettle sale Canada",
    ]);
    assert.equal(res.rounds, 2);
    assert.equal(res.read, 7); // Shop B once, though two searches found it
    // what I want cheapest first, then the other size, then the alternative; the descaler sorted out
    assert.deepEqual(
      res.offers.map((o) => [o.n, o.shop, o.price, o.regular, o.is]),
      [
        [1, "Shop B", 8499, null, "product"],
        [2, "shop-a.example", 8900, 9900, "product"],
        [3, "shop-a.example", 6900, null, "variant"],
        [4, "Shop E", 7900, null, "alternative"],
      ],
    );
    assert.equal(res.offers[2].why, "the 1 L");
    // the human check and the other currency are links with their reasons, in the order the round opened them (each
    // search's first page, then each one's second: Shop D, the second search's first, before Shop C); the article isn't
    // a shop's
    assert.deepEqual(
      res.links.map((l) => [l.url, l.why]),
      [
        ["https://shop-d.example/k2", "its prices are in USD, not CAD"],
        ["https://shop-c.example/k2", "the shop asked for a human check"],
      ],
    );
    // the made-up code's $20 is left out and counted (the 1 L's $69 is $20 under, but the note doesn't list it); the
    // unknown kind is left out too, uncounted
    assert.deepEqual(
      res.notes.map((n) => n.kind),
      ["best-price", "sale", "best-value"],
    );
    assert.equal(res.dropped, 1);
    assert.match(res.short, /\$84\.99/);
    assert.deepEqual(res.lead, { price: 8499, shop: "Shop B" });
    // each model step recorded, by its purpose
    const calls = (db.prepare("SELECT purpose FROM model_calls ORDER BY rowid").all() as { purpose: string }[]).map(
      (c) => c.purpose,
    );
    assert.deepEqual(calls, ["prices-understand:v2", "prices-sort:v2", "prices-sort:v2", "prices-notes:v2"]);

    // the list's line and where the next run starts
    const [item] = listPrices(db);
    assert.deepEqual(
      [item.id, item.product, item.lead],
      [id, "Brisk K2 kettle, 1.7 L", { price: 8499, shop: "Shop B" }],
    );
    assert.deepEqual(lastWhere(db), where);
    // Ask's page: the offers numbered as the page numbers them, with their prices and links
    const page = pricesPage(db, id);
    assert.ok(page?.context.includes("[1] Shop B: Brisk K2 Kettle 1.7 L — $84.99 — in stock — the product"));
    assert.deepEqual(page?.sources?.[0], {
      n: 1,
      title: "Shop B: Brisk K2 Kettle 1.7 L",
      url: "https://shop-b.example/brisk-k2",
    });

    // Search again: a new run with the same words and where, the old one kept
    const second = againPrices(db, settingsFor(model.url), id, { net: shops().net, pacer: madeUpPacer().pacer });
    assert.notEqual(second, id);
    assert.equal((await ended(db, second)).state, "done");
    assert.equal(listPrices(db).length, 2);
    deletePrices(db, id);
    assert.equal(getPrices(db, id), null);
  } finally {
    await model.close();
  }
});

test("a run with no web: failed in words; a restart marks a running one failed", async () => {
  const model = await startStandIn((_body, path) =>
    path.endsWith("/web/search") ? { json: { ok: true, results: [] } } : { content: '{"searches": []}' },
  );
  const db = fresh();
  try {
    const id = startPrices(
      db,
      settingsFor(model.url),
      { words: "a quiet kettle", where: { country: "Canada", currency: "cad" } },
      { net: shops().net, pacer: madeUpPacer().pacer },
    );
    // one at a time
    assert.throws(
      () => startPrices(db, settingsFor(model.url), { words: "x", where: { country: "Canada", currency: "CAD" } }),
      /one at a time/,
    );
    const r = await ended(db, id);
    assert.equal(r.state, "failed");
    assert.match(r.error, /web search found nothing/);
    assert.equal(r.currency, "CAD");
    db.prepare("UPDATE prices SET state = 'running' WHERE id = ?").run(id);
    sweepPrices(db);
    assert.match(getPrices(db, id)?.error ?? "", /restarted/);
  } finally {
    await model.close();
  }
});

const offer = (n: number, price: number, rest: Partial<PriceOffer> = {}): PriceOffer => ({
  n,
  shop: `Shop ${n}`,
  name: `Fen kettle ${n}`,
  url: `https://shop-${n}.example/`,
  price,
  regular: null,
  stock: "in",
  is: "product",
  why: "",
  from: false,
  ...rest,
});

test("the note check: a price written two ways, a difference between cited offers or with my budget; nothing made up", () => {
  const offers = [offer(1, 129999), offer(2, 119900, { regular: 139900 })];
  const got = checkNotes(
    {
      short: "Shop 2 has it for $1,199, under the $1,250 you set.",
      notes: [
        { kind: "best-price", text: "Shop 2 sells it for 1199.00.", offers: [2] },
        { kind: "sale", text: "Shop 2 takes $200 off, 14% off.", offers: [2] },
        { kind: "best value", text: "Shop 2 is $100.99 less than Shop 1.", offers: [1, 2] },
        { kind: "step-up", text: "Shop 1 is $100.99 more.", offers: [1] },
        { kind: "Better value", text: "Shop 2 leaves $51 of your $1,250.", offers: [2] },
        { kind: "watch-out", text: "Shop 1 is $110 more.", offers: [1, 2] },
      ],
    },
    offers,
    "Fen kettle under $1,250",
    "CAD",
  );
  assert.equal(got.short, "Shop 2 has it for $1,199, under the $1,250 you set.");
  // a difference holds between the offers a note cites, or one of them and my budget: the step-up cites one offer, and
  // $110 is no difference at all; "Better value" is the page's best-value
  assert.deepEqual(
    got.notes.map((n) => n.kind),
    ["best-price", "sale", "best-value", "best-value"],
  );
  assert.equal(got.dropped, 2);
  const made = checkNotes({ short: "It costs $999 at Shop 1.", notes: [] }, offers, "", "CAD");
  assert.equal(made.short, ""); // code's own line takes its place
});

test("the note check: the first live run compared with Shop B's offer without listing it: left out; listed, it holds", () => {
  // 2026-12-03, the eval's first case on the careful model: each note listed only its own offer, so the notes prompt
  // now asks for every offer a note compares with
  const offers = [
    offer(1, 8499, { shop: "Shop B", name: "Brisk K2 Kettle 1.7 L" }),
    offer(2, 8900, { shop: "shop-a.example", name: "Brisk K2 Kettle – 1.7 L", regular: 9900 }),
    offer(3, 7900, { shop: "Shop E", name: "Orla Q3 Quiet Kettle 1.7 L", is: "alternative" }),
  ];
  const sale = "shop-a.example lists the same 1.7 L kettle at $89, down from $99 (10 % off), still $4.01 above Shop B.";
  const orla =
    "The Orla Q3 Quiet Kettle 1.7 L at $79 is a different brand but the same capacity, $5.99 cheaper than Shop B's Brisk.";
  const check = (a: number[], b: number[]) =>
    checkNotes(
      {
        short: "",
        notes: [
          { kind: "sale", text: sale, offers: a },
          { kind: "alternative", text: orla, offers: b },
        ],
      },
      offers,
      "Brisk K2 kettle 1.7 L",
      "CAD",
    );
  assert.equal(check([2], [3]).dropped, 2);
  const listed = check([2, 1], [3, 1]);
  assert.equal(listed.dropped, 0);
  assert.equal(listed.notes.length, 2);
  // the 2 of K2 and the 1.7 of 1.7 L are no budget: $82.99 ($84.99 less 2) is no gap from one
  const gap = { kind: "best-price", text: "Shop B's K2 is $82.99 under budget.", offers: [1] };
  assert.equal(checkNotes({ short: "", notes: [gap] }, offers, "Brisk K2 kettle 1.7 L", "CAD").dropped, 1);
});

test("the note check: a live run's '$16 over your $90' for a $95 kettle is left out; '$5 over', '0.2 L smaller' hold", () => {
  // 2026-12-03, the eval's budget case on the careful model, twice in four runs: $16 was the $95 kettle's gap to the
  // $79 one, which the note didn't list. An invented rating is left out too
  const offers = [
    offer(1, 7900, { shop: "Shop G", name: "Orla Q3 Quiet Kettle 1.7 L", is: "alternative" }),
    offer(2, 8499, { shop: "Shop I", name: "Brisk K2 Kettle 1.7 L", is: "alternative" }),
    offer(3, 9500, { shop: "Shop H", name: "Fen Silent Kettle 1.5 L", is: "alternative" }),
  ];
  const words = "a quiet kettle under $90, is there a better value?";
  const smaller = "The Fen Silent Kettle at $95 is $5 over your $90 ceiling and is 0.2 L smaller than the other two.";
  const got = checkNotes(
    {
      short: "",
      notes: [
        {
          kind: "watch-out",
          text: "The Fen Silent Kettle at Shop H is $95, which is $16 over your ceiling, and it is also smaller at 1.5 L versus 1.7 L.",
          offers: [3],
        },
        { kind: "watch-out", text: smaller, offers: [3, 1, 2] },
        { kind: "best-value", text: "The Orla Q3 is rated 4.6 stars.", offers: [1] },
      ],
    },
    offers,
    words,
    "CAD",
  );
  assert.deepEqual(
    got.notes.map((n) => n.text),
    [smaller],
  );
  assert.equal(got.dropped, 2);
  // listing only its own offer, the size difference has nothing to stand on
  const alone = checkNotes(
    { short: "", notes: [{ kind: "watch-out", text: smaller, offers: [3] }] },
    offers,
    words,
    "CAD",
  );
  assert.equal(alone.dropped, 1);
});

test("a round opens each search's best pages in turn, however many results a search brings; a page once", () => {
  const list = (s: string) => Array.from({ length: 10 }, (_, i) => hit(`https://${s}.example/p${i + 1}`));
  const short = (hs: { url: string }[]) => hs.map((h) => h.url.slice(8).replace(".example/", " "));
  assert.deepEqual(short(roundHits(["a", "b", "c", "d"].map(list), new Set(), 12)), [
    "a p1",
    "b p1",
    "c p1",
    "d p1",
    "a p2",
    "b p2",
    "c p2",
    "d p2",
    "a p3",
    "b p3",
    "c p3",
    "d p3",
  ]);
  // a page opened in an earlier round, or that two searches found, takes no place
  const lists = [list("a").slice(0, 2), [hit("https://a.example/p2"), hit("https://e.example/p1")]];
  assert.deepEqual(short(roundHits(lists, new Set(["https://a.example/p1"]), 12)), ["a p2", "e p1"]);
});

test("the note check: money only from money, never from a size or a sale's percent or another currency", () => {
  const offers = [
    offer(1, 4500, { name: "Fen serum 30 ml" }),
    offer(2, 7200, { name: "Fen serum 50 ml", regular: 9000 }), // 20% off, $18 saved
  ];
  const got = checkNotes(
    {
      short: "The 30 ml is $45, $27 less than the 50 ml.",
      notes: [
        { kind: "best-price", text: "Shop 1 sells it for $30.", offers: [1] },
        { kind: "sale", text: "Shop 2 takes $20 off today.", offers: [2] },
        { kind: "watch-out", text: "Shop 1 asks €45.00.", offers: [1] },
        { kind: "sale", text: "Shop 2 takes 20% off: $18 saved.", offers: [2] },
        { kind: "summary", text: "Both are fine.", offers: [] },
      ],
    },
    offers,
    "Fen serum",
    "CAD",
  );
  // a difference between any two offers holds in the short answer
  assert.equal(got.short, "The 30 ml is $45, $27 less than the 50 ml.");
  assert.deepEqual(
    got.notes.map((n) => n.text),
    ["Shop 2 takes 20% off: $18 saved."],
  );
  assert.equal(got.dropped, 3); // the unknown kind is left out, uncounted
  // an empty short keeps the notes: code's own line takes its place
  const quiet = Notes.parse({ short: "", notes: [{ kind: "best-price", text: "Shop 1: $45.", offers: [1] }] });
  assert.deepEqual(checkNotes(quiet, offers, "", "CAD").notes.length, 1);
});

test("a sort answer is read item by item: one that can't be read is left out, the others stand", () => {
  const got = Sorted.parse({
    offers: [
      { n: "#3", is: "product" },
      { n: 2, is: "variant", why: "the 1 L" },
    ],
    searches: "Fen kettle Canada",
  });
  assert.deepEqual(got, { offers: [{ n: 2, is: "variant", why: "the 1 L" }], searches: ["Fen kettle Canada"] });
});

test("the best price: the product's in stock, then any of it; for a need, the sorted offers; never a range or unsorted", () => {
  const exact = true;
  assert.deepEqual(leadOf([offer(1, 900, { stock: "out" }), offer(2, 1000), offer(3, 500, { is: "variant" })], exact), {
    price: 1000,
    shop: "Shop 2",
  });
  assert.deepEqual(leadOf([offer(1, 900, { stock: "out" })], exact), { price: 900, shop: "Shop 1" });
  // a product no shop showed has no best price: another size or an alternative is no price of it
  assert.equal(leadOf([offer(1, 500, { is: "variant" }), offer(2, 700, { is: "alternative" })], exact), null);
  // a range's low end never leads
  assert.deepEqual(leadOf([offer(1, 500, { from: true }), offer(2, 900)], exact), { price: 900, shop: "Shop 2" });
  assert.deepEqual(leadOf([offer(1, 900, { is: "alternative" }), offer(2, 800, { is: "unsorted" })], false), {
    price: 900,
    shop: "Shop 1",
  });
  // nothing sorted, nothing leads: an accessory could be the cheapest
  assert.equal(leadOf([offer(1, 1200, { is: "unsorted" })], false), null);
  assert.equal(leadOf([], exact), null);
});

test("a run whose sorting fails: offers unsorted, no best price; every search names the country; the page's words reach the sorting", async () => {
  const prompts: string[] = [];
  const model = await startStandIn((body, path) => {
    if (path.endsWith("/web/search"))
      return {
        json: { ok: true, results: ["https://shop-b.example/brisk-k2", "https://shop-f.example/descaler"].map(hit) },
      };
    const p = body.messages.at(-1)?.content ?? "";
    prompts.push(p);
    if (p.includes("What I want to buy, in my words"))
      return { content: JSON.stringify({ product: "Brisk K2 kettle", searches: ["Brisk K2 kettle price"] }) };
    if (p.includes("This is round 1")) return { content: "I would sort them like this: the first is the product." };
    return { content: JSON.stringify({ short: "", notes: [] }) };
  });
  const db = fresh();
  try {
    const described = `<html><head><title>Brisk K2 Kettle 1.7 L</title><meta property="og:site_name" content="Shop B">
      <meta name="description" content="The K2 in steel, 1.7 litres, sold as a tester."></head><body><h1>Brisk K2 Kettle 1.7 L</h1>
      <script type="application/ld+json">${JSON.stringify({ "@type": "Product", name: "Brisk K2 Kettle 1.7 L", offers: { price: 84.99, priceCurrency: "CAD" } })}</script></body></html>`;
    const { net } = internet({
      "https://shop-b.example/brisk-k2": { body: described },
      "https://shop-f.example/descaler": {
        body: productPage({ site: "Shop F", title: "Brisk Descaler", data: product("Brisk Descaler", 12) }),
      },
    });
    const id = startPrices(
      db,
      settingsFor(model.url),
      { words: "Brisk K2 kettle", where: { country: "Canada", currency: "CAD" } },
      { net, pacer: madeUpPacer().pacer },
    );
    const r = await ended(db, id);
    assert.equal(r.state, "done", r.error);
    assert.deepEqual(r.result?.searches, ["Brisk K2 kettle price Canada"]);
    assert.deepEqual(
      r.result?.offers.map((o) => o.is),
      ["unsorted", "unsorted"],
    );
    assert.equal(r.result?.lead, null);
    assert.match(r.result?.short ?? "", /weren't sorted/);
    assert.ok(prompts.some((p) => p.includes('its page says: "The K2 in steel, 1.7 litres, sold as a tester."')));
    assert.equal(listPrices(db)[0].count, 2);
  } finally {
    await model.close();
  }
});

test("money is the run's currency's: its sign, its code before or after, a dollar's prefix; a bare budget counts", () => {
  assert.equal(marked("CHF 30, 45 CHF, $12, 84.99 $ and €5", "CHF"), "$30, $45, £12, £84.99 and £5");
  assert.equal(marked("C$30, US$30, $30 $40, ₹30", "CAD"), "$30, £30, $30 $40, £30");
  const chf = [offer(1, 4500, { name: "Fen serum 30 ml" })];
  const notes = (texts: string[]) => texts.map((text) => ({ kind: "watch-out", text, offers: [1] }));
  // in a franc run, "CHF 30" leans on no price (the 30 is a size); "CHF 45" is the price; "30 SEK" is another currency
  const got = checkNotes(
    { short: "", notes: notes(["It is CHF 30.", "It is CHF 45.", "It is 30 SEK."]) },
    chf,
    "",
    "CHF",
  );
  assert.deepEqual(
    got.notes.map((n) => n.text),
    ["It is CHF 45."],
  );
  // a rupee run: ₹30 is no price of a 30 ml bottle
  const inr = [offer(1, 450000, { name: "Fen serum 30 ml" })];
  assert.equal(checkNotes({ short: "", notes: notes(["Only ₹30."]) }, inr, "", "INR").dropped, 1);
  // a budget written bare in my words is money
  const cad = [offer(1, 8499)];
  const kept = checkNotes(
    { short: "", notes: notes(["Under your $90 budget: $84.99."]) },
    cad,
    "a kettle under 90",
    "CAD",
  );
  assert.equal(kept.notes.length, 1);
  // another currency's money is never grounded, even when the number matches
  assert.equal(checkNotes({ short: "", notes: notes(["It is 84.99 USD there."]) }, cad, "", "CAD").dropped, 1);
});

test("every search names the country, as a whole word", () => {
  assert.deepEqual(tidy(["USB-C charger", "USB-C charger US", "kettle"], "US"), ["USB-C charger US", "kettle US"]);
  assert.deepEqual(tidy(["Brisk K2 price", "Brisk K2 Canada"], "Canada", ["Brisk K2 Canada"]), [
    "Brisk K2 price Canada",
  ]);
});
