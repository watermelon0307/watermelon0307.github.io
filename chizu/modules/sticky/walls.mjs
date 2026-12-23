// 換一面牆、開一面新的。每面牆的小圖照真的位置和顏色畫。
import { html, useState } from '../../core/lib.mjs';
import { sheet, Field, Input, Btn, Icon, Options, IconBtn, menu, prompt, cx, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { unionBoxes } from '../../canvas/geom.mjs';
import { walls, notesOn, newWall, wallHash, removeWall } from './data.mjs';
import { LOOKS, toneOf } from './look.mjs';
import { TEMPLATES, templateOf } from './templates.mjs';
import { MiniLook } from './mini.mjs';
import { isNight } from './paper.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
function WallMap({ zones, notes, look }) {
  const all = [...zones, ...notes], night = isNight(), box = unionBoxes(all.map((o) => ({ x: o.x, y: o.y, w: o.w, h: o.h }))), pad = box ? Math.max(box.w, box.h) * 0.07 + 30 : 0, b = box && { x: box.x - pad, y: box.y - pad, w: box.w + pad * 2, h: box.h + pad * 2 };
  return html`<span class=${cx('sw-map', night && 'is-night')} data-look=${look} aria-hidden="true"><i class="sw-back" />${b && html`<svg viewBox=${`${b.x} ${b.y} ${b.w} ${b.h}`}>${zones.map((z) => html`<rect key=${z.id} x=${z.x} y=${z.y} width=${z.w} height=${z.h} rx=${b.w / 60} fill=${z.data?.tint || '#9c9384'} opacity=".24" />`)}${notes.slice(0, 400).map((o) => html`<rect key=${o.id} x=${o.x} y=${o.y} width=${o.w} height=${o.h} rx=${look === 'swiss' ? 0 : b.w / 160} transform=${`rotate(${o.r || 0} ${o.x + o.w / 2} ${o.y + o.h / 2})`} fill=${look === 'swiss' ? o.color || '#FFD66B' : toneOf(o.look || look, o.color, night).solid} />`)}</svg>`}</span>`;
}
export const pickWall = (now) => sheet(({ close }) => html`<${Walls} now=${now} close=${close} />`, { title: '便利貼牆', size: 'l' });
function Walls({ now, close }) {
  const list = walls(), open = (w) => { close(); go(wallHash(w)); }, more = (e, w) => { e.stopPropagation(); menu(e.currentTarget, [{ label: '改名字', icon: 'pencil', run: async () => { const t = await prompt({ title: '牆的名字', value: w.title }); if (t?.trim()) store.update(w.id, { title: t.trim() }, { label: '改牆的名字' }); } }, list.length > 1 && { label: '刪除', icon: 'trash', danger: true, run: () => { removeWall(w); if (w.id === now?.id) { close(); go('#/sticky', { replace: true }); } } }]); };
  return html`<div class="sw-walls"><button type="button" class="sw-w is-new" onClick=${() => { close(); newWallSheet(); }}><span class="sw-map"><${Icon} n="plus" size=${26} /></span><b>新的牆</b><small>空白或用模板</small></button>${list.map((w) => { const notes = notesOn(w); return html`<div class=${cx('sw-w', w.id === now?.id && 'is-now')} key=${w.id}><button type="button" onClick=${() => open(w)}><${WallMap} zones=${(w.doc?.nodes || []).filter((n) => n.type === 'zone')} notes=${notes} look=${w.look || 'cream'} /><b>${titleOf(w)}</b><small>${w.projectId && store.get(w.projectId) ? titleOf(store.get(w.projectId)) + '・' : ''}${notes.length ? notes.length + ' 張' : '還沒貼'}</small></button><${IconBtn} n="ellipsis" size="s" label=${`「${titleOf(w)}」的更多動作`} onClick=${(e) => more(e, w)} /></div>`; })}</div>`;
}
/** 開一面新的牆：名字、版面、風格 */
export const newWallSheet = (init = {}) => sheet(({ close }) => html`<${NewWall} init=${init} close=${close} />`, { title: '新的牆', size: 'm' });
function NewWall({ init, close }) {
  const [title, setTitle] = useState(init.title || ''), [tpl, setTpl] = useState(init.template || 'blank'), [look, setLook] = useState(init.look || 'cream'), t = templateOf(tpl), night = isNight();
  const make = () => { const w = newWall({ title: title.trim() || (tpl === 'blank' ? '' : t.name), look, template: tpl, projectId: init.projectId || null, ...t.make() }); close(); go(wallHash(w)); };
  return html`<form class="sw-new" onSubmit=${(e) => { e.preventDefault(); make(); }}><${Field} label="名字"><${Input} value=${title} onInput=${setTitle} placeholder=${tpl === 'blank' ? '例如：新遊戲的點子' : t.name} maxlength=${40} /></${Field}><${Field} label="版面"><${Options} cols=${3} label="版面" value=${tpl} onChange=${setTpl} options=${TEMPLATES.map((x) => ({ v: x.id, label: x.name, icon: x.icon }))} /></${Field}><${Field} label="風格"><div class="sw-looks" role="radiogroup" aria-label="風格">${LOOKS.map((l) => html`<button type="button" role="radio" key=${l.id} aria-checked=${look === l.id} class=${look === l.id ? 'is-on' : ''} onClick=${() => setLook(l.id)}><${MiniLook} id=${l.id} night=${night} /><b>${l.name}</b></button>`)}</div></${Field}><${Btn} kind="primary" block type="submit">開一面牆</${Btn}></form>`;
}
