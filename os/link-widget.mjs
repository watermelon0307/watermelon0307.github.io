// 主畫面的三個真人好友小組件：好友約定、好友紀念日、共同寵物。由 os/Home.dc.html 載入。
//   主畫面只給空的掛載點 <div class="wlk" data-lk="編號" data-lk-k="plan|day|pet" data-lk-size="s|m">，編輯面板給 [data-lk-cfg]。
//   只讀這台裝置上的那一份（os/shared/plans.mjs），畫的時候不連網路；背後兩分鐘最多更新一次。
//   內容預設不顯示：要本人在這台裝置按過同意；同意與「顯示哪一位」存在 warmth.acct.link.widget，換帳號就要重新同意。
//   主畫面上沒有這幾個小組件時，什麼都不讀。
import { KEY, read, rowsOf, pull } from './shared/plans.mjs';
import { clock } from './mini/calendar-core.mjs';
import { dayGap, dayKey, fromKey, weekShort } from './social/time.mjs';
const CFG = 'warmth.acct.link.widget', DAY = 864e5, W = () => window.WOS;
const NAME = { plan: '好友約定', day: '好友紀念日', pet: '共同寵物' }, ASK = { plan: '允許顯示約定', day: '允許顯示紀念日', pet: '允許顯示寵物' };
const WHAT = { plan: '會顯示你答應要去的約定：名稱、時間和朋友的名字。', day: '會顯示你和好友的紀念日：名稱、日期和朋友的名字。', pet: '會顯示你們養的寵物：樣子、名字和現在的心情。' };
const NONE = { plan: ['還沒有約定', '在聊天室說好就會出現'], day: ['還沒有紀念日', '從朋友的關係卡新增'], pet: ['還沒有寵物', '在聊天室的小程式領養'] };
const J = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const uid = () => { const s = J('yowen_supabase_auth_v1'); return (s?.currentSession || s)?.user?.id || ''; };
const cfg = () => { const c = J(CFG), u = uid(); return c?.v === 1 && u && c.u === u ? c : { v: 1, u, on: {}, who: {} }; };
const keep = (c) => { try { localStorage.setItem(CFG, JSON.stringify(c)); return true; } catch { W()?.toast?.('這台裝置存不了設定'); return false; } };
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const mounts = (q) => [...document.querySelectorAll(q)].filter((e) => !e.closest('x-dc'));
const when = (g) => (g === 0 ? '今天' : g === 1 ? '明天' : g === 2 ? '後天' : g + ' 天後');

