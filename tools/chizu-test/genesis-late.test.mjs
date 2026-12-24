// 第三批元件（kit/late/，用到才下載）的目錄與純函式：登記的和檔案裡畫的對得起來、每一種有事件或能放值、試用應用都用到
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { kit, compOf, ALIAS, makeNode } from '../../chizu/genesis/catalog.mjs';
import { normalizeApp, validateApp } from '../../chizu/genesis/index.mjs';
import { drawn } from '../../chizu/genesis/node.mjs';
import { lateTypes } from '../../chizu/genesis/kit/later.mjs';
import { lateApp } from './genesis-late-app.mjs';
after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));

const LATE = 'login dashboard puzzle shader wizard printsheet toc finder avatars spoiler math daycard cascade timerange rankorder rubric allocate xypad rowsinput habitgrid roster dayplan weekstrip budget splitbill filterbar picklist orgchart tier decision badges importer textdiff sankey bullet waterfall histogram pomodoro flipclock worldclock cloze typing matching review daily duel bracket stampcard piano'.split(' ');
const SHOW = ['math', 'textdiff'];                                                // 只是把寫好的內容畫出來的，沒有事件也不放值
const SHARED = ['chance', 'shaders'];                                              // 不是元件，是別的檔共用的小東西
const dir = new URL('../../chizu/genesis/kit/late/', import.meta.url), files = readdirSync(dir).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4)), load = (f) => import(new URL(f + '.mjs', dir));
const typesOf = (spec) => { const out = new Set(), walk = (l) => (l || []).forEach((n) => { out.add(n.type); walk(n.children); }); spec.pages.forEach((p) => walk(p.children)); return out; };
const warned = (n) => validateApp({ name: '試', pages: [{ id: 'a', title: 'a', children: [{ id: 'x', ...n }] }] }).some((e) => /還沒選資料從哪來/.test(e.text));

