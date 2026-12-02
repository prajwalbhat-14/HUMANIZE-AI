# Modular Flask API Foundation

Use an app factory, validated environment configuration, and focused blueprints to add Flask API areas without changing established endpoint contracts.

## What Happened

For HumanizeAI task t2, the backend moved from inline routes to `create_app()` plus health and humanize blueprints. Existing success payloads, defaults, provider selection, and citation-review opt-in were retained. Provider errors now avoid exposing exception details, and request logs avoid text content.

## Takeaway

Register new API areas as route blueprints from the app factory and put non-secret settings in a validated config loader. Keep credential values out of Flask config, responses, and logs. Preserve established success payloads and validate error-envelope changes against existing clients. For tests, patch the service symbol used by the blueprint (`routes.humanize.humanize`) and mock any external provider boundary.

## History
- 2026-11-29 (HumanizeAI/t2): initial
