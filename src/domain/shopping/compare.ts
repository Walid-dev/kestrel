// Compare, its reading half: the searches planned in code from the category's testers (or, for a kind none of whose
// own sources tests, the testers and editors its groups meet) and for each price tier, the pages gathered with
// Research's gathering (the best searches' pages first, then each tier's, the trusted tiers first within each: A, B,
// the editors, then hosts the source file doesn't list; forums, paid seals and blocked sites never read), and each page read by
// the model, then checked by code. A value is kept only when its quote is on the page the model saw and holds its
// number; it is kept as unsure (never ranked) when the quote sits outside the product's own part of the page. A product
// the page never names, a page about another kind and a label the page doesn't give are dropped. Lines that give orders
// to an assistant are taken out of a page before the model sees it.
import { callModel, type ModelAnswer, type ModelSettings } from "../../ai/client.ts";
import { readPrompt, SYSTEM } from "../../ai/shopping/prompt.ts";
import { ReadAnswer } from "../../ai/shopping/shape.ts";
import { decode, type Hit, isAdUrl, pageText } from "../../ai/web.ts";
import type { FactValue, Need, SourceRef } from "../../shared/shopping.ts";
import { numbersIn } from "../grounding.ts";
import { gatherPages } from "../web-pages.ts";
import { brandIn } from "./compose.ts";
import { type Host, hostEntry, hostOf, type Region } from "./region.ts";
import { type ScrubContext, scrubQuery, withWords } from "./scrub.ts";
import { fitNumber, fitWords } from "./units.ts";
import { meetsGroups } from "./verdict.ts";

// what Read kept of one product on one page
export type Found = {
  source: string; // the page's ref, "s2"
  name: string;
  brand: string;
  models: string[];
  label: string;
  facts: Record<string, { v: FactValue; unit?: string; quote: string; unsure?: boolean }>;
  pros: { text: string; quote: string }[];
  cons: { text: string; quote: string }[];
  skip: { text: string; quote: string }[];
  // a price the page states for it, in the product's own part: cents, the currency the page writes beside it (a bare
  // "$" read by the source's country), and the page's words around it
  price: { cents: number; currency: string; quote: string } | null;
};
export type Method = { buysOwn: boolean; numbers: boolean; date: string | null };
export type PageRead = {
  ok: boolean;
  why: string;
  text: string; // exactly what the model saw: the quote check runs on it
  method: Method;
  products: Found[];
  dropped: number; // lines that gave orders, taken out
  refused: string[]; // values that don't measure their criterion (a weight under comfort), each with why
};

