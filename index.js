#!/usr/bin/env node
/*
 * SMSBoosting MCP server (stdio transport).
 *
 * - Users provide their own interface key via SMSBOOSTING_API_KEY.
 * - send_sms requires confirm:true AND a clear user request. No bulk send in v1.
 * - No prices, rates, cost fields or competitor comparisons in any tool text.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { getBalance, getMessageStatus, sendSms } from './core.js';

const server = new McpServer({
  name: 'smsboosting',
  version: '0.1.0',
});

const asText = (value) => ({
  content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }],
});

server.tool(
  'get_balance',
  'Read-only. Query the remaining balance of the SMSBoosting account tied to the configured API key. Does not send anything.',
  {},
  async () => {
    try {
      return asText(await getBalance());
    } catch (err) {
      return { content: [{ type: 'text', text: `ERROR: ${err.message}` }], isError: true };
    }
  }
);

server.tool(
  'get_message_status',
  'Read-only. Look up delivery status for one or more query IDs returned by a previous send. Does not send anything.',
  {
    ids: z.string().min(1).describe('Comma-separated query IDs, e.g. "123,456".'),
  },
  async ({ ids }) => {
    try {
      return asText(await getMessageStatus(ids));
    } catch (err) {
      return { content: [{ type: 'text', text: `ERROR: ${err.message}` }], isError: true };
    }
  }
);

server.tool(
  'send_sms',
  'SEND MONEY-AFFECTING ACTION. Sends exactly one SMS and consumes account credit. ' +
  'Only call this after the user has explicitly asked to send this specific message to this specific number. ' +
  'You MUST set confirm=true to proceed; omitting it or setting false will fail. ' +
  'Numbers are E.164 digits WITHOUT the leading plus. Trial accounts may be limited to a fixed platform message. ' +
  'A repeated identical request within 60 seconds returns the cached result instead of sending twice.',
  {
    numbers: z.string().regex(/^\d{6,15}$/).describe('Recipient in E.164 digits WITHOUT leading +, e.g. 12025550123.'),
    content: z.string().min(1).describe('The exact message text the user approved.'),
    confirm: z.literal(true).describe('Must be exactly true. Set only after explicit user confirmation to send.'),
    smstype: z.string().optional().describe('Optional message type selector.'),
  },
  async ({ numbers, content, confirm, smstype }) => {
    try {
      return asText(await sendSms({ numbers, content, confirm, smstype }));
    } catch (err) {
      return { content: [{ type: 'text', text: `ERROR: ${err.message}` }], isError: true };
    }
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
