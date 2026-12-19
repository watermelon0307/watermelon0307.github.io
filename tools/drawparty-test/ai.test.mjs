// 傳話遊戲的 AI 角色（os/dp-ai.js）：不叫模型、不碰畫布的部分——形狀辨識、示範模式的猜法、人格、台詞、憑記憶重畫、動畫描圖、一筆到底、投票。
// 跑法：node tools/drawparty-test/ai.test.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.DPShapes = require('../../os/dp-shapes.js');
try { globalThis.DPDoodle = require('../../os/dp-doodle.js'); } catch { /* 還沒有的話，畫畫用空白 */ }
const AI = require('../../os/dp-ai.js');
const S = globalThis.DPShapes;
let passed = 0, failed = 0;
function check(ok, msg) { if (ok) { passed++; console.log('✓', msg); } else { failed++; console.log('✗', msg); } }
const draw = (shapes, style = 'neat', seed = 3) => S.toDraw(S.parse({ shapes }), Object.assign({}, S.STYLES[style], { seed }));
const see = (shapes, style, seed) => AI.perceive(draw(shapes, style, seed));
const top = pc => pc.concepts[0] && pc.concepts[0].w;

const SCENES = {
  房子: [{ t: 'rect', x0: 30, y0: 35, x1: 70, y1: 68, fill: '#F7E4D2' }, { t: 'poly', pts: [[26, 36], [50, 12], [74, 36]], fill: '#E8536B' }, { t: 'rect', x0: 45, y0: 50, x1: 55, y1: 68, fill: '#9B6B4A' }],
  太陽: [{ t: 'circle', cx: 50, cy: 22, r: 11, fill: '#F6D04D' }, ...[0, 45, 90, 135, 180, 225, 270, 315].map(a => { const r = a * Math.PI / 180; return { t: 'line', pts: [[50 + Math.cos(r) * 15, 22 + Math.sin(r) * 15], [50 + Math.cos(r) * 21, 22 + Math.sin(r) * 21]], stroke: '#F4A23C' }; })],
  樹: [{ t: 'rect', x0: 45, y0: 40, x1: 55, y1: 70, fill: '#9B6B4A' }, { t: 'circle', cx: 50, cy: 28, r: 17, fill: '#6BBF59' }],
  笑臉: [{ t: 'circle', cx: 50, cy: 37, r: 24, fill: '#F6D04D' }, { t: 'dot', cx: 41, cy: 31, r: 2 }, { t: 'dot', cx: 59, cy: 31, r: 2 }, { t: 'line', pts: [[40, 45], [50, 51], [60, 45]], smooth: true }],
  貓: [{ t: 'circle', cx: 50, cy: 42, r: 20, fill: '#F4A23C' }, { t: 'poly', pts: [[34, 32], [36, 14], [46, 25]], fill: '#F4A23C' }, { t: 'poly', pts: [[54, 25], [64, 14], [66, 32]], fill: '#F4A23C' }, { t: 'dot', cx: 43, cy: 40, r: 1.8 }, { t: 'dot', cx: 57, cy: 40, r: 1.8 }],
  車: [{ t: 'rect', x0: 18, y0: 32, x1: 82, y1: 52, fill: '#4D8FE0' }, { t: 'circle', cx: 32, cy: 54, r: 7, fill: '#2B2B33' }, { t: 'circle', cx: 68, cy: 54, r: 7, fill: '#2B2B33' }],
  雪人: [{ t: 'circle', cx: 50, cy: 52, r: 15, fill: '#FFFFFF' }, { t: 'circle', cx: 50, cy: 27, r: 10, fill: '#FFFFFF' }],
  氣球: [{ t: 'ellipse', cx: 50, cy: 24, rx: 11, ry: 13, fill: '#E8536B' }, { t: 'line', pts: [[50, 37], [48, 50], [52, 60], [50, 72]], smooth: true }],
  花: [{ t: 'circle', cx: 50, cy: 35, r: 5, fill: '#F6D04D' }, ...[0, 72, 144, 216, 288].map(a => { const r = a * Math.PI / 180; return { t: 'circle', cx: 50 + Math.cos(r) * 10, cy: 35 + Math.sin(r) * 10, r: 5.5, fill: '#F28CA6' }; })],
  魚: [{ t: 'ellipse', cx: 45, cy: 38, rx: 20, ry: 10, fill: '#3FA7A3' }, { t: 'poly', pts: [[64, 38], [78, 28], [78, 48]], fill: '#3FA7A3' }, { t: 'dot', cx: 32, cy: 35, r: 1.5 }],
  星星: [{ t: 'poly', pts: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 9 : 22; return [50 + Math.cos(a) * r, 38 + Math.sin(a) * r]; }), fill: '#F6D04D' }],
  海: [0, 1, 2].map(i => ({ t: 'line', pts: [[8, 46 + i * 9], [22, 41 + i * 9], [36, 46 + i * 9], [50, 41 + i * 9], [64, 46 + i * 9], [78, 41 + i * 9], [92, 46 + i * 9]], smooth: true, stroke: '#4D8FE0', lw: 1.2 }))
};
for (const [want, shapes] of Object.entries(SCENES)) {
  const a = top(see(shapes, 'neat', 5)), b = top(see(shapes, 'crayon', 9));
  check(a === want, `認得出「${want}」（乾淨的線）→ ${a}`);
  check(b === want, `認得出「${want}」（蠟筆塗色）→ ${b}`);
}
// 換成其他畫風（鉛筆、麥克筆、亂畫、沒上色的小圖）也要大多認得出來
for (const style of ['pencil', 'marker', 'messy', 'tiny']) {
  let ok = 0, n = 0;
  for (const [want, shapes] of Object.entries(SCENES)) for (const seed of [1, 2, 3, 4]) { n++; if (top(see(shapes, style, seed)) === want) ok++; }
  check(ok / n >= 0.9, `「${style}」畫風認得出 ${ok}/${n}`);
}
const blank = AI.perceive({ v: 1, bg: 'cream', layers: [{ id: 1 }], ops: [] });
check(blank.empty && blank.text === '一張空白的紙', '空白的畫');
const zig = AI.perceive(draw([{ t: 'line', pts: [[10, 40], [20, 20], [30, 40], [40, 20], [50, 40], [60, 20]], stroke: '#4D8FE0' }]));
check(/藍/.test(zig.text) && /鋸齒/.test(zig.text), '沒認出來就照實描述：' + zig.text);
check(AI.colorName('#F6D04D') === '黃' && AI.colorName('#2B2B33') === '黑' && AI.colorName('#4D8FE0') === '藍' && AI.colorName('#F28CA6') === '粉' && AI.colorName('#9B6B4A') === '棕', '顏色名稱');

