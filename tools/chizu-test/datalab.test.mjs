// 資料實驗室的計算：讀懂欄位、找毛病、整理步驟、合併、一句話問。跑法：node --test tools/chizu-test/datalab.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../chizu/modules/datalab/engine/engine.mjs';
import { mainBlock } from '../../chizu/modules/datalab/engine/frame.mjs';
import { checkSteps } from '../../chizu/modules/datalab/engine/steps.mjs';
import { doubt } from '../../chizu/modules/datalab/engine/say.mjs';

const bytes = (rows) => new TextEncoder().encode(rows.join('\n'));
const lab = async (rows, part) => { const e = new Engine(); await e.load({ name: 'a.csv', bytes: bytes(rows) }); if (part) await e.load({ id: 'p1', name: 'b.csv', bytes: bytes(part) }); return e; };
const rowsOf = (e, steps) => e.page({ steps, from: 0, to: 100 }).rows;
const SHOP = ['日期,店家,分類,金額,會員,編號', '114/1/5,全聯,日用品,"1,200",是,001', '114/1/9,全聯 ,日用品,300,否,002', '114/2/3,Starbucks,飲料,150,是,003', '114/2/4,STARBUCKS,飲料,N/A,是,004', '114/2/4,STARBUCKS,飲料,N/A,是,004', '114/3/1,誠品,學習,450,否,005'];

