// A brand's own store, on the real migrations in memory and a stand-in lookup: the answer kept with its date and asked
// again after 90 days; a failure never kept; the region file's brand store first, at no lookup; a brand Wikidata
// doesn't know stays unverified, and no store of it is read; no lookup with reading off, nor with a name that holds
// something of mine; a 429 stops the run's lookups; a store the region file only links to stays a link, even when
// Wikidata names it. Made-up brands and stores only.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { Looked } from "../../ai/shopping/wikidata.ts";
import { migrate } from "../../db/migrate.ts";
import { brandSite, knownSite, lookups, onBrandStore } from "./brands.ts";
import { storesOf } from "./offers.ts";
import type { Region } from "./region.ts";
import { scrubContext } from "./scrub.ts";

const REGION: Region = {
  key: "xx",
  name: "Made-up",
  currency: "CAD",
  searchWords: "",
  stores: [
    {
      domain: "brisk-shop.example",
      name: "Brisk's shop",
      groups: [],
      read: "link",
      searchUrl: "https://brisk-shop.example/s?q={q}",
    },
    // a chain the region file only links to (it turns automated readers away), which sells its own label too
    {
      domain: "kova-outfitters.example",
      name: "Kova Outfitters",
      groups: [],
      read: "link",
      searchUrl: "https://kova-outfitters.example/s?q={q}",
    },
  ],
  brandStores: { Orla: "orla.example", Brisk: "brisk-shop.example" },
  tagRules: {},
  linkTools: [],
  modelRules: [],
  reviewSources: [],
};
const FEN: Looked = {
  ok: true,
  found: {
    entity: "Q9000001",
    name: "Fen",
    names: ["Fen"],
    domains: ["fen.example"],
    store: "https://fen.example/xx/en/",
    local: true,
  },
};
// Wikidata names the chain's own site as its label's official website
const KOVA: Looked = {
  ok: true,
  found: {
    entity: "Q9000002",
    name: "Kova",
    names: ["Kova", "Kova Outfitters"],
    domains: ["kova-outfitters.example"],
    store: "https://www.kova-outfitters.example/",
    local: false,
  },
};

function setup(answers: Record<string, Looked>) {
  const db = new DatabaseSync(":memory:");
  migrate(db, ":memory:");
  const asked: string[] = [];
  const look = async (brand: string): Promise<Looked> => {
    asked.push(brand);
    return answers[brand] ?? { ok: true, found: null };
  };
  const scrub = scrubContext({ words: "a wool sweater", budget: 600, note: "made-up note" }, null);
  const deps = (now: string, more = {}) => ({ now: new Date(now), read: true, scrub, look, ...more });
  return { db, asked, deps };
}

test("a brand's site is kept with its date and asked again after 90 days; a failure is never kept", async () => {
  const { db, asked, deps } = setup({ Fen: FEN });
  const first = await brandSite(db, REGION, "Fen", deps("2026-11-29T12:00:00Z"));
  assert.deepEqual(
    [first.site?.how, first.site?.store, first.site?.domains, first.site?.path, first.site?.checked, first.asked],
    ["wikidata", "https://fen.example/xx/en/", ["fen.example"], "/xx/en/", "2026-11-29T12:00:00.000Z", true],
  );
  // kept: within 90 days it costs no request
  await brandSite(db, REGION, "Fen", deps("2027-02-20T12:00:00Z"));
  assert.deepEqual(asked, ["Fen"]);
  // after 90 days it is asked again; a failure then keeps nothing, and the answer kept stays
  const failed = await brandSite(db, REGION, "Fen", {
    ...deps("2027-03-01T12:00:00Z"),
    look: async (): Promise<Looked> => ({ ok: false, why: "failed", detail: "it answered 503" }),
  });
  assert.deepEqual(
    [failed.asked, failed.failed, failed.site?.checked],
    [true, "Wikidata couldn't be reached", "2026-11-29T12:00:00.000Z"],
  );
  await brandSite(db, REGION, "Fen", deps("2027-03-01T12:00:00Z"));
  assert.deepEqual(asked, ["Fen", "Fen"]);
  assert.equal(knownSite(db, REGION, "Fen")?.checked, "2027-03-01T12:00:00.000Z");
});

