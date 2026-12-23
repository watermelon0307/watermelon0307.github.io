// 新增、修改習慣的表單。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { WEEK, today } from '../../core/time.mjs';
import { sheet, Field, Input, Options, Chip, Stepper, Toggle, TimeField, ColorDots, DOTS, Btn, Icon, IconBtn, toast, cx, loadCSS } from '../../core/ui.mjs';
import { measureOf, targetOf, unitOf } from './logic.mjs';
import { ARTS, artFor } from './art.mjs';
import { ArtView } from './island.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const HOW = [{ v: 'check', label: '有做就好', icon: 'check-circle' }, { v: 'count', label: '記數量', icon: 'hash' }, { v: 'time', label: '記時間', icon: 'timer' }, { v: 'avoid', label: '想少做', icon: 'trending-down' }];
const OFTEN = [['daily', '每天'], ['weekdays', '固定星期幾'], ['weekly', '每週幾次'], ['every', '每隔幾天'], ['monthly', '每月幾次']], CAP = [['daily', '每天'], ['weekly', '每週'], ['monthly', '每月']];
export const openForm = (h, start) => sheet(({ close }) => html`<${Form} h=${h} start=${start} close=${close} />`, { title: h ? '修改習慣' : '新的習慣', cls: 'hab-sheet' }).done;
const nextColor = () => { const used = store.all('habit').map((x) => x.color); return DOTS.map(([c]) => c).find((c) => !used.includes(c)) || DOTS[used.length % DOTS.length][0]; };

// 表單的樣子 ↔ 存起來的樣子
export function draftOf(h, start = {}) { const s = h?.schedule || start.schedule || { type: 'daily' }; return { title: h?.title || start.title || '', how: h ? (h.avoid ? 'avoid' : measureOf(h)) : start.how || 'check', target: h ? targetOf(h) : start.target || 1, unit: h ? (h.unit || '次') : start.unit || '次', type: s.type || 'daily', days: s.days || [1, 2, 3, 4, 5], times: s.times || 3, interval: s.interval || 3, from: s.from || today(), art: h?.art || start.art || '', color: h?.color || start.color || nextColor(), cue: h?.cue || '', reminders: h?.reminders || [] }; }
export function dataOf(d) {
  const avoid = d.how === 'avoid', type = avoid && !['weekly', 'monthly'].includes(d.type) ? 'daily' : d.type, schedule = type === 'weekdays' ? (d.days.length === 7 ? { type: 'daily' } : { type, days: d.days }) : type === 'weekly' || type === 'monthly' ? { type, times: d.times } : type === 'every' ? { type, interval: d.interval, from: d.from } : { type: 'daily' };
  return { title: d.title.trim(), measure: avoid ? 'count' : d.how, avoid, target: d.how === 'check' ? 1 : Math.max(avoid ? 0 : 1, d.target), unit: d.how === 'time' ? '分鐘' : d.how === 'check' ? '次' : d.unit.trim() || '次', schedule, art: d.art || artFor(d.title, store.all('habit').map((x) => x.art).filter(Boolean)), color: d.color, cue: d.cue.trim(), reminders: avoid ? [] : d.reminders };
}
export function createHabit(data, opts) { const l = store.all('habit'); return store.create('habit', { icon: 'plant', logs: {}, order: l.length ? Math.max(...l.map((x) => x.order || 0)) + 1 : 1, ...data }, { label: '新增習慣', ...opts }); }

