import { ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';

interface Solution {
  name: string;
  shape: string;
  description: string;
  stack: string;
  href?: string;
  clonePath: string;
}

// Curated subset of pantry/solutions/README.md — most reusable shapes for an FDE
// starting a new engagement. Source of truth for full list: that README.
const SOLUTIONS: Solution[] = [
  {
    name: 'RevRadar Expand',
    shape: 'React app + AppDB + Code Engine + notebook companion',
    description:
      'AE/CSM/SE account-intelligence app: Kanban portfolio, deep-dive modal with consumption + signals + expansion AI, Notes/Plays with @-mention notifications.',
    stack: 'Vite + React 18 + TS strict + Tailwind 4',
    href: 'https://github.com/domo-domosapiens/rev-radar-expand',
    clonePath: '~/work/internal/rev-radar-expand',
  },
  {
    name: 'RevRadio',
    shape: 'React app + Gong embed + Domo AI + nightly notebook',
    description:
      'Gong call review against the STC rubric: 9-category scoring form, KPI dashboards, in-review AI Call Coach, overnight AI Reviewer pipeline.',
    stack: 'Vite + React 18 + TS strict + Tailwind 4',
    href: 'https://github.com/domo-domosapiens/rev-radio',
    clonePath: '~/work/internal/rev-radio',
  },
  {
    name: 'RevRoutine',
    shape: 'React app + AppDB-only (8 collections)',
    description:
      'Enablement hub: knowledge-base with PDF/Word/MD upload + TF-IDF search, RFP auto-draft, learning-module editor, AI Co-Pilot grounded in KB content.',
    stack: 'Vite + React 18 + TS strict + Tailwind 4',
    href: 'https://github.com/domo-domosapiens/rev-routine',
    clonePath: '~/work/internal/rev-routine',
  },
  {
    name: 'Toolshed',
    shape: 'Agentic harness — executor loop + tool registry',
    description:
      'The canonical harness reference: multi-tool chat over Domo, with skills loaded from pantry/skills/. The template every customer harness engagement forks from.',
    stack: 'TS, migrating to unified scaffold',
    href: 'https://github.com/domo-domosapiens/toolshed',
    clonePath: '~/work/internal/toolshed',
  },
  {
    name: 'Monster Jam Jumbotron',
    shape: 'React app + AppDB with ~2s propagation, IIFE bundle',
    description:
      'Live in-arena scoring app for Monster Jam events: three linked views (scoring monitor, operator preview, jumbotron display) over shared AppDB collections. Production at feldinc.domo.com.',
    stack: 'Vite 6 + React + TS strict + Tailwind, IIFE',
    href: 'https://github.com/domo-domosapiens/feld-monster-jam-jumbotron',
    clonePath: '~/work/customers/feld-entertainment/monster-jam-jumbotron-app',
  },
  {
    name: 'Executive Dashboard (Ocean Partners)',
    shape: 'React app, datasets-only, live read-only, IIFE bundle',
    description:
      'Three linked views over five joined Domo datasets for a commodities-trading desk: periodic-table metals grid, contracts with per-contract drill, counterparty risk.',
    stack: 'Vite 6 + React 18 + TS strict + Tailwind 3, IIFE',
    href: 'https://github.com/domo-domosapiens/oceanpartners-executive-dashboard',
    clonePath: '~/work/customers/ocean-partners/executive-dashboard',
  },
];

interface Prompt {
  intent: ReactNode;
  ask: string;
}

const PROMPTS: Prompt[] = [
  {
    intent: 'Start fresh on a similar shape',
    ask: '“I want to build a project like RevRadar Expand — read its CLAUDE.md and src/, then scaffold a new one named <slug>.”',
  },
  {
    intent: 'Pull one component into this project',
    ask: '“Bring in the Kanban portfolio component from RevRadar Expand into src/components/, with our own data wiring.”',
  },
  {
    intent: 'Adopt a pattern, not the code',
    ask: '“RevRadio runs a nightly AI scoring pipeline. Set up the same pattern for our calls dataset.”',
  },
];

export function SolutionsIndexCard() {
  return (
    <section className="rounded-lg border border-neutral-200 bg-white p-6">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-semibold text-neutral-900">Solutions index</h3>
        <a
          href="https://github.com/domo-domosapiens/pantry/tree/main/solutions"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-[11px] text-neutral-500 hover:text-neutral-900"
        >
          full index <ExternalLink className="h-3 w-3" />
        </a>
      </div>
      <p className="mt-1 text-xs text-neutral-500">
        Production reference apps you can copy as a baseline, lift components from, or just borrow
        a pattern from. <em>Walk into the pantry — grab what you need.</em>
      </p>

      {/* md+: 4-col table */}
      <div className="mt-5 hidden gap-x-5 gap-y-3 md:grid md:grid-cols-[minmax(170px,auto)_minmax(200px,1.2fr)_minmax(220px,1.5fr)_minmax(160px,auto)]">
        <div className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500">
          Project
        </div>
        <div className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500">
          Shape
        </div>
        <div className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500">
          What it does
        </div>
        <div className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500">
          Stack · clone path
        </div>
        {SOLUTIONS.map((s) => (
          <div key={s.name} className="contents">
            <div className="border-t border-neutral-100 pt-3 text-xs font-medium text-neutral-900">
              {s.href ? (
                <a
                  href={s.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-neutral-600"
                >
                  {s.name}
                  <ExternalLink className="h-2.5 w-2.5 text-neutral-400" />
                </a>
              ) : (
                s.name
              )}
            </div>
            <div className="border-t border-neutral-100 pt-3 text-xs leading-relaxed text-neutral-700">
              {s.shape}
            </div>
            <div className="border-t border-neutral-100 pt-3 text-xs leading-relaxed text-neutral-500">
              {s.description}
            </div>
            <div className="border-t border-neutral-100 pt-3 text-[11px] text-neutral-700">
              <div>{s.stack}</div>
              <code className="mt-1 block font-mono text-[10px] text-neutral-500">
                {s.clonePath}
              </code>
            </div>
          </div>
        ))}
      </div>

      {/* <md: stacked */}
      <div className="mt-5 space-y-3 md:hidden">
        {SOLUTIONS.map((s) => (
          <div key={s.name} className="rounded-md border border-neutral-100 bg-neutral-50 p-3">
            <div className="text-xs font-medium text-neutral-900">
              {s.href ? (
                <a
                  href={s.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-neutral-600"
                >
                  {s.name}
                  <ExternalLink className="h-2.5 w-2.5 text-neutral-400" />
                </a>
              ) : (
                s.name
              )}
            </div>
            <div className="mt-1 text-[11px] text-neutral-700">{s.shape}</div>
            <div className="mt-1.5 text-[11px] leading-relaxed text-neutral-500">
              {s.description}
            </div>
            <div className="mt-2 text-[10px] text-neutral-500">
              {s.stack} ·{' '}
              <code className="font-mono text-neutral-500">{s.clonePath}</code>
            </div>
          </div>
        ))}
      </div>

      {/* prompt patterns */}
      <div className="mt-6 rounded-md border-l-2 border-l-neutral-900 border-y border-r border-neutral-200 bg-white p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
          How to ask
        </p>
        <p className="mt-2 text-xs leading-relaxed text-neutral-700">
          You don’t need to grep the solutions yourself. The agent reads the files and pulls what
          you ask for — three common shapes:
        </p>
        <div className="mt-3 space-y-2.5">
          {PROMPTS.map((p, i) => (
            <div
              key={i}
              className="grid grid-cols-1 gap-1 border-t border-neutral-100 pt-2.5 first:border-t-0 first:pt-0 sm:grid-cols-[minmax(180px,auto)_1fr] sm:gap-3"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                {p.intent}
              </p>
              <p className="text-xs leading-relaxed text-neutral-700">{p.ask}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
