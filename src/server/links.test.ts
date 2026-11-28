import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import { Settings } from "../platform/config.ts";
import { mountCost } from "./cost.ts";

// made-up addresses: this computer's own (loopback and its Tailscale one), and another device's
const own = () => new Set(["127.0.0.1", "100.64.0.1"]);
const local = "http://127.0.0.1:3080/door/";
const door = "https://kestrel.made-up.ts.net/door/";
const app = new Hono();
const links = [{ name: "Chat", desktop: local, phone: door }];
mountCost(app, Settings.parse({ tailscaleLogin: "made-up-login", links }), own);

const desktopFor = async (headers: Record<string, string>) => {
  const res = await app.request("/api/links", { headers });
  return ((await res.json()) as { links: { desktop: string }[] }).links[0]?.desktop;
};

test("the Mac itself keeps dsh's local door; another computer gets the door on the Tailscale name", async () => {
  assert.equal(await desktopFor({ "x-forwarded-for": "100.64.0.1" }), local);
  assert.equal(await desktopFor({}), local); // straight from this computer: the dev server, a script
  assert.equal(await desktopFor({ "x-forwarded-for": "100.64.0.2" }), door);
});
