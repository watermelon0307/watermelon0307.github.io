/* WARMTH 3D SPACE · 模型載入後處理（五個房間共用，第二輪第二階段）。
   1. loadModel(W3D, url)：W3D.assets.model ＋ 把「量化 GLB」還原成 Float32。
      量化由 tools/blender/space/quantize.py 做（位置 int16、法線 int8、UV uint16，每個 primitive 自己的中心與範圍寫在節點 extras.wq）：
      檔案約剩一半；還原在載入時做一次（幾何是引擎快取共用的，所以每個 geometry 只轉一次）。
   2. createBaker(W3D)：把同一個父節點底下的零件依「材質家族」合併成一個 mesh，壓低 draw call——
        uber   不帶貼圖的不透明材質（鉻、金、銀、銅、陶瓷、烤漆、塑膠、鑄鐵、珍珠）：顏色烘進頂點色，粗糙度／金屬度／清漆／珠光烘進 aPbr（vec4），全部共用一支材質；
        emis   自發光（顏色×強度烘進頂點色）；
        tint   貼圖材質裡「只差顏色」的一群：同一張貼圖的絲絨／毛氈／皮革／紙…（紅絲絨＋綠絲絨），以及各種木頭（胡桃木＋深色木＋自己畫的木板）。
               用面積最大的那一種當基準材質，其餘用頂點色調成自己的顏色（絨光也跟著調），UV 依各自的 repeat 換算；
        其餘（大理石、玻璃、自己畫的圖）只合併「同一個材質實例」。
      opts.flat＝true（桌上的小物）：所有不透明材質都烘成 uber（顏色＝材質色×貼圖平均色）；opts.foldKinds＝這個範圍裡可以烘成 uber 的貼圖材質種類（例如擺設裡的皮革書、紙）。
      會開合、會轉的零件（名稱符合 noMerge）不會和別人合併；它自己底下的幾個 primitive 可以互相合併（整個節點一起動，不影響動畫）。
      畫質切換時 requalify() 重建共用材質。
   3. shadowLite：每件大家具只留一個投影的 mesh。 flatten：把一群靜態物件（含 InstancedMesh）壓成一個頂點色 mesh（窗外的雪堆、柵欄、舞台…）。 */
const UBER_KIND = new Set(['chrome', 'gold', 'silver', 'copper', 'ceramic', 'lacquer', 'plastic', 'iron']), WOOD_KIND = new Set(['walnut', 'darkWood', 'oak']);

/** 葉子微微擺動（第四輪）：uber 材質裡名稱像葉子的零件（aPbr.w＝-1）在頂點著色器裡輕輕晃；uSwT＝時間、uSwA＝幅度（減少動態＝0）。 */
export const SWAY = { uSwT: { value: 0 }, uSwA: { value: 0.012 } };
const SWAY_RE = /leaf|kelp|fern|frond|hedge_sway/i;
export const loadStat = { failed: 0, done: 0, onLoad: null };   // done＝載好的模型數、onLoad（載入進度用）；   // 抓了兩次還是失敗的模型數（房間打不開時，用來分辨是不是網路的問題）
export async function loadModel(W3D, url) {
  let m;
  try { m = await W3D.assets.model(url); }
  catch (e) { await new Promise((r) => setTimeout(r, 700)); try { m = await W3D.assets.model(url); } catch (e2) { loadStat.failed++; throw e2; } }   // 網路不穩：等一下再抓一次（失敗的不會留在快取裡）
  dequant(W3D.T, m); loadStat.done++; if (loadStat.onLoad) try { loadStat.onLoad(loadStat); } catch (e) { /* 略過 */ }
  return m;
}

/** 落地的靜態擺設佔了哪些格子（俯視，每格 cell 公尺）：拖家具與混搭找位置時避開，才不會把家具拖進茶車、落地燈、盆栽裡。
    models＝還沒合併的靜態擺設模型；只算離地 yMin–yMax 的頂點（地上的花瓣、貝殼與天花板的吊燈不算）；
    homes＝內建家具預設位置的佔地 [{x,z,hx,hz}]，這些格子先清掉（擺在家具上、貼著家具的小物不算障礙）；o.level(x,z)＝地面高度（平台）。 */
