#!/usr/bin/env python3
"""讀 Supabase Edge Function 最近 24 小時的記錄（只讀），給「後端部署」workflow 的 logs 選項用。

用法：SUPABASE_ACCESS_TOKEN=… PROJECT_REF=… python3 tools/deploy/fn_logs.py llm

印出：
  1. 函式目前的版本與狀態
  2. 不登入直接打幾次（GET /、/plans、/v1/models，POST /v1/chat/completions 應該回 401）：狀態碼與花了多久，
     看是不是連開機就回 546（資源不足）

倉庫是公開的，Actions 記錄大家都看得到：訊息截短，email、UUID、像權杖的長字串、Bearer 後面一律遮掉；
不印請求內容、標頭、查詢參數。
"""
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from collections import Counter
from datetime import datetime, timedelta, timezone

API = "https://api.supabase.com/v1/projects/"


def clean(s, n=240):
    s = str(s or "")
    s = re.sub(r"[\w.+-]+@[\w-]+\.[\w.-]+", "<email>", s)
    s = re.sub(r"\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b", "<uuid>", s)
    s = re.sub(r"(?i)\b(bearer)\s+\S+", r"\1 <hidden>", s)
    s = re.sub(r"\b(sk|pk|rk)[-_][A-Za-z0-9_-]{6,}", r"\1-<hidden>", s)
    s = re.sub(r"[A-Za-z0-9_\-+/=.]{32,}", "<long>", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s[:n] + ("…" if len(s) > n else "")


def get(path, token, params=None):
    url = API + path + ("?" + urllib.parse.urlencode(params) if params else "")
    req = urllib.request.Request(url, headers={"Authorization": "Bearer " + token, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read().decode("utf-8") or "null")
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")
        raise RuntimeError("HTTP %s %s" % (e.code, clean(body, 300)))


def query(ref, token, sql, start, end):
    r = get(ref + "/analytics/endpoints/logs", token, {"sql": sql, "iso_timestamp_start": start, "iso_timestamp_end": end})
    if isinstance(r, dict) and r.get("error"):
        raise RuntimeError(clean(json.dumps(r["error"], ensure_ascii=False), 300))
    return (r or {}).get("result") or []


def ts(v):
    try:
        v = int(v)
        return datetime.fromtimestamp(v / 1e6 if v > 1e14 else v / 1e3, timezone.utc).strftime("%m-%d %H:%M:%S")
    except Exception:
        return clean(v, 24)


def main():
    fn = sys.argv[1] if len(sys.argv) > 1 else "llm"
    if not re.fullmatch(r"[a-z0-9-]+", fn):
        sys.exit("函式名稱不對")
    token, ref = os.environ.get("SUPABASE_ACCESS_TOKEN", ""), os.environ.get("PROJECT_REF", "")
    if not token or not ref:
        sys.exit("缺 SUPABASE_ACCESS_TOKEN 或 PROJECT_REF")
    out = []
    say = lambda s="": (print(s), out.append(s))
    now = datetime.now(timezone.utc)
    iso = lambda d: d.strftime("%Y-%m-%dT%H:%M:%S.000Z")
    start, end = iso(now - timedelta(hours=24)), iso(now)

    info = get(ref + "/functions/" + fn, token)
    fid = str(info.get("id", ""))
    if not re.fullmatch(r"[0-9a-fA-F-]{36}", fid):
        sys.exit("拿不到函式編號")
    say("### 函式記錄：%s（最近 24 小時）" % fn)
    say("- 目前的版本：%s，狀態 %s，更新於 %s" % (info.get("version"), info.get("status"), ts(info.get("updated_at") or 0) if isinstance(info.get("updated_at"), (int, float)) else clean(info.get("updated_at"), 30)))

    # 直接打函式（不用登入、不帶任何金鑰）：看是不是連開機就回 546（資源不足），還是只有登入後的聊天才會
    import time
    base = "https://%s.supabase.co/functions/v1/%s" % (ref, fn)
    tests = [("GET", "/", None)] * 4 + [("GET", "/plans", None)] * 2 + [("GET", "/v1/models", None)] * 2 + [("POST", "/v1/chat/completions", b'{"model":"warmth-basic","messages":[{"role":"user","content":"hi"}]}')] * 4
    for m, pth, body in tests:
        t0 = time.time()
        rq = urllib.request.Request(base + pth, data=body, method=m, headers={"Content-Type": "application/json", "Origin": "https://watermelon0307.github.io"})
        try:
            with urllib.request.urlopen(rq, timeout=60) as r:
                code, txt = r.status, r.read(400).decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            code, txt = e.code, e.read(400).decode("utf-8", "replace")
        except Exception as e:
            code, txt = 0, type(e).__name__
        say("- 打 `%s %s` → HTTP %s，%d 毫秒：%s" % (m, pth, code, (time.time() - t0) * 1000, clean(txt, 160)))
        time.sleep(1)
    # 記錄 API（analytics/endpoints/logs）2026-12 換成 ClickHouse 後，舊的表名（function_edge_logs、function_logs）與 unnest 都不能用了，
    # 新的表名查不到文件：要看 546 的關機原因，先到 Supabase 後台 → Edge Functions → llm → Logs
    say("- 詳細記錄（關機原因）：Supabase 後台 → Edge Functions → %s → Logs" % fn)
    summ = os.environ.get("GITHUB_STEP_SUMMARY")
    if summ:
        with open(summ, "a", encoding="utf-8") as f:
            f.write("\n".join(out) + "\n")


if __name__ == "__main__":
    main()
