// 完整表單：左邊是每次都會填的，右邊（手機在下面）是收起來的其他設定，標題旁邊直接看得到現在的值。
import { html, useState, useRef } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { blobs } from '../../../core/blobs.mjs';
import { iconOf, titleOf } from '../../../core/registry.mjs';
import { calTz } from '../../../core/agenda.mjs';
import { fmtDuration, diffDays } from '../../../core/time.mjs';
import { lunarText, festivals, solarTerm } from '../../../cal/lunar.mjs';
import { Icon, IconBtn, Btn, Chip, Check, Input, Area, Field, Toggle, Options, Seg, Select, Stepper, DateField, TimeField, RepeatField, ReminderField, ColorDots, IconField, menu, pickObject, pickFiles, pickDate, cx } from '../../../core/ui.mjs';
import { CATS, lengthOf, isHoliday } from './draft.mjs';
import { fieldsOf, templateOf, applyTemplate, finish, allTemplates } from './templates.mjs';
import { sayDay, sayRemind, FLEX, BUSY, PRIO, SHARE, md } from './words.mjs';
import { ClashLine } from '../plan/clash.mjs';
import { pickRoad, roadWord } from '../plan/road.mjs';
import { RangeFields, sayRange } from '../plan/range.mjs';
import { zoneName, ZONES } from './zones.mjs';

