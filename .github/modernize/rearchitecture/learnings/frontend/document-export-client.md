# Document Export Client

Use a dedicated frontend API client for backend-generated document downloads, forwarding the selected text or saved-session selector without rewriting content.

## What Happened

In HumanizeAI task t11, the existing `/api/export` contract supported either current text or a saved session ID with an original/revised selector. The frontend client posted JSON, returned the response blob and a safe filename, and the UI exposed accessible progress/error feedback. The backend route generated TXT, DOCX, and PDF; no formatting or citation transformation was added on the client.

## Takeaway

Keep binary document generation on the backend. The client should send only the selected source and format, download the returned blob, and display server validation errors accessibly. Use the response filename when present, with a safe format-specific fallback. Give repeated saved-session selectors and format buttons unique accessible names using their session titles.

## History
- 2026-11-29 (HumanizeAI/t11): initial
