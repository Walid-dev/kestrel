// The Wikidata lookup on a made-up Wikidata (a stand-in fetch) and made-up stores: the brand's own item by its exact
// label or alias, never a namesake; a second item only as the same maker; a deprecated or ended website dropped; the
// region's website first (its jurisdiction, then its domain, then its path, the first item's before the second's); a
// profile or a marketplace shop is no store; the front page's en-CA
// link or redirect moves the store to the region's, never to a host without the brand's letters; a look-alike host
// and a shared platform's other shops never belong; every request carries the reader's User-Agent, one at a time and
// seven seconds apart, nothing sent before it, each class written whole; a 429 stops the lookups. Nothing is real.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Reach } from "../web.ts";
import { onSites, Pacer, SHOP_AGENT } from "./product-data.ts";
import { BRAND_CLASSES, type Limiter, lookupBrand, type Official, ORGANIZATION, toRegion } from "./wikidata.ts";

type Claim = { url: string; rank?: string; region?: string; ended?: boolean };
type Entity = { label: string; aliases?: string[]; description?: string; pages?: number };
type World = {
  hits: (srsearch: string) => string[];
  entities: Record<string, Entity>;
  claims: Record<string, Claim[]>;
};

// a made-up Wikidata: the search, the entities and the claims answer from the world; a status replaces every answer
function wikidata(world: World, status?: { code: number; headers?: Record<string, string> }) {
  const asked: { url: URL; init: RequestInit | undefined }[] = [];
  const get = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    asked.push({ url, init });
    if (status) return new Response("{}", { status: status.code, headers: status.headers });
    const p = url.searchParams;
    const json = (v: unknown) => new Response(JSON.stringify(v), { headers: { "content-type": "application/json" } });
    if (p.get("list") === "search")
      return json({ query: { search: world.hits(p.get("srsearch") ?? "").map((title) => ({ ns: 0, title })) } });
    if (p.get("action") === "wbgetentities") {
      const entities: Record<string, unknown> = {};
      for (const id of (p.get("ids") ?? "").split("|")) {
        const e = world.entities[id];
        if (!e) continue;
        entities[id] = {
          id,
          labels: { en: { language: "en", value: e.label } },
          descriptions: e.description ? { en: { language: "en", value: e.description } } : {},
          aliases: { en: (e.aliases ?? []).map((value) => ({ language: "en", value })) },
          sitelinks: Object.fromEntries(
            Array.from({ length: e.pages ?? 0 }, (_, i) => [`wiki${i}`, { site: `wiki${i}`, title: e.label }]),
          ),
        };
      }
      return json({ entities, success: 1 });
    }
    if (p.get("action") === "wbgetclaims")
      return json({
        claims: {
          P856: (world.claims[p.get("entity") ?? ""] ?? []).map((c) => ({
            mainsnak: { snaktype: "value", property: "P856", datavalue: { value: c.url, type: "string" } },
            type: "statement",
            rank: c.rank ?? "normal",
            qualifiers: {
              ...(c.region
                ? {
                    P1001: [
                      { datavalue: { value: { "entity-type": "item", id: c.region }, type: "wikibase-entityid" } },
                    ],
                  }
                : {}),
              ...(c.ended ? { P582: [{ datavalue: { value: { time: "+2020-01-01T00:00:00Z" }, type: "time" } }] } : {}),
            },
          })),
        },
      });
    return json({ error: { code: "badvalue" } });
  }) as typeof fetch;
  return { get, asked };
}

// a pacer on a made-up clock: every wait kept, none slept
function clock() {
  let now = 1_000_000;
  const waits: number[] = [];
  const pacer = new Pacer({
    now: () => now,
    gapMs: 7000,
    sleep: async (ms) => {
      waits.push(ms);
      now += ms;
    },
  });
  return { pacer, waits, now: () => now, later: (ms: number) => (now += ms) };
}

const FEN_ITEM = "Q9000001";
const NAMESAKE = "Q9000002";
const ENTITIES: Record<string, Entity> = {
  [FEN_ITEM]: { label: "Fen", aliases: ["Fen Apparel Inc."], description: "made-up clothing brand", pages: 2 },
  [NAMESAKE]: { label: "Fenland Records", description: "made-up record label", pages: 9 },
};
const REGION = { key: "ca", wikidata: "Q16" };
const lookup = (world: World, c = clock(), limiter: Limiter = { until: 0 }, brand = "Fen") => {
  const w = wikidata(world);
  return { w, c, got: lookupBrand(brand, REGION, ["clothing"], { fetch: w.get, pacer: c.pacer, limiter, now: c.now }) };
};
const fenWorld = (claims: Claim[]): World => ({
  hits: () => [NAMESAKE, FEN_ITEM],
  entities: ENTITIES,
  claims: { [FEN_ITEM]: claims },
});
const found = async (p: Promise<unknown>): Promise<Official> => {
  const r = (await p) as { ok: boolean; found: Official | null };
  assert.ok(r.ok && r.found, JSON.stringify(r));
  return r.found as Official;
};

