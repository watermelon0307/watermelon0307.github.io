"""Rebuild the downloadable, source-only OC Bridge archive, without credentials."""

import io
import sys
from pathlib import Path
from zipfile import ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent
OUT = ROOT.parent.parent / "oc-studio" / "oc-bridge.zip"
FILES = (
    "BRIDGE.md",
    "requirements-bridge.txt",
    "oc_bridge.py",
    "test_bridge.py",
    "integrations/FaceSource.swift",
    "integrations/OCFaceApp.swift",
    "integrations/project.yml",
    "integrations/OCAvatarReceiver.cs",
)


def package():
    data = io.BytesIO()
    with ZipFile(data, "w") as z:
        for file in FILES:
            target = "README.md" if file == "BRIDGE.md" else file
            info = ZipInfo("OC-Bridge/" + target)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            z.writestr(info, (ROOT / file).read_text(encoding="utf-8").encode("utf-8"))
    return data.getvalue()


if __name__ == "__main__":
    archive = package()
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_bytes() != archive:
            raise SystemExit(
                "Rebuild oc-studio/oc-bridge.zip with python build_bridge.py"
            )
    else:
        OUT.write_bytes(archive)
    print("OC Bridge source archive OK")
