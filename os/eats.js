/* WARMTH EATS 餘溫外賣：畫面與流程。所有商品與配送都是虛擬的；付款用虹幣；角色互動不和花費掛鉤。 */
import * as D from './eats-data.js';
import * as S from './eats-store.js';
import { thumb, T, makeStage, buildDish } from './eats-3d.js';
import './eats-dishes.js';
import { TEX } from './eats-tex.js';
import { sfx, apply as sndApply, startAmb, stopAmb, startBgm, stopBgm, unlock } from './eats-sfx.js';
import { mountMap, weather, WX_LABEL, dayPart } from './eats-map.js';
import { mountEat } from './eats-eat.js';
import { mountLab, radarSVG, DIMS } from './eats-lab.js';
import { t, catName, algName, ALG_IDS, lang, tagName, locale } from './eats-i18n.js';
import * as AI from './eats-ai.js';
import { REGIONS, guessRegion, setRegion } from './eats-real.js';

const WOS = window.WOS || null;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const root = $('#eats'), view = $('#view'), tabsEl = $('#tabs');
const P = { spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z', globe: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5s1.1-5.9 3.6-8.5z', sliders: 'M5 7h9M18 7h1M5 17h3M12 17h7M14 5v4M8 15v4', send: 'M4 12l16-8-6 16-2.5-6.5z', back: 'M15 5l-7 7 7 7', home: 'M4 11l8-7 8 7v8.5a1 1 0 0 1-1 1h-4.5V15h-5v5.5H5a1 1 0 0 1-1-1z', search: 'M11 4.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM20 20l-4.2-4.2', compass: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM15.5 8.5l-2 5-5 2 2-5z', bag: 'M5 8h14l-1 12H6zM9 8V6.5a3 3 0 0 1 6 0V8', heart: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z', user: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20.5a7.5 7.5 0 0 1 15 0', close: 'M6 6l12 12M18 6L6 18', cart: 'M3.5 4.5h2.2l2 11h10.3l1.8-8H7', star: 'M12 3.5l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.8l6-.7z', gift: 'M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-1.5-3-5-3.2-5-1s3 1 5 1c2 0 5 1.2 5-1s-3.5-2-5 1', share: 'M12 15V4M8 8l4-4 4 4M5 13v6.5h14V13', cam: 'M4 8h3l1.5-2.5h7L17 8h3v11H4zM12 10.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z', view: 'M3 12s3.5-6.5 9-6.5S21 12 21 12s-3.5 6.5-9 6.5S3 12 3 12zM12 9.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z', lab: 'M9 3.5h6M10 3.5v6L5 18.5A1.5 1.5 0 0 0 6.3 20.5h11.4a1.5 1.5 0 0 0 1.3-2L14 9.5v-6M7.5 14.5h9', book: 'M5 4.5h11a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3zM5 16.5a3 3 0 0 1 3-3h11' };
const ico = (k) => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="' + P[k] + '"/></svg>';
const coinTxt = (n) => Number(n || 0).toLocaleString('en-US');
const price = (n) => '<span class="price">' + coinTxt(n) + '<small>' + esc(t('coin.s')) + '</small></span>';
// 營業時間文字（資料裡是中文的「24 小時」「隔天」）
const hoursTxt = (r) => { const s = D.hoursText(r); return s === '24 小時' ? t('hours.24') : s.replace('隔天 ', t('hours.next')); };
// 地址標籤：預設的四種顯示翻譯，自己打的照原樣
const ADDR_TAGS = ['家', '公司', '學校', '朋友家'];
const atag = (x) => { const i = ADDR_TAGS.indexOf(x); return i >= 0 ? t('addr.tag.' + i) : x; };
const when = (t) => { const d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const clock = (t) => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

// ---------------------------------------------------------------- 外觀與聲音
function look() { const s = S.settings(); root.className = 'th-' + s.bg + ' f-' + s.font + (s.density === 'dense' ? ' dense' : '') + (full ? ' full' : ''); root.style.setProperty('--glass', s.glass); sndApply(); }
let full = false;

// ---------------------------------------------------------------- 路由
let stack = [{ p: 'home' }], tab = 'home', clean = [], live = null, curCart = false;
function go(r) { stack[stack.length - 1].scroll = view.scrollTop; stack.push(r); sfx.tap(); show(); }
function back() { if (stack.length > 1) { stack.pop(); show(); } else if (WOS) WOS.back(); }
function tabGo(t) { tab = t; stack = [{ p: t }]; show(); }
function replace(r) { stack[stack.length - 1] = r; show(); }
function show() {
  clean.forEach((f) => { try { f(); } catch (e) { console.warn(e); } }); clean = []; live = null;
  const r = stack[stack.length - 1], fn = PG[r.p] || PG.home; let out;
  try { out = fn(r) || {}; } catch (e) { console.error(e); out = { h: '<div class="empty"><b>' + esc(t('err.screen')) + '</b>' + esc(e.message) + '</div>' }; }
  full = !!out.full; look();
  view.innerHTML = out.h || ''; view.scrollTop = r.scroll || 0;
  tabsEl.hidden = !!out.full || stack.length > 1;
  drawTabs(true); hydrate(); curCart = !!out.cart; cartBar(curCart);
  if (out.after) out.after(); if (out.live) live = out.live;
}
function head(title, right = '') { return '<div class="top"><button class="back" data-a="back" aria-label="' + esc(t('a.back')) + '">' + ico('back') + '</button><h1 class="disp">' + esc(title) + '</h1>' + right + '</div>'; }
let tabSig = '';
function drawTabs(force) {
  const n = S.active().length, tb = S.inv().length, cc = S.cartCount(), sig = tab + n + ':' + tb + ':' + cc + lang(); if (!force && sig === tabSig) return; tabSig = sig; tabsEl.setAttribute('aria-label', t('nav.aria'));
  tabsEl.innerHTML = [['home', 'tab.home', 'home'], ['explore', 'tab.explore', 'compass'], ['cart', 'tab.cart', 'cart'], ['orders', 'tab.orders', 'bag'], ['me', 'tab.me', 'user']].map(([k, n2, ic]) => '<button data-tab="' + k + '" aria-current="' + (tab === k ? 'page' : 'false') + '">' + ico(ic) + '<span>' + t(n2) + '</span>' + (k === 'orders' && (n || tb) ? '<span class="dot">' + (n || tb) + '</span>' : '') + (k === 'cart' && cc ? '<span class="dot">' + cc + '</span>' : '') + '</button>').join('');
}
function cartBar(show2) {
  const old = $('.cartbar', root); if (old) old.remove();
  const c = S.cart(); if (!show2 || !c.lines.length) return;
  const r = D.REST[c.r], el = document.createElement('div'); el.className = 'cartbar';
  el.innerHTML = '<span class="n">' + S.cartCount(c) + '</span><span class="grow"><b>' + esc(r ? r.s : '') + '</b><br><span class="price" style="font-size:13px">' + coinTxt(S.cartTotal(c)) + ' ' + esc(t('coin.s')) + '</span></span><button class="btn" data-a="cart">' + esc(t('cart.view')) + '</button>';
  root.appendChild(el);
}

// ---------------------------------------------------------------- 3D 縮圖：看到才畫
const io = new IntersectionObserver((ents) => ents.forEach((e) => { if (!e.isIntersecting) return; io.unobserve(e.target); paint(e.target); }), { root: view, rootMargin: '200px' });
function hydrate() { $$('img[data-t]', view).forEach((img) => io.observe(img)); }
function paint(img) {
  let item = null, key = '';
  const iid = img.getAttribute('data-i');
  if (iid) { const x = S.inst(iid) || { id: img.getAttribute('data-t'), sel: null }; const it = S.itemOf(x) || D.ITEM[x.id]; if (!it) return; item = { id: (it.custom ? x.id : it.id), m: it.custom ? it.m : D.modelOf(it, x.sel) }; key = it.custom ? '' : 's' + S.hashStr(JSON.stringify(x.sel || {})); }
  else { const it = D.ITEM[img.getAttribute('data-t')]; if (!it) return; const sel = img.getAttribute('data-s') ? JSON.parse(img.getAttribute('data-s')) : null; item = { id: it.id, m: D.modelOf(it, sel) }; key = sel ? 's' + S.hashStr(JSON.stringify(sel)) : ''; }
  thumb(item, 288, { key }).then((u) => { if (u) img.src = u; });
}
const plate = (id, sz, sel, alt) => '<span class="plate" style="width:' + sz + 'px;height:' + sz + 'px"><img data-t="' + esc(id) + '"' + (sel ? ' data-s="' + esc(JSON.stringify(sel)) + '"' : '') + ' alt="' + esc(alt || (D.ITEM[id] || {}).n || '') + '"></span>';
const iplate = (x, sz) => '<span class="plate" style="width:' + sz + 'px;height:' + sz + 'px"><img data-t="' + esc(x.id) + '" data-i="' + esc(x.iid) + '" alt="' + esc((S.itemOf(x) || {}).n || '') + '"></span>';

// ---------------------------------------------------------------- 抽屜、提示、門鈴
function toast(t) { $$('.toast', root).forEach((x) => x.remove()); const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = t; root.appendChild(el); setTimeout(() => el.remove(), 2600); }
function sheet(title, html, bind) {
  close(); const sc = document.createElement('div'); sc.className = 'scrim'; sc.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="sh"><h3 class="disp">' + esc(title) + '</h3><button class="ic" data-x="1" aria-label="' + esc(t('a.close')) + '">' + ico('close') + '</button></div><div class="sb">' + html + '</div></div>';
  sc.addEventListener('click', (e) => { if (e.target === sc || e.target.closest('[data-x]')) close(); });
  root.appendChild(sc); const sh = $('.sheet', sc); if (bind) bind(sh); const f = $('button, input, textarea, select', $('.sb', sc)); if (f) f.focus({ preventScroll: true }); return sh;
}
function close() { $$('.scrim', root).forEach((x) => x.remove()); }
function ring(o) {
  S.markRang(o.id); sfx.bell(); const r = D.REST[o.r], c = D.COURIERS.find((q) => q.id === o.courier) || D.COURIERS[0];
  $$('.bell', root).forEach((x) => x.remove());
  const el = document.createElement('div'); el.className = 'bell'; el.setAttribute('role', 'alert');
  el.innerHTML = '<span class="bi" aria-hidden="true">🔔</span><span class="grow"><b>' + esc(t('bell.title')) + '</b><br><span class="sub">' + esc(t('bell.sub', { c: c.n, r: r.s })) + '</span></span><button class="btn sm primary" data-a="open" data-id="' + o.id + '">' + esc(t('bell.open')) + '</button>';
  el.querySelector('.bi').textContent = t('bell.icon'); root.appendChild(el); setTimeout(() => el.remove(), 9000);
}

// ---------------------------------------------------------------- 首頁
const PG = {};
PG.home = () => {
  const ad = S.curAddr(), dn = D.DIST[ad.d] || D.DIST.center, ev = D.EVENTS.find((e) => D.eventOn(e)), soon = D.EVENTS.find((e) => !D.eventOn(e) && D.eventSoon(e)), act = S.active(), table = S.inv();
  const rs = D.R.slice().sort((a, b) => (D.isOpen(b) - D.isOpen(a)) || (S.distOf(a.id) - S.distOf(b.id)));
  let h = '<div class="pg"><div class="top"><button class="back" data-a="home" aria-label="' + esc(t('a.home')) + '">' + ico('back') + '</button><button class="addr" data-a="addr"><small>' + esc(t('home.to')) + '</small><b>' + esc(dn.n + ' · ' + ad.line) + '</b></button><span class="coin" aria-label="' + esc(t('wallet.bal')) + ' ' + S.coins() + '"><i></i>' + coinTxt(S.coins()) + '</span></div>';
  h += modeSeg('virtual');
  h += '<button class="search" data-a="explore">' + ico('search') + '<span>' + esc(t('search.ph')) + '</span></button>';
  const picks = AI.todayPicks(8);
  h += '<section class="hero2"><span class="h2k">' + esc(t('brand')) + '</span><h2 class="disp">' + esc(t('hero.title')) + '</h2><p>' + esc(t('hero.sub')) + '</p><button class="btn primary" data-a="ai">' + ico('spark') + esc(t('hero.btn')) + '</button>' + (picks[0] ? '<span class="h2art" aria-hidden="true">' + plate(picks[0].id, 124) + '</span>' : '') + '</section>';
  h += '<p class="virt">' + esc(t('home.virt')) + '</p>';
  if (ev) { const it = D.ITEM[ev.hero]; h += '<button class="event" data-a="event" data-id="' + ev.id + '" style="background:' + ev.c1 + ';color:' + ev.ink + '"><span class="ev-t"><span class="sub" style="color:' + ev.ink + ';opacity:.75">' + esc(t('ev.limited')) + '</span><h2 class="disp">' + esc(ev.n) + '</h2><span style="font-size:12.5px">' + esc(ev.sub) + '</span><span class="ev-cta" style="background:' + ev.c2 + ';color:#fff">' + esc(t('ev.menu')) + '</span></span>' + '<img data-t="' + it.id + '" alt="' + esc(it.n) + '"></button>'; }
  if (soon) h += '<p class="soon">' + esc(t('ev.soon', { n: soon.n, d: soon.from[0] + '/' + soon.from[1], k: D.eventSoon(soon) })) + '· ' + esc(soon.sub) + '</p>';
  h += '<div id="bday"></div>';
  if (act.length) { h += '<div class="sec"><h3 class="disp">' + esc(t('home.onway')) + '</h3></div>'; act.slice(0, 3).forEach((o) => { h += rcptMini(o); }); }
  if (table.length) h += '<div class="list"><button data-a="table"><span class="lt"><b>' + esc(t('home.table', { n: table.length })) + '</b><small>' + esc(table.slice(0, 3).map((x) => (S.itemOf(x) || {}).n).join(t('sep'))) + '</small></span>' + ico('back').replace('M15 5l-7 7 7 7', 'M9 5l7 7-7 7') + '</button></div>';
  h += '<div class="sec"><h3 class="disp">' + esc(t('sec.cats')) + '</h3><button data-a="explore">' + esc(t('sec.cats.all', { n: D.CATS.length })) + '</button></div><div class="cats">' + D.HOME_CATS.map((id) => catBtn(D.CATS.find((c) => c.id === id), 1)).join('') + '</div>';
  if (picks.length) h += '<div class="sec"><h3 class="disp">' + esc(t('sec.today')) + '</h3><span class="sub">' + esc(t('sec.today.sub')) + '</span></div><div class="hrow">' + picks.map((it) => '<button class="dc" data-a="item" data-id="' + it.id + '">' + plate(it.id, 138) + '<b>' + esc(it.n) + '</b><span class="sub">' + esc(catName(D.CATS.find((c) => D.REST[it.r].cat[0] === c.id) || D.CATS[0])) + ' · ' + esc(t('virtual.menu')) + '</span>' + price(D.priceOf(it, D.defaults(it))) + '</button>').join('') + '</div>';
  h += '<div id="recs"></div>';
  h += '<div class="sec"><h3 class="disp">' + esc(t('home.near')) + '</h3><span class="sub">' + esc(t('home.near.sub', { o: 9, n: D.PLAN.restaurants })) + '</span></div><div class="rlist">' + rs.map(restCard).join('') + '</div></div>';
  return { h, cart: true, after() { S.chars().then((cs) => { recs(cs); bdays(cs); }).catch(() => {}); }, live() { if (S.active().length !== act.length) show(); } };
};
function catBtn(c, short) { const n = D.R.filter((r) => r.cat.includes(c.id)).length; return '<button class="cat' + (n ? '' : ' off') + '" data-a="cat" data-id="' + c.id + '"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + c.d + '"/></svg></span>' + esc(catName(c, short)) + (n ? '' : '<small>' + esc(t('making')) + '</small>') + '</button>'; }
// 虛擬／現實外賣切換（兩邊的錢不混在一起：虛擬用虹幣，現實到官方平台自己付）
function modeSeg(cur) { return '<div class="modeseg" role="group" aria-label="' + esc(t('mode.virtual') + '／' + t('mode.real')) + '">' + [['virtual', 'mode.virtual'], ['real', 'mode.real']].map(([k, n]) => '<button data-a="mode" data-v="' + k + '" aria-pressed="' + (cur === k) + '"><b>' + esc(t(n)) + '</b><small>' + esc(t(n + '.sub')) + '</small></button>').join('') + '</div>'; }
function restCard(r) {
  const op = D.isOpen(r), sig = D.ITEMS.filter((i) => i.r === r.id && i.sig).slice(0, 2), sec = S.travelSec(r.id);
  return '<button class="rc" data-a="rest" data-id="' + r.id + '"><span class="logo">' + r.logo + '</span><span class="rt"><b>' + esc(r.n) + '</b><span class="sub">' + esc(D.DIST[r.dist].n) + ' · ' + (op ? esc(t('rc.eta', { t: S.etaText(sec) })) : '<span class="closed">' + esc(t('st.closed')) + '</span> · ' + esc(t('rc.sched'))) + '</span><span class="sub">' + esc(hoursTxt(r)) + '</span></span><span class="pl">' + sig.map((i) => '<img data-t="' + i.id + '" alt="' + esc(i.n) + '">').join('') + '</span></button>';
}
function rcptMini(o) {
  const r = D.REST[o.r], s = S.status(o), left = Math.max(0, Math.round(((o.tl.delivered || 0) - Date.now()) / 1000));
  return '<button class="rcpt" style="display:block;width:calc(100% - 32px);text-align:left" data-a="track" data-id="' + o.id + '"><h4><span>' + esc(r.s) + '</span><span class="stamp ' + stampCls(s) + '" data-live="st:' + o.id + '">' + esc(S.LABEL[s]) + '</span></h4><span class="sub" data-live="eta:' + o.id + '">' + esc(s === 'delivered' ? t('trk.atdoor') : left ? t('trk.eta', { t: clock(o.tl.delivered) }) : '') + '</span></button>';
}
const stampCls = (s) => (['delivered', 'completed'].includes(s) ? 'ok' : ['cancelled', 'failed', 'refunded', 'refund_pending'].includes(s) ? 'x' : 'go');
function recs(cs) {
  const box = $('#recs', view); if (!box || !cs.length) return; let cur = cs[0];
  const draw = () => { const L = S.recFor(cur, 8); box.innerHTML = '<div class="sec"><h3 class="disp">' + esc(t('recs.title')) + '</h3><span class="sub">' + esc(t('recs.sub')) + '</span></div><div class="chips" style="padding:0 16px 10px">' + cs.slice(0, 6).map((c) => '<button class="chip" data-rc="' + esc(c.id) + '" aria-pressed="' + (c.id === cur.id) + '">' + esc(c.n) + '</button>').join('') + '</div>' + (L.length ? '<div class="hrow">' + L.map(dishCard).join('') + '</div>' : '<p class="hint" style="padding:0 16px">' + esc(t('recs.none', { n: cur.n })) + '</p>'); hydrate(); };
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-rc]'); if (!b) return; cur = cs.find((c) => c.id === b.getAttribute('data-rc')) || cur; draw(); });
  draw();
}
function bdays(cs) { const L = S.birthdays(cs), box = $('#bday', view); if (!box || !L.length) return; box.innerHTML = '<div class="soon" style="background:#FFE9EF">' + esc(t('bday.today', { n: L.map((c) => c.n).join(t('sep')) })) + '<button class="btn sm" data-a="bdaycake" data-n="' + esc(L[0].n) + '" style="margin-left:6px">' + esc(t('bday.cake')) + '</button></div>'; }
const dishCard = (it) => '<button class="dc" data-a="item" data-id="' + it.id + '">' + plate(it.id, 138) + '<b>' + esc(it.n) + '</b><span class="sub">' + esc(D.REST[it.r].s) + '</span>' + price(it.p) + '</button>';

// ---------------------------------------------------------------- 探索、分類、活動
PG.explore = (r) => {
  const q = (r.q || '').trim(), qq = q.toLowerCase();
  const items = q ? D.ITEMS.filter((i) => D.available(i) && (i.n.includes(q) || i.d.includes(q) || (i.tg || []).some((t) => t.includes(q)) || D.REST[i.r].n.toLowerCase().includes(qq))) : [];
  const rests = q ? D.R.filter((x) => x.n.toLowerCase().includes(qq) || x.desc.includes(q)) : [];
  let h = '<div class="pg">' + (stack.length > 1 ? head(t('tab.explore')) : '<div class="top"><h1 class="disp">' + esc(t('tab.explore')) + '</h1></div>');
  h += '<label class="search"><span class="sr" hidden>' + esc(t('ex.search')) + '</span>' + ico('search') + '<input id="q" type="search" value="' + esc(q) + '" placeholder="' + esc(t('ex.ph')) + '" enterkeyhint="search" aria-label="' + esc(t('ex.aria')) + '"></label>';
  if (q) {
    h += rests.length ? '<div class="rlist">' + rests.map(restCard).join('') + '</div>' : '';
    h += items.length ? '<div class="menu">' + items.map(menuRow).join('') + '</div>' : (rests.length ? '' : '<div class="empty"><b>' + esc(t('ex.none', { q })) + '</b>' + esc(t('ex.none.sub')) + '</div>');
  } else {
    const ss = S.searches(); if (ss.length) h += '<div class="sec"><h3 class="disp">' + esc(t('ex.recentq')) + '</h3><button data-a="clearq">' + esc(t('ex.clear')) + '</button></div><div class="chips" style="padding:0 16px 14px">' + ss.map((x) => '<button class="chip" data-q="' + esc(x) + '">' + esc(x) + '</button>').join('') + '</div>';
    const rc = S.recent(); if (rc.length) h += '<div class="sec"><h3 class="disp">' + esc(t('ex.recent')) + '</h3></div><div class="hrow">' + rc.slice(0, 10).map((id) => dishCard(D.ITEM[id])).join('') + '</div>';
  }
  h += '<div class="sec"><h3 class="disp">' + esc(t('ex.allcats')) + '</h3><span class="sub">' + esc(t('ex.count', { r: D.R.length, i: D.ITEMS.length })) + '</span></div><div class="cats">' + D.CATS.map(catBtn).join('') + '</div>';
  h += '<p class="fine" style="padding:0 16px">' + esc(t('ex.plan', { r: D.PLAN.restaurants, i: D.PLAN.items.toLocaleString('en-US'), m: t('making') })) + '</p></div>';
  return { h, cart: true, after() { const inp = $('#q', view); if (!inp) return; if (r.focus) { inp.focus(); r.focus = 0; } inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { S.addSearch(inp.value); r.q = inp.value; show(); } }); let t = 0; inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { r.q = inp.value; const pos = inp.selectionStart; show(); const n = $('#q', view); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* 略過 */ } } }, 380); }); } };
};
const menuRow = (it) => '<button class="mi" data-a="item" data-id="' + it.id + '">' + plate(it.id, 92) + '<span class="mt"><b>' + esc(it.n) + (it.sig ? ' <span class="sig">' + esc(t('sig')) + '</span>' : '') + '</b><p>' + esc(it.d) + '</p><span class="sub">' + esc(D.REST[it.r].s) + '</span>' + price(it.p) + '</span><span class="add" aria-hidden="true">＋</span></button>';
PG.cat = (r) => { const c = D.CATS.find((x) => x.id === r.id) || D.CATS[0], rs = D.R.filter((x) => x.cat.includes(c.id)); return { h: '<div class="pg">' + head(catName(c)) + (rs.length ? '<div class="rlist">' + rs.map(restCard).join('') + '</div>' : '<div class="empty"><b>' + esc(catName(c)) + ' · ' + esc(t('making')) + '</b>' + esc(t('cat.empty')) + '</div>') + '</div>', cart: true }; };
PG.event = (r) => {
  const ev = D.EVENTS.find((e) => e.id === r.id) || D.EVENTS[0], on2 = D.eventOn(ev), items = D.ITEMS.filter((i) => (i.s || []).includes(ev.id));
  return { h: '<div class="pg">' + head(ev.n) + '<div class="hero" style="--hbg:' + ev.c1 + ';--hink:' + ev.ink + '"><h2 class="disp">' + esc(ev.n) + '</h2><p>' + esc(ev.sub) + '</p><div class="meta"><span>' + ev.from[0] + '/' + ev.from[1] + ' – ' + ev.to[0] + '/' + ev.to[1] + '</span><span>' + esc(on2 ? t('ev.on') : t('ev.notyet')) + '</span></div></div><div class="menu">' + items.map(menuRow).join('') + '</div></div>', cart: true };
};

