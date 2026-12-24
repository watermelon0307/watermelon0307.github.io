// 新增和修改習慣。先寫想做什麼就好，頻率、份量、提醒都有預設，打在同一句裡也看得懂。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { WEEK } from '../../core/time.mjs';
import { sheet, Btn, Icon, Input, Seg, Stepper, TimeField, IconField, ColorField, Field, isPhone } from '../../core/ui.mjs';
import { createHabit, readHabit, guessIcon, IDEAS, PALETTE, alive, amountOf, whenOf } from './data.mjs';

export const openNew = (first = {}) => sheet(({ close }) => html`<${Form} close=${close} first=${first} />`, { title: '新的習慣', size: 'm', center: true }).done;
export const openEdit = (id) => sheet(({ close }) => html`<${Form} close=${close} id=${id} />`, { title: '改這個習慣', size: 'm', center: true }).done;
const FREQ = [{ v: 'daily', label: '每天' }, { v: 'weekdays', label: '挑幾天' }, { v: 'weekly', label: '一週幾次' }];

function Form({ id, first, close }) {
  const h = id && store.peek(id), r = useRef(), [raw, setV] = useState(() => (h ? { title: h.title, icon: h.icon, color: h.color, target: h.target || 1, unit: h.unit || '次', schedule: h.schedule || { type: 'daily' }, reminders: h.reminders || [], cue: h.cue || '' } : { title: '', icon: null, color: PALETTE[alive().length % PALETTE.length], target: 1, unit: '次', schedule: { type: 'daily' }, reminders: [], cue: '', ...first }));
  const mine = useRef(new Set()), read = !h && readHabit(raw.title), more = read && (read.schedule || read.target || read.reminders) && read.title ? read : null, v = { ...raw };
  // 句子裡讀到的先填進下面的欄位；自己動過的欄位就不再跟著句子變
  if (more) for (const k of ['schedule', 'target', 'unit', 'reminders']) if (more[k] && !mine.current.has(k)) v[k] = more[k];
  const up = (p) => { for (const k in p) mine.current.add(k); setV((x) => ({ ...x, ...p })); }, s = v.schedule, type = s.type || 'daily';
  useEffect(() => { if (h) return; const t = setTimeout(() => r.current?.focus(), isPhone.peek() ? 260 : 60); return () => clearTimeout(t); }, []);
  const save = () => { const title = (more?.title || v.title).trim(); if (!title) { r.current?.focus(); return; } const x = { ...v, title, unit: v.unit.trim() || '次', cue: v.cue.trim(), reminders: [...new Set(v.reminders)].filter(Boolean).sort() }; if (type === 'weekdays' && !s.days?.length) x.schedule = { type: 'daily' }; if (h) store.update(id, x, { label: `改「${titleOf(h)}」` }); close(h ? store.peek(id) : createHabit(x)); };
  const day = (d) => { const l = new Set(s.days || []); if (l.has(d)) l.delete(d); else l.add(d); up({ schedule: { type: 'weekdays', days: [...l].sort() } }); };
  return html`<div class="hi-form">
    <div class="hi-form-t"><${IconField} value=${v.icon || guessIcon(v.title)} color=${v.color} size=${44} onChange=${(icon) => up({ icon })} /><${Input} inputRef=${r} value=${v.title} onInput=${(title) => up({ title })} placeholder="例如：每天看書 10 頁" aria-label="想養成什麼" onEnter=${save} /><${ColorField} value=${v.color} onChange=${(color) => up({ color })} label="小島的顏色" /></div>
    ${more ? html`<p class="hi-read"><${Icon} n="sparkle" />會記成「${more.title}」，${[whenOf(v), amountOf(v), v.reminders.length && v.reminders.join('、') + ' 提醒'].filter(Boolean).join('、')}</p>` : !h && !v.title && html`<div class="cz-chips">${IDEAS.map((x) => html`<button type="button" class="cz-chip" key=${x.title} onClick=${() => setV((o) => ({ ...o, target: 1, unit: '次', schedule: { type: 'daily' }, ...x }))}>${x.title}</button>`)}</div>`}
    <${Field} label="多久做一次"><${Seg} block value=${type} options=${FREQ} label="多久做一次" onChange=${(t) => up({ schedule: t === 'weekly' ? { type: t, times: s.times || 3 } : t === 'weekdays' ? { type: t, days: s.days || [1, 2, 3, 4, 5] } : { type: t } })} />
      ${type === 'weekdays' && html`<div class="cz-wd">${[1, 2, 3, 4, 5, 6, 7].map((d) => html`<button type="button" key=${d} class=${s.days?.includes(d) ? 'is-on' : ''} aria-pressed=${!!s.days?.includes(d)} aria-label=${'星期' + WEEK[d % 7]} onClick=${() => day(d)}>${WEEK[d % 7]}</button>`)}</div>`}
      ${type === 'weekly' && html`<div class="hi-form-r"><span>哪幾天都可以，湊滿就好</span><${Stepper} value=${s.times || 3} min=${1} max=${7} unit="次" label="一週幾次" onChange=${(times) => up({ schedule: { type, times } })} /></div>`}</${Field}>
    <div class="hi-form-r"><span>一天要多少</span><${Stepper} value=${v.target} min=${1} max=${999} label="一天要多少" onChange=${(target) => up({ target })} /><span class="hi-unit"><${Input} value=${v.unit} onInput=${(unit) => up({ unit })} aria-label="單位" /></span></div>
    <div class="hi-form-r"><span>提醒</span><div class="hi-times">${v.reminders.map((t, i) => html`<${TimeField} key=${i} size="s" value=${t} label="提醒時間" onChange=${(x) => up({ reminders: x ? v.reminders.map((y, k) => (k === i ? x : y)) : v.reminders.filter((_, k) => k !== i) })} />`)}${v.reminders.length < 4 && html`<${Btn} size="s" kind="plain" icon="plus" onClick=${() => up({ reminders: [...v.reminders, ['21:00', '08:00', '12:30', '18:00'].find((t) => !v.reminders.includes(t))] })}>加時間</${Btn}>`}</div></div>
    <${Field} label="接在什麼後面做" hint="接在每天都會做的事後面，比較不會忘。"><${Input} value=${v.cue} onInput=${(cue) => up({ cue })} placeholder="例如：刷完牙" aria-label="接在什麼後面做" /></${Field}>
    <footer class="hi-foot"><${Btn} kind="primary" disabled=${!v.title.trim()} onClick=${save}>${h ? '改好了' : '開始養成'}</${Btn}></footer></div>`;
}
