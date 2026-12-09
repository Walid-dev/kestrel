// The Field Guide, as data: one document, typed, so the phone app (web/src/guide) and the Ask helper
// (src/domain/ask) read the same words from one place. The text is verbatim from the source document in
// import/Jonas-AI-Field-Guide-source.html: every sentence, in source order, with no shortening, reordering
// or rewording. Inline marks follow the guide's own writing: **bold**, `code`, [a link](https://…) to another
// site and [a link](#anchor) to a section of this page. The diagrams are drawn in the app
// (web/src/guide/diagrams.tsx); the data carries only each figure's id, its caption and the colour key of §3.

export type Inline = string;

export type DiagId =
  | "reuse"
  | "company"
  | "pattern"
  | "work"
  | "loop"
  | "autonomy"
  | "retrieval"
  | "agents"
  | "mcp"
  | "shadow"
  | "strangler"
  | "queue"
  | "phases";

export type SwatchName = "person" | "exist" | "built" | "model" | "safe" | "risk";

export type Fig = { id: DiagId; caption: Inline; key?: { swatch: SwatchName; label: Inline }[] };

export type Block =
  | { kind: "p"; text: Inline }
  | { kind: "lines"; lines: Inline[] }
  | { kind: "like"; text: Inline }
  | { kind: "muted"; text: Inline }
  | { kind: "ul"; items: Inline[] }
  | { kind: "ol"; items: Inline[] }
  | { kind: "steps"; tri?: boolean; items: { t: Inline; p: Inline }[] }
  | { kind: "ways"; items: { t: Inline; rows: { dt: Inline; dd: Inline }[] }[] }
  | { kind: "levels"; items: { lv: "unit" | "port" | "corp"; t: Inline; p: Inline }[] }
  | { kind: "versus"; head: [Inline, Inline]; rows: { head?: true; cells: [Inline, Inline] }[] }
  | { kind: "stats"; items: { num: Inline; lbl: Inline }[] }
  | { kind: "fig"; fig: Fig }
  | { kind: "figrow"; fig: Fig; side: Block[] }
  | { kind: "pairs"; items: { t: Inline; p: Inline; why?: Inline }[] }
  | {
      kind: "ideas";
      items: {
        id: string;
        n: number;
        title: Inline;
        tag: "read" | "draft" | "act";
        tagText?: Inline;
        rows: { t: Inline; p: Inline }[];
      }[];
    }
  | { kind: "verts"; items: { t: Inline; list: Inline; care?: Inline }[] }
  | { kind: "when"; items: { t: Inline; p: Inline }[] }
  | { kind: "aside"; label?: Inline; blocks: Block[] }
  | { kind: "kb"; variant: "general" | "yours" | "practise"; label: Inline; blocks: Block[] }
  | { kind: "srcnote"; text: Inline }
  | { kind: "details"; summary: Inline; note?: Inline; blocks: Block[] }
  | { kind: "h3"; text: Inline }
  | {
      kind: "checks";
      id: string;
      unit: "done" | "answered";
      total?: boolean;
      parts: { title?: Inline; items: { k: string; text: Inline }[]; gate?: Inline }[];
    }
  | { kind: "templates"; items: { id: string; label: Inline; text: string }[] }
  | { kind: "glossary"; items: { term: Inline; def: Inline }[] }
  | { kind: "sources"; groups: { title?: Inline; note?: Inline; items: Inline[] }[] };

export type ConceptCard = { id: string; n: number; title: Inline; blocks: Block[] };

export type GuideSection = { id: string; n: number; title: Inline; blocks: Block[] };

export const GUIDE_HEAD: { eyebrow: Inline; title: Inline; lede: Inline; chips: Inline[]; provenance: Inline } = {
  eyebrow: "Field guide · updated 2026-12-09",
  title: "Jonas AI field guide",
  lede: "How to approach the new role at Jonas Software: how to think before you build, where you sit, ideas to try, the concepts to learn, and a first plan.",
  chips: [
    "Role: **AI Integration & Modernization**",
    "Business unit: **Corporate**, Markham",
    "**185+** companies",
    "**40+** vertical markets",
  ],
  provenance:
    "Based on the public job postings, Jonas's own articles, your Prequal Tracker repository and what you told me. The ideas and the dates are proposals to confirm with your manager.",
};

export const GUIDE_TOC: { id: string; label: Inline }[] = [
  { id: "start", label: "1 Start here" },
  { id: "reuse", label: "2 Build it reusable" },
  { id: "company", label: "3 Where you sit" },
  { id: "pattern", label: "4 The pattern" },
  { id: "work", label: "5 The work" },
  { id: "ideas", label: "6 Ideas" },
  { id: "method", label: "7 Way of working" },
  { id: "concepts", label: "8 Concepts to learn" },
  { id: "plan", label: "9 First 90 days" },
  { id: "questions", label: "10 Questions to ask" },
  { id: "kit", label: "11 Templates" },
  { id: "glossary", label: "12 Glossary" },
  { id: "sources", label: "13 Sources" },
];
const SECTION_1: GuideSection = {
  id: "start",
  n: 1,
  title: "Start here",
  blocks: [
    {
      kind: "aside",
      label: "the short version",
      blocks: [
        {
          kind: "lines",
          lines: [
            "Your role sits in Jonas Corporate, and you work with the business units.",
            "You look for a workflow where people read, check or retype.",
            "Before you build, you decide which parts are the same for every unit and which parts belong to one task.",
            "You build the shared parts once.",
            "Each unit then adds only its own parts, and it owns the result.",
          ],
        },
      ],
    },
    { kind: "h3", text: "Three habits before you build" },
    {
      kind: "steps",
      tri: true,
      items: [
        {
          t: "Design for reuse first.",
          p: "Write which parts are core and which parts belong to one task, before the first line of code.",
        },
        {
          t: "Test the split on paper with a second task.",
          p: "If the second task needs a change in the core, the split is wrong. Paper is the cheap place to find out.",
        },
        {
          t: "Package it so that a unit can rebuild it.",
          p: "Components, templates and prompts, with the labelled cases that prove the rebuild works.",
        },
      ],
    },
    {
      kind: "aside",
      label: "a given, not a choice",
      blocks: [
        {
          kind: "lines",
          lines: [
            "Each business unit keeps its own stack, its own release process and its own numbers.",
            "You fit into them. That is how the group is built.",
          ],
        },
      ],
    },
    {
      kind: "muted",
      text: "Section 2 explains the split. Sections 3 to 7 give the context and the method. Come back to section 8 to learn, and to section 9 to tick your tasks.",
    },
  ],
};

const SECTION_2: GuideSection = {
  id: "reuse",
  n: 2,
  title: "Build it reusable from the start",
  blocks: [
    {
      kind: "like",
      text: "“It's like a power drill: the motor is the same for every job, and you change only the bit.”",
    },
    {
      kind: "lines",
      lines: [
        "Reuse is a design decision, and you take it before the first line of code.",
        "An AI feature has parts that are the same for every business unit, and parts that belong to one task.",
        "You decide which is which first.",
        "Then a new unit writes only its own parts.",
      ],
    },
    {
      kind: "figrow",
      fig: {
        id: "reuse",
        caption:
          "Violet is already there. Teal is what you build. The core is built once, and every task pack runs on it.",
      },
      side: [
        {
          kind: "kb",
          variant: "general",
          label: "the three parts",
          blocks: [
            {
              kind: "lines",
              lines: [
                "The **core** is the code that is the same for every task: the structured call with its time limit, the fail-closed handling, the run log, the eval runner and the model setting.",
                "A **task pack** is everything that belongs to one task: the prompt, the output schema, the rules in code and the labelled cases.",
                "An **adapter** is the code that reads a case from one unit's product and writes the draft back.",
                "A new unit needs a new task pack and a new adapter. It does not need a new core.",
              ],
            },
          ],
        },
        {
          kind: "kb",
          variant: "yours",
          label: "in Prequal Tracker",
          blocks: [
            {
              kind: "lines",
              lines: [
                "You already made the first separation: `src/ai/triage` imports nothing from Next.js, and it knows nothing about the database.",
                "Inside that folder, the core and the task pack still sit together.",
                "Core today: the structured call, the time limit and the failure messages in `triage.ts`, and the model setting and the cost in `model.ts`.",
                "Task pack today: `prompt.ts`, `schema.ts`, `rules.ts`, `fixtures.ts` and `evals/cases.json`.",
                "Adapter today: `src/domain/triage.ts`, which reads the request and saves the run.",
                "The next design step is to draw that line in the code: a core that accepts any task pack, with triage as the first one.",
              ],
            },
          ],
        },
      ],
    },
    { kind: "h3", text: "Test the split before you build" },
    {
      kind: "lines",
      lines: [
        "A split is a guess until a second task fits it.",
        "Write the task pack for two different tasks on paper, for example checking a certificate and reading an invoice.",
        "If the second task needs a change in the core, change the split now.",
        "An hour on paper is cheaper than a rewrite later.",
        "The reuse sheet in [section 11](#kit) holds these questions.",
      ],
    },
    { kind: "h3", text: "Three ways to give it to a business unit" },
    {
      kind: "ways",
      items: [
        {
          t: "Shared package",
          rows: [
            { dt: "How", dd: "The unit installs the core as a dependency and writes its own task pack." },
            { dt: "Fits when", dd: "The unit uses the same language as the core." },
            { dt: "Cost", dd: "Every unit depends on your releases." },
          ],
        },
        {
          t: "Template",
          rows: [
            { dt: "How", dd: "The unit copies a working project and owns the copy." },
            { dt: "Fits when", dd: "The unit wants to start fast and change the code freely." },
            { dt: "Cost", dd: "Copies drift apart. A fix in the template does not reach them." },
          ],
        },
        {
          t: "Blueprint",
          rows: [
            {
              dt: "How",
              dd: "The unit's engineers rebuild the feature in their own stack with a coding agent. They work from your spec, your rules file, your prompts and your labelled cases.",
            },
            { dt: "Fits when", dd: "The unit uses another stack." },
            { dt: "Cost", dd: "Each rebuild must pass the same eval before anyone trusts it." },
          ],
        },
      ],
    },
    {
      kind: "lines",
      lines: [
        "The blueprint is the idea you described: prompts that rebuild the same product for another unit.",
        "The labelled cases are what make it safe.",
        "They are plain data, so the same cases can score a rebuild in any language.",
      ],
    },
    {
      kind: "aside",
      label: "why this fits Jonas",
      blocks: [
        {
          kind: "lines",
          lines: [
            "Your [job posting](https://freehire.me/jobs/senior-software-engineer-jonas-software-n4zhd4x5) asks for reusable components and patterns, with playbooks and training, so that business units own their AI solutions.",
            "The units do not share one stack: [one unit's posting](https://freehire.me/jobs/senior-ai-native-software-engineer-architect-jonas-software-qnhvgvj7) names C#, .NET and SQL Server.",
            "A C# back end cannot import a TypeScript package, so a blueprint is the realistic way to reuse your work there.",
            "Jonas already teaches [AI-DLC](#k-aidlc), a method where a coding agent builds from written plans. A blueprint fits that method.",
          ],
        },
      ],
    },
  ],
};

