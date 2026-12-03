// The run: one want at a time, as the model works one request at a time. A new want while one runs waits, queued with
// its job; when a run ends it starts the next queued one itself, the oldest first. While an application is at work a run
// waits for the scheduler's tick (it needs the model). A whole run: Understanding, Searching, Reading reviews, Comparing,
// Writing, Checking, Finding offers, Done, each step on the want's row and on Live. A want that names one product finds
// its offers first, then reads what compares with it. A want that names a brand and no single model (v1.3) finds the
// brand's own store first (the region file's, else the one Wikidata names), reads up to four of its pieces there and
// pins them first; the other brands are compared in bands around their prices. A store the plain reader turned away is
// read once more in the agent's Chrome — a few, one tab at a time, never a hand-off: a check that ends even there sets
// the store aside with its link (v1.4). Find offers on products I picked runs
// that step alone. A failure of the tool (the searches found nothing, no page could be read) ends the run with its
// words and keeps what the last good run found; a kind no tester or editor covers ends done, with words that say what
// to try. A restart marks a running want failed. Run again keeps my marks on the products it finds again (by key) and
// logs what changed. Every model call is recorded.
import type { DatabaseSync } from "node:sqlite";
import { failureWords, type ModelAnswer, type Outcome } from "../../ai/client.ts";
import {
  askTextPrice,
  type BrandRead,
  PACER,
  readBrandPage,
  readStorePage,
  SHOP_AGENT,
  type StoreRead,
  type Wanted,
} from "../../ai/shopping/product-data.ts";
import { SHOPPING_VERSION } from "../../ai/shopping/prompt.ts";
import type { TextPrice } from "../../ai/shopping/shape.ts";
import { type Looked, lookupBrand, toRegion } from "../../ai/shopping/wikidata.ts";
import { fetchPage, fetchPublic, type Hit, searchWeb } from "../../ai/web.ts";
import { begin } from "../../platform/activity.ts";
import { type Alert, sendAlert } from "../../platform/alert.ts";
import { type Settings, shoppingOf } from "../../platform/config.ts";
import { plainWords } from "../../platform/plain.ts";
import { formatMoney } from "../../shared/kinds.ts";
import type { BrandResult, Need, SourceRef } from "../../shared/shopping.ts";
import { recordCall } from "../calls.ts";
import { modelFor } from "../models.ts";
import {
  ASK_AGAIN_DAYS,
  brandSite,
  isBrand,
  keptSite,
  knownSite,
  listedSite,
  lookups,
  onBrandStore,
  storeHost,
} from "./brands.ts";
import { browserUp, NETWORK_BROWSER, readBlockedInBrowser } from "./browser.ts";
import { draftsDir, loadCategories, saveDraft } from "./categories.ts";
import {
  type Found,
  gatherReviews,
  planSearches,
  REVIEW_PAGES,
  readReviewPage,
  reviewText,
  tierOf,
} from "./compare.ts";
import {
  beforeYouBuy,
  composeList,
  keyOf,
  type Merged,
  mergeForList,
  mergeFound,
  type Source,
  sourcesWhy,
  withBrand,
} from "./compose.ts";
import { findOffers, type ShopStore } from "./offers.ts";
import { LIST, weightsFor } from "./rank.ts";
import { hostEntry, hostOf, loadHosts, loadRegion, placeOf, type Region } from "./region.ts";
import { scrubContext, scrubQuery, withWords } from "./scrub.ts";
import {
  addLog,
  claimNext,
  getWant,
  type Job,
  type Kept,
  NO_EVIDENCE,
  NO_WORDS,
  offersOf,
  type ProductRow,
  productsOf,
  saveOffer,
  saveProduct,
  setRank,
  setWords,
  updateWant,
  type WantRow,
} from "./store.ts";
import { understand } from "./understand.ts";
import { groupsOf } from "./verdict.ts";
import { budgetOf, DROPPED, namedProduct, priceOf, rankingPrice, rerank } from "./view.ts";
import { checkWatches, isDue, watched } from "./watch.ts";

export const SEARCHES = 32; // a run's searches, every step together: compare's nine, the offers the rest
const GAP_MS = 2000; // the search tool drops requests sent faster
const NO_REACH = { read: 0, links: 0, blocked: 0, unsearched: 0, mismatch: 0 };
const OUTCOMES = new Set(["unlisted", "too-long", "down", "timeout", "refusal", "out-of-room", "shape"]);
// a failure in the words every screen uses: a model's, through the one mapping (ai/client.ts); the code's as it is
const words = (why: string) => (OUTCOMES.has(why) ? failureWords(why as Outcome, "Run again") : why);

