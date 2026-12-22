"""Build or verify the public, dependency-free SDK archive from an explicit list."""
import argparse
import io
import pathlib
import zipfile

root = pathlib.Path(__file__).resolve().parents[2]
archive = root / 'docs/universe/warmth-sdk-1.zip'
source = [
    'yw-sdk.js',
    'yw-release.js',
    'tools/warmth-sdk/validate.mjs',
    'tools/warmth-sdk/index.d.ts',
    'tools/warmth-sdk/demo/app.json',
    'tools/warmth-sdk/demo/index.html',
    'tools/warmth-sdk/ink.warmth-app.json',
    'docs/universe/developer.md',
    'docs/universe/releases.md',
    'docs/universe/publisher.md',
    'docs/warmth-v1.5.63-release.md',
    'docs/warmth-v1.5.56-release.md',
    'docs/warmth-v1.5.45-release.md',
]

def build():
    raw = io.BytesIO()
    with zipfile.ZipFile(raw, 'w') as z:
        for name in source:
            row = zipfile.ZipInfo(name, (2026, 12, 18, 0, 0, 0))
            row.create_system = 3
            row.external_attr = 0o100644 << 16
            z.writestr(row, (root / name).read_bytes(), compress_type=zipfile.ZIP_DEFLATED)
    return raw.getvalue()

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true')
    opts = parser.parse_args()
    if opts.write:
        archive.write_bytes(build())
    with zipfile.ZipFile(archive) as published:
        assert published.namelist() == source
        for key in source:
            if published.read(key) != (root / key).read_bytes():
                raise SystemExit(f'Outdated SDK file {key}')
    print(f'{len(source)} SDK files verified')
