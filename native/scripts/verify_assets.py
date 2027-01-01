"""Check the web resources inside an APK, AAB or IPA before releasing it."""
import argparse
import base64
import gzip
import hashlib
import json
import re
from html.parser import HTMLParser
from pathlib import Path, PurePosixPath
from urllib.parse import unquote, urlsplit
from zipfile import ZipFile

WEB = Path(__file__).resolve().parent.parent / 'www'
PREFIX = {'.apk': 'assets/public/', '.aab': 'base/assets/public/', '.ipa': 'Payload/App.app/public/'}
# Dynamic pages have no references in index.html. Check the same list before
# copying and when checking the resulting archive, even if both omit a file.
OFFLINE_GROUPS = json.loads(Path(__file__).with_name('offline-assets.json').read_text(encoding='utf-8'))
OFFLINE_ASSETS = {name for group in OFFLINE_GROUPS.values() for name in group}
REQUIRED = OFFLINE_ASSETS | {
    'index.html', 'index.app.js', 'sw.js',
    'vendor/tesseract/lang/chi_tra.traineddata.gz',
    'vendor/tesseract/lang/eng.traineddata.gz',
}


def digest(stream):
    sha = hashlib.sha256()
    for chunk in iter(lambda: stream.read(1024 * 1024), b''):
        sha.update(chunk)
    return sha.hexdigest()


# Legacy launch runs account and lock synchronously. In the desktop entry
# the same account code is inline and the lock runs before the other deferred
# controllers. Both layouts require the vault before the cloud controller.
SYNC_SCRIPTS = (
    ('yw-idn.js', False), ('yw-lock.js', False),
    ('yowen-supabase.js', True), ('yowen-id.js', True),
    ('os/mcp-vault.js', True), ('yw-cloud-save.js', True),
)
STORE_HEADER = b'window.__YW_STORE_BUILD__ = true;\n'
RECALL_SCRIPTS = ('yw-mind.js', 'yw-memfile.js', 'yw-chapters.js')


