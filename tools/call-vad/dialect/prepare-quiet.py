"""Build paired non-speech and short speech controls. See NOISE.md.

Use only ESC-10, CC BY 3.0, and ASCEND, CC BY-SA 4.0. Neither the
derived files nor their transcripts belong in the website or repository.
"""
import argparse
from collections import Counter
from hashlib import file_digest, sha256
import io
import json
from pathlib import Path
import re
import runpy
import wave

import duckdb
import numpy as np
from scipy.io import wavfile

HERE = Path(__file__).resolve().parent
SPLITS = runpy.run_path(str(HERE / "prepare-mixed.py"))["SPLITS"]
load_background = runpy.run_path(str(HERE / "prepare-noisy.py"))["load_background"]
SHORT = re.compile(r"嗯+|啊+|哦+|好[的啊]?|对+[啊呀]?|yes|ok(ay)?|yeah|是[啊的]?|no|yep|嗯对|嗯嗯|不是|没有")


def short_answers(source, split):
    with source.open("rb") as f:
        if file_digest(f, "sha256").hexdigest() != SPLITS[split][0]:
            raise ValueError("Use the original ASCEND file listed in MIXED.md")
    counts, samples = Counter(), []
    with duckdb.connect(config={"threads": 1}) as conn:
        query = conn.execute(
            "SELECT file_row_number, audio.bytes, transcription "
            "FROM read_parquet(?, file_row_number=true) "
            "WHERE octet_length(audio.bytes) BETWEEN 3200 AND 40000 ORDER BY file_row_number",
            [str(source)])
        while row := query.fetchone():
            index, raw, text = row
            word = text.strip().lower()
            if not SHORT.fullmatch(word):
                continue
            with wave.open(io.BytesIO(raw), "rb") as clip:
                if (clip.getframerate(), clip.getnchannels(), clip.getsampwidth()) != (16000, 1, 2):
                    raise ValueError("Expected mono PCM16")
                n = clip.getnframes()
                if not 1600 <= n <= 19200:
                    continue
                pcm = np.frombuffer(clip.readframes(n), dtype="<i2")
                if len(pcm) != n:
                    raise ValueError("Truncated clip")
            samples.append((counts[word], index, pcm, word))
            counts[word] += 1

    # Round-robin by occurrence, then retain source order. A language
    # label is only for context. A nod does not mandate an AI response.
    for _, index, pcm, word in sorted(sorted(samples)[:40], key=lambda r: r[1]):
        yield pcm / 32768., dict(expect="en" if word.isascii() else "zh", ref=index)


def negatives(sources, half):
    for i in range(40):
        kind, clips = sources[i % 10]
        name, pcm = clips[4 * half + i // 10]
        yield pcm, dict(expect="-", name=name, kind=kind)


def write(directory, samples):
    directory.mkdir(mode=0o700)
    rows = []
    for i, (pcm, meta) in enumerate(samples):
        file = directory / f"{i}.wav"
        wavfile.write(file, 16000, pcm.astype("<f4"))
        rows.append(dict(i=i, mixed=False, ms=len(pcm)/16, **meta,
                         sha256=sha256(file.read_bytes()).hexdigest()))
    if len(rows) != 40:
        raise ValueError("Incomplete selection")
    (directory / "turns.json").write_text(json.dumps(rows))
    print(directory.name, len(rows), "clips,", sum(x["ms"] for x in rows) / 1000, "seconds")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("split", choices=SPLITS)
    cli.add_argument("effects", type=Path)
    cli.add_argument("parquet", type=Path)
    cli.add_argument("dest", type=Path)
    group = cli.add_mutually_exclusive_group()
    group.add_argument("--holdout", dest="fold", action="store_const", const=4,
                       help="Use ESC-10 fold 4 for a separate noise check")
    group.add_argument("--noise-fold", dest="fold", type=int, choices=(1, 2, 3, 4),
                       help="Select a noise set independently from the short speech set")
    args = cli.parse_args()
    dest = args.dest.resolve()
    if dest.is_relative_to(HERE.parents[2]):
        raise ValueError("Choose an output directory outside the website")
    dest.mkdir(parents=True, mode=0o700)
    fold = 2 if args.split == "validation" else 3
    noise = load_background(args.effects, args.fold or fold)
    for part in range(2):
        write(dest / f"noise{part}", negatives(noise, part))
    write(dest / "speech", short_answers(args.parquet, args.split))