// ---------------------------------------------------------------- 店家
PG.rest = (r) => {
  const R = D.REST[r.id]; if (!R) return { h: head(t('rest.nf')) };
  const items = D.ITEMS.filter((i) => i.r === R.id), sig = items.filter((i) => i.sig && D.available(i)), all = items.filter((i) => D.available(i)), soon = items.filter((i) => !D.available(i)), op = D.isOpen(R), fav = S.isFav('rest', R.id);
  let h = '<div class="pg" style="--acc:' + (R.c2 === '#FFFFFF' ? R.c1 : R.c2) + '"><div class="top" style="background:' + R.c1 + ';color:' + (R.c1 === '#F2B705' || R.c1 === '#F2A6C2' || R.c1 === '#E2A55A' ? '#2B2420' : '#fff') + '"><button class="back" data-a="back" aria-label="' + esc(t('a.back')) + '">' + ico('back') + '</button><h1 class="disp"></h1><button class="fav" data-a="favr" data-id="' + R.id + '" aria-pressed="' + fav + '" aria-label="' + esc(t('rest.fav')) + '">' + ico('heart') + '</button></div>';
  const ink = (R.c1 === '#F2B705' || R.c1 === '#F2A6C2' || R.c1 === '#E2A55A') ? '#2B2420' : '#FFFFFF';
  h += '<div class="hero" style="--hbg:' + R.c1 + ';--hink:' + ink + ';margin-top:-1px"><div class="hl"><span class="logo">' + R.logo + '</span><div><h2 class="disp">' + esc(R.n) + '</h2><span style="opacity:.85;font-size:12.5px">' + esc(D.DIST[R.dist].n) + '</span></div></div><p>' + esc(R.desc) + '</p><div class="meta"><span>' + esc(op ? t('rest.open') : t('rest.closed')) + '</span><span>' + esc(hoursTxt(R)) + '</span><span>' + esc(op ? t('rc.eta', { t: S.etaText(S.travelSec(R.id)) }) : t('rest.schedOnly')) + '</span><span>' + esc(t('rest.free')) + '</span></div><div class="staff"><b>' + esc(R.staff.n) + '</b><span>' + esc(R.staff.r) + '：「' + esc(R.staff.line) + '」</span></div></div>';
  if (sig.length) h += '<div class="sec"><h3 class="disp">' + esc(t('sig')) + '</h3></div><div class="hrow">' + sig.map(dishCard).join('') + '</div>';
  h += '<div class="sec"><h3 class="disp">' + esc(t('rest.menu')) + '</h3><span class="sub">' + esc(t('n.dishes', { n: all.length })) + '</span></div><div class="menu">' + all.map(menuRow).join('') + '</div>';
  if (soon.length) h += '<div class="sec"><h3 class="disp">' + esc(t('rest.season')) + '</h3><span class="sub">' + esc(t('rest.season.sub')) + '</span></div><div class="menu" style="opacity:.6">' + soon.map((it) => '<div class="mi">' + plate(it.id, 92) + '<span class="mt"><b>' + esc(it.n) + '</b><p>' + esc(it.d) + '</p>' + price(it.p) + '</span></div>').join('') + '</div>';
  return { h: h + '</div>', cart: true };
};