test("the region file's brand store comes first and costs no lookup; a brand Wikidata doesn't know stays unverified", async () => {
  const { db, asked, deps } = setup({});
  const orla = await brandSite(db, REGION, "orla", deps("2026-11-29T12:00:00Z"));
  assert.deepEqual([orla.site?.how, orla.site?.store, orla.site?.readable], ["region", "https://orla.example/", true]);
  // a brand store the region file lists as a link store stays a link
  const brisk = await brandSite(db, REGION, "Brisk", deps("2026-11-29T12:00:00Z"));
  assert.deepEqual([brisk.site?.how, brisk.site?.readable], ["region", false]);
  assert.deepEqual(asked, []);
  // Wikidata doesn't know it: an answer too, kept and dated, with no store to read
  const nimbo = await brandSite(db, REGION, "Nimbo", deps("2026-11-29T12:00:00Z"));
  assert.deepEqual([nimbo.site?.how, nimbo.site?.store, nimbo.site?.readable], ["unknown", "", false]);
  await brandSite(db, REGION, "Nimbo", deps("2026-12-01T12:00:00Z"));
  assert.deepEqual(asked, ["Nimbo"]);
});

test("no lookup with reading off, nor for a name that holds something of mine; a 429 stops the run's lookups", async () => {
  const { db, asked, deps } = setup({ Fen: FEN });
  const off = await brandSite(db, REGION, "Fen", deps("2026-11-29T12:00:00Z", { read: false }));
  assert.deepEqual([off.site, off.asked], [null, false]);
  // my budget is 600: a brand name that holds it never leaves the computer
  const mine = await brandSite(db, REGION, "Studio 600", deps("2026-11-29T12:00:00Z"));
  assert.deepEqual([mine.asked, mine.failed], [false, "its name holds something of mine, so it wasn't looked up"]);
  assert.deepEqual(asked, []);
  // a 429: the rest of the run asks nothing more
  const session = lookups(8);
  const limited = async (): Promise<Looked> => ({ ok: false, why: "limited", detail: "429" });
  await brandSite(db, REGION, "Fen", deps("2026-11-29T12:00:00Z", { look: limited, session }));
  const after = await brandSite(db, REGION, "Tidal", deps("2026-11-29T12:00:00Z", { session }));
  assert.deepEqual([session.stopped, after.asked, asked], [true, false, []]);
  // eight new brands a run at most
  const few = lookups(2);
  for (const b of ["Kelo", "Mira", "Lumo"])
    await brandSite(db, REGION, b, deps("2026-11-29T12:00:00Z", { session: few }));
  assert.deepEqual(asked, ["Kelo", "Mira"]);
});

test("a store the region file lists as a link stays a link, even when Wikidata names it as the brand's website", async () => {
  const { db, asked, deps } = setup({ Kova: KOVA });
  const kova = await brandSite(db, REGION, "Kova", deps("2026-11-29T12:00:00Z"));
  // the answer is kept, and its front page linked; no page of it is read, as the brand's pieces or as an offer
  assert.deepEqual(
    [kova.site?.how, kova.site?.store, kova.site?.readable, asked],
    ["wikidata", "https://www.kova-outfitters.example/", false, ["Kova"]],
  );
  assert.equal(knownSite(db, REGION, "Kova")?.readable, false);
  const stores = storesOf(REGION, { storeGroups: [] }, "Kova", knownSite(db, REGION, "Kova"));
  assert.ok(!stores.some((s) => s.sites), JSON.stringify(stores));
  assert.equal(stores.find((s) => s.domain === "kova-outfitters.example")?.read, "link");
});

test("the offers find the region file's brand store by the brand's letters, and a store it only links to stays a link", () => {
  // an official company word never hides the listed store
  const orla = storesOf(REGION, { storeGroups: [] }, "Orla Inc.")[0];
  assert.deepEqual([orla?.domain, orla?.own, orla?.read], ["orla.example", true, "page"]);
  // the region file lists Brisk's shop as a link store: its own store row is a link too
  const brisk = storesOf(REGION, { storeGroups: [] }, "The Brisk Company")[0];
  assert.deepEqual([brisk?.domain, brisk?.own, brisk?.read], ["brisk-shop.example", true, "link"]);
});

test("a page belongs to the brand's store only on its official set and under its region path", () => {
  const site = { domains: ["fen.example"], path: "/xx/en/" };
  assert.equal(onBrandStore("https://fen.example/xx/en/products/merino-crew", site), true);
  assert.equal(onBrandStore("https://shop.fen.example/xx/en/products/merino-crew", site), true);
  assert.equal(onBrandStore("https://fen.example/us/en/products/merino-crew", site), false);
  assert.equal(onBrandStore("https://fen-store.example/xx/en/products/merino-crew", site), false);
  assert.equal(onBrandStore("https://fen.example/us/en/x", { domains: ["fen.example"], path: "" }), true);
});
