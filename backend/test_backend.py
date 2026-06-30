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
        state.pending_checks.clear()
        try:
            from firewall import approval
            approval._pending_approvals.clear()
        except ImportError:
            pass
        state.active_task = None

    def test_health(self):
        response = self.client.get("/api/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json().get("status"), "ok")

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
        from firewall import approval
        import datetime
        mock_req = approval.ApprovalRequest(
            approval_id="test1234",
            tool="write_file",
            arguments={"filename": "demo.py", "content": "print(1)"},
            status="pending",
            created_at=datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z"),
            future=asyncio.get_event_loop().create_future()
        )
        approval._pending_approvals["test1234"] = mock_req
        
        # Keep legacy state consistent for the test context if needed
        state.pending_checks["test1234"] = state.PendingCheck(
            check_id="test1234",
            tool="write_file",
            arguments={"filename": "demo.py", "content": "print(1)"},
            timestamp=mock_req.created_at,
            future=mock_req.future
        )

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
        self.assertTrue(mock_req.future.done())
        self.assertEqual(mock_req.future.result(), ("allow", "Looks good"))

if __name__ == "__main__":
    unittest.main()
