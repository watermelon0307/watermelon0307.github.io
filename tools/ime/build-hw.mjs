#!/usr/bin/env node
/* 建手寫辨識用的筆畫資料 → os/ime/data/hw.bin
   用法：node tools/ime/build-hw.mjs [來源快取資料夾]     （先跑 fetch.mjs）
   來源
   ・筆畫中線（每一筆從哪裡寫到哪裡）：npm 套件 hanzi-writer-data 2.0.1 的 medians，它來自 Make Me a Hanzi，
     而 Make Me a Hanzi 的字形資料衍生自文鼎的開放字型 → Arphic Public License（全文在 os/ime/data/ARPHICPL.TXT）。
     這份衍生資料單獨放在 hw.bin，不和程式或其他資料混在一起。
   ・字頻（辨識分數接近時常用字排前面）：jieba 的 dict.txt（MIT）
   ・繁／簡歸類（輸出繁體時把簡體專用字往後排，反之亦然）：OpenCC 的 STCharacters／TSCharacters（Apache-2.0）
   做法：每一筆用 Douglas–Peucker 簡化成幾個點，座標量化成 0–255（原本 1024 格、y 軸朝上，這裡翻成朝下）。 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pack, kb } from "./lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(process.argv[2] || join(HERE, ".cache"));
const D = join(SRC, "hanzi-writer-data/package");
const OUT = join(HERE, "../../os/ime/data/hw.bin");
const EPS = 14;   // 簡化的容許誤差（1024 格座標）

/* ---------- 繁／簡歸類 ---------- */
const table = (name) => { const m = new Map(); for (const l of readFileSync(join(SRC, "opencc-data/package/data", name), "utf8").split("\n")) { if (!l || l[0] === "#") continue; const [k, v] = l.split("\t"); if (k && v) m.set(k, v.split(" ")); } return m; };
const ST = table("STCharacters.txt"), TS = table("TSCharacters.txt");
const simpOnly = (c) => ST.has(c) && !ST.get(c).includes(c);
const tradOnly = (c) => TS.has(c) && !TS.get(c).includes(c);

/* ---------- 字頻 ---------- */
const cf = new Map(); let total = 0;
for (const l of readFileSync(join(SRC, "jieba/dict.txt"), "utf8").split("\n")) {
  const p = l.split(" "); if (p.length < 2) continue; const f = +p[1]; if (!f) continue;
  for (const c of p[0]) { cf.set(c, (cf.get(c) || 0) + f); total += f; }
}
const freqOf = (c) => { let f = cf.get(c) || 0; if (tradOnly(c)) for (const s of TS.get(c)) f = Math.max(f, cf.get(s) || 0); return f; };

/* ---------- 簡化 ---------- */
function simplify(pts, eps) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let far = -1, fd = eps;
    const ax = pts[a][0], ay = pts[a][1], dx = pts[b][0] - ax, dy = pts[b][1] - ay, len = Math.hypot(dx, dy) || 1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / len; if (d > fd) { fd = d; far = i; } }
    if (far >= 0) { keep[far] = 1; st.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

const rows = [];
for (const f of readdirSync(D)) {
  if (!f.endsWith(".json") || f === "package.json") continue;
  const ch = f.slice(0, -5); if ([...ch].length !== 1) continue;
  const code = ch.codePointAt(0); if (code > 0xffff || code < 0x2e80) continue;
  const d = JSON.parse(readFileSync(join(D, f), "utf8")); if (!d.medians || !d.medians.length || d.medians.length > 60) continue;
  const strokes = d.medians.map((m) => simplify(m.map(([x, y]) => [x, 900 - y]), EPS).slice(0, 24));
  rows.push({ ch, code, strokes });
}
rows.sort((a, b) => a.code - b.code);
const q = (v) => Math.max(0, Math.min(255, Math.round((v + 0) / 1024 * 255)));
const code = new Uint16Array(rows.length), info = new Uint8Array(rows.length), freq = new Uint8Array(rows.length), sc = new Uint8Array(rows.length), np = [], pts = [];
rows.forEach((r, i) => {
  code[i] = r.code; sc[i] = r.strokes.length;
  info[i] = tradOnly(r.ch) && !simpOnly(r.ch) ? 1 : simpOnly(r.ch) && !tradOnly(r.ch) ? 2 : 0;
  const f = freqOf(r.ch); freq[i] = f ? Math.max(1, Math.min(254, Math.round(-Math.log(f / total) * 10))) : 255;
  for (const s of r.strokes) { np.push(s.length); for (const [x, y] of s) pts.push(q(x), q(y + 62)); }   // y 的範圍約 -124…900 → 往下挪一點放進 0…1024
});
const meta = { kind: "hw", v: 1, chars: rows.length, strokes: np.length,
  note: "筆畫中線取自 hanzi-writer-data 2.0.1（Make Me a Hanzi；Arphic Public License，全文見 os/ime/data/ARPHICPL.TXT）。說明見 docs/ime.md" };
const size = pack(OUT, meta, { code, info, freq, sc, np: new Uint8Array(np), pts: new Uint8Array(pts) });
console.log(`hw.bin：${rows.length} 字、${np.length} 筆、${pts.length / 2} 點（繁體專用 ${info.filter((x) => x === 1).length}、簡體專用 ${info.filter((x) => x === 2).length}）`);
console.log(`  大小：原始 ${kb(size.raw)} → 壓縮後 ${kb(size.gz)}`);
