"""
餘溫錄音室 · 雲端信箱（電腦這一端）

她的電腦很少開、iPhone 也不裝 Tailscale：iPhone 上的餘溫把翻唱工作放進她自己 Supabase 專案裡的信箱
（Edge Function「studio」＋私人 Storage），這台電腦開機、錄音室啟動之後自己去拿，做完放回去。

  Account  用餘溫的帳號登入一次（email＋密碼，或 email 驗證碼），之後自己換新登入憑證。
           憑證只存在這台電腦：%LOCALAPPDATA%\\WarmthStudio\\account.json（Windows 用 DPAPI 加密，只有這個 Windows 帳號解得開）。
  Cloud    背景執行緒：每 15 秒去信箱看一次（心跳＋閒著就拿一個工作）；做工作時每幾秒回報進度；
           做完把結果放回信箱；她在 iPhone 上取消，下一次回報就停。電腦上直接做、勾了「放進信箱」的也放回去。

只用標準函式庫（urllib），不多裝套件。網路斷、信箱還沒架好、登入過期：都老實記在狀態裡（本機網頁看得到），不會讓錄音室當掉。
"""
import base64
import hashlib
import json
import os
import platform
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

import pipeline as P

# 公開設定（和網站上的 yowen-auth-config.js 是同一組；publishable key 本來就是公開的，不是祕密）
SUPABASE_URL = "https://lsgxrixqabdtlabjqyuz.supabase.co"
PUBLISHABLE_KEY = "sb_publishable_a2uhQo-ZoX7coK5-bk_RRw_JVDyamdb"
UA = "WarmthStudio"


class CloudError(Exception):
    def __init__(self, code, msg, status=0, detail=""):
        super().__init__(msg)
        self.code, self.msg, self.status, self.detail = code, msg, status, detail


class AuthExpired(CloudError):
    pass


# ---------------------------------------------------------------- 只有這個 Windows 帳號解得開的加密（DPAPI）

def _dpapi(data, protect):
    import ctypes
    from ctypes import wintypes

    class BLOB(ctypes.Structure):
        _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]
    buf = ctypes.create_string_buffer(data, len(data))
    src, out = BLOB(len(data), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char))), BLOB()
    crypt = ctypes.windll.crypt32
    fn = crypt.CryptProtectData if protect else crypt.CryptUnprotectData
    # 兩個函式的參數位置一樣；0x1＝不要跳出任何視窗
    if not fn(ctypes.byref(src), None, None, None, None, 0x1, ctypes.byref(out)):
        raise OSError("DPAPI failed")
    try:
        return ctypes.string_at(out.pbData, out.cbData)
    finally:
        ctypes.windll.kernel32.LocalFree(out.pbData)


def seal(obj):
    raw = json.dumps(obj).encode("utf-8")
    if os.name == "nt":
        try:
            return {"dpapi": base64.b64encode(_dpapi(raw, True)).decode("ascii")}
        except Exception:
            pass
    return {"plain": obj}


def unseal(d):
    if not isinstance(d, dict):
        return None
    if "dpapi" in d and os.name == "nt":
        try:
            return json.loads(_dpapi(base64.b64decode(d["dpapi"]), False).decode("utf-8"))
        except Exception:
            return None
    return d.get("plain") if isinstance(d.get("plain"), dict) else None


def mask_email(e):
    e = str(e or "")
    if "@" not in e:
        return e[:2] + "…" if e else ""
    a, b = e.split("@", 1)
    return (a[:2] + "…" if len(a) > 2 else a[:1] + "…") + "@" + b


# ---------------------------------------------------------------- HTTP

