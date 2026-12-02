"""錄音室伺服器的單元與整合測試（假引擎，不需要顯示卡）。

  cd tools/pc-studio && python -m pytest -q tests
"""
import json
import os
import re
import socket
import subprocess
import sys
import time

import numpy as np
import pytest
import soundfile as sf

from conftest import ROOT, SITE, P, server, decode, peak_hz, submit, tone_ref, tone_song, wait_job


# ------------------------------------------------------------------ 配對碼

def test_token_created_once_and_persisted(studio_env):
    cfg = studio_env["make"]()
    a = server.Pairing(cfg["home"]).token
    assert re.match(r"^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$", a), a
    assert not re.search(r"[01OIL]", a)
    assert server.Pairing(cfg["home"]).token == a            # 重開還是同一個
    b = server.Pairing(cfg["home"]).reset()
    assert b != a and server.Pairing(cfg["home"]).token == b  # 重設後換掉而且存起來


def test_token_check_is_lenient_about_format(studio_env):
    p = server.Pairing(studio_env["make"]()["home"])
    t = p.token
    assert p.check(t) and p.check(t.lower()) and p.check(t.replace("-", " ")) and p.check(t.replace("-", ""))
    assert not p.check("") and not p.check(t[:-1] + ("2" if t[-1] != "2" else "3"))


def test_every_request_needs_token(client):
    for method, path in [("get", "/health"), ("get", "/jobs"), ("get", "/jobs/abc"), ("delete", "/jobs/abc"), ("delete", "/cache"), ("get", "/jobs/abc/result"),
                         ("get", "/account"), ("post", "/account/login"), ("post", "/account/logout"), ("post", "/cloud/check"), ("get", "/refs"),
                         ("post", "/token/reset"), ("post", "/clear")]:
        r = getattr(client, method)(path)
        assert r.status_code == 401, (path, r.status_code)
        assert r.json()["app"] == "warmth-studio" and r.json()["error"] == "token"
    r = client.post("/jobs", files={"song": ("a.wav", b"x", "audio/wav")})
    assert r.status_code == 401
    r = client.get("/health", headers={"Authorization": "Bearer WRONG-TOKE-NNNN"})
    assert r.status_code == 401
    r = client.get("/health", headers={"Authorization": "Bearer " + client.studio.pair.token.lower().replace("-", "")})
    assert r.status_code == 200


def test_page_itself_needs_no_token_and_has_no_secrets(client):
    for path, ct in [("/", "text/html"), ("/app.js", "text/javascript"), ("/app.css", "text/css")]:
        r = client.get(path)
        assert r.status_code == 200 and r.headers["content-type"].startswith(ct), path
        assert client.studio.pair.token not in r.text
        assert r.headers["x-frame-options"] == "DENY" and "frame-ancestors 'none'" in r.headers["content-security-policy"]


def test_too_many_wrong_tokens_slow_down(client):
    for _ in range(31):
        client.get("/health", headers={"Authorization": "Bearer nope"})
    r = client.get("/health", headers={"Authorization": "Bearer nope-again"})
    assert r.status_code == 429 and r.json()["error"] == "slow_down"
    # 對的配對碼不受影響：別人亂試，不會把她自己的錄音室頁面鎖住
    assert client.get("/health", headers=client.H).status_code == 200


def test_requests_without_token_do_not_lock_her_out(client):
    # 例如別的網站放一張 <img src="http://127.0.0.1:9011/health">：沒帶配對碼，不算猜錯
    for _ in range(40):
        assert client.get("/health").status_code == 401
    assert len(client.studio.fails) == 0
    r = client.get("/health", headers={"Authorization": "Bearer wrong"})
    assert r.status_code == 401
    assert client.get("/health", headers=client.H).status_code == 200


def test_reset_token_invalidates_old(client):
    old = dict(client.H)
    r = client.post("/token/reset", headers=old)
    assert r.status_code == 200
    new = r.json()["token"]
    assert client.get("/health", headers=old).status_code == 401
    assert client.get("/health", headers={"Authorization": "Bearer " + new}).status_code == 200


