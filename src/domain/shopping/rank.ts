// The ranking, in code (pure): the want's need card, my answers, my budget, the products' facts, evidence and prices in;
// each product's score, place, labels, price band and, for one only also considered, its reason out. A model never ranks.
// - Weights: the category's, then the use's and my answers' (the weights they name replace those criteria's), all
//   scaled back to 100.
// - Each criterion is scaled by its ratio to the best value (v/best when higher is better, best/v when lower is), so a
//   product nearly as good scores nearly as much; a score or a measured number holds one source's values only (the merge
//   chose it), so scales never mix. A criterion no product has a value for is left out. A missing or unsure value is
//   never perfect: it counts as the lowest value any product has on that criterion, and half at most (the first live run
//   put a pair judged on battery and weight alone at 100, above the best overall). Coverage is the share of weight known;
//   a product with under two fifths of its weight known is only also considered, saying so; so is one scored above the
//   best overall on under half its weight known, so the places follow the scores. When none reaches two fifths, the
//   list keeps them, each flagged as thin, none labelled.
// - Must-haves are checked one by one, the check kept: one failed sends the product to also considered with its reason;
//   an unknown is a flag, never a pass. Over the budget is a failed must-have; an unknown price is a flag.
// - The price bands: cheap at or under three quarters of the candidates' middle price, premium at or over four thirds
//   of it, mid between. One scale at a time: the region's prices when three candidates have one, else the reviews'
//   list prices in one currency; my budget is left aside (it gates the list, never the middle). In brand mode the
//   middle is the named brand's own prices on a scale where it has some: cheap and premium then mean cheaper and dearer
//   than the brand, with no three prices needed.
// - The finalists: up to twelve for every kind, each band's best two kept first, the top scores in the other places,
//   coverage breaking ties; the places follow the scores. The rest are also considered, each with why. In brand mode
//   the brand's pinned pieces count against the twelve, and the ranked part keeps six at least (list).
// - Labels: best overall (the top finalist with half the kind's whole weight known or more), premium (the best of the
//   premium band, over 70% of the top score), best cheap (the best of the cheap band, over 60%), best value (the best
//   score per dollar near the top, outside the cheap band, over 70%) and best for a need; two at most a product, and
//   none for a product with under half the kind's weight known. A label drawn on another currency's list prices says so.
// - An editors' list (v1.3, fewer than three products from sources that test) is ranked by picks instead: see rankPicks.
import {
  type Band,
  type BandBy,
  type Basis,
  type Criterion,
  type Evidence,
  type Fact,
  type Hard,
  LABEL_WORDS,
  type Label,
  type Need,
} from "../../shared/shopping.ts";

// the list: up to twelve finalists for every kind, the cheap and the premium bands' best two among them
export const LIST = 12;
const BAND_KEEP = 2;
// the bands, against the middle price: cheap at or under three quarters of it, premium at or over four thirds of it
const CHEAP = 0.75;
const DEAR = 4 / 3;
// a price scale holds when three candidates or more have a price on it
const SCALE = 3;
// the quality floors, as shares of the top score: Premium and Best value at 70%; Best cheap at 60%, since the cheap
// band decides it and the floor only keeps out a cheap band whose best is weak
const FLOOR = 0.7;
const CHEAP_FLOOR = 0.6;

// price: in the region's currency (cents), for the budget, the bands and the labels; other: a price known only in
// another currency (a US review's list price), for the bands and the labels when the region's prices can't place it
export type RankProduct = {
  id: string;
  facts: Record<string, Fact>;
  price: number | null;
  other?: { price: number; currency: string } | null;
  evidence: Evidence;
};
export type Ranked = {
  id: string;
  score: number | null;
  place: number | null;
  labels: Label[];
  out: string;
  flags: string[];
  coverage: number;
  band: Band | null; // where its price sits for the kind; null with no price on a scale that holds
  bandBy: BandBy | null; // by the region's price, or by a review's list price
};

