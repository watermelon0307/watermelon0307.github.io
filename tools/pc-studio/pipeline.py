"""
餘溫 WARMTH · 家裡電腦錄音室 — 處理流程

一首歌的路：
  解碼（ffmpeg → 44.1 kHz 立體聲 WAV；試聽只切 30 秒）
  → 分離人聲與伴奏（audio-separator 的 RoFormer 模型；子程序）
  → 換聲（Seed-VC 44.1 kHz 歌聲模型，零樣本，用 TA 的參考音；或 RVC 模型檔；子程序）
  → 混音（numpy：換好的人聲音量對齊原本的人聲，疊回伴奏；非八度移調時伴奏一起移）
  → 輸出 AAC（.m4a，iPhone 直接播）

分離和換聲都在「子程序」裡跑：
  - 每一步做完 GPU 記憶體就整個放掉（顯示卡記憶體小的電腦也撐得住）；
  - 取消＝直接結束那個程式；
  - 第三方程式（Seed-VC 是 GPL-3.0）只在她的電腦上、以獨立程式執行，不搬進這個倉庫。

這個檔只用標準函式庫、numpy、soundfile。
"""
import json
import math
import os
import re
import shutil
import subprocess
import sys
import threading
import time

import numpy as np
import soundfile as sf

SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))
IS_WIN = os.name == "nt"


class StageError(Exception):
    """一個步驟失敗。code 給網頁分辨原因，msg 是給人看的白話。"""

    def __init__(self, code, msg, detail=""):
        super().__init__(msg)
        self.code = code
        self.msg = msg
        self.detail = detail


class Cancelled(Exception):
    pass


# ---------------------------------------------------------------- ffmpeg

def ffmpeg_bin(cfg):
    p = cfg.get("ffmpeg") or ""
    if p and os.path.isfile(p):
        return p
    return shutil.which("ffmpeg") or "ffmpeg"


def _popen_kw():
    kw = {}
    if IS_WIN:
        kw["creationflags"] = 0x08000000  # CREATE_NO_WINDOW：不要多跳一個黑色視窗
    return kw


def run_ffmpeg(cfg, args, cancel=None, timeout=900):
    cmd = [ffmpeg_bin(cfg), "-hide_banner", "-nostdin", "-y", "-loglevel", "error"] + args
    try:
        proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, **_popen_kw())
    except FileNotFoundError:
        raise StageError("engine_missing", "找不到 ffmpeg：請重新執行安裝程式。")
    err = []

    def pump():
        for line in iter(proc.stderr.readline, b""):
            err.append(line.decode("utf-8", "replace").rstrip())
            del err[:-20]

    t = threading.Thread(target=pump, daemon=True)
    t.start()
    start = time.time()
    while proc.poll() is None:
        if cancel is not None and cancel.is_set():
            _kill(proc)
            raise Cancelled()
        if time.time() - start > timeout:
            _kill(proc)
            raise StageError("timeout", "ffmpeg 處理太久，停下來了。")
        time.sleep(0.05)
    t.join(1)
    if proc.returncode != 0:
        raise StageError("decode", "這個檔案讀不出來（可能有版權保護，或格式不支援）。", "\n".join(err[-5:]))


