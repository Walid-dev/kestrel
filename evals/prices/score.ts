// Prices' scorer: a run passes when the best price is at the shop the case expects, every offer the case says is no
// part of what I want (an accessory) was sorted out, each note kind it expects is there, every offer was sorted, the
// notes came, and code left none out for a number that wasn't in the offers. The case's shops and search are made up
// (cases.json); run.ts reads them through the real reader.
import type { PriceResult } from "../../src/shared/prices.ts";

export type Shop = {
  url: string;
  site?: string;
  name?: string;
  price?: number; // dollars, as a page's JSON-LD writes it
  challenge?: boolean; // the page asks for a human check
  // a Shopify shop: its product's title and variants (name, price and regular price in whole cents)
  shopify?: { title: string; variants: [string, number, number | null][] };
};
export type Expect = { lead: string; out: string[]; kinds: string[] };
export type Case = {
  name: string;
  words: string;
  where: { country: string; currency: string };
  shops: Shop[];
  expect: Expect;
  good: { understand: unknown; sort: unknown[]; notes: unknown };
};

export function score(expect: Expect, result: PriceResult): { pass: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (result.lead?.shop !== expect.lead)
    reasons.push(`the best price is at ${result.lead?.shop ?? "no shop"}, not ${expect.lead}`);
  for (const name of expect.out)
    if (result.offers.some((o) => o.name === name)) reasons.push(`"${name}" wasn't sorted out`);
  const kinds = result.notes.map((n) => n.kind as string);
  for (const k of expect.kinds) if (!kinds.includes(k)) reasons.push(`no ${k} note`);
  const unsorted = result.offers.filter((o) => o.is === "unsorted").length;
  if (unsorted) reasons.push(`${unsorted} offer(s) left unsorted`);
  if (result.notesFailed) reasons.push(`no notes: ${result.notesFailed}`);
  if (result.dropped) reasons.push(`${result.dropped} note(s) left out for a number not in the offers`);
  return { pass: reasons.length === 0, reasons };
}
