// 健康紀錄的規則。每一天的飲水、睡眠、步數各是一筆；心情、體重這類一天可以記好幾次。
//   health  { type, date, time?, value, … }　water 另有 log[{ t, ml }]；sleep 另有 start、end、q（3 睡得好 2 還可以 1 沒睡好）；bp 的 value 收縮、low 舒張、beat 心跳
//   med     { title, dose, times[HH:mm], days[1–7]|null＝每天, start, end, note, paused, logs:{ 日期:{ 時刻:'HH:mm'｜'skip' } } }
//   cycle   { start, end }　一次經期
import { computed } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, addDays, diffDays, weekday, hm, mins, minsToTime, fmtDuration, daysOf } from '../../core/time.mjs';

// how：day 一天一筆｜many 一天好幾筆｜own 有自己的物件。digits 小數位數；good：多才好還是少才好（不寫就不評論）
export const ITEMS = [
  { id: 'water', name: '飲水', icon: 'glass-water', tint: 'sea', unit: 'ml', how: 'day', on: true, goal: 2000 },
  { id: 'sleep', name: '睡眠', icon: 'moon', tint: 'taro', unit: '分鐘', how: 'day', on: true, goal: 450 },
  { id: 'mood', name: '心情', icon: 'cloud-sun', tint: 'cheese', how: 'many', on: true },
  { id: 'med', name: '用藥', icon: 'pill', tint: 'strawberry', how: 'own', on: true },
  { id: 'move', name: '運動', icon: 'dumbbell', tint: 'matcha', unit: '分鐘', how: 'many', sum: true, goal: 30, min: 1, max: 1440, step: 5, first: 30 },
  { id: 'steps', name: '步數', icon: 'footprints', tint: 'matcha', unit: '步', how: 'day', goal: 8000, min: 0, max: 200000, step: 500, first: 5000 },
  { id: 'weight', name: '體重', icon: 'weight', tint: 'caramel', unit: '公斤', how: 'many', digits: 1, on: true, min: 2, max: 400, step: 0.1, first: 55 },
  { id: 'temp', name: '體溫', icon: 'thermometer', tint: 'red', unit: '°C', how: 'many', digits: 1, min: 33, max: 43, step: 0.1, first: 36.5 },
  { id: 'bp', name: '血壓', icon: 'heart-pulse', tint: 'red', unit: 'mmHg', how: 'many', min: 40, max: 260, step: 1, first: 120 },
  { id: 'heart', name: '心率', icon: 'activity', tint: 'strawberry', unit: '下', how: 'many', min: 25, max: 240, step: 1, first: 70 },
  { id: 'sugar', name: '血糖', icon: 'droplet', tint: 'strawberry', unit: 'mg/dL', how: 'many', min: 20, max: 700, step: 1, first: 95 },
  { id: 'ache', name: '不舒服', icon: 'bandage', tint: 'cocoa', how: 'many' },
  { id: 'cycle', name: '經期', icon: 'flower-2', tint: 'strawberry', how: 'own' }
];
export const ITEM = Object.fromEntries(ITEMS.map((x) => [x.id, x]));
export const BODY = ['weight', 'move', 'steps', 'temp', 'bp', 'heart', 'sugar'];
export const MOODS = [{ v: 5, name: '放晴', say: '很好', icon: 'sun', tint: 'cheese' }, { v: 4, name: '少雲', say: '不錯', icon: 'cloud-sun', tint: 'caramel' }, { v: 3, name: '多雲', say: '普通', icon: 'cloud', tint: 'cocoa' }, { v: 2, name: '下雨', say: '低落', icon: 'cloud-rain', tint: 'sea' }, { v: 1, name: '打雷', say: '很糟', icon: 'cloud-lightning', tint: 'taro' }];
export const moodOf = (v) => MOODS.find((m) => m.v === v) || null;
export const QUALITY = [{ v: 3, name: '睡得好' }, { v: 2, name: '還可以' }, { v: 1, name: '沒睡好' }];
export const ACHES = ['頭痛', '肚子痛', '喉嚨痛', '鼻塞', '咳嗽', '疲倦', '腰痠', '過敏'], LEVEL = ['', '輕微', '明顯', '很不舒服'];

// ── 追蹤哪些、目標 ──
export const tracked = () => { const l = settings.get('health.items'); return ITEMS.filter((x) => (l ? l.includes(x.id) : x.on)).map((x) => x.id); };
export const track = (id, on) => settings.set('health.items', () => { const l = tracked(); return ITEMS.map((x) => x.id).filter((x) => (x === id ? on : l.includes(x))); });
export const goalOf = (id) => settings.get('health.goal', {})[id] || ITEM[id]?.goal || 0;
export const setGoal = (id, v) => settings.set('health.goal', (o = {}) => ({ ...o, [id]: v }));
export const cup = () => settings.get('health.cup', 250);
export const cupsWanted = () => Math.max(1, Math.round(goalOf('water') / cup()));

