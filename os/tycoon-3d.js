/* 餘溫大富翁 · 3D 沙盤（ES module）
   import Tycoon3D from './tycoon-3d.js';
   const sc = Tycoon3D.create(el, { surface:'glass' });  await sc.load('ocean', onProgress);  sc.setPlayers(players);  sc.sync(S);
   await sc.play(result.ev, S);   // 照規則引擎回傳的事件演出；演出不改變結果
   規則全部在 tycoon-engine.js。這個檔只管「看起來怎樣」：棋盤、微縮城市、棋子、骰子、卡片、鏡頭。

   效能：格子、標籤、地契燈條、建築、棋子都是 InstancedMesh 或合併網格；Blender 模型依材質分成四類（一般／金屬／玻璃／發光）合併，
   一整座城市只有四個 draw call。擁有者顏色用 instanceColor，只染標了 _owner 的那幾塊。 */
import W3D from './w3d.js';
import TT from './w3d-tabletop.js';

const T = W3D.T, A = W3D.anim, G = W3D.geo, U = W3D.util;
const PI = Math.PI, TAU = PI * 2, D2R = PI / 180, UPV = new T.Vector3(0, 1, 0);
const TD = () => window.TycoonData;
const MODEL = (n) => new URL('../assets/models/tycoon/' + n + '.glb', import.meta.url).href;
const hans = (s) => { s = String(s == null ? '' : s); try { return window.YWHans && window.YWHans.on ? window.YWHans.conv(s) : s; } catch (e) { return s; } };
const wait = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
const clamp = U.clamp, lerp = U.lerp;
const $n = (n) => '$' + Math.round(n).toLocaleString('en-US');

/* ───────────── 模型：還原量化、依材質分類合併 ───────────── */
function dequant(root) {
  root.traverse((n) => {
    const q = n.userData && ((n.userData.extras && n.userData.extras.wq) || n.userData.wq); if (!q || !q.p) return;
    const prims = n.isMesh ? [n] : n.children.slice(0, q.p.length);
    prims.forEach((m, i) => {
      const g = m.geometry; if (!g || g.userData.deq) return; g.userData.deq = true;
      const P = g.attributes.position, c = q.p[i];
      if (P && c && !(P.array instanceof Float32Array)) {
        const a = P.array, out = new Float32Array(P.count * 3), k = 1 / 32767;
        for (let j = 0, e = P.count * 3; j < e; j += 3) { out[j] = c[0] + a[j] * k * c[3]; out[j + 1] = c[1] + a[j + 1] * k * c[4]; out[j + 2] = c[2] + a[j + 2] * k * c[5]; }
        g.setAttribute('position', new T.BufferAttribute(out, 3));
      }
      const N = g.attributes.normal;
      if (N && !(N.array instanceof Float32Array)) {
        const a = N.array, out = new Float32Array(N.count * 3);
        for (let j = 0, e = N.count * 3; j < e; j += 3) { const x = a[j], y = a[j + 1], z = a[j + 2], l = 1 / (Math.hypot(x, y, z) || 1); out[j] = x * l; out[j + 1] = y * l; out[j + 2] = z * l; }
        g.setAttribute('normal', new T.BufferAttribute(out, 3));
      }
      g.boundingBox = null; g.boundingSphere = null;
    });
  });
  return root;
}
const KITS = new Map();
/** 載入一個 GLB，回傳 { 物件名: [{ g, mat }] }（每個物件在自己的座標裡，原點在地面中心、正面朝 +Z） */
function kit(name) {
  if (!KITS.has(name)) KITS.set(name, W3D.assets.model(MODEL(name)).then((root) => {
    dequant(root); root.updateMatrixWorld(true);
    const out = {}, inv = new T.Matrix4(), mm = new T.Matrix4();
    root.traverse((n) => {
      if (!/^SM_/.test(n.name) || (n.parent && /^SM_/.test(n.parent.name))) return;
      const key = n.name.replace(/^SM_/, '').replace(/\.\d+$/, ''), parts = [];
      inv.copy(n.matrixWorld).invert();
      n.traverse((m) => { if (m.isMesh) { const g = m.geometry.clone(); g.applyMatrix4(mm.multiplyMatrices(inv, m.matrixWorld)); parts.push({ g, mat: (m.material && m.material.name) || '' }); } });
      out[key] = parts;
    });
    return out;
  }).catch((e) => { KITS.delete(name); console.warn('[tycoon-3d] 模型載入失敗', name, e && e.message); return {}; }));
  return KITS.get(name);
}

const PAL = {
  pearl: '#f1ede5', pearl_rose: '#f2d6da', pearl_aqua: '#cfeeed', pearl_fish: '#e3ecf4', pearl_white: '#f7f4ee', pearl_gold: '#efe0b8',
  ceramic: '#f2eee6', ceramic_coral: '#ee8775', ceramic_fan: '#e39dbf', ceramic_rose: '#c55870', ceramic_black: '#1f1b20', ceramic_ivory: '#efe6d2', ceramic_wine: '#7c2236', ceramic_slate: '#4a4f5c', ceramic_teal: '#2e7f86',
  lacquer: '#d94f4f', lacquer_navy: '#1a3452', lacquer_coral: '#f07a68', lacquer_lilac: '#b6a5ea', lacquer_mint: '#96dbc3', lacquer_gold: '#dcb45e', lacquer_black: '#18161a', lacquer_wine: '#6d1a2e', lacquer_rose: '#a8324e', lacquer_cream: '#efe3c8', lacquer_slate: '#3b4252', lacquer_white: '#eef0f3', lacquer_teal: '#1f6f78', lacquer_red: '#c0283a', lacquer_blue: '#2f5fd0', lacquer_violet: '#6c4fc9', lacquer_glass: '#4f6686',
  plaster: '#e6e0d4', plaster_sand: '#e4d6b8', plaster_rose: '#e9cfcf', plaster_dark: '#3a3438', concrete: '#9a9a96', concrete_sea: '#86a0aa', concrete_dark: '#2a2d35', concrete_light: '#c9ccd2',
  oak: '#b2845a', walnut: '#6a4430', darkWood: '#3a2418', plastic: '#d94f4f', plastic_kelp: '#3a9367', plastic_leaf: '#2f6b45', plastic_black: '#16171b',
  blackStone: '#1c1b20', blackStone_reef: '#2a333a', blackStone_trim: '#232026', velvet: '#6b0f27', velvet_red: '#7a1028', velvet_black: '#1a1216', marble: '#ebe7e1', marble_black: '#232126',
  brass: '#c9a35a', gold: '#e1b65a', chrome: '#e5eaef', chrome_sub: '#b7c4cc', silver: '#dde2e7', copper: '#c77b55', iron: '#383d43', iron_dark: '#24272c', brushedMetal: '#c7ccd2', steel: '#a9b0b8',
  opticalGlass: '#e8f5ff', opticalGlass_aqua: '#a3e5ea', clearGlass: '#edf6fb', clearGlass_aqua: '#b0e7eb', clearGlass_blue: '#9cc7f0', acrylic: '#dee8f4', acrylic_aqua: '#76d4db', acrylic_lilac: '#bdaef0', acrylic_pink: '#f2a7cc', acrylic_blue: '#8db7ff', frostedGlass: '#e6edf3', glass_dark: '#3a4a5c',
  emissive: '#ffd79c', emissive_owner: '#ffffff', emissive_jelly: '#b3a0ff', emissive_cyan: '#7ce6ef', emissive_window: '#ffd497', emissive_warm: '#ffbb75', emissive_sign: '#ff9cc5', emissive_candle: '#ffc070', emissive_pink: '#ff6fb5', emissive_blue: '#5fb6ff', emissive_violet: '#a77bff', emissive_white: '#f2f6ff', emissive_red: '#ff5a6a', emissive_lime: '#b9ff7a',
  hologram: '#7fdfff'
};
const ROUGH = { pearl: 0.3, ceramic: 0.24, lacquer: 0.2, plaster: 0.85, concrete: 0.8, oak: 0.6, walnut: 0.5, darkWood: 0.5, plastic: 0.42, blackStone: 0.28, velvet: 0.95, marble: 0.16 };
const GLASS = /^(opticalGlass|clearGlass|frostedGlass|acrylic|glass|crystal|hologram)$/, METAL = /^(brass|gold|chrome|silver|copper|iron|brushedMetal|steel)$/, GLOW = /^(emissive|neon|glow)$/;
function matInfo(name) {
  const n = String(name || 'plaster').replace(/\.\d+$/, ''), key = n.split('_')[0], v = n.slice(key.length + 1);
  const cls = GLOW.test(key) ? 'glow' : GLASS.test(key) ? 'glass' : METAL.test(key) ? 'metal' : 'std';
  const owner = v === 'owner' ? 1 : 0;
  const rough = cls === 'metal' ? (key === 'iron' ? 0.55 : key === 'chrome' ? 0.1 : 0.28) : (ROUGH[key] == null ? 0.45 : ROUGH[key]);
  return { cls, color: owner ? '#ffffff' : PAL[n] || PAL[key] || '#c8c8c8', rough, owner };
}
// 頂點色＋每個頂點的 (擁有者遮罩, 粗糙度)：instanceColor 只染 _owner 的零件
const CV = '#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR )\n\tvColor = vec4( 1.0 );\n#endif\n#ifdef USE_COLOR\n\tvColor.rgb *= color;\n#endif\n#ifdef USE_INSTANCING_COLOR\n\tvColor.rgb *= mix( vec3( 1.0 ), instanceColor.rgb, aK.x );\n#endif\n\tvK = aK.y;';
function patch(m, rough) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aK;\nvarying float vK;').replace('#include <color_vertex>', CV);
    if (rough) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * vK;');
  };
  m.customProgramCacheKey = () => 'tyk' + (rough ? 1 : 0);
  return m;
}
function classMats() {
  const low = W3D.Q.tier === 'low';
  const std = patch(low ? new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 })
    : new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 1, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.35, envMapIntensity: 0.95 }), true);
  const metal = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1.25 }), true);
  const glass = patch(new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.3, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.6, depthWrite: false }), false);
  const glow = patch(new T.MeshBasicMaterial({ vertexColors: true }), false);
  return { std, metal, glass, glow };
}
/** parts：[{ g, mat, m?:Matrix4, color? }] → { std, metal, glass, glow } 各一個合併好的幾何 */
function bake(parts) {
  const by = { std: [], metal: [], glass: [], glow: [] }, cc = new T.Color();
  parts.forEach((p) => {
    if (!p || !p.g) return;
    const info = matInfo(p.mat), s = p.g;
    let g = new T.BufferGeometry();
    g.setAttribute('position', s.attributes.position.clone());
    if (s.attributes.normal) g.setAttribute('normal', s.attributes.normal.clone());
    if (s.index) { g.setIndex(s.index.clone()); const ni = g.toNonIndexed(); g.dispose(); g = ni; }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (p.m) g.applyMatrix4(p.m);
    const n = g.attributes.position.count, c = new Float32Array(n * 3), k = new Float32Array(n * 2);
    cc.set(p.color || info.color);
    for (let i = 0; i < n; i++) { c[i * 3] = cc.r; c[i * 3 + 1] = cc.g; c[i * 3 + 2] = cc.b; k[i * 2] = p.owner == null ? info.owner : p.owner; k[i * 2 + 1] = p.rough == null ? info.rough : p.rough; }
    g.setAttribute('color', new T.BufferAttribute(c, 3)); g.setAttribute('aK', new T.BufferAttribute(k, 2));
    by[info.cls].push(g);
  });
  const out = {};
  for (const c in by) {
    const L = by[c]; if (!L.length) continue;
    out[c] = L.length === 1 ? L[0] : T.mergeGeometries(L, false);
    if (L.length > 1) L.forEach((g) => g.dispose());
    out[c].computeBoundingSphere();
  }
  return out;
}
const CLS = ['std', 'metal', 'glass', 'glow'];
function meshes(geos, mats, parent, inst) {
  const list = [];
  CLS.forEach((c) => {
    const g = geos[c]; if (!g) return;
    const m = inst ? new T.InstancedMesh(g, mats[c], inst) : new T.Mesh(g, mats[c]);
    m.castShadow = c === 'std' || c === 'metal'; m.receiveShadow = c !== 'glow';
    if (c === 'glass') m.renderOrder = 1;
    if (inst) {
      m.instanceMatrix.setUsage(35048);
      m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(inst * 3).fill(1), 3);
      m.frustumCulled = false; m.count = 0; m.visible = false;
    }
    m.userData.cls = c; parent.add(m); list.push(m);
  });
  return list;
}
/** 一組 InstancedMesh（同一個物件的四類材質）：begin() → push(矩陣, 顏色)… → end()；只畫看得見的那幾個 */
function instSet(geos, mats, cap, parent) {
  const ms = meshes(geos, mats, parent, cap);
  let n = 0;
  return {
    ms, cap,
    begin() { n = 0; },
    push(m4, c) { if (n >= cap) return; ms.forEach((m) => { m.setMatrixAt(n, m4); if (c) m.setColorAt(n, c); }); n++; },
    end() { ms.forEach((m) => { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }); }
  };
}

