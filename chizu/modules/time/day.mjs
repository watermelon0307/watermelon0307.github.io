// 今天的時間去了哪裡：上面計時，中間一條時間軸，下面照時間一列一列。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, routeOf } from '../../core/registry.mjs';
import { usePane, go } from '../../core/router.mjs';
import { today, addDays, at, hm, ymd, fmtDuration, fmtClock, fmtRelDay, fmtDate, HOUR } from '../../core/time.mjs';
import { Btn, IconBtn, Icon, Input, Field, Empty, menu, sheet, pickTime, toast, cx, useNow } from '../../core/ui.mjs';
import { run, start, finish, elapsed, patch, nameOf, toggle } from '../focus/engine.mjs';
import * as L from './logic.mjs';
import { openEntry, pickWork, workOf, Belongs } from './entry.mjs';

// ---------- 計時 ----------
const Elapsed = ({ r }) => { useNow(1000); return html`<b class="tml-run-t">${fmtClock(Math.floor(elapsed(r)))}</b>`; };
const saidStop = (f) => toast(f.minutes ? `「${L.labelOf(f.session)}」記下 ${fmtDuration(f.minutes)}` : '不到一分鐘，沒有記下來', f.session ? { action: { label: '修改', run: () => openEntry(store.peek(f.session.id)) } } : {});
// 忘了停是最常發生的事：跑超過四小時就讓人補說幾點停的
async function stopAt(e, r) {
  const t = await pickTime(e.currentTarget, hm(new Date(Math.floor(Math.min(Date.now(), r.startAt + 2 * HOUR) / 300000) * 300000)), { clear: false, step: 5 }); if (!t) return; let end = +at(ymd(new Date(r.startAt)), t); if (end <= r.startAt) end += 24 * HOUR;
  if (end > Date.now()) return void toast('那個時間還沒到，選一個過去的時間。'); saidStop(finish({ at: end }));
}
// 先按開始、之後再寫在做什麼：點名字就能改，改了馬上算數
const Naming = () => { const r = run.value; return r ? html`<div class="tml-form"><${Field} label="在做什麼"><${Input} auto value=${r.title} onInput=${(title) => patch({ title })} maxlength=${120} placeholder=${nameOf({ ...r, title: '' })} aria-label="在做什麼" /></${Field}><${Belongs} d=${r} up=${patch} /></div>` : null; };
const openNaming = () => sheet(() => html`<${Naming} />`, { title: '正在計時', size: 's' });
const Forgot = ({ r }) => { useNow(60000); return elapsed(r) > 4 * 3600 ? html`<p class="tml-forgot">已經 ${fmtDuration(Math.floor(elapsed(r) / 60))}了。<button type="button" onClick=${(e) => stopAt(e, r)}>忘了停？補上停的時間</button></p>` : null; };
export function Timer() {
  const small = usePane().size === 'narrow', r = run.value, [text, setText] = useState(''), [work, setWork] = useState(null), [cat, setCat] = useState(null), again = useMemo(() => L.recents(5), [store.all('session')]);
  const begin = (o) => { const { kept } = start({ mode: 'track', title: o.taskId && !text.trim() ? '' : o.title, taskId: o.taskId, projectId: o.projectId, category: o.category }); setText(''); setWork(null); setCat(null); if (kept) toast(`上一段記下了 ${fmtDuration(kept.minutes)}`); };
  if (r && r.mode !== 'track') return html`<div class="tml-run"><span class="tml-pulse" /><div><b>${nameOf(r)}</b><small>專注中</small></div><${Btn} onClick=${() => go('#/focus')}>回去看</${Btn}></div>`;
  if (r) return html`<div class="tml-now"><div class="tml-run"><span class=${cx('tml-pulse', r.pausedAt && 'is-off')} /><button type="button" class="tml-run-n" title="改在做什麼" onClick=${openNaming}><b>${nameOf(r)}</b><small>${[L.projectOf(r) && titleOf(L.projectOf(r)), `${hm(new Date(r.startAt))} 開始`, r.pausedAt && '暫停中'].filter(Boolean).join('・')}</small></button><${Elapsed} r=${r} /><${IconBtn} n=${r.pausedAt ? 'play' : 'pause'} label=${r.pausedAt ? '繼續' : '暫停'} onClick=${toggle} /><${Btn} kind="primary" onClick=${() => saidStop(finish())}>停止</${Btn}></div><${Forgot} r=${r} /></div>`;
  const go1 = () => begin({ title: text.trim(), category: cat, ...workOf(work), ...(cat && { category: cat }) });
  return html`<div class="tml-new"><div class="tml-new-in"><${Input} value=${text} onInput=${setText} onEnter=${go1} maxlength=${120} placeholder="現在在做什麼？" aria-label="現在在做什麼" end=${work ? html`<button type="button" class="tml-tag" title="拿掉" onClick=${() => setWork(null)}><span>${titleOf(work)}</span><${Icon} n="x" /></button>` : html`<${IconBtn} n="link" size="s" label="選待辦或專案" onClick=${async (e) => { const o = await pickWork(e.currentTarget); if (o) setWork(o); }} />`} /><button type="button" class=${cx('cz-ib is-line tml-cat', cat && 'c-' + cat)} aria-label=${`分類${cat ? `：${L.catName(cat)}` : ''}`} title="分類" onClick=${(e) => menu(e.currentTarget, [...L.CATEGORIES.map((c) => ({ label: c.name, color: L.CAT_LINE[c.id], checked: cat === c.id, run: () => setCat(c.id) })), cat && { label: '不分類', run: () => setCat(null) }], { title: '分類' })}>${cat ? html`<i class="tml-dot" />` : html`<${Icon} n="tag" />`}</button><${Btn} kind="primary" icon="play" aria-label="開始計時" onClick=${go1}>${small ? '開始' : '開始計時'}</${Btn}></div>${again.length > 0 && html`<div class="tml-again" aria-label="最近做過的">${again.map((x) => html`<button type="button" key=${x.title} class=${'cz-chip c-' + x.category} title=${`接著做「${x.title}」`} onClick=${() => begin(x)}><i class="tml-dot" /><span>${x.title}</span></button>`)}</div>`}</div>`;
}

