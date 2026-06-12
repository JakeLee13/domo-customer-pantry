import { ArrowUpRight } from 'lucide-react';
import Domo from 'ryuu.js';

import { Chatbot } from '../snacks/chatbot-basic';
import {
  Chatbot as ChatbotWithTools,
  QUERY_DATASET_TOOL,
  queryDatasetHandler,
  type ToolDefinition,
  type ToolHandler,
} from '../snacks/chatbot-tools';
import { SmartLink } from '../snacks/smart-link';
import { CurrentUserChip } from '../snacks/user-info';
import { DemoDatasetRefreshBanner } from './DemoDatasetRefreshBanner';

const CHATBOT_SYSTEM_PROMPT =
  "You're showcasing Pantry to a new teammate. Be concise and helpful. Respond in markdown when it helps (lists, code, links). If asked, the chatbot snack lives at pantry/snacks/chatbot-basic/.";

const CHATBOT_GREETING = "Hi, I'm your friendly AI assistant. Ask me anything";

// ── chatbot-tools showcase ────────────────────────────────────────────
//
// Wires two tools, illustrating the two patterns the snack documents:
//
//   1. `current_user` — iframe path, zero-config. Works out of the box
//      on every Domo instance because /domo/users/v1/currentUser is
//      always available to an authenticated iframe.
//
//   2. `query_dataset` — iframe + manifest-mapped SQL. The snack's
//      shipped tool, which expects a `data` alias in manifest.datasetsMapping.
//      The fresh scaffold ships with an empty datasetsMapping (every
//      engagement picks its own datasets), so the first time you ask
//      the bot to query, the tool fires, hits "/sql/v1/data" → 404,
//      and returns an error string. The model relays the error — which
//      is the intended onboarding moment: it teaches you the wiring
//      step. Wire your dataset in public/manifest.json and re-publish
//      to make it work.
//
// We DON'T ship `send_email` in the showcase — it requires a CE function
// to be deployed AND wired per-card, which is too much for a landing
// page. The snack's README has the full instructions.

const CURRENT_USER_TOOL: ToolDefinition = {
  name: 'current_user',
  description:
    'Returns the display name + email of the user currently viewing the app. Use this when the user asks "who am I" or when you need to personalize a response.',
  parameters: { type: 'object', properties: {}, required: [] },
};

const currentUserHandler: ToolHandler = async () => {
  try {
    const u = await Domo.get<{ displayName: string; emailAddress: string }>(
      '/domo/users/v1/currentUser',
    );
    return JSON.stringify({ name: u.displayName, email: u.emailAddress });
  } catch (err) {
    return `Error fetching current user: ${err instanceof Error ? err.message : String(err)}`;
  }
};

const CHATBOT_TOOLS_SYSTEM_PROMPT = `You're showcasing pantry's chatbot-tools snack. You have two tools wired:

1. \`current_user\` — returns who is currently viewing the app. Zero-config; works on any Domo instance.

2. \`query_dataset\` — runs SQL against a manifest-mapped dataset alias called \`data\`. The fresh scaffold ships with an EMPTY \`datasetsMapping\` in public/manifest.json, so this tool will error until the teammate wires a dataset binding. When the tool returns "Error running SQL against data: HTTP 404…" or similar, that's not a bug — it's the expected behavior. EXPLAIN it: tell them they need to add an entry to \`public/manifest.json\`'s \`datasetsMapping\` (alias \`data\`, their dataset UUID, plus a \`fields\` array), then republish. Point them at \`pantry/snacks/chatbot-tools/README.md\` for the worked example.

Be concise. Respond in markdown when it helps. The snack lives at pantry/snacks/chatbot-tools/.`;

const CHATBOT_TOOLS_GREETING =
  "Hi, I'm your friendly AI assistant. Ask me anything.\n\nI also have access to tool-calling. Try testing it by asking *who am I* to see the `current_user` tool in action. Or wire up some data and ask questions about it to see the `sql_query` tool.";

function SnackFrame({
  name,
  children,
  bodyClassName,
  className,
}: {
  name: string;
  children: React.ReactNode;
  bodyClassName?: string;
  className?: string;
}) {
  return (
    <article
      className={`flex flex-col rounded-md border border-neutral-200 bg-white p-4 ${className ?? ''}`}
    >
      <div className="font-mono text-[11px] text-neutral-500">{name}</div>
      <div className={`mt-2 ${bodyClassName ?? 'flex flex-1 items-center justify-center'}`}>
        {children}
      </div>
    </article>
  );
}

export function SnacksGrid() {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SnackFrame
          name="snacks/chatbot-basic"
          bodyClassName="mt-2 h-[320px] overflow-hidden"
          className="lg:col-span-7"
        >
          <Chatbot
            systemPrompt={CHATBOT_SYSTEM_PROMPT}
            greeting={CHATBOT_GREETING}
            className="h-full"
          />
        </SnackFrame>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-5 lg:grid-cols-1 xl:grid-cols-1">
          <SnackFrame name="snacks/smart-link">
            <SmartLink
              href="https://github.com/domo-domosapiens/pantry/tree/main/snacks/smart-link"
              className="inline-flex items-center gap-1.5 rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white no-underline transition-colors duration-150 hover:bg-neutral-800 hover:no-underline"
            >
              <span>Open snack source</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </SmartLink>
          </SnackFrame>

          <SnackFrame name="snacks/user-info">
            <CurrentUserChip />
          </SnackFrame>

          <SnackFrame name="snacks/dataset-refresh-banner">
            <DemoDatasetRefreshBanner className="w-full" />
          </SnackFrame>
        </div>
      </div>

      <SnackFrame
        name="snacks/chatbot-tools"
        bodyClassName="mt-2 h-[360px] overflow-hidden"
      >
        <ChatbotWithTools
          systemPrompt={CHATBOT_TOOLS_SYSTEM_PROMPT}
          greeting={CHATBOT_TOOLS_GREETING}
          tools={[CURRENT_USER_TOOL, QUERY_DATASET_TOOL]}
          toolHandlers={% raw %}{{
            current_user: currentUserHandler,
            query_dataset: queryDatasetHandler,
          }}{% endraw %}
          className="h-full"
        />
      </SnackFrame>
    </div>
  );
}
