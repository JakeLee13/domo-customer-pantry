/**
 * Planner phase — an optional single AI call (no tool access) that produces
 * a structured RunPlan before the worker loop starts.
 *
 * The plan is advisory, not a script. The worker injects it as an
 * EXECUTION PLAN section in its system prompt and can deviate when evidence
 * demands it. The main benefits:
 *   - Dynamic round budget: runner uses 2× estimatedRounds instead of a
 *     flat default, right-sizing the loop for the task at hand.
 *   - Judge integration: evaluateResponse() checks critical plan steps were
 *     completed, catching "worker ran out of rounds mid-task" failures.
 *
 * Skip logic: needsPlanning() gates on message length + keyword complexity.
 * Simple queries ("what's revenue by region?") skip the planner with zero
 * added latency. Use the planning option in UseHarnessOptions to override.
 */

import Domo from 'ryuu.js';

import { AI_MODEL } from './runner';
import { listDefinitions } from './tool-registry';
import type { RunPlan } from './types';

// Keywords that indicate multi-step tasks benefiting from a plan.
const COMPLEX_KEYWORDS =
  /\b(build|create|analyze|compare|research|report|dashboard|app|dataflow|etl|pipeline|multiple|several|all|each|investigate|audit|summarize)\b/i;

/**
 * Heuristic: should this message go through the planner?
 *
 * Returns false for short, single-entity queries with no complex keywords —
 * those are straight lines that don't need a roadmap. Returns true for
 * anything that looks like a multi-step task.
 */
export function needsPlanning(message: string): boolean {
  const wordCount = message.trim().split(/\s+/).length;
  if (wordCount < 15 && !COMPLEX_KEYWORDS.test(message)) return false;
  return true;
}

/**
 * Run the planner phase. Makes one AI call with no tools.
 *
 * Returns a RunPlan on success, or null on failure (bad JSON, empty response,
 * network error). The caller should always handle null gracefully — the worker
 * runs fine without a plan, just with a flat round budget.
 */
export async function plan(
  userMessage: string,
  systemPrompt: string,
  signal?: AbortSignal,
): Promise<RunPlan | null> {
  const tools = listDefinitions();

  const toolCatalog =
    tools.length > 0
      ? `\n\nAvailable tools:\n${tools.map((t) => `- ${t.name}: ${t.description}`).join('\n')}`
      : '';

  const plannerPrompt = buildPlannerPrompt(userMessage, toolCatalog);

  try {
    const res = await Domo.post<{ content: { type: string; text?: string }[] }>(
      '/domo/ai/v1/messages/tools',
      {
        model: AI_MODEL,
        system: [{ type: 'TEXT', text: systemPrompt }],
        input: [{ role: 'USER', content: [{ type: 'TEXT', text: plannerPrompt }] }],
        // No tools — planner reasons only, does not act.
      },
      signal ? { signal } : undefined,
    );

    const text = res.content.find((b) => b.type === 'TEXT')?.text ?? '';
    return parsePlan(text);
  } catch {
    // Planning failure is always non-fatal — fall through to unplanned execution.
    return null;
  }
}

/**
 * Format a plan for injection into the worker's system prompt.
 * The worker sees it as an advisory EXECUTION PLAN section.
 */
export function formatPlanForWorker(p: RunPlan): string {
  const lines = [
    '--- EXECUTION PLAN (advisory — deviate when evidence demands it) ---',
    `Blueprint: ${p.blueprint}`,
    '',
  ];

  for (const step of p.steps) {
    const toolHint = step.tools.length > 0 ? ` [${step.tools.join(', ')}]` : '';
    lines.push(`Step ${step.step}: ${step.description}${toolHint}`);
  }

  if (p.notes) lines.push('', `Notes: ${p.notes}`);
  lines.push('--- End of plan ---');

  return lines.join('\n');
}

// ─── Planner prompt ────────────────────────────────────────────────────

function buildPlannerPrompt(userMessage: string, toolCatalog: string): string {
  return `You are a planning agent. Your job is to produce a concise execution plan for the following user request, given the tools available.${toolCatalog}

User request:
"${userMessage}"

Produce a JSON plan with this exact shape:
\`\`\`json
{
  "blueprint": "<short name for this type of task>",
  "steps": [
    { "step": 1, "description": "<what to do>", "tools": ["<tool_name>"] },
    { "step": 2, "description": "<what to do>", "tools": ["<tool_name>", "<tool_name>"] }
  ],
  "estimatedRounds": <integer, total AI calls expected>,
  "notes": "<optional: key constraints or gotchas>"
}
\`\`\`

Rules:
- Steps should be high-level phases, not individual tool calls (2–6 steps is typical).
- estimatedRounds is your honest estimate of how many model turns the worker will need.
- Only include tools that exist in the catalog above.
- Respond with ONLY the JSON block — no prose before or after.`;
}

// ─── Plan parsing ──────────────────────────────────────────────────────

function parsePlan(text: string): RunPlan | null {
  // Extract from ```json ... ``` fence first, then try raw JSON.
  const fenced = /```json\s*([\s\S]*?)```/.exec(text);
  const raw = fenced ? fenced[1] : /(\{[\s\S]*\})/.exec(text)?.[1];

  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<RunPlan>;

    if (
      typeof parsed.blueprint !== 'string' ||
      !Array.isArray(parsed.steps) ||
      parsed.steps.length === 0 ||
      typeof parsed.estimatedRounds !== 'number'
    ) {
      return null;
    }

    return {
      blueprint: parsed.blueprint,
      steps: parsed.steps.map((s, i) => ({
        step: typeof s.step === 'number' ? s.step : i + 1,
        description: typeof s.description === 'string' ? s.description : '',
        tools: Array.isArray(s.tools) ? (s.tools as string[]) : [],
      })),
      estimatedRounds: parsed.estimatedRounds,
      ...(typeof parsed.notes === 'string' ? { notes: parsed.notes } : {}),
    };
  } catch {
    return null;
  }
}
