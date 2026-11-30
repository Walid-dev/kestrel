// The Wikidata lookup (v1.3): a brand's official websites, from Wikidata, a free public database with no account, so
// kestrel reads only a store that is the brand's own and a fake shop a search turns up never feeds it.
// The requests: GET on one fixed address (the MediaWiki Action API), through Node's own fetch, never the shared public
// fetch (its public-web check sends a HEAD first, which would count against Wikidata's limit, and the address here is
// fixed in code). One at a time, seven seconds apart on a pacer of their own (an anonymous reader gets about ten
// a minute), each with the store reader's User-Agent (no email, no name), redirects refused, a time limit. Only the
// brand's name leaves the computer; the domain scrubs it before it comes here.
// 1. The candidates: items with an official website (P856) that are one of the brand and company kinds (P31), each
//    kind written whole; organization alone when they find none. 2. Their names, aliases, descriptions and Wikipedia
//    pages. 3. The websites of the one or two items kept.
// Then code: the item whose English label or alias is the brand (folded: case, marks, a leading "the", a trailing
// company word), an exact label first, then a description that names the kind, then the most Wikipedia pages; two at
// most, the second only as the same maker (its description names the kind, or a website of it is on the first's
// sites), never a namesake. The websites not deprecated and not ended. A website with a path on a host without the
// brand's letters is someone else's platform (a social profile, a marketplace shop): no store. The official set: each
// website's site (its host's last two labels, three under a generic second level), or the whole host when that site's
// first label doesn't hold the brand's letters, so a shared platform's other shops never belong. The store: the one
// marked for the region, else on its domain, else under its path (the first item's websites before the second's),
// else the exact item's preferred one, else its first. Then the store's front page, read once through the store
// reader's politeness: a redirect, or its own link to its version for the region (hreflang), on a host with the brand's
// letters, moves the store there and joins the set. A 429 stops the lookups until its Retry-After. No database here:
// the domain keeps the answers with their date (src/domain/shopping/brands.ts).
import { z } from "zod";
import { decode, fetchPublic, type PublicNet } from "../web.ts";
import { letters, onSites, PACER, Pacer, SHOP_AGENT } from "./product-data.ts";

export const WIKIDATA_API = "https://www.wikidata.org/w/api.php";
// what an item must be (P31, "instance of"), searched together: brand, business, company, enterprise, public company,
// privately held company, subsidiary, multinational corporation, retail chain, clothing store chain, furniture store
// chain, department store chain, retailer, brick and mortar, fashion label, fashion house (two items of one name),
// trademark, perfume brand, shop. Organization alone when they find nothing
export const BRAND_CLASSES = [
  "Q431289",
  "Q4830453",
  "Q783794",
  "Q6881511",
  "Q891723",
  "Q1589009",
  "Q658255",
  "Q161726",
  "Q507619",
  "Q76213285",
  "Q76215292",
  "Q2549179",
  "Q99536263",
  "Q726870",
  "Q1618899",
  "Q3661311",
  "Q1941779",
  "Q167270",
  "Q137183855",
  "Q213441",
];
export const ORGANIZATION = "Q43229";
const TIMEOUT_MS = 15_000;
const DAY_MS = 86_400_000;
// the lookups' own pacer: one request at a time, seven seconds apart
export const WIKIDATA_PACER = new Pacer({ gapMs: 7000 });
// a 429's Retry-After, in memory: the rest of the run asks nothing, and the next run waits it out
export type Limiter = { until: number };
export const LIMITER: Limiter = { until: 0 };