// a bare "$" on a page from the region's own web is the region's currency: its domain (.ca), or one of its own review
// sources (a Canadian shopping desk writes Canadian prices from a .com host); elsewhere, US dollars
export const bareCurrency = (url: string, region: Pick<Region, "key" | "currency" | "reviewSources">): string =>
  hostOf(url).endsWith(`.${region.key}`) || hostEntry(region.reviewSources, url) ? region.currency : "USD";

// how a run reaches the web; tests pass made-up ones
export type RunWeb = {
  search: (q: string) => Promise<Hit[]>;
  page: (url: string) => Promise<string>; // a review page as the model reads it
  store: (
    url: string,
    wanted: Wanted,
    store: ShopStore,
    textPrice: (text: string, w: Wanted) => Promise<TextPrice | null>,
  ) => Promise<StoreRead>;
  // a brand's own product page, read whole on its official set (v1.3); left out, no piece is read
  brandPage?: (url: string, brand: string, sites: string[]) => Promise<BrandRead>;
  // a store the plain reader turned away, read once in the agent's Chrome (v1.4); left out, a blocked row stays blocked
  browser?: (
    url: string,
    wanted: Wanted,
    store: ShopStore,
    textPrice: (text: string, w: Wanted) => Promise<TextPrice | null>,
  ) => Promise<StoreRead | null>;
  // a brand's official websites: Wikidata, then its store's front page (v1.3); left out, nothing is asked
  lookup?: (brand: string, groups: string[]) => Promise<Looked>;
};
export type RunDeps = { web?: RunWeb; now?: () => Date; gapMs?: number; region?: Region; drafts?: string };

// the web on this computer: the door's search; review pages read by kestrel itself (tables kept), the door's reader when
// it can't; store pages through the store-page reader
export function networkWeb(settings: Settings, region: Region): RunWeb {
  const own = shoppingOf(settings).read;
  return {
    search: (q) => searchWeb(settings.models, q),
    page: async (url) => {
      if (own) {
        const got = await fetchPublic(url, { accept: "text/html", agent: SHOP_AGENT, maxBytes: 4_000_000 });
        const text = got.ok ? reviewText(got.text) : "";
        if (text.length > 600) return text;
      }
      return fetchPage(settings.models, url, 20_000);
    },
    store: (url, wanted, store, textPrice) =>
      readStorePage(url, wanted, {
        currency: region.currency,
        storeName: store.name,
        modelRules: region.modelRules,
        region: region.key,
        pacer: PACER,
        textPrice,
        ...(store.sites ? { sites: store.sites } : {}),
      }),
    brandPage: (url, brand, sites) =>
      readBrandPage(url, brand, { currency: region.currency, region: region.key, pacer: PACER, sites }),
    // v1.4: the blocked store's second read, in the agent's Chrome, through the same store-page reader as the plain read
    browser: (url, wanted, store, textPrice) =>
      readBlockedInBrowser(url, wanted, store, NETWORK_BROWSER, {
        currency: region.currency,
        modelRules: region.modelRules,
        region: region.key,
        pacer: PACER,
        textPrice,
      }),
    lookup: async (brand, groups) => {
      const got = await lookupBrand(brand, region, groups);
      return got.ok && got.found ? { ok: true, found: await toRegion(got.found, brand, region) } : got;
    },
  };
}

let busy = false; // one run at a time in this process

// the oldest queued want started in the background, unless one runs or an application has the model; its id
export function startNext(db: DatabaseSync, settings: Settings, deps: RunDeps = {}): string | null {
  if (busy) return null;
  const now = deps.now?.() ?? new Date();
  const applying = db
    .prepare("SELECT 1 FROM applications WHERE state = 'applying' AND updated > ? LIMIT 1")
    .get(new Date(now.getTime() - 2 * 3600_000).toISOString());
  if (applying) return null;
  const w = claimNext(db, now);
  if (!w) return null;
  busy = true;
  void runWant(db, settings, w, deps)
    .catch((e) => console.error(`a Shopping run failed: ${plainWords(e instanceof Error ? e.message : String(e))}`))
    .finally(() => {
      busy = false;
      startNext(db, settings, deps);
    });
  return w.id;
}
// the run in flight, for the tests: settles when the queue is empty
export const idle = async (limitMs = 30_000): Promise<void> => {
  const until = Date.now() + limitMs;
  while (busy) {
    if (Date.now() > until) throw new Error("a Shopping run is still going: it never ended");
    await new Promise((r) => setTimeout(r, 5));
  }
};

