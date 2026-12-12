#!/usr/bin/env node
/* 想起記憶更準（12/12）· 純計算測試（不開瀏覽器、不連網）
   用法：node tools/chat-more-test/recall.test.mjs
   聊天時「想起記憶」有兩條路，這裡用同一組測試資料各走一遍：
   1. 關鍵字想起（yw-mind.js 的 rank → pm.pick，index.app.js 的 Gm 每一輪都走這條，放進系統提示的「記憶」那段）
   2. 意思相近的舊事（os/vecmem.js 的 rankRecs strict，放進「隱約想起的舊事」）
   證明：不相干的不會被塞進去、相關的還在、同一件事只留一條、最新那句的話題排前面、數量有上限。
   附帶：用 git 裡改之前那一版（9dff01e2）的 yw-mind.js 跑同一組，印出「以前會塞進去的不相干記憶」當對照（不算分）。 */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const M = require(join(ROOT, 'yw-mind.js'));
const V = require(join(ROOT, 'os/vecmem.js'));

let pass = 0, fail = 0; const failed = [];
const ok = (c, label, d) => { if (c) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (d === undefined ? '' : '\n      實際：' + JSON.stringify(d))); } };

const DAY = 864e5, NOW = Date.UTC(2026, 11, 12, 12);
const MEMS = [
  { id: 'cat', content: '對方養了一隻橘貓叫芒果，很愛咬紙箱', state: '還在養', importance: 4, kind: 'fact', days: 40 },
  { id: 'cat2', content: '對方的橘貓芒果很愛咬紙箱', state: '', importance: 3, kind: 'fact', days: 12 },   // 跟上一條同一件事
  { id: 'exam', content: '對方下週三要考統計學期末考，很緊張', state: '還在準備', importance: 4, kind: 'event', days: 3 },
  { id: 'tea', content: '對方喜歡喝無糖綠茶', state: '', importance: 2, kind: 'preference', days: 60 },
  { id: 'mom', content: '對方的媽媽上個月住院開刀', state: '已經出院', importance: 5, kind: 'event', days: 35 },
  { id: 'bread', content: '對方說公司樓下開了新的麵包店', state: '', importance: 2, kind: 'event', days: 2 },
  { id: 'guitar', content: '對方最近在學吉他，手指按弦很痛', state: '還在練', importance: 3, kind: 'event', days: 8 },
  { id: 'xmas', content: '我們約好聖誕節一起去看燈', state: '還沒去', importance: 4, kind: 'promise', days: 20 },
  { id: 'coriander', content: '對方不喜歡吃香菜', state: '', importance: 2, kind: 'preference', days: 90 },
  { id: 'move', content: '對方打算明年搬去台中工作', state: '還在考慮', importance: 4, kind: 'fact', days: 15 },
  { id: 'game', content: '對方每天晚上都會玩一小時寶可夢', state: '', importance: 2, kind: 'preference', days: 30 },
  { id: 'sis', content: '對方的妹妹小美今年上大學', state: '', importance: 3, kind: 'fact', days: 50 }
].map((m) => ({ ...m, createdAt: NOW - m.days * DAY, hits: 0, pinned: false, resolved: false, source: 'chat' }));

// 跟 index.app.js 的 Gm 一樣的路：rank（帶目前那句）→ pm.pick（limit、fill=1）→ budgetRecall
function recall(Mx, query, focus, limit) {
  const ranked = Mx.rank(MEMS, query, { now: NOW, focus, boost: () => 1 });
  const picked = Mx.pm.pick(MEMS, ranked, { limit: limit || 6, pinKeep: 0, fill: 1 });
  return Mx.budgetRecall({ picked, past: [], flashback: [] }, Math.max(600, 220 * (limit || 6))).picked.map((m) => m.id);
}

const CASES = [
  { q: '我家貓咪今天又把紙箱咬爛了', want: [['cat', 'cat2']], bad: ['mom', 'exam', 'tea', 'bread', 'guitar', 'xmas', 'coriander', 'game', 'sis'] },
  { q: '明天就要考期末考了好緊張', want: ['exam'], bad: ['mom', 'cat', 'tea', 'bread', 'guitar', 'coriander', 'game', 'sis'] },
  { q: '吉他練到手好痛', want: ['guitar'], bad: ['mom', 'cat', 'exam', 'tea', 'bread', 'coriander', 'game', 'sis'] },
  { q: '今天好累喔', want: [], bad: ['cat', 'exam', 'tea', 'bread', 'guitar', 'xmas', 'coriander', 'game', 'sis', 'move'] },
  { q: '我晚餐想吃咖哩', want: [], bad: ['cat', 'exam', 'tea', 'guitar', 'xmas', 'game', 'sis', 'move'] },
  { q: '聖誕節快到了耶', want: ['xmas'], bad: ['mom', 'cat', 'exam', 'tea', 'bread', 'guitar', 'coriander', 'game', 'sis'] }
];