export type WikidataDeps = {
  fetch?: typeof fetch; // tests pass a stand-in
  pacer?: Pacer;
  limiter?: Limiter;
  now?: () => number;
  timeoutMs?: number;
};
// what Wikidata says of a brand: its item, the names it goes by, its official set and the store kestrel uses
export type Official = {
  entity: string; // the item kept first, "Q…"
  name: string; // its English label
  names: string[]; // the labels and aliases of the items kept
  domains: string[]; // the official set: each website's site
  store: string; // the address kestrel uses, the region's first; "" when no website is a store
  local: boolean; // that store is the region's own: marked for it, on its domain or under its path
};
// found null: Wikidata doesn't know the brand, an answer too. A failure is never an answer: limited by a 429, or failed
export type Looked = { ok: true; found: Official | null } | { ok: false; why: "limited" | "failed"; detail: string };

class Limited extends Error {}

// the answers, read tolerantly: a part that doesn't read is left out alone
const Search = z.object({
  query: z
    .object({ search: z.array(z.object({ title: z.string() }).catch({ title: "" })).catch([]) })
    .catch({ search: [] }),
});
const Text = z.object({ value: z.string() }).nullable().optional().catch(null);
const Entities = z.object({
  entities: z
    .record(
      z.string(),
      z
        .object({
          id: z.string().catch(""),
          labels: z.record(z.string(), Text).catch({}),
          descriptions: z.record(z.string(), Text).catch({}),
          aliases: z
            .record(z.string(), z.array(z.object({ value: z.string() }).catch({ value: "" })).catch([]))
            .catch({}),
          sitelinks: z.record(z.string(), z.unknown()).catch({}),
        })
        .catch({ id: "", labels: {}, descriptions: {}, aliases: {}, sitelinks: {} }),
    )
    .catch({}),
});
const Snak = z.object({ datavalue: z.object({ value: z.unknown() }).optional().catch(undefined) }).catch({});
const Claims = z.object({
  claims: z
    .object({
      P856: z
        .array(
          z
            .object({
              mainsnak: Snak,
              rank: z.string().catch("normal"),
              qualifiers: z.record(z.string(), z.array(Snak).catch([])).catch({}),
            })
            .catch({ mainsnak: {}, rank: "deprecated", qualifiers: {} }),
        )
        .catch([]),
    })
    .catch({ P856: [] }),
});

// a company word at a name's end ("Fen Inc.", "Fen Group"): the same brand
const COMPANY = /[\s,]+(inc|ltd|llc|co|corp|corporation|company|group|sa|ag|gmbh|plc|limited)$/i;
// a brand's own name: a leading "the" and a trailing company word taken off ("The Fen Company" is Fen), so an official
// name and the words I write meet
export const brandCore = (s: string): string =>
  s
    .trim()
    .replace(/^the\s+/i, "")
    .replace(/[.\s]+$/, "")
    .replace(COMPANY, "")
    .trim();
// a name as items are matched: its own name's letters, marks aside
export const foldBrand = (s: string): string => letters(brandCore(s));

// a label holds the brand's letters: under four letters only as the label itself or its start ("ox" in oxwear, never
// in boxstore); longer, inside it, or the label inside them
export function holdsLetters(label: string, brand: string): boolean {
  const l = letters(label);
  if (!l || brand.length < 2) return false;
  if (brand.length < 4) return l.startsWith(brand);
  return l.includes(brand) || (l.length >= 4 && brand.includes(l));
}
// a host holds them when one of its labels does, the last (its country or kind) aside
const hostHolds = (host: string, brands: string[]): boolean =>
  host
    .toLowerCase()
    .replace(/^www\./, "")
    .split(".")
    .slice(0, -1)
    .some((l) => brands.some((b) => holdsLetters(l, b)));

// second-level labels every country uses for kinds of site ("example.co.uk" is one site)
const GENERIC = new Set(["com", "co", "net", "org", "gov", "edu", "ac", "or", "ne", "go", "gob", "mil"]);
// a host's site: its last two labels, three under a generic second level; the whole host when that site's first label
// doesn't hold the brand's letters (a shop on a shared platform's host is that host alone)
export function siteOf(host: string, brands: string[]): string {
  const labels = host
    .toLowerCase()
    .replace(/^www\./, "")
    .split(".");
  const n = labels.length >= 3 && GENERIC.has(labels[labels.length - 2]) ? 3 : 2;
  if (labels.length <= n) return labels.join(".");
  const first = labels[labels.length - n];
  return brands.some((b) => holdsLetters(first, b)) ? labels.slice(-n).join(".") : labels.join(".");
}

