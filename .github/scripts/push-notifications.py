"""Install only the reviewed push SQL. Report booleans, never keys or subscription details."""
import json
import os
from pathlib import Path
import time
import urllib.error
import urllib.request


PROJECT = "lsgxrixqabdtlabjqyuz"
API = f"https://api.supabase.com/v1/projects/{PROJECT}/database/query"
PUSH = f"https://{PROJECT}.supabase.co/functions/v1/push"


def query(sql):
    req = urllib.request.Request(API, json.dumps({"query": sql}).encode(), headers={
        "Authorization": "Bearer " + os.environ["SUPABASE_ACCESS_TOKEN"],
        "Content-Type": "application/json", "User-Agent": "Warmth-Push-Deploy"})
    try:
        with urllib.request.urlopen(req, timeout=50) as response:
            return json.load(response)
    except urllib.error.HTTPError as err:
        raise SystemExit(f"Push database operation failed (HTTP {err.code})") from None


def ready():
    try:
        req = urllib.request.Request(PUSH, headers={"Cache-Control": "no-cache"})
        with urllib.request.urlopen(req, timeout=15) as response:
            obj = json.load(response)
        return obj.get("ok") is True and obj.get("ready") is True and len(obj.get("vapidPublicKey", "")) == 87
    except (OSError, ValueError):
        return False


SCHEMA = """
select
  (select count(*) = 3 from pg_class c
    where c.relnamespace = 'public'::regnamespace
      and c.relname in ('warmth_push_subs','warmth_push_queue','warmth_kv')
      and c.relrowsecurity
      and not has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE')
      and not has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE')
      and has_table_privilege('service_role', c.oid, 'SELECT')
      and has_table_privilege('service_role', c.oid, 'INSERT')) as private_tables,
  to_regprocedure('public.warmth_cron_ok(text)') is not null as cron_function,
  to_regclass('cron.job') is not null as scheduler,
  to_regclass('net._http_response') is not null as pg_net
"""

JOBS = """
select
  count(*) filter (where jobname='warmth-push-tick' and active and schedule='* * * * *') = 1 as tick,
  count(*) filter (where jobname='warmth-push-clean' and active) = 1 as cleanup,
  has_function_privilege('service_role','public.warmth_cron_ok(text)','EXECUTE')
    and not has_function_privilege('anon','public.warmth_cron_ok(text)','EXECUTE')
    and not has_function_privilege('authenticated','public.warmth_cron_ok(text)','EXECUTE') as private_rpc
from cron.job
"""

# Only examine the request ID recorded by this scheduler. No payloads leave Postgres.
TICK = """
with latest as materialized (
  select (v #>> '{}')::bigint as id, updated_at from public.warmth_kv
  where k = 'push_tick' and updated_at > now() - interval '2 minutes'
), response as materialized (
  select r.content from latest join net._http_response r using (id)
  where r.created >= latest.updated_at and r.status_code = 200
)
select exists (select 1 from response where content::jsonb ->> 'ok' = 'true') as delivered
"""


def main():
    op = os.environ["OPERATION"]
    if op not in ("status", "install", "verify") or os.environ["PROJECT_REF"] != PROJECT:
        raise SystemExit("Unrecognized operation or project")
    if op == "install":
        sql = Path("supabase/sql/push.sql").read_text()
        if f"'{PUSH}/tick'" not in sql:
            raise SystemExit("Unexpected push endpoint")
        query(sql)
    checks = query(SCHEMA)[0]
    if all(checks.values()):
        checks.update(query(JOBS)[0])
    for key, ok in checks.items():
        print(key, ok, flush=True)
    if op == "status":
        return
    if not all(checks.values()):
        raise SystemExit("Check the push schema and scheduler")
    # Wait for a real cron request, without subscribing a device or sending a test alert.
    for _ in range(19):
        if ready() and query(TICK)[0]["delivered"] is True:
            print("Push ready. Scheduled tick returned HTTP 200 and ok=true.")
            return
        time.sleep(6)
    raise SystemExit("Could not confirm the push API and a successful scheduler response")


if __name__ == "__main__":
    main()
