# t11 — Connected Document Export Controls

## Summary

Connected current studio text and saved-history selections to the backend `/api/export` endpoint for TXT, DOCX, and PDF. The UI downloads the backend response as-is, preserves user-selected text and citation strings, and displays accessible success and error feedback.

## Deliverables

- [t11-frontend-batch-report.yaml](./t11-frontend-batch-report.yaml) — task traceability, API contract mapping, changed files, and verification.
- [checkpoints/tasks-to-impl.yaml](./checkpoints/tasks-to-impl.yaml) — implementation checkpoint extended with t11.

## Exact Changed Project Files

- `frontend/src/api/export.js` — JSON POST client for `/api/export`; returns the generated blob and a sanitized response filename and surfaces backend errors.
- `frontend/src/api/export.test.js` — service tests for request payloads, attachment metadata, fallback filename, and validation error.
- `frontend/src/App.js` — current-draft/original/revised controls, saved-session original/revised controls, browser download handling, and accessible feedback.
- `frontend/src/Responsive.css` — styling for export controls, notices, and narrow screens.
- `frontend/src/App.test.js` — UI-to-service and browser-download regression tests.

## Upstream Artifacts Consumed

- `.github/modernize/rearchitecture/artifacts/t6-backend.md` — export API contract and supported selection/format behavior.
- `.github/modernize/rearchitecture/artifacts/t6-backend-batch-report.yaml` — backend endpoint validation and generated file evidence.
- `.github/modernize/rearchitecture/artifacts/t7-frontend.md` — existing UI shell, preserved writing and citation behavior.
- `.github/modernize/humanizeai-product-expansion/plan.md` — approved behavior, privacy, and citation-integrity constraints.
- `.github/modernize/humanizeai-product-expansion/.metadata/tasks.json#011-connected-document-exports` — task acceptance criteria.
- Read-only `Pasted text #1.txt` attachment — relevant formatting and citation-preservation boundaries; not edited.

## Evidence Mapping

- `tasks.json#011-connected-document-exports` → `App.js`, `api/export.js`, and `App.test.js`: current text posts `{format, text}`; saved writing posts `{format, session_id, selection}`; TXT, DOCX, and PDF actions are exposed and tested.
- `t6-backend.md#POST /api/export` → `api/export.js` and `api/export.test.js`: JSON request, response blob, attachment filename, and server validation errors follow the backend contract.
- `tasks.json#011-connected-document-exports accessible feedback` → `App.test.js`: the returned blob and filename reach the download link and export failures render as `role="alert"`.
- `t6-backend-batch-report.yaml#verification.endpoint_probes` → backend route probes: Flask test-client requests returned 200 with expected MIME types and TXT/DOCX/PDF signatures; TXT bytes were unchanged.
- `t7-frontend.md#Test Results` → full frontend test run: existing Mistral, citation-review, and writing-studio regression tests passed.

## Test Results

- Command: `Set-Location frontend; $env:CI='true'; & npm.cmd test -- --watchAll=false --runInBand`
- Passed: 30
- Failed: 0
- Skipped: 0
- An earlier full-suite attempt failed one diagnostics wording assertion; subsequent full-suite runs passed all 30 tests.
- Focused export tests: 6 passed, 0 failed (`--testNamePattern=export`; 24 unrelated tests skipped by filter).
- Build: `Set-Location frontend; & npm.cmd run build` — passed.
- Backend export route: Flask test-client probes for TXT, DOCX, and PDF — each returned 200 with the expected MIME type, attachment filename, and valid output signature; TXT was byte-exact.
- Production bundle smoke: temporary static server GET `/` returned HTTP 200 and was stopped.

## Findings and Deferred Items

- The React development server could not start: installed webpack-dev-server rejects the `onAfterSetupMiddleware` option. The optimized build and static production-bundle HTTP smoke passed. No dependency or server configuration was changed in this frontend task.
- Build output remains in the existing ignored `frontend/build/` directory; `frontend/node_modules/` is also ignored by the existing `.gitignore`.
- Full browser-to-live-backend download was not exercised; UI/service behavior and the backend export route were tested separately. The backend export endpoint was also live-probed in dependency task t6.
- No OpenAI, Ollama, similarity, or paid provider calls were made. No backend code, provider behavior, citation review, or source text was changed. No commits or pushes were made.