// ---------- 小零件 ----------
function Fold({ icon, title, value, start = false, children }) {
  const [open, set] = useState(start);
  return html`<section class=${cx('cm-fold', open && 'is-open')}><button type="button" aria-expanded=${open} onClick=${() => set(!open)}><${Icon} n=${icon} /><b>${title}</b><span>${value}</span><${Icon} n="chevron-down" /></button>${open && html`<div>${children}</div>`}</section>`;
}
// 準備事項：打完按 Enter 換下一樣，一次貼很多行會拆開
export function Checklist({ value, onChange, placeholder = '加一樣' }) {
  const [v, set] = useState(''), r = useRef(), add = (t) => { const l = t.split(/\n+/).map((x) => x.replace(/^[-*・\d.、]+\s*/, '').trim()).filter(Boolean); if (l.length) onChange([...value, ...l.map((title) => ({ title, completed: false }))]); set(''); };
  return html`<div class="cm-list">${value.map((c, i) => html`<div key=${i} class=${cx(c.completed && 'is-done')}><${Check} size="s" on=${c.completed} label=${c.title} onChange=${(on) => onChange(value.map((x, k) => (k === i ? { ...x, completed: on } : x)))} /><input value=${c.title} aria-label="準備事項" onInput=${(e) => onChange(value.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)))} onKeyDown=${(e) => { if (e.key === 'Backspace' && !c.title) { e.preventDefault(); onChange(value.filter((_, k) => k !== i)); r.current?.focus(); } }} /><${IconBtn} n="x" size="s" label=${`移除 ${c.title}`} onClick=${() => onChange(value.filter((_, k) => k !== i))} /></div>`)}
    <div class="is-add"><${Icon} n="plus" /><input ref=${r} value=${v} placeholder=${placeholder} aria-label="加一樣準備事項" enterkeyhint="done" onInput=${(e) => set(e.target.value)} onPaste=${(e) => { const t = e.clipboardData?.getData('text') || ''; if (/\n/.test(t.trim())) { e.preventDefault(); add(t); } }} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(v); } }} onBlur=${() => v.trim() && add(v)} /></div></div>`;
}
function People({ value, onChange }) {
  const [v, set] = useState(''), hits = v.trim() ? store.all('person').filter((p) => (p.title + (p.nick || '')).includes(v.trim()) && !value.some((x) => x.personId === p.id)).slice(0, 5) : [];
  const add = (t) => { const l = String(t).split(/[、,，\s]+/).map((x) => x.trim()).filter(Boolean).map((x) => (/@/.test(x) ? { name: x.split('@')[0], email: x } : { name: x })).filter((x) => !value.some((p) => p.name === x.name)); if (l.length) onChange([...value, ...l]); set(''); };
  return html`<div class="cm-people">${value.length > 0 && html`<div class="cz-chips">${value.map((p, i) => html`<${Chip} key=${p.name + i} icon="user" onRemove=${() => onChange(value.filter((_, k) => k !== i))}>${p.name}</${Chip}>`)}</div>`}<${Input} icon="user-round-check" value=${v} placeholder="名字或電子郵件" onInput=${set} onEnter=${() => add(v)} onBlur=${() => setTimeout(() => v.trim() && add(v), 180)} />${hits.length > 0 && html`<div class="cz-chips">${hits.map((p) => html`<button type="button" key=${p.id} class="cz-chip is-ghost" onMouseDown=${(e) => { e.preventDefault(); onChange([...value, { name: p.title, personId: p.id, email: p.emails?.[0]?.value || p.emails?.[0] || undefined }]); set(''); }}>${p.title}</button>`)}</div>`}</div>`;
}
function Files({ value, onChange }) {
  const add = async () => { const list = await pickFiles({ multiple: true }); const out = []; for (const f of list) out.push({ blobId: await blobs.put(f, { name: f.name }), name: f.name, mime: f.type, size: f.size }); if (out.length) onChange([...value, ...out]); };
  return html`<div class="cm-objs">${value.map((a, i) => html`<div key=${a.blobId || i}><${Icon} n=${a.mime?.startsWith('image/') ? 'image' : a.mime?.startsWith('audio/') ? 'mic' : 'paperclip'} /><span>${a.name}</span><${IconBtn} n="x" size="s" label=${`拿掉 ${a.name}`} onClick=${() => onChange(value.filter((_, k) => k !== i))} /></div>`)}<${Btn} size="s" icon="paperclip" onClick=${add}>加圖片、文件或錄音</${Btn}></div>`;
}
export function LinkList({ ids, onAdd, onDrop, kinds, label = '連到筆記、待辦或專案', title }) {
  return html`<div class="cm-objs">${ids.map((id) => { const o = store.get(id); return o && !o.deletedAt ? html`<div key=${id}><${Icon} n=${iconOf(o)} /><span>${titleOf(o)}</span><${IconBtn} n="x" size="s" label=${`拿掉 ${titleOf(o)}`} onClick=${() => onDrop(id)} /></div>` : null; })}<${Btn} size="s" icon="link" onClick=${async (e) => { const o = await pickObject(e.currentTarget, { kinds, not: ids, title: title || label }); if (o) onAdd(o); }}>${label}</${Btn}></div>`;
}
function PropField({ d, value, onChange }) {
  const p = { 'aria-label': d.label, placeholder: d.hint || '' };
  if (d.type === 'select') return html`<${Seg} size="s" label=${d.label} value=${value || d.options[0][0]} options=${d.options.map(([v, label]) => ({ v, label }))} onChange=${onChange} />`;
  if (d.type === 'date') return html`<${DateField} value=${value} onChange=${onChange} label=${d.label} />`; if (d.type === 'time') return html`<${TimeField} value=${value} onChange=${onChange} label=${d.label} />`;
  if (d.type === 'tz') return html`<${Select} label=${d.label} placeholder="和這裡一樣" value=${value} options=${[{ v: '', label: '和這裡一樣' }, ...ZONES.map(([v, label]) => ({ v, label }))]} onChange=${onChange} />`;
  return d.type === 'area' ? html`<${Area} value=${value || ''} rows=${2} onInput=${onChange} ...${p} />` : html`<${Input} value=${value ?? ''} type=${d.type === 'number' ? 'number' : 'text'} inputmode=${d.type === 'number' ? 'decimal' : undefined} onInput=${onChange} ...${p} />`;
}
const catTile = ({ v, label, icon }) => ({ v, label, node: html`<span class=${'cm-cat c-' + v}><${Icon} n=${icon} /></span>` });

export const templateMenu = (a, f, set) => menu(a, [{ label: '不用模板', checked: !f.template, run: () => set({ ...f, template: null }) }, '-', ...allTemplates().map((t) => ({ label: t.name, icon: t.icon, checked: f.template === t.id, run: () => set(applyTemplate(f, t.id)) }))], { title: '這是哪一種日程' });

