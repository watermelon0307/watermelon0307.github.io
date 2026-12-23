// 剪貼簿的純邏輯：認種類、像密碼的不留、片語的變數。
import test from 'node:test';
import assert from 'node:assert/strict';
import { sense, secretLike, linkParts } from '../../chizu/modules/clipboard/sense.mjs';
import { asks, fillIn, uses } from '../../chizu/modules/clipboard/phrases.mjs';
import { actionOf } from '../../chizu/modules/toolbox/logic/cases.mjs';

test('認得出是什麼', () => {
  const cases = {
    link: ['https://chizu.app/a?b=1', 'www.taiwan.net.tw'], email: ['hello@example.com'], color: ['#FFD66B', '#fff', 'rgb(94, 129, 172)', 'hsl(44 100% 71%)'],
    phone: ['0912-345-678', '02-2345-6789', '(02) 2345-6789 #12', '+886 912 345 678'], number: ['NT$ 12,480', '42', '3.14', '80%'], address: ['新北市永和區中正路 123 號 4 樓', '234 新北市永和區永和路二段 5 號', '1600 Amphitheatre Parkway Ave'],
    code: ['const a = 1;\nreturn a;', '{"a":1,"b":[2]}', '<div class="x">你好</div>\n<p>;</p>', 'npm install foo && npm run build'], text: ['永和的豆漿店清晨四點就亮燈。', '好；那就這樣，明天見。', '2026 年的計畫：先把書讀完', '他說「路上小心」']
  };
  for (const [type, list] of Object.entries(cases)) for (const t of list) assert.equal(sense(t), type, t);
  assert.deepEqual(linkParts('https://www.github.com/a/b?c=1'), ['github.com', '/a/b?c=1']);
});
test('像密碼的不留，一般的字照留', () => {
  for (const t of ['tR7!kq9#Lm2x', '密碼：hunter2024', '你的驗證碼是 482913', 'ghp' + '_a1B2c3D4e5F6g7H8i9J0k1L2', '4111 1111 1111 1111', 'A123456789', ['BEGIN', 'END'].map((x) => `-----${x} PRIVATE KEY-----`).join('\nabc\n')]) assert.notEqual(secretLike(t), '', t);
  for (const t of ['永和的豆漿店', 'https://example.com/a1B2c3?x=9&y=Zz!', '0912-345-678', 'hello@example.com', '#FFD66B', 'IMG_20260512_101112.jpg', '訂單編號 TW20260512001', 'camelCaseName', 'src/core/store.mjs', '3f2504e0-4f89-11d3-9a0c-0305e82c3301', '忘記密碼的時候按這裡']) assert.equal(secretLike(t), '', t);
});
test('片語：日期自己換、要填的會問、游標停在指定的地方', () => {
  const now = new Date(2026, 11, 23, 14, 5), t = '{對方稱呼} 您好，今天是 {日期}（{星期}）。{游標}\n{姓名} 敬上'; assert.deepEqual(asks(t), ['對方稱呼', '姓名']); assert.deepEqual(asks(t, { name: '小永' }), ['對方稱呼']); assert.equal(uses(t, '剪貼簿'), false);
  const r = fillIn(t, { now, name: '小永', values: { 對方稱呼: '王老師' } }); assert.equal(r.text, '王老師 您好，今天是 2026/12/23（星期三）。\n小永 敬上'); assert.equal(r.text.slice(0, r.cursor), '王老師 您好，今天是 2026/12/23（星期三）。');
  assert.deepEqual(fillIn('明天是 {明天}', { now: new Date(2026, 11, 31) }), { text: '明天是 1月1日', cursor: -1 }); assert.deepEqual(fillIn('{ 不是變數 \n}'), { text: '{ 不是變數 \n}', cursor: -1 });
});
test('改寫：大小寫、全形半形、接成一段', () => {
  assert.equal(actionOf('half').run('ＡＢＣ１２３'), 'ABC123'); assert.equal(actionOf('full').run('abc'), 'ａｂｃ'); assert.equal(actionOf('upper').run('abc 中文'), 'ABC 中文'); assert.equal(actionOf('blank').run('一\n\n二'), '一\n二'); assert.equal(actionOf('join').run('今天天氣\n很好'), '今天天氣很好');
});
