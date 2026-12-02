/* WARMTH 桌遊俱樂部 · 3D 微縮棋盤 BGBoard3D（ES module；同時掛 window.BGBoard3D）
   契約：scratchpad/bg/ARCH.md §e。渲染器「不保存規則狀態」：它只記現在畫成什麼樣子；什麼時候升級、誰擁有、天氣如何，全部由外部（牌桌照引擎事件）呼叫。

   const board = await BGBoard3D.mount(el, { board, tiles, env, owners, quality, camera:'iso'|'top'|'free', stage })
     board          d.5 棋盤定義（節點＋邊；tiles[].position 是整數格座標）
     tiles          { tileId: { owner, level, built, asset, hidden, flags } }（可省略）
     env            { time:'day'|'dusk'|'night', weather:'clear'|'rain'|'snow'|'fog', season, festival }
     owners         { seatId: '#C96A5A' }
   setTile 的 flags：{ boost:true }＝MOD_ADDED（商業加成：地塊外圈多一圈金色光帶）；hidden:true＝隱藏區（罩一層霧幕）。
   movePiece(id, path, { ms, hop=true, via:'teleport' })：teleport 直接閃現＋光；onStep(tileId) 每落一格回呼一次。
   方法：setTile／setTiles／playUpgrade／setOwners／setEnv／addPiece／removePiece／movePiece／highlight／clearHighlight／
         focusTile／view／on('pick'|'ready'|'error'|'camera')／float／setQuality／resize／park／unpark／dispose／stats
   靜態：BGBoard3D.ASSETS、STAGES(assetRef)、thumb(assetRef, level, { size })、demoBoard()（示範資料，d.5 格式）

   鏡頭：俯視 top、45 度 iso（單指拖曳＝平移地圖、雙指＝縮放＋平移）、自由 free（單指旋轉、雙指縮放＋平移）、focusTile 聚焦一格。
   效能：同家族整區合併（一區＝棋盤的一個象限，每區每家族一個 draw call）；遠的區自動換成精簡版（LOD1）；看不到的區由視錐剔除；
         低畫質一律精簡版、不投影，仍是完整 3D。升級中的那一格暫時獨立成「主角」群組，演完再合併回去。 */
import W3D from './w3d.js';
import BGMini from './bg-mini.js';
const T = W3D.T, U = BGMini.U, tween = W3D.anim.tween, PI = Math.PI;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k;
const hash = (s) => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 100000) / 100000; };
const OWNER_DEF = ['#C96A5A', '#5E8FB8', '#D9B45A', '#6FA37A', '#9C6FB8', '#D98A4E', '#4FA3A0', '#C25F8C'];
const PS = 1.55;              // 棋子放大倍率（手機上看得清楚比尺寸寫實重要）
const PLOT = 0.78;           // 地塊中心離路中心的距離（格）
const ROAD_W = 0.56;
const TYPE_ASSET = { START: 'tile:start', LAND: 'tile:land', SHOP: 'tile:shop', EVENT: 'tile:event', CHEST: 'tile:chest', STATION: 'tile:station', REST: 'tile:rest', PORTAL: 'tile:portal' };
const TYPE_PLATE = { START: 'mosaic', LAND: 'lawn', SHOP: 'paved', EVENT: 'paved', CHEST: 'mosaic', STATION: 'paved', REST: 'lawn', PORTAL: 'mosaic' };
const HL = { legal: '#B9C8A8', target: '#E3CC9A', danger: '#D69D8E' };
const ENV_LIGHT = {
  day:   { sky: '#fff4e2', ground: '#4a5848', fill: 1.0, sun: '#fff0da', sunI: 2.7, sunPos: [6, 11, 7], exp: 1.0, bg: '#1b2521', env: 0.9, lit: 0 },
  dusk:  { sky: '#ffb796', ground: '#3a2c44', fill: 0.5, sun: '#ff9a5c', sunI: 2.1, sunPos: [-9, 3.4, 5], exp: 0.98, bg: '#21181f', env: 0.42, lit: 0.6 },
  night: { sky: '#7790d4', ground: '#1c2030', fill: 0.62, sun: '#a9bcff', sunI: 0.8, sunPos: [-5, 10, -6], exp: 1.0, bg: '#0b0f14', env: 0.22, lit: 1 }
};

function demoBoard() {
  // 薔薇夜宴・環城道路（示範資料；正式內容由 rules 的模板 BGTemplates['rose-nocturne'] 提供）。10×10 環，36 格。
  const D = [
    { id: 'd_opera', name: '薔薇劇院區', color: '#B4556B' }, { id: 'd_clock', name: '古董鐘樓區', color: '#C9A35C' },
    { id: 'd_manor', name: '永夜玫瑰莊園', color: '#6F8F6A' }, { id: 'd_gallery', name: '午夜美術館區', color: '#5E7DA8' }
  ];
  const pos = [];
  for (let i = 0; i < 9; i++) pos.push([i, 0]);
  for (let i = 0; i < 9; i++) pos.push([9, i]);
  for (let i = 0; i < 9; i++) pos.push([9 - i, 9]);
  for (let i = 0; i < 9; i++) pos.push([0, 9 - i]);
  const plan = [
    ['START', null, '玫瑰門'], ['LAND', 'bld:theatre', '皇家歌劇院'], ['LAND', 'bld:teahouse', '玫瑰茶屋'], ['EVENT', null, '命運占卜'], ['LAND', 'bld:bookshop', '月光書店'], ['SHOP', null, '夜市攤'], ['LAND', 'bld:inn', '夜鶯旅店'], ['CHEST', null, '寶箱'], ['LAND', 'bld:gallery', '小畫廊'],
    ['STATION', null, '薔薇車站'], ['LAND', 'bld:antique', '時光古董'], ['LAND', 'bld:clocktower', '鐘錶工坊'], ['EVENT', null, '命運占卜'], ['LAND', 'bld:workshop', '齒輪工坊'], ['REST', null, '鐘樓花園'], ['LAND', 'bld:bank', '金幣銀行'], ['SHOP', null, '古物市集'], ['LAND', 'bld:station', '北方車站'],
    ['PORTAL', null, '月影門'], ['LAND', 'bld:manor', '永夜莊園'], ['LAND', 'bld:greenhouse', '薔薇溫室'], ['CHEST', null, '寶箱'], ['LAND', 'bld:teahouse', '迴廊茶屋'], ['EVENT', null, '命運占卜'], ['LAND', 'bld:inn', '莊園客棧'], ['LAND', 'bld:greenhouse', '玻璃花房'], ['SHOP', null, '花市'],
    ['REST', null, '夜宴廣場'], ['LAND', 'bld:gallery', '午夜美術館'], ['LAND', 'bld:bookshop', '舊書閣'], ['EVENT', null, '命運占卜'], ['LAND', 'bld:theatre', '小劇場'], ['STATION', null, '南方車站'], ['LAND', 'bld:bank', '典當行'], ['CHEST', null, '寶箱'], ['LAND', 'bld:clocktower', '月光鐘樓']
  ];
  const tiles = plan.map(([type, asset, name], i) => ({
    tileId: 't' + String(i).padStart(2, '0'), districtId: D[Math.floor(i / 9)].id, type,
    position: { x: pos[i][0], z: pos[i][1], floor: 'f0', yaw: 0, zone: 'z' + Math.floor(i / 9) },
    adjacent: [{ to: 't' + String((i + 1) % 36).padStart(2, '0'), kind: 'road' }],
    ruleRef: 'tile:' + type, assetRef: asset || TYPE_ASSET[type], name, props: {}, level: 0, maxLevel: type === 'LAND' ? 10 : 0, owner: null,
    state: { built: false, revealed: true, flags: {} }
  }));
  return { id: 'rose_ring', name: '薔薇夜宴・環城道路', shape: 'ring', floors: [{ id: 'f0', name: '地面', y: 0 }], districts: D,
    zones: [0, 1, 2, 3].map((k) => ({ id: 'z' + k, floor: 'f0' })), tiles, portals: [], subBoards: [] };
}

