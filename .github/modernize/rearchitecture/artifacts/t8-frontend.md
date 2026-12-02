# t8 — Connected Writing Studio

## Summary

Completed approved task `008-connected-writing-studio`. The existing studio now sends the selected general, student/research, or professional mode and one-to-six-stage settings to the backend; it displays returned stage outputs and an original/revised comparison with word/character counts and an estimated reading time. Existing provider/model choices, Mistral, legacy `passes`, and optional advisory citation review remain available.

Progress is described as request-level status because the current API returns stages synchronously as one response; the UI does not claim per-stage live progress. Ollama-local versus configured OpenAI-cloud text handling is disclosed near the submit action.

## Changed Project Files

- `frontend/src/App.js` — construct the staged request from current mode/settings; add advanced language/style/preservation controls and output-length validation; show request status, provider error handling, original/revised metrics, reading-time estimate, stage outputs, and provider disclosure.
- `frontend/src/Responsive.css` — add responsive comparison panels, progress status, and accessible advanced-control styling.
- `frontend/src/App.test.js` — add tests for staged settings and six-stage output, mode payloads, validation, progress/errors, and existing provider/citation behavior.

`frontend/src/App.js` and `frontend/src/App.test.js` were also modified concurrently for t10 history integration. This task preserved those history changes; the full frontend test run includes those tests.

## Upstream Artifacts Consumed

- `.github/modernize/rearchitecture/artifacts/t3-backend.md` — staged humanize API options, mode names, stage range, compatibility aliases, and backend constraints.
- `.github/modernize/rearchitecture/artifacts/t3-backend-batch-report.yaml` — request validation and mocked API test/probe evidence.
- `.github/modernize/rearchitecture/artifacts/t7-frontend.md` — original studio and shell behavior to preserve.
- `.github/modernize/rearchitecture/artifacts/t7-frontend-batch-report.yaml` — prior frontend regression, build, and runtime baseline.
- `.github/modernize/rearchitecture/artifacts/t0-teamlead.md` — approved dependency graph, Mistral requirement, and safety constraints.
- `.github/modernize/humanizeai-product-expansion/plan.md` — existing behavior and scope/privacy boundaries.
- `.github/modernize/humanizeai-product-expansion/.metadata/tasks.json#008-connected-writing-studio` — approved acceptance requirements.

## Evidence Mapping

- `t3-backend.md#POST /api/humanize staged options` → `frontend/src/App.js#createHumanizePayload` → `frontend/src/App.test.js` asserts mapped mode, stages plus matching legacy `passes`, language, preservation, citation-review, and optional style/output-length fields.
- `tasks.json#008-connected-writing-studio requirements` → studio controls/results in `frontend/src/App.js` and responsive styles in `frontend/src/Responsive.css` → UI tests assert stage output, comparison metrics, reading time, progress announcement, validation, and provider errors.
- `t7-frontend.md#existing studio and citation-review behavior` → retained provider/model/tone/citation controls in `frontend/src/App.js` → regression tests cover defaults, Mistral, and opt-in advisory citation guidance.
- `plan.md#Scope and Safety Boundaries` and `t0-teamlead.md#Safety and Execution Constraints` → explicit local/cloud disclosure and preservation-first settings → no detector-evasion implementation, fabricated references, or live external provider requests.

## Test Results

- Command: `Set-Location frontend; $env:CI='true'; & npm.cmd test -- --watchAll=false --runInBand`
- Passed: 17
- Failed: 0
- Skipped: 0
- Failures: none
- Production build: `Set-Location frontend; & npm.cmd run build` — passed; Node emitted the CRA dependency deprecation notice `DEP0176` (`fs.F_OK`), with no React Hook warning in the final build.
- Runtime smoke: direct CRA startup on port `3012`; `GET http://localhost:3012` returned HTTP 200 and the page contained `HumanizeAI`. The server was stopped after the probe.
- Hygiene: `git --no-pager diff --check` passed; `frontend/build` and `frontend/node_modules` are ignored.

## Deferred / Issues

- No live OpenAI/Ollama call was made. Frontend API behavior was exercised with deterministic mocks; integrated backend/provider workflows remain for the overall verification task.
- Runtime smoke validates the frontend only; this task did not modify a backend endpoint.
- The final build emits a dependency deprecation notice from the existing CRA toolchain; it does not prevent compilation.
- `npm.cmd start` did not resolve `react-scripts` in the first smoke attempt; invoking `frontend/node_modules/.bin/react-scripts.cmd start` directly succeeded.
- No commit or push was made. Coordinator-owned `board.md` and the approved `tasks.json` were not edited.
