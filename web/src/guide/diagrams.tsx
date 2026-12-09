// The guide's thirteen diagrams, drawn by hand as SVG, the way the source document drew them: every box,
// wire and word is exactly what the source has, in the same order, and the viewBox stays 360 wide. What
// changes is only the look: the source's colours and fonts are not ported. Each box takes its hue from a
// class that sets --c, and every text size is a step of the app's own type ladder. The colour meanings are
// the guide's content: the key in section 3 says what each hue stands for, and the app's tones carry the
// same meanings in both themes.
import type { ReactNode } from "react";

import type { DiagId } from "../../../src/shared/guide.ts";

// The arrowhead, defined once per diagram: every SVG needs its own marker id, and the shape is the source's
// (a 10x10 triangle, drawn at the wire's end, sized in user space so it never scales with the stroke).
function ArrowDefs({ id }: { id: DiagId }) {
  return (
    <defs>
      <marker
        id={`gd-ah-${id}`}
        viewBox="0 0 10 10"
        refX="9"
        refY="5"
        markerUnits="userSpaceOnUse"
        markerWidth="11"
        markerHeight="11"
        orient="auto-start-reverse"
      >
        <path d="M0,0 L10,5 L0,10 z" className="gd-head" />
      </marker>
    </defs>
  );
}

