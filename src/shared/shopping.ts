// Shopping as the pages and the server share it (v1.2): a want, its need card, its compared products with their
// offers, verdicts and evidence, its sources and log. These shapes are the contract: the engine fills them, the pages
// draw them. Money is in cents. Nothing from Node and no zod: the web imports it.
import { type Field, formatMoney, type KindFilter, type KindSort, type ListKind, type Row } from "./kinds.ts";

export type WantState = "queued" | "running" | "done" | "failed";
export type Mark = "open" | "bought" | "passed";

// ── The need card: what Understand made of my words, with its category's criteria taken along ──────────────────

export type CriterionType = "number" | "score" | "bool" | "enum";
// a score is a source's own scale, and a measured number a lab's own test: both compare within one source only. An
// unmarked number is a stated spec that sources share
export type Criterion = {
  key: string;
  label: string;
  type: CriterionType;
  unit?: string;
  better: "higher" | "lower";
  weight: number;
  how?: string;
  measured?: boolean;
  options?: string[];
  range?: [number, number]; // a sane value, in its unit: one outside is refused (a weight of 4.65 g)
  names?: string[]; // words that say what it measures; a value whose quote, line or table head says none is refused
  yes?: string[]; // for a yes-or-no: words a yes must hold in its own quote ("water resistant" is no "waterproof")
};
// a must-have: on a criterion when one fits (a bool to be true, a number within min and max, an enum to be one value)
export type Hard = { criterion: string; says: string; min?: number; max?: number; is?: boolean | string };
// an option's effect: the weights it names replace those criteria's (then all are scaled back to 100), and its
// must-haves join the want's
export type Option = { label: string; weights: Record<string, number>; hard?: Hard[] };
export type Question = { key: string; q: string; options: Option[]; default: number };
export type Need = {
  mode: "compare" | "one";
  category: string;
  name: string; // the category's name ("Robot vacuum")
  draft: boolean; // a category Understand drafted
  words?: string[]; // the words that name the kind ("robot vacuum", "robovac")
  product: string; // the product my words name, in one mode
  // the brand my words name when they name no single model ("Fen wool sweater": Fen), "" when none (v1.3); a need card
  // kept from before has none, and runs as a compare want
  brand?: string;
  use: string; // a key of uses, or ""
  hard: Hard[];
  implied: string[];
  questions: Question[];
  criteria: Criterion[];
  uses: Record<string, Record<string, number>>;
  searchWords: string;
  tags: string[];
  traps: string[];
  sources: string[];
  brands?: string[]; // the makers this kind is sold under: a name a page gives without its brand takes one from here
  storeGroups: string[];
  refreshMonths: number;
};

// ── A product, its facts and words ────────────────────────────────────────────────────────────────────────────────

// a value, from one source (ref: a source's ref, "s2"), with the page's exact words; unsure when its quote isn't in
// the product's own part of the page (shown with a "?", never ranked); others: other sources' values, as notes
export type FactValue = number | string | boolean;
export type Fact = {
  v: FactValue;
  unit?: string;
  ref: string;
  quote: string;
  unsure?: boolean;
  others?: { v: FactValue; unit?: string; ref: string; quote: string }[];
};
// a checked sentence and the sources it rests on
export type Said = { text: string; refs: string[] };
export type ProductWords = {
  why: Said[];
  tradeoff: Said | null;
  notFor: Said | null;
  pros: Said[];
  cons: Said[];
  skip: Said[];
};
export type Evidence = {
  sources: number; // independent sources (a family counts once)
  a: number; // tier A among them
  b: number;
  e?: number; // editors' roundups among them (v1.3)
  picks?: number; // the independent families among its A, B and E sources: how many picked it
  from?: "store"; // a brand's piece read from its own store, not from a review (v1.3)
  newest: string | null; // the newest source's date (YYYY-MM)
  thin: boolean; // one independent source only
  old: boolean; // every source older than 12 months or the category's refresh
  refs: string[];
  // a list price a testing source states, in the currency its page writes (a US review's in US dollars), with its words
  list?: { price: number; currency: string; ref: string; quote: string };
};
// what a list rests on (v1.3): sources that test, or editors' picks where fewer than three products came from testers
export type Basis = "tested" | "editors";
// the cheap band and its label keep the key "budget", so the labels kept before v1.3 still read; "Best cheap" is the
// word on screen. Every label's word lives here: the ranking takes it from this map
export type LabelKey = "overall" | "value" | "budget" | "premium" | "for";
export type Label = { key: LabelKey; text: string };
export const LABEL_WORDS: Record<Exclude<LabelKey, "for">, string> = {
  overall: "Best overall",
  value: "Best value",
  budget: "Best cheap",
  premium: "Premium",
};
// where a product's price sits for its kind, against the list's middle price: cheap ("budget"), mid or premium; and
// by which price it was placed, the region's or a review's list price
export type Band = "budget" | "mid" | "premium";
export type BandBy = "region" | "list";

