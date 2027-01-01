"""Rebuild both encoders offline with Zig 0.14.1. No weights required."""
import argparse
import hashlib
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parents[2] / "os" / "call-encoder.wasm"


def leb(n):
    data = bytearray()
    while n >= 128:
        data.append(128 | (n & 127))
        n >>= 7
    data.append(n)
    return data


def compile_variant(folder, dot):
    target = folder / ("dot.wasm" if dot else "simd.wasm")
    command = [
        sys.executable, "-m", "ziglang", "cc", "-target", "wasm32-freestanding",
        "-msimd128", "-mbulk-memory", "-O3", "-flto", "-nostdlib", "-fno-builtin",
        "-fno-strict-aliasing", "-ffp-contract=off", "-Wall", "-Wextra", "-Werror",
        "-Wl,--no-entry", "-Wl,--export-memory", "-Wl,--strip-all", f"-DUSE_DOT={int(dot)}",
    ]
    if dot:
        command.append("-mrelaxed-simd")
    subprocess.run([*command, "encoder.c", "-o", str(target)], cwd=HERE, check=True)
    return target.read_bytes()


def build():
    # A browser without relaxed SIMD can still validate the whole asset.
    # There is one cache entry, and only the selected module allocates RAM.
    with tempfile.TemporaryDirectory() as tmp:
        baseline = compile_variant(Path(tmp), False)
        optimized = compile_variant(Path(tmp), True)
    name = b"warmth.dot"
    section = leb(len(name)) + name + optimized
    return baseline + b"\0" + leb(len(section)) + section


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--check", action="store_true")
    options = parser.parse_args()
    binary = build()
    print(len(binary), hashlib.sha256(binary).hexdigest())
    if options.check:
        if options.output.read_bytes() != binary:
            raise SystemExit("Encoder does not match the local sources")
    else:
        options.output.write_bytes(binary)
        options.output.chmod(0o644)