// 人格
check(AI.PERSONAS.length === 12 && new Set(AI.PERSONAS.map(p => p.id)).size === 12, '十二種人格');
const fall = [['沈硯', '外冷內熱，話少、做事精準。'], ['江逾白', '溫暖、穩重的大狗狗系，直球但不吵。'], ['顧聞舟', '溫柔、沉穩，說話慢條斯理。'], ['江嶼', '毒舌、機智、反應快，辯論很強。'], ['零號', '禮貌、冷靜、精準，對人類情感充滿好奇。']]
  .map(([name, persona]) => AI.personaFor({ id: name, name, persona }));
check(fall.join() === 'kuudere,puppy,gentle,scheming,logic', '從角色設定挑人格：' + fall.join());
for (const p of AI.PERSONAS) for (const ev of AI.EVENTS) if (!(AI.LINES[p.id] && AI.LINES[p.id][ev] && AI.LINES[p.id][ev].length)) check(false, `${p.zh} 缺「${ev}」的台詞`);
check(true, '每種人格每種事件都有台詞');
const seatOf = (pid, name = '測試') => AI.seat({ id: 'x-' + pid, name }, pid);
const logic = seatOf('logic'), artist = seatOf('artist');
const ch = [{ w: '貓', lv: 1 }, { w: '量子電腦', lv: 3 }, { w: '雨傘', lv: 2 }];
let easy = 0, hard = 0;
for (let i = 0; i < 40; i++) { const r = () => (i * 0.137) % 1; if (AI.chooseWord(logic, ch, r) === 0) easy++; if (AI.chooseWord(artist, ch, r) === 1) hard++; }
check(easy >= 28 && hard >= 28, `理性型多半挑簡單的（${easy}/40），藝術型多半挑難的（${hard}/40）`);

