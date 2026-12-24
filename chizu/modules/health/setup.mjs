// 要記哪些、什麼時候提醒。提醒全部預設關。
import { html } from '../../core/lib.mjs';
import { WEEK, today } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { askPermission, permission, whyNot } from '../../core/notify.mjs';
import { Btn, Card, Chip, Field, Note, Options, Section, Seg, Select, Stepper, TimeField, Toggle } from '../../core/ui.mjs';
import { prefs, savePrefs } from './data.mjs';
import { MEASURES, TYPES } from './measures.mjs';
import { MOST, waterSlots } from './remind.mjs';
import { Frame } from './parts.mjs';

const ALL = [{ v: 'water', label: '喝水', icon: 'glass-water' }, { v: 'sleep', label: '睡眠', icon: 'moon' }, { v: 'cycle', label: '經期', icon: 'calendar-heart' }, { v: 'visits', label: '就診與用藥', icon: 'stethoscope' }, ...TYPES.map((v) => ({ v, label: MEASURES[v].name, icon: MEASURES[v].icon }))];
export default function Setup({ path }) {
  const tab = path[1] === 'remind' ? 'remind' : 'on', pane = usePane(), p = prefs();
  return html`<${Frame} title=${tab === 'on' ? '要記哪些' : '提醒'} class="hl-n2"><div class="hl-tabs"><${Seg} label="設定" value=${tab} options=${[{ v: 'on', label: '要記哪些' }, { v: 'remind', label: '提醒' }]} onChange=${(v) => pane.go(v === 'on' ? '#/health/setup' : '#/health/setup/remind', { replace: true })} /></div>${tab === 'on' ? html`<${Options} multi label="要記哪些" cols=${3} value=${p.on} options=${ALL} onChange=${(on) => savePrefs({ on: ALL.map((x) => x.v).filter((v) => on.includes(v)) })} /><p class="hl-tip hl-gap">沒選的不會出現在畫面上，以前記過的還留著。</p>` : html`<${Reminders} />`}</${Frame}>`;
}
function Reminders() {
  const r = prefs().remind, pane = usePane(), set = (k, v) => { savePrefs({ remind: { [k]: v } }); if (v.on && permission.peek() === 'default') askPermission(); }, on = r.water.on || r.bed.on || r.cycle.on || r.med.on, w = r.water, slots = waterSlots(w, r.max), sw = (k, label, hint) => html`<${Field} label=${label} hint=${hint} row><${Toggle} on=${r[k].on} label=${label} onChange=${(v) => set(k, { on: v })} /></${Field}>`, time = (k, f, label) => html`<${TimeField} value=${r[k][f]} label=${label} size="s" clear=${false} onChange=${(v) => set(k, { [f]: v })} />`;
  return html`${on && permission.value !== 'granted' && html`<${Note} tone="info" icon="bell-off" action=${permission.value === 'default' && html`<${Btn} size="s" onClick=${askPermission}>允許通知</${Btn}>`}>${whyNot() || '還沒有允許通知，芝芝開著時才看得到提醒。'}</${Note}>`}
    <${Card} class="hl-rm">${sw('water', '喝水', '一陣子沒喝才提醒，喝到目標就停')}${w.on && html`<div class="hl-sub"><${Field} label="什麼時候" row><span class="hl-ft">${time('water', 'from', '開始')}到${time('water', 'to', '結束')}</span></${Field}><${Field} label="隔多久沒喝" row><${Select} size="s" label="隔多久沒喝" value=${w.every} options=${[...new Set([30, 60, 90, 120, 180, 240, w.every])].sort((a, b) => a - b).map((v) => ({ v, label: v % 30 ? `${v} 分鐘` : v < 60 ? `${v} 分鐘` : `${v / 60} 小時` }))} onChange=${(every) => set('water', { every })} /></${Field}><${Field} label="哪幾天"><div class="hl-dow">${[1, 2, 3, 4, 5, 6, 7].map((d) => html`<${Chip} key=${d} on=${w.days.includes(d)} aria-label=${`週${WEEK[d % 7]}`} onClick=${() => set('water', { days: w.days.includes(d) ? w.days.filter((x) => x !== d) : [...w.days, d].sort() })}>${WEEK[d % 7]}</${Chip}>`)}</div></${Field}><p class="hl-tip">${w.skip === today() ? '今天先不提醒，明天照舊。' : slots.length ? `一天最多 ${slots.length} 次：${slots.join('、')}` : '這段時間太短，排不進提醒，把結束的時間往後一點。'}</p></div>`}</${Card}>
    <${Card} class="hl-rm">${sw('bed', '睡前')}${r.bed.on && html`<div class="hl-sub"><${Field} label="幾點" row>${time('bed', 'at', '幾點')}</${Field}></div>`}${sw('med', '吃藥', '照每種藥設的時間，準時提醒')}${sw('cycle', '週期', '推估的日子快到時')}${r.cycle.on && html`<div class="hl-sub"><${Field} label="提前幾天" row><${Stepper} label="提前幾天" value=${r.cycle.before} min=${0} max=${7} unit=" 天" onChange=${(before) => set('cycle', { before })} /></${Field}></div>`}</${Card}>
    <${Section} title="不要吵到你"><${Card} class="hl-rm"><${Field} label="安靜時段" hint="吃藥和睡前是你自己訂的時間，不受影響" row><span class="hl-ft">${time('quiet', 'from', '開始')}到${time('quiet', 'to', '結束')}</span></${Field}><${Field} label="一天最多" hint="不算吃藥" row><${Stepper} label="一天最多幾次" value=${r.max} min=${1} max=${MOST} unit=" 次" onChange=${(max) => savePrefs({ remind: { max } })} /></${Field}></${Card}></${Section}><p class="hl-tip">鎖定畫面上不會寫藥名、週期和診所。</p>${prefs().on.includes('visits') && html`<p class="hl-tip">回診的提醒在<button type="button" class="hl-lk" onClick=${() => pane.go('#/calendar')}>日程</button>裡，和其他行程一樣。</p>`}`;
}
