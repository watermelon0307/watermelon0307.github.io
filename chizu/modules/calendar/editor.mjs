// 日程的完整編輯。桌面在右邊滑出來，手機是整頁。沒存就關掉的話，提示上可以接著改，不會不見。
import { html, useState, useRef, useMemo, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { blobs } from '../../core/blobs.mjs';
import { addDays, addMinutes, dateOf, diffDays, fmtDuration, fmtRange, fmtRelDay, nowISO, today, WEEK, weekday } from '../../core/time.mjs';
import { calTz, editEvent } from '../../core/agenda.mjs';
import { CATEGORIES, PRIORITIES } from '../../core/kinds.mjs';
import { zonedToISO, isoToZoned, timeZones, tzLabel } from '../../cal/tz.mjs';
import { Btn, IconBtn, Icon, Select, Toggle, DateField, TimeField, RepeatField, ReminderField, TagField, Input, Area, Props, Relations, Chip, ColorField, sheet, menu, popover, pickObject, pickFiles, download, lightbox, toast, isPhone, Search, Row, Spinner, useAsync, useDebounced } from '../../core/ui.mjs';
import { Steps, Grow } from '../tasks/parts.mjs';
import { askScope, clash, remove, catTone } from './item.mjs';
import { openings } from './tools.mjs';
import { nextSlot, useDraftReader } from './quick.mjs';

const KEYS = ['title', 'location', 'url', 'description', 'category', 'color', 'priority', 'flexibility', 'busy', 'recurrence', 'reminders', 'followUp', 'participants', 'checklist', 'tags', 'calendarId', 'attachments', 'timezone'];
const FLEX = [['fixed', '固定，不要動它'], ['flexible', '可以移動'], ['tentative', '還沒確定']];
function formOf(e) {
  const tz = e.timezone || calTz(), s = e.allDay ? { date: e.startAt, time: '09:00' } : isoToZoned(e.startAt, tz), z = e.allDay ? { date: e.endAt, time: '10:00' } : isoToZoned(e.endAt, tz);
  return { title: '', location: '', url: '', description: '', category: 'other', color: null, priority: 'normal', flexibility: 'fixed', busy: 'busy', recurrence: null, reminders: [], followUp: null, participants: [], checklist: [], tags: [], calendarId: 'main', attachments: [], ...Object.fromEntries(KEYS.filter((k) => e[k] != null).map((k) => [k, e[k]])), timezone: tz, allDay: !!e.allDay, date: s.date, start: s.time, endDate: z.date, end: z.time };
}
const spanOf = (f) => (f.allDay ? { allDay: true, startAt: f.date, endAt: f.endDate < f.date ? f.date : f.endDate } : { allDay: false, startAt: zonedToISO(f.date, f.start, f.timezone), endAt: zonedToISO(f.endDate, f.end, f.timezone) });
const dataOf = (f) => ({ ...Object.fromEntries(KEYS.map((k) => [k, f[k]])), ...spanOf(f), title: f.title.trim() || '（沒有名稱）' });

// o：要改的那一次（沒有就是新增）；draft：先填好的內容；onSaved(id)
export function openEditor(o, { draft, form, onSaved } = {}) {
  const s0 = nextSlot(), base = o ? { ...o.event, startAt: o.startAt, endAt: o.endAt, allDay: o.allDay } : draft || { title: '', startAt: zonedToISO(s0.date, `${String(Math.floor(s0.a / 60)).padStart(2, '0')}:${String(s0.a % 60).padStart(2, '0')}`, calTz()), endAt: null, reminders: settings.get('cal.remind', []).map((n) => ({ offsetMinutes: n, channel: 'notification' })) };
  if (!base.endAt) base.endAt = addMinutes(base.startAt, settings.get('nl.prefs', {}).defaultDuration || 60);
  const first = formOf(base), st = { f: form || first, saved: false };
  const p = sheet(({ close }) => html`<${Editor} o=${o} first=${first} st=${st} close=${close} onSaved=${onSaved} />`, { title: o ? '編輯日程' : '新增日程', side: true, size: isPhone.peek() ? 'full' : 'm', cls: 'ca-ed-w' });
  p.done.then(() => { if (st.saved || JSON.stringify(st.f) === JSON.stringify(first)) return; toast(o ? '剛剛的修改沒有存' : '這個日程還沒有存', { action: { label: '接著編輯', run: () => openEditor(o, { draft, form: st.f, onSaved }) } }); });
  return p;
}
function Editor({ o, first, st, close, onSaved }) {
  const [f, setF] = useState(st.f), up = (p) => setF((x) => (st.f = { ...x, ...p })), [read, setRead] = useState(null), title = useRef(), span = spanOf(f), len = f.allDay ? 0 : (Date.parse(span.endAt) - Date.parse(span.startAt)) / 60000, layers = store.all('calendar').filter((c) => !c.readonly), T = today();
  const hit = useMemo(() => (len > 0 ? clash({ key: o?.key || 'new', event: { ...(o?.event || { id: 'new' }), ...dataOf(f), overrides: {} }, startAt: span.startAt, endAt: span.endAt, allDay: false }) : []), [span.startAt, span.endAt, f.allDay, f.busy]);
  useEffect(() => { if (!o) setTimeout(() => title.current?.focus(), isPhone.peek() ? 260 : 60); }, []);
  // 新的日程：標題裡寫了時間就幫忙讀出來，按了才套用
  const [typed, setTyped] = useState('');
  const parse = !o && typed.length > 3 && typed === f.title;
  const { reader, failed, retry } = useDraftReader(parse);
  const think = useDebounced((t) => {
    if (!reader || !parse || t !== st.f.title) return;
    const x = reader.readLine(t).items[0], a = x?.args, d = a && (a.date || a.due), h = a && (a.start || a.dueTime); setRead(a && a.title && a.title !== t && (d || h || a.location || a.allDay) ? { a, d, h, text: [d && fmtRelDay(d), h && h + (a.end ? `–${a.end}` : ''), a.allDay && '整天', a.location, a.people?.join('、')].filter(Boolean).join('・') } : null); }, 160);
  useEffect(() => { if (parse && reader) think(typed); }, [reader, parse, typed]);
  const take = () => { const { a, d, h } = read, min = a.durationMin || a.estimate || (len || 60), date = d || f.date, s = h || f.start, e = a.end || null, all = !!a.allDay && !h, z = all ? null : isoToZoned(addMinutes(zonedToISO(date, s, f.timezone), min), f.timezone); up({ title: a.title, date, allDay: all, start: s, ...(all ? { endDate: a.endDate || date } : e ? { end: e, endDate: e <= s ? addDays(date, 1) : date } : { end: z.time, endDate: z.date }), ...(a.location && { location: a.location }), ...(a.people && { participants: a.people.map((n) => { const p = store.all('person').find((x) => x.title === n || x.nick === n); return p ? { name: titleOf(p), personId: p.id } : { name: n }; }) }), ...((a.recurrence || a.repeat) && { recurrence: a.recurrence || a.repeat }), ...(a.category && { category: a.category }), ...(a.reminders && { reminders: a.reminders.map((n) => ({ offsetMinutes: n, channel: 'notification' })) }) }); setRead(null); };
  // 改開始，結束跟著走；結束比開始早就當成隔天
  const setStart = (date, start) => { if (f.allDay) { up({ date, endDate: addDays(date, Math.max(0, diffDays(f.date, f.endDate))) }); return; } const z = isoToZoned(addMinutes(zonedToISO(date, start, f.timezone), Math.max(len, 5)), f.timezone); up({ date, start, endDate: z.date, end: z.time }); };
  const setEnd = (endDate, end) => { if (f.allDay) { up(endDate < f.date ? { date: endDate, endDate } : { endDate }); return; } if (endDate < f.date) endDate = f.date; if (endDate === f.date && end <= f.start) endDate = addDays(f.date, 1); up({ endDate, end }); };
  const free = (e) => popover(e.currentTarget, ({ close: shut }) => html`<${Free} min=${len || 60} from=${f.date} pick=${(s) => { const a = isoToZoned(s.startAt, f.timezone), b = isoToZoned(s.endAt, f.timezone); up({ date: a.date, start: a.time, endDate: b.date, end: b.time }); shut(); }} />`, { width: 300 });
  const save = async () => {
    const d = dataOf(f);
    if (!o) { const x = store.create('event', d, { label: `新增「${d.title}」` }); st.saved = true; close(); toast('加好了', { undo: true, icon: 'check-circle' }); onSaved?.(x.id); return; }
    const old = dataOf(first), patch = Object.fromEntries(Object.entries(d).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(old[k]))); if (patch.startAt || patch.endAt || 'allDay' in patch) Object.assign(patch, spanOf(f));
    if (!Object.keys(patch).length) { st.saved = true; close(); return; } let scope = 'one';
    // 改的是重複的規則：「只改這次」說不通，問的是從哪裡開始改
    if (o.event.recurrence) { scope = 'recurrence' in patch ? await askRule(o) : await askScope(o, '修改'); if (!scope) return; } st.saved = true; close(); editEvent(o, patch, { scope, label: `修改「${d.title}」` }); toast('改好了', { undo: true, icon: 'check-circle' }); onSaved?.(o.event.id);
  };
  const people = f.participants || [], addWho = async (a) => { const p = await pickObject(a, { kinds: ['person'], not: people.map((x) => x.personId).filter(Boolean), title: '找人，或打新的名字', create: (t) => ({ id: null, title: t }) }); if (p) up({ participants: [...people, p.id ? { name: titleOf(p), personId: p.id } : { name: p.title }] }); };
  const attach = async () => { const l = await pickFiles({ multiple: true }), out = []; for (const x of l) out.push({ id: await blobs.put(x, { name: x.name }), name: x.name, mime: x.type, size: x.size }); if (out.length) up({ attachments: [...(f.attachments || []), ...out] }); }, show = async (x) => { if (/^image\//.test(x.mime)) { lightbox([{ src: x.id, caption: x.name }]); return; } const b = await blobs.blob?.(x.id) || await blobs.get(x.id); download(b?.data || b, x.name, x.mime); };
  const rows = [
    { k: 'where', icon: 'map-pin', name: '地點', on: f.location, keep: true, node: html`<${Where} value=${f.location} onChange=${(location) => up({ location })} />` },
    { k: 'repeat', icon: 'repeat', name: '重複', on: f.recurrence, keep: true, node: html`<${RepeatField} value=${f.recurrence} date=${f.date} onChange=${(recurrence) => up({ recurrence })} />` },
    { k: 'remind', icon: 'bell', name: '提醒', on: f.reminders.length, keep: true, node: html`<${ReminderField} value=${f.reminders} onChange=${(reminders) => up({ reminders, ...(!reminders.length && { followUp: null }) })} />${f.reminders.length > 0 && html`<label class="ca-ask"><${Toggle} on=${!!f.followUp?.enabled} label="沒有按開始就再提醒" onChange=${(on) => up({ followUp: on ? { enabled: true, intervalMinutes: 5, maxAttempts: 3 } : null })} />沒有按「開始了」就再提醒兩次</label>`}` },
    { k: 'cat', icon: 'shapes', name: '分類', on: true, node: html`<${Select} value=${f.category} label="分類" options=${CATEGORIES.map((c) => ({ v: c.id, label: c.name, color: `var(--${catTone[c.id]})` }))} onChange=${(category) => up({ category })} /><${ColorField} value=${f.color} label="換成別的顏色" clear onChange=${(color) => up({ color })} />` },
    { k: 'who', icon: 'users', name: '一起的人', on: people.length, node: html`<div class="cz-chips">${people.map((p, i) => html`<${Chip} key=${i} onRemove=${() => up({ participants: people.filter((_, k) => k !== i) })}>${p.name}</${Chip}>`)}<button type="button" class="cz-chip is-ghost" onClick=${(e) => addWho(e.currentTarget)}><${Icon} n="plus" /><span>加人</span></button></div>`, add: addWho },
    { k: 'url', icon: 'link', name: '連結', on: f.url, node: html`<${Input} type="url" value=${f.url} placeholder="會議連結、票券、網頁" aria-label="連結" onInput=${(url) => up({ url })} />` },
    { k: 'flex', icon: 'move-horizontal', name: '能不能移動', on: f.flexibility !== 'fixed', node: html`<${Select} value=${f.flexibility} label="能不能移動" options=${FLEX.map(([v, label]) => ({ v, label }))} onChange=${(flexibility) => up({ flexibility })} />`, add: (a) => menu(a, FLEX.map(([v, label]) => ({ label, checked: v === f.flexibility, run: () => up({ flexibility: v }) }))) },
    { k: 'pri', icon: 'flag', name: '重要度', on: f.priority !== 'normal', node: html`<${Select} value=${f.priority} label="重要度" options=${PRIORITIES.map((p) => ({ v: p.id, label: p.name }))} onChange=${(priority) => up({ priority })} />`, add: (a) => menu(a, PRIORITIES.map((p) => ({ label: p.name, checked: p.id === f.priority, run: () => up({ priority: p.id }) }))) },
    { k: 'busy', icon: 'circle-dashed', name: '算有空', on: f.busy === 'free', node: html`<label class="ca-ask"><${Toggle} on=${f.busy === 'free'} label="這段時間還是算有空" onChange=${(on) => up({ busy: on ? 'free' : 'busy' })} />找空檔時當作沒有這件事</label>`, add: () => up({ busy: 'free' }) },
    layers.length > 0 && { k: 'cal', icon: 'calendar-dots', name: '放在', on: f.calendarId !== 'main', node: html`<${Select} value=${f.calendarId || 'main'} label="放在哪個行事曆" options=${[{ v: 'main', label: '我的日程' }, ...layers.map((c) => ({ v: c.id, label: titleOf(c), color: c.color }))]} onChange=${(calendarId) => up({ calendarId })} />`, add: (a) => menu(a, layers.map((c) => ({ label: titleOf(c), color: c.color, run: () => up({ calendarId: c.id }) }))) },
    { k: 'tags', icon: 'tag', name: '標籤', on: f.tags.length, node: html`<${TagField} value=${f.tags} more="再加" onChange=${(tags) => up({ tags })} />` },
    { k: 'tz', icon: 'globe', name: '時區', on: !f.allDay && f.timezone !== calTz(), node: html`<button type="button" class="cz-sel" onClick=${(e) => pickZone(e.currentTarget, f.timezone).then((z) => z && up({ timezone: z }))}><span>${tzLabel(f.timezone, nowISO())}</span></button>`, add: async (a) => { const z = await pickZone(a, f.timezone); if (z) up({ timezone: z }); } },
    { k: 'file', icon: 'paperclip', name: '附件', on: f.attachments?.length, node: html`<div class="cz-chips">${(f.attachments || []).map((x) => html`<${Chip} key=${x.id} icon="paperclip" onClick=${() => show(x)} onRemove=${() => up({ attachments: f.attachments.filter((y) => y.id !== x.id) })}>${x.name}</${Chip}>`)}<button type="button" class="cz-chip is-ghost" onClick=${attach}><${Icon} n="plus" /><span>再加</span></button></div>`, add: attach },
    { k: 'list', icon: 'list-checks', name: '要準備的', on: f.checklist.length }
  ];
  const [prep, setPrep] = useState(f.checklist.length > 0), at = rows.findIndex((r) => r && r.k === 'list'); if (prep) rows.splice(at, 1); else rows[at].add = () => setPrep(true);
  return html`<div class="ca-ed" onKeyDown=${(e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); save(); } }}><div class="ca-ed-b cz-scroll">
    <${Grow} class="ca-ed-n" inputRef=${title} value=${f.title} label="名稱" placeholder="名稱" onInput=${(t) => { setRead(null); up({ title: t }); setTyped(t); }} />
    ${parse && failed && html`<button type="button" class="ca-read" onClick=${retry}><span>暫時無法辨識時間</span><b>再試一次</b></button>`}
    ${read && html`<button type="button" class="ca-read" onClick=${take}><${Icon} n="magic-wand" /><span>${read.text}</span><b>套用</b></button>`}
    <section class="ca-when"><label><span>整天</span><${Toggle} on=${f.allDay} label="整天" onChange=${(allDay) => up({ allDay, ...(allDay && f.end === '00:00' && f.endDate > f.date && { endDate: addDays(f.endDate, -1) }), ...(!allDay && { endDate: f.end <= f.start ? addDays(f.date, 1) : f.date }) })} /></label>
      ${[['開始', f.date, f.start, setStart], ['結束', f.endDate, f.end, setEnd]].map(([n, d, t, set]) => html`<div key=${n}><span>${n}</span><${DateField} value=${d} clear=${false} quick=${n === '開始'} label=${n + '日期'} onChange=${(v) => set(v, t)} /><small>週${WEEK[weekday(d) % 7]}</small>${!f.allDay && html`<${TimeField} value=${t} clear=${false} label=${n + '時間'} onChange=${(v) => v && set(d, v)} />`}</div>`)}
      <footer>${f.allDay ? html`<span>${diffDays(f.date, f.endDate) ? `共 ${diffDays(f.date, f.endDate) + 1} 天` : '一整天'}</span>` : html`<span>${len > 0 ? fmtDuration(len) : '結束要比開始晚'}${f.date < T ? '・已經過了' : ''}</span>`}<span class="sp" />${!f.allDay && html`<${Btn} size="s" kind="plain" icon="magnifying-glass" onClick=${free}>找空檔</${Btn}>`}</footer>
      ${hit.length > 0 && html`<p class="ca-hit"><${Icon} n="warning" />和「${titleOf(hit[0].with.event)}」重疊 ${fmtDuration(hit[0].minutes)}${hit.length > 1 ? `，另外還有 ${hit.length - 1} 個` : ''}</p>`}</section>
    <${Props} rows=${rows} />
    ${prep && html`<section class="ts-sec"><header><h3>要準備的</h3></header><${Steps} value=${f.checklist} placeholder="要帶的、要先做的" label="要準備的" onChange=${(checklist) => up({ checklist })} /></section>`}
    <section class="ts-sec"><header><h3>備註</h3></header><${Area} value=${f.description} rows=${3} max=${320} placeholder="議程、路線、想到的事" onInput=${(description) => up({ description })} /></section>
    ${o && html`<${Relations} id=${o.event.id} title="相關的內容" />`}
  </div><footer class="ca-ed-f">${o && html`<${IconBtn} n="trash" label="刪除" onClick=${async () => { if (await remove(o)) { st.saved = true; close(); } }} />`}<span class="sp" /><${Btn} kind="plain" onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" disabled=${!f.allDay && len <= 0} onClick=${save}>${o ? '儲存' : '加入日程'}</${Btn}></footer></div>`;
}
function askRule(o) { return sheet(({ close }) => html`<div class="cz-ask ca-scope"><h3>從哪裡開始改？</h3><p>重複的方式改了，會影響後面的每一次。</p><div><${Btn} block data-auto="" onClick=${() => close('following')}>${fmtRelDay(dateOf(o.startAt))}這次開始</${Btn}><${Btn} block onClick=${() => close('all')}>全部，包括以前的</${Btn}></div><${Btn} kind="plain" onClick=${() => close(null)}>先不要</${Btn}></div>`, { bare: true, center: true, size: 's' }).done.then((v) => v || null); }
// 去過的地方：按一下就填，不用再打一次
function Where({ value, onChange }) {
  const [on, set] = useState(false), used = useMemo(() => { const m = new Map(); for (const e of store.all('event')) if (e.location) m.set(e.location, (m.get(e.location) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).map((x) => x[0]); }, []), q = value.trim(), hits = used.filter((x) => x !== q && (!q || x.includes(q))).slice(0, 4);
  return html`<div class="ca-where" onFocusIn=${() => set(true)} onFocusOut=${() => setTimeout(() => set(false), 160)}><${Input} value=${value} placeholder="在哪裡" aria-label="地點" onInput=${onChange} />${on && hits.length > 0 && html`<div class="cz-chips">${hits.map((x) => html`<button type="button" key=${x} class="cz-chip" onMouseDown=${(e) => e.preventDefault()} onClick=${() => { onChange(x); set(false); }}><span>${x}</span></button>`)}</div>`}</div>`;
}
function Free({ min, from, pick }) {
  const [list, err] = useAsync(() => openings(min, { from: from < today() ? today() : from, limit: 7 }), []);
  return html`<div class="cz-pick ts-slots"><header><b>空得出 ${fmtDuration(min)} 的時間</b></header>${err ? html`<p class="cz-dim">${err.message}</p>` : !list ? html`<${Spinner} />` : list.length ? list.map((s) => html`<button type="button" key=${s.startAt} onClick=${() => pick(s)}><b>${fmtRelDay(dateOf(s.startAt))}</b><span>${fmtRange(s.startAt, s.endAt)}</span></button>`) : html`<p class="cz-dim">一週內沒有這麼長的空檔。</p>`}</div>`;
}
// 時區：先列常去的幾個，打城市名稱就能找
const CITIES = ['Asia/Taipei', 'Asia/Tokyo', 'Asia/Seoul', 'Asia/Hong_Kong', 'Asia/Bangkok', 'Asia/Singapore', 'Europe/London', 'Europe/Paris', 'America/New_York', 'America/Los_Angeles', 'Australia/Sydney'];
export function pickZone(anchor, value) { return popover(anchor, ({ close }) => html`<${Zones} value=${value} close=${close} />`, { width: 320 }).done; }
function Zones({ value, close }) { const [q, set] = useState(''), now = nowISO(), all = useMemo(() => timeZones().map((z) => [z, tzLabel(z, now)]), []), s = q.trim().toLowerCase(), l = s ? all.filter(([z, n]) => (z + n).toLowerCase().replace(/_/g, ' ').includes(s)).slice(0, 40) : all.filter(([z]) => CITIES.includes(z) || z === value); return html`<div class="cz-pick cz-op"><${Search} auto value=${q} onInput=${set} placeholder="城市或時區" /><div class="cz-op-l">${l.map(([z, n]) => html`<${Row} key=${z} title=${n} sub=${z.replace(/_/g, ' ')} onClick=${() => close(z)} end=${z === value ? html`<${Icon} n="check" />` : null} />`)}${!l.length && html`<p class="cz-dim">沒有找到</p>`}</div></div>`; }
