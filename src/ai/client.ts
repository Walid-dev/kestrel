// One small client for the computer's models, through the model queue (oMLX serves one request at a time and holds
// the rest). Two ways to ask, one request underneath: callModel wants an answer in a set shape (a zod shape,
// requested as JSON); chatModel wants plain Markdown for a conversation and hears the answer grow. Both stream, stop
// after a time limit that grows with the request, and never throw: every outcome is a value. Before any call they
// refuse a model my settings don't list and a request too long for the model. This module may not touch the database
// or the domain (scripts/boundaries.ts); the domain records calls itself.
import type { z } from "zod";
import { STOPPED } from "../shared/stopped.ts";

// signal: the work's stop switch (platform/activity.ts). Stop on Live or on the work's page flips it, and every request
// made with these settings ends at once: oMLX ends an answer when its caller hangs up, so the model is free again
export type ModelSettings = { url: string; careful: string; fast: string; contextChars: number; signal?: AbortSignal };
// out-of-room: the answer's whole room went on thinking (the stream stopped for its length with nothing to show);
// refusal: it ended with nothing to show for another reason; broke: the door sent an error in the stream (oMLX does that
// once it has answered 200, for a prompt too big for the memory left or a generation that failed); stopped: I pressed Stop
export type Outcome =
  | "unlisted"
  | "too-long"
  | "down"
  | "timeout"
  | "refusal"
  | "out-of-room"
  | "shape"
  | "broke"
  | "stopped";
export type ModelAnswer<T> =
  | { ok: true; value: T; ms: number; model: string; tokensIn: number | null; tokensOut: number | null }
  | { ok: false; why: Outcome; detail: string; ms: number; model: string };

// A model's failure as a screen says it, the one mapping every screen uses (Ask, Research, the quiz, the deep checks,
// Writing): what happened, in plain words, then what to do. `again` is the screen's own next step for a failure that
// another try can pass ("Ask again, or ask in fewer words" on Ask, "Check again" on a deep check). The detail, a
// developer's hint, stays in the calls log (domain/calls.ts) and never reaches a screen.
const SAID: Record<Outcome, (again: string) => string> = {
  "out-of-room": (again) => `The model ran out of room while it thought. ${again}.`,
  refusal: (again) => `The model answered nothing. ${again}.`,
  timeout: (again) => `The model took too long, so kestrel stopped it. ${again}.`,
  shape: (again) => `The model's answer came back in a form kestrel can't read. ${again}.`,
  down: () => "The computer's model isn't answering: is oMLX open?",
  broke: (again) => `The computer's model stopped with an error. ${again}.`,
  "too-long": () => "That is more than the model can read at once.",
  unlisted: () => "The model picked for this isn't one kestrel's settings list: pick another on the Models page.",
  stopped: () => STOPPED,
};
export const failureWords = (why: Outcome, again = "Try again"): string => SAID[why](again);

export type Call = {
  model: string;
  system: string;
  prompt: string;
  maxTokens?: number;
  thinking?: boolean; // oMLX's enable_thinking: the fast model follows shapes poorly without it
  timeoutMs?: number; // tests set it; otherwise the limit grows with the request
  onText?: (soFar: string) => void; // hears the answer grow, for a screen that shows the work's progress
};

// a conversation: what the model is (with the page it helps on), then the turns so far, mine last
export type Turn = { role: "user" | "assistant"; content: string };
export type Chat = {
  model: string;
  system: string;
  messages: Turn[];
  maxTokens?: number;
  thinking?: boolean;
  timeoutMs?: number;
};

// reading grows with the prompt, writing with the answer; a local model costs time, never money
export const timeLimit = (chars: number, maxTokens: number) =>
  Math.min(600_000, 45_000 + Math.ceil(chars * 0.4) + maxTokens * 150);

