"""Manage only the WARMTH Flow job. No account records, inputs or tickets in CI logs."""
import json
import os
from pathlib import Path
import time
import urllib.error
import urllib.request
from uuid import uuid4

PROJECT = "lsgxrixqabdtlabjqyuz"
ENDPOINT = f"https://{PROJECT}.supabase.co/functions/v1/flow"


def query(sql):
    req = urllib.request.Request(
        f"https://api.supabase.com/v1/projects/{PROJECT}/database/query",
        json.dumps({"query": sql}).encode(),
        headers={"Authorization": "Bearer " + os.environ["SUPABASE_ACCESS_TOKEN"],
                 "Content-Type": "application/json", "User-Agent": "Warmth-Flow-Deploy"})
    try:
        with urllib.request.urlopen(req, timeout=40) as response:
            return json.load(response)
    except urllib.error.HTTPError as err:
        raise SystemExit(f"Database operation failed (HTTP {err.code})") from None


def check_api():
    for data, status in [(None, 200), ({"action": "list"}, 401), ({"action": "dispatch"}, 403)]:
        req = urllib.request.Request(ENDPOINT, data=json.dumps(data).encode() if data else None,
                                     headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                if resp.status != status or json.load(resp).get("version") != 1:
                    raise SystemExit("Unexpected API response")
        except urllib.error.HTTPError as err:
            if err.code != status:
                raise SystemExit(f"Unexpected API status {err.code}") from None
    print("API ready; unauthenticated access and invalid dispatch denied")


operation = os.environ["OPERATION"]
if operation in ("deploy", "verify"):
    check_api()
if operation == "deploy":
    query(Path("supabase/sql/flow.sql").read_text())
elif operation == "pause":
    query("select cron.alter_job(jobid,active=>false) from cron.job where jobname='warmth-flow-v1'")
rows = query("select active from cron.job where jobname='warmth-flow-v1'")
enabled = len(rows) == 1 and rows[0]["active"] is True
print("Scheduler enabled:", enabled)
if operation != "status" and enabled != (operation != "pause"):
    raise SystemExit("Unexpected scheduler state")
if operation in ("deploy", "verify"):
    probe = str(uuid4())
    query("insert into public.warmth_flow_jobs (request_id,payload,due_at) values "
          f"('{probe}', jsonb_build_object('probe','clock'), now())")
    for _ in range(20):
        time.sleep(7)
        status = query("select state, (result#>>'{outputs,0,iso}')::timestamptz >= created_at - interval '5 seconds' "
                       "and jsonb_array_length(result->'steps')=3 as valid from public.warmth_flow_jobs "
                       f"where owner_id is null and request_id='{probe}'")
        if status and status[0]["state"] in ("done", "failed"):
            if status[0].get("valid") and status[0]["state"] == "done":
                print("Clock workflow completed via cron, pg_net and the deployed worker")
                break
            raise SystemExit("Clock workflow failed")
    else:
        raise SystemExit("Clock workflow not confirmed")

# The scheduler's database invocation ends before the HTTP worker can
# return a result. Count only the minute ticks here. The separate verify
# operation is the end-to-end check.
if operation == "status":
    from datetime import datetime

    rows = query(Path("supabase/sql/flow-clock-health.sql").read_text())
    if len(rows) != 1:
        raise SystemExit("Expected one Flow scheduler job")
    sample = rows[0]
    report = {}
    for key in ("begin_utc", "end_exclusive_utc"):
        value = sample.get(key)
        try:
            report[key] = datetime.strptime(value, "%Y-%m-%d %H:%M").strftime("%Y-%m-%d %H:%M")
        except (ValueError, TypeError):
            raise SystemExit("Unexpected scheduler window") from None
    for key in ("minutes", "good_minutes", "unobserved_minutes", "repeated_minutes",
                "unsuccessful_runs", "longest_without_success", "p95_start_offset_ms",
                "p95_run_ms", "max_run_ms"):
        value = sample.get(key)
        if not ((type(value) is int and value >= 0) or (value is None and key.endswith("_ms"))):
            raise SystemExit("Unexpected scheduler metric")
        report[key] = value
    if report["minutes"] != 720:
        raise SystemExit("Unexpected scheduler coverage")
    print("Flow minute ticks only (not task completion)", json.dumps(report, sort_keys=True))