# ------------------------------------------------------------------ 只給這台電腦（Host、Origin），沒有 CORS

@pytest.mark.parametrize("origin", [SITE, "https://evil.example", "http://localhost:5173", "http://127.0.0.1:9016", "null", "http://192.168.1.5:9011"])
def test_other_sites_are_refused(client, origin):
    """餘溫網站本身也不能直接叫電腦（iPhone 走雲端信箱）；其他網站更不行。預檢一律擋、不給 CORS 標頭。"""
    r = client.options("/jobs", headers={"Origin": origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization"})
    assert r.status_code == 403 and "access-control-allow-origin" not in r.headers
    r = client.get("/health", headers=dict(client.H, Origin=origin))
    assert r.status_code == 403 and r.json()["error"] == "origin" and "access-control-allow-origin" not in r.headers
    r = client.post("/token/reset", headers=dict(client.H, Origin=origin))
    assert r.status_code == 403


def test_own_page_origin_is_fine(client):
    for o in ("http://127.0.0.1:9011", "http://localhost:9011"):
        assert client.get("/health", headers=dict(client.H, Origin=o)).status_code == 200


@pytest.mark.parametrize("host", ["evil.example", "evil.example:9011", "192.168.1.5:9011", "studio-pc.tail1234.ts.net"])
def test_dns_rebinding_host_is_refused(client, host):
    r = client.get("/health", headers=dict(client.H, Host=host))
    assert r.status_code == 403 and r.json()["error"] == "not_local"
    assert client.get("/", headers={"Host": host}).status_code == 403


def test_remote_client_is_refused(studio_env):
    from fastapi.testclient import TestClient
    cfg = studio_env["make"]()
    st = server.Studio(cfg)
    with TestClient(server.create_app(cfg, st), base_url="http://127.0.0.1:9011", client=("100.101.102.103", 5000)) as c:
        assert c.get("/health", headers={"Authorization": "Bearer " + st.pair.token}).status_code == 403
        assert c.get("/").status_code == 403


# ------------------------------------------------------------------ 健康狀態

def test_health_fields(client):
    h = client.get("/health", headers=client.H).json()
    assert h["app"] == "warmth-studio" and h["version"] == server.VERSION
    assert h["ready"] is True and h["engine"] == "fake"
    assert h["engines"]["separator"]["ready"] and h["engines"]["seedvc"]["ready"]
    assert h["engines"]["rvc"]["models"] == []
    assert h["queue"] == {"running": 0, "waiting": 0, "max": 5}
    assert h["limits"]["previewSeconds"] == 30 and h["limits"]["maxSeconds"] == 600
    assert h["account"] == {"loggedIn": False, "expired": False, "email": "", "userId": "", "since": None}
    assert h["cloud"]["enabled"] is False and h["cloud"]["pcId"].startswith("pc-")
    assert "publicUrl" not in h


def test_health_real_mode_not_ready_until_prepared(studio_env):
    cfg = studio_env["make"](engine="real")
    st = server.Studio(cfg)
    e = st.engines()
    assert not e["separator"]["ready"] and not e["seedvc"]["ready"] and not e["rvc"]["installed"]
    assert "安裝" in e["seedvc"]["reason"]
    # 安裝程式寫好路徑、試跑成功後才算就緒
    py = sys.executable
    sv = studio_env["tmp"] / "seed-vc"
    sv.mkdir()
    (sv / "inference.py").write_text("# stub")
    cfg.update({"python_sep": py, "python_svc": py, "seedvc_dir": str(sv)})
    P.json_dump(os.path.join(cfg["home"], "ready.json"), {"separator": {"ok": True, "model": "m.ckpt"}, "seedvc": {"ok": True}})
    e = st.engines()
    assert e["separator"]["ready"] and e["seedvc"]["ready"] and e["separator"]["model"] == "m.ckpt"


# ------------------------------------------------------------------ 一首歌的流程

def test_preview_job_end_to_end(client, studio_env):
    song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=50)
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"))
    r = submit(client, song, ref, mode="preview", semitones="-12", title="測試的歌")
    assert r.status_code == 202, r.text
    j = r.json()
    assert j["state"] in ("queued", "running") and j["title"] == "測試的歌"
    j = wait_job(client, j["id"])
    assert j["state"] == "done", j
    assert [s["state"] for s in j["stages"]] == ["done"] * 4
    assert j["semitonesUsed"] == -12 and j["mode"] == "preview"
    assert abs(j["seconds"] - 30) < 0.2 and abs(j["songSeconds"] - 50) < 0.2
    assert abs(j["previewStart"] - 20) < 0.2               # 預設從 40% 的地方開始
    assert sorted(j["outputs"]) == ["inst", "mix", "vocals"]
    # 三個檔都是 AAC，換好的人聲降了一個八度，伴奏（八度移調）不動
    paths = {}
    for part in ("mix", "vocals", "inst"):
        rr = client.get("/jobs/%s/result?part=%s" % (j["id"], part), headers=client.H)
        assert rr.status_code == 200 and rr.headers["content-type"] == "audio/mp4"
        assert rr.headers["cache-control"] == "no-store"
        p = str(studio_env["tmp"] / (part + ".m4a"))
        open(p, "wb").write(rr.content)
        paths[part] = p
    v, sr = decode(paths["vocals"])
    assert abs(len(v) / sr - 30) < 0.3 and v.shape[1] == 1
    assert abs(peak_hz(v, sr) - 220) < 6
    i, sr = decode(paths["inst"])
    assert abs(peak_hz(i, sr, 20, 150) - 60) < 3
    m, sr = decode(paths["mix"])
    assert m.shape[1] == 2 and np.abs(m).max() <= 0.95
    # 混音裡兩個都在
    spec = np.abs(np.fft.rfft(m[:, 0][: sr * 8]))
    f = np.fft.rfftfreq(sr * 8, 1.0 / sr)
    assert spec[np.argmin(abs(f - 220))] > 50 and spec[np.argmin(abs(f - 60))] > 50
    # 換聲拿到的參數：參考音只用前 20 秒以內（這裡 6 秒）、半音 -12
    rec = [json.loads(x) for x in open(studio_env["log"], encoding="utf-8")]
    assert rec[-1]["semitones"] == -12 and rec[-1]["engine"] == "seedvc" and abs(rec[-1]["ref_seconds"] - 6) < 0.1
    # 電腦上只留三個 .m4a：她的歌、參考音、中間檔全刪
    jdir = os.path.join(client.cfg["work"], "jobs", j["id"])
    assert sorted(os.listdir(jdir)) == ["inst.m4a", "mix.m4a", "vocals.m4a"]


def test_full_job_with_non_octave_shift_moves_instrumental(client, studio_env):
    song = tone_song(str(studio_env["tmp"] / "song.mp3"), seconds=20, fmt="mp3")
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"))
    j = wait_job(client, submit(client, song, ref, mode="full", semitones="-3").json()["id"])
    assert j["state"] == "done", j
    assert abs(j["seconds"] - 20) < 0.3 and j["previewStart"] is None
    rr = client.get("/jobs/%s/result?part=vocals" % j["id"], headers=client.H)
    p = str(studio_env["tmp"] / "v.m4a")
    open(p, "wb").write(rr.content)
    v, sr = decode(p)
    assert abs(peak_hz(v, sr) - 440 * 2 ** (-3 / 12)) < 6
    rr = client.get("/jobs/%s/result?part=inst" % j["id"], headers=client.H)
    p = str(studio_env["tmp"] / "i.m4a")
    open(p, "wb").write(rr.content)
    i, sr = decode(p)
    assert abs(len(i) / sr - 20) < 0.3                    # 伴奏移調後長度不變
    assert abs(peak_hz(i, sr, 20, 150) - 60 * 2 ** (-3 / 12)) < 2.5


def test_auto_semitones_picks_octave_from_reference(client, studio_env):
    song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=35)
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"), hz=120)        # 男生說話
    j = wait_job(client, submit(client, song, ref, semitones="auto").json()["id"])
    assert j["state"] == "done" and j["semitonesUsed"] == -12, j
    assert "Hz" in j["note"]
    ref2 = tone_ref(str(studio_env["tmp"] / "ref2.wav"), hz=300)       # 女生說話：同一首不用移
    j = wait_job(client, submit(client, song, ref2, semitones="auto").json()["id"])
    assert j["semitonesUsed"] == 0, j


