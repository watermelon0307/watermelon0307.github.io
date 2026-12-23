// 芝芝的造型與桌寵：每個姿勢都畫得出來、部位的 id 不會互相干擾、現在該做什麼、站在哪裡、聽得懂的話、別人的檔案只收認得的欄位。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chizuSVG, STATES, MOOD_LIST, HAT_NAMES, OUTFIT_NAMES, COAT_NAMES, STATE_NAMES, PROP_NAMES } from '../../chizu/mascot/svg.mjs';
import { holidayOn } from '../../chizu/mascot/look.mjs';
import { festivalDate } from '../../chizu/cal/lunar.mjs';
import { pickState, nextIdle, surfaces, under, bestSpot, hold, sideAt, late, finished } from '../../chizu/modules/mascot/brain.mjs';
import { matchMascot, HAT_WORDS, OUTFIT_WORDS, COAT_WORDS, STATE_WORDS } from '../../chizu/modules/mascot/words.mjs';
import { inOrder, sheetPlan, partFor } from '../../chizu/modules/mascot/own.mjs';
import { readPet } from '../../chizu/modules/mascot/petfile.mjs';

const BAD = /NaN|undefined|null|Infinity/, ids = (s) => [...s.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
// 標籤有沒有成對：手寫的 path 最容易漏掉結尾
const balanced = (s) => { const st = []; for (const [, end, tag, self] of s.matchAll(/<(\/?)([a-zA-Z]+)[^>]*?(\/?)>/g)) { if (self) continue; if (end) { if (st.pop() !== tag) return false; } else st.push(tag); } return !st.length; };

test('規格裡的狀態、帽子、衣服、毛色都在，而且每個姿勢真的不一樣', () => {
  for (const s of ['idle', 'rest', 'read', 'work', 'cheese', 'music', 'create', 'remind', 'think', 'happy', 'oops', 'wave', 'run', 'done', 'fail', 'wait']) assert.ok(STATES.includes(s) && STATE_NAMES[s], s);
  for (const m of ['idle', 'happy', 'think', 'work', 'oops', 'sleep', 'wave']) assert.ok(MOOD_LIST.includes(m), m);
  assert.ok(Object.keys(HAT_NAMES).length >= 9); assert.ok(Object.keys(OUTFIT_NAMES).length >= 7); assert.ok(Object.keys(COAT_NAMES).length >= 4); assert.ok(Object.keys(PROP_NAMES).length >= 24);
  assert.equal(new Set(STATES.map((s) => chizuSVG({ state: s }).replace(/czm\w+/g, ''))).size, STATES.length);
});
test('任何搭配、任何大小都畫得出完整的圖', () => {
  const hats = Object.keys(HAT_NAMES), fits = Object.keys(OUTFIT_NAMES), coats = Object.keys(COAT_NAMES); let n = 0;
  for (const state of STATES) for (let i = 0; i < Math.max(hats.length, fits.length); i++) { const s = chizuSVG({ state, hat: hats[i % hats.length], outfit: fits[i % fits.length], coat: coats[(i + n++) % coats.length], size: [40, 96, 160, 320][i % 4] }); assert.ok(!BAD.test(s) && balanced(s), `${state} ${hats[i % hats.length]} ${fits[i % fits.length]}`); }
  for (const mood of MOOD_LIST) for (const size of [16, 20, 32, 48, 96]) { const s = chizuSVG({ face: true, state: mood, size }); assert.ok(!BAD.test(s) && balanced(s), `${mood} ${size}`); }
  for (const p of Object.keys(PROP_NAMES)) { const s = chizuSVG({ prop: p, size: 72 }); assert.ok(!BAD.test(s) && balanced(s), p); }
  for (const x of ['沒有這個', 'constructor', '__proto__', 'toString']) { const v = { state: x, hat: x, outfit: x, coat: x }; assert.ok(chizuSVG(v).length > 2000, x); assert.ok(chizuSVG({ ...v, face: true, size: 48 }).length > 800, x); }     // 不認得的值退回預設，不會整張空白或當掉
  assert.ok(balanced(chizuSVG({ title: '"><script>x</script>' })) && !chizuSVG({ title: '"><script>' }).includes('<script'));
});
test('同一頁很多隻：裁切用的 id 不重複，引用都找得到', () => {
  const all = STATES.flatMap((state) => ['calico', 'sesame'].map((coat) => chizuSVG({ state, coat, outfit: 'overalls' }))), list = all.flatMap(ids);
  assert.ok(list.length > 20); assert.equal(new Set(list).size, list.length);
  for (const s of all) { const have = new Set(ids(s)); for (const [, id] of s.matchAll(/url\(#([^)]+)\)/g)) assert.ok(have.has(id), id); }
});
test('動畫只動 transform 和 opacity，而且可以關掉', () => {
  const css = readFileSync(new URL('../../chizu/mascot/mascot.css', import.meta.url), 'utf8'), used = new Set(); let n = 0;
  for (const [, body] of css.matchAll(/@keyframes [\w-]+ \{((?:[^{}]*\{[^{}]*\})+)/g)) { n++; for (const [, rule] of body.matchAll(/\{([^{}]*)\}/g)) for (const d of rule.split(';')) { const p = d.split(':')[0].trim(); if (p) used.add(p); } }
  assert.ok(n > 25); assert.deepEqual([...used].sort(), ['opacity', 'transform']);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.czm, \.czm \* \{ animation: none/); assert.match(css, /data-motion=off/); assert.match(css, /\.is-off \* \{ animation-play-state: paused/);
});
test('節日自動換帽子：聖誕、新年、農曆年、中秋；平常不換', () => {
  const on = (d) => holidayOn(d, festivalDate)?.hat || null;
  assert.equal(on('2026-12-25'), 'santa'); assert.equal(on('2027-01-01'), 'newyear'); assert.equal(on('2026-02-17'), 'newyear'); assert.equal(on('2026-09-25'), 'pomelo');
  for (const d of ['2026-06-10', '2026-11-20', '2026-12-28', '2026-08-01']) assert.equal(on(d), null, d);
});
test('現在該做什麼：要緊的優先，關掉的情況不理', () => {
  assert.equal(pickState({ alert: true, focus: true, music: true }).state, 'remind'); assert.equal(pickState({ thinking: true, focus: true }).state, 'think'); assert.equal(pickState({ focus: true, music: true }).state, 'work');
  assert.equal(pickState({ music: true }).state, 'music'); assert.equal(pickState({ flow: 'wait' }).state, 'wait'); assert.equal(pickState({ flow: 'run' }).state, 'run'); assert.equal(pickState({}).state, null);
  assert.equal(pickState({ alert: true, music: true, when: { remind: false } }).state, 'music'); assert.equal(pickState({ moment: { state: 'happy', from: 'done' }, when: { done: false } }).state, null); assert.equal(pickState({ moment: { state: 'wave' }, alert: true }).state, 'wave');
});
test('閒著時照個性過；晚了就睡，不准散步就不走', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, many = (o) => Array.from({ length: 400 }, () => nextIdle({ rnd, ...o }));
  assert.ok(many({ nature: 'walk' }).some((x) => x.walk)); assert.ok(many({ nature: 'quiet' }).every((x) => !x.walk)); assert.ok(many({ nature: 'walk', canWalk: false }).every((x) => !x.walk));
  const rest = (n) => many({ nature: n }).filter((x) => x.state === 'rest').length; assert.ok(rest('sleepy') > 180 && rest('walk') === 0);
  assert.ok(many({ hour: 23 }).every((x) => x.state === 'rest')); assert.ok(late(2) && late(22, 'sleepy') && !late(22, 'walk') && !late(6)); assert.ok(many({}).every((x) => STATES.includes(x.state) && x.ms >= 5000));
});
test('站的地方：繞開輸入列，放手落到正下方，擋到按鈕就讓開', () => {
  const size = 112, room = { left: 232, right: 1440, bottom: 900, blocks: [{ left: 536, right: 1136, top: 828, bottom: 882 }] }, list = surfaces(room, size);
  assert.deepEqual(list.map((s) => s.kind), ['ground', 'ground', 'shelf']); for (const s of list.filter((x) => x.kind === 'ground')) assert.ok(s.to <= 530 || s.from >= 1142);
  assert.equal(under(list, 300, 200).y, 900); assert.equal(under(list, 800, 200).kind, 'shelf'); assert.equal(under(list, 1300, 880).from, 1142);
  assert.equal(surfaces({ left: 0, right: 60, bottom: 700 }, size).length, 1);                        // 再窄也有地方站
  const s = { from: 0, to: 1000 }; assert.equal(hold(s, -50, size), 0); assert.equal(hold(s, 5000, size), 888); const b = bestSpot(s, size, 400, (x) => (x > 250 && x < 600 ? 2 : 0)); assert.equal(b.n, 0); assert.ok(Math.abs(b.x - 400) < 230);
  assert.equal(bestSpot(s, size, 400, () => 3).x, 400);                                                // 到處都有按鈕就待在原地
  const phone = { left: 0, right: 390, W: 390 }; assert.equal(sideAt(330, size, phone), 'r'); assert.equal(sideAt(-40, size, phone), 'l'); assert.equal(sideAt(150, size, phone), null); assert.equal(sideAt(200, size, { left: 232, right: 1440, W: 1440 }), null);
});
test('完成待辦才開心：復原、同步、範例都不算', () => {
  const c = (before, after, more) => ({ type: 'change', source: 'user', changes: [{ id: '1', before: before && { kind: 'task', status: before }, after: { kind: 'task', status: after, title: '買牛奶', ...more } }] });
  assert.equal(finished(c('todo', 'done')).title, '買牛奶'); assert.equal(finished(c('done', 'done')), null); assert.equal(finished(c('done', 'todo')), null); assert.equal(finished(c(null, 'done')), null); assert.equal(finished({ ...c('todo', 'done'), source: 'undo' }), null); assert.equal(finished({ type: 'remote', ids: [] }), null);
});
test('聽得懂的話，和不該搶走的話', () => {
  const a = (t) => matchMascot(t)?.args; assert.deepEqual(a('叫芝芝出來'), { show: true }); assert.deepEqual(a('關掉桌寵'), { show: false }); assert.deepEqual(a('讓芝芝回房間'), { show: false });
  assert.deepEqual(a('芝芝戴貝雷帽'), { hat: 'beret' }); assert.deepEqual(a('幫芝芝戴聖誕帽，穿毛衣'), { hat: 'santa', outfit: 'sweater' }); assert.deepEqual(a('芝芝毛色換成三花'), { coat: 'calico' }); assert.deepEqual(a('叫芝芝去睡覺'), { state: 'rest' }); assert.deepEqual(a('桌寵大一點'), { size: 'l' });
  for (const t of ['芝芝，幫我開始工作', '芝芝今天有什麼事', '明天買草莓和起司', '芝芝幫我記得買毛衣', '今天想休息', '提醒我睡覺', '打開日曆', '換成抹茶主題', '芝芝你會畫畫嗎']) assert.equal(matchMascot(t), null, t);
  for (const [map, names] of [[HAT_WORDS, HAT_NAMES], [OUTFIT_WORDS, OUTFIT_NAMES], [COAT_WORDS, COAT_NAMES], [STATE_WORDS, STATE_NAMES]]) for (const v of Object.values(map)) assert.ok(names[v], v);
});
test('自己的圖：照檔名數字排、拼起來不會太大、沒有的動作用平常', () => {
  assert.deepEqual(inOrder([{ name: 'f10.png' }, { name: 'f2.png' }, { name: 'f1.png' }]).map((f) => f.name), ['f1.png', 'f2.png', 'f10.png']);
  for (const [n, w, h] of [[12, 200, 240], [120, 2000, 2000], [2, 5000, 300]]) { const p = sheetPlan(n, w, h); assert.ok(p.cols * p.rows >= n && p.cols * p.w <= 4097 && p.rows * p.h <= 4097 && Math.max(p.w, p.h) <= 320, JSON.stringify(p)); }
  const b = { parts: { idle: 1, walk: 2 } }; assert.equal(partFor(b, 'walk'), 2); assert.equal(partFor(b, 'rest'), 1); assert.equal(partFor({}, 'idle'), null);
});
test('別人的桌寵檔：只收認得的欄位，亂寫的不會進來', () => {
  const p = readPet(JSON.stringify({ chizu: 'pet', name: '小藍' + 'x'.repeat(50), look: { hat: 'beret', outfit: '__proto__', coat: 5 }, size: 'huge', nature: 'walk', acts: [{ title: '跳', steps: [{ state: 'happy', sec: 9999 }, { state: 'evil', sec: 1 }] }, { title: '空的', steps: [] }], body: { title: 'b', fps: 900, parts: { idle: { kind: 'img', w: 10, h: 10, data: 'https://example.com/track.gif' }, walk: { kind: 'img', w: 10, h: 10, data: 'data:image/svg+xml;base64,AAAA' } } } }));
  assert.equal([...p.name].length, 16); assert.deepEqual(p.look, { hat: 'beret' }); assert.equal(p.size, 'm'); assert.equal(p.acts.length, 1); assert.deepEqual(p.acts[0].steps, [{ state: 'happy', sec: 60 }]); assert.equal(p.body, null);
  assert.throws(() => readPet('{壞掉'), /讀不懂/); assert.throws(() => readPet('{"chizu":"look"}'), /不是桌寵檔/);
});