// ---------------------------------------------------------------- 料理（3D 檢視、客製）
PG.item = (r) => {
  const it = D.ITEM[r.id]; if (!it) return { h: head(t('item.nf')) };
  const R = D.REST[it.r]; r.sel = r.sel || D.defaults(it); r.qty = r.qty || 1;
  const fav = S.isFav('items', it.id), can = D.available(it);
  let h = '<div class="pg">' + head(R.s, '<button class="ic" data-a="favi" data-id="' + it.id + '" aria-pressed="' + fav + '" aria-label="' + esc(t('item.fav')) + '" style="color:' + (fav ? '#E5484D' : 'inherit') + '">' + ico('heart') + '</button><button class="ic" data-a="shareitem" data-id="' + it.id + '" aria-label="' + esc(t('item.share')) + '">' + ico('share') + '</button>');
  h += '<div class="viewer" id="viewer" aria-label="' + esc(t('item.3d', { n: it.n })) + '"><span class="vh">' + esc(t('item.drag')) + '</span></div>';
  h += '<div class="ihead"><h2 class="disp">' + esc(it.n) + '</h2><span id="iprice">' + price(D.priceOf(it, r.sel)) + '</span><p>' + esc(it.d) + '</p>' + (it.tg || []).map((tg) => '<span class="tag">' + esc(tagName(tg)) + '</span>').join('') + '</div>';
  h += '<div id="iopts">' + itemOpts(it, r) + '</div>';
  h += '<div class="opt"><h4><span>' + esc(t('note.title')) + '</span></h4><input class="in" data-note="1" maxlength="40" value="' + esc(r.sel._note || '') + '" placeholder="' + esc(t('note.ph')) + '" aria-label="' + esc(t('note.title')) + '"></div>';
  const al = D.allergensOf(it), dd = AI.diet(), hit = al.filter((a) => dd.avoid.includes(a.id));
  h += '<div class="opt alg"><h4><span>' + esc(t('allergen.title')) + '</span></h4>' + (al.length ? '<div class="chips">' + al.map((a) => '<span class="tag' + (dd.avoid.includes(a.id) ? ' bad' : '') + '">' + esc(algName(a.id)) + '</span>').join('') + '</div>' : '<p class="hint">' + esc(t('allergen.none')) + '</p>') + (hit.length ? '<p class="warn" style="margin-top:8px">' + esc(t('allergen.warn', { x: hit.map((a) => algName(a.id)).join('、') })) + '</p>' : '') + '<p class="fine">' + esc(t('allergen.fine')) + '</p></div>';
  h += '<div class="cta"><span class="stepper"><button data-a="qty" data-d="-1" aria-label="' + esc(t('qty.less')) + '">−</button><b id="iqty">' + r.qty + '</b><button data-a="qty" data-d="1" aria-label="' + esc(t('qty.more')) + '">＋</button></span><button class="btn primary wide" id="iadd" data-a="addcart"' + (can ? '' : ' disabled') + '>' + esc(can ? t('item.add', { n: coinTxt(D.priceOf(it, r.sel) * r.qty) }) : t('item.season')) + '</button></div></div>';
  return { h, after() {
    viewer($('#viewer', view), () => ({ id: it.id, m: D.modelOf(it, r.sel) }));
    let t = 0; view.addEventListener('input', (e) => { const k = e.target.getAttribute && e.target.getAttribute('data-k'); if (!k || stack[stack.length - 1] !== r) return; r.sel[k] = e.target.value.trim(); clearTimeout(t); t = setTimeout(() => { if (vw) vw.rebuild(); }, 350); });
  } };
};
function itemOpts(it, r) {
  return D.optsOf(it).filter((g) => D.shown(g, r.sel)).map((g) => {
    const v = r.sel[g.k]; let h = '<div class="opt"><h4><span>' + esc(g.n) + '</span>' + (g.t === 'multi' && g.max ? '<span class="sub">' + esc(t('opt.max', { n: g.max })) + '</span>' : '') + '</h4>';
    if (g.t === 'num') h += '<span class="stepper"><button data-a="num" data-k="' + g.k + '" data-d="-1" aria-label="' + esc(t('opt.dec', { n: g.n })) + '">−</button><b>' + (v || 0) + '</b><button data-a="num" data-k="' + g.k + '" data-d="1" aria-label="' + esc(t('opt.inc', { n: g.n })) + '">＋</button></span>';
    else if (g.t === 'text') h += '<input class="in" data-k="' + g.k + '" maxlength="' + (g.max || 10) + '" value="' + esc(v || '') + '" placeholder="' + esc(g.ph || '') + '">';
    else h += '<div class="chips">' + g.o.map((o) => '<button class="chip" data-a="' + (g.t === 'multi' ? 'multi' : 'one') + '" data-k="' + g.k + '" data-v="' + esc(o[0]) + '" aria-pressed="' + (g.t === 'multi' ? (v || []).includes(o[0]) : v === o[0]) + '">' + esc(o[1]) + (o[2] ? '<small>+' + o[2] + '</small>' : '') + '</button>').join('') + '</div>';
    return h + '</div>';
  }).join('');
}
function itemRefresh(r) {
  const it = D.ITEM[r.id], o = $('#iopts', view); if (!it || !o) return;
  const f = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-k');
  o.innerHTML = itemOpts(it, r); $('#iprice', view).innerHTML = price(D.priceOf(it, r.sel)); $('#iqty', view).textContent = r.qty;
  const b = $('#iadd', view); if (b && !b.disabled) b.textContent = t('item.add', { n: coinTxt(D.priceOf(it, r.sel) * r.qty) });
  if (vw) vw.rebuild();
}
let vw = null;
function viewer(host, getItem) {
  const cv = document.createElement('canvas'); host.prepend(cv);
  const st = makeStage(cv, { shadow: 1024, shadowOp: 0.18 }); let g = null, alive = true, rot = 0.55, ph = 0.98, drag = null, raf = 0, zoom = 1.12;
  const build = () => { st.clear(); const item = getItem(); g = buildDish(item); if (item.m.s) g.scale.setScalar(item.m.s); st.root.add(g); st.orbit.phi = ph; st.frame(g, zoom); };
  const rs = () => { const b = host.getBoundingClientRect(); st.resize(b.width, b.height); cv.style.width = b.width + 'px'; cv.style.height = b.height + 'px'; };
  const ro = new ResizeObserver(rs); ro.observe(host); rs(); build();
  const pts = new Map(); let pinch = 0;
  cv.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, r: rot, p: ph }; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  cv.addEventListener('pointermove', (e) => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); st.orbit.dist *= pinch / d; pinch = d; return; } if (drag) { rot = drag.r - (e.clientX - drag.x) * 0.009; ph = Math.max(0.4, Math.min(1.45, drag.p - (e.clientY - drag.y) * 0.006)); } });
  const up = (e) => { pts.delete(e.pointerId); if (!pts.size) drag = null; if (pts.size < 2) pinch = 0; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  const loop = () => { if (!alive) return; raf = requestAnimationFrame(loop); if (!drag) rot += 0.0022; st.orbit.theta = rot; st.orbit.phi = ph; st.render(); }; raf = requestAnimationFrame(loop);
  vw = { rebuild() { build(); } };
  clean.push(() => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); st.dispose(); vw = null; });
}

// ---------------------------------------------------------------- 購物車與結帳
PG.cart = () => {
  const c = S.cart(), R = D.REST[c.r];
  const hd = stack.length > 1 ? head(t('tab.cart')) : '<div class="top"><h1 class="disp">' + esc(t('tab.cart')) + '</h1><button class="btn sm" data-a="ai">' + ico('spark') + esc(t('hero.btn')) + '</button></div>';
  if (!c.lines.length) return { h: '<div class="pg">' + hd + '<div class="empty"><b>' + esc(t('cart.empty')) + '</b>' + esc(t('cart.empty.sub')) + '<br><br><button class="btn primary" data-a="ai">' + ico('spark') + esc(t('hero.btn')) + '</button></div></div>' };
  let h = '<div class="pg">' + hd + '<div class="sec"><h3 class="disp">' + esc(R.n) + '</h3></div><div class="menu">';
  c.lines.forEach((l) => { const it = D.ITEM[l.id], st = D.selText(it, l.sel); h += '<div class="mi">' + plate(it.id, 80, l.sel) + '<span class="mt"><b>' + esc(it.n) + '</b><p>' + esc(st || t('cart.default')) + '</p>' + price(S.lineTotal(l)) + '</span><span class="stepper"><button data-a="lq" data-l="' + l.lid + '" data-d="-1" aria-label="' + esc(t('qty.lessN', { n: it.n })) + '">−</button><b>' + l.qty + '</b><button data-a="lq" data-l="' + l.lid + '" data-d="1" aria-label="' + esc(t('qty.moreN', { n: it.n })) + '">＋</button></span></div>'; });
  h += '</div><div class="rcpt"><div class="ln"><span>' + esc(t('cart.items')) + '</span><span>' + coinTxt(S.cartTotal(c)) + '</span></div><div class="ln"><span>' + esc(t('cart.fee')) + '</span><span>' + esc(t('free')) + '</span></div><hr><div class="ln"><b>' + esc(t('total')) + '</b>' + price(S.cartTotal(c)) + '</div></div>';
  h += '<div class="cta"><button class="btn" data-a="clearcart">' + esc(t('cart.clear')) + '</button><button class="btn primary wide" data-a="checkout">' + esc(t('cart.checkout')) + '</button></div></div>';
  return { h };
};
PG.checkout = (r) => {
  const c = S.cart(); if (!c.lines.length) return { h: '<div class="pg">' + head(t('ck.title')) + '<div class="empty"><b>' + esc(t('cart.empty')) + '</b></div></div>' };
  const R = D.REST[c.r], op = D.isOpen(R); r.draft = r.draft || 'E' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
  r.mode = r.mode || (op ? 'now' : 'sched'); r.addr = r.addr || S.curAddr().id; if (r.utensils == null) r.utensils = true;
  const ad = S.addrs().find((a) => a.id === r.addr) || S.curAddr(), tsec = S.travelSec(c.r, ad), sub = S.cartTotal(c), bal = S.coins(), lim = S.settings().limit, spent = S.spentToday();
  const cps = S.coupons(); if (r.coupon == null) r.coupon = cps[0] ? cps[0].id : ''; const cp = r.coupon ? S.couponOf(r.coupon, sub) : null; if (!cp) r.coupon = ''; const total = sub - (cp ? cp.off : 0);
  const slots = []; const t0 = new Date(Date.now() + 30 * 60000); t0.setMinutes(t0.getMinutes() < 30 ? 30 : 60, 0, 0); for (let i = 0; i < 24; i++) { const t = new Date(t0.getTime() + i * 30 * 60000); if (D.isOpen(R, new Date(t.getTime() - 20 * 60000))) slots.push(t.getTime()); }
  if (r.mode === 'sched' && !slots.includes(r.at)) r.at = slots[0] || 0;
  const designs = S.designs();
  let h = '<div class="pg">' + head(t('ck.title'));
  h += '<div class="opt"><h4><span>' + esc(t('ck.to')) + '</span><button class="sub" data-a="addrs">' + esc(t('ck.addrs')) + '</button></h4><div class="chips">' + S.addrs().map((a) => '<button class="chip" data-a="ck" data-k="addr" data-v="' + a.id + '" aria-pressed="' + (a.id === ad.id) + '">' + esc(atag(a.tag) + ' · ' + D.DIST[a.d].n) + '</button>').join('') + '</div><p class="hint">' + esc(ad.line + (ad.note ? '（' + ad.note + '）' : '')) + '</p></div>';
  h += '<div class="opt"><h4><span>' + esc(t('ck.how')) + '</span></h4><div class="chips">' + [['now', t('mode.now'), op], ['std', t('mode.std') + ' · ' + S.etaText(tsec + 40), op], ['sched', t('mode.sched'), slots.length > 0]].map((m) => '<button class="chip" data-a="ck" data-k="mode" data-v="' + m[0] + '" aria-pressed="' + (r.mode === m[0]) + '"' + (m[2] ? '' : ' disabled') + '>' + esc(m[1]) + '</button>').join('') + '</div>' +
    '<p class="hint">' + esc(r.mode === 'now' ? t('ck.now.hint') : r.mode === 'std' ? t('ck.std.hint', { n: Math.round((tsec + 40) / 60) }) : t('ck.sched.hint')) + (op ? '' : esc(t('ck.closed'))) + '</p>' +
    (r.mode === 'sched' ? '<select class="in" data-k="at" aria-label="' + esc(t('ck.at')) + '">' + slots.map((tm) => '<option value="' + tm + '"' + (tm === r.at ? ' selected' : '') + '>' + esc(new Date(tm).getDate() === new Date().getDate() ? t('day.today') : t('day.tomorrow')) + ' ' + clock(tm) + '</option>').join('') + '</select>' : '') + '</div>';
  h += '<div class="opt"><h4><span>' + esc(t('ck.pack')) + '</span><button class="sub" data-a="designer">' + esc(t('ck.design')) + '</button></h4><div class="chips"><button class="chip" data-a="ck" data-k="pack" data-v="" aria-pressed="' + (!r.pack) + '">' + esc(t('ck.packStore')) + '</button>' + designs.map((d) => '<button class="chip" data-a="ck" data-k="pack" data-v="' + d.id + '" aria-pressed="' + (r.pack === d.id) + '">' + esc(d.n) + '</button>').join('') + '</div></div>';
  h += '<div class="opt"><h4><span>' + esc(t('ck.utensils')) + '</span></h4><div class="chips"><button class="chip" data-a="ck" data-k="utensils" data-v="1" aria-pressed="' + !!r.utensils + '">' + esc(t('ck.utensils.yes')) + '</button><button class="chip" data-a="ck" data-k="utensils" data-v="0" aria-pressed="' + !r.utensils + '">' + esc(t('ck.utensils.no')) + '</button></div></div>';
  h += '<div class="opt"><h4><span>' + esc(t('ck.note')) + '</span></h4><input class="in" data-k="note" maxlength="80" value="' + esc(r.note || '') + '" placeholder="' + esc(t('ck.note.ph')) + '"></div>';
  if (cps.length) h += '<div class="opt"><h4><span>' + esc(t('coupon.title')) + '</span></h4><div class="chips"><button class="chip" data-a="ck" data-k="coupon" data-v="" aria-pressed="' + !r.coupon + '">' + esc(t('coupon.none')) + '</button>' + cps.map((q) => '<button class="chip" data-a="ck" data-k="coupon" data-v="' + q.id + '" aria-pressed="' + (r.coupon === q.id) + '">' + esc(t('coupon.' + q.id)) + '</button>').join('') + '</div><p class="hint">' + esc(t('coupon.rule')) + '</p></div>';
  h += '<div class="rcpt" style="margin-top:12px"><h4><span>' + esc(R.s) + '</span><span class="sub">' + esc(t('n.portions', { n: S.cartCount(c) })) + '</span></h4>' + c.lines.map((l) => '<div class="ln"><span>' + esc(D.ITEM[l.id].n) + ' ×' + l.qty + '</span><span>' + coinTxt(S.lineTotal(l)) + '</span></div>').join('') + '<div class="ln"><span>' + esc(t('cart.fee')) + '</span><span>' + esc(t('free')) + '</span></div>' + (cp ? '<div class="ln"><span>' + esc(t('coupon.save') + t('paren', { x: cp.id === 'first' ? t('coupon.first.n') : cp.n })) + '</span><span>−' + coinTxt(cp.off) + '</span></div>' : '') + '<hr><div class="ln"><b>' + esc(t('total')) + '</b>' + price(total) + '</div><div class="ln sub"><span>' + esc(t('wallet.bal')) + '</span><span>' + coinTxt(bal) + '</span></div>' + (lim ? '<div class="ln sub"><span>' + esc(t('ck.spent')) + '</span><span>' + coinTxt(spent) + ' / ' + coinTxt(lim) + '</span></div>' : '') + '</div>';
  if (total > bal) h += '<p class="warn" style="margin:0 16px 10px">' + esc(t('ck.short', { n: coinTxt(total - bal) })) + '</p>';
  else if (lim && spent + total > lim) h += '<p class="warn" style="margin:0 16px 10px">' + esc(t('ck.over', { n: coinTxt(lim) })) + '</p>';
  h += '<p class="fine" style="padding:0 16px">' + esc(t('ck.fine')) + '</p>';
  h += '<div class="cta"><button class="btn primary wide" data-a="pay"' + (total > bal ? ' disabled' : '') + '>' + esc(t('ck.pay', { n: coinTxt(total) })) + '</button></div></div>';
  return { h, after() { $$('[data-k]', view).forEach((el) => { if (el.tagName === 'INPUT' || el.tagName === 'SELECT') el.addEventListener('change', () => { r[el.getAttribute('data-k')] = el.tagName === 'SELECT' ? +el.value : el.value; if (el.tagName === 'SELECT') show(); }); }); } };
};