def test_same_song_reuses_separation(client, studio_env):
    song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=25)
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"))
    a = wait_job(client, submit(client, song, ref, mode="full").json()["id"])
    b = wait_job(client, submit(client, song, ref, mode="full", semitones="12").json()["id"])
    assert a["state"] == b["state"] == "done"
    assert not a["cached"] and b["cached"] and b["stages"][1]["state"] == "skip"
    assert client.delete("/cache", headers=client.H).json() == {"cleared": True}
    assert os.listdir(os.path.join(client.cfg["work"], "cache")) == []
    c = wait_job(client, submit(client, song, ref, mode="full").json()["id"])
    assert not c["cached"]


def test_short_song_preview_uses_whole_song(client, studio_env):
    song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=12)
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"))
    j = wait_job(client, submit(client, song, ref, previewStart="999").json()["id"])
    assert j["state"] == "done" and j["previewStart"] == 0 and abs(j["seconds"] - 12) < 0.2


def test_preview_start_is_respected(client, studio_env):
    song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=80)
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"))
    j = wait_job(client, submit(client, song, ref, previewStart="12.5").json()["id"])
    assert j["previewStart"] == 12.5 and abs(j["seconds"] - 30) < 0.2


# ------------------------------------------------------------------ 排隊、取消、清檔

