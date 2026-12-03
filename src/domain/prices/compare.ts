// Prices' run, without the database (prices.ts keeps it, as News keeps what compose.ts writes): my words understood,
// then rounds of searching, reading the shops' pages and sorting the offers, then the notes. The code runs the loop and
// takes every price from a page; the model decides what to look for and what the offers are, and code checks every
// number it writes against the offers. A model step that fails never stops the run: the search goes on with my own
// words, an offer left unsorted says so, and notes that don't come leave the offers table.
import { callModel, failureWords, type ModelAnswer, type ModelSettings } from "../../ai/client.ts";
import {
  notesPrompt,
  PRICES_VERSION,
  SYSTEM,
  sortPrompt,
  understandPrompt,
  type Want,
} from "../../ai/prices/prompt.ts";
import { Notes, Sorted, Understood } from "../../ai/prices/shape.ts";
import { hostOf, type ShopRead } from "../../ai/prices/shop-page.ts";
import type { Hit } from "../../ai/web.ts";
import { formatMoney } from "../../shared/kinds.ts";
import {
  NOTE_KINDS,
  type NoteKind,
  type OfferIs,
  type PriceLink,
  type PriceNote,
  type PriceOffer,
  type PriceResult,
  type Where,
} from "../../shared/prices.ts";
import { holds, type Num, numbersIn } from "../grounding.ts";

export const ROUNDS = 3;
export const PAGES = 30; // pages opened in a run, at most
const ROUND_PAGES = 12; // in one round
const FIRST_SEARCHES = 4;
const MORE_SEARCHES = 3;
const PER_PAGE = 6; // a page's variants kept as offers
const OFFERS = 40;
const NOTES = 6;

export type CompareDeps = {
  models: ModelSettings;
  model: string; // the one Prices runs on (the Models page's pick)
  search: (query: string) => Promise<Hit[]>;
  read: (url: string) => Promise<ShopRead>;
  record: (purpose: string, answer: ModelAnswer<unknown>) => void;
  step: (text: string) => void;
};
export type Compared = { ok: true; result: PriceResult } | { ok: false; error: string };

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
// the searches as they will go: trimmed, each once, of a sane length
const tidy = (searches: string[], done: string[] = []) => {
  const out: string[] = [];
  for (const s of searches.map((x) => x.replace(/\s+/g, " ").trim().slice(0, 200)))
    if (s && !out.includes(s) && !done.includes(s)) out.push(s);
  return out;
};
// one page, however its address is written: no fragment, no trailing slash
const pageKey = (url: string) => url.replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();
const IS: Record<string, OfferIs | "other"> = {
  product: "product",
  variant: "variant",
  alternative: "alternative",
  other: "other",
};
const ORDER: Record<OfferIs, number> = { product: 0, variant: 1, alternative: 2, unsorted: 3 };

