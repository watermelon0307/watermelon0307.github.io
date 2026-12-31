"""Endpoint experiment. Only local Pipecat Smart Turn 3.1 examples (CC BY 4.0).
Keep spectral features, provided language code and binary labels. No spoken
text, source paths or identifiers. Preserve source order within each shard.
"""

import io
import sys
import time
from pathlib import Path

import duckdb
import numpy as np
import soundfile as sf
from numpy.lib.stride_tricks import sliding_window_view

# Match Silero's 256-point squared-magnitude STFT with hop of 128.
# Retain the lowest partials and widen the upper bands progressively.
borders = np.array(
    [
        0,
        1,
        2,
        3,
        4,
        5,
        6,
        7,
        8,
        9,
        10,
        11,
        12,
        13,
        14,
        16,
        18,
        20,
        22,
        25,
        28,
        31,
        35,
        39,
        44,
        50,
        57,
        65,
        75,
        86,
        98,
        112,
        129,
    ]
)
window = (0.5 - 0.5 * np.cos(np.arange(256) * 2 * np.pi / 256)).astype("f")


def features(x):
    # Independent energy landmark for training only. Do not provide a
    # label-specific amount of trailing silence or the length of padding.
    x = x[-4 * 16000 :].astype("f")
    if len(x) < 6400:
        return None
    n = 128 * (len(x) // 128)
    e = np.mean(x[len(x) - n :].reshape(-1, 128) ** 2, axis=1)
    if e.max() < 1e-9:
        return None
    strength = np.convolve(e, np.ones(4) / 4, mode="same")
    last = np.where(strength >= np.max(strength) * 0.0025)[0][-1] + 1
    stop = len(x) - n + last * 128
    if stop < 5120:
        return None
    x = x[max(0, stop - 288 * 128 - 64) : stop]
    if len(x) > 288 * 128:
        x = x[-288 * 128 :]
    # Features are stored relative to the end in a variable-length buffer.
    steps = len(x) // 128
    x = x[-steps * 128 :]
    x = np.pad(x, (64, 64), mode="reflect")
    spectrum = np.fft.rfft(window * sliding_window_view(x, 256)[::128, :], axis=1)
    power = spectrum.real**2 + spectrum.imag**2
    p = np.add.reduceat(power, borders[:-1], axis=1)
    return (
        (np.maximum(np.minimum(128 + np.log(p + 1e-12) * 6, 255), 0))
        .round()
        .astype("uint8")
    )


def extract(path):
    db = duckdb.connect(config={"threads": 1, "memory_limit": "1100MB"})
    data = db.execute(
        "SELECT language,synthetic,endpoint_bool,audio.bytes FROM read_parquet(?)",
        [str(path)],
    )
    chunks = []
    rows = []
    t = time.monotonic()
    skips = 0
    while (row := data.fetchone()) is not None:
        lang, synth, y, raw = row
        x, hz = sf.read(io.BytesIO(raw), dtype="float32")
        assert hz == 16000 and x.ndim == 1
        f = features(x)
        if f is None:
            skips += 1
            continue
        chunks.append(f)
        rows.append((lang, int(synth), int(y), len(f)))
        if len(chunks) % 1000 == 0:
            print(len(chunks), round(time.monotonic() - t, 2))
    db.close()
    out = path.stem + ".npz"
    np.savez(
        out,
        x=np.concatenate(chunks),
        langs=np.array([r[0] for r in rows]),
        data=np.array([r[1:] for r in rows], dtype=np.int32),
    )
    print(
        out,
        len(rows),
        "skips",
        skips,
        "elapsed",
        round(time.monotonic() - t, 2),
        flush=True,
    )


if __name__ == "__main__":
    for arg in sys.argv[1:]:
        extract(Path(arg))