def test_queue_runs_one_at_a_time_in_order(client, studio_env, monkeypatch):
    monkeypatch.setenv("FAKE_SLEEP", "0.6")
    song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=10)
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"))
    ids = [submit(client, song, ref, mode="full", semitones=str(s)).json()["id"] for s in (0, 12, -12)]
    seen_running = set()
    max_running = 0
    order = []
    t0 = time.time()
    while time.time() - t0 < 60:
        js = [client.get("/jobs/" + i, headers=client.H).json() for i in ids]
        running = [j for j in js if j["state"] == "running"]
        max_running = max(max_running, len(running))
        for j in js:
            if j["state"] == "running":
                seen_running.add(j["id"])
            if j["state"] == "done" and j["id"] not in order:
                order.append(j["id"])
            if j["state"] == "queued":
                assert j["queuePos"] >= 1
        h = client.get("/health", headers=client.H).json()["queue"]
        assert h["running"] <= 1
        if len(order) == 3:
            break
        time.sleep(0.05)
    assert max_running == 1 and order == ids, (order, ids)


def test_queue_full_is_refused(client, studio_env, monkeypatch):
    monkeypatch.setenv("FAKE_SLEEP", "3")
    client.cfg["queue_max"] = 1
    song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=5)
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"))
    a = submit(client, song, ref)
    b = submit(client, song, ref)
    c = submit(client, song, ref)
    assert a.status_code == 202 and b.status_code == 202
    assert c.status_code == 429 and c.json()["error"] == "queue_full"
    for r in (a, b):
        client.delete("/jobs/" + r.json()["id"], headers=client.H)


