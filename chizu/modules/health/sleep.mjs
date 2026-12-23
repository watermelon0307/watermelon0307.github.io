// 睡眠：首頁的「昨晚」、完整的一晚、一週的作息。只寫幾點睡幾點醒，不打分數。
import { html, useRef, useState } from '../../core/lib.mjs';
import { addDays, daysOf, fmtDate, fmtDuration, fmtShort, hm, mins, timeOf, today, WEEK, weekday } from '../../core/time.mjs';
import { Area, Btn, Card, Chip, Field, Icon, Options, Slider, Stepper, TimeField, cx, menu, pickTime, prompt, sheet, toast, useSize } from '../../core/ui.mjs';
import { addNap, drop, listOf, nightOn, onDay, saveNight, savePrefs, prefs } from './data.mjs';
import { asleep, clock, domain, hours, pos, QUALITY, usualNight } from './night.mjs';
import { NightAxis } from './night-axis.mjs';
import { attempt, say } from './parts.mjs';

// 拖把手只到現在為止：醒來不會是未來
const latest = (date) => (date === today() ? Math.floor(mins(hm()) / 5) * 5 : 1440);
export function firstGuess(date) { const g = usualNight(listOf('sleep').filter((r) => r.date < date)), max = latest(date), end = Math.min(g.end, max); return { start: Math.min(g.start, end - 60), end }; }
function BigTime({ label, value, onChange }) { return html`<div class="hl-t"><small>${label}</small><button type="button" aria-label=${`${label} ${value}，改時間`} onClick=${async (e) => { const v = await pickTime(e.currentTarget, value, { step: 10, clear: false }); if (v) onChange(v); }}>${value}</button></div>`; }
export const QualityPick = ({ value, onChange }) => html`<${Options} row label="睡得怎樣" cols=${3} value=${value} options=${QUALITY} onChange=${onChange} />`;

export function NightCard({ onMore }) {
  const date = today(), rec = nightOn(date), [draft, setDraft] = useState(null), cur = draft || (rec ? { start: pos(rec.start, date), end: pos(rec.end, date) } : firstGuess(date));
  const save = (v, extra) => { const had = !!rec, o = attempt(() => saveNight(date, { start: clock(v.start), end: clock(v.end), ...extra }), had ? null : '昨晚的睡眠記好了'); if (o) setDraft(null); };
  const set = (k) => (t) => { const m = mins(t), v = { ...cur, [k]: k === 'start' && m > cur.end ? m - 1440 : m }; if (k === 'end' && v.start >= v.end) v.start -= 1440; rec ? save(v) : setDraft(v); };
  const len = cur.end - cur.start - (rec?.awake || 0), more = rec && [rec.wakes ? `醒來 ${rec.wakes} 次` : '', rec.dream ? '有寫夢' : '', ...(rec.marks || [])].filter(Boolean).join('、');
  // 半夜打開還沒睡，不要叫人記一個還沒發生的晚上
  if (!rec && !draft && mins(hm()) < 240) return html`<${Card} class="hl-card hl-night" aria-label="昨晚"><header><h2>今晚</h2><button type="button" class="hl-more" onClick=${onMore}>這週<${Icon} n="chevron-right" /></button></header><p class="hl-wait">睡醒再來記就好。已經睡過一段的話，可以現在記。</p><div class="hl-act"><${Btn} onClick=${() => setDraft(cur)}>現在記</${Btn}></div></${Card}>`;
  return html`<${Card} class="hl-card hl-night" aria-label="昨晚的睡眠"><header><h2>昨晚</h2><button type="button" class="hl-more" onClick=${onMore}>這週<${Icon} n="chevron-right" /></button></header>
    <div class="hl-ts"><${BigTime} label="睡著" value=${clock(cur.start)} onChange=${set('start')} /><p class="hl-len" aria-live="polite">${fmtDuration(len)}</p><${BigTime} label="醒來" value=${clock(cur.end)} onChange=${set('end')} /></div>
    <${NightAxis} key=${date + !!rec} start=${cur.start} end=${cur.end} latest=${latest(date)} saved=${!!rec} onChange=${setDraft} onDone=${(v) => rec && save(v)} />
    <${QualityPick} value=${rec?.quality} onChange=${(q) => save(cur, { quality: q === rec?.quality ? null : q })} />
    <footer>${rec ? html`<button type="button" class="hl-write" onClick=${() => openNight(date)}><${Icon} n="notebook-pen" /><span>${more || '中途醒來、夢、備註'}</span></button>` : html`<small>${listOf('sleep').length ? '先照平常的時間擺，拖一下改成昨晚的' : '拖兩邊的圓點，選睡得怎樣就記好了'}</small><button type="button" class="hl-write" onClick=${() => save(cur)}>只記時間</button>`}</footer></${Card}>`;
}

