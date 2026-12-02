"""
餘溫 WARMTH · 家裡電腦錄音室（翻唱伺服器）

在她的 Windows＋NVIDIA 電腦上跑。iPhone 上的餘溫經 Tailscale（tailscale serve 給的 https 網址）呼叫它：
  上傳一首歌＋TA 的參考音 → 分離人聲／伴奏 → 換成 TA 的聲音（Seed-VC 歌聲模型，或她自己的 RVC 模型）→ 混回伴奏 → 回傳 .m4a

API（除了 OPTIONS 之外，每個請求都要帶 Authorization: Bearer <配對碼>）
  GET    /health                  版本、顯示卡、模型是否就緒、排隊狀況
  POST   /jobs                    multipart：song（歌檔）、reference（TA 的參考音）、semitones（-12..12 或 auto）、
                                  mode（preview＝只做 30 秒｜full＝整首）、previewStart（秒，可省略）、
                                  engine（seedvc｜rvc）、rvcModel、title、steps（10..60）
  GET    /jobs                    這台電腦上的工作（摘要）
  GET    /jobs/{id}               進度
  GET    /jobs/{id}/result?part=mix|vocals|inst   做好的檔（AAC .m4a）
  DELETE /jobs/{id}               取消（還在做就停）並刪掉電腦上的檔
  DELETE /cache                   清掉分離好的暫存
只在這台電腦的瀏覽器能開（http://127.0.0.1:9011/）：配對頁（配對碼、QR、重設配對碼）

配對碼第一次啟動時產生，存在 %LOCALAPPDATA%\\WarmthStudio\\pairing.json（她的電腦上，不在倉庫裡）。
伺服器只聽 127.0.0.1；外面要連進來只能經過 tailscale serve（只有同一個 Tailscale 帳號的裝置連得到）。
一次只做一個工作，其他的排隊。工作檔放在系統暫存資料夾，做完、取消或過了保存時間就刪。

  python server.py                 啟動
  python server.py --reset-token   重設配對碼
  python server.py --prepare       下載模型並試跑一次（安裝程式最後會跑）
  python server.py --show-token    印出目前的配對碼
"""
import argparse
import collections
import contextlib
import hashlib
import hmac
import html
import os
import platform
import queue
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
import uuid

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402
from fastapi import FastAPI, HTTPException, Request  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response  # noqa: E402
from starlette.datastructures import UploadFile  # noqa: E402

import pipeline as P  # noqa: E402

VERSION = "1.0.0"
APP_ID = "warmth-studio"
SITE = "https://watermelon0307.github.io"
ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"  # 拿掉 0 O 1 I L，手機上好認
ORIGIN_RE = r"^(https://watermelon0307\.github\.io|https?://(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?)$"
STAGES = [("prepare", "準備"), ("separate", "分離人聲和伴奏"), ("convert", "換成 TA 的聲音"), ("mix", "混音")]
PARTS = {"mix": "mix.m4a", "vocals": "vocals.m4a", "inst": "inst.m4a"}

DEFAULTS = {
    "engine": "real",            # real｜fake（測試用）
    "port": 9011,
    "max_minutes": 10,           # 整首最長幾分鐘
    "preview_seconds": 30,
    "max_upload_mb": 200,
    "ref_seconds": 20,           # 參考音只用前幾秒（Seed-VC 最多看 25 秒；越短換得越快）
    "job_ttl_hours": 6,          # 做好的檔在電腦上最多留多久
    "queue_max": 5,
    "diffusion_steps": 40,       # Seed-VC 建議唱歌用 30–50
    "sep_model": "vocals_mel_band_roformer.ckpt",
    "low_vram": "auto",          # auto｜on｜off
    "stage_timeout_min": 60,
    "public_url": "",            # https://<電腦>.<tailnet>.ts.net（啟動程式會從 tailscale 讀）
}


# ---------------------------------------------------------------- 設定

def default_home():
    if os.name == "nt":
        return os.path.join(os.environ.get("LOCALAPPDATA") or os.path.expanduser("~"), "WarmthStudio")
    return os.path.join(os.path.expanduser("~"), ".warmth-studio")


def load_config(home=None, overrides=None):
    home = home or os.environ.get("STUDIO_HOME") or default_home()
    os.makedirs(home, exist_ok=True)
    cfg = dict(DEFAULTS)
    cfg.update(P.json_load(os.path.join(home, "studio.json"), {}) or {})
    env = {"STUDIO_ENGINE": "engine", "STUDIO_PUBLIC_URL": "public_url", "STUDIO_PORT": "port", "STUDIO_WORK": "work"}
    for k, v in env.items():
        if os.environ.get(k):
            cfg[v] = os.environ[k]
    cfg.update(overrides or {})
    cfg["home"] = home
    cfg["work"] = cfg.get("work") or os.path.join(tempfile.gettempdir(), "warmth-studio")
    cfg["port"] = int(cfg["port"])
    os.makedirs(cfg["work"], exist_ok=True)
    return cfg


# ---------------------------------------------------------------- 配對碼

def norm_token(t):
    return re.sub(r"[^A-Z0-9]", "", str(t or "").upper())


class Pairing:
    def __init__(self, home):
        self.path = os.path.join(home, "pairing.json")
        self.lock = threading.Lock()
        d = P.json_load(self.path, {}) or {}
        self.token = d.get("token") if norm_token(d.get("token")) and len(norm_token(d.get("token"))) == 12 else None
        if not self.token:
            self.reset()

    @staticmethod
    def make():
        s = "".join(secrets.choice(ALPHABET) for _ in range(12))
        return "%s-%s-%s" % (s[:4], s[4:8], s[8:])

    def reset(self):
        with self.lock:
            self.token = self.make()
            P.json_dump(self.path, {"token": self.token, "created": int(time.time())})
            try:
                os.chmod(self.path, 0o600)
            except Exception:
                pass
            return self.token

    def check(self, got):
        a, b = norm_token(got), norm_token(self.token)
        return bool(a) and hmac.compare_digest(a.encode(), b.encode())


# ---------------------------------------------------------------- 顯示卡

def gpu_info(cfg):
    if cfg.get("engine") == "fake":
        return cfg.get("fake_gpu")
    smi = shutil.which("nvidia-smi") or (r"C:\Windows\System32\nvidia-smi.exe" if os.name == "nt" else "")
    if not smi or not os.path.isfile(smi) and not shutil.which("nvidia-smi"):
        return None
    try:
        kw = {"creationflags": 0x08000000} if os.name == "nt" else {}
        out = subprocess.run([smi, "--query-gpu=name,memory.total,driver_version", "--format=csv,noheader,nounits"],
                             capture_output=True, text=True, timeout=10, **kw).stdout.strip().splitlines()
        head = subprocess.run([smi], capture_output=True, text=True, timeout=10, **kw).stdout
        if not out:
            return None
        name, mem, drv = [s.strip() for s in out[0].split(",")[:3]]
        m = re.search(r"CUDA Version:\s*([\d.]+)", head)
        return {"name": name, "vramMB": int(float(mem)), "driver": drv, "cuda": m.group(1) if m else ""}
    except Exception:
        return None


