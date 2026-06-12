// Recall (Domo Vector DB) HTTP client + hybrid-search helpers.
//
// Two responsibilities:
//
//   1. Probe `/domo/recall/v1` first, fall back to `/api/recall/v1`. Some
//      Domo instances proxy `/domo/` to `/api/`, some don't — depends on
//      iframe / instance config. Probe runs once per session and is cached.
//
//   2. Run hybrid search = semantic (Recall) ⊕ keyword (overlap), fused via
//      Reciprocal Rank Fusion (RRF). Default mode over-fetches from Recall
//      and re-ranks in-memory — no external corpus required. Callers with a
//      separate keyword corpus (e.g. rev-radar's Redux timeline) can pass it
//      in for true hybrid against that array.

import Domo from 'ryuu.js';

import type {
  KeywordableNode,
  RecallMatch,
  RecallQueryPayload,
  RecallQueryResponse,
  Source,
} from './types';

type RecallPrefix = '/domo/recall/v1' | '/api/recall/v1';

let cachedPrefix: RecallPrefix | null = null;
let probePromise: Promise<RecallPrefix> | null = null;

async function probePrefix(): Promise<RecallPrefix> {
  try {
    await Domo.get('/domo/recall/v1/indexes');
    return '/domo/recall/v1';
  } catch {
    return '/api/recall/v1';
  }
}

async function resolvePrefix(override?: RecallPrefix): Promise<RecallPrefix> {
  if (override) return override;
  if (cachedPrefix) return cachedPrefix;
  probePromise ??= probePrefix();
  cachedPrefix = await probePromise;
  return cachedPrefix;
}

// ─── Pure semantic query ───────────────────────────────────────────────

export interface QueryRecallArgs {
  indexId: string;
  query: string;
  topK: number;
  filter?: Record<string, string>;
  namespace?: string;
  prefix?: RecallPrefix;
}

/**
 * Single Recall query. Returns raw matches (no fusion, no renumbering).
 * Use `hybridSearch` for the production retrieval path.
 */
export async function queryRecall(args: QueryRecallArgs): Promise<RecallMatch[]> {
  const prefix = await resolvePrefix(args.prefix);

  const payload: RecallQueryPayload = {
    input: args.query,
    topK: args.topK,
    includeMetadata: true,
    ...(args.filter && Object.keys(args.filter).length > 0 ? { filter: args.filter } : {}),
    ...(args.namespace ? { namespace: args.namespace } : {}),
  };

  const res = await Domo.post<RecallQueryResponse>(
    `${prefix}/indexes/${args.indexId}/query`,
    payload,
  );
  if (res.error) throw new Error(res.error);
  return res.matches ?? [];
}

// ─── Hybrid search ─────────────────────────────────────────────────────

export interface HybridSearchArgs extends QueryRecallArgs {
  /** Final result count after fusion. */
  finalTopK: number;
  /**
   * Over-fetch multiplier for the semantic side. Recall returns
   * `topK * overFetch`, we re-rank, return top `finalTopK`. Default 3.
   */
  overFetch?: number;
  /**
   * Optional in-memory corpus for keyword scoring. When omitted, keyword
   * scoring runs against the over-fetched Recall result set — still useful
   * to surface exact-term matches the embedding model under-weighted, but
   * limited to chunks Recall already returned.
   */
  keywordCorpus?: KeywordableNode[];
}

/**
 * Hybrid retrieval: Recall semantic search + keyword overlap, fused via RRF.
 *
 * Why hybrid? Embedding models map "pricing" and "cost" close together but
 * sometimes miss exact-term anchored intent ("Trey specifically asked about
 * SOC-2") — keyword overlap catches those. RRF combines ranks (not scores),
 * which sidesteps the "semantic and keyword score on different scales"
 * problem cleanly.
 *
 * Returns the top `finalTopK` chunks numbered with `citation` (1-based) so
 * the same array drives both the prompt and the UI pill.
 */
