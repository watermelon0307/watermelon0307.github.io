"""Validate the synced iOS app or a real Xcode archive before a TestFlight upload."""
import argparse
import json
import plistlib
import re
import struct
from pathlib import Path
from verify_assets import STORE_HEADER, digest, web_files

NATIVE = Path(__file__).resolve().parents[1]
IOS = NATIVE / 'ios/App'
APP_ID = 'io.github.watermelon0307.warmth'
TARGETS = {
    'App': ('', None),
    'WarmthShare': ('.share', 'com.apple.share-services'),
    'WarmthBroadcast': ('.broadcast', 'com.apple.broadcast-services-upload'),
    'WarmthWidget': ('.widget', 'com.apple.widgetkit-extension'),
}
USAGE = ('Camera', 'Microphone', 'PhotoLibrary', 'PhotoLibraryAdd', 'SpeechRecognition',
         'LocationWhenInUse', 'Motion', 'Calendars', 'CalendarsFullAccess', 'Reminders',
         'RemindersFullAccess', 'HealthShare', 'LocalNetwork')
FORBIDDEN = {'.env', '.p8', '.p12', '.jks', '.mobileprovision', '.pem', '.ps1', '.bat', '.cmd',
             '.key', '.pfx', '.keystore', '.provisionprofile', '.cer', '.xcuserstate'}
PHONE = {'UIInterfaceOrientationPortrait', 'UIInterfaceOrientationLandscapeLeft',
         'UIInterfaceOrientationLandscapeRight'}
PAD = PHONE | {'UIInterfaceOrientationPortraitUpsideDown'}


def require(condition, description):
    if not condition:
        raise ValueError(description)


def plist(path):
    with path.open('rb') as f:
        return plistlib.load(f)


def check_icon(folder):
    images = json.loads((folder / 'Contents.json').read_text())['images']
    icon = next((x for x in images if x.get('platform') == 'ios' and x.get('size') == '1024x1024'), None)
    require(icon and icon.get('filename'), '需要 iOS 1024×1024 圖示')
    raw = (folder / icon['filename']).read_bytes()
    require(raw[:8] == b'\x89PNG\r\n\x1a\n' and len(raw) >= 33, 'App 圖示不是 PNG')
    width, height, _, color_type = struct.unpack('>IIBB', raw[16:26])
    require((width, height) == (1024, 1024) and color_type == 2, 'App 圖示應為 1024×1024 RGB，不含透明通道')


def check_target(name, folder, version, build, compiled):
    suffix, extension = TARGETS[name]
    info, privacy = plist(folder / 'Info.plist'), plist(folder / 'PrivacyInfo.xcprivacy')
    expected_id = APP_ID + suffix if compiled else '$(PRODUCT_BUNDLE_IDENTIFIER)'
    require(info.get('CFBundleIdentifier') == expected_id, name+' Bundle ID 不符')
    require(info.get('CFBundleShortVersionString') == version, name+' 版本號不一致')
    require(info.get('CFBundleVersion') == build, name+' 組建編號不一致')
    require(privacy.get('NSPrivacyTracking') is False, name+' 請重新核對追蹤聲明')
    apis = privacy.get('NSPrivacyAccessedAPITypes', [])
    require(apis and all(x.get('NSPrivacyAccessedAPIType') and x.get('NSPrivacyAccessedAPITypeReasons') for x in apis),
            name+' 缺少必要原因 API 類別或使用原因')
    if compiled:
        require(info.get('CFBundleExecutable') == name and (folder/name).is_file() and
                (folder/name).stat().st_size, name+' 缺少執行檔')
        require('iPhoneOS' in info.get('CFBundleSupportedPlatforms', []), name+' 請封存 iOS 真機版本')
        if not extension:
            require({1, 2} <= set(info.get('UIDeviceFamily', [])), '需要同時支援 iPhone 與 iPad')
    else:
        ent = plist(folder / (name+'.entitlements'))
        require('group.'+APP_ID in ent.get('com.apple.security.application-groups', []), name+' App Group 不一致')
        if not extension:
            require(ent.get('com.apple.developer.healthkit') is True and
                    ent.get('com.apple.developer.healthkit.background-delivery') is True,
                    '請檢查 HealthKit 與 Background Delivery 能力')
    if extension:
        require(info.get('NSExtension', {}).get('NSExtensionPointIdentifier') == extension, name+' 擴充點不符')
    else:
        require(APP_ID in [x for item in info.get('CFBundleURLTypes', []) for x in item.get('CFBundleURLSchemes', [])],
                '缺少 OAuth 回跳網址 scheme')
        for purpose in USAGE:
            key = 'NS'+purpose+'UsageDescription'
            require(str(info.get(key, '')).strip(), '缺少隱私用途說明 '+key)
        require(not info.get('NSAppTransportSecurity', {}).get('NSAllowsArbitraryLoads'), '需要安全的傳輸設定')
        require(PHONE <= set(info.get('UISupportedInterfaceOrientations', [])), '請檢查 iPhone 直向與左右橫向支援')
        require(PAD == set(info.get('UISupportedInterfaceOrientations~ipad', [])), '請檢查 iPad 各方向支援')