# ---------------------------------------------------------------- 工作

class Job:
    def __init__(self, jid, opts, jdir):
        self.id = jid
        self.dir = jdir
        self.created = time.time()
        self.state = "queued"
        self.stage = ""
        self.stages = {k: {"state": "wait", "start": None, "end": None} for k, _ in STAGES}
        self.done_bars = 0
        self.frac = None
        self.bars = None
        self.error = None
        self.finished = None
        self.outputs = {}
        self.seconds = None
        self.song_seconds = None
        self.semitones_used = None
        self.cancel = threading.Event()
        self.proc = None
        self.audio_sec = None
        self.opts = opts
        self.cached = False
        self.note = ""


class Studio:
    def __init__(self, cfg):
        self.cfg = cfg
        self.pair = Pairing(cfg["home"])
        self.jobs = collections.OrderedDict()
        self.q = queue.Queue()
        self.lock = threading.RLock()
        self.stop = threading.Event()
        self.fails = collections.deque()
        self.gpu = None
        self.stats = P.json_load(os.path.join(cfg["home"], "stats.json"), {}) or {}
        self.jobs_dir = os.path.join(cfg["work"], "jobs")
        self.cache_dir = os.path.join(cfg["work"], "cache")
        # 上次關掉時留下的工作檔：伺服器重開後已經沒人認得它們，直接清掉
        shutil.rmtree(self.jobs_dir, ignore_errors=True)
        os.makedirs(self.jobs_dir, exist_ok=True)
        os.makedirs(self.cache_dir, exist_ok=True)
        self.threads = []

    # -------------------------------------------------- 生命週期
    def start(self):
        t1 = threading.Thread(target=self._worker, name="studio-worker", daemon=True)
        t2 = threading.Thread(target=self._janitor, name="studio-janitor", daemon=True)
        t3 = threading.Thread(target=self._probe_gpu, name="studio-gpu", daemon=True)
        for t in (t1, t2, t3):
            t.start()
        self.threads = [t1, t2]

    def shutdown(self):
        self.stop.set()
        with self.lock:
            for j in self.jobs.values():
                j.cancel.set()
        for t in self.threads:
            t.join(3)

    def _probe_gpu(self):
        self.gpu = gpu_info(self.cfg)

    # -------------------------------------------------- 就緒狀態
    def engines(self):
        cfg = self.cfg
        rvc = P.list_rvc_models(cfg)
        if cfg.get("engine") == "fake":
            return {"separator": {"ready": True, "model": "fake"}, "seedvc": {"ready": True},
                    "rvc": {"ready": bool(rvc), "installed": True, "models": [m["name"] for m in rvc]}}
        ready = P.json_load(os.path.join(cfg["home"], "ready.json"), {}) or {}

        def ok_py(k):
            p = cfg.get(k) or ""
            return bool(p) and os.path.isfile(p)
        sep = {"ready": ok_py("python_sep") and bool((ready.get("separator") or {}).get("ok")),
               "model": (ready.get("separator") or {}).get("model") or cfg.get("sep_model")}
        if not sep["ready"]:
            sep["reason"] = "分離模型還沒裝好：請重新執行安裝程式。"
        svd = cfg.get("seedvc_dir") or ""
        svc = {"ready": ok_py("python_svc") and os.path.isfile(os.path.join(svd, "inference.py")) and bool((ready.get("seedvc") or {}).get("ok"))}
        if not svc["ready"]:
            svc["reason"] = "Seed-VC 還沒裝好：請重新執行安裝程式。"
        r = {"installed": ok_py("python_rvc") and bool((ready.get("rvc") or {}).get("ok")), "models": [m["name"] for m in rvc]}
        r["ready"] = r["installed"] and bool(rvc)
        return {"separator": sep, "seedvc": svc, "rvc": r}

    def low_vram(self):
        v = str(self.cfg.get("low_vram", "auto")).lower()
        if v in ("on", "true", "1"):
            return True
        if v in ("off", "false", "0"):
            return False
        g = self.gpu
        return bool(g and g.get("vramMB") and g["vramMB"] < 6500)

    def health(self):
        with self.lock:
            running = [j.id for j in self.jobs.values() if j.state == "running"]
            waiting = [j.id for j in self.jobs.values() if j.state == "queued"]
        eng = self.engines()
        return {
            "app": APP_ID, "version": VERSION, "engine": self.cfg.get("engine"),
            "ready": bool(eng["separator"]["ready"] and (eng["seedvc"]["ready"] or eng["rvc"]["ready"])),
            "gpu": self.gpu, "lowVram": self.low_vram(), "engines": eng,
            "queue": {"running": len(running), "waiting": len(waiting), "max": int(self.cfg["queue_max"])},
            "limits": {"maxSeconds": int(self.cfg["max_minutes"]) * 60, "previewSeconds": int(self.cfg["preview_seconds"]),
                       "maxUploadMB": int(self.cfg["max_upload_mb"]), "refSeconds": int(self.cfg["ref_seconds"])},
            "computer": platform.node(),
            "publicUrl": self.cfg.get("public_url") or "",
        }

    # -------------------------------------------------- 建立工作
    def submit(self, opts):
        with self.lock:
            waiting = sum(1 for j in self.jobs.values() if j.state in ("queued", "running"))
            if waiting >= int(self.cfg["queue_max"]) + 1:
                raise HTTPException(429, {"error": "queue_full", "msg": "電腦上排隊的工作太多了，等前面的做完再送。"})
            jid = uuid.uuid4().hex[:12]
            jdir = os.path.join(self.jobs_dir, jid)
            os.makedirs(jdir, exist_ok=True)
            j = Job(jid, opts, jdir)
            self.jobs[jid] = j
        return j

    def enqueue(self, j):
        self.q.put(j.id)

    def queue_pos(self, j):
        if j.state != "queued":
            return 0
        n = 0
        with self.lock:
            for x in self.jobs.values():
                if x.state == "queued":
                    n += 1
                if x.id == j.id:
                    return n
        return 0

    # -------------------------------------------------- 進度
    def view(self, j):
        now = time.time()
        stages = []
        for k, label in STAGES:
            s = j.stages[k]
            sec = None
            if s["start"]:
                sec = round((s["end"] or now) - s["start"], 1)
            stages.append({"key": k, "label": label, "state": s["state"], "sec": sec})
        st = j.stages.get(j.stage) if j.stage else None
        frac = None
        if j.state == "running" and j.stage == "convert" and j.bars:
            frac = min(0.99, (j.done_bars + (j.frac or 0)) / float(j.bars))
        elif j.state == "running" and j.frac is not None:
            frac = min(0.99, j.frac)
        return {
            "id": j.id, "state": j.state, "stage": j.stage, "stages": stages,
            "queuePos": self.queue_pos(j), "elapsed": round(((j.finished or now) - j.created), 1),
            "stageElapsed": round(now - st["start"], 1) if st and st["start"] and j.state == "running" else None,
            "stageProgress": None if frac is None else round(frac, 3),
            "eta": self.eta(j), "mode": j.opts["mode"], "semitones": j.opts["semitones"], "semitonesUsed": j.semitones_used,
            "engine": j.opts["engine"], "rvcModel": j.opts.get("rvc_model") or "", "title": j.opts.get("title") or "",
            "seconds": j.seconds, "songSeconds": j.song_seconds, "previewStart": j.opts.get("preview_start_used"),
            "cached": j.cached, "note": j.note,
            "error": j.error, "outputs": sorted(j.outputs.keys()), "createdAt": int(j.created * 1000),
        }

    def _rate_key(self, stage, j):
        return stage + ":" + (j.opts["engine"] if stage == "convert" else "x") + (":lv" if stage == "separate" and self.low_vram() else "")

    def eta(self, j):
        if j.state != "running" or not j.audio_sec:
            return None
        now = time.time()
        rem = 0.0
        started = False
        for k, _ in STAGES:
            s = j.stages[k]
            if s["state"] in ("done", "skip"):
                continue
            rate = self.stats.get(self._rate_key(k, j))
            if rate is None:
                if k in ("separate", "convert"):
                    return None
                rate = 0.05
            est = rate * j.audio_sec
            if s["state"] == "run" and s["start"]:
                est = max(est * 0.05, est - (now - s["start"]))
                started = True
            rem += est
        return round(rem) if started else None

    def _learn(self, j, stage, sec):
        if not j.audio_sec:
            return
        k = self._rate_key(stage, j)
        r = sec / max(1.0, j.audio_sec)
        old = self.stats.get(k)
        self.stats[k] = r if old is None else old * 0.6 + r * 0.4
        try:
            P.json_dump(os.path.join(self.cfg["home"], "stats.json"), self.stats)
        except Exception:
            pass

    # -------------------------------------------------- 取消／刪除
    def delete(self, j):
        j.cancel.set()
        p = j.proc
        if p is not None and p.poll() is None:
            P._kill(p)
        with self.lock:
            if j.state in ("queued", "running"):
                j.state = "cancelled"
                j.finished = time.time()
            self.jobs.pop(j.id, None)
        # 正在跑的那一步可能還握著檔案：等工作執行緒放手再刪
        for _ in range(50):
            shutil.rmtree(j.dir, ignore_errors=True)
            if not os.path.exists(j.dir):
                break
            time.sleep(0.1)

    def clear_cache(self):
        with self.lock:
            busy = any(j.state == "running" for j in self.jobs.values())
        if busy:
            return False
        shutil.rmtree(self.cache_dir, ignore_errors=True)
        os.makedirs(self.cache_dir, exist_ok=True)
        return True

    # -------------------------------------------------- 背景
    def _janitor(self):
        while not self.stop.wait(30):
            self.sweep()

    def sweep(self, now=None):
        now = now or time.time()
        ttl = float(self.cfg["job_ttl_hours"]) * 3600
        with self.lock:
            old = [j for j in self.jobs.values() if j.finished and now - j.finished > ttl]
        for j in old:
            self.delete(j)
        try:
            for name in os.listdir(self.cache_dir):
                d = os.path.join(self.cache_dir, name)
                if now - os.path.getmtime(d) > ttl:
                    shutil.rmtree(d, ignore_errors=True)
        except Exception:
            pass

    def _worker(self):
        while not self.stop.is_set():
            try:
                jid = self.q.get(timeout=0.5)
            except queue.Empty:
                continue
            with self.lock:
                j = self.jobs.get(jid)
                if not j or j.state != "queued":
                    continue
                j.state = "running"
            awake = _keep_awake(True)
            try:
                self.run(j)
            finally:
                if awake:
                    _keep_awake(False)

    # -------------------------------------------------- 一個工作的流程
    def _stage(self, j, key, state="run"):
        if j.cancel.is_set():
            raise P.Cancelled()
        now = time.time()
        if j.stage and j.stages[j.stage]["state"] == "run":
            j.stages[j.stage]["state"] = "done"
            j.stages[j.stage]["end"] = now
        j.stage = key
        j.frac = None
        j.bars = None
        j.done_bars = 0
        j.stages[key]["state"] = state
        j.stages[key]["start"] = now
        if state != "run":
            j.stages[key]["end"] = now

    def run(self, j):
        cfg, o, d = self.cfg, j.opts, j.dir
        timeout = int(cfg["stage_timeout_min"]) * 60

        def track(proc):
            j.proc = proc

        def prog(done, frac):
            j.done_bars, j.frac = done, frac

        try:
            if shutil.disk_usage(cfg["work"]).free < 2 * 1024 ** 3:
                raise P.StageError("disk", "電腦的硬碟空間不夠（剩不到 2 GB）。清一些空間再試。")
            # 1 準備：解碼、切試聽片段、參考音
            self._stage(j, "prepare")
            full = os.path.join(d, "full.wav")
            if o["mode"] == "full":
                j.song_seconds = round(P.decode_song(cfg, o["song_path"], full, int(cfg["max_minutes"]) * 60, j.cancel), 2)
            else:   # 試聽：再長的歌都只要其中 30 秒，最多看前 30 分鐘
                j.song_seconds = round(P.decode_song(cfg, o["song_path"], full, 1800, j.cancel, strict=False), 2)
            src = os.path.join(d, "src.wav")
            if o["mode"] == "preview":
                pv = float(cfg["preview_seconds"])
                start = o.get("preview_start")
                if start is None:
                    start = j.song_seconds * 0.4
                start = max(0.0, min(float(start), max(0.0, j.song_seconds - pv)))
                o["preview_start_used"] = round(start, 2)
                P.slice_wav(full, src, start, pv)
                os.remove(full)
            else:
                os.replace(full, src)
            info = sf.info(src)
            j.audio_sec = info.frames / float(info.samplerate)
            ref = os.path.join(d, "ref.wav")
            ref_sec = 0.0
            if o.get("ref_path"):
                ref_sec = P.decode_ref(cfg, o["ref_path"], ref, float(cfg["ref_seconds"]), j.cancel)
            for k in ("song_path", "ref_path"):        # 原檔用完就刪，電腦上不留她的歌
                if o.get(k):
                    try:
                        os.remove(o[k])
                    except OSError:
                        pass

            # 2 分離（同一首歌、同一段：用暫存）
            sep = os.path.join(d, "sep")
            ckey = "%s-%s-%s" % (o["sha"][:24], o["mode"], o.get("preview_start_used", "all"))
            cdir = os.path.join(self.cache_dir, re.sub(r"[^\w.\-]", "_", ckey))
            if os.path.isfile(os.path.join(cdir, "vocals.wav")) and os.path.isfile(os.path.join(cdir, "inst.wav")):
                self._stage(j, "separate", "skip")
                j.cached = True
                os.makedirs(sep, exist_ok=True)
                for f in ("vocals.wav", "inst.wav"):
                    shutil.copyfile(os.path.join(cdir, f), os.path.join(sep, f))
                os.utime(cdir, None)
            else:
                self._stage(j, "separate")
                t0 = time.time()
                self._separate(j, src, sep, timeout, track, prog)
                self._learn(j, "separate", time.time() - t0)
                os.makedirs(cdir, exist_ok=True)
                for f in ("vocals.wav", "inst.wav"):
                    shutil.copyfile(os.path.join(sep, f), os.path.join(cdir, f))
            vocals, inst = os.path.join(sep, "vocals.wav"), os.path.join(sep, "inst.wav")

            # 3 換聲
            self._stage(j, "convert")
            semi = o["semitones"]
            if semi == "auto":
                vx, vsr = sf.read(vocals, dtype="float32", always_2d=True)
                src_hz = P.median_pitch(vx, vsr)
                del vx
                ref_hz = 0.0
                if ref_sec:
                    rx, rsr = sf.read(ref, dtype="float32", always_2d=True)
                    ref_hz = P.median_pitch(rx, rsr)
                semi = P.auto_semitones(src_hz, ref_hz)
                j.note = "原唱約 %d Hz、TA 的參考音約 %d Hz" % (round(src_hz), round(ref_hz))
            j.semitones_used = int(semi)
            conv_dir = os.path.join(d, "conv")
            os.makedirs(conv_dir, exist_ok=True)
            env = P.engine_env(cfg)
            t0 = time.time()
            if o["engine"] == "rvc":
                model = next((m for m in P.list_rvc_models(cfg) if m["name"] == o.get("rvc_model")), None)
                if not model:
                    raise P.StageError("rvc_missing", "電腦上找不到這個 RVC 模型（%s）。" % (o.get("rvc_model") or ""))
                cmd, cwd = P.rvc_cmd(cfg, vocals, conv_dir, semi, model)
            else:
                cmd, cwd = P.seedvc_cmd(cfg, vocals, ref, conv_dir, semi, o["steps"])
                j.bars = P.seedvc_chunks(j.audio_sec, ref_sec) if cfg.get("engine") != "fake" else None
            P.run_engine(cmd, cwd=cwd, env=env, cancel=j.cancel, on_progress=prog, timeout=timeout, on_proc=track)
            j.proc = None
            self._learn(j, "convert", time.time() - t0)
            out = P.find_wav(conv_dir)
            if not out:
                raise P.StageError("engine_failed", "換聲做完了，卻沒有輸出檔。")
            conv = os.path.join(d, "conv44.wav")
            P.to_mono44(cfg, out, conv, j.cancel)

            # 4 混音、輸出
            self._stage(j, "mix")
            if semi % 12 != 0:
                shifted = os.path.join(d, "inst_shift.wav")
                P.shift_inst(cfg, inst, shifted, semi, j.cancel)
                inst = shifted
            mixed = os.path.join(d, "mix.wav")
            r = P.mix(conv, vocals, inst, mixed, float(o.get("vocal_db") or 0))
            vfinal = os.path.join(d, "vocals_final.wav")
            P.write_vocal(conv, vfinal, r["vocalGain"])
            P.encode_m4a(cfg, mixed, os.path.join(d, PARTS["mix"]), 192, False, j.cancel)
            P.encode_m4a(cfg, vfinal, os.path.join(d, PARTS["vocals"]), 128, True, j.cancel)
            P.encode_m4a(cfg, inst, os.path.join(d, PARTS["inst"]), 160, False, j.cancel)
            j.seconds = round(r["seconds"], 2)
            # 中間檔全部刪掉，只留三個 .m4a
            for name in os.listdir(d):
                p = os.path.join(d, name)
                if name not in PARTS.values():
                    shutil.rmtree(p, ignore_errors=True) if os.path.isdir(p) else _rm(p)
            with self.lock:
                j.outputs = {k: os.path.join(d, v) for k, v in PARTS.items()}
                j.stages["mix"]["state"] = "done"
                j.stages["mix"]["end"] = time.time()
                j.state = "done"
                j.finished = time.time()
        except P.Cancelled:
            with self.lock:
                j.state = "cancelled"
                j.finished = time.time()
            shutil.rmtree(d, ignore_errors=True)
        except P.StageError as e:
            self._fail(j, e.code, e.msg, e.detail)
        except MemoryError:
            self._fail(j, "ram", "電腦的記憶體不夠，這首歌太長了。先試聽 30 秒，或關掉其他程式。")
        except OSError as e:
            if getattr(e, "errno", None) == 28:
                self._fail(j, "disk", "電腦的硬碟空間不夠了。")
            else:
                self._fail(j, "internal", "電腦這邊出了問題。", repr(e))
        except Exception as e:  # 不讓一個工作的意外把整台錄音室弄倒
            self._fail(j, "internal", "電腦這邊出了問題。", repr(e))
        finally:
            j.proc = None

    def _separate(self, j, src, sep, timeout, track, prog):
        cfg = self.cfg
        lv = self.low_vram()
        env = P.engine_env(cfg)
        cmd, cwd = P.separate_cmd(cfg, src, sep, lv)
        try:
            P.run_engine(cmd, cwd=cwd, env=env, cancel=j.cancel, on_progress=prog, timeout=timeout, on_proc=track)
        except P.StageError as e:
            if e.code != "vram" or lv:
                raise
            # 顯示卡記憶體不夠：自動改用省記憶體的方式再做一次
            j.note = "顯示卡記憶體不夠，改用省記憶體的方式分離（比較慢）"
            shutil.rmtree(sep, ignore_errors=True)
            cmd, cwd = P.separate_cmd(cfg, src, sep, True)
            P.run_engine(cmd, cwd=cwd, env=env, cancel=j.cancel, on_progress=prog, timeout=timeout, on_proc=track)
        j.proc = None
        for f in ("vocals.wav", "inst.wav"):
            if not os.path.isfile(os.path.join(sep, f)):
                raise P.StageError("engine_failed", "分離做完了，卻找不到人聲或伴奏的檔案。")

    def _fail(self, j, code, msg, detail=""):
        # 先記到電腦上（給她或 Claude 查原因），再刪檔、改狀態：網頁看到「失敗」時紀錄已經寫好
        try:
            with open(os.path.join(self.cfg["home"], "last-error.txt"), "w", encoding="utf-8") as f:
                f.write("%s %s\n%s\n%s\n" % (time.strftime("%Y-%m-%d %H:%M:%S"), code, msg, detail or ""))
        except Exception:
            pass
        # 失敗的工作也不留她的歌
        for name in os.listdir(j.dir) if os.path.isdir(j.dir) else []:
            p = os.path.join(j.dir, name)
            shutil.rmtree(p, ignore_errors=True) if os.path.isdir(p) else _rm(p)
        with self.lock:
            if j.stage and j.stages[j.stage]["state"] == "run":
                j.stages[j.stage]["state"] = "fail"
                j.stages[j.stage]["end"] = time.time()
            j.error = {"code": code, "msg": msg, "detail": str(detail or "")[-600:]}
            j.finished = time.time()
            j.state = "failed"


