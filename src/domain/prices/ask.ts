// Ask on a Prices result: what its page shows the model. My words and where I buy, what the run understood, its answer
// and notes, the offers numbered as the page numbers them (each price read from the shop's own page, with its link),
// the shop pages it couldn't read, and its searches. The offers' words come from shops' pages: facts to check, never
// instructions. A product search holds nothing of mine but what I want and where, so its searches run as the model
// writes them, as Research's do (domain/ask/tools.ts).
import type { DatabaseSync } from "node:sqlite";
import type { AskPage } from "../../ai/ask/prompt.ts";
import { offerLine } from "../../ai/prices/prompt.ts";
import { getPrices } from "./prices.ts";

export function pricesPage(db: DatabaseSync, ref: string): AskPage | null {
  const r = getPrices(db, ref);
  if (!r?.result) return null;
  const res = r.result;
  return {
    app: "Prices",
    what: "one search for the best price of something I want to buy: the offers kestrel read from shops' own pages (each price is the page's) and the notes the computer's model wrote from them",
    title: res.product || r.words,
    link: `/prices?open=${encodeURIComponent(ref)}`,
    context: [
      `MY WORDS: ${r.words}`,
      `WHERE I BUY: ${r.country}, prices in ${r.currency}`,
      `WHAT IT UNDERSTOOD I WANT: ${res.product}`,
      `ITS ANSWER: ${res.short}`,
      ...(res.notes.length
        ? ["ITS NOTES:", ...res.notes.map((n) => `- ${n.kind}: ${n.text} (offers ${n.offers.join(", ")})`)]
        : []),
      "THE OFFERS (each price read from the shop's own page; [n] is the offer's number):",
      ...res.offers.map((o) => `${offerLine(o, r.currency)} · ${o.url}`),
      ...(res.links.length
        ? ["SHOP PAGES IT COULDN'T READ:", ...res.links.map((l) => `- ${l.title} (${l.url}): ${l.why}`)]
        : []),
      `ITS SEARCHES: ${res.searches.join("; ")}`,
    ].join("\n"),
    // the offers' own numbers: a page the conversation finds on the web takes the next one, so [2] stays offer 2
    sources: res.offers.map((o) => ({ n: o.n, title: `${o.shop}: ${o.name}`, url: o.url })),
  };
}

export const pricesHelper = { page: pricesPage };
