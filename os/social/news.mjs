// 真人好友的新訊息，人不在那個聊天室時也看得到：靈動島跳一下、響那位好友的鈴聲、記進通知中心，主畫面「聊天」的數字跟著變。
// 只在外殼（index.html）跑一份，由 os/link-guests.js 等畫面閒下來才載入；沒有真人聊天的帳號不載，也不會多開一條連線。
//
// 該不該提醒由伺服器的 warmth_link_news 決定（免打擾、特別關注、靜音傳送、隱藏、封鎖、訊息串），這裡只管這台裝置：
//   設定 › 通知與聲音的「訊息通知」「通知預覽」「深夜勿擾」（YWPreferences，跟角色的訊息同一份），
//   正在看的那個聊天室不提醒（上面蓋著小程式就會跳），停在聊天列表時只響不跳（列表自己會變），畫面沒在前面時交給推播。
import { rpc, uid, prefs } from './net.mjs';
import { vault } from './media.mjs';
import { ring, unlock } from './rings.mjs';

const KEY = 'warmth.link.badge', NEW = 60000, L = window.WarmthLink;   // NEW：比這更早的不補跳，只算進數字
const settings = () => { try { return window.YWPreferences.notifications(); } catch { return { notify: true, preview: 'full' }; } };
const quiet = () => { try { return !!window.YWPreferences.quiet(); } catch { return false; } };
const island = () => window.WarmthIsland, center = () => window.WarmthNotify;

/** 現在看著哪裡：{ room, home, covered } 聊天室（covered＝上面蓋著小程式或訊息串）、{ inbox:true } 聊天列表、{} 其他 */
export function looking() {
  if (document.hidden) return {};
  try {
    const w = document.querySelector('.wos-win.top iframe')?.contentWindow, X = w?.WarmthLinkExt, C = X?.S?.chat;
    if (C && !w.WarmthLink.hidden()) return { room: C.id, home: C.info?.parent || C.id, covered: !!X.over?.stage };
    if (!C && w?.WOS?.instance?.()?.state?.view !== 'chat' && w?.document.querySelector('[data-cs-tab="inbox"]')) return { inbox: true };
  } catch { /* 那一頁正在換 */ }
  return {};
}

/** 圖示的數字：主畫面、聊天首頁讀 localStorage 的這一筆，變了會收到 storage 事件 */
function badge(r) {
  try {
    const old = JSON.parse(localStorage.getItem(KEY) || 'null') || {}, next = { ...old, u: uid(), unread: r.unread || 0, requests: (r.requests || 0) + (r.strangers || 0), at: Date.now() };
    if (old.u !== next.u || old.unread !== next.unread || old.requests !== next.requests) localStorage.setItem(KEY, JSON.stringify(next));
  } catch { /* 存不進去只是數字慢一點 */ }
}

const face = async (id) => { try { return (await vault.get('face', id))?.u || ''; } catch { return ''; } };
const open = (x) => window.WarmthOS?.nav(new URL('os/Link.html#room=' + x.room + '&msg=' + x.id + (x.thread ? '&thread=' + x.thread : '') + (x.call ? '&call=1' : ''), document.baseURI).href, {});

let off = null, timer = 0, last = null, busy = false, again = false, owner = '', call = null, rang = 0;
/** 電話不響了：接了、掛了、點開了或過了 30 秒 */
const hang = () => { const c = call; if (!c) return; call = null; clearTimeout(c.t); c.stop?.(); island()?.friendOff?.(c.key); };

