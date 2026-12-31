/* 餘溫・記憶館 — 3D 記憶核心與記憶星圖的「輕量版」（只用 three.js 的點與線，不經過 3D 引擎）
 * 現在的主角是 os/memory-3d.js（WARMTH 3D ENGINE 版：真的光學玻璃、Blender 建的渾天儀與六種材質的展品）。
 * 這個檔案是退路：引擎載不起來、裝置不支援、或跑不動的時候，memory-3d.js 才會載入它（window.MM3DLite）。
 * core：透明玻璃核心＋細小光粒＋銀色軌道；每段記憶是一顆繞著核心的光點。
 *       手指滑動旋轉、點光點展開、長按開管理、快速左右甩換角色、雙指張開進入星圖；新增記憶時一顆光粒飛進核心。
 * stars：3D 記憶宇宙；光點大小＝重要程度、顏色＝分類、細線＝關聯、透明度＝確認程度、
 *        金色描邊＝收藏、虛線外圈＝推測、玻璃球＝封存。
 */
import * as T from '../vendor/three/three.min.js';
import { forceLayout } from './memory-layout.mjs';

const TAU = Math.PI * 2;
const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const still = () => !!motionQuery?.matches || window.WarmthFluid?.policy?.motion===false;
function conserve() {
  const policy=window.WarmthFluid?.policy;
  return policy?.lowQuality || policy?.lowMemory || policy?.motion===false;
}
let R = null, ctx = null;
// Keep only the view coordinates when the same stage is covered. A new
// character or screen receives a different element and starts clean.
const cameras = new WeakMap();

function renderer() {
  if (R) return R;
  try {
    const light=conserve();
    R = new T.WebGLRenderer({ antialias: !light, alpha: true, powerPreference: light?'low-power':'default' });
    R.setClearColor(0x000000, 0);
    R.outputColorSpace = T.SRGBColorSpace;
  } catch (e) { R = null; }
  return R;
}

// ---------- 著色器 ----------
const GLASS_V = `varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix*mv; }`;
const GLASS_F = `uniform float uT; uniform vec3 uA; uniform vec3 uB; uniform float uPulse; varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main(){
  float f = pow(1.0 - max(dot(vN, vV), 0.0), 2.4);
  float band = 0.5 + 0.5*sin(vP.y*5.0 + uT*0.6 + vP.x*2.0);
  vec3 iri = mix(uA, uB, band*0.6 + f*0.4);
  float spec = pow(max(dot(reflect(-vV, vN), normalize(vec3(-0.5,0.8,0.6))), 0.0), 40.0);
  float a = f*0.85 + 0.05 + spec*0.9 + uPulse*0.25;
  gl_FragColor = vec4(iri*(0.7+f) + spec, a);
}`;
const PT_V = `attribute float aSize; attribute vec3 aColor; attribute float aAlpha; attribute float aRing; attribute float aHi;
uniform float uScale; uniform float uT; varying vec3 vC; varying float vA; varying float vR; varying float vH;
void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); float br = 1.0 + 0.08*sin(uT*0.9 + position.x*3.0 + position.y*2.0);
  gl_PointSize = aSize * br * (1.0 + aHi*0.6) * uScale / -mv.z; vC = aColor; vA = aAlpha; vR = aRing; vH = aHi; gl_Position = projectionMatrix*mv; }`;
// aRing：0 一般、1 金色描邊（收藏）、2 虛線外圈（推測）、3 玻璃封存球
const PT_F = `varying vec3 vC; varying float vA; varying float vR; varying float vH;
void main(){ vec2 p = gl_PointCoord*2.0-1.0; float d = length(p); if(d>1.0) discard;
  float core = smoothstep(0.42, 0.0, d); float halo = smoothstep(1.0, 0.2, d)*0.35;
  vec3 col = vC*(core*1.4 + halo) + vec3(1.0)*pow(core,3.0)*0.6; float a = (core + halo)*vA;
  if(vR > 2.5){ float shell = smoothstep(0.08,0.0,abs(d-0.62)); col = mix(vec3(0.62,0.7,0.82), vC, 0.3)*(shell*1.2 + 0.18*(1.0-d)); a = (shell*0.9 + 0.16*(1.0-d))*0.85; }
  else if(vR > 1.5){ float ring = smoothstep(0.06,0.0,abs(d-0.86)); float ang = atan(p.y,p.x); float dash = step(0.0, sin(ang*9.0)); col += vec3(0.75,0.82,0.95)*ring*dash; a = max(a, ring*dash*0.85*vA); }
  else if(vR > 0.5){ float ring = smoothstep(0.07,0.0,abs(d-0.84)); col += vec3(0.80,0.71,0.54)*ring*1.6; a = max(a, ring); }
  col += vec3(1.0)*vH*core*0.5;
  gl_FragColor = vec4(col, a);
}`;
const DUST_F = `varying vec3 vC; varying float vA; varying float vR; varying float vH;
void main(){ vec2 p = gl_PointCoord*2.0-1.0; float d = length(p); if(d>1.0) discard; gl_FragColor = vec4(vC, smoothstep(1.0,0.0,d)*vA); }`;

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

