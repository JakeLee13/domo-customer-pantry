/**
 * Judge phase — lightweight verification that runs after every worker response.
 *
 * Two layers:
 *   1. Heuristic checks (always-on, no AI call) — catches the three symptoms
 *      of silent failure: tool errors, suspiciously short answers, empty results.
 *   2. Plan-completion check (only when a plan was produced) — diffs the tools
 *      the worker actually called against the critical tools in each plan step.
 *
 * The judge never makes an AI call itself. When rework is needed, buildReworkPrompt()
 * produces a USER message that gets injected back into the conversation thread —
 * the worker sees its own prior response alongside the correction instructions.
 * This is cheaper and more coherent than a separate "review" call.
 *
 * Cost when heuristics pass: three string checks + one Set diff. Near zero.
 */

import type { JudgmentResult, RunPlan } from './types';

// Tools whose absence from a planned step is worth flagging. Read-only
// tools are omitted — the plan may skip them if the model had the data
// from a prior round.
const CRITICAL_WRITE_TOOLS = new Set([
  'create_card',
  'create_app_studio_app',
  'create_native_dataflow',
  'update_page_layout',
  'add_card_to_page',
  'share_access',
  'share_dataset',
]);

/**
 * Evaluate the worker's final response.
 *
 * @param finalText    - The text portion of the worker's last response.
 * @param toolsCalled  - All tool names invoked across the worker's rounds.
 * @param plan         - The plan from the planner phase, if one was produced.
 * @param hasToolErrors - True if any tool returned an ERROR: prefix result.
 */
export function evaluateResponse(
  finalText: string,
  toolsCalled: string[],
  plan: RunPlan | null,
  hasToolErrors: boolean,
): JudgmentResult {
  const issues: string[] = [];
  const corrections: string[] = [];

  // Strip rendered artifacts before length check so charts/tables don't
  // mask a substantively empty prose response.
  const textOnly = finalText
    .replace(/```chart\n[\s\S]*?```/g, '')
    .replace(/```html\n[\s\S]*?```/g, '')
    .replace(/\|[^\n]+\|/g, '')
    .trim();

  // ── Layer 1: Heuristic checks ──────────────────────────────────────

  if (hasToolErrors) {
    issues.push('One or more tools returned errors');
    corrections.push('Review tool errors and retry with corrected inputs');
  }

  if (textOnly.length < 20) {
    issues.push('Response is suspiciously short (<20 chars of prose)');
    corrections.push("Provide a more complete answer addressing the user's question");
  }

  if (/no data|no results|empty|0 rows/i.test(textOnly)) {
    issues.push('Response indicates empty results');
    corrections.push(
      'Run SELECT DISTINCT on any filtered columns to discover actual values, then re-query with correct filters',
    );
  }

  // ── Layer 2: Plan-completion check ─────────────────────────────────

  if (plan && plan.steps.length > 0) {
    const calledSet = new Set(toolsCalled);

    for (const step of plan.steps) {
      const missingCritical = step.tools.filter(
        (t) => CRITICAL_WRITE_TOOLS.has(t) && !calledSet.has(t),
      );
      if (missingCritical.length > 0) {
        issues.push(
          `Plan step ${step.step} ("${step.description}") not completed — missing: ${missingCritical.join(', ')}`,
        );
        corrections.push(`Execute ${missingCritical.join(', ')} to complete step ${step.step}`);
      }
    }
  }

  const needsRework = issues.length > 0 && corrections.length > 0;

  return { passed: issues.length === 0, issues, corrections, needsRework };
}

/**
 * Build the rework USER message injected into the conversation when the
 * judge finds issues. The worker receives its prior output alongside
 * these corrections and has up to REWORK_ROUNDS additional tool rounds.
 */
export function buildReworkPrompt(judgment: JudgmentResult): string {
  const lines = [
    'VERIFICATION CHECK: Your response has been reviewed and needs corrections.',
    '',
    '**Issues found:**',
  ];

  for (const issue of judgment.issues) lines.push(`- ${issue}`);

  lines.push('', '**Required corrections:**');
  for (const correction of judgment.corrections) lines.push(`- ${correction}`);

  lines.push(
    '',
    'Address these issues. You have up to 2 additional tool rounds to correct your answer.',
  );

  return lines.join('\n');
}
