/* WARMTH 3D SPACE · 深海夢遊的三個新樓層（第三輪）
   閣樓「海底觀景閣樓」：黃銅骨架的玻璃拱頂（上面有魚游過）、回憶照片牆（相簿）、裝著瓶中信的航海箱（信箱）、書櫃（一起看書）、望遠鏡（記憶館；長按可以「看海」）、
                         海圖地球儀、水母吊燈、窗邊臥榻、小邊几的提燈、通往外面螺旋梯的艙門。
   地下室「沉船寶物收藏室」：三座發光的玻璃收藏櫃（解鎖的模型收藏擺在裡面，沒解鎖的是剪影；打開櫃門＝收藏與擺放）、寶箱（虹幣錢包，金幣會灑出來）、
                         珍珠扭蛋機（扭蛋，滾出一顆膠囊）、潛水頭盔（深海環境音）、船舵（轉一下換燈色）、吊燈、往花園的木梯。
   花園「珊瑚花園」：海底的一塊沙地（天氣與日夜在這裡最明顯）：巨蚌與珍珠（月汐）、鸚鵡螺潮汐鐘（時鐘，指針跟著現在的時間）、珊瑚長椅（心情日曆）、
                         海螺寵物屋（寵物小屋）、搖曳的海帶、冒泡的氣泡岩、往地下室的艙口、主屋的正面（點門回主屋）。
   模型：tools/blender/space/ocean/levels.py → assets/models/space/ocean/lv_*.glb（剖面用的簡化模型 px_*.glb）；家具位置在 levels.json（只在 Blender 腳本那邊改）。 */
import { instanced } from './space-sea.js';
import * as Collect from './space-collect.js';

const PI = Math.PI, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PL = await fetch(new URL('../assets/models/space/ocean/levels.json', import.meta.url)).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
/** levels.json 的擺放（位置、朝向、佔地、桌面高度）＋這裡寫的互動。 */
const F = (lv, key, o) => { const p = (PL[lv] || {})[key]; return p ? Object.assign({ id: key, glb: 'lv_' + lv + '_' + key, at: p.at, ry: p.ry || 0, footprint: p.fp, top: p.top, y: p.y }, o) : null; };

