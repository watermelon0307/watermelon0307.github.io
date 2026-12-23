// 健康紀錄的讀寫。全部是 kind 'health' 的物件，用 type 分；title 一律留空、名稱放 name，才不會跑進搜尋和連結清單。
// 設定（目標、週期模式、提醒）也是隱私，放在 type:'prefs' 的物件裡，不放一般設定，全部刪除時才會一起消失。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs, blobIdsIn } from '../../core/blobs.mjs';
import { db } from '../../core/db.mjs';
import { toolLog } from '../../core/registry.mjs';
import { shortId } from '../../core/id.mjs';
import { addMinutes, atISO, dateOf, diffDays, localTz, nowISO, timeOf, today } from '../../core/time.mjs';
import { dayNo, estimate, gaps } from './cycle.mjs';
import { check, place } from './night.mjs';
import { MEASURES, read } from './measures.mjs';

// ---------- 讀 ----------
const NONE = Object.freeze([]), memo = new WeakMap(), when = (o) => o.at || o.start || o.date || o.createdAt;
// 資料沒變時 store.all 給的是同一個陣列，拿它當鑰匙，幾千筆也不用每次重排
function shelves() { const all = store.all('health'); let m = memo.get(all); if (m) return m; m = new Map(); for (const o of all) { const l = m.get(o.type); if (l) l.push(o); else m.set(o.type, [o]); } for (const l of m.values()) l.sort((a, b) => (when(a) < when(b) ? -1 : when(a) > when(b) ? 1 : 0)); memo.set(all, m); return m; }
export const listOf = (type) => shelves().get(type) || NONE;
export const onDay = (type, date) => listOf(type).filter((o) => o.date === date);
export const between = (type, from, to) => listOf(type).filter((o) => o.date >= from && o.date <= to);
export const lastOf = (type) => listOf(type).at(-1) || null;
export const get = (id) => { const o = store.get(id); return o?.kind === 'health' && !o.deletedAt ? o : null; };
export const drop = (ids, label = '刪掉紀錄') => store.remove(ids, { label });
// 標題一律中性：連到日程時看得到「看診單」，看不出科別
const add = (type, data, label) => store.create('health', { type, ...data, title: type === 'visit' ? '看診單' : '' }, { label });

// ---------- 設定 ----------
const BASE = {
  on: ['water', 'sleep', 'cycle', 'visits'], goal: 2000, cup: 250, cups: [150, 250, 350, 500], marks: ['咖啡', '運動', '喝酒', '睡前看手機'], signs: [], ask: [],
  cycle: { mode: 'normal', show: true }, share: { water: true, sleep: true, measures: true, cycle: false, visits: false },
  remind: { quiet: { from: '22:00', to: '08:00' }, max: 6, water: { on: false, from: '09:00', to: '21:00', every: 90, days: [1, 2, 3, 4, 5, 6, 7] }, bed: { on: false, at: '23:00' }, cycle: { on: false, before: 2 }, med: { on: false } }
};
const plain = (v) => v && typeof v === 'object' && !Array.isArray(v), mix = (a, b) => { const o = { ...a }; for (const k in b || {}) o[k] = plain(a?.[k]) && plain(b[k]) ? mix(a[k], b[k]) : b[k]; return o; };
export const prefs = () => mix(BASE, listOf('prefs')[0]?.data);
export function savePrefs(patch) { const cur = prefs(), data = mix(cur, typeof patch === 'function' ? patch(cur) : patch), o = listOf('prefs')[0], opt = { undo: false, label: '健康設定' }; return o ? store.update(o.id, { data }, opt) : store.create('health', { type: 'prefs', data, title: '' }, opt); }
export const isOn = (id) => prefs().on.includes(id);
export const turnOn = (id) => { if (!isOn(id)) savePrefs((p) => ({ on: [...p.on, id] })); };