// the region's own path on a store, from its key ("/ca/", "/en-ca/", "/ca/en/"): the store's part for the region,
// "" when the address has none
export function regionPath(url: string, key: string): string {
  let segs: string[];
  try {
    segs = new URL(url).pathname.split("/").filter(Boolean);
  } catch {
    return "";
  }
  const k = key.toLowerCase();
  const own = new Set([k, `en-${k}`, `en_${k}`, `${k}-en`]);
  const lang = /^[a-z]{2}$/;
  let at = segs.findIndex((s) => own.has(s.toLowerCase()));
  if (at === -1 || at > 1 || (at === 1 && !lang.test(segs[0].toLowerCase()))) return "";
  if (at === 0 && lang.test(segs[1]?.toLowerCase() ?? "") && segs[1].toLowerCase() !== k) at = 1;
  return `/${segs.slice(0, at + 1).join("/")}/`;
}
// on the region's own domain: a host under its country's ending (.ca) or starting with its key (ca.)
const onRegionDomain = (url: string, key: string): boolean => {
  const labels = new URL(url).hostname.toLowerCase().split(".");
  return labels.at(-1) === key.toLowerCase() || labels[0] === key.toLowerCase();
};

const retryAfter = (raw: string | null, now: number): number => {
  const s = Number.parseInt(raw ?? "", 10);
  if (Number.isFinite(s) && s >= 0) return Math.min(s * 1000, DAY_MS);
  const at = Date.parse(raw ?? "");
  return Number.isFinite(at) ? Math.min(Math.max(0, at - now), DAY_MS) : 5 * 60_000;
};