// the weights: the category's, then the use's and my answers' (the weights they name replace those criteria's), all
// scaled back to a sum of 100
export function weightsFor(need: Need, answers: Record<string, number>): Record<string, number> {
  const w: Record<string, number> = Object.fromEntries(need.criteria.map((c) => [c.key, c.weight]));
  const replace = (named: Record<string, number> | undefined) => {
    for (const [k, v] of Object.entries(named ?? {})) if (k in w && Number.isFinite(v) && v >= 0) w[k] = v;
  };
  replace(need.uses[need.use]);
  for (const q of need.questions) replace(q.options[answers[q.key] ?? q.default]?.weights);
  const sum = Object.values(w).reduce((a, b) => a + b, 0);
  return sum > 0 ? Object.fromEntries(Object.entries(w).map(([k, v]) => [k, (v * 100) / sum])) : w;
}

// a value the ranking may use: there, not unsure, and a number or a yes-or-no
const usable = (f: Fact | undefined): number | null => {
  if (!f || f.unsure) return null;
  if (typeof f.v === "number" && Number.isFinite(f.v)) return f.v;
  if (typeof f.v === "boolean") return f.v ? 1 : 0;
  return null;
};

// each product's place on one criterion, 0 to 1 with 1 the best; null when unknown. By ratio to the best, not by the
// spread: 87 against 90 is 0.97, never 0 because it is the lowest of three close ones. Values at or under zero have no
// ratio, so they fall back to the spread
function scaled(c: Criterion, products: RankProduct[]): Map<string, number> {
  const known = products.flatMap((p) => {
    const v = usable(p.facts[c.key]);
    return v === null ? [] : [{ id: p.id, v }];
  });
  const out = new Map<string, number>();
  if (!known.length) return out;
  const lo = Math.min(...known.map((k) => k.v));
  const hi = Math.max(...known.map((k) => k.v));
  const ratio = lo > 0;
  for (const k of known) {
    if (c.type === "bool") out.set(k.id, k.v);
    else if (hi === lo) out.set(k.id, 1);
    else if (ratio) out.set(k.id, c.better === "lower" ? lo / k.v : k.v / hi);
    else out.set(k.id, c.better === "lower" ? (hi - k.v) / (hi - lo) : (k.v - lo) / (hi - lo));
  }
  return out;
}

const unitOf = (c: Criterion | undefined) => (c?.unit ? ` ${c.unit}` : "");

// one must-have against one product: its reason when it fails, a flag when no source says, nothing when it passes
function check(h: Hard, c: Criterion | undefined, f: Fact | undefined): { fail?: string; flag?: string } {
  if (!c) return {};
  if (!f || f.unsure) return { flag: `${h.says || c.label}: no source says` };
  if (c.type === "bool") {
    const want = h.is === undefined ? true : h.is === true || h.is === "true";
    return f.v === want ? {} : { fail: want ? `no ${c.label.toLowerCase()}` : `has ${c.label.toLowerCase()}` };
  }
  if (c.type === "enum") return h.is === undefined || String(f.v) === String(h.is) ? {} : { fail: `not ${h.is}` };
  const v = typeof f.v === "number" ? f.v : Number.NaN;
  if (Number.isNaN(v)) return { flag: `${h.says || c.label}: no source says` };
  if (h.min !== undefined && v < h.min) return { fail: `${c.label.toLowerCase()} under ${h.min}${unitOf(c)}` };
  if (h.max !== undefined && v > h.max) return { fail: `${c.label.toLowerCase()} over ${h.max}${unitOf(c)}` };
  return {};
}

// a must-have code can check: a yes-or-no, a named choice, or a number with a limit. A score has no scale two sources
// share, and a number with no limit tests nothing: either only flagged every product "no source says" (the second live
// run's "noise-cancelling" on the ANC score, on all eight pairs; "27-inch" with no limit let a 31.5-inch screen pass)
const testable = (h: Hard, c: Criterion | undefined): boolean =>
  !c ||
  c.type === "bool" ||
  (c.type === "enum" && h.is !== undefined) ||
  (c.type === "number" && (h.min !== undefined || h.max !== undefined));

