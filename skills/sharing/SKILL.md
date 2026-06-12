---
name: sharing
description: Share cards, datasets, dataflows, and pages with users/groups — permission levels, bulk sharing
---

# Sharing & Access Management

> **Toolshed Integration**: Three tools handle sharing — `share_dataset` (dataset-specific with access levels), `share_access` (pages, cards, datasets, apps — binary share), and `get_access_list` (audit who has access). This reference covers tool selection, access levels, and multi-resource sharing workflows.

---

## Tool Selection Guide

### share_dataset vs share_access for Datasets

Both tools can share datasets, but they use different APIs with different capabilities:

| Tool | Access levels | Email notification | Best for |
|------|--------------|-------------------|----------|
| **share_dataset** | CAN_VIEW, CAN_SHARE, CAN_EDIT, OWNER | Configurable (`send_email`) | Datasets — always prefer this for granular control |
| **share_access** (resourceType "dataset") | None (binary share) | Always off | Quick share when access level doesn't matter |

**Rule**: Always use `share_dataset` for datasets unless the user explicitly just wants basic access with no level control.

### share_access for Non-Datasets

| resourceType | What it shares | Notes |
|-------------|---------------|-------|
| `page` | A dashboard/page | Does NOT share underlying datasets — see critical gotcha below |
| `card` | A single card | Does NOT share the card's underlying dataset |
| `app` | An App Studio app | Uses a different API internally (handled automatically) |
| `dataset` | A dataset (binary) | Prefer `share_dataset` instead for access level control |

### get_access_list Coverage

| entityType | Supported | Endpoint |
|-----------|-----------|----------|
| `page` | Yes | Access list for dashboards |
| `card` | Yes | Access list for cards |
| `app` | Yes | Access list for App Studio apps |
| `dataset` | **No** | No dataset access audit endpoint available |

If a user asks "who has access to this dataset?", explain that dataset access auditing is not available through the current tools.

---

## Access Levels (share_dataset only)

| Level | Grants | When to use |
|-------|--------|-------------|
| `CAN_VIEW` | Read-only access to query the data | **Default.** Use unless the user asks for more |
| `CAN_SHARE` | View + ability to re-share with others | User says "let them share it too" |
| `CAN_EDIT` | View + share + modify schema and data | User says "let them edit" or "co-manage" |
| `OWNER` | Full control including delete | Rarely. Only when transferring ownership |

**Default to CAN_VIEW** unless the user explicitly requests a higher level. If the user says "give access" or "share with" without specifying a level, use CAN_VIEW.

Pages, cards, and apps shared via `share_access` have **no access level** — sharing is binary (access or no access).

---

## Critical Gotcha: Sharing a Page Does NOT Share Its Datasets

This is the most common sharing mistake in Domo:

1. You share a page (dashboard) with a user
2. The user opens the page and sees cards showing **"No Data"** or errors
3. **Cause**: The user has access to the page but NOT to the underlying datasets powering the cards

**You MUST also share the underlying datasets** when sharing a page or app.

### "Share Everything" Workflow — Pages

When the user asks to share a dashboard comprehensively:

1. **Discover datasets**: Call `get_page_details` for the page → extract `datasetId` from each card
2. **Share the page**: Call `share_access` with resourceType `"page"`
3. **Share each dataset**: Call `share_dataset` for each unique dataset (use CAN_VIEW unless told otherwise)
4. **Report**: Tell the user what was shared — "Shared page X and N underlying datasets with [recipients]"

### "Share Everything" Workflow — Apps

1. **Share the app**: Call `share_access` with resourceType `"app"`
2. **Discover datasets**: Use `get_page_details` on the app's views to find underlying datasets
3. **Share each dataset**: Call `share_dataset` for each unique dataset
4. **Report**: Tell the user what was shared

### When the User Says "Just Share the Page"

If the user explicitly says they only want to share the page itself, do so — but **warn them** that recipients may see "No Data" on cards if they don't already have access to the underlying datasets.

---

## Bulk Sharing Patterns

### Multiple Recipients in One Call

Both `share_dataset` and `share_access` accept comma-separated IDs:
- `userIds: "1001,1002,1003"`
- `groupIds: "5,12"`

Always batch recipients into a single call rather than calling once per user.

### Multiple Resources to Same Recipients

There is no batch-share-multiple-resources endpoint. Call each share tool once per resource:
1. Share the page first
2. Then share each underlying dataset

---

## Gotchas

| Issue | Detail |
|-------|--------|
| **No revoke/unshare tool** | The agent cannot remove access. If a user asks to revoke sharing, explain this is not yet supported. |
| **share_access never sends email** | The tool hardcodes `send_email=false`. Recipients are not notified by email. |
| **share_dataset email defaults to off** | Can be set to `send_email: true` if the user wants notification. |
| **No access levels on pages/cards/apps** | `share_access` is binary — you cannot grant "edit" access to a page. Only dataset sharing has granular levels. |
| **Group sharing is forward-looking** | When sharing with a group, all current AND future members get access. Clarify this if the user wants individual-level control. |
| **get_access_list doesn't cover datasets** | Can only audit access for pages, cards, and apps. |
| **User lookup first** | If the user references someone by name (not @tagged), use `search_users` or `lookup_user` to resolve their user ID before sharing. |
