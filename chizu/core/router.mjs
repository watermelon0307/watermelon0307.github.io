// 網址決定畫面：#/模組/子路徑?查詢。桌面與平板可以開多個分頁、最多三格分割；手機就是一般的前進返回。
import { signal, computed, createContext, useContext, useEffect, batch } from './lib.mjs';
import { settings } from './settings.mjs';
import { shortId } from './id.mjs';
import { leaves, clean, without, dock, thirds, fits, folded } from './tiles.mjs';

export const HOME = '#/today';
export function parseHash(hash) {
  const h = (hash || '').replace(/^#\/?/, ''), q = h.indexOf('?'), p = (q < 0 ? h : h.slice(0, q)).split('/').filter(Boolean).map(safe);
  return { id: p[0] || 'today', path: p.slice(1), query: Object.fromEntries(new URLSearchParams(q < 0 ? '' : h.slice(q + 1))), hash: p.length ? '#/' + h : HOME };
}
const safe = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
export const link = (id, path = [], query) => '#/' + [id, ...[].concat(path)].filter((x) => x != null && x !== '').map(encodeURIComponent).join('/') + (query && Object.keys(query).length ? '?' + new URLSearchParams(Object.entries(query).filter(([, v]) => v != null && v !== '')) : '');

export const route = signal(parseHash(typeof location === 'undefined' ? '' : location.hash));   // 主畫面那一格
export const tabs = signal(settings.peek('tabs', [{ id: 't1', hash: HOME }]));
export const activeTab = signal(settings.peek('tab', 't1'));
const keep = () => { settings.set('tabs', tabs.peek()); settings.set('tab', activeTab.peek()); };

// ---------- 分割畫面 ----------
// 每一格有一個代號（a、b、c），代號不隨位置改，所以搬來搬去、關掉旁邊的，剩下的都不會重新載入。
// 其中一格是主畫面：它的網址就是瀏覽器的網址（route）；其他格的網址記在 side。怎麼排見 tiles.mjs。
const KEYS = ['a', 'b', 'c'], ONE = { at: 'a', main: 'a', side: {} }, isHash = (h) => typeof h === 'string' && h.startsWith('#/');
const sideKeys = (p) => leaves(p.at).filter((k) => k !== p.main), fresh = (p) => [p.main, ...sideKeys(p)], share = (r) => (r > 0.1 && r < 0.9 ? r : 0.5);
/** 存起來的排列讀成現在用的樣子。以前只存右邊那一格的網址（字串），ratio 是左邊佔多少 */
export function readPanes(saved, ratio) {
  if (isHash(saved)) return { at: { dir: 'row', kids: ['a', 'b'], r: [share(ratio), 1 - share(ratio)] }, main: 'a', side: { b: saved } };
  let at = clean(saved?.at, KEYS); const main = saved?.main, side = {}; if (!leaves(at).includes(main)) return ONE;
  for (const k of leaves(at)) if (k !== main) { if (isHash(saved.side?.[k])) side[k] = saved.side[k]; else at = without(at, k); }
  return { at, main, side };
}
// split 一直是「旁邊那一格的網址」：舊版的芝芝也讀得懂；怎麼排另外記在 split.at
function lastPanes() { const one = settings.peek('split', null), p = readPanes(settings.peek('split.at', null)), k = sideKeys(p)[0]; return !isHash(one) ? ONE : k ? { ...p, side: { ...p.side, [k]: one } } : readPanes(one, settings.peek('split.r')); }
export const panes = signal(lastPanes());                                            // { at: 怎麼排, main: 代號, side: { 代號: 網址 } }
export const room = signal({ w: Infinity, h: Infinity });                            // 放畫面的地方多大，外殼量好寫進來（見 tiles.mjs 的 fits）
const recent = signal(fresh(panes.peek()));                                          // 最近用過的在前面
export const paneNow = computed(() => recent.value[0]);                              // 現在用的那一格：側欄、go()、返回都是對它
export const shown = computed(() => folded(panes.value.at, room.value, recent.value));   // 真的畫出來的；放不下的先收著，內容不丟
export const hashOf = (key) => (key === panes.value.main ? route.value.hash : panes.value.side[key] || HOME);
export const here = computed(() => (paneNow.value === panes.value.main ? route.value : parseHash(hashOf(paneNow.value))));
export const split = computed(() => { const { main, side } = panes.value, k = leaves(shown.value).find((x) => x !== main); return k ? side[k] : null; });   // 旁邊（第一個不是主畫面的）那一格的網址；沒有分割是 null
/** 某一頁現在是不是在畫面上，不管在哪一格：onScreen('#/focus')；要看得更細就給函式：onScreen((r) => r.id === 'time' && !r.path.length) */
export const onScreen = (page) => leaves(shown.value).some((k) => (typeof page === 'function' ? page(parseHash(hashOf(k))) : hashOf(k).startsWith(page)));

const alive = (key) => leaves(panes.peek().at).includes(key);
const keyOf = (pane) => { const p = panes.peek(); return pane === 'main' ? p.main : pane === 'split' ? sideKeys(p)[0] : pane && alive(pane) ? pane : recent.peek()[0]; };
function put(p) {
  panes.value = p; const l = sideKeys(p), two = l.length === 1 && p.at.dir === 'row'; if (two) settings.set('split.r', p.at.r[0] / (p.at.r[0] + p.at.r[1]));
  settings.set('split', l.length ? p.side[l[0]] : null); settings.set('split.at', l.length ? p : undefined);
}
export function focusPane(key) { if (alive(key) && key !== recent.peek()[0]) recent.value = [key, ...recent.peek().filter((k) => k !== key)]; }
/** 換一格當主畫面：畫面不動，只是瀏覽器的網址改跟著它 */
export function promote(key) {
  const p = panes.peek(), old = p.main; if (key === old || !alive(key)) return; const side = { ...p.side, [old]: at.hash }, hash = side[key]; delete side[key];
  batch(() => { put({ ...p, main: key, side }); history.replaceState(history.state, '', hash); apply(); });
}
/** 重新排：at 只寫看得到的那幾格就好，收著的會接在最後面 */
export function arrange(next) { const p = panes.peek(), l = leaves(next); put({ ...p, at: leaves(p.at).filter((k) => !l.includes(k)).reduce((t, k) => dock(t, k, t.dir === 'col' ? 'bottom' : 'right'), next) }); }
/** 多一格會怎麼排。side：left right top bottom，不寫就挑放得下的；都放不下回 null */
export function spotFor(side) {
  const cur = shown.peek(), key = KEYS.find((k) => !leaves(cur).includes(k)), box = room.peek(); if (!key) return null;
  const at = (side ? [dock(cur, key, side)] : typeof cur === 'string' ? ['right', 'bottom'].map((s) => dock(cur, key, s)) : thirds(cur, key, box)).find((t) => fits(t, box)); if (!at) return null;
  if (at.kids.length === 2 && at.kids[1] === key && at.dir === 'row') { const r = share(settings.peek('split.r')); at.r = [r, 1 - r]; } return { at, key };   // 左右分：用上次拉好的寬度
}
/** 多開一格，回傳它的代號；放不下回 null */
export function addPane(hash, side) {
  settlePanes(); const spot = spotFor(side); if (!spot) return null; const p = panes.peek(), { at: next, key } = spot, keepIt = {}; for (const k of leaves(next)) if (k in p.side) keepIt[k] = p.side[k];
  if (keepIt[key]) walked(key, keepIt[key]); dirs[key] = 'in'; recent.value = [...recent.peek().filter((k) => k !== key && leaves(next).includes(k)), key]; put({ at: next, main: p.main, side: { ...keepIt, [key]: hash } }); return key;
}
/** 在旁邊打開：已經分割就用旁邊那一格，還沒有就開在右邊（放不下就下面）；都放不下時開在現在這一格 */
export function openSplit(hash, side) {
  const l = leaves(shown.peek()), i = l.indexOf(recent.peek()[0]), near = l[i + 1] ?? l[i - 1]; if (!side && near) { go(hash, { pane: near }); return near; }
  const key = addPane(hash, side); if (!key) { if (!room.peek().one) layers.say?.('畫面放不下兩格，先開在這裡'); go(hash); } return key;
}
export function closePane(key) {
  const p = panes.peek(); if (!alive(key) || typeof p.at === 'string') return; const rest = recent.peek().filter((k) => k !== key); if (key === p.main) promote(rest[0]);
  const q = panes.peek(), side = { ...q.side }; delete side[key]; forget((t) => t.key !== key); batch(() => { recent.value = rest; put({ ...q, at: without(q.at, key), side }); });
}
/** 只留一格 */
export function onlyPane(key = panes.peek().main) { if (!alive(key)) return; promote(key); forget((t) => t.key === key); batch(() => { recent.value = [key]; put({ at: key, main: key, side: {} }); }); }
export const closeSplit = () => onlyPane();
/** 窄到只剩一格、而留下來的不是主畫面時，讓它當主畫面 */
export function settlePanes() { const l = leaves(shown.peek()); if (!l.includes(panes.peek().main)) promote(l.includes(recent.peek()[0]) ? recent.peek()[0] : l[0]); }
/** 空間：記下整個排列、放回整個排列（舊的紀錄只有一個網址和比例，也讀得懂） */
export const savePanes = () => { const p = panes.peek(); return typeof p.at === 'string' ? null : structuredClone(p); };
export function loadPanes(saved, ratio) { const old = panes.peek().main, p = readPanes(saved, ratio); forget((t) => t.key === old); trail.forEach((t) => { t.key = p.main; }); batch(() => { recent.value = fresh(p); put(p); }); }

// ---------- 走過的地方 ----------
// 放在《餘溫》裡面打開時，瀏覽器的返回歸外殼管（它按格數倒退），芝芝多加一筆瀏覽紀錄就會讓它退錯地方：
// 所以在裡面一律不新增紀錄，全部自己記在 trail；外殼按返回時由 shell/main.mjs 的 handleBack 來退。
// 自己開的時候，每一格換頁都加一筆瀏覽紀錄（旁邊那幾格的網址寫在 state 裡），瀏覽器的返回才退得到；要退哪一格看 popped()。
export const held = typeof document !== 'undefined' && 'framed' in document.documentElement.dataset;
const trail = [], dirs = {}, step = () => history.state?.n || 0;                    // trail：{ key 哪一格, from 之前的網址 }，新的在後面
const walked = (key, from) => { trail.push({ key, from }); if (trail.length > 400) trail.shift(); };
const lastOf = (key) => { for (let i = trail.length - 1; i >= 0; i--) if (trail[i].key === key) return i; return -1; };
function forget(ok) { for (let i = trail.length - 1; i >= 0; i--) if (!ok(trail[i])) trail.splice(i, 1); }
let at = { hash: HOME, n: 0, state: null };                                         // 主畫面現在的網址、瀏覽器走到第幾步、那一步的 state
const sync = () => { if (location.hash !== at.hash) history.replaceState(history.state, '', at.hash); at.n = step(); at.state = history.state; };   // 動的是旁邊那一格：網址要留在主畫面那一頁
export const dirOf = (key) => dirs[key] || 'in';                                     // 換頁的動畫往哪邊
/** 這一格有沒有走過的地方；不寫就是現在這一格 */
export const canBack = (key = recent.peek()[0]) => lastOf(key) >= 0 || (!held && !trail.length && key === panes.peek().main && step() > 0);
export const walkedIn = (key) => lastOf(key) >= 0;

// 關閉浮層會用到瀏覽器的「返回」，要等它真的退完才能換頁，不然會退錯地方
let popping = 0, queued = null, swap = null, want = null;
export const layers = { leave: null, say: null };                                  // 浮層（ui/overlay.mjs）放進來：換頁前把開著的面板收起來；say 是外殼的提示
export const popStart = () => { popping++; };
export const popDone = () => { popping = Math.max(0, popping - 1); if (!popping && queued) { const q = queued; queued = null; go(...q); } };

const guards = new Set();                                                          // 離開前要先收尾的（例如編輯器存檔）
export const beforeLeave = (fn) => { guards.add(fn); return () => guards.delete(fn); };
/** 換頁。沒說是哪一格就是現在用的那一格；pane 可以寫 'main'、'split'（旁邊）或 usePane().id */
export function go(hash, { replace = false, tab = false, pane, waited } = {}) {
  if (!hash) return; const p = panes.peek(), key = tab ? p.main : keyOf(pane); if (!key) { openSplit(hash); return; }
  if (!waited && !replace) layers.leave?.();
  if (popping) { queued = [hash, { replace, tab, pane: key, waited: true }]; return; }
  guards.forEach((g) => g(hash)); dirs[key] = 'in';
  if (key !== p.main) return goSide(key, hash, replace);
  if (tab) { const id = 't' + shortId(5); batch(() => { tabs.value = [...tabs.value, { id, hash }]; activeTab.value = id; }); keep(); focusPane(key); }
  if (location.hash !== hash) {
    if (replace) { history.replaceState({ ...history.state, ...(history.state?.to && { to: hash }) }, '', hash); if (history.state?.ov) swap = hash; }
    else { walked(key, at.hash); if (held) history.replaceState({ held: 1 }, '', hash); else history.pushState({ n: step() + 1, key, from: at.hash, to: hash }, '', hash); }
  }
  apply();
}
function goSide(key, hash, replace) {
  const p = panes.peek(), was = p.side[key]; if (was === hash) return; if (!replace) walked(key, was);
  if (!held) { if (!replace) history.pushState({ n: step() + 1, key, from: was, to: hash }, ''); else if (history.state?.key === key) history.replaceState({ ...history.state, to: hash }, ''); sync(); }
  put({ ...p, side: { ...p.side, [key]: hash } });
}
// 換掉某一格的網址，不加紀錄
function show(key, hash, dir) { const p = panes.peek(); dirs[key] = dir; if (key !== p.main) { put({ ...p, side: { ...p.side, [key]: hash } }); return; } history.replaceState(history.state, '', hash); apply(); }

// 返回：走過的就退一步；從通知或連結直接打開的那一頁沒有上一步，就回到它的上一層，不會一按就離開芝芝。旁邊那幾格退到底就關起來
const parentOf = (hash) => { const r = parseHash(hash); return r.path.length ? link(r.id, r.path.slice(0, -1)) : HOME; };
export function goBack(key = recent.peek()[0]) {
  const { main, side } = panes.peek(), i = lastOf(key), now = key === main ? at.hash : side[key]; if (!now) return;
  if (!held && step() > 0 && (i >= 0 || (key === main && !trail.length))) { want = key; history.back(); return; }
  if (i < 0 && key !== main && !parseHash(now).path.length) return closePane(key);
  const to = i >= 0 ? trail.splice(i, 1)[0].from : parentOf(now); guards.forEach((g) => g(to)); show(key, to, 'back');
}
/** 系統的返回（餘溫的返回、手勢）：先退現在這一格，它沒有走過的地方才退最後動的那一格；都沒有就回 false */
export function backOnce() { const key = canBack() ? recent.peek()[0] : trail.at(-1)?.key; if (!key) return false; goBack(key); return true; }
// 瀏覽器的上一頁、下一頁。上一頁退的是「按返回的那一格」；它沒有走過的地方，才照瀏覽器的順序退最後動的那一格
function popped() {
  if (held || history.state?.n == null) return;                                    // 沒有編號：有人直接改了網址，交給 hashchange
  const left = at.state, by = at.n - step(), asked = want, { main } = panes.peek(), key = asked || recent.peek()[0]; want = null; if (!by) { at.state = history.state; return; }
  layers.leave?.(); if (by < 0) return forward(history.state, main);
  if (by > 1) { for (const t of trail.splice(-by).reverse()) if (t.key !== main) show(t.key, t.from, 'back'); dirs[main] = 'back'; return apply(); }   // 從瀏覽器的清單一次退好幾步
  const i = lastOf(key), t = trail.splice(i < 0 ? trail.length - 1 : i, 1)[0] || (left?.from ? left : null), own = !left?.key || left.key === main;
  if (!t || (t.key === main && own)) { dirs[main] = 'back'; return apply(); }
  if (!alive(t.key) || (asked && t.key !== asked)) { sync(); if (step() > 0) { want = asked; history.back(); } return; }                            // 那一格已經關了：這一步是空的，再往前
  show(t.key, t.from, 'back'); sync();
}
function forward(state, main) {
  const key = alive(state.key) ? state.key : main; if (key === main) { walked(main, at.hash); dirs[main] = 'in'; return apply(); }
  walked(key, panes.peek().side[key]); show(key, state.to, 'in'); sync();
}
const onMain = (hash) => { focusPane(panes.peek().main); go(hash, { replace: true, pane: 'main' }); };
export function switchTab(id) { const t = tabs.peek().find((x) => x.id === id); if (!t || id === activeTab.peek()) return; activeTab.value = id; keep(); onMain(t.hash); }
export function closeTab(id) {
  const list = tabs.peek(), i = list.findIndex((t) => t.id === id); if (i < 0) return;
  const rest = list.filter((t) => t.id !== id); if (!rest.length) rest.push({ id: 't' + shortId(5), hash: HOME });
  tabs.value = rest; if (activeTab.peek() === id) { const n = rest[Math.min(i, rest.length - 1)]; activeTab.value = n.id; onMain(n.hash); } keep();
}
const inTab = (hash) => tabs.peek().map((t) => (t.id === activeTab.peek() ? { ...t, hash } : t));
function apply() {
  const r = parseHash(location.hash || HOME);
  batch(() => { route.value = r; tabs.value = inTab(r.hash); });
  at = { hash: r.hash, n: step(), state: history.state }; keep();
}
if (typeof addEventListener === 'function') {
  at.hash = route.peek().hash; if (held) history.replaceState({ held: 1 }, '', at.hash); else if (history.state?.n == null) history.replaceState({ ...history.state, n: 0 }, '', at.hash); at.n = step(); at.state = history.state;
  // 面板開著時換掉網址，只換到面板那一格；面板關掉退回來時，底下那一格也要換成新的，不然會跳回舊的那一頁
  addEventListener('popstate', () => { if (swap) { history.replaceState(history.state, '', swap); if (!history.state?.ov) swap = null; } popped(); });
  addEventListener('hashchange', () => {
    if (!held && history.state?.n != null) return;                                   // 上一頁、下一頁：popstate 已經換好了
    const { main } = panes.peek(); if (location.hash !== at.hash) layers.leave?.();
    if (held && history.state?.held) { goBack(); return sync(); }                      // 瀏覽器自己倒退了一筆（有人直接改過網址才會有）：當成按了返回，照自己記的路退
    walked(main, at.hash); dirs[main] = 'in'; history.replaceState(held ? { held: 1 } : { ...history.state, n: at.n + 1, key: main, from: at.hash, to: location.hash }, ''); apply();   // 有人直接改了網址：補記成往前一步
  });
  // 站內連結（<a href="#/…">）也走 go()，走過的地方才記得住
  addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; const a = e.target.closest?.('a[href^="#/"]'); if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    e.preventDefault(); go(a.getAttribute('href'));
  });
  if (!tabs.peek().some((t) => t.id === activeTab.peek())) activeTab.value = tabs.peek()[0]?.id;
  tabs.value = inTab(at.hash);                                                       // 從連結打開時，分頁列要寫現在這一頁，不是上次關掉前那一頁
}

// 每一格畫面自己的導覽：模組裡一律用 usePane().go，不要直接改 location。id 是 'main' 或旁邊那幾格的代號
export const PaneCtx = createContext({ id: 'main', go, width: 1200, size: 'wide', back: goBack });
export const usePane = () => useContext(PaneCtx);
// 全螢幕的畫面（畫布、閱讀、專注）收起手機底欄與芝芝：在元件裡呼叫 useBare(true)，離開時自動還原
export const bare = signal(0);
export function useBare(on = true) { useEffect(() => { if (!on) return; bare.value = bare.peek() + 1; return () => { bare.value = Math.max(0, bare.peek() - 1); }; }, [on]); }
