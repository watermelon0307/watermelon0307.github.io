"""
唱歌服務的小幫手：用 RVC 把一段人聲換成某個聲音。呼叫 AI-RVC（mason369/AI-RVC v1.7.0，MIT）包好的「固定版官方 RVC」推論
（infer.official_adapter.convert_vocals_official_upstream：HuBERT＋RMVPE 音高＋FAISS 索引）。
在 AI-RVC 的 Python 環境裡跑（/opt/venv），由 server.py 呼叫，不直接對外。

  python rvc_convert.py --root /app --model model.pth [--index model.index] --input vocals.wav --output out.wav --pitch 0 --device cuda
出錯時最後一行是 PLAIN: 白話原因。
"""
import argparse
import json
import sys
from pathlib import Path


def plain(msg):
    print("PLAIN: " + msg, flush=True)
    sys.exit(1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True)
    ap.add_argument("--model", required=True)
    ap.add_argument("--index", default="")
    ap.add_argument("--input", required=True)
    ap.add_argument("--output", required=True)
    ap.add_argument("--pitch", type=int, default=0)
    ap.add_argument("--device", default="cuda")
    a = ap.parse_args()
    root = Path(a.root)
    sys.path.insert(0, str(root))
    try:
        from infer.official_adapter import convert_vocals_official_upstream
    except Exception as e:  # noqa: BLE001
        print("import 失敗：", e, file=sys.stderr, flush=True)
        plain("AI-RVC 還沒裝好：請重新執行安裝（Docker 映像沒有建好）。")
    print(json.dumps({"p": 0.05}), flush=True)
    has_index = bool(a.index) and Path(a.index).exists()
    try:
        convert_vocals_official_upstream(
            vocals_path=a.input, output_path=a.output, model_path=a.model,
            index_path=a.index if has_index else None,
            f0_method="rmvpe", pitch_shift=max(-12, min(12, a.pitch)),
            index_rate=0.5 if has_index else 0.0,   # 索引混一半：像本人又不會太糊
            rms_mix_rate=0.25, protect=0.33, speaker_id=0, device=a.device,
        )
    except Exception as e:  # noqa: BLE001
        s = str(e)
        print("轉換失敗：", s[:1500], file=sys.stderr, flush=True)
        if "out of memory" in s.lower():
            plain("顯示卡的記憶體不夠：先關掉其他用到顯示卡的程式再試一次；歌太長也可能這樣，可以先剪短。")
        if "F0" in s and "pitch" in s.lower():
            plain("這個模型不支援升降調：把升降調設回 0 再試。")
        raise
    print(json.dumps({"p": 1.0}), flush=True)


if __name__ == "__main__":
    main()