export async function runWant(db: DatabaseSync, settings: Settings, w: WantRow, deps: RunDeps = {}): Promise<void> {
  const region = deps.region ?? loadRegion(settings);
  const web = deps.web ?? networkWeb(settings, region);
  const now = () => deps.now?.() ?? new Date();
  const job: Job = w.job ?? { do: "full" };
  const live = begin("shopping", `Shopping: ${w.words}`.slice(0, 120), `/shopping/${w.id}`);
  const notes: string[] = [];
  const step = (s: string) => {
    updateWant(db, w.id, { step: s }, now());
    live.step(s);
  };
  const model = modelFor(db, settings, "shopping");
  const checkModel = modelFor(db, settings, "shopping-check");
  const record = (purpose: string) => (a: ModelAnswer<unknown>) =>
    recordCall(db, `shopping-${purpose}:v${SHOPPING_VERSION}`, a);
  // the run's searches: 32 at most, one at a time, two seconds apart; null once spent
  let left = SEARCHES;
  let last = 0;
  const search = async (q: string): Promise<Hit[] | null> => {
    if (left <= 0) return null;
    left--;
    const wait = last + (deps.gapMs ?? GAP_MS) - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    try {
      return await web.search(q);
    } finally {
      last = Date.now();
    }
  };
  const textPrice = async (text: string, wanted: Wanted) => {
    const a = await askTextPrice(settings.models, model, text, wanted, region.currency);
    record("read")(a);
    return a.ok ? a.value : null;
  };
  const fail = (why: string) => {
    updateWant(db, w.id, { state: "failed", step: "", job: null, error: why }, now());
    live.end("failed", why);
  };
  try {
    let need = w.need;
    if (job.do === "full") {
      // Understanding: once; Run again keeps the need card, so my answers keep their meaning
      if (!need) {
        step("Understanding");
        const drafts = deps.drafts ?? draftsDir();
        const list = loadCategories(drafts);
        const got = await understand(
          w,
          { models: settings.models, model, record: record("understand") },
          { list, save: (d) => saveDraft(d, list, drafts) },
          region.currency,
          groupsOf(region, loadHosts(region)),
        );
        if (!got.ok) return fail(words(got.why));
        need = got.need;
        updateWant(db, w.id, { need }, now());
      }
      const before = new Map(productsOf(db, w.id).map((p) => [p.key, p]));
      const prices = new Map(
        [...before.values()].map((p) => [p.key, rankingPrice(priceOf(p, offersOf(db, p.id), placeOf(region)))]),
      );
      // one product named: its offers first, then what compares with it
      const pinned =
        need.mode === "one" ? await pinNamed(db, settings, w, need, region, web, search, textPrice, step, now) : null;
      // a brand named: its store and up to four of its pieces, saved before the review search
      const brand =
        need.mode === "compare" && need.brand
          ? await brandPieces(db, settings, w, need, region, web, search, step, notes, now)
          : null;
      const composed = await compareAndCompose(
        db,
        settings,
        w,
        need,
        region,
        web,
        search,
        { model, checkModel, record },
        step,
        notes,
        now,
        brand,
      );
      if (!composed.ok) return fail(composed.why);
      // the run's changes: products added and dropped
      const after = productsOf(db, w.id);
      // a first run adds everything: only a run again has changes to tell
      for (const p of before.size ? after : [])
        if (!before.has(p.key)) addLog(db, w.id, { kind: "change", text: `${p.name} added` }, now());
      for (const p of before.values())
        if (!after.some((x) => x.key === p.key && x.out !== DROPPED))
          addLog(db, w.id, { kind: "change", text: `${p.name} dropped: ${DROPPED}` }, now());
      // Finding offers: every finalist up to the list's twelve, the labelled first and then by place, so the price bands,
      // Premium, Best cheap and Best value (which need a price) can be named by the rerank after; the run's searches
      // decide how far it reaches, and a store left when they run out keeps its search link (the alternatives, in one
      // mode)
      const finalists = productsOf(db, w.id)
        .filter((p) => p.place !== null && p.id !== pinned?.id)
        .sort((a, b) => Number(b.labels.length > 0) - Number(a.labels.length > 0) || (a.place ?? 0) - (b.place ?? 0));
      const picked = finalists.slice(0, LIST);
      await brandLookups(db, settings, w, need, picked, region, web, step, notes, now);
      const reach = await offersFor(db, settings, w, need, picked, region, web, search, textPrice, step, now);
      if (pinned) for (const k of Object.keys(reach) as (keyof typeof reach)[]) reach[k] += pinned.reach[k];
      const pages = getWant(db, w.id)?.result?.pages ?? 0;
      const compared = finalists.length + (pinned ? 1 : 0);
      addLog(
        db,
        w.id,
        {
          kind: "run",
          text: `Compared ${compared} ${compared === 1 ? "product" : "products"} from ${pages} ${pages === 1 ? "page" : "pages"}; ${reach.read} ${reach.read === 1 ? "offer" : "offers"} read, ${reach.links + reach.unsearched} ${reach.links + reach.unsearched === 1 ? "link" : "links"}, ${reach.blocked} blocked`,
        },
        now(),
      );
      rerank(db, w.id, placeOf(region), now());
      for (const p of productsOf(db, w.id)) {
        const was = prices.get(p.key);
        const is = rankingPrice(priceOf(p, offersOf(db, p.id), placeOf(region)));
        if (was != null && is !== null && was !== is)
          addLog(
            db,
            w.id,
            {
              kind: "change",
              text: `${p.name}: ${formatMoney(was, region.currency)} → ${formatMoney(is, region.currency)}`,
            },
            now(),
          );
      }
    } else {
      if (!need) return fail("it hasn't run yet: Run again first");
      const picked = productsOf(db, w.id).filter((p) => job.do === "offers" && job.products.includes(p.id));
      const reach = await offersFor(db, settings, w, need, picked, region, web, search, textPrice, step, now);
      rerank(db, w.id, placeOf(region), now());
      addLog(
        db,
        w.id,
        {
          kind: "run",
          text: `Found offers for ${picked.length}: ${reach.read} read, ${reach.links + reach.unsearched} links`,
        },
        now(),
      );
    }
    // what the run couldn't do, and the searches it used, kept with the last good result
    const result = getWant(db, w.id)?.result;
    if (result)
      updateWant(
        db,
        w.id,
        { result: { ...result, notes: [...new Set([...result.notes, ...notes])], searches: SEARCHES - left } },
        now(),
      );
    updateWant(db, w.id, { state: "done", step: "", job: null, error: "", ran: now().toISOString() }, now());
    live.end("done");
  } catch (e) {
    fail(`the run stopped: ${plainWords(e instanceof Error ? e.message : String(e))}`);
  }
}