/* ───────────── 畫格子標籤用的小工具 ───────────── */
function rr(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
/** 把頁面裡的 <symbol>（24×24 的線條圖示）畫進 canvas；離線也能用 */
function icon(x, id, cx, cy, size, color, lw) {
  const sym = id && document.getElementById(id); if (!sym) return false;
  x.save(); x.translate(cx - size / 2, cy - size / 2); x.scale(size / 24, size / 24);
  x.strokeStyle = color; x.fillStyle = color; x.lineWidth = lw || 1.7; x.lineCap = 'round'; x.lineJoin = 'round';
  for (const el of sym.children) {
    const tag = el.tagName.toLowerCase(), a = (k) => +(el.getAttribute(k) || 0); let p = null;
    if (tag === 'path') p = new Path2D(el.getAttribute('d'));
    else if (tag === 'circle') { p = new Path2D(); p.arc(a('cx'), a('cy'), a('r'), 0, TAU); }
    else if (tag === 'ellipse') { p = new Path2D(); p.ellipse(a('cx'), a('cy'), a('rx'), a('ry'), 0, 0, TAU); }
    else if (tag === 'rect') { p = new Path2D(); if (p.roundRect) p.roundRect(a('x'), a('y'), a('width'), a('height'), a('rx')); else p.rect(a('x'), a('y'), a('width'), a('height')); }
    if (!p) continue;
    const f = el.getAttribute('fill'), op = el.getAttribute('opacity');
    x.globalAlpha = op ? +op : 1;
    if (f && f !== 'none') x.fill(p); else x.stroke(p);
  }
  x.restore();
  return true;
}
function vtext(x, s, cx, y0, avail, size) {
  const ch = Array.from(s), k = Math.min(size, avail / Math.max(1, ch.length) / 1.04);
  x.font = x.font.replace(/\d+px/, Math.floor(k) + 'px');
  const top = y0 + (avail - ch.length * k * 1.04) / 2;
  ch.forEach((c, i) => x.fillText(c, cx, top + (i + 0.5) * k * 1.04));
}
/** 把 s 折成最多 n 行，每行不超過 w；放不下的最後一行補「…」 */
function wrapText(x, s, w, n) {
  const toks = String(s || '').match(/[A-Za-z0-9$,.%+\-]+|\s+|./gu) || [], out = [], P = /^[，。、：；！？）」』〉》…,.!?:;)]/, str = (a) => a.join('').trim();
  let cur = [];
  for (const t of toks) {
    if (!cur.length || x.measureText(str(cur.concat(t))).width <= w) { cur.push(t); continue; }
    if (P.test(t) && cur.length > 1) { const last = cur.pop(); out.push(str(cur)); cur = [last, t]; }   // 標點不放行首
    else { out.push(str(cur)); cur = /^\s+$/.test(t) ? [] : [t]; }
    if (out.length === n) break;
  }
  if (out.length < n) { if (str(cur)) out.push(str(cur)); }
  else { let last = out[n - 1]; while (last && x.measureText(last + '…').width > w) last = last.slice(0, -1); out[n - 1] = last + '…'; }
  return out;
}
function fitFont(x, s, max, w, weight, fam) { let k = max; x.font = weight + ' ' + k + 'px ' + fam; while (k > 10 && x.measureText(s).width > w) { k -= 1; x.font = weight + ' ' + k + 'px ' + fam; } return k; }

/* ───────────── 三個世界的外觀 ───────────── */
const OCEAN_ICON = { go: 'g-go', rest: 'g-rest' };
const WORLD = {
  ocean: {
    kits: ['ocean_kit', 'ocean_lm'], lv: [null, 'B1', 'B2', 'B3', 'B4', 'B5'], pawn: 'PAWN', board: 1.32,
    font: '"Quicksand","Noto Sans TC",system-ui,sans-serif', num: '"Quicksand",system-ui,sans-serif', weight: '700',
    bg: '#041220', fog: ['#06182a', 2.4, 7], env: 'underwater', envK: 0.42, exposure: 1.0,
    light: { fill: ['#6ec3db', '#06121c', 0.42], key: ['#f1fdff', 2.3], lamp: ['#7fe6f0', 4], keyPos: [-1.05, 2.3, 0.95] },
    base: '#0f2a42', rim: 'pearl', rim2: 'brass', tile: '#d3e8ec', face: ['#f2f9f9', '#d3e7ec'], line: 'rgba(35,91,131,.28)', ink: '#0f2f44', soft: '#3f6b80', accent: '#3E8FC4',
    lot: '#dfe7e2', ground: 'seabed', felt: '#0c2a40', trayRim: 'silver', dice: { color: '#f5f3ef', pip: '#14364b', accent: '#2c8db0' }, bldScale: [1.15, 1.3], pawnScale: 1.25,
    cardTone: '#173a55', cardAccent: '#9fe6ea', cardPattern: 'moon',
    surface: 'glass', lift: (t, w) => [0.34, 0.2, 0.06][(w.depth && w.depth[t.d]) || 0], lmScale: 1.7,
    lm: { station: [-4.2, -8.15, 0], palace: [1.6, -5.4, 0], lab: [6.7, -5.6, -0.3], jelly: [-6.3, 0.6, 0], resort: [6.4, 1.6, -0.55], coral: [0.2, 6.9, 0] }
  },
  rose: {
    kits: ['rose_kit', 'rose_lm'], lv: [null, 'B1', 'B2', 'B3', 'B4', 'B5'], pawn: 'PAWN', board: 1.3,
    font: '"Noto Serif TC","Cinzel",serif', num: '"Cinzel","Noto Serif TC",serif', weight: '700',
    bg: '#0e0a0d', fog: ['#120c10', 2.6, 8], env: 'candle', envK: 0.55, exposure: 1.0,
    light: { fill: ['#c9a2b4', '#1a0f12', 0.5], key: ['#ffe2c4', 1.35], lamp: ['#ffc98f', 14], keyPos: [-1.1, 2.2, 1.0] },
    base: '#1b1518', rim: 'blackStone', rim2: 'brass', tile: '#2a2024', face: ['#f3eadc', '#e2d3bd'], line: 'rgba(89,31,53,.25)', ink: '#2a1820', soft: '#7a5a64', accent: '#A66A80',
    lot: '#2b2326', ground: 'garden', felt: '#4a0f22', trayRim: 'walnut', dice: { color: '#efe8da', pip: '#2a1820', accent: '#9a1b34' },
    cardTone: '#3a1424', cardAccent: '#d8b77a', cardPattern: 'rays',
    surface: 'wood', lift: () => 0.12, lmScale: 1.75, lmR: 3.3,
    lm: { theatre: [0.2, -6.4, 0], clock: [-6.2, -5.6, 0.25], manor: [6.0, -5.2, -0.25], gallery: [-6.0, 4.6, 0.3], fountain: [5.8, 4.8, 0] }
  },
  neon: {
    kits: ['neon_kit', 'neon_lm'], lv: ['B0', 'B1', 'B2', 'B3', 'B4', 'B5'], pawn: 'PAWN', board: 1.6,
    font: '"Noto Sans TC",system-ui,sans-serif', num: '"Orbitron","Noto Sans TC",sans-serif', weight: '700',
    bg: '#070a14', fog: ['#0a0f1e', 3.2, 10], env: 'night-city', envK: 0.8, exposure: 1.05,
    light: { fill: ['#8fb4ff', '#0b0f1c', 0.6], key: ['#dfe8ff', 1.25], lamp: ['#b48cff', 10], keyPos: [0.95, 2.4, 0.9] },
    base: '#141a28', rim: 'concrete_dark', rim2: 'chrome', tile: '#1a2134', face: ['#f2f5fb', '#dfe5f1'], line: 'rgba(73,123,216,.25)', ink: '#121a2c', soft: '#5a6784', accent: '#497BD8',
    lot: '#262d3d', ground: 'asphalt', felt: '#141c33', trayRim: 'chrome', dice: { color: '#f2f5fb', pip: '#121a2c', accent: '#de3f8f' },
    cardTone: '#151d33', cardAccent: '#de83bc', cardPattern: 'rays',
    surface: 'marble', lift: () => 0.1, lmScale: 2.5, lmR: 4.4, camK: 0.7,
    lm: { tower: [0.4, -5.8, 0], alley: [-6.4, 4.4, 0.2], stage: [6.2, 4.6, -0.2], lab: [6.2, -5.4, 0], under: [-6.3, -5.6, 0], wheel: [0.2, 6.6, 0] }
  }
};
void OCEAN_ICON;

/* 擲骰：骰盤的外觀用 TT.diceTray，物理自己來（圍欄照骰盤的世界座標擺：addWalls 的 center 是 [x, z]），
   骰子只會在盤子裡滾。點數由規則引擎決定（want），物理只負責「怎麼滾到那一面」。 */
function roller(tray, dopt) {
  const FLOOR = 0.007, world = new T.Group(); world.matrixAutoUpdate = false; world.name = 'ty:dice'; tray.add(world);
  let P = null, busy = false, off = null; const dice = [], shadows = [];
  const sync = () => { tray.updateWorldMatrix(true, false); world.matrix.copy(tray.matrixWorld).invert(); world.matrixWorldNeedsUpdate = true; };
  return {
    async roll(r) {
      if (busy) return null; busy = true;
      try {
        sync();
        const c = tray.localToWorld(new T.Vector3(0, FLOOR, 0)), Wd = tray.size[0], Dd = tray.size[1], n = r.want ? r.want.length : 2;
        if (!P) {
          P = await W3D.physics({ gravity: [0, -9.81, 0] });
          P.addGround({ y: c.y, size: 2, friction: 0.8, restitution: 0.2 });
          P.addWalls({ width: Wd, depth: Dd, height: 0.4, y: c.y, center: [c.x, c.z], thickness: 0.1, restitution: 0.4, roof: true });
        }
        while (dice.length < n) { const d = W3D.dice.mesh(dopt), sh = W3D.fx.contactShadow(dopt.size * 2.2, { opacity: 0.4 }); world.add(d, sh); dice.push(d); shadows.push(sh); }
        dice.forEach((d, i) => { d.visible = i < n; shadows[i].visible = i < n; });
        const seed = r.seed == null ? (Math.random() * 1e9) | 0 : r.seed, rnd = U.rng(seed + 17), sx = rnd() < 0.5 ? 1 : -1, sz = rnd() < 0.5 ? 1 : -1;
        const res = W3D.dice.throw(P, {
          count: n, size: dopt.size, want: r.want, seed,
          from: [c.x + sx * Wd * 0.3, c.y + 0.11, c.z + sz * Dd * 0.22],
          impulse: [-sx * (0.55 + rnd() * 0.3) * Wd * 4.2, 0.15, -sz * (0.45 + rnd() * 0.3) * Dd * 4.2], spin: 13
        });
        const live = dice.slice(0, n);
        if (!off) {
          const stg = [...W3D.stages].find((st) => { let q = tray; while (q.parent) q = q.parent; return q === st.scene; });
          if (stg) off = stg.add(() => dice.forEach((d, i) => { if (!d.visible) return; const k = Math.min(1, Math.max(0, 1 - (d.position.y - c.y - dopt.size / 2) * 6)); shadows[i].position.set(d.position.x, c.y + 0.001, d.position.z); shadows[i].material.opacity = 0.45 * k; }));
        }
        await res.play(live, { speed: r.speed || 1, onContact: (ct) => { if (r.onContact && ct.strength > 0.04) r.onContact(ct.strength); } });
        return { results: res.results.slice(), sum: res.results.reduce((a, b) => a + b, 0) };
      } finally { busy = false; }
    },
    dispose() { if (off) off(); off = null; if (P) { P.dispose(); P = null; } }
  };
}

/* 城市地面（canvas 貼圖）：整個內圈（地塊環＋城市），地塊畫成淡淡的地基 */
function groundTex(kind, seed, W) {
  return W3D.assets.canvasTex('ty-ground-' + W.wk, 1024, 1024, (x, Wd, H) => {
    const r = U.rng(seed || 7), Hh = W.h - 1.9, k = Wd / (Hh * 2), P = (v) => (v + Hh) * k;
    const lotPad = (fill, line) => W.lots.forEach((L) => { x.save(); x.translate(P(L.x), P(L.z)); x.rotate(-L.yaw); x.fillStyle = fill; rr(x, -0.45 * k, -0.6 * k, 0.9 * k, 1.2 * k, 0.12 * k); x.fill(); if (line) { x.strokeStyle = line; x.lineWidth = 2; x.stroke(); } x.restore(); });
    const ringRoad = (col, wid) => { x.strokeStyle = col; x.lineWidth = wid; rr(x, P(-W.C) - wid / 2, P(-W.C) - wid / 2, W.C * 2 * k + wid, W.C * 2 * k + wid, 18); x.stroke(); };
    if (kind === 'seabed') {
      const g = x.createRadialGradient(Wd / 2, H / 2, 30, Wd / 2, H / 2, Wd * 0.75); g.addColorStop(0, '#b3bba6'); g.addColorStop(0.5, '#7b958f'); g.addColorStop(1, '#2d5566');
      x.fillStyle = g; x.fillRect(0, 0, Wd, H);
      x.strokeStyle = 'rgba(70,90,80,.13)'; x.lineWidth = 3;
      for (let y = -40; y < H + 40; y += 20) { x.beginPath(); for (let px = 0; px <= Wd; px += 16) { const yy = y + Math.sin(px * 0.017 + y * 0.07) * 7 + Math.sin(px * 0.05) * 2; if (px) x.lineTo(px, yy); else x.moveTo(px, yy); } x.stroke(); }
      for (let i = 0; i < 1100; i++) { x.fillStyle = r() < 0.5 ? 'rgba(40,60,60,.16)' : 'rgba(255,252,240,.3)'; x.beginPath(); x.arc(r() * Wd, r() * H, 0.8 + r() * 2.2, 0, TAU); x.fill(); }
      ringRoad('rgba(18,54,75,.35)', 10);
      lotPad('rgba(214,232,232,.38)', 'rgba(230,245,246,.45)');
      x.strokeStyle = 'rgba(240,250,250,.6)'; x.lineWidth = 7; x.setLineDash([2, 20]); x.lineCap = 'round';
      x.beginPath(); x.arc(Wd / 2, H / 2, 3.1 * k, 0, TAU); x.stroke(); x.setLineDash([]);
    } else if (kind === 'garden') {
      x.fillStyle = '#231b1e'; x.fillRect(0, 0, Wd, H);
      for (let yy = 0; yy < H; yy += 32) for (let xx = (yy / 32) % 2 ? -16 : 0; xx < Wd; xx += 32) { const v = 30 + r() * 14 | 0; x.fillStyle = 'rgb(' + (v + 8) + ',' + (v - 4) + ',' + v + ')'; rr(x, xx + 2, yy + 2, 28, 28, 6); x.fill(); }
      const g = x.createRadialGradient(Wd / 2, H / 2, 60, Wd / 2, H / 2, Wd * 0.7); g.addColorStop(0, 'rgba(120,60,70,.25)'); g.addColorStop(1, 'rgba(10,6,8,.55)'); x.fillStyle = g; x.fillRect(0, 0, Wd, H);
      lotPad('rgba(70,52,58,.9)', 'rgba(200,170,110,.35)');
      x.strokeStyle = 'rgba(200,170,110,.5)'; x.lineWidth = 6; x.beginPath(); x.arc(Wd / 2, H / 2, 3.1 * k, 0, TAU); x.stroke();
    } else {
      x.fillStyle = '#454b58'; x.fillRect(0, 0, Wd, H);
      for (let i = 0; i < 3200; i++) { const v = r(); x.fillStyle = v < 0.5 ? 'rgba(255,255,255,' + (v * 0.08).toFixed(3) + ')' : 'rgba(0,0,0,' + ((v - 0.5) * 0.12).toFixed(3) + ')'; x.fillRect(r() * Wd, r() * H, 2, 2); }
      const blk = W.u ? 2.0 * k : 40;                                       // 街廓：每兩格一條淺色人行道
      x.strokeStyle = 'rgba(205,212,226,.22)'; x.lineWidth = Math.max(2, blk * 0.16);
      for (let v = (Wd / 2) % blk; v < Wd; v += blk) { x.beginPath(); x.moveTo(v, 0); x.lineTo(v, H); x.stroke(); x.beginPath(); x.moveTo(0, v); x.lineTo(Wd, v); x.stroke(); }
      lotPad('rgba(58,64,80,.96)', 'rgba(122,160,255,.4)');
      x.strokeStyle = 'rgba(122,160,255,.55)'; x.lineWidth = 5; x.beginPath(); x.arc(Wd / 2, H / 2, 3.1 * k, 0, TAU); x.stroke();
    }
  }, { repeat: false });
}

