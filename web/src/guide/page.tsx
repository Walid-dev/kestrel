// The Field Guide page: the guide's text (src/shared/guide.ts, shared with the Ask helper) rendered as one long
// document — thirteen sections, thirteen hand-drawn diagrams, the concept cards, two checklists and four copyable
// templates. The content is data, the look is here and in styles.css (gd-*): the page holds no guide words of its
// own, so the same text feeds the Ask helper on the server. Ticks live in this browser (localStorage), the app's
// way for small UI state; there is no server store for them.

import { useRef } from "react";
import {
  type Block,
  type ConceptCard as ConceptCardData,
  type Fig,
  GUIDE,
  GUIDE_CONCEPTS,
  GUIDE_HEAD,
  GUIDE_TOC,
} from "../../../src/shared/guide.ts";
import { Ask } from "../ask.tsx";
import { Checklist } from "../ui/checklist.tsx";
import { CopyButton } from "../ui/copy.tsx";
import { cx } from "../ui/cx.ts";
import { Page } from "../ui/page.tsx";
import { RailPart, WithRail } from "../ui/rail.tsx";
import { Diagram } from "./diagrams.tsx";
import { Rich } from "./rich.tsx";

// where the ticks of both checklists (§9 and §10) are kept: one key, one store, so the two lists agree
const TICKS_KEY = "kestrel-guide-checks";

// the level pill's words, by kind: the source writes them out, the data keeps the kind
const LEVEL_TEXT = { unit: "in a business unit", port: "in a portfolio", corp: "in Corporate" } as const;

// the tag chip's word when the idea does not say its own: the source has one "flags" among the "drafts"
const TAG_TEXT = { read: "reads", draft: "drafts", act: "acts" } as const;

export function Guide() {
  return (
    <Page
      width="reading"
      title={<Rich text={GUIDE_HEAD.title} />}
      eyebrow={GUIDE_HEAD.eyebrow}
      app="Guide"
      line={<Rich text={GUIDE_HEAD.lede} />}
    >
      <WithRail
        label="Contents of the guide"
        className="gd-rail-sticky"
        rail={
          <RailPart title="Contents" count={GUIDE_TOC.length} id="guide-contents">
            <ol className="gd-rail-list">
              {GUIDE_TOC.map((t) => (
                <li key={t.id}>
                  <a href={`#${t.id}`} className="gd-rail-link">
                    {t.label}
                  </a>
                </li>
              ))}
            </ol>
          </RailPart>
        }
      >
        <div className="gd-doc">
          <header className="gd-doc-head">
            <ul className="gd-chips">
              {GUIDE_HEAD.chips.map((c, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: the head's chips are fixed once written
                <li key={i} className="gd-chip">
                  <Rich text={c} />
                </li>
              ))}
            </ul>
            <p className="gd-muted gd-prov">
              <Rich text={GUIDE_HEAD.provenance} />
            </p>
          </header>
          {GUIDE.map((s) => (
            <SectionView key={s.id} section={s} />
          ))}
          {/* Ask: the guide is the context; the answers come from it and nowhere else */}
          <Ask
            app="guide"
            refId="field-guide"
            title="Ask about the guide"
            placeholder="Ask about the field guide"
            starters={[
              "What should I do in my first 30 days?",
              "Explain the core and the task pack split",
              "What is the difference between RAG and fine-tuning?",
              "How do I pick the first project?",
            ]}
          />
        </div>
      </WithRail>
    </Page>
  );
}

function SectionView({ section }: { section: { id: string; n: number; title: string; blocks: Block[] } }) {
  return (
    <section id={section.id} className="gd-section">
      <h2 className="gd-h2">
        <span className="gd-n" aria-hidden="true">
          {section.n}
        </span>
        <Rich text={section.title} />
      </h2>
      {section.blocks.map((b, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a block list is written once and never reordered
        <BlockView key={i} block={b} />
      ))}
      {section.id === "concepts" && (
        <>
          <ol className="gd-kindex">
            {GUIDE_CONCEPTS.index.map((c) => (
              <li key={c.id}>
                <a href={`#${c.id}`} className="md-link">
                  {c.label}
                </a>
              </li>
            ))}
          </ol>
          {GUIDE_CONCEPTS.cards.map((card) => (
            <ConceptView key={card.id} card={card} />
          ))}
        </>
      )}
    </section>
  );
}

function ConceptView({ card }: { card: ConceptCardData }) {
  return (
    <article id={card.id} className="gd-concept">
      <h3 className="gd-concept-h">
        <span className="gd-n" aria-hidden="true">
          {card.n}
        </span>
        <Rich text={card.title} />
      </h3>
      {card.blocks.map((b, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a block list is written once and never reordered
        <BlockView key={i} block={b} />
      ))}
    </article>
  );
}