def _rm(p):
    try:
        os.remove(p)
    except OSError:
        pass


def _keep_awake(on):
    """做工作的時候不讓 Windows 睡著（只影響這個執行緒；做完就放開）。"""
    if os.name != "nt":
        return False
    try:
        import ctypes
        ES_CONTINUOUS, ES_SYSTEM_REQUIRED = 0x80000000, 0x00000001
        ctypes.windll.kernel32.SetThreadExecutionState(ES_CONTINUOUS | (ES_SYSTEM_REQUIRED if on else 0))
        return True
    except Exception:
        return False


# ---------------------------------------------------------------- HTTP

def err(status, code, msg, **extra):
    body = {"error": code, "msg": msg, "app": APP_ID}
    body.update(extra)
    return JSONResponse(body, status_code=status, headers={"Cache-Control": "no-store"})


def is_local(req):
    """只有這台電腦自己的瀏覽器：來源是本機、沒有經過 tailscale serve 之類的轉送。"""
    host = (req.client.host if req.client else "") or ""
    if host not in ("127.0.0.1", "::1"):
        return False
    for h in ("x-forwarded-for", "x-forwarded-host", "forwarded", "tailscale-user-login", "tailscale-user-name"):
        if req.headers.get(h):
            return False
    hn = (req.headers.get("host") or "").rsplit(":", 1)[0].strip("[]").lower()
    return hn in ("127.0.0.1", "localhost", "::1")


