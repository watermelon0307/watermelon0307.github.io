// 新增一句話：打字時把認得的字淡淡標出來，下面變成可以改、可以拿掉的膠囊。一行一件，貼上好幾行就是好幾件。
import { html, useState, useRef, useMemo, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, fmtRelDay, fmtDuration, timeOf, dateOf, nowISO, atISO } from '../../core/time.mjs';
import { Icon, IconBtn, menu, toast, pickDate, pickTime, pickObject, popover, TagField, allTags, cx } from '../../core/ui.mjs';
import * as L from './logic.mjs';
import { parseLine, parseMany, linesOf, tokenAt } from './quick.mjs';
import { has as found } from '../../core/find.mjs';

// 在哪個清單新增，就先帶上那個清單的條件
export function defaultsFor(list, date) {
  if (date) return { start: date }; const info = L.listInfo(list), q = info?.filter?.q;
  if (list === 'today' || list === 'week') return { start: today() }; if (list === 'waiting') return { status: 'waiting', waitingSince: nowISO() }; if (list === 'someday') return { someday: true };
  if (info?.project) return { projectId: info.project }; if (info?.tag) return { tags: [info.tag] };
  return q ? { ...(q.projects?.length === 1 && { projectId: q.projects[0] }), ...(q.tags?.length === 1 && { tags: q.tags }), ...(q.priority?.length === 1 && { priority: q.priority[0] }), ...(['today', 'late', 'week'].includes(q.date) && { start: today() }) } : {};
}
const has = (v) => v != null && v !== '' && !(Array.isArray(v) && !v.length);
// 句子裡說的 > 清單帶的；手動改過的最優先
function mix(base, found = {}, over = {}) {
  const d = { ...base }; if (found.due || found.start) { delete d.start; delete d.due; }
  for (const [k, v] of Object.entries(found)) if (has(v) && !(k === 'priority' && v === 'normal' && d.priority)) d[k] = k === 'tags' ? [...new Set([...(d.tags || []), ...v])] : v;
  Object.assign(d, over); if (over.due) { d.start = null; d.plannedAt = null; } return d;
}
export function saveTasks(list, label) {
  return store.tx(label || (list.length === 1 ? `新增待辦「${list[0].title.slice(0, 20)}」` : `新增 ${list.length} 件待辦`), () => { let n = L.nextOrder(); return list.map(({ title, data, done }) => {
    const p = data.projectId && store.peek(data.projectId), clean = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined && v !== null));
    return store.create('task', { ...clean, title: title.slice(0, 500), order: n++, ...(p && !data.columnId && { columnId: p.columns?.[0]?.id || null }), ...(done && { status: 'done', doneAt: nowISO() }) }).id; }); });
}
// 改了前面的字，後面「不要當成設定」的位置要跟著移
function shift(skip, a, b) { let i = 0; while (i < a.length && a[i] === b[i]) i++; const d = b.length - a.length; return skip.map(([f, t]) => (f >= i ? [f + d, t + d, a.slice(f, t)] : [f, t, a.slice(f, t)])).filter(([f, t, s]) => f >= 0 && b.slice(f, t) === s).map(([f, t]) => [f, t]); }

