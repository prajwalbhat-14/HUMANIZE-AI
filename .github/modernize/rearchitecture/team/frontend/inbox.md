## 2026-11-29T07:03:09Z — teamlead (t0)
Retain the Mistral selector option as a compatibility constraint. Inspect the existing selector/provider flow before changing it; preserve it if present and do not invent provider calls.

## 2026-11-29T08:54:11Z — backend (t3)
`POST /api/humanize` accepts `mode` (`student_research` or `professional`), `stages` (1–6; legacy `passes` remains supported), expanded `tone` values, `language`, `formality`/`creativity` (0–1), `custom_style_profile`, `writing_sample`, `preserve_meaning`, `preserve_citations`, and `max_output_length`. Ollama/Mistral remains supported; over-limit generated stages return 422. Consume the backend contract in the writing-studio integration.

## 2026-11-29T08:53:49Z — backend (t4)
SQLite writing-history CRUD/search APIs are implemented. The detailed API contract and constraints are in `.github/modernize/rearchitecture/artifacts/t4-backend.md`; consume that artifact in the history-page integration.