// ── Offers, the deal and the watch ────────────────────────────────────────────────────────────────────────────────

export type Condition = "new" | "open-box" | "refurbished" | "used" | "marketplace";
export type Stock = "in" | "out" | "preorder" | "unknown";
// how a price was read: the store page's own data first; text is the page's words, read by the model and checked
export type Method = "shopify" | "jsonld" | "meta" | "microdata" | "text" | "link" | "";
// ok: read; blocked: the store turned the reader away; unreadable: no price on the page; link: a store kestrel only
// links to; mismatch: the page is another product; unsearched: the run's searches ran out before this store
export type ReadState = "ok" | "blocked" | "unreadable" | "link" | "mismatch" | "unsearched";
export const DATA_METHODS: Method[] = ["shopify", "jsonld", "meta", "microdata"];

export type OfferView = {
  id: string;
  product: string;
  store: string; // the store's domain
  storeName: string;
  url: string;
  seller: string;
  condition: Condition;
  price: number | null;
  regular: number | null;
  shipping: number | null;
  total: number | null; // price plus shipping when known
  currency: string;
  stock: Stock;
  pickup: boolean | null;
  validUntil: string | null;
  method: Method;
  read: ReadState;
  words: string; // a text price: the page's exact words
  why: string; // a row that isn't read: why, in words
  seen: string;
  best: boolean; // the lowest verified total, new, sold by the store, in stock online
  // what the store page's data says beside the price (v1.3): shown, never ranked (a store's own reviews are a signal)
  rating: number | null; // the buyers' rating, out of 5
  ratings: number | null; // how many rated
  material: string;
};

export type VerdictWord = "history" | "inflated" | "new-low" | "good" | "high" | "typical";
export const VERDICT_WORDS: Record<VerdictWord, string> = {
  history: "Not enough history",
  inflated: "Inflated discount",
  "new-low": "New low",
  good: "Good price",
  high: "High",
  typical: "Typical",
};
export type Verdict = {
  word: VerdictWord;
  line: string; // facts and the judgement, from code's templates
  policies: string; // who matches the price, who refunds a drop
  links: { label: string; url: string }[]; // outside price histories
};

export type Watch = {
  until: string; // ISO: the watch ends then, with one line in the log
  everyHours: 4 | 12 | 24;
  stock: boolean; // a return to stock pings
  began: string;
  last: string | null; // the last check
  low: number | null; // the lowest best total since the watch began (cents)
  pinged: number | null; // the total the last target ping named; null while above the target
  wasOut: boolean; // out of stock at the last check
};

// ── The views ──────────────────────────────────────────────────────────────────────────────────────────────────────

export type ProductView = {
  id: string;
  want: string;
  key: string;
  name: string;
  brand: string;
  models: string[]; // every code it is sold under, the region's first
  facts: Record<string, Fact>;
  labels: Label[];
  score: number | null; // 0 to 100
  place: number | null; // its place among the finalists, 1 first; null when also considered
  out: string; // why it is only also considered; "" for a finalist
  flags: string[]; // must-haves its sources don't say (an unknown is never a pass)
  words: ProductWords;
  usual: number | null; // a usual price a source states
  evidence: Evidence;
  starred: boolean;
  status: Mark;
  target: number | null;
  watch: Watch | null;
  found: string;
  updated: string;
  // what it ranks on, in the region's currency: the best verified total in stock (offer); else the lowest price read on a
  // store's page that isn't shown in stock (stock: the price level, for value); else a list price a source states
  // (usual); else a price a search result shows for a store's page (snippet)
  price: number | null;
  priceFrom: "offer" | "stock" | "usual" | "snippet" | null;
  priceNote: string; // where a price that isn't the best offer comes from, in words ("" when the best offer shows it)
  band: Band | null; // where its price sits for the kind: cheap ("budget"), mid or premium; null with no band
  bandBy: BandBy | null; // the price that placed it: the region's, or a review's list price
  bandNote: string; // code's words when a list price placed it ("Placed by its US list price: US$449 in …"), else ""
  best: OfferView | null;
  verdict: Verdict | null;
  offers: OfferView[]; // read prices first (by total), then the rest
  reach: { read: number; links: number; blocked: number; text: number };
  budget: "yes" | "no" | "unknown" | null; // within the budget; null when none is set
};

