// 相似與重複：幾乎一樣的（copy）和同一件事兩種寫法（same）要分得開，長得像但不是同一件事的不能誤報。
import test from 'node:test';
import assert from 'node:assert/strict';
import { simhash, hamming, duplicates } from '../../chizu/text/dedupe.mjs';
import { CORPUS } from './text-corpus.test.mjs';

const only = (list, type) => list.filter((g) => g.type === type);

test('指紋：一樣的文字一樣，小改差一點，不同的差很多', () => {
  const a = CORPUS.find((d) => d.id === 'econ-inflation').text, b = a.replace('升息', '調高利率').replace('大概', ''), c = CORPUS.find((d) => d.id === 'dream').text;
  assert.match(simhash(a), /^[0-9a-f]{16}$/);
  assert.equal(simhash(a), simhash(a));
  assert.equal(hamming(simhash(a), simhash(a)), 0);
  assert.ok(hamming(simhash(a), simhash(b)) <= 10);
  assert.ok(hamming(simhash(a), simhash(c)) >= 18);
  assert.match(simhash(''), /^[0-9a-f]{16}$/);
});

test('四十篇不同的筆記：一組都不該報', () => {
  assert.deepEqual(duplicates(CORPUS.map((d) => ({ id: d.id, text: d.text }))), []);
});

test('複製後改幾個字：都抓得到，而且標成 copy', () => {
  let seed = 9;
  const rnd = (n) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  const docs = CORPUS.filter((d) => d.text.length > 80), items = docs.flatMap((d) => {
    const chars = [...d.text];
    for (let i = 0; i < Math.ceil(chars.length * 0.02); i++) chars.splice(rnd(chars.length), 1);
    return [{ id: d.id, text: d.text }, { id: d.id + '-2', text: chars.join('') }];
  });
  const found = duplicates(items);
  for (const d of docs) assert.ok(only(found, 'copy').some((g) => g.ids.includes(d.id) && g.ids.includes(d.id + '-2') && g.ids.length === 2), d.id);
  assert.ok(found.every((g) => g.score > 0.8 && g.why));
});

test('同一件事兩種寫法：標成 same，不和 copy 混在一起', () => {
  const pairs = [
    ['週三下午三點和設計部開會，討論首頁改版的時程與預算，地點在三樓會議室。', '星期三 15:00 設計部會議：首頁改版的預算和時程，三樓會議室。'],
    ['粒線體是細胞的能量工廠，負責有氧呼吸並產生大部分的 ATP，有雙層膜和自己的 DNA。', '細胞裡產生 ATP 的胞器是粒線體，它進行有氧呼吸，具有雙層膜，也有自己的 DNA。'],
    ['十二月的房租一萬四千元還沒繳，月底前要匯給房東，記得留轉帳紀錄。', '月底以前要把 12 月房租 14,000 元匯給房東，轉帳紀錄要留著。']
  ];
  const found = duplicates(pairs.flatMap(([a, b], i) => [{ id: 'a' + i, text: a }, { id: 'b' + i, text: b }]));
  pairs.forEach((_, i) => { const g = found.find((x) => x.ids.includes('a' + i)); assert.deepEqual([...(g?.ids || [])].sort(), ['a' + i, 'b' + i], `第 ${i + 1} 組`); assert.equal(g.type, 'same'); });
});

test('長得像但不是同一件事：每個月的帳單、每週例會、同一本書不同章節', () => {
  const items = [
    '十月電費 1,240 元，繳費期限 11/15，用電 310 度。', '十一月電費 980 元，繳費期限 12/15，用電 245 度。',
    '週會紀錄 12/2：小安報告首頁進度，阿哲說載入速度改善了三成，下週開始測試。', '週會紀錄 12/9：佩君交了導覽列線稿，預算剩十八萬，插畫延後到第二階段。',
    '《原子習慣》第一章：每天進步百分之一，一年後會進步三十七倍，系統比目標重要。', '《原子習慣》第八章：讓習慣有吸引力，把想做的事和該做的事綁在一起。'
  ].map((text, i) => ({ id: 'n' + i, text }));
  assert.deepEqual(duplicates(items), []);
});

test('空的、太短的、只有編號的都不會壞', () => {
  assert.deepEqual(duplicates([]), []);
  assert.deepEqual(duplicates([{ id: 1, text: '' }, { id: 2, text: '' }, { id: 3, text: null }]), []);
  const twins = duplicates([{ id: 'x', title: '買牛奶', text: '' }, { id: 'y', title: '買牛奶', text: '' }, { id: 'z', title: '洗車', text: '' }]);
  assert.ok(!twins.some((g) => g.ids.includes('z')));
});

test('重複的標題或內文只在本次比對共用，按月份區分帳單並保留每組的原順序', () => {
  const short = '這次的旅行準備從東京站出發，先到上野的博物館，下午和朋友在公園集合，再到附近的展覽館看展。晚上搭地鐵回旅館。';
  const long = short + '出門前還要檢查護照和車票，帶上相機、水壺、雨傘、行動電源和充電線。提前一天提醒大家集合時間與地點。';
  const sep = '代付款提醒 第 1 期電費 230 元，請在 9/15 完成對帳。\n#生活費';
  const oct = '代付款提醒 第 2 期電費 245 元，請在 10/15 完成對帳。\n#生活費';
  const items = [short, sep, long, oct, oct, short, long, sep, ''];
  const copies = (threshold) => only(duplicates(items, { threshold }), 'copy').map((g) => g.ids);
  assert.deepEqual(copies(0.85), [[3, 4], [1, 7], [0, 2, 5, 6]]);
  assert.deepEqual(copies(0.94), [[3, 4], [0, 5], [2, 6], [1, 7]]);
  assert.deepEqual(duplicates([sep, oct], { threshold: 0.5 }), []);
  assert.deepEqual(copies(0.85), [[3, 4], [1, 7], [0, 2, 5, 6]]);
});

test('大量匯入同一份資料不會遺漏後面的副本，也不改寫原始筆記', () => {
  const items = Array.from({ length: 3000 }, (_, i) => Object.freeze({ id: 'n' + (3000 - i), title: '工作備忘', text: (i % 2 ? '工作備忘\n' : '') + '整理本週的收據與報告' }));
  const expected = [{ ids: items.map((d) => d.id), type: 'copy', score: 1, why: '內容幾乎一樣' }];
  assert.deepEqual(duplicates(items), expected);
  assert.deepEqual(duplicates(['', ...items, '另外一份不同的資料']), expected);
});

// 用處理器時間而不是牆上時鐘：同一台機器同時在跑別的東西時才不會誤判
const cpuMs = (run) => { const from = process.cpuUsage(); run(); const u = process.cpuUsage(from); return Math.round((u.user + u.system) / 1000); };
test('一千篇的計算量在三秒左右', () => {
  const items = Array.from({ length: 1000 }, (_, i) => ({ id: i, text: CORPUS[i % 40].text.split('\n').filter((_, k) => (k + i) % 3).join('\n') + `\n第 ${i} 篇補充：${CORPUS[(i * 7 + 3) % 40].text.slice(i % 90, i % 90 + 120)}` }));
  const ms = cpuMs(() => duplicates(items));
  assert.ok(ms < 3500, `${ms} 毫秒`);
});
