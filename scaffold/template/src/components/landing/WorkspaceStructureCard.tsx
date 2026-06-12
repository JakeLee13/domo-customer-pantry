import type { ReactNode } from 'react';

interface Row {
  prefix: string;
  name: string;
  tag?: string;
  blurb: ReactNode;
}

// Walks `~/domo-workspace/` as it exists post-setup. Collapsed folders show a
// representative file or two so the user can see the shape without scrolling forever.
const ROWS: Row[] = [
  {
    prefix: '',
    name: '~/domo-workspace/',
    blurb: <span>your workspace root — never a git repo; each app under apps/ has its own</span>,
  },
  {
    prefix: '├── ',
    name: '.env',
    tag: 'edit',
    blurb: (
      <>
        <code className="font-mono text-neutral-700">DOMO_INSTANCE</code> +{' '}
        <code className="font-mono text-neutral-700">DOMO_TOKEN</code> — auth for shell + MCP
      </>
    ),
  },
  {
    prefix: ‘├── ‘,
    name: ‘CLAUDE.md’,
    tag: ‘keep current’,
    blurb: ‘workspace posture — MCP endpoints, shell auth, invariants, what Claude reads first’,
  },
  {
    prefix: ‘├── ‘,
    name: ‘.mcp.json’,
    tag: ‘gitignored’,
    blurb: ‘5 Domo MCP servers — auto-generated from .env via scripts/setup-mcp.sh’,
  },
  {
    prefix: ‘├── ‘,
    name: ‘.claude/’,
    blurb: ‘Claude Code workspace config’,
  },
  {
    prefix: ‘│   ├── ‘,
    name: ‘settings.json’,
    blurb: ‘permission allowlist — read-only auto-allow, mutations prompt’,
  },
  {
    prefix: ‘│   └── ‘,
    name: ‘skills/’,
    blurb: ‘symlinked to pantry/skills + domo-vibe-rules — auto-load every session’,
  },
  { prefix: ‘’, name: ‘’, blurb: ‘’ },
  {
    prefix: ‘├── ‘,
    name: ‘pantry/’,
    tag: ‘library’,
    blurb: ‘scaffold, snacks, skills — the starting materials for every app’,
  },
  { prefix: ‘│   ├── ‘, name: ‘scaffold/’, blurb: ‘the app shape you just ran — Vite + React + Tailwind + TS’ },
  { prefix: ‘│   ├── ‘, name: ‘snacks/’, blurb: ‘drop-in Domo-wired React components (chatbot, user-info, …)’ },
  { prefix: ‘│   └── ‘, name: ‘skills/’, blurb: ‘agent recipes (smart-sql, data-lineage, sharing, …)’ },
  { prefix: ‘’, name: ‘’, blurb: ‘’ },
  {
    prefix: ‘└── ‘,
    name: ‘apps/’,
    blurb: ‘your Domo apps live here — each has its own git repo’,
  },
  { prefix: ‘    └── ‘, name: ‘starter-demo/’, blurb: ‘this app — wipe App.tsx when you build feature 1’ },
];

const TAG_STYLES: Record<string, string> = {
  edit: 'bg-amber-50 text-amber-800 ring-amber-200',
  'keep current': 'bg-blue-50 text-blue-800 ring-blue-200',
  library: 'bg-neutral-100 text-neutral-700 ring-neutral-200',
  gitignored: 'bg-neutral-100 text-neutral-500 ring-neutral-200',
};

export function WorkspaceStructureCard() {
  return (
    <section className="rounded-lg border border-neutral-200 bg-white p-6">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-semibold text-neutral-900">Your workspace at ~/domo-workspace/</h3>
        <p className="text-[11px] uppercase tracking-wide text-neutral-400">workspace setup</p>
      </div>
      <p className="mt-1 text-xs text-neutral-500">
        What the setup script laid down. Folders show representative children — full contents live on disk.
      </p>

      <div className="mt-5 grid grid-cols-[minmax(220px,auto)_1fr] gap-x-6 gap-y-1.5">
        {ROWS.map(({ prefix, name, tag, blurb }, i) => {
          if (!name) {
            return (
              <div key={`spacer-${i}`} className="contents" aria-hidden="true">
                <div className="h-2" />
                <div className="h-2" />
              </div>
            );
          }
          return (
            <div key={`${prefix}${name}-${i}`} className="contents">
              <code className="flex items-baseline gap-2 whitespace-pre font-mono text-xs text-neutral-900">
                <span>
                  <span className="text-neutral-400">{prefix}</span>
                  {name}
                </span>
                {tag && (
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide ring-1 ring-inset ${TAG_STYLES[tag] ?? ''}`}
                  >
                    {tag}
                  </span>
                )}
              </code>
              <div className="text-xs leading-relaxed text-neutral-500">{blurb}</div>
            </div>
          );
        })}
      </div>

      <div className="mt-5 rounded-md bg-neutral-50 p-3 text-[11px] leading-relaxed text-neutral-600">
        <span className="font-semibold text-neutral-900">Two files matter most.</span>{‘ ‘}
        <code className="font-mono text-neutral-900">~/domo-workspace/CLAUDE.md</code> tells the agent
        how to operate your Domo instance — MCP servers, shell auth, invariants. Each app also has its own{‘ ‘}
        <code className="font-mono text-neutral-900">CLAUDE.md</code> at the app root (next card).
        Keep both current: they are what the agent reads on every cold pickup.
      </div>
    </section>
  );
}