def decode_song(cfg, src, dst, max_seconds, cancel=None, strict=True):
    """解碼成 44.1 kHz 立體聲 16-bit WAV。strict（整首）時超過 max_seconds 就報 too_long（多解一秒用來判斷）；
    不 strict（試聽）時只解前 max_seconds 秒。回傳秒數。"""
    run_ffmpeg(cfg, ["-i", src, "-vn", "-map", "0:a:0", "-ac", "2", "-ar", str(SR), "-t", str(max_seconds + (1 if strict else 0)),
                     "-c:a", "pcm_s16le", dst], cancel)
    info = sf.info(dst)
    sec = info.frames / float(info.samplerate)
    if sec < 1.0:
        raise StageError("decode", "這個檔案幾乎沒有聲音，或讀不出來。")
    if strict and sec > max_seconds + 0.5:
        raise StageError("too_long", "這首太長了（超過 %d 分鐘）。請選短一點的歌，或先試聽 30 秒。" % int(max_seconds // 60))
    return sec


def decode_ref(cfg, src, dst, max_seconds, cancel=None):
    """參考音：44.1 kHz 單聲道，只留前 max_seconds 秒。太短或太小聲就報 ref_short。"""
    try:
        run_ffmpeg(cfg, ["-i", src, "-vn", "-map", "0:a:0", "-ac", "1", "-ar", str(SR), "-t", str(max_seconds),
                         "-c:a", "pcm_s16le", dst], cancel)
    except StageError as e:
        if e.code == "decode":
            raise StageError("ref_bad", "TA 的參考音讀不出來，請重新產生一段。", e.detail)
        raise
    x, _ = sf.read(dst, dtype="float32")
    voiced = _voiced_seconds(x, SR)
    if voiced < 3.0:
        raise StageError("ref_short", "TA 的參考音太短或太小聲（有聲音的部分不到 3 秒），請重新產生一段。")
    return len(x) / float(SR)


def _voiced_seconds(x, sr):
    if x.ndim > 1:
        x = x.mean(axis=1)
    hop = sr // 50
    n = len(x) // hop
    if n == 0:
        return 0.0
    fr = x[: n * hop].reshape(n, hop)
    rms = np.sqrt((fr.astype(np.float64) ** 2).mean(axis=1))
    return float((rms > 0.01).sum()) / 50.0


def slice_wav(src, dst, start, seconds):
    info = sf.info(src)
    a = max(0, int(start * info.samplerate))
    b = min(info.frames, a + int(seconds * info.samplerate))
    x, sr = sf.read(src, start=a, stop=b, dtype="int16", always_2d=True)
    sf.write(dst, x, sr, subtype="PCM_16")
    return (b - a) / float(sr)


def encode_m4a(cfg, src, dst, kbps=192, mono=False, cancel=None):
    args = ["-i", src, "-vn", "-c:a", "aac", "-b:a", "%dk" % kbps, "-movflags", "+faststart"]
    if mono:
        args += ["-ac", "1"]
    run_ffmpeg(cfg, args + [dst], cancel)


def shift_inst(cfg, src, dst, semitones, cancel=None):
    """伴奏移調（非八度時才需要）：先改取樣率變調，再用 atempo 把速度拉回來。±2 半音內幾乎聽不出來。"""
    r = 2.0 ** (semitones / 12.0)
    flt = "asetrate=%d,aresample=%d,atempo=%.6f" % (int(round(SR * r)), SR, 1.0 / r)
    run_ffmpeg(cfg, ["-i", src, "-af", flt, "-c:a", "pcm_s16le", dst], cancel)


def to_mono44(cfg, src, dst, cancel=None):
    """換聲的輸出（RVC 常是 40k／48k）統一成 44.1 kHz 單聲道。"""
    run_ffmpeg(cfg, ["-i", src, "-ac", "1", "-ar", str(SR), "-c:a", "pcm_s16le", dst], cancel)


# ---------------------------------------------------------------- 音高（只用 numpy）

def median_pitch(x, sr):
    """有聲音的地方的音高中位數（Hz）；找不到回 0。很粗略，只拿來決定要不要移八度。"""
    if x.ndim > 1:
        x = x.mean(axis=1)
    x = np.asarray(x, dtype=np.float64)
    if sr != 16000:
        n = int(len(x) * 16000 / sr)
        if n < 2048:
            return 0.0
        x = np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x)
        sr = 16000
    frame, hop = 1024, 512
    lo, hi = int(sr / 1000), int(sr / 70)
    n = 1 + (len(x) - frame) // hop
    if n < 1:
        return 0.0
    idx = np.arange(frame)[None, :] + hop * np.arange(n)[:, None]
    fr = x[idx] * np.hanning(frame)[None, :]
    rms = np.sqrt((fr ** 2).mean(axis=1))
    gate = max(1e-3, np.percentile(rms, 60) * 0.35)
    spec = np.fft.rfft(fr, n=frame * 2, axis=1)
    ac = np.fft.irfft(np.abs(spec) ** 2, axis=1)[:, :frame]
    ac0 = ac[:, :1] + 1e-12
    acn = ac / ac0
    seg = acn[:, lo:hi]
    lag = seg.argmax(axis=1) + lo
    peak = seg.max(axis=1)
    ok = (rms > gate) & (peak > 0.45)
    if ok.sum() < 5:
        return 0.0
    f = sr / lag[ok]
    return float(np.median(f))


def auto_semitones(src_hz, ref_hz):
    """原唱人聲和 TA 參考音（說話）的音高差，四捨五入到八度。說話比唱歌大約低半個八度，所以參考音先加 6 個半音。"""
    if src_hz <= 0 or ref_hz <= 0:
        return 0
    k = round(math.log2(ref_hz * (2 ** 0.5) / src_hz))
    return int(max(-1, min(1, k)) * 12)


# ---------------------------------------------------------------- 混音

def _rms_voiced(x):
    hop = SR // 50
    n = len(x) // hop
    if n == 0:
        return 0.0
    fr = x[: n * hop].reshape(n, hop).astype(np.float64)
    r = np.sqrt((fr ** 2).mean(axis=1))
    thr = max(1e-4, np.percentile(r, 70) * 0.2)
    v = r[r > thr]
    return float(np.sqrt((v ** 2).mean())) if len(v) else 0.0


def mix(conv_path, orig_vocal_path, inst_path, out_path, vocal_db=0.0):
    """換好的人聲（單聲道）＋伴奏（立體聲）。人聲的音量先對齊原本分離出來的人聲，最後整體壓到 -1 dBFS 以下。"""
    v, sv = sf.read(conv_path, dtype="float32", always_2d=True)
    v = v.mean(axis=1)
    o, so = sf.read(orig_vocal_path, dtype="float32", always_2d=True)
    o = o.mean(axis=1)
    inst, si = sf.read(inst_path, dtype="float32", always_2d=True)
    if not (sv == so == si == SR):
        raise StageError("mix", "混音時取樣率對不上（%s／%s／%s）。" % (sv, so, si))
    if inst.shape[1] == 1:
        inst = np.repeat(inst, 2, axis=1)
    n = len(inst)
    if len(v) < n:
        v = np.pad(v, (0, n - len(v)))
    v = v[:n]
    ro, rv = _rms_voiced(o), _rms_voiced(v)
    g = 1.0 if ro <= 0 or rv <= 0 else max(0.25, min(4.0, ro / rv))
    g *= 10 ** (vocal_db / 20.0)
    out = inst + (v * g)[:, None]
    peak = float(np.abs(out).max()) if len(out) else 0.0
    if peak > 0.891:  # -1 dBFS
        out *= 0.891 / peak
    sf.write(out_path, out, SR, subtype="PCM_16")
    # 換好的人聲也照同樣的增益存一份（「只聽人聲」用）
    return {"vocalGain": round(g, 3), "peak": round(peak, 3), "seconds": n / float(SR)}


def write_vocal(conv_path, out_path, gain):
    v, sv = sf.read(conv_path, dtype="float32", always_2d=True)
    v = v.mean(axis=1) * gain
    p = float(np.abs(v).max()) if len(v) else 0.0
    if p > 0.891:
        v *= 0.891 / p
    sf.write(out_path, v, sv, subtype="PCM_16")


# ---------------------------------------------------------------- 子程序（分離、換聲）

_PCT = re.compile(r"(\d{1,3})%\|")
_JSONP = re.compile(r'^\s*\{"progress"\s*:\s*([0-9.]+)')
_OOM = re.compile(r"CUDA out of memory|OutOfMemoryError|CUBLAS_STATUS_ALLOC_FAILED|cudaErrorMemoryAllocation|not enough memory", re.I)


def _kill(proc):
    try:
        proc.kill()
    except Exception:
        pass
    try:
        proc.wait(5)
    except Exception:
        pass


def run_engine(cmd, cwd=None, env=None, cancel=None, on_progress=None, timeout=3600, on_proc=None):
    """跑一個引擎子程序。stdout＋stderr 合在一起讀：tqdm 的「42%|」或我們自己的 {"progress":0.42} 都當進度，
    on_progress(跑完幾條進度條, 目前這條的比例)。回傳最後幾行輸出；失敗丟 StageError（顯示卡記憶體不夠時 code＝vram）。"""
    e = dict(os.environ)
    e.update(env or {})
    e.setdefault("PYTHONUNBUFFERED", "1")
    e.setdefault("PYTHONIOENCODING", "utf-8")
    try:
        proc = subprocess.Popen(cmd, cwd=cwd, env=e, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, **_popen_kw())
    except (FileNotFoundError, PermissionError) as ex:
        raise StageError("engine_missing", "找不到處理程式：請重新執行安裝程式。", str(ex))
    if on_proc:
        on_proc(proc)
    tail = []
    # 進度：done＝已經跑完幾條進度條（Seed-VC 每換一小段就是一條），cur＝目前這條跑到哪
    state = {"done": 0, "last": -1}

    def handle(text):
        text = text.strip()
        if not text:
            return
        if not tail or tail[-1] != text[-300:]:
            tail.append(text[-300:])
            del tail[:-40]
        if on_progress is None:
            return
        m = _JSONP.match(text)
        if m:
            on_progress(0, min(1.0, float(m.group(1))))
            return
        m = _PCT.search(text)
        if not m:
            return
        p = int(m.group(1))
        if p < state["last"]:          # 上一條沒印到 100% 就換下一條
            state["done"] += 1
        if p >= 100:
            state["done"] += 1
            state["last"] = -1
            on_progress(state["done"], 0.0)
        else:
            state["last"] = p
            on_progress(state["done"], p / 100.0)

    def pump():
        buf = b""
        while True:
            ch = proc.stdout.read1(4096)
            if not ch:
                break
            buf += ch
            parts = re.split(rb"[\r\n]", buf)
            buf = parts.pop()
            for p in parts:
                handle(p.decode("utf-8", "replace"))
        if buf:
            handle(buf.decode("utf-8", "replace"))

    t = threading.Thread(target=pump, daemon=True)
    t.start()
    start = time.time()
    while proc.poll() is None:
        if cancel is not None and cancel.is_set():
            _kill(proc)
            t.join(2)
            raise Cancelled()
        if time.time() - start > timeout:
            _kill(proc)
            t.join(2)
            raise StageError("timeout", "這一步做太久（超過 %d 分鐘），停下來了。" % (timeout // 60), "\n".join(tail[-8:]))
        time.sleep(0.1)
    t.join(5)
    log = "\n".join(tail)
    if proc.returncode != 0:
        if _OOM.search(log):
            raise StageError("vram", "顯示卡記憶體不夠。先關掉遊戲或其他用顯示卡的程式再試一次；常常這樣的話，改用「省記憶體」模式。", "\n".join(tail[-8:]))
        last = tail[-1] if tail else ""
        raise StageError("engine_failed", "電腦處理到一半失敗了。", "\n".join(tail[-12:]) or last)
    return tail


def engine_python(cfg, key):
    p = cfg.get(key) or ""
    return p if p else sys.executable


def separate_cmd(cfg, src, outdir, low_vram=False, model=None):
    if cfg.get("engine") == "fake":
        return [sys.executable, os.path.join(HERE, "engines", "fake.py"), "separate", "--in", src, "--out", outdir], None
    cmd = [engine_python(cfg, "python_sep"), os.path.join(HERE, "engines", "separate.py"),
           "--in", src, "--out", outdir, "--model", model or cfg.get("sep_model") or "vocals_mel_band_roformer.ckpt",
           "--models-dir", os.path.join(cfg["home"], "models", "separator")]
    if low_vram:
        cmd.append("--low-vram")
    return cmd, None


def seedvc_cmd(cfg, vocals, ref, outdir, semitones, steps):
    if cfg.get("engine") == "fake":
        return [sys.executable, os.path.join(HERE, "engines", "fake.py"), "convert", "--in", vocals, "--ref", ref,
                "--out", os.path.join(outdir, "vc.wav"), "--semitones", str(semitones), "--engine", "seedvc"], None
    d = cfg.get("seedvc_dir") or ""
    return [engine_python(cfg, "python_svc"), os.path.join(d, "inference.py"),
            "--source", vocals, "--target", ref, "--output", outdir,
            "--diffusion-steps", str(int(steps)), "--length-adjust", "1.0", "--inference-cfg-rate", "0.7",
            "--f0-condition", "True", "--auto-f0-adjust", "False", "--semi-tone-shift", str(int(semitones)),
            "--fp16", "True"], d


def rvc_cmd(cfg, vocals, outdir, semitones, model):
    out = os.path.join(outdir, "vc.wav")
    if cfg.get("engine") == "fake":
        return [sys.executable, os.path.join(HERE, "engines", "fake.py"), "convert", "--in", vocals, "--ref", "",
                "--out", out, "--semitones", str(semitones), "--engine", "rvc:" + model["name"]], None
    cmd = [engine_python(cfg, "python_rvc"), os.path.join(HERE, "engines", "rvc_convert.py"),
           "--in", vocals, "--out", out, "--model", model["pth"], "--pitch", str(int(semitones))]
    if model.get("index"):
        cmd += ["--index", model["index"]]
    return cmd, None


def engine_env(cfg):
    h = os.path.join(cfg["home"], "models")
    env = {"HF_HOME": os.path.join(h, "hf"), "HF_HUB_DISABLE_TELEMETRY": "1", "TORCH_HOME": os.path.join(h, "torch")}
    ff = cfg.get("ffmpeg") or ""
    if ff and os.path.isfile(ff):
        env["PATH"] = os.path.dirname(ff) + os.pathsep + os.environ.get("PATH", "")
    return env


def find_wav(d):
    if not os.path.isdir(d):
        return None
    c = [os.path.join(d, f) for f in os.listdir(d) if f.lower().endswith(".wav")]
    c.sort(key=lambda p: os.path.getmtime(p))
    return c[-1] if c else None


def list_rvc_models(cfg):
    """RVC 模型放在 <家目錄>\\rvc-models\\<名字>\\ 底下：一個 .pth（必要）＋一個 .index（可有可無）。"""
    root = cfg.get("rvc_dir") or os.path.join(cfg["home"], "rvc-models")
    out = []
    if not os.path.isdir(root):
        return out
    for name in sorted(os.listdir(root)):
        d = os.path.join(root, name)
        if not os.path.isdir(d):
            continue
        pth = [f for f in os.listdir(d) if f.lower().endswith(".pth")]
        idx = [f for f in os.listdir(d) if f.lower().endswith(".index")]
        if not pth:
            continue
        safe = re.sub(r"[^\w\-. ]", "", name)[:40] or "model"
        out.append({"name": safe, "pth": os.path.join(d, sorted(pth)[0]), "index": os.path.join(d, sorted(idx)[0]) if idx else ""})
    return out


def seedvc_chunks(seconds, ref_seconds):
    """Seed-VC 一次看 30 秒（含參考音），每一段實際換的長度＝30 秒－參考音長度。用來算進度。"""
    win = int(SR // 512 * 30) - int(ref_seconds * SR / 512) - 16
    total = int(seconds * SR / 512)
    if win <= 0:
        return max(1, total)
    return max(1, int(math.ceil(max(1, total - 16) / float(win))))


def json_dump(path, obj):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=2)
    os.replace(tmp, path)


def json_load(path, default=None):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default