export async function comparePrices(words: string, where: Where, deps: CompareDeps): Promise<Compared> {
  const { model } = deps;
  const models = { ...deps.models, careful: model, fast: model };
  deps.step("Understanding what you want");
  const u = await callModel(
    models,
    { model, system: SYSTEM, prompt: understandPrompt(words, where), maxTokens: 1500, thinking: false },
    Understood,
  );
  deps.record(`prices-understand:v${PRICES_VERSION}`, u);
  // without the model's reading, the search goes on with my own words and the country
  const want: Want = u.ok
    ? {
        product: u.value.product,
        need: u.value.product ? "" : u.value.need || words,
        cares: u.value.cares,
        alternatives: u.value.alternatives,
      }
    : { product: "", need: words, cares: "", alternatives: false };
  let queries = tidy(u.ok ? u.value.searches : []).slice(0, FIRST_SEARCHES);
  if (!queries.length) queries = [`${words} ${where.country}`];

  const searched: string[] = [];
  const opened = new Set<string>();
  const offers: PriceOffer[] = [];
  const other = new Set<number>(); // offers the model sorted out: no part of what I want
  const links: PriceLink[] = [];
  let read = 0;
  let rounds = 0;
  let found = false;
  for (let round = 1; round <= ROUNDS && queries.length > 0 && read < PAGES; round++) {
    rounds = round;
    deps.step(`Round ${round}: searching the web (${plural(queries.length, "search")})`);
    const hits: Hit[] = [];
    for (const q of queries) {
      searched.push(q);
      for (const h of await deps.search(q))
        if (!opened.has(pageKey(h.url)) && !hits.some((x) => pageKey(x.url) === pageKey(h.url))) hits.push(h);
    }
    if (hits.length) found = true;
    // the first hits, in the order found; the rest wait for a later round's searches to bring them up again
    const take = hits.slice(0, Math.min(ROUND_PAGES, PAGES - read));
    if (!take.length) break;
    for (const h of take) opened.add(pageKey(h.url));
    deps.step(`Round ${round}: reading ${plural(take.length, "page")}`);
    const pages = await Promise.all(
      take.map((h) =>
        deps
          .read(h.url)
          .catch((): ShopRead => ({ ok: false, url: h.url, why: "the page couldn't be read", shop: false })),
      ),
    );
    read += take.length;
    const fresh: PriceOffer[] = [];
    pages.forEach((p, i) => {
      if (!p.ok) {
        if (p.shop && !links.some((l) => pageKey(l.url) === pageKey(p.url)))
          links.push({ title: p.title || take[i].title || hostOf(p.url), url: p.url, why: p.why });
        return;
      }
      for (const o of p.options.slice(0, PER_PAGE)) {
        if (offers.length + fresh.length >= OFFERS) return;
        // the same shop, product and price reached twice (a page and its variant's address) is one offer
        if ([...offers, ...fresh].some((x) => x.shop === p.shop && x.name === o.name && x.price === o.price)) continue;
        fresh.push({
          n: offers.length + fresh.length + 1,
          shop: p.shop,
          name: o.name,
          url: p.url,
          price: o.price,
          regular: o.regular,
          stock: o.stock,
          is: "unsorted",
          why: "",
        });
      }
    });
    offers.push(...fresh);
    // the last round's offers are sorted too; only a round with nothing new and no rounds left skips the model
    if (!fresh.length && round === ROUNDS) break;
    deps.step(
      fresh.length
        ? `Round ${round}: sorting ${plural(fresh.length, "offer")}`
        : `Round ${round}: deciding what to search next`,
    );
    const s = await callModel(
      models,
      {
        model,
        system: SYSTEM,
        prompt: sortPrompt({
          want,
          where,
          round,
          rounds: ROUNDS,
          searched,
          before: offers.filter((o) => !fresh.includes(o) && !other.has(o.n)),
          fresh,
          unread: links.map((l) => `${hostOf(l.url)} (${l.why})`),
        }),
        maxTokens: 3000,
        thinking: false,
      },
      Sorted,
    );
    deps.record(`prices-sort:v${PRICES_VERSION}`, s);
    if (!s.ok) break; // no sorting, no next searches: the notes come from what was read
    for (const x of s.value.offers) {
      const o = fresh.find((f) => f.n === x.n);
      const is = IS[x.is.trim().toLowerCase()];
      if (!o || !is) continue;
      if (is === "other") other.add(o.n);
      else {
        o.is = is;
        o.why = is === "product" ? "" : x.why.trim().slice(0, 120);
      }
    }
    queries = tidy(s.value.searches, searched).slice(0, MORE_SEARCHES);
  }
  if (!found) return { ok: false, error: "the web search found nothing: is the model door's web search up?" };

  // what I want first, then other sizes, then alternatives, each cheapest first; numbered as the notes will cite them
  const kept = offers
    .filter((o) => !other.has(o.n))
    .sort((a, b) => ORDER[a.is] - ORDER[b.is] || a.price - b.price)
    .map((o, i) => ({ ...o, n: i + 1 }));
  const lead = leadOf(kept);
  const result = (rest: Partial<PriceResult>): PriceResult => ({
    product: want.product || want.need,
    short: lead ? `The lowest price found: ${formatMoney(lead.price, where.currency)} at ${lead.shop}.` : "",
    notes: [],
    offers: kept,
    links,
    searches: searched,
    read,
    rounds,
    dropped: 0,
    notesFailed: "",
    lead,
    model,
    ...rest,
  });
  if (!kept.length)
    return {
      ok: true,
      result: result({
        short: links.length
          ? "No shop's page gave a price kestrel could read. The shops it found are below, to open yourself."
          : "The searches found no shop's page with a price.",
      }),
    };

  deps.step("Writing the notes");
  const w = await callModel(
    models,
    {
      model,
      system: SYSTEM,
      prompt: notesPrompt({ want, words, where, offers: kept }),
      maxTokens: 6000,
      thinking: true,
    },
    Notes,
  );
  deps.record(`prices-notes:v${PRICES_VERSION}`, w);
  if (!w.ok) return { ok: true, result: result({ notesFailed: failureWords(w.why, "Search again") }) };
  const checked = checkNotes(w.value, kept, words, where.currency);
  return {
    ok: true,
    result: result({
      notes: checked.notes,
      dropped: checked.dropped,
      ...(checked.short ? { short: checked.short } : {}),
    }),
  };
}

