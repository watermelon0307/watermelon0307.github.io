// 檢查用：一次算出多個時間點的畫面並拼成一張縮圖表。
// 用法：node scripts/sheet.mjs <輸出檔名> <起始秒> <結束秒> <張數> [縮放=0.4] [欄數=4]
//   或：node scripts/sheet.mjs <輸出檔名> list 1.2,3.4,5.6 [縮放] [欄數]
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [name, a, b, c, d, e] = process.argv.slice(2);
let times;
let scale;
let cols;
if (a === "list") {
  times = b.split(",").map(Number);
  scale = Number(c ?? 0.4);
  cols = Number(d ?? 4);
} else {
  const n = Number(c);
  times = Array.from({ length: n }, (_, i) => Number(a) + ((Number(b) - Number(a)) * i) / Math.max(1, n - 1));
  scale = Number(d ?? 0.4);
  cols = Number(e ?? 4);
}
const outDir = path.join(root, "out", "sheet-" + name);
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const serveUrl = await bundle({
  entryPoint: path.join(root, "src", "index.ts"),
  publicDir: path.join(root, "public"),
  outDir: path.join(root, "out", "bundle"),
  enableCaching: true,
});
const browser = await openBrowser("chrome");
const composition = await selectComposition({ serveUrl, id: "WarmthIntro", puppeteerInstance: browser });
const files = [];
for (const [i, sec] of times.entries()) {
  const frame = Math.min(composition.durationInFrames - 1, Math.max(0, Math.round(sec * composition.fps)));
  const output = path.join(outDir, String(i).padStart(3, "0") + ".jpg");
  await renderStill({
    composition,
    serveUrl,
    output,
    frame,
    scale,
    imageFormat: "jpeg",
    jpegQuality: 82,
    puppeteerInstance: browser,
  });
  files.push([output, sec]);
}
await browser.close({ silent: true });
const py = `
import sys, json
from PIL import Image, ImageDraw
files = json.loads(sys.argv[1]); cols = int(sys.argv[2]); out = sys.argv[3]
ims = [Image.open(f) for f, _ in files]
w, h = ims[0].size
rows = (len(ims) + cols - 1) // cols
sh = Image.new("RGB", (w * cols, h * rows), "#111")
d = ImageDraw.Draw(sh)
for i, im in enumerate(ims):
    x, y = (i % cols) * w, (i // cols) * h
    sh.paste(im, (x, y))
    d.rectangle([x, y, x + 96, y + 22], fill="#000")
    d.text((x + 6, y + 5), "%.2fs" % files[i][1], fill="#fff")
sh.save(out, quality=84)
print(out, sh.size)
`;
const sheet = path.join(root, "out", `sheet-${name}.jpg`);
console.log(execFileSync("python3", ["-c", py, JSON.stringify(files), String(cols), sheet]).toString().trim());
