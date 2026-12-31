"""Fold batch normalization and per-output quantization, then build a
fixed-memory, inference-only module for the public endpoint classifier."""

import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import torch

HERE = Path(__file__).resolve().parent


def header(source, path):
    obj = torch.load(source, map_location="cpu", weights_only=True)
    state = {k: v.numpy().astype(np.float64) for k, v in obj["state"].items()}
    params = []
    scale = []
    bias = []

    def add(w, b):
        q = np.maximum(np.abs(w).max(axis=1) / 127, 1e-12)
        params.extend(np.rint(w / q[:, None]).astype("int8").ravel())
        scale.extend(q)
        bias.extend(b)

    for i in range(5):
        key = "stack." + str(i) + "."
        w = state[key + "0.weight"]
        bn = key + "1."
        gain = state[bn + "weight"] / np.sqrt(state[bn + "running_var"] + 1e-5)
        w = w * gain[:, None, None]
        b = state[bn + "bias"] - state[bn + "running_mean"] * gain
        add(w.transpose(0, 2, 1).reshape(len(w), -1), b)
    w = state["out.1.weight"].reshape(24, 32, 3).transpose(0, 2, 1)
    add(w.reshape(24, 96), state["out.1.bias"])
    add(state["out.4.weight"], state["out.4.bias"])
    with open(path, "w") as out:
        for kind, name, values, fmt in [
            ("signed char", "parameters", params, str),
            ("float", "scales", scale, lambda x: f"{x:.9e}f"),
            ("float", "base", bias, lambda x: f"{x:.9e}f"),
        ]:
            out.write(f"static const {kind} {name}[] = {{\n")
            out.writelines(
                ",".join(map(fmt, values[j : j + 24])) + ",\n"
                for j in range(0, len(values), 24)
            )
            out.write("};\n")
    print("trained", obj.get("i"), "weights", len(params), "rows", len(scale))


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        header(sys.argv[1], Path(tmp) / "end.h")
        subprocess.run(
            [
                sys.executable,
                "-m",
                "ziglang",
                "cc",
                "-target",
                "wasm32-freestanding",
                "-Os",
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
                sys.argv[2],
                str(HERE / "end.c"),
            ],
            check=True,
        )
    Path(sys.argv[2]).chmod(0o644)