class Http:
    def __init__(self, timeout=30):
        self.timeout = timeout
        self.opener = urllib.request.build_opener()   # 照系統的 proxy 設定（no_proxy 也照）

    def call(self, method, url, body=None, headers=None, timeout=None, raw=None, ctype=None):
        h = {"User-Agent": UA}
        h.update(headers or {})
        data = None
        if raw is not None:
            data = raw
            h["Content-Type"] = ctype or "application/octet-stream"
        elif body is not None:
            data = json.dumps(body).encode("utf-8")
            h["Content-Type"] = "application/json"
        req = urllib.request.Request(url, data=data, method=method, headers=h)
        try:
            with self.opener.open(req, timeout=timeout or self.timeout) as r:
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            try:
                return e.code, e.read()
            except Exception:
                return e.code, b""
        except (urllib.error.URLError, OSError, TimeoutError) as e:
            raise CloudError("offline", "連不上雲端信箱：看看這台電腦有沒有連上網路。", 0, repr(e))

    @staticmethod
    def js(b):
        try:
            return json.loads(b.decode("utf-8")) if b else {}
        except Exception:
            return {}

    def download(self, url, path, cancel=None, max_bytes=60 * 1024 * 1024, hasher=None):
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        n = 0
        try:
            with self.opener.open(req, timeout=120) as r, open(path, "wb") as f:
                while True:
                    if cancel is not None and cancel.is_set():
                        raise P.Cancelled()
                    chunk = r.read(256 * 1024)
                    if not chunk:
                        break
                    n += len(chunk)
                    if n > max_bytes:
                        raise CloudError("too_big", "信箱裡的檔案太大了。")
                    if hasher is not None:
                        hasher.update(chunk)
                    f.write(chunk)
        except urllib.error.HTTPError as e:
            raise CloudError("download", "從信箱拿檔案失敗（%s）。" % e.code, e.code)
        except (urllib.error.URLError, OSError, TimeoutError) as e:
            if isinstance(e, P.Cancelled):
                raise
            raise CloudError("offline", "從信箱拿檔案時斷線了。", 0, repr(e))
        return n

    def upload(self, url, path, ctype, apikey):
        size = os.path.getsize(path)
        with open(path, "rb") as f:
            req = urllib.request.Request(url, data=f, method="PUT", headers={
                "User-Agent": UA, "Content-Type": ctype, "Content-Length": str(size), "x-upsert": "true", "apikey": apikey, "cache-control": "max-age=60"})
            try:
                with self.opener.open(req, timeout=600) as r:
                    r.read()
                    return r.status
            except urllib.error.HTTPError as e:
                raise CloudError("upload", "把結果放回信箱失敗（%s）。" % e.code, e.code, e.read()[:300].decode("utf-8", "replace"))
            except (urllib.error.URLError, OSError, TimeoutError) as e:
                raise CloudError("offline", "把結果放回信箱時斷線了。", 0, repr(e))


# ---------------------------------------------------------------- 登入

GOTRUE_MSG = {
    "invalid_credentials": "email 或密碼不對。",
    "invalid_grant": "email 或密碼不對。",
    "email_not_confirmed": "這個 email 還沒驗證：先到信箱點確認信。",
    "otp_expired": "驗證碼不對或過期了：再寄一次。",
    "over_request_rate_limit": "試太多次了，等一分鐘再試。",
    "over_email_send_rate_limit": "寄太多封了，等一分鐘再寄。",
    "otp_disabled": "這個 email 沒有餘溫帳號（電腦這邊不能註冊，請先在 iPhone 上註冊）。",
    "user_not_found": "這個 email 沒有餘溫帳號。",
}


