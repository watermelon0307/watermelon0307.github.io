// 裝飾用的抽屜：照片、文字、貼紙、膠帶、筆、印章、紙。點一下就放到頁面上，不用拖。
import { TAPES } from './tapes.mjs';
import { html, useState, useMemo } from '../../core/lib.mjs';
import { Icon, IconBtn, Btn, Seg, Slider, ColorDots, Input, cx, toast, pickFiles, isTouch } from '../../core/ui.mjs';
import { settings } from '../../core/settings.mjs';
import { useBlobUrl } from '../../core/blobs.mjs';
import { ElThumb, PageView } from './page.mjs';
import { styleOf } from './styles.mjs';
import { SHEETS, stickerRatio, stickerOf } from './stickers.mjs';
import { Pic } from './side.mjs';
import { STAMPS, INKS } from './stamps.mjs';
import { BRUSHES, brushOf, liveStroke } from './brushes.mjs';
import { LABELS } from './labels.mjs';
import { PAPERS, PAPER_GROUPS, paperOf } from './papers.mjs';
import { COLLAGES, AREAS, arrange } from './collage.mjs';
import { addFiles } from './write.mjs';
import { usePhotosOf } from './day.mjs';
import { borrowPhoto, placePhotos } from './photos.mjs';

const INK_NAMES = ['深墨', '淺墨', '第三色', '第四色', '第五色', '第六色'];
export const inkDots = (page) => styleOf(page.style).inks.map((c, i) => [c, INK_NAMES[i]]);
export const softDots = (page) => { const s = styleOf(page.style); return [['#FFFFFF', '白'], [s.tint, '淡色'], [s.main, '主色'], ['#F6EBD9', '奶油'], ['#E9D9C2', '牛皮'], ['#E5EDE0', '淡綠'], ['#E3ECF3', '淡藍']]; };
const Tiles = ({ min = 64, children }) => html`<div class="jn-grid" style=${{ '--min': min + 'px' }}>${children}</div>`;
const Tile = ({ label, on, onClick, children }) => html`<button type="button" class=${cx('jn-cellb', on && 'is-on')} aria-label=${label} title=${label} aria-pressed=${on} onClick=${onClick}>${children}</button>`;

// ---------- 照片 ----------
function Shot({ row, onPick }) { const url = useBlobUrl(row.id); return html`<button type="button" class="jn-shot" aria-label=${`貼上 ${row.name}`} style=${{ backgroundImage: url && `url(${url})` }} onClick=${onPick}><${Icon} n="plus" size=${16} /></button>`; }
export function PhotoTray({ page, api, sel }) {
  const rows = usePhotosOf(page.date), pics = page.elements.filter((e) => e.t === 'photo' && e.blob && !e.hide && (sel.length < 2 || sel.includes(e.id))), [area, setArea] = useState('full'), [gap, setGap] = useState(6), [last, setLast] = useState(null), [seed, setSeed] = useState(1), few = pics.slice(0, 9);
  const go = (id, o = {}) => { const box = AREAS.find((a) => a[0] === (o.area || area))[2], n = o.seed ?? seed, list = arrange(id, few, box, { gap: o.gap ?? gap, seed: n }); setLast(id); setSeed(n); api.save((p) => ({ elements: p.elements.map((e) => { const i = few.findIndex((x) => x.id === e.id); return i < 0 ? e : { ...e, ...list[i], fit: undefined }; }) }), { label: '照片拼貼', merge: 'jncol' }); };
  const pick = async (o) => addFiles(await pickFiles({ accept: 'image/*', ...o }), api);
  return html`<div class="jn-tray"><div class="jn-two"><${Btn} icon="image-plus" onClick=${() => pick({ multiple: true })}>選照片</${Btn}>${isTouch.value && html`<${Btn} icon="camera" onClick=${() => pick({ capture: 'environment' })}>拍一張</${Btn}>`}</div>
    ${pics.length > 1 && html`<h3>自動排好 ${few.length} 張</h3><${Tiles} min=${76}>${COLLAGES.map((c) => html`<${Tile} key=${c.id} label=${c.name} on=${last === c.id} onClick=${() => go(c.id, { seed: last === c.id ? seed + 1 : seed })}><svg viewBox="0 0 60 78" width="50" height="65" aria-hidden="true">${arrange(c.id, few, [3, 3, 54, 72], { gap: 2, seed }).map((p, i) => html`<rect key=${i} x=${p.x} y=${p.y} width=${Math.max(1, p.w)} height=${Math.max(1, p.h)} rx="1.2" transform=${`rotate(${p.r} ${p.x + p.w / 2} ${p.y + p.h / 2})`} />`)}</svg><small>${c.name}</small></${Tile}>`)}</${Tiles}>
      <${Seg} block value=${area} label="排在哪裡" options=${AREAS.map(([v, label]) => ({ v, label }))} onChange=${(v) => { setArea(v); if (last) go(last, { area: v }); }} /><${Slider} label="間距" value=${gap} min=${0} max=${20} format=${(v) => `間距 ${v}`} onChange=${setGap} onDone=${(v) => last && go(last, { gap: v ?? gap })} />`}
    ${rows.length > 0 && html`<h3>這一天的照片</h3><div class="jn-shots">${rows.map((r) => html`<${Shot} key=${r.id} row=${r} onPick=${async () => { try { const p = await borrowPhoto(r.id); api.save((c) => ({ elements: placePhotos(c, [p]) }), { label: '放照片' }); } catch (e) { toast(e.message, { tone: 'bad' }); } }} />`)}</div>`}</div>`;
}

