import os
import unittest
from unittest.mock import patch

from config import DEFAULT_CORS_ORIGINS, _parse_cors_origins, load_config


class BackendConfigTests(unittest.TestCase):
    def test_defaults_keep_local_frontend_origins_and_bounded_requests(self):
        with patch.dict(os.environ, {}, clear=True):
            config = load_config()

        self.assertEqual(config["CORS_ORIGINS"], list(DEFAULT_CORS_ORIGINS))
        self.assertEqual(config["MAX_CONTENT_LENGTH"], 1024 * 1024)
        self.assertEqual(config["MAX_TEXT_LENGTH"], 30000)
        self.assertEqual(config["FLASK_HOST"], "127.0.0.1")
        self.assertEqual(config["FLASK_PORT"], 5000)
        self.assertTrue(config["HISTORY_DATABASE_PATH"].endswith(
            os.path.join("backend", "data", "writing_history.sqlite3")
        ))
        self.assertIsNone(config["SIMILARITY_PROVIDER"])
        self.assertNotIn("OPENAI_API_KEY", config)

    def test_explicit_cors_origins_are_parsed_and_deduplicated(self):
        self.assertEqual(
            _parse_cors_origins(
                "https://studio.example.test, https://studio.example.test"
            ),
            ["https://studio.example.test"],
        )

    def test_cors_rejects_wildcards_and_non_origin_urls(self):
        for value in ("*", "https://example.test/path", "file://local"):
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    _parse_cors_origins(value)

    def test_invalid_port_is_rejected(self):
        with patch.dict(os.environ, {"FLASK_PORT": "70000"}, clear=True):
            with self.assertRaisesRegex(ValueError, "FLASK_PORT"):
                load_config()

    def test_text_limit_cannot_exceed_request_body_limit(self):
        with patch.dict(
            os.environ,
            {"MAX_CONTENT_LENGTH": "1024", "MAX_TEXT_LENGTH": "2048"},
            clear=True,
        ):
            with self.assertRaisesRegex(ValueError, "MAX_TEXT_LENGTH"):
                load_config()

    def test_similarity_provider_setting_is_a_bounded_identifier(self):
        with patch.dict(
            os.environ, {"SIMILARITY_PROVIDER": "authorized-provider"}, clear=True
        ):
            self.assertEqual(load_config()["SIMILARITY_PROVIDER"], "authorized-provider")

        with patch.dict(
            os.environ, {"SIMILARITY_PROVIDER": "provider/with/path"}, clear=True
        ):
            with self.assertRaisesRegex(ValueError, "SIMILARITY_PROVIDER"):
                load_config()


if __name__ == "__main__":
    unittest.main()
