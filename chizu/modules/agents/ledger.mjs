// 帳本裡的一筆：誰、什麼時候、做了什麼、結果、能不能復原。紀錄頁和權限頁都用這一份。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { PERMS, tools, titleOf, kindInfo, routeOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { timeOf } from '../../core/time.mjs';
import { Icon, Btn, toast, cx } from '../../core/ui.mjs';
import { personaList } from '../../ai/personas.mjs';
import { fail } from './kit.mjs';

export const SOURCES = { ai: ['芝芝', 'sparkles'], flow: ['自動化', 'workflow'], app: ['小工具', 'app-window'], plugin: ['外掛', 'puzzle'], voice: ['語音', 'mic'], user: ['你', 'user'] };
// 紀錄裡的「誰」：助手與自動化寫自己的名字，其餘寫來源
export function whoOf(e) {
  const [name, icon] = SOURCES[e.source] || SOURCES.user;
  if (e.source === 'ai') return { name: e.who || name, icon: personaList({ all: true }).find((p) => p.title === e.who)?.icon || icon };
  if (e.source === 'flow') { const f = e.who && store.peek(e.who); return { name: f ? titleOf(f) : e.who || name, icon }; }
  return { name: e.source === 'user' ? name : e.who || name, icon };
}
const PLAIN = ['string', 'number', 'boolean'];
export const labelOf = (e, k) => tools.get(e.tool)?.params?.properties?.[k]?.title || k;
const WORDS = { perm: PERMS, level: { allow: '允許', ask: '每次問', deny: '不允許' }, on: { true: '是', false: '否' } };
export const showValue = (v, k) => WORDS[k]?.[v] || (PLAIN.includes(typeof v) ? String(v) : JSON.stringify(v, null, 1));
// 這一筆動到了哪一筆內容，點得過去
const target = (e) => { const o = e.args?.id && store.peek(e.args.id); return o && !o.deletedAt ? o : null; };
export function undoEntry(e) { try { const l = store.undoStep(e.undoId); toast(l ? `已復原「${l}」` : '這一步已經不能復原了', { icon: 'arrow-u-up-left' }); } catch (x) { fail(x); } }

export function Entry({ e, compact }) {
  const [open, set] = useState(false), pane = usePane(), w = whoOf(e), can = e.undoId && store.canStep(e.undoId), o = target(e), args = Object.entries(e.args || {}).filter(([, v]) => v != null && v !== '');
  const did = e.ok ? e.message || (o ? titleOf(o) : '') : e.error;
  return html`<li class=${cx('ag-le', !e.ok && 'is-bad', open && 'is-open')}><button type="button" class="ag-le-m" aria-expanded=${open} onClick=${() => set(!open)}><time>${timeOf(e.at)}</time><span class="ag-le-w"><${Icon} n=${w.icon} />${w.name}</span><span class="ag-le-d"><b>${e.title}</b>${did && html`<small>${did}</small>`}</span>${!compact && html`<span class="ag-le-p">${PERMS[e.perm]}</span>`}</button>
    ${can ? html`<${Btn} size="s" onClick=${() => undoEntry(e)}>復原</${Btn}>` : html`<span class="ag-le-s">${e.ok ? '' : '沒做成'}</span>`}
    ${open && html`<dl>${args.length ? args.map(([k, v]) => html`<div key=${k}><dt>${labelOf(e, k)}</dt><dd>${showValue(v, k)}</dd></div>`) : html`<div><dt>內容</dt><dd>沒有另外填的資料</dd></div>`}${e.ms != null && html`<div><dt>花了</dt><dd>${e.ms < 1000 ? `${e.ms} 毫秒` : `${(e.ms / 1000).toFixed(1)} 秒`}</dd></div>`}${e.undoId && !can && e.ok && html`<div><dt>復原</dt><dd>已經復原過，或之後的改動太多，不能再退回</dd></div>`}
      ${o && html`<${Btn} size="s" icon=${kindInfo(o.kind).icon} onClick=${() => pane.go(routeOf(o))}>打開「${titleOf(o).slice(0, 20)}」</${Btn}>`}</dl>`}</li>`;
}
