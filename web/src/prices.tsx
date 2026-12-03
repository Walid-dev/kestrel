// Prices: one search for something to buy, in my words: an exact product or a need, with any question. kestrel searches
// the web, reads the shops' own pages for their prices, and the computer's model sorts what came back in rounds, then
// writes the notes: the best price, the best value, a step up, the alternatives worth a look. Every price is the shop
// page's own and every number in a note is checked against them. Each search is kept; Ask, under a result, takes the
// questions that follow.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { formatMoney } from "../../src/shared/kinds.ts";
import {
  IS_WORDS,
  type NoteKind,
  OFFERS,
  offerRows,
  offPercent,
  type PriceOffer,
  type PriceResult,
  type PricesItem,
  type PricesRun,
  REGION_CURRENCY,
  type Where,
} from "../../src/shared/prices.ts";
import { Ask as AskBox } from "./ask.tsx";
import { Card } from "./ui/card.tsx";
import { useConfirm } from "./ui/confirm.tsx";
import { cx } from "./ui/cx.ts";
import { EmptyState } from "./ui/empty.tsx";
import { Field } from "./ui/field.tsx";
import { KindFilters, KindList, useKind } from "./ui/kind-list.tsx";
import { List, Row as ListRow } from "./ui/list.tsx";
import { Page } from "./ui/page.tsx";
import { RailPart, WithRail } from "./ui/rail.tsx";
import { SectionHead } from "./ui/section.tsx";

const WORDS_MAX = 1000; // the server's limit
// what to look for, when nothing is asked yet: a tap puts one in the box
const STARTERS = [
  "A quiet kettle under $90, is there a better value?",
  "Noise-cancelling headphones for flights",
  "A 27-inch monitor for work, and a cheaper alternative",
];
const GONE = "It may have been deleted.";
const NOTE_WORDS: Record<NoteKind, string> = {
  "best-price": "Best price",
  "best-value": "Best value",
  "step-up": "A step up",
  alternative: "Alternative",
  sale: "On sale",
  "watch-out": "Watch out",
};
const day = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n: number, one: string) => `${one}${n === 1 ? "" : "s"}`;
const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
};

async function send(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = (await res.json().catch(() => ({}))) as { error?: string; id?: string };
  if (!res.ok) throw new Error(j.error ?? `${res.status}`);
  return j;
}

// where this phone says it is (its language's region), for the first search: the country's name and its currency
// when it is a common one; any of it can be changed, and each search keeps its own
function fromPhone(): Where {
  try {
    const region = new Intl.Locale(navigator.language).maximize().region ?? "";
    const country = region ? (new Intl.DisplayNames(["en"], { type: "region" }).of(region) ?? "") : "";
    return { country, currency: REGION_CURRENCY[region] ?? "" };
  } catch {
    return { country: "", currency: "" };
  }
}

const deleteSearch = (title: string) => ({
  title: "Delete this search?",
  body: `“${title}” and its offers are deleted for good.`,
  yes: "Delete",
  danger: true,
});

export function Prices() {
  const [params, setParams] = useSearchParams();
  const open = params.get("open");
  const rest = new URLSearchParams(params);
  rest.delete("open");
  const openId = (id: string) =>
    setParams((p) => {
      const next = new URLSearchParams(p);
      next.set("open", id);
      return next;
    });
  return open ? (
    <ResultView
      id={open}
      back={{ to: `/prices${rest.size ? `?${rest}` : ""}`, label: "Prices" }}
      onBack={() => setParams(rest)}
      onOpen={openId}
    />
  ) : (
    <Landing onOpen={openId} />
  );
}

