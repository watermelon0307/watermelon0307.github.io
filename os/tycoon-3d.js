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

/* ───────────── 模型：自己讀 GLB（quantize.py 合併過的格式），依材質拆成零件 ─────────────
   每個模型（node 名 SM_*）只有一個 primitive：int16 位置、int8 法線、_X（遮蔽／組裝順序／擺動／細節／亂數）、_M（材質編號）。
   不經過 GLTFLoader：少建一大堆物件，解析快很多；拆出來的零件直接是不帶索引的幾何（bake 本來就要攤平）。 */
const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function readGLB(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('不是 GLB');
  let off = 12, js = null, bin = 0;
  while (off + 8 <= buf.byteLength) {
    const len = dv.getUint32(off, true), tp = dv.getUint32(off + 4, true);
    if (tp === 0x4E4F534A) js = JSON.parse(new TextDecoder().decode(u8.subarray(off + 8, off + 8 + len)));
    else if (tp === 0x004E4942) bin = off + 8;
    off += 8 + len;
  }
  const acc = (i) => {                                                    // int16×3 不一定四位元組對齊：切一份出來
    const a = js.accessors[i], v = js.bufferViews[a.bufferView], C = CT[a.componentType], n = a.count * NCOMP[a.type], o = bin + (v.byteOffset || 0) + (a.byteOffset || 0);
    return new C(buf.slice(o, o + n * C.BYTES_PER_ELEMENT));
  };
  const out = {}, k1 = 1 / 32767;
  (js.nodes || []).forEach((nd) => {
    if (nd.mesh == null || !/^SM_/.test(nd.name || '')) return;
    const ex = nd.extras || {}, q = ex.wq, mats = ex.mats || [], pr = js.meshes[nd.mesh].primitives[0], at = pr.attributes;
    if (!q || q.length !== 6 || at._M == null) return;
    const P = acc(at.POSITION), N = acc(at.NORMAL), X = at._X != null ? acc(at._X) : null, M = acc(at._M), I = acc(pr.indices), nT = I.length / 3;
    const per = mats.map(() => 0);
    for (let t = 0; t < nT; t++) per[M[I[t * 3]]]++;
    const parts = mats.map((mat, k) => ({ mat, n: 0, p: new Float32Array(per[k] * 9), nr: new Float32Array(per[k] * 9), x: new Uint8Array(per[k] * 12) }));
    for (let t = 0; t < nT; t++) {
      const pt = parts[M[I[t * 3]]];
      for (let c = 0; c < 3; c++) {
        const v = I[t * 3 + c], a = v * 3, o3 = pt.n * 3, o4 = pt.n * 4;
        pt.p[o3] = q[0] + P[a] * k1 * q[3]; pt.p[o3 + 1] = q[1] + P[a + 1] * k1 * q[4]; pt.p[o3 + 2] = q[2] + P[a + 2] * k1 * q[5];
        const nx = N[a], ny = N[a + 1], nz = N[a + 2], l = 1 / (Math.hypot(nx, ny, nz) || 1);
        pt.nr[o3] = nx * l; pt.nr[o3 + 1] = ny * l; pt.nr[o3 + 2] = nz * l;
        if (X) { const b = v * 4; pt.x[o4] = X[b]; pt.x[o4 + 1] = X[b + 1]; pt.x[o4 + 2] = X[b + 2]; pt.x[o4 + 3] = X[b + 3]; } else { pt.x[o4] = 255; pt.x[o4 + 1] = 85; }
        pt.n++;
      }
    }
    out[nd.name.replace(/^SM_/, '').replace(/\.\d+$/, '')] = parts.filter((pt) => pt.n).map((pt) => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pt.p, 3)); g.setAttribute('normal', new T.BufferAttribute(pt.nr, 3)); g.setAttribute('_x', new T.BufferAttribute(pt.x, 4, true));
      return { g, mat: pt.mat };
    });
  });
  return out;
}
const KITS = new Map();
/** 載入一個 GLB，回傳 { 物件名: [{ g, mat }] }（每個物件在自己的座標裡，原點在地面中心、正面朝 +Z） */
function kit(name) {
  if (!KITS.has(name)) {
    KITS.set(name, fetch(MODEL(name)).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }).then(readGLB)
      .catch((e) => { KITS.delete(name); console.warn('[tycoon-3d] 模型載入失敗', name, e && e.message); return {}; }));
  }
  return KITS.get(name);
}

/* ───────────── 材質：一個「萬用」不透明材質（每個頂點自己帶顏色、粗糙度、金屬度、發光種類）＋一個便宜的玻璃 ───────────── */
const PAL = {
  pearl: '#f1ede5', pearl_rose: '#f2d6da', pearl_aqua: '#cfeeed', pearl_fish: '#e3ecf4', pearl_white: '#f7f4ee', pearl_gold: '#efe0b8',
  ceramic: '#f2eee6', ceramic_coral: '#ee8775', ceramic_fan: '#e39dbf', ceramic_rose: '#c55870', ceramic_black: '#1f1b20', ceramic_ivory: '#efe6d2', ceramic_wine: '#7c2236', ceramic_slate: '#4a4f5c', ceramic_teal: '#2e7f86',
  lacquer: '#d94f4f', lacquer_navy: '#1a3452', lacquer_coral: '#f07a68', lacquer_lilac: '#b6a5ea', lacquer_mint: '#96dbc3', lacquer_gold: '#dcb45e', lacquer_black: '#18161a', lacquer_wine: '#6d1a2e', lacquer_rose: '#a8324e', lacquer_cream: '#efe3c8', lacquer_slate: '#3b4252', lacquer_white: '#eef0f3', lacquer_teal: '#1f6f78', lacquer_red: '#c0283a', lacquer_blue: '#2f5fd0', lacquer_violet: '#6c4fc9', lacquer_glass: '#4d6385',
  plaster: '#e6e0d4', plaster_sand: '#e4d6b8', plaster_rose: '#e9cfcf', plaster_dark: '#3a3438', concrete: '#9a9a96', concrete_sea: '#86a0aa', concrete_dark: '#2a2d35', concrete_light: '#c9ccd2',
  oak: '#b2845a', walnut: '#6a4430', darkWood: '#3a2418', plastic: '#d94f4f', plastic_kelp: '#3a9367', plastic_leaf: '#2f6b45', plastic_black: '#16171b', wax: '#f4ead8',
  blackStone: '#1c1b20', blackStone_reef: '#2a333a', blackStone_trim: '#232026', velvet: '#6b0f27', velvet_red: '#7a1028', velvet_black: '#1a1216', marble: '#ebe7e1', marble_black: '#232126',
  brass: '#c9a35a', gold: '#e1b65a', chrome: '#e5eaef', chrome_sub: '#b7c4cc', silver: '#dde2e7', copper: '#c77b55', iron: '#383d43', iron_dark: '#24272c', brushedMetal: '#c7ccd2', steel: '#a9b0b8',
  opticalGlass: '#e8f5ff', opticalGlass_aqua: '#a3e5ea', clearGlass: '#edf6fb', clearGlass_aqua: '#b0e7eb', clearGlass_blue: '#9cc7f0', acrylic: '#dee8f4', acrylic_aqua: '#76d4db', acrylic_lilac: '#bdaef0', acrylic_pink: '#f2a7cc', acrylic_blue: '#8db7ff', frostedGlass: '#e6edf3', glass_dark: '#1c2533',
  emissive: '#ffd79c', emissive_owner: '#ffffff', emissive_jelly: '#b3a0ff', emissive_cyan: '#7ce6ef', emissive_window: '#ffd497', emissive_warm: '#ffbb75', emissive_sign: '#ff9cc5', emissive_candle: '#ffc070', emissive_pink: '#ff6fb5', emissive_blue: '#5fb6ff', emissive_violet: '#a77bff', emissive_white: '#f2f6ff', emissive_red: '#ff5a6a', emissive_lime: '#b9ff7a',
  emissive_grid: '#ffe0a8', emissive_gridblue: '#a8cdff', emissive_trafficR: '#ff3a3a', emissive_trafficY: '#ffb52e', emissive_trafficG: '#3dff9a',
  hologram: '#7fdfff'
};
// 粗糙度（不是金屬的）：天鵝絨最粗、漆與陶瓷亮、大理石最亮；金屬另外一張表
const ROUGH = { pearl: 0.26, ceramic: 0.2, lacquer: 0.18, plaster: 0.86, concrete: 0.82, oak: 0.58, walnut: 0.46, darkWood: 0.5, plastic: 0.42, blackStone: 0.24, velvet: 0.97, marble: 0.12, wax: 0.6 };
const MROUGH = { iron: 0.55, chrome: 0.08, silver: 0.16, steel: 0.3, brushedMetal: 0.36, gold: 0.2, brass: 0.28, copper: 0.34 };
const GLASS = /^(opticalGlass|clearGlass|frostedGlass|acrylic|glass|crystal|hologram)$/, METAL = /^(brass|gold|chrome|silver|copper|iron|brushedMetal|steel)$/, GLOW = /^(emissive|neon|glow)$/;
/* 發光種類：0 不發光、1 常亮、2 窗（入夜一扇一扇亮）、3 霓虹（會閃）、4 擁有者顏色、5／6／9 紅綠燈的紅／綠／黃、7 燭光、8 玻璃帷幕（著色器畫窗格） */
function glowCode(v) {
  if (v === 'window' || v === 'warm') return 2;
  if (v === 'grid' || v === 'gridblue') return 8;
  if (v === 'candle') return 7;
  if (v === 'owner') return 4;
  if (v === 'trafficR') return 5; if (v === 'trafficG') return 6; if (v === 'trafficY') return 9;
  if (/^(pink|blue|cyan|violet|sign|lime|red)$/.test(v)) return 3;
  return 1;
}
function matInfo(name) {
  const n = String(name || 'plaster').replace(/\.\d+$/, ''), key = n.split('_')[0], v = n.slice(key.length + 1);
  const dark = n === 'glass_dark' || n === 'lacquer_glass';                // 深色玻璃（車窗、帷幕大樓的牆）：不透明、很亮、有一點金屬感
  const cls = !dark && GLASS.test(key) ? 'glass' : 'opaque', metalK = METAL.test(key);
  const rough = metalK ? (MROUGH[key] == null ? 0.3 : MROUGH[key]) : dark ? 0.07 : (ROUGH[key] == null ? 0.45 : ROUGH[key]);
  return { cls, color: v === 'owner' ? '#ffffff' : PAL[n] || PAL[key] || '#c8c8c8', rough, metal: metalK ? 1 : dark ? 0.45 : 0, owner: v === 'owner' ? 1 : 0, glow: GLOW.test(key) ? glowCode(v) : 0 };
}
// 頂點：顏色（含烘好的遮蔽）×擁有者顏色（只染 _owner）、海草與旗子的擺動（著色器裡算，不必每幀改物件）
const UV_HEAD = 'attribute vec4 aK;\nattribute vec4 aW;\nvarying vec4 vK;\nvarying vec4 vW;\nuniform float uTime;\nuniform float uSway;\nuniform float uFlag;';
const CV = '#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR )\n\tvColor = vec4( 1.0 );\n#endif\n#ifdef USE_COLOR\n\tvColor.rgb *= color;\n#endif\n#ifdef USE_INSTANCING_COLOR\n\tvColor.rgb *= mix( vec3( 1.0 ), instanceColor.rgb, aK.x );\n#endif\n\tvK = aK; vW = aW;';
const WAVE = `#include <begin_vertex>
float gcw = floor( aK.w * 10.2 + 0.5 );
if ( abs( gcw - 8.0 ) > 0.5 && aW.x > 0.002 ) {
  float ph = aW.z * 6.2832;
  #ifdef USE_INSTANCING
    ph += instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 1.3;
  #else
    ph += position.x * 0.9 + position.z * 0.7;
  #endif
  if ( aW.y < 0.6 ) {
    float a = aW.x * aW.x * uSway;
    transformed.x += sin( uTime * 1.4 + ph ) * a;
    transformed.z += sin( uTime * 1.1 + ph * 1.7 + 1.3 ) * a * 0.7;
  } else {
    float a = aW.x * uFlag;
    transformed.z += sin( uTime * 7.0 - aW.x * 5.0 + ph ) * a;
    transformed.y += sin( uTime * 5.3 - aW.x * 4.0 + ph ) * a * 0.3;
  }
}`;
const UF_HEAD = 'varying vec4 vK;\nvarying vec4 vW;\nuniform float uTime;\nuniform float uGlow;\nuniform float uLit;\nuniform float uTraffic;\nuniform vec3 uRim;\nfloat tyH1( float n ) { return fract( sin( n * 127.1 ) * 43758.5453 ); }\nfloat tyH2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }';
const GLOWF = `#include <emissivemap_fragment>
float gc = floor( vK.w * 10.2 + 0.5 );
if ( gc > 0.5 ) {
  vec3 ec = vColor.rgb; float e = 1.0, rid = vW.z;
  if ( gc == 2.0 ) {
    float on = smoothstep( rid - 0.06, rid + 0.06, uLit ) * step( rid, 0.95 );
    e = on * ( 0.8 + 0.25 * tyH1( rid * 31.0 ) );
    // 白天（uLit 低）沒開的窗是反光的藍灰玻璃，晚上才是深色
    vec3 off = mix( vec3( 0.2, 0.26, 0.34 ), vec3( 0.045, 0.06, 0.085 ), smoothstep( 0.12, 0.62, uLit ) );
    diffuseColor.rgb = mix( off, diffuseColor.rgb * 0.12, on );
    roughnessFactor = mix( 0.1, 0.6, on ); metalnessFactor = mix( 0.65, 0.0, on );
  } else if ( gc == 8.0 ) {
    vec2 g = vec2( vW.x / 0.07, vW.y / 0.085 ), cell = floor( g ), f = fract( g );
    float gl = step( 0.12, f.x ) * step( f.x, 0.88 ) * step( 0.16, f.y ) * step( f.y, 0.86 );
    float r = tyH2( cell + rid * 17.0 ), tn = tyH2( cell * 1.7 + 3.1 );
    float on = smoothstep( r - 0.05, r + 0.05, uLit * 0.93 ) * gl;
    ec = mix( ec, vec3( 0.78, 0.88, 1.0 ), step( 0.72, tn ) * 0.65 );
    float tv = step( 0.975, tn ) * ( 0.55 + 0.45 * sin( uTime * 9.0 + r * 30.0 ) );
    e = on * ( 0.7 + 0.4 * tyH2( cell + 7.7 ) ) + tv * gl * 0.6;
    float dk = smoothstep( 0.12, 0.62, uLit );                              // 0＝白天：亮一點的藍灰帷幕；1＝夜晚：深色玻璃
    diffuseColor.rgb = mix( mix( vec3( 0.46, 0.5, 0.57 ), vec3( 0.2, 0.22, 0.26 ), dk ), mix( vec3( 0.3, 0.4, 0.54 ), vec3( 0.05, 0.07, 0.11 ), dk ), gl ) * ( 1.0 - on * 0.85 );
    roughnessFactor = mix( 0.42, 0.06, gl ); metalnessFactor = mix( 0.75, 0.55, gl );
  } else if ( gc == 3.0 ) {
    float drop = step( 0.84, rid ) * step( 0.9, tyH1( floor( uTime * 7.0 ) + rid * 91.0 ) );
    e = ( 0.88 + 0.12 * sin( uTime * 11.0 + rid * 40.0 ) ) * ( 1.0 - drop * 0.85 );
    diffuseColor.rgb *= 0.25;
  } else if ( gc == 7.0 ) {
    e = 0.86 + 0.09 * sin( uTime * 9.0 + rid * 30.0 ) + 0.05 * sin( uTime * 23.0 + rid * 11.0 );
    diffuseColor.rgb *= 0.3;
  } else if ( gc == 5.0 || gc == 6.0 || gc == 9.0 ) {
    float ph = fract( uTraffic + vW.w * 0.5 );
    float on = gc == 6.0 ? step( ph, 0.42 ) : gc == 9.0 ? step( 0.42, ph ) * step( ph, 0.5 ) : step( 0.5, ph );
    e = mix( 0.05, 1.5, on ); diffuseColor.rgb *= 0.2;
  } else diffuseColor.rgb *= 0.25;
  totalEmissiveRadiance += ec * e * uGlow;
}
totalEmissiveRadiance += uRim * pow( 1.0 - clamp( abs( dot( normal, normalize( vViewPosition ) ) ), 0.0, 1.0 ), 3.0 );`;
function uber(m, U, key) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + UV_HEAD).replace('#include <color_vertex>', CV).replace('#include <begin_vertex>', WAVE);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + UF_HEAD)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * vK.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * vK.z;')
      .replace('#include <emissivemap_fragment>', GLOWF);
  };
  m.customProgramCacheKey = () => 'tyU' + (key || '');
  return m;
}
/* 玻璃：不用 transmission（iPad 會卡），用菲涅耳——正面幾乎透明、邊緣反光、帶一點自己的顏色 */
function glassMat(U) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.04, metalness: 0.0, transparent: true, depthWrite: false, envMapIntensity: 1.7 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + UV_HEAD).replace('#include <color_vertex>', CV).replace('#include <begin_vertex>', WAVE);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vK;\nvarying vec4 vW;\nuniform float uGlow;')
      .replace('#include <opaque_fragment>', 'float tyF = pow( 1.0 - clamp( abs( dot( normal, normalize( vViewPosition ) ) ), 0.0, 1.0 ), 2.6 );\noutgoingLight += vColor.rgb * ( 0.06 + 0.1 * uGlow ) + tyF * 0.22;\ngl_FragColor = vec4( outgoingLight, clamp( 0.14 + tyF * 0.7, 0.0, 0.88 ) );');
  };
  m.customProgramCacheKey = () => 'tyG';
  m.renderOrder = 1;
  return m;
}
function classMats() {
  const U = { uTime: { value: 0 }, uGlow: { value: 1 }, uLit: { value: 0.8 }, uTraffic: { value: 0 }, uSway: { value: W3D.reduced ? 0 : 0.05 }, uFlag: { value: W3D.reduced ? 0 : 0.035 }, uRim: { value: new T.Color(0, 0, 0) } };
  const opaque = uber(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1.05 }), U);
  const glass = glassMat(U);
  // 預覽用的半透明「鬼影」建築（買地、加蓋前先看看會長怎樣）
  const ghost = uber(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, transparent: true, opacity: 0.42, depthWrite: false, emissive: new T.Color('#ffffff'), emissiveIntensity: 0.12 }), U, 'g');
  return { opaque, glass, ghost, U };
}
/** parts：[{ g, mat, m?:Matrix4, color?, owner?, rough? }] → { opaque, glass } 各一個合併好的幾何。
    opt.detail＝連細節一起（預設只有高畫質才要）；opt.stage＝只要某一段組裝順序（0 地基、1 牆、2 屋頂、3 招牌） */
