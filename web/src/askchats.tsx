// Ask: every conversation the ask box has held, newest first, however it began — a lesson, a search, a news story.
// Each row opens the conversation where it lives; a chat still being answered says so, the rest show when they last
// moved. This is the way back to a question asked days ago, from whichever page it was asked on.
import { useQuery } from "@tanstack/react-query";
import type { Chats } from "../../src/shared/ask.ts";
import { EmptyState } from "./ui/empty.tsx";
import { List, Row } from "./ui/list.tsx";
import { Page } from "./ui/page.tsx";

// the app a conversation was asked on, as a name: the id's first letter capitalised
const appName = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);
// how many questions it carries, as the list says it
const askedOf = (n: number) => (n === 1 ? "1 question" : `${n} questions`);
// when it last moved, in the list's words
const ago = (iso: string) => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
};

export function AskChats() {
  const chats = useQuery({
    queryKey: ["ask-chats"],
    queryFn: async () => {
      const res = await fetch("/api/ask/chats");
      if (!res.ok) throw new Error(`${res.status}`);
      return (await res.json()) as Chats;
    },
  });
  const list = chats.data?.chats ?? [];
  return (
    <Page title="Ask" line="Your recent Ask chats, newest first">
      {chats.isError ? (
        <p className="m-0 text-detail text-red">The conversations didn't come in.</p>
      ) : !chats.data ? (
        <div className="loading-bar" />
      ) : list.length === 0 ? (
        <EmptyState title="No questions yet" line="Ask anything on any page — your questions collect here." />
      ) : (
        <List label="Recent conversations">
          {list.map((chat) => (
            <Row
              key={`${chat.app}:${chat.ref}`}
              to={chat.link}
              title={chat.title}
              line={`${appName(chat.app)} · ${askedOf(chat.asked)}`}
              end={chat.answering ? "answering…" : ago(chat.at)}
            />
          ))}
        </List>
      )}
    </Page>
  );
}
