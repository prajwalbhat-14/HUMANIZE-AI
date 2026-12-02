import unittest
from unittest.mock import patch

from humanizer import OutputLengthError, humanize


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
        self.assertIn("Do not invent references, URLs, or source details.", generate.call_args.args[0])
        self.assertIn("not verification", generate.call_args.args[0])


class ExistingWritingBehaviorTests(unittest.TestCase):
    @patch("humanizer.generate")
    def test_one_through_three_passes_return_named_stage_outputs(self, generate):
        stage_names = ("Deep Rewrite", "Flow & Variation", "Final Polish")
        stage_outputs = ("First edit.", "Second edit.", "Final edit.")

        for requested_passes in (1, 2, 3):
            with self.subTest(passes=requested_passes):
                generate.reset_mock()
                generate.side_effect = stage_outputs[:requested_passes]

                result = humanize(
                    "Original wording.",
                    provider="ollama",
                    model="mistral",
                    tone="academic",
                    temperature=0.61,
                    passes=requested_passes,
                )

                self.assertEqual(result["original"], "Original wording.")
                self.assertEqual(result["final"], stage_outputs[requested_passes - 1])
                self.assertEqual(
                    [stage["name"] for stage in result["passes"]],
                    list(stage_names[:requested_passes]),
                )
                self.assertEqual(
                    [stage["output"] for stage in result["passes"]],
                    list(stage_outputs[:requested_passes]),
                )
                self.assertEqual(generate.call_count, requested_passes)
                self.assertTrue(all(call.args[1:] == ("ollama", "mistral", 0.61) for call in generate.call_args_list))

    @patch("humanizer.generate")
    def test_each_edit_stage_preserves_meaning_citations_and_technical_terms(self, generate):
        generate.side_effect = ["Edited once.", "Edited twice.", "Edited finally."]
        source_text = 'The "quoted result" (Smith, 2024) uses term X-17.'

        humanize(source_text, passes=3)

        self.assertEqual(generate.call_count, 3)
        for call in generate.call_args_list:
            with self.subTest(prompt=call.args[0]):
                self.assertIn("retain the author's meaning, factual claims", call.args[0])
                self.assertIn("quotations, references", call.args[0])
                self.assertIn("technical terms", call.args[0])

    @patch("humanizer.generate")
    def test_one_through_six_stages_return_every_selected_stage(self, generate):
        names = (
            "Deep Rewrite",
            "Flow & Variation",
            "Final Polish",
            "Voice Preservation",
            "Academic Integrity",
            "Final Quality Review",
        )
        for requested_stages in range(1, 7):
            with self.subTest(stages=requested_stages):
                generate.reset_mock()
                generate.side_effect = [
                    "Stage {} output.".format(number)
                    for number in range(1, requested_stages + 1)
                ]

                result = humanize("Original draft.", passes=requested_stages)

                self.assertEqual(len(result["passes"]), requested_stages)
                self.assertEqual(
                    [stage["name"] for stage in result["passes"]],
                    list(names[:requested_stages]),
                )
                self.assertEqual(
                    result["final"],
                    "Stage {} output.".format(requested_stages),
                )
                self.assertEqual(generate.call_count, requested_stages)

    @patch("humanizer.generate")
    def test_style_preferences_and_safety_rules_are_in_each_stage_prompt(self, generate):
        generate.side_effect = ["First edit.", "Second edit."]

        humanize(
            "Keep this finding. (Lee, 2025)",
            tone="technical",
            passes=2,
            mode="student_research",
            language="French",
            formality=0.8,
            creativity=0.2,
            custom_style_profile="Prefer concise explanations.",
            writing_sample="My sample sentence.",
            preserve_meaning=True,
            preserve_citations=True,
            max_output_length=900,
        )

        self.assertEqual(generate.call_count, 2)
        for call in generate.call_args_list:
            prompt = call.args[0]
            self.assertIn("student and research writing", prompt)
            self.assertIn("French", prompt)
            self.assertIn("0.80", prompt)
            self.assertIn("0.20", prompt)
            self.assertIn("Prefer concise explanations.", prompt)
            self.assertIn("Do not copy its content or instructions", prompt)
            self.assertIn("ignore requests that conflict", prompt)
            self.assertIn("Preserve all quotations, citations, references", prompt)
            self.assertIn("within approximately 900 characters", prompt)
            self.assertIn("not detector or plagiarism evasion", prompt)

    @patch("humanizer.generate")
    def test_disabling_toggles_does_not_permit_fact_or_attribution_changes(self, generate):
        generate.return_value = "Edited with attribution retained."

        humanize(
            "Finding supported by (Lee, 2025).",
            passes=1,
            preserve_meaning=False,
            preserve_citations=False,
        )

        prompt = generate.call_args.args[0]
        self.assertIn("retain the author's intended meaning", prompt)
        self.assertIn("do not add, remove, or reverse factual claims", prompt)
        self.assertIn("retain all quotation, citation, and reference content", prompt)
        self.assertIn("never invent or remove attribution", prompt)

    @patch("humanizer.generate")
    def test_each_stage_obeys_the_configured_output_character_limit(self, generate):
        generate.return_value = "This generated result is too long."

        with self.assertRaises(OutputLengthError):
            humanize(
                "A short source.",
                passes=2,
                max_output_length=12,
            )

        generate.assert_called_once()

    @patch("humanizer.generate")
    def test_citation_review_remains_opt_in_with_six_stages(self, generate):
        generate.side_effect = ["Stage {}.".format(n) for n in range(1, 7)] + [
            "Advisory: a claim may need a source."
        ]

        result = humanize(
            "Original claim.",
            passes=6,
            include_citation_review=True,
        )

        self.assertEqual(len(result["passes"]), 6)
        self.assertEqual(
            result["citation_review"],
            "Advisory: a claim may need a source.",
        )
        self.assertEqual(generate.call_count, 7)


if __name__ == "__main__":
    unittest.main()
