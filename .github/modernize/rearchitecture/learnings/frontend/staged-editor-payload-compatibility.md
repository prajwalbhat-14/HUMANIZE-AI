# Staged Editor Payload Compatibility

When adding staged editing to the HumanizeAI studio, send the new stage/mode contract while retaining the legacy `passes` alias and omitting untouched optional settings.

## What Happened

In HumanizeAI task t8, the backend accepted `stages` (1–6) and legacy `passes`, requiring both values to match if both were sent. The UI maps student/research to `student_research`, professional to `professional`, and the default studio to `general`. Optional formality, creativity, style profile, writing sample, and output length are sent only when the user customizes them so default requests do not introduce new preferences. The synchronous API returns all stage outputs at once, so progress UI reports request status rather than claiming live per-stage completion.

## Takeaway

When modernizing an existing client payload, keep the old field as a compatibility alias when the service supports it; make values that alter behavior explicit user choices and omit untouched optional fields. Use response shape and API timing to choose honest progress language.

## Example

```js
{
  mode: 'student_research',
  stages: 4,
  passes: 4
}
```

## History
- 2026-11-29 (HumanizeAI/t8): initial
