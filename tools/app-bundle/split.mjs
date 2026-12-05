#!/usr/bin/env node
/* 把 index.html 裡內嵌的大包主程式拆成獨立檔案（可以重跑；已經拆過就什麼都不做）
   為什麼要拆
   ・index.html 以前約 6.3 MB：主程式（約 5.9 MB）、樣式（約 0.5 MB）、資料庫引擎（SQLite，WebAssembly，約 0.9 MB 的 base64 文字）全部塞在同一個檔案。
   ・瀏覽器要把這 6 MB 讀過去，才看得到後面那三十幾個 <script src> 去下載；拆開之後它們跟主程式同時下載。
   ・index.html 改一個字，以前整包 6 MB 都要重下載；拆開之後只重下載很小的 index.html，沒改的主程式用快取。
   ・資料庫引擎從 base64 文字變回二進位檔（小約四分之一，也能邊下載邊編譯）。
   拆出來的檔案（都放在根目錄，相對路徑跟原本在 index.html 裡時一樣）
     index.app.js     主程式（<script type="module" src>，執行順序跟以前一樣：在後面所有 defer 腳本之前）
     index.app.css    主樣式
     yw-sqlite.wasm   資料庫引擎（主程式本來就支援從網址讀：不是 data: 開頭就用 fetch 拿）
   拆開之後主程式變成另外下載，其他腳本有時會比頁內後端早一步發 /api 請求：index.html <head> 最前面有一小段會讓這些請求先等後端好
   （warmth-os.js 的即時事件也用它），--check 會確認那段還在。
   之後要改主程式，直接改 index.app.js／index.app.css；sw.js 的 SHELL_LIST 已經列了這三個檔案（離線也打得開）。
   用法：node tools/app-bundle/split.mjs            拆（已經拆過就略過）
         node tools/app-bundle/split.mjs --check    只檢查：index.html 裡不該再有大包內嵌程式，而且 <meta name="yw-build"> 要等於 sw.js 的 VERSION（給上線前檢查用） */
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const HTML = join(ROOT, "index.html");
const BIG = 200 * 1024;   // 超過這個大小的內嵌 <script>／<style> 就該拆出去

const html = readFileSync(HTML, "utf8");
const bigScript = /<script type="module"( crossorigin)?>([\s\S]*?)<\/script>/g;
const bigStyle = /<style rel="stylesheet" crossorigin>([\s\S]*?)<\/style>/g;
const found = (re) => [...html.matchAll(re)].filter((m) => Buffer.byteLength(m[m.length - 1]) > BIG);

// 網頁版本只有一個：index.html 的 <meta name="yw-build"> 要跟 sw.js 的 VERSION 一字不差。
// 設定 → 關於與安全、內測說明、錯誤回報的診斷資訊都讀 yw-build；sw.js 每次換 VERSION 就是一次新版本，忘了改 yw-build 回報上的版本就是錯的。
function buildMismatch() {
  const sw = readFileSync(join(ROOT, "sw.js"), "utf8").match(/^const VERSION = "([^"]+)"/m);
  const meta = html.match(/<meta name="yw-build" content="([^"]*)"/);
  if (!sw) return "✗ 在 sw.js 裡找不到 const VERSION = \"…\"（這個檢查要靠它對照網頁版本）";
  if (!meta) return "✗ index.html 少了 <meta name=\"yw-build\" content=\"…\">（網頁版本，設定與錯誤回報都讀它）";
  if (meta[1] !== sw[1]) return `✗ 網頁版本對不上：sw.js 的 VERSION 是「${sw[1]}」，index.html 的 <meta name="yw-build"> 是「${meta[1]}」。\n  兩個要一起改成同一個字：換了 sw.js 的 VERSION，就把 index.html 的 yw-build 也改成「${sw[1]}」（設定 → 關於、錯誤回報附的版本都讀它）。`;
  return "";
}

