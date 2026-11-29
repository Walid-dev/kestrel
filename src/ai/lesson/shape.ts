// Update this lesson's answer, read tolerantly: a lone source where a list belongs is a list, a line named "4" or 4 is
// L4, an unknown verdict reads as current (the code decides from the changes that survive anyway), an item that isn't
// an object is skipped alone, and a part that can't be read is empty rather than a failure. Which sources were really
// read is the code's to judge, not the shape's.
import { z } from "zod";

// the pages a change cites: their numbers, or now and then their addresses
const sources = z
  .preprocess(
    (v) => (v == null ? [] : Array.isArray(v) ? v : [v]),
    z.array(z.union([z.number(), z.string()])).catch([]),
  )
  .default([]);

// a line's number as the lesson numbers it, whatever form the model wrote it in ("4", 4, "l4", "L 4")
const lineId = z
  .preprocess((v) => {
    if (typeof v === "number" && Number.isInteger(v)) return `L${v}`;
    if (typeof v !== "string") return undefined;
    const m = /^\s*L?\s*(\d+)\s*$/i.exec(v);
    return m ? `L${Number(m[1])}` : v.trim() || undefined;
  }, z.string().optional())
  .catch(undefined);

// a list of objects: one stray item (a string, a number) is skipped, never the whole list
const objects = <T extends z.ZodType>(item: T) =>
  z
    .preprocess(
      (v) => (Array.isArray(v) ? v.filter((x) => x !== null && typeof x === "object" && !Array.isArray(x)) : v),
      z.array(item),
    )
    .catch([])
    .default([]);

export const UpdateAnswer = z.object({
  newest: objects(z.object({ fact: z.string().catch(""), sources })),
  verdict: z.enum(["update", "current"]).catch("current"),
  checked: z.string().catch("").default(""),
  changes: objects(
    z.object({
      line: lineId,
      after: lineId,
      text: z.string().catch(""),
      why: z.string().catch(""),
      sources,
    }),
  ),
});
export type UpdateAnswer = z.infer<typeof UpdateAnswer>;
export type ProposedChange = UpdateAnswer["changes"][number];
