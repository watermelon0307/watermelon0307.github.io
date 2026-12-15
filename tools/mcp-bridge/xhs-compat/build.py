"""Rebuild the three WARMTH login-compatible clients from the verified upstream revision."""
import argparse
import gzip
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
REV = '795641f9ef051d8514b0ded54caf5a1658ce01b2'
VERSION = 'v2.8.0-warmth.1'
OUT = HERE.parents[2] / 'connect-local' / 'xhs' / VERSION
PLATFORMS = {'linux-x64': ('linux', 'amd64'), 'darwin-arm64': ('darwin', 'arm64'), 'win32-x64': ('windows', 'amd64')}


def build(source):
    os.environ.update(CGO_ENABLED='0', GOTOOLCHAIN='local', GOWORK='off', GOFLAGS='')
    for key in ('GOOS', 'GOARCH', 'GOEXPERIMENT'):
        os.environ.pop(key, None)

    def capture(*args):
        return subprocess.check_output(args, text=True).strip()

    if capture('go', 'env', 'GOVERSION') != 'go1.27.4':
        raise SystemExit('Use Go 1.27.4')
    # Never copy uncommitted files, user credentials, or an existing build from the checkout.
    subprocess.run(['git', 'clone', '--quiet', '--no-checkout', '--no-hardlinks', '--branch', 'v2.8.0',
                    '--depth', '1', source, 'src'], check=True)
    os.chdir('src')
    if capture('git', 'rev-parse', 'HEAD') != REV:
        raise SystemExit('Unexpected upstream release')
    subprocess.run(['git', '-c', 'core.autocrlf=false', 'checkout', '--quiet', '--detach', REV], check=True)
    if Path('LICENSE').read_bytes() != (HERE / 'LICENSE').read_bytes():
        raise SystemExit('Check upstream licensing')
    for name in ['main.go', 'xiaohongshu/login.go', 'xiaohongshu/warmth_login_test.go']:
        shutil.copyfile(HERE / 'overlay' / name, name)
    subprocess.run(['go', 'mod', 'verify'], check=True)
    subprocess.run(['go', 'test', '-mod=readonly', '-run', '^TestWarmth', './xiaohongshu'], check=True)
    manifest = {'version': VERSION, 'revision': REV, 'targets': {}}
    licenses = {'Go 1.27.4': Path(capture('go', 'env', 'GOROOT'))}
    OUT.mkdir(exist_ok=True, parents=True)
    for target, (system, arch) in PLATFORMS.items():
        os.environ.update(GOOS=system, GOARCH=arch)
        for line in capture('go', 'list', '-mod=readonly', '-deps', '-f',
                            '{{with .Module}}{{.Path}}@{{.Version}} {{.Dir}}{{end}}', '.').splitlines():
            if line:
                name, folder = line.split(' ', 1)
                licenses[name.rstrip('@')] = Path(folder)
        file = f'xiaohongshu-mcp-{system}-{arch}' + ('.exe' if system == 'windows' else '')
        subprocess.run(['go', 'build', '-mod=readonly', '-buildvcs=false', '-trimpath',
                        '-ldflags', '-s -w -X main.version=' + VERSION, '-o', '../' + file, '.'], check=True)
        data = Path('..', file).read_bytes()
        with (OUT / (file + '.gz')).open('wb') as dest:
            with gzip.GzipFile(filename='', mode='wb', fileobj=dest, mtime=0) as gz:
                gz.write(data)
        manifest['targets'][target] = dict(file=file, size=len(data), sha256=hashlib.sha256(data).hexdigest())
        print(file, len(data), flush=True)
    text = ['WARMTH CONNECT ' + VERSION + ' · https://github.com/xpzouying/xiaohongshu-mcp/tree/' + REV,
            'Modified files: main.go and xiaohongshu/login.go. Changes: RedNote sign-in navigation, QR validation and desktop entry.',
            'Sources: https://github.com/watermelon0307/watermelon0307.github.io/tree/main/tools/mcp-bridge/xhs-compat']
    for name, folder in sorted(licenses.items()):
        files = sorted(f for f in folder.iterdir() if f.is_file() and f.name.lower().startswith(('license', 'notice', 'copying')))
        if not files:
            raise SystemExit('Missing license for ' + name)
        for f in files:
            text.extend([name + ' / ' + f.name, f.read_text(encoding='utf-8').strip()])
    (OUT / 'NOTICES.txt').write_text('\n\n'.join(text) + '\n', encoding='utf-8')
    (HERE / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', default='https://github.com/xpzouying/xiaohongshu-mcp.git',
                        help='upstream git URL or file:///path/to/checkout')
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as work:
        os.chdir(work)
        build(args.source)
