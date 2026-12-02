import os
import tempfile
import unittest
from io import BytesIO

from docx import Document
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph

from app import create_app
from services.document_exporter import _build_pdf_story


class DocumentExportApiTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.app = create_app(
            {
                "TESTING": True,
                "HISTORY_DATABASE_PATH": os.path.join(
                    self.temp_dir.name, "history.sqlite3"
                ),
                "MAX_TEXT_LENGTH": 2000,
            }
        )
        self.client = self.app.test_client()

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_txt_export_preserves_text_and_returns_download_headers(self):
        text = (
            "Research findings\n\n"
            "The cited claim remains unchanged [1].\n\n"
            "References\n"
            "Smith, J. (2022). A study. https://example.test"
        )

        response = self.client.post(
            "/api/export",
            json={"format": "txt", "text": text},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.mimetype, "text/plain")
        self.assertEqual(response.data, text.encode("utf-8"))
        self.assertIn(
            'attachment; filename=humanizeai-export.txt',
            response.headers["Content-Disposition"],
        )

    def test_docx_export_formats_headings_and_keeps_citations(self):
        text = (
            "# Research findings\n\n"
            "The cited claim remains unchanged [1].\n\n"
            "## References\n"
            "Smith, J. (2022). A study. https://example.test"
        )

        response = self.client.post(
            "/api/export",
            json={"format": "docx", "text": text},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.mimetype,
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        )
        document = Document(BytesIO(response.data))
        paragraphs = [(paragraph.text, paragraph.style.name) for paragraph in document.paragraphs]
        self.assertIn(("Research findings", "Heading 1"), paragraphs)
        self.assertIn(("References", "Heading 2"), paragraphs)
        self.assertIn(
            ("Smith, J. (2022). A study. https://example.test", "Normal"),
            paragraphs,
        )
        reference = next(
            paragraph
            for paragraph in document.paragraphs
            if paragraph.text.startswith("Smith, J.")
        )
        self.assertEqual(reference.paragraph_format.left_indent.twips, 720)
        self.assertEqual(reference.paragraph_format.first_line_indent.twips, -720)
        self.assertIn(
            ("The cited claim remains unchanged [1].", "Normal"),
            paragraphs,
        )

    def test_pdf_export_returns_a_pdf_attachment(self):
        response = self.client.post(
            "/api/export",
            json={
                "format": "pdf",
                "text": "Research findings\n\nClaim [1].\n\nReferences\nSmith (2022).",
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.mimetype, "application/pdf")
        self.assertTrue(response.data.startswith(b"%PDF-"))
        self.assertIn(
            'attachment; filename=humanizeai-export.pdf',
            response.headers["Content-Disposition"],
        )

    def test_pdf_export_supports_common_unicode_and_escapes_markup_text(self):
        response = self.client.post(
            "/api/export",
            json={
                "format": "pdf",
                "text": "Résumé — “claim” & <evidence> [1].",
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data.startswith(b"%PDF-"))
        self.assertGreater(len(response.data), 1000)

    def test_pdf_story_keeps_reference_text_and_hanging_indent(self):
        story = _build_pdf_story(
            "## Findings\n\n"
            "The supported claim remains [1].\n\n"
            "# References\n"
            "Smith, J. (2022). A study & its findings. https://example.test"
        )
        paragraphs = [item for item in story if isinstance(item, Paragraph)]

        self.assertIn("Findings", [paragraph.getPlainText() for paragraph in paragraphs])
        self.assertIn("References", [paragraph.getPlainText() for paragraph in paragraphs])
        reference = next(
            paragraph
            for paragraph in paragraphs
            if paragraph.getPlainText().startswith("Smith, J.")
        )
        self.assertIn("&amp;", reference.text)
        self.assertEqual(reference.style.leftIndent, 0.5 * inch)
        self.assertEqual(reference.style.firstLineIndent, -0.5 * inch)

    def test_saved_session_can_export_original_or_revised_content(self):
        created = self.client.post(
            "/api/history",
            json={
                "original_text": "Original wording [1].",
                "revised_text": "Revised wording [1].",
                "provider": "ollama",
                "model": "mistral",
            },
        )
        self.assertEqual(created.status_code, 201)
        session_id = created.get_json()["session"]["id"]

        original = self.client.post(
            "/api/export",
            json={
                "format": "txt",
                "session_id": session_id,
                "selection": "original",
            },
        )
        revised = self.client.post(
            "/api/export",
            json={
                "format": "txt",
                "session_id": session_id,
                "selection": "revised",
            },
        )

        self.assertEqual(original.status_code, 200)
        self.assertEqual(original.data, b"Original wording [1].")
        self.assertEqual(revised.status_code, 200)
        self.assertEqual(revised.data, b"Revised wording [1].")

    def test_invalid_export_requests_are_rejected_without_data_changes(self):
        invalid_requests = (
            [],
            {"format": "html", "text": "Draft"},
            {"format": "pdf", "text": " "},
            {"format": "txt", "text": "Draft", "unexpected": True},
            {
                "format": "txt",
                "text": "Draft",
                "session_id": "not-allowed-with-text",
            },
            {
                "format": "txt",
                "session_id": "missing-session",
                "selection": "unsupported",
            },
        )
        for payload in invalid_requests:
            with self.subTest(payload=payload):
                response = self.client.post("/api/export", json=payload)
                self.assertEqual(response.status_code, 400)
                self.assertIsInstance(response.get_json()["error"], str)

    def test_export_rejects_text_beyond_configured_limit(self):
        limited_app = create_app(
            {
                "TESTING": True,
                "HISTORY_DATABASE_PATH": os.path.join(
                    self.temp_dir.name, "limited.sqlite3"
                ),
                "MAX_TEXT_LENGTH": 5,
            }
        )

        response = limited_app.test_client().post(
            "/api/export",
            json={"format": "txt", "text": "123456"},
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("5 characters", response.get_json()["error"])

    def test_missing_saved_session_returns_not_found(self):
        response = self.client.post(
            "/api/export",
            json={
                "format": "docx",
                "session_id": "00000000-0000-0000-0000-000000000000",
                "selection": "revised",
            },
        )

        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.get_json(), {"error": "Writing session not found."})


if __name__ == "__main__":
    unittest.main()