// the must-haves: my words' and those my answers add, the ones code can check
export function hardsOf(need: Need, answers: Record<string, number>): Hard[] {
  const fromAnswers = need.questions.flatMap((q) => q.options[answers[q.key] ?? q.default]?.hard ?? []);
  const byKey = new Map(need.criteria.map((c) => [c.key, c]));
  return [...need.hard, ...fromAnswers].filter((h) => testable(h, byKey.get(h.criterion)));
}

// the criteria a need names: an implied need's words, or the option I picked (its biggest weight)
function namedCriteria(need: Need, answers: Record<string, number>): Criterion[] {
  const out: Criterion[] = [];
  for (const text of need.implied.map((i) => i.toLowerCase()))
    for (const c of need.criteria)
      if (text.includes(c.key.replace(/-/g, " ")) || text.includes(c.label.toLowerCase())) out.push(c);
  for (const q of need.questions) {
    const picked = answers[q.key];
    const w = picked === undefined ? undefined : q.options[picked]?.weights;
    const top = Object.entries(w ?? {}).sort((a, b) => b[1] - a[1])[0];
    const c = top && need.criteria.find((x) => x.key === top[0]);
    if (c) out.push(c);
  }
  return [...new Set(out)];
}

// what a missing value counts as on a criterion: the lowest any product has there, and half at most, so a product never
// gains by a value no source gave
const missingOn = (s: Map<string, number>): number => Math.min(0.5, ...s.values());

// coverage a finalist needs: two fifths of its weight known (a pick known on carpet and navigation alone, 47% of a pet
// vacuum's weight, still lists, below those measured on more); a label needs half
export const COVERAGE = 0.4;
const LABELLED = 0.5;

// the price bands: where each product's price sits against the middle price of the candidates (the products scored,
// passing every must-have, measured enough to list), one scale at a time. My budget is left aside: under a C$500
// budget a C$449 robot vacuum stays mid-priced for its kind, never Premium. The region's prices first, when three
// candidates have one; else the reviews' list prices in the currency most candidates' list prices share, when three
// have one. A product the region's scale can't place is placed by its list price; with neither, it has no band. No
// exchange rate: each scale stands alone, and close prices make no band (C$299, C$349 and C$399 are all mid)
function bandsOf(
  products: RankProduct[],
  candidates: Set<string>,
  brand?: RankOpts["middle"],
): { bands: Map<string, { band: Band; by: BandBy }>; listCur: string } {
  const median = (xs: number[]) => {
    const s = [...xs].sort((a, b) => a - b);
    return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
  };
  const pool = products.filter((p) => candidates.has(p.id));
  const regional = pool.flatMap((p) => (p.price === null ? [] : [p.price]));
  const counts = new Map<string, number>();
  for (const p of pool) if (p.other) counts.set(p.other.currency, (counts.get(p.other.currency) ?? 0) + 1);
  const listCur = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  const listed = pool.flatMap((p) => (p.other && p.other.currency === listCur ? [p.other.price] : []));
  // the brand's own prices, on each scale where it has some, are that scale's middle
  const own = { region: brand?.region ?? [], list: (brand?.list ?? []).filter((x) => x.currency === listCur) };
  const mid = {
    region: own.region.length ? median(own.region) : regional.length >= SCALE ? median(regional) : null,
    list: own.list.length ? median(own.list.map((x) => x.price)) : listed.length >= SCALE ? median(listed) : null,
  };
  const placed = (price: number, m: number): Band =>
    price <= CHEAP * m + 1e-9 ? "budget" : price >= DEAR * m - 1e-9 ? "premium" : "mid";
  const bands = new Map<string, { band: Band; by: BandBy }>();
  for (const p of products)
    if (mid.region !== null && p.price !== null) bands.set(p.id, { band: placed(p.price, mid.region), by: "region" });
    else if (mid.list !== null && p.other && p.other.currency === listCur)
      bands.set(p.id, { band: placed(p.other.price, mid.list), by: "list" });
  return { bands, listCur };
}

