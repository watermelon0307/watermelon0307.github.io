import { html } from './base.mjs';
export default {
  seed: () => ['拉麵', '咖哩', '壽司', '水餃', '火鍋', '便當'].map((t) => ({ data: { k: 'opt', t } })),
  code: html('轉盤', `
.stage { position: relative; width: min(100%, 340px); margin: 14px auto 0 } .stage svg { display: block; width: 100%; height: auto; overflow: visible } #rim { transform-origin: 170px 176px }
.stage .hub { position: absolute; left: 50%; top: 51.8%; width: 84px; height: 84px; margin: -42px 0 0 -42px; font: 700 21px/1 var(--serif); font-variant-numeric: lining-nums; color: #FBF1D6; background: #2B2A2E; border-radius: 50%; box-shadow: 0 0 0 3px #C6A768, 0 3px 8px rgba(0,0,0,.35) }
.say { min-height: 74px; margin-top: 10px; text-align: center } .say b { display: block; font: 700 27px/1.4 var(--serif); font-variant-numeric: lining-nums; overflow-wrap: anywhere } .say span { font-size: 13px; color: var(--ink2) }
.opts { margin-top: 8px } .opts li { display: flex; align-items: center; gap: 12px; border-top: 1px solid var(--line) } .opts i { flex: none; width: 14px; height: 14px; border-radius: 3px } .opts span { flex: 1; min-width: 0; padding: 10px 0; overflow-wrap: anywhere } .opts button { width: 44px; font-size: 20px; color: var(--ink2) }
.add { display: flex; gap: 8px; margin-top: 12px } .add button { flex: none; padding: 0 18px; font-weight: 600; background: var(--well); border-radius: 12px }`, `
<div class="stage"><svg viewBox="0 0 340 350" aria-hidden="true"><ellipse cx="170" cy="338" rx="110" ry="9" fill="rgba(20,30,40,.14)"/><circle cx="170" cy="176" r="164" fill="#2B2A2E"/><g id="rim"></g><g id="bulbs"></g><path d="M154 -2h32l-16 40Z" fill="#B5352B" stroke="#FBF1D6" stroke-width="2.5" stroke-linejoin="round"/></svg><button class="hub" id="go">轉</button></div>
<p class="say" id="say" aria-live="polite"></p><h2 id="n"></h2><ul class="opts" id="opts"></ul><div class="add"><input id="new" maxlength="20" placeholder="再加一個" aria-label="再加一個"><button id="put">加上去</button></div>`, `
const HUE = ['#C65D48', '#E7D3A1', '#5E8A86', '#D79A45', '#7C6A96', '#EBE3D0', '#4F6F8F', '#C98A86'], INK = ['#FFF4E2', '#2B2A2E', '#FFF4E2', '#2B2A2E', '#FFF4E2', '#2B2A2E', '#FFF4E2', '#2B2A2E'];
let opts = [], seen = null, turn = 0, busy = false, shape = '';
const color = (i, n) => n % 8 === 1 && i === n - 1 ? 3 : i % 8, pt = (r, a) => (170 + r * Math.sin(a)).toFixed(1) + ' ' + (176 - r * Math.cos(a)).toFixed(1);
$('#bulbs').append(...Array.from({ length: 24 }, (_, i) => { const a = i * Math.PI / 12; return svg('circle', { cx: (170 + 157 * Math.sin(a)).toFixed(1), cy: (176 - 157 * Math.cos(a)).toFixed(1), r: 3, fill: i % 2 ? '#C6A768' : '#FBF1D6' }); }));
function wheel() {
  const n = opts.length, key = opts.map(x => x.id + x.data.t).join(); if (key === shape) return; shape = key;
  const st = Math.PI * 2 / Math.max(1, n), full = fill => svg('circle', { cx: 170, cy: 176, r: 150, fill });
  $('#rim').replaceChildren(...(n ? opts.flatMap((x, i) => {
    // 中文從外圈往圓心直排，轉到指針下面剛好是正的；英文和數字橫著寫
    const a = i * st, b = a + st, c = color(i, n), t = [...x.data.t], flat = /^[\\x20-\\x7e]+$/.test(x.data.t), w = t.length > (flat ? 11 : 6) ? [...t.slice(0, flat ? 10 : 5), flat ? '…' : '⋮'] : t, px = Math.min(n > 14 ? 13 : 19, 92 / w.length), deg = (a + b) * 90 / Math.PI;
    return [n === 1 ? full(HUE[c]) : svg('path', { d: 'M170 176L' + pt(150, a) + 'A150 150 0 ' + (st > Math.PI ? 1 : 0) + ' 1 ' + pt(150, b) + 'Z', fill: HUE[c] }), flat ? svg('text', { x: 308, y: 181, 'text-anchor': 'end', 'font-size': n > 14 ? 13 : 16, 'font-weight': 700, fill: INK[c], transform: 'rotate(' + (deg - 90) + ' 170 176)' }, w.join('')) :
      svg('g', { transform: 'rotate(' + deg + ' 170 176)', 'font-size': px, 'font-weight': 700, 'text-anchor': 'middle', fill: INK[c] }, w.map((z, k) => svg('text', { x: 170, y: 38 + px * .86 + k * px * 1.06 }, z)))];
  }) : [full('#E7D3A1')]));
}
const spin = (deg, ms) => { const r = $('#rim'); r.style.transition = ms ? 'transform ' + ms + 'ms cubic-bezier(.12,.72,.14,1)' : 'none'; r.style.transform = 'rotate(' + deg + 'deg)'; };
const tell = s => $('#say').replaceChildren(...(s ? [el('b', { textContent: s.data.t }), el('span', { textContent: who(s.by) + '轉的' })] : [el('b', { textContent: opts.length > 1 ? '按中間轉一下' : '先放兩個以上的選項' })]));
mini.on(items => {
  opts = items.filter(x => x.data.k === 'opt'); const spins = items.filter(x => x.data.k === 'spin'), s = spins[spins.length - 1], still = matchMedia('(prefers-reduced-motion: reduce)').matches; wheel();
  $('#n').textContent = opts.length + ' 個選項'; $('#opts').replaceChildren(...opts.map((x, i) => el('li', {}, el('i', { style: 'background:' + HUE[color(i, opts.length)] }), el('span', { textContent: x.data.t }), el('button', { textContent: '×', ariaLabel: '拿掉「' + x.data.t + '」', onclick: () => drop(x.id) }))));
  const i = s ? opts.findIndex(x => x.id === s.data.o) : -1, to = i < 0 ? 0 : 360 - (i + s.data.j) * 360 / opts.length;
  if (seen === null || !s || still) { turn = to; spin(turn, 0); tell(s); } else if (s.id !== seen) { turn = Math.ceil(turn / 360) * 360 + 360 * 5 + to; spin(turn, 3400); $('#say').replaceChildren(el('span', { textContent: who(s.by) + '在轉' })); setTimeout(() => tell(s), 3450); }
  seen = s ? s.id : ''; for (const x of spins.slice(0, -10)) if (x.by === mini.me.id) drop(x.id);
});
$('#go').onclick = async () => { if (busy) return; if (opts.length < 2) return mini.toast('先放兩個以上的選項'); busy = true; const r = crypto.getRandomValues(new Uint32Array(2)), o = opts[r[0] % opts.length]; await save({ k: 'spin', o: o.id, t: o.data.t, j: .12 + .76 * (r[1] / 2 ** 32) }); setTimeout(() => busy = false, 3500); };
const put = async () => { const l = $('#new').value.split(/[、，,]+/).map(s => s.trim()).filter(Boolean).slice(0, 24 - opts.length); $('#new').value = ''; for (const t of l) await save({ k: 'opt', t }); };
$('#put').onclick = put; $('#new').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) put(); };`)
};
