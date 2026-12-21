"""Exercise the in-app sheet with the full Warmth checkout.

No native file or hardware is touched. Test doubles here stand in for the
system picker and the local cache, not a tracking source. Use a real device
separately to verify the system picker and file handoff.
"""

import hashlib
import zipfile
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]


def exercise(browser, url, folder):
    if not (ROOT / "os/Avatar.html").is_file():
        raise SystemExit("--app needs the full Warmth checkout including os/Avatar.html")
    model = ROOT / "oc-studio/art/star-taro.vrm"
    archive = folder / "測試角色.zip"
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as z:
        z.write(model, "星芋.vrm")
    context = browser.new_context(
        locale="zh-TW", viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True
    )
    context.set_default_timeout(90000)
    errors = []
    requests = []

    # FastAPI deliberately does not serve the rest of the Warmth application.
    def local(route):
        path = (ROOT / urlsplit(route.request.url).path.lstrip("/")).resolve()
        if path.is_file() and any(
            path.is_relative_to(ROOT / tree) for tree in ("os", "vendor/three-vrm")
        ):
            route.fulfill(path=path)
        else:
            route.continue_()

    context.route("**/os/**", local)
    context.route("**/vendor/three-vrm/**", local)
    context.on("request", lambda req: requests.append((req.method, req.url)))
    context.add_init_script("""
        if (window === top) {
          const bytes = []
          window.files = []
          window.cameraCalls = 0
          window.Capacitor = {
            isNativePlatform: () => true, getPlatform: () => 'ios',
            Plugins: {
              Filesystem: {
                async writeFile({path, data, directory}) {
                  if (directory !== 'CACHE') throw Error('expected private cache')
                  bytes.length = 0
                  bytes.push(data)
                  return {uri: 'file:///' + path}
                },
                async appendFile({data}) {bytes.push(data)},
                async rmdir() {bytes.length = 0}
              },
              Share: {
                async share({files}) {
                  const chunks = bytes.map(b => Uint8Array.from(atob(b), x => x.charCodeAt(0)))
                  const input = await new Blob(chunks).arrayBuffer()
                  const hash = await crypto.subtle.digest('SHA-256',input)
                  window.files.push([files[0].split('.').pop(), chunks.length,
                    Array.from(new Uint8Array(hash), x=>x.toString(16).padStart(2,'0')).join('')])
                }
              }
            }
          }
        }
        if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => {
          top.cameraCalls++
          throw Error('unexpected camera request')
        }
    """)
    page = context.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))

    def open_sheet(key):
        with page.expect_event("frameattached") as added:
            page.tap(key)
        frame = added.value
        frame.wait_for_selector("#returnAvatar")
        assert len(context.pages) == 1
        assert page.is_hidden(".av-oc-wait")
        return frame

    try:
        page.goto(url + "/os/Avatar.html?char=studio-check")
        page.tap('[data-t=tab][data-k=vrm]')
        with page.expect_file_chooser() as picked:
            page.tap("[data-t=addVrm]")
        chooser = picked.value
        assert not chooser.is_multiple() and chooser.element.get_attribute("accept") is None
        chooser.set_files(archive)
        page.wait_for_selector(".av-face-link")
        if page.is_visible("#avsheet [data-t=close]"):
            page.tap("#avsheet [data-t=close]")
        frame = open_sheet(".av-face-link")
        frame.wait_for_selector("#startCapture")
        assert frame.inner_text("#tag") == "VRM"
        assert "52 個表情" in frame.text_content("#captureSupport")
        frame.tap("#help")
        frame.wait_for_selector("dialog[open]")
        assert page.evaluate("WOS.handleBack()") and not frame.is_visible("dialog")
        page.evaluate("window.dispatchEvent(new CustomEvent('wos:cover'))")
        assert frame.evaluate("document.documentElement.hasAttribute('data-oc-paused')")
        page.evaluate("window.dispatchEvent(new CustomEvent('wos:uncover'))")
        assert not frame.evaluate("document.documentElement.hasAttribute('data-oc-paused')")
        frame.tap("#returnAvatar")
        page.wait_for_selector(".av-oc-window", state="detached")
        print("Avatar sheet, cover, resume and back OK", flush=True)

        frame = open_sheet(".av-studio")
        frame.tap("#editTab")
        # A loaded character replaces the example with model-specific tools.
        frame.tap("#vrmExample a[download]")
        page.wait_for_function("files.length === 1")
        checksum = hashlib.sha256(model.read_bytes()).hexdigest()
        assert page.evaluate("files[0][2]") == checksum
        with page.expect_file_chooser() as picked:
            frame.tap("#singleImport")
        picked.value.set_files(archive)
        frame.wait_for_function("document.querySelector('#tag').textContent === 'VRM'")
        frame.tap("#editTab")
        frame.tap("#export")
        frame.tap("#download")
        page.wait_for_function("files.length === 2")
        ext, blocks, digest = page.evaluate("files[1]")
        assert ext == "vrm" and blocks > 1 and digest == checksum
        assert page.evaluate("WOS.handleBack()")
        page.wait_for_selector(".av-oc-window", state="detached")
        assert not [u for m, u in requests if m != "GET" or "/vendor/face" in u]
        assert not page.evaluate("cameraCalls")
        assert not errors, errors
        print("VRM ZIP, original byte equality and privacy checks OK", flush=True)
    finally:
        context.close()
