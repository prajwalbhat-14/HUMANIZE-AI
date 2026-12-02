"""HTTP API for exporting current or saved writing."""

import sqlite3
from io import BytesIO

from flask import Blueprint, current_app, jsonify, request, send_file

from services.document_exporter import (
    DocumentExportError,
    SUPPORTED_EXPORT_FORMATS,
    render_document,
)
from services.history import get_session


api = Blueprint("export_api", __name__, url_prefix="/api")
ALLOWED_FIELDS = {"format", "text", "session_id", "selection"}


def _bad_request(message):
    return jsonify({"error": message}), 400


@api.post("/export")
def export_document():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return _bad_request("Request body must be a JSON object.")
    if set(data) - ALLOWED_FIELDS:
        return _bad_request("Request contains unsupported fields.")

    export_format = data.get("format")
    if not isinstance(export_format, str):
        return _bad_request("format must be txt, docx, or pdf.")
    export_format = export_format.strip().casefold()
    if export_format not in SUPPORTED_EXPORT_FORMATS:
        return _bad_request("format must be txt, docx, or pdf.")

    has_text = "text" in data
    has_session = "session_id" in data
    if has_text == has_session:
        return _bad_request("Provide either text or a saved session_id.")

    if has_text:
        if "selection" in data:
            return _bad_request("selection is only valid for a saved session.")
        text = data["text"]
    else:
        session_id = data["session_id"]
        if not isinstance(session_id, str) or not session_id.strip():
            return _bad_request("session_id must be a non-empty string.")
        if len(session_id) > 128:
            return _bad_request("session_id must be 128 characters or fewer.")
        selection = data.get("selection", "revised")
        if selection not in ("original", "revised"):
            return _bad_request("selection must be original or revised.")
        try:
            session = get_session(
                current_app.config["HISTORY_DATABASE_PATH"], session_id
            )
        except sqlite3.Error as error:
            current_app.logger.error(
                "Export history lookup failed (type=%s)", type(error).__name__
            )
            return jsonify(
                {"error": "The saved writing could not be exported."}
            ), 500
        if session is None:
            return jsonify({"error": "Writing session not found."}), 404
        text = session["{}_text".format(selection)]

    if not isinstance(text, str) or not text.strip():
        return _bad_request("Selected writing must be a non-empty string.")
    if len(text) > current_app.config["MAX_TEXT_LENGTH"]:
        return _bad_request(
            "Selected writing must be {} characters or fewer.".format(
                current_app.config["MAX_TEXT_LENGTH"]
            )
        )

    try:
        output = render_document(text, export_format)
    except DocumentExportError as error:
        return _bad_request(str(error))

    mime_types = {
        "txt": "text/plain; charset=utf-8",
        "docx": (
            "application/vnd.openxmlformats-officedocument."
            "wordprocessingml.document"
        ),
        "pdf": "application/pdf",
    }
    response = send_file(
        BytesIO(output),
        mimetype=mime_types[export_format],
        as_attachment=True,
        download_name="humanizeai-export.{}".format(export_format),
        max_age=0,
    )
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response