test('四十九種都在目錄裡、有畫面、有事件或能放值，試用應用每一種都用到', () => {
  const views = new Set(drawn()), used = typesOf(lateApp); assert.equal(LATE.length, 49); assert.equal(new Set(LATE).size, 49); assert.equal(kit().length, 210);
  for (const t of LATE) { const d = compOf(t); assert.ok(d && views.has(t), t); if (SHOW.includes(t)) assert.ok(d.props.some((x) => x.type === 'longtext'), `${t} 沒有地方寫內容`); else assert.ok(d.events.length || d.data || d.bind, `${t} 沒有事件也放不了值`); assert.ok(used.has(t), `試用應用少了 ${t}`); assert.equal(makeNode(t).type, t); assert.ok(d.keywords || d.desc, `${t} 沒有找得到它的別稱`); }
  for (const [a, b] of Object.entries(ALIAS)) assert.ok(compOf(b), `${a} → ${b}`); assert.equal(ALIAS.tournament, 'bracket'); assert.ok(!('pomodoro' in ALIAS), '番茄鐘現在是真的元件，不再換成計時器');
});
test('late/ 的每個檔都有登記，登記的元件就是檔案裡畫的那幾種', async () => {
  const seen = []; for (const f of files) { const m = await load(f); if (SHARED.includes(f)) { assert.equal(lateTypes(`late/${f}.mjs`), null, f); assert.ok(!m.default, f); continue; }
    assert.deepEqual([...(lateTypes(`chizu/genesis/kit/late/${f}.mjs`) || [])].sort(), Object.keys(m.default).sort(), `later.mjs 登記的 ${f} 和檔案對不起來`); assert.ok(m.css, `${f} 沒有帶自己的樣式`); for (const fn of Object.values(m.default)) assert.equal(typeof fn, 'function'); seen.push(...Object.keys(m.default)); }
  assert.deepEqual(seen.sort(), [...LATE].sort()); assert.equal(lateTypes('chizu/genesis/kit/more.mjs'), null);
});
test('試用應用的規格沒有錯；自己寫名單就能用的不會被提醒「還沒選資料」，真的要資料的才提醒', () => {
  const { spec } = normalizeApp(structuredClone(lateApp)); assert.deepEqual(validateApp(spec).filter((e) => e.level === 'error'), []);
  for (const t of ['avatars', 'orgchart', 'matching', 'daily', 'duel', 'bracket']) assert.ok(!warned(makeNode(t)), t); for (const t of ['review', 'tier', 'habitgrid', 'picklist']) assert.ok(warned(makeNode(t)), t);
  const one = (n) => normalizeApp({ name: '試', pages: [{ id: 'a', title: 'a', children: [n] }] }).spec.pages[0].children[0]; assert.equal(one({ type: 'Pomodoro' }).type, 'pomodoro'); assert.equal(one({ type: 'FillInTheBlank' }).type, 'cloze'); assert.equal(one({ type: 'loyalty-card' }).type, 'stampcard'); assert.equal(one({ type: 'stopwatch' }).type, 'timer');
});
test('時間：番茄鐘的輪替、倒數拆成天時分秒、各地現在幾點', async () => {
  const { roundAt, partsOf, clockIn } = await load('clock'); assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => roundAt(n, 4)), ['work', 'rest', 'work', 'rest', 'work', 'rest', 'work', 'long', 'work']); assert.equal(roundAt(3, 2), 'long');
  assert.deepEqual(partsOf(((2 * 24 + 3) * 60 + 4) * 60000 + 5999), [2, 3, 4, 5]); assert.deepEqual(partsOf(-500), [0, 0, 0, 0]);
  const at = new Date('2027-01-01T00:30:00+08:00'); assert.deepEqual(clockIn('臺北市', at), { zone: 'Asia/Taipei', day: '2027-01-01', time: '00:30', hour: 0 }); assert.equal(clockIn('東京', at).time, '01:30'); assert.deepEqual([clockIn('倫敦', at).day, clockIn('倫敦', at).time], ['2026-12-31', '16:30']); assert.equal(clockIn('Europe/Paris', at).time, '17:30'); assert.equal(clockIn('亞特蘭提斯', at), null); assert.equal(clockIn('Not/AZone', at), null);
});
test('練習：填空的寫法、連線的寫法、間隔複習怎麼排、每日一則整份輪完才重複', async () => {
  const { readCloze, readPairs, nextReview, dailyIndex, STEPS } = await load('learn');
  assert.deepEqual(readCloze('起司是用[牛奶]做的，[台灣|臺灣]也有'), [{ text: '起司是用' }, { want: ['牛奶'] }, { text: '做的，' }, { want: ['台灣', '臺灣'] }, { text: '也有' }]); assert.deepEqual(readCloze('沒有空格'), [{ text: '沒有空格' }]); assert.deepEqual(readCloze(''), []);
  assert.deepEqual(readPairs('貓=cat\n狗＝dog\n\n沒有等號\n=空的\n算式=1=1'), [{ a: '貓', b: 'cat' }, { a: '狗', b: 'dog' }, { a: '算式', b: '1=1' }]);
  assert.deepEqual(nextReview(0, 'yes', '2027-01-01'), { level: 1, due: '2027-01-02' }); assert.deepEqual(nextReview(3, 'yes', '2027-01-01'), { level: 4, due: '2027-01-08' }); assert.deepEqual(nextReview(3, 'no', '2027-01-01'), { level: 0, due: '2027-01-01' }); assert.deepEqual(nextReview(3, 'so', '2027-01-01'), { level: 3, due: '2027-01-03' }); assert.equal(nextReview(99, 'yes', '2027-01-01').due, '2027-05-01', `最久隔 ${STEPS.at(-1)} 天`);
  const days = (n, from) => Array.from({ length: n }, (_, i) => new Date(Date.parse(from + 'T00:00Z') + i * 864e5).toISOString().slice(0, 10)); assert.equal(dailyIndex(0, '2027-01-01'), -1); assert.equal(dailyIndex(1, '2027-01-01'), 0); assert.equal(dailyIndex(5, '2027-03-03'), dailyIndex(5, '2027-03-03'));
  for (const n of [2, 3, 7, 30]) { const l = days(n * 6, '2027-01-01').map((d) => dailyIndex(n, d)), start = (n - (Math.floor(Date.parse('2027-01-01T00:00Z') / 864e5) % n)) % n; for (let r = start; r + n <= l.length; r += n) assert.equal(new Set(l.slice(r, r + n)).size, n, `${n} 則的一輪裡有重複`); if (n > 2) for (let i = 1; i < l.length; i++) assert.notEqual(l[i], l[i - 1], `${n} 則：連兩天同一則`); }
});
test('玩：二選一比完排得出全部名次、比的次數不多；淘汰賽輪空和晉級', async () => {
  const { duelStart, duelPair, duelNext, duelLeft, bracketOf } = await load('play');
  for (const n of [2, 3, 5, 8, 13]) { const ids = Array.from({ length: n }, (_, i) => (i * 7) % n); let s = duelStart(ids), asked = 0; const first = duelLeft(s); for (let p; (p = duelPair(s)); asked++) { assert.ok(asked < 200); s = duelNext(s, p[0] < p[1]); } assert.deepEqual(s.sorted, [...ids].sort((a, b) => a - b), `${n} 個`); assert.equal(s.n, asked); assert.ok(asked <= first, `${n} 個：比了 ${asked} 次，一開始估 ${first} 次`); assert.ok(asked <= Math.ceil(n * Math.log2(n)), `${n} 個比了 ${asked} 次`); assert.equal(duelLeft(s), 0); }
  assert.equal(duelPair(duelStart(['只有一個'])), null);
  const five = bracketOf(['a', 'b', 'c', 'd', 'e']); assert.deepEqual(five.map((r) => r.length), [4, 2, 1]); assert.deepEqual(five[0].map((m) => m.pair), [['a', null], ['b', null], ['c', null], ['d', 'e']]); assert.deepEqual(five[1][0].pair, ['a', 'b'], '輪空的直接到下一輪'); assert.deepEqual(five[1][1].pair, ['c', undefined], '還沒比完的那邊先空著'); assert.equal(five[2][0].win, null);
  const done = bracketOf(['a', 'b', 'c', 'd', 'e'], { '0-3': 1, '1-0': 0, '1-1': 1, '2-0': 1 }); assert.deepEqual(done[1][1].pair, ['c', 'e']); assert.deepEqual(done[2][0].pair, ['a', 'e']); assert.equal(done[2][0].pair[done[2][0].win], 'e'); assert.equal(bracketOf(['a', 'b', 'c', 'd'], { '1-0': 0 })[1][0].win, null, '前一輪還沒比完，不能先決定下一輪');
});
test('其他算的：分帳結清、預算和評分表的寫法、加權比較、分段、並排、縮排的樹', async () => {
  const [{ settle, readLimits }, { readRubric }, { weigh }, { bucketsOf }, { sideBySide }, { readTree, initial }] = await Promise.all(['money', 'fields', 'lists', 'graphs', 'days', 'chance'].map(load));
  const r = settle(['小明', '小華', '小美'], [{ by: '小明', amount: 900, for: [] }, { by: '小華', amount: 300, for: ['小華', '小美'] }, { by: '路人', amount: 999, for: [] }]); assert.equal(r.total, 1200); assert.deepEqual(r.people, [{ name: '小明', paid: 900, owes: 300 }, { name: '小華', paid: 300, owes: 450 }, { name: '小美', paid: 0, owes: 450 }]); assert.deepEqual(r.moves, [{ from: '小美', to: '小明', amount: 450 }, { from: '小華', to: '小明', amount: 150 }]);
  const odd = settle(['甲', '乙', '丙'], [{ by: '甲', amount: 100, for: [] }]); assert.equal(odd.people.reduce((a, x) => a + x.owes, 0), 100, '除不盡的零頭不能不見'); assert.equal(odd.moves.reduce((a, x) => a + x.amount, 0), 100 - odd.people[0].owes);
  assert.deepEqual(readLimits('餐飲 6,000\n交通：2000 元\n沒有數字\n'), [{ name: '餐飲', max: 6000 }, { name: '交通', max: 2000 }]); assert.deepEqual(readRubric('內容 40\n表達：30分\n台風'), [{ name: '內容', max: 40 }, { name: '表達', max: 30 }, { name: '台風', max: 10 }]);
  const w = weigh([{ id: 'a', values: { price: 100, yum: 5 } }, { id: 'b', values: { price: 50, yum: 3 } }, { id: 'c', values: { price: 80, yum: null } }], [{ id: 'price', weight: 1, less: true }, { id: 'yum', weight: 3 }]); assert.deepEqual(w.map((x) => [x.id, x.score]), [['a', 75], ['b', 25], ['c', 10]]); assert.deepEqual(weigh([{ id: 'a', values: {} }], []).map((x) => x.score), [0]);
  const b = bucketsOf([52, 61, 64, 68, 70, 97, NaN], 5); assert.equal(b.reduce((a, x) => a + x.count, 0), 6); assert.ok(b[0].from <= 52 && b.at(-1).to > 97); assert.equal(new Set(b.map((x) => +(x.to - x.from).toFixed(6))).size, 1, '每一段一樣寬'); assert.deepEqual(bucketsOf([]), []); assert.equal(bucketsOf([3, 3, 3])[0].count, 3);
  const s = sideBySide([{ id: 1, from: 540, len: 60 }, { id: 2, from: 570, len: 60 }, { id: 3, from: 600, len: 30 }, { id: 4, from: 720, len: 30 }]), at = (id) => s.find((x) => x.id === id); assert.deepEqual([at(1).col, at(2).col, at(3).col, at(1).cols, at(4).col, at(4).cols], [0, 1, 0, 2, 0, 1]);
  assert.deepEqual(readTree('店長\n  外場\n    小華\n  內場\n另一家'), [{ name: '店長', kids: [{ name: '外場', kids: [{ name: '小華', kids: [] }] }, { name: '內場', kids: [] }] }, { name: '另一家', kids: [] }]); assert.deepEqual(['小明', '歐陽小美麗', 'amy', ''].map(initial), ['明', '歐', 'A', '？']);
});
test('小鋼琴的樣式不寫死色碼：琴鍵用白、黑混現成的變數，按下去跟著主題的主色', async () => {
  const { readFileSync } = await import('node:fs'), css = readFileSync(new URL('play.css', dir), 'utf8'), piano = css.split('\n').filter((l) => l.includes('.gk-pno')).join('\n'), rule = (sel) => piano.slice(piano.indexOf(sel + ' {')).split('}')[0];
  assert.ok(piano.includes('.gk-pno > button.is-on {') && piano.includes('.gk-pno > .is-dark.is-on {'), '找不到小鋼琴按下去的樣式'); assert.deepEqual(css.match(/#[0-9a-f]{3,8}\b/gi) || [], [], 'play.css 裡有寫死的色碼'); assert.deepEqual(piano.match(/\brgba?\([^)]*\)|\bhsla?\([^)]*\)/g).filter((c) => !/^rgb\(0 0 0 \/ /.test(c)), [], '陰影以外不能直接寫顏色');
  assert.match(rule('.gk-pno > button.is-on'), /var\(--accent\)[\s\S]*color: var\(--accent-ink\)/); assert.match(rule('.gk-pno > .is-dark.is-on'), /var\(--accent-2\)/);
});
