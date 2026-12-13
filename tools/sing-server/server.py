"""
餘溫 WARMTH · 唱歌服務（tools/sing-server）

讓 AI 角色唱歌：玩家自己架在「有 NVIDIA 顯示卡的電腦／伺服器」上，餘溫 App 用網址＋服務密碼來呼叫。
網站（GitHub Pages）和 Supabase 跑不動這些模型，所以這一支一定是玩家自己的機器在跑。

做的事
  1. 練「唱歌的聲音」：拿角色的一段聲音樣本 → VoxCPM（Apache-2.0）模仿這個聲音、唸一批內建的句子（約 10 分鐘）
     → 用這些句子訓練一個 RVC 模型（RVC WebUI 官方訓練流程，MIT）。
  2. 唱歌：玩家給一首歌 → demucs（MIT）分出人聲和伴奏 → RVC（AI-RVC 包好的官方推論，MIT）把人聲換成角色的聲音
     → ffmpeg 混回伴奏 → mp3／m4a。只給清唱人聲時跳過分離。
  3. 也可以直接匯入別處練好的 RVC 模型（.pth＋.index）。
  so-vits-svc 不是預設：要另外裝（見 README 的「選用：so-vits-svc」），裝了之後才能匯入／使用它的模型。

API（全部都要帶 Authorization: Bearer <服務密碼>；密碼在伺服器的環境變數 SING_TOKEN 設，不寫進任何檔案）
  GET    /health                   顯示卡、模型、各個引擎有沒有裝好、排隊的工作數
  GET    /voices                   練好／匯入的聲音
  GET    /voices/{id}              一個聲音
  DELETE /voices/{id}              刪掉一個聲音
  POST   /voices/train             multipart：name、samples（1～12 個音檔）、sample_text（選填，第一段樣本說的字）、
                                   lang（zh｜en｜ja）、minutes（3～20，預設 10）、epochs（選填）、consent=yes（必填）
                                   → 202 { job_id, voice_id }
  POST   /voices/import            multipart：name、model（.pth）、index（.index，選填）、engine（rvc｜sovits）、config（so-vits 的 config.json）
                                   → { voice }
  POST   /sing                     multipart：song（音檔）、voice_id、pitch（-12～12 半音）、mode（song＝整首歌｜vocals＝清唱人聲）、
                                   format（mp3｜m4a）、title（選填）→ 202 { job_id }；加 ?wait=1 會等做完直接回音檔
  GET    /jobs                     最近的工作
  GET    /jobs/{id}                進度：state（queued｜running｜done｜error｜canceled）、pct、stage、eta_sec、error（白話）
  GET    /jobs/{id}/result         做好的音檔（標頭 X-Duration＝秒數）
  POST   /jobs/{id}/cancel         取消（DELETE /jobs/{id} 也可以）

環境變數（都在伺服器上設；docker-compose 會從同資料夾的 .env 讀）
  SING_TOKEN        服務密碼（必填，至少 12 個字）。App 的「唱歌服務 → 密碼」填同一個。
  SING_DATA         資料夾（預設 ./data）：聲音模型、工作紀錄、暫存檔
  SING_ORIGINS      另外允許哪些網站的瀏覽器直接呼叫（逗號分隔）。預設已允許 watermelon0307.github.io、*.ts.net、App 本身、localhost
  SING_PREFIX       網址前面多一段路徑時（例如 Tailscale 用 /sing 掛進來），預設 /sing：/sing/health 和 /health 都可以
  SING_DEVICE       auto｜cuda｜cpu（預設 auto：有 NVIDIA 顯示卡就用）
  SING_TRAIN        1＝可以練聲音（GPU 版預設）、0＝不行（CPU 版預設：CPU 練一個聲音要好幾天，不提供）
  SING_MAX_MB       上傳一個音檔最大幾 MB（預設 60）
  SING_KEEP_HOURS   做好的歌在伺服器留幾小時（預設 24；App 收到後會存在玩家自己的裝置）
  MOCK=1            測試模式：不載入任何模型，回傳程式產生的測試音檔、假的進度（給 App 開發和測試用）
  MOCK_TRAIN_SEC    測試模式「練聲音」要幾秒（預設 8）
  MOCK_SING_SEC     測試模式「唱歌」要幾秒（預設 5）
  其他（Docker 映像已經設好，一般不用動）：AIRVC_ROOT、AIRVC_PY、RVC_TRAIN_SRC、VOXCPM_PY、VOXCPM_MODEL、SOVITS_ROOT、SOVITS_PY

跑起來
  MOCK=1 SING_TOKEN=至少十二個字的密碼 uvicorn server:app --host 127.0.0.1 --port 8790
  真的版本請用 Docker（見 README.md）。
"""
from __future__ import annotations

import asyncio
import hmac
import json
import math
import os
import re
import secrets
import shutil
import signal
import struct
import subprocess
import sys
import threading
import time
import wave
from pathlib import Path
from typing import List, Optional

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

VERSION = "1.0.0"
HERE = Path(__file__).resolve().parent
MOCK = (os.environ.get("MOCK") or "").strip() in ("1", "true", "yes")
TOKEN = (os.environ.get("SING_TOKEN") or "").strip()
DATA = Path(os.environ.get("SING_DATA") or (HERE / "data")).resolve()
PREFIX = "/" + (os.environ.get("SING_PREFIX") or "/sing").strip("/")
MAX_MB = max(5, int(os.environ.get("SING_MAX_MB") or 60))
KEEP_HOURS = max(1, int(os.environ.get("SING_KEEP_HOURS") or 24))
MOCK_TRAIN_SEC = float(os.environ.get("MOCK_TRAIN_SEC") or 8)
MOCK_SING_SEC = float(os.environ.get("MOCK_SING_SEC") or 5)

# 第三方程式裝在哪（Docker 映像裡的位置；自己裝的話用環境變數改）
AIRVC_ROOT = Path(os.environ.get("AIRVC_ROOT") or "/app")                     # AI-RVC v1.7.0（MIT）
AIRVC_PY = os.environ.get("AIRVC_PY") or "/opt/venv/bin/python"               # AI-RVC 的 Python（含 torch、demucs、faiss、fairseq）
RVC_TRAIN_SRC = Path(os.environ.get("RVC_TRAIN_SRC") or "/app/_official_rvc_runtime/7ef19867780cf703841ebafb565a4e47d1ea86ff")  # RVC WebUI 官方原始碼（MIT），訓練用
VOXCPM_PY = os.environ.get("VOXCPM_PY") or "/opt/voxcpm/bin/python"           # VoxCPM 自己的 Python（跟 AI-RVC 的套件版本分開）
VOXCPM_MODEL = os.environ.get("VOXCPM_MODEL") or str(DATA / "models" / (os.environ.get("VOXCPM_VARIANT") or "VoxCPM2"))
SOVITS_ROOT = Path(os.environ.get("SOVITS_ROOT") or "/opt/so-vits-svc")       # 選用，預設沒裝
SOVITS_PY = os.environ.get("SOVITS_PY") or "/opt/sovits-venv/bin/python"
WORKERS = HERE / "workers"
SENTENCES = HERE / "sentences"

