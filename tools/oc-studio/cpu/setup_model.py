"""Install pinned, hash-checked TripoSR assets in a private directory outside the site."""

import hashlib
import os
import shutil
import sys
import tarfile
import urllib.request
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
ROOT = Path(sys.argv[1]).expanduser().resolve()
if ROOT.is_relative_to(REPO):
    raise SystemExit("Model files must be outside the site repository")
ROOT.mkdir(mode=0o700, parents=True, exist_ok=True)
RELEASE = "107cefdc244c39106fa830359024f6a2f1c78871"
HF = "https://huggingface.co/stabilityai/TripoSR/resolve/5b521936b01fbe1890f6f9baed0254ab6351c04a/"
DINO = "https://huggingface.co/facebook/dino-vitb16/resolve/f205d5d8e640a89a2b8ef0369670dfc37cc07fc2/"


def fetch(url, name, sha):
    target = ROOT / name
    temp = target.with_suffix(".download")
    if not target.is_file():
        print("Downloading", name, flush=True)
        with urllib.request.urlopen(url, timeout=120) as src, temp.open("wb") as dst:
            shutil.copyfileobj(src, dst)
    else:
        temp = target
    with temp.open("rb") as file:
        if hashlib.file_digest(file, "sha256").hexdigest() != sha:
            raise SystemExit("Checksum mismatch: " + name)
    if temp != target:
        os.replace(temp, target)
    return target


source = fetch(
    "https://codeload.github.com/VAST-AI-Research/TripoSR/tar.gz/" + RELEASE,
    "pinned.tgz",
    "bcb414550dcfcb9f5ea6a7b9c12f2bbff889f5b4a564a493178393360d9034ec",
)
fetch(
    HF + "config.yaml",
    "config.yaml",
    "74ca708ce086bf68e97709ea6b3d91f14717921c04691e84043f0eb8fcc68e62",
)
fetch(
    DINO + "config.json",
    "dino.json",
    "b87c0270b97db085fd82cf114a761fd0f62ae7914fbd407c752a2260646b689c",
)
fetch(
    HF + "model.ckpt",
    "model.ckpt",
    "429e2c6b22a0923967459de24d67f05962b235f79cde6b032aa7ed2ffcd970ee",
)

with tarfile.open(source) as archive:
    for entry in archive:
        if not entry.isfile():
            continue
        rel = Path(*Path(entry.name).parts[1:])
        if ".." in rel.parts or not (
            str(rel) == "LICENSE" or (rel.parts[0] == "tsr" and rel.suffix == ".py")
        ):
            continue
        dest = ROOT / rel
        dest.parent.mkdir(exist_ok=True, parents=True)
        dest.write_bytes(archive.extractfile(entry).read())


# Adapt the optional GPU implementation for offline CPU inference. Preserve the
# upstream notices, avoid remote model lookups, and use skimage for isosurfaces.
def edit(file, old, new):
    path = ROOT / "tsr" / file
    text = path.read_text()
    if old not in text:
        raise SystemExit("Unexpected upstream source " + file)
    path.write_text(text.replace(old, new))


edit("utils.py", "import rembg", "")
edit("utils.py", "image = rembg.remove", "import rembg\n        image = rembg.remove")
edit(
    "models/isosurface.py",
    "from torchmcubes import marching_cubes",
    """def marching_cubes(data, level):
    from skimage.measure import marching_cubes as extract
    v, f, _, _ = extract(data.numpy(), level=level)
    return torch.tensor(v[:, ::-1].copy()), torch.tensor(f.copy())""",
)
edit(
    "models/tokenizers/image.py",
    """hf_hub_download(
                    repo_id=self.cfg.pretrained_model_name_or_path,
                    filename="config.json",
                )""",
    '"dino.json"',
)
edit(
    "system.py",
    'torch.load(weight_path, map_location="cpu")',
    'torch.load(weight_path, map_location="cpu", weights_only=True)',
)
print("Installed TripoSR for geometry drafts at", ROOT)