// ---------- 文字 ----------
const textKinds = (s) => [['一般', { size: 16, lh: 28, w: 240 }], ['標題', { size: 30, lh: 42, w: 280 }], ['小字', { size: 11, lh: 18, w: 180, color: s.soft, font: s.pen === 'hand' ? 'light' : s.pen }], ['清單', { size: 15, lh: 30, w: 220, mark: 'box', main: s.main }], ['大數字', { size: 64, lh: 74, w: 150, font: s.num, text: '23' }], ['直書', { size: 18, lh: 34, w: 72, h: 220, vert: 1, font: 'serif', text: '寫一句' }]];
export const newText = (page, o = {}) => { const s = styleOf(page.style); return { t: 'text', w: 240, h: o.lh || 28, text: '', font: s.pen, size: 16, lh: 28, color: s.ink, hint: '寫字', ...o }; };
export const WHITE = ['line', 'dash', 'double', 'bracket', 'glass', 'drop'];                 // 這幾種的底是白的，其他的用風格的淡色
const newLabel = (page, l) => { const s = styleOf(page.style), h = 26 + 2 * l.pad[1]; return newText(page, { w: 150 + l.pad[0], h, size: 15, lh: 26, bg: l.id, fill: WHITE.includes(l.id) ? '#FFFFFF' : s.tint, ...(l.id === 'rule' && { edge: s.ink }), px: l.pad[0], py: l.pad[1], align: 'center', hint: '' }); };
export function TextTray({ page, add }) {
  const s = styleOf(page.style); return html`<div class="jn-tray"><${Tiles} min=${92}>${textKinds(s).map(([name, o]) => { const el = newText(page, o); return html`<${Tile} key=${name} label=${name} onClick=${() => add({ ...el, text: o.vert ? '' : o.text === '23' ? String(+page.date.slice(8)) : '' }, { write: name !== '大數字' })}><${ElThumb} el=${{ ...el, w: o.vert ? 40 : 110, h: o.vert ? 74 : el.lh, text: o.text || name, align: 'center', mark: o.mark, vert: o.vert }} page=${page} w=${80} h=${44} /><small>${name}</small></${Tile}>`; })}</${Tiles}>
    <h3>有底的</h3><${Tiles} min=${92}>${LABELS.map((l) => { const el = newLabel(page, l); return html`<${Tile} key=${l.id} label=${l.name} onClick=${() => add(el, { write: true })}><${ElThumb} el=${{ ...el, id: l.id, text: l.name }} page=${page} w=${84} h=${44} pad=${0.94} /></${Tile}>`; })}</${Tiles}></div>`;
}

