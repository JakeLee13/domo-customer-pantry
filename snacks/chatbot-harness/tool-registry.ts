/**
 * Tool registry — a flat Map<name, ToolEntry>.
 *
 * Tools register themselves at module load time by calling register().
 * The runner calls listDefinitions() to build the tools array for each
 * AI request, and getEntry() to dispatch tool calls.
 *
 * ## Adding a tool
 *
 * 1. Create tools/my-tool.ts:
 *
 *    import { register } from '../tool-registry';
 *    import type { ToolDefinition } from '../types';
 *
 *    const definition: ToolDefinition = {
 *      name: 'my_tool',
 *      description: 'What it does and when to call it.',
 *      parameters: {
 *        type: 'object',
 *        properties: {
 *          query: { type: 'string', description: 'The SQL query to run.' },
 *        },
 *        required: ['query'],
 *      },
 *    };
 *
 *    register({ definition, handler: async ({ query }) => {
 *      // ... return a string the model sees as the tool result
 *    }});
 *
 * 2. Import the file from tools/index.ts (side-effect import triggers register).
 *
 * Handler convention: return errors as strings rather than throwing.
 * A returned "ERROR: column not found" lets the model self-correct.
 * An unhandled throw marks the trace as 'error' and returns the same string —
 * but the model loses the chance to self-correct on the first attempt.
 */

import type { ToolDefinition, ToolEntry } from './types';

const registry = new Map<string, ToolEntry>();

export function register(entry: ToolEntry): void {
  registry.set(entry.definition.name, entry);
}

export function getEntry(name: string): ToolEntry | undefined {
  return registry.get(name);
}

export function listDefinitions(): ToolDefinition[] {
  return Array.from(registry.values()).map((e) => e.definition);
}

/** For testing: clear all registered tools. */
export function clearRegistry(): void {
  registry.clear();
}