VOICES = DATA / "voices"
JOBS_DIR = DATA / "jobs"
TMP = DATA / "tmp"
for _d in (VOICES, JOBS_DIR, TMP):
    _d.mkdir(parents=True, exist_ok=True)

ORIGIN_RE = r"^(https://watermelon0307\.github\.io|https://[a-z0-9-]+(\.[a-z0-9-]+)*\.ts\.net|capacitor://localhost|https?://localhost(:\d+)?|https?://127\.0\.0\.1(:\d+)?)$"
EXTRA_ORIGINS = [o.strip().rstrip("/") for o in (os.environ.get("SING_ORIGINS") or "").split(",") if o.strip()]

AUDIO_EXT = {".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg", ".opus", ".webm", ".mp4", ".wma", ".aiff", ".aif"}
ID_RE = re.compile(r"^[a-z]_[0-9a-f]{8,32}$")


def now() -> float:
    return time.time()


def say_err(msg: str, code: int = 400):
    raise HTTPException(status_code=code, detail=msg)


# ---------------------------------------------------------------- 密碼
_fail_lock = threading.Lock()
_fails: List[float] = []


async def need_token(request: Request):
    """每個 API 都要 Authorization: Bearer <SING_TOKEN>。比對用 hmac.compare_digest（不洩漏比對到第幾個字）。"""
    auth = request.headers.get("authorization") or ""
    m = re.match(r"^Bearer\s+(.+)$", auth, re.I)
    got = m.group(1).strip() if m else ""
    if TOKEN and got and hmac.compare_digest(got.encode("utf-8"), TOKEN.encode("utf-8")):
        return
    # 猜密碼的放慢：每次錯都等 1 秒；10 分鐘內錯超過 30 次，之後每次等 5 秒
    with _fail_lock:
        t = now()
        _fails[:] = [x for x in _fails if t - x < 600]
        _fails.append(t)
        slow = 5.0 if len(_fails) > 30 else 1.0
    await asyncio.sleep(slow)
    raise HTTPException(status_code=401, detail="服務密碼不對（或沒有帶）。請確認 App 裡填的密碼跟伺服器設定的 SING_TOKEN 一樣。")


# ---------------------------------------------------------------- 網址前綴（/sing/health → /health）
class StripPrefix:
    def __init__(self, app, prefix: str):
        self.app = app
        self.prefix = prefix.rstrip("/")

    async def __call__(self, scope, receive, send):
        if scope.get("type") == "http" and self.prefix and self.prefix != "/":
            p = scope.get("path") or ""
            # 「/sing」本身是唱歌的 API，不拿掉；「/sing/…」才是掛在前綴底下的（/sing/health、/sing/sing）
            if p.startswith(self.prefix + "/"):
                scope = dict(scope)
                scope["path"] = p[len(self.prefix):] or "/"
                scope["raw_path"] = scope["path"].encode("utf-8")
        await self.app(scope, receive, send)


app = FastAPI(title="餘溫唱歌服務", version=VERSION, docs_url=None, redoc_url=None, openapi_url=None)


@app.exception_handler(HTTPException)
async def _http_err(request: Request, exc: HTTPException):
    return JSONResponse({"error": str(exc.detail)}, status_code=exc.status_code)


@app.exception_handler(RequestValidationError)
async def _bad_req(request: Request, exc: RequestValidationError):
    names = sorted({str(e.get("loc", ["", "?"])[-1]) for e in exc.errors()})
    return JSONResponse({"error": "送來的資料少了或格式不對：" + "、".join(names)}, status_code=400)


@app.exception_handler(Exception)
async def _any_err(request: Request, exc: Exception):
    print("[sing] 沒接住的錯誤：", type(exc).__name__, str(exc)[:300], file=sys.stderr, flush=True)
    return JSONResponse({"error": "伺服器出了點問題（詳細記在伺服器的紀錄裡）"}, status_code=500)


# ---------------------------------------------------------------- 工具
def which(name: str) -> Optional[str]:
    return shutil.which(name)


def safe_name(s: str, n: int = 40) -> str:
    s = re.sub(r"[\x00-\x1f\x7f<>]", "", str(s or "")).strip()
    return s[:n]


async def save_upload(up: UploadFile, dest: Path, max_mb: int = MAX_MB, exts=AUDIO_EXT) -> Path:
    """串流存檔（不整個讀進記憶體）；超過上限就停。"""
    name = up.filename or "upload"
    ext = Path(name).suffix.lower()
    if exts and ext not in exts:
        say_err("這個檔案的格式不支援（%s）。請用 mp3、wav、m4a、flac 這類音檔。" % (ext or "沒有副檔名"), 415)
    dest.parent.mkdir(parents=True, exist_ok=True)
    total, limit = 0, max_mb * 1024 * 1024
    with open(dest, "wb") as f:
        while True:
            chunk = await up.read(1024 * 1024)
            if not chunk:
                break
            total += len(chunk)
            if total > limit:
                f.close()
                dest.unlink(missing_ok=True)
                say_err("檔案太大了（上限 %d MB）。" % max_mb, 413)
            f.write(chunk)
    if total == 0:
        dest.unlink(missing_ok=True)
        say_err("收到的檔案是空的。", 400)
    return dest


def probe_seconds(path: Path) -> Optional[float]:
    if which("ffprobe"):
        try:
            out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(path)],
                                 capture_output=True, text=True, timeout=30).stdout.strip()
            v = float(out)
            return v if v > 0 and math.isfinite(v) else None
        except Exception:
            return None
    if path.suffix.lower() == ".wav":
        try:
            with wave.open(str(path)) as w:
                return w.getnframes() / float(w.getframerate())
        except Exception:
            return None
    return None


_gpu_cache = {"at": 0.0, "v": None}


def gpu_info() -> dict:
    if _gpu_cache["v"] is not None and now() - _gpu_cache["at"] < 60:
        return _gpu_cache["v"]
    v = {"cuda": False, "name": "", "vram_gb": 0.0}
    if which("nvidia-smi") and (os.environ.get("SING_DEVICE") or "auto") != "cpu":
        try:
            out = subprocess.run(["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader,nounits"],
                                 capture_output=True, text=True, timeout=10).stdout.strip().splitlines()
            if out:
                name, mem = [x.strip() for x in out[0].split(",")[:2]]
                v = {"cuda": True, "name": name, "vram_gb": round(float(mem) / 1024, 1)}
        except Exception:
            pass
    _gpu_cache.update(at=now(), v=v)
    return v