// ---------- 貼紙與小格子 ----------
const GRIDS = [['五個心情', { t: 'track', k: 'faces', w: 190, h: 30 }], ['天氣', { t: 'track', k: 'sky', w: 190, h: 30 }], ['星星', { t: 'track', k: 'stars', v: 3, w: 130, h: 24 }], ['愛心', { t: 'track', k: 'hearts', v: 3, w: 130, h: 24 }], ['杯子', { t: 'track', k: 'cups', v: 3, w: 130, h: 26 }], ['水滴', { t: 'track', k: 'drops', n: 8, v: 4, w: 180, h: 24 }], ['葉子', { t: 'track', k: 'leaves', v: 3, w: 130, h: 24 }], ['進度', { t: 'track', k: 'bar', v: 60, w: 180, h: 20 }], ['倒數', { t: 'track', k: 'count', w: 110, h: 100 }], ['七個格子', { t: 'track', k: 'grid', cols: 7, rows: 1, v: '1101', w: 180, h: 26 }], ['這個月的格子', { t: 'track', k: 'month', w: 170, h: 130 }], ['每天打勾', { t: 'track', k: 'days', cols: 5, v: '1101010011', w: 300, h: 360 }], ['一百格', { t: 'track', k: 'grid', rows: 10, cols: 10, shape: 'block', count: 1, rx: 4, v: '1111111111111', w: 260, h: 200 }], ['長條', { t: 'track', k: 'cols', cols: 7, rows: 8, v: '3405261', w: 240, h: 150 }], ['24 小時', { t: 'track', k: 'hours', cols: 24, rows: 1, v: '000000011', w: 240, h: 30 }], ['細線月曆', { t: 'cal', look: 'lines', w: 300, h: 260 }], ['小月曆', { t: 'cal', look: 'dots', w: 220, h: 200 }], ['圓圈月曆', { t: 'cal', look: 'bubble', w: 300, h: 260 }], ['時間欄', { t: 'table', look: 'hours', from: 8, to: 20, w: 200, h: 330 }], ['表格', { t: 'table', look: 'line', cols: [0.4, 0.6], rows: 5, w: 260, h: 150 }], ['圓角表格', { t: 'table', look: 'soft', cols: [0.33, 0.33, 0.33], rows: 4, w: 260, h: 140 }], ['月亮', { t: 'moon', w: 70, h: 70 }], ['日期', { t: 'text', auto: '{M}/{D}', w: 100, h: 42, size: 32, lh: 42 }], ['農曆', { t: 'text', auto: '{lunar}', w: 110, h: 24, size: 14, lh: 24 }]];
const plain = ({ v, ...o }) => ({ ...o, ...(o.t === 'cal' && { notes: {} }), ...(o.t === 'table' && { cells: {} }) });
export function StickerTray({ page, add }) {
  const recent = settings.get('journal.recent', []), s = styleOf(page.style), [tab, setTab] = useState(() => settings.peek('journal.sheet', 'plant')), [c, setC] = useState(s.main), sheet = SHEETS.find((x) => x.id === tab), tabs = [...SHEETS.map((x) => [x.id, x.name]), ['grids', '小格子']];
  const put = (id) => { const o = stickerOf(id), w = Math.min(84, Math.max(44, (o.w || 48) * 0.9)); settings.set('journal.recent', [id, ...recent.filter((x) => x !== id)].slice(0, 12)); add({ t: 'sticker', s: id, w, h: Math.round(w * stickerRatio(id)), ...(o.tint && { color: c }) }); };
  const open = (id) => { setTab(id); settings.set('journal.sheet', id); }, pics = (list) => html`<${Tiles} min=${58}>${list.map((x) => html`<${Tile} key=${x.id} label=${x.name} onClick=${() => put(x.id)}><${Pic} id=${x.id} size=${44} color=${stickerOf(x.id)?.tint ? c : undefined} /></${Tile}>`)}</${Tiles}>`;
  return html`<div class="jn-tray jn-pics"><div class="jn-tabs is-in" role="tablist" aria-label="貼紙">${tabs.map(([id, name]) => html`<button type="button" role="tab" key=${id} aria-selected=${tab === id} class=${cx(tab === id && 'is-on')} onClick=${() => open(id)}>${name}</button>`)}</div>
    ${tab === 'grids' ? html`<${Tiles} min=${92}>${GRIDS.map(([name, o]) => { const el = { id: name, ...(o.t === 'text' ? newText(page, { font: s.num, hint: '' }) : {}), ...o }; return html`<${Tile} key=${name} label=${name} onClick=${() => add(plain(el))}><${ElThumb} el=${el} page=${page} w=${84} h=${58} /><small>${name}</small></${Tile}>`; })}</${Tiles}>`
    : html`${sheet.tint && html`<${ColorDots} label="顏色" colors=${inkDots(page)} value=${c} onChange=${setC} />`}${pics(sheet.items)}${recent.length > 0 && html`<h3>最近用過</h3>${pics(recent.map(stickerOf).filter(Boolean))}`}`}</div>`;
}

