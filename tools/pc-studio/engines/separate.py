"""
分離人聲與伴奏（在錄音室的 studio 虛擬環境裡跑，由 server.py 以子程序呼叫）。

用 audio-separator（MIT 授權，安裝程式從 PyPI 裝在她的電腦上，不在這個倉庫裡）載入 RoFormer 模型：
  預設 vocals_mel_band_roformer.ckpt（audio-separator 自己的評分表裡人聲最乾淨的一個）
  載不到就退回 model_bs_roformer_ep_317_sdr_12.9755.ckpt（套件預設）
模型第一次用時會自動下載到 --models-dir（安裝程式會先下載好）。

  python separate.py --in song.wav --out 資料夾 [--model 檔名] [--models-dir 資料夾] [--low-vram]
  python separate.py --download-only [--model 檔名] [--models-dir 資料夾]

輸出：資料夾/vocals.wav、資料夾/inst.wav（44.1 kHz 立體聲）。
進度：印 {"progress": 0~1}；模型自己的 tqdm 也會照樣印出來，伺服器兩種都看得懂。
"""
import argparse
import logging
import os
import shutil
import sys

FALLBACK = "model_bs_roformer_ep_317_sdr_12.9755.ckpt"


def say(p):
    print('{"progress": %.3f}' % p, flush=True)


def make(models_dir, out_dir, low_vram):
    from audio_separator.separator import Separator

    kw = dict(log_level=logging.WARNING, model_file_dir=models_dir, output_dir=out_dir, output_format="WAV", sample_rate=44100)
    if low_vram:
        # 顯示卡記憶體小（6 GB 以下）或剛剛爆掉：半精度、一次只算一塊，比較慢但比較不會爆
        mdxc = {"segment_size": 256, "override_model_segment_size": False, "batch_size": 1, "overlap": None, "pitch_shift": 0}
        kw.update(use_autocast=True, mdxc_params=mdxc)
    return Separator(**kw)


def load(sep, model):
    try:
        sep.load_model(model_filename=model)
        return model
    except Exception as e:  # 下載不到、檔名打錯：改用套件預設模型
        if model == FALLBACK:
            raise
        print("主要模型載入失敗（%s），改用 %s" % (e, FALLBACK), flush=True)
        sep.load_model(model_filename=FALLBACK)
        return FALLBACK


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="inp")
    ap.add_argument("--out")
    ap.add_argument("--model", default="vocals_mel_band_roformer.ckpt")
    ap.add_argument("--models-dir", default=os.path.join(os.path.expanduser("~"), "warmth-studio-models"))
    ap.add_argument("--low-vram", action="store_true")
    ap.add_argument("--download-only", action="store_true")
    a = ap.parse_args()
    os.makedirs(a.models_dir, exist_ok=True)

    if a.download_only:
        tmp = os.path.join(a.models_dir, "_tmp_out")
        sep = make(a.models_dir, tmp, False)
        used = load(sep, a.model)
        print("模型已就緒：%s" % used, flush=True)
        shutil.rmtree(tmp, ignore_errors=True)
        return

    if not a.inp or not a.out:
        ap.error("--in 與 --out 都要給")
    os.makedirs(a.out, exist_ok=True)
    say(0.02)
    sep = make(a.models_dir, a.out, a.low_vram)
    used = load(sep, a.model)
    say(0.1)
    names = {"vocals": "vocals", "other": "inst", "instrumental": "inst", "no_vocals": "inst"}
    files = sep.separate(a.inp, custom_output_names=names)
    files = [f if os.path.isabs(f) else os.path.join(a.out, f) for f in files]
    voc = os.path.join(a.out, "vocals.wav")
    inst = os.path.join(a.out, "inst.wav")
    # 有的模型把「伴奏」叫別的名字：沒有 inst.wav 就拿另一個檔
    if not os.path.isfile(inst):
        others = [f for f in files if os.path.abspath(f) != os.path.abspath(voc) and os.path.isfile(f)]
        if others:
            shutil.move(others[0], inst)
    if not (os.path.isfile(voc) and os.path.isfile(inst)):
        print("分離完成但找不到人聲或伴奏檔：%s" % files, flush=True)
        sys.exit(4)
    print("用的模型：%s" % used, flush=True)
    say(1.0)


if __name__ == "__main__":
    main()