const _n3 = new T.Matrix3(), _v3 = new T.Vector3(), _c3 = new T.Color();
function bake(parts, opt) {
  opt = opt || {};
  const detail = opt.detail != null ? opt.detail : W3D.Q.tier === 'high', by = { opaque: [], glass: [] };
  parts.forEach((p) => {
    if (!p || !p.g) return;
    const info = matInfo(p.mat);
    let s = p.g;
    if (s.index) s = s.toNonIndexed();
    const P = s.attributes.position, Nn = s.attributes.normal, X = s.attributes._x, nv = P.count;
    // 要留哪些三角形（細節、組裝順序）
    let keep = null;
    if (X && (!detail || opt.stage != null)) {
      keep = new Uint8Array(nv / 3); const xa = X.array;
      for (let t = 0; t < nv / 3; t++) {
        const b = t * 12, det = (xa[b + 3] & 32) !== 0, stg = Math.round(xa[b + 1] / 85);
        keep[t] = (!det || detail) && (opt.stage == null || stg === opt.stage) ? 1 : 0;
      }
    }
    let n = nv; if (keep) { n = 0; for (let t = 0; t < keep.length; t++) n += keep[t] * 3; }
    if (!n) { if (s !== p.g) s.dispose(); return; }
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Uint8Array(n * 3), aK = new Uint8Array(n * 4), aW = new Float32Array(n * 4);
    if (p.m) _n3.getNormalMatrix(p.m);
    _c3.set(p.color || info.color);
    const cr = _c3.r * 255, cg = _c3.g * 255, cb = _c3.b * 255, own = (p.owner == null ? info.owner : p.owner) * 255, rgh = (p.rough == null ? info.rough : p.rough) * 255, met = (p.metal == null ? info.metal : p.metal) * 255, gl = info.glow * 25;
    const grid = info.glow === 8, traffic = info.glow === 5 || info.glow === 6 || info.glow === 9;
    let o = 0;
    for (let i = 0; i < nv; i++) {
      if (keep && !keep[(i / 3) | 0]) continue;
      const px = P.getX(i), py = P.getY(i), pz = P.getZ(i);
      let nx = Nn ? Nn.getX(i) : 0, ny = Nn ? Nn.getY(i) : 1, nz = Nn ? Nn.getZ(i) : 0;
      const o3 = o * 3, o4 = o * 4;
      // 帷幕牆的窗格座標：用模型自己的座標（水平＝沿著這面牆、垂直＝高度），整座城的窗一樣大
      if (grid) { const l = Math.hypot(nx, nz) || 1; aW[o4] = (px * -nz + pz * nx) / l; aW[o4 + 1] = py; }
      if (p.m) { _v3.set(px, py, pz).applyMatrix4(p.m); pos[o3] = _v3.x; pos[o3 + 1] = _v3.y; pos[o3 + 2] = _v3.z; _v3.set(nx, ny, nz).applyMatrix3(_n3).normalize(); nx = _v3.x; ny = _v3.y; nz = _v3.z; }
      else { pos[o3] = px; pos[o3 + 1] = py; pos[o3 + 2] = pz; }
      nor[o3] = nx; nor[o3 + 1] = ny; nor[o3 + 2] = nz;
      let ao = 1, wv = 0, wt = 0, rid = 0;
      if (X) { const xa = X.array, b = i * 4; ao = xa[b] / 255; wv = xa[b + 2] / 255; const w = xa[b + 3]; wt = w >> 6; rid = (w & 31) / 31; }
      if (info.glow) ao = 1; else ao = 0.35 + 0.65 * ao;                    // 遮蔽乘進顏色（發光的零件不乘）
      col[o3] = cr * ao; col[o3 + 1] = cg * ao; col[o3 + 2] = cb * ao;
      aK[o4] = own; aK[o4 + 1] = rgh; aK[o4 + 2] = met; aK[o4 + 3] = gl;
      if (!grid) { aW[o4] = wv; aW[o4 + 1] = wt === 2 ? 1 : 0; }
      aW[o4 + 2] = rid; aW[o4 + 3] = traffic ? (Math.abs(nx) > Math.abs(nz) ? 1 : 0) : 0;
      o++;
    }
    if (s !== p.g) s.dispose();
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3));
    g.setAttribute('color', new T.BufferAttribute(col, 3, true)); g.setAttribute('aK', new T.BufferAttribute(aK, 4, true)); g.setAttribute('aW', new T.BufferAttribute(aW, 4));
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
const CLS = ['opaque', 'glass'];
function meshes(geos, mats, parent, inst) {
  const list = [];
  CLS.forEach((c) => {
    const g = geos[c]; if (!g) return;
    const m = inst ? new T.InstancedMesh(g, mats[c], inst) : new T.Mesh(g, mats[c]);
    m.castShadow = c === 'opaque'; m.receiveShadow = true;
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
/** 一組 InstancedMesh（同一個物件的不透明＋玻璃）：begin() → push(矩陣, 顏色)… → end()；只畫看得見的那幾個 */
function instSet(geos, mats, cap, parent) {
  const ms = meshes(geos, mats, parent, cap);
  let n = 0;
  return {
    ms, cap, geos,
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
    surface: 'glass', lift: (t, w) => [0.34, 0.2, 0.06][(w.depth && w.depth[t.d]) || 0], lmScale: 1.7, rimLight: ['#a8ecff', 0.42],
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

/* 城市地面（canvas 貼圖）：整個內圈（地塊環＋城市），每個世界自己的地面語言——
   海底：沙紋、深淺沙斑、貝殼碎、列車軌道的碎石床；薔薇：不規則的石板路、玫瑰花圃、路緣石；新霓市：街廓、人行道、車道線、斑馬線、人孔蓋。
   高畫質 2048、其他 1024（貼圖只畫一次） */
function groundTex(kind, seed, W) {
  const SZ = W3D.Q.tier === 'high' ? 2048 : 1024;
  return W3D.assets.canvasTex('ty-ground2-' + W.wk + '-' + SZ, SZ, SZ, (x, Wd, H) => {
    const r = U.rng(seed || 7), Hh = W.h - 1.9, k = Wd / (Hh * 2), P = (v) => (v + Hh) * k, px = Wd / 1024;
    const lotPad = (fill, line, lw) => W.lots.forEach((L) => { x.save(); x.translate(P(L.x), P(L.z)); x.rotate(-L.yaw); x.fillStyle = fill; rr(x, -0.47 * k, -0.62 * k, 0.94 * k, 1.24 * k, 0.14 * k); x.fill(); if (line) { x.strokeStyle = line; x.lineWidth = (lw || 2) * px; x.stroke(); } x.restore(); });
    const along = (fn) => { if (!W.loop) return; x.beginPath(); for (let i = 0; i <= 240; i++) { const p = W.loop.getPointAt(i / 240 % 1), t = W.loop.getTangentAt(i / 240 % 1); fn(p, t, i); } };
    const loopLine = (d, col, wid, dash) => { x.strokeStyle = col; x.lineWidth = wid * px; x.setLineDash(dash ? dash.map((v) => v * px) : []); along((p, t, i) => { const X = P(p.x - t.z * d), Z = P(p.z + t.x * d); if (i) x.lineTo(X, Z); else x.moveTo(X, Z); }); x.closePath(); x.stroke(); x.setLineDash([]); };
    const blob = (cx, cy, rad, col) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); };
    const cx = Wd / 2, cy = H / 2;
    if (kind === 'seabed') {
      const g = x.createRadialGradient(cx, cy, 30 * px, cx, cy, Wd * 0.75); g.addColorStop(0, '#bcc4aa'); g.addColorStop(0.45, '#7f9792'); g.addColorStop(1, '#1d4256');
      x.fillStyle = g; x.fillRect(0, 0, Wd, H);
      for (let i = 0; i < 26; i++) blob(r() * Wd, r() * H, (60 + r() * 140) * px, r() < 0.55 ? 'rgba(40,70,74,.3)' : 'rgba(246,238,212,.22)');
      // 沙紋：兩組方向、粗細不一的波紋
      [[20, 0.017, 0.07, 'rgba(70,90,80,.14)', 3], [34, 0.011, -0.05, 'rgba(255,250,232,.16)', 2]].forEach(([step, f1, f2, col, lw]) => {
        x.strokeStyle = col; x.lineWidth = lw * px;
        for (let y = -40 * px; y < H + 40 * px; y += step * px) { x.beginPath(); for (let q = 0; q <= Wd; q += 14 * px) { const yy = y + Math.sin(q / px * f1 + y / px * f2) * 7 * px + Math.sin(q / px * 0.05) * 2 * px; if (q) x.lineTo(q, yy); else x.moveTo(q, yy); } x.stroke(); }
      });
      for (let i = 0; i < 1800; i++) { x.fillStyle = r() < 0.5 ? 'rgba(40,60,60,.18)' : 'rgba(255,252,240,.34)'; x.beginPath(); x.arc(r() * Wd, r() * H, (0.7 + r() * 2.2) * px, 0, TAU); x.fill(); }
      for (let i = 0; i < 70; i++) {                                         // 貝殼碎片：小扇形
        const X = r() * Wd, Y = r() * H, s = (4 + r() * 6) * px; x.save(); x.translate(X, Y); x.rotate(r() * TAU);
        x.fillStyle = r() < 0.5 ? 'rgba(250,228,226,.55)' : 'rgba(255,250,240,.6)'; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, s, -0.9, 0.9); x.closePath(); x.fill(); x.restore();
      }
      // 地標底下一圈柔和的陰影、幾條較深的沙谷：淺色調裡有深淺層次
      W.landmarks.forEach((Lm) => blob(P(Lm.x), P(Lm.z), Lm.r * k * 1.1, 'rgba(22,54,68,.5)'));
      for (let i = 0; i < 7; i++) { x.strokeStyle = 'rgba(30,66,80,.2)'; x.lineWidth = (30 + r() * 40) * px; x.beginPath(); const y0 = r() * H; x.moveTo(0, y0); x.bezierCurveTo(Wd * 0.3, y0 + (r() - 0.5) * 300 * px, Wd * 0.7, y0 + (r() - 0.5) * 300 * px, Wd, y0 + (r() - 0.5) * 200 * px); x.stroke(); }
      loopLine(0, 'rgba(214,206,182,.55)', 46); loopLine(0, 'rgba(120,120,104,.35)', 46, [3, 9]);   // 列車軌道下的碎石床＋枕木
      loopLine(-0.42, 'rgba(250,246,230,.35)', 3); loopLine(0.42, 'rgba(250,246,230,.35)', 3);
      W.lots.forEach((Lt) => blob(P(Lt.x + Math.sin(Lt.yaw) * 0.2), P(Lt.z + Math.cos(Lt.yaw) * 0.2), 0.95 * k, 'rgba(26,60,74,.24)'));
      lotPad('rgba(222,238,236,.42)', 'rgba(236,250,250,.6)', 2.5);
      x.strokeStyle = 'rgba(240,250,250,.6)'; x.lineWidth = 7 * px; x.setLineDash([2 * px, 20 * px]); x.lineCap = 'round';
      x.beginPath(); x.arc(cx, cy, 3.1 * k, 0, TAU); x.stroke(); x.setLineDash([]);
      x.strokeStyle = 'rgba(240,250,250,.22)'; x.lineWidth = 2 * px;
      for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r0 = 3.25 * k, r1 = (i % 2 ? 3.7 : 4.2) * k; x.beginPath(); x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); x.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); x.stroke(); }
    } else if (kind === 'garden') {
      x.fillStyle = '#1d1619'; x.fillRect(0, 0, Wd, H);
      // 不規則的石板：一列一列錯開、大小與顏色都有一點變化，中間留灰縫
      const cs = 30 * px;
      for (let yy = 0; yy < H; yy += cs) for (let xx = ((yy / cs) % 2 ? -cs / 2 : 0) - r() * 6 * px; xx < Wd; xx += cs * (0.8 + r() * 0.45)) {
        const v = 30 + r() * 16 | 0, w2 = cs * (0.75 + r() * 0.4);
        x.fillStyle = 'rgb(' + (v + 9) + ',' + (v - 3) + ',' + (v + 1) + ')'; rr(x, xx + 2 * px, yy + 2 * px, w2 - 4 * px, cs - 4 * px, 7 * px); x.fill();
        if (r() < 0.25) { x.fillStyle = 'rgba(255,240,230,.05)'; rr(x, xx + 4 * px, yy + 3 * px, w2 * 0.5, cs * 0.3, 4 * px); x.fill(); }
      }
      for (let i = 0; i < 14; i++) {                                         // 玫瑰花圃（深綠的圓形花床、一點一點的玫瑰）
        const X = r() * Wd, Y = r() * H, R2 = (28 + r() * 40) * px;
        if (Math.hypot(X - cx, Y - cy) < 3.6 * k) continue;
        x.fillStyle = '#16301f'; x.beginPath(); x.ellipse(X, Y, R2, R2 * (0.6 + r() * 0.4), r() * PI, 0, TAU); x.fill();
        x.strokeStyle = 'rgba(200,170,110,.35)'; x.lineWidth = 2 * px; x.stroke();
        for (let j = 0; j < 24; j++) { x.fillStyle = r() < 0.7 ? '#b8455e' : '#e8a0b0'; x.beginPath(); x.arc(X + (r() - 0.5) * R2 * 1.5, Y + (r() - 0.5) * R2, (1.5 + r() * 2) * px, 0, TAU); x.fill(); }
      }
      const g = x.createRadialGradient(cx, cy, 60 * px, cx, cy, Wd * 0.7); g.addColorStop(0, 'rgba(140,70,80,.22)'); g.addColorStop(1, 'rgba(10,6,8,.55)'); x.fillStyle = g; x.fillRect(0, 0, Wd, H);
      loopLine(-0.62, 'rgba(170,150,130,.5)', 6); loopLine(0.62, 'rgba(170,150,130,.5)', 6);      // 馬車道兩邊的路緣石
      loopLine(-0.75, 'rgba(40,30,32,.9)', 10); loopLine(0.75, 'rgba(40,30,32,.9)', 10);
      lotPad('rgba(66,50,56,.94)', 'rgba(205,172,112,.5)', 3);
      x.fillStyle = 'rgba(70,52,58,.6)'; x.beginPath(); x.arc(cx, cy, 3.4 * k, 0, TAU); x.fill();
      x.strokeStyle = 'rgba(205,172,112,.55)'; x.lineWidth = 6 * px; x.beginPath(); x.arc(cx, cy, 3.1 * k, 0, TAU); x.stroke();
      x.lineWidth = 2 * px; x.beginPath(); x.arc(cx, cy, 3.4 * k, 0, TAU); x.stroke();
      for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; x.beginPath(); x.moveTo(cx + Math.cos(a) * 3.1 * k, cy + Math.sin(a) * 3.1 * k); x.lineTo(cx + Math.cos(a) * 3.4 * k, cy + Math.sin(a) * 3.4 * k); x.stroke(); }
    } else {
      // 新霓市：人行道（淺）＋街道（深柏油，每兩格一條）＋車道虛線＋路口斑馬線＋人孔蓋
      x.fillStyle = '#6b7080'; x.fillRect(0, 0, Wd, H);
      for (let i = 0; i < 5200; i++) { const v = r(); x.fillStyle = v < 0.5 ? 'rgba(255,255,255,' + (v * 0.07).toFixed(3) + ')' : 'rgba(0,0,0,' + ((v - 0.5) * 0.1).toFixed(3) + ')'; x.fillRect(r() * Wd, r() * H, 2 * px, 2 * px); }
      x.strokeStyle = 'rgba(255,255,255,.05)'; x.lineWidth = 1 * px;              // 人行道地磚
      for (let v = 0; v < Wd; v += 12 * px) { x.beginPath(); x.moveTo(v, 0); x.lineTo(v, H); x.stroke(); x.beginPath(); x.moveTo(0, v); x.lineTo(Wd, v); x.stroke(); }
      const blk = 2.0 * k, sw = 0.62 * k, lines = [];
      for (let v = cx % blk; v < Wd; v += blk) lines.push(v);
      lines.forEach((v) => { x.fillStyle = '#3a404b'; x.fillRect(v - sw / 2, 0, sw, H); x.fillRect(0, v - sw / 2, Wd, sw); });
      lines.forEach((v) => { x.fillStyle = 'rgba(210,214,224,.26)'; x.fillRect(v - sw / 2 - 2 * px, 0, 2 * px, H); x.fillRect(v + sw / 2, 0, 2 * px, H); x.fillRect(0, v - sw / 2 - 2 * px, Wd, 2 * px); x.fillRect(0, v + sw / 2, Wd, 2 * px); });
      x.strokeStyle = 'rgba(246,206,96,.4)'; x.lineWidth = 2.5 * px; x.setLineDash([10 * px, 10 * px]);
      lines.forEach((v) => { x.beginPath(); x.moveTo(v, 0); x.lineTo(v, H); x.stroke(); x.beginPath(); x.moveTo(0, v); x.lineTo(Wd, v); x.stroke(); });
      x.setLineDash([]);
      lines.forEach((a) => lines.forEach((b) => {                              // 路口：方塊＋四邊斑馬線
        x.fillStyle = '#3a404b'; x.fillRect(a - sw / 2, b - sw / 2, sw, sw);
        x.fillStyle = 'rgba(236,240,248,.6)';
        for (let s = 0; s < 6; s++) { const o = -sw / 2 + (s + 0.5) * sw / 6 - sw / 24; x.fillRect(a + o, b - sw / 2 - 18 * px, sw / 12, 14 * px); x.fillRect(a + o, b + sw / 2 + 4 * px, sw / 12, 14 * px); x.fillRect(a - sw / 2 - 18 * px, b + o, 14 * px, sw / 12); x.fillRect(a + sw / 2 + 4 * px, b + o, 14 * px, sw / 12); }
        x.fillStyle = 'rgba(20,22,28,.8)'; x.beginPath(); x.arc(a + sw * 0.28, b + blk / 2, 5 * px, 0, TAU); x.fill();
      }));
      lotPad('rgba(112,118,134,.92)', 'rgba(122,160,255,.4)', 2.5);        // 地塊跟人行道差一點點就好：總覽時才不會像棋盤格
      // 中央廣場：淺色石材鋪面＋同心圓與放射線（骰盤放在正中間，周圍不再是一塊暗色）
      const R0 = Math.max(3.3, 0.15 / W.u + 0.9) + 0.9;
      const pg = x.createRadialGradient(cx, cy, 0, cx, cy, R0 * k); pg.addColorStop(0, '#7d8597'); pg.addColorStop(1, '#6a7284');
      x.fillStyle = pg; x.beginPath(); x.arc(cx, cy, R0 * k, 0, TAU); x.fill();
      x.strokeStyle = 'rgba(255,255,255,.1)'; x.lineWidth = 1.5 * px;
      for (let rr2 = 1.2; rr2 < R0; rr2 += 0.45) { x.beginPath(); x.arc(cx, cy, rr2 * k, 0, TAU); x.stroke(); }
      for (let i = 0; i < 32; i++) { const a = i / 32 * TAU; x.beginPath(); x.moveTo(cx + Math.cos(a) * 1.2 * k, cy + Math.sin(a) * 1.2 * k); x.lineTo(cx + Math.cos(a) * R0 * k, cy + Math.sin(a) * R0 * k); x.stroke(); }
      x.strokeStyle = 'rgba(122,160,255,.6)'; x.lineWidth = 5 * px; x.beginPath(); x.arc(cx, cy, (R0 - 0.9) * k, 0, TAU); x.stroke();
      x.strokeStyle = 'rgba(222,131,188,.45)'; x.lineWidth = 2.5 * px; x.beginPath(); x.arc(cx, cy, (R0 - 0.55) * k, 0, TAU); x.stroke();
      x.strokeStyle = 'rgba(40,44,56,.8)'; x.lineWidth = 6 * px; x.beginPath(); x.arc(cx, cy, R0 * k, 0, TAU); x.stroke();
    }
  }, { repeat: false });
}

/** 顏色加亮（k>0）或變暗（k<0） */
function shade(hex, k) { const c = new T.Color(hex); if (k < 0) c.multiplyScalar(1 + k); else c.lerp(new T.Color('#ffffff'), k); return '#' + c.getHexString(); }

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

