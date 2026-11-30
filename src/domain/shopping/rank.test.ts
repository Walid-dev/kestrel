// The ranking on made-up products: the finalists by gate and score, coverage breaking a tie, twelve at most with each
// price band's best two, the rest below the list; the bands by the middle price, my budget aside, on the region's
// prices or else the reviews' list prices, close prices making none; each label's rule (Premium and Best cheap the best
// of their bands, Best value never under the quality floor nor in the cheap band); a must-have failed or unknown; under
// half the weight known keeps a product off the list; option weights replace the category's and scale back to 100; an
// answer re-ranks; a close trio scored by ratio; a question that never moves the top. An editors' list (v1.3) ranks by
// picks: its labels need two picks and a clear lead, no Best value, no question that moves anything. In brand mode the
// brand's own prices are the bands' middle, and its pinned pieces leave fewer places.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Evidence, Fact, Need } from "../../shared/shopping.ts";
import { deciding, hardsOf, type RankProduct, rank, unmeasured, weightsFor } from "./rank.ts";

const NEED: Need = {
  mode: "compare",
  category: "made-up",
  name: "Made-up vacuum",
  draft: false,
  product: "",
  use: "",
  hard: [],
  implied: [],
  questions: [
    {
      key: "quiet",
      q: "Does noise matter?",
      options: [
        { label: "A lot", weights: { noise: 60 } },
        { label: "Not much", weights: {} },
      ],
      default: 1,
    },
  ],
  criteria: [
    { key: "a", label: "Carpet", type: "score", better: "higher", weight: 40 },
    { key: "b", label: "Hard floors", type: "score", better: "higher", weight: 30 },
    { key: "noise", label: "Noise", type: "number", unit: "dB", measured: true, better: "lower", weight: 10 },
    { key: "mop", label: "Mop", type: "bool", better: "higher", weight: 20 },
  ],
  uses: { quiet: { noise: 40 } },
  searchWords: "made-up vacuum",
  tags: [],
  traps: [],
  sources: [],
  storeGroups: [],
  refreshMonths: 12,
};
const EV: Evidence = { sources: 2, a: 1, b: 1, newest: "2026-10", thin: false, old: false, refs: ["s1", "s2"] };
const fact = (v: number | boolean): Fact => ({ v, ref: "s1", quote: String(v) });
const p = (
  id: string,
  f: Partial<Record<"a" | "b" | "noise" | "mop", number | boolean>>,
  price: number | null,
): RankProduct => ({
  id,
  facts: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, fact(v as number | boolean)])),
  price,
  evidence: EV,
});
const FIVE = [
  p("P1", { a: 90, b: 90, noise: 60, mop: true }, 50_000),
  p("P2", { a: 85, b: 88, noise: 62, mop: true }, 40_000),
  p("P3", { a: 70, b: 60, noise: 65, mop: false }, 20_000),
  p("P4", { a: 100, b: 80, noise: 70, mop: true }, 90_000),
  p("P5", { a: 40, b: 30, noise: 50, mop: false }, 9_000),
];
const byId = (r: ReturnType<typeof rank>) => Object.fromEntries(r.map((x) => [x.id, x]));

test("best value is never named under the quality floor", () => {
  const r = byId(
    rank(NEED, {}, [
      p("P1", { a: 90, b: 90, noise: 60, mop: true }, 50_000),
      p("P6", { a: 40, b: 30, noise: 50, mop: false }, 9_000),
    ]),
  );
  assert.deepEqual(r.P6.labels, []);
  assert.equal(r.P6.place, 2);
});

