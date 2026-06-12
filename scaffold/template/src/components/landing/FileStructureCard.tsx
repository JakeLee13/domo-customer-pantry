import type { ReactNode } from 'react';

interface Row {
  prefix: string;
  name: string;
  tag?: string;
  blurb: ReactNode;
}

interface Section {
  heading: string;
  sub: string;
  rows: Row[];
}

// Source of truth: pantry/scaffold/app/template/
// Keep `src/App.tsx` as an exact substring — App.test.tsx asserts on it.
// Grouped into 4 sections so a new FDE can see what to focus on without
// scrolling a 30-row tree.
const SECTIONS: Section[] = [
  {
    heading: 'Agent context',
    sub: 'the two files Claude Code reads first — keep current, don’t let them drift',
    rows: [
      {
        prefix: '',
        name: 'CLAUDE.md',
        tag: 'keep current',
        blurb: 'project posture: stack, invariants, what to read on cold pickup',
      },
      {
        prefix: '',
        name: '.claude/CLAUDE.md',
        blurb: 'engagement-specific overlay — quirks that only apply to this project',
      },
      {
        prefix: '',
        name: 'context/',
        blurb: 'engagement brief + instance survey + datasets cheatsheet (excluded from bundle)',
      },
    ],
  },
  {
    heading: 'Source — what ships',
    sub: 'everything Vite bundles into dist/',
    rows: [
      { prefix: '', name: 'src/', blurb: 'app code' },
      { prefix: '├── ', name: 'main.tsx', blurb: 'React entry; mounts Redux + QueryClientProvider' },
      { prefix: '├── ', name: 'src/App.tsx', tag: 'wipe later', blurb: 'this welcome page — replace with your feature 1' },
      { prefix: '├── ', name: 'components/landing/', blurb: 'these cards (delete with App.tsx)' },
      { prefix: '├── ', name: 'components/snacks/', blurb: 'copy-and-tweak reference UI (chatbot, smart-link, …)' },
      { prefix: '├── ', name: 'components/ui/', blurb: 'shadcn primitives' },
      { prefix: '├── ', name: 'lib/api-proxy.ts', blurb: 'single Code Engine shim for Product API calls' },
      { prefix: '├── ', name: 'lib/query-client.ts', blurb: 'TanStack Query config' },
      { prefix: '├── ', name: 'reducers/', blurb: 'Redux Toolkit store — add slices here' },
      { prefix: '└── ', name: 'styles/globals.css', blurb: 'Tailwind layers + pantry design tokens' },
      {
        prefix: '',
        name: 'public/manifest.json',
        tag: 'load-bearing',
        blurb: (
          <>
            Domo app metadata; <code className="font-mono text-neutral-700">id</code> +{' '}
            <code className="font-mono text-neutral-700">proxyId</code> auto-seeded on first publish
          </>
        ),
      },
    ],
  },
  {
    heading: 'Build + dev',
    sub: 'don’t edit unless you know what you’re doing — the scaffold ships these tuned',
    rows: [
      {
        prefix: '',
        name: 'vite.config.ts',
        blurb: (
          <>
            <code className="font-mono text-neutral-700">base: &apos;./&apos;</code> + vendor chunks +{' '}
            <code className="font-mono text-neutral-700">process.env</code> shim for iframe
          </>
        ),
      },
      {
        prefix: '',
        name: 'setupProxy.js',
        blurb: (
          <>
            dev-only ryuu-proxy middleware; needs{' '}
            <code className="font-mono text-neutral-700">domo auth login</code>
          </>
        ),
      },
      { prefix: '', name: 'tsconfig.json', blurb: 'TS strict + 6 extra flags' },
      { prefix: '', name: 'eslint.config.mjs', blurb: 'flat config; no-restricted-imports locks the stack' },
      { prefix: '', name: 'scripts/publish.sh', blurb: 'pnpm publish:domo wrapper — finds Go CLI, syncs design id back' },
    ],
  },
  {
    heading: 'Deploy + side-surfaces',
    sub: 'CI + the two folders that exist for engagements but don’t enter the iframe bundle',
    rows: [
      { prefix: '', name: '.github/workflows/ci.yml', blurb: 'push to main → gates + auto-deploy via DomoApps action' },
      {
        prefix: '',
        name: 'code-engine/',
        blurb: 'apiProxy + webFetch source; upload to Domo CE UI (not bundled)',
      },
      {
        prefix: '',
        name: 'notebooks/',
        blurb: 'Python on Domo Automation (not bundled)',
      },
      {
        prefix: '',
        name: 'agent-docs/',
        blurb: 'design notes, decisions, research (not bundled)',
      },
    ],
  },
];

const TAG_STYLES: Record<string, string> = {
  'keep current': 'bg-blue-50 text-blue-800 ring-blue-200',
  'wipe later': 'bg-amber-50 text-amber-800 ring-amber-200',
  'load-bearing': 'bg-purple-50 text-purple-800 ring-purple-200',
};

export function FileStructureCard() {
  return (
    <section className="rounded-lg border border-neutral-200 bg-white p-6">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-semibold text-neutral-900">This project’s file structure</h3>
        <p className="text-[11px] uppercase tracking-wide text-neutral-400">scope 02 · the app</p>
      </div>
      <p className="mt-1 text-xs text-neutral-500">
        Four sections — read top to bottom on cold pickup. Most edits live in{' '}
        <span className="font-semibold text-neutral-700">Source</span>; the others ship pre-tuned.
      </p>

      <div className="mt-5 space-y-5">
        {SECTIONS.map(({ heading, sub, rows }) => (
          <div key={heading} className="rounded-md border border-neutral-100 bg-neutral-50 p-4">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-neutral-700">
                {heading}
              </h4>
              <p className="text-[11px] text-neutral-500">{sub}</p>
            </div>
            <div className="grid grid-cols-[minmax(220px,auto)_1fr] gap-x-6 gap-y-1.5">
              {rows.map(({ prefix, name, tag, blurb }, i) => (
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
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
