import { html } from './base.mjs';
export default {
  seed: (a, b) => [['洗碗', [a, b], 1], ['倒垃圾', [b, a], 1], ['換床單', [a, b], 7]].map(([t, o, e]) => ({ data: { k: 'job', t, o, e, s: 0 } })),
  code: html('值日轉盤', `
.job { display: grid; grid-template-columns: 148px 1fr; gap: 0 18px; align-items: center; padding: 18px 0; border-bottom: 1px solid var(--line) }
.disc { position: relative; width: 148px; height: 148px } .disc svg { display: block; width: 100%; height: 100% } .disc .turn { transform-origin: 80px 80px; transition: transform .7s cubic-bezier(.3,.9,.3,1) }
.job h3 { font: 700 20px/1.4 var(--serif); font-variant-numeric: lining-nums; overflow-wrap: anywhere } .job .who { font: 700 30px/1.3 var(--serif); font-variant-numeric: lining-nums; overflow-wrap: anywhere } .job small { display: block; font-size: 13px; color: var(--ink2) } .job .did { min-width: 96px; margin-top: 8px; padding: 0 16px; font-weight: 600; border: 1.5px solid var(--ink); border-radius: 12px } .job .did[aria-pressed=true] { color: var(--on-accent); background: var(--accent); border-color: var(--accent) }
.job .more { display: flex; gap: 14px; grid-column: 1 / 3 } .job .more button { padding: 0; font-size: 14px; color: var(--ink2) } .job .more button:last-child { min-width: 44px; margin-left: auto; text-align: right }
form { display: grid; gap: 14px; margin-top: 16px } .pick { display: flex; flex-wrap: wrap; gap: 0 12px } .pick button { min-width: 44px; color: var(--ink2); border-bottom: 2px solid transparent } .pick [aria-pressed=true] { font-weight: 600; color: var(--ink); border-color: var(--accent) } .two { display: flex; gap: 12px } .two .txt { flex: none }
.empty { padding: 40px 0 20px; font-size: 15px; text-align: center; color: var(--ink2) } .empty b { display: block; font: 700 21px/1.5 var(--serif); font-variant-numeric: lining-nums; color: var(--ink) }
@media (max-width: 350px) { .job { grid-template-columns: 116px 1fr } .disc { width: 116px; height: 116px } } @media (prefers-reduced-motion: reduce) { .disc .turn { transition: none } }`, `
<div id="jobs"></div>
<button class="go" id="open" style="margin-top:20px">加一件要輪的事</button>
<form id="form" hidden><input id="t" maxlength="16" placeholder="什麼事，例如：洗碗" aria-label="什麼事"><div><h2>多久換一個人</h2><div class="pick" id="e"></div></div><div><h2>誰在輪，照點的順序</h2><div class="pick" id="o"></div></div><div class="two"><button type="button" class="txt" id="off">取消</button><button type="button" class="txt" id="cut" hidden>刪掉</button><button type="submit" class="go">好了</button></div></form>`, `
const DAY = 864e5, today = () => { const d = new Date(mini.now()); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY; }, HUE = ['#C97B5C', '#7D9BB8', '#D2A94E', '#7FA58A', '#B4859B', '#8E86B5', '#6E9FA3', '#A79A86'];
let jobs = [], ticks = [], now = null, every = 1, order = [], timer = 0;
const alive = j => j.data.o.filter(i => mini.people.some(p => p.id === i)), turn = j => Math.floor((today() - (j.data.s || 0)) / j.data.e) + (j.data.x || 0), at = (l, n) => l[((n % l.length) + l.length) % l.length];
const pt = (r, a) => (80 + r * Math.sin(a)).toFixed(1) + ' ' + (80 - r * Math.cos(a)).toFixed(1);
// 圓盤：一個人一格，針指著今天輪到的人。只有兩個人就畫成四格，才看得出來是轉盤
function disc(l) {
  const n = l.length < 3 ? l.length * 2 : l.length, st = Math.PI * 2 / n;
  const cells = Array.from({ length: n }, (_, i) => { const id = l[i % l.length], w = [...who(id)]; return [svg('path', { d: 'M80 80L' + pt(72, (i - .5) * st) + 'A72 72 0 0 1 ' + pt(72, (i + .5) * st) + 'Z', fill: HUE[mini.people.findIndex(p => p.id === id) % 8], stroke: 'var(--card)', 'stroke-width': 1.5 }), svg('text', { x: 80, y: 43, 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 700, fill: '#201A14', transform: 'rotate(' + i * 360 / n + ' 80 80)' }, w.length > 3 ? w.slice(0, 2).join('') + '…' : w.join(''))]; });
  return [el('div', { className: 'disc' }, svg('svg', { viewBox: '0 0 160 160', 'aria-hidden': 'true' }, svg('circle', { cx: 80, cy: 82, r: 76, fill: 'rgba(20,30,40,.14)' }), svg('circle', { cx: 80, cy: 80, r: 76, fill: 'var(--card)' }), svg('g', { class: 'turn' }, cells),
    svg('circle', { cx: 80, cy: 80, r: 17, fill: 'var(--card)' }), svg('path', { d: 'M80 4l10 -2 -10 24 -10 -24Z', fill: '#B5352B' }), svg('circle', { cx: 80, cy: 80, r: 5, fill: '#C6A768', stroke: '#7B6233' }))), n];
}
const old = new Map();
function draw() {
  $('#jobs').replaceChildren(...(jobs.length ? jobs.map(j => { const l = alive(j); if (!l.length) return el('div', { className: 'job' }, el('h3', { textContent: j.data.t }), el('div', { className: 'more' }, el('button', { textContent: '沒有人在輪了，改一下', onclick: () => open(j) })));
    const n = turn(j), me = at(l, n), next = at(l, n + 1), [d, cells] = disc(l), g = d.querySelector('.turn'), to = -(((n % cells) + cells) % cells) * 360 / cells, from = old.get(j.id); g.style.transform = 'rotate(' + (from ?? to) + 'deg)'; if (from !== undefined && from !== to) requestAnimationFrame(() => requestAnimationFrame(() => g.style.transform = 'rotate(' + (to > from ? to - 360 : to) + 'deg)')); old.set(j.id, to);
    const t = ticks.find(x => x.data.j === j.id && x.data.n === n);
    return el('div', { className: 'job' }, d, el('div', {}, el('h3', { textContent: j.data.t }), el('small', { textContent: j.data.e === 7 ? '這禮拜' : j.data.e === 1 ? '今天' : '這 ' + j.data.e + ' 天' }), el('div', { className: 'who', textContent: who(me) }), el('button', { className: 'did', textContent: t ? '做好了' : '還沒做', ariaPressed: String(!!t), onclick: () => t ? drop(t.id) : save({ k: 'ok', j: j.id, n }) })), el('div', { className: 'more' }, el('button', { textContent: '下一個是' + who(next) + '，先換他', onclick: () => save({ ...j.data, x: (j.data.x || 0) + 1 }, j.id) }), el('button', { textContent: '改', onclick: () => open(j) })));
  }) : [el('p', { className: 'empty' }, el('b', { textContent: '還沒有要輪的事' }), '洗碗、倒垃圾、澆花，加一件就會自己輪。')]));
}
mini.on(items => { jobs = items.filter(x => x.data.k === 'job'); ticks = items.filter(x => x.data.k === 'ok'); draw(); clearTimeout(timer); const d = new Date(mini.now()); timer = setTimeout(draw, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - d.getTime() + 500); for (const x of ticks.slice(0, -60)) if (x.by === mini.me.id) drop(x.id); });
const picks = () => { $('#e').replaceChildren(...[[1, '每天'], [2, '兩天'], [7, '每個禮拜']].map(([v, t]) => el('button', { type: 'button', textContent: t, ariaPressed: String(every === v), onclick: () => { every = v; picks(); } }))); $('#o').replaceChildren(...mini.people.map(p => el('button', { type: 'button', textContent: (order.includes(p.id) ? (order.indexOf(p.id) + 1) + ' ' : '') + p.name, ariaPressed: String(order.includes(p.id)), onclick: () => { order = order.includes(p.id) ? order.filter(i => i !== p.id) : [...order, p.id]; picks(); } }))); };
function open(j) { now = j || null; every = j ? j.data.e : 1; order = j ? alive(j) : mini.people.map(p => p.id); $('#t').value = j ? j.data.t : ''; $('#cut').hidden = !j; $('#form').hidden = false; $('#open').hidden = true; picks(); $('#form').scrollIntoView({ block: 'end', behavior: 'smooth' }); }
const shut = () => { $('#form').hidden = true; $('#open').hidden = false; now = null; };
$('#open').onclick = () => open(); $('#off').onclick = shut; $('#cut').onclick = () => { if (now) drop(now.id); shut(); };
$('#form').onsubmit = e => { e.preventDefault(); const t = $('#t').value.trim(); if (!t) return mini.toast('寫一下是什麼事'); if (!order.length) return mini.toast('選一下誰在輪'); const j = now; shut(); save({ k: 'job', t, o: order, e: every, s: today() }, j ? j.id : undefined); };`)
};