function Form({ h, start, close }) {
  const [d, setD] = useState(() => draftOf(h, start)), [bad, setBad] = useState(''), up = (p) => setD((x) => ({ ...x, ...p })), avoid = d.how === 'avoid', art = d.art || artFor(d.title);
  const how = (v) => up({ how: v, ...(v === 'count' && d.target < 2 ? { target: 8, unit: d.unit === '分鐘' || d.unit === '次' ? '杯' : d.unit } : v === 'time' ? { target: d.unit === '分鐘' ? d.target : 20 } : v === 'avoid' ? { target: d.how === 'avoid' ? d.target : 2, unit: d.unit === '分鐘' ? '次' : d.unit, type: ['weekly', 'monthly'].includes(d.type) ? d.type : 'weekly' } : {}) });
  const save = () => { if (!d.title.trim()) return setBad('寫個名字，島上才知道是什麼'); if (d.type === 'weekdays' && !avoid && !d.days.length) return setBad('至少選一天'); const data = dataOf(d); if (h) { store.update(h.id, data, { label: '修改習慣' }); toast('改好了', { undo: true }); } else { createHabit(data); toast(`「${data.title}」放到島上了`, { undo: true }); go('#/habits'); } close(true); };
  return html`<div class="hab-form"><${Field} label="想養成什麼" error=${bad && !d.title.trim() ? bad : ''}><${Input} auto=${!h} value=${d.title} onInput=${(title) => up({ title })} onEnter=${save} maxlength=${40} placeholder="例如：睡前伸展" aria-label="想養成什麼" /></${Field}>
    <${Field} label="怎麼記"><${Options} label="怎麼記" cols=${4} value=${d.how} options=${HOW} onChange=${how} /></${Field}>
    ${d.how !== 'check' && html`<${Field} label=${avoid ? '最多' : d.how === 'time' ? '一次做多久' : '一天要多少'}><div class="hab-num"><${Stepper} label="數量" value=${d.target} min=${avoid ? 0 : 1} max=${9999} step=${d.how === 'time' ? 5 : d.target >= 200 ? 50 : d.target >= 50 ? 10 : 1} onChange=${(target) => up({ target })} />${d.how === 'time' ? html`<span>分鐘</span>` : html`<${Input} value=${d.unit} onInput=${(unit) => up({ unit })} maxlength=${6} aria-label="單位" placeholder="單位" />`}</div></${Field}>`}
    <${Field} label=${avoid ? '多久算一次' : '多久一次'} error=${bad && d.title.trim() ? bad : ''}><div class="cz-chips">${(avoid ? CAP : OFTEN).map(([v, l]) => html`<${Chip} key=${v} on=${d.type === v} onClick=${() => up({ type: v })}>${l}</${Chip}>`)}</div>
      ${!avoid && d.type === 'weekdays' && html`<div class="hab-days" role="group" aria-label="星期幾">${[1, 2, 3, 4, 5, 6, 7].map((n) => html`<button type="button" key=${n} aria-pressed=${d.days.includes(n)} class=${d.days.includes(n) ? 'is-on' : ''} onClick=${() => up({ days: d.days.includes(n) ? d.days.filter((x) => x !== n) : [...d.days, n].sort() })}>${WEEK[n % 7]}</button>`)}</div>`}
      ${!avoid && (d.type === 'weekly' || d.type === 'monthly') && html`<div class="hab-num"><${Stepper} label="幾次" unit="次" value=${d.times} min=${1} max=${d.type === 'weekly' ? 6 : 20} onChange=${(times) => up({ times })} /><span>哪一天都可以</span></div>`}
      ${!avoid && d.type === 'every' && html`<div class="hab-num"><${Stepper} label="隔幾天" unit="天" value=${d.interval} min=${2} max=${60} onChange=${(interval) => up({ interval })} /><span>從上次做完開始算</span></div>`}</${Field}>
    <${Field} label="放在島上的樣子"><div class="hab-arts" role="radiogroup" aria-label="放在島上的樣子">${ARTS.map((a) => html`<button type="button" role="radio" key=${a.id} title=${`${a.name}：${a.say}`} aria-label=${a.name} aria-checked=${art === a.id} class=${art === a.id ? 'is-on' : ''} onClick=${() => up({ art: a.id })}><${ArtView} id=${a.id} h=${{ color: d.color }} lv=${3} size=${60} /></button>`)}</div><${ColorDots} value=${d.color} onChange=${(color) => up({ color: color || DOTS[0][0] })} /></${Field}>
    ${!avoid && html`<${Field} label="提醒" row hint=${d.reminders.length ? '做了就不會響' : ''}><div class="hab-rem">${d.reminders.map((r, i) => html`<${TimeField} key=${i} size="s" value=${r.time} label="提醒時間" onChange=${(time) => up({ reminders: time ? d.reminders.map((x, k) => (k === i ? { time } : x)) : d.reminders.filter((_, k) => k !== i) })} />`)}${d.reminders.length > 0 && d.reminders.length < 4 && html`<${IconBtn} n="plus" size="s" label="再加一個時間" onClick=${() => up({ reminders: [...d.reminders, { time: '20:00' }] })} />`}<${Toggle} label="提醒" on=${d.reminders.length > 0} onChange=${(on) => up({ reminders: on ? [{ time: '20:00' }] : [] })} /></div></${Field}>
    <${Field} label="接在什麼之後做"><${Input} value=${d.cue} onInput=${(cue) => up({ cue })} maxlength=${60} placeholder="例如：刷完牙之後。可以不寫" aria-label="接在什麼之後做" /></${Field}>`}
    <div class="hab-save"><${Btn} kind="primary" size="l" block onClick=${save}>${h ? '存好' : '放到島上'}</${Btn}></div></div>`;
}
