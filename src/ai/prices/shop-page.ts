// The shop-page reader (v1.5, ported from the branch `shopping`'s store-page reader, its product checks left there:
// here the model sorts what a page is): what a shop's product page sells, at what price, read from the page's own
// data, never guessed. The page comes through the shared public fetch under an honest name; then the first of these
// that gives a price wins: Shopify's product JSON (only when the page shows the platform's own markers: every
// variant, a size or a colour, with its price), the page's JSON-LD (schema.org Product and Offer: the page's own
// product and its variants, a "related" product beside it left out), the price meta tags, microdata. A page that
// asks for a human check, turns the reader away or asks readers to stay off is a link with its reason, and so is a
// price in another currency. Politeness: robots.txt read once a day per site and obeyed, one request per site at a
// time and five seconds apart at least, a site that turned the reader away rested a day. No database here
// (scripts/boundaries.ts): the domain keeps what comes back.
import type { Stock } from "../../shared/prices.ts";
import { escapeRawBreaks } from "../client.ts";
import { asText, decode, fetchPublic, type PublicNet } from "../web.ts";

export const SHOP_AGENT = "personal-price-reader/1.0";
const HTML = "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5";
const MAX_PAGE = 4_000_000;
const OPTIONS = 8; // a page's variants kept at most

// one thing the page sells at one price: the product, or one of its variants (a size, a colour). from: the page gives
// only the low end of its options' prices (a range), so the price may not be the one I want
export type ShopOption = { name: string; price: number; regular: number | null; stock: Stock; from?: boolean };
// shop: the page is a shop's (a link worth showing) though it gave no price
export type ShopRead =
  | {
      ok: true;
      url: string;
      shop: string;
      name: string;
      currency: string;
      options: ShopOption[];
      about: string; // the page's own short description, for the model to tell a tester or a set from the product
    }
  | { ok: false; url: string; why: string; shop: boolean; title?: string };

export type ShopDeps = { currency: string; net?: PublicNet; pacer?: Pacer };

// ── Politeness ───────────────────────────────────────────────────────────────────────────────────────────────────

type Rule = { allow: boolean; path: string };
type Host = {
  last: number;
  restUntil: number;
  queue: Promise<unknown>;
  robots: { at: number; rules: Rule[]; delay: number } | null;
  reading: Promise<void> | null; // robots.txt on its way: the next page waits for it instead of asking again
};
const DAY = 86_400_000;

// one request per site at a time, gapMs apart at least (or the robots.txt's crawl delay when longer); a site that
// turned the reader away rests restMs; robots.txt read once a day per site. In memory: a restart starts afresh
export class Pacer {
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  gapMs: number;
  restMs: number;
  hosts = new Map<string, Host>();
  constructor(
    opts: { now?: () => number; sleep?: (ms: number) => Promise<void>; gapMs?: number; restMs?: number } = {},
  ) {
    this.now = opts.now ?? Date.now;
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.gapMs = opts.gapMs ?? 5000;
    this.restMs = opts.restMs ?? DAY;
  }
  private host(url: string): Host {
    const key = hostOf(url);
    let h = this.hosts.get(key);
    if (!h) {
      h = { last: Number.NEGATIVE_INFINITY, restUntil: 0, queue: Promise.resolve(), robots: null, reading: null };
      this.hosts.set(key, h);
    }
    return h;
  }
  resting(url: string): boolean {
    return this.host(url).restUntil > this.now();
  }
  rest(url: string): void {
    this.host(url).restUntil = this.now() + this.restMs;
  }
  // a request on the site: it waits for the one before and for the gap, then runs
  turn<T>(url: string, fn: () => Promise<T>): Promise<T> {
    const h = this.host(url);
    const gap = Math.max(this.gapMs, (h.robots?.delay ?? 0) * 1000);
    const run = h.queue.then(async () => {
      const wait = h.last + gap - this.now();
      if (wait > 0) await this.sleep(wait);
      try {
        return await fn();
      } finally {
        h.last = this.now();
      }
    });
    h.queue = run.catch(() => {});
    return run;
  }
  // whether the site's robots.txt lets this reader open the page: read once a day; one that can't be read allows it
  async allowed(url: string, net?: PublicNet): Promise<boolean> {
    const h = this.host(url);
    if (!h.reading && (!h.robots || this.now() - h.robots.at >= DAY))
      h.reading = this.turn(url, () =>
        fetchPublic(`${new URL(url).origin}/robots.txt`, {
          accept: "text/plain",
          agent: SHOP_AGENT,
          maxBytes: 500_000,
          net,
        }),
      )
        .then((got) => {
          h.robots = { at: this.now(), ...(got.ok ? parseRobots(got.text, SHOP_AGENT) : { rules: [], delay: 0 }) };
        })
        .finally(() => {
          h.reading = null;
        });
    if (h.reading) await h.reading;
    return robotsAllow(h.robots?.rules ?? [], new URL(url));
  }
}
export const PACER = new Pacer();

