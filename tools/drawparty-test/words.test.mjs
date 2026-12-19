#!/usr/bin/env node
/* 傳話遊戲・題庫檢查（os/dp-words.js）
   用法：在專案根目錄執行 node tools/drawparty-test/words.test.mjs（不用安裝任何套件）
   檢查：總數與各分類下限、跨分類不重複、同義說法不衝突、句子不重複、格式與長度、難度、未成年篩選、
   pick／line／combo／suggest／find／count 的行為、瀏覽器載入方式、沒有簡體字。有任何一項失敗就以代碼 1 結束。 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const HERE = dirname(fileURLToPath(import.meta.url));
const FILE = resolve(HERE, '../../os/dp-words.js');
const require = createRequire(import.meta.url);
const DP = require(FILE);
const SRC = readFileSync(FILE, 'utf8');

/* ---------- 結果 ---------- */
let pass = 0, fail = 0; const failed = [];
const ok = (cond, label, detail) => {
  if (cond) { pass++; console.log('  ✓ ' + label); return; }
  fail++; failed.push(label);
  console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail))));
};
const section = (t) => console.log('\n' + t);
const head = (arr, n = 8) => arr.slice(0, n).join('、') + (arr.length > n ? '…（共 ' + arr.length + ' 個）' : '');

// 固定種子的亂數（mulberry32），讓每次結果一樣
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- 從原始碼取出 LINES／SUBJ／WHERE／ACT（API 不公開這些陣列） ---------- */
function literal(name, open, close) {
  const start = SRC.indexOf('var ' + name + ' = ' + open);
  if (start < 0) return null;
  const end = SRC.indexOf('\n  ' + close + ';', start);
  if (end < 0) return null;
  try { return new Function('return ' + SRC.slice(start + ('var ' + name + ' = ').length, end + 3 + close.length))(); } catch (e) { return null; }
}
const RAW = { LINES: literal('LINES', '{', '}'), SUBJ: literal('SUBJ', '[', ']'), WHERE: literal('WHERE', '[', ']'), ACT: literal('ACT', '[', ']') };
// 讀不到時用空的代替，讓後面的檢查照常跑完（「讀得到」那一項會失敗）
const LINES = RAW.LINES && typeof RAW.LINES === 'object' ? RAW.LINES : {};
const SUBJ = Array.isArray(RAW.SUBJ) ? RAW.SUBJ : [];
const WHERE = Array.isArray(RAW.WHERE) ? RAW.WHERE : [];
const ACT = Array.isArray(RAW.ACT) ? RAW.ACT : [];

const EXPECT_CATS = ['daily', 'animal', 'food', 'school', 'job', 'place', 'nature', 'sport', 'transport', 'thing', 'action', 'fantasy', 'scifi', 'anime', 'festival', 'abstract', 'spooky', 'dark'];
const MIN_WORDS = { daily: 200, animal: 200, food: 200, school: 120, job: 110, place: 130, nature: 110, sport: 100, transport: 90, thing: 200, action: 130, fantasy: 120, scifi: 100, anime: 100, festival: 90, abstract: 90, spooky: 60, dark: 60 };
const TEEN = ['spooky', 'dark'];
const FMT = /^[^|,\n]+$/;
const clean = (s) => typeof s === 'string' && FMT.test(s) && s === s.trim() && !/\s{2,}/.test(s);

/* ---------- 結構 ---------- */
section('結構');
ok(Array.isArray(DP.CATS) && DP.CATS.map((c) => c.id).join() === EXPECT_CATS.join(), 'CATS 是 18 個分類、順序正確', DP.CATS && DP.CATS.map((c) => c.id));
ok(DP.CATS.filter((c) => c.teen).map((c) => c.id).join() === TEEN.join(), '只有 spooky、dark 標成 teen');
ok(DP.CATS.every((c) => typeof c.zh === 'string' && c.zh.length > 0), '每個分類都有中文名稱');
ok(DP.byCat('daily') && DP.byCat('daily').zh === '日常生活' && DP.byCat('nope') === null, 'byCat() 找得到分類、找不到回 null');
ok(['all', 'pick', 'line', 'combo', 'suggest', 'find', 'count', 'byCat'].every((k) => typeof DP[k] === 'function'), 'API 函式都在');
ok(!!(RAW.LINES && RAW.SUBJ && RAW.WHERE && RAW.ACT), '原始碼裡讀得到 LINES／SUBJ／WHERE／ACT');
{
  const win = {};
  try { vm.runInNewContext(SRC, { window: win }); } catch (e) { win.err = String(e); }
  ok(win.DPWords && win.DPWords.count().words === DP.count().words, '當成一般 <script> 執行時會掛上 window.DPWords', win.err);
}

