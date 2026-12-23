// 3D 模型：拖曳轉、滾輪或兩指縮放、點兩下回到原本的角度。不用外掛套件，自己用 WebGL 畫。
import { html, useRef, useState, useEffect } from '../../core/lib.mjs';
import { IconBtn, Icon, Spinner } from '../../core/ui/base.mjs';
import { toast } from '../../core/ui/overlay.mjs';
import { blobs } from '../../core/blobs.mjs';
import { readMesh } from '../mesh.mjs';
import { PickRow, Lost, saveFile, saveAs } from './pick.mjs';
import { Tall } from './graph.mjs';

const VS = 'attribute vec3 p,n,c;uniform mat4 m;uniform mat3 r;varying vec3 vn,vc;void main(){vn=r*n;vc=c;gl_Position=m*vec4(p,1.);}';
const FS = 'precision mediump float;varying vec3 vn,vc;uniform vec3 tint;uniform float own;void main(){vec3 n=normalize(vn);if(!gl_FrontFacing)n=-n;float d=max(dot(n,normalize(vec3(.35,.8,.55))),0.);float s=max(dot(n,normalize(vec3(-.6,.1,.5))),0.);vec3 c=mix(tint,vc,own);gl_FragColor=vec4(c*(.42+.55*d+.16*s),1.);}';
const rgb = (el, v) => { const x = document.createElement('i'); x.style.color = v; el.append(x); const m = getComputedStyle(x).color.match(/[\d.]+/g).map(Number); x.remove(); return m.slice(0, 3).map((k) => k / 255); };
export function show(canvas, mesh) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true }); if (!gl) return null;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }, pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  const buf = (name, data) => { const l = gl.getAttribLocation(pr, name); if (l < 0) return; if (!data) { gl.disableVertexAttribArray(l); gl.vertexAttrib3f(l, 1, 1, 1); return; } gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0); };
  buf('p', mesh.pos); buf('n', mesh.nor); buf('c', mesh.col); gl.enable(gl.DEPTH_TEST);
  const c = mesh.min.map((v, i) => (v + mesh.max[i]) / 2), R = Math.hypot(...mesh.max.map((v, i) => v - mesh.min[i])) / 2 || 1, U = (n) => gl.getUniformLocation(pr, n), st = { yaw: 0.6, pitch: 0.35, zoom: 1 }; let raf = 0;
  const paint = () => {
    raf = 0; const d = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const cy = Math.cos(st.yaw), sy = Math.sin(st.yaw), cp = Math.cos(st.pitch), sp = Math.sin(st.pitch), r = [cy, sp * sy, -cp * sy, 0, cp, sp, sy, -sp * cy, cp * cy], far = 3.2 / st.zoom, a = w / h, f = 1.9 * Math.min(1, a), near = 0.05, zf = 60;
    const s = 1 / R, t = [0, 1, 2].map((i) => -(r[i] * c[0] + r[i + 3] * c[1] + r[i + 6] * c[2]) * s); const P = [f / a, 0, 0, 0, 0, f, 0, 0, 0, 0, (zf + near) / (near - zf), -1, 0, 0, (2 * zf * near) / (near - zf), 0], V = [r[0] * s, r[1] * s, r[2] * s, 0, r[3] * s, r[4] * s, r[5] * s, 0, r[6] * s, r[7] * s, r[8] * s, 0, t[0], t[1], t[2] - far, 1], M = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) M[i * 4 + j] += P[k * 4 + j] * V[i * 4 + k];
    gl.uniformMatrix4fv(U('m'), false, M); gl.uniformMatrix3fv(U('r'), false, r); gl.uniform3fv(U('tint'), rgb(canvas.parentElement, 'var(--caramel)')); gl.uniform1f(U('own'), mesh.col ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }, ask = () => { raf ||= requestAnimationFrame(paint); }; ask();
  return { st, ask, stop: () => { cancelAnimationFrame(raf); gl.getExtension('WEBGL_lose_context')?.loseContext(); } };
}
function Model({ b, ed, up }) {
  const c = useRef(), v = useRef(), [s, set] = useState('load'), pts = useRef(new Map());
  useEffect(() => { if (!b.blobId) return; let on = true, ro; set('load'); blobs.get(b.blobId).then(async (o) => { if (!on) return; if (!o) { set('lost'); return; } try { const m = readMesh(await o.blob.arrayBuffer(), o.name); if (!on) return; v.current = show(c.current, m); if (!v.current) { set('這台裝置不能顯示 3D'); return; } ro = new ResizeObserver(() => v.current?.ask()); ro.observe(c.current); set('ok'); } catch (e) { set(e.message); } }); return () => { on = false; ro?.disconnect(); v.current?.stop(); v.current = null; }; }, [b.blobId]);
  if (!b.blobId) return ed ? html`<${PickRow} id=${b.id} icon="box" text="放一個 3D 模型：STL、OBJ、GLB" accept=".stl,.obj,.glb,.gltf" onFiles=${async (f) => { if (!/\.(stl|obj|glb|gltf)$/i.test(f[0].name)) { toast('要 STL、OBJ 或 GLB 檔', { tone: 'warn' }); return; } up({ ...(await saveFile(f[0])), name: f[0].name }, { label: '放進 3D 模型' }); }} />` : null;
  if (s === 'lost') return html`<${Lost} name=${b.name} />`;
  const turn = (dx, dy) => { const x = v.current; if (!x) return; x.st.yaw += dx; x.st.pitch = Math.max(-1.5, Math.min(1.5, x.st.pitch + dy)); x.ask(); }, zoom = (k) => { const x = v.current; if (!x) return; x.st.zoom = Math.max(0.3, Math.min(6, x.st.zoom * k)); x.ask(); };
  const down = (e) => { c.current.setPointerCapture(e.pointerId); pts.current.set(e.pointerId, e); }, up2 = (e) => pts.current.delete(e.pointerId), gap = () => { const [p, q] = [...pts.current.values()]; return Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY); };
  const move = (e) => { const p = pts.current.get(e.pointerId); if (!p) return; const two = pts.current.size > 1, d0 = two && gap(); pts.current.set(e.pointerId, e); if (two) zoom(gap() / (d0 || 1)); else turn((e.clientX - p.clientX) * 0.01, (e.clientY - p.clientY) * 0.01); };
  const key = (e) => { const d = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); turn(...d); } else if (e.key === '+' || e.key === '=') zoom(1.15); else if (e.key === '-') zoom(1 / 1.15); };
  return html`<div class="ed-3d"><${Tall} b=${b} up=${ed && up} def=${320} min=${160}><canvas ref=${c} tabindex="0" role="img" aria-label=${`3D 模型${b.name ? '：' + b.name : ''}，方向鍵轉動`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up2} onPointerCancel=${up2} onKeyDown=${key} onWheel=${(e) => { if (!e.ctrlKey && !e.metaKey && document.activeElement !== c.current) return; e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.002)); }} onDblClick=${() => { const x = v.current; if (x) { Object.assign(x.st, { yaw: 0.6, pitch: 0.35, zoom: 1 }); x.ask(); } }} />${s === 'load' ? html`<${Spinner} />` : s !== 'ok' && html`<p><${Icon} n="triangle-alert" />${s}</p>`}</${Tall}><div class="ed-under"><b>${b.name || '3D 模型'}</b><s /><${IconBtn} n="zoom-in" size="s" label="放大" onClick=${() => zoom(1.25)} /><${IconBtn} n="zoom-out" size="s" label="縮小" onClick=${() => zoom(0.8)} /><${IconBtn} n="download" size="s" label="下載" onClick=${async () => { const o = await blobs.get(b.blobId); saveAs(o?.blob, o?.name || '模型'); }} /></div></div>`;
}
export default { model3d: Model };