/** 左右鏡像一個模型（x 取反、三角形繞向反過來，法線也跟著翻）：紅綠燈的橫臂要伸向另一邊時用 */
function mirrorX(parts) {
  return parts.map((p) => {
    const g = p.g.index ? p.g.toNonIndexed() : p.g.clone(), names = Object.keys(g.attributes);
    names.forEach((nm) => {
      const at = g.attributes[nm], a = at.array, k = at.itemSize;
      if (nm === 'position' || nm === 'normal') for (let i = 0; i < at.count; i++) a[i * k] = -a[i * k];
      for (let t = 0; t + 2 < at.count; t += 3) for (let c = 0; c < k; c++) { const x = a[(t + 1) * k + c]; a[(t + 1) * k + c] = a[(t + 2) * k + c]; a[(t + 2) * k + c] = x; }
      at.needsUpdate = true;
    });
    return { g, mat: p.mat };
  });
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
  let insets = { top: 0, bottom: 0, left: 0, right: 0 }, touchedAt = 0, W = null;      // W：目前這個世界的一切；insets：四邊被介面蓋住的寬度（px）
  const tmpM = new T.Matrix4(), tmpQ = new T.Quaternion(), tmpV = new T.Vector3(), tmpS = new T.Vector3(), tmpC = new T.Color(), UP = new T.Vector3(0, 1, 0);

  let offNow = null, offX = 0, reframeT = 0;                         // offNow／offX：畫面中心目前的上下／左右位移（px）
  const offY = () => (insets.top - insets.bottom) / 2, offXT = () => (insets.left - insets.right) / 2;
  function applyInsets(snap) {
    const w = stage.width, h = stage.height;
    if (snap || offNow == null) { offNow = offY(); offX = offXT(); }
    if (Math.abs(offNow) < 0.5 && Math.abs(offX) < 0.5) cam.clearViewOffset(); else cam.setViewOffset(w, h, -offX, -offNow, w, h);
  }
  stage.on('resize', () => applyInsets(true));
  stage.add((dt) => {
    const oy = offY(), ox = offXT();
    if (offNow == null || (Math.abs(oy - offNow) < 0.25 && Math.abs(ox - offX) < 0.25)) return;
    const k = Math.min(1, dt * 7); offNow += (oy - offNow) * k; offX += (ox - offX) * k; applyInsets();
  });
  /** 介面蓋住的四邊（px）：上下是頂列與操作列；左右是 iPad 橫式的玩家直欄（棋盤往右挪，置中在剩下的空間） */
  api.setInsets = (top, bottom, left, right) => {
    const old = insets; insets = { top: top || 0, bottom: bottom || 0, left: left || 0, right: right || 0 };
    if (offNow == null) applyInsets(true);
    if (Math.abs(old.bottom - insets.bottom) + Math.abs(old.top - insets.top) + Math.abs(old.left - insets.left) + Math.abs(old.right - insets.right) > 12) {
      clearTimeout(reframeT);
      reframeT = setTimeout(() => { if (W && W.pawns && !api.busy && auto() && W.pawns[W.cur] && W.selI < 0 && !W.ghostM) focusPawn(W.cur, 450); }, 140);
    }
  };
  const userBusy = () => performance.now() - touchedAt < 5000;
  const CAM_EASE = A.ease && A.ease.bezier ? A.ease.bezier(0.45, 0.05, 0.2, 1) : 'inOut';   // 鏡頭轉場：起步柔、收尾慢慢停（不急停）

  /* ───── 手勢鏡頭（自己做，不用 rig 內建的）：單指轉、雙指縮放＋平移、滾輪縮放；放手後有慣性，
     超出範圍時軟軟地彈回；鏡頭永遠在桌面以上、不會鑽到桌子底下 ───── */
  rig.set({ rotate: false, zoom: false, pan: false });
  const ctl = { on: false, touch: 0, t: new T.Vector3(), r: 1, ph: 0.9, th: 0, fov: 34, v: { th: 0, ph: 0, lr: 0, x: 0, z: 0 } };
  let ctlLast = 0;
  function ctlSync() { const p = rig.pose(); ctl.t.fromArray(p.look); ctl.r = p.dist; ctl.ph = p.polar; ctl.th = p.azimuth; ctl.fov = p.fov; }
  function ctlBegin() {
    touchedAt = ctlLast = performance.now();
    if (!ctl.on || rig.busy) ctlSync();
    ctl.on = true; ctl.touch++;
    stopFollow(); rig.spin(0);
    const v = ctl.v; v.th = v.ph = v.lr = v.x = v.z = 0;
  }
  function ctlEnd() {
    ctl.touch = Math.max(0, ctl.touch - 1);
    if (performance.now() - ctlLast > 140) { const v = ctl.v; v.th = v.ph = v.lr = v.x = v.z = 0; }  // 停住再放手＝不甩
    touchedAt = performance.now();
  }
  const ctlDt = () => { const now = performance.now(), dt = clamp((now - ctlLast) / 1000, 1 / 240, 0.1); ctlLast = touchedAt = now; return dt; };
  const ctlLim = () => { const B = W ? W.B : 1.3; return { rMin: B * 0.055, rMax: Math.max(B * 1.9, ((W && W.ovDist) || 0) * 1.25), half: B * 0.56, phMin: 0.06, phMax: 1.34 }; };
  stage.on('drag', (e) => {
    if (!W || e.captured || rig.locked) return;
    if (e.fromHold) { if (e.phase === 'end') holdCancel(); return; }      // 長按之後拖動：不轉鏡頭
    if (e.phase === 'start') { ctlBegin(); return; }
    if (e.phase === 'end') { ctlEnd(); return; }
    const H = Math.max(1, stage.height), dt = ctlDt(), dth = -e.dx / H * PI * 1.1, dph = -e.dy / H * PI * 0.75;
    ctl.th += dth; ctl.ph += dph;
    ctl.v.th = lerp(ctl.v.th, dth / dt, 0.5); ctl.v.ph = lerp(ctl.v.ph, dph / dt, 0.5);
  });
  stage.on('pinch', (e) => {
    if (!W || rig.locked) return;
    if (e.phase === 'start') { ctlBegin(); return; }
    if (e.phase === 'end') { ctlEnd(); return; }
    const dt = ctlDt(), lr = -Math.log(Math.max(0.2, e.scale || 1));
    ctl.r *= Math.exp(lr); ctl.v.lr = lerp(ctl.v.lr, lr / dt, 0.5);
    // 兩指一起移動＝在地面上平移（往畫面的上下左右）
    const k = 2 * ctl.r * Math.tan(ctl.fov * D2R / 2) / Math.max(1, stage.height), s = Math.sin(ctl.th), c = Math.cos(ctl.th);
    const mx = (-e.dx * c - e.dy * s / Math.max(0.35, Math.cos(ctl.ph))) * k, mz = (e.dx * s - e.dy * c / Math.max(0.35, Math.cos(ctl.ph))) * k;
    ctl.t.x += mx; ctl.t.z += mz; ctl.v.x = lerp(ctl.v.x, mx / dt, 0.5); ctl.v.z = lerp(ctl.v.z, mz / dt, 0.5);
  });
  stage.on('wheel', (e) => {
    if (!W || rig.locked) return;
    if (rig.busy) rig.jump(rig.pose());                                    // 程式正在飛鏡頭：停在原地，交給使用者
    if (!ctl.on || rig.busy) ctlSync();
    ctl.on = true; touchedAt = performance.now(); stopFollow(); rig.spin(0);
    ctl.v.lr += clamp(e.delta, -240, 240) * 0.011;
  });
  stage.add((dt) => {
    if (!ctl.on || !W) return;
    if (rig.busy && !ctl.touch) { ctl.on = false; return; }                // 程式在飛鏡頭：讓給它
    const v = ctl.v, L = ctlLim(), live = !ctl.touch;
    if (live) {                                                            // 慣性：速度指數衰減
      ctl.th += v.th * dt; ctl.ph += v.ph * dt; ctl.r *= Math.exp(v.lr * dt); ctl.t.x += v.x * dt; ctl.t.z += v.z * dt;
      const k = Math.exp(-dt * 4.2), kz = Math.exp(-dt * 6);
      v.th *= k; v.ph *= k; v.x *= k; v.z *= k; v.lr *= kz;
    }
    ctl.ph = clamp(ctl.ph, L.phMin, L.phMax);
    // 邊界：拉遠／拉近、平移超出棋盤，放手後軟軟彈回（按著的時候有阻力）
    const soft = live ? Math.min(1, dt * 9) : Math.min(1, dt * 2.5);
    if (ctl.r < L.rMin) { ctl.r += (L.rMin - ctl.r) * soft; if (v.lr < 0) v.lr = 0; }
    if (ctl.r > L.rMax) { ctl.r += (L.rMax - ctl.r) * soft; if (v.lr > 0) v.lr = 0; }
    const ex = clamp(ctl.t.x, -L.half, L.half), ez = clamp(ctl.t.z, -L.half, L.half);
    if (ex !== ctl.t.x) { ctl.t.x += (ex - ctl.t.x) * soft; v.x = 0; }
    if (ez !== ctl.t.z) { ctl.t.z += (ez - ctl.t.z) * soft; v.z = 0; }
    const sp2 = Math.sin(ctl.ph);
    let py = ctl.t.y + ctl.r * Math.cos(ctl.ph);
    if (py < W.H + 0.035) py = W.H + 0.035;                                // 不會鑽到桌面底下
    rig.jump({ pos: [ctl.t.x + ctl.r * sp2 * Math.sin(ctl.th), py, ctl.t.z + ctl.r * sp2 * Math.cos(ctl.th)], look: [ctl.t.x, ctl.t.y, ctl.t.z], fov: ctl.fov });
    cam.updateMatrixWorld();
    const still = Math.abs(v.th) + Math.abs(v.ph) + Math.abs(v.lr) + Math.abs(v.x) + Math.abs(v.z) < 1e-3;
    if (live && still && ctl.r >= L.rMin * 0.999 && ctl.r <= L.rMax * 1.001 && ex === ctl.t.x && ez === ctl.t.z) ctl.on = false;
  });

  const fitCam = new T.PerspectiveCamera();
  /** 找一個距離，讓 look 周圍半徑 R 的方塊（看得到的那一層）剛好塞進「上下扣掉 HUD」的畫面 */
  function fitPose(R, pitch, look, fov, lift, theta) {
    fov = fov || 34; theta = theta || 0;
    const cs = Math.cos(theta), sn = Math.sin(theta);
    fitCam.copy(cam); fitCam.fov = fov;
    // 用「目標」的畫面位移（上下介面的高度），不是正在慢慢移過去的那個：資訊卡剛打開時取景才不會算錯
    const off = offY(), ox = offXT(), sw = Math.max(1, stage.width), shh = Math.max(1, stage.height);
    if (Math.abs(off) < 0.5 && Math.abs(ox) < 0.5) fitCam.clearViewOffset(); else fitCam.setViewOffset(sw, shh, -ox, -off, sw, shh);
    fitCam.updateProjectionMatrix();
    const pts = [];
    [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => [0, lift || 0].forEach((dy) => pts.push(new T.Vector3(look[0] + sx * R * cs + sz * R * sn, look[1] + dy, look[2] - sx * R * sn + sz * R * cs)))));
    const yTop = 1 - 2 * (insets.top + 8) / Math.max(1, stage.height), yBot = -1 + 2 * (insets.bottom + 8) / Math.max(1, stage.height);
    const xL = -1 + 2 * (insets.left + 16) / Math.max(1, stage.width), xR = 1 - 2 * (insets.right + 16) / Math.max(1, stage.width);
    let lo = 0.05, hi = 12;
    for (let it = 0; it < 24; it++) {
      const d = (lo + hi) / 2;
      fitCam.position.set(look[0] + sn * Math.cos(pitch) * d, look[1] + Math.sin(pitch) * d, look[2] + cs * Math.cos(pitch) * d); fitCam.lookAt(look[0], look[1], look[2]); fitCam.updateMatrixWorld();
      const ok = pts.every((p) => { const v = p.clone().project(fitCam); return v.z < 1 && v.x >= xL && v.x <= xR && v.y <= yTop && v.y >= yBot; });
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
    const R = W.B * 0.5, a = Math.max(1, stage.width - insets.left - insets.right) / Math.max(1, stage.height - insets.top - insets.bottom);
    // 直式畫面：鏡頭陡一點、邊界貼近一點，棋盤在畫面裡比較高，上下的空白少很多
    const port = clamp(1 - a, 0, 0.5), pitch = 0.9 + port * 0.75, Rk = 1.07 - port * 0.1;
    const city = kind !== 'top' && W.n > 120 && a < 0.75;                // 168 格的新霓市在直式手機上：城市優先
    const p = kind === 'top' ? fitPose(R * 1.05, PI / 2 - 0.035, [0, topY(), 0], 34, 0.02) : city ? fitPose(R * 0.7, 0.86, [0, topY(), R * 0.05], 34, 0.03) : fitPose(R * Rk, pitch, [0, topY(), 0], 34, 0.03);
    W.ovDist = Math.hypot(p.pos[0] - p.look[0], p.pos[1] - p.look[1], p.pos[2] - p.look[2]);
    ctl.on = false;
    return ms === 0 ? Promise.resolve(rig.jump(p)) : rig.flyTo(p, ms == null ? 900 : ms, { ease: CAM_EASE });
  }
  api.setView = (v) => {
    api.view = v; stopFollow(); rig.spin(0); ctl.on = false; touchedAt = 0;
    if (v === 'tilt' || v === 'top') overview(v);
    else if (v === 'follow' && W) focusPawn(W.cur, 800);
  };
  const auto = () => api.view === 'follow' && !userBusy();
  function focusAt(wp, R, ms, pitch, theta, inward) {
    const th = theta == null ? sideTheta(wp) : theta;
    ctl.on = false;
    return rig.flyTo(inward ? inwardPose(wp, R, pitch || 0.9, 0, th, 0.4) : fitPose(R, pitch || 0.9, [wp.x, wp.y, wp.z], 34, 0, th), ms, { ease: CAM_EASE });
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
    W = { wk, w, cfg, n, k, S, h, C, u, B: cfg.board, H: 0.76, root: new T.Group(), BG: new T.Group(), anim: [], fxs: [], cur: -1, selI: -1, disp: { own: Array(n).fill(-1), lv: Array(n).fill(0), mort: Array(n).fill(0) } };
    api.world = wk; if (!api.surface) api.surface = cfg.surface;
    W.root.name = 'ty:world'; stage.scene.add(W.root);
    W.BG.scale.setScalar(u); W.BG.position.y = W.H + 0.014; W.root.add(W.BG);
    W.top = W.H + 0.014 + 0.2 * u;
    prog(0.05, '讀取模型');
    const kits = await Promise.all(cfg.kits.map((n2) => kit(n2)));
    if (!W || W.wk !== wk) return;
    const K = Object.assign({}, fallbackKit(), ...kits);
    if (K.TRAFFIC) K.TRAFFIC_R = mirrorX(K.TRAFFIC);
    W.K = K;
    prog(0.45, '佈置棋盤');
    await fontsReady(cfg);
    const steps = [[() => { W.mats = classMats(); if (cfg.rimLight) W.mats.U.uRim.value.set(cfg.rimLight[0]).multiplyScalar(cfg.rimLight[1]); lightsFor(cfg); buildTable(); uniformTick(); }, 0.5, '佈置棋盤'], [buildBoard, 0.56, '蓋城市'], [buildCity, 0.64, '蓋城市'],
      [buildBuildings, 0.69, '擺棋子'], [() => { buildPawns(); buildTray(); }, 0.73, '擺棋子'], [() => { buildMisc(); if (W.players) setPlayers(W.players); }, 0.76, '準備材質']];
    for (const [fn, k, t] of steps) {
      await breathe(); if (!W || W.wk !== wk) return;
      fn(); prog(k, t);
    }
    await breathe(); if (!W || W.wk !== wk) return;
    overview('tilt', 0);
    if (!(await warmUp(wk, prog))) return;
    // 第一幀（陰影的著色器、貼圖上傳）趁載入畫面還蓋著先畫掉，淡出時就不會頓
    try { stage.rig.update(0); stage.render(); } catch (e) { /* 略過 */ }
    prog(1, '');
  }
  /** 分段編譯著色器：把場景裡用到的材質分成幾批，一批編譯＋連結完就讓出一幀，進度條一路走、不會卡在九成多一動不動。
      （沒有平行編譯擴充的瀏覽器——像 iPad 的 WebKit——連結會拖到第一次畫的時候；這裡主動去拿 uniform，把等待分散到每一批） */
  async function warmUp(wk, prog) {
    const r = stage.renderer, objs = [], seen = new Set();
    stage.scene.traverse((o) => {
      if (!(o.isMesh || o.isPoints) || !o.material) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material], key = ms.map((m) => m.uuid).join() + (o.isInstancedMesh ? 'i' + (o.instanceColor ? 'c' : '') : '');
      if (!seen.has(key)) { seen.add(key); objs.push(o); }
    });
    const N = objs.length, per = Math.max(2, Math.ceil(N / 7));
    for (let i = 0; i < N; i += per) {
      try {
        objs.slice(i, i + per).forEach((o) => {
          const mats = r.compile(o, cam, stage.scene);
          (mats || []).forEach((m) => { const pr = r.properties.get(m); if (pr && pr.programs) pr.programs.forEach((p) => { p.getUniforms(); p.getAttributes(); }); });
        });
      } catch (e) { /* 舊瀏覽器：第一幀再編 */ }
      prog(0.78 + 0.18 * Math.min(1, (i + per) / N), '準備材質');
      await breathe(); if (!W || W.wk !== wk) return false;
    }
    return true;
  }
  /** 每幀只改幾個 uniform：時間、紅綠燈時鐘、窗燈（往目標一扇一扇亮）、整體發光亮度 */
  function uniformTick() {
    const Uu = W.mats.U;
    W.anim.push(stage.add((dt, t) => {
      if (!W) return;
      Uu.uTime.value = t; Uu.uTraffic.value = (t / 14) % 1;
      const lt = W.litT == null ? 0.6 : W.litT, d = lt - Uu.uLit.value;
      if (Math.abs(d) > 1e-4) Uu.uLit.value += Math.sign(d) * Math.min(Math.abs(d), dt * 0.14);
      const g = (W.glowK || 1) - Uu.uGlow.value;
      if (Math.abs(g) > 1e-4) Uu.uGlow.value += g * Math.min(1, dt * 1.8);
    }));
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
    stopFollow(); ctl.on = false;
    W.anim.forEach((f) => f()); W.anim = [];
    W.fxs.forEach((f) => { try { f.dispose(); } catch (e) { /* 略過 */ } }); W.fxs = [];
    if (W.tradeT) stage.remove(W.tradeT);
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
  /** 一格的模型：倒角的本體（往下延伸藏進底座，抬高時整格往上移、不必拉長）＋頂面一圈金屬嵌條＋側面一道腰線。
      本體標成「擁有者顏色」，用 instanceColor 染成各區的色調；整格只用萬用材質一個 draw call */
  function tileGeo(wid) {
    const cfg = W.cfg, D = 1.86, inl = cfg.inlay || cfg.rim2, parts = [];
    // 三角形要省（新霓市有 168 格）：本體高畫質倒角兩段、其他一段；嵌條與腰線用一般方塊
    const body = G.roundedBox(wid, 0.66, D, 0.07, W3D.Q.tier === 'high' ? 2 : 1); body.translate(0, 0.16 - 0.33, 0);
    parts.push({ g: body, mat: 'lacquer', owner: 1, rough: cfg.tileRough || 0.3, color: '#ffffff' });
    const t = 0.036, hg = 0.032, y = 0.16 + hg / 2 - 0.014;               // 嵌條往下埋進倒角，側面看不到縫
    const bar = (w, d, x, z) => { const g = new T.BoxGeometry(w, hg, d); g.translate(x, y, z); parts.push({ g, mat: inl }); };
    bar(wid - 0.06, t, 0, D / 2 - 0.03 - t / 2); bar(wid - 0.06, t, 0, -D / 2 + 0.03 + t / 2);
    bar(t, D - 0.06 - 2 * t, wid / 2 - 0.03 - t / 2, 0); bar(t, D - 0.06 - 2 * t, -wid / 2 + 0.03 + t / 2, 0);
    const belt = new T.BoxGeometry(wid + 0.012, 0.018, D + 0.012); belt.translate(0, 0.07, 0); parts.push({ g: belt, mat: inl });
    return bake(parts, { detail: true }).opaque;
  }
  function buildBoard() {
    const { w, cfg, n, k, h, BG } = W;
    const base = G.roundedBox(W.S + 0.9, 0.5, W.S + 0.9, 0.18, 3); base.translate(0, -0.25, 0);
    const rim = G.roundedBox(W.S + 1.2, 0.18, W.S + 1.2, 0.09, 3); rim.translate(0, -0.42, 0);
    const lip = G.roundedBox(W.S + 0.96, 0.05, W.S + 0.96, 0.025, 2); lip.translate(0, -0.06, 0);
    const parts = [{ g: base, mat: 'lacquer', color: cfg.base, rough: 0.26 }, { g: rim, mat: cfg.rim2 }, { g: lip, mat: cfg.rim2 }];
    W.tiles = [];
    for (let i = 0; i < n; i++) { const t = tileXf(i, k, h); t.lift = cfg.lift(w.board[i], w); t.up = 0; W.tiles.push(t); }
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
    const sides = new T.InstancedMesh(tileGeo(0.96), W.mats.opaque, n - 4), corners = new T.InstancedMesh(tileGeo(1.86), W.mats.opaque, 4);
    [sides, corners].forEach((m) => { m.castShadow = true; m.receiveShadow = true; m.userData.tile = []; m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(m.count * 3).fill(1), 3); m.instanceMatrix.setUsage(35048); BG.add(m); });
    let si = 0, ci = 0;
    W.tiles.forEach((X, i) => {
      const t = w.board[i], dc = w.districts[t.d] ? w.districts[t.d].color : cfg.accent;
      X.col = new T.Color(cfg.tile).lerp(new T.Color(dc), t.t === 'land' ? 0.3 : 0.1);
      if (X.corner) { X.mesh = corners; X.idx = ci; corners.userData.tile[ci++] = i; } else { X.mesh = sides; X.idx = si; sides.userData.tile[si++] = i; }
      X.mesh.setColorAt(X.idx, X.col);
      X.top = 0.16 + X.lift;
      placeTile(i);
    });
    W.tileMeshes = [sides, corners];
    // 標籤圖集
    const at = paintAtlas(w, cfg);
    W.atlas = at;
    const P = new Float32Array(n * 18), N = [], UV = [];
    W.faceTile = [];
    W.tiles.forEach((X, i) => {
      const c = at.cells[i], u0 = c[0] / at.W, u1 = (c[0] + c[2]) / at.W, vt = 1 - c[1] / at.H, vb = 1 - (c[1] + c[3]) / at.H;
      UV.push(u0, vt, u0, vb, u1, vb, u0, vt, u1, vb, u1, vt);
      for (let q = 0; q < 6; q++) N.push(0, 1, 0);
      W.faceTile.push(i, i);
    });
    const fg = new T.BufferGeometry();
    fg.setAttribute('position', new T.BufferAttribute(P, 3)); fg.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); fg.setAttribute('uv', new T.Float32BufferAttribute(UV, 2));
    const face = new T.Mesh(fg, new T.MeshStandardMaterial({ map: at.tex, roughness: 0.5, metalness: 0, envMapIntensity: 0.55 }));
    face.receiveShadow = true; face.name = 'ty:faces'; BG.add(face); W.face = face;
    W.tiles.forEach((X, i) => faceAt(i));
    fg.computeBoundingSphere();
    // 地契燈條、抵押的暗片、選擇提示
    const bar = G.roundedBox(0.84, 0.05, 0.16, 0.025, 1);
    W.bars = new T.InstancedMesh(bar, new T.MeshBasicMaterial({ color: '#ffffff' }), n);
    W.bars.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
    const mg = new T.PlaneGeometry(0.9, 1.8); mg.rotateX(-PI / 2);
    W.morts = new T.InstancedMesh(mg, new T.MeshBasicMaterial({ color: '#0a0a12', transparent: true, opacity: 0.55, depthWrite: false }), n);
    W.hints = new T.InstancedMesh(mg, new T.MeshBasicMaterial({ color: cfg.accent, transparent: true, opacity: 0.45, depthWrite: false }), n);
    W.hints.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
    const Z = new T.Matrix4().makeScale(0, 0, 0);
    [W.bars, W.morts, W.hints].forEach((m) => { m.instanceMatrix.setUsage(35048); for (let i = 0; i < n; i++) m.setMatrixAt(i, Z); m.frustumCulled = false; BG.add(m); });
    W.bars.visible = false; W.morts.visible = false; W.hints.visible = false;
    // 目前位置的光圈
    const ring = new T.Mesh(new T.RingGeometry(0.5, 0.62, 40), new T.MeshBasicMaterial({ color: cfg.accent, transparent: true, opacity: 0.85, depthWrite: false, blending: T.AdditiveBlending }));
    ring.rotation.x = -PI / 2; ring.visible = false; BG.add(ring); W.ring = ring;
  }
  /** 第 i 格的本體位置（X.up＝被點選時抬起來的量） */
  function placeTile(i) {
    const X = W.tiles[i];
    tmpM.compose(tmpV.set(X.x, X.lift + X.up, X.z), tmpQ.setFromAxisAngle(UP, X.yaw), tmpS.set(1, 1, 1));
    X.mesh.setMatrixAt(X.idx, tmpM); X.mesh.instanceMatrix.needsUpdate = true;
  }
  /** 第 i 格的標籤四邊形（嵌在金屬框裡、比框低一點點） */
  function faceAt(i) {
    const X = W.tiles[i], P = W.face.geometry.attributes.position, hw = X.corner ? 0.9 : 0.45, hd = 0.9;
    const cs = Math.cos(X.yaw), sn = Math.sin(X.yaw), y = X.top + X.up + 0.004;
    const pt = (lx, lz, j) => P.setXYZ(i * 6 + j, X.x + lx * cs + lz * sn, y, X.z - lx * sn + lz * cs);
    pt(-hw, -hd, 0); pt(-hw, hd, 1); pt(hw, hd, 2); pt(-hw, -hd, 3); pt(hw, hd, 4); pt(hw, -hd, 5);
    P.needsUpdate = true;
  }
  /** 把第 i 格抬起來（0–1）：本體、標籤、地契燈條一起動 */
  function liftTile(i, on, ms) {
    const X = W && W.tiles[i]; if (!X) return;
    const to = on ? 0.13 : 0, st = { v: X.up };
    if (X.tw) X.tw.cancel();
    X.tw = A.tween(st, { v: to }, ms == null ? sp(on ? 320 : 260) : ms, { ease: on ? 'outBack' : 'out', onUpdate: () => { if (!W || !W.tiles[i]) return; X.up = st.v; placeTile(i); faceAt(i); if (W.disp.own[i] >= 0) { setOwn(i, W.disp.own[i]); W.bars.instanceMatrix.needsUpdate = true; } } });
    return X.tw;
  }
  function paintAtlas(w, cfg) {
    // 高畫質用 1.4 倍解析度（手機上字比較清楚）；排版一律用 96×182 的邏輯座標
    const K = W3D.Q.tier === 'high' ? 1.4 : W3D.Q.tier === 'mid' ? 1.2 : 1;
    const n = w.n, CW = Math.round(96 * K), CH = Math.round(182 * K), COLS = 20, sides = n - 4, rows = Math.ceil(sides / COLS);
    const AW = COLS * CW, AH = rows * CH + CH, cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
    const x = cv.getContext('2d'), cells = [], TYPE = TD().TYPE, q = n / 4;
    let s = 0, c = 0;
    w.board.forEach((t, i) => {
      const corner = i % q === 0, cell = corner ? [c++ * CH, rows * CH, CH, CH] : [(s % COLS) * CW, Math.floor(s / COLS) * CH, CW, CH];
      if (!corner) s++;
      cells[i] = cell;
      const cw = corner ? 182 : 96, chh = 182, dist = w.districts[t.d], dc = dist ? dist.color : cfg.accent;
      x.save(); x.translate(cell[0], cell[1]); x.scale(K, K);
      const g = x.createLinearGradient(0, 0, 0, chh); g.addColorStop(0, cfg.face[0]); g.addColorStop(1, cfg.face[1]);
      x.fillStyle = g; x.fillRect(0, 0, cw, chh);
      // 細的內框＋四角的小裝飾點
      x.strokeStyle = cfg.line; x.lineWidth = 1.6; rr(x, 5, 5, cw - 10, chh - 10, 8); x.stroke();
      x.fillStyle = cfg.line; [[9, 9], [cw - 9, 9], [9, chh - 9], [cw - 9, chh - 9]].forEach(([a, b]) => { x.beginPath(); x.arc(a, b, 1.6, 0, TAU); x.fill(); });
      x.textAlign = 'center'; x.textBaseline = 'middle';
      const nm = hans(t.name);
      if (corner) {
        const ic = (TYPE[t.t] && TYPE[t.t].icon) || 'g-star';
        x.fillStyle = dc; x.globalAlpha = 0.14; x.beginPath(); x.arc(cw / 2, chh * 0.4, 54, 0, TAU); x.fill(); x.globalAlpha = 1;
        x.strokeStyle = dc; x.globalAlpha = 0.35; x.lineWidth = 1.5; x.beginPath(); x.arc(cw / 2, chh * 0.4, 60, 0, TAU); x.stroke(); x.globalAlpha = 1;
        icon(x, ic, cw / 2, chh * 0.4, 64, dc, 1.7);
        x.fillStyle = cfg.ink; fitFont(x, nm, 31, cw - 24, '800', cfg.font); x.fillText(nm, cw / 2, chh * 0.8);
      } else if (t.t === 'land') {
        // 地契色帶：有一點立體感（上亮下暗＋一道高光）
        const bg2 = x.createLinearGradient(0, 8, 0, 40); bg2.addColorStop(0, dc); bg2.addColorStop(1, shade(dc, -0.18));
        x.fillStyle = bg2; rr(x, 8, 8, cw - 16, 32, 7); x.fill();
        x.fillStyle = 'rgba(255,255,255,.5)'; rr(x, 12, 11, cw - 24, 5, 2.5); x.fill();
        x.fillStyle = cfg.ink; x.font = '800 23px ' + cfg.font; vtext(x, nm, cw / 2, 47, chh - 47 - 42, 23);
        // 價格牌：凸起的小牌子（漸層＋金屬邊＋陰影），數字用粗體
        x.save(); x.shadowColor = 'rgba(0,0,0,.25)'; x.shadowBlur = 4; x.shadowOffsetY = 1.5;
        const pg = x.createLinearGradient(0, chh - 36, 0, chh - 10); pg.addColorStop(0, cfg.plate ? cfg.plate[0] : '#ffffff'); pg.addColorStop(1, cfg.plate ? cfg.plate[1] : '#e9e2d4');
        x.fillStyle = pg; rr(x, 9, chh - 37, cw - 18, 27, 7); x.fill(); x.restore();
        x.strokeStyle = cfg.plateLine || 'rgba(160,130,70,.75)'; x.lineWidth = 1.4; rr(x, 9, chh - 37, cw - 18, 27, 7); x.stroke();
        x.fillStyle = cfg.plateInk || cfg.ink; fitFont(x, $n(t.price), 17, cw - 24, '800', cfg.num); x.fillText($n(t.price), cw / 2, chh - 23);
      } else {
        const ic = (TYPE[t.t] && TYPE[t.t].icon) || 'g-star';
        x.fillStyle = dc; x.globalAlpha = 0.12; x.beginPath(); x.arc(cw / 2, 36, 27, 0, TAU); x.fill(); x.globalAlpha = 1;
        icon(x, ic, cw / 2, 36, 40, dc, 1.9);
        x.fillStyle = cfg.ink; x.font = '800 20px ' + cfg.font; vtext(x, nm, cw / 2, 66, chh - 66 - 12, 20);
      }
      x.restore();
    });
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = Math.min(8, stage.renderer.capabilities.getMaxAnisotropy()); tex.needsUpdate = true;
    return { tex, cells, W: AW, H: AH, canvas: cv };
  }
  /* ───── 城市：地面、地標、裝飾（合併成「不透明＋玻璃」兩個網格）＋會動的東西 ───── */
  function put(parts, name, x, z, yaw, s, y) {
    const src = W.K[name]; if (!src) return false;
    const m = new T.Matrix4().compose(new T.Vector3(x, y || 0, z), new T.Quaternion().setFromAxisAngle(UP, yaw || 0), new T.Vector3(s || 1, s || 1, s || 1));
    src.forEach((p) => parts.push({ g: p.g, mat: p.mat, m }));
    return true;
  }
  const LOOP = { ocean: [0.95, 2.2, 0.26], rose: [1.1, 2.4, 0.02], neon: [1.2, 2.8, 0.02] };
  function buildCity() {
    const { w, cfg, C, BG } = W, parts = W.staticParts, f = C / 10, lp = LOOP[W.wk];
    if (lp) { W.loopL = C - lp[0]; W.loop = loopPath(W, W.loopL, lp[1], lp[2]); }
    W.landmarks = [];
    (w.landmarks || []).forEach((L) => {
      const p = cfg.lm[L.k]; if (!p) return;
      const ls = cfg.lmScale || 1.4, ok = put(parts, 'LM_' + L.k, p[0] * f, p[1] * f, p[2], ls);
      W.landmarks.push({ k: L.k, name: L.name, d: L.d, x: p[0] * f, z: p[1] * f, r: cfg.lmR || 2.1, ok });
    });
    const Hh = W.h - 1.9, gr = new T.PlaneGeometry(Hh * 2 + 0.02, Hh * 2 + 0.02); gr.rotateX(-PI / 2);
    const ground = new T.Mesh(gr, new T.MeshStandardMaterial({ map: groundTex(cfg.ground, 11, W), roughness: cfg.groundRough || 0.9, metalness: 0, envMapIntensity: 0.5 }));
    ground.position.y = 0.012; ground.receiveShadow = true; BG.add(ground); W.ground = ground;
    const sc = SCENERY[W.wk]; if (sc) sc(W, parts);
    tableProps(parts);
    const geos = bake(parts);
    W.static = meshes(geos, W.mats, BG);
    W.staticParts = null;
  }
  /** 桌邊擺飾：棋盤外、桌面四個角落各放一件（燭台、花瓶、海螺、全息投影座…），讓桌子像真的有人在玩 */
  function tableProps(parts) {
    const list = { ocean: ['T_CONCH', 'T_CLAM', 'T_CORAL', 'T_CLAM'], rose: ['T_CANDLE', 'T_VASE', 'T_GLASS', 'T_COINS'], neon: ['T_HOLO', 'T_CUP', 'T_CHIPS', 'T_CUP'] }[W.wk] || [];
    const u = W.u, e = W.h + 0.45 + 1.5, y = -0.014 / u, s = 0.09 / u * (W.cfg.propK || 1);
    [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sz], i) => {
      const nm = list[i]; if (!nm || !W.K[nm]) return;
      put(parts, nm, sx * e, sz * e, Math.atan2(sx, sz) + PI + (i % 2 ? 0.5 : -0.3), s * (nm === 'T_COINS' || nm === 'T_CHIPS' ? 0.8 : 1), y);
    });
  }
  function buildBuildings() {
    const { cfg, BG, mats } = W, cap = Math.max(1, W.lots.length);
    const mk = (geos) => { const set = instSet(geos, mats, cap, BG); set.slots = []; set.ms.forEach((m) => { m.userData.set = set; }); return set; };
    W.bldGeo = cfg.lv.map((nm) => (nm && W.K[nm] ? bake(W.K[nm]) : null));
    W.blds = W.bldGeo.map((g) => (g ? mk(g) : null));
    W.stageGeo = [];
    // 空地的旗子：黃銅旗桿＋擁有者顏色的三角旗＋發光的頂珠
    const post = new T.CylinderGeometry(0.03, 0.04, 0.62, 6); post.translate(0, 0.31, 0);
    const cap2 = new T.SphereGeometry(0.075, 10, 6); cap2.translate(0, 0.66, 0);
    const fl = new T.BufferGeometry(); fl.setAttribute('position', new T.Float32BufferAttribute([0.03, 0.6, 0, 0.03, 0.36, 0, 0.36, 0.48, 0, 0.03, 0.6, 0, 0.36, 0.48, 0, 0.03, 0.36, 0], 3)); fl.computeVertexNormals();
    const base = new T.CylinderGeometry(0.13, 0.15, 0.04, 10); base.translate(0, 0.02, 0);
    W.flagGeo = bake([{ g: post, mat: 'brass' }, { g: cap2, mat: 'emissive_owner' }, { g: fl, mat: 'lacquer_owner' }, { g: base, mat: 'brass' }], { detail: true });
    W.flags = mk(W.flagGeo);
    W.bstate = W.lots.map(() => ({ lv: -1, own: -1, s: 1, y: 0, f: 0, bq: 0, hide: false }));
    const pad = G.roundedBox(0.92, 0.02, 1.22, 0.08, 2);
    W.pads = new T.InstancedMesh(pad, new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.42, depthWrite: false }), cap);
    W.pads.instanceColor = new T.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); W.pads.instanceMatrix.setUsage(35048); W.pads.frustumCulled = false; W.pads.count = 0; BG.add(W.pads);
  }
  /** 第 lv 級建築拆成組裝順序的四段（地基、牆、屋頂、招牌）：第一次蓋到這一級時才切 */
  function stageGeo(lv) {
    if (!W.stageGeo[lv]) { const nm = W.cfg.lv[lv]; W.stageGeo[lv] = nm && W.K[nm] ? [0, 1, 2, 3].map((s) => bake(W.K[nm], { stage: s })) : []; }
    return W.stageGeo[lv];
  }
  function lotMatrix(lot, s, y, sy, sxz) {
    const k = W.cfg.bldScale || [1, 1], q = sxz == null ? 1 : sxz;
    return tmpM.compose(tmpV.set(lot.x, y || 0, lot.z), tmpQ.setFromAxisAngle(UP, lot.yaw), tmpS.set(s * k[0] * q, s * k[1] * (sy == null ? 1 : sy), s * k[0] * q));
  }
  function drawLot() { if (W) W.lotsDirty = true; }
  function drawLots() {
    W.lotsDirty = false;
    const sets = W.blds.filter(Boolean).concat(W.flags);
    sets.forEach((b) => { b.begin(); b.slots.length = 0; });
    let np = 0;
    W.bstate.forEach((st, slot) => {
      if (st.own < 0) return;
      const lot = W.lots[slot], b = st.lv >= 0 ? W.blds[st.lv] : null, c = ownerColor(st.own);
      W.pads.setMatrixAt(np, tmpM.compose(tmpV.set(lot.x, 0.02, lot.z), tmpQ.setFromAxisAngle(UP, lot.yaw), tmpS.set(1, 1, 1))); W.pads.setColorAt(np++, c);
      if (st.hide) return;
      if (b) { if (st.s > 0.001) { b.slots.push(slot); b.push(lotMatrix(lot, 1, st.y, st.s * (1 + st.bq), 1 - st.bq * 0.45), c); } }
      else if (st.f > 0.001) { W.flags.slots.push(slot); W.flags.push(lotMatrix(lot, st.f, 0, 1 + st.bq, 1 - st.bq * 0.45), c); }
    });
    sets.forEach((b) => b.end());
    W.pads.count = np; W.pads.visible = np > 0; W.pads.instanceMatrix.needsUpdate = true; if (W.pads.instanceColor) W.pads.instanceColor.needsUpdate = true;
  }
  /** 預覽：地塊上一棟半透明的建築（買地、加蓋前先看看會長怎樣）。lv＝蓋完之後的等級；i＜0 關掉 */
  function ghost(i, lv, pid) {
    if (!W) return;
    if (W.ghostM) { W.BG.remove(W.ghostM); W.ghostM = null; }
    const X = i != null && i >= 0 ? W.tiles[i] : null; if (!X || !X.lot) return;
    const geos = lv >= 0 && W.bldGeo[lv] ? W.bldGeo[lv] : W.flagGeo, g = new T.Group();
    CLS.forEach((c) => { if (geos[c]) { const m = new T.Mesh(geos[c], W.mats.ghost); m.renderOrder = 2; g.add(m); } });
    g.matrixAutoUpdate = false; g.userData.lot = X.lot; g.userData.flag = geos === W.flagGeo;
    W.mats.ghost.emissive.copy(pid != null && pid >= 0 ? ownerColor(pid) : tmpC.set(W.cfg.accent));
    W.BG.add(g); W.ghostM = g; W.ghostT = 0;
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
    if (W.wk === 'neon') {
      const felt = tray.getObjectByName('tt:diceTray:felt'), gt = W3D.assets.canvasTex('ty-traygrid', 512, 384, (x, w, h) => {
        x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
        x.strokeStyle = 'rgba(124,200,255,.22)'; x.lineWidth = 1.5;
        for (let i = 16; i < w; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
        for (let i = 16; i < h; i += 32) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
        const g = x.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.6); g.addColorStop(0, 'rgba(90,120,255,.25)'); g.addColorStop(1, 'rgba(255,111,181,.08)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
        x.strokeStyle = 'rgba(124,230,239,.7)'; x.lineWidth = 6; x.strokeRect(3, 3, w - 6, h - 6);
      }, { repeat: false });
      if (felt) felt.material = new T.MeshStandardMaterial({ color: '#2a3558', roughness: 0.3, metalness: 0.35, emissive: '#ffffff', emissiveMap: gt, emissiveIntensity: 0.75, envMapIntensity: 1.2 });
      const Wd = tray.size[0], Dd = tray.size[1], o2 = G.shape.roundRect(Wd + 0.064, Dd + 0.064, 0.048), h2 = G.shape.roundRect(Wd + 0.04, Dd + 0.04, 0.036);
      o2.holes.push(new T.Path(h2.getPoints(10).reverse()));
      const lg = new T.ShapeGeometry(o2, 10); lg.rotateX(-PI / 2);
      const led = new T.Mesh(lg, new T.MeshBasicMaterial({ color: '#7ce6ef', toneMapped: false }));
      led.position.y = 0.0335; tray.add(led); W.trayLed = led;
    }
    const deck = TT.deck({ w: 0.05, h: 0.07, count: 26, back: TT.face.back({ tone: cfg.cardTone, accent: cfg.cardAccent, pattern: cfg.cardPattern }) });
    deck.position.set(0.15, W.H + 0.016, 0.0); deck.rotation.y = -0.25; W.root.add(deck); W.deck = deck;
  }
  function buildMisc() {
    const coin = new T.CylinderGeometry(0.2, 0.2, 0.06, 20), rim = new T.TorusGeometry(0.17, 0.018, 4, 20); rim.rotateX(PI / 2); rim.translate(0, 0.03, 0);
    W.coins = new T.InstancedMesh(T.mergeGeometries([coin.toNonIndexed(), rim.toNonIndexed()]), new T.MeshStandardMaterial({ color: '#e7bd58', metalness: 1, roughness: 0.22, envMapIntensity: 1.3 }), 32);
    W.coins.instanceMatrix.setUsage(35048); W.coins.frustumCulled = false; W.coins.count = 0; W.coins.castShadow = true; W.BG.add(W.coins);
    // 棋子落地時揚起的一撮：深海是沙和小泡泡、薔薇是暖色的灰、新霓市是青色的小火花
    const PF = { ocean: ['#e8f7f4', 'bubble'], rose: ['#ecd2b4', 'dust'], neon: ['#9feaff', 'dust'] }[W.wk] || ['#ffffff', 'dust'];
    W.puff = puffs(stage, PF[0], PF[1]); W.BG.add(W.puff.obj); W.fxs.push(W.puff);
    // 選取框（點格子時那一格四周的一圈光）
    const frame = (hw, hd) => {
      const o = G.shape.roundRect(hw * 2 + 0.2, hd * 2 + 0.2, 0.14), h = G.shape.roundRect(hw * 2 + 0.04, hd * 2 + 0.04, 0.08);
      o.holes.push(new T.Path(h.getPoints(8).reverse())); const g = new T.ShapeGeometry(o, 8); g.rotateX(-PI / 2); return g;
    };
    W.selGeo = [frame(0.48, 0.93), frame(0.93, 0.93)];
    W.sel = new T.Mesh(W.selGeo[0], new T.MeshBasicMaterial({ color: W.cfg.accent, transparent: true, opacity: 0.9, depthWrite: false, blending: T.AdditiveBlending }));
    W.sel.visible = false; W.sel.renderOrder = 3; W.BG.add(W.sel);
    // 擲骰前的可到達範圍：2～12 步的格子發光，越可能停的越亮；顏色＝那格對你是好是壞
    const mg = new T.PlaneGeometry(0.92, 1.82); mg.rotateX(-PI / 2);
    // 格子是淺色的，用相加的光看不出來：改成「淡色塊＋實心色框＋浮在格子上方的寶石標記」，寶石越大＝越可能停在那裡
    W.reach = new T.InstancedMesh(mg, new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false, fog: false }), 11);
    W.reachF = new T.InstancedMesh(W.selGeo[0], new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, fog: false }), 11);
    const pin = new T.OctahedronGeometry(0.2, 0); pin.scale(1, 1.7, 1); pin.translate(0, 0.34, 0);
    W.reachPin = new T.InstancedMesh(pin, new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, metalness: 0.05, flatShading: true, toneMapped: false, fog: false }), 11);
    [W.reach, W.reachF, W.reachPin].forEach((m) => { m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(33).fill(1), 3); m.instanceMatrix.setUsage(35048); m.frustumCulled = false; m.visible = false; m.renderOrder = 3; W.BG.add(m); });
    const anim = ANIM[W.wk]; if (anim) { const f = anim(W, stage); if (f) W.anim.push(stage.add((dt, t) => { if (W) f(dt, t); })); }
    W.anim.push(stage.add((dt, t) => {
      if (!W) return;
      if (W.ring.visible) { const k = 1 + Math.sin(t * 4) * 0.06; W.ring.scale.set(W.ring.userData.s * k, W.ring.userData.s * k, 1); W.ring.material.opacity = 0.55 + Math.sin(t * 4) * 0.3; }
      if (W.sel.visible) { const X = W.tiles[W.selI]; if (X) { W.sel.position.set(X.x, X.top + X.up + 0.01, X.z); W.sel.rotation.y = X.yaw; } W.sel.material.opacity = 0.55 + Math.sin(t * 5) * 0.25; }
      if (W.reach.visible && W.reachL) {                                    // 標記一波一波往前跳
        W.reachL.forEach((r, k) => {
          const X = W.tiles[r.i], b = Math.max(0, Math.sin(t * 4.2 - k * 0.55)), s2 = 0.75 + 0.75 * r.p;
          tmpM.compose(tmpV.set(X.x, X.top + X.up + 0.3 + b * 0.26, X.z), tmpQ.setFromAxisAngle(UP, t * 1.6 + k), tmpS.set(s2, s2 * (1 + b * 0.1), s2));
          W.reachPin.setMatrixAt(k, tmpM);
        });
        W.reachPin.instanceMatrix.needsUpdate = true;
        W.reachF.material.opacity = 0.78 + Math.sin(t * 4.2) * 0.17;
      }
      if (W.hints.visible) W.hints.material.opacity = 0.38 + Math.sin(t * 5) * 0.16;
      if (W.ghostM) {
        W.ghostT = Math.min(1, W.ghostT + dt * 2.2); const e = A.ease.outBack(W.ghostT), L = W.ghostM.userData.lot;
        W.ghostM.matrix.copy(lotMatrix(L, 1, (1 - e) * 0.25, 0.9 + 0.1 * e)); W.ghostM.matrixWorldNeedsUpdate = true;
        W.mats.ghost.opacity = 0.5 + Math.sin(t * 3.2) * 0.12; W.mats.ghost.emissiveIntensity = 0.55 + Math.sin(t * 3.2) * 0.2;
      }
    }));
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
      q.tile = p.pos; q.o.scale.setScalar(1); q.o.rotation.x = 0; q.o.rotation.z = 0;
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
    if (pid >= 0) { tmpM.compose(tmpV.set(X.x + Math.sin(X.yaw) * 0.8, X.top + X.up + 0.02, X.z + Math.cos(X.yaw) * 0.8), tmpQ.setFromAxisAngle(UP, X.yaw), tmpS.set(1, 1, 1)); W.bars.setMatrixAt(i, tmpM); W.bars.setColorAt(i, ownerColor(pid)); }
    else W.bars.setMatrixAt(i, tmpM.makeScale(0, 0, 0));
  }
  function setMort(i, on) {
    W.disp.mort[i] = on ? 1 : 0;
    const X = W.tiles[i];
    if (on) { tmpM.compose(tmpV.set(X.x, X.top + X.up + 0.008, X.z), tmpQ.setFromAxisAngle(UP, X.yaw), tmpS.set(1, 1, 1)); W.morts.setMatrixAt(i, tmpM); }
    else W.morts.setMatrixAt(i, tmpM.makeScale(0, 0, 0));
  }
  /** 城市發展：建築越多，燈越亮、魚越多、車越多 */
  function city(S) {
    if (!W) return;
    let lv = 0, own = 0; W.disp.lv.forEach((x, i) => { if (W.disp.own[i] >= 0) { own++; lv += x + 1; } });
    W.dev = clamp(lv / (W.lots.length * 2.2), 0, 1);
    const night = W.night || 0;
    W.glowK = (W.glowBase || 1) + W.dev * 0.5 + night * 0.5;
    // 窗燈：亮幾成（0–1）。新霓市看時段（白天只有零星幾扇、入夜一扇一扇亮起來）；另外兩個世界看夜色；城市越發展亮越多
    W.litT = W.wk === 'neon' ? clamp(NEON_SKY[W.part || 0].lit + W.dev * 0.12, 0, 1) : clamp(0.42 + W.dev * 0.3 + night * 0.4, 0, 1);
    if (!W.litOnce) { W.litOnce = true; W.mats.U.uLit.value = W.litT; W.mats.U.uGlow.value = W.glowK; }
    void own; void S;
  }

  /* ───── 選格子（道具指定目標）與點格子看資訊 ───── */
  api.hint = (list) => {
    if (!W) return;
    const Z = new T.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < W.n; i++) W.hints.setMatrixAt(i, Z);
    (list || []).forEach((i) => { const X = W.tiles[i]; if (!X) return; tmpM.compose(tmpV.set(X.x, X.top + X.up + 0.012, X.z), tmpQ.setFromAxisAngle(UP, X.yaw), tmpS.set(X.corner ? 2 : 1, 1, 1)); W.hints.setMatrixAt(i, tmpM); });
    W.hints.instanceMatrix.needsUpdate = true; W.hints.visible = !!(list && list.length);
  };
  /** 螢幕上一點對到哪一格（或哪一棟建築）。先用射線；沒打中就放寬到「手指大小」：離格子邊緣 22px 內都算 */
  function pickAt(e) {
    if (!W || !W.face || !W.blds) return null;
    const sets = W.blds.filter(Boolean).concat(W.flags), hit = e.pick([W.face, ...W.tileMeshes, ...sets.flatMap((b) => b.ms)]);
    if (hit) {
      if (hit.object === W.face) return { k: 'tile', i: W.faceTile[Math.floor(hit.faceIndex / 2)] };
      if (hit.object.userData.tile) return { k: 'tile', i: hit.object.userData.tile[hit.instanceId] };
      const set = hit.object.userData.set, slot = set && set.slots ? set.slots[hit.instanceId] : null;
      if (slot != null && W.lots[slot]) return { k: 'bld', i: W.lots[slot].i, slot };
    }
    const y0 = W.BG.localToWorld(tmpV.set(0, 0.2, 0)).y, p = stage.pointOnPlane(e.x, e.y, y0);
    if (!p) return null;
    const dist = cam.position.distanceTo(p), tol = clamp(22 * 2 * dist * Math.tan(cam.fov * D2R / 2) / Math.max(1, stage.height) / W.u, 0.04, 0.7);
    const l = W.BG.worldToLocal(p.clone());
    let best = -1, bd = 1e9;
    W.tiles.forEach((X, i) => {
      const cs = Math.cos(X.yaw), sn = Math.sin(X.yaw), dx = l.x - X.x, dz = l.z - X.z, lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
      const d = Math.hypot(Math.max(0, Math.abs(lx) - (X.corner ? 0.93 : 0.48)), Math.max(0, Math.abs(lz) - 0.93));
      if (d < bd) { bd = d; best = i; }
    });
    if (best >= 0 && bd <= tol) return { k: 'tile', i: best };
    let bs = -1; bd = 1e9;
    W.lots.forEach((L, sl) => { if (W.bstate[sl].own < 0) return; const d = Math.hypot(l.x - L.x, l.z - L.z); if (d < bd) { bd = d; bs = sl; } });
    if (bs >= 0 && bd < 0.6 + tol) return { k: 'bld', i: W.lots[bs].i, slot: bs };
    return null;
  }
  /** 點到建築：那棟樓彈一下（壓扁再長回來）＋一圈光 */
  function bldReact(slot) {
    const st = W.bstate[slot]; if (!st || st.own < 0) return;
    if (st.bqT) st.bqT.cancel();
    const o = { k: 0 };
    st.bqT = A.tween(o, { k: 1 }, sp(620), { ease: 'linear', onUpdate: () => { const k = o.k; st.bq = Math.sin(k * PI * 2.5) * 0.1 * (1 - k); drawLot(slot); } });
    st.bqT.then(() => { st.bq = 0; drawLot(slot); });
    sparkle(lotWorld(W.lots[slot].i), colorOf(st.own), 1.2);
    if (api.onSound) api.onSound('tap');
  }
  let lastTap = { t: 0, x: 0, y: 0 }, held = -1;
  stage.on('tap', (e) => {
    if (!W) return;
    const h = pickAt(e), now = performance.now();
    if (h) {
      lastTap.t = 0;
      if (h.k === 'bld') bldReact(h.slot);
      if (api.onTile) api.onTile(h.i, e); else api.select(h.i);
      return;
    }
    // 空白處點兩下：拉到總覽；已經在總覽就回到目前的棋子
    if (now - lastTap.t < 360 && Math.hypot(e.x - lastTap.x, e.y - lastTap.y) < 44) {
      lastTap.t = 0; touchedAt = 0;
      const far = W.ovDist && rig.pose().dist > W.ovDist * 0.8;
      if (far && api.view === 'follow' && W.pawns && W.pawns[W.cur] && W.pawns[W.cur].o.visible) focusPawn(W.cur, 900); else overview(api.view === 'top' ? 'top' : 'tilt', 900);
      return;
    }
    lastTap = { t: now, x: e.x, y: e.y };
  });
  // 長按格子：格子浮起來、四周亮一圈（手指還按著就有回饋），放開才打開資訊；按著拖走就算了
  stage.on('hold', (e) => {
    if (!W) return;
    const h = pickAt(e); if (!h) return;
    held = h.i; liftTile(h.i, true); selFrame(h.i);
    if (h.k === 'bld') bldReact(h.slot);
    try { if (navigator.vibrate) navigator.vibrate(8); } catch (er) { /* 略過 */ }
  });
  stage.on('holdend', (e) => {
    if (held < 0 || !W) return;
    const i = held; held = -1;
    if (api.onTile) api.onTile(i, e); else api.select(i);
  });
  function holdCancel() {
    if (held < 0 || !W) return;
    const i = held; held = -1;
    if (W.selI !== i) { liftTile(i, false); if (W.selI < 0) W.sel.visible = false; else selFrame(W.selI); }
  }
  function selFrame(i) { const X = W.tiles[i]; if (!X) return; W.sel.geometry = W.selGeo[X.corner ? 1 : 0]; W.sel.material.color.set(W.cfg.accent); W.sel.userData.i = i; W.sel.visible = true; }
  /** 選一格（資訊卡打開時）：那格浮起、四周一圈光、鏡頭拉過去（地產的話連後面的建築一起框進來）；select(-1) 放下 */
  api.select = (i, opt) => {
    if (!W) return;
    opt = opt || {};
    i = i == null ? -1 : i;
    if (W.selI >= 0 && W.selI !== i) liftTile(W.selI, false);
    W.selI = i;
    if (i < 0 || !W.tiles[i]) { W.sel.visible = false; W.selI = -1; return; }
    liftTile(i, true); selFrame(i);
    if (opt.focus !== false) {
      // 正在預覽要蓋的建築（買地／加蓋前）：拉得更近、更偏向地塊，鬼影才看得清楚
      const X = W.tiles[i], g = !!(W.ghostM && X.lot), w = g ? 0.5 : 0.6;
      const c = X.lot ? new T.Vector3(X.x * w + X.lot.x * (1 - w), X.top, X.z * w + X.lot.z * (1 - w)) : new T.Vector3(X.x, X.top, X.z);
      touchedAt = 0;
      return focusAt(W.BG.localToWorld(c), rB(X.lot ? (g ? 0.155 : 0.21) : 0.17), opt.ms == null ? 760 : opt.ms, 0.92, null, true);
    }
  };
  api.focusTile = (i, ms) => api.select(i, { ms });
  /** 擲骰前：可能停的格子（2～12 步）發光，越可能停的越亮，一波一波往前推。
      顏色：別人的地＝紅（要付錢）、自己的＝綠、沒人買的地＝主題色、其他格子＝金 */
  const WAYS = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1];
  api.preview = (pid) => {
    if (!W || !W.reach) return;
    const q = pid != null && pid >= 0 && W.pawns ? W.pawns[pid] : null;
    if (!q || !q.o.visible || q.tile < 0) { W.reach.visible = W.reachF.visible = W.reachPin.visible = false; W.reachL = null; return; }
    const own = W.disp.own, L = [];
    for (let s2 = 2; s2 <= 12; s2++) {
      const i = (q.tile + s2) % W.n, X = W.tiles[i], t = W.w.board[i];
      // 金＝機會／命運等特殊格、藍＝沒人買的地、綠＝自己的、紅＝別人的（要付過路費）
      const c = new T.Color(t.t !== 'land' ? '#ffc94a' : own[i] < 0 ? '#3fb6ff' : own[i] === pid ? '#3ed16a' : '#ff4f5e');
      tmpM.compose(tmpV.set(X.x, X.top + X.up + 0.014, X.z), tmpQ.setFromAxisAngle(UP, X.yaw), tmpS.set(X.corner ? 2 : 1, 1, 1));
      W.reach.setMatrixAt(L.length, tmpM); W.reach.setColorAt(L.length, c);
      tmpM.compose(tmpV.set(X.x, X.top + X.up + 0.018, X.z), tmpQ.setFromAxisAngle(UP, X.yaw), tmpS.set(X.corner ? 1.9 : 1, 1, X.corner ? 0.99 : 1));
      W.reachF.setMatrixAt(L.length, tmpM); W.reachF.setColorAt(L.length, c); W.reachPin.setColorAt(L.length, c); L.push({ i, c, p: WAYS[s2] / 6 });
    }
    [W.reach, W.reachF, W.reachPin].forEach((m) => { m.count = L.length; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.visible = true; });
    W.reachL = L;
  };
  api.ghost = (i, lv, pid) => ghost(i, lv, pid);
  /** 各級建築的小縮圖（資訊卡用）：用同一個渲染器畫到小畫布上，一個世界只畫一次 */
  api.thumbs = () => {
    if (!W) return Promise.resolve([]);
    if (!W.thumbs) {
      const wk = W.wk;
      W.thumbs = new Promise((res) => requestAnimationFrame(() => setTimeout(() => {
        try { res(W && W.wk === wk ? makeThumbs() : []); } catch (e) { console.warn('[tycoon-3d] 縮圖失敗', e && e.message); res([]); }
      }, 0)));
    }
    return W.thumbs;
  };
  function makeThumbs() {
    const r = stage.renderer, PX = 160, rt = new T.WebGLRenderTarget(PX, PX);
    rt.texture.colorSpace = T.SRGBColorSpace;
    const sc = new T.Scene(); sc.environment = stage.scene.environment; sc.environmentIntensity = 0.9;
    const hemi = new T.HemisphereLight('#ffffff', '#5a5f6a', 1.5), key = new T.DirectionalLight('#fff4e6', 2.4); key.position.set(-1, 2, 1.4);
    sc.add(hemi, key);
    const c2 = new T.PerspectiveCamera(30, 1, 0.05, 50), out = [], buf = new Uint8Array(PX * PX * 4), col = new T.Color(W.cfg.accent);
    const prevRT = r.getRenderTarget(), prevClear = r.getClearColor(new T.Color()), prevA = r.getClearAlpha();
    const cv = document.createElement('canvas'); cv.width = cv.height = PX; const x = cv.getContext('2d'), img = x.createImageData(PX, PX);
    W.cfg.lv.forEach((nm, lv) => {
      const geos = W.bldGeo[lv] || W.flagGeo, g = new T.Group(), ms = [];
      CLS.forEach((cl) => {
        if (!geos[cl]) return;
        const m = new T.InstancedMesh(geos[cl], W.mats[cl], 1); m.setMatrixAt(0, new T.Matrix4());
        m.instanceColor = new T.InstancedBufferAttribute(new Float32Array([col.r, col.g, col.b]), 3); m.frustumCulled = false; g.add(m); ms.push(m);
      });
      sc.add(g);
      const box = new T.Box3(); ms.forEach((m) => { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); });
      const sz = box.getSize(new T.Vector3()), ctr = box.getCenter(new T.Vector3()), rad = Math.max(sz.x, sz.y, sz.z) * 0.6 + 0.05, d = rad / Math.sin(15 * D2R);
      c2.position.set(ctr.x + d * 0.5, ctr.y + d * 0.42, ctr.z + d * 0.76); c2.lookAt(ctr); c2.updateMatrixWorld();
      r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(); r.render(sc, c2);
      r.readRenderTargetPixels(rt, 0, 0, PX, PX, buf);
      for (let yy = 0; yy < PX; yy++) img.data.set(buf.subarray((PX - 1 - yy) * PX * 4, (PX - yy) * PX * 4), yy * PX * 4);
      x.clearRect(0, 0, PX, PX); x.putImageData(img, 0, 0);
      out.push(cv.toDataURL('image/png'));
      sc.remove(g); ms.forEach((m) => m.dispose());
    });
    r.setRenderTarget(prevRT); r.setClearColor(prevClear, prevA); rt.dispose();
    return out;
  }
  function tileWorld(i) { const X = W.tiles[i]; return W.BG.localToWorld(new T.Vector3(X.x, X.top, X.z)); }
  function lotWorld(i) { const L = W.tiles[i].lot; return W.BG.localToWorld(new T.Vector3(L.x, 0.4, L.z)); }
  function pawnWorld(pid) { const q = W.pawns[pid]; return q ? q.o.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 0.05, 0)) : new T.Vector3(0, W.top, 0); }
  function focusPawn(pid, ms) { if (!W || !W.pawns[pid] || !W.pawns[pid].o.visible) return overview('tilt', ms); ctl.on = false; return rig.flyTo(followPose(pawnWorld(pid)), ms == null ? 800 : ms, { ease: CAM_EASE }); }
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

  /** 跳一格：蓄力（壓扁）→ 起跳（拉長）→ 空中 → 落地（壓扁、回彈）。first＝第一跳蓄力久一點；last＝最後一跳落得重、揚起一撮灰 */
  function hop(q, to, ms, h, first, last) {
    const a = q.o.position.clone(), b = to.clone(), o = { t: 0 }, yaw0 = q.o.rotation.y;
    const far = Math.abs(b.x - a.x) + Math.abs(b.z - a.z) > 1e-4, dy = Math.atan2(b.x - a.x, b.z - a.z);
    const yaw1 = far ? yaw0 + Math.atan2(Math.sin(dy - yaw0), Math.cos(dy - yaw0)) : yaw0;
    const pre = first ? 0.24 : 0.1, land = last ? 0.32 : 0.18, fly = 1 - pre - land, S1 = first ? 0.2 : 0.1, S2 = last ? 0.26 : 0.13;
    let puffed = false;
    return A.tween(o, { t: 1 }, ms, { ease: 'linear', onUpdate: () => {
      const t = o.t; let sy = 1, y = 0, k = 0;
      if (t < pre) sy = 1 - S1 * Math.sin(t / pre * PI / 2);
      else if (t < pre + fly) {
        const u = (t - pre) / fly; k = 0.5 - 0.5 * Math.cos(u * PI); y = h * 4 * u * (1 - u);
        sy = 1 - S1 * Math.max(0, 1 - u * 6) + 0.15 * Math.abs(Math.cos(u * PI));    // 剛離地時從壓扁彈成拉長，最高點恢復圓
      } else {
        const u = (t - pre - fly) / land; k = 1;
        sy = 1 - S2 * Math.sin(u * PI) * (1 - u) - 0.07 * Math.sin(u * PI * 2) * u;   // 壓扁再微微拉長回來
        if (!puffed) { puffed = true; if (W && W.puff) W.puff.burst(b, last ? 8 : 3, last ? 0.9 : 0.5, last ? 0.5 : 0.3); }
      }
      q.o.position.lerpVectors(a, b, k); q.o.position.y += y;
      const sx = 1 / Math.sqrt(Math.max(0.5, sy)); q.o.scale.set(sx, sy, sx);
      q.o.rotation.y = yaw0 + (yaw1 - yaw0) * Math.min(1, t / (pre + fly * 0.5));
    } }).then((r) => { q.o.position.copy(b); q.o.scale.set(1, 1, 1); q.o.rotation.y = yaw1; return r; });
  }
  async function moveAnim(e) {
    const q = W.pawns[e.pid]; if (!q) return;
    q.o.visible = true;
    const n = W.n, from = q.tile >= 0 ? q.tile : e.from, to = e.to;
    ringAt(-1); api.preview(null);
    if (e.kind === 'walk' || e.kind === 'back') {
      const dir = e.kind === 'back' || e.steps < 0 ? -1 : 1, steps = Math.abs(e.steps) || ((to - from) * dir + n) % n, pts = [];
      for (let s = 1, i = from; s <= steps; s++) { i = (i + dir + n) % n; pts.push(slotPos(i, 0, 1)); }
      q.tile = -1; q.base = 0.92; settle(sp(200));
      let th = sideTheta(pawnWorld(e.pid));
      if (auto()) followPawn(e.pid, null, 4.5, sp(500));
      const per = sp(steps > 10 ? 200 : 270);
      for (let k = 0; k < pts.length; k++) {
        const first = k === 0, last = k === pts.length - 1;
        await hop(q, pts[k], per * (first ? 1.3 : last ? 1.45 : 1), last ? 0.62 : 0.5, first, last);
        if (!W) return;
        if (api.onSound) api.onSound('step');
        if (!auto()) continue;
        const wp = pawnWorld(e.pid), t2 = sideTheta(wp);
        if (Math.abs(Math.atan2(Math.sin(t2 - th), Math.cos(t2 - th))) > 0.3) { th = t2; followPawn(e.pid, null, 4.5, sp(900)); }
      }
      stopFollow();
    } else {
      // 搭車／密道／傳送：飛過去（落地一樣會壓扁、揚灰）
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
        await TT.move(q.o, { pos: p.clone().add(new T.Vector3(0, 0.3, 0)), ms: sp(560), ease: 'out' });
        await hop(q, p, sp(300), 0.05, false, true);
        stopFollow();
      }
    }
    q.tile = to; settle(sp(220));
    ringAt(to, colorOf(e.pid));
    if (auto()) { const wp = pawnWorld(e.pid); wp.y = W.top; ctl.on = false; rig.flyTo(followPose(wp), sp(620), { ease: CAM_EASE }); }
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
    const hfree = (stage.height - insets.top - insets.bottom) / Math.max(1, stage.height), wfree = (stage.width - insets.left - insets.right) / Math.max(1, stage.width);
    p.addScaledVector(up, -(insets.top - insets.bottom) / 2 / Math.max(1, stage.height) * hv);
    return { p, q, s: Math.min(0.52 * hv * hfree / ch, 0.6 * wv * wfree / cw) };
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
    api.ghost(null);
    const slot = W.tiles[e.i].lot.slot, st = W.bstate[slot], hasB = !!W.blds[0]; st.own = e.pid; st.lv = 0; st.f = 0;
    if (hasB) { st.s = 0.02; st.y = -0.1; }
    drawLot(slot);
    if (auto()) focusAt(lotWorld(e.i), rB(0.2), sp(600), 0.95, null, true);
    const deed = deedFace(e.i), card = TT.card({ w: 0.05, h: 0.07, front: deed, back: TT.face.back({ tone: W.cfg.cardTone, accent: W.cfg.cardAccent, pattern: W.cfg.cardPattern }) });
    const flagP = hasB ? A.tween(st, { s: 1, y: 0 }, sp(760), { ease: 'outBack', delay: sp(200), onUpdate: () => drawLot(slot) })
      : A.tween(st, { f: 1 }, sp(700), { ease: 'outBack', delay: sp(200), onUpdate: () => drawLot(slot) });
    sparkle(tileWorld(e.i), colorOf(e.pid));
    await showCard(card, tileWorld(e.i), null, e.pid, 900, deed);
    await flagP;
  }
  /** 蓋房：零件一段一段組起來——地基從地面長出來、牆一層層落下、屋頂蓋上、招牌最後落定，每段落地都揚一點灰 */
  async function buildAnim(e) {
    const slot = W.tiles[e.i].lot.slot, st = W.bstate[slot], to = e.lv, lot = W.lots[slot];
    st.own = e.pid; api.ghost(null);
    if (auto()) focusAt(lotWorld(e.i), rB(0.16), sp(600), 0.85, null, true);
    await wait(sp(250));
    const top = to >= (W.cfg.lv.length - 1);
    if (st.lv >= 0 && W.blds[st.lv] && st.lv !== to) {     // 舊的縮下去
      const s0 = { s: st.s };
      await A.tween(s0, { s: 0.02 }, sp(top ? 420 : 260), { ease: 'in', onUpdate: () => { st.s = s0.s; drawLot(slot); } });
    } else if ((st.lv < 0 || !W.blds[st.lv]) && st.f > 0.01) {
      const s0 = { f: st.f };
      await A.tween(s0, { f: 0 }, sp(200), { ease: 'in', onUpdate: () => { st.f = s0.f; drawLot(slot); } });
    }
    W.disp.lv[e.i] = to;
    if (api.onSound) api.onSound('build', to);
    sparkle(lotWorld(e.i), colorOf(e.pid), top ? 2 : 1);
    const parts = W.blds[to] ? stageGeo(to) : [];
    if (!parts.length || W3D.reduced || api.speed >= 3) {
      st.lv = to; st.s = 0.02; st.y = -0.2; st.hide = false; drawLot(slot);
      await A.tween(st, { s: 1, y: 0 }, sp(top ? 900 : 620), { ease: 'outBack', onUpdate: () => drawLot(slot) });
    } else {
      st.lv = to; st.hide = true; drawLot(slot);
      const c = ownerColor(e.pid).clone(), I = new T.Matrix4();
      const pieces = parts.map((geos) => {
        if (!geos.opaque && !geos.glass) return null;
        const g = new T.Group(); g.matrixAutoUpdate = false; g.visible = false;
        CLS.forEach((cl) => {
          if (!geos[cl]) return;
          const m = new T.InstancedMesh(geos[cl], W.mats[cl], 1); m.setMatrixAt(0, I);
          m.instanceColor = new T.InstancedBufferAttribute(new Float32Array([c.r, c.g, c.b]), 3);
          m.castShadow = cl === 'opaque'; m.receiveShadow = true; m.frustumCulled = false; if (cl === 'glass') m.renderOrder = 1; g.add(m);
        });
        W.BG.add(g); return g;
      });
      const GAP = sp(top ? 320 : 250), DROP = sp(top ? 560 : 440), H0 = 1.6;
      const one = (g, s2) => wait(GAP * s2).then(() => {
        if (!g || !W) return null;
        g.visible = true;
        const o = { k: 0 }; let landed = false;
        return A.tween(o, { k: 1 }, s2 ? DROP : DROP * 1.15, { ease: 'linear', onUpdate: () => {
          const k = o.k; let y = 0, sy = 1, sx = 1;
          if (s2 === 0) { const e2 = A.ease.outBack(k); sy = Math.max(0.02, e2); sx = 1 + (1 - Math.min(1, k * 1.4)) * 0.08; }        // 地基：從地面長出來
          else if (k < 0.62) { const u = k / 0.62; y = H0 * (1 - u * u); }                                                                 // 其他：像被放下來一樣加速落下
          else { const u = (k - 0.62) / 0.38; y = Math.sin(u * PI) * 0.07 * (1 - u); if (!landed) { landed = true; if (W.puff) W.puff.burst(new T.Vector3(lot.x, 0.05, lot.z), 4, 0.7, 0.35); if (api.onSound) api.onSound('step'); } }
          g.matrix.copy(lotMatrix(lot, 1, y, sy, sx)); g.matrixWorldNeedsUpdate = true;
        } });
      });
      await Promise.all(pieces.map(one));
      if (top && !W3D.reduced) rig.shake(0.006, 260);
      st.s = 1; st.y = 0; st.hide = false; drawLot(slot);
      if (W && W.lotsDirty) drawLots();
      pieces.forEach((g) => { if (!g) return; W.BG.remove(g); g.children.forEach((m) => m.dispose()); });
    }
    if (top && !W3D.reduced && !parts.length) rig.shake(0.006, 260);
    city();
    await wait(sp(160));
  }
  /* ───── 收租：一張立體帳單從付錢的人身上飛出來、送到鏡頭前、「已付」章蓋下去，再飛向收錢的人，金幣跟在後面 ───── */
  function billFace(e) {
    const w = W.w, t = w.board[e.i] || {}, d = w.districts[t.d] || { color: W.cfg.accent, name: '' }, cfg = W.cfg;
    const P = W.players || [], a = P[e.pid] || {}, b = P[e.to] || {};
    return TT.face.card({
      key: 'bill:' + W.wk + ':' + e.i + ':' + e.n + ':' + e.pid + ':' + e.to + (window.YWHans && window.YWHans.on ? ':s' : ''), tone: 'ivory',
      draw: (x, Wd, H) => {
        x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillStyle = d.color; rr(x, 44, 44, Wd - 88, 118, 18); x.fill();
        x.fillStyle = 'rgba(255,255,255,.35)'; rr(x, 56, 52, Wd - 112, 12, 6); x.fill();
        x.fillStyle = '#fff'; x.font = '700 30px ' + cfg.font; x.fillText(hans('過路費帳單'), Wd / 2, 92);
        x.font = '600 20px ' + cfg.num; x.globalAlpha = 0.8; x.fillText('RENT · ' + hans(d.name || ''), Wd / 2, 132); x.globalAlpha = 1;
        x.fillStyle = '#1b2230'; fitFont(x, hans(t.name || ''), 52, Wd - 120, '700', cfg.font); x.fillText(hans(t.name || ''), Wd / 2, 226);
        x.strokeStyle = 'rgba(27,34,48,.25)'; x.setLineDash([10, 8]); x.lineWidth = 2; x.beginPath(); x.moveTo(64, 276); x.lineTo(Wd - 64, 276); x.stroke(); x.setLineDash([]);
        x.font = '600 26px ' + cfg.font; x.textAlign = 'left'; x.fillStyle = 'rgba(27,34,48,.6)';
        x.fillText(hans('付款'), 72, 326); x.fillText(hans('收款'), 72, 376);
        x.textAlign = 'right'; x.fillStyle = '#1b2230';
        x.fillText(hans(a.name || ''), Wd - 72, 326); x.fillText(hans(b.name || ''), Wd - 72, 376);
        [[a.color, 326], [b.color, 376]].forEach(([c, y]) => { x.fillStyle = c || '#888'; x.beginPath(); x.arc(150, y, 9, 0, TAU); x.fill(); });
        x.textAlign = 'center'; x.fillStyle = 'rgba(27,34,48,.08)'; rr(x, 64, 420, Wd - 128, 130, 18); x.fill();
        x.fillStyle = '#1b2230'; fitFont(x, $n(e.n), 84, Wd - 160, '800', cfg.num); x.fillText($n(e.n), Wd / 2, 488);
        x.strokeStyle = 'rgba(27,34,48,.25)'; x.setLineDash([3, 9]); x.lineWidth = 3; x.beginPath(); x.moveTo(40, H - 104); x.lineTo(Wd - 40, H - 104); x.stroke(); x.setLineDash([]);
        x.fillStyle = 'rgba(27,34,48,.45)'; x.font = '600 20px ' + cfg.num; x.fillText('No. ' + String(1000 + ((e.i * 37 + e.n) % 9000)), Wd / 2, H - 66);
      }
    });
  }
  function stampTex() {
    return W3D.assets.canvasTex('ty-stamp', 256, 256, (x, w) => {
      const c = w / 2, col = 'rgba(206,38,52,.92)';
      x.translate(c, c); x.rotate(-0.22); x.translate(-c, -c);
      x.strokeStyle = col; x.lineWidth = 12; x.beginPath(); x.arc(c, c, c - 14, 0, TAU); x.stroke();
      x.lineWidth = 4; x.beginPath(); x.arc(c, c, c - 32, 0, TAU); x.stroke();
      x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '900 64px "Noto Sans TC",system-ui,sans-serif'; x.fillText(hans('已付'), c, c - 8);
      x.font = '800 26px system-ui,sans-serif'; x.fillText('PAID', c, c + 46);
      // 印泥不均：擦掉一些小點
      x.globalCompositeOperation = 'destination-out'; const r = U.rng(3);
      for (let i = 0; i < 140; i++) { x.globalAlpha = 0.3 + r() * 0.5; x.beginPath(); x.arc(r() * w, r() * w, 1 + r() * 3, 0, TAU); x.fill(); }
      x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    }, { repeat: false });
  }
  /** 金幣沿弧線從 pa 飛到 pb（BG 座標），一枚接一枚 */
  function coinArc(pa, pb, N, ms) {
    const st = { t: 0 }, arc = 2 + pa.distanceTo(pb) * 0.12;
    W.coins.count = N;
    return A.tween(st, { t: 1 }, ms, {
      ease: 'linear', onUpdate: () => {
        for (let c = 0; c < N; c++) {
          const tt = clamp((st.t * (1 + N * 0.06) - c * 0.06), 0, 1), k = A.ease.inOut(tt);
          tmpV.lerpVectors(pa, pb, k); tmpV.y += Math.sin(k * PI) * arc;
          tmpM.compose(tmpV, tmpQ.setFromAxisAngle(tmpS.set(1, 0, 0.3).normalize(), tt * 9 + c), tmpS.setScalar(tt <= 0 || tt >= 1 ? 0 : 1));
          W.coins.setMatrixAt(c, tmpM);
        }
        W.coins.instanceMatrix.needsUpdate = true;
      }
    }).then(() => { if (W) W.coins.count = 0; });
  }
  async function rentAnim(e) {
    if (e.w !== W.wk && e.w) { api.float(e.pid, '−$' + e.n.toLocaleString('en-US'), 'ty-f-minus'); return; }
    const a = W.pawns[e.pid], b = W.pawns[e.to];
    const pa = a && a.o.visible ? a.o.position.clone() : W.BG.worldToLocal(seatPos(e.pid)), pb = b && b.o.visible ? b.o.position.clone() : W.BG.worldToLocal(seatPos(e.to));
    pa.y += 0.6; pb.y += 0.6;
    const N = clamp(Math.round(Math.log2(e.n / 100 + 1) * 2), 3, 14);
    api.float(e.pid, '−$' + e.n.toLocaleString('en-US'), 'ty-f-minus');
    if (W3D.reduced || api.speed >= 3 || e.i == null) {
      if (api.onSound) api.onSound('coin');
      await coinArc(pa, pb, N, sp(900 + N * 40));
    } else {
      const face = billFace(e), bill = TT.card({ w: 0.05, h: 0.07, front: face, back: TT.face.back({ tone: W.cfg.cardTone, accent: W.cfg.cardAccent, pattern: W.cfg.cardPattern }), faceUp: true });
      bill.position.copy(W.BG.localToWorld(pa.clone())); bill.scale.setScalar(0.15); stage.scene.add(bill);
      const dist = Math.max(0.12, Math.min(0.45, rig.pose().dist * 0.3)), pose = presentPose(dist, bill.w, bill.h);
      await TT.move(bill, { pos: pose.p, quat: pose.q, scale: pose.s, ms: sp(560), ease: 'outCubic' });
      // 蓋章：從上面壓下來、紙跟著一震
      const sg = new T.PlaneGeometry(bill.w * 0.5, bill.w * 0.5); sg.rotateX(-PI / 2);
      const sm = new T.MeshBasicMaterial({ map: stampTex(), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false });
      const stamp = new T.Mesh(sg, sm); stamp.position.set(bill.w * 0.24, bill.thickness + 0.0004, bill.h * 0.3); stamp.rotation.y = 0.3; stamp.scale.setScalar(2.4);
      bill.mesh.parent.add(stamp);
      await wait(sp(260));
      const so = { k: 0 };
      await A.tween(so, { k: 1 }, sp(170), { ease: 'in', onUpdate: () => { stamp.scale.setScalar(2.4 - 1.4 * so.k); sm.opacity = so.k * 0.95; } });
      if (api.onSound) api.onSound('dice', 0.5);
      const s0 = bill.scale.x, bo = { k: 0 };
      await A.tween(bo, { k: 1 }, sp(220), { ease: 'linear', onUpdate: () => bill.scale.setScalar(s0 * (1 - Math.sin(bo.k * PI) * 0.06)) });
      await wait(sp(420));
      if (api.onSound) api.onSound('coin');
      await Promise.all([TT.move(bill, { pos: W.BG.localToWorld(pb.clone()), scale: 0.12, ms: sp(700), ease: 'in' }), coinArc(pa, pb, N, sp(820 + N * 40))]);
      stage.remove(bill); sg.dispose(); sm.dispose(); dropFace(face);
    }
    api.float(e.to, '+$' + e.n.toLocaleString('en-US'), 'ty-f-plus');
  }
  /* ───── 交易：棋盤中央升起一張小桌子（骰盤先沉下去讓位），兩邊的地契與現金放上桌，成交後各自飛回新主人 ───── */
  function tradeTable() {
    if (W.tradeT) return W.tradeT;
    const st = { rose: ['#5a2b1f', '#c9a35a', 0.05], ocean: ['#e2ecec', '#c9a35a', 0.05], neon: ['#1b2232', '#dfe6ee', 0.45] }[W.wk] || ['#5a2b1f', '#c9a35a', 0.05];
    const g = new T.Group(), topM = new T.MeshStandardMaterial({ color: st[0], roughness: 0.32, metalness: st[2] }), trimM = new T.MeshStandardMaterial({ color: st[1], roughness: 0.24, metalness: 1 });
    const part = (geo, m, y) => { const o = new T.Mesh(geo, m); o.position.y = y; o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
    part(new T.CylinderGeometry(0.118, 0.112, 0.008, 48), topM, 0.05);
    const rim = part(new T.TorusGeometry(0.117, 0.0028, 6, 56), trimM, 0.054); rim.rotation.x = PI / 2;
    const felt = part(new T.CircleGeometry(0.104, 48), new T.MeshStandardMaterial({ color: W.cfg.felt, roughness: 0.95 }), 0.0542); felt.rotation.x = -PI / 2;
    part(new T.CylinderGeometry(0.011, 0.017, 0.048, 14), trimM, 0.025);
    part(new T.CylinderGeometry(0.045, 0.055, 0.006, 28), trimM, 0.003);
    g.visible = false; g.position.set(0, W.H + 0.014 + 0.012 * W.u, 0); stage.scene.add(g); W.tradeT = g; g.userData.y0 = g.position.y;
    return g;
  }
  async function tradeAnim(e) {
    const offer = e.offer || {}, moves = [];
    ((offer.give && offer.give.lands) || []).forEach((L) => moves.push([L, e.to, -1]));
    ((offer.get && offer.get.lands) || []).forEach((L) => moves.push([L, e.from, 1]));
    const finish = () => moves.forEach(([L, to]) => { if (L.w !== W.wk) return; setOwn(L.i, to); const slot = W.tiles[L.i].lot.slot; W.bstate[slot].own = to; drawLot(slot); });
    if (W3D.reduced || api.speed >= 3) { finish(); W.bars.instanceMatrix.needsUpdate = true; W.bars.instanceColor.needsUpdate = true; return; }
    const tb = tradeTable(), y0 = tb.userData.y0, top = y0 + 0.055, tray = W.tray, ty0 = tray.position.y;
    if (auto()) focusAt(new T.Vector3(0, top, 0), 0.2, sp(700), 1.0, rig.pose().azimuth);
    // 骰盤沉下去、桌子升上來
    const k = { t: 0 }; tb.visible = true; tb.position.y = y0 - 0.07; tb.scale.setScalar(0.85);
    await A.tween(k, { t: 1 }, sp(700), { ease: 'linear', onUpdate: () => {
      const a = clamp(k.t / 0.4, 0, 1), b = clamp((k.t - 0.3) / 0.7, 0, 1), eb = A.ease.outBack(b);
      tray.position.y = ty0 - 0.07 * a * a; tb.position.y = y0 - 0.07 * (1 - eb); tb.scale.setScalar(0.85 + 0.15 * eb);
    } });
    if (W.puff) W.puff.burst(new T.Vector3(0, 0.05, 0), 8, 1.2, 0.4);
    // 地契：給的放左邊、拿的放右邊；現金：一疊金幣
    const cards = [], sideN = { '-1': 0, 1: 0 };
    moves.slice(0, 6).forEach(([L, to, side]) => {
      if (L.w !== W.wk) return;
      const deed = deedFace(L.i), card = TT.card({ w: 0.05, h: 0.07, front: deed, back: TT.face.back({ tone: W.cfg.cardTone, accent: W.cfg.cardAccent }), faceUp: true });
      card.position.copy(tileWorld(L.i)); card.scale.setScalar(0.6); stage.scene.add(card);
      const j = sideN[side]++;
      cards.push({ card, to, deed, pos: new T.Vector3(side * 0.04 + j * 0.006 * side, top + 0.001 + j * 0.0035, -0.008 + j * 0.012), yaw: side * 0.12 + (j - 1) * 0.08 });
    });
    const cash = [[offer.give && offer.give.cash, -1, e.to], [offer.get && offer.get.cash, 1, e.from]].filter(([n]) => n > 0).map(([n, side, to]) => {
      const s = TT.stack({ color: '#e7bd58', edge: '#b8862e', count: clamp(Math.ceil(n / 1500), 2, 10), radius: 0.0105, height: 0.0026 });
      s.position.set(side * 0.075, top, 0.045); s.scale.setScalar(0.01); stage.scene.add(s);
      return { s, n, side, to };
    });
    await Promise.all(cards.map((c, k2) => wait(sp(110 * k2)).then(() => TT.move(c.card, { pos: c.pos, yaw: c.yaw, scale: 1, ms: sp(620), arc: 0.06 }))).concat(
      cash.map((c) => TT.move(c.s, { scale: 1, ms: sp(420), ease: 'outBack' }).then(() => floatAt(c.s.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 0.03, 0)), $n(c.n), 'ty-f-plus', 1200)))));
    await wait(sp(380));
    floatAt(new T.Vector3(0, top + 0.06, 0), hans('成交'), 'ty-f-dice', 1200);
    sparkle(new T.Vector3(0, top + 0.02, 0), W.cfg.accent, 1.6);
    if (api.onSound) api.onSound('build', 1);
    await wait(sp(520));
    await Promise.all(cards.map((c) => TT.move(c.card, { pos: seatPos(c.to), scale: 0.3, ms: sp(650), arc: 0.08 })).concat(
      cash.map((c) => TT.move(c.s, { pos: seatPos(c.to), scale: 0.3, ms: sp(650), arc: 0.06 }))));
    cards.forEach((c) => { stage.remove(c.card); dropFace(c.deed); });
    cash.forEach((c) => stage.remove(c.s));
    finish();
    W.bars.instanceMatrix.needsUpdate = true; W.bars.instanceColor.needsUpdate = true;
    // 桌子收回去、骰盤升回來
    const k2 = { t: 0 };
    await A.tween(k2, { t: 1 }, sp(560), { ease: 'linear', onUpdate: () => {
      const a = A.ease.in(clamp(k2.t / 0.6, 0, 1)), b = A.ease.out(clamp((k2.t - 0.4) / 0.6, 0, 1));
      tb.position.y = y0 - 0.07 * a; tray.position.y = ty0 - 0.07 * (1 - b);
    } });
    tb.visible = false; tray.position.y = ty0;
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
      if (W.rain) num(W.rain.U.uOpacity, 'value', k.rain);
      if (ms) A.tween(stage, { exposure: k.exp }, ms); else stage.exposure = k.exp;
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
    W.glowK = 1.8; W.litT = 1;
    void S;
  }

  api.roll = (want) => (W ? W.roller.roll({ want }) : Promise.resolve(null));
  api.stats = () => ({ calls: stage.stats.calls, tris: stage.stats.triangles, fps: stage.stats.fps, ms: stage.stats.ms, geometries: stage.stats.geometries, textures: stage.stats.textures });
  api.overview = overview;
  api.focusPawn = (pid, ms) => focusPawn(pid, ms);
  api.dispose = () => { unload(); labels.dispose(); stage.dispose(); };
  api.internals = () => W;
  /** 收藏館卡片的微縮預覽：斜斜看整座城（新霓市換成夜景），回傳 dataURL；鏡頭與時段之後還原 */
  api.snapshot = (w, h, o) => {
    if (!W) return '';
    o = o || {};
    const U0 = W.mats.U, keep = [U0.uLit.value, U0.uGlow.value], prevPart = W.part || 0, night = W.wk === 'neon' && o.night !== false;
    if (night) phaseAnim({ k: 'part', part: 2 }, {}, true);
    const R = W.B * 0.5, th = o.theta == null ? 0.52 : o.theta, ph = o.pitch == null ? 0.68 : o.pitch, fov = 30;
    const look = [0, topY(), R * 0.04], d = R * (o.k || 1.16) / Math.sin(fov * D2R / 2);
    const pose = { pos: [look[0] + Math.sin(th) * Math.cos(ph) * d, look[1] + Math.sin(ph) * d, look[2] + Math.cos(th) * Math.cos(ph) * d], look, fov };
    let url = '';
    try {
      stopFollow(); ctl.on = false;
      for (let i = 0; i < 3; i++) { U0.uLit.value = W.litT; U0.uGlow.value = W.glowK; rig.jump(pose); stage.step(1 / 30); }
      rig.jump(pose); cam.clearViewOffset(); cam.updateMatrixWorld();
      url = stage.capture(w, h, { type: o.type || 'image/jpeg', quality: o.quality || 0.84 });
    } catch (e) { console.warn('[tycoon-3d] 預覽截圖失敗', e && e.message); }
    finally {
      if (night) phaseAnim({ k: 'part', part: prevPart }, {}, true);
      U0.uLit.value = keep[0]; U0.uGlow.value = keep[1]; applyInsets(true);
    }
    return url;
  };
  if (api._players) setPlayers(api._players);
  return api;
}

