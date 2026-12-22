"""No Apple credentials, npm install, Xcode or local build needed."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile
import testflight_package as package


class TestFlightPackage(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.output = self.root/'Warmth-TestFlight.zip'
        self.readme = self.root/'README.md'
        self.readme.write_text('fixture')

    def test_export_and_no_overwrite(self):
        with patch.object(package,'verify') as preflight, patch.object(package,'inputs',
                return_value={package.ROOT+'/README.md':self.readme}):
            self.assertEqual(package.export(self.output),1)
            with ZipFile(self.output) as archive:
                self.assertEqual(archive.read(package.ROOT+'/README.md'),b'fixture')
            with self.assertRaisesRegex(ValueError,'已有檔案'):
                package.export(self.output)
            preflight.assert_called_once()

    def test_failed_preflight(self):
        with patch.object(package,'verify',side_effect=ValueError('fixture')):
            with self.assertRaisesRegex(ValueError,'fixture'):
                package.export(self.output)
        self.assertFalse(self.output.exists())

    def test_mac_collisions(self):
        files, names = {}, set()
        package.register(files, names, '試驗/Écho.swift', self.readme)
        for path in ['試驗/écho.swift','試驗/e\u0301cho.swift']:
            with self.assertRaisesRegex(ValueError,'重複'):
                package.register(files, names, path, self.readme)
        self.assertEqual(len(files),1)

    def test_path_safety(self):
        for path in ['.env','App/.env.local','../outside','/absolute','App/xcuserdata/a',r'App\bad', 'App/x:y']:
            with self.assertRaisesRegex(ValueError,'路徑'):
                package.register({},set(),path,self.readme)
        for name in ['AuthKey_Fixture.p8','key.P12','fake.mobileprovision']:
            src = self.root/name
            src.write_text('not a credential')
            with self.assertRaisesRegex(ValueError,'私密檔案'):
                package.register({},set(),name,src)
        alias = self.root/'alias'
        alias.symlink_to(self.readme)
        with self.assertRaisesRegex(ValueError,'一般檔案'):
            package.register({},set(),'alias',alias)

    def test_output_location(self):
        for path in [self.root/'output.ipa', package.IOS/'export.zip', package.NATIVE/'www/export.zip']:
            with self.assertRaises(ValueError):
                package.export(path)


if __name__ == '__main__':
    unittest.main()
