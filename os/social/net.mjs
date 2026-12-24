// 社交功能跟伺服器說話的地方：包住 window.WarmthLink（os/link-api.js，頁面要先載入它）。
// 規則：Realtime 只會說「有東西變了」，內容一律再用 RPC 拿；權限全部由伺服器判斷，這裡不做任何放行。
import { h, btn, empty, icon, waiting } from './kit.mjs';
import { asContent } from './dom.mjs';
import { uuid } from '../shared/uuid.mjs';
export { uuid };
const L = () => window.WarmthLink;
const fail = (code, message) => Object.assign(new Error(message), { code });

/** rpc('contacts', { p_known: {} }) → warmth_link_contacts。錯誤有 .code（LINK_XXX、MISSING、NET、AUTH）和看得懂的 .message */
export const rpc = (name, args, signal) => (L() ? L().rpc(name, args || {}, signal) : Promise.reject(fail('MISSING', '好友功能還沒載入')));
/** 登入帳號的編號：只拿來分開這台裝置上的快取。跟伺服器給的人比對要用 pid() */
export const uid = () => L()?.session()?.id || '';
/** 我的名片 { id, code, nickname, avatar, handle, uid, sign, mood }；還沒連上是 null */
export const me = () => L()?.me() || null;
/** 我在好友系統裡的編號：訊息的 sender、內容的 author、標記的 p 都是這個 */
export const pid = () => me()?.id || '';
/** 未成年帳號：這台裝置記得的，或伺服器說的（換了裝置也算） */
export const minor = () => !!L()?.protectedMode?.() || !!me()?.minor;
/** 這次登入還是不是同一個人：等很久的動作做完之前再問一次 */
export const guard = () => L()?.loginGuard?.() || (() => true);
export const hidden = () => (L()?.hidden ? L().hidden() : document.hidden);
/** 訊息的一行預覽：拿掉排版的記號 */
export const gist = (t) => L()?.gist?.(t) ?? String(t || '');
/** 沒有這個 RPC（伺服器還沒更新）就回 fallback，其他錯誤照丟 */
export const maybe = (p, fallback) => p.catch((e) => { if (e?.code === 'MISSING') return fallback; throw e; });

