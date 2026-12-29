// 行事曆圖層：自己的、匯入的、訂閱的。勾掉就先不顯示；訂閱來的只能看，改的人是對方。
// 訂閱網址常常等於一把鑰匙（拿到的人都看得到內容），所以放 Secret Manager，物件裡只留主機名稱。
import { html, useState, useRef, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { secrets } from '../../core/secrets.mjs';
import { titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { nowISO, addMinutes, fmtAgo, dateOf, fmtShort, today, addDays } from '../../core/time.mjs';
import { calTz, occurrences } from '../../core/agenda.mjs';
import { Icon, IconBtn, Btn, Field, Input, Select, Toggle, Options, ColorDots, cx, sheet, menu, toast, confirm, pickFiles, download, usePress, useAsync, DateField, COLORS } from '../../core/ui.mjs';
import { showMain, showTasks } from './item.mjs';

const feedKey = (id) => 'calendar.feed.' + id, nextColor = () => { const used = new Set(store.all('calendar').map((c) => c.color)), l = COLORS.filter(([, c]) => !used.has(c)); return (l[3] || l[0] || COLORS[3])[1]; };

// ── 側欄（手機在「更多」裡）──
export function LayerList() {
  const list = store.all('calendar').slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const Item = ({ on, set, name, color, icon, sub, more }) => { const p = usePress(more && ((at) => menu(at, more(), { title: name })), () => set(!on)); return html`<div class=${cx('ca-lay-i', on && 'is-on')} style=${{ '--c': color }}><button type="button" role="checkbox" aria-checked=${on} ...${p}><i>${on && html`<${Icon} n=${icon || 'check'} />`}</i><span>${name}${sub && html`<small>${sub}</small>`}</span></button>${more && html`<${IconBtn} n="dots-three" size="s" label=${`「${name}」的更多`} onClick=${(e) => menu(e.currentTarget, more(), { title: name })} />`}</div>`; };
  return html`<div class="ca-lay-l"><${Item} name="我的日程" color="var(--sea)" on=${showMain()} set=${(v) => settings.set('cal.show.main', v)} />${!settings.get('modules.off', []).includes('tasks') && html`<${Item} name="待辦" color="var(--cheese)" on=${showTasks()} set=${(v) => settings.set('cal.show.tasks', v)} />`}
    ${list.map((c) => html`<${Item} key=${c.id} name=${titleOf(c)} color=${c.color || 'var(--cocoa)'} on=${!c.hidden} set=${(v) => store.update(c.id, { hidden: !v }, { undo: false })} sub=${c.feed ? (c.feed.error ? '更新失敗' : c.feed.at ? `${fmtAgo(c.feed.at)}更新` : '還沒更新') : ''} more=${() => layerMenu(c)} />`)}
    <button type="button" class="ca-lay-a" onClick=${(e) => menu(e.currentTarget, addMenu())}><${Icon} n="plus" />加行事曆</button></div>`;
}
export const addMenu = () => [{ label: '新的行事曆', icon: 'calendar-plus', hint: '例如課表、家人', run: () => editLayer() }, { label: '訂閱網址', icon: 'rss', hint: 'Google、學校、節日', run: () => openSubscribe() }, { label: '從其他日曆帶入', icon: 'calendar', run: async () => (await import('./remote.mjs')).remoteCalendar() }, { label: '匯入檔案', icon: 'import', hint: '.ics', run: () => importFile() }];
const layerMenu = (c) => [
  { label: '改名稱和顏色', icon: 'pencil-simple', run: () => editLayer(c) }, { label: '只看這個', icon: 'eye', run: () => store.tx('只看這個', () => { settings.set('cal.show.main', false); settings.set('cal.show.tasks', false); for (const x of store.all('calendar')) store.update(x.id, { hidden: x.id !== c.id }); }, { undo: false }) },
  c.feed && { label: '現在更新', icon: 'refresh-cw', run: async () => { try { const r = await refresh(c.id, true); toast(r.changed ? `更新了 ${r.changed} 個日程` : '已經是最新的'); } catch (e) { toast(e.message, { tone: 'bad' }); } } }, { label: '存成行事曆檔', icon: 'download-simple', run: () => exportICS({ ids: [c.id] }) }, '-', { label: c.feed ? '取消訂閱' : '刪除行事曆', icon: 'trash', danger: true, run: () => removeLayer(c) }
];
export function editLayer(c) {
  return sheet(({ close }) => html`<${LayerForm} c=${c} close=${close} />`, { title: c ? '改行事曆' : '新的行事曆', center: true, size: 's' }).done;
}
function LayerForm({ c, close }) {
  const [name, setName] = useState(c ? titleOf(c) : ''), [color, setColor] = useState(c?.color || nextColor()), r = useRef();
  const save = (e) => { e.preventDefault(); if (!name.trim()) { r.current?.focus(); return; } const o = c ? store.update(c.id, { title: name.trim(), color }, { label: '改行事曆' }) : store.create('calendar', { title: name.trim(), color }, { label: `新增行事曆「${name.trim()}」` }); close(o?.id); };
  return html`<form class="cz-form" onSubmit=${save}><${Input} inputRef=${r} auto value=${name} onInput=${setName} placeholder="例如：課表、家人、社團" aria-label="名稱" /><${ColorDots} value=${color} onChange=${setColor} /><footer class="ca-f"><span class="sp" /><${Btn} kind="plain" onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" type="submit">${c ? '儲存' : '建立'}</${Btn}></footer></form>`;
}
async function removeLayer(c) {
  const n = store.all('event').filter((e) => e.calendarId === c.id).length, name = titleOf(c);
  if (!(await confirm({ title: c.feed ? `取消訂閱「${name}」？` : `刪除「${name}」？`, text: c.feed ? `這 ${n} 個日程會從這裡消失，原本的行事曆不受影響。` : n ? `裡面的 ${n} 個日程會一起移到垃圾桶。` : '裡面沒有日程。', ok: c.feed ? '取消訂閱' : '刪除', danger: true }))) return;
  if (c.feed) { store.tx(`取消訂閱「${name}」`, () => { for (const e of store.all('event').filter((x) => x.calendarId === c.id)) store.destroy(e.id); store.destroy(c.id); }, { undo: false }); await secrets.remove(feedKey(c.id)); toast(`取消訂閱「${name}」`); return; }
  store.tx(`刪除行事曆「${name}」`, () => { for (const e of store.all('event').filter((x) => x.calendarId === c.id)) store.remove(e.id); store.remove(c.id); }); toast(`刪除「${name}」`, { undo: true, icon: 'trash' });
}

// ── 訂閱 ──
const PRESET = [['Google 日曆', '電腦版設定 → 選一個日曆 → 整合日曆 → iCal 格式的私人網址'], ['Apple iCloud', '行事曆 → 分享 → 公開行事曆 → 拷貝連結'], ['Outlook', '設定 → 共用行事曆 → 發佈 → ICS 連結']];
export function openSubscribe(url = '') { return sheet(({ close }) => html`<${Subscribe} first=${url} close=${close} />`, { title: '訂閱行事曆', center: true, size: 'm' }); }
function Subscribe({ first, close }) {
  const [url, setUrl] = useState(first), [busy, setBusy] = useState(false), [err, setErr] = useState(null), [got, setGot] = useState(null), [name, setName] = useState(''), [color, setColor] = useState(nextColor());
  const read = async (e, relay) => { e?.preventDefault(); if (!url.trim()) return; setBusy(true); setErr(null); try { const r = await fetchFeed(url, relay); setGot({ ...r, relay: !!relay }); setName(r.name || new URL(r.url).hostname); if (r.color) setColor(r.color); } catch (x) { setErr(x); } setBusy(false); };
  const add = async () => { setBusy(true); try { const c = store.create('calendar', { title: name.trim() || '訂閱的行事曆', color, readonly: true, feed: { host: new URL(got.url).hostname, relay: got.relay, at: nowISO(), count: got.events.length } }, { undo: false }); await secrets.set(feedKey(c.id), got.url, { hosts: [new URL(got.url).hostname], note: `訂閱「${titleOf(c)}」的網址` }); fill(c.id, got.events); close(c.id); toast(`訂閱了「${titleOf(c)}」，之後會自己更新`, { icon: 'check-circle' }); } catch (x) { setErr(x); setBusy(false); } };
  const relay = useAsync(() => import('../../connect/relay.mjs').then((m) => m.relayUrl()), [])[0], next = got?.events.filter((e) => dateOf(e.startAt) >= today()).sort((a, b) => a.startAt.localeCompare(b.startAt)).slice(0, 3) || [];
  if (got) return html`<div class="cz-form"><p class="ca-sum">讀到 <b>${got.events.length}</b> 個日程${got.skip ? `（半年以前的 ${got.skip} 個沒有放進來）` : ''}</p>${next.length > 0 && html`<ul class="ca-prev">${next.map((e, i) => html`<li key=${i}><b>${fmtShort(dateOf(e.startAt))}</b>${e.title}</li>`)}</ul>`}<${Field} label="名稱"><${Input} value=${name} onInput=${setName} /></${Field}><${ColorDots} value=${color} onChange=${setColor} />${err && html`<p class="ca-err">${err.message}</p>`}<footer class="ca-f"><${Btn} kind="plain" onClick=${() => setGot(null)}>換網址</${Btn}><span class="sp" /><${Btn} kind="primary" busy=${busy} onClick=${add}>訂閱日曆</${Btn}></footer></div>`;
  return html`<form class="cz-form" onSubmit=${read}><${Input} auto type="text" inputmode="url" value=${url} onInput=${setUrl} placeholder="https:// 或 webcal:// 開頭的網址" aria-label="行事曆網址" />
    <p class="cz-dim">網址加密存在這台裝置的密碼箱，只會用來讀這份行事曆。</p>${err && html`<div class="ca-err"><b>${err.message}</b>${err.steps?.length > 0 && html`<ul>${err.steps.map((s, i) => html`<li key=${i}>${s}</li>`)}</ul>`}${relay ? html`<${Btn} size="s" onClick=${() => read(null, true)}>用自己的轉接再試一次</${Btn}>` : html`<p>多數行事曆網站不讓網頁直接讀。設定一次「自己的轉接」就能訂閱，或先下載檔案再匯入。</p><${Btn} size="s" onClick=${() => { close(); go('#/connect'); }}>設定轉接</${Btn}>　<${Btn} size="s" onClick=${() => { close(); importFile(); }}>改用檔案匯入</${Btn}>`}</div>`}
    ${!err && html`<details class="ca-how"><summary>網址在哪裡找</summary><dl>${PRESET.map(([n, t]) => html`<div key=${n}><dt>${n}</dt><dd>${t}</dd></div>`)}</dl></details>`}
    <footer class="ca-f"><span class="sp" /><${Btn} kind="plain" onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" type="submit" busy=${busy} disabled=${!url.trim()}>讀取</${Btn}></footer></form>`;
}
async function fetchFeed(raw, relay) {
  const u = String(raw).trim().replace(/^webcals?:\/\//i, 'https://'), [{ request }, { parseICS }] = await Promise.all([import('../../connect/http.mjs'), import('../../cal/ics.mjs')]), r = await request(/^https?:/i.test(u) ? u : 'https://' + u, { as: 'bytes', relay, name: '行事曆', timeout: 40 }), d = parseICS(r.data, { tz: calTz() });
  if (!d.events.length) throw new Error(d.warnings[0] || '這個網址裡沒有日程'); const old = addDays(today(), -183), events = d.events.filter((e) => e.recurrence || dateOf(e.endAt || e.startAt) >= old).slice(0, 4000); return { url: /^https?:/i.test(u) ? u : 'https://' + u, name: d.name, color: d.color, events, skip: d.events.length - events.length };
}
// 對方改了什麼就改什麼：同一個 uid 是同一筆，編號由圖層和 uid 算出來，換裝置也對得上
const hash = (s) => { let a = 0x811c9dc5, b = 0x1000193; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ c, 0x5bd1e995) >>> 0; } return a.toString(36) + b.toString(36); };
const CMP = ['title', 'startAt', 'endAt', 'allDay', 'location', 'description', 'url', 'recurrence', 'exceptionDates', 'overrides', 'extraDates', 'status', 'category'];
function fill(id, events) {
  let changed = 0; const old = new Map(store.all('event').filter((e) => e.calendarId === id).map((e) => [e.id, e])), seen = new Set();
  store.tx('更新訂閱', () => {
    for (const e of events) { const x = { ...e, id: `ev_${hash(id + '|' + e.uid)}`, calendarId: id, source: 'feed', reminders: [], tags: e.tags || [] }, was = old.get(x.id); if (seen.has(x.id)) continue; seen.add(x.id); if (!was) { store.create('event', x); changed++; } else if (CMP.some((k) => JSON.stringify(was[k] ?? null) !== JSON.stringify(x[k] ?? null))) { store.update(x.id, Object.fromEntries(CMP.map((k) => [k, x[k] ?? null]))); changed++; } }
    for (const [k] of old) if (!seen.has(k)) { store.destroy(k); changed++; }
  }, { undo: false }); return changed;
}
export async function refresh(id) {
  const c = store.peek(id); if (!c?.feed) return { changed: 0 };
  try { const r = await fetchFeed(await secrets.use(feedKey(id), c.feed.host), c.feed.relay), changed = fill(id, r.events); store.update(id, { feed: { ...c.feed, at: nowISO(), error: null, count: r.events.length } }, { undo: false, keepTime: true }); return { changed }; } catch (e) { store.update(id, { feed: { ...c.feed, error: e.message, tried: nowISO() } }, { undo: false, keepTime: true }); throw e; }
}
// 打開日程時順便更新：每六小時一次，失敗的隔一小時再試，不跳任何提示
export async function refreshStale() { if (!navigator.onLine) return; for (const c of store.all('calendar').filter((x) => x.feed)) { const f = c.feed; if ((f.at && f.at > addMinutes(nowISO(), -360) && !f.error) || (f.error && f.tried > addMinutes(nowISO(), -60))) continue; await refresh(c.id).catch(() => {}); } }

// ── 匯入檔案 ──
export async function importFile(file) {
  const f = file || (await pickFiles({ accept: '.ics,.ical,.ifb,.vcs,text/calendar' }))[0]; if (!f) return null; const [{ parseICS, uidOf }, bytes] = await Promise.all([import('../../cal/ics.mjs'), f.arrayBuffer()]), d = parseICS(new Uint8Array(bytes), { tz: calTz() });
  if (!d.events.length && !d.tasks.length) { toast(d.warnings[0] || '這個檔案裡沒有日程', { tone: 'bad' }); return null; }
  const have = new Set([...store.all('event'), ...store.all('task')].map(uidOf)), near = new Set(store.all('event').map((e) => `${e.startAt && Date.parse(e.startAt)}|${e.title}`)), dup = (e) => have.has(uidOf(e)) || near.has(`${Date.parse(e.startAt)}|${e.title}`);
  return sheet(({ close }) => html`<${Import} d=${d} dup=${dup} name=${d.name || f.name.replace(/\.\w+$/, '')} close=${close} />`, { title: '匯入行事曆', center: true, size: 'm' }).done;
}
function Import({ d, dup, name, close }) {
  const old = useMemo(() => d.events.filter(dup).length, []), [skip, setSkip] = useState(true), [to, setTo] = useState('main'), [title, setTitle] = useState(name), [color, setColor] = useState(d.color || nextColor()), days = d.events.map((e) => dateOf(e.startAt)).sort(), list = skip ? d.events.filter((e) => !dup(e)) : d.events, tasks = d.tasks.filter((t) => !skip || !dup(t)), n = list.length + tasks.length, own = store.all('calendar').filter((c) => !c.readonly);
  const run = () => { let day; store.tx(`匯入 ${n} 個日程`, () => { const cal = to === 'new' ? store.create('calendar', { title: title.trim() || '匯入的行事曆', color }).id : to; for (const e of list) store.create('event', { ...e, id: undefined, calendarId: cal, source: 'import' }); for (const { parentUid, ...t } of tasks) store.create('task', { ...t, id: undefined, source: 'import' }); }); day = list.map((e) => dateOf(e.startAt)).filter((x) => x >= today()).sort()[0]; close(true); toast(`匯入了 ${n} 個`, { undo: true, icon: 'check-circle' }); if (day) go('#/calendar/' + day); };
  return html`<div class="cz-form"><p class="ca-sum">${d.events.length > 0 && html`<b>${d.events.length}</b> 個日程`}${d.tasks.length > 0 && html`${d.events.length ? '、' : ''}<b>${d.tasks.length}</b> 個待辦`}${days.length > 0 && html`<small>${days[0]} 到 ${days.at(-1)}</small>`}</p>
    <${Options} row value=${to} onChange=${setTo} options=${[{ v: 'main', label: '放進我的日程', icon: 'calendar-blank' }, { v: 'new', label: '放進新的行事曆', icon: 'calendar-plus', sub: '之後可以整個關掉或刪掉' }, ...own.map((c) => ({ v: c.id, label: `放進「${titleOf(c)}」`, icon: 'calendar-dots' }))]} />
    ${to === 'new' && html`<${Field} label="名稱"><${Input} value=${title} onInput=${setTitle} /></${Field}><${ColorDots} value=${color} onChange=${setColor} />`}
    ${old > 0 && html`<${Field} row label=${`跳過已經有的 ${old} 個`}><${Toggle} on=${skip} label="跳過已經有的" onChange=${setSkip} /></${Field}>`}
    ${d.warnings.length > 0 && html`<details class="ca-how"><summary>有 ${d.warnings.length} 個地方要注意</summary><ul>${d.warnings.map((w, i) => html`<li key=${i}>${w}</li>`)}</ul></details>`}
    <footer class="ca-f"><span class="sp" /><${Btn} kind="plain" onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" disabled=${!n} onClick=${run}>${n ? `匯入 ${n} 個` : '都已經有了'}</${Btn}></footer></div>`;
}

// ── 匯出 ──
export async function exportICS({ ids } = {}) {
  if (ids) { const { toICS } = await import('../../cal/ics.mjs'), l = store.all('event').filter((e) => ids.includes(e.calendarId || 'main')), c = store.peek(ids[0]); if (!l.length) { toast('裡面沒有日程'); return; } download(toICS(l, { name: c ? titleOf(c) : '芝芝' }), `${c ? titleOf(c) : '日程'}.ics`, 'text/calendar'); return; }
  sheet(({ close }) => html`<${Export} close=${close} />`, { title: '匯出行事曆', center: true, size: 's' });
}
function Export({ close }) {
  const [which, setWhich] = useState('all'), [span, setSpan] = useState('all'), [from, setFrom] = useState(today()), [to, setTo] = useState(addDays(today(), 90)), cals = store.all('calendar');
  const list = useMemo(() => { let l = store.all('event').filter((e) => which === 'all' || (e.calendarId || 'main') === which || (which === 'main' && !store.has(e.calendarId))); if (span === 'some') { const k = new Set(occurrences(from, to, { all: true }).map((o) => o.event.id)); l = l.filter((e) => k.has(e.id)); } return l; }, [which, span, from, to]);
  const run = async () => { const { toICS } = await import('../../cal/ics.mjs'); download(toICS(list, { name: which === 'all' || which === 'main' ? '芝芝' : titleOf(store.peek(which)) }), `日程-${today()}.ics`, 'text/calendar'); close(); toast('存好了，可以匯入 Google、Apple 或 Outlook'); };
  return html`<div class="cz-form"><${Field} label="哪個行事曆"><${Select} value=${which} label="哪個行事曆" options=${[{ v: 'all', label: '全部' }, { v: 'main', label: '我的日程' }, ...cals.map((c) => ({ v: c.id, label: titleOf(c), color: c.color }))]} onChange=${setWhich} /></${Field}><${Field} label="哪些日期"><${Select} value=${span} label="哪些日期" options=${[{ v: 'all', label: '全部' }, { v: 'some', label: '選一段日期' }]} onChange=${setSpan} /></${Field}>${span === 'some' && html`<div class="ca-two"><${DateField} value=${from} clear=${false} onChange=${setFrom} /><span>到</span><${DateField} value=${to} clear=${false} min=${from} onChange=${setTo} /></div>`}<footer class="ca-f"><span class="sp" /><${Btn} kind="plain" onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" disabled=${!list.length} onClick=${run}>${list.length ? `存成檔案（${list.length} 個）` : '沒有日程'}</${Btn}></footer></div>`;
}
