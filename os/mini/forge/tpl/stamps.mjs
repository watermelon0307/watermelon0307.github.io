import { html } from './base.mjs';
export default {
  seed: (a, b) => [{ id: 'c', data: { k: 'card', t: '一起運動', g: '去吃火鍋', n: 10 } }, ...[a, b, a, a, b, b].map((by) => ({ by, data: { k: 'dot', c: 'c' } }))],
  code: html('集點卡', `
.card { position: relative; margin: 8px 0 22px; padding: 22px 18px 18px; color: #3B2A22; background: #F6EBD3; border-radius: 10px; box-shadow: 0 1px 2px rgba(30,20,10,.28), inset 0 0 0 5px #F6EBD3, inset 0 0 0 6px rgba(150,60,45,.5) } .night .card { background: #D9CBAE }
.card h1 { font: 700 24px/1.35 var(--serif); font-variant-numeric: lining-nums; letter-spacing: .08em; text-align: center; overflow-wrap: anywhere } .card .gift { margin-top: 2px; font-size: 14px; text-align: center; color: #6E564A }
.cells { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px 8px; margin-top: 18px } .cells button, .cells span { position: relative; display: grid; place-items: center; width: 100%; aspect-ratio: 1; min-height: 0; padding: 0; border-radius: 50% }
.cells .free { font: 400 20px/1 var(--serif); font-variant-numeric: lining-nums; color: #8B7466; border: 1.3px dashed #A98F7D } .cells .last { border: 1.6px solid #A8382C; color: #A8382C; font: 700 15px/1.15 var(--serif); font-variant-numeric: lining-nums }
.cells .dot { font: 700 21px/1 var(--serif); font-variant-numeric: lining-nums; color: #FBF1D6; background: #A8382C; box-shadow: inset 0 0 0 2.5px #A8382C, inset 0 0 0 4px #F6EBD3 } .cells .dot small { position: absolute; left: 0; right: 0; bottom: 15%; font: 500 11px/1 var(--sans); letter-spacing: -.02em; text-align: center } .cells .dot b { transform: translateY(-5px) }
.night :is(.gift, .note) { color: #55402F } .night .cells .free { color: #6B5647; border-color: #846C5B } .night .cells .last { color: #962E23; border-color: #962E23 }
.cells .new { animation: thud .34s cubic-bezier(.2,.8,.3,1) } @keyframes thud { from { transform: scale(1.9) rotate(18deg); opacity: 0 } 60% { transform: scale(.93) } }
.note { min-height: 24px; margin-top: 14px; font-size: 14px; text-align: center; color: #6E564A } .full { padding: 14px 0 0; font: 700 21px/1.45 var(--serif); font-variant-numeric: lining-nums; text-align: center; color: #A8382C }
form { display: grid; gap: 12px; margin-top: 6px } .pick { display: flex; flex-wrap: wrap; gap: 0 12px } .pick button { min-width: 44px; color: var(--ink2); border-bottom: 2px solid transparent } .pick [aria-pressed=true] { font-weight: 600; color: var(--ink); border-color: var(--accent) } .two { display: flex; gap: 12px } .two .txt { flex: none }
.past { margin-top: 8px } .past li { display: flex; justify-content: space-between; gap: 12px; padding: 12px 0; border-top: 1px solid var(--line); font-size: 15px } .past small { flex: none; font-size: 13px; color: var(--ink2) } .foot { text-align: center }
@media (prefers-reduced-motion: reduce) { .cells .new { animation: none } }`, `
<div class="card" id="card" hidden><h1 id="t1"></h1><p class="gift" id="g1"></p><div class="cells" id="cells"></div><p class="full" id="full" hidden></p><p class="note" id="note"></p></div>
<button class="go" id="go" hidden>蓋一個章</button><div class="foot"><button class="txt" id="new" hidden>做一張新的</button></div>
<form id="form" hidden><input id="t" maxlength="14" placeholder="一起做什麼，例如：運動" aria-label="一起做什麼"><input id="g" maxlength="14" placeholder="集滿要做什麼，例如：吃火鍋" aria-label="集滿要做什麼"><div><h2>要集幾個</h2><div class="pick" id="n"></div></div><div class="two"><button type="button" class="txt" id="off">取消</button><button type="submit" class="go">開始集</button></div></form>
<ul class="past" id="past"></ul>`, `
let card = null, dots = [], seen = null, num = 10, making = false, asked = false, busy = false; const day = t => { const d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, first = s => [...s][0] || '';
mini.on(items => {
  const cards = items.filter(x => x.data.k === 'card'), of = c => items.filter(x => x.data.k === 'dot' && x.data.c === c.id).slice(0, c.data.n); card = cards[cards.length - 1] || null; dots = card ? of(card) : [];
  if (card && making && !asked && !$('#t').value.trim() && !$('#g').value.trim()) form(false);   // 對方先做好一張了，我這邊空著的表就收起來
  $('#card').hidden = !card || making; if (card) { const n = card.data.n, full = dots.length >= n; $('#t1').textContent = card.data.t; $('#g1').textContent = '集滿 ' + n + ' 個，' + card.data.g;
    $('#cells').replaceChildren(...Array.from({ length: n }, (_, i) => { const d = dots[i], r = (i * 47 % 29) - 14; if (!d) return el('span', { className: i === n - 1 ? 'last' : 'free', textContent: i === n - 1 ? '集滿' : String(i + 1) }); const mine = d.by === mini.me.id && i === dots.length - 1, b = el(mine ? 'button' : 'span', { className: 'dot' + (seen && !seen.has(d.id) ? ' new' : ''), title: who(d.by) + ' ' + day(d.at) }, el('b', { textContent: first(who(d.by)) }), el('small', { textContent: day(d.at) })); b.style.rotate = r + 'deg'; if (mine) { b.setAttribute('aria-label', '拿掉我剛剛蓋的這個'); b.onclick = () => drop(d.id); } return b; }));
    const c = mini.people.map(p => [p.name, dots.filter(d => d.by === p.id).length]).filter(x => x[1]); $('#note').textContent = full ? '' : dots.length ? c.map(([a, k]) => a + ' ' + k + ' 個').join('，') + (dots[dots.length - 1].by === mini.me.id ? '。蓋錯了點一下就拿掉' : '') : '做到一次就蓋一個'; $('#full').hidden = !full; $('#full').textContent = '集滿了，' + card.data.g; $('#go').hidden = full || making; $('#new').hidden = making; $('#new').className = full ? 'go' : 'txt'; }
  else { $('#go').hidden = true; $('#new').hidden = true; if (!making && !busy) form(true); }
  seen = new Set(dots.map(d => d.id)); $('#past').replaceChildren(...cards.slice(0, -1).reverse().slice(0, 8).map(c => el('li', {}, el('span', { textContent: c.data.t + '，' + c.data.g }), el('small', { textContent: of(c).length + ' / ' + c.data.n }))));
});
$('#go').onclick = async () => { if (busy || !card) return; busy = true; await save({ k: 'dot', c: card.id }); setTimeout(() => busy = false, 500); };
const picks = () => $('#n').replaceChildren(...[5, 10, 15, 20].map(v => el('button', { type: 'button', textContent: v + ' 個', ariaPressed: String(num === v), onclick: () => { num = v; picks(); } })));
function form(on) { making = on; $('#form').hidden = !on; $('#off').hidden = !card; $('#card').hidden = !card || on; $('#go').hidden = !card || on || dots.length >= card.data.n; $('#new').hidden = !card || on; if (on) picks(); }
$('#new').onclick = () => { asked = true; $('#t').value = card ? card.data.t : ''; $('#g').value = card ? card.data.g : ''; form(true); }; $('#off').onclick = () => { asked = false; form(false); };
$('#form').onsubmit = e => { e.preventDefault(); const t = $('#t').value.trim(), g = $('#g').value.trim(); if (!t || !g) return mini.toast(t ? '寫一下集滿要做什麼' : '寫一下一起做什麼'); asked = false; busy = true; form(false); save({ k: 'card', t, g, n: num }).then(r => { busy = false; if (r) $('#t').value = $('#g').value = ''; else form(true); }); };`)
};