/** 開始用之前：確認登入與伺服器。可以用就叫 start(我的名片)，不能用就畫一頁說明 */
export async function enter(stage, title, start) {
  const wait = stage.push((v) => { v.title(title); v.draw(() => waiting()); }, null, { instant: true });
  const go = async () => {
    const gate = L() ? await L().ready(true) : { state: 'notDeployed', msg: '這個版本沒有接上雲端。' };
    if (!wait.alive) return;
    if (gate.state === 'ok') {
      await start(gate.me);   // 畫面是用到才載入的，要等它真的疊上去
      if (stage.views.length > 1 && stage.views[0] === wait) { stage.views.shift(); wait.dead = true; wait.redraw.stop(); wait.el.remove(); }
      else if (wait.alive && stage.top === wait) wait.draw(() => empty({ icon: 'refresh', title: '這一頁還沒載入', text: '可能是更新到一半，重新整理一次就好。', action: { label: '重新整理', onclick: () => location.reload() } }));
      return;
    }
    const W = window.WOS, out = gate.state === 'signedOut', held = gate.state === 'held';
    wait.draw(() => h('div', { style: { paddingTop: '56px' } }, empty({ icon: held ? 'ban' : out ? 'user' : gate.state === 'offline' ? 'cloud-off' : 'hourglass', title: held ? '好友功能已停用' : out ? '先登入 WARMTH 帳號' : gate.state === 'offline' ? '連不上伺服器' : '好友功能還沒開通', text: held ? String(gate.msg || '').replace(/^好友功能已停用，?/, '') : /^現在連不上/.test(gate.msg) ? '請檢查網路' : gate.msg,
      action: held ? { label: '查看處理結果', onclick: () => import('./go.mjs').then((m) => m.go(stage, 'safety')) } : out ? { label: '帳號與登入', onclick: () => W?.go?.('Account') } : null }), h('div', { style: { textAlign: 'center' } }, btn('再試一次', stage.run(go), { kind: 'text', icon: 'refresh' }))));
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
    get() { try { const j = JSON.parse(localStorage.getItem(key) || 'null'); return j && j.u === uid() ? asContent(j.v) : null; } catch { return null; } },   // 朋友寫的內容存過一次，記號會不見，拿出來要再標
    at() { try { const j = JSON.parse(localStorage.getItem(key) || 'null'); return j && j.u === uid() ? j.t : 0; } catch { return 0; } },
    set(v) { try { const s = JSON.stringify({ u: uid(), t: Date.now(), v }); if (s.length <= max) localStorage.setItem(key, s); else localStorage.removeItem(key); } catch { /* 空間不夠：不快取 */ } return v; },
    drop() { try { localStorage.removeItem(key); } catch { /* 略過 */ } }
  };
}
// ---------- 跟著帳號走的設定（草稿、常用回覆、裝扮、通知偏好） ----------
// 伺服器一份、這台裝置一份：先改自己的，再送出去；別台改過會收到 'prefs' 通知。伺服器還沒更新時只留在這台。
/** await prefs.get('templates', [])、prefs.set('templates', list)、prefs.on('draft:', () => …)。鍵名：小寫開頭，英數 _ . : -；一份最多 32 KB */
export const prefs = {
  box: null, subs: new Set(), timers: new Map(), at: 0, seen: null,
  local() { return (this.box ||= cache('prefs', 1500000)); },
  read() { return this.local().get() || {}; },
  /** 這台裝置現在知道的值（不等網路） */
  peek(key, fallback = null) { const x = this.read()[key]; return x && x.v != null ? x.v : fallback; },
  async get(key, fallback = null) { await (this.first ||= this.pull().catch(() => { this.first = null; })); return this.peek(key, fallback); },
  /** 前綴底下的全部：{ 鍵: 值 } */
  list(prefix) { return Object.fromEntries(Object.entries(this.read()).filter(([k, x]) => k.startsWith(prefix) && x.v != null).map(([k, x]) => [k, x.v])); },
  async pull() {
    const who = uid(), r = await maybe(rpc('prefs'), null); if (!r || who !== uid()) return;
    this.at = Date.now();
    const mine = this.read(), next = {};
    for (const [k, x] of Object.entries(r)) { const t = Date.parse(x.at); next[k] = mine[k] && mine[k].t > t ? mine[k] : { v: x.v, t }; }
    for (const [k, x] of Object.entries(mine)) if (!next[k] && x.w) next[k] = x;   // w＝還沒送到伺服器
    this.local().set(next);
    for (const [k, x] of Object.entries(next)) if (x.w) this.push(k);
    // 同一台裝置上好幾頁共用一份快取：別頁先換好了，這一頁也要叫到，所以跟「這一頁上次說過的」比
    const now = this.shape(next), was = this.seen || {}, keys = Object.keys({ ...was, ...now }).filter((k) => now[k] !== was[k]); if (keys.length) this.tell(...keys);
  },
  /** 馬上存在這台，稍等一下再送出（wait 毫秒，連續打字用長一點）。null＝刪掉 */
  set(key, v, wait = 600) { const all = this.read(); all[key] = { v, t: Date.now(), w: 1 }; this.local().set(all); this.tell(key); clearTimeout(this.timers.get(key)); return new Promise((ok) => this.timers.set(key, setTimeout(() => this.push(key).then(ok, ok), wait))); },
  async push(key) {
    const x = this.read()[key]; if (!x?.w) return;
    const r = await maybe(rpc('pref_set', { p_key: key, p_value: x.v, p_at: new Date(x.t).toISOString() }), null).catch(() => null); if (!r) return;
    const all = this.read(); if (all[key]?.t !== x.t) return;   // 等的時候又改了：下一次再送
    if (r.newer) all[key] = { v: r.v, t: Date.parse(r.at) }; else if (x.v == null) delete all[key]; else { delete all[key].w; all[key].t = Date.parse(r.at) || x.t; }   // 記伺服器的時間：這台的時鐘快了幾分鐘，別台後來改的也收得到
    this.local().set(all); if (r.newer) this.tell(key);   // 先存好再說，聽到的人才拿得到新的
  },
  shape(all = this.read()) { return Object.fromEntries(Object.entries(all).filter(([, x]) => x.v != null).map(([k, x]) => [k, JSON.stringify(x.v)])); },
  tell(...keys) {
    const all = this.read(), seen = (this.seen ||= {}); for (const k of keys) if (all[k]?.v == null) delete seen[k]; else seen[k] = JSON.stringify(all[k].v);
    for (const [prefix, fn] of [...this.subs]) if (keys.some((k) => k.startsWith(prefix))) { try { fn(keys.length > 1 ? '' : keys[0]); } catch (e) { console.warn('[social]', e); } }
  },
  /** 有變就叫 fn；回傳取消。斷線重新接上（sync＋ready）、手機睡醒：中間漏掉的補問一次 */
  on(prefix, fn) {
    const x = [prefix, fn], late = () => { if (Date.now() - this.at > 5000) this.pull().catch(() => {}); }; this.seen ||= this.shape(); this.subs.add(x);
    if (!this.ear) { this.ear = L()?.listen?.((topic, net, stage) => { if (net) return; if (topic === 'prefs') this.pull().catch(() => {}); else if (topic === 'sync' && stage === 'ready') late(); }); if (this.ear) document.addEventListener('visibilitychange', () => { if (!document.hidden) late(); }); }
    return () => this.subs.delete(x);
  }
};
/** 先給快取、再給伺服器的：load(讀取函式, 畫(資料, 是不是舊的)) */
export async function fresh(store, read, paint) {
  const old = store.get(); if (old) paint(old, true);
  try { const v = await read(); store.set(v); paint(v, false); return v; } catch (e) { if (!old) throw e; paint(old, true, e); return old; }
}
export const chip = (text, glyph) => h('span.so-tag.quiet', glyph && icon(glyph), text);
