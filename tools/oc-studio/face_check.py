"""Exercise real MediaPipe and model bindings with an isolated canvas stream, never a webcam."""

import base64
import json
import os
from pathlib import Path
from urllib.parse import urlsplit

# Only the browser test harness installs this fake camera. The recognition worker,
# WASM, weights, model loader, animation controls and storage all run unmodified.
CAMERA = """
{
  const source = document.createElement('canvas')
  source.width=480; source.height=600
  const context=source.getContext('2d')
  const photo=new Image()
  let show=false
  function draw() {
    if (show) context.drawImage(photo,0,0,480,600)
    else context.fillRect(0,0,480,600)
  }
  window.testCamera={
    calls:[],tracks:[],mode:'deny',
    async load(data){photo.src=data;await photo.decode()},
    face(view){show=view; draw()},
    stopped(){return this.tracks.every(t=>t.readyState==='ended')},
    async open(rules) {
      this.calls.push(rules)
      if (this.mode==='deny') throw new DOMException('Denied','NotAllowedError')
      if (this.mode==='pending') await new Promise(resolve=>{this.allow=resolve})
      const stream=source.captureStream(15)
      this.tracks.push(...stream.getVideoTracks())
      draw()
      return stream
    }
  }
  setInterval(()=>{if(!testCamera.stopped())draw()},66)
  Object.defineProperty(navigator,'mediaDevices',{value:{
    getUserMedia:rules=>testCamera.open(rules),
  }})
}
"""


def run_camera_check(page, url, folder, portrait=None):
    errors, calls = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda req: calls.append((req.method, req.url)))
    page.set_default_timeout(90000)
    page.add_init_script(CAMERA)
    page.goto(url.rstrip("/") + "/oc-studio/#capture-demo", wait_until="networkidle")
    page.wait_for_selector("#startCapture")
    assert page.inner_text("#name") == "星芋"
    assert "8 個" in page.inner_text("#captureSupport")
    assert not page.evaluate("testCamera.calls.length")
    print("Loaded the 3D sample without permission or face downloads")

    def state(name):
        page.wait_for_selector(f'#capturePanel[data-state="{name}"]')

    def stopped():
        page.wait_for_function(
            "testCamera.stopped() && !document.querySelector('#cameraInput').srcObject"
        )

    def set_mode(mode):
        page.evaluate("m => { testCamera.mode=m }", mode)

    def start():
        page.click("#startCapture")

    start()
    state("error")
    assert "權限" in page.inner_text("#captureMessage")
    stopped()
    set_mode("pending")
    start()
    state("asking")
    page.click("#stopCapture")
    page.evaluate("testCamera.allow()")
    page.wait_for_function("testCamera.tracks.length===1")
    stopped()
    assert not any("face-engine" in u or "/vendor/face/" in u for _, u in calls)
    print("Denied and late permissions handled, no camera left open")
    if portrait:
        picture = base64.b64encode(Path(portrait).read_bytes()).decode()
        page.evaluate(
            "data=>testCamera.load(data)", "data:image/jpeg;base64," + picture
        )
    set_mode("stream")
    first = len(calls)
    start()
    state("seeking")
    assert page.is_disabled("#freezeFace")
    assert page.is_disabled("#calibrate")
    assert page.get_attribute("#showCamera", "aria-pressed") == "false"
    assert page.evaluate("testCamera.calls.every(c=>c.video && c.audio===false)")
    page.wait_for_function("testCamera.tracks.at(-1).readyState==='live'")
    print("Empty camera cannot freeze a pose")
    if portrait:
        page.evaluate("testCamera.face(true)")
        state("live")
        page.wait_for_function(
            """Number.parseInt(document.querySelectorAll('#signalMeters span')[2].textContent)>65"""
        )
        page.click("#calibrate")
        page.wait_for_function(
            """Number.parseInt(document.querySelectorAll('#signalMeters span')[2].textContent)<20"""
        )
        page.evaluate("testCamera.face(false)")
        state("seeking")
        assert page.is_disabled("#freezeFace")
        page.wait_for_timeout(900)
        page.evaluate("testCamera.face(true)")
        state("live")
        print("Detected a smile, calibrated and reacquired tracking")
    page.click("#stopCapture")
    stopped()
    # A new session must not retain the previous baseline.
    start()
    if portrait:
        state("live")
        page.click("#freezeFace")
        stopped()
        assert int(page.input_value("#morph5")) > 65
        page.click("#export")
        page.select_option("#output", value="GLB")
        with page.expect_download() as download:
            page.click("#download")
        path = folder / "expression.glb"
        download.value.save_as(path)
        data = path.read_bytes()
        doc = json.loads(data[20 : 20 + int.from_bytes(data[12:16], "little")])
        # The demo's skinned meshes must stay at the scene root after export.
        scene = doc["scenes"][doc.get("scene", 0)]
        skins = {i for i, node in enumerate(doc["nodes"]) if "skin" in node}
        assert scene["name"] == "StarTaro" and skins and skins.issubset(scene["nodes"])
        assert any(
            "mouthSmile" in m.get("extras", {}).get("targetNames", [])
            and m["weights"][m["extras"]["targetNames"].index("mouthSmile")] > 0.65
            for m in doc["meshes"]
        )
        print("An actual captured expression was frozen and exported")
        page.click("#faceCapture")
        start()
    page.wait_for_function("testCamera.tracks.at(-1).readyState==='live'")
    page.evaluate("window.dispatchEvent(new Event('pagehide'))")
    stopped()
    assert page.is_visible("#startCapture")
    assert not [
        (m, u)
        for m, u in calls[first:]
        if (m != "GET" or urlsplit(u).netloc != urlsplit(url).netloc)
        and not u.startswith(("data:", "blob:"))
    ]
    print("No cross-origin recognition requests, writes or residual camera tracks")
    page.click("#closeCapture")
    page.set_input_files("#modelFile", folder / "fixture.glb")
    page.wait_for_function("document.getElementById('name').textContent==='fixture'")
    page.click("#faceCapture")
    assert page.is_disabled("#startCapture")
    page.select_option("#faceSource", value="smile")
    assert page.is_enabled("#startCapture")
    page.click("#closeCapture")
    page.click("#save")
    page.click("#saveNow")
    page.wait_for_selector("dialog", state="hidden")
    page.click("#assets")
    page.click("[data-open]")
    page.wait_for_selector("dialog", state="hidden")
    page.wait_for_selector("#surface canvas")
    page.click("#faceCapture")
    assert page.input_value("#faceSource") == "smile"
    assert page.is_enabled("#startCapture")
    print("Custom mapping retained in a local asset")
    assert not errors, errors


def exercise(browser, url, folder):
    page = browser.new_page(viewport={"width": 1152, "height": 780})
    run_camera_check(page, url, folder, os.getenv("OC_TEST_PORTRAIT"))
    page.close()
