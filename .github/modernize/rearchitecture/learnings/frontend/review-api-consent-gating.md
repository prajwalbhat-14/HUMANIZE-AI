# Review API Consent Gating

For review-page integrations, keep local analysis as the default and reveal external-provider disclosure only after the backend identifies an authorized adapter.

## What Happened

In HumanizeAI task t9, originality and diagnostics use a focused API client with the shared `REACT_APP_API_URL` base. An initial originality request sends `external_provider_consent: false`; only a backend `consent_required` response exposes provider disclosure and limitations. The user must explicitly check consent and submit again for the same unchanged original/revised text before the client sends consent. Unconfigured and unavailable provider states remain hidden as external results, and no live provider call was made.

## Takeaway

Build consent as a backend-informed, two-step UI flow: show disclosure first, then collect explicit consent, bind it to the analyzed inputs, and never infer authorization from a configured provider name alone. Keep citation guidance opt-in/advisory and distinguish local heuristic results from external-provider output.

## History
- 2026-11-29 (HumanizeAI/t9): initial
