import unittest
from unittest.mock import patch

from humanizer import humanize


class HumanizerCitationReviewTests(unittest.TestCase):
    @patch("humanizer.generate")
    def test_citation_review_is_opt_in(self, generate):
        generate.return_value = "Edited text."

        result = humanize("Original text.", passes=1)

        self.assertNotIn("citation_review", result)
        self.assertEqual(generate.call_count, 1)

    @patch("humanizer.generate")
    def test_citation_review_is_advisory_and_separate(self, generate):
        generate.side_effect = ["Edited text.", "- The date may need a source."]

        result = humanize("Original text.", passes=1, include_citation_review=True)

        self.assertEqual(result["final"], "Edited text.")
        self.assertEqual(result["citation_review"], "- The date may need a source.")
        self.assertIn("Do not assess AI authorship, plagiarism, or detector results.", generate.call_args.args[0])


if __name__ == "__main__":
    unittest.main()
