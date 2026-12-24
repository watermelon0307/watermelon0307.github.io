// 版本比較與三方合併。用「拼得回來」「兩邊的修改都還在」這類不依賴實作的性質，加上隨機案例檢查。
import test from 'node:test';
import assert from 'node:assert/strict';
import { diffWords, diffLines, diffBlocks, summarizeDiff } from '../../chizu/text/diff.mjs';
import { merge3 } from '../../chizu/text/merge.mjs';
import { cpu } from './cpu.mjs';

let seed = 41;
const rnd = (n) => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return Math.floor(((t ^ (t >>> 14)) >>> 0) / 4294967296 * n); };
const WORDS = ['今天', '三點', '在', '會議室', '開會', '，', '記得', '帶', '電腦', '和', '充電器', '。', '下午', 'meeting', ' ', '跟', '小美', '吃飯', '🍜', '1,200 元'];
const line = () => Array.from({ length: 2 + rnd(7) }, () => WORDS[rnd(WORDS.length)]).join('');
const edit = (list, n) => { const x = [...list]; for (let i = 0; i < n; i++) { const p = rnd(x.length + 1), r = rnd(4); if (!r) x.splice(p, 0, line()); else if (r === 1) x.splice(p, 1); else if (x[p] !== undefined) { const k = rnd(x[p].length + 1); x[p] = x[p].slice(0, k) + WORDS[rnd(WORDS.length)] + x[p].slice(k + rnd(3)); } } return x; };
const left = (d) => d.filter((x) => x.op !== 'add').map((x) => x.text).join(''), right = (d) => d.filter((x) => x.op !== 'del').map((x) => x.text).join('');
const count = (list) => { const m = new Map(); for (const l of list) m.set(l, (m.get(l) || 0) + 1); return m; };

test('任何兩段文字，比較結果都拼得回原本的兩份（600 組隨機文字）', () => {
  for (let i = 0; i < 600; i++) {
    const A = Array.from({ length: rnd(12) }, line), B = edit(A, rnd(6)), [a, b] = [A.join('\n'), B.join('\n')];
    const words = diffWords(a, b), lines = diffLines(a, b), rows = (d, skip) => d.filter((x) => x.op !== skip).flatMap((x) => x.text.replace(/\n$/, '').split('\n'));
    assert.equal(left(words), a);
    assert.equal(right(words), b);
    assert.equal(rows(lines, 'add').join('\n'), a.replace(/\n$/, '')); // 逐行比：最後一行有沒有換行不算差異
    assert.equal(rows(lines, 'del').join('\n'), b.replace(/\n$/, ''));
    for (const d of [words, lines]) assert.ok(d.every((x) => ['same', 'add', 'del'].includes(x.op) && x.text));
  }
});

test('中文以詞為單位：不會把一個詞切開來標', () => {
  const show = (a, b) => diffWords(a, b).map((x) => ({ same: '', add: '+', del: '-' })[x.op] + x.text);
  assert.deepEqual(show('明天下午三點在會議室開會', '明天下午四點在會議室開會'), ['明天下午', '-三點', '+四點', '在會議室開會']);
  assert.deepEqual(show('我想學日文', '我想學韓文'), ['我想學', '-日文', '+韓文']);
  assert.deepEqual(show('一樣', '一樣'), ['一樣']);
  assert.deepEqual(show('', '新的'), ['+新的']);
  assert.deepEqual(show('舊的', ''), ['-舊的']);
  assert.deepEqual(diffWords('', ''), []);
  assert.deepEqual(diffWords(null, undefined), []);
});

test('逐行比較：只有改到的行不同，結尾多一個換行不算差異', () => {
  const d = diffLines('a\nb\nc\n', 'a\nB\nc\n');
  assert.deepEqual(d.map((x) => x.op), ['same', 'del', 'add', 'same']);
  assert.deepEqual(diffLines('a\nb', 'a\nb\n').map((x) => x.op), ['same']);
  assert.deepEqual(diffLines('', 'a').map((x) => x.op), ['add']);
});

const P = (id, content, more = {}) => ({ id, type: 'paragraph', content, indent: 0, ...more });

