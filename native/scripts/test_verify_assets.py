"""Run with python3 native/scripts/test_verify_assets.py. Only synthetic archives."""
import base64
import gzip
import hashlib
import shutil
import tempfile
import unittest
import warnings
from pathlib import Path
from zipfile import ZipFile

from verify_assets import OFFLINE_ASSETS, OFFLINE_GROUPS, PREFIX, REQUIRED, entry_assets, verify


class VerifyAssets(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.web = self.folder / 'www'
        self.contents = {p: gzip.compress(b'language') if p.endswith('.gz') else b'html' for p in REQUIRED}
        for path in ['yw-idn.js', 'yw-lock.js', 'yowen-supabase.js', 'os/mcp-vault.js',
                     'yw-cloud-save.js', 'yowen-id.js', 'yw-chat-sync.js', 'yw-sqlite.wasm', 'os/notes.css', 'yw-native-runtime.js']:
            self.contents[path] = b'fixture'
        self.contents['sw.js'] = b'const VERSION = "test1";'
        self.contents['index.html'] = b"""<meta name="yw-build" content="test1">
        <script src="./yw-idn.js" data-account-root></script><script src="./yw-lock.js"></script>
        <link rel="modulepreload" href="./index.app.js">
        <link rel="stylesheet" href="/os/notes.css?v=123#page">
        <link rel="icon" href="data:image/svg+xml,test">
        <script type="module" src="index.app.js"></script>
        <script defer src="./yowen-supabase.js"></script><script defer src="./yowen-id.js"></script>
        <script defer src="./os/mcp-vault.js"></script><script defer src="./yw-cloud-save.js"></script>
        <script defer src="./yw-chat-sync.js?v=2"></script>
        <script defer src="./yw-native-runtime.js"></script>"""
        self.model = 'assets/live2d/example/model.moc3.gz'
        self.contents[self.model] = gzip.compress(b'model')
        self.contents['assets/live2d/example/profile.json'] = b'{"moc":{"gz":"model.moc3.gz"}}'
        for key, data in self.contents.items():
            path = self.web / key
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_bytes(data)

    def bundle(self, extension='.apk', duplicate=False):
        path = self.folder / ('test' + extension)
        with ZipFile(path, 'w') as out:
            for name, value in self.contents.items():
                out.writestr(PREFIX[extension] + name, value)
            out.writestr(PREFIX[extension] + 'cordova.js', '')
            if duplicate:
                with warnings.catch_warnings():
                    warnings.filterwarnings('ignore', category=UserWarning, message='Duplicate name:.*')
                    out.writestr(PREFIX[extension] + self.model, self.contents[self.model])
        return path

    def test_real_entry(self):
        web = Path(__file__).resolve().parents[2]
        startup = entry_assets(web)
        for asset in ('yw-idn.js', 'yw-lock.js', 'index.app.js', 'yw-cloud-save.js', 'os/mcp-vault.js'):
            self.assertIn(asset, startup)
        self.assertTrue({'yw-mind.js', 'yw-memfile.js', 'yw-chapters.js'} <= startup)
        self.assertFalse([name for name in startup if not (web / name).is_file()])

    def use_inline_entry(self):
        self.replace_entry(b'<script src="./yw-idn.js" data-account-root></script><script src="./yw-lock.js"></script>',
                           b'<script data-account-root data-source="yw-idn.js">\nfixture</script>'
                           b'<script>const installWarmthTags = () => document.write(markup.join(""))</script>')
        self.replace_entry(b'<script type="module" src="index.app.js"></script>',
                           b'<template data-wos-launch><script defer src="./yw-lock.js"></script>'
                           b'<script type="module" src="./index.app.js"></script>')
        self.replace_entry(b'<script defer src="./yw-cloud-save.js"></script>',
                           b'<script defer src="./yw-cloud-save.js"></script>'
                           b'</template><script>installWarmthTags()</script>')

    def use_recall_entry(self):
        self.use_inline_entry()
        self.replace_entry(b'document.write(markup.join(""))',
                           b'(node.dataset.recall, node.getAttribute("integrity"), document.write(markup.join("")))')
        tags = []
        for name in ('yw-mind.js', 'yw-memfile.js', 'yw-chapters.js'):
            data = ('// ' + name).encode()
            (self.web / name).write_bytes(data)
            self.contents[name] = data
            digest = hashlib.sha256(data).digest()
            sri = base64.b64encode(digest).decode()
            version = '?v=' + digest.hex()[:20] if name == 'yw-mind.js' else ''
            tags.append((f'<script defer src="./{name}{version}" integrity="sha256-{sri}" '
                         f'data-recall="{name}"></script>').encode())
        self.replace_entry(b'</template>', b''.join(tags) + b'</template>')
        return tags

    def test_pinned_recall_archives(self):
        self.use_recall_entry()
        for suffix in PREFIX:
            with self.subTest(suffix=suffix):
                self.assertEqual(verify(self.bundle(suffix), self.web), (len(self.contents), 3))
        name = 'yw-mind.js'
        self.contents[name] = self.contents[name].replace(b'mind', b'bind')
        (self.web / name).write_bytes(self.contents[name])
        with self.assertRaisesRegex(ValueError, '完整性'):
            verify(self.bundle(), self.web)

    def test_recall_tags_must_be_complete_and_loadable(self):
        mind, memfile, chapters = self.use_recall_entry()
        source = self.contents['index.html']
        for before, after in [
            (mind, b''), (mind, mind + mind), (memfile + chapters, chapters + memfile),
            (mind, mind.replace(b'?v=', b'?v=1')),
            (mind, mind.replace(b'integrity=', b'wrong=')),
            (mind, mind.replace(b'data-recall=', b'other=')),
            (mind, mind.replace(b'sha256-', b'sha384-')),
            (mind, mind.replace(b'defer ', b'')),
            (mind, mind.replace(b'defer ', b'defer async ')),
            (mind, mind.replace(b'defer ', b'defer src="./old.js" ')),
            (mind, mind.replace(b'></script>', b'>inert</script>')),
            (mind, mind.replace(b'yw-mind.js', b'yw-cloud-save.js')),
            (mind, mind.replace(b'./yw-mind.js', b'./yw-memfile.js')),
            (mind, b'<script defer src="./yw-mind.js"></script>'),
            (mind, mind + b'<script defer src="./yw-mind.js"></script>'),
            (b'node.dataset.recall', b'node.dataset.other'),
        ]:
            with self.subTest(change=after):
                self.contents['index.html'] = source
                self.replace_entry(before, after)
                with self.assertRaises(ValueError):
                    verify(self.bundle(), self.web)

    def test_inline_launcher_archives(self):
        self.use_inline_entry()
        for suffix in PREFIX:
            with self.subTest(suffix=suffix):
                self.assertEqual(verify(self.bundle(suffix), self.web), (len(self.contents), 3))

    def test_inline_controller_stale_or_inert(self):
        self.use_inline_entry()
        source = self.contents['index.html']
        for before, after in [
            (b'\nfixture</script>', b'\nchanged</script>'),
            (b'data-account-root', b'async data-account-root'),
            (b'data-account-root', b''),
            (b'<script data-account-root', b'<script src="./os/boot.js"></script><script data-account-root'),
            (b'data-source="yw-idn.js"', b'data-source="yw-lock.js"'),
            (b'document.write(markup.join(""))', b''),
            (b'data-wos-launch', b''),
            (b'installWarmthTags()', b''),
            (b'<script>installWarmthTags()', b'<script type="text/plain">installWarmthTags()'),
            (b'defer src="./yw-lock.js"', b'src="./yw-lock.js"'),
            (b'defer src="./yw-cloud-save.js"', b'async src="./yw-cloud-save.js"'),
            (b'defer src="./os/mcp-vault.js"', b'type="text/plain" src="./os/mcp-vault.js"'),
            (b'os/mcp-vault.js', b'yw-cloud-save.js'),
            (b'yowen-id.js', b'yw-idn.js'),
            (b'</template>', b''),
        ]:
            with self.subTest(change=(before, after)):
                self.contents['index.html'] = source
                self.replace_entry(before, after)
                with self.assertRaises(ValueError):
                    verify(self.bundle(), self.web)

    def test_android_and_ios(self):
        for suffix in ['.apk', '.aab', '.ipa']:
            with self.subTest(suffix=suffix):
                self.assertEqual(verify(self.bundle(suffix), self.web), (len(self.contents), 3))

    def replace_entry(self, before, after):
        original = self.contents['index.html']
        self.assertIn(before, original)
        self.contents['index.html'] = original.replace(before, after)
        (self.web / 'index.html').write_bytes(self.contents['index.html'])

    def test_missing_from_both_copy_and_app(self):
        for name in ['yw-cloud-save.js', 'yw-sqlite.wasm', 'os/notes.css', 'os/mcp-vault.js']:
            with self.subTest(name=name):
                (self.web / name).unlink()
                body = self.contents.pop(name)
                with self.assertRaisesRegex(ValueError, '網站副本缺少必要檔案'):
                    verify(self.bundle(), self.web)
                self.contents[name] = body
                (self.web / name).write_bytes(body)

    def test_dynamic_routes_are_required_even_when_missing_from_both_copies(self):
        self.assertTrue({
            'os/Workspace.html', 'os/workspace.js', 'os/todo-core.js', 'os/album-store.js',
            'os/mood-store.js', 'os/device-page.js', 'os/skin/Device.css', 'os/Shortcuts.html',
            'os/shortcuts-page.js', 'os/weather-bottle/wb-core.js',
        } <= OFFLINE_ASSETS)
        self.assertEqual(len(OFFLINE_ASSETS), sum(map(len, OFFLINE_GROUPS.values())))
        for name in sorted(OFFLINE_ASSETS):
            with self.subTest(name=name):
                (self.web / name).unlink()
                body = self.contents.pop(name)
                with self.assertRaisesRegex(ValueError, '網站副本缺少必要檔案') as raised:
                    verify(self.bundle(), self.web)
                self.assertIn(name, str(raised.exception))
                self.contents[name] = body
                (self.web / name).write_bytes(body)

    def test_empty_route_even_when_archive_matches(self):
        name = 'os/workspace.js'
        self.contents[name] = b''
        (self.web / name).write_bytes(b'')
        with self.assertRaisesRegex(ValueError, '離線資源為空'):
            verify(self.bundle('.ipa'), self.web)

    def test_same_length_stale_copies_of_lazy_code(self):
        for ext in ('.mjs', '.js', '.css', '.html', '.wasm'):
            name = 'os/extra' + ext
            self.contents[name] = b'old'
            (self.web / name).write_bytes(b'old')
        source = self.folder / 'source'
        shutil.copytree(self.web, source)
        for suffix in PREFIX:
            archive = self.bundle(suffix)
            verify(archive, self.web, source)
            for name in sorted(OFFLINE_ASSETS | {k for k in self.contents if k.startswith('os/extra')}):
                with self.subTest(name=name, suffix=suffix):
                    (source / name).write_bytes(b'x' * len(self.contents[name]))
                    with self.assertRaisesRegex(ValueError, '網站來源不同') as raised:
                        verify(archive, self.web, source)
                    self.assertIn(name, str(raised.exception))
                    (source / name).write_bytes(self.contents[name])

    def test_generated_ocr_code_must_match_the_bundle(self):
        source = self.folder / 'source'
        shutil.copytree(self.web, source)
        name = 'vendor/tesseract/worker.min.js'
        self.contents[name] = b'worker'
        (self.web / name).write_bytes(self.contents[name])
        verify(self.bundle(), self.web, source)
        self.contents[name] = b'broken'
        with self.assertRaisesRegex(ValueError, 'SHA-256'):
            verify(self.bundle(), self.web, source)

    def test_ocr_exceptions_are_specific_to_generated_files(self):
        source = self.folder / 'source'
        shutil.copytree(self.web, source)
        name = 'vendor/tesseract/extra.js'
        self.contents[name] = b'fixture'
        (self.web / name).write_bytes(self.contents[name])
        with self.assertRaisesRegex(ValueError, '網站來源缺少'):
            verify(self.bundle('.ipa'), self.web, source)

    def test_entry_cannot_omit_sync_load(self):
        self.replace_entry(b'<script defer src="./yw-cloud-save.js"></script>', b'')
        with self.assertRaisesRegex(ValueError, '腳本缺漏'):
            verify(self.bundle(), self.web)

    def test_entry_cannot_load_vault_late(self):
        self.replace_entry(b'os/mcp-vault.js', b'tmp.js')
        self.replace_entry(b'yw-cloud-save.js', b'os/mcp-vault.js')
        self.replace_entry(b'tmp.js', b'yw-cloud-save.js')
        with self.assertRaisesRegex(ValueError, '載入順序'):
            verify(self.bundle(), self.web)

    def test_account_must_be_first(self):
        self.replace_entry(b'<script src="./yw-idn.js"', b'<script src="./os/boot.js"></script><script src="./yw-idn.js"')
        with self.assertRaisesRegex(ValueError, '載入順序'):
            verify(self.bundle(), self.web)

    def test_cloud_controller_cannot_be_async(self):
        self.replace_entry(b'defer src="./yw-cloud-save.js"', b'async src="./yw-cloud-save.js"')
        with self.assertRaisesRegex(ValueError, '載入順序'):
            verify(self.bundle(), self.web)

    def test_disabled_sync_script_is_not_a_dependency_load(self):
        self.replace_entry(b'defer src="./yw-cloud-save.js"', b'type="text/plain" defer src="./yw-cloud-save.js"')
        with self.assertRaisesRegex(ValueError, '腳本缺漏'):
            verify(self.bundle(), self.web)

    def test_duplicate_version(self):
        version = b'<meta name="yw-build" content="test1">'
        self.replace_entry(version, version + version)
        with self.assertRaisesRegex(ValueError, '離線版本不一致'):
            verify(self.bundle(), self.web)

    def test_duplicate_cloud_load(self):
        script = b'<script defer src="./yw-cloud-save.js"></script>'
        self.replace_entry(script, script + script)
        with self.assertRaisesRegex(ValueError, '重複'):
            verify(self.bundle(), self.web)

    def test_preloading_is_not_execution(self):
        self.replace_entry(b'<script type="module" src="index.app.js"></script>', b'')
        with self.assertRaisesRegex(ValueError, '入口沒有載入主程式'):
            verify(self.bundle(), self.web)

    def test_mixed_builds(self):
        self.replace_entry(b'content="test1"', b'content="test2"')
        with self.assertRaisesRegex(ValueError, '離線版本不一致'):
            verify(self.bundle(), self.web)

    def test_missing_version(self):
        self.replace_entry(b'name="yw-build"', b'name="other"')
        with self.assertRaisesRegex(ValueError, '離線版本不一致'):
            verify(self.bundle(), self.web)

    def test_outside_entry_paths(self):
        self.replace_entry(b'os/notes.css', b'os/%2e%2e/other.css')
        with self.assertRaisesRegex(ValueError, '入口檔案路徑'):
            verify(self.bundle(), self.web)

    def test_old_web_copy_fails_even_when_package_matches_it(self):
        source = self.folder / 'source'
        shutil.copytree(self.web, source)
        for name in ['index.app.js', 'yw-cloud-save.js', 'sw.js']:
            with self.subTest(name=name):
                (source / name).write_bytes(self.contents[name] + b' updated')
                with self.assertRaisesRegex(ValueError, '網站來源不同'):
                    verify(self.bundle(), self.web, source)
                (source / name).write_bytes(self.contents[name])
        (source / 'yw-sqlite.wasm').unlink()
        with self.assertRaisesRegex(ValueError, '網站來源缺少'):
            verify(self.bundle(), self.web, source)

    def test_runtime_matches_both_packaging_variants(self):
        source = self.folder / 'source'
        shutil.copytree(self.web, source)
        name = 'yw-native-runtime.js'
        verify(self.bundle(), self.web, source)
        self.contents[name] = b'window.__YW_STORE_BUILD__ = true;\n' + self.contents[name]
        (self.web / name).write_bytes(self.contents[name])
        verify(self.bundle('.aab'), self.web, source)
        self.contents[name] += b' changed'
        (self.web / name).write_bytes(self.contents[name])
        with self.assertRaisesRegex(ValueError, '網站來源不同'):
            verify(self.bundle('.ipa'), self.web, source)

    def test_android_unpacked_gzip(self):
        for name in list(self.contents):
            if name.endswith('.gz'):
                self.contents[name[:-3]] = gzip.decompress(self.contents.pop(name))
        with self.assertRaisesRegex(ValueError, '缺少 3 個檔案'):
            verify(self.bundle(), self.web)

    def test_staging_wrapper_must_not_ship(self):
        self.contents[self.model + '.gz'] = gzip.compress(self.contents[self.model])
        with self.assertRaisesRegex(ValueError, '多餘封裝檔'):
            verify(self.bundle(), self.web)

    def test_same_size_wrong_bytes(self):
        self.contents['sw.js'] = self.contents['sw.js'].replace(b'test1', b'test2')
        with self.assertRaisesRegex(ValueError, 'SHA-256'):
            verify(self.bundle(), self.web)

    def test_duplicate(self):
        with self.assertRaisesRegex(ValueError, '重複檔名'):
            verify(self.bundle(duplicate=True), self.web)

    def test_profile_dependency_missing_in_source(self):
        (self.web / self.model).unlink()
        with self.assertRaisesRegex(ValueError, '網站副本缺少必要檔案'):
            verify(self.bundle(), self.web)

    def test_corrupt_source_and_bundle(self):
        self.contents[self.model] = b'broken'
        (self.web / self.model).write_bytes(self.contents[self.model])
        with self.assertRaises(gzip.BadGzipFile):
            verify(self.bundle(), self.web)

    def test_no_desktop_executables(self):
        self.contents['connect-local/xhs/test/xiaohongshu-mcp-linux-amd64'] = b'not an executable'
        with self.assertRaisesRegex(ValueError, '多餘封裝檔'):
            verify(self.bundle(), self.web)


if __name__ == '__main__':
    unittest.main()