const SECTION_3: GuideSection = {
  id: "company",
  n: 3,
  title: "Where you sit",
  blocks: [
    {
      kind: "lines",
      lines: [
        "Jonas Software buys vertical market software companies and keeps them permanently.",
        "Vertical market software is software made for one industry, such as construction or private clubs.",
        "Each company stays independent: its own brand, leaders, product and roadmap.",
        "Jonas calls each one a business unit.",
      ],
    },
    {
      kind: "figrow",
      fig: {
        id: "company",
        caption:
          "The five portfolios are CORA Group, Vertus Group, Vesta Software Group, PYXiS Software Group and Jonas Software ANZ. Your posting says business unit Corporate, with no portfolio name. Ask which portfolios and units you will work with first.",
        key: [
          { swatch: "person", label: "a person" },
          { swatch: "exist", label: "already there" },
          { swatch: "built", label: "new, built by you" },
          { swatch: "model", label: "the model" },
          { swatch: "safe", label: "proven or safe" },
          { swatch: "risk", label: "risk or failure" },
        ],
      },
      side: [
        {
          kind: "stats",
          items: [
            { num: "185+", lbl: "companies acquired" },
            { num: "40+", lbl: "vertical markets" },
            { num: "5", lbl: "portfolios" },
          ],
        },
        {
          kind: "aside",
          label: "why this role exists",
          blocks: [
            {
              kind: "lines",
              lines: [
                "Constellation, the parent company, lets every business unit experiment with AI on its own.",
                "The result is duplicated effort, which Constellation accepts as learning ([investor update](https://quartr.com/events/constellation-software-csu-investor-update_33rGTkss)).",
                "Your posting asks for reusable components and patterns. That answers the duplication: solve the problem once, and make the solution easy to rebuild.",
                "In October 2026 Constellation named a [Chief AI Officer](https://mfn.se/one/a/constellation-software/constellation-software-inc-announces-appointment-of-daan-dijkhuizen-as-chief-ai-officer-0bdce2e1). His brief includes controls for quality, safety and compliance, and the sharing of best practices.",
              ],
            },
          ],
        },
        { kind: "h3", text: "What Jonas has already said about AI" },
        {
          kind: "ul",
          items: [
            "It describes two stages: internal efficiency first, then AI inside the products ([The AI Evolution in Vertical Market Software](https://jonassoftware.com/?p=20895)).",
            "It teaches a shared delivery method with approval gates, called AI-DLC, in workshops with AWS ([AI-DLC in Action](https://jonassoftware.com/aws-ai-dlc-in-action)).",
            "It names two AI features already in use: an AI assistant in Jonas Premier, and IRIS, an AI training resource from Jonas Fitness ([Data Driven AI in Vertical Market Software](https://jonassoftware.com/?p=19785)).",
          ],
        },
      ],
    },
    { kind: "h3", text: "Who builds AI at Jonas, and who hires them" },
    {
      kind: "lines",
      lines: [
        "The jobs of the business units appear together on the Jonas careers site.",
        "Each posting names the business unit that hires, and the person works in that unit.",
        "The postings show AI work at three levels.",
      ],
    },
    {
      kind: "levels",
      items: [
        {
          lv: "unit",
          t: "EWS Group: Senior AI-Native Software Engineer/Architect",
          p: "EWS Group makes software for moving and logistics companies. It is hiring two of these engineers for its own products, in C# and .NET. They join the team of EWS Group, not Corporate.",
        },
        {
          lv: "port",
          t: "Vertus Group: AI Transformation Lead",
          p: "Vertus Group is one of the five portfolios. This role finds where AI creates value across the companies of Vertus, builds roadmaps, teaches leaders and oversees projects. The posting is closed.",
        },
        {
          lv: "corp",
          t: "Your role: Senior Software Engineer, AI Integration & Modernization",
          p: "Business unit: Corporate, in Markham. One opening, marked as a new role. Hands-on work with the business units: discovery, building, modernization and reusable components.",
        },
      ],
    },
    {
      kind: "srcnote",
      text: "Sources: copies of the postings for [EWS Group](https://freehire.me/jobs/senior-ai-native-software-engineer-architect-jonas-software-qnhvgvj7), [Vertus Group](https://simplify.jobs/p/b1ffc3f6-b3b0-4676-9ba0-422e36559859/AI-Transformation-Lead) and [your role](https://freehire.me/jobs/senior-software-engineer-jonas-software-n4zhd4x5).",
    },
    {
      kind: "aside",
      label: "what the postings do not say",
      blocks: [
        {
          kind: "lines",
          lines: [
            "Your posting names no manager, no team and no team size.",
            "It cannot tell you whether another engineer shares your role.",
            "It does show that you are not alone with AI: units and portfolios have their own people.",
            "When a unit is your project, its engineers are your partners. They know the product, and they own it after you leave.",
          ],
        },
      ],
    },
    { kind: "h3", text: "Your role and the AI Transformation Lead" },
    {
      kind: "lines",
      lines: [
        "Both roles help business units use AI.",
        "They work at different levels, and in different parts of Jonas.",
      ],
    },
    {
      kind: "versus",
      head: ["AI Transformation Lead", "Your role"],
      rows: [
        { head: true, cells: ["Where it sits", ""] },
        { cells: ["Vertus Group, a portfolio", "Jonas Corporate"] },
        { head: true, cells: ["Main work", ""] },
        {
          cells: [
            "Finds where AI creates value. Builds AI roadmaps. Scopes and oversees projects.",
            "Designs and builds the systems. Takes them from prototype to production. Modernizes what blocks them.",
          ],
        },
        { head: true, cells: ["Works mostly with", ""] },
        { cells: ["Executives and business unit leaders", "Product and engineering leaders in the business units"] },
        { head: true, cells: ["Teaches", ""] },
        {
          cells: [
            "Leaders: workshops, upskilling paths and a community of practice",
            "Teams: playbooks and training, so that the unit owns the solution",
          ],
        },
        { head: true, cells: ["Also covers", ""] },
        { cells: ["AI vendors and partners", "Accuracy, latency, reliability and cost after launch"] },
        { head: true, cells: ["Writes production code", ""] },
        { cells: ["The posting does not say", "Yes. The posting calls the role hands-on."] },
      ],
    },
    {
      kind: "lines",
      lines: [
        "The postings do not say who you report to.",
        "That role sits in Vertus Group and yours sits in Corporate, so nothing in the postings places you under it.",
        "If a lead like this works with your units, the two roles fit together: the lead decides what is worth doing and why, and you design and build it.",
      ],
    },
  ],
};

const SECTION_4: GuideSection = {
  id: "pattern",
  n: 4,
  title: "The pattern they hired you for",
  blocks: [
    {
      kind: "lines",
      lines: [
        "In your interview, Jonas said [Prequal Tracker](https://github.com/Walid-dev/prequal-tracker) is the kind of product they want.",
        "Prequal Tracker shows one pattern: the model drafts, code checks, and a person decides.",
      ],
    },
    {
      kind: "figrow",
      fig: {
        id: "pattern",
        caption:
          "Only the reviewer changes a status. Real cases from the run log grow the eval set, and the eval set gates the next change.",
      },
      side: [
        { kind: "h3", text: "Why each part matters to a business unit" },
        {
          kind: "pairs",
          items: [
            {
              t: "One structured call",
              p: "The model reads one answer against one request and returns a fixed shape.",
              why: "Cheap and fast: about $0.006 and 3.6 s per triage on the default model.",
            },
            {
              t: "Rules in code",
              p: "Code checks dates and quotes. Rules can lower a rating and never raise it.",
              why: "A wrong AI answer cannot look valid.",
            },
            {
              t: "Fail closed",
              p: 'A refusal, a timeout or an invalid output becomes a failed run that says "review by hand".',
              why: "The feature never guesses silently.",
            },
            {
              t: "Human decision",
              p: "The reviewer accepts or sends back. Triage never changes a status.",
              why: "It is safe to launch in regulated work.",
            },
            {
              t: "Run log",
              p: "Every run saves the model, prompt version, tokens, cost, time and input.",
              why: "Audit trail, cost control, and data for the next eval.",
            },
            {
              t: "Eval set",
              p: "Eight labelled cases, committed before the first live run, and a free mock run in CI.",
              why: "A prompt change or a model change becomes a tested release.",
            },
            {
              t: "Process",
              p: "`AGENTS.md`, four reviewed gates, a decision log and a review by a second model.",
              why: "Other teams can copy the way of working, not only the code.",
            },
          ],
        },
        {
          kind: "aside",
          label: "not covered yet",
          blocks: [
            {
              kind: "lines",
              lines: [
                "The job posting also names retrieval systems, embeddings, data pipelines, async processing and authentication.",
                "Prequal Tracker does not cover those yet, so [section 8](#concepts) starts with them.",
              ],
            },
          ],
        },
      ],
    },
  ],
};

