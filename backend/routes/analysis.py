"""HTTP endpoints for local originality and writing-quality analysis."""

from flask import Blueprint, current_app, jsonify, request

from services.analysis import (
    analyze_diagnostics,
    analyze_originality,
    citation_guidance,
)
from services.similarity_provider import external_provider_status


api = Blueprint("analysis_api", __name__, url_prefix="/api")


def _bad_request(message):
    return jsonify({"error": message}), 400


def _validated_text(value, field, max_length):
    if not isinstance(value, str):
        return None, "{} must be a string.".format(field)
    if len(value) > max_length:
        return None, "{} exceeds the configured text limit.".format(field)
    return value, None


@api.post("/originality/analyze")
def originality_analysis():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return _bad_request("Request body must be a JSON object.")

    max_length = current_app.config["MAX_TEXT_LENGTH"]
    original = data.get("original_text", "")
    revised = data.get("revised_text", data.get("text", ""))
    original, error = _validated_text(original, "original_text", max_length)
    if error:
        return _bad_request(error)
    revised, error = _validated_text(revised, "revised_text", max_length)
    if error:
        return _bad_request(error)
    if not original.strip() and not revised.strip():
        return _bad_request(
            "Provide original_text, revised_text, or text to analyze."
        )

    review_citations = data.get("review_citations", False)
    if not isinstance(review_citations, bool):
        return _bad_request("review_citations must be a boolean.")
    provider_consent = data.get("external_provider_consent", False)
    if not isinstance(provider_consent, bool):
        return _bad_request("external_provider_consent must be a boolean.")

    result = analyze_originality(original.strip(), revised.strip())
    if review_citations:
        result["citation_guidance"] = citation_guidance(
            revised.strip() or original.strip()
        )

    try:
        result["external_provider"] = external_provider_status(
            current_app._get_current_object(),
            original.strip(),
            revised.strip(),
            provider_consent,
        )
    except Exception as error:
        current_app.logger.error(
            "Similarity provider operation failed (type=%s)",
            type(error).__name__,
        )
        result["external_provider"] = {
            "status": "failed",
            "provider": current_app.config.get("SIMILARITY_PROVIDER"),
            "message": "The configured similarity provider could not complete.",
        }

    return jsonify(result)


@api.post("/diagnostics/analyze")
def writing_diagnostics():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return _bad_request("Request body must be a JSON object.")

    text = data.get("text")
    text, error = _validated_text(
        text, "text", current_app.config["MAX_TEXT_LENGTH"]
    )
    if error:
        return _bad_request(error)
    if not text.strip():
        return _bad_request("Please enter some text.")

    language = data.get("language", "English")
    if not isinstance(language, str) or not language.strip():
        return _bad_request("language must be a non-empty string.")
    if len(language.strip()) > 60:
        return _bad_request("language must be 60 characters or fewer.")

    return jsonify(analyze_diagnostics(text.strip(), language.strip()))
