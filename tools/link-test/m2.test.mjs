// 共享筆記、檔案庫裡不碰畫面的部分：Markdown 來回、三方合併、檔名、抽屜、表格。node tools/link-test/m2.test.mjs
import assert from 'node:assert/strict';
import * as md from '../../os/mini/notes/md.mjs';
import { diff, fine, merge, carry } from '../../os/mini/notes/merge.mjs';
import { apart, arrange, cabinet, clean, find, holds, isNo, look, middle, mimeOf, sheet, size, split, tidy } from '../../os/mini/files/model.mjs';

const ok = (t) => console.log('✓ ' + t); let seed = 7, n = 0; const rnd = (k) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % k, uniq = () => 'w' + (n++).toString(36);
const fast = (what, ms, fn) => { const t = performance.now(); fn(); const d = performance.now() - t; assert.ok(d < ms, what + ' 花了 ' + d.toFixed(0) + ' 毫秒'); };

// ---------- Markdown ----------
const round = (t) => assert.equal(md.write(md.read(t)), t);
round('# 標題\n\n第一段\n第二行\n\n- 一\n- 二\n    - 二之一\n\n1. 甲\n1. 乙\n\n- [ ] 買票\n- [x] 訂房\n\n> 引用\n> 兩行\n\n```js\nlet a = 1;\n\nb();\n```\n\n---\n\n| 日期 | 花費 |\n|---|---:|\n| 26 | 1,200 |');
round('![海邊](mini:0a1b2c3d-0000-4000-8000-000000000001#1200x800)\n\n![](mini:0a1b2c3d-0000-4000-8000-000000000002)');
for (const s of ['# 不是', '- 不是', '1. 不', '> x', '---', '```', '| a |\n|---|', '<<<<<<< x']) { const w = md.write([{ t: 'p', s }]), r = md.read(w); assert.deepEqual(r.map((b) => b.t), ['p'], '看起來像記號的普通字，存進去再讀出來還是普通字：' + s); assert.equal(md.plain(r[0].s).trim(), s.trim()); }
const fork = [{ t: 'fork', a: '藍瀨', x: '去海邊', b: '小雨', y: '去山上' }]; assert.deepEqual(md.read(md.write(fork)), fork);
assert.ok(!JSON.stringify(md.inline('[x](javascript:alert(1)) [y](data:text/html,1) [z](vbscript:x)')).includes('"to"'), '不安全的連結不會變成連結'); assert.equal(md.okURL('https://a@b.c/'), false); assert.equal(md.okURL('https://example.com/a?b=1'), true);
assert.equal(md.plain('||密碼||', true), '＊＊＊'); assert.deepEqual([...md.links('看 [[住宿 比較]] 和 [[雨天備案#上午|那頁]]')], ['住宿比較', '雨天備案']);
fast('很壞的一行', 1500, () => { for (const [s, k] of [['*[(', 15000], ['**a ', 15000], ['||', 30000], ['[[', 30000], ['``a', 9000], ['_a', 30000], ['~~a', 15000]]) md.inline(s.repeat(k)); }); fast('很壞的一篇', 1500, () => { for (const [s, k] of [['a|b\n', 15000], ['- ', 30000], ['<<<<<<< a\n', 5000], ['> ', 30000], ['```\n', 15000]]) md.read(s.repeat(k)); });
ok('Markdown：存進去再讀出來一模一樣、不安全的連結不會變連結、故意弄壞的內容不會卡住');

