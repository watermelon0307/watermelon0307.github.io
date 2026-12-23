// 3D 模型：GLB、OBJ、STL。拖曳旋轉、兩指或 ⌘＋滾輪縮放、點兩下回到原來的角度。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { blobs } from '../../core/blobs.mjs';
import { useSize } from '../../core/ui/hooks.mjs';
import { prompt } from '../../core/ui/overlay.mjs';
import { extOf } from '../../fmt/media.mjs';
import { defineBlock } from '../registry.mjs';
import { Box, Tool, More, Fill, Trouble, Wait, HeightGrip, useHeavy, useNear, putFile, saveFile, webUrl } from './kit.mjs';

const OK = ['glb', 'gltf', 'obj', 'stl'], load = () => import('./model3d-view.mjs');
const check = (name) => { const ext = extOf(name); if (!OK.includes(ext)) throw new Error('放 GLB、OBJ 或 STL 檔'); return ext; };
async function bytes(b) { if (b.blobId) { const blob = await blobs.blob(b.blobId); if (!blob) throw new Error('這個模型不在這台裝置上'); return blob.arrayBuffer(); } let r; try { r = await fetch(b.url); } catch { throw new Error('連不到這個網址，或對方不讓別的網站讀取'); } if (!r.ok) throw new Error('這個網址沒有檔案了'); return r.arrayBuffer(); }

function Stage({ V, block, h, readOnly, update, selected }) {
  const wrap = useRef(), canvas = useRef(), view = useRef(null), dim = useSize(wrap), [state, setState] = useState('load');
  useEffect(() => {
    let live = true; setState('load');
    bytes(block).then((buf) => live && V.show3d(canvas.current, buf, block.ext || extOf(block.name || block.url || '') || 'glb')).then(async (v) => {
      if (!v) return; if (!live) return v.stop();
      view.current = v; v.resize(wrap.current.clientWidth, wrap.current.clientHeight); setState('ok');
      if (!readOnly && block.blobId && !block.poster) { const shot = await v.shot(); if (shot && live) update({ poster: await blobs.put(shot, { name: '模型預覽.webp' }) }, { label: '模型預覽', merge: 'poster' + block.id }); }       // 卡片預覽與匯出用的一張圖
      return undefined;
    }).catch((e) => { if (live) { console.warn(e); setState(e.message && /[\u4e00-\u9fff]/.test(e.message) ? e.message : '這個模型打不開'); } });
    return () => { live = false; view.current?.stop(); view.current = null; };
  }, [block.blobId, block.url]);
  useEffect(() => { if (dim?.w) view.current?.resize(dim.w, h); }, [dim?.w, h]);
  const fingers = useRef(new Map()), gap = useRef(0);
  const down = (e) => { if (e.button) return; fingers.current.set(e.pointerId, [e.clientX, e.clientY]); e.currentTarget.setPointerCapture(e.pointerId); gap.current = 0; };
  const move = (e) => {
    const f = fingers.current, was = f.get(e.pointerId); if (!was) return;
    f.set(e.pointerId, [e.clientX, e.clientY]);
    if (f.size === 1) return void view.current?.turn(e.clientX - was[0], e.clientY - was[1]);
    const [a, b] = [...f.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap.current) view.current?.zoom(gap.current / d); gap.current = d;
    return undefined;
  };
  const up = (e) => { fingers.current.delete(e.pointerId); gap.current = 0; };
  useEffect(() => { const el = canvas.current, wheel = (e) => { if (!e.ctrlKey && !e.metaKey && !el.closest('.is-sel')) return; e.preventDefault(); view.current?.zoom(Math.exp(e.deltaY * 0.0016)); }; el.addEventListener('wheel', wheel, { passive: false }); return () => el.removeEventListener('wheel', wheel); }, []);
  const key = (e) => { const d = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key]; if (d) { e.preventDefault(); view.current?.turn(...d); } else if (e.key === '+' || e.key === '=') view.current?.zoom(0.85); else if (e.key === '-') view.current?.zoom(1.18); };
  return html`<div class="eb-3d" ref=${wrap} style=${{ height: h + 'px' }}><canvas ref=${canvas} tabindex="0" role="img" aria-label=${`3D 模型 ${block.name || ''}，方向鍵旋轉`} data-live="" style=${{ touchAction: selected ? 'none' : 'pan-y', visibility: state === 'ok' ? undefined : 'hidden' }} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onDblClick=${() => view.current?.reset()} onKeyDown=${key} />
    ${state === 'load' ? html`<${Wait} h=${h} text="打開模型中" />` : state !== 'ok' && html`<${Trouble} icon="box" text=${state} />`}</div>`;
}
function ModelBlock({ block, update, api, readOnly, selected }) {
  const box = useRef(), near = useNear(box), has = !!(block.blobId || block.url), [V, err, again] = useHeavy('model3d', load, near && has), [live, setLive] = useState(null), [swap, setSwap] = useState(false), h = live ?? (block.h || 320);
  if (!has || swap) return readOnly ? null : html`<${Box} kind="model" ...${{ selected, readOnly }}><${Fill} icon="box" title=${swap ? '換一個 3D 模型' : '放一個 3D 模型'} hint="GLB、OBJ、STL" onFiles=${async ([f]) => { const ext = check(f.name); update({ ...(await putFile(f)), name: f.name, ext, poster: undefined }, { label: '放 3D 模型' }); setSwap(false); }}
      url=${{ placeholder: '模型檔的網址', onUrl: (t) => { const url = webUrl(t), ext = check(new URL(url).pathname); update({ url, blobId: undefined, name: new URL(url).pathname.split('/').pop(), ext, poster: undefined }, { label: '放 3D 模型' }); setSwap(false); } }}>${swap && html`<${Tool} n="x" label="不換了" onClick=${() => setSwap(false)} />`}</${Fill}></${Box}>`;
  const more = () => [{ label: '改名稱', icon: 'pencil', run: async () => { const v = await prompt({ title: '名稱', value: block.name || '' }); if (v !== null) update({ name: v.trim() }, { label: '改名稱' }); } }, { label: '換一個', icon: 'replace', run: () => setSwap(true) }, { label: '下載', icon: 'download', run: () => saveFile(block, block.name) }];
  return html`<${Box} kind="model" ...${{ selected, readOnly }} tools=${html`<${More} items=${more} />`}><div ref=${box}>${err ? html`<${Trouble} icon="box" text="3D 的程式還沒下載到，連上網路後再試一次"><${Tool} n="refresh-cw" label="再試一次" onClick=${again} /></${Trouble}>` : V ? html`<${Stage} ...${{ V, block, h, readOnly, update, selected }} />` : html`<${Wait} h=${h} />`}</div>
    ${!readOnly && html`<${HeightGrip} h=${h} min=${180} max=${900} onLive=${setLive} onDone=${(v) => update({ h: v }, { label: '調整高度', merge: 'h' + block.id })} />`}</${Box}>`;
}
defineBlock({ type: 'model3d', name: '3D 模型', group: 'visual', icon: 'box', keywords: '3d model glb obj stl gltf 立體 列印', View: ModelBlock, toText: (b) => b.name || '' });
