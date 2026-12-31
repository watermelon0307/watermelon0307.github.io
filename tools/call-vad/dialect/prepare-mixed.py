"""Local evaluation only. Read licensed ASCEND parquet, preserve 16 kHz PCM.

Holy Lovenia et al., ASCEND, LREC 2022, CC BY-SA 4.0. See MIXED.md.
No network, training split, speaker information or uploads.
"""
import argparse
from hashlib import file_digest, sha256
import io
import json
from pathlib import Path
import wave

import duckdb


SPLITS = {
    "validation": ("3bdec53d2abfd3dd4f0d86a6df4e27e60f20660edc9b66055ae0ef8ec05cf7e2", 213),
    "test": ("a4c81d2b5ed6124f052089a695972808c16e0ce0c365ec9773c5d1a8fcf043a7", 373),
}


def prepare(source, dest, split):
    with source.open("rb") as inp:
        if file_digest(inp, "sha256").hexdigest() != SPLITS[split][0]:
            raise ValueError("Use the unmodified ASCEND split specified in MIXED.md")
    dest = dest.resolve()
    if dest.is_relative_to(Path(__file__).resolve().parents[3]):
        raise ValueError("Keep the corpus outside the project and website")
    dest.mkdir(parents=True, exist_ok=False, mode=0o700)
    rows = []
    with duckdb.connect(config={"threads": 1}) as conn:
        data = conn.execute(
            "SELECT audio.bytes, transcription FROM read_parquet(?, file_row_number=true) "
            "WHERE language = 'mixed' ORDER BY file_row_number", [str(source)]
        )
        while sample := data.fetchone():
            original, text = sample
            with wave.open(io.BytesIO(original), "rb") as wav:
                if (wav.getframerate(), wav.getsampwidth(), wav.getnchannels()) != (16000, 2, 1):
                    raise ValueError("Expected mono 16 kHz PCM16")
                pcm = wav.readframes(wav.getnframes())
                if len(pcm) != 2 * wav.getnframes() or not 0 < len(pcm) <= 16000 * 2 * 20:
                    raise ValueError("Unexpected duration")
            i = len(rows)
            (dest / f"{i}.pcm").write_bytes(pcm)
            rows.append({"i": i, "sha256": sha256(pcm).hexdigest(),
                         "text": text, "ms": len(pcm) / 32})
    if len(rows) != SPLITS[split][1]:
        raise ValueError("Incomplete split")
    (dest / "mixed.json").write_text(json.dumps({"split": split, "rows": rows}), encoding="utf8")
    print(split, len(rows), "mixed clips,", sum(x["ms"] for x in rows) / 1000, "seconds")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("split", choices=SPLITS)
    cli.add_argument("parquet", type=Path)
    cli.add_argument("output", type=Path)
    args = cli.parse_args()
    prepare(args.parquet, args.output, args.split)
