# t10 — Connected Writing History

## Status

Frontend history integration is implemented and its focused tests/build pass. **Task acceptance is blocked** by the upstream backend CORS configuration: browser preflights for session rename (`PATCH`) and delete (`DELETE`) do not return `Access-Control-Allow-Methods`. Backend has been notified; no backend-owned files were changed.

## Deliverables

- [t10-frontend-batch-report.yaml](./t10-frontend-batch-report.yaml) — task traceability, exact file list, validation, and blocker evidence.
- [checkpoints/t10-tasks-to-impl.yaml](./checkpoints/t10-tasks-to-impl.yaml) — task-to-implementation checkpoint; status remains blocked pending CORS correction.

## Frontend Changes

- `frontend/src/api/history.js` — API client for create, list/search, read, rename, and delete, using the existing configurable API base URL and backend response/error contract.
- `frontend/src/App.js` — history loading/search, explicit save-draft action, reopen and restore of writing/settings/stages, inline rename and confirmed delete, plus loading/success/error/empty states. Session requests include only allowlisted writing and non-secret settings; no credentials are sent.
- `frontend/src/Responsive.css` — responsive history forms, session cards, actions, and feedback styling.
- `frontend/src/api/history.test.js` — service URL, CRUD payload, encoding, and error-response tests.
- `frontend/src/App.test.js` — history workflow tests for draft/result saving, search, reopen, metadata/stage restoration, rename/delete, loading/error handling, alongside existing studio regression coverage.

The shared `App.js`, `App.test.js`, and `Responsive.css` also contain in-flight t8 writing-studio work; this task added history functionality without replacing that work.

## Upstream Artifacts Consumed

- `.github/modernize/rearchitecture/artifacts/t4-backend.md` — CRUD routes, field allowlist, response shapes, and session persistence contract.
- `.github/modernize/rearchitecture/artifacts/t7-frontend.md` — existing page shell, navigation, studio state, and accessible UI conventions.
- `.github/modernize/rearchitecture/artifacts/t7-frontend-batch-report.yaml` — existing shell test evidence and previous frontend file ownership.
- `.github/modernize/humanizeai-product-expansion/plan.md` — approved product scope, privacy, and behavior-preservation requirements.
- `.github/modernize/humanizeai-product-expansion/.metadata/tasks.json#010-connected-writing-history` — authoritative t10 requirements and acceptance criteria.
- `Pasted text #1.txt` (read-only brief) — product safety constraints; not edited.
- `.github/modernize/rearchitecture/learnings/frontend/app-shell-navigation.md` — use native accessible controls and keep the existing studio as the default.

## Evidence Mapping

- `t4-backend.md#API Contract` → `frontend/src/api/history.js` and `frontend/src/App.js`; the client implements the documented create/list-search/read/rename/delete routes and unwraps the documented response fields. Backend history tests passed (6/6).
- `t4-backend.md#API Contract` (allowlisted session fields and `stage_outputs`) → save/reopen handlers in `frontend/src/App.js`; UI tests verify original/revised text, provider/model/tone/mode, and stage outputs are saved/restored without credentials.
- `t7-frontend.md#Summary` and `t7-frontend.md#Changed Project Files` → history navigation integration and accessible page controls in `frontend/src/App.js`/`Responsive.css`; the existing writing studio remains intact and its full test suite passed.
- `tasks.json#010-connected-writing-history requirements` → UI/service tests cover save, search, reopen, rename, delete, empty/loading/success/error states. Live rename/delete remain blocked by the backend CORS mismatch below.

## Test Results

- Frontend tests: `Set-Location frontend; $env:CI='true'; & npm.cmd test -- --watchAll=false --runInBand`
  - Passed: 17
  - Failed: 0
  - Skipped: 0
- Frontend production build: `Set-Location frontend; & npm.cmd run build`
  - Result: passed; compiled successfully.
- Backend history API regression tests: `Set-Location backend; & .\venv\Scripts\python.exe -m unittest discover -s tests -p test_history.py -v`
  - Passed: 6
  - Failed: 0
  - Skipped: 0
- `git diff --check -- frontend/src/App.js frontend/src/App.test.js frontend/src/Responsive.css` — passed.
- `git check-ignore frontend/build frontend/node_modules` — both paths are ignored.
- CORS preflight probe using Flask test client with `Origin: http://localhost:3000`:
  - `OPTIONS /api/history/test-id`, requested method `PATCH`: HTTP 200, no `Access-Control-Allow-Methods` — **failed browser preflight**.
  - Same probe requesting `DELETE`: HTTP 200, no `Access-Control-Allow-Methods` — **failed browser preflight**.

## Blocker and Deferred Verification

- `backend/app.py` currently configures CORS methods as `GET`, `POST`, and `OPTIONS`; history rename and delete require `PATCH` and `DELETE`. Browser cross-origin preflight therefore blocks these UI actions. `[notify:backend]` and `[notify:coordinator]` were sent in the task output. Do not mark t10 complete until backend adds the required methods and both preflights are verified.
- No standalone API contract shell script or clarification endpoint list was present.
- No combined browser-to-backend session was launched in this task. Backend Flask test-client route tests and frontend service/UI tests were run independently; integrated runtime remains for t14.
- No live OpenAI/Ollama/paid-provider calls were made. No secrets were read, recorded, or sent.
- An initial npm invocation from repository root failed because `package.json` is under `frontend/`; later correct-directory tests/build passed. Early parallel verification also encountered temporarily incomplete `node_modules`; sequential reruns passed after the dependency tree stabilized.
- No commits or pushes were made. Generated `frontend/build` and `frontend/node_modules` remain ignored.
