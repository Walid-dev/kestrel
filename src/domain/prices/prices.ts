// Prices (v1.5): one search for something to buy, run in the background and kept. compare.ts does the work; this keeps
// the run in the database, shows its steps on Live, and runs one at a time (the model reads one prompt at a time
// anyway). A restart marks an unfinished run failed. Where I buy is said with each run; the page offers the last one.
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { PACER, type Pacer, readShopPage } from "../../ai/prices/shop-page.ts";
import { type PublicNet, searchWeb } from "../../ai/web.ts";
import { begin } from "../../platform/activity.ts";
import type { Settings } from "../../platform/config.ts";
import type { PriceResult, PricesItem, PricesRun, PricesState, Where } from "../../shared/prices.ts";
import { recordCall } from "../calls.ts";
import { modelFor } from "../models.ts";
import { Refused } from "../notes/documents.ts";
import { comparePrices } from "./compare.ts";

let busy = false;
// how a run reaches the shops: a made-up internet and a pacer on a made-up clock in tests; the real ones otherwise
export type ShopNet = { net?: PublicNet; pacer?: Pacer };

export function startPrices(
  db: DatabaseSync,
  settings: Settings,
  input: { words: string; where: Where },
  shops: ShopNet = {},
): string {
  const words = input.words.trim();
  const country = input.where.country.trim();
  const currency = input.where.currency.trim().toUpperCase();
  if (!words) throw new Refused("say what you want to buy");
  if (words.length > 1000) throw new Refused("1,000 characters at most");
  if (!country || country.length > 60) throw new Refused("say where you buy: a country");
  if (!/^[A-Z]{3}$/.test(currency)) throw new Refused("the currency is three letters, like CAD");
  if (busy) throw new Refused("a price search is running: one at a time, like the model");
  const id = randomUUID();
  db.prepare(
    "INSERT INTO prices (id, words, country, currency, state, step, started) VALUES (?, ?, ?, ?, 'running', ?, ?)",
  ).run(id, words, country, currency, "Starting", new Date().toISOString());
  busy = true;
  const live = begin("prices", `Prices: ${words}`.slice(0, 120), `/prices?open=${id}`);
  const step = (s: string) => {
    db.prepare("UPDATE prices SET step = ? WHERE id = ?").run(s, id);
    live.step(s);
  };
  const finish = (state: "done" | "failed", result: PriceResult | null, error = "") => {
    db.prepare("UPDATE prices SET state = ?, step = '', finished = ?, result = ?, error = ? WHERE id = ?").run(
      state,
      new Date().toISOString(),
      result ? JSON.stringify(result) : null,
      error,
      id,
    );
    live.end(state, error);
  };
  void (async () => {
    try {
      const got = await comparePrices(
        words,
        { country, currency },
        {
          models: settings.models,
          model: modelFor(db, settings, "prices"),
          search: (q) => searchWeb(settings.models, q),
          read: (url) => readShopPage(url, { currency, net: shops.net, pacer: shops.pacer ?? PACER }),
          record: (purpose, answer) => recordCall(db, purpose, answer),
          step,
        },
      );
      if (got.ok) finish("done", got.result);
      else finish("failed", null, got.error);
    } catch (e) {
      finish("failed", null, `the search stopped: ${(e instanceof Error ? e.message : String(e)).slice(0, 120)}`);
    } finally {
      busy = false;
    }
  })();
  return id;
}

// the same words again, where I bought them: a new result, the old one kept
export function againPrices(db: DatabaseSync, settings: Settings, id: string, shops: ShopNet = {}): string {
  const r = getPrices(db, id);
  if (!r) throw new Refused("no such price search");
  if (r.state === "running") throw new Refused("it is still running: wait for it to end");
  return startPrices(db, settings, { words: r.words, where: { country: r.country, currency: r.currency } }, shops);
}

const base = (r: Record<string, unknown>) => ({
  id: String(r.id),
  words: String(r.words),
  country: String(r.country),
  currency: String(r.currency),
  state: r.state as PricesState,
  step: String(r.step),
  started: String(r.started),
  finished: r.finished == null ? null : String(r.finished),
  error: String(r.error),
});

export function listPrices(db: DatabaseSync, limit = 100): PricesItem[] {
  return (
    db
      .prepare(
        `SELECT id, words, country, currency, state, step, started, finished, error,
                json_extract(result, '$.product') AS product, json_extract(result, '$.short') AS short,
                json_extract(result, '$.lead') AS lead, json_array_length(result, '$.offers') AS count
         FROM prices ORDER BY started DESC LIMIT ?`,
      )
      .all(limit) as Record<string, unknown>[]
  ).map((r) => ({
    ...base(r),
    product: String(r.product ?? ""),
    short: String(r.short ?? ""),
    lead: r.lead ? (JSON.parse(String(r.lead)) as PricesItem["lead"]) : null,
    count: Number(r.count ?? 0),
  }));
}

export function getPrices(db: DatabaseSync, id: string): PricesRun | null {
  const r = db.prepare("SELECT * FROM prices WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return r ? { ...base(r), result: r.result ? (JSON.parse(String(r.result)) as PriceResult) : null } : null;
}

// where the newest run bought: the page's start for the next one (none before the first run)
export function lastWhere(db: DatabaseSync): Where | null {
  const r = db.prepare("SELECT country, currency FROM prices ORDER BY started DESC LIMIT 1").get() as
    | { country: string; currency: string }
    | undefined;
  return r ? { country: r.country, currency: r.currency } : null;
}

export function deletePrices(db: DatabaseSync, id: string): void {
  const r = getPrices(db, id);
  if (!r) throw new Refused("no such price search");
  if (r.state === "running") throw new Refused("it is still running: wait for it to end");
  db.prepare("DELETE FROM prices WHERE id = ?").run(id);
}

// kestrel restarted while one ran: it can't finish now, so it says so instead of spinning forever
export function sweepPrices(db: DatabaseSync): void {
  db.prepare(
    "UPDATE prices SET state = 'failed', step = '', error = 'kestrel restarted while it ran: search again' WHERE state = 'running'",
  ).run();
}