test("a must-have failed sends a product to also considered with its reason; an unknown is a flag, never a pass", () => {
  const need: Need = { ...NEED, hard: [{ criterion: "mop", says: "must mop", is: true }] };
  const r = byId(
    rank(
      need,
      {},
      [
        p("P1", { a: 90, b: 90, noise: 60, mop: true }, 50_000),
        p("P3", { a: 70, b: 60, noise: 65, mop: false }, 20_000),
        p("P8", { a: 80, b: 80, noise: 61 }, null),
        p("P4", { a: 100, b: 80, noise: 70, mop: true }, 90_000),
      ],
      600,
    ),
  );
  assert.equal(r.P3.out, "no mop");
  assert.equal(r.P4.out, "over the budget");
  assert.equal(r.P8.out, "");
  assert.deepEqual(r.P8.flags, ["price unknown: the budget can't be checked", "must mop: no source says"]);
  assert.equal(r.P1.place, 1);
});

test("too little measured keeps a product off the list, saying so; a missing value never beats a known one", () => {
  const r = byId(
    rank(NEED, {}, [
      p("Q1", { noise: 50 }, 30_000),
      p("Q2", { a: 90, b: 90, noise: 60, mop: true }, 40_000),
      p("Q3", { a: 70, b: 50, noise: 70, mop: false }, 20_000),
    ]),
  );
  // its one known value is the best, on a tenth of the weight: once a perfect 100 at place 1, now off the list
  assert.equal(r.Q1.place, null);
  assert.equal(r.Q1.out, "too little measured to rank: 1 of 4 criteria");
  assert.deepEqual(r.Q1.labels, []);
  assert.equal(r.Q2.place, 1);
  assert.equal(r.Q2.labels[0]?.key, "overall");
  const tie = byId(
    rank(NEED, {}, [p("T1", { a: 80 }, null), p("T2", { a: 80, b: 70 }, null), p("T3", { a: 60, b: 70 }, null)]),
  );
  assert.ok((tie.T2.place ?? 9) < (tie.T1.place ?? 9));
});

test("a use's and an answer's weights replace the category's and scale back to 100", () => {
  assert.deepEqual(weightsFor({ ...NEED, use: "quiet" }, { quiet: 1 }), {
    a: 30.76923076923077,
    b: 23.076923076923077,
    noise: 30.76923076923077,
    mop: 15.384615384615385,
  });
  const w = weightsFor(NEED, { quiet: 0 });
  assert.equal(Math.round(w.noise), 40);
  assert.equal(Math.round(Object.values(w).reduce((x, y) => x + y, 0)), 100);
});

test("an answer re-ranks; best for the need an answer names", () => {
  const before = rank(NEED, {}, FIVE)
    .sort((x, y) => (x.place ?? 9) - (y.place ?? 9))
    .map((r) => r.id);
  const after = rank(NEED, { quiet: 0 }, FIVE);
  assert.notDeepEqual(
    after.sort((x, y) => (x.place ?? 9) - (y.place ?? 9)).map((r) => r.id),
    before,
  );
  // noise named by my answer: its best finalist that isn't the best overall is best for it
  const quiet = byId(after);
  const lead = after.find((r) => r.labels.some((l) => l.key === "overall"))?.id;
  const forNoise = after.find((r) => r.labels.some((l) => l.text === "Best for noise"));
  assert.ok(forNoise && forNoise.id !== lead, JSON.stringify(after.map((r) => [r.id, r.labels])));
  assert.equal(
    quiet.P5.labels.some((l) => l.text === "Best for noise"),
    true,
  );
});

test("by ratio, not by spread: a nearly-as-good cheaper product is best value, the lowest of three close ones isn't 0", () => {
  const two = { ...NEED, criteria: NEED.criteria.slice(0, 2), questions: [] };
  const r = byId(
    rank(two, {}, [
      p("X1", { a: 90, b: 90 }, 50_000),
      p("X2", { a: 88, b: 88 }, 30_000),
      p("X3", { a: 87, b: 87 }, 25_000),
    ]),
  );
  assert.equal(r.X1.labels[0]?.key, "overall");
  assert.ok((r.X3.score ?? 0) > 90, `X3 scored ${r.X3.score}`);
  assert.ok(
    [...r.X2.labels, ...r.X3.labels].some((l) => l.key === "value"),
    JSON.stringify([r.X2.labels, r.X3.labels]),
  );
});

