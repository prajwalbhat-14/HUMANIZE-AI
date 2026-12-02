# Existing HumanizeAI Regression Test Stack

HumanizeAI's current regression tests should reuse Python `unittest` and the existing Create React App/Jest + React Testing Library setup.

## What Happened

For HumanizeAI task t1, backend test discovery uses `backend\venv\Scripts\python.exe -m unittest discover -s tests -v`; the frontend has `npm test` and already-declared React Testing Library dependencies. Mocking `humanizer.generate` keeps provider-specific tests deterministic and avoids live OpenAI/Ollama calls. React Testing Library verifies the citation toggle, submitted settings, and visible advisory wording without changing production code.

## Takeaway

Extend the existing runners rather than adding a second test framework. Check all processing stage prompts against shared preservation instructions, and scope UI assertions carefully when final and per-stage output intentionally repeat.

## History
- 2026-11-29 (HumanizeAI/t1): initial
