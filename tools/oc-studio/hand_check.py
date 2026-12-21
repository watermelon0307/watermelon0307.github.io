"""End-to-end hand and combined camera checks with real on-device models."""

import base64
import json
import math
import os
from pathlib import Path
from urllib.parse import urlsplit

# Only the input device is replaced. Both graphs process an actual video
# stream; no landmarks or confidence scores are inserted by the tests.
CAMERA = """
{
  const canvas = document.createElement("canvas")
  canvas.width = 960
  canvas.height = 540
  const ctx = canvas.getContext("2d")
  const sources = {}
  function draw() {
    ctx.fillStyle = '#eee'
    ctx.fillRect(0,0,960,540)
    for (const i of [1,0,2]) {
      const key = testHands.frame[i]
      if (!key) continue
      const img = sources[key.replace('-','')]
      const scale = Math.min(540/img.height,320/img.width)
      ctx.save()
      ctx.translate((i+.5)*320,270)
      if (i===1) {
        ctx.scale(1.86,1.86)
        ctx.translate(0,95)
      } else ctx.translate(i===0?-6:6,45)
      if (key.startsWith('-')) ctx.scale(-1,1)
      ctx.drawImage(img,-img.width*scale/2,-img.height*scale/2,img.width*scale,img.height*scale)
      ctx.restore()
    }
  }
  window.testHands = {
    frame: [], tracks: [], calls: [],
    async load(lib) {
      for (const [key,data] of Object.entries(lib)) {
        const image = new Image()
        image.src = data
        await image.decode()
        sources[key] = image
      }
    },
    set(list) {this.frame = list; draw()},
    stopped() {return this.tracks.every(t=>t.readyState==='ended')},
    async get(rules) {
      this.calls.push(rules)
      const stream = canvas.captureStream(16)
      this.tracks.push(...stream.getVideoTracks())
      draw()
      return stream
    }
  }
  Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:v=>testHands.get(v)}})
  setInterval(()=>{if (!testHands.stopped()) draw()},62)
}
"""


def verify_export(path):
    data = path.read_bytes()
    doc = json.loads(data[20 : 20 + int.from_bytes(data[12:16], "little")])
    nodes = {node["name"]: node for node in doc["nodes"]}

    def angle(name):
        w = nodes[name].get("rotation", [0, 0, 0, 1])[3]
        return 2 * math.degrees(math.acos(min(1, abs(w))))

    assert not doc.get("images") and not doc.get("cameras")
    assert angle("rightIndexIntermediate") < 45
    assert angle("rightRingIntermediate") > 50
    assert angle("leftIndexIntermediate") > 50
    assert angle("leftHand") > 2
    assert any(
        "mouthSmile" in mesh.get("extras", {}).get("targetNames", [])
        and mesh["weights"][mesh["extras"]["targetNames"].index("mouthSmile")] > 0.65
        for mesh in doc["meshes"]
    )


