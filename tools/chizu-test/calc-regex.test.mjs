// 正規表示式：結果跟語言內建的一樣、寫錯有白話說明、跑不完的樣式擋得住也停得下來。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { FLAG_HELP, replaceRegex, riskOf, runRegex, testRegex } from '../../chizu/calc/regex.mjs';

const WORKER_URL = new URL('../../chizu/calc/regex-worker.mjs', import.meta.url).href;
/** Node 的 Worker 收發訊息的方式和瀏覽器不同，接一下；裡面跑的是同一支程式。 */
const createWorker = () => new Worker(`import('${WORKER_URL}').then(({ answer }) => { const { parentPort } = require('node:worker_threads'); parentPort.on('message', (m) => parentPort.postMessage(answer(m))); });`, { eval: true });

test('回傳的形狀：位置、每一組括號、名字', () => {
  const r = testRegex('(?<品名>[^\\d\\s]+)\\s*(\\d+)元', 'g', '蘋果 30元、香蕉25元');
  assert.deepEqual(r, { ok: true, count: 2, truncated: false, error: null, groups: ['品名', 2], matches: [{ index: 0, end: 6, text: '蘋果 30元', groups: [{ name: '品名', index: 0, text: '蘋果' }, { name: 2, index: 3, text: '30' }] }, { index: 6, end: 12, text: '、香蕉25元', groups: [{ name: '品名', index: 6, text: '、香蕉' }, { name: 2, index: 9, text: '25' }] }] });
  assert.deepEqual([testRegex('(a)|(b)', 'g', 'b').matches[0].groups, testRegex('\\d', '', '12').count, testRegex('x', 'g', 'abc').count], [[{ name: 1, index: -1, text: null }, { name: 2, index: 0, text: 'b' }], 1, 0]);
});

test('旗標、空的比對、表情符號、比對太多時截斷', () => {
  assert.deepEqual([testRegex('ABC', 'i', 'xabc').matches[0].index, testRegex('^b', 'gm', 'a\nb\nb').count, testRegex('a.b', 's', 'a\nb').count, testRegex('(?i)ABC', '', 'abc').count], [1, 2, 1, 1]);
  assert.deepEqual(testRegex('x*', 'g', '😀x').matches.map((m) => [m.index, m.text]), [[0, ''], [2, 'x'], [3, '']]);
  assert.deepEqual([testRegex('^.$', '', '😀').count, testRegex('\\p{Script=Han}+', 'g', '中文 abc 字').matches.map((m) => m.text)], [1, ['中文', '字']]);
  const many = testRegex('a', 'g', 'a'.repeat(6000));
  assert.deepEqual([many.count, many.truncated], [5000, true]);
  assert.ok(Object.keys(FLAG_HELP).includes('g'));
});

test('跟內建的 matchAll 對照', () => {
  const text = '訂單 A-001：NT$1,200（2026/12/24）\n電話 02-1234-5678、0912-345-678\nmail: a.b+c@example.com.tw https://x.tw/?q=1#z  ';
  for (const p of ['\\d+', '[A-Z]-\\d{3}', 'NT\\$([\\d,]+)', '(\\d{4})/(\\d{2})/(\\d{2})', '0\\d{1,3}-\\d{3,4}-\\d{3,4}', '[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+', 'https?://\\S+', '\\s+$', '^.*?：', '(?:電話|mail)\\s*:?\\s*(\\S+)', '\\b\\w', '[^\\x00-\\x7f]+', '(?=\\d{4})\\d\\d', '(.)\\1', '', '[\\]\\[()]|（']) {
    if (!p) continue;
    const want = [...text.matchAll(new RegExp(p, 'gmu'))].map((m) => [m.index, m[0], ...m.slice(1).map((x) => x ?? null)]);
    assert.deepEqual(testRegex(p, 'gm', text).matches.map((m) => [m.index, m.text, ...m.groups.map((g) => g.text)]), want, p);
  }
});

