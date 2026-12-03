// The shop-page reader on made-up shops: a JSON-LD sale with its strikethrough price, a product's sizes as one product
// with a "related" one beside it left out, a Shopify page's variants from its product JSON in whole cents with the
// currency from its cart, another currency refused, a human check and a 403 that rest the site, robots.txt obeyed, an
// article that is no shop's page, and a stock the page's words don't confirm. No real network: a made-up internet
// answers.
import assert from "node:assert/strict";
import { test } from "node:test";
import { internet, madeUpPacer, productPage } from "./made-up.ts";
import { readShopPage, type ShopRead } from "./shop-page.ts";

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
  assert.deepEqual(r.options, [{ name: "Brisk K2 Kettle 1.7 L", price: 8499, regular: 9900, stock: "in" }]);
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
    { name: "Brisk K2 Kettle – 1.7 L", price: 8900, regular: 9900, stock: "in" },
    // the data says sold out, but the page's words don't: a stock kestrel can't tell
    { name: "Brisk K2 Kettle – 1 L", price: 6900, regular: null, stock: "unknown" },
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
