// 網址決定畫面：#/模組/子路徑?查詢。桌面可以開多個分頁、左右分割；手機就是一般的前進返回。
import { signal, createContext, useContext, useEffect, batch } from './lib.mjs';
import { settings } from './settings.mjs';
import { shortId } from './id.mjs';

export const HOME = '#/today';
export function parseHash(hash) {
  const h = (hash || '').replace(/^#\/?/, ''), q = h.indexOf('?'), p = (q < 0 ? h : h.slice(0, q)).split('/').filter(Boolean).map(safe);
  return { id: p[0] || 'today', path: p.slice(1), query: Object.fromEntries(new URLSearchParams(q < 0 ? '' : h.slice(q + 1))), hash: p.length ? '#/' + h : HOME };
}
const safe = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
export const link = (id, path = [], query) => '#/' + [id, ...[].concat(path)].filter((x) => x != null && x !== '').map(encodeURIComponent).join('/') + (query && Object.keys(query).length ? '?' + new URLSearchParams(Object.entries(query).filter(([, v]) => v != null && v !== '')) : '');

export const route = signal(parseHash(typeof location === 'undefined' ? '' : location.hash));
export const direction = signal('in');                                             // in | back：轉場方向
export const split = signal(settings.peek('split', null));                          // 右邊分割畫面的網址
export const tabs = signal(settings.peek('tabs', [{ id: 't1', hash: HOME }]));
export const activeTab = signal(settings.peek('tab', 't1'));
const keep = () => { settings.set('tabs', tabs.peek()); settings.set('tab', activeTab.peek()); };

// 放在《餘溫》裡面打開時，瀏覽器的返回歸外殼管（它按格數倒退），芝芝多加一筆瀏覽紀錄就會讓它退錯地方：
// 所以在裡面一律不新增紀錄，走過的地方自己記在 past；外殼按返回時由 shell/main.mjs 的 handleBack 來退。
export const held = typeof document !== 'undefined' && 'framed' in document.documentElement.dataset;
const past = [], step = () => history.state?.n || 0;                               // 平常把「走了幾步」記在每一筆瀏覽紀錄上
let at = { hash: HOME, n: 0 };
export const canBack = () => (held ? past.length > 0 : step() > 0);

// 關閉浮層會用到瀏覽器的「返回」，要等它真的退完才能換頁，不然會退錯地方
let popping = 0, queued = null, swap = null;
export const layers = { leave: null };                                             // 浮層（ui/overlay.mjs）放進來：換頁前把開著的面板收起來
export const popStart = () => { popping++; };
export const popDone = () => { popping = Math.max(0, popping - 1); if (!popping && queued) { const q = queued; queued = null; go(...q); } };

const guards = new Set();                                                          // 離開前要先收尾的（例如編輯器存檔）
export const beforeLeave = (fn) => { guards.add(fn); return () => guards.delete(fn); };
export function go(hash, { replace = false, tab = false, pane, waited } = {}) {
  if (!hash) return;
  if (!waited && !replace && pane !== 'split') layers.leave?.();
  if (popping) { queued = [hash, { replace, tab, pane, waited: true }]; return; }
  guards.forEach((g) => g(hash));
  if (pane === 'split') { split.value = hash; settings.set('split', hash); return; }
  if (tab) { const id = 't' + shortId(5); batch(() => { tabs.value = [...tabs.value, { id, hash }]; activeTab.value = id; }); keep(); }
  direction.value = 'in';
  if (location.hash !== hash) {
    if (replace) { history.replaceState(history.state, '', hash); if (history.state?.ov) swap = hash; }
    else if (held) { past.push(at.hash); if (past.length > 80) past.shift(); history.replaceState({ held: 1 }, '', hash); }
    else history.pushState({ n: step() + 1 }, '', hash);
  }
  apply();
}
// 返回：走過的就退一步；從通知或連結直接打開的那一頁沒有上一步，就回到它的上一層，不會一按就離開芝芝
const parentOf = (hash) => { const r = parseHash(hash); return r.path.length ? link(r.id, r.path.slice(0, -1)) : HOME; };
export function goBack() {
  direction.value = 'back'; if (!held && step() > 0) { history.back(); return; }
  const to = (held && past.pop()) || parentOf(at.hash); guards.forEach((g) => g(to)); history.replaceState(history.state, '', to); apply();
}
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
  at = { hash: r.hash, n: step() }; keep();
}
if (typeof addEventListener === 'function') {
  at.hash = route.peek().hash; if (held) history.replaceState({ held: 1 }, '', at.hash); else if (history.state?.n == null) history.replaceState({ ...history.state, n: 0 }, '', at.hash); at.n = step();
  // 面板開著時換掉網址，只換到面板那一格；面板關掉退回來時，底下那一格也要換成新的，不然會跳回舊的那一頁
  addEventListener('popstate', () => { if (!swap) return; history.replaceState(history.state, '', swap); if (!history.state?.ov) swap = null; });
  addEventListener('hashchange', () => {
    if (location.hash !== at.hash) layers.leave?.();
    if (held) {
      if (history.state?.held) return goBack();                                      // 瀏覽器自己倒退了一筆（有人直接改過網址才會有）：當成按了返回，照自己記的路退
      past.push(at.hash); history.replaceState({ held: 1 }, '');                     // 有人直接改了網址：補記成往前一步
    } else if (history.state?.n == null) history.replaceState({ ...history.state, n: at.n + 1 }, '');
    direction.value = !held && step() < at.n ? 'back' : 'in'; apply();
  });
  // 站內連結（<a href="#/…">）也走 go()，走過的地方才記得住
  addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; const a = e.target.closest?.('a[href^="#/"]'); if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    e.preventDefault(); go(a.getAttribute('href'));
  });
  if (!tabs.peek().some((t) => t.id === activeTab.peek())) activeTab.value = tabs.peek()[0]?.id;
}

// 每一格畫面（主畫面、分割畫面、浮動視窗）自己的導覽：模組裡一律用 usePane().go，不要直接改 location
export const PaneCtx = createContext({ id: 'main', go, width: 1200, size: 'wide', back: goBack });
export const usePane = () => useContext(PaneCtx);
// 全螢幕的畫面（畫布、閱讀、專注）收起手機底欄與芝芝：在元件裡呼叫 useBare(true)，離開時自動還原
export const bare = signal(0);
export function useBare(on = true) { useEffect(() => { if (!on) return; bare.value = bare.peek() + 1; return () => { bare.value = Math.max(0, bare.peek() - 1); }; }, [on]); }