// the landing, Research's layout: the searches in the main column, the box in the rail on its right on a computer; on
// a phone the box first
function Landing({ onOpen }: { onOpen: (id: string) => void }) {
  const queryClient = useQueryClient();
  const [words, setWords] = useState("");
  // where I buy: as I set it here, else where the newest search bought, else where the phone says it is
  const [where, setWhere] = useState<Where | null>(null);
  const [editing, setEditing] = useState(false);
  const box = useRef<HTMLElement>(null);
  const list = useQuery({
    queryKey: ["prices"],
    queryFn: async () => {
      const res = await fetch("/api/prices");
      if (!res.ok) throw new Error(`The searches didn't load (${res.status})`);
      return (await res.json()) as { prices: PricesItem[]; where: Where | null };
    },
    refetchInterval: (q) => (q.state.data?.prices.some((r) => r.state === "running") ? 2000 : false),
  });
  const shown: Where = where ?? list.data?.where ?? fromPhone();
  const ready = shown.country.trim() !== "" && /^[A-Za-z]{3}$/.test(shown.currency.trim());
  const start = useMutation({
    mutationFn: () => send("/api/prices", "POST", { words, where: shown }),
    onSuccess: () => {
      setWords("");
      setEditing(false);
      queryClient.invalidateQueries({ queryKey: ["prices"] });
    },
  });
  const sure = useConfirm();
  const forget = useMutation({
    mutationFn: (id: string) => send(`/api/prices/${encodeURIComponent(id)}`, "DELETE"),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["prices"] }),
  });
  const rows = list.data?.prices ?? [];
  const running = rows.find((r) => r.state === "running");
  const kept = rows.filter((r) => r.state !== "running");
  const go = () => {
    if (!ready) return setEditing(true);
    start.mutate();
  };
  const set = (part: Partial<Where>) => setWhere({ ...shown, ...part });

  return (
    <Page
      app="Prices"
      eyebrow="Best price, from the web"
      title="Prices"
      line={
        running ? (
          <>
            <span className="dot tone-green pulse mr-2 inline-block align-middle" aria-hidden="true" />
            Searching the shops
          </>
        ) : (
          kept[0] && (
            <>
              Last searched <b className="font-medium text-ink">{day(kept[0].started)}</b>
            </>
          )
        )
      }
    >
      <WithRail
        railFirst
        className="research-land"
        label="A new search"
        rail={
          <RailPart id="prices-new" title="New search">
            <section ref={box} className="card card-stack research-ask" aria-label="A new search">
              <Field
                label="What do you want to buy?"
                placeholder="A product, as exactly as you know it, or what you need, with any question"
                value={words}
                onChange={(v) => setWords(v.slice(0, WORDS_MAX))}
                onSend={go}
                sendLabel="Search"
                busy={start.isPending || Boolean(running)}
                hint={running ? "Searching the shops…" : "Enter sends · Shift+Enter for a new line"}
                tall
              />
              {/* where I buy: the searches name the country, and a price must be in its currency */}
              {editing || !ready ? (
                <div className="flex flex-wrap items-end gap-2">
                  <label className="grid min-w-0 flex-1 gap-1">
                    <span className="text-small text-muted">Country</span>
                    <input
                      className="input w-full"
                      value={shown.country}
                      maxLength={60}
                      placeholder="Canada"
                      onChange={(e) => set({ country: e.target.value })}
                    />
                  </label>
                  <label className="grid w-24 gap-1">
                    <span className="text-small text-muted">Currency</span>
                    <input
                      className="input w-full font-mono uppercase"
                      value={shown.currency}
                      maxLength={3}
                      placeholder="CAD"
                      onChange={(e) => set({ currency: e.target.value.toUpperCase() })}
                    />
                  </label>
                  {ready && (
                    <button type="button" className="btn" onClick={() => setEditing(false)}>
                      Done
                    </button>
                  )}
                </div>
              ) : (
                <p className="m-0 flex flex-wrap items-center gap-x-2 text-small text-muted">
                  <span>
                    Shops in <b className="font-medium text-ink">{shown.country}</b>, prices in{" "}
                    <b className="font-mono font-medium text-ink">{shown.currency.toUpperCase()}</b>
                  </span>
                  <button type="button" className="btn btn-sm btn-quiet" onClick={() => setEditing(true)}>
                    Change
                  </button>
                </p>
              )}
              {start.isError && <p className="m-0 text-detail text-red">{sentence((start.error as Error).message)}</p>}
            </section>
          </RailPart>
        }
      >
        <section className="research-answers" aria-labelledby={kept.length > 0 ? "prices-searches" : undefined}>
          {kept.length > 0 && <SectionHead id="prices-searches" title="Searches" count={kept.length} />}
          {list.isError && <p className="m-0 text-detail text-red">{(list.error as Error).message}</p>}
          {forget.isError && (
            <p className="m-0 text-detail text-red">The delete didn't land: {(forget.error as Error).message}</p>
          )}
          {(list.isLoading || running || kept.length > 0) && (
            <div className="research-grid" aria-busy={list.isLoading}>
              {list.isLoading && ["a", "b", "c"].map((k) => <div key={k} className="card skeleton min-h-36" />)}
              {running && (
                <Card
                  tone="green"
                  title={<span className="line-clamp-2">{running.words}</span>}
                  onOpen={() => onOpen(running.id)}
                  meta={
                    <span className="chip chip-caps tone-green">
                      <span className="dot pulse" aria-hidden="true" />
                      Searching
                    </span>
                  }
                  end={<span className="research-date-end font-mono">{day(running.started)}</span>}
                >
                  <p className="m-0 line-clamp-2">{running.step || "Starting"}…</p>
                  <div className="loading-bar mt-3" aria-hidden="true" />
                </Card>
              )}
              {kept.map((r) => {
                const name = r.product || r.words;
                return (
                  <Card
                    key={r.id}
                    title={<span className="line-clamp-2">{name}</span>}
                    busy={forget.isPending && forget.variables === r.id}
                    figure={r.lead ? <span className="money">{formatMoney(r.lead.price, r.currency)}</span> : undefined}
                    meta={
                      r.state === "failed" ? (
                        <span className="chip chip-caps tone-red">Failed</span>
                      ) : r.lead ? (
                        <span className="text-small">
                          Best at <b className="font-medium text-ink">{r.lead.shop}</b>
                        </span>
                      ) : r.count > 0 ? (
                        <span className="text-small">
                          <b className="font-mono font-medium text-ink">{r.count}</b> {plural(r.count, "offer")}
                        </span>
                      ) : (
                        <span className="text-small">No price read</span>
                      )
                    }
                    end={<span className="font-mono">{day(r.started)}</span>}
                    onOpen={() => onOpen(r.id)}
                    removeLabel={`Delete “${name}”`}
                    onRemove={async () => {
                      if (await sure(deleteSearch(name))) forget.mutate(r.id);
                    }}
                  >
                    <p className="m-0 line-clamp-2">{r.state === "failed" ? sentence(r.error) : r.short}</p>
                  </Card>
                );
              })}
            </div>
          )}
          {list.data && rows.length === 0 && (
            <EmptyState
              title="Nothing searched yet."
              line="Say what you want to buy: kestrel reads the shops' own prices and compares them. Try one of these:"
              action={
                <fieldset className="pills">
                  <legend className="sr-only">Searches to start with</legend>
                  <div className="pills-row">
                    {STARTERS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        className="pill"
                        onClick={() => {
                          setWords(s);
                          box.current?.querySelector("textarea")?.focus();
                        }}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </fieldset>
              }
            />
          )}
        </section>
      </WithRail>
    </Page>
  );
}

