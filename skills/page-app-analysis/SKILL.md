---
name: page-app-analysis
description: Analyze pages/apps via analyze_page; manage classic pages — add/remove/reposition cards, interpret renders
---

# Pages & Apps — Analysis and Management

Covers two related workflows:
- **Analysis**: using `analyze_page` to interpret cards, metadata, and underlying data
- **Management**: adding, removing, and repositioning cards on classic pages (`add_card_to_page`, `remove_card_from_page`, `update_page_layout`)

For App Studio apps — multi-page dashboards with views, content keys, and grid layouts — use the `app-studio` skill. App Studio layouts are richer and have their own write-lock lifecycle. Analysis of App Studio apps is covered below (analyze_page auto-detects and returns the page tree).

---

## Part 1: Analysis

> **Toolshed Integration**: The `analyze_page` tool is the primary entry point — it renders all cards on a page, extracts rich metadata (aliases, formats, mappings, column types), and auto-fetches schemas + sample rows for the top datasets. This skill guides interpretation of the rendered data and efficient follow-up querying.

---

## Analysis Workflow

### Step 1: Call analyze_page

One call returns everything needed for most analysis:

```
analyze_page({ pageId: "455083530" })        // for a page/dashboard
analyze_page({ pageId: "1266621754" })       // for an app (auto-detects)
analyze_page({ pageId: "123", deep: false }) // lighter scan, no auto-schema
```

**What it returns:**
- Every card's rendered data with formatted values
- Column metadata per card: aliases (display names), formats (currency/percent), mappings (ITEM/VALUE/SERIES), and whether columns are beast mode formulas
- Cards grouped by dataset with card counts
- Dataset column hints extracted from card renders (column names, types, sample values)
- Auto-fetched schemas + sample rows for the top 3 datasets (when deep=true)

### Step 2: Extract Insights from Rendered Data FIRST

The card render data already contains most answers. Before running any query_dataset calls:

1. **KPI cards** (badge_singlevalue, badge_multi_value) show current headline metrics — these are the definitive current values
2. **Trend cards** (badge_rttrendline, badge_two_trendline, badge_curvedline) show historical data — extract trends, compare periods
3. **Table cards** (badge_pivot_table) show detailed breakdowns — often contain the exact segmentation the user wants
4. **Format metadata** tells you what numbers mean: currency ($) vs percent (%) vs raw count
5. **Mapping metadata** tells you chart structure: ITEM = x-axis/category, VALUE = measure, SERIES = group-by

### Step 3: Query Only for What Cards Don't Show

Common follow-up query patterns:
- **Deeper segmentation**: Cards show totals; query for breakdown by team/region/type
- **Time range expansion**: Cards may show current quarter; query for year-over-year comparison
- **Cross-dataset joins**: Cards are single-dataset; query both datasets to correlate
- **Row-level detail**: Cards show aggregates; query for individual records

### Step 4: Write Accurate SQL

The auto-fetched schemas + samples from analyze_page give you:
- **Exact column names** — no guessing `pricing_model` when the column is actually `Account Consumption Model Customer`
- **Actual data types** — DATE vs DATETIME vs STRING date columns
- **Real filter values** — sample rows show `'True'` not `'true'`, `'2026-03-31'` not `'March 2026'`
- **Beast mode columns** — columns from card renders with `filterType: FORMULA_ID` are computed and won't appear in the raw dataset schema. Don't try to query them directly.

---

## App Studio Apps

When the ID resolves to an app, analyze_page returns:
1. **Full page tree** with viewIds — use these to analyze other pages
2. **Landing page analysis** with all cards rendered

For deep dives into non-landing pages, call analyze_page again with the specific pageId:
```
analyze_page({ pageId: "2089635669" })  // Growth page from the app tree
```

Use `get_app_studio_app` for layout information (card positions, canvas dimensions) when you need to understand page structure — which cards are KPI rows (small, top), which are main visualizations (large, middle), which are detail tables (full-width, bottom).

---

## Common Pitfalls

