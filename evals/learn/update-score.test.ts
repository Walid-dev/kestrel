// Every lesson update case: its good answer passes, its bad one fails for its named reason, and its guard answer
// (one that breaks a rule the code keeps) is caught by the code.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { proposalOf, scoreGuard, scoreUpdate, type UpdateCase } from "./update-score.ts";

const cases = JSON.parse(readFileSync(new URL("./update.json", import.meta.url), "utf8")) as UpdateCase[];

for (const c of cases) {
  test(`${c.name}: good passes, bad fails (${c.badWhy}), the guard is caught`, () => {
    assert.deepEqual(scoreUpdate(c, proposalOf(c, c.good)), { pass: true, reasons: [] });
    const bad = scoreUpdate(c, proposalOf(c, c.bad));
    assert.equal(bad.pass, false);
    assert.ok(
      bad.reasons.some((r) => r.includes(c.badWhy)),
      bad.reasons.join(" | "),
    );
    assert.deepEqual(scoreGuard(c, proposalOf(c, c.guard)), { pass: true, reasons: [] });
  });
}