console.log('\n一、關鍵字想起（yw-mind.js：rank → pick）');
for (const c of CASES) {
  const got = recall(M, c.q, c.q);
  ok(c.want.every((w) => Array.isArray(w) ? w.some((x) => got.includes(x)) : got.includes(w)), '「' + c.q + '」：相關的還在（' + (c.want.map((w) => Array.isArray(w) ? w.join('或') : w).join('、') || '本來就沒有相關的') + '）', got);
  const junk = got.filter((x) => c.bad.includes(x));
  ok(!junk.length, '「' + c.q + '」：不相干的沒被塞進去', junk);
}
{
  const got = recall(M, '我家貓咪今天又把紙箱咬爛了', '我家貓咪今天又把紙箱咬爛了');
  ok(!(got.includes('cat') && got.includes('cat2')), '同一件事（芒果咬紙箱）只留一條', got);
}
{
  // 前兩句在聊考試，最新一句換成貓：貓排第一
  const hist = '明天要考期末考 好緊張喔 對了我家貓咪又在咬紙箱';
  const got = recall(M, hist, '對了我家貓咪又在咬紙箱');
  ok(got[0] === 'cat' || got[0] === 'cat2', '依目前話題排序：最新那句在聊貓，貓的記憶排第一', got);
  ok(got.includes('exam'), '前面聊的考試也還在（排在後面）', got);
}
{
  const big = '貓 紙箱 考試 期末考 綠茶 媽媽 麵包店 吉他 聖誕節 香菜 台中 寶可夢 妹妹';
  const got = recall(M, big, big, 6);
  ok(got.length <= 6, '數量上限：一次最多 6 條', got.length);
}
{
  // 只差一個字也想不到的：「我今天心情不好」不該拉出「重要」但不相干的媽媽住院（以前會補兩條重要的）
  const got = recall(M, '我今天心情不好', '我今天心情不好');
  ok(got.length <= 1, '沒有相關的時候最多只補一條 5 分的大事（以前會補兩條 4 分以上的）', got);
  const got2 = recall(M, '吉他練到手好痛', '吉他練到手好痛');
  ok(!got2.includes('mom'), '已經有相關的就不再補不相干的大事', got2);
}
{
  // 補上常用關鍵詞後就想得起來（記憶整理「補上關鍵詞」）
  const mems2 = MEMS.map((m) => m.id === 'game' ? { ...m, keys: ['寶可夢GO', '抓寶'] } : m);
  const r1 = M.rank(MEMS, '今天去公園抓寶', { now: NOW }).map((m) => m.id);
  const r2 = M.rank(mems2, '今天去公園抓寶', { now: NOW }).map((m) => m.id);
  ok(!r1.includes('game') && r2[0] === 'game', '補上關鍵詞「抓寶」之後，說「抓寶」就想得起每天玩寶可夢', { before: r1, after: r2 });
}

console.log('\n二、意思相近的舊事（vecmem.js：rankRecs strict）');
const recs = MEMS.map((m) => ({ type: 'mem', id: m.id, k: 'mem:' + m.id, text: m.content, lv: V.embedLocal(m.content), imp: m.importance, at: m.createdAt }));
function vec(q, strict) { return V.rankRecs(recs, { lq: V.mix(q, ''), limit: 5, strict, qtext: q }).map((h) => h.r.id); }
const VC = [
  { q: '我家喵星人今天又咬箱子了', want: ['cat'], bad: ['exam', 'tea', 'bread', 'guitar', 'xmas', 'coriander', 'game', 'sis', 'move', 'mom'] },
  { q: '明天考試好緊張', want: ['exam'], bad: ['cat', 'tea', 'bread', 'guitar', 'xmas', 'coriander', 'game', 'sis', 'mom'] },
  { q: '吉他好難', want: ['guitar'], bad: ['cat', 'exam', 'tea', 'bread', 'xmas', 'coriander', 'game', 'sis', 'mom'] },
  { q: '我晚餐想吃咖哩', want: [], bad: ['cat', 'exam', 'tea', 'bread', 'guitar', 'xmas', 'game', 'sis', 'mom', 'move'] },
  { q: '今天好累喔', want: [], bad: MEMS.map((m) => m.id) }
];
for (const c of VC) {
  const got = vec(c.q, true), was = vec(c.q, false);
  ok(c.want.every((w) => got.includes(w)), '「' + c.q + '」：相關的還在（' + (c.want.join('、') || '本來就沒有相關的') + '）', got);
  const junk = got.filter((x) => c.bad.includes(x));
  ok(!junk.length, '「' + c.q + '」：不相干的沒被塞進去' + (was.filter((x) => c.bad.includes(x)).length ? '（不加門檻時會塞：' + was.filter((x) => c.bad.includes(x)).join('、') + '）' : ''), junk);
}
ok(V.shares('我家貓咪', '喵星人很可愛') && !V.shares('我晚餐想吃咖哩', '對方喜歡喝無糖綠茶'), '「有共同的東西」：貓咪＝喵星人算，晚餐跟綠茶只是同一個大類不算');

// 對照：上一版的 yw-mind.js（git HEAD）會塞進去多少不相干的
try {
  const old = execFileSync('git', ['show', '9dff01e2:yw-mind.js'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  if (old.indexOf('strongHits') < 0) {
    const d = mkdtempSync(join(tmpdir(), 'recall-old-')), f = join(d, 'yw-mind.cjs');
    writeFileSync(f, old);
    const O = require(f);
    let junkOld = 0, junkNew = 0;
    for (const c of CASES) { junkOld += recall(O, c.q, c.q).filter((x) => c.bad.includes(x)).length; junkNew += recall(M, c.q, c.q).filter((x) => c.bad.includes(x)).length; }
    console.log('\n  對照（不算分）：同樣 ' + CASES.length + ' 句，上一版塞進去的不相干記憶共 ' + junkOld + ' 條，這一版 ' + junkNew + ' 條');
  }
} catch (e) { /* 沒有 git 就不比 */ }

console.log(fail ? '\n有 ' + fail + ' 項沒過（' + pass + ' 項通過）：\n  - ' + failed.join('\n  - ') : '\n全部通過（' + pass + ' 項）');
process.exit(fail ? 1 : 0);