export function AddBar({ list = 'today', date, inputRef, onAdded, placeholder = '新增待辦，例如：明天下午三點前交報告', auto, extra, text0 = '' }) {
  const own = useRef(), ta = inputRef || own, [text, setText] = useState(text0), [skip, setSkip] = useState([]), [over, setOver] = useState({}), [focus, setFocus] = useState(false), [said, setSaid] = useState(null), blur = useRef(0), [apart, setApart] = useState(null), [caret, setCaret] = useState(0);
  const base = useMemo(() => ({ ...defaultsFor(list, date), ...extra }), [list, date, extra]), many = linesOf(text).length > 1;
  const p = useMemo(() => (text.trim() && !many ? parseLine(text, { skip }) : null), [text, skip, many]), rows = useMemo(() => (many ? parseMany(text) : []), [text, many]);
  const data = mix(base, p?.data, over), split = p?.split && (apart ?? p.apart), tok = focus && !many ? tokenAt(text, caret) : null, live = focus || !!text;
  useEffect(() => { if (auto) setTimeout(() => ta.current?.focus(), 80); }, []);
  useEffect(() => { setOver({}); }, [list, date]);
  useLayoutEffect(() => { const el = ta.current; if (!el) return; el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 168) + 'px'; }, [text]);
  const type = (v) => { if (v) setSaid(null); setSkip((s) => shift(s, text, v)); setText(v); if (!v) { setOver({}); setSkip([]); setApart(null); } };
  const submit = () => {
    const l = many ? rows.map((r) => ({ title: r.title, data: mix(base, r.data, over), done: r.done })) : split ? p.split.map((r) => ({ title: r.title, data: mix(base, r.data, over) })) : p ? [{ title: p.title, data }] : []; if (!l.length || !l[0].title) return;
    const ids = saveTasks(l); setText(''); setSkip([]); setOver({}); setApart(null); ta.current?.focus(); setSaid(onAdded?.(ids) || null);
    if (l.length > 1) toast(`加了 ${l.length} 件`, { undo: true });
  };
  const key = (e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } else if (e.key === 'Escape' && !text) e.target.blur(); };
  // 點別的地方時膠囊列晚一點才收：馬上收的話下面整片會往上跳，那一下就點不到原本要點的東西（blur）
  // 拿掉膠囊：句子裡的字放回標題，清單帶的就不要了
  const drop = (f, fields = [f]) => { const ms = (p?.marks || []).filter((m) => fields.includes(m.field)); if (ms.length) setSkip((s) => [...s, ...ms.map((m) => [m.from, m.to])]); setOver((o) => ({ ...Object.fromEntries(Object.entries(o).filter(([k]) => !fields.includes(k))), ...Object.fromEntries(fields.filter((k) => has(base[k])).map((k) => [k, k === 'tags' ? [] : null])) })); };
  const put = (x) => setOver((o) => ({ ...o, ...x }));
  return html`<div class=${cx('tk-new', live && 'is-lit')} onFocusCapture=${() => { clearTimeout(blur.current); setFocus(true); }} onBlurCapture=${(e) => { if (e.currentTarget.contains(e.relatedTarget)) return; clearTimeout(blur.current); blur.current = setTimeout(() => { setFocus(false); setSaid(null); }, 240); }}>
    <div class="tk-new-l"><${Icon} n="plus" /><div class="tk-new-t"><div class="tk-new-hl" aria-hidden="true">${hl(text, p?.marks || [])}</div><textarea ref=${ta} rows="1" value=${text} placeholder=${placeholder} aria-label="新增待辦" enterkeyhint="done" autocomplete="off" onInput=${(e) => { type(e.target.value); setCaret(e.target.selectionStart); }} onKeyUp=${(e) => setCaret(e.target.selectionStart)} onClick=${(e) => setCaret(e.target.selectionStart)} onKeyDown=${key} /></div>
      ${text.trim() && html`<button type="button" class="tk-new-go" onClick=${submit}>${many || split ? `加 ${many ? rows.length : p.split.length} 件` : '加入'}</button>`}</div>
    ${live && html`<div class="tk-new-c" onMouseDown=${(e) => { if (e.target.closest('button') && !e.target.closest('input')) e.preventDefault(); }}>${said && html`<small class="tk-new-n" role="status">${said.text}${said.run && html`<button type="button" onClick=${said.run}>看看</button>`}</small>`}${tok ? html`<${Hints} tok=${tok} onPick=${(s) => { const v = text.slice(0, tok.from) + s + ' ' + text.slice(tok.to); type(v); setCaret(tok.from + s.length + 1); requestAnimationFrame(() => { ta.current?.focus(); ta.current?.setSelectionRange(tok.from + s.length + 1, tok.from + s.length + 1); }); }} />` : html`<${Pills} data=${data} base=${base} put=${put} drop=${drop} many=${many} />`}
      ${p?.split && html`<button type="button" class=${cx('cz-chip', split && 'is-on')} aria-pressed=${!!split} onClick=${() => setApart(!split)}><${Icon} n="arrows-split" /><span>拆成 ${p.split.length} 件</span></button>`}</div>`}
  </div>`;
}
// 「明天」「下午」「三點」緊接著就畫成一塊，不然接縫的底色會疊深
const joined = (marks) => { const out = []; for (const m of marks) { const last = out[out.length - 1]; if (last && m.from <= last.to) last.to = Math.max(last.to, m.to); else out.push({ from: m.from, to: m.to }); } return out; };
const hl = (text, marks) => { const out = []; let i = 0; for (const m of joined(marks)) { out.push(text.slice(i, m.from), html`<mark key=${m.from}>${text.slice(m.from, m.to)}</mark>`); i = m.to; } out.push(text.slice(i) + '\u200b'); return out; };