const SECTION_5: GuideSection = {
  id: "work",
  n: 5,
  title: "The work you will most likely do",
  blocks: [
    {
      kind: "lines",
      lines: [
        "The [job posting](https://freehire.me/jobs/senior-software-engineer-jonas-software-n4zhd4x5) describes two kinds of work that feed each other.",
        "The first is AI features inside the products of business units.",
        "The second is the modernization that makes those features possible.",
      ],
    },
    { kind: "h3", text: "Seven kinds of work, and what each one leaves behind" },
    {
      kind: "pairs",
      items: [
        {
          t: "Discovery",
          p: "You sit with a business unit's product and support leads. You map one workflow and find the step where people read, check or retype.",
          why: "You leave a one-page opportunity brief with a baseline number.",
        },
        {
          t: "Design for reuse",
          p: "You split each solution into a core, a task pack and an adapter before you build it.",
          why: "You leave components, templates and a blueprint for the next business unit.",
        },
        {
          t: "AI features",
          p: "You build APIs, integrations, data pipelines, retrieval and screens around a model call.",
          why: "You leave a working feature inside the business unit's own product.",
        },
        {
          t: "Modernization",
          p: "You add an API layer in front of existing code, improve authentication, and move slow work to a queue and to cloud services.",
          why: "You leave a clean path that later AI features reuse.",
        },
        {
          t: "Operations",
          p: "You watch accuracy, latency, reliability and cost after launch.",
          why: "You leave a dashboard and alerts that the business unit owns.",
        },
        {
          t: "Integration",
          p: "You connect to SaaS products, on-prem platforms, ERPs and CRMs. You fix problems across services, data flows and model calls.",
          why: "You leave documented connectors.",
        },
        {
          t: "Hand-over",
          p: "You write playbooks and train the business unit before you move on.",
          why: "You leave a team that owns the solution without you.",
        },
      ],
    },
    { kind: "h3", text: "Where an AI feature sits in an existing product" },
    {
      kind: "figrow",
      fig: {
        id: "work",
        caption:
          "The existing product changes very little: it gains one button and one place to show the draft. The API layer and the AI module are new. The AI module holds the core and the task pack from section 2.",
      },
      side: [
        { kind: "h3", text: "Modernization has two meanings here" },
        {
          kind: "lines",
          lines: [
            "First, you modernize a product so that AI can reach it: an API layer, authentication, a queue.",
            "Second, you use coding agents to do the modernizing: map the code, write tests, upgrade step by step.",
            "The job posting asks for both, on new code and on existing code.",
          ],
        },
        {
          kind: "aside",
          label: "what you were told",
          blocks: [
            {
              kind: "lines",
              lines: [
                "You heard that your project will use Next.js. That is why you built Prequal Tracker with it.",
                "How the project is structured is not confirmed yet.",
                "Your job posting names no language and no framework.",
                "One rule helps from the start: keep the core free of Next.js code, as `src/ai/triage` already is.",
                "The same module can then run from a screen, a queue worker, a test or the eval script.",
              ],
            },
          ],
        },
        {
          kind: "aside",
          label: "what the units run",
          blocks: [
            {
              kind: "lines",
              lines: [
                "A business unit's product can use another stack, and old code.",
                "One unit's 2026 posting names C#, C++, .NET, SQL Server, Angular and Azure, around a desktop application ([EWS Group posting](https://freehire.me/jobs/senior-ai-native-software-engineer-architect-jonas-software-qnhvgvj7)).",
                "The same posting asks for incremental modernization and avoids large rewrites.",
                "Constellation's [investor update](https://quartr.com/events/constellation-software-csu-investor-update_33rGTkss) says AI tools are better at writing new code than at maintaining existing code, and that large codebases hit context limits.",
                "The modernization half of your title exists to close that gap.",
              ],
            },
          ],
        },
      ],
    },
  ],
};

const SECTION_6: GuideSection = {
  id: "ideas",
  n: 6,
  title: "Ideas",
  blocks: [
    {
      kind: "lines",
      lines: [
        "The strongest ideas share one shape.",
        "A person reads, checks, retypes or drafts.",
        "The model does the first pass, and the person decides.",
      ],
    },
    { kind: "h3", text: "Eight patterns, from least risk to most" },
    {
      kind: "ideas",
      items: [
        {
          id: "p1",
          n: 1,
          title: "Check a submission against a requirement",
          tag: "read",
          rows: [
            {
              t: "Example",
              p: "Construction: insurance certificates, safety documents, change-order requests. Clubs: membership applications. This is the pattern of Prequal Tracker.",
            },
            { t: "Measure", p: "Review time per item, and expiries missed." },
            { t: "Risk", p: 'A wrong "complete".' },
            { t: "Guard", p: "Rules in code check the facts, and the reviewer decides." },
          ],
        },
        {
          id: "p2",
          n: 2,
          title: "Read a document and fill the form",
          tag: "read",
          rows: [
            {
              t: "Example",
              p: "Supplier invoices, purchase orders, timesheets and delivery tickets entered into the accounting system.",
            },
            { t: "Measure", p: "Minutes of data entry per document, and the correction rate." },
            { t: "Risk", p: "A wrong amount." },
            { t: "Guard", p: "The screen shows the source beside each field, and a person confirms." },
            { t: "Learn", p: "[Reading documents](#k-documents), [Queues and safe retries](#k-queue)" },
          ],
        },
        {
          id: "p3",
          n: 3,
          title: "Answer from the product's own knowledge",
          tag: "read",
          rows: [
            {
              t: "Example",
              p: "A support assistant over help pages, release notes and resolved tickets. Staff use it first, customers second.",
            },
            { t: "Measure", p: "Time to resolve a ticket, and the share answered without escalation." },
            { t: "Risk", p: "A confident wrong answer." },
            { t: "Guard", p: 'Every answer shows its source, and "not found" is an allowed answer.' },
            { t: "Learn", p: "[Retrieval](#k-retrieval), [Evals](#k-evals)" },
          ],
        },
        {
          id: "p4",
          n: 4,
          title: "Ask the data in plain language",
          tag: "read",
          rows: [
            { t: "Example", p: '"Which jobs are over budget this month?" answered from reporting views.' },
            { t: "Measure", p: "Reports built by hand each week." },
            { t: "Risk", p: "A wrong number that looks right." },
            {
              t: "Guard",
              p: "The feature reads approved views only, shows its query, and applies the user's permissions.",
            },
            { t: "Learn", p: "[Authentication and authorization](#k-auth)" },
          ],
        },
        {
          id: "p5",
          n: 5,
          title: "Draft for a person to send",
          tag: "draft",
          rows: [
            {
              t: "Example",
              p: "Payment reminders, service-call summaries, daily site logs from voice notes, replies to members.",
            },
            { t: "Measure", p: "Drafting time, and how much people edit before sending." },
            { t: "Risk", p: "The wrong tone or wrong facts." },
            { t: "Guard", p: "Nothing is sent without a person." },
          ],
        },
        {
          id: "p6",
          n: 6,
          title: "Flag early",
          tag: "draft",
          tagText: "flags",
          rows: [
            {
              t: "Example",
              p: "Members likely to cancel, invoices likely to be paid late, jobs trending over budget.",
            },
            { t: "Measure", p: "The share of flags that staff confirm." },
            { t: "Risk", p: "False alarms that people learn to ignore." },
            {
              t: "Guard",
              p: "Measure precision before you show any flag. This pattern often needs classic machine learning, not a language model.",
            },
          ],
        },
        {
          id: "p7",
          n: 7,
          title: "Act with approval",
          tag: "act",
          rows: [
            {
              t: "Example",
              p: "An agent proposes a technician schedule or prepares a reconciliation, and a person approves each action.",
            },
            { t: "Measure", p: "Tasks completed per hour." },
            { t: "Risk", p: "An action taken in error." },
            { t: "Guard", p: "Tools stay narrow, every action is logged, and every action can be undone." },
            { t: "Learn", p: "[Agents and tools](#k-agents), [Security](#k-security)" },
          ],
        },
        {
          id: "p8",
          n: 8,
          title: "Open the product to customers' AI tools",
          tag: "act",
          rows: [
            { t: "Example", p: "A read-only MCP server, or a documented API, over the product's data." },
            { t: "Measure", p: "Customers connected, and requests served." },
            { t: "Risk", p: "Data shown to the wrong user." },
            { t: "Guard", p: "Every request carries the user's own authorization, and tools start read-only." },
            { t: "Learn", p: "[Model Context Protocol](#k-mcp), [Authentication and authorization](#k-auth)" },
          ],
        },
      ],
    },
    {
      kind: "aside",
      label: "where to start",
      blocks: [
        {
          kind: "lines",
          lines: [
            "Start with patterns 1 to 3.",
            "They only read, a person decides, and results show within weeks.",
            "This order matches Jonas's two stages: efficiency first, growth second.",
          ],
        },
      ],
    },
    { kind: "h3", text: "Ideas by vertical" },
    {
      kind: "muted",
      text: "The verticals come from Jonas's own list. The ideas are starting points to test in discovery. They do not describe current Jonas products. P1 to P8 point to the patterns above.",
    },
    {
      kind: "verts",
      items: [
        {
          t: "Construction",
          list: 'Check subcontractor compliance documents for expiry and coverage. P1; Read supplier invoices and delivery tickets into job costing. P2; Answer "which jobs are over budget?" from reporting views. P4',
        },
        {
          t: "Club Management",
          list: "Check membership applications for missing items. P1; Draft replies to member requests and event enquiries. P5; Flag members whose visits are dropping. P6",
        },
        {
          t: "Fitness, Leisure and Sports",
          list: "Flag members likely to cancel, for a call from staff. P6; Give staff an assistant over the product's help pages. P3",
        },
        {
          t: "Hotel & Resorts, Food Service",
          list: 'Draft answers to group booking requests. P5; Read supplier invoices into inventory. P2; Answer "what sold best last weekend?" from sales data. P4',
        },
        {
          t: "Debt Collection & Recovery",
          list: "Sort disputes and complaints by type, with the exact words quoted. P1; Draft letters inside approved templates. P5",
          care: "Regulated work: a person decides every time.",
        },
        {
          t: "Legal, Case Management",
          list: "Check intake forms against the document checklist. P1; Find the clause in the firm's own documents, with the source shown. P3",
        },
        {
          t: "Healthcare, Pharmacy, Long Term Care",
          list: "Start with help for staff over policies and product documentation. P3; Read forms into records, with confirmation. P2",
          care: "Settle the data rules before any prototype.",
        },
        {
          t: "Moving & Storage, Transporting & Logistics",
          list: "Read inventory sheets and claim forms into the system. P2; Propose a dispatch plan that a dispatcher approves. P7",
        },
        {
          t: "Payment Processing",
          list: "Flag unusual patterns for review. P6; Answer merchant support questions from the documentation. P3",
        },
      ],
    },
    { kind: "h3", text: "Ideas for the reusable side of the role" },
    {
      kind: "ul",
      items: [
        "**AI feature starter kit.** The core, one example task pack, the blueprint and the templates ([section 2](#reuse)). Start it with the first project, and grow it with each unit.",
        "**Opportunity brief.** One page per idea. The template is in [section 11](#kit).",
        "**Launch checklist.** The checks before a feature reaches customers. The template is in [section 11](#kit).",
        "**Recipe for existing code.** The five steps from your README, proven once on a real product and written down for the next team.",
        "**Shared eval sets.** One small labelled set per pattern, for example invoices, which any business unit can extend with its own cases.",
        "**Project showcase.** A short demo and a one-page write-up per project, so the next business unit can copy it.",
        "**Model gateway.** One entry point to model providers, with a spend limit per business unit, logging and a kill switch. Build it only after a second business unit asks for the same thing.",
      ],
    },
  ],
};