// ---------- 膠帶與線 ----------
const lines = (s) => [['直線', { k: 'hline', stroke: s.ink, sw: 1, w: 220, h: 2 }], ['虛線', { k: 'hline', stroke: s.ink, sw: 1, dash: '5 4', w: 220, h: 2 }], ['粗線', { k: 'hline', stroke: s.main, sw: 4, w: 220, h: 5 }], ['直的線', { k: 'vline', stroke: s.ink, sw: 1, w: 2, h: 200 }], ['方框', { k: 'rect', stroke: s.ink, sw: 1, w: 160, h: 110 }], ['圓角框', { k: 'rect', stroke: s.soft, sw: 1.2, rx: 12, w: 160, h: 110 }], ['色塊', { k: 'rect', fill: s.tint, rx: 3, w: 160, h: 110 }], ['圓', { k: 'oval', stroke: s.ink, sw: 1, w: 110, h: 110 }], ['色圓', { k: 'oval', fill: s.tint, w: 110, h: 110 }]];
export function TapeTray({ page, add }) {
  const s = styleOf(page.style), list = [...TAPES].sort((a, b) => s.tapes.includes(b.id) - s.tapes.includes(a.id)); let n = page.elements.length;
  return html`<div class="jn-tray"><${Tiles} min=${108}>${list.map((t) => html`<${Tile} key=${t.id} label=${t.name} onClick=${() => add({ t: 'tape', s: t.id, w: 112, h: 21, r: [-3, 2, -5, 4][n++ % 4] })}><${ElThumb} el=${{ id: t.id, t: 'tape', s: t.id, w: 112, h: 21 }} page=${page} w=${96} h=${30} pad=${0.96} /></${Tile}>`)}</${Tiles}>
    <h3>線與框</h3><${Tiles} min=${76}>${lines(s).map(([name, o]) => html`<${Tile} key=${name} label=${name} onClick=${() => add({ t: 'shape', ...o })}><${ElThumb} el=${{ id: name, t: 'shape', ...o, ...(o.w > 200 && { w: 60 }), ...(o.h > 180 && { h: 40 }) }} page=${page} w=${60} h=${42} /><small>${name}</small></${Tile}>`)}</${Tiles}></div>`;
}

// ---------- 印章 ----------
export function StampTray({ page, add }) {
  const [c, setC] = useState(INKS[0]), [text, setText] = useState(''), names = ['朱紅', '深藍', '橄欖', '棕', '墨', '莓紫'], kinds = [['date', '日期'], ['text', '自己的字'], ['pic', '圖案']], fav = styleOf(page.style).stamps || [];
  return html`<div class="jn-tray"><${ColorDots} label="印泥" colors=${INKS.map((x, i) => [x, names[i]])} value=${c} onChange=${setC} />${kinds.map(([k, name]) => html`<h3 key=${k + 'h'}>${name}</h3>${k === 'text' && html`<${Input} value=${text} onInput=${setText} placeholder="要刻的字，像是名字、讀了、好吃" maxlength="12" />`}<${Tiles} key=${k} min=${84}>${STAMPS.filter((s) => s.kind === k).sort((a, b) => fav.includes(b.id) - fav.includes(a.id)).map((s) => { const w = Math.min(104, s.w), el = { t: 'stamp', s: s.id, w, h: Math.round((w * s.h) / s.w), color: c, ...(k === 'text' && { text: text.trim() || s.text }) }; return html`<${Tile} key=${s.id} label=${s.name} onClick=${() => add({ ...el, r: [-6, 4, -3, 8][page.elements.length % 4] })}><${ElThumb} el=${{ id: s.id, ...el }} page=${page} w=${76} h=${64} pad=${0.92} /></${Tile}>`; })}</${Tiles}>`)}</div>`;
}

