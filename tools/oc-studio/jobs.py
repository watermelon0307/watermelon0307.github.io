import asyncio
import json
import os
import sqlite3
import time
from contextlib import closing

import httpx

from assets import download
from providers import ProviderError

TERMINAL = ("done", "failed", "cancelled", "draft")


def configuration(provider, tier, options, fmt, name, count):
    if provider == "triposr":
        if (
            tier != "DRAFT"
            or fmt != "GLB"
            or options != []
            or count != 1
            or not isinstance(name, str)
            or not 0 < len(name) <= 64
        ):
            raise ValueError
        return {
            "provider": provider,
            "tier": tier,
            "model": "TripoSR",
            "format": fmt,
            "name": name,
            "options": [],
            "estimate": 0,
            "count": 1,
        }
    costs = {"BASIC": (7000, 20000), "HD": (12800, 60000), "PRO": (24800, 20000)}
    extra = {"views": 2800, "rig": 5800, "parts": 8800}
    if tier not in costs or fmt not in ("GLB", "GLTF", "OBJ", "FBX"):
        raise ValueError
    if count not in (1, 3, 4) or (provider == "hunyuan" and count != 1):
        raise ValueError
    if not isinstance(options, list) or not set(options) <= extra.keys():
        raise ValueError
    if provider != "tripo" and (options or tier == "PRO"):
        raise ValueError
    if (fmt == "FBX" and provider != "meshy") or ("views" in options and count > 1):
        raise ValueError
    if not isinstance(name, str) or not 0 < len(name) <= 64:
        raise ValueError
    options = set(options)
    if tier == "PRO":
        options.add("rig")
    if "parts" in options and "rig" in options:
        raise ValueError
    price, faces = costs[tier]
    price += sum(extra[k] for k in options if not (tier == "PRO" and k == "rig"))
    models = {
        "tripo": os.getenv("TRIPO_MODEL", "v3.1-20260211"),
        "meshy": os.getenv("MESHY_MODEL", "meshy-7.5"),
        "hunyuan": "Hunyuan3D-2",
    }
    return {
        "provider": provider,
        "tier": tier,
        "model": models[provider],
        "faces": faces,
        "format": fmt,
        "name": name,
        "options": sorted(options),
        "estimate": price,
        "count": count,
    }