// ---------- 給不給芝芝看：總開關和「權限」頁是同一個；細項只有打開總開關才有用 ----------
export const AREAS = [{ v: 'water', label: '喝水', icon: 'glass-water' }, { v: 'sleep', label: '睡眠', icon: 'moon' }, { v: 'measures', label: '量測', icon: 'activity' }, { v: 'cycle', label: '週期', icon: 'calendar-heart' }, { v: 'visits', label: '就診與用藥', icon: 'stethoscope' }];
export const aiOn = () => !!settings.get('ai.kinds', {}).health;
export const setAI = (on) => settings.set('ai.kinds', (v = {}) => ({ ...v, health: !!on }));
export const areaOf = (type) => (MEASURES[type] ? 'measures' : ['water', 'sleep', 'cycle'].includes(type) ? type : 'visits');
export const aiMay = (area) => !!settings.peek('ai.kinds', {}).health && !!prefs().share[area];

// ---------- 喝水 ----------
export const drank = (date = today()) => onDay('water', date).reduce((s, o) => s + o.value, 0);
export function addWater({ ml, cups, date = today(), time } = {}) {
  const v = Math.round(ml ?? prefs().cup * (cups || 1)); if (!(v >= 10 && v <= 5000)) throw new Error('一次的量要在 10 到 5,000 ml 之間'); if (date > today()) throw new Error('這一天還沒到');
  return add('water', { date, at: time ? atISO(date, time) : date === today() ? nowISO() : atISO(date, '12:00'), value: v }, `喝了 ${v} ml`);
}
export const lastWater = (date = today()) => onDay('water', date).at(-1) || null;

// ---------- 睡眠 ----------
export const nightOn = (date) => onDay('sleep', date)[0] || null;
// p：{ bed, start, end, up } 是 HH:mm；沒給的沿用原本那筆
export function saveNight(date, p, label = '記下睡眠') {
  const old = nightOn(date), t = (k) => (p[k] !== undefined ? p[k] : old?.[k] ? timeOf(old[k]) : null), { bed, start, end, up, ...rest } = p;
  const next = { wakes: 0, awake: 0, quality: null, dream: '', marks: [], note: '', ...(old && { wakes: old.wakes, awake: old.awake, quality: old.quality, dream: old.dream, marks: old.marks, note: old.note }), ...rest, ...place(date, { bed: t('bed'), start: t('start'), end: t('end'), up: t('up') }) };
  if (date > today()) throw new Error('這一天還沒到'); next.value = check(next);
  return old ? store.update(old.id, next, { label, merge: 'night:' + old.id }) : add('sleep', { date, ...next }, label);
}
export function addNap({ date = today(), start, minutes }) {
  const m = Math.round(minutes); if (!(m >= 5 && m <= 720)) throw new Error('午睡的長度要在 5 分鐘到 12 小時之間'); const s = start ? atISO(date, start) : date === today() ? addMinutes(nowISO(), -m) : atISO(date, '13:00'); if (Date.parse(s) > Date.now()) throw new Error('這個時間還沒到');
  return add('nap', { date: dateOf(s), start: s, end: addMinutes(s, m), value: m }, '記下午睡');
}