// 合併衝突標記（<<<<<<<、=======、>>>>>>>）：留一行在 index.app.js，瀏覽器就整個讀不進主程式（node --check 抓不到），開機會卡住。
// 只看自己寫的程式與頁面（.js／.mjs／.html／.css），第三方、預覽與暫存資料夾不看。
function conflictMarkers() {
  const SKIP = new Set(["node_modules", ".git", ".claude", "preview", "vendor", "android", "ios", "dist"]);
  const hits = [];
  const walk = (dir, rel) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith(".") && e.name !== ".github") continue;
      if (SKIP.has(e.name)) continue;
      const p = join(dir, e.name), r = rel ? rel + "/" + e.name : e.name;
      if (e.isDirectory()) walk(p, r);
      else if (/\.(m?js|html|css)$/.test(e.name)) {
        const lines = readFileSync(p, "utf8").split("\n");
        for (let i = 0; i < lines.length; i++) if (/^(<{7} |={7}$|>{7} )/.test(lines[i])) { hits.push(`${r}:${i + 1}`); break; }
      }
    }
  };
  walk(ROOT, "");
  return hits;
}

if (process.argv.includes("--check")) {
  const bad = buildMismatch();
  if (bad) { console.error(bad); process.exit(1); }
  const cm = conflictMarkers();
  if (cm.length) { console.error(`✗ 有合併衝突標記沒清掉（瀏覽器會讀不進這個檔）：\n  ${cm.slice(0, 20).join("\n  ")}`); process.exit(1); }
  const n = found(bigScript).length + found(bigStyle).length;
  const kb = Math.round(Buffer.byteLength(html) / 1024);
  if (n) { console.error(`✗ index.html 裡又出現 ${n} 段大包內嵌程式／樣式（index.html 共 ${kb} KB）。跑一次 node tools/app-bundle/split.mjs 拆出去。`); process.exit(1); }
  for (const f of ["index.app.js", "index.app.css", "yw-sqlite.wasm"]) if (!existsSync(join(ROOT, f))) { console.error(`✗ 少了 ${f}`); process.exit(1); }
  if (!html.includes("window.__ywLocalReady = ready")) { console.error("✗ index.html <head> 最前面那段「頁內後端還沒好之前的 /api 請求先等它」不見了（拆檔之後少了它，有些畫面會偶爾拿不到角色清單）"); process.exit(1); }
  console.log(`✓ index.html ${kb} KB，主程式、樣式、資料庫引擎都是獨立檔案；網頁版本 ${html.match(/<meta name="yw-build" content="([^"]*)"/)[1]} 跟 sw.js 一致`);
  process.exit(0);
}

const scripts = found(bigScript), styles = found(bigStyle);
if (scripts.length > 1 || styles.length > 1) { console.error("✗ 大包內嵌程式不只一段，請先看一下 index.html"); process.exit(1); }
if (!scripts.length && !styles.length) { console.log("已經拆過了，沒有要做的事"); process.exit(0); }
if ((scripts.length && existsSync(join(ROOT, "index.app.js"))) || (styles.length && existsSync(join(ROOT, "index.app.css"))))
  console.log("注意：index.app.js／index.app.css 已經存在，會用 index.html 裡內嵌的這份覆蓋（index.html 這份比較新）");

let out = html;
if (scripts.length) {
  let js = scripts[0][2];
  // 資料庫引擎：K0 = "data:application/wasm;base64,…" → 獨立的 yw-sqlite.wasm
  const wasm = /"data:application\/wasm;base64,([A-Za-z0-9+/=]+)"/g;
  const ws = [...js.matchAll(wasm)];
  if (ws.length > 1) { console.error("✗ 內嵌的 WebAssembly 不只一個，請先看一下"); process.exit(1); }
  if (ws.length === 1) {
    writeFileSync(join(ROOT, "yw-sqlite.wasm"), Buffer.from(ws[0][1], "base64"));
    js = js.replace(ws[0][0], '"./yw-sqlite.wasm"');
  }
  writeFileSync(join(ROOT, "index.app.js"), js.replace(/^\n+/, ""));
  out = out.replace(scripts[0][0], `<script type="module"${scripts[0][1] || ""} src="./index.app.js"></script>`);
}
if (styles.length) {
  writeFileSync(join(ROOT, "index.app.css"), styles[0][1].replace(/^\n+/, ""));
  out = out.replace(styles[0][0], '<link rel="stylesheet" crossorigin href="./index.app.css" />');
}
writeFileSync(HTML, out);
const kb = (p) => Math.round(Buffer.byteLength(readFileSync(join(ROOT, p))) / 1024) + " KB";
console.log(`index.html ${Math.round(Buffer.byteLength(html) / 1024)} KB → ${kb("index.html")}`);
for (const f of ["index.app.js", "index.app.css", "yw-sqlite.wasm"]) if (existsSync(join(ROOT, f))) console.log(`  ${f}  ${kb(f)}`);
