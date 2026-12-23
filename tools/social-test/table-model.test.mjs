// 共享資料庫的計算（os/mini/table-model.mjs）：算式、篩選、排序、分組、CSV、猜欄位。不開瀏覽器：node tools/social-test/table-model.test.mjs
import { strict as assert } from 'node:assert';
import * as M from '../../os/mini/table-model.mjs';
const ok = (t) => console.log('✓ ' + t), eq = assert.deepEqual;
const now = new Date(2026, 11, 23, 10).getTime();
const sheet = { data: { c_a: { n: '單價', t: 'num', o: 2, f: 'NT$' }, c_b: { n: '數量', t: 'num', o: 1 }, c_k: { n: '分類', t: 'pick', o: 3, opts: { x: { n: '吃的', o: 1, t: 't1' }, y: { n: '用的', o: 0, t: 't2' } } }, c_d: { n: '日期', t: 'date', o: 4 }, c_c: { n: '買了', t: 'check', o: 5 }, c_w: { n: '誰', t: 'who', o: 6 }, c_g: { n: '標記', t: 'tags', o: 7, opts: { p: { n: '急', o: 0 }, q: { n: '禮物', o: 1 } } }, c_s: { n: '小計', t: 'calc', o: 8, e: [{ c: 'a' }, '*', { c: 'b' }] }, c_bad: { n: '看不懂', t: '???' }, c_t: { n: '項目', t: 'text', o: 9 }, v_1: { n: '還沒買', o: 1 }, lead: { t: 'sum', c: 's', of: 1000 } } };
const ctx = M.context(sheet, { me: 'me', people: (p) => ({ me: '我', u: '小安' }[p] || ''), now });
const row = (id, title, data, pos = 0) => ({ id, title, data, pos, made: 0, body: '' });
const rows = [row('1', '牛奶', { a: 90, b: 2, k: 'x', d: '2026-12-24', w: ['me'], g: ['p'] }, 1), row('2', '衛生紙 10', { a: 250.5, k: 'y', d: '2026-12-01', c: true, w: ['u', 'me'] }, 2), row('3', '衛生紙 9', { a: -30, b: 1, k: 'zzz' }, 3), row('4', '', { d: '2027-01-02T09:30', g: ['p', 'q'] }, 4)];

eq(ctx.cols.map((c) => c.id), ['t', 'b', 'a', 'k', 'd', 'c', 'w', 'g', 's']); eq(M.columns({ data: {} }).map((c) => c.n), ['名稱']);
eq(M.options(ctx.map.get('k')).map((o) => o.id), ['y', 'x']); eq(M.pack({ id: 'x', n: '名', w: null, e: '' }), { n: '名' });
ok('欄位照順序、第一欄永遠在前、看不懂的種類略過');

eq([M.num(1234567.5), M.num(-1200, { f: 'NT$' }), M.num(90, { f: '¥' }), M.num(12.345, { d: 1, f: '%' }), M.num(0.1 + 0.2), M.num(null)], ['1,234,567.5', '−NT$ 1,200', '¥90', '12.3%', '0.3', '']);
eq([M.dateText('2026-12-26'), M.dateText('2027-01-02T09:30'), M.dateOf('2026-02-30'), M.dateText('亂寫')], [new Date().getFullYear() === 2026 ? '12/26（六）' : '2026/12/26（六）', new Date().getFullYear() === 2027 ? '1/2（六） 09:30' : '2027/1/2（六） 09:30', null, '']);
eq([M.okLink('example.com/a'), M.okLink('javascript:alert(1)'), M.okLink('http://a.co/x'), M.okLink('data:text/html,x'), M.okLink('沒有')], ['https://example.com/a', '', 'https://a.co/x', '', '']);
eq([M.text(rows[0], ctx.map.get('k'), ctx), M.text(rows[2], ctx.map.get('k'), ctx), M.text(rows[1], ctx.map.get('w'), ctx), M.text(rows[0], ctx.map.get('s'), ctx)], ['吃的', '', '小安、我', '180']);
eq([M.patchOf(ctx.map.get('t'), ''), M.patchOf(ctx.map.get('g'), []), M.patchOf(ctx.map.get('a'), 0), M.patchOf(ctx.map.get('c'), false)], [{ title: '' }, { data: { g: null } }, { data: { a: 0 } }, { data: { c: null } }]);
ok('數字、日期、連結的寫法，空的格子會真的清掉');