def test_cancel_running_job_kills_process_and_removes_files(client, studio_env, monkeypatch):
    monkeypatch.setenv("FAKE_SLEEP", "20")
    song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=10)
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"))
    jid = submit(client, song, ref).json()["id"]
    st = client.studio
    t0 = time.time()
    while time.time() - t0 < 15:
        j = st.jobs.get(jid)
        if j and j.proc is not None and j.stage == "separate":
            break
        time.sleep(0.05)
    proc = st.jobs[jid].proc
    assert proc is not None and proc.poll() is None
    jdir = st.jobs[jid].dir
    r = client.delete("/jobs/" + jid, headers=client.H)
    assert r.status_code == 200 and r.json()["was"] == "running"
    t0 = time.time()
    while proc.poll() is None and time.time() - t0 < 5:
        time.sleep(0.05)
    assert proc.poll() is not None                       # 子程序真的被結束了
    assert client.get("/jobs/" + jid, headers=client.H).status_code == 404
    time.sleep(0.5)
    assert not os.path.exists(jdir)
    # 錄音室還能接下一個
    monkeypatch.setenv("FAKE_SLEEP", "0")
    j = wait_job(client, submit(client, song, ref).json()["id"])
    assert j["state"] == "done"


def test_cancel_queued_job(client, studio_env, monkeypatch):
    monkeypatch.setenv("FAKE_SLEEP", "2")
    song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=5)
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"))
    a = submit(client, song, ref).json()["id"]
    b = submit(client, song, ref).json()["id"]
    assert client.get("/jobs/" + b, headers=client.H).json()["state"] == "queued"
    assert client.delete("/jobs/" + b, headers=client.H).json()["was"] == "queued"
    assert client.get("/jobs/" + b, headers=client.H).status_code == 404
    assert wait_job(client, a)["state"] == "done"
    assert not os.path.exists(os.path.join(client.cfg["work"], "jobs", b))


def test_delete_done_job_and_ttl_sweep(client, studio_env):
    song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=5)
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"))
    a = wait_job(client, submit(client, song, ref).json()["id"])
    b = wait_job(client, submit(client, song, ref).json()["id"])
    adir = os.path.join(client.cfg["work"], "jobs", a["id"])
    bdir = os.path.join(client.cfg["work"], "jobs", b["id"])
    assert client.delete("/jobs/" + a["id"], headers=client.H).json()["was"] == "done"
    assert not os.path.exists(adir)
    client.studio.sweep(now=time.time() + 5 * 3600)       # 還沒過保存時間（6 小時）
    assert os.path.exists(bdir)
    client.studio.sweep(now=time.time() + 7 * 3600)
    assert not os.path.exists(bdir) and client.get("/jobs/" + b["id"], headers=client.H).status_code == 404


def test_restart_wipes_leftover_job_files(studio_env):
    cfg = studio_env["make"]()
    left = os.path.join(cfg["work"], "jobs", "old123")
    os.makedirs(left)
    open(os.path.join(left, "song_in.mp3"), "wb").write(b"x")
    server.Studio(cfg)
    assert not os.path.exists(left)


# ------------------------------------------------------------------ 錯誤要老實說

def test_unreadable_song(client, studio_env):
    bad = studio_env["tmp"] / "bad.mp3"
    bad.write_bytes(os.urandom(5000))
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"))
    j = wait_job(client, submit(client, str(bad), ref).json()["id"])
    assert j["state"] == "failed" and j["error"]["code"] == "decode"
    assert j["stages"][0]["state"] == "fail"
    assert os.listdir(os.path.join(client.cfg["work"], "jobs", j["id"])) == []   # 失敗也不留歌


def test_full_song_too_long(client, studio_env):
    client.cfg["max_minutes"] = 1
    song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=75)
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"))
    j = wait_job(client, submit(client, song, ref, mode="full").json()["id"])
    assert j["state"] == "failed" and j["error"]["code"] == "too_long"
    j = wait_job(client, submit(client, song, ref, mode="preview").json()["id"])   # 試聽還是可以
    assert j["state"] == "done"


def test_reference_too_short(client, studio_env):
    song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=5)
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"), seconds=1.5)
    j = wait_job(client, submit(client, song, ref).json()["id"])
    assert j["state"] == "failed" and j["error"]["code"] == "ref_short"


