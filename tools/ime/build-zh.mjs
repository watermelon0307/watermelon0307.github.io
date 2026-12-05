#!/usr/bin/env node
/* 建中文詞庫（拼音、注音、手寫的聯想詞共用）→ os/ime/data/zh.bin
   用法：node tools/ime/build-zh.mjs [來源快取資料夾]     （先跑 fetch.mjs）
   來源（授權見 docs/ime.md）
     jieba dict.txt（MIT）            詞與詞頻（簡體）；dict.txt.big 只拿來補台灣才有的詞
     OpenCC 字典（Apache-2.0）        簡→繁（詞組優先，所以 头发→頭髮、发展→發展）、台灣異體字與台灣用詞
     Unihan（Unicode License）        單字讀音（kMandarin／kXHC1983／kTGHZ2013／kHanyuPinlu）
     pinyin-data（MIT）               單字讀音的預設順序
     phrase-pinyin-data 的 pinyin.txt（MIT）  多音字詞的讀音（不用 large_pinyin.txt：那份混了 CC-CEDICT〔CC BY-SA〕與漢典的資料）
     zh-extra.txt（本專案自己寫的）   聊天用語與台灣用詞的頻率補充
     zh-colloc.txt（本專案自己寫的）  常見搭配（想喝、寫完、一杯…）：前半 × 後半 展開成詞
   詞庫裡存的是「繁體（台灣字形）」；簡體輸出＝逐字對照（t2s）＋少數例外表，在這裡就算好，不是執行時亂猜。 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pack, kb } from "./lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(process.argv[2] || join(HERE, ".cache"));
const OUT = join(HERE, "../../os/ime/data/zh.bin");
const read = (f) => readFileSync(join(SRC, f), "utf8");
const lines = (f) => read(f).split(/\r?\n/);
const HAN = /^[一-鿿㐀-䶿]+$/;
const MAXLEN = 8;
const MIN_FREQ = +(process.env.IME_ZH_MIN_FREQ || 4);

/* ---------- 音節表 ---------- */
export const SYLLABLES = ("a ai an ang ao ba bai ban bang bao bei ben beng bi bian biao bie bin bing bo bu ca cai can cang cao ce cen ceng cha chai chan chang chao che chen cheng chi chong chou chu chua chuai chuan chuang chui chun chuo ci cong cou cu cuan cui cun cuo " +
  "da dai dan dang dao de dei den deng di dia dian diao die ding diu dong dou du duan dui dun duo e ei en eng er fa fan fang fei fen feng fo fou fu ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo " +
  "ha hai han hang hao he hei hen heng hong hou hu hua huai huan huang hui hun huo ji jia jian jiang jiao jie jin jing jiong jiu ju juan jue jun ka kai kan kang kao ke kei ken keng kong kou ku kua kuai kuan kuang kui kun kuo " +
  "la lai lan lang lao le lei leng li lia lian liang liao lie lin ling liu lo long lou lu luan lun luo lv lve ma mai man mang mao me mei men meng mi mian miao mie min ming miu mo mou mu " +
  "na nai nan nang nao ne nei nen neng ni nian niang niao nie nin ning niu nong nou nu nuan nun nuo nv nve o ou pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu " +
  "qi qia qian qiang qiao qie qin qing qiong qiu qu quan que qun ran rang rao re ren reng ri rong rou ru rua ruan rui run ruo sa sai san sang sao se sen seng sha shai shan shang shao she shei shen sheng shi shou shu shua shuai shuan shuang shui shun shuo si song sou su suan sui sun suo " +
  "ta tai tan tang tao te tei teng ti tian tiao tie ting tong tou tu tuan tui tun tuo wa wai wan wang wei wen weng wo wu xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun " +
  "ya yan yang yao ye yi yin ying yo yong you yu yuan yue yun za zai zan zang zao ze zei zen zeng zha zhai zhan zhang zhao zhe zhei zhen zheng zhi zhong zhou zhu zhua zhuai zhuan zhuang zhui zhun zhuo zi zong zou zu zuan zui zun zuo").split(" ");
const SID = new Map(SYLLABLES.map((s, i) => [s, i + 1]));   // 音節編號從 1 開始

