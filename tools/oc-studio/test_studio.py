"""Offline tests. The transport fixtures are only used by this test suite."""

import asyncio
import base64
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

from assets import validate_glb
from jobs import Queue, configuration
from providers import Hunyuan, Meshy, ProviderError, Tripo
from server import UI, app

IMAGE = (UI / "art/front.webp").read_bytes()
MODEL = UI.parent / "assets/models/space/chocolate/camera.glb"
KEY = "local-test-credential-not-a-provider-key"
AUTH = {"Authorization": "Bearer " + KEY}
OTHER = {"Authorization": "Bearer " + KEY + "2"}
API = "/api/oc/jobs"
CFG = {
    "name": "角色A",
    "provider": "tripo",
    "tier": "HD",
    "format": "GLB",
    "options": [],
}


class Endpoints(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.enterContext(
            patch.dict(
                os.environ,
                {
                    "OC_STUDIO_DATA": temp.name,
                    "OC_STUDIO_USERS": json.dumps({"one": KEY, "two": KEY + "2"}),
                    "TRIPOSR_HOME": "",
                    "TRIPO_API_KEY": "test-only",
                    "MESHY_API_KEY": "",
                },
            )
        )
        self.enterContext(patch.object(Queue, "run", self.idle))
        self.client = self.enterContext(TestClient(app))

    async def idle(self, *_):
        await asyncio.Event().wait()

    def submit(self, image=IMAGE, cfg=CFG, count=1, headers=AUTH):
        return self.client.post(
            API,
            headers=headers,
            data={"config": json.dumps(cfg)},
            files=[("images", ("image.webp", image, "image/webp"))] * count,
        )

    def test_permissions_cancel_retry_delete(self):
        self.assertEqual(self.submit(headers={}).status_code, 401)
        self.assertEqual(self.client.get(API).status_code, 401)
        status = self.client.get("/api/oc/status")
        self.assertTrue(status.json()["providers"]["tripo"])
        self.assertNotIn("test-only", status.text)
        job = self.submit().json()
        self.assertEqual(job["config"]["estimate"], 12800)
        path = API + "/" + job["id"]
        original = path + "/files/" + job["images"][0]["original"]
        self.assertEqual(self.client.get(original, headers=AUTH).content, IMAGE)
        self.assertEqual(self.client.get(original, headers=OTHER).status_code, 404)
        self.assertEqual(self.client.get(API, headers=OTHER).json(), [])
        self.assertEqual(
            self.client.post(path + "/cancel", headers=OTHER).status_code, 404
        )
        self.assertEqual(self.client.delete(path, headers=AUTH).status_code, 409)
        self.assertEqual(
            self.client.post(path + "/cancel", headers=AUTH).json()["state"],
            "cancelled",
        )
        self.assertEqual(
            self.client.post(path + "/retry", headers=AUTH).json()["state"], "queued"
        )
        self.assertEqual(
            self.client.post(path + "/retry", headers=AUTH).status_code, 409
        )
        self.client.post(path + "/cancel", headers=AUTH)
        self.assertEqual(self.client.delete(path, headers=AUTH).status_code, 200)
        self.assertEqual(self.client.get(API, headers=AUTH).json(), [])
        self.assertEqual(self.client.get(original, headers=AUTH).status_code, 404)

    def test_image_and_contract_validation(self):
        self.assertEqual(self.submit(b"invalid").status_code, 422)
        self.assertEqual(self.submit(count=2).status_code, 422)
        self.assertEqual(self.submit(cfg=dict(CFG, provider="meshy")).status_code, 503)
        for kw in (
            {"format": "VRM"},
            {"provider": "bad"},
            {"tier": "ULTRA"},
            {"options": ["texture8k"]},
        ):
            self.assertEqual(self.submit(cfg=dict(CFG, **kw)).status_code, 422)
        self.assertEqual(self.client.get(API, headers=AUTH).json(), [])

    def test_included_features(self):
        data = self.submit(
            cfg=dict(CFG, tier="PRO", options=["rig", "rig", "views"], estimate=1)
        ).json()
        self.assertEqual(data["config"]["estimate"], 27600)
        self.assertEqual(data["plan"], ["views", "model", "retopo", "rig"])
        self.assertEqual(
            self.submit(cfg=dict(CFG, options=["views"]), count=3).status_code, 422
        )

    def test_cpu_draft_requires_explicit_configuration(self):
        cfg = configuration("triposr", "DRAFT", [], "GLB", "角色", 1)
        self.assertEqual(cfg["estimate"], 0)
        for bad in (
            ("HD", [], "GLB", 1),
            ("DRAFT", ["rig"], "GLB", 1),
            ("DRAFT", [], "VRM", 1),
            ("DRAFT", [], "GLB", 3),
        ):
            with self.assertRaises(ValueError):
                configuration("triposr", bad[0], bad[1], bad[2], "角色", bad[3])
        self.assertNotIn(
            "triposr", self.client.get("/api/oc/status").json()["providers"]
        )

    def test_quota(self):
        for _ in range(3):
            self.assertEqual(self.submit().status_code, 202)
        self.assertEqual(self.submit().status_code, 429)
        self.assertEqual(self.submit(headers=OTHER).status_code, 202)


class Protocol(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.tripo = Tripo("https://tripo.invalid", "test")
        self.providers = {
            "tripo": self.tripo,
            "meshy": Meshy("https://meshy.invalid", "test"),
            "hunyuan": Hunyuan("http://worker.invalid", ""),
        }
        self.queue = Queue(self.root, self.providers)
        self.images = [UI / "art/front.webp"] * 3

    def job(self, name="tripo"):
        cfg = configuration(name, "HD", [], "GLB", "夜羽", 1)
        root = self.root / "testid"
        root.mkdir()
        (root / "input-0.png").write_bytes(b"fixture")
        return self.queue.create("alice", "testid", cfg, [])

    async def test_tripo_queue_recovery(self):
        calls = []

        def handle(req):
            calls.append(req.url.path)
            if req.url.host == "cdn.invalid":
                self.assertNotIn("Authorization", req.headers)
                return httpx.Response(200, content=MODEL.read_bytes())
            self.assertEqual(req.headers["Authorization"], "Bearer test")
            if req.url.path == "/v3/files":
                data = {"file_token": "file_abc"}
            elif req.url.path == "/v3/generation/image-to-model":
                self.assertEqual(json.loads(req.content)["input"], "file_abc")
                data = {"task_id": "remote"}
            elif calls.count("/v3/tasks/remote") == 1:
                data = {"status": "running", "progress": 38}
            else:
                data = {
                    "status": "success",
                    "credits_consumed": 13,
                    "output": {"model_url": "https://cdn.invalid/out"},
                }
            return httpx.Response(200, json={"data": data, "code": 0})

        job = self.job()
        async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
            await self.queue.tick(client, job)
            self.assertEqual(job["state"], "waiting")
            queue = Queue(self.root, self.providers)
            resumed = queue.owned("alice")[0]
            await queue.tick(client, resumed)
            self.assertEqual(resumed["progress"], 38)
            await queue.tick(client, resumed)
            self.assertEqual(resumed["state"], "done")
            self.assertEqual(resumed["history"][0]["credits"], 13)
            self.assertEqual(
                (self.root / "testid/model.glb").read_bytes(), MODEL.read_bytes()
            )
            self.assertEqual(calls.count("/v3/generation/image-to-model"), 1)

    async def test_multiview_and_meshy(self):
        calls = []

        def handle(req):
            if req.url.path == "/v3/files":
                return httpx.Response(200, json={"data": {"file_token": "file_x"}})
            if req.url.path == "/v3/tasks/mesh":
                return httpx.Response(
                    200,
                    json={
                        "code": 0,
                        "data": {
                            "status": "success",
                            "output": {"model_url": "https://cdn.invalid/retopo.glb"},
                        },
                    },
                )
            calls.append(
                (req.url.path, json.loads(req.content) if req.content else None)
            )
            return httpx.Response(
                200,
                json={
                    "id": "item",
                    "task_id": "item",
                    "status": "IN_PROGRESS",
                    "progress": 31,
                },
                headers={"Retry-After": "7"},
            )

        async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
            cfg = configuration("tripo", "PRO", ["rig"], "GLB", "角色", 3)
            await self.tripo.submit(client, cfg, "model", None, self.images)
            self.assertEqual(
                calls[-1][1]["inputs"],
                [{"front": "file_x"}, {"left": "file_x"}, {"back": "file_x"}],
            )
            await self.tripo.submit(client, cfg, "model", "prior", [])
            self.assertEqual(calls[-1][1]["inputs"], [{"task_id": "prior"}])
            await self.tripo.submit(client, cfg, "retopo", "raw", [])
            self.assertEqual(calls[-1][1]["face_limit"], 20000)
            await self.tripo.submit(client, cfg, "rig", "mesh", [])
            self.assertEqual(calls[-1][1]["input"], "https://cdn.invalid/retopo.glb")
            self.assertEqual(calls[-1][1]["model"], "v3.0-20260909")
            parts = configuration("tripo", "HD", ["parts"], "GLB", "角色", 1)
            await self.tripo.submit(client, parts, "model", None, self.images[:1])
            self.assertTrue(calls[-1][1]["generate_parts"])
            self.assertFalse(calls[-1][1]["pbr"] or calls[-1][1]["texture"])
            with self.assertRaises(ValueError):
                configuration("tripo", "PRO", ["parts"], "GLB", "角色", 1)
            cfg = configuration("meshy", "BASIC", [], "FBX", "角色", 3)
            meshy = self.providers["meshy"]
            await meshy.submit(client, cfg, "model", None, self.images)
            self.assertEqual(calls[-1][0], "/openapi/v2/multi-image-to-3d")
            self.assertEqual(calls[-1][1]["target_formats"], ["glb", "fbx"])
            self.assertEqual(len(calls[-1][1]["image_urls"]), 3)
            status = await meshy.poll(client, "item")
            self.assertEqual((status.progress, status.delay), (31, 7))

    async def test_hunyuan_invalid_file(self):
        def handle(req):
            if req.url.path == "/send":
                return httpx.Response(200, json={"uid": "uid"})
            return httpx.Response(
                200,
                json={
                    "status": "completed",
                    "model_base64": base64.b64encode(b"bad").decode(),
                },
            )

        job = self.job("hunyuan")
        async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
            await self.queue.tick(client, job)
            await self.queue.tick(client, job)
            self.assertEqual(job["state"], "failed")
            self.assertEqual(job["files"], [])
            self.assertFalse((self.root / "testid/model.glb").exists())

    async def test_cancel_during_request(self):
        def handle(req):
            self.queue.save(self.queue.owned("alice")[0], state="cancelled")
            return httpx.Response(200, json={"uid": "uid"})

        job = self.job("hunyuan")
        async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
            await self.queue.tick(client, job)
            self.assertEqual(self.queue.owned("alice")[0]["state"], "cancelled")
            self.assertEqual(self.queue.owned("alice")[0]["remote"], "uid")
            self.assertIsNone(self.queue.next_job())

    async def test_no_auto_rebilling(self):
        job = self.job()
        self.queue.save(job, state="submitting")
        async with httpx.AsyncClient() as client:
            await self.queue.tick(client, job)
            self.assertEqual(job["state"], "failed")
            self.assertIn("中斷", job["error"])
        with self.assertRaises(ProviderError):
            validate_glb(MODEL, {"options": ["rig"]})
