"""Build WARMTH's single-stream 16 kHz Silero VAD v6.3.

The input is the upstream MIT-licensed safetensors file. The only model
artifact copied to the application is os/call-vad.wasm. No network access or
ML runtime is needed to rebuild this file.
"""
import argparse
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import sys
import tempfile

HERE = Path(__file__).parent.resolve()
DIGEST = "64cf7fecff23d5f1c4053940a94290b21959efae78b32b6e535f69758591797d"


def encode(weights):
    # Keep the half-precision sign and mantissa bit for bit. Seven common
    # exponents fit in three bits. The escape carries all five exponent
    # bits, including zero for subnormal numbers. LSB-first byte stream.
    pending = width = 0
    out = bytearray()
    for half in weights:
        exp = (half >> 10) & 31
        code = exp - 8 if 8 <= exp < 15 else (exp << 3) | 7
        word = (half & 1023) | ((half & 0x8000) >> 5) | (code << 11)
        pending |= word << width
        width += 14 if code < 7 else 19
        while width >= 8:
            out.append(pending & 255)
            pending >>= 8
            width -= 8
    if width:
        out.append(pending)
    return out


def pack(source, header):
    data = source.read_bytes()
    if hashlib.sha256(data).hexdigest() != DIGEST:
        raise ValueError("Expected Silero VAD 6.3 silero_vad_16k.safetensors")
    size = int.from_bytes(data[:8], 'little')
    entries = json.loads(data[8:8 + size])
    packed = []
    offsets = []
    for name, meta in entries.items():
        if name == 'stft_conv.weight':
            continue  # Analytical Hann window and Fourier basis, computed once.
        start, end = meta['data_offsets']
        values = [x for x, in struct.iter_unpack('<f', data[8+size+start:8+size+end])]
        if name.startswith('conv') and name.endswith('.weight'):
            # Pack 3 time steps of contiguous channels into one inner product.
            out, inc, width = meta['shape']
            values = [values[(o*inc+i)*width+t]
                      for o in range(out) for t in range(width) for i in range(inc)]
        offsets.append(f"#define {name.replace('.', '_')} (params+{len(packed)})")
        packed.extend(struct.unpack('<H', struct.pack('<e', x))[0] for x in values)
    with header.open('w', encoding='ascii') as f:
        print('\n'.join(offsets), file=f)
        print(f'#define WEIGHTS {len(packed)}', file=f)
        packed = encode(packed)
        print('static const unsigned char packed[] = {', file=f)
        for i in range(0, len(packed), 16):
            print(','.join(map(str, packed[i:i + 16])) + ',', file=f)
        print('};', file=f)


def uleb(n):
    buf = bytearray()
    while n >= 128:
        buf.append(128 | (n & 127))
        n >>= 7
    buf.append(n)
    return buf


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('--output', type=Path, default=HERE.parent.parent / 'os/call-vad.wasm')
    parser.add_argument('--clang', help="Clang with wasm-ld. Otherwise use Python ziglang 0.14.1.")
    opts = parser.parse_args()
    cc = [opts.clang] if opts.clang else [sys.executable, '-m', 'ziglang', 'cc']
    with tempfile.TemporaryDirectory() as tmp:
        pack(opts.source, Path(tmp) / "weights.h")
        build = [*cc, '-target', 'wasm32-freestanding', '-O3', '-nostdlib', '-fno-builtin',
                 '-I', tmp, '-Wl,--no-entry', '-Wl,--strip-all', str(HERE / 'voice.c')]
        subprocess.run([*build, '-Wl,--export-memory', '-o', str(opts.output)], check=True)
        # A small alternative score kernel, no copy of the coefficients.
        # Older engines ignore this section and use the scalar implementation.
        kernel = Path(tmp) / 'score.wasm'
        subprocess.run([*build, '-msimd128', '-Wl,--import-memory', '-Wl,-z,stack-size=0',
                        '-o', str(kernel)], check=True)
        name = b'warmth.simd'
        payload = uleb(len(name)) + name + kernel.read_bytes()
        with opts.output.open('ab') as out:
            out.write(b'\0' + uleb(len(payload)) + payload)
    opts.output.chmod(0o644)


if __name__ == '__main__':
    main()
