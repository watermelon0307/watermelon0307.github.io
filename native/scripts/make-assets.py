#!/usr/bin/env python3
"""用餘溫現有的品牌圖示（icons/icon-512.png）產生 App 的圖示與啟動畫面。

產生的檔案（都會提交進倉庫，平常不必重跑；換了品牌圖示再跑一次）：
  Android  native/android/app/src/main/res/mipmap-*/ic_launcher*.png   啟動器圖示（含 Android 8 起的自適應圖示前景）
           native/android/app/src/main/res/drawable*/splash.png        啟動畫面（深色底＋圖示）
  iOS      native/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png   1024×1024，不含透明（App Store 規定）
           native/ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732*.png  啟動畫面

用法（在倉庫根目錄或 native/ 都可以）：python3 native/scripts/make-assets.py
需要 Pillow（pip install Pillow）。
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent
NATIVE = HERE.parent
ROOT = NATIVE.parent
SRC = ROOT / "icons" / "icon-512.png"
BG = (5, 8, 23)          # #050817，跟網站的 background_color 一樣
RES = NATIVE / "android" / "app" / "src" / "main" / "res"
XC = NATIVE / "ios" / "App" / "App" / "Assets.xcassets"


def art(size):
    im = Image.open(SRC).convert("RGBA")
    return im.resize((size, size), Image.LANCZOS)


def rounded(im, radius_ratio):
    s = im.size[0]
    mask = Image.new("L", (s * 4, s * 4), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, s * 4 - 1, s * 4 - 1), radius=int(s * 4 * radius_ratio), fill=255)
    mask = mask.resize((s, s), Image.LANCZOS)
    out = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out


def circle(im):
    s = im.size[0]
    mask = Image.new("L", (s * 4, s * 4), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, s * 4 - 1, s * 4 - 1), fill=255)
    mask = mask.resize((s, s), Image.LANCZOS)
    out = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out


def splash(w, h):
    """深色底，中間是圓角圖示加一圈柔光"""
    side = min(w, h)
    icon = int(side * 0.30)
    canvas = Image.new("RGB", (w, h), BG)
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    r = int(icon * 0.95)
    ImageDraw.Draw(glow).ellipse((w // 2 - r, h // 2 - r, w // 2 + r, h // 2 + r), fill=(150, 120, 255, 70))
    glow = glow.filter(ImageFilter.GaussianBlur(max(2, icon // 3)))
    canvas.paste(glow, (0, 0), glow)
    ic = rounded(art(icon), 0.225)
    canvas.paste(ic, ((w - icon) // 2, (h - icon) // 2), ic)
    return canvas


def main():
    if not SRC.exists():
        raise SystemExit(f"找不到品牌圖示：{SRC}")
    dens = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
    for d, k in dens.items():
        folder = RES / f"mipmap-{d}"
        folder.mkdir(parents=True, exist_ok=True)
        s = round(48 * k)
        rounded(art(s), 0.22).save(folder / "ic_launcher.png")
        circle(art(s)).save(folder / "ic_launcher_round.png")
        # 自適應圖示：前景 108dp，系統只露出中間約 72dp；整張圖當前景，背景色用深夜藍
        f = round(108 * k)
        art(f).save(folder / "ic_launcher_foreground.png")
    (RES / "values" / "ic_launcher_background.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#1D1B4B</color>\n</resources>\n',
        encoding="utf-8",
    )
    sizes = {
        "drawable": (480, 320),
        "drawable-land-mdpi": (480, 320), "drawable-land-hdpi": (800, 480), "drawable-land-xhdpi": (1280, 720),
        "drawable-land-xxhdpi": (1600, 960), "drawable-land-xxxhdpi": (1920, 1280),
        "drawable-port-mdpi": (320, 480), "drawable-port-hdpi": (480, 800), "drawable-port-xhdpi": (720, 1280),
        "drawable-port-xxhdpi": (960, 1600), "drawable-port-xxxhdpi": (1280, 1920),
    }
    for d, (w, h) in sizes.items():
        folder = RES / d
        folder.mkdir(parents=True, exist_ok=True)
        splash(w, h).save(folder / "splash.png", optimize=True)

    icon = art(1024).convert("RGB")   # iOS 圖示不能有透明
    icon.save(XC / "AppIcon.appiconset" / "AppIcon-512@2x.png", optimize=True)
    sp = splash(2732, 2732)
    for name in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
        sp.save(XC / "Splash.imageset" / name, optimize=True)
    print("圖示與啟動畫面已更新")


if __name__ == "__main__":
    main()