test("a question whose every option keeps the same top pick doesn't decide; one that moves it does", () => {
  const need: Need = {
    ...NEED,
    questions: [
      ...NEED.questions,
      {
        key: "mop",
        q: "Mop too?",
        options: [
          { label: "Yes", weights: { mop: 25 } },
          { label: "No", weights: { mop: 15 } },
        ],
        default: 0,
      },
    ],
  };
  const products = [
    p("A", { a: 95, b: 90, noise: 70, mop: true }, 50_000),
    p("B", { a: 80, b: 80, noise: 45, mop: true }, 40_000),
  ];
  assert.deepEqual([...deciding(need, {}, products)], ["quiet"]);
});

test("the places follow the scores: one scored above the best overall on under half its weight is only also considered", () => {
  // X is known on carpet alone (44% of the weight measured here), Y on hard floors and mop (56%): X scores higher
  const r = byId(rank(NEED, {}, [p("X", { a: 95 }, null), p("Y", { b: 40, mop: false }, null)]));
  assert.ok((r.X.score ?? 0) > (r.Y.score ?? 0));
  assert.deepEqual([r.Y.place, r.Y.labels[0]?.key], [1, "overall"]);
  assert.equal(r.X.place, null);
  assert.equal(r.X.out, "too little measured to rank above the best overall: 1 of 3 criteria");
});

test("thin products stay off a list one product reaches; with none reaching the floor, the list is kept and flagged", () => {
  const one = byId(
    rank(NEED, {}, [
      p("C", { a: 90, b: 80, noise: 60, mop: true }, null),
      p("A", { mop: true }, null),
      p("B", { b: 85 }, null),
    ]),
  );
  assert.equal(one.C.place, 1);
  assert.equal(one.A.out, "too little measured to rank: 1 of 4 criteria");
  assert.equal(one.B.out, "too little measured to rank: 1 of 4 criteria");
  // each known on one criterion of three that weigh the same: a third each, none at two fifths
  const even = { ...NEED, criteria: NEED.criteria.map((c) => ({ ...c, weight: 25 })) };
  const none = byId(rank(even, {}, [p("A", { mop: true }, null), p("B", { b: 85 }, null), p("D", { a: 70 }, null)]));
  for (const x of [none.A, none.B, none.D]) {
    assert.notEqual(x.place, null);
    assert.deepEqual(x.labels, []);
    assert.ok(x.flags.includes("too little measured: 1 of 3 criteria"), x.flags.join(" | "));
  }
});

test("the second live run: a must-have code can't check flags nothing, and a label needs half the kind's weight", () => {
  const byId = (r: ReturnType<typeof rank>) => Object.fromEntries(r.map((x) => [x.id, x]));
  // a score has no shared scale and a number with no limit tests nothing: "noise-cancelling" on a lab's score flagged
  // all eight pairs "no source says"
  const musts: Need = {
    ...NEED,
    hard: [
      { criterion: "a", says: "great on carpet", min: 1 },
      { criterion: "noise", says: "quiet" },
      { criterion: "mop", says: "must mop" },
      { criterion: "noise", says: "under 70 dB", max: 70 },
    ],
  };
  assert.deepEqual(
    hardsOf(musts, {}).map((h) => h.says),
    ["must mop", "under 70 dB"],
  );
  const checked = byId(
    rank(musts, {}, [p("Q", { a: 90, b: 90, mop: true }, null), p("L", { a: 80, b: 85, noise: 75, mop: true }, null)]),
  );
  assert.deepEqual(checked.Q.flags, ["under 70 dB: no source says"]);
  assert.equal(checked.L.out, "noise over 70 dB");
  // known on hard floors and noise alone (40 of 100): the list keeps its order and earns no label
  const thin = byId(rank(NEED, {}, [p("X", { b: 90, noise: 60 }, 30_000), p("Y", { b: 80, noise: 70 }, 20_000)]));
  assert.deepEqual([thin.X.place, thin.Y.place], [1, 2]);
  assert.deepEqual([...thin.X.labels, ...thin.Y.labels], []);
  assert.deepEqual(unmeasured(NEED, {}, [p("X", { b: 90, noise: 60 }, null)]), {
    share: 0.4,
    missing: [NEED.criteria[0], NEED.criteria[3]],
  });
  // the mop known too (60 of 100): the best overall is earned; the cheaper one, still at 40, earns no label
  const known = byId(
    rank(NEED, {}, [p("X", { b: 90, noise: 60, mop: true }, 30_000), p("Y", { b: 80, noise: 70 }, 20_000)], 400),
  );
  assert.deepEqual(
    known.X.labels.map((l) => l.key),
    ["overall"],
  );
  assert.deepEqual(known.Y.labels, []);
});

