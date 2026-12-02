## [t7] Built responsive application shell
- Codebase/domain discoveries: `frontend/src/App.js` already contains the production writing/citation interaction; preserve it in place. The existing React app uses Create React App and has responsive CSS in `Responsive.css`.
- Wrong assumptions and corrections: npm scripts must run from `frontend/`; running from repository root returns ENOENT. Port 3000 was occupied, so runtime smoke used isolated port 3011 and did not stop the existing listener.
- Debugging dead-ends and what actually worked: `npm.ps1` was blocked by execution policy; invoking `npm.cmd` from PowerShell works. The isolated CRA server returned HTTP 200 and was stopped.
- Techniques/patterns worth reusing: use native nav buttons and `aria-current`; retain existing studio UI as default; map mode entries only to tones already supported by the API; be explicit when downstream pages are not yet API-connected.
- Learnings consumed: (none)

## [t8] Connected the writing studio to staged editing
- Codebase/domain discoveries: `POST /api/humanize` accepts `mode`, `stages` 1–6, legacy `passes`, preservation/style options, and returns all stage outputs under `passes`; the UI can report only request-level progress because the API is synchronous.
- Wrong assumptions and corrections: Advanced style controls add textboxes to the document, so tests should select the writing editor by its accessible label rather than assuming it is the only textbox. Use the exact CRA binary path for the HTTP smoke test when `npm.cmd start` fails to resolve `react-scripts`.
- Debugging dead-ends and what actually worked: The first UI test run exposed selector ambiguity introduced by advanced controls; accessible-label queries restored deterministic tests. The direct `react-scripts.cmd start` server on port 3012 returned HTTP 200; it was stopped after probing.
- Techniques/patterns worth reusing: Map UI modes to backend contract values; send matching `stages` and `passes` to preserve the legacy API seam; omit optional style values until users customize them; preserve Mistral and citation review defaults.
- Learnings consumed: [frontend/app-shell-navigation]

## [t10] Connected writing history UI (blocked by backend CORS)
- Codebase/domain discoveries: The history API returns summary records for list/search and full original/revised text plus `stage_outputs` for a single-session read. History mutations use PATCH and DELETE.
- Wrong assumptions and corrections: A 200 response to an OPTIONS preflight alone does not mean the browser may proceed; `Access-Control-Allow-Methods` must explicitly include the requested method. Current backend preflights omit both PATCH and DELETE.
- Debugging dead-ends and what actually worked: Early frontend test/build attempts ran while the ignored `node_modules` tree was being replaced and failed to resolve packages. Re-running sequentially after it stabilized produced 17 passing frontend tests and a successful production build.
- Techniques/patterns worth reusing: Keep history CRUD in a focused API module, persist only the allowlisted session fields, restore stage output into the existing results view, and make deletion a two-step user-controlled action. Use `useCallback` for an effect-triggered refresh function so lint can verify stable dependencies.
- Learnings consumed: [frontend/app-shell-navigation]

## [t11] Connected document export controls
- Codebase/domain discoveries: `POST /api/export` accepts either `{format, text}` for current writing or `{format, session_id, selection}` for saved original/revised content and responds with an attachment blob plus filename.
- Wrong assumptions and corrections: the React development server did not start because the installed webpack-dev-server rejects `onAfterSetupMiddleware`; production compilation still passed, and the built static bundle returned HTTP 200.
- Debugging dead-ends and what actually worked: An early full-suite attempt hit one diagnostics wording assertion during concurrent UI changes, but subsequent complete runs passed. Export service tests and full UI regressions passed; Flask test-client probes verified generated TXT/DOCX/PDF responses, and a temporary static server was used for the built frontend HTTP smoke.
- Techniques/patterns worth reusing: Keep a dedicated API module for binary downloads, forward exact selected text or saved-session selectors without rewriting content, use backend Content-Disposition with a safe fallback filename, and expose async download outcomes with `role=status`/`role=alert`.
- Learnings consumed: [frontend/app-shell-navigation, frontend/staged-editor-payload-compatibility]

## [t9] Connected analysis and diagnostics pages
- Codebase/domain discoveries: The review API uses `POST /api/originality/analyze` and `POST /api/diagnostics/analyze`; originality returns local heuristics plus citation guidance, and provider status distinguishes unconfigured/unavailable from an authorized adapter that requires consent.
- Wrong assumptions and corrections: Consent disclosure appeared twice when both the prompt and result card rendered the same status; keep the authorized disclosure in the consent prompt, then render the provider result only after the external comparison completes. Initial UI assertions were too specific to placeholder wording; align them to the new user-visible behavior.
- Debugging dead-ends and what actually worked: React Testing Library caught duplicated disclosure and text-query ambiguity; focused assertions for the new contract resolved these. The Flask server on an isolated port allowed direct API/CORS verification and was stopped with its temporary SQLite file removed.
- Techniques/patterns worth reusing: Keep review API calls in a dedicated `REACT_APP_API_URL` client; show external disclosure only after the backend reports `consent_required`, bind consent to the same unchanged input pair, and never send external consent by default. Label citation guidance advisory and keep original/revised text untouched.
- Learnings consumed: [frontend/app-shell-navigation, frontend/history-api-integration, frontend/staged-editor-payload-compatibility]
