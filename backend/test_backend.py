import unittest
import asyncio
from fastapi.testclient import TestClient

import sys
import os

# Insert backend path
backend_path = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, backend_path)

import config
import state
from main import app

class TestSecureFlow(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Initialize config
        config.init()
        cls.client = TestClient(app)

    def setUp(self):
        # Reset state values before each test
        state.pending_checks.clear()
        state.active_task = None

    def test_health(self):
        response = self.client.get("/api/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})

    def test_settings(self):
        response = self.client.get("/api/settings")
        self.assertEqual(response.status_code, 200)
        self.assertIn("llm_provider", response.json())

        # Update setting
        update_data = {"llm_model": "qwen2.5:3b"}
        response = self.client.put("/api/settings", json=update_data)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["llm_model"], "qwen2.5:3b")

    def test_rules(self):
        response = self.client.get("/api/rules")
        self.assertEqual(response.status_code, 200)
        self.assertIn("read_file", response.json())

        # Update rule
        update_data = {"write_file": "block"}
        response = self.client.put("/api/rules", json=update_data)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["write_file"], "block")

    def test_pending_and_decide(self):
        # 1. Initially no pending checks
        response = self.client.get("/api/pending")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [])

        # 2. Mock adding a pending check
        future = asyncio.get_event_loop().create_future()
        mock_check = state.PendingCheck(
            check_id="test1234",
            tool="write_file",
            arguments={"filename": "demo.py", "content": "print(1)"},
            timestamp="2026-06-29T12:00:00Z",
            future=future
        )
        state.pending_checks["test1234"] = mock_check

        # 3. Check /api/pending again
        response = self.client.get("/api/pending")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()), 1)
        self.assertEqual(response.json()[0]["check_id"], "test1234")

        # 4. Resolve the decision
        decide_payload = {"decision": "allow", "reason": "Looks good"}
        response = self.client.post("/api/decide/test1234", json=decide_payload)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"check_id": "test1234", "decision": "allow"})
        self.assertTrue(future.done())
        self.assertEqual(future.result(), ("allow", "Looks good"))

if __name__ == "__main__":
    unittest.main()