// 一筆到底、缺色
const one = AI.oneLine(S.parse({ shapes: SCENES.房子 }));
check(one.length === 1 && one[0].t === 'line' && one[0].pts.length <= 78, '一筆到底：所有圖形接成一條線');
const rc = AI.recolor(S.parse({ shapes: SCENES.樹 }), ['#2B2B33', '#E8536B', '#4D8FE0']);
check(rc.every(s => (!s.fill || ['#2B2B33', '#E8536B', '#4D8FE0'].includes(s.fill)) && (s.stroke === 'none' || ['#2B2B33', '#E8536B', '#4D8FE0'].includes(s.stroke))), '缺色挑戰：顏色換成指定的三色');

// 憑記憶重畫：記性差的人畫得比較少、位置會跑
const orig = draw(SCENES.花.concat(SCENES.海), 'neat', 2);
const memLo = AI.fromMemory(seatOf('soul'), orig, { salt: 'a' }), memHi = AI.fromMemory(seatOf('logic'), orig, { salt: 'a' });
const cnt = d => d.ops.filter(o => o.t === 's' || o.t === 'sh').length;
check(cnt(memHi) > cnt(memLo) && cnt(memLo) >= 1, `依樣畫葫蘆：記性好 ${cnt(memHi)} 筆、靈魂畫手 ${cnt(memLo)} 筆`);
check(memHi.ops.every(o => o.t !== 's' || o.pts.every(p => p.length === 4)), '重畫的筆畫格式正確（有時間，能回放）');

// 動畫描圖：同一本畫冊往同一個方向動
const f1 = AI.nextFrame(logic, orig, { book: 2, step: 1 }), f2 = AI.nextFrame(logic, f1, { book: 2, step: 2 });
const c0 = d => { let x = 0, n = 0; d.ops.forEach(o => { if (o.t === 's') o.pts.forEach(p => { x += p[0]; n++; }); }); return x / n; };
const d1 = c0(f1) - c0(orig), d2 = c0(f2) - c0(f1);
check(f1.ops.length === orig.ops.length, '動畫接龍：描完整個上一幀');
check(Math.sign(d1) === Math.sign(d2) || (Math.abs(d1) < 0.004 && Math.abs(d2) < 0.004), '動畫接龍：連續兩幀往同一個方向動');

// 示範模式的猜法：只用公開的提示和看得到的形狀
const words = { all: () => ['太陽', '月亮', '香蕉', '蘋果', '房子', '帳篷', '樹', '花', '雨傘', '鉛筆', '西瓜', '星星', '雪人', '氣球'].map(w => ({ w, cat: 'daily' })) };
const sunDraw = draw(SCENES.太陽);
const pc = AI.perceive(sunDraw);
const c1 = AI.candidates({ len: 2, cat: 'daily', mask: [null, null] }, pc, words, [], Math.random);
check(c1[0] && c1[0].w === '太陽', '示範模式：黃色圓加光芒，候選第一名是太陽（' + c1.slice(0, 3).map(x => x.w).join('、') + '）');
const c2 = AI.candidates({ len: 2, cat: 'daily', mask: [null, '亮'] }, pc, words, [], Math.random);
check(c2.length === 1 && c2[0].w === '月亮', '公開的字會縮小候選範圍');
check(!AI.candidates({ len: 2, cat: 'daily', mask: [null, null] }, pc, words, ['太陽'], Math.random).some(x => x.w === '太陽'), '猜錯過的詞不會再猜');

