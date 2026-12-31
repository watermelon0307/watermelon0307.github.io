"""Get/verify public FLEURS and MASSIVE 1.1 text. No audio or speaker fields."""

import hashlib
import json
import re
import tarfile
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
FLEURS = (
    "https://huggingface.co/datasets/google/fleurs/resolve/"
    "70bb2e84b976b7e960aa89f1c648e09c59f894dd/data/"
)
MASSIVE = (
    "https://amazon-massive-nlu-dataset.s3.amazonaws.com/"
    "amazon-massive-dataset-1.1.tar.gz"
)
ARCHIVE = "4cba5faa11c71437928e17cb1b9b3d8b8e727e7ea363a3a9a8045e19c0491577"
SPLITS = {"train": "train", "dev": "validation", "test": "public"}
SOURCES = [row.split("\t") for row in (HERE / "sources.tsv").read_text().splitlines()]


def checked(path, digest):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest() == digest


def download(path, url, digest):
    if path.exists() and checked(path, digest):
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".download")
    with urllib.request.urlopen(url, timeout=100) as response, tmp.open("wb") as f:
        while chunk := response.read(65536):
            f.write(chunk)
    if not checked(tmp, digest):
        tmp.unlink()
        raise ValueError(path)
    tmp.replace(path)


def code(tag):
    short = re.split("[-_]", tag)[0]
    return {"tl": "fil", "cmn": "zh"}.get(short, short)


def fleurs(folder, split):
    kind = list(SPLITS).index(split) + 1
    for item in SOURCES:
        tag = item[0]
        path = folder / SPLITS[split] / (tag + ".tsv")
        if not checked(path, item[kind]):
            raise ValueError(path)
        # FLEURS can contain multiple readings of the same line.
        seen = {}
        for line in path.read_text(encoding="utf-8").splitlines():
            fields = line.split("\t")
            if len(fields) >= 3:
                seen.setdefault(fields[0], fields[2])
        yield tag, list(seen.values())


def massive(folder, split):
    path = folder / "massive.tar.gz"
    if not checked(path, ARCHIVE):
        raise ValueError(path)
    with tarfile.open(path, "r|gz") as archive:
        for entry in archive:
            match = re.fullmatch(
                r"1\.1/data/([a-z]{2,3}-[A-Za-z]{2,4})\.jsonl", entry.name
            )
            if not entry.isfile() or not match:
                continue
            texts = []
            for line in archive.extractfile(entry):
                row = json.loads(line)
                if row["partition"] == split:
                    texts.append(row["utt"].replace("\n", " ").replace("\t", " "))
            yield match[1], texts


if __name__ == "__main__":
    import argparse

    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("folder", type=Path)
    ap.add_argument("--fetch", action="store_true")
    ap.add_argument("--split", choices=list(SPLITS), default="test")
    ap.add_argument("--offset", type=int, default=0)
    ap.add_argument("--limit", type=int, default=120)
    opts = ap.parse_args()
    if opts.offset < 0 or opts.limit <= 0:
        ap.error("expected a nonnegative offset and a positive limit")
    if opts.fetch:
        for tag, *sums in SOURCES:
            for (split, name), digest in zip(SPLITS.items(), sums):
                download(
                    opts.folder / name / (tag + ".tsv"),
                    FLEURS + tag + "/" + split + ".tsv",
                    digest,
                )
        download(opts.folder / "massive.tar.gz", MASSIVE, ARCHIVE)
    else:
        # Pipe to evaluate.mjs; no text is written to disk by these tools.
        for source in [fleurs, massive]:
            for tag, texts in source(opts.folder, opts.split):
                for text in texts[opts.offset : opts.offset + opts.limit]:
                    print(json.dumps([source.__name__, tag, code(tag), text]))