export type SourceRef = {
  ref: string; // "s1"
  host: string;
  url: string;
  title: string;
  tier: "A" | "B" | "E" | "C"; // E: an editors' roundup from a host the source file lists
  date: string | null;
  read: "page" | "snippet";
};
export type LogLine = { at: string; kind: "run" | "change" | "ping" | "watch"; text: string; product?: string };
export type WantResult = {
  assumptions: Said[];
  changeIf: Said[];
  conflicts: Said[];
  before: string[]; // the "before you buy" checks
  checked: boolean; // the second check ran
  notes: string[]; // what the run couldn't do (a reader out of room, a store left unsearched)
  searches: number;
  pages: number;
  basis?: Basis; // what the list rests on (v1.3); a result kept before has none and reads as tested
  brand?: BrandResult; // a brand want's store and what reading it gave (v1.3)
  // a run that found no list, or nothing to compare the brand's pieces with: what it found and what to try, in code's
  // words ("" or none otherwise)
  empty?: string;
};

// a brand want's store (v1.3): the brand as my words name it, its store's front page, how kestrel trusts it (the region
// file lists it, or Wikidata names it; none: neither, and no store of it is read), its pieces read there, and why none
// was when none was
export type BrandResult = {
  name: string;
  store: string;
  how: "region" | "wikidata" | "none";
  pieces: number;
  why: string;
};

export type WantSummary = {
  id: string;
  words: string;
  state: WantState;
  step: string;
  status: Mark;
  starred: boolean;
  category: string;
  categoryName: string;
  created: string;
  updated: string;
  ran: string | null;
  error: string;
  budgetSet: boolean; // a budget counts: set, or stated in my words
  currency: string;
  best: { product: string; name: string; price: number | null; store: string; verdict: VerdictWord | null } | null;
  picks: { label: string; name: string }[];
  compared: number;
  storesRead: number;
  blocked: number;
  links: number;
};

export type WantView = WantSummary & {
  budget: number | null; // whole units of the currency
  budgetWords: number | null; // with none set, the budget my words state ("under $500"), which the ranking uses
  note: string;
  need: Need | null;
  kind: ListKind; // the compared list's kind: its fields are this want's criteria
  // picked: my answer (null takes the default); changes: an answer moves the top pick (true before there is a list)
  questions: (Question & { picked: number | null; changes: boolean })[];
  products: ProductView[]; // the finalists, in place order
  also: ProductView[]; // also considered, each with its reason
  deleted: { id: string; name: string; at: string }[];
  sources: SourceRef[];
  log: LogLine[];
  result: WantResult | null;
  rule: string; // how it ranks, printed on the page
  read: boolean; // kestrel reads store pages itself (shopping.read)
  // what the prices let the list say: prices too close for a band, too few priced alike, list prices placing some
  // products; "" when there is nothing to say
  pricing: string;
  basis: Basis; // what the list rests on: sources that test, or editors' picks
  brand: BrandResult | null; // a brand want's store and what reading it gave
};

// ── The want's sections ────────────────────────────────────────────────────────────────────────────────────────────

export type SectionKey = "brand" | "overall" | "premium" | "value" | "cheap" | "rest";
export type Section = { key: SectionKey; title: string; hint: string; products: ProductView[] };
type Labelled = Exclude<SectionKey, "rest" | "brand">;

