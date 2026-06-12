// EXPLAINER: this is the pantry scaffold landing page. The note cards below
// orient you to the file structure + tech stack; the SnacksGrid renders live
// snacks copied into src/components/snacks/ — copy-and-tweak reference UI for
// the patterns you'll reach for first. Wipe this file when you ship your
// first feature; the snacks stay.

import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Sparkles } from 'lucide-react';
import Domo from 'ryuu.js';

import manifest from '../public/manifest.json';
import { NoteCards } from './components/landing/NoteCards';
import { SnacksGrid } from './components/landing/SnacksGrid';
import { CurrentUserChip, useCurrentUser } from './components/snacks/user-info';
import { cn } from './lib/utils';

interface ManifestShape {
  id?: string;
  name?: string;
}

const typedManifest = manifest as ManifestShape;
const APP_NAME = '{{project_name}}';

type DotStatus = 'live' | 'pending' | 'fail';

function Dot({ status }: { status: DotStatus }) {
  return (
    <span
      className={cn(
        'inline-block h-1.5 w-1.5 shrink-0 rounded-full',
        status === 'live' && 'bg-green-500',
        status === 'pending' && 'animate-pulse bg-amber-500',
        status === 'fail' && 'bg-red-500',
      )}
    />
  );
}

export function App() {
  const { data: user } = useCurrentUser();

  const { isError: ceError, isLoading: ceLoading } = useQuery({
    queryKey: ['ce-probe'],
    queryFn: async () =>
      Domo.codeEngine<unknown>('apiProxy', {
        method: 'GET',
        path: '/api/content/v1/cards?limit=1',
      }),
    retry: false,
  });

  const manifestSeeded = Boolean(typedManifest.id);
  const manifestStatus: DotStatus = manifestSeeded ? 'live' : 'pending';
  const ceStatus: DotStatus = ceLoading ? 'pending' : ceError ? 'fail' : 'live';

  return (
    <div className="flex min-h-screen flex-col bg-neutral-50 text-neutral-900 antialiased">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-neutral-200 bg-white px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-neutral-900 text-white">
            <Sparkles className="h-3.5 w-3.5" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-neutral-900">{APP_NAME}</span>
        </div>
        <div className="flex items-center gap-3">
          <CurrentUserChip />
          <span className="mx-1 h-4 w-px bg-neutral-200" aria-hidden />
          <div className="hidden items-center gap-3 text-xs text-neutral-500 sm:flex">
            <span className="flex items-center gap-1.5">
              <Dot status="live" />
              <span>ryuu</span>
            </span>
            <span className="flex items-center gap-1.5">
              <Dot status={manifestStatus} />
              <span>manifest</span>
            </span>
            <span className="flex items-center gap-1.5">
              <Dot status={ceStatus} />
              <span>apiProxy</span>
            </span>
          </div>
        </div>
      </header>

      <section className="border-b border-neutral-200 bg-white px-6 py-12">
        <div className="mx-auto max-w-5xl">
          <div className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-neutral-500">
            <span>{user?.firstName ? `Welcome, ${user.firstName}` : 'Welcome'}</span>
          </div>
          <h1 className="max-w-3xl text-3xl font-bold tracking-tight text-neutral-900 sm:text-4xl">
            You&apos;re live in Domo. Here&apos;s what just happened.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-neutral-500">
            A React app is running in your Domo instance, connected to your data, with Claude Code
            wired to your platform. The note cards below explain what was set up and what you can
            build next. The snacks underneath are copy-and-tweak UI components.
          </p>
        </div>
      </section>

      <NoteCards />

      <section className="flex-1 border-b border-neutral-200 bg-white px-6 py-12">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-xl font-semibold tracking-tight text-neutral-900">Snacks</h2>
          <p className="mt-1 text-sm text-neutral-500">
            Copy-and-tweak reference UI for the patterns you&apos;ll reach for first.
          </p>
          <div className="mt-6">
            <SnacksGrid />
          </div>
        </div>
      </section>

      <footer className="border-t border-neutral-200 bg-white px-6 py-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between text-xs text-neutral-500">
          <span>
            <code className="font-mono text-neutral-900">src/App.tsx</code> · wipe when you build
            feature 1
          </span>
          <a
            href="https://github.com/jakelee13/domo-customer-pantry/tree/main/snacks"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 text-neutral-500 transition-colors duration-150 hover:text-neutral-900"
          >
            snacks/
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </footer>
    </div>
  );
}
