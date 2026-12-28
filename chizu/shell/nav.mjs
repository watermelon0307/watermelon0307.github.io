// 導覽：側邊欄（完整、精簡、沉浸，分類與拖曳）、手機底欄、分頁列。擺哪些功能由使用者決定，資料在 core/entries.mjs。
import { html, useRef, useEffect } from '../core/lib.mjs';
import { modules, titleOf, iconOf, slotList, regSig } from '../core/registry.mjs';
import { entry, navTree, navItems, moveNav, moveSection, isAt, hubAt } from '../core/entries.mjs';
import { settings } from '../core/settings.mjs';
import { store, saveState } from '../core/store.mjs';
import { route, go, tabs, activeTab, switchTab, closeTab, openSplit, closeSplit, split, parseHash, HOME } from '../core/router.mjs';
import { me, coins, openWarmth } from '../core/account.mjs';
import { Icon, IconBtn, Kbd, Avatar } from '../core/ui/base.mjs';
import { menu, toast } from '../core/ui/overlay.mjs';
import { useSort, moveIn } from '../core/ui/sort.mjs';
import { cx, showKey, usePress } from '../core/ui/hooks.mjs';
import { booting, navFull, navOver, navMode, navKept, setNav, flipNav, NAV_MODES, phone, tiny, solo, aiHere, callAI, online, syncNote, update } from './state.mjs';
import { openPalette } from './palette.mjs';
import { openCapture, quickKeys } from './capture.mjs';
import { itemMenu, sectionMenu, openNavEdit, barMenu } from './nav-edit.mjs';
import { studio } from './studio.mjs';
import { Slot } from './slot.mjs';
import { leave, headStart } from '../core/ui/layout.mjs';
import { AskLine } from './ask.mjs';
import { toggleAI } from './ai.mjs';
import { Face } from '../core/ui/face.mjs';
import { openLook, lookName } from '../core/ui/look.mjs';

const badgeOf = (e) => { const f = !e.object && !e.hub && modules.get(e.id)?.badge; try { return f ? f() : 0; } catch { return 0; } };
const jump = (href, press) => (e) => { if (e.metaKey || e.ctrlKey || e.button) return; press?.onClick(e); if (e.defaultPrevented) return; e.preventDefault(); navOver.value = ''; go(href); };
function Item({ e, full, on }) {
  const press = usePress((at) => itemMenu(at, e)), n = badgeOf(e);
  return html`<a href=${e.href} class=${cx('sh-it', on && 'is-on')} data-id=${e.id} aria-current=${on ? 'page' : undefined} title=${full ? undefined : e.name} ...${press} onClick=${jump(e.href, press)}><${Icon} n=${e.icon} /><span>${full ? e.name : e.short}</span>${n ? html`<b>${n > 99 ? '99+' : n}</b>` : null}</a>`;
}
// 三種樣子的選單：側邊欄右上角那顆按右鍵或長按，「我的帳號」裡也有
export const modeItems = () => NAV_MODES.map((m) => ({ label: m.label, icon: m.icon, checked: navKept.peek() === m.v, run: () => setNav(m.v) }));
// 側邊欄收起來時，標題左邊打開它的那一顆
export function NavBtn() {
  const small = phone.value || tiny.value; if (navMode.value !== 'hide' || solo || studio.value) return null;
  return html`<${IconBtn} n=${small ? 'menu' : 'sidebar-simple'} label="打開選單" class="cz-ph-nav" aria-expanded=${!!navOver.value} onClick=${() => { navOver.value = 'drawer'; }} />`;
}
headStart.value = NavBtn;
function NavFlip({ over, full }) {
  const press = usePress((at) => menu(at, modeItems(), { title: '側邊欄' }), over ? () => setNav('full') : flipNav);
  if (over && (phone.value || tiny.value)) return html`<${IconBtn} n="x" size="s" label="關閉選單" onClick=${() => { navOver.value = ''; }} />`;
  return html`<${IconBtn} n=${over ? 'push-pin' : 'sidebar-simple'} size="s" label=${over ? '固定側邊欄' : full ? '收合側邊欄' : '展開側邊欄'} ...${press} />`;
}
// 亮哪一個：正好是這一頁的最優先，其次同一個模組，再來是包著它的那一組
const lit = (l, r) => { let best = null, top = 0; for (const e of l) { const k = isAt(e, r) ? (e.hub ? 1 : 3) : !e.hub && !e.object && e.id === r.id && hubAt(r) ? 2 : 0; if (k > top) { top = k; best = e.id; } } return best; };

