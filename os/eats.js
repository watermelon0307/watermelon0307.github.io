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

const WOS = window.WOS || null;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const root = $('#eats'), view = $('#view'), tabsEl = $('#tabs');
const P = { back: 'M15 5l-7 7 7 7', home: 'M4 11l8-7 8 7v8.5a1 1 0 0 1-1 1h-4.5V15h-5v5.5H5a1 1 0 0 1-1-1z', search: 'M11 4.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM20 20l-4.2-4.2', compass: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM15.5 8.5l-2 5-5 2 2-5z', bag: 'M5 8h14l-1 12H6zM9 8V6.5a3 3 0 0 1 6 0V8', heart: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z', user: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20.5a7.5 7.5 0 0 1 15 0', close: 'M6 6l12 12M18 6L6 18', cart: 'M3.5 4.5h2.2l2 11h10.3l1.8-8H7', star: 'M12 3.5l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.8l6-.7z', gift: 'M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-1.5-3-5-3.2-5-1s3 1 5 1c2 0 5 1.2 5-1s-3.5-2-5 1', share: 'M12 15V4M8 8l4-4 4 4M5 13v6.5h14V13', cam: 'M4 8h3l1.5-2.5h7L17 8h3v11H4zM12 10.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z', view: 'M3 12s3.5-6.5 9-6.5S21 12 21 12s-3.5 6.5-9 6.5S3 12 3 12zM12 9.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z', lab: 'M9 3.5h6M10 3.5v6L5 18.5A1.5 1.5 0 0 0 6.3 20.5h11.4a1.5 1.5 0 0 0 1.3-2L14 9.5v-6M7.5 14.5h9', book: 'M5 4.5h11a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3zM5 16.5a3 3 0 0 1 3-3h11' };
const ico = (k) => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="' + P[k] + '"/></svg>';
const coinTxt = (n) => Number(n || 0).toLocaleString('en-US');
const price = (n) => '<span class="price">' + coinTxt(n) + '<small>虹幣</small></span>';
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
  try { out = fn(r) || {}; } catch (e) { console.error(e); out = { h: '<div class="empty"><b>這個畫面出了點問題</b>' + esc(e.message) + '</div>' }; }
  full = !!out.full; look();
  view.innerHTML = out.h || ''; view.scrollTop = r.scroll || 0;
  tabsEl.hidden = !!out.full || stack.length > 1;
  drawTabs(true); hydrate(); curCart = !!out.cart; cartBar(curCart);
  if (out.after) out.after(); if (out.live) live = out.live;
}
function head(title, right = '') { return '<div class="top"><button class="back" data-a="back" aria-label="返回">' + ico('back') + '</button><h1 class="disp">' + esc(title) + '</h1>' + right + '</div>'; }
let tabSig = '';
function drawTabs(force) {
  const n = S.active().length, t = S.inv().length, sig = tab + n + ':' + t; if (!force && sig === tabSig) return; tabSig = sig;
  tabsEl.innerHTML = [['home', '首頁', 'home'], ['explore', '探索', 'compass'], ['orders', '訂單', 'bag'], ['favs', '收藏', 'heart'], ['me', '我的', 'user']].map(([k, n2, ic]) => '<button data-tab="' + k + '" aria-current="' + (tab === k ? 'page' : 'false') + '">' + ico(ic) + n2 + (k === 'orders' && (n || t) ? '<span class="dot">' + (n || t) + '</span>' : '') + '</button>').join('');
}
function cartBar(show2) {
  const old = $('.cartbar', root); if (old) old.remove();
  const c = S.cart(); if (!show2 || !c.lines.length) return;
  const r = D.REST[c.r], el = document.createElement('div'); el.className = 'cartbar';
  el.innerHTML = '<span class="n">' + S.cartCount(c) + '</span><span class="grow"><b>' + esc(r ? r.s : '') + '</b><br><span class="price" style="font-size:13px">' + coinTxt(S.cartTotal(c)) + ' 虹幣</span></span><button class="btn" data-a="cart">看購物車</button>';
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
  close(); const sc = document.createElement('div'); sc.className = 'scrim'; sc.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="sh"><h3 class="disp">' + esc(title) + '</h3><button class="ic" data-x="1" aria-label="關閉">' + ico('close') + '</button></div><div class="sb">' + html + '</div></div>';
  sc.addEventListener('click', (e) => { if (e.target === sc || e.target.closest('[data-x]')) close(); });
  root.appendChild(sc); const sh = $('.sheet', sc); if (bind) bind(sh); const f = $('button, input, textarea, select', $('.sb', sc)); if (f) f.focus({ preventScroll: true }); return sh;
}
function close() { $$('.scrim', root).forEach((x) => x.remove()); }
function ring(o) {
  S.markRang(o.id); sfx.bell(); const r = D.REST[o.r], c = D.COURIERS.find((q) => q.id === o.courier) || D.COURIERS[0];
  $$('.bell', root).forEach((x) => x.remove());
  const el = document.createElement('div'); el.className = 'bell'; el.setAttribute('role', 'alert');
  el.innerHTML = '<span class="bi" aria-hidden="true">🔔</span><span class="grow"><b>叮咚！外賣送到了</b><br><span class="sub">' + esc(c.n) + '把' + esc(r.s) + '的餐點放在門口</span></span><button class="btn sm primary" data-a="open" data-id="' + o.id + '">去開門</button>';
  el.querySelector('.bi').textContent = '鈴'; root.appendChild(el); setTimeout(() => el.remove(), 9000);
}

// ---------------------------------------------------------------- 首頁
const PG = {};
PG.home = () => {
  const ad = S.curAddr(), dn = D.DIST[ad.d] || D.DIST.center, ev = D.EVENTS.find((e) => D.eventOn(e)), soon = D.EVENTS.find((e) => !D.eventOn(e) && D.eventSoon(e)), act = S.active(), table = S.inv();
  const rs = D.R.slice().sort((a, b) => (D.isOpen(b) - D.isOpen(a)) || (S.distOf(a.id) - S.distOf(b.id)));
  let h = '<div class="pg"><div class="top"><button class="back" data-a="home" aria-label="回主畫面">' + ico('back') + '</button><button class="addr" data-a="addr"><small>送到這裡</small><b>' + esc(dn.n + ' · ' + ad.line) + '</b></button><span class="coin" aria-label="虹幣餘額 ' + S.coins() + '"><i></i>' + coinTxt(S.coins()) + '</span></div>';
  h += '<p class="virt">新霓市的虛擬外賣：餐點與配送都是虛擬的，用虹幣付款。</p>';
  h += '<button class="search" data-a="explore">' + ico('search') + '<span>想吃什麼？拉麵、珍奶、草莓蛋糕…</span></button>';
  if (ev) { const it = D.ITEM[ev.hero]; h += '<button class="event" data-a="event" data-id="' + ev.id + '" style="background:' + ev.c1 + ';color:' + ev.ink + '"><span class="ev-t"><span class="sub" style="color:' + ev.ink + ';opacity:.75">期間限定</span><h2 class="disp">' + esc(ev.n) + '</h2><span style="font-size:12.5px">' + esc(ev.sub) + '</span><span class="ev-cta" style="background:' + ev.c2 + ';color:#fff">看活動菜單</span></span>' + '<img data-t="' + it.id + '" alt="' + esc(it.n) + '"></button>'; }
  if (soon) h += '<p class="soon">' + esc(soon.n) + '：' + soon.from[0] + '/' + soon.from[1] + ' 開始（還有 ' + D.eventSoon(soon) + ' 天）· ' + esc(soon.sub) + '</p>';
  h += '<div id="bday"></div>';
  if (act.length) { h += '<div class="sec"><h3 class="disp">正在路上</h3></div>'; act.slice(0, 3).forEach((o) => { h += rcptMini(o); }); }
  if (table.length) h += '<div class="list"><button data-a="table"><span class="lt"><b>餐桌上有 ' + table.length + ' 份餐點</b><small>' + esc(table.slice(0, 3).map((x) => (S.itemOf(x) || {}).n).join('、')) + '</small></span>' + ico('back').replace('M15 5l-7 7 7 7', 'M9 5l7 7-7 7') + '</button></div>';
  h += '<div class="sec"><h3 class="disp">分類</h3><button data-a="explore">全部 14 類</button></div><div class="cats">' + D.CATS.slice(0, 8).map((c) => catBtn(c)).join('') + '</div>';
  h += '<div id="recs"></div>';
  h += '<div class="sec"><h3 class="disp">附近的店</h3><span class="sub">9 家開放中 · 共規劃 ' + D.PLAN.restaurants + ' 家</span></div><div class="rlist">' + rs.map(restCard).join('') + '</div></div>';
  return { h, cart: true, after() { S.chars().then((cs) => { recs(cs); bdays(cs); }).catch(() => {}); }, live() { if (S.active().length !== act.length) show(); } };
};
function catBtn(c) { const n = D.R.filter((r) => r.cat.includes(c.id)).length; return '<button class="cat' + (n ? '' : ' off') + '" data-a="cat" data-id="' + c.id + '"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + c.d + '"/></svg></span>' + esc(c.n) + (n ? '' : '<small>製作中</small>') + '</button>'; }
function restCard(r) {
  const op = D.isOpen(r), sig = D.ITEMS.filter((i) => i.r === r.id && i.sig).slice(0, 2), sec = S.travelSec(r.id);
  return '<button class="rc" data-a="rest" data-id="' + r.id + '"><span class="logo">' + r.logo + '</span><span class="rt"><b>' + esc(r.n) + '</b><span class="sub">' + esc(D.DIST[r.dist].n) + ' · ' + (op ? S.etaText(sec) + '送達' : '<span class="closed">休息中</span> · 可預約') + '</span><span class="sub">' + esc(D.hoursText(r)) + '</span></span><span class="pl">' + sig.map((i) => '<img data-t="' + i.id + '" alt="' + esc(i.n) + '">').join('') + '</span></button>';
}
function rcptMini(o) {
  const r = D.REST[o.r], s = S.status(o), left = Math.max(0, Math.round(((o.tl.delivered || 0) - Date.now()) / 1000));
  return '<button class="rcpt" style="display:block;width:calc(100% - 32px);text-align:left" data-a="track" data-id="' + o.id + '"><h4><span>' + esc(r.s) + '</span><span class="stamp ' + stampCls(s) + '" data-live="st:' + o.id + '">' + esc(S.LABEL[s]) + '</span></h4><span class="sub" data-live="eta:' + o.id + '">' + (s === 'delivered' ? '已經在門口了' : left ? '預計 ' + clock(o.tl.delivered) + ' 送達' : '') + '</span></button>';
}
const stampCls = (s) => (['delivered', 'completed'].includes(s) ? 'ok' : ['cancelled', 'failed', 'refunded', 'refund_pending'].includes(s) ? 'x' : 'go');
function recs(cs) {
  const box = $('#recs', view); if (!box || !cs.length) return; let cur = cs[0];
  const draw = () => { const L = S.recFor(cur, 8); box.innerHTML = '<div class="sec"><h3 class="disp">TA 會喜歡的</h3><span class="sub">依你設定的角色喜好</span></div><div class="chips" style="padding:0 16px 10px">' + cs.slice(0, 6).map((c) => '<button class="chip" data-rc="' + esc(c.id) + '" aria-pressed="' + (c.id === cur.id) + '">' + esc(c.n) + '</button>').join('') + '</div>' + (L.length ? '<div class="hrow">' + L.map(dishCard).join('') + '</div>' : '<p class="hint" style="padding:0 16px">還不知道 ' + esc(cur.n) + ' 喜歡什麼，可以在「我的 → 角色喜好」設定。</p>'); hydrate(); };
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-rc]'); if (!b) return; cur = cs.find((c) => c.id === b.getAttribute('data-rc')) || cur; draw(); });
  draw();
}
function bdays(cs) { const L = S.birthdays(cs), box = $('#bday', view); if (!box || !L.length) return; box.innerHTML = '<div class="soon" style="background:#FFE9EF">今天是 ' + esc(L.map((c) => c.n).join('、')) + ' 的生日。<button class="btn sm" data-a="bdaycake" data-n="' + esc(L[0].n) + '" style="margin-left:6px">訂生日蛋糕</button></div>'; }
const dishCard = (it) => '<button class="dc" data-a="item" data-id="' + it.id + '">' + plate(it.id, 138) + '<b>' + esc(it.n) + '</b><span class="sub">' + esc(D.REST[it.r].s) + '</span>' + price(it.p) + '</button>';

