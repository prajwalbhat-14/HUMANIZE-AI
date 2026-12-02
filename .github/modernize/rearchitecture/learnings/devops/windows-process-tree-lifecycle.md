# Windows Process-Tree Lifecycle

For Windows local launchers, verify and stop only processes rooted in a uniquely marked application-owned terminal.

## What Happened

In HumanizeAI task t12, safe shutdown required more than saving a PID: PowerShell windows spawn Python/npm/Node descendants, and default ports were already occupied by processes the task did not own. A recorded terminal PID plus a unique run marker, process start time, descendant ancestry, and a creation-time recheck allowed the launcher to stop its own service trees without touching existing listeners.

## Takeaway

Launch each service from a dedicated PowerShell window; persist its PID, start timestamp, and unique per-run marker. Before stopping anything, verify the window executable, marker, and start time, enumerate descendants by parent PID, and recheck process identity before terminating descendants leaf-first. Fail closed and retain state if ownership is uncertain. Preflight ports and let users select alternates rather than adopting or killing unknown listeners.

## History
- 2026-11-29 (HumanizeAI/t12): initial
