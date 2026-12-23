// 「看懂」：有多少、缺多少，然後一欄一列說清楚。點一欄看細節，要整理也從那裡開始。
import { html } from '../../core/lib.mjs';
import { popover, Btn, IconBtn, menu, toast, cx } from '../../core/ui.mjs';
import { show, TYPES } from './engine/frame.mjs';
import { TypeIcon, Spread, gist, num, pct, seen } from './parts.mjs';
import { openStep } from './form.mjs';

export function Overview({ lab }) {
  const { profile: p, before } = lab.out.value, cells = p.n * p.cols.length;
  return html`<div class="dl-nums"><div><b>${num(p.n)}</b><span>列${before !== p.n ? `（原本 ${num(before)}）` : ''}</span></div><div><b>${p.cols.length}</b><span>欄</span></div><div><b>${num(p.miss)}</b><span>空白格${p.miss ? `・${pct(p.miss, cells)}` : ''}</span></div><div><b>${num(p.dup)}</b><span>重複的列</span></div></div>
    <ul class="dl-cols">${p.cols.map((c) => html`<li key=${c.name}><button type="button" onClick=${(e) => openColumn(lab, c.name, e.currentTarget)}>
      <span class="dl-col-n"><${TypeIcon} type=${c.type} /><b title=${c.name}>${c.name}</b></span><${Spread} c=${c} /><span class="dl-col-g">${gist(c)}</span>
      <span class=${cx('dl-col-m', c.miss > 0 && 'is-on')}>${c.miss ? `${num(c.miss)} 格空白` : ''}</span></button></li>`)}</ul>`;
}

const FACTS = { number: [['最小', 'min'], ['最大', 'max'], ['平均', 'mean'], ['中位數', 'median'], ['總和', 'sum'], ['標準差', 'sd']], date: [['最早', 'min'], ['最晚', 'max']] };
/** 這一欄可以做什麼。常用的在前面，其餘放「更多」 */
export function columnSteps(lab, c) {
  const open = (step) => () => openStep(lab, step), text = c.type === 'text', add = (step) => () => { lab.add(step); if (!lab.shown) toast('加進整理步驟了', { undo: true }); };
  return [
    { label: '改種類', icon: 'arrow-left-right', run: open({ op: 'type', col: c.name, to: c.mostly?.type || (text ? 'number' : 'text') }) }, { label: '改欄名', icon: 'pencil', run: open({ op: 'rename', col: c.name }) }, c.miss > 0 && { label: '補空白', icon: 'paint-bucket', run: open({ op: 'fill', col: c.name, how: c.type === 'number' ? 'median' : 'mode' }) },
    text && !c.unique && { label: '統一寫法', icon: 'spell-check-2', run: open({ op: 'unify', col: c.name }) }, text && { label: '拆成幾欄', icon: 'columns-2', run: open({ op: 'split', col: c.name, by: c.split?.by || '' }) }, c.type === 'date' && { label: '日期格式', icon: 'calendar', run: open({ op: 'date', col: c.name, as: 'month' }) }, c.out && { label: '處理離群值', icon: 'chart-scatter', run: open({ op: 'outlier', col: c.name, how: 'drop' }) }, '-',
    { label: '只留符合的列', icon: 'filter', run: open({ op: 'filter', where: [{ col: c.name, is: c.type === 'number' ? '>=' : 'is', value: '' }] }) }, { label: '由大到小排', icon: 'arrow-down-wide-narrow', run: add({ op: 'sort', by: [{ col: c.name, desc: true }] }) }, { label: '由小到大排', icon: 'arrow-up-narrow-wide', run: add({ op: 'sort', by: [{ col: c.name }] }) }, '-', { label: '刪掉這一欄', icon: 'trash-2', danger: true, run: add({ op: 'drop', cols: [c.name] }) }
  ];
}
function Detail({ lab, name, close }) {
  const c = lab.out.value?.profile.cols.find((x) => x.name === name); if (!c) return null; const acts = columnSteps(lab, c).filter((x) => x && x !== '-').slice(0, 3), max = c.top[0]?.n || 1, list = c.type === 'text' || c.type === 'bool';
  const go = (a) => () => { close(); a.run(); };
  return html`<div class="dl-det"><header><${TypeIcon} type=${c.type} size=${18} /><h3>${c.name}</h3><small>${TYPES[c.type]}</small></header>
    ${c.hist?.length > 1 && html`<div><${Spread} c=${c} tall /><div class="dl-ends"><span>${show(c.hist[0].from, c)}</span>${c.out && html`<span>另外 ${num(c.out.n)} 個離太遠，沒有畫</span>`}<span>${show(c.hist.at(-1).to, c)}</span></div></div>`}
    <dl>${(FACTS[c.type] || []).filter(([, k]) => c[k] !== undefined && c[k] !== null).map(([label, k]) => html`<div key=${k}><dt>${label}</dt><dd>${show(c[k], { ...c, name: '' })}</dd></div>`)}<div><dt>有幾種</dt><dd>${num(c.distinct)}</dd></div><div><dt>空白</dt><dd>${c.miss ? `${num(c.miss)}（${pct(c.miss, c.miss + c.have)}）` : '沒有'}</dd></div></dl>
    ${list && !c.unique && html`<ul class="dl-top">${c.top.map((x) => html`<li key=${String(x.v)}><span title=${show(x.v, c)}>${seen(show(x.v, c))}</span><i style=${{ '--w': `${(x.n / max) * 100}%` }} /><small>${pct(x.n, c.have)}</small></li>`)}</ul>`}
    <footer>${acts.map((a) => html`<${Btn} key=${a.label} size="s" icon=${a.icon} onClick=${go(a)}>${a.label}</${Btn}>`)}<${IconBtn} n="ellipsis" size="s" label="更多整理方法" onClick=${(e) => { const el = e.currentTarget; menu(el, columnSteps(lab, c).map((x) => (x && x !== '-' ? { ...x, run: go(x) } : x))); }} /></footer></div>`;
}
export const openColumn = (lab, name, el) => popover(el, ({ close }) => html`<${Detail} lab=${lab} name=${name} close=${close} />`, { width: 340, cls: 'dl-pop' });
