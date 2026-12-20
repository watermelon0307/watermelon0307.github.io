"""Optional local worker. Results remain drafts, never completed character assets."""

import asyncio
import os
import uuid
from pathlib import Path

from providers import Status


class CpuDraft:
    def __init__(self):
        self.home = Path(os.environ["TRIPOSR_HOME"]).expanduser().resolve()
        self.python = self.home / (
            "venv/Scripts/python.exe" if os.name == "nt" else "venv/bin/python"
        )
        self.script = Path(__file__).parent / "cpu/infer.py"
        self.processes = {}

    @property
    def ready(self):
        return all(
            (self.home / filename).is_file()
            for filename in (
                "tsr/system.py",
                "model.ckpt",
                "config.yaml",
                "dino.json",
                self.python,
            )
        )

    def plan(self, cfg):
        return ["draft"]

    @property
    def busy(self):
        return any(p.returncode is None for p in self.processes.values())

    async def submit(self, client, cfg, step, previous, images):
        uid = uuid.uuid4().hex
        target = images[0].parent / (uid + ".glb")
        env = {
            k: v
            for k, v in os.environ.items()
            if k
            in (
                "PATH",
                "SystemRoot",
                "HOME",
                "USERPROFILE",
                "TMPDIR",
                "TEMP",
                "TMP",
                "LANG",
            )
        }
        env.update(HF_HUB_OFFLINE="1", PYTHONNOUSERSITE="1", OPENBLAS_NUM_THREADS="1")
        self.processes[uid] = await asyncio.create_subprocess_exec(
            str(self.python),
            str(self.script),
            str(images[0]),
            str(target),
            cwd=self.home,
            env=env,
            stdout=asyncio.subprocess.DEVNULL,
        )
        return uid

    async def poll_local(self, uid, root):
        target = root / (uid + ".glb")
        marker = target.with_suffix(".stage")
        phase = marker.read_text() if marker.exists() else ""
        proc = self.processes.get(uid)
        if phase == "ready" and target.exists():
            self.processes.pop(uid, None)
            data = target.read_bytes()
            return Status("done", None, None, {"glb": data})
        if not proc or proc.returncode is not None:
            self.processes.pop(uid, None)
            return Status("failed", None, None, {})
        return Status("running", None, None, {})

    def stop(self, uid):
        proc = self.processes.pop(uid, None)
        if proc and proc.returncode is None:
            try:
                proc.terminate()
            except ProcessLookupError:
                pass

    def shutdown(self):
        for uid in list(self.processes):
            self.stop(uid)