test('區塊比較：新增、刪除、修改、移動分得開', () => {
  const before = [P('b_1', '標題段'), P('b_2', '第二段內容在講預算'), P('b_3', '第三段'), P('b_4', '第四段')];
  const after = [P('b_1', '標題段'), P('b_4', '第四段'), P('b_2', '第二段內容在講預算和人力'), P('b_5', '全新的段落')];
  const byId = Object.fromEntries(diffBlocks(before, after).map((x) => [x.id, x]));
  assert.equal(byId.b_1.op, 'same');
  assert.equal(byId.b_2.op, 'edit');
  assert.deepEqual(byId.b_2.fields, ['content']);
  assert.ok(byId.b_2.words.some((w) => w.op === 'add' && w.text.includes('人力')));
  assert.equal(byId.b_3.op, 'del');
  assert.equal(byId.b_4.op, 'move');
  assert.equal(byId.b_5.op, 'add');
  assert.equal(summarizeDiff(diffBlocks(before, after)).text, '改了 1 段、新增 1 段、刪掉 1 段、移動 1 段');
  assert.equal(summarizeDiff(diffBlocks(before, before)).text, '沒有不同');
});

test('區塊比較：重新匯入後編號全換，仍然靠內容配對', () => {
  const texts = ['今天的會議討論了首頁改版', '預算剩下十八萬', '下次會議訂在星期五下午'], before = texts.map((t, i) => P('b_a' + i, t)), after = [P('b_x', texts[0]), P('b_y', texts[1] + '，插畫另計'), P('b_z', texts[2])];
  assert.deepEqual(diffBlocks(before, after).map((x) => x.op), ['same', 'edit', 'same']);
});

test('區塊比較：只換類型、勾選、縮排、顏色也算修改；分欄裡面看得到', () => {
  const box = { id: 'b_t', type: 'checkbox', content: '寄信', checked: false, indent: 0 };
  assert.deepEqual(diffBlocks([box], [{ ...box, checked: true }])[0].fields, ['checked']);
  assert.deepEqual(diffBlocks([P('b_1', 'x')], [P('b_1', 'x', { indent: 1, color: 'taro' })])[0].fields.sort(), ['color', 'indent']);
  const cols = (t) => ({ id: 'b_c', type: 'columns', cols: [{ w: 1, blocks: [P('b_i', t)] }, { w: 1, blocks: [] }], indent: 0 });
  const inner = diffBlocks([cols('舊')], [cols('新')]).find((x) => x.id === 'b_i');
  assert.equal(inner.op, 'edit');
});

test('三方合併：只改一邊就照那邊；兩邊改不同地方都留下', () => {
  const base = '買牛奶\n寄信\n洗車';
  assert.deepEqual(merge3(base, base, '買牛奶\n洗車'), { result: '買牛奶\n洗車', conflicts: [] });
  assert.equal(merge3(base, '買牛奶兩瓶\n寄信\n洗車', '買牛奶\n寄信\n洗車\n倒垃圾').result, '買牛奶兩瓶\n寄信\n洗車\n倒垃圾');
  assert.equal(merge3('下午三點在會議室開會', '下午四點在會議室開會', '下午三點在咖啡廳開會').result, '下午四點在咖啡廳開會');
  const both = merge3('第一行\n', '第一行\n手機寫的\n', '第一行\n電腦寫的\n');
  assert.ok(both.result.includes('手機寫的') && both.result.includes('電腦寫的'));
});

test('三方合併：改到同一個地方會列出衝突，兩份都看得到，也能指定留哪一邊', () => {
  const r = merge3('三點開會', '四點開會', '三點半開會');
  assert.equal(r.conflicts.length, 1);
  assert.equal(r.result, '四點開會');
  assert.equal(merge3('三點開會', '四點開會', '三點半開會', { prefer: 'b' }).result, '三點半開會');
  const many = merge3('標題\n三點開會\n結尾', '標題\n四點開會\n結尾', '標題\n改成線上\n結尾');
  assert.ok(many.conflicts.length === 1 && many.result.includes('四點開會') && many.result.includes('改成線上'));
});

test('三方合併的性質：左右對調衝突數一樣、同步過再同步不變、兩邊都有的行不會消失（1500 組隨機文字）', () => {
  let clean = 0;
  for (let i = 0; i < 1500; i++) {
    const o = Array.from({ length: 1 + rnd(12) }, line), a = edit(o, rnd(4)), b = edit(o, rnd(4)), [O, A, B] = [o, a, b].map((x) => x.join('\n')), r = merge3(O, A, B);
    assert.equal(r.conflicts.length, merge3(O, B, A).conflicts.length);
    assert.equal(merge3(O, A, O).result, A);
    assert.equal(merge3(O, O, B).result, B);
    assert.equal(merge3(O, A, A).result, A);
    if (r.conflicts.length) continue;
    clean++;
    const ca = count(a), cb = count(b), cr = count(r.result.split('\n'));
    for (const [l, k] of ca) if (l) assert.ok((cr.get(l) || 0) >= Math.min(k, cb.get(l) || 0), JSON.stringify({ O, A, B, r: r.result, l }));
  }
  assert.ok(clean > 500, `沒有衝突的 ${clean} 組`);
});