// two criteria that weigh alike, each product the same value on both: its score is its value against the best one's
const TWO: Need = { ...NEED, criteria: NEED.criteria.slice(0, 2), questions: [] };
const at = (id: string, v: number, price: number | null, usd?: number): RankProduct => ({
  ...p(id, { a: v, b: v }, price),
  ...(usd === undefined ? {} : { other: { price: usd * 100, currency: "USD" } }),
});
const keys = (r: { labels: { key: string }[] }) => r.labels.map((l) => l.key);
const texts = (r: { labels: { text: string }[] }) => r.labels.map((l) => l.text);

test("a cheap product outside the top ten scores still lists: each band keeps its best two", () => {
  // twelve mid-priced products score highest; two dear ones and three cheap ones score under them all
  const mids = Array.from({ length: 12 }, (_, i) => at(`M${i + 1}`, 100 - i, 40_000 + i * 1000));
  const r = byId(
    rank(TWO, {}, [
      ...mids,
      at("D1", 85, 90_000),
      at("D2", 84, 95_000),
      at("C1", 80, 15_000),
      at("C2", 79, 16_000),
      at("C3", 78, 14_000),
    ]),
  );
  const finalists = Object.values(r)
    .filter((x) => x.place !== null)
    .sort((x, y) => (x.place ?? 0) - (y.place ?? 0));
  assert.equal(finalists.length, 12);
  assert.deepEqual(
    finalists.map((x) => x.id),
    ["M1", "M2", "M3", "M4", "M5", "M6", "M7", "M8", "D1", "D2", "C1", "C2"],
  );
  // the places follow the scores
  assert.ok(finalists.every((x, i) => i === 0 || (x.score ?? 0) <= (finalists[i - 1].score ?? 0)));
  assert.deepEqual([r.C3.place, r.C3.out], [null, "ranked below the list's 12"]);
  assert.equal(r.M9.out, "ranked below the list's 12");
  assert.deepEqual([r.C1.band, r.M1.band, r.D1.band], ["budget", "mid", "premium"]);
  assert.deepEqual(texts(r.D1), ["Premium"]);
  assert.deepEqual(texts(r.C1), ["Best cheap"]);
});

test("Best cheap is the best of the cheap band at 60% of the top; under it, none", () => {
  const list = (c1: number, c2: number) =>
    byId(
      rank(TWO, {}, [
        at("L", 100, 40_000),
        at("M1", 95, 42_000),
        at("M2", 90, 45_000),
        at("C1", c1, 15_000),
        at("C2", c2, 12_000),
      ]),
    );
  // 65% of the top: under the old 70% floor no cheap product was named; the cheapest one, weaker, isn't the pick
  const named = list(65, 62);
  assert.deepEqual([named.C1.band, named.C2.band, named.L.band], ["budget", "budget", "mid"]);
  assert.deepEqual(texts(named.C1), ["Best cheap"]);
  assert.deepEqual(named.C2.labels, []);
  const weak = list(55, 50);
  assert.ok(!Object.values(weak).some((x) => keys(x).includes("budget")));
});