// ---------- 紙 ----------
export function PaperTray({ page, api }) {
  const [g, setG] = useState(paperOf(page.paper).group), step = useMemo(() => 'jnpap' + Date.now(), []);
  return html`<div class="jn-tray"><div class="jn-tabs is-in" role="tablist" aria-label="紙的種類">${PAPER_GROUPS.map((x) => html`<button type="button" role="tab" key=${x} aria-selected=${g === x} class=${cx(g === x && 'is-on')} onClick=${() => setG(x)}>${x}</button>`)}</div><${Tiles} min=${72}>${PAPERS.filter((p) => p.group === g).map((p) => html`<${Tile} key=${p.id} label=${p.name} on=${page.paper === p.id} onClick=${() => api.save({ paper: p.id }, { label: '換紙', merge: step })}><${PageView} page=${{ date: page.date, style: page.style, paper: p.id, elements: [] }} w=${60} mode="sample" /><small>${p.name}</small></${Tile}>`)}</${Tiles}></div>`;
}

// ---------- 筆 ----------
const WAVE = Array.from({ length: 26 }, (_, i) => ({ x: 6 + i * 2.45, y: 20 - Math.sin(i / 4) * 7, p: 0.35 + 0.35 * Math.sin((i / 25) * Math.PI), t: i * 12 }));
export function useKit(page) {
  const k = settings.get('journal.pen', {}), b = brushOf(k.b || 'fountain'), [rub, setRub] = useState(false), c = k.c?.[b.id] || b.tone || styleOf(page.style).ink, w = k.w?.[b.id] || b.size;
  const set = (o) => { setRub(!!o.rub); if (o.rub) return; const id = o.b || b.id; settings.set('journal.pen', { b: id, c: { ...k.c, ...(o.c && { [id]: o.c }) }, w: { ...k.w, ...(o.w && { [id]: o.w }) } }); }; return [{ b: b.id, c, w, max: b.max, rub }, set];
}
export function PenTray({ page, kit, setKit, onPad }) {
  const wave = (b) => { const own = settings.peek('journal.pen', {}), c = own.c?.[b.id] || b.tone || styleOf(page.style).ink; return liveStroke(WAVE, { b: b.id, c, w: Math.min(b.size, 9) }, true); };
  return html`<div class="jn-tray is-pen"><div class="jn-brushes">${BRUSHES.map((b) => html`<${Tile} key=${b.id} label=${b.name} on=${!kit.rub && kit.b === b.id} onClick=${() => setKit({ b: b.id })}><svg viewBox="0 0 74 40" width="66" height="36" fill="none" stroke-linecap="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: wave(b) }}></svg><small>${b.name}</small></${Tile}>`)}</div>
    <div class="jn-penrow"><${IconBtn} n="eraser" label="橡皮擦" on=${kit.rub} onClick=${() => setKit({ rub: !kit.rub })} /><${ColorDots} label="顏色" colors=${inkDots(page)} value=${kit.c} onChange=${(c) => setKit({ c })} /></div>
    <div class="jn-penrow"><${Slider} label="粗細" value=${kit.w} min=${0.6} max=${kit.max || 16} step=${0.2} format=${(v) => `粗細 ${(+v).toFixed(1)}`} onChange=${(w) => setKit({ w })} /><${Btn} size="s" kind="plain" icon="pen-line" onClick=${onPad}>手寫板</${Btn}></div></div>`;
}