const SECTION_LABEL: Record<Labelled, Exclude<LabelKey, "for">> = {
  overall: "overall",
  premium: "premium",
  value: "value",
  cheap: "budget",
};
const SECTION_HINT: Record<Basis, Record<Exclude<SectionKey, "brand">, string>> = {
  tested: {
    overall: "The top score on what matters for this kind, with my answers.",
    premium: "A third or more above the list's middle price, the best of them first.",
    value: "The most score per dollar near the top, above the cheap band.",
    cheap: "A quarter or more under the list's middle price, the best of them first.",
    rest: "The other finalists, by score: mid-priced, unpriced, best for a need.",
  },
  editors: {
    overall: "The most picks among the editors kestrel trusts: two at least, and more than any other.",
    premium: "A third or more above the list's middle price, the most picked first.",
    value: "",
    cheap: "A quarter or more under the list's middle price, the most picked first.",
    rest: "The other picks, by how many editors picked them: mid-priced or unpriced.",
  },
};
// what a section's pick is called when an earlier section's card holds its label
const PICK: Record<Labelled, string> = {
  overall: "the best overall",
  premium: "the premium pick",
  value: "the best value",
  cheap: "the best cheap one",
};

// a compare want's page in sections (one mode keeps its picks): each finalist goes to the first section that takes it,
// in place order within it. In brand mode the brand's own pieces first, in a section named after it, which stays even
// with none in it, its hint saying why: the products the domain pinned at place 0, every product of the named brand as
// its letters fold there (an official "The" or company word aside), so the page never judges a brand by other rules
// (on a compare want only those sit at place 0; the ranking's places start at 1). Best overall; Premium (its label,
// then the rest of the premium band); Best value; Best cheap (its label, then the rest of the cheap band); then the
// rest of the list. Any other section with nothing in it stays out. A label held by a product from an earlier section
// shows as that card's chip, and the later section's hint says so ("The best overall is also the best cheap one").
// With no best overall no label was earned, and the first section after the brand's says why. In brand mode the bands
// sit around the brand's own prices: the band sections say "cheaper than" and "dearer than" the brand when the brand's
// prices placed every product in them
export function sectionsOf(view: Pick<WantView, "products"> & Partial<Pick<WantView, "basis" | "brand">>): Section[] {
  const basis = view.basis ?? "tested";
  const brand = view.brand ?? null;
  const finalists = view.products;
  const where = new Map<string, SectionKey>();
  const take = (key: SectionKey, list: ProductView[]): ProductView[] => {
    const out: ProductView[] = [];
    for (const p of list)
      if (!where.has(p.id)) {
        where.set(p.id, key);
        out.push(p);
      }
    return out;
  };
  const labelled = (key: LabelKey) => finalists.filter((p) => p.labels.some((l) => l.key === key));
  const banded = (band: Band) => finalists.filter((p) => p.band === band);
  const pieces = brand ? finalists.filter((p) => p.place === 0) : [];
  const groups: [SectionKey, ProductView[]][] = [];
  if (brand) groups.push(["brand", take("brand", pieces)]);
  groups.push(["overall", take("overall", labelled("overall"))]);
  groups.push(["premium", take("premium", [...labelled("premium"), ...banded("premium")])]);
  groups.push(["value", take("value", labelled("value"))]);
  groups.push(["cheap", take("cheap", [...labelled("budget"), ...banded("budget")])]);
  groups.push(["rest", take("rest", finalists)]);
  const cap = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;
  const unlabelled = finalists.length > pieces.length && !labelled("overall").length;
  // the brand's own prices placed the band: its pieces have a price, and every banded product in it was placed by one
  const priced = pieces.some((p) => p.price !== null && p.priceFrom !== "snippet");
  const aroundBrand = (list: ProductView[]) =>
    Boolean(brand) && priced && list.every((p) => p.band === null || p.bandBy === "region");
  const shown = groups.filter(([key, products]) => products.length > 0 || key === "brand");
  return shown.map(([key, products], i) => {
    if (key === "brand" && brand) return { key, title: brand.name, hint: brandHint(brand, products), products };
    const lead = shown.findIndex(([k]) => k !== "brand") === i;
    // the section's label on a card an earlier section holds, by that section's own pick
    const holder = key === "rest" || key === "brand" ? undefined : labelled(SECTION_LABEL[key])[0];
    const elsewhere = holder ? where.get(holder.id) : undefined;
    const also =
      key !== "rest" &&
      key !== "brand" &&
      holder &&
      elsewhere &&
      elsewhere !== key &&
      elsewhere !== "rest" &&
      elsewhere !== "brand" &&
      holder.labels.some((l) => l.key === SECTION_LABEL[elsewhere])
        ? `${cap(PICK[elsewhere])} is also ${PICK[key]}. `
        : "";
    const none =
      unlabelled && lead
        ? basis === "editors"
          ? "No product earned a label: none was picked by two editors and more than the others. "
          : "No product earned a label: the sources measured too little of what matters. "
        : "";
    const around =
      brand && (key === "premium" || key === "cheap") && aroundBrand(products)
        ? key === "premium"
          ? `Dearer than ${brand.name}'s pieces by a third or more, the ${basis === "editors" ? "most picked" : "best of them"} first.`
          : `Cheaper than ${brand.name}'s pieces by a quarter or more, the ${basis === "editors" ? "most picked" : "best of them"} first.`
        : "";
    const title = key === "rest" ? "The rest of the list" : LABEL_WORDS[SECTION_LABEL[key as Labelled]];
    return {
      key,
      title,
      hint: `${none}${also}${around || SECTION_HINT[basis][key as Exclude<SectionKey, "brand">]}`,
      products,
    };
  });
}

