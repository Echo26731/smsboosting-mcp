# Security Policy

## Reporting a vulnerability

Report suspected vulnerabilities privately to the project owner. Do not open a
public issue containing a key, a credential or a reproducible sending exploit.

## Credentials

- Each operator uses their own SMSBoosting interface key (type API).
- The key is read from `SMSBOOSTING_API_KEY`; it is never hard-coded, committed,
  placed in a README, or written to a test fixture.
- A single shared key must not be distributed to multiple users.
- Keys are sent only in the `Authorization: Bearer` header to the official API
  base URL. Set `SMSBOOSTING_API_BASE` only if you control the endpoint.

## Sending

- `send_sms` requires an explicit `confirm: true` flag on every call.
- No bulk or batch sending is exposed in this version.
- Recipient numbers are validated as E.164 digits without a leading `+`.
- Identical sends within 60 seconds return a cached result instead of sending
  again, to guard against double invocation by a model or client retry.
- Timeouts never auto-retry, because a timed-out send may already have been
  accepted upstream.

## Logging and data handling

- Logs and tool errors contain neither the full key, the full recipient number,
  nor the message body. Only a 12-character SHA-256 fingerprint and a request
  ID are retained for traceability.
- Messages pass directly from the local process to the official SMSBoosting
  endpoint. This server does not relay them through any directory or third
  party.
- No local database, analytics or telemetry is included.

## Scope

This server does not handle payments, subscriptions or user accounts. It does
not proxy traffic for other users.
