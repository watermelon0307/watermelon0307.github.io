// 圖片：選照片，再挑要做什麼。全部在這台裝置上處理，不會上傳。
import { html, useState, useEffect, useRef } from '../../../core/lib.mjs';
import { Btn, IconBtn, Icon, Seg, Select, Slider, Options, Field, ColorDots, download, toast, pickFiles, useFileDrop, cx } from '../../../core/ui.mjs';
import { zip } from '../../../fmt/zip.mjs';
import { DropZone, sizeText, useKept, Tick } from '../parts.mjs';
import { TYPES, readImage, freeImage, shrink, cut, clean, collage, framed, toFile } from '../logic/canvas.mjs';

const JOBS = [{ v: 'small', label: '壓縮轉檔' }, { v: 'crop', label: '裁切' }, { v: 'clean', label: '去掉位置' }, { v: 'join', label: '拼貼' }, { v: 'frame', label: '邊框' }];
const nameWith = (name, ext, tail = '') => name.replace(/\.[^.]+$/, '') + tail + '.' + ext, extOf = (type) => TYPES.find((t) => t.v === type)?.ext || 'jpg';
async function saveAll(list) { if (list.length === 1) return download(list[0].blob, list[0].name, list[0].blob.type); const files = {}; for (const x of list) { let n = x.name, i = 2; while (files[n]) n = x.name.replace(/(\.[^.]+)$/, `-${i++}$1`); files[n] = { data: new Uint8Array(await x.blob.arrayBuffer()), level: 0 }; } download(await zip(files), '圖片.zip', 'application/zip'); }
const run = async (fn, busy) => { busy(true); try { await fn(); } catch (e) { toast(e.message || '沒有做成，再試一次', { tone: 'bad' }); } busy(false); };