### Domo Boolean Strings
Boolean columns store `'True'`/`'False'` (capital T/F) or `'true'`/`'false'` — never SQL `TRUE`/`FALSE`. Always check sample values from the schema fetch.

### Beast Mode Columns
Columns shown in card renders as `filterType: FORMULA_ID` are beast mode calculations. They appear in the card render data but NOT in the dataset's raw schema. You cannot query them directly with SQL. Instead, recreate the logic in your SQL using the raw columns.

### Empty Query Results
If query_dataset returns 0 rows, the most common causes are:
1. Wrong column name (check schema) 
2. Wrong filter value casing (check sample rows)
3. Wrong date format (Domo dates are `YYYY-MM-DD`, datetimes are `YYYY-MM-DDTHH:MM:SS`)
4. Querying a beast mode column that doesn't exist in the raw dataset

### Token Budget
A page with 75 cards can produce 80K+ chars of rendered data. The AI has a conversation token limit. For very large pages:
- Focus on the key metrics the user asked about
- Reference card data by name rather than repeating all values
- Use `deep: false` if you only need a light scan

---

## Example: Pipeline Deep Dive

User asks: "Deep dive into @Exec Pipeline Review"

**Round 0**: `analyze_page({ pageId: "455083530" })`
- Returns: 75 cards, 13 datasets, all rendered data
- Auto-fetched schemas for top 3 datasets with sample rows
- Card renders show: pipeline by week, closed won ACV trends, pipeline age, team breakdowns

**Round 1**: 2-3 targeted query_dataset calls using real column names from the schema
- "Show closed_won_acv_qtd by team for latest _super_batch_last_run_"
- "Show pipeline_3to5 by type for latest week"

**Round 2**: Synthesize card render data + query results into narrative report

Total: 3 rounds, ~5 tool calls (vs. 13 rounds, 30+ calls without the skill)

---

## Part 2: Management (classic pages)

Use these tools when the user wants to add, remove, or reposition cards on a classic Domo page (not an App Studio app).

### Tools

- `add_card_to_page` — place an existing card on a page
- `remove_card_from_page` — remove a card from a page without deleting it
- `update_page_layout` — reposition cards (also works for App Studio; refer to `app-studio` for grid specifics)

### Classic page vs. App Studio page

| | Classic Page | App Studio App |
|---|---|---|
| Entity type | `PAGE` | `DATAAPP` |
| URL | `/page/{pageId}` | `/app-studio/{appId}/pages/{pageId}` |
| Layout model | Simple card list | Multi-view grid with content keys |
| Has write-lock? | No | Yes (managed by `update_page_layout`) |

If the user `@`-tagged a PAGE entity, you are on a classic page. If they tagged a DATAAPP, load `app-studio` for the fuller workflow.

### Typical workflow

1. **Find the target page** — `lookup_page({ pageId })` or resolve from the tagged `PAGE` entity.
2. **Find the card** — `lookup_card({ cardId })` or from a tagged `CARD` entity.
3. **Add it** — `add_card_to_page({ pageId, cardId })`. Idempotent; safe to call when already present.
4. **Confirm** — `add_card_to_page` is a write operation. Describe what you're about to do and wait for user confirmation before executing.

### Removal

`remove_card_from_page({ pageId, cardId })` unlinks the card from the page but does NOT delete the card itself. The card remains available on other pages or can be re-added later. Always confirm with the user before removing — a misplaced call drops the card out of view.

### Reordering

If the user wants to reorder cards on a classic page, use `update_page_layout`. For App Studio apps you must first call `get_app_studio_app` to discover content keys — classic pages do not have that indirection.

### Management gotchas

- **Never delete cards to "clean up" a page.** Use `remove_card_from_page` to unlink; card deletion is a separate, heavier operation and requires explicit user intent.
- **Don't mix up pageId and appId.** App Studio `appId` values do not work as `pageId` for `add_card_to_page`. Use the specific page's `pageId` from `get_app_studio_app`.
- **Sharing is not automatic.** Adding a card to a page does not share the card with page viewers who lack access. Use `get_access_list` to audit, `share_access` to fix.
