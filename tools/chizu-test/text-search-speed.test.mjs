// 搜尋效能：1 萬筆、平均 500 字。查詢 30 毫秒內、單筆增刪 5 毫秒內。
// 看多次的中位數，因為同一台機器可能同時在跑別的測試；第一次查（還沒有暫存）另外印出來參考。
import test from 'node:test';
import assert from 'node:assert/strict';
import { SearchIndex } from '../../chizu/text/search.mjs';
import { wordsOfClass } from '../../chizu/text/lexicon.mjs';
import { CORPUS } from './text-corpus.test.mjs';
import { cpu } from './cpu.mjs';

const COUNT = 10000, NOW = '2026-12-23T10:00:00+08:00';
let seed = 7;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (list) => list[Math.floor(rnd() * list.length)];
const LINES = CORPUS.flatMap((d) => d.text.split(/\n/)).flatMap((l) => l.match(/[^。！？]+[。！？]?/g) || []).map((s) => s.trim()).filter((s) => s.length > 8);
const NOUNS = 'food home work school science tech money art sport trip nature animal plant society abs place'.split(' ').flatMap(wordsOfClass), VERBS = '討論 準備 整理 買了 忘記 修理 研究 分享 比較 決定 學習 介紹 需要 找到 計畫 記錄 提到 處理'.split(' ');

function makeDoc(i) {
  let text = '';
  while (text.length < 500) text += rnd() < 0.35 ? pick(LINES) + '\n' : `${pick(['今天', '昨天', '我', '他', '大家', '公司'])}${pick(VERBS)}${pick(NOUNS)}和${pick(NOUNS)}，${pick(['覺得', '因為', '所以'])}${pick(NOUNS)}很${pick(['好', '貴', '重要', '麻煩'])}。`;
  return { title: pick(NOUNS) + pick(NOUNS), text, tags: rnd() < 0.5 ? [pick(NOUNS)] : [], kind: pick(['note', 'task', 'event']), time: new Date(1.76e12 + i * 3e6).toISOString() };
}
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const timed = (fn) => { const t = cpu(); fn(); return cpu() - t; };

const docs = Array.from({ length: COUNT }, (_, i) => makeDoc(i)), index = new SearchIndex();

test('一萬篇都加得進去', (t) => {
  t.diagnostic(`建索引 ${Math.round(timed(() => docs.forEach((d, i) => index.add('n' + i, d))))} 毫秒，平均每篇 ${Math.round(docs.reduce((n, d) => n + d.text.length, 0) / COUNT)} 字`);
  assert.equal(index.size, COUNT);
});

test('查詢 30 毫秒內：單字、常見詞、長句、語法、打錯字都一樣', (t) => {
  const slow = [];
  let worst = 0, first = 0;
  for (const q of ['開會 預算', '會議', '日本旅遊', '牛肉麵怎麼煮', '的', '我', 'coffee', 'javascrpt', 'budget finance', '"負面想像"', 'tag:咖啡 會議', '今天 公司 會議 重要', 'j', '1', '健康 運動 減肥 計畫 飲食', '粒线体', '會議記錄 -預算', 'after:2025-12 日記', '我們今天要去哪裡吃飯比較好呢', '會議 討論 專案 進度 時程 風險 預算 客戶']) {
    const list = Array.from({ length: 11 }, () => timed(() => index.search(q, { limit: 20, now: NOW }))), mid = middle(list);
    worst = Math.max(worst, mid); first = Math.max(first, list[0]);
    if (mid > 30) slow.push(`${q} ${mid.toFixed(1)}`);
  }
  t.diagnostic(`最慢的查詢：中位數 ${worst.toFixed(1)} 毫秒，第一次查 ${first.toFixed(1)} 毫秒`);
  assert.deepEqual(slow, []);
});

test('單筆增、刪、改 5 毫秒內', (t) => {
  const add = [], remove = [], update = [];
  for (let i = 0; i < 200; i++) {
    const id = 'n' + Math.floor(rnd() * COUNT), doc = makeDoc(COUNT + i);
    update.push(timed(() => index.add(id, doc)));
    remove.push(timed(() => index.remove(id)));
    add.push(timed(() => index.add(id, doc)));
  }
  const p95 = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length * 0.95)];
  t.diagnostic(`95% 在：新增 ${p95(add).toFixed(2)}、刪除 ${p95(remove).toFixed(2)}、更新 ${p95(update).toFixed(2)} 毫秒`);
  for (const list of [add, remove, update]) assert.ok(p95(list) <= 5, p95(list).toFixed(2));
});

test('找相似 150 毫秒內；存檔、讀檔各 3 秒內，讀回來結果一樣', (t) => {
  const near = middle(Array.from({ length: 9 }, () => timed(() => index.similar('n' + Math.floor(rnd() * COUNT), 6))));
  let json, back;
  const save = timed(() => { json = JSON.stringify(index); }), load = timed(() => { back = SearchIndex.from(json); });
  t.diagnostic(`相似 ${near.toFixed(0)}、存 ${save.toFixed(0)}、讀 ${load.toFixed(0)} 毫秒，JSON ${(json.length / 1e6).toFixed(1)} 百萬字元`);
  assert.ok(near < 150 && save < 3000 && load < 3000);
  assert.deepEqual(back.search('開會 預算', { now: NOW }), index.search('開會 預算', { now: NOW }));
});
