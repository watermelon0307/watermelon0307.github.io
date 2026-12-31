"""Build reproducible local stress inputs, never put audio on the website.

FLEURS, CC BY 4.0 and Piczak's ESC-10 subset, CC BY 3.0. See NOISE.md.
"""
import argparse
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly

LANGS = ["cmn_hans_cn", "ja_jp", "en_us", "yue_hant_hk", "ko_kr"]
RATE = 16000
SIDE = int(.64 * RATE)


def key(path):
    return sha256(path.read_bytes()).hexdigest()


def load_background(folder, fold=5):
    groups = defaultdict(list)
    manifest = "esc10-order.txt" if fold == 5 else "esc10-quiet.txt"
    for row in Path(__file__).with_name(manifest).read_text().splitlines():
        digest, name, kind = row.split()
        if not name.startswith(f"{fold}-"):
            continue
        source = folder / name
        if key(source) != digest:
            raise ValueError(f"Not an unmodified ESC-10 clip: {name}")
        rate, pcm = wavfile.read(source)
        if rate != 44100 or pcm.dtype != np.int16 or pcm.shape != (rate * 5,):
            raise ValueError("Expected a 5-second ESC-10 WAV")
        groups[kind].append((name, resample_poly(pcm.astype(float) / 32768., 160, 441)))
    if len(groups) != (8 if fold == 5 else 10) or not all(len(v) == 8 for v in groups.values()):
        raise ValueError("Incomplete noise manifest")
    return sorted(groups.items())


def rms(samples):
    power = np.sqrt(np.mean(samples ** 2))
    if not np.isfinite(power) or power < 1.e-7:
        raise ValueError("Empty or invalid audio")
    return power


def overlay(clean, noise, snr):
    # Join the five-second effects without introducing an abrupt new onset.
    edge = int(.1 * RATE)
    envelope = .5 - .5 * np.cos(np.linspace(0, np.pi, edge))
    length = len(clean) + 2 * SIDE
    tiled = noise.copy()
    while tiled.size < length:
        cross = tiled[-edge:] * (1 - envelope) + noise[:edge] * envelope
        tiled = np.concatenate((tiled[:-edge], cross, noise[edge:]))
    bed = tiled[:length]
    bed -= bed.mean()
    bed *= rms(clean) / rms(bed[SIDE:-SIDE]) * 10 ** (-snr / 20.)
    # Set one common peak limiter for the entire clip, preserving SNR.
    achieved = 20 * np.log10(rms(clean) / rms(bed[SIDE:-SIDE]))
    if abs(achieved - snr) > 1.e-5:
        raise ValueError("Wrong SNR")
    both = np.pad(clean, SIDE) + bed
    scale = min(1., .97 / np.max(np.abs(both)))
    return (both * scale).astype("<f4"), float(scale)


def generate(root, esc, dest, snr):
    labels = json.loads((root / "labels.json").read_text())
    sources = load_background(esc)
    if dest.resolve().is_relative_to(Path(__file__).resolve().parents[3]):
        raise ValueError("Keep recordings and references outside the project")
    dest.mkdir(mode=0o700, exist_ok=False)
    result, rows = {}, []
    for turn in range(16):
        for j, lang in enumerate(LANGS):
            src = root / f"test-{lang}-{turn}.wav"
            original = key(src)
            rate, clean = wavfile.read(src)
            if rate != RATE or clean.ndim != 1 or clean.dtype != np.float32:
                raise ValueError("Expected 16 kHz mono FLEURS float WAV")
            kind, sounds = sources[(turn + 3 * j) % len(sources)]
            name, noise = sounds[(j * 2 + turn // 8) % len(sounds)]
            mixed, scale = overlay(clean.astype(float), noise, snr)
            out = dest / src.name
            wavfile.write(out, RATE, mixed)
            digest = key(out)
            result[digest] = labels[original]
            rows.append(dict(i=len(rows), source=original, sha256=digest,
                             kind=kind, noise=name, gain=scale, ms=len(mixed)/16))
    if len(result) != 80 or len(set(row["noise"] for row in rows)) != 64:
        raise ValueError("Incomplete coverage")
    (dest / "noise.json").write_text(json.dumps(dict(snr=snr, sideMs=SIDE/16, rows=rows)))
    (dest / "labels.json").write_text(json.dumps(result))
    print(len(rows), "clips,", sum(row["ms"] for row in rows) / 1000, "s at", snr, "dB")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("readings", type=Path)
    cli.add_argument("effects", type=Path)
    cli.add_argument("dest", type=Path)
    cli.add_argument("--snr", type=int, choices=range(0, 31), default=10)
    args = cli.parse_args()
    generate(args.readings, args.effects, args.dest, args.snr)
