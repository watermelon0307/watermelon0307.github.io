"""
唱歌服務的小幫手：訓練一個 RVC 聲音模型（照 RVC WebUI 官方 infer-web.py 的四個步驟，MIT）。
在 AI-RVC 的 Python 環境裡跑（/opt/venv：torch、fairseq、faiss 都在），由 server.py 呼叫，不直接對外。

  python rvc_train.py --src <官方 RVC 原始碼> --work /data/sing/rvc-train --base /data/sing/base \
      --dataset <一資料夾的 wav> --name v_xxxx --epochs 200 --out /data/sing/voices/v_xxxx

步驟（跟 WebUI 的「訓練」分頁一樣，取樣率 40k、v2、有音高）：
  1. preprocess.py：切句、統一音量、重新取樣
  2. extract_f0_rmvpe.py：抓音高（RMVPE）
  3. extract_feature_print.py：抓聲音特徵（HuBERT）
  4. 寫 filelist.txt、config.json → train.py（從官方的 f0G40k／f0D40k 底模開始練）
  5. 用 faiss 建索引（讓轉出來的聲音更像）
做好的 model.pth、model.index 放進 --out。進度一行一個 JSON：{"p": 0～1}；出錯時最後一行是 PLAIN: 白話原因。
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from random import shuffle

BASE_FILES = {   # 官方底模（prepare.py 下載並核對過 SHA-256）→ 放在原始碼裡的位置
    "f0G40k.pth": "assets/pretrained_v2/f0G40k.pth",
    "f0D40k.pth": "assets/pretrained_v2/f0D40k.pth",
    "hubert_base.pt": "assets/hubert/hubert_base.pt",
    "rmvpe.pt": "assets/rmvpe/rmvpe.pt",
}
# 進度怎麼分：前處理 4%、音高 8%、特徵 8%、訓練 76%、索引 4%
SPAN = {"pre": (0.0, 0.04), "f0": (0.04, 0.12), "fea": (0.12, 0.20), "train": (0.20, 0.96), "index": (0.96, 1.0)}


def say(step, f=1.0, **kw):
    a, b = SPAN[step]
    print(json.dumps(dict(p=round(a + (b - a) * max(0.0, min(1.0, f)), 4), step=step, **kw), ensure_ascii=False), flush=True)


def plain(msg):
    print("PLAIN: " + msg, flush=True)
    sys.exit(1)


def run(cmd, cwd, env, on_line=None):
    p = subprocess.Popen(cmd, cwd=cwd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace", bufsize=1)
    tail = []
    for line in p.stdout:
        line = line.rstrip()
        tail = (tail + [line])[-30:]
        print("  " + line[:300], file=sys.stderr, flush=True)
        if on_line:
            on_line(line)
    return p.wait(), tail


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--work", required=True)
    ap.add_argument("--base", required=True)
    ap.add_argument("--dataset", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--epochs", type=int, default=200)
    ap.add_argument("--batch", type=int, default=0)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    if not re.match(r"^v_[0-9a-f]{8,32}$", a.name):
        plain("聲音編號不對。")

    # 工作用的原始碼副本：官方原始碼留著不動（AI-RVC 會檢查它），訓練寫進副本的 logs/、assets/weights/
    src, work = Path(a.src), Path(a.work)
    if not (src / "infer" / "modules" / "train" / "train.py").exists():
        plain("找不到 RVC 的訓練程式：Docker 映像可能沒有建好，請重新執行安裝。")
    if not (work / "infer" / "modules" / "train" / "train.py").exists():
        shutil.copytree(src, work, ignore=shutil.ignore_patterns(".git"), dirs_exist_ok=True)
    for name, rel in BASE_FILES.items():
        f = Path(a.base) / name
        if not f.exists():
            plain("缺少 RVC 訓練用的底模 %s：在伺服器執行 warmth-sing prepare。" % name)
        dest = work / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        if dest.is_symlink() or dest.exists():
            dest.unlink()
        dest.symlink_to(f)

    import torch  # noqa: E402（在 AI-RVC 的環境裡才有）
    if not torch.cuda.is_available():
        plain("找不到可以用的 NVIDIA 顯示卡：練聲音一定要顯示卡（CPU 版只能唱）。")
    vram = torch.cuda.get_device_properties(0).total_memory / 1024 ** 3
    batch = a.batch or (4 if vram < 7 else 8 if vram < 11 else 12)
    half = "True" if torch.cuda.get_device_capability(0)[0] >= 7 else "False"
    ncpu = max(1, min(8, os.cpu_count() or 2))
    py = sys.executable
    env = dict(os.environ)
    env.pop("SING_TOKEN", None)
    env.update(PYTHONUNBUFFERED="1", PYTHONPATH=str(work),
               # 官方訓練程式用 fairseq 讀 hubert_base.pt、用 torch.load 讀底模；這些是 prepare.py 從固定版本下載、核對過 SHA-256 的檔案。
               # PyTorch 2.6 起 torch.load 預設只讀權重，fairseq 的檔案讀不了，所以這幾個子程式改回舊的讀法（只用在這幾個固定的檔案上）。
               TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD="1")
    exp = work / "logs" / a.name
    if exp.exists():
        shutil.rmtree(exp)
    exp.mkdir(parents=True)
    cwd = str(work)

    # 1. 前處理
    say("pre", 0)
    code, tail = run([py, "infer/modules/train/preprocess.py", str(Path(a.dataset).resolve()), "40000", str(ncpu), str(exp), "False", "3.7"], cwd, env)
    gt = exp / "0_gt_wavs"
    if code != 0 or not gt.exists() or not any(gt.iterdir()):
        plain("切句子的時候出錯了：訓練資料可能都是靜音或壞掉的檔案。")
    say("pre", 1)

    # 2. 音高
    total = len(list(gt.glob("*.wav"))) or 1
    code, tail = run([py, "infer/modules/train/extract/extract_f0_rmvpe.py", "1", "0", "0", str(exp), half], cwd, env,
                     on_line=lambda l: say("f0", len(list((exp / "2a_f0").glob("*.npy"))) / total) if "f0ing" in l else None)
    if code != 0:
        plain("抓音高的時候出錯了。")
    say("f0", 1)

    # 3. 特徵
    code, tail = run([py, "infer/modules/train/extract_feature_print.py", "cuda:0", "1", "0", "0", str(exp), "v2", half], cwd, env,
                     on_line=lambda l: say("fea", len(list((exp / "3_feature768").glob("*.npy"))) / total) if "now-" in l or "all-" in l else None)
    fea = exp / "3_feature768"
    if code != 0 or not fea.exists() or not any(fea.iterdir()):
        plain("抓聲音特徵的時候出錯了。")
    say("fea", 1)

    # 4. filelist.txt、config.json（跟 infer-web.py 的 click_train 一樣）
    f0d, f0n = exp / "2a_f0", exp / "2b-f0nsf"
    names = set(p.stem for p in gt.glob("*.wav")) & set(p.stem for p in fea.glob("*.npy")) & \
        set(p.name.split(".")[0] for p in f0d.glob("*.npy")) & set(p.name.split(".")[0] for p in f0n.glob("*.npy"))
    if len(names) < 20:
        plain("能用的訓練片段太少（%d 段）：樣本可能太短或太吵。" % len(names))
    opt = ["%s/%s.wav|%s/%s.npy|%s/%s.wav.npy|%s/%s.wav.npy|0" % (gt, n, fea, n, f0d, n, f0n, n) for n in names]
    mute = work / "logs" / "mute"
    for _ in range(2):
        opt.append("%s/0_gt_wavs/mute40k.wav|%s/3_feature768/mute.npy|%s/2a_f0/mute.wav.npy|%s/2b-f0nsf/mute.wav.npy|0" % (mute, mute, mute, mute))
    shuffle(opt)
    (exp / "filelist.txt").write_text("\n".join(opt), "utf-8")
    cfg_src = work / "configs" / "v1" / "40k.json"     # 官方：40k 不分 v1／v2 都用這一份
    shutil.copy(cfg_src, exp / "config.json")

    # 5. 訓練
    say("train", 0)
    ep = re.compile(r"====> Epoch: (\d+)|Train Epoch: (\d+)")

    def on_train(line):
        m = ep.search(line)
        if m:
            say("train", int(m.group(1) or m.group(2)) / float(a.epochs))
        if "out of memory" in line.lower():
            print("PLAIN: 顯示卡的記憶體不夠：先關掉其他用到顯示卡的程式再練一次。", flush=True)

    code, tail = run([py, "infer/modules/train/train.py", "-e", a.name, "-sr", "40k", "-f0", "1", "-bs", str(batch), "-g", "0",
                      "-te", str(a.epochs), "-se", str(a.epochs), "-pg", "assets/pretrained_v2/f0G40k.pth", "-pd", "assets/pretrained_v2/f0D40k.pth",
                      "-l", "1", "-c", "0", "-sw", "0", "-v", "v2"], cwd, env, on_line=on_train)
    weights = work / "assets" / "weights" / (a.name + ".pth")
    # 官方 train.py 練完會用 os._exit(2333333) 結束（結束碼不是 0），所以看模型檔有沒有出來
    if not weights.exists():
        if any("out of memory" in l.lower() for l in tail):
            plain("顯示卡的記憶體不夠：先關掉其他用到顯示卡的程式再練一次。")
        plain("訓練沒有完成（詳細記在伺服器的紀錄裡）。")
    say("train", 1)

    # 6. 索引（跟 infer-web.py 的 train_index 一樣）
    import faiss
    import numpy as np
    npys = [np.load(str(p)) for p in sorted(fea.glob("*.npy"))]
    big = np.concatenate(npys, 0)
    np.random.shuffle(big)
    if big.shape[0] > 2e5:
        from sklearn.cluster import MiniBatchKMeans
        big = MiniBatchKMeans(n_clusters=10000, batch_size=256 * ncpu, compute_labels=False, init="random").fit(big).cluster_centers_
    n_ivf = max(1, min(int(16 * np.sqrt(big.shape[0])), big.shape[0] // 39))
    index = faiss.index_factory(768, "IVF%s,Flat" % n_ivf)
    faiss.extract_index_ivf(index).nprobe = 1
    index.train(big)
    for i in range(0, big.shape[0], 8192):
        index.add(big[i:i + 8192])
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    faiss.write_index(index, str(out / "model.index"))
    shutil.copy(weights, out / "model.pth")
    say("index", 1)
    # 練完清掉中間檔（每個聲音好幾百 MB）
    shutil.rmtree(exp, ignore_errors=True)
    for f in (work / "assets" / "weights").glob(a.name + "*.pth"):
        f.unlink()


if __name__ == "__main__":
    main()
