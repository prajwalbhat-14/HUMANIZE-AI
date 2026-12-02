"""HTTP API for user-controlled SQLite writing history."""

import sqlite3

from flask import Blueprint, current_app, jsonify, request

from services.history import (
    HistoryValidationError,
    create_session,
    delete_session,
    get_session,
    list_sessions,
    rename_session,
    search_limit,
    validate_search,
)


api = Blueprint("history_api", __name__, url_prefix="/api/history")


def _bad_request(message):
    return jsonify({"error": message}), 400


def _database_error(error):
    current_app.logger.error("History database operation failed (type=%s)", type(error).__name__)
    return jsonify({"error": "The writing history operation could not be completed."}), 500


@api.post("")
def create_history_session():
    data = request.get_json(silent=True)
    try:
        session = create_session(
            current_app.config["HISTORY_DATABASE_PATH"],
            data,
            current_app.config["MAX_TEXT_LENGTH"],
        )
    except HistoryValidationError as error:
        return _bad_request(str(error))
    except sqlite3.Error as error:
        return _database_error(error)
    return jsonify({"session": session}), 201


@api.get("")
def list_history_sessions():
    try:
        search = validate_search(
            request.args.get("search"),
            current_app.config["MAX_TEXT_LENGTH"],
        )
        limit = search_limit(request.args.get("limit"))
        sessions = list_sessions(
            current_app.config["HISTORY_DATABASE_PATH"],
            search,
            limit,
        )
    except HistoryValidationError as error:
        return _bad_request(str(error))
    except sqlite3.Error as error:
        return _database_error(error)
    return jsonify({"sessions": sessions, "count": len(sessions)})


@api.get("/<session_id>")
def read_history_session(session_id):
    try:
        session = get_session(current_app.config["HISTORY_DATABASE_PATH"], session_id)
    except sqlite3.Error as error:
        return _database_error(error)
    if session is None:
        return jsonify({"error": "Writing session not found."}), 404
    return jsonify({"session": session})


@api.patch("/<session_id>")
def rename_history_session(session_id):
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or set(data) != {"title"}:
        return _bad_request("Request body must contain only a title.")
    try:
        session = rename_session(
            current_app.config["HISTORY_DATABASE_PATH"],
            session_id,
            data["title"],
        )
    except HistoryValidationError as error:
        return _bad_request(str(error))
    except sqlite3.Error as error:
        return _database_error(error)
    if session is None:
        return jsonify({"error": "Writing session not found."}), 404
    return jsonify({"session": session})


@api.delete("/<session_id>")
def delete_history_session(session_id):
    try:
        deleted = delete_session(
            current_app.config["HISTORY_DATABASE_PATH"],
            session_id,
        )
    except sqlite3.Error as error:
        return _database_error(error)
    if not deleted:
        return jsonify({"error": "Writing session not found."}), 404
    return "", 204