class Entry(HTMLParser):
    """Resolve startup files from index.html without opening any URLs."""
    def __init__(self, web):
        super().__init__()
        self.web = web
        self.versions = []
        self.scripts = []
        self.assets = set()
        self.inline_account = False
        self.launch = False
        self.await_install = False
        self.installer = False
        self.recall_loader = False
        self.recall = []
        self.recall_body = False
        self.body = None
        self.script_count = 0

    def handle_data(self, text):
        if self.body is not None:
            self.body.append(text)

    def handle_endtag(self, tag):
        if tag == 'template':
            if not self.launch:
                raise ValueError('入口應用群組不完整')
            self.launch = False
            self.await_install = True
        elif tag == 'script' and self.body is not None:
            body = ''.join(self.body)
            self.body = None
            if self.recall_body:
                self.recall_body = False
                if body:
                    raise ValueError('記憶腳本標籤內不可有文字')
            elif self.await_install:
                if not self.installer or body.strip() != 'installWarmthTags()':
                    raise ValueError('入口應用群組未啟動')
                self.await_install = False
            elif self.inline_account and self.script_count == 1:
                path = self.web / 'yw-idn.js'
                if not path.is_file() or not body.strip() or body != '\n' + path.read_text(encoding='utf-8'):
                    raise ValueError('入口身分隔離程式與 yw-idn.js 不一致')
            elif 'const installWarmthTags =' in body and 'document.write(markup.join(""))' in body:
                self.installer = True
                self.recall_loader = ('node.dataset.recall' in body and 'node.getAttribute("integrity")' in body)

    def close(self):
        super().close()
        if self.await_install or self.launch or self.body is not None:
            raise ValueError('入口腳本或應用群組不完整')
        if self.recall_loader and (tuple(self.recall) != RECALL_SCRIPTS
                or tuple(name for name, _, _ in self.scripts if name in RECALL_SCRIPTS) != RECALL_SCRIPTS):
            raise ValueError('記憶腳本缺漏、重複或載入順序不同')
        if self.inline_account != self.installer:
            raise ValueError('身分或載入順序與入口版本不同')

    def check_recall(self, tag, attrs):
        # Match the narrow exception in installWarmthTags. Check the actual
        # script bytes too. A matching archive with a stale pin won't run.
        name = attrs.get('data-recall')
        if (not self.recall_loader or tag != 'script' or name not in RECALL_SCRIPTS
                or set(attrs) != {'src', 'defer', 'integrity', 'data-recall'}):
            raise ValueError('入口記憶腳本的載入方式不正確')
        path = self.web / name
        if not path.is_file():
            raise ValueError('入口缺少記憶腳本 ' + name)
        with path.open('rb') as stream:
            checksum = digest(stream)
        sri = 'sha256-' + base64.b64encode(bytes.fromhex(checksum)).decode('ascii')
        src = './' + name
        if attrs['src'] not in (src, src + '?v=' + checksum[:20]) or attrs['integrity'] != sri:
            raise ValueError('入口記憶腳本的檔名、版本或完整性不符 ' + name)
        self.recall.append(name)
        self.body = []
        self.recall_body = True

    def handle_starttag(self, tag, attrs):
        if self.launch and len(attrs) != len(dict(attrs)):
            raise ValueError('入口資源有重複屬性')
        attrs = dict(attrs)
        # A launch group is inert until the immediately following parser
        # script installs it. Never count an arbitrary template as running.
        if self.await_install and (tag != 'script' or attrs):
            raise ValueError('入口應用群組缺少啟動指令')
        if tag == 'template':
            if self.launch or not self.installer or 'data-wos-launch' not in attrs:
                raise ValueError('入口應用群組缺少啟動程式')
            self.launch = True
            return
        if self.launch and tag not in ('script', 'link', 'meta'):
            raise ValueError('入口應用群組只支援直接載入資源')
        if tag == 'meta' and attrs.get('name') == 'yw-build':
            self.versions.append(attrs.get('content'))
        if tag == 'script':
            self.script_count += 1
            url = attrs.get('src')
            if 'src' not in attrs:
                if self.launch:
                    raise ValueError('入口應用群組不支援行內程式')
                if 'data-account-root' in attrs or attrs.get('data-source') == 'yw-idn.js':
                    if (self.script_count != 1 or set(attrs) != {'data-account-root', 'data-source'}
                            or attrs.get('data-source') != 'yw-idn.js'):
                        raise ValueError('身分初始化重複、屬性或載入順序不同')
                    self.inline_account = True
                    self.assets.add('yw-idn.js')
                    self.scripts.append(('yw-idn.js', False, False))
                if attrs.get('type') in (None, 'text/javascript') and 'nomodule' not in attrs:
                    self.body = []
                return
        elif tag == 'link':
            url = attrs.get('href')
        else:
            return
        if self.launch:
            allowed = {'src', 'href', 'defer', 'type', 'rel', 'crossorigin', 'data-native-adapter', 'name', 'content'}
            if 'data-recall' in attrs or 'integrity' in attrs:
                self.check_recall(tag, attrs)
                allowed.update(('integrity', 'data-recall'))
            if (set(attrs) - allowed or not re.fullmatch(r'\./(?:[\w-]+/)*[\w.-]+\.(?:m?js|css)(?:\?v=[\w.-]+)?', url or '')
                    or (tag == 'link' and attrs.get('rel') != 'stylesheet')):
                raise ValueError('啟動程式無法載入入口資源 ' + str(url))
        if not url:
            return
        src = urlsplit(url)
        if src.scheme or src.netloc:
            return
        path = unquote(src.path).lstrip('/')
        if not path or '..' in path.split('/') or '\\' in path or '\x00' in path:
            raise ValueError('入口檔案路徑不正確')
        name = PurePosixPath(path).as_posix()
        self.assets.add(name)
        if tag == 'script':
            kind = (attrs.get('type') or '').strip().lower()
            if 'nomodule' in attrs or kind not in ('', 'text/javascript', 'application/javascript', 'module'):
                return
            if self.inline_account and name in dict(SYNC_SCRIPTS) and (not self.launch or kind == 'module'):
                raise ValueError('身分、權限或雲端存檔載入順序不同')
            delayed = 'defer' in attrs or kind == 'module'
            self.scripts.append((name, delayed, 'async' in attrs))