// one mode: the named product pinned (its name searched; its maker codes from the first store page read), its offers
// found before any review is read
async function pinNamed(
  db: DatabaseSync,
  settings: Settings,
  w: WantRow,
  need: Need,
  region: Region,
  web: RunWeb,
  search: (q: string) => Promise<Hit[] | null>,
  textPrice: (text: string, w: Wanted) => Promise<TextPrice | null>,
  step: (s: string) => void,
  now: () => Date,
) {
  const brand = need.product.split(/\s+/)[0] ?? "";
  const id = saveProduct(
    db,
    w.id,
    {
      key: keyOf(brand, need.product),
      name: need.product,
      brand,
      models: [],
      facts: {},
      words: { why: [], tradeoff: null, notFor: null, pros: [], cons: [], skip: [] },
      usual: null,
      evidence: { sources: 0, a: 0, b: 0, newest: null, thin: true, old: false, refs: [] },
    },
    now(),
  );
  if (!id) return null;
  setRank(db, id, { score: null, place: 1, labels: [], out: "", flags: [], band: null, bandBy: null });
  const p = productsOf(db, w.id).find((x) => x.id === id);
  const reach = p ? await offersFor(db, settings, w, need, [p], region, web, search, textPrice, step, now) : NO_REACH;
  return { id, reach };
}

// a kind no tester or editor covers: what the run found and what to try, in code's words (the kind's name in its place)
export const emptyWords = (need: Pick<Need, "name">): string =>
  `No tester or editor kestrel trusts covers this kind of product yet, so there is no list. Try a brand I like, as "<a brand> ${need.name.toLowerCase()}": kestrel then reads its own store. Or a wider kind of product. Or Ask below, which can search the web.`;
const PINNED = { score: null, place: 0, labels: [], out: "", flags: [], band: null, bandBy: null };
const GONE = { score: null, place: null, labels: [], out: DROPPED, flags: [], band: null, bandBy: null };
type BrandPart = { ids: string[]; result: BrandResult };

