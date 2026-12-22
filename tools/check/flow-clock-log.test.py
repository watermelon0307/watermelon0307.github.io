"""Check that the existing status command prints only bounded aggregate fields."""
import io
import json
import os
from contextlib import redirect_stdout
from pathlib import Path
import runpy
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
REPORT = dict(begin_utc="2026-12-20 06:30", end_exclusive_utc="2026-12-20 18:30",
              minutes=720, good_minutes=0, unobserved_minutes=720, repeated_minutes=0,
              unsuccessful_runs=0, longest_without_success=720, p95_start_offset_ms=None,
              p95_run_ms=None, max_run_ms=None)
SCRIPT = ROOT / ".github/scripts/flow-worker.py"


class ClockReport(unittest.TestCase):
    def command(self, row):
        requests = []

        def answer(request, timeout):
            requests.append(json.loads(request.data)["query"])
            result = dict(active=True) if len(requests) == 1 else row
            return io.BytesIO(json.dumps([result]).encode())

        stream = io.StringIO()
        with patch.dict(os.environ, {"OPERATION": "status", "SUPABASE_ACCESS_TOKEN": "TEST-ONLY"}), \
                patch("urllib.request.urlopen", answer), redirect_stdout(stream):
            runpy.run_path(str(SCRIPT))
        self.assertEqual(len(requests), 2)
        self.assertEqual(requests[0], "select active from cron.job where jobname='warmth-flow-v1'")
        self.assertEqual(requests[1], (ROOT / "supabase/sql/flow-clock-health.sql").read_text())
        self.assertNotRegex(requests[1].lower(), r"\b(insert|delete|update|alter|drop|create|call|command|return_message)\b")
        self.assertNotIn("warmth_flow_jobs", requests[1])
        return stream.getvalue()

    def test_window_only(self):
        text = self.command({**REPORT, "result": "PRIVATE", "request": "PRIVATE"})
        self.assertNotIn("PRIVATE", text)
        self.assertNotIn("TEST-ONLY", text)
        self.assertEqual(json.loads(text[text.index("{"):]), REPORT)

    def test_unexpected_data(self):
        for key, value in [("good_minutes", "PRIVATE"), ("max_run_ms", True), ("minutes", 120),
                           ("unobserved_minutes", -1), ("begin_utc", "PRIVATE")]:
            with self.subTest(key=key), self.assertRaises(SystemExit) as err:
                self.command({**REPORT, key: value})
            self.assertNotIn("PRIVATE", str(err.exception))


if __name__ == "__main__":
    unittest.main()