const SECTION_7: GuideSection = {
  id: "method",
  n: 7,
  title: "A way of working that repeats",
  blocks: [
    {
      kind: "lines",
      lines: [
        "Treat each business unit as a short engagement with the same loop.",
        "Find one workflow, design the split, prove the feature on real cases, then hand it over.",
      ],
    },
    {
      kind: "figrow",
      fig: {
        id: "loop",
        caption:
          "Read down the left side, then up the right side. Orange steps happen with people. Teal steps design and build. Green steps prove the feature.",
      },
      side: [
        {
          kind: "steps",
          items: [
            {
              t: "Discover",
              p: "Watch the workflow and count how often it happens. Write the opportunity brief. Agree on the baseline number with the business unit's leader.",
            },
            {
              t: "Design the split",
              p: "Write what the core gives, what the task pack holds and what the adapter must reach. Test the split on paper against a second, different task.",
            },
            {
              t: "Collect cases",
              p: "Gather a few dozen real examples with their correct answers before you write a prompt. They become the eval set.",
            },
            {
              t: "Build",
              p: "Build the task pack on the core: one structured call, rules in code and a run log. Tests use mock mode.",
            },
            {
              t: "Shadow",
              p: "Run the feature silently on live work. Compare its output with what people decided. Nobody depends on it yet.",
            },
            { t: "Pilot", p: "Show the output to a few users. Measure the baseline number again." },
            { t: "Roll out", p: "Turn it on behind a feature flag, with a kill switch, a spend limit and alerts." },
            {
              t: "Hand over",
              p: "Write the playbook, train the team and name the owner. The unit owns its task pack and its adapter. Improvements to the core go back into the starter kit.",
            },
          ],
        },
      ],
    },
    { kind: "h3", text: "How much the AI is allowed to do" },
    {
      kind: "figrow",
      fig: {
        id: "autonomy",
        caption: "Each feature starts at Suggest. It moves up one stage only when its numbers allow it.",
      },
      side: [
        {
          kind: "aside",
          label: "when to move up",
          blocks: [
            {
              kind: "when",
              items: [
                { t: "Suggest", p: "The eval passes, and users find the note useful." },
                { t: "Draft", p: "Agreement between the AI and the person stays high for weeks." },
                { t: "Act with approval", p: "Errors are rare, visible and reversible." },
                { t: "Act alone", p: "The business unit's leader accepts the measured error rate." },
              ],
            },
          ],
        },
      ],
    },
    { kind: "h3", text: "Rules that carry over from Prequal Tracker" },
    {
      kind: "ul",
      items: [
        "Use one call before an agent. An agent is right only when the next step depends on what the model finds.",
        "Code checks the facts, and rules can only make a result stricter.",
        'Every failure says "review by hand".',
        "Labels come before the first live run. A prompt change or a model change is a release.",
        "Every run is logged with its model, prompt version, tokens, cost and time.",
        "Agreement between the AI and the person is the drift signal.",
        "One setting picks the model provider and the model, so no business unit is tied to one vendor.",
        "Keep the core free of the framework and of the database, as `src/ai/triage` already is.",
      ],
    },
    { kind: "h3", text: "Rules for working inside a business unit" },
    {
      kind: "ul",
      items: [
        "Work in the business unit's stack and release process. You are a guest in their code.",
        "Report in the business unit's own number, such as hours, tickets or days to pay.",
        "Use the words of AI-DLC for your gates. Jonas already teaches its phases and approval gates, so people hear one method.",
        "On existing code, read first and change later. The coding agent maps the code and writes the rules file. Characterization tests then pin the behaviour. Changes go in small steps behind a feature flag.",
        "Treat odd behaviour in existing code as a possible business rule. The coding agent flags it, and a person decides.",
        "Reject any change that weakens or deletes a test to make it pass.",
      ],
    },
    {
      kind: "details",
      summary: "One engagement, told as a story",
      note: "Invented example The business unit and every number below are made up. The story shows the loop, not a real Jonas project.",
      blocks: [
        { kind: "h3", text: "1 · Discover" },
        {
          kind: "lines",
          lines: [
            "You visit a business unit that sells accounting software to contractors.",
            "The support lead shows you the accounts payable screen, where clerks type supplier invoices by hand.",
            "You count 300 invoices a week at one customer, about 3 minutes each.",
            "You write the opportunity brief. The baseline number is minutes of data entry per invoice.",
          ],
        },
        { kind: "h3", text: "2 · Design the split" },
        {
          kind: "lines",
          lines: [
            "Before you write code, you fill in the reuse sheet.",
            "Core: the structured call, the run log and the eval runner.",
            "Task pack: the invoice prompt, the invoice schema and the rule that the lines add up to the total.",
            "Adapter: the code that takes a PDF from the accounts payable screen and writes the draft back.",
            "You test the split on paper against a second task, checking an insurance certificate. The core needs no change.",
          ],
        },
        { kind: "h3", text: "3 · Collect cases" },
        {
          kind: "lines",
          lines: [
            "You collect 40 past invoices with the values the clerks entered.",
            "These 40 cases are the eval set.",
          ],
        },
        { kind: "h3", text: "4 · Build" },
        {
          kind: "lines",
          lines: [
            "A worker reads one PDF and returns a fixed shape: supplier, date, total, tax and lines.",
            "Rules in code check that the lines add up to the total.",
            "If they do not, the result says: check by hand.",
          ],
        },
        { kind: "h3", text: "5 · Shadow" },
        {
          kind: "lines",
          lines: [
            "For two weeks the feature reads new invoices silently.",
            "You compare its fields with what the clerks typed.",
            "Agreement is high on totals and low on tax codes, so you fix the tax rules.",
          ],
        },
        { kind: "h3", text: "6 · Pilot" },
        {
          kind: "lines",
          lines: [
            "Three clerks see the draft beside the PDF, with the source of each field highlighted.",
            "They confirm or correct each field.",
            "Data entry drops from 3 minutes to 1 minute per invoice.",
          ],
        },
        { kind: "h3", text: "7 · Roll out" },
        { kind: "lines", lines: ["The feature goes behind a feature flag, with a spend limit and two alerts."] },
        { kind: "h3", text: "8 · Hand over" },
        {
          kind: "lines",
          lines: [
            "You write the playbook and train two developers of the business unit.",
            "One of them becomes the owner.",
            "The tax rules stay with this business unit, inside its task pack.",
            "The core did not change, so the next unit starts from the same core.",
          ],
        },
      ],
    },
  ],
};

const CARD_1: ConceptCard = {
  id: "k-retrieval",
  n: 1,
  title: "Retrieval",
  blocks: [
    {
      kind: "like",
      text: "“It's like an open-book exam: before the model answers, a librarian puts the right pages on the desk.”",
    },
    {
      kind: "kb",
      variant: "general",
      label: "what it is",
      blocks: [
        {
          kind: "lines",
          lines: [
            "A model knows only its training data and the text in its prompt.",
            "Retrieval finds the few passages that matter for a question and puts them in the prompt.",
            "The model then answers from those passages and shows where each fact came from.",
            "Another name for this is retrieval-augmented generation (RAG).",
          ],
        },
      ],
    },
    {
      kind: "kb",
      variant: "general",
      label: "how it works",
      blocks: [
        {
          kind: "ol",
          items: [
            "**Chunk.** Cut each document into passages. Each passage is a chunk.",
            "**Index.** Store each chunk in two indexes. A keyword index keeps its exact words. A vector index keeps its embedding: a list of numbers that places a text near other texts with a similar meaning.",
            "**Hybrid search.** Run keyword search and vector search on the question, then merge the two result lists. Keyword search finds exact names and codes but misses paraphrases. Vector search finds paraphrases but can miss exact strings.",
            "**Rerank.** A reranker is a slower, more exact model. It reads the question and each candidate chunk together, and it puts the best chunks first.",
            "**Generate.** The model answers from the best chunks only, and shows its sources.",
          ],
        },
      ],
    },
    {
      kind: "fig",
      fig: { id: "retrieval", caption: "The numbers 50 and 5 are examples. Measure what your own questions need." },
    },
    {
      kind: "kb",
      variant: "yours",
      label: "in your work",
      blocks: [
        {
          kind: "lines",
          lines: [
            "Imagine a support lead asks you for an assistant over the product's help pages.",
            "You chunk the pages by heading and build both indexes.",
            "You write 30 real questions, each with the page that answers it.",
            "You measure retrieval first: is the right page among the chunks found?",
            "Only then do you judge the answers.",
            "You filter chunks by the user's permissions, so nobody reads another customer's data.",
          ],
        },
      ],
    },
    {
      kind: "kb",
      variant: "practise",
      label: "practise",
      blocks: [
        {
          kind: "p",
          text: 'Add "ask the help pages" to a small app. Start with hybrid search. Add a reranker only when the eval shows a gap.',
        },
      ],
    },
    {
      kind: "srcnote",
      text: "Sources: [Hybrid search](https://arize.com/glossary/hybrid-search/) (Arize glossary), [Retrieve & Re-Rank](https://www.sbert.net/examples/applications/retrieve_rerank/README.html) (Sentence Transformers).",
    },
  ],
};

const CARD_2: ConceptCard = {
  id: "k-documents",
  n: 2,
  title: "Reading documents",
  blocks: [
    {
      kind: "like",
      text: "“It's like a clerk who types a form into the system and marks, for each value, the place on the page it came from.”",
    },
    {
      kind: "kb",
      variant: "general",
      label: "what it is",
      blocks: [
        {
          kind: "lines",
          lines: [
            "Many business documents arrive as PDFs, scans or photos.",
            "Current models read a PDF directly.",
            "They use the text and also the image of each page, so they see tables and layout.",
            "Extraction means the model returns chosen fields in a fixed shape, such as supplier, date and total.",
            "This is a general ability, and many model providers offer it.",
            "The hard parts are poor scans, long tables, and values that look right but are wrong.",
          ],
        },
      ],
    },
    {
      kind: "kb",
      variant: "general",
      label: "how it works",
      blocks: [
        {
          kind: "ol",
          items: [
            "Send the file with the list of fields you want.",
            "The model returns the fields in a fixed shape, with the place where it found each value.",
            "Code checks what code can check: a date is real, the lines add up, the supplier exists.",
            "A person sees each value beside its source and confirms.",
          ],
        },
      ],
    },
    {
      kind: "kb",
      variant: "yours",
      label: "in your work",
      blocks: [
        {
          kind: "lines",
          lines: [
            "This is [pattern 2](#p2), and it is your own next step for Prequal Tracker.",
            "A subcontractor uploads the insurance certificate as a PDF.",
            "Triage quotes the page and the line that state the expiry date.",
            "Reading a long PDF is slow, so it runs on a queue and the screen never waits.",
          ],
        },
      ],
    },
    {
      kind: "kb",
      variant: "practise",
      label: "practise",
      blocks: [
        {
          kind: "p",
          text: "Add certificate upload to Prequal Tracker. Make each flag point to the page it came from.",
        },
      ],
    },
    {
      kind: "srcnote",
      text: "Sources: PDF support in the documentation of two model providers ([one](https://ai.google.dev/gemini-api/docs/document-processing?authuser=1), [two](https://platform.claude.com/docs/en/build-with-claude/pdf-support)).",
    },
  ],
};

