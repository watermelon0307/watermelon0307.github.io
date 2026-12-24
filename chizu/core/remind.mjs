// 提醒：日曆、待辦、習慣、流程……各自登記來源，時間到就提醒。
// 同時開很多分頁時只有一頁負責；安靜時段的提醒先收著，時段結束再一次告訴你；不會為了同一件事一直催。
import { signal, effect, untracked } from './lib.mjs';
import { settings } from './settings.mjs';
import { store, ready } from './store.mjs';
import { db } from './db.mjs';
import { hm, mins } from './time.mjs';
import { show, clear, permission, schedulePush } from './notify.mjs';

const sources = new Map();
// 來源：async ({ from, to }) → [{ key, at:毫秒, title, body, icon, tone, open:'#/…', urgent?, event?（哪一次日程，同一次只留最新的一張）, actions:[{ id, label, run() }], done?()、later?()＝完成、延後 10 分（桌寵的泡泡用） }]
// key 要固定（同一個提醒永遠同一個），已經提醒過的不會再響
export function addReminders(id, fn) { sources.set(id, fn); return () => sources.delete(id); }
export const alerts = signal([]);                                                 // 目前畫面上的提醒卡
export const dismiss = (key) => { alerts.value = alerts.peek().filter((a) => a.key !== key); clear(tagOf(key)); };
// 用什麼告訴你：提醒卡、系統通知、桌寵各自開關。同一則在畫面裡只出現在一個地方：桌寵在就由牠說，不然才出卡片。
const on = (k) => settings.get('remind.' + k, true), kept = new Set(), teller = signal(null);   // kept：已經出成卡片的就留著，不在兩邊跳來跳去
/** 桌寵登記：fn(提醒)＝這一則牠說不說；現在說不了就給 null，說到一半的由卡片接手 */
export function setTeller(fn) { if (!fn) for (const a of alerts.peek()) if (wayOf(a) === 'pet') kept.add(a.key); teller.value = fn || null; }
/** 這一則在哪裡說：pet｜card｜system（只跳系統通知）｜''（三種都關了）。打開的管道剛好都到不了時一律出卡片，提醒不會不見 */
export function wayOf(a) {
  if (a.full) return '';                                                             // 鬧鐘正佔滿整個畫面在響，不用再出一張卡
  if (on('pet') && !kept.has(a.key) && teller.value?.(a)) return 'pet'; if (on('card') || kept.has(a.key)) return 'card';
  return a.sent ? 'system' : on('system') || (on('pet') && settings.get('mascot.on', false)) ? 'card' : '';
}
effect(() => { const live = new Set(alerts.value.map((a) => a.key)); for (const a of alerts.value) if (wayOf(a) === 'card') kept.add(a.key); for (const k of kept) if (!live.has(k)) kept.delete(k); });
// 系統通知只在沒看著芝芝時跳，不然同一件事會響兩次；指定給桌寵的，看得到牠就不跳
const away = () => document.hidden || !document.hasFocus() || (!!document.fullscreenElement && document.fullscreenElement !== document.documentElement);
export const toSystem = (r) => on('system') && permission.peek() === 'granted' && (wayOf(r) === 'pet' ? (r.channel === 'pet' ? document.hidden : away()) : away() || !on('card'));
export const upcoming = signal([]);                                               // 接下來 48 小時，今日頁與設定頁會用
const tagOf = (k) => ('cz-' + k).replace(/[^\w-]/g, '_').slice(0, 60);
let fired = new Map(), leader = false, timer = 0, busy = false, held = [];

