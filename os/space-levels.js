/* WARMTH 3D SPACE · 多樓層與娃娃屋剖面（第三輪）
   每間房四層：閣樓 attic、主屋 main（原本的房間）、花園 garden、地下收藏室 cellar。
   世界座標（剖面圖＝把四層照這個位置擺在一起；樓層之間留一段空隙，像「展開的娃娃屋」，從斜上方每一層的地板都看得到）：
     attic  地板 y=5.8，和主屋同一塊地基（x ±3.97、z ±3.27）；剖面時屋頂前半拿掉
     main   原點（原本的房間）
     garden 主屋正前方的一塊地（頂面 y=-0.32、z 3.75…10.15）
     cellar 花園底下再往下一段（地板 y=-6.1、z 3.95…9.95），四周是土層
   繪製的原則：
     ・進到某一層：只畫那一層（主屋的窗外景色、其他層全部藏起來）；
     ・剖面圖：目前那層完整畫，其他層用簡化模型（Blender 匯出的 px_<層>.glb，頂點色、一層一個 draw call；主屋的簡化模型是執行時把房間壓成一個頂點色 mesh）。
   燈光沿用主屋那一組（數量不變，換層不會重新編譯 shader）：每層有自己的位置與顏色，剖面圖有自己的一組，換場時兩組之間內插。
   每層有自己的存檔（space-store 的 roomState('<房間>@<層>')）：家具擺設、裝修、混搭都分開存。
   各房間的樓層內容寫在 space-lv-<房間>.js（default export { attic, garden, cellar, house }）。 */
import { loadModel, createBaker, shadowLite, SWAY } from './space-merge.js';
import { petHost, petGo, petUpdate, petTap } from './space-pet.js';
import { gardenWeather } from './space-lv-wx.js';
import { look, lookAt, markGlow, halos, flick, beam, dust } from './space-look.js';

export const LAYOUT = {
  attic: { zh: '閣樓', en: 'ATTIC', c: [0, 5.8, 0], box: [[-3.97, 5.8, -3.27], [3.97, 8.6, 3.27]], tag: [-4.25, 6.9, 1.2] },
  main: { zh: '主屋', en: 'LIVING', c: [0, 0, 0], box: [[-3.97, 0, -3.27], [3.97, 3.2, 3.27]], tag: [-4.25, 1.4, 1.6] },
  garden: { zh: '花園', en: 'GARDEN', c: [0, -0.32, 6.95], box: [[-4.1, -0.32, 3.75], [4.1, 1.7, 10.15]], tag: [-4.35, 0.2, 8.6] },
  cellar: { zh: '地下收藏室', en: 'CELLAR', c: [0, -6.1, 6.95], box: [[-3.97, -6.1, 3.95], [3.97, -3.1, 9.95]], tag: [-4.35, -4.6, 9.2] }
};
export const ORDER = ['attic', 'main', 'garden', 'cellar'];
const HOUSE_BOX = [[-4.5, -6.4, -3.7], [4.5, 8.9, 10.4]];
const NO_MERGE = /(door|lid|flap|cover|knob|drawer|page|lens|screen|flag|bell|glass|canvas|lamp|flame|fire|petal|_l\d|curtain|rod|star|ball|orb|card|letter|toy|coin|wheel|needle|scope|fan|hand|arm|wing|tail|plush|bulb|bubble|kelp|leaf|swing|chime|_hat|horse|gift_|pond_|tree|snowman|sled|sway|spin|_water|pend|float|neon_)/i;
const FOLD_FURN = new Set(['concrete', 'brass', 'brushedMetal']);
/** 第四輪「有人住過」的擺設（tools/blender/space/dress.py）用的預設材質：房間自己的材質表有同名的就用房間的。 */
const DRESS_MATS = {
  ceramic_dWax: { color: '#f3e6cc', roughness: 0.55 }, ceramic_dTerra: { color: '#b8643c', roughness: 0.8 }, ceramic_dLeaf: { color: '#4f8a4a', roughness: 0.55 }, ceramic_dLeaf2: { color: '#86b060', roughness: 0.55 },
  ceramic_dAmber: { color: '#c98a2a', roughness: 0.25 }, ceramic_dBottle: { color: '#3f7a62', roughness: 0.2 }, ceramic_dRuby: { color: '#a02438', roughness: 0.3 }, ceramic_dPaper: { color: '#efe4cc', roughness: 0.8 }, ceramic_dWicker: { color: '#b8894e', roughness: 0.85 }
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (x) => x * x * (3 - 2 * x);

/* ───────────────────────── 簡化模型：把一群物件壓成一個頂點色 mesh（不動原物件） ───────────────────────── */
/** roots 底下「看得到的不透明 mesh」依世界座標壓成一個頂點色幾何（顏色＝材質遠看的顏色×原本的頂點色＋自發光）。
    o.min＝太小的零件不收（公尺，看包圍球半徑）；o.flat(material)→{r,g,b}（拿 baker 的遠看顏色）；o.skip(obj)→true 不收。 */
export function snapshot(T, roots, o = {}) {
  const geos = [], m3 = new T.Matrix3(), col = new T.Color(), sph = new T.Sphere(), minR = o.min == null ? 0.05 : o.min;
  let tris = 0;
  const visibleChain = (ob) => { for (let p = ob; p; p = p.parent) if (!p.visible) return false; return true; };
  roots.forEach((rt) => {
    if (!rt) return; rt.updateMatrixWorld(true);
    rt.traverse((ob) => {
      if (!ob.isMesh || ob.isInstancedMesh || ob.isSkinnedMesh || !ob.geometry || !ob.geometry.attributes.position) return;
      if (ob.userData.noSnap || (o.skip && o.skip(ob)) || !visibleChain(ob)) return;
      const m = Array.isArray(ob.material) ? ob.material[0] : ob.material; if (!m || m.visible === false) return;
      if (m.transparent && m.opacity < 0.9) return; if (m.transmission > 0.2) return; if (m.isShaderMaterial || m.isPointsMaterial || m.isSpriteMaterial || m.isLineBasicMaterial) return;
      const g0 = ob.geometry; if (!g0.boundingSphere) g0.computeBoundingSphere();
      sph.copy(g0.boundingSphere).applyMatrix4(ob.matrixWorld); if (sph.radius < minR) return;
      let g = new T.BufferGeometry(); g.setAttribute('position', g0.attributes.position.clone());
      if (g0.attributes.normal) g.setAttribute('normal', g0.attributes.normal.clone()); else g.computeVertexNormals();
      if (g0.index) g.setIndex(g0.index.clone());
      g.applyMatrix4(ob.matrixWorld);
      const n = g.attributes.position.count, ca = new Float32Array(n * 3);
      const fl = o.flat ? o.flat(m) : { r: m.color ? m.color.r : 0.7, g: m.color ? m.color.g : 0.7, b: m.color ? m.color.b : 0.7 };
      let er = 0, eg = 0, eb = 0; if (m.emissive && m.emissiveIntensity) { er = m.emissive.r * m.emissiveIntensity * 0.5; eg = m.emissive.g * m.emissiveIntensity * 0.5; eb = m.emissive.b * m.emissiveIntensity * 0.5; }
      const vc = m.vertexColors && g0.attributes.color ? g0.attributes.color : null;
      for (let i = 0; i < n; i++) {
        let r = fl.r, gg = fl.g, b = fl.b; if (vc) { r *= vc.getX(i); gg *= vc.getY(i); b *= vc.getZ(i); }
        ca[i * 3] = r + er; ca[i * 3 + 1] = gg + eg; ca[i * 3 + 2] = b + eb;
      }
      g.setAttribute('color', new T.BufferAttribute(ca, 3));
      if (!g.index) { const idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new T.BufferAttribute(idx, 1)); }
      tris += g.index.count / 3; geos.push(g);
    });
  });
  if (!geos.length || !T.mergeGeometries) return null;
  const mg = T.mergeGeometries(geos, false); geos.forEach((g) => g.dispose()); if (!mg) return null;
  mg.computeBoundingSphere();
  const mesh = new T.Mesh(mg, o.material || pxMat(T)); mesh.name = o.name || 'snapshot'; mesh.userData.noPick = !o.pick; mesh.userData.tris = tris;
  mesh.castShadow = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
  return mesh;
}
let PXM = null, PXG = null;
/** 簡化模型共用的兩支材質（整個頁面就這兩個 shader）：一般面＝頂點色＋粗糙；發光面（窗、燈）＝頂點色、不受光。 */
export function pxMat(T) { if (!PXM) { PXM = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.04, flatShading: true }); PXM.name = 'px'; PXM.userData.w3dKeep = true; } return PXM; }
function pxGlow(T) { if (!PXG) { PXG = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); PXG.name = 'pxglow'; PXG.userData.w3dKeep = true; } return PXG; }