def exercise(browser, base_url, folder):
    page = browser.new_page(viewport={"width": 1180, "height": 790})
    page.set_default_timeout(90_000)
    errors, calls = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: calls.append((r.method, r.url)))
    page.add_init_script(CAMERA)
    studio = base_url.rstrip("/") + "/oc-studio/"
    page.goto(studio + "#hands-demo", wait_until="networkidle")
    page.wait_for_selector("#startCapture")
    assert page.get_attribute("#capturePanel", "data-mode") == "both"
    assert not page.evaluate("testHands.calls.length")
    assert not any("face-engine" in url or "/vendor/face/" in url for _, url in calls)

    def frame(*views):
        page.evaluate("views=>testHands.set(views)", list(views))

    def gestures(right, left):
        page.wait_for_function(
            """v=>document.querySelector('#handRight b').textContent===v[0] &&
            document.querySelector('#handLeft b').textContent===v[1]""",
            arg=[right, left],
        )

    def stopped():
        assert page.evaluate("testHands.stopped()")
        assert page.evaluate("!document.querySelector('#cameraInput').srcObject")

    def state(name):
        page.wait_for_selector(f"#capturePanel[data-state='{name}']")

    def begin():
        page.click("#startCapture")
        page.wait_for_selector(
            "#capturePanel:is([data-state=seeking],[data-state=live],[data-state=error])"
        )
        assert page.get_attribute("#capturePanel", "data-state") != "error", (
            page.inner_text("#captureMessage")
        )

    def joint(name):
        page.select_option("#joint", label=name)
        return max(abs(float(page.input_value("#joint" + str(i)))) for i in range(3))

    sample_dir = os.getenv("OC_TEST_HANDS")
    if sample_dir:
        lib = {}
        for key in ("portrait", "victory", "fist", "thumb_up", "pointing_up"):
            raw = (Path(sample_dir) / (key + ".jpg")).read_bytes()
            lib[key] = "data:image/jpeg;base64," + base64.b64encode(raw).decode()
        page.evaluate("lib=>testHands.load(lib)", lib)
    page.click("[data-mode='hands']:is(button)")
    begin_index = len(calls)
    begin()
    state("seeking")
    assert not page.is_visible("#calibrate")
    assert page.is_disabled("#freezeFace")
    assert not page.locator("#cameraMonitor.showVideo").count()
    assert any("/hand_landmarker.task" in url for _, url in calls[begin_index:])
    assert not any("/face_landmarker.task" in url for _, url in calls[begin_index:])
    print("Hand-only mode loaded only its own model and waits for a hand")
    if sample_dir:
        frame("pointing_up", "", "-thumb_up")
        gestures("讚", "指向")
        page.click("#captureMirror")
        gestures("指向", "讚")
        page.click("#captureMirror")
        gestures("讚", "指向")
        frame("", "", "-thumb_up")
        gestures("讚", "未入鏡")
        assert page.is_enabled("#freezeFace")
        frame()
        state("seeking")
        assert page.is_disabled("#freezeFace")
        print("Two independent hands, mirror reversal and loss verified")
    page.click("#stopCapture")
    stopped()
    page.click("button[data-mode='both']")
    if sample_dir:
        frame("fist", "portrait", "-victory")
    begin()
    if sample_dir:
        gestures("比 V", "握拳")
        page.wait_for_function(
            "parseInt(document.querySelectorAll('#signalMeters span')[2].textContent)>65"
        )
        page.click("#freezeFace")
        stopped()
        assert joint("leftIndexIntermediate") > 50
        assert joint("rightIndexIntermediate") < 45
        page.click("#export")
        page.select_option("#output", value="GLB")
        with page.expect_download() as output:
            page.click("#download")
        path = folder / "frozen.glb"
        output.value.save_as(path)
        verify_export(path)
        print("Smile, wrist and finger rotations verified in the exported GLB")
        page.click("#faceCapture")
        page.click("#handMapping summary")
        page.select_option("#handSlot", value="leftThumbDistal")
        page.select_option("#handBone", value="-1")
        page.click("#closeCapture")
        page.click("#save")
        page.click("#saveNow")
        page.wait_for_selector("dialog", state="hidden")
        assert not [
            (m, u)
            for m, u in calls[begin_index:]
            if (m != "GET" or urlsplit(u).netloc != urlsplit(base_url).netloc)
            and not u.startswith(("data:", "blob:"))
        ]
        assert page.evaluate(
            "testHands.calls.length===2 && testHands.calls.every(c=>c.video && c.audio===false)"
        )
        page.goto(studio, wait_until="networkidle")
        page.reload(wait_until="networkidle")
        page.click("#assets")
        page.click("[data-open]")
        page.wait_for_selector("#surface canvas")
        assert joint("leftIndexIntermediate") > 50
        page.click("#faceCapture")
        page.click("#handMapping summary")
        page.select_option("#handSlot", value="leftThumbDistal")
        assert page.input_value("#handBone") == "-1"
        print("Local version retained finger pose and custom hand mapping")
        page.click("#closeCapture")
        page.set_input_files("#modelFile", folder / "fixture.vrm")
        page.wait_for_function("document.getElementById('tag').textContent==='VRM'")
        page.click("#faceCapture")
        assert page.get_attribute("#capturePanel", "data-mode") == "both"
        page.evaluate("lib=>testHands.load(lib)", lib)
        frame("fist", "portrait", "-victory")
        begin()
        gestures("比 V", "握拳")
        page.click("#freezeFace")
        stopped()
        assert joint("leftIndexIntermediate") > 50
        assert joint("rightIndexIntermediate") < 45
        print("VRM normalized hand and finger bones verified")
    else:
        page.evaluate("window.dispatchEvent(new Event('pagehide'))")
        stopped()
    # An unrecognized skeleton must remain unusable until explicitly bound.
    # On phones, binding the first joint must not hide the remaining settings.
    page.set_viewport_size({"width": 375, "height": 667})
    page.goto(studio + "?check=manual#hands", wait_until="networkidle")
    page.wait_for_selector("#captureImport")
    page.set_input_files("#modelFile", folder / "fixture.glb")
    page.wait_for_selector("#handMapping summary")
    assert page.is_disabled("#startCapture")
    assert not page.is_visible("#motionModes")
    page.click("#handMapping summary")
    page.select_option("#handSlot", value="rightHand")
    page.select_option("#handBone", value="0")
    assert page.is_visible("#handSlot")
    assert page.is_enabled("#startCapture")
    assert page.get_attribute("#capturePanel", "data-mode") == "hands"
    page.select_option("#handSlot", value="rightIndexProximal")
    page.select_option("#handBone", value="1")
    page.click("#captureSwitch")
    assert page.is_enabled("button[data-mode='hands']")
    assert page.is_disabled("button[data-mode='both']")
    assert page.is_disabled("button[data-mode='face']")
    assert "右手 手腕與 1 指" in page.inner_text("#captureSupport")
    page.click("#captureSwitch")
    page.click("#clearHands")
    assert page.is_disabled("#startCapture")
    assert not page.evaluate("testHands.calls.length")
    print("Manual hand binding on mobile and unsupported model states verified")
    assert not errors, errors
    page.close()
