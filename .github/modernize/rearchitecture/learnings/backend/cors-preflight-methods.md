# CORS Preflight Method Allowlist

Flask-CORS must advertise every cross-origin API method the client uses, and `OPTIONS` returning 200 alone does not prove a preflight succeeds.

## What Happened

For HumanizeAI task t10.1, the history rename and delete routes worked, but the
browser's `PATCH` and `DELETE` preflights failed because Flask-CORS was
configured to advertise only `GET`, `POST`, and `OPTIONS`. Adding both verbs to
the existing API method allowlist fixed the issue without widening configured
origins. A regression test checked `Access-Control-Allow-Methods`; an isolated
local HTTP probe confirmed both preflights and the real history operations.

## Takeaway

When adding or connecting a cross-origin API operation, include its HTTP verb in
the resource's CORS method list. Test an `OPTIONS` request with `Origin` and
`Access-Control-Request-Method`, and assert that the response advertises that
verb; do not treat an HTTP 200 by itself as successful CORS preflight.

## History
- 2026-11-29 (HumanizeAI/t10.1): initial
