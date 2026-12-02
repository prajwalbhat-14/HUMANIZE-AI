# t6 — TXT, DOCX, and PDF Export

## Summary

Completed approved task `006-document-export`. The backend exposes `POST /api/export` for validated direct text or selected original/revised content from an existing history session. TXT output is UTF-8 and unchanged; DOCX and PDF translate explicit Markdown headings and reference sections into document formatting while retaining citation text. Generated files are streamed from memory and marked `no-store`.

## Deliverables

- [t6-backend-batch-report.yaml](./t6-backend-batch-report.yaml) — task traceability, API contract, exact changed files, tests, and runtime probes.
- [checkpoints/tasks-to-impl.yaml](./checkpoints/tasks-to-impl.yaml) — implementation checkpoint extended with t6.

## Changed Files

- `backend/app.py` — register the export blueprint in the application factory.
- `backend/routes/export.py` — validate direct or saved-session export requests and return attachment responses.
- `backend/services/document_exporter.py` — render TXT, DOCX, and PDF in memory with heading and reference formatting.
- `backend/requirements.txt` — add `python-docx` and `reportlab`.
- `backend/tests/test_export.py` — cover validation, direct/saved selection, UTF-8 TXT, DOCX structure/citation formatting, and PDF output.

## Upstream Artifacts Consumed

- `.github/modernize/rearchitecture/artifacts/t2-backend.md` — app factory, blueprint, request validation, and privacy/error-handling conventions.
- `.github/modernize/rearchitecture/artifacts/t3-backend.md` — existing writing/citation behavior and integrity requirements to preserve.
- `.github/modernize/humanizeai-product-expansion/plan.md` — project-wide behavior, privacy, and validation constraints.
- `.github/modernize/humanizeai-product-expansion/.metadata/tasks.json#006-document-export` — authoritative export requirements and acceptance criteria.
- Read-only `Pasted text #1.txt` attachment — suggested backend exporter structure and citation-preservation constraints; not edited.

## Evidence Mapping

- `tasks.json#006-document-export requirements` → `backend/routes/export.py` and `backend/services/document_exporter.py`; `test_export.py` verifies all three formats, validation, saved original/revised selection, headings, and representative references.
- `t2-backend.md#Validated Modular Backend Foundation` → export blueprint registration and bounded request handling; full backend tests and live HTTP probes pass.
- `t3-backend.md#Existing API Compatibility` and `#Scope and Safety Boundaries` → editing/citation endpoints were not changed; existing citation-review and Mistral compatibility tests remain passing in the full suite.

## Test Results

- Command: `Set-Location backend; & .\venv\Scripts\python.exe -m unittest discover -s tests -v`
- Passed: 55
- Failed: 0
- Skipped: 0
- Focused export command: `Set-Location backend; & .\venv\Scripts\python.exe -m unittest tests.test_export -v` — 9 passed, 0 failed.
- Syntax check: `Set-Location backend; & .\venv\Scripts\python.exe -m compileall -q app.py config.py database.py humanizer.py model_handler.py routes services tests` — exit code 0.
- Live local HTTP probes: `/api/health` 200; `/api/export` TXT, DOCX, and PDF each 200 with expected MIME types/signatures; saved-session original export 200; history create 201. Probe server was stopped afterward.
- `git --no-pager diff --check` — passed (Git emitted only existing LF/CRLF normalization warnings).

## Deferred / Issues

- Frontend controls/download wiring remain assigned to t11; the API contract was sent to the frontend role.
- Integrated frontend build, startup/stop workflow, and cross-product verification remain assigned to later tasks.
- Dependency CVE review for the new manifest entries remains assigned to t15.
- PDF creation, Unicode input, valid PDF signature, and the rendered paragraph story's reference text/hanging-indent formatting were tested. No independent PDF reader was available to extract text from the final rendered bytes; DOCX reference text and hanging-indent formatting were asserted directly.
- No OpenAI, Ollama, paid similarity, or other external provider was called. Export does not edit content, add citations, or persist generated files.
- The coordinator-owned `board.md` was read only and not modified.