// another currency's list prices name their currency on a label: those dollars never met my budget
const listWords = (cur: string) => ` (${cur === "USD" ? "US" : cur} list prices)`;
// the ranking's options: the list's basis (an editors' list ranks by picks); in brand mode, the brand's own prices as
// the bands' middle (in the region's currency, and its list prices by currency) and the places its pinned pieces leave
export type RankOpts = {
  basis?: Basis;
  middle?: { region: number[]; list: { price: number; currency: string }[] };
  list?: number;
};
// the places a ranking fills: twelve, fewer when a brand's pieces are pinned first, six at least
const placesOf = (opts: RankOpts): number => Math.max(6, Math.min(LIST, opts.list ?? LIST));

// one must-have list against a product: the failures (my budget first) and the flags (an unknown is never a pass)
function gates(need: Need, answers: Record<string, number>, p: RankProduct, budget: number | null) {
  const byKey = new Map(need.criteria.map((c) => [c.key, c]));
  const over = budget !== null && p.price !== null && p.price > budget * 100;
  const musts: string[] = [];
  const flags: string[] = [];
  if (budget !== null && p.price === null) flags.push("price unknown: the budget can't be checked");
  for (const h of hardsOf(need, answers)) {
    const got = check(h, byKey.get(h.criterion), p.facts[h.criterion]);
    if (got.fail) musts.push(got.fail);
    if (got.flag) flags.push(got.flag);
  }
  return { musts, fails: [...(over ? ["over the budget"] : []), ...musts], flags };
}

