#!/usr/bin/env python3
"""讀 Supabase Edge Function 最近 24 小時的記錄（只讀），給「後端部署」workflow 的 logs 選項用。

用法：SUPABASE_ACCESS_TOKEN=… PROJECT_REF=… python3 tools/deploy/fn_logs.py llm

印出：
  1. 這支函式回 5xx 的請求（時間、狀態碼、花了多久）與每小時的次數：546＝執行環境說資源不足（CPU、記憶體或啟動失敗）
  2. 執行環境自己的事件（關機原因、未接住的錯誤、錯誤等級的訊息）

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

    # 試幾種查法（只印筆數、欄位名稱或錯誤，不印資料）：記錄 API 換過底層，語法不一定一樣
    probes = [
        "select timestamp, event_message from function_edge_logs limit 2",
        "select timestamp, event_message from function_logs limit 2",
        "select timestamp, metadata from function_edge_logs limit 1",
        "select timestamp, metadata from function_logs limit 1",
        "select timestamp, metadata.function_id as f from function_logs limit 1",
        "select timestamp, metadata.response.status_code as s from function_edge_logs limit 1",
        "select timestamp, event_message from function_edge_logs where event_message like '%%/llm%%' limit 2",
    ]
    for q in probes:
        try:
            r = query(ref, token, q, start, end)
            say("- 可以：`%s` → %d 筆，欄位 %s，型別 %s" % (q, len(r), sorted(r[0].keys()) if r else [], {k: type(v).__name__ for k, v in (r[0].items() if r else [])}))
        except RuntimeError as e:
            say("- 不行：`%s` → %s" % (q, e))
    try:
        rows = query(ref, token, (
            "select timestamp, response.status_code as status, m.execution_time_ms as ms, request.method as method "
            "from function_edge_logs cross join unnest(metadata) as m cross join unnest(m.response) as response "
            "cross join unnest(m.request) as request "
            "where m.function_id = '%s' order by timestamp desc limit 1000" % fid), start, end)
    except RuntimeError as e:
        rows = []
        say("- 讀不到請求記錄：%s" % e)
    if rows:
        by = Counter(int(r.get("status") or 0) for r in rows)
        say("- 請求 %d 筆（最多看 1000 筆）：%s" % (len(rows), "、".join("%s×%d" % (k, v) for k, v in sorted(by.items()))))
        bad = [r for r in rows if int(r.get("status") or 0) >= 500]
        hours = Counter(ts(r.get("timestamp"))[:8] + ":00" for r in bad)
        if bad:
            say("- 5xx 每小時：" + "、".join("%s %d 次" % (h, n) for h, n in sorted(hours.items())))
            say("")
            say("| 時間（UTC） | 方法 | 狀態 | 花了（毫秒） |")
            say("|---|---|---|---|")
            for r in bad[:40]:
                say("| %s | %s | %s | %s |" % (ts(r.get("timestamp")), clean(r.get("method"), 8), r.get("status"), r.get("ms")))
        else:
            say("- 沒有 5xx")

    try:
        ev = query(ref, token, (
            "select timestamp, event_message, m.level as level, m.event_type as type "
            "from function_logs cross join unnest(metadata) as m "
            "where m.function_id = '%s' and (m.level in ('error', 'warning') or m.event_type in ('Shutdown', 'UncaughtException', 'Boot')) "
            "order by timestamp desc limit 300" % fid), start, end)
    except RuntimeError as e:
        ev = []
        say("- 讀不到執行環境事件：%s" % e)
    if ev:
        say("")
        kinds = Counter((str(r.get("type") or "-"), str(r.get("level") or "-")) for r in ev)
        say("- 執行環境事件 %d 筆：%s" % (len(ev), "、".join("%s/%s×%d" % (a, b, n) for (a, b), n in kinds.most_common())))
        reasons = Counter()
        for r in ev:
            m = re.search(r"(?i)(cpu ?time|memory|wall ?clock|early ?drop|termination|resource|limit)[^,;\"]{0,40}", str(r.get("event_message") or ""))
            if m:
                reasons[clean(m.group(0), 60)] += 1
        if reasons:
            say("- 關機／資源相關的字眼：" + "、".join("%s×%d" % (k, v) for k, v in reasons.most_common(12)))
        say("")
        say("| 時間（UTC） | 類型 | 等級 | 訊息（已遮蔽、截短） |")
        say("|---|---|---|---|")
        for r in ev[:60]:
            say("| %s | %s | %s | %s |" % (ts(r.get("timestamp")), clean(r.get("type"), 20), clean(r.get("level"), 8), clean(r.get("event_message")).replace("|", "/")))
    summ = os.environ.get("GITHUB_STEP_SUMMARY")
    if summ:
        with open(summ, "a", encoding="utf-8") as f:
            f.write("\n".join(out) + "\n")


if __name__ == "__main__":
    main()
