// 新增和修改習慣。先寫想做什麼就好，頻率、份量、提醒都有預設，打在同一句裡也看得懂；其他的收在「更多」。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { WEEK, today } from '../../core/time.mjs';
import { sheet, toast, menu, Btn, Icon, Input, Seg, Select, Stepper, Toggle, TimeField, IconField, ColorField, Field, isPhone, cx } from '../../core/ui.mjs';
import { createHabit, readHabit, guessIcon, IDEAS, PALETTE, alive, amountOf, whenOf, plantOf } from './data.mjs';
import { ISLES, guessIsle } from './world.mjs';
import { PLANTS } from '../../pixel/deco.mjs';
import { MiniPic, PlantPic } from './scene.mjs';
import { LINKS, linksOn, sync } from './link-options.mjs';

export const openNew = (first = {}) => sheet(({ close }) => html`<${Form} close=${close} first=${first} />`, { title: '新的習慣', size: 'm', center: true }).done;
export const openEdit = (id) => sheet(({ close }) => html`<${Form} close=${close} id=${id} />`, { title: '改這個習慣', size: 'm', center: true }).done;
export async function create(first) { const h = await openNew(first); if (h) toast(`種下「${titleOf(h)}」，還多了一顆種子`, { undo: true, icon: 'sprout' }); return h; }
const FREQ = [{ v: 'daily', label: '每天' }, { v: 'weekdays', label: '挑幾天' }, { v: 'weekly', label: '一週幾次' }, { v: 'every', label: '隔幾天' }], HOW = [{ v: 'once', label: '做了就好' }, { v: 'count', label: '次數' }, { v: 'timer', label: '計時' }, { v: 'value', label: '數值' }], PLAN = [0, 7, 21, 30];
const BASE = { target: 1, unit: '次', schedule: { type: 'daily' }, reminders: [], cue: '', how: '', isle: '', plant: '', plan: null, after: '', tiny: '', quit: false, link: '' };

