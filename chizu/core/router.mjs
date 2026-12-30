// 網址決定畫面：#/模組/子路徑?查詢。桌面可以開多個分頁、左右分割；手機就是一般的前進返回。
import { signal, createContext, useContext, useEffect, batch } from './lib.mjs';
import { settings } from './settings.mjs';
import { shortId } from './id.mjs';

export const HOME = '#/today';
export function parseHash(hash) {
  const h = (hash || '').replace(/^#\/?/, ''), q = h.indexOf('?'), p = (q < 0 ? h : h.slice(0, q)).split('/').filter(Boolean).map(safe);
  return { id: p[0] || 'today', path: p.slice(1), query: Object.fromEntries(new URLSearchParams(q < 0 ? '' : h.slice(q + 1))), hash: '#/' + h };
}
const safe = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
export const link = (id, path = [], query) => '#/' + [id, ...[].concat(path)].filter((x) => x != null && x !== '').map(encodeURIComponent).join('/') + (query && Object.keys(query).length ? '?' + new URLSearchParams(Object.entries(query).filter(([, v]) => v != null && v !== '')) : '');

export const route = signal(parseHash(typeof location === 'undefined' ? '' : location.hash));
export const direction = signal('in');                                             // in | back：轉場方向
export const split = signal(settings.peek('split', null));                          // 右邊分割畫面的網址
export const tabs = signal(settings.peek('tabs', [{ id: 't1', hash: HOME }]));
export const activeTab = signal(settings.peek('tab', 't1'));
const keep = () => { settings.set('tabs', tabs.peek()); settings.set('tab', activeTab.peek()); };

// 經過其他應用後，WebKit 可能在子框 history.back() 時重建整個外殼。
// 僅由餘溫入口啟用，記錄本視窗的路徑，沒有跨帳號或跨分頁的持久副本。
const portal = (() => {
  try {
    if (parent !== window && parent.WOS?.chizu?.localNavigation) return parent.WOS.chizu;
  } catch { /* 獨立頁面 */ }
})();
export const embedded = !!portal;
const visits = [];
export const hasVisit = () => visits.length > 0;
export const resetVisits = () => { visits.length = 0; };
function remember(hash) {
  if (!hash || visits.at(-1) === hash) return;
  visits.push(hash);
  if (visits.length > 64) visits.shift();
}

// 關閉浮層會用到瀏覽器的「返回」，要等它真的退完才能換頁，不然會退錯地方
let popping = 0, queued = null;
export const popStart = () => { popping++; };
export const popDone = () => { popping = Math.max(0, popping - 1); if (!popping && queued) { const q = queued; queued = null; go(...q); } };

const guards = new Set();                                                          // 離開前要先收尾的（例如編輯器存檔）
export const beforeLeave = (fn) => { guards.add(fn); return () => guards.delete(fn); };
export function go(hash, { replace = false, tab = false, pane } = {}) {
  if (!hash) return;
  if (embedded && !hash.startsWith('#')) hash = parseHash(hash).hash;
  if (popping) { queued = [hash, { replace, tab, pane }]; return; }
  guards.forEach((g) => g(hash));
  if (pane === 'split') { split.value = hash; settings.set('split', hash); return; }
  if (tab) { const id = 't' + shortId(5); batch(() => { tabs.value = [...tabs.value, { id, hash }]; activeTab.value = id; }); keep(); }
  direction.value = 'in';
  if (location.hash === hash) { apply(); return; }
  if (embedded && !replace) remember(location.hash || HOME);
  if (replace || embedded) { history.replaceState(history.state, '', hash); apply(); } else location.hash = hash;
}
export function goBack() {
  if (embedded) {
    if (!visits.length) return portal.close();
    const hash = visits.pop();
    guards.forEach(g => g(hash));
    direction.value = 'back';
    history.replaceState(history.state, '', hash);
    apply();
  } else if (history.length > 1) {
    direction.value = 'back';
    history.back();
  } else go(HOME);
}
export function openSplit(hash) { split.value = hash; settings.set('split', hash); }
export function closeSplit() { split.value = null; settings.set('split', null); }
export function switchTab(id) { const t = tabs.peek().find((x) => x.id === id); if (!t || id === activeTab.peek()) return; activeTab.value = id; keep(); go(t.hash, { replace: true }); }
export function closeTab(id) {
  const list = tabs.peek(), i = list.findIndex((t) => t.id === id); if (i < 0) return;
  const rest = list.filter((t) => t.id !== id); if (!rest.length) rest.push({ id: 't' + shortId(5), hash: HOME });
  tabs.value = rest; if (activeTab.peek() === id) { const n = rest[Math.min(i, rest.length - 1)]; activeTab.value = n.id; go(n.hash, { replace: true }); } keep();
}
function tabRoute(hash){
  return tabs.peek().map(t=>t.id===activeTab.peek()?{...t,hash}:t);
}
function apply() {
  const r = parseHash(location.hash || HOME);
  batch(() => { route.value = r; tabs.value = tabRoute(r.hash); });
  keep();
}
if (typeof addEventListener === 'function') {
  // 舊連結也走同一份內頁歷史。只處理內嵌頁面自己的新路徑，
  // 不攔截瀏覽器返回、文字錨點、下載或跨頁連結。
  if (embedded) window.navigation?.addEventListener('navigate', e => {
    if (!e.cancelable || e.defaultPrevented || !e.hashChange || e.navigationType !== 'push' || e.downloadRequest != null) return;
    const hash = new URL(e.destination.url).hash;
    if (!hash.startsWith('#/')) return;
    e.preventDefault();
    queueMicrotask(() => go(hash));
  });
  if (embedded && !window.navigation) addEventListener('click', e => {
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const link = e.target.closest?.('a[href^="#/"]');
    if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
    e.preventDefault();
    go(link.hash);
  });
  addEventListener('hashchange', () => {
    // 保留舊版內部連結直接改 hash 的導覽順序。
    if (embedded && route.peek().hash !== location.hash) {
      if (visits.at(-1) === location.hash) visits.pop();
      else remember(route.peek().hash);
    }
    apply();
    direction.value = 'in';
  });
  // 直接開啟深層連結時不一定有 hashchange。先在記憶體對齊目前分頁，
  // 避免新開分頁後切回時錯跳到上一次的頁面。啟動本身不寫入偏好。
  if (!tabs.peek().length) tabs.value = [{id:'t1',hash:HOME}];
  if (!tabs.peek().some((t) => t.id === activeTab.peek())) activeTab.value = tabs.peek()[0].id;
  if (typeof location !== 'undefined') tabs.value = tabRoute(route.peek().hash);
}

// 每一格畫面（主畫面、分割畫面、浮動視窗）自己的導覽：模組裡一律用 usePane().go，不要直接改 location
export const PaneCtx = createContext({ id: 'main', go, width: 1200, size: 'wide', back: goBack });
export const usePane = () => useContext(PaneCtx);
// 全螢幕的畫面（畫布、閱讀、專注）收起手機底欄與芝芝：在元件裡呼叫 useBare(true)，離開時自動還原
export const bare = signal(0);
export function useBare(on = true) { useEffect(() => { if (!on) return; bare.value = bare.peek() + 1; return () => { bare.value = Math.max(0, bare.peek() - 1); }; }, [on]); }