// ── 讀 ──
const byDay = computed(() => { const m = new Map(); for (const o of store.all('health')) { if (!o.date) continue; const k = o.type + o.date; let l = m.get(k); if (!l) m.set(k, l = []); l.push(o); } for (const l of m.values()) l.sort((a, b) => (a.time || '').localeCompare(b.time || '') || a.createdAt.localeCompare(b.createdAt)); return m; });
export const on = (type, d) => byDay.value.get(type + d) || [];
export const one = (type, d) => on(type, d)[0] || null;
// 某一種的全部，舊的在前
export const history = (type) => store.where('health', (o) => o.type === type && o.date).sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
export const lastOf = (type) => history(type).pop() || null;
export const waterOn = (d) => one('water', d)?.value || 0;
export const lastMood = (d) => on('mood', d).at(-1) || null;
// 一天一個數字：加總的加起來，其他用最後一次
export const dayValue = (type, d) => { const l = on(type, d); return !l.length ? null : ITEM[type]?.sum ? l.reduce((n, o) => n + (+o.value || 0), 0) : l[l.length - 1].value; };
export const show = (type, o) => { const x = ITEM[type], v = o?.value; if (v == null) return ''; return type === 'bp' ? `${v}/${o.low}` : type === 'sleep' || type === 'move' ? fmtDuration(v) : (x.digits ? (+v).toFixed(x.digits) : Math.round(v).toLocaleString('en-US')); };
export const unitOf = (type) => (['sleep', 'move'].includes(type) ? '' : ITEM[type]?.unit || '');
export const sleepSpan = (a, b) => ((mins(b) - mins(a)) % 1440 + 1440) % 1440;
// 平常幾點睡、幾點起：最近七次的平均（跨午夜的一起算）
export function usualSleep() {
  const l = history('sleep').filter((o) => o.start && o.end).slice(-7); if (!l.length) return { start: '23:30', end: '07:30' };
  const avg = (k, from) => { const n = l.reduce((s, o) => s + ((mins(o[k]) - from + 1440) % 1440), 0) / l.length; return minsToTime((Math.round(n / 10) * 10 + from) % 1440); };
  return { start: avg('start', 1080), end: avg('end', 180) };
}

// ── 記 ──
const daily = (type, date, patch, label, opts) => { const o = byDay.peek().get(type + date)?.[0]; return o ? store.update(o.id, patch, { label, ...opts }) : store.create('health', { type, date, ...patch }, { label }); };
export function drink(ml, date = today()) {
  const o = byDay.peek().get('water' + date)?.[0], was = o?.value || 0, value = Math.max(0, was + ml); if (value === was) return o;
  const log = ml > 0 ? [...(o?.log || []), { t: date === today() ? hm() : null, ml }] : trim(o?.log || [], -ml);
  return daily('water', date, { value, log }, ml > 0 ? '喝水' : '少喝一點');
}
const trim = (log, ml) => { const l = log.slice(); while (ml > 0 && l.length) { const x = l.pop(); if (x.ml > ml) l.push({ ...x, ml: x.ml - ml }); ml -= x.ml; } return l; };
export const setWater = (ml, date = today()) => drink(ml - (byDay.peek().get('water' + date)?.[0]?.value || 0), date);
export const setSleep = (date, { start, end, value, q }) => daily('sleep', date, { ...(start && end ? { start, end, value: sleepSpan(start, end) } : { start: null, end: null, value }), ...(q !== undefined && { q }) }, '記睡眠', { merge: 'sleep' + date });
export const rateSleep = (date, q) => daily('sleep', date, { q }, '記睡眠');
export const setSteps = (date, value) => daily('steps', date, { value }, '記步數');
export const record = (type, data, label = `記${ITEM[type].name}`) => (ITEM[type].how === 'day' ? daily(type, data.date || today(), data, label) : store.create('health', { type, date: today(), time: hm(), ...data }, { label }));
export const isEmptyDay = (d) => ITEMS.every((x) => x.how === 'own' || !on(x.id, d).length);