// ---------- 時間軸 ----------
function Line({ day, date, onAdd, small }) {
  const from = Math.min(day.wake, day.first ?? day.wake), to = Math.max(day.bed, day.last ?? day.bed), a = Math.floor((from - at(date)) / HOUR) * HOUR + +at(date), b = Math.ceil((to - at(date)) / HOUR) * HOUR + +at(date), pc = (t) => ((t - a) / (b - a)) * 100, hours = Math.round((b - a) / HOUR), step = small ? (hours > 14 ? 4 : 3) : hours > 16 ? 2 : 1, isToday = date === today();
  return html`<div class="tml-line"><div class="tml-bar" role="group" aria-label="這一天的時間軸">${day.rows.map((r) => { const w = Math.max(0.5, pc(r.end) - pc(r.start)), css = { left: pc(r.start) + '%', width: `calc(${w}% - 1px)` }; return r.type === 'gap' ? html`<button type="button" key=${r.key} class="tml-seg is-gap" style=${css} aria-label=${`${hm(new Date(r.start))} 起空白 ${fmtDuration(r.minutes)}，補記`} onClick=${() => onAdd(r)} />` : html`<button type="button" key=${r.key} class=${cx('tml-seg', 'c-' + r.cat, 'is-' + r.type)} style=${css} title=${`${r.title}　${fmtDuration(r.minutes)}`} aria-label=${`${r.title}，${fmtDuration(r.minutes)}`} onClick=${() => tapRow(r)}>${w > (small ? 16 : 7) && html`<span>${r.title}</span>`}</button>`; })}${isToday && html`<i class="tml-nowline" style=${{ left: Math.min(100, Math.max(0, pc(Date.now()))) + '%' }} />`}</div>
    <div class="tml-ticks" aria-hidden="true">${Array.from({ length: hours + 1 }, (_, i) => i).filter((i) => i % step === 0).map((i) => html`<span key=${i} style=${{ left: (i / hours) * 100 + '%' }}>${new Date(a + i * HOUR).getHours()}</span>`)}</div></div>`;
}
function tapRow(r) { if (r.type === 'entry') openEntry(r.s); else if (r.type === 'event') go(routeOf(r.o.event) || '#/calendar/' + ymd(new Date(r.start))); else if (r.type === 'now') go(r.s.mode === 'track' ? '#/time' : '#/focus'); }
// 照日程記下來：之後就能修改、分割，也算進專案的時數
const keep = (r) => { L.addEntry({ type: 'manual', startAt: new Date(r.start), endAt: new Date(r.end), title: r.title, category: r.cat, projectId: r.project?.id || null }); toast(`記下 ${fmtDuration(r.minutes)}`, { undo: true }); };