test("the brand's own item, never a namesake; deprecated and ended websites dropped; the region's marked website first", async () => {
  const { got, w } = lookup(
    fenWorld([
      { url: "https://fen.example/", rank: "preferred" },
      { url: "https://fen.example/ca/en/", region: "Q16" },
      { url: "https://old-fen.example/", rank: "deprecated" },
      { url: "https://fen-shop.example/", ended: true },
      { url: "https://social.example/fen" },
    ]),
  );
  const f = await found(got);
  assert.deepEqual([f.entity, f.name, f.store, f.local], [FEN_ITEM, "Fen", "https://fen.example/ca/en/", true]);
  // the social profile is no store and never joins the set; the dropped websites neither
  assert.deepEqual(f.domains, ["fen.example"]);
  // the namesake was never asked for its websites
  assert.deepEqual(
    w.asked
      .filter((a) => a.url.searchParams.get("action") === "wbgetclaims")
      .map((a) => a.url.searchParams.get("entity")),
    [FEN_ITEM],
  );
  // an alias names it too, its company word aside
  const alias = lookup(fenWorld([{ url: "https://fen.example/" }]), clock(), { until: 0 }, "Fen Apparel");
  assert.equal((await found(alias.got)).entity, FEN_ITEM);
  // an official name with a leading "The" and a company word is the brand my words write without them
  const official = lookup({
    hits: () => [FEN_ITEM],
    entities: { [FEN_ITEM]: { label: "The Fen Company" } },
    claims: { [FEN_ITEM]: [{ url: "https://fen.example/" }] },
  });
  assert.equal((await found(official.got)).entity, FEN_ITEM);
  // two items of the brand's letters: the exact label first, then the one whose description names the kind, before
  // the one with the most Wikipedia pages
  const twins = (fen: Entity, other: Entity) => ({
    hits: () => ["Q9000003", FEN_ITEM],
    entities: { Q9000003: other, [FEN_ITEM]: fen },
    claims: { Q9000003: [{ url: "https://fen-energy.example/" }], [FEN_ITEM]: [{ url: "https://fen.example/" }] },
  });
  // the exact label wins over a description that names the kind and more pages
  const exact = twins({ label: "Fen", pages: 1 }, { label: "FEN", description: "made-up clothing maker", pages: 30 });
  assert.equal((await found(lookup(exact).got)).entity, FEN_ITEM);
  // neither exact: the description that names the kind wins over more pages
  const kind = twins({ label: "fen", description: "made-up clothing brand", pages: 1 }, { label: "FEN", pages: 30 });
  assert.equal((await found(lookup(kind).got)).entity, FEN_ITEM);
  // no item whose label or alias is the brand: Wikidata doesn't know it, an answer too
  const none = lookup({ hits: () => [NAMESAKE], entities: ENTITIES, claims: {} });
  assert.deepEqual(await none.got, { ok: true, found: null });
});

test("the region's website: its jurisdiction, then its domain, then its path, then the exact item's preferred one", async () => {
  const store = async (claims: Claim[]) => {
    const f = await found(lookup(fenWorld(claims)).got);
    return [f.store, f.local];
  };
  const plain = { url: "https://fen.example/", rank: "preferred" };
  assert.deepEqual(
    await store([plain, { url: "https://fen.ca/" }, { url: "https://fen.example/intl/", region: "Q16" }]),
    ["https://fen.example/intl/", true],
  );
  assert.deepEqual(await store([plain, { url: "https://fen.example/en-ca/" }, { url: "https://fen.ca/" }]), [
    "https://fen.ca/",
    true,
  ]);
  assert.deepEqual(await store([plain, { url: "https://fen.example/en-ca/" }]), ["https://fen.example/en-ca/", true]);
  assert.deepEqual(await store([{ url: "https://fen.example/us/" }, plain]), ["https://fen.example/", false]);
});