def engines() -> dict:
    """哪些東西裝好了（只看檔案在不在，不載入模型）。"""
    if MOCK:
        return {"ffmpeg": True, "demucs": True, "rvc": True, "voxcpm": True, "rvc_train": True, "sovits": False}
    py_ok = Path(AIRVC_PY).exists()
    assets = AIRVC_ROOT / "assets"
    rvc = py_ok and (AIRVC_ROOT / "infer" / "official_adapter.py").exists() and (assets / "rmvpe" / "rmvpe.pt").exists() and (assets / "hubert_base" / "pytorch_model.bin").exists()
    base = DATA / "base"
    train = py_ok and RVC_TRAIN_SRC.exists() and all((base / f).exists() for f in ("f0G40k.pth", "f0D40k.pth", "hubert_base.pt", "rmvpe.pt"))
    vox = Path(VOXCPM_PY).exists() and (Path(VOXCPM_MODEL) / "config.json").exists()
    return {
        "ffmpeg": bool(which("ffmpeg")),
        "demucs": py_ok,
        "rvc": bool(rvc),
        "voxcpm": bool(vox),
        "rvc_train": bool(train),
        "sovits": SOVITS_ROOT.exists() and Path(SOVITS_PY).exists(),
    }


def can_train() -> bool:
    flag = (os.environ.get("SING_TRAIN") or "").strip()
    if MOCK:
        return flag != "0"
    if flag == "0":
        return False
    e = engines()
    return gpu_info()["cuda"] and e["voxcpm"] and e["rvc_train"]


# ---------------------------------------------------------------- 聲音（模型）
def voice_dir(vid: str) -> Path:
    if not ID_RE.match(vid or ""):
        say_err("聲音的編號不對。", 400)
    return VOICES / vid


def voice_meta(vid: str) -> Optional[dict]:
    p = VOICES / vid / "meta.json"
    if not ID_RE.match(vid or "") or not p.exists():
        return None
    try:
        return json.loads(p.read_text("utf-8"))
    except Exception:
        return None


def voice_save(meta: dict) -> dict:
    d = VOICES / meta["id"]
    d.mkdir(parents=True, exist_ok=True)
    tmp = d / "meta.json.tmp"
    tmp.write_text(json.dumps(meta, ensure_ascii=False, indent=1), "utf-8")
    tmp.replace(d / "meta.json")
    return meta


def voice_pub(m: dict) -> dict:
    keys = ("id", "name", "engine", "source", "state", "created", "ready_at", "has_index", "sample_sec", "data_sec", "epochs", "job_id", "error", "lang")
    return {k: m.get(k) for k in keys if k in m}


# ---------------------------------------------------------------- 工作（一次只做一件：一張顯示卡不要同時跑兩個模型）
class Job:
    def __init__(self, kind: str, **kw):
        self.id = "j_" + secrets.token_hex(8)
        self.kind = kind
        self.state = "queued"
        self.pct = 0.0
        self.stage = "排隊中"
        self.error = ""
        self.created = now()
        self.started = 0.0
        self.finished = 0.0
        self.eta = None
        self.est = float(kw.pop("est", 0) or 0)         # 預估總秒數（還沒有進度時用）
        self.voice_id = kw.pop("voice_id", "")
        self.result = ""                                 # 結果檔（相對 DATA）
        self.result_mime = ""
        self.result_sec = None
        self.meta = kw
        self.cancel = threading.Event()
        self.proc: Optional[subprocess.Popen] = None
        self.done_ev = threading.Event()
        self.stage_t0 = 0.0

    def pub(self) -> dict:
        eta = None
        if self.state == "running":
            el = now() - self.started
            if self.pct >= 4:
                eta = max(1, int(el * (100 - self.pct) / self.pct))
            elif self.est:
                eta = max(1, int(self.est - el))
        elif self.state == "queued":
            eta = int(self.est) if self.est else None
        o = {"id": self.id, "kind": self.kind, "state": self.state, "pct": round(self.pct, 1), "stage": self.stage,
             "eta_sec": eta, "error": self.error or None, "voice_id": self.voice_id or None, "created": int(self.created),
             "queue_pos": queue_pos(self.id) if self.state == "queued" else 0}
        if self.state == "done" and self.result:
            o["result"] = {"url": "/jobs/%s/result" % self.id, "mime": self.result_mime, "sec": self.result_sec}
        if self.kind == "sing":
            o["title"] = self.meta.get("title") or ""
        return o

    def persist(self):
        try:
            p = JOBS_DIR / (self.id + ".json")
            o = self.pub()
            o["result_path"] = self.result
            o["finished"] = int(self.finished or 0)
            p.write_text(json.dumps(o, ensure_ascii=False), "utf-8")
        except Exception:
            pass

    def set(self, pct: Optional[float] = None, stage: Optional[str] = None):
        if pct is not None:
            self.pct = max(self.pct, min(99.5, float(pct)))
        if stage and stage != self.stage:
            self.stage = stage
            self.stage_t0 = now()


JOBS = {}
QUEUE: List[str] = []
QLOCK = threading.Condition()


def queue_pos(jid: str) -> int:
    with QLOCK:
        return QUEUE.index(jid) + 1 if jid in QUEUE else 0


def submit(job: Job) -> Job:
    with QLOCK:
        JOBS[job.id] = job
        QUEUE.append(job.id)
        job.persist()
        QLOCK.notify_all()
    return job


class Canceled(Exception):
    pass


class Plain(Exception):
    """給玩家看的白話錯誤。"""


def worker_loop():
    while True:
        with QLOCK:
            while not QUEUE:
                QLOCK.wait()
            jid = QUEUE.pop(0)
        job = JOBS.get(jid)
        if not job or job.state != "queued":
            continue
        job.state, job.started = "running", now()
        job.stage_t0 = job.started
        job.persist()
        try:
            if job.cancel.is_set():
                raise Canceled()
            RUNNERS[job.kind](job)
            if job.cancel.is_set():
                raise Canceled()
            job.state, job.pct, job.stage = "done", 100.0, "完成"
        except Canceled:
            job.state, job.stage = "canceled", "已取消"
            on_fail(job, "已取消")
        except Plain as e:
            job.state, job.error, job.stage = "error", str(e), "沒有完成"
            on_fail(job, str(e))
        except Exception as e:  # 不在預期裡的錯：紀錄寫詳細的，畫面給白話
            if job.cancel.is_set():
                job.state, job.stage = "canceled", "已取消"
                on_fail(job, "已取消")
            else:
                print("[sing] 工作 %s 失敗：%s %s" % (job.id, type(e).__name__, str(e)[:800]), file=sys.stderr, flush=True)
                job.state, job.error, job.stage = "error", plain_of(str(e)), "沒有完成"
                on_fail(job, job.error)
        finally:
            job.finished = now()
            job.proc = None
            job.persist()
            job.done_ev.set()
            shutil.rmtree(TMP / job.id, ignore_errors=True)


