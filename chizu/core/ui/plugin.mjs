// 外掛的結果怎麼畫：小工具和動作跑完的畫面。外掛只給資料，樣子由這裡決定，所以換主題、換字級都跟著變。
import { html, useState } from '../lib.mjs';
import { usePane, go } from '../router.mjs';
import { runPart, shape, plain, useWidget, specOf } from '../plugins.mjs';
import { Btn, IconBtn, Icon, Skeleton, Progress } from './base.mjs';
import { copyText, cx } from './hooks.mjs';
import { sheet, toast } from './overlay.mjs';
import { SchemaForm } from './toolform.mjs';

const open = (to, pane) => { if (to.startsWith('#')) (pane ? pane.go : go)(to); else window.open(to, '_blank', 'noopener,noreferrer'); };
export function Result({ s, size = 'l', onGo }) {
  const pane = usePane(), to = (l) => { onGo?.(); open(l, onGo ? null : pane); }, n = { s: 3, m: 5, l: 100 }[size] || 5;
  return html`<div class=${cx('cz-out', 'is-' + size)}>${s.big != null && html`<p class="cz-out-n"><b>${s.big}</b>${s.unit && html`<span>${s.unit}</span>`}</p>`}${s.text && html`<p class="cz-out-t">${s.text}</p>`}${s.bar != null && html`<${Progress} value=${s.bar} label=${s.title || '進度'} />`}${s.list?.length > 0 && html`<ul>${s.list.slice(0, n).map((x, i) => html`<li key=${i}>${x.open ? html`<a href=${x.open} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); to(x.open); }}><b>${x.title}</b>${x.sub && html`<span>${x.sub}</span>`}</a>` : html`<div><b>${x.title}</b>${x.sub && html`<span>${x.sub}</span>`}</div>`}</li>`)}</ul>`}${s.list && !s.list.length && !s.text && html`<p class="cz-dim">沒有東西</p>`}</div>`;
}
export function PluginWidget({ id, x, size }) {
  const [r, again] = useWidget(id, x), s = r?.s;
  return html`<section class="td-b"><header><h3>${s?.title || x.title}</h3><span class="sp" />${s?.open && html`<${IconBtn} n="arrow-up-right" size="s" label="打開" onClick=${() => open(s.open)} />`}</header>${!r ? html`<${Skeleton} lines=${size === 's' ? 2 : 3} />` : html`${s && html`<${Result} s=${s} size=${size} />`}${!r.ok && html`<p class="cz-out-e"><${Icon} n="warning-circle" />${s ? '沒有更新到，這是上次的。' : r.message}<button type="button" onClick=${again}>再試一次</button></p>`}`}</section>`;
}
/** 從畫面上按下一個動作 */
export async function performPart(o, x) {
  const need = Object.keys(x.params?.properties || {}).length > 0; if (need) return sheet(({ close }) => html`<${Ask} o=${o} x=${x} close=${close} />`, { title: x.title, size: 's' }).done; return show(x, await runPart(o, x, {}, { ui: true }), specOf(o));
}
function Ask({ o, x, close }) {
  const [v, set] = useState(() => Object.fromEntries(Object.entries(x.params.properties).filter(([, s]) => s.default !== undefined).map(([k, s]) => [k, s.default]))), [busy, setBusy] = useState(false), miss = (x.params.required || []).some((k) => v[k] === undefined || v[k] === '');
  return html`<form onSubmit=${async (e) => { e.preventDefault(); if (miss || busy) return; setBusy(true); const r = await runPart(o, x, v, { ui: true }); setBusy(false); if (r.ok) close(); show(x, r, specOf(o)); }}><${SchemaForm} schema=${x.params} value=${v} onChange=${set} /><footer class="cz-out-f"><${Btn} kind="primary" type="submit" block busy=${busy} disabled=${miss}>${x.title}</${Btn}></footer></form>`;
}
export function show(x, r, p) {
  if (!r.ok) { toast(r.error.message, { tone: 'bad' }); return r; } const s = shape(r.value, p), t = plain(s), undo = r.undoId ? { undo: r.undoId } : {};
  if (s.copy != null) { copyText(s.copy).then(() => toast('已複製'), () => {}); }
  if (!t && !s.list) { toast(`「${x.title}」做好了`, { tone: 'ok', ...undo }); if (s.open) open(s.open); return r; } if (s.list || s.big != null || t.length > 60 || t.includes('\n')) sheet(({ close }) => html`<${Result} s=${s} onGo=${close} /><footer class="cz-out-f is-end"><${Btn} icon="copy" onClick=${() => copyText(t).then(() => toast('已複製'))}>複製</${Btn}>${s.open && html`<${Btn} icon="arrow-up-right" onClick=${() => { close(); open(s.open); }}>打開</${Btn}>`}</footer>`, { title: s.title || x.title, size: 's' });
  else if (s.copy == null) toast(t, { tone: 'ok', ...undo, ...(s.open && !r.undoId && { action: { label: '打開', run: () => open(s.open) } }) }); return r;
}
