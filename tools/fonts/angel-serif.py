#!/usr/bin/env python3
"""ANGEL.NET 標題用的明體。iPhone 與 Android 沒有內建宋體，這裡只收介面上固定會出現的字（星球名、題目、頁名）。
使用者輸入的內容不在字集裡，會退回系統字型。介面文字有增減時重跑一次。

用法：angel-serif.py <@fontsource/noto-serif-tc 的 files 資料夾> <@fontsource/noto-serif-sc 的 files 資料夾>
需要：pip install fonttools brotli

輸出到 os/social/stars/art/：
  serif.woff2       繁體
  serif-hans.woff2  切到簡體時才會用到的字。scene.css 的 unicode-range 會一起改寫，平常不會下載。
來源是 Noto Serif TC／SC（SIL OFL 1.1，見 os/fonts/OFL-NotoSerifTC.txt）。"""
import glob, os, re, sys, tempfile
from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
stars = os.path.join(root, 'os', 'social', 'stars')
read = lambda *path: open(os.path.join(*path), encoding='utf8').read()


def literal(name):
    # 註解不會出現在畫面上，不收
    return re.sub(r'(?m)^\s*(//|\*|/\*).*$|/\*[\s\S]*?\*/', '', read(stars, name + '.mjs'))


def build(folder, want, out):
    seen, parts = set(), []
    with tempfile.TemporaryDirectory() as tmp:
        for path in sorted(glob.glob(os.path.join(folder, '*-600-normal*.woff2'))):
            font = TTFont(path)
            have = (want & set(font.getBestCmap())) - seen
            if not have:
                continue
            seen |= have
            opt = subset.Options()
            opt.hinting = False
            opt.layout_features = []
            opt.drop_tables += ['GSUB', 'GPOS', 'GDEF', 'BASE', 'STAT', 'vhea', 'vmtx', 'VORG']
            cut = subset.Subsetter(opt)
            cut.populate(unicodes=have)
            cut.subset(font)
            font.flavor = None
            parts.append(os.path.join(tmp, '%d.ttf' % len(parts)))
            font.save(parts[-1])
        font = Merger().merge(parts)
        font.flavor = 'woff2'
        target = os.path.join(stars, 'art', out)
        font.save(target)
    print(out, len(seen), '字', os.path.getsize(target), 'bytes；沒有收錄：', ''.join(map(chr, sorted(want - seen))))
    return seen


cjk = lambda text: {ord(c) for c in text if 0x2E7F < ord(c) < 0xFFF0 and not 0xFE00 <= ord(c) < 0xFE10}
text = ''.join(map(literal, 'app boards rooms topics people catalog ui service duet scene party'.split()))
text += ''.join(row for row in read(stars, 'interests-data.mjs').split('\n') if '@' in row[:32])
hant = build(sys.argv[1], cjk(text) | {ord(c) for c in '·—…'} | set(range(0x21, 0x7F)), 'serif.woff2')

# 簡體：和 yw-hans.js 用同一份對照表，加上它換詞後的字
source = read(root, 'yw-hans.js')
table = dict(zip(*(re.search(r"var %s = '([^']+)'" % name, source).group(1) for name in 'AB')))
words = ''.join(re.findall(r"'[^'=]+=([^'=]+)", source))
hans = build(sys.argv[2], cjk(''.join(table.get(c, c) for c in text) + words) - hant, 'serif-hans.woff2')

css = os.path.join(stars, 'scene.css')
style = open(css, encoding='utf8').read()
codes, runs = sorted(hans), []
for c in codes:
    if runs and c == runs[-1][1] + 1:
        runs[-1][1] = c
    else:
        runs.append([c, c])
span = ', '.join('U+%X' % a if a == b else 'U+%X-%X' % (a, b) for a, b in runs)
style, count = re.subn(r'unicode-range:[^;]*;', 'unicode-range: ' + span + ';', style)
assert count == 1, 'scene.css 裡應該只有一個 unicode-range'
open(css, 'w', encoding='utf8').write(style)
