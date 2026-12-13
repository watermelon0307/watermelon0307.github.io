"""
唱歌服務的小幫手：用 VoxCPM（OpenBMB，Apache-2.0）模仿一段聲音，唸一批內建的句子，當 RVC 的訓練資料。
在 VoxCPM 自己的 Python 環境裡跑（/opt/voxcpm），由 server.py 呼叫，不直接對外。

  python voxcpm_gen.py --model /data/sing/models/VoxCPM2 --ref ref.wav [--ref-text "樣本說的話"] \
      --out dataset/ --lang zh --minutes 10 --sentences ../sentences

每一行輸出一個 JSON 進度：{"p": 0.0～1.0, "sec": 已經唸了幾秒, "n": 第幾句}
出錯時最後一行是 PLAIN: 給玩家看的白話原因。
"""
import argparse
import json
import random
import sys
from pathlib import Path


def say(**kw):
    print(json.dumps(kw, ensure_ascii=False), flush=True)


def plain(msg, code=1):
    print("PLAIN: " + msg, flush=True)
    sys.exit(code)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--ref", required=True)
    ap.add_argument("--ref-text", default="")
    ap.add_argument("--out", required=True)
    ap.add_argument("--lang", default="zh")
    ap.add_argument("--minutes", type=float, default=10)
    ap.add_argument("--sentences", required=True)
    ap.add_argument("--device", default=None)
    a = ap.parse_args()

    lines = []
    for lang in [a.lang, "zh"]:
        p = Path(a.sentences) / (lang + ".txt")
        if p.exists():
            lines = [l.strip() for l in p.read_text("utf-8").splitlines() if l.strip() and not l.startswith("#")]
            break
    if not lines:
        plain("找不到內建的練習句子（sentences 資料夾）。")
    rng = random.Random(20261212)       # 固定順序：同一個樣本重練時資料一樣
    rng.shuffle(lines)

    try:
        import numpy as np
        import soundfile as sf
        from voxcpm import VoxCPM
    except Exception as e:  # noqa: BLE001
        print("import 失敗：", e, file=sys.stderr, flush=True)
        plain("VoxCPM 還沒裝好：在伺服器執行 warmth-sing prepare。")

    if not (Path(a.model) / "config.json").exists():
        plain("VoxCPM 的模型還沒下載：在伺服器執行 warmth-sing prepare。")
    say(p=0.0, msg="載入 VoxCPM")
    # optimize=False：torch.compile 第一次要編譯很久，練一次聲音用不到；load_denoiser=False：樣本不另外降噪（要乾淨的樣本）
    model = VoxCPM.from_pretrained(a.model, load_denoiser=False, local_files_only=True, optimize=False, device=a.device)
    sr = model.tts_model.sample_rate
    target = a.minutes * 60.0
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    got, n, bad = 0.0, 0, 0
    kw = {"reference_wav_path": a.ref, "cfg_value": 2.0, "inference_timesteps": 10, "retry_badcase": True}
    if a.ref_text.strip():
        # 有樣本的逐字稿：用「接著說」的方式，最像本人
        kw.update(prompt_wav_path=a.ref, prompt_text=a.ref_text.strip())
    i = 0
    while got < target and i < len(lines) * 2:
        text = lines[i % len(lines)]
        i += 1
        try:
            wav = model.generate(text=text, seed=1000 + i, **kw)
        except Exception as e:  # noqa: BLE001
            msg = str(e)
            if "out of memory" in msg.lower():
                plain("顯示卡的記憶體不夠：先關掉其他用到顯示卡的程式；或在 .env 設 VOXCPM_MODEL 換成 VoxCPM1.5（比較省）。")
            bad += 1
            if bad > 20:
                raise
            continue
        wav = np.asarray(wav, dtype=np.float32).reshape(-1)
        sec = len(wav) / float(sr)
        chars = max(1, len(text.replace(" ", "")))
        # 太短、太長（念錯或亂唸）、幾乎沒聲音的不要
        if sec < 0.8 or sec > max(4.0, chars * 0.9) or float(np.abs(wav).max() if len(wav) else 0) < 0.02:
            bad += 1
            continue
        n += 1
        sf.write(str(out / ("gen_%04d.wav" % n)), wav, sr)
        got += sec
        say(p=min(1.0, got / target), sec=round(got, 1), n=n)
    if got < min(target, 120):
        plain("模仿出來的句子太少（只有 %d 秒）：換一段更乾淨的樣本（只有一個人說話、沒有背景音樂）再試。" % got)
    say(p=1.0, sec=round(got, 1), n=n, done=True)


if __name__ == "__main__":
    main()
