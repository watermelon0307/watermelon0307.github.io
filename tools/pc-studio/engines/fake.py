"""
假的分離／換聲引擎：只給測試用（STUDIO_ENGINE=fake）。不需要顯示卡、不需要模型，幾毫秒就做完，
但輸入輸出的檔案、進度輸出的格式都跟真的一樣，讓伺服器的流程（排隊、取消、清檔、混音、移調）能在任何電腦上驗證。

  fake.py separate --in song.wav --out 資料夾
      人聲＝150–4000 Hz 的部分，伴奏＝其餘（整段做 FFT 遮罩）。輸出 vocals.wav、inst.wav。
  fake.py convert --in vocals.wav --ref ref.wav --out out.wav --semitones -12 --engine seedvc
      每 1024 個取樣找最大的頻率，用「那個頻率 × 2^(半音/12)」的正弦波重新合成（音量跟原本一樣）。
      另外寫一個 out.json，記下拿到的參數，測試用來確認伺服器有把參數傳對。

環境變數：FAKE_SLEEP＝每一步多等幾秒（測排隊、取消、進度）；FAKE_FAIL＝separate｜convert｜vram_separate｜vram_convert（讓那一步失敗）；
FAKE_LOG＝把換聲拿到的參數一行一行記到這個檔。
"""
import argparse
import json
import os
import sys
import time

import numpy as np
import soundfile as sf


def bar(i, n):
    p = int(100 * i / n)
    sys.stderr.write("\r%3d%%|%s%s| %d/%d [00:00<00:00]" % (p, "#" * (p // 10), " " * (10 - p // 10), i, n))
    sys.stderr.flush()


def nap(total, bars=1, steps=4):
    for b in range(bars):
        for i in range(steps + 1):
            bar(i, steps)
            if total > 0:
                time.sleep(total / float(bars * (steps + 1)))
        sys.stderr.write("\n")


def fail_if(stage):
    f = os.environ.get("FAKE_FAIL", "")
    if f == stage:
        print("Traceback (most recent call last):\nRuntimeError: fake %s failed" % stage, flush=True)
        sys.exit(3)
    if f == "vram_" + stage:
        print("torch.OutOfMemoryError: CUDA out of memory. Tried to allocate 2.00 GiB", flush=True)
        sys.exit(1)


def separate(a):
    fail_if("separate")
    x, sr = sf.read(a.inp, dtype="float32", always_2d=True)
    nap(float(os.environ.get("FAKE_SLEEP", "0") or 0))
    spec = np.fft.rfft(x, axis=0)
    f = np.fft.rfftfreq(len(x), 1.0 / sr)
    mask = ((f >= 150) & (f <= 4000)).astype(np.float32)[:, None]
    voc = np.fft.irfft(spec * mask, n=len(x), axis=0).astype(np.float32)
    inst = (x - voc).astype(np.float32)
    os.makedirs(a.out, exist_ok=True)
    sf.write(os.path.join(a.out, "vocals.wav"), voc, sr, subtype="PCM_16")
    sf.write(os.path.join(a.out, "inst.wav"), inst, sr, subtype="PCM_16")
    print('{"progress": 1.0}', flush=True)


def convert(a):
    fail_if("convert")
    x, sr = sf.read(a.inp, dtype="float32", always_2d=True)
    x = x.mean(axis=1)
    ratio = 2.0 ** (int(a.semitones) / 12.0)
    hop = 1024
    n = len(x) // hop
    out = np.zeros(len(x), dtype=np.float32)
    phase = 0.0
    win = np.hanning(hop * 2)
    # 跑幾條「進度條」：跟 Seed-VC 一樣一小段一條
    bars = max(1, min(6, int(len(x) / sr // 10) + 1))
    nap(float(os.environ.get("FAKE_SLEEP", "0") or 0), bars=bars, steps=3)
    for i in range(n):
        a0 = i * hop
        fr = x[a0:a0 + hop * 2]
        if len(fr) < hop * 2:
            fr = np.pad(fr, (0, hop * 2 - len(fr)))
        amp = float(np.sqrt((fr[:hop] ** 2).mean()) * np.sqrt(2))
        sp = np.abs(np.fft.rfft(fr * win))
        k = int(sp[1:].argmax()) + 1
        if 1 <= k < len(sp) - 1:
            al, be, ga = sp[k - 1], sp[k], sp[k + 1]
            d = 0.5 * (al - ga) / (al - 2 * be + ga + 1e-12)
        else:
            d = 0.0
        f0 = (k + d) * sr / float(hop * 2)
        t = np.arange(hop)
        w = 2 * np.pi * f0 * ratio / sr
        out[a0:a0 + hop] = amp * np.sin(phase + w * t)
        phase = (phase + w * hop) % (2 * np.pi)
    sf.write(a.out, out, sr, subtype="PCM_16")
    ref_sec = 0.0
    if a.ref:
        info = sf.info(a.ref)
        ref_sec = info.frames / float(info.samplerate)
    rec = {"semitones": int(a.semitones), "engine": a.engine, "ref_seconds": round(ref_sec, 2), "in_seconds": round(len(x) / float(sr), 2)}
    with open(os.path.splitext(a.out)[0] + ".json", "w", encoding="utf-8") as f:
        json.dump(rec, f)
    log = os.environ.get("FAKE_LOG")
    if log:
        with open(log, "a", encoding="utf-8") as f:
            f.write(json.dumps(rec) + "\n")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("cmd", choices=["separate", "convert"])
    p.add_argument("--in", dest="inp", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--ref", default="")
    p.add_argument("--semitones", default="0")
    p.add_argument("--engine", default="seedvc")
    a = p.parse_args()
    separate(a) if a.cmd == "separate" else convert(a)


if __name__ == "__main__":
    main()