/* 棋盤上第 i 格的位置（單位：一格寬）：0 在右前角，往左走＝螢幕上順時針 */
function tileXf(i, k, h) {
  const c = 0.95, e = 1.9;
  if (i === 0) return { x: h - c, z: h - c, yaw: 0, corner: true };
  if (i <= k) return { x: h - e - (i - 0.5), z: h - c, yaw: 0 };
  if (i === k + 1) return { x: -h + c, z: h - c, yaw: -PI / 2, corner: true };
  if (i <= 2 * k + 1) { const j = i - k - 1; return { x: -h + c, z: h - e - (j - 0.5), yaw: -PI / 2 }; }
  if (i === 2 * k + 2) return { x: -h + c, z: -h + c, yaw: PI, corner: true };
  if (i <= 3 * k + 2) { const j = i - 2 * k - 2; return { x: -h + e + (j - 0.5), z: -h + c, yaw: PI }; }
  if (i === 3 * k + 3) return { x: h - c, z: -h + c, yaw: PI / 2, corner: true };
  const j = i - 3 * k - 3; return { x: h - c, z: -h + e + (j - 0.5), yaw: PI / 2 };
}

/* 沒有模型時的替代品（模型還沒做好、或載入失敗）：簡單的塔樓 */
function fallbackKit() {
  const box = (w, h, d, y, mat, x, z) => { const g = G.roundedBox(w, h, d, Math.min(w, h, d) * 0.12, 2); g.translate(x || 0, y + h / 2, z || 0); return { g, mat }; };
  const out = {};
  for (let L = 0; L <= 5; L++) {
    const h = 0.2 + L * 0.32;
    out['B' + L] = [box(0.7, h, 0.7, 0, 'ceramic'), box(0.76, 0.08, 0.76, h, 'lacquer_owner'), box(0.5, 0.05, 0.02, h * 0.55, 'emissive_window', 0, 0.36)];
  }
  const body = G.lathe([[0, 0], [0.3, 0], [0.3, 0.06], [0.16, 0.2], [0.11, 0.55], [0.2, 0.62], [0, 0.66]], 18); const head = new T.SphereGeometry(0.18, 16, 10); head.translate(0, 0.78, 0);
  out.PAWN = [{ g: body, mat: 'lacquer_owner' }, { g: head, mat: 'pearl' }];
  return out;
}