// Searching, Reading reviews, Comparing, Writing, Checking: the products saved with my marks kept, the result kept. A
// compare want fails, keeping the last good list, only for a fault of the tool: the searches found nothing, or no page
// could be read. One that read pages and found no product a tester or a listed editor gave (and, in brand mode, no
// piece) ends with its words for what to try. In brand mode the brand's own products (its pieces, and any a roundup
// gave) are pinned first and left out of the ranking: the other brands are ranked in bands around their prices
async function compareAndCompose(
  db: DatabaseSync,
  settings: Settings,
  w: WantRow,
  need: Need,
  region: Region,
  web: RunWeb,
  search: (q: string) => Promise<Hit[] | null>,
  ask: { model: string; checkModel: string; record: (purpose: string) => (a: ModelAnswer<unknown>) => void },
  step: (s: string) => void,
  notes: string[],
  now: () => Date,
  brand: BrandPart | null = null,
): Promise<{ ok: true } | { ok: false; why: string }> {
  const hosts = loadHosts(region);
  const named = need.mode === "one" ? [{ name: need.product }] : [];
  const ctx = withWords(scrubContext(w, need, named), [need.name, ...(need.words ?? [])]);
  const queries =
    need.mode === "one"
      ? [`"${need.product}" review`, `"${need.product}" vs`, `${need.product} review ${region.searchWords}`]
          .map((q) => scrubQuery(q, ctx))
          .filter((q): q is string => Boolean(q))
      : planSearches(need, region, hosts, ctx, now().getUTCFullYear());
  const reviews = await gatherReviews(
    queries,
    hosts,
    { search: async (q) => (await search(q)) ?? [], read: (url) => web.page(url), onStep: step },
    need.mode === "one" ? 3 : REVIEW_PAGES,
  );
  if (need.mode !== "one" && !reviews.hits.length)
    return { ok: false, why: "the searches found nothing: Run again later" };
  // each page through the model, then the code's checks
  const found: Found[] = [];
  const sources: Source[] = [];
  const refused: string[] = [];
  let read = 0; // the pages the model read
  let missed = ""; // why the last page that couldn't be read couldn't
  for (const [i, page] of reviews.pages.entries()) {
    step(`Reading reviews (${i + 1} of ${reviews.pages.length})`);
    const ref = `s${sources.length + 1}`;
    const got = await readReviewPage(
      page,
      need,
      { models: settings.models, model: ask.model, record: ask.record("read") },
      region.currency,
      ref,
      bareCurrency(page.url, region),
    );
    if (!got.ok) {
      missed = got.why;
      notes.push(
        got.why === "out-of-room"
          ? `the reader ran out of room on ${hostOf(page.url)}`
          : `${hostOf(page.url)} couldn't be read`,
      );
      continue;
    }
    read++;
    const tier = tierOf(hosts, page.url, got.method);
    if (tier === "never") continue;
    refused.push(...got.refused);
    sources.push({
      ref,
      host: hostOf(page.url),
      url: page.url,
      title: page.title,
      tier,
      date: got.method.date,
      read: "page",
      family: hostEntry(hosts, page.url)?.family ?? hostOf(page.url),
    });
    found.push(...got.products);
  }
  // no page could be read (the model down, every page failing): the tool's fault, never the kind's
  if (need.mode !== "one" && !read)
    return {
      ok: false,
      why: reviews.pages.length && missed ? words(missed) : "no review page could be read: Run again later",
    };
  const snippets: SourceRef[] = reviews.snippets.map((s, i) => ({ ...s, ref: `s${sources.length + i + 1}` }));
  const sourceRefs = [...sources.map(({ family: _f, ...s }) => s), ...snippets];
  step("Comparing");
  // a compare want's list is tested, or editors' picks where fewer than three products came from testers; one mode keeps
  // v1.2's merge, as its alternatives still need a source that tests
  const { basis, merged } =
    need.mode === "one"
      ? { basis: "tested" as const, merged: mergeFound(found, sources, need, region, now()) }
      : mergeForList(found, sources, need, region, now());
  const pieces = productsOf(db, w.id).filter((p) => brand?.ids.includes(p.id));
  // the new end: pages read, and no product from a tester or a listed editor (nor a piece of the brand). The products
  // of an earlier run stay with my marks and their history, out of the ranking
  if (need.mode !== "one" && !merged.length && !pieces.length) {
    for (const p of productsOf(db, w.id)) setRank(db, p.id, GONE);
    const result: Kept = {
      assumptions: [],
      changeIf: [],
      conflicts: [],
      before: beforeYouBuy(need, region),
      checked: false,
      notes,
      searches: 0,
      pages: sources.length,
      basis,
      ...(brand ? { brand: brand.result } : {}),
      empty: emptyWords(need),
      sources: sourceRefs,
    };
    updateWant(db, w.id, { result }, now());
    return { ok: true };
  }
  // brand mode: the brand's own products from the roundups are pinned with its pieces, left out of the ranking; their
  // prices are the bands' middle, and they take their places from the list's twelve
  const brandName = need.mode === "compare" ? (need.brand ?? "") : "";
  const ofBrand = merged.filter((m) => brandName && isBrand(m.brand, brandName));
  // one mode keeps the named product and three alternatives at most
  const kept = need.mode === "one" ? keepOne(merged, need.product) : merged.filter((m) => !ofBrand.includes(m));
  const pinnedKeys = new Set([...pieces.map((p) => p.key), ...ofBrand.map((m) => m.key)]);
  const middle = {
    region: [
      ...pieces.flatMap((p) => rankingPrice(priceOf(p, offersOf(db, p.id), placeOf(region))) ?? []),
      ...ofBrand.flatMap((m) => m.usual ?? []),
    ],
    list: ofBrand.flatMap((m) =>
      m.evidence.list && m.evidence.list.currency !== region.currency
        ? [{ price: m.evidence.list.price, currency: m.evidence.list.currency }]
        : [],
    ),
  };
  const budget = budgetOf(w);
  const composed = await composeList(
    {
      seed: w.id,
      need,
      answers: w.answers,
      budget,
      merged: kept,
      price: (m) => m.usual,
      other: (m) =>
        m.evidence.list && m.evidence.list.currency !== region.currency
          ? { price: m.evidence.list.price, currency: m.evidence.list.currency }
          : null,
      basis,
      ...(pinnedKeys.size ? { middle, list: LIST - pinnedKeys.size } : {}),
    },
    { models: settings.models, model: ask.model, checkModel: ask.checkModel, record: (p, a) => ask.record(p)(a), step },
  );
  notes.push(...composed.notes);
  // what the checks kept out, said once each: a value off its criterion, the reasons lost on the way
  if (refused.length)
    notes.push(
      `${refused.length} ${refused.length === 1 ? "value" : "values"} left out for not measuring ${refused.length === 1 ? "its criterion" : "their criteria"} (${refused[0]})`,
    );
  if (composed.lost) addLog(db, w.id, { kind: "run", text: composed.lost }, now());
  // saved together: a failure before here keeps the last good run's products and result
  const ids = new Map<string, string>();
  for (const m of kept) {
    const id = saveProduct(db, w.id, m, now());
    if (id) ids.set(m.key, id);
  }
  for (const r of composed.ranked) {
    const id = ids.get(r.id);
    if (id) setRank(db, id, r);
  }
  for (const [key, words] of composed.words) {
    const id = ids.get(key);
    if (id) setWords(db, id, words);
  }
  // the brand's products a roundup gave, pinned with its pieces; one that is a piece read on its store stays one (its
  // store's row is its offer), and each says why in its sources' own words
  const pinnedIds = new Set(pieces.map((p) => p.id));
  for (const m of ofBrand) {
    const piece = pieces.find((p) => p.key === m.key);
    const id = saveProduct(db, w.id, piece ? { ...m, evidence: { ...m.evidence, from: "store" } } : m, now());
    if (!id) continue;
    pinnedIds.add(id);
    setRank(db, id, PINNED);
    setWords(db, id, { ...m.words, why: sourcesWhy(m, need, weightsFor(need, w.answers)) });
  }
  // a product found before and not now stays, with my marks and its history, out of the ranking; a want that names one
  // product keeps it first, and a brand want its pieces
  const lead = need.mode === "one" ? namedProduct(productsOf(db, w.id), need.product) : undefined;
  for (const p of productsOf(db, w.id)) {
    if (p.id === lead?.id) setRank(db, p.id, { ...p, place: 0, out: "" });
    else if (pinnedIds.has(p.id)) setRank(db, p.id, PINNED);
    else if (![...ids.values()].includes(p.id)) setRank(db, p.id, GONE);
  }
  const result: Kept = {
    assumptions: composed.assumptions,
    changeIf: composed.changeIf,
    conflicts: composed.conflicts,
    before: beforeYouBuy(need, region),
    checked: composed.checked,
    notes,
    searches: 0,
    pages: sources.length,
    basis,
    ...(brand ? { brand: brand.result } : {}),
    // the brand's pieces with nothing to compare them with: the page shows them alone, and says why
    ...(brand && !kept.length
      ? {
          empty: `No tester or editor kestrel trusts covers this kind of product yet, so only ${brand.result.name}'s own pieces are here.`,
        }
      : {}),
    sources: sourceRefs,
  };
  updateWant(db, w.id, { result }, now());
  return { ok: true };
}

