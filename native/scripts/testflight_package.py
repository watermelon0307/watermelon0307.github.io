"""Export the synced store build as a portable, unsigned Xcode project, never an IPA."""
import argparse
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from unicodedata import normalize
from zipfile import ZIP_DEFLATED, ZipFile
from testflight_check import FORBIDDEN, IOS, NATIVE, TARGETS, require, verify

ROOT = 'Warmth-TestFlight'
PLUGINS = {'ios', 'app', 'browser', 'filesystem', 'local-notifications', 'share'}
SOURCE_EXTENSIONS = {
    '.swift', '.m', '.h', '.modulemap', '.plist', '.png', '.xcprivacy',
    '.entitlements', '.storyboard', '.js', '.json', '.xml', '.pbxproj', '.xcscheme'
}


def register(files, names, relative, path):
    """Also detect collisions that would overwrite files on a default macOS volume."""
    parts = relative.split('/')
    require(all(p and not p.startswith('.') and ':' not in p and '\\' not in p and
                p not in ('xcuserdata', 'DerivedData') for p in parts), '不適合匯出的路徑 '+relative)
    require(path.is_file() and not path.is_symlink(), '找不到一般檔案 '+relative)
    require(path.suffix.lower() not in FORBIDDEN, '請移除本機設定或私密檔案 '+relative)
    canonical = normalize('NFC', relative).casefold()
    require(canonical not in names, 'Mac 可能重複的路徑 '+relative)
    names.add(canonical)
    files[ROOT+'/'+relative] = path


def inputs():
    files, names = {}, set()

    def add(path):
        relative = path.relative_to(NATIVE)
        require(path.resolve().is_relative_to(NATIVE) and path.resolve() == path, '請移除外部連結 '+str(relative))
        if not relative.is_relative_to('ios/App/App/public'):
            require(path.suffix in SOURCE_EXTENSIONS or path.name == 'LICENSE', '未預期的原生檔案 '+str(relative))
        register(files, names, relative.as_posix(), path)

    def tree(folder):
        require(folder.is_dir(), '缺少資料夾 '+str(folder))
        for path in sorted(folder.rglob('*')):
            if path.name == '.DS_Store':
                continue
            require(not path.is_symlink(), '請移除連結 '+str(path))
            if path.is_file():
                add(path)

    register(files, names, 'README.md', NATIVE.parent/'docs/store/testflight.md')
    project = IOS/'App.xcodeproj'
    add(project/'project.pbxproj')
    add(project/'xcshareddata/xcschemes/App.xcscheme')
    for name in [*TARGETS, 'Shared', 'CapApp-SPM/Sources']:
        tree(IOS/name)
    manifest = IOS/'CapApp-SPM/Package.swift'
    add(manifest)
    dependencies = re.findall(r'\.package\(name: "[^"]+", path: "([^"]+)"\)', manifest.read_text())
    require(set(dependencies) == {'../../../node_modules/@capacitor/'+key for key in PLUGINS},
            'Capacitor 套件清單已變更，請檢查打包範圍')
    for entry in dependencies:
        folder = (manifest.parent/entry).resolve()
        require(folder == NATIVE/'node_modules/@capacitor'/folder.name, '不正確的本機套件 '+entry)
        add(folder/'Package.swift')
        add(folder/'LICENSE')
        if folder.name == 'ios':
            tree(folder/'Sources')
        else:
            tree(folder/'ios/Sources')
            tree(folder/'ios/Tests')
    return files


def export(path):
    require(path.suffix.lower() == '.zip', '請指定 .zip 輸出檔')
    require(not path.exists(), '輸出位置已有檔案，請指定新檔名')
    require(not path.resolve().is_relative_to(IOS) and not path.resolve().is_relative_to(NATIVE/'www'),
            '請將壓縮檔放在 Xcode 專案和 www 之外')
    verify()
    files = inputs()
    path.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=path.parent) as work:
        temporary = Path(work)/'Export.zip'
        with ZipFile(temporary, 'w', compression=ZIP_DEFLATED, compresslevel=5) as archive:
            for name, source in sorted(files.items()):
                archive.write(source, name)
        with ZipFile(temporary) as result:
            require(set(result.namelist()) == files.keys() and len(result.filelist) == len(files), '壓縮檔清單不一致')
            require(result.testzip() is None, '壓縮檔驗證失敗')
        temporary.replace(path)
    return len(files)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    try:
        count = export(args.output)
    except (ValueError, OSError, KeyError) as error:
        raise SystemExit('匯出失敗 · '+str(error))
    print(f'已驗證 {count} 份檔案。Xcode 專案未簽署、未上傳。{args.output}')