/* ---------- 拼音字串 → [音節, 聲調 1–5] ---------- */
const TM = {};
[["a", "āáǎà"], ["e", "ēéěè"], ["i", "īíǐì"], ["o", "ōóǒò"], ["u", "ūúǔù"], ["v", "ǖǘǚǜ"], ["n", "\u0000ńňǹ"], ["m", "\u0000ḿ\u0000\u0000"]].forEach(([b, s]) => [...s].forEach((c, i) => { if (c !== "\u0000") TM[c] = [b, i + 1]; }));
const FIX = { ng: "en", n: "en", hng: "heng", lue: "lve", nue: "nve", e5: "e" };
function parsePy(raw) {
  let s = "", tone = 5;
  const m = /^([a-zü]+)([1-5])$/.exec(raw);
  if (m) { s = m[1].replace(/ü/g, "v"); tone = +m[2]; }
  else for (const ch of raw.normalize("NFC")) {
    if (TM[ch]) { s += TM[ch][0]; tone = TM[ch][1]; }
    else if (ch === "ü") s += "v";
    else if (ch === "ê") s += "ei";
    else if (ch >= "a" && ch <= "z") s += ch;
    else if (ch === "̄" || ch === "́" || ch === "̌" || ch === "̀") tone = { "̄": 1, "́": 2, "̌": 3, "̀": 4 }[ch];
    else return null;
  }
  s = s.replace(/^([jqxy])v/, "$1u");
  if (FIX[s]) s = FIX[s];
  return SID.has(s) ? [s, tone] : null;
}

