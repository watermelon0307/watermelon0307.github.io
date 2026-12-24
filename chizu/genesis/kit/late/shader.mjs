// 自訂繪圖：WebGL 片段著色器。起點與內建的數值在 shaders.mjs。
// 只在看得到的時候動；開了減少動畫就停在一格；資料、指標、主題顏色都會送進去。
import { html, useEffect, useRef, useState } from '../../../core/lib.mjs';
import { Icon, loadCSS, reduced, useSize } from '../../../core/ui.mjs';
import { valueOf } from '../../node.mjs';
import { tap, words } from '../parts.mjs';
import { STARTS, explain, wrapCode } from './shaders.mjs';

export const css = loadCSS(new URL('./shader.css', import.meta.url).href);
const VERTEX = 'attribute vec2 a;varying vec2 v_uv;void main(){v_uv=a*.5+.5;gl_Position=vec4(a,0.,1.);}', STILL_AT = 9;
const NAMES = ['u_res', 'u_time', 'u_mouse', 'u_down', 'u_data', 'u_num', 'u_a', 'u_b', 'u_c', 'u_bg', 'u_ink'], COLORS = { u_a: '--gl-a', u_b: '--gl-b', u_c: '--gl-c', u_bg: '--gl-bg', u_ink: '--ink' };

class CodeError extends Error { constructor(at) { super(at.text); this.at = at; } }
function compile(gl, kind, text, src) {
  const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) { const log = gl.getShaderInfoLog(s); gl.deleteShader(s); throw new CodeError(explain(log, src)); } return s;
}
function program(gl, src) {
  const g = gl.createProgram(), a = compile(gl, gl.VERTEX_SHADER, VERTEX), b = compile(gl, gl.FRAGMENT_SHADER, wrapCode(src), src);
  gl.attachShader(g, a); gl.attachShader(g, b); gl.linkProgram(g); if (!gl.getProgramParameter(g, gl.LINK_STATUS) && !gl.isContextLost()) throw new CodeError({ line: 0, text: '這段程式太複雜，這台裝置畫不動' });
  gl.useProgram(g); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const at = gl.getAttribLocation(g, 'a'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  return { g, at: Object.fromEntries(NAMES.map((n) => [n, gl.getUniformLocation(g, n)])) };
}
// 主題的顏色可能是各種寫法，畫一個點再讀回來最準
let ink = null;
function colorOf(el, name) { ink ||= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }); ink.fillStyle = '#888'; ink.fillStyle = getComputedStyle(el).getPropertyValue(name).trim() || '#888'; ink.fillRect(0, 0, 1, 1); return [...ink.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((x) => x / 255); }
const realColors = (probe) => Object.fromEntries(Object.entries(COLORS).map(([k, name]) => { probe.style.color = `var(${name})`; probe.style.setProperty('--probe', getComputedStyle(probe).color); return [k, colorOf(probe, '--probe')]; }));

