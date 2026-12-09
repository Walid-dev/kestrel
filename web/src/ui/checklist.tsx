// A checklist whose ticks are kept on this device: one storage key holds the keys of the ticked items, and every
// checklist on the page that shares a key shows the same ticks, because they read one store in this file. The keys
// are stable, so a tick survives a rewrite of the text around it. Each part shows its own count, or one count for
// the whole list when total is set. The page passes render(), so the item and gate text can carry its marks.

import type { ReactNode } from "react";
import { useSyncExternalStore } from "react";

export type CheckItem = { k: string; text: string };
export type CheckPart = { title?: string; items: CheckItem[]; gate?: string };

const cache = new Map<string, Set<string>>();
const subs = new Map<string, Set<() => void>>();

function read(key: string): Set<string> {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return new Set(Array.isArray(kept) ? kept.filter((k): k is string => typeof k === "string") : []);
  } catch {
    return new Set();
  }
}

function load(key: string): Set<string> {
  let kept = cache.get(key);
  if (!kept) {
    kept = read(key);
    cache.set(key, kept);
  }
  return kept;
}

function toggle(key: string, k: string): void {
  const next = new Set(load(key));
  if (next.has(k)) next.delete(k);
  else next.add(k);
  cache.set(key, next);
  localStorage.setItem(key, JSON.stringify([...next]));
  for (const fn of subs.get(key) ?? []) fn();
}

function subscribe(key: string, fn: () => void): () => void {
  let set = subs.get(key);
  if (!set) {
    set = new Set();
    subs.set(key, set);
  }
  set.add(fn);
  return () => {
    set.delete(fn);
  };
}

export function Checklist({
  storageKey,
  unit,
  total,
  parts,
  render,
}: {
  storageKey: string;
  unit: string;
  total?: boolean;
  parts: CheckPart[];
  render: (text: string) => ReactNode;
}): ReactNode {
  const ticked = useSyncExternalStore(
    (fn) => subscribe(storageKey, fn),
    () => load(storageKey),
  );
  const count = (items: CheckItem[]) => items.filter((i) => ticked.has(i.k)).length;
  const bar = (n: number, m: number) => (
    <span className="ck-track" aria-hidden="true">
      <span className="ck-fill" style={{ width: `${m === 0 ? 0 : Math.round((100 * n) / m)}%` }} />
    </span>
  );
  const all = parts.flatMap((p) => p.items);
  return (
    <div className="ck">
      {total && (
        <p className="ck-prog" data-prog>
          {bar(count(all), all.length)}
          <span>
            <b>{count(all)}</b> of {all.length} {unit}
          </span>
        </p>
      )}
      {parts.map((part, i) => (
        <section key={part.title ?? part.items[0]?.k ?? `part-${i}`} className="ck-part">
          {part.title && <h3 className="ck-title">{part.title}</h3>}
          {!total && (
            <p className="ck-prog" data-prog>
              {bar(count(part.items), part.items.length)}
              <span>
                <b>{count(part.items)}</b> of {part.items.length} {unit}
              </span>
            </p>
          )}
          <ul className="ck-list">
            {part.items.map((item) => (
              <li key={item.k} className="ck-item">
                <label className="ck-row">
                  <input
                    type="checkbox"
                    data-k={item.k}
                    checked={ticked.has(item.k)}
                    onChange={() => toggle(storageKey, item.k)}
                  />
                  <span className="ck-text">{render(item.text)}</span>
                </label>
              </li>
            ))}
          </ul>
          {part.gate && <p className="ck-gate">{render(part.gate)}</p>}
        </section>
      ))}
    </div>
  );
}
