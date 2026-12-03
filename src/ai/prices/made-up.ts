// A made-up internet for Prices' tests and its eval: an address answers its page, robots.txt is missing unless given,
// anything else is a 404; every name resolves to a public address. And a pacer on a made-up clock, which keeps every
// wait and sleeps none. Never imported by the app itself.
import type { Reach } from "../web.ts";
import { Pacer } from "./shop-page.ts";

const REACH: Reach = {
  resolve: async () => ["93.184.215.14"],
  head: async () => ({ status: 200, location: null }),
};
// a made-up internet: an address answers its page (or sends the reader on, with a location); robots.txt is missing
// unless given; anything else is a 404
export function internet(pages: Record<string, { status?: number; body: string; location?: string }>) {
  const asked: string[] = [];
  const get = (async (input: string | URL | Request) => {
    const url = String(input);
    asked.push(url);
    const page = pages[url] ?? { status: 404, body: "not here" };
    const headers: Record<string, string> = { "content-type": "text/html" };
    if (page.location) headers.location = page.location;
    return new Response(page.body, { status: page.status ?? 200, headers });
  }) as typeof fetch;
  return { net: { reach: REACH, fetch: get }, asked };
}
// a pacer on a made-up clock: every wait is kept, none is slept
export function madeUpPacer() {
  let now = 1_000_000;
  const waits: number[] = [];
  const pacer = new Pacer({
    now: () => now,
    sleep: async (ms) => {
      waits.push(ms);
      now += ms;
    },
  });
  return { pacer, waits };
}
export const ld = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
export const productPage = (opts: { site: string; title: string; data: unknown; more?: string }) =>
  `<html><head><title>${opts.title}</title><meta property="og:site_name" content="${opts.site}">${ld(opts.data)}</head><body><h1>${opts.title}</h1>${opts.more ?? ""}</body></html>`;
