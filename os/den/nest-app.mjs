// 次元小窩那一頁（os/Anima.html；朋友圈的「小窩」把它嵌進去）：五個分頁，每個分頁自己一疊畫面，切走再回來還在原本那一頁。
//   #home 小窩  #cards 名片  #list 坑單  #archive 圖鑑  #oc OC
// 主題引擎（anima.js、anima-look.js、anima-studio.js，780 款）照舊：選了主題，這裡把主題色換成介面用的變數，五個分頁一起換。
// 主題設定跟著小窩同步（room.mjs 的 'look'）；沒挑過就是預設的「霧」。
import { h, icon, row, list, section, empty, Stage, btn } from '../social/kit.mjs';
import { uid } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { den } from './store.mjs';
import { old } from './anima-db.mjs';
import { room, setPart, signedIn } from './room.mjs';
import { chop } from './ocs.mjs';
import { openNest, wear } from './nest.mjs';

const W = window.WOS, A = window.AnimaApp, nest = document.getElementById('nest'), panes = document.getElementById('ntpanes'), root = document.documentElement;
const TABS = [['home', '小窩', 'house'], ['cards', '名片', 'id-card'], ['list', '坑單', 'library'], ['archive', '圖鑑', 'archive'], ['oc', 'OC', 'sparkles']];
const OPEN = { home: (s) => openNest(s, { tab: show }), cards, list: (s) => go(s, 'library'), archive: (s) => go(s, 'archive'), oc: (s) => go(s, 'oc') };
const live = new Map(); let at = '', legacy = '';
const bar = h('nav.nt-tabs', { 'aria-label': '小窩的分頁' }, TABS.map(([k, t, i]) => h('button', { 'data-tab': k, onclick: () => (at === k ? live.get(k).stage.top?.body.scrollTo({ top: 0, behavior: 'smooth' }) : show(k)) }, icon(i), h('span', t))));

export function show(k) {
  if (!OPEN[k]) k = 'home'; const first = !live.has(k);
  if (first) {
    const el = h('div.nt-pane', { 'data-pane': k }); panes.append(el);
    const stage = new Stage(el, { embedded: true, exit: () => { live.get(k).again?.(); W.back(); } }), p = { el, stage }; live.set(k, p);
    // 第一頁一出現就把分頁列放進去；往裡面走的頁會蓋在它上面，不用自己藏
    stage.changed = () => { const v = stage.views[0]; if (v && !v.el.classList.contains('nt-root')) { v.el.classList.add('nt-root'); if (at === k) v.el.append(bar); } };
    Promise.resolve(OPEN[k](stage)).then(() => stage.changed()); p.again = () => { live.delete(k); el.remove(); setTimeout(() => document.body.isConnected && at === k && show(k), 400); };
  }
  at = k; for (const [n, p] of live) p.el.hidden = n !== k;
  const p = live.get(k); p.stage.views[0]?.el.append(bar); if (!first) { p.stage.top?.redraw?.(); }
  p.el.classList.remove('enter'); void p.el.offsetWidth; p.el.classList.add('enter'); setTimeout(() => p.el.classList.remove('enter'), 320);
  for (const b of bar.children) if (b.dataset.tab === k) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
}

// ---------- 名片 ----------
/** 登入了就是我的名片；舊版的自介卡（只在這台）收在最下面一列 */
function cards(stage) {
  const more = async (v) => { const n = (await old.get('cards'))?.length; if (n && v.alive) v.body.append(h('div.so-in.nt-oldrow', section(null, { key: 'old' }, list(row({ icon: 'archive', title: '舊的自介卡', value: n + ' 張', onclick: () => openOld('cards') }))))); };
  if (signedIn()) return go(stage, 'cards').then((v) => { const top = stage.views[0]; if (top) more(top); return v; });
  return more(stage.push((v) => { v.title('我的名片', { big: true }); v.draw(() => empty({ icon: 'id-card', title: '登入之後做第一張', action: { label: '登入帳號', onclick: () => W.go('Account') } })); }));
}

