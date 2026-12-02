# Local Writing History

The backend creates its SQLite history database at
`backend/data/writing_history.sqlite3` by default. Override the location with
`HISTORY_DATABASE_PATH`; the parent directory is created automatically. The
database is local application data and is excluded from version control.

History is retained until the user explicitly deletes a session or removes the
database file. The API does not expire records automatically. Session records
contain writing text, selected mode/tone/provider/model, timestamps, and stage
outputs. Provider credentials and unrecognized request fields are never stored.
Only save writing you want retained locally, and use the delete endpoint to
remove individual sessions.

The history endpoints are:

- `POST /api/history` — save a new draft/session.
- `GET /api/history?search=<text>&limit=<1..100>` — list/search summaries.
- `GET /api/history/<id>` — read a full session.
- `PATCH /api/history/<id>` with `{"title":"..."}` — rename a session.
- `DELETE /api/history/<id>` — delete a session.

Search treats supplied text literally; it does not accept SQL expressions.
