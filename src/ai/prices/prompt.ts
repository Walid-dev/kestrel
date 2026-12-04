// Prices' prompts: my words understood (the product or the need, and the first searches); each round's new offers
// sorted, with what to search next; the notes, written from the offers. Every price the model sees was read from a
// shop's own page, and code checks every number the notes write (domain/prices/compare.ts). Nothing about me goes into a
// search but what I want to buy and where.
import { formatMoney } from "../../shared/kinds.ts";
import { offPercent, type PriceOffer, type Where } from "../../shared/prices.ts";

export const PRICES_VERSION = 3;
export const SYSTEM = "You help one person buy something well. Reply with ONE JSON OBJECT only, no prose around it.";

// what the run understood I want, as every later prompt reads it
export type Want = { product: string; need: string; cares: string; alternatives: boolean };

export function understandPrompt(words: string, where: Where): string {
  return [
    `What I want to buy, in my words: ${words}`,
    `Where I buy: ${where.country}, prices in ${where.currency}.`,
    "",
    "1. Say what I want. When my words name one product, write it as exactly as they allow: the brand, the name, and",
    "the variant that changes the price (a size, a capacity, a version), leaving out what they don't say. Keep each of",
    "my words as I wrote it, never a short form, a translation or a word that looks close: Parfum is not Eau de Parfum",
    'or EDP, Pro is not Pro Max. When my words describe a need instead ("a quiet kettle under 90"), leave the product',
    "empty and write the need.",
    "2. Say what I care about besides the price, from my words only: a size, a budget, a question I asked. Empty when",
    "they say nothing more.",
    '3. Say whether to look at alternatives: yes when I ask for them or ask "is there better", or when my words are a',
    "need.",
    `4. Write the first web searches, 2 to 4, the way a person types into a search engine to find shops in ${where.country}`,
    `that sell it: the brand, name and variant in my words, each search with "${where.country}" (and "price" or "buy"`,
    "where it helps).",
    "When alternatives are wanted, add one search for them. Short, and nothing about me.",
    'Answer: {"product": "<brand, name and variant, or empty>", "need": "<the need, or empty>", "cares": "<or empty>",',
    '"alternatives": true, "searches": ["<search>"]}',
  ].join("\n");
}

const STOCK = { in: "in stock", out: "out of stock", preorder: "pre-order", unknown: "stock not said" } as const;
const SORTED = { product: "the product", variant: "a variant", alternative: "an alternative", unsorted: "" } as const;

// one offer as every prompt and Ask read it: its number, shop, name, price (with the regular one and how much a sale
// takes off), stock, and, once sorted, what it is
export function offerLine(o: PriceOffer, currency: string, sorted = true): string {
  const off = offPercent(o.price, o.regular);
  const sale = o.regular !== null && off !== null ? ` (was ${formatMoney(o.regular, currency)}, ${off}% off)` : "";
  const is = sorted && SORTED[o.is] ? ` — ${SORTED[o.is]}${o.why ? `: ${o.why}` : ""}` : "";
  // a range's low end, said as one: the price of the option I want may be higher
  const price = o.from
    ? `from ${formatMoney(o.price, currency)} (its options' prices differ)`
    : formatMoney(o.price, currency);
  return `[${o.n}] ${o.shop}: ${o.name} — ${price}${sale} — ${STOCK[o.stock]}${is}`;
}

const wanted = (want: Want) =>
  [
    `What I want: ${want.product || want.need}.`,
    ...(want.cares ? [`What I care about: ${want.cares}.`] : []),
    ...(want.alternatives ? ["Alternatives are wanted."] : []),
  ].join(" ");

export function sortPrompt(input: {
  want: Want;
  words: string;
  where: Where;
  round: number;
  rounds: number;
  searched: string[];
  before: PriceOffer[];
  fresh: PriceOffer[];
  about: Map<number, string>; // a new offer's page, in its own short words (a tester, a set, a size)
  unread: string[];
}): string {
  const { want, where } = input;
  return [
    wanted(want),
    `My words: ${input.words}`,
    `Where I buy: ${where.country}, prices in ${where.currency}.`,
    `This is round ${input.round} of at most ${input.rounds}. Searched so far: ${input.searched.map((s) => `"${s}"`).join("; ")}.`,
    "",
    "Each price below was read from the shop's own page.",
    ...(input.before.length
      ? ["The offers sorted before:", ...input.before.map((o) => offerLine(o, where.currency))]
      : []),
    input.fresh.length ? "New this round:" : "No new offer this round.",
    ...input.fresh.flatMap((o) => {
      const said = input.about.get(o.n);
      return [offerLine(o, where.currency, false), ...(said ? [`    its page says: "${said}"`] : [])];
    }),
    ...(input.unread.length ? [`Shop pages that couldn't be read: ${input.unread.join("; ")}.`] : []),
    "",
    '1. Sort each new offer: "product" when it is what I want (the same brand and name, and the variant when I named',
    'one), "variant" when it is that product in another size or version, "alternative" when it is another product',
    'that does the same job, "other" when it is something else (an accessory, a set, another kind of product). A tester,',
    "a refill or a used one is a variant, said in why. My words decide what the product is: an offer is the product",
    "only when its name has each word of mine that names the version, as I wrote it. Another version word makes it a",
    "variant: Eau de Parfum or EDP for Parfum, Elixir, Intense, Pro Max for Pro. For a variant or an alternative, why",
    'says what it is in a few words ("the 50 ml", "the Eau de Parfum", "a quieter kettle").',
    "2. Say what is still missing to answer me well, as up to 3 new searches: the variant I asked for when no shop",
    `showed it, shops that haven't come up, an alternative worth comparing; each search with "${where.country}". None`,
    "when what was found answers me well or more searching won't help.",
    'Answer: {"offers": [{"n": 1, "is": "product", "why": ""}], "searches": ["<search>"]}',
  ].join("\n");
}

export function notesPrompt(input: { want: Want; words: string; where: Where; offers: PriceOffer[] }): string {
  const { want, where } = input;
  return [
    wanted(want),
    `My words: ${input.words}`,
    `Where I buy: ${where.country}, prices in ${where.currency}.`,
    "",
    `The offers, each price read from the shop's own page, in ${where.currency}:`,
    ...input.offers.map((o) => offerLine(o, where.currency)),
    "",
    "Write my answer, for a person deciding what to buy:",
    "- short: one or two sentences: where what I want costs least, and whether something else is the better buy.",
    "  Answer my question when my words ask one.",
    "- notes: up to 6, each a kind, one or two sentences, and the numbers of every offer it names or compares with:",
    '  "best-price": the cheapest offer of what I want, in stock when one is.',
    '  "best-value": the best buy for what it is: a bigger size for little more, an alternative as good for less.',
    '  "step-up": what more money buys, when it is worth it.',
    '  "alternative": another product worth a look, and why.',
    '  "sale": an offer on sale, and how much it takes off.',
    '  "watch-out": what to check before buying: a tester or another version, out of stock, a price that looks wrong.',
    "  Leave out a kind with nothing to say. When my words ask about value, write a best-value note, even when the",
    "  cheapest offer is the best buy.",
    "Use only the offers above. Every price you write must be one of theirs, written as it is above. A difference, in",
    "price or size, must be between offers the note lists, or between one of them and my budget: a note that compares",
    "with an offer lists it too. Never invent a code, a shipping cost or a date.",
    'Answer: {"short": "<…>", "notes": [{"kind": "best-price", "text": "<…>", "offers": [1]}]}',
  ].join("\n");
}
