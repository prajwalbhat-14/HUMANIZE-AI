# t0 — Approved HumanizeAI Task Graph

## Summary

Extracted the approved 14-task graph for coordinator dispatch. Original descriptions, requirements, success criteria, and declared dependency edges remain authoritative in `.github/modernize/humanizeai-product-expansion/.metadata/tasks.json`; this artifact maps those tasks to coordinator IDs, suggested charter roles, imperative titles, and dependency-wave labels. No implementation or task-status changes were made.

## Task Graph

```json
{
  "tasks": [
    {"id":"t1","approved_task_id":"001-preserve-baseline","role":"tester","title":"Protect existing writing and citation-review behavior","depends_on":[],"phase_label":"Baseline Protection","parallel_ok":false},
    {"id":"t2","approved_task_id":"002-modular-backend-foundation","role":"backend","title":"Establish the validated backend foundation","depends_on":["t1"],"phase_label":"Backend Foundation","parallel_ok":false},
    {"id":"t3","approved_task_id":"003-staged-writing-and-style","role":"backend","title":"Expand staged writing and style configuration","depends_on":["t2"],"phase_label":"Core Capabilities and App Shell","parallel_ok":true},
    {"id":"t4","approved_task_id":"004-sqlite-writing-history","role":"backend","title":"Add SQLite-backed writing history","depends_on":["t2"],"phase_label":"Core Capabilities and App Shell","parallel_ok":true},
    {"id":"t5","approved_task_id":"005-originality-and-writing-diagnostics","role":"backend","title":"Add originality indicators and writing diagnostics","depends_on":["t2","t3"],"phase_label":"Analysis and Export APIs plus Unblocked Connections","parallel_ok":true},
    {"id":"t6","approved_task_id":"006-document-export","role":"backend","title":"Add TXT, DOCX, and PDF export","depends_on":["t2","t3"],"phase_label":"Analysis and Export APIs plus Unblocked Connections","parallel_ok":true},
    {"id":"t7","approved_task_id":"007-responsive-application-shell","role":"frontend","title":"Build the responsive HumanizeAI application shell","depends_on":["t2"],"phase_label":"Core Capabilities and App Shell","parallel_ok":true},
    {"id":"t8","approved_task_id":"008-connected-writing-studio","role":"frontend","title":"Connect the writing studio to staged editing","depends_on":["t3","t7"],"phase_label":"Analysis and Export APIs plus Unblocked Connections","parallel_ok":true},
    {"id":"t9","approved_task_id":"009-connected-analysis-pages","role":"frontend","title":"Connect analysis pages to review APIs","depends_on":["t5","t7"],"phase_label":"Analysis and Export UI Connections","parallel_ok":true},
    {"id":"t10","approved_task_id":"010-connected-writing-history","role":"frontend","title":"Connect the history page to session management","depends_on":["t4","t7"],"phase_label":"Analysis and Export APIs plus Unblocked Connections","parallel_ok":true},
    {"id":"t11","approved_task_id":"011-connected-document-exports","role":"frontend","title":"Connect export controls to document generation","depends_on":["t6","t7"],"phase_label":"Analysis and Export UI Connections","parallel_ok":true},
    {"id":"t12","approved_task_id":"012-windows-start-stop-lifecycle","role":"devops","title":"Implement safe Windows startup and shutdown","depends_on":["t4","t7"],"phase_label":"Analysis and Export APIs plus Unblocked Connections","parallel_ok":true},
    {"id":"t13","approved_task_id":"013-user-documentation-and-provider-configuration","role":"devops","title":"Document usage, privacy, and provider configuration","depends_on":["t3","t4","t5","t6","t7","t8","t9","t10","t11","t12"],"phase_label":"User Guidance","parallel_ok":false},
    {"id":"t14","approved_task_id":"014-integrated-build-and-runtime-verification","role":"tester","title":"Run integrated build and runtime verification","depends_on":["t1","t2","t3","t4","t5","t6","t7","t8","t9","t10","t11","t12","t13"],"phase_label":"Integrated Verification","parallel_ok":false}
  ]
}
```

## Role and Phase Mapping Notes

- The approved tasks file contains no role or phase fields. Roles above are dispatch recommendations based on the team charters: regression/runtime evidence to `tester`; API/domain work to `backend`; UI and API integration to `frontend`; Windows lifecycle and setup/provider documentation to `devops`.
- IDs `t1`–`t14` preserve the approved task order; `approved_task_id` is the exact source ID. All dependency edges are copied from the approved task JSON, not inferred or expanded.
- Phase labels represent dependency waves so parallel-ready tasks share a label without making a label span multiple dependency levels. See the approved plan for the higher-level product phases.

## Safety and Execution Constraints

- Preserve existing HumanizeAI writing and optional advisory citation-review behavior.
- Limit editing to legitimate writing-quality improvement; do not implement or optimize detector/plagiarism evasion.
- Do not scrape Turnitin, counterfeit its score, fabricate references, or claim local heuristics are definitive or externally verified.
- External similarity providers require explicit authorized configuration, disclosure, and consent. No live paid API calls or secrets are in scope without that authorization/configuration.
- Retain the Mistral selector option as requested by the caller; validate its meaning against existing implementation before modifying it.
- Keep `.env`, virtual environments, `node_modules`, generated builds, SQLite user data, and Ollama model files out of Git. Do not commit or push.
- Validate only what is actually run; defer unavailable paid/configured provider checks and report them accurately.

## Upstream Artifacts Consumed

- `.github/modernize/humanizeai-product-expansion/plan.md` — approved behavior, safety boundaries, validation expectations, and high-level phase gates.
- `.github/modernize/humanizeai-product-expansion/.metadata/tasks.json` — source of truth for all 14 task descriptions, requirements, acceptance criteria, and dependency edges.
- `.github/modernize/rearchitecture/artifacts/project-profile.yaml` — confirmed in-place Python/JavaScript upgrade context and all-at-once execution mode.
- `C:\Users\prajw\AppData\Roaming\Code\agentSessionData\371ee856-b44c-4ea9-8550-a77b141a3f6a\attachments\213e464b-9ec6-4f7b-bdb4-1b51dd3b8e0f\Pasted text #1.txt` — read-only originating brief, cross-checked against user safety constraints; not modified.

## Evidence Mapping

- `tasks.json#tasks[].id` → this artifact's `approved_task_id`.
- `tasks.json#tasks[].dependencies` → this artifact's `depends_on` edges, with source task IDs mapped to `t1`–`t14`.
- `plan.md#Scope and Safety Boundaries` and caller safety directions → this artifact's `Safety and Execution Constraints`.
- `plan.md#Phases and Acceptance Gates` → phase intent; dependency-wave labels above retain the exact approved graph without adding prerequisites.

## Verification and Status

- The source and extracted JSON parsed successfully and each contained exactly 14 tasks.
- A PowerShell validation compared every extracted dependency edge with the source, verified all dependency IDs resolve, and confirmed the graph is acyclic: **PASS**.
- This assignment only imports the graph. The approved plan's implementation tasks remain **0/14 complete**; no project source, plan, tasks JSON, or coordinator-owned board was modified. No build or runtime tests were run in this plan-import task.
- Preflight context files `context.md`, `board.md`, `decisions.md`, `team/teamlead/log.md`, and `team/teamlead/inbox.md` were not present at task start. The supplied plan, tasks JSON, and project profile were sufficient to extract the graph.