// the brand's section's hint: where its pieces come from, or why its store gave none
function brandHint(brand: BrandResult, pieces: ProductView[]): string {
  const read = pieces.filter((p) => p.evidence.from === "store").length;
  const picked = pieces.length - read;
  if (read)
    return `${brand.name}'s own pieces, read on its store${picked ? ", then those the roundups picked" : ""}; the other brands follow, cheaper and dearer.`;
  return `${picked ? `${brand.name}'s pieces the roundups picked. ` : ""}${brand.why ? `${brand.why.charAt(0).toUpperCase()}${brand.why.slice(1)}.` : ""}`.trim();
}

export type WatchedView = {
  product: string;
  want: string;
  name: string;
  price: number | null;
  target: number | null;
  until: string;
  verdict: VerdictWord | null;
};
export type ShoppingHome = {
  wants: WantSummary[];
  figures: { wants: number; watching: number; drops: number; atTarget: number };
  watching: WatchedView[];
  pings: (LogLine & { want: string })[];
  // the wants I deleted, newest first: the page's foot keeps them with Restore
  deleted: { id: string; words: string; at: string }[];
  lastRead: string | null;
  currency: string;
  rule: string;
};

export const RANK_RULE =
  "Ranked by kestrel's own rule: each criterion's measured or stated value from sources that test, weighted for this kind of product and my answers; must-haves and my budget checked one by one. Up to twelve products, across price bands: a price a quarter or more under the list's middle price is cheap, a third or more over it premium, the rest mid. The middle comes from the region's prices when three products have one, else from the reviews' list prices in one currency, my budget left aside; close prices make no band. Premium and Best cheap are the best of their bands; Best value is the most score per dollar near the top, above the cheap band. Prices, in this order: a store's own page data (in stock, else its price level when out of stock), then a list price a testing review or a listed editor states. A review's list price in another currency only compares with others in that currency, never with my budget, and a label drawn on it says so; a price only a search result shows is displayed, never ranked. Where fewer than three products come from sources that test, the list is editors' picks from editors kestrel lists: ranked by how many independent editors picked each, not scored; Best overall, Premium and Best cheap then need two picks and more than any other, and there is no Best value. A forum, a store's reviews or a listicle from an unknown site never brings a product in. No ads, no affiliate links, no paid ranking.";

// ── The two kinds ──────────────────────────────────────────────────────────────────────────────────────────────────

// offers: a fixed kind. In stock, new only and a store are filters; the total sorts
export const OFFER_KIND: ListKind = {
  key: "offer",
  name: "Offers",
  fields: [
    { key: "storeName", label: "Store", type: "text" },
    { key: "total", label: "Total", type: "money", better: "lower" },
    { key: "regular", label: "Regular", type: "money", better: "lower" },
    { key: "stock", label: "Stock", type: "enum" },
    { key: "condition", label: "Condition", type: "enum" },
    { key: "seen", label: "Checked", type: "date" },
    { key: "inStock", label: "In stock", type: "bool" },
    { key: "isNew", label: "New only", type: "bool" },
  ],
  filters: [
    { key: "stock", label: "In stock", field: "inStock", how: "flag" },
    { key: "new", label: "New only", field: "isNew", how: "flag" },
    { key: "store", label: "Store", field: "storeName", how: "is" },
  ],
  sorts: [
    { key: "total", label: "Total", field: "total", dir: "asc" },
    { key: "store", label: "Store", field: "storeName", dir: "asc" },
  ],
  title: "storeName",
  figure: "total",
  facts: ["regular", "stock", "condition"],
  currency: "CAD",
};

