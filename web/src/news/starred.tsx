// Starred: every story starred, the newest starred first, each a row of its headline, its section's chip, its day and
// its first source. Tapping a row opens the story right here — the full copy its star kept, no trip to its day's page,
// which may have been deleted — and a second tap closes it: every star opens the same way, its day deleted or not.
// The ★ at the row's end unstars it (asking first when the kept copy is all that is left); a live one unstars at once
// and stays in place, struck through, until the page is left: its ★ stars it again.
import { Fragment, useState } from "react";
import type { NewsStar } from "../../../src/shared/news.ts";
import { useConfirm } from "../ui/confirm.tsx";
import { cx } from "../ui/cx.ts";
import { EmptyState } from "../ui/empty.tsx";
import { List, Row } from "../ui/list.tsx";
import { Page } from "../ui/page.tsx";
import { Star } from "../ui/star.tsx";
import { dayName, plural, sentence, useStar, useStars } from "./data.ts";
import { Links, SectionChip, STAR_HINT } from "./story.tsx";

const keyOf = (s: { brief: string; n: number }) => `${s.brief}:${s.n}`;
const thisYear = (day: string) => day.startsWith(String(new Date().getFullYear()));
// a day as the list says it: with its year when it isn't this year's
const dayOf = (day: string) =>
  thisYear(day)
    ? dayName(day)
    : new Date(`${day}T12:00:00`).toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      });

export function NewsStarred() {
  const stars = useStars();
  const star = useStar();
  const sure = useConfirm();
  // the story open under its row, by key; a second tap on the same row closes it
  const [open, setOpen] = useState<string | null>(null);
  // the live stars unstarred here, kept in sight until the page is left, and each one's first starred time, so a star
  // given back keeps its place in the list
  const [left, setLeft] = useState<NewsStar[]>([]);
  const [first, setFirst] = useState<Record<string, string>>({});
  const going = (s: NewsStar) => star.isPending && star.variables.brief === s.brief && star.variables.n === s.n;
  const failed = (s: NewsStar) => star.isError && star.variables.brief === s.brief && star.variables.n === s.n;
  const unstar = async (s: NewsStar) => {
    if (
      !s.shown &&
      !(await sure({
        title: "Unstar it?",
        body: "Its day's page no longer shows it, so the copy kept here goes for good.",
        yes: "Unstar",
        danger: true,
      }))
    )
      return;
    // a live one stays in sight from the press on, so the list never drops it while the stars read again
    const drop = () => setLeft((l) => l.filter((x) => keyOf(x) !== keyOf(s)));
    if (s.shown) {
      setLeft((l) => [...l.filter((x) => keyOf(x) !== keyOf(s)), s]);
      setFirst((f) => ({ [keyOf(s)]: s.starred, ...f }));
    }
    star.mutate(
      { brief: s.brief, n: s.n, on: false },
      { onSuccess: () => setOpen((o) => (o === keyOf(s) ? null : o)), onError: drop },
    );
  };
  const restar = (s: NewsStar) =>
    star.mutate(
      { brief: s.brief, n: s.n, on: true },
      { onSuccess: () => setLeft((l) => l.filter((x) => keyOf(x) !== keyOf(s))) },
    );
  const kept = stars.data;
  const live = new Set((kept?.stars ?? []).map(keyOf));
  const when = (s: NewsStar) => first[keyOf(s)] ?? s.starred;
  const list = kept
    ? [...kept.stars, ...left.filter((s) => !live.has(keyOf(s)))].sort((a, b) => when(b).localeCompare(when(a)))
    : [];
  return (
    <Page
      back={{ to: "/news", label: "News" }}
      title="Starred"
      line={
        kept ? (
          kept.stars.length ? (
            <span className="research-line">
              <span>
                <b className="font-mono text-ink">{kept.stars.length}</b>{" "}
                {plural(kept.stars.length, "story", "stories")} kept
              </span>
              <span>tap a story to read it here</span>
            </span>
          ) : (
            "Star a story on its card: it is kept here, even once its day is deleted."
          )
        ) : stars.isError ? (
          <span className="text-red">{sentence((stars.error as Error).message)}</span>
        ) : (
          "Opening…"
        )
      }
    >
      {stars.isError ? (
        <p className="m-0 text-detail text-red">{sentence((stars.error as Error).message)}</p>
      ) : !kept ? (
        <div className="loading-bar" aria-hidden="true" />
      ) : kept.stars.length === 0 ? (
        <EmptyState
          title="No story starred yet."
          line="Star a story on its card: it is kept here, even once its day is deleted."
        />
      ) : (
        <section className="news-starred" aria-label="Starred stories">
          <List label="Starred stories">
            {list.map((s) => {
              const id = keyOf(s);
              const source = s.story.links[0]?.source;
              const on = live.has(id);
              const isOpen = open === id;
              return (
                <Fragment key={id}>
                  <Row
                    onOpen={() => setOpen(isOpen ? null : id)}
                    title={
                      <span className={cx("line-clamp-2", !on && "news-unstarred")}>
                        {s.story.headline}
                        {isOpen && <span className="sr-only">, open</span>}
                      </span>
                    }
                    line={
                      <>
                        <span className="news-found-line">
                          <SectionChip section={s.story.section} />
                          <span>
                            {dayOf(s.day)}
                            {!s.shown && " · its kept copy"}
                            {source && (
                              <>
                                {" "}
                                · <span className="font-mono">{source}</span>
                              </>
                            )}
                          </span>
                        </span>
                        {/* a refused unstar says so on its own row, as a refused delete does */}
                        {failed(s) && (
                          <span className="block text-red" role="alert">
                            The {star.variables?.on ? "star" : "unstar"} didn't land: {(star.error as Error).message}
                          </span>
                        )}
                      </>
                    }
                    end={
                      <Star
                        bare
                        on={going(s) ? star.variables?.on === true : on}
                        busy={going(s)}
                        label={`Star “${s.story.headline}”`}
                        hint={STAR_HINT}
                        onPress={() => (on ? unstar(s) : restar(s))}
                      />
                    }
                  />
                  {isOpen && (
                    <li className="list-kept">
                      <Kept star={s} />
                    </li>
                  )}
                </Fragment>
              );
            })}
          </List>
        </section>
      )}
    </Page>
  );
}

// a starred story's kept copy, open under its row: its day, its headline, then its card's words — its section's chip,
// its number, its source, the story, its links. The row's own ★ unstars it; nothing here needs the day's page.
function Kept({ star }: { star: NewsStar }) {
  const s = star.story;
  return (
    <div className="news-kept">
      <p className="eyebrow m-0">
        Starred · {dayOf(star.day)}
        {!star.shown && " · its day's page no longer shows it"}
      </p>
      <h2 className="m-0 text-head">{s.headline}</h2>
      <div className="news-story-meta">
        <SectionChip section={s.section} />
        {s.figure && !s.unsure && (
          <span
            className={cx("money", s.trend === "up" && "tone-great", s.trend === "down" && "tone-poor")}
            title="The number that matters"
          >
            {s.figure}
          </span>
        )}
        {s.links[0] && <span className="news-story-from">{s.links[0].source}</span>}
      </div>
      <p className="m-0 text-body text-ink">{s.text}</p>
      {s.unsure && <p className="m-0 text-small text-muted">A number here wasn't found in its sources.</p>}
      <div className="news-story-foot">
        {s.links.map((l) => (
          <Links key={l.url} link={l} />
        ))}
      </div>
      <p className="m-0 text-small text-muted">This is the copy its star kept.</p>
    </div>
  );
}
