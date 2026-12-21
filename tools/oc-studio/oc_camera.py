"""An opt-in desktop Face and Hand Landmarker source for OC Studio.

Run this instead of oc_bridge.py for a local face source. Only this program can
start a camera, and only after both the CLI --camera flag and an authenticated
input subscription. The ordinary relay doesn't import MediaPipe or OpenCV.
"""

from __future__ import annotations

import argparse
import asyncio
import contextlib
import hashlib
import json
import math
import os
import secrets
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import oc_bridge as bridge

ROOT = Path(__file__).resolve().parent
MODEL_SHA = "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff"
HAND_SHA = "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1"


def model_bytes(hands=False):
    name, digest = (
        ("hand_landmarker.task", HAND_SHA)
        if hands
        else ("face_landmarker.task", MODEL_SHA)
    )
    for f in (
        ROOT / name,
        ROOT.parent.parent / "oc-studio/vendor/face" / name,
    ):
        if f.is_file():
            data = f.read_bytes()
            if hashlib.sha256(data).hexdigest() != digest:
                raise ValueError(f"{name} 驗證失敗，請重新取得工作室橋接工具。")
            return data
    raise ValueError(f"找不到 {name}。請解壓完整的工具包。")


def packet(result, width, height):
    """Translate a face result without exposing the face mesh or camera image."""
    lost = {"type": "face", "tracked": False}
    if not (
        result.face_landmarks
        and result.face_blendshapes
        and result.facial_transformation_matrixes
    ):
        return lost
    points = result.face_landmarks[0]
    matrix = result.facial_transformation_matrixes[0]
    if len(points) != 478 or matrix.shape != (4, 4):
        return lost
    eye1, eye2 = points[468], points[473]
    span = math.hypot((eye1.x - eye2.x) * width, (eye1.y - eye2.y) * height)
    inside = sum(0 <= p.x <= 1 and 0 <= p.y <= 1 for p in points)
    quality = min(1, max(0, (inside / len(points) - 0.61) / 0.36)) * min(
        1, max(0, (span - 3) / 30)
    )
    if not math.isfinite(span) or quality < 0.28:
        return lost
    angles = [
        math.atan2(matrix[2, 1], matrix[2, 2]),
        math.asin(max(-1, min(1, float(-matrix[2, 0])))),
        math.atan2(matrix[1, 0], matrix[0, 0]),
    ]
    shift = [float(v) for v in matrix[:3, 3]]
    # The browser expects centimetres. It derives a relative origin locally.
    scores = {c.category_name: float(c.score) for c in result.face_blendshapes[0]}
    if not bridge.vector(shift, 3) or not bridge.vector(angles, 3) or not scores:
        return lost
    data = bridge.face_frame(
        {
            "type": "face",
            "quality": quality,
            "position": shift,
            "angles": [math.degrees(v) for v in angles],
            "scores": scores,
        }
    )
    if not data or not data.get("scores"):
        return lost
    data["pointCount"] = len(points)
    return data


def hand_packet(result):
    """Bounded input to the same hand solver the WebGL client uses for cameras."""
    hands = []
    for categories, points, world in zip(
        result.handedness, result.hand_landmarks, result.hand_world_landmarks
    ):
        if len(hands) >= 2:
            break
        if not categories or len(points) != 21 or len(world) != 21:
            continue
        hand = categories[0]
        if hand.category_name not in ("Left", "Right") or not 0.5 <= hand.score <= 1:
            continue
        image = [[round(p.x, 6), round(p.y, 6)] for p in points]
        xyz = [[round(p.x, 6), round(p.y, 6), round(p.z, 6)] for p in world]
        if not all(abs(v) <= 2 for row in image + xyz for v in row):
            continue
        hands.append(
            {
                "label": hand.category_name,
                "confidence": round(hand.score, 6),
                "points": image,
                "world": xyz,
            }
        )
    return hands


def video_path(path):
    if path.startswith(("//", "\\\\")) or "://" in path or ":" in path[2:]:
        raise ValueError("請選擇本機影片檔")
    file = Path(path).expanduser().resolve()
    if not file.is_file() or file.suffix.lower() not in {
        ".mp4",
        ".mov",
        ".webm",
        ".avi",
        ".mkv",
        ".y4m",
    }:
        raise ValueError("請選擇本機 MP4、MOV、WebM、AVI、MKV 或 Y4M 影片檔")
    return file