// ---------------------------------------------------------------- 追蹤
PG.track = (r) => {
  const o = S.order(r.id); if (!o) return { h: head(t('trk.nf')) };
  const R = D.REST[o.r], c = D.COURIERS.find((q) => q.id === o.courier) || D.COURIERS[0], wx = weather(), pt = dayPart();
  let h = '<div class="pg">' + head(t('trk.title', { r: R.s }));
  h += '<div class="map"><canvas aria-label="' + esc(t('trk.map', { r: R.s })) + '"></canvas><span class="mwx">' + esc(t('city') + ' · ' + t('dp.' + pt) + ' · ' + (WX_LABEL[wx] ? t('wx.' + wx) : '')) + '</span></div>';
  h += '<div style="padding:0 16px 10px"><span class="stamp" id="tst"></span><div class="eta" id="teta"></div><span class="sub" id="tsub"></span></div>';
  h += '<div class="cour"><span class="av" style="background:' + c.c + '">' + esc(c.n.slice(0, 1)) + '</span><span class="grow"><b>' + esc(c.n) + '</b> · ' + esc(c.v) + '<br><span class="sub">「' + esc(c.line) + '」</span></span></div>';
  h += '<ul class="tl" id="ttl"></ul>';
  h += '<div class="rcpt"><h4><span>' + esc(t('trk.order', { id: o.id.slice(-6) })) + '</span><span class="sub">' + when(o.t0) + '</span></h4>' + o.lines.map((l) => '<div class="ln"><span>' + esc(l.name) + ' ×' + l.qty + (l.st ? '<br><span class="sub">' + esc(l.st) + '</span>' : '') + '</span><span>' + coinTxt(l.price * l.qty) + '</span></div>').join('') + '<hr><div class="ln"><b>' + esc(t('total')) + '</b>' + price(o.total) + '</div>' + (o.cancel ? '<div class="ln sub"><span>' + esc(t('trk.refunded')) + '</span><span>' + coinTxt(o.cancel.amt) + '</span></div>' : '') + '<div class="ln sub"><span>' + esc(t('ck.to')) + '</span><span>' + esc(D.DIST[o.addr.d].n + ' · ' + o.addr.line) + '</span></div></div>';
  h += '<div class="cta" id="tact"></div></div>';
  const rp = R.at, hp = S.addrPos(o.addr);
  const upd = () => {
    const s = S.status(o2()), now = Date.now(), O = o2(); if (!O) return;
    $('#tst', view).className = 'stamp ' + stampCls(s); $('#tst', view).textContent = S.LABEL[s];
    const left = Math.max(0, Math.round((O.tl.delivered - now) / 1000));
    $('#teta', view).textContent = s === 'delivered' ? t('trk.delivered') : s === 'completed' ? t('trk.done') : O.cancel ? t('trk.cancelled') : left > 60 ? t('trk.at', { t: clock(O.tl.delivered) }) : t('trk.sec', { n: left });
    $('#tsub', view).textContent = O.cancel ? (O.cancel.amt ? t('trk.refund', { n: O.cancel.amt, p: Math.round(O.cancel.ratio * 100) }) : '') : O.mode === 'sched' ? t('trk.sched', { t: clock(O.at) }) : O.mode === 'now' ? t('mode.now') : t('mode.std');
    const flow = S.FLOW.slice(1, 8), si = S.FLOW.indexOf(s);
    $('#ttl', view).innerHTML = O.cancel ? '<li class="on">' + esc(S.LABEL[s]) + '<small>' + clock(O.cancel.at) + '</small></li>' : flow.map((k) => { const i = S.FLOW.indexOf(k), cls = i < si ? 'done' : i === si ? 'on' : ''; return '<li class="' + cls + '">' + esc(S.LABEL[k]) + (O.tl[k] && O.tl[k] <= now ? '<small>' + clock(O.tl[k]) + '</small>' : '') + '</li>'; }).join('');
    const ct = S.cancelTerms(O);
    $('#tact', view).innerHTML = s === 'delivered' ? '<button class="btn primary wide" data-a="open" data-id="' + O.id + '">' + esc(t('trk.receive')) + '</button>' : s === 'completed' ? '<button class="btn wide" data-a="table">' + esc(t('trk.totable')) + '</button><button class="btn wide" data-a="reorder" data-id="' + O.id + '">' + esc(t('reorder')) + '</button>' : S.canCancel(O) ? '<button class="btn wide" data-a="cancel" data-id="' + O.id + '">' + esc(t('trk.cancel')) + '</button><span class="sub" style="flex:1.4">' + esc(ct.txt) + '</span>' : O.cancel ? '<button class="btn wide" data-a="reorder" data-id="' + O.id + '">' + esc(t('reorder')) + '</button>' : '<span class="sub">' + esc(ct.txt) + '</span>';
  };
  const o2 = () => S.order(r.id);
  return { h, after() { const m = mountMap($('.map canvas', view), () => { const O = o2(), s = S.status(O), now = Date.now(); if (!O) return {}; let phase = 'idle', prog = 0; if (['accepted', 'preparing'].includes(s)) { phase = 'to-rest'; prog = (now - O.tl.accepted) / Math.max(1, O.tl.ready - O.tl.accepted); } else if (s === 'ready') phase = 'wait'; else if (s === 'picked_up' || s === 'delivering') { phase = 'to-home'; prog = s === 'picked_up' ? 0 : S.progress(O); } else if (s === 'delivered' || s === 'completed') phase = 'done'; return { rest: rp, home: hp, restC: R.c2 === '#FFFFFF' ? R.c1 : R.c2, prog, phase, courC: c.c }; }); clean.push(() => m.stop()); upd(); }, live: upd };
};

// ---------------------------------------------------------------- 訂單、餐桌
PG.orders = () => {
  const all = S.orders(), act = all.filter((o) => !['completed', 'cancelled', 'failed', 'refunded'].includes(S.status(o))), past = all.filter((o) => !act.includes(o)), tb = S.inv();
  let h = '<div class="pg"><div class="top"><h1 class="disp">' + esc(t('tab.orders')) + '</h1><button class="btn sm" data-a="table">' + esc(t('table.btn', { n: tb.length })) + '</button></div>';
  if (!all.length) h += '<div class="empty"><b>' + esc(t('ord.none')) + '</b>' + esc(t('ord.none.sub')) + '</div>';
  if (act.length) h += '<div class="sec"><h3 class="disp">' + esc(t('ord.active')) + '</h3></div>' + act.map(rcptMini).join('');
  if (past.length) h += '<div class="sec"><h3 class="disp">' + esc(t('ord.past')) + '</h3></div>' + past.slice(0, 30).map((o) => { const R = D.REST[o.r], s = S.status(o); return '<div class="rcpt"><h4><span>' + esc(R.s) + '</span><span class="stamp ' + stampCls(s) + '">' + esc(S.LABEL[s]) + '</span></h4><div class="sub">' + when(o.t0) + ' · ' + esc(o.lines.map((l) => l.name + '×' + l.qty).join(t('sep'))) + '</div><div class="row" style="justify-content:space-between">' + price(o.total) + '<span><button class="btn sm" data-a="track" data-id="' + o.id + '">' + esc(t('ord.detail')) + '</button> <button class="btn sm" data-a="reorder" data-id="' + o.id + '">' + esc(t('reorder')) + '</button></span></div></div>'; }).join('');
  return { h: h + '</div>', live() { if (S.active().length !== act.length) show(); } };
};
PG.table = () => {
  const L = S.inv(), now = Date.now();
  let h = '<div class="pg">' + head(t('table.title'), '<button class="btn sm" data-a="lab">' + ico('lab') + esc(t('table.lab')) + '</button>');
  if (!L.length) h += '<div class="empty"><b>' + esc(t('table.empty')) + '</b>' + esc(t('table.empty.sub')) + '</div>';
  ['table', 'fridge'].forEach((pl) => { const G = L.filter((x) => x.place === pl); if (!G.length) return; h += '<div class="sec"><h3 class="disp">' + esc(pl === 'table' ? t('table.on') : t('table.fridge')) + '</h3><span class="sub">' + esc(t('n.portions', { n: G.length })) + '</span></div>';
    G.forEach((x) => { const it = S.itemOf(x); if (!it) return; const tp = S.tempNow(x, now), tc = tp >= 38 ? 'hot' : tp <= 12 ? 'cold' : 'room';
      h += '<div class="food">' + iplate(x, 78) + '<div class="ft"><b>' + esc(it.n) + '<span class="temp ' + tc + '">' + esc(S.tempLabel(tp)) + ' ' + Math.round(tp) + '°C</span></b><span class="sub">' + esc(it.custom ? 'Drink Lab' : D.REST[it.r].s) + ' · ' + esc(x.pct ? t('table.ate', { n: Math.round(x.pct * 100) }) : x.unboxed ? t('table.unstarted') : t('table.unopened')) + '</span><div class="bar"><i style="width:' + Math.round((x.pct || 0) * 100) + '%"></i></div><div class="acts"><button class="btn sm primary" data-a="eat" data-id="' + x.iid + '">' + esc(x.unboxed ? t('table.eat') : t('table.unbox')) + '</button><button class="btn sm" data-a="move" data-id="' + x.iid + '">' + esc(pl === 'table' ? t('table.tofridge') : t('table.out')) + '</button><button class="btn sm" data-a="gift" data-id="' + x.iid + '">' + ico('gift') + esc(t('gift.tochar')) + '</button><button class="btn sm" data-a="toss" data-id="' + x.iid + '" aria-label="' + esc(t('table.tossN', { n: it.n })) + '">' + esc(t('table.toss')) + '</button></div></div></div>'; }); });
  return { h: h + '</div>' };
};

