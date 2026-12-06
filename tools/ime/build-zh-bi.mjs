#!/usr/bin/env node
/* 建「上下文詞組」（哪個詞後面常接哪個詞）→ os/ime/data/zh-bi.bin
   用法：node tools/ime/build-zh-bi.mjs [來源快取資料夾]     （先跑 fetch.mjs，再跑 build-zh.mjs：這份是照 zh.bin 的詞建的）
   來源（授權見 docs/ime.md；句子本身不進倉庫，檔案裡只有「前一個詞 → 後一個詞 → 加幾分」）
     PTT 中文語料 Gossiping-QA-Dataset-2_0（zake7749，Apache-2.0）  台灣口語的問答／推文，約 77 萬組
     Tatoeba 中文例句（OPUS-Tatoeba v2023-04-12，CC BY 2.0 FR）      約 7.7 萬句，用字比較規矩（的／得／地、在／再）
   做法
     1. 把句子轉成詞庫用的寫法（簡體句子先轉繁體；異體字照台灣標準），只留漢字，標點／空白當成句子的開頭。
     2. 用詞庫斷詞（跟打字時一樣：總代價最小、偏好長詞），數「前詞 → 後詞」出現幾次（句首也算一種「前詞」）。
     3. 機率模型：P(後|前) = 這一對的份 ＋ 剩下的份(前) × 詞庫本身的詞頻(後)。換成打字時用的代價：
          代價(後|前) = 詞庫的代價(後) ＋ 離開(前) − 加分(前,後)
          離開(前)   = −10·ln 剩下的份(前)            …前詞後面常接的就是那幾個詞 → 接沒看過的詞要多付一點
          加分(前,後) = 10·ln(1 + 這一對的份 ÷ (剩下的份 × 詞頻))   …沒有這一對就是 0
     4. 只留出現夠多次、加分夠大的那些對，照「前詞」排好存起來。
   重建的結果每個位元組都一樣（排序都有固定的順序，沒有用到時間或亂數）。 */
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pack, kb } from "./lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : join(HERE, ".cache"));
const OUT = process.env.IME_BI_OUT || join(HERE, "../../os/ime/data/zh-bi.bin");
const num = (name, def) => (process.env[name] === undefined ? def : +process.env[name]);
const SCALE = num("IME_BI_SCALE", 1);          // 搭配資料整體要多相信（1＝照算出來的）
const REST_MIN = num("IME_BI_REST_MIN", 0.4);     // 「剩下的份」最小當成多少（太小的話，接沒看過的詞會被罰太重）
const MIN_COUNT = num("IME_BI_MIN_COUNT", 2);  // 一對至少出現幾次才收
const MIN_BONUS = num("IME_BI_MIN_BONUS", 6);  // 加分太小的不收（0.1 nat 為單位）
const MAX_BONUS = num("IME_BI_MAX_BONUS", 99); // 加分上限：上下文最多能把一個詞往前推多少（要是 STEP 的倍數）
const STEP = num("IME_BI_STEP", 3);            // 加分存成幾分一格（越粗檔案越小）
const MAX_PAIRS = num("IME_BI_MAX_PAIRS", 540000);
const DISCOUNT = num("IME_BI_DISCOUNT", 0.6);  // 每一對先扣掉一點次數（只出現幾次的不要太相信）
const W_TATOEBA = num("IME_BI_W_TATOEBA", 4);  // Tatoeba 的句子少但乾淨：一句當幾句算
/* 量準確率用（平常不開）：IME_BI_HOLDOUT=10 → Tatoeba 每 10 句、PTT 每 100 行留一句不拿來統計，另外寫到 IME_BI_HOLDOUT_OUT，
   之後把那些句子轉成拼音打回去，看第一候選對不對（沒看過的句子才算數）。 */
const HOLD = num("IME_BI_HOLDOUT", 0), held = [];
const PEN_WORD = 6;                            // 跟 zh.js 一樣：每多一個詞多一點代價

const require = createRequire(import.meta.url);
const core = require("../../os/ime/ime.js"), Z = require("../../os/ime/zh.js");
const zhFile = join(HERE, "../../os/ime/data/zh.bin");
const zhRaw = gunzipSync(readFileSync(zhFile).subarray(8));
const lex = Z.open(core.unpack(zhRaw.buffer.slice(zhRaw.byteOffset, zhRaw.byteOffset + zhRaw.byteLength)));

