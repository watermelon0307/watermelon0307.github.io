/* WARMTH 3D SPACE · 窗外風景的共用零件：天空球（日夜漸層＋星空）、地面、遠景剪影（InstancedMesh）、飄浮粒子（雪、花瓣、愛心、泡泡）。
   四個房間（蒸汽夢境、聖誕雪屋、巧克力信屋、薔薇夜宴）的窗外都用這些拼出來；全部是程式生成，不載入任何外部資源。 */

const rngf = (s) => { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export { rngf };

/** 天空球：day／night 各三色（頂、中、地平），uNight 混合；星星在夜裡出現；flash 是閃電。 */
export function makeSky(T, parent, o) {
  const c = (h) => new T.Color(h);
  const u = { dTop: { value: c(o.day[0]) }, dMid: { value: c(o.day[1]) }, dBot: { value: c(o.day[2]) }, nTop: { value: c(o.night[0]) }, nMid: { value: c(o.night[1]) }, nBot: { value: c(o.night[2]) },
    uNight: { value: 0 }, uFlash: { value: 0 }, uStars: { value: o.stars == null ? 1 : o.stars }, uTime: { value: 0 }, uIrid: { value: o.irid || 0 } };
  const m = new T.Mesh(new T.SphereGeometry(150, 32, 20), new T.ShaderMaterial({
    uniforms: u, side: T.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vW; void main(){ vW = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform vec3 dTop,dMid,dBot,nTop,nMid,nBot; uniform float uNight,uFlash,uStars,uTime,uIrid; varying vec3 vW;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      void main(){ float h = vW.y; vec3 top = mix(dTop,nTop,uNight), mid = mix(dMid,nMid,uNight), bot = mix(dBot,nBot,uNight);
        vec3 c = mix(bot, mid, smoothstep(-0.55, 0.05, h)); c = mix(c, top, smoothstep(0.02, 0.9, h));
        if (uIrid > 0.0) { float a = atan(vW.z, vW.x) + uTime*0.05 + h*2.0; c += uIrid*0.16*vec3(sin(a*2.0)+0.4, sin(a*2.0+2.1)+0.4, sin(a*2.0+4.2)+0.4)*(1.0-abs(h)*0.8); }
        vec2 g = floor(vec2(atan(vW.z,vW.x)*60.0, h*80.0)); float s = step(0.9965, h21(g)); float tw = 0.6+0.4*sin(uTime*2.0 + h21(g+3.0)*30.0);
        c += s*tw*uStars*uNight*smoothstep(0.05,0.4,h);
        c += uFlash*vec3(0.55,0.62,0.8)*smoothstep(-0.2,0.8,h);
        gl_FragColor = vec4(c, 1.0); }`
  }));
  m.renderOrder = -10; m.userData.noPick = true; m.userData.noReflect = true; parent.add(m);
  return { mesh: m, u, update(night, flash, t) { u.uNight.value = night; u.uFlash.value = flash || 0; u.uTime.value = t || 0; } };
}

/** 一個圓盤地面，邊緣有起伏。 */
export function makeGround(T, parent, o) {
  const R = o.radius || 70, seg = o.seg || 90, g = new T.CircleGeometry(R, seg, 0, Math.PI * 2); g.rotateX(-Math.PI / 2);
  const pa = g.attributes.position, flatR = o.flat || 6;
  for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), z = pa.getZ(i), r = Math.hypot(x, z), k = Math.min(1, Math.max(0, (r - flatR) / 6)); pa.setY(i, (o.y || -0.3) + k * k * ((Math.sin(x * 0.21 + 1.3) + Math.sin(z * 0.17) + Math.sin((x + z) * 0.4) * 0.4) * 0.5) * (o.amp == null ? 0.7 : o.amp)); }
  g.computeVertexNormals();
  const m = new T.Mesh(g, o.material); m.receiveShadow = false; m.userData.noPick = true; m.userData.noReflect = true; parent.add(m); return m;
}

/** 在環形範圍內散布許多相同的小模型（樹、尖塔、棒棒糖…），一個 InstancedMesh。 */
export function ring(T, parent, geo, mat, n, o) {
  const R = rngf(o.seed || 7), im = new T.InstancedMesh(geo, mat, n), m = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3(), e = new T.Euler();
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2, r = o.r0 + R() * (o.r1 - o.r0), k = (o.s0 || 1) + R() * ((o.s1 || 1) - (o.s0 || 1));
    p.set(Math.cos(a) * r, (o.y == null ? 0 : o.y) + (o.yr ? R() * o.yr : 0), Math.sin(a) * r); e.set(0, R() * 6.28, 0); q.setFromEuler(e); s.set(k * (o.sx || 1), k * (o.sy || 1), k * (o.sx || 1)); m.compose(p, q, s); im.setMatrixAt(i, m);
    if (o.colors && im.setColorAt) im.setColorAt(i, new T.Color(o.colors[i % o.colors.length]));
  }
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.frustumCulled = false; im.castShadow = false; im.userData.noPick = true; im.userData.noReflect = true; parent.add(im); return im;
}

/** 飄浮粒子（CPU 更新，數量小）：雪、花瓣、愛心、泡泡。fall＞0 往下掉、＜0 往上飄。 */
export function drift(T, parent, o) {
  const n = o.count, R = rngf(o.seed || 3), pos = new Float32Array(n * 3), seed = [], geo = new T.BufferGeometry();
  const [bw, bh, bd] = o.box, cx = o.center || [0, 0, 0];
  for (let i = 0; i < n; i++) { seed.push({ x: (R() - 0.5) * bw, y: R() * bh, z: (R() - 0.5) * bd, v: 0.5 + R() * 0.8, ph: R() * 6.28, a: 0.3 + R() * 0.6 }); }
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  const pm = new T.PointsMaterial({ map: o.map, color: o.color || '#fff', size: o.size || 0.12, transparent: true, opacity: o.opacity == null ? 0.8 : o.opacity, depthWrite: false, sizeAttenuation: true, blending: o.additive ? T.AdditiveBlending : T.NormalBlending });
  const pts = new T.Points(geo, pm); pts.frustumCulled = false; pts.userData.noPick = true; pts.userData.noReflect = true; parent.add(pts);
  const api = {
    pts, amount: 1,
    update(dt, t, wind = 0) {
      const f = (o.fall == null ? 1 : o.fall), vis = Math.floor(n * api.amount);
      for (let i = 0; i < n; i++) {
        const s = seed[i]; s.y -= dt * f * s.v; if (s.y < 0) s.y += bh; else if (s.y > bh) s.y -= bh;
        const x = cx[0] + s.x + Math.sin(t * 0.5 * s.v + s.ph) * (o.sway || 0.5) + wind * (bh - s.y) * 0.08, z = cx[2] + s.z + Math.cos(t * 0.4 * s.v + s.ph) * (o.sway || 0.5) * 0.6;
        if (i < vis) pos.set([x, cx[1] + s.y, z], i * 3); else pos.set([0, -99, 0], i * 3);
      }
      geo.attributes.position.needsUpdate = true;
    },
    dispose() { geo.dispose(); pm.dispose(); parent.remove(pts); }
  };
  api.update(0, 0);
  return api;
}

/** 柔光團（太陽、月亮、極光光暈）：一張面向鏡頭的貼圖精靈。 */
export function glow(T, parent, o) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(o.core == null ? 0.25 : o.core, 'rgba(255,255,255,.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  const sp = new T.Sprite(new T.SpriteMaterial({ map: t, color: o.color || '#fff', transparent: true, depthWrite: false, fog: false, opacity: o.opacity == null ? 1 : o.opacity, blending: o.additive ? T.AdditiveBlending : T.NormalBlending }));
  sp.position.set(...o.pos); sp.scale.set(o.size, o.size, 1); sp.userData.noPick = true; sp.renderOrder = -5; parent.add(sp); return sp;
}

export function dotMap(T, kind = 'dot') {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  if (kind === 'heart') { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(32, 54); g.bezierCurveTo(4, 34, 8, 10, 32, 22); g.bezierCurveTo(56, 10, 60, 34, 32, 54); g.fill(); }
  else if (kind === 'petal') { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(32, 32, 16, 24, 0.5, 0, 7); g.fill(); }
  else if (kind === 'flake') { g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; g.beginPath(); g.moveTo(32 - Math.cos(a) * 22, 32 - Math.sin(a) * 22); g.lineTo(32 + Math.cos(a) * 22, 32 + Math.sin(a) * 22); g.stroke(); } }
  else if (kind === 'ring') { g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(32, 32, 20, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,255,255,.2)'; g.fill(); }
  else { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}

/** 房間腳下的光暈地面：中心亮、往外漸暗的圓盤（像展示台下的柔光）；inner／outer 是顏色，night 時整體變暗。 */
export function makeHalo(T, parent, o) {
  const u = { cIn: { value: new T.Color(o.inner) }, cOut: { value: new T.Color(o.outer) }, uK: { value: 1 }, uR: { value: o.radius || 40 }, uTime: { value: 0 }, uIrid: { value: o.irid || 0 } };
  const m = new T.Mesh(new T.CircleGeometry(o.radius || 40, 64), new T.ShaderMaterial({
    uniforms: u, depthWrite: false, fog: false,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 cIn,cOut; uniform float uK,uR,uTime,uIrid; varying vec2 vP; void main(){ float r = length(vP)/uR; float k = smoothstep(0.0,0.75,r); vec3 c = mix(cIn,cOut,pow(k,0.7)); if(uIrid>0.0){ float a = atan(vP.y,vP.x)+uTime*0.08+r*3.0; c += uIrid*0.18*(1.0-k)*vec3(sin(a*2.0)+0.5,sin(a*2.0+2.1)+0.5,sin(a*2.0+4.2)+0.5);} gl_FragColor = vec4(c*uK,1.0); }'
  }));
  m.rotation.x = -Math.PI / 2; m.position.y = o.y == null ? -0.8 : o.y; m.renderOrder = -6; m.userData.noPick = true; m.userData.noReflect = true; parent.add(m);
  return { mesh: m, u, set(k, t) { u.uK.value = k; u.uTime.value = t || 0; } };
}
