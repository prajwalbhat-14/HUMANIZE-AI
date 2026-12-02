# App Shell Navigation

Use lightweight client-side state and native accessible controls to add pages incrementally without replacing a working default screen.

## What Happened

In HumanizeAI task t7, a state-based page shell preserved the existing writing studio and citation-review interaction without adding a routing dependency. Mode shortcuts reuse existing API-supported tone settings; originality, diagnostics, and history views clearly disclose when their API workflows are not connected.

## Takeaway

Use native buttons with `aria-current`, visible focus, and responsive overflow navigation. Do not invent backend behavior to make a shell look complete; display honest empty/unavailable states until the corresponding integration task is done.

## History
- 2026-11-29 (HumanizeAI/t7): initial
