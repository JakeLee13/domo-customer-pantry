// `searchKnowledgeBase` — the built-in retrieval tool. Hybrid search
// (semantic ⊕ keyword) against a Domo Recall index, called by the model
// when it decides it needs context to answer.
//
// ─── WHY a tool, not deterministic pre-fetch ───────────────────────────
//
// Two reasons:
//
//   1. The model decides whether to search. "Hi" doesn't need RAG. "Did
//      Trey push back on pricing in May?" does. Pre-fetching every turn
//      wastes a Recall call on chit-chat.
//
//   2. The model writes the search query. Users ask "what about pricing"
//      — the model can issue `searchKnowledgeBase("Trey CTO pricing
//      pushback May")` which embeds far better than the original turn.
//      This pattern routinely lifts recall@5 by 10–20%.
//
// ─── WHY hybrid search ─────────────────────────────────────────────────
//
// Embeddings map "pricing" and "cost" close together but sometimes
// underweight exact-term anchors ("SOC-2 compliance", "renewal date").
// Keyword overlap catches those. Reciprocal Rank Fusion (RRF) combines the
// two rankings without needing them on the same scale — it just rewards
// items that appear in both rankings.

import { hybridSearch } from '../recall';
import type {
  KeywordableNode,
  RetrievalHandler,
  Source,
  ToolDefinition,
} from '../types';

export interface SearchKnowledgeBaseConfig {
  indexId: string;
  /** Default top-K returned to the model. The model can override per call. */
  defaultTopK?: number;
  /** Hard cap on topK to bound payload size + cost. */
  maxTopK?: number;
  filter?: Record<string, string>;
  namespace?: string;
  overFetch?: number;
  keywordCorpus?: () => KeywordableNode[];
  recallPrefix?: '/domo/recall/v1' | '/api/recall/v1';
  /**
   * Override the LLM-facing description. The default frames it generically;
   * customize when your index has a specific shape (e.g. "deal interactions"
   * vs. "product documentation").
   */
  description?: string;
}

const DEFAULT_DESCRIPTION = [
  'Search the knowledge base for chunks relevant to a query.',
  'Use this tool when the user asks about specific content, historical events,',
  'people, topics, or anything that may live in the corpus beyond your context.',
  'Do NOT use this for chit-chat or questions answerable from your general knowledge.',
  'Be specific in your `query` — include people, topics, timeframes, or entities when relevant.',
].join(' ');

/**
 * Build a `searchKnowledgeBase` tool bound to a specific Recall index.
 * Returns both the LLM-facing definition and the handler that runs the
 * hybrid search and formats the result.
 */
export function createSearchKnowledgeBaseTool(config: SearchKnowledgeBaseConfig): {
  definition: ToolDefinition;
  handler: RetrievalHandler;
} {
  const defaultTopK = config.defaultTopK ?? 5;
  const maxTopK = config.maxTopK ?? 10;

  const definition: ToolDefinition = {
    name: 'searchKnowledgeBase',
    description: config.description ?? DEFAULT_DESCRIPTION,
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description:
            'Natural-language search query. Be specific — include people, topics, timeframes when relevant.',
        },
        topK: {
          type: 'number',
          description: `Max chunks to return. Default ${defaultTopK.toString()}, capped at ${maxTopK.toString()}.`,
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
  };

  const handler: RetrievalHandler = async (input) => {
    const query = typeof input.query === 'string' ? input.query.trim() : '';
    if (!query) {
      return { text: 'Error: `query` is required and must be a non-empty string.', sources: [] };
    }
    const rawTopK = typeof input.topK === 'number' && input.topK > 0 ? input.topK : defaultTopK;
    const topK = Math.min(rawTopK, maxTopK);

    const keywordCorpus = config.keywordCorpus?.();

    let sources: Source[];
    try {
      sources = await hybridSearch({
        indexId: config.indexId,
        query,
        topK: topK,
        finalTopK: topK,
        ...(config.overFetch ? { overFetch: config.overFetch } : {}),
        ...(config.filter ? { filter: config.filter } : {}),
        ...(config.namespace ? { namespace: config.namespace } : {}),
        ...(keywordCorpus ? { keywordCorpus } : {}),
        ...(config.recallPrefix ? { prefix: config.recallPrefix } : {}),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        text: `Search failed: ${msg}. Try rephrasing the query or proceed without retrieval.`,
        sources: [],
      };
    }

    if (sources.length === 0) {
      return {
        text: `No matches found for "${query}". Tell the user the knowledge base doesn't cover this.`,
        sources: [],
      };
    }

    return { text: formatForModel(query, sources), sources };
  };

  return { definition, handler };
}

/**
 * Format the retrieved chunks as a numbered block the model is told to cite.
 * The header instruction is what gets the model to actually emit `[N]`
 * citations inline — without it, models routinely paraphrase the chunks
 * without attribution.
 */
function formatForModel(query: string, sources: Source[]): string {
  const header = [
    `=== SEARCH RESULTS for "${query}" (${sources.length.toString()} chunks) ===`,
    'Use these to answer the user. Cite chunks inline as [N] where N matches the bracketed',
    "number below. If they don't answer the question, say so plainly — do not invent.",
  ].join(' ');

  const body = sources
    .map((s) => {
      const meta = s.properties ? ` · ${formatMetaPreview(s.properties)}` : '';
      const semantic = s.semanticScore !== undefined ? ` sem=${s.semanticScore.toFixed(3)}` : '';
      const keyword = s.keywordScore !== undefined ? ` kw=${s.keywordScore.toFixed(2)}` : '';
      return `[${s.citation.toString()}] (fused=${s.score.toFixed(3)}${semantic}${keyword}${meta})\n${s.content}`;
    })
    .join('\n\n');

  return `${header}\n\n${body}`;
}

function formatMetaPreview(properties: Record<string, string>): string {
  return Object.entries(properties)
    .filter(([, v]) => v !== '' && v != null)
    .slice(0, 4)
    .map(([k, v]) => `${k}=${v}`)
    .join(', ');
}