/* ───────────────────────── 一層樓（閣樓、花園、地下室）的建置 ───────────────────────── */
/** cfg（space-lv-<房間>.js 的一層）：
     shell: GLB 名稱（節點 W_<牆> 會朝鏡頭降下、其餘是地板與固定擺設）；walls: { <牆>: [nx, nz, 門檻?] }
     furniture: [{ id, glb, name, at:[x,z], y, ry, kind:'floor'|'surface'|'fixed', footprint:[w,d], scale, app:{href,label}|{label,soon}, tip, act(ctx,f,env), top, focus }]
     light: { fill:{sky,ground,d,n}, sun:{pos,target,color,colorN,d,n,area}, spot:{pos,target,color,d,n,angle}, pts:[{pos,color,d,n,dist}], env:[d,n], exp:[d,n], fog:{day,night,d,n}, bg:[day,night] }（位置都是這一層的區域座標）
     camera: { view:{az,pol}, fov, minDist, maxDist, fit:{width,cy} }, decor: { wall:[{id,name,css,set:{材質名:色}}], floor:[…] }
     mats(W3D,T)、setup(env)→{ update, floorTap, setWeather, reveal, dispose }、bounds:{minX,maxX,minZ,maxZ}（區域）、blockAt(x,z,hx,hz)（區域） */
