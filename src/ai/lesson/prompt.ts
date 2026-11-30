// Update this lesson's prompt: the lesson as numbered lines, the pages kestrel read when it searched for what is new
// on the lesson's topic, and what to answer. It asks for the newest facts the pages state first, then the comparison,
// so the model looks for what changed rather than for a page that agrees with the lesson (a chat once called a lesson
// current and found the latest change only after three pushes). Changes name lines; the code places them.
export const UPDATE_VERSION = 2; // 2: a word's term stays as written
export const SYSTEM =
  "You keep one person's lessons current, from what the web says now. Reply with ONE JSON OBJECT only, no prose around it.";

// a line of the lesson as the model sees it: its number, its part ("Say it", a guide entry's term), whether its part
// is a list (a new line can follow it), its words
export type UpdateLine = { id: string; label: string; list: boolean; text: string };
// a page kestrel read, numbered as the changes cite it
export type UpdatePage = { n: number; title: string; url: string; text: string };

export function updatePrompt(input: {
  title: string;
  today: string;
  lines: UpdateLine[];
  pages: UpdatePage[];
}): string {
  return [
    `Today is ${input.today}.`,
    "",
    `THE LESSON: ${input.title}`,
    'Its lines, each with its number and its part. A part marked "list" can take a new line after any of its lines.',
    'A word line reads "term: meaning": its term stays as written, so a new term is a new word line after it.',
    'A table row\'s cells are parted by " | ".',
    ...input.lines.map((l) => `${l.id} [${l.label}${l.list ? " · list" : ""}] ${l.text}`),
    "",
    "THE PAGES kestrel read on the web when it searched for what is new on this topic (cite a page by its number):",
    ...input.pages.map((p) => `[${p.n}] ${p.title} (${p.url})\n${p.text}\n`),
    "What to do:",
    "1. List the newest facts these pages state about the topic: versions, releases, dates, things renamed, retired or",
    "   replaced, new defaults, changed limits. Newest first, each with the numbers of the pages that state it. Don't",
    "   stop at a page that agrees with the lesson: an older page agreeing proves nothing. Prefer the official source",
    "   and the page with the latest date.",
    "2. Compare those facts with the lesson, line by line. A line is out of date when a page states something newer or",
    "   different. A line no page speaks to stays as it is.",
    "3. For each line out of date, write it as it should read now, in the lesson's own voice: plain words, short",
    "   sentences, about the same length. Keep its examples; change only what the pages show changed. A fact the",
    "   lesson lacks and needs goes in a new line after the line it follows, only in a list.",
    "4. Each change names the pages it comes from. Use only what the pages say, never what you remember.",
    '5. When nothing on the pages changes the lesson, the verdict is "current", and checked says what you checked and',
    "   the newest thing you found.",
    "",
    "Answer:",
    "{",
    '  "newest": [{"fact": "<a recent fact, with its version or date when the page gives one>", "sources": [<page numbers>]}],',
    '  "verdict": "update" or "current",',
    '  "checked": "<one or two plain sentences: what you checked and what you found>",',
    '  "changes": [',
    '    {"line": "L4", "text": "<the line as it should read now>", "why": "<what changed, in one short sentence>", "sources": [<page numbers>]},',
    '    {"after": "L6", "text": "<a new line for the same list>", "why": "<what is new, in one short sentence>", "sources": [<page numbers>]}',
    "  ]",
    "}",
  ].join("\n");
}