export function rank(
  need: Need,
  answers: Record<string, number>,
  products: RankProduct[],
  budget: number | null = null,
  opts: RankOpts = {},
): Ranked[] {
  if (opts.basis === "editors") return rankPicks(need, answers, products, budget, opts);
  const weights = weightsFor(need, answers);
  const scales = new Map(need.criteria.map((c) => [c.key, scaled(c, products)]));
  // the criteria some product has a value for: the others measure nothing here and weigh nothing
  const counted = need.criteria.filter((c) => (scales.get(c.key)?.size ?? 0) > 0);
  const room = counted.reduce((n, c) => n + (weights[c.key] ?? 0), 0);
  const whole = need.criteria.reduce((n, c) => n + (weights[c.key] ?? 0), 0);
  const rows = products.map((p) => {
    let total = 0;
    let known = 0;
    for (const c of counted) {
      const on = scales.get(c.key) as Map<string, number>;
      const s = on.get(p.id);
      const w = weights[c.key] ?? 0;
      if (s === undefined) total += missingOn(on) * w;
      else {
        total += s * w;
        known += w;
      }
    }
    // over the budget fails the gate; the must-haves fail the gate and the bands' candidates both
    const { musts, fails, flags } = gates(need, answers, p, budget);
    const measured = counted.filter((c) => scales.get(c.key)?.has(p.id)).length;
    return {
      p,
      score: known > 0 && room > 0 ? (total / room) * 100 : null,
      coverage: room > 0 ? known / room : 0,
      share: whole > 0 ? known / whole : 0,
      measured,
      musts,
      fails,
      flags,
    };
  });
  // the bands' candidates: scored, passing every must-have (my budget aside), measured enough to list
  const able = rows.filter((r) => !r.musts.length && r.score !== null);
  const measuredEnough = able.filter((r) => r.coverage >= COVERAGE - 1e-9);
  const { bands, listCur } = bandsOf(
    products,
    new Set((measuredEnough.length ? measuredEnough : able).map((r) => r.p.id)),
    opts.middle,
  );
  const bandOf = (r: (typeof rows)[number]) => bands.get(r.p.id)?.band ?? null;
  // all scored, then gated: a mediocre product with many sources never pushes out a better one with fewer, and one with
  // too little measured never sits on the list. When no product reaches the floor (a drafted kind with sparse sources)
  // the list keeps them, each flagged as thin and none labelled, so it is never empty for want of data
  const scored = rows
    .filter((r) => !r.fails.length && r.score !== null)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || b.coverage - a.coverage);
  const enough = scored.filter((r) => r.coverage >= COVERAGE - 1e-9);
  const sparse = enough.length === 0;
  const thin = new Set((sparse ? [] : scored.filter((r) => r.coverage < COVERAGE - 1e-9)).map((r) => r.p.id));
  // the best overall leads the list: a product scored above it on less than half its weight known would sit above the
  // label, so it is only also considered, and the places follow the scores. Half of the kind's whole weight: the second
  // live run named a pair best overall on battery and weight alone, when no source measured noise cancelling or sound
  const listed = sparse ? scored : enough;
  const lead = listed.find((r) => r.share >= LABELLED - 1e-9);
  const above = new Set(lead ? listed.slice(0, listed.indexOf(lead)).map((r) => r.p.id) : []);
  const eligible = listed.filter((r) => !above.has(r.p.id));
  // the list across the price bands: the cheap band's best two and the premium band's best two kept first, the top
  // scores in the other places; the places still follow the scores
  const kept = new Set([
    ...eligible.filter((r) => bandOf(r) === "budget").slice(0, BAND_KEEP),
    ...eligible.filter((r) => bandOf(r) === "premium").slice(0, BAND_KEEP),
  ]);
  for (const r of eligible) {
    if (kept.size >= placesOf(opts)) break;
    kept.add(r);
  }
  const finalists = eligible.filter((r) => kept.has(r));
  if (sparse)
    for (const r of finalists) r.flags.push(`too little measured: ${r.measured} of ${counted.length} criteria`);
  const labels = new Map<string, Label[]>(finalists.map((r) => [r.p.id, []]));
  // a label needs half the kind's weight known at least: a product judged on one criterion is labelled for nothing
  const sure = new Set(finalists.filter((r) => r.share >= LABELLED - 1e-9).map((r) => r.p.id));
  const give = (id: string | undefined, label: Label) => {
    const held = id && sure.has(id) ? labels.get(id) : undefined;
    if (held && held.length < 2 && !held.some((l) => l.key === label.key && l.text === label.text)) held.push(label);
  };
  if (lead) {
    give(lead.p.id, { key: "overall", text: LABEL_WORDS.overall });
    const top = lead.score ?? 0;
    // a band's label: the best score in the band among those that may carry a label, over its floor. It may be the
    // best overall: "Best overall · Premium" says the best one is the dear one
    const bandLabel = (band: "premium" | "budget", floor: number) => {
      const r = finalists.find((x) => sure.has(x.p.id) && bandOf(x) === band && (x.score ?? 0) >= floor * top - 1e-9);
      if (r)
        give(r.p.id, {
          key: band,
          text: `${LABEL_WORDS[band]}${bands.get(r.p.id)?.by === "list" ? listWords(listCur) : ""}`,
        });
    };
    bandLabel("premium", FLOOR);
    bandLabel("budget", CHEAP_FLOOR);
    // best value compares prices in one currency: the region's when the lead or two finalists have one, else the one
    // most finalists' list prices share (a US review's dollars compare with each other, never with the region's)
    const regional = finalists.filter((r) => r.p.price !== null).length;
    const others = new Map<string, number>();
    for (const r of finalists)
      if (r.p.price === null && r.p.other) others.set(r.p.other.currency, (others.get(r.p.other.currency) ?? 0) + 1);
    const otherCur = [...others.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? "";
    const cur = lead.p.price !== null || regional >= 2 || !otherCur ? "" : otherCur;
    const cost = (r: (typeof finalists)[number]): number | null =>
      cur === "" ? r.p.price : r.p.price === null && r.p.other?.currency === cur ? r.p.other.price : null;
    // the quality floor: 70% of the top score. Ratio scaling sits every score higher than min-max did (the weakest of a
    // close list scores 55, not 0), so the first build's 60% let clearly weaker products carry Best value. The cheap
    // band never takes it: that band has its own pick, and value means quality per dollar above it
    const priced = finalists.filter(
      (r) =>
        r !== lead &&
        sure.has(r.p.id) &&
        cost(r) !== null &&
        bandOf(r) !== "budget" &&
        (r.score ?? 0) >= FLOOR * top - 1e-9,
    );
    // best value: the best score per dollar among those near the top and cheaper than the best overall; when none is
    // cheaper, among those 20% or more under the finalists' median price. It waits for a price
    const prices = finalists.flatMap((r) => cost(r) ?? []).sort((a, b) => a - b);
    const median = prices.length ? (prices[(prices.length - 1) >> 1] + prices[prices.length >> 1]) / 2 : null;
    const near = priced.filter(
      (r) => (r.score ?? 0) >= 0.9 * top && (cost(lead) === null || (cost(r) ?? 0) < (cost(lead) ?? 0)),
    );
    // with no price for the best overall there is nothing to be cheaper than: the best score per dollar among the priced
    // ones, two at least, or the label means nothing (the first build named a $1,895 parka best value alone)
    const pool =
      cost(lead) === null
        ? priced.length >= 2
          ? priced
          : []
        : near.length
          ? near
          : median === null
            ? []
            : priced.filter((r) => (cost(r) ?? 0) <= 0.8 * median);
    const value = [...pool].sort((a, b) => (b.score ?? 0) / (cost(b) ?? 1) - (a.score ?? 0) / (cost(a) ?? 1))[0];
    if (value) give(value.p.id, { key: "value", text: `${LABEL_WORDS.value}${cur === "" ? "" : listWords(cur)}` });
    // best for a need: the top on a criterion an implied need or my answer names, when that isn't the best overall
    for (const c of namedCriteria(need, answers)) {
      const on = scales.get(c.key);
      const best = finalists
        .filter((r) => sure.has(r.p.id) && on?.get(r.p.id) !== undefined)
        .sort((a, b) => (on?.get(b.p.id) ?? 0) - (on?.get(a.p.id) ?? 0))[0];
      if (best && best !== lead) give(best.p.id, { key: "for", text: `Best for ${c.label.toLowerCase()}` });
    }
  }
  const place = new Map(finalists.map((r, i) => [r.p.id, i + 1]));
  return rows.map((r) => ({
    id: r.p.id,
    score: r.score,
    place: place.get(r.p.id) ?? null,
    labels: labels.get(r.p.id) ?? [],
    out: place.has(r.p.id)
      ? ""
      : r.fails.length
        ? r.fails.join("; ")
        : r.score === null
          ? "no source measured it on these criteria"
          : thin.has(r.p.id)
            ? `too little measured to rank: ${r.measured} of ${counted.length} criteria`
            : above.has(r.p.id)
              ? `too little measured to rank above the best overall: ${r.measured} of ${counted.length} criteria`
              : `ranked below the list's ${LIST}`,
    flags: r.flags,
    coverage: r.coverage,
    band: bands.get(r.p.id)?.band ?? null,
    bandBy: bands.get(r.p.id)?.by ?? null,
  }));
}

