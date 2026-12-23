// 整理一則：上面是內容（可以改），下面選它該去哪裡。右邊的詳細、一則一則整理共用這一份。
import { html, useState, useEffect, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, tools } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { today, addDays, startOfWeek, weekday, fmtRelDay, fmtAgo, addMinutes, atISO, timeOf } from '../../core/time.mjs';
import { Icon, Btn, Chip, Input, Field, Select, TimeField, DurationField, TagField, Skeleton, cx, menu, toast, pickDate, useLatest, matchKey, inField, hasLayer } from '../../core/ui.mjs';
import { SchemaForm } from '../../core/ui/toolform.mjs';
import { BlockView } from '../../editor/view.mjs';
import { folders, filesBlocks } from '../notes/data.mjs';
import { Grow } from '../tasks/parts.mjs';
import { TO, FROM, guess, others, baseArgs, wordsOf, linkOf, hostOf, pathOf, send, keep, toss, snooze, laterItems, faceOf } from './data.mjs';

// ── 內容 ──
export function Content({ o, big, readOnly }) {
  const blocks = useMemo(() => filesBlocks(o.files || []), [o.files]), link = linkOf(o), text = wordsOf(o), bare = link && text === link;
  const save = (v) => store.update(o.id, { title: '', content: v }, { label: '修改', merge: 'inbox' + o.id });
  return html`<div class=${cx('ib-c', big && 'is-big', big && text.length > 70 && 'is-long')}>${!bare && (readOnly ? html`<p class="ib-tx">${text}</p>` : (text || !blocks.length) && html`<${Grow} class="ib-tx" value=${text} onInput=${save} label="內容" placeholder="沒有文字" />`)}${blocks.length > 0 && html`<${BlockView} blocks=${blocks} compact />`}${link && html`<a class="ib-link" href=${link} target="_blank" rel="noopener noreferrer"><${Icon} n="link-2" /><span><b>${hostOf(link)}</b><small>${pathOf(link) || '/'}</small></span><${Icon} n="arrow-up-right" /></a>`}<p class="ib-by">${fmtAgo(o.createdAt)}${o.from && FROM[o.from] ? '・' + FROM[o.from] : ''}</p></div>`;
}

