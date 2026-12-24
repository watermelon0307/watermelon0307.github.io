// .ics 匯入與匯出。匯入先看清單、認得出已經有的。
// 匯出有兩種用途，畫面會先問：給別人看的照「誰看得到」寫、不帶提醒和參加的人；給自己用的寫完整內容、帶鬧鐘，加進手機後網頁關著也會響。
import { html, useState, useMemo, useRef } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { calTz, occurrences } from '../../../core/agenda.mjs';
import { today, addDays } from '../../../core/time.mjs';
import { filesOf, connections, serviceOf } from '../../../connect/index.mjs';
import { parseICS, toICS, uidOf } from '../../../cal/ics.mjs';
import { forOthers, isHidden } from '../../../cal/share.mjs';
import { sheet, Btn, Check, Chip, Field, Area, Seg, Select, Toggle, Icon, IconBtn, DateField, Note, pickFiles, download, toast, useFileDrop, loadCSS } from '../../../core/ui.mjs';
import { sayWhen, sayRepeat } from '../create/words.mjs';
import { hiddenLine, HiddenNote, liveOf } from '../extras/who.mjs';
import { sigOf, FIELDS } from './run.mjs';

loadCSS(new URL('../make.css', import.meta.url).href);
// ---------- 讀 ----------
const pick = (e) => Object.fromEntries(FIELDS.filter((k) => e[k] !== undefined).map((k) => [k, e[k]]));
export function readICS(data) {
  if (typeof data === 'string' && !/BEGIN:VCALENDAR/i.test(data)) { if (/BEGIN:VEVENT/i.test(data)) data = `BEGIN:VCALENDAR\nVERSION:2.0\n${data}\nEND:VCALENDAR`; else throw new Error('這不是行事曆檔。.ics 檔的開頭會是 BEGIN:VCALENDAR。'); }
  const r = parseICS(data, { tz: calTz() }), mine = store.all('event'), byUid = new Map(mine.map((e) => [uidOf(e), e])), bySig = new Map(mine.map((e) => [sigOf(e), e]));
  const rows = r.events.map((event) => { const twin = byUid.get(uidOf(event)) || bySig.get(sigOf(event)) || mine.find((e) => e.title === event.title && Date.parse(e.startAt) === Date.parse(event.startAt)) || null; return { event, twin, kind: !twin ? 'new' : sigOf(twin) === sigOf(event) ? 'same' : 'changed' }; });
  return { name: r.name, rows, tasks: r.tasks || [], warnings: r.warnings || [] };
}
export function addRows(rows, { calendarId, tasks = [], source = 'user', label } = {}) {
  const cal = calendarId || settings.peek('cal.main', 'main'); return store.tx(label || `匯入 ${rows.length + tasks.length} 筆`, () => [...rows.map(({ event, twin, kind }) => (kind === 'changed' ? store.update(twin.id, pick(event)) : store.create('event', { ...event, calendarId: cal, source: 'ics' })).id), ...tasks.map((t) => store.create('task', t).id)], { source });
}