def stream(config, cancelled, emit):
    """All OpenCV and MediaPipe resources live on a dedicated local thread."""
    import cv2 as cv
    import mediapipe as mp

    cv.setNumThreads(1)
    vision = mp.tasks.vision
    options = vision.FaceLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_buffer=model_bytes()),
        running_mode=vision.RunningMode.VIDEO,
        num_faces=1,
        output_face_blendshapes=True,
        output_facial_transformation_matrixes=True,
        min_face_detection_confidence=0.55,
        min_face_presence_confidence=0.55,
        min_tracking_confidence=0.5,
    )
    frames = found = 0
    started = None
    with contextlib.ExitStack() as stack:
        detector = stack.enter_context(
            vision.FaceLandmarker.create_from_options(options)
        )
        palms = None
        if getattr(config, "hands", False) and not cancelled.is_set():
            hand_options = vision.HandLandmarkerOptions(
                base_options=mp.tasks.BaseOptions(model_asset_buffer=model_bytes(True)),
                running_mode=vision.RunningMode.VIDEO,
                num_hands=2,
                min_hand_detection_confidence=0.55,
                min_hand_presence_confidence=0.55,
                min_tracking_confidence=0.5,
            )
            palms = stack.enter_context(
                vision.HandLandmarker.create_from_options(hand_options)
            )
            pool = stack.enter_context(ThreadPoolExecutor(max_workers=1))
        if cancelled.is_set():
            return
        if config.video is not None:
            # No network protocols or remote playlists in file mode.
            os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "protocol_whitelist;file"
            device = cv.VideoCapture(str(config.video), cv.CAP_FFMPEG)
        else:
            print("已驗證本機輸入，正在開啟指定的攝影機。", flush=True)
            device = cv.VideoCapture(config.camera)
        try:
            if not device.isOpened():
                raise RuntimeError("無法讀取本機影像來源，請檢查格式、裝置編號或權限。")
            if config.video is None:
                device.set(cv.CAP_PROP_FRAME_WIDTH, config.width)
                device.set(cv.CAP_PROP_FRAME_HEIGHT, round(config.width * 9 / 16))
                device.set(cv.CAP_PROP_FPS, config.fps)
                device.set(cv.CAP_PROP_BUFFERSIZE, 1)
            rate = device.get(cv.CAP_PROP_FPS)
            if not math.isfinite(rate) or rate < 1 or rate > 240:
                rate = config.fps
            last_ms = -1
            next_frame = 0.0
            began_video = time.monotonic()
            sequence = 0
            while not cancelled.is_set():
                if not device.grab():
                    if config.video and frames:
                        break
                    raise RuntimeError("讀取影像時中斷，請確認鏡頭是否可用。")
                if config.video:
                    # Match video time even on slow devices, never create
                    # duplicate samples to meet a requested target rate.
                    target = began_video + sequence / rate
                    sequence += 1
                    if (
                        target + 1 / rate < time.monotonic()
                        or target < next_frame - 1e-5
                    ):
                        continue
                    if cancelled.wait(max(0, target - time.monotonic())):
                        break
                    next_frame = target + 1 / config.fps
                ok, frame = device.retrieve()
                if not ok or frame is None:
                    raise RuntimeError("無法讀取畫面。")
                if config.video is None:
                    if cancelled.wait(max(0, next_frame - time.monotonic())):
                        break
                    next_frame = time.monotonic() + 1 / config.fps
                now = time.monotonic()
                if started is None:
                    started = now
                tick = max(last_ms + 1, round((now - started) * 1000))
                last_ms = tick
                rgb = cv.cvtColor(frame, cv.COLOR_BGR2RGB)
                image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
                # Both detectors see the same read-only frame and timestamp.
                # No pending work is carried over into the next frame.
                if palms is not None:
                    pending = pool.submit(palms.detect_for_video, image, tick)
                result = detector.detect_for_video(image, tick)
                fingers = pending.result() if palms is not None else None
                dt = (time.monotonic() - now) * 1000
                data = packet(result, image.width, image.height)
                if fingers is not None:
                    data["hands"] = hand_packet(fingers)
                frames += 1
                found += int("scores" in data)
                data.update(
                    provider="oc-desktop",
                    inferenceMs=round(dt, 2),
                    elapsedMs=round((now - started) * 1000, 3),
                )
                emit(data)
        finally:
            device.release()
            seconds = 0 if started is None else time.monotonic() - started
            print(
                f"影像來源已釋放。共 {frames} 幀，量到人臉 {found} 幀，歷時 {seconds:.2f} 秒。",
                flush=True,
            )


