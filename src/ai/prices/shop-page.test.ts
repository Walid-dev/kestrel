// The shop-page reader on made-up shops: a JSON-LD sale with its strikethrough price, a product's sizes as one product
// with a "related" one beside it left out, a Shopify page's variants from its product JSON in whole cents with the
// currency from its cart, another currency refused, a human check and a 403 that rest the site, robots.txt obeyed, an
// article that is no shop's page, and a stock the page's words don't confirm. No real network: a made-up internet
// answers.
import assert from "node:assert/strict";
import { test } from "node:test";
import { internet, ld, madeUpPacer, productPage } from "./made-up.ts";
import { cents, readShopPage, type ShopRead } from "./shop-page.ts";

const ok = (r: ShopRead) => {
  assert.ok(r.ok, r.ok ? "" : r.why);
  return r;
};

test("a JSON-LD sale: the price, the struck-through price and the stock, the shop by its own name", async () => {
  const { net } = internet({
    "https://shop-b.example/k2": {
      body: productPage({
        site: "Shop B",
        title: "Brisk K2 Kettle 1.7 L",
        data: {
          "@type": "Product",
          name: "Brisk K2 Kettle 1.7 L",
          offers: {
            "@type": "Offer",
            price: "84.99",
            priceCurrency: "CAD",
            availability: "https://schema.org/InStock",
            priceSpecification: [{ "@type": "UnitPriceSpecification", priceType: "StrikethroughPrice", price: 99 }],
          },
        },
      }),
    },
  });
  const r = ok(await readShopPage("https://shop-b.example/k2", { currency: "CAD", net, pacer: madeUpPacer().pacer }));
  assert.equal(r.shop, "Shop B");
  assert.deepEqual(r.options, [
    { name: "Brisk K2 Kettle 1.7 L", price: 8499, regular: 9900, stock: "in", from: false },
  ]);
});

test("a product's sizes are its options; a related product beside it gives no price", async () => {
  const group = {
    "@type": "ProductGroup",
    name: "Brisk K2 Kettle",
    hasVariant: [
      { "@type": "Product", name: "Brisk K2 Kettle 1 L", offers: { price: 69, priceCurrency: "CAD" } },
      { "@type": "Product", name: "Brisk K2 Kettle 1.7 L", offers: { price: 89, priceCurrency: "CAD" } },
    ],
  };
  const related = { "@type": "Product", name: "Brisk Descaler", offers: { price: 12, priceCurrency: "CAD" } };
  const { net } = internet({
    "https://shop-g.example/k2": {
      body: productPage({ site: "Shop G", title: "Brisk K2 Kettle", data: [group, related] }),
    },
  });
  const r = ok(await readShopPage("https://shop-g.example/k2", { currency: "CAD", net, pacer: madeUpPacer().pacer }));
  assert.equal(r.name, "Brisk K2 Kettle");
  assert.deepEqual(
    r.options.map((o) => [o.name, o.price]),
    [
      ["Brisk K2 Kettle 1 L", 6900],
      ["Brisk K2 Kettle 1.7 L", 8900],
    ],
  );
});

test("a Shopify page: every variant from its product JSON in whole cents, the currency from its cart", async () => {
  const { net, asked } = internet({
    "https://shop-a.example/products/brisk-k2": {
      body: `<html><head><title>Brisk K2 Kettle</title><script src="https://cdn.shopify.com/s/x.js"></script></head><body><h1>Brisk K2 Kettle</h1></body></html>`,
    },
    "https://shop-a.example/products/brisk-k2.js": {
      body: JSON.stringify({
        title: "Brisk K2 Kettle",
        variants: [
          { id: 1, title: "1.7 L", price: 8900, compare_at_price: 9900, available: true },
          { id: 2, title: "1 L", price: 6900, compare_at_price: null, available: false },
        ],
      }),
    },
    "https://shop-a.example/cart.js": { body: JSON.stringify({ currency: "CAD" }) },
  });
  const { pacer, waits } = madeUpPacer();
  const r = ok(await readShopPage("https://shop-a.example/products/brisk-k2", { currency: "CAD", net, pacer }));
  assert.deepEqual(r.options, [
    { name: "Brisk K2 Kettle – 1.7 L", price: 8900, regular: 9900, stock: "in", from: false },
    // the data says sold out, but the page's words don't: a stock kestrel can't tell
    { name: "Brisk K2 Kettle – 1 L", price: 6900, regular: null, stock: "unknown", from: false },
  ]);
  assert.ok(asked.includes("https://shop-a.example/cart.js"));
  // robots.txt, the page, its JSON and its cart: one site, each request five seconds after the one before
  assert.deepEqual(waits, [5000, 5000, 5000]);
});

