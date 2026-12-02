## [t2] Established modular, validated Flask API foundations
- Codebase/domain discoveries: Existing route defaults include OpenAI, natural tone, three passes, optional citation review, and Ollama/Mistral selector forwarding; tests rely on patching the model-generation boundary. Keep success response shapes intact.
- Wrong assumptions and corrections: Existing task artifacts do not contain a separate architect design artifact; the approved t2 requirements and read-only brief's suggested Flask config/routes structure supplied the bounded direction.
- Debugging dead-ends and what actually worked: Moving route code required retargeting the existing `humanize` mock from `app.humanize` to `routes.humanize.humanize`; API behavior tests continued passing.
- Techniques/patterns worth reusing: Use `create_app()` with validated environment config and small route blueprints; keep credentials out of Flask settings, never log prompt/provider exception text, and mock generation for runtime API probes.
- Learnings consumed: (none)

## [t4] Added SQLite-backed writing history
- Codebase/domain discoveries: `create_app()` is the common initialization seam; SQLite user data belongs under ignored `backend/data/`, and app startup initializes schema before requests.
- Wrong assumptions and corrections: `with sqlite3.Connection` manages transactions but does not close the handle; tests and services must explicitly close connections (for example with `contextlib.closing`).
- Debugging dead-ends and what actually worked: The first HTTP probe attempted `Invoke-WebRequest` in noninteractive Windows PowerShell, which prompted; use `curl.exe` for exact status probes and `Invoke-RestMethod` for JSON bodies.
- Techniques/patterns worth reusing: Use an allowlisted request schema, bound SQL parameters, escape LIKE metacharacters for literal search, and return small list summaries with full records available via ID.
- Learnings consumed: [backend/modular-flask-api-foundation]

## [t3] Expanded staged writing and style configuration
- Codebase/domain discoveries: The established `/api/humanize` response uses `passes` for named outputs; preserving this response/list and accepting `stages` as a new request field avoids breaking existing clients. Ollama/Mistral selection continues through the existing provider boundary.
- Wrong assumptions and corrections: Existing prompt-preservation assertions checked precise language; retain the established wording while extending it with stage-specific requirements.
- Debugging dead-ends and what actually worked: Early test failures were stale prompt-string assertions rather than a runtime regression; adjusted the prompt to keep the tested preservation contract and reran the full suite.
- Techniques/patterns worth reusing: Validate booleans separately from numeric preferences; cap custom profile/sample sizes; enforce output length per stage without truncating citations; return a generic actionable 422 without exposing generated content.
- Learnings consumed: [backend/modular-flask-api-foundation]

## [t6] Added TXT, DOCX, and PDF export
- Codebase/domain discoveries: The Flask factory registers focused blueprints; saved-session content can be read through the history service without copying it into a new database or temp file.
- Wrong assumptions and corrections: A `## References` Markdown heading correctly maps to Word Heading 2, so the test expectation needed to match the explicit source hierarchy.
- Debugging dead-ends and what actually worked: PDF extraction utilities were absent. Verified live PDF responses/signatures and Unicode generation, inspected the PDF story's reference text and hanging indent, and asserted DOCX structure directly.
- Techniques/patterns worth reusing: Stream document bytes from memory with `send_file` and `Cache-Control: no-store`; validate format/source strictly; style references without fabricating or rewriting citation text.
- Learnings consumed: [backend/modular-flask-api-foundation, backend/staged-writing-settings-contract]

## [t5] Added originality indicators and writing diagnostics
- Codebase/domain discoveries: `create_app()` owns route registration and configuration; local analysis should remain deterministic and separate from model/provider calls.
- Wrong assumptions and corrections: Phrase overlap and readability values can look authoritative if named as scores; explicitly state their exact method and limitations, and return no English readability score for non-English input.
- Debugging dead-ends and what actually worked: Initial assertions exposed two test fixture assumptions (phrase substring and transition frequency); the tests were aligned with the defined exact phrase and minimum repetition thresholds before rerunning the full suite.
- Techniques/patterns worth reusing: Keep citation-needs review opt-in; use local quoted-text and claim cues only as advisory checks. Gate any future provider adapter on explicit configuration, authorization, disclosure, required input versions, and per-request consent.
- Learnings consumed: [backend/modular-flask-api-foundation, backend/staged-writing-settings-contract]

## [t10.1] Enabled history PATCH and DELETE CORS preflights
- Codebase/domain discoveries: Flask-CORS only advertises methods configured for the `/api/*` resource; the history rename and delete endpoints were functional, but browser preflight failed because `PATCH` and `DELETE` were absent from the allowlist.
- Wrong assumptions and corrections: An HTTP 200 `OPTIONS` response alone does not mean the browser preflight is allowed; assert the requested method appears in `Access-Control-Allow-Methods`.
- Debugging dead-ends and what actually worked: The new test reproduced both missing methods before the one-line config correction; after it, both preflights and actual history methods passed over local HTTP.
- Techniques/patterns worth reusing: Keep CORS origins restricted and include all intended API verbs in the CORS method list; test `OPTIONS` with `Origin` and `Access-Control-Request-Method`.
- Learnings consumed: [backend/modular-flask-api-foundation]