// ---------- 表單 ----------
export function FullForm({ form: f, set, errors = [], exclude, edit }) {
  const err = (k) => errors.find((e) => e.field === k)?.text, tpl = templateOf(f.template), defs = fieldsOf(f), len = lengthOf(f), days = f.date && f.endDate ? diffDays(f.date, f.endDate) + 1 : 1;
  const prop = (id, v) => set(finish({ ...f, props: { ...f.props, [id]: v } })), over = !f.allDay && f.endDate && f.endDate !== f.date;
  const lunar = f.date && settings.get('cal.lunar', true) ? [lunarText(f.date), festivals(f.date)[0], solarTerm(f.date)].filter((x, i, a) => x && a.indexOf(x) === i).join('・') : '';
  const linkIds = f.links.map((l) => l.to), link = (o, rel = '相關') => set({ links: [...f.links, { to: o.id, rel }] }), unlink = (id) => set({ links: f.links.filter((l) => l.to !== id) });
  return html`<div class="cm-full"><div class="cm-main">
    <${Field} label="日程名稱" error=${err('title')} end=${html`<span class="sp" /><button type="button" class="cm-mini" onClick=${(e) => templateMenu(e.currentTarget, f, set)}><${Icon} n=${tpl?.icon || 'layout-template'} />${tpl ? tpl.name : '用模板'}</button>`}><${Input} value=${f.title} placeholder="例如：日文複習" auto=${!edit} onInput=${(title) => set({ title })} /></${Field}>
    <${Field} label="什麼時候" error=${err('date') || err('start') || err('endDate')} end=${html`<span class="sp" /><label class="cm-mini is-plain">整天<${Toggle} size="s" on=${f.allDay} label="整天" onChange=${(allDay) => set({ allDay })} /></label>`}>
      <div class=${cx('cm-when', f.allDay && 'is-day')}><${DateField} value=${f.date} clear=${false} label="開始日期" onChange=${(date) => set({ date })} />${f.allDay ? html`<i>到</i><${DateField} value=${f.endDate} clear=${false} min=${f.date} label="結束日期" onChange=${(endDate) => set({ endDate })} />` : html`<${TimeField} value=${f.start} clear=${false} label="開始時間" placeholder="開始" onChange=${(start) => set({ start })} /><i>到</i><${TimeField} value=${f.end} clear=${false} label="結束時間" placeholder="結束" onChange=${(end) => set({ end })} />`}</div>
      <p class="cm-under">${f.allDay ? (days > 1 ? `共 ${days} 天` : '') : len ? fmtDuration(len) : ''}${over ? html`<button type="button" onClick=${async (e) => { const d = await pickDate(e.currentTarget, f.endDate, { clear: false, min: f.date }); if (d) set({ endDate: d }); }}>到 ${sayDay(f.endDate)}</button>` : ''}${lunar && html`<span>${lunar}</span>`}</p><${ClashLine} form=${f} set=${set} exclude=${exclude} /></${Field}>
    <${Field} label="分類"><${Options} label="分類" cols=${3} value=${f.category} options=${CATS.map(catTile)} onChange=${(category) => set({ category })} /></${Field}>
    ${defs.length > 0 && html`<${Field} label=${`${tpl?.name || ''}資料`}><div class="cm-props">${defs.map((d) => html`<label key=${d.id} class=${cx(d.type === 'area' && 'is-wide')}><span>${d.label}</span><${PropField} d=${d} value=${f.props[d.id]} onChange=${(v) => prop(d.id, v)} /></label>`)}</div></${Field}>`}
    ${tpl?.own && html`<${OwnFields} form=${f} set=${set} />`}
    <${Field} label="地點或會議連結" error=${err('url')} end=${f.location && !f.allDay && html`<span class="sp" /><button type="button" class="cm-mini" onClick=${(e) => pickRoad(e.currentTarget, f.travelMinutes ?? null, (travelMinutes) => set({ travelMinutes }))}><${Icon} n="route" />${roadWord(f.travelMinutes)}</button>`}><div class="cm-stack"><${Input} icon="map-pin" value=${f.location} placeholder="地址、店名或教室" onInput=${(v) => (/^https?:\/\//i.test(v) ? set({ url: v, location: '' }) : set({ location: v }))} /><${Input} icon="video" value=${f.url} placeholder="https:// 會議連結" type="url" onInput=${(url) => set({ url })} /></div></${Field}>
    <${Field} label=${tpl?.listLabel || '準備事項'}><${Checklist} value=${f.checklist} onChange=${(checklist) => set({ checklist })} /></${Field}>
    <${Field} label="備註"><${Area} value=${f.description} rows=${2} placeholder="想記住的事" aria-label="備註" onInput=${(description) => set({ description })} /></${Field}>
  </div><div class="cm-side">
    <${Field} label="重複"><${RepeatField} value=${f.recurrence} date=${f.date} onChange=${(recurrence) => set({ recurrence })} />${f.recurrence && html`<${Exceptions} form=${f} set=${set} />`}</${Field}>
    <${Field} label="提醒"><${ReminderField} value=${f.reminders} onChange=${(reminders) => set({ reminders })} /></${Field}>
    <${Field} row label="芝芝追蹤" hint=${f.followUp.enabled ? `開始時問一聲，最多再問 ${f.followUp.maxAttempts} 次` : '確認有沒有開始、做完或要改時間'}><${Toggle} on=${f.followUp.enabled} label="芝芝追蹤" onChange=${(enabled) => set({ followUp: { ...f.followUp, enabled } })} /></${Field}>
    <div class="cm-folds">
      <${Fold} icon="bell-ring" title="提醒的細節" value=${f.quiet ? '有自己的安靜時段' : ''}><${RemindMore} form=${f} set=${set} /></${Fold}>
      <${Fold} icon="move" title="性質" value=${[FLEX[f.flexibility], f.flexibility === 'fixed' ? BUSY[f.busy] : sayRange(f.constraints), f.priority !== 'normal' && PRIO[f.priority] + '優先', f.locked && '鎖住'].filter(Boolean).join('・')}><${Nature} form=${f} set=${set} /></${Fold}>
      <${Fold} icon="users" title="參加的人" value=${f.participants.length ? `${f.participants.length} 人` : ''} start=${!!tpl?.people && !edit}><${People} value=${f.participants} onChange=${(participants) => set({ participants })} /></${Fold}>
      <${Fold} icon="link" title="關聯與附件" value=${linkIds.length + f.attachments.length ? `${linkIds.length + f.attachments.length} 項` : ''}><${LinkList} ids=${linkIds} onAdd=${(o) => link(o)} onDrop=${unlink} kinds=${['note', 'task', 'project', 'goal', 'collection', 'record', 'media', 'deck']} /><${Files} value=${f.attachments} onChange=${(attachments) => set({ attachments })} /></${Fold}>
      <${Fold} icon="git-branch" title="要先做完的" value=${f.dependsOn.length ? `${f.dependsOn.length} 件` : ''}><p class="cm-tip">前面那件完成時，會提醒你可以開始這一件。</p><${LinkList} ids=${f.dependsOn} onAdd=${(o) => set({ dependsOn: [...f.dependsOn, o.id] })} onDrop=${(id) => set({ dependsOn: f.dependsOn.filter((x) => x !== id) })} kinds=${['event']} label="選前面那件" /></${Fold}>
      <${Fold} icon="app-window" title="開始時打開" value=${f.workspace.length ? `${f.workspace.length} 個` : ''}><p class="cm-tip">按「開始執行」時，一起打開這些。</p><${Workspace} form=${f} set=${set} /></${Fold}>
      <${Fold} icon="palette" title="顏色與圖示" value=${f.color ? html`<i class="cz-dot" style=${{ background: f.color }} />` : '照分類'}><div class="cm-look"><${IconField} value=${f.icon} fallback=${CATS.find((c) => c.v === f.category)?.icon} color=${f.color} onChange=${(icon) => set({ icon })} /><${ColorDots} value=${f.color} onChange=${(color) => set({ color: color === f.color ? null : color })} /></div></${Fold}>
      <${Fold} icon="calendar-range" title="行事曆與隱私" value=${[calName(f.calendarId), f.visibility !== 'private' && SHARE[f.visibility]].filter(Boolean).join('・')}><${Where} form=${f} set=${set} /></${Fold}>
      <${Fold} icon="globe" title="時區" value=${f.timezone ? zoneName(f.timezone) : '跟著行事曆'}><${Select} label="時區" value=${f.timezone || ''} options=${[{ v: '', label: `跟著行事曆（${zoneName(calTz())}）` }, ...ZONES.map(([v, label]) => ({ v, label }))]} onChange=${(v) => set({ timezone: v || null })} /></${Fold}>
    </div></div></div>`;
}

