// The scorer: a good result passes; each bad one, the good one with one part changed, fails for its named reason.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { PriceOffer, PriceResult } from "../../src/shared/prices.ts";
import { score } from "./score.ts";

const offer = (n: number, shop: string, name: string, price: number, is: PriceOffer["is"]): PriceOffer => ({
  n,
  shop,
  name,
  url: `https://${shop.toLowerCase().replace(" ", "-")}.example/`,
  price,
  regular: null,
  stock: "in",
  is,
  why: "",
  from: false,
});
const good: PriceResult = {
  product: "Brisk K2 kettle, 1.7 L",
  short: "The K2 costs least at Shop B: $84.99.",
  notes: [{ kind: "best-price", text: "Shop B sells it for $84.99.", offers: [1] }],
  offers: [offer(1, "Shop B", "Brisk K2 Kettle 1.7 L", 8499, "product")],
  links: [],
  searches: ["Brisk K2 kettle 1.7 L Canada"],
  read: 4,
  rounds: 1,
  dropped: 0,
  notesFailed: "",
  lead: { price: 8499, shop: "Shop B" },
  model: "made-up-model",
};
const expect = { lead: "Shop B", out: ["Brisk Descaler"], kinds: ["best-price"] };

test("a good result passes; each bad one fails for its reason", () => {
  assert.deepEqual(score(expect, good), { pass: true, reasons: [] });
  const bad: [Partial<PriceResult>, RegExp][] = [
    [{ lead: { price: 8900, shop: "Shop A" } }, /best price is at Shop A, not Shop B/],
    [{ offers: [...good.offers, offer(2, "Shop F", "Brisk Descaler", 1200, "alternative")] }, /wasn't sorted out/],
    [{ notes: [] }, /no best-price note/],
    [{ offers: [{ ...good.offers[0], is: "unsorted" }] }, /left unsorted/],
    [{ notesFailed: "The model took too long." }, /no notes/],
    [{ dropped: 1 }, /left out for a number/],
  ];
  for (const [patch, why] of bad) {
    const got = score(expect, { ...good, ...patch });
    assert.equal(got.pass, false);
    assert.match(got.reasons.join("; "), why);
  }
});