function ResultView({
  id,
  back,
  onBack,
  onOpen,
}: {
  id: string;
  back: { to: string; label: string };
  onBack: () => void;
  onOpen: (id: string) => void; // another search, opened in this one's place (Search again's)
}) {
  const queryClient = useQueryClient();
  const one = useQuery({
    queryKey: ["prices", id],
    queryFn: async () => {
      const res = await fetch(`/api/prices/${encodeURIComponent(id)}`);
      if (res.status === 404) throw new Error(GONE);
      if (!res.ok) throw new Error(`The server answered ${res.status}: try again in a moment.`);
      return (await res.json()) as PricesRun;
    },
    retry: (n, e) => e.message !== GONE && n < 3,
    refetchInterval: (q) => (q.state.data?.state === "running" ? 2000 : false),
  });
  const sure = useConfirm();
  const drop = useMutation({
    mutationFn: () => send(`/api/prices/${encodeURIComponent(id)}`, "DELETE"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["prices"] });
      onBack();
    },
  });
  // the same words again, where I bought them: the new search opens, the old one stays in the list
  const again = useMutation({
    mutationFn: () => send(`/api/prices/${encodeURIComponent(id)}/again`, "POST"),
    onSuccess: (j) => {
      queryClient.invalidateQueries({ queryKey: ["prices"] });
      if (j.id) onOpen(j.id);
    },
  });
  const againButton = (
    <button type="button" className="btn" disabled={again.isPending} onClick={() => again.mutate()}>
      {again.isPending ? "Starting…" : "Search again"}
    </button>
  );
  const againError = again.isError && (
    <p className="m-0 text-small text-red" role="alert">
      {sentence((again.error as Error).message)}
    </p>
  );
  const r = one.data;
  const head = { back, app: "Prices", eyebrow: "Best price, from the web" } as const;
  if (!r)
    return one.isError ? (
      <Page {...head} title="This search didn't open">
        {(one.error as Error).message === GONE ? (
          <EmptyState
            title="This search isn't here any more."
            line="It may have been deleted. Open Prices to find the others."
            action={
              <Link to={back.to} className="btn">
                Open Prices
              </Link>
            }
          />
        ) : (
          <EmptyState
            title="It didn't load."
            line={(one.error as Error).message}
            action={
              <button type="button" className="btn" onClick={() => one.refetch()}>
                Try again
              </button>
            }
          />
        )}
      </Page>
    ) : (
      <Page {...head} title="Opening the search…" />
    );
  const res = r.result;
  // the head's line: the facts with their values bold (offers, pages read, the model, the day)
  const line = (
    <span className="research-line">
      {r.state === "failed" && <span className="chip chip-caps tone-red">Failed</span>}
      {res && (
        <span>
          <b className="font-mono text-ink">{res.offers.length}</b> {plural(res.offers.length, "offer")}
        </span>
      )}
      {res && (
        <span>
          <b className="font-mono text-ink">{res.read}</b> {plural(res.read, "page")} read
        </span>
      )}
      {res && <span className="font-mono">{res.model}</span>}
      <span>
        <b className="font-medium text-ink">{when(r.started)}</b>
      </span>
    </span>
  );
  if (!res)
    return (
      <Page {...head} line={line} title={r.words} actions={r.state === "failed" ? againButton : undefined}>
        {againError}
        <Card>
          {r.state === "running" ? (
            <span className="flex items-center gap-3">
              <span className="dot tone-green pulse" />
              <span className="text-muted">{r.step || "Starting"}…</span>
            </span>
          ) : (
            <span className="text-red">{sentence(r.error)}</span>
          )}
        </Card>
      </Page>
    );
  const byN = new Map(res.offers.map((o) => [o.n, o]));
  return (
    <Page {...head} line={line} title={res.product || r.words} actions={againButton}>
      {againError}
      <WithRail
        className="research-report"
        label="How it searched, and the shops it couldn't read"
        rail={<Searched result={res} />}
      >
        <div className="grid content-start gap-4">
          <p className="m-0 max-w-[68ch] text-read text-ink">{res.short}</p>
          {res.notesFailed && (
            <div className="callout tone-yellow">
              <p className="m-0">
                The notes didn't come: {res.notesFailed} The offers below are still the shops' own prices.
              </p>
            </div>
          )}
          {res.notes.length > 0 && (
            <Card>
              {res.notes.map((n) => {
                const cited = n.offers.map((x) => byN.get(x)).filter((o): o is PriceOffer => Boolean(o));
                return (
                  <div key={`${n.kind}:${n.text}`} className="grid gap-1">
                    <span className={cx("eyebrow", n.kind === "watch-out" ? "tone-yellow" : "tone-violet")}>
                      {NOTE_WORDS[n.kind]}
                    </span>
                    <p className="m-0 text-read text-ink">{n.text}</p>
                    {cited.length > 0 && (
                      <p className="m-0 flex flex-wrap gap-x-3 text-small">
                        {cited.map((o) => (
                          <a key={o.n} href={o.url} target="_blank" rel="noreferrer noopener">
                            {o.shop} ↗
                          </a>
                        ))}
                      </p>
                    )}
                  </div>
                );
              })}
            </Card>
          )}
          {res.dropped > 0 && (
            <p className="m-0 text-small text-muted">
              {res.dropped} {plural(res.dropped, "note")} left out: a number in it wasn't in the offers.
            </p>
          )}
          <blockquote className="inner m-0 grid gap-1 text-detail">
            <span className="eyebrow">You asked</span>
            <span className="text-ink">{r.words}</span>
            <span className="text-muted">
              Shops in {r.country}, prices in {r.currency}
            </span>
          </blockquote>
        </div>
      </WithRail>
      {res.offers.length > 0 && <Offers result={res} currency={r.currency} />}
      {/* Ask, the page wide under the offers: about these prices, and what else to look at */}
      <AskBox
        app="prices"
        refId={id}
        title="Ask about these prices"
        placeholder="Ask about the offers: the best value, a cheaper alternative, which size to take"
        starters={["Which is the best value?", "Is there a cheaper alternative?", "Which size is the better deal?"]}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn btn-danger"
          disabled={drop.isPending}
          onClick={async () => {
            if (await sure(deleteSearch(res.product || r.words))) drop.mutate();
          }}
        >
          Delete this search
        </button>
        {drop.isError && (
          <span className="text-detail text-red">The delete didn't land: {(drop.error as Error).message}</span>
        )}
      </div>
    </Page>
  );
}

