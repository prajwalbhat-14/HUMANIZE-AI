import os
import re
from urllib.parse import urlparse

from dotenv import load_dotenv


DEFAULT_CORS_ORIGINS = (
    "http://localhost:3000",
    "http://127.0.0.1:3000",
)


def _read_integer(name, default, minimum, maximum):
    raw_value = os.getenv(name)
    if raw_value is None:
        return default
    try:
        value = int(raw_value)
    except (TypeError, ValueError) as error:
        raise ValueError("{} must be an integer.".format(name)) from error
    if not minimum <= value <= maximum:
        raise ValueError(
            "{} must be between {} and {}.".format(name, minimum, maximum)
        )
    return value


def _parse_cors_origins(raw_value):
    if raw_value is None:
        return list(DEFAULT_CORS_ORIGINS)
    if not raw_value.strip():
        return []

    origins = []
    for candidate in raw_value.split(","):
        origin = candidate.strip()
        parsed = urlparse(origin)
        try:
            has_invalid_port = parsed.port is not None and not 1 <= parsed.port <= 65535
        except ValueError:
            has_invalid_port = True
        if (
            parsed.scheme not in ("http", "https")
            or not parsed.netloc
            or not parsed.hostname
            or has_invalid_port
            or parsed.username is not None
            or parsed.password is not None
            or parsed.path not in ("", "/")
            or parsed.params
            or parsed.query
            or parsed.fragment
        ):
            raise ValueError(
                "CORS_ORIGINS must contain comma-separated HTTP(S) origins."
            )
        if origin not in origins:
            origins.append(origin)
    return origins


def load_config():
    """Load non-secret application settings from environment configuration."""
    load_dotenv()

    max_content_length = _read_integer(
        "MAX_CONTENT_LENGTH", 1024 * 1024, 1024, 16 * 1024 * 1024
    )
    max_text_length = _read_integer(
        "MAX_TEXT_LENGTH", 30000, 1, max_content_length
    )
    if max_text_length > max_content_length:
        raise ValueError("MAX_TEXT_LENGTH cannot exceed MAX_CONTENT_LENGTH.")
    port = _read_integer("FLASK_PORT", 5000, 1, 65535)
    log_level = os.getenv("LOG_LEVEL", "INFO").strip().upper()
    if log_level not in ("DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"):
        raise ValueError("LOG_LEVEL must be a standard logging level.")

    host = os.getenv("FLASK_HOST", "127.0.0.1").strip()
    if not host:
        raise ValueError("FLASK_HOST cannot be empty.")

    default_history_path = os.path.join(
        os.path.dirname(os.path.abspath(__file__)),
        "data",
        "writing_history.sqlite3",
    )
    history_database_path = os.getenv(
        "HISTORY_DATABASE_PATH", default_history_path
    ).strip()
    if not history_database_path:
        raise ValueError("HISTORY_DATABASE_PATH cannot be empty.")

    similarity_provider = os.getenv("SIMILARITY_PROVIDER", "").strip() or None
    if similarity_provider and not re.fullmatch(
        r"[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}", similarity_provider
    ):
        raise ValueError(
            "SIMILARITY_PROVIDER must be a short provider identifier."
        )

    return {
        "MAX_CONTENT_LENGTH": max_content_length,
        "MAX_TEXT_LENGTH": max_text_length,
        "FLASK_HOST": host,
        "FLASK_PORT": port,
        "CORS_ORIGINS": _parse_cors_origins(os.getenv("CORS_ORIGINS")),
        "LOG_LEVEL": log_level,
        "HISTORY_DATABASE_PATH": history_database_path,
        "SIMILARITY_PROVIDER": similarity_provider,
    }