// ---------------------------------------------------------------- 探索、分類、活動
PG.explore = (r) => {
  const q = (r.q || '').trim(), qq = q.toLowerCase();
  const items = q ? D.ITEMS.filter((i) => D.available(i) && (i.n.includes(q) || i.d.includes(q) || (i.tg || []).some((t) => t.includes(q)) || D.REST[i.r].n.toLowerCase().includes(qq))) : [];
  const rests = q ? D.R.filter((x) => x.n.toLowerCase().includes(qq) || x.desc.includes(q)) : [];
  let h = '<div class="pg">' + (stack.length > 1 ? head('探索') : '<div class="top"><h1 class="disp">探索</h1></div>');
  h += '<label class="search"><span class="sr" hidden>搜尋</span>' + ico('search') + '<input id="q" type="search" value="' + esc(q) + '" placeholder="料理、店名或口味（例如：草莓、辣）" enterkeyhint="search" aria-label="搜尋料理或店家"></label>';
  if (q) {
    h += rests.length ? '<div class="rlist">' + rests.map(restCard).join('') + '</div>' : '';
    h += items.length ? '<div class="menu">' + items.map(menuRow).join('') + '</div>' : (rests.length ? '' : '<div class="empty"><b>找不到「' + esc(q) + '」</b>試試別的字，或從下面的分類找。</div>');
  } else {
    const ss = S.searches(); if (ss.length) h += '<div class="sec"><h3 class="disp">最近搜尋</h3><button data-a="clearq">清除</button></div><div class="chips" style="padding:0 16px 14px">' + ss.map((x) => '<button class="chip" data-q="' + esc(x) + '">' + esc(x) + '</button>').join('') + '</div>';
    const rc = S.recent(); if (rc.length) h += '<div class="sec"><h3 class="disp">最近點過</h3></div><div class="hrow">' + rc.slice(0, 10).map((id) => dishCard(D.ITEM[id])).join('') + '</div>';
  }
  h += '<div class="sec"><h3 class="disp">全部分類</h3><span class="sub">開放 ' + D.R.length + ' 家 · ' + D.ITEMS.length + ' 道</span></div><div class="cats">' + D.CATS.map(catBtn).join('') + '</div>';
  h += '<p class="fine" style="padding:0 16px">完整資料庫規劃 ' + D.PLAN.restaurants + ' 家餐廳、' + D.PLAN.items.toLocaleString('en-US') + ' 道料理，其餘餐廳與標「製作中」的分類還在製作中，會分批開放。</p></div>';
  return { h, cart: true, after() { const inp = $('#q', view); if (!inp) return; if (r.focus) { inp.focus(); r.focus = 0; } inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { S.addSearch(inp.value); r.q = inp.value; show(); } }); let t = 0; inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { r.q = inp.value; const pos = inp.selectionStart; show(); const n = $('#q', view); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* 略過 */ } } }, 380); }); } };
};
const menuRow = (it) => '<button class="mi" data-a="item" data-id="' + it.id + '">' + plate(it.id, 92) + '<span class="mt"><b>' + esc(it.n) + (it.sig ? ' <span class="sig">招牌</span>' : '') + '</b><p>' + esc(it.d) + '</p><span class="sub">' + esc(D.REST[it.r].s) + '</span>' + price(it.p) + '</span><span class="add" aria-hidden="true">＋</span></button>';
PG.cat = (r) => { const c = D.CATS.find((x) => x.id === r.id) || D.CATS[0], rs = D.R.filter((x) => x.cat.includes(c.id)); return { h: '<div class="pg">' + head(c.n) + (rs.length ? '<div class="rlist">' + rs.map(restCard).join('') + '</div>' : '<div class="empty"><b>「' + esc(c.n) + '」還在製作中</b>這個分類的餐廳會在之後的版本開放。</div>') + '</div>', cart: true }; };
PG.event = (r) => {
  const ev = D.EVENTS.find((e) => e.id === r.id) || D.EVENTS[0], on2 = D.eventOn(ev), items = D.ITEMS.filter((i) => (i.s || []).includes(ev.id));
  return { h: '<div class="pg">' + head(ev.n) + '<div class="hero" style="--hbg:' + ev.c1 + ';--hink:' + ev.ink + '"><h2 class="disp">' + esc(ev.n) + '</h2><p>' + esc(ev.sub) + '</p><div class="meta"><span>' + ev.from[0] + '/' + ev.from[1] + ' – ' + ev.to[0] + '/' + ev.to[1] + '</span><span>' + (on2 ? '進行中' : '還沒開始') + '</span></div></div><div class="menu">' + items.map(menuRow).join('') + '</div></div>', cart: true };
};

// ---------------------------------------------------------------- 店家
PG.rest = (r) => {
  const R = D.REST[r.id]; if (!R) return { h: head('找不到店家') };
  const items = D.ITEMS.filter((i) => i.r === R.id), sig = items.filter((i) => i.sig && D.available(i)), all = items.filter((i) => D.available(i)), soon = items.filter((i) => !D.available(i)), op = D.isOpen(R), fav = S.isFav('rest', R.id);
  let h = '<div class="pg" style="--acc:' + (R.c2 === '#FFFFFF' ? R.c1 : R.c2) + '"><div class="top" style="background:' + R.c1 + ';color:' + (R.c1 === '#F2B705' || R.c1 === '#F2A6C2' || R.c1 === '#E2A55A' ? '#2B2420' : '#fff') + '"><button class="back" data-a="back" aria-label="返回">' + ico('back') + '</button><h1 class="disp"></h1><button class="fav" data-a="favr" data-id="' + R.id + '" aria-pressed="' + fav + '" aria-label="收藏這家店">' + ico('heart') + '</button></div>';
  const ink = (R.c1 === '#F2B705' || R.c1 === '#F2A6C2' || R.c1 === '#E2A55A') ? '#2B2420' : '#FFFFFF';
  h += '<div class="hero" style="--hbg:' + R.c1 + ';--hink:' + ink + ';margin-top:-1px"><div class="hl"><span class="logo">' + R.logo + '</span><div><h2 class="disp">' + esc(R.n) + '</h2><span style="opacity:.85;font-size:12.5px">' + esc(D.DIST[R.dist].n) + '</span></div></div><p>' + esc(R.desc) + '</p><div class="meta"><span>' + (op ? '營業中' : '休息中，可預約') + '</span><span>' + esc(D.hoursText(R)) + '</span><span>' + (op ? S.etaText(S.travelSec(R.id)) + '送達' : '預約送達') + '</span><span>外送免費</span></div><div class="staff"><b>' + esc(R.staff.n) + '</b><span>' + esc(R.staff.r) + '：「' + esc(R.staff.line) + '」</span></div></div>';
  if (sig.length) h += '<div class="sec"><h3 class="disp">招牌</h3></div><div class="hrow">' + sig.map(dishCard).join('') + '</div>';
  h += '<div class="sec"><h3 class="disp">菜單</h3><span class="sub">' + all.length + ' 道</span></div><div class="menu">' + all.map(menuRow).join('') + '</div>';
  if (soon.length) h += '<div class="sec"><h3 class="disp">季節限定</h3><span class="sub">活動期間開放</span></div><div class="menu" style="opacity:.6">' + soon.map((it) => '<div class="mi">' + plate(it.id, 92) + '<span class="mt"><b>' + esc(it.n) + '</b><p>' + esc(it.d) + '</p>' + price(it.p) + '</span></div>').join('') + '</div>';
  return { h: h + '</div>', cart: true };
};