/* ───────────────────────── 材質（新樓層才用到的名稱） ───────────────────────── */
const sway = { t: { value: 0 }, amp: { value: 1 } };
/** 海帶：越高擺得越多（頂點著色器裡推，不用每幀改幾何）。 */
function kelpMat(T, color) {
  const m = new T.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSwT = sway.t; sh.uniforms.uSwA = sway.amp;
    sh.vertexShader = 'uniform float uSwT, uSwA;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float hh = max(position.y, 0.0), sw = hh * hh * 0.075 * uSwA, ph = modelMatrix[3].x * 0.8 + modelMatrix[3].z * 0.6;
      transformed.x += sin(uSwT * 1.1 + ph + hh * 1.5) * sw; transformed.z += cos(uSwT * 0.8 + ph * 1.3 + hh * 1.2) * sw * 0.7;`);
  };
  m.customProgramCacheKey = () => 'lv-kelp'; m.userData.w3dKeep = true;
  return m;
}
const MATS = (W3D, T) => ({
  brass_det: () => W3D.mat.gold({ color: '#e3c487' }),
  oak_honey: { color: '#d6a86e', repeat: 2.4 }, darkWood_hull: { color: '#4b3020', repeat: 1.3 },
  concrete_sand: { color: '#dcc6a0', repeat: 3 }, concrete_rock: { color: '#6e6a63', repeat: 2 }, concrete_deep: { color: '#4f4136', repeat: 2 },
  ceramic_lilac: { color: '#b79ce8' }, ceramic_paper: { color: '#f6f0e2' },
  ceramic_ph0: { color: '#f2a07a' }, ceramic_ph1: { color: '#5fb6d8' }, ceramic_ph2: { color: '#f6c8d6' }, ceramic_ph3: { color: '#8fd3b8' }, ceramic_ph4: { color: '#3d6fb4' },
  velvet_navy: { color: '#24407a', repeat: 5 },
  kelp: () => kelpMat(T, '#3f9a5c'), kelp_dark: () => kelpMat(T, '#286e46'),
  emissive_anemone: { color: '#ff9be0', intensity: 1.4 }, emissive_sea: { color: '#7fe9ff', intensity: 2.4 }
});

/* ───────────────────────── 共用的小動作 ───────────────────────── */
function hop(env, f, h = 0.08) {
  if (f._hop) return; f._hop = 1; const g = f.group, y0 = g.position.y;
  env.tw(g.position, { y: y0 + h }, 150, { ease: 'out' }).then(() => env.tw(g.position, { y: y0 }, 380, { ease: 'outBack' })).then(() => { f._hop = 0; });
}
function squish(env, f, k = 0.06) {
  if (f._sq) return; f._sq = 1; const g = f.group, s = (f.def && f.def.scale) || 1;
  env.tw(g.scale, [s * (1 + k * 0.6), s * (1 - k), s * (1 + k * 0.6)], 110, { ease: 'out' }).then(() => env.tw(g.scale, [s, s, s], 520, { ease: 'outBack' })).then(() => { f._sq = 0; });
}
/** 這一層的第 i 盞點光源亮一下（k 是倍率，rigPos.pts[i].k）。 */
function flare(env, i, k, ms = 300, back = 1400) { const p = env.rigPos.pts[i]; if (!p) return; env.tw(p, { k }, ms, { ease: 'out' }); if (back) setTimeout(() => env.tw(p, { k: 1 }, 900, { ease: 'inOut' }), back); }
const node = (f, n) => (f ? f.group.getObjectByName(n) : null);
let bubTex = null;
function bubbleTex(T) {
  if (bubTex) return bubTex;
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
  g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 2; g.beginPath(); g.arc(16, 16, 11, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,255,255,.16)'; g.fill();
  g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(12, 11, 2.6, 0, 7); g.fill();
  bubTex = new T.CanvasTexture(c); return bubTex;
}
/** 一小撮往上冒的泡泡（一個 Points）：idle＝平常每秒冒幾顆，burst(n)＝一次冒一串。 */
function bubbler(env, parent, at, o = {}) {
  const { T } = env, N = o.n || 28, geo = new T.BufferGeometry(), pos = new Float32Array(N * 3), st = [];
  for (let i = 0; i < N; i++) { st.push({ y: -1, v: 0, x: 0, z: 0, w: Math.random() * 6 }); pos[i * 3 + 1] = -999; }
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  const pts = new T.Points(geo, new T.PointsMaterial({ map: bubbleTex(T), size: o.size || 0.06, transparent: true, depthWrite: false, sizeAttenuation: true, opacity: 0.9 }));
  pts.frustumCulled = false; pts.userData.noPick = true; pts.userData.noSnap = true; pts.position.set(at[0], at[1], at[2]); parent.add(pts);
  let acc = 0, k = 0; const H = o.h || 2.4, rate = o.rate == null ? 2.5 : o.rate;
  const spawn = () => { const s = st[k++ % N]; s.y = 0; s.v = 0.35 + Math.random() * 0.35; s.x = (Math.random() - 0.5) * (o.spread || 0.12); s.z = (Math.random() - 0.5) * (o.spread || 0.12); };
  return {
    pts,
    burst(n = 10) { for (let i = 0; i < n; i++) setTimeout(spawn, i * 45); },
    update(dt, t, calm) {
      if (!calm && rate) { acc += dt * rate; while (acc > 1) { acc -= 1; spawn(); } }
      const pa = geo.attributes.position;
      for (let i = 0; i < N; i++) { const s = st[i]; if (s.y < 0) continue; s.y += s.v * dt; s.v = Math.min(s.v + dt * 0.25, 0.9); if (s.y > H) { s.y = -1; pa.setXYZ(i, 0, -999, 0); continue; } pa.setXYZ(i, s.x + Math.sin(t * 2.4 + s.w + s.y * 2) * 0.04, s.y, s.z + Math.cos(t * 2 + s.w) * 0.03); }
      pa.needsUpdate = true;
    }
  };
}

/* ───────────────────────── 閣樓與花園的「窗外」：漸層海水、上面游過的魚、光柱、海雪 ───────────────────────── */
async function seaOutside(env, o) {
  const { T, W3D, root, C, ld } = env, Q = W3D.Q;
  const g = new T.Group(); g.name = 'lv:sea'; g.userData.facade = true; g.userData.noPick = true; root.add(g);
  const cc = (a) => a.map((h) => new T.Color(h)), [dT, dM, dB] = cc(o.day), [nT, nM, nB] = cc(o.night);
  const U = { dT: { value: dT }, dM: { value: dM }, dB: { value: dB }, nT: { value: nT }, nM: { value: nM }, nB: { value: nB }, uN: { value: 0 }, uT: { value: 0 }, uD: { value: 0 } };
  const bg = new T.Mesh(new T.SphereGeometry(110, 32, 16), new T.ShaderMaterial({
    uniforms: U, side: T.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vW; void main(){ vW = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 dT,dM,dB,nT,nM,nB; uniform float uN,uT,uD; varying vec3 vW;
      void main(){ float h = vW.y; vec3 c = mix(mix(dB,nB,uN), mix(dM,nM,uN), smoothstep(-0.6, 0.05, h)); c = mix(c, mix(dT,nT,uN), smoothstep(0.05, 0.9, h));
        float a = atan(vW.z, vW.x); float r = pow(max(0.0, sin(a * 9.0 + uT * 0.04) * sin(a * 4.0 - uT * 0.025 + 1.7)), 4.0) * smoothstep(0.0, 0.8, h) * (1.0 - uN);
        c += r * vec3(0.06, 0.1, 0.13); c *= 1.0 - uD * 0.35; gl_FragColor = vec4(c, 1.0); }`
  }));
  bg.renderOrder = -10; bg.frustumCulled = false; bg.userData.noPick = true; bg.userData.noSnap = true; bg.position.set(C[0], C[1], C[2]); g.add(bg);
  // 魚群（一組 InstancedMesh，繞著這一層游）
  const fish = []; let inst = null;
  try {
    const mdl = await ld(o.fish || 'fish_a', false), n = Q.tier === 'low' ? Math.min(5, o.n || 8) : o.n || 8, ms = [];
    for (let i = 0; i < n; i++) { const z = new T.Matrix4(); z.makeScale(1e-4, 1e-4, 1e-4); ms.push(z); }
    inst = instanced(T, mdl, ms); inst.group.userData.noPick = true; g.add(inst.group);
    const R = W3D.util.rng(o.seed || 9);
    for (let i = 0; i < n; i++) { const f = { r: o.r[0] + R() * (o.r[1] - o.r[0]), y: o.y[0] + R() * (o.y[1] - o.y[0]), w: (0.12 + R() * 0.12) * (R() < 0.25 ? -1 : 1), a: R() * 6.28, e: 0.72 + R() * 0.25, bp: R() * 6, s: o.s[0] + R() * (o.s[1] - o.s[0]), wig: R() * 6 }; f.r0 = f.r; f.y0 = f.y; fish.push(f); }
  } catch (e) { inst = null; }
  // 光柱（只有白天）與海雪
  const shafts = [];
  for (let i = 0; i < (Q.tier === 'low' ? 0 : o.shafts || 0); i++) {
    try {
      const sh = W3D.fx.lightShaft({ length: 15, radius: 1.5 + i * 0.6, top: 0.35, color: '#a8e4ff', intensity: 0.08 });
      const x = C[0] + (i ? 2.1 : -1.4), z = C[2] + (i ? -0.9 : 0.7);
      sh.position.set(x - 2.6, C[1] + 12, z - 3.2); sh.lookAt(x, C[1], z); sh.rotateX(-PI / 2); sh.userData.noPick = true; sh.userData.ph = i * 2.3; g.add(sh); shafts.push(sh);
    } catch (e) { /* 略過 */ }
  }
  const dust = W3D.fx.dust(Math.round((o.dust || 110) * Math.max(0.5, Q.density)), o.dustBox || [12, 5, 10], { color: '#d8f0ff', size: 0.035, opacity: 0.5 });
  dust.position.set(C[0], C[1] + (o.dustY || 2.5), C[2]); dust.userData.noPick = true; dust.userData.noSnap = true; g.add(dust);
  // 遠處一隻大水母（中高畫質）
  let jel = null;
  if (o.jelly && Q.tier !== 'low') {
    try {
      const m = await ld('jelly', false); m.scale.setScalar(o.jelly.s); m.position.set(C[0] + o.jelly.p[0], C[1] + o.jelly.p[1], C[2] + o.jelly.p[2]);
      m.traverse((x) => { if (x.isMesh) { x.castShadow = false; x.userData.noPick = true; } }); g.add(m);
      jel = { g: m, bell: m.getObjectByName('SM_Jelly_bell'), tent: m.getObjectByName('SM_Jelly_tentacles'), y0: m.position.y, x0: m.position.x };
    } catch (e) { jel = null; }
  }
  const cx = C[0] + (o.cx || 0), cz = C[2] + (o.cz || 0);
  const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _p = new T.Vector3(), _s = new T.Vector3(), mm = new T.Matrix4();
  let swoop = 0;
  return {
    group: g,
    /** 「看海」：魚群游近、繞得更快，十秒後散開回去。 */
    swoop() { swoop = 10; fish.forEach((f, i) => { env.tw(f, { r: o.swoopR || 3.2, y: o.swoopY || f.y0 }, 1800 + i * 90, { ease: 'inOut' }); }); },
    update(dt, t, night, calm, dark) {
      U.uN.value = night; U.uT.value = t; U.uD.value = dark || 0;
      if (swoop > 0) { swoop -= dt; if (swoop <= 0) fish.forEach((f, i) => env.tw(f, { r: f.r0, y: f.y0 }, 2400 + i * 80, { ease: 'inOut' })); }
      if (inst) {
        const sp = (calm ? 0 : 1) * (swoop > 0 ? 1.8 : 1);
        fish.forEach((f, i) => {
          f.a += f.w * dt * sp; const x = cx + Math.cos(f.a) * f.r, z = cz + Math.sin(f.a) * f.r * f.e, y = C[1] + f.y + Math.sin(t * 0.4 + f.bp) * 0.22;
          const sg = Math.sign(f.w), dx = -Math.sin(f.a) * sg, dz = Math.cos(f.a) * f.e * sg, psi = Math.atan2(-dz, dx) + Math.sin(t * 5 + f.wig) * 0.1;
          _e.set(Math.sin(t * 5 + f.wig) * 0.05, psi, 0); _q.setFromEuler(_e); _p.set(x, y, z); _s.setScalar(f.s); _m.compose(_p, _q, _s);
          inst.ims.forEach((im) => { mm.multiplyMatrices(_m, im.userData.base.matrixWorld); im.setMatrixAt(i, mm); });
        });
        inst.ims.forEach((im) => { im.instanceMatrix.needsUpdate = true; });
      }
      shafts.forEach((s) => { s.visible = night < 0.9; const m = s.material; if (m && m.uniforms && m.uniforms.uK) m.uniforms.uK.value = 0.085 * (1 - night) * (1 - (dark || 0)) * (0.75 + 0.25 * Math.sin(t * 0.4 + s.userData.ph)); });
      if (jel) {
        const p = calm ? 0 : Math.sin(t * 1.3); jel.g.position.y = jel.y0 + (calm ? 0 : Math.sin(t * 0.33) * 0.5); jel.g.position.x = jel.x0 + (calm ? 0 : Math.sin(t * 0.11) * 0.8);
        if (jel.bell) jel.bell.scale.set(1 - p * 0.07, 1 + p * 0.1, 1 - p * 0.07); if (jel.tent) { jel.tent.rotation.z = calm ? 0 : Math.sin(t * 0.9) * 0.08; jel.tent.scale.y = 1 + p * 0.06; }
      }
    }
  };
}

