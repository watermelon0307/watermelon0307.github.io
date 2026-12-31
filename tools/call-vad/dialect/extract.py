"""Local feature extraction for Google FLEURS, CC BY 4.0. See README.
No download, microphone, speaker metadata or user recordings.
"""

import argparse
import hashlib
import tarfile
from pathlib import Path

import numpy as np

LANGS = ("cmn_hans_cn", "yue_hant_hk")
PREVIEW = LANGS + ("ja_jp", "en_us", "ko_kr")
OTHER = ("es_419", "vi_vn", "fr_fr", "th_th", "ru_ru", "de_de", "hi_in", "id_id")
FOLLOW_UP = {
    "cmn_hans_cn": "5dedef1014bdc9cbe766f35d6f9a1c34a010011348df28b746844ea13ae9ba7e",
    "yue_hant_hk": "53677ed901e52d4a8ee9fc341c206e766f430922b9968465d40b4fcb5830bd34",
}
SPLITS = {
    ("train", "cmn_hans_cn"): (
        329,
        "a0a229e411d3401a34d8235c0a429409ebcc82d796c870e5f080b4c9b1e395ec",
    ),
    ("train", "yue_hant_hk"): (
        269,
        "dd4110bc9df3b1ea039b1f323e934c90edd37868fe587ae6ebc4998e3c6142a7",
    ),
    ("dev", "cmn_hans_cn"): (
        64,
        "1c0c122f434395343fc6d6cd67a8f85b79d84e9d9000ba093d2a583ea7da8e38",
    ),
    ("dev", "yue_hant_hk"): (
        64,
        "5b55a704d3e2f9ca7c8aa052c597822d9aabdc131bbb7fe033a35a1b7d154678",
    ),
    ("test", "cmn_hans_cn"): (
        115,
        "fcd30ba9079319c648d79f7e71ac60d2ef7566e24b6010bc3f40c56924e92949",
    ),
    ("test", "yue_hant_hk"): (
        115,
        "b97aa0df28f7bbcd5f743df3fc7e3f4276a1d72e4b3197893240c25cbcb8d5af",
    ),
}
SR = 16000


def bands(n=32):
    mel = np.log(1 + np.array([90.0, 7300.0]) / 700.0)
    boundaries = 700 * (np.exp(np.linspace(*mel, n + 2)) - 1)
    bins = np.arange(129) * 62.5
    a, b, c = boundaries[:-2, None], boundaries[1:-1, None], boundaries[2:, None]
    return np.maximum(
        0, np.minimum((bins - a) / (b - a), (c - bins) / (c - a))
    ).T.astype(np.float32)


W = bands()
hann = (0.5 - 0.5 * np.cos(np.arange(256, dtype=np.float64) * (np.pi / 128))).astype(
    np.float32
)


def features(w):
    n = len(w) // 512
    if n < 12:
        return None
    x = np.pad(w[: n * 512], (64, 0))
    part = np.lib.stride_tricks.as_strided(x, shape=(n, 576), strides=(512 * 4, 4))
    part = np.pad(part, ((0, 0), (0, 64)), mode="reflect")
    buf = np.lib.stride_tricks.sliding_window_view(part, 256, axis=1)[:, ::128, :]
    spec = np.abs(np.fft.rfft(buf * hann)).astype(np.float32) ** 2
    mel = spec.reshape(-1, 129) @ W
    # power in each 8 ms window in dB, int16 hundredths
    return np.rint(1000 * np.log10(mel + 1e-14)).astype(np.int16)


def unpack(root, cfg, split, count, digest, save_test):
    data = root / cfg / "audio" / (split + ".tar.gz")
    if save_test and split == "test":
        Path("eval").mkdir(exist_ok=True)
    allf = []
    names = []
    with tarfile.open(data, "r|gz") as stream:
        for obj in stream:
            if not obj.isfile() or not obj.name.endswith(".wav") or obj.size > 3000000:
                continue
            raw = stream.extractfile(obj).read()
            off = raw.index(b"data") + 8
            if not (
                raw[:4] == b"RIFF"
                and int.from_bytes(raw[24:28], "little") == SR
                and raw[20] == 3
                and raw[22] == 1
            ):
                continue
            a = np.frombuffer(
                raw,
                dtype="<f4",
                offset=off,
                count=int.from_bytes(raw[off - 4 : off], "little") // 4,
            )
            f = features(a)
            if f is None:
                continue
            if split == "test" and save_test:
                Path("eval", f"test-{cfg}-{len(names)}.wav").write_bytes(raw)
            allf.append(f)
            names.append(obj.name.split("/")[-1].split(".")[0])
            if len(allf) >= count:
                break
    if hashlib.sha256(("\n".join(names) + "\n").encode()).hexdigest() != digest:
        raise ValueError(f"Unexpected archive order in {data}")
    print(cfg, split, len(names))
    np.savez(
        f"{split}-{cfg}.npz",
        spec=np.concatenate(allf),
        ends=np.cumsum(list(map(len, allf))),
    )


def preview_sets(root, include_test):
    # Build exactly the recorded subset. Eight out-of-scope languages
    # share a rejection class, never a language output.
    specs = {}
    for line in (
        Path(__file__)
        .with_name("preview-order.txt")
        .read_text(encoding="ascii")
        .splitlines()
    ):
        split, cfg, count, digest = line.split()
        specs[split, cfg] = (int(count), digest)
    for split in ("train", "dev", "test"):
        if split == "test" and not include_test:
            continue
        files, ends = [], []
        offset = 0
        for cfg in PREVIEW + OTHER:
            count, digest = specs[split, cfg]
            unpack(root, cfg, split, count, digest, include_test)
            if cfg in OTHER:
                with np.load(f"{split}-{cfg}.npz") as data:
                    files.append(data["spec"])
                    ends.append(data["ends"] + offset)
                    offset += len(files[-1])
        np.savez(
            f"{split}-other.npz", spec=np.concatenate(files), ends=np.concatenate(ends)
        )


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "root", type=Path, help="FLEURS data directory at the pinned revision"
    )
    ap.add_argument(
        "--test",
        action="store_true",
        help="Also write the held-out fixtures in the working directory for local evaluation",
    )
    group = ap.add_mutually_exclusive_group()
    group.add_argument(
        "--preview",
        action="store_true",
        help="Use the early candidate corpus. Run in a separate working directory.",
    )
    group.add_argument(
        "--follow-up",
        action="store_true",
        help="Include the 370 reserved Chinese evaluation clips.",
    )
    args = ap.parse_args()
    if args.preview:
        preview_sets(args.root, args.test)
    elif args.follow_up:
        for cfg, key in FOLLOW_UP.items():
            unpack(args.root, cfg, "test", 300, key, True)
    else:
        for (split, cfg), (count, key) in SPLITS.items():
            if split != "test" or args.test:
                unpack(args.root, cfg, split, count, key, args.test)
