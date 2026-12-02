"""雲端信箱（電腦這一端）的整合測試：起一個假的 Supabase（Node 跑「真的」supabase/functions/studio/index.ts），
錄音室用假引擎，iPhone 那一端用 HTTP 直接扮演。需要 node（22 以上，支援 --experimental-strip-types）和 ffmpeg。

  cd tools/pc-studio && python -m pytest -q tests/test_cloud.py
"""
import json
import os
import re
import shutil
import subprocess
import time
import urllib.request

import pytest

from conftest import ROOT, server, submit, tone_ref, tone_song, wait_job
import cloudbox as C

FAKE = os.path.join(ROOT, "cloud-test", "fake-supabase.mjs")
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(not NODE, reason="沒有 node")


def _http(method, url, body=None, headers=None, raw=None, ctype=None):
    h = dict(headers or {})
    data = None
    if raw is not None:
        data, h["Content-Type"] = raw, ctype or "application/octet-stream"
    elif body is not None:
        data, h["Content-Type"] = json.dumps(body).encode(), "application/json"
    req = urllib.request.Request(url, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            b = r.read()
            st = r.status
    except urllib.error.HTTPError as e:
        b, st = e.read(), e.code
    try:
        return st, json.loads(b) if b else None
    except ValueError:
        return st, b


@pytest.fixture(scope="module")
def fake():
    p = subprocess.Popen([NODE, "--experimental-strip-types", "--no-warnings", FAKE, "--port", "0"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    line = p.stdout.readline()
    m = re.search(r"(http://127\.0\.0\.1:\d+)", line or "")
    if not m:
        p.kill()
        pytest.skip("假 Supabase 起不來：%s" % line)
    yield {"url": m.group(1), "fn": m.group(1) + "/functions/v1/studio", "pub": "sb_publishable_test", "proc": p}
    p.terminate()
    p.wait(5)


@pytest.fixture
def box(fake, studio_env, monkeypatch):
    """乾淨的信箱＋一台假引擎錄音室（雲端打開，但背景執行緒不啟動：測試自己一輪一輪跑 tick）＋一支「iPhone」。"""
    _http("POST", fake["url"] + "/__test/reset", {})
    cfg = studio_env["make"](cloud=True, supabase_url=fake["url"], supabase_key=fake["pub"])
    st = server.Studio(cfg)
    st.cloud.state["enabled"] = False      # 不開背景執行緒
    st.start()
    sess = _http("POST", fake["url"] + "/__test/session", {"email": "me@example.com"})[1]

    class Phone:
        H = {"apikey": fake["pub"], "Authorization": "Bearer " + sess["access_token"]}

        def call(self, method, path, body=None):
            return _http(method, fake["fn"] + path, body, self.H)

        def send(self, song, ref=None, **o):
            body = {"private": True, "title": "晴天", "charId": "char_1", "charName": "韓瑞俊", "mode": "preview", "semitones": 0,
                    "song": {"name": os.path.basename(song), "size": os.path.getsize(song), "type": "audio/wav"}}
            if ref:
                body["ref"] = {"name": "ref.wav", "size": os.path.getsize(ref), "type": "audio/wav"}
            body.update(o)
            s, j = self.call("POST", "/jobs", body)
            assert s == 201, j
            for k, path in (("song", song), ("ref", ref)):
                if path:
                    s2, _ = _http("PUT", j["upload"][k], raw=open(path, "rb").read(), ctype="audio/wav", headers={"apikey": fake["pub"], "x-upsert": "true"})
                    assert s2 == 200
            s, q = self.call("POST", "/jobs/%s/queue" % j["job"]["id"])
            assert s == 200 and q["job"]["status"] == "queued", q
            return j["job"]["id"]

        def job(self, jid):
            return self.call("GET", "/jobs/" + jid)

    def state():
        return _http("GET", fake["url"] + "/__test/state")[1]

    def login():
        st.account.login_password("me@example.com", "test-pass-1")

    yield {"st": st, "cfg": cfg, "phone": Phone(), "state": state, "login": login, "fake": fake, "tmp": studio_env["tmp"], "log": studio_env["log"]}
    st.shutdown()


def wait_local(st, pred, timeout=60):
    t0 = time.time()
    while time.time() - t0 < timeout:
        with st.lock:
            js = list(st.jobs.values())
        if pred(js):
            return js
        time.sleep(0.1)
    raise AssertionError("等不到：%s" % [(j.id, j.state) for j in js])


# ------------------------------------------------------------------ 登入

def test_login_password_refresh_expire_logout(box):
    acc = box["st"].account
    with pytest.raises(C.CloudError) as e:
        acc.login_password("me@example.com", "wrong-pass")
    assert e.value.msg == "email 或密碼不對。" and not acc.logged_in()
    box["login"]()
    assert acc.logged_in() and acc.status()["email"] == "m…@example.com"
    raw = open(acc.path, encoding="utf-8").read()
    assert "test-pass-1" not in raw                       # 密碼不存
    if os.name != "nt":
        assert oct(os.stat(acc.path).st_mode)[-3:] == "600"
    # 重開錄音室：還是登入著
    assert C.Account(box["cfg"]).logged_in()
    # 存取憑證過期：自己換新（refresh token 會輪換）
    old_rt = acc.sess["refresh_token"]
    _http("POST", box["fake"]["url"] + "/__test/expire-access", {})
    acc.sess["expires_at"] = 0
    tok = acc.token()
    assert tok and acc.sess["refresh_token"] != old_rt
    # 被登出（refresh token 失效）：老實說「登入過期」，不會一直重試
    _http("POST", box["fake"]["url"] + "/__test/revoke-refresh", {})
    acc.sess["expires_at"] = 0
    with pytest.raises(C.AuthExpired):
        acc.token()
    assert acc.status()["expired"] and not acc.logged_in()
    assert C.Account(box["cfg"]).status()["expired"]       # 重開也記得
    box["login"]()
    assert acc.logged_in() and not acc.status()["expired"]
    acc.logout()
    assert not os.path.exists(acc.path) and not acc.logged_in()


def test_login_with_email_code(box):
    acc = box["st"].account
    acc.send_code("me@example.com")
    code = _http("GET", box["fake"]["url"] + "/__test/otp?email=me@example.com")[1]["code"]
    with pytest.raises(C.CloudError) as e:
        acc.verify_code("me@example.com", "000000" if code != "000000" else "111111")
    assert "驗證碼" in e.value.msg
    acc.send_code("me@example.com")
    code = _http("GET", box["fake"]["url"] + "/__test/otp?email=me@example.com")[1]["code"]
    acc.verify_code("me@example.com", code)
    assert acc.logged_in()
    with pytest.raises(C.CloudError) as e:
        acc.send_code("nobody@example.com")
    assert "沒有餘溫帳號" in e.value.msg


def test_account_routes(box):
    from fastapi.testclient import TestClient
    st = box["st"]
    with TestClient(server.create_app(box["cfg"], st), base_url="http://127.0.0.1:9011", client=("127.0.0.1", 5000)) as c:
        H = {"Authorization": "Bearer " + st.pair.token}
        r = c.post("/account/login", headers=H, json={"email": "me@example.com", "password": "nope"})
        assert r.status_code == 400 and r.json()["msg"] == "email 或密碼不對。"
        r = c.post("/account/login", headers=H, json={"email": "me@example.com", "password": "test-pass-1"})
        assert r.status_code == 200 and r.json()["account"]["loggedIn"] is True
        assert c.get("/health", headers=H).json()["account"]["loggedIn"]
        r = c.post("/account/logout", headers=H)
        assert r.json()["account"]["loggedIn"] is False


# ------------------------------------------------------------------ iPhone 送來的工作

def test_phone_job_round_trip(box, monkeypatch):
    st, ph = box["st"], box["phone"]
    box["login"]()
    song = tone_song(str(box["tmp"] / "song.wav"), seconds=40)
    ref = tone_ref(str(box["tmp"] / "ref.wav"), hz=140)
    jid = ph.send(song, ref, semitones="auto")
    s, j = ph.call("GET", "/status")
    assert j["pcs"] == [] and j["jobs"][0]["status"] == "queued"
    monkeypatch.setenv("FAKE_SLEEP", "0.8")       # 慢一點，才看得到進度
    st.cloud.tick()                                # 心跳＋拿工作
    s, j = ph.call("GET", "/status")
    assert j["pcs"][0]["online"] and j["pcs"][0]["info"]["ready"] and j["jobs"][0]["status"] == "running"
    js = wait_local(st, lambda js: any(x.state == "running" and x.stage in ("separate", "convert") for x in js))
    local = js[0]
    assert local.cloud["id"] == jid and local.opts["char_name"] == "韓瑞俊" and local.opts["semitones"] == "auto"
    st.cloud.tick()                                # 回報進度
    s, g = ph.job(jid)
    assert g["job"]["progress"]["stage"] in ("separate", "convert", "mix"), g
    wait_local(st, lambda js: js and js[0].state == "done")
    st.cloud.tick()                                # 放回結果
    s, g = ph.job(jid)
    assert g["job"]["status"] == "done", g
    assert g["job"]["result"]["semitonesUsed"] == -12 and g["job"]["result"]["seconds"] == pytest.approx(30, abs=0.5)
    assert set(g["downloads"]) == {"mix", "vocals", "inst"}
    s, mix = _http("GET", g["downloads"]["mix"])
    assert s == 200 and mix[4:8] == b"ftyp"
    names = sorted(o["path"].rsplit("/", 1)[1] for o in box["state"]()["objects"])
    assert names == ["inst.m4a", "mix.m4a", "vocals.m4a"], "歌檔和參考音做完就刪"
    # 電腦上不留：工作和資料夾都清掉；TA 的參考音留一份給錄音室頁面重用
    assert not st.jobs and not os.listdir(st.jobs_dir)
    assert [r["name"] for r in st.list_refs()] == ["韓瑞俊"]
    assert st.cloud.status()["sent"] == 1 and st.cloud.status()["error"] is None
    # iPhone 存好了：刪掉 → 信箱也空了
    ph.call("DELETE", "/jobs/" + jid)
    assert box["state"]()["objects"] == []


def test_one_at_a_time_and_waits_while_busy(box, monkeypatch):
    st, ph = box["st"], box["phone"]
    box["login"]()
    song = tone_song(str(box["tmp"] / "song.wav"), seconds=10)
    ref = tone_ref(str(box["tmp"] / "ref.wav"))
    a, b = ph.send(song, ref), ph.send(song, ref)
    monkeypatch.setenv("FAKE_SLEEP", "0.5")
    st.cloud.tick()
    st.cloud.tick()
    with st.lock:
        assert len(st.jobs) == 1, "手上有一個就不再拿"
    assert ph.job(b)[1]["job"]["status"] == "queued"
    wait_local(st, lambda js: js and js[0].state == "done")
    st.cloud.tick()       # 放回 a，接著拿 b
    assert ph.job(a)[1]["job"]["status"] == "done"
    assert ph.job(b)[1]["job"]["status"] == "running"


def test_cancel_on_phone_stops_the_pc(box, monkeypatch):
    st, ph = box["st"], box["phone"]
    box["login"]()
    song = tone_song(str(box["tmp"] / "song.wav"), seconds=10)
    ref = tone_ref(str(box["tmp"] / "ref.wav"))
    jid = ph.send(song, ref)
    monkeypatch.setenv("FAKE_SLEEP", "3")
    st.cloud.tick()
    wait_local(st, lambda js: js and js[0].state == "running")
    assert ph.call("DELETE", "/jobs/" + jid)[1]["was"] == "running"
    st.cloud.tick()
    wait_local(st, lambda js: not js, timeout=15)
    assert not os.listdir(st.jobs_dir)
    assert box["state"]()["objects"] == []


def test_cancel_on_pc_tells_the_phone(box, monkeypatch):
    st, ph = box["st"], box["phone"]
    box["login"]()
    song = tone_song(str(box["tmp"] / "song.wav"), seconds=10)
    ref = tone_ref(str(box["tmp"] / "ref.wav"))
    jid = ph.send(song, ref)
    monkeypatch.setenv("FAKE_SLEEP", "3")
    st.cloud.tick()
    js = wait_local(st, lambda js: js and js[0].state == "running")
    st.delete(js[0])                               # 她在電腦上按了取消
    st.cloud.tick()
    s, g = ph.job(jid)
    assert g["job"]["status"] == "failed" and g["job"]["error"]["msg"] == "在電腦上取消了。", g
    st.cloud.tick()
    assert ph.job(jid)[1]["job"]["status"] == "failed", "不會被放回排隊又做一次"


def test_failed_job_is_reported_and_files_removed(box, monkeypatch):
    st, ph = box["st"], box["phone"]
    box["login"]()
    song = tone_song(str(box["tmp"] / "song.wav"), seconds=10)
    ref = tone_ref(str(box["tmp"] / "ref.wav"))
    jid = ph.send(song, ref)
    monkeypatch.setenv("FAKE_FAIL", "vram_convert")
    st.cloud.tick()
    wait_local(st, lambda js: js and js[0].state == "failed")
    st.cloud.tick()
    s, g = ph.job(jid)
    assert g["job"]["status"] == "failed" and "顯示卡" in g["job"]["error"]["msg"], g
    assert box["state"]()["objects"] == [] and not st.jobs


def test_rvc_job_without_model_fails_honestly(box):
    st, ph = box["st"], box["phone"]
    box["login"]()
    song = tone_song(str(box["tmp"] / "song.wav"), seconds=5)
    jid = ph.send(song, None, engine="rvc", rvcModel="小雨")
    st.cloud.tick()
    s, g = ph.job(jid)
    assert g["job"]["status"] == "failed" and "小雨" in g["job"]["error"]["msg"], g


# ------------------------------------------------------------------ 電腦上做的翻唱放回信箱

def test_local_job_shared_to_mailbox(box):
    from fastapi.testclient import TestClient
    st, ph = box["st"], box["phone"]
    box["login"]()
    with TestClient(server.create_app(box["cfg"], st), base_url="http://127.0.0.1:9011", client=("127.0.0.1", 5000)) as c:
        c.H = {"Authorization": "Bearer " + st.pair.token}
        song = tone_song(str(box["tmp"] / "song.wav"), seconds=10)
        ref = tone_ref(str(box["tmp"] / "ref.wav"))
        r = submit(c, song, ref, share="1", title="小幸運", charName="韓瑞俊", mode="full")
        assert r.status_code == 202 and r.json()["cloud"] == {"state": "waiting"}
        j = wait_job(c, r.json()["id"])
        assert j["state"] == "done"
        st.cloud.tick()
        j = c.get("/jobs/" + j["id"], headers=c.H).json()
        assert j["cloud"]["state"] == "sent" and j["origin"] == "local", j
        assert c.get("/jobs/%s/result" % j["id"], headers=c.H).status_code == 200, "電腦上還聽得到"
    s, stt = ph.call("GET", "/status")
    mine = stt["jobs"][0]
    assert mine["origin"] == "pc" and mine["status"] == "done" and mine["title"] == "小幸運" and mine["opts"]["charName"] == "韓瑞俊"
    assert ph.job(mine["id"])[1]["downloads"]["mix"]


# ------------------------------------------------------------------ 出狀況時老實說

def test_mailbox_down_not_set_up_and_offline(box):
    st = box["st"]
    box["login"]()
    _http("POST", box["fake"]["url"] + "/__test/down", {"on": True})
    with pytest.raises(C.CloudError) as e:
        st.cloud.tick()
    assert "503" in e.value.msg
    _http("POST", box["fake"]["url"] + "/__test/down", {"on": False})
    _http("POST", box["fake"]["url"] + "/__test/tables", {"on": False})
    try:
        with pytest.raises(C.CloudError) as e:
            st.cloud.tick()
        assert e.value.code == "no_table" and "setup.sql" in e.value.msg
    finally:
        _http("POST", box["fake"]["url"] + "/__test/tables", {"on": True})
    st.cfg["cloud_url"] = "http://127.0.0.1:9/functions/v1/studio"
    with pytest.raises(C.CloudError) as e:
        st.cloud.tick()
    assert e.value.code == "offline" and "網路" in e.value.msg


def test_background_thread_end_to_end(fake, studio_env):
    """真的讓背景執行緒自己跑：iPhone 放工作 → 幾秒內電腦做完放回去。登入過期時狀態老實顯示。"""
    _http("POST", fake["url"] + "/__test/reset", {})
    cfg = studio_env["make"](cloud=True, supabase_url=fake["url"], supabase_key=fake["pub"], cloud_poll_seconds=0.3, cloud_busy_seconds=0.2)
    st = server.Studio(cfg)
    st.account.login_password("me@example.com", "test-pass-1")
    st.start()
    try:
        sess = _http("POST", fake["url"] + "/__test/session", {"email": "me@example.com"})[1]
        H = {"apikey": fake["pub"], "Authorization": "Bearer " + sess["access_token"]}
        song = tone_song(str(studio_env["tmp"] / "song.wav"), seconds=8)
        ref = tone_ref(str(studio_env["tmp"] / "ref.wav"))
        s, j = _http("POST", fake["fn"] + "/jobs", {"private": True, "title": "x", "mode": "full", "song": {"name": "s.wav", "size": os.path.getsize(song)},
                                                    "ref": {"name": "r.wav", "size": os.path.getsize(ref)}}, H)
        for k, p in (("song", song), ("ref", ref)):
            _http("PUT", j["upload"][k], raw=open(p, "rb").read(), ctype="audio/wav", headers={"apikey": fake["pub"]})
        jid = j["job"]["id"]
        _http("POST", fake["fn"] + "/jobs/%s/queue" % jid, {}, H)
        t0 = time.time()
        while time.time() - t0 < 40:
            g = _http("GET", fake["fn"] + "/jobs/" + jid, None, H)[1]
            if g["job"]["status"] in ("done", "failed"):
                break
            time.sleep(0.2)
        assert g["job"]["status"] == "done", g
        _http("POST", fake["url"] + "/__test/revoke-refresh", {})
        st.account.sess["expires_at"] = 0      # 讓它下一輪就去換新（信箱那邊的登入快取還有幾分鐘）
        t0 = time.time()
        while time.time() - t0 < 10 and not st.account.status()["expired"]:
            time.sleep(0.1)
        assert st.account.status()["expired"] and st.health()["cloud"]["error"]
    finally:
        st.shutdown()