// ── 用藥 ──
export const meds = () => store.where('med', (m) => !m.archived).sort((a, b) => (a.times[0] || '').localeCompare(b.times[0] || '') || a.createdAt.localeCompare(b.createdAt));
export const wantsMed = (m, d) => !m.paused && d >= (m.start || '') && (!m.end || d <= m.end) && (!m.days?.length || m.days.includes(weekday(d)));
// 那天要吃的，照時間排：[{ med, time, done:'HH:mm'|'skip'|undefined }]。停用之後，已經記過的還是看得到
export const dosesOn = (d) => meds().flatMap((m) => { const log = m.logs?.[d] || {}, want = wantsMed(m, d) ? m.times : []; return [...new Set([...want, ...Object.keys(log)])].map((time) => ({ med: m, time, done: log[time] })); }).sort((a, b) => a.time.localeCompare(b.time));
export const waitingDoses = (d = today()) => dosesOn(d).filter((x) => !x.done);
export const take = (id, d, time, v = d === today() ? hm() : time) => store.update(id, (m) => { const day = { ...(m.logs?.[d] || {}) }; if (v) day[time] = v; else delete day[time]; const logs = { ...m.logs, [d]: day }; if (!Object.keys(day).length) delete logs[d]; m.logs = logs; }, { label: v === 'skip' ? '這次不吃' : v ? '吃了藥' : '改成還沒吃' });
export const saveMed = (id, data) => (id ? store.update(id, data, { label: '改用藥' }) : store.create('med', { start: today(), ...data }, { label: '加用藥' }));
export const medWhen = (m) => `${!m.days?.length ? '每天' : '每週' + m.days.map((d) => '一二三四五六日'[d - 1]).join('、')} ${m.times.join('、')}`;
/** 一段日子裡該吃幾次、吃了幾次（還沒到的時間不算） */
export function medRate(m, from, to = today()) { let want = 0, did = 0; const now = hm(); for (const d of daysOf(from, to)) for (const t of m.times) if (m.logs?.[d]?.[t]) { want++; if (m.logs[d][t] !== 'skip') did++; } else if (wantsMed(m, d) && (d < today() || t < now)) want++; return { want, did }; }

// ── 經期 ──
export const cycles = () => store.where('cycle', (c) => c.start).sort((a, b) => a.start.localeCompare(b.start));
const LONG = 10;                                                                   // 忘了記結束的，最多算十天
export const cycleEnd = (c) => c.end || (diffDays(c.start, today()) < LONG ? null : addDays(c.start, 4));
/** 今天是第幾天、大概多久一次、下一次預估。只用過去的紀錄平均，不滿兩次就不推算 */
export function cycleNow(d = today()) {
  const l = cycles().filter((c) => c.start <= d), cur = l[l.length - 1]; if (!cur) return null;
  const gaps = l.slice(1).map((c, i) => diffDays(l[i].start, c.start)).filter((n) => n >= 15 && n <= 60).slice(-6), len = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : null, runs = l.filter((c) => c.end).slice(-6).map((c) => diffDays(c.start, c.end) + 1), run = runs.length ? Math.round(runs.reduce((a, b) => a + b, 0) / runs.length) : 5, end = cycleEnd(cur);
  return { cur, day: diffDays(cur.start, d) + 1, len, run, bleeding: d >= cur.start && (end ? d <= end : true), next: len ? addDays(cur.start, len) : null, spread: gaps.length > 1 ? Math.max(1, Math.round((Math.max(...gaps) - Math.min(...gaps)) / 2)) : 2 };
}
export const startCycle = (d) => { const near = cycles().find((c) => Math.abs(diffDays(c.start, d)) < 8); return near ? store.update(near.id, { start: d }, { label: '改經期開始' }) : store.create('cycle', { start: d, end: null }, { label: '經期開始' }); };
export const endCycle = (d) => { const c = cycles().filter((x) => x.start <= d).pop(); if (!c || diffDays(c.start, d) > 14) return null; return store.update(c.id, { end: d }, { label: '經期結束' }); };
export const bleedingOn = (d) => cycles().some((c) => d >= c.start && d <= (cycleEnd(c) || today()));

// ── 看診 ──
export const visits = () => store.where('health', (o) => o.type === 'visit').sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
export const nextVisit = () => visits().find((v) => v.date >= today()) || null;

// ── 一段日子的摘要 ──
export function range(type, from, to) { return daysOf(from, to).map((date) => ({ date, value: dayValue(type, date) })); }
export function stat(type, from, to = today()) { const l = range(type, from, to).map((x) => x.value).filter((v) => v != null); return l.length ? { n: l.length, avg: l.reduce((a, b) => a + b, 0) / l.length, min: Math.min(...l), max: Math.max(...l) } : { n: 0, avg: null }; }
// 一句話介紹一筆紀錄（垃圾桶、時光機、匯出用）
export function describe(o) {
  if (o.type === 'visit') return o.title || '看診'; if (o.type === 'mood') return `心情 ${moodOf(o.value)?.say || ''}`; if (o.type === 'ache') return `${o.what || '不舒服'} ${LEVEL[o.value] || ''}`.trim();
  return `${ITEM[o.type]?.name || '健康'} ${show(o.type, o)} ${unitOf(o.type)}`.trim();
}