function pointsMat(scale, frag) {
  return new T.ShaderMaterial({ uniforms: { uScale: { value: scale }, uT: { value: 0 } }, vertexShader: PT_V, fragmentShader: frag || PT_F, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
}
function nodeGeo(nodes, pos) {
  const n = nodes.length, g = new T.BufferGeometry();
  const P = new Float32Array(n * 3), C = new Float32Array(n * 3), Sz = new Float32Array(n), A = new Float32Array(n), Rg = new Float32Array(n), H = new Float32Array(n);
  const col = new T.Color();
  nodes.forEach((nd, i) => {
    P.set(pos[i], i * 3); col.set(nd.color); C.set([col.r, col.g, col.b], i * 3);
    Sz[i] = nd.size; A[i] = nd.alpha; Rg[i] = nd.glass ? 3 : nd.gold ? 1 : nd.dashed ? 2 : 0; H[i] = 0;
  });
  g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aColor', new T.BufferAttribute(C, 3));
  g.setAttribute('aSize', new T.BufferAttribute(Sz, 1)); g.setAttribute('aAlpha', new T.BufferAttribute(A, 1));
  g.setAttribute('aRing', new T.BufferAttribute(Rg, 1)); g.setAttribute('aHi', new T.BufferAttribute(H, 1));
  return g;
}
function dust(count, rMin, rMax, seed, size, alpha) {
  const r = rng(seed), P = new Float32Array(count * 3), C = new Float32Array(count * 3), S = new Float32Array(count), A = new Float32Array(count), Z = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const u = r() * 2 - 1, th = r() * TAU, rad = rMin + (rMax - rMin) * Math.pow(r(), 0.7), s = Math.sqrt(1 - u * u);
    P.set([rad * s * Math.cos(th), rad * u, rad * s * Math.sin(th)], i * 3);
    const w = 0.75 + r() * 0.25; C.set([0.82 * w, 0.88 * w, 1.0 * w], i * 3); S[i] = size * (0.4 + r()); A[i] = alpha * (0.4 + r() * 0.6);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aColor', new T.BufferAttribute(C, 3));
  g.setAttribute('aSize', new T.BufferAttribute(S, 1)); g.setAttribute('aAlpha', new T.BufferAttribute(A, 1));
  g.setAttribute('aRing', new T.BufferAttribute(Z, 1)); g.setAttribute('aHi', new T.BufferAttribute(Z.slice(), 1));
  return g;
}
function orbit(radius, tilt, yaw, opacity) {
  const pts = []; for (let i = 0; i <= 160; i++) { const a = i / 160 * TAU; pts.push(new T.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius)); }
  const l = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0xCBD5E5, transparent: true, opacity, depthWrite: false }));
  l.rotation.set(tilt, yaw, 0); return l;
}

// ---------- 版面：核心模式把記憶排在三層軌道殼上；星圖模式用簡單的 3D 力導向 ----------
function coreLayout(nodes) {
  const n = nodes.length;
  return nodes.map((nd, i) => {
    const r = rng(hash(nd.id));
    const shell = 1.72 + (5 - Math.round((nd.size - 0.5) / 0.17)) * 0.13 + r() * 0.12;
    const y = 1 - (i + 0.5) / Math.max(1, n) * 2, rad = Math.sqrt(1 - y * y), th = i * 2.39996 + r() * 0.4;
    return [Math.cos(th) * rad * shell, y * shell * 0.82, Math.sin(th) * rad * shell];
  });
}

