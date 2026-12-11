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

**Verification status**: the response envelope and the read-only `/balance`
and `/status` endpoints were confirmed against the live API from a browser
same-origin context. Node/curl egress on the build host is region-blocked, so
`send_sms` was exercised only in mock tests, not with a real send. Cloud and
end-user environments remain unverified; directory listings were submitted
separately after this release.