test("a price in another currency, a human check, a 403 and robots.txt: links with their reasons", async () => {
  const usd = productPage({
    site: "Shop D",
    title: "Brisk K2 Kettle",
    data: { "@type": "Product", name: "Brisk K2 Kettle", offers: { price: 70, priceCurrency: "USD" } },
  });
  const { net } = internet({
    "https://shop-d.example/k2": { body: usd },
    "https://shop-c.example/k2": { body: "<html><head><title>Just a moment...</title></head></html>" },
    "https://shop-h.example/k2": { status: 403, body: "no" },
    "https://shop-i.example/robots.txt": { body: "User-agent: *\nDisallow: /k2" },
    "https://shop-i.example/k2": { body: usd },
  });
  const { pacer } = madeUpPacer();
  const read = (url: string) => readShopPage(url, { currency: "CAD", net, pacer });
  const d = await read("https://shop-d.example/k2");
  assert.ok(!d.ok && d.shop && d.why === "its prices are in USD, not CAD");
  const c = await read("https://shop-c.example/k2");
  assert.ok(!c.ok && c.shop && c.why === "the shop asked for a human check");
  // a site that asked once rests a day: the next page there isn't asked for
  const again = await read("https://shop-c.example/other");
  assert.ok(!again.ok && /rests it a day/.test(again.why));
  const h = await read("https://shop-h.example/k2");
  assert.ok(!h.ok && h.shop && /answered 403/.test(h.why));
  const i = await read("https://shop-i.example/k2");
  assert.ok(!i.ok && /robots\.txt asks readers to stay off/.test(i.why));
});

test("an article is no shop's page; a shop's page whose price only its scripts draw is a link", async () => {
  const { net } = internet({
    "https://reviews.example/best": { body: "<html><head><title>The best kettles</title></head><body>…</body></html>" },
    "https://shop-j.example/k2": {
      body: `<html><head><title>Brisk K2</title><meta property="og:type" content="product"></head></html>`,
    },
  });
  const { pacer } = madeUpPacer();
  const article = await readShopPage("https://reviews.example/best", { currency: "CAD", net, pacer });
  assert.ok(!article.ok && !article.shop);
  const drawn = await readShopPage("https://shop-j.example/k2", { currency: "CAD", net, pacer });
  assert.ok(!drawn.ok && drawn.shop && /scripts draw it/.test(drawn.why));
});

test("a price range is marked from; a group's own range beside its priced sizes gives no option", async () => {
  const range = {
    "@type": "Product",
    name: "Brisk K2 Kettle",
    offers: { "@type": "AggregateOffer", lowPrice: 69, highPrice: 89, priceCurrency: "CAD" },
  };
  const group = {
    "@type": "ProductGroup",
    name: "Orla Q3 Kettle",
    offers: { "@type": "AggregateOffer", lowPrice: 59, highPrice: 79, priceCurrency: "CAD" },
    hasVariant: [
      { "@type": "Product", name: "Orla Q3 Kettle 1 L", offers: { price: 59, priceCurrency: "CAD" } },
      { "@type": "Product", name: "Orla Q3 Kettle 1.7 L", offers: { price: 79, priceCurrency: "CAD" } },
    ],
  };
  const { net } = internet({
    "https://shop-k.example/k2": { body: productPage({ site: "Shop K", title: "Brisk K2 Kettle", data: range }) },
    "https://shop-l.example/q3": { body: productPage({ site: "Shop L", title: "Orla Q3 Kettle", data: group }) },
  });
  const { pacer } = madeUpPacer();
  const k = ok(await readShopPage("https://shop-k.example/k2", { currency: "CAD", net, pacer }));
  assert.deepEqual(k.options, [{ name: "Brisk K2 Kettle", price: 6900, regular: null, stock: "unknown", from: true }]);
  const l = ok(await readShopPage("https://shop-l.example/q3", { currency: "CAD", net, pacer }));
  assert.deepEqual(
    l.options.map((o) => [o.name, o.price, o.from]),
    [
      ["Orla Q3 Kettle 1 L", 5900, false],
      ["Orla Q3 Kettle 1.7 L", 7900, false],
    ],
  );
});