const CARD_3: ConceptCard = {
  id: "k-agents",
  n: 3,
  title: "Agents and tools",
  blocks: [
    {
      kind: "like",
      text: "“It's like a planner who can only speak: the planner asks for each action, and an assistant checks it, does it and reports back.”",
    },
    {
      kind: "kb",
      variant: "general",
      label: "what it is",
      blocks: [
        {
          kind: "lines",
          lines: [
            'A tool is a function that the model may ask for, such as "read this record" or "run the tests".',
            "The harness is the program around the model. It sends the task with the list of tools, and it runs every tool.",
            "The model never runs anything itself. It only asks.",
            "An agent is a model that works in a loop: it asks for a tool, reads the result, and chooses the next step.",
            "A workflow is different: your code fixes the steps in advance. An agent chooses its own steps.",
          ],
        },
      ],
    },
    {
      kind: "kb",
      variant: "general",
      label: "how it works",
      blocks: [
        {
          kind: "ol",
          items: [
            "The harness sends the task and the list of tools to the model.",
            "The model answers, or it asks for one tool.",
            "The harness checks the request against its permissions. Some tools need a person's approval.",
            "The harness runs the tool and sends the result back to the model.",
            "The loop repeats until the model answers, asks the person a question, or reaches a step limit.",
          ],
        },
      ],
    },
    {
      kind: "fig",
      fig: {
        id: "agents",
        caption: "The model only asks. The harness runs every tool, and it checks permission first.",
      },
    },
    {
      kind: "kb",
      variant: "yours",
      label: "in your work",
      blocks: [
        {
          kind: "lines",
          lines: [
            "Prequal Tracker uses one structured call, and that was the right choice: the path was fixed.",
            "Use an agent only when the next step depends on what the model finds.",
            "Example: triage reads the text answer first, and opens the uploaded certificate only when the text is vague.",
            "Give each agent narrow tools, a step limit, and a log of every tool call.",
          ],
        },
      ],
    },
    {
      kind: "kb",
      variant: "practise",
      label: "practise",
      blocks: [
        {
          kind: "p",
          text: "Explain the loop aloud with a concrete case: run the tests, read the error, read the file, edit it, run the tests again, answer. Then offer two read-only functions of Prequal Tracker as tools.",
        },
      ],
    },
    {
      kind: "srcnote",
      text: "Source: [Building effective agents](https://anthropic.com/engineering/building-effective-agents) (Anthropic).",
    },
  ],
};

const CARD_4: ConceptCard = {
  id: "k-mcp",
  n: 4,
  title: "Model Context Protocol",
  blocks: [
    {
      kind: "like",
      text: "“It's like a standard wall socket: any appliance with the right plug works, whoever made it.”",
    },
    {
      kind: "kb",
      variant: "general",
      label: "what it is",
      blocks: [
        {
          kind: "lines",
          lines: [
            "The Model Context Protocol (MCP) is an open standard that connects AI applications to tools and data.",
            "Without a standard, every AI application needs its own connector for every product.",
            "With MCP, a product offers one server, and every AI application that speaks MCP can use it.",
            "The host is the AI application that a person uses. It creates one client for each server.",
            "A server offers three things: tools (actions), resources (data to read) and prompts (ready-made instructions).",
            "A server sees only what it needs. The full conversation stays with the host.",
            "The current specification is 2026-07-28. Each request stands alone, so a server runs on ordinary web infrastructure.",
          ],
        },
      ],
    },
    {
      kind: "fig",
      fig: {
        id: "mcp",
        caption:
          "You build the MCP server. The host belongs to the customer, so treat everything it sends as untrusted.",
      },
    },
    {
      kind: "kb",
      variant: "yours",
      label: "in your work",
      blocks: [
        {
          kind: "lines",
          lines: [
            "This is [pattern 8](#p8): open a product to customers' AI tools.",
            "You build a small MCP server in front of the API layer.",
            'You start with read-only tools, such as "list open work orders".',
            "Every request carries the user's own authorization, so the server returns only what that user may see.",
          ],
        },
      ],
    },
    {
      kind: "kb",
      variant: "practise",
      label: "practise",
      blocks: [
        {
          kind: "p",
          text: "Build a read-only MCP server over Prequal Tracker: list cases, read one request. Test it from two different AI applications.",
        },
      ],
    },
    {
      kind: "srcnote",
      text: "Sources: [MCP architecture](https://modelcontextprotocol.io/specification/latest/architecture), [the 2026-07-28 specification](https://blog.modelcontextprotocol.io/posts/2026-07-28/).",
    },
  ],
};

const CARD_5: ConceptCard = {
  id: "k-evals",
  n: 5,
  title: "Evals at production size",
  blocks: [
    {
      kind: "like",
      text: "“It's like a driving test on a fixed route: every candidate drives the same route, so the results can be compared.”",
    },
    {
      kind: "kb",
      variant: "general",
      label: "what it is",
      blocks: [
        {
          kind: "lines",
          lines: [
            "An eval set is a list of real cases, each with its correct answer.",
            "An eval runs the feature on every case and counts the passes.",
            'It turns "the new prompt feels better" into a number.',
            "A small eval set is a regression check: it proves the feature still handles known cases.",
            "A launch needs more: cases from real work, including the hard ones.",
            "When the output is free text, a second model can grade it. This grader is called an LLM judge.",
            "Check an LLM judge against human labels before you trust it. Check it again when its model, its prompt or the task changes.",
            "Shadow mode means the feature runs on live work, and its output is stored but not shown. Another name is shadow deployment.",
          ],
        },
      ],
    },
    {
      kind: "fig",
      fig: {
        id: "shadow",
        caption:
          "In shadow mode nobody depends on the feature yet. Every difference between the feature and the person is a case worth keeping.",
      },
    },
    {
      kind: "kb",
      variant: "yours",
      label: "in your work",
      blocks: [
        {
          kind: "lines",
          lines: [
            "Prequal Tracker has eight cases. That was right for a take-home project.",
            "At a business unit, start the eval set with a few dozen real cases before you write the prompt.",
            "Run in shadow mode for two weeks. Each difference becomes a new case.",
            "After launch, track the agreement rate between the feature and the person.",
            "A drop means something changed: the model, the prompt, or the work itself.",
          ],
        },
      ],
    },
    {
      kind: "kb",
      variant: "practise",
      label: "practise",
      blocks: [
        {
          kind: "p",
          text: "Grow Prequal Tracker's eval set to 40 cases. Add an LLM judge for the follow-up questions, and measure how often it agrees with your own labels.",
        },
      ],
    },
    {
      kind: "srcnote",
      text: "Sources: [LLM judge calibration](https://mlflow.org/articles/llm-judge-calibration/) (MLflow), [Shadow deployment](https://arize.com/glossary/shadow-deployment/) (Arize glossary).",
    },
  ],
};

const CARD_6: ConceptCard = {
  id: "k-ops",
  n: 6,
  title: "Operating an AI feature",
  blocks: [
    {
      kind: "like",
      text: "“It's like the dashboard of a car: speed, fuel and warning lights show a problem before the engine stops.”",
    },
    {
      kind: "kb",
      variant: "general",
      label: "what it is",
      blocks: [
        {
          kind: "lines",
          lines: [
            "After launch, four questions matter: is it right, is it fast, is it available, and what does it cost?",
            "A trace is the record of one request: each model call and each tool call, with its time and its tokens.",
            "OpenTelemetry defines shared names for these records. Its conventions for generative AI still have the status Development, so the names can change.",
            "Cost follows tokens. A smaller model for easy tasks and a shorter prompt both lower it.",
            "Model providers also offer two discounts: a cache for the part of the prompt that repeats, and batch processing for work that can wait.",
            "A kill switch turns the feature off in one step.",
            "A spend limit stops the feature when a budget is reached.",
            "A fallback sends the call to a second model provider when the first one fails.",
          ],
        },
      ],
    },
    {
      kind: "kb",
      variant: "yours",
      label: "in your work",
      blocks: [
        {
          kind: "lines",
          lines: [
            "Your run log already stores the model, prompt version, tokens, cost and time of every run.",
            "Turn it into a dashboard for the business unit: failure rate, time, cost per task, and agreement with the person.",
            "Add two alerts: one on failure rate and one on daily cost.",
            "Agree with the business unit on who receives them.",
          ],
        },
      ],
    },
    {
      kind: "kb",
      variant: "practise",
      label: "practise",
      blocks: [
        {
          kind: "p",
          text: "Build that dashboard on the run log of Prequal Tracker. Trigger each alert once on purpose.",
        },
      ],
    },
    {
      kind: "srcnote",
      text: "Source: [GenAI semantic conventions](https://raw.githubusercontent.com/open-telemetry/semantic-conventions-genai/main/docs/gen-ai/gen-ai-spans.md) (OpenTelemetry).",
    },
  ],
};

const CARD_7: ConceptCard = {
  id: "k-security",
  n: 7,
  title: "Security for AI features",
  blocks: [
    {
      kind: "like",
      text: "“It's like a mail room: any letter may contain orders, but the clerk follows only the orders of the manager.”",
    },
    {
      kind: "kb",
      variant: "general",
      label: "what it is",
      blocks: [
        {
          kind: "lines",
          lines: [
            "A model cannot fully separate instructions from data.",
            "Prompt injection is text inside the data that tries to give the model new instructions.",
            "It is first in OWASP's 2026 list of risks for LLM applications, and no defence stops every attack.",
            "Excessive agency is third in that list: a model that can do more than its task needs.",
            "So design for the case where an injection succeeds. Ask what the model could then read, change or send.",
          ],
        },
      ],
    },
    {
      kind: "kb",
      variant: "general",
      label: "defences, in layers",
      blocks: [
        {
          kind: "ol",
          items: [
            "Keep your instructions and untrusted text in separate messages.",
            "Let code check dates, amounts and quotes.",
            "Give each tool the least access that the task needs.",
            "Put a person before any action that cannot be undone.",
            "Keep each customer's data separate, in the database and in retrieval.",
          ],
        },
      ],
    },
    {
      kind: "kb",
      variant: "yours",
      label: "in your work",
      blocks: [
        {
          kind: "lines",
          lines: [
            "Prequal Tracker already has three layers: the answer travels as data, rules in code check it, and the reviewer decides.",
            "Tools make the risk larger.",
            "An agent that reads outside text, such as an email or a web page, and can also send data out needs a strict review.",
            "For each feature, write down which untrusted text reaches the model and what that text could trigger.",
          ],
        },
      ],
    },
    {
      kind: "kb",
      variant: "practise",
      label: "practise",
      blocks: [
        {
          kind: "p",
          text: "Read both OWASP lists. Then write that one-page note for Prequal Tracker with document upload.",
        },
      ],
    },
    {
      kind: "srcnote",
      text: "Sources: [OWASP Top 10 for LLM Applications 2026](https://genai.owasp.org/home/resources/owasp-genai-llm-top-10-2026/), its [ranked summary](https://cloudsecurityalliance.org/articles/the-owasp-top-10-for-llm-applications-2026-what-changed-and-why-it-matters) (Cloud Security Alliance), and the [OWASP Top 10 for Agentic Applications](https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/).",
    },
  ],
};