// ---------- 三方合併 ----------
const apply = (a, b, d) => { const out = []; let at = 0; for (const [a0, a1, b0, b1] of d) { out.push(...a.slice(at, a0), ...b.slice(b0, b1)); at = a1; } return [...out, ...a.slice(at)]; };
for (let t = 0; t < 3000; t++) { const a = Array.from({ length: rnd(14) }, () => rnd(4)), b = Array.from({ length: rnd(14) }, () => rnd(4)); assert.deepEqual(apply(a, b, diff(a, b)), b); }
const M = (o, a, b) => merge(o, a, b, { me: '我', you: '小雨' });
assert.equal(fine('我們去海邊玩', '我們明天去海邊玩', '我們去海邊玩水'), '我們明天去海邊玩水'); assert.equal(fine('我們去海邊玩', '我們去山上玩', '我們去夜市玩'), null);
assert.deepEqual(M('甲\n\n乙', '甲改\n\n乙', '甲\n\n乙改'), { text: '甲改\n\n乙改', clash: 0 }); assert.deepEqual(M('甲', '甲\n\n我加的', '甲\n\n她加的'), { text: '甲\n\n她加的\n\n我加的', clash: 0 });
assert.deepEqual(M('- [ ] 買票\n- [ ] 訂房', '- [x] 買票\n- [ ] 訂房', '- [ ] 買票\n- [x] 訂房'), { text: '- [x] 買票\n- [x] 訂房', clash: 0 }); assert.deepEqual(M('甲\n\n乙\n\n丙', '甲\n\n丙', '甲\n\n乙加字\n\n丙'), { text: '甲\n\n乙加字\n\n丙', clash: 0 }, '一邊刪、一邊改：改的留著');
{ const r = M('我們去海邊玩', '我們去山上玩', '我們去夜市玩'); assert.equal(r.clash, 1); assert.ok(r.text.includes('山上') && r.text.includes('夜市')); }
assert.equal(carry('今天去', '今天下雨去', 3), 5); assert.equal(carry('今天去', '大家今天去', 0), 0);
for (let t = 0; t < 2500; t++) {
  const base = Array.from({ length: 1 + rnd(6) }, () => Array.from({ length: 1 + rnd(5) }, uniq).join('，')).join('\n\n');
  const edit = () => { const add = [], L = base.split('\n\n').map((l) => l.split('，')); for (let e = 0; e < 1 + rnd(3); e++) { const w = uniq(), i = rnd(L.length); add.push(w); if (rnd(2)) L.splice(i, 0, [w]); else L[i].splice(rnd(L[i].length + 1), 0, w); } return [L.map((l) => l.join('，')).join('\n\n'), add]; };
  const [a, wa] = edit(), [b, wb] = edit(), r = M(base, a, b); for (const w of [...wa, ...wb]) assert.ok(new RegExp('(^|[^a-z0-9])' + w + '([^a-z0-9]|$)').test(r.text), '掉了一個字：' + w);
}
const big = Array.from({ length: 900 }, (_, i) => '第 ' + i + ' 段今天的天氣很好我們去海邊走走然後吃了冰淇淋回家看電影到很晚才睡覺隔天又去').join('\n\n'); fast('四萬字的合併', 900, () => { assert.equal(M(big, big.replace('第 5 段', '第五段') + '\n\n尾巴', big.replace('第 700 段', '七百')).clash, 0); });
ok('合併：兩邊各自加的字一個都不會掉（隨機兩千五百次）、改到同一句兩個都留');

// ---------- 檔名 ----------
assert.deepEqual(split('備份.tar.gz'), ['備份', 'tar.gz']); assert.deepEqual(split('沒有副檔名'), ['沒有副檔名', '']); assert.deepEqual(split('.gitignore'), ['.gitignore', '']);
assert.equal(clean('../../etc/passwd'), 'etc passwd'); assert.equal(clean('照片\u202Egpj.exe'), '照片gpj.exe', '把字倒過來的符號拿掉，騙不了人'); assert.equal(clean('a<b>:c?.pdf'), 'a b c.pdf'); assert.equal(clean(''), '沒有名字的檔案'); assert.equal(clean('CON.txt'), '_CON.txt'); assert.ok([...clean('長'.repeat(400) + '.pdf')].length <= 110 && clean('長'.repeat(400) + '.pdf').endsWith('.pdf'));
for (const x of ['a.html', 'a.svg', 'a.xhtml', 'a.exe', 'a', 'a.js', 'a.xml']) assert.equal(mimeOf(x), 'application/octet-stream', '網頁、向量圖、程式一律當成單純的資料：' + x); assert.equal(mimeOf('a.JPG'), 'image/jpeg');
assert.deepEqual([look('a.pdf').view, look('a.docx').view, look('a.csv').view, look('a.svg').view, look('a.html').view, look('a.exe').view, look('a.zip').view], ['pdf', 'word', 'table', '', '', '', 'zip']); assert.ok(look('a.html').risk && look('a.exe').risk && !look('a.pdf').risk);
assert.equal(middle('電子機票_林予安_CI156_1226.pdf').join(''), '電子機票_林予安_CI156_1226.pdf'); assert.equal(middle('短.pdf')[1], ''); assert.deepEqual(apart(['a.pdf', 'A.pdf', 'a.pdf', 'b']), ['a.pdf', 'A (2).pdf', 'a (3).pdf', 'b']); assert.deepEqual([size(0), size(1500), size(1048576), size(20 * 1048576), size(150 * 1048576)], ['1 KB', '1 KB', '1 MB', '20 MB', '150 MB']);
ok('檔名：路徑、控制字元、倒字的騙法都清掉；網頁和程式不會被當成可以打開的東西');

