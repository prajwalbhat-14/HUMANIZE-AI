"""SQLite initialization and connection helpers for local writing history."""

import os
import sqlite3
from contextlib import closing


def connect_history_database(database_path):
    """Open a SQLite connection with row access and foreign keys enabled."""
    connection = sqlite3.connect(database_path, timeout=5)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def initialize_history_database(database_path):
    """Create the history schema when the application starts."""
    parent_directory = os.path.dirname(os.path.abspath(database_path))
    os.makedirs(parent_directory, exist_ok=True)

    with closing(connect_history_database(database_path)) as connection:
        with connection:
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS writing_sessions (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    original_text TEXT NOT NULL,
                    revised_text TEXT NOT NULL,
                    mode TEXT NOT NULL,
                    tone TEXT NOT NULL,
                    provider TEXT NOT NULL,
                    model TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    stage_outputs TEXT NOT NULL
                )
                """
            )
            connection.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_writing_sessions_created_at
                ON writing_sessions(created_at DESC)
                """
            )