// The brand's item, its websites and its store, in three kinds of request (see the top of the file). groups: the kind's
// group words, which an item's description may name to rank it before a namesake
export async function lookupBrand(
  brand: string,
  region: { key: string; wikidata?: string },
  groups: string[],
  deps: WikidataDeps = {},
): Promise<Looked> {
  const get = deps.fetch ?? fetch;
  const pacer = deps.pacer ?? WIKIDATA_PACER;
  const limiter = deps.limiter ?? LIMITER;
  const now = deps.now ?? Date.now;
  if (limiter.until > now()) return { ok: false, why: "limited", detail: "Wikidata asked to wait" };
  const ask = (params: Record<string, string>): Promise<unknown> =>
    pacer.turn(WIKIDATA_API, async () => {
      const url = `${WIKIDATA_API}?${new URLSearchParams({ ...params, format: "json", formatversion: "2" })}`;
      const res = await get(url, {
        redirect: "error",
        signal: AbortSignal.timeout(deps.timeoutMs ?? TIMEOUT_MS),
        headers: { "user-agent": SHOP_AGENT, accept: "application/json" },
      });
      if (res.status === 429) {
        limiter.until = now() + retryAfter(res.headers.get("retry-after"), now());
        await res.body?.cancel().catch(() => {});
        throw new Limited();
      }
      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        throw new Error(`it answered ${res.status}`);
      }
      const j = (await res.json()) as { error?: { code?: string } };
      if (j && typeof j === "object" && j.error) throw new Error(`it answered an error (${j.error.code ?? "unknown"})`);
      return j;
    });
  try {
    // 1. the candidates: each kind written whole ("P31=Q1|P31=Q2"): a bare Q… after a | is no statement
    const search = async (classes: string[]) =>
      Search.parse(
        await ask({
          action: "query",
          list: "search",
          srlimit: "5",
          srnamespace: "0",
          srsearch: `${brand} haswbstatement:P856 haswbstatement:${classes.map((c) => `P31=${c}`).join("|")}`,
        }),
      )
        .query.search.map((s) => s.title)
        .filter((t) => /^Q\d+$/.test(t));
    let ids = await search(BRAND_CLASSES);
    if (!ids.length) ids = await search([ORGANIZATION]);
    if (!ids.length) return { ok: true, found: null };
    // 2. their names
    const got = Entities.parse(
      await ask({
        action: "wbgetentities",
        ids: ids.join("|"),
        props: "labels|aliases|descriptions|sitelinks",
        languages: "en",
      }),
    );
    const want = foldBrand(brand);
    const words = groups.flatMap((g) => g.toLowerCase().split(/[^a-z]+/)).filter((w) => w.length > 2);
    const items = Object.values(got.entities)
      .filter((e) => /^Q\d+$/.test(e.id))
      .map((e) => ({
        id: e.id,
        label: e.labels.en?.value ?? "",
        aliases: (e.aliases.en ?? []).map((a) => a.value).filter(Boolean),
        description: (e.descriptions.en?.value ?? "").toLowerCase(),
        pages: Object.keys(e.sitelinks).length,
      }))
      .filter((i) => want.length > 1 && [i.label, ...i.aliases].some((n) => foldBrand(n) === want));
    if (!items.length) return { ok: true, found: null };
    type Item = (typeof items)[number];
    type Site = { url: string; item: string; rank: string; marked: boolean };
    const exact = (i: Item) => Number(i.label === brand.trim());
    const named = (i: Item) => Number(words.some((w) => i.description.includes(w.replace(/s$/, ""))));
    const [top, next] = [...items].sort((a, b) => exact(b) - exact(a) || named(b) - named(a) || b.pages - a.pages);
    // 3. their websites, one item at a time: never the whole item (its claims run to hundreds of kilobytes)
    const websites = async (item: Item): Promise<Site[]> => {
      const claims = Claims.parse(await ask({ action: "wbgetclaims", entity: item.id, property: "P856" }));
      const out: Site[] = [];
      for (const c of claims.claims.P856) {
        const url = typeof c.mainsnak.datavalue?.value === "string" ? c.mainsnak.datavalue.value : "";
        if (!/^https?:\/\//i.test(url) || c.rank === "deprecated" || (c.qualifiers.P582?.length ?? 0) > 0) continue;
        const marked = (c.qualifiers.P1001 ?? []).some(
          (q) => (q.datavalue?.value as { id?: unknown } | undefined)?.id === region.wikidata,
        );
        out.push({ url, item: item.id, rank: c.rank, marked: Boolean(region.wikidata) && marked });
      }
      return out;
    };
    // the names the items kept go by, and the brand's letters from them and from my words
    const lettersOf = (list: Item[]) => {
      const names = [...new Set(list.flatMap((i) => [i.label, ...i.aliases]).filter(Boolean))];
      return { names, brands: [...new Set([want, ...names.map(foldBrand)])].filter((b) => b.length > 1) };
    };
    // a website with a path on a host that doesn't hold the brand's letters is a page on someone else's platform
    const storesOf = (list: Site[], brands: string[]) =>
      list.filter((s) => {
        const u = new URL(s.url);
        return hostHolds(u.hostname, brands) || u.pathname.replace(/\/+$/, "") === "";
      });
    let kept = [top];
    let sites = await websites(top);
    if (next) {
      const theirs = await websites(next);
      const first = lettersOf([top]).brands;
      const own = storesOf(sites, first).map((s) => siteOf(new URL(s.url).hostname, first));
      // a company and its brand item often both carry the name, but so does a namesake: the second item joins only as
      // the same maker, its description naming the kind or one of its websites on the first's sites. A plumber of the
      // brand's name, on its own .ca site, never becomes the brand's store
      if (named(next) || theirs.some((s) => onSites(s.url, own))) {
        kept = [top, next];
        sites = [...sites, ...theirs];
      }
    }
    const { names, brands } = lettersOf(kept);
    const stores = storesOf(sites, brands);
    if (!stores.length)
      return { ok: true, found: { entity: top.id, name: top.label, names, domains: [], store: "", local: false } };
    const domains = [...new Set(stores.map((s) => siteOf(new URL(s.url).hostname, brands)))];
    const key = region.key;
    // the region's own website, the first item's before the second's
    const regionalIn = (list: Site[]) =>
      list.find((s) => s.marked) ??
      list.find((s) => onRegionDomain(s.url, key)) ??
      list.find((s) => regionPath(s.url, key) !== "");
    const regional =
      regionalIn(stores.filter((s) => s.item === top.id)) ?? regionalIn(stores.filter((s) => s.item !== top.id));
    const lead = kept.find((i) => exact(i)) ?? top;
    const store =
      regional ??
      stores.find((s) => s.item === lead.id && s.rank === "preferred") ??
      stores.find((s) => s.item === lead.id) ??
      stores[0];
    return {
      ok: true,
      found: { entity: top.id, name: top.label, names, domains, store: store.url, local: Boolean(regional) },
    };
  } catch (e) {
    if (e instanceof Limited) return { ok: false, why: "limited", detail: "Wikidata asked to wait (429)" };
    return { ok: false, why: "failed", detail: e instanceof Error ? e.message : String(e) };
  }
}

