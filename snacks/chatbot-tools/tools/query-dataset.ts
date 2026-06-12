// `query_dataset` — example READ tool. Demonstrates the iframe-path pattern:
// the consumer adds one manifest entry, the tool calls Domo.post directly,
// no CE wiring needed.
//
// ─── WIRING (consumer side) ────────────────────────────────────────────
//
// 1. Add the dataset to `public/manifest.json`:
//
//      "datasetsMapping": [
//        {
//          "alias": "data",
//          "dataSetId": "<your-dataset-uuid>",
//          "fields": [
//            { "alias": "col_a", "columnName": "col_a" },
//            { "alias": "col_b", "columnName": "col_b" }
//          ]
//        }
//      ]
//
//    Use passthrough mapping (alias === columnName) unless you want the JS
//    row keys to differ from the dataset column names. `fields` IS required,
//    not optional — publishing fails with a Jackson stacktrace otherwise.
//
// 2. Pick an `ALIAS` below to match the manifest's `alias`. Rename `data` to
//    your actual alias (e.g. `lossSynthesis`) and update the tool's
//    `description` to describe your schema — the description is the LLM's
//    primary signal for what columns exist.
//
// 3. Republish. The first publish must include the dataset alias; ADDING a
//    new alias to a previously-published design triggers a "Mapping has
//    changed" gate that can't be bypassed (you'd have to delete + republish
//    the design). Wire all known datasets in the first publish if possible.
//
// ─── ALTERNATE PATH (CE proxy, for runtime dataset selection) ──────────
//
// If your agent picks the dataset UUID at runtime (e.g. the LLM is browsing
// a list of datasets and querying whatever it lands on), the iframe path
// won't work — the manifest must declare every alias at publish time.
//
// For that case, deploy the `apiProxy` CE function (snippet at
// `pantry/scaffold/app/template/code-engine/`) and call
// `Domo.codeEngine('apiProxy', { method: 'POST', path: 'api/query/v1/execute/<uuid>', body: JSON.stringify({sql}) })`
// instead of the Domo.post path below. The tool definition stays the same;
// only the handler changes. See README "How to add a new tool" for the
// worked example.
//
// Pick iframe-path (this file) for almost every case. The CE path is the
// escape hatch for runtime-dynamic dataset selection.

import Domo from 'ryuu.js';

import type { ToolDefinition, ToolHandler } from '../types';

/** The manifest alias this tool queries. Replace with your alias. */
const ALIAS = 'data';

export const QUERY_DATASET_TOOL: ToolDefinition = {
  name: 'query_dataset',
  description:
    // Edit this description to describe YOUR dataset. The LLM uses it to
    // pick column names and write valid SQL. Example shape:
    //   "Run SQL against the <name> dataset (one row per <entity>).
    //    Columns: <col1>, <col2>, .... Use 'FROM table' (the alias
    //    resolves on the server). Example:
    //    SELECT col1, COUNT(*) FROM table GROUP BY col1."
    `Run SQL against the ${ALIAS} dataset. Use "FROM table" — the alias resolves on the server. Replace this description with your dataset's schema so the model knows which columns to query.`,
  parameters: {
    type: 'object',
    properties: {
      sql: {
        type: 'string',
        description: 'SELECT statement. Read-only. FROM table.',
      },
    },
    required: ['sql'],
  },
};

interface SqlResponse {
  columns: string[];
  rows: unknown[][];
  numRows?: number;
}

export const queryDatasetHandler: ToolHandler = async (input) => {
  const sql = typeof input.sql === 'string' ? input.sql.trim() : '';
  if (!sql) return 'Error: sql is required.';

  try {
    // Domo.data.sql() sends Content-Type: text/plain — required by /sql/v1/<alias>.
    // Domo.post() with JSON body { sql } returns 404 because the endpoint
    // expects the raw SQL string as the body, not a JSON-wrapped object.
    // See ~/work/shared/domo.js/src/models/services/data.ts for source.
    const res = await Domo.data.sql<SqlResponse>(ALIAS, sql);
    // Trim the response envelope to keep the model's context window tight.
    const trimmed = {
      columns: res.columns,
      rows: res.rows,
      numRows: res.numRows ?? res.rows.length,
    };
    return JSON.stringify(trimmed);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Return (don't throw) so the model can see the error and self-correct
    // (e.g. fix a column name). Tag it so the model knows the SQL was the
    // problem, not the runtime.
    return `Error running SQL against ${ALIAS}: ${msg}. SQL was: ${sql}`;
  }
};
