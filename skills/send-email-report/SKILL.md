---
name: send-email-report
description: Compose and send HTML emails via send_email — recipient resolution, confirmation preview, digest/alert/report patterns
---

# Send Email Report

> **Toolshed Integration**: `send_email` delivers an HTML email to users and/or a Domo group via Domo's Code Engine email package, with optional dataset attachments. This skill covers the orchestration: when to use it, how to compose the body, recipient resolution, the confirmation preview, and common compose patterns.

For the HTML design system, load the **`email-style-guide`** skill. That's where the scaffold and design tokens live. This skill is about *when* and *how* to send — not how the email looks.

---

## When to use

Use `send_email` when the user asks for any of:

- "Email this to X" / "Send this report to Y" / "Notify the team about Z"
- A recurring summary delivered outside the chat (digest, weekly report)
- An alert or incident notification targeted at a group or on-call
- An onboarding/handoff message to a newly provisioned user
- Attach a Domo dataset as a CSV/XLSX deliverable

Do NOT use `send_email` for:

- An in-thread answer the user can already see (just respond in chat)
- Sharing access to a Domo resource — use `share_dataset` / `share_access` instead (those trigger Domo's own notifications)

---

## Required inputs

| Param | When | Notes |
|---|---|---|
| `subject` | Always | Short, specific. Avoid "Update from Toolshed" — name the thing (e.g. "Daily DataFlow digest — 3 failures"). The tool auto-appends ` \| Toolshed` for inbox recognition; include that suffix in the confirmation preview so the user sees the final subject. |
| `body` | Always | Full HTML. Always compose via the `email-style-guide` scaffold. |
| `to` | When sending to individuals | Comma-separated email addresses. Resolve user @-tags via `lookup_user` first to get their email. |
| `groupId` | When sending to a Domo group | Use `search_entities` to resolve the group name → ID. Can be combined with `to`. |
| `attachments` | Optional | Comma-separated dataset IDs. CE resolves them to CSV/XLSX server-side. |

At least one of `to` or `groupId` is required. Either or both is fine.

---

## Composition workflow

Follow these steps in order. Skipping any one produces a worse email.

1. **Resolve recipients.** If the user named a person/group but didn't @-tag them, run `lookup_user` or `search_entities` first to confirm the email/group ID. Never guess an email address.
2. **Load the style guide.** Call `get_skill_context` with `skillId: "email-style-guide"`. Read the scaffold and pick the variant (digest / alert / weekly report / handoff / incident) that best matches the user's ask.
3. **Gather the content.** Run the read-only queries you need (`query_dataset`, `get_dataflow_executions`, `analyze_page`, etc.). Keep numbers verbatim from the tool results — do not round in the email if the tool gave you exact figures.
4. **Compose the HTML.** Start from the base scaffold in `email-style-guide`. Fill the eyebrow, title, subtitle, and body. Use the component library (info grid, metadata pills, status banners) rather than inventing new patterns.
5. **Self-check against the style checklist** at the bottom of `email-style-guide`. If anything is unchecked, fix the HTML before proceeding.
6. **Preview and confirm.** Show the user:
   - The full recipient list (count + first 5 emails, plus group name if applicable)
   - The subject line
   - The first ~200 characters of the rendered body (strip HTML tags for the preview, or show the plain-text equivalent)
   - The attachment dataset IDs, if any
7. **Wait for explicit confirmation** ("yes" / "send it" / "go ahead"). Never send on implied approval.
8. **Call `send_email`.** After confirmation only.

---

## Preview format (for step 6)

Use this exact structure in chat before sending:

```
**Ready to send**
- **Subject**: Daily DataFlow digest — 3 failures | Toolshed
- **To**: 4 recipients (jake.lee@domo.com, alex.chen@domo.com, ...)
- **Group**: Data Platform (groupId 1234)
- **Attachments**: 1 dataset (abc-def-123)
- **Preview**: Daily DataFlow digest · 2026-04-20 — 12 dataflows ran today, 3 failed. Finance_Rollup failed at 03:14 UTC with a join-key mismatch...

Confirm to send.
```

---

## Common compose patterns

### Pattern A — Digest chain

`get_dataflow_executions` (for each tracked flow) → summarize counts → fill digest scaffold → `send_email(to=..., attachments=[outputDatasetId])`.

### Pattern B — Dashboard report

`analyze_page` → extract headline metric + top 3 cards → fill weekly-report scaffold with KPI row → `send_email(to=..., groupId=...)`.

### Pattern C — Incident notification

`get_dataflow_executions(status=FAILED)` → pull error snippet + latest execution id → fill incident scaffold with error in mono block → `send_email(groupId=oncallGroupId)`.

### Pattern D — Handoff

`lookup_user(newUserId)` → list resources from `get_access_list` → fill onboarding scaffold → `send_email(to=userEmail)`.

---

## Attachments

`attachments` takes Domo **dataset IDs** (UUIDs), not file paths. CE converts the dataset to a downloadable file automatically — the recipient gets it as an email attachment. Prefer attaching the source/output dataset over embedding tables into the HTML body when:

- The data exceeds ~10 rows (email clients truncate long tables)
- The recipient is likely to want the raw data for their own analysis
- The user explicitly asks for "the data" or "the numbers" attached

Cap at ~3 attachments per email. More than that signals the user probably wants a scheduled report instead.

---

## Failure modes to avoid

- **Do not send marketing-style copy.** No "We're excited to announce...", no exclamation marks beyond `!` in an error snippet. Toolshed voice is calm, specific, factual.
- **Do not mix design systems.** If you load the style guide, use *all* of its tokens. Do not introduce outside colors, fonts, or spacing values.
- **Do not send on ambiguous intent.** If the user said "can you email this?" in a way that might be rhetorical, ask before composing.
- **Do not send to a group without verifying the group ID.** Groups are high-blast-radius. Always `search_entities` first when the user names a group.
- **Do not attach a dataset the user did not explicitly mention.** Attachments are delivered, externally, outside Domo — treat them like a share operation.

---

## Safety gate

`send_email` is a WRITE operation with external delivery — the highest-stakes write tool in the Toolshed. The confirmation preview in step 6 is mandatory. For group sends or lists > 10 recipients, state the count prominently in the preview so the user can catch a scope mistake.