async function show(x, now) {
  const P = settings(), at = looking(), here = at.room === x.room || (x.thread && at.home === x.room); if (!P.notify || (here && !at.covered)) return;
  const full = P.preview === 'full', key = 'room:' + (x.thread || x.room), age = Math.max(0, now - Date.parse(x.at)); if (age > NEW) return;
  const what = x.call === 'videocall' ? '視訊通話' : '語音通話', say = x.call ? what : full ? x.text : '傳了一則訊息', text = x.group ? x.who + '：' + say : say;
  center()?.friend?.({ key, room: x.room, id: x.id, thread: x.thread || '', call: !!x.call, name: x.title, text: x.call || full ? text : '傳了一則訊息', at: Date.parse(x.at), full: full || !!x.call });
  if (document.hidden) return;   // 沒在看這個 App：由系統的推播通知，不在背景出聲
  const pic = x.group ? '' : await face(x.from);
  if (x.call) {
    if (call?.id === x.id) return; hang(); const mine = call = { room: x.room, id: x.id, key, stop: null, t: setTimeout(() => call === mine && hang(), Math.max(4000, 30000 - age)) };
    if (!here && !quiet()) ring(x.from, 'call').then((stop) => { if (call === mine) mine.stop = stop; else stop(); });   // 就在那個聊天室裡的話，由聊天室自己響（os/link/bond.mjs）
    island()?.friend?.({ key, name: x.title, text: '邀請你' + what, avatar: pic, secs: 30, tap: () => { hang(); open(x); }, gone: () => call === mine && hang() });
    return;
  }
  if (!quiet() && Date.now() - rang > 1500) { rang = Date.now(); ring(x.group ? '' : x.from, 'msg'); }
  if (!at.inbox) island()?.friend?.({ key, name: x.title, text, avatar: pic, tap: () => open(x) });
}

async function look() {
  if (busy) { again = true; return; } busy = true; const me = owner;
  try {
    const r = await rpc('news', { p_after: last == null ? null : 0 }); if (me !== owner || !r) return;
    badge(r);
    if (last != null) {
      if (r.items.length < 8) center()?.friendsRead?.(r.items.map((x) => 'room:' + (x.thread || x.room)));   // 看過的從通知中心拿掉；一次最多回八個聊天室，滿了就先不動
      if (call && !r.items.some((x) => x.id === call.id && x.call)) hang();
      const now = Date.parse(r.now) || Date.now(); for (const x of r.items.filter((y) => y.id > last).slice(0, 3).reverse()) await show(x, now);
    }
    last = Math.max(last || 0, r.last || 0);
  } catch (e) { if (e?.code === 'MISSING' || e?.code === 'AUTH') stop(); }   // 伺服器還沒更新：聊天首頁照舊自己響（os/friends.js）
  finally { busy = false; if (again) { again = false; soon(200); } }
}
function soon(ms) { clearTimeout(timer); timer = setTimeout(look, ms); }

/** 開始盯著（已經在盯就不動）；換帳號或登出叫 stop() */
export function start() {
  if (off || !L?.session()) return; owner = uid(); last = null; let live = false;
  const cut = L.listen((topic, net, stage) => {
    if (topic === 'fallback') { live = false; return; }
    if (stage === 'ready') live = true;
    // 正在看的聊天室會先標成已讀，等一下再問就不會提醒剛看到的那一則
    if (['room', 'list', 'sync'].includes(topic)) soon(topic === 'sync' ? 400 : 700); else if (topic === 'read') soon(1500); else if (topic === 'activity' && call) soon(150);
  });
  const beat = setInterval(() => { if (!document.hidden && !live) soon(0); }, 30000), wake = () => { if (!document.hidden) soon(300); };   // 沒有即時連線時半分鐘看一次
  document.addEventListener('visibilitychange', wake);
  off = () => { cut?.(); clearInterval(beat); document.removeEventListener('visibilitychange', wake); };
  window.WarmthNews = { unlock };   // 有這個就代表外殼在響：聊天首頁、聊天室不重複響；第一個手勢由 os/bridge.js 轉告
  prefs.get('ring:default').catch(() => {});
  import('./quiet.mjs').then((m) => m.mirror()).catch(() => {});   // 夜間勿擾也套用到背景推播
  look();
}
export function stop() { off?.(); off = null; clearTimeout(timer); hang(); owner = ''; last = null; delete window.WarmthNews; }
