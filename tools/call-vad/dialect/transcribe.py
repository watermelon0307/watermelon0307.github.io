"""Produce a reproducible test fixture offline, outside the website.
All inputs must be the public subset exported by extract.py --preview --test.
See README.md for the exact model, license and model revision.
"""

import argparse
import json
import os
from pathlib import Path

import numpy as np

os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TOKENIZERS_PARALLELISM"] = "false"
from faster_whisper import WhisperModel  # noqa: E402

ORDER = ("cmn_hans_cn", "ja_jp", "en_us", "yue_hant_hk", "ko_kr")


def transcribe(model, source):
    raw = source.read_bytes()
    assert raw[20] == 3 and raw[22] == 1 and int.from_bytes(raw[24:28], "little") == 16000
    at = raw.index(b"data") + 4
    length = int.from_bytes(raw[at : at + 4], "little")
    samples = np.frombuffer(raw, dtype="<f4", offset=at + 4, count=length // 4).copy()
    pieces, detail = model.transcribe(
        samples,
        beam_size=1,
        temperature=0,
        condition_on_previous_text=False,
        word_timestamps=False,
        without_timestamps=True,
    )
    return {
        "asr": "".join(s.text for s in pieces).strip(),
        "language": detail.language,
        "languageConfidence": detail.language_probability,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path)
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    model = WhisperModel(
        str(args.model.resolve(strict=True)),
        device="cpu",
        compute_type="int8",
        cpu_threads=2,
        num_workers=1,
        local_files_only=True,
    )
    with (args.directory / "readings.jsonl").open("x", encoding="utf-8") as out:
        for index in range(16):
            for cfg in ORDER:
                row = transcribe(model, args.directory / f"test-{cfg}-{index}.wav")
                print(json.dumps({"cfg": cfg, **row}), file=out, flush=True)
            print(f"{index + 1}/16")
