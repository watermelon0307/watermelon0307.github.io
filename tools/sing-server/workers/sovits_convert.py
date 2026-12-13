"""
唱歌服務的小幫手（選用）：用 so-vits-svc 4.0 把一段人聲換成某個聲音。預設沒有裝，要照 README「選用：so-vits-svc」另外安裝。
用的是 camenduru/so-vits-svc（MIT，2023-04 之後沒有更新）的 inference.infer_tool.Svc。
注意：上游 svc-develop-team/so-vits-svc 4.1 之後改成 AGPL-3.0；這裡固定用 camenduru 的 MIT 版本，不要換成上游的新版本，
除非你願意照 AGPL 的規定公開整個服務的原始碼。

  python sovits_convert.py --root /opt/so-vits-svc --model G_xxx.pth --config config.json --input vocals.wav --output out.wav --pitch 0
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
    ap.add_argument("--config", required=True)
    ap.add_argument("--input", required=True)
    ap.add_argument("--output", required=True)
    ap.add_argument("--pitch", type=int, default=0)
    a = ap.parse_args()
    sys.path.insert(0, a.root)
    try:
        import soundfile as sf
        from inference.infer_tool import Svc
    except Exception as e:  # noqa: BLE001
        print("import 失敗：", e, file=sys.stderr, flush=True)
        plain("so-vits-svc 沒有裝好（它是選用的）：照說明文件的「選用：so-vits-svc」安裝。")
    if not (Path(a.root) / "hubert" / "checkpoint_best_legacy_500.pt").exists():
        plain("so-vits-svc 少了 ContentVec 模型（hubert/checkpoint_best_legacy_500.pt），要照說明文件手動下載。")
    cfg = json.loads(Path(a.config).read_text("utf-8"))
    spk = list((cfg.get("spk") or {"0": 0}).keys())[0]
    print(json.dumps({"p": 0.1}), flush=True)
    svc = Svc(a.model, a.config)
    audio = svc.slice_inference(a.input, spk, max(-12, min(12, a.pitch)), -40, 0, False, 0.4)
    sf.write(a.output, audio, svc.target_sample)
    print(json.dumps({"p": 1.0}), flush=True)


if __name__ == "__main__":
    main()
