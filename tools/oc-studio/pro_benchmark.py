"""Run the released web app with a Chromium file camera and real MediaPipe models.

Select an owned test recording containing one face via OC_TEST_VIDEO. No
physical camera, account, user profile, remote inference or generated frames.
This is a diagnostic benchmark: rates and latency are not acceptance thresholds.
"""

import json
import os
from pathlib import Path


def camera_options():
    video = Path(os.environ.get("OC_TEST_VIDEO", "")).expanduser().resolve()
    if video.suffix.lower() != ".y4m" or not video.is_file():
        raise SystemExit(
            "Set OC_TEST_VIDEO to a local .y4m file with a clearly visible face."
        )
    with video.open("rb") as src:
        if not src.read(10).startswith(b"YUV4MPEG2 "):
            raise SystemExit("Input must be a YUV4MPEG2 recording.")
    return [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
        "--use-file-for-fake-video-capture=" + str(video),
    ]


def exercise(browser, url, folder):
    page = browser.new_page(viewport={"width": 1280, "height": 800}, locale="zh-TW")
    page.set_default_timeout(110000)
    errors, requests = [], []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("request", lambda r: requests.append((r.method, r.url)))
    page.add_init_script("""{
        const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
        window.receivedStream = null
        navigator.mediaDevices.getUserMedia = async constraints => {
          if (constraints.audio !== false) throw Error('Unexpected microphone request')
          return window.receivedStream = await original(constraints)
        }
    }""")

    def click(key):
        page.eval_on_selector("#" + key, "el=>el.click()")

    try:
        page.goto(url + "#face-pro-vrm", wait_until="networkidle")
        page.wait_for_selector("#startCapture")
        assert page.evaluate("receivedStream===null")
        if os.environ.get("OC_TEST_GPU") == "1":
            page.select_option("#proCompute", "GPU")
        if os.environ.get("OC_TEST_FAST") == "1":
            page.select_option("#proRender", "fast")
            click("showDetail")
        click("startCapture")
        page.wait_for_function(
            """() => ['live','error'].includes(document.querySelector('#capturePanel').dataset.state)"""
        )
        assert page.get_attribute("#capturePanel", "data-state") == "live", (
            page.inner_text("#captureMessage")
        )
        page.wait_for_function("""()=>document.querySelector('#landmarkCount').textContent==='478' &&
             document.querySelector('#blendCount').textContent==='52'""")
        assert page.evaluate("receivedStream.getAudioTracks().length===0")
        # Exclude initial compilation and the first tracking frame.
        page.wait_for_function(
            "()=>document.querySelector('#faceDelay').textContent.includes('ms')"
        )
        page.wait_for_timeout(2200)
        click("measureAgain")
        duration = max(10, min(30, int(os.environ.get("OC_TEST_SECONDS", "18"))))
        page.wait_for_timeout(duration * 1000)
        with page.expect_download() as event:
            click("reportSpeed")
        path = folder / "performance.json"
        event.value.save_as(path)
        report = json.loads(path.read_bytes())
        print(json.dumps(report, ensure_ascii=False, indent=2), flush=True)
        click("stopCapture")
        assert page.evaluate(
            "receivedStream.getTracks().every(t=>t.readyState==='ended')"
        )
        assert page.evaluate("document.querySelector('#cameraInput').srcObject===null")
        assert report["renderFps"] > 0 and report["renders"] >= 2
        assert report["faceDispatchToRenderMs"]["count"] >= 2
        face = next(c for c in report["channels"] if c["kind"] in ("face", "main"))
        assert face["results"] >= 2 and face["inferenceMs"]["count"] > 0
        assert all(m == "GET" for m, _ in requests), "No camera upload permitted"
        assert any("/face_landmarker.task" in uri for _, uri in requests)
        assert not errors, errors
        dest = os.environ.get("OC_TEST_REPORT")
        if dest:
            Path(dest).write_text(
                json.dumps(report, ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8",
            )
        print(
            "Real landmarks, expression coefficients, timings and track shutdown OK",
            flush=True,
        )
    finally:
        page.close()
