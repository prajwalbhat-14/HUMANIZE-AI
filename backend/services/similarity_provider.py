"""Explicit opt-in boundary for future authorized similarity providers."""


class SimilarityProviderAdapter:
    """Interface implemented only by explicitly configured provider adapters.

    An adapter must declare its authorization, user-facing disclosure, and
    limitations. No external provider implementation is bundled with HumanizeAI.
    """

    authorized = False
    disclosure = ""
    limitations = ""

    def compare(self, original_text, revised_text):
        """Return the provider's documented result for the supplied texts."""
        raise NotImplementedError


def external_provider_status(
    app, original_text, revised_text, user_consented
):
    """Use a configured adapter only after explicit configuration and consent."""
    if not original_text.strip() or not revised_text.strip():
        return {
            "status": "comparison_required",
            "provider": None,
            "message": (
                "Both original_text and revised_text are required for an "
                "external comparison; no text was sent."
            ),
        }

    provider_name = app.config.get("SIMILARITY_PROVIDER")
    if not provider_name:
        return {
            "status": "not_configured",
            "provider": None,
            "message": (
                "No external similarity provider is configured; no text was "
                "sent outside this application."
            ),
        }

    adapter = app.extensions.get("similarity_providers", {}).get(provider_name)
    if adapter is None or not getattr(adapter, "authorized", False):
        return {
            "status": "unavailable",
            "provider": provider_name,
            "message": (
                "The configured provider has no authorized adapter; no text "
                "was sent outside this application."
            ),
        }

    disclosure = getattr(adapter, "disclosure", "").strip()
    limitations = getattr(adapter, "limitations", "").strip()
    if not disclosure or not limitations:
        return {
            "status": "unavailable",
            "provider": provider_name,
            "message": (
                "The configured adapter is missing required disclosure or "
                "limitations; no text was sent outside this application."
            ),
        }
    if not user_consented:
        return {
            "status": "consent_required",
            "provider": provider_name,
            "disclosure": disclosure,
            "limitations": limitations,
            "message": (
                "Review the provider disclosure and give explicit consent "
                "before sharing text."
            ),
        }

    result = adapter.compare(original_text, revised_text)
    return {
        "status": "completed",
        "provider": provider_name,
        "disclosure": disclosure,
        "limitations": limitations,
        "result": result,
    }
