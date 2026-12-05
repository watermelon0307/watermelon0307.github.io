#!/usr/bin/env node
/* 建日文詞典（假名 → 漢字／片假名）→ os/ime/data/ja.bin
   用法：node tools/ime/build-ja.mjs [來源快取資料夾]     （先跑 fetch.mjs）
   來源：mecab-ipadic 2.7.0-20070801（npm 套件 mecab-ipadic-seed 裡的 CSV 與 matrix.def；NAIST／ICOT 的寬鬆授權，全文在 os/ime/data/LICENSE-ipadic.txt）
   另外：tools/ime/ja-extra.txt（本專案自己寫的）補上聊天常用的整塊說法（しています、お願いします…）。
   做法
   ・每個詞留下：讀音（平假名）、表記、詞的代價、詞類編號。
   ・挑詞：IPADIC 有 39 萬筆，大半是地名、人名與動詞的各種活用形；輸入法用不到那麼多，也放不進「一種語言 1.5 MB 以內」。
     留一般詞全部；專有名詞只留代價低（＝常見）的；動詞、形容詞只留現代文常用的活用形；表記和讀音一樣的實詞多半略過（輸入法本來就能直接送假名）。
   ・連接代價：原表 1316×1316（壓縮後還有 1.7 MB）。助詞、助動詞每個詞各自的編號保留（斷句最靠它們），
     其餘依「品詞＋活用形」併成一類、取平均，並把數值除以 SCALE 存成 8 位元。 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pack, kb } from "./lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(process.argv[2] || join(HERE, ".cache"));
const D = join(SRC, "mecab-ipadic-seed/package/lib/dict");
const OUT = join(HERE, "../../os/ime/data/ja.bin");
const SCALE = 40;          // 連接代價與詞的代價都除以這個數再存
const MAX_PER_KEY = 28;

const toHira = (s) => [...s].map((c) => { const x = c.charCodeAt(0); return x >= 0x30a1 && x <= 0x30f6 ? String.fromCharCode(x - 0x60) : c; }).join("");
const KANA = /^[ぁ-ゖー]+$/;
const VERB_FORMS = new Set(["基本形", "未然形", "未然ウ接続", "連用形", "連用タ接続", "連用テ接続", "仮定形", "命令ｅ", "命令ｒｏ", "命令ｉ"]);
const ADJ_FORMS = new Set(["基本形", "連用テ接続", "連用タ接続", "仮定形", "未然ウ接続", "ガル接続"]);
const FUNC = new Set(["助詞", "助動詞", "接続詞", "感動詞", "連体詞", "副詞", "フィラー", "接頭詞"]);

/* ---------- 詞類編號 → 類別 ---------- */
const idDef = readFileSync(join(D, "left-id.def"), "utf8").split("\n").filter(Boolean).map((l) => l.slice(l.indexOf(" ") + 1).split(","));
const N = idDef.length;
const classKey = (f, id) => (f[0] === "助詞" || f[0] === "助動詞" || f[0] === "BOS/EOS" || (f[0] === "動詞" && f[1] !== "自立") || (f[0] === "名詞" && (f[1] === "非自立" || f[1] === "接尾" || f[1] === "代名詞" || f[1] === "数")) ? "id" + id : f.slice(0, 4).join(",") + "|" + f[5]);

/* ---------- 讀 CSV、挑詞 ---------- */
const entries = [];   // { k, t, cost, id }
const refId = new Map();   // "表記|讀音" → 詞類編號（給 ja-extra.txt 借用）
let seen = 0;
for (const file of readdirSync(D).filter((f) => f.endsWith(".csv")).sort()) {
  for (const l of readFileSync(join(D, file), "utf8").split("\n")) {
    if (!l || l.includes('"')) continue;
    const p = l.split(","); if (p.length < 13) continue;
    seen++;
    const [t, lid, , costS, pos1, pos2, pos3, , , cform, , yomi] = p; const cost = +costS, id = +lid;
    if (pos1 === "記号" || pos1 === "その他") continue;
    const k = toHira(yomi); if (!KANA.test(k) || k.length > 12 || !t || t.length > 12) continue;
    if (!refId.has(t + "|" + k) || cost < refId.get(t + "|" + k)[1]) refId.set(t + "|" + k, [id, cost]);
    const same = t === k;
    if (pos1 === "動詞" && !VERB_FORMS.has(cform)) continue;
    if (pos1 === "形容詞" && !ADJ_FORMS.has(cform)) continue;
    if (pos1 === "動詞" && pos2 === "自立" && cost > 9000) continue;
    if (pos1 === "名詞" && pos2 === "固有名詞") {
      if (pos3 === "人名" && cost > 7800) continue;
      if (pos3 === "地域" && cost > 8400) continue;
      if (pos3 === "組織" && cost > 6000) continue;
      if (pos3 === "一般" && cost > 7600) continue;
    }
    if (same && !(FUNC.has(pos1) || pos2 === "非自立" || pos2 === "接尾" || pos2 === "代名詞" || cost <= 6200)) continue;
    if (/[Ａ-Ｚａ-ｚ０-９A-Za-z0-9]/.test(t)) continue;   // ＴＥＬ、１ 這類：輸入法用不到，還會搶位置
    /* IPADIC 的代價是給「斷詞」用的，不是給「選同音字」用的；直接拿來排候選，動詞會輸給同音的名詞、
       片假名寫法會壓過平常的寫法。這裡依詞類補幾個固定的修正（數值是對著 tools/device-test/ime-ja-cases.js 調的）。 */
    let adj = 0;
    if ((pos1 === "動詞" || pos1 === "形容詞") && pos2 === "自立") adj -= 1200;
    if (pos1 === "名詞" && pos2 === "副詞可能") adj -= 1500;                      // 今日、昨日、今…
    if (pos1 === "接頭詞" && /[\u4e00-\u9fff]/.test(t) && k.length <= 2) adj += 2000;   // 御元気 → お元気
    if (pos1 === "名詞" && [...t].length === 1 && /[\u4e00-\u9fff]/.test(t) && k.length >= 2 && pos2 !== "代名詞" && pos2 !== "副詞可能" && pos2 !== "数") adj += 900;   // 單一個漢字的名詞（教、核…）
    entries.push({ k, t, cost: cost + adj, id, kata: /^[ァ-ヶー]+$/.test(t) });
  }
}