function RowOf({ r, onAdd }) {
  const time = html`<time>${hm(new Date(r.start))}</time>`; if (r.type === 'gap') return html`<button type="button" class="tml-row is-gap" onClick=${() => onAdd(r)}>${time}<i /><span>${fmtDuration(r.minutes)}沒有紀錄</span><em>補記</em></button>`;
  const sub = [r.type === 'event' ? '日程' : r.type === 'now' ? (r.s.pausedAt ? '暫停中' : '進行中') : r.s.type === 'focus' && r.title !== '專注' ? '專注' : '', r.project && titleOf(r.project), r.type === 'entry' && L.noteOf(r.s)].filter(Boolean).join('・');
  return html`<div class=${cx('tml-row', 'c-' + r.cat, 'is-' + r.type)}><button type="button" class="tml-row-m" onClick=${() => tapRow(r)}>${time}<i /><span><b>${r.title}</b>${sub && html`<small>${sub}</small>`}</span><em>${fmtDuration(r.minutes)}</em></button>${r.type === 'event' && html`<${IconBtn} n="plus" size="s" label="照這樣記下來" title="照這樣記下來" onClick=${() => keep(r)} />`}</div>`;
}
export function Day({ date }) {
  const pane = usePane(), r = run.value, now = useNow(60000), T = today(), small = pane.size === 'narrow', day = L.dayLedger(date, { now: +now > Date.now() ? +now : Date.now(), running: date === T && r && (r.phase === 'focus') ? { ...r, done: Math.round(elapsed(r) / 60) } : null }), add = (g) => openEntry(null, { date, from: hm(new Date(g.start)), to: hm(new Date(Math.min(g.end, g.start + 24 * HOUR))) }), move = (n) => pane.go(addDays(date, n) === T ? '#/time' : '#/time/' + addDays(date, n), { replace: true });
  const cats = Object.entries(day.rows.reduce((m, x) => { if (x.type !== 'gap' && x.minutes) m[x.cat] = (m[x.cat] || 0) + x.minutes; return m; }, {})).sort((a, b) => b[1] - a[1]), rows = day.rows.filter((x) => x.type !== 'gap' || x.minutes >= 30);
  return html`<div class="tml-day">${date === T && html`<${Timer} />`}<div class="tml-head"><${IconBtn} n="caret-left" label="前一天" onClick=${() => move(-1)} /><h2>${date === T ? '今天' : fmtRelDay(date)}<small>${fmtDate(date)}</small></h2><${IconBtn} n="caret-right" label="後一天" disabled=${date >= T} onClick=${() => move(1)} /><span class="sp" /><${Btn} size="s" icon="plus" onClick=${() => openEntry(null, date === T ? {} : { date, from: '09:00', to: '10:00' })}>補記</${Btn}></div>
    ${day.count ? html`<p class="tml-sum">記下 <b>${fmtDuration(day.minutes)}</b>${day.focus > 0 && html`，其中專注 <b>${fmtDuration(day.focus)}</b>`}</p><${Line} day=${day} date=${date} onAdd=${add} small=${small} /><div class="tml-key">${cats.map(([c, m]) => html`<span key=${c} class=${'c-' + c}><i class="tml-dot" />${L.catName(c)} ${fmtDuration(m)}</span>`)}</div><div class="tml-rows">${rows.map((x) => html`<${RowOf} key=${x.key} r=${x} onAdd=${add} />`)}</div>` : html`<${Empty} icon="clock-clockwise" title=${date === T ? '今天還沒有紀錄' : '這天沒有紀錄'} text=${date === T ? '開始計時、專注一段，或把做過的補上來。' : ''} action=${html`<${Btn} icon="plus" onClick=${() => openEntry(null, date === T ? {} : { date, from: '09:00', to: '10:00' })}>補記一段</${Btn}>`} />`}</div>`;
}
