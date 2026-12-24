// 社交功能跟伺服器說話的地方：包住 window.WarmthLink（os/link-api.js，頁面要先載入它）。
// 規則：Realtime 只會說「有東西變了」，內容一律再用 RPC 拿；權限全部由伺服器判斷，這裡不做任何放行。
import { h, btn, empty, icon, waiting } from './kit.mjs';
import { uuid } from '../shared/uuid.mjs';
export { uuid };
const L = () => window.WarmthLink;
const fail = (code, message) => Object.assign(new Error(message), { code });

/** rpc('contacts', { p_known: {} }) → warmth_link_contacts。錯誤有 .code（LINK_XXX、MISSING、NET、AUTH）和看得懂的 .message */
export const rpc = (name, args, signal) => (L() ? L().rpc(name, args || {}, signal) : Promise.reject(fail('MISSING', '聯機功能還沒載入')));
/** 登入帳號的編號：只拿來分開這台裝置上的快取。跟伺服器給的人比對要用 pid() */
export const uid = () => L()?.session()?.id || '';
/** 我的名片 { id, code, nickname, avatar, handle, uid, sign, mood }；還沒連上是 null */
export const me = () => L()?.me() || (kept && kept.u === uid() ? kept.v : null);
let kept = null;   // 連不上、先看這台裝置上次存的東西時：上次認到的名片（見 enter 的 away）
/** 我在好友系統裡的編號：訊息的 sender、內容的 author、標記的 p 都是這個 */
export const pid = () => me()?.id || '';
export const minor = () => !!L()?.protectedMode?.();
/** 這次登入還是不是同一個人：等很久的動作做完之前再問一次 */
export const guard = () => L()?.loginGuard?.() || (() => true);
export const hidden = () => (L()?.hidden ? L().hidden() : document.hidden);
/** 沒有這個 RPC（伺服器還沒更新）就回 fallback，其他錯誤照丟 */
export const maybe = (p, fallback) => p.catch((e) => { if (e?.code === 'MISSING') return fallback; throw e; });

/** 開始用之前：確認登入與伺服器。可以用就叫 start(我的名片)，不能用就畫一頁說明。
    away：連不上的時候先問它，這台裝置有上次存的東西可以看就回 true，一樣開始，接上了再補認一次 */