// an offer as a row of the offer kind: only a read price counts as a total
export const offerRow = (o: OfferView): Row => ({
  id: o.id,
  values: {
    storeName: o.storeName,
    total: o.read === "ok" ? o.total : null,
    regular: o.regular,
    stock: o.stock,
    condition: o.condition,
    seen: o.seen,
    inStock: o.read === "ok" && o.stock === "in",
    isNew: o.condition === "new",
  },
});

// a want's products: a kind whose fields are the want's criteria. Number criteria filter by "at least" (or "at most"
// when lower is better), a yes-or-no criterion is a flag, the labels and the stores are rows of pills; the sorts are
// score, value, price and each criterion
export function productKind(need: Need | null, currency = "CAD"): ListKind {
  const criteria = [...(need?.criteria ?? [])].sort((a, b) => b.weight - a.weight);
  const fields: Field[] = [
    { key: "name", label: "Product", type: "text" },
    { key: "labels", label: "Labels", type: "list" },
    { key: "price", label: "Price", type: "money", better: "lower" },
    { key: "score", label: "Score", type: "score", better: "higher" },
    { key: "value", label: "Value", type: "number", better: "higher" },
    { key: "stores", label: "Sold at", type: "list" },
    { key: "inStock", label: "In stock", type: "bool" },
    ...criteria.map(
      (c): Field => ({
        key: `c:${c.key}`,
        label: c.label,
        type: c.type === "bool" ? "bool" : c.type === "enum" ? "enum" : c.type === "score" ? "score" : "number",
        ...(c.unit ? { unit: c.unit } : {}),
        better: c.better,
      }),
    ),
  ];
  const filters: KindFilter[] = [
    { key: "label", label: "Labels", field: "labels", how: "is" },
    ...criteria.flatMap((c): KindFilter[] =>
      c.type === "bool"
        ? [{ key: `c:${c.key}`, label: c.label, field: `c:${c.key}`, how: "flag" }]
        : c.type === "enum"
          ? [{ key: `c:${c.key}`, label: c.label, field: `c:${c.key}`, how: "is" }]
          : [
              {
                key: `c:${c.key}`,
                label: c.label,
                field: `c:${c.key}`,
                how: c.better === "lower" ? "atMost" : "atLeast",
              },
            ],
    ),
    { key: "store", label: "Sold at", field: "stores", how: "is" },
    { key: "stock", label: "In stock", field: "inStock", how: "flag" },
  ];
  const sorts: KindSort[] = [
    { key: "score", label: "Score", field: "score" },
    { key: "value", label: "Value", field: "value" },
    { key: "price", label: "Price", field: "price", dir: "asc" },
    ...criteria
      .filter((c) => c.type !== "bool")
      .map((c) => ({ key: `c:${c.key}`, label: c.label, field: `c:${c.key}` })),
  ];
  return {
    key: `product:${need?.category ?? "any"}`,
    name: need?.name ?? "Products",
    fields,
    filters,
    sorts,
    title: "name",
    figure: "price",
    facts: criteria.slice(0, 3).map((c) => `c:${c.key}`),
    currency,
  };
}

// value: score points per hundred dollars, so a cheaper product of the same quality ranks higher
export const valuePer = (score: number | null, price: number | null): number | null =>
  score === null || price === null || price <= 0 ? null : Math.round((score / (price / 10_000)) * 10) / 10;

// a product as a row of its want's kind: a value marked unsure is kept for the "?" and left out of every filter and sort
export function productRow(p: ProductView): Row {
  const values: Row["values"] = {
    name: p.name,
    labels: p.labels.map((l) => l.text),
    price: p.price,
    score: p.score,
    value: valuePer(p.score, p.price),
    stores: [...new Set(p.offers.filter((o) => o.read === "ok" && o.price !== null).map((o) => o.storeName))],
    inStock: p.offers.some((o) => o.read === "ok" && o.stock === "in"),
  };
  const unsure: string[] = [];
  for (const [k, f] of Object.entries(p.facts)) {
    values[`c:${k}`] = f.v;
    if (f.unsure) unsure.push(`c:${k}`);
  }
  return { id: p.id, values, unsure };
}

export const priceText = (cents: number | null, currency = "CAD"): string =>
  cents === null ? "—" : formatMoney(cents, currency);
