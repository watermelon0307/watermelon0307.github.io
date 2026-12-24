import { html } from './base.mjs';
export default {
  seed: () => [['去京都', '+18'], ['在一起的那天', '-400', true], ['搬進來', '-96']].map(([t, d, y]) => ({ data: { k: 'day', t, d, y } })),
  code: html('倒數日', `
.leaf { position: relative; display: block; width: 236px; margin: 10px auto 34px; text-align: center; background: var(--card); box-shadow: 0 1px 2px rgba(20,30,40,.2); transform-origin: 50% 8px }
.leaf::before, .leaf::after { content: ""; position: absolute; z-index: -1; left: 4px; right: 4px; bottom: -5px; height: 12px; background: var(--card); box-shadow: 0 1px 1.5px rgba(20,30,40,.22) } .leaf::after { left: 8px; right: 8px; bottom: -10px }
.leaf .top { display: flex; justify-content: space-between; align-items: center; height: 46px; padding: 6px 18px 0; font-size: 14px; color: #FFF6E6; background: #B5443A }
.leaf .top::before { content: ""; position: absolute; left: 0; right: 0; top: 5px; height: 6px; background: radial-gradient(circle 3px, rgba(60,10,8,.7) 97%, transparent) 50% 0 / 26px 6px }
.leaf small { display: block; padding-top: 18px; font-size: 14px; color: var(--ink2) } .leaf .n { display: block; font: 300 112px/1.02 var(--serif); font-variant-numeric: lining-nums; letter-spacing: -.03em } .leaf .n.long { font-size: 76px; line-height: 1.5 } .leaf b { display: block; padding: 8px 18px 22px; font: 700 21px/1.45 var(--serif); font-variant-numeric: lining-nums; overflow-wrap: anywhere }
.leaf.flip { animation: flip .45s ease-out } @keyframes flip { from { transform: perspective(700px) rotateX(-55deg); opacity: .3 } }
.rest li button { display: flex; align-items: center; gap: 14px; width: 100%; min-height: 62px; text-align: left; border-top: 1px solid var(--line) } .rest .n { flex: none; min-width: 58px; font: 400 27px/1 var(--serif); font-variant-numeric: lining-nums } .rest span span { display: block; overflow-wrap: anywhere } .rest small { font-size: 13px; color: var(--ink2) }
form { display: grid; gap: 12px; margin-top: 6px } label.y { display: flex; align-items: center; gap: 10px; min-height: 44px } label.y input { width: 22px; min-height: 22px; accent-color: var(--accent) } .two { display: flex; gap: 12px } .two .txt { flex: none }
.empty { padding: 60px 0 30px; text-align: center } .empty b { display: block; font: 700 21px/1.5 var(--serif); font-variant-numeric: lining-nums } .empty span { font-size: 15px; color: var(--ink2) }`, `
<div id="top"></div><ul class="rest" id="rest"></ul>
<button class="go" id="open" style="margin-top:18px">放一個日子</button>
<form id="form" hidden><input id="t" maxlength="30" placeholder="這天是什麼" aria-label="這天是什麼"><input id="d" type="date" aria-label="哪一天"><label class="y"><input id="y" type="checkbox">每年都有</label><div class="two"><button type="button" class="txt" id="off">取消</button><button type="button" class="txt" id="cut" hidden>刪掉</button><button type="submit" class="go">放上去</button></div></form>`, `
const DAY = 864e5, two = n => String(n).padStart(2, '0'), key = t => { const d = new Date(t); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }, num = k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) / DAY; };
const WEEK = '日一二三四五六'; let list = [], now = null, first = null;
// 每年都有的日子算下一次；過去的一次性日子算「已經幾天」
function look(x) { const today = key(mini.now()), n0 = num(today); let k = /^[+-]/.test(x.data.d) ? key(mini.now() + x.data.d * DAY) : x.data.d, years = 0; if (x.data.y) { const y0 = +k.slice(0, 4); let y = +today.slice(0, 4), at = y + k.slice(4); if (num(at) < n0) at = ++y + k.slice(4); years = y - y0; k = at; } const n = num(k) - n0, d = new Date(num(k) * DAY); return { x, n, k, years, on: (d.getUTCMonth() + 1) + ' 月 ' + d.getUTCDate() + ' 日', w: '星期' + WEEK[d.getUTCDay()], y: d.getUTCFullYear() }; }
const lead = o => o.n > 0 ? '還有' : o.n < 0 ? '已經' : '就是', unit = o => o.n === 0 ? '今天' : String(Math.abs(o.n));
mini.on(items => {
  list = items.filter(x => x.data.k === 'day').map(look).sort((a, b) => (a.n < 0) - (b.n < 0) || Math.abs(a.n) - Math.abs(b.n)); const o = list[0];
  $('#top').replaceChildren(o ? el('button', { className: 'leaf' + (first !== null && first !== o.x.id ? ' flip' : ''), onclick: () => open(o.x) }, el('span', { className: 'top' }, el('span', { textContent: o.on }), el('span', { textContent: o.w })), el('small', { textContent: lead(o) }), el('span', { className: 'n' + (o.n === 0 || Math.abs(o.n) > 999 ? ' long' : ''), textContent: unit(o) }), el('small', { style: 'padding:0', textContent: o.n === 0 ? '' : '天' }), el('b', { textContent: o.x.data.t + (o.years > 0 ? '，第 ' + o.years + ' 年' : '') })) : el('div', { className: 'empty' }, el('b', { textContent: '還沒有放日子' }), el('span', { textContent: '下一趟旅行、考試、誰的生日，都可以。' })));
  first = o ? o.x.id : ''; $('#rest').replaceChildren(...list.slice(1).map(o => el('li', {}, el('button', { onclick: () => open(o.x) }, el('span', { className: 'n', textContent: unit(o) }), el('span', {}, el('span', { textContent: o.x.data.t }), el('small', { textContent: (o.n > 0 ? '天後，' : o.n < 0 ? '天了，' : '，') + (o.y === new Date(mini.now()).getFullYear() ? '' : o.y + ' 年 ') + o.on + (o.years > 0 ? '，第 ' + o.years + ' 年' : '') }))))));
});
function open(x) { now = x || null; $('#t').value = x ? x.data.t : ''; $('#d').value = x ? (/^[+-]/.test(x.data.d) ? key(mini.now() + x.data.d * DAY) : x.data.d) : ''; $('#y').checked = !!(x && x.data.y); $('#cut').hidden = !x; $('#form').hidden = false; $('#open').hidden = true; $('#form').scrollIntoView({ block: 'end', behavior: 'smooth' }); if (!x) $('#t').focus(); }
const shut = () => { $('#form').hidden = true; $('#open').hidden = false; now = null; };
$('#open').onclick = () => open(); $('#off').onclick = shut; $('#cut').onclick = () => { if (now) drop(now.id); shut(); };
$('#form').onsubmit = e => { e.preventDefault(); const t = $('#t').value.trim(), d = $('#d').value; if (!t || !d) return mini.toast(t ? '選一下哪一天' : '寫一下這天是什麼'); const x = now; shut(); save({ k: 'day', t, d, y: $('#y').checked }, x ? x.id : undefined); };`)
};
