"""Package OC Bridge, integration sources and the verified local face detector."""

import hashlib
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
    "requirements-camera.txt",
    "oc_camera.py",
    "test_camera.py",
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
        studio = OUT.parent
        detector = (studio / "vendor/face/face_landmarker.task").read_bytes()
        if (
            hashlib.sha256(detector).hexdigest()
            != "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff"
        ):
            raise ValueError("Unexpected MediaPipe model")
        for name, content in (
            ("face_landmarker.task", detector),
            ("LICENSE.mediapipe", (studio / "LICENSE.mediapipe").read_bytes()),
        ):
            info = ZipInfo("OC-Bridge/" + name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            z.writestr(info, content)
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