class Account:
    def __init__(self, cfg, http=None):
        self.cfg = cfg
        self.http = http or Http()
        self.path = os.path.join(cfg["home"], "account.json")
        self.lock = threading.RLock()
        self.sess = None
        self.expired = False
        self.email = ""
        d = P.json_load(self.path, None)
        if isinstance(d, dict):
            self.email = d.get("email") or ""
            self.expired = bool(d.get("expired"))
            self.sess = unseal(d.get("session"))

    # 設定
    @property
    def base(self):
        return (self.cfg.get("supabase_url") or SUPABASE_URL).rstrip("/")

    @property
    def apikey(self):
        return self.cfg.get("supabase_key") or PUBLISHABLE_KEY

    def logged_in(self):
        return bool(self.sess and self.sess.get("refresh_token")) and not self.expired

    def status(self):
        with self.lock:
            return {"loggedIn": self.logged_in(), "expired": self.expired, "email": mask_email(self.email),
                    "userId": (self.sess or {}).get("user_id", "")[:8] if self.sess else "", "since": (self.sess or {}).get("since")}

    def _save(self):
        d = {"v": 1, "email": self.email, "expired": self.expired, "session": seal(self.sess) if self.sess else None}
        P.json_dump(self.path, d)
        try:
            os.chmod(self.path, 0o600)
        except Exception:
            pass

    def _gotrue(self, path, body):
        st, b = self.http.call("POST", self.base + "/auth/v1/" + path, body, {"apikey": self.apikey}, timeout=20)
        j = Http.js(b)
        if 200 <= st < 300:
            return j
        code = str(j.get("error_code") or j.get("error") or "")
        msg = GOTRUE_MSG.get(code) or ("登入失敗（%s）：%s" % (st, str(j.get("msg") or j.get("error_description") or j.get("message") or "")[:120]))
        raise CloudError(code or "auth", msg, st)

    def _take(self, j, email=None):
        if not j.get("access_token") or not j.get("refresh_token"):
            raise CloudError("auth", "登入的回應少了東西，再試一次。")
        u = j.get("user") or {}
        exp = j.get("expires_at") or (time.time() + float(j.get("expires_in") or 3600))
        with self.lock:
            since = (self.sess or {}).get("since") if self.sess and self.sess.get("user_id") == u.get("id") else None
            self.sess = {"access_token": j["access_token"], "refresh_token": j["refresh_token"], "expires_at": float(exp),
                         "user_id": str(u.get("id") or (self.sess or {}).get("user_id") or ""), "since": since or int(time.time())}
            if email or u.get("email"):
                self.email = email or u.get("email")
            self.expired = False
            self._save()

    def login_password(self, email, password):
        email = str(email or "").strip().lower()
        if "@" not in email or not password:
            raise CloudError("bad_input", "請輸入餘溫帳號的 email 和密碼。")
        self._take(self._gotrue("token?grant_type=password", {"email": email, "password": str(password)}), email)

    def send_code(self, email):
        email = str(email or "").strip().lower()
        if "@" not in email:
            raise CloudError("bad_input", "請輸入餘溫帳號的 email。")
        self._gotrue("otp", {"email": email, "create_user": False})

    def verify_code(self, email, code):
        email = str(email or "").strip().lower()
        code = re.sub(r"\D", "", str(code or ""))
        if "@" not in email or len(code) < 6:
            raise CloudError("bad_input", "請輸入信裡的 6 位數驗證碼。")
        self._take(self._gotrue("verify", {"type": "email", "email": email, "token": code}), email)

    def logout(self):
        with self.lock:
            self.sess, self.expired, self.email = None, False, ""
            try:
                os.remove(self.path)
            except OSError:
                pass

    def token(self, force=False):
        """拿現在能用的登入憑證；快過期就先換新。換不了（被登出、過期太久）丟 AuthExpired。"""
        with self.lock:
            if not self.sess or self.expired:
                raise AuthExpired("auth", "還沒登入餘溫帳號。" if not self.sess else "登入過期了：在錄音室頁面重新登入一次。")
            if not force and float(self.sess.get("expires_at") or 0) - time.time() > 90:
                return self.sess["access_token"]
            rt = self.sess["refresh_token"]
        st, b = self.http.call("POST", self.base + "/auth/v1/token?grant_type=refresh_token", {"refresh_token": rt}, {"apikey": self.apikey}, timeout=20)
        j = Http.js(b)
        if 200 <= st < 300 and j.get("access_token"):
            self._take(j)
            return self.sess["access_token"]
        if st in (400, 401, 403):
            with self.lock:
                self.expired = True
                self._save()
            raise AuthExpired("expired", "登入過期了：在錄音室頁面重新登入一次。", st)
        raise CloudError("offline", "換新登入憑證時連不上 Supabase（%s）。" % st, st)


# ---------------------------------------------------------------- 信箱

def pc_identity(home):
    p = os.path.join(home, "pc.json")
    d = P.json_load(p, {}) or {}
    if not re.match(r"^[\w.-]{8,64}$", str(d.get("id") or "")):
        d = {"id": "pc-" + uuid.uuid4().hex[:16], "created": int(time.time())}
        P.json_dump(p, d)
    return d["id"]


