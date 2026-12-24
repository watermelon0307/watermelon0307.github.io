import { html } from './base.mjs';
export default {
  seed: (a, b) => [{ by: b, data: { k: 'roll', v: [4, 2, 6] } }, { data: { k: 'pt', p: a, n: 12 } }, { data: { k: 'pt', p: b, n: 9 } }],
  code: html('骰子計分', `
.tray { position: relative; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 18px; width: 100%; min-height: 252px; margin: 4px 0 0; padding: 26px 24px; background: #2F5D50; border-radius: 22px; box-shadow: inset 0 0 0 9px #7A5636, inset 0 0 0 10.5px rgba(0,0,0,.35), inset 0 10px 22px 6px rgba(0,0,0,.28) }
.night .tray { background: #234A40; box-shadow: inset 0 0 0 9px #57391F, inset 0 0 0 10.5px rgba(0,0,0,.45), inset 0 10px 22px 6px rgba(0,0,0,.4) }
.die { width: 66px; height: 66px; filter: drop-shadow(1px 4px 3px rgba(0,0,0,.38)) } .die svg { display: block; width: 100%; height: 100% } .few .die { width: 88px; height: 88px }
.roll .die { animation: toss .56s cubic-bezier(.3,.7,.4,1) } .roll .die:nth-child(2n) { animation-name: toss2 } @keyframes toss { from { transform: translate(-60px, 90px) rotate(-420deg) scale(.7) } 70% { transform: translate(4px, -4px) rotate(14deg) } } @keyframes toss2 { from { transform: translate(70px, 80px) rotate(380deg) scale(.7) } 70% { transform: translate(-3px, -5px) rotate(-10deg) } }
.sum { display: flex; align-items: baseline; justify-content: center; gap: 10px; min-height: 58px; padding-top: 8px } .sum b { font: 400 46px/1 var(--serif); font-variant-numeric: lining-nums } .sum span { font-size: 14px; color: var(--ink2) }
.how { display: flex; align-items: center; gap: 12px; margin-top: 6px } .how .cnt { display: flex; align-items: center } .how .cnt button { width: 44px; font-size: 22px; color: var(--ink2) } .how .cnt b { width: 46px; text-align: center; font-weight: 500 }
.old { margin-top: 10px; font-size: 13px; line-height: 1.9; color: var(--ink2) }
.score { margin-top: 26px } .score li { display: flex; align-items: center; gap: 6px; min-height: 66px; border-top: 1px solid var(--line) } .score span { flex: 1; min-width: 0; font-size: 17px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap } .score b { min-width: 64px; font: 400 36px/1 var(--serif); font-variant-numeric: lining-nums; text-align: center } .score li button { width: 48px; height: 48px; font-size: 24px; color: var(--ink2) } .score .top b { color: #B5443A } .night .score .top b { color: #F0958A }
.end { display: flex; justify-content: space-between; align-items: center } @media (prefers-reduced-motion: reduce) { .roll .die, .roll .die:nth-child(2n) { animation: none } }`, `
<button class="tray" id="tray" aria-label="擲骰子"></button><p class="sum" id="sum" aria-live="polite"></p>
<div class="how"><div class="cnt"><button id="less" aria-label="少一顆">−</button><b id="cnt"></b><button id="plus" aria-label="多一顆">+</button></div><button class="go" id="go">擲</button></div>
<p class="old" id="old"></p><div class="score"><div class="end"><h2>計分</h2><button class="txt" id="zero">歸零</button></div><ul id="score"></ul></div>`, `
const PIP = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const die = n => el('span', { className: 'die' }, svg('svg', { viewBox: '0 0 60 60', 'aria-hidden': 'true' }, svg('rect', { x: 1, y: 1, width: 58, height: 58, rx: 12, fill: '#D9CDB4' }), svg('rect', { x: 1, y: 1, width: 58, height: 54, rx: 12, fill: '#FBF6E8' }),
  PIP[n].map(i => svg('circle', { cx: 15 + i % 3 * 15, cy: 13 + Math.floor(i / 3) * 15, r: n === 1 ? 8 : 5, fill: n === 1 || n === 4 ? '#B5352B' : '#26221E' }))));
let num = 2, seen = null, pts = new Map(), rows = [], hold = false, sure = 0;
const cnt = n => { num = Math.max(1, Math.min(6, n)); $('#cnt').textContent = num + ' 顆'; };
mini.on(items => {
  const rolls = items.filter(x => x.data.k === 'roll'), r = rolls[rolls.length - 1], t = $('#tray'); rows = items.filter(x => x.data.k === 'pt');
  if (r) { if (seen !== r.id) { t.replaceChildren(...r.data.v.map(die)); t.classList.toggle('few', r.data.v.length < 3); if (seen !== null) { t.classList.remove('roll'); void t.offsetWidth; t.classList.add('roll'); } else cnt(r.data.v.length); } $('#sum').replaceChildren(el('b', { textContent: String(r.data.v.reduce((a, b) => a + b, 0)) }), el('span', { textContent: who(r.by) + '擲的' })); }
  else { t.replaceChildren(die(5), die(1)); t.classList.add('few'); $('#sum').replaceChildren(el('span', { textContent: '點一下盤子就擲' })); }
  seen = r ? r.id : ''; $('#old').textContent = rolls.slice(-5, -1).reverse().map(x => who(x.by) + ' ' + x.data.v.join('、') + '，共 ' + x.data.v.reduce((a, b) => a + b, 0)).join('　');
  for (const x of rolls.slice(0, -8)) if (x.by === mini.me.id) drop(x.id);
  pts = new Map(mini.people.map(p => [p.id, 0])); for (const x of rows) if (pts.has(x.data.p)) pts.set(x.data.p, pts.get(x.data.p) + x.data.n); if (!hold) score();
});
// 每個人一列；連按幾下先在畫面上加，停下來再存
const wait = new Map();
function score() { const top = Math.max(...pts.values()); $('#score').replaceChildren(...mini.people.map(p => { const n = pts.get(p.id) + (wait.get(p.id)?.n || 0); return el('li', { className: n === top && n > 0 ? 'top' : '' }, el('span', { textContent: p.name }), el('button', { textContent: '−', ariaLabel: p.name + '減一分', onclick: () => add(p.id, -1) }), el('b', { textContent: String(n) }), el('button', { textContent: '+', ariaLabel: p.name + '加一分', onclick: () => add(p.id, 1) })); })); }
function add(p, d) { const w = wait.get(p) || { n: 0 }; w.n += d; clearTimeout(w.t); w.t = setTimeout(async () => { wait.delete(p); const mine = rows.find(x => x.data.p === p && x.by === mini.me.id), n = w.n; if (!n) return; await save({ k: 'pt', p, n: (mine ? mine.data.n : 0) + n }, mine ? mine.id : undefined); }, 700); wait.set(p, w); score(); }
let busy = false; const go = async () => { if (busy) return; busy = true; const v = [...crypto.getRandomValues(new Uint32Array(num))].map(x => x % 6 + 1); await save({ k: 'roll', v }); setTimeout(() => busy = false, 450); };
$('#go').onclick = go; $('#tray').onclick = go; $('#less').onclick = () => cnt(num - 1); $('#plus').onclick = () => cnt(num + 1); cnt(num);
$('#zero').onclick = async e => { const b = e.currentTarget; if (Date.now() - sure > 4000) { sure = Date.now(); b.textContent = '再按一次就歸零'; setTimeout(() => b.textContent = '歸零', 4000); return; } sure = 0; b.textContent = '歸零'; for (const x of rows) await drop(x.id); };`)
};