// the offers: the list engine's filter card (the product, other sizes, alternatives; in stock; on sale) and its list,
// a card each on a phone and one table on a computer, each with the shop's page a tap away
function Offers({ result, currency }: { result: PriceResult; currency: string }) {
  const kind = { ...OFFERS, currency };
  const state = useKind(kind, offerRows(result.offers), {
    find: (row) => `${row.values.name} ${row.values.shop}`,
  });
  const byId = new Map(result.offers.map((o) => [String(o.n), o]));
  const of = (id: string) => byId.get(id) as PriceOffer;
  const sale = (o: PriceOffer) =>
    o.regular !== null && offPercent(o.price, o.regular) !== null ? (
      <span key="sale">
        Was <s className="font-mono">{formatMoney(o.regular, currency)}</s> ·{" "}
        <b className="font-mono text-ink">{offPercent(o.price, o.regular)}%</b> off
      </span>
    ) : null;
  const what = (o: PriceOffer) => (o.is === "product" ? "" : `${IS_WORDS[o.is]}${o.why ? `: ${o.why}` : ""}`);
  // a range's low end: the shop's options cost different prices, so the price shown may not be mine
  const range = (o: PriceOffer) =>
    o.from ? (
      <span key="from">
        From <b className="font-mono text-ink">{formatMoney(o.price, currency)}</b>: its options' prices differ
      </span>
    ) : null;
  return (
    <section className="grid gap-3" aria-labelledby="prices-offers">
      <SectionHead id="prices-offers" title="Offers" count={result.offers.length} />
      {result.offers.length > 3 && <KindFilters state={state} findLabel="Search the offers" />}
      <KindList
        kind={kind}
        rows={state.shown}
        label="Offers"
        first={{
          label: "Offer",
          cell: (row) => {
            const o = of(row.id);
            return (
              <span className="grid gap-1">
                <a href={o.url} target="_blank" rel="noreferrer noopener" className="font-medium text-strong">
                  {o.name}
                </a>
                <span className="text-small text-muted">
                  {o.shop}
                  {what(o) && ` · ${what(o)}`}
                  {o.from && ` · from ${formatMoney(o.price, currency)}, by option`}
                </span>
              </span>
            );
          },
        }}
        columns={[{ field: "price" }, { field: "regular" }, { field: "off" }, { field: "stock", words: true }]}
        meta={(row) => <span className="text-small">{of(row.id).shop}</span>}
        figure={(row) => {
          const o = of(row.id);
          return <span className="money">{`${o.from ? "from " : ""}${formatMoney(o.price, currency)}`}</span>;
        }}
        lines={(row) => {
          const o = of(row.id);
          const stock = row.values.stock ? <span key="stock">{String(row.values.stock)}</span> : null;
          const parts = [range(o), sale(o), stock, what(o) ? <span key="what">{what(o)}</span> : null].filter(Boolean);
          return parts.length ? <p className="m-0 flex flex-wrap gap-x-3 text-small">{parts}</p> : null;
        }}
        facts={[]}
        actions={(row) => (
          <a className="btn btn-sm" href={of(row.id).url} target="_blank" rel="noreferrer noopener">
            Open the shop ↗
          </a>
        )}
      />
    </section>
  );
}