// every block the guide data can hold, in one place: the data says what a passage is, this says how it looks
function BlockView({ block }: { block: Block }) {
  switch (block.kind) {
    case "p":
      return (
        <p className="gd-p">
          <Rich text={block.text} />
        </p>
      );
    case "lines":
      return (
        <p className="gd-lines">
          {block.lines.map((l, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the sentences are fixed once written
            <span key={i} className="gd-line">
              <Rich text={l} />
            </span>
          ))}
        </p>
      );
    case "like":
      return (
        <p className="gd-like">
          <Rich text={block.text} />
        </p>
      );
    case "muted":
      return (
        <p className="gd-muted">
          <Rich text={block.text} />
        </p>
      );
    case "ul":
      return (
        <ul className="gd-ul">
          {block.items.map((t, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the list items are fixed once written
            <li key={i}>
              <Rich text={t} />
            </li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol className="gd-ol">
          {block.items.map((t, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the list items are fixed once written
            <li key={i}>
              <Rich text={t} />
            </li>
          ))}
        </ol>
      );
    case "steps":
      return (
        <ol className={cx("gd-steps", block.tri && "gd-steps-tri")}>
          {block.items.map((it, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the steps are fixed once written
            <li key={i}>
              <span className="gd-num">{i + 1}</span>
              <div>
                <span className="gd-t">
                  <Rich text={it.t} />
                </span>
                <p className="gd-p">
                  <Rich text={it.p} />
                </p>
              </div>
            </li>
          ))}
        </ol>
      );
    case "ways":
      return (
        <ul className="gd-ways">
          {block.items.map((it, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the ways are fixed once written
            <li key={i} className="gd-way">
              <span className="gd-t">
                <Rich text={it.t} />
              </span>
              <Dl rows={it.rows.map((r) => ({ t: r.dt, p: r.dd }))} />
            </li>
          ))}
        </ul>
      );
    case "levels":
      return (
        <ul className="gd-levels">
          {block.items.map((it, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the three levels are fixed once written
            <li key={i} className="gd-level">
              <span className={cx("gd-lv", `gd-lv-${it.lv}`)}>{LEVEL_TEXT[it.lv]}</span>
              <span className="gd-t">
                <Rich text={it.t} />
              </span>
              <p className="gd-p">
                <Rich text={it.p} />
              </p>
            </li>
          ))}
        </ul>
      );
    case "versus":
      return (
        <table className="gd-versus">
          <thead>
            <tr>
              <th scope="col">
                <Rich text={block.head[0]} />
              </th>
              <th scope="col">
                <Rich text={block.head[1]} />
              </th>
            </tr>
          </thead>
          <tbody>
            {block.rows.map((r, i) =>
              r.head ? (
                // biome-ignore lint/suspicious/noArrayIndexKey: the table's rows are fixed once written
                <tr key={i}>
                  <th colSpan={2} scope="colgroup">
                    <Rich text={r.cells[0]} />
                  </th>
                </tr>
              ) : (
                // biome-ignore lint/suspicious/noArrayIndexKey: the table's rows are fixed once written
                <tr key={i}>
                  <td>
                    <Rich text={r.cells[0]} />
                  </td>
                  <td>
                    <Rich text={r.cells[1]} />
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      );
    case "stats":
      return (
        <div className="gd-stats">
          {block.items.map((it, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the stats are fixed once written
            <div key={i} className="gd-stat">
              <div className="gd-stat-num">{it.num}</div>
              <div className="gd-stat-lbl">
                <Rich text={it.lbl} />
              </div>
            </div>
          ))}
        </div>
      );
    case "fig":
      return <FigView fig={block.fig} />;
    case "figrow":
      return (
        <div className="gd-figrow">
          <FigView fig={block.fig} />
          <div className="gd-figside">
            {block.side.map((b, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: a block list is written once and never reordered
              <BlockView key={i} block={b} />
            ))}
          </div>
        </div>
      );
    case "pairs":
      return (
        <ul className="gd-pairs">
          {block.items.map((it, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the pairs are fixed once written
            <li key={i} className="gd-pair">
              <span className="gd-t">
                <Rich text={it.t} />
              </span>
              <p className="gd-p">
                <Rich text={it.p} />
              </p>
              {it.why && (
                <p className="gd-why">
                  <Rich text={it.why} />
                </p>
              )}
            </li>
          ))}
        </ul>
      );
    case "ideas":
      return (
        <div className="gd-ideas">
          {block.items.map((idea) => (
            <article key={idea.id} id={idea.id} className="gd-idea">
              <h4 className="gd-idea-h">
                <span className="gd-n" aria-hidden="true">
                  {idea.n}
                </span>
                <Rich text={idea.title} />
                <span className={cx("gd-tag", `gd-tag-${idea.tag}`)}>{idea.tagText ?? TAG_TEXT[idea.tag]}</span>
              </h4>
              <Dl rows={idea.rows.map((r) => ({ t: r.t, p: r.p }))} />
            </article>
          ))}
        </div>
      );
    case "verts":
      return (
        <ul className="gd-verts">
          {block.items.map((it, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the verticals are fixed once written
            <li key={i} className="gd-ver">
              <span className="gd-t">
                <Rich text={it.t} />
              </span>
              <p className="gd-p">
                <Rich text={it.list} />
              </p>
              {it.care && (
                <p className="gd-care">
                  <Rich text={it.care} />
                </p>
              )}
            </li>
          ))}
        </ul>
      );
    case "when":
      return (
        <ul className="gd-when">
          {block.items.map((it, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the rows are fixed once written
            <li key={i} className="gd-when-row">
              <span className="gd-t">
                <Rich text={it.t} />
              </span>
              <span>
                <Rich text={it.p} />
              </span>
            </li>
          ))}
        </ul>
      );
    case "aside":
      return (
        <aside className="gd-aside">
          {block.label && (
            <p className="gd-hand-label">
              <Rich text={block.label} />
            </p>
          )}
          {block.blocks.map((b, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a block list is written once and never reordered
            <BlockView key={i} block={b} />
          ))}
        </aside>
      );
    case "kb":
      return (
        <section className={cx("gd-kb", `gd-kb-${block.variant}`)}>
          <p className="gd-hand-label">
            <Rich text={block.label} />
          </p>
          {block.blocks.map((b, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a block list is written once and never reordered
            <BlockView key={i} block={b} />
          ))}
        </section>
      );
    case "srcnote":
      return (
        <p className="gd-srcnote">
          <Rich text={block.text} />
        </p>
      );
    case "details":
      return (
        <details className="gd-details">
          <summary>
            <Rich text={block.summary} />
          </summary>
          {block.note && (
            <p className="gd-muted">
              <Rich text={block.note} />
            </p>
          )}
          {block.blocks.map((b, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a block list is written once and never reordered
            <BlockView key={i} block={b} />
          ))}
        </details>
      );
    case "h3":
      return (
        <h3 className="gd-h3">
          <Rich text={block.text} />
        </h3>
      );
    case "checks":
      return (
        <Checklist
          storageKey={TICKS_KEY}
          unit={block.unit}
          total={block.total}
          parts={block.parts}
          render={(text) => <Rich text={text} />}
        />
      );
    case "templates":
      return (
        <div className="gd-templates">
          {block.items.map((it) => (
            <TemplateView key={it.id} item={it} />
          ))}
        </div>
      );
    case "glossary":
      return (
        <dl className="gd-glossary">
          {block.items.map((it, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the glossary is fixed once written
            <div key={i} className="gd-gterm">
              <dt>
                <Rich text={it.term} />
              </dt>
              <dd>
                <Rich text={it.def} />
              </dd>
            </div>
          ))}
        </dl>
      );
    case "sources":
      return (
        <div className="gd-sources">
          {block.groups.map((g, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the source groups are fixed once written
            <section key={i} className="gd-src-group">
              {g.title && (
                <h3 className="gd-h3">
                  <Rich text={g.title} />
                </h3>
              )}
              {g.note && (
                <p className="gd-muted">
                  <Rich text={g.note} />
                </p>
              )}
              <ul className="gd-srcs">
                {g.items.map((s, j) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: the sources are fixed once written
                  <li key={j}>
                    <Rich text={s} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      );
  }
}

// a diagram with its caption and, for the company section, the colour key: the key is content, so it travels with
// the figure's data
function FigView({ fig }: { fig: Fig }) {
  return (
    <figure className="gd-fig">
      <div className="gd-sketch">
        <Diagram id={fig.id} />
        {fig.key && (
          <ul className="gd-key">
            {fig.key.map((k, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the colour key is fixed once written
              <li key={i} className="gd-key-item">
                <i className={cx("gd-sw", `gd-sw-${k.swatch}`)} aria-hidden="true" />
                <Rich text={k.label} />
              </li>
            ))}
          </ul>
        )}
      </div>
      <figcaption className="gd-cap">
        <Rich text={fig.caption} />
      </figcaption>
    </figure>
  );
}

// one template: its text, a Copy button, and a fallback for browsers that refuse the clipboard — select the text
// so it can be copied by hand, the way the source document did
function TemplateView({ item }: { item: { id: string; label: string; text: string } }) {
  const pre = useRef<HTMLPreElement>(null);
  return (
    <div className="gd-draft">
      <div className="gd-draft-head">
        <p className="gd-hand-label">
          <Rich text={item.label} />
        </p>
        <CopyButton
          text={item.text}
          refuseLabel="Selected"
          onRefuse={() => {
            const el = pre.current;
            if (!el) return;
            const range = document.createRange();
            range.selectNodeContents(el);
            const sel = window.getSelection();
            sel?.removeAllRanges();
            sel?.addRange(range);
          }}
        />
      </div>
      <pre id={item.id} className="gd-pre">
        {item.text}
      </pre>
    </div>
  );
}

// the term-and-definition pairs the guide uses in three places (ways, ideas): one list, one look
function Dl({ rows }: { rows: { t: string; p: string }[] }) {
  return (
    <dl className="gd-dl">
      {rows.map((r, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the rows are fixed once written
        <div key={i} className="gd-dl-row">
          <dt>
            <Rich text={r.t} />
          </dt>
          <dd>
            <Rich text={r.p} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
