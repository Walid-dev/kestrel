// The blocked store's second read (Shopping, v1.4): a store whose plain page read was turned away (it answered 403
// or 429, kestrel rests it a day, or it asked for a human check) gets its page read once in the agent's Chrome —
// one tab in the everyday Chrome, opened and closed on the spot, reading only. A page the tab ends on that is
// a human check (a captcha, a proof of being human) sets the store aside with its link: kestrel never solves a
// check, never goes around one, and never hands one off. When the browser is not running, has no window open, or
// the page never finishes, the row stays as the plain reader left it, and the next run tries again.
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import {
  type ModelRule,
  none,
  type Pacer,
  readStorePageHtml,
  type StoreRead,
  type Wanted,
} from "../../ai/shopping/product-data.ts";
import type { TextPrice } from "../../ai/shopping/shape.ts";
import type { ShopStore } from "./offers.ts";

// what one tab can give back: the page the tab ended on (where its redirects ended), its title, the status the
// store answered, the whole HTML — or the why, in the words the run shows, when the tab could not read it
export type BrowserDoor = {
  page: (url: string) => Promise<{ url: string; title: string; status: number | null; html: string } | { why: string }>;
};

// the reader's answer out of its standard output: the page the tab ended on
const PageJson = z.object({
  url: z.string(),
  title: z.string(),
  status: z.number().nullable(),
  html: z.string(),
});

// the reader for the agent's Chrome: scripts/store-read.mjs, run by node itself (its own runtime, no other tool)
const SCRIPT = fileURLToPath(new URL("../../../scripts/store-read.mjs", import.meta.url));

// the reader's words when the tab could not read the page: its standard error, in the words the run shows
export function doorProblem(stderr: string): string {
  if (/isn't running/i.test(stderr)) return "the agent's browser isn't running: the run will catch up once it is";
  if (/no window open/i.test(stderr)) return "the agent's browser has no window open: the next run tries again";
  if (/didn't finish in time/i.test(stderr)) return "the store's page didn't finish in time: the next run tries again";
  const hint = (stderr.split("\n")[0] ?? "").trim().slice(0, 120);
  return `the agent's browser couldn't read the page${hint ? `: ${hint}` : ""}`;
}

// open the store's page in the agent's Chrome's one tab, wait for the page to load and to settle, read it, close
// the tab, and give back the page the tab ended on
export function browserPage(
  url: string,
  opts: { cdp?: string; settleMs?: number; timeoutMs?: number } = {},
): Promise<{ url: string; title: string; status: number | null; html: string } | { why: string }> {
  const cdp = opts.cdp ?? "127.0.0.1:9222";
  const settleMs = opts.settleMs ?? 2500;
  const timeoutMs = opts.timeoutMs ?? 45_000;
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [SCRIPT, url, "--cdp", cdp, "--settle", String(settleMs), "--timeout", String(timeoutMs)],
      { timeout: timeoutMs + 5_000, maxBuffer: 20_000_000, encoding: "utf8" },
      (error, stdout, stderr) => {
        if (error) return resolve({ why: doorProblem(String(stderr ?? error.message)) });
        // the reader's answer is JSON text on its standard output: decode it, then check its shape. A string
        // checked against the page's shape is never the page, and no reading would ever get past it
        let data: unknown;
        try {
          data = JSON.parse(stdout);
        } catch {
          return resolve({ why: "the store reader answered something that isn't its page" });
        }
        const page = PageJson.safeParse(data);
        if (!page.success) return resolve({ why: "the store reader answered something that isn't its page" });
        resolve({ url: page.data.url, title: page.data.title, status: page.data.status, html: page.data.html });
      },
    );
  });
}

// the agent's Chrome's door, asked once before the run reads a store in it: is a browser running at its door?
// Without this the run would spend its gap between reads on tabs that can never open
export async function browserUp(cdp: string = "127.0.0.1:9222"): Promise<boolean> {
  try {
    const res = await fetch(`http://${cdp}/json/version`, { signal: AbortSignal.timeout(3000) });
    return res.ok;
  } catch {
    return false;
  }
}

// the door kestrel runs: the reader at the agent's Chrome on this computer
export const NETWORK_BROWSER: BrowserDoor = { page: (url) => browserPage(url) };

// the blocked store's page, read once in the agent's Chrome and through the same store-page reader as the plain
// read (the same methods, the same refusals). The store is set aside with its link when the page the tab ends on
// is a human check, or when the store turns the browser away too. null when the tab could not read the page: the
// row stays as the plain reader left it
export async function readBlockedInBrowser(
  url: string,
  wanted: Wanted,
  store: ShopStore,
  door: BrowserDoor,
  deps: {
    currency: string;
    modelRules?: ModelRule[];
    region?: string;
    pacer?: Pacer;
    textPrice?: (text: string, wanted: Wanted) => Promise<TextPrice | null>;
  },
): Promise<StoreRead | null> {
  const got = await door.page(url);
  if ("why" in got) return null;
  if (got.status === 403 || got.status === 429)
    return none(
      "blocked",
      `the store turned the agent's browser away (it answered ${got.status}): the store is set aside with its link`,
    );
  const r = await readStorePageHtml({ from: url, url: got.url, text: got.html }, wanted, {
    currency: deps.currency,
    storeName: store.name,
    modelRules: deps.modelRules,
    region: deps.region,
    pacer: deps.pacer,
    textPrice: deps.textPrice,
    ...(store.sites?.length ? { sites: store.sites } : {}),
  });
  // a human check, even in the agent's Chrome: the store is set aside with its link, and the run goes on
  if (r.read === "blocked")
    return none(
      "blocked",
      "a human check stopped the page, even in the agent's browser: the store is set aside with its link",
    );
  return r;
}
