"""Install and launch the store build on disposable iPhone and iPad simulators.

Uses an empty simulator for each device. Only the app's signed-out screen is
captured. No developer team, App Store Connect credentials or login required.
"""
import argparse
import binascii
import json
from pathlib import Path
import platform
import plistlib
import re
import subprocess
import sys
import time
from uuid import UUID

APP_ID = 'io.github.watermelon0307.warmth'
FAMILIES = ('iPhone', 'iPad')
# Intel hosted runners may take minutes to start a fresh WebKit subprocess.
# Never relax the last check that the control can be tapped.
INTEL = platform.machine() == 'x86_64'
STAGES = (
    'waiting for app', 'ready', 'native bridge', 'waiting for WebKit',
    'blank document', 'launch document', 'desktop', 'other document',
    'loading intro', 'no login provider', 'preparing controls', 'reload offered',
    'controls not tappable', 'opening login', 'email not tappable', 'script unavailable',
    'guest forum not tappable', 'language picker not tappable'
)


def version(text):
    return tuple(int(n) for n in re.findall(r'\d+', text)[:2])


def choose_devices(available, sdk):
    # Prefer an OS no newer than the active SDK. A newer runtime can be
    # installed alongside multiple Xcodes and may require another toolchain.
    choices = {}
    for runtime, models in available.items():
        if not runtime.startswith('com.apple.CoreSimulator.SimRuntime.iOS-'):
            continue
        os_ver = version(runtime)
        if not os_ver or os_ver[0] < 16 or os_ver > version(sdk):
            continue
        for model in models:
            identifier = model.get('deviceTypeIdentifier', '')
            if not model.get('isAvailable', True):
                continue
            model_name = identifier.rsplit('.', 1)[-1]
            for family in FAMILIES:
                if not model_name.startswith(family):
                    continue
                # Prefer compact sizes, but don't rely on one runner image.
                compact = bool(re.search('mini|SE|[0-9]e$|A16', model_name))
                priority = ('Duo' not in model_name, os_ver, compact, model_name)
                if family not in choices or choices[family][0] < priority:
                    choices[family] = (priority, runtime, identifier)
    if set(choices) != set(FAMILIES):
        raise ValueError('需要相容的 iPhone 與 iPad 模擬器，請在 Xcode 設定內安裝 iOS runtime')
    return {family: choices[family][1:] for family in FAMILIES}


def simctl(*args, timeout=240 if INTEL else 120, check=True):
    result = subprocess.run(['xcrun', 'simctl', *map(str, args)], check=check,
                            stdout=subprocess.PIPE, text=True, timeout=timeout)
    return result.stdout.strip()


def verify_installed(folder):
    with (folder / 'Info.plist').open('rb') as stream:
        info = plistlib.load(stream)
    if info['CFBundleIdentifier'] != APP_ID or 'iPhoneSimulator' not in info['CFBundleSupportedPlatforms']:
        raise ValueError('請提供餘溫的 iOS 模擬器組建')
    with (folder / 'public/yw-native-runtime.js').open('rb') as source:
        if source.readline() != b'window.__YW_STORE_BUILD__ = true;\n':
            raise ValueError('需要商店版資源')
    with (folder / 'capacitor.config.json').open() as stream:
        if json.load(stream).get('server', {}).get('appStartPath') != '/native/launch.html':
            raise ValueError('請檢查手機啟動路徑')
    for name in ('native/launch.html', 'index.html', 'intro/index.html'):
        if not (folder / 'public' / name).is_file():
            raise ValueError('缺少入口網頁 ' + name)


def wait_ready(data, pid, timeout=300 if INTEL else 120):
    # Each launch has a different PID. A screenshot of a running process on
    # the loading screen is not sufficient proof that the app can be used.
    marker = data / 'tmp' / ('warmth-ready-' + pid)
    start, last = time.monotonic(), -1
    while (elapsed := time.monotonic() - start) < timeout:
        raw = marker.read_bytes() if marker.is_file() else b''
        stage = raw[0] if len(raw) == 1 and raw[0] < len(STAGES) else 0
        if stage != last:
            print(f'{elapsed:.0f}s · {STAGES[stage]}', flush=True)
            last = stage
        if stage == 1:
            return True
        time.sleep(1)
    return False


