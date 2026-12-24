// 朋友圈頁面（os/Moments.dc.html）裡的真人好友。角色的動態一個字都不動：
//   頂列中間多一個「角色｜好友」，選「好友」就在上面蓋一層自己的畫布，裡面是 openFeed。選過哪一邊，下次就從那一邊打開。
//   Moments.dc.html#m=<編號>（通知、分享連結）直接開那一則，返回是好友動態。
// 沒有登入、或沒切過去的人什麼都不會多載：聯機的程式和畫面都是要用的時候才拿。
const SIDE = 'warmth.local.moments.side', W = window.WOS, tell = (e) => console.warn('[moments] 好友', e), at = (path) => new URL(path, import.meta.url).href;
const signedIn = () => { try { return !!window.top.YowenID?.session?.()?.id; } catch { return false; } };
let side = 'roles', layer = null, stage = null, loading = null, entered = null, dot = false, want = '';
try { if (localStorage.getItem(SIDE) === 'friends') side = 'friends'; } catch { /* 存不了就每次從角色開始 */ }   // lint-ok 只記這台裝置選哪一邊，那時候 prefs 還沒載

// ---------- 切換鈕：兩邊各放一個，位置一樣 ----------
function bar(here) {
  const el = document.createElement('div'); el.className = 'mo-sw'; el.setAttribute('role', 'tablist'); el.setAttribute('aria-label', '看誰的動態');
  for (const [id, label] of [['roles', '角色'], ['friends', '好友']]) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(id === here)); b.onclick = () => { if (id !== here) turn(id, true); }; el.append(b); }
  if (here === 'roles') mark(el); return el;
}
/** 在角色那邊的時候，好友有新的：一個小圓點，讀屏也說得出來 */
function mark(el) { const b = el.lastElementChild; b.querySelector('i')?.remove(); if (dot) { b.append(document.createElement('i')); b.setAttribute('aria-label', '好友，有新的'); } else b.removeAttribute('aria-label'); }
const lit = (on) => { if (on !== dot) { dot = on; document.querySelectorAll('#mroot .mo-sw').forEach(mark); } };
/** 角色那一頁重畫、從沉浸模式回來時，標題列是新的：補回去 */
const place = () => {
  const wx = document.querySelector('#mroot .wxm-bar:not(.wxm-page > *)'), s = wx || document.querySelector('#mroot .hdr > .stat');   // 微信排版有自己的頂列（../moments-wechat.js），原本那條收起來
  if (!s) return; for (const el of document.querySelectorAll('#mroot .mo-sw')) if (el.parentNode !== s) el.remove(); if (!s.querySelector('.mo-sw')) s.append(bar('roles'));
};

// ---------- 載入 ----------
const once = (tag, props) => new Promise((ok, no) => { const el = Object.assign(document.createElement(tag), props); el.onload = ok; el.onerror = () => { el.remove(); no(Object.assign(new Error('offline'), { code: 'NET' })); }; document.head.append(el); });
/** 聯機的資料層、共用樣式和畫面；失敗的下次再試 */
const load = () => (loading ||= (async () => {
  await Promise.all([window.WarmthLink || once('script', { src: at('../link-api.js') }), once('link', { rel: 'stylesheet', href: at('../social/kit.css') })]);
  const [kit, net, feed, go, store] = await Promise.all([import('../social/kit.mjs'), import('../social/net.mjs'), import('./feed.mjs'), import('../social/go.mjs'), import('./store.mjs')]);
  store.on((what) => { if (what === 'count') { const c = store.counts(); lit(c.fresh || c.notes > 0); } }); return { Stage: kit.Stage, enter: net.enter, watch: net.watch, openFeed: feed.openFeed, go: go.go, store };
})().catch((e) => { loading = null; throw e; }));

/** 角色那一頁的全域樣式用了很多常見的短名字（.card、.feed、.av…），會套到好友這一層的畫面上。先把它們圍起來：
    加的條件寫在 :where() 裡，權重不變，角色那一頁照舊；不認得這種寫法的舊瀏覽器會自己略過。 */