// ---------------------------------------------------------------- 料理（3D 檢視、客製）
PG.item = (r) => {
  const it = D.ITEM[r.id]; if (!it) return { h: head('找不到料理') };
  const R = D.REST[it.r]; r.sel = r.sel || D.defaults(it); r.qty = r.qty || 1;
  const fav = S.isFav('items', it.id), can = D.available(it);
  let h = '<div class="pg">' + head(R.s, '<button class="ic" data-a="favi" data-id="' + it.id + '" aria-pressed="' + fav + '" aria-label="收藏這道" style="color:' + (fav ? '#E5484D' : 'inherit') + '">' + ico('heart') + '</button><button class="ic" data-a="shareitem" data-id="' + it.id + '" aria-label="分享給角色">' + ico('share') + '</button>');
  h += '<div class="viewer" id="viewer" aria-label="' + esc(it.n) + ' 的 3D 模型，可以拖曳旋轉"><span class="vh">拖曳旋轉 · 雙指縮放</span></div>';
  h += '<div class="ihead"><h2 class="disp">' + esc(it.n) + '</h2><span id="iprice">' + price(D.priceOf(it, r.sel)) + '</span><p>' + esc(it.d) + '</p>' + (it.tg || []).map((t) => '<span class="tag">' + esc(t) + '</span>').join('') + '</div>';
  h += '<div id="iopts">' + itemOpts(it, r) + '</div>';
  h += '<div class="cta"><span class="stepper"><button data-a="qty" data-d="-1" aria-label="少一份">−</button><b id="iqty">' + r.qty + '</b><button data-a="qty" data-d="1" aria-label="多一份">＋</button></span><button class="btn primary wide" id="iadd" data-a="addcart"' + (can ? '' : ' disabled') + '>' + (can ? '加入購物車 · ' + coinTxt(D.priceOf(it, r.sel) * r.qty) + ' 虹幣' : '活動期間才開賣') + '</button></div></div>';
  return { h, after() {
    viewer($('#viewer', view), () => ({ id: it.id, m: D.modelOf(it, r.sel) }));
    let t = 0; view.addEventListener('input', (e) => { const k = e.target.getAttribute && e.target.getAttribute('data-k'); if (!k || stack[stack.length - 1] !== r) return; r.sel[k] = e.target.value.trim(); clearTimeout(t); t = setTimeout(() => { if (vw) vw.rebuild(); }, 350); });
  } };
};
function itemOpts(it, r) {
  return D.optsOf(it).filter((g) => D.shown(g, r.sel)).map((g) => {
    const v = r.sel[g.k]; let h = '<div class="opt"><h4><span>' + esc(g.n) + '</span>' + (g.t === 'multi' && g.max ? '<span class="sub">最多 ' + g.max + ' 樣</span>' : '') + '</h4>';
    if (g.t === 'num') h += '<span class="stepper"><button data-a="num" data-k="' + g.k + '" data-d="-1" aria-label="減少' + esc(g.n) + '">−</button><b>' + (v || 0) + '</b><button data-a="num" data-k="' + g.k + '" data-d="1" aria-label="增加' + esc(g.n) + '">＋</button></span>';
    else if (g.t === 'text') h += '<input class="in" data-k="' + g.k + '" maxlength="' + (g.max || 10) + '" value="' + esc(v || '') + '" placeholder="' + esc(g.ph || '') + '">';
    else h += '<div class="chips">' + g.o.map((o) => '<button class="chip" data-a="' + (g.t === 'multi' ? 'multi' : 'one') + '" data-k="' + g.k + '" data-v="' + esc(o[0]) + '" aria-pressed="' + (g.t === 'multi' ? (v || []).includes(o[0]) : v === o[0]) + '">' + esc(o[1]) + (o[2] ? '<small>+' + o[2] + '</small>' : '') + '</button>').join('') + '</div>';
    return h + '</div>';
  }).join('');
}
function itemRefresh(r) {
  const it = D.ITEM[r.id], o = $('#iopts', view); if (!it || !o) return;
  const f = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-k');
  o.innerHTML = itemOpts(it, r); $('#iprice', view).innerHTML = price(D.priceOf(it, r.sel)); $('#iqty', view).textContent = r.qty;
  const b = $('#iadd', view); if (b && !b.disabled) b.textContent = '加入購物車 · ' + coinTxt(D.priceOf(it, r.sel) * r.qty) + ' 虹幣';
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
  if (!c.lines.length) return { h: '<div class="pg">' + head('購物車') + '<div class="empty"><b>購物車是空的</b>去逛逛吧，3D 的料理在等你。</div></div>' };
  let h = '<div class="pg">' + head('購物車') + '<div class="sec"><h3 class="disp">' + esc(R.n) + '</h3></div><div class="menu">';
  c.lines.forEach((l) => { const it = D.ITEM[l.id], st = D.selText(it, l.sel); h += '<div class="mi">' + plate(it.id, 80, l.sel) + '<span class="mt"><b>' + esc(it.n) + '</b><p>' + esc(st || '照店家的做法') + '</p>' + price(S.lineTotal(l)) + '</span><span class="stepper"><button data-a="lq" data-l="' + l.lid + '" data-d="-1" aria-label="少一份' + esc(it.n) + '">−</button><b>' + l.qty + '</b><button data-a="lq" data-l="' + l.lid + '" data-d="1" aria-label="多一份' + esc(it.n) + '">＋</button></span></div>'; });
  h += '</div><div class="rcpt"><div class="ln"><span>餐點</span><span>' + coinTxt(S.cartTotal(c)) + '</span></div><div class="ln"><span>外送費</span><span>免費</span></div><hr><div class="ln"><b>合計</b>' + price(S.cartTotal(c)) + '</div></div>';
  h += '<div class="cta"><button class="btn" data-a="clearcart">清空</button><button class="btn primary wide" data-a="checkout">去結帳</button></div></div>';
  return { h };
};
PG.checkout = (r) => {
  const c = S.cart(); if (!c.lines.length) return { h: '<div class="pg">' + head('結帳') + '<div class="empty"><b>購物車是空的</b></div></div>' };
  const R = D.REST[c.r], op = D.isOpen(R); r.draft = r.draft || 'E' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
  r.mode = r.mode || (op ? 'now' : 'sched'); r.addr = r.addr || S.curAddr().id; if (r.utensils == null) r.utensils = true;
  const ad = S.addrs().find((a) => a.id === r.addr) || S.curAddr(), tsec = S.travelSec(c.r, ad), total = S.cartTotal(c), bal = S.coins(), lim = S.settings().limit, spent = S.spentToday();
  const slots = []; const t0 = new Date(Date.now() + 30 * 60000); t0.setMinutes(t0.getMinutes() < 30 ? 30 : 60, 0, 0); for (let i = 0; i < 24; i++) { const t = new Date(t0.getTime() + i * 30 * 60000); if (D.isOpen(R, new Date(t.getTime() - 20 * 60000))) slots.push(t.getTime()); }
  if (r.mode === 'sched' && !slots.includes(r.at)) r.at = slots[0] || 0;
  const designs = S.designs();
  let h = '<div class="pg">' + head('結帳');
  h += '<div class="opt"><h4><span>送到</span><button class="sub" data-a="addrs">管理地址</button></h4><div class="chips">' + S.addrs().map((a) => '<button class="chip" data-a="ck" data-k="addr" data-v="' + a.id + '" aria-pressed="' + (a.id === ad.id) + '">' + esc(a.tag + ' · ' + D.DIST[a.d].n) + '</button>').join('') + '</div><p class="hint">' + esc(ad.line + (ad.note ? '（' + ad.note + '）' : '')) + '</p></div>';
  h += '<div class="opt"><h4><span>怎麼送</span></h4><div class="chips">' + [['now', '立即送達', op], ['std', '一般外送 · ' + S.etaText(tsec + 40), op], ['sched', '預約時段', slots.length > 0]].map((m) => '<button class="chip" data-a="ck" data-k="mode" data-v="' + m[0] + '" aria-pressed="' + (r.mode === m[0]) + '"' + (m[2] ? '' : ' disabled') + '>' + esc(m[1]) + '</button>').join('') + '</div>' +
    '<p class="hint">' + (r.mode === 'now' ? '免費、不用等：幾秒內就會響門鈴。' : r.mode === 'std' ? '看著外送員在新霓市的地圖上騎過來（約 ' + Math.round((tsec + 40) / 60) + ' 分鐘的真實時間）。' : '選一個時間，到了才送達。') + (op ? '' : '店家現在休息中，只能預約。') + '</p>' +
    (r.mode === 'sched' ? '<select class="in" data-k="at" aria-label="預約時間">' + slots.map((t) => '<option value="' + t + '"' + (t === r.at ? ' selected' : '') + '>' + (new Date(t).getDate() === new Date().getDate() ? '今天 ' : '明天 ') + clock(t) + '</option>').join('') + '</select>' : '') + '</div>';
  h += '<div class="opt"><h4><span>包裝</span><button class="sub" data-a="designer">設計包裝</button></h4><div class="chips"><button class="chip" data-a="ck" data-k="pack" data-v="" aria-pressed="' + (!r.pack) + '">店家包裝</button>' + designs.map((d) => '<button class="chip" data-a="ck" data-k="pack" data-v="' + d.id + '" aria-pressed="' + (r.pack === d.id) + '">' + esc(d.n) + '</button>').join('') + '</div></div>';
  h += '<div class="opt"><h4><span>餐具</span></h4><div class="chips"><button class="chip" data-a="ck" data-k="utensils" data-v="1" aria-pressed="' + !!r.utensils + '">需要餐具</button><button class="chip" data-a="ck" data-k="utensils" data-v="0" aria-pressed="' + !r.utensils + '">不用了</button></div></div>';
  h += '<div class="opt"><h4><span>備註</span></h4><input class="in" data-k="note" maxlength="80" value="' + esc(r.note || '') + '" placeholder="例如：放門口、按電鈴"></div>';
  h += '<div class="rcpt" style="margin-top:12px"><h4><span>' + esc(R.s) + '</span><span class="sub">' + S.cartCount(c) + ' 份</span></h4>' + c.lines.map((l) => '<div class="ln"><span>' + esc(D.ITEM[l.id].n) + ' ×' + l.qty + '</span><span>' + coinTxt(S.lineTotal(l)) + '</span></div>').join('') + '<div class="ln"><span>外送費</span><span>免費</span></div><hr><div class="ln"><b>合計</b>' + price(total) + '</div><div class="ln sub"><span>虹幣餘額</span><span>' + coinTxt(bal) + '</span></div>' + (lim ? '<div class="ln sub"><span>今天已用／上限</span><span>' + coinTxt(spent) + ' / ' + coinTxt(lim) + '</span></div>' : '') + '</div>';
  if (total > bal) h += '<p class="warn" style="margin:0 16px 10px">虹幣不夠，還差 ' + coinTxt(total - bal) + '。可以到虹幣錢包儲值或用兌換碼。</p>';
  else if (lim && spent + total > lim) h += '<p class="warn" style="margin:0 16px 10px">這筆會超過今天的消費上限（' + coinTxt(lim) + '），可以在「我的」調整上限。</p>';
  h += '<p class="fine" style="padding:0 16px">虛擬商品與虛擬配送。付款後店家接單前可以全額取消；開始製作後取消退 70%；外送員取餐後不能取消。</p>';
  h += '<div class="cta"><button class="btn primary wide" data-a="pay"' + (total > bal ? ' disabled' : '') + '>用 ' + coinTxt(total) + ' 虹幣付款</button></div></div>';
  return { h, after() { $$('[data-k]', view).forEach((el) => { if (el.tagName === 'INPUT' || el.tagName === 'SELECT') el.addEventListener('change', () => { r[el.getAttribute('data-k')] = el.tagName === 'SELECT' ? +el.value : el.value; if (el.tagName === 'SELECT') show(); }); }); } };
};

