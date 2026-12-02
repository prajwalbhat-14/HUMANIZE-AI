import unittest
from unittest.mock import patch

from app import app, create_app
from humanizer import OutputLengthError


class CitationReviewRouteTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_review_citations_must_be_boolean(self):
        response = self.client.post(
            "/api/humanize",
            json={"text": "Text to edit.", "review_citations": "true"},
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.get_json()["error"], "review_citations must be a boolean.")

    @patch("routes.humanize.humanize")
    def test_review_citations_option_is_forwarded(self, humanize):
        humanize.return_value = {"original": "Text.", "final": "Edited.", "passes": []}

        response = self.client.post(
            "/api/humanize",
            json={
                "text": "Text.",
                "model": "gpt-4o-mini",
                "passes": 1,
                "review_citations": True,
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertTrue(humanize.call_args.kwargs["include_citation_review"])


class ExistingApiCompatibilityTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_health_endpoint_keeps_its_existing_response(self):
        response = self.client.get("/api/health")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.get_json(),
            {"status": "ok", "version": "1.0.0"},
        )

    @patch("routes.humanize.humanize")
    def test_supported_provider_tone_and_pass_combinations_are_forwarded(self, humanize):
        expected_result = {
            "original": "Keep the cited claim.",
            "final": "Keep the cited claim, polished.",
            "passes": [{"name": "Deep Rewrite", "output": "Keep the cited claim, polished."}],
        }
        humanize.return_value = expected_result

        for provider in ("openai", "ollama"):
            for tone in ("natural", "simpler", "academic", "casual", "professional"):
                for passes in (1, 2, 3):
                    with self.subTest(provider=provider, tone=tone, passes=passes):
                        response = self.client.post(
                            "/api/humanize",
                            json={
                                "text": "Keep the cited claim.",
                                "provider": provider,
                                "model": "mistral" if provider == "ollama" else "gpt-4o-mini",
                                "tone": tone,
                                "temperature": 0.61,
                                "passes": passes,
                            },
                        )

                        self.assertEqual(response.status_code, 200)
                        self.assertEqual(response.get_json(), expected_result)
                        self.assertEqual(humanize.call_args.args[1:5], (
                            provider,
                            "mistral" if provider == "ollama" else "gpt-4o-mini",
                            tone,
                            0.61,
                        ))
                        self.assertEqual(humanize.call_args.args[5], passes)
                        self.assertFalse(humanize.call_args.kwargs["include_citation_review"])

    @patch("routes.humanize.humanize")
    def test_default_request_keeps_openai_natural_three_pass_behavior(self, humanize):
        expected_result = {
            "original": "A draft.",
            "final": "An edited draft.",
            "passes": [{"name": "Deep Rewrite", "output": "An edited draft."}],
        }
        humanize.return_value = expected_result

        response = self.client.post("/api/humanize", json={"text": "A draft."})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json(), expected_result)
        humanize.assert_called_once_with(
            "A draft.",
            "openai",
            None,
            "natural",
            0.72,
            3,
            include_citation_review=False,
            mode="general",
            language="English",
            formality=None,
            creativity=None,
            preserve_meaning=True,
            preserve_citations=True,
            custom_style_profile=None,
            writing_sample=None,
            max_output_length=None,
        )


class BackendFoundationTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_non_object_json_receives_a_consistent_validation_error(self):
        response = self.client.post("/api/humanize", json=["not", "an", "object"])

        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            response.get_json(),
            {"error": "Request body must be a JSON object."},
        )

    def test_configured_text_limit_is_enforced(self):
        limited_app = create_app({"MAX_TEXT_LENGTH": 4})
        response = limited_app.test_client().post(
            "/api/humanize",
            json={"text": "12345"},
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            response.get_json()["error"],
            "Please keep the input under 4 characters.",
        )

    def test_fractional_boolean_or_out_of_range_stage_counts_are_rejected(self):
        for stages in (True, 1.5, "1.5", 0, 7):
            with self.subTest(stages=stages):
                response = self.client.post(
                    "/api/humanize",
                    json={"text": "Draft.", "stages": stages},
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(
                    response.get_json()["error"],
                    "Stages must be a whole number from 1 to 6.",
                )

    def test_boolean_and_out_of_range_temperatures_are_rejected(self):
        for temperature in (True, 1.1, 0.3):
            with self.subTest(temperature=temperature):
                response = self.client.post(
                    "/api/humanize",
                    json={"text": "Draft.", "temperature": temperature},
                )
                self.assertEqual(response.status_code, 400)

    @patch("routes.humanize.humanize")
    def test_staged_writing_and_style_settings_are_forwarded(self, humanize):
        humanize.return_value = {"original": "Draft.", "final": "Edited.", "passes": []}

        response = self.client.post(
            "/api/humanize",
            json={
                "text": "Draft.",
                "provider": "ollama",
                "model": "mistral",
                "mode": "student_research",
                "tone": "technical",
                "stages": 6,
                "language": "French",
                "formality": 0.8,
                "creativity": 0.25,
                "preserve_meaning": True,
                "preserve_citations": True,
                "custom_style_profile": "Prefer concise explanations.",
                "writing_sample": "This is a tone reference.",
                "max_output_length": 900,
                "review_citations": True,
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(humanize.call_args.args[1:6], (
            "ollama", "mistral", "technical", 0.72, 6,
        ))
        self.assertEqual(
            humanize.call_args.kwargs,
            {
                "include_citation_review": True,
                "mode": "student_research",
                "language": "French",
                "formality": 0.8,
                "creativity": 0.25,
                "preserve_meaning": True,
                "preserve_citations": True,
                "custom_style_profile": "Prefer concise explanations.",
                "writing_sample": "This is a tone reference.",
                "max_output_length": 900,
            },
        )

    def test_supported_style_profiles_and_modes_are_accepted(self):
        with patch("routes.humanize.humanize") as humanize:
            humanize.return_value = {"original": "Draft.", "final": "Edited.", "passes": []}
            for mode in ("student_research", "professional"):
                for tone in (
                    "natural", "simple", "academic", "professional", "casual",
                    "conversational", "technical", "formal", "creative",
                ):
                    with self.subTest(mode=mode, tone=tone):
                        response = self.client.post(
                            "/api/humanize",
                            json={"text": "Draft.", "mode": mode, "tone": tone, "stages": 1},
                        )
                        self.assertEqual(response.status_code, 200)

    def test_invalid_style_options_are_rejected(self):
        invalid_requests = (
            {"mode": "detector_evasion"},
            {"tone": "unsupported"},
            {"language": ""},
            {"formality": True},
            {"formality": float("nan")},
            {"formality": 10**500},
            {"creativity": 1.1},
            {"preserve_meaning": "yes"},
            {"preserve_citations": 0},
            {"custom_style_profile": "x" * 501},
            {"writing_sample": "x" * 4001},
            {"max_output_length": True},
            {"max_output_length": 0},
            {"stages": 2, "passes": 3},
        )
        for settings in invalid_requests:
            with self.subTest(settings=list(settings.keys())):
                response = self.client.post(
                    "/api/humanize",
                    json={"text": "Draft.", **settings},
                )
                self.assertEqual(response.status_code, 400)

    @patch("routes.humanize.humanize")
    def test_result_exceeding_requested_length_returns_a_clear_client_error(self, humanize):
        humanize.side_effect = OutputLengthError("private output")

        response = self.client.post(
            "/api/humanize",
            json={"text": "Draft.", "stages": 1, "max_output_length": 5},
        )

        self.assertEqual(response.status_code, 422)
        self.assertEqual(
            response.get_json(),
            {
                "error": (
                    "The result exceeded the requested output length. "
                    "Try a higher limit or fewer stages."
                )
            },
        )
        self.assertNotIn("private output", response.get_data(as_text=True))

    @patch("routes.humanize.humanize")
    def test_legacy_passes_alias_and_preservation_toggles_remain_supported(self, humanize):
        humanize.return_value = {"original": "Draft.", "final": "Edited.", "passes": []}

        response = self.client.post(
            "/api/humanize",
            json={
                "text": "Draft.",
                "passes": "6",
                "preserve_meaning": False,
                "preserve_citations": False,
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(humanize.call_args.args[5], 6)
        self.assertFalse(humanize.call_args.kwargs["preserve_meaning"])
        self.assertFalse(humanize.call_args.kwargs["preserve_citations"])

    def test_oversized_request_has_a_json_error_response(self):
        limited_app = create_app({"MAX_CONTENT_LENGTH": 128})
        response = limited_app.test_client().post(
            "/api/humanize",
            json={"text": "x" * 256},
        )

        self.assertEqual(response.status_code, 413)
        self.assertEqual(
            response.get_json(),
            {"error": "Request body is too large."},
        )

    @patch("routes.humanize.humanize")
    def test_provider_failure_does_not_expose_exception_details(self, humanize):
        humanize.side_effect = RuntimeError("private request text")

        response = self.client.post("/api/humanize", json={"text": "A draft."})

        self.assertEqual(response.status_code, 500)
        self.assertEqual(
            response.get_json(),
            {"error": "The writing request could not be completed."},
        )
        self.assertNotIn("private request text", response.get_data(as_text=True))

    def test_cors_is_limited_to_configured_frontend_origins(self):
        configured_app = create_app(
            {"CORS_ORIGINS": ["https://studio.example.test"]}
        )
        client = configured_app.test_client()

        allowed = client.get(
            "/api/health",
            headers={"Origin": "https://studio.example.test"},
        )
        denied = client.get(
            "/api/health",
            headers={"Origin": "https://untrusted.example.test"},
        )

        self.assertEqual(
            allowed.headers.get("Access-Control-Allow-Origin"),
            "https://studio.example.test",
        )
        self.assertIsNone(denied.headers.get("Access-Control-Allow-Origin"))

    def test_cors_preflight_allows_history_patch_and_delete(self):
        configured_app = create_app(
            {"CORS_ORIGINS": ["https://studio.example.test"]}
        )
        client = configured_app.test_client()

        for method in ("PATCH", "DELETE"):
            with self.subTest(method=method):
                response = client.options(
                    "/api/history/test-session",
                    headers={
                        "Origin": "https://studio.example.test",
                        "Access-Control-Request-Method": method,
                        "Access-Control-Request-Headers": "Content-Type",
                    },
                )

                self.assertEqual(response.status_code, 200)
                self.assertEqual(
                    response.headers.get("Access-Control-Allow-Origin"),
                    "https://studio.example.test",
                )
                allowed_methods = response.headers.get(
                    "Access-Control-Allow-Methods", ""
                )
                self.assertIn(method, allowed_methods.split(", "))


if __name__ == "__main__":
    unittest.main()
