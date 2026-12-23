// 劇情畫布上的卡片：看得到誰說了什麼、哪個選項接到哪裡，不用點開。
import { html, render } from '../../core/lib.mjs';
import { Icon, cx, loadCSS } from '../../core/ui.mjs';
import { TONES, TYPES, nameOf, outsOf, rowTop, sayRule, saySet, toneName } from './model.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const Head = ({ n, name, note }) => html`<header><i class=${'t-' + TYPES[n.type].color}><${Icon} n=${TYPES[n.type].icon} /></i><b>${name || TYPES[n.type].name}</b>${note}</header>`;
function Card({ n, ctx }) {
  const { vars, cast, nodes, issue, seen, now } = ctx, d = n.data, who = (id) => cast.get(id)?.title || '？', bad = issue.get(n.id), box = (kids, c) => html`<div class=${cx('ju-n is-' + n.type, c, now === n.id && 'is-now', bad && (bad.level === 'bad' ? 'is-bad' : 'is-warn'))}>${kids}${bad && html`<span class="ju-n-x" title=${bad.text}><${Icon} n="circle-alert" /></span>`}</div>`;
  if (n.type === 'start') return box(html`<${Icon} n="play" /><b>開頭</b>`);
  if (n.type === 'note') return box(html`<p>${d.text || '便條'}</p>`);
  if (n.type === 'talk') { const list = (d.lines || []).filter((l) => l.text?.trim()); return box(html`<${Head} n=${n} name=${d.name || d.place || '對話'} note=${html`${d.save && html`<${Icon} n="save" title="存檔點" />`}${d.flash && html`<small>回憶</small>`}`} /><ul>${list.length ? list.slice(0, 3).map((l) => html`<li key=${l.id}>${l.who && html`<b style=${{ color: cast.get(l.who)?.color ? `color-mix(in srgb, ${cast.get(l.who).color} 62%, var(--ink))` : undefined }}>${who(l.who)}</b>`}<span>${l.text}</span></li>`) : html`<li class="is-blank">還沒寫台詞</li>`}</ul>${list.length > 3 && html`<small class="ju-n-m">還有 ${list.length - 3} 句</small>`}`); }
  if (n.type === 'pick') return box(html`<${Head} n=${n} name="選項" />${d.ask && html`<p class="ju-n-a">${d.ask}</p>`}<ol>${(d.options || []).map((o, i) => html`<li key=${o.id}><span>${o.text || html`<em>選項 ${i + 1}</em>`}</span>${o.if?.length > 0 && html`<${Icon} n="lock" title=${o.if.map((r) => sayRule(r, vars)).join('、')} />`}</li>`)}</ol>`);
  if (n.type === 'if') return box(html`<${Head} n=${n} name=${(d.rules || []).length ? sayRule(d.rules[0], vars) : '條件還沒寫'} />${(d.rules || []).slice(1).map((r, i) => html`<p class="ju-n-r" key=${i}>${d.any ? '或' : '而且'} ${sayRule(r, vars)}</p>`)}<ol><li>成立</li><li>不成立</li></ol>`);
  if (n.type === 'do') return box(html`<${Head} n=${n} name="事件" /><ul>${(d.sets || []).slice(0, 4).map((s, i) => html`<li key=${i}><span>${saySet(s, vars)}</span></li>`)}${(d.out || []).length > 0 && html`<li><span>${d.out.map(who).join('、')}退場</span></li>`}${!(d.sets || []).length && !(d.out || []).length && html`<li class="is-blank">還沒設定</li>`}</ul>`);
  if (n.type === 'go') { const to = nodes.get(d.to); return box(html`<${Head} n=${n} name="跳到" /><p class="ju-n-a">${to ? nameOf(to, who) : '還沒選'}</p>`); }
  return box(html`<i class=${'t-' + (TONES.find((t) => t[0] === d.tone) || TONES[2])[2]}><${Icon} n="flag" /></i><span><b>${d.title || '結局'}</b><small>${toneName(d.tone)}${seen.includes(n.id) ? '・看過了' : ''}</small></span>`, 'e-' + d.tone);
}
/** 給畫布引擎的節點種類。ctx() 每次回傳最新的變數、角色、檢查結果 */
export function nodeTypes(ctx) {
  const paint = (n, el) => { render(html`<${Card} n=${n} ctx=${ctx()} />`, el); return () => render(null, el); }, type = (id, more) => ({ label: TYPES[id].name, resize: 'none', rotate: false, minW: 1, minH: 1, title: (n) => nameOf(n, (x) => ctx().cast.get(x)?.title || '') || TYPES[id].name, render: paint, lod: (n) => ({ fill: (n.type === 'end' ? (TONES.find((t) => t[0] === n.data.tone) || TONES[2])[2] : TYPES[id].color) + '-soft', stroke: 'line-2', bars: 'line-2' }), ports: (n) => portsOf(n), ...more });
  return Object.fromEntries(Object.keys(TYPES).map((id) => [id, type(id, id === 'note' ? { ports: () => [], connect: false } : undefined)]));
}
/** 每個出口叫什麼已經寫在卡片裡，接點旁邊不再寫一次 */
export function portsOf(n) {
  const list = n.type === 'start' ? [] : [{ id: 'in', side: 'left', at: 0.5, kind: 'in' }], rows = n.type === 'pick' || n.type === 'if'; outsOf(n).forEach((o, i) => list.push({ id: o.id, side: 'right', at: rows ? Math.min(0.97, rowTop(n, i) / n.h) : 0.5, kind: 'out' })); return list;
}