export const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

// the rules of robots.txt's group for this reader (its own name, else *), and its crawl delay in seconds
export function parseRobots(text: string, agent: string): { rules: Rule[]; delay: number } {
  const token = agent.split("/")[0].toLowerCase();
  const groups: { agents: string[]; rules: Rule[]; delay: number }[] = [];
  let open: { agents: string[]; rules: Rule[]; delay: number } | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "user-agent") {
      if (!open || open.rules.length || open.delay) {
        open = { agents: [], rules: [], delay: 0 };
        groups.push(open);
      }
      open.agents.push(value.toLowerCase());
    } else if (open && (key === "allow" || key === "disallow")) {
      if (value) open.rules.push({ allow: key === "allow", path: value });
    } else if (open && key === "crawl-delay") {
      const n = Number.parseFloat(value);
      if (Number.isFinite(n) && n > 0) open.delay = Math.min(n, 60);
    }
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && token.startsWith(a)));
  const pick = mine.length ? mine : groups.filter((g) => g.agents.includes("*"));
  return { rules: pick.flatMap((g) => g.rules), delay: Math.max(0, ...pick.map((g) => g.delay)) };
}

// the longest rule that matches the path wins, Allow on a tie; no rule allows
export function robotsAllow(rules: Rule[], url: URL): boolean {
  const path = `${url.pathname}${url.search}`;
  let best: Rule | null = null;
  for (const r of rules) {
    const re = new RegExp(
      `^${r.path
        .split("*")
        .map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
        .join(".*")
        .replace(/\\\$$/, "$")}`,
    );
    if (!re.test(path)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return best ? best.allow : true;
}

// ── What a page holds ────────────────────────────────────────────────────────────────────────────────────────────

// a shop's way of saying "show me you're human": generic markers, no site names. A page whose data holds a price
// isn't one, whatever its scripts say
const CHALLENGE =
  /just a moment\.\.\.|access denied|press (?:&amp;|&|and) hold|attention required|verify you are (?:a )?human|are you a robot|pardon our interruption|request unsuccessful|\/cdn-cgi\/challenge-platform|captcha-delivery|px-captcha/i;
export const isChallenge = (html: string) => CHALLENGE.test(html.slice(0, 8000)) || CHALLENGE.test(titleOf(html));
// the platform's own markers in the HTML; no site names
export const isShopify = (html: string) =>
  /cdn\.shopify\.com|Shopify\.theme|window\.Shopify\b|shopify-section|\/cdn\/shop\/|\.myshopify\.com/i.test(html);

const titleOf = (html: string) => asText(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "");
const attrsOf = (tag: string): Record<string, string> =>
  Object.fromEntries(
    [...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((m) => [
      m[1].toLowerCase(),
      decode(m[2] ?? m[3] ?? ""),
    ]),
  );
const metaOf = (html: string): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrsOf(m[0]);
    const key = (a.property ?? a.name ?? a.itemprop ?? "").toLowerCase();
    if (key && a.content !== undefined && !(key in out)) out[key] = a.content.trim();
  }
  return out;
};

// money as cents: a number of dollars, or a string with a sign, separators or a decimal comma. Only the first amount
// counts (a range, "49.99 - 59.99", gives its low end). With both marks, the last is the decimal one (1,299.00 and
// 1.299,00 are one price); a comma alone is thousands before groups of three (1,299), else decimal (12,5). A dot alone
// is decimal in a page's data, as schema.org writes it (29.990 is 29.99); in a page's words (words), a dot before
// groups of three is thousands (1.299 € and 1.299,- are 1299)
export function cents(v: unknown, words = false): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? Math.round(v * 100) : null;
  if (typeof v !== "string") return null;
  const first = /\d(?:[\d.,]|\s(?=\d{3}\b))*/.exec(v);
  if (!first) return null;
  let s = first[0].replace(/\s/g, "").replace(/[.,]+$/, "");
  const dot = s.lastIndexOf(".");
  const comma = s.lastIndexOf(",");
  if (dot >= 0 && comma >= 0) s = dot > comma ? s.replace(/,/g, "") : s.replace(/\./g, "").replace(",", ".");
  else if (comma >= 0) s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  else if (words && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number.parseFloat(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}

// schema.org's availability, or a meta tag's words; in stock means sold online, so in-store only is out
const STOCK: [RegExp, Stock][] = [
  [/preorder|presale|backorder/i, "preorder"],
  [/outofstock|soldout|discontinued|instoreonly|unavailable|out of stock|\boos\b/i, "out"],
  [/instock|limitedavailability|onlineonly|in stock|available/i, "in"],
];
// a page's words that say it can't be bought online now
const SAYS_OUT =
  /out of stock|sold out|currently unavailable|unavailable online|not available online|no longer available|épuisé|en rupture/i;
const stockOf = (v: unknown): Stock => {
  const s = String(v ?? "").replace(/https?:\/\/schema\.org\//gi, "");
  return STOCK.find(([re]) => re.test(s))?.[1] ?? "unknown";
};

type Offer = {
  price: number | null;
  regular: number | null;
  currency: string;
  stock: Stock;
  name: string;
  from: boolean; // an AggregateOffer's low end, its high end higher: a range, not one option's price
};
// group: the ids that make variants and a product written twice one product, and a listing's products several
type LdProduct = { name: string; offers: Offer[]; group: string[]; title: string };

const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null ? [] : [v]);
const str = (v: unknown): string =>
  typeof v === "string"
    ? v.trim()
    : typeof v === "number"
      ? String(v)
      : v && typeof v === "object"
        ? str((v as { name?: unknown }).name)
        : "";
const typesOf = (o: Record<string, unknown>) => asList(o["@type"]).map((t) => String(t).replace(/^.*[/#]/, ""));
// a name compared as letters only, accents and marks aside ("Fjällräven" is "Fjallraven")
export const letters = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

function offerOf(o: Record<string, unknown>): Offer[] {
  if (typesOf(o).includes("AggregateOffer")) {
    const inner = asList(o.offers).flatMap((x) =>
      x && typeof x === "object" ? offerOf(x as Record<string, unknown>) : [],
    );
    if (inner.length) return inner;
    const low = cents(o.lowPrice ?? o.price);
    const high = cents(o.highPrice);
    return [
      {
        price: low,
        regular: null,
        currency: str(o.priceCurrency).toUpperCase(),
        stock: stockOf(o.availability),
        name: "",
        from: low !== null && high !== null && high > low,
      },
    ];
  }
  const specs = asList(o.priceSpecification).filter(
    (x): x is Record<string, unknown> => Boolean(x) && typeof x === "object",
  );
  const struck = specs.find((s) => /strikethrough|listprice|msrp|regular/i.test(String(s.priceType ?? "")));
  const plainSpec = specs.find((s) => s !== struck && s.price !== undefined);
  return [
    {
      price: cents(o.price ?? plainSpec?.price),
      regular: struck ? cents(struck.price) : null,
      currency: (str(o.priceCurrency) || str(plainSpec?.priceCurrency) || str(struck?.priceCurrency)).toUpperCase(),
      stock: stockOf(o.availability),
      name: str(o.name),
      from: false,
    },
  ];
}

// every Product (and each variant of a ProductGroup) the page's JSON-LD holds, with its offers and the ids of the group
// it belongs to: its ProductGroup's (by nesting, or the group's id it names), its own name and its codes
export function readJsonLd(html: string): LdProduct[] {
  const found: LdProduct[] = [];
  let nests = 0;
  const walk = (v: unknown, depth: number, parent?: { group: string[]; title: string }) => {
    if (depth > 8 || !v || typeof v !== "object") return;
    if (Array.isArray(v)) {
      for (const x of v) walk(x, depth + 1);
      return;
    }
    const o = v as Record<string, unknown>;
    const types = typesOf(o);
    if (types.includes("Product") || types.includes("ProductGroup")) {
      const variants = asList(o.hasVariant);
      const isGroup = types.includes("ProductGroup") || variants.length > 0;
      const of = o.isVariantOf && typeof o.isVariantOf === "object" ? (o.isVariantOf as Record<string, unknown>) : null;
      const group = [
        ...(parent?.group ?? []),
        ...(isGroup ? [`nest:${++nests}`, `id:${str(o["@id"])}`] : []),
        `id:${str(o.productGroupID)}`,
        `id:${str(o.inProductGroupWithID)}`,
        ...(of ? [`id:${str(of["@id"])}`, `id:${str(of.productGroupID)}`] : [`id:${str(o.isVariantOf)}`]),
        `name:${letters(str(o.name))}`,
        ...[o.sku, o.mpn].map((c) => `code:${str(c).toLowerCase()}`),
      ].filter((id) => !/:$/.test(id));
      const title = parent?.title || (isGroup ? str(o.name) : of ? str(of.name) : "") || str(o.name);
      const offers = asList(o.offers).flatMap((x) =>
        x && typeof x === "object" ? offerOf(x as Record<string, unknown>) : [],
      );
      // a group whose variants carry their own prices gives none itself: its own offer is their range
      const variantsPriced = variants.some(
        (x) => x && typeof x === "object" && asList((x as Record<string, unknown>).offers).length > 0,
      );
      if (!variants.length || (offers.length && !variantsPriced))
        found.push({ name: str(o.name), offers, group, title });
      for (const x of variants)
        if (x && typeof x === "object")
          walk(x, depth + 1, {
            group: group.filter((id) => !id.startsWith("name:") && !id.startsWith("code:")),
            title,
          });
      return;
    }
    for (const k of ["@graph", "mainEntity", "itemListElement", "item"]) if (k in o) walk(o[k], depth + 1);
  };
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    const raw = m[1]
      .replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, "")
      .replace(/^\s*<!--|-->\s*$/g, "")
      .trim();
    for (const text of [raw, escapeRawBreaks(raw)]) {
      try {
        walk(JSON.parse(text), 0);
        break;
      } catch {
        // the next way of reading it, or nothing from this block
      }
    }
  }
  return found;
}

// the page's JSON-LD products as products: variants of one group (sizes, colours) and a product written twice are one;
// a listing's products stay several
export function groupsOf(products: LdProduct[]): LdProduct[][] {
  const out: { ids: Set<string>; members: LdProduct[] }[] = [];
  for (const p of products) {
    const hits = out.filter((g) => p.group.some((id) => g.ids.has(id)));
    const into = hits[0] ?? { ids: new Set<string>(), members: [] };
    if (!hits.length) out.push(into);
    into.members.push(p);
    for (const id of p.group) into.ids.add(id);
    for (const other of hits.slice(1)) {
      into.members.push(...other.members);
      for (const id of other.ids) into.ids.add(id);
      out.splice(out.indexOf(other), 1);
    }
  }
  return out.map((g) => g.members);
}

export function readMeta(html: string): { offer: Offer | null; name: string } {
  const m = metaOf(html);
  const sale = cents(m["product:sale_price:amount"]);
  const list = cents(m["product:price:amount"] ?? m["og:price:amount"]);
  const price = sale ?? list;
  const regular = cents(m["product:original_price:amount"]) ?? (sale && list && list > sale ? list : null);
  return {
    offer:
      price === null
        ? null
        : {
            price,
            regular: regular && regular > price ? regular : null,
            currency: (
              m["product:price:currency"] ??
              m["og:price:currency"] ??
              m["product:sale_price:currency"] ??
              ""
            ).toUpperCase(),
            stock: stockOf(m["product:availability"] ?? m["og:availability"]),
            name: "",
            from: false,
          },
    name: m["og:title"] ?? m["twitter:title"] ?? "",
  };
}

export function readMicrodata(html: string): { offer: Offer | null; name: string } {
  const prop = (name: string): string[] => {
    const out: string[] = [];
    for (const m of html.matchAll(
      new RegExp(`<([a-z0-9]+)\\b[^>]*itemprop\\s*=\\s*["']${name}["'][^>]*>([^<]*)`, "gi"),
    )) {
      const a = attrsOf(m[0]);
      out.push(decode(a.content ?? a.href ?? a.value ?? m[2] ?? "").trim());
    }
    return out.filter(Boolean);
  };
  // a price in an attribute (content, value) is data; one in the element's own words reads as words
  const priceOf = (name: string): number | null => {
    for (const m of html.matchAll(
      new RegExp(`<([a-z0-9]+)\\b[^>]*itemprop\\s*=\\s*["']${name}["'][^>]*>([^<]*)`, "gi"),
    )) {
      const a = attrsOf(m[0]);
      const data = a.content ?? a.value;
      const got = data !== undefined ? cents(decode(data)) : cents(decode(m[2] ?? ""), true);
      if (got !== null) return got;
    }
    return null;
  };
  const price = priceOf("price") ?? priceOf("lowPrice");
  return {
    offer:
      price === null
        ? null
        : {
            price,
            regular: null,
            currency: (prop("priceCurrency")[0] ?? "").toUpperCase(),
            stock: stockOf(prop("availability")[0]),
            name: "",
            from: false,
          },
    name: prop("name")[0] ?? "",
  };
}

// ── Reading one shop page ────────────────────────────────────────────────────────────────────────────────────────

// whether a site's robots.txt lets this reader ask for an address: what the shared fetch asks before each one
const allowOf = (deps: ShopDeps, pacer: Pacer) => (url: string) => pacer.allowed(url, deps.net);

// Shopify's own addresses for a product page: its product JSON, by the handle in the address (also
// /collections/<x>/products/<handle>), and its cart, both under the page's root, the part of its path before them. A
// shop's market for the region lives there ("/en-ca"), and the shop's top answers its main market's prices
function shopifyAt(page: string): { product: string; cart: string } | null {
  const u = new URL(page);
  const m = /^(.*?)\/(?:collections\/[^/]+\/)?products\/([^/?#]+)/.exec(u.pathname);
  return m ? { product: `${u.origin}${m[1]}/products/${m[2]}.js`, cart: `${u.origin}${m[1]}/cart.js` } : null;
}

// Shopify's product JSON: every variant, its price in whole cents, no currency; the one in ?variant= first. Asked only
// when the site's robots.txt allows it, as every request here is
async function shopifyOptions(at: string, first: string | null, deps: ShopDeps, pacer: Pacer): Promise<ShopOption[]> {
  if (!(await pacer.allowed(at, deps.net))) return [];
  const got = await pacer.turn(at, () =>
    fetchPublic(at, { accept: "application/json", agent: SHOP_AGENT, net: deps.net, allow: allowOf(deps, pacer) }),
  );
  if (!got.ok) return [];
  let product: { title?: unknown; variants?: unknown };
  try {
    product = JSON.parse(got.text) as typeof product;
  } catch {
    return [];
  }
  type V = { id?: unknown; price?: unknown; compare_at_price?: unknown; available?: unknown; title?: unknown };
  const variants = asList(product.variants).filter((v): v is V => Boolean(v) && typeof v === "object");
  // whole cents in the .js answer (12900 is 129.00); a string with a decimal point is dollars
  const money = (x: unknown): number | null =>
    typeof x === "number"
      ? Number.isInteger(x) && x > 0
        ? x
        : null
      : typeof x === "string" && x.includes(".")
        ? cents(x)
        : null;
  const title = str(product.title);
  const options: ShopOption[] = [];
  for (const v of [...variants].sort((a, b) => Number(str(b.id) === first) - Number(str(a.id) === first))) {
    const price = money(v.price);
    if (price === null) continue;
    const compare = money(v.compare_at_price);
    const own = str(v.title);
    options.push({
      // a product sold one way has one variant, which Shopify calls "Default Title"
      name: own && !/^default title$/i.test(own) ? `${title} – ${own}` : title,
      price,
      regular: compare && compare > price ? compare : null,
      stock: v.available === true ? "in" : v.available === false ? "out" : "unknown",
    });
  }
  return options.slice(0, OPTIONS);
}

// a shop's own cart, under the page's root, for the currency a Shopify page didn't say: the last way, since a shop's
// robots.txt usually keeps readers off its cart, and then it isn't asked
async function shopifyCurrency(cart: string, deps: ShopDeps, pacer: Pacer): Promise<string> {
  if (!(await pacer.allowed(cart, deps.net))) return "";
  const got = await pacer.turn(cart, () =>
    fetchPublic(cart, { accept: "application/json", agent: SHOP_AGENT, net: deps.net, allow: allowOf(deps, pacer) }),
  );
  if (!got.ok) return "";
  try {
    return str((JSON.parse(got.text) as { currency?: unknown }).currency).toUpperCase();
  } catch {
    return "";
  }
}

export async function readShopPage(url: string, deps: ShopDeps): Promise<ShopRead> {
  const pacer = deps.pacer ?? PACER;
  const fail = (why: string, shop: boolean): ShopRead => ({ ok: false, url, why, shop });
  try {
    new URL(url);
  } catch {
    return fail("its address can't be read", false);
  }
  if (!(await pacer.allowed(url, deps.net)))
    return fail("the shop's robots.txt asks readers to stay off this page", true);
  if (pacer.resting(url)) return fail("the shop turned the reader away lately, so kestrel rests it a day", true);
  // robots.txt is asked before each address the page moves to, too: the shared fetch asks it, a move to another site
  // reading that site's (allowOf)
  const page = await pacer.turn(url, () =>
    fetchPublic(url, {
      accept: HTML,
      agent: SHOP_AGENT,
      maxBytes: MAX_PAGE,
      net: deps.net,
      allow: allowOf(deps, pacer),
    }),
  );
  if (!page.ok) {
    if (page.status === 403 || page.status === 429) {
      pacer.rest(url);
      return fail(`the shop turned the reader away (it answered ${page.status})`, true);
    }
    if (/robots\.txt/.test(page.why)) return fail("the shop's robots.txt asks readers to stay off this page", true);
    return fail(`the page didn't open (${page.why})`, false);
  }
  return readShopHtml({ from: url, url: page.url, text: page.text }, deps);
}

// a page in hand, read: from, the address asked for; url, where its redirects ended; text, its HTML
export async function readShopHtml(
  page: { from: string; url: string; text: string },
  deps: ShopDeps,
): Promise<ShopRead> {
  const pacer = deps.pacer ?? PACER;
  const html = page.text;
  const meta = metaOf(html);
  const h1 = asText(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] ?? "");
  const title = meta["og:title"] || h1 || titleOf(html);
  const fail = (why: string, shop: boolean): ShopRead => ({ ok: false, url: page.url, why, shop, title });
  const ld = readJsonLd(html);
  const tags = readMeta(html);
  const micro = readMicrodata(html);
  const priced = ld.filter((p) => p.offers.some((o) => o.price !== null));
  const dataPrice = priced.length > 0 || tags.offer !== null || micro.offer !== null;
  if (isChallenge(html) && (!dataPrice || html.length < 20_000)) {
    pacer.rest(page.from);
    // its title is the check's ("Just a moment..."), never the product's: the link keeps the search's title
    return { ok: false, url: page.url, why: "the shop asked for a human check", shop: true };
  }
  const shop = meta["og:site_name"] || hostOf(page.url);
  const about = (meta["og:description"] || meta.description || "").replace(/\s+/g, " ").slice(0, 240);
  // the page's currency: mine when any price on it is in mine (a page can list two), else the first it names
  const named = [
    ...priced.flatMap((p) => p.offers.map((o) => o.currency)),
    tags.offer?.currency,
    micro.offer?.currency,
    meta["product:price:currency"],
    meta["og:price:currency"],
    // a Shopify page's script says which currency it shows ("Shopify.currency = {"active":"CAD"…}")
    /Shopify\.currency\s*=\s*\{[^}]*?"active"\s*:\s*"([A-Za-z]{3})"/.exec(html)?.[1],
  ]
    .map((c) => (c ?? "").toUpperCase())
    .filter(Boolean);
  const pageCurrency = named.includes(deps.currency) ? deps.currency : (named[0] ?? "");
  // out of stock in the data only counts when the page's words say it too: a page whose data says OutOfStock until its
  // scripts ask the shop's stock service, and whose words say nothing, has a stock kestrel can't tell (the old reader's
  // first live run read three products as out of stock this way; the one whose page said so was)
  const words = asText(html);
  const stock = (s: Stock): Stock => (s === "out" && !SAYS_OUT.test(words) ? "unknown" : s);
  const done = (name: string, currency: string, options: ShopOption[]): ShopRead => {
    if (!currency) return fail("the page doesn't say its currency", true);
    if (currency !== deps.currency) return fail(`its prices are in ${currency}, not ${deps.currency}`, true);
    return {
      ok: true,
      url: page.url,
      shop,
      name: name || title,
      currency,
      options: options.map((o) => ({ ...o, stock: stock(o.stock), from: o.from ?? false })),
      about,
    };
  };

  // 1. Shopify, only when the page shows it is a Shopify shop: asked under the root of the page the reader ended on,
  // so its prices are in the page's market
  const at = isShopify(html) ? shopifyAt(page.url) : null;
  if (at) {
    const options = await shopifyOptions(at.product, new URL(page.from).searchParams.get("variant"), deps, pacer);
    if (options.length) {
      const currency = pageCurrency || (await shopifyCurrency(at.cart, deps, pacer));
      return done(title, currency, options);
    }
  }
  // 2. JSON-LD: the page's own product, each variant or offer with a price; a "related" product beside it never gives
  // one. The page's own is the group whose name its title or heading holds, the longest such name winning (a related
  // "Brisk K2" never beats "Brisk K2 Kettle 1.7 L"); when no name is held, the shortest name that holds the title (an
  // accessory's "Brisk K2 Kettle Descaler" never beats the kettle's own); else the first
  if (priced.length) {
    const groups = groupsOf(priced);
    const heads = [title, h1, titleOf(html)].map(letters).filter((t) => t.length >= 3);
    const names = (g: LdProduct[]) => g.map((p) => letters(p.title || p.name)).filter((n) => n.length >= 3);
    const held = (g: LdProduct[]) =>
      Math.max(
        0,
        ...names(g)
          .filter((n) => heads.some((t) => t.includes(n)))
          .map((n) => n.length),
      );
    const holding = (g: LdProduct[]) =>
      Math.min(
        Number.POSITIVE_INFINITY,
        ...names(g)
          .filter((n) => heads.some((t) => n.includes(t)))
          .map((n) => n.length),
      );
    const byHeld = groups.reduce((best, g) => (held(g) > held(best) ? g : best), groups[0]);
    const own =
      held(byHeld) > 0 ? byHeld : groups.reduce((best, g) => (holding(g) < holding(best) ? g : best), groups[0]);
    const theirs = own.flatMap((p) => p.offers.map((o) => o.currency)).filter(Boolean);
    const currency = theirs.includes(deps.currency) ? deps.currency : theirs[0] || pageCurrency;
    const options: ShopOption[] = [];
    for (const p of own)
      for (const o of p.offers) {
        if (o.price === null || (o.currency && o.currency !== currency)) continue;
        const name = o.name || p.name || p.title;
        if (options.some((x) => x.name === name && x.price === o.price)) continue;
        options.push({
          name,
          price: o.price,
          regular: o.regular && o.regular > o.price ? o.regular : null,
          stock: o.stock,
          from: o.from,
        });
      }
    if (options.length) return done(own[0].title || own[0].name, currency, options.slice(0, OPTIONS));
  }
  // 3. the price meta tags, then 4. microdata: one price for the page
  for (const o of [tags.offer, micro.offer]) {
    if (o?.price == null) continue;
    // the page's name: its own title or heading before microdata's first name, which is often a breadcrumb's "Home"
    const name = tags.name || title || micro.name;
    return done(name, o.currency || pageCurrency, [{ name, price: o.price, regular: o.regular, stock: o.stock }]);
  }
  // a shop's page whose price only its scripts draw: a product in its data, the platform's markers, or a product's
  // meta tags; any other page is no shop's (an article, a review), left out
  const shopLike = ld.length > 0 || isShopify(html) || /product/i.test(meta["og:type"] ?? "");
  return fail("its price isn't in the page's data (its scripts draw it)", shopLike);
}
