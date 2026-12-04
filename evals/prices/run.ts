// The Prices eval, end to end: made-up shops (their pages in the shapes real shops use: JSON-LD, Shopify's product JSON,
// a human check) and a made-up search that finds them all, through the real reader, the real prompts, the model client,
// the code's checks and the scorer (score.ts). Without --live, inside the check: a stand-in model answers with each
// case's good answers, so the pipe itself is checked. --live asks the real door on purpose (--url or KESTREL_MODEL_URL
// for another; the careful model unless --model fast or both), --runs N times, for the record (docs/eval/); never from
// the check. --case <words> runs only the cases whose name has them. The web is never asked: the search and the shops
// are made up.
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import type { ModelSettings } from "../../src/ai/client.ts";
import { internet, madeUpPacer, productPage } from "../../src/ai/prices/made-up.ts";
import { readShopPage } from "../../src/ai/prices/shop-page.ts";
import { startStandIn } from "../../src/ai/stand-in.ts";
import { comparePrices } from "../../src/domain/prices/compare.ts";
import { liveModels } from "../../src/platform/config.ts";
import { type Case, type Shop, score } from "./score.ts";

const { values } = parseArgs({
  options: {
    live: { type: "boolean", default: false },
    url: { type: "string" },
    model: { type: "string", default: "careful" },
    runs: { type: "string", default: "1" },
    md: { type: "boolean", default: false },
    case: { type: "string" },
  },
});
const all = (JSON.parse(readFileSync(new URL("./cases.json", import.meta.url), "utf8")) as { cases: Case[] }).cases;
const cases = all.filter((c) => !values.case || c.name.includes(values.case));
if (!cases.length) throw new Error(`no case's name has "${values.case}": see evals/prices/cases.json`);

// a case's shops as pages on a made-up internet
function pagesOf(shops: Shop[], currency: string): Record<string, { body: string }> {
  const pages: Record<string, { body: string }> = {};
  for (const s of shops) {
    if (s.challenge) pages[s.url] = { body: "<html><head><title>Just a moment...</title></head></html>" };
    else if (s.shopify) {
      pages[s.url] = {
        body: `<html><head><title>${s.shopify.title}</title><script src="https://cdn.shopify.com/s/x.js"></script></head><body><h1>${s.shopify.title}</h1></body></html>`,
      };
      pages[`${s.url}.js`] = {
        body: JSON.stringify({
          title: s.shopify.title,
          variants: s.shopify.variants.map(([title, price, compare], i) => ({
            id: i + 1,
            title,
            price,
            compare_at_price: compare,
            available: true,
          })),
        }),
      };
      pages[`${new URL(s.url).origin}/cart.js`] = { body: JSON.stringify({ currency }) };
    } else
      pages[s.url] = {
        body: productPage({
          site: s.site ?? "",
          title: s.name ?? "",
          data: {
            "@type": "Product",
            name: s.name,
            offers: { price: s.price, priceCurrency: currency, availability: "https://schema.org/InStock" },
          },
        }),
      };
  }
  return pages;
}

type Result = { model: string; run: number; name: string; pass: boolean; why: string; ms: number; wrote: string[] };

async function runOnce(c: Case, settings: ModelSettings, model: string, run: number): Promise<Result> {
  const { net } = internet(pagesOf(c.shops, c.where.currency));
  const { pacer } = madeUpPacer();
  let ms = 0;
  // the notes the model wrote, before code's checks: a failed run names their kinds, and --live prints them whole
  let wrote: { kind?: string; text?: string; offers?: number[] }[] = [];
  const got = await comparePrices(c.words, c.where, {
    models: settings,
    model,
    // every search finds every shop of the case, in its order: what to read and how to sort it is the run's
    search: async () => c.shops.map((s) => ({ title: `Made-up ${new URL(s.url).hostname}`, url: s.url, snippet: "" })),
    read: (url) => readShopPage(url, { currency: c.where.currency, net, pacer }),
    record: (purpose, answer) => {
      ms += answer.ms;
      if (purpose.startsWith("prices-notes") && answer.ok)
        wrote = (answer.value as { notes?: typeof wrote }).notes ?? [];
    },
    step: () => {},
  });
  if (!got.ok) return { model, run, name: c.name, pass: false, why: got.error, ms, wrote: [] };
  const judged = score(c.expect, got.result);
  const kinds = wrote.map((n) => n.kind).join(", ") || "no notes";
  const why = judged.pass ? "" : `${judged.reasons.join("; ")} (the model wrote: ${kinds})`;
  const lines = wrote.map((n) => `${n.kind} ${JSON.stringify(n.offers ?? [])}: ${n.text}`);
  return { model, run, name: c.name, pass: judged.pass, why: why.slice(0, 300), ms, wrote: lines };
}

const results: Result[] = [];
if (values.live) {
  const settings = liveModels(values.url); // the real door on purpose, never the made-up folder's dead one
  const models =
    values.model === "both"
      ? [settings.careful, settings.fast]
      : [values.model === "fast" ? settings.fast : settings.careful];
  for (const model of models)
    for (let run = 1; run <= Number(values.runs); run++)
      for (const c of cases) {
        const r = await runOnce(c, settings, model, run);
        results.push(r);
        console.error(
          `${r.pass ? "pass" : "FAIL"}  ${model}  run ${run}  ${(r.ms / 1000).toFixed(1)}s  ${c.name}${r.pass ? "" : `  ${r.why}`}`,
        );
        if (!r.pass) for (const line of r.wrote) console.error(`      ${line}`);
      }
} else {
  // the stand-in answers the case at hand with its good answers, each step by its prompt's words
  let current = cases[0];
  const standIn = await startStandIn((body) => {
    const asked = body.messages.at(-1)?.content ?? "";
    const round = /This is round (\d+)/.exec(asked);
    const answer = asked.includes("What I want to buy, in my words")
      ? current.good.understand
      : round
        ? (current.good.sort[Number(round[1]) - 1] ?? { offers: [], searches: [] })
        : current.good.notes;
    return { content: JSON.stringify(answer) };
  });
  const settings: ModelSettings = {
    url: standIn.url,
    careful: "careful-model",
    fast: "fast-model",
    contextChars: 200_000,
  };
  for (const c of cases) {
    current = c;
    results.push(await runOnce(c, settings, "careful-model", 1));
  }
  await standIn.close();
}
if (values.md) {
  console.log("| model | run | case | result | model time |");
  console.log("| --- | --- | --- | --- | --- |");
  for (const r of results)
    console.log(
      `| ${r.model} | ${r.run} | ${r.name} | ${r.pass ? "pass" : `fail — ${r.why}`} | ${(r.ms / 1000).toFixed(1)}s |`,
    );
}
const failed = results.filter((r) => !r.pass);
for (const r of failed) console.error(`prices: ${r.name}: ${r.why}`);
console.error(`prices: ${results.length - failed.length} of ${results.length} runs pass`);
if (failed.length) process.exit(1);