export async function enter(stage, title, start, { away } = {}) {
  const wait = stage.push((v) => { v.title(title); v.draw(() => waiting()); }, null, { instant: true });
  const go = async () => {
    let gate = L() ? await L().ready(true) : { state: 'notDeployed', msg: '這個版本沒有接上雲端。' };
    if (!wait.alive) return;
    if (away && gate.state === 'ok') cache('me').set(gate.me);
    if (away && gate.state === 'offline' && cache('me').get() && await away()) {
      kept = { u: uid(), v: cache('me').get() }; gate = { state: 'ok', me: kept.v };
      const again = async () => { if ((await L().ready(true)).state === 'offline') setTimeout(again, 10000); }; setTimeout(again, 10000);
    }
    if (gate.state === 'ok') {
      await start(gate.me);   // 畫面是用到才載入的，要等它真的疊上去
      if (stage.views.length > 1 && stage.views[0] === wait) { stage.views.shift(); wait.dead = true; wait.redraw.stop(); wait.el.remove(); }
      else if (wait.alive && stage.top === wait) wait.draw(() => empty({ icon: 'refresh', title: '這一頁還沒載入', text: '可能是更新到一半，重新整理一次就好。', action: { label: '重新整理', onclick: () => location.reload() } }));
      return;
    }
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
  let when = Infinity;   // 下一次預定的時間
  const plan = (ms) => { clearTimeout(t); if (!stopped) { when = Date.now() + ms; t = setTimeout(run, ms); } };
  const soon = (ms) => { if (busy) again = true; else plan(ms); };   // 正在讀的時候又有變：讀完再讀一次。只設時間不行，剛好讀完的那一刻會被下一次保底清掉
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
    if (topic === 'mini_own') { if (want.has('mini')) { if (busy) again = true; else if (when - Date.now() > 700) plan(700); } return; }   // 自己改的（可能是另一台裝置）：這一台多半已經有了，慢一點、合併著拿
    if (topic === 'sync' || want.has(topic) || want.has('*')) soon(topic === 'sync' ? 250 : 60);
  }) || (() => {});
  const wake = () => { if (!hidden() && (dirty || document.visibilityState === 'visible')) plan(dirty ? 0 : 400); };
  const evs = ['visibilitychange', 'wos:uncovered', 'wos:shown'];
  evs.forEach((e) => document.addEventListener(e, wake));
  function stop() { stopped = true; clearTimeout(t); off(); evs.forEach((e) => document.removeEventListener(e, wake)); }
  if (first) run(); else plan(live / 3);
  return { stop, now: () => soon(0) };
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
// ---------- 跟著帳號走的設定（草稿、常用回覆、裝扮、通知偏好） ----------
// 伺服器一份、這台裝置一份：先改自己的，再送出去；別台改過會收到 'prefs' 通知。伺服器還沒更新時只留在這台。
/** await prefs.get('templates', [])、prefs.set('templates', list)、prefs.on('draft:', () => …)。鍵名：小寫開頭，英數 _ . : -；一份最多 32 KB */
export const prefs = {
  box: null, subs: new Set(), timers: new Map(),
  local() { return (this.box ||= cache('prefs', 1500000)); },
  read() { return this.local().get() || {}; },
  /** 這台裝置現在知道的值（不等網路） */
  peek(key, fallback = null) { const x = this.read()[key]; return x && x.v != null ? x.v : fallback; },
  async get(key, fallback = null) { await (this.first ||= this.pull().catch(() => { this.first = null; })); return this.peek(key, fallback); },
  /** 前綴底下的全部：{ 鍵: 值 } */
  list(prefix) { return Object.fromEntries(Object.entries(this.read()).filter(([k, x]) => k.startsWith(prefix) && x.v != null).map(([k, x]) => [k, x.v])); },
  async pull() {
    const who = uid(), r = await maybe(rpc('prefs'), null); if (!r || who !== uid()) return;
    const mine = this.read(), next = {}; let dirty = false;
    for (const [k, x] of Object.entries(r)) { const t = Date.parse(x.at); next[k] = mine[k] && mine[k].t > t ? mine[k] : { v: x.v, t }; }
    for (const [k, x] of Object.entries(mine)) if (!next[k] && x.w) next[k] = x;   // w＝還沒送到伺服器
    dirty = JSON.stringify(next) !== JSON.stringify(mine); this.local().set(next);
    for (const [k, x] of Object.entries(next)) if (x.w) this.push(k);
    if (dirty) this.tell('');
  },
  /** 馬上存在這台，稍等一下再送出（wait 毫秒，連續打字用長一點）。null＝刪掉 */
  set(key, v, wait = 600) { const all = this.read(); all[key] = { v, t: Date.now(), w: 1 }; this.local().set(all); this.tell(key); clearTimeout(this.timers.get(key)); return new Promise((ok) => this.timers.set(key, setTimeout(() => this.push(key).then(ok, ok), wait))); },
  async push(key) {
    const x = this.read()[key]; if (!x?.w) return;
    const r = await maybe(rpc('pref_set', { p_key: key, p_value: x.v, p_at: new Date(x.t).toISOString() }), null).catch(() => null); if (!r) return;
    const all = this.read(); if (all[key]?.t !== x.t) return;   // 等的時候又改了：下一次再送
    if (r.newer) { all[key] = { v: r.v, t: Date.parse(r.at) }; this.tell(key); } else if (x.v == null) delete all[key]; else delete all[key].w;
    this.local().set(all);
  },
  tell(key) { for (const [prefix, fn] of [...this.subs]) if (!key || key.startsWith(prefix)) { try { fn(key); } catch (e) { console.warn('[social]', e); } } },
  /** 有變就叫 fn；回傳取消 */
  on(prefix, fn) { const x = [prefix, fn]; this.subs.add(x); this.ear ||= L()?.listen?.((topic, net) => { if (topic === 'prefs' && !net) this.pull().catch(() => {}); }); return () => this.subs.delete(x); }
};
/** 先給快取、再給伺服器的：load(讀取函式, 畫(資料, 是不是舊的)) */
export async function fresh(store, read, paint) {
  const old = store.get(); if (old) paint(old, true);
  try { const v = await read(); store.set(v); paint(v, false); return v; } catch (e) { if (!old) throw e; paint(old, true, e); return old; }
}
export const chip = (text, glyph) => h('span.so-tag.quiet', glyph && icon(glyph), text);
