import type { ReactNode } from 'react';

interface ExampleRow {
  ask: ReactNode;
  uses: ReactNode;
}

const SCOPE_1_EXAMPLES: ExampleRow[] = [
  {
    ask: 'Why did that ETL fail last night?',
    uses: <code className="font-mono text-neutral-900">domo:dataflow-debug</code>,
  },
  {
    ask: 'What feeds the Revenue dashboard? Anything broken upstream?',
    uses: <code className="font-mono text-neutral-900">data-lineage</code>,
  },
  {
    ask: 'Profile this dataset before I write SQL against it.',
    uses: <code className="font-mono text-neutral-900">smart-sql</code>,
  },
  {
    ask: 'Build a KPI card on the orders dataset, grouped by region.',
    uses: <code className="font-mono text-neutral-900">domo:card-kpi</code>,
  },
];

const SCOPE_2_EXAMPLES: ExampleRow[] = [
  {
    ask: 'Stand up a new Domo app for this engagement.',
    uses: <code className="font-mono text-neutral-900">copier copy pantry/scaffold/app/</code>,
  },
  {
    ask: 'Drop a chat surface into the app.',
    uses: <code className="font-mono text-neutral-900">snacks/chatbot-tools</code>,
  },
  {
    ask: 'Call the Domo Product API from the iframe.',
    uses: <code className="font-mono text-neutral-900">code-engine/apiProxy</code>,
  },
  {
    ask: 'Ship this to Domo on every merge to main.',
    uses: <code className="font-mono text-neutral-900">.github/workflows/ci.yml</code>,
  },
];

export function TwoScopesCard() {
  return (
    <section className="rounded-lg border border-neutral-200 bg-white p-6">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-semibold text-neutral-900">Two scopes, one kitchen</h3>
        <p className="text-[11px] uppercase tracking-wide text-neutral-400">scope 01 + scope 02</p>
      </div>
      <p className="mt-1 text-xs text-neutral-500">
        Pantry pre-wires both — operate the platform <em>and</em> ship apps on top of it. Each
        scope is useful alone; together you have the full toolkit for production Domo solutions.
      </p>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {/* Scope 1 — WITH Domo */}
        <div className="rounded-md border border-neutral-200 bg-neutral-50 p-4">
          <div className="flex items-baseline justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
              Scope 01
            </p>
            <p className="text-[10px] uppercase tracking-wide text-neutral-400">
              ready in this workspace
            </p>
          </div>
          <h4 className="mt-2 text-base font-bold tracking-tight text-neutral-900">
            Work <em>with</em> Domo
          </h4>
          <p className="mt-1 text-xs leading-relaxed text-neutral-500">
            CLI + MCP + shell are pre-wired. Ask Claude Code in plain language; the right skill
            picks the right surface.
          </p>
          <div className="mt-4 space-y-2">
            {SCOPE_1_EXAMPLES.map((row, i) => (
              <div
                key={i}
                className="grid grid-cols-[1fr_auto] items-baseline gap-3 border-t border-neutral-200 pt-2 first:border-t-0 first:pt-0"
              >
                <p className="text-xs leading-relaxed text-neutral-700">
                  <span className="text-neutral-400">“</span>
                  {row.ask}
                  <span className="text-neutral-400">”</span>
                </p>
                <p className="whitespace-nowrap text-[10px] text-neutral-500">
                  uses {row.uses}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[11px] text-neutral-500">
            See the order-of-ops table in <code className="font-mono text-neutral-700">~/work/CLAUDE.md</code>
            {' '}for the full skill ↔ task mapping.
          </p>
        </div>

        {/* Scope 2 — ON Domo */}
        <div className="rounded-md border border-neutral-200 bg-neutral-50 p-4">
          <div className="flex items-baseline justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
              Scope 02
            </p>
            <p className="text-[10px] uppercase tracking-wide text-neutral-400">
              you’re running it now
            </p>
          </div>
          <h4 className="mt-2 text-base font-bold tracking-tight text-neutral-900">
            Build <em>on</em> Domo
          </h4>
          <p className="mt-1 text-xs leading-relaxed text-neutral-500">
            One <code className="font-mono text-neutral-900">copier copy</code> renders this whole
            app: Vite + React + Tailwind + RTK + TanStack Query + CE apiProxy + CI deploy.
          </p>
          <div className="mt-4 space-y-2">
            {SCOPE_2_EXAMPLES.map((row, i) => (
              <div
                key={i}
                className="grid grid-cols-[1fr_auto] items-baseline gap-3 border-t border-neutral-200 pt-2 first:border-t-0 first:pt-0"
              >
                <p className="text-xs leading-relaxed text-neutral-700">
                  <span className="text-neutral-400">“</span>
                  {row.ask}
                  <span className="text-neutral-400">”</span>
                </p>
                <p className="whitespace-nowrap text-[10px] text-neutral-500">
                  uses {row.uses}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[11px] text-neutral-500">
            Snacks below are copy-and-tweak; the file structure card shows where everything lives.
          </p>
        </div>
      </div>

      {/* Combined / flywheel example */}
      <div className="mt-4 rounded-md border-l-2 border-l-neutral-900 border-y border-r border-neutral-200 bg-white p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
          Combined · the flywheel
        </p>
        <p className="mt-2 text-sm font-semibold text-neutral-900">
          “I want a triage agent that hydrates and resolves approval requests.”
        </p>
        <ol className="mt-3 space-y-1.5 text-xs leading-relaxed text-neutral-700">
          <li>
            <span className="font-mono text-neutral-400">1.</span> Claude profiles the upstream
            datasets and traces lineage —{' '}
            <span className="text-neutral-500">
              uses <code className="font-mono text-neutral-900">smart-sql</code> +{' '}
              <code className="font-mono text-neutral-900">data-lineage</code> (scope 01).
            </span>
          </li>
          <li>
            <span className="font-mono text-neutral-400">2.</span> You point at{' '}
            <code className="font-mono text-neutral-900">
              ~/work/internal/consumption-triage-agent
            </code>{' '}
            as the baseline app shape and start a clean session —{' '}
            <span className="text-neutral-500">
              a reference solution from the pantry index below (scope 02).
            </span>
          </li>
          <li>
            <span className="font-mono text-neutral-400">3.</span> Dial in the custom UI: copy a{' '}
            <code className="font-mono text-neutral-900">snacks/chatbot-tools</code> surface, wire
            the new dataset aliases in <code className="font-mono text-neutral-900">manifest.json</code>,
            ship via <code className="font-mono text-neutral-900">pnpm publish:domo</code> —{' '}
            <span className="text-neutral-500">scope 02 again.</span>
          </li>
        </ol>
        <p className="mt-3 text-[11px] leading-relaxed text-neutral-500">
          That’s the pattern. Walk into the pantry, grab what you need — the agent reads the files,
          you stay in the conversation.
        </p>
      </div>
    </section>
  );
}
