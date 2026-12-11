// The recent Ask chats: one per page I have asked on, the most recently spoken to first, so I can get back to any
// of them from one list. A chat whose page is gone (its lesson deleted, its note removed) is left out: there is
// nowhere to go back to. At most 40, the newest.
import type { DatabaseSync } from "node:sqlite";
import type { Chat } from "../../shared/ask.ts";
import { askPageOf } from "./ask.ts";

const MAX_CHATS = 40;

export function listChats(db: DatabaseSync): Chat[] {
  const rows = db
    .prepare(
      `SELECT app, ref, SUM(role = 'me') AS asked, MAX(at) AS at, MAX(state = 'writing') AS writing
       FROM ask_messages GROUP BY app, ref ORDER BY at DESC`,
    )
    .all() as { app: string; ref: string; asked: number; at: string; writing: number }[];
  const out: Chat[] = [];
  for (const r of rows) {
    if (out.length >= MAX_CHATS) break;
    const page = askPageOf(db, r.app, r.ref);
    if (!page) continue; // the page is gone: its chat has nowhere to go
    out.push({
      app: r.app,
      ref: r.ref,
      title: page.title,
      link: page.link,
      asked: r.asked,
      answering: r.writing === 1,
      at: r.at,
    });
  }
  return out;
}
