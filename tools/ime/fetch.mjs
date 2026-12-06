#!/usr/bin/env node
/* 內建輸入法的資料來源：下載到快取資料夾（不進倉庫）。
   用法：node tools/ime/fetch.mjs [快取資料夾]      預設 tools/ime/.cache（已列在 .gitignore）
   ・只下載資料檔；npm 套件用 `npm pack` 拿壓縮檔再解開，不跑任何安裝腳本、不執行套件裡的程式。
   ・每個來源都釘在固定版本（tag／版本號），下載完對 sha256；對不上就停（來源變了，要人看過再更新這裡）。
   ・每個來源放在自己的資料夾（下載來的東西一律當成不可信的資料）。
   來源與授權見 docs/ime.md。 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE = resolve(process.argv[2] || join(HERE, ".cache"));

/* kind: "raw" 單一檔案（網址 → 檔名）；"npm" 套件（npm pack → 解開到 package/）；"zip" 壓縮檔（只解出 pick 那幾個） */
const SOURCES = [
  { id: "jieba", kind: "raw", ver: "v0.42.1", lic: "MIT",
    files: [
      ["https://raw.githubusercontent.com/fxsjy/jieba/v0.42.1/extra_dict/dict.txt.big", "dict.txt.big"],
      ["https://raw.githubusercontent.com/fxsjy/jieba/v0.42.1/jieba/dict.txt", "dict.txt"],
      ["https://raw.githubusercontent.com/fxsjy/jieba/v0.42.1/LICENSE", "LICENSE"],
    ] },
  { id: "pinyin-data", kind: "raw", ver: "v0.15.0", lic: "MIT",
    files: [
      ["https://raw.githubusercontent.com/mozillazg/pinyin-data/v0.15.0/pinyin.txt", "pinyin.txt"],
      ["https://raw.githubusercontent.com/mozillazg/pinyin-data/v0.15.0/LICENSE", "LICENSE"],
      ["https://raw.githubusercontent.com/mozillazg/pinyin-data/v0.15.0/README.md", "README.md"],
    ] },
  { id: "phrase-pinyin-data", kind: "raw", ver: "v0.18.0", lic: "MIT",
    files: [
      ["https://raw.githubusercontent.com/mozillazg/phrase-pinyin-data/v0.18.0/pinyin.txt", "pinyin.txt"],
      ["https://raw.githubusercontent.com/mozillazg/phrase-pinyin-data/v0.18.0/LICENSE", "LICENSE"],
      ["https://raw.githubusercontent.com/mozillazg/phrase-pinyin-data/v0.18.0/README.md", "README.md"],
    ] },
  { id: "unihan", kind: "zip", ver: "16.0.0", lic: "Unicode-3.0",
    url: "https://www.unicode.org/Public/16.0.0/ucd/Unihan.zip", pick: ["Unihan_Readings.txt"],
    files: [["https://www.unicode.org/license.txt", "LICENSE"]] },
  { id: "opencc-data", kind: "npm", ver: "1.4.2", lic: "Apache-2.0" },
  { id: "mecab-ipadic-seed", kind: "npm", ver: "0.0.2", lic: "NAIST (IPADIC) / MIT (封裝)" },
  { id: "hanzi-writer-data", kind: "npm", ver: "2.0.1", lic: "Arphic Public License" },
  /* 以下兩份是「句子」：只拿來數「哪個詞後面常接哪個詞」（build-zh-bi.mjs → zh-bi.bin），句子本身不進倉庫 */
  { id: "ptt-gossiping", kind: "raw", ver: "65b7e36（2019 的 2.0 版）", lic: "Apache-2.0",
    files: [
      ["https://raw.githubusercontent.com/zake7749/Gossiping-Chinese-Corpus/65b7e3630a560223a2b4d702d78d120d5ff1e8dd/data/Gossiping-QA-Dataset-2_0.csv", "Gossiping-QA-Dataset-2_0.csv"],
      ["https://raw.githubusercontent.com/zake7749/Gossiping-Chinese-Corpus/65b7e3630a560223a2b4d702d78d120d5ff1e8dd/LICENSE", "LICENSE"],
      ["https://raw.githubusercontent.com/zake7749/Gossiping-Chinese-Corpus/65b7e3630a560223a2b4d702d78d120d5ff1e8dd/README.md", "README.md"],
    ] },
  { id: "tatoeba-cmn", kind: "raw", ver: "OPUS-Tatoeba v2023-04-12", lic: "CC BY 2.0 FR",
    files: [["https://object.pouta.csc.fi/OPUS-Tatoeba/v2023-04-12/mono/cmn.txt.gz", "cmn.txt.gz"]] },
];

const sha256 = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: ["ignore", "pipe", "inherit"] }).toString();
const report = [];
function check(file, want, label) {
  const got = sha256(file);
  report.push([label, got, statSync(file).size]);
  if (want && got !== want) { console.error(`✗ ${label} 的 sha256 對不上\n    實際 ${got}\n    應該 ${want}`); process.exitCode = 1; }
}
function raw(dir, url, name, want, label) {   // 單一檔案
  const out = join(dir, name);
  if (!existsSync(out)) { run("curl", ["-fsSL", "--retry", "3", "-o", out + ".part", url]); renameSync(out + ".part", out); }
  check(out, want, label);
}

const LOCK = existsSync(join(HERE, "sources.lock.json")) ? JSON.parse(readFileSync(join(HERE, "sources.lock.json"), "utf8")) : {};   // 每個來源的 sha256
mkdirSync(CACHE, { recursive: true });
for (const s of SOURCES) {
  const dir = join(CACHE, s.id);
  mkdirSync(dir, { recursive: true });
  if (s.kind === "npm") {
    const tgz = join(dir, `${s.id}-${s.ver}.tgz`);
    if (!existsSync(tgz)) {
      const made = run("npm", ["pack", `${s.id}@${s.ver}`, "--ignore-scripts", "--silent", "--pack-destination", dir], dir).trim().split("\n").pop();
      if (join(dir, made) !== tgz) renameSync(join(dir, made), tgz);
    }
    check(tgz, LOCK[`${s.id}@${s.ver}`], `${s.id}@${s.ver}`);
    if (!existsSync(join(dir, "package"))) run("tar", ["-xzf", tgz, "-C", dir]);
  } else if (s.kind === "zip") {
    const zip = join(dir, "src.zip");
    if (!existsSync(zip)) { run("curl", ["-fsSL", "--retry", "3", "-o", zip + ".part", s.url]); renameSync(zip + ".part", zip); }
    check(zip, LOCK[s.url], s.url);
    for (const p of s.pick) if (!existsSync(join(dir, p))) run("unzip", ["-o", "-q", zip, p, "-d", dir]);
  }
  for (const [url, name] of s.files || []) raw(dir, url, name, LOCK[url], url);
}
if (process.argv.includes("--print-lock")) {
  const o = {}; for (const [k, v] of report) o[k] = v;
  console.log(JSON.stringify(o, null, 2));
} else {
  for (const [k, v, n] of report) console.log(`${v.slice(0, 12)}…  ${String(n).padStart(9)}  ${k}`);
  console.log(process.exitCode ? "\n✗ 有來源對不上，先不要建置" : `\n✓ 來源都在 ${CACHE}`);
}
