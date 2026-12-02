# Implementation Plan: HumanizeAI Product Expansion

**Project**: HumanizeAI

## Technical Framework

- **Languages**: Python (backend), JavaScript (frontend)
- **Frameworks**: Flask 3.0.3, React 18
- **Build tools**: pip, npm / Create React App
- **Database**: None currently; SQLite is in scope
- **Current AI providers**: OpenAI API and local Ollama
- **Existing tests**: Python `unittest`; frontend test/build scripts are defined

## Overview

HumanizeAI currently provides a responsive, single-page writing studio with a Flask
humanization endpoint, OpenAI/Ollama selection, tone and processing-pass controls,
and optional advisory citation-needs review. This plan expands those working paths
into a student/research and professional writing application while preserving their
current behavior and clearly communicating provider and privacy limitations.

Work is phased around preserving current behavior, adding backend capabilities,
connecting user-facing pages, and then validating the complete local application.
The product name remains **HumanizeAI**.

## Scope and Safety Boundaries

- Support legitimate clarity, grammar, tone, readability, and writing-quality
  improvement only. Do not design or optimize detector or plagiarism-check evasion.
- Preserve author meaning, quotations, citations, references, and technical terms.
  Citation guidance remains advisory; suggestions are not verified references.
- Keep local similarity heuristics distinct from citation issues and writing
  diagnostics. Any external similarity provider must be authorized, explicitly
  configured, and described with its limitations. Do not scrape Turnitin or claim
  to reproduce its proprietary score.
- Keep API keys in environment configuration, out of the frontend, SQLite, logs,
  and version control. Explain when writing is sent to a cloud provider.
- Do not add or commit `.env`, virtual environments, dependency folders, generated
  builds, or Ollama model files.

## Phases and Acceptance Gates

1. **Preserve and establish the baseline** — retain `/api/health`, `/api/humanize`,
   current provider/tone/pass behavior, output presentation, and the optional
   citation review; extend regression coverage before broad changes.
2. **Build backend capabilities** — provide validated modular API areas for
   multi-stage editing, settings, diagnostics/originality, SQLite history, and
   document export. Keep features independently testable.
3. **Deliver connected user workflows** — expand the responsive React experience
   into the requested pages and modes, connecting controls to real backend
   behavior rather than placeholder data.
4. **Complete local operation and user guidance** — provide safe Windows start and
   stop flows, configuration/privacy documentation, and clear external-provider
   setup requirements.
5. **Verify the integrated product** — run automated tests, frontend build, API
   and runtime smoke checks, and startup/stop checks. Mock unavailable paid or
   user-configured services; report them as deferred rather than claiming they
   were exercised.

The bounded implementation tasks, acceptance criteria, and prerequisite graph are
in [`.metadata/tasks.json`](.metadata/tasks.json).

## Repository Findings and Existing Behavior to Preserve

- At planning time, `main` was clean and aligned with `origin/main`. Recent history
  includes `0bc302e` (“Add optional citation guidance review”) and
  `3681ac1` (“Add HumanizeAI app and responsive layout”).
- The existing workflow lives in `backend/app.py`, `backend/humanizer.py`,
  `backend/model_handler.py`, `frontend/src/App.js`, and
  `frontend/src/api/humanize.js`. It supports OpenAI and local Ollama, three
  processing passes, five tones, a responsive single-page studio, and copy output.
- The recently added optional citation feature is implemented by
  `review_citation_needs()` in `backend/humanizer.py`, with the opt-in request and
  advisory results in `backend/app.py` and `frontend/src/App.js`. Its behavior is
  covered by `backend/tests/test_app.py` and
  `backend/tests/test_humanizer.py`. Preserve its opt-in nature and its explicit
  disclaimers that it does not verify references or check plagiarism.
- `backend/requirements.txt` lists Flask, Flask-Cors, python-dotenv, OpenAI, and
  requests. `frontend/package.json` defines React 18 and `start`, `build`, and
  `test` scripts. SQLite, history, exports, and the requested page set are not
  present in the inspected tracked files.
- The current `.gitignore` excludes `.env`, `backend/venv/`, Python bytecode,
  `frontend/node_modules/`, and `frontend/build/`. Preserve these protections and
  ensure added local/model-generated data are not tracked.

## Validation and Deferred External Configuration

The final verification phase must report actual command outcomes for backend
tests, frontend tests/build, backend health and representative API flows, and
Windows startup/stop checks. It must not claim tests or runtime validation before
they have been run. Verify provider paths with mocks or local Ollama where
available; a real OpenAI request requires the user's configured key and a real
authorized similarity-provider check requires that provider's account,
configuration, and consent. Those external checks are deferred until explicitly
configured. Local phrase/overlap heuristics must be labeled as limited indicators,
not as an external plagiarism service or definitive plagiarism finding.
