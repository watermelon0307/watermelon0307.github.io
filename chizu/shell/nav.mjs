// 導覽：桌面側欄（可收成窄條）、手機底欄、分頁列。放哪些功能由使用者決定（釘選）。
import { html, useState, useRef } from '../core/lib.mjs';
import { modules, moduleList, isOn, GROUPS, slotList, regSig } from '../core/registry.mjs';
import { settings } from '../core/settings.mjs';
import { store, saveState } from '../core/store.mjs';
import { route, here, go, link, tabs, activeTab, switchTab, closeTab, openSplit, spotFor, split, HOME } from '../core/router.mjs';
import { splitMenu, pageInfo } from './split.mjs';
import { me, coins, readCoins, openWarmth, inShell, leave } from '../core/account.mjs';
import { Icon, IconBtn, Kbd, Avatar, Dot } from '../core/ui/base.mjs';
import { menu, toast } from '../core/ui/overlay.mjs';
import { useSort, moveIn } from '../core/ui/sort.mjs';
import { cx, showKey, usePress } from '../core/ui/hooks.mjs';
import { navFull, wide, aiHere, showAI, online, update } from './state.mjs';
import { openPalette } from './palette.mjs';
import { openCapture } from './capture.mjs';
import { Slot } from './slot.mjs';
import { AskLine } from './ask.mjs';
import { Face } from '../core/ui/face.mjs';
import { openLook, lookName } from '../core/ui/look.mjs';

