import unittest
from unittest.mock import patch

from app import app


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

    @patch("app.humanize")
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


if __name__ == "__main__":
    unittest.main()