function Hints({ tok, onPick }) {
  const q = tok.q.toLowerCase(), f = (l) => l.filter((x) => found(x, q)).slice(0, 8), list = tok.sign === '#' ? f(allTags().map((x) => x[0])) : tok.sign === '@' ? f(store.all('person').map((x) => titleOf(x))) : tok.sign === '+' ? f(L.projects().map((x) => titleOf(x).replace(/\s+/g, ''))) : f(['重要', '高', '低']);
  return list.length ? list.map((x) => html`<button type="button" key=${x} class="cz-chip" onClick=${() => onPick(tok.sign + x)}><span>${tok.sign}${x}</span></button>`) : html`<small class="tk-new-n">${{ '#': '打完空一格，就是新標籤', '@': '打完空一格，就是負責人', '+': '沒有這個專案', '!': '可以打 !重要、!高、!低' }[tok.sign]}</small>`;
}

const Pill = ({ icon, dot, children, on, onClick, onRemove, label }) => html`<span class=${cx('cz-chip tk-pill', !on && 'is-ghost')}><button type="button" class="tk-pill-b" aria-label=${label} onClick=${onClick}>${dot ? html`<i class="cz-dot" style=${{ background: dot }} />` : html`<${Icon} n=${icon} />`}<span>${children}</span></button>${on && onRemove && html`<button type="button" class="cz-chip-x" aria-label=${`拿掉${label}`} onClick=${onRemove}><${Icon} n="x" /></button>`}</span>`;
// 膠囊：有值的顯示值，點了可以改；常用的四樣沒有值也留著，不用記語法
function Pills({ data: d, base, put, drop, many }) {
  const p = d.projectId && store.get(d.projectId), dueKind = !!d.due, DATES = ['due', 'dueTime', 'start', 'plannedAt'];
  const setDay = async (e) => { const v = await pickDate(e.currentTarget, d.due || d.start || null, { clear: false }); if (v) put(dueKind ? { due: v } : { start: v, due: null, ...(d.plannedAt && { plannedAt: atISO(v, timeOf(d.plannedAt)) }) }); };
  const setTime = async (e) => { const v = await pickTime(e.currentTarget, d.dueTime || (d.plannedAt && timeOf(d.plannedAt)) || '', {}); if (v === undefined) return; if (d.due) put({ dueTime: v }); else put({ plannedAt: v ? atISO(d.start, v) : null }); };
  const day = d.due ? `${fmtRelDay(d.due)}${d.dueTime ? '' : '前'}` : d.start ? `${fmtRelDay(d.start)}做` : '日期', time = d.due ? d.dueTime && `${d.dueTime} 前` : d.plannedAt && timeOf(d.plannedAt);
  return html`<${Pill} icon="calendar-blank" label="日期" on=${!!(d.due || d.start)} onClick=${setDay} onRemove=${() => drop('due', DATES)}>${day}</${Pill}>
    ${time && html`<${Pill} icon="clock" label="時間" on onClick=${setTime} onRemove=${() => put(d.due ? { dueTime: null } : { plannedAt: null })}>${time}</${Pill}>`}
    ${d.repeat && html`<${Pill} icon="repeat" label="重複" on onClick=${() => {}} onRemove=${() => drop('repeat')}>${L.repeatText(d.repeat)}</${Pill}>`}
    ${d.reminders?.length > 0 && html`<${Pill} icon="bell-simple" label="提醒" on onClick=${() => {}} onRemove=${() => drop('reminders')}>${d.reminders[0].offsetMinutes ? `提前 ${fmtDuration(d.reminders[0].offsetMinutes)}` : '時間到提醒'}</${Pill}>`}
    ${d.estimate > 0 && html`<${Pill} icon="hourglass" label="預估" on onClick=${(e) => menu(e.currentTarget, [5, 10, 15, 30, 45, 60, 90, 120, 180].map((m) => ({ label: fmtDuration(m), checked: d.estimate === m, run: () => put({ estimate: m }) })), { title: '大概要多久' })} onRemove=${() => drop('estimate')}>${fmtDuration(d.estimate)}</${Pill}>`}
    ${d.status === 'waiting' && html`<${Pill} icon="hourglass" label="等別人" on onClick=${() => {}} onRemove=${() => put({ status: 'todo', waitingSince: null })}>等別人</${Pill}>`}
    ${d.someday && html`<${Pill} icon="cloud" label="將來也許" on onClick=${() => {}} onRemove=${() => put({ someday: false })}>將來也許</${Pill}>`}
    ${d.assignee && html`<${Pill} icon="user" label="負責人" on onClick=${async (e) => { const o = await pickObject(e.currentTarget, { kinds: ['person'], title: '找一個人' }); if (o) put({ assignee: o.id }); }} onRemove=${() => drop('assignee')}>${L.personName(d.assignee)}</${Pill}>`}
    <${Pill} icon="flag" label="重要性" on=${d.priority && d.priority !== 'normal'} onClick=${(e) => menu(e.currentTarget, ['critical', 'high', 'normal', 'low'].map((v) => ({ label: L.PRI[v], icon: 'flag', checked: (d.priority || 'normal') === v, run: () => put({ priority: v }) })), { title: '重要性' })} onRemove=${() => drop('priority')}>${d.priority && d.priority !== 'normal' ? L.PRI[d.priority] : '重要性'}</${Pill}>
    <${Pill} icon="kanban" dot=${p && (p.color || 'var(--caramel)')} label="專案" on=${!!p} onClick=${(e) => { const l = L.projects(); if (!l.length) toast('還沒有專案，可以到「專案」建立一個'); else menu(e.currentTarget, l.map((x) => ({ label: titleOf(x), icon: 'kanban', checked: x.id === d.projectId, run: () => put({ projectId: x.id, columnId: null }) })), { title: '放進專案' }); }} onRemove=${() => drop('projectId')}>${p ? titleOf(p) : '專案'}</${Pill}>
    ${(d.tags || []).map((t) => html`<${Pill} key=${t} icon="tag" label=${'標籤 ' + t} on onClick=${() => {}} onRemove=${() => put({ tags: d.tags.filter((x) => x !== t) })}>${t}</${Pill}>`)}
    ${!(d.tags || []).length && html`<${Pill} icon="tag" label="標籤" onClick=${(e) => popover(e.currentTarget, () => html`<${TagBox} value=${d.tags || []} onChange=${(tags) => put({ tags })} />`, { width: 260 })}>標籤</${Pill}>`}`;
}
function TagBox({ value, onChange }) { const [v, set] = useState(value); return html`<div class="cz-pad"><${TagField} value=${v} onChange=${(x) => { set(x); onChange(x); }} suggest=${allTags().slice(0, 8).map((x) => x[0])} /></div>`; }