/* ═════════════════════════ 閣樓：海底觀景閣樓 ═════════════════════════ */
const OCEANS = ['太平洋', '大西洋', '印度洋', '北冰洋', '南冰洋', '珊瑚海', '馬尾藻海', '地中海', '白令海', '馬里亞納海溝'];
const SEA_FACTS = ['魚群在拱頂上繞圈：小丑魚會一直回到同一株海葵。', '藍倒吊游得最快，尾巴是亮黃色的。', '蝴蝶魚總是成對出現，像在約會。', '小魚聚在一起游，是為了讓大魚以為牠們是一條很大的魚。', '夜裡游上來的魚，會被水母燈的粉紅色吸引。'];
const attic = {
  name: '海底觀景閣樓', shell: 'lv_attic', facade: true, weatherY: 3.4, mixHost: 'side', ringCol: '#cfefff', casters: 6,
  walls: { back: [0, -1], front: [0, 1, 0.1], left: [-1, 0, 0.18], right: [1, 0, 0.18] },
  keep: ['brass_det'],
  bounds: { minX: -3.62, maxX: 3.7, minZ: -2.95, maxZ: 2.95 },
  camera: { view: { az: -22, pol: 55 }, lookY: 0.9 },
  light: {
    fill: { sky: '#9ad6ff', ground: '#3a2c48', d: 0.8, n: 0.3 },
    sun: { pos: [3, 14, 5], target: [0, 0, 0], color: '#dff2ff', colorN: '#7088ff', d: 2.1, n: 0.28, area: 5.6 },
    spot: { pos: [0.6, 12, 2.2], target: [0, 0, 0], color: '#a8e2ff', d: 6.5, n: 1.4, angle: 0.5 },
    pts: [{ pos: [0, 1.7, 0], color: '#ff9ede', d: 2.2, n: 5, dist: 6.5 }, { pos: [2.05, 1.0, 0.95], color: '#ffc98a', d: 1.6, n: 3.4, dist: 4.5 },
      { pos: [-0.55, 1.7, -2.0], color: '#ffd7a0', d: 1.4, n: 2.8, dist: 4.2 }, { pos: [2.7, 1.9, -2.1], color: '#ffd9b0', d: 0.8, n: 1.6, dist: 3.6 }, { pos: [-2.6, 1.7, 0.2], color: '#b8f2ff', d: 0.8, n: 1.8, dist: 4 }],
    env: [0.8, 0.34], exp: [1.08, 0.96], fog: { day: '#0b3a6e', night: '#04112a', d: 0.008, n: 0.012 }, bg: ['#0b3570', '#030b1e']
  },
  decor: {
    wall: [{ id: 'deep', name: '深海藍', css: '#1f4a82', set: { plaster_navy: '#1f4a82' } }, { id: 'tide', name: '潮汐青', css: '#1c7f8c', set: { plaster_navy: '#1c7f8c' } }, { id: 'dusk', name: '暮光紫', css: '#4a3a8e', set: { plaster_navy: '#4a3a8e' } }, { id: 'pearl', name: '珍珠白', css: '#d9e4ea', set: { plaster_navy: '#c9d6de' } }],
    floor: [{ id: 'bleach', name: '白橡木', css: '#eee6d4', set: { oak_bleach: '#eee6d4', oak_honey: '#d6a86e' } }, { id: 'honey', name: '蜂蜜橡木', css: '#d6a86e', set: { oak_bleach: '#dcb98c', oak_honey: '#b98247' } }, { id: 'teak', name: '柚木', css: '#8a5a3a', set: { oak_bleach: '#9a6a46', oak_honey: '#7a4a2c' } }]
  },
  mats: MATS,
  furniture: [
    F('attic', 'photos', { name: '回憶照片牆', app: { href: 'Photos.dc.html', label: '相簿' }, tip: '燈串亮起來，照片輕輕晃。打開相簿。', focus: 6,
      act: async (c, f, env) => { flare(env, 2, 3.4, 260, 1500); squish(env, f, 0.03); env.audio && env.audio.sfx('chime'); await c.focusOn(f, { dist: 6 }); await sleep(250); } }),
    F('attic', 'trunk', { name: '航海箱', app: { href: 'Letters.dc.html', label: '信箱' }, tip: '箱蓋打開，瓶中信浮起來。打開信箱。', focus: 5,
      act: async (c, f, env) => {
        const lid = node(f, 'trunk_lid'); lid && env.tw(lid.rotation, { x: -1.75 }, 700, { ease: 'out' }); env.audio && env.audio.sfx('open');
        f.rest = () => lid && env.tw(lid.rotation, { x: 0 }, 600, { ease: 'inOut' });
        floatLetter(env, f); await c.focusOn(f, { dist: 5 }); await sleep(500);
      } }),
    F('attic', 'books', { name: '書櫃', app: { href: 'Read.html', label: '一起看書' }, tip: '一本書滑出來翻開。一起看書。', focus: 6,
      act: async (c, f, env) => { pullBook(env, f); env.audio && env.audio.sfx('tap'); await c.focusOn(f, { dist: 6 }); await sleep(550); } }),
    F('attic', 'scope', { name: '望遠鏡', app: { href: 'Memory.html', label: '記憶館' }, tip: '鏡筒轉向拱頂上的海。打開記憶館；長按「看海」可以叫魚群游過來。', focus: 5,
      act: async (c, f, env) => {
        const s = node(f, 'scope'); if (s) { const y0 = s.userData.y0 == null ? (s.userData.y0 = s.rotation.y) : s.userData.y0; env.tw(s.rotation, { y: y0 + 0.9, x: -0.25 }, 900, { ease: 'inOut' }); f.rest = () => env.tw(s.rotation, { y: y0, x: 0 }, 900, { ease: 'inOut' }); }
        env.audio && env.audio.sfx('whoosh'); await c.focusOn(f, { dist: 5 }); await sleep(450);
      },
      actions: [{ id: 'look', n: '看海', fn: (c, f, env) => { env.ex.sea && env.ex.sea.swoop(); env.audio && env.audio.sfx('whoosh'); c.say(SEA_FACTS[Math.floor(Math.random() * SEA_FACTS.length)], 3600); c.stat && c.stat('sea'); } }] }),
    F('attic', 'globe', { name: '海圖地球儀', tip: '撥一下，地球儀轉起來，停在哪一片海？',
      act: async (c, f, env) => { env.ex.spin && env.ex.spin(); env.audio && env.audio.sfx('whoosh'); setTimeout(() => c.say('停在：' + OCEANS[Math.floor(Math.random() * OCEANS.length)], 2200), 1700); return false; } }),
    F('attic', 'seat', { name: '窗邊臥榻', tip: '舷窗下的臥榻，靠墊軟軟的。窩一下，聽海。',
      act: async (c, f, env) => { squish(env, f, 0.05); env.audio && env.audio.sfx('plop'); c.say('窩在窗邊，聽得到外面的海', 2200); return false; } }),
    F('attic', 'side', { name: '小邊几', tip: '提燈：點一下開關。',
      act: async (c, f, env) => { const on = !(c.rs.lamp === false); c.rs.lamp = !on; c.store.save(); env.tw(env.rigPos.pts[1] || {}, { k: on ? 0.12 : 1 }, 500, { ease: 'inOut' }); env.audio && env.audio.sfx('switch'); c.say(on ? '提燈：關' : '提燈：開', 1200); return false; } }),
    F('attic', 'jelly', { name: '水母吊燈', kind: 'fixed', fixed: true, noShadow: true, tip: '點一下，水母燈亮起來、往上游一小段。',
      act: async (c, f, env) => { flare(env, 0, 2.6, 300, 1300); env.ex.lift && env.ex.lift(); env.audio && env.audio.sfx('chime'); return false; } }),
    F('attic', 'door', { name: '艙門', kind: 'fixed', fixed: true, tip: '外面是黃銅螺旋梯，下去就是主屋。',
      act: async (c, f, env) => {
        const leaf = node(f, 'door'); leaf && env.tw(leaf.rotation, { y: 1.35 }, 650, { ease: 'out' }); env.audio && env.audio.sfx('door'); await sleep(620);
        c.goLevel('main'); setTimeout(() => leaf && env.tw(leaf.rotation, { y: 0 }, 600), 1600); return false;
      } })
  ].filter(Boolean),
  async setup(env) {
    const { T, W3D, root, C, byId, walls } = env;
    const sea = await seaOutside(env, { day: ['#4cc8ee', '#1b78bd', '#0f5294'], night: ['#16437c', '#0b2a58', '#061c42'], fish: 'fish_a', n: 9, r: [5.2, 7.2], y: [3.0, 4.6], s: [0.34, 0.55], swoopR: 3.4, swoopY: 3.7, shafts: 2, dust: 90, dustBox: [14, 6, 12], dustY: 2.5 });
    const dz = W3D.fx.dust(60, [7, 2.4, 5.6], { color: '#ffe9d0', size: 0.028, opacity: 0.42 }); dz.position.set(C[0], C[1] + 1.4, C[2]); dz.userData.noPick = true; dz.userData.noSnap = true; root.add(dz);
    const globe = node(byId.globe, 'globe_ball'), AX = new T.Vector3(0, Math.cos(0.4), Math.sin(0.4)).normalize();
    const jelly = byId.jelly, door = byId.door, rw = walls.find((w) => w.id === 'right');
    let gs = 0.15, lift = 0;
    const ex = {
      sea, spin() { gs = 5.5; }, lift() { lift = 1; },
      update(dt, t, live, wx, aw, night, calm) {
        sea.update(dt, t, night, calm, wx.dark || 0);
        if (globe) { gs += (0.15 - gs) * (1 - Math.exp(-dt * 0.55)); if (!calm || gs > 0.2) globe.rotateOnAxis(AX, gs * dt); }
        if (jelly) { lift = Math.max(0, lift - dt * 0.45); const k = Math.sin(Math.min(1, lift) * PI); jelly.group.position.y = jelly.home.y + (calm ? 0 : Math.sin(t * 0.9) * 0.05) + k * 0.35; }
        if (door && rw) { door.group.scale.y = rw.group.scale.y; door.group.visible = rw.group.visible; }
      },
      setWeather() { }
    };
    env.ex = ex;
    if (env.ctx.rs && env.ctx.rs.lamp === false && env.rigPos.pts[1]) env.rigPos.pts[1].k = 0.12;
    return ex;
  }
};
/** 航海箱打開時，一封捲起來的信從箱子裡浮起來、轉一圈、淡掉。 */
function floatLetter(env, f) {
  const { T, W3D, root } = env;
  const g = new T.Group(); g.userData.noPick = true; g.userData.noSnap = true;
  const paper = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.26, 16), W3D.mat.ceramic({ color: '#f6efdf' })); paper.rotation.z = PI / 2; g.add(paper);
  const band = new T.Mesh(new T.TorusGeometry(0.038, 0.008, 6, 18), W3D.mat.ceramic({ color: '#f2766f' })); band.rotation.y = PI / 2; g.add(band);
  const p = f.group.localToWorld(new T.Vector3(0, 0.5, 0.05)); g.position.copy(p); g.scale.setScalar(0.01); root.add(g);
  env.tw(g.scale, 1, 400, { ease: 'outBack' }); env.tw(g.position, { y: p.y + 0.55 }, 1500, { ease: 'out' }); env.tw(g.rotation, { y: PI * 1.5 }, 1800, { ease: 'inOut' });
  setTimeout(() => env.tw(g.scale, 0.01, 450, { ease: 'in' }).then(() => { root.remove(g); W3D.disposeTree ? W3D.disposeTree(g) : null; }), 2300);
}
/** 書櫃：中間那層滑出一本書、翻開。 */
function pullBook(env, f) {
  const { T, W3D } = env;
  if (f.book) return;
  const g = new T.Group(); g.userData.noPick = true; g.userData.noSnap = true;
  const cover = W3D.mat.leather ? W3D.mat.leather({ color: '#ee6d62' }) : W3D.mat.ceramic({ color: '#ee6d62' }), page = W3D.mat.ceramic({ color: '#f7f1e3' });
  const L = new T.Group(), R = new T.Group(); g.add(L, R);
  const half = (grp, sx) => { const c = new T.Mesh(new T.BoxGeometry(0.15, 0.012, 0.22), cover); c.position.x = sx * 0.075; grp.add(c); const p = new T.Mesh(new T.BoxGeometry(0.14, 0.02, 0.21), page); p.position.set(sx * 0.072, 0.014, 0); grp.add(p); };
  half(L, -1); half(R, 1);
  L.rotation.z = -PI / 2 + 0.02; R.rotation.z = PI / 2 - 0.02;   // 闔起來（書背朝外）
  g.position.set(0.12, 0.78, 0.05); g.rotation.set(0, 0, 0); f.group.add(g); f.book = g;
  env.tw(g.position, { z: 0.42, y: 0.9 }, 600, { ease: 'out' }).then(() => { env.tw(g.rotation, { x: -1.1 }, 500, { ease: 'inOut' }); env.tw(L.rotation, { z: -0.18 }, 650, { ease: 'out' }); env.tw(R.rotation, { z: 0.18 }, 650, { ease: 'out' }); });
  f.rest = () => { env.tw(L.rotation, { z: -PI / 2 + 0.02 }, 400); env.tw(R.rotation, { z: PI / 2 - 0.02 }, 400); env.tw(g.rotation, { x: 0 }, 400); env.tw(g.position, { z: 0.05, y: 0.78 }, 600, { ease: 'inOut' }).then(() => { f.group.remove(g); W3D.disposeTree && W3D.disposeTree(g); f.book = null; }); };
}

