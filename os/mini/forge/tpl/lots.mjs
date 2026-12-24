import { html } from './base.mjs';
export default {
  seed: () => ['看電影', '去散步', '在家煮飯', '吃火鍋'].map((t) => ({ data: { k: 'lot', t } })),
  code: html('抽籤', `
.tube { position: relative; display: block; width: 260px; height: 330px; margin: 0 auto; touch-action: manipulation }
.tube svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible }
.tube.shake svg { animation: shake .62s ease-in-out }
@keyframes shake { 15% { transform: rotate(-6deg) translateY(-4px) } 32% { transform: rotate(5deg) } 50% { transform: rotate(-5deg) translateY(-3px) } 68% { transform: rotate(4deg) } 84% { transform: rotate(-2deg) } }
.won { position: absolute; left: 50%; bottom: 150px; width: 42px; margin-left: -21px; height: 176px; padding: 30px 0 8px; display: flex; flex-direction: column; align-items: center; justify-content: center; font: 700 19px/1.18 var(--serif); font-variant-numeric: lining-nums; color: #2B2118; background: linear-gradient(#B5352B 0 22px, #F0DDB2 22px); box-shadow: inset 1px 0 0 rgba(255,255,255,.5), inset -1px 0 0 rgba(90,60,20,.35); border-radius: 3px 3px 0 0; transform: translateY(150px); clip-path: inset(0 0 150px 0); visibility: hidden }
.won.up { transform: none; clip-path: inset(0); visibility: visible; transition: transform .5s cubic-bezier(.2,.9,.3,1.12) .1s, clip-path .5s .1s }
.won.small { font-size: 14px }
.say { min-height: 62px; text-align: center } .say b { display: block; font: 700 26px/1.4 var(--serif); font-variant-numeric: lining-nums } .say span { font-size: 13px; color: var(--ink2) }
.head { display: flex; align-items: center; justify-content: space-between; margin-top: 26px }
.head .txt { display: flex; align-items: center; gap: 8px; padding-right: 0; font-size: 14px } .head .txt::after { content: ''; width: 18px; height: 18px; border: 1.5px solid var(--ink3); border-radius: 5px } .head .txt[aria-checked=true]::after { border-color: var(--accent); background: var(--accent); box-shadow: inset 0 0 0 3px var(--card) }
.lots li { display: flex; align-items: center; gap: 10px; border-top: 1px solid var(--line) } .lots span { flex: 1; min-width: 0; padding: 10px 0; overflow-wrap: anywhere } .lots .out span { color: var(--ink3); text-decoration: line-through } .lots i { width: 5px; height: 26px; border-radius: 2px; background: linear-gradient(#B5352B 0 6px, #D9BE86 6px) }
.lots button { width: 44px; font-size: 20px; color: var(--ink2) }
.add { display: flex; gap: 8px; margin-top: 12px } .add button { flex: none; padding: 0 18px; font-weight: 600; background: var(--well); border-radius: 12px }
@media (prefers-reduced-motion: reduce) { .tube.shake svg { animation: none } .won.up { transition: none } }`, `
<button class="tube" id="tube" aria-label="抽一支"><svg viewBox="0 0 260 330" aria-hidden="true"><ellipse cx="130" cy="318" rx="74" ry="8" fill="rgba(40,30,20,.16)"/><path d="M72 172h116l-9 138q-49 14-98 0Z" fill="#7A5A2E"/><g id="sticks"></g></svg><span class="won" id="won"></span><svg viewBox="0 0 260 330" aria-hidden="true"><path d="M70 178h120l-9 132q-51 15-102 0Z" fill="#C49A56"/><path d="M70 178h28l-6 136q-7-1-13-4ZM138 178h16l-2 139h-14Z" fill="#D6B274"/><path d="M71 196h118M78 300q52 14 104 0" stroke="#7A5A2E" stroke-width="5" fill="none"/><path d="M112 226h36v52h-36Z" fill="#F4E7C8"/><path d="M130 234v36M120 244h20M122 258h16" stroke="#9A3A2C" stroke-width="3" fill="none" stroke-linecap="round"/></svg></button>
<p class="say" id="say" aria-live="polite"></p>
<div class="head"><h2 id="n"></h2><button class="txt" id="once" role="checkbox" aria-checked="false">抽過的不放回去</button></div>
<ul class="lots" id="lots"></ul>
<div class="add"><input id="new" maxlength="40" placeholder="再放一支" aria-label="再放一支"><button id="put">放進去</button></div>`, `
let lots = [], outs = [], once = null, seen = null, busy = false;
// 籤筒裡露出來的那幾支：有幾個選項就幾支，最多畫 9 支
const sticks = n => { n = Math.min(9, n); $('#sticks').replaceChildren(...Array.from({ length: n }, (_, i) => { const a = (i - (n - 1) / 2) * (44 / Math.max(n, 5)), y = 74 + Math.abs(a) * .6 + i % 3 * 7, bar = (height, fill) => svg('rect', { x: 123, y, width: 14, height, rx: 2, fill }); return svg('g', { transform: 'rotate(' + a + ' 130 330)' }, bar(170, i % 2 ? '#E6CE99' : '#F0DDB2'), bar(14, '#B5352B')); })); };
const left = () => once ? lots.filter(x => !outs.some(o => o.data.lot === x.id && o.at > once.data.at)) : lots;
function show(o, move) {
  const w = $('#won'), t = [...(o ? o.data.t : '')];
  w.className = 'won' + (t.length > 7 ? ' small' : ''); w.replaceChildren(...t.slice(0, 9).map(c => el('span', { textContent: c })));
  if (o) { void w.offsetWidth; if (!move) w.style.transition = 'none'; w.classList.add('up'); requestAnimationFrame(() => w.style.transition = ''); }
  $('#say').replaceChildren(...(o ? [el('b', { textContent: o.data.t }), el('span', { textContent: who(o.by) + '抽到的' })] : [el('b', { textContent: lots.length ? '點籤筒抽一支' : '先放幾支籤進去' })]));
}
mini.on(items => {
  lots = items.filter(x => x.data.k === 'lot'); outs = items.filter(x => x.data.k === 'out'); once = items.find(x => x.data.k === 'once') || null;
  const o = outs[outs.length - 1], rest = left(); sticks(rest.length); $('#n').textContent = '籤筒裡有 ' + rest.length + ' 支';
  $('#once').setAttribute('aria-checked', !!once);
  $('#lots').replaceChildren(...lots.map(x => el('li', { className: rest.includes(x) ? '' : 'out' }, el('i'), el('span', { textContent: x.data.t }), el('button', { textContent: '×', ariaLabel: '拿掉「' + x.data.t + '」', onclick: () => drop(x.id) }))));
  if (seen === null || !o) { show(o, false); } else if (o.id !== seen) { $('#won').className = 'won'; const t = $('#tube'); t.classList.remove('shake'); void t.offsetWidth; t.classList.add('shake'); setTimeout(() => show(o, true), 560); }
  seen = o ? o.id : ''; for (const x of outs.slice(0, -40)) if (x.by === mini.me.id) drop(x.id);
});
$('#tube').onclick = async () => { const l = left(); if (busy) return; if (!l.length) return mini.toast(lots.length ? '都抽完了，按上面的字全部放回去' : '先放幾支籤進去'); busy = true; const x = l[crypto.getRandomValues(new Uint32Array(1))[0] % l.length]; await save({ k: 'out', t: x.data.t, lot: x.id }); setTimeout(() => busy = false, 900); };
$('#once').onclick = () => once ? drop(once.id) : save({ k: 'once', at: mini.now() });
const put = async () => { const l = $('#new').value.split(/[、，,\\n]+/).map(s => s.trim()).filter(Boolean).slice(0, 20); $('#new').value = ''; for (const t of l) await save({ k: 'lot', t }); };
$('#put').onclick = put; $('#new').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) put(); };`)
};
