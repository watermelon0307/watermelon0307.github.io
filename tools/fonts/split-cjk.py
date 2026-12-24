#!/usr/bin/env python3
"""把一套中日韓字型切成小包（unicode-range），讓瀏覽器只抓畫面上用得到的那幾包。
用法：split-cjk.py <來源.woff2|ttf> <輸出資料夾> <檔名前綴> <font-family> <每包中文字數> <最多幾個中文字，0＝全部> <jieba dict.txt> [ko＝也放韓文]
字的先後照常用度（jieba 詞頻，繁體用 opencc 對過去），常用字集中在前幾包。需要：pip install fonttools brotli jieba opencc-python-reimplemented"""
import collections, os, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from opencc import OpenCC
src, out, pre, fam, per, cap, dic = sys.argv[1:8]; per, cap = int(per), int(cap)
have = set(TTFont(src).getBestCmap())
freq = collections.Counter()
for line in open(dic, encoding='utf-8'):
    w, n = line.split(' ')[:2]
    for c in w: freq[c] += int(n)
s2t = OpenCC('s2twp')
for c, n in list(freq.items()):
    t = s2t.convert(c)
    if len(t) == 1 and t != c: freq[t] = max(freq[t], n)
# 一定要有的：兩岸的常用字表
must = set()
for a in range(0xA4, 0xC7):
    for b in list(range(0x40, 0x7F)) + list(range(0xA1, 0xFF)):
        try: must.add(bytes([a, b]).decode('big5'))
        except UnicodeDecodeError: pass
for a in range(0xB0, 0xD8):
    for b in range(0xA1, 0xFF):
        try: must.add(bytes([a, b]).decode('gb2312'))
        except UnicodeDecodeError: pass
cjk = [c for c in have if 0x4E00 <= c < 0xA000]
cjk.sort(key=lambda c: (chr(c) not in must and freq[chr(c)] < 50, -freq[chr(c)], c))
if cap: cjk = cjk[:cap]
groups = [('latin', [c for c in have if c < 0x250 or 0x2010 <= c < 0x2070 or 0x20A0 <= c < 0x20C0]), ('sym', [c for c in have if (0x370 <= c < 0x530 or 0x2070 <= c < 0x20A0 or 0x20C0 <= c < 0x2800)]), ('kana', [c for c in have if 0x3000 <= c < 0x3130 or 0x31F0 <= c < 0x3200 or 0xFE30 <= c < 0xFE50 or 0xFF00 <= c < 0xFFF0])]
if len(sys.argv) > 8: groups += [('ko%02d' % i, [c for c in range(0xAC00 + i * 1400, min(0xAC00 + (i + 1) * 1400, 0xD7A4)) if c in have]) for i in range(8)]
groups += [('%02d' % i, sorted(cjk[k:k + per])) for i, k in enumerate(range(0, len(cjk), per))]
def ur(cs):
    cs = sorted(cs); r = []
    for c in cs:
        if r and c == r[-1][1] + 1: r[-1][1] = c
        else: r.append([c, c])
    return ','.join('U+%x' % a if a == b else 'U+%x-%x' % (a, b) for a, b in r)
os.makedirs(out, exist_ok=True); css = []; total = 0
for name, cs in groups:
    if not cs: continue
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'liga']; o.hinting = False; o.name_IDs = [0, 13, 14]; o.notdef_outline = True; o.drop_tables += ['DSIG', 'vhea', 'vmtx', 'VORG', 'BASE']
    f = subset.load_font(src, o); s = subset.Subsetter(o); s.populate(unicodes=cs); s.subset(f)
    p = f'{pre}-{name}.woff2'; subset.save_font(f, os.path.join(out, p), o); n = os.path.getsize(os.path.join(out, p)); total += n
    css.append('@font-face{font-family:"%s";font-display:swap;src:url("%s") format("woff2");unicode-range:%s}' % (fam, p, ur(cs)))
open(os.path.join(out, pre + '.css'), 'w', encoding='utf-8').write('\n'.join(css) + '\n')
print(pre, len(css), '包', total // 1024, 'KB，樣式', os.path.getsize(os.path.join(out, pre + '.css')) // 1024, 'KB')