/* ---------- Unihan 與 pinyin-data：單字讀音 ---------- */
const uni = new Map();   // 字 → { man: [cn, tw?], modern: Set("syl tone"), pinlu: Map("syl tone" → 次數) }
const U = (c) => { let o = uni.get(c); if (!o) uni.set(c, (o = { man: [], modern: new Set(), pinlu: new Map() })); return o; };
for (const l of lines("unihan/Unihan_Readings.txt")) {
  if (l[0] !== "U") continue;
  const [cp, field, val] = l.split("\t");
  const code = parseInt(cp.slice(2), 16); if (code > 0xffff) continue;
  const c = String.fromCharCode(code);
  if (field === "kMandarin") val.split(" ").forEach((p) => { const r = parsePy(p); if (r) { U(c).man.push(r.join(" ")); U(c).modern.add(r.join(" ")); } });
  else if (field === "kXHC1983" || field === "kTGHZ2013") val.split(" ").forEach((x) => { const p = x.split(":")[1]; if (!p) return; p.split(",").forEach((q) => { const r = parsePy(q); if (r) U(c).modern.add(r.join(" ")); }); });
  else if (field === "kHanyuPinlu") val.split(" ").forEach((x) => { const m = /^(.+)\((\d+)\)$/.exec(x); if (!m) return; const r = parsePy(m[1]); if (r) { U(c).pinlu.set(r.join(" "), +m[2]); U(c).modern.add(r.join(" ")); } });
}
const pdata = new Map();   // 字 → ["syl tone", …]（pinyin-data 的順序）
for (const l of lines("pinyin-data/pinyin.txt")) {
  const m = /^U\+([0-9A-F]+): ([^#]+)/.exec(l); if (!m) continue;
  const code = parseInt(m[1], 16); if (code > 0xffff) continue;
  const rs = m[2].trim().split(",").map(parsePy).filter(Boolean).map((r) => r.join(" "));
  if (rs.length) pdata.set(String.fromCharCode(code), [...new Set(rs)]);
}
/* 本專案自己補的：語氣詞等字典讀音不合打字習慣的字（預設讀音） */
const CHAR_FIX = { 嗯: "en 5", 喔: "o 5", 哦: "o 2", 噢: "o 1", 欸: "ei 2", 誒: "ei 2", 唷: "yo 1", 喲: "yo 1", 妳: "ni 3", 齁: "hou 1", 蛤: "ha 2", 咧: "lie 5", 囉: "luo 5", 啦: "la 5", 嗎: "ma 5", 呢: "ne 5", 吧: "ba 5", 嘛: "ma 5", 耶: "ye 5", 的: "de 5", 了: "le 5", 著: "zhe 5", 們: "men 5", 麼: "me 5", 掰: "bai 1", 嗨: "hai 1", 睏: "kun 4", 啥: "sha 2", 誰: "shei 2" };
const charDef = (c) => CHAR_FIX[c] || (uni.get(c) && uni.get(c).man[0]) || (pdata.get(c) && pdata.get(c)[0]) || null;

/* 台灣讀音（本專案自己整理的小表）：[字, 大陸讀音, 台灣讀音]。音節不同的會多做一筆詞（打 ㄌㄜˋ ㄙㄜˋ 也出「垃圾」）；
   只差聲調的加進單字讀音（多字詞的聲調本來就是「不合只扣分、不排除」）。 */
const TW_ALT = ("垃 la1 le4,圾 ji1 se4,液 ye4 yi4,蝸 wo1 gua1,攜 xie2 xi1,酵 jiao4 xiao4,暫 zan4 zhan4,曝 bao4 pu4,熟 shu2 shou2,血 xue4 xie3,剝 bo1 bao1,薄 bo2 bao2,削 xue1 xiao1,堤 di1 ti2,淆 xiao2 yao2,劣 lie4 lve4,和 he2 han4," +
  "企 qi3 qi4,期 qi1 qi2,夕 xi1 xi4,惜 xi1 xi2,息 xi1 xi2,昔 xi1 xi2,熄 xi1 xi2,媳 xi2 xi2,錫 xi1 xi2,擊 ji1 ji2,績 ji4 ji1,跡 ji4 ji1,蹟 ji4 ji1,寂 ji4 ji2,究 jiu1 jiu4,突 tu1 tu2,質 zhi4 zhi2,髮 fa4 fa3,亞 ya4 ya3,俄 e2 e4,儲 chu3 chu2," +
  "擁 yong1 yong3,偽 wei3 wei4,帆 fan1 fan2,諷 feng3 feng4,綜 zong1 zong4,椰 ye1 ye2,淑 shu1 shu2,叔 shu1 shu2,菌 jun1 jun4,築 zhu4 zhu2,微 wei1 wei2,危 wei1 wei2,薇 wei1 wei2,巍 wei1 wei2,識 shi2 shi4,骨 gu3 gu2,萎 wei3 wei1,紊 wen3 wen4,穴 xue2 xue4,頗 po1 po3,剖 pou1 pou3,檔 dang4 dang3,誰 shui2 shei2")
  .split(",").map((x) => { const [c, a, b] = x.split(" "); return [c, parsePy(a).join(" "), parsePy(b).join(" ")]; });
const twAlt = new Map(); for (const [c, a, b] of TW_ALT) twAlt.set(c, [a, b]);
for (const [c, o] of uni) if (o.man.length > 1 && !twAlt.has(c) && o.man[1] !== o.man[0]) twAlt.set(c, [o.man[0], o.man[1]]);   // Unihan kMandarin 的第二個值＝台灣偏好的讀音

/* ---------- 詞的讀音（phrase-pinyin-data 的 pinyin.txt） ---------- */
const phr = new Map();
for (const l of lines("phrase-pinyin-data/pinyin.txt")) {
  if (!l || l[0] === "#") continue;
  const i = l.indexOf(": "); if (i < 0) continue;
  const w = l.slice(0, i); if (!HAN.test(w)) continue;
  const ps = l.slice(i + 2).trim().split(/\s+/).map(parsePy);
  if (ps.length === w.length && ps.every(Boolean)) phr.set(w, ps.map((r) => r.join(" ")));
}

/* ---------- OpenCC ---------- */
function occ(name, all) {
  const m = new Map(); let max = 1;
  for (const l of lines("opencc-data/package/data/" + name + ".txt")) {
    if (!l || l[0] === "#") continue;
    const [k, v] = l.split("\t"); if (!v) continue;
    m.set(k, all ? v.split(" ") : v.split(" ")[0]); if (k.length > max) max = k.length;
  }
  m.max = max; return m;
}
const STc = occ("STCharacters", true), STp = occ("STPhrases"), TWv = occ("TWVariants"), TWp = occ("TWPhrases"), TSc = occ("TSCharacters");
const TWvRev = occ("TWVariantsRev");
function mm(text, dicts) {   // 正向最長比對
  let out = "", i = 0;
  while (i < text.length) {
    let hit = null, n = 0;
    for (const d of dicts) for (let L = Math.min(d.max, text.length - i); L > n; L--) { const v = d.get(text.substr(i, L)); if (v !== undefined) { hit = Array.isArray(v) ? v[0] : v; n = L; break; } }
    if (hit === null) { out += text[i]; i++; } else { out += hit; i += n; }
  }
  return out;
}
const twVar = (t) => [...t].map((c) => TWv.get(c) || c).join("");
const s2t = (s) => mm(s, [STp, STc]);
const t2sChar = (c) => { const v = TWvRev.get(c) || c; return TSc.get(v) || TSc.get(c) || v; };

/* ---------- jieba ---------- */
const sFreq = new Map(); let total = 0;
for (const l of lines("jieba/dict.txt")) { const [w, f] = l.split(" "); if (!w) continue; total += +f; if (HAN.test(w) && w.length <= MAXLEN) sFreq.set(w, +f); }

const words = new Map();   // 繁體詞 → { s, f, tw, py }
const addWord = (t, s, f, tw, py) => { const o = words.get(t); if (!o) words.set(t, { s, f, tw: !!tw, py: py || null }); else { if (f > o.f) { o.f = f; if (!tw) { o.s = s; o.tw = false; } } if (py) o.py = py; } };
for (const [s, f] of sFreq) {
  if (s.length < 2) continue;
  if (f < MIN_FREQ && !phr.has(s)) continue;
  const t0 = s2t(s), t = twVar(t0);
  if (t.length !== s.length) continue;
  addWord(t, s, f, false);
  const t1 = twVar(mm(t0, [TWp]));
  if (t1 !== t && t1.length === s.length && HAN.test(t1)) addWord(t1, s, f, true);   // 台灣用詞（軟件→軟體）：簡體輸出時不出
}
/* dict.txt.big 裡台灣才有的詞（便當、捷運…） */
let native = 0;
for (const l of lines("jieba/dict.txt.big")) {
  const [w, f] = l.split(" "); if (!w || w.length < 2 || w.length > MAXLEN || !HAN.test(w) || sFreq.has(w)) continue;
  const t = twVar(w); if (words.has(t)) continue;
  const s = [...t].map(t2sChar).join("");
  if (sFreq.has(s) || +f < MIN_FREQ) continue;
  addWord(t, s, +f, false); native++;
}
/* 補充表 */
const extraPy = new Map(); let extraN = 0;
for (const l of readFileSync(join(HERE, "zh-extra.txt"), "utf8").split(/\r?\n/)) {
  if (!l || l[0] === "#") continue;
  const p = l.trim().split(/\s+/), t = p[0], f = +p[1];
  if (!HAN.test(t) || !(f > 0)) throw new Error("zh-extra.txt 這行看不懂：" + l);
  let py = null;
  if (p.length > 2) { py = p.slice(2).map(parsePy); if (py.length !== t.length || !py.every(Boolean)) throw new Error("zh-extra.txt 拼音不對：" + l); py = py.map((r) => r.join(" ")); }
  extraN++;
  if (t.length === 1) { extraPy.set(t, { f, py: py && py[0] }); continue; }
  addWord(t, [...t].map(t2sChar).join(""), f, false, py);
}
/* 臺／台：兩種寫法都留（台 排前面一點） */
for (const [t, o] of [...words]) if (t.includes("臺")) { const v = t.replace(/臺/g, "台"); if (!words.has(v)) addWord(v, o.s, Math.round(o.f * 1.2), o.tw, o.py); }

/* ---------- 詞的讀音 ---------- */
function wordPy(t, s) {
  const direct = phr.get(s) || phr.get(t); if (direct) return direct;
  const out = [];
  for (let i = 0; i < t.length;) {
    let hit = null, n = 0;
    for (let L = Math.min(4, t.length - i); L >= 2; L--) { const v = phr.get(s.substr(i, L)) || phr.get(t.substr(i, L)); if (v) { hit = v; n = L; break; } }
    if (hit) { out.push(...hit); i += n; } else { const r = charDef(t[i]) || charDef(s[i]); if (!r) return null; out.push(r); i++; }
  }
  return out;
}
let noPy = 0;
for (const [t, o] of [...words]) { if (!o.py) o.py = wordPy(t, o.s); if (!o.py) { words.delete(t); noPy++; } }

/* ---------- 常見搭配（zh-colloc.txt）：前半 × 後半 展開成詞 ---------- */
let collocN = 0;
{
  const tok = (x) => {   // "還:hai2" → { t: "還", py: ["hai 2"] }；沒註明讀音就查詞庫／字典
    const [t, ann] = x.split(":");
    let py = null;
    if (ann) { py = ann.split(",").map(parsePy); if (py.length !== t.length || !py.every(Boolean)) throw new Error("zh-colloc.txt 讀音不對：" + x); py = py.map((r) => r.join(" ")); }
    else py = (words.get(t) && words.get(t).py) || wordPy(t, [...t].map(t2sChar).join(""));
    if (!HAN.test(t) || !py) throw new Error("zh-colloc.txt 這個字看不懂或沒有讀音：" + x);
    return { t, py };
  };
  for (const l of readFileSync(join(HERE, "zh-colloc.txt"), "utf8").split(/\r?\n/)) {
    if (!l.trim() || l[0] === "#") continue;
    const p = l.split("|").map((x) => x.trim()); const f = +p[0];
    if (p.length !== 3 || !(f > 0)) throw new Error("zh-colloc.txt 這行看不懂：" + l.slice(0, 40));
    const A = p[1].split(/\s+/).map(tok), B = p[2].split(/\s+/).map(tok);
    for (const a of A) for (const b of B) {
      const t = a.t + b.t; if (t.length > MAXLEN || a.t === b.t) continue;
      const o = words.get(t), ff = Math.max(30, Math.round(f * Math.pow(0.3, t.length - 2)));   // 越長打越多折
      if (o) { if (ff > o.f) o.f = ff; continue; }
      words.set(t, { s: [...t].map(t2sChar).join(""), f: ff, tw: false, py: a.py.concat(b.py) }); collocN++;
    }
  }
}

/* ---------- 單字 ---------- */
const inWord = new Map(), attest = new Map();   // 字 → 出現在詞裡的頻率；"字 syl tone" → 頻率
for (const [t, o] of words) for (let i = 0; i < t.length; i++) { inWord.set(t[i], (inWord.get(t[i]) || 0) + o.f); const k = t[i] + " " + o.py[i]; attest.set(k, (attest.get(k) || 0) + o.f); }
const alone = new Map();   // 繁體字 → 單獨成詞的頻率
for (const [s, f] of sFreq) {
  if (s.length !== 1) continue;
  const ts = [...new Set((STc.get(s) || [s]).map((c) => TWv.get(c) || c))];
  const w = ts.map((c, i) => (inWord.get(c) || 0) + (i === 0 ? 1 : 0)), sum = w.reduce((a, b) => a + b, 0);
  ts.forEach((c, i) => alone.set(c, (alone.get(c) || 0) + f * w[i] / sum));
}
for (const [c, o] of extraPy) alone.set(c, Math.max(alone.get(c) || 0, o.f));
const chars = [];   // { c, r: "syl tone", score }
const charSet = new Set([...alone.keys(), ...inWord.keys()]);
for (const c of charSet) {
  const def = (extraPy.get(c) && extraPy.get(c).py) || charDef(c); if (!def) continue;
  const u = uni.get(c), rs = new Map();
  const base = (alone.get(c) || 0) + 0.03 * (inWord.get(c) || 0) + 0.5;
  rs.set(def, 1);
  const cand = new Set([def, ...(u ? u.modern : [])]);
  for (const r of pdata.get(c) || []) if (attest.has(c + " " + r)) cand.add(r);
  let sum = 0; const w = new Map();
  for (const r of cand) {
    const a = (attest.get(c + " " + r) || 0) + (u && u.pinlu.get(r) ? u.pinlu.get(r) * 20 : 0);
    const x = r === def ? Math.max(a, 1) * 3 + (alone.get(c) || 0) : a > 0 ? a : 0;
    w.set(r, x); sum += x;
  }
  for (const r of cand) { const share = Math.max(w.get(r) / sum, 0.004); chars.push({ c, r, score: base * share }); }
  const alt = twAlt.get(c);
  if (alt && !cand.has(alt[1])) { const share = Math.max((w.get(alt[0]) || 0) / sum, 0.004) * 0.6; chars.push({ c, r: alt[1], score: base * share, alt: true }); }
}

/* ---------- 編碼 ---------- */
const cost = (f) => Math.max(1, Math.min(255, Math.round(-Math.log(f / total) * 10)));
/* 很少見的詞（語料裡只出現幾次）再多扣一點：整句轉換時，兩個常用字不該輸給一個冷僻詞（太＋感謝 vs 太乾＋斜睨） */
const rareCost = (f) => Math.min(255, cost(f) + (f <= 5 ? 12 : f <= 20 ? 6 : 0));
const entries = [];   // { key: [ids], t, tones: [], cost, flag, s }
const sylId = (r) => SID.get(r.split(" ")[0]), toneOf = (r) => +r.split(" ")[1];
let altN = 0;
for (const [t, o] of words) {
  const ids = o.py.map(sylId), tones = o.py.map(toneOf);
  entries.push({ key: ids, t, tones, cost: rareCost(o.f), tw: o.tw, s: o.s });
  /* 台灣讀音（音節不同的）另外一筆 */
  let changed = false; const py2 = o.py.map((r, i) => { const a = twAlt.get(t[i]); if (a && a[0] === r && a[1].split(" ")[0] !== r.split(" ")[0]) { changed = true; return a[1]; } return r; });
  if (changed) { entries.push({ key: py2.map(sylId), t, tones: py2.map(toneOf), cost: rareCost(o.f), tw: o.tw, s: o.s, alt: true }); altN++; }
}
for (const x of chars) entries.push({ key: [sylId(x.r)], t: x.c, tones: [toneOf(x.r)], cost: cost(Math.max(x.score, 1)), tw: false, s: t2sChar(x.c), alt: !!x.alt });

/* 繁→簡逐字對照：從（繁體詞, 簡體詞）對齊統計，取最常見的；對不上的詞記例外 */
const pair = new Map();
for (const e of entries) { if (e.tw) continue; for (let i = 0; i < e.t.length; i++) { const k = e.t[i] + e.s[i]; pair.set(k, (pair.get(k) || 0) + 1); } }
const t2s = new Map(), best = new Map();
for (const [k, n] of pair) { const t = k[0]; if (!best.has(t) || n > best.get(t)) { best.set(t, n); t2s.set(t, k[1]); } }
for (const e of entries) for (const c of e.t) if (!t2s.has(c)) t2s.set(c, t2sChar(c));
let overrides = 0;
for (const e of entries) { e.ov = !e.tw && [...e.t].map((c) => t2s.get(c)).join("") !== e.s; if (e.ov) overrides++; }

const cmpKey = (a, b) => { const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i] - b[i]; return a.length - b.length; };
entries.sort((a, b) => cmpKey(a.key, b.key) || a.cost - b.cost || (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
const groups = []; let nChars = 0;
for (const e of entries) { const g = groups[groups.length - 1]; if (g && cmpKey(g.key, e.key) === 0) g.list.push(e); else groups.push({ key: e.key, list: [e] }); nChars += e.t.length; }

const klen = new Uint8Array(groups.length), gcnt = new Uint16Array(groups.length);
const ksyl = new Uint16Array(groups.reduce((a, g) => a + g.key.length, 0));
const surf = new Uint16Array(nChars), tone = new Uint8Array(nChars), wcost = new Uint8Array(entries.length), flag = new Uint8Array(entries.length);
const simp = [];
let ki = 0, ci = 0, wi = 0;
groups.forEach((g, gi) => {
  klen[gi] = g.key.length; gcnt[gi] = g.list.length; if (g.list.length > 65535) throw new Error("同音詞太多");
  for (const id of g.key) ksyl[ki++] = id;
  for (const e of g.list) {
    for (let i = 0; i < e.t.length; i++) { surf[ci] = e.t.charCodeAt(i); tone[ci] = e.tones[i]; ci++; }
    wcost[wi] = e.cost; flag[wi] = (e.tw ? 1 : 0) | (e.ov ? 2 : 0) | (e.alt ? 4 : 0);
    if (e.ov) for (const c of e.s) simp.push(c.charCodeAt(0));
    wi++;
  }
});
const t2sPairs = [...t2s].filter(([t, s]) => t !== s).sort((a, b) => a[0].charCodeAt(0) - b[0].charCodeAt(0));
const meta = {
  kind: "zh", v: 1, words: entries.length, groups: groups.length, total, minFreq: MIN_FREQ,
  note: "詞：jieba（MIT）；簡繁：OpenCC（Apache-2.0）；讀音：Unihan（Unicode License）、pinyin-data／phrase-pinyin-data（MIT）。詳見 docs/ime.md",
};
const size = pack(OUT, meta, {
  syl: SYLLABLES.join(" "), klen, ksyl, gcnt, surf, tone, cost: wcost, flag, simp: new Uint16Array(simp),
  t2sT: new Uint16Array(t2sPairs.map((p) => p[0].charCodeAt(0))), t2sS: new Uint16Array(t2sPairs.map((p) => p[1].charCodeAt(0))),
});
console.log(`zh.bin：${entries.length} 筆（多字詞 ${words.size}、單字讀音 ${chars.length}、台灣讀音另加 ${altN}），同音組 ${groups.length}`);
console.log(`  補充表 ${extraN} 筆、常見搭配展開 ${collocN} 筆、台灣才有的詞 ${native}、沒有讀音而略過 ${noPy}、簡體例外 ${overrides}、繁→簡對照 ${t2sPairs.length} 字`);
console.log(`  大小：原始 ${kb(size.raw)} → 壓縮後 ${kb(size.gz)}`);