const CSS = `.wlk{position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none;color:var(--wi,#27313D);font-family:var(--wf,inherit)}
.wlk-in{position:absolute;inset:0;box-sizing:border-box;padding:14px 15px;display:flex;flex-direction:column;min-width:0}
.wlk b{font-weight:600}.wlk small{font-size:12px;line-height:1.4;color:var(--ws,#5D6B7B)}.wlk .cut{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.wlk .k{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:12.5px;line-height:1.3;color:var(--ws,#5D6B7B)}.wlk .k>b{font-size:14px;color:var(--wi,#27313D)}.wlk .k>span{flex:none}
.wlk .big{margin-top:auto;display:flex;align-items:baseline;gap:6px}.wlk .big b{font-size:32px;line-height:1;font-weight:400;font-variant-numeric:lining-nums tabular-nums}.wlk .big b.w{font-size:25px;line-height:1.25}.wlk .big small{font-size:13px}
.wlk .t{margin-top:7px;font-size:14px;line-height:1.38;overflow:hidden;display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow-wrap:anywhere}
.wlk .mid{flex:1;min-height:0;display:flex;gap:15px;align-items:stretch}.wlk .lead{width:66px;flex:none;display:flex;flex-direction:column;justify-content:center;padding-right:14px;border-right:1px solid var(--wl,rgba(60,84,110,.16))}
.wlk .lead b{font-size:40px;line-height:1.08;font-weight:300;font-variant-numeric:lining-nums tabular-nums}.wlk .lead b.w{font-size:23px;line-height:1.5}
.wlk ul{list-style:none;margin:0;padding:0;flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center}.wlk li{display:flex;flex-direction:column;justify-content:center;min-height:46px;min-width:0}.wlk li+li{border-top:1px solid var(--wl,rgba(60,84,110,.1))}.wlk li>span{font-size:14px;line-height:1.4}
.wlk canvas{display:block;flex:none;image-rendering:pixelated;margin:-40px -24px -8px}.wlk .pet{flex:1;min-height:0;display:flex;align-items:flex-end;justify-content:center;margin-bottom:6px}.wlk .pn{display:flex;align-items:baseline;justify-content:space-between;gap:8px}.wlk .pn b{font-size:14px}
.wlk .pm{flex:1;display:flex;align-items:center;gap:16px;min-width:0}.wlk .pm>span{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.wlk .pm canvas{margin:-60px -24px 0}.wlk .pm b{font-size:18px;line-height:1.4}
.wlk .st{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:3px;min-width:0}.wlk .st>b{font-size:14.5px;line-height:1.4}.wlk[data-lk-size="s"] .st{justify-content:flex-start}
.wlk button{pointer-events:auto;position:relative;z-index:2;min-height:48px;margin-top:auto;padding:0 20px;border:0;border-radius:24px;font-family:inherit;font-size:13.5px;font-weight:600;line-height:1.2;color:var(--wi,#27313D);background:var(--wl,rgba(60,84,110,.12));cursor:pointer}
.wlk[data-lk-size="s"] button{width:100%;padding:0 4px}.wlk button:focus-visible{outline:2px solid var(--wa,#557DA6);outline-offset:2px}.jig .wlk button,.jig2 .wlk button{pointer-events:none}
.wlk-dlg{box-sizing:border-box;width:min(340px,calc(100vw - 40px));padding:22px 22px 18px;border:0;border-radius:24px;color:var(--wk-ink,#27313D);background:var(--wk-surface-solid,#fff);box-shadow:0 24px 60px -24px rgba(20,32,48,.55);font:400 14px/1.65 var(--wk-sans,sans-serif)}.wlk-dlg::backdrop{background:rgba(22,30,42,.38)}
.wlk-dlg h2{margin:0 0 8px;font:700 19px/1.35 var(--wk-serif,serif)}.wlk-dlg p{margin:0 0 10px;color:var(--wk-ink-2,#5D6B7B)}.wlk-dlg>div{display:flex;gap:10px;margin-top:16px}
.wlk-dlg button{flex:1;min-height:46px;border:0;border-radius:23px;font:600 14.5px/1 inherit;font-family:inherit;color:var(--wk-ink,#27313D);background:var(--wk-surface-2,rgba(84,110,140,.1));cursor:pointer}.wlk-dlg button.go{color:var(--wk-btn-ink,#fff);background:var(--wk-btn,#557DA6)}
.wlk-cfg small{display:block;font-size:12px;line-height:1.5;color:var(--wk-ink-2,#5D6B7B)}`;
const css = () => { if (document.getElementById('wlk-css')) return; const s = document.createElement('style'); s.id = 'wlk-css'; s.textContent = CSS; document.head.append(s); };

