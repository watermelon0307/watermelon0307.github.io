"""
唱歌服務：下載模型（固定版本＋核對雜湊）。容器第一次啟動時自動跑；也可以手動：warmth-sing prepare

  python prepare.py [--data /data/sing] [--airvc /app] [--voxcpm VoxCPM2|VoxCPM1.5|none] [--check]

會下載（都從 Hugging Face，固定在某一個版本；中國大陸連不上時設 HF_ENDPOINT=https://hf-mirror.com）：
  ・RVC 官方底模與工具模型（lj1995/VoiceConversionWebUI，MIT）：
      f0G40k.pth、f0D40k.pth（訓練的起點）、hubert_base.pt（訓練抓特徵）、rmvpe.pt（音高）→ <data>/base/
      hubert_base（transformers 格式）、rmvpe.pt → AI-RVC 的 assets/（唱歌時用）
  ・VoxCPM2（openbmb/VoxCPM2，Apache-2.0，約 5 GB）→ <data>/models/VoxCPM2；顯示卡 8 GB 以下可改 VoxCPM1.5（約 2 GB）
  ・demucs 的 htdemucs（Meta，MIT）：第一次分離人聲時由 demucs 自己下載（有內建雜湊）
每個檔案都核對 SHA-256（大檔）或 git 的 SHA-1（小檔）；對不上就刪掉、不使用。只用標準函式庫，哪個 Python 都能跑。
"""
import argparse
import hashlib
import os
import sys
import time
import urllib.request
from pathlib import Path

HF = (os.environ.get("HF_ENDPOINT") or "https://huggingface.co").rstrip("/")
RVC_REPO, RVC_REV = "lj1995/VoiceConversionWebUI", "e6d0c1a17da07c33557852f9dfa2bd44cc75737d"
RVC_BASE = [   # (repo 裡的路徑, 存成的名字, 大小, sha256)
    ("pretrained_v2/f0G40k.pth", "f0G40k.pth", 73106273, "3b2c44035e782c4b14ddc0bede9e2f4a724d025cd073f736d4f43708453adfcb"),
    ("pretrained_v2/f0D40k.pth", "f0D40k.pth", 142875703, "6b6ab091e70801b28e3f41f335f2fc5f3f35c75b39ae2628d419644ec2b0fa09"),
    ("hubert_base.pt", "hubert_base.pt", 189507909, "f54b40fd2802423a5643779c4861af1e9ee9c1564dc9d32f54f20b5ffba7db96"),
    ("rmvpe.pt", "rmvpe.pt", 181184272, "6d62215f4306e3ca278246188607209f09af3dc77ed4232efdd069798c4ec193"),
]
AIRVC_ASSETS = [   # AI-RVC v1.7.0 tools/upstream_runtime.py 的 HUBERT_FILES（同一個版本、同一組雜湊）
    ("hubert_base/config.json", "hubert_base/config.json", 0, "0346950779dfb7f9316fa74ed846e2b8a22a08eedfdc5387b73f327cb1a4a7cf"),
    ("hubert_base/preprocessor_config.json", "hubert_base/preprocessor_config.json", 0, "7c1976a680fb7acc757cd36fb08eef878fa36c70b4c9d2d595df9c608bbbbf0e"),
    ("hubert_base/pytorch_model.bin", "hubert_base/pytorch_model.bin", 0, "cc8c20f4b90a520757260197a3ff2505705a7adbd20ad9eeaa4e1a9b38442ef5"),
    ("rmvpe.pt", "rmvpe/rmvpe.pt", 181184272, "6d62215f4306e3ca278246188607209f09af3dc77ed4232efdd069798c4ec193"),
]
VOXCPM = {
    "VoxCPM2": ("openbmb/VoxCPM2", "7936080b41163874f38610f46f438e2c0757f9fd", [
        ("audiovae.pth", 376951122, "sha256", "94b5d51e107e0507d4acc976cfdadb64edd6fd06d1f751dadbf2fd1594274bf1"),
        ("config.json", 4336, "gitsha1", "792f1c223ed607f9e508c0a0deb15dd9532483be"),
        ("model.safetensors", 4580080592, "sha256", "f7f964cfa9da23653baec6e6f7750719977ad944ed9f95fe52fe3a620506891d"),
        ("special_tokens_map.json", 1632, "gitsha1", "8619dda6f3eb6d60d0a1bb274820054e46f41699"),
        ("tokenization_voxcpm2.py", 2895, "gitsha1", "e7d768677298d058fa6ef8b160e3ca4430997fad"),
        ("tokenizer.json", 3676772, "gitsha1", "41a5c2a8dba4058dd1ad73fb898abf5e4f64f0f9"),
        ("tokenizer_config.json", 5059, "gitsha1", "fecf4cdae73b57053cac2ad34c67febbe4e4f08b"),
    ]),
    "VoxCPM1.5": ("openbmb/VoxCPM1.5", "cdaae72f8ca2d51971c93f0a02430c4209016f6b", [
        ("audiovae.pth", 346023712, "sha256", "8160987a7f10acd4c49b72a9a3e974c0b5c1c786538cd4bcaac5f2df388c0f14"),
        ("config.json", 2831, "gitsha1", "f836f4aea82ba5f17184b0f810e2b63cc590632e"),
        ("model.safetensors", 1603516600, "sha256", "7e97ee2cd2ca891662f7da368921df08368a616410afe67461253e4dcd3823cc"),
        ("special_tokens_map.json", 1632, "gitsha1", "8619dda6f3eb6d60d0a1bb274820054e46f41699"),
        ("tokenizer.json", 3676778, "gitsha1", "5405eda8fc32d18fb5a304cb1e292abf6c61dc3f"),
        ("tokenizer_config.json", 4952, "gitsha1", "213f667d43be76ffdf226393fe58375f913747fc"),
    ]),
}


