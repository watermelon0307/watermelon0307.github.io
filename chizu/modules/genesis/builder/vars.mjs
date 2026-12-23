// 「可以放什麼」：把變數、資料、這一筆整理成看得懂的清單，點一下就插進去，不用背語法。
import { html, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { Icon, IconBtn, Search, popover } from '../../../core/ui.mjs';
import { itemTables, screenOf, walk, list } from '../../../genesis/index.mjs';
import { has } from '../../../core/find.mjs';

const fieldPaths = (t, root) => [{ label: t.titleName || '名稱', path: `${root}.title` }, ...t.fields.map((f) => ({ label: f.name, path: `${root}.${f.id}` })), { label: '這一筆的代號', path: `${root}.id` }];
/** at：{ node, screen, event, args, locals } 在哪裡用，決定看得到什麼 */
export function varGroups(spec, at = {}) {
  const out = [], put = (name, items) => items.length && out.push({ name, items }), tableOf = (id) => spec.tables.find((t) => t.id === id), item = tableOf(at.table || (at.node && itemTables(spec).get(at.node))), screen = at.screen && screenOf(spec, at.screen)?.o, form = [];
  if (at.args?.length) put('叫這個動作時給的', at.args.map((a) => ({ label: a.name || a.id || a, path: `args.${a.id || a}` }))); if (at.event) put('這次事件', [{ label: '新的值', path: 'event.value' }, { label: '那一筆的名稱', path: 'event.item.title' }, { label: '那一筆的代號', path: 'event.item.id' }]); if (at.locals?.length) put('前面步驟的結果', at.locals.map((x) => ({ label: x, path: x })));
  if (item) put(`這一筆${item.name}`, [...fieldPaths(item, 'item'), { label: '第幾筆', path: 'index' }]); if (screen?.of && tableOf(screen.of)) put(`這一頁的${tableOf(screen.of).name}`, fieldPaths(tableOf(screen.of), 'record')); if (screen) walk(screen.children || [], (n) => { if (n.bind?.startsWith('form.')) form.push({ label: n.props?.label || n.bind.slice(5), path: n.bind }); }); put('表單裡填的', form);
  put('變數', spec.vars.map((v) => ({ label: v.name || v.id, path: `vars.${v.id}` })));
  for (const t of spec.tables) put(t.name, [{ label: '總共幾筆', path: `${t.id}.count` }, ...t.fields.filter((f) => ['select', 'status'].includes(f.type)).flatMap((f) => list(f.options).slice(0, 8).map((o) => ({ label: `${f.name}是「${o.name}」的筆數`, path: `${t.id}.by.${f.id}.${o.name}` }))), ...t.fields.filter((f) => ['number', 'currency', 'rating', 'percent', 'progress', 'duration'].includes(f.type)).flatMap((f) => [{ label: `${f.name}加總`, path: `${t.id}.sum.${f.id}` }, { label: `${f.name}平均`, path: `${t.id}.avg.${f.id}` }]), { label: '最新一筆的名稱', path: `${t.id}.last.title` }]);
  put('其他', [{ label: '今天', path: 'today' }, { label: '現在', path: 'now' }, { label: '你的名字', path: 'user.name' }, { label: '應用名稱', path: 'app.name' }, { label: '沒有網路', path: 'app.offline' }]); return out;
}
function VarList({ spec, at, onPick, ed }) {
  const [q, set] = useState(''), ctx = sampleCtx(ed, at), groups = varGroups(spec, at).map((g) => ({ ...g, items: g.items.filter((x) => !q || has([g.name, x.label, x.path], q)) })).filter((g) => g.items.length);
  return html`<div class="gb-vars"><${Search} value=${q} placeholder="找要放的東西" onInput=${set} /><div>${groups.map((g) => html`<section key=${g.name}><h5>${g.name}</h5>${g.items.map((x) => html`<button type="button" key=${x.path} onClick=${() => onPick(x.path)}><span>${x.label}</span><small>${show(ed?.rt.current, `{{${x.path}}}`, ctx) || ''}</small></button>`)}</section>`)}${!groups.length && html`<p class="gb-dim">找不到「${q}」</p>`}</div></div>`;
}
export const VarBtn = ({ ed, at, onPick }) => html`<${IconBtn} n="braces" size="s" label="放入資料或變數" class="gb-varb" onClick=${(e) => popover(e.currentTarget, ({ close }) => html`<${VarList} spec=${ed.peek()} ed=${ed} at=${at} onPick=${(p) => { close(); onPick(p); }} />`, { width: 300 })} />`;
/** 拿畫布上的執行環境算一次，讓人看到「現在是什麼」。清單裡的用第一筆當例子 */
export function sampleCtx(ed, at = {}) { const rt = ed?.rt.current; if (!rt) return null; const spec = ed.peek(), t = at.table || (at.node && itemTables(spec).get(at.node)), s = t && rt.table(t), screen = at.screen && screenOf(spec, at.screen)?.o, of = screen?.of && rt.table(screen.of); return { rt, design: true, screen: at.screen, params: of?.items[0] ? { id: of.items[0].id } : {}, ...(s?.items[0] ? { source: s, item: s.items[0], index: 0 } : null) }; }
export function show(rt, value, ctx) { if (!rt || !ctx || typeof value !== 'string' || !value.includes('{{')) return ''; try { const v = rt.resolve(value, ctx); if (v === null || v === undefined || v === '') return '（空的）'; if (Array.isArray(v)) return v.length ? `${v.length} 筆` : '（空的）'; if (typeof v === 'object') return v.title || v.name || '一筆資料'; if (/^(record|mem)_/.test(v)) { const o = ctx.item?.id === v ? ctx.item : store.peek(v); return o ? `「${o.title || '未命名'}」這一筆` : '某一筆資料'; } return typeof v === 'boolean' ? (v ? '是' : '否') : String(v).slice(0, 40); } catch { return ''; } }
export const ExprNote = ({ ed, value, at }) => { const s = show(ed.rt.current, value, sampleCtx(ed, at)); return s ? html`<small class="gb-now"><${Icon} n="equal" />現在是 ${s}</small>` : null; };
