// A want's sections, on made-up finalists: Best overall, Premium with the rest of its band, Best value, Best cheap with
// the rest of its band, then the rest of the list; each product once, in place order within its section; a section
// with nothing in it stays out, and a label an earlier section's card holds is said in the later section's hint. In
// brand mode (v1.3) the brand's own pieces come first, every one the domain pinned (a roundup's "The Fen Company"
// too), and the bands are said around its prices.
import assert from "node:assert/strict";
import { test } from "node:test";
import { type Band, LABEL_WORDS, type LabelKey, type ProductView, sectionsOf } from "./shopping.ts";

let place = 0;
const pv = (id: string, labels: Exclude<LabelKey, "for">[], band: Band | null): ProductView => ({
  id,
  want: "w",
  key: id.toLowerCase(),
  name: `Made-up ${id}`,
  brand: "Made-up",
  models: [],
  facts: {},
  labels: labels.map((key) => ({ key, text: LABEL_WORDS[key] })),
  score: 90,
  place: ++place,
  out: "",
  flags: [],
  words: { why: [], tradeoff: null, notFor: null, pros: [], cons: [], skip: [] },
  usual: null,
  evidence: { sources: 2, a: 1, b: 1, newest: null, thin: false, old: false, refs: [] },
  starred: false,
  status: "open",
  target: null,
  watch: null,
  found: "",
  updated: "",
  price: null,
  priceFrom: null,
  priceNote: "",
  band,
  bandBy: band ? "region" : null,
  bandNote: "",
  best: null,
  verdict: null,
  offers: [],
  reach: { read: 0, links: 0, blocked: 0, text: 0 },
  budget: null,
});
const shape = (products: ProductView[]) =>
  sectionsOf({ products }).map((s) => [s.title, s.products.map((p) => p.id)] as const);

test("the sections: Best overall, Premium with its band, Best value, Best cheap with its band, then the rest", () => {
  place = 0;
  // in place order: a premium-band product placed before the Premium pick still follows it in its section
  const products = [
    pv("LEAD", ["overall"], "mid"),
    pv("DEAR", [], "premium"),
    pv("PREMIUM", ["premium"], "premium"),
    pv("VALUE", ["value"], "mid"),
    pv("MID", [], "mid"),
    pv("CHEAP", ["budget"], "budget"),
    pv("LOW", [], "budget"),
    pv("UNPRICED", [], null),
  ];
  assert.deepEqual(shape(products), [
    ["Best overall", ["LEAD"]],
    ["Premium", ["PREMIUM", "DEAR"]],
    ["Best value", ["VALUE"]],
    ["Best cheap", ["CHEAP", "LOW"]],
    ["The rest of the list", ["MID", "UNPRICED"]],
  ]);
  // each product once
  assert.equal(sectionsOf({ products }).flatMap((s) => s.products).length, products.length);
});

test("an empty section stays out; a label the best overall holds is said in its band's section", () => {
  place = 0;
  // the best overall is the best cheap one: its card carries both chips, and the cheap band's section says so
  const sections = sectionsOf({
    products: [pv("LEAD", ["overall", "budget"], "budget"), pv("MID", [], "mid"), pv("LOW", [], "budget")],
  });
  assert.deepEqual(
    sections.map((s) => [s.key, s.products.map((p) => p.id)]),
    [
      ["overall", ["LEAD"]],
      ["cheap", ["LOW"]],
      ["rest", ["MID"]],
    ],
  );
  assert.match(sections[1].hint, /^The best overall is also the best cheap one\. /);
  // with no price band and no label but the best overall's, two sections
  place = 0;
  assert.deepEqual(shape([pv("LEAD", ["overall"], null), pv("A", [], null), pv("B", [], null)]), [
    ["Best overall", ["LEAD"]],
    ["The rest of the list", ["A", "B"]],
  ]);
  // no label earned (the sources measured too little): one section, and its hint says why
  place = 0;
  const bare = sectionsOf({ products: [pv("A", [], null), pv("B", [], null)] });
  assert.deepEqual(
    bare.map((s) => [s.key, s.products.length]),
    [["rest", 2]],
  );
  assert.match(bare[0].hint, /^No product earned a label: the sources measured too little of what matters\. /);
});

test("in brand mode the brand's pieces come first, its section kept with its why; the bands said around its prices", () => {
  place = 0;
  const piece = (id: string, price: number): ProductView => ({
    ...pv(id, [], null),
    brand: "Fen",
    place: 0,
    price,
    priceFrom: "offer",
    evidence: { ...pv(id, [], null).evidence, from: "store" },
  });
  const brand = { name: "Fen", store: "https://fen.example/xx/en/", how: "wikidata" as const, pieces: 2, why: "" };
  const products = [
    piece("CREW", 12_900),
    piece("CABLE", 14_900),
    pv("LEAD", ["overall"], "mid"),
    pv("DEAR", [], "premium"),
  ];
  const sections = sectionsOf({ products, brand, basis: "editors" });
  assert.deepEqual(
    sections.map((s) => [s.key, s.title, s.products.map((p) => p.id)]),
    [
      ["brand", "Fen", ["CREW", "CABLE"]],
      ["overall", "Best overall", ["LEAD"]],
      ["premium", "Premium", ["DEAR"]],
    ],
  );
  assert.match(sections[0].hint, /^Fen's own pieces, read on its store/);
  assert.match(sections[2].hint, /^Dearer than Fen's pieces by a third or more/);
  assert.match(sections[1].hint, /^The most picks among the editors kestrel trusts/);
  // a store that couldn't be read: the brand's section stays, empty, and says why
  place = 0;
  const shut = sectionsOf({
    products: [pv("LEAD", ["overall"], "mid")],
    brand: { ...brand, pieces: 0, why: "Fen's store turns automated readers away: its front page is linked" },
  });
  assert.deepEqual(
    shut.map((s) => [s.key, s.products.length]),
    [
      ["brand", 0],
      ["overall", 1],
    ],
  );
  assert.equal(shut[0].hint, "Fen's store turns automated readers away: its front page is linked.");
});

test("in brand mode every product pinned first sits in the brand's section, its official 'The' or company word aside", () => {
  place = 0;
  const brand = { name: "Fen", store: "https://fen.example/xx/en/", how: "wikidata" as const, pieces: 1, why: "" };
  const base = pv("CREW", [], null);
  // the domain pins every product of the brand, as its letters fold: a roundup that writes "The Fen Company" too
  const sections = sectionsOf({
    products: [
      { ...base, brand: "Fen", place: 0, evidence: { ...base.evidence, from: "store" } },
      { ...pv("ROUNDUP", [], null), brand: "The Fen Company", place: 0 },
      pv("LEAD", ["overall"], "mid"),
    ],
    brand,
  });
  assert.deepEqual(
    sections.map((s) => [s.key, s.products.map((p) => p.id)]),
    [
      ["brand", ["CREW", "ROUNDUP"]],
      ["overall", ["LEAD"]],
    ],
  );
  assert.match(sections[0].hint, /^Fen's own pieces, read on its store, then those the roundups picked/);
});
