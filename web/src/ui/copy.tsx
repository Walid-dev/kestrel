// A Copy button for a block of text, the way the document menu copies: the clipboard when the browser allows it,
// and a callback when it does not, so the page can select the text instead. The label says what happened and goes
// back to the resting label on its own, so one button can serve many blocks.

import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";

export function CopyButton({
  text,
  label = "Copy",
  refuseLabel = "Copy failed",
  onRefuse,
}: {
  text: string;
  label?: string;
  refuseLabel?: string;
  onRefuse?: () => void;
}): ReactNode {
  const [state, setState] = useState<"idle" | "yes" | "no">("idle");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const show = (next: "yes" | "no", ms: number) => {
    window.clearTimeout(timer.current);
    setState(next);
    timer.current = window.setTimeout(() => setState("idle"), ms);
  };
  const refused = () => {
    onRefuse?.();
    show("no", 2400);
  };
  return (
    <button
      type="button"
      className="btn btn-sm"
      onClick={() => {
        const sent = navigator.clipboard?.writeText(text);
        if (!sent) {
          refused();
          return;
        }
        sent.then(() => show("yes", 1600), refused);
      }}
    >
      {state === "yes" ? "Copied" : state === "no" ? refuseLabel : label}
    </button>
  );
}