/* ═════════════════════════ 地下室：沉船寶物收藏室 ═════════════════════════ */
const LAMP_THEMES = [{ n: '暖金', a: '#ffc070', b: '#ffb060' }, { n: '海藍', a: '#7fd8ff', b: '#5ab8ff' }, { n: '珊瑚', a: '#ff9a8a', b: '#ff7fb0' }];
const cellar = {
  name: '沉船寶物收藏室', shell: 'lv_cellar', weatherY: null, ringCol: '#ffd9a0', casters: 6,
  walls: { back: [0, -1], front: [0, 1, 0.1], left: [-1, 0, 0.18], right: [1, 0, 0.18] },
  bounds: { minX: -3.6, maxX: 3.66, minZ: -2.85, maxZ: 2.85 },
  camera: { view: { az: -20, pol: 54 }, lookY: 0.9 },
  light: {
    fill: { sky: '#ffdcae', ground: '#2a1c14', d: 0.5, n: 0.36 },
    sun: { pos: [2.5, 12, 6], target: [0, 0, 0], color: '#ffe6c4', colorN: '#ffcf9a', d: 1.3, n: 0.75, area: 5.4 },
    spot: { pos: [-0.5, 10, 3], target: [0, 0, 0], color: '#ffd9a8', d: 1.2, n: 0.9, angle: 0.55 },
    pts: [{ pos: [-0.4, 1.45, -0.4], color: '#ffc070', d: 3.6, n: 4.2, dist: 6.5 }, { pos: [0, 1.3, -1.95], color: '#8cefff', d: 2.4, n: 2.9, dist: 4.6 },
      { pos: [1.8, 1.45, -0.4], color: '#ffc070', d: 2.6, n: 3.2, dist: 5 }, { pos: [-2.4, 1.3, -1.9], color: '#ffb060', d: 1.2, n: 1.6, dist: 3.4 }, { pos: [-0.55, 0.95, 0.75], color: '#ffd77a', d: 1.0, n: 1.4, dist: 3 }],
    env: [0.55, 0.45], exp: [1.14, 1.06], fog: { day: '#1a120c', night: '#0c0806', d: 0.01, n: 0.012 }, bg: ['#1d150f', '#0b0806']
  },
  decor: {
    wall: [{ id: 'teak', name: '沉船柚木', css: '#4b3020', set: { darkWood_hull: '#4b3020' } }, { id: 'drift', name: '漂流木', css: '#9a8a74', set: { darkWood_hull: '#8f8069' } }, { id: 'navy', name: '深海藍', css: '#2a4a74', set: { darkWood_hull: '#2a4a74' } }],
    floor: [{ id: 'sand', name: '細沙', css: '#dcc6a0', set: { concrete_sand: '#dcc6a0' } }, { id: 'coral', name: '珊瑚沙', css: '#e8b8a8', set: { concrete_sand: '#e6b8a6' } }, { id: 'black', name: '黑沙', css: '#5a5660', set: { concrete_sand: '#5f5a64' } }]
  },
  mats: MATS,
  furniture: [
    ...[0, 1, 2].map((i) => F('cellar', 'vit' + i, { name: ['收藏櫃・海與光', '收藏櫃・節慶', '收藏櫃・信與薔薇'][i], app: { label: '模型收藏' }, tip: '櫃門打開：解鎖的收藏在裡面發光，沒解鎖的是剪影。可以拿去任何一層擺。', focus: 5,
      act: async (c, f, env) => {
        const d = node(f, 'vit' + i + '_door'); d && env.tw(d.rotation, { y: -1.7 }, 700, { ease: 'out' }); env.audio && env.audio.sfx('open'); flare(env, 1, 2.4, 300, 1800);
        f.rest = () => d && env.tw(d.rotation, { y: 0 }, 600, { ease: 'inOut' });
        await c.focusOn(f, { dist: 5 }); await sleep(700); c.collect('col'); setTimeout(() => f.rest && f.rest(), 1200); return false;
      } })),
    F('cellar', 'chest', { name: '寶箱', app: { href: 'Wallet.dc.html', label: '虹幣錢包', delay: 1200 }, tip: '箱蓋掀開，金幣灑出來。打開虹幣錢包。', focus: 5,
      act: async (c, f, env) => {
        const lid = node(f, 'treasure_lid'); lid && env.tw(lid.rotation, { x: -1.6 }, 600, { ease: 'out' }); env.audio && env.audio.sfx('open'); flare(env, 4, 3, 250, 1600);
        f.rest = () => lid && env.tw(lid.rotation, { x: 0 }, 600, { ease: 'inOut' });
        spillCoins(env, f); await c.focusOn(f, { dist: 5 }); await sleep(300);
      } }),
    F('cellar', 'gacha', { name: '珍珠扭蛋機', app: { href: 'Gashapon.html', label: '扭蛋', delay: 1500 }, tip: '轉一下旋鈕，滾出一顆膠囊。打開扭蛋。', focus: 4.6,
      act: async (c, f, env) => {
        const k = node(f, 'gacha_knob'); k && env.tw(k.rotation, { z: k.rotation.z - PI * 2 }, 900, { ease: 'inOut' }); env.audio && env.audio.sfx('switch'); squish(env, f, 0.03);
        setTimeout(() => dropCapsule(env, f), 800); await c.focusOn(f, { dist: 4.6 }); await sleep(300);
      } }),
    F('cellar', 'helmet', { name: '潛水頭盔', tip: '貼近聽：深海環境音開關。',
      act: async (c, f, env) => { const on = c.ambient ? c.ambient() : true; c.ambient && c.ambient(!on); env.ex.helmetBubbles && env.ex.helmetBubbles(); env.audio && env.audio.sfx('plop'); c.say(on ? '深海環境音：關' : '深海環境音：開（水流、氣泡、遠方的鯨歌）', 2200); hop(env, f, 0.04); return false; } }),
    F('cellar', 'wheel', { name: '船舵', kind: 'fixed', fixed: true, tip: '轉一下，吊燈換一個顏色。',
      act: async (c, f, env) => { env.ex.steer && env.ex.steer(); env.audio && env.audio.sfx('whoosh'); return false; } }),
    F('cellar', 'anchor', { name: '錨', tip: '沉船上找到的錨，很重。', act: async (c, f, env) => { squish(env, f, 0.03); env.audio && env.audio.sfx('door'); return false; } }),
    F('cellar', 'barrels', { name: '木桶與木箱', tip: '敲一下，裡面好像有東西在晃。', act: async (c, f, env) => { squish(env, f, 0.05); env.audio && env.audio.sfx('plop'); return false; } }),
    F('cellar', 'lamp0', { name: '吊燈', kind: 'fixed', fixed: true, noShadow: true, tip: '點一下，吊燈會晃。', act: async (c, f, env) => { f.amp = 0.32; flare(env, 0, 1.8, 200, 900); env.audio && env.audio.sfx('chime'); return false; } }),
    F('cellar', 'lamp1', { name: '吊燈', kind: 'fixed', fixed: true, noShadow: true, tip: '點一下，吊燈會晃。', act: async (c, f, env) => { f.amp = 0.32; flare(env, 2, 1.8, 200, 900); env.audio && env.audio.sfx('chime'); return false; } }),
    F('cellar', 'stairs', { name: '木梯', kind: 'fixed', fixed: true, tip: '爬上去，從艙口回到珊瑚花園。', act: async (c, f, env) => { env.audio && env.audio.sfx('door'); c.goLevel('garden'); return false; } })
  ].filter(Boolean),
  async setup(env) {
    const { T, W3D, root, C, byId } = env;
    const dz = W3D.fx.dust(70, [7, 2.6, 5.6], { color: '#ffd9a0', size: 0.03, opacity: 0.5 }); dz.position.set(C[0], C[1] + 1.4, C[2]); dz.userData.noPick = true; dz.userData.noSnap = true; root.add(dz);
    showcase(env);
    const lamps = ['lamp0', 'lamp1'].map((id, i) => {
      const f = byId[id]; if (!f) return null; const m = f.group.children[0]; const piv = new T.Group(); piv.position.y = 0.9; f.group.add(piv); m.position.y -= 0.9; piv.add(m); f.amp = 0; return { f, piv, ph: i * 1.7 };
    }).filter(Boolean);
    const wheel = node(byId.wheel, 'ship_wheel'); let wv = 0, theme = (env.ctx.rs.lampTheme | 0) % LAMP_THEMES.length;
    const helm = byId.helmet ? bubbler(env, byId.helmet.group, [0, 1.15, 0], { rate: 0, h: 1.4, n: 16, size: 0.05 }) : null;
    const applyTheme = (quiet) => { const th = LAMP_THEMES[theme], P = env.rigPos.pts; [0, 2].forEach((i) => { if (!P[i]) return; const c = new T.Color(th.a); if (quiet) P[i].color.copy(c); else { const from = P[i].color.clone(), st = { k: 0 }; env.tw(st, { k: 1 }, 700, { ease: 'inOut', onUpdate: () => P[i].color.copy(from).lerp(c, st.k) }); } }); if (P[3]) P[3].color.set(th.b); };
    applyTheme(true);
    const ex = {
      steer() { wv = 7.5; theme = (theme + 1) % LAMP_THEMES.length; env.ctx.rs.lampTheme = theme; env.ctx.store.save(); applyTheme(false); env.ctx.say('吊燈：' + LAMP_THEMES[theme].n, 1400); },
      helmetBubbles() { helm && helm.burst(12); },
      update(dt, t, live, wx, aw, night, calm) {
        lamps.forEach((l) => { l.f.amp *= Math.exp(-dt * 0.8); const a = (calm ? 0 : 0.025) + l.f.amp; l.piv.rotation.z = a * Math.sin(t * 2.1 + l.ph); l.piv.rotation.x = a * 0.45 * Math.cos(t * 2.1 + l.ph); });
        if (wheel) { wv *= Math.exp(-dt * 0.9); if (Math.abs(wv) > 0.002) wheel.rotation.x += wv * dt; }
        helm && helm.update(dt, t, calm);
      }
    };
    env.ex = ex; return ex;
  }
};
/** 三座收藏櫃：解鎖的收藏照原色擺進去，沒解鎖的做成深色剪影；每一座櫃子壓成一個頂點色 mesh（跟著櫃子搬）。 */
function showcase(env) {
  const { T, W3D, byId, baker } = env, all = Collect.COLLECT;
  const ghost = new T.MeshStandardMaterial({ color: '#2a3446', roughness: 0.55, metalness: 0.25 });
  const SL = [   // [櫃子, x, 層（0＝底座上、1＝層板上）, 縮放]
    [0, -0.19, 0, 0.84], [0, 0.19, 0, 0.84], [0, -0.19, 1, 0.84], [0, 0.19, 1, 0.84],
    [1, -0.19, 0, 0.84], [1, 0.19, 0, 0.84], [1, -0.255, 1, 0.68], [1, 0, 1, 0.68], [1, 0.255, 1, 0.68],
    [2, -0.19, 0, 0.84], [2, 0.19, 0, 0.84], [2, -0.19, 1, 0.84], [2, 0.19, 1, 0.84]
  ];
  const per = [[], [], []];
  all.forEach((it, i) => { const s = SL[i]; if (s) per[s[0]].push({ it, s }); });
  per.forEach((list, vi) => {
    const f = byId['vit' + vi]; if (!f || !list.length) return;
    const holder = new T.Group(); f.group.add(holder); const flat = [], keepT = [];
    list.forEach(({ it, s }) => {
      let p; try { p = Collect.buildProp(T, W3D, it.id); } catch (e) { return; }
      const ok = Collect.unlocked(it.id); p.position.set(s[1], s[2] ? 1.125 : 0.545, 0.0); p.scale.setScalar(s[3] * (ok ? 1 : 0.96)); holder.add(p);
      p.traverse((o) => { if (!o.isMesh) return; const m = o.material; const clear = m && (m.transparent || m.transmission > 0); if (!ok) { if (clear) o.visible = false; else o.material = ghost; } if (clear) { if (ok) keepT.push(o); } else flat.push(o); });
    });
    holder.updateMatrixWorld(true);
    const mats = new Set(); flat.forEach((o) => { if (o.material !== ghost) mats.add(o.material); });
    const fm = baker && flat.length ? baker.flatten(f.group, flat, { name: 'showcase' + vi }) : null;
    if (fm) fm.castShadow = false;
    mats.forEach((m) => { if (!keepT.some((o) => o.material === m)) m.dispose(); });
    keepT.forEach((o) => { o.castShadow = false; o.userData.noPick = true; });
    holder.traverse((o) => { if (o.isMesh && !o.visible) o.geometry && o.geometry.dispose(); });
  });
  ghost.dispose();
}
let coinGeo = null, coinMat = null;
/** 寶箱打開：九枚金幣（Rapier 圓柱）往前灑出來、在地上滾，幾秒後淡掉。 */
async function spillCoins(env, f) {
  const { T, W3D, ctx, root } = env; let ph; try { ph = await ctx.physics(); } catch (e) { return; }
  coinGeo = coinGeo || new T.CylinderGeometry(0.045, 0.045, 0.012, 18); coinMat = coinMat || W3D.mat.gold({ color: '#f0c560' });
  const c = f.group.localToWorld(new T.Vector3(0, 0.62, 0.0)), fwd = new T.Vector3(0, 0, 1).applyQuaternion(f.group.quaternion), items = [];
  for (let i = 0; i < 9; i++) {
    const m = new T.Mesh(coinGeo, coinMat); m.castShadow = true; m.userData.noPick = true; m.userData.noSnap = true; root.add(m);
    const b = ph.addCylinder({ radius: 0.045, height: 0.02, pos: [c.x + (Math.random() - 0.5) * 0.25, c.y + i * 0.025, c.z + (Math.random() - 0.5) * 0.15], rot: [Math.random() * 3, Math.random() * 3, 0], restitution: 0.3, friction: 0.55, density: 4, mesh: m, ccd: true });
    try { const sp = 0.8 + Math.random() * 1.1; b.body.setLinvel({ x: fwd.x * sp + (Math.random() - 0.5) * 0.9, y: 2.0 + Math.random() * 1.3, z: fwd.z * sp + (Math.random() - 0.5) * 0.9 }, true); b.body.setAngvel({ x: (Math.random() - 0.5) * 14, y: (Math.random() - 0.5) * 6, z: (Math.random() - 0.5) * 14 }, true); } catch (e) { /* 略過 */ }
    items.push({ m, b });
  }
  env.audio && env.audio.sfx('chime');
  setTimeout(() => items.forEach((it, i) => setTimeout(() => { env.tw(it.m.scale, 0.01, 380, { ease: 'in' }).then(() => { try { ph.remove(it.b); } catch (e) { /* 略過 */ } root.remove(it.m); }); }, i * 70)), 5600);
}
/** 扭蛋機：出口滾出一顆兩色膠囊（Rapier 球），停下來後打開、淡掉。 */
async function dropCapsule(env, f) {
  const { T, W3D, ctx, root } = env; let ph; try { ph = await ctx.physics(); } catch (e) { return; }
  const cols = [['#ff7f73', '#f7f2e6'], ['#7fd8ff', '#f7f2e6'], ['#ffc948', '#f7f2e6'], ['#c9a7ff', '#f7f2e6']][Math.floor(Math.random() * 4)];
  const g = new T.Group(); g.userData.noPick = true; g.userData.noSnap = true;
  const top = new T.Mesh(new T.SphereGeometry(0.065, 20, 10, 0, PI * 2, 0, PI / 2), W3D.mat.plastic ? W3D.mat.plastic({ color: cols[0] }) : W3D.mat.ceramic({ color: cols[0] }));
  const bot = new T.Mesh(new T.SphereGeometry(0.065, 20, 10, 0, PI * 2, PI / 2, PI / 2), W3D.mat.ceramic({ color: cols[1] }));
  top.castShadow = bot.castShadow = true; g.add(top, bot); root.add(g);
  const p = f.group.localToWorld(new T.Vector3(0, 0.2, 0.32)), fwd = new T.Vector3(0, 0, 1).applyQuaternion(f.group.quaternion);
  const b = ph.addBall({ radius: 0.065, pos: [p.x, p.y, p.z], restitution: 0.45, friction: 0.4, density: 1.5, mesh: g });
  try { b.body.setLinvel({ x: fwd.x * 1.1, y: 0.4, z: fwd.z * 1.1 }, true); } catch (e) { /* 略過 */ }
  env.audio && env.audio.sfx('plop');
  setTimeout(() => { env.tw(top.position, { y: 0.09 }, 300, { ease: 'out' }); env.tw(top.rotation, { x: -0.8 }, 300, { ease: 'out' }); env.audio && env.audio.sfx('chime'); }, 2400);
  setTimeout(() => env.tw(g.scale, 0.01, 450, { ease: 'in' }).then(() => { try { ph.remove(b); } catch (e) { /* 略過 */ } root.remove(g); W3D.disposeTree && W3D.disposeTree(g); }), 4600);
}

