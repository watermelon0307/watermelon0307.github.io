// 裝扮的資料與頭像框。聊天室、朋友圈、名片、小程式都從這裡拿「這個人現在的樣子」，不要自己再問一次伺服器。
//   lookOf(pid) → { frame, bub, enter, pix, acc }｜undefined     現在知道的（沒問過是 undefined，會順便去問）
//   askLooks([pid…], room) → Promise<{ people, room }>            直接問；帶 room 會連那個聊天室的背景一起回
//   onLook(fn) → 取消                                             有人換了裝扮；fn(改了的編號 Set｜null＝全部)
//   outfit.get() / outfit.pull() / outfit.wear({frame:…})         我自己的（裝扮間用）
//   myWay() → { own, quiet }   setWay({…})                        own＝別人的氣泡和框都不看，quiet＝不播進場特效
//   avatar.wear（kit 的鉤子）在這個檔案載入時就掛上：kit 的 avatar() 傳有 id 的人，框會自己出現
//   dress(頭像節點, {id, avatar, name}, 尺寸)                      自己畫頭像的地方（聊天室、聊天首頁）呼叫這個
// 框怎麼畫交給既有的頭像框工坊（FrameKit）；有人有框才載入那幾個檔案。
import { avatar, h, nameOf } from '../social/kit.mjs';
import { cache, maybe, pid, prefs, rpc, uid } from '../social/net.mjs';

const here = (p) => new URL(p, import.meta.url).href, once = new Map();
export function script(path) { const src = here(path); if (!once.has(src)) once.set(src, new Promise((ok, no) => { const had = [...document.scripts].find((s) => s.src === src); if (had && had.dataset.ok !== '0') return ok(); const s = document.createElement('script'); s.src = src; s.onload = () => ok(); s.onerror = () => { once.delete(src); s.remove(); no(Object.assign(new Error('連不上，等一下再試'), { code: 'NET' })); }; document.head.append(s); })); return once.get(src); }
let kitP = null;
/** 頭像框工坊：四個檔案照順序載入，回傳 FrameKit */
export const frames = () => (window.FrameKit?.library && window.FrameKit?.packUrl && window.__fkPack ? Promise.resolve(window.FrameKit) : (kitP ||= (async () => { for (const f of ['core', 'art', 'lib', 'pack']) await script('../frame-' + f + '.js'); window.__fkPack = 1; return window.FrameKit; })().catch((e) => { kitP = null; throw e; })));
/** 氣泡工坊與造型 */
export const bubbles = async () => { if (!window.YWLook) await script('../look-kit.js'); if (!window.YWBubbleShapes) await script('../bubble-shapes.js'); await window.YWBubbleShapes.css(); return window.YWLook; };
let byId = null;
/** 存起來的框 → FrameKit 的設定；認不得就是 null */
export async function frameCfg(f) {
  if (!f) return null; const FK = await frames();
  if (f.fest) { const { festCfg } = await import('./festival.mjs'), c = festCfg(f.fest); return c && FK.normalize(c); }
  if (f.src) { byId ||= new Map(FK.library().map((c) => [c.src, c])); return byId.get(f.src) || null; }
  try { return f.cfg ? FK.normalize(f.cfg) : null; } catch { return null; }
}
/** 框的圖比頭像大多少：頭像剛好填滿框的洞，最多放大到 1.42 倍（再大會壓到旁邊的字，改成頭像縮一點） */
const spread = (c, max = 1.42) => Math.min(max, 512 / (2 * Math.max(60, c.shape.R - c.shape.w * .5)));

