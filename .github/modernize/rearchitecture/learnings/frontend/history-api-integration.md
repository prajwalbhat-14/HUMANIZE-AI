# History API Integration

Keep session persistence in a dedicated API client and map only the backend's allowlisted, non-secret fields from the UI.

## What Happened

HumanizeAI task t10 wired the history page to SQLite CRUD/search. The backend returns list summaries separately from full records; reopen must GET a single session to restore original/revised text and stage outputs. Browser PATCH/DELETE preflights also exposed that CORS method allowlists must match the API verbs.

## Takeaway

Use the shared `REACT_APP_API_URL` base URL and small service methods that unwrap `{sessions}`/`{session}` and surface backend errors. Save only `original_text`, `revised_text`, mode/tone/provider/model, and named stage outputs—never credentials. Keep history page requests and empty/error/loading states distinct from the existing draft editor; validate cross-origin mutation preflights as part of endpoint integration.

## History
- 2026-11-29 (HumanizeAI/t10): initial
