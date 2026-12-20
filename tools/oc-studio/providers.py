"""Provider wire protocols. Only provider-reported progress and costs enter the job ledger."""

import base64
import os
import re
from dataclasses import dataclass
from urllib.parse import urlsplit


class ProviderError(Exception):
    """Safe, user-visible errors. Do not include remote bodies or signed URLs."""


@dataclass
class Status:
    state: str
    progress: int | None
    credits: float | None
    files: dict
    delay: int = 5


def task_id(value):
    if not isinstance(value, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,128}", value):
        raise ProviderError("服務沒有回傳可用的任務 ID，請先檢查供應商帳戶")
    return value


class Provider:
    def __init__(self, base, key):
        self.base = base.rstrip("/")
        self.key = key

    @property
    def ready(self):
        return bool(self.key and self.base.startswith("https://"))

    async def request(self, client, method, route, **kwargs):
        headers = {"Authorization": "Bearer " + self.key} if self.key else {}
        response = await client.request(
            method, self.base + route, headers=headers, **kwargs
        )
        response.raise_for_status()
        return response

    def plan(self, cfg):
        return ["model"]


class Tripo(Provider):
    def plan(self, cfg):
        opts = cfg["options"]
        steps = ["views"] if "views" in opts else []
        steps.append("model")
        if cfg["tier"] == "PRO":
            steps.append("retopo")
        if "rig" in opts:
            steps.append("rig")
        return steps

    async def api(self, client, method, route, **kwargs):
        data = (await self.request(client, method, "/v3/" + route, **kwargs)).json()
        if data.get("code") not in (None, 0) or data.get("status") == "error":
            code = data.get("code")
            raise ProviderError(
                "Tripo 拒絕請求" + (f"（{code}）" if isinstance(code, int) else "")
            )
        return data.get("data", data)

    async def submit(self, client, cfg, step, previous, images):
        if step in ("retopo", "rig"):
            if step == "retopo":
                route = "mesh/decimate"
                payload = {
                    "input": previous,
                    "model": "v2.0",
                    "face_limit": min(cfg["faces"], 20000),
                    "bake": True,
                }
            else:
                route = "animations/rig"
                if cfg["tier"] == "PRO":
                    # Rig accepts generation task IDs. A decimation result is a model URL.
                    model = await self.poll(client, previous)
                    previous = model.files.get("glb")
                    if (
                        model.state != "done"
                        or not previous
                        or urlsplit(previous).scheme != "https"
                    ):
                        raise ProviderError("重拓撲結果無法用於骨骼綁定")
                payload = {
                    "input": previous,
                    "model": "v3.0-20260909",
                    "rig_type": "biped",
                    "spec": "tripo",
                    "out_format": "glb",
                }
        else:
            tokens = []
            if not previous:
                for image in images:
                    with image.open("rb") as file:
                        data = await self.api(
                            client,
                            "POST",
                            "files",
                            files={"file": (image.name, file, "image/png")},
                        )
                    tokens.append(task_id(data.get("file_token")))
            if step == "views":
                route = "generation/image-to-multiview"
                payload = {"input": tokens[0]}
            else:
                parts = "parts" in cfg["options"]
                payload = {
                    "model": cfg["model"],
                    "texture": not parts,
                    "pbr": not parts,
                }
                if cfg["tier"] != "PRO":
                    payload["face_limit"] = cfg["faces"]
                if parts:
                    payload["generate_parts"] = True
                if previous or len(tokens) > 1:
                    route = "generation/multiview-to-model"
                    payload["inputs"] = (
                        [{"task_id": previous}]
                        if previous
                        else [
                            {v: t}
                            for v, t in zip(("front", "left", "back", "right"), tokens)
                        ]
                    )
                else:
                    route = "generation/image-to-model"
                    payload["input"] = tokens[0]
        return task_id(
            (await self.api(client, "POST", route, json=payload)).get("task_id")
        )

    async def poll(self, client, remote):
        data = await self.api(client, "GET", "tasks/" + task_id(remote))
        output = data.get("output") or {}
        files = {
            "glb": output.get("model_url")
            or output.get("pbr_model_url")
            or output.get("model")
        }
        state = {
            "success": "done",
            "running": "running",
            "queued": "waiting",
            "cancelled": "cancelled",
        }.get(data.get("status"), "failed")
        return Status(state, data.get("progress"), data.get("credits_consumed"), files)


class Meshy(Provider):
    async def submit(self, client, cfg, step, previous, images):
        uris = [
            "data:image/png;base64," + base64.b64encode(f.read_bytes()).decode()
            for f in images
        ]
        payload = {
            "ai_model": cfg["model"],
            "texture_model": "meshy-7",
            "should_texture": True,
            "enable_pbr": True,
            "should_remesh": True,
            "target_polycount": cfg["faces"],
            "target_formats": ["glb", "fbx"] if cfg["format"] == "FBX" else ["glb"],
        }
        if len(uris) == 1:
            payload["image_url"] = uris[0]
            route = "/openapi/v2/image-to-3d"
        else:
            payload["image_urls"] = uris
            route = "/openapi/v2/multi-image-to-3d"
        return task_id(
            (await self.request(client, "POST", route, json=payload)).json().get("id")
        )

    async def poll(self, client, remote):
        res = await self.request(client, "GET", "/openapi/v2/tasks/" + task_id(remote))
        data = res.json()
        state = {
            "PENDING": "waiting",
            "IN_PROGRESS": "running",
            "SUCCEEDED": "done",
            "CANCELED": "cancelled",
        }.get(data.get("status"), "failed")
        wait = res.headers.get("retry-after", "")
        return Status(
            state,
            data.get("progress"),
            data.get("consumed_credits"),
            (data.get("output") or {}).get("model_urls") or {},
            int(wait) if wait.isdigit() else 5,
        )


class Hunyuan(Provider):
    @property
    def ready(self):
        return urlsplit(self.base).scheme in {"https", "http"} and bool(
            urlsplit(self.base).hostname
        )

    async def submit(self, client, cfg, step, previous, images):
        payload = {
            "image": base64.b64encode(images[0].read_bytes()).decode(),
            "type": "glb",
            "texture": True,
            "face_count": cfg["faces"],
            "octree_resolution": 256 if cfg["tier"] == "HD" else 128,
        }
        return task_id(
            (await self.request(client, "POST", "/send", json=payload))
            .json()
            .get("uid")
        )

    async def poll(self, client, remote):
        data = (await self.request(client, "GET", "/status/" + task_id(remote))).json()
        state = {"processing": "running", "completed": "done"}.get(
            data.get("status"), "failed"
        )
        files = (
            {"glb": base64.b64decode(data["model_base64"], validate=True)}
            if state == "done"
            else {}
        )
        return Status(state, None, None, files)


def providers():
    return {
        "tripo": Tripo(
            os.getenv("TRIPO_API_BASE_URL", "https://openapi.tripo3d.ai"),
            os.getenv("TRIPO_API_KEY", ""),
        ),
        "meshy": Meshy(
            os.getenv("MESHY_API_BASE_URL", "https://api.meshy.ai"),
            os.getenv("MESHY_API_KEY", ""),
        ),
        "hunyuan": Hunyuan(
            os.getenv("HUNYUAN_API_BASE_URL", ""), os.getenv("HUNYUAN_API_KEY", "")
        ),
    }