// 你畫我猜：AI 猜的人整回合跑一次（沒接模型）
let t = 1000, said = [], answer = '太陽';
const hintOf = () => ({ len: 2, cat: 'daily', mask: [null, null], open: said.some(x => x.text === answer && x.idx === 1) });
const gt = AI.guessTurn({ seats: [{ idx: 1, seat: seatOf('puppy') }, { idx: 2, seat: seatOf('kuudere') }], drawing: () => sunDraw, hint: hintOf, wrong: () => said.filter(x => x.text !== answer).map(x => x.text),
  submit: (idx, text) => { said.push({ idx, text }); return text === answer ? 'correct' : 'guess'; }, drawSecs: 80, start: 1000, words });
const realNow = Date.now; Date.now = () => t;
for (; t < 1000 + 80000; t += 500) gt.tick(t);
Date.now = realNow;
check(said.length >= 1, 'AI 有在猜（' + said.map(x => x.idx + ':' + x.text).join('，') + '）');
check(said.some(x => x.text === '太陽'), 'AI 從形狀和提示猜到太陽');
check(said.filter(x => x.idx === 1).length <= 6 && said.filter(x => x.idx === 2).length <= 2, '每種人格最多猜幾次有上限');
const first = said.findIndex(x => x.idx === 1), firstK = said.findIndex(x => x.idx === 2);
check(firstK < 0 || first < firstK, '犬系比三無先開口');

// 投票不投自己
const v = AI.vote(seatOf('gentle'), [{ kind: 'draw', draw: orig, seat: 0 }, { kind: 'draw', draw: sunDraw, seat: 3 }], { mySeat: 0 });
check(v === 1, '投票不投自己');

// 畫冊上的表情：角色只能按畫冊（和伺服器白名單）有的那幾個，不然聯機時伺服器會擋下來（表情不對）
const ALBUM_EMOJI = ['😂', '😍', '👏', '😳', '🤯', '❤️'];
check(Array.isArray(AI.EMOJI) && AI.EMOJI.length === ALBUM_EMOJI.length && AI.EMOJI.every(e => ALBUM_EMOJI.includes(e)), 'DPAI.EMOJI 和畫冊的表情列表一樣');
{
  const outside = new Set(); let n = 0;
  const pages = [
    { kind: 'draw', draw: { v: 1, bg: 'cream', layers: [{ id: 1 }], ops: [] } },
    { kind: 'draw', draw: sunDraw }, { kind: 'draw', draw: orig },
    { kind: 'draw', draw: { v: 1, bg: 'cream', layers: [{ id: 1 }], ops: Array.from({ length: 30 }, () => (orig.ops || [])[0]).filter(Boolean) } },
    { kind: 'draw', draw: { v: 1, bg: 'cream', layers: [{ id: 1 }], ops: (orig.ops || []).slice(0, 2) } }
  ];
  const texts = [['一隻貓在睡覺', '一隻貓在睡覺'], ['一隻貓在睡覺', '一隻狗'], ['一隻貓在睡覺', '火山爆發了']];
  for (const pid of AI.PERSONAS.map(p => p.id)) for (let k = 0; k < 40; k++) {
    for (const pg of pages) { const r = AI.react(seatOf(pid), pg, { salt: 'e' + k }); if (r) { n++; if (!ALBUM_EMOJI.includes(r.emoji)) outside.add(r.emoji); } }
    for (const [a, b] of texts) { const r = AI.react(seatOf(pid), { kind: 'guess', text: b }, { prevText: a, salt: 't' + k }); if (r) { n++; if (!ALBUM_EMOJI.includes(r.emoji)) outside.add(r.emoji); } }
  }
  check(n > 50 && outside.size === 0, `角色按的表情都在畫冊列表裡（${n} 次${outside.size ? '，列表外：' + [...outside].join(' ') : ''}）`);
}
console.log(`\n${failed ? '✗' : '✓'} ${passed} 項通過${failed ? `，${failed} 項沒過` : ''}`);
process.exit(failed ? 1 : 0);