/* ---------- 數量 ---------- */
section('數量');
const ALL = DP.all();
const C = DP.count();
ok(C.words >= 2200, '詞至少 2,200 個（' + C.words + '）', C.words);
ok(C.words === ALL.length, 'count().words 等於 all() 的數量');
const lineTotal = EXPECT_CATS.reduce((n, id) => n + (LINES[id] || []).length, 0);
ok(C.lines >= 800, '手寫句子至少 800 句（' + C.lines + '）', C.lines);
ok(C.lines === lineTotal, 'count().lines 等於 LINES 的實際句數', [C.lines, lineTotal]);
ok(C.subj >= 80 && C.act >= 80 && C.where >= 60, '組合：主角 ≥80、動作 ≥80、地點 ≥60（' + C.subj + '／' + C.act + '／' + C.where + '）', C);
ok(SUBJ.length > 0 && C.subj === SUBJ.length && C.act === ACT.length && C.where === WHERE.length, 'count() 的組合數量和陣列一致');
ok(C.combos === C.subj * C.act * C.where, 'combos ＝ 主角 × 動作 × 地點（' + C.combos.toLocaleString('en-US') + '）');
for (const id of EXPECT_CATS) {
  const ws = DP.all({ cats: [id] });
  const lv = [1, 2, 3].map((v) => ws.filter((e) => e.lv === v).length / ws.length);
  const nl = (LINES[id] || []).length;
  const lvOk = lv[0] >= 0.25 && lv[0] <= 0.55 && lv[1] >= 0.25 && lv[2] >= 0.10 && lv[2] <= 0.35;
  ok(ws.length >= MIN_WORDS[id] && nl >= 30 && lvOk,
    id.padEnd(9) + ' 詞 ' + String(ws.length).padStart(3) + '（≥' + MIN_WORDS[id] + '）句 ' + nl + '（≥30）難度 ' + lv.map((x) => Math.round(x * 100) + '%').join('／'),
    { words: ws.length, lines: nl, lv });
}

/* ---------- 詞的格式、重複、同義說法 ---------- */
section('詞');
const mains = new Map(), dupWords = [];
for (const e of ALL) { if (mains.has(e.w)) dupWords.push(e.w + '（' + mains.get(e.w) + '／' + e.cat + '）'); else mains.set(e.w, e.cat); }
ok(dupWords.length === 0, '所有分類加起來沒有重複的詞', head(dupWords));
const badWords = ALL.filter((e) => !clean(e.w)).map((e) => JSON.stringify(e.w));
ok(badWords.length === 0, '每個詞都符合格式（沒有 | , 換行、前後空白）', head(badWords));
const badAltFmt = [], altSelf = [], altMain = [], altShared = [], altOwner = new Map();
for (const e of ALL) {
  for (const a of e.alts) {
    if (!clean(a)) badAltFmt.push(e.w + '→' + JSON.stringify(a));
    if (a === e.w) altSelf.push(e.w);
    if (mains.has(a)) altMain.push(e.w + '→' + a);
    if (altOwner.has(a) && altOwner.get(a) !== e.w) altShared.push(a + '（' + altOwner.get(a) + '／' + e.w + '）'); else altOwner.set(a, e.w);
  }
}
ok(badAltFmt.length === 0, '同義說法都符合格式', head(badAltFmt));
ok(altSelf.length === 0, '同義說法不等於詞本身', head(altSelf));
ok(altMain.length === 0, '同義說法不是別的詞條的主詞', head(altMain));
ok(altShared.length === 0, '同一個同義說法不會出現在兩個詞條（find 結果唯一）', head(altShared));
const withAlt = ALL.filter((e) => e.alts.length > 0).length;
ok(withAlt / ALL.length >= 0.35, '至少 35% 的詞有同義說法（' + Math.round(withAlt / ALL.length * 100) + '%）', withAlt);
ok(ALL.every((e) => e.lv === 1 || e.lv === 2 || e.lv === 3), '難度只有 1、2、3');
ok(ALL.every((e) => e.w.length <= 8), '詞都不超過 8 個字', head(ALL.filter((e) => e.w.length > 8).map((e) => e.w)));
const lvAll = [1, 2, 3].map((v) => ALL.filter((e) => e.lv === v).length);
console.log('    全部難度：簡單 ' + lvAll[0] + '、普通 ' + lvAll[1] + '、困難 ' + lvAll[2]);
ok(Object.isFrozen(ALL[0]) && Object.isFrozen(ALL[0].alts), '詞條物件是凍結的');