// ───────────────────────── 程式產生的小零件（地界燈帶、所有權旗、區色條、霧幕） ─────────────────────────
function geoPiece(geo, fam, color, extra) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count, c = new T.Color(color), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  const out = new T.BufferGeometry();
  out.setAttribute('position', g.attributes.position); out.setAttribute('normal', g.attributes.normal); out.setAttribute('color', new T.BufferAttribute(col, 3));
  if (fam === 'plain') { const m = (extra && extra.meta) || [0.5, 0, 0], a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(m, i * 3); out.setAttribute('aMeta', new T.BufferAttribute(a, 3)); }
  if (fam === 'glow' || fam === 'sign') out.setAttribute('aLit', new T.BufferAttribute(new Float32Array(n).fill((extra && extra.lit) != null ? extra.lit : -3), 1));
  if (fam === 'stone' || fam === 'wall' || fam === 'roof' || fam === 'wood' || fam === 'brick') out.setAttribute('uv', g.attributes.uv || new T.BufferAttribute(new Float32Array(n * 2), 2));
  out.computeBoundingBox();
  return { fams: { [fam]: out }, box: out.boundingBox.clone() };
}
const pieceCache = new Map();
function ownerPieces(color) {
  const k = 'own' + color; if (pieceCache.has(k)) return pieceCache.get(k);
  // 地界燈帶：沿地塊邊緣一圈細發光條
  const s = 0.9, t = 0.022, gs = [];
  for (const [w, d, x, z] of [[s, t, 0, -s / 2], [s, t, 0, s / 2], [t, s, -s / 2, 0], [t, s, s / 2, 0]]) { const b = new T.BoxGeometry(w, 0.012, d); b.translate(x, 0.006, z); gs.push(b); }
  const band = geoPiece(W3D.geo.merge(gs.map((g) => g.toNonIndexed())), 'glow', color, { lit: -3 });
  // 旗：黃銅桿＋飄動的旗面
  const pole = new T.CylinderGeometry(0.006, 0.008, 0.34, 6); pole.translate(0, 0.17, 0);
  const knob = new T.SphereGeometry(0.014, 8, 6); knob.translate(0, 0.345, 0);
  const pl = geoPiece(W3D.geo.merge([pole.toNonIndexed(), knob.toNonIndexed()]), 'plain', '#C9A35C', { meta: [0.3, 1, 0] });
  const cloth = new T.PlaneGeometry(0.13, 0.085, 8, 2); const p = cloth.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin((x + 0.085) * 26) * 0.012 * (x + 0.085) * 6); }
  cloth.computeVertexNormals(); cloth.translate(0.071, 0.29, 0);
  const back = cloth.clone(); back.scale(1, 1, -1); { const idx = back.index.array; for (let i = 0; i < idx.length; i += 3) { const a = idx[i]; idx[i] = idx[i + 2]; idx[i + 2] = a; } } back.computeVertexNormals();
  const cl = geoPiece(W3D.geo.merge([cloth.toNonIndexed(), back.toNonIndexed()]), 'plain', color, { meta: [0.9, 0, 0] });
  const r = { band, pole: pl, cloth: cl };
  pieceCache.set(k, r); return r;
}
function bandPiece(color) {
  const k = 'band' + color; if (pieceCache.has(k)) return pieceCache.get(k);
  const b = new T.BoxGeometry(0.84, 0.014, 0.05); b.translate(0, 0.004, 0.42);
  const r = geoPiece(b, 'plain', color, { meta: [0.35, 0, 0] }); pieceCache.set(k, r); return r;
}
function veilPiece() {
  if (pieceCache.has('veil')) return pieceCache.get('veil');
  const g = new T.CylinderGeometry(0.42, 0.46, 0.05, 20); g.translate(0, 0.025, 0);
  const r = geoPiece(g, 'glass', '#2a3142'); pieceCache.set('veil', r); return r;
}

// ───────────────────────── 粒子：雪、雨、花瓣、塵土、金粉 ─────────────────────────
let SPR = null;
function sprite() {
  if (SPR) return SPR;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  SPR = new T.CanvasTexture(c); SPR.colorSpace = T.SRGBColorSpace; return SPR;
}
function particles(n, color, size, opts) {
  const g = new T.BufferGeometry(), P = new Float32Array(n * 3);
  g.setAttribute('position', new T.BufferAttribute(P, 3));
  const m = new T.PointsMaterial({ color, size, map: sprite(), transparent: true, depthWrite: false, opacity: 0, sizeAttenuation: true, blending: opts && opts.add ? T.AdditiveBlending : T.NormalBlending });
  m.userData.w3dKeep = true;
  const pts = new T.Points(g, m); pts.frustumCulled = false; pts.userData.noPick = true;
  return pts;
}

