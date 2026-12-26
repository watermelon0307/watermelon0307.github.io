// 提醒：日曆、待辦、習慣、流程……各自登記來源，時間到就提醒。
// 同時開很多分頁時只有一頁負責；安靜時段的提醒先收著，時段結束再一次告訴你；不會為了同一件事一直催。
import { signal } from './lib.mjs';
import { settings } from './settings.mjs';
import { store, ready } from './store.mjs';
import { db } from './db.mjs';
import { hm, mins } from './time.mjs';
import { show, clear, permission, schedulePush } from './notify.mjs';

const sources = new Map();
// 來源：async ({ from, to }) → [{ key, at:毫秒, title, body, icon, tone, open:'#/…', urgent?, actions:[{ id, label, run() }] }]
// key 要固定（同一個提醒永遠同一個），已經提醒過的不會再響
export function addReminders(id, fn) { sources.set(id, fn); return () => sources.delete(id); }
export const alerts = signal([]);                                                 // 目前畫面上的提醒卡
export const dismiss = (key) => { alerts.value = alerts.peek().filter((a) => a.key !== key); clear(tagOf(key)); };
export const upcoming = signal([]);                                               // 接下來 48 小時，今日頁與設定頁會用
const tagOf = (k) => ('cz-' + k).replace(/[^\w-]/g, '_').slice(0, 60);
let fired = new Map(), leader = false, timer = 0, busy = false, held = [];

// remind.hush：人在要安靜的房間裡（會議、上課）；remind.focus：正在專注，而且選了「先收起提醒」
export const inQuiet = (d = new Date()) => { if (settings.peek('remind.hush') || settings.peek('remind.focus')) return true; const q = settings.peek('remind.quiet', { on: true, from: '23:00', to: '07:30' }); if (!q.on) return false; const n = mins(hm(d)), a = mins(q.from), b = mins(q.to); return a <= b ? n >= a && n < b : n >= a || n < b; };
async function collect(from, to) { const out = []; await Promise.all([...sources].map(async ([id, fn]) => { try { for (const r of (await fn({ from, to })) || []) out.push({ ...r, source: id, t: +r.at || Date.parse(r.at) }); } catch (e) { console.warn('提醒來源出錯', id, e); } })); return out.filter((r) => r.t >= from && r.t <= to).sort((a, b) => a.t - b.t); }
function put(list) { if (!list.length) return; const keys = new Set(list.map((r) => r.key)); alerts.value = [...alerts.peek().filter((a) => !keys.has(a.key)), ...list].slice(-6); }
async function check() {
  if (!leader || busy) return; busy = true;
  try {
    const now = Date.now(), last = Math.max(settings.peek('remind.last', now), now - 3 * 86400000), due = (await collect(last - 60000, now)).filter((r) => !fired.has(r.key));
    due.forEach((r) => fired.set(r.key, now)); settings.set('remind.last', now); if (due.length) saveFired();
    const quiet = inQuiet(), late = due.filter((r) => now - r.t > 15 * 60000), fresh = due.filter((r) => now - r.t <= 15 * 60000), loud = fresh.filter((r) => r.urgent || !quiet); held.push(...fresh.filter((r) => !loud.includes(r)));
    if (!quiet && held.length) { late.push(...held); held = []; }
    put(loud); for (const r of loud) if (document.hidden || settings.peek('remind.system', true)) show({ title: r.title, body: r.body, tag: tagOf(r.key), url: r.open, actions: r.actions, keep: r.urgent });
    if (loud.length && settings.peek('remind.sound', true) && !document.hidden) chime();
    if (late.length) put(late.length === 1 ? late : [{ key: 'late' + now, title: `你不在的時候有 ${late.length} 個提醒`, list: late, icon: 'clock-counter-clockwise', t: now, open: '#/today' }]);
    upcoming.value = (await collect(now, now + 48 * 3600000)).filter((r) => !fired.has(r.key)); schedulePush(upcoming.peek());
  } finally { busy = false; plan(); }
}
function plan() { clearTimeout(timer); const n = upcoming.peek()[0]; timer = setTimeout(check, Math.max(400, Math.min(30000, n ? n.t - Date.now() + 50 : 30000))); }
function saveFired() { const old = Date.now() - 8 * 86400000; for (const [k, t] of fired) if (t < old) fired.delete(k); db.kvSet('remind.fired', [...fired]); }
// 兩個柔和的音，不用音檔
function chime() { try { const C = new (window.AudioContext || window.webkitAudioContext)(), t = C.currentTime; [659, 880].forEach((f, i) => { const o = C.createOscillator(), g = C.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t + i * 0.16); g.gain.linearRampToValueAtTime(0.09, t + i * 0.16 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.16 + 0.7); o.connect(g).connect(C.destination); o.start(t + i * 0.16); o.stop(t + i * 0.16 + 0.75); }); setTimeout(() => C.close(), 1400); } catch { /* 瀏覽器還不讓出聲 */ } }
// 不是排好的提醒、而是現在就要說的事（流程的通知、外掛）：安靜時段只放卡片，不出聲、不跳系統通知
export function announce(r) {
  const item = { t: Date.now(), icon: 'bell', ...r, key: r.key || 'say' + Date.now() }, loud = r.urgent || !inQuiet(); put([item]);
  if (loud && (r.system || document.hidden) && r.system !== false) show({ title: item.title, body: item.body, tag: tagOf(item.key), url: item.open, actions: item.actions, keep: item.urgent });
  if (loud && settings.peek('remind.sound', true) && !document.hidden) chime(); return loud;
}
export async function startReminders() {
  await ready; fired = new Map((await db.kvGet('remind.fired')) || []); if (settings.peek('remind.last') === undefined) settings.set('remind.last', Date.now());
  const run = () => { leader = true; check(); return new Promise(() => {}); };
  if (navigator.locks) navigator.locks.request('chizu-remind', run); else run();
  let d = 0; store.on(() => { clearTimeout(d); d = setTimeout(check, 700); }); document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  // 從系統通知按下按鈕
  navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type !== 'cz-action') return; const a = alerts.peek().find((x) => tagOf(x.key) === e.data.tag), act = a?.actions?.find((x) => x.id === e.data.action); if (act) { act.run(); dismiss(a.key); } });
}
export { permission, check as checkReminders };
