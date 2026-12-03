#!/usr/bin/env node
// The store reader for the agent's Chrome (Shopping, v1.4): opens one tab (a "target"), in the background, in the
// everyday Chrome, at the address given, waits for the page to load and then to settle, gives back the page the tab
// ended on (where its redirects ended, its title, the status the store answered, the whole HTML) and closes the tab.
// The tab is opened in the background, so the browser's own windows stay as they are: the reader's tab never comes
// to the front. It connects to a browser that is already running, at its own door (the remote-debugging port): it
// never opens a browser, and it only reads a page — it does not click, type, or touch a human check.
//
// Usage: node scripts/store-read.mjs <url> [--cdp host:port] [--settle ms] [--timeout ms]
// The answer, on stdout, as JSON: {"url": "...", "title": "...", "status": 200, "html": "..."}
// A problem, on stderr, in the words kestrel turns to the run: the browser isn't running, the browser has no
// window open, the page didn't finish in time.

const argv = process.argv.slice(2);
const url = argv[0];
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? fallback : argv[i + 1];
};
const cdp = opt("cdp", "127.0.0.1:9222");
const settle = Math.max(0, Number(opt("settle", "2500")));
const timeout = Math.max(1000, Number(opt("timeout", "30000")));

if (!url || !/^https?:\/\//i.test(url)) {
  process.stderr.write("the store reader was given no address to read\n");
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const plain = (e) => (e instanceof Error ? e.message : String(e)).split("\n")[0].slice(0, 120);

async function main() {
  // the browser's door: its version page names the address of its own connection
  let version;
  try {
    const res = await fetch(`http://${cdp}/json/version`, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) throw new Error(`the door answered ${res.status}`);
    version = await res.json();
  } catch (e) {
    const m = String(e?.message ?? e);
    if (/ECONNREFUSED|fetch failed|refused/i.test(m))
      process.stderr.write(`the agent's browser isn't running: the connection to its door was refused\n`);
    else process.stderr.write(`the agent's browser isn't answering at its door (${cdp}): ${plain(e)}\n`);
    process.exit(2);
  }
  if (!version.webSocketDebuggerUrl) {
    process.stderr.write("the agent's browser's door gave no address to connect at\n");
    process.exit(2);
  }

  const ws = new WebSocket(version.webSocketDebuggerUrl);
  const events = [];
  let closed = false;
  const pending = new Map();
  let seq = 0;

  const send = (method, params, sessionId) =>
    new Promise((resolve, reject) => {
      if (closed) return reject(new Error("the agent's browser closed the connection"));
      const id = ++seq;
      const msg = { id, method, params: params ?? {} };
      if (sessionId) msg.sessionId = sessionId;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify(msg));
    });

  ws.addEventListener("message", (ev) => {
    let m;
    try {
      m = JSON.parse(String(ev.data));
    } catch {
      return;
    }
    if (m.id !== undefined && pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) p.reject(new Error(m.error.message || "the agent's browser's door refused the ask"));
      else p.resolve(m.result ?? {});
    } else if (m.method) {
      events.push({ method: m.method, params: m.params ?? {}, sessionId: m.sessionId ?? null });
    }
  });
  const failAll = (why) => {
    for (const p of pending.values()) p.reject(new Error(why));
    pending.clear();
  };
  ws.addEventListener("error", () => failAll("the agent's browser's door failed the connection"));
  ws.addEventListener("close", () => {
    closed = true;
    failAll("the agent's browser closed the connection");
  });
  await new Promise((resolve) => {
    ws.addEventListener("open", () => resolve(), { once: true });
    setTimeout(() => resolve(), 5000);
  });
  if (closed) {
    process.stderr.write("the agent's browser closed the connection before the tab opened\n");
    process.exit(2);
  }

  const deadline = Date.now() + timeout;
  const waitFor = async (method, sessionId) => {
    while (Date.now() < deadline) {
      const hit = events.find((e) => e.method === method && e.sessionId === sessionId);
      if (hit) return;
      await sleep(50);
    }
    throw new Error(`never saw ${method}`);
  };

  try {
    const target = await send("Target.createTarget", { url: "about:blank", background: true });
    const attach = await send("Target.attachToTarget", { targetId: target.targetId, flatten: true });
    await send("Page.enable", {}, attach.sessionId);
    await send("Page.navigate", { url }, attach.sessionId);
    await waitFor("Page.loadEventFired", attach.sessionId);
    await sleep(settle);
    const info = await send(
      "Runtime.evaluate",
      {
        expression:
          'JSON.stringify({href: location.href, title: document.title, status: (performance.getEntriesByType("navigation")[0] || {}).responseStatus || null})',
        returnByValue: true,
      },
      attach.sessionId,
    );
    const page = JSON.parse(info.result?.value ?? "{}");
    const html = await send(
      "Runtime.evaluate",
      { expression: "document.documentElement.outerHTML", returnByValue: true },
      attach.sessionId,
    );
    try {
      await send("Target.closeTarget", { targetId: target.targetId });
    } catch {
      // the tab is closed either way when the browser gives it back; nothing to say on that
    }
    const out = `${JSON.stringify({ url: page.href, title: page.title, status: page.status, html: html.result?.value ?? "" })}\n`;
    // the whole answer is handed to the reader before the reader exits: an exit that came first cut a long page
    // at the pipe's edge (a store page bigger than 64 kilobytes lost its end)
    await new Promise((resolve) => process.stdout.write(out, resolve));
    process.exit(0);
  } catch (e) {
    const m = plain(e);
    if (/context management|not supported/i.test(m))
      process.stderr.write(`the agent's browser has no window open: ${m}\n`);
    else if (Date.now() > deadline || /never saw Page\.loadEventFired/i.test(m))
      process.stderr.write(`the store's page didn't finish in time (${Math.round(timeout / 1000)}s)\n`);
    else if (/closed the connection|door failed/i.test(m))
      process.stderr.write(`the agent's browser closed the connection: ${m}\n`);
    else process.stderr.write(`the agent's browser couldn't read the page: ${m}\n`);
    process.exit(2);
  }
}

void main();
