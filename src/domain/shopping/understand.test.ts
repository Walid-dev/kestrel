// Understand on a stand-in model: a drafted kind with too few criteria fails the want in words that say so (never "it
// couldn't tell what kind of product this is"), and one with eight keeps seven. Made-up kinds only.
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { startStandIn } from "../../ai/stand-in.ts";
import { loadCategories, saveDraft } from "./categories.ts";
import { understand } from "./understand.ts";

const criterion = (key: string, weight: number) => ({ key, label: key, type: "score", better: "higher", weight });

test("a drafted kind with three criteria fails in its own words; one with eight keeps the seven that weigh most", async (t) => {
  let count = 3;
  const standIn = await startStandIn(() => ({
    content: JSON.stringify({
      mode: "compare",
      category: "made-up-mount",
      newCategory: {
        key: "made-up-mount",
        name: "Made-up mount",
        criteria: Array.from({ length: count }, (_, i) => criterion(`c${i + 1}`, 10 + i)),
      },
      questions: [],
      searchWords: "made-up mount",
    }),
  }));
  t.after(() => standIn.close());
  const ask = {
    models: { url: standIn.url, careful: "careful-model", fast: "fast-model", contextChars: 400_000 },
    model: "careful-model",
    record: () => {},
  };
  const run = async () => {
    const dir = mkdtempSync(join(tmpdir(), "kestrel-understand-"));
    const list = loadCategories(dir);
    return understand(
      { words: "a made-up mount for a bike", budget: null, note: "" },
      ask,
      { list, save: (d) => saveDraft(d, list, dir) },
      "CAD",
    );
  };
  const thin = await run();
  assert.equal(thin.ok, false);
  assert.match((thin as { why: string }).why, /3 usable criteria, too few to compare.*: Run again$/);
  count = 8;
  const wide = await run();
  assert.ok(wide.ok, JSON.stringify(wide));
  assert.equal(wide.need.criteria.length, 7);
});

test("a brand is kept only when my words hold it (an official The or Inc. aside), never in one mode; the search words leave it out", async (t) => {
  let answer: Record<string, unknown> = {};
  const standIn = await startStandIn(() => ({
    content: JSON.stringify({
      mode: "compare",
      category: "made-up-sweater",
      newCategory: {
        key: "made-up-sweater",
        name: "Wool sweater",
        words: ["wool sweater", "sweater"],
        criteria: [criterion("warmth", 40), criterion("softness", 30), criterion("itch", 20), criterion("pilling", 10)],
        storeGroups: ["clothing"],
      },
      questions: [],
      ...answer,
    }),
  }));
  t.after(() => standIn.close());
  const ask = {
    models: { url: standIn.url, careful: "careful-model", fast: "fast-model", contextChars: 400_000 },
    model: "careful-model",
    record: () => {},
  };
  const run = async (words: string, said: Record<string, unknown>) => {
    answer = said;
    const dir = mkdtempSync(join(tmpdir(), "kestrel-understand-"));
    const list = loadCategories(dir);
    const got = await understand(
      { words, budget: null, note: "" },
      ask,
      { list, save: (d) => saveDraft(d, list, dir) },
      "CAD",
    );
    assert.ok(got.ok, JSON.stringify(got));
    return got.need;
  };
  const fen = await run("a Fen wool sweater", { brand: "Fen", searchWords: "Fen wool sweater" });
  assert.deepEqual([fen.brand, fen.searchWords], ["Fen", "wool sweater"]);
  // a brand my words don't hold is the model's own: it goes, and so does one inside a longer word
  assert.equal((await run("a wool sweater", { brand: "Fen", searchWords: "wool sweater" })).brand, "");
  assert.equal((await run("a defender wool sweater", { brand: "Fen", searchWords: "wool sweater" })).brand, "");
  // the brand's official name, with its "The" and a company word, is found in my words without them and kept by its
  // own name; a "the" before it in the search words leaves with it
  const official = await run("a fen wool sweater", { brand: "The Fen Company", searchWords: "the fen wool sweater" });
  assert.deepEqual([official.brand, official.searchWords], ["Fen", "wool sweater"]);
  // one product named: one mode, as before, and no brand
  const one = await run("the Fen Merino Crew 2", {
    mode: "one",
    product: "Fen Merino Crew 2",
    brand: "Fen",
    searchWords: "Fen Merino Crew 2",
  });
  assert.deepEqual([one.mode, one.brand], ["one", ""]);
  // the brand alone in the search words: the kind's own words stand in
  assert.equal((await run("a Fen wool sweater", { brand: "Fen", searchWords: "fen" })).searchWords, "wool sweater");
});