def digest(path: Path, kind: str) -> str:
    h = hashlib.sha256() if kind == "sha256" else hashlib.sha1()
    if kind == "gitsha1":
        h.update(b"blob %d\0" % path.stat().st_size)
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(4 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def good(path: Path, kind: str, want: str) -> bool:
    return path.exists() and digest(path, kind) == want


def fetch(repo: str, rev: str, name: str, dest: Path, kind: str, want: str, check_only: bool) -> bool:
    if good(dest, kind, want):
        print("  ✓ %s" % dest.name, flush=True)
        return True
    if check_only:
        print("  ✗ 缺少 %s" % dest, flush=True)
        return False
    url = "%s/%s/resolve/%s/%s" % (HF, repo, rev, name)
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_name(dest.name + ".part")
    for attempt in range(1, 4):
        try:
            print("  ↓ 下載 %s（第 %d 次）" % (name, attempt), flush=True)
            have = part.stat().st_size if part.exists() else 0
            req = urllib.request.Request(url, headers={"User-Agent": "warmth-sing-prepare/1.0", **({"Range": "bytes=%d-" % have} if have else {})})
            with urllib.request.urlopen(req, timeout=60) as r, open(part, "ab" if have and r.status == 206 else "wb") as f:
                total = int(r.headers.get("Content-Length") or 0) + (have if r.status == 206 else 0)
                got, last = (have if r.status == 206 else 0), 0.0
                while True:
                    chunk = r.read(1 << 20)
                    if not chunk:
                        break
                    f.write(chunk)
                    got += len(chunk)
                    if total and time.time() - last > 5:
                        last = time.time()
                        print("    %d%%（%.0f / %.0f MB）" % (got * 100 // total, got / 1e6, total / 1e6), flush=True)
            if digest(part, kind) != want:
                part.unlink(missing_ok=True)
                raise RuntimeError("雜湊對不上（檔案可能壞了或被換過），已刪掉")
            part.replace(dest)
            print("  ✓ %s" % dest.name, flush=True)
            return True
        except Exception as e:  # noqa: BLE001
            print("  ! %s：%s" % (name, e), flush=True)
            time.sleep(5 * attempt)
    print("  ✗ %s 下載失敗：網路連不上 Hugging Face 的話，設 HF_ENDPOINT=https://hf-mirror.com 再試" % name, flush=True)
    return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default=os.environ.get("SING_DATA") or "/data/sing")
    ap.add_argument("--airvc", default=os.environ.get("AIRVC_ROOT") or "/app")
    ap.add_argument("--voxcpm", default=os.environ.get("VOXCPM_VARIANT") or "VoxCPM2")
    ap.add_argument("--check", action="store_true", help="只檢查，不下載")
    a = ap.parse_args()
    data, ok = Path(a.data), True
    print("【1】RVC 官方底模（練聲音用）", flush=True)
    for name, save, _size, sha in RVC_BASE:
        ok &= fetch(RVC_REPO, RVC_REV, name, data / "base" / save, "sha256", sha, a.check)
    print("【2】RVC 唱歌用的 HuBERT、RMVPE（AI-RVC 的 assets）", flush=True)
    assets = Path(a.airvc) / "assets"
    for name, save, _size, sha in AIRVC_ASSETS:
        ok &= fetch(RVC_REPO, RVC_REV, name, assets / save, "sha256", sha, a.check)
    if a.voxcpm in VOXCPM:
        repo, rev, files = VOXCPM[a.voxcpm]
        print("【3】%s（練聲音時模仿聲音用）" % a.voxcpm, flush=True)
        for name, _size, kind, want in files:
            ok &= fetch(repo, rev, name, data / "models" / a.voxcpm / name, kind, want, a.check)
    else:
        print("【3】略過 VoxCPM（--voxcpm none）：這台只能唱、不能練", flush=True)
    print("完成：全部都在。" if ok else "還有東西缺少或沒下載成功（看上面打 ✗ 的）。", flush=True)
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
