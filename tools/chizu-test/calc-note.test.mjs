// 算式筆記：變數、單位、百分比、折扣、上一行、加總、日期；寫錯的那一行不影響別行。
import test from 'node:test';
import assert from 'node:assert/strict';
import { NOTE_HELP, evaluateNote } from '../../chizu/calc/calcnote.mjs';

const NOW = '2026-12-24T09:30:00+08:00';
const run = (text, options) => evaluateNote(text, { now: NOW, ...options });
const shown = (text, options) => run(text, options).map((r) => (r.error ? `錯誤：${r.error}` : r.display));
const lines = (pairs) => { for (const [text, want] of pairs) assert.equal(shown(text).at(-1), want, text); };

test('回傳的形狀', () => {
  const r = run('單價 = 120\n數量 = 3\n單價 * 數量\n\n# 標題\n// 註解\n記得帶傘\n1 / 0');
  assert.deepEqual(r.map((x) => [x.line, x.kind, x.value, x.display, x.error]), [[1, 'value', 120, '120', null], [2, 'value', 3, '3', null], [3, 'value', 360, '360', null], [4, 'blank', null, '', null], [5, 'heading', null, '', null], [6, 'comment', null, '', null], [7, 'text', null, '', null], [8, 'error', null, '', '除數是 0，算不出來。']]);
  assert.deepEqual([r[0].name, r[1].name, run('120 元 * 3')[0].unit, run('5%')[0].value], ['單價', '數量', '元', 0.05]);
  assert.deepEqual(run('').map((x) => x.kind), ['blank']);
  assert.deepEqual(evaluateNote('1 + 1\r\n2 + 2').map((x) => x.display), ['2', '4']); // Windows 的換行、沒給現在時間
});

test('小抄裡的每一個範例都算得出來', () => { for (const h of NOTE_HELP) assert.equal(shown(h.example).at(-1), h.result, h.title); });

test('變數：中文、含空白的運算、改名、用到後面的變數、從外面給', () => {
  lines([['單價 = 120\n數量 = 3\n單價*數量+50', '410'], ['單價 = 120\n數量 = 3\n單價乘以數量', '360'], ['A = 5\na * 2', '10'], ['稅率 = 5%\n1200 + 稅率', '1,260'], ['稅率 = 5%\n1200 * (1 + 稅率)', '1,260'], ['x = 1\nx = x + 1\nx', '2'], ['總計 = 100 * 3\n總計', '300']]);
  assert.deepEqual(shown('單價 * 3'), ['錯誤：還沒有「單價」。先在上面寫一行「單價 = 數字」。']);
  assert.match(shown('後面 = 後來 * 2\n後來 = 3')[0], /「後來」在第 2 行才出現/);
  assert.deepEqual(shown('單價 * 2', { vars: { 單價: 99 } }), ['198']);
  assert.match(shown('constructor + 1')[0], /還沒有「constructor」/);
});

test('單位與單價', () => {
  lines([['120 元 * 3', '360 元'], ['120元*3個', '360 元'], ['600 元 / 5 人', '120 元/人'], ['120 元/人 * 5 人', '600 元'], ['5 公斤 + 300 公克', '5.3 公斤'], ['60 公里/小時 * 2.5 小時', '150 公里'], ['120 公里 / 2 小時', '60 公里/小時'], ['120 公里 / 2 小時 換 m/s', '16.666667 公尺/秒'], ['3 公尺 * 4 公尺', '12 平方公尺'], ['3 公尺 * 4 公尺 換 坪', '3.63 坪'], ['1200 W * 8 小時 * 30 天', '288 度電'], ['1200 W * 8 小時 * 30 天 * 3.5 元/度電', '1,008 元'], ['120 元/斤 * 500 公克', '100 元'], ['24 坪 * 30 萬/坪', '7,200,000'], ['100 Mbps * 1 小時 換 GB', '45 GB'], ['3 小時 20 分 + 50 分', '4 小時 10 分'], ['25 °C 換 °F', '77 °F'], ['5 呎 8 吋 換 公分', '172.72 公分'], ['8 小時 * 5 天', '40 小時']]);
  assert.match(shown('3 公斤 + 2 公尺')[0], /公斤和公尺不能相加/);
});

test('自己訂的換算與匯率', () => {
  assert.deepEqual(shown('1 美金 = 32.1 元\n50 美金 換 元\n100 元 + 5 美金\n1 箱 = 12 瓶\n3 箱 換 瓶\n24 瓶 換 箱').slice(1), ['1,605 元', '260.5 元', '12 瓶', '36 瓶', '2 箱']);
  assert.match(shown('5 歐元 換 元')[0], /還不知道匯率/);
  assert.deepEqual(shown('5 歐元 換 元', { rates: { EUR: 35 } }), ['175 元']);
});

