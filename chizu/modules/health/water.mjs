// 喝水：今天的一排杯子。一杯一格、下面寫幾點喝的；杯子大小看容量。
import { html, useState } from '../../core/lib.mjs';
import { fmtShort, hm, timeOf, today } from '../../core/time.mjs';
import { Btn, Card, Field, Icon, IconBtn, Input, Options, Slider, TimeField, Toggle, cx, menu, prompt, sheet, toast } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { atISO } from '../../core/time.mjs';
import { addWater, drank, drop, lastWater, onDay, prefs, savePrefs } from './data.mjs';
import { attempt, say } from './parts.mjs';

const SHAPE = {
  cup: ['M7 16h14l-1.2 15.4a2.4 2.4 0 0 1-2.4 2.2h-6.8a2.4 2.4 0 0 1-2.4-2.2L7 16Z', 'M8.8 21.5h10.4l-.8 9.1a1.3 1.3 0 0 1-1.3 1.2h-6.2a1.3 1.3 0 0 1-1.3-1.2l-.8-9.1Z'],
  glass: ['M5 6h18l-1.9 25.3a2.5 2.5 0 0 1-2.5 2.3H9.4a2.5 2.5 0 0 1-2.5-2.3L5 6Z', 'M7.3 13.5h13.4l-1.3 16.9a1.5 1.5 0 0 1-1.5 1.4h-7.8a1.5 1.5 0 0 1-1.5-1.4l-1.3-16.9Z'],
  bottle: ['M11 2.5h6v4.2c2.6 1.2 4 3.3 4 6v17.9a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3V12.7c0-2.7 1.4-4.8 4-6V2.5Z', 'M8.8 15h10.4v15.3a1.5 1.5 0 0 1-1.5 1.5h-7.4a1.5 1.5 0 0 1-1.5-1.5V15Z']
};
export const Glass = ({ ml, empty, fresh }) => { const [out, water] = SHAPE[ml <= 160 ? 'cup' : ml <= 400 ? 'glass' : 'bottle']; return html`<svg class=${cx('hl-g', empty && 'is-empty', fresh && 'is-fresh')} viewBox="0 0 28 36" aria-hidden="true">${!empty && html`<path class="w" d=${water} />`}<path class="o" d=${out} />${empty === 'next' && html`<path class="p" d="M14 16.5v8M10 20.5h8" />`}</svg>`; };
const num = (n) => n.toLocaleString('en-US');