// ---------------------------------------------------------------- 吃
PG.eat = (r) => {
  const x = S.inst(r.id); if (!x) return { h: head(t('eat.gone')), full: false };
  const it = S.itemOf(x), drink = (it.m.L || []).some((l) => l[0] === 'drink');
  const h = '<div class="eat" id="eat"><div class="eh"><button class="back" data-a="back" aria-label="' + esc(t('eat.back')) + '">' + ico('back') + '</button><div class="t"><b class="disp">' + esc(it.n) + '</b><span class="sub" id="etemp"></span><div class="bar"><i id="ebar" style="width:0"></i></div></div><button class="ic" data-a="zen" aria-label="' + esc(t('eat.zen')) + '">' + ico('view') + '</button></div>' +
    '<div class="ef"><p class="ehint" id="ehint"></p><div class="row2">' + (drink ? '<button class="btn primary hold" data-a="sip">' + esc(t('eat.sip')) + '</button><button class="btn" data-a="stir">' + esc(t('eat.stir')) + '</button>' : '') + '<button class="btn" data-a="next">' + esc(t('eat.next')) + '</button><button class="btn" data-a="snap">' + ico('cam') + esc(t('eat.snap')) + '</button><button class="btn" data-a="resetv">' + esc(t('eat.view')) + '</button><button class="btn" data-a="fridge">' + esc(x.place === 'fridge' ? t('eat.fridge') : t('eat.away')) + '</button></div></div></div>';
  return { h, full: true, after() {
    const host = $('#eat', view), hint = $('#ehint', view);
    const setHint = (ph) => { hint.textContent = ph === 'bag' ? t('eat.h.bag') : ph === 'lid' ? t('eat.h.lid') : (it.custom ? t('eat.h.drink') : D.eatHint(it)); };
    const e = mountEat(host, x, { autoSpin: false, progress: (p) => { $('#ebar', view).style.width = Math.round(p * 100) + '%'; }, phase: setHint, done: () => doneSheet(x) });
    setHint(e.phase); const tp = S.tempNow(x); $('#etemp', view).textContent = S.tempLabel(tp) + ' · ' + Math.round(tp) + '°C';
    const s = S.settings(); if (s.sound.amb > 0) startAmb(); if (s.sound.bgm > 0) startBgm();
    clean.push(() => { e.dispose(); stopAmb(); stopBgm(); });
    view._eat = e;
    const sip = $('[data-a="sip"]', view); if (sip) { let iv = 0; sip.addEventListener('pointerdown', (ev) => { ev.preventDefault(); e.sip(); iv = setInterval(() => e.sip(), 300); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach((k) => sip.addEventListener(k, () => clearInterval(iv))); clean.push(() => clearInterval(iv)); }
  } };
};
function doneSheet(x) {
  const it = S.itemOf(x); let stars = 0;
  sheet(t('done.title'), '<p class="disp" style="font-size:20px;margin:0 0 6px">' + esc(it.n) + '</p><p class="hint">' + esc(t('done.q')) + '</p><div class="starsel" role="group" aria-label="' + esc(t('rate')) + '">' + [1, 2, 3, 4, 5].map((n) => '<button data-s="' + n + '" aria-label="' + esc(t('stars.n', { n })) + '" aria-pressed="false">★</button>').join('') + '</div><textarea class="in" maxlength="120" placeholder="' + esc(t('done.ph')) + '"></textarea><div class="acts"><button class="btn primary wide" data-ok="1">' + esc(t('done.save')) + '</button></div>', (sh) => {
    sh.addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (b) { stars = +b.getAttribute('data-s'); $$('[data-s]', sh).forEach((q) => q.setAttribute('aria-pressed', String(+q.getAttribute('data-s') <= stars))); } if (e.target.closest('[data-ok]')) { S.rate(x.id, stars, $('textarea', sh).value); S.dropInst(x.iid); close(); sfx.coin(); toast(t('done.saved')); stack = [{ p: 'me' }, { p: 'archive' }]; tab = 'me'; show(); } });
  });
}

// ---------------------------------------------------------------- FOOD ARCHIVE、收藏
PG.archive = () => {
  const A = S.archive(), ids = Object.keys(A).sort((a, b) => (A[b].last || 0) - (A[a].last || 0));
  let h = '<div class="pg">' + head('FOOD ARCHIVE') + '<div class="mag"><h2>FOOD<br>ARCHIVE</h2><p class="lede">' + esc(t('arc.lede', { k: ids.length, n: ids.reduce((a, k) => a + A[k].n, 0) })) + '</p><div class="mgrid">';
  if (!ids.length) h += '<div class="empty" style="grid-column:span 2"><b>' + esc(t('arc.empty')) + '</b>' + esc(t('arc.empty.sub')) + '</div>';
  ids.forEach((id, i) => { const a = A[id], it = D.ITEM[id] || (a.custom ? { n: a.custom.n, r: '' } : null); if (!it) return; const big = i === 0;
    h += '<button class="mcard' + (big ? ' big' : '') + '" data-a="arc" data-id="' + esc(id) + '"><span class="ph">' + (a.photos && a.photos[0] ? '<img data-ph="' + esc(a.photos[0]) + '" alt="' + esc(t('arc.photo', { n: it.n })) + '">' : (D.ITEM[id] ? '<img data-t="' + id + '" alt="' + esc(it.n) + '">' : '<span class="disp" style="font-size:28px">' + esc(it.n.slice(0, 2)) + '</span>')) + '</span><b>' + esc(it.n) + '</b><span class="sub">' + (it.r ? esc(D.REST[it.r].s) + ' · ' : '') + esc(t('arc.meta', { d: new Date(a.first).toLocaleDateString(locale()), n: a.n })) + '</span>' + (a.stars ? '<span class="stars">' + '★'.repeat(a.stars) + '</span>' : '') + '</button>'; });
  return { h: h + '</div></div></div>', after() { $$('img[data-ph]', view).forEach((img) => { import('./eats-3d.js').then(({ IDB }) => IDB.get('photos', img.getAttribute('data-ph')).then((b) => { if (b) img.src = URL.createObjectURL(b); })); }); } };
};
PG.favs = () => {
  const f = S.favs(); let h = '<div class="pg">' + (stack.length > 1 ? head(t('me.favs')) : '<div class="top"><h1 class="disp">' + esc(t('me.favs')) + '</h1></div>');
  if (!f.items.length && !f.rest.length) h += '<div class="empty"><b>' + esc(t('fav.none')) + '</b>' + esc(t('fav.none.sub')) + '</div>';
  if (f.rest.length) h += '<div class="sec"><h3 class="disp">' + esc(t('fav.rest')) + '</h3></div><div class="rlist">' + f.rest.filter((id) => D.REST[id]).map((id) => restCard(D.REST[id])).join('') + '</div>';
  if (f.items.length) h += '<div class="sec"><h3 class="disp">' + esc(t('fav.items')) + '</h3></div><div class="menu">' + f.items.filter((id) => D.ITEM[id]).map((id) => menuRow(D.ITEM[id])).join('') + '</div>';
  return { h: h + '</div>', cart: true };
};

// ---------------------------------------------------------------- 我的
PG.me = () => {
  const s = S.settings(), spent = S.spentToday(), A = S.archive();
  let h = '<div class="pg"><div class="top"><h1 class="disp">' + esc(t('tab.me')) + '</h1></div><div class="wallet"><span class="sub">' + esc(t('wallet.bal')) + '</span><div class="big">' + coinTxt(S.coins()) + '</div><span class="sub">' + esc(t('me.spent', { n: coinTxt(spent) }) + (s.limit ? t('me.cap', { n: coinTxt(s.limit) }) : '')) + '</span></div>';
  const fv = S.favs();
  h += '<div class="list"><button data-a="ai">' + ico('spark') + '<span class="lt"><b>' + esc(t('me.ai')) + '</b><small>' + esc(t('me.ai.sub')) + '</small></span></button><button data-a="favs">' + ico('heart') + '<span class="lt"><b>' + esc(t('me.favs')) + '</b><small>' + esc(t('me.favs.sub')) + ' · ' + (fv.rest.length + fv.items.length) + '</small></span></button><button data-a="real">' + ico('globe') + '<span class="lt"><b>' + esc(t('me.real')) + '</b><small>' + esc(t('me.real.sub')) + '</small></span></button></div>';
  h += '<div class="list"><button data-a="lab">' + ico('lab') + '<span class="lt"><b>' + esc(t('me.lab')) + '</b><small>' + esc(t('me.lab.sub')) + '</small></span></button><button data-a="archive">' + ico('book') + '<span class="lt"><b>' + esc(t('me.diary')) + ' · FOOD ARCHIVE</b><small>' + esc(t('me.arc.sub', { n: Object.keys(A).length })) + '</small></span></button><button data-a="table">' + ico('bag') + '<span class="lt"><b>' + esc(t('table.title')) + '</b><small>' + esc(t('me.table.sub', { n: S.inv().length })) + '</small></span></button></div>';
  h += '<div class="list"><button data-a="addrs"><span class="lt"><b>' + esc(t('addr.title')) + '</b><small>' + esc(t('me.addrs.sub', { n: S.addrs().length })) + '</small></span></button><button data-a="designer"><span class="lt"><b>' + esc(t('pk.title')) + '</b><small>' + esc(t('me.pk.sub')) + '</small></span></button><button data-a="chars"><span class="lt"><b>' + esc(t('chars.title')) + '</b><small>' + esc(t('me.chars.sub')) + '</small></span></button><button data-a="gifts"><span class="lt"><b>' + esc(t('gifts.title')) + '</b><small>' + esc(t('me.gifts.sub', { n: S.giftLog().length })) + '</small></span></button></div>';
  h += '<div class="list"><button data-a="sound"><span class="lt"><b>' + esc(t('snd.title')) + '</b><small>' + esc(s.sound.off ? t('snd.alloff') : t('me.snd.sub')) + '</small></span></button><button data-a="lookset"><span class="lt"><b>' + esc(t('look.title')) + '</b><small>' + esc(t('me.look.sub')) + '</small></span></button><button data-a="limit"><span class="lt"><b>' + esc(t('lim.title')) + '</b><small>' + esc(s.limit ? coinTxt(s.limit) + ' ' + t('coin') : t('lim.none')) + '</small></span></button></div>';
  h += '<div class="list">' + [0, 1, 2, 3].map((i) => '<div class="li"><span class="lt"><b>' + esc(t('me.soon.' + i, { n: 93 })) + '</b><small>' + esc(t('me.soon.' + i + 's')) + '</small></span><span class="soonb">' + esc(t('making')) + '</span></div>').join('') + '</div>';
  h += '<p class="fine" style="padding:0 16px">' + esc(t('me.fine')) + '</p></div>';
  return { h };
};
// ---------------------------------------------------------------- AI 點餐助手
const QUICK = ['今天吃什麼？', '幫我選午餐，150 虹幣以內', '我想喝奶茶', '不要洋蔥', '幫我搭配套餐', '幫我看看哪個便宜', '跟角色一起吃飯', '再點一次上次的餐', '晚上六點提醒我吃飯', '幫我點外賣'];
PG.ai = (r) => {
  r.log = r.log || [{ who: 'ai', say: t('ai.hello') }];
  let h = '<div class="pg aipg">' + head(t('ai.title'), '<button class="ic" data-a="diet" aria-label="' + esc(t('ai.prefs')) + '">' + ico('sliders') + '</button>');
  h += '<p class="fine" style="padding:0 16px 6px">' + esc(t('ai.sub')) + (t('ai.zhonly') ? '<br>' + esc(t('ai.zhonly')) : '') + '</p><div class="ailog" aria-live="polite">' + r.log.map((m, i) => aiMsg(m, i)).join('') + '</div>';
  h += '<div class="aiq">' + QUICK.map((q, i) => '<button class="chip" data-a="aiq" data-q="' + esc(q) + '" data-lb="' + esc(t('q.' + i)) + '">' + esc(t('q.' + i)) + '</button>').join('') + '</div>';
  h += '<form class="aibar" data-aiform="1"><input class="in" id="aiq" maxlength="80" placeholder="' + esc(t('ai.ph')) + '" aria-label="' + esc(t('ai.ph')) + '" enterkeyhint="send" autocomplete="off"><button class="btn primary" type="submit" aria-label="' + esc(t('ai.send')) + '">' + ico('send') + '</button></form></div>';
  return { h, full: false, after() { view.scrollTop = view.scrollHeight; const f = $('[data-aiform]', view); f.addEventListener('submit', (e) => { e.preventDefault(); const v = $('#aiq', view).value.trim(); if (v) aiAsk(r, v); }); } };
};
function aiMsg(m, i) {
  if (m.who === 'me') return '<div class="bub me">' + esc(m.say) + '</div>';
  let h = '<div class="bub ai"><span class="aiav" aria-hidden="true">' + ico('spark') + '</span><div class="bt"><p>' + esc(m.say) + '</p>';
  const L = (m.set || m.items || []).map((id) => D.ITEM[id]).filter(Boolean);
  if (L.length) h += '<div class="aiitems">' + L.map((it) => '<div class="aii"><button class="aiil" data-a="item" data-id="' + it.id + '">' + plate(it.id, 54) + '<span class="lt"><b>' + esc(it.n) + '</b><small>' + esc(D.REST[it.r].s) + ' · ' + (D.isOpen(D.REST[it.r]) ? esc(t('virtual.menu')) : '<span class="closed">' + esc(t('st.closed')) + '</span> · ' + esc(t('rc.sched'))) + '</small>' + price(D.priceOf(it, D.defaults(it))) + '</span></button>' + (m.set ? '' : '<button class="add" data-a="aiadd" data-id="' + it.id + '" aria-label="' + esc(t('ai.add') + ' ' + it.n) + '">＋</button>') + '</div>').join('') + '</div>';
  if (m.set && L.length) h += '<p class="sub" style="margin:6px 0 0">' + esc(t('ai.total', { n: coinTxt(L.reduce((a, it) => a + D.priceOf(it, D.defaults(it)), 0)) })) + '</p>';
  if (m.act && m.act.length) h += '<div class="acts">' + m.act.map((x, k) => '<button class="btn sm' + (k === 0 ? ' primary' : '') + '" data-a="aiact" data-m="' + i + '" data-k="' + k + '">' + esc(x.label) + '</button>').join('') + '</div>';
  if (m.fine) h += '<p class="fine" style="margin:6px 0 0">' + esc(m.fine) + '</p>';
  return h + '</div></div>';
}
function aiAsk(r, text, label) {
  r.log.push({ who: 'me', say: label || text });
  const a = AI.answer(text);
  r.log.push({ who: 'ai', say: a.say, items: (a.items || []).map((it) => it.id), set: a.set ? a.set.map((it) => it.id) : null, act: a.act || [], fine: a.fine || '' });
  r.log = r.log.slice(-30); sfx.tap(); show(); view.scrollTop = view.scrollHeight;
}
function quickAdd(id, force, then) {
  const res = AI.callTool('add_to_cart', { item_id: id, replace_restaurant: !!force });
  if (res.ok) { sfx.coin(); toast(t('added')); drawTabs(true); if (then) then(); return true; }
  if (res.reason === 'other_restaurant') { const cr = D.REST[S.cart().r]; sheet(t('sw.title'), '<p>' + esc(cr ? t('sw.body2', { r: cr.s }) : res.message) + '</p><div class="acts"><button class="btn primary" data-x2="1">' + esc(t('sw.yes')) + '</button><button class="btn" data-x="1">' + esc(t('sw.no')) + '</button></div>', (sh) => sh.querySelector('[data-x2]').addEventListener('click', () => { close(); quickAdd(id, true, then); })); return false; }
  sfx.err(); toast(res.message || t('add.fail')); return false;
}
function aiAct(r, x) {
  if (x.a === 'real') go({ p: 'real' });
  else if (x.a === 'table') go({ p: 'table' });
  else if (x.a === 'checkout') go({ p: 'checkout' });
  else if (x.a === 'reorder') { const o = S.order(x.id); if (!o) return; let n = 0; o.lines.forEach((l, i) => { if (S.addToCart(l.id, l.sel, l.qty, i === 0).ok) n++; }); toast(n ? t('reorder.ok') : t('reorder.none')); if (n) go({ p: 'checkout' }); }
  else if (x.a === 'addset') { let n = 0; x.ids.forEach((id, i) => { if (AI.callTool('add_to_cart', { item_id: id, replace_restaurant: i === 0 }).ok) n++; }); sfx.coin(); toast(t('ai.addedN', { n })); r.log.push({ who: 'ai', say: t('ai.order.note'), act: [{ a: 'checkout', label: t('ai.tocheckout') }] }); show(); view.scrollTop = view.scrollHeight; }
  else if (x.a === 'addgo') quickAdd(x.id, false, () => go({ p: 'checkout' }));
}
function dietSheet() {
  const d = AI.diet();
  sheet(t('ai.prefs'), '<h4>' + esc(t('pref.like')) + '</h4><div class="chips">' + AI.LIKE_TAGS.map((x) => '<button class="chip" data-dl="' + esc(x) + '" aria-pressed="' + d.like.includes(x) + '">' + esc(tagName(x)) + '</button>').join('') + '</div>' +
    '<h4>' + esc(t('pref.avoid')) + '</h4><div class="chips">' + ALG_IDS.map((x) => '<button class="chip" data-da="' + x + '" aria-pressed="' + d.avoid.includes(x) + '">' + esc(algName(x)) + '</button>').join('') + '</div>' +
    '<h4>' + esc(t('pref.words')) + '</h4><input class="in" id="dw" maxlength="120" value="' + esc(d.words.join('，')) + '" placeholder="' + esc(t('pref.words.ph')) + '">' +
    '<h4>' + esc(t('pref.budget')) + '</h4><input class="in" id="db" type="number" inputmode="numeric" min="0" max="5000" value="' + (d.budget || '') + '" placeholder="' + esc(t('pref.budget.ph')) + '">' +
    '<p class="fine">' + esc(t('pref.fine')) + '</p><div class="acts"><button class="btn primary" data-dsave="1">' + esc(t('save')) + '</button></div>', (sh) => {
    sh.addEventListener('click', (e) => {
      const b = e.target.closest('[data-dl],[data-da]'); if (b) { b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); return; }
      if (!e.target.closest('[data-dsave]')) return;
      AI.setDiet({ like: $$('[data-dl][aria-pressed="true"]', sh).map((x) => x.getAttribute('data-dl')), avoid: $$('[data-da][aria-pressed="true"]', sh).map((x) => x.getAttribute('data-da')), words: $('#dw', sh).value.split(/[，,、\s]+/), budget: Math.max(0, Math.min(5000, +$('#db', sh).value || 0)) });
      close(); toast(t('pref.saved')); show();
    });
  });
}