const fenced = new WeakSet();
function fence() {
  const out = ':not(:where(.mo-layer *))', one = (s) => { const i = s.search(/::|:(?:before|after)\b/); return i < 0 ? s + out : s.slice(0, i) + out + s.slice(i); };
  const walk = (rules) => { for (const r of rules) { if (r.selectorText) r.selectorText = r.selectorText.split(/,(?![^()]*\))/).map((s) => one(s.trim())).join(', '); else if (r.cssRules) walk(r.cssRules); } };
  for (const s of document.styleSheets) if (s.ownerNode?.tagName === 'STYLE' && !fenced.has(s) && /\.MM[\s,{.]/.test(s.ownerNode.textContent)) { fenced.add(s); walk(s.cssRules); }
}

// ---------- 換邊 ----------
async function friends() {
  const x = await load(); if (side !== 'friends') return; fence();
  if (!stage) {
    layer = document.createElement('div'); layer.className = 'mo-layer wos-fit'; layer.append(document.createElement('main')); document.body.append(layer);
    stage = new x.Stage(layer.firstChild, { embedded: true, exit: () => W.back() });
    stage.changed = (v) => { if (stage.views[0] === v && !v.head.querySelector('.mo-sw')) { v.t.classList.add('so-sr'); v.head.append(bar('friends')); } };   // 還沒連上的那一頁也切得回角色
    x.enter(stage, '好友動態', async () => { await x.openFeed(stage, { bar: bar('friends') }); entered = x; setTimeout(follow); }, { away: () => x.store.kept() }).catch(tell);   // setTimeout：等「連線中」那一頁先收掉，才疊那一則上去。away：連不上就先看上次的
  }
  layer.offsetWidth; layer.classList.add('on'); layer.inert = false; document.getElementById('dc-root').inert = true; follow();   // 蓋住的時候，角色那一頁按不到、讀屏也讀不到
}
/** 通知點進來的那一則：好友動態準備好了才疊上去 */
const follow = () => { if (!want || !entered) return; const id = want; want = ''; stage.reset(); entered.go(stage, 'moment', { id }); };
async function turn(next, keep) {
  side = next; if (keep) try { localStorage.setItem(SIDE, next); } catch { /* 這次有切過去就好 */ }   // lint-ok 同上
  if (next === 'friends') { try { await friends(); } catch (e) { tell(e); side = 'roles'; W.toast('好友動態沒有載入。檢查網路，再試一次。'); } return; }
  if (layer) { layer.classList.remove('on'); layer.inert = true; } document.getElementById('dc-root').inert = false;
}
const link = () => { const m = /^#m=([0-9a-f-]{36})$/i.exec(location.hash); if (!m) return false; want = m[1]; history.replaceState(history.state, '', location.pathname + location.search); return true; };   // 用過就拿掉：同一則通知再點一次還是會開

// ---------- 開始 ----------
function start(shown) {
  let ear = null, t = 0; place(); addEventListener('wcs:change', () => requestAnimationFrame(() => requestAnimationFrame(place))); new MutationObserver(place).observe(document.getElementById('mroot'), { childList: true });
  const back = W.handleBack; W.handleBack = () => (side === 'friends' && stage?.back(true)) || (back ? back.call(W) : false);
  addEventListener('hashchange', () => { if (link()) turn('friends'); });
  W.onVisibility((on) => {
    clearTimeout(t); if (!on) return;
    if (side === 'friends' && !stage) { turn('friends').then(shown); return; }   // 先載好放在背後的（聊天裡的朋友圈）真的看得見才連線
    if (!ear && signedIn()) t = setTimeout(async () => {   // 小圓點：不跟畫面搶第一秒，還沒有聯機名片的人不問
      try { const x = await load(); ear ||= x.watch(['moment'], () => side === 'roles' && x.store.recount().catch((e) => { if (e.code !== 'LINK_NO_PROFILE') throw e; ear.stop(); }), { live: 300000, poll: 60000, first: true }); } catch (e) { tell(e); }
    }, 1800);
  });
}
if (W) {
  let shown = () => {}; if (link()) side = 'friends'; if (side === 'friends') W.hold(new Promise((ok) => { shown = ok; }));   // 直接開好友的時候，等它好了再滑進來
  const mounted = new Promise((ok) => { if (document.getElementById('mroot')) ok(); else document.addEventListener('wos:mounted', ok, { once: true }); });
  Promise.all([mounted, once('link', { rel: 'stylesheet', href: at('./switch.css') })]).then(() => start(shown)).catch(tell);
}
