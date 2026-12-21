"""Local delivery and permission tests. No test opens a physical camera."""

import asyncio
import json
import os
import threading
import unittest
from types import SimpleNamespace

try:
    from websockets.asyncio.client import connect
    from websockets.exceptions import ConnectionClosedError

    import oc_camera as camera
except ModuleNotFoundError:
    camera = None


@unittest.skipUnless(camera, "Requires the optional bridge dependencies")
class DesktopTests(unittest.IsolatedAsyncioTestCase):
    def test_local_input(self):
        for path in (
            "https://example.invalid/m.mp4",
            "rtsp://localhost:90/a.mp4",
            "file:///a.mp4",
            "//share/model.mkv",
            "place.m3u8",
        ):
            with self.assertRaises(ValueError):
                camera.video_path(path)
        self.assertGreater(len(camera.model_bytes()), 1_000_000)
        result = SimpleNamespace(face_landmarks=[])
        self.assertEqual(
            camera.packet(result, 1280, 720), {"type": "face", "tracked": False}
        )

    def test_transform_preserves_sides_but_never_includes_geometry(self):
        class Matrix:
            shape = (4, 4)

            def __getitem__(self, index):
                i, j = index
                if isinstance(i, slice):
                    return [-1, 3, -61]
                if j == i == 2 or i == j == 0:
                    return 1
                return 0

        landmarks = [SimpleNamespace(x=0.5, y=0.48)] * 478
        landmarks[468] = SimpleNamespace(x=0.36, y=0.5)
        result = SimpleNamespace(
            face_landmarks=[landmarks],
            facial_transformation_matrixes=[Matrix()],
            face_blendshapes=[
                [
                    SimpleNamespace(category_name="mouthSmileLeft", score=0.77),
                    SimpleNamespace(category_name="mouthSmileRight", score=0.16),
                ]
            ],
        )
        signal = camera.packet(result, 960, 540)
        self.assertEqual(signal["pointCount"], 478)
        self.assertEqual(signal["position"], [-1, 3, -61])
        self.assertEqual(
            signal["scores"], {"mouthSmileLeft": 0.77, "mouthSmileRight": 0.16}
        )
        self.assertEqual(signal["angles"], [0, 0, 0])
        self.assertNotIn("landmarks", signal)
        landmarks[468] = landmarks[473]
        self.assertFalse(camera.packet(result, 960, 540)["tracked"])

    async def test_permission_one_input_and_disconnect(self):
        events = []
        released = threading.Event()

        def capture(_options, stopped, emit):
            events.append("start")
            emit({"type": "face", "scores": {"jawOpen": 0.41}})
            stopped.wait(5)
            if stopped.is_set():
                released.set()

        relay = camera.DesktopRelay("session", SimpleNamespace(video=None), capture)
        server = await self.enterAsyncContext(
            camera.bridge.serve(
                relay.handle,
                "127.0.0.1",
                0,
                origins=camera.bridge.DEFAULT_ORIGINS,
                compression=None,
            )
        )

        async def join(role, secret):
            ws = await self.enterAsyncContext(
                connect(
                    "ws://127.0.0.1:" + str(server.sockets[0].getsockname()[1]),
                    origin="https://watermelon0307.github.io",
                    proxy=None,
                )
            )
            await ws.send(
                json.dumps(
                    {"role": role, "token": secret, "type": "hello", "version": 1}
                )
            )
            self.assertEqual(json.loads(await ws.recv())["type"], "ready")
            return ws

        with self.assertRaises(ConnectionClosedError):
            await join("input", "incorrect")
        with self.assertRaises(ConnectionClosedError):
            await join("source", "session")
        await join("viewer", "session")
        self.assertFalse(events)
        active = await join("input", "session")
        data = json.loads(await asyncio.wait_for(active.recv(), 2))
        self.assertEqual(data["scores"]["jawOpen"], 0.41)
        with self.assertRaises(ConnectionClosedError):
            await join("input", "session")
        await active.close()
        self.assertTrue(await asyncio.to_thread(released.wait, 2))
        self.assertEqual(events, ["start"])


def check_video(name):
    """Manually run a private file diagnostic. No camera or network."""
    import statistics

    info = []

    def receive(d):
        if d.get("tracked") is False:
            return
        if d.get("pointCount") != 478 or len(d.get("scores", {})) != 52:
            raise AssertionError("Missing real landmarks or coefficients")
        if set(d) - {
            "type",
            "provider",
            "angles",
            "quality",
            "scores",
            "pointCount",
            "inferenceMs",
            "position",
        }:
            raise AssertionError("Unexpected personal data")
        info.append(d["inferenceMs"])

    camera.stream(
        SimpleNamespace(video=camera.video_path(name), fps=60),
        threading.Event(),
        receive,
    )
    if len(info) < 3:
        raise AssertionError("Use a local video with a clearly visible face")
    print(
        f"{len(info)} detected. Native RGB conversion and detection median {statistics.median(info):.2f} ms"
    )


if __name__ == "__main__":
    if os.environ.get("OC_TEST_VIDEO"):
        check_video(os.environ["OC_TEST_VIDEO"])
    else:
        unittest.main()
