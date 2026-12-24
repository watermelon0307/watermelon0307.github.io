// 目標：不分時間，全部攤開來看。大目標在上，拆出來的小目標跟在下面。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, IconBtn, Seg, Empty } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { all, kidsOf } from './data.mjs';
import { periodOf, levelOf, spanOf, sayOf, nameOf, shortOf } from './period.mjs';
import { Goal, Mini, AddGoal, tint } from './parts.mjs';
import { openNew } from './edit.mjs';

const TABS = [['active', '進行中'], ['done', '已達成'], ['paused', '先放著']], HEAD = [['year', '年度目標'], ['quarter', '季度目標'], ['month', '每月目標'], ['week', '每週目標']];
const when = (p) => (sayOf(p) !== nameOf(p) ? sayOf(p) : levelOf(p) === 'week' ? shortOf(p) : nameOf(p));
export default function Goals() {
  const pane = usePane(), narrow = pane.size === 'narrow', [tab, set] = useState('active'), l = all(), n = (s) => l.filter((g) => g.status === s).length, create = () => openNew({ period: periodOf('quarter') });
  const roots = l.filter((g) => { const up = g.parentId && store.get(g.parentId); return g.status === tab && !(up && !up.deletedAt && up.status === tab); }).sort((a, b) => spanOf(a.period).from.localeCompare(spanOf(b.period).from) || (a.order || 0) - (b.order || 0));
  usePlace({ title: '全部目標', ids: roots.slice(0, 12).map((g) => g.id) });
  return html`<${Page} class="pl" title="目標" actions=${l.length > 0 && (narrow ? html`<${IconBtn} n="plus" label="訂目標" onClick=${create} />` : html`<${Btn} kind="primary" icon="plus" onClick=${create}>訂目標</${Btn}>`)} tabs=${(n('done') || n('paused')) > 0 && html`<${Seg} size="s" value=${tab} label="看哪些目標" options=${TABS.filter(([v]) => v === 'active' || n(v)).map(([v, label]) => ({ v, label: n(v) ? `${label} ${n(v)}` : label }))} onChange=${set} />`}>
    ${!l.length ? html`<${Empty} face="cheer" title="訂一個想做到的目標" text="寫了數字，進度會自動計算" action=${html`<${Btn} kind="primary" icon="plus" onClick=${create}>訂目標</${Btn}>`} />`
      : html`${HEAD.map(([lv, title]) => { const g = roots.filter((x) => levelOf(x.period) === lv); return g.length ? html`<section class="pl-lv" key=${lv}><h2>${title}</h2>${g.map((x) => { const kids = kidsOf(x.id).filter((k) => k.status === tab || tab === 'active'); return html`<div key=${x.id} style=${tint(x)}><${Goal} g=${x} when=${when(x.period)} />${kids.length > 0 && html`<div class="pl-kids" role="list">${kids.map((k) => html`<div key=${k.id}><small>${when(k.period)}</small><${Mini} g=${k} /></div>`)}</div>`}</div>`; })}</section>` : null; })}
        ${!roots.length && html`<p class="pl-tip">沒有${TABS.find(([v]) => v === tab)[1]}的目標</p>`}${tab === 'active' && html`<${AddGoal} period=${periodOf('quarter')} placeholder="再訂一個，例如：今年看 24 本書" />`}`}
  </${Page}>`;
}
