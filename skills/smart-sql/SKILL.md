---
name: smart-sql
description: Profile a Domo dataset before querying it — distribution, cardinality, null rates, sentinel detection — to write targeted SQL instead of pulling rows blindly.
---

Use this skill before composing a non-trivial SQL query against any Domo dataset you don't already know cold. A dataset profile (1 metadata GET + 1 schema GET + 2-3 SQL aggregates + 1 random sample) tells you the *shape* of the data — distribution, cardinality, null rates, semantic gotchas like sentinel-string flags and large-text columns — in roughly 500-2000 tokens. That's 100-1000× cheaper than `SELECT *` and enough information to write SQL that returns only the rows that matter.

**When to use:** First touch with a dataset in this session. Question requires filtering by a threshold ("high-value", "at risk", "stale"). Question involves a column you haven't seen before. Diagnosing why an aggregate returns wrong numbers (often a denormalized column).

**When NOT to use:** Single-row lookup by known key. Dataset you already profiled this session. Dataset has a published schema doc that already covers what you need.

## The workflow

1. **Resolve the dataset ID.** A UUID like `64fa6823-098c-4a26-9384-16dc7d4e75c6`. Either provided, found via dataset search, or read from a `DATA_SOURCE` tag.
2. **Profile.** A profile is metadata + schema + per-column aggregates + a random sample, formatted compactly. Two implementations exist: the full profiler (smart detections, percentiles, large-text exclusion) ships as a shell CLI for FDE laptops at [`pantry/tools/shell/profile-dataset.py`](../../tools/shell/profile-dataset.py); the in-app [`summarize_dataset`](../../tools/summarize-dataset.ts) tool covers the subset that's been ported (metadata + schema + 5 sample rows, no smart detections yet). Run whichever your runtime can reach.
3. **Read the profile.** Look for the column annotations (next section). Pick the columns relevant to the question. Identify the right thresholds (median, p75, etc.) from the distribution stats.
4. **Compose targeted SQL.** Use `query_dataset` (in-app) or `POST /api/query/v1/execute/{id}` (shell) with a `WHERE` clause derived from what you saw. Almost never `SELECT *` — pick the columns you need.

## Reading the profile

The profile annotates each column with a `kind` and may add ⚠ flags. How to react to each:

| Annotation | What it means | How to query |
|---|---|---|
| `(numeric)` | Standard numeric col | Filter with `>`, `<`, `BETWEEN` against the distribution stats (median/avg/stddev) |
| `(numeric)` + ⚠ `high-variance: stddev > 5× avg` | Likely denormalized — values repeat per group (per quarter, per owner) | **Do not `SUM()` across rows.** Use `MAX()` per group, or join through a key. The Open Pipeline column on RevRadar opportunities is the canonical example — summing rows produces nonsensical totals because the value is repeated per fiscal-period row. |
| `(date)` | Date or datetime | Filter with `>=`, `BETWEEN`, `<`. Compare to the reported range to confirm your filter intersects real data |
| `(categorical)` with top values | Stable enum, top-N enumerated in the profile | `WHERE col IN ('Active', 'Pending')`. Don't `LIKE` if you can equal-match |
| `(categorical)` + ⚠ `numeric-coded` | STRING column with values like `'1'`, `'2'` | **Quote in WHERE.** `WHERE Stage = '3'`, not `Stage = 3`. Sorting lexically may not match numeric order — order by a computed `CAST(col AS INT)` if you need numeric sort |
| `(categorical-sentinel)` | STRING with ≤2 distinct values, often `'Active'/'Dormant'` or `''/sentinel` | Use exact `=` match against the listed value. Don't assume boolean — `''` is a real, common value in Domo |
| `(text)` | High-cardinality text (names, emails, IDs) | Use `=` or `LIKE`. Don't `GROUP BY` if cardinality is near row count |
| `(text-large)` + ⚠ `max_len > 500` | Free-text column, expensive to ship | **Exclude from `SELECT *`**. Fetch by ID when you need it. These are the columns that turn a 50KB query into a 5MB query |

## Gotchas (from the Domo SQL dialect)

The full reference is at [`agent-docs/operations/domo-sql-dialect.md`](../../../agent-docs/operations/domo-sql-dialect.md). The ones that bite often:

- **`FROM table`** — that's the magic identifier in the execute endpoint. Don't try to quote the dataset's display name; it silently returns zero rows.
- **No CTEs.** `WITH … AS …` returns 400. Use subqueries in `FROM` or `UNION ALL`.
- **`LIMIT 0` is ignored** — returns all rows. Use `LIMIT 1` to peek at a single row.
- **No `APPROX_*`, no `TABLESAMPLE`.** Use `ORDER BY RAND() LIMIT N` for sampling.
- **Percentiles are flaky on columns with nulls.** Prefer `MEDIAN(col)` for p50; for other quantiles, add `WHERE col IS NOT NULL` in a subquery.
- **Identifier quoting:** `"Column Name"` (double-quoted) and `` `Column Name` `` (backtick) both work. Brackets `[Column]` and bare identifiers don't.

## Worked example

User asks: *"What are the top-value opportunities at risk of slipping past close date, grouped by stage?"*

1. Profile RevRadar Opportunities. The profile reports:
   - `ACV (USD) Recurring (numeric)`: median $0, max $583K, stddev $33K → most opps are $0; tail is what matters
   - `Stage (categorical)`: 5 distinct, numeric-coded ⚠ → quote stage values
   - `Close Date (date)`: range 2026-05-13 .. 2030-06-28
   - `Dormant Flag (categorical-sentinel)`: `Active`/`Dormant`
2. "High value" needs a threshold. With median $0, the agent can't use avg. Pick a meaningful cutoff like `>= 50000` (informed by the distribution showing max $583K means most non-zero deals fall well below). Or query a follow-up `WHERE acv IS NOT NULL` percentile.
3. Compose: `SELECT "Stage", COUNT(*) AS n, SUM("ACV (USD) Recurring") AS total_acv FROM table WHERE "ACV (USD) Recurring" >= 50000 AND "Close Date" < '2026-05-20' AND "Dormant Flag" = 'Active' AND "Stage" NOT IN ('5', '6') GROUP BY "Stage" ORDER BY total_acv DESC`
4. The query returns ~5 rows of ~200 tokens — actionable answer, no full-table pull.

## Cross-references

- [`agent-docs/operations/domo-sql-dialect.md`](../../../agent-docs/operations/domo-sql-dialect.md) — the full SQL dialect matrix, response envelope, gotchas
- [`pantry/tools/shell/profile-dataset.py`](../../tools/shell/profile-dataset.py) — the CLI implementation
- [`pantry/tools/summarize-dataset.ts`](../../tools/summarize-dataset.ts) — the in-app subset (metadata + schema + samples only)