const get = (o) => (id) => o[id] ?? null, c = (x) => ({ c: x });
eq(M.evaluate([c('a'), '+', c('b'), '*', 2], get({ a: 1, b: 3 })), 7); eq(M.evaluate(['(', c('a'), '+', c('b'), ')', '/', 2], get({ a: 1, b: 3 })), 2);
eq(M.evaluate([c('a'), '/', c('b')], get({ a: 1, b: 0 })), null); eq(M.evaluate([c('a'), '+'], get({ a: 1 })), null); eq(M.evaluate([], get({})), null); eq(M.evaluate(['-', c('a'), '+', c('沒有')], get({ a: 5 })), -5);
eq(M.evaluate(['avg(', c('a'), ',', c('b'), ',', c('x'), ')'], get({ a: 4, b: 2 })), 3); eq(M.evaluate(['sum(', c('a'), ',', c('b'), ')', '-', 1], get({ a: 4, b: 2 })), 5); eq(M.evaluate(['max(', ')'], get({})), 0); eq(M.evaluate([0.1, '+', 0.2], get({})), 0.3);
const loop = new Map([['p', { id: 'p', t: 'calc', e: [c('q')] }], ['q', { id: 'q', t: 'calc', e: [c('p'), '+', 1] }], ['r', { id: 'r', t: 'calc', e: [c('n')] }], ['n', { id: 'n', t: 'num' }]]);
eq([M.loops(loop.get('p'), loop), M.loops(loop.get('r'), loop)], [true, false]); eq(M.calc(row('z', '', {}), loop.get('p'), { map: loop }), 1);
eq(M.formula([c('a'), '*', c('b'), '+', 'sum(', c('a'), ',', c('gone'), ')'], ctx.map), '單價 × 數量 + 加總（單價、（拿掉的欄））');
ok('算式：先乘除後加減、括號、加總平均；寫一半、除以零、繞回自己都不會壞');

const pick = (where) => rows.filter((r) => M.passes(r, where, ctx)).map((r) => r.id).join('');
eq([pick([['t', 'has', '衛生']]), pick([['t', 'not', '衛生']]), pick([['a', 'gt', 80]]), pick([['a', 'lt', 0]]), pick([['a', 'eq', 90]]), pick([['a', 'none']]), pick([['s', 'gt', 100]])], ['23', '14', '12', '3', '1', '4', '1']);
eq([pick([['k', 'in', ['x']]]), pick([['k', 'out', ['x']]]), pick([['g', 'in', ['q']]]), pick([['g', 'out', ['q']]]), pick([['c', 'any']]), pick([['c', 'none']]), pick([['w', 'me']]), pick([['w', 'in', ['u']]])], ['1', '234', '4', '123', '2', '134', '12', '2']);
eq([pick([['d', 'today']]), pick([['d', 'week']]), pick([['d', 'next7']]), pick([['d', 'month']]), pick([['d', 'past']]), pick([['d', 'before', '2026-12-24']]), pick([['d', 'after', '2026-12-24']])], ['', '1', '1', '12', '2', '2', '14']);
eq([pick([['a', 'gt', '']]), pick([['沒有這欄', 'any']]), pick([['k', 'in', []]]), pick([['k', 'in', ['x']], ['c', 'any']])], ['1234', '1234', '1234', '']);
eq(rows.filter((r) => M.search(r, '小安', ctx)).map((r) => r.id), ['2']); eq(rows.filter((r) => M.search(r, '吃的', ctx)).map((r) => r.id), ['1']);
ok('篩選：每種條件；還沒寫完的、欄位已經不在的先不算');

const order = (sort) => M.sortRows(rows, sort, ctx).map((r) => r.id).join('');
eq([order([['t', 1]]), order([['a', -1]]), order([['a', 1]]), order([['k', 1]]), order([['d', 1]]), order([['c', 1], ['a', 1]]), order([]), order([['沒有', 1]])], ['1324', '2134', '3124', '2134', '2143', '3142', '1234', '1234']);
eq(M.groupRows(rows, ctx.map.get('k'), ctx).map((g) => [g.name, g.rows.length]), [['用的', 1], ['吃的', 1], ['還沒選', 2]]);
eq(M.groupRows([], ctx.map.get('k'), ctx, { keep: true }).map((g) => g.name), ['用的', '吃的']); eq(M.groupRows(rows, ctx.map.get('g'), ctx).map((g) => [g.name, g.rows.length]), [['急', 2], ['禮物', 1], ['還沒選', 2]]);
eq(M.groupRows(rows, ctx.map.get('d'), ctx, { month: true }).map((g) => [g.name, g.rows.length]), [['2026 年 12 月', 2], ['2027 年 1 月', 1], ['還沒填', 1]]); eq(M.groupRows(rows, ctx.map.get('c'), ctx).map((g) => [g.name, g.v]), [['還沒', null], ['好了', true]]);
ok('排序（中文裡的數字照大小、空的在最後）與分組');