@pytest.mark.parametrize("fail,code", [("convert", "engine_failed"), ("vram_convert", "vram"), ("separate", "engine_failed")])
def test_engine_failures(client, studio_env, monkeypatch, fail, code):
    monkeypatch.setenv("FAKE_FAIL", fail)
    song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=5)
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"))
    j = wait_job(client, submit(client, song, ref).json()["id"])
    assert j["state"] == "failed" and j["error"]["code"] == code, j
    assert j["error"]["msg"] and j["error"]["detail"]
    if code == "vram":
        assert "顯示卡記憶體" in j["error"]["msg"]
    assert os.path.isfile(os.path.join(client.cfg["home"], "last-error.txt"))


def test_separation_vram_retries_in_low_memory_mode(client, studio_env, monkeypatch):
    monkeypatch.setenv("FAKE_FAIL", "vram_separate")
    song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=5)
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"))
    j = wait_job(client, submit(client, song, ref).json()["id"])
    assert j["error"]["code"] == "vram" and "省記憶體" in j["note"]


def test_bad_requests(client, studio_env):
    song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=3)
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"))
    assert submit(client, song, ref, semitones="13").json()["error"] == "bad_semitones"
    assert submit(client, song, ref, semitones="1.5").json()["error"] == "bad_semitones"
    assert submit(client, song, ref, mode="all").json()["error"] == "bad_mode"
    assert submit(client, song, None).json()["error"] == "no_ref"
    assert submit(client, song, ref, engine="rvc", rvcModel="x").status_code in (400, 503)
    r = client.post("/jobs", headers=client.H, data={"mode": "preview", "private": "1"})
    assert r.json()["error"] == "no_song"
    assert client.get("/jobs/nope", headers=client.H).json()["error"] == "no_job"


def test_upload_too_big(client, studio_env):
    client.app.state.studio.cfg["max_upload_mb"] = 1
    # 中介層用的上限在建立時就決定了：另外建一個 1 MB 上限的錄音室
    from fastapi.testclient import TestClient
    cfg = studio_env["make"](max_upload_mb=1, work=str(studio_env["tmp"] / "w2"))
    st = server.Studio(cfg)
    app = server.create_app(cfg, st)
    with TestClient(app, base_url="http://127.0.0.1:9011", client=("127.0.0.1", 1)) as c:
        big = studio_env["tmp"] / "big.wav"
        tone_song(str(big), seconds=60)                      # 約 10 MB
        r = c.post("/jobs", headers={"Authorization": "Bearer " + st.pair.token}, files={"song": ("big.wav", open(big, "rb"), "audio/wav")}, data={"mode": "full", "private": "1"})
        assert r.status_code == 413 and r.json()["error"] == "too_big"


def test_result_before_done_is_409(client, studio_env, monkeypatch):
    monkeypatch.setenv("FAKE_SLEEP", "2")
    song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=5)
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"))
    jid = submit(client, song, ref).json()["id"]
    r = client.get("/jobs/%s/result" % jid, headers=client.H)
    assert r.status_code == 409 and r.json()["error"] == "not_done"
    assert client.get("/jobs/%s/result?part=../../x" % jid, headers=client.H).json()["error"] == "bad_part"
    client.delete("/jobs/" + jid, headers=client.H)


# ------------------------------------------------------------------ RVC 模型

def test_rvc_models_listed_and_used(client, studio_env):
    d = os.path.join(client.cfg["home"], "rvc-models", "小雨")
    os.makedirs(d)
    open(os.path.join(d, "xiaoyu.pth"), "wb").write(b"fake")
    open(os.path.join(d, "added.index"), "wb").write(b"fake")
    h = client.get("/health", headers=client.H).json()
    assert h["engines"]["rvc"]["ready"] and h["engines"]["rvc"]["models"] == ["小雨"]
    song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=8)
    j = wait_job(client, submit(client, song, None, engine="rvc", rvcModel="小雨", semitones="12").json()["id"])
    assert j["state"] == "done" and j["engine"] == "rvc" and j["rvcModel"] == "小雨", j
    rec = [json.loads(x) for x in open(studio_env["log"], encoding="utf-8")]
    assert rec[-1]["engine"] == "rvc:小雨" and rec[-1]["semitones"] == 12


