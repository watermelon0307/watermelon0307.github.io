// 時數預算：專案最多花幾小時，或自己想要每週有幾小時。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { fmtDuration } from '../../core/time.mjs';
import { Btn, IconBtn, Empty, Field, Select, Stepper, Seg, sheet, toast, cx } from '../../core/ui.mjs';
import * as L from './logic.mjs';

export const openBudget = (g, seed) => sheet(({ close }) => html`<${Form} g=${g} seed=${seed} close=${close} />`, { title: g ? '修改時數' : '訂一個時數', size: 's' }).done;
function Form({ g, seed = {}, close }) {
  const ps = store.all('project', { archived: false }).filter((p) => p.status !== 'done'), [d, setD] = useState({ what: g?.what || seed.what || (ps[0] ? 'proj:' + ps[0].id : 'focus'), hours: g?.hours || 10, per: g?.per || (ps[0] && !seed.what ? 'total' : 'week'), dir: g?.dir || 'max' }), up = (p) => setD((x) => ({ ...x, ...p })), proj = d.what.startsWith('proj:');
  const what = [...ps.map((p) => ({ v: 'proj:' + p.id, label: titleOf(p), icon: 'kanban' })), { v: 'focus', label: '專注', icon: 'timer' }, ...L.CATEGORIES.map((c) => ({ v: 'cat:' + c.id, label: c.name, icon: 'tag' })), { v: 'all', label: '全部記下的時間', icon: 'clock' }];
  const save = () => { try { if (g && g.what !== d.what) L.dropBudget(g); L.setBudget({ ...d, id: g && !proj ? g.id : undefined, dir: proj ? 'max' : d.dir }); toast('存好了'); close(true); } catch (e) { toast(e.message, { tone: 'red' }); } };
  return html`<div class="tml-form"><${Field} label="哪一種時間"><${Select} label="哪一種時間" value=${d.what} options=${what} onChange=${(v) => up({ what: v, ...(v.startsWith('proj:') ? { dir: 'max' } : d.per === 'total' ? { per: 'week' } : {}) })} /></${Field}>${!proj && html`<${Field} label="想要"><${Seg} block label="想要" value=${d.dir} onChange=${(dir) => up({ dir })} options=${[{ v: 'min', label: '至少有' }, { v: 'max', label: '不超過' }]} /></${Field}>`}<${Field} label="多久"><${Seg} block label="多久" value=${d.per} onChange=${(per) => up({ per })} options=${Object.entries(L.PER).filter(([v]) => (proj ? v !== 'day' : v !== 'total')).map(([v, label]) => ({ v, label }))} /></${Field}><${Field} label="幾小時" row><${Stepper} label="幾小時" unit="小時" value=${d.hours} min=${0.5} max=${2000} step=${d.hours >= 40 ? 5 : d.hours >= 10 ? 1 : 0.5} onChange=${(hours) => up({ hours })} /></${Field}><div class="tml-save"><${Btn} kind="primary" size="l" block onClick=${save}>存好</${Btn}></div></div>`;
}
// 只說還剩多少、多了多少，不說做得好不好
const leftText = (g) => (g.dir === 'min' ? (g.left > 0 ? `再 ${fmtDuration(g.left)}就到了` : '到了') : g.left >= 0 ? `還有 ${fmtDuration(g.left)}` : `多用了 ${fmtDuration(-g.left)}`);
export function BudgetRow({ g, onClick }) { const p = Math.min(1, g.used / g.target); return html`<button type="button" class="tml-bud" onClick=${onClick}><span><b>${g.title}</b><small>${L.PER[g.per]}${g.dir === 'min' ? '至少' : ''} ${fmtDuration(g.target)}</small></span><em><b>${fmtDuration(g.used)}</b><small>${leftText(g)}</small></em><i class=${cx(g.dir === 'max' && g.left < 0 && 'is-over')}><b style=${{ width: p * 100 + '%', ...(g.project?.color && { background: g.project.color }) }} /></i></button>`; }
export function Budget() {
  store.all('session'); settings.get('time.goals', []); const l = L.budgets();
  const drop = (g) => { const back = L.dropBudget(g); toast('拿掉了', { action: { label: '復原', run: back } }); };
  return html`<div class="tml-budget">${l.length ? html`<div class="tml-buds">${l.map((g) => html`<div key=${g.id}><${BudgetRow} g=${g} onClick=${() => openBudget(g)} /><${IconBtn} n="x" size="s" label=${`拿掉「${g.title}」的時數`} onClick=${() => drop(g)} /></div>`)}</div><${Btn} icon="plus" onClick=${() => openBudget()}>再訂一個</${Btn}>` : html`<${Empty} icon="hourglass" title="還沒有訂時數" text="例如：這個專案一共 40 小時，或每週至少專注 8 小時。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => openBudget()}>訂一個時數</${Btn}>`} />`}</div>`;
}
