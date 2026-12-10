# Changelog

## 0.1.0 — 2026-12-10

Initial local implementation.

- Three MCP tools: `get_balance`, `get_message_status`, `send_sms`.
- Bearer authentication via `SMSBOOSTING_API_KEY` environment variable.
- `send_sms` requires explicit `confirm: true`; no bulk-send tool.
- 60-second idempotency cache to prevent duplicate sends.
- Timeout errors without auto-retry.
- Safe logging: fingerprint and request ID only.
- Network-free mock test suite (13 checks) and MCP protocol handshake verified.
- `openapi.yaml` describing the five existing REST endpoints.

**Not yet verified**: real API calls from this host (region-blocked egress),
and any cloud or end-user environment. Directory submission not yet performed.