// the best price of what I want: the cheapest offer of the product in stock, else the cheapest of it; for a need (no
// offer is the product), the cheapest of the sorted ones the same way; when nothing was sorted, of them all
export function leadOf(offers: PriceOffer[]): PriceResult["lead"] {
  const product = offers.filter((o) => o.is === "product");
  const sorted = offers.filter((o) => o.is !== "unsorted");
  const pool = product.length ? product : sorted.length ? sorted : offers;
  const cheapest = (list: PriceOffer[]) => [...list].sort((a, b) => a.price - b.price)[0];
  const best = cheapest(pool.filter((o) => o.stock === "in")) ?? cheapest(pool);
  return best ? { price: best.price, shop: best.shop } : null;
}

// a price as the notes may write it: as the prompt showed it ($1,299 or $449.99) and with two places (449.00)
const forms = (cents: number, currency: string) => `${formatMoney(cents, currency)} ${(cents / 100).toFixed(2)}`;
// the numbers a note may write: every offer's name, price, regular price, savings and sale's percentage (rounded either
// way), my own words (a budget), and the differences between the prices of the offers it cites
function sourceOf(offers: PriceOffer[], cited: PriceOffer[], words: string, currency: string): Num[] {
  const parts = [words];
  for (const o of offers) {
    parts.push(o.name, forms(o.price, currency));
    if (o.regular !== null && o.regular > o.price) {
      const off = (1 - o.price / o.regular) * 100;
      parts.push(
        forms(o.regular, currency),
        forms(o.regular - o.price, currency),
        `${Math.round(off)}% ${Math.floor(off)}%`,
      );
    }
  }
  for (const a of cited) for (const b of cited) if (a.price > b.price) parts.push(forms(a.price - b.price, currency));
  return numbersIn(parts.join(" \n "), true);
}
const grounded = (text: string, source: Num[]) => numbersIn(text).every((x) => holds(source, x));

// a kind the model named otherwise, as the page's
const KIND_WORDS: Record<string, NoteKind> = {
  cheapest: "best-price",
  "lowest-price": "best-price",
  value: "best-value",
  upgrade: "step-up",
  premium: "step-up",
  deal: "sale",
  discount: "sale",
  caution: "watch-out",
  warning: "watch-out",
};

// the notes code keeps: a kind the page knows, offers that are there, and no number that isn't in them; a note that
// fails is left out and counted. The short answer is checked against every offer; one that fails gives way to code's
export function checkNotes(
  answer: Notes,
  offers: PriceOffer[],
  words: string,
  currency: string,
): { short: string; notes: PriceNote[]; dropped: number } {
  const byN = new Map(offers.map((o) => [o.n, o]));
  let dropped = 0;
  const notes: PriceNote[] = [];
  for (const n of answer.notes) {
    const raw = n.kind
      .trim()
      .toLowerCase()
      .replace(/[\s_]+/g, "-");
    const kind = (NOTE_KINDS as readonly string[]).includes(raw) ? (raw as NoteKind) : KIND_WORDS[raw];
    const cited = [...new Set(n.offers)].filter((x) => byN.has(x));
    const text = n.text.replace(/\s+/g, " ").trim().slice(0, 400);
    const source = sourceOf(
      offers,
      cited.map((x) => byN.get(x) as PriceOffer),
      words,
      currency,
    );
    if (!kind || !text || !grounded(text, source)) {
      dropped++;
      continue;
    }
    if (notes.length < NOTES) notes.push({ kind, text, offers: cited });
  }
  const short = answer.short.replace(/\s+/g, " ").trim().slice(0, 400);
  return { short: grounded(short, sourceOf(offers, [], words, currency)) ? short : "", notes, dropped };
}
