interface StepRow {
  label: string;
  detail: string;
  code?: string;
}

interface NextRow {
  ask: string;
  how: string;
}

const WHAT_WE_DID: StepRow[] = [
  {
    label: 'Authenticated Claude Code to Domo',
    detail: 'Dev token in .env → 5 MCP servers live in this session',
    code: 'DOMO_TOKEN + DOMO_INSTANCE → .mcp.json',
  },
  {
    label: 'Scaffolded a React app',
    detail: 'Vite + React 18 + Tailwind + TypeScript, pre-wired to your instance',
    code: 'copier copy pantry/scaffold/app/',
  },
  {
    label: 'Published to Domo',
    detail: 'Ran the gate chain (typecheck → lint → test → build) then pushed to your instance',
    code: 'pnpm publish:domo',
  },
  {
    label: 'Created a live card',
    detail: 'Design instantiated on your default page — this is what you\'re looking at right now',
    code: 'POST /api/apps/v1/instances/.../cards',
  },
];

const WHAT_IS_NEXT: NextRow[] = [
  {
    ask: '"Search my Domo instance for datasets related to revenue"',
    how: 'Claude uses the SearchTool MCP — no curl needed',
  },
  {
    ask: '"Query the orders dataset and show me the top 10 customers by spend"',
    how: 'Claude writes SQL and runs it via DomoSqlQueryTool MCP',
  },
  {
    ask: '"Build a KPI card on the sales dataset grouped by region"',
    how: 'Claude creates the card via App Studio MCP tools',
  },
  {
    ask: '"Add a chatbot to this app that can answer questions about my data"',
    how: 'Claude copies the chatbot-tools snack into src/ and wires it',
  },
  {
    ask: '"Build me a dashboard that shows pipeline coverage by rep"',
    how: 'Claude scaffolds new components, queries your datasets, ships an update',
  },
];

export function WhatYouBuiltCard() {
  return (
    <section className="rounded-lg border border-neutral-200 bg-white p-6">
      <h3 className="text-sm font-semibold text-neutral-900">What just happened</h3>
      <p className="mt-1 text-xs text-neutral-500">
        Four steps got you from zero to a live Domo app. Each one is repeatable.
      </p>

      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {/* What we did */}
        <div className="rounded-md border border-neutral-200 bg-neutral-50 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
            What was set up
          </p>
          <div className="mt-3 space-y-3">
            {WHAT_WE_DID.map((row, i) => (
              <div key={i} className="border-t border-neutral-200 pt-3 first:border-t-0 first:pt-0">
                <p className="text-xs font-medium text-neutral-900">{row.label}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-neutral-500">{row.detail}</p>
                {row.code && (
                  <code className="mt-1 block font-mono text-[10px] text-neutral-600">
                    {row.code}
                  </code>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* What's next */}
        <div className="rounded-md border border-neutral-200 bg-neutral-50 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
            What to ask Claude Code next
          </p>
          <div className="mt-3 space-y-3">
            {WHAT_IS_NEXT.map((row, i) => (
              <div key={i} className="border-t border-neutral-200 pt-3 first:border-t-0 first:pt-0">
                <p className="text-xs text-neutral-700">
                  <span className="text-neutral-400">"</span>
                  {row.ask}
                  <span className="text-neutral-400">"</span>
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-neutral-500">→ {row.how}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* The key insight */}
      <div className="mt-4 rounded-md border-l-2 border-l-neutral-900 border-y border-r border-neutral-200 bg-white p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
          How it works
        </p>
        <p className="mt-2 text-sm font-semibold text-neutral-900">
          Claude Code can see and operate your Domo instance — in plain language.
        </p>
        <p className="mt-2 text-xs leading-relaxed text-neutral-700">
          The 5 MCP servers wired in your workspace connect Claude directly to your Domo APIs. It
          can search datasets, run SQL, build cards, manage dataflows, and deploy app updates —
          all from a conversation. The app you&apos;re looking at right now is the starting point:
          swap out <code className="font-mono text-neutral-900">src/App.tsx</code> and tell Claude
          what to build.
        </p>
      </div>
    </section>
  );
}
