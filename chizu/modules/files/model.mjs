// 3D 模型：轉、放大、看線框、看尺寸。讀檔和打光用編輯器的那一份。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { IconBtn, Spinner, useSize, cx } from '../../core/ui.mjs';
import { Cannot } from './cannot.mjs';

const num = (n) => (n >= 100 ? Math.round(n) : n >= 1 ? n.toFixed(2) : n.toPrecision(2)).toString();
const LIMIT = 220e6;
export function ModelView({ blob, r }) {
  const wrap = useRef(), canvas = useRef(), view = useRef(null), dim = useSize(wrap), [state, setState] = useState('load'), [wire, setWire] = useState(false), [info, setInfo] = useState(null), fingers = useRef(new Map()), gap = useRef(0), ext = r.ext === 'vrm' ? 'glb' : r.ext;
  useEffect(() => {
    let live = true; if (blob.size > LIMIT) { setState('這個模型太大，瀏覽器放不下。請用 3D 軟體打開。'); return undefined; }
    (async () => { const V = await import('../../editor/blocks/model3d-view.mjs').catch(() => { throw new Error('看 3D 的程式還沒下載到，連上網路後再打開一次。'); }), v = await V.show3d(canvas.current, await blob.arrayBuffer(), ext); if (!live) return v.stop(); view.current = v; v.resize(wrap.current.clientWidth, wrap.current.clientHeight); setInfo({ size: v.size, faces: v.faces }); return setState('ok'); })().catch((e) => { if (live) setState(/[\u4e00-\u9fff]/.test(e.message) ? e.message : '這個模型打不開，檔案可能壞了。'); });
    return () => { live = false; view.current?.stop(); view.current = null; };
  }, [blob]);
  useEffect(() => { if (dim?.w && dim?.h) view.current?.resize(dim.w, dim.h); }, [dim?.w, dim?.h]);
  const down = (e) => { if (e.button) return; fingers.current.set(e.pointerId, [e.clientX, e.clientY]); e.currentTarget.setPointerCapture(e.pointerId); gap.current = 0; }, up = (e) => { fingers.current.delete(e.pointerId); gap.current = 0; };
  const move = (e) => { const f = fingers.current, was = f.get(e.pointerId); if (!was) return; f.set(e.pointerId, [e.clientX, e.clientY]); if (f.size === 1) { view.current?.turn(e.clientX - was[0], e.clientY - was[1]); return; } const [a, b] = [...f.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap.current) view.current?.zoom(gap.current / d); gap.current = d; };
  const keys = (e) => { const v = view.current, k = { ArrowLeft: () => v.turn(-24, 0), ArrowRight: () => v.turn(24, 0), ArrowUp: () => v.turn(0, -24), ArrowDown: () => v.turn(0, 24), '+': () => v.zoom(0.88), '=': () => v.zoom(0.88), '-': () => v.zoom(1.14) }[e.key]; if (v && k) { e.preventDefault(); k(); } };
  // 滾輪要自己掛：框架掛的是 passive，擋不住整頁捲動
  useEffect(() => { const el = wrap.current; if (!el) return undefined; const w = (e) => { e.preventDefault(); view.current?.zoom(Math.exp(e.deltaY / 600)); }; el.addEventListener('wheel', w, { passive: false }); return () => el.removeEventListener('wheel', w); }, []);
  const bad = !['load', 'ok'].includes(state);
  return html`<div class="fx-3d" ref=${wrap}>${bad ? html`<${Cannot} icon="box" title="看不到這個模型" text=${state} />` : html`<canvas ref=${canvas} tabindex="0" role="img" aria-label=${`3D 模型 ${r.name}，用方向鍵轉、加減號放大縮小`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onKeyDown=${keys} onDblClick=${() => view.current?.reset()} />`}${state === 'load' && html`<div class="fx-wait"><${Spinner} /></div>`}
    ${state === 'ok' && html`<div class="fx-3d-b"><span>${info.size.map(num).join(' × ')}${/^gl/.test(ext) ? ' 公尺' : ''}<small>${info.faces.toLocaleString()} 面</small></span><${IconBtn} n="grid-3x3" label="只看線框" on=${wire} onClick=${() => { view.current?.wire(!wire); setWire(!wire); }} /><${IconBtn} n="zoom-in" label="放大" onClick=${() => view.current?.zoom(0.8)} /><${IconBtn} n="zoom-out" label="縮小" onClick=${() => view.current?.zoom(1.25)} /><${IconBtn} n="rotate-ccw" label="轉回正面" onClick=${() => view.current?.reset()} /></div>`}</div>`;
}