// ---------------------------------------------------------------- 追蹤
PG.track = (r) => {
  const o = S.order(r.id); if (!o) return { h: head('找不到訂單') };
  const R = D.REST[o.r], c = D.COURIERS.find((q) => q.id === o.courier) || D.COURIERS[0], wx = weather(), pt = dayPart();
  let h = '<div class="pg">' + head(R.s + ' 的外賣');
  h += '<div class="map"><canvas aria-label="外送地圖：' + esc(R.s) + '到你的地址"></canvas><span class="mwx">新霓市 · ' + ({ day: '白天', dusk: '黃昏', night: '夜晚' })[pt] + ' · ' + WX_LABEL[wx] + '</span></div>';
  h += '<div style="padding:0 16px 10px"><span class="stamp" id="tst"></span><div class="eta" id="teta"></div><span class="sub" id="tsub"></span></div>';
  h += '<div class="cour"><span class="av" style="background:' + c.c + '">' + esc(c.n.slice(0, 1)) + '</span><span class="grow"><b>' + esc(c.n) + '</b> · ' + esc(c.v) + '<br><span class="sub">「' + esc(c.line) + '」</span></span></div>';
  h += '<ul class="tl" id="ttl"></ul>';
  h += '<div class="rcpt"><h4><span>訂單 ' + esc(o.id.slice(-6)) + '</span><span class="sub">' + when(o.t0) + '</span></h4>' + o.lines.map((l) => '<div class="ln"><span>' + esc(l.name) + ' ×' + l.qty + (l.st ? '<br><span class="sub">' + esc(l.st) + '</span>' : '') + '</span><span>' + coinTxt(l.price * l.qty) + '</span></div>').join('') + '<hr><div class="ln"><b>合計</b>' + price(o.total) + '</div>' + (o.cancel ? '<div class="ln sub"><span>已退回</span><span>' + coinTxt(o.cancel.amt) + '</span></div>' : '') + '<div class="ln sub"><span>送到</span><span>' + esc(D.DIST[o.addr.d].n + ' · ' + o.addr.line) + '</span></div></div>';
  h += '<div class="cta" id="tact"></div></div>';
  const rp = R.at, hp = S.addrPos(o.addr);
  const upd = () => {
    const s = S.status(o2()), now = Date.now(), O = o2(); if (!O) return;
    $('#tst', view).className = 'stamp ' + stampCls(s); $('#tst', view).textContent = S.LABEL[s];
    const left = Math.max(0, Math.round((O.tl.delivered - now) / 1000));
    $('#teta', view).textContent = s === 'delivered' ? '已送達' : s === 'completed' ? '已收餐' : O.cancel ? '已取消' : left > 60 ? clock(O.tl.delivered) + ' 送達' : left + ' 秒後送達';
    $('#tsub', view).textContent = O.cancel ? (O.cancel.amt ? '退回 ' + O.cancel.amt + ' 虹幣（' + Math.round(O.cancel.ratio * 100) + '%）' : '') : O.mode === 'sched' ? '預約 ' + clock(O.at) : O.mode === 'now' ? '立即送達' : '一般外送';
    const flow = S.FLOW.slice(1, 8), si = S.FLOW.indexOf(s);
    $('#ttl', view).innerHTML = O.cancel ? '<li class="on">' + esc(S.LABEL[s]) + '<small>' + clock(O.cancel.at) + '</small></li>' : flow.map((k) => { const i = S.FLOW.indexOf(k), cls = i < si ? 'done' : i === si ? 'on' : ''; return '<li class="' + cls + '">' + esc(S.LABEL[k]) + (O.tl[k] && O.tl[k] <= now ? '<small>' + clock(O.tl[k]) + '</small>' : '') + '</li>'; }).join('');
    const t = S.cancelTerms(O);
    $('#tact', view).innerHTML = s === 'delivered' ? '<button class="btn primary wide" data-a="open" data-id="' + O.id + '">收餐，開箱</button>' : s === 'completed' ? '<button class="btn wide" data-a="table">去餐桌</button><button class="btn wide" data-a="reorder" data-id="' + O.id + '">再點一次</button>' : S.canCancel(O) ? '<button class="btn wide" data-a="cancel" data-id="' + O.id + '">取消訂單</button><span class="sub" style="flex:1.4">' + esc(t.txt) + '</span>' : O.cancel ? '<button class="btn wide" data-a="reorder" data-id="' + O.id + '">再點一次</button>' : '<span class="sub">' + esc(t.txt) + '</span>';
  };
  const o2 = () => S.order(r.id);
  return { h, after() { const m = mountMap($('.map canvas', view), () => { const O = o2(), s = S.status(O), now = Date.now(); if (!O) return {}; let phase = 'idle', prog = 0; if (['accepted', 'preparing'].includes(s)) { phase = 'to-rest'; prog = (now - O.tl.accepted) / Math.max(1, O.tl.ready - O.tl.accepted); } else if (s === 'ready') phase = 'wait'; else if (s === 'picked_up' || s === 'delivering') { phase = 'to-home'; prog = s === 'picked_up' ? 0 : S.progress(O); } else if (s === 'delivered' || s === 'completed') phase = 'done'; return { rest: rp, home: hp, restC: R.c2 === '#FFFFFF' ? R.c1 : R.c2, prog, phase, courC: c.c }; }); clean.push(() => m.stop()); upd(); }, live: upd };
};

// ---------------------------------------------------------------- 訂單、餐桌
PG.orders = () => {
  const all = S.orders(), act = all.filter((o) => !['completed', 'cancelled', 'failed', 'refunded'].includes(S.status(o))), past = all.filter((o) => !act.includes(o)), t = S.inv();
  let h = '<div class="pg"><div class="top"><h1 class="disp">訂單</h1><button class="btn sm" data-a="table">餐桌 ' + t.length + '</button></div>';
  if (!all.length) h += '<div class="empty"><b>還沒有訂單</b>點一份外賣，看外送員在新霓市的地圖上送過來。</div>';
  if (act.length) h += '<div class="sec"><h3 class="disp">進行中</h3></div>' + act.map(rcptMini).join('');
  if (past.length) h += '<div class="sec"><h3 class="disp">之前的訂單</h3></div>' + past.slice(0, 30).map((o) => { const R = D.REST[o.r], s = S.status(o); return '<div class="rcpt"><h4><span>' + esc(R.s) + '</span><span class="stamp ' + stampCls(s) + '">' + esc(S.LABEL[s]) + '</span></h4><div class="sub">' + when(o.t0) + ' · ' + esc(o.lines.map((l) => l.name + '×' + l.qty).join('、')) + '</div><div class="row" style="justify-content:space-between">' + price(o.total) + '<span><button class="btn sm" data-a="track" data-id="' + o.id + '">明細</button> <button class="btn sm" data-a="reorder" data-id="' + o.id + '">再點一次</button></span></div></div>'; }).join('');
  return { h: h + '</div>', live() { if (S.active().length !== act.length) show(); } };
};
PG.table = () => {
  const L = S.inv(), now = Date.now();
  let h = '<div class="pg">' + head('我的餐桌', '<button class="btn sm" data-a="lab">' + ico('lab') + '調飲</button>');
  if (!L.length) h += '<div class="empty"><b>餐桌是空的</b>外賣送到、或在 Drink Lab 做好的飲料，會放在這裡慢慢吃。</div>';
  ['table', 'fridge'].forEach((pl) => { const G = L.filter((x) => x.place === pl); if (!G.length) return; h += '<div class="sec"><h3 class="disp">' + (pl === 'table' ? '桌上' : '冰箱裡') + '</h3><span class="sub">' + G.length + ' 份</span></div>';
    G.forEach((x) => { const it = S.itemOf(x); if (!it) return; const t = S.tempNow(x, now), tc = t >= 38 ? 'hot' : t <= 12 ? 'cold' : 'room';
      h += '<div class="food">' + iplate(x, 78) + '<div class="ft"><b>' + esc(it.n) + '<span class="temp ' + tc + '">' + S.tempLabel(t) + ' ' + Math.round(t) + '°C</span></b><span class="sub">' + esc(it.custom ? 'Drink Lab' : D.REST[it.r].s) + ' · ' + (x.pct ? '吃了 ' + Math.round(x.pct * 100) + '%' : x.unboxed ? '還沒開動' : '還沒開箱') + '</span><div class="bar"><i style="width:' + Math.round((x.pct || 0) * 100) + '%"></i></div><div class="acts"><button class="btn sm primary" data-a="eat" data-id="' + x.iid + '">' + (x.unboxed ? '吃' : '開箱') + '</button><button class="btn sm" data-a="move" data-id="' + x.iid + '">' + (pl === 'table' ? '放冰箱' : '拿出來') + '</button><button class="btn sm" data-a="gift" data-id="' + x.iid + '">' + ico('gift') + '送給角色</button><button class="btn sm" data-a="toss" data-id="' + x.iid + '" aria-label="收掉' + esc(it.n) + '">收掉</button></div></div></div>'; }); });
  return { h: h + '</div>' };
};