test("Premium is the best of the dear band, the best overall included; Best value never goes to the cheap band", () => {
  const r = byId(
    rank(TWO, {}, [
      at("L", 100, 90_000),
      at("M1", 96, 45_000),
      at("M2", 93, 40_000),
      at("M3", 90, 42_000),
      // near the top and the most score per dollar: it would be Best value, but the cheap band has its own pick
      at("C1", 92, 20_000),
    ]),
  );
  assert.deepEqual(texts(r.L), ["Best overall", "Premium"]);
  assert.deepEqual(texts(r.C1), ["Best cheap"]);
  assert.deepEqual(texts(r.M2), ["Best value"]);
});

test("with no Canadian price, a product is placed by its US list price, and its label says so", () => {
  // US list prices alone: the bands on their own scale, and my budget never meets them
  const us = byId(
    rank(
      TWO,
      {},
      [at("H", 95, null, 1895), at("Q", 90, null, 450), at("R", 88, null, 299), at("N", 80, null, 750)],
      300,
    ),
  );
  assert.deepEqual(
    ["H", "Q", "R", "N"].map((id) => [us[id].band, us[id].bandBy]),
    [
      ["premium", "list"],
      ["budget", "list"],
      ["budget", "list"],
      ["mid", "list"],
    ],
  );
  assert.deepEqual(texts(us.H), ["Best overall", "Premium (US list prices)"]);
  assert.deepEqual(texts(us.Q), ["Best cheap (US list prices)"]);
  assert.ok(
    Object.values(us).every((x) => x.out === "" && x.flags.includes("price unknown: the budget can't be checked")),
  );
  // three Canadian prices make the region's scale; the one product without one is placed by its list price
  const mixed = byId(
    rank(TWO, {}, [
      at("A", 100, 50_000, 399),
      at("B", 95, 40_000, 299),
      at("C", 90, 30_000, 249),
      at("U", 92, null, 899),
    ]),
  );
  assert.deepEqual(
    ["A", "C", "U"].map((id) => [mixed[id].band, mixed[id].bandBy]),
    [
      ["mid", "region"],
      ["budget", "region"],
      ["premium", "list"],
    ],
  );
  assert.deepEqual(texts(mixed.U), ["Premium (US list prices)"]);
  assert.deepEqual(texts(mixed.C), ["Best cheap"]);
});

test("close prices make no band, so no Premium and no Best cheap", () => {
  const r = rank(TWO, {}, [at("A", 100, 39_900), at("B", 95, 34_900), at("C", 90, 29_900)]);
  assert.deepEqual(
    r.map((x) => x.band),
    ["mid", "mid", "mid"],
  );
  assert.ok(!r.some((x) => keys(x).includes("premium") || keys(x).includes("budget")));
});

test("my budget gates the list, never the middle: under a budget a mid-priced product is never called Premium", () => {
  // under C$500 the middle is the kind's, the dear ones over the budget included: C$449 is mid-priced, not Premium
  const r = byId(
    rank(
      TWO,
      {},
      [
        at("A", 100, 44_900),
        at("B", 95, 29_900),
        at("C", 90, 24_900),
        at("D", 85, 19_900),
        at("E", 98, 89_900),
        at("F", 97, 120_000),
      ],
      500,
    ),
  );
  assert.deepEqual([r.A.band, keys(r.A)], ["mid", ["overall"]]);
  assert.deepEqual([r.E.band, r.E.out, r.F.out], ["premium", "over the budget", "over the budget"]);
  assert.deepEqual(texts(r.C), ["Best cheap"]);
  assert.ok(!Object.values(r).some((x) => keys(x).includes("premium")));
});