export function occupancy(T, models, B, homes, o = {}) {
  const cell = o.cell || 0.14, y0 = o.yMin == null ? 0.32 : o.yMin, y1 = o.yMax == null ? 1.9 : o.yMax, level = o.level || (() => 0);
  const nx = Math.ceil((B.maxX - B.minX) / cell), nz = Math.ceil((B.maxZ - B.minZ) / cell), grid = new Uint8Array(nx * nz), v = new T.Vector3();
  models.forEach((m) => {
    m.updateWorldMatrix(true, true);
    m.traverse((ob) => {
      const P = ob.isMesh && ob.geometry && ob.geometry.attributes.position; if (!P) return;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(ob.matrixWorld); const h = v.y - level(v.x, v.z); if (h < y0 || h > y1) continue;
        const ix = Math.floor((v.x - B.minX) / cell), iz = Math.floor((v.z - B.minZ) / cell); if (ix >= 0 && iz >= 0 && ix < nx && iz < nz) grid[iz * nx + ix] = 1;
      }
    });
  });
  const span = (x, z, hx, hz, fn) => {
    const a = Math.max(0, Math.floor((x - hx - B.minX) / cell)), b = Math.min(nx - 1, Math.floor((x + hx - B.minX) / cell)), c = Math.max(0, Math.floor((z - hz - B.minZ) / cell)), d = Math.min(nz - 1, Math.floor((z + hz - B.minZ) / cell));
    for (let iz = c; iz <= d; iz++) for (let ix = a; ix <= b; ix++) if (fn(iz * nx + ix)) return true; return false;
  };
  (homes || []).forEach((h) => span(h.x, h.z, h.hx + 0.1, h.hz + 0.1, (k) => { grid[k] = 0; return false; }));
  return { hit: (x, z, hx, hz) => span(x, z, Math.max(0.02, hx - 0.07), Math.max(0.02, hz - 0.07), (k) => grid[k] === 1), grid, nx, nz, cell };
}
/** 透明屋頂的樑：同一支材質的方塊併成一個 mesh（開屋頂只多 2 個 draw call）。bars＝[{ size:[w,h,d], pos:[x,y,z], rz }] */
export function mergeBoxes(T, bars, material) {
  const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), one = new T.Vector3(1, 1, 1);
  const geos = bars.map((b) => { const g = new T.BoxGeometry(...b.size); e.set(0, 0, b.rz || 0); g.applyMatrix4(m4.compose(new T.Vector3(...b.pos), q.setFromEuler(e), one)); return g; });
  const mg = T.mergeGeometries(geos, false); geos.forEach((g) => g.dispose());
  const mesh = new T.Mesh(mg, material); mesh.userData.noPick = true; return mesh;
}

