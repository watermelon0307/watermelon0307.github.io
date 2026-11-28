"""讓 music-mcp-netease 的播放器能被 WARMTH（不同網域）嵌成面板並互傳狀態。

上游播放器只跟同網域的父頁講話（postMessage 指定 location.origin）。雲端部署時 WARMTH 在
GitHub Pages、播放器在雲端平台，兩邊網域不同；這裡在啟動時把「父頁網域」換成白名單裡的那一個，
白名單以外的網站仍然收不到、也送不進訊息。冪等：重複執行不會重複修改。
另外加上 WARMTH 靈動島用的遙控：{type:'music:cmd', cmd:'toggle'|'next'|'prev'}（只收白名單網域），
載入後回報 {type:'music:caps'}，WARMTH 收到才會顯示播放控制鍵。
用法：python3 embed_patch.py "https://a.example,https://b.example"
"""
import json
import pathlib
import re
import sys

CLIENT = pathlib.Path("/app/client/index.html")
MARK = "/*warmth-embed*/"
CMD_MARK = "/*warmth-cmd*/"
CMD = (
    "<script>" + CMD_MARK + "(function(){var to=window.__WARMTH_EMBED;"
    "if(window.parent===window||!to||to===location.origin)return;"
    "var run={toggle:function(){togglePlay()},next:function(){playNext()},prev:function(){playPrev()}};"
    "window.addEventListener('message',function(ev){if(ev.origin!==to||ev.source!==window.parent)return;"
    "var d=ev.data||{};if(d.type!=='music:cmd'||!run.hasOwnProperty(d.cmd))return;"
    "try{run[d.cmd]()}catch(e){}});"
    "function caps(){try{window.parent.postMessage({type:'music:caps',cmds:['toggle','next','prev']},to)}catch(e){}}"
    "caps();window.addEventListener('load',caps);})();</script>"
)


def main() -> None:
    allow = [o.strip().rstrip("/") for o in (sys.argv[1] if len(sys.argv) > 1 else "").split(",") if o.strip()]
    if not CLIENT.exists():
        print("[embed_patch] 找不到 client/index.html，略過", file=sys.stderr)
        return
    s = CLIENT.read_text(encoding="utf-8")
    if MARK in s:
        s = re.sub(r"<script>/\*warmth-embed\*/.*?</script>", "", s, flags=re.S)
    if CMD_MARK in s:
        s = re.sub(r"<script>/\*warmth-cmd\*/.*?</script>", "", s, flags=re.S)
    head = (
        "<script>" + MARK + "window.__WARMTH_EMBED=(function(){var allow=" + json.dumps(allow) + ",a='';"
        "try{a=(location.ancestorOrigins&&location.ancestorOrigins.length?location.ancestorOrigins[0]:'')||"
        "(document.referrer?new URL(document.referrer).origin:'');}catch(e){a='';}"
        "return allow.indexOf(a)>=0?a:location.origin;})();</script>"
    )
    s = s.replace("<head>", "<head>" + head, 1) if "<head>" in s else head + s
    n1 = 0

    def post(m: "re.Match[str]") -> str:
        nonlocal n1
        n1 += 1
        return m.group(1) + ", window.__WARMTH_EMBED)"

    s = re.sub(r"(window\.parent\.postMessage\((?:(?!window\.parent\.postMessage)[\s\S])*?),\s*location\.origin\)", post, s)
    old = "if (ev.origin !== location.origin) return;"
    n2 = s.count(old)
    s = s.replace(old, "if (ev.origin !== location.origin && ev.origin !== window.__WARMTH_EMBED) return;")
    s = s.replace("</body>", CMD + "</body>", 1) if "</body>" in s else s + CMD
    CLIENT.write_text(s, encoding="utf-8")
    print(f"[embed_patch] 允許嵌入：{', '.join(allow) or '（無）'}；postMessage {n1} 處、來源檢查 {n2} 處")


if __name__ == "__main__":
    main()