/* ---------- 句子 ---------- */
section('句子');
const allLines = EXPECT_CATS.flatMap((id) => LINES[id] || []);
const lineSet = new Set(allLines);
const dupLines = allLines.filter((s, i) => allLines.indexOf(s) !== i);
ok(dupLines.length === 0, '手寫句子沒有重複', head(dupLines));
ok(allLines.every(clean), '每句都符合格式（沒有 | , 換行、前後空白）', head(allLines.filter((s) => !clean(s))));
ok(allLines.every((s) => s.length >= 6 && s.length <= 20), '每句 6～20 個字', head(allLines.filter((s) => s.length < 6 || s.length > 20)));
ok(allLines.every((s) => !/[，。！？、；：.!?~～…]$/.test(s)), '句尾沒有標點', head(allLines.filter((s) => /[，。！？、；：.!?~～…]$/.test(s))));
const teenLines = new Set(TEEN.flatMap((id) => LINES[id] || []));

/* ---------- 未成年篩選 ---------- */
section('未成年篩選');
ok(DP.all({ minor: true }).every((e) => !TEEN.includes(e.cat)), 'all({ minor:true }) 不含恐怖懸疑、暗黑童話');
ok(DP.all({ minor: true, cats: ['spooky', 'dark'] }).length === 0, '未成年指定 teen 分類也拿不到詞');
ok(DP.all({ minor: true }).length === ALL.length - DP.all({ cats: TEEN }).length, '未成年只少了 teen 分類的詞');
{
  const rng = seeded(7);
  const picks = DP.pick(300, { minor: true, rng });
  ok(picks.every((e) => !TEEN.includes(e.cat)), 'pick(300, { minor:true }) 沒有 teen 分類的詞');
  let leak = 0; for (let i = 0; i < 500; i++) if (teenLines.has(DP.line({ minor: true, rng }))) leak++;
  ok(leak === 0, 'line({ minor:true }) 500 次都不是 teen 分類的句子', leak);
  ok(DP.suggest(120, { minor: true, rng }).every((s) => !teenLines.has(s)), 'suggest(120, { minor:true }) 沒有 teen 分類的句子');
  ok(teenLines.has(DP.line({ cats: ['spooky'], rng })), '成年指定 spooky 時拿得到 spooky 句子');
}