// ---------------------------------------------------------------- 吃
PG.eat = (r) => {
  const x = S.inst(r.id); if (!x) return { h: head('這份餐點不在餐桌上了'), full: false };
  const it = S.itemOf(x), drink = (it.m.L || []).some((l) => l[0] === 'drink');
  const h = '<div class="eat" id="eat"><div class="eh"><button class="back" data-a="back" aria-label="返回餐桌">' + ico('back') + '</button><div class="t"><b class="disp">' + esc(it.n) + '</b><span class="sub" id="etemp"></span><div class="bar"><i id="ebar" style="width:0"></i></div></div><button class="ic" data-a="zen" aria-label="專心吃（隱藏按鈕）">' + ico('view') + '</button></div>' +
    '<div class="ef"><p class="ehint" id="ehint"></p><div class="row2">' + (drink ? '<button class="btn primary hold" data-a="sip">吸一口</button><button class="btn" data-a="stir">搖一搖</button>' : '') + '<button class="btn" data-a="next">下一口</button><button class="btn" data-a="snap">' + ico('cam') + '拍照</button><button class="btn" data-a="resetv">視角</button><button class="btn" data-a="fridge">' + (x.place === 'fridge' ? '先放回冰箱' : '先收起來') + '</button></div></div></div>';
  return { h, full: true, after() {
    const host = $('#eat', view), hint = $('#ehint', view);
    const setHint = (ph) => { hint.textContent = ph === 'bag' ? '點外賣袋上的封口貼紙，把它撕開' : ph === 'lid' ? '點一下掀開餐蓋' : (it.custom ? '按住吸、搖一搖讓它混合' : D.eatHint(it)); };
    const e = mountEat(host, x, { autoSpin: false, progress: (p) => { $('#ebar', view).style.width = Math.round(p * 100) + '%'; }, phase: setHint, done: () => doneSheet(x) });
    setHint(e.phase); const t = S.tempNow(x); $('#etemp', view).textContent = S.tempLabel(t) + ' · ' + Math.round(t) + '°C';
    const s = S.settings(); if (s.sound.amb > 0) startAmb(); if (s.sound.bgm > 0) startBgm();
    clean.push(() => { e.dispose(); stopAmb(); stopBgm(); });
    view._eat = e;
    const sip = $('[data-a="sip"]', view); if (sip) { let iv = 0; sip.addEventListener('pointerdown', (ev) => { ev.preventDefault(); e.sip(); iv = setInterval(() => e.sip(), 300); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach((k) => sip.addEventListener(k, () => clearInterval(iv))); clean.push(() => clearInterval(iv)); }
  } };
};
function doneSheet(x) {
  const it = S.itemOf(x); let stars = 0;
  sheet('吃完了', '<p class="disp" style="font-size:20px;margin:0 0 6px">' + esc(it.n) + '</p><p class="hint">給它幾顆星？會收進 FOOD ARCHIVE。</p><div class="starsel" role="group" aria-label="評分">' + [1, 2, 3, 4, 5].map((n) => '<button data-s="' + n + '" aria-label="' + n + ' 顆星" aria-pressed="false">★</button>').join('') + '</div><textarea class="in" maxlength="120" placeholder="一句話記下這次的味道（可以不寫）"></textarea><div class="acts"><button class="btn primary wide" data-ok="1">收進 FOOD ARCHIVE</button></div>', (sh) => {
    sh.addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (b) { stars = +b.getAttribute('data-s'); $$('[data-s]', sh).forEach((q) => q.setAttribute('aria-pressed', String(+q.getAttribute('data-s') <= stars))); } if (e.target.closest('[data-ok]')) { S.rate(x.id, stars, $('textarea', sh).value); S.dropInst(x.iid); close(); sfx.coin(); toast('收進 FOOD ARCHIVE 了'); stack = [{ p: 'me' }, { p: 'archive' }]; tab = 'me'; show(); } });
  });
}

// ---------------------------------------------------------------- FOOD ARCHIVE、收藏
PG.archive = () => {
  const A = S.archive(), ids = Object.keys(A).sort((a, b) => (A[b].last || 0) - (A[a].last || 0));
  let h = '<div class="pg">' + head('FOOD ARCHIVE') + '<div class="mag"><h2>FOOD<br>ARCHIVE</h2><p class="lede">吃過 ' + ids.length + ' 種 · ' + ids.reduce((a, k) => a + A[k].n, 0) + ' 次。第一次吃到的日子都記在這裡。</p><div class="mgrid">';
  if (!ids.length) h += '<div class="empty" style="grid-column:span 2"><b>還是空白的一頁</b>吃完一份餐點就會收進來。</div>';
  ids.forEach((id, i) => { const a = A[id], it = D.ITEM[id] || (a.custom ? { n: a.custom.n, r: '' } : null); if (!it) return; const big = i === 0;
    h += '<button class="mcard' + (big ? ' big' : '') + '" data-a="arc" data-id="' + esc(id) + '"><span class="ph">' + (a.photos && a.photos[0] ? '<img data-ph="' + esc(a.photos[0]) + '" alt="' + esc(it.n) + ' 的照片">' : (D.ITEM[id] ? '<img data-t="' + id + '" alt="' + esc(it.n) + '">' : '<span class="disp" style="font-size:28px">' + esc(it.n.slice(0, 2)) + '</span>')) + '</span><b>' + esc(it.n) + '</b><span class="sub">' + (it.r ? esc(D.REST[it.r].s) + ' · ' : '') + '第一次 ' + new Date(a.first).toLocaleDateString('zh-TW') + ' · ' + a.n + ' 次</span>' + (a.stars ? '<span class="stars">' + '★'.repeat(a.stars) + '</span>' : '') + '</button>'; });
  return { h: h + '</div></div></div>', after() { $$('img[data-ph]', view).forEach((img) => { import('./eats-3d.js').then(({ IDB }) => IDB.get('photos', img.getAttribute('data-ph')).then((b) => { if (b) img.src = URL.createObjectURL(b); })); }); } };
};
PG.favs = () => {
  const f = S.favs(); let h = '<div class="pg"><div class="top"><h1 class="disp">收藏</h1></div>';
  if (!f.items.length && !f.rest.length) h += '<div class="empty"><b>還沒有收藏</b>在料理或店家頁按愛心收藏。</div>';
  if (f.rest.length) h += '<div class="sec"><h3 class="disp">店家</h3></div><div class="rlist">' + f.rest.filter((id) => D.REST[id]).map((id) => restCard(D.REST[id])).join('') + '</div>';
  if (f.items.length) h += '<div class="sec"><h3 class="disp">料理</h3></div><div class="menu">' + f.items.filter((id) => D.ITEM[id]).map((id) => menuRow(D.ITEM[id])).join('') + '</div>';
  return { h: h + '</div>', cart: true };
};

