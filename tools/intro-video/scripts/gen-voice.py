#!/usr/bin/env python3
"""宋知远通話那句台詞：用 ElevenLabs 合成（含逐字時間）→ public/audio/vo-call.mp3 ＋ src/vo-call.gen.json（每 1/60 秒的音量，給口型用）。

  ELEVENLABS_API_KEY=… VOICE_ID=… python3 scripts/gen-voice.py

金鑰與聲音 ID 都從環境變數讀，不寫進檔案。合成完要重錄說話版 Live2D（口型照這份音量逐格開合）：
  cd capture/motion && node live2d.js live2d-songzhiyuan-talk --plan call --voice ../../src/vo-call.gen.json --voiceAt 9.43
"""
import base64, json, os, subprocess, sys, urllib.request
import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
TEXT = "嗯？这么晚打来。是想我了，还是又被方案气到了？"
MODEL = "eleven_multilingual_v2"
vid = os.environ.get("VOICE_ID")
key = os.environ.get("ELEVENLABS_API_KEY", "")
if not vid:
    sys.exit("要先設 VOICE_ID（ElevenLabs 的聲音 ID）")
req = urllib.request.Request(
    f"https://api.elevenlabs.io/v1/text-to-speech/{vid}/with-timestamps?output_format=mp3_44100_192",
    data=json.dumps({"text": TEXT, "model_id": MODEL, "language_code": "zh", "voice_settings": {"stability": 0.5, "similarity_boost": 0.8}}).encode(),
    headers={"xi-api-key": key, "content-type": "application/json"},
)
d = json.load(urllib.request.urlopen(req, timeout=120))
mp3 = os.path.join(ROOT, "public", "audio", "vo-call.mp3")
os.makedirs(os.path.dirname(mp3), exist_ok=True)
open(mp3, "wb").write(base64.b64decode(d["audio_base64"]))
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", mp3, "-ac", "1", "-ar", "48000", "-f", "f32le", "-"], capture_output=True, check=True).stdout
x = np.frombuffer(raw, dtype=np.float32)
n = 800  # 48000 / 60
rms = [float(np.sqrt(np.mean(x[i:i + n] ** 2))) for i in range(0, len(x) - n + 1, n)]
p95 = np.percentile(rms, 95)
a = d["alignment"]
out = {
    "text": TEXT, "model": MODEL, "duration": round(len(x) / 48000, 3), "fps": 60,
    "env": [round(min(1.0, (v / p95) ** 0.8 * 0.95), 3) for v in rms],
    "chars": a["characters"],
    "starts": [round(v, 3) for v in a["character_start_times_seconds"]],
    "ends": [round(v, 3) for v in a["character_end_times_seconds"]],
}
json.dump(out, open(os.path.join(ROOT, "src", "vo-call.gen.json"), "w"), ensure_ascii=False)
print("ok", out["duration"], "秒", len(out["env"]), "格")