// the words a page of the kind holds: the last word of each of the kind's names ("sweater" of "wool sweater")
const headsOf = (need: Need): string[] => [
  ...new Set(
    [need.name, ...(need.words ?? [])]
      .map((w) => (w.toLowerCase().trim().split(/\s+/).at(-1) ?? "").replace(/s$/, ""))
      .filter((w) => w.length > 2),
  ),
];
// a hit holds one of them as a word: each taken as written, so a word the model drafted with a bracket or a dot in it
// ("sweater (crew") matches only itself and never stops the run
const holdsHead = (h: Hit, heads: string[]): boolean => {
  let url = h.url;
  try {
    url = decodeURIComponent(h.url);
  } catch {
    // a broken escape: the address as it is written
  }
  const text = `${h.title} ${url}`.toLowerCase();
  const literal = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return heads.some((w) => new RegExp(`(?<![a-z])${literal(w)}(s|es)?(?![a-z])`).test(text));
};

// Finding the brand's store, Reading its pieces (brand mode): the region file's store, else the one Wikidata names
// (looked up with reading on); one search on it for the kind's words; up to four hits on its official set and region
// path whose title or address holds a word of the kind, each read whole (readBrandPage) and saved as a product with its
// store's offer, read, pinned first. A store that can't be read, or a brand nobody verifies, says why and reads nothing
async function brandPieces(
  db: DatabaseSync,
  settings: Settings,
  w: WantRow,
  need: Need,
  region: Region,
  web: RunWeb,
  search: (q: string) => Promise<Hit[] | null>,
  step: (s: string) => void,
  notes: string[],
  now: () => Date,
): Promise<BrandPart> {
  const name = need.brand ?? "";
  const read = shoppingOf(settings).read;
  step(`Finding ${name}'s store`);
  const look = web.lookup;
  const got = await brandSite(db, region, name, {
    now: now(),
    read,
    scrub: scrubContext(w, need),
    ...(look ? { look: (b: string) => look(b, need.storeGroups) } : {}),
  });
  if (got.failed) notes.push(`${name}'s own store couldn't be verified this time: ${got.failed}`);
  const site = got.site;
  const result = (pieces: number, why: string): BrandResult => ({
    name,
    store: site?.store ?? "",
    how: site && site.how !== "unknown" ? site.how : "none",
    pieces,
    why,
  });
  if (!read)
    return {
      ids: [],
      result: result(0, "kestrel doesn't read store pages here (shopping.read is off), so no piece is read"),
    };
  if (!site || site.how === "unknown" || !site.store)
    return {
      ids: [],
      result: result(
        0,
        got.failed
          ? `${name}'s own store couldn't be verified this time, so no store of it is read`
          : `Wikidata names no store of ${name}, so no store of it is read: its pieces are reached through the stores' search links`,
      ),
    };
  if (!site.readable || !web.brandPage)
    return { ids: [], result: result(0, `${name}'s store turns automated readers away: its front page is linked`) };
  step(`Reading ${name}'s pieces`);
  const ctx = withWords(scrubContext(w, need), [need.name, ...(need.words ?? [])]);
  const q = scrubQuery(`site:${storeHost(site)} ${need.searchWords || need.name.toLowerCase()}`, ctx);
  const hits = q ? ((await search(q)) ?? []) : [];
  const heads = headsOf(need);
  const urls = [...new Set(hits.filter((h) => onBrandStore(h.url, site) && holdsHead(h, heads)).map((h) => h.url))];
  const ids: string[] = [];
  let why = "";
  for (const url of urls.slice(0, 4)) {
    const page = await web.brandPage(url, name, site.domains);
    if (!page.ok) {
      why = page.read === "blocked" ? `${name}'s store turned the reader away: its front page is linked` : page.why;
      continue;
    }
    const p = page.piece;
    const full = withBrand(name, p.name);
    const id = saveProduct(
      db,
      w.id,
      {
        key: keyOf(name, full),
        name: full,
        brand: name,
        models: p.codes,
        facts: {},
        words: NO_WORDS,
        usual: null,
        evidence: { ...NO_EVIDENCE, thin: false, from: "store" },
      },
      now(),
    );
    if (!id) continue; // a piece I deleted is never brought back
    saveOffer(
      db,
      id,
      {
        store: hostOf(p.url),
        url: p.url,
        seller: "",
        condition: "new",
        price: p.price,
        regular: p.regular,
        shipping: null,
        currency: region.currency,
        stock: p.stock,
        pickup: null,
        validUntil: null,
        method: p.method,
        read: "ok",
        words: "",
        why: "",
        rating: p.rating,
        ratings: p.ratings,
        material: p.material,
      },
      now(),
    );
    setRank(db, id, PINNED);
    ids.push(id);
  }
  if (ids.length) return { ids, result: result(ids.length, "") };
  return {
    ids,
    result: result(
      0,
      urls.length
        ? why.startsWith(name)
          ? why
          : `${name}'s store gave no piece kestrel could read (${why})`
        : `a search found no page of ${name}'s pieces on its store`,
    ),
  };
}