test("on editors' picks, the best overall needs two editors and more than any other; a band's pick the same; no Best value", () => {
  // picks: the independent families that picked each one; no product is scored
  const picked = (id: string, picks: number, price: number | null): RankProduct => ({
    id,
    facts: {},
    price,
    evidence: { ...EV, a: 0, b: 0, e: picks, picks },
  });
  const list = [
    picked("MID", 1, 30_000),
    picked("TOP", 3, 32_000),
    picked("DEAR1", 2, 90_000),
    picked("DEAR2", 1, 80_000),
    picked("CHEAP1", 1, 12_000),
    picked("CHEAP2", 1, 14_000),
    picked("NONE", 2, null),
  ];
  const r = byId(rank(NEED, {}, list, null, { basis: "editors" }));
  // ranked by picks, then by the order the merge met them; no score, so no number passes for a test result
  assert.deepEqual(
    Object.values(r)
      .filter((x) => x.place !== null)
      .sort((a, b) => (a.place ?? 0) - (b.place ?? 0))
      .map((x) => x.id),
    ["TOP", "DEAR1", "NONE", "MID", "DEAR2", "CHEAP1", "CHEAP2"],
  );
  assert.ok(Object.values(r).every((x) => x.score === null));
  assert.deepEqual(r.TOP.labels, [{ key: "overall", text: "Best overall" }]);
  // the dear band's lead has two picks and more than the band's next: Premium; the cheap band's are tied at one: none
  assert.deepEqual(r.DEAR1.labels, [{ key: "premium", text: "Premium" }]);
  assert.deepEqual([r.CHEAP1.labels, r.CHEAP2.labels], [[], []]);
  // no Best value and no best for a need on an editors' list, whatever the prices
  assert.ok(!Object.values(r).some((x) => x.labels.some((l) => l.key === "value" || l.key === "for")));
  // a tie at the top: no best overall
  const tie = byId(rank(NEED, {}, [picked("X", 2, 30_000), picked("Y", 2, 31_000)], null, { basis: "editors" }));
  assert.deepEqual([tie.X.labels, tie.Y.labels], [[], []]);
  // my budget still gates an editors' list; and no answer moves its top pick, so no question shows
  const gated = byId(rank(NEED, {}, list, 500, { basis: "editors" }));
  assert.equal(gated.DEAR1.out, "over the budget");
  assert.equal(deciding(NEED, {}, list, null, { basis: "editors" }).size, 0);
});

test("in brand mode the brand's own prices are the middle, with no three needed; its pieces leave fewer places", () => {
  const four = [
    p("A", { a: 90, b: 90, noise: 60, mop: true }, 14_000),
    p("B", { a: 88, b: 88, noise: 61, mop: true }, 30_000),
    p("C", { a: 86, b: 86, noise: 62, mop: true }, 31_000),
    p("D", { a: 84, b: 84, noise: 63, mop: true }, 52_000),
  ];
  const bands = (r: ReturnType<typeof rank>) => Object.fromEntries(r.map((x) => [x.id, x.band]));
  // the list's own middle (C$305): only the C$140 one is cheap, the C$520 one premium
  assert.deepEqual(bands(rank(NEED, {}, four)), { A: "budget", B: "mid", C: "mid", D: "premium" });
  // the brand's pieces at C$500: three of the others are cheaper than the brand by a quarter or more, none dearer by a
  // third
  const brand = { middle: { region: [48_000, 52_000], list: [] } };
  assert.deepEqual(bands(rank(NEED, {}, four, null, brand)), { A: "budget", B: "budget", C: "budget", D: "mid" });
  // two priced products make no scale of their own; against the brand's middle they are placed all the same
  const two = four.slice(2);
  assert.deepEqual(bands(rank(NEED, {}, two)), { C: null, D: null });
  assert.deepEqual(bands(rank(NEED, {}, two, null, { middle: { region: [20_000], list: [] } })), {
    C: "premium",
    D: "premium",
  });
  // four pieces pinned: the ranked part keeps eight places, six at least
  const many = Array.from({ length: 14 }, (_, i) => p(`M${i}`, { a: 90 - i, b: 90 - i, noise: 60, mop: true }, null));
  const placed = (list: number) => rank(NEED, {}, many, null, { list }).filter((x) => x.place !== null).length;
  assert.deepEqual([placed(8), placed(2), placed(12)], [8, 6, 12]);
});
