"""Check the web resources inside an APK, AAB or IPA before releasing it."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

WEB = Path(__file__).resolve().parent.parent / 'www'
PREFIX = {'.apk': 'assets/public/', '.aab': 'base/assets/public/', '.ipa': 'Payload/App.app/public/'}
REQUIRED = {
    'index.html', 'index.app.js', 'sw.js',
    'vendor/tesseract/lang/chi_tra.traineddata.gz',
    'vendor/tesseract/lang/eng.traineddata.gz',
}


def digest(stream):
    sha = hashlib.sha256()
    for chunk in iter(lambda: stream.read(1024 * 1024), b''):
        sha.update(chunk)
    return sha.hexdigest()


def web_files(web):
    files = {p.relative_to(web).as_posix(): p for p in web.rglob('*') if p.is_file()}
    needed = set(REQUIRED)
    for profile in (web / 'assets/live2d').glob('*/profile.json'):
        moc = json.loads(profile.read_text(encoding='utf-8')).get('moc') or {}
        if moc.get('gz'):
            needed.add((profile.parent / moc['gz']).relative_to(web).as_posix())
    missing = sorted(needed - files.keys())
    if missing:
        raise ValueError('網站副本缺少必要檔案 ' + ', '.join(missing[:10]))
    return files


def verify(path, web=WEB):
    prefix = PREFIX[path.suffix.lower()]
    files = web_files(web)
    seen = set()
    errors = []
    compressed = 0
    with ZipFile(path) as package:
        for entry in package.infolist():
            if entry.is_dir() or not entry.filename.startswith(prefix):
                continue
            name = entry.filename[len(prefix):]
            if name in seen:
                errors.append('重複檔名 ' + name)
                continue
            seen.add(name)
            if name.endswith('.gz.gz') or (name.startswith('connect-local/xhs/') and
                                          name.rsplit('/', 1)[-1].startswith('xiaohongshu-mcp-')):
                errors.append('多餘封裝檔 ' + name)
            if name not in files:
                # Capacitor can add its own bridge and plugin files.
                continue
            source = files[name]
            if source.stat().st_size != entry.file_size:
                errors.append('大小不符 ' + name)
                continue
            with source.open('rb') as expected, package.open(entry) as actual:
                if digest(expected) != digest(actual):
                    errors.append('SHA-256 不符 ' + name)
                    continue
            if name.endswith('.gz'):
                with gzip.open(source, 'rb') as data:
                    # Read through EOF to verify the gzip trailer and checksum.
                    if not data.read(1):
                        errors.append('空壓縮檔 ' + name)
                    digest(data)
                compressed += 1
    missing = sorted(files.keys() - seen)
    if missing:
        errors.insert(0, '缺少 ' + str(len(missing)) + ' 個檔案 ' + ', '.join(missing[:10]))
    if errors:
        raise ValueError('\n'.join(errors[:12]))
    return len(files), compressed


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('packages', nargs='+', type=Path)
    for bundle in parser.parse_args().packages:
        count, gz = verify(bundle)
        print(f'{bundle.name} 已比對 {count} 個網站檔案，包含 {gz} 個 gzip 檔案')