def on_fail(job: Job, msg: str):
    if job.kind == "train" and job.voice_id:
        m = voice_meta(job.voice_id)
        if m:
            if job.state == "canceled":
                shutil.rmtree(VOICES / job.voice_id, ignore_errors=True)
            else:
                m.update(state="error", error=msg)
                voice_save(m)


def plain_of(raw: str) -> str:
    s = raw or ""
    if re.search(r"out of memory|CUDA_ERROR_OUT_OF_MEMORY|OutOfMemoryError", s, re.I):
        return "顯示卡的記憶體不夠：先關掉其他用到顯示卡的程式（遊戲、其他 AI 工具）再試一次；歌太長也可能這樣，可以先剪短。"
    if re.search(r"no CUDA|CUDA driver|cuda.*not available|NVIDIA driver", s, re.I):
        return "找不到可以用的 NVIDIA 顯示卡：確認驅動程式裝好、容器有用 GPU 版（docker compose 的 gpus 設定）。"
    if re.search(r"Invalid data found|could not find codec|moov atom not found|Error opening input|decode", s, re.I):
        return "這個音檔讀不出來：換成 mp3、wav 或 m4a 再試一次。"
    if re.search(r"No space left", s, re.I):
        return "伺服器的硬碟滿了：清掉一些檔案再試。"
    if re.search(r"No such file|not found|缺少", s, re.I):
        return "伺服器上少了需要的模型或程式：在伺服器執行「warmth-sing check」看缺什麼。"
    return "處理到一半出錯了（詳細記在伺服器的紀錄裡：warmth-sing logs）。"


# ---------------------------------------------------------------- 跑外部程式（可以取消、讀進度）
def run_proc(job: Job, cmd: List[str], cwd: Optional[Path] = None, env_add: Optional[dict] = None,
             on_line=None, pct_from: float = 0, pct_to: float = 100, expect_sec: float = 60, ok_codes=(0,)) -> int:
    """跑一個子程式；每一行輸出交給 on_line(line)->pct(0~1)|None。沒有進度可讀時照預估時間慢慢往前（最多到這一段的 95%）。"""
    env = dict(os.environ)
    env.update({"PYTHONUNBUFFERED": "1", "PYTHONIOENCODING": "utf-8"})
    for k in ("SING_TOKEN",):          # 服務密碼不傳給第三方程式
        env.pop(k, None)
    if env_add:
        env.update(env_add)
    tail: List[str] = []
    t0 = now()
    p = subprocess.Popen(cmd, cwd=str(cwd) if cwd else None, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                         text=True, encoding="utf-8", errors="replace", bufsize=1, start_new_session=True)
    job.proc = p
    got = [False]

    def reader():
        assert p.stdout is not None
        buf = ""
        while True:
            ch = p.stdout.read(1)
            if not ch:
                break
            if ch in "\r\n":
                line = buf.strip()
                buf = ""
                if not line:
                    continue
                tail.append(line)
                del tail[:-40]
                if on_line:
                    try:
                        f = on_line(line)
                    except Exception:
                        f = None
                    if f is not None:
                        got[0] = True
                        job.set(pct_from + (pct_to - pct_from) * max(0.0, min(1.0, f)))
            else:
                buf += ch

    th = threading.Thread(target=reader, daemon=True)
    th.start()
    while p.poll() is None:
        if job.cancel.is_set():
            kill(p)
            th.join(5)
            raise Canceled()
        if not got[0]:
            frac = 1 - math.exp(-(now() - t0) / max(5.0, expect_sec))
            job.set(pct_from + (pct_to - pct_from) * 0.95 * frac)
        time.sleep(0.5)
    th.join(5)
    if job.cancel.is_set():
        raise Canceled()
    if p.returncode not in ok_codes:
        print("[sing] 子程式失敗（%s）：%s\n%s" % (p.returncode, " ".join(cmd[:3]), "\n".join(tail[-20:])), file=sys.stderr, flush=True)
        msg = next((l[len("PLAIN:"):].strip() for l in reversed(tail) if l.startswith("PLAIN:")), "")
        raise Plain(msg) if msg else RuntimeError("\n".join(tail[-20:]))
    return p.returncode


def kill(p: subprocess.Popen):
    try:
        os.killpg(p.pid, signal.SIGTERM)
    except Exception:
        pass
    try:
        p.wait(8)
    except Exception:
        try:
            os.killpg(p.pid, signal.SIGKILL)
        except Exception:
            pass


def ffmpeg(job: Job, args: List[str], expect_sec=20, pct_from=0, pct_to=0):
    if not which("ffmpeg"):
        raise Plain("伺服器沒有 ffmpeg：Docker 版已經內建；自己安裝的話請先裝 ffmpeg。")
    run_proc(job, ["ffmpeg", "-hide_banner", "-nostdin", "-loglevel", "error", "-y"] + args, expect_sec=expect_sec, pct_from=pct_from, pct_to=pct_to)


def json_progress(line: str):
    """workers/*.py 用一行 JSON 回報進度：{"p": 0.42, "msg": "..."}"""
    if not line.startswith("{"):
        return None
    try:
        o = json.loads(line)
        return float(o["p"]) if "p" in o else None
    except Exception:
        return None


# ---------------------------------------------------------------- 測試模式（MOCK=1）
NOTES = [0, 2, 4, 5, 7, 9, 11, 12]


def mock_song(path: Path, seconds: float = 9.0, pitch: int = 0, sr: int = 22050) -> float:
    """程式產生一段「哼唱」：一段簡單旋律（正弦波＋泛音＋顫音），讓 App 有真的音檔可以播、畫波形。"""
    tune = [0, 4, 7, 9, 7, 4, 2, 4, 5, 4, 2, 0, 2, 4, 0, 0]
    beat = seconds / len(tune)
    base = 220.0 * (2 ** (pitch / 12.0))
    n = int(seconds * sr)
    frames = bytearray()
    for i in range(n):
        t = i / sr
        k = min(len(tune) - 1, int(t / beat))
        tt = t - k * beat
        f = base * (2 ** (tune[k] / 12.0)) * (1 + 0.006 * math.sin(2 * math.pi * 5.5 * t))
        env = min(1.0, tt / 0.04) * max(0.0, 1 - max(0.0, tt - beat * 0.75) / (beat * 0.25))
        swell = 0.55 + 0.45 * math.sin(math.pi * t / seconds)
        v = env * swell * (0.55 * math.sin(2 * math.pi * f * t) + 0.18 * math.sin(4 * math.pi * f * t) + 0.07 * math.sin(6 * math.pi * f * t))
        v += 0.12 * math.sin(2 * math.pi * (base / 2) * t) * swell      # 低音一直墊著，像伴奏
        frames += struct.pack("<h", int(max(-1, min(1, v * 0.7)) * 32767))
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(bytes(frames))
    return seconds


