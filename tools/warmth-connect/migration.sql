-- v1: encrypted JSON documents. Graph, immutable snapshots and revisions share
-- an atomic row. Run documents include their node checkpoints and approvals.
PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=4000;
BEGIN IMMEDIATE;
CREATE TABLE IF NOT EXISTS workflows (owner TEXT NOT NULL, id TEXT NOT NULL, payload BLOB NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(owner,id)) STRICT;
CREATE TABLE IF NOT EXISTS workflow_runs (owner TEXT NOT NULL, id TEXT NOT NULL, payload BLOB NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(owner,id)) STRICT;
CREATE TABLE IF NOT EXISTS workflow_schedules (owner TEXT NOT NULL, id TEXT NOT NULL, payload BLOB NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(owner,id)) STRICT;
CREATE TABLE IF NOT EXISTS workflow_settings (owner TEXT NOT NULL, id TEXT NOT NULL, payload BLOB NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(owner,id)) STRICT;
CREATE TABLE IF NOT EXISTS skills (owner TEXT NOT NULL, id TEXT NOT NULL, payload BLOB NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(owner,id)) STRICT;
CREATE TABLE IF NOT EXISTS audit_logs (owner TEXT NOT NULL, id TEXT NOT NULL, payload BLOB NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(owner,id)) STRICT;
CREATE TABLE IF NOT EXISTS mcp_servers (owner TEXT NOT NULL, id TEXT NOT NULL, payload BLOB NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(owner,id)) STRICT;
CREATE TABLE IF NOT EXISTS credential_refs (owner TEXT NOT NULL, id TEXT NOT NULL, payload BLOB NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(owner,id)) STRICT;
CREATE INDEX IF NOT EXISTS runs_updated ON workflow_runs(owner,updated DESC);
CREATE INDEX IF NOT EXISTS audit_updated ON audit_logs(owner,updated DESC);
CREATE TABLE IF NOT EXISTS workflow_queue (owner TEXT NOT NULL,id TEXT NOT NULL,active INTEGER NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(owner,id)) STRICT;
CREATE INDEX IF NOT EXISTS queue_active ON workflow_queue(owner,active,created);
CREATE INDEX IF NOT EXISTS queue_recent ON workflow_queue(owner,created DESC);
-- v3: public key, consent status and at most 16 pending messages per device.
CREATE TABLE IF NOT EXISTS device_registry (owner TEXT NOT NULL,id TEXT NOT NULL,payload BLOB NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(owner,id)) STRICT;
-- v4: single active dispatcher per database. No credentials in the lease.
CREATE TABLE IF NOT EXISTS worker_lease (
  slot INTEGER PRIMARY KEY CHECK(slot=1), holder TEXT NOT NULL, expires INTEGER NOT NULL
) STRICT;
PRAGMA user_version=4;
COMMIT;
