// 主畫面的三個真人好友小組件：好友約定、好友紀念日、共同寵物。由 os/Home.dc.html 載入。
//   主畫面只給空的掛載點 <div class="wlk" data-lk="編號" data-lk-k="plan|day|pet" data-lk-size="s|m">，編輯面板給 [data-lk-cfg]。
//   只讀這台裝置上的那一份（os/shared/plans.mjs），畫的時候不連網路；背後兩分鐘最多更新一次。
//   內容預設不顯示：要本人在這台裝置按過同意；同意與「顯示哪一位」存在 warmth.acct.link.widget，換帳號就要重新同意。
//   主畫面上沒有這幾個小組件時，什麼都不讀。
import { KEY, read, pull } from './shared/plans.mjs';
import { ASK, CFG, NAME, cfg, css, fill, items, needPet, now, save } from './shared/friend-widget.mjs';
const W = () => window.WOS;
const WHAT = { plan: '會顯示你答應要去的約定：名稱、時間和朋友的名字。', day: '會顯示你和好友的紀念日：名稱、日期和朋友的名字。', pet: '會顯示你們養的寵物：樣子、名字和現在的心情。' };
const keep = (c) => { if (save(c)) return true; W()?.toast?.('這台裝置存不了設定'); return false; };
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const mounts = (q) => [...document.querySelectorAll(q)].filter((e) => !e.closest('x-dc'));

function look(el) {
  const kind = el.dataset.lkK, id = el.dataset.lk, c = cfg(), w = W();
  if (!w?.live) return { k: 'st', t: [NAME[kind], '從餘溫主畫面打開才看得到'] };
  if (!c.u) return { k: 'st', t: [NAME[kind], '登入雲端帳號後可用'] };
  if (!c.on[kind]) return { k: 'ask', t: [NAME[kind], ''] };
  return now(kind, c.who[id], c.u);
}
const goes = new WeakMap();
export function draw() {
  for (const el of mounts('.wlk[data-lk]')) {
    const kind = el.dataset.lkK, v = look(el); if (v.k === 'pet') needPet(draw).catch(() => {});
    fill(el, v, kind, el.dataset.lkSize === 'm' ? 'm' : 's');   // 只加自己的節點：el 由主畫面（React）管
    const one = v.L?.[0]; goes.set(el, !one ? 'Social.html' : kind === 'day' ? 'Social.html#friend=' + encodeURIComponent(one.key) : 'Mini.html#room=' + encodeURIComponent(one.room) + '&app=' + (kind === 'plan' ? 'calendar&item=' + encodeURIComponent(one.item) : 'pet'));
  }
  for (const el of mounts('[data-lk-cfg]')) {
    const kind = el.dataset.lkK, id = el.dataset.lkCfg, c = cfg(), on = !!c.on[kind], d = on && read(c.u)?.d, opts = d ? [...new Map(items(kind, d, Date.now()).map((x) => [x.key, x.name]))] : [];
    const out = '<div class="klab">內容</div><div class="wtrow wlk-cfg"><span>' + ASK[kind].slice(2) + '<small>只在這台裝置</small></span><button type="button" class="sw2" role="switch" data-lk-sw="' + kind + '" aria-checked="' + on + '" aria-label="' + ASK[kind].slice(2) + '"' + (c.u ? '' : ' disabled') + '><i></i></button></div>' +
      (opts.length > 1 ? '<div class="klab">顯示哪一位</div><div class="wchips wk-cap-soft">' + [['', '最近的'], ...opts].map(([k]) => '<button type="button" data-lk-who="' + esc(k) + '" data-lk-of="' + esc(id) + '" aria-pressed="' + ((c.who[id] || '') === k) + '"></button>').join('') + '</div>' : ''), names = ['最近的', ...opts.map((x) => x[1])], key = out + names;
    if (el.__k !== key) { el.__k = key; el.innerHTML = out; el.querySelectorAll('[data-lk-who]').forEach((x, i) => { x.textContent = names[i]; }); }   // 名字是文字節點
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
