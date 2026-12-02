import os
import sqlite3
import tempfile
import unittest
from contextlib import closing
from urllib.parse import quote

from app import create_app


class WritingHistoryApiTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.database_path = os.path.join(self.temp_dir.name, "history.sqlite3")
        self.app = create_app(
            {
                "TESTING": True,
                "HISTORY_DATABASE_PATH": self.database_path,
                "MAX_TEXT_LENGTH": 2000,
            }
        )
        self.client = self.app.test_client()

    def tearDown(self):
        self.temp_dir.cleanup()

    def create_session(self, **overrides):
        payload = {
            "title": "Research draft",
            "original_text": "Original claim with citation [1].",
            "revised_text": "Revised claim with citation [1].",
            "mode": "student_research",
            "tone": "academic",
            "provider": "ollama",
            "model": "mistral",
            "stage_outputs": [
                {"name": "Structure", "output": "Revised claim with citation [1]."}
            ],
        }
        payload.update(overrides)
        return self.client.post("/api/history", json=payload)

    def test_database_initializes_and_session_persists_across_app_instances(self):
        created = self.create_session()
        self.assertEqual(created.status_code, 201)
        self.assertTrue(os.path.isfile(self.database_path))

        record = created.get_json()["session"]
        second_app = create_app(
            {
                "TESTING": True,
                "HISTORY_DATABASE_PATH": self.database_path,
                "MAX_TEXT_LENGTH": 2000,
            }
        )
        response = second_app.test_client().get(
            "/api/history/{}".format(record["id"])
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["session"], record)
        self.assertEqual(record["original_text"], "Original claim with citation [1].")
        self.assertEqual(record["stage_outputs"][0]["name"], "Structure")
        self.assertEqual(record["provider"], "ollama")
        self.assertEqual(record["model"], "mistral")
        self.assertTrue(record["created_at"].endswith("Z"))

    def test_create_defaults_support_a_draft_and_never_stores_unknown_fields(self):
        response = self.client.post(
            "/api/history",
            json={
                "original_text": "Unedited draft.",
                "api_key": "must-not-be-persisted",
            },
        )
        self.assertEqual(response.status_code, 400)

        response = self.client.post(
            "/api/history",
            json={"original_text": "Unedited draft."},
        )
        self.assertEqual(response.status_code, 201)
        record = response.get_json()["session"]
        self.assertEqual(record["revised_text"], "")
        self.assertEqual(record["stage_outputs"], [])
        self.assertEqual(record["provider"], "openai")
        self.assertIsNone(record["model"])
        with closing(sqlite3.connect(self.database_path)) as connection:
            with connection:
                stored = connection.execute(
                    "SELECT * FROM writing_sessions WHERE id = ?", (record["id"],)
                ).fetchone()
        self.assertNotIn("must-not-be-persisted", repr(stored))

    def test_list_search_is_parameterized_literal_and_returns_summaries(self):
        self.create_session(title="Alpha 100%_draft")
        self.create_session(title="Beta draft")

        listed = self.client.get("/api/history")
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(listed.get_json()["count"], 2)
        self.assertNotIn("original_text", listed.get_json()["sessions"][0])

        literal_search = quote("100%_")
        searched = self.client.get("/api/history?search={}".format(literal_search))
        self.assertEqual(searched.status_code, 200)
        self.assertEqual(searched.get_json()["count"], 1)
        self.assertEqual(
            searched.get_json()["sessions"][0]["title"], "Alpha 100%_draft"
        )

    def test_rename_and_delete_require_valid_existing_sessions(self):
        created = self.create_session()
        session_id = created.get_json()["session"]["id"]

        renamed = self.client.patch(
            "/api/history/{}".format(session_id),
            json={"title": "Renamed draft"},
        )
        self.assertEqual(renamed.status_code, 200)
        self.assertEqual(renamed.get_json()["session"]["title"], "Renamed draft")
        self.assertEqual(
            renamed.get_json()["session"]["original_text"],
            "Original claim with citation [1].",
        )
        self.assertEqual(
            self.client.patch(
                "/api/history/{}".format(session_id), json={"title": " "}
            ).status_code,
            400,
        )
        self.assertEqual(
            self.client.delete("/api/history/{}".format(session_id)).status_code,
            204,
        )
        self.assertEqual(
            self.client.get("/api/history/{}".format(session_id)).status_code,
            404,
        )
        self.assertEqual(
            self.client.delete("/api/history/{}".format(session_id)).status_code,
            404,
        )

    def test_create_rejects_invalid_fields_and_limits(self):
        invalid_payloads = (
            [],
            {"original_text": " "},
            {"original_text": "text", "provider": "external"},
            {"original_text": "text", "mode": "unknown"},
            {"original_text": "text", "stage_outputs": [{"name": "Stage"}]},
            {"original_text": "x" * 2001},
        )
        for payload in invalid_payloads:
            with self.subTest(payload=type(payload).__name__):
                response = self.client.post("/api/history", json=payload)
                self.assertEqual(response.status_code, 400)

        self.assertEqual(
            self.client.get("/api/history?limit=0").status_code,
            400,
        )
        self.assertEqual(
            self.client.get("/api/history?search={}".format("x" * 201)).status_code,
            400,
        )

    def test_search_does_not_interpret_user_sql(self):
        self.create_session()
        response = self.client.get(
            "/api/history?search={}".format(quote("' OR 1=1 --"))
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["count"], 0)


if __name__ == "__main__":
    unittest.main()
