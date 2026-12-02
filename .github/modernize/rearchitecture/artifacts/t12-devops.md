# t12 — Safe Windows Startup and Shutdown

## Summary

Completed approved task `012-windows-start-stop-lifecycle`. The launcher now prepares and validates local dependencies/configuration, initializes SQLite, starts the Flask and React services in separately tracked PowerShell windows, and opens the browser only after readiness. Shutdown validates each launch-window PID, unique run marker, and process start time, then stops only that verified process tree. Existing services occupying the default ports were left untouched; optional port parameters allow isolated local runs.

## Deliverables

- [t12-devops-batch-report.yaml](./t12-devops-batch-report.yaml) — task traceability, exact files, validation results, and caveats.
- [checkpoints/t12-tasks-to-impl.yaml](./checkpoints/t12-tasks-to-impl.yaml) — implementation and verification checkpoint.

## Changed Project Files

- `Run-HumanizeAI.ps1` — runtime checks, conditional setup from pinned manifests/lockfile, configuration and SQLite initialization, port-collision checks, tracked service windows, backend/frontend readiness polling, matching local CORS/API settings for configurable ports, optional browser launch, and configurable ports.
- `Stop-HumanizeAI.ps1` — stop only launch windows whose PID, image, unique HumanizeAI run marker, and recorded start time match; terminate their descendants leaf-first and retain state when identity is uncertain.
- `.gitignore` — excludes `.humanizeai/` runtime metadata and dependency-signature markers.
- `tests/Run-HumanizeAI.Tests.ps1` — PowerShell syntax, readiness ordering, and unrelated-process safety tests.

## Upstream Artifacts Consumed

- `.github/modernize/rearchitecture/artifacts/t4-backend.md` — SQLite initialization behavior and backend readiness/API contract.
- `.github/modernize/rearchitecture/artifacts/t7-frontend.md` — frontend shell readiness and preservation boundaries.
- `.github/modernize/rearchitecture/artifacts/t0-teamlead.md` — approved dependency graph and safety constraints.
- `.github/modernize/humanizeai-product-expansion/plan.md` — local operation, privacy, and Windows validation expectations.
- `.github/modernize/humanizeai-product-expansion/.metadata/tasks.json#012-windows-start-stop-lifecycle` — authoritative startup/shutdown requirements.
- Read-only user brief `Pasted text #1.txt` — startup instructions and safety constraints; not modified.

## Evidence Mapping

- `tasks.json#012-windows-start-stop-lifecycle: check runtimes, install dependencies, initialize SQLite, validate configuration` → `Run-HumanizeAI.ps1`; isolated startup completed, configuration/schema initialization succeeded, and both dependency managers returned success.
- `tasks.json#012-windows-start-stop-lifecycle: start separate services, wait for readiness, open browser after readiness` → separate marked PowerShell windows and health/readiness polling in `Run-HumanizeAI.ps1`; backend returned HTTP 200 on port 5077 and frontend returned HTTP 200 on port 3077 before the launcher completed.
- `tasks.json#012-windows-start-stop-lifecycle: stop only this application's processes` → ownership verification and process-tree cleanup in `Stop-HumanizeAI.ps1`; its runtime stop removed the smoke-test listeners while preserving the pre-existing default-port process IDs.
- `t4-backend.md#API Contract` and `t4-backend.md#Test Results` → database initialization and `GET /api/health` startup check; health returned 200 without provider calls.
- `t7-frontend.md#Summary` and `t7-frontend.md#Test Results` → React app readiness check; frontend returned 200 after backend readiness.
- `tasks.json#012-windows-start-stop-lifecycle: keep local dependencies/data untracked` → `.gitignore`; `git check-ignore` accepted `.humanizeai/`, backend `.env`/venv/SQLite, frontend `node_modules`/build, and Ollama model paths.

## Test Results

- Pester command: `& powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Import-Module Pester; Invoke-Pester -Script '.\tests\Run-HumanizeAI.Tests.ps1' -PassThru"`
  - Passed: 3
  - Failed: 0
  - Skipped: 0
- PowerShell parser validation of `Run-HumanizeAI.ps1`, `Stop-HumanizeAI.ps1`, and the Pester test file: passed (0 parser errors).
- Runtime startup command: `& powershell.exe -NoProfile -ExecutionPolicy Bypass -File '.\Run-HumanizeAI.ps1' -NoBrowser -BackendPort 5077 -FrontendPort 3077`
  - Exit code: 0.
  - Backend `GET /api/health`: HTTP 200.
  - Frontend `/`: HTTP 200.
  - SQLite schema initialized; no cloud/provider credentials were displayed or used.
- CORS probe: `Invoke-WebRequest -Uri 'http://127.0.0.1:5077/api/health' -Headers @{Origin='http://localhost:3077'} -UseBasicParsing`
  - HTTP 200; `Access-Control-Allow-Origin` matched `http://localhost:3077`.
- Runtime shutdown command: `& powershell.exe -NoProfile -ExecutionPolicy Bypass -File '.\Stop-HumanizeAI.ps1'`
  - Exit code: 0; tracked process tree stopped, temporary ports no longer listened, state file removed.
  - The pre-existing processes on default ports 5000 and 3000 remained running and were not terminated.
- Default-port launch safety check: the launcher refused startup because ports 5000 and 3000 were already occupied; this is intentional collision protection. No existing process was adopted or stopped.
- `git diff --check`: passed.
- `git check-ignore` verified `.humanizeai/`, `.env`, virtualenv, `node_modules`, generated build, SQLite data, and Ollama model paths are ignored.
- `npm ci` reported 29 dependency advisories (9 low, 4 moderate, 16 high); dependency remediation remains assigned to t15. The existing pip environment also emitted a warning about an incomplete `~ip-26.2.1.dist-info` remnant, although dependency installation and `pip check` succeeded.

## Deferred / Boundaries

- Full frontend/backend product test suites and production build are outside t12 and remain for integrated verification t14.
- No OpenAI or external similarity-provider request was made.
- Default ports are still 5000 and 3000; if already occupied, use `-BackendPort <port> -FrontendPort <port>` or stop the existing service yourself. The launcher intentionally does not kill or reuse unrelated processes.
- The coordinator owns `board.md`; it was not edited. No commit or push was made.
