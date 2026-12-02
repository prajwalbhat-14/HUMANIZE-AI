# t5 — Originality Indicators and Writing Diagnostics

## Status

Completed the approved backend task `005-originality-and-writing-diagnostics`.
The APIs provide deterministic local writing-review signals, opt-in advisory
citation guidance, and an external-provider boundary that is inactive unless
an authorized adapter is explicitly configured and the request gives consent.

## API Contract

- `POST /api/originality/analyze` accepts `original_text`, `revised_text`
  (or a single `text`), optional boolean `review_citations`, and optional
  boolean `external_provider_consent`.
- Results label local analysis as `local_heuristic`, report repeated phrases,
  exact passages shared by supplied versions, and a unique-word overlap
  percentage with its method and limitations. They do not search external
  sources or claim to determine plagiarism or AI authorship.
- Citation-needs guidance remains opt-in, advisory, and deterministic. It
  points out possible quoted material and source-worthy claims without
  creating or verifying references.
- `POST /api/diagnostics/analyze` accepts `text` and optional `language`.
  Results provide counts, approximate English readability where applicable,
  and explainable findings with suggestions for repetition, sentence
  openings, transitions, filler, sentence length/variation, clarity, and
  paragraph flow.
- External comparison has no bundled provider implementation. It reports
  whether configuration/adapter/consent is missing, requires both text
  versions, and exposes provider disclosure and limitations before sharing.
  No paid or external provider call was made.

## Changed Files

- `backend/app.py` — register the analysis blueprint and an empty provider
  adapter registry.
- `backend/config.py` — validate optional `SIMILARITY_PROVIDER` identifier;
  default remains unconfigured.
- `backend/.env.example` — document the optional provider identifier and the
  absence of a bundled adapter.
- `backend/routes/analysis.py` — add bounded, validated originality and
  diagnostics endpoints with generic provider errors.
- `backend/services/analysis.py` — add local similarity, repeated-phrase,
  citation-advice, readability, and writing-diagnostic heuristics.
- `backend/services/similarity_provider.py` — define the explicitly
  configured, authorization/disclosure/limitations/consent-gated adapter
  boundary; no external implementation is included.
- `backend/tests/test_analysis.py` — add deterministic service/API,
  validation, advisory, and provider-consent tests.
- `backend/tests/test_config.py` — cover the safe default and validation for
  the optional provider identifier.

## Upstream Artifacts Consumed

- `.github/modernize/rearchitecture/artifacts/t2-backend.md` — app-factory,
  blueprint, validation, privacy, and safe-error conventions.
- `.github/modernize/rearchitecture/artifacts/t3-backend.md` — staged editing
  and citation-preservation contract; existing citation review remains opt-in.
- `.github/modernize/rearchitecture/artifacts/t0-teamlead.md` — retained
  Mistral selector and product safety constraints.
- `.github/modernize/humanizeai-product-expansion/plan.md` — local heuristics
  are limited indicators; provider integrations require explicit
  configuration and must not be presented as definitive.
- `.github/modernize/humanizeai-product-expansion/.metadata/tasks.json#005-originality-and-writing-diagnostics`
  — authoritative task requirements and acceptance criteria.
- `C:\Users\prajw\AppData\Roaming\Code\agentSessionData\371ee856-b44c-4ea9-8550-a77b141a3f6a\attachments\213e464b-9ec6-4f7b-bdb4-1b51dd3b8e0f\Pasted text #1.txt`
  — read-only originating brief and safety requirements.

## Evidence Mapping

- `tasks.json#005-originality-and-writing-diagnostics requirements: original/revised comparison, repeated phrases, and possible matching passages`
  → `backend/services/analysis.py::analyze_originality`; deterministic
  assertions in `backend/tests/test_analysis.py` and live HTTP probe
  `POST /api/originality/analyze` returned 200 with `local_heuristic`.
- `tasks.json#005-originality-and-writing-diagnostics requirements: advisory citation guidance and no fabricated/verified references`
  → `backend/routes/analysis.py::originality_analysis` and
  `backend/services/analysis.py::citation_guidance`; opt-in, quoted-material,
  cited-quote, and claim-advice tests pass; existing `/api/humanize`
  citation-review behavior remains unchanged in the passing regression suite.
- `tasks.json#005-originality-and-writing-diagnostics requirements: repetition, transitions, filler, variation, readability, clarity, paragraph flow`
  → `backend/services/analysis.py::analyze_diagnostics`; deterministic finding
  tests pass and live HTTP probe `POST /api/diagnostics/analyze` returned 200.
- `tasks.json#005-originality-and-writing-diagnostics requirements: explicit authorized-provider configuration, disclosure, consent, and limits`
  → `backend/config.py`, `backend/services/similarity_provider.py`, and
  provider-gating tests; no configured provider or network integration was
  used. Missing adapter, missing consent, missing comparison, and enabled
  adapter paths are covered.
- `t2-backend.md#Validated Modular Backend Foundation` and
  `t3-backend.md#Staged Writing and Style Configuration`
  → app-factory/blueprint wiring and compatibility checks; the complete
  backend test suite passes, including the existing citation-review tests.

## Test Results

- Command: `Set-Location backend; & .\venv\Scripts\python.exe -m unittest discover -s tests -v`
- Passed: 54
- Failed: 0
- Skipped: 0
- Syntax command: `Set-Location backend; & .\venv\Scripts\python.exe -m compileall -q app.py config.py database.py humanizer.py routes services tests`
  — exit code 0.
- Runtime probes against the local Flask server:
  - `GET /api/health` — 200.
  - `POST /api/originality/analyze` — 200; local heuristic, provider
    `not_configured`, opt-in citation guidance returned.
  - `POST /api/diagnostics/analyze` — 200; local heuristic findings returned.
- `git --no-pager diff --check` — passed.
- All provider tests use a local fake adapter. No external API, credential,
  paid service, or live similarity provider was accessed.

## Deferred / Issues

- External similarity provider adapter implementation, authorization,
  provider-specific disclosures, and actual provider behavior remain deferred
  until an authorized provider is explicitly selected and configured.
- The frontend connection and presentation of these contracts belongs to
  approved task `009-connected-analysis-pages`; full integrated frontend and
  runtime validation belongs to `014-integrated-build-and-runtime-verification`.
- The existing citation review remains advisory; no reference validity or
  source support is verified.
- The approved `tasks.json` defines requirements but no mutable status field;
  coordinator-owned `board.md` was not edited.
- No commit or push was made.

## Deliverables

- [t5-backend-batch-report.yaml](./t5-backend-batch-report.yaml) — structured
  implementation traceability and test results.
- [checkpoints/t5-tasks-to-impl.yaml](./checkpoints/t5-tasks-to-impl.yaml) —
  task-to-code checkpoint.
