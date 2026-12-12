"""
唱歌服務的小幫手：檢查匯入的模型檔能不能用（/voices/import 呼叫）。
.pth 是 Python 的 pickle：載入陌生的 pickle 可能執行任何程式，所以這裡只用 torch.load(weights_only=True) 的安全模式讀；
讀不了（裡面有權重以外的東西）就不收。正常的 RVC 推論模型只有權重、數字和文字，安全模式讀得到。

  python rvc_check.py --model model.pth --engine rvc|sovits
通過：結束碼 0。不通過：最後一行 PLAIN: 白話原因，結束碼 1。
"""
import argparse
import sys


def plain(msg):
    print("PLAIN: " + msg, flush=True)
    sys.exit(1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--engine", default="rvc")
    a = ap.parse_args()
    import torch
    try:
        ck = torch.load(a.model, map_location="cpu", weights_only=True)
    except Exception as e:  # noqa: BLE001
        print("安全模式讀不了：", str(e)[:500], file=sys.stderr, flush=True)
        plain("這個模型檔不能用安全模式讀取（可能不是 RVC 模型，或含有權重以外的內容）：請確認來源可信任，並用 RVC 匯出的推論模型（.pth）。")
    if not isinstance(ck, dict):
        plain("這不是 RVC 的模型檔。")
    if a.engine == "rvc":
        if "weight" not in ck or "config" not in ck:
            if "model" in ck:
                plain("這看起來是訓練中的 G_／D_ 檔，不是推論用的模型：請用 RVC 匯出的小模型（通常 50～60 MB）。")
            plain("這不是 RVC 的推論模型（少了 weight／config）。")
        if str(ck.get("f0", 1)) in ("0", "False"):
            print("提醒：這個模型沒有音高資訊，不能升降調、唱歌效果也會比較差。", flush=True)
    else:
        if "model" not in ck:
            plain("這不是 so-vits-svc 的模型檔（G_ 開頭的那個）。")
    print("ok", flush=True)


if __name__ == "__main__":
    main()
