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
        self.assertGreater(len(camera.model_bytes(True)), 1_000_000)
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

    def test_desktop_hand_schema(self):
        label = SimpleNamespace(category_name="Left", score=0.96)
        hand = [SimpleNamespace(x=0.25, y=0.35, z=0.02) for _ in range(21)]
        world = [SimpleNamespace(x=0.01, y=-0.06, z=-0.01) for _ in range(21)]
        r = SimpleNamespace(
            handedness=[[label]], hand_landmarks=[hand], hand_world_landmarks=[world]
        )
        raw = camera.hand_packet(r)
        self.assertEqual(set(raw[0]), {"label", "confidence", "points", "world"})
        self.assertEqual(raw[0]["points"], [[0.25, 0.35]] * 21)
        self.assertEqual(raw[0]["world"], [[0.01, -0.06, -0.01]] * 21)
        hand[13].x = float("nan")
        self.assertEqual(camera.hand_packet(r), [])
        hand[13].x = 0.31
        label.score = 0.45
        self.assertEqual(camera.hand_packet(r), [])
        label.score = 0.9
        world.pop()
        self.assertEqual(camera.hand_packet(r), [])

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

        async def join(role, secret, hands=False):
            ws = await self.enterAsyncContext(
                connect(
                    "ws://127.0.0.1:" + str(server.sockets[0].getsockname()[1]),
                    origin="https://watermelon0307.github.io",
                    proxy=None,
                )
            )
            await ws.send(
                json.dumps(
                    {
                        "role": role,
                        "token": secret,
                        "type": "hello",
                        "version": 1,
                        "hands": hands,
                    }
                )
            )
            reply = json.loads(await ws.recv())
            self.assertEqual(reply.get("hands", False), hands)
            self.assertEqual(reply["type"], "ready")
            return ws

        with self.assertRaises(ConnectionClosedError):
            await join("input", "incorrect")
        with self.assertRaises(ConnectionClosedError):
            await join("source", "session")
        with self.assertRaises(ConnectionClosedError) as refused:
            await join("input", "session", True)
        self.assertEqual(refused.exception.rcvd.code, 4404)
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

        # A local --hands source must never start for a face-only client.
        relay.desktop_hands = True
        for _ in range(100):
            if "input" not in relay.writers:
                break
            await asyncio.sleep(0.005)
        with self.assertRaises(ConnectionClosedError) as refused:
            await join("input", "session")
        self.assertEqual(refused.exception.rcvd.code, 4406)
        self.assertEqual(events, ["start"])
        released.clear()
        both = await join("input", "session", True)
        await asyncio.wait_for(both.recv(), 2)
        await both.close()
        self.assertTrue(await asyncio.to_thread(released.wait, 2))
        self.assertEqual(events, ["start", "start"])


def check_video(name):
    """Manually run a private file diagnostic. No camera or network."""
    import statistics

    info = []
    source_times = []
    hands = os.environ.get("OC_TEST_HANDS") == "1"
    pairs = 0

    def receive(d):
        nonlocal pairs
        if hands:
            if len(d["hands"]) == 2:
                pairs += 1
            for hand in d["hands"]:
                assert len(hand["points"]) == len(hand["world"]) == 21
        elif "hands" in d:
            raise AssertionError("Unexpected hand input")
        if source_times and d["elapsedMs"] <= source_times[-1]:
            raise AssertionError("Out-of-order camera timestamp")
        source_times.append(d["elapsedMs"])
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
            "elapsedMs",
            "hands",
            "position",
        }:
            raise AssertionError("Unexpected personal data")
        info.append(d["inferenceMs"])

    camera.stream(
        SimpleNamespace(video=camera.video_path(name), fps=60, hands=hands),
        threading.Event(),
        receive,
    )
    if len(info) < 3:
        raise AssertionError("Use a local video with a clearly visible face")
    if hands:
        if pairs < 3:
            raise AssertionError("Use a local video with two clearly visible hands")
        print(f"Both hands visible on {pairs}/{len(source_times)} frames")
    print(
        f"{len(info)} detected. Native RGB conversion and detection median {statistics.median(info):.2f} ms"
    )


if __name__ == "__main__":
    if os.environ.get("OC_TEST_VIDEO"):
        check_video(os.environ["OC_TEST_VIDEO"])
    else:
        unittest.main()
