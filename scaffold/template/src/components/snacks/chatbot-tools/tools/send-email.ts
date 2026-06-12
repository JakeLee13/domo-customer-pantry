// `send_email` — example WRITE/ACTION tool. Demonstrates the Code Engine
// pattern: some Domo capabilities have no iframe path, so the tool routes
// through a CE function the consumer deploys + wires.
//
// ─── WIRING (consumer side) ────────────────────────────────────────────
//
// 1. Deploy the `sendEmail` CE function in your Domo instance:
//      More > Workflows > Code Engine > <agent package> > Add Function
//
//    Function name: sendEmail
//    Inputs: to (text), subject (text), body (text)
//    Output: result (text)
//    Body:
//      const codeengine = require('codeengine');
//      async function sendEmail(to, subject, body) {
//        if (!to || !subject || !body) {
//          throw new Error('to, subject, and body are required');
//        }
//        const response = await codeengine.sendRequest(
//          'post',
//          'api/content/v1/notifications/email',
//          {
//            recipients: [to],
//            subject,
//            body,
//          },
//          null,
//          'application/json',
//        );
//        return JSON.stringify(response ?? { ok: true });
//      }
//
//    Save & Deploy. Note the exact CE package ID for the next step.
//
// 2. Add the package mapping to `public/manifest.json`:
//
//      "packageMapping": [
//        {
//          "alias": "sendEmail",
//          "parameters": [
//            { "alias": "to",      "type": "text", "nullable": false, "isList": false, "children": null },
//            { "alias": "subject", "type": "text", "nullable": false, "isList": false, "children": null },
//            { "alias": "body",    "type": "text", "nullable": false, "isList": false, "children": null }
//          ],
//          "output": { "alias": "result", "type": "text", "children": null }
//        }
//      ]
//
// 3. Publish. Then, in the Domo UI, open the design and wire the `sendEmail`
//    alias to the CE function deployed in step 1. (This step is required
//    per-card — manifest mapping alone isn't enough.)
//
// 4. To add more action tools, repeat the pattern: one CE function per
//    action, one alias in `packageMapping`, one tool file like this one.
//
// ─── WHY THIS IS THE CE PATH ───────────────────────────────────────────
//
// Email sending isn't an iframe-accessible primitive — Domo doesn't expose
// `/domo/email/v1/send` or similar. Server-side actions (email, AppDB
// writes, workflow triggers, dataset uploads, external API calls) all need
// CE because the iframe session is read-mostly.
//
// Reads — datasets, current user, AppDB queries — get the iframe path.
// Writes/actions — email, dataset upload, external HTTP — get the CE path.

import Domo from 'ryuu.js';

import type { ToolDefinition, ToolHandler } from '../types';

export const SEND_EMAIL_TOOL: ToolDefinition = {
  name: 'send_email',
  description:
    'Send an email from the app. Use this when the user explicitly asks to email a person, report, or alert. Always confirm intent before sending unless the user said "send" or "email" directly. Body supports plain text only (no HTML).',
  parameters: {
    type: 'object',
    properties: {
      to: {
        type: 'string',
        description: 'Recipient email address.',
      },
      subject: {
        type: 'string',
        description: 'Email subject line.',
      },
      body: {
        type: 'string',
        description: 'Email body. Plain text. Keep it concise.',
      },
    },
    required: ['to', 'subject', 'body'],
  },
};

export const sendEmailHandler: ToolHandler = async (input) => {
  const to = typeof input.to === 'string' ? input.to.trim() : '';
  const subject = typeof input.subject === 'string' ? input.subject.trim() : '';
  const body = typeof input.body === 'string' ? input.body : '';

  if (!to || !subject || !body) {
    return 'Error: to, subject, and body are all required.';
  }
  if (!to.includes('@')) {
    return `Error: "${to}" doesn't look like a valid email address.`;
  }

  try {
    const result = await Domo.codeEngine<string>('sendEmail', { to, subject, body });
    return `Sent email to ${to}. Subject: "${subject}". CE response: ${result}`;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return `Error sending email to ${to}: ${msg}`;
  }
};
