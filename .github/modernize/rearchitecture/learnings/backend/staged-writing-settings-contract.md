# Staged Writing Settings Contract

Use backward-compatible request aliases and preserve integrity rules when extending the writing endpoint with staged editing and style controls.

## What Happened

For HumanizeAI task t3, the Flask writing API accepted explicit mode, stage count, language, style, formality/creativity, custom profile/sample, preservation, and output-length settings while retaining `passes`, existing tone values, three-pass defaults, response keys, Mistral forwarding, and opt-in citation review. The output-length setting is enforced per stage and returns a safe 422 response if a generated stage exceeds it.

## Takeaway

Keep stable API fields and defaults when adding new settings; accept the new stage field while continuing to honor the old pass field. Validate booleans separately from numbers, bound user text inputs, and keep selected stage outputs in the existing result list. Preservation toggles may change the degree of structural editing or citation formatting, but must not authorize invented facts, altered claims, or removed attribution. Mock provider calls for HTTP validation.

## History
- 2026-11-29 (HumanizeAI/t3): initial
