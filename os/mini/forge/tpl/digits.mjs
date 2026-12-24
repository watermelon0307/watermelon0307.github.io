import { html } from './base.mjs';
export default {
  seed: (a, b) => [{ id: 'g', data: { k: 'game', s: 41235 } }, { by: b, data: { k: 'try', g: 'g', v: '0123' } }, { by: b, data: { k: 'try', g: 'g', v: '4567' } }],
  code: html('1A2B 猜數字', `
.slots { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; max-width: 320px; margin: 6px auto 0 } .slots span { display: grid; place-items: center; height: 82px; font: 400 54px/1 var(--serif); font-variant-numeric: lining-nums; background: var(--card); border-radius: 6px; box-shadow: inset 0 0 0 1px var(--line), inset 0 -3px 0 var(--line) } .slots .on { box-shadow: inset 0 0 0 2px var(--accent) }
.hint { min-height: 30px; padding-top: 6px; font-size: 13.5px; text-align: center; color: var(--ink2) }
.keys { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin-top: 4px } .keys button { height: 50px; font: 500 21px/1 var(--serif); font-variant-numeric: lining-nums; background: var(--well); border-radius: 12px } .keys button:disabled { opacity: .3 } .keys .wide { font: 500 15px/1 var(--sans) }
.go { margin-top: 10px }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 0 22px; margin-top: 26px } .col h3 { display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 6px; font: 700 16px/1.4 var(--serif); font-variant-numeric: lining-nums; border-bottom: 1.5px solid var(--ink) } .col h3 span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap } .col h3 small { flex: none; font: 400 13px/1 var(--sans); color: var(--ink2) }
.col li { display: flex; justify-content: space-between; min-height: 38px; align-items: center; font: 400 22px/1 var(--serif); font-variant-numeric: lining-nums tabular-nums; letter-spacing: .1em; border-bottom: 1px solid var(--line) } .col li i { font: 600 16px/1 var(--sans); font-style: normal; letter-spacing: .04em } .col .hit { color: #B5443A } .night .col .hit { color: #F0958A } .col .veil { letter-spacing: .18em; color: var(--ink3) }
.won { padding: 14px 0 6px; text-align: center } .won b { display: block; font: 700 24px/1.4 var(--serif); font-variant-numeric: lining-nums } .won span { font-size: 14px; color: var(--ink2) }
.foot { margin-top: 18px; text-align: center }`, `
<div class="slots" id="slots" aria-hidden="true"></div><p class="hint" id="hint" aria-live="polite"></p><div class="won" id="won" hidden></div>
<div id="pad"><div class="keys" id="keys"></div><button class="go" id="go" disabled>猜</button></div><div class="two" id="two"></div><div class="foot"><button class="txt" id="new"></button></div>`, `
let game = null, tries = [], now = '', sure = 0;
// 題目從種子算出來：每個人手上都是同一題，畫面上不寫答案
const secret = s => { const d = [...'0123456789']; let x = (s * 2654435761) >>> 0 || 1; const out = []; for (let i = 0; i < 4; i++) { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; out.push(d.splice(x % d.length, 1)[0]); } return out.join(''); };
const rate = v => { const s = secret(game.data.s); let a = 0, b = 0; [...v].forEach((c, i) => { if (s[i] === c) a++; else if (s.includes(c)) b++; }); return a + 'A' + b + 'B'; };
const mine = id => tries.filter(x => x.by === id), won = id => mine(id).some(x => rate(x.data.v) === '4A0B');
const start = () => save({ k: 'game', s: crypto.getRandomValues(new Uint32Array(1))[0] % 1e6 + 1 });
mini.on(items => { const g = items.filter(x => x.data.k === 'game').pop() || null; if (!g || !game || g.id !== game.id) now = ''; game = g; tries = game ? items.filter(x => x.data.k === 'try' && x.data.g === game.id) : []; draw(); for (const x of items) if (x.by === mini.me.id && ((x.data.k === 'try' && game && x.data.g !== game.id) || (x.data.k === 'game' && game && x.id !== game.id))) drop(x.id); });
function draw() {
  const done = game && won(mini.me.id), s = game ? secret(game.data.s) : '', all = game && mini.people.every(p => won(p.id));
  $('#slots').replaceChildren(...[0, 1, 2, 3].map(i => el('span', { textContent: done ? s[i] : now[i] || '', className: !done && game && i === now.length ? 'on' : '' })));
  $('#hint').textContent = !game ? '四個不重複的數字。A 是數字和位置都對，B 是數字對、位置不對。' : done ? '' : 'A 位置也對，B 只有數字對'; $('#pad').hidden = !game || done; $('#won').hidden = !done;
  if (done) { const rest = mini.people.filter(p => p.id !== mini.me.id && !won(p.id)); $('#won').replaceChildren(el('b', { textContent: '猜了 ' + mine(mini.me.id).length + ' 次猜中' }), el('span', { textContent: rest.length ? '等' + rest.slice(0, 2).map(p => p.name).join('、') + (rest.length > 2 ? '他們' : '') + '猜完' : '大家都猜中了' })); }
  $('#keys').replaceChildren(...[...'1234567890'].map(c => el('button', { textContent: c, disabled: now.includes(c) || now.length > 3, onclick: () => { now += c; draw(); } })), el('button', { className: 'wide', style: 'grid-column: span 2', textContent: '退一格', disabled: !now, onclick: () => { now = now.slice(0, -1); draw(); } }));
  $('#go').disabled = now.length < 4;
  $('#two').replaceChildren(...(game ? [...mini.people].sort((a, b) => (b.id === mini.me.id) - (a.id === mini.me.id)).map(p => { const l = mine(p.id), show = p.id === mini.me.id || done; return el('div', { className: 'col' }, el('h3', {}, el('span', { textContent: p.id === mini.me.id ? '我' : p.name }), el('small', { textContent: l.length + ' 次' })), el('ul', {}, l.slice().reverse().map(x => { const r = rate(x.data.v); return el('li', {}, el('span', { className: show ? '' : 'veil', textContent: show ? x.data.v : '····' }), el('i', { className: r === '4A0B' ? 'hit' : '', textContent: r })); }))); }) : []));
  $('#new').textContent = !game ? '出一題' : '換一題'; $('#new').className = !game || all ? 'go' : 'txt';
}
$('#go').onclick = () => { if (now.length < 4) return; if (mine(mini.me.id).some(x => x.data.v === now)) return mini.toast('這個猜過了'); const v = now; now = ''; save({ k: 'try', g: game.id, v }); draw(); };
$('#new').onclick = e => { const b = e.currentTarget; if (game && !mini.people.every(p => won(p.id)) && tries.length && Date.now() - sure > 4000) { sure = Date.now(); b.textContent = '還有人沒猜完，再按一次就換'; setTimeout(draw, 4000); return; } sure = 0; start(); };`)
};
