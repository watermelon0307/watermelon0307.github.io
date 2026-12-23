// 地圖：有地點的放上去。只有地址、還沒有座標的列在旁邊，點一下再點地圖就放好了；座標只存在你這裡，不會查任何服務。
import { html, useState, useMemo, useRef } from '../core/lib.mjs';
import { Btn, IconBtn, cx, toast, menu } from '../core/ui.mjs';
import { Atlas, regionAt } from './atlas.mjs';
import { colorOf } from './card.mjs';

const tone = (c) => c.replace(/^[tc]-/, '') || 'caramel', CAT = { work: 'sea', study: 'taro', life: 'matcha', create: 'cheese', fun: 'strawberry', other: 'cocoa' };
export default function MapView({ source, view, data, open, add, size, itemMenu }) {
  const f = source.field(view.at), [put, setPut] = useState(null), [tray, setTray] = useState(false), h = useRef(), at = (o) => source.get(o, f.id), has = (o) => Number.isFinite(at(o)?.lat) && Number.isFinite(at(o)?.lng);
  const points = useMemo(() => data.items.filter(has).map((o) => { const t = tone(colorOf(source, view, o)); return { id: o.id, lat: at(o).lat, lng: at(o).lng, title: source.title(o), tone: CAT[t] || t }; }), [source, data.items, view.color, f]), left = useMemo(() => data.items.filter((o) => !has(o)), [data.items, f]);
  const place = async (id, p) => { const g = await regionAt(p.lat, p.lng).catch(() => null), v = { lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) }; source.set(id, f.id, (o) => ({ address: at(o)?.address || g?.name || '', ...v }), { label: '放上地圖' }); setPut(null); toast(`「${source.title(source.item(id))}」放上地圖了`, { undo: true }); };
  const pick = (p) => { if (put) { place(put, p); return; } if (add) menu({ x: p.clientX, y: p.clientY }, [{ label: '在這裡新增', icon: 'plus', run: async () => { const g = await regionAt(p.lat, p.lng).catch(() => null); add(null, { [f.id]: { address: g?.name || '', lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) } }); } }]); };
  return html`<div class=${cx('vw-map', put && 'is-put')}><${Atlas} points=${points} label=${source.name} handle=${h} selected=${put} tapPick=${!!put} onOpen=${(id) => { if (!put) open(source.item(id)); }} onPick=${pick}>
    ${put ? html`<div class="vw-map-p"><span>點一下「${source.title(source.item(put))}」的位置</span><${IconBtn} n="x" size="s" label="先不放" onClick=${() => setPut(null)} /></div>` : left.length > 0 && html`<div class="vw-map-t"><${Btn} size="s" icon="map-pin-off" aria-expanded=${tray} onClick=${() => setTray(!tray)}>${left.length} 筆還沒有位置</${Btn}>${tray && html`<div class="vw-map-l">${left.slice(0, 60).map((o) => html`<button type="button" key=${o.id} onClick=${() => { if (source.set) { setPut(o.id); setTray(false); } else open(o); }} onContextMenu=${(e) => { e.preventDefault(); itemMenu(o, { x: e.clientX, y: e.clientY }); }}><b>${source.title(o)}</b>${at(o)?.address && html`<small>${at(o).address}</small>`}</button>`)}</div>`}</div>`}</${Atlas}></div>`;
}