// ---------------------------------------------------------------- 現實外賣（只開官方網站）
PG.real = (r) => {
  r.reg = r.reg || guessRegion(lang()); const R0 = REGIONS.find((x) => x.id === r.reg) || REGIONS[0], lg = lang();
  let h = '<div class="pg">' + head(t('real.title')) + modeSeg('real');
  h += '<div class="realnote"><b>' + esc(t('real.status')) + '</b><p>' + esc(t('real.lead')) + '</p><p>' + esc(t('real.rules')) + '</p></div>';
  h += '<div class="sec"><h3 class="disp">' + esc(t('real.region')) + '</h3></div><div class="chips" style="padding:0 16px 12px">' + REGIONS.map((x) => '<button class="chip" data-a="realreg" data-id="' + x.id + '" aria-pressed="' + (x.id === R0.id) + '">' + esc(x.n[lg] || x.n['zh-Hant']) + '</button>').join('') + '</div>';
  h += '<div class="rlist">' + R0.p.map((pl) => '<div class="rc realp"><span class="logo rlogo" style="background:' + pl.c + ';color:' + pl.ink + '" aria-hidden="true">' + esc(pl.n.slice(0, 1)) + '</span><span class="rt"><b>' + esc(pl.n) + '</b><span class="sub">' + esc(new URL(pl.u).hostname.replace(/^www\./, '')) + '</span><span class="sub">' + esc(t('real.status')) + '</span></span><button class="btn sm" data-a="realgo" data-u="' + esc(pl.u) + '" data-n="' + esc(pl.n) + '">' + esc(t('real.open')) + '</button></div>').join('') + '</div>';
  h += '<p class="fine" style="padding:0 16px">' + esc(t('real.plan')) + '</p></div>';
  return { h };
};

PG.lab = () => ({ h: '<div class="eat" id="labhost" style="background:none"></div><div class="top" style="position:absolute;left:0;right:0;top:0;z-index:3;background:none"><button class="back" data-a="back" aria-label="' + esc(t('a.back')) + '">' + ico('back') + '</button><h1 class="disp">DRINK LAB</h1></div>', full: true, after() {
  const L = mountLab($('#labhost', view), { brew: { leaf: 'black', t: 90, min: 3 }, toast, sheet, close, made: (x, ev, req) => madeSheet(x, ev, req) });
  clean.push(() => L.dispose());
} });
function madeSheet(x, ev, req) {
  const v = x.custom.vec;
  sheet(t('made.title'), '<p class="disp" style="font-size:20px;margin:0">' + esc(x.custom.n) + '</p><p class="hint">' + esc(ev.notes) + (ev.score != null ? esc(t('made.match', { n: ev.score })) : '') + '</p><div style="width:200px;margin:0 auto;color:var(--ink)">' + radarSVG(v, 200, req && req.v) + '</div><div class="acts"><button class="btn primary" data-m="drink">' + esc(t('made.drink')) + '</button><button class="btn" data-m="gift">' + esc(t('gift.tochar')) + '</button><button class="btn" data-m="taste">' + esc(t('made.taste')) + '</button><button class="btn" data-m="json">' + esc(t('made.json')) + '</button></div><p class="fine">' + esc(t('made.fine')) + '</p>', (sh) => sh.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-m]'); if (!b) return; const k = b.getAttribute('data-m');
    if (k === 'drink') { close(); go({ p: 'eat', id: x.iid }); }
    if (k === 'gift') giftFlow(x.iid);
    if (k === 'json') sheet(t('made.json'), '<textarea class="in json" readonly>' + esc(JSON.stringify(ev, null, 1)) + '</textarea>');
    if (k === 'taste') { const cs = await S.chars(); pickChar(cs, t('share.who'), async (c) => { try { await S.say(c, '［品飲］' + x.custom.n + '：' + ev.notes + (ev.score != null ? '（委託吻合度 ' + ev.score + '%）' : '')); toast(t('sent.to', { n: c.n })); } catch (er) { toast(t('msg.fail', { e: er.message })); } }); }
  }));
}
function pickChar(cs, title, fn, extra = '') { sheet(title, extra + '<div class="chips">' + cs.map((c) => '<button class="chip" data-c="' + esc(c.id) + '">' + esc(c.n) + '</button>').join('') + '</div>' + (cs.some((c) => !c.live) ? '<p class="fine">' + esc(t('chars.offline')) + '</p>' : ''), (sh) => sh.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; const c = cs.find((q) => q.id === b.getAttribute('data-c')); fn(c, sh); })); }
async function giftFlow(iid) {
  const cs = await S.chars(), x = S.inst(iid); if (!x) return toast(t('gift.gone'));
  pickChar(cs, t('gift.who'), async (c, sh) => { const msg = (sh.querySelector('input') || {}).value || ''; try { const g = await S.gift(c, iid, msg); close(); sfx.coin(); toast(t('gift.ok', { n: g.toN })); show(); } catch (er) { toast(t('gift.fail', { e: er.message })); } }, '<input class="in" maxlength="60" placeholder="' + esc(t('gift.ph')) + '" style="margin-bottom:10px">');
}
PG.chars = () => ({ h: '<div class="pg">' + head(t('chars.title')) + '<div id="clist"><p class="hint" style="padding:0 16px">' + esc(t('chars.loading')) + '</p></div></div>', after() { S.chars().then((cs) => {
  const tags = ['甜', '苦', '酸甜', '辣', '奶', '茶', '抹茶', '咖啡', '草莓', '水果', '巧克力', '湯', '麵', '飯', '炸', '冰', '熱', 'Q', '清爽', '濃郁', '夢幻'];
  const box = $('#clist', view); if (!box) return;
  box.innerHTML = cs.map((c) => { const p = S.prefs(c); return '<div class="rcpt" data-cid="' + esc(c.id) + '"><h4><span>' + esc(c.n) + '</span><span class="sub">' + esc(c.live ? t('chars.live') : t('chars.default')) + '</span></h4><div class="chips">' + tags.map((tg) => '<button class="chip" data-tg="' + tg + '" aria-pressed="' + p.like.includes(tg) + '">' + esc(tagName(tg)) + '</button>').join('') + '</div><div class="row"><span>' + esc(t('chars.bday')) + '</span><input class="in" style="width:120px" data-bd="1" placeholder="MM-DD" maxlength="5" value="' + esc(p.bday) + '"></div></div>'; }).join('') + '<p class="fine" style="padding:0 16px">' + esc(t('chars.fine')) + '</p>';
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-tg]'); if (!b) return; const card = b.closest('[data-cid]'), c = cs.find((q) => q.id === card.getAttribute('data-cid')), p = S.prefs(c), tg = b.getAttribute('data-tg'), like = p.like.includes(tg) ? p.like.filter((q) => q !== tg) : p.like.concat([tg]); S.setPrefs(c.id, { like }); b.setAttribute('aria-pressed', String(like.includes(tg))); });
  box.addEventListener('change', (e) => { const i = e.target.closest('[data-bd]'); if (!i) return; const v = i.value.trim(); if (v && !/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v)) { toast(t('chars.bdayfmt')); return; } const c = cs.find((q) => q.id === i.closest('[data-cid]').getAttribute('data-cid')); S.setPrefs(c.id, { bday: v }); toast(t('saved')); });
}); } });
PG.designer = (r) => {
  r.d = r.d || { n: t('pk.mine'), bg: '#FFF4EC', pat: 'dots', c2: '#F7C9D8', c3: '#E0485A', ink: '#E0485A', mark: 'WARMTH', sub: '' };
  const d = r.d, cols = ['#FFF4EC', '#F7C9D8', '#FFE38A', '#DCEBFF', '#E6F2DC', '#2A2350', '#1C1C24', '#D9BF94', '#FFFFFF'], inks = ['#E0485A', '#2F2420', '#5B7FD6', '#3F8A4A', '#FFFFFF', '#C9A063', '#9B7BEA'], pats = ['dots', 'stripes', 'check', 'wave', 'stars', 'rose', 'neon'].map((k) => [k, t('pk.pat.' + k)]);
  let h = '<div class="pg">' + head(t('pk.title')) + '<div class="pkprev"><canvas width="512" height="512" id="pk" aria-label="' + esc(t('pk.preview')) + '"></canvas></div>';
  h += '<div class="opt"><h4>' + esc(t('pk.bg')) + '</h4><div class="chips">' + cols.map((c) => '<button class="sw" data-a="pk" data-k="bg" data-v="' + c + '" style="background:' + c + '" aria-label="' + esc(t('pk.bg')) + ' ' + c + '" aria-pressed="' + (d.bg === c) + '"></button>').join('') + '</div></div>';
  h += '<div class="opt"><h4>' + esc(t('pk.pat')) + '</h4><div class="chips">' + pats.map((p) => '<button class="chip" data-a="pk" data-k="pat" data-v="' + p[0] + '" aria-pressed="' + (d.pat === p[0]) + '">' + esc(p[1]) + '</button>').join('') + '</div></div>';
  h += '<div class="opt"><h4>' + esc(t('pk.c2')) + '</h4><div class="chips">' + cols.concat(inks).map((c) => '<button class="sw" data-a="pk" data-k="c2" data-v="' + c + '" style="background:' + c + '" aria-label="' + esc(t('pk.c2')) + ' ' + c + '" aria-pressed="' + (d.c2 === c) + '"></button>').join('') + '</div></div>';
  h += '<div class="opt"><h4>' + esc(t('pk.ink')) + '</h4><div class="chips">' + inks.map((c) => '<button class="sw" data-a="pk" data-k="ink" data-v="' + c + '" style="background:' + c + '" aria-label="' + esc(t('pk.inkA')) + ' ' + c + '" aria-pressed="' + (d.ink === c) + '"></button>').join('') + '</div></div>';
  h += '<div class="opt"><h4>' + esc(t('pk.mark')) + '</h4><input class="in" data-pk="mark" maxlength="10" value="' + esc(d.mark) + '"></div><div class="opt"><h4>' + esc(t('pk.sub')) + '</h4><input class="in" data-pk="sub" maxlength="14" value="' + esc(d.sub) + '" placeholder="' + esc(t('pk.sub.ph')) + '"></div><div class="opt"><h4>' + esc(t('pk.name')) + '</h4><input class="in" data-pk="n" maxlength="12" value="' + esc(d.n) + '"></div>';
  const mine = S.designs(); if (mine.length) h += '<div class="sec"><h3 class="disp">' + esc(t('pk.mine')) + '</h3></div><div class="list">' + mine.map((x) => '<div class="li"><span class="lt"><b>' + esc(x.n) + '</b><small>' + esc(x.mark) + '</small></span><button class="btn sm" data-a="pkedit" data-id="' + x.id + '">' + esc(t('edit')) + '</button><button class="btn sm" data-a="pkdel" data-id="' + x.id + '">' + esc(t('del')) + '</button></div>').join('') + '</div>';
  h += '<p class="fine" style="padding:0 16px">' + esc(t('pk.fine')) + '</p><div class="cta"><button class="btn primary wide" data-a="pksave">' + esc(d.id ? t('pk.saveChg') : t('pk.saveNew')) + '</button></div></div>';
  return { h, after() { const cv = $('#pk', view), g = cv.getContext('2d'), paintPk = () => { const tx = TEX.print(Object.assign({ size: 80 }, d)); const img = tx.image; g.clearRect(0, 0, 512, 512); g.drawImage(img, 0, 0, 512, 512); }; paintPk(); $$('[data-pk]', view).forEach((i) => i.addEventListener('input', () => { d[i.getAttribute('data-pk')] = i.value; paintPk(); })); } };
};
PG.addrs = () => {
  let h = '<div class="pg">' + head(t('addr.title')) + '<div class="list">' + S.addrs().map((a) => '<div class="li"><span class="lt"><b>' + esc(atag(a.tag)) + ' · ' + esc(D.DIST[a.d].n) + '</b><small>' + esc(a.line) + (a.note ? '（' + esc(a.note) + '）' : '') + '</small></span><button class="btn sm" data-a="addruse" data-id="' + a.id + '">' + esc(S.curAddr().id === a.id ? t('addr.inuse') : t('addr.use')) + '</button><button class="btn sm" data-a="addredit" data-id="' + a.id + '">' + esc(t('edit')) + '</button></div>').join('') + '</div>';
  h += '<div class="cta"><button class="btn primary wide" data-a="addredit" data-id="">' + esc(t('addr.new')) + '</button></div></div>'; return { h };
};
function addrForm(id) {
  const a = S.addrs().find((q) => q.id === id) || { id: '', tag: '家', d: 'center', line: '', note: '' };
  sheet(id ? t('addr.edit') : t('addr.new'), '<div class="opt" style="padding:0"><h4>' + esc(t('addr.tag')) + '</h4><div class="chips">' + ADDR_TAGS.map((tg) => '<button class="chip" data-tag="' + tg + '" aria-pressed="' + (a.tag === tg) + '">' + esc(atag(tg)) + '</button>').join('') + '</div><h4 style="margin-top:12px">' + esc(t('addr.dist')) + '</h4><select class="in" data-f="d">' + D.DISTRICTS.map((d) => '<option value="' + d.id + '"' + (d.id === a.d ? ' selected' : '') + '>' + d.n + '</option>').join('') + '</select><h4 style="margin-top:12px">' + esc(t('addr.line')) + '</h4><input class="in" data-f="line" maxlength="40" value="' + esc(a.line) + '" placeholder="' + esc(t('addr.line.ph')) + '"><h4 style="margin-top:12px">' + esc(t('addr.note')) + '</h4><input class="in" data-f="note" maxlength="60" value="' + esc(a.note) + '"></div><div class="acts"><button class="btn primary wide" data-ok="1">' + esc(t('save')) + '</button>' + (id ? '<button class="btn" data-del="1">' + esc(t('del')) + '</button>' : '') + '</div>', (sh) => {
    let tag = a.tag; sh.addEventListener('click', (e) => { const tb = e.target.closest('[data-tag]'); if (tb) { tag = tb.getAttribute('data-tag'); $$('[data-tag]', sh).forEach((q) => q.setAttribute('aria-pressed', String(q === tb))); }
      if (e.target.closest('[data-ok]')) { const line = $('[data-f="line"]', sh).value.trim(); if (!line) { toast(t('addr.req')); return; } S.saveAddr({ id: a.id, tag, d: $('[data-f="d"]', sh).value, line, note: $('[data-f="note"]', sh).value }); close(); show(); }
      if (e.target.closest('[data-del]')) { if (S.delAddr(a.id)) { close(); show(); } else toast(t('addr.min')); } });
  });
}