// 例外：假日跳過、指定哪幾次不要
function Exceptions({ form: f, set }) {
  return html`<div class="cm-ex"><label class="cm-mini is-plain">遇到國定假日就跳過<${Toggle} size="s" on=${f.skipHolidays} label="遇到國定假日就跳過" onChange=${(on) => set({ skipHolidays: on, exceptionDates: on ? f.exceptionDates : f.exceptionDates.filter((d) => !isHoliday(d)) })} /></label><div class="cz-chips">${f.exceptionDates.filter((d) => !f.skipHolidays || !isHoliday(d)).map((d) => html`<${Chip} key=${d} onRemove=${() => set({ exceptionDates: f.exceptionDates.filter((x) => x !== d) })}>${md(d)} 不要</${Chip}>`)}<button type="button" class="cz-chip is-ghost" onClick=${async (e) => { const d = await pickDate(e.currentTarget, null, { quick: false, min: f.date }); if (d && !f.exceptionDates.includes(d)) set({ exceptionDates: [...f.exceptionDates, d].sort() }); }}><${Icon} n="calendar-x" /><span>哪天不要</span></button></div></div>`;
}
const CHANNEL = [{ v: 'notification', label: '通知' }, { v: 'pet', label: '芝芝桌寵' }, { v: 'voice', label: '唸出來' }, { v: 'alarm', label: '全螢幕鬧鐘' }];
function RemindMore({ form: f, set }) {
  const one = (i, p) => set({ reminders: f.reminders.map((r, k) => (k === i ? { ...r, ...p } : r)) }), fu = f.followUp;
  return html`<div class="cm-stack">${f.reminders.map((r, i) => html`<div class="cm-rm" key=${r.offsetMinutes}><b>${sayRemind(r.offsetMinutes)}</b><${Select} size="s" label="怎麼提醒" value=${r.channel || 'notification'} options=${CHANNEL} onChange=${(channel) => one(i, { channel })} /><${Input} value=${r.text || ''} placeholder="要說什麼（可不填）" aria-label="提醒的內容" onInput=${(text) => one(i, { text })} /></div>`)}${!f.reminders.length && html`<p class="cm-tip">先在上面加一個提醒。</p>`}
    ${fu.enabled && html`<div class="cm-line"><span>隔</span><${Stepper} label="隔幾分鐘" value=${fu.intervalMinutes} min=${10} max=${240} step=${10} unit="分" onChange=${(intervalMinutes) => set({ followUp: { ...fu, intervalMinutes } })} /><span>再問，最多</span><${Stepper} label="最多幾次" value=${fu.maxAttempts} min=${1} max=${5} unit="次" onChange=${(maxAttempts) => set({ followUp: { ...fu, maxAttempts } })} /></div>`}
    <${Field} row label="這件事自己的安靜時段" hint="這段時間先不吵你"><${Toggle} on=${!!f.quiet} label="自己的安靜時段" onChange=${(on) => set({ quiet: on ? { on: true, from: '22:00', to: '08:00' } : null })} /></${Field}>${f.quiet && html`<div class="cm-line"><${TimeField} size="s" clear=${false} value=${f.quiet.from} onChange=${(from) => set({ quiet: { ...f.quiet, from } })} /><span>到</span><${TimeField} size="s" clear=${false} value=${f.quiet.to} onChange=${(to) => set({ quiet: { ...f.quiet, to } })} /></div>`}
    ${f.reminders.some((r) => r.channel === 'pet') && !(settings.get('mascot.on', false) && settings.get('remind.pet', true)) && html`<p class="cm-tip">芝芝現在不在桌面上說提醒，會先用提醒卡。</p>`}
    <p class="cm-tip">唸出來和全螢幕鬧鐘要芝芝開著才會響。關著也要響的，存好後在詳細的「更多」加進手機行事曆。</p></div>`;
}
const segOf = (o) => Object.entries(o).map(([v, label]) => ({ v, label }));
const Nature = ({ form: f, set }) => html`<div class="cm-stack"><${Field} label="能不能移動" hint=${{ fixed: '芝芝不會自動移動它', flexible: '重新安排時可以幫你挪', tentative: '還沒確定，不擋其他安排' }[f.flexibility]}><${Seg} block label="能不能移動" value=${f.flexibility} options=${segOf(FLEX)} onChange=${(flexibility) => set({ flexibility, ...(flexibility === 'tentative' ? { busy: 'free' } : f.flexibility === 'tentative' ? { busy: 'busy' } : null) })} /></${Field}>${f.flexibility !== 'fixed' && !f.locked && html`<${RangeFields} value=${f.constraints} onChange=${(constraints) => set({ constraints })} />`}<${Field} label="這段時間算"><${Seg} block label="這段時間算" value=${f.busy} options=${segOf(BUSY)} onChange=${(busy) => set({ busy })} /></${Field}><${Field} label="優先"><${Seg} block label="優先" value=${f.priority} options=${segOf(PRIO)} onChange=${(priority) => set({ priority })} /></${Field}><${Field} row label="鎖住時間" hint="拖曳和重新安排都不會動它"><${Toggle} on=${f.locked} label="鎖住時間" onChange=${(locked) => set({ locked })} /></${Field}></div>`;
const cals = () => [{ id: 'main', title: '我的日程' }, ...store.all('calendar').filter((c) => !c.readonly && c.id !== 'main')];
export const calName = (id) => store.get(id)?.title || '我的日程';
const Where = ({ form: f, set }) => html`<div class="cm-stack"><${Field} label="放在哪個行事曆"><${Select} label="行事曆" value=${cals().some((c) => c.id === f.calendarId) ? f.calendarId : 'main'} options=${cals().map((c) => ({ v: c.id, label: c.title, color: c.color }))} onChange=${(calendarId) => set({ calendarId })} /></${Field}><${Field} label="誰看得到" hint=${{ private: '給別人看的都只寫時間和「忙碌」', people: '單獨傳這一件時有內容；整批匯出給別人時只寫「忙碌」', shared: '分享和匯出都會帶上名稱、地點和備註' }[f.visibility]}><${Seg} block label="誰看得到" value=${f.visibility} options=${segOf(SHARE)} onChange=${(visibility) => set({ visibility })} /></${Field}></div>`;
function Workspace({ form: f, set }) {
  const add = (x) => set({ workspace: [...f.workspace, x] }), label = (w) => (w.id ? titleOf(store.get(w.id)) : w.title);
  return html`<div class="cm-objs">${f.workspace.map((w, i) => html`<div key=${i}><${Icon} n=${w.id ? iconOf(store.get(w.id)) : w.icon || 'link'} /><span>${label(w)}</span><${IconBtn} n="x" size="s" label="拿掉" onClick=${() => set({ workspace: f.workspace.filter((_, k) => k !== i) })} /></div>`)}<div class="cz-chips"><${Btn} size="s" icon="notebook-text" onClick=${async (e) => { const o = await pickObject(e.currentTarget, { title: '開始時打開哪一個', kinds: ['note', 'project', 'canvas', 'collection', 'media', 'deck'] }); if (o) add({ id: o.id }); }}>筆記或專案</${Btn}>${!f.workspace.some((w) => w.route === '#/focus') && html`<${Btn} size="s" icon="timer" onClick=${() => add({ route: '#/focus', title: '專注計時', icon: 'timer' })}>專注計時</${Btn}>`}${f.url && !f.workspace.some((w) => w.meeting) && html`<${Btn} size="s" icon="video" onClick=${() => add({ meeting: true, title: '會議連結', icon: 'video' })}>會議連結</${Btn}>`}</div></div>`;
}
// 「自訂」模板：欄位自己取名
function OwnFields({ form: f, set }) {
  const [v, setV] = useState(''), add = () => { const t = v.trim(); if (!t) return; set({ props: { ...f.props, fields: [...(f.props.fields || []), { id: 'x' + (f.props.fields?.length || 0) + t, label: t, type: 'text' }] } }); setV(''); };
  return html`<div class="cm-own"><${Input} value=${v} placeholder="加一個自己的欄位，例如：花費" aria-label="欄位名稱" onInput=${setV} onEnter=${add} /><${Btn} icon="plus" onClick=${add} disabled=${!v.trim()}>加欄位</${Btn}></div>`;
}