test("a second item of the brand's name joins only as the same maker; the first item's region website comes first", async () => {
  const OTHER = "Q9000004";
  const pair = (other: Entity, own: Claim[], theirs: Claim[]): World => ({
    hits: () => [OTHER, FEN_ITEM],
    entities: { [FEN_ITEM]: { label: "Fen", description: "made-up clothing brand", pages: 5 }, [OTHER]: other },
    claims: { [FEN_ITEM]: own, [OTHER]: theirs },
  });
  // a namesake of the same exact name, a plumber on its own .ca site: never the brand's store, never in its set
  const plumber = await found(
    lookup(
      pair(
        { label: "Fen", description: "made-up plumbing company", pages: 1 },
        [{ url: "https://fen-apparel.example/" }],
        [{ url: "https://fen-plumbing.ca/" }],
      ),
    ).got,
  );
  assert.deepEqual(
    [plumber.entity, plumber.store, plumber.local, plumber.domains],
    [FEN_ITEM, "https://fen-apparel.example/", false, ["fen-apparel.example"]],
  );
  // the brand's company item on the brand's own site joins: its Canadian website serves when the brand's has none
  const company = await found(
    lookup(
      pair({ label: "Fen Inc.", pages: 1 }, [{ url: "https://fen.example/" }], [{ url: "https://ca.fen.example/" }]),
    ).got,
  );
  assert.deepEqual([company.store, company.local, company.domains], ["https://ca.fen.example/", true, ["fen.example"]]);
  // both with a region website: the first item's under its region path, before the second's on the region's domain
  const both = await found(
    lookup(
      pair(
        { label: "Fen Group", description: "made-up clothing company", pages: 1 },
        [{ url: "https://fen.example/en-ca/" }],
        [{ url: "https://fen.ca/" }],
      ),
    ).got,
  );
  assert.deepEqual([both.store, both.domains], ["https://fen.example/en-ca/", ["fen.example", "fen.ca"]]);
});

test("a profile or a marketplace shop is no store; a look-alike host and a shared platform's other shops never belong", async () => {
  const pages = await found(
    lookup(fenWorld([{ url: "https://social.example/fen" }, { url: "https://market.example/shop/fen" }])).got,
  );
  assert.deepEqual([pages.store, pages.domains], ["", []]);
  // a shop on a shared platform's host is that host alone
  const shared = await found(lookup(fenWorld([{ url: "https://fen.shops.example/" }])).got);
  assert.deepEqual(shared.domains, ["fen.shops.example"]);
  assert.equal(onSites("https://fen.shops.example/products/merino-crew", shared.domains), true);
  assert.equal(onSites("https://other.shops.example/products/merino-crew", shared.domains), false);
  // the brand's own site and its hosts belong; a look-alike never does
  const own = await found(lookup(fenWorld([{ url: "https://www.fen.example/" }])).got);
  assert.deepEqual(own.domains, ["fen.example"]);
  assert.equal(onSites("https://ca.fen.example/p/merino-crew", own.domains), true);
  assert.equal(onSites("https://fen-store.example/p/merino-crew", own.domains), false);
  assert.equal(onSites("https://fen.example.evil.example/p", own.domains), false);
});

test("every request carries the reader's User-Agent, one at a time, seven seconds apart; each class written whole", async () => {
  const { got, w, c } = lookup(fenWorld([{ url: "https://fen.example/" }]));
  await got;
  assert.deepEqual(
    w.asked.map((a) => a.url.searchParams.get("action")),
    ["query", "wbgetentities", "wbgetclaims"],
  );
  for (const a of w.asked) {
    assert.equal(a.url.origin + a.url.pathname, "https://www.wikidata.org/w/api.php");
    const headers = (a.init?.headers ?? {}) as Record<string, string>;
    assert.equal(headers["user-agent"], SHOP_AGENT);
    assert.equal(a.init?.redirect, "error");
    assert.equal(a.init?.method ?? "GET", "GET");
  }
  // the first request is the search: nothing sent before it, and nothing of mine but the brand's name
  const search = w.asked[0].url.searchParams.get("srsearch") ?? "";
  assert.equal(search, `Fen haswbstatement:P856 haswbstatement:${BRAND_CLASSES.map((k) => `P31=${k}`).join("|")}`);
  assert.doesNotMatch(search, /\|Q\d/);
  assert.deepEqual(c.waits, [7000, 7000]);
  // no brand or company item: organization alone, once
  const org = wikidata({
    hits: (s) => (s.includes(`P31=${ORGANIZATION}`) ? [FEN_ITEM] : []),
    entities: ENTITIES,
    claims: {},
  });
  const r = await lookupBrand("Fen", REGION, [], { fetch: org.get, pacer: clock().pacer, limiter: { until: 0 } });
  assert.equal(r.ok, true);
  assert.deepEqual(
    org.asked.slice(0, 2).map((a) => a.url.searchParams.get("srsearch")?.split("haswbstatement:")[2]),
    [BRAND_CLASSES.map((k) => `P31=${k}`).join("|"), `P31=${ORGANIZATION}`],
  );
});