/* ───────────── 場景 ───────────── */
function create(el, o) {
  o = o || {};
  const stage = W3D.stage(el, { fov: 34, near: 0.02, far: 40, bg: '#06182a', shadows: true, exposure: 1, controls: { minDist: 0.18, maxDist: 4.2, minPolar: 0.02, maxPolar: 1.42, pan: false } });
  const cam = stage.camera, rig = stage.rig;
  stage.add(() => cam.updateMatrixWorld());                          // 先更新鏡頭矩陣，下面的標籤才不會慢一幀（鏡頭飛的時候會飄）
  const labels = TT.labels(stage, { className: 'ty-lbls' });
  const api = { stage, speed: 1, view: 'follow', world: null, onTile: null, onEvent: null, busy: false };
  const sp = (ms) => (W3D.reduced ? Math.min(ms, 120) : ms / api.speed);
  let insets = { top: 0, bottom: 0 }, touchedAt = 0, W = null;      // W：目前這個世界的一切
  const tmpM = new T.Matrix4(), tmpQ = new T.Quaternion(), tmpV = new T.Vector3(), tmpS = new T.Vector3(), tmpC = new T.Color(), UP = new T.Vector3(0, 1, 0);

  let offNow = null, reframeT = 0;                                     // offNow：畫面中心目前的位移（px）
  function applyInsets(snap) {
    const w = stage.width, h = stage.height, off = (insets.top - insets.bottom) / 2;
    if (snap || offNow == null) offNow = off;
    if (Math.abs(offNow) < 0.5) cam.clearViewOffset(); else cam.setViewOffset(w, h, 0, -offNow, w, h);
  }
  stage.on('resize', () => applyInsets(true));
  stage.add((dt) => {
    const off = (insets.top - insets.bottom) / 2;
    if (offNow == null || Math.abs(off - offNow) < 0.25) return;
    offNow += (off - offNow) * Math.min(1, dt * 7); applyInsets();
  });
  api.setInsets = (top, bottom) => {
    const old = insets; insets = { top: top || 0, bottom: bottom || 0 };
    if (offNow == null) applyInsets(true);
    if (Math.abs(old.bottom - insets.bottom) + Math.abs(old.top - insets.top) > 12) {
      clearTimeout(reframeT);
      reframeT = setTimeout(() => { if (W && W.pawns && !api.busy && auto() && W.pawns[W.cur]) focusPawn(W.cur, 450); }, 140);
    }
  };
  stage.on('drag', () => { touchedAt = performance.now(); });
  stage.on('pinch', () => { touchedAt = performance.now(); });
  const userBusy = () => performance.now() - touchedAt < 5000;

  const fitCam = new T.PerspectiveCamera();
  /** 找一個距離，讓 look 周圍半徑 R 的方塊（看得到的那一層）剛好塞進「上下扣掉 HUD」的畫面 */
  function fitPose(R, pitch, look, fov, lift, theta) {
    fov = fov || 34; theta = theta || 0;
    const cs = Math.cos(theta), sn = Math.sin(theta);
    fitCam.copy(cam); fitCam.fov = fov; fitCam.updateProjectionMatrix();
    const pts = [];
    [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => [0, lift || 0].forEach((dy) => pts.push(new T.Vector3(look[0] + sx * R * cs + sz * R * sn, look[1] + dy, look[2] - sx * R * sn + sz * R * cs)))));
    const yTop = 1 - 2 * (insets.top + 8) / Math.max(1, stage.height), yBot = -1 + 2 * (insets.bottom + 8) / Math.max(1, stage.height), mx = 1 - 16 / Math.max(1, stage.width) * 2;
    let lo = 0.05, hi = 12;
    for (let it = 0; it < 24; it++) {
      const d = (lo + hi) / 2;
      fitCam.position.set(look[0] + sn * Math.cos(pitch) * d, look[1] + Math.sin(pitch) * d, look[2] + cs * Math.cos(pitch) * d); fitCam.lookAt(look[0], look[1], look[2]); fitCam.updateMatrixWorld();
      const ok = pts.every((p) => { const v = p.clone().project(fitCam); return v.z < 1 && Math.abs(v.x) <= mx && v.y <= yTop && v.y >= yBot; });
      if (ok) hi = d; else lo = d;
    }
    const d = hi;
    return { pos: [look[0] + sn * Math.cos(pitch) * d, look[1] + Math.sin(pitch) * d, look[2] + cs * Math.cos(pitch) * d], look, fov };
  }
  /** 棋子在哪一邊，鏡頭就從那一邊的桌外往內看（角落斜看），跟著棋子繞桌子轉 */
  function sideTheta(wp) {
    const ax = Math.sign(wp.x) * Math.pow(Math.abs(wp.x), 4), az = Math.sign(wp.z) * Math.pow(Math.abs(wp.z), 4);
    return Math.abs(ax) + Math.abs(az) < 1e-9 ? 0 : Math.atan2(ax, az);
  }
  const rB = (k) => W.B * k * (W.cfg.camK || 1);                     // 鏡頭半徑（依格子大小）
  const ray = new T.Raycaster();
  /** 畫面下緣（扣掉底部 HUD）看到的地面，離看的點多遠 */
  function groundBelow(p) {
    fitCam.position.set(p.pos[0], p.pos[1], p.pos[2]); fitCam.lookAt(p.look[0], p.look[1], p.look[2]); fitCam.updateMatrixWorld();
    ray.setFromCamera({ x: 0, y: -1 + 2 * (insets.bottom + 8) / Math.max(1, stage.height) }, fitCam);
    const o = ray.ray.origin, d = ray.ray.direction;
    if (d.y > -1e-4) return 0;
    const t = (p.look[1] - o.y) / d.y;
    return Math.hypot(o.x + d.x * t - p.look[0], o.z + d.z * t - p.look[2]);
  }
  /** 以 wp 為中心取景，再沿視線把整台鏡頭往棋盤裡推 frac：wp 落在畫面下方，後面是城市（橫豎螢幕都一樣比例） */
  function inwardPose(wp, R, pitch, lift, theta, frac) {
    const p = fitPose(R, pitch, [wp.x, wp.y, wp.z], 34, lift, theta), sn = Math.sin(theta), cs = Math.cos(theta), s = groundBelow(p) * frac;
    p.look = [p.look[0] - s * sn, p.look[1], p.look[2] - s * cs]; p.pos = [p.pos[0] - s * sn, p.pos[1], p.pos[2] - s * cs];
    return p;
  }
  function followPose(wp, R) { return inwardPose(wp, R || rB(0.19), 0.78, 0.06, sideTheta(wp), 0.5); }
  const camProxy = new T.Object3D(); let camPid = -1;                // 鏡頭跟著的是這個點（棋子沿視線往裡推一點），不是棋子本身
  let camS = [0, 0], camY = 0;
  stage.add(() => { if (camPid >= 0 && W && W.pawns && W.pawns[camPid]) { const p = pawnWorld(camPid); camProxy.position.set(p.x - camS[0], camY, p.z - camS[1]); camProxy.updateMatrixWorld(); } });
  function followPawn(pid, R, lerp, ms) {
    camPid = pid; const p = pawnWorld(pid); p.y = camY = W.top;
    const f = followPose(p, R); camS = [p.x - f.look[0], p.z - f.look[2]];
    camProxy.position.set(f.look[0], camY, f.look[2]); camProxy.updateMatrixWorld();
    rig.follow(camProxy, { offset: [f.pos[0] - f.look[0], f.pos[1] - f.look[1], f.pos[2] - f.look[2]], lerp: lerp || 4.5, ms });
  }
  function stopFollow() { camPid = -1; rig.unfollow(); }
  const topY = () => (W ? W.top : 0.8);
  function overview(kind, ms) {
    if (!W) return Promise.resolve();
    const R = W.B * 0.5;
    const p = kind === 'top' ? fitPose(R * 1.05, PI / 2 - 0.035, [0, topY(), 0], 34, 0.02) : fitPose(R * 1.07, 0.9, [0, topY(), 0], 34, 0.03);
    return ms === 0 ? Promise.resolve(rig.jump(p)) : rig.flyTo(p, ms == null ? 900 : ms);
  }
  api.setView = (v) => {
    api.view = v; stopFollow(); rig.spin(0);
    if (v === 'tilt' || v === 'top') overview(v);
    else if (v === 'follow' && W) focusPawn(W.cur, 800);
  };
  const auto = () => api.view === 'follow' && !userBusy();
  function focusAt(wp, R, ms, pitch, theta, inward) {
    const th = theta == null ? sideTheta(wp) : theta;
    return rig.flyTo(inward ? inwardPose(wp, R, pitch || 0.9, 0, th, 0.4) : fitPose(R, pitch || 0.9, [wp.x, wp.y, wp.z], 34, 0, th), ms);
  }

  /* ───── 桌子 ───── */
  const SURF = {
    wood: () => ({ top: 'wood', wood: 'walnut', rail: 'wood', trim: 'brass' }),
    felt: () => ({ top: null, color: W ? W.cfg.felt : '#14402f', rail: undefined, trim: 'brass' }),
    marble: () => ({ top: W3D.mat.marble({ tone: 'white', polish: 0.85, repeat: [1.2, 1.2] }), rail: 'wood', trim: 'silver' }),
    glass: () => ({ top: new T.MeshPhysicalMaterial({ color: '#0d161c', roughness: 0.06, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.4 }), rail: 'wood', trim: 'silver' })
  };
  function buildTable() {
    if (!W) return;
    if (W.table) stage.remove(W.table);
    const s = SURF[api.surface] ? api.surface : 'wood', c = SURF[s]();
    const B = W.B, tb = TT.table({ shape: 'rect', size: [B + 0.62, B + 0.5], base: false, top: c.top, wood: c.wood, rail: c.rail, trim: c.trim, color: c.color });
    tb.traverse((m) => { if (m.isMesh) m.receiveShadow = true; });
    W.table = tb; stage.scene.add(tb);
  }
  api.surface = o.surface || null;
  api.setSurface = (s) => { api.surface = s; buildTable(); };

  /* ───── 讀入一個世界 ───── */
  // 載入時先不畫（載入畫面蓋著）：省下半成品場景的繪製；外層要求的開／停照樣記住，載完再照辦
  let holdN = 0, wantRun = true;
  const st0 = stage.start.bind(stage), sp0 = stage.stop.bind(stage);
  stage.start = () => { wantRun = true; if (!holdN) st0(); return stage; };
  stage.stop = () => { wantRun = false; return sp0(); };
  function hold(d) { holdN = Math.max(0, holdN + d); if (holdN) sp0(); else if (wantRun) st0(); }
  api.load = async (wk, onProgress) => {
    if (W && W.wk === wk) { try { onProgress && onProgress(1); } catch (e) { /* 略過 */ } return; }
    hold(1);
    try { await loadWorld(wk, onProgress); } finally { hold(-1); }
  };
  async function loadWorld(wk, onProgress) {
    const prog = (k, t) => { try { onProgress && onProgress(k, t); } catch (e) { /* 略過 */ } };
    unload();
    const D = TD(), w = D.byKey[wk], cfg = WORLD[wk];
    const n = w.n, k = (n - 4) / 4, S = 3.8 + k, h = S / 2, C = h - 3.3, u = cfg.board / S;
    W = { wk, w, cfg, n, k, S, h, C, u, B: cfg.board, H: 0.76, root: new T.Group(), BG: new T.Group(), anim: [], cur: -1, disp: { own: Array(n).fill(-1), lv: Array(n).fill(0), mort: Array(n).fill(0) } };
    api.world = wk; if (!api.surface) api.surface = cfg.surface;
    W.root.name = 'ty:world'; stage.scene.add(W.root);
    W.BG.scale.setScalar(u); W.BG.position.y = W.H + 0.014; W.root.add(W.BG);
    W.top = W.H + 0.014 + 0.2 * u;
    prog(0.05, '讀取模型');
    const kits = await Promise.all(cfg.kits.map((n2) => kit(n2)));
    if (!W || W.wk !== wk) return;
    const K = Object.assign({}, fallbackKit(), ...kits);
    W.K = K;
    prog(0.45, '佈置棋盤');
    await fontsReady(cfg);
    const steps = [[() => { W.mats = classMats(); lightsFor(cfg); buildTable(); }, 0.5, '佈置棋盤'], [buildBoard, 0.58, '蓋城市'], [buildCity, 0.68, '蓋城市'],
      [buildBuildings, 0.74, '擺棋子'], [() => { buildPawns(); buildTray(); }, 0.8, '擺棋子'], [() => { buildMisc(); if (W.players) setPlayers(W.players); }, 0.85, '準備材質']];
    for (const [fn, k, t] of steps) {
      await breathe(); if (!W || W.wk !== wk) return;
      fn(); prog(k, t);
    }
    await breathe(); if (!W || W.wk !== wk) return;
    overview('tilt', 0);
    try { if (stage.renderer.compileAsync) await stage.renderer.compileAsync(stage.scene, cam); } catch (e) { /* 舊瀏覽器：第一幀再編 */ }
    if (!W || W.wk !== wk) return;
    prog(0.93, '準備材質');
    await breathe(); if (!W || W.wk !== wk) return;
    // 第一幀（著色器連結、貼圖上傳）趁載入畫面還蓋著先畫掉：進度條停在九成多，淡出時就不會頓
    try { stage.rig.update(0); stage.render(); } catch (e) { /* 略過 */ }
    prog(1, '');
  }
  /** 讓出一幀（畫面被蓋住時 rAF 不會來，最多等 60ms） */
  function breathe() { return new Promise((r) => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 60); }); }
  async function fontsReady(cfg) {
    if (!document.fonts || !document.fonts.load) return;
    const fam = cfg.font.split(',')[0], num = cfg.num.split(',')[0];
    await Promise.race([Promise.all([document.fonts.load('700 20px ' + fam, '餘溫'), document.fonts.load('700 20px ' + num, '0123$')]).catch(() => {}), wait(900)]);
  }
  function unload() {
    if (!W) return;
    stopFollow();
    W.anim.forEach((f) => f()); W.anim = [];
    if (W.roller) { try { W.roller.dispose(); } catch (e) { /* 略過 */ } }
    [W.table, W.tray, W.root, W.lights].forEach((x) => { if (x) stage.remove(x); });
    W = null;
  }

  function lightsFor(cfg) {
    const g = new T.Group(); g.name = 'ty:lights';
    const L = cfg.light, B = W.B;
    W.fill = W3D.light.fill({ sky: L.fill[0], ground: L.fill[1], intensity: L.fill[2] });
    W.key = W3D.light.key({ color: L.key[0], intensity: L.key[1], pos: [L.keyPos[0] * B, W.H + L.keyPos[1] * B * 0.6, L.keyPos[2] * B], target: [0, W.H, 0], area: B * 0.8, far: B * 5 + 4, shadow: true, soft: 2, bias: -0.00015, normalBias: 0.0012 });
    W.lamp = W3D.light.spot({ color: L.lamp[0], intensity: L.lamp[1], pos: [0, W.H + B * 1.4, 0.001], target: [0, W.H, 0], angle: 0.62, penumbra: 0.85, distance: B * 5, decay: 1.6, shadow: false });
    g.add(W.fill, W.key, W.key.target, W.lamp, W.lamp.target);
    stage.scene.add(g); W.lights = g;
    stage.scene.background = new T.Color(cfg.bg);
    stage.fog(cfg.fog[0], cfg.fog[1] * B, cfg.fog[2] * B);
    stage.setEnv(cfg.env, { intensity: cfg.envK });
    stage.exposure = cfg.exposure;
    W.glowK = 1;
  }

  /* ───── 棋盤：底座、格子、標籤 ───── */
  function buildBoard() {
    const { w, cfg, n, k, h, BG, mats } = W;
    const base = G.roundedBox(W.S + 0.9, 0.5, W.S + 0.9, 0.18, 3); base.translate(0, -0.25, 0);
    const rim = G.roundedBox(W.S + 1.2, 0.18, W.S + 1.2, 0.09, 3); rim.translate(0, -0.42, 0);
    const lip = new T.TorusGeometry(1, 0.05, 6, 4); void lip;
    const parts = [{ g: base, mat: 'lacquer', color: cfg.base, rough: 0.28 }, { g: rim, mat: cfg.rim2 }];
    W.tiles = []; W.lifts = [];
    for (let i = 0; i < n; i++) { const t = tileXf(i, k, h); t.lift = cfg.lift(w.board[i], w); W.tiles.push(t); }
    // 地塊（建築的位置）：格子內側一圈
    W.lots = [];
    w.board.forEach((t, i) => {
      if (t.t !== 'land') return;
      const X = W.tiles[i], ox = Math.sin(X.yaw), oz = Math.cos(X.yaw);
      const lot = { i, x: X.x - ox * 1.66, z: X.z - oz * 1.66, yaw: X.yaw, slot: W.lots.length };
      W.lots.push(lot); X.lot = lot;
    });
    W.staticParts = parts;
    // 格子本體（兩組 InstancedMesh）＋上面一整片標籤
    const mk = (wid) => { const g = G.roundedBox(wid, 0.16, 1.86, 0.05, 2); g.translate(0, 0.08, 0); return g; };
    const tm = new T.MeshPhysicalMaterial({ color: cfg.tile, roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.3 });
    const sides = new T.InstancedMesh(mk(0.96), tm, n - 4), corners = new T.InstancedMesh(mk(1.86), tm, 4);
    [sides, corners].forEach((m) => { m.castShadow = true; m.receiveShadow = true; m.userData.tile = []; BG.add(m); });
    let si = 0, ci = 0;
    W.tiles.forEach((X, i) => {
      const hgt = (0.16 + X.lift) / 0.16;
      tmpM.compose(tmpV.set(X.x, 0, X.z), tmpQ.setFromAxisAngle(UP, X.yaw), tmpS.set(1, hgt, 1));
      const t = w.board[i], dc = w.districts[t.d] ? w.districts[t.d].color : cfg.accent;
      tmpC.set(cfg.tile).lerp(new T.Color(dc), t.t === 'land' ? 0.28 : 0.1);
      if (X.corner) { corners.setMatrixAt(ci, tmpM); corners.setColorAt(ci, tmpC); corners.userData.tile[ci++] = i; }
      else { sides.setMatrixAt(si, tmpM); sides.setColorAt(si, tmpC); sides.userData.tile[si++] = i; }
      X.top = 0.16 + X.lift;
    });
    W.tileMeshes = [sides, corners];
    // 標籤圖集
    const at = paintAtlas(w, cfg);
    W.atlas = at;
    const P = [], N = [], UV = [];
    W.faceTile = [];
    W.tiles.forEach((X, i) => {
      const c = at.cells[i], hw = X.corner ? 0.9 : 0.45, hd = 0.9;
      const u0 = c[0] / at.W, u1 = (c[0] + c[2]) / at.W, vt = 1 - c[1] / at.H, vb = 1 - (c[1] + c[3]) / at.H;
      const cs = Math.cos(X.yaw), sn = Math.sin(X.yaw), y = X.top + 0.004;
      const pt = (lx, lz) => [X.x + lx * cs + lz * sn, y, X.z - lx * sn + lz * cs];
      const a = pt(-hw, -hd), b = pt(-hw, hd), cc = pt(hw, hd), d = pt(hw, -hd);
      P.push(...a, ...b, ...cc, ...a, ...cc, ...d);
      UV.push(u0, vt, u0, vb, u1, vb, u0, vt, u1, vb, u1, vt);
      for (let q = 0; q < 6; q++) N.push(0, 1, 0);
      W.faceTile.push(i, i);
    });
    const fg = new T.BufferGeometry();
    fg.setAttribute('position', new T.Float32BufferAttribute(P, 3)); fg.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); fg.setAttribute('uv', new T.Float32BufferAttribute(UV, 2));
    const face = new T.Mesh(fg, new T.MeshStandardMaterial({ map: at.tex, roughness: 0.55, metalness: 0, envMapIntensity: 0.6 }));
    face.receiveShadow = true; face.name = 'ty:faces'; BG.add(face); W.face = face;
    // 地契燈條、抵押的暗片、選擇提示
    const bar = G.roundedBox(0.84, 0.05, 0.16, 0.025, 1);
    W.bars = new T.InstancedMesh(bar, new T.MeshBasicMaterial({ color: '#ffffff' }), n);
    W.bars.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
    const mg = new T.PlaneGeometry(0.9, 1.8); mg.rotateX(-PI / 2);
    W.morts = new T.InstancedMesh(mg, new T.MeshBasicMaterial({ color: '#0a0a12', transparent: true, opacity: 0.55, depthWrite: false }), n);
    W.hints = new T.InstancedMesh(mg, new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false, blending: T.AdditiveBlending }), n);
    const Z = new T.Matrix4().makeScale(0, 0, 0);
    [W.bars, W.morts, W.hints].forEach((m) => { m.instanceMatrix.setUsage(35048); for (let i = 0; i < n; i++) m.setMatrixAt(i, Z); m.frustumCulled = false; BG.add(m); });
    W.bars.visible = false; W.morts.visible = false; W.hints.visible = false;
    // 目前位置的光圈
    const ring = new T.Mesh(new T.RingGeometry(0.5, 0.62, 40), new T.MeshBasicMaterial({ color: cfg.accent, transparent: true, opacity: 0.85, depthWrite: false, blending: T.AdditiveBlending }));
    ring.rotation.x = -PI / 2; ring.visible = false; BG.add(ring); W.ring = ring;
  }
  function paintAtlas(w, cfg) {
    const n = w.n, CW = 96, CH = 182, COLS = 20, sides = n - 4, rows = Math.ceil(sides / COLS);
    const AW = COLS * CW, AH = rows * CH + CH, cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
    const x = cv.getContext('2d'), cells = [], TYPE = TD().TYPE, q = n / 4;
    let s = 0, c = 0;
    w.board.forEach((t, i) => {
      const corner = i % q === 0, cell = corner ? [c++ * CH, rows * CH, CH, CH] : [(s % COLS) * CW, Math.floor(s / COLS) * CH, CW, CH];
      if (!corner) s++;
      cells[i] = cell;
      const [cx, cy, cw, chh] = cell, dist = w.districts[t.d], dc = dist ? dist.color : cfg.accent;
      x.save(); x.translate(cx, cy);
      const g = x.createLinearGradient(0, 0, 0, chh); g.addColorStop(0, cfg.face[0]); g.addColorStop(1, cfg.face[1]);
      x.fillStyle = g; x.fillRect(0, 0, cw, chh);
      x.strokeStyle = cfg.line; x.lineWidth = 2; rr(x, 4, 4, cw - 8, chh - 8, 8); x.stroke();
      x.textAlign = 'center'; x.textBaseline = 'middle';
      const nm = hans(t.name);
      if (corner) {
        const ic = (TYPE[t.t] && TYPE[t.t].icon) || 'g-star';
        x.fillStyle = dc; x.globalAlpha = 0.14; x.beginPath(); x.arc(cw / 2, chh * 0.4, 52, 0, TAU); x.fill(); x.globalAlpha = 1;
        icon(x, ic, cw / 2, chh * 0.4, 62, dc, 1.6);
        x.fillStyle = cfg.ink; fitFont(x, nm, 30, cw - 24, cfg.weight, cfg.font); x.fillText(nm, cw / 2, chh * 0.78);
      } else if (t.t === 'land') {
        x.fillStyle = dc; rr(x, 8, 8, cw - 16, 30, 7); x.fill();
        x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(14, 30, cw - 28, 2);
        x.fillStyle = cfg.ink; x.font = cfg.weight + ' 21px ' + cfg.font; vtext(x, nm, cw / 2, 46, chh - 46 - 34, 21);
        x.fillStyle = cfg.soft; fitFont(x, $n(t.price), 15, cw - 12, '700', cfg.num); x.fillText($n(t.price), cw / 2, chh - 19);
      } else {
        const ic = (TYPE[t.t] && TYPE[t.t].icon) || 'g-star';
        icon(x, ic, cw / 2, 34, 40, dc, 1.8);
        x.fillStyle = cfg.ink; x.font = cfg.weight + ' 19px ' + cfg.font; vtext(x, nm, cw / 2, 62, chh - 62 - 12, 19);
      }
      x.restore();
    });
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = Math.min(8, stage.renderer.capabilities.getMaxAnisotropy()); tex.needsUpdate = true;
    return { tex, cells, W: AW, H: AH, canvas: cv };
  }

  /* ───── 城市：地面、地標、裝飾（全部合併成四個網格）＋會動的東西 ───── */
  function put(parts, name, x, z, yaw, s, y) {
    const src = W.K[name]; if (!src) return false;
    const m = new T.Matrix4().compose(new T.Vector3(x, y || 0, z), new T.Quaternion().setFromAxisAngle(UP, yaw || 0), new T.Vector3(s || 1, s || 1, s || 1));
    src.forEach((p) => parts.push({ g: p.g, mat: p.mat, m }));
    return true;
  }
  function buildCity() {
    const { w, cfg, C, BG } = W, parts = W.staticParts, f = C / 10;
    const Hh = W.h - 1.9, gr = new T.PlaneGeometry(Hh * 2 + 0.02, Hh * 2 + 0.02); gr.rotateX(-PI / 2);
    const ground = new T.Mesh(gr, new T.MeshStandardMaterial({ map: groundTex(cfg.ground, 11, W), roughness: 0.92 }));
    ground.position.y = 0.012; ground.receiveShadow = true; BG.add(ground); W.ground = ground;
    W.landmarks = [];
    (w.landmarks || []).forEach((L) => {
      const p = cfg.lm[L.k]; if (!p) return;
      const ls = cfg.lmScale || 1.4, ok = put(parts, 'LM_' + L.k, p[0] * f, p[1] * f, p[2], ls);
      W.landmarks.push({ k: L.k, name: L.name, d: L.d, x: p[0] * f, z: p[1] * f, r: cfg.lmR || 2.1, ok });
    });
    const sc = SCENERY[W.wk]; if (sc) sc(W, parts);
    const geos = bake(parts);
    W.static = meshes(geos, W.mats, BG);
    W.staticParts = null;
  }
  function buildBuildings() {
    const { cfg, BG, mats } = W, cap = Math.max(1, W.lots.length);
    W.blds = cfg.lv.map((nm) => (nm && W.K[nm] ? instSet(bake(W.K[nm]), mats, cap, BG) : null));
    W.flags = null;
    const post = new T.CylinderGeometry(0.035, 0.035, 0.5, 6); post.translate(0, 0.25, 0);
    const cap2 = new T.SphereGeometry(0.11, 12, 8); cap2.translate(0, 0.55, 0);
    W.flags = instSet(bake([{ g: post, mat: 'brass' }, { g: cap2, mat: 'emissive_owner' }]), mats, cap, BG);
    W.bstate = W.lots.map(() => ({ lv: -1, own: -1, s: 1, y: 0, f: 0 }));
    const pad = G.roundedBox(0.92, 0.02, 1.22, 0.08, 2);
    W.pads = new T.InstancedMesh(pad, new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.42, depthWrite: false }), cap);
    W.pads.instanceColor = new T.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); W.pads.instanceMatrix.setUsage(35048); W.pads.frustumCulled = false; W.pads.count = 0; BG.add(W.pads);
  }
  function lotMatrix(lot, s, y, sy) {
    const k = W.cfg.bldScale || [1, 1];
    return tmpM.compose(tmpV.set(lot.x, y || 0, lot.z), tmpQ.setFromAxisAngle(UP, lot.yaw), tmpS.set(s * k[0], s * k[1] * (sy == null ? 1 : sy), s * k[0]));
  }
  function drawLot() { if (W) W.lotsDirty = true; }
  function drawLots() {
    W.lotsDirty = false;
    W.blds.forEach((b) => b && b.begin()); W.flags.begin();
    let np = 0;
    W.bstate.forEach((st, slot) => {
      if (st.own < 0) return;
      const lot = W.lots[slot], b = st.lv >= 0 ? W.blds[st.lv] : null, c = ownerColor(st.own);
      W.pads.setMatrixAt(np, tmpM.compose(tmpV.set(lot.x, 0.02, lot.z), tmpQ.setFromAxisAngle(UP, lot.yaw), tmpS.set(1, 1, 1))); W.pads.setColorAt(np++, c);
      if (b) { if (st.s > 0.001) b.push(lotMatrix(lot, 1, st.y, st.s), c); }
      else if (st.f > 0.001) W.flags.push(lotMatrix(lot, st.f, 0), c);
    });
    W.blds.forEach((b) => b && b.end()); W.flags.end();
    W.pads.count = np; W.pads.visible = np > 0; W.pads.instanceMatrix.needsUpdate = true; if (W.pads.instanceColor) W.pads.instanceColor.needsUpdate = true;
  }

  /* ───── 棋子 ───── */
  function buildPawns() {
    const src = W.K[W.cfg.pawn] || fallbackKit().PAWN;
    W.pawnSet = instSet(bake(src), W.mats, 8, W.BG);
    W.pawns = [];
    for (let i = 0; i < 8; i++) { const p = new T.Object3D(); p.visible = false; W.BG.add(p); W.pawns.push({ o: p, tile: -1, base: 0.92 }); }
    const off = stage.add(() => {
      if (!W) return;
      W.pawnSet.begin();
      W.pawns.forEach((q, i) => {
        if (!q.o.visible) return;
        q.o.updateMatrix(); tmpM.copy(q.o.matrix); tmpM.scale(tmpS.setScalar(q.base * (W.cfg.pawnScale || 1))); W.pawnSet.push(tmpM, ownerColor(i));
      });
      W.pawnSet.end();
      if (W.lotsDirty) drawLots();
    });
    W.anim.push(off);
  }
  const PCOL = ['#ff6b8b', '#ffc35c', '#5ed6c9', '#9aa5ff', '#c58bff', '#7fe08a', '#ff9e6b', '#6bc7ff'];
  function ownerColor(pid) { const p = W && W.players && W.players[pid]; return tmpC.set((p && p.color) || PCOL[pid % PCOL.length]); }
  function slotPos(i, idx, cnt) {
    const X = W.tiles[i], cs = Math.cos(X.yaw), sn = Math.sin(X.yaw);
    let lx = 0, lz = 0.18;
    if (cnt > 1) { const cols = X.corner ? 3 : 2, r = Math.floor(idx / cols), c = idx % cols, rowsN = Math.ceil(cnt / cols); lx = (c - (Math.min(cols, cnt) - 1) / 2) * (X.corner ? 0.5 : 0.42); lz = (r - (rowsN - 1) / 2) * 0.44 + 0.12; }
    return new T.Vector3(X.x + lx * cs + lz * sn, X.top, X.z - lx * sn + lz * cs);
  }
  function crowd() {
    const at = {};
    W.pawns.forEach((q, pid) => { if (q.o.visible && q.tile >= 0) (at[q.tile] = at[q.tile] || []).push(pid); });
    return at;
  }
  function settle(ms) {
    const at = crowd();
    Object.keys(at).forEach((t) => {
      const L = at[t], sc = L.length > 1 ? 0.68 : 0.92;
      L.forEach((pid, j) => { const q = W.pawns[pid], p = slotPos(+t, j, L.length); q.base = sc; if (ms) TT.move(q.o, { pos: p, ms }); else q.o.position.copy(p); });
    });
  }

  /* ───── 骰盤、牌堆、金幣 ───── */
  function buildTray() {
    const { cfg } = W, u = W.u;
    const dopt = Object.assign({ size: 0.024 }, cfg.dice);
    const tray = TT.diceTray({ size: [0.2, 0.15], wall: 0.022, color: cfg.felt, rim: cfg.trayRim, dice: dopt });
    tray.position.set(0, W.H + 0.014 + 0.03 * u, 0);
    stage.scene.add(tray); W.tray = tray; W.roller = roller(tray, dopt);
    const deck = TT.deck({ w: 0.05, h: 0.07, count: 26, back: TT.face.back({ tone: cfg.cardTone, accent: cfg.cardAccent, pattern: cfg.cardPattern }) });
    deck.position.set(0.15, W.H + 0.016, 0.0); deck.rotation.y = -0.25; W.root.add(deck); W.deck = deck;
  }
  function buildMisc() {
    const coin = new T.CylinderGeometry(0.2, 0.2, 0.06, 18);
    W.coins = new T.InstancedMesh(coin, new T.MeshStandardMaterial({ color: '#e7bd58', metalness: 1, roughness: 0.22, envMapIntensity: 1.3 }), 24);
    W.coins.instanceMatrix.setUsage(35048); W.coins.frustumCulled = false; W.coins.count = 0; W.coins.castShadow = true; W.BG.add(W.coins);
    const anim = ANIM[W.wk]; if (anim) { const f = anim(W); if (f) W.anim.push(stage.add((dt, t) => { if (W) f(dt, t); })); }
    W.anim.push(stage.add((dt, t) => { if (W && W.ring.visible) { const k = 1 + Math.sin(t * 4) * 0.06; W.ring.scale.set(W.ring.userData.s * k, W.ring.userData.s * k, 1); W.ring.material.opacity = 0.55 + Math.sin(t * 4) * 0.3; } if (W && W.hints.visible) W.hints.material.opacity = 0.25 + Math.sin(t * 5) * 0.15; }));
    seatTick();
  }

  /* ───── 桌邊的座位（立牌） ───── */
  function setPlayers(players) {
    if (!W) { api._players = players; return; }
    W.players = players;
    if (W.seats) W.seats.forEach((s) => stage.remove(s.g));
    const n = players.length, B = W.B, R = B / 2 + 0.16;
    const plate = (() => { const sh = G.shape.roundRect(0.07, 0.092, 0.012), g = new T.ShapeGeometry(sh, 6), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 0.07 + 0.5, uv.getY(i) / 0.092 + 0.5); g.translate(0, 0.07, 0); return g; })();
    const baseG = new T.CylinderGeometry(0.032, 0.036, 0.012, 24); baseG.translate(0, 0.006, 0);
    W.seats = players.map((p, i) => {
      const a = PI / 2 + i * TAU / n, dx = Math.cos(a), dz = Math.sin(a), s = R / Math.max(Math.abs(dx), Math.abs(dz) * (B / 2 + 0.16) / (B / 2 + 0.13));
      const g = new T.Group(); g.position.set(dx * s, W.H, dz * s);
      const tex = W3D.assets.avatar(p.avatar || '', p.name || '', { size: 256 });
      const pm = new T.MeshStandardMaterial({ map: tex, emissive: new T.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 0.32, roughness: 0.4, side: T.DoubleSide });
      const pl = new T.Mesh(plate, pm); pl.castShadow = true;
      const bm = new T.MeshStandardMaterial({ color: p.color || PCOL[i % 8], roughness: 0.3, metalness: 0.2, emissive: new T.Color(p.color || PCOL[i % 8]), emissiveIntensity: 0.1 });
      const bs = new T.Mesh(baseG, bm); bs.castShadow = true; bs.receiveShadow = true;
      g.add(bs, pl); stage.scene.add(g);
      return { g, pl, pm, bm, pid: p.id, on: false };
    });
  }
  api.setPlayers = (players) => { setPlayers(players); };
  const seatV = new T.Vector3();
  function seatTick() {
    W.anim.push(stage.add((dt, t) => {
      if (!W || !W.seats) return;
      const h = Math.max(1, stage.height), th = 2 * Math.tan(cam.fov * PI / 360);
      const yTop = 1 - 2 * insets.top / h, yBot = -1 + 2 * insets.bottom / h, m = 0.14;
      W.seats.forEach((s, i) => {
        s.pl.rotation.y = Math.atan2(cam.position.x - s.g.position.x, cam.position.z - s.g.position.z);
        const fr = 0.092 / Math.max(0.05, cam.position.distanceTo(s.g.position)) / th;         // 立牌占畫面高度的比例
        seatV.copy(s.g.position); seatV.y += 0.06; seatV.project(cam);
        // 鏡頭貼近（立牌太大）、躲在上下面板後面、或快出畫面，就收起來，不擋畫面
        let k = Math.min((0.066 - fr) / 0.018, (yTop - seatV.y) / m - 0.4, (seatV.y - yBot) / m - 0.1, (0.84 - Math.abs(seatV.x)) / m);
        k = seatV.z > 1 ? 0 : Math.min(1, Math.max(0, k));
        s.k = s.k == null ? k : s.k + (k - s.k) * Math.min(1, dt * 7);
        s.g.scale.setScalar(Math.max(0.001, s.k * s.k * (3 - 2 * s.k))); s.g.visible = s.k > 0.01;
        const target = s.on ? 0.022 + Math.sin(t * 3 + i) * 0.004 : 0;
        s.pl.position.y += (target - s.pl.position.y) * Math.min(1, dt * 6);
        s.bm.emissiveIntensity += ((s.on ? 0.9 : 0.1) - s.bm.emissiveIntensity) * Math.min(1, dt * 5);
      });
    }));
  }
  function seatOf(pid) { return W && W.seats ? W.seats.find((s) => s.pid === pid) : null; }
  function seatPos(pid) { const s = seatOf(pid); return s ? s.g.position.clone().add(new T.Vector3(0, 0.1, 0)) : new T.Vector3(0, W.H + 0.1, W.B / 2); }

  /* ───── 狀態同步（讀檔、跳過動畫、事件演完之後） ───── */
  api.sync = (S) => {
    if (!W || !S) return;
    const wk = W.wk, Bd = S.B[wk]; if (!Bd) return;
    for (let i = 0; i < W.n; i++) {
      if (W.w.board[i].t !== 'land') continue;
      setOwn(i, Bd.own[i]); setMort(i, Bd.mort[i]);
      const slot = W.tiles[i].lot.slot, st = W.bstate[slot];
      st.lv = Bd.own[i] >= 0 ? Bd.lv[i] : -1; st.own = Bd.own[i]; st.s = 1; st.y = 0; st.f = 1; drawLot(slot);
      W.disp.lv[i] = Bd.lv[i];
    }
    W.bars.instanceMatrix.needsUpdate = true; W.bars.instanceColor.needsUpdate = true; W.morts.instanceMatrix.needsUpdate = true;
    W.bars.visible = W.disp.own.some((x) => x >= 0); W.morts.visible = W.disp.mort.some(Boolean);
    S.players.forEach((p, pid) => {
      const q = W.pawns[pid]; if (!q) return;
      q.o.visible = !p.out && (p.w || wk) === wk;
      q.tile = p.pos; q.o.scale.setScalar(1); q.o.rotation.set(0, 0, 0);
    });
    settle(0);
    if (W.seats) W.seats.forEach((s) => { const p = S.players[s.pid]; s.on = p && S.turn === s.pid && !S.over; s.pm.opacity = p && p.out ? 0.35 : 1; s.pm.transparent = !!(p && p.out); });
    W.cur = S.turn;
    if (wk === 'neon' && S.ws && S.ws.neon) { if (W.part !== S.ws.neon.part % 4) phaseAnim({ k: 'part', part: S.ws.neon.part }, S, true); }
    else if (wk === 'rose' && S.ws && S.ws.rose && !!S.ws.rose.midnight !== (W.night === 1)) phaseAnim({ k: S.ws.rose.midnight ? 'midnight' : 'none' }, S, true);
    city(S);
  };
  function setOwn(i, pid) {
    W.disp.own[i] = pid;
    const X = W.tiles[i];
    if (pid >= 0) { tmpM.compose(tmpV.set(X.x + Math.sin(X.yaw) * 0.8, X.top + 0.02, X.z + Math.cos(X.yaw) * 0.8), tmpQ.setFromAxisAngle(UP, X.yaw), tmpS.set(1, 1, 1)); W.bars.setMatrixAt(i, tmpM); W.bars.setColorAt(i, ownerColor(pid)); }
    else W.bars.setMatrixAt(i, tmpM.makeScale(0, 0, 0));
  }
  function setMort(i, on) {
    W.disp.mort[i] = on ? 1 : 0;
    const X = W.tiles[i];
    if (on) { tmpM.compose(tmpV.set(X.x, X.top + 0.008, X.z), tmpQ.setFromAxisAngle(UP, X.yaw), tmpS.set(1, 1, 1)); W.morts.setMatrixAt(i, tmpM); }
    else W.morts.setMatrixAt(i, tmpM.makeScale(0, 0, 0));
  }
  /** 城市發展：建築越多，燈越亮、魚越多、車越多 */
  function city(S) {
    if (!W) return;
    let lv = 0, own = 0; W.disp.lv.forEach((x, i) => { if (W.disp.own[i] >= 0) { own++; lv += x + 1; } });
    W.dev = clamp(lv / (W.lots.length * 2.2), 0, 1);
    const night = W.night || 0;
    W.glowK = (W.glowBase || 1) + W.dev * 0.7 + night * 0.6;
    W.mats.glow.color.setScalar(W.glowK);
    void own; void S;
  }

  /* ───── 選格子（道具指定目標）與點格子看資訊 ───── */
  api.hint = (list) => {
    if (!W) return;
    const Z = new T.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < W.n; i++) W.hints.setMatrixAt(i, Z);
    (list || []).forEach((i) => { const X = W.tiles[i]; if (!X) return; tmpM.compose(tmpV.set(X.x, X.top + 0.012, X.z), tmpQ.setFromAxisAngle(UP, X.yaw), tmpS.set(X.corner ? 2 : 1, 1, 1)); W.hints.setMatrixAt(i, tmpM); });
    W.hints.instanceMatrix.needsUpdate = true; W.hints.visible = !!(list && list.length);
  };
  stage.on('tap', (e) => {
    if (!W || !api.onTile) return;
    const hit = e.pick([W.face, ...W.tileMeshes, ...W.blds.filter(Boolean).flatMap((b) => b.ms)]);
    if (!hit) return;
    let i = -1;
    if (hit.object === W.face) i = W.faceTile[Math.floor(hit.faceIndex / 2)];
    else if (hit.object.userData.tile) i = hit.object.userData.tile[hit.instanceId];
    else if (hit.instanceId != null && W.lots[hit.instanceId]) i = W.lots[hit.instanceId].i;
    if (i >= 0) api.onTile(i, e);
  });
  api.focusTile = (i, ms) => { if (!W || !W.tiles[i]) return; return focusAt(tileWorld(i), rB(0.2), ms == null ? 700 : ms, 0.95, null, true); };
  function tileWorld(i) { const X = W.tiles[i]; return W.BG.localToWorld(new T.Vector3(X.x, X.top, X.z)); }
  function lotWorld(i) { const L = W.tiles[i].lot; return W.BG.localToWorld(new T.Vector3(L.x, 0.4, L.z)); }
  function pawnWorld(pid) { const q = W.pawns[pid]; return q ? q.o.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 0.05, 0)) : new T.Vector3(0, W.top, 0); }
  function focusPawn(pid, ms) { if (!W || !W.pawns[pid] || !W.pawns[pid].o.visible) return overview('tilt', ms); return rig.flyTo(followPose(pawnWorld(pid)), ms == null ? 800 : ms); }
  function ringAt(i, color) {
    if (!W) return;
    if (i == null || i < 0) { W.ring.visible = false; return; }
    const X = W.tiles[i]; W.ring.position.set(X.x, X.top + 0.015, X.z); W.ring.userData.s = X.corner ? 1.45 : 0.82; W.ring.visible = true;
    W.ring.material.color.set(color || W.cfg.accent);
  }

  /* ───── 事件演出 ───── */
  const recentF = [];
  const floatAt = (pos, text, cls, ms) => {
    const now = performance.now(); while (recentF.length && now - recentF[0].t > 1100) recentF.shift();
    const dy = recentF.filter((f) => f.p.distanceTo(pos) < 0.06).length * 26; recentF.push({ t: now, p: pos.clone() });
    return labels.float(pos, text, { cls: 'ty-f ' + (cls || ''), ms: ms || 1400, rise: 46, dy });
  };
  api.float = (pid, text, cls) => { if (W && W.pawns[pid] && W.pawns[pid].o.visible) floatAt(pawnWorld(pid), text, cls); else if (W) floatAt(seatPos(pid), text, cls); };
  api.emote = (pid, text) => { if (!W) return; const p = W.pawns[pid] && W.pawns[pid].o.visible ? pawnWorld(pid).add(new T.Vector3(0, 0.04, 0)) : seatPos(pid).add(new T.Vector3(0, 0.05, 0)); labels.float(p, text, { cls: 'ty-emo', ms: 1800, rise: 60 }); };
  api.play = async (evs, S, opt) => {
    opt = opt || {};
    if (!W) return;
    api.busy = true;
    try {
      for (const e of evs) {
        if (api.onEvent) { try { api.onEvent(e); } catch (er) { console.warn(er); } }
        if (opt.skip || api.skipAll) continue;
        try { await one(e, S); } catch (er) { console.warn('[tycoon-3d] 演出失敗', e && e.t, er); }
      }
    } finally { api.busy = false; api.sync(S); }
  };
  async function one(e, S) {
    const wk = W.wk;
    switch (e.t) {
      case 'turn': {
        if (W.seats) W.seats.forEach((s) => { s.on = s.pid === e.pid; });
        W.cur = e.pid;
        const q = W.pawns[e.pid];
        if (q && q.o.visible) ringAt(q.tile, colorOf(e.pid)); else ringAt(-1);
        if (auto()) focusPawn(e.pid, sp(850));
        break;
      }
      case 'dice': {
        if (auto()) focusAt(W.tray.getWorldPosition(new T.Vector3()), 0.222, sp(520), 1.02, Math.round(rig.pose().azimuth / (PI / 4)) * (PI / 4));
        const r = await W.roller.roll({ want: e.d, seed: (S.seed + S.log.length * 31 + e.pid * 7) | 0, speed: api.speed > 1.5 ? 1.6 : 1, onContact: (k) => { if (api.onSound) api.onSound('dice', k); } });
        const sum = e.d[0] + e.d[1];
        floatAt(W.tray.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 0.06, 0)), (e.dbl ? '雙骰 ' : '') + sum, 'ty-f-dice', 1300);
        void r;
        await wait(sp(260));
        break;
      }
      case 'move': {
        if (e.w !== wk) break;
        await moveAnim(e);
        break;
      }
      case 'buy': if (e.w === wk) await buyAnim(e); break;
      case 'build': if (e.w === wk) await buildAnim(e); break;
      case 'sell': if (e.w === wk) { const slot = W.tiles[e.i].lot.slot, st = W.bstate[slot]; st.lv = e.lv; drawLot(slot); W.disp.lv[e.i] = e.lv; city(S); } break;
      case 'mortgage': if ((e.w || wk) === wk && e.i != null) { setMort(e.i, e.on); W.morts.instanceMatrix.needsUpdate = true; W.morts.visible = W.disp.mort.some(Boolean); } break;
      case 'rent': await rentAnim(e); break;
      case 'cash': if (e.why !== 'rent' && Math.abs(e.n) >= 1) api.float(e.pid, (e.n > 0 ? '+' : '−') + $n(Math.abs(e.n)).slice(1).replace(/^/, '$'), e.n > 0 ? 'ty-f-plus' : 'ty-f-minus'); break;
      case 'card': await cardAnim({ title: e.title, text: e.text, sub: e.deck === 'fate' ? '命運卡' : '功能卡', icon: e.deck === 'fate' ? 'g-fate' : 'g-card' }); break;
      case 'event': await cardAnim({ title: e.title, text: e.text, sub: { mystery: '神秘事件', tide: '潮汐', biz: '商業事件', xplore: '特殊探索' }[e.kind] || '', icon: { mystery: 'g-mystery', tide: 'g-tide', biz: 'g-biz', xplore: 'g-xplore' }[e.kind] || 'g-star' }); break;
      case 'hidden': await cardAnim({ title: e.title, text: e.text, sub: '隱藏事件', icon: 'g-star', gold: true }); break;
      case 'phase': if (e.w === wk || !e.w) phaseAnim(e, S); break;
      case 'prosperity': case 'public': city(S); sparkle(new T.Vector3(0, W.top + 0.05, 0), W.cfg.accent); break;
      case 'trade': if (e.ok) await tradeAnim(e, S); break;
      case 'broke': { const q = W.pawns[e.pid]; if (q && q.o.visible) { await TT.move(q.o, { scale: 0.01, pos: q.o.position.clone().add(new T.Vector3(0, 0.6, 0)), ms: sp(700) }); q.o.visible = false; } break; }
      case 'over': await finale(e, S); break;
      case 'again': api.float(e.pid, '再擲一次', 'ty-f-dice'); break;
      default: break;
    }
  }
  const colorOf = (pid) => '#' + ownerColor(pid).getHexString();

  async function moveAnim(e) {
    const q = W.pawns[e.pid]; if (!q) return;
    q.o.visible = true;
    const n = W.n, from = q.tile >= 0 ? q.tile : e.from, to = e.to;
    ringAt(-1);
    if (e.kind === 'walk' || e.kind === 'back') {
      const dir = e.kind === 'back' || e.steps < 0 ? -1 : 1, steps = Math.abs(e.steps) || ((to - from) * dir + n) % n, pts = [];
      for (let s = 1, i = from; s <= steps; s++) { i = (i + dir + n) % n; pts.push(slotPos(i, 0, 1)); }
      q.tile = -1; q.base = 0.92; settle(sp(200));
      let th = sideTheta(pawnWorld(e.pid));
      if (auto()) followPawn(e.pid, null, 4.5, sp(500));
      await TT.hop(q.o, pts, { ms: sp(steps > 10 ? 170 : 240), height: 0.55, onStep: () => {
        if (api.onSound) api.onSound('step');
        if (!auto()) return;
        const wp = pawnWorld(e.pid), t2 = sideTheta(wp);
        if (Math.abs(Math.atan2(Math.sin(t2 - th), Math.cos(t2 - th))) > 0.3) { th = t2; followPawn(e.pid, null, 4.5, sp(900)); }
      } });
      stopFollow();
    } else {
      // 搭車／密道／傳送：飛過去
      q.tile = -1; settle(sp(200));
      const p = slotPos(to, 0, 1), mid = q.o.position.clone().lerp(p, 0.5); mid.y += 2.5;
      if (e.kind === 'teleport' || e.kind === 'secret') {
        sparkle(pawnWorld(e.pid), W.cfg.accent);
        await TT.move(q.o, { scale: 0.01, ms: sp(380) });
        q.o.position.copy(p);
        await TT.move(q.o, { scale: 1, ms: sp(420), ease: 'outBack' });
      } else {
        if (auto()) followPawn(e.pid, rB(0.28), 3, sp(500));
        await TT.move(q.o, { pos: mid, ms: sp(650), ease: 'in' });
        await TT.move(q.o, { pos: p, ms: sp(650), ease: 'out' });
        stopFollow();
      }
    }
    q.tile = to; settle(sp(220));
    ringAt(to, colorOf(e.pid));
    if (auto()) { const wp = pawnWorld(e.pid); wp.y = W.top; rig.flyTo(followPose(wp), sp(520)); }
    await wait(sp(120));
  }

  function deedFace(i) {
    const w = W.w, t = w.board[i], d = w.districts[t.d], cfg = W.cfg, LV = TD().LV;
    return TT.face.card({
      key: 'deed:' + W.wk + ':' + i + (window.YWHans && window.YWHans.on ? ':s' : ''), tone: 'ivory',
      draw: (x, Wd, H) => {
        x.fillStyle = d.color; rr(x, 48, 48, Wd - 96, 172, 20); x.fill();
        x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
        fitFont(x, hans(d.name), 30, Wd - 140, '600', cfg.font); x.fillText(hans(d.name), Wd / 2, 98);
        fitFont(x, hans(t.name), 58, Wd - 140, '700', cfg.font); x.fillText(hans(t.name), Wd / 2, 162);
        x.fillStyle = '#1b2230'; x.font = '600 26px ' + cfg.font; x.textAlign = 'left';
        const rows = w.levels.map((nm, L) => [hans(nm), $n(t.base * LV[L])]);
        rows.forEach((r2, k2) => {
          const y = 270 + k2 * 56; x.fillStyle = k2 % 2 ? 'rgba(27,34,48,.04)' : 'rgba(27,34,48,.08)'; x.fillRect(70, y - 26, Wd - 140, 52);
          x.fillStyle = '#1b2230'; x.textAlign = 'left'; x.fillText(r2[0], 90, y); x.textAlign = 'right'; x.fillText(r2[1], Wd - 90, y);
        });
        x.textAlign = 'center'; x.fillStyle = 'rgba(27,34,48,.6)'; x.font = '600 28px ' + cfg.num; x.fillText(hans('地價 ') + $n(t.price), Wd / 2, H - 78);
      }
    });
  }
  function presentPose(dist, cw, ch) {
    const dir = new T.Vector3(); cam.getWorldDirection(dir);
    const p = cam.position.clone().addScaledVector(dir, dist), y = dir.clone().negate(), up = new T.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    const z = up.clone().addScaledVector(y, -up.dot(y)).normalize().negate(), x = new T.Vector3().crossVectors(y, z);
    const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
    const tv = Math.tan(cam.fov * D2R / 2), hv = 2 * dist * tv, wv = hv * cam.aspect;
    const hfree = (stage.height - insets.top - insets.bottom) / Math.max(1, stage.height);
    p.addScaledVector(up, -(insets.top - insets.bottom) / 2 / Math.max(1, stage.height) * hv);
    return { p, q, s: Math.min(0.52 * hv * hfree / ch, 0.6 * wv / cw) };
  }
  async function showCard(card, fromPos, fromQuat, toPid, hold, drop) {
    card.position.copy(fromPos); if (fromQuat) card.quaternion.copy(fromQuat);
    stage.scene.add(card);
    // 卡片放在鏡頭前不遠處（看起來一樣大，但不會插進棋盤或大樓裡）
    const dist = Math.max(0.12, Math.min(0.45, rig.pose().dist * 0.3)), pose = presentPose(dist, card.w, card.h);
    await TT.move(card, { pos: pose.p, quat: pose.q, scale: pose.s, ms: sp(560), ease: 'outCubic' });
    await card.flip(sp(520), { lift: 0 });
    await wait(sp(hold || 900));
    const to = toPid != null ? seatPos(toPid) : W.deck.getWorldPosition(new T.Vector3());
    await TT.move(card, { pos: to, scale: 0.2, ms: sp(480), ease: 'in' });
    stage.remove(card); if (drop) dropFace(drop);
  }
  async function cardAnim(c) {
    const cfg = W.cfg;
    let title = hans(c.title || ''), text = hans(c.text || ''), sub = hans(c.sub || '');
    if (!text && Array.from(title).length > 10) { text = title; title = sub || title; sub = ''; }   // 命運卡：整句是內容，標題用卡別
    const front = TT.face.card({ key: 'ev:' + W.wk + ':' + title + '|' + text + (c.gold ? 'g' : ''), tone: c.gold ? '#2b2210' : cfg.cardTone, accent: c.gold ? '#f0cf7a' : cfg.cardAccent,
      draw: (x, Wd, H) => {
        const ac = c.gold ? '#f0cf7a' : cfg.cardAccent, mw = Wd - 120;
        x.textAlign = 'center'; x.textBaseline = 'middle';
        if (sub && sub !== title) { x.fillStyle = ac; x.font = '600 26px ' + cfg.font; x.fillText(sub.split('').join(' '), Wd / 2, 92); }
        const iy = text ? H * 0.27 : H * 0.36, ir = text ? 96 : 132;
        x.fillStyle = ac; x.globalAlpha = 0.14; x.beginPath(); x.arc(Wd / 2, iy, ir, 0, TAU); x.fill(); x.globalAlpha = 1;
        icon(x, c.icon, Wd / 2, iy, ir, ac, 1.4);
        x.fillStyle = '#f4f1ea';
        let fs = 56, tl;
        for (;;) { x.font = '700 ' + fs + 'px ' + cfg.font; tl = wrapText(x, title, mw, 2); if (fs <= 36 || !/…$/.test(tl[tl.length - 1] || '')) break; fs -= 3; }
        let y = text ? H * 0.5 : H * 0.66;
        tl.forEach((l, k) => x.fillText(l, Wd / 2, y + k * fs * 1.18));
        y += tl.length * fs * 1.18;
        if (text) {
          x.strokeStyle = ac; x.lineWidth = 2; x.beginPath(); x.moveTo(Wd / 2 - 40, y - 6); x.lineTo(Wd / 2 + 40, y - 6); x.stroke();
          x.fillStyle = 'rgba(244,241,234,.84)';
          let bs = 33, bl;
          for (;;) { x.font = '500 ' + bs + 'px ' + cfg.font; bl = wrapText(x, text, mw, bs > 29 ? 4 : 5); if (bs <= 26 || !/…$/.test(bl[bl.length - 1] || '')) break; bs -= 2; }
          bl.forEach((l, k) => x.fillText(l, Wd / 2, y + 40 + k * bs * 1.36));
        }
      } });
    const card = TT.card({ w: 0.05, h: 0.07, front, back: TT.face.back({ tone: cfg.cardTone, accent: cfg.cardAccent, pattern: cfg.cardPattern }) });
    W.deck.count = Math.max(4, W.deck.count - 1);
    await showCard(card, W.deck.topPos(), W.deck.quaternion, null, text.length > 18 ? 1500 : 1100, front);
    W.deck.count = W.deck.count + 1;
  }
  /** 一次性的卡面（事件內容各不相同）：演完就把畫布放掉，iPad 的畫布記憶體有上限 */
  function dropFace(tex) {
    const k = tex && tex.userData && tex.userData.w3dKey; if (!k) return;
    const img = tex.image; W3D.assets.dispose(k);
    if (img && img.getContext) { img.width = 1; img.height = 1; }
  }
  async function buyAnim(e) {
    setOwn(e.i, e.pid); W.bars.instanceMatrix.needsUpdate = true; W.bars.instanceColor.needsUpdate = true; W.bars.visible = true;
    const slot = W.tiles[e.i].lot.slot, st = W.bstate[slot]; st.own = e.pid; st.lv = 0; st.f = 0; drawLot(slot);
    if (auto()) focusAt(lotWorld(e.i), rB(0.2), sp(600), 0.95, null, true);
    const deed = deedFace(e.i), card = TT.card({ w: 0.05, h: 0.07, front: deed, back: TT.face.back({ tone: W.cfg.cardTone, accent: W.cfg.cardAccent, pattern: W.cfg.cardPattern }) });
    const flagP = A.tween(st, { f: 1 }, sp(700), { ease: 'outBack', delay: sp(200), onUpdate: () => drawLot(slot) });
    sparkle(tileWorld(e.i), colorOf(e.pid));
    await showCard(card, tileWorld(e.i), null, e.pid, 900, deed);
    await flagP;
  }
  async function buildAnim(e) {
    const slot = W.tiles[e.i].lot.slot, st = W.bstate[slot], to = e.lv;
    st.own = e.pid;
    if (auto()) focusAt(lotWorld(e.i), rB(0.16), sp(600), 0.85, null, true);
    await wait(sp(250));
    const top = to >= (W.cfg.lv.length - 1);
    if (st.lv >= 0 && W.blds[st.lv] && st.lv !== to) {     // 舊的縮下去
      const s0 = { s: st.s };
      await A.tween(s0, { s: 0.02 }, sp(top ? 420 : 260), { ease: 'in', onUpdate: () => { st.s = s0.s; drawLot(slot); } });
    }
    st.lv = to; st.s = 0.02; st.y = -0.2; W.disp.lv[e.i] = to; drawLot(slot);
    if (api.onSound) api.onSound('build', to);
    sparkle(lotWorld(e.i), colorOf(e.pid), top ? 2 : 1);
    await A.tween(st, { s: 1, y: 0 }, sp(top ? 900 : 620), { ease: 'outBack', onUpdate: () => drawLot(slot) });
    if (top && !W3D.reduced) rig.shake(0.006, 260);
    city();
    await wait(sp(160));
  }
  async function rentAnim(e) {
    if (e.w !== W.wk && e.w) { api.float(e.pid, '−$' + e.n.toLocaleString('en-US'), 'ty-f-minus'); return; }
    const a = W.pawns[e.pid], b = W.pawns[e.to];
    const pa = a && a.o.visible ? a.o.position.clone() : W.BG.worldToLocal(seatPos(e.pid)), pb = b && b.o.visible ? b.o.position.clone() : W.BG.worldToLocal(seatPos(e.to));
    pa.y += 0.6; pb.y += 0.6;
    const N = clamp(Math.round(Math.log2(e.n / 100 + 1) * 2), 3, 12), st = { t: 0 };
    W.coins.count = N;
    api.float(e.pid, '−$' + e.n.toLocaleString('en-US'), 'ty-f-minus');
    if (api.onSound) api.onSound('coin');
    const arc = 2 + pa.distanceTo(pb) * 0.12;
    await A.tween(st, { t: 1 }, sp(900 + N * 40), {
      ease: 'linear', onUpdate: () => {
        for (let c = 0; c < N; c++) {
          const tt = clamp((st.t * (1 + N * 0.06) - c * 0.06), 0, 1), k = A.ease.inOut ? A.ease.inOut(tt) : tt;
          tmpV.lerpVectors(pa, pb, k); tmpV.y += Math.sin(k * PI) * arc;
          tmpM.compose(tmpV, tmpQ.setFromAxisAngle(tmpS.set(1, 0, 0.3).normalize(), tt * 9 + c), tmpS.setScalar(tt <= 0 || tt >= 1 ? 0 : 1));
          W.coins.setMatrixAt(c, tmpM);
        }
        W.coins.instanceMatrix.needsUpdate = true;
      }
    });
    W.coins.count = 0;
    api.float(e.to, '+$' + e.n.toLocaleString('en-US'), 'ty-f-plus');
  }
  async function tradeAnim(e, S) {
    const offer = e.offer || {}, moves = [];
    ((offer.give && offer.give.lands) || []).forEach((L) => moves.push([L, e.to]));
    ((offer.get && offer.get.lands) || []).forEach((L) => moves.push([L, e.from]));
    const cards = [];
    for (const [L, to] of moves.slice(0, 4)) {
      if (L.w !== W.wk) continue;
      const deed = deedFace(L.i), card = TT.card({ w: 0.05, h: 0.07, front: deed, back: TT.face.back({ tone: W.cfg.cardTone, accent: W.cfg.cardAccent }), faceUp: true });
      card.position.copy(tileWorld(L.i)); stage.scene.add(card); cards.push([card, to, L, deed]);
    }
    if (auto()) overview('tilt', sp(700));
    await Promise.all(cards.map(([c], k) => TT.move(c, { pos: new T.Vector3((k - (cards.length - 1) / 2) * 0.07, W.top + 0.12, 0), ms: sp(600), arc: 0.06 })));
    await wait(sp(300));
    await Promise.all(cards.map(([c, to]) => TT.move(c, { pos: seatPos(to), scale: 0.3, ms: sp(650), arc: 0.08 })));
    cards.forEach(([c, to, L, deed]) => { stage.remove(c); dropFace(deed); setOwn(L.i, to); const slot = W.tiles[L.i].lot.slot; W.bstate[slot].own = to; drawLot(slot); });
    W.bars.instanceMatrix.needsUpdate = true; W.bars.instanceColor.needsUpdate = true;
    void S;
  }
  function sparkle(pos, color, k) {
    const h = W3D.fx.halo(color || '#ffffff', 0.05 * (k || 1), 0.9); h.position.copy(pos); stage.scene.add(h);
    const st = { s: 0.04 * (k || 1), o: 0.9 };
    A.tween(st, { s: 0.22 * (k || 1), o: 0 }, sp(700), { ease: 'out', onUpdate: () => { h.scale.setScalar(st.s); h.material.opacity = st.o; } }).then(() => stage.remove(h));
  }
  function phaseAnim(e, S, now) {
    if (!W) return;
    const L = W.cfg.light, ms = now ? 0 : sp(1400);
    const num = (o, k, v) => { if (ms) A.tween(o, { [k]: v }, ms); else o[k] = v; };
    const colr = (c, v) => { if (!c) return; if (ms) A.tween(c, v, ms); else c.set(v); };
    if (e.k === 'part' && W.wk === 'neon') {
      const pt = ((e.part != null ? e.part : (S.ws.neon ? S.ws.neon.part : 0)) % 4 + 4) % 4, k = NEON_SKY[pt];
      W.part = pt; W.night = 0; W.glowBase = k.glow;
      if (W.ground) colr(W.ground.material.color, k.ground);
      colr(stage.scene.background, k.bg); colr(stage.scene.fog && stage.scene.fog.color, k.fog);
      colr(W.key.color, k.key[0]); colr(W.fill.color, k.fill[0]); colr(W.fill.groundColor, k.fill[1]);
      num(W.key, 'intensity', k.key[1]); num(W.fill, 'intensity', k.fill[2]); num(W.lamp, 'intensity', k.lamp);
      city(S); return;
    }
    let night = 0;
    if (e.k === 'midnight') night = 1;
    else if (e.k === 'part') night = [0, 0.45, 1, 0.3][e.part != null ? e.part : (S.ws.neon ? S.ws.neon.part : 0)] || 0;
    else if (e.k === 'glow') night = 0.6;
    else if (e.k === 'tide') night = e.high ? 0.25 : 0;
    W.night = night;
    num(W.key, 'intensity', L.key[1] * (1 - night * 0.6));
    num(W.fill, 'intensity', L.fill[2] * (1 - night * 0.45));
    num(W.lamp, 'intensity', L.lamp[1] * (1 + night * 1.2));
    city(S);
  }
  api.phase = (e, S) => phaseAnim(e, S || {}, true);
  async function finale(e, S) {
    if (W.seats) W.seats.forEach((s) => { s.on = s.pid === e.winner; });
    ringAt(-1);
    await overview('top', sp(1400));
    rig.spin(0.06);
    const q = W.pawns[e.winner]; if (q && q.o.visible) sparkle(pawnWorld(e.winner), colorOf(e.winner), 3);
    W.mats.glow.color.setScalar(1.8);
    void S;
  }

  api.roll = (want) => (W ? W.roller.roll({ want }) : Promise.resolve(null));
  api.stats = () => ({ calls: stage.stats.calls, tris: stage.stats.triangles, fps: stage.stats.fps, ms: stage.stats.ms, geometries: stage.stats.geometries, textures: stage.stats.textures });
  api.overview = overview;
  api.focusPawn = (pid, ms) => focusPawn(pid, ms);
  api.dispose = () => { unload(); labels.dispose(); stage.dispose(); };
  api.internals = () => W;
  if (api._players) setPlayers(api._players);
  return api;
}

