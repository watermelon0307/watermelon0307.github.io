"""Fold and quantize a local two-way transcript hint into freestanding WebAssembly."""

import argparse
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import torch

HERE = Path(__file__).resolve().parent
NAMES = ["cmn_hans_cn", "yue_hant_hk"]


def parameters(checkpoint, destination):
    state = torch.load(checkpoint, weights_only=True, map_location="cpu")
    if state["langs"] != NAMES:
        raise ValueError("The output order needs to be Mandarin and Cantonese")
    data = {
        key: val.numpy().astype(np.float64) for key, val in state["weights"].items()
    }

    def batch_norm(prefix):
        scale = data[prefix + ".weight"] / np.sqrt(data[prefix + ".running_var"] + 1e-5)
        bias = data[prefix + ".bias"] - data[prefix + ".running_mean"] * scale
        return scale, bias

    declarations = []
    packed = []

    def array(name, values, ctype="float"):
        fmt = (lambda x: f"{float(x):.9e}f") if ctype == "float" else str
        declarations.append(f"static const {ctype} {name}[] = {{")
        for start in range(0, len(values), 16):
            declarations.append(",".join(map(fmt, values[start : start + 16])) + ",")
        declarations.append("};")

    def fold(index, w, norm, offset=0):
        gain, shift = batch_norm(norm)
        scale = np.maximum(1e-9, np.max(np.abs(w), axis=1)) / 127.0
        array(f"scale{index}", scale * gain)
        array(f"bias{index}", shift + gain * offset)
        declarations.append(
            f"#define F{index} (weights+{len(packed)}),scale{index},bias{index}"
        )
        q = np.rint(w / scale[:, None]).astype(int)
        packed.extend(q.reshape(-1, 4, q.shape[1]).transpose(0, 2, 1).flatten())

    for i, layer in enumerate([0, 3, 7, 10, 14, 17]):
        w = data[f"layers.{layer}.weight"].transpose(0, 2, 1)
        fold(i, w.reshape(len(w), -1), f"layers.{layer + 1}")
    gain, shift = batch_norm("head.0")
    head = data["head.1.weight"]
    fold(6, head * gain, "head.2", head @ shift)
    weights, bias = data["head.5.weight"], data["head.5.bias"]
    delta = weights[1] - weights[0]
    scale = np.max(np.abs(delta)) / 127.0
    declarations.append(f"#define FINAL {len(packed)}")
    declarations.append(
        f"static const float last_bias={bias[1] - bias[0]:.9e}f, last_gain={scale:.9e}f;"
    )
    packed.extend(np.rint(delta / scale).astype(int))
    declarations.append(f"#define SIZE {len(packed)}")
    array("packed", packed, "signed char")

    # Sparse triangular filter bank. Share the voice activity FFT.
    mel = np.log(1 + np.array([90.0, 7300.0]) / 700.0)
    edges = 700 * (np.exp(np.linspace(*mel, 34)) - 1)
    bins = np.arange(129)[:, None] * 62.5
    a, b, c = edges[:-2], edges[1:-1], edges[2:]
    values = np.minimum((bins - a) / (b - a), (c - bins) / (c - b))
    ia, ib = np.where(values > 0)
    array("bins", ia, "unsigned char")
    array("mels", ib, "unsigned char")
    array("mix", values[ia, ib])
    declarations.append(f"#define BANDS {len(ia)}")
    destination.write_text("\n".join(declarations) + "\n", encoding="ascii")
    print("Step", state["iteration"], "weights", len(packed))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("checkpoint", type=Path)
    p.add_argument("--output", type=Path, default=HERE.parents[2] / "os/call-yue.wasm")
    opts = p.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        parameters(opts.checkpoint, Path(tmp) / "filters.h")
        subprocess.run(
            [
                sys.executable,
                "-m",
                "ziglang",
                "cc",
                "-target",
                "wasm32-freestanding",
                "-O3",
                "-msimd128",
                "-ffast-math",
                "-nostdlib",
                "-fno-builtin",
                "-I",
                tmp,
                "-Wl,--no-entry",
                "-Wl,--export-memory",
                "-Wl,--strip-all",
                "-o",
                opts.output,
                HERE / "hint.c",
            ],
            check=True,
        )
    opts.output.chmod(0o644)


if __name__ == "__main__":
    main()