// ---------- 掛載 ----------
function mount(el, mode, graph, cb) {
  unmount(); clearTimeout(disposeTimer);
  const r = renderer(); if (!r) return false;
  const w = el.clientWidth || 390, h = el.clientHeight || 452;
  const ratio=Math.min(conserve()?1.25:2, window.devicePixelRatio||1);
  if (r.getPixelRatio()!==ratio) r.setPixelRatio(ratio);
  r.setSize(w, h, false);
  el.appendChild(r.domElement);
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(mode === 'core' ? 38 : 50, w / h, 0.1, 200);
  const world = new T.Group(); scene.add(world);
  const nodes = graph.nodes, uni = [];
  const dpr = r.getPixelRatio();
  let pts = null, pos = [], glass = null, nucleus = null, rings = [], lines = null;

  if (mode === 'core') {
    cam.position.set(0, 0.35, 8.2); cam.lookAt(0, 0.1, 0);
    world.position.y = 0.35;
    glass = new T.Mesh(new T.SphereGeometry(1.18, 96, 64), new T.ShaderMaterial({ uniforms: { uT: { value: 0 }, uA: { value: new T.Color('#95B9E7') }, uB: { value: new T.Color('#E2EFFF') }, uPulse: { value: 0 } }, vertexShader: GLASS_V, fragmentShader: GLASS_F, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    world.add(glass);
    const inner = new T.Mesh(new T.SphereGeometry(0.62, 48, 32), new T.ShaderMaterial({ uniforms: { uT: { value: 0 }, uA: { value: new T.Color('#42699D') }, uB: { value: new T.Color('#E8D1A4') }, uPulse: { value: 0 } }, vertexShader: GLASS_V, fragmentShader: GLASS_F, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    world.add(inner); glass.userData.inner = inner;
    nucleus = new T.Points(dust(420, 0.05, 1.05, 7, 7, 0.7), pointsMat(dpr * 6, DUST_F)); world.add(nucleus);
    rings = [orbit(1.75, 1.15, 0.2, 0.32), orbit(2.05, 1.38, -0.7, 0.22), orbit(2.35, 0.9, 1.1, 0.16)];
    rings.forEach(l => world.add(l));
    pos = coreLayout(nodes);
  } else {
    cam.position.set(0, 0.4, 9); cam.lookAt(0, 0, 0);
    pos = graph.positions || forceLayout(nodes, graph.edges, true);
    if (graph.edges.length) {
      const L = new Float32Array(graph.edges.length * 6), Cc = new Float32Array(graph.edges.length * 6), c1 = new T.Color(), c2 = new T.Color();
      graph.edges.forEach(([a, b, wgt], i) => {
        L.set(pos[a], i * 6); L.set(pos[b], i * 6 + 3);
        c1.set(nodes[a].color).multiplyScalar(0.25 + wgt * 0.35); c2.set(nodes[b].color).multiplyScalar(0.25 + wgt * 0.35);
        Cc.set([c1.r, c1.g, c1.b, c2.r, c2.g, c2.b], i * 6);
      });
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(L, 3)); g.setAttribute('color', new T.BufferAttribute(Cc, 3));
      lines = new T.LineSegments(g, new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, blending: T.AdditiveBlending }));
      world.add(lines);
    }
  }
  const far = new T.Points(dust(mode === 'core' ? 260 : 700, 9, 26, 3, 5, 0.55), pointsMat(dpr * 6, DUST_F)); scene.add(far);
  if (nodes.length) { pts = new T.Points(nodeGeo(nodes, pos), pointsMat(dpr * (mode === 'core' ? 250 : 300))); world.add(pts); }

  // ---------- 互動 ----------
  const st = { rx: mode === 'core' ? 0.18 : 0.15, ry: 0, vx: 0, vy: 0.0022, dist: cam.position.z, minD: mode === 'core' ? 6 : 3.5, maxD: mode === 'core' ? 10 : 18, hi: -1, pulse: 0, fly: null, touched: false };
  const saved = cameras.get(el);
  if (saved?.mode === mode) {
    st.rx = saved.rx; st.ry = saved.ry; st.dist = saved.dist;
    cam.position.z = st.dist;
  }
  const ptrs = new Map(); let drag = null, pinch0 = 0, longT = null;
  const proj = new T.Vector3();
  function nearest(cx, cy) {
    if (!pts) return -1;
    const rect = r.domElement.getBoundingClientRect(), sx = rect.width / (el.clientWidth || rect.width);
    let best = -1, bd = 30 * sx;
    world.updateMatrixWorld();
    for (let i = 0; i < pos.length; i++) {
      proj.set(pos[i][0], pos[i][1], pos[i][2]).applyMatrix4(world.matrixWorld).project(cam);
      if (proj.z > 1) continue;
      const x = rect.left + (proj.x * 0.5 + 0.5) * rect.width, y = rect.top + (-proj.y * 0.5 + 0.5) * rect.height;
      const d = Math.hypot(x - cx, y - cy);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  function highlight(i) {
    if (!pts || st.hi===i) return;
    invalidate();
    const H = pts.geometry.getAttribute('aHi');
    for (let k = 0; k < H.count; k++) H.array[k] = k === i ? 1 : 0; H.needsUpdate = true; st.hi = i;
  }
  const dom = r.domElement;
  dom.style.touchAction = 'none';
  function down(e) {
    if (!visible || e.button!==0 || ptrs.size>=2) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { dom.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
    if (!st.touched) { st.touched = true; cb.first && cb.first(); }
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); drag = null; clearTimeout(longT); return; }
    drag = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), moved: false };
    const i = nearest(e.clientX, e.clientY);
    if (i >= 0) { highlight(i); longT = setTimeout(() => { if (drag && !drag.moved) { drag.long = true; cb.long && cb.long(nodes[i].id); } }, 520); }
  }
  function move(e) {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    invalidate();
    if (ptrs.size === 2 && pinch0) {
      const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y), k = d / pinch0;
      if (mode === 'core' && k > 1.45) { pinch0 = 0; cb.pinch && cb.pinch(); return; }
      st.dist = Math.max(st.minD, Math.min(st.maxD, st.dist / Math.pow(k, 0.6))); pinch0 = d; return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) { drag.moved = true; clearTimeout(longT); if (st.hi >= 0) highlight(-1); }
    st.ry += dx * 0.008; st.rx = Math.max(-1.1, Math.min(1.1, st.rx + dy * 0.006)); st.vy = dx * 0.0016; st.vx = dy * 0.001;
  }
  function up(e) {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId); clearTimeout(longT);
    if (ptrs.size) return;
    pinch0 = 0;
    if (!drag) return;
    const d = drag; drag = null;
    const dt = performance.now() - d.t0, dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (d.long) { highlight(-1); return; }
    if (!d.moved) { const i = nearest(e.clientX, e.clientY); if (i >= 0) { highlight(i); cb.pick && cb.pick(nodes[i].id); } else highlight(-1); return; }
    if (mode === 'core' && dt < 280 && Math.abs(dx) > 110 && Math.abs(dy) < 50) { st.vy = 0.0022; cb.flick && cb.flick(dx < 0 ? 1 : -1); }
  }
  dom.addEventListener('pointerdown', down); dom.addEventListener('pointermove', move);
  function cancel() {
    clearTimeout(longT); drag=null; pinch0=0;
    const ids=[...ptrs.keys()];
    ptrs.clear();
    for(const id of ids) {
      try { if (dom.hasPointerCapture(id)) dom.releasePointerCapture(id); } catch {}
    }
    highlight(-1);
  }
  dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', cancel);
  const lost=e=>{ if (ptrs.has(e.pointerId)) cancel(); };
  dom.addEventListener('lostpointercapture',lost);
  function wheel(e) { if (!visible) return; e.preventDefault(); invalidate(); st.dist = Math.max(st.minD, Math.min(st.maxD, st.dist * (1 + e.deltaY * 0.001))); if (mode === 'core' && st.dist <= st.minD + 0.01 && e.deltaY < 0) cb.pinch && cb.pinch(); }
  dom.addEventListener('wheel',wheel,{passive:false});

  let width=w,height=h;
  const ro=new ResizeObserver(()=>{
    const nextW=el.clientWidth, nextH=el.clientHeight;
    if (!alive || !nextW || !nextH || width===nextW && height===nextH) return;
    width=nextW; height=nextH;
    r.setSize(width,height,false);
    cam.aspect=width/height;
    cam.updateProjectionMatrix();
    invalidate();
  });
  ro.observe(el);

  // ---------- 動畫 ----------
  // A still map renders once, then only in response to input or layout.
  // Track time on the visible surface, independent of the display rate.
  let raf=0, alive=true, visible=false, previous=null, elapsed=0;
  function invalidate() {
    if (alive && visible && !raf) raf=requestAnimationFrame(frame);
  }
  function dropFly() {
    if (!st.fly) return;
    const m = st.fly.mesh;
    scene.remove(m); m.geometry.dispose(); m.material.dispose(); st.fly=null;
  }
  function visibility() {
    if (raf) cancelAnimationFrame(raf);
    raf=0;
    previous=null;
    visible=alive && el.isConnected && !document.hidden && document.getElementById('msheet')?.hidden!==false &&
      !document.documentElement.matches('.wos-parked,.wos-covered');
    if (!visible) { cancel(); return; }
    invalidate();
  }
  const events=['visibilitychange','wos:hidden','wos:shown','wos:covered','wos:uncovered','mm:sheet'];
  function frame(now) {
    raf=0;
    if (!visible || !alive || document.hidden || !el.isConnected) return;
    const fixed=still();
    const dt=fixed || previous===null ? 0 : Math.min(0.05,Math.max(0,(now-previous)/1000));
    previous=now;
    elapsed+=dt;
    const t=elapsed, steps=dt*60;
    if (fixed) {
      if (st.fly) dropFly();
      st.pulse=0; st.vx=0; st.vy=0.0022;
    } else if (!ptrs.size) {
      // Use the original 60 Hz velocity and decay at any frame rate.
      const ax=Math.pow(0.92,steps), ay=Math.pow(0.98,steps);
      st.rx+=st.vx*(1-ax)/0.08;
      st.ry+=0.0022*steps+(st.vy-0.0022)*(1-ay)/0.02;
      st.vx*=ax;
      st.vy=0.0022+(st.vy-0.0022)*ay;
    }
    world.rotation.set(st.rx, st.ry, 0);
    cam.position.z=fixed?st.dist:st.dist+(cam.position.z-st.dist)*Math.pow(0.88,steps);
    if (glass) {
      const br = 1 + 0.025 * Math.sin(t * TAU / 8);
      glass.scale.setScalar(br + st.pulse * 0.08); glass.material.uniforms.uT.value = t; glass.material.uniforms.uPulse.value = st.pulse;
      glass.userData.inner.material.uniforms.uT.value = t * 1.3; glass.userData.inner.rotation.y = -t * 0.2;
      nucleus.rotation.y = t * 0.12; nucleus.rotation.x = Math.sin(t * 0.3) * 0.2;
      rings.forEach((l, i) => { l.rotation.y += dt * (0.05 + i * 0.03) * (i % 2 ? -1 : 1); });
      st.pulse *= Math.pow(0.94,steps);
    }
    [pts, nucleus, far].forEach(p => { if (p) p.material.uniforms.uT.value = t; });
    if (st.fly) {
      const f = st.fly, k = Math.min(1, (t - f.t0) / 1.6), e2 = 1 - Math.pow(1 - k, 3);
      f.mesh.position.set(f.from.x * (1 - e2), f.from.y * (1 - e2) + Math.sin(k * Math.PI) * 0.6, f.from.z * (1 - e2));
      f.mesh.material.uniforms.uT.value = t;
      if (k >= 1) { dropFly(); st.pulse = 1; }
    }
    r.render(scene, cam);
    if (!fixed) invalidate();
  }
  events.forEach(name=>document.addEventListener(name,visibility));
  window.addEventListener('wos:fluid',visibility);
  motionQuery?.addEventListener?.('change',visibility);
  visibility();
  ctx = {
    el, mode, scene, st,
    stop() {
      cameras.set(el, {mode, rx:st.rx, ry:st.ry, dist:st.dist});
      events.forEach(name=>document.removeEventListener(name,visibility));
      window.removeEventListener('wos:fluid',visibility);
      motionQuery?.removeEventListener?.('change',visibility);
      alive=visible=false; cancelAnimationFrame(raf); ro.disconnect(); cancel();
      dom.removeEventListener('pointerdown', down); dom.removeEventListener('pointermove', move); dom.removeEventListener('pointerup', up); dom.removeEventListener('pointercancel', cancel);
      dom.removeEventListener('lostpointercapture',lost);
      dom.removeEventListener('wheel', wheel);
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      if (dom.parentNode) dom.parentNode.removeChild(dom);
    },
    fly() {
      if (mode !== 'core' || !visible || still()) return;
      dropFly();
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, 0]), 3));
      g.setAttribute('aColor', new T.BufferAttribute(new Float32Array([0.9, 0.82, 0.64]), 3)); g.setAttribute('aSize', new T.BufferAttribute(new Float32Array([1.4]), 1));
      g.setAttribute('aAlpha', new T.BufferAttribute(new Float32Array([1]), 1)); g.setAttribute('aRing', new T.BufferAttribute(new Float32Array([0]), 1)); g.setAttribute('aHi', new T.BufferAttribute(new Float32Array([1]), 1));
      const m = new T.Points(g, pointsMat(dpr * 260)); scene.add(m);
      st.fly = { mesh: m, t0: elapsed, from: new T.Vector3(3.2, 3.6, 1.5) };
    }
  };
  return true;
}
let disposeTimer;
function unmount() {
  clearTimeout(disposeTimer);
  if (ctx) { ctx.stop(); ctx=null; }
  if (R) disposeTimer=setTimeout(()=>{
    if (ctx || !R) return;
    R.dispose(); R.forceContextLoss?.(); R=null;
  }, 15000);
}
function fly() { if (ctx && ctx.fly) ctx.fly(); }

window.MM3DLite = { mount, unmount, fly };
export default window.MM3DLite;
