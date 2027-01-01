#!/usr/bin/env python3
"""Build the two opening subsets from the bundled OFL faces, without a download.

Run from the repository root with fonttools 4.57.0 and brotli 1.1.0.
Use --check to compare without writing. Keep the source faces and their
license for the desktop, names and text outside the opening repertoire.
"""
import argparse
from hashlib import sha256
from io import BytesIO
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
FONTS = ROOT / "os" / "fonts"
# Both opening documents, gate, login, settings and all five themes in
# both Chinese locales. The canvas strings are not part of the DOM.
GATE = {
    300: "AI。一万下与个之于介仍从似余你個光入冬冷分却卻同名在地境夜夢字定实寒實小己從微忆愿憶抵收方於时星是時暖曾月有未梦步段每沉温湖溫灯燈物现現甜留的盏盞相眠結结置自與萬藏蜜蝶触觸記設識讓让记设识輕轻达进连連進達部都醒鏡鐘鑰钟钥镜間间願餘，" +
         "月蝶燈湖鑰星鐘鏡夢境同步萬物沉眠微光仍在餘溫每一個微小的瞬間都會是甜蜜的留下一點",
    400: "/並份余入冊册冬发启啟夜奇完定宴寄密并开录成拆新日注温溫甜登發的码碼置蔷薇薔蜜設註證设证走蹟这进迹送這進重開餘驗验" +
         "萬物沉眠微光仍在夢境同步下一步",
}


def ranges(points):
    blocks = []
    for code in sorted(points):
        if blocks and code == blocks[-1][1] + 1:
            blocks[-1][1] = code
        else:
            blocks.append([code, code])
    return ",".join(f"U+{lo:X}-{hi:X}" if lo != hi else f"U+{lo:X}" for lo, hi in blocks)


def build(weight):
    font = TTFont(FONTS / f"warmth-serif-{weight}.woff2", recalcTimestamp=False)
    cmap = font.getBestCmap()
    available = set(cmap)
    # Include ASCII and punctuation. Unsupported characters (including
    # simplified variants absent in the original) keep system fallback.
    keep = {p for p in available if not 0x4E00 <= p <= 0x9FFF or chr(p) in GATE[weight]}
    metrics = {p: font["hmtx"][cmap[p]] for p in keep}
    options = subset.Options()
    options.recalc_timestamp = False
    options.canonical_order = True
    sub = subset.Subsetter(options=options)
    sub.populate(unicodes=sorted(keep))
    sub.subset(font)
    out = BytesIO()
    font.flavor = "woff2"
    font.save(out)
    data = out.getvalue()
    check = TTFont(BytesIO(data))
    actual = check.getBestCmap()
    if set(actual) != keep or any(check["hmtx"][actual[p]] != metrics[p] for p in keep):
        raise ValueError(f"Broken glyph coverage or advances for {weight}")
    return data, ranges(available - keep)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    for weight in GATE:
        data, outside = build(weight)
        dest = FONTS / f"warmth-gate-{weight}.woff2"
        if args.check:
            if dest.read_bytes() != data:
                raise SystemExit(f"Stale font: {dest}")
        else:
            dest.write_bytes(data)
        for path in ["intro/index.html", "os/Abyss.html"]:
            page = (ROOT / path).read_text(encoding="utf-8")
            marker = f"warmth-serif-{weight}.woff2) format('woff2');unicode-range:{outside};"
            if marker not in page:
                raise SystemExit(f"Update {path} fallback range for weight {weight} to {outside}")
        print(dest.name, len(data), sha256(data).hexdigest())


if __name__ == "__main__":
    main()
