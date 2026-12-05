#!/usr/bin/env python3
"""宋知远的台詞 → public/audio/<name>.mp3 ＋ src/<name>.gen.json（--name vo-call：通話那句；--name vo-chat：聊天裡的語音訊息）（每 1/60 秒的音量給口型用、逐字時間給字幕用）。

兩種用法：
  1. 直接合成：ELEVENLABS_API_KEY=… VOICE_ID=… python3 scripts/gen-voice.py [--model eleven_v3] [--text "…"]
  2. 套用已經合成好、挑過的那一版（每次合成都不一樣，挑好就不要重生）：
       python3 scripts/gen-voice.py --take <那一版的 .mp3> --align <同一版的 .json，內含 ElevenLabs 回的 alignment>

eleven_v3 的語氣標籤（[softly]、[chuckles]…）會從字幕裡拿掉。
開口的時間（片段時間 at）會依長度自動排，讓這句在通話段結束前說完。之後要重錄說話版 Live2D：
  cd capture/motion && node live2d.js live2d-songzhiyuan-talk --plan call --voice ../../src/vo-call.gen.json
"""
import argparse, base64, json, os, re, subprocess, sys, urllib.request
import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
ap = argparse.ArgumentParser()
ap.add_argument("--text", default="嗯？这么晚打来。是想我了，还是又被方案气到了？")
ap.add_argument("--model", default="eleven_multilingual_v2")
ap.add_argument("--take")
ap.add_argument("--align")
ap.add_argument("--name", default="vo-call", help="輸出檔名：vo-call（通話那句）或 vo-chat（聊天裡的語音訊息）")
a = ap.parse_args()

mp3 = os.path.join(ROOT, "public", "audio", a.name + ".mp3")
os.makedirs(os.path.dirname(mp3), exist_ok=True)
if a.take:
    info = json.load(open(a.align))
    align, model = info["alignment"], info.get("model", "")
    open(mp3, "wb").write(open(a.take, "rb").read())
else:
    vid, key = os.environ.get("VOICE_ID"), os.environ.get("ELEVENLABS_API_KEY", "")
    if not vid:
        sys.exit("要先設 VOICE_ID（ElevenLabs 的聲音 ID）")
    body = {"text": a.text, "model_id": a.model, "voice_settings": {"stability": 0.5} if a.model == "eleven_v3" else {"stability": 0.35, "similarity_boost": 0.8, "style": 0.3}}
    if a.model != "eleven_v3":
        body["language_code"] = "zh"
    req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{vid}/with-timestamps?output_format=mp3_44100_192",
                                 data=json.dumps(body).encode(), headers={"xi-api-key": key, "content-type": "application/json"})
    d = json.load(urllib.request.urlopen(req, timeout=120))
    open(mp3, "wb").write(base64.b64decode(d["audio_base64"]))
    align, model = d["alignment"], a.model

# 逐字時間：拿掉 [標籤] 與空白
chars, starts, ends = [], [], []
tag = False
for c, s, e in zip(align["characters"], align["character_start_times_seconds"], align["character_end_times_seconds"]):
    if c == "[": tag = True; continue
    if c == "]": tag = False; continue
    if tag or c.isspace(): continue
    chars.append(c); starts.append(round(s, 3)); ends.append(round(e, 3))

raw = subprocess.run(["ffmpeg", "-v", "error", "-i", mp3, "-ac", "1", "-ar", "48000", "-f", "f32le", "-"], capture_output=True, check=True).stdout
x = np.frombuffer(raw, dtype=np.float32)
n = 800  # 48000 / 60
rms = [float(np.sqrt(np.mean(x[i:i + n] ** 2))) for i in range(0, len(x) - n + 1, n)]
p95 = np.percentile(rms, 95)
dur = round(len(x) / 48000, 3)
# 開口時間（片段時間，0 = 影片 T.live-0.45）：原本排在 9.43；太長就提早，讓它在 14.0 前說完（最早 8.3，響鈴要留時間）
at = round(max(8.3, min(9.43, 14.0 - dur)), 2)
out = {
    "text": "".join(chars), "model": model, "duration": dur, "fps": 60, "at": at,
    "env": [round(min(1.0, (v / p95) ** 0.8 * 0.95), 3) for v in rms],
    "chars": chars, "starts": starts, "ends": ends,
}
json.dump(out, open(os.path.join(ROOT, "src", a.name + ".gen.json"), "w"), ensure_ascii=False)
print("ok", out["text"], dur, "秒，開口於片段", at, "秒")
