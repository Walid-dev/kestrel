// A brand's own store (v1.3), the one kind of store kestrel reads without the region file listing it in its stores.
// Trusted two ways: the region file's brandStores lists it (checked by hand: read as it is, and Wikidata never asked
// about that brand), or Wikidata names its domain as the brand's official website (src/ai/shopping/wikidata.ts). The
// answers are kept per region and brand with their date, and asked again after 90 days; "Wikidata doesn't know it" is
// an answer too, kept and dated. A failure of any kind is never kept: the brand stays unverified this time, and the
// run's notes say so. Only the brand's name leaves the computer, scrubbed on its own before the request is built, and
// only with shopping.read on. A brand that is neither listed nor known stays a search link, as before. Only this
// folder writes brand_sites; the process log names no brand.
import type { DatabaseSync } from "node:sqlite";
import { onSites } from "../../ai/shopping/product-data.ts";
import { foldBrand, type Looked, regionPath } from "../../ai/shopping/wikidata.ts";
import { hostOf, type Region } from "./region.ts";
import { type ScrubContext, scrubQuery } from "./scrub.ts";

const DAY = 86_400_000;
export const ASK_AGAIN_DAYS = 90;

// a brand's store as kestrel knows it. how: the region file lists it; Wikidata names it; or Wikidata doesn't know the
// brand (or names no website that is a store), which leaves no store to read
export type BrandSite = {
  brand: string;
  how: "region" | "wikidata" | "unknown";
  store: string; // its address: the front page kestrel links to, the region's first; "" when none is known
  domains: string[]; // the official set: a page or a search hit belongs to the brand only on one of these sites
  path: string; // the store's part for the region ("/ca/en/"): a hit counts only under it; "" for none
  local: boolean; // the store is the region's own
  readable: boolean; // kestrel may read its pages: a store the region file lists as a link stays a link
  checked: string | null; // when Wikidata answered; null for the region file's
};

// a store the region file lists as a link store stays a link, however the brand's store was found (the region file's
// brandStores or Wikidata): the region file chose not to read it, as it turns automated readers away
const linkOnly = (region: Pick<Region, "stores">, url: string): boolean =>
  region.stores.some((s) => s.read === "link" && onSites(url, [s.domain.replace(/^www\./, "").toLowerCase()]));

// the region file's brand store, by the brand's letters
export function listedSite(region: Region, brand: string): BrandSite | null {
  const want = foldBrand(brand);
  const entry = Object.entries(region.brandStores).find(([b]) => foldBrand(b) === want);
  if (!want || !entry) return null;
  const domain = entry[1].replace(/^www\./, "").toLowerCase();
  return {
    brand,
    how: "region",
    store: `https://${domain}/`,
    domains: [domain],
    path: "",
    local: true,
    readable: !linkOnly(region, `https://${domain}/`),
    checked: null,
  };
}

// the brand's answer kept for the region, whatever its age
export function keptSite(db: DatabaseSync, region: Pick<Region, "key" | "stores">, brand: string): BrandSite | null {
  const r = db.prepare("SELECT * FROM brand_sites WHERE region = ? AND brand = ?").get(region.key, foldBrand(brand)) as
    | Record<string, unknown>
    | undefined;
  if (!r) return null;
  const store = String(r.store ?? "");
  let domains: string[] = [];
  try {
    domains = (JSON.parse(String(r.domains ?? "[]")) as unknown[]).filter((d): d is string => typeof d === "string");
  } catch {
    domains = [];
  }
  return {
    brand,
    how: store && r.entity ? "wikidata" : "unknown",
    store,
    domains,
    path: store ? regionPath(store, region.key) : "",
    local: Number(r.local) === 1,
    readable: Boolean(store) && !linkOnly(region, store),
    checked: String(r.checked),
  };
}

// the brand's store as kestrel knows it without asking anyone: the region file's, else the answer kept (one mode's
// first offers and Find offers use this, and ask nothing)
export const knownSite = (db: DatabaseSync, region: Region, brand: string): BrandSite | null =>
  brand.trim() ? (listedSite(region, brand) ?? keptSite(db, region, brand)) : null;