test("a 429 stops the lookups until its Retry-After; a failure is no answer", async () => {
  const c = clock();
  const limiter: Limiter = { until: 0 };
  const shut = wikidata(fenWorld([]), { code: 429, headers: { "retry-after": "120" } });
  const first = await lookupBrand("Fen", REGION, [], { fetch: shut.get, pacer: c.pacer, limiter, now: c.now });
  assert.deepEqual([first.ok, !first.ok && first.why], [false, "limited"]);
  assert.equal(shut.asked.length, 1);
  // the rest of the run, and the next run inside the two minutes: nothing is asked
  const again = await lookupBrand("Brisk", REGION, [], { fetch: shut.get, pacer: c.pacer, limiter, now: c.now });
  assert.deepEqual([again.ok, shut.asked.length], [false, 1]);
  c.later(121_000);
  const open = wikidata(fenWorld([{ url: "https://fen.example/" }]));
  const after = await lookupBrand("Fen", REGION, [], { fetch: open.get, pacer: c.pacer, limiter, now: c.now });
  assert.equal(after.ok, true);
  // a server fault is a failure, never "Wikidata doesn't know it"
  const down = wikidata(fenWorld([]), { code: 503 });
  const failed = await lookupBrand("Fen", REGION, [], { fetch: down.get, pacer: clock().pacer, limiter: { until: 0 } });
  assert.deepEqual([failed.ok, !failed.ok && failed.why], [false, "failed"]);
});

// made-up stores' front pages, through the store reader's politeness on a made-up internet
const REACH: Reach = { resolve: async () => ["93.184.215.14"], head: async () => ({ status: 200, location: null }) };
function stores(pages: Record<string, { status?: number; location?: string; body?: string }>) {
  const get = (async (input: string | URL | Request) => {
    const p = pages[String(input)];
    if (!p) return new Response("not here", { status: 404 });
    return new Response(p.body ?? "", { status: p.status ?? 200, headers: p.location ? { location: p.location } : {} });
  }) as typeof fetch;
  return { net: { reach: REACH, fetch: get }, pacer: new Pacer({ sleep: async () => {} }) };
}
const BASE: Official = {
  entity: FEN_ITEM,
  name: "Fen",
  names: ["Fen"],
  domains: ["fen.example"],
  store: "https://fen.example/",
  local: false,
};

test("the front page's en-CA link or redirect moves the store to the region's; never to a host without the brand's letters", async () => {
  const linked = await toRegion(
    BASE,
    "Fen",
    REGION,
    stores({
      "https://fen.example/": {
        body: '<html><head><link rel="alternate" hreflang="en-US" href="https://fen.example/"><link rel="alternate" hreflang="fr-CA" href="https://ca.fen.example/fr/"><link rel="alternate" hreflang="en-CA" href="https://ca.fen.example/"></head></html>',
      },
    }),
  );
  assert.deepEqual([linked.store, linked.local, linked.domains], ["https://ca.fen.example/", true, ["fen.example"]]);
  const redirected = await toRegion(
    BASE,
    "Fen",
    REGION,
    stores({
      "https://fen.example/": { status: 302, location: "https://fen.example/en-ca/" },
      "https://fen.example/en-ca/": { body: "<html><head><title>Fen</title></head></html>" },
    }),
  );
  assert.deepEqual([redirected.store, redirected.local], ["https://fen.example/en-ca/", true]);
  // a redirect, or a Canadian link, to a host without the brand's letters is no store of the brand
  const away = await toRegion(
    BASE,
    "Fen",
    REGION,
    stores({
      "https://fen.example/": { status: 301, location: "https://distributor.example/brands/fen" },
      "https://distributor.example/brands/fen": {
        body: '<link rel="alternate" hreflang="en-CA" href="https://market.example/ca/fen">',
      },
    }),
  );
  assert.deepEqual(away, BASE);
  // a front page that turns the reader away leaves Wikidata's choice
  const shut = await toRegion(BASE, "Fen", REGION, stores({ "https://fen.example/": { status: 403 } }));
  assert.deepEqual(shut, BASE);
});
