// 芝芝與自動化叫得到的健康工具。結果會回到對話裡，所以沒開放的種類只重複使用者剛說的，不多講累計和以前的紀錄。
import { store } from '../../core/store.mjs';
import { occurrencesOn } from '../../core/agenda.mjs';
import { fmtDuration, fmtShort, hm, isDate, mins, timeOf, today } from '../../core/time.mjs';
import * as D from './data.mjs';
import { clock, qualityName } from './night.mjs';
import { nameOf, SYMPTOMS, MOODS } from './cycle.mjs';
import { MEASURES, withUnit } from './measures.mjs';
import { part } from './summary.mjs';
import { MOST, inQuiet, waterSlots } from './remind.mjs';
import { permission, whyNot } from '../../core/notify.mjs';

const may = (area, ctx) => !ctx?.source || ctx.source === 'user' || D.aiMay(area), day = (d) => (!d || d === today() ? '' : fmtShort(d) + ' ');
const time = (t, name) => { if (t == null || t === '') return undefined; const m = /^(\d{1,2}):(\d{2})/.exec(t); if (!m || +m[1] > 23 || +m[2] > 59) throw new Error(`${name}要寫成 HH:mm，例如 23:30`); return `${m[1].padStart(2, '0')}:${m[2]}`; };
const date = (d) => { if (!d) return today(); if (!isDate(d)) throw new Error('沒有這一天，日期要寫成 YYYY-MM-DD'); return d; };

