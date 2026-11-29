// A change shown the way code diffs read: minus lines out in red, plus lines in green, context around them in ink, on
// the sunk ground. Notes' review shows each change the model placed with it, and a lesson's update each line it would
// change. The rows come from src/shared/diff.ts (a small text whole, a big one in hunks).
import { type DiffRow, diffRows } from "../../../src/shared/diff.ts";

const ROW: Record<DiffRow["kind"], { mark: string; look: string }> = {
  same: { mark: " ", look: "" },
  del: { mark: "−", look: "bg-del-soft text-red" },
  add: { mark: "+", look: "bg-add-soft text-green" },
  skip: { mark: "⋯", look: "text-muted" },
};

export function Diff({ old, now }: { old: string; now: string }) {
  return (
    <div className="diff">
      {diffRows(old, now).map((row, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: display-only rows that never reorder
        <div key={i} className={`flex gap-2 px-3 ${ROW[row.kind].look}`}>
          <span className="font-mono w-3 shrink-0 select-none text-right">{ROW[row.kind].mark}</span>
          <span className="min-w-0 whitespace-pre-wrap break-words">{row.text || " "}</span>
        </div>
      ))}
    </div>
  );
}