// An editors' list: no measured score, so code ranks it by picks (the independent families among its testers and editors
// that picked a product), then by the order the merge first met it. Its score stays null, so no number on the page
// passes for a test result. The gates stay (a failed must-have or my budget sends a product to also considered);
// coverage doesn't apply, since nothing is scored. The bands and the list of twelve as on a tested list, the bands'
// best two by picks. The labels: Best overall to the most picks, two at least and more than any other product; Premium
// and Best cheap the same within their bands. No Best value (quality per dollar needs a measure of quality) and no best
// for a need (no criterion is measured): a list where each product has one pick shows its bands unlabelled
function rankPicks(
  need: Need,
  answers: Record<string, number>,
  products: RankProduct[],
  budget: number | null,
  opts: RankOpts,
): Ranked[] {
  const rows = products.map((p, i) => ({
    p,
    i,
    picks: p.evidence.picks ?? p.evidence.sources,
    ...gates(need, answers, p, budget),
  }));
  const { bands, listCur } = bandsOf(
    products,
    new Set(rows.filter((r) => !r.musts.length).map((r) => r.p.id)),
    opts.middle,
  );
  const bandOf = (r: (typeof rows)[number]) => bands.get(r.p.id)?.band ?? null;
  const eligible = rows.filter((r) => !r.fails.length).sort((a, b) => b.picks - a.picks || a.i - b.i);
  const kept = new Set([
    ...eligible.filter((r) => bandOf(r) === "budget").slice(0, BAND_KEEP),
    ...eligible.filter((r) => bandOf(r) === "premium").slice(0, BAND_KEEP),
  ]);
  for (const r of eligible) {
    if (kept.size >= placesOf(opts)) break;
    kept.add(r);
  }
  const finalists = eligible.filter((r) => kept.has(r));
  const labels = new Map<string, Label[]>(finalists.map((r) => [r.p.id, []]));
  const give = (id: string, label: Label) => {
    const held = labels.get(id);
    if (held && held.length < 2) held.push(label);
  };
  // a clear lead: two picks at least, and more than the next one
  const leader = (pool: typeof finalists) => {
    const [first, second] = pool;
    return first && first.picks >= 2 && (!second || first.picks > second.picks) ? first : undefined;
  };
  const lead = leader(finalists);
  if (lead) give(lead.p.id, { key: "overall", text: LABEL_WORDS.overall });
  for (const band of ["premium", "budget"] as const) {
    const r = leader(finalists.filter((x) => bandOf(x) === band));
    if (r)
      give(r.p.id, {
        key: band,
        text: `${LABEL_WORDS[band]}${bands.get(r.p.id)?.by === "list" ? listWords(listCur) : ""}`,
      });
  }
  const place = new Map(finalists.map((r, i) => [r.p.id, i + 1]));
  return rows.map((r) => ({
    id: r.p.id,
    score: null,
    place: place.get(r.p.id) ?? null,
    labels: labels.get(r.p.id) ?? [],
    out: place.has(r.p.id) ? "" : r.fails.length ? r.fails.join("; ") : `ranked below the list's ${LIST}`,
    flags: r.flags,
    coverage: 0,
    band: bands.get(r.p.id)?.band ?? null,
    bandBy: bands.get(r.p.id)?.by ?? null,
  }));
}