// ---------------------------------------------------------------- 我的
PG.me = () => {
  const s = S.settings(), spent = S.spentToday(), A = S.archive();
  let h = '<div class="pg"><div class="top"><h1 class="disp">我的</h1></div><div class="wallet"><span class="sub">虹幣餘額</span><div class="big">' + coinTxt(S.coins()) + '</div><span class="sub">今天外賣用了 ' + coinTxt(spent) + (s.limit ? ' / 上限 ' + coinTxt(s.limit) : '') + '</span></div>';
  h += '<div class="list"><button data-a="lab">' + ico('lab') + '<span class="lt"><b>DRINK LAB 調飲實驗室</b><small>從空杯開始調一杯，可以送給角色</small></span></button><button data-a="archive">' + ico('book') + '<span class="lt"><b>FOOD ARCHIVE</b><small>吃過 ' + Object.keys(A).length + ' 種</small></span></button><button data-a="table">' + ico('bag') + '<span class="lt"><b>我的餐桌</b><small>' + S.inv().length + ' 份還沒吃完</small></span></button></div>';
  h += '<div class="list"><button data-a="addrs"><span class="lt"><b>地址</b><small>' + S.addrs().length + ' 個</small></span></button><button data-a="designer"><span class="lt"><b>包裝設計</b><small>做自己的外賣袋，結帳時選用</small></span></button><button data-a="chars"><span class="lt"><b>角色喜好</b><small>口味、生日；推薦用</small></span></button><button data-a="gifts"><span class="lt"><b>送禮紀錄</b><small>' + S.giftLog().length + ' 筆</small></span></button></div>';
  h += '<div class="list"><button data-a="sound"><span class="lt"><b>聲音</b><small>' + (s.sound.off ? '全部關閉' : '咀嚼、包裝、環境、餐具、音樂分開調') + '</small></span></button><button data-a="lookset"><span class="lt"><b>外觀</b><small>背景、透明度、字體、密度</small></span></button><button data-a="limit"><span class="lt"><b>每日消費上限</b><small>' + (s.limit ? coinTxt(s.limit) + ' 虹幣' : '不限制') + '</small></span></button></div>';
  h += '<div class="list">' + [['餐廳經營模式', '自己開一家店'], ['外賣朋友圈', '分享你吃了什麼'], ['共同菜單', '和角色一起點餐'], ['其餘 93 家餐廳', '資料庫分批開放']].map((x) => '<div class="li"><span class="lt"><b>' + x[0] + '</b><small>' + x[1] + '</small></span><span class="soonb">製作中</span></div>').join('') + '</div>';
  h += '<p class="fine" style="padding:0 16px">WARMTH EATS 的餐點與配送都是虛擬的，只管理虛擬物件，不記錄熱量或體重。角色的互動與友善程度不會因為花費改變。</p></div>';
  return { h };
};
PG.lab = () => ({ h: '<div class="eat" id="labhost" style="background:none"></div><div class="top" style="position:absolute;left:0;right:0;top:0;z-index:3;background:none"><button class="back" data-a="back" aria-label="返回">' + ico('back') + '</button><h1 class="disp">DRINK LAB</h1></div>', full: true, after() {
  const L = mountLab($('#labhost', view), { brew: { leaf: 'black', t: 90, min: 3 }, toast, sheet, close, made: (x, ev, req) => madeSheet(x, ev, req) });
  clean.push(() => L.dispose());
} });
function madeSheet(x, ev, req) {
  const v = x.custom.vec;
  sheet('做好了', '<p class="disp" style="font-size:20px;margin:0">' + esc(x.custom.n) + '</p><p class="hint">' + esc(ev.notes) + (ev.score != null ? ' 委託吻合度 ' + ev.score + '%。' : '') + '</p><div style="width:200px;margin:0 auto;color:var(--ink)">' + radarSVG(v, 200, req && req.v) + '</div><div class="acts"><button class="btn primary" data-m="drink">現在喝</button><button class="btn" data-m="gift">送給角色</button><button class="btn" data-m="taste">品飲分享</button><button class="btn" data-m="json">品飲事件 JSON</button></div><p class="fine">這杯已經放在你的餐桌。</p>', (sh) => sh.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-m]'); if (!b) return; const k = b.getAttribute('data-m');
    if (k === 'drink') { close(); go({ p: 'eat', id: x.iid }); }
    if (k === 'gift') giftFlow(x.iid);
    if (k === 'json') sheet('品飲事件 JSON', '<textarea class="in json" readonly>' + esc(JSON.stringify(ev, null, 1)) + '</textarea>');
    if (k === 'taste') { const cs = await S.chars(); pickChar(cs, '分享給誰', async (c) => { try { await S.say(c, '［品飲］' + x.custom.n + '：' + ev.notes + (ev.score != null ? '（委託吻合度 ' + ev.score + '%）' : '')); toast('已傳給 ' + c.n); } catch (er) { toast(er.message + '，訊息沒有送出'); } }); }
  }));
}
function pickChar(cs, title, fn, extra = '') { sheet(title, extra + '<div class="chips">' + cs.map((c) => '<button class="chip" data-c="' + esc(c.id) + '">' + esc(c.n) + '</button>').join('') + '</div>' + (cs.some((c) => !c.live) ? '<p class="fine">聊天服務沒有連線時，訊息送不出去；禮物會留在你的餐桌上。</p>' : ''), (sh) => sh.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; const c = cs.find((q) => q.id === b.getAttribute('data-c')); fn(c, sh); })); }
async function giftFlow(iid) {
  const cs = await S.chars(), x = S.inst(iid); if (!x) return toast('這份已經不在餐桌上了');
  pickChar(cs, '送給誰', async (c, sh) => { const msg = (sh.querySelector('input') || {}).value || ''; try { const g = await S.gift(c, iid, msg); close(); sfx.coin(); toast('已送給 ' + g.toN + '，這份從餐桌移出了'); show(); } catch (er) { toast(er.message + '，禮物還在你的餐桌上'); } }, '<input class="in" maxlength="60" placeholder="附一句話（可以不寫）" style="margin-bottom:10px">');
}
PG.chars = () => ({ h: '<div class="pg">' + head('角色喜好') + '<div id="clist"><p class="hint" style="padding:0 16px">讀取角色中…</p></div></div>', after() { S.chars().then((cs) => {
  const tags = ['甜', '苦', '酸甜', '辣', '奶', '茶', '抹茶', '咖啡', '草莓', '水果', '巧克力', '湯', '麵', '飯', '炸', '冰', '熱', 'Q', '清爽', '濃郁', '夢幻'];
  const box = $('#clist', view); if (!box) return;
  box.innerHTML = cs.map((c) => { const p = S.prefs(c); return '<div class="rcpt" data-cid="' + esc(c.id) + '"><h4><span>' + esc(c.n) + '</span><span class="sub">' + (c.live ? '聊天中的角色' : '預設角色') + '</span></h4><div class="chips">' + tags.map((t) => '<button class="chip" data-tg="' + t + '" aria-pressed="' + p.like.includes(t) + '">' + t + '</button>').join('') + '</div><div class="row"><span>生日</span><input class="in" style="width:120px" data-bd="1" placeholder="MM-DD" maxlength="5" value="' + esc(p.bday) + '"></div></div>'; }).join('') + '<p class="fine" style="padding:0 16px">喜好只用來推薦料理與調飲委託，和好感度沒有關係。</p>';
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-tg]'); if (!b) return; const card = b.closest('[data-cid]'), c = cs.find((q) => q.id === card.getAttribute('data-cid')), p = S.prefs(c), t = b.getAttribute('data-tg'), like = p.like.includes(t) ? p.like.filter((q) => q !== t) : p.like.concat([t]); S.setPrefs(c.id, { like }); b.setAttribute('aria-pressed', String(like.includes(t))); });
  box.addEventListener('change', (e) => { const i = e.target.closest('[data-bd]'); if (!i) return; const v = i.value.trim(); if (v && !/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v)) { toast('生日格式是 MM-DD，例如 03-14'); return; } const c = cs.find((q) => q.id === i.closest('[data-cid]').getAttribute('data-cid')); S.setPrefs(c.id, { bday: v }); toast('已儲存'); });
}); } });
PG.designer = (r) => {
  r.d = r.d || { n: '我的包裝', bg: '#FFF4EC', pat: 'dots', c2: '#F7C9D8', c3: '#E0485A', ink: '#E0485A', mark: 'WARMTH', sub: '' };
  const d = r.d, cols = ['#FFF4EC', '#F7C9D8', '#FFE38A', '#DCEBFF', '#E6F2DC', '#2A2350', '#1C1C24', '#D9BF94', '#FFFFFF'], inks = ['#E0485A', '#2F2420', '#5B7FD6', '#3F8A4A', '#FFFFFF', '#C9A063', '#9B7BEA'], pats = [['dots', '點點'], ['stripes', '條紋'], ['check', '格紋'], ['wave', '波浪'], ['stars', '星星'], ['rose', '薔薇'], ['neon', '霓虹']];
  let h = '<div class="pg">' + head('包裝設計') + '<div class="pkprev"><canvas width="512" height="512" id="pk" aria-label="包裝預覽"></canvas></div>';
  h += '<div class="opt"><h4>底色</h4><div class="chips">' + cols.map((c) => '<button class="sw" data-a="pk" data-k="bg" data-v="' + c + '" style="background:' + c + '" aria-label="底色 ' + c + '" aria-pressed="' + (d.bg === c) + '"></button>').join('') + '</div></div>';
  h += '<div class="opt"><h4>花紋</h4><div class="chips">' + pats.map((p) => '<button class="chip" data-a="pk" data-k="pat" data-v="' + p[0] + '" aria-pressed="' + (d.pat === p[0]) + '">' + p[1] + '</button>').join('') + '</div></div>';
  h += '<div class="opt"><h4>花紋色</h4><div class="chips">' + cols.concat(inks).map((c) => '<button class="sw" data-a="pk" data-k="c2" data-v="' + c + '" style="background:' + c + '" aria-label="花紋色 ' + c + '" aria-pressed="' + (d.c2 === c) + '"></button>').join('') + '</div></div>';
  h += '<div class="opt"><h4>字的顏色</h4><div class="chips">' + inks.map((c) => '<button class="sw" data-a="pk" data-k="ink" data-v="' + c + '" style="background:' + c + '" aria-label="字色 ' + c + '" aria-pressed="' + (d.ink === c) + '"></button>').join('') + '</div></div>';
  h += '<div class="opt"><h4>大字</h4><input class="in" data-pk="mark" maxlength="10" value="' + esc(d.mark) + '"></div><div class="opt"><h4>小字</h4><input class="in" data-pk="sub" maxlength="14" value="' + esc(d.sub) + '" placeholder="例如：給九月"></div><div class="opt"><h4>名稱</h4><input class="in" data-pk="n" maxlength="12" value="' + esc(d.n) + '"></div>';
  const mine = S.designs(); if (mine.length) h += '<div class="sec"><h3 class="disp">我的包裝</h3></div><div class="list">' + mine.map((x) => '<div class="li"><span class="lt"><b>' + esc(x.n) + '</b><small>' + esc(x.mark) + '</small></span><button class="btn sm" data-a="pkedit" data-id="' + x.id + '">編輯</button><button class="btn sm" data-a="pkdel" data-id="' + x.id + '">刪除</button></div>').join('') + '</div>';
  h += '<p class="fine" style="padding:0 16px">店家的官方包裝不會被改動；你的設計另外存成自己的版本。</p><div class="cta"><button class="btn primary wide" data-a="pksave">' + (d.id ? '儲存變更' : '存成新包裝') + '</button></div></div>';
  return { h, after() { const cv = $('#pk', view), g = cv.getContext('2d'), paintPk = () => { const t = TEX.print(Object.assign({ size: 80 }, d)); const img = t.image; g.clearRect(0, 0, 512, 512); g.drawImage(img, 0, 0, 512, 512); }; paintPk(); $$('[data-pk]', view).forEach((i) => i.addEventListener('input', () => { d[i.getAttribute('data-pk')] = i.value; paintPk(); })); } };
};
PG.addrs = () => {
  let h = '<div class="pg">' + head('地址') + '<div class="list">' + S.addrs().map((a) => '<div class="li"><span class="lt"><b>' + esc(a.tag) + ' · ' + esc(D.DIST[a.d].n) + '</b><small>' + esc(a.line) + (a.note ? '（' + esc(a.note) + '）' : '') + '</small></span><button class="btn sm" data-a="addruse" data-id="' + a.id + '">' + (S.curAddr().id === a.id ? '使用中' : '使用') + '</button><button class="btn sm" data-a="addredit" data-id="' + a.id + '">編輯</button></div>').join('') + '</div>';
  h += '<div class="cta"><button class="btn primary wide" data-a="addredit" data-id="">新增地址</button></div></div>'; return { h };
};
function addrForm(id) {
  const a = S.addrs().find((q) => q.id === id) || { id: '', tag: '家', d: 'center', line: '', note: '' };
  sheet(id ? '編輯地址' : '新增地址', '<div class="opt" style="padding:0"><h4>標籤</h4><div class="chips">' + ['家', '公司', '學校', '朋友家'].map((t) => '<button class="chip" data-tag="' + t + '" aria-pressed="' + (a.tag === t) + '">' + t + '</button>').join('') + '</div><h4 style="margin-top:12px">行政區</h4><select class="in" data-f="d">' + D.DISTRICTS.map((d) => '<option value="' + d.id + '"' + (d.id === a.d ? ' selected' : '') + '>' + d.n + '</option>').join('') + '</select><h4 style="margin-top:12px">地址</h4><input class="in" data-f="line" maxlength="40" value="' + esc(a.line) + '" placeholder="例如：霓光公寓 7 樓"><h4 style="margin-top:12px">給外送員的話</h4><input class="in" data-f="note" maxlength="60" value="' + esc(a.note) + '"></div><div class="acts"><button class="btn primary wide" data-ok="1">儲存</button>' + (id ? '<button class="btn" data-del="1">刪除</button>' : '') + '</div>', (sh) => {
    let tag = a.tag; sh.addEventListener('click', (e) => { const t = e.target.closest('[data-tag]'); if (t) { tag = t.getAttribute('data-tag'); $$('[data-tag]', sh).forEach((q) => q.setAttribute('aria-pressed', String(q === t))); }
      if (e.target.closest('[data-ok]')) { const line = $('[data-f="line"]', sh).value.trim(); if (!line) { toast('請填地址'); return; } S.saveAddr({ id: a.id, tag, d: $('[data-f="d"]', sh).value, line, note: $('[data-f="note"]', sh).value }); close(); show(); }
      if (e.target.closest('[data-del]')) { if (S.delAddr(a.id)) { close(); show(); } else toast('至少要留一個地址'); } });
  });
}

