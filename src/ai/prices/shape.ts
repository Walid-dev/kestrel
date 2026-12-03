// Prices' answers, read tolerantly, as Research's are: a stray string where a list belongs still lands, a missing part
// is empty, and an answer that can't be read at all is a failure the run gets past (compare.ts).
import { z } from "zod";

const list = z.preprocess((v) => (typeof v === "string" ? [v] : v), z.array(z.string()).catch([])).default([]);
const text = z.string().catch("").default("");
const numbers = z.array(z.coerce.number().int()).catch([]).default([]);

// what I want: the product (or, for a need, the need), what I care about besides the price, whether to look at
// alternatives, and the first searches
export const Understood = z.object({
  product: text,
  need: text,
  cares: text,
  alternatives: z.preprocess((v) => v === true || v === "true" || v === "yes", z.boolean()).catch(false),
  searches: list,
});
export type Understood = z.infer<typeof Understood>;

// a round's new offers sorted (product, variant, alternative or other), each with a few words of why, and what to
// search next. Each item is read on its own: one that can't be read ("n": "#3") is left out, the others stand
const SortItem = z.object({ n: z.coerce.number().int(), is: text, why: text });
export const Sorted = z.object({
  offers: z
    .array(z.unknown())
    .catch([])
    .default([])
    .transform((items) =>
      items.flatMap((x) => {
        const item = SortItem.safeParse(x);
        return item.success ? [item.data] : [];
      }),
    ),
  searches: list,
});

// the answer: a line or two, then the notes, each a kind, its words and the offers it speaks of. An empty short keeps
// the notes: code writes its own line in its place
export const Notes = z.object({
  short: text,
  notes: z
    .array(z.object({ kind: text, text, offers: numbers }))
    .catch([])
    .default([]),
});
export type Notes = z.infer<typeof Notes>;
