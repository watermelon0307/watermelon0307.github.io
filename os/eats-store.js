/* WARMTH EATS 規則與存檔：購物車、虹幣付款（冪等、失敗回滾、每日上限）、訂單狀態機、取消退款、
   餐點實例（溫度、冰塊、吃到哪裡）、FOOD ARCHIVE、收藏、地址、包裝設計、角色喜好與贈送。
   全部是虛擬商品與虛擬配送；資料存在這台裝置的 localStorage（warmth.eats.*），照片存在 IndexedDB。 */
import { R, REST, ITEMS, ITEM, DIST, COURIERS, CAST, priceOf, selText, defaults, isOpen, available } from './eats-data.js';
import { t } from './eats-i18n.js';

const LS = (() => { try { return window.localStorage; } catch (e) { return null; } })();
const rd = (k, d) => { try { const v = JSON.parse((LS && LS.getItem(k)) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
const wr = (k, v) => { try { LS.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const K = { cart: 'warmth.eats.cart', orders: 'warmth.eats.orders', inv: 'warmth.eats.inv', arc: 'warmth.eats.archive', fav: 'warmth.eats.fav', addr: 'warmth.eats.addr', set: 'warmth.eats.set', pay: 'warmth.eats.pay', ref: 'warmth.eats.refund', gifts: 'warmth.eats.gifts', prefs: 'warmth.eats.prefs', designs: 'warmth.eats.designs', recent: 'warmth.eats.recent', search: 'warmth.eats.search' };
export const KEYS = K;
const subs = new Set();
const emit = (what) => subs.forEach((f) => { try { f(what); } catch (e) { console.warn(e); } });
export const on = (f) => { subs.add(f); return () => subs.delete(f); };
try { window.addEventListener('storage', (e) => { if (!e.key) return; if (e.key.startsWith('warmth.eats')) emit('sync'); if (e.key === 'warmth.coins') emit('coins'); }); } catch (e) { /* 略過 */ }
const uid = (p) => p + Date.now().toString(36).toUpperCase().slice(-6) + Math.random().toString(36).slice(2, 5).toUpperCase();
export const today = (d = new Date()) => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
export const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

// ---------------------------------------------------------------- 設定
const SET0 = { bg: 'paper', glass: 0.94, font: 'serif', density: 'cozy', limit: 800, notify: true, addr: '', reduce: false,
  sound: { off: false, master: 0.8, chew: 1, pack: 0.9, amb: 0.45, utensil: 0.9, bgm: 0.3, ui: 0.6 } };
export function settings() { const s = rd(K.set, {}); return Object.assign({}, SET0, s, { sound: Object.assign({}, SET0.sound, s.sound || {}) }); }
export function setSettings(p) { const cur = rd(K.set, {}), s = Object.assign({}, cur, p); if (p.sound) s.sound = Object.assign({}, cur.sound || {}, p.sound); wr(K.set, s); emit('set'); return settings(); }

// ---------------------------------------------------------------- 虹幣（和錢包共用 warmth.coins／warmth.coinlog）
export function coins() { const c = LS && LS.getItem('warmth.coins'); return c !== null && c !== undefined && !isNaN(+c) ? +c : 1280; }
function addTx(tx) {
  let log = rd('warmth.coinlog', []); if (!Array.isArray(log)) log = [];
  const c = Math.max(0, coins() + tx.amt), id = 'W' + Date.now().toString(36).toUpperCase().slice(-6) + Math.random().toString(36).slice(2, 4).toUpperCase();
  log = [Object.assign({ id, at: Date.now() }, tx)].concat(log).slice(0, 40);
  try { LS.setItem('warmth.coins', String(c)); LS.setItem('warmth.coinlog', JSON.stringify(log)); } catch (e) { return ''; }
  emit('coins'); return id;
}
const prune = (o) => { const ks = Object.keys(o); if (ks.length <= 300) return o; ks.sort((a, b) => (o[a].at || 0) - (o[b].at || 0)).slice(0, ks.length - 300).forEach((k) => delete o[k]); return o; };
export function spentToday() { const t = today(); let s = 0; Object.values(rd(K.pay, {})).forEach((p) => { if (p.day === t && p.ok && !p.rb) s += p.amt; }); Object.values(rd(K.ref, {})).forEach((r) => { if (r.day === t) s -= r.amt; }); return Math.max(0, s); }
// 冪等：同一個 key 只會扣一次款
export function pay(key, amt, n) {
  const P = rd(K.pay, {});
  if (P[key]) return P[key];
  if (!(amt > 0)) return { ok: false, err: t('err.amt') };
  if (amt > coins()) return { ok: false, err: t('err.coins', { n: amt - coins() }) };
  const lim = settings().limit; if (lim > 0 && spentToday() + amt > lim) return { ok: false, err: t('err.limit', { n: lim, m: spentToday() }) };
  const logId = addTx({ kind: 'eats', n, amt: -amt });
  if (!logId) return { ok: false, err: t('err.wallet') };
  const rec = { ok: true, amt, at: Date.now(), day: today(), logId, n }; P[key] = rec; wr(K.pay, prune(P)); return rec;
}
function rollback(key) { const P = rd(K.pay, {}), p = P[key]; if (!p || !p.ok || p.rb) return; addTx({ kind: 'refund', n: '付款退回 · ' + p.n, amt: p.amt }); p.rb = Date.now(); wr(K.pay, P); }
function refund(key, amt, n) { const F = rd(K.ref, {}); if (F[key]) return F[key]; if (amt <= 0) return null; const id = addTx({ kind: 'refund', n, amt }); F[key] = { amt, at: Date.now(), day: today(), logId: id }; wr(K.ref, prune(F)); return F[key]; }

// ---------------------------------------------------------------- 購物車（一次只能點一家）
export function cart() { const c = rd(K.cart, null); return c && Array.isArray(c.lines) ? c : { r: '', lines: [] }; }
export function addToCart(id, sel, qty = 1, force) {
  const it = ITEM[id]; if (!it) return { ok: false, err: t('err.noitem') };
  if (!available(it)) return { ok: false, err: t('err.season') };
  const c = cart();
  if (c.lines.length && c.r !== it.r && !force) return { ok: false, conflict: c.r };
  if (c.r !== it.r) { c.r = it.r; c.lines = []; }
  const s = JSON.stringify(sel || defaults(it)), same = c.lines.find((l) => l.id === id && JSON.stringify(l.sel) === s);
  if (same) same.qty = Math.min(20, same.qty + qty); else c.lines.push({ lid: uid('L'), id, sel: JSON.parse(s), qty: Math.max(1, Math.min(20, qty)) });
  wr(K.cart, c); emit('cart'); return { ok: true };
}
export function setQty(lid, q) { const c = cart(), l = c.lines.find((x) => x.lid === lid); if (!l) return; if (q <= 0) c.lines = c.lines.filter((x) => x !== l); else l.qty = Math.min(20, q); if (!c.lines.length) c.r = ''; wr(K.cart, c); emit('cart'); }
export function clearCart() { wr(K.cart, { r: '', lines: [] }); emit('cart'); }
export const lineTotal = (l) => priceOf(ITEM[l.id], l.sel) * l.qty;
export const cartTotal = (c = cart()) => c.lines.reduce((a, l) => a + (ITEM[l.id] ? lineTotal(l) : 0), 0);
export const cartCount = (c = cart()) => c.lines.reduce((a, l) => a + l.qty, 0);

// ---------------------------------------------------------------- 地址（預設在入境登記選的行政區）
function homeDistrict() { try { const z = JSON.parse(LS.getItem('nnc.citizen.v1') || 'null'); const d = z && z.scene && z.scene.district; if (d && DIST[d]) return d; } catch (e) { /* 略過 */ } return 'green'; }
export function addrs() { let a = rd(K.addr, null); if (!Array.isArray(a) || !a.length) { a = [{ id: 'home', tag: '家', d: homeDistrict(), line: '霓光公寓 7 樓', note: '' }]; wr(K.addr, a); } return a; }
export function saveAddr(x) { const a = addrs(), i = a.findIndex((q) => q.id === x.id); const v = { id: x.id || uid('A'), tag: String(x.tag || '其他').slice(0, 6), d: DIST[x.d] ? x.d : 'center', line: String(x.line || '').slice(0, 40), note: String(x.note || '').slice(0, 60) }; if (i >= 0) a[i] = v; else a.push(v); wr(K.addr, a.slice(0, 12)); emit('addr'); return v; }
export function delAddr(id) { const a = addrs().filter((q) => q.id !== id); if (!a.length) return false; wr(K.addr, a); if (settings().addr === id) setSettings({ addr: '' }); emit('addr'); return true; }
export function curAddr() { const a = addrs(), id = settings().addr; return a.find((x) => x.id === id) || a[0]; }
export function addrPos(ad) { const d = DIST[ad.d] || DIST.center, h = hashStr(ad.id + ad.line); return [d.x + ((h % 9) - 4) * 1.2, d.y + (((h >> 4) % 9) - 4) * 1.2]; }
export function distOf(r, ad = curAddr()) { const p = addrPos(ad), rest = REST[r] || r; return Math.hypot(rest.at[0] - p[0], rest.at[1] - p[1]); }
export function travelSec(r, ad) { return Math.round(18 + distOf(r, ad) * 0.85); }
export function etaText(sec) { if (sec < 60) return t('eta.lt1'); const m = Math.round(sec / 60); return t('eta.min', { n: m }); }

// ---------------------------------------------------------------- 訂單狀態機
export const FLOW = ['pending', 'confirmed', 'accepted', 'preparing', 'ready', 'picked_up', 'delivering', 'delivered', 'completed'];
// 狀態名稱跟著語言（eats-i18n 的 st.*）；讀的時候才翻，切換語言不用重新載入
export const LABEL = {};
['pending', 'confirmed', 'accepted', 'preparing', 'ready', 'picked_up', 'delivering', 'delivered', 'completed', 'cancelled', 'failed', 'refund_pending', 'refunded'].forEach((k) => Object.defineProperty(LABEL, k, { get: () => t('st.' + k), enumerable: true }));
function plan(t0, mode, prep, travel, at) {
  if (mode === 'now') { const s = [0, 400, 900, 1400, 1900, 2300, 2700, 4200]; return Object.fromEntries(FLOW.slice(0, 8).map((k, i) => [k, t0 + s[i]])); }
  const tl = { pending: t0, confirmed: t0 + 1500 };
  if (mode === 'sched' && at > t0) { const dl = at, dv = dl - travel * 1000, pk = dv - 3000, rd2 = pk - 8000, pr = rd2 - prep * 1000, ac = Math.max(t0 + 5000, pr - 4000); Object.assign(tl, { accepted: ac, preparing: Math.max(ac + 1000, pr), ready: Math.max(ac + 2000, rd2), picked_up: Math.max(ac + 3000, pk), delivering: Math.max(ac + 4000, dv), delivered: Math.max(ac + 5000, dl) }); return tl; }
  tl.accepted = t0 + 6000; tl.preparing = tl.accepted + 3000; tl.ready = tl.preparing + prep * 1000; tl.picked_up = tl.ready + 9000; tl.delivering = tl.picked_up + 2500; tl.delivered = tl.delivering + travel * 1000; return tl;
}
export function orders() { const o = rd(K.orders, []); return Array.isArray(o) ? o : []; }
export function order(id) { return orders().find((o) => o.id === id) || null; }
function putOrder(o) { const L = orders(), i = L.findIndex((x) => x.id === o.id); if (i >= 0) L[i] = o; else L.unshift(o); if (!wr(K.orders, L.slice(0, 120))) throw new Error(t('err.full')); emit('orders'); return o; }
export function status(o, now = Date.now()) {
  if (!o) return 'failed';
  if (o.failed) return 'failed';
  if (o.cancel) return o.cancel.amt > 0 ? (now >= o.cancel.at + 2500 ? 'refunded' : 'refund_pending') : 'cancelled';
  if (o.recv) return 'completed';
  let s = 'pending'; FLOW.slice(0, 8).forEach((k) => { if (o.tl[k] != null && o.tl[k] <= now) s = k; }); return s;
}
export function progress(o, now = Date.now()) { const s = status(o, now), i = FLOW.indexOf(s); if (i < 0) return 0; if (s === 'delivering') { const a = o.tl.delivering, b = o.tl.delivered; return Math.max(0, Math.min(1, (now - a) / Math.max(1, b - a))); } return i >= 7 ? 1 : 0; }
export function canCancel(o, now = Date.now()) { const s = status(o, now); return ['pending', 'confirmed', 'accepted', 'preparing'].includes(s); }
export function cancelTerms(o, now = Date.now()) { const s = status(o, now); if (s === 'pending' || s === 'confirmed') return { ratio: 1, txt: t('cxl.full') }; if (s === 'accepted' || s === 'preparing') return { ratio: 0.7, txt: t('cxl.part') }; return { ratio: 0, txt: t('cxl.none') }; }
export function placeOrder(o) {
  const ex = order(o.id); if (ex) return { ok: true, order: ex };   // 重複送出：回傳同一張訂單
  const c = cart(); if (!c.lines.length) return { ok: false, err: t('cart.empty') };
  const r = REST[c.r]; if (!r) return { ok: false, err: t('err.norest') };
  if (o.mode !== 'sched' && !isOpen(r)) return { ok: false, err: t('err.closed', { r: r.s }) };
  if (o.mode === 'sched' && !(o.at > Date.now() + 5 * 60000)) return { ok: false, err: t('err.sched5') };
  for (const l of c.lines) { const it = ITEM[l.id]; if (!it || !available(it)) return { ok: false, err: t('err.unavail', { n: it ? it.n : t('err.oneitem') }) }; }
  const sub = cartTotal(c), ad = o.addr || curAddr(), cp = o.coupon ? couponOf(o.coupon, sub) : null;
  if (o.coupon && !cp) return { ok: false, err: t('err.coupon') };
  const total = sub - (cp ? cp.off : 0);
  const p = pay('order:' + o.id, total, r.s + ' 外賣' + (cp ? '（' + cp.n + '）' : ''));
  if (!p.ok) return { ok: false, err: p.err };
  try {
    const t0 = Date.now(), travel = travelSec(c.r, ad), prep = Math.min(55, 14 + c.lines.reduce((a, l) => a + l.qty, 0) * 4);
    const cour = COURIERS[hashStr(o.id) % COURIERS.length];
    const ord = { id: o.id, r: c.r, lines: c.lines.map((l) => ({ id: l.id, sel: l.sel, qty: l.qty, price: priceOf(ITEM[l.id], l.sel), name: ITEM[l.id].n, st: selText(ITEM[l.id], l.sel) })), total, sub, coupon: cp ? { id: cp.id, n: cp.n, off: cp.off } : null, addr: ad, mode: o.mode || 'std', at: o.at || 0, pack: o.pack || '', note: String(o.note || '').slice(0, 80), utensils: !!o.utensils, t0, tl: plan(t0, o.mode || 'std', prep, travel, o.at), courier: cour.id, travel, pay: p.logId };
    putOrder(ord); clearCart(); remember(ord.lines.map((l) => l.id)); if (cp) useCoupon(cp.id, o.id);
    return { ok: true, order: ord };
  } catch (e) { rollback('order:' + o.id); return { ok: false, err: t('err.order', { e: e.message }) }; }
}
// ---------------------------------------------------------------- 優惠券（虛擬外賣，虹幣折抵）
// 目前只有一種：新霓市首單 8 折、最多折 100。每個帳號在這台裝置用一次；取消訂單不會退回券（照實寫在結帳頁）。
const KC = 'warmth.eats.coupon';
export function coupons() { const used = rd(KC, {}); const L = []; if (!used.first && !orders().length) L.push({ id: 'first', n: '新霓市首單券', rate: 0.2, max: 100 }); return L; }
export function couponOf(id, sub) { const c = coupons().find((x) => x.id === id); if (!c) return null; return Object.assign({}, c, { off: Math.min(c.max, Math.round(sub * c.rate)) }); }
function useCoupon(id, oid) { const U = rd(KC, {}); U[id] = { at: Date.now(), order: oid }; wr(KC, U); }
export function cancelOrder(id) {
  const o = order(id); if (!o) return { ok: false, err: t('trk.nf') };
  if (o.cancel) return { ok: true, order: o };
  const ct = cancelTerms(o); if (!canCancel(o)) return { ok: false, err: ct.txt };
  const amt = Math.round(o.total * ct.ratio); o.cancel = { at: Date.now(), ratio: ct.ratio, amt };
  putOrder(o); if (amt > 0) refund('cancel:' + id, amt, '外賣退款 · ' + (REST[o.r] ? REST[o.r].s : ''));
  return { ok: true, order: o };
}
// 收餐：把送到的餐點變成餐桌上的實例（同一張訂單只會建立一次）
export function receive(id) {
  const o = order(id); if (!o) return [];
  if (o.recv) return inv().filter((x) => x.oid === id).map((x) => x.iid);
  if (status(o) !== 'delivered') return [];
  const now = Date.now(), add = [];
  o.lines.forEach((l) => { for (let i = 0; i < l.qty; i++) add.push(newInst(l.id, l.sel, id, o.tl.delivered || now, o.pack)); });
  o.recv = now; putOrder(o);
  const I = inv().concat(add); wr(K.inv, I); emit('inv');
  return add.map((x) => x.iid);
}
export function newInst(itemId, sel, oid, at, pack) {
  const it = ITEM[itemId] || {}, m = it.m || {}, hot = !!m.hot, cold = !!m.cold;
  return { iid: uid('I'), id: itemId, sel, oid: oid || '', at: at || Date.now(), pack: pack || '', place: 'table', temp: hot ? 68 : cold ? 5 : 24, tt: at || Date.now(), opened: 0, unboxed: 0, st: {}, pct: 0, src: oid ? 'order' : 'lab' };
}
// 實驗室做的飲料沒有菜單項目：實例帶著 custom { n, m, r }，用 itemOf 取得
export function itemOf(x) { if (x && x.custom) return { id: x.id, n: x.custom.n, r: 'lab', p: 0, t: 'def', tg: x.custom.tg || [], d: x.custom.d || '', m: x.custom.m, custom: 1 }; return ITEM[x && x.id] || null; }
export function addInst(x) { const I = inv(); I.push(x); wr(K.inv, I); emit('inv'); return x; }
export function inv() { const I = rd(K.inv, []); return Array.isArray(I) ? I : []; }
export function inst(iid) { return inv().find((x) => x.iid === iid) || null; }
export function saveInst(iid, patch) { const I = inv(), x = I.find((q) => q.iid === iid); if (!x) return null; Object.assign(x, patch); wr(K.inv, I); emit('inv'); return x; }
export function dropInst(iid) { wr(K.inv, inv().filter((x) => x.iid !== iid)); emit('inv'); }
// 溫度：熱的慢慢變涼、冰的慢慢回溫；冰箱裡往 4°C
export function tempNow(x, now = Date.now()) { const target = x.place === 'fridge' ? 4 : 24, tau = x.place === 'fridge' ? 12 * 60000 : 18 * 60000, dt = Math.max(0, now - (x.tt || now)); return target + (x.temp - target) * Math.exp(-dt / tau); }
export function moveInst(iid, place) { const x = inst(iid); if (!x) return null; const t = tempNow(x); return saveInst(iid, { place, temp: t, tt: Date.now() }); }
export function tempLabel(c) { return t(c >= 55 ? 'temp.hot' : c >= 38 ? 'temp.warm' : c > 12 ? 'temp.room' : 'temp.cold'); }
export function iceLeft(x, n0, now = Date.now()) { if (!n0) return 0; const warm = tempNow(x, now); if (x.place === 'fridge' || warm < 9) return n0; return Math.max(0, n0 - Math.floor((now - x.at) / (7 * 60000))); }

// ---------------------------------------------------------------- FOOD ARCHIVE
export function archive() { return rd(K.arc, {}); }
export function noteEaten(itemId, sel, custom) { const A = archive(), a = A[itemId] || { first: Date.now(), n: 0, photos: [], stars: 0, note: '' }; a.n++; a.last = Date.now(); a.sel = sel; if (custom) a.custom = custom; A[itemId] = a; wr(K.arc, A); emit('arc'); return a; }
export function rate(itemId, stars, note) { const A = archive(), a = A[itemId]; if (!a) return null; a.stars = Math.max(0, Math.min(5, stars | 0)); if (note != null) a.note = String(note).slice(0, 120); wr(K.arc, A); emit('arc'); return a; }
export function addPhoto(itemId, key) { const A = archive(), a = A[itemId]; if (!a) return; a.photos = [key].concat(a.photos || []).slice(0, 12); wr(K.arc, A); emit('arc'); }

// ---------------------------------------------------------------- 收藏、最近、搜尋紀錄
export function favs() { const f = rd(K.fav, {}); return { items: f.items || [], rest: f.rest || [] }; }
export function isFav(kind, id) { return favs()[kind].includes(id); }
export function toggleFav(kind, id) { const f = favs(), L = f[kind], i = L.indexOf(id); if (i >= 0) L.splice(i, 1); else L.unshift(id); wr(K.fav, f); emit('fav'); return i < 0; }
function remember(ids) { const r = rd(K.recent, []); const out = ids.concat(r.filter((x) => !ids.includes(x))).slice(0, 24); wr(K.recent, out); }
export function recent() { return rd(K.recent, []).filter((id) => ITEM[id]); }
export function searches() { return rd(K.search, []); }
export function addSearch(q) { q = String(q || '').trim().slice(0, 20); if (!q) return; wr(K.search, [q].concat(searches().filter((x) => x !== q)).slice(0, 8)); }
export function clearSearches() { wr(K.search, []); }

// ---------------------------------------------------------------- 包裝設計（官方樣式是每家店的 pack；你的設計存成獨立的覆寫資料）
export function designs() { return rd(K.designs, []); }
export function saveDesign(d) { const L = designs(), v = { id: d.id || uid('D'), n: String(d.n || '我的包裝').slice(0, 12), bg: d.bg, pat: d.pat, c2: d.c2, c3: d.c3, ink: d.ink, mark: String(d.mark || '').slice(0, 10), sub: String(d.sub || '').slice(0, 14), stk: d.stk || '' }; const i = L.findIndex((x) => x.id === v.id); if (i >= 0) L[i] = v; else L.unshift(v); wr(K.designs, L.slice(0, 20)); emit('designs'); return v; }
export function delDesign(id) { wr(K.designs, designs().filter((x) => x.id !== id)); emit('designs'); }
export function packOf(rid, did) { const d = did && designs().find((x) => x.id === did); return d ? Object.assign({ size: 80 }, d) : Object.assign({ size: 80 }, (REST[rid] || {}).pack || {}); }

// ---------------------------------------------------------------- 角色：喜好、推薦、分享、贈送（不和好感度或花費掛鉤）
let charCache = null, charAt = 0;
export async function chars(force) {
  if (charCache && !force && Date.now() - charAt < 120000) return charCache;
  const W = window.WOS;
  try {
    if (!W || !W.live) throw new Error('offline');
    const [cs, convs] = await Promise.all([W.api('/api/characters'), W.api('/api/conversations').catch(() => [])]);
    const list = (Array.isArray(cs) ? cs : (cs && (cs.characters || cs.items)) || []).slice(0, 30);
    const cv = Array.isArray(convs) ? convs : (convs && (convs.conversations || convs.items)) || [];
    charCache = list.map((c) => { const id = c.id || c._id; const conv = cv.find((x) => (x.type === 'direct' || !x.type) && Array.isArray(x.members) && x.members[0] === id) || cv.find((x) => Array.isArray(x.members) && x.members.includes(id)); return { id, n: c.name || c.nickname || c.n || '角色', c: c.color || c.theme || '#9B8AA8', av: c.avatar || c.avatarUrl || '', conv: conv ? (conv.id || conv._id) : '', live: true }; }).filter((c) => c.id);
    if (!charCache.length) throw new Error('empty');
  } catch (e) { charCache = CAST.map((c) => ({ id: c.id, n: c.n, c: c.c, av: '', conv: '', live: false })); }
  charAt = Date.now(); return charCache;
}
export function prefs(c) { const P = rd(K.prefs, {}), cast = CAST.find((x) => x.n === c.n || x.id === c.id); const p = P[c.id] || {}; return { like: p.like || (cast ? cast.like.slice() : []), bday: p.bday || '', note: p.note || '' }; }
export function setPrefs(cid, p) { const P = rd(K.prefs, {}); P[cid] = Object.assign({}, P[cid] || {}, p); wr(K.prefs, P); emit('prefs'); }
export function recFor(c, n = 6) { const like = prefs(c).like; if (!like.length) return []; return ITEMS.filter((it) => available(it) && !(it.s || []).includes('xmas')).map((it) => ({ it, k: (it.tg || []).filter((t) => like.includes(t)).length + (it.sig ? 0.3 : 0) })).filter((x) => x.k >= 1).sort((a, b) => b.k - a.k || hashStr(a.it.id + c.id) % 7 - hashStr(b.it.id + c.id) % 7).slice(0, n).map((x) => x.it); }
export function birthdays(list, d = new Date()) { const md = String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); return list.filter((c) => prefs(c).bday === md); }
async function sendTo(c, text) {
  const W = window.WOS; if (!c.live || !c.conv || !W || !W.live) throw new Error(t('err.offline'));
  await W.api('/api/conversations/' + encodeURIComponent(c.conv) + '/messages', { method: 'POST', body: { text } });
}
export async function say(c, text) { await sendTo(c, text); return true; }
export async function share(c, x) {
  const it = itemOf(x); if (!it) throw new Error(t('item.nf'));
  const st = x.sel && !it.custom ? selText(it, x.sel) : '';
  await sendTo(c, (it.custom ? '［調飲分享］我自己調了一杯「' + it.n + '」' : '［外賣分享］我點了 ' + REST[it.r].s + ' 的「' + it.n + '」') + (st ? '（' + st + '）' : '') + '。' + (x.msg ? x.msg : ''));
  return true;
}
// 贈送是資產交付：訊息送出後才把這份餐點移出你的餐桌；同一份不會因為重試而送兩次
export async function gift(c, iid, msg) {
  const G = rd(K.gifts, []); const done = G.find((g) => g.iid === iid); if (done) return done;
  const x = inst(iid); if (!x) throw new Error(t('err.gone'));
  const it = itemOf(x);
  await sendTo(c, '［禮物］送你' + (it.custom ? '一杯我自己調的「' + it.n + '」' : '一份 ' + REST[it.r].s + ' 的「' + it.n + '」') + (msg ? '：' + String(msg).slice(0, 60) : '。'));
  const rec = { gid: uid('G'), iid, id: x.id, sel: x.sel, to: c.id, toN: c.n, at: Date.now(), msg: String(msg || '').slice(0, 60) };
  wr(K.gifts, [rec].concat(rd(K.gifts, [])).slice(0, 100)); dropInst(iid); emit('gifts'); return rec;
}
export function giftLog() { return rd(K.gifts, []); }

// ---------------------------------------------------------------- 門鈴：剛送達、還沒響過的訂單
export function ringable(now = Date.now()) { return orders().filter((o) => !o.rang && !o.cancel && !o.recv && status(o, now) === 'delivered'); }
export function markRang(id) { const o = order(id); if (o && !o.rang) { o.rang = Date.now(); putOrder(o); } }
export function active(now = Date.now()) { return orders().filter((o) => { const s = status(o, now); return !['completed', 'cancelled', 'failed', 'refunded'].includes(s); }); }
export { R, REST, ITEMS, ITEM };
