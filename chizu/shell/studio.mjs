// 工作室：像 Flow、造物這種自己就是一整套工具的功能，進去之後側欄與手機底欄換成它自己的選單，不會同時出現兩排導覽。
//   const STUDIO = { id:'flow', name:'芝芝 Flow', sub:'自動化工作室', icon:'workflow', home:'#/flow',
//     items:[{ id:'home', label:'首頁', icon:'house', href:'#/flow', on:(route)=>true/false, badge }, '-', …], bar:['home','list','market','runs','settings'], action:{ label, icon, run } }
//   items 裡標 rest:true 的那一項，是手機底欄放不下的頁面的入口：人在那些頁面時，底欄亮這一項。
//   在工作室的每一頁外框裡呼叫 useStudio(STUDIO)；rail:true 時桌面側欄先收成窄條（畫布這種需要寬度的頁面）。
import { html, signal, useEffect, useRef } from '../core/lib.mjs';
import { settings } from '../core/settings.mjs';
import { route, go as goAny, usePane, HOME } from '../core/router.mjs';
import { Icon, IconBtn } from '../core/ui/base.mjs';
import { cx } from '../core/ui/hooks.mjs';
import { wide, navTight } from './state.mjs';

const go = (hash) => goAny(hash, { pane: 'main' });                               // 這裡的選單是主畫面那一格的，分割時也只換那一格

export const studio = signal(null);                                                // { ...def, rail }
export function useStudio(def, { rail = false } = {}) {
  const main = usePane().id === 'main';                                            // 並排的那一格不換側欄
  useEffect(() => { if (!main) return; const v = { ...def, rail }; studio.value = v; return () => { setTimeout(() => { if (studio.peek() === v) studio.value = null; }); }; }, [main, def, rail]);
  return main;
}
const isOn = (it, r) => (it.on ? it.on(r) : r.hash.split('?')[0] === it.href);
const jump = (href) => (e) => { if (e.metaKey || e.ctrlKey || e.button) return; e.preventDefault(); go(href); };
const badge = (it) => { const n = typeof it.badge === 'function' ? it.badge() : it.badge; return n ? html`<b>${n > 99 ? '99+' : n}</b>` : null; };
// 按「回到芝芝」回到進工作室之前的那一頁
let before = HOME; const isStudio = (h) => studio.peek() && h.startsWith(studio.peek().home);
export const noteBefore = (h) => { if (!isStudio(h)) before = h; };
const leave = () => go(before || HOME);

export function StudioNav({ foot }) {
  const s = studio.value, r = route.value, key = `studio.${s.id}.full`, full = wide.value && !navTight.value && !(s.rail && settings.get(key + '.rail', false) !== true) && settings.get(key, true), list = useRef();
  const flip = () => (s.rail ? settings.set(key + '.rail', !full) : settings.set(key, !full));
  return html`<nav class=${cx('sh-nav is-studio', full ? 'is-full' : 'is-rail')} aria-label=${s.name}>
    <header class="sh-brand"><button type="button" class="sh-logo" onClick=${() => go(s.home)} aria-label=${s.name + '首頁'}><span class="sh-st"><${Icon} n=${s.icon} /></span>${full && html`<span><b>${s.name}</b><small>${s.sub}</small></span>`}</button>${wide.value && html`<${IconBtn} n="sidebar-simple" label=${full ? '收合側欄' : '展開側欄'} onClick=${flip} />`}</header>
    <button type="button" class="sh-it sh-leave" onClick=${leave} title="回到芝芝"><${Icon} n="arrow-left" /><span>回到芝芝</span></button>
    ${s.action && html`<div class="sh-do"><button type="button" class=${cx('cz-btn is-primary sz-m sh-act', !full && 'is-icon')} onClick=${s.action.run} title=${s.action.label} aria-label=${s.action.label}><${Icon} n=${s.action.icon} />${full && html`<span>${s.action.label}</span>`}</button></div>`}
    <div class="sh-list cz-scroll" ref=${list}>${s.items.map((it, i) => (it === '-' ? html`<hr key=${'h' + i} />` : html`<a key=${it.id} href=${it.href} class=${cx('sh-it', isOn(it, r) && 'is-on')} aria-current=${isOn(it, r) ? 'page' : undefined} title=${full ? undefined : it.label} onClick=${jump(it.href)}><${Icon} n=${it.icon} /><span>${it.label}</span>${badge(it)}</a>`))}</div>
    ${foot?.(full)}</nav>`;
}
export function StudioBar() {
  const s = studio.value, r = route.value, list = s.bar.map((id) => s.items.find((x) => x.id === id)).filter(Boolean), at = list.find((x) => isOn(x, r)) || list.find((x) => x.rest);
  return html`<nav class="sh-bar cz-glass is-studio" aria-label=${s.name}><div class="sh-bar-r">${list.map((it) => html`<a key=${it.id} href=${it.href} class=${cx(it === at && 'is-on')} aria-current=${it === at ? 'page' : undefined} onClick=${(e) => { e.preventDefault(); if (it === at && r.hash === it.href) document.querySelector('.sh-pane .cz-pb')?.scrollTo({ top: 0, behavior: 'smooth' }); else go(it.href); }}><i><${Icon} n=${it.icon} />${badge(it)}</i><span>${it.short || it.label}</span></a>`)}</div></nav>`;
}
// 手機的工作室頁面左上角放這顆，才回得去
export const StudioBack = () => html`<${IconBtn} n="arrow-left" label="回到芝芝" onClick=${leave} />`;