function Shrink({ list, busy }) {
  const [o, setO] = useKept('image.shrink', { type: 'image/jpeg', quality: .8, max: 1920 }), [out, setOut] = useState({}), put = (p) => setO({ ...o, ...p }), turn = useRef(0);
  useEffect(() => { const mine = ++turn.current, t = setTimeout(async () => { for (const p of list) { try { const r = await shrink(p, o); if (mine !== turn.current) return; setOut((x) => ({ ...x, [p.id]: r })); } catch (e) { if (mine === turn.current) setOut((x) => ({ ...x, [p.id]: { error: e.message } })); } } }, 160); return () => { clearTimeout(t); turn.current++; }; }, [list, o]);
  const ready = list.filter((p) => out[p.id]?.blob), before = ready.reduce((n, p) => n + p.size, 0), after = ready.reduce((n, p) => n + out[p.id].blob.size, 0);
  return html`<div class="tb-form"><${Field} label="格式"><${Seg} block label="格式" value=${o.type} onChange=${(type) => put({ type })} options=${[...TYPES.map(({ v, label }) => ({ v, label })), { v: 'same', label: '不變' }]} /></${Field}>${o.type !== 'image/png' && html`<${Field} label=${`畫質 ${Math.round(o.quality * 100)}%`}><${Slider} label="畫質" min=${30} max=${100} value=${Math.round(o.quality * 100)} onChange=${(q) => put({ quality: q / 100 })} /></${Field}>`}
      <${Field} label="最長邊"><${Select} label="最長邊" value=${o.max} onChange=${(max) => put({ max })} options=${[{ v: 0, label: '不縮小' }, { v: 3000, label: '3000 px' }, { v: 1920, label: '1920 px，看螢幕剛好' }, { v: 1280, label: '1280 px' }, { v: 800, label: '800 px，貼文或信件' }, { v: 400, label: '400 px，頭像' }]} /></${Field}></div>
    <ul class="tb-imgs">${list.map((p) => { const r = out[p.id]; return html`<li key=${p.id}><img src=${p.url} alt="" /><div><b>${p.name}</b><small>${r?.error ? r.error : r ? html`${sizeText(p.size)} → <strong>${sizeText(r.blob.size)}</strong>・${r.w} × ${r.h}` : `${sizeText(p.size)}・算著…`}</small></div>${r?.blob && html`<${IconBtn} n="download" label=${'下載' + p.name} onClick=${() => download(r.blob, nameWith(p.name, extOf(r.type)), r.type)} />`}</li>`; })}</ul>
    <footer class="tb-foot"><span>${before ? (after < before ? `省了 ${Math.round((1 - after / before) * 100)}%` : '沒有變小，原本就壓過了') : ''}</span><${Btn} kind="primary" icon="download" disabled=${!ready.length} onClick=${() => run(() => saveAll(ready.map((p) => ({ blob: out[p.id].blob, name: nameWith(p.name, extOf(out[p.id].type)) }))), busy)}>${ready.length > 1 ? `全部下載（${ready.length}）` : '下載'}</${Btn}></footer>`;
}
const RATIOS = [['', '自由'], ['1:1', '1:1'], ['4:5', '4:5'], ['4:3', '4:3'], ['3:2', '3:2'], ['16:9', '16:9'], ['9:16', '9:16']];
function Crop({ list, busy }) {
  const [at, setAt] = useState(0), p = list[Math.min(at, list.length - 1)], [box, setBox] = useState({ x: .08, y: .08, w: .84, h: .84 }), [ratio, setRatio] = useState(''), [turn, setTurn] = useState(0), area = useRef(), grab = useRef(null), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const shaped = (r) => { if (!r) return; const [a, b] = r.split(':').map(Number), want = (a / b) * (p.h / p.w); let w = .9, h = w / want; if (h > .9) { h = .9; w = h * want; } setBox({ x: (1 - w) / 2, y: (1 - h) / 2, w, h }); };
  useEffect(() => { shaped(ratio); setTurn(0); }, [p.id]);
  const start = (kind) => (e) => { e.preventDefault(); e.stopPropagation(); area.current.setPointerCapture?.(e.pointerId); const r = area.current.getBoundingClientRect(); grab.current = { kind, x: e.clientX, y: e.clientY, r, box }; };
  const move = (e) => {
    const g = grab.current; if (!g) return; const dx = (e.clientX - g.x) / g.r.width, dy = (e.clientY - g.y) / g.r.height, b = g.box; if (g.kind === 'move') return setBox({ ...b, x: clamp(b.x + dx, 0, 1 - b.w), y: clamp(b.y + dy, 0, 1 - b.h) });
    const left = g.kind.includes('w'), top = g.kind.includes('n'), x2 = b.x + b.w, y2 = b.y + b.h; let w = clamp(b.w + (left ? -dx : dx), .04, left ? x2 : 1 - b.x), h = clamp(b.h + (top ? -dy : dy), .04, top ? y2 : 1 - b.y);
    if (ratio) { const [a, c] = ratio.split(':').map(Number), want = (a / c) * (p.h / p.w); h = w / want; const room = top ? y2 : 1 - b.y; if (h > room) { h = room; w = h * want; } } setBox({ x: left ? x2 - w : b.x, y: top ? y2 - h : b.y, w, h });
  };
  const nudge = (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); const k = e.shiftKey ? .05 : .01; setBox((b) => ({ ...b, x: clamp(b.x + d[0] * k, 0, 1 - b.w), y: clamp(b.y + d[1] * k, 0, 1 - b.h) })); };
  const save = () => run(async () => { const type = TYPES.some((t) => t.v === p.type) ? p.type : 'image/png', r = await cut(p, box, { type, turn }); download(r.blob, nameWith(p.name, extOf(type), '-裁切'), type); }, busy), side = turn % 180 ? [box.h * p.h, box.w * p.w] : [box.w * p.w, box.h * p.h];
  return html`${list.length > 1 && html`<div class="tb-strip">${list.map((x, i) => html`<button type="button" key=${x.id} class=${x === p ? 'is-on' : ''} aria-label=${x.name} onClick=${() => setAt(i)}><img src=${x.url} alt="" /></button>`)}</div>`}
    <div class="tb-crop"><div ref=${area} style=${{ aspectRatio: `${p.w} / ${p.h}`, '--r': p.w / p.h }} onPointerMove=${move} onPointerUp=${() => { grab.current = null; }} onPointerCancel=${() => { grab.current = null; }}><img src=${p.url} alt=${p.name} draggable=${false} /><div class="tb-crop-b" tabindex="0" role="group" aria-label="裁切範圍，方向鍵可以移動" style=${{ left: box.x * 100 + '%', top: box.y * 100 + '%', width: box.w * 100 + '%', height: box.h * 100 + '%' }} onPointerDown=${start('move')} onKeyDown=${nudge}>${['nw', 'ne', 'sw', 'se'].map((k) => html`<i key=${k} class=${'is-' + k} onPointerDown=${start(k)} />`)}</div></div></div>
    <div class="tb-line is-wrap"><${Seg} label="比例" size="s" value=${ratio} onChange=${(r) => { setRatio(r); shaped(r); }} options=${RATIOS.map(([v, label]) => ({ v, label }))} /><${IconBtn} n="rotate-cw" label="存的時候往右轉 90 度" on=${!!turn} onClick=${() => setTurn((turn + 90) % 360)} />${turn > 0 && html`<span class="tb-hint">存的時候轉 ${turn}°</span>`}</div>
    <footer class="tb-foot"><span>${Math.round(side[0])} × ${Math.round(side[1])}</span><${Btn} kind="primary" icon="download" onClick=${save}>下載裁好的</${Btn}></footer>`;
}
function Clean({ list, busy }) {
  const tell = (x) => [x.exif.gps && '拍攝地點', x.exif.camera && x.exif.camera, x.exif.date && x.exif.date.replace(/^(\d{4}):(\d\d):(\d\d)/, '$1/$2/$3').slice(0, 16)].filter(Boolean).join('、'), gps = list.filter((p) => p.exif.gps).length;
  return html`<p class="tb-hint">${gps ? `有 ${gps} 張照片寫著是在哪裡拍的。傳給別人之前可以先拿掉。` : '這些照片裡沒有寫位置。'}</p><ul class="tb-imgs">${list.map((p) => html`<li key=${p.id}><img src=${p.url} alt="" /><div><b>${p.name}</b><small class=${p.exif.gps ? 'is-warn' : ''}>${p.exif.any ? tell(p) || '有一些相機資料' : '沒有藏東西'}</small></div>${p.exif.gps && html`<${Icon} n="map-pin" />`}</li>`)}</ul>
    <footer class="tb-foot"><span>畫質不會變差</span><${Btn} kind="primary" icon="download" onClick=${() => run(async () => { const out = []; for (const p of list) out.push({ blob: (await clean(p)).blob, name: p.name }); await saveAll(out); toast('位置和相機資料都拿掉了'); }, busy)}>拿掉再下載</${Btn}></footer>`;
}
const WAYS = [{ v: 'grid', label: '格子', icon: 'grid-2x2' }, { v: 'column', label: '接成長圖', icon: 'rows-3' }, { v: 'row', label: '排一列', icon: 'columns-3' }], PAPERS = [['#ffffff', '白'], ['#fff9ed', '奶油'], ['#ffd66b', '起司黃'], ['#eeaab0', '草莓粉'], ['#a3c8de', '海鹽藍'], ['#b4cb95', '抹茶綠'], ['#2f2822', '深可可']];
/** 畫好的圖放在畫面上；設定改了就重畫 */
function Drawn({ make, deps, onReady }) { const box = useRef(); useEffect(() => { const t = setTimeout(() => { try { const c = make(); c.className = 'tb-canvas'; box.current?.replaceChildren(c); onReady(c); } catch (e) { toast(e.message, { tone: 'bad' }); } }, 60); return () => clearTimeout(t); }, deps); return html`<div class="tb-drawn" ref=${box} />`; }
function Join({ list, busy }) {
  const [o, setO] = useKept('image.join', { way: 'grid', gap: 16, radius: 0, bg: '#ffffff' }), put = (p) => setO({ ...o, ...p }), out = useRef();
  if (list.length < 2) return html`<p class="tb-hint">再加一張照片就能拼。</p>`;
  return html`<${Drawn} deps=${[list, o]} make=${() => collage(list, o)} onReady=${(c) => { out.current = c; }} /><div class="tb-form"><${Options} row cols=${3} label="怎麼排" value=${o.way} onChange=${(way) => put({ way })} options=${WAYS} /><div class="cz-form-2"><${Field} label="間隔"><${Slider} label="間隔" min=${0} max=${80} value=${o.gap} onChange=${(gap) => put({ gap })} /></${Field}><${Field} label="圓角"><${Slider} label="圓角" min=${0} max=${80} value=${o.radius} onChange=${(radius) => put({ radius })} /></${Field}></div><${Field} label="底色"><${ColorDots} value=${o.bg} colors=${PAPERS} onChange=${(bg) => put({ bg })} /></${Field}></div>
    <footer class="tb-foot"><span /><${Btn} kind="primary" icon="download" onClick=${() => run(async () => download(await toFile(out.current, 'image/jpeg', .92), '拼貼.jpg', 'image/jpeg'), busy)}>下載拼好的</${Btn}></footer>`;
}
function Frame({ list, busy }) {
  const [o, setO] = useKept('image.frame', { color: '#ffffff', size: 6, radius: 0, ratio: '', polaroid: false }), put = (p) => setO({ ...o, ...p });
  const save = () => run(async () => { const out = []; for (const p of list) out.push({ blob: await toFile(framed(p, o), 'image/jpeg', .92), name: nameWith(p.name, 'jpg', '-邊框') }); await saveAll(out); }, busy);
  return html`<${Drawn} deps=${[list, o]} make=${() => framed(list[0], o)} onReady=${() => {}} /><div class="tb-form"><${Field} label="顏色"><${ColorDots} value=${o.color} colors=${PAPERS} onChange=${(color) => put({ color })} /></${Field}><div class="cz-form-2"><${Field} label="粗細"><${Slider} label="粗細" min=${0} max=${25} value=${o.size} onChange=${(size) => put({ size })} /></${Field}><${Field} label="圓角"><${Slider} label="圓角" min=${0} max=${20} value=${o.radius} onChange=${(radius) => put({ radius })} /></${Field}></div><${Field} label="補成比例"><${Seg} label="比例" value=${o.ratio} onChange=${(ratio) => put({ ratio })} options=${[{ v: '', label: '不用' }, { v: '1:1', label: '1:1' }, { v: '4:5', label: '4:5' }, { v: '9:16', label: '9:16' }]} /></${Field}><${Tick} on=${o.polaroid} onChange=${(polaroid) => put({ polaroid })} label="像拍立得，下面留寬一點" /></div>
    <footer class="tb-foot"><span /><${Btn} kind="primary" icon="download" onClick=${save}>${list.length > 1 ? `全部下載（${list.length}）` : '下載'}</${Btn}></footer>`;
}
const VIEWS = { small: Shrink, crop: Crop, clean: Clean, join: Join, frame: Frame };
export function Images() {
  const [list, setList] = useKept('image.list', []), [job, setJob] = useKept('image.job', 'small'), [busy, setBusy] = useState(false), box = useRef(), View = VIEWS[job];
  const add = async (files) => { const good = []; for (const f of files) { if (!/^image\//.test(f.type) && !/\.(jpe?g|png|webp|gif|heic|avif|bmp)$/i.test(f.name)) continue; try { good.push(await readImage(f)); } catch (e) { toast(e.message, { tone: 'bad' }); } } if (good.length) setList((l) => [...l, ...good]); else if (files.length) toast('裡面沒有打得開的圖片', { tone: 'warn' }); };
  useFileDrop(box, ({ files }) => add(files));
  useEffect(() => { const paste = (e) => { const f = [...(e.clipboardData?.files || [])].filter((x) => x.type.startsWith('image/')); if (f.length) { e.preventDefault(); add(f); } }; addEventListener('paste', paste); return () => removeEventListener('paste', paste); }, []);
  if (!list.length) return html`<div ref=${box}><${DropZone} multiple accept="image/*" icon="image" title="選照片" sub="可以選很多張，也可以直接貼上。只在這台裝置上處理" onFiles=${add} /></div>`;
  return html`<div class=${cx('tb-image', busy && 'is-busy')} ref=${box}><div class="tb-line"><${Seg} label="要做什麼" value=${job} onChange=${setJob} options=${JOBS} /><span class="sp" /><${IconBtn} n="image-plus" label="再加照片" onClick=${async () => add(await pickFiles({ accept: 'image/*', multiple: true }) || [])} /><${IconBtn} n="x" label="全部拿掉" onClick=${() => { list.forEach(freeImage); setList([]); }} /></div><${View} key=${job} list=${list} busy=${setBusy} /></div>`;
}