export function logWater(a, ctx) { const o = D.addWater({ ...a, date: date(a.date), time: time(a.time, '時間') }), sum = may('water', ctx) ? `，${o.date === today() ? '今天' : fmtShort(o.date)}共 ${D.drank(o.date).toLocaleString('en-US')} ml` : ''; return { message: `記下 ${day(o.date)}${o.value} ml${sum}`, ids: [o.id], open: '#/health' }; }
export function logSleep(a, ctx) {
  const d = date(a.date); if (a.nap) { const o = D.addNap({ date: d, start: time(a.nap_start, '午睡時間'), minutes: a.nap }); return { message: `記下${day(d)}午睡 ${fmtDuration(o.value)}`, ids: [o.id], open: '#/health/sleep' }; }
  let start = time(a.start, '睡著的時間'), end = time(a.end, '醒來的時間'); const old = D.nightOn(d); if (a.minutes && !start && end) start = clock(mins(end) - a.minutes); if (a.minutes && start && !end) end = clock(mins(start) + a.minutes);
  if (!old && !(start && end)) throw new Error(start ? '還缺醒來的時間' : end ? '還缺睡著的時間' : '還缺睡著和醒來的時間');
  const p = { start, end, bed: time(a.bed, '上床的時間'), up: time(a.up, '起床的時間') }; for (const k of ['quality', 'wakes', 'awake', 'dream', 'note']) if (a[k] !== undefined) p[k] = a[k]; const o = D.saveNight(d, p);
  return { message: `記下了：${timeOf(o.start)} 睡、${timeOf(o.end)} 醒，${fmtDuration(o.value)}${o.quality ? '，睡得' + qualityName(o.quality) : ''}`, ids: [o.id], open: '#/health/sleep' };
}
const ids = (list, table) => (list || []).map((s) => table.find(([id, n]) => id === s || n === s)?.[0] || String(s).trim()).filter(Boolean);
export function logCycle(a) {
  const d = date(a.date), extra = {}; if (a.flow) extra.flow = a.flow; if (a.symptoms?.length) extra.symptoms = [...new Set([...(D.dayNote(d)?.symptoms || []), ...ids(a.symptoms, SYMPTOMS)])]; if (a.mood?.length) extra.mood = ids(a.mood, MOODS); for (const k of ['pain', 'meds', 'note']) if (a[k] !== undefined) extra[k] = a[k];
  return store.tx({ start: '記下經期開始', end: '記下經期結束' }[a.what] || '記下當天狀況', () => { const o = a.what === 'start' ? D.startPeriod(d) : a.what === 'end' ? D.endPeriod(d) : null, n = Object.keys(extra).length ? D.saveDay(d, extra) : null; if (!o && !n) throw new Error('沒有要記的內容，說一下流量、症狀或心情'); return { message: a.what === 'start' ? `記下${day(d)}開始` : a.what === 'end' ? `記下${day(d)}結束` : `記下${day(d)}：${[a.flow && '流量' + nameOf(a.flow), ...(a.symptoms || []).map(nameOf)].filter(Boolean).join('、') || '當天狀況'}`, ids: [o?.id, n?.id].filter(Boolean), open: '#/health/cycle' }; });
}
export function logHealth(a) { return store.tx('記下' + MEASURES[a.type].name, () => { const p = { date: date(a.date), time: time(a.time, '時間') }, o = D.addMeasure(a.type, { ...a, ...p }), q = a.type === 'bp' && a.pulse ? D.addMeasure('pulse', { value: a.pulse, ...p }) : null; return { message: `記下你${o.date === today() ? '' : ' ' + fmtShort(o.date) + ' '}的${MEASURES[a.type].name} ${withUnit(a.type, o)}${q ? `、心率 ${q.value}` : ''}`, ids: [o.id, q?.id].filter(Boolean), open: '#/health/m/' + a.type }; }); }
export function readHealth({ what = 'all', days = 14 }, ctx) {
  const list = what === 'all' ? D.prefs().on : [what], ok = list.filter((w) => may(D.areaOf(w), ctx)); if (!ok.length) return { message: `${what === 'all' ? '健康紀錄' : '這一類健康紀錄'}沒有開放給芝芝看。想讓我幫忙看，到「健康 › 隱私」打開。`, open: '#/health/privacy' };
  const parts = ok.map((w) => [w, part(w, days)]); return { message: parts.map(([, p]) => p.line).join('\n'), data: Object.fromEntries(parts.map(([w, p]) => [MEASURES[w]?.name || w, p.data])), open: what === 'all' ? '#/health' : what === 'visits' ? '#/health/visits' : MEASURES[what] ? '#/health/m/' + what : '#/health/' + what };
}
export function prepareVisit(a, ctx) {
  const d = a.date ? date(a.date) : null, t = time(a.time, '時間') || null, near = d ? D.visits().find((v) => v.date === d && v.status !== 'done') : D.nextVisit();
  return store.tx('準備看診', () => {
    let v = near; const signs = (a.symptoms || []).map((s) => (typeof s === 'string' ? { text: s } : s));
    if (v) v = store.update(v.id, { ...(a.name && { name: a.name }), ...(t && { time: t }), ...(a.place && { place: a.place }), ...(a.doctor && { doctor: a.doctor }), signs: [...v.signs, ...signs.map((s) => D.line(s.text, { since: s.since || null }))], asks: [...v.asks, ...(a.questions || []).map((x) => D.line(x, { done: false, answer: '' }))], bring: [...v.bring, ...(a.bring || []).filter((x) => !v.bring.some((b) => b.text === x)).map((x) => D.line(x, { done: false }))] });
    else v = D.newVisit({ name: a.name || '', date: d, time: t, place: a.place || '', doctor: a.doctor || '', signs, asks: a.questions || [], ...(a.bring?.length && { bring: ['健保卡', ...a.bring.filter((x) => x !== '健保卡')] }) });
    // 那天日程上已經有看診就連過去，不要多排一個
    const on = d && !v.eventId && occurrencesOn(d).find((o) => /診|看醫生|牙醫|看牙|醫院/.test(o.title || o.event?.title || '')); if (on) { v = store.update(v.id, { eventId: on.event.id }); store.link(v.id, on.event.id, '日程'); } else if (a.calendar && d) { D.putOnCalendar(v); v = store.peek(v.id); }
    const has = may('visits', ctx) && near ? `，現在有 ${v.asks.length} 個問題` : ''; return { message: `看診單${near ? '更新' : '準備'}好了${has}${v.eventId ? '，和日程連在一起' : d ? '，還沒排進日程' : ''}`, ids: [v.id], open: '#/health/visits/' + v.id };
  });
}
const latest = (id) => (id ? D.get(id) : [...D.visits()].reverse().find((v) => D.isPast(v)) || D.nextVisit());
export function finishVisit(a) {
  const v = latest(a.id); if (!v || v.type !== 'visit') throw new Error('還沒有看診單，先說「準備看診」做一張');
  return store.tx('記下看診結果', () => { const rx = (a.prescription || []).map((x) => ({ ...D.line(x.name), name: x.name, dose: x.dose || '', days: x.days || null })); store.update(v.id, { status: 'done', ...(a.said && { said: [v.said, a.said].filter(Boolean).join('\n') }), ...(rx.length && { rx: [...v.rx, ...rx] }) }); const n = a.next_date ? D.planNext(store.peek(v.id), { date: date(a.next_date), time: time(a.next_time, '時間') }) : null; return { message: `記下看診結果${n ? `，下次回診 ${fmtShort(n.date)}${n.time ? ' ' + n.time : ''} 已排進日程` : ''}`, ids: [v.id, n?.id].filter(Boolean), open: '#/health/visits/' + v.id }; });
}
/** remind：順便打開用藥提醒（平常是關的）；同名的藥就是改它的時間 */
export function addMed({ remind, ...a }) {
  const old = D.activeMeds().find((m) => m.name === a.name?.trim()), was = old && { ...old }, off = !D.prefs().remind.med.on, m = D.saveMed(old?.id || null, { ...old, ...a, ...(a.times || !old ? { times: (a.times || []).map((t) => time(t, '吃藥的時間')) } : {}) });
  if (remind) { D.turnOn('visits'); D.savePrefs({ remind: { med: { on: true } } }); }
  const back = () => { if (was) D.saveMed(was.id, was); else store.remove([m.id]); if (off) D.savePrefs({ remind: { med: { on: false } } }); };
  return { message: `${was ? '改好了' : '加好了'}：${m.name}${m.times.length ? `，每天 ${m.times.join('、')}${remind || !off ? ' 提醒你' : ''}` : ''}${remind ? `。時間不合的話點進去改${needPermission()}` : ''}`, ids: [m.id], open: '#/health/meds', ...(remind && { undo: back }) };
}
const needPermission = () => (permission.peek() === 'granted' ? '' : `。${whyNot() || '還沒有允許通知，芝芝開著時才看得到提醒。'}`);
const everyText = (n) => (n % 60 ? (n < 60 ? `${n} 分鐘` : `${Math.floor(n / 60)} 小時 ${n % 60} 分`) : `${n / 60} 小時`), DAYS = (l) => (l.length === 7 ? '每天' : l.join() === '1,2,3,4,5' ? '平日' : l.join() === '6,7' ? '週末' : '週' + l.map((d) => '一二三四五六日'[d - 1]).join('、'));
/** 喝水提醒：沒說的照原本的設定。設得比「一天最多」還密，就把上限一起放寬，不然說了每小時卻只來六次 */
export function setWaterReminder({ on = true, from, to, every, days, skip_today: skip }) {
  const old = D.prefs().remind, undo = () => D.savePrefs((p) => ({ remind: { ...p.remind, max: old.max, water: { ...old.water, skip: old.water.skip ?? null } } }));
  if (skip) { D.savePrefs({ remind: { water: { skip: today() } } }); return { message: old.water.on ? '好，今天不再提醒你喝水，明天照舊。' : '喝水提醒本來就關著，今天不會吵你。', open: '#/health/setup/remind', undo }; }
  if (!on) { D.savePrefs({ remind: { water: { on: false } } }); return { message: '喝水提醒關掉了。想再打開，說「提醒我喝水」就好。', open: '#/health/setup/remind', undo }; }
  if (every !== undefined && !(every >= 15 && every <= 480)) throw new Error('喝水提醒最短隔 15 分鐘、最長隔 8 小時');
  const w = { ...old.water, on: true, skip: null, ...(from && { from: time(from, '開始的時間') }), ...(to && { to: time(to, '結束的時間') }), ...(every && { every: Math.round(every) }), ...(days?.length && { days: [...new Set(days)].filter((d) => d >= 1 && d <= 7).sort() }) };
  if (mins(w.to) <= mins(w.from)) throw new Error('結束要比開始晚，例如 09:00 到 21:00');
  const heard = (l) => l.filter((t) => !inQuiet(t, old.quiet)), max = every ? Math.min(MOST, Math.max(old.max, heard(waterSlots(w, 99)).length)) : old.max, slots = heard(waterSlots(w, max));
  if (!slots.length) throw new Error(`這段時間都在安靜時段（${old.quiet.from} 到 ${old.quiet.to}）裡，換個時段，或到「健康 › 提醒」改安靜時段`);
  D.turnOn('water'); D.savePrefs({ remind: { max, water: w } });
  const cut = heard(waterSlots(w, 99)).length !== waterSlots(w, 99).length;
  return { message: `好，${DAYS(w.days)} ${w.from} 到 ${w.to}，每 ${everyText(w.every)}提醒你喝水，一天最多 ${slots.length} 次。剛喝過會自動跳過${cut ? `；${old.quiet.from} 到 ${old.quiet.to} 是安靜時段，不會吵你` : ''}${needPermission() || '。'}`, data: { ...w, slots }, open: '#/health/setup/remind', undo };
}
export function logDose({ name }, ctx) {
  const now = hm(), due = D.dosesOn().filter((d) => !d.done && mins(d.time) <= mins(now) + 90), hit = name ? D.activeMeds().filter((m) => m.name.includes(name) || name.includes(m.name)) : null;
  const list = name ? hit.map((m) => due.find((d) => d.med.id === m.id) || { med: m, time: null }) : due.length ? due : D.activeMeds().length === 1 ? [{ med: D.activeMeds()[0], time: null }] : []; if (!list.length) throw new Error(name ? `用藥清單裡沒有「${name}」，先到「健康 › 用藥」加進去` : D.activeMeds().length ? '現在沒有等著要吃的，說一下是哪一種' : '用藥清單是空的，先到「健康 › 用藥」加進去');
  return store.tx('記下吃過了', () => { const l = list.map((d) => D.takeDose(d.med, { time: d.time })); return { message: `記下了${may('visits', ctx) || name ? '：' + list.map((d) => d.med.name).join('、') : ` ${l.length} 項`}`, ids: l.map((x) => x.id), open: '#/health/meds' }; });
}
const pick = ({ type, date: d }) => (d ? D.onDay(type, d).at(-1) : D.lastOf(type)) || null, WORD = { water: '喝水', sleep: '睡眠', nap: '午睡', period: '經期', cycle: '當天狀況' }, wordOf = (t) => WORD[t] || MEASURES[t].name;
const tell = (o) => (o.type === 'water' ? `${o.value} ml，${timeOf(o.at)}` : o.type === 'sleep' ? `${timeOf(o.start)} – ${timeOf(o.end)}` : o.type === 'nap' ? fmtDuration(o.value) : o.type === 'period' ? `${fmtShort(o.date)} 開始` : MEASURES[o.type] ? withUnit(o.type, o) : '');
export function removeHealth(a) { const o = pick(a); if (!o) throw new Error(`沒有${wordOf(a.type)}紀錄可以刪`); D.drop(o.id, a.type === 'water' ? '退一杯' : '刪掉' + wordOf(a.type)); return { message: `刪掉一筆${wordOf(a.type)}紀錄`, open: '#/health' }; }
export const before = { remove: (a) => { const o = pick(a); return o ? [{ title: wordOf(a.type) + ' ' + fmtShort(o.date), before: tell(o), after: '刪掉' }] : '沒有這種紀錄'; }, visit: (a) => { const v = latest(a.id); return v ? [{ title: v.name || '看診', before: v.date ? fmtShort(v.date) : '沒有日期', after: [a.said, a.next_date && '下次回診 ' + a.next_date].filter(Boolean).join('；') || '標成看完' }] : '還沒有看診單'; } };