def mock_wait(job: Job, seconds: float, stages: List[tuple]):
    """stages：[(到幾 %, 階段名稱), ...]，在 seconds 秒內照比例走完。"""
    t0 = now()
    total = max(0.5, seconds)
    while True:
        if job.cancel.is_set():
            raise Canceled()
        f = min(1.0, (now() - t0) / total)
        pct = f * 100
        name = stages[-1][1]
        for upto, st in stages:
            if pct <= upto:
                name = st
                break
        job.set(min(99.0, pct), name)
        if f >= 1:
            return
        time.sleep(0.2)


def run_train_mock(job: Job):
    if job.meta.get("mock_fail"):
        mock_wait(job, MOCK_TRAIN_SEC * 0.3, [(30, "用 VoxCPM 模仿 TA 的聲音、唸練習用的句子")])
        raise Plain("顯示卡的記憶體不夠：先關掉其他用到顯示卡的程式（遊戲、其他 AI 工具）再試一次。（這是測試模式故意出的錯）")
    mock_wait(job, MOCK_TRAIN_SEC, [(6, "整理聲音樣本"), (45, "用 VoxCPM 模仿 TA 的聲音、唸練習用的句子"), (95, "訓練 RVC 聲音模型"), (100, "建立聲音索引")])
    d = VOICES / job.voice_id
    (d / "model.pth").write_bytes(b"MOCK")
    (d / "model.index").write_bytes(b"MOCK")
    m = voice_meta(job.voice_id) or {}
    m.update(state="ready", ready_at=int(now()), has_index=True, data_sec=int(job.meta.get("minutes", 10) * 60), epochs=job.meta.get("epochs") or 200, error=None)
    voice_save(m)


def run_sing_mock(job: Job):
    stages = [(48, "分離人聲和伴奏"), (88, "把人聲換成 TA 的聲音"), (100, "混回伴奏、轉成檔案")] if job.meta["mode"] == "song" else [(85, "把人聲換成 TA 的聲音"), (100, "轉成檔案")]
    mock_wait(job, MOCK_SING_SEC, stages)
    out_dir = DATA / "results"
    out_dir.mkdir(parents=True, exist_ok=True)
    wav = TMP / job.id / "mock.wav"
    wav.parent.mkdir(parents=True, exist_ok=True)
    sec = mock_song(wav, 9.0, int(job.meta.get("pitch") or 0))
    fmt = job.meta.get("format") or "mp3"
    if which("ffmpeg"):
        dest = out_dir / (job.id + "." + fmt)
        codec = ["-c:a", "libmp3lame", "-b:a", "128k"] if fmt == "mp3" else ["-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart"]
        run_proc(job, ["ffmpeg", "-hide_banner", "-nostdin", "-loglevel", "error", "-y", "-i", str(wav)] + codec + [str(dest)], expect_sec=3, pct_from=99, pct_to=99)
        mime = "audio/mpeg" if fmt == "mp3" else "audio/mp4"
    else:
        dest = out_dir / (job.id + ".wav")
        shutil.copy(wav, dest)
        mime = "audio/wav"
    job.result, job.result_mime, job.result_sec = str(dest.relative_to(DATA)), mime, round(sec, 2)


# ---------------------------------------------------------------- 真的流程
def to_wav(job: Job, src: Path, dest: Path, sr: int = 44100, mono: bool = False, max_sec: Optional[float] = None):
    args = ["-i", str(src), "-vn", "-ar", str(sr), "-ac", "1" if mono else "2"]
    if max_sec:
        args += ["-t", str(max_sec)]
    ffmpeg(job, args + ["-c:a", "pcm_s16le", str(dest)])


def run_train(job: Job):
    if MOCK:
        return run_train_mock(job)
    if not can_train():
        raise Plain("這台伺服器不能練聲音：需要 NVIDIA 顯示卡，而且 VoxCPM 和 RVC 訓練用的模型要先裝好（warmth-sing check）。CPU 版只能唱、不能練。")
    work = TMP / job.id
    samples_dir, data_dir = work / "samples", work / "dataset"
    samples_dir.mkdir(parents=True, exist_ok=True)
    data_dir.mkdir(parents=True, exist_ok=True)
    vdir = VOICES / job.voice_id

    # 1. 樣本轉成 wav；第一段（最多 15 秒）當 VoxCPM 的參考聲音；每一段樣本本身也放進訓練資料
    job.set(1, "整理聲音樣本")
    raw = sorted((vdir / "samples").glob("*"))
    if not raw:
        raise Plain("沒有收到聲音樣本。")
    total = 0.0
    for i, f in enumerate(raw):
        out = samples_dir / ("s%02d.wav" % i)
        to_wav(job, f, out, sr=44100, mono=True)
        total += probe_seconds(out) or 0
        shutil.copy(out, data_dir / ("sample_%02d.wav" % i))
    if total < 3:
        raise Plain("聲音樣本太短了：至少要 3 秒（建議 10～30 秒、只有一個人在說話、沒有背景音樂）。")
    ref = work / "ref.wav"
    to_wav(job, samples_dir / "s00.wav", ref, sr=16000, mono=True, max_sec=15)
    job.set(3)

    # 2. VoxCPM：模仿這個聲音唸內建的句子，湊到 minutes 分鐘
    minutes = float(job.meta.get("minutes") or 10)
    gen = [VOXCPM_PY, str(WORKERS / "voxcpm_gen.py"), "--model", VOXCPM_MODEL, "--ref", str(ref), "--out", str(data_dir),
           "--lang", job.meta.get("lang") or "zh", "--minutes", str(minutes), "--sentences", str(SENTENCES)]
    if job.meta.get("sample_text"):
        gen += ["--ref-text", job.meta["sample_text"]]
    job.set(None, "用 VoxCPM 模仿 TA 的聲音、唸練習用的句子")
    run_proc(job, gen, on_line=json_progress, pct_from=3, pct_to=40, expect_sec=minutes * 60 * 0.6)

    # 3. RVC 訓練（官方 RVC WebUI 的四個步驟＋建索引），在 AI-RVC 的 Python 裡跑
    epochs = int(job.meta.get("epochs") or 200)
    job.set(40, "訓練 RVC 聲音模型")
    run_proc(job, [AIRVC_PY, str(WORKERS / "rvc_train.py"), "--src", str(RVC_TRAIN_SRC), "--work", str(DATA / "rvc-train"),
                   "--base", str(DATA / "base"), "--dataset", str(data_dir), "--name", job.voice_id, "--epochs", str(epochs),
                   "--out", str(vdir)],
             on_line=json_progress, pct_from=40, pct_to=99, expect_sec=epochs * 6)
    if not (vdir / "model.pth").exists():
        raise Plain("訓練跑完了，但沒有產生模型檔（詳細記在伺服器的紀錄裡）。")
    shutil.rmtree(vdir / "samples", ignore_errors=True)   # 樣本用完就刪（只留模型）
    m = voice_meta(job.voice_id) or {}
    m.update(state="ready", ready_at=int(now()), has_index=(vdir / "model.index").exists(), data_sec=int(minutes * 60), epochs=epochs, error=None)
    voice_save(m)