/* ═════════════════════════ 花園：珊瑚花園 ═════════════════════════ */
const garden = {
  name: '珊瑚花園', shell: 'lv_garden', facade: true, outside: true, weatherY: 0, mixHost: 'bench', ringCol: '#e8fbff', casters: 6,
  walls: {},
  bounds: { minX: -3.95, maxX: 3.95, minZ: -2.9, maxZ: 3.05 },
  camera: { view: { az: -18, pol: 55 }, lookY: 0.6 },
  light: {
    fill: { sky: '#97dcff', ground: '#40606e', d: 0.9, n: 0.24 },
    sun: { pos: [4, 14, 6], target: [0, 0, 0], color: '#e4f6ff', colorN: '#6c84ff', d: 2.6, n: 0.32, area: 6.2 },
    spot: { pos: [1, 12, 3], target: [0, 0, 0], color: '#a8e2ff', d: 7.5, n: 1.3, angle: 0.62 },
    pts: [{ pos: [2.8, 0.8, 0.5], color: '#ffd8f4', d: 0.6, n: 3.4, dist: 4.2 }, { pos: [-2.0, 1.0, -0.6], color: '#8cefff', d: 0.5, n: 3.0, dist: 5.2 },
      { pos: [-2.75, 2.2, -2.9], color: '#ffd2a0', d: 0.7, n: 3.4, dist: 5 }, { pos: [0.95, 1.0, -0.25], color: '#8cefff', d: 0.4, n: 2.2, dist: 3.5 }, { pos: [1.5, 1.0, -1.9], color: '#ffc98a', d: 0.3, n: 1.8, dist: 3.5 }],
    env: [0.9, 0.3], exp: [1.12, 0.95], fog: { day: '#0d4a80', night: '#041230', d: 0.011, n: 0.015 }, bg: ['#0b4a86', '#030c22']
  },
  decor: {
    floor: [{ id: 'sand', name: '細沙', css: '#dcc6a0', set: { concrete_sand: '#dcc6a0' } }, { id: 'coral', name: '珊瑚沙', css: '#e8b8a8', set: { concrete_sand: '#e6b8a6' } }, { id: 'moon', name: '月光白', css: '#eef0f4', set: { concrete_sand: '#e9ecf0' } }],
    wall: [{ id: 'deep', name: '深海藍', css: '#1f4a82', set: { plaster_navy: '#1f4a82' } }, { id: 'tide', name: '潮汐青', css: '#1c7f8c', set: { plaster_navy: '#1c7f8c' } }, { id: 'pearl', name: '珍珠白', css: '#d9e4ea', set: { plaster_navy: '#c9d6de' } }]
  },
  mats: MATS,
  furniture: [
    F('garden', 'house', { name: '主屋', kind: 'fixed', fixed: true, noShadow: true, tip: '點門回主屋。', focus: 9,
      act: async (c, f, env) => { env.audio && env.audio.sfx('door'); c.goLevel('main'); return false; } }),
    F('garden', 'clam', { name: '巨蚌', app: { href: 'Cycle.dc.html', label: '月汐' }, tip: '蚌殼慢慢打開，珍珠像一顆小月亮。打開月汐。', focus: 5,
      act: async (c, f, env) => { env.ex.openClam && env.ex.openClam(); flare(env, 0, 3.5, 400, 2200); env.audio && env.audio.sfx('chime'); await c.focusOn(f, { dist: 5 }); await sleep(600); } }),
    F('garden', 'clock', { name: '鸚鵡螺潮汐鐘', app: { href: 'Clock.dc.html', label: '時鐘' }, tip: '指針轉兩圈，停在現在的時間。打開時鐘。', focus: 4.4,
      act: async (c, f, env) => { env.ex.spinClock && env.ex.spinClock(); env.audio && env.audio.sfx('switch'); await c.focusOn(f, { dist: 4.4 }); await sleep(700); } }),
    F('garden', 'bench', { name: '珊瑚長椅', app: { href: 'Mood.dc.html', label: '心情日曆' }, tip: '坐一下，記下今天的心情。', focus: 5.5,
      act: async (c, f, env) => { squish(env, f, 0.04); env.audio && env.audio.sfx('plop'); await c.focusOn(f, { dist: 5.5 }); await sleep(300); } }),
    F('garden', 'pethouse', { name: '海螺寵物屋', app: { href: 'Pet.html', label: '寵物小屋' }, tip: '海螺屋晃一下，寵物從門口探出頭。', focus: 5,
      act: async (c, f, env) => { hop(env, f, 0.1); env.audio && env.audio.sfx('plop'); await c.focusOn(f, { dist: 5 }); await sleep(300); } }),
    F('garden', 'hatch', { name: '地窖艙口', kind: 'fixed', fixed: true, tip: '打開艙口，順著梯子下到沉船寶物收藏室。',
      act: async (c, f, env) => { const lid = node(f, 'ghatch_lid'); lid && env.tw(lid.rotation, { x: -1.65 }, 650, { ease: 'out' }); env.audio && env.audio.sfx('door'); await sleep(650); c.goLevel('cellar'); setTimeout(() => lid && env.tw(lid.rotation, { x: 0 }, 600), 1800); return false; } }),
    ...[0, 1, 2, 3].map((i) => F('garden', 'kelp' + i, { name: '海帶', noShadow: true, tip: '撥一下，整片海帶都晃起來。', act: async (c, f, env) => { env.ex.stir && env.ex.stir(); env.audio && env.audio.sfx('whoosh'); return false; } })),
    F('garden', 'vent', { name: '氣泡岩', tip: '點一下，咕嚕咕嚕冒出一串泡泡。', act: async (c, f, env) => { env.ex.burst && env.ex.burst(); env.audio && env.audio.sfx('feed'); hop(env, f, 0.03); return false; } })
  ].filter(Boolean),
  async setup(env) {
    const { T, W3D, root, C, byId } = env;
    // 花園就在海底：借主屋的海（沙地、珊瑚、海草、魚群、水母、光柱），進來時把整片海搬到花園底下，離開時搬回去
    const sea = env.shared.main && env.shared.main.setObjects && env.shared.main.setObjects.sea, Z0 = new T.Matrix4().makeScale(0, 0, 0);
    if (byId.house) byId.house.group.userData.facade = true;
    const lid = node(byId.clam, 'clam_lid'), hand = node(byId.clock, 'clock_hand');
    let clamOpen = 0, clamT = 0, halo = null;
    if (byId.clam && W3D.fx.halo) { try { halo = W3D.fx.halo('#ffe6fb', 1.1, 0.0); halo.position.set(0, 0.3, 0.06); halo.userData.noPick = true; halo.userData.noSnap = true; byId.clam.group.add(halo); } catch (e) { halo = null; } }
    const vent = byId.vent ? bubbler(env, byId.vent.group, [0, 0.2, 0], { rate: 2.2, h: 3.2, n: 30, size: 0.07 }) : null;
    const now = () => { const d = new Date(); return -((d.getHours() % 12) + d.getMinutes() / 60) / 12 * PI * 2; };
    let clockSpin = false, clkT = 0, stir = 0, ampGoal = 1;
    if (hand) hand.rotation.z = now();
    const ex = {
      enter() {
        if (!sea) return; sea.group.position.set(C[0], C[1] + 0.29, C[2]);
        sea.schools.forEach((sc) => sc.inst.ims.forEach((im) => { for (let i = sc.n; i < im.count; i++) im.setMatrixAt(i, Z0); im.instanceMatrix.needsUpdate = true; }));   // 水族箱裡的魚（同一組 InstancedMesh）先藏起來
      },
      leave() { if (sea) sea.group.position.set(0, 0, 0); },
      openClam() { clamOpen = 1; clamT = 6; },
      spinClock() { if (!hand) return; clockSpin = true; const to = now() - PI * 4; env.tw(hand.rotation, { z: to }, 1600, { ease: 'inOut' }).then(() => { hand.rotation.z = now(); clockSpin = false; }); },
      stir() { stir = 1.6; },
      burst() { vent && vent.burst(18); },
      update(dt, t, live, wx, aw, night, calm) {
        if (sea) { sea.update(calm ? 0 : dt, t, live, wx); const k = (1 - night * 0.88) * (1 - (wx.dark || 0) * 0.65); if (sea.caus && sea.caus.material.uniforms) sea.caus.material.uniforms.uK.value = 0.07 * k; }
        sway.t.value = calm ? 0 : t; stir = Math.max(0, stir - dt * 0.5); sway.amp.value += (ampGoal + stir - sway.amp.value) * (1 - Math.exp(-dt * 2));
        if (lid) { if (clamT > 0) { clamT -= dt; if (clamT <= 0) clamOpen = 0; } const goal = clamOpen ? -0.95 : -(0.06 + (calm ? 0 : 0.05 * Math.max(0, Math.sin(t * 0.45)))) - night * 0.12; lid.rotation.x += (goal - lid.rotation.x) * (1 - Math.exp(-dt * (clamOpen ? 3 : 1.5))); }
        if (halo && halo.material) halo.material.opacity = Math.min(1, (0.15 + night * 0.55 + clamOpen * 0.4) * aw);
        if (hand && !clockSpin) { clkT -= dt; if (clkT <= 0) { clkT = 20; hand.rotation.z = now(); } }
        vent && vent.update(dt, t, calm);
      },
      setWeather(name) { ampGoal = name === 'storm' ? 2.4 : name === 'rain' ? 1.4 : 1; }
    };
    env.ex = ex; return ex;
  }
};

export default { attic, cellar, garden };