// 完整的一晚。?log=sleep 打開的也是這個
export function openNight(date = today()) { return sheet(({ close }) => html`<${NightForm} date=${date} close=${close} />`, { title: date === today() ? '昨晚的睡眠' : `${fmtDate(date)}醒來的那晚`, size: 'm' }); }
function NightForm({ date, close }) {
  const rec = nightOn(date), g = firstGuess(date), t = (k, d) => (rec ? (rec[k] ? timeOf(rec[k]) : null) : d);
  const [f, set] = useState({ bed: t('bed', null), start: t('start', clock(g.start)), end: t('end', clock(g.end)), up: t('up', null), wakes: rec?.wakes || 0, awake: rec?.awake || 0, quality: rec?.quality || null, marks: rec?.marks || [], dream: rec?.dream || '', note: rec?.note || '' }), put = (p) => set((o) => ({ ...o, ...p })), end = mins(f.end), start = mins(f.start) < end ? mins(f.start) : mins(f.start) - 1440;
  const save = () => { try { saveNight(date, f); close(true); toast('記好了', { undo: true, icon: 'moon' }); } catch (e) { say(e); } }, marks = [...new Set([...prefs().marks, ...f.marks])];
  const newMark = async () => { const v = (await prompt({ title: '加一個標記', text: '睡前或當天的事，之後每天都能直接點。', placeholder: '例如：睡前泡澡', ok: '加進去' }))?.trim(); if (!v) return; savePrefs((p) => ({ marks: [...new Set([...p.marks, v])] })); put({ marks: [...new Set([...f.marks, v])] }); };
  const time = (k, label) => html`<${Field} label=${label}><${TimeField} value=${f[k]} placeholder="沒記" label=${label} clear=${k === 'bed' || k === 'up'} onChange=${(v) => put({ [k]: v })} /></${Field}>`;
  return html`<div class="cz-form hl-form"><div class="hl-mid"><p class="hl-big"><b>${fmtDuration(Math.max(0, end - start - f.awake))}</b></p></div><${NightAxis} key=${rec?.id || 'new'} start=${start} end=${end} latest=${latest(date)} saved onChange=${(v) => put({ start: clock(v.start), end: clock(v.end) })} />
    <div class="hl-four">${time('bed', '上床')}${time('start', '睡著')}${time('end', '醒來')}${time('up', '起床')}</div>
    <${Field} label="睡得怎樣"><${QualityPick} value=${f.quality} onChange=${(q) => put({ quality: q === f.quality ? null : q })} /></${Field}>
    <${Field} label="中途醒來" row><${Stepper} label="中途醒來" value=${f.wakes} min=${0} max=${30} unit=" 次" onChange=${(n) => put({ wakes: n, ...(n ? {} : { awake: 0 }) })} /></${Field}>${f.wakes > 0 && html`<${Field} label="總共醒著多久" row><${Stepper} label="醒著的時間" value=${f.awake} min=${0} max=${600} step=${5} unit=" 分" onChange=${(n) => put({ awake: n })} /></${Field}>`}
    <${Field} label="那天有這些嗎"><div class="hl-chips">${marks.map((m) => html`<${Chip} key=${m} on=${f.marks.includes(m)} onClick=${() => put({ marks: f.marks.includes(m) ? f.marks.filter((x) => x !== m) : [...f.marks, m] })}>${m}</${Chip}>`)}<${Chip} icon="plus" onClick=${newMark}>自己加</${Chip}></div></${Field}>
    <${Field} label="夢"><${Area} rows=${2} value=${f.dream} placeholder="夢到什麼，趁還記得寫下來" onInput=${(v) => put({ dream: v })} /></${Field}><${Field} label="備註"><${Area} rows=${1} value=${f.note} onInput=${(v) => put({ note: v })} /></${Field}>
    <div class="hl-foot">${rec && html`<${Btn} kind="danger" icon="trash-2" onClick=${() => { close(true); attempt(() => drop(rec.id, '刪掉這晚的睡眠'), '刪掉了'); }}>刪掉</${Btn}>`}<${Btn} kind="primary" block onClick=${save}>儲存</${Btn}></div></div>`;
}
export function openNap(date = today()) { return sheet(({ close }) => html`<${NapForm} date=${date} close=${close} />`, { title: '午睡', size: 's' }); }
function NapForm({ date, close }) {
  const [m, setM] = useState(30), [t, setT] = useState(null), isToday = date === today(), save = () => { try { addNap({ date, start: t || undefined, minutes: m }); close(true); toast('記好了', { undo: true, icon: 'sun' }); } catch (e) { say(e); } };
  return html`<div class="cz-form"><${Options} label="睡多久" cols=${4} value=${m} options=${[15, 30, 60, 90].map((v) => ({ v, label: v < 60 ? `${v} 分鐘` : `${v / 60} 小時` }))} onChange=${setM} /><div class="hl-mid"><p class="hl-big"><b>${fmtDuration(m)}</b></p></div><${Slider} label="睡多久" min=${5} max=${240} step=${5} value=${m} onChange=${setM} /><${Field} label="幾點開始" row><${TimeField} value=${t} placeholder=${isToday ? '剛睡醒' : '下午一點'} onChange=${setT} /></${Field}><${Btn} kind="primary" block onClick=${save}>記下</${Btn}></div>`;
}

