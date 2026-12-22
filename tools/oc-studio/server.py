"""Run with python -m uvicorn server:app --workers 1 from tools/oc-studio."""

import asyncio
import contextlib
import hmac
import json
import os
import shutil
import time
import uuid
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from assets import MB, store_image
from jobs import TERMINAL, Queue, configuration
from providers import providers

UI = Path(__file__).resolve().parents[2] / "oc-studio"
API = "/api/oc"


@contextlib.asynccontextmanager
async def lifespan(app):
    users = json.loads(os.getenv("OC_STUDIO_USERS", "{}"))
    if not isinstance(users, dict) or any(
        not name or not isinstance(key, str) or len(key) < 24
        for name, key in users.items()
    ):
        raise ValueError(
            "OC_STUDIO_USERS must map usernames to separate random keys of at least 24 characters"
        )
    if len(users) != len(set(users.values())):
        raise ValueError("Duplicate access codes")
    app.state.users = users
    root = (
        Path(os.getenv("OC_STUDIO_DATA", str(Path.home() / ".oc-studio")))
        .expanduser()
        .resolve()
    )
    if root.is_relative_to(UI.parent):
        raise ValueError("Store private files outside the website repository")
    engines = providers()
    if os.getenv("TRIPOSR_HOME"):
        from cpu_provider import CpuDraft

        engines["triposr"] = CpuDraft()
    app.state.queue = Queue(root, engines)
    worker = asyncio.create_task(app.state.queue.run())
    try:
        yield
    finally:
        if "triposr" in engines:
            engines["triposr"].shutdown()
        worker.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await worker


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
if os.getenv("OC_STUDIO_ORIGIN"):
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[os.environ["OC_STUDIO_ORIGIN"]],
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )


@app.middleware("http")
async def authorize(request: Request, call_next):
    from fastapi.responses import JSONResponse

    if request.url.path.startswith(API + "/") and request.method != "OPTIONS":
        if request.url.path != API + "/status":
            token = request.headers.get("authorization", "").encode()
            owner = next(
                (
                    user
                    for user, secret in app.state.users.items()
                    if hmac.compare_digest(token, ("Bearer " + secret).encode())
                ),
                None,
            )
            if not owner:
                return JSONResponse({"detail": "請先輸入有效的工作室存取碼"}, 401)
            request.state.owner = owner
        if request.method == "POST":
            size = request.headers.get("content-length", "")
            if (
                not size.isdigit()
                or int(size) > 49 * MB
                or "transfer-encoding" in request.headers
            ):
                return JSONResponse({"detail": "缺少檔案長度或請求過大"}, 413)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    if request.url.path.startswith(API):
        response.headers["Cache-Control"] = "private, no-store"
    return response


@app.get(API + "/status")
async def status():
    return {
        "providers": {k: p.ready for k, p in app.state.queue.providers.items()},
        "access": bool(app.state.users),
    }


@app.get(API + "/jobs")
async def jobs(request: Request):
    return app.state.queue.owned(request.state.owner)


def get_job(request, uid):
    owned = app.state.queue.owned(request.state.owner, uid)
    if not owned:
        raise HTTPException(404, "找不到任務")
    return owned[0]


def check_limit(owner, queue):
    active = sum(j["state"] not in TERMINAL for j in queue.owned(owner))
    if active >= 3:
        raise HTTPException(429, "最多同時排入三項任務")


@app.post(API + "/jobs", status_code=202)
async def create(request: Request):
    queue, owner = app.state.queue, request.state.owner
    check_limit(owner, queue)
    uid = uuid.uuid4().hex
    root = queue.root / uid
    root.mkdir(mode=0o700)
    try:
        async with request.form(max_files=4, max_fields=1, max_part_size=8192) as form:
            data = json.loads(form["config"])
            files = form.getlist("images")
            provider = data["provider"]
            if not queue.providers[provider].ready:
                raise HTTPException(503, "服務端尚未設定這個生成引擎")
            cfg = configuration(
                provider,
                data["tier"],
                data["options"],
                data["format"],
                data["name"],
                len(files),
            )
            images = []
            for i, file in enumerate(files):
                raw = await file.read(12 * MB + 1)
                if len(raw) > 12 * MB:
                    raise HTTPException(413, "每張圖最多 12 MB")
                images.append(await asyncio.to_thread(store_image, root, i, raw))
        check_limit(owner, queue)
        return queue.create(owner, uid, cfg, images)
    except BaseException as exc:
        shutil.rmtree(root, ignore_errors=True)
        if isinstance(exc, (HTTPException, asyncio.CancelledError)):
            raise
        raise HTTPException(422, "圖片格式、數量或生成規格不受支援") from exc


@app.post(API + "/jobs/{uid}/cancel")
async def cancel(request: Request, uid: str):
    job = get_job(request, uid)
    if job["state"] in TERMINAL:
        raise HTTPException(409, "任務已結束")
    if job["stage"] == "draft":
        app.state.queue.providers["triposr"].stop(job["remote"])
        app.state.queue.save(
            job, state="cancelled", error="已取消本機推論", remote=None
        )
    else:
        app.state.queue.save(
            job, state="cancelled", error="工作室已停止追蹤，已送出的請求仍可能計費"
        )
    return job


@app.post(API + "/jobs/{uid}/retry")
async def retry(request: Request, uid: str):
    job = get_job(request, uid)
    if job["state"] not in ("failed", "cancelled"):
        raise HTTPException(409, "任務不需重試")
    queue = app.state.queue
    check_limit(request.state.owner, queue)
    queue.save(
        job,
        state="waiting" if job["remote"] else "queued",
        started=time.time(),
        progress=None,
        error="",
        failures=0,
    )
    return job


@app.get(API + "/jobs/{uid}/files/{name}")
async def asset(request: Request, uid: str, name: str):
    job = get_job(request, uid)
    if name not in job["files"] and name not in [
        src["original"] for src in job["images"]
    ]:
        raise HTTPException(404, "資產尚未就緒")
    return FileResponse(app.state.queue.root / uid / name, filename=name)


@app.delete(API + "/jobs/{uid}")
async def remove(request: Request, uid: str):
    job = get_job(request, uid)
    if job["state"] not in TERMINAL:
        raise HTTPException(409, "請先取消處理中的任務")
    app.state.queue.delete(uid, request.state.owner)
    shutil.rmtree(app.state.queue.root / uid, ignore_errors=True)
    return {"deleted": uid}


@app.get("/")
async def home():
    return RedirectResponse("/oc-studio/")


@app.get("/yw-idn.js")
async def identity_script():
    return FileResponse(UI.parent / "yw-idn.js")


@app.get("/os/avatar-store.js")
async def avatar_script():
    return FileResponse(UI.parent / "os/avatar-store.js")


app.mount("/oc-studio", StaticFiles(directory=UI, html=True), name="studio")