const PINS = ['today', 'inbox', 'tasks', 'calendar', 'notes', 'projects', 'journal'];
export const pins = () => settings.get('nav.pins', PINS).filter((id) => modules.has(id) && isOn(id));
export const isPinned = (id) => settings.get('nav.pins', PINS).includes(id);
export const togglePin = (id) => settings.set('nav.pins', (v = PINS) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
// 還沒分割、高度也夠的時候，多給一個「在下面打開」
const below = (hash) => (!split.peek() && spotFor('bottom') ? [{ label: '在下面並排打開', icon: 'rows-2', run: () => openSplit(hash, 'bottom') }] : []);
const itemMenu = (id) => (at) => { const m = modules.get(id); return menu(at, [{ label: '在右邊並排打開', icon: 'square-split-horizontal', run: () => openSplit(link(id)) }, ...below(link(id)), { label: '在新分頁打開', icon: 'tabs', run: () => go(link(id), { tab: true }) }, '-', { label: isPinned(id) ? '從側欄移除' : '釘在側欄', icon: 'push-pin', run: () => togglePin(id) }], { title: m?.name }); };
function Item({ id, full, badge }) {
  const m = modules.get(id), on = here.value.id === id, press = usePress(itemMenu(id));
  return html`<a href=${link(id)} class=${cx('sh-it', on && 'is-on')} data-id=${id} aria-current=${on ? 'page' : undefined} title=${full ? undefined : m.name} style=${m.tint ? { '--mt': `var(--${m.tint})`, '--mts': `var(--${m.tint}-soft)` } : undefined} ...${press} onClick=${(e) => { if (e.metaKey || e.ctrlKey || e.button) return; press.onClick(e); if (e.defaultPrevented) return; e.preventDefault(); go(link(id)); }}><${Icon} n=${m.icon} /><span>${m.name}</span>${badge ? html`<b>${badge > 99 ? '99+' : badge}</b>` : null}</a>`;
}
const badgeOf = (id) => { const f = modules.get(id)?.badge; try { return f ? f() : 0; } catch { return 0; } };

// 側欄最下面：帳號、外觀、設定（工作室的側欄也用這一塊）
export const NavFoot = ({ full, u = me.value }) => html`<footer class="sh-foot">${update.value && html`<button type="button" class="sh-new" onClick=${() => update.value()}><${Icon} n="arrow-clockwise" />${full && html`<span>有新版本，按這裡更新</span>`}</button>`}
      <button type="button" class="sh-me" onClick=${(e) => accountMenu(e)}><${Avatar} name=${settings.get('me.name') || u.name || '我'} src=${settings.get('me.avatar')} size=${28} />${full && html`<span><b>${settings.get('me.name') || (u.signedIn ? u.name || '餘溫帳號' : '尚未登入')}</b><${SaveLine} /></span>`}</button><${IconBtn} n="palette" label="切換外觀" onClick=${openLook} />${full && html`<${IconBtn} n="settings" label="設定" onClick=${() => go('#/settings')} />`}</footer>`;
export function Sidebar() {
  regSig.value; const full = navFull.value, list = pins(), sort = useRef(); useSort(sort, { onSort: ({ id, index }) => settings.set('nav.pins', [...moveIn(pins(), id, index), ...settings.peek('nav.pins', PINS).filter((i) => !pins().includes(i))]) });
  const open = settings.get('nav.groups', []), groups = GROUPS.map(([g, name]) => [g, name, moduleList().filter((m) => m.group === g && isOn(m.id) && !isPinned(m.id) && !m.noNav)]).filter(([, , l]) => l.length);
  return html`<nav class=${cx('sh-nav', full ? 'is-full' : 'is-rail')} aria-label="主選單">
    <header class="sh-brand"><button type="button" class="sh-logo" onClick=${() => go(HOME)} aria-label="回今日">${slotList('brand').length ? html`<${Slot} at="brand" class="sh-mk" full=${full} />` : html`<${Face} size=${30} />`}${full && html`<span><b>芝芝</b><small>CHIZU</small></span>`}</button>${full && tabs.value.length < 2 && !split.value && html`<${IconBtn} n="square-split-horizontal" label="分割畫面" aria-haspopup="menu" onClick=${(e) => menu(e.currentTarget, splitMenu(), { title: '分割畫面' })} />`}<${IconBtn} n="sidebar-simple" label=${full ? '收合側欄' : '展開側欄'} onClick=${() => settings.set('nav.full', !full)} /></header>
    ${inShell() && html`<button type="button" class="sh-it sh-leave" onClick=${leave} title="回餘溫"><${Icon} n="arrow-left" /><span>回餘溫</span></button>`}
    <${Slot} at="nav" full=${full} />
    <div class="sh-do"><button type="button" class="sh-find" onClick=${() => openPalette()} title="搜尋或輸入指令" aria-label="搜尋或輸入指令"><${Icon} n="magnifying-glass" />${full && html`<span>搜尋</span><${Kbd}>${showKey('mod+k')}</${Kbd}>`}</button><button type="button" class="sh-plus" onClick=${() => openCapture()} title=${`記下新的東西（${showKey('alt+n')}）`} aria-label="記下新的東西"><${Icon} n="plus" /></button></div>
    <div class="sh-list cz-scroll">
      <div class="sh-pins" ref=${sort} data-list="pins">${list.map((id) => html`<${Item} key=${id} id=${id} full=${full} badge=${badgeOf(id)} />`)}</div>
      <${Slot} at="pins" full=${full} />
      ${full && groups.map(([g, name, l]) => { const on = open.includes(g) || l.some((m) => m.id === here.value.id); return html`<div class=${cx('sh-group', on && 'is-open')} key=${g}><button type="button" aria-expanded=${on} onClick=${() => settings.set('nav.groups', (v = []) => (v.includes(g) ? v.filter((x) => x !== g) : [...v, g]))}><${Icon} n="caret-right" />${name}<small>${l.length}</small></button>${on && html`<div>${l.map((m) => html`<${Item} key=${m.id} id=${m.id} full=${full} badge=${badgeOf(m.id)} />`)}</div>`}</div>`; })}
      <a href="#/apps" class=${cx('sh-it is-all', here.value.id === 'apps' && 'is-on')} title="全部功能" onClick=${(e) => { e.preventDefault(); go('#/apps'); }}><${Icon} n="squares-four" /><span>全部功能</span></a>
    </div>
    <${NavFoot} full=${full} />
  </nav>`;
}
// 打開選單時才去問餘額，問到了就換成數字
const CoinWord = () => (coins.value == null ? '虹幣與方案' : `虹幣 ${coins.value.toLocaleString('en-US')}`);
export function accountMenu(e) {
  const u = me.peek(); if (u.signedIn && online.peek()) readCoins().catch(() => {});
  return menu(e, [u.signedIn ? { label: html`<${CoinWord} />`, icon: 'coins', run: () => openWarmth('Store.html') } : { label: '用餘溫帳號登入', icon: 'sign-in', run: () => openWarmth(), hint: '官方 AI 需要登入' }, { label: '備份與同步', icon: 'cloud-arrow-up', run: () => go('#/sync') }, { label: '切換外觀', icon: 'palette', hint: lookName(), run: openLook }, { label: '設定', icon: 'settings', run: () => go('#/settings') }, '-', { label: '復原', icon: 'arrow-u-up-left', keys: 'mod+z', disabled: !store.canUndo(), run: () => { const l = store.undo(); if (l) toast('已復原：' + l); } }, { label: '重做', icon: 'arrow-u-up-right', keys: 'mod+shift+z', disabled: !store.canRedo(), run: () => { const l = store.redo(); if (l) toast('已重做：' + l); } }], { title: u.signedIn ? u.name : '這台裝置上的芝芝' });
}
// 存檔與連線狀態，只在需要注意時變色
export function SaveLine() { const s = saveState.value; return html`<small class=${cx('sh-save', s === 'error' && 'is-bad')}>${s === 'error' ? '有東西沒存進去' : s === 'saving' ? '儲存中' : online.value ? '已存在這台裝置' : '離線中，照常可用'}</small>`; }

// 手機底欄：四個常用＋中間的加號
const BAR = ['today', 'notes', 'calendar', 'apps'];
export const barItems = () => { const v = settings.get('nav.bar', BAR).filter((id) => modules.has(id) && isOn(id)); for (const x of BAR) if (v.length < 4 && !v.includes(x) && modules.has(x)) v.push(x); return v.slice(0, 4); };
export function BottomBar({ asking }) {
  regSig.value; const l = barItems(), cell = (id) => { const m = modules.get(id), on = route.value.id === id; return html`<a key=${id} href=${link(id)} class=${cx(on && 'is-on')} aria-current=${on ? 'page' : undefined} onClick=${(e) => { e.preventDefault(); if (on) { document.querySelector('.sh-pane .cz-pb')?.scrollTo({ top: 0, behavior: 'smooth' }); if (route.peek().path.length) go(link(id)); } else go(link(id)); }}><i><${Icon} n=${m.icon} /></i><span>${id === 'apps' ? '全部' : m.name}</span></a>`; };
  return html`<nav class="sh-bar cz-glass" aria-label="主選單">${asking && html`<${AskLine} />`}<div class="sh-bar-r">${l.slice(0, 2).map(cell)}<button type="button" class="sh-plus" aria-label="記下新的東西" onClick=${() => openCapture()} onContextMenu=${(e) => { e.preventDefault(); showAI(true); }}><${Icon} n="plus" /></button>${l.slice(2).map(cell)}</div></nav>`;
}

// 分頁列（桌面）
export function TopBar() {
  regSig.value; store.count('note'); const l = tabs.value, sort = useRef(); useSort(sort, { onSort: ({ id, index }) => { tabs.value = moveIn(tabs.peek(), id, index); settings.set('tabs', tabs.peek()); } });
  return html`<div class="sh-top"><div class="sh-tabs" role="tablist" ref=${sort} data-list="tabs" data-axis="x">${l.map((t) => { const on = t.id === activeTab.value, i = pageInfo(t.hash); return html`<div key=${t.id} data-id=${t.id} class=${cx('sh-tab', on && 'is-on')} onAuxClick=${(e) => { if (e.button === 1) { e.preventDefault(); closeTab(t.id); } }}><button type="button" role="tab" aria-selected=${on} title=${i.title} onClick=${() => switchTab(t.id)} onContextMenu=${(e) => { e.preventDefault(); menu({ x: e.clientX, y: e.clientY }, [{ label: '在右邊並排打開', icon: 'square-split-horizontal', run: () => openSplit(t.hash) }, ...below(t.hash), { label: '再開一個相同的分頁', icon: 'copy', run: () => go(t.hash, { tab: true }) }, '-', { label: '關閉其他分頁', icon: 'x', disabled: l.length < 2, run: () => { switchTab(t.id); l.filter((x) => x.id !== t.id).forEach((x) => closeTab(x.id)); } }]); }}><${Icon} n=${i.icon} /><span>${i.title}</span></button>${l.length > 1 && html`<button type="button" class="sh-tab-x" aria-label=${`關閉「${i.title}」`} onClick=${() => closeTab(t.id)}><${Icon} n="x" /></button>`}</div>`; })}<${IconBtn} n="plus" label="新分頁" size="s" onClick=${() => go(HOME, { tab: true })} /></div>
    <${Slot} at="status" />
    <div class="sh-top-a"><${IconBtn} n="plus-circle" label=${`記下新的東西（${showKey('mod+shift+n')}）`} onClick=${() => openCapture()} /><${IconBtn} n="square-split-horizontal" label="分割畫面" aria-haspopup="menu" on=${!!split.value} onClick=${(e) => menu(e.currentTarget, splitMenu(), { title: '分割畫面' })} /><${IconBtn} n="cat" label="芝芝" on=${aiHere.value} onClick=${() => showAI()} /></div></div>`;
}