export function Diagram({ id }: { id: DiagId }): ReactNode {
  switch (id) {
    // 2 · build it reusable: two task packs on one core
    case "reuse":
      return (
        <svg
          className="gd-svg"
          viewBox="0 0 360 412"
          role="img"
          aria-label="Two business units each have an existing product. An adapter connects each product to its own task pack, which holds the prompt, the schema, the rules in code and the labelled cases. Both task packs run on one core, built once, which holds the structured call, the fail-closed handling, the run log and the eval runner. The core calls the model provider."
        >
          <ArrowDefs id="reuse" />
          <rect x="12" y="10" width="162" height="50" rx="12" className="gd-bx gd-h-exist" />
          <text x="24" y="31" className="gd-tt">
            Unit A product
          </text>
          <text x="24" y="48" className="gd-ts">
            its stack, its data
          </text>
          <rect x="186" y="10" width="162" height="50" rx="12" className="gd-bx gd-h-exist" />
          <text x="198" y="31" className="gd-tt">
            Unit B product
          </text>
          <text x="198" y="48" className="gd-ts">
            another stack
          </text>
          <path d="M93,60 V84" className="gd-wire" markerEnd="url(#gd-ah-reuse)" />
          <path d="M267,60 V84" className="gd-wire" markerEnd="url(#gd-ah-reuse)" />
          <text x="101" y="77" className="gd-tn">
            adapter
          </text>
          <text x="275" y="77" className="gd-tn">
            adapter
          </text>
          <rect x="12" y="86" width="162" height="88" rx="12" className="gd-bx gd-h-built" />
          <text x="24" y="108" className="gd-tt">
            Task pack A
          </text>
          <text x="24" y="127" className="gd-ts">
            prompt, schema,
          </text>
          <text x="24" y="144" className="gd-ts">
            rules in code,
          </text>
          <text x="24" y="161" className="gd-ts">
            labelled cases
          </text>
          <rect x="186" y="86" width="162" height="88" rx="12" className="gd-bx gd-h-built" />
          <text x="198" y="108" className="gd-tt">
            Task pack B
          </text>
          <text x="198" y="127" className="gd-ts">
            prompt, schema,
          </text>
          <text x="198" y="144" className="gd-ts">
            rules in code,
          </text>
          <text x="198" y="161" className="gd-ts">
            labelled cases
          </text>
          <path d="M93,174 V198" className="gd-wire" markerEnd="url(#gd-ah-reuse)" />
          <path d="M267,174 V198" className="gd-wire" markerEnd="url(#gd-ah-reuse)" />
          <rect x="12" y="200" width="336" height="112" rx="12" className="gd-bx gd-h-built" />
          <text x="24" y="222" className="gd-tt">
            Core
          </text>
          <text x="336" y="222" textAnchor="end" className="gd-tk">
            BUILT ONCE
          </text>
          <rect x="22" y="232" width="152" height="30" rx="8" className="gd-cp" />
          <text x="98" y="252" textAnchor="middle" className="gd-ts">
            One structured call
          </text>
          <rect x="186" y="232" width="152" height="30" rx="8" className="gd-cp" />
          <text x="262" y="252" textAnchor="middle" className="gd-ts">
            Fail closed
          </text>
          <rect x="22" y="270" width="152" height="30" rx="8" className="gd-cp" />
          <text x="98" y="290" textAnchor="middle" className="gd-ts">
            Run log
          </text>
          <rect x="186" y="270" width="152" height="30" rx="8" className="gd-cp" />
          <text x="262" y="290" textAnchor="middle" className="gd-ts">
            Eval runner
          </text>
          <path d="M180,312 V336" className="gd-wire" markerEnd="url(#gd-ah-reuse)" />
          <text x="188" y="329" className="gd-tn">
            one structured call
          </text>
          <rect x="12" y="338" width="336" height="50" rx="12" className="gd-bx gd-h-model" />
          <text x="24" y="359" className="gd-tt">
            Model provider
          </text>
          <text x="24" y="376" className="gd-ts">
            one setting picks provider and model
          </text>
          <text x="180" y="405" textAnchor="middle" className="gd-tn">
            a new unit adds a task pack and an adapter
          </text>
        </svg>
      );

    // 3 · where you sit: the company tree, with the colour key
    case "company":
      return (
        <svg
          className="gd-svg"
          viewBox="0 0 360 424"
          role="img"
          aria-label="Constellation Software owns Jonas Software. Jonas has five portfolios that hold more than 185 business units. Your role sits in Corporate and works with the business units."
        >
          <ArrowDefs id="company" />
          <rect x="60" y="10" width="240" height="50" rx="12" className="gd-bx gd-h-plain" />
          <text x="180" y="32" textAnchor="middle" className="gd-tt">
            Constellation Software
          </text>
          <text x="180" y="49" textAnchor="middle" className="gd-ts">
            parent company
          </text>
          <path d="M180,60 V78" className="gd-wire" markerEnd="url(#gd-ah-company)" />
          <rect x="60" y="80" width="240" height="50" rx="12" className="gd-bx gd-h-exist" />
          <text x="180" y="102" textAnchor="middle" className="gd-tt">
            Jonas Software
          </text>
          <text x="180" y="119" textAnchor="middle" className="gd-ts">
            operating group, Markham
          </text>
          <path
            d="M180,130 V146 M43,146 H317 M43,146 V162 M111.5,146 V162 M180,146 V162 M248.5,146 V162 M317,146 V162"
            className="gd-wire"
          />
          <rect x="12" y="162" width="62" height="40" rx="10" className="gd-bx gd-h-exist" />
          <text x="43" y="187" textAnchor="middle" className="gd-tc">
            CORA
          </text>
          <rect x="80.5" y="162" width="62" height="40" rx="10" className="gd-bx gd-h-exist" />
          <text x="111.5" y="187" textAnchor="middle" className="gd-tc">
            Vertus
          </text>
          <rect x="149" y="162" width="62" height="40" rx="10" className="gd-bx gd-h-exist" />
          <text x="180" y="187" textAnchor="middle" className="gd-tc">
            Vesta
          </text>
          <rect x="217.5" y="162" width="62" height="40" rx="10" className="gd-bx gd-h-exist" />
          <text x="248.5" y="187" textAnchor="middle" className="gd-tc">
            PYXiS
          </text>
          <rect x="286" y="162" width="62" height="40" rx="10" className="gd-bx gd-h-exist" />
          <text x="317" y="187" textAnchor="middle" className="gd-tc">
            ANZ
          </text>
          <path d="M43,202 V218 H317 V202 M111.5,202 V218 M248.5,202 V218 M180,202 V218" className="gd-wire" />
          <path d="M180,218 V234" className="gd-wire" markerEnd="url(#gd-ah-company)" />
          <rect x="12" y="236" width="336" height="62" rx="12" className="gd-bx gd-h-exist" />
          <text x="180" y="262" textAnchor="middle" className="gd-tt">
            185+ business units
          </text>
          <text x="180" y="281" textAnchor="middle" className="gd-ts">
            each has its own product, team and roadmap
          </text>
          <path d="M72,336 V301" className="gd-wire" markerEnd="url(#gd-ah-company)" />
          <path d="M180,336 V301" className="gd-wire" markerEnd="url(#gd-ah-company)" />
          <path d="M288,336 V301" className="gd-wire" markerEnd="url(#gd-ah-company)" />
          <rect x="12" y="336" width="336" height="58" rx="12" className="gd-bx gd-h-person" />
          <text x="180" y="360" textAnchor="middle" className="gd-tt">
            You, in Corporate
          </text>
          <text x="180" y="379" textAnchor="middle" className="gd-ts">
            hands-on, with many business units
          </text>
          <text x="180" y="414" textAnchor="middle" className="gd-tn">
            design for reuse · build · hand over
          </text>
        </svg>
      );

    // 4 · the pattern: six steps in a column, with the eval gate looping back
    case "pattern":
      return (
        <svg
          className="gd-svg"
          viewBox="0 0 360 502"
          role="img"
          aria-label="The pattern in six steps: code gathers the request and the answer, the model makes one structured call, code checks the result, the reviewer decides, every run is logged, and the eval set gates each change."
        >
          <ArrowDefs id="pattern" />
          <path d="M158,70 V94" className="gd-wire" markerEnd="url(#gd-ah-pattern)" />
          <path d="M158,154 V178" className="gd-wire" markerEnd="url(#gd-ah-pattern)" />
          <path d="M158,238 V262" className="gd-wire" markerEnd="url(#gd-ah-pattern)" />
          <path d="M158,322 V346" className="gd-wire" markerEnd="url(#gd-ah-pattern)" />
          <path d="M158,406 V430" className="gd-wire" markerEnd="url(#gd-ah-pattern)" />
          <path d="M304,461 H334 V125 H306" className="gd-wire" markerEnd="url(#gd-ah-pattern)" />
          <rect x="12" y="12" width="292" height="58" rx="12" className="gd-bx gd-h-plain" />
          <circle cx="34" cy="41" r="11" className="gd-badge" />
          <text x="34" y="45" textAnchor="middle" className="gd-badge-n">
            1
          </text>
          <text x="54" y="37" className="gd-tt">
            Request and answer
          </text>
          <text x="54" y="55" className="gd-ts">
            code gathers both
          </text>
          <rect x="12" y="96" width="292" height="58" rx="12" className="gd-bx gd-h-model" />
          <circle cx="34" cy="125" r="11" className="gd-badge" />
          <text x="34" y="129" textAnchor="middle" className="gd-badge-n">
            2
          </text>
          <text x="54" y="121" className="gd-tt">
            One structured call
          </text>
          <text x="54" y="139" className="gd-ts">
            the model returns a fixed shape
          </text>
          <rect x="12" y="180" width="292" height="58" rx="12" className="gd-bx gd-h-built" />
          <circle cx="34" cy="209" r="11" className="gd-badge" />
          <text x="34" y="213" textAnchor="middle" className="gd-badge-n">
            3
          </text>
          <text x="54" y="205" className="gd-tt">
            Checks in code
          </text>
          <text x="54" y="223" className="gd-ts">
            rules can only make it stricter
          </text>
          <text x="170" y="255" className="gd-tn">
            failure: review by hand
          </text>
          <rect x="12" y="264" width="292" height="58" rx="12" className="gd-bx gd-h-person" />
          <circle cx="34" cy="293" r="11" className="gd-badge" />
          <text x="34" y="297" textAnchor="middle" className="gd-badge-n">
            4
          </text>
          <text x="54" y="289" className="gd-tt">
            Reviewer decides
          </text>
          <text x="54" y="307" className="gd-ts">
            sees note, quotes, rule changes
          </text>
          <rect x="12" y="348" width="292" height="58" rx="12" className="gd-bx gd-h-exist" />
          <circle cx="34" cy="377" r="11" className="gd-badge" />
          <text x="34" y="381" textAnchor="middle" className="gd-badge-n">
            5
          </text>
          <text x="54" y="373" className="gd-tt">
            Run log
          </text>
          <text x="54" y="391" className="gd-ts">
            model, prompt version, cost, time
          </text>
          <text x="170" y="423" className="gd-tn">
            real cases grow the set
          </text>
          <rect x="12" y="432" width="292" height="58" rx="12" className="gd-bx gd-h-safe" />
          <circle cx="34" cy="461" r="11" className="gd-badge" />
          <text x="34" y="465" textAnchor="middle" className="gd-badge-n">
            6
          </text>
          <text x="54" y="457" className="gd-tt">
            Eval set
          </text>
          <text x="54" y="475" className="gd-ts">
            labelled cases gate every change
          </text>
          <text transform="translate(351,293) rotate(-90)" textAnchor="middle" className="gd-tn">
            gates each prompt or model change
          </text>
        </svg>
      );

    // 5 · the work: the existing product, the new layer, the new module, the provider
    case "work":
      return (
        <svg
          className="gd-svg"
          viewBox="0 0 360 556"
          role="img"
          aria-label="A person works in the existing product. The existing product calls a new API layer, which passes one task to a new AI module, which makes one structured call to the model provider. The draft comes back to the existing product, and the person decides."
        >
          <ArrowDefs id="work" />
          <rect x="12" y="10" width="312" height="50" rx="12" className="gd-bx gd-h-person" />
          <text x="24" y="31" className="gd-tt">
            Person
          </text>
          <text x="24" y="48" className="gd-ts">
            works in the product and decides
          </text>
          <path d="M168,60 V80" className="gd-wire" markerEnd="url(#gd-ah-work)" />
          <rect x="12" y="82" width="312" height="116" rx="12" className="gd-bx gd-h-exist" />
          <text x="24" y="104" className="gd-tt">
            Existing product
          </text>
          <rect x="22" y="114" width="142" height="30" rx="8" className="gd-cp" />
          <text x="93" y="134" textAnchor="middle" className="gd-ts">
            Screens
          </text>
          <rect x="172" y="114" width="142" height="30" rx="8" className="gd-cp" />
          <text x="243" y="134" textAnchor="middle" className="gd-ts">
            Business logic
          </text>
          <rect x="22" y="152" width="292" height="30" rx="8" className="gd-cp" />
          <text x="168" y="172" textAnchor="middle" className="gd-ts">
            Database
          </text>
          <path d="M168,198 V218" className="gd-wire" markerEnd="url(#gd-ah-work)" />
          <text x="176" y="213" className="gd-tn">
            calls
          </text>
          <text x="318" y="213" textAnchor="end" className="gd-tn">
            draft comes back
          </text>
          <rect x="12" y="220" width="312" height="116" rx="12" className="gd-bx gd-h-built" />
          <text x="24" y="242" className="gd-tt">
            API layer
          </text>
          <text x="312" y="242" textAnchor="end" className="gd-tk">
            NEW
          </text>
          <rect x="22" y="252" width="142" height="30" rx="8" className="gd-cp" />
          <text x="93" y="272" textAnchor="middle" className="gd-ts">
            Authentication
          </text>
          <rect x="172" y="252" width="142" height="30" rx="8" className="gd-cp" />
          <text x="243" y="272" textAnchor="middle" className="gd-ts">
            Read endpoints
          </text>
          <rect x="22" y="290" width="292" height="30" rx="8" className="gd-cp" />
          <text x="168" y="310" textAnchor="middle" className="gd-ts">
            Queue for slow jobs
          </text>
          <path d="M168,336 V356" className="gd-wire" markerEnd="url(#gd-ah-work)" />
          <text x="176" y="351" className="gd-tn">
            one task
          </text>
          <rect x="12" y="358" width="312" height="116" rx="12" className="gd-bx gd-h-built" />
          <text x="24" y="380" className="gd-tt">
            AI module
          </text>
          <text x="312" y="380" textAnchor="end" className="gd-tk">
            NEW · REUSABLE
          </text>
          <rect x="22" y="390" width="142" height="30" rx="8" className="gd-cp" />
          <text x="93" y="410" textAnchor="middle" className="gd-ts">
            Prompt and schema
          </text>
          <rect x="172" y="390" width="142" height="30" rx="8" className="gd-cp" />
          <text x="243" y="410" textAnchor="middle" className="gd-ts">
            Rules in code
          </text>
          <rect x="22" y="428" width="142" height="30" rx="8" className="gd-cp" />
          <text x="93" y="448" textAnchor="middle" className="gd-ts">
            Run log
          </text>
          <rect x="172" y="428" width="142" height="30" rx="8" className="gd-cp" />
          <text x="243" y="448" textAnchor="middle" className="gd-ts">
            Eval set
          </text>
          <path d="M168,474 V494" className="gd-wire" markerEnd="url(#gd-ah-work)" />
          <text x="176" y="489" className="gd-tn">
            one structured call
          </text>
          <rect x="12" y="496" width="312" height="50" rx="12" className="gd-bx gd-h-model" />
          <text x="24" y="517" className="gd-tt">
            Model provider
          </text>
          <text x="24" y="534" className="gd-ts">
            one setting picks provider and model
          </text>
          <path d="M324,416 H344 V140 H326" className="gd-wire" markerEnd="url(#gd-ah-work)" />
        </svg>
      );

    // 7 · the engagement loop: eight steps, winding back to the next unit
    case "loop":
      return (
        <svg
          className="gd-svg"
          viewBox="0 0 360 428"
          role="img"
          aria-label="The engagement loop has eight steps: discover, design the split, collect cases, build, shadow, pilot, roll out and hand over. After the hand-over, the loop starts again in the next business unit with the same core and a new task pack."
        >
          <ArrowDefs id="loop" />
          <text x="180" y="20" textAnchor="middle" className="gd-tn">
            next unit: same core, new task pack
          </text>
          <path d="M268,52 V30 H92 V50" className="gd-wire" markerEnd="url(#gd-ah-loop)" />
          <path d="M92,128 V146" className="gd-wire" markerEnd="url(#gd-ah-loop)" />
          <path d="M92,224 V242" className="gd-wire" markerEnd="url(#gd-ah-loop)" />
          <path d="M92,320 V338" className="gd-wire" markerEnd="url(#gd-ah-loop)" />
          <path d="M172,378 H186" className="gd-wire" markerEnd="url(#gd-ah-loop)" />
          <path d="M268,340 V322" className="gd-wire" markerEnd="url(#gd-ah-loop)" />
          <path d="M268,244 V226" className="gd-wire" markerEnd="url(#gd-ah-loop)" />
          <path d="M268,148 V130" className="gd-wire" markerEnd="url(#gd-ah-loop)" />
          <rect x="12" y="52" width="160" height="76" rx="12" className="gd-bx gd-h-person" />
          <circle cx="30" cy="74" r="10" className="gd-badge" />
          <text x="30" y="78" textAnchor="middle" className="gd-badge-n">
            1
          </text>
          <text x="46" y="79" className="gd-tt">
            Discover
          </text>
          <text x="24" y="101" className="gd-ts">
            find the step,
          </text>
          <text x="24" y="117" className="gd-ts">
            count it
          </text>
          <rect x="12" y="148" width="160" height="76" rx="12" className="gd-bx gd-h-built" />
          <circle cx="30" cy="170" r="10" className="gd-badge" />
          <text x="30" y="174" textAnchor="middle" className="gd-badge-n">
            2
          </text>
          <text x="46" y="175" className="gd-tt">
            Design the split
          </text>
          <text x="24" y="197" className="gd-ts">
            core, task pack,
          </text>
          <text x="24" y="213" className="gd-ts">
            adapter
          </text>
          <rect x="12" y="244" width="160" height="76" rx="12" className="gd-bx gd-h-safe" />
          <circle cx="30" cy="266" r="10" className="gd-badge" />
          <text x="30" y="270" textAnchor="middle" className="gd-badge-n">
            3
          </text>
          <text x="46" y="271" className="gd-tt">
            Collect cases
          </text>
          <text x="24" y="293" className="gd-ts">
            real examples,
          </text>
          <text x="24" y="309" className="gd-ts">
            with answers
          </text>
          <rect x="12" y="340" width="160" height="76" rx="12" className="gd-bx gd-h-built" />
          <circle cx="30" cy="362" r="10" className="gd-badge" />
          <text x="30" y="366" textAnchor="middle" className="gd-badge-n">
            4
          </text>
          <text x="46" y="367" className="gd-tt">
            Build
          </text>
          <text x="24" y="389" className="gd-ts">
            the task pack,
          </text>
          <text x="24" y="405" className="gd-ts">
            on the core
          </text>
          <rect x="188" y="340" width="160" height="76" rx="12" className="gd-bx gd-h-safe" />
          <circle cx="206" cy="362" r="10" className="gd-badge" />
          <text x="206" y="366" textAnchor="middle" className="gd-badge-n">
            5
          </text>
          <text x="222" y="367" className="gd-tt">
            Shadow
          </text>
          <text x="200" y="389" className="gd-ts">
            runs silently,
          </text>
          <text x="200" y="405" className="gd-ts">
            is compared
          </text>
          <rect x="188" y="244" width="160" height="76" rx="12" className="gd-bx gd-h-safe" />
          <circle cx="206" cy="266" r="10" className="gd-badge" />
          <text x="206" y="270" textAnchor="middle" className="gd-badge-n">
            6
          </text>
          <text x="222" y="271" className="gd-tt">
            Pilot
          </text>
          <text x="200" y="293" className="gd-ts">
            a few users,
          </text>
          <text x="200" y="309" className="gd-ts">
            measured again
          </text>
          <rect x="188" y="148" width="160" height="76" rx="12" className="gd-bx gd-h-built" />
          <circle cx="206" cy="170" r="10" className="gd-badge" />
          <text x="206" y="174" textAnchor="middle" className="gd-badge-n">
            7
          </text>
          <text x="222" y="175" className="gd-tt">
            Roll out
          </text>
          <text x="200" y="197" className="gd-ts">
            flag, kill switch,
          </text>
          <text x="200" y="213" className="gd-ts">
            alerts
          </text>
          <rect x="188" y="52" width="160" height="76" rx="12" className="gd-bx gd-h-person" />
          <circle cx="206" cy="74" r="10" className="gd-badge" />
          <text x="206" y="78" textAnchor="middle" className="gd-badge-n">
            8
          </text>
          <text x="222" y="79" className="gd-tt">
            Hand over
          </text>
          <text x="200" y="101" className="gd-ts">
            playbook, training,
          </text>
          <text x="200" y="117" className="gd-ts">
            an owner
          </text>
        </svg>
      );

    // 6 · autonomy: a staircase, suggest at the bottom
    case "autonomy":
      return (
        <svg
          className="gd-svg"
          viewBox="0 0 360 312"
          role="img"
          aria-label="Four stages of autonomy, like steps of a staircase: suggest, draft, act with approval, act alone. Every feature starts at suggest."
        >
          <ArrowDefs id="autonomy" />
          <text x="14" y="24" className="gd-tn">
            more autonomy
          </text>
          <path d="M24,236 V34" className="gd-wire" markerEnd="url(#gd-ah-autonomy)" />
          <rect x="98" y="40" width="250" height="56" rx="12" className="gd-bx gd-h-risk" />
          <text x="112" y="64" className="gd-tt">
            Act alone
          </text>
          <text x="112" y="82" className="gd-ts">
            low-risk cases, samples reviewed
          </text>
          <rect x="70" y="108" width="250" height="56" rx="12" className="gd-bx gd-h-plain" />
          <text x="84" y="132" className="gd-tt">
            Act with approval
          </text>
          <text x="84" y="150" className="gd-ts">
            runs steps after one approval
          </text>
          <rect x="42" y="176" width="250" height="56" rx="12" className="gd-bx gd-h-safe" />
          <text x="56" y="200" className="gd-tt">
            Draft
          </text>
          <text x="56" y="218" className="gd-ts">
            prepares the action, you confirm
          </text>
          <rect x="14" y="244" width="250" height="56" rx="12" className="gd-bx gd-h-safe" />
          <text x="28" y="268" className="gd-tt">
            Suggest
          </text>
          <text x="28" y="286" className="gd-ts">
            shows a note beside the work
          </text>
          <text x="252" y="268" textAnchor="end" className="gd-tk gd-tk-safe">
            START HERE
          </text>
        </svg>
      );

    // 8 · retrieval: prepare once, then answer each question from the best chunks
    case "retrieval":
      return (
        <svg
          className="gd-svg"
          viewBox="0 0 360 560"
          role="img"
          aria-label="Retrieval in two phases. Prepare once: documents are cut into chunks and stored in a keyword index and a vector index. For each question: hybrid search finds about 50 chunks, a reranker keeps the best 5, and the model answers only from those chunks, with its sources."
        >
          <ArrowDefs id="retrieval" />
          <text x="12" y="18" className="gd-tk">
            1 · PREPARE, ONCE
          </text>
          <rect x="12" y="26" width="336" height="50" rx="12" className="gd-bx gd-h-exist" />
          <text x="24" y="47" className="gd-tt">
            Documents
          </text>
          <text x="24" y="64" className="gd-ts">
            help pages, tickets, policies
          </text>
          <path d="M180,76 V92 M92,92 H268" className="gd-wire" />
          <path d="M92,92 V108" className="gd-wire" markerEnd="url(#gd-ah-retrieval)" />
          <path d="M268,92 V108" className="gd-wire" markerEnd="url(#gd-ah-retrieval)" />
          <text x="188" y="88" className="gd-tn">
            cut into chunks
          </text>
          <rect x="12" y="110" width="160" height="50" rx="12" className="gd-bx gd-h-built" />
          <text x="24" y="131" className="gd-tt">
            Keyword index
          </text>
          <text x="24" y="148" className="gd-ts">
            exact words
          </text>
          <rect x="188" y="110" width="160" height="50" rx="12" className="gd-bx gd-h-built" />
          <text x="200" y="131" className="gd-tt">
            Vector index
          </text>
          <text x="200" y="148" className="gd-ts">
            embeddings
          </text>
          <text x="52" y="190" className="gd-tk">
            2 · ANSWER, EACH QUESTION
          </text>
          <rect x="80" y="198" width="200" height="48" rx="12" className="gd-bx gd-h-person" />
          <text x="180" y="218" textAnchor="middle" className="gd-tt">
            Question
          </text>
          <text x="180" y="235" textAnchor="middle" className="gd-ts">
            from a person
          </text>
          <path d="M180,246 V268" className="gd-wire" markerEnd="url(#gd-ah-retrieval)" />
          <path d="M40,160 V268" className="gd-wire gd-wire-dash" markerEnd="url(#gd-ah-retrieval)" />
          <path d="M320,160 V268" className="gd-wire gd-wire-dash" markerEnd="url(#gd-ah-retrieval)" />
          <rect x="12" y="270" width="336" height="50" rx="12" className="gd-bx gd-h-built" />
          <text x="24" y="291" className="gd-tt">
            Hybrid search
          </text>
          <text x="24" y="308" className="gd-ts">
            keyword + vector search, lists merged
          </text>
          <path d="M180,320 V344" className="gd-wire" markerEnd="url(#gd-ah-retrieval)" />
          <text x="188" y="337" className="gd-tn">
            about 50 chunks
          </text>
          <rect x="12" y="346" width="336" height="50" rx="12" className="gd-bx gd-h-built" />
          <text x="24" y="367" className="gd-tt">
            Reranker
          </text>
          <text x="24" y="384" className="gd-ts">
            reads question and chunk together
          </text>
          <path d="M180,396 V420" className="gd-wire" markerEnd="url(#gd-ah-retrieval)" />
          <text x="188" y="413" className="gd-tn">
            the best 5
          </text>
          <rect x="12" y="422" width="336" height="50" rx="12" className="gd-bx gd-h-model" />
          <text x="24" y="443" className="gd-tt">
            Model
          </text>
          <text x="24" y="460" className="gd-ts">
            answers only from these chunks
          </text>
          <path d="M180,472 V496" className="gd-wire" markerEnd="url(#gd-ah-retrieval)" />
          <rect x="12" y="498" width="336" height="50" rx="12" className="gd-bx gd-h-safe" />
          <text x="24" y="519" className="gd-tt">
            Answer with its sources
          </text>
          <text x="24" y="536" className="gd-ts">
            or: not found in the documents
          </text>
        </svg>
      );

    // 8 · agents: the harness runs every tool, the model only asks
    case "agents":
      return (
        <svg
          className="gd-svg"
          viewBox="0 0 360 392"
          role="img"
          aria-label="The agent loop. A person gives the task. The harness sends the task and the tool list to the model. The model asks for a tool. The harness checks permission and runs the tool. The result goes back to the model. The loop ends with a final answer to the person."
        >
          <ArrowDefs id="agents" />
          <rect x="40" y="10" width="272" height="50" rx="12" className="gd-bx gd-h-person" />
          <text x="52" y="31" className="gd-tt">
            Person
          </text>
          <text x="52" y="48" className="gd-ts">
            gives the task
          </text>
          <path d="M176,60 V82" className="gd-wire" markerEnd="url(#gd-ah-agents)" />
          <rect x="40" y="84" width="272" height="50" rx="12" className="gd-bx gd-h-built" />
          <text x="52" y="105" className="gd-tt">
            Harness
          </text>
          <text x="52" y="122" className="gd-ts">
            sends the task and the tool list
          </text>
          <path d="M176,134 V156" className="gd-wire" markerEnd="url(#gd-ah-agents)" />
          <rect x="40" y="158" width="272" height="50" rx="12" className="gd-bx gd-h-model" />
          <text x="52" y="179" className="gd-tt">
            Model
          </text>
          <text x="52" y="196" className="gd-ts">
            answers, or asks for one tool
          </text>
          <path d="M176,208 V230" className="gd-wire" markerEnd="url(#gd-ah-agents)" />
          <text x="184" y="224" className="gd-tn">
            asks for a tool
          </text>
          <rect x="40" y="232" width="272" height="50" rx="12" className="gd-bx gd-h-built" />
          <text x="52" y="253" className="gd-tt">
            Harness checks permission
          </text>
          <text x="52" y="270" className="gd-ts">
            some tools need your approval
          </text>
          <path d="M176,282 V304" className="gd-wire" markerEnd="url(#gd-ah-agents)" />
          <rect x="40" y="306" width="272" height="50" rx="12" className="gd-bx gd-h-exist" />
          <text x="52" y="327" className="gd-tt">
            Tool runs
          </text>
          <text x="52" y="344" className="gd-ts">
            reads a record, calls an API
          </text>
          <path d="M312,331 H336 V183 H314" className="gd-wire" markerEnd="url(#gd-ah-agents)" />
          <text transform="translate(352,257) rotate(-90)" textAnchor="middle" className="gd-tn">
            the result goes back
          </text>
          <path d="M40,183 H20 V35 H38" className="gd-wire" markerEnd="url(#gd-ah-agents)" />
          <text transform="translate(13,109) rotate(-90)" textAnchor="middle" className="gd-tn">
            final answer
          </text>
          <text x="176" y="380" textAnchor="middle" className="gd-tn">
            the model only asks; the harness runs every tool
          </text>
        </svg>
      );

    // 8 · MCP: a host, a server, and the existing product behind it
    case "mcp":
      return (
        <svg
          className="gd-svg"
          viewBox="0 0 360 290"
          role="img"
          aria-label="An MCP host holds the model and a client. The client sends each request to an MCP server. The MCP server reaches the existing product through the API layer, as the signed-in user."
        >
          <ArrowDefs id="mcp" />
          <rect x="12" y="10" width="336" height="100" rx="12" className="gd-bx gd-h-plain" />
          <text x="24" y="31" className="gd-tt">
            Host
          </text>
          <text x="24" y="48" className="gd-ts">
            the AI application a person uses
          </text>
          <rect x="22" y="60" width="150" height="38" rx="8" className="gd-bx gd-h-model" />
          <text x="97" y="84" textAnchor="middle" className="gd-tc">
            Model
          </text>
          <rect x="188" y="60" width="150" height="38" rx="8" className="gd-cp" />
          <text x="263" y="84" textAnchor="middle" className="gd-tc">
            Client
          </text>
          <path d="M263,98 V138" className="gd-wire" markerEnd="url(#gd-ah-mcp)" />
          <text x="255" y="130" textAnchor="end" className="gd-tn">
            each request stands alone
          </text>
          <rect x="12" y="140" width="336" height="50" rx="12" className="gd-bx gd-h-built" />
          <text x="24" y="161" className="gd-tt">
            MCP server
          </text>
          <text x="24" y="178" className="gd-ts">
            offers tools, resources and prompts
          </text>
          <path d="M180,190 V226" className="gd-wire" markerEnd="url(#gd-ah-mcp)" />
          <text x="188" y="213" className="gd-tn">
            as the signed-in user
          </text>
          <rect x="12" y="228" width="336" height="50" rx="12" className="gd-bx gd-h-exist" />
          <text x="24" y="249" className="gd-tt">
            Existing product
          </text>
          <text x="24" y="266" className="gd-ts">
            reached through the API layer
          </text>
        </svg>
      );

    // 8 · shadow mode: the AI runs silently beside the person, and every difference is a case
    case "shadow":
      return (
        <svg
          className="gd-svg"
          viewBox="0 0 360 314"
          role="img"
          aria-label="Shadow mode. A real case arrives. The person decides as today, while the AI feature runs silently. The two results are compared, and each difference becomes a labelled case in the eval set."
        >
          <ArrowDefs id="shadow" />
          <rect x="12" y="10" width="336" height="50" rx="12" className="gd-bx gd-h-exist" />
          <text x="24" y="31" className="gd-tt">
            Live work
          </text>
          <text x="24" y="48" className="gd-ts">
            a real case arrives
          </text>
          <path d="M180,60 V76 M92,76 H268" className="gd-wire" />
          <path d="M92,76 V92" className="gd-wire" markerEnd="url(#gd-ah-shadow)" />
          <path d="M268,76 V92" className="gd-wire" markerEnd="url(#gd-ah-shadow)" />
          <rect x="12" y="94" width="160" height="64" rx="12" className="gd-bx gd-h-person" />
          <text x="24" y="117" className="gd-tt">
            Person decides
          </text>
          <text x="24" y="135" className="gd-ts">
            as today
          </text>
          <rect x="188" y="94" width="160" height="64" rx="12" className="gd-bx gd-h-built" />
          <text x="200" y="117" className="gd-tt">
            AI feature
          </text>
          <text x="200" y="135" className="gd-ts">
            runs silently,
          </text>
          <text x="200" y="150" className="gd-ts">
            output not shown
          </text>
          <path d="M92,158 V176" className="gd-wire" markerEnd="url(#gd-ah-shadow)" />
          <path d="M268,158 V176" className="gd-wire" markerEnd="url(#gd-ah-shadow)" />
          <rect x="12" y="178" width="336" height="50" rx="12" className="gd-bx gd-h-safe" />
          <text x="24" y="199" className="gd-tt">
            Compare
          </text>
          <text x="24" y="216" className="gd-ts">
            agreement rate, and every difference
          </text>
          <path d="M180,228 V250" className="gd-wire" markerEnd="url(#gd-ah-shadow)" />
          <rect x="12" y="252" width="336" height="50" rx="12" className="gd-bx gd-h-safe" />
          <text x="24" y="273" className="gd-tt">
            Eval set grows
          </text>
          <text x="24" y="290" className="gd-ts">
            each difference becomes a labelled case
          </text>
        </svg>
      );

    // 10 · the strangler pattern: move one feature at a time behind the same façade
    case "strangler":
      return (
        <svg
          className="gd-svg"
          viewBox="0 0 360 310"
          role="img"
          aria-label="The strangler pattern. Users and other systems call a façade. The façade sends most requests to the existing product and the moved ones to new code. Over time, each release moves one more feature to new code."
        >
          <ArrowDefs id="strangler" />
          <rect x="12" y="10" width="336" height="50" rx="12" className="gd-bx gd-h-person" />
          <text x="24" y="31" className="gd-tt">
            Users and other systems
          </text>
          <text x="24" y="48" className="gd-ts">
            same entry point the whole time
          </text>
          <path d="M180,60 V82" className="gd-wire" markerEnd="url(#gd-ah-strangler)" />
          <rect x="12" y="84" width="336" height="50" rx="12" className="gd-bx gd-h-built" />
          <text x="24" y="105" className="gd-tt">
            Façade
          </text>
          <text x="24" y="122" className="gd-ts">
            sends each request to the right place
          </text>
          <path d="M92,134 V168" className="gd-wire" markerEnd="url(#gd-ah-strangler)" />
          <path d="M268,134 V168" className="gd-wire" markerEnd="url(#gd-ah-strangler)" />
          <text x="100" y="156" className="gd-tn">
            most requests
          </text>
          <text x="276" y="156" className="gd-tn">
            moved ones
          </text>
          <rect x="12" y="170" width="160" height="64" rx="12" className="gd-bx gd-h-exist" />
          <text x="24" y="193" className="gd-tt">
            Existing product
          </text>
          <text x="24" y="211" className="gd-ts">
            still does most
          </text>
          <text x="24" y="226" className="gd-ts">
            of the work
          </text>
          <rect x="188" y="170" width="160" height="64" rx="12" className="gd-bx gd-h-built" />
          <text x="200" y="193" className="gd-tt">
            New code
          </text>
          <text x="200" y="211" className="gd-ts">
            one feature
          </text>
          <text x="200" y="226" className="gd-ts">
            at a time
          </text>
          <text x="12" y="258" className="gd-tk">
            OVER TIME
          </text>
          <rect x="12" y="264" width="204" height="14" rx="7" className="gd-bx gd-h-exist" />
          <rect x="216" y="264" width="132" height="14" rx="7" className="gd-bx gd-h-built" />
          <text x="180" y="298" textAnchor="middle" className="gd-tn">
            each release moves one more feature to new code
          </text>
        </svg>
      );

    // 10 · queues: the screen answers at once, the job runs later, failed jobs wait for a person
    case "queue":
      return (
        <svg
          className="gd-svg"
          viewBox="0 0 360 320"
          role="img"
          aria-label="Async processing. The existing product adds a job to a queue and answers at once. A worker takes the job, checks the idempotency key and does the work. A failed job is retried. A finished job saves its result. A job that keeps failing moves to the dead-letter queue."
        >
          <ArrowDefs id="queue" />
          <rect x="12" y="10" width="312" height="50" rx="12" className="gd-bx gd-h-exist" />
          <text x="24" y="31" className="gd-tt">
            Existing product
          </text>
          <text x="24" y="48" className="gd-ts">
            a user uploads a document
          </text>
          <path d="M168,60 V82" className="gd-wire" markerEnd="url(#gd-ah-queue)" />
          <text x="176" y="76" className="gd-tn">
            adds a job
          </text>
          <rect x="12" y="84" width="312" height="50" rx="12" className="gd-bx gd-h-built" />
          <text x="24" y="105" className="gd-tt">
            Queue
          </text>
          <text x="24" y="122" className="gd-ts">
            jobs wait here; the screen does not
          </text>
          <path d="M168,134 V156" className="gd-wire" markerEnd="url(#gd-ah-queue)" />
          <text x="176" y="150" className="gd-tn">
            at least once
          </text>
          <rect x="12" y="158" width="312" height="50" rx="12" className="gd-bx gd-h-built" />
          <text x="24" y="179" className="gd-tt">
            Worker
          </text>
          <text x="24" y="196" className="gd-ts">
            checks the idempotency key first
          </text>
          <path d="M324,183 H342 V109 H326" className="gd-wire" markerEnd="url(#gd-ah-queue)" />
          <text transform="translate(355,146) rotate(-90)" textAnchor="middle" className="gd-tn">
            retry
          </text>
          <path d="M79,208 V242" className="gd-wire" markerEnd="url(#gd-ah-queue)" />
          <path d="M242,208 V242" className="gd-wire" markerEnd="url(#gd-ah-queue)" />
          <text x="87" y="230" className="gd-tn">
            done
          </text>
          <text x="250" y="230" className="gd-tn">
            keeps failing
          </text>
          <rect x="12" y="244" width="134" height="64" rx="12" className="gd-bx gd-h-safe" />
          <text x="24" y="267" className="gd-tt">
            Result saved
          </text>
          <text x="24" y="285" className="gd-ts">
            the screen
          </text>
          <text x="24" y="300" className="gd-ts">
            shows the draft
          </text>
          <rect x="160" y="244" width="164" height="64" rx="12" className="gd-bx gd-h-risk" />
          <text x="172" y="267" className="gd-tt">
            Dead-letter queue
          </text>
          <text x="172" y="285" className="gd-ts">
            a person inspects
          </text>
          <text x="172" y="300" className="gd-ts">
            these jobs
          </text>
        </svg>
      );

    // 11 · the first ninety days: three phases, a gate after each; no arrows, just the spine
    case "phases":
      return (
        <svg
          className="gd-svg"
          viewBox="0 0 360 404"
          role="img"
          aria-label="Three phases with a gate after each. Days 1 to 30: learn how Jonas works. Gate: one project chosen with an owner, a baseline number and a target. Days 31 to 60: build the first one. Gate: pilot users keep using it and the number has moved. Days 61 to 90: make it repeatable. Gate: the second business unit reaches a pilot faster than the first."
        >
          <path d="M28,22 V366" className="gd-wire" />
          <rect x="52" y="10" width="296" height="72" rx="12" className="gd-bx gd-h-person" />
          <circle cx="28" cy="46" r="6" className="gd-dot" />
          <text x="64" y="31" className="gd-tk">
            DAYS 1 TO 30
          </text>
          <text x="64" y="51" className="gd-tt">
            Learn how Jonas works
          </text>
          <text x="64" y="69" className="gd-ts">
            people, rules, the first project
          </text>
          <path d="M28,101 l10,10 -10,10 -10,-10 z" className="gd-gate-d" />
          <text x="52" y="107" className="gd-tn">
            Gate: one project chosen, with an owner,
          </text>
          <text x="52" y="123" className="gd-tn">
            a baseline number and a target
          </text>
          <rect x="52" y="142" width="296" height="72" rx="12" className="gd-bx gd-h-safe" />
          <circle cx="28" cy="178" r="6" className="gd-dot" />
          <text x="64" y="163" className="gd-tk">
            DAYS 31 TO 60
          </text>
          <text x="64" y="183" className="gd-tt">
            Build the first one
          </text>
          <text x="64" y="201" className="gd-ts">
            one feature: shadow mode, then pilot
          </text>
          <path d="M28,233 l10,10 -10,10 -10,-10 z" className="gd-gate-d" />
          <text x="52" y="239" className="gd-tn">
            Gate: pilot users keep using it,
          </text>
          <text x="52" y="255" className="gd-tn">
            and the number has moved
          </text>
          <rect x="52" y="274" width="296" height="72" rx="12" className="gd-bx gd-h-built" />
          <circle cx="28" cy="310" r="6" className="gd-dot" />
          <text x="64" y="295" className="gd-tk">
            DAYS 61 TO 90
          </text>
          <text x="64" y="315" className="gd-tt">
            Make it repeatable
          </text>
          <text x="64" y="333" className="gd-ts">
            hand over, publish the kit, start again
          </text>
          <path d="M28,365 l10,10 -10,10 -10,-10 z" className="gd-gate-d gd-gate-hot" />
          <text x="52" y="371" className="gd-tn">
            Gate: the second business unit reaches
          </text>
          <text x="52" y="387" className="gd-tn">
            a pilot faster than the first
          </text>
        </svg>
      );
  }
}
