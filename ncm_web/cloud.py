#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ncm_web 雲端唯讀版（給餘溫網站的「雲端音樂」公開播放器用）

  PORT=10000 python3 cloud.py

和本機版 server.py 的差別
  - 聽 0.0.0.0:$PORT，放在雲端平台（Render、Zeabur、Railway、自己的主機＋Docker）後面
  - 只有五個唯讀接口：/api/health、/api/status、/api/search、/api/playurl、/api/lyric
    沒有掃碼登入、貼 Cookie、登出、遙控、目前播放——這些只在本機版
  - 只回應白名單網站（NCM_ALLOW_ORIGINS）的跨來源請求；每個 IP、整台各有頻率上限；相同查詢短暫快取
  - /api/status 一律回「沒登入」，不會把帳號資料給任何人

搜尋、取地址、歌詞的做法直接用 server.py 的，這裡不重寫。只用 Python 標準函式庫。
這是非官方介面，僅供個人專案自用；介面可能隨時變動或被風控。

環境變數
  PORT                 監聽埠（平台通常會給；預設 10000）
  NCM_ALLOW_ORIGINS    允許呼叫的網站，逗號分隔。預設 https://watermelon0307.github.io
  NCM_RATE_IP          每個 IP 每分鐘幾次（預設 90）
  NCM_RATE_ALL         整台每分鐘幾次（預設 900）
  MUSIC_U              （可不填）網易雲登入 Cookie。填了之後，任何打開網站的人都是用「你的帳號」取播放地址，
                       帳號有被風控的風險；只填在平台的環境變數／Secret，不要寫進檔案或貼到任何地方。