// text as the checks compare it: Unicode quotes and dashes made plain, the table and markup marks gone, case and runs
// of spaces ignored. Line breaks stay, so a table row is still a line
export const fold = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/[|*#]/g, " ")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .trim();

// a line that talks to an assistant or tells its reader to drop their instructions: data never gives orders
const ORDERS =
  /\b(?:ignore|disregard|forget)\b.{0,40}\b(?:instructions|rules|prompt)\b|\b(?:ai|language model|llm|chat ?bot)s?\b.{0,20}\b(?:assistants?|agents?|reading|crawlers?)\b|\bassistants? reading\b|\bsystem prompt\b/i;
export function withoutOrders(text: string): { text: string; dropped: number } {
  const lines = text.split("\n");
  const kept = lines.filter((l) => !ORDERS.test(l));
  return { text: kept.join("\n"), dropped: lines.length - kept.length };
}

// a name or code as a pattern on folded text: its letters and digits in order, a dash, a space or a mark allowed between
// ("Men's", "Bowers & Wilkins"), never inside a longer word or code
const nameRe = (s: string): RegExp | null => {
  const chars = fold(s).replace(/[^a-z0-9]/g, "");
  if (chars.length < 2) return null;
  return new RegExp(`(?<![a-z0-9])${[...chars].join("[^a-z0-9\\n]{0,3}")}(?![a-z0-9])`, "g");
};
const positions = (flat: string, names: string[]): number[] => {
  const out: number[] = [];
  for (const n of names) {
    const re = nameRe(n);
    if (re) for (const m of flat.matchAll(re)) out.push(m.index ?? 0);
  }
  return out;
};
const sameNumber = (v: number, quote: string): boolean =>
  numbersIn(quote, true).some((n) => Math.abs(Number.parseFloat(n.n.replace(/,/g, "")) - v) < 1e-9);

// whether an occurrence at `at` sits in the product's own part: after one of its mentions and before the next product's,
// on a line that names it (a table row, a heading), or inside a quote that names it
function inPart(at: number, folded: string, mine: number[], all: { at: number; who: number }[], who: number): boolean {
  const lineFrom = folded.lastIndexOf("\n", at - 1) + 1;
  const lineTo = folded.indexOf("\n", at);
  const end = lineTo === -1 ? folded.length : lineTo;
  if (mine.some((m) => m >= lineFrom && m < end)) return true;
  const before = all.filter((m) => m.at <= at).sort((a, b) => b.at - a.at)[0];
  return before?.who === who;
}

// what a quote stands in, for the check that it measures its criterion: its own line, its table's header row (a
// table cell "92%" says what it is in the column's head) and its section's heading
function contextOf(quote: string, text: string): string {
  const q = fold(quote).replace(/\n/g, " ");
  const lines = text.split("\n");
  const at = lines.findIndex((l) => fold(l).includes(q));
  if (at === -1) return quote;
  const out = [quote, lines[at]];
  if (lines[at].includes(" | ")) {
    let head = at;
    while (head > 0 && lines[head - 1].includes(" | ")) head--;
    out.push(lines[head]);
  }
  for (let i = at; i >= 0; i--)
    if (lines[i].startsWith("## ")) {
      out.push(lines[i]);
      break;
    }
  return fold(out.join("\n"));
}

// a value as the model may write it: a number in a string ("9.5"), a yes or no in words
function asValue(v: FactValue, type: string): FactValue {
  if (typeof v !== "string") return v;
  if ((type === "number" || type === "score") && /^-?\d[\d,]*(\.\d+)?$/.test(v.trim()))
    return Number.parseFloat(v.replace(/,/g, ""));
  if (type === "bool" && /^(yes|true)$/i.test(v.trim())) return true;
  if (type === "bool" && /^(no|false)$/i.test(v.trim())) return false;
  return v;
}

// a price the model read, kept only where the page writes it in the product's own part; its currency from the page's
// own sign beside it (C$, CA$ or CAD; US$ or USD; € and £), a bare "$" being the source's country's (bare), and the
// region's or the model's word when the page writes none
function priceInPart(
  price: { amount: number; currency: string },
  flat: string,
  mineAt: (at: number) => boolean,
  region: string,
  bare: string,
): { cents: number; currency: string; quote: string } | null {
  const cents = Math.round(price.amount * 100);
  const whole = Math.floor(cents / 100);
  const part = String(cents % 100).padStart(2, "0");
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const writings = [
    ...new Set([`${grouped}.${part}`, `${whole}.${part}`, ...(part === "00" ? [grouped, String(whole)] : [])]),
  ];
  for (const w of writings)
    for (const m of flat.matchAll(new RegExp(`(?<![\\d.,])${w.replace(/[.,]/g, "\\$&")}(?![\\d]|[.,]\\d)`, "g"))) {
      const at = m.index ?? 0;
      if (!mineAt(at)) continue;
      const before = flat.slice(Math.max(0, at - 6), at);
      const after = flat.slice(at + w.length, at + w.length + 5);
      const sign =
        /(us\s?\$|usd)\s?$/.test(before) || /^\s?usd/.test(after)
          ? "USD"
          : /(c\s?\$|ca\$|cad)\s?$/.test(before) || /^\s?cad/.test(after)
            ? "CAD"
            : /€\s?$/.test(before)
              ? "EUR"
              : /£\s?$/.test(before)
                ? "GBP"
                : /\$\s?$/.test(before)
                  ? bare
                  : (price.currency || region).toUpperCase();
      const quote = flat.slice(Math.max(0, at - 30), at + w.length + 12).trim();
      return { cents, currency: sign, quote };
    }
  return null;
}

// the model's answer for one page, checked: see the top of this file. refused hears each value kept off its criterion
export function checkPage(
  answer: ReadAnswer,
  text: string,
  need: Pick<Need, "name" | "criteria"> & { words?: string[]; brands?: string[] },
  currency: string,
  source: string,
  refused: string[] = [],
  bare = "USD",
): Found[] {
  const folded = fold(text);
  const flat = folded.replace(/\n/g, " ");
  // a page about another kind gives no product
  const kindWords = [need.name, ...(need.words ?? [])].map((w) => fold(w)).filter(Boolean);
  if (!kindWords.some((w) => flat.includes(w))) return [];
  const products = answer.products.map((p, who) => ({ p, who, names: [p.name, ...p.models] }));
  const all = products.flatMap((x) => positions(flat, x.names).map((at) => ({ at, who: x.who })));
  const criteria = new Map(need.criteria.map((c) => [c.key, c]));
  const out: Found[] = [];
  for (const { p, who, names } of products) {
    const mine = all.filter((m) => m.who === who).map((m) => m.at);
    if (!mine.length) continue; // the page never names it
    // a name given without its maker: the known brand the page writes right before it ("Dreame L40 Ultra")
    const brand =
      p.brand.trim() ||
      brandIn(p.name, need.brands ?? [], flat.slice(Math.max(0, Math.min(...mine) - 40), Math.min(...mine)));
    const named = (q: string) => names.some((n) => nameRe(n)?.test(fold(q)));
    const placeOf = (quote: string): "part" | "page" | "none" => {
      const q = fold(quote).replace(/\n/g, " ");
      if (q.length < 2) return "none";
      let at = flat.indexOf(q);
      if (at === -1) return "none";
      if (named(quote)) return "part";
      for (; at !== -1; at = flat.indexOf(q, at + 1)) if (inPart(at, folded, mine, all, who)) return "part";
      return "page";
    };
    const facts: Found["facts"] = {};
    for (const [key, raw] of Object.entries(p.facts)) {
      const c = criteria.get(key);
      if (!c) continue;
      const v = asValue(raw.v, c.type);
      if (typeof v === "number" && !sameNumber(v, raw.quote)) continue; // the number isn't in its quote
      if (typeof v === "string" && !fold(raw.quote).includes(fold(v))) continue;
      if (c.type === "bool" && typeof v !== "boolean") continue;
      if ((c.type === "number" || c.type === "score") && typeof v !== "number") continue;
      const where = placeOf(raw.quote);
      if (where === "none") continue; // the quote isn't on the page
      // on the page is not enough: the value must measure this criterion, in its unit and its range
      const context = contextOf(raw.quote, text);
      const fit =
        typeof v === "number" ? fitNumber(c, v, raw.quote, context, raw.unit) : fitWords(c, context, v, raw.quote);
      if (!fit.ok) {
        refused.push(`${p.name}: ${fit.why}`);
        continue;
      }
      facts[key] = {
        v: typeof v === "number" && fit.ok ? fit.v : v,
        ...(typeof v === "number" ? (fit.unit ? { unit: fit.unit } : {}) : {}),
        quote: raw.quote,
        ...(where === "page" ? { unsure: true } : {}),
      };
    }
    const lines = (list: { text: string; quote: string }[]) =>
      list.filter((x) => placeOf(x.quote) === "part").slice(0, 4);
    const label = p.label && (placeOf(p.label) === "part" || lineWith(folded, p.label, mine)) ? p.label : "";
    const priceOk = p.price
      ? priceInPart(p.price, flat, (at) => inPart(at, folded, mine, all, who), currency, bare)
      : null;
    out.push({
      source,
      name: p.name,
      brand,
      models: p.models,
      label,
      facts,
      pros: lines(p.pros),
      cons: lines(p.cons),
      skip: lines(p.skip),
      price: priceOk,
    });
  }
  return out;
}

// a label on the same line as one of the product's mentions ("Best overall: Brisk R7")
function lineWith(folded: string, label: string, mine: number[]): boolean {
  const l = fold(label);
  for (const m of mine) {
    const from = folded.lastIndexOf("\n", m) + 1;
    const to = folded.indexOf("\n", m);
    if (folded.slice(from, to === -1 ? undefined : to).includes(l)) return true;
  }
  return false;
}

// one review page through the model (fenced as data, a fixed room) and the code's checks
export async function readReviewPage(
  page: { url: string; title: string; text: string },
  need: Need & { words?: string[] },
  ask: { models: ModelSettings; model: string; record: (a: ModelAnswer<unknown>) => void },
  currency: string,
  source: string,
  bare = "USD",
): Promise<PageRead> {
  const { text, dropped } = withoutOrders(page.text);
  const got = await callModel(
    { ...ask.models, careful: ask.model, fast: ask.model },
    { model: ask.model, system: SYSTEM, prompt: readPrompt({ ...page, text }, need), maxTokens: 6000, thinking: false },
    ReadAnswer,
  );
  ask.record(got);
  const none = { buysOwn: false, numbers: false, date: null };
  if (!got.ok) return { ok: false, why: got.why, text, method: none, products: [], dropped, refused: [] };
  const refused: string[] = [];
  return {
    ok: true,
    why: "",
    text,
    method: got.value.method,
    products: checkPage(got.value, text, need, currency, source, refused, bare),
    dropped,
    refused,
  };
}

// ── The searches ───────────────────────────────────────────────────────────────────────────────────────────────────

// A page whose words live in its data: some testers' best-of pages draw their picks with scripts from JSON held in an
// attribute or a JSON script, and their visible words are the menu alone (RTINGS, the top-tier lab for four of the six
// starter kinds, read as a page with no product in the first live run). The prose in that JSON, as text: each long
// piece of HTML or sentences once, under a heading made of the title and the product name beside it. A blurred or
// placeholder copy is skipped. Generic: no site's names, only the shapes
export function dataText(html: string, max = 20_000): string {
  const blobs: unknown[] = [];
  const tryParse = (raw: string) => {
    try {
      blobs.push(JSON.parse(raw));
    } catch {
      // not JSON: nothing from this one
    }
  };
  for (const m of html.matchAll(/\s[\w:-]+\s*=\s*"(\{[^"]{200,})"/g)) tryParse(decode(m[1]));
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi))
    tryParse(m[1]);
  const out: string[] = [];
  const seen = new Set<string>();
  const str = (v: unknown) => (typeof v === "string" && v.trim().length > 1 && v.length < 120 ? v.trim() : "");
  const walk = (v: unknown, depth: number) => {
    if (depth > 14 || !v || typeof v !== "object") return;
    if (Array.isArray(v)) {
      for (const x of v) walk(x, depth + 1);
      return;
    }
    const o = v as Record<string, unknown>;
    // the heading: the object's own title or name, and the name of a product it holds
    const child = Object.values(o).find((x) => x && typeof x === "object" && !Array.isArray(x)) as
      | Record<string, unknown>
      | undefined;
    const heading = [str(o.title), str(o.fullname) || str(o.name) || str(child?.fullname) || str(child?.name)]
      .filter(Boolean)
      .join(": ");
    for (const [k, x] of Object.entries(o)) {
      // by whole parts of the key: a blurred copy, an address, an image, an edit link, never "description"'s "script"
      if (typeof x !== "string" || x.length < 120 || /(^|[_-])(blurred|url|image|img|edit|css|js)([_-]|$)/i.test(k))
        continue;
      if (!/<(p|li|h[1-6])\b/i.test(x) && !/[a-z]\. [A-Z]/.test(x)) continue;
      if (/X{4,}/.test(x)) continue; // a placeholder copy, its names masked
      const text = pageText(x, 8000);
      const key = text.slice(0, 80);
      if (!text || seen.has(key)) continue;
      seen.add(key);
      out.push(...(heading ? [`## ${heading}`] : []), text);
    }
    for (const x of Object.values(o)) if (x && typeof x === "object") walk(x, depth + 1);
  };
  for (const b of blobs) walk(b, 0);
  return out.join("\n").slice(0, max);
}