class Queue:
    """Single-process durable queue. Guard writes across awaits with a revision."""

    def __init__(self, root, providers):
        self.root = root
        self.providers = providers
        root.mkdir(mode=0o700, parents=True, exist_ok=True)
        self.db = root / "jobs.sqlite"
        with closing(sqlite3.connect(self.db)) as db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, owner TEXT, rev INTEGER, due REAL, data TEXT)"
            )
            db.execute("CREATE INDEX IF NOT EXISTS by_owner ON jobs(owner)")
            db.execute("CREATE INDEX IF NOT EXISTS by_due ON jobs(due)")

    def owned(self, owner, uid=None):
        with closing(sqlite3.connect(self.db)) as db:
            sql = "SELECT data FROM jobs WHERE owner=?"
            rows = (
                db.execute(sql + " AND id=?", (owner, uid))
                if uid
                else db.execute(sql + " ORDER BY rowid DESC", (owner,))
            )
            return [json.loads(d) for (d,) in rows]

    def create(self, owner, uid, config, images):
        plan = self.providers[config["provider"]].plan(config)
        job = {
            "id": uid,
            "rev": 0,
            "config": config,
            "images": images,
            "plan": plan,
            "stage": plan[0],
            "created": time.time(),
            "state": "queued",
            "remote": None,
            "history": [],
            "progress": None,
            "error": "",
            "files": [],
            "failures": 0,
        }
        with closing(sqlite3.connect(self.db)) as db, db:
            db.execute(
                "INSERT INTO jobs VALUES (?,?,?,?,?)",
                (uid, owner, 0, time.time(), json.dumps(job)),
            )
        return job

    def save(self, job, delay=0, **changes):
        job.update(changes)
        job["rev"] += 1
        due = None if job["state"] in TERMINAL else time.time() + delay
        with closing(sqlite3.connect(self.db)) as db, db:
            cursor = db.execute(
                "UPDATE jobs SET data=?, rev=?, due=? WHERE id=? AND rev=?",
                (json.dumps(job), job["rev"], due, job["id"], job["rev"] - 1),
            )
            if not cursor.rowcount:
                raise Obsolete

    def retain_receipt(self, job):
        # A provider may accept a paid request while its owner clicks Cancel.
        # Do not discard that receipt or start the same paid stage on Retry.
        with closing(sqlite3.connect(self.db)) as db:
            row = db.execute(
                "SELECT data FROM jobs WHERE id=?", (job["id"],)
            ).fetchone()
        if row:
            latest = json.loads(row[0])
            if latest["stage"] == job["stage"] and not latest["remote"]:
                state = "cancelled" if latest["state"] == "cancelled" else "waiting"
                self.save(
                    latest,
                    state=state,
                    history=job["history"],
                    remote=job["remote"],
                    started=time.time(),
                )

    def delete(self, uid, owner):
        with closing(sqlite3.connect(self.db)) as db, db:
            db.execute("DELETE FROM jobs WHERE id=? AND owner=?", (uid, owner))

    def next_job(self):
        with closing(sqlite3.connect(self.db)) as db:
            row = db.execute(
                "SELECT data FROM jobs WHERE due <= ? ORDER BY due LIMIT 1",
                (time.time(),),
            ).fetchone()
            return json.loads(row[0]) if row else None

    async def advance(self, client, job):
        cfg, step = job["config"], job["stage"]
        root = self.root / job["id"]
        provider = self.providers[cfg["provider"]]
        if not provider.ready:
            raise ProviderError("該服務未設定")
        if job["state"] == "submitting":
            raise ProviderError("提交時服務中斷，請先核對供應商帳戶，再決定是否重試")
        local = step == "draft"
        if not job["remote"]:
            if local and provider.busy:
                self.save(job, 5, state="queued")
                return
            self.save(job, state="submitting")
            images = [root / f"input-{i}.png" for i in range(cfg["count"])]
            previous = next(
                (h["id"] for h in reversed(job["history"]) if h["state"] == "done"),
                None,
            )
            remote = await provider.submit(client, cfg, step, previous, images)
            job["history"].append(
                {"id": remote, "stage": step, "credits": None, "state": "waiting"}
            )
            try:
                self.save(
                    job,
                    3,
                    state="waiting",
                    remote=remote,
                    started=time.time(),
                    progress=None,
                )
            except Obsolete:
                if local:
                    provider.stop(remote)
                else:
                    self.retain_receipt(job)
            return
        if time.time() - job["started"] > 3600:
            raise ProviderError("等候已超過一小時，重試可繼續查詢原任務")
        if local:
            result = await provider.poll_local(job["remote"], root)
            marker = root / (job["remote"] + ".stage")
            job["phase"] = marker.read_text() if marker.exists() else ""
        else:
            result = await provider.poll(client, job["remote"])
        job["history"][-1].update(credits=result.credits, state=result.state)
        job.update(progress=result.progress, error="")
        if result.state in ("failed", "cancelled"):
            self.save(
                job,
                state=result.state,
                remote=None,
                error="供應商未完成此階段，請檢查圖片及服務紀錄",
            )
        elif result.state != "done":
            self.save(job, max(2, result.delay), state=result.state, failures=0)
        elif step != job["plan"][-1]:
            new_stage = job["plan"][job["plan"].index(step) + 1]
            self.save(
                job,
                state="queued",
                remote=None,
                stage=new_stage,
                progress=None,
                failures=0,
            )
        else:
            self.save(job, state="downloading")
            for fmt in ["glb", "fbx"] if cfg["format"] == "FBX" else ["glb"]:
                name = "model." + fmt
                stats = await download(client, result.files.get(fmt), root / name, cfg)
                if stats:
                    job["stats"] = stats
                if name not in job["files"]:
                    job["files"].append(name)
            if local:
                (root / (job["remote"] + ".glb")).unlink(missing_ok=True)
            self.save(job, state="draft" if local else "done", remote=None)

    async def tick(self, client, job):
        try:
            await self.advance(client, job)
        except Obsolete:
            return
        except ProviderError as exc:
            reason = str(exc)
        except (TimeoutError, httpx.HTTPError) as exc:
            code = (
                exc.response.status_code
                if isinstance(exc, httpx.HTTPStatusError)
                else None
            )
            reason = "無法連接生成服務" if not code else f"服務請求失敗（HTTP {code}）"
            if (
                job["remote"]
                and job["failures"] < 3
                and (not code or code == 429 or code >= 500)
            ):
                job["failures"] += 1
                self.save(
                    job,
                    5 * 2 ** job["failures"],
                    state="waiting",
                    error=reason + "，將重新查詢",
                )
                return
            if not job["remote"] and not code:
                reason += "，送出狀態不明，重試前請核對供應商紀錄"
        except Exception as exc:  # noqa: BLE001 - isolate each job, never leak provider payloads
            reason = f"無法處理供應商資料或檔案（{type(exc).__name__}）"
        else:
            return
        self.save(job, state="failed", error=reason)

    async def run(self):
        async with httpx.AsyncClient(timeout=httpx.Timeout(120, connect=12)) as client:
            while True:
                job = self.next_job()
                if not job:
                    await asyncio.sleep(0.5)
                    continue
                try:
                    await self.tick(client, job)
                except Obsolete:
                    pass


class Obsolete(Exception):
    """The user cancelled or removed this job while an HTTP request was in flight."""