/** 量化屬性 → Float32。node.userData.extras.wq = { p: [[cx,cy,cz,sx,sy,sz]…], t: [[u0,v0,su,sv] | 0…] }（依 primitive 順序）。 */
export function dequant(T, root) {
  root.traverse((n) => {
    const q = n.userData && n.userData.extras && n.userData.extras.wq; if (!q) return;
    const prims = n.isMesh ? [n] : n.children.slice(0, q.p.length);
    prims.forEach((m, i) => {
      const g = m.geometry; if (!g || g.userData.deq) return; g.userData.deq = true;
      const P = g.attributes.position, c = q.p[i];
      if (P && !(P.array instanceof Float32Array)) {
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
      const U = g.attributes.uv, t = q.t && q.t[i];
      if (U && t && !(U.array instanceof Float32Array)) {
        const a = U.array, out = new Float32Array(U.count * 2), k = 1 / 65535;
        for (let j = 0, e = U.count * 2; j < e; j += 2) { out[j] = t[0] + a[j] * k * t[2]; out[j + 1] = t[1] + a[j + 1] * k * t[3]; }
        g.setAttribute('uv', new T.BufferAttribute(out, 2));
      }
      g.boundingBox = null; g.boundingSphere = null;
    });
  });
  return root;
}

/** 陰影只給大件家具、每件只留一個投影的 mesh（體積最大的不動零件）：陰影那一趟每個投影物都要多畫一次。
    list＝家具陣列（{ group, kind, footprint, def }）；noMerge＝會動的零件名稱（優先挑不動的）；整間房只留體積最大的 max 件。 */
export function shadowLite(T, list, noMerge, max = 8) {
  const box = new T.Box3(), sz = new T.Vector3(), re = noMerge || /^$/, picks = [];
  list.forEach((f) => {
    if (!f.group) return; const small = f.kind === 'surface' || f.kind === 'fixed' || (f.footprint && f.footprint[0] * f.footprint[1] < 0.95), k = (f.def && f.def.scale) || 1;
    let best = null, bv = 0, alt = null, av = 0;
    f.group.traverse((o) => {
      if (!o.isMesh) return; const was = o.castShadow; o.castShadow = false; if (small || !was) return;
      if (o.material && (o.material.transparent || o.material.transmission > 0 || /^emissive/.test(o.userData.mn || ''))) return;
      const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); box.copy(g.boundingBox).getSize(sz);
      if (Math.max(sz.x, sz.y, sz.z) * k < 0.8) return;
      const v = Math.max(sz.x, 0.05) * Math.max(sz.y, 0.05) * Math.max(sz.z, 0.05), moving = re.test(o.name) || (o.parent && re.test(o.parent.name));
      if (moving) { if (v > av) { av = v; alt = o; } } else if (v > bv) { bv = v; best = o; }
    });
    const pick = best || alt; if (pick) picks.push([best ? bv : av, pick]);
  });
  picks.sort((a, b) => b[0] - a[0]).slice(0, max).forEach((p) => { p[1].castShadow = true; });   // 整間房最多 max 個投影物（體積最大的幾件）
}

