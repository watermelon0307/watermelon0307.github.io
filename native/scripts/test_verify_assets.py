"""Run with python3 native/scripts/test_verify_assets.py. Only synthetic archives."""
import gzip
import tempfile
import unittest
import warnings
from pathlib import Path
from zipfile import ZipFile

from verify_assets import PREFIX, REQUIRED, verify


class VerifyAssets(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.web = self.folder / 'www'
        self.contents = {p: gzip.compress(b'language') if p.endswith('.gz') else b'html' for p in REQUIRED}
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

    def test_android_and_ios(self):
        for suffix in ['.apk', '.aab', '.ipa']:
            with self.subTest(suffix=suffix):
                self.assertEqual(verify(self.bundle(suffix), self.web), (len(self.contents), 3))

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
        self.contents['sw.js'] = b'edit'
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