/* ---------- 補充表（ja-extra.txt）：同一個「表記＋讀音＋詞類」已經有就把代價改成這裡的 ---------- */
let extraN = 0;
for (const l of readFileSync(join(HERE, "ja-extra.txt"), "utf8").split(/\r?\n/)) {
  if (!l.trim() || l[0] === "#") continue;
  const [t, k, c, ref] = l.trim().split(/\s+/), r = refId.get(ref);
  if (!t || !KANA.test(k) || !(+c > 0) || !r) throw new Error("ja-extra.txt 這行看不懂（或找不到參考詞）：" + l);
  for (let i = entries.length - 1; i >= 0; i--) if (entries[i].k === k && entries[i].t === t && entries[i].id === r[0]) entries.splice(i, 1);
  entries.push({ k, t, cost: +c, id: r[0], kata: false, extra: true }); extraN++;
}

/* ---------- 類別與連接表 ---------- */
const clsOf = new Map(), clsIds = [];   // classKey → 編號；編號 → 原本的 id 們
const cid = new Int32Array(N).fill(-1);
const useId = new Set([0]); for (const e of entries) useId.add(e.id);
for (const id of [...useId].sort((a, b) => a - b)) { const key = classKey(idDef[id], id); let c = clsOf.get(key); if (c === undefined) { c = clsIds.length; clsOf.set(key, c); clsIds.push([]); } clsIds[c].push(id); cid[id] = c; }
const C = clsIds.length;
const m = new Int16Array(N * N);
{ const txt = readFileSync(join(D, "matrix.def"), "utf8").split("\n"); for (let i = 1; i < txt.length; i++) { const p = txt[i].split(" "); if (p.length >= 3) m[+p[0] * N + +p[1]] = +p[2]; } }
const conn = new Int8Array(C * C);
for (let a = 0; a < C; a++) for (let b = 0; b < C; b++) {
  let sum = 0, n = 0; for (const x of clsIds[a]) for (const y of clsIds[b]) { sum += m[x * N + y]; n++; }
  conn[a * C + b] = Math.max(-127, Math.min(127, Math.round(sum / n / SCALE)));
}

/* ---------- 每個讀音留最好的幾個、排序、輸出 ---------- */
const byKey = new Map();
for (const e of entries) { let a = byKey.get(e.k); if (!a) byKey.set(e.k, (a = [])); a.push(e); }
const keys = [...byKey.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
const kcnt = new Uint8Array(keys.length), surf = [], cost = [], cls = [];
let kept = 0;
keys.forEach((k, i) => {
  const all = byKey.get(k);
  if (!k.includes("ー") && all.some((e) => e.kata) && all.some((e) => !e.kata)) for (const e of all) if (e.kata) e.cost += 3000;   // 有平常的寫法時，片假名寫法（アリガトウ）排後面
  const a = all.sort((x, y) => x.cost - y.cost), out = [], dup = new Set();
  for (const e of a) { const sig = e.t + "|" + cid[e.id]; if (dup.has(sig)) continue; dup.add(sig); out.push(e); if (out.length >= MAX_PER_KEY) break; }
  kcnt[i] = out.length;
  for (const e of out) { surf.push(e.t === k ? "" : e.t); cost.push(Math.max(-32000, Math.min(32000, Math.round(e.cost / SCALE)))); cls.push(cid[e.id]); kept++; }
});
if (C > 65535) throw new Error("類別太多");
const meta = { kind: "ja", v: 1, words: kept, keys: keys.length, classes: C, scale: SCALE, maxLen: 12, unk: cid[1285],
  note: "mecab-ipadic-2.7.0-20070801（NAIST）；授權全文見 os/ime/data/LICENSE-ipadic.txt，說明見 docs/ime.md" };
const size = pack(OUT, meta, { keys: keys.join("\n"), kcnt, surf: surf.join("\n"), cost: new Uint16Array(new Int16Array(cost).buffer), cls: new Uint16Array(cls), conn: new Uint8Array(conn.buffer) });
console.log(`ja.bin：IPADIC ${seen} 筆＋補充 ${extraN} 筆 → 留 ${kept} 筆（讀音 ${keys.length} 種），詞類 ${N} → ${C} 類`);
console.log(`  大小：原始 ${kb(size.raw)} → 壓縮後 ${kb(size.gz)}`);