// ---------- 抽屜 ----------
const store = (list) => ({ list: (k) => list.filter((x) => x.kind === k) }), at = Date.UTC(2026, 11, 20), x = (id, kind, title, parent = null, o = {}) => ({ id, kind, title, parent, author: 'a', made: at, body: '', marks: [], pos: 0, data: {}, ...o });
const L = [x('f1', 'folder', '京都'), x('f2', 'folder', '底片', 'f1'), x('f3', 'folder', '小圖', 'f2'), x('a', 'file', '機票', 'f1'), x('a1', 'version', '機票.pdf', 'a', { data: { s: 100, p: ['p'] } }), x('a2', 'version', '機票 新.pdf', 'a', { made: at + 5, data: { s: 300 } }), x('b', 'file', 'IMG', 'f3'), x('b1', 'version', 'IMG.jpg', 'b', { made: at - 40 * 864e5, data: { s: 50 } }), x('c', 'file', '還沒傳完', null), x('d', 'file', '在被刪掉的抽屜裡', 'zz'), x('d1', 'version', 'd.txt', 'd', { data: { s: 1, x: '開頭的一句' } })];
const c = cabinet(store(L)); assert.deepEqual([c.roots.length, c.rows.map((r) => r.d).join(), c.files.length, c.desk.map((f) => f.id).join(), c.half.length], [1, '0,1,2', 3, 'd', 1]); assert.deepEqual([c.at('f1').total, c.at('f1').bytes, [...c.at('f1').groups].sort().join()], [2, 450, 'doc,image']); assert.deepEqual([c.file('a').name, c.file('a').size, c.file('a').all, c.file('a').vs.length], ['機票.pdf', 300, 400, 2]);
assert.deepEqual(arrange(c.files, 'new', at).map((g) => g.label), ['12 月', '11 月']); assert.deepEqual(arrange(c.files, 'size', at)[0].list.map((f) => f.id), ['a', 'b', 'd']); assert.deepEqual(find(c, '開頭 txt').map((f) => f.id), ['d']); assert.deepEqual(find(c, '小圖').map((f) => f.id), ['b']);
assert.equal(holds(c.at('f1'), c.at('f3')), false, '不能收進自己裡面'); assert.equal(holds(c.at('f3'), c.at('f1')), true); assert.equal(holds(c.at('f1'), null), true);
const loop = cabinet(store([x('p', 'folder', '甲', 'q'), x('q', 'folder', '乙', 'p'), x('r', 'folder', '丙', 'q')])); assert.equal(loop.rows.length, 3, '兩個人同時互相收進去：一個都不會不見'); assert.ok(loop.cut.size === 1);
const odd = cabinet(store([x('e', 'file', '壞的'), x('e1', 'version', '壞的.wav', 'e', { data: { s: 'NaN', p: 'x', v: 'boom', x: { a: 1 }, d: -5, w: '1e9', t: ['x'], g: 'x' } })])); assert.deepEqual([odd.files[0].size, odd.files[0].v.data.p, odd.files[0].v.data.v, odd.files[0].v.data.x, odd.files[0].v.data.t], [0, [], undefined, undefined, undefined], '型別亂給也打得開'); assert.deepEqual(tidy({ v: [2, 'x', .5] }).v, [1, 0, .5]);
const lots = []; for (let i = 0; i < 1000; i++) lots.push(x('n' + i, 'file', '檔案 ' + i, i % 3 ? 'f1' : null), x('v' + i, 'version', '檔案 ' + i + '.pdf', 'n' + i, { made: at - i * 36e5, data: { s: 1000 } })); fast('一千個檔案', 300, () => { const k = cabinet(store([L[0], ...lots])); assert.equal(k.files.length, 1000); arrange(k.files, 'name'); find(k, '檔案 99'); });
ok('抽屜：互相收進去修得回來、壞資料不會讓整頁打不開、一千個檔案也快');

// ---------- 表格 ----------
assert.deepEqual(sheet('名字,電話,備註\n陳師傅,0912,"修水管，要""先""打\n電話"\n,,\n'), [['名字', '電話', '備註'], ['陳師傅', '0912', '修水管，要"先"打\n電話']]); assert.deepEqual(sheet('a;b\n1;2')[1], ['1', '2']); assert.deepEqual(sheet('a\tb,c')[0], ['a', 'b,c']); assert.deepEqual(['1,200', 'NT$ 30', '-5.5%', '12 月', '', '2026-12-23'].map(isNo), [true, true, true, false, false, false]); fast('很長的數字', 200, () => isNo('1'.repeat(200000) + 'x'));
ok('表格：引號裡的逗號和換行、分號、Tab 都讀得對');
