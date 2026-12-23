// 一張證件的卡面。有拍照就是照片；沒有就畫一張乾淨的卡，不模仿真的證件圖樣。碰一下翻面。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { Icon, cx, loadCSS } from '../../core/ui.mjs';
import { photoURL } from '../vault/safe.mjs';
import { fieldsOf, idKind, titleOf, show, expiry } from '../vault/kinds.mjs';
import { toneFor } from '../vault/parts.mjs';
import { today } from '../../core/time.mjs';
import { Barcode, canBar } from './barcode.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
// 換了照片時舊的網址還在畫面上一下子，不會閃白
export function usePhoto(ref) {
  const [url, set] = useState(''), [bad, setBad] = useState(false), id = ref?.parts?.[0];
  useEffect(() => { let on = true; setBad(false); if (!id) { set(''); return; } photoURL(ref).then((u) => on && set(u), () => on && setBad(true)); return () => { on = false; }; }, [id]);
  return [id ? url : '', bad];
}
const Pair = ({ field, it }) => html`<p class=${cx(field.mono && 'is-mono', field.half && 'is-half')}><small>${field.label}</small><b>${show(field, it.f[field.k])}</b></p>`;
function Photo({ of, side, name }) { const [url, bad] = usePhoto(of); return bad ? html`<span class="vt-id-bad"><${Icon} n="image" />照片讀不出來</span>` : url ? html`<img src=${url} alt=${`${name}${side}`} draggable=${false} />` : null; }

const on = (it, rear) => fieldsOf(it).filter((x) => it.f[x.k] && x.k !== 'org' && !!x.rear === rear);
// flat：疊在一起只露出最上面一條，所以把名字也放到那一條
function Head({ it, flat }) {
  const kind = idKind(it), named = it.f.org || it.title, side = flat && it.f.name ? it.f.name : named ? kind.name : '', due = expiry(it, today());
  const soon = due && due.state !== 'fine';
  return html`<header class=${soon ? 'is-due' : ''}><${Icon} n=${kind.icon} /><b>${named || kind.name}</b>${side && html`<span>${side}</span>`}${soon && html`<em class=${due.state === 'gone' ? 'is-gone' : ''}>${due.text}</em>`}</header>`;
}
function Front({ it, flat }) {
  const filled = on(it, false), bar = it.f.kind === 'member' && canBar(it.f.number);
  return html`<${Head} it=${it} flat=${flat} /><div class=${cx('vt-id-t', bar && 'is-bar')}>${filled.slice(0, bar ? 1 : 6).map((x) => html`<${Pair} key=${x.k} field=${x} it=${it} />`)}${!filled.length && html`<p class="vt-hint">還沒填資料</p>`}</div>
    ${bar ? html`<${Barcode} text=${it.f.number} />` : ['nid', 'passport', 'driver', 'arc', 'student', 'work', 'nhi'].includes(it.f.kind) && html`<span class="vt-id-p"><${Icon} n="user" /></span>`}`;
}
function Back({ it }) { const rest = on(it, true); return html`<header><b>背面</b></header><div class="vt-id-t">${rest.map((x) => html`<${Pair} key=${x.k} field=${x} it=${it} />`)}${!rest.length && html`<p class="vt-hint">背面還沒有照片</p>`}</div>`; }

// back：看背面；onFlip：碰一下要做什麼；flat：只要正面（疊在一起的時候）
export function IdCard({ it, back, onFlip, flat, label }) {
  const name = titleOf(it), kind = idKind(it), { front, back: rear } = it.photos || {}, inner = html`<span class=${cx('vt-id-in', back && 'is-back')}><span class=${cx('vt-id-f', front && 'is-photo')}>${front ? html`<${Photo} of=${front} side="正面" name=${name} />${flat && html`<${Head} it=${it} flat />`}` : html`<${Front} it=${it} flat=${flat} />`}</span>${!flat && html`<span class=${cx('vt-id-f vt-id-k', rear && 'is-photo')}>${rear ? html`<${Photo} of=${rear} side="背面" name=${name} />` : html`<${Back} it=${it} />`}</span>`}</span>`;
  const p = { class: cx('vt-id', 't-' + toneFor(it)), style: { '--ratio': kind.ratio } };
  return onFlip ? html`<button type="button" ...${p} aria-label=${label || `${name}，${back ? '看正面' : '看背面'}`} onClick=${onFlip}>${inner}</button>` : html`<div ...${p}>${inner}</div>`;
}