/** 這一種有哪些可以選、現在顯示哪些。約定與寵物跟著聊天室，紀念日跟著朋友 */
function items(kind, d, now) {
  const rooms = new Map((d.rooms || []).map((r) => [r.id, r])), by = new Map((d.rooms || []).filter((r) => r.peer).map((r) => [r.peer, r]));
  if (kind === 'plan') { const seen = new Set(); return rowsOf(d, now).filter((r) => { const over = r.day ? r.at + DAY <= now : (r.end || r.at) <= now; if (over || seen.has(r.event)) return false; seen.add(r.event); return true; }).map((r) => ({ key: r.room, name: rooms.get(r.room)?.name || '好友', title: r.title, at: r.at, allDay: !!r.day, item: r.event, room: r.room, stale: r.stale })); }
  if (kind === 'day') return (d.days || []).filter((x) => x.kind === 'day').map((x) => { const y = new Date(now).getFullYear(), at = (n) => { const [, m, dd] = x.day.split('-').map(Number), e = new Date(n, m, 0).getDate(); return new Date(n, m - 1, Math.min(dd, e)).getTime(); }; let t = fromKey(x.day); if (x.yearly && dayGap(t, now) < 0) { t = at(y); if (dayGap(t, now) < 0) t = at(y + 1); } return { key: x.friend, name: by.get(x.friend)?.name || '好友', title: x.title, at: t, n: x.yearly ? new Date(t).getFullYear() - +x.day.slice(0, 4) : 0, past: dayGap(t, now) < 0 }; }).sort((a, b) => a.past - b.past || (a.past ? b.at - a.at : a.at - b.at));
  return (d.pets || []).filter((x) => rooms.has(x.room)).map((x) => ({ key: x.room, name: rooms.get(x.room).name, title: x.title, room: x.room, pet: x }));
}
function look(el) {
  const kind = el.dataset.lkK, id = el.dataset.lk, c = cfg(), w = W();
  if (!w?.live) return { k: 'st', t: [NAME[kind], '從餘溫主畫面打開才看得到'] };
  if (!c.u) return { k: 'st', t: [NAME[kind], '登入雲端帳號後可用'] };
  if (!c.on[kind]) return { k: 'ask', t: [NAME[kind], ''] };
  const p = read(c.u); if (!p) return { k: 'st', t: [NAME[kind], '讀取中…'] };
  const now = Date.now(), all = items(kind, p.d, now), who = c.who[id], L = who ? all.filter((x) => x.key === who) : all;
  return L.length ? { k: kind, L, now } : { k: 'st', t: NONE[kind] };
}
let petDraw = null;
function html(v, kind, size) {
  if (v.k === 'st' || v.k === 'ask') return '<div class="st"><b>' + v.t[0] + '</b>' + (v.t[1] ? '<small>' + v.t[1] + '</small>' : '') + (v.k === 'ask' ? '<button type="button" data-nog="1" data-lk-ask="' + kind + '">' + (size === 's' ? '允許顯示' : ASK[kind]) + '</button>' : '') + '</div>';
  const one = v.L[0], g = one.at != null ? dayGap(one.at, v.now) : 0, d = new Date(one.at || 0), md = (t) => { const x = new Date(t); return x.getMonth() + 1 + ' 月 ' + x.getDate() + ' 日'; };
  const big = (n) => (n <= 2 && n >= 0 ? '<b class="w">' + when(n) + '</b>' : '<b>' + Math.abs(n) + '</b><small>' + (n < 0 ? '天前' : '天後') + '</small>');
  if (v.k === 'plan') {
    const t = (x) => (x.stale ? '時間改了，請再確認' : x.allDay ? '整天' : clock(x.at));
    if (size === 's') return '<div class="k"><b class="cut">' + esc(one.name) + '</b><span>' + (g <= 2 ? '' : when(g)) + '</span></div><div class="big">' + (g <= 2 ? big(g) : '<b>' + (d.getMonth() + 1) + '/' + d.getDate() + '</b><small>週' + weekShort(one.at) + '</small>') + '</div><div class="t">' + esc(one.title) + '</div><small class="cut">' + t(one) + '</small>';
    return '<div class="mid"><div class="lead"><small>' + (g <= 2 ? md(one.at).replace(/ /g, '') : d.getMonth() + 1 + ' 月') + '</small>' + (g <= 2 ? '<b class="w">' + when(g) + '</b>' : '<b>' + d.getDate() + '</b>') + '<small>星期' + weekShort(one.at) + '</small></div><ul>' + v.L.slice(0, 2).map((x, i) => '<li><span class="cut">' + esc(x.title) + '</span><small class="cut">' + (i && dayKey(x.at) !== dayKey(one.at) ? md(x.at) + '・' : '') + t(x) + '・' + esc(x.name) + '</small></li>').join('') + '</ul></div>';
  }
  if (v.k === 'day') {
    const sub = (x) => md(x.at) + (x.n > 0 ? '・滿 ' + x.n + ' 年' : '');
    if (size === 's') return '<div class="k"><b class="cut">' + esc(one.name) + '</b></div><div class="big">' + big(g) + '</div><div class="t">' + esc(one.title) + '</div><small class="cut">' + sub(one) + '</small>';
    return '<div class="mid"><div class="lead">' + (g >= 0 && g <= 2 ? '<b class="w">' + when(g) + '</b>' : '<b>' + Math.abs(g) + '</b><small>' + (g < 0 ? '天前' : '天後') + '</small>') + '</div><ul>' + v.L.slice(0, 2).map((x) => '<li><span class="cut">' + esc(x.title) + '</span><small class="cut">' + sub(x) + '・' + esc(x.name) + '</small></li>').join('') + '</ul></div>';
  }
  const p = one.pet, mood = petDraw ? petDraw.petMood(p.data, v.now) : { line: '', face: 'open' }, days = p.data.born ? Math.max(1, Math.floor((v.now - (Number(p.data.born) || Date.parse(p.data.born))) / DAY) + 1) : 0, cv = '<canvas data-spec="' + esc(JSON.stringify([petDraw?.petSpec(p) || {}, mood.face])) + '" width="56" height="56" role="img" aria-label="' + esc(p.title) + '"></canvas>';
  if (size === 's') return '<div class="pet">' + cv + '</div><div class="pn"><b class="cut">' + esc(p.title) + '</b><small class="cut">' + mood.line + '</small></div>';
  return '<div class="pm">' + cv + '<span><b class="cut">' + esc(p.title) + '</b><small class="cut">' + mood.line + '</small><small class="cut">和' + esc(one.name) + '一起養' + (days ? '・第 ' + days + ' 天' : '') + '</small></span></div>';
}
function paintPet(box) {
  if (!petDraw) return; const cv = box.querySelector('canvas'); if (!cv) return;
  try { const [spec, face] = JSON.parse(cv.dataset.spec); petDraw.drawPet(cv, spec, 1200, { act: face === 'sleep' ? 'sleep' : face === 'sad' ? 'sad' : 'idle', css: 3 }); } catch { cv.remove(); }
}
async function needPet() { if (petDraw) return; const [a, b] = await Promise.all([import('./mini/pet-draw.mjs'), import('./mini/pet-state.mjs')]); petDraw = { ...a, ...b }; draw(); }
const goes = new WeakMap();
export function draw() {
  for (const el of mounts('.wlk[data-lk]')) {
    const size = el.dataset.lkSize === 'm' ? 'm' : 's', kind = el.dataset.lkK, v = look(el), out = html(v, kind, size); if (v.k === 'pet' && !petDraw) needPet().catch(() => {});
    let box = el.querySelector('.wlk-in'); if (!box) { box = document.createElement('div'); box.className = 'wlk-in'; el.append(box); }   // 只加自己的節點：el 由主畫面（React）管
    if (box.__k !== out) { box.__k = out; box.innerHTML = out; paintPet(box); }
    const one = v.L?.[0]; goes.set(el, !one ? 'Social.html' : kind === 'day' ? 'Social.html#friend=' + encodeURIComponent(one.key) : 'Mini.html#room=' + encodeURIComponent(one.room) + '&app=' + (kind === 'plan' ? 'calendar&item=' + encodeURIComponent(one.item) : 'pet'));
  }
  for (const el of mounts('[data-lk-cfg]')) {
    const kind = el.dataset.lkK, id = el.dataset.lkCfg, c = cfg(), on = !!c.on[kind], d = on && read(c.u)?.d, opts = d ? [...new Map(items(kind, d, Date.now()).map((x) => [x.key, x.name]))] : [];
    const out = '<div class="klab">內容</div><div class="wtrow wlk-cfg"><span>' + ASK[kind].slice(2) + '<small>只在這台裝置</small></span><button type="button" class="sw2" role="switch" data-lk-sw="' + kind + '" aria-checked="' + on + '" aria-label="' + ASK[kind].slice(2) + '"' + (c.u ? '' : ' disabled') + '><i></i></button></div>' +
      (opts.length > 1 ? '<div class="klab">顯示哪一位</div><div class="wchips wk-cap-soft">' + [['', '最近的'], ...opts].map(([k, n]) => '<button type="button" data-lk-who="' + esc(k) + '" data-lk-of="' + esc(id) + '" aria-pressed="' + ((c.who[id] || '') === k) + '">' + esc(n) + '</button>').join('') + '</div>' : '');
    if (el.__k !== out) { el.__k = out; el.innerHTML = out; }
  }
}
function ask(kind, from) {
  if (document.querySelector('.wlk-dlg')) return; css();
  const c = cfg(); if (!c.u) return W()?.toast?.('先登入雲端帳號');
  const d = W().ui?.dialog ? W().ui.dialog(ASK[kind], 'wlk-dlg') : document.createElement('dialog'); d.className = 'wlk-dlg';
  d.innerHTML = '<h2>在主畫面顯示' + NAME[kind] + '？</h2><p>' + WHAT[kind] + '</p><p>拿到你手機的人也看得到主畫面。只在這台裝置，隨時能關掉。</p><div><button type="button">先不要</button><button type="button" class="go">允許</button></div>';
  const [no, yes] = d.querySelectorAll('button'); no.onclick = () => d.close();
  yes.onclick = () => { const n = cfg(); n.on[kind] = true; if (keep(n)) { d.close(); draw(); pull(true).then(draw); } };
  d.addEventListener('close', () => { d.remove(); if (from?.isConnected) from.focus({ preventScroll: true }); }, { once: true }); document.body.append(d); d.showModal(); yes.focus({ preventScroll: true });
}
addEventListener('click', (e) => {
  const a = e.target.closest?.('[data-lk-ask],[data-lk-sw],[data-lk-who]');
  if (a) {
    e.preventDefault(); e.stopPropagation(); if (!W()?.live) return;
    if (a.hasAttribute('data-lk-ask')) return ask(a.dataset.lkAsk, a);
    const c = cfg(); if (a.hasAttribute('data-lk-sw')) { if (a.getAttribute('aria-checked') !== 'true') return ask(a.dataset.lkSw, a); delete c.on[a.dataset.lkSw]; } else if (a.dataset.lkWho) c.who[a.dataset.lkOf] = a.dataset.lkWho; else delete c.who[a.dataset.lkOf];
    keep(c); return draw();
  }
  const link = e.target.closest?.('a.wfill'), el = link?.parentElement.querySelector('.wlk'); if (el && goes.has(el)) link.setAttribute('href', goes.get(el));   // 打開對應的那一個；其他交給主畫面原本的連結
}, true);
let t = 0, beat = 0, shown = true;
const has = () => mounts('.wlk[data-lk]').length > 0;
const fresh = () => { if (!shown || !has() || !Object.keys(cfg().on).length) return; draw(); pull().then(draw); };
const later = () => { clearTimeout(t); t = setTimeout(() => { clearInterval(beat); if (!has() && !mounts('[data-lk-cfg]').length) return; css(); draw(); fresh(); beat = setInterval(fresh, 60000); }, 80); };
addEventListener('storage', (e) => { if (!e.key || e.key === KEY || e.key === CFG || e.key === 'yowen_supabase_auth_v1') draw(); }); addEventListener('warmth:plans', draw);
const start = () => { W()?.onVisibility?.((on) => { if (shown === on) return; shown = on; if (on) fresh(); }); later(); };
new MutationObserver((l) => { if (l.some((m) => (m.type === 'attributes' ? m.target.matches('.wlk,[data-lk-cfg]') : [...m.addedNodes].some((n) => n.nodeType === 1 && (n.matches('.wlk,[data-lk-cfg]') || n.querySelector('.wlk,[data-lk-cfg]')))))) later(); }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-lk', 'data-lk-k', 'data-lk-size', 'data-lk-cfg'] });
document.addEventListener('wos:ready', start); if (W()) start(); else later();
