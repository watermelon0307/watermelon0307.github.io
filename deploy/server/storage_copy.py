#!/usr/bin/env python3
"""餘溫自架版：把雲端 Supabase Storage 的檔案搬到自架的 Storage（migrate-data.sh 呼叫）。

做法：照雲端資料庫列出的檔案清單，一個一個用雲端的 service key 下載，再用自架的 service key 上傳（同名覆蓋）。
已經搬過、大小一樣的會跳過，所以中斷了再跑一次就會接著搬。
金鑰從環境變數 CLOUD_KEY、LOCAL_KEY 讀（不放在指令列，ps 看不到）。只用 Python 標準函式庫。
"""
import argparse
import csv
import os
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request


def enc_path(name):
    return "/".join(urllib.parse.quote(seg, safe="") for seg in name.split("/"))


def headers(key):
    return {"apikey": key, "Authorization": "Bearer " + key}


def download(cloud, key, bucket, name, dest):
    url = "%s/storage/v1/object/authenticated/%s/%s" % (cloud, urllib.parse.quote(bucket, safe=""), enc_path(name))
    req = urllib.request.Request(url, headers=headers(key))
    with urllib.request.urlopen(req, timeout=120) as r, open(dest, "wb") as f:
        while True:
            chunk = r.read(1 << 20)
            if not chunk:
                break
            f.write(chunk)


def upload(local, key, bucket, name, src, mime, cache):
    url = "%s/storage/v1/object/%s/%s" % (local, urllib.parse.quote(bucket, safe=""), enc_path(name))
    size = os.path.getsize(src)
    h = headers(key)
    h.update({"x-upsert": "true", "Content-Type": mime or "application/octet-stream", "Content-Length": str(size)})
    if cache:
        h["cache-control"] = cache if cache.startswith("max-age") else "max-age=" + cache
    with open(src, "rb") as f:
        req = urllib.request.Request(url, data=f, headers=h, method="POST")
        with urllib.request.urlopen(req, timeout=300) as r:
            r.read()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--objects", required=True)
    ap.add_argument("--existing", required=True)
    ap.add_argument("--cloud-url", required=True)
    ap.add_argument("--local-url", required=True)
    ap.add_argument("--tmp", default=tempfile.gettempdir())
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    cloud_key, local_key = os.environ.get("CLOUD_KEY", ""), os.environ.get("LOCAL_KEY", "")
    if not cloud_key or not local_key:
        print("  ✗ 少了金鑰（CLOUD_KEY／LOCAL_KEY）", file=sys.stderr)
        return 2
    cloud, local = a.cloud_url.rstrip("/"), a.local_url.rstrip("/")

    with open(a.objects, newline="", encoding="utf-8") as f:
        objs = [(r[0], r[1], r[2], r[3], int(r[4] or 0)) for r in csv.reader(f) if len(r) >= 5]
    have = {}
    with open(a.existing, newline="", encoding="utf-8") as f:
        for r in csv.reader(f):
            if len(r) >= 3:
                have[(r[0], r[1])] = int(r[2] or 0)

    tmp = os.path.join(a.tmp, "obj.part")
    if a.check:
        # 試跑：只下載第一個檔案，確認金鑰和網址是對的
        if not objs:
            print("  ✓ 沒有檔案")
            return 0
        b, n = objs[0][0], objs[0][1]
        try:
            download(cloud, cloud_key, b, n, tmp)
            print("  ✓ 試下載成功（%s/%s，%d bytes）：service key 和網址都對" % (b, n, os.path.getsize(tmp)))
        except urllib.error.HTTPError as e:
            print("  ✗ 試下載失敗（HTTP %d）：%s" % (e.code, "service key 不對或沒有權限" if e.code in (400, 401, 403) else e.reason), file=sys.stderr)
            return 1
        except Exception as e:  # noqa: BLE001
            print("  ✗ 試下載失敗：%s（連不到雲端？）" % e, file=sys.stderr)
            return 1
        finally:
            if os.path.exists(tmp):
                os.remove(tmp)
        todo = [o for o in objs if have.get((o[0], o[1])) != o[4]]
        print("  ✓ 正式搬的時候會搬 %d 個檔案（%d 個已經在自架這邊、會跳過）" % (len(todo), len(objs) - len(todo)))
        return 0

    done = skipped = 0
    failed = []
    t0 = time.time()
    for i, (b, n, mime, cache, size) in enumerate(objs, 1):
        if have.get((b, n)) == size and size > 0:
            skipped += 1
            continue
        for attempt in (1, 2, 3):
            try:
                download(cloud, cloud_key, b, n, tmp)
                upload(local, local_key, b, n, tmp, mime, cache)
                done += 1
                break
            except Exception as e:  # noqa: BLE001
                msg = "HTTP %d" % e.code if isinstance(e, urllib.error.HTTPError) else str(e)
                if attempt == 3:
                    failed.append("%s/%s（%s）" % (b, n, msg))
                else:
                    time.sleep(3 * attempt)
        if i % 20 == 0 or i == len(objs):
            print("  …%d/%d（搬了 %d、跳過 %d、失敗 %d，%.0f 秒）" % (i, len(objs), done, skipped, len(failed), time.time() - t0), flush=True)
    if os.path.exists(tmp):
        os.remove(tmp)
    print("  ✓ 檔案：搬了 %d 個、已經有的跳過 %d 個" % (done, skipped))
    if failed:
        print("  ✗ 沒搬成功的 %d 個：" % len(failed), file=sys.stderr)
        for x in failed[:20]:
            print("     · " + x, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
