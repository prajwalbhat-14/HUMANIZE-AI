# Local Writing Review Heuristics

Keep local originality and writing-diagnostics outputs deterministic, labeled as non-definitive signals, and separate from any external provider result.

## What Happened

For HumanizeAI task t5, originality overlap, repeated wording, citation-needs advice, and writing diagnostics were implemented using only local Python standard-library heuristics. The external similarity seam requires a configured authorized adapter, disclosure and limitations, both text versions, and per-request consent; no provider is bundled or invoked by default.

## Takeaway

Use explicit method labels and explanations for local overlap metrics; do not call them plagiarism scores or AI-detection results. Keep citation advice opt-in and never create or validate references. External text sharing must be blocked until configuration, an authorized adapter, disclosure, and consent are all present.

## History
- 2026-11-29 (HumanizeAI/t5): initial
