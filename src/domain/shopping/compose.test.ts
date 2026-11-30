// The merge and the number check: records with a shared code (another region's suffix read as this region's) or the
// same brand and name are one product; a measured value comes from the one source that covers most products, the
// others kept as notes and a gap over 10% as a conflict; a forum alone never brings a product, and its numbers never
// count, even where it covers more products than the lab. A sentence naming
// "Fen 300" keeps its number check to what it claims, the names taken out first. Where fewer than three products came
// from testers, the editors' picks come in (v1.3), a listicle from an unknown host never; a tested list keeps an
// editor-only product out.
import assert from "node:assert/strict";
import { test } from "node:test";
import { writePrompt } from "../../ai/shopping/prompt.ts";
import type { Need } from "../../shared/shopping.ts";
import type { Found } from "./compare.ts";
import { evidenceWords, mergeForList, mergeFound, numbersHold, type Source, withoutNames } from "./compose.ts";
import { MADE_UP_NEED } from "./made-up.ts";

const SOURCES: Source[] = [
  {
    ref: "s1",
    host: "labs.example",
    url: "https://labs.example/a",
    title: "",
    tier: "A",
    date: "2026-10",
    read: "page",
    family: "labs",
  },
  {
    ref: "s2",
    host: "bench.example",
    url: "https://bench.example/b",
    title: "",
    tier: "A",
    date: "2026-09",
    read: "page",
    family: "bench",
  },
  {
    ref: "s3",
    host: "forum.example",
    url: "https://forum.example/c",
    title: "",
    tier: "C",
    date: "2026-11",
    read: "page",
    family: "forum",
  },
];
const found = (source: string, name: string, models: string[], noise?: number): Found => ({
  source,
  name,
  brand: name.split(" ")[0],
  models,
  label: "",
  facts: noise === undefined ? {} : { noise: { v: noise, unit: "dB", quote: `${noise} dB` } },
  pros: [],
  cons: [],
  skip: [],
  price: null,
});
const NEED: Need = { ...MADE_UP_NEED, sources: ["labs.example", "bench.example"] };

test("one product per shared code or name; a measured value from the source that covers most; a forum alone never in", () => {
  const merged = mergeFound(
    [
      found("s1", "Vistra A9", ["XR55A9ZC"], 64),
      found("s2", "Vistra A9 OLED", ["XR55A9ZA"], 72),
      found("s1", "Brisk R7", ["R7-C"], 62),
      found("s1", "Fen 300", ["F300"], 60),
      found("s2", "Fen 300", [], 61),
      found("s3", "ZapVac Z1", ["Z1"], 40),
    ],
    SOURCES,
    NEED,
    { modelRules: [{ brand: "Vistra", here: "ZC", elsewhere: ["ZA"] }] },
    new Date("2026-11-25T12:00:00Z"),
  );
  assert.deepEqual(
    merged.map((m) => m.name),
    ["Vistra A9", "Brisk R7", "Fen 300"],
  );
  const tv = merged[0];
  assert.deepEqual(tv.models, ["XR55A9ZC", "XR55A9ZA"]);
  assert.equal(tv.evidence.sources, 2);
  assert.equal(tv.evidence.thin, false);
  // labs.example covers three products on noise, bench.example two: the lab's value, the bench's as a note
  assert.equal(tv.facts.noise?.v, 64);
  assert.equal(tv.facts.noise?.ref, "s1");
  assert.deepEqual(
    tv.facts.noise?.others?.map((o) => o.v),
    [72],
  );
  assert.equal(tv.conflicts.length, 1);
  assert.match(tv.conflicts[0].text, /64 dB in one source and 72 dB/);
  assert.equal(merged[2].conflicts.length, 0); // 60 against 61: within 10%
  assert.equal(merged[1].evidence.thin, true);
});

test("a criterion's value comes from a source that may bring the product: a forum covering more never ranks a tested one", () => {
  const at = new Date("2026-11-25T12:00:00Z");
  const sources: Source[] = [
    ...SOURCES,
    {
      ref: "s4",
      host: "picks.example",
      url: "https://picks.example/best",
      title: "",
      tier: "E",
      date: "2026-11",
      read: "page",
      family: "picks",
    },
  ];
  // the lab measured three products; a forum and an editors' roundup each give a noise value for four
  const records = [
    found("s1", "Brisk R7", ["R7-C"], 62),
    found("s1", "Fen 300", ["F300"], 60),
    found("s1", "Vela V2", ["V2"], 58),
    ...["Brisk R7", "Fen 300", "Orla S20", "Kelo K1"].map((n, i) => found("s3", n, [], 40 + i)),
    ...["Brisk R7", "Fen 300", "Orla S20", "Kelo K1"].map((n, i) => found("s4", n, [], 50 + i)),
  ];
  // a tested list: the lab's values, each sure; the forum's and the editor's are no value, no note and no conflict
  const tested = mergeFound(records, sources, NEED, { modelRules: [] }, at);
  assert.deepEqual(
    tested.map((m) => [m.name, m.facts.noise?.v, m.facts.noise?.ref, m.facts.noise?.unsure ?? false]),
    [
      ["Brisk R7", 62, "s1", false],
      ["Fen 300", 60, "s1", false],
      ["Vela V2", 58, "s1", false],
    ],
  );
  assert.ok(tested.every((m) => !m.facts.noise?.others && !m.conflicts.length));
  // an editors' list: the editors' values count beside the testers', a forum's never
  const picks = mergeFound(records, sources, NEED, { modelRules: [] }, at, ["A", "B", "E"]);
  assert.deepEqual(
    picks.map((m) => [m.name, m.facts.noise?.ref]),
    [
      ["Brisk R7", "s4"],
      ["Fen 300", "s4"],
      ["Vela V2", "s1"],
      ["Orla S20", "s4"],
      ["Kelo K1", "s4"],
    ],
  );
  assert.ok(picks.every((m) => !(m.facts.noise?.others ?? []).some((o) => o.ref === "s3")));
});