// how it searched, beside the result on a computer (under it on a phone): the rounds, the searches, and the shops
// whose pages gave no price, each a link with why
function Searched({ result }: { result: PriceResult }) {
  return (
    <>
      <details className="research-fold">
        <summary className="disclosure">
          How it searched <span className="font-mono text-small text-muted">{result.searches.length}</span>
        </summary>
        <div className="card card-stack mt-1 gap-2 text-detail">
          <p className="m-0 text-muted">
            <b className="font-mono text-ink">{result.rounds}</b> {plural(result.rounds, "round")} ·{" "}
            <b className="font-mono text-ink">{result.read}</b> {plural(result.read, "page")} opened
          </p>
          {result.searches.map((s) => (
            <p key={s} className="m-0 text-ink">
              {s}
            </p>
          ))}
        </div>
      </details>
      {result.links.length > 0 && (
        <RailPart id="prices-unread" title="Shops it couldn't read" count={result.links.length}>
          <List>
            {result.links.map((l) => (
              <ListRow
                key={l.url}
                href={l.url}
                title={l.title || host(l.url)}
                line={
                  <>
                    <span className="font-mono">{host(l.url)}</span> · {sentence(l.why)}
                  </>
                }
              />
            ))}
          </List>
        </RailPart>
      )}
    </>
  );
}