// the criteria no product has a value for, and the share of the kind's weight the others hold: under half, no label is
// earned, and the want page says what went unmeasured
export function unmeasured(
  need: Need,
  answers: Record<string, number>,
  products: Pick<RankProduct, "facts">[],
): { share: number; missing: Criterion[] } {
  const weights = weightsFor(need, answers);
  const missing = need.criteria.filter((c) => !products.some((p) => usable(p.facts[c.key]) !== null));
  const sum = (cs: Criterion[]) => cs.reduce((n, c) => n + (weights[c.key] ?? 0), 0);
  const whole = sum(need.criteria);
  return { share: whole > 0 ? (whole - sum(missing)) / whole : 0, missing };
}

// the top pick of a ranking: the best overall, else the first finalist
export const topOf = (ranked: Ranked[]): string | null =>
  ranked.find((r) => r.labels.some((l) => l.key === "overall"))?.id ?? ranked.find((r) => r.place === 1)?.id ?? null;

// the questions whose answer changes the top pick, my other answers held: each option ranked again (pure and cheap).
// A question none of whose options moves the top is noise on the page. On an editors' list no answer changes anything
// (nothing is weighed), so none is
export function deciding(
  need: Need,
  answers: Record<string, number>,
  products: RankProduct[],
  budget: number | null = null,
  opts: RankOpts = {},
): Set<string> {
  const out = new Set<string>();
  if (opts.basis === "editors") return out;
  for (const q of need.questions) {
    const tops = new Set(q.options.map((_, i) => topOf(rank(need, { ...answers, [q.key]: i }, products, budget))));
    if (tops.size > 1) out.add(q.key);
  }
  return out;
}
