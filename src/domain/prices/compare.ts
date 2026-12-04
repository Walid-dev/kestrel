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
  REGION_CURRENCY,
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
// the searches as they will go: trimmed, of a sane length, each naming my country (the search runs as a US user
// otherwise, and brings shops that price in another currency), each once
export const tidy = (searches: string[], country: string, done: string[] = []) => {
  // the country as a whole word: "US" is not in "USB"
  const named = new RegExp(
    `(^|[^\\p{L}\\p{N}])${country.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`,
    "iu",
  );
  const out: string[] = [];
  for (const raw of searches) {
    const q = raw.replace(/\s+/g, " ").trim().slice(0, 200);
    const s = q && !named.test(q) ? `${q} ${country}` : q;
    if (s && !out.includes(s) && !done.includes(s)) out.push(s);
  }
  return out;
};
// one page, however its address is written: no fragment, no trailing slash
const pageKey = (url: string) => url.replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();
// a round's pages: each search's first hit, then each one's second, and so on, so every search has its best pages read
// however many results a search brings; a page opened in an earlier round, or found twice, takes no place
export function roundHits(lists: Hit[][], opened: Set<string>, n: number): Hit[] {
  const seen = new Set(opened);
  const out: Hit[] = [];
  for (let i = 0; out.length < n && lists.some((l) => i < l.length); i++)
    for (const h of lists.map((l) => l[i])) {
      if (!h || out.length >= n || seen.has(pageKey(h.url))) continue;
      seen.add(pageKey(h.url));
      out.push(h);
    }
  return out;
}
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
  let queries = tidy(u.ok ? u.value.searches : [], where.country).slice(0, FIRST_SEARCHES);
  if (!queries.length) queries = tidy([words], where.country);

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
    const lists: Hit[][] = [];
    for (const q of queries) {
      searched.push(q);
      lists.push(await deps.search(q));
    }
    if (lists.some((l) => l.length)) found = true;
    // each search's best pages in turn; the rest wait for a later round's searches to bring them up again
    const take = roundHits(lists, opened, Math.min(ROUND_PAGES, PAGES - read));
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
    const about = new Map<number, string>(); // each new offer's page, in its own short words, for the sorting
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
        const n = offers.length + fresh.length + 1;
        fresh.push({
          n,
          shop: p.shop,
          name: o.name,
          url: p.url,
          price: o.price,
          regular: o.regular,
          stock: o.stock,
          is: "unsorted",
          why: "",
          from: o.from ?? false,
        });
        if (p.about) about.set(n, p.about);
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
          words,
          where,
          round,
          rounds: ROUNDS,
          searched,
          before: offers.filter((o) => !fresh.includes(o) && !other.has(o.n)),
          fresh,
          about,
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
    queries = tidy(s.value.searches, where.country, searched).slice(0, MORE_SEARCHES);
  }
  if (!found) return { ok: false, error: "the web search found nothing: is the model door's web search up?" };

  // what I want first, then other sizes, then alternatives, each cheapest first; numbered as the notes will cite them
  const kept = offers
    .filter((o) => !other.has(o.n))
    .sort((a, b) => ORDER[a.is] - ORDER[b.is] || a.price - b.price)
    .map((o, i) => ({ ...o, n: i + 1 }));
  const lead = leadOf(kept, Boolean(want.product));
  const result = (rest: Partial<PriceResult>): PriceResult => ({
    product: want.product || want.need,
    // code's own line, when the model's is missing or fails the check
    short: lead
      ? `The lowest price found: ${formatMoney(lead.price, where.currency)} at ${lead.shop}.`
      : kept.some((o) => o.is !== "unsorted")
        ? "No shop showed one price for what you want: the offers below are the closest."
        : "The offers below weren't sorted: check each one is what you want.",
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

// the best price of what I want: the cheapest offer of the product, one in stock first. For a product, only the
// product counts (another size or an alternative is no price of it); for a need, any offer sorted as meeting it. A
// range's low end never counts, and nothing does when nothing was sorted (an accessory could lead)
export function leadOf(offers: PriceOffer[], exact: boolean): PriceResult["lead"] {
  const priced = offers.filter((o) => !o.from);
  const pool = exact
    ? priced.filter((o) => o.is === "product")
    : priced.filter((o) => o.is === "product" || o.is === "variant" || o.is === "alternative");
  const cheapest = (list: PriceOffer[]) => [...list].sort((a, b) => a.price - b.price)[0];
  const best = cheapest(pool.filter((o) => o.stock === "in")) ?? cheapest(pool);
  return best ? { price: best.price, shop: best.shop } : null;
}

// What counts as money in a note is decided by the run's currency: a number with its sign, its code before or after
// (CHF 30, 30 CAD), or a dollar's prefix (C$30) is the run's money; one with another currency's sign or code is
// foreign. marked() rewrites both for the check alone: the run's money as "$", any other as "£", which numbersIn reads
const DOLLARS = new Set(["CAD", "USD", "AUD", "NZD", "SGD", "HKD", "MXN"]);
const PREFIXED: Record<string, string> = {
  C: "CAD",
  CA: "CAD",
  US: "USD",
  A: "AUD",
  AU: "AUD",
  NZ: "NZD",
  S: "SGD",
  HK: "HKD",
  MX: "MXN",
};
const SIGNED: Record<string, string> = { "€": "EUR", "£": "GBP", "¥": "JPY", "₹": "INR" };
const CODES = [...new Set([...Object.values(REGION_CURRENCY), "CNY", "KRW"])];
export function marked(text: string, currency: string): string {
  const MINE = "\uE001";
  const OTHER = "\uE002";
  const mark = (code: string) => (code === currency ? MINE : OTHER);
  // a sign written after its number ("84.99 $") goes before it, unless it starts the next price ("$30 $40")
  let s = text.replace(/(\d[\d.,]*)\s?([$€£¥₹])(?!\s?\d)/g, "$2$1");
  s = s.replace(/\b(CA|C|US|AU|A|NZ|S|HK|MX)\$\s?(?=\d)/g, (_m, p: string) => mark(PREFIXED[p] ?? ""));
  for (const code of CODES)
    s = s
      .replace(new RegExp(`\\b${code}\\s?(?=\\d)`, "g"), mark(code))
      .replace(new RegExp(`(\\d[\\d.,]*)\\s?${code}\\b`, "g"), `${mark(code)}$1`);
  s = s.replace(/[$€£¥₹]/g, (c) => (c === "$" ? (DOLLARS.has(currency) ? MINE : OTHER) : mark(SIGNED[c] ?? "")));
  return s.replace(/\uE001/g, "$").replace(/\uE002/g, "£");
}

// a price as the notes may write it: as the prompt showed it ($1,299 or $449.99) and with two places ($449.00)
const forms = (cents: number, currency: string) => {
  const shown = formatMoney(cents, currency);
  return `${shown} ${shown.replace(/[\d.,\s-]+$/, "")}${(cents / 100).toFixed(2)}`;
};
// the numbers a note may write. The run's money only from money: each offer's price and regular price, a sale's saving,
// a number in my words (a budget, "under 90", with its sign or without), and a difference between two offers the note
// cites or one of them and my budget ("$5 over your $90"). Any other number also from the offers' names (a size, or two
// cited offers' sizes apart) and a sale's percentage (rounded either way). A difference with an offer the note doesn't
// cite never holds: the live runs wrote "$16 over your $90" for a $95 kettle ($16 was its gap to a $79 one)
type Source = { money: Num[]; all: Num[] };
function sourceOf(offers: PriceOffer[], cited: PriceOffer[], words: string, currency: string): Source {
  // my words' numbers are money when they aren't another currency's: a budget is often written bare
  const said = numbersIn(marked(words, currency), true).filter((x) => x.cur !== "£");
  const mine = said.map((x) => ({ ...x, cur: "$" }));
  // a budget to measure a gap from: money in my words, or a bare whole number ("under 90"), never a model's 2 (K2) or
  // a size's 1.7
  const budgets = said
    .filter((x) => !x.unit && (x.cur === "$" || /^\d{2,}$/.test(x.n)))
    .map((x) => Math.round(Number(x.n) * 100));
  const money: string[] = [];
  const other: string[] = [];
  for (const o of offers) {
    money.push(forms(o.price, currency));
    other.push(o.name);
    if (o.regular !== null && o.regular > o.price) {
      const off = (1 - o.price / o.regular) * 100;
      money.push(forms(o.regular, currency), forms(o.regular - o.price, currency));
      other.push(`${Math.round(off)}% ${Math.floor(off)}%`);
    }
  }
  const points = [...cited.map((o) => o.price), ...budgets.filter((c) => Number.isFinite(c))];
  for (const a of cited) for (const p of points) if (p !== a.price) money.push(forms(Math.abs(a.price - p), currency));
  const found = numbersIn(marked(money.join(" \n "), currency), true).filter((x) => x.cur === "$");
  return {
    money: [...found, ...mine],
    all: [...found, ...mine, ...numbersIn(marked(other.join(" \n "), currency), true), ...sizesApart(cited)],
  };
}
// a size's difference, as a note may write it ("0.2 L smaller"): between two numbers in the names of the offers it
// cites, to as many places as they have. Never money: a difference of prices is the money check's
function sizesApart(offers: PriceOffer[]): Num[] {
  const named = offers.flatMap((o) =>
    numbersIn(o.name, true)
      .filter((x) => !x.cur && !x.unit)
      .map((x) => x.n),
  );
  const sizes = [...new Set(named)]
    .map((n) => ({ v: Number(n), places: n.split(".")[1]?.length ?? 0 }))
    .filter((x) => Number.isFinite(x.v));
  const apart: Num[] = [];
  for (const a of sizes)
    for (const b of sizes)
      if (a.v > b.v) {
        const n = (a.v - b.v).toFixed(Math.max(a.places, b.places));
        apart.push({ n, unit: "", cur: "" }, { n: String(Number(n)), unit: "", cur: "" });
      }
  return apart;
}
// the run's money must be money in the offers: a size's 30 (30 ml) or a sale's 20 (20% off) is never a price of $30 or
// $20; another currency's money is never grounded; a bare number may be any of the offers' numbers
const grounded = (text: string, src: Source, currency: string) =>
  numbersIn(marked(text, currency)).every((x) =>
    x.cur === "$" ? src.money.some((s) => s.n === x.n) : x.cur ? false : holds(src.all, x),
  );

// a kind the model named otherwise, as the page's
const KIND_WORDS: Record<string, NoteKind> = {
  cheapest: "best-price",
  "lowest-price": "best-price",
  value: "best-value",
  "better-value": "best-value",
  "best-buy": "best-value",
  "better-buy": "best-value",
  upgrade: "step-up",
  premium: "step-up",
  deal: "sale",
  discount: "sale",
  caution: "watch-out",
  warning: "watch-out",
};

// the notes code keeps: a kind the page knows, offers that are there, and no number that isn't in them. A note with a
// number that isn't is left out and counted; one of a kind the page doesn't know, or with no words, is left out. The
// short answer is checked against every offer (differences between any two of them too); one that fails gives way to
// code's line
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
    if (!kind || !text) continue;
    if (!grounded(text, source, currency)) {
      dropped++;
      continue;
    }
    if (notes.length < NOTES) notes.push({ kind, text, offers: cited });
  }
  const short = answer.short.replace(/\s+/g, " ").trim().slice(0, 400);
  return {
    short: grounded(short, sourceOf(offers, offers, words, currency), currency) ? short : "",
    notes,
    dropped,
  };
}