eq([M.summarize(rows, ctx.map.get('a'), 'sum', ctx), M.summarize(rows, ctx.map.get('a'), 'avg', ctx), M.summarize(rows, ctx.map.get('a'), 'count', ctx), M.summarize(rows, ctx.map.get('c'), 'left', ctx), M.summarize([], ctx.map.get('a'), 'avg', ctx)], [310.5, 103.5, 3, 3, null]);
eq([M.headline(sheet, rows, ctx).part, M.headline(sheet, rows, ctx).note, M.headline(sheet, rows, ctx).rest], [.15, '目標 1,000', '還剩 850']); eq(M.headline({ data: { lead: { t: 'left', c: 'c' } } }, rows, ctx).big, '3'); eq(M.headline({ data: { lead: { t: 'next', c: 'd' } } }, rows, ctx).title, '牛奶'); eq(M.headline({ data: { lead: { t: 'sum', c: '不在了' } } }, rows, ctx), null);
eq(M.headline({ data: { lead: { t: 'pick', c: 'k' } } }, rows, ctx).bars.map((b) => [b.n, b.k]), [['用的', 1], ['吃的', 1]]);
ok('底下的統計與最上面的重點');

eq(M.parseCSV('\uFEFF名稱,說明\r\n"牛奶, 全脂","第一行\n第二行 ""引號"""\r\n,\r\n麵包,'), [['名稱', '說明'], ['牛奶, 全脂', '第一行\n第二行 "引號"'], ['麵包', '']]);
eq(M.parseCSV('a\tb\n1\t2'), [['a', 'b'], ['1', '2']]); eq(M.parseCSV('a;b;c\n1;2;3')[1], ['1', '2', '3']); eq(M.parseCSV(''), []); eq(M.parseCSV('只有一欄\n一'), [['只有一欄'], ['一']]);
eq(['1,234', 'NT$ 1,200', '(300)', '12%', '-5', '１２', '12 個', '¥-90', '0912345678', '1.5'].map(M.readNum), [1234, 1200, -300, 12, -5, null, null, -90, 912345678, 1.5]);
eq(['2026/1/5', '2026-01-05 9:30', '1/5', '2026年1月5日', '1月5日', '13/40', '2026-02-30', '5/1/2026'].map((x) => M.readDate(x, 2026)), ['2026-01-05', '2026-01-05T09:30', '2026-01-05', '2026-01-05', '2026-01-05', null, null, '2026-05-01']);
eq([['1', '2,000'], ['2026/1/1', '2026/1/2'], ['是', '否'], ['https://a.b/c', 'https://a.c'], ['吃', '用', '吃', '用', '吃'], ['0912345678', '0922000111'], ['隨便', '寫寫'], []].map(M.guess), ['num', 'date', 'check', 'link', 'pick', 'text', 'text', 'text']);
const pc = { t: 'pick', n: '分類' }, ids = ['吃的', '用的', '吃的', ''].map((x) => M.convert(x, pc)); eq(ids[0], ids[2]); eq(ids[3], null); eq(Object.values(pc.opts).map((o) => o.n), ['吃的', '用的']);
eq(M.convert('急、禮物', { t: 'tags', opts: { p: { n: '急' }, q: { n: '禮物' } } }), ['p', 'q']); eq([M.convert('★★★☆☆', { t: 'stars' }), M.convert('7', { t: 'stars' }), M.convert('是', { t: 'check' }), M.convert('否', { t: 'check' }), M.convert('javascript:x', { t: 'link' })], [3, null, true, null, null]);
const csv = M.toCSV(ctx.cols, [...rows, row('5', '=HYPERLINK("x")', {})], ctx); assert.ok(csv.startsWith('項目,數量,單價,分類,日期,買了,誰,標記,小計\r\n牛奶,2,90,吃的,2026-12-24,,我,急,180')); assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`), '不讓試算表把字當公式跑');
eq(M.parseCSV(csv).at(-1)[0], `'=HYPERLINK("x")`); eq(M.convert(`'=HYPERLINK("x")`, { t: 'text' }), '=HYPERLINK("x")');
ok('CSV 進出：引號、換行、分隔符號、金額、日期；匯出再匯入不會變');

const big = Array.from({ length: 5000 }, (_, i) => row(String(i), '第 ' + i + ' 筆', { a: i % 97, b: i % 5, k: i % 2 ? 'x' : 'y', d: '2026-12-' + String(1 + (i % 28)).padStart(2, '0') }, i)), t = performance.now();
M.groupRows(M.sortRows(big.filter((r) => M.passes(r, [['s', 'gt', 10]], ctx)), [['k', 1], ['s', -1], ['t', 1]], ctx), ctx.map.get('k'), ctx); const ms = performance.now() - t; assert.ok(ms < 3000, '五千列排序太慢：' + ms);
ok('五千列篩選、排三層、分組 ' + Math.round(ms) + ' 毫秒');
