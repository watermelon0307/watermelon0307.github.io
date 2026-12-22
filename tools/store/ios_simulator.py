"""Install and launch the store build on disposable iPhone and iPad simulators.

Uses an empty simulator for each device. Only the app's signed-out screen is
captured. No developer team, App Store Connect credentials or login required.
"""
import argparse
import json
from pathlib import Path
import plistlib
import re
import subprocess
import sys
import time
from uuid import UUID

APP_ID = 'io.github.watermelon0307.warmth'
FAMILIES = ('iPhone', 'iPad')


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


def simctl(*args, timeout=120, check=True):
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
    if not (folder / 'public/index.html').is_file():
        raise ValueError('缺少入口網頁')


def exercise(family, runtime, identifier, app, output):
    print('Testing', family, runtime, identifier, flush=True)
    # Never use, erase, or shut down any of the developer's existing devices.
    created = simctl('create', 'Warmth Smoke ' + family, identifier, runtime)
    udid = str(UUID(created)).upper()
    try:
        simctl('bootstatus', udid, '-b', timeout=360)
        simctl('install', udid, app, timeout=240)
        installed = Path(simctl('get_app_container', udid, APP_ID, 'app'))
        verify_installed(installed)
        for attempt in ('first', 'reopen'):
            launched = simctl('launch', udid, APP_ID)
            if not re.search(re.escape(APP_ID) + r':\s*[1-9]\d*', launched):
                raise RuntimeError(f'{family} 啟動失敗')
            # Allow the WebView to render, including a cold start on busy hosts.
            time.sleep(16 if attempt == 'first' else 10)
            screen = output / f'{family}-{attempt}.png'
            simctl('io', udid, 'screenshot', '--type=png', screen)
            with screen.open('rb') as raw:
                if raw.read(8) != b'\x89PNG\r\n\x1a\n':
                    raise ValueError('模擬器截圖無效')
            # Returns an error if the app has already crashed or exited.
            simctl('terminate', udid, APP_ID)
            print(f'{family} {attempt} launch OK, review {screen.name}', flush=True)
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
    for family, (runtime, identifier) in devices.items():
        exercise(family, runtime, identifier, args.app.resolve(), args.output.resolve())


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, KeyError, RuntimeError, subprocess.SubprocessError) as error:
        sys.exit('iOS 模擬器驗收失敗 · ' + str(error))
