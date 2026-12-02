import math

from flask import Blueprint, current_app, jsonify, request

from humanizer import OutputLengthError, humanize


api = Blueprint("humanize_api", __name__, url_prefix="/api")
SUPPORTED_PROVIDERS = ("openai", "ollama")
SUPPORTED_MODES = ("general", "student_research", "professional")
SUPPORTED_TONES = (
    "natural", "simpler", "simple", "academic", "casual", "conversational",
    "professional", "technical", "formal", "creative",
)


def _bad_request(message):
    return jsonify({"error": message}), 400


def _optional_level(data, field):
    value = data.get(field)
    if value is None:
        return None, None
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None, "{} must be a number between 0 and 1.".format(field)
    try:
        value = float(value)
    except (OverflowError, ValueError):
        return None, "{} must be between 0 and 1.".format(field)
    if not math.isfinite(value) or not 0 <= value <= 1:
        return None, "{} must be between 0 and 1.".format(field)
    return value, None


@api.post("/humanize")
def humanize_route():
    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict):
        return _bad_request("Request body must be a JSON object.")

    text = data.get("text", "")
    if not isinstance(text, str) or not text.strip():
        return _bad_request("Please enter some text.")
    max_text_length = current_app.config["MAX_TEXT_LENGTH"]
    if len(text) > max_text_length:
        return _bad_request(
            "Please keep the input under {:,} characters.".format(max_text_length)
        )

    provider = data.get("provider", "openai")
    if not isinstance(provider, str) or provider not in SUPPORTED_PROVIDERS:
        return _bad_request("Provider must be openai or ollama.")

    tone = data.get("tone", "natural")
    if not isinstance(tone, str) or tone not in SUPPORTED_TONES:
        return _bad_request("Invalid tone.")

    mode = data.get("mode", "general")
    if not isinstance(mode, str) or mode not in SUPPORTED_MODES:
        return _bad_request(
            "Mode must be general, student_research, or professional."
        )

    review_citations = data.get("review_citations", False)
    if not isinstance(review_citations, bool):
        return _bad_request("review_citations must be a boolean.")

    preserve_meaning = data.get("preserve_meaning", True)
    if not isinstance(preserve_meaning, bool):
        return _bad_request("preserve_meaning must be a boolean.")
    preserve_citations = data.get("preserve_citations", True)
    if not isinstance(preserve_citations, bool):
        return _bad_request("preserve_citations must be a boolean.")

    language = data.get("language", "English")
    if not isinstance(language, str) or not language.strip():
        return _bad_request("Language must be a non-empty string.")
    language = language.strip()
    if len(language) > 60:
        return _bad_request("Language must be 60 characters or fewer.")

    custom_style_profile = data.get("custom_style_profile")
    if custom_style_profile is not None and not isinstance(custom_style_profile, str):
        return _bad_request("custom_style_profile must be a string.")
    if custom_style_profile is not None:
        custom_style_profile = custom_style_profile.strip() or None
        if custom_style_profile and len(custom_style_profile) > 500:
            return _bad_request(
                "custom_style_profile must be 500 characters or fewer."
            )

    writing_sample = data.get("writing_sample")
    if writing_sample is not None and not isinstance(writing_sample, str):
        return _bad_request("writing_sample must be a string.")
    if writing_sample is not None:
        writing_sample = writing_sample.strip() or None
        if writing_sample and len(writing_sample) > min(max_text_length, 4000):
            return _bad_request(
                "writing_sample must be no more than {:,} characters.".format(
                    min(max_text_length, 4000)
                )
            )

    model = data.get("model")
    if model is not None and not isinstance(model, str):
        return _bad_request("Model must be a string.")
    if model is not None and len(model) > 120:
        return _bad_request("Model must be 120 characters or fewer.")
    if isinstance(model, str):
        model = model.strip() or None

    raw_temperature = data.get("temperature", 0.72)
    if isinstance(raw_temperature, bool):
        return _bad_request("Temperature must be a number between 0.4 and 1.0.")
    try:
        temperature = float(raw_temperature)
    except (OverflowError, TypeError, ValueError):
        return _bad_request("Temperature must be a number between 0.4 and 1.0.")
    if not math.isfinite(temperature) or not 0.4 <= temperature <= 1.0:
        return _bad_request("Temperature must be between 0.4 and 1.0.")

    if "stages" in data and "passes" in data and data["stages"] != data["passes"]:
        return _bad_request("stages and passes must match when both are provided.")
    raw_stages = data.get("stages", data.get("passes", 3))
    if isinstance(raw_stages, bool):
        return _bad_request("Stages must be a whole number from 1 to 6.")
    if isinstance(raw_stages, str):
        if raw_stages.strip() not in ("1", "2", "3", "4", "5", "6"):
            return _bad_request("Stages must be a whole number from 1 to 6.")
        stages = int(raw_stages)
    elif isinstance(raw_stages, int):
        stages = raw_stages
    else:
        return _bad_request("Stages must be a whole number from 1 to 6.")
    if stages not in range(1, 7):
        return _bad_request("Stages must be a whole number from 1 to 6.")

    max_output_length = data.get("max_output_length")
    if max_output_length is not None:
        if (
            isinstance(max_output_length, bool)
            or not isinstance(max_output_length, int)
            or not 1 <= max_output_length <= max_text_length
        ):
            return _bad_request(
                "max_output_length must be a whole number between 1 and {:,}."
                .format(max_text_length)
            )

    formality, error = _optional_level(data, "formality")
    if error:
        return _bad_request(error)
    creativity, error = _optional_level(data, "creativity")
    if error:
        return _bad_request(error)

    try:
        result = humanize(
            text,
            provider,
            model,
            tone,
            temperature,
            stages,
            include_citation_review=review_citations,
            mode=mode,
            language=language,
            formality=formality,
            creativity=creativity,
            preserve_meaning=preserve_meaning,
            preserve_citations=preserve_citations,
            custom_style_profile=custom_style_profile,
            writing_sample=writing_sample,
            max_output_length=max_output_length,
        )
        return jsonify(result)
    except OutputLengthError:
        return jsonify(
            {
                "error": (
                    "The result exceeded the requested output length. "
                    "Try a higher limit or fewer stages."
                )
            }
        ), 422
    except Exception as error:
        # Provider exception text can contain sensitive request details.
        current_app.logger.error(
            "Humanize request failed (type=%s)", type(error).__name__
        )
        return jsonify({"error": "The writing request could not be completed."}), 500
