// 情境：一組開關疊在現在的設定上，結束時只把「還是情境改的樣子」的還原，中途自己改過的不動。
// 切換以手動為主；時間到、日曆上的某類行程開始才自動切，都要使用者自己打開（core 的每分鐘檢查在 boot.mjs）。
import { signal, batch } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, isOn } from '../../core/registry.mjs';
import { occurrences } from '../../core/agenda.mjs';
import { fade } from '../../core/theme.mjs';
import { today, addDays, atISO, hm, nowISO, weekday, timeOf, dateOf, toDate } from '../../core/time.mjs';
import { shortId } from '../../core/id.mjs';
import { kindOf } from '../planner/daykind.mjs';
import { CONTEXTS } from './presets.mjs';

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export const strip = signal(null);                                                  // 最上面那一條提示：{ icon, title, text, action, brief: true 或幾毫秒後自己收起來 }
export const now = () => settings.get('context.now', null);
const own = () => settings.get('context.own', {});

// ---------- 有哪些情境 ----------
export const contexts = () => { const o = own(); return [...CONTEXTS.map((c) => ({ ...c, ...o[c.id] })), ...Object.values(o).filter((c) => c.custom)]; };
export const contextOf = (id) => contexts().find((c) => c.id === id) || null;
export const setContext = (id, patch) => settings.set('context.own', (o = {}) => ({ ...o, [id]: { ...o[id], ...patch } }));
export function newContext(title) { const id = 'my_' + shortId(5); setContext(id, { id, title, icon: 'sparkle', notify: 'key', tools: [], custom: true }); return id; }
export function dropContext(id) { const before = own(); if (now()?.id === id) end(); settings.set('context.own', Object.fromEntries(Object.entries(before).filter(([k]) => k !== id))); return () => settings.set('context.own', before); }
export const findContext = (q) => { const t = String(q || '').trim().replace(/(?:情境|模式)$/, ''); return contexts().find((c) => c.id === t || c.title === t) || contexts().find((c) => t && (c.title.includes(t) || t.includes(c.title))) || null; };

// ---------- 疊上去、拿下來 ----------
/** 這個情境會改哪些設定 */
function patchOf(c) {
  const p = {}, quiet = c.notify === 'quiet';
  if (c.notify === 'all') p['remind.quiet'] = { on: false, from: '23:00', to: '07:30' }; else if (c.notify) p['remind.quiet'] = { on: true, from: '00:00', to: '24:00' };
  if (quiet) { p['remind.system'] = false; p['remind.sound'] = false; }
  if (c.mode) p['theme.mode'] = c.mode; if (c.theme) { p['theme.id'] = c.theme; p['theme.night'] = null; }
  if (c.today) { p['today.layout'] = c.today; p['today.auto'] = false; }
  if (c.pet === 'hide') p['mascot.on'] = false; else if (c.pet) p['mascot.nature'] = c.pet;
  return p;
}
const BELL = ['remind.quiet', 'remind.system', 'remind.sound'];
const back = (n, keys = Object.keys(n.after)) => { for (const k of keys) if (same(settings.peek(k), n.after[k])) settings.set(k, n.before[k]); };
/** 現在真正的設定：情境疊著的時候，拿它底下的那一個（存空間的樣子時用） */
export const under = (k) => { const n = settings.peek('context.now', null); return n && k in n.after && same(settings.peek(k), n.after[k]) ? n.before[k] : settings.peek(k); };
/** 改到情境底下：情境還在的時候先不顯示，結束後才看得到 */
export function putUnder(k, v) { const n = settings.peek('context.now', null); if (n && k in n.after && same(settings.peek(k), n.after[k])) settings.set('context.now', { ...n, before: { ...n.before, [k]: v } }); else settings.set(k, v); }

const showOnly = (ids) => { const was = {}; if (!ids.includes('main') && !store.peek('main')) store.create('calendar', { id: 'main', title: '我的日程', hidden: false }, { undo: false, source: 'chizu' }); for (const c of store.all('calendar')) { const hidden = !ids.includes(c.id); if (!!c.hidden !== hidden) { was[c.id] = !!c.hidden; store.update(c.id, { hidden }, { undo: false, keepTime: true }); } } return was; };
const showBack = (was, ids) => { for (const [id, hidden] of Object.entries(was || {})) { const c = store.peek(id); if (c && !!c.hidden === !ids.includes(id)) store.update(id, { hidden }, { undo: false, keepTime: true }); } };

