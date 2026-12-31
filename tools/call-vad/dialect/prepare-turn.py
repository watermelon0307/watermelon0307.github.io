"""Prepare an evaluation split locally. No model or dataset downloads.

Source: Pipecat Smart Turn 3.1 test, CC BY 4.0. Attribution in TURN.md.
Only read the reference label and waveform for each selected condition.
"""
import argparse
from pathlib import Path
import io
import json

import duckdb
import soundfile


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("shard", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=False)
    buckets = {}
    with duckdb.connect(config={"threads": 1}) as db:
        data = db.execute(
            """SELECT language, endpoint_bool, audio.bytes
            FROM read_parquet(?) WHERE language IN ('eng','zho','jpn','kor')
            AND ((language='eng' AND NOT synthetic) OR (language!='eng' AND synthetic))""",
            [str(args.shard)],
        )
        while (row := data.fetchone()) is not None:
            language, complete, payload = row
            items = buckets.setdefault((language, complete), [])
            if len(items) >= 40:
                continue
            x, rate = soundfile.read(io.BytesIO(payload), dtype="float32")
            if rate != 16000 or x.ndim != 1:
                raise ValueError("Expected mono 16 kHz")
            key = f"{language}-{int(complete)}-{len(items):02}"
            x[-128000:].astype("<f4").tofile(args.out / (key + ".bin"))
            items.append(key)
    if len(buckets) != 8 or any(len(items) != 40 for items in buckets.values()):
        raise ValueError("Incomplete balanced set")
    order = [items[i] for i in range(40) for items in buckets.values()]
    (args.out / "order.json").write_text(json.dumps(order))


if __name__ == "__main__":
    main()