function Form({ id, first, close }) {
  const h = id && store.peek(id), r = useRef(), { open, ...given } = first || {}, [raw, setV] = useState(() => (h ? { ...BASE, ...Object.fromEntries([...Object.keys(BASE), 'title', 'icon', 'color'].filter((k) => h[k] != null).map((k) => [k, h[k]])) } : { title: '', icon: null, color: PALETTE[alive().length % PALETTE.length], ...BASE, ...given }));
  const mine = useRef(new Set()), read = !h && readHabit(raw.title), more = read && (read.schedule || read.target || read.reminders) && read.title ? read : null, v = { ...raw };
  // 句子裡讀到的先填進下面的欄位；自己動過的欄位就不再跟著句子變
  if (more) for (const k of ['schedule', 'target', 'unit', 'reminders', 'how']) if (more[k] && !mine.current.has(k)) v[k] = more[k];
  const up = (p) => { for (const k in p) mine.current.add(k); setV((x) => ({ ...x, ...p })); }, s = v.schedule, type = s.type || 'daily', how = v.how || (v.target > 1 ? 'count' : 'once'), title = more?.title || v.title, isle = v.isle || guessIsle(title), link = LINKS[v.link], [all, setAll] = useState(!!open || !!(h && (h.after || h.cue || h.tiny || h.plan || h.quit || h.link)));
  useEffect(() => { if (h) return; const t = setTimeout(() => r.current?.focus(), isPhone.peek() ? 260 : 60); return () => clearTimeout(t); }, []);
  const save = () => {
    const name = title.trim(); if (!name) { r.current?.focus(); return; } const x = { ...v, title: name, how, unit: v.unit.trim() || '次', target: how === 'once' ? 1 : v.target, cue: v.cue.trim(), tiny: v.tiny.trim(), reminders: [...new Set(v.reminders)].filter(Boolean).sort(), isle: v.isle || (h ? '' : isle) };
    if (type === 'weekdays' && !s.days?.length) x.schedule = { type: 'daily' }; if (x.after === id) x.after = ''; if (h) store.update(id, x, { label: `改「${titleOf(h)}」` }); const o = h ? store.peek(id) : createHabit(x); if (x.link) sync([today()]).catch(() => toast('已儲存習慣，進度暫時無法更新，請稍後再試')); close(o);
  };
  const day = (d) => { const l = new Set(s.days || []); if (l.has(d)) l.delete(d); else l.add(d); up({ schedule: { type: 'weekdays', days: [...l].sort() } }); };
  const setHow = (w) => up({ how: w, ...(w === 'once' ? { target: 1 } : w === 'timer' ? { target: v.unit === '分鐘' ? v.target : 15, unit: '分鐘' } : w === 'value' ? { target: how === 'value' ? v.target : 1, unit: v.unit === '次' ? '' : v.unit } : { target: Math.max(2, v.target > 200 ? 2 : v.target), unit: v.unit === '分鐘' || !v.unit ? '次' : v.unit }) });
  const setLink = (l) => { const x = LINKS[l]; up(x ? { link: l, how: x.target === 1 ? 'once' : 'value', target: x.target, unit: x.unit } : { link: '' }); }, others = alive().filter((x) => x.id !== id);
  return html`<div class="hi-form">
    <div class="hi-form-t"><${IconField} value=${v.icon || guessIcon(v.title)} color=${v.color} size=${44} onChange=${(icon) => up({ icon })} /><${Input} inputRef=${r} value=${v.title} onInput=${(t) => up({ title: t })} placeholder=${v.quit ? '例如：睡前不滑手機' : '例如：每天看書 10 頁'} aria-label="想養成什麼" onEnter=${save} /><${ColorField} value=${v.color} onChange=${(color) => up({ color })} label="植物的顏色" /></div>
    ${more ? html`<p class="hi-read"><${Icon} n="sparkle" />會記成「${more.title}」，${[whenOf(v), amountOf(v), v.reminders.length && v.reminders.join('、') + ' 提醒'].filter(Boolean).join('、')}</p>` : !h && !v.title && !v.quit && html`<div class="cz-chips">${IDEAS.map((x) => html`<button type="button" class="cz-chip" key=${x.title} onClick=${() => setV((o) => ({ ...o, target: 1, unit: '次', how: '', ...(type === 'daily' && { schedule: { type: 'daily' } }), ...x }))}>${x.title}</button>`)}</div>`}
    <${Field} label="多久做一次"><${Seg} block value=${type} options=${FREQ} label="多久做一次" onChange=${(t) => up({ schedule: t === 'weekly' ? { type: t, times: s.times || 3 } : t === 'weekdays' ? { type: t, days: s.days || [1, 2, 3, 4, 5] } : t === 'every' ? { type: t, n: s.n || 3 } : { type: t } })} />
      ${type === 'weekdays' && html`<div class="cz-wd">${[1, 2, 3, 4, 5, 6, 7].map((d) => html`<button type="button" key=${d} class=${s.days?.includes(d) ? 'is-on' : ''} aria-pressed=${!!s.days?.includes(d)} aria-label=${'星期' + WEEK[d % 7]} onClick=${() => day(d)}>${WEEK[d % 7]}</button>`)}</div>`}
      ${type === 'weekly' && html`<div class="hi-form-r"><span>哪幾天都可以，湊滿就好</span><${Stepper} value=${s.times || 3} min=${1} max=${7} unit="次" label="一週幾次" onChange=${(times) => up({ schedule: { type, times } })} /></div>`}
      ${type === 'every' && html`<div class="hi-form-r"><span>從上次做完開始算</span><${Stepper} value=${s.n || 3} min=${2} max=${90} unit="天" label="隔幾天" onChange=${(n) => up({ schedule: { type, n } })} /></div>`}</${Field}>
    ${!link && html`<${Field} label="怎麼記"><${Seg} block value=${how} options=${HOW} label="怎麼記" onChange=${setHow} /></${Field}>`}
    ${(how !== 'once' || (more && v.target > 1) || !!h || !v.quit) && !(link && link.target === 1) && html`<div class="hi-form-r"><span>一天要多少</span><${Stepper} value=${v.target} min=${1} max=${99999} step=${v.target >= 1000 ? 500 : v.target >= 100 ? 10 : how === 'timer' && v.target >= 15 ? 5 : 1} label="一天要多少" onChange=${(target) => up({ target, ...(how === 'once' && target > 1 && { how: 'count' }) })} /><span class="hi-unit"><${Input} value=${v.unit} disabled=${how === 'timer' || !!link} onInput=${(unit) => up({ unit })} placeholder="單位" aria-label="單位" /></span></div>`}
    <div class="hi-form-r"><span>提醒</span><div class="hi-times">${v.reminders.map((t, i) => html`<${TimeField} key=${i} size="s" value=${t} label="提醒時間" onChange=${(x) => up({ reminders: x ? v.reminders.map((y, k) => (k === i ? x : y)) : v.reminders.filter((_, k) => k !== i) })} />`)}${v.reminders.length < 4 && html`<${Btn} size="s" kind="plain" icon="plus" onClick=${() => up({ reminders: [...v.reminders, ['21:00', '08:00', '12:30', '18:00'].find((t) => !v.reminders.includes(t))] })}>加時間</${Btn}>`}</div></div>
    <${Field} label="種在哪座島"><div class="hi-pick" role="radiogroup" aria-label="種在哪座島">${ISLES.map((x) => html`<button type="button" key=${x.id} role="radio" aria-checked=${x.id === isle} class=${cx(x.id === isle && 'is-on')} onClick=${() => up({ isle: x.id })}><${MiniPic} isle=${x.id} size=${36} /><b>${x.name}</b></button>`)}</div></${Field}>
    <button type="button" class="hi-more" aria-expanded=${all} onClick=${() => setAll(!all)}><${Icon} n="caret-down" />更多</button>
    ${all && html`<div class="hi-form hi-form-more">
      <${Field} label="接在什麼後面做" hint="接在每天都會做的事後面，比較不會忘。"><div class="hi-form-r"><${Input} auto=${open === 'after'} value=${v.after ? titleOf(store.peek(v.after) || { kind: 'habit' }) : v.cue} disabled=${!!v.after} onInput=${(cue) => up({ cue })} placeholder="例如：刷完牙" aria-label="接在什麼後面做" />${others.length > 0 && html`<${Btn} size="s" onClick=${(e) => menu(e.currentTarget, [{ label: '自己寫', icon: 'pencil-simple', checked: !v.after, run: () => up({ after: '' }) }, ...others.map((x) => ({ label: titleOf(x), icon: x.icon || 'sprout', checked: v.after === x.id, run: () => up({ after: x.id, cue: '' }) }))])}>接在習慣後</${Btn}>`}</div></${Field}>
      <${Field} label="最小的一步" hint="沒力氣的日子只做這個，也算完成。"><${Input} auto=${open === 'tiny'} value=${v.tiny} onInput=${(tiny) => up({ tiny })} placeholder="例如：讀一頁" aria-label="最小的一步" /></${Field}>
      <${Field} label="階段計畫"><${Seg} block label="階段計畫" value=${!v.plan ? 0 : PLAN.includes(v.plan.days) ? v.plan.days : -1} options=${[{ v: 0, label: '不設' }, ...PLAN.slice(1).map((d) => ({ v: d, label: `${d} 天` })), { v: -1, label: '自訂' }]} onChange=${(d) => up({ plan: d ? { days: d < 0 ? 14 : d, start: v.plan?.start || today() } : null })} />${v.plan && !PLAN.includes(v.plan.days) && html`<div class="hi-form-r"><span>一共</span><${Stepper} value=${v.plan.days} min=${2} max=${365} unit="天" label="計畫幾天" onChange=${(days) => up({ plan: { ...v.plan, days } })} /></div>`}</${Field}>
      <div class="hi-form-r"><span>這是想少做的事<small>守住了才打勾，沒守住只是記下來</small></span><${Toggle} on=${v.quit} label="這是想少做的事" onChange=${(quit) => up({ quit, ...(quit && { how: 'once', target: 1, unit: '次', link: '' }) })} /></div>
      ${!v.quit && html`<div class="hi-form-r"><span>自動記錄</span><${Select} label="自動記錄" value=${v.link || ''} options=${[{ v: '', label: '自己記' }, ...linksOn().map((l) => ({ v: l.id, label: `${l.app}：${l.name}` }))]} onChange=${setLink} /></div>`}
      <${Field} label="種什麼"><div class="hi-pick is-plant" role="radiogroup" aria-label="種什麼">${Object.entries(PLANTS).map(([k, n]) => { const on = (v.plant || (h ? plantOf(h) : '')) === k; return html`<button type="button" key=${k} role="radio" aria-checked=${on} class=${cx(on && 'is-on')} onClick=${() => up({ plant: v.plant === k ? '' : k })}><${PlantPic} kind=${k} stage=${5} color=${v.color} size=${40} pot=${false} /><b>${n}</b></button>`; })}</div></${Field}></div>`}
    <footer class="hi-foot"><${Btn} kind="primary" disabled=${!v.title.trim()} onClick=${save}>${h ? '改好了' : '開始養成'}</${Btn}></footer></div>`;
}
