"""Browser, relay and calibration integration with deterministic protocol tests.

Local test fixture only. Test vectors never enter the application bundle,
are not called from the studio and are not camera or accuracy measurements.
"""

import json
import math
import signal
import subprocess
import sys
import threading
import time
from pathlib import Path

from websockets.sync.client import connect


def join(url, role, token):
    client = connect(url, proxy=None, open_timeout=6)
    client.send(
        json.dumps({"type": "hello", "version": 1, "role": role, "token": token})
    )
    assert json.loads(client.recv(timeout=4)) == {"type": "ready", "version": 1}
    return client


def exercise(browser, url, folder):
    proc = subprocess.Popen(
        [
            sys.executable,
            "-u",
            str(Path(__file__).with_name("oc_bridge.py")),
            "--port",
            "0",
        ],
        text=True,
        stdout=subprocess.PIPE,
    )
    done = threading.Event()
    try:
        endpoint = proc.stdout.readline().strip()
        assert endpoint.startswith("ws://127.0.0.1:") and not endpoint.endswith(":0")
        code = proc.stdout.readline().strip().split()[-1]
        with (
            join(endpoint, "source", code) as source,
            join(endpoint, "viewer", code) as listener,
        ):
            step = -1

            def drive():
                while not done.wait(0.035):
                    wave = math.sin(time.monotonic() * 4)
                    angles = [0, 0, 0]
                    scores = {"mouthSmileLeft": 0, "mouthSmileRight": 0, "jawOpen": 0}
                    if step < 0:
                        angles = [4, 15, -6]
                        scores.update(
                            mouthSmileLeft=0.98, mouthSmileRight=0.90, jawOpen=0.62
                        )
                    elif step >= 2:
                        angles = [wave * 19, wave * 39, wave * 21]
                        for key in [
                            "eyeBlinkLeft",
                            "eyeBlinkRight",
                            "eyeLookUpLeft",
                            "eyeLookUpRight",
                            "browOuterUpRight",
                            "jawOpen",
                            "mouthSmileLeft",
                            "mouthSmileRight",
                            "mouthPucker",
                        ]:
                            scores[key] = 0.45 + wave * 0.45
                    source.send(
                        json.dumps(
                            {
                                "type": "arkit",
                                "angles": angles,
                                "position": [0, 0, -50],
                                "scores": scores,
                                "quality": 0.95,
                            }
                        )
                    )

            worker = threading.Thread(target=drive, daemon=True)
            page = browser.new_page(viewport={"width": 1250, "height": 768})
            errors = []
            page.set_default_timeout(48000)
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.add_init_script(
                """window.cameraCalls=0;navigator.mediaDevices.getUserMedia=async()=>{cameraCalls++;throw Error("unexpected camera use")}"""
            )

            def click(key):
                page.eval_on_selector(key, "b=>b.click()")

            def ready():
                page.wait_for_function("!document.getElementById('calStart').disabled")

            try:
                page.goto(url + "#face-pro", wait_until="networkidle")
                page.set_input_files("#modelFile", folder / "fixture.vrm")
                page.wait_for_selector("#startCapture")
                click("[data-tool=connect]")
                page.fill("#wsAddress", endpoint)
                page.fill("#wsToken", code)
                page.click("#allowBroadcast")
                click("#connectOutput")
                page.wait_for_function(
                    'document.getElementById("outState").textContent.includes("輸出中")'
                )
                click("#connectInput")
                worker.start()
                page.wait_for_selector("#capturePanel[data-state=live]")
                assert not page.is_visible("#showCamera")
                deadline = time.monotonic() + 18
                while time.monotonic() < deadline:
                    data = json.loads(listener.recv(timeout=6))
                    if any(s["weight"] > 0.85 for s in data["expressions"]):
                        break
                assert max(s["weight"] for s in data["expressions"]) > 0.85
                head = next(k for k in data["bones"] if k["name"] == "head")
                assert abs(head["delta"][1]) > 0.035
                assert set(data.keys()) == {
                    "version",
                    "type",
                    "time",
                    "bones",
                    "expressions",
                }
                print(
                    "Authorized relay returned",
                    len(data["bones"]),
                    "bones and",
                    len(data["expressions"]),
                    "weights",
                    flush=True,
                )
                click("#allowBroadcast")
                step = 0
                click("[data-tool=calibration]")
                ready()
                click("#calStart")
                ready()
                click("#calStart")
                page.wait_for_selector("#calProgress")
                click("#stopCapture")
                page.wait_for_selector("#calProgress", state="hidden")
                assert page.text_content("#calSkip") == "略過此步"
                assert page.is_disabled("#calStart")
                click("[data-tool=connect]")
                click("#connectInput")
                page.wait_for_selector("#capturePanel[data-state=live]")
                click("[data-tool=calibration]")
                for i in range(1, 8):
                    step = i
                    assert f"{i + 1:02d}" in page.text_content("#stepNumber")
                    ready()
                    click("#calStart")
                    page.wait_for_function(
                        "!document.getElementById('calProgress').hidden"
                    )
                    page.wait_for_function(
                        "document.getElementById('calProgress').hidden"
                    )
                    text = page.text_content("#stepState")
                    print("Calibration step", i + 1, text, flush=True)
                    assert "已量到" in text or "已記錄" in text, text
                    click("#calStart")
                assert "09" in page.text_content("#stepNumber")
                click("#calStart")
                page.fill("#profileName", "Relay test")
                click("#calStart")
                assert page.text_content("#calStart") == "已儲存"
                saved = page.evaluate(
                    """()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('oc.face-pro.')&&k.endsWith('external')))).profiles[0]"""
                )
                assert saved["label"] == "Relay test"
                assert (
                    saved["rest"]["ranges"]["headYawMinus"] > 30
                    and saved["rest"]["ranges"]["jawOpen"] > 0.75
                )
                assert code not in page.evaluate("JSON.stringify(localStorage)")
                click("#recordMotion")
                page.wait_for_selector("#recordMotion[aria-pressed=true]")
                page.wait_for_timeout(1620)
                click("#recordMotion")
                page.wait_for_selector("#clip")
                assert "動捕" in page.text_content("#clip")
                assert page.evaluate("cameraCalls") == 0
                assert page.input_value("#wsToken") == ""
                assert not errors, errors
                print(
                    "Calibration, interruption recovery and motion recording without a local camera OK",
                    flush=True,
                )
            finally:
                done.set()
                if worker.ident is not None:
                    worker.join(timeout=3)
                page.close()
    finally:
        if proc.poll() is None:
            if sys.platform == "win32":
                proc.terminate()
            else:
                proc.send_signal(signal.SIGINT)
            try:
                proc.wait(timeout=4)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=4)
