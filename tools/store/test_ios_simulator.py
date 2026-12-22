from pathlib import Path
import base64
import subprocess
import plistlib
import tempfile
import unittest
from unittest.mock import patch

import ios_simulator as smoke

RUNTIME = 'com.apple.CoreSimulator.SimRuntime.iOS-27-0'
MODEL = 'com.apple.CoreSimulator.SimDeviceType.'
ID = '7BB254A9-F50B-4DC3-8075-22E7D29A03A1'


PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=')


def device(name):
    return {'name': 'private name', 'deviceTypeIdentifier': MODEL + name, 'udid': 'never-use-this-id'}


class SimulatorChecks(unittest.TestCase):
    def test_match_installed_sdk(self):
        chosen = smoke.choose_devices({
            'com.apple.CoreSimulator.SimRuntime.iOS-27-2': [device('iPhone-18')],
            'com.apple.CoreSimulator.SimRuntime.tvOS-27-1': [device('iPhone-18')],
            RUNTIME: [device('iPhone-17e'), device('iPhone-17-Pro'), device('iPad-A16')],
            'com.apple.CoreSimulator.SimRuntime.iOS-27-1': [dict(device('iPad'), isAvailable=False)]
        }, '27.1')
        self.assertEqual(chosen, {'iPhone': (RUNTIME, MODEL+'iPhone-17e'), 'iPad': (RUNTIME, MODEL+'iPad-A16')})

    def test_missing_tablet(self):
        with self.assertRaises(ValueError):
            smoke.choose_devices({RUNTIME: [device('iPhone-17')]}, '27.1')

    def test_cleanup_after_failed_install(self):
        calls = []

        def run(cmd, *args, **options):
            calls.append((cmd, *args))
            if cmd == 'create':
                return ID
            if cmd == 'install':
                raise RuntimeError('fixture')

        with patch.object(smoke, 'simctl', side_effect=run), self.assertRaisesRegex(RuntimeError, 'fixture'):
            smoke.exercise('iPhone', RUNTIME, MODEL + 'iPhone-17', Path('App.app'), Path('Test'))
        self.assertEqual(calls[-2:], [('shutdown', ID), ('delete', ID)])
        self.assertTrue(all(call[1] == ID for call in calls[1:]))

    def test_bad_id_never_touches_devices(self):
        with patch.object(smoke, 'simctl', return_value='booted') as run, self.assertRaises(ValueError):
            smoke.exercise('iPad', RUNTIME, MODEL+'iPad', Path('App.app'), Path('Test'))
        self.assertEqual(run.call_count, 1)

    def test_only_current_launch_can_signal_ready(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder/'tmp').mkdir()
            (folder/'tmp/warmth-ready-10').write_bytes(bytes([1]))
            self.assertTrue(smoke.wait_ready(folder, '10'))
            with patch.object(smoke.time, 'monotonic', side_effect=[0, 1, 2]), patch.object(smoke.time, 'sleep'):
                self.assertFalse(smoke.wait_ready(folder, '11', timeout=2))

    def test_intermediate_stages_do_not_pass(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder/'tmp').mkdir()
            marker = folder/'tmp/warmth-ready-123'
            steps = [bytes([s]) for s in range(2,len(smoke.STAGES))] + [b'not-a-stage', bytes([1,1])]
            for stage in steps:
                marker.write_bytes(stage)
                with patch.object(smoke.time, 'monotonic', side_effect=[0, 1, 2]), patch.object(smoke.time, 'sleep'):
                    self.assertFalse(smoke.wait_ready(folder, '123', timeout=2))

    def test_loading_screen_fails_even_with_running_process(self):
        def run(cmd, *args, **options):
            if cmd == 'create':
                return ID
            if cmd == 'get_app_container':
                return 'fixture'
            if cmd == 'launch':
                return smoke.APP_ID + ': 123'
            if cmd == 'io':
                args[-1].write_bytes(PNG)
        with tempfile.TemporaryDirectory() as tmp, patch.object(smoke, 'simctl', side_effect=run), \
                patch.object(smoke, 'verify_installed'), patch.object(smoke, 'wait_ready', return_value=False) as ready:
            with self.assertRaisesRegex(RuntimeError, '未進入可操作'):
                smoke.exercise('iPhone', RUNTIME, MODEL+'iPhone-17', Path('Fixture.app'), Path(tmp))
            ready.assert_called_once_with(Path('fixture'), '123')
            self.assertTrue((Path(tmp)/'iPhone-first.png').is_file())

    def test_slow_capture_requires_complete_fresh_png(self):
        with tempfile.TemporaryDirectory() as tmp:
            screen = Path(tmp) / 'iPhone-first.png'
            def slow(*args, **options):
                screen.write_bytes(PNG)
                raise subprocess.TimeoutExpired('simctl', 300)
            with patch.object(smoke, 'simctl', side_effect=slow) as run:
                smoke.screenshot(ID, screen)
                with self.assertRaisesRegex(RuntimeError, '已使用'):
                    smoke.screenshot(ID, screen)
                self.assertEqual(run.call_count, 1)
            self.assertTrue(smoke.complete_png(screen))
            for data in [PNG[:-1], PNG[:10], PNG + b'x', PNG[:45] + bytes([PNG[45] ^ 1]) + PNG[46:]]:
                screen.write_bytes(data)
                self.assertFalse(smoke.complete_png(screen))
            screen.unlink()
            with patch.object(smoke, 'simctl', side_effect=subprocess.TimeoutExpired('simctl', 300)), \
                    self.assertRaises(subprocess.TimeoutExpired):
                smoke.screenshot(ID, screen)
            with patch.object(smoke, 'simctl', return_value=''), self.assertRaisesRegex(ValueError, '截圖無效'):
                smoke.screenshot(ID, screen)

    def test_both_devices_checked_after_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            devices = {'iPhone': (RUNTIME, MODEL+'iPhone-17'), 'iPad': (RUNTIME, MODEL+'iPad')}
            with patch.object(smoke, 'verify_installed'), patch.object(smoke, 'simctl', return_value='{"devices":{}}'), \
                    patch.object(smoke.subprocess, 'check_output', return_value='27.0'), \
                    patch.object(smoke, 'choose_devices', return_value=devices), \
                    patch.object(smoke.sys, 'argv', ['smoke', 'app', tmp+'/shots']), \
                    patch.object(smoke, 'exercise', side_effect=[RuntimeError('no controls'), None]) as run, \
                    self.assertRaisesRegex(RuntimeError, 'iPhone: no controls'):
                smoke.main()
            self.assertEqual([call.args[0] for call in run.call_args_list], ['iPhone', 'iPad'])

    def test_wrong_platform_or_build(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder=Path(tmp)
            (folder/'public').mkdir()
            (folder/'public/index.html').touch()
            (folder/'public/intro').mkdir()
            (folder/'public/intro/index.html').touch()
            (folder/'public/native').mkdir()
            (folder/'public/native/launch.html').touch()
            (folder/'capacitor.config.json').write_text('{"server":{"appStartPath":"/native/launch.html"}}')
            (folder/'public/yw-native-runtime.js').write_text('window.__YW_STORE_BUILD__ = true;\n')
            info={'CFBundleIdentifier':smoke.APP_ID,'CFBundleSupportedPlatforms':['iPhoneOS']}
            (folder/'Info.plist').write_bytes(plistlib.dumps(info))
            with self.assertRaisesRegex(ValueError,'模擬器'):
                smoke.verify_installed(folder)
            info['CFBundleSupportedPlatforms']=['iPhoneSimulator']
            (folder/'Info.plist').write_bytes(plistlib.dumps(info))
            smoke.verify_installed(folder)
            (folder/'public/yw-native-runtime.js').write_bytes(b'// Web')
            with self.assertRaisesRegex(ValueError,'商店'):
                smoke.verify_installed(folder)


if __name__ == '__main__':
    unittest.main()
