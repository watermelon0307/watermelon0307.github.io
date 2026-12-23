// 印標籤：每個櫃子、盒子一張，QR 用手機相機掃就會打開那一格。大小選一種，畫面上先看得到印出來的樣子。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { Btn, Check, Field, Seg, download, sheet, loadCSS } from '../../core/ui.mjs';
import { printHTML } from '../../fmt/print.mjs';
import { qrCells, qrPNG, qrPath, qrSVG } from '../toolbox/logic/qr.mjs';
import { Foot, attempt } from '../home/life/kit.mjs';
import { allPlaces, chain, linkTo, places, thingsIn, within } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const SIZES = [{ v: 's', label: '小', cols: 4, h: 34 }, { v: 'm', label: '中', cols: 3, h: 46 }, { v: 'l', label: '大', cols: 2, h: 63 }], esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const codeOf = async (id) => qrSVG(qrPath(await qrCells(linkTo(id)), 2));
export const labelText = (p) => ({ name: p.moving ? `${p.no}` : p.title, up: p.moving ? p.moving.to || '' : chain(p.id).slice(0, -1).map((x) => x.title).join(' › '), what: thingsIn(p.id, true).map((t) => t.title).slice(0, 8).join('、'), big: !!p.moving, fragile: !!p.moving?.fragile });
export async function labelsHTML(ids, size) {
  const s = SIZES.find((x) => x.v === size) || SIZES[1], cards = await Promise.all(ids.map(async (id) => { const p = places.peek(id), t = labelText(p); return `<div class="l${t.big ? ' b' : ''}">${await codeOf(id)}<div><b>${esc(t.name)}</b><i>${esc(t.up)}</i>${t.fragile ? '<em>易碎・輕放</em>' : ''}<small>${esc(t.what)}</small></div></div>`; }));
  return `<style>.g{display:grid;grid-template-columns:repeat(${s.cols},1fr);gap:3mm}.l{display:flex;gap:2.5mm;align-items:center;height:${s.h}mm;padding:2mm;border:.25mm dashed #999;border-radius:2mm;break-inside:avoid;overflow:hidden}.l svg{flex:none;height:${Math.min(s.h - 6, s.v === 's' ? 22 : s.v === 'm' ? 30 : 48)}mm;width:auto}.l>div{min-width:0;max-height:100%;overflow:hidden}.l b{display:block;font-size:${s.v === 's' ? 10 : s.v === 'm' ? 13 : 18}pt;line-height:1.25}.l.b b{font-size:${s.v === 's' ? 22 : s.v === 'm' ? 30 : 48}pt;line-height:1}.l i,.l small{display:block;font-style:normal;font-size:${s.v === 'l' ? 10 : 7.5}pt;line-height:1.35;color:#555}.l em{display:block;font-style:normal;font-weight:700;font-size:9pt}</style><div class="g">${cards.join('')}</div>`;
}
/** id：這一格與裡面的；不給就是全部。only：只印這幾個 */
export const openLabels = (id, only) => sheet(({ close }) => html`<${Labels} id=${id} only=${only} close=${close} />`, { title: '印標籤', size: 'm' }).done;
function Labels({ id, only, close }) {
  const inside = id && new Set(within(id)), list = allPlaces().filter((p) => (only ? only.includes(p.id) : inside ? inside.has(p.id) : p.level !== 'room')), [off, setOff] = useState(() => new Set()), [size, setSize] = useState('m'), [code, setCode] = useState(''), on = list.filter((p) => !off.has(p.id)), first = on[0], t = first && labelText(first);
  useEffect(() => { let live = true; if (first) codeOf(first.id).then((s) => live && setCode(s)); return () => { live = false; }; }, [first?.id]);
  const flip = (p) => { const n = new Set(off); if (n.has(p)) n.delete(p); else n.add(p); setOff(n); };
  if (!list.length) return html`<p class="lf-note">還沒有櫃子或盒子。先加一個，再來印它的標籤。</p>`;
  return html`<div class="lf-form"><div class="lf-full bx-paper">${first && html`<div class=${'bx-tag is-' + size}><span class="bx-qr" dangerouslySetInnerHTML=${{ __html: code }}></span><div><b class=${t.big && 'is-big'}>${t.name}</b><i>${t.up}</i>${t.fragile && html`<em>易碎・輕放</em>`}<small>${t.what}</small></div></div>`}</div>
    <div class="lf-full"><${Field} label="大小" hint=${{ s: '一張 A4 印 28 張', m: '一張 A4 印 15 張', l: '一張 A4 印 8 張' }[size]}><${Seg} block value=${size} options=${SIZES} label="大小" onChange=${setSize} /></${Field}></div>
    <div class="lf-full"><${Field} label=${`要印的（${on.length}）`}><ul class="bx-which">${list.map((p) => html`<li key=${p.id}><label><${Check} on=${!off.has(p.id)} label=${p.title} onChange=${() => flip(p.id)} /><span>${p.title}<small>${chain(p.id).slice(0, -1).map((x) => x.title).join(' › ')}</small></span></label></li>`)}</ul></${Field}></div>
    <${Foot} ok="列印" icon="printer" disabled=${!on.length} onOk=${async () => { if (await attempt(async () => { await printHTML(await labelsHTML(on.map((p) => p.id), size), '收納標籤', { footer: false, margin: 'narrow' }); }, null)) close(); }} left=${on.length === 1 && html`<${Btn} size="l" icon="download" onClick=${async () => download(await qrPNG(await qrCells(linkTo(first.id)), { margin: 2, size: 900 }), `${first.title} QR.png`, 'image/png')}>存成圖</${Btn}>`} /></div>`;
}
