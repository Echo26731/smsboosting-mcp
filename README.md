# SMSBoosting MCP Server

An MCP server exposing the SMSBoosting REST API as three tools. Each user
supplies their own interface key; no shared key is distributed and no key is
stored in this repository.

Commercial terms are handled person-to-person. This project contains no
prices, rate tables, cost fields or competitor comparisons.

## Directory listings

- [Glama MCP server listing](https://glama.ai/mcp/servers/enorayu/smsboosting-mcp) — browse tools, quality score and online inspector.

<a href="https://altern.ai/ai/smsboosting-mcp-server" target="_blank" rel="noopener"><img src="https://data.altern.ai/alternbadge.png" alt="Featured on Altern" width="200" height="43"></a>


## Tools

| Tool | Access | What it does |
|---|---|---|
| `get_balance` | read-only | Query remaining balance of the account tied to the configured key. |
| `get_message_status` | read-only | Look up delivery status by query IDs. |
| `send_sms` | credit-affecting | Send exactly one SMS. Requires explicit `confirm: true`. |

There is deliberately no bulk-send tool in v1.

## Install and run

```bash
npm install
SMSBOOSTING_API_KEY=<your interface key> node index.js
```

The server speaks MCP over stdio. Add it to a client (Claude Desktop, Cursor,
etc.) with the command `node` and `index.js` as the sole argument, and set
`SMSBOOSTING_API_KEY` in the client's server environment.

Create an interface key of type **API** in your SMSBoosting workspace. Numbers
are E.164 digits **without** the leading `+` (e.g. `12025550123`).

## Send safety

`send_sms` will refuse to send unless `confirm: true` is passed explicitly.
Pass it only after the user has clearly asked to send that exact message to
that exact number. A repeated identical request within 60 seconds returns the
cached result with `idempotent_replay: true` instead of sending again.

On timeout the tool errors without auto-retry: a timed-out send may already
have been accepted upstream, and retrying could duplicate delivery and
charging. Check send history before attempting again.

Trial accounts may be restricted to a fixed platform test message. That is an
account-tier restriction, not an integration limitation.

## Testing

```bash
npm test
```

The test suite mocks the HTTP layer and covers success, API failure, timeout,
invalid parameters, missing key, non-OK HTTP and the duplicate-send guard.
It uses no network and no real key.

Passing tests validate **logic only**. They are not evidence that the real API
is reachable from any given host.

## Network / verification status

- **Local mock**: verified (13 checks).
- **MCP protocol handshake**: verified (three tools registered and listed).
- **Local real API call**: not verified. This machine's egress IP is
  region-blocked by the SMSBoosting endpoint. A failure here does not mean the
  code is wrong.
- **Cloud / user environment**: not verified. Connectivity depends on the
  operator's egress. Verify with `get_balance` in the target environment
  before relying on `send_sms`.

Do not treat a directory listing as proof of cloud hosting or API reachability.
This project is not hosted by any directory; it runs in your own environment.

## Files

- `index.js` — MCP stdio server and tool registration.
- `core.js` — API calls, response unwrapping, confirmation, idempotency, safe logging.
- `test-mock.mjs` — network-free logic validation.
- `openapi.yaml` — the five real REST endpoints this server wraps.
- `SECURITY.md`, `PRIVACY.md`, `CHANGELOG.md` — policies and history.