// ---------- 大家的樣子 ----------
const store = cache('looks', 400000), subs = new Set(), want = new Map(); let box = null, timer = 0, gone = false;
const mem = () => { if (!box || box.u !== uid()) { const v = store.get(); box = { u: uid(), p: new Map(Object.entries(v || {})) }; } return box.p; };
const FRESH = 10 * 60000;
export function lookOf(id) { if (!id) return undefined; const x = mem().get(id); if (!x || Date.now() - x.t > FRESH) queue(id); return x?.v; }
function queue(id) { if (gone || want.has(id) || !uid()) return; want.set(id, 1); clearTimeout(timer); timer = setTimeout(flush, 60); }
async function flush() { const ids = [...want.keys()].slice(0, 200); if (!ids.length) return; try { await askLooks(ids); } catch (e) { if (e?.code === 'MISSING') gone = true; } finally { for (const id of ids) want.delete(id); if (want.size) timer = setTimeout(flush, 400); } }
export async function askLooks(ids, room) {
  const who = uid(), r = await rpc('worn', { p_ids: ids, ...(room ? { p_room: room } : {}) }); if (who !== uid()) return r;
  if (!room) { const m = mem(), hit = new Set(); for (const id of ids) { const v = r.people[id] || {}, was = m.get(id); m.set(id, { v, t: Date.now() }); if (JSON.stringify(was?.v ?? {}) !== JSON.stringify(v)) hit.add(id); }
    while (m.size > 400) m.delete(m.keys().next().value); store.set(Object.fromEntries(m)); if (hit.size) tell(hit); }
  return r;
}
const tell = (ids) => { for (const f of [...subs]) try { f(ids); } catch (e) { console.warn('[outfit]', e); } repaint(ids); for (const el of document.querySelectorAll('[data-acc]')) { const c = ids.has(el.dataset.acc) && mem().get(el.dataset.acc)?.v?.acc; if (c) el.style.setProperty('--mine', c); } };
let ear = null;
const listen = () => { ear ||= window.WarmthLink?.listen?.((topic, net) => { if (topic !== 'look' || net) return; for (const x of mem().values()) x.t = 0; outfit.stale = true; for (const f of [...subs]) f(null); repaint(null); }); };
export const onLook = (fn) => { listen(); subs.add(fn); return () => subs.delete(fn); };

// ---------- 我自己的 ----------
const own = cache('outfit', 200000);
export const outfit = {
  stale: true, v: null, u: '',
  get() { if (this.u !== uid()) { this.u = uid(); this.v = own.get(); this.stale = true; } return this.v; },
  keep(v) { this.u = uid(); this.v = v; this.stale = false; own.set(v); const me = pid(); if (me) { const { bg, set, ...look } = v.now || {}; mem().set(me, { v: look, t: Date.now() }); tell(new Set([me])); } return v; },
  async pull() { const u = uid(), v = await rpc('outfit'); return u === uid() ? this.keep(v) : v; },
  tz: (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return 'Asia/Taipei'; } })(),
  async wear(patch) { return this.keep(await rpc('wear', { p_patch: patch, p_tz: this.tz })); }
};

// ---------- 我想怎麼看 ----------
export const myWay = () => ({ own: false, quiet: false, ...(prefs.peek('looks') || {}) });
export const setWay = (x) => { const v = { ...myWay(), ...x }, r = prefs.set('looks', v); repaint(null); for (const f of [...subs]) f(null); return r; };