def complete_png(path):
    """Verify every chunk, including the final IEND, before accepting a capture."""
    if not path.is_file():
        return False
    png = path.read_bytes()
    if not png.startswith(b'\x89PNG\r\n\x1a\n'):
        return False
    pos, pixels = 8, False
    while pos + 12 <= len(png):
        size = int.from_bytes(png[pos:pos + 4], 'big')
        kind = png[pos + 4:pos + 8]
        end = pos + 8 + size
        if end + 4 > len(png) or binascii.crc32(png[pos + 4:end]) != int.from_bytes(png[end:end + 4], 'big'):
            return False
        if pos == 8 and (kind != b'IHDR' or size != 13):
            return False
        if kind == b'IDAT' and size:
            pixels = True
        if kind == b'IEND':
            return pixels and not size and end + 4 == len(png)
        pos = end + 4
    return False


def screenshot(udid, screen):
    # On a busy Intel Mac, simctl can take minutes to exit after writing
    # the image. A complete new file is useful even if the process times
    # out. The app must separately pass the control and liveness checks.
    if screen.exists():
        raise RuntimeError('截圖路徑已使用')
    try:
        simctl('io', udid, 'screenshot', '--type=png', screen, timeout=300 if INTEL else 120)
    except subprocess.TimeoutExpired:
        if not complete_png(screen):
            raise
        print(f'simctl timed out after writing {screen.name}', flush=True)
        return
    if not complete_png(screen):
        raise ValueError('模擬器截圖無效')


def exercise(family, runtime, identifier, app, output):
    print('Testing', family, runtime, identifier, flush=True)
    # Never use, erase, or shut down any of the developer's existing devices.
    created = simctl('create', 'Warmth Smoke ' + family, identifier, runtime)
    udid = str(UUID(created)).upper()
    try:
        begin = time.monotonic()
        simctl('bootstatus', udid, '-b', timeout=600 if INTEL else 360)
        print(f'{family} booted at {time.monotonic() - begin:.0f}s', flush=True)
        simctl('install', udid, app, timeout=360 if INTEL else 240)
        print(f'{family} installed at {time.monotonic() - begin:.0f}s', flush=True)
        installed = Path(simctl('get_app_container', udid, APP_ID, 'app'))
        verify_installed(installed)
        data = Path(simctl('get_app_container', udid, APP_ID, 'data'))
        for attempt in ('first', 'reopen'):
            probe = '--warmth-check-gate' if attempt == 'first' else '--warmth-check-login'
            launched = simctl('launch', udid, APP_ID, probe)
            process = re.search(re.escape(APP_ID) + r':\s*([1-9]\d*)', launched)
            if not process:
                raise RuntimeError(f'{family} 啟動失敗')
            print(f'{family} {attempt} launched at {time.monotonic() - begin:.0f}s', flush=True)
            ready = wait_ready(data, process.group(1))
            if ready:
                time.sleep(2)  # let the entrance transition finish
            screen = output / f'{family}-{attempt}.png'
            screenshot(udid, screen)
            print(f'{screen.name} captured at {time.monotonic() - begin:.0f}s', flush=True)
            # Returns an error if the app has already crashed or exited.
            simctl('terminate', udid, APP_ID)
            if not ready:
                raise RuntimeError(f'{family} {attempt} 未進入可操作的開場或登入介面，請檢查 {screen.name}')
            print(f'{family} {attempt} ready, review {screen.name}', flush=True)
    finally:
        try:
            simctl('shutdown', udid, check=False)
        finally:
            simctl('delete', udid)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('app', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    verify_installed(args.app)
    sdk = subprocess.check_output(['xcrun', '--sdk', 'iphonesimulator', '--show-sdk-version'], text=True)
    devices = choose_devices(json.loads(simctl('list', 'devices', 'available', '-j'))['devices'], sdk)
    args.output.mkdir(parents=True, exist_ok=False)
    failures = []
    for family, (runtime, identifier) in devices.items():
        try:
            exercise(family, runtime, identifier, args.app.resolve(), args.output.resolve())
        except (ValueError, OSError, RuntimeError, subprocess.SubprocessError) as error:
            # One family's failure must not prevent testing the other.
            failures.append(f'{family}: {error}')
            print(failures[-1], flush=True)
    if failures:
        raise RuntimeError(' / '.join(failures))



if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, KeyError, RuntimeError, subprocess.SubprocessError) as error:
        sys.exit('iOS 模擬器驗收失敗 · ' + str(error))