// ---------- 週期 ----------
export const periods = () => listOf('period');
export const guessNext = (now = today()) => { const c = prefs().cycle; return estimate(periods(), { mode: c.mode, show: c.show, now }); };
export const cycleDay = (now = today()) => dayNo(periods(), now);
export const dayNote = (date) => onDay('cycle', date)[0] || null;
export const openPeriod = (now = today()) => { const l = periods().at(-1); return l && !l.end && diffDays(l.date, now) < 10 && l.date <= now ? l : null; };
export const periodAt = (date) => periods().find((p, i, l) => p.date <= date && (p.end ? p.end >= date : i === l.length - 1 && diffDays(p.date, date) < 10)) || null;
const fmt = (d) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
export function startPeriod(date = today()) {
  if (date > today()) throw new Error('這一天還沒到，來了再記就好'); const on = periodAt(date); if (on) throw new Error(on.date === date ? `${fmt(date)} 已經記過開始了` : `${fmt(date)} 在 ${fmt(on.date)} 開始的那一次裡面`);
  // 往前補一兩天，通常是想改開始日，不是另一次
  const next = periods().find((p) => p.date > date && diffDays(date, p.date) <= 3); return next ? store.update(next.id, { date }, { label: '改經期開始的日子' }) : add('period', { date, end: null }, '記下經期開始');
}
export function endPeriod(date = today()) {
  if (date > today()) throw new Error('這一天還沒到'); const p = periods().filter((x) => x.date <= date).at(-1); if (!p) throw new Error('還沒有記開始的日子，先記哪一天開始'); const n = diffDays(p.date, date) + 1; if (n > 15) throw new Error(`離上次開始（${fmt(p.date)}）已經 ${n} 天，看一下日期是不是選錯了`);
  return store.update(p.id, { end: date }, { label: '記下經期結束' });
}
const blank = (d) => (!d.flow || d.flow === 'none') && !d.symptoms?.length && !d.mood?.length && d.pain == null && !d.meds && !d.note;
export function saveDay(date, patch) {
  if (date > today()) throw new Error('這一天還沒到'); const old = dayNote(date), next = { flow: null, symptoms: [], mood: [], pain: null, meds: '', note: '', ...(old && { flow: old.flow, symptoms: old.symptoms, mood: old.mood, pain: old.pain, meds: old.meds, note: old.note }), ...patch };
  if (old) return blank(next) && next.flow !== 'none' ? (drop(old.id, '清掉這天的紀錄'), null) : store.update(old.id, next, { label: '記下這天的狀況' }); return blank(next) && next.flow !== 'none' ? null : add('cycle', { date, ...next }, '記下這天的狀況');
}
export { gaps };

// ---------- 量測 ----------
export function addMeasure(type, { value, value2, date = today(), time, note = '', src } = {}) {
  const v = read(type, value, value2), m = MEASURES[type]; if (date > today()) throw new Error('這一天還沒到'); const at = m.daily ? null : time ? atISO(date, time) : date === today() ? nowISO() : atISO(date, '12:00');
  // 步數一天一個數字，再記一次是更新
  const old = m.daily && onDay(type, date)[0], data = { ...v, note: String(note || '').trim(), ...(src && { src }) }; turnOn(type);
  return old ? store.update(old.id, data, { label: '更新' + m.name }) : add(type, { date, at, ...data }, `記下${m.name}`);
}

