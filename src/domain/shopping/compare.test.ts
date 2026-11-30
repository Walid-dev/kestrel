// Compare's searches and its page budget, on made-up hosts: a search for each tier (best, premium, value, cheap), nine
// at most, nothing of mine in any of them, a tier's word kept whatever my note says and never counted as a product
// word; twelve pages read, the best searches' six first, then two from each tier, a short tier's room passed on. A kind
// none of whose own sources tests searches the testers and editors its groups meet, in turn; an editor's page is read
// after the testers' and before an unknown host's. The shipped source and region files read.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Hit } from "../../ai/web.ts";
import type { Need } from "../../shared/shopping.ts";
import { gatherReviews, type Planned, planSearches, readOrder } from "./compare.ts";
import { MADE_UP_NEED } from "./made-up.ts";
import { type Host, loadHosts, loadRegion, type Region } from "./region.ts";
import { scrubContext, withWords } from "./scrub.ts";

const REGION: Region = {
  key: "xx",
  name: "Made-up",
  currency: "CAD",
  searchWords: "made-up",
  stores: [],
  brandStores: {},
  tagRules: {},
  linkTools: [],
  modelRules: [],
  reviewSources: [],
};
const HOSTS: Host[] = [
  { host: "labs.example", tier: "A", access: "plain" },
  { host: "bench.example", tier: "A", access: "plain" },
  { host: "handson.example", tier: "B", access: "plain" },
  { host: "forum.example", tier: "C", access: "plain" },
  { host: "paywall.example", tier: "A", access: "paywalled" },
  { host: "hands2.example", tier: "B", access: "plain" },
];
const NEED: Need = { ...MADE_UP_NEED, sources: HOSTS.map((h) => h.host) };
const ctxOf = (want: { words: string; budget: number | null; note: string }, need: Need) =>
  withWords(scrubContext(want, need), [need.name, ...(need.words ?? [])]);

test("each tier has its search: best, premium, value and cheap; my budget and note are in none; nine at most", () => {
  // a note that says "value" and "premium": the tier searches keep their word, whatever my note says
  const want = { words: "a robot vacuum for pet hair under $600", budget: 600, note: "I value quiet, premium feel" };
  const planned = planSearches(NEED, REGION, HOSTS, ctxOf(want, NEED), 2026);
  assert.deepEqual(planned, [
    { q: "site:labs.example best robot vacuum pet hair", group: "best" },
    { q: "site:bench.example best robot vacuum pet hair", group: "best" },
    { q: "site:paywall.example best robot vacuum pet hair", group: "best" },
    { q: "site:handson.example best robot vacuum pet hair", group: "best" },
    { q: "best robot vacuum pet hair 2026", group: "best" },
    { q: "best robot vacuum pet hair made-up", group: "best" },
    { q: "best premium robot vacuum pet hair", group: "premium" },
    { q: "best value robot vacuum pet hair", group: "value" },
    { q: "best cheap robot vacuum pet hair", group: "cheap" },
  ]);
  assert.ok(planned.every((p) => !/600|budget|quiet|feel/i.test(p.q)));
  // a tier's word is never a product word: a query left with it alone never goes out
  const money: Need = { ...NEED, searchWords: "under $600" };
  assert.deepEqual(
    planSearches(money, REGION, HOSTS, ctxOf({ words: "under $600", budget: null, note: "" }, money), 2026),
    [],
  );
});

test("twelve pages read: the best searches' six, two from each tier, and a short tier's room goes to the next", async () => {
  const hit = (url: string): Hit => ({ title: url, url, snippet: "" });
  const best = (i: number) => [1, 2, 3].map((j) => hit(`https://best${i}-${j}.example/`));
  const answers = new Map<string, Hit[]>([
    ...[1, 2, 3, 4, 5].map((i): [string, Hit[]] => [`best ${i}`, best(i)]),
    // the sixth best search finds a tier A page: it leads the best searches' six
    ["best 6", [hit("https://labs.example/best"), ...best(6).slice(1)]],
    ["premium", [1, 2, 3].map((j) => hit(`https://premium-${j}.example/`))],
    // a page the first best search found keeps that search's group
    ["value", [hit("https://best1-1.example/"), hit("https://value-2.example/"), hit("https://value-3.example/")]],
    // the cheap search is short: one page
    ["cheap", [hit("https://cheap-1.example/")]],
  ]);
  const queries: Planned[] = [
    ...[1, 2, 3, 4, 5, 6].map((i) => ({ q: `best ${i}`, group: "best" as const })),
    { q: "premium", group: "premium" },
    { q: "value", group: "value" },
    { q: "cheap", group: "cheap" },
  ];
  const steps: string[] = [];
  const got = await gatherReviews(queries, HOSTS, {
    search: async (q) => answers.get(q) ?? [],
    read: async () => "a made-up review page that reads well enough to count. ".repeat(10),
    onStep: (s) => steps.push(s),
  });
  assert.deepEqual(
    got.pages.map((p) => p.url),
    [
      "https://labs.example/best",
      "https://best1-1.example/",
      "https://best1-2.example/",
      "https://best1-3.example/",
      "https://best2-1.example/",
      "https://best2-2.example/",
      "https://premium-1.example/",
      "https://premium-2.example/",
      "https://value-2.example/",
      "https://value-3.example/",
      "https://cheap-1.example/",
      // the cheap search's free room: the next try, the best searches' seventh page
      "https://best2-3.example/",
    ],
  );
  assert.ok(steps.includes("Reading reviews (12 pages at most)"), steps.join(" | "));
});