// ---------------------------------------------------------------- 設定抽屜
function soundSheet() {
  const s = S.settings().sound, ch = [['master', '總音量'], ['chew', '咀嚼'], ['pack', '包裝'], ['amb', '環境'], ['utensil', '餐具'], ['bgm', '背景音樂'], ['ui', '介面']];
  sheet('聲音', '<div class="row"><span>全部關閉</span><button class="chip" data-off="1" aria-pressed="' + !!s.off + '">' + (s.off ? '已關閉' : '開著') + '</button></div>' + ch.map((c) => '<div class="row"><span>' + c[1] + '</span><input type="range" min="0" max="100" value="' + Math.round((s[c[0]] == null ? 1 : s[c[0]]) * 100) + '" data-ch="' + c[0] + '" aria-label="' + c[1] + '音量"></div>').join('') + '<div class="acts"><button class="btn sm" data-try="crunch">試聽咀嚼</button><button class="btn sm" data-try="tear">試聽撕袋</button><button class="btn sm" data-try="bell">試聽門鈴</button></div>', (sh) => {
    sh.addEventListener('input', (e) => { const k = e.target.getAttribute('data-ch'); if (!k) return; S.setSettings({ sound: { [k]: +e.target.value / 100 } }); sndApply(); });
    sh.addEventListener('click', (e) => { if (e.target.closest('[data-off]')) { const off = !S.settings().sound.off; S.setSettings({ sound: { off } }); sndApply(); e.target.closest('[data-off]').setAttribute('aria-pressed', String(off)); e.target.closest('[data-off]').textContent = off ? '已關閉' : '開著'; } const t = e.target.closest('[data-try]'); if (t) { unlock(); const k = t.getAttribute('data-try'); if (k === 'crunch') import('./eats-sfx.js').then((m) => m.eat('crunch')); else sfx[k](); } });
  });
}
function lookSheet() {
  const s = S.settings();
  sheet('外觀', '<div class="row"><span>背景</span><div class="chips">' + [['paper', '草莓牛奶'], ['matcha', '抹茶拿鐵'], ['night', '深夜']].map((x) => '<button class="chip" data-lk="bg" data-v="' + x[0] + '" aria-pressed="' + (s.bg === x[0]) + '">' + x[1] + '</button>').join('') + '</div></div><div class="row"><span>字體</span><div class="chips">' + [['round', '圓體'], ['serif', '明體'], ['sans', '黑體']].map((x) => '<button class="chip" data-lk="font" data-v="' + x[0] + '" aria-pressed="' + (s.font === x[0] || (x[0] === 'round' && !['serif', 'sans'].includes(s.font))) + '">' + x[1] + '</button>').join('') + '</div></div><div class="row"><span>密度</span><div class="chips">' + [['cozy', '舒適'], ['dense', '緊湊']].map((x) => '<button class="chip" data-lk="density" data-v="' + x[0] + '" aria-pressed="' + (s.density === x[0]) + '">' + x[1] + '</button>').join('') + '</div></div><div class="row"><span>上方列透明度</span><input type="range" min="40" max="100" value="' + Math.round(s.glass * 100) + '" data-gl="1" aria-label="上方列透明度"></div>', (sh) => {
    sh.addEventListener('click', (e) => { const b = e.target.closest('[data-lk]'); if (!b) return; S.setSettings({ [b.getAttribute('data-lk')]: b.getAttribute('data-v') }); $$('[data-lk="' + b.getAttribute('data-lk') + '"]', sh).forEach((q) => q.setAttribute('aria-pressed', String(q === b))); look(); });
    sh.addEventListener('input', (e) => { if (e.target.getAttribute('data-gl')) { S.setSettings({ glass: +e.target.value / 100 }); look(); } });
  });
}
function limitSheet() {
  const s = S.settings();
  sheet('每日消費上限', '<p class="hint">一天的外賣花費超過上限就不能再付款（退款會扣回）。設 0 表示不限制。</p><div class="chips">' + [0, 300, 600, 800, 1200, 2000].map((v) => '<button class="chip" data-lim="' + v + '" aria-pressed="' + (s.limit === v) + '">' + (v ? coinTxt(v) : '不限制') + '</button>').join('') + '</div><p class="sub" style="margin-top:12px">今天已用 ' + coinTxt(S.spentToday()) + ' 虹幣</p>', (sh) => sh.addEventListener('click', (e) => { const b = e.target.closest('[data-lim]'); if (!b) return; S.setSettings({ limit: +b.getAttribute('data-lim') }); close(); show(); toast('已更新上限'); }));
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
    case 'favr': { const on2 = S.toggleFav('rest', id); b.setAttribute('aria-pressed', String(on2)); toast(on2 ? '收藏了這家店' : '取消收藏'); break; }
    case 'favi': { const on2 = S.toggleFav('items', id); b.setAttribute('aria-pressed', String(on2)); b.style.color = on2 ? '#E5484D' : 'inherit'; toast(on2 ? '收藏了這道' : '取消收藏'); break; }
    case 'one': case 'multi': {
      const it = D.ITEM[r.id], g = D.optsOf(it).find((q) => q.k === b.getAttribute('data-k')), v = b.getAttribute('data-v');
      if (a === 'one') r.sel[g.k] = v; else { const L = (r.sel[g.k] || []).slice(), i = L.indexOf(v); if (i >= 0) L.splice(i, 1); else { if (g.max && L.length >= g.max) { toast('最多選 ' + g.max + ' 樣'); return; } L.push(v); } r.sel[g.k] = L; }
      itemRefresh(r); sfx.tap(); break;
    }
    case 'num': { const it = D.ITEM[r.id], g = D.optsOf(it).find((q) => q.k === b.getAttribute('data-k')); r.sel[g.k] = Math.max(g.min || 0, Math.min(g.max || 9, (r.sel[g.k] || 0) + +b.getAttribute('data-d'))); itemRefresh(r); sfx.tap(); break; }
    case 'qty': r.qty = Math.max(1, Math.min(20, (r.qty || 1) + +b.getAttribute('data-d'))); itemRefresh(r); break;
    case 'addcart': {
      $$('input[data-k]', view).forEach((i) => { r.sel[i.getAttribute('data-k')] = i.value.trim(); });
      const res = S.addToCart(r.id, r.sel, r.qty);
      if (res.ok) { sfx.coin(); toast('加入購物車了'); back(); }
      else if (res.conflict) sheet('換一家店？', '<p>購物車裡是 ' + esc(D.REST[res.conflict].s) + ' 的餐點。一次只能點一家，要清空換成這家嗎？</p><div class="acts"><button class="btn primary" data-x2="1">清空並加入</button><button class="btn" data-x="1">先不要</button></div>', (sh) => sh.querySelector('[data-x2]').addEventListener('click', () => { S.addToCart(r.id, r.sel, r.qty, true); close(); toast('已換成這家'); back(); }));
      else { sfx.err(); toast(res.err); }
      break;
    }
    case 'shareitem': { const cs = await S.chars(); pickChar(cs, '分享給誰', async (c) => { try { await S.share(c, { id: r.id, sel: r.sel }); close(); toast('已分享給 ' + c.n); } catch (er) { toast(er.message + '，訊息沒有送出'); } }); break; }
    case 'cart': go({ p: 'cart' }); break;
    case 'lq': { const c = S.cart(), l = c.lines.find((q) => q.lid === b.getAttribute('data-l')); if (l) S.setQty(l.lid, l.qty + +b.getAttribute('data-d')); r.scroll = view.scrollTop; show(); break; }
    case 'clearcart': S.clearCart(); show(); break;
    case 'checkout': go({ p: 'checkout' }); break;
    case 'ck': { const k = b.getAttribute('data-k'), v = b.getAttribute('data-v'); r[k] = k === 'utensils' ? v === '1' : v; r.scroll = view.scrollTop; show(); break; }
    case 'pay': {
      $$('input[data-k]', view).forEach((i) => { r[i.getAttribute('data-k')] = i.value; });
      b.disabled = true; const ad = S.addrs().find((q) => q.id === r.addr) || S.curAddr();
      const res = S.placeOrder({ id: r.draft, addr: ad, mode: r.mode, at: r.mode === 'sched' ? r.at : 0, pack: r.pack || '', note: r.note || '', utensils: r.utensils });
      if (!res.ok) { b.disabled = false; sfx.err(); sheet('付款沒有完成', '<p>' + esc(res.err) + '</p><p class="fine">沒有扣款；如果已經扣款又建立失敗，虹幣會自動退回。</p>'); break; }
      sfx.coin(); toast('付款成功：' + coinTxt(res.order.total) + ' 虹幣'); tab = 'orders'; stack = [{ p: 'orders' }, { p: 'track', id: res.order.id }]; show(); break;
    }
    case 'cancel': { const o = S.order(id), t = S.cancelTerms(o); sheet('取消訂單？', '<p>' + esc(t.txt) + (t.ratio ? '：退回 ' + coinTxt(Math.round(o.total * t.ratio)) + ' 虹幣。' : '') + '</p><div class="acts"><button class="btn primary" data-c2="1">確定取消</button><button class="btn" data-x="1">不取消</button></div>', (sh) => sh.querySelector('[data-c2]').addEventListener('click', () => { const res = S.cancelOrder(id); close(); toast(res.ok ? '已取消' + (res.order.cancel.amt ? '，退回 ' + res.order.cancel.amt + ' 虹幣' : '') : res.err); show(); })); break; }
    case 'open': { const L = S.receive(id); $$('.bell', root).forEach((x) => x.remove()); if (!L.length) { toast('餐點還沒送到'); break; } sfx.rustle(); tab = 'orders'; stack = [{ p: 'orders' }, { p: 'table' }, { p: 'eat', id: L[0] }]; show(); break; }
    case 'reorder': { const o = S.order(id); if (!o) break; let n = 0; o.lines.forEach((l, i) => { const res = S.addToCart(l.id, l.sel, l.qty, i === 0); if (res.ok) n++; }); toast(n ? '已放回購物車' : '這些餐點現在不能點'); if (n) go({ p: 'cart' }); break; }
    case 'eat': go({ p: 'eat', id }); break;
    case 'move': { const x = S.inst(id); S.moveInst(id, x.place === 'fridge' ? 'table' : 'fridge'); sfx.tap(); show(); break; }
    case 'gift': giftFlow(id); break;
    case 'toss': { const x = S.inst(id), it = S.itemOf(x); sheet('收掉這份？', '<p>「' + esc(it.n) + '」會從餐桌移除。' + (x.pct > 0.5 ? '吃過的部分已經記在 FOOD ARCHIVE。' : '') + '</p><div class="acts"><button class="btn primary" data-t2="1">收掉</button><button class="btn" data-x="1">留著</button></div>', (sh) => sh.querySelector('[data-t2]').addEventListener('click', () => { S.dropInst(id); close(); show(); })); break; }
    case 'zen': { $('#eat', view).classList.add('zen'); const z = document.createElement('button'); z.className = 'btn sm zenx'; z.textContent = '顯示按鈕'; z.onclick = () => { $('#eat', view).classList.remove('zen'); z.remove(); }; $('#eat', view).appendChild(z); break; }
    case 'stir': if (view._eat) view._eat.stir(); break;
    case 'next': if (view._eat) view._eat.next(); break;
    case 'resetv': if (view._eat) view._eat.reset(); break;
    case 'snap': if (view._eat) { const x = S.inst(r.id), bl = await view._eat.photo(); if (!bl || !x) break; const key = 'P' + Date.now().toString(36); const { IDB } = await import('./eats-3d.js'); await IDB.put('photos', key, bl); if (!S.archive()[x.id]) S.noteEaten(x.id, x.sel, x.custom ? { n: x.custom.n, m: x.custom.m } : null); S.addPhoto(x.id, key); toast('拍好了，放進 FOOD ARCHIVE'); } break;
    case 'fridge': { const x = S.inst(r.id); if (x && x.place !== 'fridge') S.moveInst(r.id, 'fridge'); back(); toast('放進冰箱了'); break; }
    case 'arc': { const A = S.archive(), x = A[id], it = D.ITEM[id] || (x.custom ? { n: x.custom.n } : { n: id }); sheet(it.n, '<p class="sub">第一次 ' + new Date(x.first).toLocaleString('zh-TW') + ' · 吃過 ' + x.n + ' 次</p>' + (x.note ? '<p>「' + esc(x.note) + '」</p>' : '') + '<div class="starsel" role="group" aria-label="評分">' + [1, 2, 3, 4, 5].map((n) => '<button data-s="' + n + '" aria-pressed="' + (n <= x.stars) + '" aria-label="' + n + ' 顆星">★</button>').join('') + '</div>' + (D.ITEM[id] ? '<div class="acts"><button class="btn primary" data-again="1">再點一次</button></div>' : ''), (sh) => sh.addEventListener('click', (ev) => { const s2 = ev.target.closest('[data-s]'); if (s2) { S.rate(id, +s2.getAttribute('data-s')); $$('[data-s]', sh).forEach((q) => q.setAttribute('aria-pressed', String(+q.getAttribute('data-s') <= +s2.getAttribute('data-s')))); } if (ev.target.closest('[data-again]')) { close(); go({ p: 'item', id }); } })); break; }
    case 'gifts': { const L = S.giftLog(); sheet('送禮紀錄', L.length ? '<div class="list" style="margin:0">' + L.map((g) => '<div class="li"><span class="lt"><b>' + esc(g.toN) + '</b><small>' + esc((D.ITEM[g.id] || { n: '自己調的飲料' }).n) + ' · ' + when(g.at) + (g.msg ? ' · 「' + esc(g.msg) + '」' : '') + '</small></span></div>').join('') + '</div>' : '<p class="hint">還沒有送過禮物。</p>'); break; }
    case 'sound': soundSheet(); break;
    case 'lookset': lookSheet(); break;
    case 'limit': limitSheet(); break;
    case 'addr': go({ p: 'addrs' }); break;
    case 'addruse': S.setSettings({ addr: id }); show(); toast('之後送到這個地址'); break;
    case 'addredit': addrForm(id); break;
    case 'pk': { r.d[b.getAttribute('data-k')] = b.getAttribute('data-v'); r.scroll = view.scrollTop; show(); break; }
    case 'pksave': { $$('[data-pk]', view).forEach((i) => { r.d[i.getAttribute('data-pk')] = i.value; }); const v = S.saveDesign(r.d); r.d = Object.assign({}, v); toast('已存成「' + v.n + '」，結帳時可以選'); show(); break; }
    case 'pkedit': { const x = S.designs().find((q) => q.id === id); if (x) { r.d = Object.assign({}, x); show(); } break; }
    case 'pkdel': S.delDesign(id); show(); break;
    case 'bdaycake': { const nm = b.getAttribute('data-n'), it = D.ITEM['mm-shortcake']; go({ p: 'item', id: it.id, sel: Object.assign(D.defaults(it), { cand: 3, plaque: (nm + '生日快樂').slice(0, 10) }) }); break; }
  }
});
view.addEventListener('click', (e) => { const q = e.target.closest('[data-q]'); if (q) { stack[stack.length - 1].q = q.getAttribute('data-q'); show(); } });
tabsEl.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (!b) return; unlock(); sfx.tap(); tabGo(b.getAttribute('data-tab')); });
root.addEventListener('click', (e) => { const b = e.target.closest('.cartbar [data-a="cart"], .bell [data-a="open"]'); if (!b) return; if (b.getAttribute('data-a') === 'cart') go({ p: 'cart' }); else { const L = S.receive(b.getAttribute('data-id')); $$('.bell', root).forEach((x) => x.remove()); if (L.length) { tab = 'orders'; stack = [{ p: 'orders' }, { p: 'table' }, { p: 'eat', id: L[0] }]; show(); } } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if ($('.scrim', root)) close(); else if (stack.length > 1) back(); } });