// ── 各自要填的格子 ──
const Days = ({ value, onChange }) => { const T = today(), l = [['今天', T], ['明天', addDays(T, 1)], weekday(T) < 6 && ['週末', addDays(startOfWeek(T), 5)]].filter(Boolean), own = value && !l.some(([, d]) => d === value); return html`<div class="ib-days">${l.map(([n, d]) => html`<${Chip} key=${d} on=${value === d} onClick=${() => onChange(value === d ? null : d)}>${n}</${Chip}>`)}<${Chip} icon="calendar" on=${!!own} onClick=${async (e) => { const d = await pickDate(e.currentTarget, value || null, { quick: false }); if (d !== undefined) onChange(d); }}>${own ? fmtRelDay(value) : '選日期'}</${Chip}></div>`; };
function Clash({ a }) {
  const [hit, set] = useState(null); useEffect(() => { let on = true; set(null); if (!a.date || !a.start) return; import('../calendar/tools.mjs').then((m) => { const s = atISO(a.date, a.start); return m.clashes({ startAt: s, endAt: a.end ? atISO(a.date, a.end) : addMinutes(s, a.durationMin || 60) }); }).then((l) => on && set(l[0] || null), () => {}); return () => { on = false; }; }, [a.date, a.start, a.end, a.durationMin]);
  return hit && html`<p class="ib-hit"><${Icon} n="triangle-alert" />和「${titleOf(hit.with.event)}」重疊（${timeOf(hit.with.startAt)} – ${timeOf(hit.with.endAt)}）</p>`;
}
function Fields({ to, a, set, o, tool }) {
  const put = (p) => set({ ...a, ...p });
  if (to === 'task') { const ps = store.all('project', { archived: false }).filter((p) => p.status !== 'done'); return html`<${Field} label="要做什麼"><${Input} value=${a.title} onInput=${(title) => put({ title })} aria-label="待辦的名稱" /></${Field}><${Field} label="什麼時候"><div class="ib-when"><${Days} value=${a.due} onChange=${(due) => put({ due, ...(!due && { dueTime: null }) })} />${a.due && html`<${TimeField} size="s" value=${a.dueTime} onChange=${(dueTime) => put({ dueTime })} placeholder="幾點前" />`}</div></${Field}>${ps.length > 0 && html`<${Field} label="專案"><${Select} label="專案" value=${a.project || ''} options=${[{ v: '', label: '不放' }, ...ps.map((p) => ({ v: p.id, label: titleOf(p) }))]} onChange=${(project) => put({ project: project || null })} /></${Field}>`}`; }
  if (to === 'event') return html`<${Field} label="名稱"><${Input} value=${a.title} onInput=${(title) => put({ title })} aria-label="日程的名稱" /></${Field}><${Field} label="哪一天"><${Days} value=${a.date} onChange=${(date) => put({ date })} /></${Field}>${!a.allDay && html`<div class="cz-form-2"><${Field} label="幾點開始"><${TimeField} value=${a.start} onChange=${(start) => put({ start, end: null, durationMin: a.durationMin || lenOf(a) })} placeholder="整天" /></${Field}>${a.start && html`<${Field} label="多久"><${DurationField} value=${a.durationMin || lenOf(a)} onChange=${(durationMin) => put({ durationMin, end: null })} /></${Field}>`}</div>`}<${Clash} a=${a} />`;
  if (to === 'note') { const fs = folders.value.list; return html`<${Field} label="標題"><${Input} value=${a.title} onInput=${(title) => put({ title })} placeholder="不寫就用第一句話" aria-label="筆記的標題" /></${Field}>${fs.length > 0 && html`<${Field} label="資料夾"><${Select} label="資料夾" value=${a.folder || ''} options=${[{ v: '', label: '先不放' }, ...fs.map(({ f, depth }) => ({ v: f.id, label: '　'.repeat(depth) + titleOf(f) }))]} onChange=${(folder) => put({ folder: folder || null })} /></${Field}>`}<${Field} label="標籤"><${TagField} value=${a.tags || []} onChange=${(tags) => put({ tags })} /></${Field}>`; }
  const t = tools.get(tool); return t ? html`<${SchemaForm} schema=${{ ...t.params, properties: Object.fromEntries(Object.entries(t.params.properties || {}).filter(([k, s]) => a[k] !== undefined || (t.params.required || []).includes(k) || s.enum)) }} value=${a} onChange=${set} />` : null;
}
const lenOf = (a) => (a.start && a.end ? Math.max(15, (Date.parse(`2000-01-01T${a.end}`) - Date.parse(`2000-01-01T${a.start}`)) / 60000) : settings.peek('nl.prefs', {}).defaultDuration || 60);
// 留白的欄位不送
const tidy = (a) => Object.fromEntries(Object.entries(a).filter(([, v]) => v != null && v !== ''));

