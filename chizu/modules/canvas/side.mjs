// 右邊的一格（手機是底部面板）：圖層、找字、記住的位置、版本。一次只看一種。
import { html, useState, useEffect, useMemo } from '../../core/lib.mjs';
import { Icon, IconBtn, Btn, Seg, Search, Empty, Row, EditText, Skeleton, confirm, menu, toast, useAsync, cx, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { versionsOf, restoreVersion, snapshot } from '../../core/versions.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { titleOf, iconOf } from '../../core/registry.mjs';
import { shortId } from '../../core/id.mjs';
import { layersOf, wordsOf } from './doc.mjs';
import { Thumb } from './thumb.mjs';
import { has } from '../../core/find.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const TYPE = { text: ['type', '文字'], sticky: ['sticky-note', '便利貼'], shape: ['square', '形狀'], image: ['image', '圖片'], ink: ['pen', '筆畫'], path: ['spline', '曲線'], frame: ['frame', '外框'], group: ['group', '群組'], ref: ['link', '資料卡'], video: ['film', '影片'], audio: ['music', '聲音'], web: ['globe', '網頁'], table: ['table', '表格'], code: ['code', '程式碼'], shot: ['clapperboard', '分鏡'], device: ['smartphone', '裝置框'], icon: ['box', '圖示'] };
export const nameOf = (n) => { const o = n.type === 'ref' && store.peek(n.ref); return n.data?.name || (o ? titleOf(o) : wordsOf(n).split('\n')[0].slice(0, 40)) || (TYPE[n.type] || ['', '物件'])[1]; };
export const glyphOf = (n) => { const o = n.type === 'ref' && store.peek(n.ref); return o ? iconOf(o) : n.type === 'icon' ? n.data.icon : (TYPE[n.type] || ['box'])[0]; };
const look = (s, ids) => { s.surface.setTool('select'); s.surface.select(ids, { exact: true }); s.surface.fit(ids, { maxZoom: Math.max(1, s.zoom.peek()) }); };

function Layers({ s }) {
  s.rev.value; const sel = new Set(s.sel.value.ids), doc = s.surface.getDoc(), [shut, setShut] = useState(() => new Set()), [n, more] = useState(200), f = s.surface;
  const rows = useMemo(() => { const out = []; let skip = Infinity; for (const r of layersOf(doc)) { if (r.depth > skip) continue; skip = Infinity; out.push(r); if (shut.has(r.n.id)) skip = r.depth; } return out; }, [s.rev.value, shut]);
  if (!rows.length) return html`<${Empty} small icon="layers" title="畫布上還沒有東西" />`;
  const rename = (v, n1) => f.update([n1.id], n1.type === 'frame' || n1.type === 'group' ? { 'data.title': v } : { 'data.name': v || null }, '改圖層名稱');
  return html`<div class="cnv-layers">${rows.slice(0, n).map(({ n: x, depth, kids }) => html`<div key=${x.id} class=${cx('cnv-lay', sel.has(x.id) && 'is-on', x.hidden && 'is-off')} style=${{ paddingLeft: 6 + depth * 18 + 'px' }}>${kids ? html`<button type="button" class="cnv-fold" aria-label=${shut.has(x.id) ? '打開' : '收起來'} aria-expanded=${!shut.has(x.id)} onClick=${() => { const v = new Set(shut); if (!v.delete(x.id)) v.add(x.id); setShut(v); }}><${Icon} n=${shut.has(x.id) ? 'chevron-right' : 'chevron-down'} size=${16} /></button>` : html`<span class="cnv-fold" />`}<button type="button" class="cnv-lay-b" onClick=${() => look(s, [x.id])}><${Icon} n=${glyphOf(x)} size=${18} /></button><${EditText} value=${nameOf(x)} onSave=${(v) => rename(v, x)} /><${IconBtn} n=${x.locked ? 'lock' : 'lock-open'} size="s" label=${x.locked ? '解除鎖定' : '鎖定'} on=${!!x.locked} onClick=${() => f.lock(!x.locked, [x.id])} /><${IconBtn} n=${x.hidden ? 'eye-off' : 'eye'} size="s" label=${x.hidden ? '顯示' : '藏起來'} on=${!!x.hidden} onClick=${() => f.hide(!x.hidden, [x.id])} /></div>`)}${rows.length > n && html`<${Btn} block kind="plain" onClick=${() => more(n + 400)}>再看 ${Math.min(400, rows.length - n)} 個</${Btn}>`}</div>`;
}
function Find({ s }) {
  const [q, set] = useState(''), [at, go] = useState(0); s.rev.value;
  const hits = useMemo(() => { const t = q.trim().toLowerCase(); if (!t) return []; const doc = s.surface.getDoc(); return [...doc.nodes.filter((n) => has([nameOf(n), wordsOf(n)], t)).map((n) => ({ id: n.id, n, text: wordsOf(n) || nameOf(n) })), ...doc.edges.filter((e) => has(e.label, t)).map((e) => ({ id: e.id, edge: e, text: e.label }))]; }, [q, s.rev.value]);
  useEffect(() => { s.surface?.mark(Object.fromEntries(hits.filter((h) => h.n).map((h) => [h.id, { color: 'accent-line' }])), { dimOthers: hits.length > 0 }); }, [hits]);
  useEffect(() => () => s.surface?.mark({}), []);
  const jump = (i) => { const h = hits[(i + hits.length) % hits.length]; if (!h) return; go((i + hits.length) % hits.length); if (h.n) look(s, [h.id]); else { const ends = [h.edge.from.node, h.edge.to.node].filter(Boolean); if (ends.length) s.surface.fit(ends, { maxZoom: 1.2 }); s.surface.select([], { edges: [h.id] }); } };
  return html`<div class="cnv-find"><${Search} auto value=${q} placeholder="找畫布上的字" onInput=${(v) => { set(v); go(0); }} onEnter=${() => jump(at)} />${q.trim() && (hits.length ? html`<p class="cnv-hint">找到 ${hits.length} 個</p><div class="cz-list">${hits.slice(0, 80).map((h, i) => html`<${Row} key=${h.id} icon=${h.n ? glyphOf(h.n) : 'spline'} title=${h.text.replace(/\s+/g, ' ').slice(0, 60)} on=${i === at} onClick=${() => jump(i)} />`)}</div>` : html`<${Empty} small icon="search" title="沒有這個字" />`)}</div>`;
}
function Marks({ s }) {
  const o = store.get(s.id), marks = o?.marks || [], set = (v, label) => store.update(s.id, { marks: v }, { label });
  const add = () => { const { x, y, zoom } = s.surface.view; set([...marks, { id: shortId(), name: `位置 ${marks.length + 1}`, view: { x, y, zoom } }], '記住位置'); };
  return html`<div class="cnv-marks">${marks.length ? html`<div class="cz-list">${marks.map((m, i) => html`<div class="cnv-lay" key=${m.id}><button type="button" class="cnv-lay-b" aria-label=${'去' + m.name} onClick=${() => s.surface.setView(m.view, 420)}><${Icon} n="bookmark" size=${18} /></button><${EditText} value=${m.name} onSave=${(name) => set(marks.map((x) => (x.id === m.id ? { ...x, name } : x)), '改名字')} /><${Btn} size="s" onClick=${() => s.surface.setView(m.view, 420)}>過去</${Btn}><${IconBtn} n="ellipsis" size="s" label="更多" onClick=${(e) => menu(e.currentTarget, [{ label: '改成現在這個位置', icon: 'scan', run: () => { const { x, y, zoom } = s.surface.view; set(marks.map((v) => (v.id === m.id ? { ...v, view: { x, y, zoom } } : v)), '更新位置'); } }, i > 0 && { label: '往上移', icon: 'arrow-up', run: () => { const v = marks.slice(); [v[i - 1], v[i]] = [v[i], v[i - 1]]; set(v, '調整順序'); } }, { label: '刪掉', icon: 'trash', danger: true, run: () => set(marks.filter((v) => v.id !== m.id), '刪掉位置') }])} /></div>`)}</div>` : html`<${Empty} small icon="bookmark" title="把常看的地方記起來" text="很大的畫布可以一點就跳過去" />`}${!s.readOnly && html`<${Btn} block icon="plus" onClick=${add}>記住現在看到的地方</${Btn}>`}</div>`;
}
function Versions({ s }) {
  const [list, , again] = useAsync(() => { s.flush(); return versionsOf(s.id); }, [s.id]);
  if (!list) return html`<${Skeleton} lines=${4} />`;
  const keep = async () => { s.flush(); await snapshot(s.id, '自己留的', { force: true }); toast('留了一份', { icon: 'check' }); again(); };
  const back = async (v) => { if (!(await confirm({ title: '回到這個版本？', text: '現在的樣子也會先留一份，隨時可以再換回來。', ok: '回到這裡' }))) return; s.flush(); await restoreVersion(s.id, v.key); s.surface?.fit(); toast('已經換回來了', { icon: 'history' }); again(); };
  return html`<div class="cnv-vers"><${Btn} block icon="plus" onClick=${keep}>留下現在的樣子</${Btn}>${list.length ? list.slice(0, 40).map((v) => html`<button type="button" class="cnv-ver" key=${v.key} onClick=${() => back(v)}><${Thumb} doc=${v.data?.doc || { nodes: [], edges: [] }} px=${110} /><span><b>${fmtAgo(v.at)}</b><small>${v.label || v.reason}・${v.data?.doc?.nodes?.length || 0} 個物件</small></span></button>`) : html`<p class="cnv-hint">編輯的時候會自動留版本，也可以自己留</p>`}</div>`;
}
const VIEWS = { layers: ['圖層', Layers], find: ['找字', Find], marks: ['位置', Marks], versions: ['版本', Versions] };
export function Side({ s, small }) {
  const now = s.panel.value; if (!VIEWS[now]) return null; const [, View] = VIEWS[now], close = () => { s.panel.value = null; };
  return html`<aside class=${cx('cnv-side cnv-ui', small && 'is-sheet')} data-cv-keep aria-label=${VIEWS[now][0]}><header><${Seg} size="s" block label="看哪一種" value=${now} onChange=${(v) => { s.panel.value = v; }} options=${Object.entries(VIEWS).map(([v, [label]]) => ({ v, label }))} /><${IconBtn} n="x" label="關閉" onClick=${close} /></header><div class="cnv-side-b" key=${now}><${View} s=${s} /></div></aside>`;
}
