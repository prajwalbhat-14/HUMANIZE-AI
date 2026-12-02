import os
import tempfile
import unittest

from app import create_app
from services.analysis import analyze_diagnostics, analyze_originality


class FakeSimilarityProvider:
    authorized = True
    disclosure = "Selected provider receives both submitted text versions."
    limitations = "Its results are provider-specific and not definitive."

    def __init__(self):
        self.calls = []

    def compare(self, original_text, revised_text):
        self.calls.append((original_text, revised_text))
        return {"summary": "provider result"}


class AnalysisApiTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.database_path = os.path.join(self.temp_dir.name, "history.sqlite3")
        self.app = create_app({"HISTORY_DATABASE_PATH": self.database_path})
        self.client = self.app.test_client()

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_originality_reports_limited_comparison_and_repeated_phrases(self):
        original = "The team worked together on the project and shared the results."
        revised = (
            "The team worked together on the project, then shared clear results."
        )

        response = self.client.post(
            "/api/originality/analyze",
            json={"original_text": original, "revised_text": revised},
        )

        self.assertEqual(response.status_code, 200)
        body = response.get_json()
        self.assertEqual(body["analysis_type"], "local_heuristic")
        self.assertTrue(body["comparison"]["available"])
        self.assertIsInstance(body["comparison"]["word_overlap_percent"], float)
        self.assertEqual(
            body["comparison"]["method"],
            "case-insensitive unique-word Jaccard overlap",
        )
        self.assertIn("not a plagiarism score", body["comparison"]["explanation"])
        self.assertEqual(body["external_provider"]["status"], "not_configured")
        self.assertEqual(
            body["citation_guidance"]["status"],
            "not_requested",
        )

    def test_repeated_phrases_are_detected_from_single_text(self):
        text = (
            "Careful review preserves the original claim. Careful review "
            "preserves the original claim."
        )

        result = analyze_originality(revised_text=text)

        self.assertTrue(result["repeated_phrases"])
        self.assertIn("careful review preserves the original claim", [
            item["phrase"] for item in result["repeated_phrases"]
        ])
        self.assertFalse(result["comparison"]["available"])

    def test_citation_advice_is_opt_in_and_does_not_invent_references(self):
        text = (
            'The report states "A sufficiently long quoted statement needs '
            'careful attribution". Studies show 42 percent of participants '
            "prefer the method."
        )

        skipped = self.client.post(
            "/api/originality/analyze", json={"text": text}
        ).get_json()
        self.assertEqual(skipped["citation_guidance"]["status"], "not_requested")
        self.assertEqual(skipped["citation_guidance"]["findings"], [])

        reviewed = self.client.post(
            "/api/originality/analyze",
            json={"text": text, "review_citations": True},
        )

        self.assertEqual(reviewed.status_code, 200)
        guidance = reviewed.get_json()["citation_guidance"]
        self.assertTrue(guidance["advisory_only"])
        self.assertEqual(guidance["status"], "advisory_only")
        self.assertIn(
            "quoted_material",
            [finding["category"] for finding in guidance["findings"]],
        )
        self.assertIn(
            "claim_may_need_source",
            [finding["category"] for finding in guidance["findings"]],
        )
        self.assertIn("No references are generated", guidance["message"])

    def test_quote_with_recognizable_citation_is_not_flagged(self):
        text = 'The author wrote "A sufficiently long quoted passage is here" (Smith, 2022).'

        result = self.client.post(
            "/api/originality/analyze",
            json={"text": text, "review_citations": True},
        ).get_json()

        quote_findings = [
            finding for finding in result["citation_guidance"]["findings"]
            if finding["category"] == "quoted_material"
        ]
        self.assertEqual(quote_findings, [])

    def test_external_provider_requires_configuration_adapter_and_consent(self):
        self.app.config["SIMILARITY_PROVIDER"] = "authorized-example"
        provider = FakeSimilarityProvider()
        self.app.extensions["similarity_providers"]["authorized-example"] = provider
        one_text_only = self.client.post(
            "/api/originality/analyze",
            json={
                "text": "Single draft",
                "external_provider_consent": True,
            },
        ).get_json()["external_provider"]
        self.assertEqual(one_text_only["status"], "comparison_required")
        self.assertEqual(provider.calls, [])

        self.app.extensions["similarity_providers"].clear()
        unavailable = self.client.post(
            "/api/originality/analyze",
            json={
                "original_text": "Original text",
                "revised_text": "Revised text",
                "external_provider_consent": True,
            },
        ).get_json()["external_provider"]
        self.assertEqual(unavailable["status"], "unavailable")

        self.app.extensions["similarity_providers"]["authorized-example"] = provider
        consent_required = self.client.post(
            "/api/originality/analyze",
            json={
                "original_text": "Original text",
                "revised_text": "Revised text",
            },
        ).get_json()["external_provider"]
        self.assertEqual(consent_required["status"], "consent_required")
        self.assertEqual(provider.calls, [])

        completed = self.client.post(
            "/api/originality/analyze",
            json={
                "original_text": "Original text",
                "revised_text": "Revised text",
                "external_provider_consent": True,
            },
        ).get_json()["external_provider"]
        self.assertEqual(completed["status"], "completed")
        self.assertEqual(provider.calls, [("Original text", "Revised text")])
        self.assertIn("disclosure", completed)
        self.assertIn("limitations", completed)

    def test_diagnostics_return_explanations_and_actionable_signals(self):
        text = (
            "In order to explain this, the first sentence is very long and "
            "contains enough words to make the explanation difficult to follow "
            "without careful review for readers who need a direct answer. "
            "In addition, the repeated phrase is used "
            "again. In addition, the repeated phrase is used again. "
            "In addition, the repeated phrase is used again. "
            "Careful review preserves the original claim. Careful review "
            "preserves the original claim. "
            "Another sentence has a distinct length and purpose. "
            "A final sentence concludes this example."
        )

        response = self.client.post(
            "/api/diagnostics/analyze",
            json={"text": text, "language": "English"},
        )

        self.assertEqual(response.status_code, 200)
        body = response.get_json()
        self.assertEqual(body["analysis_type"], "local_heuristic")
        categories = [finding["category"] for finding in body["findings"]]
        self.assertIn("filler", categories)
        self.assertIn("transitions", categories)
        self.assertIn("repetition", categories)
        self.assertIn("clarity", categories)
        self.assertEqual(body["metrics"]["readability"]["status"], "estimate")
        self.assertGreater(body["summary"]["word_count"], 0)
        for finding in body["findings"]:
            self.assertTrue(finding["reason"])
            self.assertTrue(finding["suggestion"])

    def test_non_english_readability_is_not_reported_as_english_score(self):
        result = analyze_diagnostics(
            "Ceci est une phrase de test.", language="French"
        )

        self.assertEqual(
            result["metrics"]["readability"]["status"],
            "not_available_for_language",
        )
        self.assertIsNone(result["metrics"]["readability"]["score"])

    def test_routes_reject_invalid_shapes_types_and_oversized_text(self):
        cases = (
            ("/api/originality/analyze", ["not", "an", "object"], 400),
            (
                "/api/originality/analyze",
                {"text": "Draft", "review_citations": "yes"},
                400,
            ),
            (
                "/api/originality/analyze",
                {"text": "Draft", "external_provider_consent": 1},
                400,
            ),
            ("/api/originality/analyze", {}, 400),
            ("/api/diagnostics/analyze", {"text": ""}, 400),
            (
                "/api/diagnostics/analyze",
                {"text": "Draft", "language": True},
                400,
            ),
        )
        for path, body, expected_status in cases:
            with self.subTest(path=path, body=body):
                response = self.client.post(path, json=body)
                self.assertEqual(response.status_code, expected_status)

        limited_app = create_app(
            {
                "MAX_TEXT_LENGTH": 5,
                "HISTORY_DATABASE_PATH": self.database_path,
            }
        )
        response = limited_app.test_client().post(
            "/api/diagnostics/analyze", json={"text": "six six"}
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("configured text limit", response.get_json()["error"])


if __name__ == "__main__":
    unittest.main()
