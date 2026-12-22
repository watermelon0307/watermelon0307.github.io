"""Compare our Jyutping against two local CanCLID Rime Cantonese TSV tables.

Run with python3 -I tools/academy/yue_readings.py /path/to/rime-cantonese.
This offline check uses spellings and the selected pronunciation of the target
character within each intro example. It is not a language or grammar review.
"""
from pathlib import Path
import argparse

COURSE = Path(__file__).resolve().parent / 'src' / 'yue'


def entries():
    for name in ('intro', 'A1'):
        for n, line in enumerate((COURSE / (name + '.txt')).read_text(encoding='utf-8').splitlines(), 1):
            if line.startswith('# GRAMMAR'):
                break
            if line.startswith(('#', '//')) or ' | ' not in line:
                continue
            word, reading, _, example, *_ = line.split(' | ')
            yield f'{name}:{n}', word, reading, example if name == 'intro' else None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    args = parser.parse_args()
    cards = list(entries())
    words = {w for _, w, _, _ in cards}
    words.update(e for _, _, _, e in cards if e)
    words.update(''.join(words))
    index = {w: set() for w in words}
    for name in ('chars', 'words'):
        with (args.root / ('jyut6ping3.' + name + '.dict.yaml')).open(encoding='utf-8') as reader:
            for line in reader:
                fields = line.rstrip().split('\t')
                if len(fields) > 1 and fields[0] in words:
                    index[fields[0]].add(fields[1])
    success = partial = contexts = 0
    for line, word, reading, example in cards:
        parts = reading.split()
        if reading in index[word]:
            success += 1
        elif (word in ('麵包', '熄燈') and not index[word] and len(parts) == len(word)
              and all(r in index[c] for c, r in zip(word, parts))):
            print('依單字核對', line, word, reading)
            partial += 1
        else:
            print('核對讀音', line, word, reading, sorted(index[word]))
        if example:
            if word in example and any(len(p.split()) == len(example) and
                                       p.split()[example.index(word)] == reading for p in index[example]):
                contexts += 1
            else:
                print('核對例字', line, example, sorted(index[example]))
    print(f'粵拼 {len(cards)}，整詞相符 {success}，逐字相符 {partial}，例字相符 {contexts}')
    if not cards or success + partial != len(cards) or contexts != sum(bool(e) for _, _, _, e in cards):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