function keep(db: DatabaseSync, region: Pick<Region, "key">, brand: string, looked: Looked, now: Date): void {
  if (!looked.ok) return;
  const f = looked.found;
  db.prepare(
    `INSERT INTO brand_sites (region, brand, name, entity, domains, store, local, checked) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (region, brand) DO UPDATE SET name = excluded.name, entity = excluded.entity, domains = excluded.domains,
     store = excluded.store, local = excluded.local, checked = excluded.checked`,
  ).run(
    region.key,
    foldBrand(brand),
    f?.name ?? "",
    f?.entity ?? "",
    JSON.stringify(f?.domains ?? []),
    f?.store ?? "",
    f?.local ? 1 : 0,
    now.toISOString(),
  );
}

// one run's lookups: a 429 stops them for the rest of the run; at most `max` new brands asked
export type Lookups = { stopped: boolean; asked: number; max: number };
export const lookups = (max: number): Lookups => ({ stopped: false, asked: 0, max });

export type BrandDeps = {
  now: Date;
  read: boolean; // shopping.read: with it off there is no lookup (a made-up folder never asks Wikidata)
  scrub: ScrubContext; // the want's: the brand's name goes through it alone before it leaves
  look?: (brand: string) => Promise<Looked>; // the lookup (Wikidata, then the store's front page)
  session?: Lookups;
};
// what finding a brand's store gave: the store (null when none is known), whether it asked, and why it couldn't
export type BrandFound = { site: BrandSite | null; asked: boolean; failed: string };

// the brand's store: the region file's first; then the answer kept, while under 90 days old; then, with reading on and
// the run's lookups not spent, Wikidata, its answer kept with its date. A failure keeps nothing and says why
export async function brandSite(db: DatabaseSync, region: Region, brand: string, deps: BrandDeps): Promise<BrandFound> {
  const listed = listedSite(region, brand);
  if (listed) return { site: listed, asked: false, failed: "" };
  const kept = keptSite(db, region, brand);
  const fresh = kept?.checked && deps.now.getTime() - Date.parse(kept.checked) < ASK_AGAIN_DAYS * DAY;
  if (kept && fresh) return { site: kept, asked: false, failed: "" };
  const session = deps.session ?? lookups(1);
  if (!deps.read || !deps.look || session.stopped || session.asked >= session.max)
    return { site: kept, asked: false, failed: "" };
  // only the brand's name leaves the computer, through the scrub on its own; a name the scrub would change holds
  // something of mine, and is never sent
  const name = brand.trim();
  const words = name
    .toLowerCase()
    .split(/[^a-z0-9à-ÿ]+/)
    .filter(Boolean);
  if (scrubQuery(name, { ...deps.scrub, keep: [...deps.scrub.keep, ...words] }) !== name)
    return { site: kept, asked: false, failed: "its name holds something of mine, so it wasn't looked up" };
  session.asked++;
  const looked = await deps.look(name);
  if (!looked.ok) {
    if (looked.why === "limited") session.stopped = true;
    return {
      site: kept,
      asked: true,
      failed: looked.why === "limited" ? "Wikidata asked kestrel to wait" : "Wikidata couldn't be reached",
    };
  }
  keep(db, region, brand, looked, deps.now);
  return { site: keptSite(db, region, brand), asked: true, failed: "" };
}

// a page or a search hit on the brand's store: on its official set, and under its region path when it has one
export function onBrandStore(url: string, site: Pick<BrandSite, "domains" | "path">): boolean {
  if (!onSites(url, site.domains)) return false;
  if (!site.path) return true;
  try {
    return `${new URL(url).pathname.toLowerCase()}/`.startsWith(site.path.toLowerCase());
  } catch {
    return false;
  }
}

// a product of the named brand: its brand's letters are the brand's (a company word aside)
export const isBrand = (productBrand: string, brand: string): boolean =>
  foldBrand(brand).length > 1 && foldBrand(productBrand) === foldBrand(brand);

// the store's host, for a site search
export const storeHost = (site: Pick<BrandSite, "store">): string => hostOf(site.store);
