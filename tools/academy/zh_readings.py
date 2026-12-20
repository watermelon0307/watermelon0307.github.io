"""Optional offline check of the idioms and classical Chinese words against a local MOE dictionary.

Usage: python3 -I tools/academy/zh_readings.py /path/to/dict-revised.json.xz
The check does not download, change, redistribute or attach any dictionary.
The course uses citation tones for 一 and 不. Review variant readings by hand.
"""
from pathlib import Path
import argparse
import json
import lzma
import re

# These two constructions have no standalone entry in the pinned edition.
BY_CHARACTER = ('勝狀', '無以')

ROOT = Path(__file__).resolve().parent / 'src' / 'zh'


def entries():
    for level in ('CY1', 'CY2', 'WY'):
        section = None
        for line_no, line in enumerate((ROOT / (level + '.txt')).read_text(encoding='utf8').splitlines(), 1):
            if line.startswith('#'):
                section = line.strip()
            elif section == '# VOCAB' and ' | ' in line:
                word, reading, *_ = line.split(' | ')
                yield level + ':' + str(line_no), word, reading


def tones(word, reading):
    parts = re.split(r'\s+', reading.strip())
    if len(parts) != len(word):
        return None
    return ' '.join('ㄧ' if w == '一' and b in ('ㄧˊ', 'ㄧˋ') else
                    'ㄅㄨˋ' if w == '不' and b == 'ㄅㄨˊ' else b for w, b in zip(word, parts))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('path', type=Path)
    args = parser.parse_args()
    cards = list(entries())
    index = {word: set() for _, word, _ in cards}
    for phrase in BY_CHARACTER:
        for char in phrase:
            index.setdefault(char, set())
    # One local, trusted copy of the public reference, not a course import.
    with lzma.open(args.path, 'rt', encoding='utf8') as reader:
        for row in json.load(reader):
            if row.get('title') in index:
                index[row['title']].update(h['bopomofo'] for h in row['heteronyms'] if h.get('bopomofo'))
    mismatches = missing = composite = 0
    for line, word, reading in cards:
        choices = sorted(index[word])
        if not choices and word in BY_CHARACTER:
            parts = reading.split()
            if len(parts) == len(word) and all(b in index[ch] for ch, b in zip(word, parts)):
                composite += 1
                print('依單字核對', line, word, reading)
                continue
        if not choices:
            missing += 1
            print('需另查', line, word, reading)
        elif not any(reading == tones(word, s) for s in choices):
            mismatches += 1
            print('核對讀音', line, word, reading, '→', ' / '.join(choices))
    print(f'成語與文言詞語 {len(cards)}，整詞相符 {len(cards)-missing-mismatches-composite}，逐字相符 {composite}，讀音差異 {mismatches}，未收 {missing}')
    if not cards or mismatches or missing:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
