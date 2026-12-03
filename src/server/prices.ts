// Prices' routes: a search for something to buy (it runs in the background and Live follows it), the same words again,
// the kept runs with where the newest bought (the page's start for the next), one run whole, and a delete. A run left
// running by a restart is marked failed when kestrel starts.
import type { DatabaseSync } from "node:sqlite";
import { zValidator } from "@hono/zod-validator";
import type { Hono } from "hono";
import { z } from "zod";
import { Refused } from "../domain/notes/documents.ts";
import {
  againPrices,
  deletePrices,
  getPrices,
  lastWhere,
  listPrices,
  startPrices,
  sweepPrices,
} from "../domain/prices/prices.ts";
import type { Settings } from "../platform/config.ts";

export function mountPrices(app: Hono, db: DatabaseSync, settings: Settings) {
  sweepPrices(db);
  const refusing = (c: { json: (o: unknown, s: 400) => Response }, e: unknown) => {
    if (e instanceof Refused) return c.json({ error: e.message }, 400);
    throw e;
  };
  app.post(
    "/api/prices",
    zValidator(
      "json",
      z.object({
        words: z.string().min(1).max(1000),
        where: z.object({ country: z.string().min(1).max(60), currency: z.string().regex(/^[A-Za-z]{3}$/) }),
      }),
    ),
    (c) => {
      try {
        return c.json({ id: startPrices(db, settings, c.req.valid("json")) }, 202);
      } catch (e) {
        return refusing(c, e);
      }
    },
  );
  // the same words again, where I bought them: a new result, the old one kept
  app.post("/api/prices/:id/again", (c) => {
    try {
      return c.json({ id: againPrices(db, settings, c.req.param("id")) }, 202);
    } catch (e) {
      return refusing(c, e);
    }
  });
  app.get("/api/prices", (c) => c.json({ prices: listPrices(db), where: lastWhere(db) }));
  app.get("/api/prices/:id", (c) => {
    const r = getPrices(db, c.req.param("id"));
    return r ? c.json(r) : c.json({ error: "no such price search" }, 404);
  });
  app.delete("/api/prices/:id", (c) => {
    try {
      deletePrices(db, c.req.param("id"));
      return c.json({ ok: true });
    } catch (e) {
      return refusing(c, e);
    }
  });
}
