#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ncm_web 雲端唯讀版（給餘溫網站的「雲端音樂」公開播放器用）

  PORT=10000 python3 cloud.py

和本機版 server.py 的差別
  - 聽 0.0.0.0:$PORT，放在雲端平台（Render、Zeabur、Railway、自己的主機＋Docker）後面
  - 接口：/api/health、/api/status、/api/search、/api/playurl、/api/lyric、/api/pal（封面取色）、
    /api/discover（網友歌單附頭像、精品歌單、排行榜）、/api/radar（雷達歌單）、/api/heart（心動模式）、/api/fm（私人 FM）、/api/me（名片的等級與聽歌數）、/api/comments（hot／new／rec），
    以及各自登入用的 /api/unikey、/api/check（掃碼）、/api/cookie（貼 Cookie 備援）
    沒有遙控、目前播放——這些只在本機版
  - 只回應白名單網站（NCM_ALLOW_ORIGINS）的跨來源請求；每個 IP、整台各有頻率上限；相同查詢短暫快取

各自登入（每個人用自己的網易雲帳號，伺服器不存任何人的登入態）
  - 掃碼成功後，網易雲給的登入 Cookie 用 NCM_TOKEN_KEY 加密＋簽章成一張「通行證」，只回給掃碼的那個瀏覽器
  - 瀏覽器之後每次請求帶 X-NCM-Auth: <通行證>；伺服器當場解開、這次請求用完就丟，不寫檔、不記錄
  - 瀏覽器拿不到原始 Cookie：通行證外流也不能直接拿去登入網易雲；換掉 NCM_TOKEN_KEY 就全部作廢
  - 沒帶通行證的人照舊匿名（或用 MUSIC_U 環境變數的帳號）

搜尋、取地址、歌詞的做法直接用 server.py 的，這裡不重寫。只用 Python 標準函式庫。
這是非官方介面，僅供個人專案自用；介面可能隨時變動或被風控。

環境變數
  PORT                 監聽埠（平台通常會給；預設 10000）
  NCM_ALLOW_ORIGINS    允許呼叫的網站，逗號分隔。預設 https://watermelon0307.github.io
  NCM_RATE_IP          每個 IP 每分鐘幾次（預設 240）
  NCM_RATE_ALL         整台每分鐘幾次（預設 3000）
  NCM_TRUST_HOPS       前面有幾層會在 X-Forwarded-For「加上」來源位址的代理（預設 1：Tailscale Funnel、Render 都是一層；
                       0＝完全不看這個標頭）。只有連線來自本機或內網（自己的反向代理）時才看，而且只信代理加上的那一個
  NCM_TOKEN_KEY        加密通行證用的密鑰（隨機長字串；Render 會自動產生）。沒設的話每次重啟都換一把，大家要重新掃碼
  MUSIC_U              （可不填）網易雲登入 Cookie。填了之後，任何打開網站的人都是用「你的帳號」取播放地址，
                       帳號有被風控的風險；只填在平台的環境變數／Secret，不要寫進檔案或貼到任何地方。
