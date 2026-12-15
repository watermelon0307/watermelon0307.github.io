"""Build a reproducible, source-only public kit. No directory walks or local config."""
import io
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo

source = Path(__file__).resolve().parents[1]
dest = source.parents[1] / 'connect-local' / 'warmth-connect.zip'
files = [
    'start.mjs', 'bridge.mjs', 'xiaohongshu.mjs', 'xhs-compat/manifest.json',
    'personal/meituan.py', 'personal/meituan-requirements.txt',
    'personal/install.mjs', 'personal/package.json',
    'personal/package-lock.json', 'personal/requirements.txt',
    'personal/Start.cmd', 'personal/Start.command', 'personal/README.md',
]
buffer = io.BytesIO()
with ZipFile(buffer, 'w') as archive:
    for path in files:
        name = Path(path).name if path.endswith(('.cmd', '.command', '.md')) else path
        entry = ZipInfo('warmth-connect/' + name)
        entry.create_system = 3
        entry.external_attr = (0o100755 if path.endswith('.command') else 0o100644) << 16
        data = (source / path).read_bytes().replace(b'\r\n', b'\n')
        if path.endswith('.cmd'):
            data = data.replace(b'\n', b'\r\n')
        archive.writestr(entry, data)

if sys.argv[1:] == ['--check']:
    if dest.read_bytes() != buffer.getvalue():
        sys.exit('個人部署包已過期，請重新執行 python3 tools/mcp-bridge/personal/build.py')
else:
    dest.write_bytes(buffer.getvalue())
print(dest.name, len(buffer.getvalue()), 'bytes')
