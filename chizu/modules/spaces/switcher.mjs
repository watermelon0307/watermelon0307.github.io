// 側欄最上面的空間切換鈕，和到處都叫得出來的空間選單。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { Icon, menu, toast, loadCSS, cx } from '../../core/ui.mjs';
import { spaces, nowSpace, nowId, switchTo, saveHere, restoreSaved, savedAt } from './space.mjs';
import { isShut } from './guard.mjs';
import { USUAL } from './presets.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const fail = (e) => toast(e.message, { tone: 'bad' });
export const enter = (id, o) => switchTo(id, o).catch(fail);
export const keep = (id = nowId()) => { const undo = saveHere(id); toast('存好了，隨時可以回到這個樣子', { icon: 'bookmark-check', undo }); };
export const goBackTo = async (id = nowId()) => { try { const undo = await restoreSaved(id); toast('回到上次存的樣子', { icon: 'history', undo }); } catch (e) { fail(e); } };
export const openSpaces = (anchor) => { const cur = nowId(); return menu(anchor, [...[USUAL, ...spaces()].map((s) => ({ label: s.title, icon: s.icon, checked: (s.id || null) === cur, hint: isShut(s) ? '上鎖' : '', run: () => enter(s.id) })), '-', { label: '把現在的樣子存起來', icon: 'bookmark-plus', run: () => keep() }, (savedAt(cur) || nowSpace().first) && { label: '還原上次存的樣子', icon: 'history', run: () => goBackTo() }, { label: '管理空間', icon: 'door-open', run: () => go('#/spaces') }].filter(Boolean), { title: '換個空間' }); };
export default function Switcher({ full }) {
  store.all('space'); const s = nowSpace();
  return html`<button type="button" class=${cx('sp-sw', full && 'is-full', !s.id && 'is-usual')} title=${`現在在「${s.title}」`} aria-label=${`空間：${s.title}，點一下換空間`} aria-haspopup="menu" onClick=${(e) => openSpaces(e.currentTarget)}><i style=${{ '--tc': s.color }}><${Icon} n=${s.icon || 'door-open'} /></i>${full && html`<span>${s.title}</span><${Icon} n="chevrons-up-down" />`}</button>`;
}