export function createBaker(W3D, bo = {}) {
  const T = W3D.T, tracked = new Set(), mats = {}, tintMats = new Map();
  // 第四輪的特殊質感（房間設定 fx）：candy＝糖果的透光感（材質名稱 RegExp）、pearl＝珍珠虹彩加強（RegExp）、pearlK＝珠光強度
  const FX = bo.fx || {}, fxOf = (mn, fl) => (FX.candy && FX.candy.test(mn) ? 3 : FX.pearl && FX.pearl.test(mn) ? (FX.pearlK || 1.5) : fl.fx ? fl.fx * (FX.pearlK || 1) : SWAY_RE.test(mn) ? -1 : 0);
  const OBC0 = T.MeshStandardMaterial.prototype.onBeforeCompile, KEY0 = T.MeshStandardMaterial.prototype.customProgramCacheKey;
  const lowTier = () => W3D.Q.tier === 'low';
  function patchPbr(m) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uSwT = SWAY.uSwT; sh.uniforms.uSwA = SWAY.uSwA;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPbr;\nvarying vec4 vPbr;\nuniform float uSwT, uSwA;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPbr = aPbr;
        if ( aPbr.w < -0.5 ) { float swP = position.x * 1.7 + position.z * 1.3 + position.y * 0.8; transformed.x += sin( uSwT * 1.1 + swP ) * uSwA; transformed.z += cos( uSwT * 0.83 + swP * 1.3 ) * uSwA * 0.8; vPbr.w = 0.0; }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vPbr;')
        // 珠光（vPbr.w）：隨視角轉色的一層淡虹彩，亮度跟著受光走（和引擎 pearl 同一個算法，強度補上少掉的 iridescence／sheen）
        .replace('#include <opaque_fragment>', `if ( vPbr.w > 2.5 ) {
          // 糖果：光從裡面透出來（邊緣與背光那側亮一點、顏色更飽和），再加一點糖衣的高光
          float cNV = clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
          vec3 cB = diffuseColor.rgb, cS = cB * cB * 1.6 + cB * 0.15;
          float cL = clamp( dot( outgoingLight, vec3( 0.45 ) ), 0.0, 1.2 );
          outgoingLight += cS * ( 0.22 + 0.78 * pow( 1.0 - cNV, 2.2 ) ) * ( 0.35 + 0.65 * cL );
          outgoingLight += vec3( 1.0, 0.95, 0.92 ) * pow( 1.0 - cNV, 5.0 ) * 0.12 * cL;
        } else if ( vPbr.w > 0.01 ) {
          float pNV = clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
          vec3 pC = 0.5 + 0.5 * cos( 6.2831 * ( pNV * 1.25 + vec3( 0.02, 0.35, 0.68 ) ) );
          outgoingLight += pC * ( 0.16 + 0.84 * pow( 1.0 - pNV, 1.2 ) ) * 0.85 * vPbr.w * clamp( dot( outgoingLight, vec3( 0.4 ) ), 0.0, 1.0 );
          outgoingLight += vec3( 1.0, 0.83, 0.89 ) * pow( 1.0 - pNV, 3.0 ) * 0.10 * vPbr.w * clamp( dot( outgoingLight, vec3( 0.5 ) ), 0.0, 1.0 );
        }
        #include <opaque_fragment>`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vPbr.x;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= vPbr.y;')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= vPbr.z;\n#endif');
    };
    m.customProgramCacheKey = () => 'space-uber';
    return m;
  }
  const make = {
    uber() {
      const o = { color: '#ffffff', vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1.1 };
      const m = lowTier() ? new T.MeshStandardMaterial(o) : new T.MeshPhysicalMaterial(Object.assign(o, { clearcoat: 1, clearcoatRoughness: 0.04 }));
      return patchPbr(m);
    },
    emis() {
      const m = new T.MeshStandardMaterial({ color: '#1f1f1f', roughness: 0.32, metalness: 0, emissive: new T.Color('#ffffff'), emissiveIntensity: 1, vertexColors: true });
      m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float eNV = clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 ); totalEmissiveRadiance *= vColor.rgb * mix( 0.42, 1.0, eNV * eNV ); }'); };
      m.customProgramCacheKey = () => 'space-emis';
      return m;
    }
  };
  /** 共用材質：fam＝'uber'|'emis'；scope 讓不同群組各用一支（例如家具的自發光要跟著日夜調強度，建築的不用）。 */
  function mat(fam, scope) {
    const k = fam + ':' + (scope || '');
    if (!mats[k]) { const m = make[fam](); m.userData.w3dKeep = true; m.userData.fam = fam; m.name = 'space:' + fam; mats[k] = m; }
    return mats[k];
  }
  /** tint 家族的基準材質（開頂點色；有絨光的讓絨光顏色也跟著頂點色）。src＝{ kind, params }（引擎材質，可依畫質重建）或直接複製 base。 */
  function tintMat(base, src) {
    const key = src ? 'w:' + src.kind + JSON.stringify(src.params) : 'c:' + base.uuid;
    if (!tintMats.has(key)) {
      // 第一次直接複製基準材質（外觀完全一樣）；畫質切換後用引擎重建（velvet 的參數存的是乘過 0.4 的顏色，要先還原，否則越切越黑）
      const m = src ? W3D.mat[src.kind](src.kind === 'velvet' ? Object.assign({}, src.params, { color: new T.Color(src.params.color).multiplyScalar(2.5) }) : src.params) : base.clone();
      m.vertexColors = true; m.userData.w3dKeep = true; m.userData.fam = 'tint'; if (base && base.name) m.name = base.name;
      if (m.sheen > 0) { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#if defined( USE_SHEEN ) && defined( USE_COLOR )\nmaterial.sheenColor *= vColor.rgb;\n#endif'); }; m.customProgramCacheKey = () => 'space-tint'; }
      tintMats.set(key, m);
    }
    return tintMats.get(key);
  }
  const avgCache = new WeakMap(); let avgCv = null;
  /** 貼圖的平均色（線性）；讀不到就當白色。 */
  function avgMap(tex) {
    const im = tex && tex.image; if (!im) return [1, 1, 1];
    if (avgCache.has(im)) return avgCache.get(im);
    let out = [1, 1, 1];
    try {
      avgCv = avgCv || Object.assign(document.createElement('canvas'), { width: 8, height: 8 });
      const g = avgCv.getContext('2d', { willReadFrequently: true }); g.clearRect(0, 0, 8, 8); g.drawImage(im, 0, 0, 8, 8);
      const d = g.getImageData(0, 0, 8, 8).data, lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; let r = 0, gg = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += lin(d[i]); gg += lin(d[i + 1]); b += lin(d[i + 2]); }
      out = [r / 64, gg / 64, b / 64];
    } catch (e) { /* 讀不到就用白色 */ }
    avgCache.set(im, out); return out;
  }
  const kindOf = (m) => m.userData && m.userData.w3d && m.userData.w3d.kind;
  /** 這個材質「遠看」的顏色與質感（烘成 uber 用）。 */
  function flat(m) {
    const a = avgMap(m.map), k = kindOf(m); let r = m.color.r * a[0], g = m.color.g * a[1], b = m.color.b * a[2], ro = m.roughness, cc = m.clearcoat || 0;
    if (k === 'velvet' || k === 'felt') { const s = m.sheenColor || m.color, q = k === 'velvet' ? 0.16 : 0.06; r = r * 1.5 + s.r * q; g = g * 1.5 + s.g * q; b = b * 1.5 + s.b * q; ro = 0.95; }
    else if (k === 'wax') { r += 0.05; g += 0.03; b += 0.01; }
    if (!k && m.emissive && m.emissiveIntensity) { r += m.emissive.r * m.emissiveIntensity; g += m.emissive.g * m.emissiveIntensity; b += m.emissive.b * m.emissiveIntensity; }
    else if (m.roughnessMap && k !== 'iron') ro = Math.min(1, ro * 0.66);
    return { r, g, b, ro: Math.max(0.03, Math.min(1, ro)), me: m.metalness || 0, cc, fx: k === 'pearl' ? 1 : 0 };
  }
  const uvT = (tex) => (tex ? { rx: tex.repeat.x, ry: tex.repeat.y, cx: tex.center.x, cy: tex.center.y, ox: tex.offset.x, oy: tex.offset.y } : { rx: 1, ry: 1, cx: 0, cy: 0, ox: 0, oy: 0 });
  const box = new T.Box3(), sz = new T.Vector3();
  function maxDim(o) { const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); box.copy(g.boundingBox).getSize(sz); const s = o.scale; return Math.max(sz.x * Math.abs(s.x), sz.y * Math.abs(s.y), sz.z * Math.abs(s.z)); }
  const dimGlow = (m) => Math.max(m.emissive.r, m.emissive.g, m.emissive.b) * m.emissiveIntensity < 0.08;   // 幾乎不發光（雪的微光）：當成底色的一點提亮
  const plainStd = (m) => m.isMeshStandardMaterial && !m.emissiveMap && !m.alphaMap && dimGlow(m) && m.onBeforeCompile === OBC0 && m.customProgramCacheKey === KEY0;
  function family(o, small, opts) {
    const m = o.material, mn = o.userData.mn || '';
    if (!m || Array.isArray(m) || o.userData.screen || mn.indexOf('canvas_') === 0) return null;
    const k = kindOf(m);
    if (m.transparent || m.transmission > 0 || m.alphaTest > 0 || m.side === T.DoubleSide) return 'm:' + m.uuid;
    if (k === 'emissive') return 'emis';
    if (mn.indexOf('art_') === 0) return 'm:' + m.uuid;
    if (opts.flat && m.isMeshStandardMaterial && (m.emissive.getHex() === 0 || m.emissiveIntensity === 0 || k === 'wax')) return 'uber';
    if (k === 'pearl' || UBER_KIND.has(k)) return 'uber';
    if (opts.foldKinds && opts.foldKinds.has(k)) return 'uber';
    if (!k && plainStd(m) && !m.map && !m.normalMap && !m.bumpMap && !m.roughnessMap && !m.metalnessMap && !(m.iridescence > 0) && !(m.sheen > 0)) return 'uber';
    if (opts.tint === false || !m.map) return 'm:' + m.uuid;
    const rot = m.map.rotation || 0;
    if (WOOD_KIND.has(k) || (!k && WOOD_KIND.has(mn.split('_')[0]) && plainStd(m))) return 'tint:wood:' + rot;                      // 各種木頭可以互相併
    if (k && k !== 'marble' && k !== 'blackStone' && !(m.iridescence > 0)) return 'tint:' + k + ':' + (m.map.source ? m.map.source.uuid : m.map.uuid) + ':' + rot;   // 同一張貼圖、只差顏色
    return 'm:' + m.uuid;
  }
  /** 合併 root 底下的零件。opts：{ noMerge: RegExp（會動的零件名稱）, keep: Set（不能動的材質名稱，例如裝修會換色的）, scope, emisScope,
      flat, foldKinds: Set, tint:false（不做 tint 家族）, deep:true（靜態模型：跨節點合併） } */
  function bake(root, opts = {}) {
    const noMerge = opts.noMerge || /^$/, keep = opts.keep || new Set(), small = opts.small == null ? 0.22 : opts.small, groups = new Map();
    const deepOn = !!opts.deep, inv = new T.Matrix4(), rel = new T.Matrix4(), deepSet = new Set();
    if (deepOn) { root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert(); }
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.parent || !o.geometry || !o.geometry.attributes.position) return;
      if (o.name && noMerge.test(o.name)) return;
      let fam = keep.has(o.userData.mn) ? (o.material && !Array.isArray(o.material) ? 'm:' + o.material.uuid : null) : family(o, small, opts); if (!fam) return;
      let moving = false; for (let p = o.parent; p && p !== root; p = p.parent) if (p.name && noMerge.test(p.name)) { moving = true; break; }
      if (moving && fam === 'emis') fam = 'm:' + o.material.uuid;          // 會動的節點裡的燈：維持原材質（互動會直接改它的亮度）
      const deep = deepOn && !moving; if (deep) deepSet.add(o);            // deep：整個模型（不會動的部分）跨節點合併，掛回 root
      const k = (deep ? 'ROOT' : o.parent.uuid) + '|' + fam; (groups.get(k) || groups.set(k, []).get(k)).push(o);
    });
    let saved = 0;
    groups.forEach((list, key) => {
      if (list.length < 2) return;
      const famK = key.slice(key.indexOf('|') + 1), fam = famK.indexOf('tint') === 0 ? 'tint' : famK, vc = fam === 'uber' || fam === 'emis';
      try {
        let base = null, bT = null, bF = null;
        if (fam === 'tint' && list.some((o) => o.material !== list[0].material)) {
          // 基準＝最亮的那一種：把亮的木紋／布紋調暗很自然；反過來（用深色貼圖調亮）會把貼圖的色差放大成一片紅
          const lum = (m) => { const a = avgMap(m.map); return Math.min(m.color.r * a[0], m.color.g * a[1], m.color.b * a[2]); };   // 三個色版裡最小的那個越大越「白」，當基準時其他顏色的倍率才不會爆掉
          base = list.slice().sort((a, b) => lum(b.material) - lum(a.material))[0].material; bT = uvT(base.map); bF = avgMap(base.map);
        }
        const deep = deepSet.has(list[0]);
        const geos = list.map((o) => {
          o.updateMatrix();
          const g = o.geometry.clone(); g.applyMatrix4(deep ? rel.multiplyMatrices(inv, o.matrixWorld) : o.matrix);
          for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal' && (vc || n !== 'uv')) g.deleteAttribute(n);
          if (!g.attributes.normal) g.computeVertexNormals();
          if (!g.index) { const idx = new Uint32Array(g.attributes.position.count); for (let i = 0; i < idx.length; i++) idx[i] = i; g.setIndex(new T.BufferAttribute(idx, 1)); }
          const n = g.attributes.position.count, m = o.material;
          if (base) {   // 只差顏色的貼圖材質併成一個：頂點色＝相對於基準材質的色差；UV 換算到基準貼圖的 repeat
            const same = m.map && base.map && (m.map.source || m.map) === (base.map.source || base.map), a = same ? bF : avgMap(m.map), col = new Float32Array(n * 3);
            const cl = (v) => (same ? Math.min(40, v) : Math.min(3, v)), r = cl(m.color.r * a[0] / Math.max(1e-3, base.color.r * bF[0])), gg = cl(m.color.g * a[1] / Math.max(1e-3, base.color.g * bF[1])), b = cl(m.color.b * a[2] / Math.max(1e-3, base.color.b * bF[2]));
            for (let i = 0; i < n; i++) { col[i * 3] = r; col[i * 3 + 1] = gg; col[i * 3 + 2] = b; }
            g.setAttribute('color', new T.BufferAttribute(col, 3));
            if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(n * 2), 2));
            if (m !== base) { const t = uvT(m.map), uv = g.attributes.uv.array; for (let i = 0; i < uv.length; i += 2) { const u = (uv[i] - t.cx) * t.rx + t.cx + t.ox, v = (uv[i + 1] - t.cy) * t.ry + t.cy + t.oy; uv[i] = (u - bT.ox - bT.cx) / bT.rx + bT.cx; uv[i + 1] = (v - bT.oy - bT.cy) / bT.ry + bT.cy; } }
          } else if (vc) {
            const col = new Float32Array(n * 3), fl = fam === 'uber' ? flat(m) : null; let r = m.color.r, gg = m.color.g, b = m.color.b;
            if (fl) { r = fl.r; gg = fl.g; b = fl.b; }
            if (fam === 'emis') { const e = m.emissive, I = m.emissiveIntensity; r = e.r * I; gg = e.g * I; b = e.b * I; }
            for (let i = 0; i < n; i++) { col[i * 3] = r; col[i * 3 + 1] = gg; col[i * 3 + 2] = b; }
            g.setAttribute('color', new T.BufferAttribute(col, 3));
            if (fam === 'uber') { const fx = fxOf(o.userData.mn || '', fl), pb = new Float32Array(n * 4); for (let i = 0; i < n; i++) { pb[i * 4] = fl.ro; pb[i * 4 + 1] = fl.me; pb[i * 4 + 2] = fl.cc; pb[i * 4 + 3] = fx; } g.setAttribute('aPbr', new T.BufferAttribute(pb, 4)); }
          } else if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(n * 2), 2));
          return g;
        });
        const mg = T.mergeGeometries(geos, false); geos.forEach((g) => g.dispose()); if (!mg) return;
        const first = list[0], scope = fam === 'emis' ? (opts.emisScope || opts.scope || '') : '';
        const mesh = new T.Mesh(mg, vc ? mat(fam, scope) : base ? tintMat(base) : first.material);
        mesh.name = first.name; mesh.castShadow = list.some((o) => o.castShadow); mesh.receiveShadow = first.receiveShadow; mesh.userData = Object.assign({}, first.userData);
        if (vc) { mesh.userData.mn = fam === 'emis' ? 'emissive_vc' : fam + '_vc'; mesh.userData.fam = fam; mesh.userData.famScope = scope; tracked.add(mesh); }
        else if (base) { mesh.userData.mn = (base.name || 'tint') + '+'; mesh.userData.fam = 'tint'; mesh.userData.tintSrc = base.userData.w3d ? { kind: base.userData.w3d.kind, params: base.userData.w3d.params } : null; tracked.add(mesh); }
        (deep ? root : first.parent).add(mesh); list.forEach((o) => o.parent.remove(o)); saved += list.length - 1;
      } catch (e) { /* 合併失敗就維持原樣 */ }
    });
    return saved;
  }
  /** 把一群靜態物件（Mesh／InstancedMesh，材質是不帶貼圖的標準材質）壓成一個頂點色 mesh，放回 parent。回傳新的 mesh（原物件被移除）。 */
  function flatten(parent, objs, o = {}) {
    const geos = [], m4 = new T.Matrix4(), col = new T.Color(), inv = new T.Matrix4(), rel = new T.Matrix4();
    parent.updateWorldMatrix(true, false); inv.copy(parent.matrixWorld).invert();
    objs.forEach((ob) => {
      if (!ob || !ob.geometry) return; ob.updateWorldMatrix(true, false); rel.multiplyMatrices(inv, ob.matrixWorld); const m = ob.material, fl = flat(m), n = ob.isInstancedMesh ? ob.count : 1;
      const em = m.emissive && m.emissiveIntensity ? m.emissive.clone().multiplyScalar(m.emissiveIntensity * 0.6) : null;
      for (let i = 0; i < n; i++) {
        let g = ob.geometry.clone(); if (ob.isInstancedMesh) { ob.getMatrixAt(i, m4); g.applyMatrix4(m4); } g.applyMatrix4(rel);
        for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
        if (g.index) { const ng = g.toNonIndexed(); g.dispose(); g = ng; }
        const c = g.attributes.position.count, ca = new Float32Array(c * 3), pb = new Float32Array(c * 4); let r = fl.r, gg = fl.g, b = fl.b;
        if (ob.isInstancedMesh && ob.instanceColor) { ob.getColorAt(i, col); r *= col.r; gg *= col.g; b *= col.b; }
        if (em) { r += em.r; gg += em.g; b += em.b; }
        for (let j = 0; j < c; j++) { ca[j * 3] = r; ca[j * 3 + 1] = gg; ca[j * 3 + 2] = b; pb[j * 4] = fl.ro; pb[j * 4 + 1] = fl.me; pb[j * 4 + 2] = fl.cc; pb[j * 4 + 3] = fl.fx; }
        g.setAttribute('color', new T.BufferAttribute(ca, 3)); g.setAttribute('aPbr', new T.BufferAttribute(pb, 4)); geos.push(g);
      }
    });
    if (!geos.length) return null;
    const mg = T.mergeGeometries(geos, false); geos.forEach((g) => g.dispose()); if (!mg) return null;
    const mesh = new T.Mesh(mg, mat('uber', '')); mesh.userData.fam = 'uber'; mesh.userData.famScope = ''; mesh.userData.noPick = true; mesh.castShadow = !!o.cast; mesh.receiveShadow = o.receive !== false; mesh.name = o.name || 'flat'; tracked.add(mesh);
    objs.forEach((ob) => { if (ob && ob.parent) ob.parent.remove(ob); if (ob && ob.isInstancedMesh && ob.dispose) ob.dispose(); });
    parent.add(mesh); return mesh;
  }
  /** 畫質切換：共用材質依新畫質重建（引擎不會動 w3dKeep 的材質）。 */
  function requalify() {
    const old = Object.assign({}, mats); for (const k in mats) delete mats[k];
    const oldTint = []; tintMats.forEach((m, k) => { if (k.charAt(0) === 'w') { oldTint.push(m); tintMats.delete(k); } });
    tracked.forEach((mesh) => {
      if (!mesh.parent) { tracked.delete(mesh); return; } const prev = mesh.material;
      if (mesh.userData.fam === 'tint') { if (mesh.userData.tintSrc) { mesh.material = tintMat(prev, mesh.userData.tintSrc); if (prev !== mesh.material) oldTint.push(prev); } return; }
      mesh.material = mat(mesh.userData.fam, mesh.userData.famScope);
      if (prev && prev.emissiveIntensity != null && mesh.userData.fam === 'emis') mesh.material.emissiveIntensity = prev.emissiveIntensity;
    });
    for (const k in old) old[k].dispose();
    new Set(oldTint).forEach((m) => { tintMats.forEach((v, k) => { if (v === m) tintMats.delete(k); }); m.dispose(); });
  }
  return { bake, flatten, requalify, mat, tracked, flat, dispose() { tracked.clear(); for (const k in mats) { mats[k].dispose(); delete mats[k]; } tintMats.forEach((m) => m.dispose()); tintMats.clear(); } };
}
