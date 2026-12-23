// 社交功能跟伺服器說話的地方：包住 window.WarmthLink（os/link-api.js，頁面要先載入它）。
// 規則：Realtime 只會說「有東西變了」，內容一律再用 RPC 拿；權限全部由伺服器判斷，這裡不做任何放行。
import { h, btn, empty, icon, waiting } from './kit.mjs';
import { uuid } from '../shared/uuid.mjs';
export { uuid };
const L = () => window.WarmthLink;
const fail = (code, message) => Object.assign(new Error(message), { code });

/** rpc('contacts', { p_known: {} }) → warmth_link_contacts。錯誤有 .code（LINK_XXX、MISSING、NET、AUTH）和看得懂的 .message */
export const rpc = (name, args, signal) => (L() ? L().rpc(name, args || {}, signal) : Promise.reject(fail('MISSING', '聯機功能還沒載入')));
export const uid = () => L()?.session()?.id || '';
export const me = () => L()?.me() || null;
export const minor = () => !!L()?.protectedMode?.();
/** 這次登入還是不是同一個人：等很久的動作做完之前再問一次 */
export const guard = () => L()?.loginGuard?.() || (() => true);
export const hidden = () => (L()?.hidden ? L().hidden() : document.hidden);
/** 沒有這個 RPC（伺服器還沒更新）就回 fallback，其他錯誤照丟 */
export const maybe = (p, fallback) => p.catch((e) => { if (e?.code === 'MISSING') return fallback; throw e; });

/** 開始用之前：確認登入與伺服器。可以用就叫 start(我的名片)，不能用就畫一頁說明 */
export async function enter(stage, title, start) {
  const wait = stage.push((v) => { v.title(title); v.draw(() => waiting()); }, null, { instant: true });
  const go = async () => {
    const gate = L() ? await L().ready(true) : { state: 'notDeployed', msg: '這個版本沒有接上雲端。' };
    if (!wait.alive) return;
    if (gate.state === 'ok') { start(gate.me); if (stage.views.length > 1 && stage.views[0] === wait) { stage.views.shift(); wait.el.remove(); } return; }
    const W = window.WOS, out = gate.state === 'signedOut';
    wait.draw(() => h('div', { style: { paddingTop: '56px' } }, empty({ icon: out ? 'user' : gate.state === 'offline' ? 'cloud-off' : 'hourglass', title: out ? '先登入 WARMTH 帳號' : gate.state === 'offline' ? '連不上伺服器' : '聯機功能還沒開通', text: gate.msg,
      action: out ? { label: '帳號與登入', onclick: () => W?.go?.('Account') } : null }), h('div', { style: { textAlign: 'center' } }, btn('再試一次', stage.run(go), { kind: 'text', icon: 'refresh' }))));
  };
  await go();
}

/** 盯著某幾個主題：變了就叫 refresh()。連上即時通知時很久才保底問一次，沒連上就輪詢；頁面被蓋住時先記著，回來再問。
    回傳 { now(), stop() }，關頁時要 stop（v.on(watch(…).stop)）。 */
export function watch(topics, refresh, { live = 90000, poll = 15000, first = false } = {}) {
  const want = new Set([].concat(topics)); let stopped = false, on = false, busy = false, again = false, dirty = false, t = 0, fails = 0;
  const plan = (ms) => { clearTimeout(t); if (!stopped) t = setTimeout(run, ms); };
  async function run() {
    if (stopped) return;
    if (hidden()) { dirty = true; return; }
    if (busy) { again = true; return; }
    busy = true; dirty = false;
    try { await refresh(); fails = 0; } catch (e) { fails++; if (e?.code === 'AUTH' || e?.code === 'MISSING') { stop(); return; } }
    busy = false; plan(again ? 60 : fails ? Math.min(60000, 3000 * 2 ** fails) : on ? live : poll); again = false;
  }
  const off = L()?.listen?.((topic, net, stage) => {
    if (topic === 'fallback') { on = false; return; }
    if (stage === 'ready' || (!net && topic !== 'sync')) on = true;
    if (topic === 'sync' || want.has(topic) || want.has('*')) plan(topic === 'sync' ? 250 : 60);
  }) || (() => {});
  const wake = () => { if (!hidden() && (dirty || document.visibilityState === 'visible')) plan(dirty ? 0 : 400); };
  const evs = ['visibilitychange', 'wos:uncovered', 'wos:shown'];
  evs.forEach((e) => document.addEventListener(e, wake));
  function stop() { stopped = true; clearTimeout(t); off(); evs.forEach((e) => document.removeEventListener(e, wake)); }
  if (first) run(); else plan(live / 3);
  return { stop, now: () => plan(0) };
}

// ---------- 這台裝置上的小快取 ----------
// 鍵用 warmth.acct.social.*：只留在這台裝置、換帳號看不到、不會進雲端存檔。朋友寫的內容只能放這種地方。
/** const c = cache('contacts'); c.get(); c.set(value)；太大或滿了就放棄，不影響功能 */
export function cache(name, max = 600000) {
  const key = 'warmth.acct.social.' + name;
  return {
    get() { try { const j = JSON.parse(localStorage.getItem(key) || 'null'); return j && j.u === uid() ? j.v : null; } catch { return null; } },
    at() { try { const j = JSON.parse(localStorage.getItem(key) || 'null'); return j && j.u === uid() ? j.t : 0; } catch { return 0; } },
    set(v) { try { const s = JSON.stringify({ u: uid(), t: Date.now(), v }); if (s.length <= max) localStorage.setItem(key, s); else localStorage.removeItem(key); } catch { /* 空間不夠：不快取 */ } return v; },
    drop() { try { localStorage.removeItem(key); } catch { /* 略過 */ } }
  };
}
/** 先給快取、再給伺服器的：load(讀取函式, 畫(資料, 是不是舊的)) */
export async function fresh(store, read, paint) {
  const old = store.get(); if (old) paint(old, true);
  try { const v = await read(); store.set(v); paint(v, false); return v; } catch (e) { if (!old) throw e; paint(old, true, e); return old; }
}
export const chip = (text, glyph) => h('span.so-tag.quiet', glyph && icon(glyph), text);
