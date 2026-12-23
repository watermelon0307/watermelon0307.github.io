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

// 關閉浮層會用到瀏覽器的「返回」，要等它真的退完才能換頁，不然會退錯地方
let popping = 0, queued = null;
export const popStart = () => { popping++; };
export const popDone = () => { popping = Math.max(0, popping - 1); if (!popping && queued) { const q = queued; queued = null; go(...q); } };

const guards = new Set();                                                          // 離開前要先收尾的（例如編輯器存檔）
export const beforeLeave = (fn) => { guards.add(fn); return () => guards.delete(fn); };
export function go(hash, { replace = false, tab = false, pane } = {}) {
  if (!hash) return;
  if (popping) { queued = [hash, { replace, tab, pane }]; return; }
  guards.forEach((g) => g(hash));
  if (pane === 'split') { split.value = hash; settings.set('split', hash); return; }
  if (tab) { const id = 't' + shortId(5); batch(() => { tabs.value = [...tabs.value, { id, hash }]; activeTab.value = id; }); keep(); }
  direction.value = 'in';
  if (location.hash === hash) { apply(); return; }
  if (replace) { history.replaceState(history.state, '', hash); apply(); } else location.hash = hash;
}
export const goBack = () => { if (history.length > 1) { direction.value = 'back'; history.back(); } else go(HOME); };
export function openSplit(hash) { split.value = hash; settings.set('split', hash); }
export function closeSplit() { split.value = null; settings.set('split', null); }
export function switchTab(id) { const t = tabs.peek().find((x) => x.id === id); if (!t || id === activeTab.peek()) return; activeTab.value = id; keep(); go(t.hash, { replace: true }); }
export function closeTab(id) {
  const list = tabs.peek(), i = list.findIndex((t) => t.id === id); if (i < 0) return;
  const rest = list.filter((t) => t.id !== id); if (!rest.length) rest.push({ id: 't' + shortId(5), hash: HOME });
  tabs.value = rest; if (activeTab.peek() === id) { const n = rest[Math.min(i, rest.length - 1)]; activeTab.value = n.id; go(n.hash, { replace: true }); } keep();
}
function apply() {
  const r = parseHash(location.hash || HOME);
  batch(() => { route.value = r; tabs.value = tabs.peek().map((t) => (t.id === activeTab.peek() ? { ...t, hash: r.hash } : t)); });
  keep();
}
if (typeof addEventListener === 'function') {
  addEventListener('hashchange', () => { apply(); direction.value = 'in'; });
  if (!tabs.peek().some((t) => t.id === activeTab.peek())) activeTab.value = tabs.peek()[0]?.id;
}

// 每一格畫面（主畫面、分割畫面、浮動視窗）自己的導覽：模組裡一律用 usePane().go，不要直接改 location
export const PaneCtx = createContext({ id: 'main', go, width: 1200, size: 'wide', back: goBack });
export const usePane = () => useContext(PaneCtx);
// 全螢幕的畫面（畫布、閱讀、專注）收起手機底欄與芝芝：在元件裡呼叫 useBare(true)，離開時自動還原
export const bare = signal(0);
export function useBare(on = true) { useEffect(() => { if (!on) return; bare.value = bare.peek() + 1; return () => { bare.value = Math.max(0, bare.peek() - 1); }; }, [on]); }
