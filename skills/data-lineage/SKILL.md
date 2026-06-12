---
name: data-lineage
description: Trace upstream sources and downstream consumers for a dataset — connectors, dataflows, intermediate datasets, cards
---

# Data Lineage & Tracing Reference

## When to Use

Use `trace_data_lineage` when the user asks:
- "Where does this data come from?" / "What feeds this dataset?"
- "What depends on this dataset?" / "What would break if I changed this?"
- "Trace the lineage" / "Show me the data pipeline"
- "Why is this data stale?" (trace upstream to find the broken link)
- "What's the full path from source to this card?"

## Investigation Workflows

### Workflow 1: Full Lineage Trace
**User asks**: "Trace the lineage for @Dataset"
1. Call `trace_data_lineage` with `direction: "both"` (default)
2. The tool returns a visual upstream/downstream map with names, types, freshness
3. Summarize the key path: origin source → transformations → target → consumers

### Workflow 2: Staleness Investigation
**User asks**: "Why is @Dataset showing old data?"
1. Call `trace_data_lineage` with `direction: "upstream"`
2. Look for the freshness dates on each upstream node — the stale one is the bottleneck
3. If a DataFlow is in the path, call `get_dataflow_executions` to check if it's failing
4. Report: which upstream source is stale, when it last updated, and whether a DataFlow failure is blocking the refresh

### Workflow 3: Impact Analysis
**User asks**: "What would break if I delete @Dataset?" or "What depends on this?"
1. Call `trace_data_lineage` with `direction: "downstream"`
2. Count downstream datasets, dataflows, and cards
3. Report the blast radius: "This dataset feeds X dataflows producing Y datasets powering Z cards"

### Workflow 4: Source-to-Card Trace
**User asks**: "Where does the data on @Card come from?"
1. Call `lookup_card` or `get_card_details` to find the source dataset ID
2. Call `trace_data_lineage` on that dataset with `direction: "upstream"`
3. Report the full chain: connector/upload → intermediate transforms → card's source dataset → card

### Workflow 5: Deep Trace for Complex Pipelines
**User asks**: "Show me everything connected to @Dataset"
1. Call `trace_data_lineage` with `direction: "both"` and `depth: "5"` or higher
2. For very large graphs (100+ nodes), the tool caps enrichment at 50 datasets and 20 dataflows
3. Summarize the key paths and call out the most impactful branches

## Combining with Other Tools

Lineage tracing pairs well with:
- **lookup_dataset** — get detailed metadata for a specific node in the lineage
- **get_dataflow_actions** — inspect the transformation logic in a dataflow node
- **get_dataflow_executions** — check if a dataflow in the lineage is failing
- **query_dataset** — verify data at any point in the pipeline
- **get_card_details** — trace from card back to source dataset

## Understanding the Output

The trace renders as a tree:

```
### Upstream (Data Sources)

  | [Raw Salesforce Data](/datasources/abc/details/overview) — Salesforce | 500K rows | updated Apr 12, 2025
  | [Clean Sales Pipeline](/datacenter/dataflows/123/details) (MYSQL) [ACTIVE]
\> [Intermediate Sales Dataset](/datasources/def/details/overview) — DataFlow | 150K rows | updated Apr 12, 2025

--- Target Dataset ---

### Downstream (Consumers)

/> [Monthly Rollup ETL](/datacenter/dataflows/456/details) (REDSHIFT)
  | [Sales Monthly Summary](/datasources/ghi/details/overview) — 12K rows | updated Apr 13, 2025
  | Card 789012
```

**Reading the tree**:
- `\>` = immediate parent of target (upstream)
- `|` = nodes further up/down the chain
- `/>` = immediate child of target (downstream)
- Indentation shows depth — deeper = further from target
- Upstream reads top-to-bottom = origin-to-target
- Downstream reads top-to-bottom = target-to-leaf

## Node Types in Lineage

| Type | Description | Enrichment |
|------|-------------|------------|
| DATA_SOURCE | A Domo dataset | Name, provider type, row count, last updated, owner |
| DATAFLOW | An ETL pipeline (Magic ETL or SQL) | Name, engine type, run state |
| CARD | A visualization/KPI card | Card ID (use lookup_card for details) |
| ALERT | A Domo alert | Alert ID |

## Depth Guidelines

| Depth | Use Case |
|-------|----------|
| 1 | Immediate parents/children only — quick overview |
| 3 | Default — covers most 3-tier pipelines (source → ETL → output) |
| 5 | Deep trace — catches multi-hop transforms and shared intermediate datasets |
| 10 | Maximum — for investigating deeply nested or branching pipelines |

## Common Patterns

### Hub Dataset
A dataset with many downstream consumers (high fan-out). The impact summary will show a large downstream count. These are high-risk to modify.

### Chain Pipeline
A linear path: Source A → DataFlow 1 → Dataset B → DataFlow 2 → Dataset C. Staleness propagates through the chain — check each link.

### Diamond Dependency
Two upstream paths converge on the same target through different dataflows. If one path is stale, the target may have partially fresh data.

### Orphaned Dataset
No upstream sources and no downstream consumers. May be a manual upload that's no longer in use.
