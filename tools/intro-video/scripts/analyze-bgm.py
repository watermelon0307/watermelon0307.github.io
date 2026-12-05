#!/usr/bin/env python3
"""把站上的開場配樂（intro/music.mp3）剪成剛好 2 分鐘，並算出拍點。

做法：原曲 209 秒。取開頭到第 56 小節（99.17 秒），直接接到全曲高潮（187.41 秒）到結尾，
兩段都落在小節線上，接點做 40ms 交叉淡化。剪完後高潮剛好落在影片的收尾段。
輸出：public/audio/bgm.mp3、src/beats.gen.ts（影片時間軸上的拍點）。
需要：pip install librosa soundfile；系統要有 ffmpeg。"""
import json
import os
import subprocess

import librosa
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
SRC = os.path.join(ROOT, "..", "..", "intro", "music.mp3")
AUDIO = os.path.join(ROOT, "public", "audio")
os.makedirs(AUDIO, exist_ok=True)

y, sr = librosa.load(SRC, sr=22050, mono=True)
_, beats = librosa.beat.beat_track(y=y, sr=sr, units="time")
beats = np.array(beats)
bars = beats[0::4]
A = float(bars[56])  # 接點（前段結束）
B = float(bars[106])  # 高潮開始
shift = B - A
vb = [round(float(x), 4) for x in beats if x < A - 0.01] + [
    round(float(x - shift), 4) for x in beats if x >= B - 0.01 and x - shift < 120
]
vbars = vb[0::4]
with open(os.path.join(ROOT, "src", "beats.gen.ts"), "w") as f:
    f.write("// 由 scripts/analyze-bgm.py 產生：影片時間軸上的拍點（秒）\n")
    f.write("export const BEATS: number[] = " + json.dumps(vb) + ";\n")
    f.write("export const BARS: number[] = " + json.dumps(vbars) + ";\n")

fc = (
    f"[0:a]atrim=0:{A + 0.02:.4f},asetpts=PTS-STARTPTS[a];"
    f"[0:a]atrim={B - 0.02:.4f},asetpts=PTS-STARTPTS[b];"
    "[a][b]acrossfade=d=0.04:c1=tri:c2=tri[x];"
    "[x]atrim=0:120,afade=t=in:st=0:d=0.3,afade=t=out:st=116.5:d=3.5[o]"
)
subprocess.run(
    ["ffmpeg", "-v", "error", "-y", "-i", SRC, "-filter_complex", fc, "-map", "[o]",
     "-c:a", "libmp3lame", "-q:a", "2", os.path.join(AUDIO, "bgm.mp3")],
    check=True,
)
print(f"splice {A:.3f}s -> {B:.3f}s, {len(vb)} beats")
