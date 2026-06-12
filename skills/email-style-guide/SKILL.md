---
name: email-style-guide
description: HTML email design system — inline-CSS scaffold, tokens, components, 5 variants (digest/alert/report/handoff/incident)
---

# Toolshed Email Style Guide

> **Toolshed Integration**: The `send_email` tool expects a full HTML body. This skill is the authoritative design system for that HTML. Every Toolshed email should look the same: clean, minimal, Geist-inspired, recognizable without a wordmark. This guide is the style system AND five ready-to-fill scaffolds.

---

## Visual signature

Toolshed emails have a consistent, minimalist look: white background, thin `#e5e5e5` borders, black text, a single blue accent, monospace metadata pills, and a small `sent via domo toolshed` footer. No gradients, no drop shadows, no emoji, no decorative images. If it doesn't exist in the Toolshed app UI, it doesn't belong in the email.

---

## Hard constraints (email client compatibility)

Email clients (Outlook, Gmail web, Apple Mail, iOS Mail, Gmail mobile) are hostile environments. These rules are not optional:

1. **Inline CSS only.** No `<style>` blocks, no external stylesheets. Every rule lives in a `style="..."` attribute on the element it affects.
2. **No CSS variables, no `calc()`, no CSS grid, no flexbox.** Outlook silently drops all of these. Use `<table>` layout with `cellpadding` / `cellspacing` / `border="0"`.
3. **Max width 600px.** Wrap the entire email in a centered `<table width="600">`.
4. **Repeat literal color values.** Cannot reference tokens — paste `#171717`, `#e5e5e5` etc. directly every time.
5. **Font stack is system sans.** No webfonts (Gmail strips them; Outlook renders Times).
6. **No `<script>`, no forms, no `position: absolute`.** All stripped.
7. **Inline `<img>` tags need absolute https URLs**, `width`/`height` attributes, and `alt` text. No base64.
8. **Every `<a>` needs `target="_blank"`** and `style="color: #2563eb; text-decoration: none;"`.
9. **Never use `<div>` for layout.** Use `<table>`. `<div>` for inline content grouping only.
10. **Always include a preheader** (hidden span with the summary text — shows in inbox previews).

---

## Design tokens (paste these literal values)