def run_sing(job: Job):
    if MOCK:
        return run_sing_mock(job)
    meta = voice_meta(job.voice_id)
    if not meta or meta.get("state") != "ready":
        raise Plain("這個聲音還沒練好（或已經刪掉了）。")
    work = TMP / job.id
    work.mkdir(parents=True, exist_ok=True)
    song = Path(job.meta["song_path"])
    cuda = gpu_info()["cuda"] and (os.environ.get("SING_DEVICE") or "auto") != "cpu"
    sec = probe_seconds(song) or 200
    slow = 1.0 if cuda else 8.0          # CPU 大約慢 5～10 倍
    src = work / "input.wav"
    to_wav(job, song, src, sr=44100)
    vocals, inst = src, None
    mode = job.meta["mode"]
    if mode == "song":
        job.set(2, "分離人聲和伴奏")
        sep = work / "sep"

        def demucs_line(line):
            m = re.search(r"(\d{1,3})%\|", line)
            return int(m.group(1)) / 100 if m else None

        run_proc(job, [AIRVC_PY, "-m", "demucs", "--two-stems=vocals", "-n", "htdemucs", "-d", "cuda" if cuda else "cpu", "-o", str(sep), str(src)],
                 on_line=demucs_line, pct_from=2, pct_to=45, expect_sec=sec * 0.25 * slow)
        found = list(sep.glob("htdemucs/*/vocals.wav"))
        if not found:
            raise RuntimeError("demucs 沒有輸出 vocals.wav")
        vocals, inst = found[0], found[0].parent / "no_vocals.wav"
    conv = work / "converted.wav"
    a, b = (45, 88) if inst else (3, 90)
    job.set(a, "把人聲換成 TA 的聲音")
    vdir = VOICES / job.voice_id
    if meta.get("engine") == "sovits":
        cmd = [SOVITS_PY, str(WORKERS / "sovits_convert.py"), "--root", str(SOVITS_ROOT), "--model", str(vdir / "model.pth"),
               "--config", str(vdir / "config.json"), "--input", str(vocals), "--output", str(conv), "--pitch", str(job.meta["pitch"])]
        run_proc(job, cmd, cwd=SOVITS_ROOT, on_line=json_progress, pct_from=a, pct_to=b, expect_sec=sec * 0.3 * slow)
    else:
        cmd = [AIRVC_PY, str(WORKERS / "rvc_convert.py"), "--root", str(AIRVC_ROOT), "--model", str(vdir / "model.pth"),
               "--input", str(vocals), "--output", str(conv), "--pitch", str(job.meta["pitch"]), "--device", "cuda" if cuda else "cpu"]
        if (vdir / "model.index").exists():
            cmd += ["--index", str(vdir / "model.index")]
        run_proc(job, cmd, cwd=AIRVC_ROOT, on_line=json_progress, pct_from=a, pct_to=b, expect_sec=sec * 0.35 * slow)
    if not conv.exists():
        raise RuntimeError("轉換沒有輸出檔")
    job.set(b, "混回伴奏、轉成檔案" if inst else "轉成檔案")
    fmt = job.meta.get("format") or "mp3"
    out_dir = DATA / "results"
    out_dir.mkdir(parents=True, exist_ok=True)
    dest = out_dir / (job.id + "." + fmt)
    codec = ["-c:a", "libmp3lame", "-b:a", "192k"] if fmt == "mp3" else ["-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"]
    if inst and inst.exists():
        # 人聲稍微往前一點；normalize=0 才不會兩軌都被壓小聲；最後用 alimiter 防破音
        args = ["-i", str(conv), "-i", str(inst), "-filter_complex",
                "[0:a]aresample=44100,volume=1.08[v];[1:a]aresample=44100,volume=0.92[i];[v][i]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.95[o]",
                "-map", "[o]", "-ar", "44100"] + codec + [str(dest)]
    else:
        args = ["-i", str(conv), "-af", "alimiter=limit=0.95", "-ar", "44100"] + codec + [str(dest)]
    ffmpeg(job, args, expect_sec=10, pct_from=b, pct_to=99)
    job.result = str(dest.relative_to(DATA))
    job.result_mime = "audio/mpeg" if fmt == "mp3" else "audio/mp4"
    job.result_sec = round(probe_seconds(dest) or sec, 2)


RUNNERS = {"train": run_train, "sing": run_sing}


# ---------------------------------------------------------------- 開機：讀回之前的工作、清舊檔、開工作執行緒
def boot():
    for p in JOBS_DIR.glob("j_*.json"):
        try:
            o = json.loads(p.read_text("utf-8"))
        except Exception:
            continue
        if now() - (o.get("finished") or o.get("created") or 0) > KEEP_HOURS * 3600:
            p.unlink(missing_ok=True)
            continue
        j = Job(o.get("kind") or "sing")
        j.id, j.state, j.pct, j.stage, j.error = o["id"], o.get("state") or "error", o.get("pct") or 0, o.get("stage") or "", o.get("error") or ""
        j.voice_id, j.created, j.finished = o.get("voice_id") or "", o.get("created") or now(), o.get("finished") or 0
        j.result = o.get("result_path") or ""
        if o.get("result"):
            j.result_mime, j.result_sec = o["result"].get("mime") or "", o["result"].get("sec")
        if o.get("title"):
            j.meta["title"] = o["title"]
        if j.state in ("queued", "running"):
            j.state, j.stage = "error", "沒有完成"
            j.error = "唱歌服務中途重新啟動了，這個工作被中斷：請再送一次。"
            on_fail(j, j.error)
            j.persist()
        j.done_ev.set()
        JOBS[j.id] = j
    for d in VOICES.glob("*/meta.json"):   # 練到一半被中斷的聲音
        try:
            m = json.loads(d.read_text("utf-8"))
            if m.get("state") == "training" and not (m.get("job_id") in JOBS and JOBS[m["job_id"]].state in ("queued", "running")):
                m.update(state="error", error="唱歌服務中途重新啟動了，練習被中斷：請再練一次。")
                voice_save(m)
        except Exception:
            pass
    threading.Thread(target=worker_loop, daemon=True, name="sing-worker").start()
    threading.Thread(target=janitor, daemon=True, name="sing-janitor").start()


