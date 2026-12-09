// The guide's inline marks, as its text writes them: **bold**, `code`, [a link](https://…) to another site and
// [a link](#section) to a section of this page. The guide's text lives in src/shared/guide.ts; this turns the marks
// into elements. It follows the shape of the lesson renderer, but the guide cites nothing and marks no italics:
// an external link opens in a new tab, an in-page link stays on this page.
import type { ReactNode } from "react";

const MARK = /`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]\n]+)\]\(([^)\s]+)\)/g;

export function Rich({ text }: { text: string }): ReactNode {
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  MARK.lastIndex = 0;
  let m = MARK.exec(text);
  while (m !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined)
      out.push(
        <code key={key++} className="inline">
          {m[1]}
        </code>,
      );
    else if (m[2] !== undefined)
      out.push(
        <strong key={key++} className="text-strong">
          {m[2]}
        </strong>,
      );
    else
      out.push(
        m[4].startsWith("#") ? (
          <a key={key++} href={m[4]} className="md-link">
            {m[3]}
          </a>
        ) : (
          <a key={key++} href={m[4]} target="_blank" rel="noopener noreferrer" className="md-link">
            {m[3]}
          </a>
        ),
      );
    last = m.index + m[0].length;
    m = MARK.exec(text);
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}