/* ---------- 詞庫：寫法 → 編號（同一個寫法的不同讀音算同一個詞） ---------- */
const idOf = new Map(), texts = [], minCost = [], entryId = new Int32Array(lex.W), pre = new Set();
for (let g = 0; g < lex.G; g++) for (let j = 0; j < lex.gcnt[g]; j++) {
  const wi = lex.wstart[g] + j, t = lex.text(g, j), c = lex.cost[wi];
  let id = idOf.get(t);
  if (id === undefined) { id = texts.length; idOf.set(t, id); texts.push(t); minCost.push(c); for (let L = 2; L <= t.length; L++) pre.add(t.slice(0, L)); }
  else if (c < minCost[id]) minCost[id] = c;
  entryId[wi] = id;
}
const N = texts.length, BOS = N, M = N + 1;

/* ---------- 不收的詞與搭配（zh-bi-skip.txt：粗話、罵人的話、看板上的政治人物與黑話）----------
   照樣打得出來，只是不讓上下文去推它、也不會出現在聯想詞。一行一個詞＝整個詞不收；一行兩個詞＝只有這一對不收。 */
const skipId = new Uint8Array(N), skipPairText = [];
for (const l of readFileSync(join(HERE, "zh-bi-skip.txt"), "utf8").split(/\r?\n/)) {
  const w = l.replace(/#.*/, "").trim().split(/\s+/);
  if (w.length === 2) skipPairText.push(w); else if (w[0] && idOf.has(w[0])) skipId[idOf.get(w[0])] = 1;
}
/* ---------- 算成同一個詞的寫法：統計併在一起、共用同一份搭配資料（誰排前面仍然照詞庫的詞頻） ----------
   他／她、你／妳：光看前後的詞分不出來，各算各的只會讓「她」沒道理地冒出來 → 一律併到 他、你（含 她們、妳的…）。
   週／周、台／臺：同一個詞的兩種寫法（週末＝周末、台灣＝臺灣），併到詞庫裡比較常用的那個；只管兩個字以上的詞（單字的 周 是姓、週 是星期）。 */
const same = new Int32Array(N); for (let i = 0; i < N; i++) same[i] = i;
for (const [keep, alt, fixed] of [["他", "她", true], ["你", "妳", true], ["週", "周", false], ["台", "臺", false]]) {
  for (let i = 0; i < N; i++) {
    const t = texts[i];
    if (fixed) { if (t.includes(alt)) { const o = idOf.get(t.split(alt).join(keep)); if (o !== undefined) same[i] = o; } }
    else if (t.length >= 2 && t.includes(alt)) { const o = idOf.get(t.split(alt).join(keep)); if (o !== undefined) { if (minCost[o] <= minCost[i]) same[i] = o; else same[o] = i; } }
  }
}
const skipPair = new Set();
for (const [a, b] of skipPairText) if (idOf.has(a) && idOf.has(b)) skipPair.add(same[idOf.get(a)] * M + same[idOf.get(b)]);

/* ---------- OpenCC：簡→繁、台灣異體字 ---------- */
const read = (f) => readFileSync(join(SRC, f), "utf8");
function occ(name, all) {
  const m = new Map(); let max = 1;
  for (const l of read("opencc-data/package/data/" + name + ".txt").split(/\r?\n/)) {
    if (!l || l[0] === "#") continue;
    const [k, v] = l.split("\t"); if (!v) continue;
    m.set(k, all ? v.split(" ") : v.split(" ")[0]); if (k.length > max) max = k.length;
  }
  m.max = max; return m;
}
const STc = occ("STCharacters", true), STp = occ("STPhrases"), TWv = occ("TWVariants"), TSc = occ("TSCharacters", true);
function mm(text, dicts) {   // 正向最長比對（跟 build-zh.mjs 同一個）
  let out = "", i = 0;
  while (i < text.length) {
    let hit = null, n = 0;
    for (const d of dicts) for (let L = Math.min(d.max, text.length - i); L > n; L--) { const v = d.get(text.substr(i, L)); if (v !== undefined) { hit = Array.isArray(v) ? v[0] : v; n = L; break; } }
    if (hit === null) { out += text[i]; i++; } else { out += hit; i += n; }
  }
  return out;
}
const twVar = (t) => { let o = ""; for (const c of t) o += TWv.get(c) || c; return o; };
/* 只有簡體才有的字／只有繁體才有的字：用來判斷一句是簡體還是繁體 */
const onlyS = new Set(), onlyT = new Set();
for (const [s, ts] of STc) if (!ts.includes(s)) onlyS.add(s);
for (const [t, ss] of TSc) if (!ss.includes(t)) onlyT.add(t);
function toLex(line) {   // 一句 → 詞庫的寫法
  let s = 0, t = 0;
  for (const c of line) { if (onlyS.has(c)) s++; else if (onlyT.has(c)) t++; }
  return twVar(s > t ? mm(line, [STp, STc]) : line);
}

/* ---------- 句子 ---------- */
const isHan = (c) => (c >= 0x4e00 && c <= 0x9fff) || (c >= 0x3400 && c <= 0x4dbf);
const BREAK = /[\s，。、！？；：,.!?;:~～…‧·「」『』（）()《》〈〉【】"'“”‘’\-—_／/\\|]/;   // 這些後面算「一句的開頭」
const ptt = [], tat = [];
{ /* PTT：每行「標題,推文」。標題的固定句型（有沒有…的八卦／的卦／的掛）拿掉；逗號、引號本來就當成斷句，不必真的解析 CSV */
  const all = read("ptt-gossiping/Gossiping-QA-Dataset-2_0.csv").split("\n");
  for (let i = 1; i < all.length; i++) {
    let l = all[i]; if (!l) continue;
    if (l.endsWith(",沒有資料")) l = l.slice(0, -5);
    l = twVar(l.replace(/的?八卦|的[卦掛](?![一-鿿])/g, " "));
    if (HOLD && i % (HOLD * 10) === 0) held.push("P\t" + l); else ptt.push(l);
  }
}
{
  const all = gunzipSync(readFileSync(join(SRC, "tatoeba-cmn/cmn.txt.gz"))).toString("utf8").split("\n");
  for (let i = 0; i < all.length; i++) {
    if (!all[i]) continue;
    const l = toLex(all[i]);
    if (HOLD && i % HOLD === 0) held.push("T\t" + l); else tat.push(l);
  }
}
if (HOLD) writeFileSync(process.env.IME_BI_HOLDOUT_OUT, held.join("\n") + "\n");

/* ---------- 斷詞＋計數 ----------
   斷詞只看詞頻（代價＋每個詞固定的 PEN_WORD 加起來最小），跟沒有搭配資料時打字的切法一樣。
   試過「用第一遍數出來的搭配再斷一次、重數」：留下來的句子上沒有差別（Tatoeba −0.1、PTT ＋0.3 個百分點），所以只跑一遍。 */
const uni = new Float64Array(M);                 // 每個詞（與句首）出現幾次
/* 每一對一個數字（前詞 × M ＋ 後詞），最後排序再數。PTT 與 Tatoeba 各一疊：門檻看真的出現幾次，Tatoeba 的權重之後再乘 */
const K_PTT = { a: new Float64Array(1 << 22), n: 0 }, K_TAT = { a: new Float64Array(1 << 22), n: 0 };
const pushPair = (K, x, y) => { if (skipPair.has(x * M + y)) return; if (K.n === K.a.length) { const b = new Float64Array(K.a.length * 2); b.set(K.a); K.a = b; } K.a[K.n++] = x * M + y; };
let cap = 64, best = new Float64Array(cap), backL = new Uint8Array(cap), wordId = new Int32Array(cap), seg = new Int32Array(cap);
const stats = { runs: 0, tokens: 0, oov: 0, han: 0 };
const ctxId = (id) => (id < 0 || skipId[id] ? -1 : same[id]);   // 拿來計數的編號（不收的詞＝-1）
/* text[a,b) 全是漢字 */
function run(text, a, b, bos, K, w) {
  const n = b - a;
  if (n + 1 > cap) { cap = (n + 1) * 2; best = new Float64Array(cap); backL = new Uint8Array(cap); wordId = new Int32Array(cap); seg = new Int32Array(cap); }
  best.fill(Infinity, 1, n + 1); best[0] = 0;
  for (let i = 0; i < n; i++) {
    const s = best[i];
    for (let L = 1; L <= 8 && i + L <= n; L++) {
      const sub = L === 1 ? text[a + i] : text.substr(a + i, L);
      if (L > 1 && !pre.has(sub)) break;
      const id = idOf.get(sub);
      if (id === undefined && L > 1) continue;
      const c = s + (id === undefined ? 300 : minCost[id]) + PEN_WORD;   // 詞庫沒有的單字：很貴，而且斷開上下文
      if (c < best[i + L]) { best[i + L] = c; backL[i + L] = L; wordId[i + L] = id === undefined ? -1 : id; }
    }
  }
  let k = 0;
  for (let p = n; p > 0; p -= backL[p]) seg[k++] = wordId[p];
  stats.runs++; stats.han += n;
  let prev = bos ? BOS : -1;
  if (bos) uni[BOS] += w;
  for (let x = k - 1; x >= 0; x--) {
    stats.tokens++; if (seg[x] < 0) stats.oov++;
    const id = ctxId(seg[x]);
    if (id >= 0) { uni[id] += w; if (prev >= 0) pushPair(K, prev, id); }
    prev = id;
  }
}
function feed(line, K, w) {
  let i = 0, bos = true; const n = line.length;
  while (i < n) {
    const c = line.charCodeAt(i);
    if (!isHan(c)) { bos = BREAK.test(line[i]); i++; continue; }   // 英文、數字、其他符號後面：不知道前面是什麼，不算句首
    let j = i + 1; while (j < n && isHan(line.charCodeAt(j))) j++;
    run(line, i, j, bos, K, w);
    bos = false; i = j;
  }
}
for (const l of ptt) feed(l, K_PTT, 1);
for (const l of tat) feed(l, K_TAT, W_TATOEBA);

/* 數每一對出現幾次 → 算加分 → 挑要留的。
   加分的「剩下的份」rest[前] = 1 − Σ(這個前詞留下來的每一對的份)：先用全部夠格的對估一次、挑出要留的，再用真的留下來的重算一次。 */
const ref = (b) => Math.exp(-minCost[b] / 10);   // 「一般的詞頻」＝詞庫（zh.bin）裡這個詞的代價換回機率
const share = (p) => (p.c - DISCOUNT) / uni[p.a];
const rest = new Float64Array(M);
const score = (list) => {
  rest.fill(1); for (const p of list) rest[p.a] -= share(p);
  for (const p of list) p.bonus = Math.min(MAX_BONUS, STEP * Math.round(10 * Math.log(1 + SCALE * share(p) / (Math.max(rest[p.a], REST_MIN) * ref(p.b))) / STEP));
};
const outOf = (id) => Math.round(-10 * Math.log(Math.max(rest[id], REST_MIN)));
const sp = K_PTT.a.subarray(0, K_PTT.n).sort(), st = K_TAT.a.subarray(0, K_TAT.n).sort();
let cand = [], distinct = 0; const hist = [0, 0, 0, 0, 0, 0];
for (let i = 0, j = 0; i < sp.length || j < st.length;) {
  const key = i < sp.length && (j >= st.length || sp[i] <= st[j]) ? sp[i] : st[j];
  let np = 0, nt = 0;
  while (i < sp.length && sp[i] === key) { i++; np++; }
  while (j < st.length && st[j] === key) { j++; nt++; }
  const n = np + nt, a = Math.floor(key / M), b = key - a * M;
  distinct++; [2, 3, 5, 10, 30, 100].forEach((t, x) => { if (n >= t) hist[x]++; });
  if (n >= MIN_COUNT) cand.push({ a, b, c: np + nt * W_TATOEBA, bonus: 0 });   // c＝加權後的次數
}
score(cand);
let pairs = cand.filter((p) => p.bonus >= MIN_BONUS); cand = null;
const before = pairs.length;
pairs.sort((x, y) => y.c - x.c || y.bonus - x.bonus || x.a - y.a || x.b - y.b);   // 位置不夠時先留出現次數多的
if (pairs.length > MAX_PAIRS) pairs.length = MAX_PAIRS;
const cut = pairs.length ? pairs[pairs.length - 1].c : 0;
score(pairs);
pairs = pairs.filter((p) => p.bonus > 0);

/* ---------- 詞表：有出現在留下來的對裡的詞，照語料裡的次數排（常用的編號小，檔案比較好壓） ---------- */
const used = new Uint8Array(M), freq = new Float64Array(M);
for (const p of pairs) { used[p.a] = 1; used[p.b] = 1; }
for (let i = 0; i < M; i++) freq[i] = uni[i];
const order = []; for (let i = 0; i < N; i++) if (used[i]) order.push(i);
order.sort((x, y) => freq[y] - freq[x] || (texts[x] < texts[y] ? -1 : 1));
if (order.length + 2 > 65535) throw new Error("詞太多（" + order.length + "），編號放不進 16 位元：把 IME_BI_MAX_PAIRS 調小");
const vidOf = new Int32Array(M); vidOf[BOS] = 1;   // 0＝沒有；1＝句首；2 起＝詞
order.forEach((id, x) => { vidOf[id] = x + 2; });
for (let i = 0; i < N; i++) if (same[i] !== i) vidOf[i] = vidOf[same[i]];
const V = order.length + 2;
/* 詞庫的第幾筆 → 詞的編號：只存有編號的那些筆（位置存「跟上一個差多少」，可變長度：小於 128 的一個位元組） */
const vpos = [], vids = [];
for (let wi = 0, last = 0; wi < lex.W; wi++) {
  const v = vidOf[entryId[wi]]; if (!v) continue;
  let d = wi - last; last = wi;
  while (d >= 128) { vpos.push((d & 127) | 128); d >>>= 7; }
  vpos.push(d); vids.push(v);
}
const rows = new Array(V).fill(null);
for (const p of pairs) { const r = vidOf[p.a]; (rows[r] || (rows[r] = [])).push([vidOf[p.b], p.bonus]); }
/* 每一列（同一個前詞）照後詞的編號排，存「跟前一個差多少」，低位元組與高位元組分開放：數字小、同類的放一起，壓得比較小 */
const rowN = new Uint16Array(V), w2lo = new Uint8Array(pairs.length), w2hi = new Uint8Array(pairs.length), bon = new Uint8Array(pairs.length), out = new Uint8Array(V);
out[1] = outOf(BOS);
order.forEach((id, x) => { out[x + 2] = outOf(id); });
let k = 0;
for (let r = 0; r < V; r++) {
  const row = rows[r]; if (!row) continue;
  row.sort((x, y) => x[0] - y[0]);
  rowN[r] = row.length;
  let last = 0;
  for (const [b, s] of row) { const d = b - last; w2lo[k] = d & 255; w2hi[k] = d >> 8; bon[k] = s / STEP; last = b; k++; }
}
const meta = {
  kind: "zh-bi", v: 1, pairs: pairs.length, vocab: V, bos: 1, step: STEP, maxBonus: MAX_BONUS,
  lex: { words: lex.W, groups: lex.G, sig: lex.sig() },   // 對應哪一份 zh.bin：對不上就不用（退回只看詞頻）
  build: { scale: SCALE, minCount: MIN_COUNT, minBonus: MIN_BONUS, discount: DISCOUNT, tatoebaWeight: W_TATOEBA },
  note: "詞與詞的搭配分數。統計自 PTT 中文語料（zake7749/Gossiping-Chinese-Corpus，Apache-2.0）與 Tatoeba 中文例句（tatoeba.org，CC BY 2.0 FR）；只有分數，沒有句子。詳見 docs/ime.md",
};
const size = pack(OUT, meta, { vpos: Uint8Array.from(vpos), vids: Uint16Array.from(vids), rowN, out, w2lo, w2hi, bon });
console.log(`zh-bi.bin：${pairs.length} 對（${V - 2} 個詞＋句首）`);
console.log(`  語料：PTT ${ptt.length} 行、Tatoeba ${tat.length} 句（一句當 ${W_TATOEBA} 句）；漢字 ${stats.han}、詞 ${stats.tokens}（詞庫沒有的單字 ${stats.oov}）`);
console.log(`  不同的對 ${distinct}（出現 ≥2／3／5／10／30／100 次：${hist.join("／")}）；夠格的 ${before} 對，留下出現 ≥${cut} 次的 ${pairs.length} 對`);
console.log(`  大小：原始 ${kb(size.raw)} → 壓縮後 ${kb(size.gz)}`);
if (process.argv.includes("--show")) {   // 看幾個常用詞後面最常接什麼（檢查用）
  const name = (v) => (v === 1 ? "〈句首〉" : texts[order[v - 2]]);
  for (const w of (process.env.IME_BI_SHOW || "〈句首〉 我 在 再 的 得 他 她 已經 以後").split(" ")) {
    const r = w === "〈句首〉" ? 1 : vidOf[idOf.get(w) ?? -1] || 0, row = rows[r];
    console.log(`  ${w} →`, row ? row.slice().sort((x, y) => y[1] - x[1]).slice(0, 14).map((x) => name(x[0]) + x[1]).join(" ") : "（沒有）");
  }
}
