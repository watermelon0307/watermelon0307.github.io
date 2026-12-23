// 系統通知與背景推播。
// 畫面開著：直接跳系統通知。畫面關著：網頁不會自己醒來，要靠餘溫的推播服務（登入並由使用者打開才用），或把日程加進系統行事曆。
import { signal } from './lib.mjs';
import { settings } from './settings.mjs';
import { config, token, me } from './account.mjs';
import { shortId } from './id.mjs';

const has = typeof Notification !== 'undefined', sw = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
export const permission = signal(has ? Notification.permission : 'unsupported');   // default | granted | denied | unsupported
const ios = typeof navigator !== 'undefined' && /iPhone|iPad/.test(navigator.userAgent), standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const whyNot = () => (!has ? (ios && !standalone() ? 'iPhone 要先把芝芝加到主畫面，從主畫面打開，才能收到通知。' : '這個瀏覽器不支援通知。') : permission.value === 'denied' ? '通知被關掉了，要到瀏覽器的網站設定重新打開。' : '');
// 要在使用者按下按鈕時呼叫
export async function askPermission() { if (!has) return 'unsupported'; const p = await Notification.requestPermission(); permission.value = p; return p; }
const reg = async () => (sw ? navigator.serviceWorker.getRegistration() : null);
export async function show({ title, body = '', tag, url = '#/today', actions = [], silent = false, keep = false }) {
  if (permission.peek() !== 'granted') return false; if ('locked' in document.documentElement.dataset) { title = '芝芝提醒你'; body = '打開就看得到內容'; actions = []; }   // 上鎖時通知也不能把內容寫出來
  const opt = { body, tag, silent, requireInteraction: keep, icon: new URL('../icons/icon-192.png', import.meta.url).href, lang: 'zh-Hant', data: { url }, actions: actions.slice(0, 2).map((a) => ({ action: a.id, title: a.label })) };
  try { const r = await reg(); if (r?.active) { await r.showNotification(title, opt); return true; } delete opt.actions; const n = new Notification(title, opt); n.onclick = () => { window.focus(); import('./router.mjs').then((m) => m.go(url)); n.close(); }; return true; } catch { return false; }
}
export async function clear(tag) { const r = await reg(); (await r?.getNotifications?.({ tag }) || []).forEach((n) => n.close()); }

// ---- 背景推播（餘溫的推播服務；只送時間與標題，預設連標題都不送） ----
export const push = signal({ on: settings.peek('push.on', false), state: '' });
const device = () => settings.peek('push.id') || settings.set('push.id', 'chizu-' + shortId(16).toLowerCase());
async function call(method, path, body) { const c = await config(), t = await token(); if (!t) { const e = new Error('要先登入餘溫帳號'); e.code = 'login'; throw e; } const r = await fetch(c.url + '/functions/v1/push' + path, { method, headers: { apikey: c.key, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), j = await r.json().catch(() => ({})); if (!r.ok || j.ok === false) throw new Error(j.error || '推播服務沒有回應'); return j; }
const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
export async function enablePush() {
  if (whyNot()) throw new Error(whyNot()); if ((await askPermission()) !== 'granted') throw new Error('沒有通知權限，就沒辦法在關著的時候提醒你。');
  const c = await config(), h = await fetch(c.url + '/functions/v1/push', { headers: { apikey: c.key } }).then((r) => r.json()).catch(() => null); if (!h?.ready) throw new Error('推播服務現在連不上，晚一點再試。');
  const r = sw && (await navigator.serviceWorker.ready); if (!r?.pushManager) throw new Error('這個瀏覽器不支援推播。');
  const old = await r.pushManager.getSubscription(), key = b64(h.vapidPublicKey), same = old?.options?.applicationServerKey && new Uint8Array(old.options.applicationServerKey).join() === key.join(); if (old && !same) await old.unsubscribe();
  const s = (same && old) || (await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })), j = s.toJSON(); await call('POST', '/subscribe', { deviceId: device(), subscription: { endpoint: j.endpoint, keys: j.keys } });
  settings.set('push.on', true); push.value = { on: true, state: '' };
}
export async function disablePush() { settings.set('push.on', false); push.value = { on: false, state: '' }; last = ''; const r = await reg(); (await r?.pushManager?.getSubscription())?.unsubscribe(); if (me.peek().signedIn) await call('POST', '/unsubscribe', { deviceId: device() }); }
let last = '';
// 把接下來兩天的提醒整批排上去（最多 30 則，服務的上限）；沒有變就不送
export async function schedulePush(items) {
  if (!settings.peek('push.on', false) || settings.peek('ai.localOnly', false) || !me.peek().signedIn || !navigator.onLine) return;
  const full = settings.peek('push.detail', false), base = new URL('../', import.meta.url).pathname, now = Date.now(), list = items.filter((i) => i.t > now + 30000 && i.t < now + 47 * 3600000).slice(0, 30).map((i) => ({ id: i.key.replace(/[^\w-]/g, '_').slice(-60), at: i.t, kind: 'reminder', title: full ? i.title.slice(0, 60) : '芝芝提醒你', body: (full && (i.body || '').trim().slice(0, 120)) || (full ? '時間到了' : '有一件事時間到了，點開來看'), url: base + (i.open || '#/today'), tag: ('cz-' + i.key).replace(/[^\w-]/g, '_').slice(0, 60) }));
  const sign = JSON.stringify(list); if (sign === last) return; try { await call('PUT', '/schedule', { deviceId: device(), items: list }); last = sign; push.value = { on: true, state: '' }; } catch (e) { push.value = { on: true, state: e.message }; }
}