// ---------------------------------------------------------------- 設定抽屜
function soundSheet() {
  const s = S.settings().sound, ch = ['master', 'chew', 'pack', 'amb', 'utensil', 'bgm', 'ui'].map((k) => [k, t('snd.' + k)]);
  sheet(t('snd.title'), '<div class="row"><span>' + esc(t('snd.alloff')) + '</span><button class="chip" data-off="1" aria-pressed="' + !!s.off + '">' + esc(s.off ? t('snd.off') : t('snd.on')) + '</button></div>' + ch.map((c) => '<div class="row"><span>' + esc(c[1]) + '</span><input type="range" min="0" max="100" value="' + Math.round((s[c[0]] == null ? 1 : s[c[0]]) * 100) + '" data-ch="' + c[0] + '" aria-label="' + esc(t('snd.vol', { n: c[1] })) + '"></div>').join('') + '<div class="acts"><button class="btn sm" data-try="crunch">' + esc(t('snd.try.crunch')) + '</button><button class="btn sm" data-try="tear">' + esc(t('snd.try.tear')) + '</button><button class="btn sm" data-try="bell">' + esc(t('snd.try.bell')) + '</button></div>', (sh) => {
    sh.addEventListener('input', (e) => { const k = e.target.getAttribute('data-ch'); if (!k) return; S.setSettings({ sound: { [k]: +e.target.value / 100 } }); sndApply(); });
    sh.addEventListener('click', (e) => { if (e.target.closest('[data-off]')) { const off = !S.settings().sound.off; S.setSettings({ sound: { off } }); sndApply(); e.target.closest('[data-off]').setAttribute('aria-pressed', String(off)); e.target.closest('[data-off]').textContent = off ? t('snd.off') : t('snd.on'); } const tb = e.target.closest('[data-try]'); if (tb) { unlock(); const k = tb.getAttribute('data-try'); if (k === 'crunch') import('./eats-sfx.js').then((m) => m.eat('crunch')); else sfx[k](); } });
  });
}
function lookSheet() {
  const s = S.settings();
  sheet(t('look.title'), '<div class="row"><span>' + esc(t('look.bg')) + '</span><div class="chips">' + ['paper', 'night', 'matcha'].map((k) => '<button class="chip" data-lk="bg" data-v="' + k + '" aria-pressed="' + (s.bg === k) + '">' + esc(t('look.' + k)) + '</button>').join('') + '</div></div><div class="row"><span>' + esc(t('look.font')) + '</span><div class="chips">' + ['round', 'serif', 'sans'].map((k) => '<button class="chip" data-lk="font" data-v="' + k + '" aria-pressed="' + (s.font === k || (k === 'round' && !['serif', 'sans'].includes(s.font))) + '">' + esc(t('look.' + k)) + '</button>').join('') + '</div></div><div class="row"><span>' + esc(t('look.density')) + '</span><div class="chips">' + ['cozy', 'dense'].map((k) => '<button class="chip" data-lk="density" data-v="' + k + '" aria-pressed="' + (s.density === k) + '">' + esc(t('look.' + k)) + '</button>').join('') + '</div></div><div class="row"><span>' + esc(t('look.glass')) + '</span><input type="range" min="40" max="100" value="' + Math.round(s.glass * 100) + '" data-gl="1" aria-label="' + esc(t('look.glass')) + '"></div>', (sh) => {
    sh.addEventListener('click', (e) => { const b = e.target.closest('[data-lk]'); if (!b) return; S.setSettings({ [b.getAttribute('data-lk')]: b.getAttribute('data-v') }); $$('[data-lk="' + b.getAttribute('data-lk') + '"]', sh).forEach((q) => q.setAttribute('aria-pressed', String(q === b))); look(); });
    sh.addEventListener('input', (e) => { if (e.target.getAttribute('data-gl')) { S.setSettings({ glass: +e.target.value / 100 }); look(); } });
  });
}
function limitSheet() {
  const s = S.settings();
  sheet(t('lim.title'), '<p class="hint">' + esc(t('lim.hint')) + '</p><div class="chips">' + [0, 300, 600, 800, 1200, 2000].map((v) => '<button class="chip" data-lim="' + v + '" aria-pressed="' + (s.limit === v) + '">' + esc(v ? coinTxt(v) : t('lim.none')) + '</button>').join('') + '</div><p class="sub" style="margin-top:12px">' + esc(t('lim.spent', { n: coinTxt(S.spentToday()) })) + '</p>', (sh) => sh.addEventListener('click', (e) => { const b = e.target.closest('[data-lim]'); if (!b) return; S.setSettings({ limit: +b.getAttribute('data-lim') }); close(); show(); toast(t('lim.ok')); }));
}

