"""Validation and persistence operations for writing history."""

import json
import sqlite3
import uuid
from contextlib import closing
from datetime import datetime, timezone

from database import connect_history_database


SUPPORTED_PROVIDERS = ("openai", "ollama")
SUPPORTED_MODES = (
    "student_research",
    "student/research",
    "student",
    "research",
    "professional",
    "general",
)
MAX_TITLE_LENGTH = 120
MAX_MODEL_LENGTH = 120
MAX_MODE_LENGTH = 40
MAX_TONE_LENGTH = 80
MAX_STAGE_OUTPUTS = 6


class HistoryValidationError(ValueError):
    """Raised when a history request does not match the API contract."""


def _utc_timestamp():
    return (
        datetime.now(timezone.utc)
        .isoformat(timespec="seconds")
        .replace("+00:00", "Z")
    )


def _required_text(data, field, max_length):
    value = data.get(field)
    if not isinstance(value, str) or not value.strip():
        raise HistoryValidationError("{} must be a non-empty string.".format(field))
    if len(value) > max_length:
        raise HistoryValidationError(
            "{} must be {} characters or fewer.".format(field, max_length)
        )
    return value


def _optional_text(data, field, default, max_length, allow_empty=False):
    value = data.get(field, default)
    if value is None:
        return None
    if not isinstance(value, str):
        raise HistoryValidationError("{} must be a string.".format(field))
    if len(value) > max_length:
        raise HistoryValidationError(
            "{} must be {} characters or fewer.".format(field, max_length)
        )
    value = value.strip()
    if not value and not allow_empty:
        raise HistoryValidationError("{} cannot be empty.".format(field))
    return value


def _validate_create_payload(data, max_text_length):
    if not isinstance(data, dict):
        raise HistoryValidationError("Request body must be a JSON object.")

    allowed_fields = {
        "original_text",
        "revised_text",
        "title",
        "mode",
        "tone",
        "provider",
        "model",
        "stage_outputs",
    }
    if set(data) - allowed_fields:
        raise HistoryValidationError("Request contains unsupported fields.")

    original_text = _required_text(data, "original_text", max_text_length)
    revised_text = _optional_text(
        data,
        "revised_text",
        "",
        max_text_length,
        allow_empty=True,
    )
    title = _optional_text(data, "title", "Untitled draft", MAX_TITLE_LENGTH)
    mode = _optional_text(data, "mode", "student_research", MAX_MODE_LENGTH)
    if mode not in SUPPORTED_MODES:
        raise HistoryValidationError("mode must be a supported writing mode.")
    tone = _optional_text(data, "tone", "natural", MAX_TONE_LENGTH)
    provider = _optional_text(data, "provider", "openai", 16)
    if provider not in SUPPORTED_PROVIDERS:
        raise HistoryValidationError("provider must be openai or ollama.")
    model = _optional_text(data, "model", None, MAX_MODEL_LENGTH, allow_empty=True)
    if model == "":
        model = None

    stage_outputs = data.get("stage_outputs", [])
    if not isinstance(stage_outputs, list) or len(stage_outputs) > MAX_STAGE_OUTPUTS:
        raise HistoryValidationError(
            "stage_outputs must be a list of no more than 6 entries."
        )
    validated_outputs = []
    for output in stage_outputs:
        if not isinstance(output, dict) or set(output) != {"name", "output"}:
            raise HistoryValidationError(
                "Each stage output must contain only name and output."
            )
        name = _required_text(output, "name", MAX_TITLE_LENGTH)
        text = _required_text(output, "output", max_text_length)
        validated_outputs.append({"name": name, "output": text})

    return {
        "title": title,
        "original_text": original_text,
        "revised_text": revised_text,
        "mode": mode,
        "tone": tone,
        "provider": provider,
        "model": model,
        "stage_outputs": validated_outputs,
    }