const CARD_8: ConceptCard = {
  id: "k-strangler",
  n: 8,
  title: "Changing existing code safely",
  blocks: [
    {
      kind: "like",
      text: "“It's like renovating a shop that stays open: one new counter at a time, and customers keep using the same door.”",
    },
    {
      kind: "kb",
      variant: "general",
      label: "what it is",
      blocks: [
        {
          kind: "lines",
          lines: [
            "The strangler pattern replaces an existing system piece by piece, not all at once. Another name is the strangler fig pattern.",
            "A façade sits in front of the existing system and receives every request.",
            "At first the façade sends almost everything to the existing system.",
            "Each release moves one feature to new code, and the façade sends those requests there.",
            "Users keep the same entry point the whole time.",
            "A characterization test records what existing code does today, bugs included.",
            "It does not prove that the behaviour is correct. It tells you when the behaviour changes.",
            "An API layer is a set of documented endpoints in front of existing code. It gives new features, such as an AI module, a safe way in.",
          ],
        },
      ],
    },
    {
      kind: "fig",
      fig: {
        id: "strangler",
        caption:
          "Nothing is switched off in one step. If a moved feature fails, the façade sends its requests back to the existing product.",
      },
    },
    {
      kind: "kb",
      variant: "yours",
      label: "in your work",
      blocks: [
        {
          kind: "lines",
          lines: ["This is the modernization half of your title, and your README already gives the safe order."],
        },
        {
          kind: "ol",
          items: [
            "A coding agent maps the code and writes the rules file.",
            "Characterization tests pin the current behaviour.",
            "The AI module arrives read-only, behind a feature flag.",
            "One route at a time moves behind the façade.",
            "Every change passes the same gates.",
          ],
        },
        {
          kind: "lines",
          lines: ["Treat odd behaviour as a possible business rule. The coding agent flags it, and a person decides."],
        },
      ],
    },
    {
      kind: "kb",
      variant: "practise",
      label: "practise",
      blocks: [
        {
          kind: "p",
          text: "Apply the five steps to an open-source project with old code. Port the triage module of Prequal Tracker to C# to learn the stack.",
        },
      ],
    },
    {
      kind: "srcnote",
      text: "Sources: [Strangler Fig pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig) (Microsoft Learn), [Characterization test](https://en.wikipedia.org/wiki/Characterization_test) (Wikipedia).",
    },
  ],
};

const CARD_9: ConceptCard = {
  id: "k-queue",
  n: 9,
  title: "Queues and safe retries",
  blocks: [
    {
      kind: "like",
      text: "“It's like the ticket rail in a restaurant kitchen: the waiter hangs the order and returns to the guests, and the cooks take the tickets one by one.”",
    },
    {
      kind: "kb",
      variant: "general",
      label: "what it is",
      blocks: [
        {
          kind: "lines",
          lines: [
            "Some work is too slow for one web request, such as reading a long PDF.",
            "With async processing, the screen puts a job on a queue and answers at once.",
            "A worker takes jobs from the queue and saves each result.",
            "Most queues deliver a job at least once, so a job can arrive twice.",
            "An idempotent job has the same effect when it runs twice as when it runs once.",
            "An idempotency key is one id per job. The worker checks it first and skips work that is already done.",
            "A job that keeps failing moves to a dead-letter queue, where a person can inspect it.",
          ],
        },
      ],
    },
    {
      kind: "fig",
      fig: {
        id: "queue",
        caption:
          "The screen never waits for the model. A job can run twice without harm, because the worker checks the idempotency key first.",
      },
    },
    {
      kind: "kb",
      variant: "yours",
      label: "in your work",
      blocks: [
        {
          kind: "lines",
          lines: [
            "Model calls are slow and sometimes fail, so most AI features need a queue.",
            'The user uploads a document and sees "reading…". The worker reads it and saves the draft.',
            "Use the document id with the prompt version as the idempotency key. A retry then never pays for the same call twice.",
            "Watch the dead-letter queue. It is your list of documents that the feature could not read.",
          ],
        },
      ],
    },
    {
      kind: "kb",
      variant: "practise",
      label: "practise",
      blocks: [
        {
          kind: "p",
          text: "Put the triage of Prequal Tracker behind a queue. Make the job safe to run twice. Send repeated failures to a dead-letter queue.",
        },
      ],
    },
    {
      kind: "srcnote",
      text: "Sources: [What is idempotency](https://vercel.com/i/what-is-idempotency) (Vercel), [Dead-letter queues](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html) (Amazon SQS documentation).",
    },
  ],
};

const CARD_10: ConceptCard = {
  id: "k-auth",
  n: 10,
  title: "Authentication and authorization",
  blocks: [
    {
      kind: "like",
      text: "“It's like a hotel: the front desk checks who you are, and your key card opens only your own room.”",
    },
    {
      kind: "kb",
      variant: "general",
      label: "what it is",
      blocks: [
        {
          kind: "lines",
          lines: [
            "Authentication answers one question: who is this?",
            "Authorization answers another: what may they do?",
            "OAuth 2.0 is the standard for authorization. An application receives an access token that allows specific actions, and it never sees the user's password.",
            "OAuth 2.0 alone does not say who the user is.",
            "OpenID Connect adds that on top: an ID token that states who signed in.",
            "Sign-in with a company account often uses OpenID Connect.",
          ],
        },
      ],
    },
    {
      kind: "kb",
      variant: "yours",
      label: "in your work",
      blocks: [
        {
          kind: "lines",
          lines: [
            "Many existing products have their own login and no tokens for other programs.",
            "An AI module must call the product as one specific user, with only that user's rights.",
            "So authentication is often the first modernization task: add OpenID Connect sign-in and access tokens to the API layer.",
            "Then every AI feature can check, on every request, who is asking and what they may see.",
          ],
        },
      ],
    },
    {
      kind: "kb",
      variant: "practise",
      label: "practise",
      blocks: [
        {
          kind: "p",
          text: "Add sign-in to Prequal Tracker with OpenID Connect and two roles: reviewer and subcontractor. Your README lists this as a next step.",
        },
      ],
    },
    {
      kind: "srcnote",
      text: "Source: [OpenID Connect](https://www.oauth.com/oauth2-servers/openid-connect/) (OAuth.com).",
    },
  ],
};

const CARD_11: ConceptCard = {
  id: "k-aidlc",
  n: 11,
  title: "AI-DLC",
  blocks: [
    {
      kind: "like",
      text: "“It's like a building site with inspections: the crew builds fast, and an inspector signs each stage before the next one starts.”",
    },
    {
      kind: "kb",
      variant: "general",
      label: "what it is",
      blocks: [
        {
          kind: "lines",
          lines: [
            "AI-DLC means AI-Driven Development Life Cycle. It is a method from AWS for building software with coding agents.",
            "The coding agent proposes plans, designs and code. People approve at gates.",
            "Jonas's article describes three phases: Inception (what and why), Construction (design, code and tests) and Operations (deploy and monitor).",
            "The current open-source workflows describe five phases. They add Initialization and Ideation before Inception.",
            "For existing code, Inception starts with a reverse-engineering stage: the coding agent reads the code and writes down what it found.",
          ],
        },
      ],
    },
    {
      kind: "kb",
      variant: "yours",
      label: "in your work",
      blocks: [
        {
          kind: "lines",
          lines: [
            "Jonas teaches this method to its business units in workshops.",
            "Your four gates in Prequal Tracker follow the same idea.",
            "Use the AI-DLC words for your gates, so that people hear one method.",
          ],
        },
      ],
    },
    {
      kind: "kb",
      variant: "practise",
      label: "practise",
      blocks: [
        {
          kind: "p",
          text: "Run the open-source workflows once on Prequal Tracker. Compare their gates with yours.",
        },
      ],
    },
    {
      kind: "srcnote",
      text: "Sources: [AI-DLC in Action](https://jonassoftware.com/aws-ai-dlc-in-action) (Jonas Software), [Phases and stages](https://awslabs.github.io/aidlc-workflows/guide/04-phases-and-stages/) (AWS Labs).",
    },
  ],
};

const SECTION_8: GuideSection = {
  id: "concepts",
  n: 8,
  title: "Concepts to learn, in order",
  blocks: [
    {
      kind: "lines",
      lines: [
        "Your base is in place: scoping, structured output, rules in code, evals and a written process.",
        "The job posting names three things that Prequal Tracker does not cover yet: retrieval, document reading and agent tools.",
        "Learn those first.",
      ],
    },
    {
      kind: "muted",
      text: "Each card keeps two things apart. The blue part says what the concept is in general. The orange part says how it applies in your work.",
    },
    {
      kind: "muted",
      text: "Add each new term to your Tech Terms guide when you first use it at work. A term learned from a real task stays longer.",
    },
  ],
};

export const GUIDE_CONCEPTS: { index: { id: string; label: Inline }[]; cards: ConceptCard[] } = {
  index: [
    { id: "k-retrieval", label: "Retrieval" },
    { id: "k-documents", label: "Reading documents" },
    { id: "k-agents", label: "Agents and tools" },
    { id: "k-mcp", label: "Model Context Protocol" },
    { id: "k-evals", label: "Evals at production size" },
    { id: "k-ops", label: "Operating an AI feature" },
    { id: "k-security", label: "Security for AI features" },
    { id: "k-strangler", label: "Changing existing code safely" },
    { id: "k-queue", label: "Queues and safe retries" },
    { id: "k-auth", label: "Authentication and authorization" },
    { id: "k-aidlc", label: "AI-DLC" },
  ],
  cards: [CARD_1, CARD_2, CARD_3, CARD_4, CARD_5, CARD_6, CARD_7, CARD_8, CARD_9, CARD_10, CARD_11],
};