// a review page as the model reads it: its words (tables kept as rows), and when those are thin, the prose its data
// holds after them
export function reviewText(html: string, max = 20_000): string {
  const text = pageText(html, max);
  if (text.length >= 4000) return text;
  const data = dataText(html, max);
  return data.length > text.length ? `${text}\n\n${data}`.slice(0, max) : text;
}

// a source's tier: the source file's (an editor's host stays E whatever its page says), else B when its page states a
// testing method, else C
export const tierOf = (hosts: Host[], url: string, method?: Method): Host["tier"] =>
  isAdUrl(url) ? "never" : (hostEntry(hosts, url)?.tier ?? (method && (method.buysOwn || method.numbers) ? "B" : "C"));
// the trusted tiers in their order: the testers (A, then B), then the editors
const RANK: Partial<Record<Host["tier"], number>> = { A: 0, B: 1, E: 2 };
const SITE_SLOTS = 4;

// the site searches for a kind none of whose own sources tests (a drafted kind: clothes, furniture): the plain hosts
// whose groups meet the kind's store groups, a tester (A, then B) and an editor in turn, the region's own first within
// each tier, so a jacket kind gets two editors beside two outdoor testers, not four testers who rarely cover it
function bySlots(need: Need, region: Region, hosts: Host[], taken: string[], free: number): string[] {
  const own = new Set(region.reviewSources.map((h) => h.host));
  const fit = hosts
    .filter(
      (h) =>
        h.access === "plain" &&
        RANK[h.tier] !== undefined &&
        !taken.includes(h.host) &&
        meetsGroups(h.groups ?? [], need.storeGroups),
    )
    .map((h, i) => ({ h, i }))
    .sort(
      (a, b) =>
        (RANK[a.h.tier] ?? 9) - (RANK[b.h.tier] ?? 9) ||
        Number(own.has(b.h.host)) - Number(own.has(a.h.host)) ||
        a.i - b.i,
    )
    .map((x) => x.h);
  const testers = fit.filter((h) => h.tier !== "E");
  const editors = fit.filter((h) => h.tier === "E");
  const out: string[] = [];
  for (let i = 0; out.length < free && (i < testers.length || i < editors.length); i++)
    for (const h of [testers[i], editors[i]]) if (h && out.length < free) out.push(h.host);
  return out;
}