/* ───────────── 各世界的佈景（靜態裝飾合併進城市）與動畫 ───────────── */
function scatter(W, parts, list, seed, avoid) {
  const r = U.rng(seed), C = W.C - 0.6, mid = Math.max(3.3, 0.15 / W.u + 0.6);     // 中間留給骰盤
  const free = (x, z, rad) => {
    if (Math.hypot(x, z) < mid + rad) return false;
    for (const L of W.landmarks) if (Math.hypot(x - L.x, z - L.z) < L.r + rad) return false;
    for (const a of avoid || []) if (a(x, z, rad)) return false;
    return true;
  };
  list.forEach(([name, count, s0, s1]) => {
    for (let n = 0, tries = 0; n < count && tries < count * 40; tries++) {
      const x = (r() * 2 - 1) * C, z = (r() * 2 - 1) * C, s = s0 + r() * (s1 - s0);
      if (!free(x, z, 0.4 * s)) continue;
      if (W.K[name]) { const m = new T.Matrix4().compose(new T.Vector3(x, 0, z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), r() * TAU), new T.Vector3(s, s, s)); W.K[name].forEach((p) => parts.push({ g: p.g, mat: p.mat, m })); }
      n++;
    }
  });
}
function loopPath(W, half, rad, y) {
  const pts = [], n = 10;
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sz], c) => {
    const cx = sx * (half - rad), cz = sz * (half - rad), a0 = [0, PI / 2, PI, PI * 1.5][c];
    for (let i = 0; i <= n; i++) { const a = a0 + i / n * PI / 2; pts.push(new T.Vector3(cx + Math.cos(a) * rad, y, cz + Math.sin(a) * rad)); }
  });
  return new T.CatmullRomCurve3(pts, true, 'centripetal');
}
const SCENERY = {
  ocean(W, parts) {
    const L = W.C - 0.95;
    W.loop = loopPath(W, L, 2.2, 0.26);
    const tube = new T.TubeGeometry(W.loop, 160, 0.3, 10, true);
    parts.push({ g: tube, mat: 'clearGlass_aqua' });
    const rail = new T.TubeGeometry(W.loop, 160, 0.035, 5, true); rail.translate(0, -0.2, 0);
    parts.push({ g: rail, mat: 'brass' });
    for (let i = 0; i < 24; i++) { const p = W.loop.getPointAt(i / 24), g = new T.CylinderGeometry(0.06, 0.09, 0.08, 8); g.translate(p.x, 0.02, p.z); parts.push({ g, mat: 'pearl' }); }
    const nearLoop = (x, z, rad) => { const ax = Math.abs(x), az = Math.abs(z); return Math.abs(Math.max(ax, az) - L) < 0.6 + rad; };
    scatter(W, parts, [['CORAL', 12, 0.8, 1.5], ['FAN', 9, 0.7, 1.3], ['KELP', 16, 0.8, 1.6], ['ROCK', 9, 0.6, 1.3], ['CRYSTALS', 9, 0.8, 1.5]], 21, [nearLoop]);
  },
  rose(W, parts) {
    const L = W.C - 1.1;
    W.loop = loopPath(W, L, 2.4, 0.02);
    const road = new T.TubeGeometry(W.loop, 220, 0.46, 4, true); road.scale(1, 0.05, 1);
    parts.push({ g: road, mat: 'blackStone_trim' });
    [-0.5, 0.5].forEach((d) => parts.push({ g: new T.TubeGeometry(offsetLoop(W.loop, d, 0.02), 220, 0.03, 4, true), mat: 'brass' }));
    W.lamps = [];
    const p = new T.Vector3(), tg = new T.Vector3(), inLm = (x, z, pad) => W.landmarks.some((Lm) => Math.hypot(x - Lm.x, z - Lm.z) < Lm.r + (pad || 0));
    for (let i = 0, n = 24; i < n; i++) {                                  // 路外側（d<0）的路燈
      const u = (i + 0.5) / n; W.loop.getPointAt(u, p); W.loop.getTangentAt(u, tg);
      const x = p.x + tg.z * 0.78, z = p.z - tg.x * 0.78, s = 1.1;
      if (putK(W, parts, 'LAMP', x, z, 0, s)) W.lamps.push(new T.Vector3(x, 0.83 * s, z));
    }
    for (let i = 0, n = 64; i < n; i++) {                                  // 路內側（d>0）的樹籬，每八段留一個缺口放長椅
      const u = (i + 0.5) / n; W.loop.getPointAt(u, p); W.loop.getTangentAt(u, tg);
      const x = p.x - tg.z * 0.95, z = p.z + tg.x * 0.95, yaw = Math.atan2(-tg.z, tg.x);
      if (inLm(x, z, -0.4)) continue;
      if (i % 8 === 4) putK(W, parts, 'BENCH', x - tg.z * 0.05, z + tg.x * 0.05, Math.atan2(tg.z, -tg.x), 1.05);
      else putK(W, parts, 'HEDGE', x, z, yaw, 1.15);
    }
    const nearLoop = (x, z, rad) => Math.abs(Math.max(Math.abs(x), Math.abs(z)) - L) < 1.4 + rad;
    scatter(W, parts, [['ROSEBUSH', 30, 0.8, 1.5]], 33, [nearLoop]);
  },
  neon(W, parts) {
    const L = W.C - 1.2;
    W.loop = loopPath(W, L, 2.8, 0.02);
    const road = new T.TubeGeometry(W.loop, 260, 0.62, 4, true); road.scale(1, 0.05, 1);
    parts.push({ g: road, mat: 'concrete_dark' });
    [-0.6, 0.6].forEach((d) => parts.push({ g: new T.TubeGeometry(offsetLoop(W.loop, d, 0.02), 260, 0.035, 4, true), mat: d < 0 ? 'emissive_blue' : 'emissive_pink' }));
    parts.push({ g: new T.TubeGeometry(offsetLoop(W.loop, 0, 0.02), 260, 0.018, 3, true), mat: 'emissive_white' });
    const r = U.rng(45), lim = L - 1.5, step = 2.0, mid = Math.max(3.3, 0.15 / W.u + 0.9), low = W3D.Q.tier === 'low';
    for (let gx = -Math.floor(lim / step) * step; gx <= lim; gx += step) for (let gz = -Math.floor(lim / step) * step; gz <= lim; gz += step) {
      const x = gx + 1.0 + (r() - 0.5) * 0.25, z = gz + 1.0 + (r() - 0.5) * 0.25, k = r();
      if (Math.max(Math.abs(x), Math.abs(z)) > lim || Math.hypot(x, z) < mid + 0.9) continue;
      if (W.landmarks.some((Lm) => Math.hypot(x - Lm.x, z - Lm.z) < Lm.r + 0.5)) continue;
      if (k < 0.16 || (low && k < 0.5)) continue;                                                  // 小廣場
      if (k < 0.28) { putK(W, parts, 'TREE', x, z, r() * TAU, 1.0 + r() * 0.4); continue; }
      const core = 1 - Math.min(1, Math.hypot(x, z) / (lim * 1.1));                                // 越靠中央越高
      putK(W, parts, 'TOWER_S', x, z, r() < 0.5 ? 0 : PI / 2, 0.8 + r() * 0.45 + core * 0.9);
    }
    const p = new T.Vector3(), tg = new T.Vector3();
    for (let i = 0, n = 56; i < n; i++) {
      const u = (i + 0.5) / n; W.loop.getPointAt(u, p); W.loop.getTangentAt(u, tg);
      const x = p.x - tg.z * 1.0, z = p.z + tg.x * 1.0;
      if (W.landmarks.some((Lm) => Math.hypot(x - Lm.x, z - Lm.z) < Lm.r)) continue;
      if (i % 7 === 3) putK(W, parts, 'SIGN', x, z, Math.atan2(-tg.z, tg.x), 1.1); else if (i % 2) putK(W, parts, 'TREE', x, z, i, 0.9);
    }
  }
};
function putK(W, parts, name, x, z, yaw, s) {
  const src = W.K[name]; if (!src) return false;
  const m = new T.Matrix4().compose(new T.Vector3(x, 0, z), new T.Quaternion().setFromAxisAngle(UPV, yaw || 0), new T.Vector3(s, s, s));
  src.forEach((p) => parts.push({ g: p.g, mat: p.mat, m }));
  return true;
}
/** 環路往外（正）或往內（負）平移 d 的平行線 */
function offsetLoop(loop, d, y) {
  const pts = [], p = new T.Vector3(), tg = new T.Vector3();
  for (let i = 0; i < 160; i++) { loop.getPointAt(i / 160, p); loop.getTangentAt(i / 160, tg); pts.push(new T.Vector3(p.x - tg.z * d, y, p.z + tg.x * d)); }
  return new T.CatmullRomCurve3(pts, true, 'centripetal');
}
function glowSprite() {
  return W3D.assets.canvasTex('ty-glow', 64, 64, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,.75)'); g.addColorStop(0.5, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  }, { repeat: false });
}
const ANIM = {
  ocean(W) {
    const S = W.BG, out = [];
    if (W.K.TRAIN) { const tr = instSet(bake(W.K.TRAIN), W.mats, 3, S); out.push(tr); W.train = tr; }
    if (W.K.JELLY) W.jelly = instSet(bake(W.K.JELLY), W.mats, 7, S);
    if (W.K.FISH) W.fish = instSet(bake(W.K.FISH), W.mats, 18, S);
    const caus = W3D.fx.caustics((W.h - 1.9) * 2, { color: '#a6ecff', scale: 6, speed: 0.4, intensity: 0.007, radial: false, chroma: 0.006 }); caus.position.y = 0.05; S.add(caus);
    const shafts = [[-0.25, -0.2], [0.3, 0.1]].map(([x, z]) => { const s = W3D.fx.lightShaft({ length: W.S * 0.9, radius: W.S * 0.16, top: W.S * 0.05, color: '#bdf0ff', intensity: 0.07 }); s.position.set(x * W.S, W.S * 0.85, z * W.S); s.rotation.z = x * 0.6; S.add(s); return s; });
    const dust = W3D.fx.dust(140, [W.S, W.S * 0.3, W.S], { color: '#d8f6ff', size: 0.0035, opacity: 0.5, speed: 0.5 }); dust.position.y = W.S * 0.17; S.add(dust);
    void shafts;
    const m = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), s = new T.Vector3(), r = U.rng(5);
    const J = Array.from({ length: 7 }, () => ({ x: (r() * 2 - 1) * W.C * 0.85, z: (r() * 2 - 1) * W.C * 0.85, y: 2.8 + r() * 2.2, p: r() * TAU, s: 0.8 + r() * 0.7 }));
    const F = Array.from({ length: 18 }, (x, i) => ({ g: i % 3, a: r() * TAU, rad: W.C * (0.55 + (i % 3) * 0.12), y: 1.6 + (i % 3) * 0.7 + r() * 0.4, o: (r() - 0.5) * 0.5, sp: 0.18 + r() * 0.06 }));
    let tpos = 0;
    return (dt, t) => {
      const dev = W.dev || 0;
      const WH = new T.Color('#ffffff');
      if (W.train) {
        tpos = (tpos + dt * (0.018 + dev * 0.02)) % 1;
        W.train.begin();
        for (let c = 0; c < 3; c++) {
          const u = (tpos - c * 0.0125 + 1) % 1, p = W.loop.getPointAt(u), tg = W.loop.getTangentAt(u);
          q.setFromAxisAngle(UPV, Math.atan2(-tg.z, tg.x)); m.compose(v.set(p.x, 0.07, p.z), q, s.set(0.9, 0.9, 0.9)); W.train.push(m, WH);
        }
        W.train.end();
      }
      if (W.jelly) { W.jelly.begin(); J.forEach((j) => { const k = 1 + Math.sin(t * 2.2 + j.p) * 0.08; q.setFromAxisAngle(UPV, t * 0.2 + j.p); m.compose(v.set(j.x + Math.sin(t * 0.13 + j.p) * 0.8, j.y + Math.sin(t * 0.7 + j.p) * 0.35, j.z + Math.cos(t * 0.11 + j.p) * 0.8), q, s.set(j.s * k, j.s / k, j.s * k)); W.jelly.push(m, WH); }); W.jelly.end(); }
      if (W.fish) { const nf = Math.round(8 + dev * 10); W.fish.begin(); F.forEach((f, i) => { if (i >= nf) return; const a = f.a + t * f.sp * (f.g % 2 ? -1 : 1), dir = f.g % 2 ? -1 : 1; v.set(Math.cos(a) * (f.rad + f.o), f.y + Math.sin(t + i) * 0.12, Math.sin(a) * (f.rad + f.o)); q.setFromAxisAngle(UPV, -a - dir * PI / 2 + PI); m.compose(v, q, s.set(1.3, 1.3, 1.3)); W.fish.push(m, WH); }); W.fish.end(); }
    };
  },
  rose(W) {
    const S = W.BG, WH = new T.Color('#ffffff');
    if (W.K.CARRIAGE && W.loop) W.carr = instSet(bake(W.K.CARRIAGE), W.mats, 3, S);
    const flies = W3D.fx.dust(80, [W.S * 0.78, W.S * 0.2, W.S * 0.78], { color: '#ffcf8a', size: 0.005, opacity: 0.65, speed: 0.3 }); flies.position.y = W.S * 0.1; S.add(flies);
    let halo = null;
    if (W.lamps && W.lamps.length) {
      const n = W.lamps.length, pos = new Float32Array(n * 3), g = new T.BufferGeometry();
      W.lamps.forEach((p, i) => { pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; });
      g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3), 3));
      halo = new T.Points(g, new T.PointsMaterial({ size: W.u * 2.4, map: glowSprite(), vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      halo.renderOrder = 3; halo.frustumCulled = false; S.add(halo);
    }
    const base = new T.Color('#ffb25c'), m = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), s = new T.Vector3(1, 1, 1), p = new T.Vector3(), tg = new T.Vector3();
    const CA = [{ u: 0.08, sp: 0.0105 }, { u: 0.52, sp: 0.009 }, { u: 0.79, sp: 0.0098 }];
    return (dt, t) => {
      const dev = W.dev || 0, night = W.night || 0;
      if (W.carr) {
        W.carr.begin();
        CA.forEach((c, i) => {
          if (i > 1 + (dev > 0.35 ? 1 : 0)) return;
          c.u = (c.u + dt * c.sp) % 1; W.loop.getPointAt(c.u, p); W.loop.getTangentAt(c.u, tg);
          v.set(p.x - tg.z * 0.2, 0.02 + Math.abs(Math.sin(t * 8 + i * 2)) * 0.008, p.z + tg.x * 0.2);
          q.setFromAxisAngle(UPV, Math.atan2(-tg.z, tg.x)); m.compose(v, q, s); W.carr.push(m, WH);
        });
        W.carr.end();
      }
      if (halo) {
        const c = halo.geometry.attributes.color, k = 0.5 + night * 0.4;
        for (let i = 0; i < c.count; i++) { const f = k * (0.84 + 0.1 * Math.sin(t * 6.3 + i * 1.7) + 0.06 * Math.sin(t * 13.1 + i * 2.9)); c.setXYZ(i, base.r * f, base.g * f, base.b * f); }
        c.needsUpdate = true;
      }
    };
  },
  neon(W) {
    if (!W.K.CAR || !W.loop) return null;
    const S = W.BG, N = 16, cars = instSet(bake(W.K.CAR), W.mats, N, S), r = U.rng(9);
    const PALC = ['#f2f4f8', '#e8404f', '#f3c14b', '#46c8e8', '#9b7bff', '#2c3446', '#ff7ab8', '#4fd1a6'].map((c) => new T.Color(c));
    const C = Array.from({ length: N }, (x, i) => ({ u: (i / N + r() * 0.03) % 1, lane: i % 2 ? 1 : -1, sp: 0.006 + r() * 0.004, c: PALC[i % PALC.length] }));
    const m = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), s = new T.Vector3(1.15, 1.15, 1.15), p = new T.Vector3(), tg = new T.Vector3();
    return (dt) => {
      const dev = W.dev || 0, n = Math.round(8 + dev * 8);
      cars.begin();
      C.forEach((c, i) => {
        if (i >= n) return;
        c.u = (c.u + dt * c.sp * c.lane * (0.9 + dev * 0.5) + 1) % 1;
        W.loop.getPointAt(c.u, p); W.loop.getTangentAt(c.u, tg);
        v.set(p.x - tg.z * 0.28 * c.lane, 0.025, p.z + tg.x * 0.28 * c.lane);
        q.setFromAxisAngle(UPV, Math.atan2(-tg.z * c.lane, tg.x * c.lane)); m.compose(v, q, s); cars.push(m, c.c);
      });
      cars.end();
    };
  }
};
/* 新霓市的一天：白天、黃昏、夜晚、清晨（背景、霧、主光、補光、頂燈、霓虹亮度） */
const NEON_SKY = [
  { bg: '#93abc9', fog: '#a3b8d2', key: ['#fff3e2', 2.0], fill: ['#dbe8ff', '#4a5260', 1.0], lamp: 1.5, glow: 0.72, ground: '#ffffff' },
  { bg: '#3a2a47', fog: '#4a3454', key: ['#ffb07e', 1.15], fill: ['#d0a8d8', '#1c1420', 0.62], lamp: 7, glow: 1.15, ground: '#9a8c98' },
  { bg: '#070a14', fog: '#0a0f1e', key: ['#b9c6ff', 0.55], fill: ['#7f9ff0', '#0b0f1c', 0.36], lamp: 2.2, glow: 1.7, ground: '#5a6070' },
  { bg: '#2e3a57', fog: '#3a4766', key: ['#ffd9b8', 1.05], fill: ['#b9c8ef', '#151a26', 0.6], lamp: 5, glow: 1.0, ground: '#a9b0c0' }
];

const Tycoon3D = { create, WORLD, tileXf, version: '1.0.0' };
if (typeof window !== 'undefined') window.Tycoon3D = Tycoon3D;
export default Tycoon3D;
export { create };
