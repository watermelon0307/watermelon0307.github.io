"""Reproducible headless browser check. Requires npm ci and Playwright Chromium."""

import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

from assets import validate_glb

HERE = Path(__file__).resolve().parent


def check_mtoon(page, folder):
    # The old importer silently skipped arrays and rejected these two rigs.
    for name, version in (("outlined0", "0.x"), ("outlined1", "1.0")):
        with page.expect_file_chooser() as picker:
            page.click("#singleImport")
        picker.value.set_files(folder / (name + ".vrm"))
        page.wait_for_function(
            "name=>document.querySelector('dialog[open]') || document.getElementById('name').textContent===name",
            arg=name,
        )
        assert not page.is_visible("dialog"), page.inner_text("dialog")
        assert f"VRM {version} · 1 個部件含 MToon" in page.inner_text("#metadata")
        assert page.locator("#part option").count() == 1
        assert page.locator("#morphs input").count() == 2
    for mode in (2, 3, 1):
        page.click(f"#shading button:nth-child({mode})")
    page.eval_on_selector(
        "#tint", "el=>{el.value='#6930af';el.dispatchEvent(new Event('input'))}"
    )
    page.uncheck("#visible")
    page.click("#save")
    page.fill("#version", "MToon edits")
    page.click("#saveNow")
    page.wait_for_selector("dialog", state="hidden")
    page.reload()
    page.click("#assets")
    page.locator("[data-open]").first.click()
    page.wait_for_function("document.getElementById('name').textContent==='MToon edits'")
    assert page.input_value("#tint") == "#6930af"
    assert not page.is_checked("#visible")
    page.check("#visible")
    page.click("#export")
    page.select_option("#output", "original")
    with page.expect_download() as result:
        page.click("#download")
    result.value.save_as(folder / "original.vrm")
    assert (folder / "original.vrm").read_bytes() == (folder / "outlined1.vrm").read_bytes()
    print("VRM 0.x/1.0 MToon imports, saved edits and original bytes OK", flush=True)