// before the offers, in the full run only: the brands of the products picked for offers that neither the region file
// nor the answers kept know (or whose answer is 90 days old), eight a run at most, the labelled products first. One
// mode's first offers and Find offers use what is kept, and ask nothing
async function brandLookups(
  db: DatabaseSync,
  settings: Settings,
  w: WantRow,
  need: Need,
  picked: ProductRow[],
  region: Region,
  web: RunWeb,
  step: (s: string) => void,
  notes: string[],
  now: () => Date,
): Promise<void> {
  const look = web.lookup;
  if (!shoppingOf(settings).read || !look) return;
  const stale = (b: string) => {
    const k = keptSite(db, region, b);
    return !k?.checked || now().getTime() - Date.parse(k.checked) >= ASK_AGAIN_DAYS * 86_400_000;
  };
  const brands = [...new Set(picked.filter((p) => p.evidence.from !== "store").map((p) => p.brand.trim()))];
  const ask = brands.filter((b) => b && !listedSite(region, b) && stale(b)).slice(0, 8);
  const session = lookups(8);
  let failed = 0;
  for (const [i, b] of ask.entries()) {
    if (session.stopped) break;
    step(`Finding offers: the brands' own stores (${i + 1} of ${ask.length})`);
    const got = await brandSite(db, region, b, {
      now: now(),
      read: true,
      scrub: scrubContext(w, need, productsOf(db, w.id)),
      look: (n) => look(n, need.storeGroups),
      session,
    });
    if (got.failed) failed++;
  }
  if (failed)
    notes.push(
      `${failed} ${failed === 1 ? "brand's own store" : "brands' own stores"} couldn't be verified this time: their search links stay`,
    );
}