def entry_assets(web):
    entry = Entry(web)
    entry.feed((web / 'index.html').read_text(encoding='utf-8'))
    entry.close()
    sw = (web / 'sw.js').read_text(encoding='utf-8')
    builds = re.findall(r'^\s*const VERSION\s*=\s*"([^"]+)"\s*;', sw, re.M)
    if len(builds) != 1 or builds != entry.versions:
        raise ValueError('入口網頁與離線版本不一致')
    critical = dict(SYNC_SCRIPTS)
    scripts = [item for item in entry.scripts if item[0] in critical]
    expected = [(name, delayed or (entry.inline_account and name == 'yw-lock.js'), False)
                for name, delayed in SYNC_SCRIPTS]
    if scripts != expected or entry.scripts[0][0] != 'yw-idn.js':
        raise ValueError('身分、權限或雲端存檔腳本缺漏、重複或載入順序不同')
    if [s for s in entry.scripts if s[0] == 'index.app.js'] != [('index.app.js', True, False)]:
        raise ValueError('入口沒有載入主程式或主程式重複、非依序執行')
    if entry.inline_account:
        names = [s[0] for s in entry.scripts]
        if not names.index('yw-lock.js') < names.index('index.app.js') < names.index('yowen-supabase.js'):
            raise ValueError('鎖定、主程式與登入載入順序不同')
    return entry.assets | {'index.html', 'sw.js', 'yw-sqlite.wasm'}


def check_sources(files, startup, source):
    # These are the only executable copies generated from native/node_modules
    # instead of the website. They still have to match the packaged bytes.
    generated = {
        'vendor/tesseract/tesseract.min.js', 'vendor/tesseract/worker.min.js',
        'vendor/tesseract/core/tesseract-core-simd-lstm.wasm.js',
        'vendor/tesseract/core/tesseract-core-lstm.wasm.js',
    }
    code = {name for name in files if name.lower().endswith(('.html', '.js', '.mjs', '.css', '.wasm'))}
    for name in sorted(startup | OFFLINE_ASSETS | (code - generated)):
        original = source / name
        if not original.is_file() or not original.stat().st_size:
            raise ValueError('網站來源缺少或為空 ' + name)
        with original.open('rb') as expected, files[name].open('rb') as actual:
            # Only the store variant prepends this flag. Verify every other byte.
            if name == 'yw-native-runtime.js' and actual.read(len(STORE_HEADER)) != STORE_HEADER:
                actual.seek(0)
            if digest(expected) != digest(actual):
                raise ValueError('手機副本與網站來源不同 ' + name)


def web_files(web, source=None):
    files = {p.relative_to(web).as_posix(): p for p in web.rglob('*') if p.is_file()}
    for name in ('index.html', 'sw.js'):
        if name not in files:
            raise ValueError('網站副本缺少必要檔案 ' + name)
    startup = entry_assets(web)
    needed = REQUIRED | startup
    for profile in (web / 'assets/live2d').glob('*/profile.json'):
        moc = json.loads(profile.read_text(encoding='utf-8')).get('moc') or {}
        if moc.get('gz'):
            needed.add((profile.parent / moc['gz']).relative_to(web).as_posix())
    missing = sorted(needed - files.keys())
    if missing:
        raise ValueError('網站副本缺少必要檔案 ' + ', '.join(missing[:10]))
    for name in sorted(OFFLINE_ASSETS):
        if not files[name].stat().st_size:
            raise ValueError('離線資源為空 ' + name)
    if source is not None:
        check_sources(files, startup, source)
    return files


def verify(path, web=WEB, source=None):
    prefix = PREFIX[path.suffix.lower()]
    files = web_files(web, source)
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
            copied = files[name]
            if copied.stat().st_size != entry.file_size:
                errors.append('大小不符 ' + name)
                continue
            with copied.open('rb') as expected, package.open(entry) as actual:
                if digest(expected) != digest(actual):
                    errors.append('SHA-256 不符 ' + name)
                    continue
            if name.endswith('.gz'):
                with gzip.open(copied, 'rb') as data:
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
        count, gz = verify(bundle, source=WEB.parent.parent)
        print(f'{bundle.name} 已比對 {count} 個網站檔案，包含 {gz} 個 gzip 檔案')