Mapped from the Toolshed app UI ([public/index.html:12-36](../../public/index.html#L12-L36)) — repeat them verbatim in inline styles.

| Role | Value |
|---|---|
| Page background | `#ffffff` |
| Surface / header bar | `#f8f8f8` |
| Subtle fill | `#f2f2f2` |
| Border | `#e5e5e5` |
| Border (stronger) | `#d4d4d4` |
| Text primary | `#171717` |
| Text secondary | `#787878` |
| Accent (links, CTAs) | `#2563eb` |
| Accent (solid button) | `#171717` |
| Success fill / text | `#f0fdf4` / `#16a34a` |
| Error fill / text | `#fef2f2` / `#dc2626` |
| Warning fill / text | `#fffbeb` / `#d97706` |
| Font — sans | `-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif` |
| Font — mono | `'SF Mono', 'Fira Code', 'Courier New', monospace` |
| Radius — medium | `8px` |
| Radius — small | `6px` |

---

## Typography scale

| Element | Size | Weight | Letter-spacing |
|---|---|---|---|
| Preheader (hidden) | 1px | — | — |
| H1 (email title) | 22px | 600 | -0.01em |
| H2 (section) | 16px | 600 | -0.005em |
| H3 (subsection) | 14px | 600 | 0 |
| Body | 14px | 400 | 0 |
| Metadata pill (mono) | 11px | 600 | 0.03em (uppercase) |
| Footer | 11px | 400 | 0 |

Line-height: `1.6` for body, `1.4` for headings.

---

## The base scaffold (copy this first, then specialize)

Every Toolshed email starts from this skeleton. Fill the `{{PLACEHOLDERS}}`, then tailor the middle section per variant.

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{{SUBJECT}}</title>
</head>
<body style="margin: 0; padding: 0; background: #f8f8f8; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif; color: #171717;">
  <!-- Preheader: inbox preview text, invisible in body -->
  <span style="display: none; max-height: 0; overflow: hidden; opacity: 0; color: transparent;">{{PREHEADER}}</span>

  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background: #f8f8f8; padding: 32px 16px;">
    <tr>
      <td align="center">
        <!-- 600px container -->
        <table width="600" cellpadding="0" cellspacing="0" border="0" style="width: 600px; max-width: 600px; background: #ffffff; border: 1px solid #e5e5e5; border-radius: 8px;">

          <!-- Header bar -->
          <tr>
            <td style="padding: 20px 28px; border-bottom: 1px solid #e5e5e5; background: #ffffff; border-radius: 8px 8px 0 0;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="font-size: 11px; font-weight: 600; color: #787878; text-transform: uppercase; letter-spacing: 0.05em; font-family: 'SF Mono', 'Fira Code', 'Courier New', monospace;">
                    {{EYEBROW}}
                  </td>
                  <td align="right" style="font-size: 11px; color: #787878; font-family: 'SF Mono', 'Fira Code', 'Courier New', monospace;">
                    {{DATE}}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Title -->
          <tr>
            <td style="padding: 28px 28px 8px;">
              <h1 style="margin: 0; font-size: 22px; font-weight: 600; color: #171717; letter-spacing: -0.01em; line-height: 1.3;">
                {{TITLE}}
              </h1>
            </td>
          </tr>

          <!-- Subtitle -->
          <tr>
            <td style="padding: 0 28px 24px;">
              <p style="margin: 0; font-size: 14px; line-height: 1.6; color: #787878;">
                {{SUBTITLE}}
              </p>
            </td>
          </tr>

          <!-- Body content -->
          <tr>
            <td style="padding: 0 28px 24px; font-size: 14px; line-height: 1.6; color: #171717;">
              {{BODY}}
            </td>
          </tr>

          <!-- Optional CTA (omit if not needed) -->
          <tr>
            <td style="padding: 0 28px 32px;">
              <table cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="background: #171717; border-radius: 6px;">
                    <a href="{{CTA_URL}}" target="_blank" style="display: inline-block; padding: 10px 18px; font-size: 13px; font-weight: 600; color: #ffffff; text-decoration: none; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;">
                      {{CTA_LABEL}}
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 16px 28px; border-top: 1px solid #e5e5e5; background: #f8f8f8; border-radius: 0 0 8px 8px;">
              <p style="margin: 0; font-size: 11px; color: #787878; font-family: 'SF Mono', 'Fira Code', 'Courier New', monospace;">
                sent via domo toolshed
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```

---

## Component library (inline these as-is)

### Metadata pill (monospace chip)

Use for tool/status/duration tags — the Toolshed's signature visual tell.

```html
<span style="display: inline-block; padding: 2px 7px; font-size: 11px; font-weight: 600; color: #787878; background: #f2f2f2; border: 1px solid #e5e5e5; border-radius: 4px; font-family: 'SF Mono', 'Fira Code', 'Courier New', monospace; letter-spacing: 0.03em;">DATAFLOW</span>
```

### Info grid (2-column key/value)

```html
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="border: 1px solid #e5e5e5; border-radius: 6px; margin: 12px 0;">
  <tr>
    <td style="padding: 10px 14px; border-bottom: 1px solid #e5e5e5; font-size: 12px; color: #787878; width: 40%;">Run time</td>
    <td style="padding: 10px 14px; border-bottom: 1px solid #e5e5e5; font-size: 13px; color: #171717;">2.3s</td>
  </tr>
  <tr>
    <td style="padding: 10px 14px; font-size: 12px; color: #787878;">Rows processed</td>
    <td style="padding: 10px 14px; font-size: 13px; color: #171717;">12,488</td>
  </tr>
</table>
```

### Status banner (success / warning / error)

Success:
```html
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background: #f0fdf4; border: 1px solid #16a34a; border-radius: 6px; margin: 12px 0;">
  <tr>
    <td style="padding: 10px 14px; font-size: 13px; color: #16a34a; font-weight: 500;">Completed successfully</td>
  </tr>
</table>
```

Error (swap `#fef2f2`/`#dc2626`), warning (swap `#fffbeb`/`#d97706`).

### Divider

```html
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 20px 0;"><tr><td style="height: 1px; background: #e5e5e5; line-height: 1px; font-size: 1px;">&nbsp;</td></tr></table>
```

### Link (inline text)

```html
<a href="{{URL}}" target="_blank" style="color: #2563eb; text-decoration: none; border-bottom: 1px solid #e5e5e5;">{{LABEL}}</a>
```

### Data table

```html
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="border: 1px solid #e5e5e5; border-radius: 6px; margin: 12px 0;">
  <tr>
    <th style="padding: 8px 12px; text-align: left; font-size: 11px; font-weight: 600; color: #787878; text-transform: uppercase; letter-spacing: 0.03em; background: #f2f2f2; border-bottom: 1px solid #e5e5e5;">Column</th>
    <th style="padding: 8px 12px; text-align: left; font-size: 11px; font-weight: 600; color: #787878; text-transform: uppercase; letter-spacing: 0.03em; background: #f2f2f2; border-bottom: 1px solid #e5e5e5;">Value</th>
  </tr>
  <tr>
    <td style="padding: 8px 12px; font-size: 13px; color: #171717; border-bottom: 1px solid #e5e5e5;">Row 1</td>
    <td style="padding: 8px 12px; font-size: 13px; color: #171717; border-bottom: 1px solid #e5e5e5;">...</td>
  </tr>
</table>
```

---

## Five specialized variants

Drop each one into the `{{BODY}}` slot of the base scaffold. Customize eyebrow, title, subtitle accordingly.

### 1. Daily digest

Eyebrow: `DIGEST · {{DATE}}` · Title: `{{N}} dataflows ran today` · Subtitle: one-sentence summary.

Body: info-grid showing `Succeeded / Failed / Skipped` counts, then a data table of the N most-recent runs (name, status pill, duration, rows). Optional CTA to the Domo dataflows page.

### 2. Alert notification

Eyebrow: `ALERT · {{SEVERITY}}` (use red pill styling for critical) · Title: the specific thing that broke.

Body: status-banner (error variant) with a one-line description, info-grid (dataset, last-updated, owner, page), then a short paragraph of impact. CTA to the affected dashboard or dataflow.

### 3. Weekly report

Eyebrow: `WEEKLY REPORT · {{WEEK}}` · Title: top-level headline (e.g. "Bookings up 12% WoW") · Subtitle: executive summary (1-2 sentences).

Body: 2-3 KPI cards in a row (use a `<table>` with 3 `<td>`s, each a mini-info block with metric + delta), optional chart image (absolute https URL, `width="544"`), then 3-5 bullet takeaways using `<p>` elements (no `<ul>` — unreliable spacing in Outlook).

### 4. Onboarding handoff

Eyebrow: `ACCOUNT SETUP` · Title: `Welcome, {{NAME}}` · Subtitle: what was provisioned.

Body: info-grid listing resources granted (role, groups, key dashboards) with each resource link using the standard link component. Then a numbered next-steps section using `<p>` with a leading `<strong>1.</strong>` etc. CTA to the instance homepage.

### 5. Incident

Eyebrow: `INCIDENT · {{ID}}` · Title: the failure headline.

Body: status-banner (error), then two side-by-side info blocks (`<table>` with 2 `<td>`s): "What happened" (error snippet in mono inside a `#f2f2f2` box with 6px radius) and "Suggested remediation" (plain paragraph). Link to the failed dataflow execution.

---

## Style checklist before sending

Before calling `send_email`, verify the HTML body against this list:

- [ ] All CSS is inline (no `<style>` blocks, no CSS variables)
- [ ] Wrapper table is exactly 600px wide
- [ ] Font stack uses system sans on every text element
- [ ] Every color is a literal hex (not a token reference)
- [ ] Every `<a>` has `target="_blank"` and explicit color
- [ ] A preheader `<span>` exists just after `<body>`
- [ ] The footer says `sent via domo toolshed` in mono 11px `#787878`
- [ ] No emoji, no decorative images, no gradients
- [ ] Layout uses `<table>` — no `<div>` layout, no flex/grid
- [ ] Images have absolute https URLs + width/height + alt text
- [ ] Header eyebrow is UPPERCASE mono 11px

If any box is unchecked, fix it before sending.
