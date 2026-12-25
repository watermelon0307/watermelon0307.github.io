// 自訂側邊欄：長按或右鍵的選單，和「自訂側邊欄」那一張（設定裡也用同一張）。
import { html, useRef } from '../core/lib.mjs';
import { settings } from '../core/settings.mjs';
import { regSig } from '../core/registry.mjs';
import { go, openSplit } from '../core/router.mjs';
import { entry, entries, navTree, navItems, inNav, pinNav, dropNav, moveNav, moveSection, addSection, nameSection, dropSection, resetNav } from '../core/entries.mjs';
import { Icon, IconBtn, Btn } from '../core/ui/base.mjs';
import { menu, sheet, dialog, toast, prompt } from '../core/ui/overlay.mjs';
import { pickIcon } from '../core/ui/pickers.mjs';
import { useSort } from '../core/ui/sort.mjs';
import { cx, isTouch, isPhone } from '../core/ui/hooks.mjs';

// 小視窗：另開一個只有內容的小視窗，可以放在別的程式旁邊。平板和手機的瀏覽器不能這樣開，就不列
export const canMini = () => !isTouch.peek() && !isPhone.peek();
export function openMini(href) { const w = window.open(`${location.pathname}?mini${href}`, 'chizu-mini', `popup,width=380,height=600,left=${Math.max(0, screenX + outerWidth - 420)},top=${screenY + 80}`); if (!w) toast('瀏覽器擋住了新視窗，允許彈出視窗後再試', { tone: 'warn' }); }
const setIcon = (id, v) => settings.set('apps.icon', (o = {}) => { const n = { ...o }; if (v) n[id] = { ...n[id], icon: v }; else delete n[id]; return Object.keys(n).length ? n : undefined; });
// 自訂圖示：換圖案、換底色。側邊欄、應用中心、手機底欄用的是同一份
const TINTS = [['cheese', '起司黃'], ['caramel', '焦糖橘'], ['strawberry', '草莓粉'], ['taro', '芋泥紫'], ['sea', '海鹽藍'], ['matcha', '抹茶綠'], ['cocoa', '可可棕'], ['gray', '石灰']];
const patchIcon = (id, p) => settings.set('apps.icon', (o = {}) => { const v = { ...o[id], ...p }, n = { ...o }; for (const k of Object.keys(v)) if (!v[k]) delete v[k]; if (Object.keys(v).length) n[id] = v; else delete n[id]; return Object.keys(n).length ? n : undefined; });
function IconEdit({ id }) {
  const e = entry(id), own = settings.get('apps.icon', {})[id]; if (!e) return null;
  return html`<div class="sh-ie"><span class="sh-ie-i" style=${{ '--mts': `var(--${e.tint || 'gray'}-soft)`, '--mti': `var(--${e.tint || 'gray'}-ink)` }}><${Icon} n=${e.icon} /></span><${Btn} size="s" icon="shapes" onClick=${async (ev) => { const v = await pickIcon(ev.currentTarget, own?.icon); if (v !== undefined) patchIcon(id, { icon: v }); }}>選圖案</${Btn}>
    <div class="sh-ie-c" role="radiogroup" aria-label="底色">${TINTS.map(([t, n]) => html`<button type="button" role="radio" key=${t} aria-checked=${e.tint === t} aria-label=${n} title=${n} class=${e.tint === t ? 'is-on' : ''} style=${{ '--mts': `var(--${t})` }} onClick=${() => patchIcon(id, { tint: t })} />`)}</div>${own && html`<${Btn} size="s" kind="plain" onClick=${() => setIcon(id, null)}>恢復原本的</${Btn}>`}</div>`;
}
export const changeIcon = (at, e) => dialog(() => html`<${IconEdit} id=${e.id} />`, { title: `「${e.name}」的圖示` });
export function hide(e) { const old = settings.peek('nav.tree'); dropNav(e.id); toast(`「${e.name}」已從側邊欄隱藏`, { action: { label: '復原', run: () => settings.set('nav.tree', old) } }); }
export function pin(e) { pinNav(e.id); toast(`「${e.name}」已釘到側邊欄`, { icon: 'push-pin', action: { label: '復原', run: () => dropNav(e.id) } }); }
const newSection = async () => { const t = await prompt({ title: '新增分類', placeholder: '例如：學校、工作', ok: '新增' }); return t?.trim() ? addSection(t) : null; };
// 一個入口能做的事：側邊欄、應用中心、手機底欄共用
export const itemMenu = (at, e, { extra = [] } = {}) => menu(at, [
  extra.length && e.desc && { head: e.desc },
  ...(e.parts?.length > 1 ? [...e.hub.parts.map(([p, label]) => { const x = e.parts.find((y) => y.id === p); return x && { label, icon: x.icon, run: () => go(x.href) }; }), '-'] : []),
  { label: '在右邊並排打開', icon: 'square-split-horizontal', run: () => openSplit(e.href) }, { label: '在新分頁打開', icon: 'tabs', run: () => go(e.href, { tab: true }) }, canMini() && { label: '用小視窗打開', icon: 'picture-in-picture-2', run: () => openMini(e.href) }, '-',
  inNav(e.id) && !extra.length && { label: '移到分類', icon: 'folder-input', sub: [...navTree().map((s) => ({ label: s.name || '最上面', checked: s.items.includes(e.id), run: () => pinNav(e.id, s.id) })), { label: '新增分類', icon: 'plus', run: async () => { const id = await newSection(); if (id) pinNav(e.id, id); } }] },
  { label: '更換圖示', icon: 'shapes', run: () => changeIcon(at, e) },
  inNav(e.id) ? { label: '從側邊欄隱藏', icon: 'eye-slash', run: () => hide(e) } : { label: '釘到側邊欄', icon: 'push-pin', run: () => pin(e) }, ...extra
], { title: e.name });