export const hush = { fn: null };                                                  // 專注時先收著：回傳 true 就跟安靜時段一樣，等結束再一次告訴你
export const inQuiet = (d = new Date()) => { const q = settings.peek('remind.quiet', { on: true, from: '23:00', to: '07:30' }); if (!q.on) return false; const n = mins(hm(d)), a = mins(q.from), b = mins(q.to); return a <= b ? n >= a && n < b : n >= a || n < b; };
async function collect(from, to) { const out = [], skipped = settings.peek(SKIP, {}); await Promise.all([...sources].map(async ([id, fn]) => { try { for (const r of (await fn({ from, to })) || []) out.push({ ...r, source: id, t: +r.at || Date.parse(r.at) }); } catch (e) { console.warn('提醒來源出錯', id, e); } })); return out.filter((r) => r.t >= from && r.t <= to && !(r.key in skipped)).sort((a, b) => a.t - b.t); }
// 同一件日程（event 一樣）只留最新的一張：輪到問「做完了嗎」，前面的「開始了嗎」就收掉，不會兩張一起擺著
const newest = (list) => list.filter((r, i) => !r.event || !list.slice(i + 1).some((x) => x.event === r.event));
function put(list) {
  if (!list.length) return; const keys = new Set(list.map((r) => r.key)), about = new Set(list.map((r) => r.event).filter(Boolean)), old = alerts.peek().filter((a) => !keys.has(a.key)), stay = old.filter((a) => !about.has(a.event));
  for (const a of old) if (!stay.includes(a)) clear(tagOf(a.key)); alerts.value = [...stay, ...list].slice(-6);
}
async function check() {
  if (!leader || busy) return; busy = true;
  try {
    const now = Date.now(), rest = settings.peek(PAUSE), over = !!rest && now >= rest.until, calm = inPause(rest, now), since = settings.peek('remind.last', now), last = Math.max(over ? Math.min(since, rest.from) : since, now - 3 * 86400000);
    // 安靜的時候，不急的先不算提醒過；時間到了再從開始安靜那一刻補看一次，中間重新整理也不會漏
    const due = (await collect(last - 60000, now)).filter((r) => !fired.has(r.key) && !(calm && !vital(r))); if (over && settings.peek(PAUSE) === rest) settings.set(PAUSE, undefined);
    due.forEach((r) => fired.set(r.key, now)); settings.set('remind.last', now); if (due.length) saveFired();
    const quiet = inQuiet() || !!hush.fn?.(), one = newest(due), fresh = one.filter((r) => now - r.t <= 15 * 60000), loud = fresh.filter((r) => r.urgent || !quiet); held.push(...fresh.filter((r) => !loud.includes(r)));
    let late = one.filter((r) => now - r.t > 15 * 60000); if (!quiet && !calm && held.length) { late = newest([...late, ...held].sort((a, b) => a.t - b.t)).filter((r) => !r.event || !loud.some((x) => x.event === r.event)); held = []; }
    for (const r of loud) if (toSystem(r)) { r.sent = true; show({ title: r.title, body: r.body, tag: tagOf(r.key), url: r.open, actions: r.actions, keep: r.urgent }).then((ok) => { if (!ok) { r.sent = false; alerts.value = [...alerts.peek()]; } }); }
    put(loud); if (loud.some(wayOf) && settings.peek('remind.sound', true) && !document.hidden) chime();
    if (late.length) put(late.length === 1 ? late : [{ key: 'late' + now, title: `${over ? '安靜' : '你不在'}的時候有 ${late.length} 個提醒`, list: late, icon: 'clock-counter-clockwise', t: now, open: '#/today' }]);
    upcoming.value = (await collect(now, now + 48 * 3600000)).filter((r) => !fired.has(r.key)); schedulePush(upcoming.peek().filter((r) => !isSilent(r)));
  } finally { busy = false; plan(); }
}
// ---------- 先安靜一陣子、這次不要 ----------
const PAUSE = 'remind.pause', SKIP = 'remind.skip';                               // PAUSE：{ from, until } 毫秒；SKIP：{ 提醒的 key: 那一次的時間 }
const inPause = (p, t) => !!p && t >= p.from && t < p.until;
// 安靜的時候還是要說的：急的，和標成「重要」的那件事（網址最後一段就是那筆資料）
const vital = (r) => r.urgent || store.peek(String(r.open || '').split('?')[0].split('/').pop())?.priority === 'critical';
/** 這一則到時候會不會先收著：正在安靜而且不重要，或落在安靜時段裡 */
export const isSilent = (r) => !r.urgent && ((inPause(settings.peek(PAUSE), r.t) && !vital(r)) || inQuiet(new Date(r.t)));
/** 現在（或之後）要安靜的那一段 { from, until }，沒有就是 null。在畫面裡呼叫會跟著更新 */
export function pauseOf() { const p = settings.get(PAUSE); return p && Date.now() < p.until ? p : null; }
/** 安靜到 until（毫秒），急的和重要的還是會響；from 沒給就是從現在。回傳復原用的函式 */
export function pause(until, from) { const old = settings.peek(PAUSE), now = Date.now(); settings.set(PAUSE, { from: from ?? (inPause(old, now) ? old.from : now), until }); return () => settings.set(PAUSE, old); }
/** 恢復提醒：安靜時收著的，馬上一次告訴你 */
export function resume() { const old = settings.peek(PAUSE), now = Date.now(); if (old) settings.set(PAUSE, now > old.from ? { ...old, until: now } : undefined); return () => settings.set(PAUSE, old); }
/** 這次不要：只有這幾則不響，之後照舊 */
export function skip(list) { const l = [].concat(list), old = Date.now() - 86400000; settings.set(SKIP, (x) => ({ ...Object.fromEntries(Object.entries(x || {}).filter(([, t]) => t > old)), ...Object.fromEntries(l.map((r) => [r.key, r.t])) })); return () => unskip(l.map((r) => r.key)); }
export const unskip = (keys) => settings.set(SKIP, (x) => Object.fromEntries(Object.entries(x || {}).filter(([k]) => !keys.includes(k))));
export const isSkipped = (key) => key in settings.get(SKIP, {});
/** 接下來幾天會提醒的，照時間排好；提醒過的、這次不要的不在裡面 */
export async function coming(days = 7) { const now = Date.now(); return (await collect(now, now + days * 86400000)).filter((r) => !fired.has(r.key)); }

