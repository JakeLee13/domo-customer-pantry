---
name: text-card
description: Create rich-text content blocks for Domo pages and App Studio apps via the Notebook ("Text") card type — multi-paragraph, bold/italic, no character cap. Use instead of the App Studio HEADER widget for anything over ~250 chars or with formatting.
---

Use this skill when you need to drop a multi-paragraph or formatted text block onto a Domo classic page or App Studio app via API. The "right" surface is the **Text card type** (the same card the UI's Notebook editor creates), *not* the App Studio HEADER widget — HEADER caps `text` at 254 characters and supports no inline formatting. A Text card is a real first-class card with a URN, so it slots into any layout via the standard CARD widget plumbing.

**When to use:** Multi-paragraph commentary, executive narratives, "Reading this page" callouts, anything with bold/italic, anything over ~250 chars. Discovered 2026-06-02 while building the snowflake-mentions app — App Studio HEADER's 254-char cap forced a session into building a stacked 9-widget block that should have been one card.

**When NOT to use:** A short single-line caption (use HEADER). A KPI card with a dataset (use `domo:card-kpi`). A whole dashboard worth of prose (consider a Markdown doc collection instead).

## The two-step recipe

### Step 1 — Create the Text card

`POST /api/content/v1/cards` with this body:

```json
{
  "type": "Text",
  "title": "<card title — shows in card library; hide in layout via hideTitle:true>",
  "metadata": {
    "markup": "<stringified Slate document JSON>",
    "textHtml": "<HTML rendering matching the markup>",
    "kpiType": "Text",
    "dataFileIds": "[]",
    "notebookVersion": "v3",
    "dynamicTextItems": "{}"
  }
}
```

Returns `{ id, urn, ... }`. The numeric `id` equals `int(urn)` for Text cards.

**Both `markup` and `textHtml` are stored verbatim** — the server does not regenerate one from the other (verified empirically). Construct both, matching, or the card will render inconsistently between editor and viewer.

### Step 2 — Place it in an App Studio layout

App Studio layout edits require a writelock dance:

```
PUT  /api/content/v4/pages/layouts/{layoutId}/writelock   → acquire
PUT  /api/content/v4/pages/layouts/{layoutId}             → write
DELETE /api/content/v4/pages/layouts/{layoutId}/writelock → release
```

The Text card sits in `layout.content` as a regular CARD widget:

```json
{
  "contentKey": 18,
  "cardId": 799606088,
  "cardUrn": "799606088",
  "type": "CARD",
  "hideTitle": true,
  "hideDescription": true,
  "hideSummary": false,
  "hideFooter": true,
  "hideWrench": true,
  "acceptFilters": true,
  "acceptDateFilter": true,
  "acceptSegments": true
}
```

Grid position lives in `layout.standard.template` (desktop) and `layout.compact.template` (mobile) — each is a list of `{contentKey, x, y, width, height, type:"CARD"}`. **Both grids must reference the same contentKey** or the mobile view won't render the card.

For classic pages (non App Studio), text cards are placed via the page card-positions API rather than the layout API — out of scope for this skill, see `page-app-analysis` instead.

## Slate document construction

Domo's notebook uses Slate.js v0.4x format (the older `object: "value"` shape, not the newer flat shape):

```json
{
  "object": "value",
  "document": {
    "object": "document",
    "data": {},
    "nodes": [<blocks>]
  }
}
```

Each block (`"object": "block"`) has a `type` and `nodes`. Verified types:
- `"p"` — paragraph

Likely supported but untested: `"h1"`, `"h2"`, `"h3"`, `"ul"`, `"ol"`, `"li"`. Test before relying.

Inside a block, a text node carries `leaves`:

```json
{"object": "text", "leaves": [
  {"object": "leaf", "text": "Bold lead.", "marks": [{"object": "mark", "type": "bold", "data": {}}]},
  {"object": "leaf", "text": " plain tail.", "marks": []}
]}
```

Verified mark types:
- `"bold"` → renders `<strong>` in HTML

Likely supported but untested: `"italic"`, `"underline"`, `"code"`, `"link"` (link probably needs additional data). Test before relying.

### Blank lines

A blank line is a separate paragraph block with one empty leaf:

```json
{"object":"block","type":"p","data":{},"nodes":[{"object":"text","leaves":[{"object":"leaf","text":"","marks":[]}]}]}
```

The corresponding `textHtml` row is `<div>&#xfeff;</div>` (zero-width no-break space). Without `&#xfeff;`, the browser collapses the empty div.

## `textHtml` mirror format

Wrap in `<div style="white-space:pre-wrap">`. Each block becomes one `<div>`. Inline marks become standard HTML tags:

```html
<div style="white-space:pre-wrap">
  <div><strong>Bold lead.</strong> Plain tail.</div>
  <div>&#xfeff;</div>
  <div>Second paragraph.</div>
</div>
```

## The helper utility

`pantry/tools/shell/make-text-card.py` takes a structured doc (Python list of paragraphs, each a list of `(text, is_bold)` runs) and handles markup + textHtml generation + the POST. Recommended over hand-rolling JSON.

```bash
set -a && source ~/work/.env && set +a
python pantry/tools/shell/make-text-card.py --help
```

## Gotchas

- **App Studio HEADER widget caps `text` at 254 characters.** Hit this in the snowflake-mentions session; ended up chunking content across 9 stacked widgets before discovering Text cards. If the App Studio builder agent suggests HEADER for anything substantial, override it and use a Text card.
- **Writelock is mandatory for layout PUTs.** Bare PUT returns `WL003: Cannot edit without valid writelock`. The `PUT /writelock` endpoint is method-overloaded — `GET`, `PUT`, and `DELETE` are valid; `POST` returns 405.
- **`markup` and `textHtml` must match.** Server stores them as-is. Mismatch = inconsistent rendering between the editor view (uses markup) and the dashboard view (uses textHtml).
- **`markup` is a stringified JSON, not a JSON object.** Don't forget the outer `json.dumps`.
- **Card title is separate from card content.** The `title` field shows in the card library but rendering on a page is controlled by `hideTitle` on the layout widget — set `hideTitle: true` to suppress when the title is just a library label.
- **`Account ID is null/empty` Slate marks unconfirmed for italic, link, etc.** Verified bold only. Probe before relying.

## Worked example — drop the snowflake-mentions findings into the App Studio app

The full flow used in `internal/micro-projects/snowflake-mentions/` (2026-06-02):

1. Build structured doc:
   ```python
   paragraphs = [
       [("Reading this page", True)],
       [],  # blank line
       [("Volume and reach.", True), (" Roughly 11,500 Gong calls…", False)],
       [],
       [("Three segments are doing different things.", True), (" About 85%…", False)],
       [],
       [("The mentions aren't \"Domo reps pushing Snowflake.\"", True), (" Sampling shows…", False)],
   ]
   ```
2. POST → `urn: "799606088"`.
3. GET current layout → identify the position where the text card should go (find existing widget slot, or pick a y-coordinate at full width).
4. Acquire writelock; mutate `content[]`, `standard.template[]`, `compact.template[]`; PUT layout; release writelock.
5. Verify by re-GETting the layout.

Total time: ~3 minutes including a couple of probes. Compare to the App Studio builder agent's 6.5-minute HEADER-chunking session.

## Cross-references

- `domo:card-kpi` (plugin skill) — KPI/analyzer cards with chartType and dataset binding. Strictly different surface.
- `pantry/skills/page-app-analysis/` — classic Domo page card-positions API.
- Memory: `reference_domo_text_card_recipe` — quick recall card.

## Out of scope

- Classic page placement (use `page-app-analysis`).
- DML rich-text components (the App Studio agent suggested this as the alternative; turns out the Text card approach is simpler).
- Embedding cards/images/charts inside a Text card body (the `dataFileIds` field suggests it's possible — untested).
- Link marks, list blocks, headings — likely supported but untested in this session.
