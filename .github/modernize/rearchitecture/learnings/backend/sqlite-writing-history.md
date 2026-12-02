# SQLite Writing History

Use the Flask app factory to initialize a local SQLite history store and expose it through a dedicated blueprint and service layer.

## What Happened

For HumanizeAI task t4, history CRUD/search was added with an allowlisted session schema, parameterized SQL, explicit-delete retention, and the default ignored path `backend/data/writing_history.sqlite3`. Python's SQLite connection context manager commits or rolls back but does not close the connection; `contextlib.closing` was needed in tests and service operations.

## Takeaway

Keep schema initialization in application startup, data access in a service, and HTTP validation/response mapping in a blueprint. Use bound SQL parameters for all user-controlled values, escape wildcard characters when search should be literal, and close each SQLite connection explicitly. Keep local database files in an ignored data directory and document retention.

## History
- 2026-11-29 (HumanizeAI/t4): initial