// ---------- 就診 ----------
export const line = (text, extra) => ({ id: shortId(6), text: String(text).trim(), ...extra });
export const visits = () => [...listOf('visit')].sort((a, b) => ((a.date || '9') + (a.time || '') < (b.date || '9') + (b.time || '') ? -1 : 1));
export const isPast = (v, now = nowISO()) => v.status === 'done' || (!!v.date && (v.time ? Date.parse(atISO(v.date, v.time)) < Date.parse(now) - 3600000 : v.date < dateOf(now)));
export const nextVisit = () => visits().find((v) => v.date && !isPast(v)) || null;
export function newVisit(p = {}, label = '加一次看診') {
  const wait = prefs().ask, bring = p.bring?.length ? p.bring : ['健保卡', ...(activeMeds().length ? ['藥袋或正在吃的藥'] : [])];
  const v = add('visit', { name: '', date: null, time: null, doctor: '', place: '', status: 'plan', said: '', rx: [], eventId: null, nextId: null, ...p, signs: (p.signs || []).map((s) => (typeof s === 'string' ? line(s, { since: null }) : line(s.text, { since: s.since || null }))), asks: [...(p.asks || []), ...wait.map((x) => x.text)].map((x) => line(x, { done: false, answer: '' })), bring: bring.map((x) => line(x, { done: false })) }, label);
  if (wait.length) savePrefs({ ask: [] }); return v;
}
export const saveVisit = (id, patch) => store.update(id, patch, { label: '修改就診', merge: 'visit:' + id });
// 平常發現「和平常不一樣」時先記著要問什麼：有排好的看診就放進去，沒有就留到下一次
export function askDoctor(text) { const v = nextVisit(); if (v) { if (!v.asks.some((x) => x.text === text)) saveVisit(v.id, { asks: [...v.asks, line(text, { done: false, answer: '' })] }); return v; } if (!prefs().ask.some((x) => x.text === text)) savePrefs((p) => ({ ask: [...p.ask, { text, date: today() }] })); return null; }
// 日程不是私密資料，所以上面只有使用者看過的名稱、時間和地點，症狀與診所科別不會自己跑過去
export function putOnCalendar(v, title = '回診') {
  if (!v.date) throw new Error('先選看診的日期'); const t = v.time, e = v.eventId && store.peek(v.eventId), data = { title: title.trim() || '回診', timezone: localTz(), allDay: !t, startAt: t ? atISO(v.date, t) : v.date, endAt: t ? addMinutes(atISO(v.date, t), 60) : v.date, category: 'life', status: 'scheduled' };
  return store.tx('排進日程', () => {
    if (e && !e.deletedAt) return store.update(e.id, data);
    const ev = store.create('event', { ...data, reminders: [{ offsetMinutes: 1440, channel: 'notification' }, ...(t ? [{ offsetMinutes: 60, channel: 'notification' }] : [])] }); store.update(v.id, { eventId: ev.id }); store.link(v.id, ev.id, '日程'); return ev;
  });
}
// 這次看完，順手排下一次：新的看診單、日程、兩張單子互相連好，一次復原
export function planNext(v, { date, time, title = '回診' }) {
  if (!date) throw new Error('先選下次回診的日期'); if (date <= (v.date || '')) throw new Error('下次回診要在這次之後');
  return store.tx('排下次回診', () => { const old = v.nextId && get(v.nextId), n = old ? store.update(old.id, { date, time: time || null }) : newVisit({ name: v.name, doctor: v.doctor, place: v.place, date, time: time || null, fromId: v.id }); store.update(v.id, { nextId: n.id }); store.link(v.id, n.id, '下次回診'); putOnCalendar(store.peek(n.id), title); return store.peek(n.id); });
}

// ---------- 用藥 ----------
export const meds = () => listOf('med');
export const activeMeds = (date = today()) => meds().filter((m) => m.active !== false && (!m.from || m.from <= date) && (!m.until || m.until >= date));
export function saveMed(id, p) {
  const name = String(p.name || '').trim(); if (!name) throw new Error('先寫藥的名字'); const n = (v) => (v === '' || v == null ? null : +v), stock = n(p.stock), per = n(p.per) || 1; if (stock != null && !(stock >= 0)) throw new Error('剩下的數量要填 0 以上的數字'); if (!(per > 0)) throw new Error('一次吃的量要大於 0');
  const data = { name, dose: String(p.dose || '').trim(), times: [...new Set(p.times || [])].sort(), per, stock, unit: p.unit || '顆', from: p.from || today(), until: p.until || null, note: String(p.note || '').trim(), active: p.active !== false }; if (data.until && data.until < data.from) throw new Error('結束的日子要在開始之後');
  return id ? store.update(id, data, { label: '修改用藥' }) : add('med', { date: data.from, ...data }, '加一種藥');
}
export const daysLeft = (m) => (m.stock == null || !m.times?.length ? null : Math.floor(m.stock / (m.per * m.times.length)));
export function dosesOn(date = today()) { const done = onDay('dose', date); return activeMeds(date).flatMap((m) => m.times.map((time) => ({ key: m.id + time, med: m, time, done: done.find((d) => d.ref === m.id && d.time === time) || null }))).sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0)); }
export function takeDose(med, { date = today(), time = null } = {}) { const had = time && onDay('dose', date).find((d) => d.ref === med.id && d.time === time); if (had) return had; return store.tx('記下吃過了', () => { const d = add('dose', { date, time, ref: med.id, at: nowISO(), value: med.per }); if (med.stock != null) store.update(med.id, { stock: Math.max(0, +(med.stock - med.per).toFixed(2)) }); return d; }); }
export function untake(d) { return store.tx('改成還沒吃', () => { const m = get(d.ref); store.remove(d.id); if (m?.stock != null) store.update(m.id, { stock: +(m.stock + (d.value || 0)).toFixed(2) }); }); }