// 側邊欄最下面：帳號、外觀、設定（工作室的側邊欄也用這一塊）
export const NavFoot = ({ full, u = me.value }) => html`<footer class="sh-foot">${update.value && html`<button type="button" class="sh-new" title="更新" onClick=${() => update.value()}><${Icon} n="arrow-clockwise" />${full && html`<span>有新版本，按這裡更新</span>`}</button>`}
      <button type="button" class="sh-me" title="我的帳號" onClick=${(e) => accountMenu(e)}><${Avatar} name=${u.name || '我'} size=${28} />${full && html`<span><b>${u.signedIn && u.name ? u.name : '我的帳號'}</b><${SaveLine} /></span>`}</button>${full && html`<${IconBtn} n="settings" label="設定" onClick=${() => { navOver.value = ''; go('#/settings'); }} />`}</footer>`;
export function Sidebar({ over }) {
  regSig.value; const full = over || navFull.value, r = route.value, tree = navTree().map((s) => ({ ...s, l: navItems(s) })), shut = settings.get('nav.shut', []), on = lit(tree.flatMap((s) => s.l), r), root = useRef(), secs = useRef();
  useSort(root, { lists: '.sh-sec-l', skip: '.sh-sec-h,input', onSort: ({ id, to, index }) => moveNav(id, to, index) }); useSort(secs, { handle: '.sh-sec-h', hold: true, onSort: ({ id, index }) => moveSection(id, Math.max(index, tree[0].name ? 0 : 1)) });
  useEffect(() => { if (!over) return; const h = (e) => { if (e.key === 'Escape') navOver.value = ''; }; addEventListener('keydown', h); return () => removeEventListener('keydown', h); }, []);
  const flip = (id) => settings.set('nav.shut', (v = []) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
  return html`<nav class=${cx('sh-nav', full ? 'is-full' : 'is-rail', over && 'is-' + over)} aria-label="主選單">
    ${leave.value && html`<button type="button" class="sh-leave" onClick=${() => leave.value()} title="回餘溫" aria-label="回餘溫"><${Icon} n="caret-left" />${full && html`<span>餘溫</span>`}</button>`}<header class="sh-brand"><button type="button" class="sh-logo" onClick=${() => { navOver.value = ''; go(HOME); }} aria-label="回今日">${slotList('brand').length ? html`<${Slot} at="brand" class="sh-mk" full=${full} />` : html`<${Face} size=${34} />`}${full && html`<span><b>芝芝<i>CHIZU</i></b><small>你的生活管理助手</small></span>`}</button><${NavFlip} over=${over} full=${full} /></header>
    <${Slot} at="nav" full=${full} />
    <div class="sh-do"><button type="button" class="sh-find" onClick=${() => openPalette()} title="搜尋任何內容" aria-label="搜尋任何內容"><${Icon} n="magnifying-glass" />${full && html`<span>搜尋任何內容</span><${Kbd}>${showKey('mod+k')}</${Kbd}>`}</button><button type="button" class="sh-plus" onClick=${() => { navOver.value = ''; openCapture(); }} title=${`快速建立（${showKey(quickKeys[0])}）`} aria-label="快速建立"><${Icon} n="plus" /></button></div>
    <div class="sh-list cz-scroll" ref=${root}><div ref=${secs} data-list="secs">${tree.map((s) => { const closed = full && s.name && shut.includes(s.id), press = s.name && ((e) => sectionMenu(e, s)); return html`<section key=${s.id} class=${cx('sh-sec', closed && 'is-shut')} data-id=${s.id} data-zone>${s.name && full && html`<header class="sh-sec-h" onContextMenu=${press}><button type="button" aria-expanded=${!closed} onClick=${() => flip(s.id)}><span>${s.name}</span><${Icon} n="caret-down" /></button><${IconBtn} n="dots-three" size="s" label=${`「${s.name}」的更多`} onClick=${press} /></header>`}${!closed && html`<div class="sh-sec-l" data-list=${s.id}>${s.l.map((e) => html`<${Item} key=${e.id} e=${e} full=${full} on=${e.id === on} />`)}${full && s.name && !s.l.length && html`<p class="sh-sec-0">拖功能進來</p>`}</div>`}</section>`; })}</div></div>
    <${NavFoot} full=${full} />
  </nav>`;
}
// 帳號選單：不常用的系統功能都收在這裡，不佔側邊欄
export function accountMenu(e) {
  const u = me.peek(), to = (id) => { const x = entry(id); return x && { label: x.name, icon: x.icon, hint: id === 'h:look' ? lookName() : x.desc, run: () => { navOver.value = ''; go(x.href); } }; };
  return menu(e, [u.signedIn ? { label: coins.peek() == null ? '虹幣與方案' : `虹幣 ${coins.peek()}`, icon: 'coins', run: () => openWarmth('Store.html') } : { label: '登入餘溫帳號', icon: 'sign-in', run: () => openWarmth(), hint: '官方 AI 需要登入' }, '-', to('h:look'), to('h:data'), to('h:shop'), { label: '側邊欄', icon: 'panel-left', sub: [...modeItems(), '-', { label: '自訂側邊欄', icon: 'sliders-horizontal', run: () => openNavEdit() }] }, { label: '切換外觀', icon: 'sun-moon', run: openLook }, { label: '設定', icon: 'settings', run: () => { navOver.value = ''; go('#/settings'); } }, '-', { label: '復原', icon: 'arrow-u-up-left', keys: 'mod+z', disabled: !store.canUndo(), run: () => { const l = store.undo(); if (l) toast('已復原：' + l); } }, { label: '重做', icon: 'arrow-u-up-right', keys: 'mod+shift+z', disabled: !store.canRedo(), run: () => { const l = store.redo(); if (l) toast('已重做：' + l); } }], { title: u.signedIn && u.name ? u.name : '我的帳號' });
}
// 存檔與連線狀態，只在需要注意時變色
export function SaveLine() { const s = saveState.value, y = syncNote.value; return html`<small class=${cx('sh-save', (s === 'error' || (y?.bad && s !== 'saving')) && 'is-bad')}>${s === 'error' ? '有東西沒存進去' : s === 'saving' ? '儲存中' : online.value ? y?.text || '本機儲存' : '離線中，照常可用'}</small>`; }

// 手機底欄：四格＋中間的「建立」。每一格都能換；其他功能在標題左邊的抽屜
// 首頁先可用，應用與我的常常還在下載。固定四個位置，點擊可讓路由優先載入該頁。
const FIRST = new Map([
  ['today', ['今日', 'sun']], ['calendar', ['日程', 'calendar-dots']],
  ['apps', ['應用', 'squares-four']], ['me', ['我的', 'user-round']]
]);
const BAR = [...FIRST.keys()];
function barEntry(id) {
  const e = entry(id);
  if (e || !booting.value || modules.has(id)) return e;
  if (id !== 'today' && id !== 'apps' && id !== 'me' && settings.get('modules.off', []).includes(id)) return null;
  const target = FIRST.get(id);
  // 自訂入口的網址要等模組註冊。保留原位，避免「＋」左右跳動或誤點其他工具。
  if (!target) return { id, pending: true, icon: 'dots-three', short: '載入中' };
  const [short, icon] = target;
  return { id, short, icon, href: '#/' + id };
}
export const barItems = () => {
  const v = settings.get('nav.bar', BAR).map(barEntry).filter(Boolean);
  for (const id of BAR) {
    if (v.length >= 4) break;
    if (v.some(e => e.id === id)) continue;
    const e = barEntry(id);
    if (e) v.push(e);
  }
  return v.slice(0, 4);
};
export const setBar = (i, id) => { const n = barItems().map((b) => b.id), had = n.indexOf(id); if (had >= 0) n[had] = n[i]; n[i] = id; settings.set('nav.bar', n.join() === BAR.join() ? undefined : n); };
function Cell({ e, i, on }) {
  const press = usePress((at) => barMenu(at, e, (id) => setBar(i, id)), (ev) => { ev.preventDefault(); if (on) { document.querySelector('.sh-pane .cz-pb')?.scrollTo({ top: 0, behavior: 'smooth' }); if (route.peek().hash !== e.href) go(e.href); } else go(e.href); });
  if (e.pending) return html`<a aria-disabled="true" aria-busy="true"><i><${Icon} n=${e.icon} /></i><span>${e.short}</span></a>`;
  return html`<a href=${e.href} class=${cx(on && 'is-on')} aria-current=${on ? 'page' : undefined} ...${press}><i><${Icon} n=${e.icon} /></i><span>${e.short}</span></a>`;
}
export function BottomBar({ asking }) {
  regSig.value; const l = barItems(), at = lit(l, route.value), cell = (e, i) => html`<${Cell} key=${e.id} e=${e} i=${i} on=${e.id === at} />`, plus = usePress(() => callAI(), () => openCapture());
  return html`<nav class="sh-bar cz-glass" aria-label="主選單">${asking && html`<${AskLine} />`}<div class="sh-bar-r">${l.slice(0, 2).map(cell)}<button type="button" class="sh-plus" aria-label="快速建立" ...${plus}><${Icon} n="plus" /></button>${l.slice(2).map((e, i) => cell(e, i + 2))}</div></nav>`;
}

// 分頁列（桌面）
const tabInfo = (hash) => { const r = parseHash(hash), m = modules.get(r.id), o = r.path.map((p) => store.peek(p)).find(Boolean); return { icon: o ? iconOf(o) : m?.icon || 'cat', title: o ? titleOf(o) : m?.name || '芝芝' }; };
export function TopBar() {
  regSig.value; store.count('note'); const l = tabs.value, sort = useRef(); useSort(sort, { onSort: ({ id, index }) => { tabs.value = moveIn(tabs.peek(), id, index); settings.set('tabs', tabs.peek()); } });
  return html`<div class="sh-top"><div class="sh-tabs" role="tablist" ref=${sort} data-list="tabs" data-axis="x">${l.map((t) => { const on = t.id === activeTab.value, i = tabInfo(t.hash); return html`<div key=${t.id} data-id=${t.id} class=${cx('sh-tab', on && 'is-on')} onAuxClick=${(e) => { if (e.button === 1) { e.preventDefault(); closeTab(t.id); } }}><button type="button" role="tab" aria-selected=${on} title=${i.title} onClick=${() => switchTab(t.id)} onContextMenu=${(e) => { e.preventDefault(); menu({ x: e.clientX, y: e.clientY }, [{ label: '在右邊並排打開', icon: 'square-split-horizontal', run: () => openSplit(t.hash) }, { label: '再開一個相同的分頁', icon: 'copy', run: () => go(t.hash, { tab: true }) }, '-', { label: '關閉其他分頁', icon: 'x', disabled: l.length < 2, run: () => { switchTab(t.id); l.filter((x) => x.id !== t.id).forEach((x) => closeTab(x.id)); } }]); }}><${Icon} n=${i.icon} /><span>${i.title}</span></button>${l.length > 1 && html`<button type="button" class="sh-tab-x" aria-label=${`關閉「${i.title}」`} onClick=${() => closeTab(t.id)}><${Icon} n="x" /></button>`}</div>`; })}<${IconBtn} n="plus" label="新分頁" size="s" onClick=${() => go(HOME, { tab: true })} /></div>
    <${Slot} at="status" />
    <div class="sh-top-a"><${IconBtn} n="plus-circle" label=${`快速建立（${showKey(quickKeys[0])}）`} onClick=${() => openCapture()} /><${IconBtn} n="square-split-horizontal" label=${split.value ? '關閉並排' : '左右並排'} on=${!!split.value} onClick=${() => (split.peek() ? closeSplit() : openSplit(route.peek().hash))} /><${IconBtn} n="cat" label="芝芝" on=${aiHere.value} onClick=${() => toggleAI()} /></div></div>`;
}