// the page's own link to its version for the region: hreflang en-CA, else any language's -CA
export function regionLink(html: string, key: string, base: string): string {
  const links: { lang: string; href: string }[] = [];
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const attr = (name: string) =>
      decode(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(m[0])?.slice(1).find(Boolean) ?? "");
    if (!/\balternate\b/i.test(attr("rel"))) continue;
    const lang = attr("hreflang").toLowerCase();
    if (lang.endsWith(`-${key.toLowerCase()}`) && attr("href")) links.push({ lang, href: attr("href") });
  }
  const pick = links.find((l) => l.lang === `en-${key.toLowerCase()}`) ?? links[0];
  if (!pick) return "";
  try {
    return new URL(pick.href, base).href;
  } catch {
    return "";
  }
}

// The store's front page, read once through the store reader's politeness: where its redirects end, and its link to
// the region's version, each on a host with the brand's letters, become the store and join the official set. A page
// that turns the reader away leaves Wikidata's choice; no domain is ever guessed
export async function toRegion(
  found: Official,
  brand: string,
  region: { key: string },
  deps: { net?: PublicNet; pacer?: Pacer } = {},
): Promise<Official> {
  if (!found.store) return found;
  const pacer = deps.pacer ?? PACER;
  const front = found.store;
  if (pacer.resting(front) || !(await pacer.allowed(front, deps.net))) return found;
  const page = await pacer.turn(front, () =>
    fetchPublic(front, { accept: "text/html", agent: SHOP_AGENT, maxBytes: 2_000_000, net: deps.net }),
  );
  if (!page.ok) {
    if (page.status === 403 || page.status === 429) pacer.rest(front);
    return found;
  }
  const brands = [...new Set([foldBrand(brand), ...found.names.map(foldBrand)])].filter((b) => b.length > 1);
  const trusted = (url: string) => {
    try {
      return hostHolds(new URL(url).hostname, brands) || onSites(url, found.domains);
    } catch {
      return false;
    }
  };
  const moved = (out: Official, url: string, local: boolean): Official => ({
    ...out,
    store: url,
    domains: [...new Set([...out.domains, siteOf(new URL(url).hostname, brands)])],
    local: out.local || local,
  });
  let out = found;
  if (page.url !== front && trusted(page.url))
    out = moved(out, page.url, onRegionDomain(page.url, region.key) || regionPath(page.url, region.key) !== "");
  const link = regionLink(page.text, region.key, page.url);
  if (link && link !== out.store && trusted(link)) out = moved(out, link, true);
  return out;
}