test("a kind none of whose own sources tests searches the testers and editors its groups meet; a starter keeps its own", () => {
  const hosts: Host[] = [
    ...HOSTS,
    { host: "gearlab.example", tier: "A", access: "plain", groups: ["outerwear", "footwear"] },
    { host: "trail.example", tier: "B", access: "plain", groups: ["outerwear"] },
    { host: "field.example", tier: "B", access: "plain", groups: ["outerwear"] },
    { host: "style.example", tier: "E", access: "plain", groups: ["clothing", "outerwear"] },
    { host: "shut.example", tier: "E", access: "blocked", groups: ["clothing"] },
    { host: "sofas.example", tier: "E", access: "plain", groups: ["furniture"] },
    { host: "local-style.example", tier: "E", access: "plain", groups: ["clothing"] },
  ];
  const region: Region = { ...REGION, reviewSources: [hosts[hosts.length - 1]] };
  // a drafted sweater kind with no sources of its own: a tester and an editor in turn, the region's own editor first;
  // never a blocked host, never one whose groups don't meet the kind's
  const sweater: Need = {
    ...NEED,
    name: "Wool sweater",
    searchWords: "wool sweater",
    sources: [],
    storeGroups: ["clothing", "outerwear"],
  };
  const sites = (need: Need) =>
    planSearches(need, region, hosts, ctxOf({ words: "a wool sweater", budget: null, note: "" }, need), 2026)
      .filter((p) => p.q.startsWith("site:"))
      .map((p) => p.q.split(" ")[0].slice(5));
  assert.deepEqual(sites(sweater), ["gearlab.example", "local-style.example", "trail.example", "style.example"]);
  // an editor of its own takes a slot first; the free ones go to the groups' testers and editors
  assert.deepEqual(sites({ ...sweater, sources: ["style.example"] }), [
    "style.example",
    "gearlab.example",
    "local-style.example",
    "trail.example",
  ]);
  // a kind with a tester of its own keeps its own sources, as a starter does
  assert.deepEqual(sites({ ...sweater, sources: ["handson.example"] }), ["handson.example"]);
  assert.deepEqual(sites(NEED), ["labs.example", "bench.example", "paywall.example", "handson.example"]);
});

test("an editor's page is read after the testers' and before an unknown host's; a blocked editor is never read", () => {
  const hosts: Host[] = [
    ...HOSTS,
    { host: "style.example", tier: "E", access: "plain" },
    { host: "shut.example", tier: "E", access: "blocked" },
  ];
  const hit = (url: string): Hit => ({ title: url, url, snippet: "" });
  const order = readOrder(
    ["https://unknown.example/a", "https://style.example/b", "https://shut.example/c", "https://handson.example/d"]
      .concat("https://labs.example/e")
      .map(hit),
    hosts,
  );
  assert.deepEqual(
    order.map((h) => new URL(h.url).hostname),
    ["labs.example", "handson.example", "style.example", "unknown.example"],
  );
});

test("the shipped source and region files read: editors with their groups, blocked and never hosts, Canada's item", () => {
  const region = loadRegion();
  const hosts = loadHosts(region);
  assert.equal(region.wikidata, "Q16");
  const editors = hosts.filter((h) => h.tier === "E" && h.access === "plain");
  assert.ok(editors.length >= 26, String(editors.length));
  assert.ok(editors.every((h) => (h.groups ?? []).length > 0 && h.family));
  // Canada's own editors come with the region, after the file's
  assert.ok(region.reviewSources.some((h) => h.tier === "E" && h.host === "ca.style.yahoo.com"));
  assert.ok(hosts.some((h) => h.tier === "E" && h.access === "blocked"));
  assert.ok(hosts.some((h) => h.tier === "never" && h.host === "buzzfeed.com"));
  // the outdoor testers meet a jacket kind by their groups
  assert.ok(hosts.find((h) => h.host === "outdoorgearlab.com")?.groups?.includes("outerwear"));
});
