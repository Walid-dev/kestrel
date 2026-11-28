// The Cost route and the links: what the models did and what it would have cost, read only from oMLX's table and my
// prices.json; and the other apps Home opens (my chats), from settings.json.
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import type { Hono } from "hono";
import { costReport, PERIODS } from "../domain/cost.ts";
import type { Settings } from "../platform/config.ts";
import { dataDir } from "../platform/paths.ts";

// this computer's own addresses, its Tailscale one among them
const ownAddresses = (): Set<string> =>
  new Set(Object.values(networkInterfaces()).flatMap((list) => (list ?? []).map((a) => a.address)));

// Which computer asked: Tailscale Serve passes the visitor's Tailscale address in X-Forwarded-For, and the Mac kestrel
// runs on arrives from its own. A request without the header came straight from this computer (the dev server, a
// script), so it counts as here, as before.
export function fromThisComputer(forwardedFor: string | undefined, socket: string | undefined, own: Set<string>) {
  const ip = (forwardedFor?.split(",")[0] ?? socket ?? "").trim().replace(/^::ffff:/, "");
  return ip === "" || own.has(ip);
}

export function mountCost(app: Hono, settings: Settings, own: () => Set<string> = ownAddresses) {
  app.get("/api/cost", (c) => {
    const days = c.req.query("days") ?? "30";
    if (!PERIODS.includes(days)) return c.json({ error: "send ?days=1, 7, 30 or all" }, 400);
    try {
      return c.json(costReport(settings.omlxHome, join(dataDir(), "prices.json"), days));
    } catch (e) {
      return c.json({ error: e instanceof Error ? e.message : String(e) }, 503);
    }
  });
  // A computer opens a link's desktop address, dsh's door on the Mac itself, which answers only there; any other
  // computer gets the door on the Tailscale name (phone), the address its own browser signs in at.
  app.get("/api/links", (c) => {
    const env = c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined;
    if (fromThisComputer(c.req.header("x-forwarded-for"), env?.incoming?.socket?.remoteAddress, own()))
      return c.json({ links: settings.links });
    return c.json({ links: settings.links.map((l) => (l.phone ? { ...l, desktop: l.phone } : l)) });
  });
}
