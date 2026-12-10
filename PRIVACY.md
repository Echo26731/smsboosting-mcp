# Privacy

## What this software processes

When a tool is invoked, the process handles:

- the operator's SMSBoosting interface key (from environment variable),
- an optional recipient number and message text supplied by the operator,
- optional query IDs used for status lookup.

## Where data goes

Tool calls are sent directly from the local process to the official SMSBoosting
API base URL (`https://login.smsboosting.com/sms-boot/sms/boosting/v1`).
No directory, registry or third-party relay receives message content or keys.

## What is stored

- Nothing is persisted to disk by the server.
- In memory only: a 60-second idempotency cache holding a hash fingerprint,
  request ID, timestamp and the result of a successful send. It is discarded
  when the process exits.
- No full numbers, message bodies or keys are written to logs.

## User responsibilities

- Use your own interface key; do not share one key across people.
- Only send to recipients you are permitted to contact under applicable law
  and carrier rules.
- Do not place secrets in tool arguments that a client may log.

## Third-party clients

The MCP client (for example Claude Desktop or Cursor) is a separate product
with its own data policy. This document does not cover how a client stores
conversation history.