test("robots.txt is asked before a Shopify cart and before a move to another site; Shopify's script names the currency", async () => {
  const shopify = (title: string, script = "") =>
    `<html><head><title>${title}</title><script src="https://cdn.shopify.com/s/x.js"></script>${script}</head><body><h1>${title}</h1></body></html>`;
  const product = JSON.stringify({ title: "Fen Kettle", variants: [{ id: 1, title: "Default Title", price: 7500 }] });
  const { net, asked } = internet({
    // a shop's usual robots.txt keeps readers off its cart: the page doesn't say its currency, so it is refused
    "https://shop-m.example/robots.txt": { body: "User-agent: *\nDisallow: /cart" },
    "https://shop-m.example/products/fen": { body: shopify("Fen Kettle") },
    "https://shop-m.example/products/fen.js": { body: product },
    // the same shop with its script's currency needs no cart
    "https://shop-n.example/products/fen": {
      body: shopify("Fen Kettle", '<script>Shopify.currency = {"active":"CAD","rate":"1.0"};</script>'),
    },
    "https://shop-n.example/products/fen.js": { body: product },
    // a page that moves to another site, whose robots.txt keeps readers off it
    "https://shop-o.example/fen": { status: 301, body: "", location: "https://elsewhere.example/private/fen" },
    "https://elsewhere.example/robots.txt": { body: "User-agent: *\nDisallow: /private" },
    "https://elsewhere.example/private/fen": { body: shopify("Fen Kettle") },
  });
  const { pacer } = madeUpPacer();
  const read = (url: string) => readShopPage(url, { currency: "CAD", net, pacer });
  const m = await read("https://shop-m.example/products/fen");
  assert.ok(!m.ok && m.why === "the page doesn't say its currency");
  assert.ok(!asked.includes("https://shop-m.example/cart.js"));
  const n = ok(await read("https://shop-n.example/products/fen"));
  assert.deepEqual(n.options, [{ name: "Fen Kettle", price: 7500, regular: null, stock: "unknown", from: false }]);
  const o = await read("https://shop-o.example/fen");
  assert.ok(!o.ok && /robots\.txt asks readers to stay off/.test(o.why));
  // the other site's page was never asked for: its robots.txt was read first
  assert.ok(!asked.includes("https://elsewhere.example/private/fen"));
});

test("robots.txt is asked before Shopify's product data and before a move on the same site", async () => {
  const page = `<html><head><title>Fen Kettle</title><script src="https://cdn.shopify.com/s/x.js"></script></head>
    <body><h1>Fen Kettle</h1>${ld({ "@type": "Product", name: "Fen Kettle", offers: { price: 75, priceCurrency: "CAD" } })}</body></html>`;
  const { net, asked } = internet({
    // a site that keeps readers off its product data: the page's own JSON-LD gives the price instead
    "https://shop-t.example/robots.txt": { body: "User-agent: *\nDisallow: /products/*.js" },
    "https://shop-t.example/products/fen": { body: page },
    "https://shop-t.example/products/fen.js": { body: "{}" },
    // a page that moves to a path the site keeps readers off
    "https://shop-u.example/robots.txt": { body: "User-agent: *\nDisallow: /private" },
    "https://shop-u.example/fen": { status: 302, body: "", location: "/private/fen" },
    "https://shop-u.example/private/fen": { body: page },
  });
  const { pacer } = madeUpPacer();
  const t = ok(await readShopPage("https://shop-t.example/products/fen", { currency: "CAD", net, pacer }));
  assert.deepEqual(
    t.options.map((o) => o.price),
    [7500],
  );
  assert.ok(!asked.includes("https://shop-t.example/products/fen.js"));
  const u = await readShopPage("https://shop-u.example/fen", { currency: "CAD", net, pacer });
  assert.ok(!u.ok && /robots\.txt asks readers to stay off/.test(u.why));
  assert.ok(!asked.includes("https://shop-u.example/private/fen"));
});