// ---------- 延後 ----------
// 自己沒有延後功能的來源（待辦、喝水、繳費…）共用這一份：只記住是哪一則，到時候回去問原本的來源，已經做完或改期的就不再提醒
const LATER = 'remind.later', again = (x) => ({ from: x.from, key: x.key, t: x.t });
export const later = (a, minutes = 10) => putOff(a, Date.now() + minutes * 60000);
/** 還沒響的先改到別的時間：原本那一次不響。它不算「剛剛說等一下」，所以安靜的時候照樣收著 */
export function laterAt(a, at) { const undo = [skip(a), putOff(a, at, { soft: true })]; return () => undo.forEach((f) => f()); }
function putOff(a, at, more) {
  const o = a.again || { from: a.source, key: a.key, t: a.t }, old = settings.peek(LATER, []), now = Date.now();
  settings.set(LATER, [...old.filter((x) => x.key !== o.key && x.at > now - 86400000), { ...again(o), at, ...more }]); return () => settings.set(LATER, old);
}
addReminders('later', async ({ from, to }) => (await Promise.all(settings.peek(LATER, []).filter((x) => x.at >= from && x.at <= to).map(async (x) => {
  const r = ((await sources.get(x.from)?.({ from: x.t - 1000, to: x.t + 1000 })) || []).find((y) => y.key === x.key); return r && { ...r, key: `${x.key}~${x.at}`, at: x.at, urgent: x.soft ? r.urgent : true, again: again(x) };
}))).filter(Boolean));
function plan() { clearTimeout(timer); const n = upcoming.peek()[0]; timer = setTimeout(check, Math.max(400, Math.min(30000, n ? n.t - Date.now() + 50 : 30000))); }
function saveFired() { const old = Date.now() - 8 * 86400000; for (const [k, t] of fired) if (t < old) fired.delete(k); db.kvSet('remind.fired', [...fired]); }
// 兩個柔和的音，不用音檔
function chime() { try { const C = new (window.AudioContext || window.webkitAudioContext)(), t = C.currentTime; [659, 880].forEach((f, i) => { const o = C.createOscillator(), g = C.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t + i * 0.16); g.gain.linearRampToValueAtTime(0.09, t + i * 0.16 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.16 + 0.7); o.connect(g).connect(C.destination); o.start(t + i * 0.16); o.stop(t + i * 0.16 + 0.75); }); setTimeout(() => C.close(), 1400); } catch { /* 瀏覽器還不讓出聲 */ } }
export async function startReminders() {
  await ready; fired = new Map((await db.kvGet('remind.fired')) || []); if (settings.peek('remind.last') === undefined) settings.set('remind.last', Date.now());
  const run = () => { leader = true; check(); return new Promise(() => {}); };
  if (navigator.locks) navigator.locks.request('chizu-remind', run); else run();
  let d = 0; const soon = () => { clearTimeout(d); d = setTimeout(check, 700); }; store.on(soon); effect(() => { for (const k of [PAUSE, SKIP, LATER]) settings.get(k); untracked(soon); }); document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  // 從系統通知按下按鈕
  navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type !== 'cz-action') return; const a = alerts.peek().find((x) => tagOf(x.key) === e.data.tag), act = a?.actions?.find((x) => x.id === e.data.action); if (act) { act.run(); dismiss(a.key); } });
}
export { permission, check as checkReminders, chime };