/** 開始一個情境。by：'me' 自己按的｜'rule' 自動切換（why 說明是哪一條） */
let line = Promise.resolve(); const inLine = (fn) => { const p = line.then(fn); line = p.catch(() => {}); return p; };
export const start = (id, o) => inLine(() => begin(id, o));
export const end = (o) => inLine(() => finish(o));
async function begin(id, { by = 'me', why = '', until = null, key = null, allDay = false, again = false, checked = false } = {}) {
  const c = contextOf(id); if (!c) throw new Error('沒有這個情境。'); if (now()) await finish({ quiet: true, by });
  const after = patchOf(c), before = Object.fromEntries(Object.keys(after).map((k) => [k, settings.peek(k)])), hush = c.notify === 'quiet' && c.quietTo ? nextTime(c.quietTo) : null;
  await fade(() => batch(() => { settings.set('context.now', { id, by, why, until, key, allDay, at: nowISO(), hush, before, after, cals: null }); for (const [k, v] of Object.entries(after)) settings.set(k, v); }));
  if (c.cals?.length) settings.set('context.now', (n) => ({ ...n, cals: showOnly(c.cals), show: c.cals }));
  if (c.noise) { const m = await import('../noise/player.mjs'); try { await m.playNoise(c.noise); settings.set('context.now', (n) => n && ({ ...n, noise: true })); } catch { /* 沒有聲音也照常 */ } }
  if (by === 'rule' && !again) strip.value = { icon: c.icon, title: `「${c.title}」開始了`, text: why, action: { label: '結束', run: () => end() } };
  if (c.offline && !again && !checked) tellMissing(c, by, why).catch((e) => console.warn('離線檢查沒有完成', e));
  return c;
}
/** 用指令、用說的、自動開始時也檢查離線（從情境頁開始的會自己打開檢查結果）。都好了就不吵；自動開始的要留著是誰切的 */
async function tellMissing(c, by, why) {
  const bad = (await (await import('./offline.mjs')).prepare()).filter((x) => !x.ok); if (!bad.length || now()?.id !== c.id) return;
  if (by === 'rule') { if (strip.peek()) strip.value = { ...strip.peek(), text: `${why}・${bad[0].title}` }; return; }
  strip.value = { icon: 'wifi-off', title: bad[0].title, text: bad[0].text, action: { label: '看看', run: () => import('./context-page.mjs').then((m) => m.checkOffline()) } };
}
const nextTime = (t) => { const at = atISO(today(), t); return at > nowISO() ? at : atISO(addDays(today(), 1), t); };
/** 結束，恢復原樣 */
async function finish({ quiet = false, by = 'me' } = {}) {
  const n = settings.peek('context.now', null); if (!n) return null; const c = contextOf(n.id);
  await fade(() => batch(() => { back(n); settings.set('context.now', undefined); })); if (n.cals) showBack(n.cals, n.show || []);
  if (n.noise) import('../noise/player.mjs').then((m) => m.stopNoise(), () => {});
  if (by === 'me' && n.key) settings.set('context.skip', [n.key, ...skipped()].slice(0, 8));   // 自己提早結束的，這一次就不要再自動打開
  strip.value = by === 'rule' && !quiet ? { icon: c?.icon || 'circle-check', title: `「${c?.title || '情境'}」結束了`, text: '通知和畫面都恢復原樣', brief: true } : null;
  return c;
}

// ---------- 自動切換 ----------
const inside = (t, a, b) => (a <= b ? t >= a && t < b : t >= a || t < b), skipped = () => [].concat(settings.peek('context.skip') || []);
/** 現在符不符合這個情境自己設的條件 → { key, until, why } 或 null */
export function ruleNow(c, at = new Date()) {
  const a = c.auto; if (!a) return null; const d = today(), t = hm(at), iso = nowISO();
  if (a.time?.on && a.time.from !== a.time.to) { const late = a.time.from > a.time.to && t < a.time.to, day = late ? addDays(d, -1) : d; if (inside(t, a.time.from, a.time.to) && (!a.time.days?.length || a.time.days.includes(weekday(day)))) return { key: `${c.id}|${day}|${a.time.from}`, until: atISO(a.time.from > a.time.to && !late ? addDays(d, 1) : d, a.time.to), why: `你設定的時間：${a.time.from}–${a.time.to}` }; }
  if (a.cal?.on && (a.cal.category || a.cal.word)) {
    const o = occurrences(d, d).find((x) => x.event.status !== 'cancelled' && (x.allDay || (x.startAt <= iso && x.endAt > iso)) && (!a.cal.category || x.event.category === a.cal.category) && (!a.cal.word || titleOf(x.event).includes(a.cal.word)) && (!x.allDay || a.cal.word));
    if (o) return { key: `${c.id}|${o.key}`, allDay: o.allDay, until: o.allDay ? atISO(addDays(d, 1), '00:00') : o.endAt, why: `日曆上的「${titleOf(o.event)}」${o.allDay ? '' : `，到 ${timeOf(o.endAt)}`}` };
  }
  if (a.rest?.on && isOn('planner') && kindOf(d) === 'rest') return { key: `${c.id}|rest|${d}`, allDay: true, until: atISO(addDays(d, 1), '00:00'), why: '今天是你設定的休息日' };
  return null;
}
export const isAuto = (c) => !!(c.auto?.time?.on || c.auto?.cal?.on || c.auto?.rest?.on);
export const hasRules = () => contexts().some(isAuto);
/** 現在該自動開的：時間到、行程開始的，排在「整天都算」的前面 */
function due() { const skip = skipped(), l = contexts().map((c) => ({ c, r: ruleNow(c) })).filter((x) => x.r && !skip.includes(x.r.key)); return l.find((x) => !x.r.allDay) || l[0] || null; }
/** 每分鐘看一次：時間到的收掉、符合條件的打開。自己手動開的不會被換掉；整天的會讓給時間到的，等它結束再回來 */
export async function tick() {
  let n = settings.peek('context.now', null); const iso = nowISO();
  if (n?.hush && n.hush <= iso) { batch(() => { back(n, BELL.filter((k) => k in n.after)); settings.set('context.now', { ...n, hush: null, after: Object.fromEntries(Object.entries(n.after).filter(([k]) => !BELL.includes(k))) }); }); }
  if (n && ((n.until && n.until <= iso) || (n.by === 'rule' && contextOf(n.id) && !ruleNow(contextOf(n.id))))) { await end({ by: 'rule' }); n = null; }
  const hit = due(); if (hit && (!n || (n.by === 'rule' && n.allDay && !hit.r.allDay))) await start(hit.c.id, { by: 'rule', ...hit.r });
}
export const untilText = (n) => (n?.until ? `到 ${dateOf(n.until) === today() ? timeOf(n.until) : `${toDate(n.until).getMonth() + 1}/${toDate(n.until).getDate()}`}` : '');