/* ---------- pick ---------- */
section('pick()');
{
  const rng = seeded(42);
  const p = DP.pick(30, { rng });
  ok(p.length === 30 && new Set(p.map((e) => e.w)).size === 30, 'pick(30) 回傳 30 個不重複的詞');
  const ex = new Set(DP.all({ cats: ['food'] }).slice(0, 150).map((e) => e.w));
  const pf = DP.pick(40, { cats: ['food'], exclude: ex, rng });
  ok(pf.length === 40 && pf.every((e) => e.cat === 'food' && !ex.has(e.w)), 'pick 遵守 cats 和 exclude（排除 150 個食物後再抽 40 個）', pf.filter((e) => ex.has(e.w)).map((e) => e.w));
  const pool = DP.all({ cats: ['dark'], lv: 1 });
  const keep = pool.slice(0, 3).map((e) => e.w);
  const ex2 = new Set(pool.slice(3).map((e) => e.w));
  const p2 = DP.pick(10, { cats: ['dark'], lv: 1, exclude: ex2, rng });
  ok(p2.length === 10 && new Set(p2.map((e) => e.w)).size === 10 && keep.every((w) => p2.some((e) => e.w === w)), '排除後不夠時忽略 exclude，仍回傳 n 個（沒被排除的一定在裡面）', p2.map((e) => e.w));
  ok(DP.pick(5, { cats: ['dark'], lv: 1, exclude: [...ex2] , rng }).length === 5, 'exclude 也接受陣列');
  const p3 = DP.pick(60, { lv: 2, cats: ['animal', 'sport'], rng });
  ok(p3.length === 60 && p3.every((e) => e.lv === 2 && (e.cat === 'animal' || e.cat === 'sport')), 'pick 遵守 lv 與多個 cats');
  ok(DP.pick(40, { lv: 'mix', rng }).length === 40 && DP.all({ lv: 'mix' }).length === ALL.length, "lv:'mix' 等於不限難度");
  ok(DP.all({ lv: 3 }).every((e) => e.lv === 3) && DP.all({ lv: '1' }).every((e) => e.lv === 1), 'all() 的 lv 篩選（數字或字串都可以）');
  const a = DP.pick(12, { rng: seeded(99) }).map((e) => e.w).join();
  const b = DP.pick(12, { rng: seeded(99) }).map((e) => e.w).join();
  ok(a === b, '同一個種子 pick 出同樣的結果');
  ok(DP.pick(0).length === 0 && DP.pick(3).length === 3, 'pick(0) 回傳空陣列；不給 opts 也能用');
  const small = DP.all({ cats: ['dark'], lv: 3 }).length;
  ok(DP.pick(small + 50, { cats: ['dark'], lv: 3, rng }).length === small, '條件太嚴時最多回傳符合條件的全部');
}

/* ---------- line／suggest ---------- */
section('line() 與 suggest()');
{
  const rng = seeded(5);
  const l = DP.line({ rng });
  ok(typeof l === 'string' && lineSet.has(l), 'line() 回傳一句手寫句子');
  let inCat = true; for (let i = 0; i < 100; i++) if (!(LINES.food || []).includes(DP.line({ cats: ['food'], rng }))) inCat = false;
  ok(inCat, "line({ cats:['food'] }) 都是美食分類的句子");
  ok(lineSet.has(DP.line({ cats: ['no-such-cat'], rng })), 'cats 篩不到句子時仍回傳一句');
  const sg = DP.suggest(40, { rng });
  ok(sg.length === 40 && new Set(sg).size === 40 && sg.every((s) => typeof s === 'string' && s.length > 0 && !s.includes('!')), 'suggest(40) 回傳 40 句不重複的字串');
  const hand = sg.filter((s) => lineSet.has(s)).length;
  ok(hand >= 25 && hand <= 31, 'suggest 約七成是手寫句子（' + hand + '／40）', hand);
  const sg2 = DP.suggest(300, { rng });
  ok(sg2.length === 300 && new Set(sg2).size === 300, 'suggest(300) 也都不重複');
}