test("the names come out before the number check, so a correct sentence naming Fen 300 stays and a wrong number goes", () => {
  const products = [
    { name: "Fen 300", brand: "Fen", models: ["F300"] },
    { name: "Brisk R5", brand: "Brisk", models: ["R5-C"] },
  ];
  assert.equal(
    withoutNames("The Fen 300 beat the Brisk R5-C.", products).replace(/\s+/g, " ").trim(),
    "The beat the .",
  );
  assert.equal(
    numbersHold("The Fen 300 measured 60 dB, quieter than the Brisk R5.", ["60 dB at full power"], products),
    true,
  );
  assert.equal(numbersHold("The Fen 300 measured 58 dB.", ["60 dB at full power"], products), false);
  // without the strip, the model's name would need a 300 in its quote
  assert.equal(numbersHold("The F300 runs 130 minutes.", ["130 minutes per charge"], products), true);
});

test("nobody tests the kind: the editors' picks come in, marked so; a listicle never does; a tested list keeps them out", () => {
  const src = (ref: string, host: string, tier: Source["tier"], family = host): Source => ({
    ref,
    host,
    url: `https://${host}/best`,
    title: "",
    tier,
    date: "2026-11",
    read: "page",
    family,
  });
  const sources = [
    src("e1", "style-one.example", "E", "one"),
    src("e2", "style-two.example", "E", "two"),
    src("e3", "style-one-sister.example", "E", "one"),
    src("l1", "listicle.example", "C"),
    src("t1", "labs.example", "A", "labs"),
  ];
  const pick = (source: string, name: string, price?: number): Found => ({
    ...found(source, name, []),
    price: price ? { cents: price, currency: "CAD", quote: `C$${price / 100}` } : null,
  });
  const at = new Date("2026-11-25T12:00:00Z");
  const merge = (records: Found[]) => mergeForList(records, sources, NEED, { modelRules: [], currency: "CAD" }, at);
  // no tester: the editors' list, each product counted by the families that picked it (sister sites once)
  const editors = merge([
    pick("e1", "Kelo K1", 44_900),
    pick("e1", "Mira M3"),
    pick("e2", "Kelo K1"),
    pick("e2", "Lumo L5"),
    pick("e3", "Mira M3"),
    pick("l1", "Zed Z9"),
  ]);
  assert.equal(editors.basis, "editors");
  assert.deepEqual(
    editors.merged.map((m) => [m.name, m.evidence.picks, m.evidence.e]),
    [
      ["Kelo K1", 2, 2],
      ["Mira M3", 1, 2],
      ["Lumo L5", 1, 1],
    ],
  );
  // an editor's Canadian price is its usual price, as a tester's is
  assert.equal(editors.merged[0].usual, 44_900);
  // three tested products: the tested list, as v1.2's; the product an editor alone picked stays out, and an editor's
  // pick of a tested product counts as one more
  const tested = merge([
    pick("t1", "Brisk R7"),
    pick("t1", "Fen 300"),
    pick("t1", "Orla S20"),
    pick("e1", "Brisk R7"),
    pick("e1", "Kelo K1"),
  ]);
  assert.equal(tested.basis, "tested");
  assert.deepEqual(
    tested.merged.map((m) => m.name),
    ["Brisk R7", "Fen 300", "Orla S20"],
  );
  assert.deepEqual([tested.merged[0].evidence.picks, tested.merged[0].evidence.sources], [2, 1]);
  // fewer than three tested: the editors bring theirs in, and a tested product joins as one more pick
  const few = merge([pick("t1", "Brisk R7"), pick("t1", "Fen 300"), pick("e2", "Kelo K1")]);
  assert.deepEqual([few.basis, few.merged.map((m) => m.name)], ["editors", ["Brisk R7", "Fen 300", "Kelo K1"]]);
  // an editor who picked only tested products adds none: the list stays as the testers gave it
  const same = merge([pick("t1", "Brisk R7"), pick("t1", "Fen 300"), pick("e2", "Fen 300")]);
  assert.deepEqual([same.basis, same.merged.length], ["tested", 2]);
  // the writer is told so: each product's picks, and never to say a product was tested unless its quote does
  assert.equal(evidenceWords(editors.merged[0].evidence, "editors"), "picked by 2 editors, not tested");
  assert.equal(evidenceWords(few.merged[0].evidence, "editors"), "picked by 1 source; one source tested it");
  const product = { id: "p1", name: "Kelo K1", labels: [], evidence: "picked by 2 editors, not tested", quotes: [] };
  const words = { name: "Robot vacuum", use: "", implied: [], answers: [] };
  assert.match(writePrompt(words, [product], true, true), /Never write that a product was\s+tested, measured or rated/);
  assert.doesNotMatch(writePrompt(words, [product], true, false), /Never write that a product was/);
  // beside a tested product, the editors' rule never tells the writer that no source tested them
  const tester = { ...product, id: "p2", name: "Brisk R7", evidence: evidenceWords(few.merged[0].evidence, "editors") };
  const mixed = writePrompt(words, [product, tester], true, true);
  assert.match(mixed, /Brisk R7 · picked by 1 source; one source tested it/);
  assert.doesNotMatch(mixed, /no source (measured|tested)/);
});
