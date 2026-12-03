// The blocked store's second read, on made-up pages and a made-up door: a turn-away page (its 403) and a human
// check both set the store aside with its link, in words the run shows; a page the tab could not read leaves the
// row as the plain reader left it; a page the browser reads gives the reading, through the same store-page reader
// as the plain read. No browser and no network: the door stands in, and the pages are this file's.
import assert from "node:assert/strict";
import { createServer as httpCreateServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { Pacer, type Wanted } from "../../ai/shopping/product-data.ts";
import { type BrowserDoor, browserUp, doorProblem, readBlockedInBrowser } from "./browser.ts";
import type { ShopStore } from "./offers.ts";

const WANTED: Wanted = { name: "Brisk R7", brand: "Brisk", codes: ["R7-C", "R7"], gtin: null };
const STORE: ShopStore = {
  domain: "store-a.example",
  name: "Store A",
  groups: [],
  read: "page",
  searchUrl: "https://store-a.example/search?q={q}",
};
const page = (html: string, status: number | null = 200) => ({
  url: "https://store-a.example/p/brisk-r7",
  title: "Brisk R7 | Store A",
  status,
  html,
});
const door = (
  got: { url: string; title: string; status: number | null; html: string } | { why: string },
): BrowserDoor => ({
  page: async () => got,
});
const deps = { currency: "CAD", pacer: new Pacer({ sleep: async () => {} }) };

const JSONLD = `<!doctype html>
<html lang="en">
<head><title>Brisk R7-C Robot Vacuum | Store A</title>
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Brisk R7-C Robot Vacuum with Self-Empty Dock",
  "sku": "R7-C",
  "brand": { "@type": "Brand", "name": "Brisk" },
  "offers": {
    "@type": "Offer",
    "price": "449.99",
    "priceCurrency": "CAD",
    "availability": "https://schema.org/InStock"
  }
}
</script>
</head>
<body><h1>Brisk R7-C Robot Vacuum with Self-Empty Dock</h1></body>
</html>`;

const CHALLENGE = `<!doctype html>
<html><head><title>Just a moment...</title></head>
<body><h1>Attention Required</h1><p>verify you are human and you will be through to the store</p></body>
</html>`;

test("the reader's words, when the tab could not read the page, are the words the run shows", () => {
  assert.match(
    doorProblem("the agent's browser isn't running: the connection to its door was refused"),
    /isn't running/,
  );
  assert.match(
    doorProblem("the agent's browser has no window open: Browser context management is not supported"),
    /no window open/,
  );
  assert.match(doorProblem("the store's page didn't finish in time (45s)"), /didn't finish in time/);
  assert.equal(
    doorProblem("weird door error\nsecond line nobody reads"),
    "the agent's browser couldn't read the page: weird door error",
  );
});

test("the store's turn-away answer sets it aside with its link", async () => {
  const got = await readBlockedInBrowser(
    "https://store-a.example/p/brisk-r7",
    WANTED,
    STORE,
    door(page("<html></html>", 403)),
    deps,
  );
  assert.equal(got?.read, "blocked");
  assert.match(got?.why ?? "", /turned the agent's browser away \(it answered 403\)/);
  assert.match(got?.why ?? "", /set aside with its link/);
});

test("a human check, even in the agent's browser, sets the store aside with its link and keeps no retry", async () => {
  const got = await readBlockedInBrowser(
    "https://store-a.example/p/brisk-r7",
    WANTED,
    STORE,
    door(page(CHALLENGE)),
    deps,
  );
  assert.equal(got?.read, "blocked");
  assert.match(got?.why ?? "", /human check stopped the page, even in the agent's browser/);
  assert.match(got?.why ?? "", /set aside with its link/);
  assert.equal(got?.retry, undefined);
});

test("a page the tab could not read leaves the row as the plain reader left it", async () => {
  const got = await readBlockedInBrowser(
    "https://store-a.example/p/brisk-r7",
    WANTED,
    STORE,
    door({ why: "the agent's browser isn't running" }),
    deps,
  );
  assert.equal(got, null);
});

test("a page the browser reads gives the reading, through the same reader as the plain read", async () => {
  const got = await readBlockedInBrowser("https://store-a.example/p/brisk-r7", WANTED, STORE, door(page(JSONLD)), deps);
  assert.deepEqual([got?.read, got?.method, got?.price, got?.currency], ["ok", "jsonld", 44999, "CAD"]);
  assert.equal(got?.retry, undefined);
});

test("a page that is another product stays a mismatch", async () => {
  const other = `<!doctype html>
<html><head><title>Fen 300 Robot Vacuum | Store A</title>
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Fen 300 Robot Vacuum",
  "sku": "F300",
  "offers": { "@type": "Offer", "price": "219.00", "priceCurrency": "CAD", "availability": "https://schema.org/InStock" }
}
</script>
</head><body><h1>Fen 300 Robot Vacuum</h1></body></html>`;
  const got = await readBlockedInBrowser("https://store-a.example/p/fen-300", WANTED, STORE, door(page(other)), deps);
  assert.equal(got?.read, "mismatch");
});

// the door, asked before a run reads a store in the agent's Chrome: a browser running at its door, and a door with
// no browser behind it. No browser and no network: the door is a made-up one on a local port.
test("the door is asked before the read: a browser running at it, and a door with none behind it", async () => {
  const doorServer = httpCreateServer((req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ webSocketDebuggerUrl: "ws://127.0.0.1:0/made-up" }));
  });
  await new Promise<void>((resolve) => doorServer.listen(0, "127.0.0.1", resolve));
  const port = (doorServer.address() as AddressInfo).port;
  try {
    assert.equal(await browserUp(`127.0.0.1:${port}`), true);
  } finally {
    doorServer.close();
  }
  // a door with no browser behind it: listen on a local port, then let it go
  const gone = httpCreateServer();
  await new Promise<void>((resolve) => gone.listen(0, "127.0.0.1", resolve));
  const gonePort = (gone.address() as AddressInfo).port;
  await new Promise<void>((resolve) => gone.close(() => resolve()));
  assert.equal(await browserUp(`127.0.0.1:${gonePort}`), false);
});