class Cloud:
    """背景執行緒：去雲端信箱拿工作、回報進度、放回結果。"""

    def __init__(self, studio, account, http=None):
        self.st = studio
        self.cfg = studio.cfg
        self.acc = account
        self.http = http or account.http
        self.pc_id = pc_identity(self.cfg["home"])
        self.stop = threading.Event()
        self.kick = threading.Event()
        self.lock = threading.Lock()          # 一次只跑一輪
        self.pending_cancel = {}               # 在電腦上取消的 iPhone 工作 → 下一輪告訴信箱
        self.state = {"enabled": bool(self.cfg.get("cloud", True)), "lastPoll": None, "lastOk": None, "error": None, "code": None,
                      "taken": 0, "sent": 0, "setup": None}
        self.thread = None

    # 設定
    @property
    def fn(self):
        return (self.cfg.get("cloud_url") or (self.acc.base + "/functions/v1/studio")).rstrip("/")

    def start(self):
        if not self.state["enabled"]:
            return
        self.thread = threading.Thread(target=self._loop, name="studio-cloud", daemon=True)
        self.thread.start()

    def shutdown(self):
        self.stop.set()
        self.kick.set()
        if self.thread:
            self.thread.join(5)

    def status(self):
        s = dict(self.state)
        s["pcId"] = self.pc_id
        s["pollSeconds"] = int(self.cfg.get("cloud_poll_seconds", 15))
        return s

    # 呼叫信箱
    def api(self, method, path, body=None):
        tok = self.acc.token()
        h = {"Authorization": "Bearer " + tok, "apikey": self.acc.apikey}
        st, b = self.http.call(method, self.fn + path, body, h, timeout=40)
        if st == 401:   # 憑證可能剛好過期：換新再試一次
            tok = self.acc.token(force=True)
            h["Authorization"] = "Bearer " + tok
            st, b = self.http.call(method, self.fn + path, body, h, timeout=40)
        j = Http.js(b)
        if st == 401:
            raise AuthExpired("auth", j.get("error") or "雲端信箱說這個登入不能用了：重新登入一次。", st)
        if st == 404 and not j.get("code"):
            raise CloudError("missing", "雲端信箱還沒架好（Supabase 上找不到「studio」函式）。", st)
        if st >= 500 and j.get("code") in ("no_table", "no_bucket", "no_service", "no_users"):
            raise CloudError(j["code"], j.get("error") or "雲端信箱還沒架好。", st)
        if st >= 400 and not (st == 409 and j.get("canceled")):
            raise CloudError(j.get("code") or "server", j.get("error") or "雲端信箱回了錯誤（%s）。" % st, st)
        return st, j

    # 主迴圈
    def _loop(self):
        fails = 0
        while not self.stop.is_set():
            wait = float(self.cfg.get("cloud_poll_seconds", 15))
            if self.acc.logged_in():
                try:
                    busy = self.tick()
                    fails = 0
                    if busy:
                        wait = float(self.cfg.get("cloud_busy_seconds", 3))
                except AuthExpired as e:
                    self._err(e)
                except CloudError as e:
                    self._err(e)
                    fails += 1
                    wait = min(300.0, wait * (1.5 ** min(fails, 6)))
                except Exception as e:  # 不讓信箱的意外把錄音室弄倒
                    self._err(CloudError("internal", "去雲端信箱時出了問題。", 0, repr(e)))
                    fails += 1
            self.kick.wait(wait)
            self.kick.clear()

    def _err(self, e):
        self.state.update({"error": e.msg, "code": e.code, "lastPoll": time.time()})
        if e.code in ("no_table", "no_bucket", "no_service", "no_users", "missing"):
            self.state["setup"] = e.code

    def pc_info(self, busy):
        h = self.st.health()
        return {"id": self.pc_id, "name": platform.node()[:60], "version": h.get("version"), "gpu": h.get("gpu"),
                "ready": bool(h.get("ready")), "busy": busy, "rvc": (h.get("engines") or {}).get("rvc", {}).get("models", [])}

    def tick(self):
        """跑一輪：先處理手上的（取消、回報、放回結果），再看要不要拿新的。回傳 True＝手上還有事，等幾秒就再來。"""
        with self.lock:
            st = self.st
            for cid in list(self.pending_cancel):
                self.api("POST", "/pc/jobs/%s/fail" % cid, {"pc": {"id": self.pc_id}, "error": {"code": "canceled_pc", "msg": "在電腦上取消了。"}})
                self.pending_cancel.pop(cid, None)
            with st.lock:
                jobs = list(st.jobs.values())
            for j in jobs:
                c = getattr(j, "cloud", None)
                if not c or c.get("sent"):
                    continue
                if c["origin"] == "phone":
                    if j.state in ("queued", "running"):
                        self._push(j)
                    elif j.state == "done":
                        self._deliver(j)
                    elif j.state == "failed":
                        self._report_fail(j)
                    elif j.state == "cancelled":
                        c["sent"] = True
                elif c["origin"] == "local" and j.state == "done":
                    self._deliver(j)
            with st.lock:
                jobs = list(st.jobs.values())
            busy_local = any(j.state in ("queued", "running") for j in jobs)
            active = [j.cloud["id"] for j in jobs if getattr(j, "cloud", None) and j.cloud.get("id") and not j.cloud.get("sent")]
            active += list(self.pending_cancel)
            want = (not busy_local) and st.ready_for_cloud() and not self.stop.is_set()
            _, r = self.api("POST", "/pc/poll", {"pc": self.pc_info(busy_local), "want": want, "active": active})
            self.state.update({"lastPoll": time.time(), "lastOk": time.time(), "error": None, "code": None, "setup": "ok"})
            if r.get("job"):
                self._take(r)
            with st.lock:
                return any(getattr(j, "cloud", None) and not j.cloud.get("sent") for j in st.jobs.values())

    # 拿一個工作
    def _take(self, r):
        jd, inputs, names = r["job"], r.get("inputs") or {}, r.get("names") or {}
        o = jd.get("opts") or {}
        semi = o.get("semitones", 0)
        opts = {"mode": "full" if o.get("mode") == "full" else "preview", "engine": "rvc" if o.get("engine") == "rvc" else "seedvc",
                "semitones": "auto" if semi == "auto" else max(-12, min(12, int(semi or 0))), "steps": int(self.cfg["diffusion_steps"]),
                "preview_start": o.get("previewStart"), "rvc_model": str(o.get("rvcModel") or ""), "title": str(jd.get("title") or "")[:80],
                "vocal_db": float(o.get("vocalDb") or 0), "char_name": str(o.get("charName") or "")[:40], "char_id": str(o.get("charId") or "")[:64]}
        j = self.st.submit(opts, force=True)
        j.cloud = {"id": jd["id"], "origin": "phone", "sent": False, "push": 0, "last": None, "tries": 0}
        self.state["taken"] += 1
        try:
            ext = os.path.splitext(names.get("song") or "")[1].lower()
            ext = ext if re.match(r"^\.[a-z0-9]{1,5}$", ext) else ".bin"
            opts["song_path"] = os.path.join(j.dir, "song_in" + ext)
            h = hashlib.sha256()
            self.http.download(inputs["song"], opts["song_path"], j.cancel, max_bytes=int(self.cfg["max_upload_mb"]) * 1024 * 1024, hasher=h)
            opts["sha"] = h.hexdigest()
            if inputs.get("ref"):
                opts["ref_path"] = os.path.join(j.dir, "ref_in.bin")
                self.http.download(inputs["ref"], opts["ref_path"], j.cancel, max_bytes=20 * 1024 * 1024)
                self.st.keep_ref(opts["ref_path"], opts["char_id"], opts["char_name"], os.path.splitext(names.get("ref") or "")[1])
        except (CloudError, P.Cancelled, OSError, KeyError):
            # 沒拿到檔：放手，下一輪不把它列在「在做」裡，信箱就會放回排隊
            j.cloud["sent"] = True
            self.st.delete(j, quiet=True)
            raise
        err = self.st.precheck(opts)
        if err:
            j.state = "failed"
            j.error = {"code": err[0], "msg": err[1], "detail": ""}
            j.finished = time.time()
            self._report_fail(j)
            return
        self.st.enqueue(j)
        self.kick.set()

    # 回報進度（有變化 3 秒一次；沒變化一分鐘一次當心跳）
    def _push(self, j):
        c = j.cloud
        v = self.st.view(j)
        prog = {"stage": "queue" if j.state == "queued" else (v["stage"] or "prepare"), "frac": v["stageProgress"], "eta": v["eta"], "note": v["note"] or "",
                "stages": [{"key": s["key"], "state": s["state"], "sec": s["sec"]} for s in v["stages"]]}
        sig = json.dumps([prog["stage"], prog["frac"], [s["state"] for s in prog["stages"]]])
        now = time.time()
        if c.get("push"):
            since = now - c["push"]
            if since < 2.5 or (sig == c.get("last") and since < 60):
                return
        _, r = self.api("POST", "/pc/jobs/%s/progress" % c["id"], {"pc": {"id": self.pc_id}, "progress": prog})
        c["push"], c["last"] = now, sig
        if r.get("canceled"):
            c["sent"] = True
            self.st.delete(j, quiet=True)

    # 做好了：放回信箱
    def _deliver(self, j):
        c = j.cloud
        if c["origin"] == "local" and not c.get("id"):
            o = j.opts
            _, r = self.api("POST", "/pc/jobs", {"pc": {"id": self.pc_id}, "private": True, "title": o.get("title") or "", "charName": o.get("char_name") or "",
                                                 "charId": o.get("char_id") or "", "mode": o["mode"], "semitones": j.semitones_used if j.semitones_used is not None else 0,
                                                 "engine": o["engine"], "rvcModel": o.get("rvc_model") or ""})
            c["id"] = r["job"]["id"]
        parts = {k: {"size": os.path.getsize(p)} for k, p in j.outputs.items() if os.path.isfile(p)}
        try:
            st, r = self.api("POST", "/pc/jobs/%s/upload" % c["id"], {"pc": {"id": self.pc_id}, "parts": parts})
            if r.get("canceled"):
                self._finish_sent(j)
                return
            for k, url in (r.get("upload") or {}).items():
                self.http.upload(url, j.outputs[k], "audio/mp4", self.acc.apikey)
            st, r = self.api("POST", "/pc/jobs/%s/done" % c["id"], {"pc": {"id": self.pc_id}, "result": {
                "seconds": j.seconds, "semitonesUsed": j.semitones_used, "note": j.note or "", "songSeconds": j.song_seconds,
                "previewStart": j.opts.get("preview_start_used"), "engine": j.opts.get("engine"), "pcName": platform.node()[:60]}})
        except CloudError as e:
            c["tries"] = c.get("tries", 0) + 1
            c["error"] = e.msg
            if c["tries"] >= 5 and c["origin"] == "phone":
                self._report_fail(j, ("upload", "做好了，但放不回雲端信箱（%s）。" % e.msg))
            raise
        c["error"] = None
        self.state["sent"] += 1
        self._finish_sent(j)

    def _finish_sent(self, j):
        j.cloud["sent"] = True
        j.cloud["sentAt"] = time.time()
        if j.cloud["origin"] == "phone":   # iPhone 的工作：結果已經在信箱，電腦上不留
            self.st.delete(j, quiet=True)

    def _report_fail(self, j, err=None):
        code, msg = err or ((j.error or {}).get("code") or "failed", (j.error or {}).get("msg") or "電腦這次沒有做出來。")
        self.api("POST", "/pc/jobs/%s/fail" % j.cloud["id"], {"pc": {"id": self.pc_id}, "error": {"code": code, "msg": msg}})
        j.cloud["sent"] = True
        self.st.delete(j, quiet=True)

    def cancel_remote(self, j):
        """她在電腦上取消了 iPhone 送來的工作：下一輪告訴信箱（標成失敗，iPhone 看得到原因）。"""
        c = getattr(j, "cloud", None)
        if c and c["origin"] == "phone" and c.get("id") and not c.get("sent"):
            c["sent"] = True
            self.pending_cancel[c["id"]] = time.time()
            self.kick.set()
