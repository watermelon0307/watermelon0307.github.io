"""Exercise the studio with its own VRM, without requesting a physical camera.
Camera checks use a separate, explicitly provided, test input only.
"""

import json
import math
import os
import struct
import wave
import zipfile
from pathlib import Path


def exercise(browser, url, folder):
    # These synthetic tones test playback and cue timing only, never face detection.
    with wave.open(str(folder / "tone.wav"), "wb") as out:
        out.setparams((1, 2, 16000, 0, "NONE", "not compressed"))
        out.writeframes(
            b"".join(
                struct.pack("<h", int(8000 * math.sin(2 * math.pi * 440 * n / 16000)))
                for n in range(128000)
            )
        )
    p = browser.new_page(viewport={"width": 1396, "height": 865}, locale="zh-TW")
    p.set_default_timeout(90000)
    errors = []
    requests = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("request", lambda r: requests.append((r.method, r.url)))
    p.add_init_script(
        """window.cameraCalls=0;navigator.mediaDevices.getUserMedia=async()=>{cameraCalls++;throw new DOMException('denied','NotAllowedError')}"""
    )

    def visit(name):
        p.click("[data-tool=" + name + "]")
        p.wait_for_selector("[data-screen=" + name + "]")

    def change(key, value):
        p.eval_on_selector(
            "#" + key,
            "(e,n)=>{e.value=n;e.dispatchEvent(new Event('input',{bubbles:true}))}",
            value,
        )

    def download(key, name):
        with p.expect_download() as event:
            p.click("#" + key)
        event.value.save_as(folder / name)
        return folder / name

    def screenshot(name):
        if os.getenv("OC_TEST_SCREENSHOTS"):
            p.screenshot(path=folder / (name + ".png"))

    try:
        model = Path(__file__).resolve().parents[2] / "oc-studio/art/star-taro.vrm"
        with zipfile.ZipFile(folder / "many.zip", "w") as archive:
            archive.writestr("a.vrm", bytes(40))
            archive.writestr("b.vrm", bytes(40))
        with zipfile.ZipFile(folder / "角色.zip", "w", zipfile.ZIP_DEFLATED) as archive:
            archive.write(model, "模型/我的角色.VRM")
            archive.writestr("__MACOSX/._我的角色.VRM", bytes(40))

        p.goto(url + "#vrm", wait_until="networkidle")
        for button, name in (("#singleImport", "many.zip"), ("#retryModel", "角色.zip")):
            with p.expect_file_chooser() as event:
                p.click(button)
            chooser = event.value
            assert not chooser.is_multiple()
            assert chooser.element.get_attribute("accept") is None
            chooser.set_files(folder / name)
            if name == "many.zip":
                p.wait_for_selector("#retryModel")
                assert "多個 VRM" in p.inner_text("dialog[open]")
        p.wait_for_function("document.getElementById('tag').textContent==='VRM'")
        assert p.locator("#joint option").count() == 49
        assert p.evaluate("cameraCalls") == 0
        print("Single VRM ZIP, ambiguous ZIP rejection and unfiltered retry OK", flush=True)

        p.goto(url + "#face-pro", wait_until="networkidle")
        p.reload(wait_until="networkidle")
        assert p.locator("#modelFile").get_attribute("accept") is None
        with p.expect_file_chooser() as event:
            p.click("#chooseLocal")
        chooser = event.value
        assert chooser.is_multiple()
        chooser.set_files(
            {
                "name": "我的角色.VRM",
                "mimeType": "application/octet-stream",
                "buffer": model.read_bytes(),
            }
        )
        p.wait_for_selector("#startCapture")
        assert "52 個表情" in p.text_content("#captureSupport")
        assert p.inner_text("#tag") == "VRM"
        assert p.evaluate("cameraCalls") == 0
        visit("model")
        assert "VRM 1.0" in p.text_content("#modelSummary")
        assert p.locator("#bindingReport [data-bound=true]").count() >= 13
        assert "49 關節" in p.text_content("#modelCaps")
        screenshot("pro-model")
        print("VRM bindings", p.text_content("#modelCaps"), flush=True)
        visit("physics")
        assert not p.is_disabled("#secondaryPhysics")
        p.click("#secondaryPhysics")
        assert not p.is_checked("#secondaryPhysics")
        p.click("#secondaryPhysics")
        change("opt-breath", 0)
        visit("camera")
        p.locator("#simulate").locator("..").locator("summary").click()
        p.click("#simulate")
        change("sim-headYaw", 27)
        change("sim-headX", 5)
        change("sim-eyeBlinkLeft", 0)
        change("sim-mouthSmileRight", 90)
        change("sim-jawOpen", 40)
        visit("map")
        p.select_option("#tuneKey", "headYaw")
        assert "27°" in p.text_content("#inputNow"), p.text_content("#inputNow")
        p.click("#invertSignal")
        assert "-27°" in p.text_content("#outputNow")
        p.fill("#ruleTo", "30")
        p.locator("#ruleTo").press("Tab")
        p.click("#defaultRule")
        p.select_option("#tuneKey", "jawOpen")
        assert "40%" in p.text_content("#inputNow"), p.text_content("#inputNow")
        change("rule-sensitivity", 150)
        assert "60%" in p.text_content("#outputNow"), p.text_content("#outputNow")
        change("rule-curve", 2)
        assert "36%" in p.text_content("#outputNow")
        assert p.input_value("#scopeKey") == "jawOpen"
        screenshot("pro-map")
        p.select_option("#mappingInput", "off")
        assert "51 個表情" in p.text_content("#captureSupport")
        p.click("#resetBinds")
        assert "52 個表情" in p.text_content("#captureSupport")
        print("Manual preview and per-channel mapping OK", flush=True)
        visit("expressions")
        p.select_option("#triggerShape", label="happy")
        p.click("#addHotkey")
        p.locator("#addHotkey").focus()
        p.keyboard.press("1")
        assert (
            p.locator("#quickShapes .shortcut").get_attribute("aria-pressed") == "true"
        )
        p.keyboard.press("1")
        assert (
            p.locator("#quickShapes .shortcut").get_attribute("aria-pressed") == "false"
        )
        p.click("#vowelKeys button:first-child")
        assert (
            p.get_attribute("#vowelKeys button:first-child", "aria-pressed") == "true"
        )
        p.click("#releaseShapes")
        p.set_input_files("#voiceFile", folder / "tone.wav")
        p.wait_for_selector("#voiceTimeline")
        p.click("#voicePlay")
        p.wait_for_function("document.getElementById('voiceAudio').currentTime>0.1")
        p.click("#voicePlay")
        assert p.eval_on_selector("#voiceAudio", "el=>el.paused")
        p.set_input_files(
            "#cueFile",
            {
                "name": "visemes.json",
                "mimeType": "application/json",
                "buffer": b'[{"start":0,"end":6,"vowel":"A","weight":0.3}]',
            },
        )
        p.wait_for_function(
            "document.getElementById('voiceName').textContent.includes('1 個對齊口型')"
        )
        p.select_option("#voicePriority", "mix")
        p.click("#voicePlay")
        p.wait_for_function("!document.getElementById('voiceAudio').paused")
        p.click("#voiceClear")
        assert not p.is_visible("#voiceTimeline")
        print("Expression hotkeys, independent mouth and audio cues OK", flush=True)
        visit("calibration")
        p.fill("#profileName", "試用者 1")
        p.click("#saveProfile")
        profile = download("saveProfileFile", "sample.json")
        data = json.loads(profile.read_text())
        assert data["device"] == "" and data["label"] == "試用者 1"
        assert data["rules"]["jawOpen"]["curve"] == 2
        assert len(data["hotkeys"]) == 1
        p.click("#addProfile")
        assert p.locator("#profileList option").count() == 2
        assert not p.is_visible("#simulation")
        p.set_input_files("#profileFile", profile)
        p.wait_for_function("document.getElementById('profileList').length===3")
        p.click("#dropProfile")
        p.click("#dropProfile")
        assert p.locator("#profileList option").count() == 2
        assert p.input_value("#profileName") == "試用者 1"
        visit("camera")
        p.select_option("#cameraDevice", "environment")
        assert p.input_value("#profileName") != "試用者 1"
        p.select_option("#cameraDevice", "default")
        assert p.input_value("#profileName") == "試用者 1"
        print("Profile import, export and per-source persistence OK", flush=True)
        p.click("#undock")
        old = p.locator("#proDock").bounding_box()
        grip = p.locator("#dockGrip").bounding_box()
        x = grip["x"] + 16
        y = grip["y"] + 9
        p.mouse.move(x, y)
        p.mouse.down()
        p.mouse.move(x - 100, y + 39, steps=3)
        p.mouse.up()
        assert p.locator("#proDock").bounding_box()["x"] < old["x"] - 79
        p.click("#undock")
        p.focus("#dockSizer")
        old = p.locator("#proDock").bounding_box()
        p.keyboard.press("ArrowLeft")
        assert p.locator("#proDock").bounding_box()["width"] > old["width"]
        visit("output")
        path = download("transparentShot", "alpha.png")
        assert path.read_bytes()[:8] == b"\x89PNG\r\n\x1a\n"
        p.select_option("#stageOutput", "green")
        p.click("#broadcast")
        assert (
            p.eval_on_selector("#viewport", "e=>getComputedStyle(e).backgroundColor")
            == "rgb(0, 255, 0)"
        )
        assert not p.is_visible("#capturePanel")
        screenshot("pro-output")
        p.keyboard.press("Escape")
        p.wait_for_selector("#proTools")
        assert not p.is_visible("#exitBroadcast")
        visit("camera")
        p.locator("details:has(#measureAgain)>summary").click()
        p.click("#measureAgain")
        p.click("#showDetail")
        assert not p.is_visible("#detailPanel")
        p.click("#showDetail")
        log = json.loads(download("reportSpeed", "speed.json").read_text())
        assert log["channels"] == [] and log["faceDispatchToRenderMs"] is None
        assert "device" not in log and "landmarks" not in log
        print("Movable and resizable panel, output colours and PNG OK", flush=True)
        assert p.evaluate("cameraCalls") == 0
        p.click("#startCapture")
        p.wait_for_selector("#capturePanel[data-state=error]")
        assert "權限" in p.text_content("#captureMessage")
        assert p.evaluate("cameraCalls") == 1
        visit("motion")
        assert p.is_disabled("#proSaveMotion")
        p.select_option("#armPose", "wave")
        p.click("#insertGesture")
        assert p.input_value("#labClip") == "0"
        path = download("proSaveMotion", "wave.vrma")
        raw = path.read_bytes()
        doc = json.loads(raw[20 : 20 + int.from_bytes(raw[12:16], "little")])
        assert doc["extensions"]["VRMC_vrm_animation"]["specVersion"] == "1.0"
        assert "meshes" not in doc and "images" not in doc
        with p.expect_file_chooser() as event:
            p.click("#proLoadMotion")
        assert event.value.element.get_attribute("accept") is None
        event.value.set_files(
            {"name": "動作.VRMA", "mimeType": "application/octet-stream", "buffer": raw}
        )
        p.wait_for_function("document.getElementById('labClip').value==='1'")
        p.click("#gotoTracks")
        p.wait_for_selector("#editSaveMotion")
        assert p.input_value("#clip") == "1"
        p.wait_for_function("Number(document.getElementById('time').value)>0")
        p.click("#play")
        p.click("#save")
        p.click("#saveNow")
        p.wait_for_selector("dialog", state="hidden")
        p.goto(url + "#vrm")
        p.reload()
        p.click("#assets")
        p.click("[data-open]")
        p.wait_for_selector("#editSaveMotion")
        assert p.locator("#clip option").count() == 3
        assert p.input_value("#clip") == "1"
        p.click("#removeTake")
        p.click("#confirmRemoveTake")
        assert p.locator("#clip option").count() == 2
        assert p.is_disabled("#editSaveMotion")
        print("VRMA export, import, playback, local version and removal OK", flush=True)
        p.goto(url + "#face-pro-vrm")
        p.reload()
        p.wait_for_selector("#startCapture")
        assert p.evaluate("cameraCalls") == 0
        assert p.input_value("#profileName") == "試用者 1"
        visit("map")
        p.select_option("#tuneKey", "jawOpen")
        assert float(p.input_value("#rule-curve")) == 2
        p.click("#theme")
        for w, h in [(1180, 812), (820, 1180), (390, 844), (320, 568), (640, 360)]:
            p.set_viewport_size({"width": w, "height": h})
            p.wait_for_timeout(220)
            if not p.is_visible("#proDock"):
                p.click("#dockSwitch")
            if w <= 1100:
                p.select_option("#screenChoice", "map")
            assert p.is_visible("#tuneKey")
            assert p.eval_on_selector("#proDock", "e=>e.clientWidth>=e.scrollWidth-1")
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
            screenshot(f"pro-light-{w}")
        assert not [v for m, v in requests if m != "GET" or "/vendor/face/" in v]
        assert not errors, errors
        print("Permission denial, reload, light mode and compact dock OK", flush=True)
    except Exception:
        print("Page errors", errors, flush=True)
        screenshot("pro-problem")
        raise
    finally:
        p.close()