// ---------------------------------------------------------------- 事件
view.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; unlock();
  const a = b.getAttribute('data-a'), id = b.getAttribute('data-id'), r = stack[stack.length - 1];
  switch (a) {
    case 'back': back(); break;
    case 'home': if (WOS) WOS.home(); break;
    case 'explore': go({ p: 'explore', focus: 1 }); break;
    case 'cat': go({ p: 'cat', id }); break;
    case 'event': go({ p: 'event', id }); break;
    case 'rest': go({ p: 'rest', id }); break;
    case 'item': go({ p: 'item', id }); break;
    case 'track': go({ p: 'track', id }); break;
    case 'table': go({ p: 'table' }); break;
    case 'archive': go({ p: 'archive' }); break;
    case 'lab': go({ p: 'lab' }); break;
    case 'chars': go({ p: 'chars' }); break;
    case 'addrs': go({ p: 'addrs' }); break;
    case 'designer': go({ p: 'designer' }); break;
    case 'clearq': S.clearSearches(); show(); break;
    case 'favr': { const on2 = S.toggleFav('rest', id); b.setAttribute('aria-pressed', String(on2)); toast(on2 ? t('fav.rest.on') : t('fav.off')); break; }
    case 'favi': { const on2 = S.toggleFav('items', id); b.setAttribute('aria-pressed', String(on2)); b.style.color = on2 ? '#E5484D' : 'inherit'; toast(on2 ? t('fav.item.on') : t('fav.off')); break; }
    case 'one': case 'multi': {
      const it = D.ITEM[r.id], g = D.optsOf(it).find((q) => q.k === b.getAttribute('data-k')), v = b.getAttribute('data-v');
      if (a === 'one') r.sel[g.k] = v; else { const L = (r.sel[g.k] || []).slice(), i = L.indexOf(v); if (i >= 0) L.splice(i, 1); else { if (g.max && L.length >= g.max) { toast(t('opt.maxsel', { n: g.max })); return; } L.push(v); } r.sel[g.k] = L; }
      itemRefresh(r); sfx.tap(); break;
    }
    case 'num': { const it = D.ITEM[r.id], g = D.optsOf(it).find((q) => q.k === b.getAttribute('data-k')); r.sel[g.k] = Math.max(g.min || 0, Math.min(g.max || 9, (r.sel[g.k] || 0) + +b.getAttribute('data-d'))); itemRefresh(r); sfx.tap(); break; }
    case 'qty': r.qty = Math.max(1, Math.min(20, (r.qty || 1) + +b.getAttribute('data-d'))); itemRefresh(r); break;
    case 'addcart': {
      $$('input[data-k]', view).forEach((i) => { r.sel[i.getAttribute('data-k')] = i.value.trim(); });
      const nt = $('[data-note]', view), nv = nt ? nt.value.trim().slice(0, 40) : ''; if (nv) r.sel._note = nv; else delete r.sel._note;
      const from = ($('#viewer', view) || b).getBoundingClientRect();
      const res = S.addToCart(r.id, r.sel, r.qty);
      if (res.ok) { sfx.coin(); toast(t('added')); back(); fly(from); }
      else if (res.conflict) sheet(t('sw.title'), '<p>' + esc(t('sw.body', { r: D.REST[res.conflict].s })) + '</p><div class="acts"><button class="btn primary" data-x2="1">' + esc(t('sw.yes')) + '</button><button class="btn" data-x="1">' + esc(t('sw.no')) + '</button></div>', (sh) => sh.querySelector('[data-x2]').addEventListener('click', () => { S.addToCart(r.id, r.sel, r.qty, true); close(); toast(t('sw.done')); back(); }));
      else { sfx.err(); toast(res.err); }
      break;
    }
    case 'shareitem': { const cs = await S.chars(); pickChar(cs, t('share.who'), async (c) => { try { await S.share(c, { id: r.id, sel: r.sel }); close(); toast(t('share.ok', { n: c.n })); } catch (er) { toast(t('msg.fail', { e: er.message })); } }); break; }
    case 'cart': go({ p: 'cart' }); break;
    case 'lq': { const c = S.cart(), l = c.lines.find((q) => q.lid === b.getAttribute('data-l')); if (l) S.setQty(l.lid, l.qty + +b.getAttribute('data-d')); r.scroll = view.scrollTop; show(); break; }
    case 'clearcart': S.clearCart(); show(); break;
    case 'checkout': go({ p: 'checkout' }); break;
    case 'ck': { const k = b.getAttribute('data-k'), v = b.getAttribute('data-v'); r[k] = k === 'utensils' ? v === '1' : v; r.scroll = view.scrollTop; show(); break; }
    case 'pay': {
      $$('input[data-k]', view).forEach((i) => { r[i.getAttribute('data-k')] = i.value; });
      b.disabled = true; const ad = S.addrs().find((q) => q.id === r.addr) || S.curAddr();
      const res = S.placeOrder({ id: r.draft, addr: ad, mode: r.mode, at: r.mode === 'sched' ? r.at : 0, pack: r.pack || '', note: r.note || '', utensils: r.utensils, coupon: r.coupon || '' });
      if (!res.ok) { b.disabled = false; sfx.err(); sheet(t('pay.fail'), '<p>' + esc(res.err) + '</p><p class="fine">' + esc(t('pay.fail.fine')) + '</p>'); break; }
      sfx.coin(); toast(t('pay.ok', { n: coinTxt(res.order.total) })); tab = 'orders'; stack = [{ p: 'orders' }, { p: 'track', id: res.order.id }]; show(); break;
    }
    case 'cancel': { const o = S.order(id), ct = S.cancelTerms(o); sheet(t('cxl.title'), '<p>' + esc(ct.txt) + (ct.ratio ? esc(t('cxl.refund', { n: coinTxt(Math.round(o.total * ct.ratio)) })) : '') + '</p><div class="acts"><button class="btn primary" data-c2="1">' + esc(t('cxl.yes')) + '</button><button class="btn" data-x="1">' + esc(t('cxl.no')) + '</button></div>', (sh) => sh.querySelector('[data-c2]').addEventListener('click', () => { const res = S.cancelOrder(id); close(); toast(res.ok ? t('cxl.done') + (res.order.cancel.amt ? t('cxl.done.amt', { n: res.order.cancel.amt }) : '') : res.err); show(); })); break; }
    case 'open': { const L = S.receive(id); $$('.bell', root).forEach((x) => x.remove()); if (!L.length) { toast(t('open.notyet')); break; } sfx.rustle(); tab = 'orders'; stack = [{ p: 'orders' }, { p: 'table' }, { p: 'eat', id: L[0] }]; show(); break; }
    case 'reorder': { const o = S.order(id); if (!o) break; let n = 0; o.lines.forEach((l, i) => { const res = S.addToCart(l.id, l.sel, l.qty, i === 0); if (res.ok) n++; }); toast(n ? t('reorder.ok') : t('reorder.none')); if (n) go({ p: 'cart' }); break; }
    case 'eat': go({ p: 'eat', id }); break;
    case 'move': { const x = S.inst(id); S.moveInst(id, x.place === 'fridge' ? 'table' : 'fridge'); sfx.tap(); show(); break; }
    case 'gift': giftFlow(id); break;
    case 'toss': { const x = S.inst(id), it = S.itemOf(x); sheet(t('toss.title'), '<p>' + esc(t('toss.body', { n: it.n })) + (x.pct > 0.5 ? esc(t('toss.arc')) : '') + '</p><div class="acts"><button class="btn primary" data-t2="1">' + esc(t('table.toss')) + '</button><button class="btn" data-x="1">' + esc(t('toss.keep')) + '</button></div>', (sh) => sh.querySelector('[data-t2]').addEventListener('click', () => { S.dropInst(id); close(); show(); })); break; }
    case 'zen': { $('#eat', view).classList.add('zen'); const z = document.createElement('button'); z.className = 'btn sm zenx'; z.textContent = t('eat.showbtn'); z.onclick = () => { $('#eat', view).classList.remove('zen'); z.remove(); }; $('#eat', view).appendChild(z); break; }
    case 'stir': if (view._eat) view._eat.stir(); break;
    case 'next': if (view._eat) view._eat.next(); break;
    case 'resetv': if (view._eat) view._eat.reset(); break;
    case 'snap': if (view._eat) { const x = S.inst(r.id), bl = await view._eat.photo(); if (!bl || !x) break; const key = 'P' + Date.now().toString(36); const { IDB } = await import('./eats-3d.js'); await IDB.put('photos', key, bl); if (!S.archive()[x.id]) S.noteEaten(x.id, x.sel, x.custom ? { n: x.custom.n, m: x.custom.m } : null); S.addPhoto(x.id, key); toast(t('snap.ok')); } break;
    case 'fridge': { const x = S.inst(r.id); if (x && x.place !== 'fridge') S.moveInst(r.id, 'fridge'); back(); toast(t('fridge.ok')); break; }
    case 'arc': { const A = S.archive(), x = A[id], it = D.ITEM[id] || (x.custom ? { n: x.custom.n } : { n: id }); sheet(it.n, '<p class="sub">' + esc(t('arc.sheet', { d: new Date(x.first).toLocaleString(locale()), n: x.n })) + '</p>' + (x.note ? '<p>「' + esc(x.note) + '」</p>' : '') + '<div class="starsel" role="group" aria-label="' + esc(t('rate')) + '">' + [1, 2, 3, 4, 5].map((n) => '<button data-s="' + n + '" aria-pressed="' + (n <= x.stars) + '" aria-label="' + esc(t('stars.n', { n })) + '">★</button>').join('') + '</div>' + (D.ITEM[id] ? '<div class="acts"><button class="btn primary" data-again="1">' + esc(t('reorder')) + '</button></div>' : ''), (sh) => sh.addEventListener('click', (ev) => { const s2 = ev.target.closest('[data-s]'); if (s2) { S.rate(id, +s2.getAttribute('data-s')); $$('[data-s]', sh).forEach((q) => q.setAttribute('aria-pressed', String(+q.getAttribute('data-s') <= +s2.getAttribute('data-s')))); } if (ev.target.closest('[data-again]')) { close(); go({ p: 'item', id }); } })); break; }
    case 'gifts': { const L = S.giftLog(); sheet(t('gifts.title'), L.length ? '<div class="list" style="margin:0">' + L.map((g) => '<div class="li"><span class="lt"><b>' + esc(g.toN) + '</b><small>' + esc((D.ITEM[g.id] || { n: t('gifts.custom') }).n) + ' · ' + when(g.at) + (g.msg ? ' · 「' + esc(g.msg) + '」' : '') + '</small></span></div>').join('') + '</div>' : '<p class="hint">' + esc(t('gifts.none')) + '</p>'); break; }
    case 'sound': soundSheet(); break;
    case 'lookset': lookSheet(); break;
    case 'limit': limitSheet(); break;
    case 'addr': go({ p: 'addrs' }); break;
    case 'addruse': S.setSettings({ addr: id }); show(); toast(t('addr.set')); break;
    case 'addredit': addrForm(id); break;
    case 'pk': { r.d[b.getAttribute('data-k')] = b.getAttribute('data-v'); r.scroll = view.scrollTop; show(); break; }
    case 'pksave': { $$('[data-pk]', view).forEach((i) => { r.d[i.getAttribute('data-pk')] = i.value; }); const v = S.saveDesign(r.d); r.d = Object.assign({}, v); toast(t('pk.saved', { n: v.n })); show(); break; }
    case 'pkedit': { const x = S.designs().find((q) => q.id === id); if (x) { r.d = Object.assign({}, x); show(); } break; }
    case 'pkdel': S.delDesign(id); show(); break;
    case 'ai': go({ p: 'ai' }); break;
    case 'favs': go({ p: 'favs' }); break;
    case 'real': go({ p: 'real' }); break;
    case 'mode': { const v = b.getAttribute('data-v'); if (v === 'real' && r.p !== 'real') go({ p: 'real' }); else if (v === 'virtual' && r.p === 'real') { if (stack.length > 1) back(); else tabGo('home'); } break; }
    case 'realreg': setRegion(id); r.reg = id; r.scroll = view.scrollTop; show(); break;
    case 'realgo': { const u = b.getAttribute('data-u'), nm = b.getAttribute('data-n'); sheet(t('real.title'), '<p>' + esc(t('real.leave', { n: nm })) + '</p><p class="fine">' + esc(t('real.rules')) + '</p><div class="acts"><button class="btn primary" data-go2="1">' + esc(t('real.open')) + '</button><button class="btn" data-x="1">' + esc(t('cancel')) + '</button></div>', (sh) => sh.querySelector('[data-go2]').addEventListener('click', () => { close(); try { window.open(u, '_blank', 'noopener,noreferrer'); } catch (er) { location.href = u; } })); break; }
    case 'diet': dietSheet(); break;
    case 'aiq': aiAsk(r, b.getAttribute('data-q'), b.getAttribute('data-lb')); break;
    case 'aiadd': quickAdd(id); break;
    case 'aiact': { const m = r.log && r.log[+b.getAttribute('data-m')], x = m && m.act && m.act[+b.getAttribute('data-k')]; if (x) aiAct(r, x); break; }
    case 'bdaycake': { const nm = b.getAttribute('data-n'), it = D.ITEM['mm-shortcake']; go({ p: 'item', id: it.id, sel: Object.assign(D.defaults(it), { cand: 3, plaque: (nm + '生日快樂').slice(0, 10) }) }); break; }
  }
});
view.addEventListener('click', (e) => { const q = e.target.closest('[data-q]'); if (q) { stack[stack.length - 1].q = q.getAttribute('data-q'); show(); } });
tabsEl.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (!b) return; unlock(); sfx.tap(); tabGo(b.getAttribute('data-tab')); });
root.addEventListener('click', (e) => { const b = e.target.closest('.cartbar [data-a="cart"], .bell [data-a="open"]'); if (!b) return; if (b.getAttribute('data-a') === 'cart') go({ p: 'cart' }); else { const L = S.receive(b.getAttribute('data-id')); $$('.bell', root).forEach((x) => x.remove()); if (L.length) { tab = 'orders'; stack = [{ p: 'orders' }, { p: 'table' }, { p: 'eat', id: L[0] }]; show(); } } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if ($('.scrim', root)) close(); else if (stack.length > 1) back(); } });

// 加入購物車：一顆小圓飛到購物車（分頁或購物車列）
function fly(from) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  requestAnimationFrame(() => {
    const tg = $('.cartbar .n', root) || $('[data-tab="cart"]', tabsEl); if (!tg || !from) return;
    const rb = root.getBoundingClientRect(), s0 = rb.width / root.offsetWidth || 1, to = tg.getBoundingClientRect();
    const x0 = (from.left + from.width / 2 - rb.left) / s0, y0 = (from.top + from.height / 2 - rb.top) / s0, x1 = (to.left + to.width / 2 - rb.left) / s0, y1 = (to.top + to.height / 2 - rb.top) / s0;
    const d = document.createElement('span'); d.className = 'fly'; d.style.left = x0 + 'px'; d.style.top = y0 + 'px'; root.appendChild(d);
    const an = d.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: 'translate(calc(-50% + ' + (x1 - x0) * 0.5 + 'px), calc(-50% + ' + ((y1 - y0) * 0.5 - 120) + 'px)) scale(.8)', opacity: 1, offset: 0.5 }, { transform: 'translate(calc(-50% + ' + (x1 - x0) + 'px), calc(-50% + ' + (y1 - y0) + 'px)) scale(.35)', opacity: 0.4 }], { duration: 620, easing: 'cubic-bezier(.3,.7,.4,1)' });
    an.onfinish = () => { d.remove(); tg.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 260 }); };
  });
}
// 吃飯提醒（AI 助手設的）：時間到了在畫面上方跳出
function remindCheck() {
  const due = AI.dueReminders(); if (!due.length) return;
  sfx.bell(); $$('.bell', root).forEach((x) => x.remove());
  const el = document.createElement('div'); el.className = 'bell'; el.setAttribute('role', 'alert');
  el.innerHTML = '<span class="bi" aria-hidden="true">' + ico('spark') + '</span><span class="grow"><b>' + esc(t('brand')) + '</b><br><span class="sub"></span></span><button class="btn sm primary" data-rm="1"></button>';
  el.querySelector('.sub').textContent = due[0].txt; el.querySelector('[data-rm]').textContent = t('hero.btn');
  el.querySelector('[data-rm]').addEventListener('click', () => { el.remove(); go({ p: 'ai' }); });
  root.appendChild(el); setTimeout(() => el.remove(), 12000);
  try { if (document.hidden && window.Notification && Notification.permission === 'granted') new Notification('WARMTH EATS 暖食', { body: due[0].txt }); } catch (e) { /* 略過 */ }
}
document.addEventListener('warmth:lang', () => show());
window.addEventListener('storage', (e) => { if (e.key === 'warmth.lang') show(); });

// 每秒：門鈴、即時畫面
setInterval(() => { remindCheck(); const L = S.ringable(); if (L.length && S.settings().notify) ring(L[0]); if (live) try { live(); } catch (e) { /* 略過 */ } if (!tabsEl.hidden) drawTabs(); }, 1000);
S.on((w) => { const p = stack[stack.length - 1].p; if (w === 'sync' && ['home', 'orders', 'table', 'favs', 'me', 'archive'].includes(p) && !$('.scrim', root)) show(); if (w === 'cart') cartBar(curCart); });
// 從外面帶參數進來（門鈴通知、主畫面）：Eats.html#open=訂單ID、#track=、#lab
(function boot() { const h = location.hash.slice(1), m = /^(open|track|lab|table)(?:=(.+))?$/.exec(h); look(); if (m) { if (m[1] === 'lab') stack = [{ p: 'me' }, { p: 'lab' }]; else if (m[1] === 'table') stack = [{ p: 'orders' }, { p: 'table' }]; else if (m[1] === 'track') stack = [{ p: 'orders' }, { p: 'track', id: m[2] }]; else if (m[1] === 'open') { const L = S.receive(m[2]); stack = L.length ? [{ p: 'orders' }, { p: 'table' }, { p: 'eat', id: L[0] }] : [{ p: 'orders' }, { p: 'track', id: m[2] }]; } tab = stack[0].p; } show(); try { if (WOS && WOS.live && window.parent.WarmthOS && window.parent.WarmthOS.screenReady) window.parent.WarmthOS.screenReady('Eats', document.title, window); } catch (e) { /* 略過 */ } })();