// 一週的作息：每天一列，同一條時間軸，兩端直接寫幾點
export function Rhythm({ to = today(), days = 7, onPick, small }) {
  const box = useRef(null), track = (useSize(box).w || 340) - 46, dates = daysOf(addDays(to, 1 - days), to), recs = dates.map(nightOn).filter(Boolean), [a0, b0] = domain(recs, { pad: 0, least: 0 });
  // 窄的時候左右多留一點，睡著的時間才不會壓到日期
  const [lo, hi] = domain(recs, { pad: small ? 70 : Math.min(240, Math.max(105, ((b0 - a0) * 46) / Math.max(80, track - 92))) }), pc = (m) => ((m - lo) / (hi - lo)) * 100, T = onPick ? 'button' : 'div', open = onPick || (() => {});
  const row = (d) => { const r = nightOn(d), a = r && pos(r.bed || r.start, d), s = r && pos(r.start, d), e = r && pos(r.end, d), z = r && pos(r.up || r.end, d); return html`<${T} type=${onPick ? 'button' : undefined} key=${d} class=${cx('hl-wk-r', d === today() && 'is-today')} aria-label=${`${fmtShort(d)} 週${WEEK[weekday(d) % 7]}，${r ? `${timeOf(r.start)} 睡、${timeOf(r.end)} 醒，${fmtDuration(asleep(r))}` : '沒有記'}`} onClick=${() => open(d)}><span class="l"><b>${WEEK[weekday(d) % 7]}</b>${+d.slice(8)}</span><span class="t">${r ? html`<span class="bed" style=${{ left: pc(a) + '%', width: pc(z) - pc(a) + '%' }}><em class="a">${timeOf(r.start)}</em><em class="z">${timeOf(r.end)}</em></span><i style=${{ left: pc(s) + '%', width: pc(e) - pc(s) + '%' }}>${!small && html`<em>${fmtDuration(asleep(r)).replace(' 分鐘', ' 分')}</em>`}</i>` : onPick && html`<em class="no"><${Icon} n="plus" />記這一晚</em>`}</span></${T}>`; };
  return html`<div class=${cx('hl-wk', small && 'is-small')} ref=${box}><div class="hl-wk-g" aria-hidden="true">${hours([lo, hi]).map((h) => html`<span key=${h.t} style=${{ left: pc(h.t) + '%' }}><em>${h.label}</em></span>`)}</div>${dates.map(row)}</div>`;
}
export function napLine(dates) { const l = dates.map((d) => [d, onDay('nap', d).reduce((s, n) => s + n.value, 0)]).filter(([, m]) => m); return l.length ? '午睡：' + l.map(([d, m]) => `週${WEEK[weekday(d) % 7]} ${fmtDuration(m)}`).join('、') : ''; }
export function napMenu(e, date) { const l = onDay('nap', date); return menu(e.currentTarget, [...l.map((n) => ({ label: `拿掉 ${timeOf(n.start)} 的 ${fmtDuration(n.value)}`, icon: 'trash-2', danger: true, run: () => attempt(() => drop(n.id, '刪掉午睡'), '刪掉了') }))], { title: '午睡' }); }