async function mount(el, opts) {
  opts = opts || {};
  const listeners = { pick: new Set(), ready: new Set(), error: new Set(), camera: new Set() };
  const emit = (t, e) => listeners[t] && listeners[t].forEach((f) => { try { f(e); } catch (er) { console.error(er); } });
  const def = opts.board || demoBoard();
  const ownStage = !opts.stage;
  if (opts.quality) W3D.quality = opts.quality;
  const stage = opts.stage || W3D.stage(el, { fov: 30, near: 0.05, far: 90, bg: '#141c19', controls: false, shadows: true, fps: 0 });
  const root = new T.Group(); root.name = 'bgboard'; stage.scene.add(root);
  stage.setEnv('warm-room', { intensity: 0.5 });
  const Q = () => W3D.Q;

  // —— 版面：路點、地塊中心、朝向、分區 —— //
  const tiles = (def.tiles || []).filter((t) => t && t.tileId);
  const byId = new Map(tiles.map((t) => [t.tileId, t]));
  let cx = 0, cz = 0; tiles.forEach((t) => { cx += +t.position.x || 0; cz += +t.position.z || 0; }); cx /= tiles.length || 1; cz /= tiles.length || 1;
  const edges = [];
  tiles.forEach((t) => (t.adjacent || []).forEach((a) => { if (byId.has(a.to)) edges.push({ a: t.tileId, b: a.to, kind: a.kind || 'road' }); }));
  if (!edges.length) tiles.forEach((t, i) => edges.push({ a: t.tileId, b: tiles[(i + 1) % tiles.length].tileId, kind: 'road' }));
  const nb = new Map(tiles.map((t) => [t.tileId, []]));
  edges.forEach((e) => { nb.get(e.a).push(e.b); nb.get(e.b).push(e.a); });
  const L = new Map();      // tileId → { road:V3, plot:V3, out:V3, yaw, zone, corner }
  for (const t of tiles) {
    const r = new T.Vector3((+t.position.x || 0) - cx, 0, (+t.position.z || 0) - cz);
    const away = new T.Vector3(r.x, 0, r.z); if (away.lengthSq() < 1e-6) away.set(0, 0, 1); away.normalize();
    const ns = nb.get(t.tileId).map((id) => byId.get(id)).filter(Boolean).map((o) => new T.Vector3((+o.position.x || 0) - cx - r.x, 0, (+o.position.z || 0) - cz - r.z).normalize());
    let out = new T.Vector3(), corner = false;
    if (ns.length >= 2 && Math.abs(ns[0].dot(ns[1])) < 0.3) { corner = true; out.copy(ns[0]).add(ns[1]).multiplyScalar(-1).normalize(); if (out.dot(away) < 0) out.negate(); }
    else if (ns.length >= 1) { const d = ns.length >= 2 ? ns[0].clone().sub(ns[1]).normalize() : ns[0].clone(); out.set(-d.z, 0, d.x); if (out.dot(away) < 0) out.negate(); }
    else out.copy(away);
    // 正交化（格子座標的棋盤一律對齊 0／45／90 度）
    const ang = Math.round(Math.atan2(out.x, out.z) / (PI / 4)) * (PI / 4); out.set(Math.sin(ang), 0, Math.cos(ang));
    const dist = corner ? PLOT * 1.18 : PLOT;
    const plot = r.clone().addScaledVector(out, dist);
    const yaw = Math.atan2(-out.x, -out.z);   // 建築正面（+Z）朝向道路
    const nSec = tiles.length > 96 ? 12 : tiles.length > 48 ? 8 : 4;   // 畫的分區（和資料的 zone 無關：資料的 zone 是載入單位）
    const zoneId = 'q' + (Math.floor((Math.atan2(r.z, r.x) + PI) / (2 * PI / nSec)) % nSec);
    L.set(t.tileId, { road: r, plot, out, yaw: corner ? yaw : yaw, zone: zoneId, corner });
  }
  const zones = new Map();
  for (const t of tiles) { const z = L.get(t.tileId).zone; if (!zones.has(z)) zones.set(z, { id: z, tiles: [], group: null, lod: -1, dirty: true, cache: [null, null], center: new T.Vector3() }); zones.get(z).tiles.push(t.tileId); }
  zones.forEach((z) => { z.tiles.forEach((id) => z.center.add(L.get(id).plot)); z.center.multiplyScalar(1 / z.tiles.length); });
  const box = new T.Box3(); L.forEach((l) => { box.expandByPoint(l.plot); box.expandByPoint(l.road); });
  box.expandByScalar(0.62);
  const ext = box.getSize(new T.Vector3()), span = Math.max(ext.x, ext.z);

  // —— 視覺狀態（只有外觀，不是規則狀態） —— //
  const V = new Map();
  for (const t of tiles) V.set(t.tileId, { owner: t.owner || null, level: +t.level || 0, built: !!(t.state && t.state.built), asset: t.assetRef || TYPE_ASSET[t.type] || 'tile:land', hidden: t.type === 'HIDDEN' || (t.state && t.state.revealed === false), flags: {} });
  const owners = Object.assign({}, opts.owners || {});
  const ownerColor = (s) => owners[s] || OWNER_DEF[Math.abs(Math.floor(hash(s) * 8)) % 8];
  const district = new Map((def.districts || []).map((d) => [d.id, d]));
  for (const id in opts.tiles || {}) if (V.has(id)) Object.assign(V.get(id), opts.tiles[id]);

  // —— 地面：胡桃木底座、黃銅邊、草地、石板路、緣石、中央廣場、行道樹、路燈 —— //
  const groundG = new T.Group(); groundG.name = 'ground'; root.add(groundG);
  const baseTop = -0.04;
  {
    const W = ext.x + 0.5, D = ext.z + 0.5, c = box.getCenter(new T.Vector3());
    const base = new T.Mesh(W3D.geo.roundedBox(W, 0.34, D, 0.06, 2), BGMini.ground('walnut')); base.position.set(c.x, baseTop - 0.17 - 0.001, c.z); base.receiveShadow = true; base.castShadow = true; groundG.add(base);
    const rim = []; const rt = 0.05;
    for (const [w, d, x, z] of [[W + 0.02, rt, 0, -D / 2], [W + 0.02, rt, 0, D / 2], [rt, D, -W / 2, 0], [rt, D, W / 2, 0]]) { const b = new T.BoxGeometry(w, 0.04, d); b.translate(c.x + x, baseTop + 0.004, c.z + z); rim.push(b.toNonIndexed()); }
    const rimM = new T.Mesh(W3D.geo.merge(rim), BGMini.ground('brass')); rimM.receiveShadow = true; groundG.add(rimM);
    const lawnG = new T.PlaneGeometry(W - 0.1, D - 0.1); lawnG.rotateX(-PI / 2); lawnG.translate(c.x, baseTop + 0.001, c.z);
    { const uv = lawnG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (W - 0.1) / 1.6, uv.getY(i) * (D - 0.1) / 1.6); }
    const lawn = new T.Mesh(lawnG, BGMini.ground('lawn')); lawn.receiveShadow = true; groundG.add(lawn);
    const felt = new T.Mesh(new T.CircleGeometry(span * 2.2, 48), BGMini.ground('felt')); felt.rotation.x = -PI / 2; felt.position.set(c.x, baseTop - 0.345, c.z);
    { const uv = felt.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * span * 2, uv.getY(i) * span * 2); }
    felt.receiveShadow = true; groundG.add(felt);
  }
  // 路：每條邊一段石板路（延長半個路寬補轉角；世界座標 UV，所以重疊處看不出接縫）
  const roadY = -0.012;
  {
    const segs = [], curbs = [], rails = [];
    const seen = new Set();
    for (const e of edges) {
      const k = [e.a, e.b].sort().join('|'); if (seen.has(k)) continue; seen.add(k);
      const A = L.get(e.a).road, Bv = L.get(e.b).road, d = Bv.clone().sub(A), len = d.length(); if (len < 1e-4 || len > 3.5) continue;
      const mid = A.clone().add(Bv).multiplyScalar(0.5), ang = Math.atan2(d.x, d.z);
      const g = new T.BoxGeometry(ROAD_W, 0.04, len + ROAD_W); g.rotateY(ang); g.translate(mid.x, roadY - 0.02, mid.z);
      segs.push(g.toNonIndexed());
      // 內側緣石（朝棋盤中心那一側）
      const side = new T.Vector3(d.z, 0, -d.x).normalize(); if (side.dot(mid) > 0) side.negate();
      const cb = new T.BoxGeometry(0.04, 0.03, len + ROAD_W); cb.rotateY(ang); cb.translate(mid.x + side.x * (ROAD_W / 2 + 0.02), roadY + 0.004, mid.z + side.z * (ROAD_W / 2 + 0.02));
      curbs.push(cb.toNonIndexed());
      if (e.kind === 'rail') { for (const s of [-0.08, 0.08]) { const r = new T.BoxGeometry(0.014, 0.014, len); r.rotateY(ang); r.translate(mid.x + side.x * s, roadY + 0.008, mid.z + side.z * s); rails.push(r.toNonIndexed()); } }
    }
    const rg = W3D.geo.merge(segs), p = rg.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) * 2.2; uv[i * 2 + 1] = p.getZ(i) * 2.2; }
    rg.setAttribute('uv', new T.BufferAttribute(uv, 2));
    const road = new T.Mesh(rg, BGMini.ground('cobble')); road.receiveShadow = true; road.name = 'road'; groundG.add(road);
    if (curbs.length) {
      const cg = W3D.geo.merge(curbs), cp = cg.attributes.position, cu = new Float32Array(cp.count * 2);
      for (let i = 0; i < cp.count; i++) { cu[i * 2] = (cp.getX(i) + cp.getZ(i)) * 2; cu[i * 2 + 1] = cp.getY(i) * 2; }
      cg.setAttribute('uv', new T.BufferAttribute(cu, 2));
      const curb = new T.Mesh(cg, BGMini.ground('paving')); curb.receiveShadow = true; groundG.add(curb);
    }
    if (rails.length) groundG.add(new T.Mesh(W3D.geo.merge(rails), W3D.mat.iron()));
  }
  // 中央廣場的鋪面（圓形＋十字步道）
  const inner = new T.Box3(); L.forEach((l) => inner.expandByPoint(l.road)); { const k = ROAD_W / 2 + 0.05; inner.min.x += k; inner.min.z += k; inner.max.x -= k; inner.max.z -= k; inner.min.y = -1; inner.max.y = 1; }
  const ic = inner.getCenter(new T.Vector3()), isz = inner.getSize(new T.Vector3()), hasPlaza = isz.x > 2.5 && isz.z > 2.5;
  const plazaR = hasPlaza ? Math.min(isz.x, isz.z) * 0.24 : 0;
  if (hasPlaza) {
    const pv = [];
    const disc = new T.CylinderGeometry(plazaR, plazaR, 0.02, 48); disc.translate(ic.x, baseTop + 0.012, ic.z); pv.push(disc.toNonIndexed());
    for (const [w, d] of [[0.5, isz.z], [isz.x, 0.5]]) { const b = new T.BoxGeometry(w, 0.016, d); b.translate(ic.x, baseTop + 0.01, ic.z); pv.push(b.toNonIndexed()); }
    const pg = W3D.geo.merge(pv), pp = pg.attributes.position, pu = new Float32Array(pp.count * 2);
    for (let i = 0; i < pp.count; i++) { pu[i * 2] = pp.getX(i) * 1.4; pu[i * 2 + 1] = pp.getZ(i) * 1.4; }
    pg.setAttribute('uv', new T.BufferAttribute(pu, 2));
    const plaza = new T.Mesh(pg, BGMini.ground('paving')); plaza.receiveShadow = true; groundG.add(plaza);
  }
  let water = null;
  const lampPos = [];

  // —— 合併的靜態街景（等模型載入後建） —— //
  const staticG = new T.Group(); staticG.name = 'street'; root.add(staticG);
  function buildStatic(lod) {
    W3D.disposeTree(staticG); staticG.clear(); lampPos.length = 0;
    const items = [], P = (name, x, z, ry, s, y) => { const p = BGMini.piece(name); if (p) items.push({ piece: p, m: new T.Matrix4().compose(new T.Vector3(x, y || baseTop, z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ry || 0), new T.Vector3(s || 1, s || 1, s || 1)), lit: 0.02 }); };
    const dens = Q().density;
    if (hasPlaza) {
      P('prop/fountain', ic.x, ic.z, 0, Math.min(1.7, plazaR / 0.62));
      const k = plazaR + 0.32;
      for (let i = 0; i < 4; i++) {
        const a = PI / 4 + i * PI / 2, x = ic.x + Math.cos(a) * k, z = ic.z + Math.sin(a) * k;
        P('prop/flowerbed', x, z, -a + PI / 2, 1.3);
        P('prop/bench', ic.x + Math.cos(a) * (plazaR - 0.12), ic.z + Math.sin(a) * (plazaR - 0.12), -a - PI / 2, 1.0);
        const ax = a + PI / 4 + Math.asin(Math.min(0.9, 0.36 / (plazaR + 0.08))), lx = ic.x + Math.cos(ax) * (plazaR + 0.08), lz = ic.z + Math.sin(ax) * (plazaR + 0.08);
        P('prop/lamp', lx, lz, a, 1.1); lampPos.push([lx - Math.sin(a) * 0.0, baseTop + 0.36 * 1.1, lz]);
        const ra = i * PI / 2;
        P('prop/rosearch', ic.x + Math.cos(ra) * (plazaR + 0.55), ic.z + Math.sin(ra) * (plazaR + 0.55), -ra + PI / 2, 1.25);
      }
      // 四個象限的小樹林與樹籬
      const qx = isz.x / 2, qz = isz.z / 2;
      let s = 1;
      for (let qi = 0; qi < 4; qi++) {
        const sx = qi % 2 ? 1 : -1, sz = qi < 2 ? 1 : -1;
        const n = Math.max(3, Math.round(10 * dens));
        for (let i = 0; i < n; i++) {
          s = (s * 16807) % 2147483647; const r1 = s / 2147483647; s = (s * 16807) % 2147483647; const r2 = s / 2147483647;
          const x = ic.x + sx * (0.45 + r1 * (qx - 0.75)), z = ic.z + sz * (0.45 + r2 * (qz - 0.75));
          if (Math.hypot(x - ic.x, z - ic.z) < plazaR + 0.9) continue;
          if (Math.abs(x - ic.x) < 0.42 || Math.abs(z - ic.z) < 0.42) continue;
          P(i % 3 === 0 ? 'prop/blossom' : i % 3 === 1 ? 'prop/tree' : 'prop/cypress', x, z, r1 * 6, 1.55 + r2 * 0.7);
        }
        P('prop/hedge', ic.x + sx * (qx - 0.35), ic.z + sz * 0.62, 0, 1.4);
        P('prop/hedge', ic.x + sx * 0.62, ic.z + sz * (qz - 0.35), PI / 2, 1.4);
        P('prop/bush', ic.x + sx * (qx - 0.3), ic.z + sz * (qz - 0.3), 0, 1.3);
        // 步道兩側的花圃與燈
        for (let k = 0; k < 2; k++) {
          const d = plazaR + 0.75 + k * 0.85;
          if (d > Math.min(qx, qz) - 0.4) break;
          P('prop/flowerbed', ic.x + sx * 0.4, ic.z + sz * d, PI / 2, 1.1);
          P('prop/flowerbed', ic.x + sx * d, ic.z + sz * 0.4, 0, 1.1);
        }
      }
      // 廣場外圈一圈矮樹籬（留出四條步道的開口）
      for (let i = 0; i < 4; i++) for (const off of [-0.45, 0.45]) {
        const a = i * PI / 2 + PI / 4 + off * 0.6, rr = plazaR + 0.66;
        P('prop/hedge', ic.x + Math.cos(a) * rr, ic.z + Math.sin(a) * rr, -a, 0.9);
      }
    }
    // 沿內側路緣：每隔幾格一盞路燈、中間一棵行道樹
    const seen = new Set(); let idx = 0;
    for (const e of edges) {
      const k = [e.a, e.b].sort().join('|'); if (seen.has(k)) continue; seen.add(k); idx++;
      const A = L.get(e.a).road, Bv = L.get(e.b).road, d = Bv.clone().sub(A), mid = A.clone().add(Bv).multiplyScalar(0.5);
      if (d.length() > 3.5) continue;
      const side = new T.Vector3(d.z, 0, -d.x).normalize(); if (side.dot(mid) > 0) side.negate();
      const o = ROAD_W / 2 + 0.16;
      if (idx % 3 === 0) { const x = mid.x + side.x * o, z = mid.z + side.z * o; P('prop/lamp', x, z, Math.atan2(side.x, side.z) + PI / 2, 1.0); lampPos.push([x, baseTop + 0.36, z]); }
      else if (idx % 3 === 1 && dens > 0.4) P(idx % 2 ? 'prop/tree' : 'prop/blossom', mid.x + side.x * (o + 0.06), mid.z + side.z * (o + 0.06), idx, 0.95);
      else if (idx % 6 === 2) P('prop/bench', mid.x + side.x * o, mid.z + side.z * o, Math.atan2(-side.x, -side.z), 1.0);
    }
    // 外圈：棋盤邊緣的柏樹（轉角）
    const c = box.getCenter(new T.Vector3());
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P('prop/cypress', c.x + sx * (ext.x / 2 + 0.02), c.z + sz * (ext.z / 2 + 0.02), 0, 1.4);
    if (!items.length) return;
    const g = BGMini.meshes(BGMini.bake(items), { shadows: Q().shadows });
    g.traverse((o) => { if (o.isMesh) o.userData.noPick = true; });
    staticG.add(g);
    if (hasPlaza && !water) {
      const fs = Math.min(1.7, plazaR / 0.62), wr = fs * 0.56;
      water = new T.Mesh(new T.CircleGeometry(wr, 40), W3D.mat.water({ color: '#2f6f7a' })); water.material.userData.w3dKeep = true;
      water.rotation.x = -PI / 2; water.position.set(ic.x, baseTop + 0.081 * fs + 0.002, ic.z); groundG.add(water);
    }
    halos.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(lampPos.flat()), 3));
  }
  const halos = particles(1, '#ffc274', 1.5, { add: true }); root.add(halos);
  const bglow = particles(1, '#ffb060', 2.2, { add: true }); root.add(bglow);
  function refreshGlow() {
    const a = [];
    V.forEach((v, id) => { if (v.hidden) return; const isB = String(v.asset).indexOf('bld:') === 0 && v.level > 0; const isT = v.asset && v.asset !== 'tile:land' && v.asset.indexOf('tile:') === 0; if (!isB && !isT) return; const l = L.get(id); a.push(l.plot.x - l.out.x * 0.22, 0.14, l.plot.z - l.out.z * 0.22); });
    bglow.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(a), 3));
  }

  // —— 每一格要畫的零件 —— //
  const tileMatrix = (id) => { const l = L.get(id); return new T.Matrix4().compose(l.plot, new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), l.yaw), new T.Vector3(1, 1, 1)); };
  function tileItems(id, lod) {
    const t = byId.get(id), v = V.get(id), m = tileMatrix(id), out = [], lit = 0.08 + hash(id) * 0.84;
    if (v.hidden) { out.push({ piece: veilPiece(), m, lit }); return out; }
    const plate = BGMini.piece('plate/' + (TYPE_PLATE[t.type] || 'lawn')); if (plate) out.push({ piece: plate, m, lit });
    const dc = district.get(t.districtId); if (dc) out.push({ piece: bandPiece(dc.color), m, lit });
    let ref = v.asset || 'tile:land';
    if (ref === 'tile:land' && t.building && v.level > 0) ref = t.building;
    const isB = ref.indexOf('bld:') === 0;
    const level = isB ? (v.built === false && !v.level ? 0 : v.level) : v.level;
    const parts = BGMini.compose(ref, level, { lod });
    const tint = isB ? [1 + (hash(id + 'r') - 0.5) * 0.08, 1 + (hash(id + 'g') - 0.5) * 0.06, 1 + (hash(id + 'b') - 0.5) * 0.08] : null;
    parts.forEach((p) => out.push({ piece: p.piece, m: m.clone().multiply(p.m), lit, tint }));
    if (v.flags && (v.flags.boost || v.flags.mod)) out.push({ piece: ownerPieces('#F2D58A').band, m: m.clone().multiply(new T.Matrix4().makeScale(1.06, 1, 1.06)), lit: -1 });   // MOD_ADDED：商業加成的金色光帶
    if (v.owner) {
      const op = ownerPieces(ownerColor(v.owner));
      out.push({ piece: op.band, m, lit: -1 });
      const fm = m.clone().multiply(new T.Matrix4().makeTranslation(-0.38, 0, -0.3));
      out.push({ piece: op.pole, m: fm, lit }); out.push({ piece: op.cloth, m: fm, lit });
    }
    return out;
  }
  const heroes = new Map();   // tileId → Group（升級演出中）
  function zoneLod(z) {
    if (Q().tier === 'low' || forceLod === 1) return 1;
    if (forceLod === 0) return 0;
    const d = stage.camera.position.distanceTo(z.center);
    return d > Math.max(10, span * (Q().tier === 'high' ? 3.2 : 1.6)) ? 1 : 0;
  }
  let forceLod = null, l1Ready = false, l1Loading = null;
  function ensureL1() {
    if (l1Ready || l1Loading) return;
    const refs = new Set(); V.forEach((v) => refs.add(v.asset));
    l1Loading = BGMini.load([...refs], { lod: 1 }).then(() => { l1Ready = true; zones.forEach((z) => { z.cache = [z.cache[0], null]; z.dirty = true; }); }).catch((e) => { console.warn('[bg-board3d] 精簡版模型載入失敗', e); });
  }
  function rebuildZone(z, lod) {
    if (lod === 1 && !l1Ready) { ensureL1(); lod = 0; }
    const items = [];
    for (const id of z.tiles) if (!heroes.has(id)) items.push(...tileItems(id, lod));
    const g = BGMini.meshes(BGMini.bake(items), { shadows: Q().shadows });
    g.name = 'zone:' + z.id + ':' + lod;
    return g;
  }
  const zonesG = new T.Group(); zonesG.name = 'zones'; root.add(zonesG);
  function refreshZones(force) {
    if (zonesDirty()) refreshGlow();
    zones.forEach((z) => {
      const want = zoneLod(z);
      if (!z.dirty && !force && z.lod === want && z.group) return;
      if (z.dirty) { z.cache.forEach((g) => { if (g && g !== z.group) W3D.disposeTree(g); }); z.cache = [null, null]; }
      let g = z.cache[want];
      if (!g || z.dirty) { g = rebuildZone(z, want); z.cache[want] = g; }
      if (z.group && z.group !== g) { zonesG.remove(z.group); if (z.dirty || z.cache.indexOf(z.group) < 0) W3D.disposeTree(z.group); }
      if (!g.parent) zonesG.add(g);
      z.group = g; z.lod = want; z.dirty = false;
    });
  }
  const markDirty = (id) => { const z = zones.get(L.get(id).zone); if (z) { if (z.group) { z.cache = z.cache.map((g) => (g === z.group ? g : (g && W3D.disposeTree(g), null))); } z.dirty = true; } };

  // —— 燈光 —— //
  const fill = W3D.light.fill({ sky: '#fff4e2', ground: '#4a5848', intensity: 1.0 }); root.add(fill);
  const sun = W3D.light.key({ pos: [6, 11, 7], target: [0, 0, 0], intensity: 2.6, area: span * 0.62, far: 40, shadowSize: 2048 }); root.add(sun, sun.target);
  const lampL = W3D.light.point({ pos: [0, 2.2, 0], color: '#ffc985', intensity: 0, distance: span * 1.2 }); root.add(lampL);

  // —— 粒子 —— //
  const PN = () => (Q().tier === 'high' ? 900 : Q().tier === 'mid' ? 550 : 260);
  const snowP = particles(PN(), '#ffffff', 0.055), rainP = particles(PN(), '#cfe0ff', 0.03), petalP = particles(Math.round(PN() * 0.4), '#f3a7b8', 0.06);
  root.add(snowP, rainP, petalP);
  const bounds = { x0: box.min.x, x1: box.max.x, z0: box.min.z, z1: box.max.z };
  function seedParticles(p, top) { const a = p.geometry.attributes.position; for (let i = 0; i < a.count; i++) a.setXYZ(i, lerp(bounds.x0, bounds.x1, Math.random()), Math.random() * top, lerp(bounds.z0, bounds.z1, Math.random())); a.needsUpdate = true; }
  seedParticles(snowP, 4); seedParticles(rainP, 4); seedParticles(petalP, 2.5);
  const burst = particles(160, '#ffe3a0', 0.07, { add: true }); root.add(burst); burst.userData.vel = new Float32Array(160 * 3); burst.userData.life = 0;
  const dust = particles(120, '#cdb89a', 0.09); root.add(dust); dust.userData.vel = new Float32Array(120 * 3); dust.userData.life = 0;
  function puff(p, center, color, n, speed, up) {
    const a = p.geometry.attributes.position, v = p.userData.vel;
    for (let i = 0; i < a.count; i++) { a.setXYZ(i, center.x + (Math.random() - 0.5) * 0.4, center.y + Math.random() * 0.1, center.z + (Math.random() - 0.5) * 0.4); const ang = Math.random() * PI * 2, s = speed * (0.4 + Math.random()); v[i * 3] = Math.cos(ang) * s; v[i * 3 + 1] = up * (0.5 + Math.random()); v[i * 3 + 2] = Math.sin(ang) * s; }
    a.needsUpdate = true; p.material.color.set(color); p.material.opacity = 1; p.userData.life = 1;
  }

  // —— 標記（合法落點／目標／危險）與棋子 —— //
  const ringGeo = new T.RingGeometry(0.4, 0.45, 48); ringGeo.rotateX(-PI / 2);
  const hlMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide });
  hlMat.userData.w3dKeep = true;
  const hl = new T.InstancedMesh(ringGeo, hlMat, Math.max(1, tiles.length)); hl.count = 0; hl.frustumCulled = false; hl.userData.noPick = true; hl.renderOrder = 3; root.add(hl);
  let hlIds = [];
  const piecesG = new T.Group(); piecesG.name = 'pieces'; root.add(piecesG);
  const pieces = new Map();   // pieceId → { group, tileId, assetRef, color, moving }
  const fxG = new T.Group(); root.add(fxG);

  // —— DOM 疊層（飄字） —— //
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:2;';
  overlay.className = 'bg3d-overlay';
  el.appendChild(overlay);
  const floats = new Set();

  // —— 鏡頭（自己的控制器；不改 w3d.js 的 rig） —— //
  const cam = { tx: ic.x, tz: ic.z, dist: span * 1.55, polar: 0.92, az: PI / 4, fov: 30 };
  const goal = Object.assign({}, cam);
  const VIEWS = { top: { polar: 0.04, az: 0 }, iso: { polar: 0.86, az: 0.52 }, free: { polar: 0.98, az: 1.1 } };
  let mode = opts.camera || 'iso', fly = null;
  const fitDist = () => { const asp = Math.max(0.3, stage.width / Math.max(1, stage.height)), vf = 2 * Math.tan(cam.fov * PI / 360); const need = span * (mode === 'top' ? 1.02 : mode === 'iso' ? 1.08 : 1.1); return Math.max(need / vf, need / (vf * asp)) * (mode === 'top' ? 1.0 : 0.9); };
  const limits = () => ({ min: 2.0, max: fitDist() * 1.35 });
  function applyCam() {
    const sp = Math.sin(cam.polar);
    const pos = [cam.tx + cam.dist * sp * Math.sin(cam.az), cam.dist * Math.cos(cam.polar) + 0.0, cam.tz + cam.dist * sp * Math.cos(cam.az)];
    stage.rig.jump({ pos, look: [cam.tx, 0, cam.tz], fov: cam.fov });
  }
  function setView(v, ms) {
    mode = VIEWS[v] ? v : 'iso';
    const g = { tx: ic.x, tz: ic.z, polar: VIEWS[mode].polar, az: VIEWS[mode].az, dist: fitDist(), fov: 30 };
    return flyTo(g, ms == null ? 800 : ms);
  }
  function flyTo(g, ms) {
    if (fly) fly.res(false);
    Object.assign(goal, g);
    if (!ms || W3D.reduced) { Object.assign(cam, g); applyCam(); emit('camera', { mode }); return Promise.resolve(true); }
    return new Promise((res) => { fly = { from: Object.assign({}, cam), to: Object.assign({}, cam, g), t: 0, dur: ms / 1000, res }; });
  }
  const H = () => (stage.canvas.getBoundingClientRect().height || stage.height || 1);
  function panBy(dx, dy) {
    const k = 2 * cam.dist * Math.tan(cam.fov * PI / 360) / H();
    const rx = Math.cos(cam.az), rz = -Math.sin(cam.az), fx = -Math.sin(cam.az), fz = -Math.cos(cam.az);
    const kz = mode === 'top' ? 1 : 1 / Math.max(0.35, Math.cos(cam.polar));
    goal.tx += (-dx * rx + dy * fx * kz) * k; goal.tz += (-dx * rz + dy * fz * kz) * k;
    goal.tx = clamp(goal.tx, box.min.x, box.max.x); goal.tz = clamp(goal.tz, box.min.z, box.max.z);
  }
  let dragging = false;
  const offs = [];
  offs.push(stage.on('drag', (e) => {
    if (e.phase === 'start') { dragging = true; if (fly) { fly.res(false); fly = null; Object.assign(goal, cam); } return; }
    if (e.phase === 'end') { dragging = false; emit('camera', { mode }); return; }
    if (mode === 'free' && !(e.button === 2 || e.shift)) { goal.az -= e.dx / H() * PI; goal.polar = clamp(goal.polar - e.dy / H() * PI, 0.08, 1.32); }
    else panBy(e.dx, e.dy);
  }));
  offs.push(stage.on('pinch', (e) => {
    if (e.phase === 'start') { if (fly) { fly.res(false); fly = null; Object.assign(goal, cam); } return; }
    if (e.phase === 'end') return;
    const lm = limits(); if (e.scale > 0) goal.dist = clamp(goal.dist / e.scale, lm.min, lm.max);
    if (e.dx || e.dy) panBy(e.dx, e.dy);
  }));
  offs.push(stage.on('wheel', (e) => { const lm = limits(); goal.dist = clamp(goal.dist * Math.exp(clamp(e.delta, -240, 240) * 0.0012), lm.min, lm.max); }));
  offs.push(stage.on('tap', (e) => {
    let pieceId = null;
    if (pieces.size) { const h = stage.pick(e.x, e.y, piecesG); if (h) { for (let o = h.object; o; o = o.parent) if (o.userData.pieceId) { pieceId = o.userData.pieceId; break; } } }
    const p = stage.pointOnPlane(e.x, e.y, 0.02);
    let tileId = null, best = 1e9;
    if (p) L.forEach((l, id) => { const d1 = Math.hypot(p.x - l.plot.x, p.z - l.plot.z), d2 = Math.hypot(p.x - l.road.x, p.z - l.road.z) * 1.3; const d = Math.min(d1, d2); if (d < best && d < 0.62) { best = d; tileId = id; } });
    if (pieceId && !tileId) tileId = pieces.get(pieceId).tileId;
    if (tileId || pieceId) emit('pick', { tileId, pieceId, point: p ? [p.x, p.y, p.z] : null });
  }));

  // —— 環境 —— //
  const envState = { time: 'day', weather: 'clear', season: 'spring', festival: null };
  const mix = { day: 1, dusk: 0, night: 0, snow: 0, rain: 0, fog: 0, bloom: 1, autumn: 0, fest: 0, lit: 0 };
  const festG = new T.Group(); festG.visible = false; root.add(festG);
  function buildFestival() {
    W3D.disposeTree(festG); festG.clear();
    const items = []; const p = BGMini.piece('growth/bunting'); if (!p) return;
    const seen = new Set(); let i = 0;
    for (const e of edges) {
      const k = [e.a, e.b].sort().join('|'); if (seen.has(k)) continue; seen.add(k); i++;
      const A = L.get(e.a).road, Bv = L.get(e.b).road, d = Bv.clone().sub(A), mid = A.clone().add(Bv).multiplyScalar(0.5);
      if (d.length() > 3.5 || i % 2) continue;
      items.push({ piece: p, m: new T.Matrix4().compose(new T.Vector3(mid.x, 0.48, mid.z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.atan2(d.z, -d.x) + PI / 2), new T.Vector3(1.1, 1.3, 1.1)), lit: 0.02 });
    }
    // 廣場的燈串：發光點
    const g = BGMini.meshes(BGMini.bake(items), { shadows: false }); festG.add(g);
    const pts = [];
    if (hasPlaza) {   // 廣場：一圈燈串＋從噴泉頂拉到外圈的八條放射燈串
      const top = new T.Vector3(ic.x, 1.05, ic.z);
      for (let k = 0; k < 72; k++) { const a = k / 72 * PI * 2; pts.push(ic.x + Math.cos(a) * (plazaR + 0.04), 0.42 + 0.03 * Math.sin(k * 0.9), ic.z + Math.sin(a) * (plazaR + 0.04)); }
      for (let r = 0; r < 8; r++) { const a = r / 8 * PI * 2 + PI / 8, e = new T.Vector3(ic.x + Math.cos(a) * (plazaR + 0.04), 0.42, ic.z + Math.sin(a) * (plazaR + 0.04)); for (let k = 1; k < 12; k++) { const u = k / 12, q = top.clone().lerp(e, u); q.y -= Math.sin(u * PI) * 0.12; pts.push(q.x, q.y, q.z); } }
    }
    // 環城道路：沿內側路緣一串燈
    const seen2 = new Set();
    for (const e of edges) {
      const k2 = [e.a, e.b].sort().join('|'); if (seen2.has(k2)) continue; seen2.add(k2);
      const A = L.get(e.a).road, Bv = L.get(e.b).road, d = Bv.clone().sub(A); if (d.length() > 3.5) continue;
      const side = new T.Vector3(d.z, 0, -d.x).normalize(); const mid = A.clone().add(Bv).multiplyScalar(0.5); if (side.dot(mid) > 0) side.negate();
      for (let k = 0; k < 5; k++) { const u = k / 5, q = A.clone().lerp(Bv, u).addScaledVector(side, ROAD_W / 2 + 0.05); pts.push(q.x, 0.3 + 0.05 * Math.abs(Math.sin(u * PI)), q.z); }
    }
    const bulbs = particles(pts.length / 3, '#ffc98a', 0.42, { add: true }); bulbs.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(pts), 3)); bulbs.material.opacity = 0.9; festG.add(bulbs);
  }
  let envTw = null;
  function applyEnv() {
    const a = ENV_LIGHT.day, b = ENV_LIGHT.dusk, c = ENV_LIGHT.night;
    const w = [mix.day, mix.dusk, mix.night], s = w[0] + w[1] + w[2] || 1;
    const C = (k) => { const out = new T.Color(0, 0, 0); [a, b, c].forEach((p, i) => out.add(new T.Color(p[k]).multiplyScalar(w[i] / s))); return out; };
    const N = (k) => (a[k] * w[0] + b[k] * w[1] + c[k] * w[2]) / s;
    const cold = mix.snow * 0.35 + mix.rain * 0.3 + mix.fog * 0.25;
    fill.color.copy(C('sky')).lerp(new T.Color('#dfe8ff'), cold * 0.5); fill.groundColor.copy(C('ground')); fill.intensity = N('fill') * (1 - mix.snow * 0.08);   // 雪不加亮整個場景（以前 ×1.25 會過曝成一片白）
    sun.color.copy(C('sun')); sun.intensity = N('sunI') * (1 - cold * 0.45);
    const sp = [0, 1, 2].map((i) => (a.sunPos[i] * w[0] + b.sunPos[i] * w[1] + c.sunPos[i] * w[2]) / s);
    sun.position.set(ic.x + sp[0], sp[1], ic.z + sp[2]); sun.target.position.set(ic.x, 0, ic.z); sun.target.updateMatrixWorld();
    stage.exposure = N('exp') * (1 - mix.snow * 0.1);
    stage.scene.background = C('bg').lerp(new T.Color('#c7ccd2'), mix.fog * 0.15);
    stage.scene.environmentIntensity = N('env');
    const fogC = C('bg').lerp(new T.Color('#9aa3ab'), mix.fog * 0.6);
    if (stage.scene.fog && stage.scene.fog.isFogExp2) { stage.scene.fog.color.copy(fogC); stage.scene.fog.density = 0.012 + mix.fog * 0.06 + mix.rain * 0.01; }
    else stage.fog(fogC, 0.012 + mix.fog * 0.06);
    U.uLit.value = Math.max(mix.lit, mix.fest * 0.6, mix.rain * 0.35 + mix.fog * 0.3);
    U.uSnow.value = mix.snow; U.uBloom.value = mix.bloom; U.uAutumn.value = mix.autumn; U.uNight.value = mix.night + mix.dusk * 0.4; U.uWet.value = mix.rain;
    lampL.intensity = (mix.night * 6 + mix.dusk * 2) * (Q().tier === 'low' ? 0 : 1); lampL.position.set(ic.x, 2.4, ic.z);
    halos.material.opacity = clamp(U.uLit.value * 1.2, 0, 0.9); bglow.material.opacity = clamp((U.uLit.value - 0.3) * 1.1, 0, 0.75);
    snowP.material.opacity = mix.snow * 0.95; rainP.material.opacity = mix.rain * 0.55; petalP.material.opacity = mix.fest * 0.9;
    festG.visible = mix.fest > 0.02;
    festG.traverse((o) => { if (o.isPoints) o.material.opacity = mix.fest; });
  }
  function setEnv(e, o) {
    e = e || {};
    if (e.night === true) e.time = 'night'; if (e.night === false && !e.time) e.time = 'day';
    if (e.snow === true) e.weather = 'snow'; if (e.snow === false && envState.weather === 'snow' && !e.weather) e.weather = 'clear';
    for (const k of ['time', 'weather', 'season', 'festival']) if (k in e) envState[k] = e[k];
    const t = envState.time, wt = envState.weather, se = envState.season;
    const to = {
      day: t === 'day' ? 1 : 0, dusk: t === 'dusk' ? 1 : 0, night: t === 'night' ? 1 : 0,
      snow: wt === 'snow' ? 1 : 0, rain: wt === 'rain' ? 1 : 0, fog: wt === 'fog' ? 1 : 0,
      bloom: se === 'winter' ? 0 : se === 'autumn' ? 0.25 : se === 'summer' ? 0.85 : 1, autumn: se === 'autumn' ? 1 : 0,
      fest: envState.festival ? 1 : 0, lit: ENV_LIGHT[t] ? ENV_LIGHT[t].lit : 0
    };
    if (to.fest && !festG.children.length) buildFestival();
    if (envTw) envTw.cancel();
    const ms = (o && o.ms != null) ? o.ms : 900;
    if (!ms || W3D.reduced) { Object.assign(mix, to); applyEnv(); return Promise.resolve(true); }
    envTw = tween(mix, to, ms, { ease: 'inOutSine', onUpdate: applyEnv, force: true });
    return envTw.then ? envTw : Promise.resolve(true);
  }

  // —— 每幀 —— //
  let lodTick = 0, loaded = false;
  const off0 = stage.add((dt, t) => {
    U.uTime.value = t;
    if (fly) { fly.t += dt; const k = Math.min(1, fly.t / fly.dur), e = 1 - Math.pow(1 - k, 3); for (const key in fly.to) cam[key] = lerp(fly.from[key], fly.to[key], e); Object.assign(goal, cam); if (k >= 1) { const r = fly.res; fly = null; r(true); emit('camera', { mode }); } }
    else { const a = 1 - Math.exp(-10 * dt); for (const key of ['tx', 'tz', 'dist', 'polar', 'az', 'fov']) cam[key] += (goal[key] - cam[key]) * a; }
    applyCam();
    const nowT = performance.now(); if (loaded && (nowT - lodTick > 350 || zonesDirty())) { lodTick = nowT; refreshZones(false); }
    // 粒子
    const fall = (p, sp, sway) => { if (p.material.opacity < 0.01) return; const a = p.geometry.attributes.position, arr = a.array; for (let i = 0; i < a.count; i++) { arr[i * 3 + 1] -= sp * dt * (0.7 + (i % 7) * 0.06); arr[i * 3] += Math.sin(t * 1.3 + i) * sway * dt; if (arr[i * 3 + 1] < baseTop) { arr[i * 3 + 1] = 3.5 + Math.random(); arr[i * 3] = lerp(bounds.x0, bounds.x1, Math.random()); arr[i * 3 + 2] = lerp(bounds.z0, bounds.z1, Math.random()); } } a.needsUpdate = true; };
    fall(snowP, 0.45, 0.25); fall(rainP, 4.5, 0); fall(petalP, 0.3, 0.5);
    for (const p of [burst, dust]) {
      if (p.userData.life <= 0) continue;
      p.userData.life -= dt * (p === burst ? 0.8 : 0.9);
      const a = p.geometry.attributes.position, arr = a.array, v = p.userData.vel;
      for (let i = 0; i < a.count; i++) { v[i * 3 + 1] -= dt * (p === burst ? 0.9 : 0.25); arr[i * 3] += v[i * 3] * dt; arr[i * 3 + 1] += v[i * 3 + 1] * dt; arr[i * 3 + 2] += v[i * 3 + 2] * dt; }
      a.needsUpdate = true; p.material.opacity = Math.max(0, p.userData.life);
    }
    // 標記閃動
    if (hl.count) hlMat.opacity = 0.42 + 0.22 * Math.sin(t * 4);
    // 飄字
    floats.forEach((f) => { f.t += dt; const k = f.t / f.dur; const s = stage.toScreen(f.pos); f.el.style.transform = 'translate(' + s.x.toFixed(1) + 'px,' + (s.y - k * 46).toFixed(1) + 'px) translate(-50%,-100%)'; f.el.style.opacity = String(k < 0.15 ? k / 0.15 : k > 0.7 ? Math.max(0, (1 - k) / 0.3) : 1); if (k >= 1) { f.el.remove(); floats.delete(f); } });
  });
  const zonesDirty = () => { for (const z of zones.values()) if (z.dirty) return true; return false; };

  // —— 升級演出 —— //
  function heroGroup(id, lod) {
    const items = tileItems(id, lod).map((it) => it);
    const inv = tileMatrix(id).invert();
    const local = items.map((it) => ({ piece: it.piece, m: inv.clone().multiply(it.m), lit: it.lit, tint: it.tint }));
    const g = BGMini.meshes(BGMini.bake(local), { shadows: Q().shadows });
    const outer = new T.Group(); outer.add(g);
    const l = L.get(id); outer.position.copy(l.plot); outer.rotation.y = l.yaw;
    return outer;
  }
  const upQueue = new Map();
  async function playUpgrade(id, toLevel) {
    if (!V.has(id)) return false;
    const prev = upQueue.get(id) || Promise.resolve();
    const job = prev.then(() => doUpgrade(id, toLevel));
    upQueue.set(id, job.catch(() => {}));
    return job;
  }
  async function doUpgrade(id, toLevel) {
    const v = V.get(id), l = L.get(id);
    toLevel = clamp(Math.round(+toLevel || 0), 0, 10);
    if (W3D.reduced) { v.level = toLevel; v.built = toLevel > 0 || v.built; markDirty(id); puff(burst, l.plot.clone().setY(0.3), '#ffe3a0', 0, 0.2, 0.4); return true; }
    const oldHero = heroGroup(id, 0); heroes.set(id, oldHero); fxG.add(oldHero); markDirty(id); refreshZones(true);
    const p0 = BGMini.piece(BGMini.compose(v.asset, toLevel, {})[0] ? BGMini.compose(v.asset, toLevel, {})[0].name : 'growth/lot');
    const hNew = p0 ? Math.max(0.25, p0.box.max.y) : 0.4;
    const scaf = BGMini.pieceMeshes('growth/scaffold', { shadows: false });
    const sg = new T.Group(); if (scaf) sg.add(scaf); sg.position.copy(l.plot); sg.rotation.y = l.yaw; sg.scale.set(1.05, 0.001, 1.0); fxG.add(sg);
    puff(dust, l.plot.clone().setY(0.02), '#cdb89a', 0, 0.35, 0.25);
    await Promise.all([tween(sg.scale, [1.05, hNew * 1.05, 1.0], 520, { ease: 'outCubic' }), tween(oldHero.scale, [1, 0.04, 1], 520, { ease: 'in', delay: 160 })]);
    fxG.remove(oldHero); W3D.disposeTree(oldHero);
    v.level = toLevel; if (toLevel > 0) v.built = true;
    const nh = heroGroup(id, 0); nh.scale.set(1, 0.02, 1); heroes.set(id, nh); fxG.add(nh);
    puff(burst, l.plot.clone().setY(hNew * 0.5), '#ffe3a0', 0, 0.55, 1.1);
    await Promise.all([tween(nh.scale, [1, 1, 1], 620, { ease: 'outBack' }), tween(sg.scale, [1.05, 0.001, 1.0], 460, { ease: 'in', delay: 260 })]);
    fxG.remove(sg); W3D.disposeTree(sg);
    float(id, BGMini.STAGES(v.asset)[BGMini.stageOf(v.asset, toLevel)].label + '・Lv.' + toLevel, { cls: 'is-up' });
    heroes.delete(id); fxG.remove(nh); W3D.disposeTree(nh); markDirty(id); refreshZones(true);
    return true;
  }

  // —— 棋子 —— //
  function slotPos(id, k, n) {
    const l = L.get(id); if (!l) return new T.Vector3();
    if (n <= 1) return l.road.clone().setY(roadY + 0.008);
    const a = (k / n) * PI * 2 + PI / 4, r = n > 4 ? 0.23 : 0.2;
    return l.road.clone().add(new T.Vector3(Math.cos(a) * r, roadY + 0.008, Math.sin(a) * r));
  }
  function relayout(id, ms) {
    const here = [...pieces.values()].filter((p) => p.tileId === id && !p.moving);
    here.forEach((p, k) => { const to = slotPos(id, k, here.length); if (ms && !W3D.reduced) tween(p.group.position, [to.x, to.y, to.z], ms, { ease: 'outCubic' }); else p.group.position.copy(to); });
  }
  function pawnObject(ref, color) {
    const name = 'pawn/' + String(ref || 'pawn:cat').split(':')[1];
    const g = BGMini.pieceMeshes(BGMini.piece(name) ? name : 'pawn/cat', { shadows: Q().shadows });
    if (!g) return new T.Group();
    g.traverse((o) => { if (o.isMesh && o.userData.fam === 'pawn') { o.material = BGMini.pawnMaterial(color); } });
    const outer = new T.Group(); outer.add(g); outer.scale.setScalar(PS);
    return outer;
  }
  async function addPiece(pid, o) {
    o = o || {};
    await BGMini.load([o.assetRef || 'pawn:cat']);
    removePiece(pid);
    const color = o.color || (o.owner ? ownerColor(o.owner) : '#E9E2D4');
    const g = pawnObject(o.assetRef, color); g.userData.pieceId = pid;
    g.traverse((x) => { x.userData.pieceId = pid; });
    piecesG.add(g);
    const rec = { group: g, tileId: o.tileId, assetRef: o.assetRef || 'pawn:cat', color, moving: false };
    pieces.set(pid, rec);
    const l = L.get(o.tileId); if (l) g.rotation.y = l.yaw + PI;
    relayout(o.tileId, 0);
    if (!W3D.reduced) { g.scale.setScalar(0.01); tween(g.scale, [PS, PS, PS], 420, { ease: 'outBack' }); }
    return true;
  }
  function removePiece(pid) { const p = pieces.get(pid); if (!p) return false; piecesG.remove(p.group); W3D.disposeTree(p.group); pieces.delete(pid); relayout(p.tileId, 200); return true; }
  async function movePiece(pid, path, o) {
    const p = pieces.get(pid); if (!p || !Array.isArray(path) || !path.length) return false;
    o = o || {};
    const steps = path.filter((id) => L.has(id));
    if (steps[0] === p.tileId) steps.shift();
    if (!steps.length) return true;
    const from = p.tileId; p.moving = true; p.tileId = steps[steps.length - 1]; relayout(from, 220);
    const g = p.group;
    if (o.via === 'teleport' || o.hop === false && o.teleport) {
      if (!W3D.reduced) { puff(burst, g.position.clone().setY(0.2), '#bfe3ff', 0, 0.4, 0.8); await tween(g.scale, [0.01, 2.2, 0.01], 320, { ease: 'in' }); }
      const to = slotPos(p.tileId, 0, 1); g.position.copy(to);
      if (!W3D.reduced) { puff(burst, to.clone().setY(0.2), '#bfe3ff', 0, 0.4, 0.8); await tween(g.scale, [PS, PS, PS], 420, { ease: 'outBack' }); }
      p.moving = false; relayout(p.tileId, 220); return true;
    }
    const per = clamp((o.ms || steps.length * 300) / steps.length, 120, 600);
    for (const id of steps) {
      const a = g.position.clone(), b = slotPos(id, 0, 1), d = b.clone().sub(a);
      if (d.lengthSq() > 1e-6) { const yaw = Math.atan2(d.x, d.z); const dy = Math.atan2(Math.sin(yaw - g.rotation.y), Math.cos(yaw - g.rotation.y)); g.rotation.y += dy; }
      if (W3D.reduced) { g.position.copy(b); continue; }
      const st = { k: 0 }, hgt = o.hop === false ? 0 : 0.28;
      await tween(st, { k: 1 }, per, { ease: 'linear', onUpdate: () => { const k = st.k; g.position.set(lerp(a.x, b.x, k), lerp(a.y, b.y, k) + 4 * hgt * k * (1 - k), lerp(a.z, b.z, k)); const sq = k > 0.85 ? 1 - (k - 0.85) * 1.1 : 1; g.scale.set(PS * (1 + (1 - sq) * 0.5), PS * sq, PS * (1 + (1 - sq) * 0.5)); } });
      g.scale.setScalar(PS);
      if (o.onStep) try { o.onStep(id); } catch (e) { /* 略過 */ }
    }
    if (!W3D.reduced) { const s0 = g.scale.x; await tween(g.scale, [s0 * 1.08, s0 * 0.86, s0 * 1.08], 90, { ease: 'out' }); await tween(g.scale, [PS, PS, PS], 220, { ease: 'outBack' }); }
    p.moving = false; relayout(p.tileId, 220);
    return true;
  }

  // —— 飄字 —— //
  function float(id, text, o) {
    const l = L.get(id); if (!l) return null;
    const d = document.createElement('div');
    d.className = 'bg3d-float ' + ((o && o.cls) || '');
    d.textContent = text;
    d.style.cssText = 'position:absolute;left:0;top:0;white-space:nowrap;font:600 13px/1.2 var(--bg-sans,system-ui);letter-spacing:.06em;color:#F7EBCF;padding:5px 10px;border-radius:3px;background:rgba(20,26,22,.78);border:1px solid rgba(201,174,124,.55);box-shadow:0 6px 18px rgba(0,0,0,.35);font-variant-numeric:lining-nums tabular-nums;will-change:transform,opacity;opacity:0';
    overlay.appendChild(d);
    const f = { el: d, pos: l.plot.clone().setY(0.6), t: 0, dur: W3D.reduced ? 1.2 : 1.6 };
    floats.add(f); return d;
  }

  // —— 標記 —— //
  function highlight(ids, kind) {
    hlIds = (ids || []).filter((id) => L.has(id));
    const m = new T.Matrix4(), c = new T.Color(HL[kind] || HL.legal);
    hlIds.forEach((id, i) => { const l = L.get(id); m.makeTranslation(l.plot.x, 0.03, l.plot.z); hl.setMatrixAt(i, m); hl.setColorAt(i, c); });
    hl.count = hlIds.length; hl.instanceMatrix.needsUpdate = true; if (hl.instanceColor) hl.instanceColor.needsUpdate = true;
  }

  // —— 載入模型 —— //
  const needRefs = new Set(['tile:start']); V.forEach((v) => needRefs.add(v.asset)); tiles.forEach((t) => { if (t.building) needRefs.add(t.building); }); tiles.forEach((t) => needRefs.add(TYPE_ASSET[t.type] || 'tile:land'));
  try {
    await BGMini.load([...needRefs]);
  } catch (e) { emit('error', e); throw e; }
  loaded = true;
  zones.forEach((z) => { z.dirty = true; });
  buildStatic(0);
  if (Q().tier === 'low') { await BGMini.load([...needRefs], { lod: 1 }).then(() => { l1Ready = true; }).catch(() => {}); }
  applyCam();
  setView(mode, 0);
  refreshZones(true);
  await setEnv(Object.assign({}, def.env || {}, opts.env || {}), { ms: 0 });
  const offQ = stage.on('quality', () => {
    zones.forEach((z) => { z.dirty = true; });
    buildStatic(0); if (Q().tier === 'low') ensureL1();
    sun.castShadow = Q().shadows; applyEnv();
  });

  let disposed = false;
  const api = {
    stage, root, board: def,
    get mode() { return mode; },
    get disposed() { return disposed; },
    setTile(id, patch, o) {
      const v = V.get(id); if (!v || !patch) return false;
      const animate = !(o && o.animate === false);
      const up = patch.level != null && +patch.level > v.level;
      const ownerChanged = 'owner' in patch && patch.owner !== v.owner;
      for (const k of ['owner', 'asset', 'built', 'hidden', 'flags']) if (k in patch) v[k] = patch[k];
      if (patch.level != null && !(up && animate)) v.level = clamp(Math.round(+patch.level), 0, 10);
      if ('hidden' in patch && !patch.hidden && animate && !W3D.reduced) { const l = L.get(id); puff(burst, l.plot.clone().setY(0.1), '#bfe3ff', 0, 0.5, 0.6); }
      if (up && animate) return playUpgrade(id, patch.level);
      markDirty(id);
      if (ownerChanged && animate && v.owner && !W3D.reduced) { const l = L.get(id); puff(burst, l.plot.clone().setY(0.25), ownerColor(v.owner), 0, 0.35, 0.7); }
      return Promise.resolve(true);
    },
    setTiles(map) { for (const id in map || {}) { const v = V.get(id); if (!v) continue; const p = map[id]; for (const k of ['owner', 'asset', 'built', 'hidden', 'flags']) if (k in p) v[k] = p[k]; if (p.level != null) v.level = clamp(Math.round(+p.level), 0, 10); if (p.revealed === false) v.hidden = true; if (p.revealed === true) v.hidden = false; markDirty(id); } return true; },
    playUpgrade,
    setOwners(map) { Object.assign(owners, map || {}); V.forEach((v, id) => { if (v.owner) markDirty(id); }); pieces.forEach((p) => {}); return true; },
    setEnv,
    get env() { return Object.assign({}, envState); },
    addPiece, removePiece, movePiece,
    highlight, clearHighlight() { highlight([], 'legal'); },
    focusTile(id, o) { const l = L.get(id); if (!l) return Promise.resolve(false); const az = mode === 'top' ? cam.az : Math.atan2(-l.out.x, -l.out.z) + 0.42; return flyTo({ tx: l.plot.x * 0.8 + l.road.x * 0.2, tz: l.plot.z * 0.8 + l.road.z * 0.2, dist: (o && o.dist) || 4.0, polar: mode === 'top' ? 0.05 : 1.0, az: mode === 'free' || mode === 'iso' ? az : cam.az }, (o && o.ms) != null ? o.ms : 850); },
    view(v, ms) { return setView(v, ms); },
    on(type, fn) { if (!listeners[type]) listeners[type] = new Set(); listeners[type].add(fn); return () => listeners[type].delete(fn); },
    float,
    setQuality(q) { W3D.quality = q; return W3D.Q.tier; },
    setLod(n) { forceLod = n == null ? null : n; if (n === 1) ensureL1(); zones.forEach((z) => { z.dirty = true; }); return l1Loading || Promise.resolve(); },
    resize() { stage.resize(); },
    park() { stage.stop(); }, unpark() { stage.start(); },
    tileInfo(id) { const t = byId.get(id); if (!t) return null; const v = V.get(id); return { tileId: id, name: t.name, type: t.type, districtId: t.districtId, district: (district.get(t.districtId) || {}).name, owner: v.owner, level: v.level, asset: v.asset, built: v.built, hidden: v.hidden, stage: BGMini.STAGES(v.asset)[BGMini.stageOf(v.asset, v.level)] }; },
    tileScreen(id) { const l = L.get(id); return l ? stage.toScreen(l.plot.clone().setY(0.3)) : null; },
    stats() { const r = stage.renderer.info.render; return { calls: stage.stats.calls || r.calls, triangles: stage.stats.triangles || r.triangles, tiles: tiles.length, fps: stage.stats.fps, zones: [...zones.values()].map((z) => ({ id: z.id, lod: z.lod })) }; },
    dispose() {
      if (disposed) return; disposed = true;
      offs.forEach((f) => f()); off0(); offQ();
      floats.forEach((f) => f.el.remove()); floats.clear(); overlay.remove();
      zones.forEach((z) => z.cache.forEach((g) => g && W3D.disposeTree(g)));
      if (ownStage) stage.dispose(); else { stage.scene.remove(root); W3D.disposeTree(root); }
    }
  };
  setTimeout(() => emit('ready', api), 0);
  return api;
}

const BGBoard3D = {
  version: '1.0.0', mount, demoBoard,
  get ASSETS() { return BGMini.ASSETS; },
  STAGES: (ref) => BGMini.STAGES(ref),
  thumb: (ref, level, o) => BGMini.thumb(ref, level, o)
};
if (typeof window !== 'undefined') window.BGBoard3D = BGBoard3D;
export default BGBoard3D;
