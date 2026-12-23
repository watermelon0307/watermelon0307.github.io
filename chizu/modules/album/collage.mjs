// 拼貼：選好的照片自動排，換排法、比例、間距、底色，存成一張新照片。
import { html, useMemo, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { link, usePane } from '../../core/router.mjs';
import { nowISO, today } from '../../core/time.mjs';
import { Btn, Empty, Field, IconBtn, Page, Seg, Slider, cx, useSize } from '../../core/ui.mjs';
import { attempt } from '../home/life/kit.mjs';
import { toBlob } from '../home/life/photo.mjs';
import { arrange } from '../journal/collage.mjs';
import { dimOf, photoOf, shownOf } from './data.mjs';
import { pickFromAlbum } from './pick.mjs';
import { Thumb } from './thumb.mjs';

const WAYS = [{ v: 'rows', label: '整齊' }, { v: 'hero', label: '一大幾小' }, { v: 'columns', label: '直排' }, { v: 'scatter', label: '隨手貼' }], SHAPES = [{ v: '1', label: '1:1', r: 1 }, { v: '45', label: '4:5', r: 0.8 }, { v: '916', label: '9:16', r: 9 / 16 }, { v: '32', label: '3:2', r: 1.5 }], PAPER = ['#fffdf8', '#f3ead9', '#e8f2f8', '#edf4e4', '#fcebec', '#2b2622'];
/** 選好的照片放在這裡帶過來：id 可能有好幾個，放網址太長 */
export const desk = { ids: [] };
export default function Collage() {
  const pane = usePane(), box = useRef(), { w: W } = useSize(box), [ids, setIds] = useState(desk.ids), [way, setWay] = useState('rows'), [shape, setShape] = useState('45'), [gap, setGap] = useState(8), [round, setRound] = useState(4), [paper, setPaper] = useState(PAPER[0]), [seed, setSeed] = useState(1), [busy, setBusy] = useState(false), list = ids.map(photoOf).filter(Boolean).slice(0, 9);
  const r = SHAPES.find((s) => s.v === shape).r, w = r >= 1 ? 1000 : 1000 * r, h = w / r, cells = useMemo(() => (list.length ? arrange(way, list.map((o) => { const [iw, ih] = dimOf(o); return { iw, ih }; }), [gap, gap, w - gap * 2, h - gap * 2], { gap, seed }) : []), [ids, way, w, h, gap, seed]), k = W / w;
  const add = async () => { const got = await pickFromAlbum({ chosen: ids, max: 9, title: '選 2 到 9 張' }); if (got) { setIds(got.map((o) => o.id)); desk.ids = got.map((o) => o.id); } }, swap = (i) => setIds([...ids.slice(i), ...ids.slice(0, i)]);
  const save = async () => { setBusy(true); await attempt(async () => { const z = 2160 / w, c = await paint(list, cells, { w: 2160, h: Math.round(h * z), z, round, paper }), blob = await toBlob(c, 'image/jpeg', 0.92), blobId = await blobs.put(blob, { name: `拼貼 ${today()}.jpg` }), o = store.create('media', { title: `拼貼 ${today()}`, mediaType: 'image', blobId, mime: 'image/jpeg', size: blob.size, fileName: `拼貼 ${today()}.jpg`, icon: 'image', w: c.width, h: c.height, takenAt: nowISO(), pal: list[0].pal || [], tags: ['拼貼'], note: '' }, { label: '存拼貼' }); pane.go(link('album', ['p', o.id]), { replace: true }); return true; }, '存成一張新的照片'); setBusy(false); };
  return html`<${Page} title="拼貼" back=${true} actions=${list.length > 1 && html`<${Btn} kind="primary" busy=${busy} onClick=${save}>存下來</${Btn}>`}>${list.length < 2 ? html`<${Empty} icon="layout-dashboard" title="選 2 到 9 張" text="會自動排好，再換排法和底色。" action=${html`<${Btn} icon="images" onClick=${add}>選照片</${Btn}>`} />` : html`<div class="al-col"><div class="al-col-p"><div ref=${box} style=${{ aspectRatio: String(r), background: paper, maxWidth: `min(100%, ${Math.round(r * 620)}px)` }}>${W > 0 && cells.map((c, i) => html`<button type="button" key=${list[i].id} aria-label=${`把第 ${i + 1} 張換到最前面`} class=${cx(way === 'scatter' && 'is-snap')} onClick=${() => swap(i)} style=${{ left: `${c.x * k}px`, top: `${c.y * k}px`, width: `${c.w * k}px`, height: `${c.h * k}px`, transform: c.r ? `rotate(${c.r}deg)` : undefined, borderRadius: `${round * k}px` }}><${Thumb} o=${list[i]} /></button>`)}</div></div>
    <div class="al-col-t"><${Field} label="排法" end=${way === 'scatter' && html`<${IconBtn} n="shuffle" size="s" label="換一種擺法" onClick=${() => setSeed(seed + 1)} />`}><${Seg} block label="排法" value=${way} onChange=${setWay} options=${WAYS} /></${Field}><${Field} label="比例"><${Seg} block label="比例" value=${shape} onChange=${setShape} options=${SHAPES} /></${Field}><${Slider} label="間距" value=${gap} min=${0} max=${40} onChange=${setGap} /><${Slider} label="圓角" value=${round} min=${0} max=${40} onChange=${setRound} /><${Field} label="底色"><div class="al-paper">${PAPER.map((c, i) => html`<button type="button" key=${c} aria-label=${['白', '米', '淡藍', '淡綠', '淡粉', '深咖啡'][i]} aria-pressed=${paper === c} class=${cx(paper === c && 'is-on')} style=${{ background: c }} onClick=${() => setPaper(c)} />`)}</div></${Field}><${Btn} icon="images" onClick=${add}>換照片</${Btn}></div></div>`}</${Page}>`;
}
async function paint(list, cells, { w, h, z, round, paper }) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d'); g.fillStyle = paper; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high';
  for (const [i, p] of cells.entries()) {
    const b = await blobs.blob(shownOf(list[i])); if (!b) throw new Error('有一張照片不在這台裝置上，等同步完再存。'); const im = await createImageBitmap(b, { imageOrientation: 'from-image' }), W = p.w * z, H = p.h * z, frame = p.frame === 'polaroid' ? W * 0.05 : 0;
    g.save(); g.translate(p.x * z + W / 2, p.y * z + H / 2); g.rotate(((p.r || 0) * Math.PI) / 180); if (frame) { g.shadowColor = 'rgba(40,30,20,.28)'; g.shadowBlur = 22; g.shadowOffsetY = 7; g.fillStyle = '#fffefb'; g.fillRect(-W / 2, -H / 2, W, H); g.shadowColor = 'transparent'; }
    const iw = W - frame * 2, ih = H - frame * (frame ? 4 : 0), x = -W / 2 + frame, y = -H / 2 + frame; g.beginPath(); if (g.roundRect && !frame) g.roundRect(x, y, iw, ih, round * z); else g.rect(x, y, iw, ih); g.clip(); const s = Math.max(iw / im.width, ih / im.height); g.drawImage(im, x + (iw - im.width * s) / 2, y + (ih - im.height * s) / 2, im.width * s, im.height * s); g.restore(); im.close?.();
  } return c;
}