// 底欄的一格：換成別的功能
export const barMenu = (at, e, put) => menu(at, [{ label: '換成別的', icon: 'replace', sub: entries().map((x) => ({ label: x.name, icon: x.icon, checked: x.id === e.id, run: () => put(x.id) })) }, { label: '更換圖示', icon: 'shapes', run: () => changeIcon(at, e) }, { label: '自訂底欄', icon: 'smartphone', run: () => go('#/settings/nav') }], { title: e.name });

// 還沒放進側邊欄的，按一個加一個
const rest = () => { const has = new Set(navTree().flatMap((s) => s.items)); return entries().filter((e) => !has.has(e.id)); };
export const addMenu = (at, sec) => menu(at, rest().map((e) => ({ label: e.name, icon: e.icon, run: () => pinNav(e.id, sec) })), { title: '加入功能' });
export function sectionMenu(ev, s) {
  const t = navTree(), i = t.findIndex((x) => x.id === s.id), first = t[0].name ? 0 : 1, at = ev.currentTarget; ev.preventDefault();
  return menu(ev.type === 'contextmenu' ? ev : at, [
    { label: '加入功能', icon: 'plus', run: () => addMenu(at, s.id) }, { label: '重新命名', icon: 'pencil', run: async () => { const v = await prompt({ title: '重新命名', value: s.name }); if (v?.trim()) nameSection(s.id, v); } },
    { label: '往上移', icon: 'arrow-up', disabled: i <= first, run: () => moveSection(s.id, i - 1) }, { label: '往下移', icon: 'arrow-down', disabled: i === t.length - 1, run: () => moveSection(s.id, i + 1) }, '-',
    { label: '新增分類', icon: 'folder-plus', run: newSection }, { label: '自訂側邊欄', icon: 'panel-left', run: () => openNavEdit() },
    { label: '刪除分類', icon: 'trash', danger: true, hint: s.items.length ? '功能會併到上一類' : '', run: () => { const old = settings.peek('nav.tree'); dropSection(s.id); toast(`已刪除「${s.name}」分類`, { action: { label: '復原', run: () => settings.set('nav.tree', old) } }); } }
  ], { title: s.name });
}

export const openNavEdit = () => sheet(() => html`<${NavEditor} />`, { title: '自訂側邊欄', size: 'm', center: true });
export function NavEditor() {
  regSig.value; const t = navTree(), root = useRef(), more = rest(); useSort(root, { lists: '.ne-l', handle: '.ne-grip', onSort: ({ id, to, index }) => moveNav(id, to, index) });
  return html`<div class="ne">
    <div ref=${root}>${t.map((s, i) => html`<section key=${s.id} data-zone><header>${s.name || i ? html`<input value=${s.name} maxlength="12" placeholder="未命名" aria-label="分類名稱" onChange=${(e) => nameSection(s.id, e.target.value)} />` : html`<b>最上面</b>`}<${IconBtn} n="plus" size="s" label=${`加到「${s.name || '最上面'}」`} onClick=${(e) => addMenu(e.currentTarget, s.id)} />${i > 0 && html`<${IconBtn} n="arrow-up" size="s" label=${`「${s.name}」往上移`} disabled=${i <= (t[0].name ? 0 : 1)} onClick=${() => moveSection(s.id, i - 1)} /><${IconBtn} n="arrow-down" size="s" label=${`「${s.name}」往下移`} disabled=${i === t.length - 1} onClick=${() => moveSection(s.id, i + 1)} /><${IconBtn} n="trash" size="s" label=${`刪除「${s.name}」分類`} onClick=${() => dropSection(s.id)} />`}</header>
      <div class="ne-l" data-list=${s.id}>${navItems(s).map((e, k, l) => html`<div class="ne-i" key=${e.id} data-id=${e.id}><button type="button" class="ne-grip" aria-label=${`拖曳「${e.name}」，或按上下鍵`} onKeyDown=${(ev) => { const d = { ArrowUp: -1, ArrowDown: 1 }[ev.key]; if (d && l[k + d]) { ev.preventDefault(); moveNav(e.id, s.id, k + d); } }}><${Icon} n="grip-vertical" /></button><button type="button" class="ne-ic" aria-label=${`更換「${e.name}」的圖示`} title="更換圖示" onClick=${(ev) => changeIcon(ev.currentTarget, e)}><${Icon} n=${e.icon} /></button><span>${e.name}</span><${IconBtn} n="eye-slash" size="s" label=${`隱藏「${e.name}」`} onClick=${() => hide(e)} /></div>`)}${!navItems(s).length && html`<p>拖功能進來</p>`}</div></section>`)}</div>
    <div class="ne-f"><${Btn} size="s" icon="folder-plus" onClick=${newSection}>新增分類</${Btn}><${Btn} size="s" kind="plain" onClick=${() => { const back = resetNav(); toast('已恢復預設側邊欄', { action: { label: '復原', run: back } }); }}>恢復預設</${Btn}></div>
    ${more.length > 0 && html`<h3>可以加入</h3><div class="ne-more">${more.map((e) => html`<button type="button" key=${e.id} class=${cx(e.hub && 'is-hub')} title=${e.desc} onClick=${() => pinNav(e.id)}><${Icon} n=${e.icon} /><span>${e.name}</span><${Icon} n="plus" /></button>`)}</div>`}</div>`;
}
export { entry };