/* ---------- combo ---------- */
section('combo()');
{
  ok(WHERE.every((s) => s.replace(/^!/, '').startsWith('在')), 'WHERE 都以「在」開頭', head(WHERE.filter((s) => !s.replace(/^!/, '').startsWith('在'))));
  ok(ACT.every((s) => !/^!?(正?在)/.test(s)), 'ACT 都不以「在／正在」開頭');
  ok(SUBJ.every((s) => !/^!?在/.test(s)), 'SUBJ 都不以「在」開頭');
  ok(new Set(SUBJ).size === SUBJ.length && new Set(WHERE).size === WHERE.length && new Set(ACT).size === ACT.length, '主角、地點、動作各自沒有重複');
  ok([...SUBJ, ...WHERE, ...ACT].every((s) => clean(s.replace(/^!/, '')) && !s.slice(1).includes('!')), '組合用的片段都符合格式（「!」只出現在開頭）');
  const rng = seeded(11);
  const cs = Array.from({ length: 200 }, () => DP.combo({ rng }));
  ok(cs.every((s) => typeof s === 'string' && s.length > 0 && !s.includes('!')), '200 句隨機組合都不是空字串、都沒有「!」', head(cs.filter((s) => !s || s.includes('!'))));
  ok(cs.every((s) => s.length >= 8 && s.length <= 24), '組合句長度 8～24 個字', head(cs.filter((s) => s.length < 8 || s.length > 24)));
  const subjs = SUBJ.map((s) => s.replace(/^!/, '')), acts = ACT.map((s) => s.replace(/^!/, ''));
  ok(cs.every((s) => subjs.some((x) => s.startsWith(x)) && acts.some((x) => s.endsWith(x)) && s.includes('在')), '組合句＝主角＋在哪裡＋做什麼');
  const spooky = [...SUBJ, ...WHERE, ...ACT].filter((s) => s.startsWith('!')).map((s) => s.slice(1));
  ok(spooky.length > 0, '有標「!」的恐怖片段（' + spooky.length + ' 個）');
  const minorCs = Array.from({ length: 3000 }, () => DP.combo({ minor: true, rng }));
  const leak = minorCs.filter((s) => spooky.some((x) => s.includes(x)));
  ok(leak.length === 0, 'combo({ minor:true }) 3000 次都沒用到「!」片段', head(leak));
  const adult = Array.from({ length: 3000 }, () => DP.combo({ rng }));
  ok(adult.some((s) => spooky.some((x) => s.includes(x))), '成年時抽得到「!」片段（輸出已去掉「!」）');
  const a = DP.combo({ rng: seeded(3) }), b = DP.combo({ rng: seeded(3) });
  ok(a === b, '同一個種子 combo 出同樣的句子');
}

/* ---------- find ---------- */
section('find()');
{
  ok(DP.find('番茄') && DP.find('番茄').w === '番茄', 'find(主詞)');
  ok(DP.find('西紅柿') && DP.find('西紅柿').w === '番茄', 'find(同義說法) 回傳主詞條：西紅柿→番茄');
  ok(DP.find('自行車') && DP.find('自行車').w === '腳踏車' && DP.find('出租車').w === '計程車', '自行車→腳踏車、出租車→計程車');
  ok(DP.find('不存在的詞喔') === null && DP.find('') === null && DP.find(null) === null, '找不到回 null');
  ok(ALL.every((e) => DP.find(e.w) === e), '每個主詞都找得到自己');
  ok(ALL.every((e) => e.alts.every((a) => DP.find(a) === e)), '每個同義說法都找得到自己的詞條');
}

/* ---------- 用字 ---------- */
section('用字');
{
  const SIMP = '们这说时东车马鸟鱼门风龙书买卖汤饭饺电脑开关头发长见观鸡鸭个来对过还会么为从进动没问题现两样让点经实应该话认请边给钱觉爱听读写学习红绿蓝饮鲜虾猪鸽鹅鹦鹉龟鳄鲸鲨炉锅铲壶灯绳钟铃钢弹欢乐圣诞节灵髅剑战胜队员场馆宝贝罗兰岛湾滩钓烧饼猫狮师线纸网级气杂剧务机';
  const hits = [...new Set([...SRC].filter((ch) => SIMP.includes(ch)))];
  ok(hits.length === 0, '整個檔案沒有常見的簡體字', hits.join(''));
  const BRANDS = ['7-11', '可口可樂', 'iPhone', '皮卡丘', '哆啦', '米老鼠', '鬼滅', '蜘蛛人', '蝙蝠俠', '超人', '樂高', '大富翁', '寶可夢', '神奇寶貝', '迪士尼', '星際大戰', '光劍'];
  const text = [...ALL.flatMap((e) => [e.w, ...e.alts]), ...allLines, ...SUBJ, ...WHERE, ...ACT].join('\n');
  const found = BRANDS.filter((b) => text.includes(b));
  ok(found.length === 0, '沒有常見的品牌或作品名稱', found);
}

console.log('\n' + (fail ? '✗ ' + fail + ' 項失敗，' : '✓ ') + pass + ' 項通過' + (fail ? '：' + failed.join('；') : ''));
process.exit(fail ? 1 : 0);