// a thinking model's thoughts, when a door sends them inline, never reach the answer (an open one hides it all)
const visible = (text: string) => text.replace(/^\s*<think>[\s\S]*?(<\/think>\s*|$)/, "");

type Streamed =
  | { ok: true; text: string; finish: string; tokensIn: number | null; tokensOut: number | null }
  | { ok: false; why: Outcome; detail: string };

// the one request to the door: the checks first, then the answer's pieces as they come (onText hears the answer so
// far), then why it stopped — "length" means it ran out of room. An error the door sends inside the stream ends it as
// a failure: what came before it is half an answer, never one to keep
async function stream(settings: ModelSettings, chat: Chat, onText?: (soFar: string) => void): Promise<Streamed> {
  const fail = (why: Outcome, detail: string): Streamed => ({ ok: false, why, detail });
  if (chat.model !== settings.careful && chat.model !== settings.fast)
    return fail("unlisted", `my settings list ${settings.careful} and ${settings.fast}`);
  const chars = chat.system.length + chat.messages.reduce((n, m) => n + m.content.length, 0);
  if (chars > settings.contextChars)
    return fail("too-long", `${chars} characters; the limit is ${settings.contextChars}`);
  const maxTokens = chat.maxTokens ?? 4000;
  const limit = chat.timeoutMs ?? timeLimit(chars, maxTokens);
  if (settings.signal?.aborted) return fail("stopped", "stopped before it reached the door");
  // the request ends at its time limit or when I press Stop, whichever comes first; either way the door hears it hang up
  const signal = settings.signal
    ? AbortSignal.any([AbortSignal.timeout(limit), settings.signal])
    : AbortSignal.timeout(limit);
  const why = (e: unknown): Outcome =>
    settings.signal?.aborted ? "stopped" : (e as Error).name === "TimeoutError" ? "timeout" : "down";
  let res: Response;
  try {
    res = await fetch(`${settings.url}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal,
      body: JSON.stringify({
        model: chat.model,
        stream: true,
        max_tokens: maxTokens,
        // no response_format: the door's JSON grammar pushed these models into top-level arrays; the prompt asks for
        // one object, the client parses the whole text and falls back to the brace slice (the old setup's lesson too)
        ...(chat.thinking === undefined ? {} : { enable_thinking: chat.thinking }),
        messages: [{ role: "system", content: chat.system }, ...chat.messages],
      }),
    });
  } catch (e) {
    return fail(why(e), (e as Error).message);
  }
  if (!res.ok || !res.body) return fail("down", `the model door answered ${res.status}`);
  let text = "";
  let finish = "";
  let tokensIn: number | null = null;
  let tokensOut: number | null = null;
  let broke = "";
  try {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (!broke) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      for (let nl = buffer.indexOf("\n"); nl !== -1; nl = buffer.indexOf("\n")) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") continue;
        try {
          const piece = JSON.parse(data) as {
            choices?: { delta?: { content?: string }; finish_reason?: string | null }[];
            usage?: { prompt_tokens?: number; completion_tokens?: number };
            error?: { message?: string };
          };
          if (piece.error) {
            broke = String(piece.error.message ?? "the door sent an error").slice(0, 300);
            break;
          }
          const more = piece.choices?.[0]?.delta?.content ?? "";
          if (more) {
            text += more;
            onText?.(visible(text));
          }
          finish = piece.choices?.[0]?.finish_reason ?? finish;
          if (piece.usage) {
            tokensIn = piece.usage.prompt_tokens ?? tokensIn;
            tokensOut = piece.usage.completion_tokens ?? tokensOut;
          }
        } catch {
          // a keep-alive or partial line: the next loop gets the rest
        }
      }
    }
  } catch (e) {
    return fail(why(e), (e as Error).message);
  }
  if (broke) return fail("broke", `the door's error in the stream, after ${text.length} characters: ${broke}`);
  return { ok: true, text, finish, tokensIn, tokensOut };
}

// an answer with nothing to show: its room spent on thinking (the stream stopped for its length), or nothing at all;
// the detail is for the calls log
const empty = (finish: string): { why: Outcome; detail: string } =>
  finish === "length"
    ? { why: "out-of-room", detail: "the model spent its whole answer thinking: raise the call's max tokens" }
    : { why: "refusal", detail: "the model answered nothing" };

export async function callModel<T>(settings: ModelSettings, call: Call, shape: z.ZodType<T>): Promise<ModelAnswer<T>> {
  const started = Date.now();
  const fail = (why: Outcome, detail: string): ModelAnswer<T> => ({
    ok: false,
    why,
    detail,
    ms: Date.now() - started,
    model: call.model,
  });
  const got = await stream(
    settings,
    {
      model: call.model,
      system: call.system,
      messages: [{ role: "user", content: call.prompt }],
      maxTokens: call.maxTokens,
      thinking: call.thinking,
      timeoutMs: call.timeoutMs,
    },
    call.onText,
  );
  if (!got.ok) return fail(got.why, got.detail);
  const { finish, tokensIn, tokensOut } = got;
  const text = visible(got.text);
  if (text.trim() === "") {
    const nothing = empty(finish);
    return fail(nothing.why, nothing.detail);
  }
  let raw: unknown;
  const object = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  try {
    raw = JSON.parse(text.trim());
  } catch {
    try {
      raw = JSON.parse(object);
    } catch {
      try {
        raw = JSON.parse(escapeRawBreaks(object));
      } catch {
        // the detail never carries the answer's words: a record of calls stays free of document content
        return fail(
          "shape",
          `not JSON: the answer starts with ${JSON.stringify(text.trim().slice(0, 1))} and has ${text.length} characters`,
        );
      }
    }
  }
  // some models wrap the one object in a one-element array: unwrap it, the shape still judges
  if (Array.isArray(raw) && raw.length === 1 && typeof raw[0] === "object" && raw[0] !== null) raw = raw[0];
  const read = shape.safeParse(raw);
  if (!read.success)
    return fail("shape", read.error.issues.map((i) => `${i.path.join(".") || "answer"}: ${i.message}`).join("; "));
  return { ok: true, value: read.data, ms: Date.now() - started, model: call.model, tokensIn, tokensOut };
}

// a conversation's answer: plain Markdown, heard as it grows (onText), whole at the end. One cut short by its room
// says so at its foot, so the next turn can ask it to go on.
export async function chatModel(
  settings: ModelSettings,
  chat: Chat,
  onText?: (soFar: string) => void,
): Promise<ModelAnswer<string>> {
  const started = Date.now();
  const got = await stream(settings, chat, onText);
  const ms = Date.now() - started;
  if (!got.ok) return { ok: false, why: got.why, detail: got.detail, ms, model: chat.model };
  const text = visible(got.text).trim();
  if (!text) return { ok: false, ...empty(got.finish), ms, model: chat.model };
  return {
    ok: true,
    value: got.finish === "length" ? `${text}\n\n*(cut short: ask me to go on)*` : text,
    ms,
    model: chat.model,
    tokensIn: got.tokensIn,
    tokensOut: got.tokensOut,
  };
}

// a long text in a JSON string often comes with its line breaks raw, which JSON forbids (the first live letter came
// back that way): inside strings only, they are escaped before the parse gives up. Outside strings nothing changes.
export function escapeRawBreaks(s: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (const ch of s) {
    if (!inString) {
      if (ch === '"') inString = true;
      out += ch;
    } else if (escaped) {
      escaped = false;
      out += ch;
    } else if (ch === "\\") {
      escaped = true;
      out += ch;
    } else if (ch === '"') {
      inString = false;
      out += ch;
    } else out += ch === "\n" ? "\\n" : ch === "\r" ? "\\r" : ch === "\t" ? "\\t" : ch;
  }
  return out;
}
