// Live2D 角色的調整：大小、位置，和芝芝的每一種樣子各配哪個動作、哪個表情。改了馬上在左邊演一次。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Field, Slider, Select, Btn } from '../../core/ui.mjs';
import { STATE_NAMES } from '../../mascot/index.mjs';
import { PARTS } from './live-file.mjs';

const NAME = { ...STATE_NAMES, tap: '點一下' }, CENTER = { zoom: 1, x: 0, y: 0 }, pct = (v) => Math.round(v * 100) + '%';
const choices = (names, none) => [{ v: '', label: none }, ...names.map((v) => ({ v, label: v }))];
export function LiveSet({ o, play }) {
  const set = (p) => store.update(o.id, p, { label: '調整角色', merge: 'body' + o.id }), moved = ['zoom', 'x', 'y'].some((k) => (o[k] ?? CENTER[k]) !== CENTER[k]), move = o.motions || [], face = o.exps || [];
  const pick = (k, p) => { store.update(o.id, { map: { ...o.map, [k]: { ...o.map?.[k], ...p } } }, { label: `換「${NAME[k]}」的動作` }); play?.play({ steps: [{ state: k === 'tap' ? 'happy' : k, sec: 6 }] }); };
  const slide = (k, label, min, max, step) => html`<${Field} label=${label}><${Slider} label=${label} min=${min} max=${max} step=${step} value=${o[k] ?? CENTER[k]} onChange=${(v) => set({ [k]: v })} format=${pct} /></${Field}>`;
  return html`<section class="cz-sec"><header><h2>調整</h2><span class="sp" />${moved && html`<${Btn} kind="plain" size="s" onClick=${() => set(CENTER)}>還原</${Btn}>`}</header>
      <div class="ms-form">${slide('zoom', '大小', 0.5, 3, 0.05)}${slide('x', '左右', -0.5, 0.5, 0.01)}${slide('y', '上下', -0.5, 0.5, 0.01)}</div></section>
    <section class="cz-sec"><header><h2>動作與表情</h2></header>${move.length || face.length ? html`<div class="ms-pair" style=${{ '--n': +!!move.length + +!!face.length }}><span />${!!move.length && html`<small>動作</small>`}${!!face.length && html`<small>表情</small>`}
      ${PARTS.map((k) => { const none = k === 'idle' || k === 'tap' ? '沒有' : '同待機', v = o.map?.[k] || {}; return html`<b key=${k}>${NAME[k]}</b>${!!move.length && html`<${Select} label=${`${NAME[k]}的動作`} value=${v.motion || ''} options=${choices(move, none)} onChange=${(motion) => pick(k, { motion })} />`}${!!face.length && html`<${Select} label=${`${NAME[k]}的表情`} value=${v.exp || ''} options=${choices(face, none)} onChange=${(exp) => pick(k, { exp })} />`}`; })}</div>` : html`<p class="ms-hint">這個模型沒有附動作和表情。牠會自己呼吸、眨眼、看著游標。</p>`}</section>`;
}