/** 選去處＋做決定。gone(怎麼了, {undoId, ids})：這一則處理完了 */
export function Decide({ o, gone, keys, onDest }) {
  const g = guess(o), alt = others(o), [pick, setPick] = useState(null), [args, setArgs] = useState({}), [busy, setBusy] = useState(false), body = [o.content, o.title].join('|');
  useEffect(() => { setPick(null); setArgs({}); }, [o.id]);
  // 沒選過就跟著猜的走；內容改了，還沒動過的欄位也跟著更新
  const cur = pick || g, id = cur && (cur.to === 'tool' ? 'tool:' + cur.tool : cur.to), base = useMemo(() => (!cur ? {} : { ...(TO[cur.to] ? baseArgs(o, cur.to) : {}), ...(cur.args || {}) }), [id, cur, body]), a = { ...base, ...(args[id] || {}) }, set = (next) => setArgs((m) => ({ ...m, [id]: Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== base[k])) }));
  const choose = (x) => { setPick(x); onDest?.(x); }, to = (k) => choose(g?.to === k ? g : { to: k, args: k === 'event' && g?.args?.due ? { date: g.args.due, start: g.args.dueTime } : k === 'task' && g?.args?.date ? { due: g.args.date } : {} });
  const [name, icon] = cur ? faceOf(cur) : ['', ''], need = cur?.to === 'event' && !a.date ? '先選哪一天' : (cur?.to === 'task' || cur?.to === 'event') && !(a.title || '').trim() ? '先寫名稱' : '';
  const go = async () => { if (busy || !cur || need) return; setBusy(true); try { const r = await send(o, { ...cur, args: { ...tidy(cur.to === 'event' && !a.start ? { ...a, allDay: true } : a), ...(cur.to === 'note' && { title: a.title || '' }) } }); gone(r.message, r); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  const act = { go, keep: () => { keep([o.id]); gone('留著了', { undoId: store.lastTx, how: 'keep' }); }, toss: () => { toss([o.id]); gone('丟掉了', { undoId: store.lastTx, how: 'toss' }); }, later: (e) => menu(e?.currentTarget || document.querySelector('.ib-later'), [...laterItems().map((x) => ({ label: x.label, icon: x.icon, hint: x.hint, run: () => { snooze([o.id], x.at); gone(`${x.label}再拿出來`, { undoId: store.lastTx, how: 'later' }); } })), { label: '選日期…', icon: 'calendar', run: async () => { const d = await pickDate(null, null, { quick: false, clear: false }); if (d) { snooze([o.id], atISO(d, '09:00')); gone(`${fmtRelDay(d)}再拿出來`, { undoId: store.lastTx, how: 'later' }); } } }], { title: '什麼時候再看' }), to };
  const live = useLatest({ act, keys });
  useEffect(() => { if (!keys) return; const h = (e) => { if (e.isComposing || e.defaultPrevented || hasLayer()) return; const { act: x } = live.current; if (matchKey(e, 'mod+enter')) { e.preventDefault(); x.go(); return; } if (inField(e.target) || e.metaKey || e.ctrlKey || e.altKey) return; const f = { 1: () => x.to('task'), 2: () => x.to('event'), 3: () => x.to('note'), 4: x.keep, 5: () => x.later(), 6: x.toss, Enter: x.go }[e.key]; if (f && !(e.key === 'Enter' && e.target.closest?.('button,a'))) { e.preventDefault(); f(); } }; document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, [!!keys]);
  if (!cur) return html`<${Skeleton} lines=${3} />`;
  return html`<div class="ib-d"><div class="ib-to" role="radiogroup" aria-label="放到哪裡">${Object.entries(TO).filter(([k]) => tools.has('create_' + k)).map(([k, [n, ic, tone]], i) => html`<button type="button" role="radio" key=${k} aria-checked=${cur.to === k} class=${cx('t-' + tone, cur.to === k && 'is-on')} onClick=${() => to(k)}><${Icon} n=${ic} /><span>${n}</span>${keys && html`<kbd>${i + 1}</kbd>`}</button>`)}${alt.length > 0 && html`<button type="button" role="radio" aria-checked=${cur.to === 'tool'} class=${cx('t-caramel', cur.to === 'tool' && 'is-on')} onClick=${(e) => menu(e.currentTarget, alt.map((x) => ({ label: x.name, icon: x.icon, checked: cur.tool === x.tool, run: () => choose(x) })), { title: '還可以放到' })}><${Icon} n=${cur.to === 'tool' ? icon : 'ellipsis'} /><span>${cur.to === 'tool' ? name : '其他'}</span></button>`}</div>
    ${(cur.past || cur.ask) && html`<p class="ib-hit"><${Icon} n=${cur.past ? 'clock' : 'circle-question-mark'} />${cur.past ? `原本說的是${fmtRelDay(cur.past)}，已經過了` : cur.ask}</p>`}<div class="ib-f" key=${id}><${Fields} to=${cur.to} a=${a} set=${set} o=${o} tool=${cur.tool} /></div>
    <${Btn} kind="primary" size="l" block icon=${icon} busy=${busy} disabled=${!!need} onClick=${go}>${need || (cur.to === 'note' ? '存成筆記' : `放進${name}`)}</${Btn}>
    <div class="ib-or"><${Btn} kind="plain" class="ib-later" icon="clock" onClick=${act.later}>晚點再看</${Btn}><${Btn} kind="plain" icon="bookmark" onClick=${act.keep}>留著</${Btn}><${Btn} kind="plain" icon="trash" onClick=${act.toss}>丟掉</${Btn}></div></div>`;
}
