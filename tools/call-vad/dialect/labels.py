"""Join the pinned FLEURS public reading labels without speaker metadata."""

import hashlib
import json
import sys
import tarfile
from pathlib import Path

root = Path(sys.argv[1])
labels = {}
for lang in ("cmn_hans_cn", "yue_hant_hk", "ja_jp", "ko_kr", "en_us"):
    index = {}
    for line in (root / lang / "test.tsv").read_text(encoding="utf-8").splitlines():
        fields = line.split("\t")
        if len(fields) >= 3:
            index[fields[1]] = fields[2]
    seen = 0
    with tarfile.open(root / lang / "audio" / "test.tar.gz", "r|gz") as stream:
        for item in stream:
            name = Path(item.name).name
            if not item.isfile() or name not in index or item.size > 3000000:
                continue
            data = stream.extractfile(item).read()
            labels[hashlib.sha256(data).hexdigest()] = index[name]
            seen += 1
            if seen >= 16:
                break
    if seen != 16:
        raise ValueError(f"Expected 16 public readings for {lang}")
Path("eval/labels.json").write_text(json.dumps(labels), encoding="utf-8")
