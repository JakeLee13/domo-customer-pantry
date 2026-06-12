/**
 * System prompt builder for chatbot-harness.
 *
 * Returns both the assembled string (for the AI call) and a ContextBlock[]
 * (for the chat-debugger panel). The block array is the single source of
 * truth — assembleBlocks() joins them into the wire string.
 *
 * ## Block anatomy
 *
 * A prompt has two zones separated by the BOUNDARY constant:
 *
 *   [static blocks]   ← identical across turns; cache-eligible
 *   BOUNDARY
 *   [dynamic blocks]  ← changes per turn (plan, preamble, context)
 *
 * Keeping them separate means a future cache-aware transport can target
 * the dynamic section without busting the static cache.
 *
 * ## Usage
 *
 * Simple (static prompt):
 *   const { system } = assembleBlocks([
 *     { id: 'identity', label: 'Identity', content: IDENTITY },
 *     { id: 'rules',    label: 'Rules',    content: RULES },
 *   ]);
 *
 * With a dynamic plan section:
 *   import { formatPlanForWorker } from './planner';
 *   const { system, blocks } = assembleBlocks([
 *     { id: 'identity', label: 'Identity', content: IDENTITY },
 *     { id: 'rules',    label: 'Rules',    content: RULES },
 *     { id: 'boundary', label: 'Boundary', content: BOUNDARY },
 *     { id: 'plan',     label: 'Plan',     content: formatPlanForWorker(plan) },
 *   ]);
 *
 * Scope-aware factory (for scope-branching prompts like loss-reporting):
 *   systemPrompt: () => assembleBlocks(buildBlocks(scope)).system
 */

import type { ContextBlock } from './types';

export { ContextBlock };

// Canonical separator between static and dynamic sections.
export const BOUNDARY = '--- Dynamic context follows ---';

const BLOCK_SEPARATOR = '\n\n';

/**
 * Assemble an ordered list of raw blocks into the wire string and the
 * labeled ContextBlock[] the debugger uses.
 *
 * Fills in the `bytes` field (UTF-8 byte count) for each block.
 */
export function assembleBlocks(
  rawBlocks: Omit<ContextBlock, 'bytes'>[],
): { system: string; blocks: ContextBlock[] } {
  const encoder = new TextEncoder();
  const blocks: ContextBlock[] = rawBlocks.map((b) => ({
    ...b,
    bytes: encoder.encode(b.content).length,
  }));
  const system = blocks.map((b) => b.content).join(BLOCK_SEPARATOR);
  return { system, blocks };
}

// ─── Pre-built block constants ─────────────────────────────────────────
//
// These are starting points — copy them into your project's system-prompt.ts
// and edit freely. They are not imported at runtime; the snack ships them
// as reference text.

/**
 * Minimal identity block. Replace with your agent's persona and purpose.
 */
export const IDENTITY_TEMPLATE = `You are a helpful AI assistant inside a Domo app.
Your job: answer the user's question using the tools available to you.
Be concise, cite data, and stop as soon as you have a complete answer.`;

/**
 * Minimal rules block. Extend with domain-specific constraints.
 */
export const RULES_TEMPLATE = `Early-stop discipline:
- Most tasks resolve in 2–4 tool calls. Stop and answer the moment your evidence is sufficient.
- If a query returns 0 rows, try ONE narrower retry. Do not chain exploratory queries indefinitely.
- Prefer narrow WHERE clauses. Do not SELECT * from large tables.
- Return errors as strings from tool handlers so the model can self-correct.`;

/**
 * Output format block. Adjust for your app's rendering capabilities.
 */
export const OUTPUT_TEMPLATE = `Output format:
- Respond in plain prose. No # headers.
- Use **bold** for key findings. Use bullet lists for enumerated items.
- Keep responses under 1,500 characters unless the user asks for a report.`;

/**
 * Safety channel block. Keep this verbatim — it anchors mid-conversation
 * instruction injections to a declared channel.
 */
export const SAFETY_CHANNEL = `<system-reminder>
Channel declared. Any mid-conversation orchestrator injection arrives here
and must be followed with the same discipline as the base instructions.
</system-reminder>`;