class DesktopRelay(bridge.StudioRelay):
    prompt = "等候工作室接收面捕。連線時讀取指定影像，斷線即停止。按 Ctrl+C 結束。"
    exclusive_input = True

    def __init__(self, token, config, capture=stream):
        super().__init__(token)
        self.config = config
        self.capture = capture
        self.desktop_hands = bool(getattr(config, "hands", False))
        if self.desktop_hands:
            self.prompt = "請選「接收桌機臉＋手」。只傳到本機的工作台，包含雙手關節點。斷線即停止。"
        self.writers.add("source")

    async def listen(self, ws, role):
        if role != "input":
            return await super().listen(ws, role)
        loop = asyncio.get_running_loop()
        cancelled = threading.Event()
        q = asyncio.Queue(maxsize=1)

        def put(data):
            if not cancelled.is_set():
                if q.full():
                    q.get_nowait()
                q.put_nowait(data)

        def emit(data):
            if not cancelled.is_set():
                loop.call_soon_threadsafe(put, data)

        async def deliver():
            while True:
                data = await q.get()
                await ws.send(json.dumps(data, allow_nan=False, separators=(",", ":")))

        async def read():
            await asyncio.to_thread(self.capture, self.config, cancelled, emit)
            # At EOF tell the studio the face is gone. Leave time to finish
            # a take, without repeating or extending the last measured pose.
            if not cancelled.is_set() and self.config.video:
                await asyncio.sleep(0.08)
                end = {"type": "face", "tracked": False, "provider": "oc-desktop"}
                if self.desktop_hands:
                    end["hands"] = []
                put(end)
                await asyncio.sleep(2.5)

        closed = asyncio.create_task(ws.wait_closed())
        sender = asyncio.create_task(deliver())
        worker = asyncio.create_task(read())
        try:
            done, _ = await asyncio.wait(
                {closed, worker, sender}, return_when=asyncio.FIRST_COMPLETED
            )
            if worker in done:
                if worker.exception():
                    print(
                        "無法繼續辨識，請檢查依賴、裝置、檔案或系統相機權限。",
                        flush=True,
                    )
                    await ws.close(1011, "Cannot read camera or file")
                else:
                    await ws.close(1000, "End of video")
        finally:
            cancelled.set()
            sender.cancel()
            closed.cancel()
            await asyncio.gather(worker, sender, closed, return_exceptions=True)


def main():
    p = argparse.ArgumentParser(
        description="OC Studio 本機面捕。只綁定 127.0.0.1，不保存影像或聲音。"
    )
    group = p.add_mutually_exclusive_group(required=True)
    group.add_argument(
        "--camera",
        type=int,
        choices=range(16),
        metavar="N",
        help="相機編號，預設鏡頭通常是 0",
    )
    group.add_argument("--video", help="改用有權使用的本機影片，完全不開啟攝影機")
    p.add_argument(
        "--hands",
        action="store_true",
        help="同步辨識雙手，將每手 21 點傳到同一部電腦上已授權的工作台",
    )
    p.add_argument("--port", type=int, default=39541)
    p.add_argument("--fps", type=int, choices=[24, 30, 60], default=60)
    p.add_argument("--width", type=int, choices=[640, 960, 1280, 1920], default=1280)
    p.add_argument("--vmc-out", type=int, default=0)
    p.add_argument("--osc-out", type=int, default=0)
    p.set_defaults(host=bridge.LOCAL, origin=[], cert=None, key=None, osc_in=0)
    args = p.parse_args()
    try:
        if args.video is not None:
            args.video = video_path(args.video)
        model_bytes()
        if args.hands:
            model_bytes(True)
        relay = DesktopRelay(secrets.token_urlsafe(20), args)
        asyncio.run(bridge.run(args, relay))
    except KeyboardInterrupt:
        pass
    except (OSError, ValueError, OverflowError) as exc:
        p.error(str(exc))


if __name__ == "__main__":
    main()