def _row_to_session(row, include_text=True):
    session = {
        "id": row["id"],
        "title": row["title"],
        "mode": row["mode"],
        "tone": row["tone"],
        "provider": row["provider"],
        "model": row["model"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "stage_count": len(json.loads(row["stage_outputs"])),
    }
    if include_text:
        session.update(
            {
                "original_text": row["original_text"],
                "revised_text": row["revised_text"],
                "stage_outputs": json.loads(row["stage_outputs"]),
            }
        )
    return session


def create_session(database_path, data, max_text_length):
    values = _validate_create_payload(data, max_text_length)
    session_id = str(uuid.uuid4())
    timestamp = _utc_timestamp()
    with closing(connect_history_database(database_path)) as connection:
        with connection:
            connection.execute(
                """
                INSERT INTO writing_sessions (
                    id, title, original_text, revised_text, mode, tone,
                    provider, model, created_at, updated_at, stage_outputs
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    session_id,
                    values["title"],
                    values["original_text"],
                    values["revised_text"],
                    values["mode"],
                    values["tone"],
                    values["provider"],
                    values["model"],
                    timestamp,
                    timestamp,
                    json.dumps(values["stage_outputs"], ensure_ascii=False),
                ),
            )
            row = connection.execute(
                "SELECT * FROM writing_sessions WHERE id = ?", (session_id,)
            ).fetchone()
    return _row_to_session(row)


def list_sessions(database_path, search, limit):
    parameters = []
    where_clause = ""
    if search:
        literal_search = (
            search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        )
        pattern = "%{}%".format(literal_search)
        where_clause = (
            "WHERE title LIKE ? ESCAPE '\\' "
            "OR original_text LIKE ? ESCAPE '\\' "
            "OR revised_text LIKE ? ESCAPE '\\'"
        )
        parameters.extend((pattern, pattern, pattern))
    parameters.append(limit)

    with closing(connect_history_database(database_path)) as connection:
        rows = connection.execute(
            """
            SELECT * FROM writing_sessions
            {}
            ORDER BY created_at DESC, id DESC
            LIMIT ?
            """.format(where_clause),
            parameters,
        ).fetchall()
    return [_row_to_session(row, include_text=False) for row in rows]


def get_session(database_path, session_id):
    with closing(connect_history_database(database_path)) as connection:
        row = connection.execute(
            "SELECT * FROM writing_sessions WHERE id = ?", (session_id,)
        ).fetchone()
    return _row_to_session(row) if row else None


def rename_session(database_path, session_id, title):
    if not isinstance(title, str) or not title.strip():
        raise HistoryValidationError("title must be a non-empty string.")
    title = title.strip()
    if len(title) > MAX_TITLE_LENGTH:
        raise HistoryValidationError(
            "title must be {} characters or fewer.".format(MAX_TITLE_LENGTH)
        )
    timestamp = _utc_timestamp()
    with closing(connect_history_database(database_path)) as connection:
        with connection:
            cursor = connection.execute(
                """
                UPDATE writing_sessions
                SET title = ?, updated_at = ?
                WHERE id = ?
                """,
                (title, timestamp, session_id),
            )
            if cursor.rowcount == 0:
                return None
            row = connection.execute(
                "SELECT * FROM writing_sessions WHERE id = ?", (session_id,)
            ).fetchone()
    return _row_to_session(row)


def delete_session(database_path, session_id):
    with closing(connect_history_database(database_path)) as connection:
        with connection:
            cursor = connection.execute(
                "DELETE FROM writing_sessions WHERE id = ?", (session_id,)
            )
    return cursor.rowcount > 0


def search_limit(raw_value):
    if raw_value is None:
        return 50
    if not raw_value.isdigit():
        raise HistoryValidationError("limit must be an integer between 1 and 100.")
    limit = int(raw_value)
    if not 1 <= limit <= 100:
        raise HistoryValidationError("limit must be an integer between 1 and 100.")
    return limit


def validate_search(raw_value, max_text_length):
    if raw_value is None:
        return ""
    if len(raw_value) > min(200, max_text_length):
        raise HistoryValidationError("search must be 200 characters or fewer.")
    return raw_value.strip()