// 一天的杯子。目標還差幾杯就擺幾個空杯，碰空杯也是記一杯
export function Glasses({ date, onLog, fresh }) {
  const p = prefs(), list = onDay('water', date), total = drank(date), left = p.goal ? Math.ceil(Math.max(0, p.goal - total) / p.cup) : 0, room = onLog ? Math.min(Math.max(left, list.length % 8 ? 1 : 0, list.length ? 0 : 6), Math.max(1, 16 - list.length)) : 0, n = list.length + room;
  const more = (e, o) => menu(e.currentTarget, [{ label: '改時間或容量', icon: 'pencil', run: () => openWater({ rec: o }) }, { label: '拿掉這一杯', icon: 'trash-2', danger: true, run: () => attempt(() => drop(o.id, '拿掉一杯'), `拿掉了 ${o.value} ml`) }], { title: `${timeOf(o.at)}　${num(o.value)} ml` });
  return html`<div class="hl-gs" style=${{ '--n': n <= 8 ? Math.max(6, n) : 8 }}>${list.map((o) => html`<button type="button" key=${o.id} aria-label=${`${timeOf(o.at)} 喝了 ${o.value} ml，改或拿掉`} onClick=${(e) => more(e, o)}><${Glass} ml=${o.value} fresh=${o.id === fresh} /><small>${timeOf(o.at)}</small></button>`)}${Array.from({ length: room }, (_, i) => html`<button type="button" key=${'e' + i} class="is-e" tabindex=${i ? -1 : 0} aria-label=${`再記一杯 ${p.cup} ml`} aria-hidden=${i ? 'true' : undefined} onClick=${onLog}><${Glass} ml=${p.cup} empty=${i ? true : 'next'} /><small> </small></button>`)}</div>`;
}
async function otherAmount(log) { const v = await prompt({ title: '這次喝多少？', placeholder: '例如 180', type: 'number', ok: '記下', validate: (x) => (+x >= 10 && +x <= 5000 ? '' : '填 10 到 5,000 ml 之間') }); if (v) log(+v); }
async function newCup() { const v = await prompt({ title: '常用的杯子裝多少？', text: '單位是 ml，加進去之後就能直接選。', placeholder: '例如 420', type: 'number', ok: '加進去', validate: (x) => (+x >= 10 && +x <= 5000 ? '' : '填 10 到 5,000 ml 之間') }); if (v) savePrefs((p) => ({ cup: +v, cups: [...new Set([...p.cups, +v])].sort((a, b) => a - b) })); }
export function CupPick({ log }) {
  const p = prefs(); return html`<${Btn} class="hl-cup" iconEnd="caret-down" aria-label=${`杯子 ${p.cup} ml，換一個`} onClick=${(e) => menu(e.currentTarget, [...p.cups.map((v) => ({ label: `${num(v)} ml`, checked: v === p.cup, run: () => savePrefs({ cup: v }) })), '-', { label: '只有這次不一樣…', icon: 'droplet', run: () => otherAmount(log) }, { label: '加一種杯子…', icon: 'plus', run: newCup }], { title: '用哪個杯子' })}>${num(p.cup)} ml</${Btn}>`;
}
// 首頁那一張
export function WaterCard({ onMore }) {
  const p = prefs(), date = today(), total = drank(date), last = lastWater(date), [fresh, setFresh] = useState(null);
  const log = (ml) => { const o = attempt(() => addWater({ ml: typeof ml === 'number' ? ml : p.cup })); if (o) setFresh(o.id); }, back = () => attempt(() => drop(last.id, '退一杯'), `退掉 ${timeOf(last.at)} 的 ${num(last.value)} ml`, { icon: 'undo-2' });
  return html`<${Card} class="hl-card hl-water" aria-label="今天的水"><header><h2>今天的水</h2><button type="button" class="hl-more" onClick=${onMore}>最近<${Icon} n="chevron-right" /></button></header>
    <div class="hl-top"><p class="hl-big" aria-live="polite"><b>${num(total)}</b> ml</p><button type="button" class="hl-goal" onClick=${openGoal}>${!p.goal ? '訂個目標' : total >= p.goal ? `喝到 ${num(p.goal)} ml 了` : `目標 ${num(p.goal)} ml`}</button></div>
    <${Glasses} date=${date} onLog=${() => log()} fresh=${fresh} />
    <div class="hl-act"><${Btn} kind="primary" icon="plus" class="hl-drink" onClick=${() => log()}>喝了一杯</${Btn}><${CupPick} log=${log} /><${IconBtn} n="undo-2" label="退一杯" kind="soft" disabled=${!last} onClick=${back} /></div></${Card}>`;
}
export function openGoal() {
  return sheet(({ close }) => html`<${GoalForm} close=${close} />`, { title: '一天的目標', size: 's' });
}
function GoalForm({ close }) {
  const p = prefs(), [on, setOn] = useState(!!p.goal), [v, set] = useState(p.goal || 2000), cups = Math.ceil(v / p.cup);
  return html`<div class="cz-form"><${Field} label="訂目標" row><${Toggle} on=${on} label="訂目標" onChange=${setOn} /></${Field}>${on && html`<div class="hl-mid"><p class="hl-big"><b>${num(v)}</b> ml</p><small>大約 ${cups} 杯</small></div><${Slider} label="一天的目標" min=${800} max=${4000} step=${100} value=${v} onChange=${set} />`}<p class="hl-tip">每個人需要的不一樣，天氣熱、運動會多一點。有腎臟或心臟的狀況，照醫生說的量。</p><${Btn} kind="primary" block onClick=${() => { savePrefs({ goal: on ? v : 0 }); close(); }}>儲存</${Btn}></div>`;
}
// 記一次或改一次。?log=water 打開的也是這個
export function openWater({ rec, date = rec?.date || today() } = {}) { return sheet(({ close }) => html`<${WaterForm} rec=${rec} date=${date} close=${close} />`, { title: rec ? '改這一杯' : '喝了多少', size: 's' }); }
function WaterForm({ rec, date, close }) {
  const p = prefs(), cups = [...new Set([...p.cups, ...(rec ? [rec.value] : [])])].sort((a, b) => a - b), [ml, setMl] = useState(rec?.value || p.cup), [own, setOwn] = useState(''), [time, setTime] = useState(rec ? timeOf(rec.at) : null), v = +own || ml, isToday = date === today();
  const save = () => { try { if (isToday && time && time > hm()) throw new Error('這個時間還沒到'); if (rec) { if (!(v >= 10 && v <= 5000)) throw new Error('一次的量要在 10 到 5,000 ml 之間'); store.update(rec.id, { value: Math.round(v), at: atISO(date, time) }, { label: '改這一杯' }); } else addWater({ ml: v, date, time: time || undefined }); close(true); toast(rec ? '改好了' : `記下 ${num(Math.round(v))} ml`, { undo: true, icon: 'glass-water' }); } catch (e) { say(e); } };
  return html`<div class="cz-form"><${Options} label="容量" cols=${Math.min(4, cups.length)} value=${own ? null : ml} options=${cups.map((c) => ({ v: c, label: `${num(c)}`, node: html`<${Glass} ml=${c} />` }))} onChange=${(c) => { setMl(c); setOwn(''); }} />
    <div class="cz-form-2"><${Field} label="其他容量（ml）"><${Input} type="number" inputmode="numeric" value=${own} placeholder="例如 180" onInput=${setOwn} onEnter=${save} /></${Field}><${Field} label=${isToday ? '時間' : fmtShort(date) + ' 幾點'}><${TimeField} value=${time} placeholder=${isToday ? '現在' : '中午'} clear=${!rec} onChange=${setTime} /></${Field}></div>
    <${Btn} kind="primary" block onClick=${save}>${rec ? '儲存' : `記下 ${num(Math.round(v) || 0)} ml`}</${Btn}></div>`;
}
