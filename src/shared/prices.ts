// Prices (v1.5): what the server and the phone app share. A run's result: what the model understood I want, its answer
// in a line or two, its notes (each a kind, a line and the offers it cites), the offers read from the shops' own pages
// (each price the page's, never the model's) and the shop pages that gave none, with why. OFFERS is the list engine's
// kind for the offers (src/shared/kinds.ts): a card each on a phone, one table on a computer. Nothing from Node and no
// zod here: the web imports it.
import type { ListKind, Row } from "./kinds.ts";

export type Stock = "in" | "out" | "preorder" | "unknown";
// what an offer is to me: the product I want, the product in another size or version, another product that does the
// same job; unsorted when the model's sorting didn't come
export type OfferIs = "product" | "variant" | "alternative" | "unsorted";
export type PriceOffer = {
  n: number; // its number, as the notes cite it
  shop: string;
  name: string; // the product as the shop names it
  url: string;
  price: number; // cents, in the run's currency
  regular: number | null; // the price before the sale
  stock: Stock;
  is: OfferIs;
  why: string; // the model's few words on a variant or an alternative ("the 1 L model")
  from: boolean; // the page gives only the low end of its options' prices: never the best price, never in the Price column
};
export const NOTE_KINDS = ["best-price", "best-value", "step-up", "alternative", "sale", "watch-out"] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];
export type PriceNote = { kind: NoteKind; text: string; offers: number[] };
// a shop page that gave no price: it turned the reader away, asked for a human check or for readers to stay off, drew
// its price with scripts, or priced in another currency
export type PriceLink = { title: string; url: string; why: string };
export type PriceResult = {
  product: string; // what the model understood I want ("Brisk K2 kettle, 1.7 L"), or the need
  short: string;
  notes: PriceNote[];
  offers: PriceOffer[];
  links: PriceLink[];
  searches: string[]; // every search, in the order run
  read: number; // pages opened
  rounds: number;
  dropped: number; // notes left out: a number in them wasn't in the offers
  notesFailed: string; // why the notes didn't come, in words ("" when they did)
  lead: { price: number; shop: string } | null; // the best price of the product, the list's line
  model: string;
};
export type Where = { country: string; currency: string };
export type PricesState = "running" | "done" | "failed";
// a run as the list shows it
export type PricesItem = {
  id: string;
  words: string;
  country: string;
  currency: string;
  state: PricesState;
  step: string;
  started: string;
  finished: string | null;
  error: string;
  product: string;
  short: string;
  lead: { price: number; shop: string } | null;
  count: number; // its offers
};
// a run whole
export type PricesRun = Omit<PricesItem, "product" | "short" | "lead" | "count"> & { result: PriceResult | null };

// how much a sale takes off, in whole percent; none without a higher regular price
export const offPercent = (price: number, regular: number | null): number | null =>
  regular !== null && regular > price ? Math.round((1 - price / regular) * 100) : null;

const STOCK_WORDS: Record<Stock, string | null> = {
  in: "In stock",
  out: "Out of stock",
  preorder: "Pre-order",
  unknown: null,
};
export const IS_WORDS: Record<OfferIs, string> = {
  product: "The product",
  variant: "Other size",
  alternative: "Alternative",
  unsorted: "Unsorted",
};

// the offers as the list engine reads them: the words a cell shows, the money in cents
export const OFFERS: ListKind = {
  key: "offers",
  name: "Offers",
  fields: [
    { key: "name", label: "Product", type: "text" },
    { key: "shop", label: "Shop", type: "text" },
    { key: "price", label: "Price", type: "money", better: "lower" },
    { key: "regular", label: "Was", type: "money" },
    { key: "off", label: "Off", type: "number", unit: "%", better: "higher" },
    { key: "stock", label: "Stock", type: "enum" },
    { key: "is", label: "What it is", type: "enum" },
    { key: "inStock", label: "In stock", type: "bool" },
    { key: "sale", label: "On sale", type: "bool" },
    // the run's own order: what I want cheapest first, then other sizes, then alternatives (compare.ts numbers them so)
    { key: "order", label: "Order", type: "number" },
  ],
  filters: [
    {
      key: "is",
      label: "Which",
      field: "is",
      how: "is",
      pills: [
        { value: IS_WORDS.product, label: "The product" },
        { value: IS_WORDS.variant, label: "Other sizes" },
        { value: IS_WORDS.alternative, label: "Alternatives" },
      ],
    },
    { key: "inStock", label: "In stock", field: "inStock", how: "flag" },
    { key: "sale", label: "On sale", field: "sale", how: "flag" },
  ],
  sorts: [
    { key: "order", label: "The product first", field: "order", dir: "asc" },
    { key: "price", label: "Cheapest", field: "price", dir: "asc" },
    { key: "off", label: "Most off", field: "off", dir: "desc" },
  ],
  title: "name",
  figure: "price",
  facts: ["shop"],
};

export function offerRows(offers: PriceOffer[]): Row[] {
  return offers.map((o) => ({
    id: String(o.n),
    values: {
      name: o.name,
      shop: o.shop,
      // a range's low end is no price of one thing: its own line says "from"
      price: o.from ? null : o.price,
      regular: o.regular,
      off: offPercent(o.price, o.regular),
      stock: STOCK_WORDS[o.stock],
      is: IS_WORDS[o.is],
      inStock: o.stock === "in",
      sale: offPercent(o.price, o.regular) !== null,
      order: o.n,
    },
  }));
}

// where a phone says it is (its language's region, "en-CA") as a currency, for the first run's Where: the common
// ones; any other is typed in
export const REGION_CURRENCY: Record<string, string> = {
  CA: "CAD",
  US: "USD",
  GB: "GBP",
  AU: "AUD",
  NZ: "NZD",
  IE: "EUR",
  FR: "EUR",
  DE: "EUR",
  ES: "EUR",
  IT: "EUR",
  NL: "EUR",
  BE: "EUR",
  AT: "EUR",
  PT: "EUR",
  FI: "EUR",
  LU: "EUR",
  GR: "EUR",
  CH: "CHF",
  SE: "SEK",
  NO: "NOK",
  DK: "DKK",
  PL: "PLN",
  JP: "JPY",
  IN: "INR",
  MX: "MXN",
  BR: "BRL",
  MA: "MAD",
  ZA: "ZAR",
  SG: "SGD",
  HK: "HKD",
  AE: "AED",
};