/** 開一張畫布，回傳 { update, stop } */
function run(canvas, probe, live, onError) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }); if (!gl) return null;
  let pen = null, src = null, seen = false, raf = 0, t0 = performance.now(), paused = 0, colors = realColors(probe), count = 0; const now = { x: 0.5, y: 0.5, down: 0, data: live.current.data };
  const setup = () => { src = live.current.code; try { pen = program(gl, src); onError(null); } catch (e) { pen = null; onError(e.at || { line: 0, text: '這張圖畫不出來' }); } };
  const frame = () => {
    raf = 0; if (gl.isContextLost()) return; if (live.current.code !== src) setup(); if (!pen) return; const { w, h, speed, still, to } = live.current, k = Math.min(1.5, devicePixelRatio || 1), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } if (count++ % 45 === 0) colors = realColors(probe);
    const ease = still ? 1 : 0.12; for (const a of ['x', 'y', 'down', 'data']) now[a] += ((to[a] ?? live.current[a] ?? now[a]) - now[a]) * ease;
    gl.viewport(0, 0, W, H); const { at } = pen; gl.uniform2f(at.u_res, W, H); gl.uniform1f(at.u_time, still ? STILL_AT : ((performance.now() - t0) / 1000) * speed); gl.uniform2f(at.u_mouse, now.x, now.y); gl.uniform1f(at.u_down, now.down); gl.uniform1f(at.u_data, now.data); gl.uniform1f(at.u_num, live.current.num); for (const c of Object.keys(COLORS)) gl.uniform3fv(at[c], colors[c]);
    gl.drawArrays(gl.TRIANGLES, 0, 3); canvas.dataset.frames = String((+canvas.dataset.frames || 0) + 1); next();
  };
  const next = () => { if (!raf && seen && !document.hidden && !live.current.still) raf = requestAnimationFrame(frame); };
  // 看不見時停住，回來時從停的地方接著動
  const awake = () => { const on = seen && !document.hidden; if (on) { if (paused) { t0 += performance.now() - paused; paused = 0; } if (!raf) raf = requestAnimationFrame(frame); } else { cancelAnimationFrame(raf); raf = 0; paused ||= performance.now(); } };
  const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; awake(); }), lost = (e) => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; }, back = () => { setup(); awake(); };
  eye.observe(canvas); document.addEventListener('visibilitychange', awake); canvas.addEventListener('webglcontextlost', lost); canvas.addEventListener('webglcontextrestored', back); setup();
  return { update() { count = 0; if (seen && !raf && !document.hidden) raf = requestAnimationFrame(frame); }, stop() { eye.disconnect(); cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', awake); canvas.removeEventListener('webglcontextlost', lost); canvas.removeEventListener('webglcontextrestored', back); gl.getExtension('WEBGL_lose_context')?.loseContext(); } };
}

function Shader(v) {
  const { p, n, rt, ctx, on, fire, design, label } = v, box = useRef(), canvas = useRef(), probe = useRef(), pen = useRef(null), dim = useSize(box), [bad, setBad] = useState(null), [none, setNone] = useState(false), h = Math.max(80, +p.height || 260), num = Number(valueOf(rt, n, ctx, p.value)) || 0, top = Number(p.max) || 1, code = words(p.code).trim() || (STARTS.find((x) => x.id === p.look) || STARTS[0]).code;
  const live = useRef({ to: {} }); Object.assign(live.current, { code, num, data: Math.max(0, Math.min(1, num / top)), w: dim?.w || 320, h, speed: p.speed === '' || p.speed === undefined ? 1 : Number(p.speed) || 0, still: !!reduced.value });
  useEffect(() => { pen.current = run(canvas.current, probe.current, live, setBad); if (!pen.current) setNone(true); return () => pen.current?.stop(); }, []);
  useEffect(() => { pen.current?.update(); });
  const move = (e) => { if (p.touch === false) return; const r = box.current.getBoundingClientRect(); Object.assign(live.current.to, { x: (e.clientX - r.left) / r.width, y: 1 - (e.clientY - r.top) / r.height, down: e.buttons ? 1 : 0 }); if (live.current.still) pen.current?.update(); }, leave = () => { Object.assign(live.current.to, { x: 0.5, y: 0.5, down: 0 }); }, go = on('click') && !design ? () => fire('click', { value: num }) : null;
  return html`<div class=${`gk-gl${p.tone ? ' t-' + p.tone + ' is-tone' : ''}`} ref=${box} style=${{ height: h + 'px' }} onPointerMove=${move} onPointerDown=${move} onPointerUp=${move} onPointerLeave=${leave} ...${go ? tap(go, label || '動態圖案') : { role: 'img', 'aria-label': label || (p.look === 'level' ? `水位 ${Math.round(live.current.data * 100)}%` : '動態圖案') }}><canvas ref=${canvas} aria-hidden="true" /><i ref=${probe} hidden />
    ${none ? html`<p><${Icon} n="image-off" />這個瀏覽器沒有開 WebGL，畫不出這張圖。</p>` : bad && html`<p role="alert"><${Icon} n="circle-alert" /><span>${bad.line ? html`<b>第 ${bad.line} 行</b>` : ''}${bad.text}</span>${bad.line > 0 && html`<code>${code.split('\n')[bad.line - 1]?.trim()}</code>`}</p>`}</div>`;
}
export default { shader: Shader };
