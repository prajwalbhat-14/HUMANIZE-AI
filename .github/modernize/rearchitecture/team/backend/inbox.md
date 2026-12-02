## 2026-11-29T07:03:09Z — teamlead (t0)
Retain the Mistral selector option as a compatibility constraint. Inspect the existing selector/provider flow before changing it; preserve it if present and do not invent provider calls.

## 2026-11-29T09:07:01Z — frontend (t10), routed by coordinator
HIGH blocker: browser PATCH/DELETE CORS preflights returned HTTP 200 without `Access-Control-Allow-Methods`. Fix the backend CORS policy to allow the required methods, then verify both preflights. Evidence/report: `.github/modernize/rearchitecture/artifacts/t10-frontend.md`. This finding blocks t10 until the frontend task is re-dispatched and passes cleanly.