test('百分比、折扣、成', () => lines([['1200 + 5%', '1,260'], ['1200 - 20%', '960'], ['1200 * 5%', '60'], ['1200 的 5%', '60'], ['5% of 1200', '60'], ['20% off 1200', '960'], ['1200 打 8 折', '960'], ['1200打85折', '1,020'], ['1200 打九折', '1,080'], ['1200 打八五折', '1,020'], ['1200 打對折', '600'], ['1200 的 3 成', '360'], ['300 是 1200 的幾 %', '25%'], ['300 / 1200 換 %', '25%'], ['1200 元 打 8 折 * 2', '1,920 元']]));

test('上一行、小計、總計、平均', () => {
  assert.deepEqual(shown('120 * 3\nprev + 50\nans * 2'), ['360', '410', '820']);
  assert.deepEqual(shown('# 旅費\n機票 12000\n住宿 3500 * 3\n餐費：800*4 // 四天\nsum\navg\n\n# 其他\n伴手禮 1,500\n小計\n總計').filter(Boolean), ['12,000', '10,500', '3,200', '25,700', '8,566.666667', '1,500', '1,500', '27,200']);
  assert.match(shown('prev + 1')[0], /^錯誤：/);
  assert.deepEqual(shown('10\nabc + 1\nprev * 2')[2], '20'); // 上一個算得出來的結果
});

test('日期與時刻', () => lines([['今天 + 30 天', '2027/1/23'], ['2026-12-31 - 今天', '7 天'], ['今天 到 2027/1/31', '38 天'], ['2027-01-31 + 1 個月', '2027/2/28'], ['2024-02-29 + 1 年', '2025/2/28'], ['9:30 到 18:00', '8 小時 30 分'], ['22:00 到 06:00', '8 小時'], ['15:30 + 90 分', '17:00'], ['下午 3:30 - 9:00', '6 小時 30 分'], ['2026/12/24 15:00 + 10 小時', '2026/12/25 01:00'], ['現在', '2026/12/24 09:30']]));

test('數字與函式', () => {
  lines([['三百二十 + 5', '325'], ['3萬5 + 1', '35,001'], ['1.5億', '150,000,000'], ['1,234.5 * 2', '2,469'], ['2^10', '1,024'], ['-2^2', '-4'], ['2(3+4)', '14'], ['3 x 4', '12'], ['10 mod 3', '1'], ['0.1 + 0.2', '0.3'], ['120 * 3 =', '360'], ['$100 * 3', '$300'], ['NT$1,200 / 7', 'NT$171.43'], ['round(3.14159, 2)', '3.14'], ['max(1, 200)', '200'], ['四捨五入(2.5)', '3'], ['sin(30 度)', '0.5'], ['１２０ ＊ ３', '360'], ['120 × 3 ÷ 4', '90']]);
  const bad = (text) => { const [r] = run(text); return [r.error, r.at]; };
  assert.deepEqual([bad('(1+2'), bad('1+2)'), bad('3 +')], [['少了右括號。', 0], ['多了一個右括號。', 3], ['算式還沒寫完。', 3]]);
  assert.match(bad('sqrt(-1)')[0], /負數不能開根號/);
});

test('一般的筆記不會被當成算式', () => assert.deepEqual(run('去 7-11 買水\n記得帶傘\n備註：記得帶傘\n- 買牛奶\nhttps://example.com/a/1\n2026 年的計畫\n電話 0912-345-678').map((r) => r.kind), Array(7).fill('text')));

test('亂打也不會出錯，長筆記很快算完', () => {
  const words = ['1', '2.5', '單價', '元', '公斤', '%', '+', '-', '*', '/', '(', ')', '=', ' ', '\n', '打', '折', 'sum', 'prev', '今天', '換', '^', '的', ',', '#', '//', '三', '萬', ':', 'abs', "'", '"', '\\', '💧'];
  let seed = 7;
  const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 3000; i++) { const text = Array.from({ length: 1 + Math.floor(next() * 14) }, () => words[Math.floor(next() * words.length)]).join(''); const r = run(text); assert.equal(r.length, text.split('\n').length, text); assert.ok(r.every((x) => x.error === null || /。$/.test(x.error)), JSON.stringify([text, r])); }
  const t = performance.now(), long = run(Array.from({ length: 3000 }, (_, i) => `項目${i} = ${i} 元 * 3 // 註解`).join('\n') + '\n總計');
  assert.equal(long.at(-1).value, 3 * 2999 * 3000 / 2);
  assert.ok(performance.now() - t < 1000, `${Math.round(performance.now() - t)} 毫秒`);
  assert.deepEqual(run('早餐 65\n午餐 120\n\nsum\n點心 40\nsum\n# 晚上\n晚餐 200\nsum\ntotal').filter((r) => /^(?:sum|total)$/.test(r.name || '') || !r.name).map((r) => r.value), [null, 185, 40, null, 200, 425], '一段一段加');
  const t2 = performance.now();
  run('('.repeat(5000) + '1' + ')'.repeat(5000)); run('1' + '+1'.repeat(20000)); run('1 '.repeat(20000)); run('公'.repeat(20000));
  assert.ok(performance.now() - t2 < 2000, `${Math.round(performance.now() - t2)} 毫秒`);
});