"""

import json
import os
import sys
import threading
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import server as S  # noqa: E402  本機版：weapi 加密、上游請求、搜尋／地址／歌詞

HOST = "0.0.0.0"
PORT = int(os.environ.get("PORT") or os.environ.get("NCM_PORT") or "10000")
ORIGINS = set(
    o.strip().rstrip("/")
    for o in os.environ.get("NCM_ALLOW_ORIGINS", "https://watermelon0307.github.io").split(",")
    if o.strip()
)
RATE_IP = max(1, int(os.environ.get("NCM_RATE_IP", "90") or 90))
RATE_ALL = max(1, int(os.environ.get("NCM_RATE_ALL", "900") or 900))

# 雲端不寫 Cookie 檔（容器檔案系統是暫時的，也不該把登入態落地）；有給 MUSIC_U 才帶登入態
S.JAR.save = lambda: None
_mu = (os.environ.get("MUSIC_U") or "").strip()
if _mu:
    S.JAR.replace(_mu if "=" in _mu else "MUSIC_U=" + _mu)
else:
    S.JAR.clear()
del _mu


# ───────────── 頻率上限（每分鐘、滑動視窗） ─────────────
_rate_lock = threading.Lock()
_hits = {}        # ip -> [時間戳…]
_all_hits = []


def _rate_ok(ip):
    now = time.time()
    with _rate_lock:
        while _all_hits and now - _all_hits[0] > 60:
            _all_hits.pop(0)
        mine = _hits.setdefault(ip, [])
        while mine and now - mine[0] > 60:
            mine.pop(0)
        if len(_hits) > 5000:  # 不讓這張表無限長大
            for k in [k for k, v in _hits.items() if not v or now - v[-1] > 60]:
                del _hits[k]
        if len(mine) >= RATE_IP or len(_all_hits) >= RATE_ALL:
            return False
        mine.append(now)
        _all_hits.append(now)
        return True


# ───────────── 短暫快取：少打上游，也降低被風控的機會 ─────────────
_cache_lock = threading.Lock()
_cache = {}       # key -> (到期時間, 結果)
_TTL = {"/api/search": 120, "/api/lyric": 6 * 3600, "/api/playurl": 240}   # 播放地址本身約二十分鐘過期


def _cached(path, key, fn):
    now = time.time()
    k = path + "?" + key
    with _cache_lock:
        hit = _cache.get(k)
        if hit and hit[0] > now:
            return hit[1]
    out = fn()
    ok = not (path == "/api/playurl" and not out.get("url"))   # 取不到地址的不存，下一次再問
    if ok:
        with _cache_lock:
            if len(_cache) > 2000:
                for old in [c for c, v in _cache.items() if v[0] <= now] or list(_cache)[:500]:
                    _cache.pop(old, None)
            _cache[k] = (now + _TTL[path], out)
    return out


def _search(q):
    kw = str(q.get("q", "")).strip()[:80]
    limit = max(1, min(int(q.get("limit", 30) or 30), 50))
    offset = max(0, min(int(q.get("offset", 0) or 0), 500))
    return _cached("/api/search", "%s|%d|%d" % (kw, limit, offset), lambda: S.api_search({"q": kw, "limit": limit, "offset": offset}))


def _playurl(q):
    sid = str(q.get("id", "")).strip()
    if not sid.isdigit() or len(sid) > 14:
        return {"url": None, "message": "id 不正確"}
    level = q.get("level", "exhigh")
    if level not in ("standard", "higher", "exhigh"):   # 公開服務不給無損（流量大）
        level = "exhigh"
    return _cached("/api/playurl", sid + "|" + level, lambda: S.api_playurl({"id": sid, "level": level}))


def _lyric(q):
    sid = str(q.get("id", "")).strip()
    if not sid.isdigit() or len(sid) > 14:
        return {"lrc": "", "tlyric": ""}
    return _cached("/api/lyric", sid, lambda: S.api_lyric({"id": sid}))


ROUTES = {
    "/api/health": lambda q: {"ok": True, "public": True},
    "/api/status": lambda q: {"loggedIn": False, "public": True},   # 不透露帳號
    "/api/search": _search,
    "/api/playurl": _playurl,
    "/api/lyric": _lyric,
}
OPEN_PATHS = ("/api/health", "/health", "/")   # 不用白名單來源也能看（平台的健康檢查、自己用瀏覽器確認）


class Handler(BaseHTTPRequestHandler):
    server_version = "ncm_web-cloud/1.0"
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        sys.stdout.write("%s %s\n" % (time.strftime("%H:%M:%S"), fmt % args))
        sys.stdout.flush()

    def _ip(self):
        fwd = self.headers.get("X-Forwarded-For", "")
        return (fwd.split(",")[0].strip() if fwd else "") or self.client_address[0]

    def _origin(self):
        o = (self.headers.get("Origin") or "").rstrip("/")
        return o if o in ORIGINS else None

    def _send(self, status, obj, origin=None, extra=None):
        body = b"" if obj is None else json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        if obj is not None:
            self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Vary", "Origin")
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD" and body:
            self.wfile.write(body)

    def do_OPTIONS(self):
        origin = self._origin()
        if not origin:
            return self._send(403, {"error": "forbidden"})
        self._send(204, None, origin, {
            "Access-Control-Allow-Methods": "GET, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Max-Age": "600",
        })

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        origin = self._origin()
        if path in ("/", "/health"):
            return self._send(200, {"ok": True, "service": "ncm_web cloud (read-only)"}, origin)
        fn = ROUTES.get(path)
        if not fn:
            return self._send(404, {"error": "not found"}, origin)
        if path not in OPEN_PATHS and not origin:
            return self._send(403, {"error": "這個服務只給餘溫網站使用"})
        if path not in OPEN_PATHS and not _rate_ok(self._ip()):
            return self._send(429, {"error": "太頻繁了，等一下再試"}, origin, {"Retry-After": "20"})
        q = {k: v[0] for k, v in urllib.parse.parse_qs(parsed.query).items()}
        try:
            self._send(200, fn(q), origin)
        except S.UpstreamError as e:
            self._send(502, {"error": str(e)}, origin)
        except (ValueError, TypeError, KeyError) as e:
            self._send(400, {"error": "參數錯誤：%s" % e}, origin)
        except Exception as e:  # 不讓單一請求弄垮伺服器
            self.log_message("ERROR %s: %r", path, e)
            self._send(500, {"error": "伺服器內部錯誤"}, origin)

    do_HEAD = do_GET

    def do_POST(self):
        self._send(405, {"error": "雲端版是唯讀的"}, self._origin(), {"Allow": "GET, OPTIONS"})


def main():
    S.ThreadingHTTPServer.allow_reuse_address = True
    httpd = S.ThreadingHTTPServer((HOST, PORT), Handler)
    httpd.daemon_threads = True
    print("ncm_web 雲端唯讀版已啟動：埠 %d，允許的網站：%s，登入態：%s" % (PORT, ", ".join(sorted(ORIGINS)), "有" if S.JAR.logged_in() else "無"))
    sys.stdout.flush()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