// ---------- 頭像框 ----------
const letterMemo = new Map();
/** 沒有照片的頭像（名字第一個字）畫成一張圖，才放得進框的形狀裡 */
function letter(el) { if (el.__face) return el.__face; const css = getComputedStyle(el), t = [...(el.textContent || '').trim()][0] || '', key = t + css.backgroundColor + css.backgroundImage + css.color; if (letterMemo.has(key)) return (el.__face = letterMemo.get(key)); const c = document.createElement('canvas'); c.width = c.height = 160; const g = c.getContext('2d'); g.fillStyle = '#C9D5E3'; g.fillRect(0, 0, 160, 160); if (css.backgroundColor !== 'rgba(0, 0, 0, 0)') { g.fillStyle = css.backgroundColor; g.fillRect(0, 0, 160, 160); } const stops = css.backgroundImage.match(/rgba?\([^)]+\)|#[0-9a-f]{6}/gi); if (stops?.length > 1) { const G = g.createLinearGradient(0, 0, 120, 160); stops.forEach((s, i) => G.addColorStop(i / (stops.length - 1), s)); g.fillStyle = G; g.fillRect(0, 0, 160, 160); } g.fillStyle = css.color; g.font = `600 70px ${css.fontFamily}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 80, 84); const u = c.toDataURL('image/png'); letterMemo.set(key, u); return (el.__face = u); }
const moving = () => !matchMedia('(prefers-reduced-motion: reduce)').matches && !document.documentElement.classList.contains('wk-lite') && localStorage.getItem('warmth.lowpower') !== '1';
const strip = (el) => { el.__m?.destroy?.(); el.__m = null; el.__k = ''; el.replaceChildren(); el.parentNode?.classList.remove('wr-on'); };
const done = new Map();
const HOLE = /url\("?(data:image\/[^")]+|blob:[^")]+|https:[^")]+)"?\)/;
/** 這個頭像現在該畫什麼：{ f 框, pic 照片, key }；不戴框就是 null */
function plan(el, frame) {
  const host = el.parentNode, who = el.__who || {}; if (!host) return null;
  const f = frame !== undefined ? frame : (who.id !== pid() && myWay().own ? null : lookOf(who.id)?.frame || (who.spare ? { src: who.spare } : null)); if (!f) return null;
  const pic = host.querySelector(':scope > img')?.src || HOLE.exec(host.style.background || host.style.backgroundImage)?.[1] || '', d = el.__d || 44;
  return { f, pic, d, key: JSON.stringify(f) + pic.length + pic.slice(-40) + d };
}
const show = (el, u, s) => { el.style.setProperty('--s', s); const im = new Image(); im.alt = ''; im.src = u; el.replaceChildren(im); el.parentNode.classList.add('wr-on'); };
/** 畫過的那一張直接放上去（列表整個重畫時不閃；聊天室在加進畫面之前就戴好，捲動時不用再算一次） */
function known(el, frame, p = plan(el, frame)) { const had = p && done.get(el.__who.id + p.key); if (!had) return false; el.__k = p.key; show(el, had.u, had.s); return true; }
/** el＝頭像裡的 <i class="wr">；frame＝要畫的框（不給就看這個人穿的） */
async function put(el, frame) {
  const host = el.parentNode, who = el.__who || {}; if (!host) return; const p = plan(el, frame);
  if (!p) { if (el.__k) strip(el); return; } const { f, pic, d, key } = p; if (el.__k === key) return; el.__k = key; if (known(el, frame, p)) return;
  let c = null, FK = null; try { FK = await frames(); c = await frameCfg(f); } catch { /* 載不到就不戴框 */ }
  if (el.__k !== key || !el.isConnected) { if (el.__k === key) el.__k = ''; return; } if (!c) return strip(el);
  const face = pic || letter(host), s = spread(c), big = d >= 84 && moving(); el.__m?.destroy?.(); el.__m = null;
  if (big) { el.style.setProperty('--s', s); el.replaceChildren(); el.__m = FK.mount(el, c, { avatar: face, interactive: false, dprCap: 2 }); host.classList.add('wr-on'); return; }
  let u = await FK.thumb(c, Math.min(256, Math.round(d * s * Math.min(3, devicePixelRatio || 1))), { avatar: face }); if (!u) { if (el.__k === key) el.__k = ''; return; }
  const twin = done.get(who.id + key); if (twin) u = twin.u; else if (d < 84) { if (u.startsWith('data:')) u = await (await fetch(u)).blob().then((b) => URL.createObjectURL(b), () => u); done.set(who.id + key, { u, s }); if (done.size > 160) { const [k, x] = done.entries().next().value; done.delete(k); if (x.u.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(x.u), 60000); } }   // 同一個人出現幾十次：共用同一張，不用每一格各解一次碼
  if (el.__k !== key) return; const im = new Image(); im.src = u; try { await im.decode(); } catch { return; } if (el.__k === key && el.parentNode) show(el, u, s);
}
let io = null;
const eye = () => (io ||= new IntersectionObserver((list) => { for (const x of list) if (x.isIntersecting) { io.unobserve(x.target); put(x.target, x.target.__f); } }, { rootMargin: '160px' }));
const slot = (who, d, frame) => { const el = document.createElement('i'); el.className = 'wr'; el.setAttribute('aria-hidden', 'true'); el.dataset.p = who.id || ''; el.__who = { id: who.id }; el.__d = d; el.__f = frame; eye().observe(el); return el; };
// 看得到的（和快捲到的）馬上畫，其他等捲到再畫：框是一張一張畫的，兩百多位好友一起排隊，眼前這幾格要等好幾秒
function repaint(ids) {
  const all = [...document.querySelectorAll('i.wr[data-p]')].filter((el) => el.__f === undefined && (!ids || ids.has(el.dataset.p))), near = all.map((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > -160 && r.top < innerHeight + 160 && r.right > -160 && r.left < innerWidth + 160; });
  all.forEach((el, i) => (near[i] ? put(el) : eye().observe(el)));
}
avatar.look = lookOf;
avatar.wear = (who, size, spare) => {
  if (size < 26 || (who.id === undefined)) return null; listen();
  // 重畫時 kit 會沿用同一個 key 的節點，框不會重新載入
  return h('i.wr', { key: 'wr' + who.id, keep: true, 'aria-hidden': 'true', data: { p: who.id }, ref: (el) => { el.__who = { id: who.id, spare }; el.__d = size; if (el.isConnected) put(el); else eye().observe(el); }, gone: (el) => { el.__m?.destroy?.(); el.__m = null; } });
};
/** 自己畫頭像的地方：把框掛到這個節點上（節點要是 position:relative、圖是直接的 <img>） */
export function dress(el, who, d) { if (!el || !who?.id || d < 26) return el; listen(); el.querySelector(':scope > i.wr')?.remove(); el.classList.add('wr-host'); const i = slot(who, d); el.append(i); if (known(i)) io.unobserve(i); return el; }
/** 用字串或樣板畫列表的頁面（聊天首頁、朋友圈）：真人頭像自動戴上框；列表重畫、同一格換了人也跟著。idOf(節點) → 這是誰（預設看 data-pid） */
export function wearFaces(root = document.body, css = '.wf-av[data-pid]', idOf = (el) => el.dataset.pid) {
  // 先把每一格都量完再動手：邊量邊改的話，好友一多，每一格都會逼瀏覽器重新排版一次
  const go = () => {
    const todo = [];
    for (const el of root.querySelectorAll(css)) {
      const id = idOf(el), had = el.querySelector(':scope > i.wr'), bg = el.style.background.length; if (!had && !id) continue;
      if (had && had.dataset.p === id) { if (had.__bg !== bg) { had.__bg = bg; el.__face = null; if (had.__k) put(had); } continue; }
      todo.push([el, id, had, bg, el.offsetWidth]);
    }
    for (const [el, id, had, bg, d] of todo) { if (had) { strip(had); had.remove(); el.__face = null; } if (id && d >= 26) { dress(el, { id }, d); el.lastChild.__bg = bg; lookOf(id); } }
  };
  let t = 0; new MutationObserver(() => { t ||= requestAnimationFrame(() => { t = 0; go(); }); }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] }); go();   // style：照片晚一點才到的（朋友圈把照片畫在底圖上）
}
/** 預覽用：指定要畫哪個框（null＝不戴） */
export function framed(person, size, frame) { const el = avatar(person, size, { plain: true }); if (frame) { el.append(slot({ id: person.id }, size, frame)); el.__p.keep = true; } return el; }
export const named = (p) => nameOf(p);

const style = document.createElement('style'); style.id = 'wr-css';
style.textContent = `.so-av.so-av, .wr-host.wr-host { position: relative; } i.wr { position: absolute; z-index: 1; left: 50%; top: 50%; width: calc(100% * var(--s, 1.3)); height: calc(100% * var(--s, 1.3)); translate: -50% -50%; pointer-events: none; line-height: 0; }
i.wr > :is(img, canvas) { width: 100% !important; height: 100% !important; max-width: none; object-fit: contain; border-radius: 0; display: block; }
.wr-on.wr-on { background: none !important; -webkit-mask: none !important; mask: none !important; box-shadow: none !important; color: transparent !important; overflow: visible !important; } .wr-on::before, .wr-on::after { display: none !important; } .wr-on > img { visibility: hidden; }`;
if (!document.getElementById('wr-css')) document.head.append(style);
export { maybe };