test('讀檔：千分位、民國年、是否認得出來，001 留著零', async () => {
  const e = await lab(SHOP), r = e.run({ steps: [] }), c = Object.fromEntries(r.profile.cols.map((x) => [x.name, x]));
  assert.deepEqual(r.cols.map((x) => x.type), ['date', 'text', 'text', 'number', 'bool', 'text']);
  assert.deepEqual([c.日期.min, c.日期.max], ['2025-01-05', '2025-03-01']); assert.deepEqual([c.金額.sum, c.金額.miss], [2100, 2]); assert.equal(rowsOf(e, [])[0][5], '001');
});
test('有錢號和百分比的欄照樣能算，貼上的 Tab 表格也讀得懂', async () => {
  const e = await lab(['品名\t價格\t折扣', '拿鐵\tNT$120\t90%', '紅茶\tNT$60\t85%']), r = e.run({ steps: [] });
  assert.deepEqual(r.cols.map((x) => [x.type, x.fmt]), [['text', undefined], ['number', 'money:NT$'], ['number', 'percent']]); assert.equal(r.profile.cols[1].sum, 180);
});
test('看得出毛病，一次整理好之後就沒有了；原本的資料不變', async () => {
  const e = await lab(SHOP), first = e.run({ steps: [] }), safe = first.profile.tips.filter((t) => t.safe); assert.ok(safe.length >= 3, first.profile.tips.map((t) => t.text).join('／'));
  const steps = safe.map((t, i) => ({ id: 's' + i, ...t.step })), done = e.run({ steps }); assert.equal(done.n, 5); assert.equal(done.profile.dup, 0); assert.equal(done.profile.tips.filter((t) => t.safe).length, 0);
  assert.deepEqual([...new Set(rowsOf(e, steps).map((r) => String(r[1]).toLowerCase()))].sort(), ['starbucks', '全聯', '誠品']); assert.equal(e.run({ steps: [] }).n, 6);
});
test('關掉的步驟不算；用到的欄不見了，說清楚是哪一欄，其他步驟照做', async () => {
  const e = await lab(SHOP), r = e.run({ steps: [{ id: 'a', op: 'drop', cols: ['分類'] }, { id: 'b', op: 'filter', where: [{ col: '分類', is: 'is', value: '飲料' }] }, { id: 'c', op: 'limit', n: 2 }] });
  assert.match(r.report[1].warn, /分類/); assert.equal(r.n, 2); assert.equal(e.run({ steps: [{ id: 'a', op: 'limit', n: 2, off: true }] }).n, 6);
});
test('拆欄、統一寫法、算式、分組', async () => {
  const e = await lab(['人,單價,數量', '王 小明,10,3', '林 小美,20,2', '王 阿德,5,4']), steps = [{ id: '1', op: 'split', col: '人', by: ' ' }, { id: '2', op: 'compute', name: '小計', formula: '{單價} * {數量}' }], r = e.run({ steps }), names = r.cols.map((c) => c.name);
  const family = names[0].startsWith('人') ? names.find((n) => /1/.test(n)) || names[0] : names[0]; const got = e.page({ steps: [...steps, { id: '3', op: 'group', by: [{ col: family }], values: [{ fn: 'sum', col: '小計' }] }], from: 0, to: 9 }).rows; assert.deepEqual(Object.fromEntries(got), { 王: 50, 林: 40 });
});
test('合併兩份：補上資料，對不到的留空白；只留對得上的', async () => {
  const e = await lab(['店家,金額', '全聯,10', '誠品,20', '路邊攤,5'], ['店家,老闆', '全聯,阿明', '誠品,小美']), join = (how) => rowsOf(e, [{ id: 'j', op: 'join', part: 'p1', how, left: '店家', right: '店家' }]);
  assert.deepEqual(join('left'), [['全聯', 10, '阿明'], ['誠品', 20, '小美'], ['路邊攤', 5, null]]); assert.equal(join('inner').length, 2);
});
test('一句話問：分組、條件、前幾名、兩欄相乘都算對；聽不懂就老實說', async () => {
  const e = await lab(['品名,價格,售出,上架日', '拿鐵,120,35,2025-01-05', '紅茶,60,120,2025-02-01', '可頌,75,48,2025-02-14', '拿鐵,120,41,2025-03-05']), ask = async (q) => e.ask({ steps: [], q });
  const top = await ask('每個品名的價格乘以售出總和'); assert.deepEqual(top.table.rows, [['拿鐵', 9120], ['紅茶', 7200], ['可頌', 3600]]); assert.match(top.text, /拿鐵最高，9,120/);
  assert.equal((await ask('二月的售出總和')).table.rows[0][0], 168); assert.equal((await ask('超過 100 元的有幾筆')).table.rows[0][0], 2); assert.deepEqual((await ask('價格最低的 2 筆')).table.rows.map((r) => r[1]), [60, 75]);
  assert.equal(await ask('今天天氣如何'), null); assert.match((await ask('小明的售出總和')).spec.left, /小明/);
});
test('沒有日期欄也聽得懂「哪個月」「誰」「哪家」；真的沒有那種欄位就說沒有，不把字丟回來', async () => {
  const rows = ['月份,金額', '一月,90', '二月,120', '三月,150', '三月,20'], e = await lab(rows), ask = (q, x = e) => x.ask({ steps: [], q }), clean = async (q, x) => { const r = await ask(q, x); assert.equal(doubt(r.spec), '', `${q}：${doubt(r.spec)}`); return r; };
  for (const q of ['哪個月最多', '哪個月花最多', '哪一個月的金額最高', '每個月花多少', '月份最多']) assert.deepEqual((await clean(q)).table.rows[0], ['三月', 170], q);
  const byNumber = await lab(['月份,金額', '1,90', '2,120', '3,150']); assert.deepEqual((await clean('哪個月最多', byNumber)).table.rows[0], [3, 150]);
  const shop = await lab(['店家,業務,銷售額', '東店,小明,100', '西店,小美,300', '東店,小明,150']); assert.deepEqual((await clean('哪家店賣最多', shop)).table.rows[0], ['西店', 300]); assert.deepEqual((await clean('誰的銷售額最高', shop)).table.rows[0], ['小美', 300]);
  const none = await ask('每個月賣多少', shop); assert.equal(none.spec.left, ''); assert.equal(doubt(none.spec), '這份資料沒有日期的欄位'); assert.equal(none.table.rows[0][0], 550);
  assert.match(doubt((await ask('小明的爸爸哪個月最多')).spec), /小明/);
});
test('外面給的步驟先檢查：沒有的欄、沒有的動作都擋下來', () => {
  const r = checkSteps([{ op: 'group', by: [{ col: '分類' }], values: [{ fn: 'sum', col: '金額' }] }, { op: 'group', by: [{ col: '不存在' }], values: [{ fn: 'count' }] }, { op: 'rm -rf' }], [{ name: '分類', type: 'text' }, { name: '金額', type: 'number' }]);
  assert.equal(r.steps[0].op, 'group'); assert.ok(r.bad.length >= 1); assert.ok(r.steps.every((s) => s.op !== 'rm -rf'));
});
test('工作表旁邊還有一塊小表時，只拿大的那一塊', () => {
  const r = mainBlock([['日期', '金額', '', '分類', '合計'], ['1/1', 5, '', '吃飯', 5], ['1/2', 8, '', '', ''], ['1/3', 9, '', '', '']]); assert.deepEqual(r.rows, [['日期', '金額'], ['1/1', 5], ['1/2', 8], ['1/3', 9]]); assert.equal(r.more, true);
});
test('加之前先試算：排序先給看照著排的那一欄，去空白說得出改了幾格，原本的資料不動', async () => {
  const e = await lab([['店', '金額'], ['全聯 ', '30'], ['誠品', '90'], ['全聯', '10']]); const before = JSON.stringify(e.page({ steps: [] }).rows);
  const s = e.peek({ draft: { op: 'sort', by: [{ col: '金額', desc: true }] } }); assert.deepEqual(s.table.cols.map((c) => c.name), ['金額', '店']); assert.deepEqual(s.table.rows.map((r) => r[0]), [90, 30, 10]);
  const t = e.peek({ draft: { op: 'trim', cols: [] } }); assert.equal(t.rows.length, 1); assert.deepEqual([t.rows[0].from, t.rows[0].to], ['全聯 ', '全聯']); assert.equal(JSON.stringify(e.page({ steps: [] }).rows), before);
});
