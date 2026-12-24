// UI-019 虹幣消耗與預算：花在哪一條、還剩多少、上限可以直接改。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { today, addDays, ymd } from '../../core/time.mjs';
import { Page, Btn, Icon, Input, Field, Progress, Empty, Note, sheet, toast } from '../../core/ui.mjs';
import { BarChart } from '../../charts/index.mjs';
import { estimate, limitsLeft, spentIn, LIMITS } from '../../flow/index.mjs';
import { Title } from './studio.mjs';
import { flows, FlowIcon, coinText, yuan, triggerText } from './parts.mjs';

const KEYS = [['maxCostRainbowCoins', '每次最多'], ['maxCostPerDay', '每天最多'], ['maxCostPerMonth', '每月最多']];
function Limits({ flow, close }) {
  const [v, set] = useState({ ...LIMITS, ...flow.limits }), est = estimate(flow), left = limitsLeft(flow);
  return html`<div class="cz-form"><p class="fs-inn">到了上限會停在那一步告訴你，不會繼續花。重試和迴圈都算在裡面。</p>${KEYS.map(([k, label]) => html`<${Field} key=${k} label=${label} hint=${yuan(v[k])}><${Input} type="number" min="0" inputmode="numeric" value=${v[k]} aria-label=${label} end="虹幣" onInput=${(x) => set({ ...v, [k]: Math.max(0, Math.round(+x || 0)) })} /></${Field}>`)}
    ${est.nodes.some((n) => n.high) && html`<section class="fs-est"><b>大概會花在</b>${est.nodes.filter((n) => n.high).map((n) => html`<p key=${n.id}><span>${n.name}</span><span>${n.low === n.high ? n.high : `${n.low}–${n.high}`}</span></p>`)}</section>`}<p class="fs-inn">今天用了 ${coinText(left.spentToday)}，這個月 ${coinText(left.spentMonth)}。</p>
    <footer class="fs-f"><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" onClick=${() => { store.update(flow.id, { limits: { ...flow.limits, ...Object.fromEntries(KEYS.map(([k]) => [k, v[k]])) } }, { label: `修改「${flow.title}」的上限` }); toast('上限改好了', { undo: true }); close(); }}>儲存上限</${Btn}></footer></div>`;
}
export const openLimits = (flow) => sheet(({ close }) => html`<${Limits} flow=${flow} close=${close} />`, { title: `${flow.title}的上限`, size: 's' });
export default function Budget() {
  const pane = usePane(), first = ymd().slice(0, 8) + '01', all = settings.get('flow.spent', {}), list = flows().map((f) => ({ f, est: estimate(f), month: spentIn({ flowId: f.id, since: first }) })).sort((a, b) => b.month - a.month || b.est.perRun[1] - a.est.perRun[1]), paid = list.filter((x) => x.month > 0 || x.est.perRun[1] > 0), free = list.length - paid.length, month = spentIn({ since: first }), days = Array.from({ length: 30 }, (_, i) => addDays(today(), i - 29)).map((date) => ({ date, value: Object.values(all[date] || {}).reduce((a, b) => a + b, 0) })), soon = paid.filter((x) => x.f.enabled).reduce((s, x) => s + x.est.perMonth, 0);
  return html`<${Page} title=${html`<${Title}>費用與預算</${Title}>`} sub="500 虹幣＝¥1。本地整理、條件判斷、算式和一般通知都不用虹幣。">
    <div class="fs-money"><div><small>這個月用了</small><b>${Math.round(month).toLocaleString('zh-TW')}<i>虹幣</i></b><span>${yuan(month)}</span></div><div><small>照現在的排程，一個月大約</small><b>${soon.toLocaleString('zh-TW')}<i>虹幣</i></b><span>${yuan(soon)}</span></div></div>
    ${month > 0 && html`<${BarChart} title="每天用掉的虹幣" data=${days} unit="虹幣" direction="vertical" valueLabels="none" height=${180} />`}
    ${!list.length ? html`<${Empty} icon="coins" title="還沒有自動化" text="建立之後，每一條會花多少都看得到。" action=${html`<${Btn} onClick=${() => pane.go('#/flow/new')}>建立自動化</${Btn}>`} />` : !paid.length ? html`<${Note} tone="ok">${list.length} 條自動化都在本機完成，不用虹幣。</${Note}>` : html`<section class="fs-costs"><h2>會用到虹幣的</h2><ul>${paid.map(({ f, est, month: m }) => { const max = f.limits?.maxCostPerMonth ?? LIMITS.maxCostPerMonth; return html`<li key=${f.id}><button type="button" onClick=${() => openLimits(f)}><${FlowIcon} flow=${f} size=${36} /><span><b>${f.title}</b><small>${triggerText(f)}・每次最多 ${coinText(est.perRun[1])}</small></span><span class="fs-costs-n"><b>${m.toLocaleString('zh-TW')}</b><small>／${max.toLocaleString('zh-TW')}</small><${Progress} value=${max ? Math.min(1, m / max) : 0} tone=${m > max * .8 ? 'bad' : undefined} label=${`${f.title}這個月用了 ${m}，上限 ${max}`} /></span><${Icon} n="caret-right" /></button></li>`; })}</ul>${free > 0 && html`<p class="fs-inn">另外 ${free} 條都在本機完成，不用虹幣。</p>`}</section>`}</${Page}>`;
}
