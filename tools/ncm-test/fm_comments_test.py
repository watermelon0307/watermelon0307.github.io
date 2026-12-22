#!/usr/bin/env python3
"""私人 FM、名片、推薦評論（ncm_web）：假的上游，不連網易雲。python3 tools/ncm-test/fm_comments_test.py"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "ncm_web"))
import cloud as C  # noqa: E402
import server as S  # noqa: E402

bad = 0


def ok(cond, label, got=None):
    global bad
    if not cond:
        bad += 1
    print(("ok  " if cond else "BAD ") + label + ("" if cond else "：%r" % (got,)))


class Jar:
    def logged_in(self):
        return True

    def header(self):
        return ""

    def clear(self):
        pass


calls = []
SONG = {"id": 7, "name": "晚風", "artists": [{"name": "小林"}], "album": {"name": "海邊", "picUrl": "http://p1.music.126.net/a.jpg"}, "duration": 200000}


def post(path, data=None, *a, **k):
    calls.append(path)
    if path == "/weapi/v1/radio/get":
        return {"code": 200, "data": [SONG, {"name": "沒有編號"}]}
    if path == "/weapi/w/nuser/account/get":
        return {"code": 200, "profile": {"userId": 42, "nickname": "測試"}}
    if path.startswith("/weapi/v1/user/detail/"):
        return {"code": 200, "level": 8, "listenSongs": 1234}
    return {"code": 200, "hotComments": [{"commentId": 1, "content": "熱門"}], "comments": [{"commentId": 2, "content": "最新"}], "total": 2}


state = {"code": 200}


def eapi(path, data=None, timeout=8):
    calls.append((path, data))
    return {"code": state["code"], "data": {"comments": [{"commentId": 3, "content": "推薦", "likedCount": 5}], "totalCount": 9, "hasMore": True}}


S.ncm_post, S.ncm_eapi = post, eapi
C._tl.jar = None
ok(C.ROUTES["/api/fm"]({}).get("needLogin"), "沒登入：FM 說要登入")
ok(C.ROUTES["/api/me"]({}).get("needLogin"), "沒登入：名片說要登入")
C._tl.jar = Jar()
S.JAR = Jar()
r = C.ROUTES["/api/fm"]({})
ok(len(r["songs"]) == 1 and r["songs"][0]["artists"] == ["小林"] and r["songs"][0]["cover"].startswith("https://"), "FM：只留有編號的歌，封面是 https", r)
r = C.ROUTES["/api/me"]({})
ok(r["level"] == 8 and r["listenSongs"] == 1234, "名片：等級與聽過幾首", r)
r = C.ROUTES["/api/comments"]({"id": "7", "sort": "rec", "offset": "20"})
ok(r["sort"] == "rec" and r["comments"][0]["content"] == "推薦" and r["more"], "推薦評論標明 sort=rec", r)
ok(calls[-1][1]["sortType"] == 99 and calls[-1][1]["pageNo"] == 2 and calls[-1][1]["cursor"] == 20, "翻頁位置正確", calls[-1])
state["code"] = 400
try:
    C.ROUTES["/api/comments"]({"id": "8", "sort": "rec"})
    ok(False, "推薦拿不到要報錯")
except S.UpstreamError:
    ok(True, "推薦拿不到就報錯，不拿熱門冒充")
r = C.ROUTES["/api/comments"]({"id": "7", "sort": "x"})
ok(r["sort"] == "hot", "看不懂的排序照舊當熱門", r)
ok(not any(isinstance(c, str) and ("like" in c or "trash" in c) for c in calls), "沒有任何會改到帳號的請求", calls)
sys.exit(1 if bad else 0)