test("a page in two currencies gives mine; the product the page is named for wins over a related one", async () => {
  const two = {
    "@type": "Product",
    name: "Brisk K2 Kettle",
    offers: [
      { "@type": "Offer", price: 65, priceCurrency: "USD" },
      { "@type": "Offer", price: 89, priceCurrency: "CAD" },
    ],
  };
  const related = { "@type": "Product", name: "Brisk K2", offers: { price: 49, priceCurrency: "CAD" } };
  const own = { "@type": "Product", name: "Brisk K2 Kettle 1.7 L Steel", offers: { price: 89, priceCurrency: "CAD" } };
  const { net } = internet({
    "https://shop-p.example/k2": { body: productPage({ site: "Shop P", title: "Brisk K2 Kettle", data: two }) },
    "https://shop-q.example/k2": {
      body: productPage({ site: "Shop Q", title: "Brisk K2 Kettle 1.7 L Steel", data: [related, own] }),
    },
  });
  const { pacer } = madeUpPacer();
  const p = ok(await readShopPage("https://shop-p.example/k2", { currency: "CAD", net, pacer }));
  assert.deepEqual(
    p.options.map((o) => o.price),
    [8900],
  );
  const q = ok(await readShopPage("https://shop-q.example/k2", { currency: "CAD", net, pacer }));
  assert.deepEqual(
    q.options.map((o) => [o.name, o.price]),
    [["Brisk K2 Kettle 1.7 L Steel", 8900]],
  );
  // an accessory whose longer name holds the page's title never beats the product the title names
  const kettle = { "@type": "Product", name: "Brisk K2 Kettle", offers: { price: 89, priceCurrency: "CAD" } };
  const tablets = {
    "@type": "Product",
    name: "Brisk K2 Kettle Descaler Tablets",
    offers: { price: 12, priceCurrency: "CAD" },
  };
  const { net: net2 } = internet({
    "https://shop-v.example/k2": {
      body: productPage({ site: "Shop V", title: "Brisk K2 Kettle", data: [tablets, kettle] }),
    },
  });
  const v = ok(await readShopPage("https://shop-v.example/k2", { currency: "CAD", net: net2, pacer }));
  assert.deepEqual(
    v.options.map((o) => [o.name, o.price]),
    [["Brisk K2 Kettle", 8900]],
  );
});

test("prices in every common writing; a page's name is its own, never a breadcrumb's; a check's title isn't a name", async () => {
  // a page's data writes a decimal point (schema.org); its words may write thousands with dots
  assert.equal(cents("29.990"), 2999);
  assert.equal(cents("1.299 €", true), 129900);
  assert.equal(cents("1.299,-", true), 129900);
  assert.equal(cents("1.234,56"), 123456);
  assert.equal(cents("1 299,00 €"), 129900);
  assert.equal(cents("1,299.99"), 129999);
  assert.equal(cents("12,5"), 1250);
  assert.equal(cents("$49.99 - $59.99"), 4999);
  assert.equal(cents("CA$84.99"), 8499);
  assert.equal(cents("0"), null);
  const crumbs = `<html><head><title>Fen Kettle | Shop R</title></head><body>
    <ol><li itemprop="itemListElement"><span itemprop="name">Home</span></li></ol>
    <h1>Fen Kettle</h1><span itemprop="price" content="75.00"></span><meta itemprop="priceCurrency" content="CAD">
  </body></html>`;
  const { net } = internet({
    "https://shop-r.example/fen": { body: crumbs },
    "https://shop-s.example/fen": { body: "<html><head><title>Just a moment...</title></head></html>" },
  });
  const { pacer } = madeUpPacer();
  const r = ok(await readShopPage("https://shop-r.example/fen", { currency: "CAD", net, pacer }));
  assert.equal(r.options[0].name, "Fen Kettle");
  const s = await readShopPage("https://shop-s.example/fen", { currency: "CAD", net, pacer });
  assert.ok(!s.ok && s.title === undefined);
});