# ------------------------------------------------------------------ 只供個人聆聽、iPhone 傳來過的參考音

def test_private_checkbox_is_required(client, studio_env):
    song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=3)
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"))
    r = submit(client, song, ref, private="0")
    assert r.status_code == 400 and r.json()["error"] == "private"


def test_saved_reference_from_phone_is_reused(client, studio_env):
    st = client.studio
    ref = tone_ref(str(studio_env["tmp"] / "ref.wav"), hz=150)
    st.keep_ref(ref, "char_abc", "韓瑞俊", ".wav")
    r = client.get("/refs", headers=client.H).json()["refs"]
    assert r == [{"charId": "char_abc", "name": "韓瑞俊", "at": r[0]["at"]}]
    a = client.get("/refs/char_abc/audio", headers=client.H)
    assert a.status_code == 200 and a.content[:4] == b"RIFF"
    song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=8)
    j = wait_job(client, submit(client, song, None, refChar="char_abc", semitones="auto").json()["id"])
    assert j["state"] == "done" and j["charName"] == "韓瑞俊" and j["semitonesUsed"] == -12, j
    assert submit(client, song, None, refChar="nobody").json()["error"] == "no_ref"
    assert client.delete("/refs/char_abc", headers=client.H).json()["deleted"]
    assert client.get("/refs", headers=client.H).json()["refs"] == []


# ------------------------------------------------------------------ pipeline 小工具

def test_median_pitch_and_auto_semitones():
    t = np.arange(SR := 44100) / 44100.0
    for hz in (110, 220, 330, 440):
        x = 0.3 * np.sin(2 * np.pi * hz * t)
        assert abs(P.median_pitch(x, SR) / hz - 1) < 0.03
    assert P.median_pitch(np.zeros(SR), SR) == 0
    assert P.auto_semitones(440, 120) == -12      # 女歌、男生說話 → 降八度
    assert P.auto_semitones(220, 120) == 0        # 男歌、男生
    assert P.auto_semitones(350, 220) == 0        # 女歌、女生
    assert P.auto_semitones(180, 230) == 12       # 男歌、女生 → 升八度
    assert P.auto_semitones(0, 200) == 0


def test_seedvc_chunk_estimate():
    assert P.seedvc_chunks(5, 20) == 1
    assert P.seedvc_chunks(240, 20) > 20
    assert P.seedvc_chunks(240, 5) < P.seedvc_chunks(240, 20)


def test_run_engine_progress_cancel_and_oom(tmp_path):
    script = tmp_path / "bars.py"
    script.write_text(
        "import sys,time\n"
        "for b in range(3):\n"
        "  for i in range(0,101,25):\n"
        "    sys.stderr.write('\\r%3d%%|##| %d/4' % (i, i//25)); sys.stderr.flush(); time.sleep(0.01)\n"
        "  sys.stderr.write('\\n')\n"
        "print('{\"progress\": 1.0}')\n")
    seen = []
    P.run_engine([sys.executable, str(script)], on_progress=lambda d, f: seen.append((d, f)))
    assert (3, 0.0) in seen and (2, 0.5) in seen and seen[-1] == (0, 1.0)
    # 取消：長時間的程式要馬上停
    import threading
    ev = threading.Event()
    slow = tmp_path / "slow.py"
    slow.write_text("import time\ntime.sleep(60)\n")
    procs = []
    threading.Timer(0.5, ev.set).start()
    t0 = time.time()
    with pytest.raises(P.Cancelled):
        P.run_engine([sys.executable, str(slow)], cancel=ev, on_proc=procs.append)
    assert time.time() - t0 < 5 and procs[0].poll() is not None
    oom = tmp_path / "oom.py"
    oom.write_text("import sys\nprint('torch.OutOfMemoryError: CUDA out of memory.')\nsys.exit(1)\n")
    with pytest.raises(P.StageError) as e:
        P.run_engine([sys.executable, str(oom)])
    assert e.value.code == "vram"
    with pytest.raises(P.StageError) as e:
        P.run_engine([sys.executable, str(tmp_path / "missing.py")])
    assert e.value.code == "engine_failed"
    with pytest.raises(P.StageError) as e:
        P.run_engine([str(tmp_path / "no-such-python.exe")])
    assert e.value.code == "engine_missing"