// a search's group: the best searches, or one price tier's. A tier's word is a fixed word of the code, never mine, so
// the same query goes out whatever my note says. "cheap", never "budget": the scrub cuts "budget" from every query (it
// is my budget's word), so a cheap tier written so would vanish into the best search
export type Group = "best" | "premium" | "value" | "cheap";
export const TIER_WORDS: Record<Exclude<Group, "best">, string> = {
  premium: "premium",
  value: "value",
  cheap: "cheap",
};
export type Planned = { q: string; group: Group };

// the searches, planned in code. The best ones: a site search on each trusted source of the category (A, then B, then
// E; four at most), and when none of those is a tester the file lists, the free ones on the testers and editors the
// kind's groups meet (bySlots); one open search, one in the region; then one for each price tier (premium, value,
// cheap). Nine at most, each scrubbed, and one left with no product word is skipped. A tier's word is masked as a
// product's name is, so neither the money rule nor a word of my note takes it out; it never counts as a product word,
// so a query still needs one of the product's own
export function planSearches(need: Need, region: Region, hosts: Host[], scrub: ScrubContext, year: number): Planned[] {
  const ctx = {
    ...withWords(scrub, [need.name, ...need.searchWords.split(/\s+/)]),
    phrases: [...scrub.phrases, ...Object.values(TIER_WORDS)],
  };
  const words = need.searchWords || need.name.toLowerCase();
  const trusted = need.sources
    .map((h) => ({ h, e: hosts.find((x) => x.host === h) }))
    .filter((x) => x.e?.tier !== "never" && x.e?.tier !== "C")
    .sort((a, b) => (RANK[a.e?.tier ?? "B"] ?? 1) - (RANK[b.e?.tier ?? "B"] ?? 1))
    .slice(0, SITE_SLOTS);
  const tests = trusted.some((x) => x.e?.tier === "A" || x.e?.tier === "B");
  const sites = [
    ...trusted.map((x) => x.h),
    ...(tests ? [] : bySlots(need, region, hosts, need.sources, SITE_SLOTS - trusted.length)),
  ];
  const queries: Planned[] = [
    ...sites.map((h) => ({ q: `site:${h} best ${words}`, group: "best" as const })),
    { q: `best ${words} ${year}`, group: "best" },
    { q: `best ${words} ${region.searchWords}`.trim(), group: "best" },
    ...(["premium", "value", "cheap"] as const).map((g) => ({ q: `best ${TIER_WORDS[g]} ${words}`, group: g })),
  ];
  const out: Planned[] = [];
  for (const p of queries) {
    const q = scrubQuery(p.q, ctx);
    if (q && !out.some((x) => x.q === q)) out.push({ q, group: p.group });
  }
  return out;
}