export async function hybridSearch(args: HybridSearchArgs): Promise<Source[]> {
  const overFetch = args.overFetch ?? 3;
  const semanticTopK = Math.max(args.finalTopK * overFetch, args.finalTopK);

  // Run semantic + keyword (if corpus given) in parallel.
  const semanticPromise = queryRecall({
    indexId: args.indexId,
    query: args.query,
    topK: semanticTopK,
    ...(args.filter ? { filter: args.filter } : {}),
    ...(args.namespace ? { namespace: args.namespace } : {}),
    ...(args.prefix ? { prefix: args.prefix } : {}),
  });

  const [semanticMatches] = await Promise.all([semanticPromise]);

  // Keyword side: use the supplied corpus if given, otherwise re-rank the
  // semantic over-fetch by keyword overlap with the query.
  const keywordCorpus: KeywordableNode[] =
    args.keywordCorpus ??
    semanticMatches.map((m) => ({
      id: m.node.id,
      content: m.node.content,
      ...(m.node.properties ? { properties: m.node.properties } : {}),
    }));

  const keywordMatches = keywordSearch(args.query, keywordCorpus, semanticTopK);

  return fuseResults(semanticMatches, keywordMatches, args.finalTopK);
}

// ─── Keyword scoring ───────────────────────────────────────────────────

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'about', 'into',
  'they', 'have', 'been', 'were', 'what', 'when', 'where', 'which',
  'their', 'some', 'also', 'will', 'would', 'could', 'should',
]);

function extractKeywords(query: string): string[] {
  return query
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

interface KeywordHit {
  id: string;
  content: string;
  properties?: Record<string, string>;
  /** Fraction of query keywords matched, 0–1. */
  score: number;
}

function keywordSearch(
  query: string,
  corpus: KeywordableNode[],
  topK: number,
): KeywordHit[] {
  const keywords = extractKeywords(query);
  if (keywords.length === 0) return [];

  const scored: KeywordHit[] = [];
  for (const node of corpus) {
    const lower = node.content.toLowerCase();
    let hits = 0;
    for (const kw of keywords) {
      if (lower.includes(kw)) hits++;
    }
    if (hits > 0) {
      scored.push({
        id: node.id,
        content: node.content,
        ...(node.properties ? { properties: node.properties } : {}),
        score: hits / keywords.length,
      });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

// ─── Reciprocal Rank Fusion ────────────────────────────────────────────

/**
 * RRF score for a single item: `1 / (K + rank)`, where K is a smoothing
 * constant (60 is the published default; not magic but well-validated).
 * Final score = sum across rankers. Items that appear in both rankings
 * naturally outscore items in only one.
 */
const RRF_K = 60;

function fuseResults(
  semantic: RecallMatch[],
  keyword: KeywordHit[],
  topK: number,
): Source[] {
  interface Entry {
    id: string;
    content: string;
    properties?: Record<string, string>;
    fusionScore: number;
    semanticScore?: number;
    keywordScore?: number;
  }

  const byId = new Map<string, Entry>();

  semantic.forEach((m, rank) => {
    const id = m.node.id;
    const entry = byId.get(id);
    const rrf = 1 / (RRF_K + rank + 1);
    if (entry) {
      entry.fusionScore += rrf;
      entry.semanticScore = m.score;
    } else {
      byId.set(id, {
        id,
        content: m.node.content,
        ...(m.node.properties ? { properties: m.node.properties } : {}),
        fusionScore: rrf,
        semanticScore: m.score,
      });
    }
  });

  keyword.forEach((k, rank) => {
    const entry = byId.get(k.id);
    const rrf = 1 / (RRF_K + rank + 1);
    if (entry) {
      entry.fusionScore += rrf;
      entry.keywordScore = k.score;
    } else {
      byId.set(k.id, {
        id: k.id,
        content: k.content,
        ...(k.properties ? { properties: k.properties } : {}),
        fusionScore: rrf,
        keywordScore: k.score,
      });
    }
  });

  const merged = Array.from(byId.values());
  merged.sort((a, b) => b.fusionScore - a.fusionScore);

  return merged.slice(0, topK).map((e, i) => ({
    citation: i + 1,
    id: e.id,
    score: e.fusionScore,
    content: e.content,
    ...(e.semanticScore !== undefined ? { semanticScore: e.semanticScore } : {}),
    ...(e.keywordScore !== undefined ? { keywordScore: e.keywordScore } : {}),
    ...(e.properties ? { properties: e.properties } : {}),
  }));
}
