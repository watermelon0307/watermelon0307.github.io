"""Tests with fixture metadata. No Apple account, certificates or API calls."""
import plistlib
import shutil
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import testflight_check as check


class TestFlightCheck(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.archive = Path(self.tmp.name)/'Fixture.xcarchive'
        self.app = self.archive/'Products/Applications/App.app'
        for target, (suffix, _) in check.TARGETS.items():
            dest = self.app if not suffix else self.app/'PlugIns'/(target+'.appex')
            dest.mkdir(parents=True)
            source = check.IOS/target
            info = check.plist(source/'Info.plist')
            info.update(CFBundleIdentifier=check.APP_ID+suffix,CFBundleShortVersionString='1.0.0',CFBundleVersion='5.1',
                        CFBundleExecutable=target, CFBundleSupportedPlatforms=['iPhoneOS'], UIDeviceFamily=[1, 2])
            (dest/target).write_bytes(b'fixture')
            (dest/'Info.plist').write_bytes(plistlib.dumps(info))
            shutil.copy(source/'PrivacyInfo.xcprivacy', dest)

    def verify(self):
        with patch.object(check,'check_public',return_value=20):
            return check.verify(self.archive,'1.0.0','5.1')

    def test_match(self):
        self.assertEqual(self.verify(),20)

    def test_widget_build(self):
        widget=self.app/'PlugIns/WarmthWidget.appex/Info.plist'
        info=check.plist(widget)
        info['CFBundleVersion']='4.1'
        widget.write_bytes(plistlib.dumps(info))
        with self.assertRaisesRegex(ValueError,'WarmthWidget 組建'):
            self.verify()

    def test_missing_scheme(self):
        target=self.app/'Info.plist'
        info=check.plist(target)
        del info['CFBundleURLTypes']
        target.write_bytes(plistlib.dumps(info))
        with self.assertRaisesRegex(ValueError,'OAuth'):
            self.verify()

    def test_missing_privacy(self):
        (self.app/'PlugIns/WarmthShare.appex/PrivacyInfo.xcprivacy').unlink()
        with self.assertRaises(FileNotFoundError):
            self.verify()

    def test_incomplete_extension(self):
        (self.app/'PlugIns/WarmthBroadcast.appex/WarmthBroadcast').unlink()
        with self.assertRaisesRegex(ValueError, 'WarmthBroadcast 缺少執行檔'):
            self.verify()

    def test_extension_count(self):
        (self.app/'PlugIns/Unexpected.appex').mkdir()
        with self.assertRaisesRegex(ValueError, '擴充'):
            self.verify()

    def test_invalid_devices(self):
        path = self.app/'Info.plist'
        info = check.plist(path)
        for key, value, message in (
            ('CFBundleSupportedPlatforms', ['iPhoneSimulator'], '真機'),
            ('UIDeviceFamily', [1], 'iPad'),
            ('UISupportedInterfaceOrientations', ['UIInterfaceOrientationPortrait'], '左右橫向'),
            ('UISupportedInterfaceOrientations~ipad', [*check.PHONE,'bogus'], 'iPad 各方向')
        ):
            with self.subTest(key=key):
                path.write_bytes(plistlib.dumps({**info, key:value}))
                with self.assertRaisesRegex(ValueError, message):
                    self.verify()

    def test_bad_build_number(self):
        for value in ('1.1.1.1', '0.1', '1.999', '10000', 'nightly'):
            with self.assertRaisesRegex(ValueError, '請填正確組建編號'):
                check.verify(self.archive,'1.0.0',value)

    def test_invalid_package(self):
        (self.app/'capacitor.config.json').write_text('{"appId":"preview","server":{"url":"https://example.invalid"}}')
        with self.assertRaisesRegex(ValueError,'Bundle ID'):
            check.check_public(self.app)

    def test_stale_start_path(self):
        (self.app/'capacitor.config.json').write_text('{"appId":"io.github.watermelon0307.warmth","server":{"appStartPath":"/"},"packageClassList":["AppPlugin","CAPBrowserPlugin"]}')
        (self.app/'public').mkdir()
        (self.app/'public/yw-native-runtime.js').write_bytes(check.STORE_HEADER)
        with self.assertRaisesRegex(ValueError,'啟動頁'):
            check.check_public(self.app)

    def test_plain_web(self):
        (self.app/'capacitor.config.json').write_text('{"appId":"io.github.watermelon0307.warmth","packageClassList":["AppPlugin","CAPBrowserPlugin"]}')
        (self.app/'public').mkdir()
        (self.app/'public/yw-native-runtime.js').write_text('// local web build')
        with self.assertRaisesRegex(ValueError,'非商店版'):
            check.check_public(self.app)


if __name__ == '__main__':
    unittest.main()
