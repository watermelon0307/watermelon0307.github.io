"""測試共用：假引擎模式的錄音室、測試用的歌與參考音、量音高。需要 ffmpeg 在 PATH 上。"""
import os
import shutil
import subprocess
import sys
import time

import numpy as np
import pytest
import soundfile as sf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import pipeline as P  # noqa: E402
import server  # noqa: E402

SR = 44100
SITE = "https://watermelon0307.github.io"


def tone_song(path, seconds=40.0, voice_hz=440.0, bass_hz=60.0, fmt="wav"):
    """「歌」：中間一個 440 Hz 的「人聲」＋兩聲道都有的 60 Hz「貝斯」（假分離會把它們分開）。"""
    t = np.arange(int(SR * seconds)) / SR
    v = 0.25 * np.sin(2 * np.pi * voice_hz * t)
    b = 0.25 * np.sin(2 * np.pi * bass_hz * t)
    x = np.stack([v + b, v + b], axis=1).astype(np.float32)
    if fmt == "wav":
        sf.write(path, x, SR, subtype="PCM_16")
    else:
        tmp = path + ".tmp.wav"
        sf.write(tmp, x, SR, subtype="PCM_16")
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", tmp, "-c:a", "libmp3lame" if fmt == "mp3" else "aac", "-b:a", "128k", path], check=True)
        os.remove(tmp)
    return path


def tone_ref(path, seconds=6.0, hz=140.0):
    t = np.arange(int(SR * seconds)) / SR
    x = 0.3 * np.sin(2 * np.pi * hz * t) * (0.75 + 0.25 * np.sin(2 * np.pi * 2 * t))
    sf.write(path, x.astype(np.float32), SR, subtype="PCM_16")
    return path


def decode(path):
    """把 .m4a 解回 float，回傳 (x, sr)。"""
    out = path + ".dec.wav"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", path, "-ar", str(SR), out], check=True)
    x, sr = sf.read(out, dtype="float32", always_2d=True)
    os.remove(out)
    return x, sr


def peak_hz(x, sr, lo=20, hi=5000):
    if x.ndim > 1:
        x = x.mean(axis=1)
    n = min(len(x), sr * 8)
    seg = x[len(x) // 2 - n // 2: len(x) // 2 + n // 2] if len(x) > n else x
    sp = np.abs(np.fft.rfft(seg * np.hanning(len(seg))))
    f = np.fft.rfftfreq(len(seg), 1.0 / sr)
    m = (f >= lo) & (f <= hi)
    return float(f[m][sp[m].argmax()])


@pytest.fixture
def studio_env(tmp_path, monkeypatch):
    """一個全新的假引擎錄音室（家目錄、暫存都在 tmp_path 底下）。"""
    home = tmp_path / "home"
    work = tmp_path / "work"
    monkeypatch.setenv("FAKE_LOG", str(tmp_path / "fake.log"))
    monkeypatch.delenv("FAKE_SLEEP", raising=False)
    monkeypatch.delenv("FAKE_FAIL", raising=False)

    def make(**over):
        o = {"engine": "fake", "work": str(work), "public_url": "https://studio-pc.tail1234.ts.net"}
        o.update(over)
        cfg = server.load_config(str(home), o)
        return cfg
    return {"home": home, "work": work, "make": make, "log": tmp_path / "fake.log", "tmp": tmp_path}


@pytest.fixture
def client(studio_env):
    from fastapi.testclient import TestClient
    cfg = studio_env["make"]()
    st = server.Studio(cfg)
    app = server.create_app(cfg, st)
    with TestClient(app, base_url="http://127.0.0.1:9011", client=("127.0.0.1", 50123)) as c:
        c.studio = st
        c.cfg = cfg
        c.H = {"Authorization": "Bearer " + st.pair.token}
        yield c


def wait_job(c, jid, until=("done", "failed", "cancelled"), timeout=60):
    t0 = time.time()
    while time.time() - t0 < timeout:
        r = c.get("/jobs/" + jid, headers=c.H)
        if r.status_code != 200:
            return r.json()
        j = r.json()
        if j["state"] in until:
            return j
        time.sleep(0.1)
    raise AssertionError("job %s still %s" % (jid, j))


def submit(c, song, ref=None, **fields):
    files = {"song": (os.path.basename(song), open(song, "rb"), "audio/wav")}
    if ref:
        files["reference"] = ("ref.wav", open(ref, "rb"), "audio/wav")
    data = {"mode": "preview", "semitones": "0"}
    data.update({k: str(v) for k, v in fields.items()})
    return c.post("/jobs", headers=c.H, files=files, data=data)


def ffmpeg_ok():
    return shutil.which("ffmpeg") is not None
