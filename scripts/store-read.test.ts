// The store reader's test: a made-up browser door on a local port speaks the reader's few CDP commands through a
// hand-built WebSocket, so the test needs no browser and no network. It checks the happy path (the page the tab
// ended on, whole, with its status) and the problems in the words the run shows (a door that refuses the
// connection, a browser open with no window, a page that never finishes).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer, type Server, type Socket } from "node:net";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { browserPage } from "../src/domain/shopping/browser.ts";

const SCRIPT = fileURLToPath(new URL("./store-read.mjs", import.meta.url));
const MAGIC = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

// the made-up page the tab ends on; loadDelayMs lets a page never finish, failCreate is the browser's own no-window
type Page = {
  href: string;
  title: string;
  status: number | null;
  html: string;
  loadDelayMs?: number;
  failCreate?: boolean;
};

// a frame to send (the server's frames carry no mask): 0x81, the length, the text
const frame = (text: string): Buffer => {
  const payload = Buffer.from(text, "utf8");
  let header: Buffer;
  if (payload.length < 126) header = Buffer.from([0x81, payload.length]);
  else if (payload.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  return Buffer.concat([header, payload]);
};

// a frame the client sends (its frames carry a mask): the opcode, the masked length, the mask key, the masked text
type Frame = { op: number; payload: Buffer; after: number } | null;
const parseFrame = (buf: Buffer): Frame => {
  if (buf.length < 2) return null;
  const op = buf[0] & 0x0f;
  const masked = (buf[1] & 0x80) !== 0;
  let len = buf[1] & 0x7f;
  let off = 2;
  if (len === 126) {
    if (buf.length < 4) return null;
    len = buf.readUInt16BE(2);
    off = 4;
  } else if (len === 127) {
    if (buf.length < 10) return null;
    len = Number(buf.readBigUInt64BE(2));
    off = 10;
  }
  let mask: Buffer | null = null;
  if (masked) {
    if (buf.length < off + 4) return null;
    mask = buf.subarray(off, off + 4);
    off += 4;
  }
  if (buf.length < off + len) return null;
  const payload = Buffer.from(buf.subarray(off, off + len));
  if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
  return { op, payload, after: off + len };
};

// the made-up browser: its version page, its one tab, and the page that tab ends on
async function cdpServer(page: Page): Promise<{ server: Server; port: number; close: () => Promise<void> }> {
  let port = 0;
  const sockets = new Set<Socket>();
  const server = createServer((sock) => {
    sockets.add(sock);
    sock.on("close", () => sockets.delete(sock));
    let head = Buffer.alloc(0);
    let upgraded = false;
    let rest = Buffer.alloc(0);
    // the door's frames come in as a buffer (its default); the type of the data event allows a string too
    const bytes = (chunk: unknown) =>
      typeof chunk === "string" ? Buffer.from(chunk, "latin1") : (chunk as NonSharedBuffer);
    const respond = (msg: Record<string, unknown>) => sock.write(frame(JSON.stringify(msg)));
    const handle = (cmd: Record<string, unknown>) => {
      const id = cmd.id as number;
      switch (cmd.method as string) {
        case "Target.createTarget":
          if (page.failCreate)
            return respond({ id, error: { message: "Browser context management is not supported" } });
          return respond({ id, result: { targetId: "T1" } });
        case "Target.attachToTarget":
          return respond({ id, result: { sessionId: "S1" } });
        case "Page.enable":
          return respond({ id, result: {} });
        case "Page.navigate": {
          respond({ id, result: { frameId: "F1" } });
          setTimeout(
            () => respond({ method: "Page.loadEventFired", params: { frameId: "F1" }, sessionId: "S1" }),
            page.loadDelayMs ?? 10,
          );
          return;
        }
        case "Runtime.evaluate": {
          const expr = (cmd.params as { expression?: string }).expression ?? "";
          if (expr.includes("outerHTML")) respond({ id, result: { result: { value: page.html } } });
          else
            respond({
              id,
              result: {
                result: { value: JSON.stringify({ href: page.href, title: page.title, status: page.status }) },
              },
            });
          return;
        }
        case "Target.closeTarget":
          return respond({ id, result: {} });
        default:
          return respond({ id, result: {} });
      }
    };
    sock.on("data", (chunk) => {
      const b = bytes(chunk);
      if (!upgraded) {
        head = Buffer.concat([head, b]);
        const at = head.indexOf("\r\n\r\n");
        if (at === -1) return;
        const text = head.subarray(0, at).toString("utf8");
        if (/^GET \/json\/version/i.test(text)) {
          const body = JSON.stringify({ webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/browser/made-up` });
          sock.write(
            `HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`,
          );
          sock.end();
          return;
        }
        const key = /Sec-WebSocket-Key:\s*(\S+)/i.exec(text)?.[1] ?? "";
        const accept = createHash("sha1")
          .update(key + MAGIC)
          .digest("base64");
        sock.write(
          `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
        );
        upgraded = true;
        rest = Buffer.concat([rest, head.subarray(at + 4)]);
      } else rest = Buffer.concat([rest, b]);
      for (;;) {
        const f = parseFrame(rest);
        if (!f) break;
        rest = rest.subarray(f.after);
        if (f.op === 0x8) return sock.end(); // the client closed the connection
        handle(JSON.parse(f.payload.toString("utf8")));
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const addr = server.address();
  port = addr && typeof addr === "object" ? addr.port : 0;
  const close = async () => {
    for (const s of [...sockets]) s.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  };
  return { server, port, close };
}

const runReader = (args: string[]) =>
  new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (c) => (out += String(c)));
    child.stderr.on("data", (c) => (err += String(c)));
    child.on("close", (code) => resolve({ code, stdout: out, stderr: err }));
  });

test("the reader opens one tab, waits for the page, gives back the page the tab ended on, and closes the tab", async () => {
  const page: Page = {
    href: "https://made-up.example/p",
    title: "Brisk R7 | Made-Up",
    status: 200,
    html: "<html><body>made-up page</body></html>",
  };
  const srv = await cdpServer(page);
  try {
    const got = await runReader([
      "https://made-up.example/p",
      "--cdp",
      `127.0.0.1:${srv.port}`,
      "--settle",
      "10",
      "--timeout",
      "5000",
    ]);
    assert.equal(got.code, 0, got.stderr);
    const ans = JSON.parse(got.stdout);
    assert.equal(ans.url, page.href);
    assert.equal(ans.title, page.title);
    assert.equal(ans.status, 200);
    assert.equal(ans.html, page.html);
  } finally {
    await srv.close();
  }
});

test("a door that refuses the connection is a browser that isn't running, in words the run shows", async () => {
  const srv = await cdpServer({ href: "h", title: "t", status: null, html: "" });
  const port = srv.port;
  await srv.close();
  const got = await runReader(["https://made-up.example/p", "--cdp", `127.0.0.1:${port}`, "--timeout", "3000"]);
  assert.notEqual(got.code, 0);
  assert.match(got.stderr, /isn't running/);
});

test("a browser open with no window is named for what it is", async () => {
  const srv = await cdpServer({ href: "h", title: "t", status: null, html: "", failCreate: true });
  try {
    const got = await runReader([
      "https://made-up.example/p",
      "--cdp",
      `127.0.0.1:${srv.port}`,
      "--settle",
      "10",
      "--timeout",
      "3000",
    ]);
    assert.notEqual(got.code, 0);
    assert.match(got.stderr, /no window open/);
  } finally {
    await srv.close();
  }
});

test("a page that never finishes is a time-out, not a hang", async () => {
  const srv = await cdpServer({ href: "h", title: "t", status: null, html: "", loadDelayMs: 4000 });
  try {
    const got = await runReader([
      "https://made-up.example/p",
      "--cdp",
      `127.0.0.1:${srv.port}`,
      "--settle",
      "10",
      "--timeout",
      "700",
    ]);
    assert.notEqual(got.code, 0);
    assert.match(got.stderr, /didn't finish in time/);
  } finally {
    await srv.close();
  }
});

test("a turn-away page comes back with its status, so the run can say the store set it aside", async () => {
  const srv = await cdpServer({
    href: "https://made-up.example/p",
    title: "Turned away",
    status: 403,
    html: "<html></html>",
  });
  try {
    const got = await runReader([
      "https://made-up.example/p",
      "--cdp",
      `127.0.0.1:${srv.port}`,
      "--settle",
      "10",
      "--timeout",
      "5000",
    ]);
    assert.equal(got.code, 0, got.stderr);
    assert.equal(JSON.parse(got.stdout).status, 403);
  } finally {
    await srv.close();
  }
});

// The run's own door: the same made-up browser, read the way kestrel reads it. A page the tab read comes back as
// the page, not as a problem, and a page bigger than the pipe's buffer comes back whole — each of these, broken,
// would make every store the run reads in the agent's Chrome read as a failure, with no test to break on.
test("a page the tab read comes back through kestrel's own door, not as 'not its page'", async () => {
  const page: Page = {
    href: "https://made-up.example/p",
    title: "Brisk R7 | Made-Up",
    status: 200,
    html: "<html><body>made-up page</body></html>",
  };
  const srv = await cdpServer(page);
  try {
    const got = await browserPage("https://made-up.example/p", {
      cdp: `127.0.0.1:${srv.port}`,
      settleMs: 0,
      timeoutMs: 3000,
    });
    if ("why" in got) assert.fail(`the tab's page came back as a problem: ${got.why}`);
    assert.equal(got.url, page.href);
    assert.equal(got.title, page.title);
    assert.equal(got.status, 200);
    assert.equal(got.html, page.html);
  } finally {
    await srv.close();
  }
});

test("a page bigger than the pipe's buffer comes back through kestrel's own door, whole", async () => {
  const html = `<html><body>${"x".repeat(2_000_000)}</body></html>`;
  const page: Page = { href: "https://made-up.example/p", title: "Big", status: 200, html };
  const srv = await cdpServer(page);
  try {
    const got = await browserPage("https://made-up.example/p", {
      cdp: `127.0.0.1:${srv.port}`,
      settleMs: 10,
      timeoutMs: 10_000,
    });
    if ("why" in got) assert.fail(`the tab's page came back as a problem: ${got.why}`);
    assert.equal(got.html.length, html.length);
    assert.equal(got.html, html);
  } finally {
    await srv.close();
  }
});

test("a page bigger than the pipe's buffer arrives whole on the reader's standard output (the exit waits for it)", async () => {
  const html = `<html><body>${"x".repeat(2_000_000)}</body></html>`;
  const page: Page = { href: "https://made-up.example/p", title: "Big", status: 200, html };
  const srv = await cdpServer(page);
  try {
    const got = await runReader([
      "https://made-up.example/p",
      "--cdp",
      `127.0.0.1:${srv.port}`,
      "--settle",
      "10",
      "--timeout",
      "5000",
    ]);
    assert.equal(got.code, 0, got.stderr);
    const ans = JSON.parse(got.stdout);
    assert.equal(ans.html.length, html.length);
    assert.equal(ans.html, html);
  } finally {
    await srv.close();
  }
});