// 每秒：門鈴、即時畫面
setInterval(() => { const L = S.ringable(); if (L.length && S.settings().notify) ring(L[0]); if (live) try { live(); } catch (e) { /* 略過 */ } if (!tabsEl.hidden) drawTabs(); }, 1000);
S.on((w) => { const p = stack[stack.length - 1].p; if (w === 'sync' && ['home', 'orders', 'table', 'favs', 'me', 'archive'].includes(p) && !$('.scrim', root)) show(); if (w === 'cart') cartBar(curCart); });
// 從外面帶參數進來（門鈴通知、主畫面）：Eats.html#open=訂單ID、#track=、#lab
(function boot() { const h = location.hash.slice(1), m = /^(open|track|lab|table)(?:=(.+))?$/.exec(h); look(); if (m) { if (m[1] === 'lab') stack = [{ p: 'me' }, { p: 'lab' }]; else if (m[1] === 'table') stack = [{ p: 'orders' }, { p: 'table' }]; else if (m[1] === 'track') stack = [{ p: 'orders' }, { p: 'track', id: m[2] }]; else if (m[1] === 'open') { const L = S.receive(m[2]); stack = L.length ? [{ p: 'orders' }, { p: 'table' }, { p: 'eat', id: L[0] }] : [{ p: 'orders' }, { p: 'track', id: m[2] }]; } tab = stack[0].p; } show(); try { if (WOS && WOS.live && window.parent.WarmthOS && window.parent.WarmthOS.screenReady) window.parent.WarmthOS.screenReady('Eats', document.title, window); } catch (e) { /* 略過 */ } })();