def janitor():
    while True:
        try:
            cut = now() - KEEP_HOURS * 3600
            for f in (DATA / "results").glob("*"):
                if f.stat().st_mtime < cut:
                    f.unlink(missing_ok=True)
            for d in TMP.glob("*"):
                if d.stat().st_mtime < cut:
                    shutil.rmtree(d, ignore_errors=True)
            with QLOCK:
                for jid in [k for k, j in JOBS.items() if j.finished and j.finished < cut]:
                    JOBS.pop(jid, None)
                    (JOBS_DIR / (jid + ".json")).unlink(missing_ok=True)
        except Exception:
            pass
        time.sleep(900)


if not TOKEN or len(TOKEN) < 12:
    print("✗ 唱歌服務沒有啟動：請先設定服務密碼 SING_TOKEN（至少 12 個字）。用 warmth-sing password 設定，或在 .env 寫 SING_TOKEN=…", file=sys.stderr, flush=True)
    raise SystemExit(2)

boot()
app.add_middleware(CORSMiddleware, allow_origin_regex=ORIGIN_RE, allow_origins=EXTRA_ORIGINS,
                   allow_methods=["GET", "POST", "DELETE", "OPTIONS"], allow_headers=["authorization", "content-type"],
                   expose_headers=["x-duration", "content-length"], max_age=86400)
app.add_middleware(StripPrefix, prefix=PREFIX)
AUTH = [Depends(need_token)]


# ---------------------------------------------------------------- 路由
@app.get("/health", dependencies=AUTH)
def health():
    g = gpu_info() if not MOCK else {"cuda": True, "name": "測試模式（沒有真的顯示卡）", "vram_gb": 0}
    e = engines()
    notes = []
    if MOCK:
        notes.append("測試模式：不會真的唱，回傳的是程式產生的測試音檔。")
    else:
        if not g["cuda"]:
            notes.append("沒有偵測到 NVIDIA 顯示卡：只能用 CPU 慢慢唱（一首歌可能要十幾分鐘），不能練聲音。")
        elif g["vram_gb"] and g["vram_gb"] < 7.5:
            notes.append("顯示卡記憶體 %.0f GB 偏少：唱歌可以，練聲音建議 8 GB 以上（可改用 VoxCPM1.5，見說明文件）。" % g["vram_gb"])
        if not e["rvc"]:
            notes.append("RVC 唱歌用的模型還沒裝好：在伺服器執行 warmth-sing prepare。")
        if not e["voxcpm"] or not e["rvc_train"]:
            notes.append("練聲音用的模型還沒裝好：在伺服器執行 warmth-sing prepare。")
    with QLOCK:
        q = len(QUEUE)
        running = next((j.kind for j in JOBS.values() if j.state == "running"), None)
    return {"ok": True, "name": "餘溫唱歌服務", "version": VERSION, "mock": MOCK, "gpu": g, "engines": e,
            "can_sing": MOCK or e["rvc"] and e["ffmpeg"], "can_train": can_train(), "queue": q, "running": running,
            "voices": len(list(VOICES.glob("*/meta.json"))), "max_mb": MAX_MB, "notes": notes}


@app.get("/voices", dependencies=AUTH)
def voices():
    out = []
    for p in sorted(VOICES.glob("*/meta.json"), key=lambda x: x.stat().st_mtime, reverse=True):
        m = voice_meta(p.parent.name)
        if m:
            out.append(voice_pub(m))
    return {"voices": out}


@app.get("/voices/{vid}", dependencies=AUTH)
def voice_get(vid: str):
    m = voice_meta(vid)
    if not m:
        say_err("找不到這個聲音（可能已經刪掉了）。", 404)
    return {"voice": voice_pub(m)}


@app.delete("/voices/{vid}", dependencies=AUTH)
def voice_del(vid: str):
    m = voice_meta(vid)
    if not m:
        say_err("找不到這個聲音（可能已經刪掉了）。", 404)
    j = JOBS.get(m.get("job_id") or "")
    if j and j.state in ("queued", "running"):
        j.cancel.set()
    shutil.rmtree(voice_dir(vid), ignore_errors=True)
    return {"ok": True}


@app.post("/voices/train", status_code=202, dependencies=AUTH)
async def voice_train(name: str = Form(""), samples: List[UploadFile] = File(...), sample_text: str = Form(""),
                      lang: str = Form("zh"), minutes: float = Form(10), epochs: int = Form(0), consent: str = Form(""),
                      mock_fail: str = Form("")):
    if consent != "yes":
        say_err("請先確認：這段聲音是你有權使用的（不要用真人歌手或別人的聲音）。", 400)
    if not can_train():
        say_err("這台伺服器不能練聲音：需要 NVIDIA 顯示卡，而且 VoxCPM 和 RVC 訓練用的模型要裝好（在伺服器執行 warmth-sing check 看缺什麼）。CPU 版只能唱、不能練；也可以用「匯入現成的模型」。", 409)
    if not samples or len(samples) > 12:
        say_err("聲音樣本要 1～12 個檔案。", 400)
    lang = lang if lang in ("zh", "en", "ja") else "zh"
    minutes = max(3.0, min(20.0, float(minutes or 10)))
    epochs = max(20, min(600, int(epochs))) if epochs else 0
    vid = "v_" + secrets.token_hex(6)
    vdir = VOICES / vid
    try:
        sizes = 0
        for i, up in enumerate(samples):
            ext = Path(up.filename or "a.wav").suffix.lower() or ".wav"
            p = await save_upload(up, vdir / "samples" / ("%02d%s" % (i, ext)), max_mb=30)
            sizes += p.stat().st_size
            if sizes > 80 * 1024 * 1024:
                say_err("樣本加起來太大了（上限 80 MB）：10～60 秒的乾淨聲音就夠了。", 413)
    except HTTPException:
        shutil.rmtree(vdir, ignore_errors=True)
        raise
    sample_sec = 0.0 if MOCK else sum(probe_seconds(p) or 0 for p in (vdir / "samples").glob("*"))
    est = (MOCK_TRAIN_SEC if MOCK else minutes * 60 * 0.6 + (epochs or 200) * 6 + 120)
    job = Job("train", voice_id=vid, est=est, minutes=minutes, lang=lang, epochs=epochs or None,
              sample_text=safe_name(sample_text, 300), mock_fail=bool(MOCK and mock_fail == "1"))
    voice_save({"id": vid, "name": safe_name(name) or "未命名的聲音", "engine": "rvc", "source": "train", "state": "training",
                "created": int(now()), "job_id": job.id, "sample_sec": round(sample_sec, 1), "lang": lang, "has_index": False})
    submit(job)
    return {"job_id": job.id, "voice_id": vid, "job": job.pub()}


