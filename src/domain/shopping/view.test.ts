// The want's view on made-up wants: a product placed by its US list price says so in words; the pricing line says when
// the prices sit too close for a band and when too few share a scale; the home card names each product once; a label
// kept before v1.3 shows today's word. An editors' list (Step 2) shows no question: nothing on it is weighed. The
// made-up brand want shows its pieces first, the editors' picks in bands around them.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { migrate } from "../../db/migrate.ts";
import { sectionsOf } from "../../shared/shopping.ts";
import { MADE_UP_NEED, madeUpProducts, seedMadeUpBrandWant, seedMadeUpWant } from "./made-up.ts";
import { addWant, getWant, productsOf, saveProduct, setRank, updateWant } from "./store.ts";
import { rerank, shoppingHome, wantView } from "./view.ts";

const setup = () => {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  migrate(db, ":memory:");
  return db;
};
// a want of three made-up products, each priced by a review's Canadian list price (or none)
const three = (db: DatabaseSync, prices: (number | null)[]) => {
  const id = addWant(db, { words: "a robot vacuum" });
  updateWant(db, id, { state: "done", need: MADE_UP_NEED, job: null });
  for (const [i, p] of madeUpProducts().slice(0, 3).entries())
    saveProduct(db, id, { ...p, usual: prices[i], evidence: { ...p.evidence, list: undefined } });
  rerank(db, id);
  return wantView(db, id);
};

test("a product placed by its US list price says so in words; the pricing line says when no band stands out", () => {
  const db = setup();
  const seeded = wantView(db, seedMadeUpWant(db));
  const vela = seeded?.products.find((p) => p.name === "Vela V2");
  assert.deepEqual([vela?.band, vela?.bandBy], ["premium", "list"]);
  assert.equal(vela?.bandNote, "Placed by its US list price: US$1,099 in labs.example's review");
  // a product its Canadian price placed needs no note
  assert.equal(seeded?.products.find((p) => p.name === "Orla S20")?.bandNote, "");
  assert.equal(
    seeded?.pricing,
    "One product is placed by the reviews' US list prices: no CAD price is known for it yet. My budget is checked against CAD prices only.",
  );
  // C$299, C$349 and C$399 are all mid-priced: no Premium or Best cheap stands out, and the page says why
  const close = three(db, [39_900, 34_900, 29_900]);
  assert.deepEqual(
    close?.products.map((p) => p.band),
    ["mid", "mid", "mid"],
  );
  assert.equal(close?.pricing, "The prices sit close together, so no Premium or Best cheap stands out.");
  // two prices make no scale
  const two = three(db, [39_900, null, 29_900]);
  assert.ok(two?.products.every((p) => p.band === null));
  assert.equal(
    two?.pricing,
    "Premium and Best cheap need three of these products priced alike; so far 2 have a CAD price.",
  );
});

test("the home card names each product once, by its first label; a label kept before v1.3 shows today's word", () => {
  const db = setup();
  const id = seedMadeUpWant(db);
  const picks = shoppingHome(db).wants.find((w) => w.id === id)?.picks ?? [];
  // Fen Clean 3 is Best value and best for hair tangle: one pick
  assert.deepEqual(
    picks.map((p) => p.name),
    [...new Set(picks.map((p) => p.name))],
  );
  assert.deepEqual(
    picks.find((p) => p.name === "Fen Clean 3"),
    { label: "Best value", name: "Fen Clean 3" },
  );
  // a want ranked before v1.3 kept the word "Budget" on its label: it reads "Best cheap" until the next ranking
  const r5 = productsOf(db, id).find((p) => p.name === "Brisk R5");
  assert.ok(r5);
  setRank(db, r5.id, { ...r5, labels: [{ key: "budget", text: "Budget" }] });
  assert.deepEqual(wantView(db, id)?.products.find((p) => p.name === "Brisk R5")?.labels, [
    { key: "budget", text: "Best cheap" },
  ]);
});

test("an editors' list shows no question: no answer moves anything on it", () => {
  const db = setup();
  const id = seedMadeUpWant(db);
  assert.equal(wantView(db, id)?.basis, "tested");
  // the same products as editors' picks: every score is gone, and no question moves the top pick (with no score to
  // move, the list could pass for one not ranked yet, where every question shows)
  const w = getWant(db, id);
  if (w?.result) updateWant(db, id, { result: { ...w.result, basis: "editors" } });
  rerank(db, id);
  const editors = wantView(db, id);
  assert.equal(editors?.basis, "editors");
  assert.deepEqual(
    editors?.questions.map((q) => q.changes),
    [false, false],
  );
  assert.ok(editors?.products.every((p) => p.score === null));
});

test("the made-up brand want: its two pieces first, read on its store; then the editors' picks in bands around them", () => {
  const db = setup();
  const view = wantView(db, seedMadeUpBrandWant(db));
  assert.deepEqual([view?.basis, view?.brand?.name, view?.brand?.pieces], ["editors", "Fen", 2]);
  assert.deepEqual(
    view?.products.map((p) => [p.name, p.place, p.band, p.labels.map((l) => l.key).join(" ")]),
    [
      ["Fen Cable Crew", 0, null, ""],
      ["Fen Merino Crew", 0, null, ""],
      // by picks, ties in the order met (here, by name: no ranking came before); bands around Fen's C$129 and C$149
      ["Brisk Cable Knit", 1, "mid", "overall"],
      ["Nimbo Lambswool", 2, "budget", "budget"],
      ["Tidal Shetland", 3, "premium", "premium"],
      ["Kova Merino Zip", 4, null, ""],
      ["Orla Merino V", 5, "budget", ""],
      ["Vela Cashmere Crew", 6, "premium", ""],
    ],
  );
  const sections = sectionsOf(view as NonNullable<typeof view>);
  assert.deepEqual(
    sections.map((s) => [s.key, s.products.length]),
    [
      ["brand", 2],
      ["overall", 1],
      ["premium", 2],
      ["cheap", 2],
      ["rest", 1],
    ],
  );
  // a piece's card says what its store's data gave beside the price
  const crew = view?.products.find((p) => p.name === "Fen Merino Crew")?.offers[0];
  assert.deepEqual([crew?.rating, crew?.ratings, crew?.material], [4.6, 128, "100% merino wool"]);
});