// the named product and the three it is most compared with
function keepOne(merged: Merged[], product: string): Merged[] {
  const name = product.toLowerCase().replace(/[^a-z0-9]/g, "");
  const mine = merged.find((m) =>
    m.name
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .includes(name),
  );
  const rest = merged.filter((m) => m !== mine).slice(0, 3);
  return mine ? [mine, ...rest] : rest;
}

async function offersFor(
  db: DatabaseSync,
  settings: Settings,
  w: WantRow,
  need: Need,
  products: ProductRow[],
  region: Region,
  web: RunWeb,
  search: (q: string) => Promise<Hit[] | null>,
  textPrice: (text: string, w: Wanted) => Promise<TextPrice | null>,
  step: (s: string) => void,
  now: () => Date,
) {
  // a brand's piece read on its own store has its offer there: its row
  const left = products.filter((p) => p.evidence.from !== "store");
  if (!left.length) return { ...NO_REACH };
  step(`Finding offers (${left.length} ${left.length === 1 ? "product" : "products"})`);
  // the blocked store's second read, in the agent's Chrome (v1.4): a few, one tab at a time, never a hand-off
  const browser = web.browser;
  return findOffers(db, left, need, {
    region,
    read: shoppingOf(settings).read,
    search,
    readPage: (url, wanted, store) => web.store(url, wanted, store, textPrice),
    ...(browser
      ? {
          browser: (url: string, wanted: Wanted, store: ShopStore) => browser(url, wanted, store, textPrice),
          browserUp: () => browserUp(),
        }
      : {}),
    site: (brand) => knownSite(db, region, brand),
    scrub: scrubContext(w, need, productsOf(db, w.id)),
    now,
    step,
  });
}

// ── The scheduler's hook ─────────────────────────────────────────────────────────────────────────────────────────

let checking = false; // one round of price checks at a time

// the tick's Shopping hook: it returns at once. It starts a want a restart left queued (unless an application has the
// model) and the due price checks, in the background, and says what it started
export function shoppingTick(
  db: DatabaseSync,
  settings: Settings,
  now: Date,
  applying: boolean,
  deps: RunDeps & { ping?: (a: Alert) => Promise<{ sent: boolean; why: string }> } = {},
): string | null {
  const did: string[] = [];
  if (!applying && startNext(db, settings, deps)) did.push("run");
  const due = watched(db).some((p) => p.watch && (isDue(p.watch, now) || Date.parse(p.watch.until) <= now.getTime()));
  if (due && !checking) {
    checking = true;
    const region = deps.region ?? loadRegion(settings);
    const web = deps.web ?? networkWeb(settings, region);
    void checkWatches(db, {
      region,
      read: shoppingOf(settings).read,
      readPage: (url, wanted, store) => web.store(url, wanted, store, async () => null),
      ping: deps.ping ?? ((a) => sendAlert(settings, a)),
      page: settings.alerts?.page ?? "",
      now: () => deps.now?.() ?? new Date(),
    })
      .catch((e) =>
        console.error(`Shopping's price checks failed: ${plainWords(e instanceof Error ? e.message : String(e))}`),
      )
      .finally(() => {
        checking = false;
      });
    did.push("watch");
  }
  return did.length ? did.join("+") : null;
}
// the checks in flight, for the tests
export const checked = async (): Promise<void> => {
  while (checking) await new Promise((r) => setTimeout(r, 5));
};