def create_app(cfg=None, studio=None):
    cfg = cfg or load_config()
    st = studio or Studio(cfg)
    @contextlib.asynccontextmanager
    async def lifespan(_app):
        st.start()
        try:
            yield
        finally:
            st.shutdown()

    app = FastAPI(title="餘溫錄音室", version=VERSION, docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
    app.state.studio = st

    @app.exception_handler(HTTPException)
    async def _http(req, exc):
        d = exc.detail
        if isinstance(d, dict):
            return err(exc.status_code, d.get("error", "error"), d.get("msg", ""))
        return err(exc.status_code, "error", str(d))

    max_body = int(cfg["max_upload_mb"]) * 1024 * 1024 + 2 * 1024 * 1024

    @app.middleware("http")
    async def guard(req: Request, call_next):
        path = req.url.path
        if req.method == "OPTIONS":
            return await call_next(req)
        if path in ("/", "/pair", "/pair/qr.svg", "/pair/reset", "/pair/clear", "/favicon.ico"):
            if not is_local(req):
                return err(404, "not_found", "這一頁只能在錄音室這台電腦上打開。")
            return await call_next(req)
        # 其他全部要配對碼
        now = time.time()
        while st.fails and now - st.fails[0] > 60:
            st.fails.popleft()
        if len(st.fails) > 30:
            return err(429, "slow_down", "配對碼錯太多次了，等一分鐘再試。")
        auth = req.headers.get("authorization") or ""
        m = re.match(r"^Bearer\s+(.+)$", auth, re.I)
        if not m or not st.pair.check(m.group(1)):
            st.fails.append(now)
            return err(401, "token", "配對碼不對：請在電腦的錄音室視窗看一下現在的配對碼。")
        if req.method == "POST" and path == "/jobs":
            try:
                n = int(req.headers.get("content-length") or 0)
            except ValueError:
                n = 0
            if n > max_body:
                return err(413, "too_big", "檔案太大了（超過 %d MB）。" % int(cfg["max_upload_mb"]))
        return await call_next(req)

    app.add_middleware(CORSMiddleware, allow_origin_regex=ORIGIN_RE, allow_credentials=False,
                       allow_methods=["GET", "POST", "DELETE", "OPTIONS"], allow_headers=["authorization", "content-type"],
                       expose_headers=["content-length", "x-studio-seconds"], max_age=600)

    # （要包在 CORS 外面：預檢由 CORS 直接回，裡面的中介層看不到）經 https 網站呼叫 Tailscale 位址：Chrome 的私人網路存取預檢要多回一個標頭（Safari 不管這個）
    @app.middleware("http")
    async def pna(req: Request, call_next):
        resp = await call_next(req)
        if req.method == "OPTIONS" and req.headers.get("access-control-request-private-network") == "true":
            resp.headers["Access-Control-Allow-Private-Network"] = "true"
        return resp


    def job_or_404(jid):
        with st.lock:
            j = st.jobs.get(jid)
        if not j:
            raise HTTPException(404, {"error": "no_job", "msg": "電腦上找不到這個工作（可能已經刪掉，或錄音室重新開過）。"})
        return j

    @app.get("/health")
    def health():
        return JSONResponse(st.health(), headers={"Cache-Control": "no-store"})

    @app.post("/jobs")
    async def create_job(req: Request):
        try:
            form = await req.form(max_files=3, max_fields=20)
        except Exception:
            return err(400, "bad_form", "上傳的資料讀不出來，請再送一次。")
        song = form.get("song")
        ref = form.get("reference")
        if not isinstance(song, UploadFile):
            return err(400, "no_song", "沒有收到歌檔。")
        mode = str(form.get("mode") or "preview")
        if mode not in ("preview", "full"):
            return err(400, "bad_mode", "mode 只能是 preview 或 full。")
        engine = str(form.get("engine") or "seedvc")
        if engine not in ("seedvc", "rvc"):
            return err(400, "bad_engine", "engine 只能是 seedvc 或 rvc。")
        semi = str(form.get("semitones") or "0").strip()
        if semi != "auto":
            if not re.match(r"^[+-]?\d{1,2}$", semi) or not -12 <= int(semi) <= 12:
                return err(400, "bad_semitones", "移調只能是 -12 到 12 的整數，或 auto。")
            semi = int(semi)
        try:
            steps = int(form.get("steps") or cfg["diffusion_steps"])
        except ValueError:
            steps = int(cfg["diffusion_steps"])
        steps = max(10, min(60, steps))
        pstart = form.get("previewStart")
        try:
            pstart = None if pstart in (None, "") else max(0.0, float(pstart))
        except ValueError:
            pstart = None
        try:
            vdb = max(-12.0, min(12.0, float(form.get("vocalDb") or 0)))
        except ValueError:
            vdb = 0.0
        eng = st.engines()
        if engine == "seedvc":
            if not isinstance(ref, UploadFile):
                return err(400, "no_ref", "換成 TA 的聲音需要一段 TA 的參考音。")
            if not eng["seedvc"]["ready"]:
                return err(503, "not_ready", eng["seedvc"].get("reason") or "Seed-VC 還沒裝好。")
        else:
            names = eng["rvc"]["models"]
            if not eng["rvc"]["installed"]:
                return err(503, "not_ready", "這台電腦沒有裝 RVC：安裝時要加 -WithRVC。")
            if str(form.get("rvcModel") or "") not in names:
                return err(400, "rvc_missing", "電腦上找不到這個 RVC 模型。")
        if not eng["separator"]["ready"]:
            return err(503, "not_ready", eng["separator"].get("reason") or "分離模型還沒裝好。")
        opts = {"mode": mode, "engine": engine, "semitones": semi, "steps": steps, "preview_start": pstart,
                "rvc_model": str(form.get("rvcModel") or ""), "title": str(form.get("title") or "")[:80], "vocal_db": vdb}
        j = st.submit(opts)
        try:
            h = hashlib.sha256()
            ext = os.path.splitext(song.filename or "")[1].lower()[:6] or ".bin"
            ext = ext if re.match(r"^\.[a-z0-9]{1,5}$", ext) else ".bin"
            opts["song_path"] = os.path.join(j.dir, "song_in" + ext)
            size = await _save(song, opts["song_path"], h, int(cfg["max_upload_mb"]))
            if size == 0:
                raise HTTPException(400, {"error": "no_song", "msg": "歌檔是空的。"})
            opts["sha"] = h.hexdigest()
            if isinstance(ref, UploadFile):
                opts["ref_path"] = os.path.join(j.dir, "ref_in.bin")
                await _save(ref, opts["ref_path"], None, 20)
        except HTTPException as e:
            st.delete(j)
            d = e.detail if isinstance(e.detail, dict) else {"error": "error", "msg": str(e.detail)}
            return err(e.status_code, d.get("error"), d.get("msg"))
        except OSError:
            st.delete(j)
            return err(507, "disk", "電腦的硬碟空間不夠，存不下這個檔案。")
        st.enqueue(j)
        return JSONResponse(st.view(j), status_code=202, headers={"Cache-Control": "no-store"})

    @app.get("/jobs")
    def list_jobs():
        with st.lock:
            js = list(st.jobs.values())
        return JSONResponse({"jobs": [st.view(j) for j in js]}, headers={"Cache-Control": "no-store"})

    @app.get("/jobs/{jid}")
    def get_job(jid: str):
        return JSONResponse(st.view(job_or_404(jid)), headers={"Cache-Control": "no-store"})

    @app.get("/jobs/{jid}/result")
    def result(jid: str, part: str = "mix"):
        j = job_or_404(jid)
        if part not in PARTS:
            return err(400, "bad_part", "part 只能是 mix、vocals 或 inst。")
        if j.state != "done" or part not in j.outputs or not os.path.isfile(j.outputs[part]):
            return err(409, "not_done", "這個工作還沒做好。")
        return FileResponse(j.outputs[part], media_type="audio/mp4", filename=None,
                            headers={"Cache-Control": "no-store", "X-Studio-Seconds": str(j.seconds or "")})

    @app.delete("/jobs/{jid}")
    def delete_job(jid: str):
        j = job_or_404(jid)
        was = j.state
        st.delete(j)
        return JSONResponse({"deleted": True, "was": was}, headers={"Cache-Control": "no-store"})

    @app.delete("/cache")
    def delete_cache():
        if not st.clear_cache():
            return err(409, "busy", "正在做工作，做完再清。")
        return {"cleared": True}

    # ---------------- 只在這台電腦看得到的配對頁
    @app.get("/", response_class=HTMLResponse)
    @app.get("/pair", response_class=HTMLResponse)
    def pair_page():
        return HTMLResponse(pair_html(st), headers={"Cache-Control": "no-store", "X-Frame-Options": "DENY",
                                                    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; script-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'"})

    @app.get("/pair/qr.svg")
    def pair_qr():
        svg = qr_svg(deep_link(st))
        if not svg:
            return Response(status_code=404)
        return Response(svg, media_type="image/svg+xml", headers={"Cache-Control": "no-store"})

    @app.post("/pair/reset")
    def pair_reset(req: Request):
        if req.headers.get("x-studio-local") != "1":
            return err(403, "forbidden", "只能從配對頁重設。")
        st.pair.reset()
        return {"token": st.pair.token}

    @app.post("/pair/clear")
    def pair_clear(req: Request):
        if req.headers.get("x-studio-local") != "1":
            return err(403, "forbidden", "只能從配對頁清除。")
        with st.lock:
            done = [j for j in st.jobs.values() if j.state not in ("queued", "running")]
        for j in done:
            st.delete(j)
        return {"jobs": len(done), "cache": st.clear_cache()}

    @app.get("/favicon.ico")
    def favicon():
        return Response(status_code=204)

    return app


async def _save(up, path, hasher, max_mb):
    size = 0
    lim = max_mb * 1024 * 1024
    with open(path, "wb") as f:
        while True:
            chunk = await up.read(1024 * 1024)
            if not chunk:
                break
            size += len(chunk)
            if size > lim:
                raise HTTPException(413, {"error": "too_big", "msg": "檔案太大了（超過 %d MB）。" % max_mb})
            if hasher is not None:
                hasher.update(chunk)
            f.write(chunk)
    return size


# ---------------------------------------------------------------- 配對頁

def deep_link(st):
    url = (st.cfg.get("public_url") or "").rstrip("/")
    if not url:
        return ""
    q = urllib.parse.urlencode({"u": url, "t": st.pair.token})
    return SITE + "/#pcstudio?" + q


def qr_svg(data):
    if not data:
        return ""
    try:
        import qrcode
        import qrcode.image.svg
        img = qrcode.make(data, image_factory=qrcode.image.svg.SvgPathImage, box_size=8, border=2)
        s = img.to_string()
        return s.decode("utf-8") if isinstance(s, bytes) else s
    except Exception:
        return ""


def pair_html(st):
    h = st.health()
    tok = st.pair.token
    url = st.cfg.get("public_url") or ""
    e = h["engines"]
    g = h["gpu"]
    gl = "%s（%.1f GB）" % (g["name"], g["vramMB"] / 1024.0) if g else "沒有偵測到 NVIDIA 顯示卡"

    def dot(ok):
        return '<i class="d %s"></i>' % ("on" if ok else "off")
    rows = [
        (dot(bool(g)), "顯示卡", html.escape(gl)),
        (dot(e["separator"]["ready"]), "分離人聲", "已就緒" if e["separator"]["ready"] else html.escape(e["separator"].get("reason", ""))),
        (dot(e["seedvc"]["ready"]), "Seed-VC 換聲", "已就緒" if e["seedvc"]["ready"] else html.escape(e["seedvc"].get("reason", ""))),
        (dot(e["rvc"]["ready"]), "RVC 模型", ("、".join(html.escape(x) for x in e["rvc"]["models"]) or "沒有") if e["rvc"]["installed"] else "沒有安裝（選用）"),
    ]
    qr = qr_svg(deep_link(st))
    return PAIR_TEMPLATE.format(
        token=html.escape(tok), url=html.escape(url) if url else "還沒有 https 網址：請照說明開啟 Tailscale 的 HTTPS，再重新啟動錄音室",
        urlcls="" if url else "warn", qr=qr or '<p class="noqr">有了 Tailscale 的 https 網址才會出現 QR 碼。</p>',
        rows="".join('<li>%s<b>%s</b><span>%s</span></li>' % r for r in rows), version=VERSION)


PAIR_TEMPLATE = """<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark">
<title>餘溫錄音室 · 配對</title><style>
:root{{--bg:#090E19;--ink:#E8EDF6;--sub:#9AAAC3;--glow:#AEC8F5;--gold:#CDB58A;--line:rgba(174,200,245,.14)}}
*{{box-sizing:border-box}}body{{margin:0;min-height:100vh;background:radial-gradient(80% 60% at 80% 0%,rgba(120,140,220,.16),transparent 60%),var(--bg);color:var(--ink);
font:400 15px/1.7 -apple-system,"Segoe UI","Microsoft JhengHei","PingFang TC",sans-serif;display:grid;place-items:center;padding:32px 20px}}
main{{width:min(860px,100%);display:grid;grid-template-columns:1fr 300px;gap:40px;align-items:start}}
@media (max-width:760px){{main{{grid-template-columns:1fr}}}}
h1{{font:500 30px/1.2 "Noto Serif TC","Microsoft JhengHei",serif;letter-spacing:.18em;margin:0 0 6px}}
.sub{{color:var(--sub);margin:0 0 28px}}
.lab{{font-size:12px;letter-spacing:.24em;color:var(--sub);margin:22px 0 8px}}
.tok{{font:500 44px/1.1 Consolas,"JetBrains Mono",monospace;letter-spacing:.12em;color:#fff;font-variant-numeric:tabular-nums;
padding:18px 22px;border-radius:18px;background:rgba(19,27,43,.7);box-shadow:inset 0 0 0 1px var(--line),inset 0 1px 0 rgba(255,255,255,.06)}}
.url{{font:15px/1.5 Consolas,monospace;word-break:break-all;color:var(--glow)}}.url.warn{{color:var(--gold);font-family:inherit}}
ul{{list-style:none;margin:0;padding:0}}li{{display:grid;grid-template-columns:14px 110px 1fr;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid var(--line);font-size:14px}}
li span{{color:var(--sub)}}.d{{width:9px;height:9px;border-radius:50%;display:block}}.d.on{{background:#8FE3B5;box-shadow:0 0 10px #8FE3B5}}.d.off{{background:#6F7E98}}
.qr{{background:#F2F5FB;border-radius:22px;padding:14px;box-shadow:0 30px 60px -30px #000}}.qr svg{{width:100%;height:auto;display:block}}
.noqr{{color:#334;margin:40px 10px;text-align:center}}.cap{{color:var(--sub);font-size:13px;margin-top:12px}}
button{{font:inherit;color:var(--ink);background:rgba(255,255,255,.06);border:0;border-radius:22px;min-height:44px;padding:0 18px;margin:18px 10px 0 0;
box-shadow:inset 0 0 0 1px var(--line);cursor:pointer}}button:focus-visible{{outline:2px solid var(--glow);outline-offset:2px}}
ol{{margin:6px 0 0;padding-left:20px;color:var(--sub)}}#msg{{min-height:24px;color:var(--gold);margin-top:10px}}
@media (prefers-reduced-motion:reduce){{*{{transition:none!important}}}}
</style></head><body><main><section>
<h1>餘溫錄音室</h1><p class="sub">這個視窗開著，iPhone 上的餘溫就能把歌送來這台電腦換成 TA 的聲音。</p>
<div class="lab">配對碼</div><div class="tok" id="tok">{token}</div>
<div class="lab">錄音室網址</div><div class="url {urlcls}">{url}</div>
<div class="lab">在 iPhone 上</div><ol><li>打開 Tailscale App，確認是「Connected」。</li><li>用相機掃右邊的 QR 碼；或在餘溫「家裡的錄音室」輸入上面的網址和配對碼。</li></ol>
<div class="lab">這台電腦</div><ul>{rows}</ul>
<button type="button" id="reset">重設配對碼</button><button type="button" id="clear">清掉電腦上的暫存</button>
<div id="msg" role="status" aria-live="polite"></div>
</section><aside><div class="qr">{qr}</div><p class="cap">掃這個 QR 碼會打開餘溫並自動填好配對資料。<br>QR 碼裡有配對碼，不要拍給別人。</p>
<p class="cap">版本 {version}</p></aside></main>
<script>
const msg=document.getElementById('msg');
async function post(p){{const r=await fetch(p,{{method:'POST',headers:{{'X-Studio-Local':'1'}}}});return r.ok?r.json():null}}
document.getElementById('reset').onclick=async()=>{{if(!confirm('重設之後，iPhone 要重新輸入新的配對碼。確定重設？'))return;const j=await post('/pair/reset');if(j){{location.reload()}}else msg.textContent='沒有重設成功。'}};
document.getElementById('clear').onclick=async()=>{{const j=await post('/pair/clear');msg.textContent=j?('已清掉 '+j.jobs+' 個做好的工作'+(j.cache?'和分離暫存。':'（正在做工作，暫存先留著）。')):'沒有清成功。'}};
</script></body></html>"""


# ---------------------------------------------------------------- 安裝後試跑

def prepare(cfg):
    """下載模型並各試跑一次，結果寫進 ready.json（/health 用它判斷就緒）。"""
    home = cfg["home"]
    ready = P.json_load(os.path.join(home, "ready.json"), {}) or {}
    tmp = tempfile.mkdtemp(prefix="warmth-prepare-")
    ok_all = True
    try:
        # 4 秒的測試音：220 Hz 上下滑的「人聲」＋ 3 秒的「參考音」
        t = np.arange(int(P.SR * 4)) / P.SR
        voice = 0.3 * np.sin(2 * np.pi * (220 + 40 * np.sin(2 * np.pi * 0.5 * t)) * t)
        song = np.stack([voice + 0.05 * np.sin(2 * np.pi * 80 * t)] * 2, axis=1).astype(np.float32)
        sf.write(os.path.join(tmp, "song.wav"), song, P.SR)
        r = np.arange(int(P.SR * 5)) / P.SR
        sf.write(os.path.join(tmp, "ref.wav"), (0.3 * np.sin(2 * np.pi * 140 * r) * (1 + 0.3 * np.sin(2 * np.pi * 3 * r))).astype(np.float32), P.SR)
        env = P.engine_env(cfg)

        print("\n[1/3] 分離模型：下載並試跑……", flush=True)
        try:
            model = cfg.get("sep_model") or "vocals_mel_band_roformer.ckpt"
            cmd = [P.engine_python(cfg, "python_sep"), os.path.join(HERE, "engines", "separate.py"), "--download-only",
                   "--model", model, "--models-dir", os.path.join(home, "models", "separator")]
            P.run_engine(cmd, env=env, timeout=3600)
            cmd, _ = P.separate_cmd(cfg, os.path.join(tmp, "song.wav"), os.path.join(tmp, "sep"))
            P.run_engine(cmd, env=env, timeout=1800)
            ready["separator"] = {"ok": True, "model": model, "at": int(time.time())}
            print("      好了。", flush=True)
        except Exception as e:
            ok_all = False
            ready["separator"] = {"ok": False, "error": str(e)[:300]}
            print("      失敗：%s\n%s" % (e, getattr(e, "detail", "")), flush=True)

        print("\n[2/3] Seed-VC 歌聲模型：下載並試跑（第一次會下載幾 GB，請耐心等）……", flush=True)
        try:
            vin = os.path.join(tmp, "sep", "vocals.wav")
            if not os.path.isfile(vin):
                vin = os.path.join(tmp, "song.wav")
            cmd, cwd = P.seedvc_cmd(cfg, vin, os.path.join(tmp, "ref.wav"), os.path.join(tmp, "vc"), 0, 10)
            t0 = time.time()
            P.run_engine(cmd, cwd=cwd, env=env, timeout=7200)
            if not P.find_wav(os.path.join(tmp, "vc")):
                raise RuntimeError("沒有輸出檔")
            ready["seedvc"] = {"ok": True, "at": int(time.time()), "seconds": round(time.time() - t0, 1)}
            print("      好了。", flush=True)
        except Exception as e:
            ok_all = False
            ready["seedvc"] = {"ok": False, "error": str(e)[:300]}
            print("      失敗：%s\n%s" % (e, getattr(e, "detail", "")), flush=True)

        print("\n[3/3] RVC（選用）……", flush=True)
        py = cfg.get("python_rvc") or ""
        if py and os.path.isfile(py):
            try:
                kw = {"creationflags": 0x08000000} if os.name == "nt" else {}
                subprocess.run([py, "-c", "import infer_rvc_python, soundfile"], check=True, timeout=600, env=dict(os.environ, **env), **kw)
                ready["rvc"] = {"ok": True, "at": int(time.time())}
                print("      好了。", flush=True)
            except Exception as e:
                ready["rvc"] = {"ok": False, "error": str(e)[:300]}
                print("      RVC 裝不起來（不影響 Seed-VC）：%s" % e, flush=True)
        else:
            ready.pop("rvc", None)
            print("      沒有安裝（要用 RVC 的話，安裝時加 -WithRVC）。", flush=True)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
        P.json_dump(os.path.join(home, "ready.json"), ready)
    return ok_all


def banner(cfg, st):
    url = cfg.get("public_url") or "（還沒有 Tailscale 的 https 網址）"
    line = "─" * 46
    print("\n" + line)
    print("  餘溫錄音室 %s 已啟動" % VERSION)
    print(line)
    print("  配對碼　　 %s" % st.pair.token)
    print("  錄音室網址 %s" % url)
    print("  配對頁　　 http://127.0.0.1:%d/" % cfg["port"])
    print(line)
    print("  這個視窗開著，iPhone 才連得到。要停止就關掉這個視窗。\n", flush=True)


def main():
    ap = argparse.ArgumentParser(description="餘溫錄音室")
    ap.add_argument("--reset-token", action="store_true", help="重設配對碼")
    ap.add_argument("--show-token", action="store_true", help="印出目前的配對碼")
    ap.add_argument("--prepare", action="store_true", help="下載模型並試跑一次")
    ap.add_argument("--port", type=int, default=0)
    ap.add_argument("--home", default="")
    a = ap.parse_args()
    over = {"port": a.port} if a.port else {}
    cfg = load_config(a.home or None, over)
    if a.reset_token:
        tok = Pairing(cfg["home"]).reset()
        print("新的配對碼：%s（iPhone 上要重新輸入）" % tok)
        return 0
    if a.show_token:
        print(Pairing(cfg["home"]).token)
        return 0
    if a.prepare:
        return 0 if prepare(cfg) else 2
    import uvicorn
    st = Studio(cfg)
    app = create_app(cfg, st)
    banner(cfg, st)
    uvicorn.run(app, host="127.0.0.1", port=cfg["port"], log_level="warning", access_log=False)
    return 0


if __name__ == "__main__":
    sys.exit(main())
