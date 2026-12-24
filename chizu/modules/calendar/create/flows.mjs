// 「自動化」：這件日程開始、結束、標記完成時要跑哪幾條流程。存在日程的 flows:[{ when:'start'|'end'|'done', id }]，時間到了由 flow/engine 開始跑。
// 只能選已經啟用的；流程自己的權限、次數和總開關照舊，之後暫停或刪掉了就不會跑。
import { html } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { titleOf, iconOf } from '../../../core/registry.mjs';
import { go } from '../../../core/router.mjs';
import { same } from '../../../core/find.mjs';
import { Icon, IconBtn, Btn, Select, menu, cx } from '../../../core/ui.mjs';

export const WHEN = { start: '開始時', end: '結束時', done: '標記完成時' };
const runs = (f) => !!f && !f.deletedAt && !!f.enabled && f.executionMode !== 'manual';
const liveFlows = () => store.all('flow').filter(runs), nameOf = (id) => { const f = store.get(id); return f && !f.deletedAt ? titleOf(f) : '已經刪掉的自動化'; };
// 不會跑的要說為什麼：暫停了，還是已經刪掉
const whyNot = (id) => { const f = store.get(id); return runs(f) ? '' : f && !f.deletedAt ? '暫停中，不會跑' : '不會跑了'; };
/** 結束時跑「整理會議筆記」；暫停中的會說出來 */
export const sayFlows = (list) => (list || []).map((x) => `${WHEN[x.when]}跑「${nameOf(x.id)}」${whyNot(x.id) && `（${whyNot(x.id)}）`}`).join('、');
export const cleanFlows = (list) => (list || []).filter((x, i, all) => x?.id && WHEN[x.when] && all.findIndex((y) => y.id === x.id && y.when === x.when) === i).map(({ when, id }) => ({ when, id }));
export const flowNamed = (name) => liveFlows().find((f) => f.id === name || same(titleOf(f), name)) || null;
/** 用說的：[{ when, flow:名稱或編號 }] → 要存的樣子。找不到就說明原因 */
export const pickFlows = (list) => cleanFlows([].concat(list || []).map((x) => { const name = x.id || x.flow, f = flowNamed(name); if (!f) throw new Error(`沒有啟用中的自動化叫「${name}」。先到自動化把它啟用。`); return { when: WHEN[x.when] ? x.when : 'start', id: f.id }; }));

export function Flows({ value, onChange, allDay }) {
  const live = liveFlows(), put = (i, p) => onChange(value.map((x, k) => (k === i ? { ...x, ...p } : x))), create = () => go('#/flow/new', { tab: true });
  const add = (e) => menu(e.currentTarget, live.map((f) => ({ label: titleOf(f), icon: iconOf(f), run: () => { const used = value.filter((x) => x.id === f.id).map((x) => x.when); onChange([...value, { id: f.id, when: Object.keys(WHEN).find((w) => !used.includes(w)) || 'start' }]); } })), { title: '跑哪一條' });
  return html`<div class="cm-stack">${value.map((x, i) => { const off = whyNot(x.id); return html`<div key=${x.id + i} class=${cx('cm-flow', off && 'is-off')}><${Select} size="s" label="什麼時候跑" value=${x.when} options=${Object.entries(WHEN).map(([v, label]) => ({ v, label }))} onChange=${(when) => put(i, { when })} /><span><b>${nameOf(x.id)}</b>${off && html`<small>${off}</small>`}</span><${IconBtn} n="x" size="s" label=${`拿掉「${nameOf(x.id)}」`} onClick=${() => onChange(value.filter((_, k) => k !== i))} /></div>`; })}
    <p class="cm-tip">${!live.length ? '還沒有啟用中的自動化。建立一條、按下啟用，這裡就選得到。' : `${allDay ? '整天的日程，開始算早上 8 點，結束算晚上 9 點。' : ''}要芝芝開著才會跑，沒開的話下次打開會問你要不要補。`}</p>
    <div class="cm-line">${live.length > 0 && html`<${Btn} size="s" icon="plus" onClick=${add}>選一條自動化</${Btn}>`}<${Btn} size="s" kind=${live.length ? 'plain' : 'soft'} icon="workflow" onClick=${create}>建立新的</${Btn}></div></div>`;
}