// ---------- 舊的畫面：主題工作室、自介卡工坊、搬家前的資料 ----------
function openOld(what) {
  if (!A) return; legacy = what; nest.dataset.old = what; nest.classList.add('old');
  if (what === 'studio') { window.AnimaStudio.open(); const mo = new MutationObserver(() => { if (legacy === 'studio' && !window.AnimaStudio.isOpen() && !A.sheetOpen()) { mo.disconnect(); setTimeout(leave, 260); } }); setTimeout(() => mo.observe(A.R, { attributes: true, subtree: true, attributeFilter: ['class'] }), 60); } else A.tab(what);
}
function leave() { if (!legacy) return; if (A.sheetOpen()) A.closeSheet(); legacy = ''; nest.classList.remove('old'); delete nest.dataset.old; live.get(at)?.stage.top?.shows.forEach((f) => f()); }
window.AnimaNest = {
  show, stage: () => live.get(at)?.stage, studio: () => openOld('studio'), old: openOld, leave, showing: () => !!legacy,
  /** 換回預設的樣子（霧） */
  plain: () => { const l = A.look(); A.setLook(window.AnimaLook.norm({ ...l, theme: 'forest-02', recent: (l.recent || []).filter((x) => x !== 'forest-02'), auto: { ...l.auto, mode: 'manual' } })); A.applyLook(); const x = window.AnimaLook.norm(A.look()); old.set('look', x); clearTimeout(sendT); sendT = setTimeout(send, 600); },
  get themed() { return !A.current().def; },
  backup: (way) => { leave(); show('home'); import('./nest-backup.mjs').then((m) => m.openBackup(live.get('home').stage, { way })); }
};
const prev = W.handleBack;
W.handleBack = function () {
  if (legacy) { if (window.AnimaStudio?.isOpen()) window.AnimaStudio.back(); else if (A.sheetOpen()) A.closeSheet(); else leave(); return true; }
  return !!live.get(at)?.stage.back(true) || (prev ? !!prev.apply(W, arguments) : false);
};
W.hasBack = () => true;
/** 左緣往右拖：拉的是最上面那一頁；面板、還沒存的內容、舊畫面拉過頭就等於按返回。退到底了回 null，交給外面 */
W.nestDrag = function () {
  const s = live.get(at)?.stage, over = (p, v) => p > .33 || v > .0009; if (!s) return null;
  if (legacy || s.layers.length || (s.views.length > 1 && s.top.ask)) return { move() {}, end(p, v) { if (over(p, v)) W.handleBack(); } };
  if (s.views.length < 2) return null;
  const v = s.top, el = v.el, under = s.views.at(-2).el, clean = () => { el.style.transition = el.style.transform = ''; }; under.style.visibility = ''; el.style.transition = 'none';
  return { move(p) { el.style.transform = `translate3d(${Math.max(0, Math.min(1, p)) * 100}%,0,0)`; }, end(p, q) {
    const go = over(p, q); el.style.transition = 'transform .2s cubic-bezier(.2,.8,.2,1)'; el.style.transform = go ? 'translate3d(100%,0,0)' : 'translate3d(0,0,0)';
    setTimeout(() => { if (go && s.top === v) { el.style.visibility = 'hidden'; s.pop(v); } else { clean(); if (s.top === v) under.style.visibility = 'hidden'; } }, 210);
  } };
};

// ---------- 主題 ----------
const night = root.classList.contains('wk-night'); let worn = [];
function dress() {
  const { t, def } = A.current(); if (!t) return; for (const k of worn) nest.style.removeProperty(k); worn = [];
  nest.classList.toggle('themed', !def); root.classList.toggle('wk-night', def ? night : !!t.dark);
  if (!def) { const w = wear(t, t.dark); for (const k in w) nest.style.setProperty(k, w[k]); worn = Object.keys(w); }
  wearDoor(def ? null : { paper: t.paper, sheet: t.sheet, ink: t.ink, soft: t.soft, accent: t.accent });
}
/** 客人進來也看得到主人的顏色 */
let doorT = 0; const wearDoor = (skin) => { clearTimeout(doorT); doorT = setTimeout(async () => { await den.ready(); const r = room(); if (!r.list || !r.by.has('door') || JSON.stringify(r.door.skin || null) === JSON.stringify(skin)) return; await setPart('door', { skin }).catch(() => {}); }, 1500); };

// 主題設定同步：挑過的主題、最愛、自己混的。畫質、音效、省電是每台裝置自己的，不同步
const KEY = 'anima.looksync', pick = () => { const l = A.look(); return JSON.stringify({ theme: l.theme, auto: l.auto, favs: (l.favs || []).slice(0, 80), mine: (l.mine || []).slice(0, 60) }); };
const memo = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, keep = (s, t) => { try { localStorage.setItem(KEY, JSON.stringify({ s, at: t, who: uid() })); } catch { /* 存不下就下次再對 */ } };
let sendT = 0, taking = false;
async function send() { const s = pick(), c = chop(s), t = Date.now(); if (c.length > 4) return; keep(s, t); await setPart('look', { at: t, v0: c[0], v1: c[1] || null, v2: c[2] || null, v3: c[3] || null }).catch((e) => console.warn('[nest] 主題沒有同步', e?.message || e)); }
function take() {
  const x = room().by.get('look')?.x, m = memo(); if (!x?.v0) { if (!m.who || m.who === uid()) { const { def } = A.current(); if (!def || A.look().mine?.length || A.look().favs?.length) send(); } return; }
  const s = [x.v0, x.v1, x.v2, x.v3].filter(Boolean).join(''); if (s === m.s || (m.who === uid() && m.at >= x.at)) return;
  try { const v = JSON.parse(s); taking = true; A.setLook(window.AnimaLook.norm({ ...A.look(), ...v, recent: [v.theme, ...(A.look().recent || [])].slice(0, 12) })); A.applyLook(); keep(s, x.at); } catch (e) { console.warn('[nest] 主題讀不出來', e); } finally { taking = false; }
}
addEventListener('anima:save', (e) => { if (e.detail !== 'look' || taking) return; clearTimeout(sendT); sendT = setTimeout(() => { if (pick() !== memo().s) send(); }, 1200); });
addEventListener('anima:look', dress);
const started = () => { dress(); den.ready().then(() => { take(); den.on(take); dress(); }).catch(() => {}); };
if (A?.ready) started(); else addEventListener('anima:ready', started, { once: true });

// ---------- 開始 ----------
const wanted = () => location.hash.replace(/^#/, '');
show(wanted() || 'home'); addEventListener('hashchange', () => { if (OPEN[wanted()]) show(wanted()); });
