#!/usr/bin/env python3
"""下載影片用的字型到 public/fonts/（檔案很大，不進版控）。
來源：Google Fonts。用舊版瀏覽器的 UA 取得完整 TTF（不是分片的 woff2）。"""
import os
import re
import subprocess
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "public", "fonts")
CSS = (
    "https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@400;600;900"
    "&family=Noto+Sans+SC:wght@200;300;400;500;600;700;900"
    "&family=Geist:wght@300;400;500;600"
    "&family=Geist+Mono:wght@400;500"
    "&family=Instrument+Serif:ital@0;1"
    "&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500"
    "&family=JetBrains+Mono:wght@400;500"
)

os.makedirs(OUT, exist_ok=True)
req = urllib.request.Request(CSS, headers={"User-Agent": "Mozilla/4.0"})
css = urllib.request.urlopen(req, timeout=60).read().decode()
pat = r"font-family: '([^']+)';\s*font-style: (\w+);\s*font-weight: (\d+);\s*src: url\(([^)]+)\)"
for fam, style, weight, url in re.findall(pat, css):
    name = f"{fam.replace(' ', '')}-{weight}{'i' if style == 'italic' else ''}.ttf"
    dest = os.path.join(OUT, name)
    if os.path.exists(dest) and os.path.getsize(dest) > 10000:
        continue
    subprocess.run(["curl", "-sL", "-m", "300", "-o", dest, url], check=True)
    print(name, os.path.getsize(dest))