test('三方合併：區塊陣列依編號合，順序、刪除、勾選都處理', () => {
  const base = [P('b_1', '一'), P('b_2', '二'), P('b_3', '三')];
  const a = [P('b_1', '一（手機改）'), P('b_2', '二'), P('b_3', '三'), P('b_4', '手機新增')], b = [P('b_3', '三'), P('b_1', '一'), P('b_2', '二'), P('b_5', '電腦新增')];
  const r = merge3(base, a, b);
  assert.deepEqual(r.conflicts, []);
  assert.deepEqual(new Set(r.result.map((x) => x.id)), new Set(['b_1', 'b_2', 'b_3', 'b_4', 'b_5']));
  assert.equal(r.result.find((x) => x.id === 'b_1').content, '一（手機改）');
  assert.ok(r.result.findIndex((x) => x.id === 'b_3') < r.result.findIndex((x) => x.id === 'b_1')); // 電腦搬過的順序有留下
  const gone = merge3(base, [base[0], base[2]], base);
  assert.deepEqual(gone.result.map((x) => x.id), ['b_1', 'b_3']);
  const fight = merge3(base, [base[0], base[2]], [base[0], P('b_2', '二，補了很重要的一句話'), base[2]]);
  assert.equal(fight.conflicts[0].kind, 'delete-edit');
  assert.ok(fight.result.some((x) => x.content.includes('很重要'))); // 一邊刪、一邊改：留下改過的，不默默丟掉
});

test('三方合併：整個物件丟進來也可以，標籤兩邊加的都加、刪的就刪', () => {
  const base = { id: 'note_1', title: '會議', tags: ['工作', '舊'], props: { 地點: 'A' }, pinned: false };
  const r = merge3(base, { ...base, title: '首頁會議', tags: ['工作', '舊', '設計'] }, { ...base, tags: ['工作', '預算'], props: { 地點: 'A', 人數: 4 }, pinned: true });
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.result.title, '首頁會議');
  assert.deepEqual([...r.result.tags].sort(), ['工作', '設計', '預算'].sort());
  assert.deepEqual(r.result.props, { 地點: 'A', 人數: 4 });
  assert.equal(r.result.pinned, true);
  const c = merge3({ due: '2026-12-24' }, { due: '2026-12-25' }, { due: '2026-12-26' });
  assert.equal(c.conflicts[0].path, 'due');
});

test('夠快：一萬五千字改四百處在一秒內', () => {
  const a = Array.from({ length: 1500 }, line), b = edit(a, 400), t = cpu();
  diffWords(a.join('\n'), b.join('\n'));
  assert.ok(cpu() - t < 1000);
});

test('diff.mjs 不回頭引用 merge.mjs：互相引用的話，造物的應用就做不成單一 HTML 檔', async () => {
  const { readFileSync } = await import('node:fs'), FROM = /^\s*(?:import|export)\s[^'"\n]*?from\s*['"](\.[^'"]+)['"]|^\s*import\s*['"](\.[^'"]+)['"]/gm, seen = new Set();
  const walk = (url) => { if (seen.has(url.href)) return; seen.add(url.href); for (const m of readFileSync(url, 'utf8').matchAll(FROM)) walk(new URL(m[1] || m[2], url)); };
  walk(new URL('../../chizu/text/diff.mjs', import.meta.url)); const names = [...seen].map((u) => u.split('/chizu/')[1]);
  assert.ok(names.includes('text/seg.mjs'), '應該走得到 diff.mjs 引用的檔'); assert.ok(!names.includes('text/merge.mjs'), 'diff.mjs（或它引用的檔）又引用了 merge.mjs');
  assert.equal((await import('../../chizu/text/index.mjs')).merge3, merge3, '總入口還是拿得到 merge3'); assert.equal((await import('../../chizu/text/diff.mjs')).merge3, undefined);
});