def exercise(browser, url, folder):
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.set_default_timeout(90_000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url)
    page.wait_for_selector("#angles button")
    assert page.inner_text("#total") == "12,800"
    page.wait_for_function(
        "!document.getElementById('service').textContent.includes('檢查服務中')"
    )
    assert "未設定" in page.inner_text("#service")
    assert page.locator("#angles img").count() == 3
    page.click("#angles button:nth-child(3)")
    assert "back" in page.get_attribute("#figure", "src")
    page.click("#fit")
    page.keyboard.press("c")
    assert page.inner_text("#zoomValue") == "310%"
    page.click("#zoomValue")
    assert page.inner_text("#zoomValue") == "100%"
    for index in (2, 3, 4, 1):
        button = f"#scenes button:nth-child({index})"
        page.click(button)
        assert page.get_attribute(button, "aria-pressed") == "true"
    page.click("#swatches button:nth-child(3)")
    assert page.inner_text("#scenes button.active") == "攝影棚"
    page.click("#resetScene")
    page.click("#snapshot")
    alpha = "el=>el.getContext('2d').getImageData(0,0,1,1).data[3]"
    assert page.eval_on_selector("#preview", alpha) == 255
    page.click("#photoStyle button:nth-child(2)")
    assert page.eval_on_selector("#preview", alpha) == 0
    page.click("#close")
    page.click("#theme")
    assert page.locator("html.light").count()
    page.click("#theme")
    page.click("#sample")
    page.wait_for_selector(".remove")
    assert page.is_disabled("#orbit")
    assert page.get_attribute("#hand", "aria-pressed") == "true"
    page.click(".remove")
    assert not page.is_disabled("#orbit")
    # Firefox may keep an earlier checkbox as the paste target.
    page.focus("#showStage")
    page.focus("#resetScene")
    page.evaluate(
        """async () => {
          const image = await (await fetch('art/front.webp')).blob()
          const file = new File([image], 'pasted.webp', {type:'image/webp'})
          const event = new Event('paste', {bubbles:true, cancelable:true})
          Object.defineProperty(event, 'clipboardData', {value:{files:[file]}})
          document.querySelector('#showStage').dispatchEvent(event)
        }"""
    )
    page.wait_for_function("document.querySelector('#name').textContent === 'pasted'")
    page.click(".remove")
    page.click("#next")
    assert "side" in page.get_attribute("#figure", "src")
    page.click("#tiers button:nth-child(3)")
    assert page.is_checked('[data-key="rig"]')
    assert page.is_disabled('[data-key="rig"]')
    assert page.inner_text("#total") == "24,800"
    page.click("#resetConfig")
    page.click("#modes button:nth-child(2)")
    page.click("#sample")
    page.wait_for_selector(".remove")
    assert page.locator(".slot img").count() == 3
    page.click("#generate")
    page.wait_for_selector("#recheck")
    assert not page.locator("#confirm").count()
    page.click("#close")
    page.click("#editTab")
    page.set_input_files("#modelFile", folder / "fixture.glb")
    page.wait_for_selector("#surface canvas")
    assert page.locator("#modelSections button:visible").count() == 5
    page.click("[data-section=skeleton]")
    assert page.locator("#joint").evaluate(
        "el=>el.getBoundingClientRect().top < document.querySelector('#editActions').getBoundingClientRect().top"
    )
    page.click("#angles button:nth-child(4)")
    assert page.inner_text("#angles button.active") == "右側"
    page.click("#zoomIn")
    page.wait_for_function("document.querySelector('#zoomValue').textContent==='120%'")
    page.click("#fit")
    assert page.locator("#joint option").count() == 2
    page.select_option("#joint", "1")
    page.eval_on_selector(
        "#joint2", "el=>{el.value=45;el.dispatchEvent(new Event('input'))}"
    )
    page.eval_on_selector(
        "#morph0", "el=>{el.value=80;el.dispatchEvent(new Event('input'))}"
    )
    page.select_option("#clip", "0")
    page.click("#play")
    page.wait_for_function("Number(document.getElementById('time').value)>0")
    page.click("#play")
    page.click("#shading button:nth-child(2)")
    page.click("#outline")
    page.eval_on_selector(
        "#tint", "el=>{el.value='#ff2222';el.dispatchEvent(new Event('input'))}"
    )
    page.click("#save")
    page.click("#saveNow")
    page.wait_for_selector("dialog", state="hidden")
    page.reload()
    page.click("#assets")
    page.click("[data-open]")
    page.wait_for_selector("#surface canvas")
    assert page.input_value("#tint") == "#ff2222"
    assert page.input_value("#morph0") == "80"
    for fmt in ("GLB", "GLTF", "OBJ"):
        page.click("#export")
        page.select_option("#output", value=fmt)
        with page.expect_download() as result:
            page.click("#download")
        path = folder / ("edited." + fmt.lower())
        result.value.save_as(path)
        assert path.stat().st_size > 500
    assert validate_glb(folder / "edited.glb", {"options": ["rig"]})["skinned"]
    gltf = json.loads((folder / "edited.gltf").read_text())
    original = (folder / "fixture.glb").read_bytes()
    source = json.loads(original[20 : 20 + int.from_bytes(original[12:16], "little")])
    assert len(gltf["nodes"]) == len(source["nodes"])
    assert (
        gltf["skins"]
        and gltf["animations"]
        and gltf["meshes"][0]["primitives"][0]["targets"]
    )
    page.set_input_files("#modelFile", folder / "edited.glb")
    page.wait_for_function("document.getElementById('name').textContent==='edited'")
    page.click("#snapshot")
    with page.expect_download() as result:
        page.click("#shoot")
    result.value.save_as(folder / "shot.png")
    assert (folder / "shot.png").read_bytes().startswith(b"\x89PNG")
    page.set_input_files("#modelFile", folder / "fixture.vrm")
    page.wait_for_function("document.getElementById('tag').textContent==='VRM'")
    assert page.locator("#joint option").count() >= 15
    assert page.locator("#morph0").count()
    assert page.eval_on_selector_all(
        "#morphs input", "els=>els.map(el=>el.getAttribute('aria-label'))"
    ) == ["happy", "jawOpen"]
    page.click("#addAvatar")
    page.click("#storeAvatar")
    page.wait_for_selector("dialog", state="hidden")
    page.reload()
    page.click("#assets")
    page.click("[data-avatar]")
    page.wait_for_function("document.getElementById('tag').textContent==='VRM'")
    assert not page.is_visible("#addAvatar")
    check_mtoon(page, folder)
    page.reload()
    for w, h in [(1280, 720), (1024, 768), (820, 1180), (390, 844), (360, 740)]:
        page.set_viewport_size({"width": w, "height": h})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if w < 761:
            assert not page.is_visible("#inspector")
            page.click("#createTab")
            assert page.is_visible("#closeLeft")
        assert page.is_visible("#generate")
        if w < 761:
            page.keyboard.press("Escape")
        page.click("#rightToggle")
        if w < 761:
            assert page.is_visible("#sceneTabs")
            page.click("#sceneTabs button:nth-child(3)")
            assert page.is_visible("#scenes")
            page.click("#sceneTabs button:nth-child(2)")
            assert page.is_visible("#strength")
            page.click("#sceneTabs button:first-child")
        if w < 981:
            assert page.is_visible("#face")
        if 760 < w < 981:
            page.click("#leftToggle")
            assert page.is_visible("#generate")
            assert not page.is_visible("#inspector")
            page.click("#rightToggle")
        page.keyboard.press("Escape")
        if w < 981:
            assert not page.is_visible("#inspector")
    assert not errors, errors


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp, socket.socket() as sock:
        folder = Path(tmp)
        subprocess.run(
            [
                "node",
                "fixture.mjs",
                str(folder / "fixture.glb"),
                str(folder / "fixture.vrm"),
                str(folder / "outlined1.vrm"),
                str(folder / "outlined0.vrm"),
            ],
            cwd=HERE,
            check=True,
        )
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        sock.close()
        env = dict(
            os.environ,
            TRIPOSR_HOME="",
            OC_STUDIO_DATA=tmp,
            OC_STUDIO_USERS="{}",
            TRIPO_API_KEY="",
            MESHY_API_KEY="",
            HUNYUAN_API_BASE_URL="",
        )
        url = f"http://127.0.0.1:{port}"
        server = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "server:app",
                "--port",
                str(port),
                "--log-level",
                "warning",
            ],
            cwd=HERE,
            env=env,
        )
        try:
            for _ in range(100):
                try:
                    with urllib.request.urlopen(
                        url + "/api/oc/status", timeout=2
                    ) as response:
                        assert response.status == 200
                    break
                except OSError:
                    time.sleep(0.1)
            with sync_playwright() as playwright:
                args = ["--enable-unsafe-swiftshader"]
                windowed = os.environ.get("OC_TEST_X11") == "1"
                if windowed:
                    args.extend(
                        ["--use-gl=angle", "--use-angle=gl", "--ignore-gpu-blocklist"]
                    )
                if "--benchmark" in sys.argv:
                    from pro_benchmark import camera_options

                    args.extend(camera_options())
                browser = playwright.chromium.launch(
                    executable_path=shutil.which("chromium"),
                    headless=not windowed,
                    args=args,
                )
                if "--benchmark" in sys.argv:
                    from pro_benchmark import exercise as run_benchmark

                    run_benchmark(browser, url + "/oc-studio/", folder)
                elif "--bridge" in sys.argv:
                    from bridge_check import exercise as exercise_bridge

                    exercise_bridge(browser, url + "/oc-studio/", folder)
                elif "--app" in sys.argv:
                    from app_check import exercise as exercise_app

                    exercise_app(browser, url, folder)
                elif "--pro" in sys.argv:
                    from pro_check import exercise as exercise_pro

                    exercise_pro(browser, url + "/oc-studio/", folder)
                elif "--hands" in sys.argv:
                    from hand_check import exercise as exercise_hands

                    exercise_hands(browser, url, folder)
                elif "--face" in sys.argv:
                    from face_check import exercise as exercise_face

                    exercise_face(browser, url, folder)
                else:
                    exercise(browser, url, folder)
                browser.close()
                print("Browser check passed")
        finally:
            server.terminate()
            server.wait(timeout=15)
