// 每個人的裝扮（契約 D）：頭像框、氣泡、進場、像素小人。
//   want([編號]) 一起要，最多 60 個一批；of(編號) 拿手上有的（{ frame, bubble, enter, pixel, acc } 或 null）；on(fn) 有人換了就通知 fn(編號們)。
//   pixel(短碼, { scale, pose, flip, play }) → 畫布，主頁、共享空間、農場用。
// 載入後會把 kit 的 avatar.wear 換成真的：整個 App 用 avatar() 的地方自己有框。沒有人戴框的時候只多一個看不見的空節點。
import { avatar, css } from '../social/kit.mjs';
import { h } from '../social/dom.mjs';
import { cache, hidden, pid, rpc, uid } from '../social/net.mjs';

const TTL = 600000, UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i, store = cache('looks', 240000), subs = new Set();
let who = '', map = new Map(), frames = null, line = new Set(), soon = 0, last = 0, off = false;
/** 換帳號就換一份；編號 → { v:裝扮或 null, t:什麼時候問的 } */
function book() { if (who !== uid()) { who = uid(); map = new Map(Object.entries(store.get() || {})); } return map; }
const keep = () => { const all = [...book()].sort((a, b) => b[1].t - a[1].t), out = {}; let n = 0; for (const [id, x] of all) { if (x.v) { if (n++ > 120) continue; } else if (Date.now() - x.t > TTL) continue; out[id] = x; } store.set(out); };
export const of = (id) => book().get(id)?.v || null;
export const on = (fn) => { subs.add(fn); return () => subs.delete(fn); };

/** 要這些人的裝扮。手上的還新就不問；回傳的 promise 在問完之後才好 */
export function want(ids, { force = false } = {}) {
  const b = book(), now = Date.now(); let any = false; for (const id of [].concat(ids)) if (UUID.test(id || '') && !off && (force || !b.has(id) || now - b.get(id).t > TTL)) { line.add(id); any = true; }
  if (!any) return Promise.resolve(); return (want.next ||= new Promise((ok) => { setTimeout(() => { want.next = null; flush().then(ok, ok); }, 50); }));
}
async function flush() {
  const ids = [...line].slice(0, 60), acct = uid(); for (const id of ids) line.delete(id); if (line.size) want([...line], { force: true });
  let r; try { r = await rpc('wears', { p_ids: ids }); } catch (e) { if (e?.code === 'MISSING') off = true; return; }
  if (acct !== uid()) return; const got = new Map((r?.people || []).map(({ id, ...v }) => [id, v])), changed = [];
  for (const id of ids) { const v = got.get(id) || null, old = book().get(id); if ((old?.v?.v ?? null) !== (v?.v ?? null) || !old && v) changed.push(id); book().set(id, { v, t: Date.now() }); }
  keep(); if (changed.length) await tell(changed);
}
/** 我自己剛換的：不用等伺服器通知 */
export function wearNow(look, rev) { const v = {}; for (const k of ['frame', 'bubble', 'enter', 'pixel', 'acc']) if (look?.[k]) v[k] = look[k]; v.v = rev ?? Date.now(); book().set(pid(), { v, t: Date.now() }); keep(); return tell([pid()]); }
async function tell(ids) { if (ids.some((id) => of(id)?.frame)) await art(); refit(ids); for (const fn of [...subs]) { try { fn(ids); } catch (e) { console.warn('[social]', e); } } }

// ---------- 頭像上的框 ----------
const art = () => (art.go ||= Promise.all([import('./look/frames.mjs'), css(import.meta.url, './look.css')]).then(([m]) => { frames = m; }).catch(() => { art.go = null; }));
const blank = (id, size) => h('i.lo-w', { key: 'w', hidden: true, 'data-w': id, 'data-s': size });
function wear(p, size) {
  const id = p.id; if (p.group || !UUID.test(id)) return null; want([id]); const f = of(id)?.frame; if (!f) return blank(id, size);
  if (!frames) { art().then(() => refit([id])); return blank(id, size); } return frames.wornBy(p, f, size);
}
/** 已經在畫面上的頭像：換成現在的框 */
function refit(ids) {
  const set = new Set(ids); for (const el of document.querySelectorAll('[data-w]')) {
    const id = el.dataset.w, box = el.parentNode; if (!set.has(id) || !box) continue; const f = of(id)?.frame, size = +el.dataset.s || 44, photo = [...box.children].find((x) => x.tagName === 'IMG')?.getAttribute('src'), letter = [...box.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join('');
    el.replaceWith(f && frames ? frames.worn(f, size, { id, photo, letter }) : blank(id, size));
  }
}
/** 給不是用 avatar() 畫的頭像（舊的聊天畫面）：在 el 上疊一層 */
export function frameOn(el, id, size) { if (!el || el.querySelector('[data-w]')) return; el.append(blank(id, size)); want([id]); if (of(id)?.frame) art().then(() => refit([id])); }
avatar.wear = wear;
// 這個檔案載好之前就畫出來的頭像：kit 先放了空位，現在補問
{ const ids = [...document.querySelectorAll('[data-w]')].map((el) => el.dataset.w); if (ids.length) { want(ids); if (ids.some((id) => of(id)?.frame)) art().then(() => refit(ids)); } }

// 有人換了裝扮：只重問畫面上看得到的人，幾秒內最多一次
function stale() { clearTimeout(soon); soon = setTimeout(() => { if (hidden()) { stale.late = true; return; } last = Date.now(); const seen = new Set([...document.querySelectorAll('[data-w]')].map((el) => el.dataset.w)); for (const x of book().values()) x.t = 0; for (const id of extra()) seen.add(id); want([...seen].slice(0, 120), { force: true }); }, Math.max(300, 4000 - (Date.now() - last))); }
/** 沒有頭像在畫面上、但也要一直知道的人（聊天室裡的對方） */
let extra = () => []; export const follow = (fn) => { extra = fn; };
window.WarmthLink?.listen?.((topic, net) => { if (topic === 'home' && !net) stale(); });
for (const e of ['visibilitychange', 'wos:uncovered', 'wos:shown']) document.addEventListener(e, () => { if (stale.late && !hidden()) { stale.late = false; stale(); } });

// ---------- 像素小人 ----------
export const PIXEL = { w: 36, h: 60 };
/** 立刻回傳一張已經有大小的畫布，畫圖的程式載好就畫上去。c.walk(毫秒)、c.stop()、c.wear(短碼) */
export function pixel(code, o = {}) {
  const c = document.createElement('canvas'), s = o.scale || 3; c.className = 'lo-px'; Object.assign(c.style, { width: PIXEL.w * s + 'px', height: PIXEL.h * s + 'px' }); if (!o.label) c.setAttribute('aria-hidden', 'true');
  const ready = import('./look/pixel.mjs').then((m) => { m.pixel(code, { ...o, into: c }); }, () => {}); for (const k of ['walk', 'stop', 'wear']) c[k] = (...a) => { const first = c[k]; ready.then(() => { if (c[k] !== first) c[k](...a); }); }; return c;
}