// ---------- 寫 ----------
const safe = (s) => (s.replace(/[\\/:*?"<>|\n]+/g, ' ').trim().slice(0, 60) || '日程') + '.ics';
// full＝給自己用的完整內容。回傳的 hidden 是要跟使用者說的那一句：有幾個寫成「忙碌」
export function buildICS({ from, to, id, event, calendars, tasks = false, alarms = true, past = true, full = false } = {}) {
  const one = !!(event || id); let list;
  if (one) list = [event || store.peek(id)].filter(Boolean);
  else { list = from || !past ? [...new Map(occurrences(from || today(), to || addDays(from || today(), 730)).map((o) => [o.event.id, o.event])).values()] : store.all('event').filter((e) => e.status !== 'cancelled'); if (calendars) list = list.filter((e) => calendars.includes(e.calendarId || 'main')); }
  const hidden = full ? '' : !one ? hiddenLine(list) : isHidden(list[0]) ? '這件設成「只有我」，只寫時間和「忙碌」' : '';
  if (!full) list = list.map((e) => forOthers(e, { many: !one }));
  else { if (tasks) list = [...list, ...store.all('task').filter((t) => t.due && t.status !== 'done')]; if (!alarms) list = list.map((e) => (e.event ? { ...e, event: { ...e.event, reminders: [] } } : { ...e, reminders: [] })); }
  const title = list.length === 1 ? titleOf(list[0].event || list[0]) : '日程'; return { list, count: list.length, hidden, name: safe(title), text: list.length ? toICS(list, { name: title, tz: calTz(), share: !full }) : '' };
}
export function saveICS(o) { const r = buildICS(o); if (r.count) download(new Blob([r.text], { type: 'text/calendar;charset=utf-8' }), r.name); return r; }

// ---------- 匯入面板 ----------
export const calendarList = ({ write } = {}) => [{ v: 'main', label: '我的日程' }, ...store.all('calendar').filter((c) => c.id !== 'main' && !(write && c.readonly)).map((c) => ({ v: c.id, label: titleOf(c) }))];
function importICS(args = {}) { return sheet(({ close }) => html`<${ImportICS} args=${args} close=${close} />`, { title: '匯入行事曆檔', sub: 'Google、Apple、Outlook 匯出的 .ics 都可以', size: 'm' }).done; }
function ImportICS({ args, close }) {
  const [got, set] = useState(() => { if (!args.text) return null; try { return readICS(args.text); } catch { return null; } }), [err, setErr] = useState(''), [off, setOff] = useState([]), [text, setText] = useState(''), [cal, setCal] = useState(settings.peek('cal.main', 'main')), [tasks, setTasks] = useState(true), ref = useRef();
  const read = (data) => { try { const r = readICS(data); if (!r.rows.length && !r.tasks.length) throw new Error('這個檔案裡沒有日程。'); setErr(''); setOff([]); set(r); } catch (e) { setErr(e.message); } };
  const many = async (files) => { const l = [...files].filter((f) => f.size < 20e6); if (!l.length) return; try { const parts = await Promise.all(l.map(async (f) => readICS(new Uint8Array(await f.arrayBuffer())))); setErr(''); setOff([]); set({ name: parts[0].name, rows: parts.flatMap((p) => p.rows), tasks: parts.flatMap((p) => p.tasks), warnings: parts.flatMap((p) => p.warnings) }); } catch (e) { setErr(/calendar|行事曆/i.test(e.message) ? e.message : `讀不出來：${e.message}`); } };
  useFileDrop(ref, ({ files, text: t }) => (files?.length ? many(files) : t && read(t)));
  if (!got) return html`<div class="cm-panel" ref=${ref}><${Btn} size="l" icon="file-up" block onClick=${async () => many(await pickFiles({ accept: '.ics,text/calendar', multiple: true }))}>選 .ics 檔</${Btn}>
    <${Field} label="或貼上內容" error=${err}><${Area} rows=${4} max=${220} value=${text} placeholder="BEGIN:VCALENDAR…" onInput=${setText} /></${Field}>
    <footer class="cm-foot"><${Btn} kind="primary" size="l" block disabled=${!text.trim()} onClick=${() => read(text)}>看看有哪些</${Btn}></footer></div>`;
  const live = got.rows.map((r, i) => ({ ...r, i })), same = live.filter((r) => r.kind === 'same'), rows = live.filter((r) => r.kind !== 'same'), on = rows.filter((r) => !off.includes(r.i)), n = on.length + (tasks ? got.tasks.length : 0);
  const save = () => { const ids = addRows(on, { calendarId: cal, tasks: tasks ? got.tasks : [], label: `匯入「${got.name || '行事曆檔'}」` }); toast(`已匯入 ${ids.length} 筆`, { undo: true, icon: 'calendar-check' }); close(ids); };
  return html`<div class="cm-panel" ref=${ref}>${same.length > 0 && html`<p class="cm-ok"><${Icon} n="circle-check" />${same.length} 個已經有一樣的，不會重複加入</p>`}${got.warnings.slice(0, 2).map((w) => html`<p key=${w} class="cm-ok is-full"><${Icon} n="triangle-alert" />${w}</p>`)}
    ${rows.length > 0 && html`<div class="cm-many"><header><b>${rows.length} 個可以加入</b><${Btn} size="s" kind="plain" onClick=${() => setOff(on.length ? rows.map((r) => r.i) : [])}>${on.length ? '全部不選' : '全選'}</${Btn}></header>${rows.slice(0, 200).map((r) => html`<label key=${r.i} class="cm-one is-2"><${Check} on=${!off.includes(r.i)} label=${r.event.title} onChange=${(v) => setOff(v ? off.filter((x) => x !== r.i) : [...off, r.i])} /><span><b>${r.event.title || '未命名'}</b><small>${sayWhen(r.event)}${r.event.recurrence ? `・${sayRepeat(r.event.recurrence)}` : ''}</small>${r.kind === 'changed' && html`<small class="cm-warn"><${Icon} n="refresh-cw" />會更新原本的（現在是 ${sayWhen(r.twin)}）</small>`}</span></label>`)}${rows.length > 200 && html`<p class="cm-tip">還有 ${rows.length - 200} 個沒有列出來，會照選的一起加入。</p>`}</div>`}
    ${got.tasks.length > 0 && html`<${Field} row label=${`裡面還有 ${got.tasks.length} 個待辦`}><${Toggle} on=${tasks} label="待辦也一起匯入" onChange=${setTasks} /></${Field}>`}${rows.length > 0 && html`<${Field} label="放進哪個行事曆"><${Select} label="放進哪個行事曆" value=${cal} options=${calendarList({ write: true })} onChange=${setCal} /></${Field}>`}
    <footer class="cm-foot"><${IconBtn} n="arrow-left" label="換一個檔案" onClick=${() => { set(null); setErr(''); }} /><${Btn} kind="primary" size="l" block disabled=${!n} onClick=${save}>${n ? `加入 ${n} 筆` : rows.length ? '勾選要加入的' : '都已經有了'}</${Btn}></footer></div>`;
}

// ---------- 匯出面板 ----------
const mobile = () => /iphone|ipad|android/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function exportICS(args = {}) { return sheet(({ close }) => html`<${ExportICS} args=${args} close=${close} />`, { title: args.event ? '加進手機行事曆' : '匯出日程', sub: args.event ? titleOf(args.event.event) : '手機、Google、Apple、Outlook 都能讀', size: 's' }).done; }
function ExportICS({ args, close }) {
  const o = args.event && liveOf(args.event), [who, setWho] = useState(args.full === undefined ? null : args.full ? 'me' : 'others'), full = who === 'me', [span, setSpan] = useState('next'), [from, setFrom] = useState(today()), [to, setTo] = useState(addDays(today(), 30)), [alarms, setAlarms] = useState(true), [tasks, setTasks] = useState(false), all = calendarList(), [cals, setCals] = useState(args.calendars || all.map((c) => c.v)), [all1, setAll1] = useState(true), [note, setNote] = useState(null);
  const series = !!o?.event.recurrence, r = useMemo(() => buildICS(o ? { event: series && all1 ? o.event : o, alarms, full } : { full, from: span === 'all' ? undefined : span === 'next' ? today() : from, to: span === 'pick' ? to : undefined, past: span === 'all', calendars: cals, tasks, alarms }), [span, from, to, alarms, tasks, cals, all1, full, o]);
  const bells = (o ? [o.event] : r.list).filter((e) => e.reminders?.length).length, file = () => new File([r.text], r.name, { type: 'text/calendar' }), can = (() => { try { return !!navigator.canShare?.({ files: [new File(['x'], 'a.ics', { type: 'text/calendar' })] }); } catch { return false; } })(), places = connections.value.filter((c) => serviceOf(c.service)?.files && c.allow?.includes('update'));
  const share = async () => { try { await navigator.share({ files: [file()], title: r.name }); close(true); } catch (e) { if (e.name !== 'AbortError') { save(); } } }, save = () => { download(file(), r.name); setNote('下載好了。打開這個檔案，選「加入行事曆」就完成。'); };
  const put = async (c) => { try { await filesOf(c.id).put(`芝芝/${r.name}`, file(), { overwrite: true }); toast(`已存到「${c.name}」`, { icon: 'circle-check' }); close(true); } catch (e) { setNote(e.message); } };
  return html`<div class="cm-panel"><${Field} label="這一份給誰用" hint=${{ me: '備註、提醒、參加的人都會寫進去，不要傳給別人。', others: '不帶提醒和參加的人。' }[who] || '給別人看的，設成「只有我」的只會寫時間和「忙碌」。'}><${Seg} block label="這一份給誰用" value=${who} onChange=${setWho} options=${[{ v: 'me', label: '我自己用' }, { v: 'others', label: '給別人看' }]} /></${Field}>
    ${!o && html`<${Seg} block label="哪段時間" value=${span} onChange=${setSpan} options=${[{ v: 'next', label: '今天起' }, { v: 'all', label: '全部' }, { v: 'pick', label: '選日期' }]} />${span === 'pick' && html`<div class="cm-three is-2"><${DateField} value=${from} clear=${false} label="從" onChange=${setFrom} /><${DateField} value=${to} min=${from} clear=${false} label="到" onChange=${setTo} /></div>`}
      ${all.length > 1 && html`<${Field} label="哪些行事曆"><div class="cz-chips">${all.map((c) => html`<${Chip} key=${c.v} on=${cals.includes(c.v)} onClick=${() => setCals(cals.includes(c.v) ? cals.filter((x) => x !== c.v) : [...cals, c.v])}>${c.label}</${Chip}>`)}</div></${Field}>`}`}
    ${series && html`<${Seg} block label="要加入哪幾次" value=${all1 ? 'all' : 'one'} onChange=${(v) => setAll1(v === 'all')} options=${[{ v: 'all', label: '每一次' }, { v: 'one', label: '只有這次' }]} />`}
    ${full && html`<${Field} row label="帶著鬧鐘" hint=${alarms && !bells && o ? '這個日程還沒有設提醒' : '加進手機行事曆後，芝芝關著也會響'}><${Toggle} on=${alarms} label="帶著鬧鐘" onChange=${setAlarms} /></${Field}>${!o && html`<${Field} row label="有期限的待辦也放進去"><${Toggle} on=${tasks} label="有期限的待辦也放進去" onChange=${setTasks} /></${Field}>`}`}
    ${who === 'others' && o && html`<${HiddenNote} o=${o} />`}${who === 'others' && !o && r.hidden && html`<p class="cm-ok is-full"><${Icon} n="lock" />${r.hidden}</p>`}
    ${note && html`<${Note}>${note}</${Note}>`}${!note && mobile() && html`<p class="cm-tip">在下一個畫面選「行事曆」，或存成檔案再點開。</p>`}
    <footer class="cm-foot">${can && mobile() ? html`<${IconBtn} n="download" label="存成檔案" disabled=${!r.count || !who} onClick=${save} /><${Btn} kind="primary" size="l" block disabled=${!r.count || !who} onClick=${share}>${r.count && !who ? '先選給誰用' : o ? '加進行事曆' : `傳出 ${r.count} 個`}</${Btn}>` : html`<${Btn} kind="primary" size="l" block icon=${who && r.count ? 'download' : undefined} disabled=${!r.count || !who} onClick=${save}>${!r.count ? '這段時間沒有日程' : !who ? '先選給誰用' : o ? '下載 .ics 檔' : `下載 ${r.count} 個日程`}</${Btn}>`}</footer>
    ${!o && who && places.length > 0 && html`<div class="cz-chips">${places.map((c) => html`<${Chip} key=${c.id} class="is-ghost" icon="cloud-upload" onClick=${() => put(c)}>存到${c.name}</${Chip}>`)}</div>`}</div>`;
}
export { importICS as import, exportICS as export };
