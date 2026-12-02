"""
用 RVC 模型檔換聲（選用；在錄音室的 rvc 虛擬環境裡跑，由 server.py 以子程序呼叫）。

用 infer-rvc-python（MIT 授權，安裝程式加 -WithRVC 時才從 PyPI 裝到她的電腦，不在這個倉庫裡）。
模型檔是她自己的：放在 %LOCALAPPDATA%\\WarmthStudio\\rvc-models\\<名字>\\，一個 .pth（必要）＋一個 .index（可有可無）。

  python rvc_convert.py --in vocals.wav --out out.wav --model 模型.pth [--index 模型.index] [--pitch 半音]
"""
import argparse
import sys


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="inp", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--model", required=True)
    ap.add_argument("--index", default="")
    ap.add_argument("--pitch", type=int, default=0)
    a = ap.parse_args()

    import soundfile as sf
    from infer_rvc_python import BaseLoader

    print('{"progress": 0.05}', flush=True)
    conv = BaseLoader(only_cpu=False, hubert_path=None, rmvpe_path=None)
    conv.apply_conf(
        tag="ta",
        file_model=a.model,
        pitch_algo="rmvpe+",
        pitch_lvl=int(a.pitch),
        file_index=a.index or "",
        index_influence=0.66 if a.index else 0.0,
        respiration_median_filtering=3,
        envelope_ratio=0.25,
        consonant_breath_protection=0.33,
    )
    print('{"progress": 0.2}', flush=True)
    data, sr = conv.generate_from_cache(audio_data=a.inp, tag="ta")
    sf.write(a.out, data, sr)
    conv.unload_models()
    print('{"progress": 1.0}', flush=True)


if __name__ == "__main__":
    sys.exit(main())
