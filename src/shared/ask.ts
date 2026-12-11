// A recent Ask chat as the pages and the server share it: the page it was asked on and how its Ask went. Nothing
// from Node here, and no zod: the web may import only src/shared.

// GET /api/ask/chats: my recent chats, the most recently spoken to first. Each carries the page it was asked on (its
// app and ref, its title and the link back to it), how many questions it took, whether the model is answering one
// now, and when it was last spoken to. A chat whose page is gone is left out.
export type Chat = {
  app: string;
  ref: string;
  title: string;
  link: string;
  asked: number;
  answering: boolean;
  at: string;
};
export type Chats = { chats: Chat[] };