const SECTION_9: GuideSection = {
  id: "plan",
  n: 9,
  title: "First 90 days",
  blocks: [
    {
      kind: "lines",
      lines: [
        "This plan is an order of steps, not a deadline.",
        "Nobody has asked you to ship in 90 days, so move the dates to fit what your manager tells you.",
        "The order is what matters: learn, design the split, build the first one, then prove the kit on a second unit.",
      ],
    },
    {
      kind: "figrow",
      fig: {
        id: "phases",
        caption: "Each phase ends at a gate. Move to the next phase only when the condition of the gate is true.",
      },
      side: [
        {
          kind: "lines",
          lines: ["The phases assume one project at a time.", "Adjust the dates when you know the pace of the team."],
        },
      ],
    },
    { kind: "muted", text: "Ticks are kept on this device." },
    { kind: "h3", text: "Practice on Prequal Tracker" },
    {
      kind: "checks",
      id: "pre",
      unit: "done",
      parts: [
        {
          items: [
            { k: "pre-1", text: "Add document upload and a small retrieval feature to Prequal Tracker." },
            {
              k: "pre-2",
              text: "Split the AI module into a core and a triage task pack. Then add a second task pack without changing the core.",
            },
            { k: "pre-3", text: "Read the AI-DLC phases and run the open-source workflows once." },
            {
              k: "pre-4",
              text: "Write a blueprint for the triage task. Let a coding agent rebuild it in C#, and score the rebuild with the same cases.",
            },
          ],
        },
      ],
    },
    { kind: "h3", text: "Days 1 to 30: learn how Jonas works" },
    {
      kind: "checks",
      id: "d30",
      unit: "done",
      parts: [
        {
          items: [
            { k: "d30-1", text: "Ask your manager how success is measured at 6 and 12 months." },
            {
              k: "d30-2",
              text: "Meet the people who lead AI work at Corporate, and list the projects already running.",
            },
            {
              k: "d30-3",
              text: "Get the rules: approved model providers and regions, data that may go to a model, and review steps.",
            },
            { k: "d30-4", text: "List the business units with their product, stack, hosting and size." },
            {
              k: "d30-5",
              text: "Join two or three discovery conversations, and attend an AI-DLC workshop if one runs.",
            },
            { k: "d30-6", text: "See the AI features that already exist in Jonas products." },
            { k: "d30-7", text: "Choose the first project with an owner, a baseline number and a target number." },
            {
              k: "d30-9",
              text: "Fill in the reuse sheet for that project: core, task pack and adapter. Test it against a second task.",
            },
            { k: "d30-8", text: "Publish a one-page note on how you work, with the opportunity brief template." },
          ],
          gate: "**Gate 1.** One project is chosen, with an owner, a baseline number and a target.",
        },
      ],
    },
    { kind: "h3", text: "Days 31 to 60: build the first one" },
    {
      kind: "checks",
      id: "d60",
      unit: "done",
      parts: [
        {
          items: [
            { k: "d60-1", text: "Collect real cases and label them before you write the prompt." },
            { k: "d60-2", text: "Build the smallest version as a task pack on the core, in mock mode first." },
            { k: "d60-3", text: "Run it in shadow mode, and report the agreement rate every week." },
            { k: "d60-4", text: "Pilot with a few users, and measure the baseline number again." },
            { k: "d60-5", text: "Show a demo to the business unit's leader every week." },
            { k: "d60-6", text: "Keep a decision log, as in Prequal Tracker." },
          ],
          gate: "**Gate 2.** Pilot users keep using it, and the number has moved.",
        },
      ],
    },
    { kind: "h3", text: "Days 61 to 90: make it repeatable" },
    {
      kind: "checks",
      id: "d90",
      unit: "done",
      parts: [
        {
          items: [
            { k: "d90-1", text: "Roll out behind a feature flag, with a kill switch, a spend limit and alerts." },
            { k: "d90-2", text: "Hand over with a playbook and a training session, and name the owner." },
            { k: "d90-3", text: "Publish version 1 of the starter kit: the core, one task pack and the blueprint." },
            {
              k: "d90-4",
              text: "Start a second business unit with the starter kit, and compare the time to first pilot.",
            },
            { k: "d90-5", text: "Present the result and its numbers to the wider AI group." },
          ],
          gate: "**Gate 3.** The second business unit reaches a pilot faster than the first.",
        },
      ],
    },
  ],
};

const SECTION_10: GuideSection = {
  id: "questions",
  n: 10,
  title: "Questions for your first weeks",
  blocks: [
    {
      kind: "lines",
      lines: [
        "The answers to these questions change the plan, so ask them early.",
        "Tick a question when you have its answer.",
      ],
    },
    {
      kind: "checks",
      id: "q",
      unit: "answered",
      total: true,
      parts: [
        {
          title: "The role",
          items: [
            { k: "q-1", text: "How is my success measured at 6 and 12 months?" },
            { k: "q-2", text: "Who chooses the business units I work with, and how are requests ranked?" },
            { k: "q-3", text: "How long should one engagement last?" },
            { k: "q-4", text: "Who owns a feature after hand-over, and who answers when it fails at night?" },
            { k: "q-18", text: "When a unit uses my work, who owns the code afterwards: the unit or Corporate?" },
          ],
        },
        {
          title: "The team and the method",
          items: [
            { k: "q-5", text: "Who do I report to, and who else works on AI in Corporate? How do our roles divide?" },
            {
              k: "q-16",
              text: "Does Corporate have an AI Transformation Lead, as Vertus Group does? If so, how do we work together?",
            },
            { k: "q-6", text: "Which business units have done AI-DLC workshops, and what did they build?" },
            { k: "q-7", text: "Where do people share AI work across business units?" },
          ],
        },
        {
          title: "Tools and rules",
          items: [
            { k: "q-8", text: "Which model providers, clouds and regions are approved?" },
            {
              k: "q-9",
              text: "What data may go to a model, and what must stay in a given country or with the customer?",
            },
            {
              k: "q-10",
              text: "Which coding agents are licensed, and what are the rules for using them on a business unit's code?",
            },
            { k: "q-11", text: "Which review does a feature pass before it reaches customers?" },
            { k: "q-12", text: "Who pays for model usage: Corporate or the business unit?" },
          ],
        },
        {
          title: "The products",
          items: [
            {
              k: "q-13",
              text: "Which products run on the customer's own servers, and can those customers reach a cloud service?",
            },
            {
              k: "q-14",
              text: "Which business units already have AI features in production, and what did they learn?",
            },
            { k: "q-15", text: "Which products have a public API today?" },
            {
              k: "q-17",
              text: "Is my project a new Next.js application or an existing one, and which systems of the units does it reach?",
            },
          ],
        },
      ],
    },
  ],
};

const SECTION_11: GuideSection = {
  id: "kit",
  n: 11,
  title: "Four templates to copy",
  blocks: [
    { kind: "lines", lines: ["Copy these on your first day and adapt them to Jonas."] },
    {
      kind: "templates",
      items: [
        {
          id: "tpl-reuse",
          label: "Reuse sheet",
          text: "REUSE SHEET\nFill this in before you write code.\n\nTask, in one sentence:\nBusiness unit and product:\n\nCORE (the same for every task)\nWhat this task needs from the core:\nWhat the core does not offer yet:\n\nTASK PACK (belongs to this task)\nPrompt, what the model must do:\nOutput schema, the fields that come back:\nRules in code, the facts that code checks:\nLabelled cases, where they come from and how many:\n\nADAPTER (belongs to this unit)\nReads from:\nWrites to:\n\nSECOND TASK TEST\nA different task I checked this split against:\nDid the core need a change, and which one:\n\nHOW THE UNIT GETS IT\nShared package, template or blueprint, and why:\nWho owns the code afterwards",
        },
        {
          id: "tpl-brief",
          label: "Opportunity brief",
          text: "OPPORTUNITY BRIEF\n\nBusiness unit and product:\nWorkflow, in one sentence:\nWho does it today:\nHow often, per week:\nOther business units with the same workflow:\nTime per item today (the baseline number):\nWhat the AI would do (pattern 1 to 8):\nWhat the person still decides:\nData the feature needs, and where it lives:\nData that would go to a model provider:\nCost of a wrong answer:\nTarget number, and by when:\nOwner at the business unit:\nSmallest version we can test in two weeks",
        },
        {
          id: "tpl-launch",
          label: "Launch checklist",
          text: 'LAUNCH CHECKLIST\n\n[ ] Eval set built from real cases; result recorded with the prompt version\n[ ] Shadow mode run; agreement rate recorded\n[ ] Every failure path says "review by hand"\n[ ] Data sent to the model provider is written down; provider and region approved\n[ ] Customer opt-out exists\n[ ] Feature flag and kill switch tested\n[ ] Spend limit set; cost per task known\n[ ] Alerts on failure rate and cost; a named person receives them\n[ ] Run log keeps model, prompt version, tokens, cost, time and input\n[ ] Rollback step written and tried once\n[ ] Playbook written; owner named',
        },
        {
          id: "tpl-playbook",
          label: "Hand-over playbook",
          text: "PLAYBOOK\n\n1. What the feature does, in three sentences\n2. Diagram: where it sits in the product\n3. How to run it locally in mock mode\n4. How to change the prompt safely (eval first)\n5. How to change the model (one setting, eval first)\n6. The numbers to watch, and their normal range\n7. What to do when an alert fires\n8. How to turn it off\n9. Known limits and open questions\n10. Who to ask\n11. What belongs to the core, and what is yours to change",
        },
      ],
    },
  ],
};