test('寫錯的樣式：說明原因與位置', () => {
  for (const [p, pattern, pos] of [['(abc', /左括號 \( 沒有關起來/, 0], ['abc)', /多了一個右括號/, 3], ['[a-z', /左中括號/, 0], ['*a', /前面沒有東西可以重複/, 0], ['a**', /連續寫了兩個重複符號/, 2], ['[z-a]', /前後顛倒.*\[a-z\]/, 1], ['a{5,2}', /次數顛倒.*\{2,5\}/, 1], ['abc\\', /最後多了一個反斜線/, 3], ['(?<=a)b', /舊版 iPhone/, 0], ['(?<n>a)(?<n>b)', /一樣的名字/, 0], ['', /樣式是空的/, 0]]) { const r = testRegex(p, 'g', 'abc'); assert.deepEqual([r.ok, r.matches, r.pos, pattern.test(r.error)], [false, [], pos, true], `${p} → ${r.error}（${r.pos}）`); }
  assert.match(testRegex('a', 'gq', 'a').error, /沒有「q」這個選項/);
});

test('擋掉會停不下來的樣式，正常的不誤擋', () => {
  for (const p of ['(a+)+$', '(a*)*b', '(\\w+\\s?)*$', '([a-z]+)*\\d', '(a|a)*b', '(a|ab|b)*c'.replace('ab|', 'a|'), '(.*)*x', '(\\d+|\\w)+!', '((a+)b?)+$', '(?:x+)+y']) assert.ok(riskOf(p), p);
  for (const p of ['(\\d+,)*\\d+', '(?:\\d{1,3})(?:,\\d{3})*', '[\\w.]+@\\w+(\\.\\w+)+', '(a+b)+', '(?:"[^"]*",?)+', '^\\s*(\\S+)\\s*$', '(ab|cd)+', '(\\w+)\\s(\\w+)', 'a+b+c+', '(?:https?://)?[\\w.]+/\\S*', '([A-Z][a-z]+ )+', '\\d+(\\.\\d+)?']) assert.equal(riskOf(p), null, p);
  const r = testRegex('(a+)+$', '', 'aaaa');
  assert.deepEqual([r.ok, r.risky, /停不下來/.test(r.error)], [false, true, true]);
});

test('放在 Worker 裡跑：跑得完就回結果，跑不完就關掉並說明', async () => {
  const t = performance.now(), slow = await runRegex('(a+)+$', '', 'a'.repeat(40) + 'b', { timeout: 400, createWorker });
  assert.deepEqual([slow.ok, slow.count, /0\.4 秒還沒有結果，已經停下來/.test(slow.error)], [false, 0, true]);
  assert.ok(performance.now() - t < 3000);
  const fine = await runRegex('(\\d+)元', 'g', '50元 80元', { timeout: 5000, createWorker });
  assert.deepEqual(fine.matches.map((m) => m.groups[0].text), ['50', '80']);
  const risky = await runRegex('(a+)+$', '', 'aaaa', { timeout: 5000, createWorker }); // 有風險但這次跑得完：給結果，附上提醒
  assert.deepEqual([risky.ok, risky.count, /停不下來/.test(risky.warning)], [true, 1, true]);
  assert.equal((await runRegex('(a+)+$', '', 'aaaa')).risky, true); // 沒有 Worker 的環境只跑安全的樣式
});

test('取代：用 $1、$<名字>，回報換了幾處', () => {
  assert.deepEqual(replaceRegex('(\\d+)元', 'g', '50元 80元', 'NT$$$1'), { ok: true, text: 'NT$50 NT$80', count: 2, error: null });
  assert.deepEqual(replaceRegex('(?<年>\\d{4})/(?<月>\\d+)', '', '2026/12 2027/1', '$<月>月$<年>'), { ok: true, text: '12月2026 2027/1', count: 1, error: null });
  const bad = replaceRegex('(', 'g', 'abc', 'x');
  assert.deepEqual([bad.ok, bad.text, bad.count], [false, 'abc', 0]);
});