def test_list_rvc_models_needs_pth(tmp_path):
    cfg = {"home": str(tmp_path)}
    os.makedirs(tmp_path / "rvc-models" / "a")
    os.makedirs(tmp_path / "rvc-models" / "b")
    open(tmp_path / "rvc-models" / "b" / "b.pth", "wb").write(b"x")
    m = P.list_rvc_models(cfg)
    assert [x["name"] for x in m] == ["b"] and m[0]["index"] == ""


# ------------------------------------------------------------------ 整合：真的起一個伺服器（埠 9011）

def _free(port):
    s = socket.socket()
    try:
        s.bind(("127.0.0.1", port))
        return True
    except OSError:
        return False
    finally:
        s.close()


@pytest.mark.skipif(not _free(9011), reason="埠 9011 被佔用")
def test_real_http_server_on_9011(tmp_path):
    import httpx
    env = dict(os.environ, STUDIO_ENGINE="fake", STUDIO_HOME=str(tmp_path / "home"), STUDIO_WORK=str(tmp_path / "work"), STUDIO_CLOUD="0")
    env.pop("FAKE_SLEEP", None)
    env.pop("FAKE_FAIL", None)
    tok = subprocess.run([sys.executable, os.path.join(ROOT, "server.py"), "--show-token"], env=env, capture_output=True, text=True).stdout.strip()
    proc = subprocess.Popen([sys.executable, os.path.join(ROOT, "server.py"), "--port", "9011"], env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    try:
        base = "http://127.0.0.1:9011"
        for _ in range(100):
            try:
                if httpx.get(base + "/health", timeout=1).status_code == 401:
                    break
            except Exception:
                time.sleep(0.1)
        H = {"Authorization": "Bearer " + tok, "Origin": "http://127.0.0.1:9011"}
        r = httpx.options(base + "/jobs", headers={"Origin": SITE, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization"})
        assert r.status_code == 403 and "access-control-allow-origin" not in r.headers
        h = httpx.get(base + "/health", headers=H).json()
        assert h["ready"] and h["account"]["loggedIn"] is False
        song = tone_song(str(tmp_path / "s.wav"), seconds=8)
        ref = tone_ref(str(tmp_path / "r.wav"))
        r = httpx.post(base + "/jobs", headers=H, files={"song": open(song, "rb"), "reference": open(ref, "rb")}, data={"mode": "full", "semitones": "-12", "private": "1"})
        assert r.status_code == 202, r.text
        jid = r.json()["id"]
        for _ in range(300):
            j = httpx.get(base + "/jobs/" + jid, headers=H).json()
            if j["state"] in ("done", "failed"):
                break
            time.sleep(0.1)
        assert j["state"] == "done", j
        r = httpx.get(base + "/jobs/%s/result?part=mix" % jid, headers=H)
        assert r.status_code == 200 and r.content[4:8] == b"ftyp" and "access-control-allow-origin" not in r.headers
        assert httpx.delete(base + "/jobs/" + jid, headers=H).json()["deleted"]
        assert httpx.get(base + "/jobs/" + jid, headers=H).status_code == 404
        assert not os.listdir(tmp_path / "work" / "jobs")
        # 錄音室頁面：本機打得開（頁面裡沒有配對碼）；別的 Host 不行
        page = httpx.get(base + "/")
        assert page.status_code == 200 and "餘溫錄音室" in page.text and tok not in page.text
        assert httpx.get(base + "/", headers={"Host": "evil.example:9011"}).status_code == 403
    finally:
        proc.terminate()
        try:
            out = proc.communicate(timeout=5)[0].decode("utf-8", "replace")
        except Exception:
            proc.kill()
            out = ""
    assert "配對碼" in out and tok in out