// ---------- 過敏、病史、疫苗、報告 ----------
export const PAPERS = { allergy: { name: '過敏', icon: 'shield-alert', hint: '例如：青黴素，起疹子' }, illness: { name: '病史', icon: 'clipboard-list', hint: '例如：氣喘，2015 年開始' }, vaccine: { name: '疫苗', icon: 'syringe', hint: '例如：流感疫苗', dated: true }, report: { name: '檢查報告', icon: 'file-text', hint: '例如：抽血報告', dated: true } };
export function savePaper(type, id, p) { const name = String(p.name || '').trim(); if (!name) throw new Error('先寫名稱'); const data = { name, note: String(p.note || '').trim(), date: p.date || null, files: p.files || [] }; return id ? store.update(id, data, { label: '修改' + PAPERS[type].name }) : add(type, data, '加' + PAPERS[type].name); }
export async function keepFiles(files) { const out = []; for (const f of files) { if (f.size > 100 * 1048576) throw new Error(`「${f.name}」超過 100 MB，先縮小再放進來`); out.push({ id: await blobs.put(f), name: f.name, mime: f.type, size: f.size }); } return out; }

// ---------- 全部刪除 ----------
// 還原點存著當時的全部內容，健康的部分也要拿掉，不然「回到還原點」又會整批回來；別的內容照留。
// 格式是 flow/nodes/backup.mjs 的（那邊改了，health-data 的測試會擋下來）；讀不出來的那一份本來就還原不了，直接丟掉
async function cleanPoints(gone) {
  const LIST = 'flow.snapshots', through = (data, Stream) => new Response(new Blob([data]).stream().pipeThrough(new Stream('gzip'))).arrayBuffer(), list = (await db.kvGet(LIST)) || [], left = [];
  for (const m of list) {
    const key = 'flow.snapshot:' + m.id, raw = await db.kvGet(key); let all;
    try { all = JSON.parse(m.zip ? new TextDecoder().decode(await through(raw, DecompressionStream)) : raw); } catch { await db.kvDel(key); continue; }
    const keep = all.filter((o) => o.kind !== 'health' && !gone.has(o.id)); left.push(m); if (keep.length === all.length) continue;
    const json = JSON.stringify(keep), data = m.zip ? await through(json, CompressionStream) : json; await db.kvSet(key, data); Object.assign(m, { count: keep.filter((o) => !o.deletedAt).length, bytes: data.byteLength ?? data.length });
  }
  if (list.length) await db.kvSet(LIST, left);
}
// 連垃圾桶、附件、設定、操作紀錄、還原點一起清掉。日程上的回診不是健康紀錄，要不要刪由使用者決定
export async function wipe({ events = false, tools = [] } = {}) {
  const all = [...store.everything(), ...store.everything({ trash: true })].filter((o) => o.kind === 'health'), files = [...all.reduce((s, o) => blobIdsIn(o, s), new Set())], evs = events ? all.map((o) => o.eventId).filter((id) => id && store.peek(id)) : [];
  await cleanPoints(new Set(evs)); if (files.length) await blobs.remove(files); await store.destroy([...all.map((o) => o.id), ...evs]);
  settings.set('ai.kinds', (v = {}) => { const { health, ...rest } = v; return rest; }); const names = new Set(tools), left = toolLog.peek().filter((e) => !names.has(e.tool)); toolLog.value = left; settings.set('log.tools', left.slice(0, 120)); return all.length;
}
