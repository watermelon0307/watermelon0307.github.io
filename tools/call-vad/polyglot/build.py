"""Build WARMTH's small text cue. See README.md for languages and limitations."""

import math
import subprocess
import sys
import tempfile
import unicodedata as uc
from bisect import bisect_left
from collections import Counter
from pathlib import Path

from corpus import HERE, fleurs, massive
from corpus import code as language_code

GROUPS = [
    "af az bs ca ceb cs cy da de en es et fi fil fr ga gl ha hr hu id ig is it jv lt lv mi ms nb nl pl pt ro sk sl so sv sw tr uz vi yo zu sq",
    "be bg kk ky mk mn ru sr tg uk",
    "ar fa ps ur",
    "hi mr ne",
]


def split(raw):
    text = uc.normalize("NFKC", raw).lower()
    return "".join(
        c if c.isalpha() or uc.category(c)[0] == "M" else " " for c in text
    ).split()


def extract(line):
    for word in split(line):
        a = "^" + word + "$"
        for i in range(len(a) - 1):
            for n in range(i + 2, min(i + 5, len(a)) + 1):
                yield a[i:n]


def clean(seq, script):
    for text in seq:
        yield [
            x
            for x in split(text)
            if all(uc.name(c, "").startswith(script) for c in x if c.isalpha())
        ]


def count(seq):
    c = Counter()
    hist = []
    for words in seq:
        c.update(set(extract(" ".join(words))))
        hist.append(len(words))
    return {s: n for s, n in c.items() if n >= 2}, len(hist), sum(hist)


def training(folder):
    statements = {language_code(tag): texts for tag, texts in fleurs(folder, "train")}
    queries = {language_code(tag): texts for tag, texts in massive(folder, "train")}
    for script, group in zip(["LATIN", "CYRILLIC", "ARABIC", "DEVANAGARI"], GROUPS):
        items = {}
        for name in group.split():
            # Albanian is present only in MASSIVE in this manifest.
            main = count(clean(statements.get(name) or queries[name], script))
            extra = (
                count(clean(queries[name], script))
                if name in queries and name in statements
                else None
            )
            items[name] = main, extra
        yield group.split(), items


# Estimate per-sentence document frequency in each corpus. A short query
# has fewer tokens than a full reading, so balance by typical word count.
def combine(pair, ratio):
    (table, n, tot), extra = pair
    avg = tot / n
    if not extra or not ratio:
        return {k: a / n for k, a in table.items()}
    other, m, words = extra
    scale = min(4, max(1, avg / (words / m)))
    all_keys = table.keys() | other.keys()
    return {
        key: min(
            1,
            (1 - ratio) * table.get(key, 0) / n + ratio * scale * other.get(key, 0) / m,
        )
        for key in all_keys
    }


def rank(group, stats, ratio):
    buckets = {}
    for code in group:
        for key, freq in combine(stats[code], ratio).items():
            if freq > 0.00045:
                buckets.setdefault(key, []).append((freq, code))
    result = {code: [] for code in group}
    for key, rates in buckets.items():
        rates.sort(reverse=True)
        top, name = rates[0]
        if top < 0.003:
            continue
        second = rates[1][0] if len(rates) > 1 else 0
        if second >= 0.93 * top:
            continue
        other = sum(p for p, _ in rates[1:])
        contrast = (top - second) / (top + second + 0.003)
        strength = math.log1p((top - second) / (0.001 + 0.15 * second + 0.035 * other))
        boost = 1.6 if key[0] == "^" and key[-1] == "$" else 1
        score = boost * (top**0.46) * strength * contrast
        weight = (
            boost * math.sqrt(contrast) * strength * (1.12 if len(key) > 2 else 0.87)
        )
        result[name].append([round(score, 6), key, round(weight, 5)])
    return {k: sorted(v, reverse=True)[:2048] for k, v in result.items()}


# The numeric keys represent only the selected 2-5 character fragments.
def ident(word):
    h = 2166136261
    for c in word:
        h = ((h ^ ord(c)) * 16777619) & 0xFFFFFFFF
    return h


def build(raw, output, size=490):
    rows = []
    labels = list(raw)
    for i, code in enumerate(labels):
        for _, word, weight in raw[code][:size]:
            rows.append((ident(word), i, max(1, min(255, round(weight * 16)))))
    rows.sort()
    assert len({row[0] for row in rows}) == len(rows)
    text = [f"#define COUNT {len(rows)}", f"#define LANGS {len(labels)}"]
    codes = [str(int.from_bytes(s.encode("ascii"), "big")) for s in labels]
    text.append("static const unsigned tags[]={" + ",".join(codes) + "};")
    # Twelve bits select the bucket. The upper word holds the next
    # twelve plus four language bits. Read the two remaining language
    # bits only on a hit. Keep all 32 key bits and all 8 weight bits.
    assert len(rows) <= 65535 and len(labels) <= 64
    keys, langs, weights = zip(*rows)
    prefix = [bisect_left(keys, i << 20) for i in range(4097)]
    upper = [((k >> 8) & 4095) | ((lang & 15) << 12) for k, lang in zip(keys, langs)]
    lower = [k & 255 for k in keys]
    groups = bytearray((len(rows) + 3) // 4)
    for i, lang in enumerate(langs):
        groups[i // 4] |= (lang >> 4) << (2 * (i % 4))
    for bucket, (start, end) in enumerate(zip(prefix, prefix[1:])):
        for i in range(start, end):
            top = (groups[i // 4] >> (2 * (i % 4))) & 3
            assert keys[i] == (bucket << 20) | ((upper[i] & 4095) << 8) | lower[i]
            assert langs[i] == (top << 4) | (upper[i] >> 12)
    for type_, name, values in (
        ("unsigned short", "prefix", prefix),
        ("unsigned short", "upper", upper),
        ("unsigned char", "lower", lower),
        ("unsigned char", "groups", groups),
        ("unsigned char", "weights", weights),
    ):
        text.append(f"static const {type_} {name}[]={{")
        for start in range(0, len(values), 20):
            text.append(",".join(map(str, values[start : start + 20])) + ",")
        text.append("};")
    with tempfile.TemporaryDirectory() as t:
        Path(t, "cues.h").write_text("\n".join(text))
        subprocess.run(
            [
                sys.executable,
                "-m",
                "ziglang",
                "cc",
                "-target",
                "wasm32-freestanding",
                "-Os",
                "-nostdlib",
                "-fno-builtin",
                "-I",
                t,
                "-Wl,--no-entry",
                "-Wl,--export-memory",
                "-Wl,--strip-all",
                "-o",
                output,
                str(HERE / "text.c"),
            ],
            check=True,
        )
    print(" ".join(labels))
    print(len(labels), len(rows), Path(output).stat().st_size)

    Path(output).chmod(0o644)


if __name__ == "__main__":
    data = {}
    for group, stats in training(Path(sys.argv[1])):
        data.update(rank(group, stats, 0.48))
    build(data, sys.argv[2])