@app.post("/voices/import", dependencies=AUTH)
async def voice_import(name: str = Form(""), model: UploadFile = File(...), index: Optional[UploadFile] = File(None),
                       engine: str = Form("rvc"), config: Optional[UploadFile] = File(None)):
    engine = "sovits" if engine == "sovits" else "rvc"
    if engine == "sovits" and not engines()["sovits"]:
        say_err("這台伺服器沒有裝 so-vits-svc（它是選用的，預設不裝）：請用 RVC 模型，或照說明文件另外安裝。", 409)
    vid = "v_" + secrets.token_hex(6)
    vdir = VOICES / vid
    try:
        await save_upload(model, vdir / "model.pth", max_mb=600, exts={".pth"})
        if index is not None and (index.filename or ""):
            await save_upload(index, vdir / "model.index", max_mb=1200, exts={".index"})
        if engine == "sovits":
            if config is None:
                say_err("so-vits-svc 的模型要一起上傳 config.json。", 400)
            await save_upload(config, vdir / "config.json", max_mb=1, exts={".json"})
        # 檢查模型檔：.pth 是 pickle，載入陌生的 pickle 可能執行任何程式，所以只用 weights_only 的安全模式讀（讀不了就不收）
        if not MOCK:
            r = subprocess.run([AIRVC_PY if engine == "rvc" else SOVITS_PY, str(WORKERS / "rvc_check.py"), "--model", str(vdir / "model.pth"), "--engine", engine],
                               capture_output=True, text=True, timeout=120, env={k: v for k, v in os.environ.items() if k != "SING_TOKEN"})
            if r.returncode != 0:
                msg = next((l[6:].strip() for l in r.stdout.splitlines()[::-1] if l.startswith("PLAIN:")), "")
                say_err(msg or "這個模型檔讀不出來：請確認是 RVC 的 .pth（不是訓練中的 G_/D_ 檔），而且是從可信任的地方拿到的。", 400)
    except HTTPException:
        shutil.rmtree(vdir, ignore_errors=True)
        raise
    m = voice_save({"id": vid, "name": safe_name(name) or safe_name(Path(model.filename or "").stem) or "匯入的聲音", "engine": engine,
                    "source": "import", "state": "ready", "created": int(now()), "ready_at": int(now()), "has_index": (vdir / "model.index").exists()})
    return {"voice": voice_pub(m)}


@app.post("/sing", status_code=202, dependencies=AUTH)
async def sing(request: Request, song: UploadFile = File(...), voice_id: str = Form(...), pitch: int = Form(0), mode: str = Form("song"),
               format: str = Form("mp3"), title: str = Form("")):
    m = voice_meta(voice_id)
    if not m:
        say_err("找不到這個聲音：可能被刪掉了，或伺服器換過。到「唱歌的聲音」重新練或匯入。", 404)
    if m.get("state") != "ready":
        say_err("這個聲音還在練（或練失敗了），好了才能唱。", 409)
    if not MOCK and not engines()["rvc"]:
        say_err("伺服器上唱歌用的模型還沒裝好：在伺服器執行 warmth-sing prepare。", 409)
    pitch = max(-12, min(12, int(pitch)))
    mode = "vocals" if mode == "vocals" else "song"
    fmt = "m4a" if format == "m4a" else "mp3"
    jid_dir = TMP / ("in_" + secrets.token_hex(6))
    ext = Path(song.filename or "song.mp3").suffix.lower() or ".mp3"
    path = await save_upload(song, jid_dir / ("song" + ext))
    sec = 9 if MOCK else (probe_seconds(path) or 0)
    if not MOCK and sec and sec > 15 * 60:
        shutil.rmtree(jid_dir, ignore_errors=True)
        say_err("歌太長了（上限 15 分鐘）：先剪短一點再試。", 413)
    cuda = gpu_info()["cuda"]
    est = MOCK_SING_SEC if MOCK else max(30, (sec or 200) * (0.6 if cuda else 5) * (1 if mode == "song" else 0.6))
    job = submit(Job("sing", voice_id=voice_id, est=est, song_path=str(path), pitch=pitch, mode=mode, format=fmt,
                     title=safe_name(title, 60)))
    if request.query_params.get("wait") == "1":
        await asyncio.get_running_loop().run_in_executor(None, job.done_ev.wait, 3600)
        if job.state == "done":
            return result_of(job)
        say_err(job.error or "沒有完成。", 500)
    return {"job_id": job.id, "job": job.pub()}


@app.get("/jobs", dependencies=AUTH)
def jobs_list():
    js = sorted(JOBS.values(), key=lambda j: j.created, reverse=True)[:20]
    return {"jobs": [j.pub() for j in js]}


def job_of(jid: str) -> Job:
    j = JOBS.get(jid or "")
    if not j:
        say_err("找不到這個工作（可能已經過期清掉了）。", 404)
    return j


@app.get("/jobs/{jid}", dependencies=AUTH)
def job_get(jid: str):
    return job_of(jid).pub()


def result_of(j: Job):
    if j.state != "done" or not j.result:
        say_err("這個工作還沒做好。", 409)
    p = (DATA / j.result).resolve()
    if not str(p).startswith(str(DATA)) or not p.exists():
        say_err("做好的檔案已經清掉了（伺服器只留 %d 小時）。" % KEEP_HOURS, 410)
    headers = {"X-Duration": str(j.result_sec or ""), "Cache-Control": "no-store"}
    return FileResponse(str(p), media_type=j.result_mime or "application/octet-stream", headers=headers, filename="song" + p.suffix)


@app.get("/jobs/{jid}/result", dependencies=AUTH)
def job_result(jid: str):
    return result_of(job_of(jid))


@app.post("/jobs/{jid}/cancel", dependencies=AUTH)
@app.delete("/jobs/{jid}", dependencies=AUTH)
def job_cancel(jid: str):
    j = job_of(jid)
    if j.state in ("queued", "running"):
        j.cancel.set()
        with QLOCK:
            if j.id in QUEUE:
                QUEUE.remove(j.id)
                j.state, j.stage, j.finished = "canceled", "已取消", now()
                on_fail(j, "已取消")
                j.persist()
                j.done_ev.set()
        if j.proc is not None:
            try:
                kill(j.proc)
            except Exception:
                pass
    return {"ok": True, "job": j.pub()}


@app.get("/", dependencies=AUTH)
def index():
    return {"ok": True, "name": "餘溫唱歌服務", "version": VERSION, "see": "/health"}