const SECTION_12: GuideSection = {
  id: "glossary",
  n: 12,
  title: "Glossary",
  blocks: [
    { kind: "muted", text: "One name per thing. This page uses each term below with this meaning only." },
    {
      kind: "glossary",
      items: [
        { term: "Adapter", def: "The code that reads a case from one unit's product and writes the result back." },
        {
          term: "Agent",
          def: "A model that works in a loop: it asks for a tool, reads the result and chooses the next step.",
        },
        { term: "AI module", def: "The AI part of a feature: the core plus one task pack." },
        {
          term: "API layer",
          def: "Documented endpoints in front of existing code, which give new features a safe way in.",
        },
        {
          term: "Baseline number",
          def: "The measure of a workflow before the feature exists, such as minutes per invoice.",
        },
        {
          term: "Blueprint",
          def: "The spec, the rules file, the prompts and the labelled cases that let a coding agent rebuild a feature in another stack.",
        },
        {
          term: "Business unit",
          def: "One independent software company inside Jonas, with its own product, team and roadmap.",
        },
        {
          term: "Characterization test",
          def: "A test that records what existing code does today, so that you notice when a change alters it.",
        },
        { term: "Chunk", def: "One passage of a document, cut for retrieval." },
        { term: "Coding agent", def: "An agent that reads, writes and runs code under your review." },
        { term: "Core", def: "The code of an AI feature that is the same for every task and every unit." },
        { term: "Dead-letter queue", def: "The queue that holds jobs that kept failing, for a person to inspect." },
        { term: "Embedding", def: "A list of numbers that places a text near other texts with a similar meaning." },
        { term: "Eval", def: "A run of the feature on every case of the eval set, which counts the passes." },
        { term: "Eval set", def: "Real cases, each with its correct answer." },
        {
          term: "Existing product",
          def: 'A product that a business unit already sells and maintains. The job posting says "legacy" for the oldest ones.',
        },
        {
          term: "Façade",
          def: "The entry point in the strangler pattern, which sends each request to existing code or to new code.",
        },
        { term: "Feature flag", def: "A switch that turns a feature on for some users without a new release." },
        {
          term: "Harness",
          def: "The program around a model, which sends the task and the tool list and runs every tool.",
        },
        {
          term: "Hybrid search",
          def: "Keyword search and vector search on the same question, with the two result lists merged.",
        },
        { term: "Idempotency key", def: "One id per job, which lets a worker skip work that is already done." },
        { term: "Kill switch", def: "One setting that turns an AI feature off at once." },
        {
          term: "LLM judge",
          def: "A model that grades the output of another model, after its grades are checked against human labels.",
        },
        { term: "Model", def: "A large language model (LLM): the program that reads a prompt and writes a result." },
        {
          term: "Model Context Protocol",
          def: "An open standard that connects AI applications to tools and data. Its short name is MCP.",
        },
        { term: "Model provider", def: "The company or service that runs the model you call." },
        {
          term: "Opportunity brief",
          def: "One page that describes a workflow, its baseline number and the feature you propose.",
        },
        { term: "Pilot", def: "A test where a few users see the output of the feature in their real work." },
        { term: "Playbook", def: "The document that lets a business unit run and change the feature without you." },
        { term: "Portfolio", def: "One of the five groups of business units inside Jonas." },
        { term: "Prompt injection", def: "Text inside the data that tries to give the model new instructions." },
        { term: "Queue", def: "A waiting line for jobs, so that slow work does not block the screen." },
        { term: "Reranker", def: "A slower, more exact model that reorders the chunks found by hybrid search." },
        { term: "Retrieval", def: "Finding the passages that matter for a question and putting them in the prompt." },
        {
          term: "Rules file",
          def: "The file that tells a coding agent the conventions, the boundaries and the commands of a codebase. In Prequal Tracker it is `AGENTS.md`.",
        },
        {
          term: "Rules in code",
          def: "Checks written as normal code that run after the model. They can only make a result stricter.",
        },
        {
          term: "Run log",
          def: "The record of every run: model, prompt version, tokens, cost, time, input and outcome.",
        },
        { term: "Shadow mode", def: "Running the feature on live work while its output is stored but not shown." },
        {
          term: "Starter kit",
          def: "The core, one example task pack, the blueprint and the templates. It grows with each project.",
        },
        { term: "Structured output", def: "A model result in a fixed shape that code can validate." },
        {
          term: "Task pack",
          def: "Everything that belongs to one task: the prompt, the output schema, the rules in code and the labelled cases.",
        },
        { term: "Tool", def: "A function that a model may ask the harness to run." },
        { term: "Trace", def: "The record of one request: each model call and tool call, with its time and tokens." },
        { term: "Vertical market software", def: "Software made for one industry." },
        { term: "Worker", def: "The program that takes jobs from a queue and does the work." },
      ],
    },
  ],
};

const SECTION_13: GuideSection = {
  id: "sources",
  n: 13,
  title: "Sources",
  blocks: [
    {
      kind: "sources",
      groups: [
        {
          title: "The role and the company",
          items: [
            "[Senior Software Engineer, AI Integration & Modernization](https://freehire.me/jobs/senior-software-engineer-jonas-software-n4zhd4x5): a copy of your job posting. The original closed on November 20, 2026.",
            "[Prequal Tracker](https://github.com/Walid-dev/prequal-tracker): your repository",
            "Jonas Software: [Our Portfolio](https://jonassoftware.com/our-companies), the list of vertical markets and portfolios",
            "Jonas Software: [Real AI Solutions Begin with Workshops: AWS AI-DLC in Action](https://jonassoftware.com/aws-ai-dlc-in-action), May 28, 2026",
            "Jonas Software: [The AI Evolution in Vertical Market Software](https://jonassoftware.com/?p=20895), October 7, 2025",
            "Jonas Software: [Data Driven AI in Vertical Market Software](https://jonassoftware.com/?p=19785), June 26, 2025",
            "Aventis Advisors: [Jonas Software acquisitions profile](https://aventis-advisors.com/jonas-software-acquisitions/)",
            "Quartr: [Constellation Software investor update summary](https://quartr.com/events/constellation-software-csu-investor-update_33rGTkss)",
            "Constellation Software: [appointment of a Chief AI Officer](https://mfn.se/one/a/constellation-software/constellation-software-inc-announces-appointment-of-daan-dijkhuizen-as-chief-ai-officer-0bdce2e1), October 21, 2026",
            "Other Jonas job postings: [EWS Group, Senior AI-Native Software Engineer/Architect](https://freehire.me/jobs/senior-ai-native-software-engineer-architect-jonas-software-qnhvgvj7), posted December 7, 2026, and [Vertus Group, AI Transformation Lead](https://simplify.jobs/p/b1ffc3f6-b3b0-4676-9ba0-422e36559859/AI-Transformation-Lead), now closed",
          ],
        },
        {
          title: "The concepts",
          note: "Each concept card in section 8 links to the page used to check its definition.",
          items: [],
        },
      ],
    },
  ],
};

export const GUIDE: GuideSection[] = [
  SECTION_1,
  SECTION_2,
  SECTION_3,
  SECTION_4,
  SECTION_5,
  SECTION_6,
  SECTION_7,
  SECTION_8,
  SECTION_9,
  SECTION_10,
  SECTION_11,
  SECTION_12,
  SECTION_13,
];

// Plain text of the whole guide, for search and for the Ask helper: headings, then every sentence in
// source order. Inline marks are removed; template text stays exactly as written.
function stripInline(s: Inline): string {
  return s
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
}

function blockLines(block: Block): string[] {
  switch (block.kind) {
    case "p":
      return [stripInline(block.text)];
    case "lines":
      return block.lines.map(stripInline);
    case "like":
      return [stripInline(block.text)];
    case "muted":
      return [stripInline(block.text)];
    case "ul":
      return block.items.map((it) => `- ${stripInline(it)}`);
    case "ol":
      return block.items.map((it, i) => `${i + 1}. ${stripInline(it)}`);
    case "steps":
      return block.items.map((it, i) => `${i + 1}. ${stripInline(it.t)} ${stripInline(it.p)}`);
    case "ways":
      return block.items.flatMap((it) => [
        stripInline(it.t),
        ...it.rows.map((r) => `  ${stripInline(r.dt)}: ${stripInline(r.dd)}`),
      ]);
    case "levels":
      return block.items.map((it) => `${stripInline(it.t)}: ${stripInline(it.p)}`);
    case "versus": {
      const lines = [`${stripInline(block.head[0])} | ${stripInline(block.head[1])}`];
      for (const row of block.rows) {
        if (row.head) lines.push(stripInline(row.cells[0]));
        else lines.push(`${stripInline(row.cells[0])} | ${stripInline(row.cells[1])}`);
      }
      return lines;
    }
    case "stats":
      return block.items.map((it) => `${stripInline(it.num)} — ${stripInline(it.lbl)}`);
    case "fig":
      return [
        `Diagram: ${stripInline(block.fig.caption)}`,
        ...(block.fig.key?.map((k) => `${k.swatch}: ${stripInline(k.label)}`) ?? []),
      ];
    case "figrow":
      return [
        `Diagram: ${stripInline(block.fig.caption)}`,
        ...(block.fig.key?.map((k) => `${k.swatch}: ${stripInline(k.label)}`) ?? []),
        ...block.side.flatMap(blockLines),
      ];
    case "pairs":
      return block.items.flatMap((it) => [
        stripInline(it.t),
        `  ${stripInline(it.p)}`,
        ...(it.why ? [`  Why: ${stripInline(it.why)}`] : []),
      ]);
    case "ideas":
      return block.items.flatMap((it) => [
        `${it.n}. ${stripInline(it.title)} (${stripInline(it.tagText ?? it.tag)})`,
        ...it.rows.map((r) => `  ${stripInline(r.t)}: ${stripInline(r.p)}`),
      ]);
    case "verts":
      return block.items.flatMap((it) => [
        `${stripInline(it.t)}: ${stripInline(it.list)}`,
        ...(it.care ? [`  ${stripInline(it.care)}`] : []),
      ]);
    case "when":
      return block.items.map((it) => `${stripInline(it.t)}: ${stripInline(it.p)}`);
    case "aside":
      return [...(block.label ? [stripInline(block.label)] : []), ...block.blocks.flatMap(blockLines)];
    case "kb":
      return [stripInline(block.label), ...block.blocks.flatMap(blockLines)];
    case "srcnote":
      return [stripInline(block.text)];
    case "details":
      return [
        stripInline(block.summary),
        ...(block.note ? [stripInline(block.note)] : []),
        ...block.blocks.flatMap(blockLines),
      ];
    case "h3":
      return [`### ${stripInline(block.text)}`];
    case "checks":
      return block.parts.flatMap((part) => [
        ...(part.title ? [`### ${stripInline(part.title)}`] : []),
        ...part.items.map((it) => `- [ ] ${stripInline(it.text)}`),
        ...(part.gate ? [stripInline(part.gate)] : []),
      ]);
    case "templates":
      return block.items.map((it) => `${stripInline(it.label)}\n${it.text}`);
    case "glossary":
      return block.items.map((it) => `${stripInline(it.term)}: ${stripInline(it.def)}`);
    case "sources":
      return block.groups.flatMap((g) => [
        ...(g.title ? [`### ${stripInline(g.title)}`] : []),
        ...(g.note ? [stripInline(g.note)] : []),
        ...g.items.map((it) => `- ${stripInline(it)}`),
      ]);
  }
}

export function guideText(): string {
  const parts: string[] = [
    GUIDE_HEAD.title,
    stripInline(GUIDE_HEAD.lede),
    ...GUIDE_HEAD.chips.map(stripInline),
    stripInline(GUIDE_HEAD.provenance),
  ];
  for (const section of GUIDE) {
    parts.push(`## ${section.n} ${stripInline(section.title)}`);
    for (const block of section.blocks) parts.push(...blockLines(block));
    if (section.id === "concepts") {
      for (const label of GUIDE_CONCEPTS.index) parts.push(stripInline(label.label));
      for (const card of GUIDE_CONCEPTS.cards) {
        parts.push(`## ${card.n} ${stripInline(card.title)}`);
        for (const block of card.blocks) parts.push(...blockLines(block));
      }
    }
  }
  return parts.join("\n");
}