export async function buildLevel(ctx, def, id, cfg, shared) {
  const { W3D, T, stage, audio } = ctx, LY = LAYOUT[id], C = LY.c, tw = W3D.anim.tween;
  const BASE = '../assets/models/space/' + def.dir + '/', trace = ctx.q.get('trace'), T0 = performance.now();
  const root = new T.Group(); root.name = 'lv:' + id; root.visible = false; ctx.scene.add(root);
  const baker = createBaker(W3D, { fx: def.fx }), keep = new Set(), skipped = [];
  for (const k in (cfg.decor || {})) (cfg.decor[k] || []).forEach((o) => Object.keys(o.set || {}).forEach((n) => keep.add(n)));
  (cfg.keep || []).forEach((n) => keep.add(n));
  const table = Object.assign({}, DRESS_MATS, def.matTable ? def.matTable(W3D, T) : {}, cfg.mats ? cfg.mats(W3D, T) : {}), cache = new Map();
  async function ld(name, merge = true, opts = {}) {
    const m = await loadModel(W3D, BASE + name + '.glb');
    m.traverse((o) => { if (o.isMesh && o.material) o.userData.mn = (def.canon && def.canon[o.material.name]) || o.material.name; });
    W3D.assets.applyMaterials(m, table, { cache });
    markGlow(T, m, { child: !!opts.child });
    if (merge) baker.bake(m, Object.assign({ noMerge: NO_MERGE, keep, scope: opts.scope || 'lv' + id, foldKinds: FOLD_FURN, deep: !!opts.deep }, opts.bake || {}));
    return m;
  }
  // —— 建築：W_<牆> 各自一組（朝鏡頭降低）、其餘合併 —— //
  const arch = new T.Group(); arch.name = 'arch'; arch.position.set(C[0], C[1], C[2]); root.add(arch);
  const walls = [], ground = new T.Group(); ground.name = 'ground'; arch.add(ground);
  let sm = null; if (cfg.shell) { try { sm = await ld(cfg.shell, false, { child: true }); } catch (e) { console.warn('[space:lv] 建築', id, e); skipped.push(cfg.shell); } }
  if (sm) {
    for (const nd of sm.children.slice()) {
      const wm = /^W_([a-z]+)/i.exec(nd.name || ''), wk = wm && wm[1].toLowerCase(), n = wk && cfg.walls && cfg.walls[wk];
      if (n) {
        const g = new T.Group(); g.name = 'wall:' + wk; g.position.copy(nd.position); nd.position.set(0, 0, 0); g.add(nd); arch.add(g);
        nd.traverse((o) => { if (o.isMesh) { o.userData.noPick = true; o.receiveShadow = true; o.castShadow = false; } });
        baker.bake(g, { noMerge: NO_MERGE, keep, scope: 'lvarch', deep: true });
        const detail = []; g.traverse((o) => { if (o.isMesh && /glass|lamp|deco|det/i.test(o.name + ' ' + (o.userData.mn || ''))) detail.push(o); });
        walls.push({ group: g, n: [n[0], n[1], n[2] == null ? 0.1 : n[2]], id: wk, detail, roof: /^roof/.test(wk), dress: /_d$/i.test(nd.name) });   // W_<牆>_d：靠那面牆的擺設（第四輪），牆降下去時整組藏起來
      } else ground.add(nd);
    }
  }
  for (const s of cfg.statics || []) { try { const m = await ld(s.glb || s, false); if (s.pos) m.position.set(...s.pos); ground.add(m); } catch (e) { skipped.push(s.glb || s); } }
  ground.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = !!(o.userData.mn && /cast/.test(o.userData.mn)); o.userData.noPick = true; } });
  baker.bake(ground, { noMerge: NO_MERGE, keep, scope: 'lvarch', deep: true });
  if (trace) console.log('[space:lv]', id, 'shell', Math.round(performance.now() - T0));

  // —— 家具 —— //
  const fu = [], byId = {}, supports = [];
  const B = cfg.bounds || { minX: -3.55, maxX: 3.55, minZ: -2.85, maxZ: 2.85 };
  const bounds = { minX: B.minX + C[0], maxX: B.maxX + C[0], minZ: B.minZ + C[2], maxZ: B.maxZ + C[2] };
  await Promise.all((cfg.furniture || []).map(async (d) => {
    let m = null;
    try { m = d.build ? await d.build({ W3D, T, ld }) : await ld(d.glb, true); } catch (e) { console.warn('[space:lv] 家具', d.id, e); skipped.push(d.id); return; }
    const g = new T.Group(); g.name = 'f:' + d.id; g.add(m); g.scale.setScalar(d.scale || 1); root.add(g);
    m.traverse((o) => { if (o.isMesh) { o.castShadow = d.kind !== 'surface' && !d.noShadow; o.receiveShadow = true; } });
    const hx = d.at[0] + C[0], hz = d.at[1] + C[2], hy = (d.y || 0) + C[1];
    const f = { id: d.id, name: d.name, kind: d.kind || 'floor', group: g, footprint: d.footprint || [0.8, 0.8], home: { x: hx, y: hy, z: hz, ry: d.ry || 0, on: d.on || null }, tip: d.tip || '', app: d.app || null, def: d, fixed: !!d.fixed || d.kind === 'fixed', focusDist: d.focus, lv: id, topY: d.top };
    g.position.set(hx, hy, hz); g.rotation.y = d.ry || 0;
    if (d.top) {   // 桌面：可以把小擺設放上去（看不見的承托面）
      const s = new T.Mesh(new T.BoxGeometry(f.footprint[0] * 0.92, 0.02, f.footprint[1] * 0.92), new T.MeshBasicMaterial({ visible: false }));
      s.position.set(0, d.top, 0); s.userData.owner = d.id; s.userData.noSnap = true; g.add(s); supports.push(s);
    }
    fu.push(f); byId[d.id] = f;
  }));
  fu.sort((a, b) => (cfg.furniture.findIndex((d) => d.id === a.id) - cfg.furniture.findIndex((d) => d.id === b.id)));
  fu.filter((f) => f.kind === 'surface' && f.home.on && byId[f.home.on]).forEach((f) => { const h = byId[f.home.on]; f.home.y = h.home.y + (h.topY || 0) * (h.def.scale || 1); });
  shadowLite(T, fu, NO_MERGE, cfg.casters || 6);
  // 地板（點地板、放小擺設用；看不見）
  const floorPick = new T.Mesh(new T.PlaneGeometry(bounds.maxX - bounds.minX + 0.6, bounds.maxZ - bounds.minZ + 0.6), new T.MeshBasicMaterial({ visible: false }));
  floorPick.rotation.x = -Math.PI / 2; floorPick.position.set((bounds.minX + bounds.maxX) / 2, C[1] + 0.005, (bounds.minZ + bounds.maxZ) / 2); floorPick.userData.noSnap = true; root.add(floorPick);

  // —— 燈光（共用主屋那一組：這一層的位置與強度） —— //
  const LC = cfg.light || {}, V = (p) => [p[0] + C[0], p[1] + C[1], p[2] + C[2]];
  const rigPos = {
    sun: { pos: V((LC.sun && LC.sun.pos) || [5, 14, 7]), target: V((LC.sun && LC.sun.target) || [0, 0, 0]), area: (LC.sun && LC.sun.area) || 7.4 },
    spot: { pos: V((LC.spot && LC.spot.pos) || [1.5, 12, 5]), target: V((LC.spot && LC.spot.target) || [0, 0, 0]), angle: (LC.spot && LC.spot.angle) || 0.42 },
    pts: (LC.pts || []).map((p) => ({ pos: V(p.pos), color: new T.Color(p.color || '#ffd9a0'), d: p.d == null ? 2 : p.d, n: p.n == null ? 3 : p.n, dist: p.dist || 5, k: 1 }))
  };
  const cl = (h) => new T.Color(h);
  const LV = {
    fillSky: cl((LC.fill && LC.fill.sky) || '#cfd8ff'), fillGround: cl((LC.fill && LC.fill.ground) || '#222233'), fillD: (LC.fill && LC.fill.d) || 0.75, fillN: (LC.fill && LC.fill.n) || 0.25,
    sunC: cl((LC.sun && LC.sun.color) || '#fff4e0'), sunCN: cl((LC.sun && LC.sun.colorN) || '#7c93ff'), sunD: LC.sun && LC.sun.d != null ? LC.sun.d : 2.0, sunN: LC.sun && LC.sun.n != null ? LC.sun.n : 0.35,
    spotC: cl((LC.spot && LC.spot.color) || '#ffffff'), spotD: LC.spot && LC.spot.d != null ? LC.spot.d : 6, spotN: LC.spot && LC.spot.n != null ? LC.spot.n : 1.5,
    env: LC.env || [0.8, 0.3], exp: LC.exp || [1.1, 0.95], fogD: cl((LC.fog && LC.fog.day) || '#101820'), fogN: cl((LC.fog && LC.fog.night) || '#05070c'), fogDd: LC.fog && LC.fog.d != null ? LC.fog.d : 0.008, fogDn: LC.fog && LC.fog.n != null ? LC.fog.n : 0.012,
    bgD: cl((LC.bg && LC.bg[0]) || (def.palette && def.palette.bg) || '#101820'), bgN: cl((LC.bg && LC.bg[1]) || (def.palette && def.palette.night) || '#05070c')
  };
  // —— 第四輪：地下室與夜裡不要一片黑——整體提亮（曝光、補光、點光）＋牆上燭台的點光源（高畫質才有多出來的 4 盞） —— //
  { const BO = Object.assign({}, ({ cellar: { exp: 1.4, fill: 2.1, env: 1.5, pt: 1.75, ptD: 1.3, gr: '#7a5038', grK: 0.55, sky: '#ffe2c8', skyK: 0.35 },
      attic: { exp: 1.1, expN: 1.28, fill: 1.15, fillN: 2.0, env: 1.1, envN: 1.5, pt: 1.15, ptN: 1.5, ptD: 1.2, gr: '#6a4a3a', grK: 0.3 },
      garden: { exp: 1.04, expN: 1.24, fill: 1.08, fillN: 1.8, env: 1.0, envN: 1.4, pt: 1.1, ptN: 1.4, ptD: 1.15 } })[id] || {}, cfg.boost || {});
    if (BO.exp) LV.exp = [LV.exp[0] * BO.exp, LV.exp[1] * (BO.expN || BO.exp)];
    if (BO.env) LV.env = [LV.env[0] * BO.env, LV.env[1] * (BO.envN || BO.env)];
    if (BO.fill) { LV.fillD *= BO.fill; LV.fillN *= (BO.fillN || BO.fill); }
    if (BO.gr) LV.fillGround.lerp(new T.Color(BO.gr), BO.grK || 0.5);
    if (BO.sky) LV.fillSky.lerp(new T.Color(BO.sky), BO.skyK || 0.3);
    rigPos.pts.forEach((p) => { p.d *= BO.pt || 1; p.n *= (BO.ptN || BO.pt || 1); p.dist *= BO.ptD || 1; });
    // 牆上燭台、壁燈（Blender 擺設時記在 levels.json 的 _glow）：挑離得最開的幾盞補成點光源
    const gl = (cfg.glow || []).slice(), pick = [];
    while (pick.length < 9 - rigPos.pts.length && gl.length) {
      let bi = 0, bd = -1; gl.forEach((g, i) => { const dmin = pick.concat(rigPos.pts.map((p) => ({ x: p.pos[0] - C[0], z: p.pos[2] - C[2] }))).reduce((m, q) => Math.min(m, Math.hypot(g[0] - (q.x != null ? q.x : q[0]), g[2] - (q.z != null ? q.z : q[2]))), 99); if (dmin > bd) { bd = dmin; bi = i; } });
      if (bd < 1.2) break; const g = gl.splice(bi, 1)[0]; pick.push(g);
    }
    pick.forEach((g) => rigPos.pts.push({ pos: V([g[0], g[1] + 0.1, g[2]]), color: new T.Color(g[3] || '#ffb860'), d: (id === 'cellar' ? 1.1 : 0.5), n: 1.9, dist: 2.6, k: 1 }));
  }
  const emis = []; root.traverse((o) => { if (o.isMesh && o.material && o.material.emissiveIntensity != null && o.material.emissiveIntensity > 0 && !emis.includes(o)) { const u = o.material.userData; if (u.ei0 == null) u.ei0 = o.material.emissiveIntensity; o.userData.ei0 = u.ei0; emis.push(o); } });
  // —— 質感層（第四輪）：接觸陰影與牆面漸層（全頁一組 uniform，換層時 lookAt）、燈的光暈、燭火閃爍 —— //
  const LB = cfg.look || {}, ib = LB.box || (id === 'garden' ? [[-4.1, -3.2], [4.1, 3.2]] : id === 'attic' ? [[-3.74, -3.04], [3.74, 3.04]] : [[-3.84, -2.99], [3.84, 2.99]]);
  const lookBox = { box: [[ib[0][0] + C[0], ib[0][1] + C[2]], [ib[1][0] + C[0], ib[1][1] + C[2]]], floorY: C[1], h: LB.h || (id === 'garden' ? 1.6 : 3.0), k: LB.k == null ? (id === 'garden' ? 0.45 : 1) : LB.k, g: LB.g == null ? 1 : LB.g };
  const hl = halos(T, root, { root, size: LB.haloSize || 0.9, base: LB.halo || (id === 'cellar' ? [0.6, 0.85] : id === 'garden' ? [0.06, 0.85] : [0.3, 0.8]) });
  const warm = rigPos.pts.map((q) => q.color.r > q.color.b * 1.15);
  // 光束與灰塵：閣樓從山牆的圓窗斜照進來（cfg.beam 可改位置或 false 關掉），灰塵在光束裡飄；地下室是燈下飄的灰塵
  const BM = cfg.beam === false ? null : cfg.beam || (id === 'attic' ? { from: [3.62, 1.9, -0.7], to: [0.8, 0, 0.45], r0: 0.5, r1: 1.05, wall: 'right' } : null);
  const bmo = BM ? beam(T, root, Object.assign({}, BM, { from: V(BM.from), to: V(BM.to) })) : null, bmWall = BM && walls.find((w) => w.id === BM.wall && !w.dress);
  const DU = cfg.dust === false ? null : cfg.dust || (id === 'cellar' ? { box: [[-2.8, 0.5, -2.0], [2.8, 2.6, 1.9]], count: 34, opacity: 0.5, size: 0.055 } : null);
  const dst = bmo ? dust(T, root, { beam: bmo, count: 44, size: 0.06, opacity: 0.8 }) : DU ? dust(T, root, Object.assign({}, DU, { box: [V(DU.box[0]), V(DU.box[1])] })) : null;

  // —— 裝修 —— //
  function applyDecor(rsx, quiet) {
    const D = cfg.decor || {};
    for (const k in D) {
      const list = D[k] || [], opt = list.find((x) => x.id === rsx[k]) || list[0]; if (!opt || !opt.set) continue;
      root.traverse((o) => {
        if (!o.isMesh || !o.material || !opt.set[o.userData.mn]) return;
        const c = new T.Color(opt.set[o.userData.mn]);
        if (quiet || W3D.reduced) o.material.color.copy(c); else { const from = o.material.color.clone(), st = { k: 0 }; tw(st, { k: 1 }, 600, { ease: 'inOut', onUpdate: () => o.material.color.copy(from).lerp(c, st.k) }); }
      });
    }
    if (!quiet) audio && audio.sfx('switch');
  }

  // —— 這一層自己的互動與動畫 —— //
  const env = { ctx, W3D, T, root, C, byId, fu, ld, tw, say: ctx.say, stat: ctx.stat, audio, sleep: (ms) => new Promise((r) => setTimeout(r, ms)), poke: (ms) => ctx.poke && ctx.poke(ms), stage, def, id, shared, rigPos, walls, baker, ground };
  const ex = (cfg.setup ? await cfg.setup(env) : null) || {};
  (cfg.furniture || []).forEach((d) => { const f = byId[d.id]; if (!f) return; if (d.act) f.act = (c, ff) => d.act(c, ff, env); if (d.rest) f.rest = (c, ff) => d.rest(c, ff, env); if (d.shake) f.shake = (c, ff) => d.shake(c, ff, env); if (d.actions) f.actions = d.actions.map((a) => ({ id: a.id, n: a.n, fn: (c, ff, b) => a.fn(c, ff, env, b) })); if (d.land) f.land = (c, ff) => d.land(c, ff, env); });

  // —— 寵物：這一層的場地（睡覺：閣樓臥榻、花園寵物屋前；從門口／樓梯口／主屋門口走進來） —— //
  { const ent = byId.door || byId.stairs || byId.house || null, entry = ent ? [ent.home.x + (C[0] - ent.home.x) * 0.3, ent.home.z + (C[2] - ent.home.z) * 0.3] : [C[0], C[2] + 1];
    const pin = cfg.dressBlock && cfg.dressBlock.length ? 0.24 : 0, petB = { minX: bounds.minX + pin, maxX: bounds.maxX - pin, minZ: bounds.minZ + pin, maxZ: bounds.maxZ - pin };   // 牆邊有擺設：寵物離牆再遠一點
    petHost(id, { ctx, T, W3D, root, ground: () => C[1], bounds: petB, furn: () => fu, bed: byId.seat || byId.pethouse || null, bedIn: false, entry, say: ctx.say, audio }).catch(() => {}); }

  // —— 花園的天氣：雨絲＋水花、雪片（海底＝海雪），全域的雨雪拉遠看幾乎看不到 —— //
  const gwx = cfg.outside || id === 'garden' ? gardenWeather({ T, root, box: LAYOUT[id].box, under: def.id === 'ocean' || !!cfg.under, tint: (def.palette && def.palette.rain) || '#d8ecff', snowTint: (def.palette && def.palette.snow) || '#ffffff', quality: (W3D.Q && W3D.Q.density) || 1 }) : null;

  let aw = 1, night = 0;
  function update(dt, t, live, wx) {
    night = live.night; const d = wx.dark || 0, fl = wx.flash || 0, rig = shared.rig;
    const L = rig.L, k = (a, b) => a + (b - a) * night;
    L.fill.color.copy(LV.fillSky); if (L.fill.groundColor) L.fill.groundColor.copy(LV.fillGround);
    L.fill.intensity = k(LV.fillD, LV.fillN) * (1 - d * 0.3) * (0.35 + 0.65 * aw) + fl * 1.2;
    L.sun.color.copy(LV.sunC).lerp(LV.sunCN, night); L.sun.intensity = k(LV.sunD, LV.sunN) * (1 - d * 0.6) * aw + fl * 3;
    L.spot.color.copy(LV.spotC); L.spot.intensity = k(LV.spotD, LV.spotN) * (1 - d * 0.5) * aw;
    const vis = shared.visPts();
    vis.forEach((p, i) => { const q = rigPos.pts[i]; if (!q) { p.intensity = 0; return; } p.color.copy(q.color); p.distance = q.dist; p.intensity = k(q.d, q.n) * aw * q.k * (warm[i] && !live.calm ? flick(t, i) : 1); });
    stage.scene.environmentIntensity = k(LV.env[0], LV.env[1]) * (1 - d * 0.15);
    stage.exposure = k(LV.exp[0], LV.exp[1]) * (0.85 + 0.15 * aw) * (1 - d * 0.1);
    const fog = stage.scene.fog; if (fog) { fog.color.copy(LV.fogD).lerp(LV.fogN, night); fog.density = k(LV.fogDd, LV.fogDn) + (wx.fog || 0) * 0.03; }
    if (stage.scene.background && stage.scene.background.isColor) stage.scene.background.copy(LV.bgD).lerp(LV.bgN, night);
    emis.forEach((o) => { o.material.emissiveIntensity = o.userData.ei0 * (0.65 + night * 0.9) * aw; });
    const calm = !!live.calm;
    ex.update && ex.update(dt, calm ? 0 : t, live, wx, aw, night, calm);
    gwx && gwx.update(dt, t, wx, calm, night);
    hl.update(dt, t, night, aw, 1 - d * 0.3, calm); SWAY.uSwT.value = t; SWAY.uSwA.value = calm ? 0 : 0.012;
    if (bmo) { const on = !bmWall || bmWall.group.scale.y > 0.6; bmo.mesh.visible = on; bmo.update(t, night, calm); if (dst) dst.points.visible = on; }
    if (dst && (!bmo || bmo.mesh.visible)) dst.update(dt, t, night, calm, aw);
    petUpdate(id, dt, calm ? 0 : t, night, calm);
  }
  function reveal(v, instant) {
    walls.forEach((w, i) => { w.intro = instant ? 1 : ease(clamp((v - 0.03 * i) / 0.45, 0, 1)); });
    const fs = instant ? 1 : 0.55 + 0.45 * ease(clamp(v / 0.5, 0, 1)); ground.scale.set(fs, 1, fs);
    fu.forEach((f) => {
      const dn = Math.min(1, Math.hypot(f.home.x - C[0], f.home.z - C[2]) / 6), k = instant ? 1 : clamp((v - 0.25 - 0.45 * dn) / 0.28, 0, 1);
      const eb = k >= 1 ? 1 : k <= 0 ? 0 : 1 + 1.7 * Math.pow(k - 1, 3) + 0.7 * Math.pow(k - 1, 2);
      f.group.scale.setScalar(Math.max(0.0001, eb) * (f.def.scale || 1)); f.group.visible = k > 0 || instant;
    });
    ex.reveal && ex.reveal(v, instant);
  }
  look(T, root);
  const room = {
    id, lv: id, cfg, root, lookBox, halos: hl, LV, rigPts: rigPos.pts, center: C, floorY: C[1], rigPos, mixHost: cfg.mixHost || null,
    furniture: fu, walls, supports, floor: floorPick, bounds, skipped,
    blockAt(x, z, hx, hz, f) {
      const lx = x - C[0], lz = z - C[2]; if (cfg.blockAt && cfg.blockAt(lx, lz, hx, hz, f)) return true;
      for (const b of cfg.dressBlock || []) if (lx + hx > b[0] && lx - hx < b[2] && lz + hz > b[1] && lz - hz < b[3]) return true;   // 牆邊、地上的擺設（levels.json 的 _block）
      return false;
    },
    adopt(f, model, all) { markGlow(T, model); baker.bake(model, { scope: 'lvmix', foldKinds: FOLD_FURN, deep: true }); look(T, model); hl.refresh(); model.traverse((o) => { if (o.isMesh) o.userData.fidRoot = f.id; }); shadowLite(T, all || fu, NO_MERGE, cfg.casters || 6); },
    decor: cfg.decor || {}, update, applyDecor, reveal,
    awake(v) { aw = v; ex.awake && ex.awake(v); },
    enter() { ex.enter && ex.enter(); }, leave() { ex.leave && ex.leave(); },
    setNight() { }, setWeather(name, quiet) { ex.setWeather && ex.setWeather(name, quiet); }, setRoof() { },
    audio(a) { ex.audio && ex.audio(a); },
    onQuality() { baker.requalify(); ex.onQuality && ex.onQuality(); look(T, root); },
    levelAt() { return C[1]; },
    floorTap(p) {
      const ring = new T.Mesh(new T.RingGeometry(0.05, 0.08, 32), new T.MeshBasicMaterial({ color: cfg.ringCol || '#ffffff', transparent: true, opacity: 0.8, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, C[1] + 0.03, p.z); ring.userData.noPick = true; root.add(ring);
      tw(ring.scale, 9, 900, { ease: 'out' }); tw(ring.material, { opacity: 0 }, 900, { ease: 'out' }).then(() => { root.remove(ring); ring.geometry.dispose(); ring.material.dispose(); });
      petTap(id, p); ex.floorTap && ex.floorTap(p);
    },
    flat: (m) => baker.flat ? baker.flat(m) : null,
    dispose() { try { ex.dispose && ex.dispose(); } catch (e) { /* 略過 */ } try { gwx && gwx.dispose(); } catch (e) { /* 略過 */ } baker.dispose(); ctx.scene.remove(root); W3D.disposeTree && W3D.disposeTree(root); },
    ex, env
  };
  if (trace) console.log('[space:lv]', id, 'done', Math.round(performance.now() - T0));
  return room;
}

/* ───────────────────────── 樓層管理＋剖面圖 ───────────────────────── */
/** core＝space-core.js 交過來的東西：{ ctx, stage, W3D, T, def, roomId, main（主屋）, useLevel(L, first), store, say, audio, setMode, getMode, fitPose, viewPose, hud }。 */
export function createLevels(core) {
  const { ctx, stage, W3D, T, def } = core, tw = W3D.anim.tween;
  const main = core.main; main.lv = 'main'; main.center = [0, 0, 0]; main.floorY = 0; main.root = main.root || ctx.root;
  const rig = main.rig;                                       // { L:{fill,sun,spot}, pts:{…} }
  const ptsList = Object.values(rig.pts || {});
  const shared = { rig, main, visPts: () => ptsList.filter((p) => p.visible) };
  // 燈光都搬到場景根（主屋的 root 會整個藏起來；燈藏起來＝燈數改變＝所有 shader 重新編譯）
  [rig.L.fill, rig.L.sun, rig.L.sun.target, rig.L.spot, rig.L.spot.target].concat(ptsList).forEach((l) => { if (l && l.parent !== stage.scene) { l.updateWorldMatrix(true, false); const p = new T.Vector3().setFromMatrixPosition(l.matrixWorld); stage.scene.add(l); l.position.copy(p); } });
  const outsideGroups = () => stage.scene.children.filter((o) => o.name === 'outside' || o.name === 'sea');
  const mainRig = captureRig();
  const LVL = { main };
  const proxies = {}; let mainPx = null, mainPxDirty = true, link = null, sky = null, motes = null, lvCfg = null;
  let cur = 'main', mode = 'level', busy = false, hk = 0, hkTo = 0;
  const S0 = { bg: new T.Color(), fogC: new T.Color(), fogD: 0, env: 1, exp: 1 };
  const house = houseConfig();

  let cfgP = null;
  function cfgs() { if (!cfgP) cfgP = (def.levels ? def.levels() : Promise.resolve(null)).then((mod) => { lvCfg = (mod && mod.default) || {}; return lvCfg; }).catch((e) => { cfgP = null; throw e; }); return cfgP; }
  cfgs().catch(() => {});                                     // 先把樓層設定抓下來（門的樓層選單要用名字）
  function captureRig() {
    const L = rig.L, s = { sun: { pos: L.sun.position.clone(), target: L.sun.target.position.clone(), area: shadowArea(L.sun) }, spot: { pos: L.spot.position.clone(), target: L.spot.target.position.clone(), angle: L.spot.angle }, pts: ptsList.map((p) => ({ pos: p.position.clone(), dist: p.distance })) };
    return s;
  }
  function shadowArea(l) { const c = l.shadow && l.shadow.camera; return c && c.isOrthographicCamera ? Math.max(Math.abs(c.left), Math.abs(c.top)) : 7.2; }
  function setArea(l, a) { const c = l.shadow && l.shadow.camera; if (!c || !c.isOrthographicCamera) return; if (Math.abs(Math.abs(c.left) - a) < 0.01) return; c.left = -a; c.right = a; c.top = a; c.bottom = -a; c.far = Math.max(c.far, a * 5); c.updateProjectionMatrix(); }
  /** 剖面圖的燈：一盞從左前上方照整棟的太陽、柔和的天光；點光源一層一盞（夜裡每一層的窗都亮著）。 */
  function houseConfig() {
    const hs = (def.house || {}), P = def.palette || {};
    return {
      sun: { pos: new T.Vector3(-9, 22, 18), target: new T.Vector3(0, 0.5, 3.2), area: 13.5 },
      spot: { pos: new T.Vector3(2, 26, 12), target: new T.Vector3(0, 0, 3) },
      pts: [[0, 7.4, 0.3, '#ffd7a0'], [0.4, 1.9, 0.2, '#ffd2a0'], [-0.6, -4.4, 6.9, '#ffcc90'], [1.2, 0.9, 7.2, '#fff0c8'], [-2, 1.6, -1.5, '#ffd7a0'], [2, -4.2, 6, '#ffd7a0']].map(([x, y, z, c]) => ({ pos: new T.Vector3(x, y, z), color: new T.Color(c) })),
      fillSky: new T.Color(hs.fillSky || '#d6e0ff'), fillGround: new T.Color(hs.fillGround || '#3a3040'),
      sky: hs.sky || { day: [P.g1 ? '#' + (P.g1.split(',').map((x) => (+x).toString(16).padStart(2, '0')).join('')) : '#2a3a5a', '#1a2438', '#0c1220'], night: ['#060a16', '#0a1226', '#04060c'] },
      bg: new T.Color(hs.bg || '#101624'), bgN: new T.Color(hs.bgN || '#05070e'), fog: new T.Color(hs.fog || hs.bg || '#101624'), fogN: new T.Color(hs.fogN || hs.bgN || '#05070e')
    };
  }

  /* —— 簡化模型 —— */
  async function proxy(id) {
    if (proxies[id] !== undefined) return proxies[id];
    proxies[id] = null;
    const g = new T.Group(); g.name = 'px:' + id; g.visible = false; g.userData.lv = id;
    try {
      const m = await loadModel(W3D, '../assets/models/space/' + def.dir + '/px_' + id + '.glb');
      m.traverse((o) => { if (o.isMesh) { const glow = o.material && /glow/i.test(o.material.name); o.material = glow ? pxGlow(T) : pxMat(T); o.castShadow = !glow; o.receiveShadow = true; o.userData.lv = id; } });
      g.add(m);
    } catch (e) {   // 還沒做簡化模型：先用一個有顏色的盒子頂著
      const b = LAYOUT[id].box, s = [b[1][0] - b[0][0], b[1][1] - b[0][1], b[1][2] - b[0][2]];
      const box = new T.Mesh(new T.BoxGeometry(s[0], 0.3, s[2]), pxMat(T)); box.position.set((b[0][0] + b[1][0]) / 2, b[0][1] - 0.15, (b[0][2] + b[1][2]) / 2);
      const c = new T.Color(id === 'garden' ? '#4a7a4a' : id === 'cellar' ? '#5a4632' : '#8a7a6a'), n = box.geometry.attributes.position.count, ca = new Float32Array(n * 3); for (let i = 0; i < n; i++) ca.set([c.r, c.g, c.b], i * 3);
      box.geometry.setAttribute('color', new T.BufferAttribute(ca, 3)); box.userData.lv = id; g.add(box);
    }
    stage.scene.add(g); proxies[id] = g; return g;
  }
  async function linkModel() {
    if (link !== null) return link; link = false;
    try {
      const m = await loadModel(W3D, '../assets/models/space/' + def.dir + '/px_link.glb');
      m.traverse((o) => { if (o.isMesh) { const glow = o.material && /glow/i.test(o.material.name); o.material = glow ? pxGlow(T) : pxMat(T); o.castShadow = !glow; o.receiveShadow = true; o.userData.noPick = true; } });
      m.visible = false; m.name = 'px:link'; stage.scene.add(m); link = m;
    } catch (e) { link = false; }
    return link;
  }
  function mainProxy() {
    if (mainPx && !mainPxDirty) return mainPx;
    if (mainPx) { stage.scene.remove(mainPx); mainPx.geometry.dispose(); mainPx = null; }
    const was = main.root.visible; main.root.visible = true;
    const flat = main.flat || null;
    mainPx = snapshot(T, [main.root], { min: 0.07, flat, name: 'px:main', skip: (o) => o.isLight || /^(px:|lv:)/.test(o.name) || (o.parent && /pet|dust|caus|ring/i.test(o.parent.name)) });
    main.root.visible = was;
    if (mainPx) { mainPx.userData.lv = 'main'; mainPx.visible = false; stage.scene.add(mainPx); }
    mainPxDirty = false; return mainPx;
  }
  let hits = null;
  /** 剖面圖裡點樓層用的看不見的盒子（每層一個）。 */
  function hitboxes() {
    if (hits) return hits; hits = new T.Group(); hits.name = 'px:hits'; hits.visible = false;
    const inv = new T.MeshBasicMaterial({ visible: false });
    ORDER.forEach((id) => { const b = LAYOUT[id].box, m = new T.Mesh(new T.BoxGeometry(b[1][0] - b[0][0] + 0.4, b[1][1] - b[0][1] + 0.5, b[1][2] - b[0][2] + 0.4), inv); m.position.set((b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2, (b[0][2] + b[1][2]) / 2); m.userData.lv = id; m.userData.noSnap = true; hits.add(m); });
    stage.scene.add(hits); return hits;
  }
  function backdrop() {
    if (sky) return sky;
    const h = house.sky, u = { dTop: { value: new T.Color(h.day[0]) }, dMid: { value: new T.Color(h.day[1]) }, dBot: { value: new T.Color(h.day[2]) }, nTop: { value: new T.Color(h.night[0]) }, nMid: { value: new T.Color(h.night[1]) }, nBot: { value: new T.Color(h.night[2]) }, uNight: { value: 0 }, uA: { value: 0 }, uTime: { value: 0 }, uBg: { value: new T.Color() } };
    // 不透明（透明的物件會排在所有不透明物件之後才畫，depthTest 關掉就整個蓋住房子）；淡入淡出改成和目前的背景色混
    sky = new T.Mesh(new T.SphereGeometry(140, 32, 18), new T.ShaderMaterial({
      uniforms: u, side: T.BackSide, depthWrite: false, depthTest: false, fog: false,
      vertexShader: 'varying vec3 vW; void main(){ vW = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 dTop,dMid,dBot,nTop,nMid,nBot,uBg; uniform float uNight,uA,uTime; varying vec3 vW;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        void main(){ float h = vW.y; vec3 top = mix(dTop,nTop,uNight), mid = mix(dMid,nMid,uNight), bot = mix(dBot,nBot,uNight);
          vec3 c = mix(bot, mid, smoothstep(-0.6, 0.0, h)); c = mix(c, top, smoothstep(0.0, 0.85, h));
          vec2 g = floor(vec2(atan(vW.z,vW.x)*70.0, h*90.0)); float s = step(0.9972, h21(g)) * (0.55+0.45*sin(uTime*1.7 + h21(g+3.0)*30.0));
          c += s * (0.25 + uNight*0.75) * smoothstep(-0.2, 0.5, h);
          gl_FragColor = vec4(mix(uBg, c, uA), 1.0); }`
    }));
    sky.renderOrder = -20; sky.userData.noPick = true; sky.frustumCulled = false; sky.visible = false; sky.name = 'px:sky'; stage.scene.add(sky);
    if (W3D.fx && W3D.fx.dust) { try { motes = W3D.fx.dust(160, [18, 18, 20], { color: (def.house && def.house.mote) || '#ffffff', size: 0.06, opacity: 0.5 }); motes.position.set(0, 1.4, 3.3); motes.visible = false; motes.name = 'px:motes'; stage.scene.add(motes); } catch (e) { motes = null; } }
    return sky;
  }

  /* —— 燈光內插：目前樓層（主屋的 update 或樓層的 update 剛寫好的值）× 剖面圖 —— */
  const tv = new T.Vector3(), tc = new T.Color();
  let posDirty = false;
  function blendRig(night) {
    const L = rig.L, lvPos = cur === 'main' ? mainRig : LVL[cur].rigPos, k = hk;
    if (k <= 0 && !posDirty) return;          // 平常（不在剖面圖、沒在換場）：燈的位置交給那一層自己（主屋的燈可能會動）
    posDirty = k > 0;
    L.sun.position.lerpVectors(lvPos.sun.pos, house.sun.pos, k); L.sun.target.position.lerpVectors(lvPos.sun.target, house.sun.target, k); setArea(L.sun, lvPos.sun.area + (house.sun.area - lvPos.sun.area) * k);
    L.spot.position.lerpVectors(lvPos.spot.pos, house.spot.pos, k); L.spot.target.position.lerpVectors(lvPos.spot.target, house.spot.target, k);
    L.sun.target.updateMatrixWorld(); L.spot.target.updateMatrixWorld();
    const vis = shared.visPts();
    if (cur === 'main') ptsList.forEach((p, i) => { p.position.copy(mainRig.pts[i].pos); });
    else vis.forEach((p, i) => { const q = lvPos.pts[i]; if (q) p.position.copy(q.pos); });
    if (k <= 0) { setArea(L.sun, lvPos.sun.area); return; }
    vis.forEach((p, i) => { const hp = house.pts[i % house.pts.length]; p.position.lerp(hp.pos, k); p.color.lerp(hp.color, k); p.distance = p.distance + (9 - p.distance) * k; p.intensity = p.intensity * (1 - k) + (0.4 + night * 5.5) * k; });
    L.sun.intensity = L.sun.intensity * (1 - k) + (2.3 * (1 - night) + 0.45 * night) * k;
    L.fill.intensity = L.fill.intensity * (1 - k) + (0.95 * (1 - night) + 0.56 * night) * k;   // 夜裡的剖面別整片黑：補光留多一點
    L.fill.color.lerp(house.fillSky, k); if (L.fill.groundColor) L.fill.groundColor.lerp(house.fillGround, k);
    L.spot.intensity *= (1 - k);
    stage.scene.environmentIntensity = stage.scene.environmentIntensity * (1 - k) + (0.75 - night * 0.36) * k;
    stage.exposure = stage.exposure * (1 - k) + (1.08 - night * 0.12) * k;
    const fog = stage.scene.fog; if (fog) { tc.copy(house.fog).lerp(house.fogN, night); fog.color.lerp(tc, k); fog.density = fog.density * (1 - k) + 0.0035 * k; }
    if (stage.scene.background && stage.scene.background.isColor) { tc.copy(house.bg).lerp(house.bgN, night); stage.scene.background.lerp(tc, k); }
  }

  /* —— 顯示什麼 —— */
  function showFor(state) {
    // state：'level'＝只有目前樓層；'house'＝剖面圖（目前樓層完整＋其他層簡化＋連接的樓梯）
    const inHouse = state === 'house';
    const own = cur === 'main' || !!(LVL[cur] && LVL[cur].cfg && LVL[cur].cfg.outside);       // 這一層借用主屋的窗外（例如花園就在海底）
    outsideGroups().forEach((g) => { g.visible = !inHouse && own; });
    main.root.visible = cur === 'main';
    for (const id in LVL) if (id !== 'main') LVL[id].root.visible = id === cur;
    ORDER.forEach((id) => { const p = id === 'main' ? mainPx : proxies[id]; if (p) p.visible = inHouse && id !== cur; });
    if (link) link.visible = inHouse;
    const mp = inHouse && cur === 'main' ? mergedPx() : null;   // 從主屋看剖面：其他三層＋樓梯合成兩個 mesh
    if (pxAll) { pxAll.a.visible = !!mp; if (pxAll.b) pxAll.b.visible = !!mp; }
    if (mp) mp.parts.forEach((p) => { p.visible = false; });
    hitboxes().visible = inHouse;
    if (sky) sky.visible = inHouse || hk > 0.001; if (motes) motes.visible = inHouse && !W3D.reduced;
    for (const id in LVL) { const L = LVL[id]; if (L.root) L.root.traverse((o) => { if (o.userData && o.userData.facade) o.visible = !inHouse; }); }
    houseCasters(inHouse);
    stage.renderer.shadowMap.needsUpdate = true;
  }
  /** 從主屋看剖面時，閣樓、花園、地下室的簡化模型與連接的樓梯合成兩個 mesh（一般面、發光面）：8 個 draw call → 2 個。
      簡化模型不會動，合一次就一直用；還沒載完（或載入失敗）就照舊個別顯示。 */
  let pxAll = null;
  function mergedPx() {
    if (pxAll !== null) return pxAll || null;
    const parts = ['attic', 'garden', 'cellar'].map((id) => proxies[id]).concat([link]);
    if (parts.some((p) => !p)) return null;
    const vis = parts.map((p) => p.visible); parts.forEach((p) => { p.visible = true; });
    const G = pxGlow(T), white = () => ({ r: 1, g: 1, b: 1 });
    let a = null, b = null;
    try {
      a = snapshot(T, parts, { min: 0, flat: white, skip: (ob) => ob.material === G, name: 'px:all' });
      b = snapshot(T, parts, { min: 0, flat: white, skip: (ob) => ob.material !== G, material: G, name: 'px:allglow' });
    } catch (e) { a = null; }
    parts.forEach((p, i) => { p.visible = vis[i]; });
    if (!a) { pxAll = false; return null; }
    a.castShadow = true; a.visible = false; stage.scene.add(a);
    if (b) { b.receiveShadow = false; b.visible = false; stage.scene.add(b); }
    pxAll = { a, b, parts }; return pxAll;
  }
  /** 剖面圖是遠景：家具的影子小到看不出來，只留各層簡化模型的影子（陰影那一趟少畫 6–11 次，轉鏡頭時不超過 150）。回到樓層再還原。 */
  function houseCasters(inHouse) {
    for (const id in LVL) {
      const r = LVL[id].root; if (!r) continue;
      r.traverse((o) => { if (!o.isMesh) return; if (inHouse && id === cur) { if (o.castShadow) { o.castShadow = false; o.userData.hcs = 1; } } else if (o.userData.hcs) { o.castShadow = true; o.userData.hcs = 0; } });
    }
  }
  /** 主屋的牆與外景藏起來之後，天氣粒子跟著鏡頭到那一層的上方。 */
  function weatherAt(id) {
    const w = ctx.weather; if (!w || !w.group) return;
    const L = LVL[id], wy = id === 'house' || id === 'main' ? 0 : L && L.cfg ? L.cfg.weatherY : null, c = id === 'house' ? [0, 1, 3.5] : LAYOUT[id].c;
    w.group.position.set(c[0], c[1] + (wy || 0) + 5 - 8, c[2]); w.group.visible = wy != null;
    // 雨雪不落進室內：主屋、閣樓＝那一層的盒子；剖面＝主屋＋閣樓整棟、花園地面底下（地下室與土層）；花園是室外，不挖洞
    if (w.setHoles) {
      const HOUSE = [[-4.02, -0.3, -3.32], [4.02, 9.4, 3.32]], UNDER = [[-4.2, -7.2, 3.7], [4.2, -0.34, 10.2]];
      if (id === 'house') w.setHoles([HOUSE, UNDER]);
      else if (id === 'garden') w.setHoles(null);
      else { const b = LAYOUT[id].box; w.setHoles([[[b[0][0] - 0.05, b[0][1] - 0.3, b[0][2] - 0.05], [b[1][0] + 0.05, b[1][1] + 0.2, b[1][2] + 0.05]]]); }
    }
  }

  /* —— 換層 —— */
  async function ensure(id) {
    if (id === 'main' || LVL[id]) return LVL[id] || main;
    const all = await cfgs(), cfg = all[id]; if (!cfg) throw new Error('沒有這一層：' + id);
    const L = await buildLevel(ctx, def, id, cfg, shared);
    L.rs = core.store.roomState(core.roomId + '@' + id); L.camera = camFor(id, cfg); LVL[id] = L; L.first = true;
    return L;
  }
  function camFor(id, cfg) {
    const cc = cfg.camera || {}, b = LAYOUT[id].box, c = LAYOUT[id].c;
    const look = [c[0], c[1] + (cc.lookY == null ? 0.8 : cc.lookY), c[2]];
    const v = cc.view || { az: -22, pol: 56 };
    return { fov: cc.fov || def.camera.fov, minDist: cc.minDist || 6.5, maxDist: cc.maxDist || 40, view: Object.assign({ look }, v), fit: Object.assign({ width: 1.02, cy: -0.02, box: b, lookY: look[1] }, cc.fit || {}),   // 第四輪：直式手機上房間放大到填滿寬度（左右兩個角可以稍微出框）
      bounds: { min: [b[0][0] - 0.2, b[0][1], b[0][2] - 0.4], max: [b[1][0] + 0.2, b[0][1] + 2.6, b[1][2] + 0.4] }, deco: null, polar: cc.polar || [0.3, 1.36] };
  }
  function housePose() { return core.fitPose(core.viewPose({ az: (def.house && def.house.az) || -26, pol: (def.house && def.house.pol) || 60, look: [0, 1.2, 3.4] }, def.camera.fov), { width: 0.92, cy: 0.02, box: HOUSE_BOX, lookY: 1.2 }, stage.camera.aspect || 0.46); }

  async function enterHouse() {
    if (busy || mode === 'house') return; busy = true;
    core.setMode('house'); mode = 'house'; core.onMode && core.onMode('house');
    try {
      backdrop(); await linkModel();
      const ps = []; ORDER.forEach((id) => { if (id !== cur && id !== 'main') ps.push(proxy(id)); }); await Promise.all(ps);
      if (cur !== 'main') mainProxy();
    } catch (e) { console.warn('[space:lv] 剖面', e); }
    showFor('house'); weatherAt('house');
    const hp = housePose(), th = Math.atan2(hp.pos[0] - hp.look[0], hp.pos[2] - hp.look[2]);
    stage.rig.set({ minDist: 10, maxDist: 80, minPolar: 0.55, maxPolar: 1.42, minAzimuth: th - 0.95, maxAzimuth: th + 0.75, bounds: { min: [-5, -6.5, -4], max: [5, 9, 11] } });
    hkTo = 1; core.poke(1800);
    await stage.rig.flyTo({ pos: hp.pos, look: hp.look }, W3D.reduced ? 1 : 1150).catch(() => {});
    busy = false; labels(true);
  }
  async function go(id) {
    if (busy) return; if (!LAYOUT[id]) return;
    if (mode === 'level' && id === cur) return;
    busy = true; labels(false, id);
    let L;
    try { L = await ensure(id); } catch (e) { console.warn('[space:lv] 載入', id, e); core.say('這一層還沒準備好'); busy = false; labels(mode === 'house'); return; }
    const from = cur;
    if (id !== from) {
      if (from === 'main') { mainPxDirty = mainPxDirty || !mainPx; mainProxy(); }
      else { await proxy(from); }
      if (from !== 'main' && LVL[from] && LVL[from].leave) LVL[from].leave();
      cur = id; posDirty = true;
      if (L.lookBox) lookAt(T, L.lookBox);
      await core.useLevel(L, !!L.first); const first = !!L.first; L.first = false;
      L.enter && L.enter(); petGo(id);
      showFor(mode === 'house' ? 'house' : 'level');
      if (first && L.reveal) { L.reveal(0, false); const rv = { v: 0 }; tw(rv, { v: 1 }, 1300, { ease: 'out', onUpdate: () => L.reveal(rv.v, false), force: true }); }
    }
    mode = 'level'; core.setMode('live'); core.onMode && core.onMode('level');
    weatherAt(id);
    const C = core.cam();
    stage.rig.set({ minDist: C.minDist, maxDist: C.maxDist, minPolar: (C.polar || [0.28, 1.36])[0], maxPolar: (C.polar || [0.28, 1.36])[1], minAzimuth: -Infinity, maxAzimuth: Infinity, bounds: C.bounds });
    hkTo = 0; core.poke(1800);
    await stage.rig.flyTo(C.home, W3D.reduced ? 1 : 1200).catch(() => {});
    showFor('level'); busy = false;
    core.say(LAYOUT[id].zh + (id !== 'main' && LVL[id].cfg.name ? '・' + LVL[id].cfg.name : ''), 1600);
  }
  function exitHouse() { return go(cur); }

  /* —— 剖面圖上的樓層標籤（點了飛進去） —— */
  let tagsEl = null;
  function labels(on, loading) {
    if (!tagsEl) {
      tagsEl = document.createElement('div'); tagsEl.className = 'sp-floors'; tagsEl.setAttribute('role', 'group'); tagsEl.setAttribute('aria-label', '樓層');
      tagsEl.innerHTML = ORDER.map((id) => `<button data-lv="${id}"><i></i><b>${LAYOUT[id].zh}</b><small></small></button>`).join('') + '<p class="sp-floors-hint">點一層樓，飛進去</p>';
      core.hud.appendChild(tagsEl);
      tagsEl.addEventListener('click', (e) => { const b = e.target.closest('[data-lv]'); if (!b) return; core.audio() && core.audio().sfx('tap'); go(b.dataset.lv); });
      cfgs().then((all) => { ORDER.forEach((id) => { const s = tagsEl.querySelector(`[data-lv="${id}"] small`); s.textContent = id === 'main' ? def.zh : (all[id] && all[id].name) || ''; }); }).catch(() => {});
    }
    tagsEl.classList.toggle('on', !!on);
    tagsEl.querySelectorAll('[data-lv]').forEach((b) => { b.classList.toggle('cur', b.dataset.lv === cur); b.classList.toggle('ld', b.dataset.lv === loading); });
    if (on) placeLabels();
  }
  const pv = new T.Vector3();
  function placeLabels() {
    if (!tagsEl || !tagsEl.classList.contains('on')) return;
    const W = core.hud.clientWidth || 390;
    tagsEl.querySelectorAll('[data-lv]').forEach((b) => {
      const id = b.dataset.lv, a = LAYOUT[id].tag; pv.set(a[0], a[1], a[2]); const s = stage.toScreen(pv);
      const w = b.offsetWidth || 96;
      b.style.transform = `translate(${clamp(s.x - w + 18, 8, W - w - 8)}px, ${clamp(s.y - 18, 96, (core.hud.clientHeight || 844) - 150)}px)`;
    });
  }
  /** 剖面圖裡點到哪一層（簡化模型或目前那層），就飛進去。 */
  function tap(e) {
    if (!hits || busy) return false;
    const hit = stage.pick(e.x, e.y, hits.children, { recursive: false }), id = hit && hit.object.userData.lv;
    if (id) { core.audio() && core.audio().sfx('tap'); go(id); return true; }
    return false;
  }

  let fN = 0;
  function update(dt, t, live) {
    fN++;
    // 剖面圖的程度 hk：換場時 0↔1 平滑走
    const goal = hkTo; if (hk !== goal) { hk += (goal - hk) * (1 - Math.exp(-dt * 3.2)); if (Math.abs(goal - hk) < 0.002) hk = goal; }
    blendRig(live.night);
    if (sky) { const U = sky.material.uniforms; U.uA.value = ease(hk); U.uNight.value = live.night; U.uTime.value = t; sky.visible = hk > 0.001; if (stage.scene.background && stage.scene.background.isColor) U.uBg.value.copy(stage.scene.background); }
    if (mode === 'house' && fN % 2 === 0) placeLabels();
  }
  /** 主屋改了擺設（裝修、混搭）：簡化模型下次要重拍。 */
  function dirty() { if (cur === 'main') mainPxDirty = true; }
  function dispose() { for (const id in LVL) if (id !== 'main') { try { LVL[id].dispose(); } catch (e) { /* 略過 */ } } }
  return {
    get cur() { return cur; }, get mode() { return mode; }, get busy() { return busy; }, get hk() { return hk; },
    level: (id) => LVL[id || cur], toggle() { return mode === 'house' ? exitHouse() : enterHouse(); },
    house: enterHouse, go, exitHouse, tap, update, dirty, dispose, ensure,
    names() { const o = {}; if (lvCfg) for (const k in lvCfg) o[k] = lvCfg[k] && lvCfg[k].name; return o; },
    stats() { const o = {}; ORDER.forEach((id) => { const p = id === 'main' ? mainPx : proxies[id]; o[id] = p ? (p.userData.tris || 0) : null; }); return o; }
  };
}
