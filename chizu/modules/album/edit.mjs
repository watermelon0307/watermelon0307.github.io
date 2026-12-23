// 修圖：濾鏡、調整、裁切。原檔不動，隨時可以回到原圖再改。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { beforeLeave, useBare, usePane } from '../../core/router.mjs';
import { Btn, Icon, IconBtn, Seg, Slider, Spinner, confirm, cx, useHotkey, useSize } from '../../core/ui.mjs';
import { Gone, attempt, chunk } from '../home/life/kit.mjs';
import { toBlob } from '../home/life/photo.mjs';
import { keepThumb } from '../files/about.mjs';
import { photoOf, takenOf } from './data.mjs';
import { LOOKS, PLAIN, cropTo, dragCrop, frameOf, isPlain, render } from './recipe.mjs';
import { shrinkTo } from './thumb.mjs';

const TUNES = [['light', '亮度'], ['contrast', '對比'], ['shade', '暗部'], ['warm', '冷暖'], ['color', '鮮豔'], ['fade', '霧面', 0], ['grain', '顆粒', 0], ['edge', '暗角', 0]], RATIOS = [['free', '自由', null], ['old', '原比例', 'old'], ['1', '1:1', 1], ['4-5', '4:5', 0.8], ['3-2', '3:2', 1.5], ['16-9', '16:9', 16 / 9]];
export default function Edit({ id }) {
  const pane = usePane(), o = photoOf(id), [bmp, setBmp] = useState(null), [bad, setBad] = useState(''), [r, setR] = useState(() => ({ ...PLAIN, ...o?.edit })), [tab, setTab] = useState('look'), [old, setOld] = useState(false), [busy, setBusy] = useState(false), first = useRef(JSON.stringify(r)), dirty = useRef(false); useBare(true);
  dirty.current = JSON.stringify(r) !== first.current; const put = (p) => setR((x) => ({ ...x, ...p }));
  useEffect(() => { let live = true, img = null; (async () => { const b = await blobs.blob(o?.blobId); if (!b) throw new Error('這張照片不在這台裝置上，等同步完再修。'); img = await createImageBitmap(b, { imageOrientation: 'from-image' }); if (live) setBmp(img); else img.close?.(); })().catch((e) => live && setBad(e.message || '這張照片打不開')); return () => { live = false; img?.close?.(); }; }, [o?.blobId]);
  useEffect(() => beforeLeave(async () => !dirty.current || confirm({ title: '還沒存，要放棄這次修的嗎', ok: '放棄', danger: true })), []); useHotkey('Escape', () => pane.back());
  if (!o) return html`<${Gone} what="這張照片" home="#/album" />`;
  const save = async (copy) => {
    setBusy(true); await new Promise((ok) => setTimeout(ok, 30));
    const ok = await attempt(async () => {
      if (!copy && isPlain(r)) { store.update(o.id, { edit: null, edited: null }, { label: '回到原圖' }); return true; }
      const c = render(bmp, r), blob = await toBlob(c, 'image/jpeg', 0.92), blobId = await blobs.put(blob, { name: `${o.title}（修過）.jpg` }), s = await shrinkTo(blob); if (s) await keepThumb(blobId, s.blob);
      if (!copy) { store.update(o.id, { edit: r, edited: { blobId, w: c.width, h: c.height } }, { label: '修圖' }); return true; }
      store.create('media', { title: o.title, mediaType: 'image', blobId, mime: 'image/jpeg', size: blob.size, fileName: `${o.title}（修過）.jpg`, icon: 'image', w: c.width, h: c.height, takenAt: takenOf(o), pal: o.pal || [], spot: o.spot || null, people: (o.people || []).map(({ id: who, name }) => ({ ...(who && { id: who }), name })), note: o.note || '', tags: o.tags || [] }, { label: '另存一張' }); return true;
    }, copy ? '另外存了一張' : '修好了，原圖還在'); setBusy(false); if (ok) { dirty.current = false; first.current = JSON.stringify(r); pane.back(); }
  };
  return html`<div class="al-e"><header><${IconBtn} n="x" label="不改了" onClick=${() => pane.back()} /><${Seg} label="要做什麼" value=${tab} onChange=${setTab} options=${[{ v: 'look', label: '濾鏡' }, { v: 'tune', label: '調整' }, { v: 'crop', label: '裁切' }]} /><${Btn} kind="primary" busy=${busy} disabled=${!bmp || !dirty.current} onClick=${() => save(false)}>完成</${Btn}></header>
    ${bad ? html`<p class="al-e-bad">${bad}</p>` : bmp ? html`<${Canvas} bmp=${bmp} r=${old ? PLAIN : r} crop=${tab === 'crop'} put=${put} />` : html`<div class="al-e-bad"><${Spinner} /></div>`}
    <div class="al-e-x">${tab !== 'crop' && html`<button type="button" onPointerDown=${() => setOld(true)} onPointerUp=${() => setOld(false)} onPointerLeave=${() => setOld(false)} onPointerCancel=${() => setOld(false)}><${Icon} n="eye" />按住看原圖</button>`}<button type="button" disabled=${isPlain(r)} onClick=${() => setR({ ...PLAIN })}><${Icon} n="undo-2" />全部還原</button><button type="button" disabled=${!bmp || isPlain(r) || busy} onClick=${() => save(true)}><${Icon} n="copy-plus" />另存一張</button></div>
    <div class="al-e-t">${bmp && (tab === 'look' ? html`<${Looks} bmp=${bmp} r=${r} put=${put} />` : tab === 'tune' ? html`<${Tunes} r=${r} put=${put} />` : html`<${Crops} bmp=${bmp} r=${r} put=${put} />`)}</div></div>`;
}
/** 畫面大小的預覽；調整時用小一點的圖算，手機才跟得上 */
function Canvas({ bmp, r, crop, put }) {
  const box = useRef(), cv = useRef(), { w: W, h: H } = useSize(box), [fw, fh] = frameOf(bmp.width, bmp.height, r), [, , cw, ch] = crop || !r.crop ? [0, 0, 1, 1] : r.crop, k = W > 0 ? Math.min((W - 24) / (fw * cw), (H - 24) / (fh * ch)) : 0, w = fw * cw * k, h = fh * ch * k;
  useEffect(() => { if (!k) return; const t = requestAnimationFrame(() => { const src = render(bmp, r, { max: Math.min(1300, Math.max(w, h) * Math.min(2, devicePixelRatio || 1)), whole: crop }), el = cv.current; if (!el) return; el.width = src.width; el.height = src.height; el.getContext('2d').drawImage(src, 0, 0); }); return () => cancelAnimationFrame(t); }, [bmp, JSON.stringify(r), crop, k > 0, Math.round(w), Math.round(h)]);
  return html`<div class="al-e-c" ref=${box}>${k > 0 && html`<div style=${{ width: `${w}px`, height: `${h}px` }}><canvas ref=${cv} />${crop && html`<${Frame} box=${r.crop || [0, 0, 1, 1]} w=${w} h=${h} ratio=${r.lock ? (r.lock === 'old' ? fw / fh : r.lock) * (h / w) : null} onChange=${(c) => put({ crop: c.every((v, i) => Math.abs(v - [0, 0, 1, 1][i]) < 0.004) ? null : c })} />`}</div>`}</div>`;
}
function Frame({ box, w, h, ratio, onChange }) {
  const g = useRef(null), down = (part) => (e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); g.current = { part, x: e.clientX, y: e.clientY, box }; }, move = (e) => { const s = g.current; if (s) onChange(dragCrop(s.box, s.part, (e.clientX - s.x) / w, (e.clientY - s.y) / h, ratio)); }, up = () => { g.current = null; };
  const key = (part) => (e) => { const d = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key]; if (d) { e.preventDefault(); onChange(dragCrop(box, part, ...d, ratio)); } }, [x, y, cw, ch] = box, on = (part) => ({ onPointerDown: down(part), onPointerMove: move, onPointerUp: up, onPointerCancel: up, onKeyDown: key(part), tabindex: 0 });
  return html`<div class="al-crop" style=${{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${cw * 100}%`, height: `${ch * 100}%` }} role="group" aria-label="裁切範圍，方向鍵可以移動" ...${on('move')}>${['nw', 'ne', 'sw', 'se'].map((c, i) => html`<i key=${c} class=${'is-' + c} role="slider" aria-label=${['左上角', '右上角', '左下角', '右下角'][i]} aria-valuenow=${Math.round(cw * 100)} ...${on(c)} />`)}</div>`;
}
function Looks({ bmp, r, put }) {
  const base = useMemo(() => render(bmp, { ...PLAIN, turn: r.turn, flip: r.flip }, { max: 150, color: false }), [bmp, r.turn, r.flip]);
  return html`<div class="al-looks" role="radiogroup" aria-label="濾鏡">${LOOKS.map((l) => html`<button type="button" key=${l.id} role="radio" aria-checked=${r.look === l.id} class=${cx(r.look === l.id && 'is-on')} onClick=${() => put({ look: l.id, amount: 1 })}><${Mini} base=${base} look=${l.id} /><span>${l.name}</span></button>`)}</div>${r.look !== 'none' && html`<${Slider} label="濃淡" value=${Math.round(r.amount * 100)} min=${10} max=${100} onChange=${(v) => put({ amount: v / 100 })} format=${(v) => v + '%'} />`}`;
}
const Mini = ({ base, look }) => { const cv = useRef(); useEffect(() => { const c = render(base, { ...PLAIN, look }), el = cv.current, s = Math.min(c.width, c.height); el.width = el.height = s; el.getContext('2d').drawImage(c, (c.width - s) / 2, (c.height - s) / 2, s, s, 0, 0, s, s); }, [base, look]); return html`<canvas ref=${cv} />`; };
const Tunes = ({ r, put }) => html`<div class="al-tunes">${chunk(TUNES, 4).map((l, i) => html`<div key=${i}>${l.map(([k, name, min = -100]) => html`<${Slider} key=${k} label=${name} value=${Math.round((r[k] || 0) * 100)} min=${min} max=${100} onChange=${(v) => put({ [k]: v / 100 })} />`)}</div>`)}</div>`;
function Crops({ bmp, r, put }) {
  const [W, H] = frameOf(bmp.width, bmp.height, r), turn = () => put({ turn: (r.turn + 1) % 4, crop: null, lock: null });
  return html`<div class="al-crops"><div class="al-crops-b"><button type="button" onClick=${turn}><${Icon} n="rotate-cw" />轉 90 度</button><button type="button" aria-pressed=${r.flip} class=${cx(r.flip && 'is-on')} onClick=${() => put({ flip: !r.flip })}><${Icon} n="flip-horizontal" />左右相反</button></div><div class="al-crops-r">${RATIOS.map(([k, name, v]) => html`<button type="button" key=${k} class=${cx((r.lock ?? null) === v && 'is-on')} onClick=${() => put({ lock: v, crop: v ? cropTo(W, H, v === 'old' ? W / H : v) : r.crop })}>${name}</button>`)}</div><${Slider} label="轉正" value=${r.tilt} min=${-15} max=${15} step=${0.5} onChange=${(v) => put({ tilt: v })} format=${(v) => `${v}°`} /></div>`;
}