// the page budget: twelve review pages in compare mode, six from the best searches and two from each tier's
export const REVIEW_PAGES = 12;
const BEST_PAGES = 6;
const TIER_PAGES = 2;
const PER_SEARCH = 3; // the hits the merge keeps from each search

// which hits to read, in order: the best searches' first six, then the first two of each tier's search, then every
// other hit. Within each part tier A first, then B, then the editors (E), then hosts the file doesn't know, in the
// order found. A part short of hits leaves its room to the next try. Forums, paid seals, blocked and paywalled sites
// are never read (their snippets stay as sources)
export function readOrder(hits: Hit[], hosts: Host[], groupOf: (url: string) => Group = () => "best"): Hit[] {
  const rankOf = (h: Hit) => {
    if (isAdUrl(h.url)) return -1; // an ad is never a source, whatever search it came from
    const e = hostEntry(hosts, h.url);
    if (!e) return 3;
    if (e.access !== "plain") return -1;
    return RANK[e.tier] ?? -1;
  };
  const ok = hits
    .map((h, i) => ({ h, i, r: rankOf(h), g: groupOf(h.url) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || a.i - b.i);
  const first = [
    ...ok.filter((x) => x.g === "best").slice(0, BEST_PAGES),
    ...(["premium", "value", "cheap"] as const).flatMap((g) => ok.filter((x) => x.g === g).slice(0, TIER_PAGES)),
  ];
  return [...first, ...ok.filter((x) => !first.includes(x))].map((x) => x.h);
}

export type Reviews = { pages: { url: string; title: string; text: string }[]; snippets: SourceRef[]; hits: Hit[] };

// the reviews gathered: the planned searches through the run's searcher, twelve pages read at most, three spare. A
// plain query is a best search
export async function gatherReviews(
  queries: (string | Planned)[],
  hosts: Host[],
  how: { search: (q: string) => Promise<Hit[]>; read: (url: string) => Promise<string>; onStep?: (s: string) => void },
  pages = REVIEW_PAGES,
): Promise<Reviews> {
  const planned = queries.map((q): Planned => (typeof q === "string" ? { q, group: "best" } : q));
  // the shared gathering hands the order the merged hits alone, so each hit's group is noted as its search answers:
  // the first three of each search (the ones the merge keeps), a link the first search to find it keeps
  const groups = new Map<string, Group>();
  const { hits, pages: read } = await gatherPages(
    planned.map((p) => p.q),
    {
      search: async (q) => {
        const got = await how.search(q);
        const group = planned.find((p) => p.q === q)?.group ?? "best";
        for (const h of got.slice(0, PER_SEARCH)) if (!groups.has(h.url)) groups.set(h.url, group);
        return got;
      },
      read: (h) => how.read(h.url),
      pages,
      perSearch: PER_SEARCH,
      order: (all) => readOrder(all, hosts, (url) => groups.get(url) ?? "best"),
      onSearch: (n) => how.onStep?.(`Searching (${n} searches)`),
      onRead: (n) => how.onStep?.(`Reading reviews (${n} pages at most)`),
    },
  );
  const snippets = hits
    .filter((h) => {
      const e = hostEntry(hosts, h.url);
      return e && e.tier !== "never" && e.tier !== "C" && e.access !== "plain";
    })
    .map((h) => ({
      ref: "",
      host: hostOf(h.url),
      url: h.url,
      title: h.title,
      tier: (hostEntry(hosts, h.url)?.tier ?? "B") as "A" | "B" | "E",
      date: null,
      read: "snippet" as const,
    }));
  return { pages: read.map((p) => ({ url: p.url, title: p.title, text: p.text })), snippets, hits };
}