/* ───────────── 各世界的佈景（靜態裝飾合併進城市）與動畫 ─────────────
   數量都乘上畫質的 density（高 1、中 0.65、低 0.35）：中低畫質的城市真的比較疏、三角形比較少 */
const dens = (n) => Math.max(1, Math.round(n * (W3D.Q.density || 1)));
function scatter(W, parts, list, seed, avoid) {
  const r = U.rng(seed), C = W.C - 0.6, mid = Math.max(3.3, 0.15 / W.u + 0.6);     // 中間留給骰盤
  const free = (x, z, rad) => {
    if (Math.hypot(x, z) < mid + rad) return false;
    for (const L of W.landmarks) if (Math.hypot(x - L.x, z - L.z) < L.r + rad) return false;
    for (const a of avoid || []) if (a(x, z, rad)) return false;
    return true;
  };
  list.forEach(([name, count, s0, s1]) => {
    const want = dens(count);
    for (let n = 0, tries = 0; n < want && tries < want * 40; tries++) {
      const x = (r() * 2 - 1) * C, z = (r() * 2 - 1) * C, s = s0 + r() * (s1 - s0);
      if (!free(x, z, 0.4 * s)) continue;
      putK(W, parts, name, x, z, r() * TAU, s);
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
/** 沿著環路每隔一段放一個東西（d：往外的距離；skip(x,z)＝不放） */
function alongLoop(W, n, d, fn) {
  const p = new T.Vector3(), tg = new T.Vector3();
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n; W.loop.getPointAt(u, p); W.loop.getTangentAt(u, tg);
    const x = p.x - tg.z * d, z = p.z + tg.x * d;
    if (W.landmarks.some((Lm) => Math.hypot(x - Lm.x, z - Lm.z) < Lm.r)) continue;
    fn(x, z, tg, i, u);
  }
}
/** 環路上離 (x,z) 最近的參數 u */
function nearestU(loop, x, z) {
  let best = 0, bd = 1e9; const p = new T.Vector3();
  for (let i = 0; i < 480; i++) { loop.getPointAt(i / 480, p); const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = i / 480; } }
  return best;
}
/** 中央廣場：骰盤周圍一圈（不留空） */
function plaza(W, parts, name, n, rad, s, face) {
  for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU, x = Math.cos(a) * rad, z = Math.sin(a) * rad; putK(W, parts, name, x, z, face ? Math.atan2(-x, -z) : a * 3.7, s); }
}
/* ───── 新霓市的天際線：程式產生的大樓（不是同一個模型放大縮小）──
   金融中心一帶高樓群聚、往外漸低；老城（星月公寓）是矮公寓＋斜屋頂；濱海（摩天輪）開闊只放樹與小亭；
   樓型：板樓、退台、尖塔＋天線、直升機坪、斜頂、雙塔；屋頂有空調、水塔、燈帶、屋頂招牌。
   牆面窗格是一張可平鋪的資料貼圖（窗的位置、亮燈順序、冷暖色），有 mipmap：
   離遠了窗格會平均成整面柔和的光，不會閃成雜點；著色器再依「一扇窗在畫面上幾個像素」主動換成平均值。
   全部大樓合併成一個網格（一個 draw call），三角形很少（一個量體 10 個三角形）。 */
const WIN_N = 16;                                                     // 貼圖一格 16×16 扇窗
function winTex() {
  return W3D.assets.canvasTex('ty-win16', 512, 512, (x, Wd, H) => {
    const r = U.rng(77), c = Wd / WIN_N, img = x.createImageData(Wd, H), d = img.data;
    for (let j = 0; j < WIN_N; j++) for (let i = 0; i < WIN_N; i++) {
      const thr = 0.04 + r() * 0.9, tone = r() < 0.3 ? 0.9 : r() * 0.5, g = Math.round(thr * 255), b = Math.round(tone * 255);
      for (let py = 0; py < c; py++) for (let px = 0; px < c; px++) {
        const k = ((j * c + py) * Wd + i * c + px) * 4, inW = px >= c * 0.14 && px < c * 0.86 && py >= c * 0.2 && py < c * 0.84;
        d[k] = inW ? 255 : 0; d[k + 1] = g; d[k + 2] = b; d[k + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0);
  }, { data: true });
}
/** 大樓牆面材質：頂點色＝牆色；aUv＝窗格座標；aF：x 未用、y 亮燈偏移、z 冷暖偏移、w＝1 牆／0 屋頂 */
function facadeMat(U0) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.08, envMapIntensity: 0.9 });
  const tex = winTex();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uLit: U0.uLit, uGlow: U0.uGlow, uWin: { value: tex } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aUv;\nattribute vec4 aF;\nvarying vec2 vWuv;\nvarying vec4 vF;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWuv = aUv; vF = aF;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uWin;\nuniform float uLit;\nuniform float uGlow;\nvarying vec2 vWuv;\nvarying vec4 vF;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  vec4 wt = texture2D( uWin, vWuv );
  float dk = smoothstep( 0.12, 0.62, uLit );                               // 0 白天 → 1 夜晚
  float fw = fwidth( vWuv.x * 16.0 ) + fwidth( vWuv.y * 16.0 );            // 一扇窗大約佔幾個像素的倒數
  float soft = smoothstep( 0.3, 0.9, fw ) * vF.w;                          // 窗只剩兩三個像素：改用一條一條的樓層光帶（不閃）
  float lit = clamp( uLit * 0.8 + vF.y, 0.0, 1.0 );                        // 夜裡也不是每扇窗都亮
  float fy = fract( vWuv.y * 16.0 ), aa = fwidth( vWuv.y * 16.0 );
  float band = smoothstep( 0.2 - aa, 0.2 + aa, fy ) - smoothstep( 0.84 - aa, 0.84 + aa, fy );
  band = mix( band, 0.64, smoothstep( 0.35, 0.6, aa ) );                   // 樓層也小於兩個像素：整面平均
  float pg = texture2D( uWin, vWuv * 0.125 + vF.z ).g;                     // 8×8 扇窗一塊的粗格決定哪幾區亮
  float pf = smoothstep( pg - 0.25, pg + 0.25, lit );
  float win = mix( wt.r, band * 0.72, soft ) * vF.w;
  float on = mix( smoothstep( wt.g - 0.07, wt.g + 0.07, lit ) * wt.r, band * 0.72 * ( 0.12 + 0.88 * pf ), soft ) * vF.w;
  vec3 glass = mix( vec3( 0.36, 0.46, 0.6 ), vec3( 0.03, 0.04, 0.065 ), dk );
  diffuseColor.rgb *= mix( 1.0, 0.34, dk );                                   // 入夜牆面暗下來，窗燈才跳得出來
  diffuseColor.rgb = mix( diffuseColor.rgb, glass, win * ( 1.0 - on * 0.85 ) );
  vec3 wcol = mix( mix( vec3( 1.0, 0.74, 0.44 ), vec3( 0.7, 0.85, 1.0 ), step( 0.6, wt.b + vF.z ) ), mix( vec3( 1.0, 0.7, 0.4 ), vec3( 0.5, 0.76, 1.0 ), step( 0.45, fract( pg * 7.0 + vF.z ) ) ), soft );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( roughness, 0.12, win );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix( metalness, 0.3, win );')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += wcol * on * ( 0.22 + 0.9 * dk ) * uGlow * 0.8 * mix( 1.0, 0.34, soft );');
  };
  m.customProgramCacheKey = () => 'tyFacade';
  return m;
}
function skylineBuilder() {
  const P = [], N = [], C = [], UV = [], F = [], col = new T.Color(), tv = new T.Vector3();
  const tri = (a, b, c2, n, ua, ub, uc, f) => {
    // 依法線決定繞向（外面看是逆時針）
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c2[0] - a[0], vy = c2[1] - a[1], vz = c2[2] - a[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * n[0] + cy * n[1] + cz * n[2] < 0) { const t = b; b = c2; c2 = t; const tu = ub; ub = uc; uc = tu; }
    [a, b, c2].forEach((p) => P.push(p[0], p[1], p[2]));
    for (let i = 0; i < 3; i++) { N.push(n[0], n[1], n[2]); C.push(col.r, col.g, col.b); F.push(f[0], f[1], f[2], f[3]); }
    UV.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  };
  const quad = (a, b, c2, d, n, ua, ub, uc, ud, f) => { tri(a, b, c2, n, ua, ub, uc, f); tri(a, c2, d, n, ua, uc, ud, f); };
  return {
    /** 一個量體：中心 (x,z)、半寬 hx/hz、轉角 yaw、高度 y0→y1；o：{ color, lit, tone, cw（窗寬）, fh（樓高）, ou, ov, base（地面高，窗格從這裡算起） } */
    box(x, z, hx, hz, yaw, y0, y1, o) {
      col.set(o.color); const cs = Math.cos(yaw), sn = Math.sin(yaw);
      const pt = (lx, lz, y) => [x + lx * cs + lz * sn, y, z - lx * sn + lz * cs];
      const cr = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]], su = 1 / ((o.cw || 0.13) * WIN_N), sv = 1 / ((o.fh || 0.17) * WIN_N), base = o.base || 0;
      let per = 0; const f = [0, o.lit || 0, o.tone || 0, 1];
      for (let e = 0; e < 4; e++) {
        const A = cr[e], B = cr[(e + 1) % 4], len = Math.hypot(B[0] - A[0], B[1] - A[1]), mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2, ml = Math.hypot(mx, mz) || 1;
        tv.set((mx / ml) * cs + (mz / ml) * sn, 0, -(mx / ml) * sn + (mz / ml) * cs);
        const u0 = (o.ou || 0) + per * su, u1 = u0 + len * su, v0 = (o.ov || 0) + (y0 - base) * sv, v1 = (o.ov || 0) + (y1 - base) * sv;
        quad(pt(A[0], A[1], y0), pt(B[0], B[1], y0), pt(B[0], B[1], y1), pt(A[0], A[1], y1), [tv.x, 0, tv.z], [u0, v0], [u1, v0], [u1, v1], [u0, v1], f);
        per += len;
      }
      col.set(o.roof || o.color); const fr = [0, 0, 0, 0];
      quad(pt(-hx, -hz, y1), pt(hx, -hz, y1), pt(hx, hz, y1), pt(-hx, hz, y1), [0, 1, 0], [0, 0], [0, 0], [0, 0], [0, 0], fr);
    },
    geometry() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setAttribute('aUv', new T.Float32BufferAttribute(UV, 2)); g.setAttribute('aF', new T.Float32BufferAttribute(F, 4));
      g.computeBoundingSphere();
      return g;
    },
    get count() { return P.length / 9; }
  };
}
/** 斜屋頂（山牆）：寬 w（沿 x）、深 d、高 h；ridge＝'x' 屋脊沿 x、'z' 沿 z；wedge＝單斜 */
function gableGeo(w, d, h, wedge) {
  const s = new T.Shape();
  if (wedge) { s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(-w / 2, h); s.closePath(); } else { s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath(); }
  const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2);
  return g;
}
const SKY_WALL = {
  fin: ['#34405a', '#2c374f', '#3e4b66', '#465674', '#28324a'],            // 金融區：深藍灰玻璃與鋼
  tech: ['#c3cad6', '#b6bfcd', '#d3d9e2', '#9aa6b8'],                      // 研究園區：白色與淺灰
  ent: ['#3a3050', '#2f2a45', '#45375c', '#2c2f4a'],                       // 娛樂區：深紫
  mid: ['#6f7f99', '#8aa0b8', '#7d8aa0', '#c2ad8a', '#a597c0', '#6f8f86', '#c8b9a4', '#8f9bb0'], // 一般街區：藍灰、砂色、淡紫、鼠尾草綠、暖石色（白天不灰撲撲）
  old: ['#7a4e46', '#6e5a4e', '#a3927c', '#8a6a58', '#5f4c48', '#9a7f6a']  // 老城：磚、米色灰泥
};
function skyline(W, parts) {
  const L = W.loopL, lim = L - 1.5, step = 2.0, mid = Math.max(3.3, 0.15 / W.u + 0.9), keep = W3D.Q.density || 1, r = U.rng(45), b = skylineBuilder();
  const LM = (k) => W.landmarks.find((q) => q.k === k) || { x: 999, z: 999 };
  const fin = LM('tower'), old = LM('alley'), wave = LM('wheel'), ent = LM('stage'), lab = LM('lab'), und = LM('under');
  const dist = (p, x, z) => Math.hypot(x - p.x, z - p.z), pick = (a) => a[(r() * a.length) | 0];
  const acc = ['emissive_cyan', 'emissive_cyan', 'emissive_blue', 'emissive_pink', 'emissive_cyan', 'emissive_violet'];   // 主色青藍，粉紫點綴
  const part = (g, mat, color) => parts.push(color ? { g, mat, color } : { g, mat });
  const at = (g, x, y, z, yaw) => { g.rotateY(yaw || 0); g.translate(x, y, z); return g; };
  // 屋頂小物
  const roofKit = (x, z, hx, hz, yaw, y, big) => {
    const n = big ? 2 : 1;
    for (let i = 0; i < n; i++) { const ax = (r() - 0.5) * hx, az = (r() - 0.5) * hz; part(at(new T.BoxGeometry(0.16, 0.08, 0.12), x + ax, y + 0.04, z + az, yaw), 'concrete_light'); }
    if (r() < 0.5) part(at(new T.CylinderGeometry(0.06, 0.06, 0.14, 8), x - hx * 0.4, y + 0.07, z + hz * 0.35), 'iron');
  };
  const band = (x, z, hx, hz, yaw, y, mat, t) => {                       // 一圈燈帶（略凸出牆面）
    t = t || 0.035; const o = 0.012;
    const g1 = new T.BoxGeometry(hx * 2 + o * 2, t, o), g2 = g1.clone(), g3 = new T.BoxGeometry(o, t, hz * 2 + o * 2), g4 = g3.clone();
    const cs = Math.cos(yaw), sn = Math.sin(yaw), off = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
    [[g1, 0, hz + o / 2], [g2, 0, -hz - o / 2], [g3, hx + o / 2, 0], [g4, -hx - o / 2, 0]].forEach(([g, lx, lz]) => { const p = off(lx, lz); part(at(g, p[0], y, p[1], yaw), mat); });
  };
  const sign = (x, z, hx, hz, yaw, y, mat, w, h) => {                    // 屋頂大型招牌：鐵架＋發光面（面向街道兩側）
    part(at(new T.BoxGeometry(w, 0.03, 0.04), x, y + 0.02, z, yaw), 'iron_dark');
    [-1, 1].forEach((s2) => part(at(new T.BoxGeometry(0.025, h, 0.025), x + Math.cos(yaw) * w * 0.42 * s2, y + h / 2, z - Math.sin(yaw) * w * 0.42 * s2), 'iron_dark'));
    part(at(new T.BoxGeometry(w, h * 0.72, 0.02), x, y + h * 0.62, z, yaw), mat);
  };
  const spire = (x, z, y, h) => {
    part(at(new T.CylinderGeometry(0.008, 0.02, h, 5), x, y + h / 2, z), 'chrome');
    part(at(new T.SphereGeometry(0.03, 6, 4), x, y + h, z), 'emissive_red');
  };
  const heli = (x, z, rad, y) => {
    part(at(new T.CylinderGeometry(rad, rad, 0.03, 16), x, y + 0.015, z), 'concrete_dark');
    part(at(new T.TorusGeometry(rad * 0.82, 0.012, 3, 20).rotateX(PI / 2), x, y + 0.035, z), 'emissive_lime');
    [[-rad * 0.28, 0, 0.03, rad * 0.8], [rad * 0.28, 0, 0.03, rad * 0.8], [0, 0, rad * 0.56, 0.03]].forEach(([ox, oz, w, d]) => part(at(new T.BoxGeometry(w, 0.01, d), x + ox, y + 0.035, z + oz), 'emissive_white'));
  };
  // 一棟大樓：tiers＝每段 [半寬比例, 高度]；從下往上退縮
  const tower = (x, z, hx, hz, yaw, H, zone, o) => {
    const wall = pick(SKY_WALL[zone]), lit = (r() - 0.5) * 0.7, tone = zone === 'old' ? -0.3 : zone === 'tech' ? 0.3 : zone === 'fin' ? 0.2 + (r() - 0.5) * 0.3 : (r() - 0.5) * 0.4;
    const cw = zone === 'old' ? 0.16 : 0.1 + r() * 0.05, fh = zone === 'old' ? 0.19 : 0.15 + r() * 0.04, ou = ((r() * WIN_N) | 0) / WIN_N, ov = ((r() * WIN_N) | 0) / WIN_N;
    const roofC = zone === 'old' ? shade(wall, -0.3) : pick(['#8d939e', '#a4a9b2', '#6f7a8c', '#5f8f8a', '#9a8a7a', '#7d8597']), tiers = o.tiers || [[1, H]];
    let y = 0, kx = 1, top = null;
    tiers.forEach(([k, h], i) => {
      kx = k; const y1 = y + h;
      b.box(x, z, hx * k, hz * k, yaw, y, y1, { color: wall, roof: roofC, lit, tone, cw, fh, ou, ov, base: 0 });
      if (i < tiers.length - 1 && o.terraceBand) band(x, z, hx * k, hz * k, yaw, y1 - 0.02, o.terraceBand, 0.025);
      y = y1; top = { hx: hx * k, hz: hz * k, y: y1 };
    });
    void kx;
    if (o.crown) band(x, z, top.hx, top.hz, yaw, top.y - 0.03, o.crown, 0.045);
    if (o.roof === 'heli') heli(x, z, Math.min(top.hx, top.hz) * 0.85, top.y);
    else if (o.roof === 'spire') { spire(x, z, top.y, 0.5 + H * 0.18); roofKit(x, z, top.hx * 0.6, top.hz * 0.6, yaw, top.y); }
    else if (o.roof === 'pyramid') { const g = new T.ConeGeometry(Math.min(top.hx, top.hz) * 1.38, Math.min(top.hx, top.hz) * 1.3, 4, 1); g.rotateY(PI / 4); part(at(g, x, top.y + Math.min(top.hx, top.hz) * 0.65, z, yaw), 'lacquer_glass'); spire(x, z, top.y + Math.min(top.hx, top.hz) * 1.25, 0.25); }
    else if (o.roof === 'wedge') { part(at(gableGeo(top.hx * 2, top.hz * 2, Math.min(0.7, top.hx * 1.3), true), x, top.y, z, yaw), 'lacquer_glass'); }
    else if (o.roof === 'gable') {                                       // 屋脊沿長邊
      const along = top.hx > top.hz, span = (along ? top.hz : top.hx) * 2.08, dep = (along ? top.hx : top.hz) * 2.08;
      part(at(gableGeo(span, dep, Math.min(0.42, span * 0.42)), x, top.y, z, yaw + (along ? PI / 2 : 0)), r() < 0.5 ? 'lacquer_wine' : 'concrete_dark');
    }
    else if (o.roof !== 'none') roofKit(x, z, top.hx, top.hz, yaw, top.y, H > 2);
    if (o.sign) sign(x, z, top.hx, top.hz, yaw, top.y + (o.roof === 'heli' ? 0.04 : 0), o.sign, top.hx * 1.7, 0.42 + r() * 0.2);
  };
  for (let gx = -Math.floor(lim / step) * step; gx <= lim; gx += step) for (let gz = -Math.floor(lim / step) * step; gz <= lim; gz += step) {
    const x = gx + 1.0, z = gz + 1.0, k = r(), k2 = r();
    if (Math.max(Math.abs(x), Math.abs(z)) > lim || Math.hypot(x, z) < mid + 0.9) continue;
    if (W.landmarks.some((Lm) => Math.hypot(x - Lm.x, z - Lm.z) < Lm.r + 0.5)) continue;
    const dF = dist(fin, x, z), dO = dist(old, x, z), dW = dist(wave, x, z), dE = dist(ent, x, z), dL = dist(lab, x, z), dU = dist(und, x, z);
    // 濱海：開闊，只放樹與小亭
    const lawn = (c) => b.box(x, z, 0.6, 0.6, 0, 0, 0.012, { color: c, roof: c, lit: -1, base: 0 });   // 街廓裡的草地：白天多一點綠
    if (dW < 8.5) { if (k < 0.55) { lawn(k < 0.3 ? '#6f9a62' : '#7fa86a'); putK(W, parts, 'TREE', x - 0.3, z - 0.2, r() * TAU, 1.0 + r() * 0.3); putK(W, parts, 'TREE', x + 0.35, z + 0.3, r() * TAU, 0.9 + r() * 0.3); } else if (k < 0.75) { b.box(x, z, 0.32, 0.22, 0, 0, 0.22, { color: '#d9dde4', roof: '#4b5566', lit: 0.2, tone: 0.2, base: 0 }); part(at(new T.BoxGeometry(0.72, 0.03, 0.52), x, 0.235, z), 'emissive_cyan'); } continue; }
    if (k < 0.1) { putK(W, parts, 'METRO', x, z, r() < 0.5 ? 0 : PI / 2, 1.2); continue; }   // 地鐵出口廣場
    if (k < 0.18 || k2 > keep) { lawn(k2 < 0.5 ? '#5f8f5c' : '#6f9a62'); putK(W, parts, 'TREE', x - 0.3, z - 0.3, r() * TAU, 1.0 + r() * 0.3); putK(W, parts, 'TREE', x + 0.35, z + 0.25, r() * TAU, 0.9 + r() * 0.3); continue; }
    const yaw = r() < 0.5 ? 0 : PI / 2;
    // 老城：一個街廓切成 2～4 棟矮公寓，斜屋頂、暖色窗
    if (dO < 8.5 || (dU < 5 && k < 0.5)) {
      const n2 = 2 + ((r() * 3) | 0);
      for (let i = 0; i < n2; i++) {
        const a = -0.625 + (i + 0.5) * 1.25 / n2, w2 = 1.25 / n2 * 0.46, h = 0.36 + ((r() * 4) | 0) * 0.19;
        const bx = x + (yaw ? 0 : a), bz = z + (yaw ? a : 0), d2 = 0.42 + r() * 0.12;
        tower(bx, bz, yaw ? d2 : w2, yaw ? w2 : d2, 0, h, 'old', { roof: r() < 0.7 ? 'gable' : 'flat', sign: r() < 0.25 ? pick(['emissive_red', 'emissive_pink', 'emissive_warm']) : null });
      }
      continue;
    }
    // 其他：高度＝金融中心的高峰＋研究園區的小高峰，往外漸低
    let H = 0.9 + 4.3 * Math.exp(-Math.pow(dF / 9.5, 2)) + 1.6 * Math.exp(-Math.pow(dL / 6.5, 2)) + 0.6 * Math.exp(-Math.pow(dE / 6, 2)) + (r() - 0.5) * 0.6;
    H = Math.max(0.6, H);
    const zone = dL < 7 ? 'tech' : dE < 7.5 ? 'ent' : H > 2.6 ? 'fin' : 'mid';
    if (H > 2.6) {                                                         // 高樓：瘦一點、樓型多變
      const v = r(), hx = 0.32 + r() * 0.16, hz = 0.3 + r() * 0.18;
      if (v < 0.2) tower(x, z, hx * 1.2, hz * 1.2, yaw, H, zone, { tiers: [[1, H * 0.5], [0.78, H * 0.3], [0.55, H * 0.2]], roof: 'spire', terraceBand: 'emissive_cyan' });
      else if (v < 0.38) tower(x, z, hx, hz, yaw, H, zone, { roof: 'heli', crown: pick(acc) });
      else if (v < 0.54) tower(x, z, hx, hx, yaw, H * 0.92, zone, { roof: 'pyramid', crown: 'emissive_white' });
      else if (v < 0.68) { [-1, 1].forEach((s2) => tower(x + (yaw ? 0 : s2 * 0.34), z + (yaw ? s2 * 0.34 : 0), 0.22, 0.26, yaw, H * (s2 > 0 ? 1 : 0.86), zone, { roof: 'spire', crown: 'emissive_cyan' })); }
      else if (v < 0.84) tower(x, z, hx, hz * 1.15, yaw, H, zone, { roof: 'wedge', crown: pick(acc) });
      else tower(x, z, hx * 1.1, hz * 1.1, yaw, H, zone, { tiers: [[1, H * 0.62], [0.7, H * 0.38]], roof: 'flat', sign: pick(['emissive_pink', 'emissive_cyan']) });
    } else if (H > 1.4) {                                                  // 中高樓：寬一點，有的有燈帶或屋頂招牌
      const hx = 0.4 + r() * 0.2, hz = 0.36 + r() * 0.2, v = r();
      tower(x, z, hx, hz, yaw, H, zone, { tiers: v < 0.3 ? [[1, H * 0.7], [0.72, H * 0.3]] : null, roof: v < 0.45 ? 'flat' : v < 0.7 ? 'heli' : 'flat', crown: zone === 'ent' || r() < 0.3 ? pick(acc) : null, sign: zone === 'ent' && r() < 0.6 ? pick(['emissive_pink', 'emissive_violet', 'emissive_cyan']) : null });
    } else {                                                               // 低樓：兩棟並排
      [-1, 1].forEach((s2) => { const h = Math.max(0.4, H * (0.7 + r() * 0.5)); tower(x + (yaw ? 0 : s2 * 0.32), z + (yaw ? s2 * 0.32 : 0), 0.26, 0.5, yaw, h, zone, { roof: r() < 0.3 ? 'wedge' : 'flat', sign: zone === 'ent' && r() < 0.4 ? 'emissive_pink' : null }); });
    }
  }
  if (!b.count) return null;
  const mesh = new T.Mesh(b.geometry(), facadeMat(W.mats.U));
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'ty:skyline';
  return mesh;
}
/* 新霓市的街道夜光：發光的車道線、路口光池、路燈光暈、中央廣場的光環（加法混合疊在地面上，越晚越亮） */
function streetGlowTex(W) {
  const SZ = W3D.Q.tier === 'high' ? 2048 : 1024;
  return W3D.assets.canvasTex('ty-sglow-' + SZ, SZ, SZ, (x, Wd, H) => {
    const Hh = W.h - 1.9, k = Wd / (Hh * 2), P = (v) => (v + Hh) * k, px = Wd / 1024, cx = Wd / 2, cy = H / 2;
    x.fillStyle = '#000'; x.fillRect(0, 0, Wd, H);
    x.globalCompositeOperation = 'lighter';
    const pool = (X, Y, rad, c, a) => { const g = x.createRadialGradient(X, Y, 0, X, Y, rad); g.addColorStop(0, 'rgba(' + c + ',' + a + ')'); g.addColorStop(0.45, 'rgba(' + c + ',' + (a * 0.35).toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + c + ',0)'); x.fillStyle = g; x.fillRect(X - rad, Y - rad, rad * 2, rad * 2); };
    const blk = 2.0 * k, lines = [];
    for (let v = cx % blk; v < Wd; v += blk) lines.push(v);
    const inner = (v) => Math.abs(v - cx) < (W.loopL - 0.6) * k;
    // 車道中線：細的青色光線（有一點暈）
    x.lineCap = 'round';
    [[7 * px, 'rgba(80,190,255,.16)'], [2.4 * px, 'rgba(150,225,255,.55)']].forEach(([lw, c]) => {
      x.strokeStyle = c; x.lineWidth = lw; x.setLineDash([10 * px, 10 * px]);
      lines.forEach((v) => { if (!inner(v)) return; x.beginPath(); x.moveTo(v, cy - (W.loopL - 0.7) * k); x.lineTo(v, cy + (W.loopL - 0.7) * k); x.stroke(); x.beginPath(); x.moveTo(cx - (W.loopL - 0.7) * k, v); x.lineTo(cx + (W.loopL - 0.7) * k, v); x.stroke(); });
    });
    x.setLineDash([]);
    // 路口光池（暖白）
    lines.forEach((a) => lines.forEach((b2) => { if (!inner(a) || !inner(b2)) return; pool(a, b2, 0.55 * k, '255,226,190', 0.5); }));
    // 環路：路面下一層寬的柔光＋兩側
    if (W.loop) {
      const along = (d, col, lw) => { x.strokeStyle = col; x.lineWidth = lw * px; x.beginPath(); for (let i = 0; i <= 240; i++) { const p = W.loop.getPointAt(i / 240 % 1), t = W.loop.getTangentAt(i / 240 % 1), X = P(p.x - t.z * d), Y = P(p.z + t.x * d); if (i) x.lineTo(X, Y); else x.moveTo(X, Y); } x.closePath(); x.stroke(); };
      along(0, 'rgba(90,150,255,.1)', 40); along(-0.7, 'rgba(95,182,255,.32)', 10); along(0.7, 'rgba(255,111,181,.3)', 10);
    }
    (W.lampPos || []).forEach((p) => pool(P(p.x), P(p.z), 0.75 * k, '210,225,255', 0.42));
    // 中央廣場：兩圈光環
    const R0 = Math.max(3.3, 0.15 / W.u + 0.9);
    [[R0 * k, 'rgba(124,230,239,.5)', 4], [(R0 + 0.35) * k, 'rgba(255,111,181,.32)', 3]].forEach(([rad, c, lw]) => { x.strokeStyle = c; x.lineWidth = lw * px; x.beginPath(); x.arc(cx, cy, rad, 0, TAU); x.stroke(); });
    pool(cx, cy, (R0 + 1.2) * k, '120,160,255', 0.14);
  }, { repeat: false });
}
const SCENERY = {
  ocean(W, parts) {
    const L = W.loopL;
    const tube = new T.TubeGeometry(W.loop, 160, 0.3, 12, true);
    parts.push({ g: tube, mat: 'clearGlass_aqua' });
    const rail = new T.TubeGeometry(W.loop, 160, 0.035, 5, true); rail.translate(0, -0.2, 0);
    parts.push({ g: rail, mat: 'brass' });
    // 玻璃管每隔一段一道黃銅箍、底下一個珍珠墩
    for (let i = 0; i < 24; i++) {
      const u = i / 24, p = W.loop.getPointAt(u), tg = W.loop.getTangentAt(u), g = new T.CylinderGeometry(0.06, 0.09, 0.08, 8); g.translate(p.x, 0.02, p.z); parts.push({ g, mat: 'pearl' });
      const ring = new T.TorusGeometry(0.305, 0.018, 4, 18); ring.rotateY(Math.atan2(tg.x, tg.z)); ring.translate(p.x, 0.26, p.z); parts.push({ g: ring, mat: 'brass' });
    }
    alongLoop(W, 16, 0.75, (x, z, tg, i) => { if (i % 2 === 0) putK(W, parts, 'LANTERN', x, z, i, 1.25); });
    alongLoop(W, 10, -0.8, (x, z, tg, i) => putK(W, parts, 'PYLON', x, z, Math.atan2(tg.x, tg.z), 1.2));
    const nearLoop = (x, z, rad) => { const ax = Math.abs(x), az = Math.abs(z); return Math.abs(Math.max(ax, az) - L) < 0.6 + rad; };
    scatter(W, parts, [['CORAL', 14, 0.8, 1.5], ['FAN', 11, 0.7, 1.3], ['KELP', 22, 0.8, 1.6], ['ROCK', 10, 0.6, 1.3], ['CRYSTALS', 9, 0.8, 1.5], ['ANEMONE', 12, 0.8, 1.4], ['SHELL', 16, 0.9, 1.4], ['STAR', 14, 0.9, 1.3]], 21, [nearLoop]);
    // 中央廣場：一圈海葵與貝殼、四盞燈籠
    plaza(W, parts, 'SHELL', dens(10), 3.75, 1.0); plaza(W, parts, 'ANEMONE', dens(6), 4.25, 1.0); plaza(W, parts, 'LANTERN', 4, 3.9, 1.1);
    // 地塊環外緣（格子內側）一排小珊瑚與海星，讓格子和城市接起來
    W.lots.forEach((Lt, j) => { if (j % 2) return; const ox = Math.sin(Lt.yaw), oz = Math.cos(Lt.yaw), cs = Math.cos(Lt.yaw); putK(W, parts, j % 4 ? 'STAR' : 'CORAL', Lt.x + ox * 0.75 + cs * 0.5, Lt.z + oz * 0.75 - Math.sin(Lt.yaw) * 0.5, j, 0.7); });
  },
  rose(W, parts) {
    const L = W.loopL;
    const road = new T.TubeGeometry(W.loop, 220, 0.5, 4, true); road.scale(1, 0.05, 1);
    parts.push({ g: road, mat: 'blackStone_trim' });
    [-0.52, 0.52].forEach((d) => parts.push({ g: new T.TubeGeometry(offsetLoop(W.loop, d, 0.02), 220, 0.03, 4, true), mat: 'brass' }));
    W.lamps = [];
    alongLoop(W, 24, 0.78, (x, z) => { if (putK(W, parts, 'LAMP', x, z, 0, 1.1)) W.lamps.push(new T.Vector3(x, 0.83 * 1.1, z)); });
    alongLoop(W, 64, -0.95, (x, z, tg, i) => {                               // 路內側的樹籬，每八段留一個缺口放長椅、旗桿
      const yaw = Math.atan2(-tg.z, tg.x);
      if (i % 8 === 4) putK(W, parts, 'BENCH', x - tg.z * 0.05, z + tg.x * 0.05, Math.atan2(tg.z, -tg.x), 1.05);
      else if (i % 16 === 0) putK(W, parts, 'FLAGPOLE', x, z, yaw + PI / 2, 1.3);
      else putK(W, parts, 'HEDGE', x, z, yaw, 1.15);
    });
    alongLoop(W, 32, 1.25, (x, z, tg, i) => { if (i % 2) putK(W, parts, 'TOPIARY', x, z, i, 1.1); });
    const nearLoop = (x, z, rad) => Math.abs(Math.max(Math.abs(x), Math.abs(z)) - L) < 1.5 + rad;
    scatter(W, parts, [['ROSEBUSH', 30, 0.8, 1.5], ['TOPIARY', 10, 0.9, 1.3], ['URN', 6, 1.0, 1.3]], 33, [nearLoop]);
    // 中央：一圈玫瑰樹籬＋花甕＋四盞路燈（骰盤周圍不空）
    plaza(W, parts, 'ROSEBUSH', dens(12), 3.95, 0.8); plaza(W, parts, 'URN', 4, 3.55, 1.0);
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU + PI / 4, x = Math.cos(a) * 3.6, z = Math.sin(a) * 3.6; if (putK(W, parts, 'LAMP', x, z, a, 0.95)) W.lamps.push(new T.Vector3(x, 0.83 * 0.95, z)); }
    // 地塊之間的鑄鐵圍籬
    W.lots.forEach((Lt, j) => { const nx = W.lots[j + 1]; if (!nx || Math.abs(nx.yaw - Lt.yaw) > 0.01) return; const mx = (Lt.x + nx.x) / 2, mz = (Lt.z + nx.z) / 2; putK(W, parts, 'FENCE', mx + Math.sin(Lt.yaw) * 0.42, mz + Math.cos(Lt.yaw) * 0.42, Lt.yaw + PI / 2, 0.95); });
  },
  neon(W, parts) {
    const L = W.loopL;
    const road = new T.TubeGeometry(W.loop, 260, 0.66, 4, true); road.scale(1, 0.05, 1);
    parts.push({ g: road, mat: 'concrete_dark' });
    [-0.64, 0.64].forEach((d) => parts.push({ g: new T.TubeGeometry(offsetLoop(W.loop, d, 0.02), 260, 0.035, 4, true), mat: d < 0 ? 'emissive_blue' : 'emissive_pink' }));
    parts.push({ g: new T.TubeGeometry(offsetLoop(W.loop, 0, 0.02), 260, 0.018, 3, true), mat: 'emissive_white' });
    // 車道虛線
    alongLoop(W, 96, 0.3, (x, z, tg, i) => { if (i % 2) return; const g = new T.BoxGeometry(0.2, 0.01, 0.028); g.rotateY(Math.atan2(-tg.z, tg.x)); g.translate(x, 0.03, z); parts.push({ g, mat: 'lacquer_white' }); });
    alongLoop(W, 96, -0.3, (x, z, tg, i) => { if (i % 2) return; const g = new T.BoxGeometry(0.2, 0.01, 0.028); g.rotateY(Math.atan2(-tg.z, tg.x)); g.translate(x, 0.03, z); parts.push({ g, mat: 'lacquer_white' }); });
    // 四個路口：斑馬線＋兩支紅綠燈（各管一個方向）；車子看同一個時鐘停走
    W.tlights = [];
    [[0, L], [-L, 0], [0, -L], [L, 0]].forEach(([tx, tz]) => {
      const u = nearestU(W.loop, tx, tz), p = W.loop.getPointAt(u), tg = W.loop.getTangentAt(u), axis = Math.abs(tg.x) > Math.abs(tg.z) ? 1 : 0;
      W.tlights.push({ u, axis });
      [-0.62, 0.62].forEach((o) => { for (let s = 0; s < 8; s++) { const a = -0.56 + (s + 0.5) * 1.12 / 8, g = new T.BoxGeometry(0.26, 0.012, 0.075); g.rotateY(Math.atan2(-tg.z, tg.x)); g.translate(p.x + tg.x * o - tg.z * a, 0.032, p.z + tg.z * o + tg.x * a); parts.push({ g, mat: 'lacquer_white' }); } });
      // 靠右行駛：燈桿立在車行方向的右手邊、停止線那裡，橫臂伸到車道上方（模型原本臂朝 +X，載入時做了鏡像版 TRAFFIC_R）
      [1, -1].forEach((lane) => {
        const dx = tg.x * lane, dz = tg.z * lane, yaw = Math.atan2(-dx, -dz), rx = -dz, rz = dx, back = 0.95;
        putK(W, parts, W.K.TRAFFIC_R ? 'TRAFFIC_R' : 'TRAFFIC', p.x - dx * back + rx * 0.8, p.z - dz * back + rz * 0.8, yaw, 1.5);
      });
    });
    // 街廓：程式產生的天際線（金融中心高、往外漸低；老城矮、濱海開闊），合併成一個網格
    const sky = skyline(W, parts);
    if (sky) { W.BG.add(sky); W.sky = sky; W.fxs.push({ dispose: () => { sky.geometry.dispose(); sky.material.dispose(); } }); }
    W.lampPos = [];
    const lamp = (x, z, s) => { if (putK(W, parts, 'STREETLIGHT', x, z, s.yaw, s.k)) W.lampPos.push(new T.Vector3(x + Math.cos(s.yaw) * 0.18 * s.k, 0.8 * s.k, z - Math.sin(s.yaw) * 0.18 * s.k)); };
    alongLoop(W, 56, -1.0, (x, z, tg, i) => {
      if (i % 7 === 3) putK(W, parts, 'SIGN', x, z, Math.atan2(-tg.z, tg.x), 1.1);
      else if (i % 2) putK(W, parts, 'TREE', x, z, i, 0.9);
      else lamp(x, z, { yaw: Math.atan2(-tg.x, -tg.z) + PI / 2, k: 1.25 });
    });
    alongLoop(W, 40, 1.0, (x, z, tg, i) => { if (i % 3 === 1) lamp(x, z, { yaw: Math.atan2(-tg.x, -tg.z) - PI / 2, k: 1.25 }); });
    // 中央廣場：一圈樹與路燈（骰盤外圍）
    const R0 = Math.max(3.3, 0.15 / W.u + 0.9);
    plaza(W, parts, 'TREE', dens(10), R0 + 0.55, 0.85);
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU, x = Math.cos(a) * (R0 + 0.2), z = Math.sin(a) * (R0 + 0.2); lamp(x, z, { yaw: Math.atan2(-x, -z) - PI / 2, k: 1.1 }); }
    // 地面夜光：加法混合，越晚越亮
    const Hh = W.h - 1.9, gg = new T.PlaneGeometry(Hh * 2, Hh * 2); gg.rotateX(-PI / 2);
    const sg = new T.Mesh(gg, new T.MeshBasicMaterial({ map: streetGlowTex(W), transparent: true, opacity: 0.2, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
    sg.position.y = 0.022; sg.renderOrder = 1; W.BG.add(sg); W.sglow = sg;
    W.fxs.push({ dispose: () => { gg.dispose(); sg.material.dispose(); } });
  }
};
function putK(W, parts, name, x, z, yaw, s, y) {
  const src = W.K[name]; if (!src) return false;
  const m = new T.Matrix4().compose(new T.Vector3(x, y || 0, z), new T.Quaternion().setFromAxisAngle(UPV, yaw || 0), new T.Vector3(s, s, s));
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
/* ───── GPU 粒子：位置全部在頂點著色器裡由時間算出來，CPU 每幀只改一個 uTime ─────
   kind：bubble 泡泡往上冒、petal 花瓣飄落打轉、rain 斜斜的雨絲 */
const PSPRITE = {
  bubble: (x, w) => { const c = w / 2; x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = w * 0.09; x.beginPath(); x.arc(c, c, c * 0.72, 0, TAU); x.stroke(); x.fillStyle = 'rgba(255,255,255,.25)'; x.beginPath(); x.arc(c, c, c * 0.68, 0, TAU); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(c * 0.7, c * 0.66, c * 0.16, 0, TAU); x.fill(); },
  petal: (x, w) => { const c = w / 2, g = x.createRadialGradient(c, c * 0.8, 1, c, c, c); g.addColorStop(0, 'rgba(255,236,242,1)'); g.addColorStop(1, 'rgba(255,255,255,.85)'); x.fillStyle = g; x.beginPath(); x.moveTo(c, w * 0.08); x.bezierCurveTo(w * 0.95, w * 0.3, w * 0.8, w * 0.85, c, w * 0.95); x.bezierCurveTo(w * 0.2, w * 0.85, w * 0.05, w * 0.3, c, w * 0.08); x.fill(); },
  rain: (x, w) => { const g = x.createLinearGradient(0, 0, 0, w); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,.9)'); x.fillStyle = g; x.fillRect(w * 0.46, 0, w * 0.08, w); }
};
const PKIND = { bubble: 0, petal: 1, rain: 2 };
function ambient(stage, kind, count, box, o) {
  o = o || {};
  const n = dens(count), r = U.rng(count * 13 + PKIND[kind]), pos = new Float32Array(n * 3), aS = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = r(); pos[i * 3 + 1] = r(); pos[i * 3 + 2] = r(); aS[i] = r(); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aS', new T.BufferAttribute(aS, 1));
  const map = W3D.assets.canvasTex('ty-p-' + kind, 64, 64, (x, w) => PSPRITE[kind](x, w), { repeat: false });
  const U2 = { uTime: { value: 0 }, uBox: { value: new T.Vector3(box[0], box[1], box[2]) }, uSpeed: { value: o.speed || 0.05 }, uSize: { value: o.size || 0.01 }, uPx: { value: 400 }, uMap: { value: map }, uColor: { value: new T.Color(o.color || '#ffffff') }, uOpacity: { value: o.opacity == null ? 0.8 : o.opacity } };
  const m = new T.ShaderMaterial({
    uniforms: U2, transparent: true, depthWrite: false, blending: o.additive ? T.AdditiveBlending : T.NormalBlending, defines: { KIND: PKIND[kind] },
    vertexShader: `uniform float uTime, uSpeed, uSize, uPx; uniform vec3 uBox; attribute float aS; varying float vA; varying float vR;
      void main() {
        vec3 s = position, p; float y; vR = 0.0;
        #if KIND == 0
          y = fract( s.y + uTime * uSpeed * ( 0.6 + 0.4 * aS ) );
          p = vec3( ( s.x - 0.5 ) * uBox.x + sin( uTime * 1.7 + aS * 30.0 ) * 0.12, y * uBox.y, ( s.z - 0.5 ) * uBox.z + cos( uTime * 1.3 + aS * 20.0 ) * 0.12 );
          vA = smoothstep( 0.0, 0.08, y ) * ( 1.0 - smoothstep( 0.8, 1.0, y ) );
        #elif KIND == 1
          y = 1.0 - fract( s.y + uTime * uSpeed * ( 0.7 + 0.3 * aS ) );
          p = vec3( ( s.x - 0.5 ) * uBox.x + sin( uTime * 0.6 + aS * 12.0 ) * 0.6 + ( 1.0 - y ) * 0.9, y * uBox.y, ( s.z - 0.5 ) * uBox.z + cos( uTime * 0.5 + aS * 9.0 ) * 0.5 );
          vA = smoothstep( 0.0, 0.05, y ) * ( 1.0 - smoothstep( 0.9, 1.0, y ) );
          vR = uTime * ( 1.0 + aS * 2.0 ) + aS * 6.28;
        #else
          y = 1.0 - fract( s.y + uTime * uSpeed * ( 0.8 + 0.4 * aS ) );
          p = vec3( ( s.x - 0.5 ) * uBox.x + ( 1.0 - y ) * 0.5, y * uBox.y, ( s.z - 0.5 ) * uBox.z );
          vA = smoothstep( 0.0, 0.04, y );
        #endif
        vec4 mv = modelViewMatrix * vec4( p, 1.0 );
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * ( 0.7 + 0.6 * aS ) * projectionMatrix[1][1] * uPx / max( 0.05, -mv.z );
      }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uColor; uniform float uOpacity; varying float vA; varying float vR;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        #if KIND == 1
          float cs = cos( vR ), sn = sin( vR ); c = mat2( cs, -sn, sn, cs ) * c; c.x *= 1.0 + 0.6 * abs( sin( vR * 0.7 ) );
        #endif
        vec4 t = texture2D( uMap, c + 0.5 );
        gl_FragColor = vec4( uColor * t.rgb, t.a * vA * uOpacity );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const pts = new T.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 4;
  const off = stage.add((dt, t) => { U2.uTime.value = t; U2.uPx.value = stage.height * 0.5; });
  return { obj: pts, U: U2, dispose: () => { off(); g.dispose(); m.dispose(); } };
}
/* 落地揚起的一小撮灰（或泡泡、火花）：一個 Points 的環狀緩衝區，只有冒出來的那幾顆會更新 */
function puffs(stage, color, kind) {
  const N = 96, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), t0 = new Float32Array(N).fill(-99);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aVel', new T.BufferAttribute(vel, 3)); g.setAttribute('aT0', new T.BufferAttribute(t0, 1));
  const map = kind === 'bubble' ? W3D.assets.canvasTex('ty-p-bubble', 64, 64, (x, w) => PSPRITE.bubble(x, w), { repeat: false }) : glowSprite();
  const U2 = { uTime: { value: 0 }, uPx: { value: 400 }, uSize: { value: 0.012 }, uMap: { value: map }, uColor: { value: new T.Color(color) }, uGrav: { value: kind === 'bubble' ? 1.6 : -0.6 }, uLife: { value: kind === 'bubble' ? 1.2 : 0.75 } };
  const m = new T.ShaderMaterial({
    uniforms: U2, transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime, uPx, uSize, uGrav, uLife; attribute vec3 aVel; attribute float aT0; varying float vA;
      void main() {
        float age = uTime - aT0, k = clamp( age / uLife, 0.0, 1.0 );
        vec3 p = position + aVel * ( 1.0 - exp( -age * 3.5 ) ) / 3.5 + vec3( 0.0, uGrav * age * age * 0.5, 0.0 );
        vA = ( age < 0.0 || age > uLife ) ? 0.0 : ( 1.0 - k ) * smoothstep( 0.0, 0.06, age );
        vec4 mv = modelViewMatrix * vec4( p, 1.0 );
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * ( 0.6 + k * 1.1 ) * projectionMatrix[1][1] * uPx / max( 0.05, -mv.z );
      }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uColor; varying float vA;
      void main() { vec4 t = texture2D( uMap, gl_PointCoord ); gl_FragColor = vec4( uColor * t.rgb, t.a * vA * 0.8 ); if ( gl_FragColor.a < 0.004 ) discard;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const pts = new T.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 4;
  let head = 0;
  const off = stage.add((dt, t) => { U2.uTime.value = t; U2.uPx.value = stage.height * 0.5; });
  return {
    obj: pts,
    /** p：在 Points 父物件座標裡的位置；n 顆，往外擴 sp、往上 up */
    burst(p, n, sp, up) {
      if (W3D.reduced) return;
      const t = U2.uTime.value, a0 = head;
      for (let i = 0; i < n; i++) {
        const j = head; head = (head + 1) % N; const a = Math.random() * TAU, s = (0.5 + Math.random() * 0.5) * (sp || 1);
        pos[j * 3] = p.x + Math.cos(a) * 0.05; pos[j * 3 + 1] = p.y + 0.02; pos[j * 3 + 2] = p.z + Math.sin(a) * 0.05;
        vel[j * 3] = Math.cos(a) * s; vel[j * 3 + 1] = (up || 0.6) * (0.5 + Math.random()); vel[j * 3 + 2] = Math.sin(a) * s; t0[j] = t + Math.random() * 0.04;
      }
      ['position', 'aVel', 'aT0'].forEach((k) => { const at = g.attributes[k]; at.needsUpdate = true; at.clearUpdateRanges && at.clearUpdateRanges(); });
      void a0;
    },
    dispose: () => { off(); g.dispose(); m.dispose(); }
  };
}
const ANIM = {
  ocean(W, stage) {
    const S = W.BG;
    if (W.K.TRAIN) W.train = instSet(bake(W.K.TRAIN), W.mats, 3, S);
    if (W.K.JELLY) W.jelly = instSet(bake(W.K.JELLY), W.mats, 7, S);
    const NS = 3, PER = dens(11);
    if (W.K.FISH) W.fish = instSet(bake(W.K.FISH), W.mats, NS * PER, S);
    const caus = W3D.fx.caustics((W.h - 1.9) * 2, { color: '#a6ecff', scale: 6, speed: 0.4, intensity: 0.018, radial: false, chroma: 0.01 }); caus.position.y = 0.05; S.add(caus);
    [[-0.25, -0.2], [0.3, 0.1]].forEach(([x, z]) => { const s = W3D.fx.lightShaft({ length: W.S * 0.9, radius: W.S * 0.16, top: W.S * 0.05, color: '#bdf0ff', intensity: 0.07 }); s.position.set(x * W.S, W.S * 0.85, z * W.S); s.rotation.z = x * 0.6; S.add(s); });
    const dust = W3D.fx.dust(140, [W.S, W.S * 0.3, W.S], { color: '#d8f6ff', size: 0.0035, opacity: 0.5, speed: 0.5 }); dust.position.y = W.S * 0.17; S.add(dust);
    const bub = ambient(stage, 'bubble', 110, [W.S * 0.9, W.S * 0.45, W.S * 0.9], { speed: 0.045, size: 0.008, color: '#e8fbff', opacity: 0.55 }); S.add(bub.obj); W.fxs.push(bub);
    const m = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), s = new T.Vector3(), r = U.rng(5), WH = new T.Color('#ffffff');
    const J = Array.from({ length: 7 }, () => ({ x: (r() * 2 - 1) * W.C * 0.85, z: (r() * 2 - 1) * W.C * 0.85, y: 2.8 + r() * 2.2, p: r() * TAU, s: 0.8 + r() * 0.7 }));
    // 魚群：每群沿自己的 8 字形路線游，群裡每條魚有自己的偏移與擺動（不是一條一條亂游）
    const SC = Array.from({ length: NS }, (x, g) => ({ a: r() * TAU, sp: 0.07 + r() * 0.04, rx: W.C * (0.45 + g * 0.12), rz: W.C * (0.38 + g * 0.1), y: 1.4 + g * 0.65, dir: g % 2 ? -1 : 1, fish: Array.from({ length: PER }, () => ({ o: new T.Vector3((r() - 0.5) * 1.4, (r() - 0.5) * 0.5, (r() - 0.5) * 1.0), p: r() * TAU, k: 0.85 + r() * 0.3 })) }));
    const C2 = new T.Vector3(), C3 = new T.Vector3(), tgv = new T.Vector3(), side = new T.Vector3();
    let tpos = 0;
    return (dt, t) => {
      const dev = W.dev || 0;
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
      if (W.fish) {
        const live = Math.round(PER * (0.55 + dev * 0.45));
        W.fish.begin();
        SC.forEach((g) => {
          const a = g.a + t * g.sp * g.dir, a2 = a + 0.02 * g.dir;
          C2.set(Math.cos(a) * g.rx, g.y + Math.sin(a * 2) * 0.3, Math.sin(a * 2) * g.rz * 0.5 + Math.sin(a) * g.rz * 0.6);
          C3.set(Math.cos(a2) * g.rx, g.y + Math.sin(a2 * 2) * 0.3, Math.sin(a2 * 2) * g.rz * 0.5 + Math.sin(a2) * g.rz * 0.6);
          tgv.subVectors(C3, C2).normalize(); side.set(-tgv.z, 0, tgv.x);
          const yaw = Math.atan2(-tgv.z, tgv.x);
          g.fish.forEach((f, i) => {
            if (i >= live) return;
            const wig = Math.sin(t * 3 + f.p) * 0.12;
            v.copy(C2).addScaledVector(tgv, f.o.x * 0.9 + Math.sin(t * 0.8 + f.p) * 0.15).addScaledVector(side, f.o.z + wig); v.y += f.o.y + Math.sin(t * 1.3 + f.p) * 0.06;
            q.setFromAxisAngle(UPV, yaw + Math.sin(t * 6 + f.p) * 0.12); m.compose(v, q, s.setScalar(1.15 * f.k)); W.fish.push(m, WH);
          });
        });
        W.fish.end();
      }
    };
  },
  rose(W, stage) {
    const S = W.BG, WH = new T.Color('#ffffff');
    if (W.K.CARRIAGE && W.loop) W.carr = instSet(bake(W.K.CARRIAGE), W.mats, 3, S);
    const flies = W3D.fx.dust(80, [W.S * 0.78, W.S * 0.2, W.S * 0.78], { color: '#ffcf8a', size: 0.005, opacity: 0.65, speed: 0.3 }); flies.position.y = W.S * 0.1; S.add(flies);
    const pet = ambient(stage, 'petal', 70, [W.S * 0.95, W.S * 0.32, W.S * 0.95], { speed: 0.03, size: 0.009, color: '#f6b6c8', opacity: 0.9 }); S.add(pet.obj); W.fxs.push(pet);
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
  neon(W, stage) {
    const S = W.BG;
    const rain = ambient(stage, 'rain', 260, [W.S * 0.95, W.S * 0.5, W.S * 0.95], { speed: 0.55, size: 0.014, color: '#bcd4ff', opacity: 0 }); S.add(rain.obj); W.fxs.push(rain); W.rain = rain;
    if (!W.K.CAR || !W.loop) return null;
    const N = 16, cars = instSet(bake(W.K.CAR), W.mats, N, S), r = U.rng(9);
    // 車燈光流：每台車前面一道暖白、後面一道紅（越快越長），加法混合，入夜才亮
    const trTex = W3D.assets.canvasTex('ty-trail', 128, 16, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'destination-in';
      const v = x.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.5, 'rgba(0,0,0,1)'); v.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = v; x.fillRect(0, 0, w, h);
    }, { repeat: false });
    const tg0 = new T.PlaneGeometry(1, 1); tg0.rotateX(-PI / 2); tg0.translate(0.5, 0, 0);
    const trails = new T.InstancedMesh(tg0, new T.MeshBasicMaterial({ map: trTex, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }), N * 2);
    trails.instanceColor = new T.InstancedBufferAttribute(new Float32Array(N * 6).fill(1), 3); trails.instanceMatrix.setUsage(35048); trails.frustumCulled = false; trails.renderOrder = 2; S.add(trails);
    W.fxs.push({ dispose: () => { tg0.dispose(); trails.material.dispose(); } });
    const HEAD = new T.Color('#ffe6b8'), TAIL = new T.Color('#ff2a44'), tq = new T.Quaternion(), tm = new T.Matrix4(), ts = new T.Vector3(), tp = new T.Vector3();
    // 路燈光暈（跟薔薇的煤氣燈一樣用一組點精靈）
    let halo = null;
    if (W.lampPos && W.lampPos.length) {
      const n2 = W.lampPos.length, pos = new Float32Array(n2 * 3), g = new T.BufferGeometry();
      W.lampPos.forEach((p2, i) => { pos[i * 3] = p2.x; pos[i * 3 + 1] = p2.y; pos[i * 3 + 2] = p2.z; });
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      halo = new T.Points(g, new T.PointsMaterial({ size: W.u * 2.6, map: glowSprite(), color: '#cfe0ff', transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
      halo.renderOrder = 3; halo.frustumCulled = false; S.add(halo);
      W.fxs.push({ dispose: () => { g.dispose(); halo.material.dispose(); } });
    }
    const PALC = ['#f2f4f8', '#e8404f', '#f3c14b', '#46c8e8', '#9b7bff', '#2c3446', '#ff7ab8', '#4fd1a6'].map((c) => new T.Color(c));
    const C = Array.from({ length: N }, (x, i) => ({ u: (i / N + r() * 0.03) % 1, lane: i % 2 ? 1 : -1, sp: 0.006 + r() * 0.004, c: PALC[i % PALC.length], v: 1 }));
    const m = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), s = new T.Vector3(1.15, 1.15, 1.15), p = new T.Vector3(), tg = new T.Vector3();
    const TL = W.tlights || [], len = W.loop.getLength(), STOP = 1.0 / len, SLOW = 1.6 / len, PAST = 0.5 / len;
    return (dt, t) => {
      const dev = W.dev || 0, n = Math.round((8 + dev * 8) * Math.min(1, (W3D.Q.density || 1) + 0.3)), ph = (t / 14) % 1;
      const nk = clamp((W.mats.U.uLit.value - 0.25) / 0.6, 0, 1);              // 0 白天 → 1 夜晚
      if (W.sglow) W.sglow.material.opacity = 0.16 + nk * 0.84;
      if (halo) halo.material.opacity = nk * 0.85;
      trails.material.opacity = nk * 0.9; trails.visible = nk > 0.02;
      let tn = 0;
      cars.begin();
      C.forEach((c, i) => {
        if (i >= n) return;
        W.loop.getTangentAt(c.u, tg);
        // 紅綠燈（和著色器裡的燈號用同一個時鐘）：前方有紅燈或黃燈 → 慢慢停在停止線前；綠燈再慢慢起步；已經進了路口就直接開過去
        let want = 1;
        for (const L of TL) {
          const d = ((L.u - c.u) * c.lane + 1) % 1;
          if (d > STOP + SLOW || d < PAST) continue;
          const lp = (ph + L.axis * 0.5) % 1;
          if (lp > 0.42 && lp < 0.985) want = Math.min(want, clamp((d - STOP) / SLOW, 0, 1));
        }
        // 跟車：前面同車道的車太近就放慢
        C.forEach((o, j) => { if (j === i || j >= n || o.lane !== c.lane) return; const d = ((o.u - c.u) * c.lane + 1) % 1; if (d < 1.2 / len) want = Math.min(want, clamp((d * len - 0.55) / 0.65, 0, 1)); });
        c.v += (want - c.v) * Math.min(1, dt * (want < c.v ? 4 : 1.6));
        c.u = (c.u + dt * c.sp * c.lane * c.v * (0.9 + dev * 0.5) + 1) % 1;
        W.loop.getPointAt(c.u, p);
        v.set(p.x - tg.z * 0.3 * c.lane, 0.025, p.z + tg.x * 0.3 * c.lane);
        q.setFromAxisAngle(UPV, Math.atan2(-tg.z * c.lane, tg.x * c.lane)); m.compose(v, q, s); cars.push(m, c.c);
        if (trails.visible) {
          const fx = tg.x * c.lane, fz = tg.z * c.lane, Lh = 0.55 + 0.35 * c.v, Lt = 0.3 + 1.1 * c.v;
          tp.set(v.x + fx * 0.28, 0.035, v.z + fz * 0.28); tm.compose(tp, q, ts.set(Lh, 1, 0.24)); trails.setMatrixAt(tn, tm); trails.setColorAt(tn++, HEAD);
          tq.setFromAxisAngle(UPV, Math.atan2(-tg.z * c.lane, tg.x * c.lane) + PI);
          tp.set(v.x - fx * 0.27, 0.035, v.z - fz * 0.27); tm.compose(tp, tq, ts.set(Lt, 1, 0.2)); trails.setMatrixAt(tn, tm); trails.setColorAt(tn++, TAIL);
        }
      });
      cars.end();
      if (trails.visible) { trails.count = tn; trails.instanceMatrix.needsUpdate = true; trails.instanceColor.needsUpdate = true; }
    };
  }
};
/* 新霓市的一天：白天、黃昏、夜晚、清晨（背景、霧、主光、補光、頂燈、霓虹亮度） */
const NEON_SKY = [
  { bg: '#93abc9', fog: '#a3b8d2', key: ['#fff3e2', 2.0], fill: ['#dbe8ff', '#4a5260', 1.0], lamp: 1.5, glow: 0.72, ground: '#ffffff', lit: 0.1, rain: 0, exp: 1.05 },
  { bg: '#3a2a47', fog: '#4a3454', key: ['#ffb07e', 1.15], fill: ['#d0a8d8', '#1c1420', 0.62], lamp: 7, glow: 1.15, ground: '#9a8c98', lit: 0.62, rain: 0, exp: 1.08 },
  // 夜晚：比原本亮一些（手機總覽太暗）——補光、地面、曝光都拉高，霓虹與窗燈全開，下一點細雨
  { bg: '#0c1224', fog: '#121a30', key: ['#b9c6ff', 0.9], fill: ['#93abf2', '#161c30', 0.66], lamp: 3.6, glow: 1.8, ground: '#828aa0', lit: 0.96, rain: 0.42, exp: 1.22 },
  { bg: '#2e3a57', fog: '#3a4766', key: ['#ffd9b8', 1.05], fill: ['#b9c8ef', '#151a26', 0.6], lamp: 5, glow: 1.0, ground: '#a9b0c0', lit: 0.35, rain: 0, exp: 1.08 }
];

const Tycoon3D = { create, WORLD, tileXf, version: '1.0.0' };
if (typeof window !== 'undefined') window.Tycoon3D = Tycoon3D;
export default Tycoon3D;
export { create };