def check_public(app):
    cfg = json.loads((app / 'capacitor.config.json').read_text())
    require(cfg.get('appId') == APP_ID and not cfg.get('server', {}).get('url'), 'iOS 請使用本機資源和正式 Bundle ID')
    require(not cfg.get('ios', {}).get('webContentsDebuggingEnabled'), '請關閉網頁偵錯')
    require({'AppPlugin','CAPBrowserPlugin'} <= set(cfg.get('packageClassList', [])), '缺少系統登入外掛，請重新 cap sync ios')
    public = app / 'public'
    require((public/'yw-native-runtime.js').read_bytes().startswith(STORE_HEADER),'非商店版，請設定 WARMTH_STORE_BUILD=1')
    require(cfg.get('server', {}).get('appStartPath') == '/native/launch.html', '請重新同步手機啟動頁')
    expected = web_files(NATIVE/'www', NATIVE.parent)
    files = web_files(public)
    for stub in ('cordova.js','cordova_plugins.js'):
        if stub in files and not files[stub].stat().st_size:
            del files[stub]  # Capacitor adds two empty compatibility files during sync.
    require(files.keys()==expected.keys(), 'iOS 資源清單不同，請重新同步')
    for name, original in expected.items():
        with original.open('rb') as before, files[name].open('rb') as packaged:
            require(digest(before)==digest(packaged),'iOS 資源內容不同 '+name)
    for name, path in files.items():
        require(path.suffix.lower() not in FORBIDDEN and not path.name.startswith('.env') and
                not name.startswith(('phone_mcp/', 'supabase/', 'node_modules/')), '移除非 App 檔案 '+name)
    return len(files)


def verify(archive=None, version=None, build=None):
    if archive:
        require(re.fullmatch(r'[0-9]+(?:\.[0-9]+){1,2}', version or ''), '請填正確版本號')
        require(re.fullmatch(r'[1-9][0-9]{0,3}(?:\.[0-9]{1,2}){0,2}', build or ''), '請填正確組建編號')
        app = archive/'Products/Applications/App.app'
        require({p.stem for p in (app/'PlugIns').glob('*.appex')} == set(TARGETS)-{'App'},
                '封存需要分享、小工具與廣播擴充')
    else:
        app = IOS/'App'
        version, build = '$(MARKETING_VERSION)', '$(CURRENT_PROJECT_VERSION)'
        project = (IOS/'App.xcodeproj/project.pbxproj').read_text()
        for target, (suffix, _) in TARGETS.items():
            require('PRODUCT_BUNDLE_IDENTIFIER = '+APP_ID+suffix+';' in project, 'Xcode 缺少 Bundle ID '+APP_ID+suffix)
            require('CODE_SIGN_ENTITLEMENTS = '+target+'/'+target+'.entitlements;' in project,
                    target+' 簽署設定缺少權限檔')
        check_icon(app/'Assets.xcassets/AppIcon.appiconset')
    for target in TARGETS:
        folder = IOS/target if not archive else app if target=='App' else app/'PlugIns'/(target+'.appex')
        check_target(target,folder,version,build,bool(archive))
    return check_public(app)


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--archive',type=Path)
    args.add_argument('--version')
    args.add_argument('--build')
    options = args.parse_args()
    try:
        count = verify(options.archive,options.version,options.build)
    except (ValueError, OSError, KeyError, plistlib.InvalidFileException) as error:
        raise SystemExit('TestFlight 檢查失敗 · '+str(error))
    print('已核對商店版、主程式、三個擴充及 '+str(count)+' 份資源。此檢查不會簽署或上傳。')