"""

import base64
import hashlib
import hmac
import ipaddress
import json
import os
import re
import sys
import threading
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import server as S  # noqa: E402  本機版：weapi 加密、上游請求、搜尋／地址／歌詞

HOST = os.environ.get("NCM_HOST") or "0.0.0.0"   # 放在家裡電腦時設 127.0.0.1，只讓 Tailscale Funnel 從本機轉進來
PORT = int(os.environ.get("PORT") or os.environ.get("NCM_PORT") or "10000")
ORIGINS = set(
    o.strip().rstrip("/")
    for o in os.environ.get("NCM_ALLOW_ORIGINS", "https://watermelon0307.github.io").split(",")
    if o.strip()
)
RATE_IP = max(1, int(os.environ.get("NCM_RATE_IP", "240") or 240))
RATE_ALL = max(1, int(os.environ.get("NCM_RATE_ALL", "3000") or 3000))
TRUST_HOPS = max(0, int(os.environ.get("NCM_TRUST_HOPS", "1") or 0))

# 雲端不寫 Cookie 檔（容器檔案系統是暫時的，也不該把登入態落地）；有給 MUSIC_U 才帶登入態
S.JAR.save = lambda: None
_mu = (os.environ.get("MUSIC_U") or "").strip()
if _mu:
    S.JAR.replace(_mu if "=" in _mu else "MUSIC_U=" + _mu)
else:
    S.JAR.clear()
del _mu
_SHARED_JAR = S.JAR


# ───────────── 各自登入：每個請求用自己的 Cookie 罐（不碰共用的那一個） ─────────────
class MemJar(S.CookieJar):
    """只放在記憶體、這次請求用完就丟的 Cookie 罐"""

    def __init__(self, raw=""):  # noqa: D401  不呼叫父類別（父類別會讀檔）
        self.path = None
        self.lock = threading.Lock()
        self.data = self.parse(raw)
        self._defaults()

    def save(self):
        pass


_tl = threading.local()


class _JarProxy:
    """server.py 的函式都用全域 JAR；這裡讓它指向「這個請求」的罐子"""

    def __getattr__(self, name):
        return getattr(getattr(_tl, "jar", None) or _SHARED_JAR, name)


S.JAR = _JarProxy()

# 通行證：HMAC-SHA256 計數器模式加密＋HMAC 簽章（只用標準函式庫）
_KEEP = ("MUSIC_U", "__csrf", "NMTID", "_ntes_nuid", "sDeviceId", "os", "appver", "__remember_me")
_tk = (os.environ.get("NCM_TOKEN_KEY") or "").strip()
TOKEN_KEY_SET = bool(_tk)
_master = hashlib.sha256(_tk.encode("utf-8")).digest() if _tk else os.urandom(32)
del _tk
_ENC = hmac.new(_master, b"ncm-enc", hashlib.sha256).digest()
_MAC = hmac.new(_master, b"ncm-mac", hashlib.sha256).digest()
AUTH_DAYS = 60


def _stream(nonce, n):
    out, i = bytearray(), 0
    while len(out) < n:
        out += hmac.new(_ENC, nonce + i.to_bytes(4, "big"), hashlib.sha256).digest()
        i += 1
    return bytes(out[:n])


def seal(kind, data):
    raw = json.dumps({"k": kind, "t": int(time.time()), "d": data}, separators=(",", ":")).encode("utf-8")
    nonce = os.urandom(16)
    ct = bytes(a ^ b for a, b in zip(raw, _stream(nonce, len(raw))))
    mac = hmac.new(_MAC, b"v1" + nonce + ct, hashlib.sha256).digest()[:16]
    return base64.urlsafe_b64encode(nonce + ct + mac).decode("ascii").rstrip("=")


def unseal(kind, token, max_age):
    try:
        b = base64.urlsafe_b64decode(token + "=" * (-len(token) % 4))
    except (ValueError, TypeError):
        return None
    if len(b) < 33 or len(b) > 6000:
        return None
    nonce, ct, mac = b[:16], b[16:-16], b[-16:]
    if not hmac.compare_digest(mac, hmac.new(_MAC, b"v1" + nonce + ct, hashlib.sha256).digest()[:16]):
        return None
    try:
        obj = json.loads(bytes(a ^ b for a, b in zip(ct, _stream(nonce, len(ct)))).decode("utf-8"))
    except ValueError:
        return None
    if obj.get("k") != kind or time.time() - obj.get("t", 0) > max_age:
        return None
    return obj.get("d")


def _jar_text(jar):
    return "; ".join("%s=%s" % (k, jar.data[k]) for k in _KEEP if jar.data.get(k))


def _user_jar(token):
    """X-NCM-Auth 通行證 → 這個人的 Cookie 罐；無效或過期回 None"""
    if not token:
        return None
    d = unseal("auth", token.strip(), AUTH_DAYS * 86400)
    if not d or "MUSIC_U=" not in d:
        return None
    return MemJar(d)


def _uid():
    """快取要分帳號（同一首歌，不同帳號拿到的地址／權限不同）"""
    j = getattr(_tl, "jar", None)
    mu = j.get("MUSIC_U") if j else ""
    return hashlib.sha256(mu.encode("utf-8")).hexdigest()[:16] if mu else ""


# ───────────── 頻率上限（每分鐘、滑動視窗） ─────────────
_rate_lock = threading.Lock()
_hits = {}        # ip -> [時間戳…]
_all_hits = []


def _near(addr):
    """連線是不是來自本機或內網（自己的反向代理：Tailscale Funnel 的 tailscaled、平台的負載平衡）。"""
    try:
        a = ipaddress.ip_address((addr or "").split("%")[0])
    except ValueError:
        return addr == "localhost"
    if getattr(a, "ipv4_mapped", None):
        a = a.ipv4_mapped
    return a.is_loopback or a.is_private or a.is_link_local


def _client_ip(peer, fwd):
    """算每個 IP 上限用的來源位址。
    X-Forwarded-For 最前面的幾個是使用者自己可以亂填的（以前取第一個：每次帶不同的假位址就能繞過每個 IP 的上限）。
    現在只有連線來自本機或內網時才看這個標頭，而且只取最後 TRUST_HOPS 個裡最前面那個——那是我們自己的代理加上的。
    前面有代理卻沒帶來源位址時，看到的都是本機：這時所有人會被算成同一個 IP，一百多人共用一個「每 IP」額度一下就被擋，
    所以回空字串＝不分 IP，只看整台的上限（RATE_ALL）。"""
    ip = peer or ""
    if TRUST_HOPS and _near(ip):
        hops = [h.strip() for h in (fwd or "").split(",") if h.strip()]
        if hops:
            ip = hops[max(0, len(hops) - TRUST_HOPS)]
    return "" if ip == "localhost" or _loop(ip) else ip


def _loop(addr):
    try:
        a = ipaddress.ip_address((addr or "").split("%")[0])
    except ValueError:
        return False
    if getattr(a, "ipv4_mapped", None):
        a = a.ipv4_mapped
    return a.is_loopback


def _rate_ok(ip):
    now = time.time()
    with _rate_lock:
        while _all_hits and now - _all_hits[0] > 60:
            _all_hits.pop(0)
        if not ip:   # 不知道是誰：只受整台上限限制
            if len(_all_hits) >= RATE_ALL:
                return False
            _all_hits.append(now)
            return True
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
_TTL = {"/api/search": 120, "/api/lyric": 6 * 3600, "/api/playurl": 240, "/api/pal": 7 * 86400, "/api/chart": 1800, "/api/simi": 1800, "/api/discover": 1800, "/api/radar": 1800, "/api/comments": 300}   # 播放地址本身約二十分鐘過期


def _cached(path, key, fn):
    now = time.time()
    k = path + "?" + key
    with _cache_lock:
        hit = _cache.get(k)
        if hit and hit[0] > now:
            return hit[1]
    out = fn()
    ok = not (path == "/api/playurl" and not out.get("url")) and not (path == "/api/pal" and not out.get("c")) and not (path == "/api/simi" and not out.get("songs")) and not out.get("error")   # 取不到的不存，下一次再問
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
    return _cached("/api/search", "%s|%s|%d|%d" % (_uid(), kw, limit, offset), lambda: S.api_search({"q": kw, "limit": limit, "offset": offset}))


def _playurl(q):
    sid = str(q.get("id", "")).strip()
    if not sid.isdigit() or len(sid) > 14:
        return {"url": None, "message": "id 不正確"}
    level = q.get("level", "exhigh")
    if level not in ("standard", "higher", "exhigh"):   # 公開服務不給無損（流量大）
        level = "exhigh"
    out = _cached("/api/playurl", _uid() + "|" + sid + "|" + level, lambda: S.api_playurl({"id": sid, "level": level}))
    # 紀錄結果（不印網址、不印通行證）：看得出是「沒登入／沒版權」還是「拿到了網址」，排查放不出來時用
    sys.stdout.write("%s   playurl %s %s -> %s\n" % (time.strftime("%H:%M:%S"), sid, level, ("ok %s br=%s trial=%s" % (out.get("type"), out.get("br"), out.get("freeTrial"))) if out.get("url") else ("none: " + str(out.get("message", "")))))
    sys.stdout.flush()
    return out


def _lyric(q):
    sid = str(q.get("id", "")).strip()
    if not sid.isdigit() or len(sid) > 14:
        return {"lrc": "", "tlyric": ""}
    return _cached("/api/lyric", sid, lambda: S.api_lyric({"id": sid}))


def _pal(q):
    u = str(q.get("u", "")).strip()[:200]
    return _cached("/api/pal", u, lambda: S.api_pal({"u": u}))


def _status(q):
    if not getattr(_tl, "jar", None):
        return {"loggedIn": False, "public": True, "login": True}   # 沒帶通行證：匿名（不透露 MUSIC_U 環境變數的帳號）
    st = S.api_status({})
    st["public"] = True
    st["login"] = True
    return st


def _unikey(q):
    # 每次掃碼用一個全新的罐子（自己的裝置代號），連同 key 一起封進短效的登入流程憑證，查狀態時帶回來
    jar = MemJar("")
    _tl.jar = jar
    out = S.api_unikey({})
    out["s"] = seal("qr", {"j": _jar_text(jar), "key": out["unikey"]})
    return out


def _check(q):
    key = str(q.get("key", ""))[:80]
    d = unseal("qr", str(q.get("s", "")), 15 * 60)
    if not d or d.get("key") != key:
        return {"code": 800, "message": "二維碼已過期，請重新取得"}
    jar = MemJar(d.get("j", ""))
    _tl.jar = jar
    r = S.ncm_post("/weapi/login/qrcode/client/login", {"key": key, "type": 1, "noCheckToken": True})
    code = r.get("code")
    out = {"code": code, "message": r.get("message", "")}
    if code == 802:
        out["nickname"] = r.get("nickname", "")
        out["avatarUrl"] = S._https(r.get("avatarUrl", ""))
    elif code == 803:
        if not jar.logged_in():
            return {"code": 500, "message": "網易雲說登入成功，但沒有給登入資料，請重新掃碼"}
        out["auth"] = seal("auth", _jar_text(jar))   # 只回給這個瀏覽器，伺服器不留
        out["loggedIn"] = True
    return out


def _cookie(body):
    jar = MemJar(str(body.get("cookie", ""))[:4000])
    if not jar.logged_in():
        return {"ok": False, "message": "內容裡找不到 MUSIC_U"}
    _tl.jar = jar
    st = S.api_status({})
    if not st.get("loggedIn"):
        return {"ok": False, "message": "Cookie 無效或已過期"}
    return {"ok": True, "status": st, "auth": seal("auth", _jar_text(jar))}


# ── 登入後才有：每日推薦、我的歌單（含「我喜歡的音樂」）、歌單裡的歌 ──
def _need_login():
    if not getattr(_tl, "jar", None):
        return {"error": "請先掃碼登入網易雲", "needLogin": True}
    return None


def _daily(q):
    bad = _need_login()
    if bad:
        return bad
    r = S.ncm_post("/weapi/v3/discovery/recommend/songs", {})
    if r.get("code") != 200:
        return {"error": "取不到每日推薦（code=%s）" % r.get("code")}
    raw = (r.get("data") or {}).get("dailySongs") or []
    return {"songs": [S._map_song(x) for x in raw]}


def _simi(q):
    """跟這首相似的歌（「你可能喜歡」）：公開資料，不用登入。"""
    sid = str(q.get("id", "")).strip()
    if not sid.isdigit() or len(sid) > 14:
        return {"songs": [], "message": "id 不正確"}

    def fetch():
        r = S.ncm_post("/weapi/v1/discovery/simiSong", {"songid": sid, "limit": 30, "offset": 0})
        if r.get("code") != 200:
            return {"songs": [], "error": "取不到相似歌曲（code=%s）" % r.get("code")}
        ids = [x.get("id") for x in r.get("songs") or [] if x.get("id")][:30]
        det = S._song_details(ids)
        return {"songs": [S._map_song(*det[i]) for i in ids if i in det]}

    return _cached("/api/simi", sid, fetch)


def _playlists(q):
    bad = _need_login()
    if bad:
        return bad
    st = S.api_status({})
    uid = st.get("userId")
    if not uid:
        return {"error": "登入過期了，請重新掃碼", "needLogin": True}
    r = S.ncm_post("/weapi/user/playlist", {"uid": uid, "limit": 100, "offset": 0, "includeVideo": True})
    out = []
    for x in r.get("playlist") or []:
        out.append({
            "id": x.get("id"), "name": x.get("name", ""), "cover": S._https(x.get("coverImgUrl") or ""),
            "count": x.get("trackCount", 0), "liked": x.get("specialType") == 5,
            "mine": (x.get("creator") or {}).get("userId") == uid,
        })
    return {"lists": out}


def _pl_songs(pid, offset, limit):
    r = S.ncm_post("/weapi/v6/playlist/detail", {"id": int(pid), "n": 100000, "s": 8})
    pl = r.get("playlist") or {}
    if r.get("code") != 200 or not pl:
        return {"error": "打不開這個歌單（code=%s）" % r.get("code")}
    ids = [t.get("id") for t in pl.get("trackIds") or [] if t.get("id")]
    page = ids[offset:offset + limit]
    songs = []
    for i in range(0, len(page), 200):
        part = page[i:i + 200]
        det = S._song_details(part)
        songs += [S._map_song(*det[x]) for x in part if x in det]
    return {"name": pl.get("name", ""), "total": len(ids), "offset": offset, "songs": songs}


def _playlist(q):
    _own_jar()
    pid = str(q.get("id", "")).strip()
    if not pid.isdigit() or len(pid) > 20:
        return {"error": "歌單 id 不正確"}
    offset = max(0, int(q.get("offset", 0) or 0))
    limit = max(1, min(int(q.get("limit", 200) or 200), 300))
    return _pl_songs(pid, offset, limit)


CHART_ID = 3778678   # 網易雲熱歌榜（公開歌單，不用登入也看得到）


def _chart(q):
    limit = max(1, min(int(q.get("limit", 50) or 50), 100))
    return _cached("/api/chart", "%s|%d" % (_uid(), limit), lambda: _pl_songs(CHART_ID, 0, limit))


# ── 發現頁：網友的歌單（附建立者頭像）、精品歌單、排行榜、雷達歌單；心動模式；評論 ──
def _own_jar():
    """沒登入的人用一個空罐子（不會用到伺服器環境變數裡的帳號）；回傳這次是不是本人登入"""
    if getattr(_tl, "jar", None):
        return True
    j = MemJar("")
    j.anon = True
    _tl.jar = j
    return False


def _creator(p):
    c = p.get("creator") or {}
    return {"nickname": c.get("nickname", ""), "avatar": S._https(c.get("avatarUrl") or "")}


def _brief(p, kind="playlist"):
    m = S._map_list(p, kind)
    m["creator"] = _creator(p)
    m["note"] = p.get("copywriter") or p.get("updateFrequency") or (p.get("description") or "")[:60]
    return m


# 網易雲的系統雷達歌單（id 是固定的；登入後裡面的歌照你自己的口味換）
RADAR_IDS = (3136952023, 5320167908, 5300458264, 5362359247, 5341776086, 5327906368)


def _radar(q):
    personal = _own_jar()

    def fetch():
        out = []
        for pid in RADAR_IDS:
            try:
                r = S.ncm_post("/weapi/v6/playlist/detail", {"id": pid, "n": 0, "s": 0})
            except S.UpstreamError:
                continue
            p = r.get("playlist") or {}
            if r.get("code") == 200 and p:
                m = _brief(p)
                m["radar"] = True
                out.append(m)
        return {"lists": out, "personal": personal}
    return _cached("/api/radar", _uid(), fetch)


def _discover(q):
    logged = _own_jar()

    def fetch():
        out = {"hot": [], "quality": [], "toplists": [], "mine": [], "loggedIn": logged}

        def take(fn):
            try:
                fn()
            except (S.UpstreamError, KeyError, TypeError, ValueError, IndexError):
                pass

        def hot():   # 網友精選碟：網友自己建的熱門歌單
            r = S.ncm_post("/weapi/playlist/list", {"cat": "全部", "order": "hot", "limit": 18, "offset": 0, "total": True})
            out["hot"] = [_brief(p) for p in r.get("playlists") or []]

        def quality():   # 精品歌單
            r = S.ncm_post("/weapi/playlist/highquality/list", {"cat": "全部", "limit": 12, "lasttime": 0, "total": True})
            out["quality"] = [_brief(p) for p in r.get("playlists") or []]

        def top():
            r = S.ncm_post("/weapi/toplist/detail", {})
            for x in (r.get("list") or [])[:8]:
                m = _brief(x, "toplist")
                m["top3"] = [{"name": t.get("first", ""), "artist": t.get("second", "")} for t in (x.get("tracks") or [])[:3]]
                out["toplists"].append(m)

        def mine():   # 登入後：網易雲每天推給你的歌單（推薦帳號的歌單）
            r = S.ncm_post("/weapi/v1/discovery/recommend/resource", {})
            out["mine"] = [_brief(p) for p in r.get("recommend") or []]

        for fn in (hot, quality, top):
            take(fn)
        if out["loggedIn"]:
            take(mine)
        return out
    return _cached("/api/discover", _uid(), fetch)


def _heart(q):
    bad = _need_login()
    if bad:
        return bad
    sid = str(q.get("id", "")).strip()
    return S.api_heart({"id": sid if sid.isdigit() and len(sid) <= 14 else ""})


def _fm(_q):
    """私人 FM：每次都不一樣，不快取。"""
    return _need_login() or S.api_fm({})


def _me(_q):
    return _need_login() or S.api_me({})


def _comments(q):
    sid = str(q.get("id", "")).strip()
    if not sid.isdigit() or len(sid) > 14:
        return {"comments": [], "error": "id 不正確"}
    sort = q.get("sort") if q.get("sort") in ("new", "rec") else "hot"
    offset = max(0, min(int(q.get("offset", 0) or 0), 2000))
    return _cached("/api/comments", "%s|%s|%d" % (sid, sort, offset), lambda: S.api_comments({"id": sid, "sort": sort, "offset": offset, "limit": 20}))

ROUTES = {
    "/api/health": lambda q: {"ok": True, "public": True, "rev": REV},
    "/api/status": _status,
    "/api/unikey": _unikey,
    "/api/check": _check,
    "/api/search": _search,
    "/api/playurl": _playurl,
    "/api/simi": _simi,
    "/api/lyric": _lyric,
    "/api/pal": _pal,
    "/api/daily": _daily,
    "/api/playlists": _playlists,
    "/api/playlist": _playlist,
    "/api/chart": _chart,
    "/api/discover": _discover,
    "/api/radar": _radar,
    "/api/heart": _heart,
    "/api/fm": _fm,
    "/api/me": _me,
    "/api/comments": _comments,
}
# 伺服器版本：打開 /health 就知道 Render 上跑的是不是最新的（2026.12.03＝有掃碼登入、逐字歌詞、封面取色）
REV = "2026.12.23a"
OPEN_PATHS = ("/api/health", "/health", "/")   # 不用白名單來源也能看（平台的健康檢查、自己用瀏覽器確認）


class Handler(BaseHTTPRequestHandler):
    server_version = "ncm_web-cloud/1.1"
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        line = fmt % args
        line = re.sub(r"([?&](?:s|key)=)[^&\s\"]+", r"\1…", line)   # 不把登入流程憑證寫進紀錄
        sys.stdout.write("%s %s\n" % (time.strftime("%H:%M:%S"), line))
        sys.stdout.flush()

    def _ip(self):
        return _client_ip(self.client_address[0], self.headers.get("X-Forwarded-For", ""))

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
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type, X-NCM-Auth",
            "Access-Control-Max-Age": "600",
        })

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        origin = self._origin()
        if path in ("/", "/health"):
            return self._send(200, {"ok": True, "service": "ncm_web cloud (read-only)", "rev": REV}, origin)
        fn = ROUTES.get(path)
        if not fn:
            return self._send(404, {"error": "not found"}, origin)
        if path not in OPEN_PATHS and not origin:
            return self._send(403, {"error": "這個服務只給餘溫網站使用"})
        if path not in OPEN_PATHS and not _rate_ok(self._ip()):
            return self._send(429, {"error": "太頻繁了，等一下再試"}, origin, {"Retry-After": "20"})
        q = {k: v[0] for k, v in urllib.parse.parse_qs(parsed.query).items()}
        _tl.jar = _user_jar(self.headers.get("X-NCM-Auth", ""))
        try:
            out = fn(q)
            if self.headers.get("X-NCM-Auth") and (not getattr(_tl, "jar", None) or getattr(_tl.jar, "anon", False)) and path != "/api/check":
                out = dict(out, authInvalid=True)   # 通行證無效／過期（例如伺服器換了密鑰）：請重新登入
            self._send(200, out, origin)
        except S.UpstreamError as e:
            self._send(502, {"error": str(e)}, origin)
        except (ValueError, TypeError, KeyError) as e:
            self._send(400, {"error": "參數錯誤：%s" % e}, origin)
        except Exception as e:  # 不讓單一請求弄垮伺服器
            self.log_message("ERROR %s: %r", path, e)
            self._send(500, {"error": "伺服器內部錯誤"}, origin)
        finally:
            _tl.jar = None

    do_HEAD = do_GET

    def do_POST(self):
        origin = self._origin()
        path = urllib.parse.urlparse(self.path).path
        if path != "/api/cookie":
            return self._send(405, {"error": "不支援"}, origin, {"Allow": "GET, OPTIONS"})
        if not origin:
            return self._send(403, {"error": "這個服務只給餘溫網站使用"})
        if not _rate_ok(self._ip()):
            return self._send(429, {"error": "太頻繁了，等一下再試"}, origin, {"Retry-After": "20"})
        try:
            n = int(self.headers.get("Content-Length") or 0)
            if n <= 0 or n > 8192:
                return self._send(400, {"error": "內容太長或是空的"}, origin)
            body = json.loads(self.rfile.read(n).decode("utf-8"))
            if not isinstance(body, dict):
                raise ValueError("格式")
            self._send(200, _cookie(body), origin)
        except S.UpstreamError as e:
            self._send(502, {"error": str(e)}, origin)
        except (ValueError, TypeError) as e:
            self._send(400, {"error": "參數錯誤：%s" % e}, origin)
        except Exception as e:
            self.log_message("ERROR %s: %r", path, e)
            self._send(500, {"error": "伺服器內部錯誤"}, origin)
        finally:
            _tl.jar = None


def main():
    S.ThreadingHTTPServer.allow_reuse_address = True
    httpd = S.ThreadingHTTPServer((HOST, PORT), Handler)
    httpd.daemon_threads = True
    print("ncm_web 雲端版已啟動：埠 %d，允許的網站：%s，共用登入態：%s，通行證密鑰：%s" % (
        PORT, ", ".join(sorted(ORIGINS)), "有" if _SHARED_JAR.logged_in() else "無",
        "已設定" if TOKEN_KEY_SET else "未設定（重啟後大家要重新掃碼）"))
    sys.stdout.flush()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
