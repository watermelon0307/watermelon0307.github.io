/* WARMTH 3D SPACE · 房間組裝器（蒸汽夢境、聖誕雪屋、巧克力信屋、薔薇夜宴共用）。
   深海夢遊（space-room-ocean.js）是第一個房間、自己組裝；其餘四個房間的建築、十六件家具、七件桌面小物與全部「家具→App」互動動畫都走這裡，
   房間檔只描述自己的樣子（cfg）：材質表、配色、燈光、窗外風景、主角家具與專屬互動。GLB 的節點名稱與 Blender 的 furn.py 一致（SM_Wardrobe_doorL…）。
   cfg = {
     id, dir（assets/models/space/<dir>/）, glbs[], mats(W3D, T) → 材質表, canon{}, screen（螢幕主題，見 space-mats.js OCEAN_TH）,
     env, exposure, fog{ day, night, d, dn }, light{ fill, sun, spot, sunDay, sunNight, points{名稱:{pos,color,intensity,distance,base}} },
     decor{ wall[], floor[], frame[], extra[] }, decorMats{ wall:[材質名], frame:[…], floor:[…] },
     shell{ walls[{glb,pos,ry,n,id}], floor, rug, rugAt, statics[{glb}], window{pos,size}, door{pos,size,wall,leaf} }（第二輪：房間自己的建築與靜態擺設；GLB 由 tools/blender/space/<房間>/arch.py 產生，一個物件每種材質一個 draw call）, roofGable{half,eave,ridge}（山形透明屋頂）, bounds,
     names{id:名稱}, tips{id:說明}, drop[id], home{id:{x,z,ry}}, heroes[def…]（家具定義，格式同預設 D）, extraSurface[def…],
     scale{id:倍率}（各房間自己的比例：佔地與桌面高度跟著縮放）, tint{id:{GLB 材質名: 換成的材質名}}（同一個模型在不同房間、不同家具上換材質）,
     levelAt(x,z) → 地面高度（錯層／平台；不給＝全部 0）, 第五面牆可以用 shell.walls 再加一筆（n＝朝外的法線，鏡頭轉到那一側就降下）,
     outside(env) → { update(dt,t,live,wx), fogColor, dispose }（窗外）, setup(env) → { update, audio, onQuality, applyExtra, dispose, … }（專屬互動）, act{id: async (f, env)} }
   env＝給 cfg 各 hook 用的工具箱（見 build() 結尾）。 */
import { loadModel, createBaker, shadowLite as shadowOne, occupancy, mergeBoxes } from './space-merge.js';
const PI = Math.PI, FOLD_WALL = new Set(['wax', 'paper']), FOLD_DECO = new Set(['leather', 'paper', 'wax']), FOLD_FURN = new Set(['concrete', 'brass', 'brushedMetal']);

/** 預設家具（與深海夢遊同樣的十六個位置）；房間用 cfg.names／tips／home／drop 與 heroes 改。 */
const D0 = [
  { id: 'sofa', glb: 'sofa', name: '沙發', kind: 'floor', fp: [2.05, 0.95], home: { x: -0.9, z: -2.38, ry: 0 }, tip: '坐在窗下看風景。', top: { w: 1.3, d: 0.7, y: 0.6, cx: 0, cz: -0.04 } },
  { id: 'coffee', glb: 'coffee_table', name: '茶几', kind: 'floor', fp: [1.15, 1.15], home: { x: -0.6, z: -0.72, ry: 0 }, tip: '放日記和收音機剛好。', top: { r: 0.5, y: 0.44 } },
  { id: 'chair', glb: 'chair', name: '轉椅', kind: 'floor', fp: [0.6, 0.6], home: { x: -2.4, z: -1.15, ry: -PI / 2 }, tip: '電腦桌旁的椅子。' },
  { id: 'desk', glb: 'desk', name: '電腦', kind: 'floor', fp: [1.66, 0.82], home: { x: -3.29, z: -1.15, ry: PI / 2 }, app: { href: 'Forum.dc.html', label: 'ANGEL.NET' }, tip: '點一下開機，進入 ANGEL.NET。', top: { w: 1.5, d: 0.7, y: 0.76 }, focus: 6 },
  { id: 'wardrobe', glb: 'wardrobe', name: '衣櫃', kind: 'floor', fp: [1.62, 0.68], home: { x: -2.85, z: -2.67, ry: 0 }, app: { href: 'Closet.dc.html', label: '智慧衣櫥' }, tip: '櫃門打開，衣架滑出來。進入智慧衣櫥。', focus: 7 },
  { id: 'cabinet', glb: 'cabinet', name: '展示櫃', kind: 'floor', fp: [1.15, 0.5], home: { x: 3.12, z: -2.72, ry: 0 }, app: { href: 'Favorites.html', label: '收藏' }, tip: '櫃門打開，裡面是你收藏的東西。', focus: 7 },
  { id: 'tv', glb: 'tv_console', name: '電視', kind: 'floor', fp: [1.98, 0.55], home: { x: 1.48, z: -2.62, ry: 0 }, app: { href: 'Watch.html', label: '一起看' }, tip: '螢幕亮起，一起看影音。', top: { w: 1.9, d: 0.48, y: 0.55 }, focus: 7 },
  { id: 'kitchen', glb: 'kitchen', name: '廚房', kind: 'floor', fp: [2.4, 0.75], home: { x: 2.4, z: 2.0, ry: 0.5 }, app: { href: 'Eats.html', label: '料理' }, tip: '鍋蓋掀開、食材跳出來。', top: { w: 2.2, d: 0.6, y: 0.97 }, focus: 7 },
  { id: 'vanity', glb: 'vanity', name: '梳妝台', kind: 'floor', fp: [1.16, 0.58], home: { x: -3.38, z: 2.35, ry: PI / 2 }, app: { href: 'Studio.dc.html', label: '外觀編輯' }, tip: '鏡子亮起，換個外觀。', top: { w: 1.1, d: 0.5, y: 0.77 }, focus: 6 },
  { id: 'vstool', glb: 'stool', name: '圓凳', kind: 'floor', fp: [0.5, 0.5], home: { x: -2.62, z: 2.35, ry: -PI / 2 }, tip: '梳妝台的圓凳。' },
  { id: 'easel', glb: 'easel', name: '畫架', kind: 'floor', fp: [1.0, 0.9], home: { x: -2.0, z: 1.5, ry: 0.5 }, app: { label: '繪畫工作室', soon: '畫架上的畫布會展開，之後可以在這裡畫畫、存進相簿。' }, tip: '畫布展開。繪畫工作室準備中。', focus: 6.5 },
  { id: 'mailbox', glb: 'mailbox', name: '郵筒', kind: 'floor', fp: [0.5, 0.5], home: { x: -3.42, z: 0.0, ry: PI / 2 }, app: { href: 'Letters.dc.html', label: '信件與通知' }, tip: '旗子升起、信封彈出來。', focus: 6 },
  { id: 'toybox', glb: 'toybox', name: '玩具箱', kind: 'floor', fp: [0.95, 0.62], home: { x: -0.9, z: 2.2, ry: 0.2 }, app: { label: 'ASMR 解壓', soon: '打開箱蓋，玩具會一個一個彈出來。ASMR 解壓正在準備，之後從這裡進入。' }, tip: '箱蓋掀開，玩具彈出。ASMR 解壓準備中。', focus: 6 },
  { id: 'petbed', glb: 'petbed', name: '寵物窩', kind: 'floor', fp: [1.2, 1.64], shift: [0, 0, -0.26], home: { x: 0.5, z: 1.85, ry: -0.3 }, app: { href: 'Pet.html', label: '寵物小屋' }, tip: '蓋子打開，寵物探出頭。', focus: 6 },
  { id: 'cstool', glb: 'stool', name: '底座圓凳', kind: 'floor', fp: [0.7, 0.7], scale: 1.4, home: { x: 0.9, z: 0.35, ry: 0 }, tip: '放水晶球的圓凳。', top: { r: 0.3, y: 0.66 } }
];
const S0 = [
  { id: 'phone', glb: 'phone', name: '手機', on: 'desk', at: [0.5, 0.0, -0.12], ry: 0.3, scale: 2.6, app: { href: 'Main.dc.html', label: '聊天與通訊錄' }, tip: '螢幕亮起，鏡頭推近。打開聊天。', focus: 4.4 },
  { id: 'diary', glb: 'diary', name: '日記本', on: 'coffee', at: [-0.2, 0, 0.05], ry: 0.5, scale: 2.4, app: { href: 'Diary.dc.html', label: '電子手帳' }, tip: '封面翻開，書頁翻動。打開手帳。', focus: 4.2 },
  { id: 'radio', glb: 'radio', name: '收音機', on: 'coffee', at: [0.2, 0, -0.1], ry: -0.4, scale: 1.4, app: { href: 'Music.dc.html', label: '一起聽' }, tip: '旋鈕轉動、喇叭震動。一起聽音樂。', focus: 4.2 },
  { id: 'console', glb: 'console', name: '遊戲機', on: 'tv', at: [0.72, 0, 0.0], ry: 0.5, scale: 2.4, app: { href: 'GameCreator.html', label: '小遊戲中心' }, tip: '卡帶插入、開機動畫。', focus: 4.6 },
  { id: 'camera', glb: 'camera', name: '相機', on: 'tv', at: [-0.72, 0, 0.02], ry: 0.2, scale: 2.8, app: { href: 'Camera.html', label: 'CCD 與拍貼' }, tip: '鏡頭伸出來。打開相機。', focus: 4.4 },
  { id: 'wallet', glb: 'wallet', name: '錢包', on: 'vanity', at: [0.3, 0, -0.1], ry: 0.4, scale: 2.2, app: { href: 'Ledger.html', label: '歲序簿' }, tip: '錢包展開，露出硬幣。打開記帳。', focus: 4.2 },
  { id: 'crystal', glb: 'crystal', name: '水晶球', on: 'cstool', at: [0, 0, 0], ry: 0, scale: 1.5, app: { label: '占卜', soon: '水晶球發光、星塵聚合。占卜系統準備中，之後從這裡進入。' }, tip: '發光、星塵聚合。占卜準備中。', focus: 4.4 }
];

export async function buildRoom(ctx, cfg) {
  const { W3D, T, stage, root, rs, audio } = ctx, Q = W3D.Q, tw = W3D.anim.tween, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const BASE = '../assets/models/space/' + cfg.dir + '/';
  const trace = ctx.q.get('trace'), T0 = performance.now(), tr = (m) => { if (trace) console.log('[space:' + cfg.id + ']', m, Math.round(performance.now() - T0)); };
  const GL = (cfg.shell ? [] : ['wall_a', 'wall_b', 'wall_c', 'floor', 'rug']).concat(['sofa', 'coffee_table', 'desk', 'chair', 'wardrobe', 'cabinet', 'tv_console', 'vanity', 'stool', 'kitchen', 'phone', 'diary', 'radio', 'crystal', 'wallet', 'camera', 'console', 'easel', 'mailbox', 'toybox', 'petbed', 'toys']).concat(cfg.shell ? [].concat(cfg.shell.walls.map((w) => w.glb), cfg.shell.floor || 'floor', cfg.shell.rug || [], (cfg.shell.statics || []).map((x) => x.glb)) : []).concat(cfg.glbs || []);
  GL.forEach((n) => { W3D.assets.model(BASE + n + '.glb').catch(() => {}); });
  const baker = createBaker(W3D), dmk = cfg.decorMats || {}, keepArch = new Set([].concat(dmk.wall || [], dmk.frame || [], dmk.floor || []));
  const table = cfg.mats(W3D, T), CANON = cfg.canon || {}, matCache = new Map(), wallCache = new Map(), floorCache = new Map(), screens = {};
  const NO_MERGE = /(door|lid|flap|cover|knob|lens|cart|screen|flag|bell|core|glass|canvas|board|mirror|lamp|flow|fire|petal|_l\d|curtain|rod|star|ball|drip|choc|gift|sculpt|orb|fluid|card|letter|record|toy)/i;
  const stubs = new Map(), stub = (n) => { if (!stubs.has(n)) { const m = new T.MeshStandardMaterial(); m.name = n; stubs.set(n, m); } return stubs.get(n); };
  /** 載入一個 GLB：材質名稱正規化（canon）＋這件家具自己的換色（tint）→ 換成引擎材質 → 依材質家族合併（opts.scope：'furn'｜'arch'）。 */
  async function ld(name, cache, merge = true, opts = {}) {
    const m = await loadModel(W3D, BASE + name + '.glb'), tint = opts.tint || null;
    m.traverse((o) => { if (!o.isMesh || !o.material) return; const n0 = o.material.name, n1 = (tint && tint[n0]) || CANON[n0] || n0; if (n1 !== n0) o.material = stub(n1); o.userData.mn = n1; });
    W3D.assets.applyMaterials(m, table, { cache: cache || matCache });
    if (merge) baker.bake(m, Object.assign({ noMerge: NO_MERGE, keep: opts.scope === 'arch' ? keepArch : undefined, scope: opts.scope || 'furn', foldKinds: opts.scope === 'arch' ? undefined : FOLD_FURN, deep: opts.scope === 'arch' }, opts.bake || {}));
    m.traverse((o) => {
      if (!o.isMesh) return;
      if (o.userData.mn && o.userData.mn.indexOf('canvas_') === 0) {
        const kind = /DeskPc/.test(o.name) ? 'desk' : /Tv/.test(o.name) ? 'tv' : /Phone/.test(o.name) ? 'phone' : /Console/.test(o.name) ? 'console' : /Radio/.test(o.name) ? 'dial' : /Easel/.test(o.name) ? 'easel' : null;
        if (kind) { screens[kind] = screens[kind] || makeScreenFor(kind); o.material = screens[kind].mat; o.castShadow = false; o.userData.screen = kind; }
      }
    });
    return m;
  }
  let makeScreenFor = null;
  { const mod = await import('./space-mats.js'); makeScreenFor = (kind) => mod.makeScreen(T, kind, cfg.screen); }
  tr('mats');

  // —— 窗外 —— //
  const outside = cfg.outside ? await cfg.outside({ ctx, W3D, T, root, ld, Q, baker }) : null; tr('outside');
  stage.setEnv(cfg.env || 'gallery', { intensity: cfg.envIntensity == null ? 0.8 : cfg.envIntensity });
  const FG = cfg.fog || { day: '#101820', night: '#05070c', d: 0.006, dn: 0.004 };
  stage.fog(FG.day, FG.d); const fog = stage.scene.fog;
  // —— 燈光 —— //
  const LC = cfg.light, L = {};
  L.fill = W3D.light.fill(LC.fillCfg || { sky: '#cfd8ff', ground: '#222233', intensity: 0.7 }); root.add(L.fill);
  L.sun = W3D.light.key(Object.assign({ pos: [5, 15, 7], target: [0, 0, 0], intensity: 2.4, area: 7.2 }, LC.sunCfg || {})); root.add(L.sun, L.sun.target);
  L.spot = W3D.light.spot(Object.assign({ pos: [1.5, 13, 5], target: [0, 0, 0], intensity: 22, angle: 0.4, penumbra: 0.95, far: 30, shadow: false }, LC.spotCfg || {})); root.add(L.spot, L.spot.target);
  const pts = {}, ptCfg = LC.points || {};
  for (const k in ptCfg) { const c = ptCfg[k]; pts[k] = W3D.light.point({ pos: c.pos, color: c.color, intensity: c.intensity, distance: c.distance }); root.add(pts[k]); }
  const lightBase = Object.assign({ fill: LC.fill || 0.8, sun: LC.sun || 2.0, spot: LC.spot || 12 }, Object.fromEntries(Object.keys(ptCfg).map((k) => [k, ptCfg[k].base || ptCfg[k].intensity])));
  const ptPrio = LC.prio || Object.keys(ptCfg);
  function lightBudget() { const n = W3D.Q.lights; ptPrio.forEach((k, i) => { if (pts[k]) pts[k].visible = i < (n >= 8 ? 9 : n >= 5 ? 4 : 2); }); }
  lightBudget(); tr('lights');

  // —— 建築 —— //
  const arch = new T.Group(); arch.name = 'arch'; root.add(arch);
  const walls = [];
  async function wall(glb, pos, ry, n, id) {
    const m = await ld(glb, wallCache, true, { scope: 'arch', bake: { foldKinds: FOLD_WALL } }); const g = new T.Group(); g.add(m); g.position.set(pos[0], pos[1], pos[2]); g.rotation.y = ry; g.userData.noPick = true; g.name = 'wall:' + id; arch.add(g);
    const detail = [];   // 牆降下來時（剖面）只留牆體與線板，玻璃、燈、掛飾先藏起來（壓扁了不好看，也省 draw call）
    m.traverse((o) => { if (o.isMesh) { o.userData.noPick = true; if (o.material && (o.material.transmission > 0 || o.material.transparent)) o.castShadow = false; if (!keepArch.has(o.userData.mn) && !/door/i.test(o.name + (o.parent ? o.parent.name : ''))) detail.push(o); } });
    const w = { group: g, n: [n[0], n[1], 0.1], id, mdl: m, detail }; walls.push(w); return w;
  }
  const SH = cfg.shell, statics = []; let wl = null, occGrid = null, staticsRaw = null;
  const BOUNDS = cfg.bounds || { minX: -3.58, maxX: 3.58, minZ: -2.88, maxZ: 2.88 }, level = (x, z) => (cfg.levelAt ? cfg.levelAt(x, z) : 0);
  let floor, rug;
  if (SH) {   // 房間自己的建築：牆、地板、地毯與預先合併的靜態擺設（Blender 腳本 tools/blender/space/<房間>/arch.py）
    for (const w of SH.walls) { const x = await wall(w.glb, w.pos, w.ry, w.n, w.id); if (w.id === (SH.door && SH.door.wall)) wl = x; if (w.nz != null) x.n[2] = w.nz; }
    // 地板、地毯、靜態擺設都不會動：放進同一個群組再跨模型合併（同一種材質、同一個家族各只剩一個 mesh）
    const ground = new T.Group(); ground.name = 'ground'; arch.add(ground);
    const fm = await ld(SH.floor || 'floor', wallCache, false); ground.add(fm);
    rug = SH.rug ? await ld(SH.rug, wallCache, false) : new T.Group(); rug.position.set(...(SH.rugAt || [0, 0.012, 0])); if (SH.rugRy) rug.rotation.y = SH.rugRy; ground.add(rug);
    for (const s of SH.statics || []) { const m = await ld(s.glb, wallCache, false); if (s.pos) m.position.set(...s.pos); if (s.ry) m.rotation.y = s.ry; ground.add(m); statics.push(m); }
    ground.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.userData.noPick = true; o.castShadow = false; } });
    staticsRaw = statics.map((m) => m.clone(true));   // 合併之後就分不出哪些是擺設了：先留一份（幾何共用），家具都建好之後拿來量「哪些地板被擺設佔住」
    baker.bake(ground, { noMerge: NO_MERGE, keep: keepArch, scope: 'arch', foldKinds: FOLD_DECO, deep: true });
    floor = ground;
  } else {
  await wall('wall_a', [0, 0, -3.12], 0, [0, -1], 'back');
  await wall('wall_a', [0, 0.003, 3.12], PI, [0, 1], 'front');
  wl = await wall('wall_c', [-3.82, 0.003, 0], PI / 2, [-1, 0], 'left');
  await wall('wall_b', [3.82, 0.003, 0], -PI / 2, [1, 0], 'right');
  floor = await ld('floor', floorCache); floor.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.userData.noPick = true; o.castShadow = false; } }); arch.add(floor);
  rug = await ld('rug'); rug.position.set(...(cfg.rugAt || [-0.3, 0.012, -0.8])); rug.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.userData.noPick = true; } }); arch.add(rug);
  }
  const floorPick = new T.Mesh(new T.PlaneGeometry(7.4, 6), new T.MeshBasicMaterial({ visible: false })); floorPick.rotation.x = -PI / 2; floorPick.position.y = 0.02; root.add(floorPick);
  const roof = new T.Group(); roof.position.y = 3.2; roof.visible = false; roof.userData.noPick = true; arch.add(roof);
  if (cfg.roofGable) {   // 山形屋頂（閣樓小屋）：兩片斜玻璃＋脊樑與簷樑
    const g = cfg.roofGable, tint = new T.Color(cfg.roofTint || '#e8f0ff'), ang = Math.atan2(g.ridge - g.eave, g.half), L = Math.hypot(g.half, g.ridge - g.eave), yc = (g.ridge + g.eave) / 2 - 3.2;
    const gm = new T.MeshPhysicalMaterial({ color: tint, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.22, envMapIntensity: 1.6, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false, side: T.DoubleSide, forceSinglePass: true });
    const rib = new T.MeshStandardMaterial({ color: cfg.roofRib || '#d9b86a', metalness: 0.5, roughness: 0.35, emissive: new T.Color(cfg.roofRib || '#d9b86a'), emissiveIntensity: 0.3 });
    const panes = [], bars = [];   // 兩片玻璃一個 mesh、所有樑一個 mesh：開屋頂只多 2 個 draw call
    for (const sd of [-1, 1]) { panes.push({ size: [L, 0.03, 6.4], pos: [sd * g.half / 2, yc, 0], rz: -sd * ang });
      for (const zz of [-3.2, 3.2, 0]) bars.push({ size: [L, 0.06, 0.06], pos: [sd * g.half / 2, yc + 0.03, zz], rz: -sd * ang });
      bars.push({ size: [0.06, 0.06, 6.4], pos: [sd * g.half, g.eave - 3.2, 0] }); }
    bars.push({ size: [0.1, 0.1, 6.4], pos: [0, g.ridge - 3.2, 0] });
    const pm = mergeBoxes(T, panes, gm); pm.renderOrder = 4; roof.add(pm, mergeBoxes(T, bars, rib));
  } else { // 透明屋頂：半透明玻璃面板＋細銅框＋邊緣亮線，正中一道脊樑
    const tint = new T.Color(cfg.roofTint || '#e8f0ff');
    const gl = new T.Mesh(new T.BoxGeometry(7.6, 0.03, 6.3), new T.MeshPhysicalMaterial({ color: tint, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.2, envMapIntensity: 1.6, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false, side: T.DoubleSide, forceSinglePass: true })); gl.userData.noPick = true; gl.renderOrder = 4; roof.add(gl);
    const rib = new T.MeshStandardMaterial({ color: cfg.roofRib || '#d9b86a', metalness: 0.5, roughness: 0.35, emissive: new T.Color(cfg.roofRib || '#d9b86a'), emissiveIntensity: 0.3 });
    const bars = [], bar = (w, h, d, x, z) => bars.push({ size: [w, h, d], pos: [x, 0.03, z] });
    bar(7.7, 0.06, 0.06, 0, 3.15); bar(7.7, 0.06, 0.06, 0, -3.15); bar(0.06, 0.06, 6.3, 3.8, 0); bar(0.06, 0.06, 6.3, -3.8, 0);
    bar(0.04, 0.05, 6.3, 0, 0); bar(7.6, 0.04, 0.04, 0, 0); bar(0.03, 0.04, 6.3, -1.9, 0); bar(0.03, 0.04, 6.3, 1.9, 0);
    roof.add(mergeBoxes(T, bars, rib)); }   // 樑併成一個 mesh
  if (cfg.dust !== false) { const dz = W3D.fx.dust(Math.round(120 * Math.max(0.5, Q.density)), [7, 3.4, 5.8], Object.assign({ color: '#fff', size: 0.03, opacity: 0.4 }, cfg.dust || {})); dz.position.set(0, 1.7, 0); dz.userData.noPick = true; root.add(dz); }
  tr('arch');

  // —— 家具 —— //
  const fu = [], byId = {}, supportsAll = [];
  const rel = (p, lx, ly, lz) => { const c = Math.cos(p.ry || 0), s = Math.sin(p.ry || 0); return { x: p.x + lx * c + lz * s, y: ly, z: p.z - lx * s + lz * c }; };
  const merge = (d) => {
    const o = Object.assign({}, d, { name: (cfg.names && cfg.names[d.id]) || d.name, tip: (cfg.tips && cfg.tips[d.id]) || d.tip, home: d.home && cfg.home && cfg.home[d.id] ? Object.assign({}, d.home, cfg.home[d.id]) : d.home, at: d.at && cfg.at && cfg.at[d.id] ? cfg.at[d.id] : d.at, on: (cfg.on && cfg.on[d.id]) || d.on, ry: cfg.ry && cfg.ry[d.id] != null ? cfg.ry[d.id] : d.ry });
    const k = cfg.scale && cfg.scale[d.id];   // 各房間自己的比例（相對這件家具原本的大小）
    if (k != null && k !== 1) { o.scale = (d.scale || 1) * k; if (d.fp) o.fp = [d.fp[0] * k, d.fp[1] * k]; if (d.top) o.top = Object.assign({}, d.top, { y: d.top.y * k }); }
    return o;
  };
  const drop = new Set(cfg.drop || []);
  const D = D0.filter((d) => !drop.has(d.id)).map(merge).concat((cfg.heroes || []).map(merge)), S = S0.filter((d) => !drop.has(d.id)).map(merge).concat((cfg.surfaces || []).map(merge));
  const resolve = (d) => { if (!d.on) return d.home; const p = byId[d.on]; const pr = p.home, ps = (p.def && p.def.scale) || 1; const o = rel(pr, d.at[0] * (p.kScale || 1), 0, d.at[2] * (p.kScale || 1)); return { x: o.x, z: o.z, y: (p.topY || 0) + level(pr.x, pr.z) + (d.lift || 0), ry: (pr.ry || 0) + d.ry, on: d.on }; };
  const skipped = [];   // 沒載到的家具（網路不穩）：跳過那一件，房間照開
  for (const d of D) {
    let m; try { m = await ld(d.glb, null, true, { tint: cfg.tint && cfg.tint[d.id] }); } catch (e) { console.warn('[space] 家具沒載到', d.id, e); skipped.push(d.id); continue; }
    const g = new T.Group(); g.name = 'f:' + d.id; g.add(m); g.scale.setScalar(d.scale || 1); root.add(g);
    if (d.shift) m.position.set(...d.shift);   // 模型的中心不在原點（寵物窩後半的小屋）：移到佔地的正中央，才不會伸進牆裡
    const f = { id: d.id, name: d.name, kind: d.kind, fixed: !!d.fixed, group: g, footprint: d.fp, home: d.home, app: d.app, tip: d.tip, focusDist: d.focus, mdl: m, def: d, kScale: (cfg.scale && cfg.scale[d.id]) || 1 };
    if (d.top) {
      const geo = d.top.r ? new T.CircleGeometry(d.top.r, 20) : new T.PlaneGeometry(d.top.w, d.top.d);
      const sup = new T.Mesh(geo, new T.MeshBasicMaterial({ visible: false })); sup.rotation.x = -PI / 2; sup.position.set(d.top.cx || 0, d.top.y / (d.scale || 1), d.top.cz || 0); sup.userData.owner = d.id; sup.userData.noReflect = true; g.add(sup); supportsAll.push(sup); f.topY = d.top.y;
    }
    byId[d.id] = f; fu.push(f);
  }
  for (const d of S) {
    if (d.on && !byId[d.on]) { skipped.push(d.id); continue; }
    let m; try { m = await ld(d.glb, null, true, { tint: cfg.tint && cfg.tint[d.id], bake: { flat: true } }); } catch (e) { console.warn('[space] 小物沒載到', d.id, e); skipped.push(d.id); continue; }
    const g = new T.Group(); g.name = 'f:' + d.id; g.add(m); g.scale.setScalar(d.scale); root.add(g);
    const f = { id: d.id, name: d.name, kind: 'surface', group: g, footprint: [0.4 * d.scale / 2.4, 0.4 * d.scale / 2.4], home: null, app: d.app, tip: d.tip, focusDist: d.focus, mdl: m, def: d };
    f.home = resolve(d); byId[d.id] = f; fu.push(f);
    m.traverse((o) => { if (o.isMesh && o.userData.screen) o.userData.sup = true; });
  }
  fu.forEach((f) => { if (f.kind === 'surface') { f.group.traverse((o) => { if (o.isMesh) o.castShadow = false; }); f.home = resolve(f.def); } });
  walls.forEach((w) => w.mdl.traverse((o) => { if (o.isMesh) o.castShadow = false; }));
  rug.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  const shadowLite = (list) => shadowOne(T, list, NO_MERGE); shadowLite(fu);   // 陰影：每件大家具只留一個投影的 mesh（整間房最多 8 個）
  tr('furniture');

  // —— 固定物：窗、門 —— //
  const win = new T.Group(); win.name = 'f:window'; root.add(win);
  { const wc = (SH && SH.window) || { pos: [-0.9, 1.95, -2.9], size: [2.6, 1.9] }; const pm = new T.Mesh(new T.PlaneGeometry(wc.size[0], wc.size[1]), new T.MeshBasicMaterial({ visible: false })); pm.position.set(...wc.pos); if (wc.ry) pm.rotation.y = wc.ry; win.add(pm); }
  fu.push({ id: 'window', name: cfg.windowName || '窗戶', kind: 'fixed', fixed: true, group: win, footprint: [0, 0], home: { x: 0, y: 0, z: 0, ry: 0 }, tip: '點一下，換天氣與時間。', focusDist: 9, act: async () => { ctx.openWeather && ctx.openWeather(); return false; } });
  const doorG = new T.Group(); doorG.name = 'f:door'; root.add(doorG);
  { const dc = (SH && SH.door) || { pos: [-3.66, 1.05, 0.9], size: [0.3, 2.2, 1.2] }; const pm = new T.Mesh(new T.BoxGeometry(...dc.size), new T.MeshBasicMaterial({ visible: false })); pm.position.set(...dc.pos); doorG.add(pm); }
  const doorLeaf = wl && wl.mdl.getObjectByName((SH && SH.door && SH.door.leaf) || 'SM_WallC_door');
  fu.push({ id: 'door', name: '門', kind: 'fixed', fixed: true, group: doorG, footprint: [0, 0], home: { x: 0, y: 0, z: 0, ry: 0 }, tip: '點一下，去別的主題房間。', focusDist: 8,
    act: async () => { if (doorLeaf) { tw(doorLeaf.rotation, { y: 1.5 }, 700, { ease: 'out' }); audio && audio.sfx('door'); await sleep(750); } ctx.openRooms && ctx.openRooms(); if (doorLeaf) setTimeout(() => tw(doorLeaf.rotation, { y: 0 }, 600, { ease: 'out' }), 1400); return false; } });
  fu.forEach((f) => { byId[f.id] = f; });
  if (staticsRaw && staticsRaw.length) {
    const rects = fu.filter((f) => f.kind === 'floor' && f.home).map((f) => { const w = f.footprint[0] / 2, d = f.footprint[1] / 2, c = Math.abs(Math.cos(f.home.ry || 0)), sn = Math.abs(Math.sin(f.home.ry || 0)); return { x: f.home.x, z: f.home.z, hx: c * w + sn * d, hz: sn * w + c * d }; });
    try { occGrid = occupancy(T, staticsRaw, BOUNDS, rects, { level }); } catch (e) { occGrid = null; } staticsRaw = null;
  }

  // —— 螢幕 —— //
  const scrOn = {};
  function screenOn(kind, secs = 14) { const s = screens[kind]; if (!s) return; scrOn[kind] = secs; tw(s.mat, { emissiveIntensity: 1.25 }, 300, { ease: 'out' }); }
  for (const k in screens) screens[k].mat.emissiveIntensity = 0.5;
  function stepScreens(dt, t) {
    for (const k in scrOn) {
      scrOn[k] -= dt; const s = screens[k]; if (!s) continue;
      if (scrOn[k] > 0) { s._acc = (s._acc || 0) + dt; if (s._acc > (k === 'tv' || k === 'console' ? 0.1 : 0.4)) { s._acc = 0; s.redraw(t, s.st); } }
      else { delete scrOn[k]; tw(s.mat, { emissiveIntensity: 0.5 }, 700, { ease: 'out' }); s.redraw(0, s.st); }
    }
  }

  // —— 工具 —— //
  const node = (f, n) => f.mdl.getObjectByName(n);
  const pop = async (f, h = 0.12) => { const y0 = f.group.position.y; await tw(f.group.position, { y: y0 + h }, 200, { ease: 'out' }); tw(f.group.position, { y: y0 }, 400, { ease: 'outBack' }); };
  const dust = new T.Group(); dust.userData.noPick = true; root.add(dust);
  const dotTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
  const puffs = [];
  function puff(pos, color, n = 8, rise = 0.9, life = 1.6, size = 0.28) {
    for (let i = 0; i < n; i++) { const sp = new T.Sprite(new T.SpriteMaterial({ map: dotTex, color, transparent: true, opacity: 0, depthWrite: false })); sp.position.copy(pos); sp.scale.setScalar(size * 0.4); sp.userData.noPick = true; dust.add(sp); puffs.push({ sp, t: -i * 0.12, life, rise, x: (Math.random() - 0.5) * 0.3, z: (Math.random() - 0.5) * 0.3, size }); }
  }
  function stepPuffs(dt) { for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.t += dt; if (p.t < 0) continue; const k = p.t / p.life; if (k >= 1) { dust.remove(p.sp); p.sp.material.dispose(); puffs.splice(i, 1); continue; } p.sp.position.y += dt * p.rise / p.life; p.sp.position.x += p.x * dt; p.sp.position.z += p.z * dt; p.sp.scale.setScalar(p.size * (0.4 + k * 1.1)); p.sp.material.opacity = Math.sin(k * PI) * 0.5; } }
  const wp = (f, ox = 0, oy = 0, oz = 0) => f.group.localToWorld(new T.Vector3(ox, oy, oz));
  let aw = 1, night = 0, wxs = null, roofOn = false, vanBoost = 0, calm = false;
  const mats2 = { paper: () => W3D.mat.paper({ color: '#fffdf2' }) };
  const env = { ctx, W3D, T, root, stage, rs, audio, level, baker, tw, sleep, node, pop, puff, wp, puffs, dotTex, dust, screens, screenOn, scrOn, L, pts, lightBase, fu, byId, ld, table, arch, walls, floor, rug, roof, cfg, say: ctx.say, stat: ctx.stat, focusOn: ctx.focusOn, outside, base: BASE, get aw() { return aw; }, get night() { return night; }, get wx() { return wxs; }, get calm() { return calm; }, vanBoost: (v) => { vanBoost = v; } };

  // —— 各家具的互動動畫（節點名稱由 furn.py 決定） —— //
  const ACT = {
    async desk(f) { f.rest = () => {}; const s = screens.desk; s.st.t = 0; screenOn('desk', 16); s.redraw(0); tw(f.group.position, { y: 0.05 }, 150, { ease: 'out' }).then(() => tw(f.group.position, { y: 0 }, 320, { ease: 'outBack' })); await ctx.focusOn(f, { dist: 6 }); await sleep(250); },
    async phone(f) { screenOn('phone', 16); screens.phone.redraw(0); pop(f, 0.16); await ctx.focusOn(f, { dist: 4.4 }); await sleep(250); },
    async diary(f) { const c = node(f, 'SM_Diary_cover'); c && tw(c.rotation, { z: 2.75 }, 700, { ease: 'out' }); f.rest = () => c && tw(c.rotation, { z: 0 }, 500, { ease: 'out' }); await ctx.focusOn(f, { dist: 4.2 }); await sleep(450); },
    async radio(f) { const k1 = node(f, 'SM_Radio_knob1'), k2 = node(f, 'SM_Radio_knob2'); k1 && tw(k1.rotation, { z: -2.2 }, 520, { ease: 'out' }); k2 && tw(k2.rotation, { z: 1.5 }, 700, { ease: 'out' });
      const s = screens.dial; if (s) { s.st.on = true; s.st.tune = 0.64; s.redraw(0); }
      const s0 = f.def.scale || 1; tw(f.group.scale, s0 * 1.06, 130, { ease: 'out' }).then(() => tw(f.group.scale, s0, 380, { ease: 'outBack' }));
      f.rest = () => { k1 && tw(k1.rotation, { z: 0 }, 500); k2 && tw(k2.rotation, { z: 0 }, 500); if (s) { s.st.on = !!(audio && audio.radioOn); s.st.tune = 0.35; s.redraw(0); } };
      await ctx.focusOn(f, { dist: 4.2 }); await sleep(350); },
    async console(f) { const c = node(f, 'SM_Console_cart'); screenOn('console', 16); c && tw(c.position, { y: 0.088 }, 380, { ease: 'in' }); pop(f, 0.05); await ctx.focusOn(f, { dist: 4.6 }); await sleep(300); f.rest = () => c && tw(c.position, { y: 0.125 }, 300); },
    async camera(f) { const l = node(f, 'SM_Camera_lens'); l && tw(l.position, { z: 0.05 }, 280, { ease: 'out' }).then(() => { l && tw(l.position, { z: 0 }, 500, { ease: 'out' }); }); const fl = new T.PointLight('#ffffff', 40, 8); fl.position.copy(wp(f, 0, 0.1, 0.2)); root.add(fl); setTimeout(() => { root.remove(fl); }, 140); audio && audio.sfx('shutter'); await ctx.focusOn(f, { dist: 4.4 }); await sleep(200); },
    async wallet(f) { const fl = node(f, 'SM_Wallet_flap'); fl && tw(fl.rotation, { x: -2.2 }, 450, { ease: 'out' }); f.rest = () => fl && tw(fl.rotation, { x: 0 }, 400); pop(f, 0.08); audio && audio.sfx('chime'); await ctx.focusOn(f, { dist: 4.2 }); await sleep(350); },
    async wardrobe(f) { const dl = node(f, 'SM_Wardrobe_doorL'), dr = node(f, 'SM_Wardrobe_doorR'); dl && tw(dl.rotation, { y: -1.9 }, 700, { ease: 'out' }); dr && tw(dr.rotation, { y: 1.9 }, 700, { ease: 'out' }); f.rest = () => { dl && tw(dl.rotation, { y: 0 }, 600); dr && tw(dr.rotation, { y: 0 }, 600); f.cloth && f.cloth.forEach((c) => tw(c.position, { x: c.userData.x0 }, 400)); };
      if (!f.cloth) { f.cloth = []; const cols = cfg.clothCols || ['#ff8e84', '#4fd1c5', '#f6e7c8', '#5a8cff', '#c9a7ff', '#ffd27a'];
        const geo = [0, 1].map((k) => { const sh = new T.Shape(); if (k === 0) { sh.moveTo(-0.07, 0); [[-0.17, -0.04], [-0.21, -0.22], [-0.15, -0.25], [-0.12, -0.14], [-0.12, -0.62], [0.12, -0.62], [0.12, -0.14], [0.15, -0.25], [0.21, -0.22], [0.17, -0.04], [0.07, 0]].forEach((q) => sh.lineTo(q[0], q[1])); } else { sh.moveTo(-0.06, 0); [[-0.1, -0.05], [-0.09, -0.3], [-0.21, -0.74], [0.21, -0.74], [0.09, -0.3], [0.1, -0.05], [0.06, 0]].forEach((q) => sh.lineTo(q[0], q[1])); } return new T.ShapeGeometry(sh); });
        for (let i = 0; i < 6; i++) { const sh = new T.Mesh(geo[i % 2], new T.MeshStandardMaterial({ color: cols[i], roughness: 0.85, side: T.DoubleSide })); const so = node(f, 'SOCKET_hanger' + i); const p = so ? so.position.clone() : new T.Vector3(-0.6 + i * 0.24, 2.04, 0); sh.position.set(p.x, p.y, p.z); sh.rotation.y = (i % 2 ? -1 : 1) * 0.12; sh.userData.x0 = sh.position.x; sh.userData.noPick = true; f.mdl.add(sh); f.cloth.push(sh); } }
      f.cloth.forEach((c, i) => { setTimeout(() => tw(c.position, { x: c.userData.x0 + 0.06 }, 300, { ease: 'out' }).then(() => tw(c.position, { x: c.userData.x0 - 0.04 }, 400, { ease: 'inOut' })), i * 90); });
      await ctx.focusOn(f, { dist: 7 }); await sleep(450); },
    async cabinet(f) { const d = node(f, 'SM_Cabinet_door'); d && tw(d.rotation, { y: -1.9 }, 700, { ease: 'out' }); f.rest = () => d && tw(d.rotation, { y: 0 }, 600); puff(wp(f, 0, 1.2, 0.1), cfg.puffCol || '#ffffff', 6, 0.4, 1.4, 0.2); await ctx.focusOn(f, { dist: 7 }); await sleep(450); },
    async tv(f) { screenOn('tv', 16); screens.tv.redraw(0); await ctx.focusOn(f, { dist: 7 }); await sleep(300); },
    async kitchen(f) { const lid = node(f, 'SM_Kitchen_lid'); if (lid) { lid.userData.y0 = lid.userData.y0 == null ? lid.position.y : lid.userData.y0; tw(lid.position, { y: lid.userData.y0 + 0.22 }, 380, { ease: 'out' }); tw(lid.rotation, { z: 0.35 }, 380, { ease: 'out' }); } puff(wp(f, 0.45, 1.25, 0.02), '#ffffff', 10, 1.0, 1.8, 0.3); f.rest = () => { if (lid) { tw(lid.rotation, { z: 0 }, 400); tw(lid.position, { y: lid.userData.y0 }, 400); } f.food && f.food.forEach((o) => { o.visible = false; }); };
      if (!f.food) { f.food = []; const mk = (g, m, x, z) => { const o = new T.Mesh(g, m); o.position.set(x, 0.97, z); o.visible = false; o.userData.noPick = true; f.mdl.add(o); f.food.push(o); }; const fc = cfg.foodCols || ['#ff7f73', '#fff', '#2bb5ad', '#e3b65a']; mk(new T.SphereGeometry(0.06, 14, 10), W3D.mat.ceramic({ color: fc[0] }), -0.1, -0.05); mk(new T.SphereGeometry(0.05, 14, 10), W3D.mat.pearl({ color: fc[1] }), 0.05, 0.05); mk(new T.ConeGeometry(0.05, 0.14, 10), W3D.mat.ceramic({ color: fc[2] }), 0.2, -0.02); mk(new T.TorusGeometry(0.05, 0.02, 8, 16), W3D.mat.gold({ color: fc[3] }), -0.3, 0.05); }
      f.food.forEach((o, i) => { o.visible = true; o.scale.setScalar(0.01); o.position.y = 0.97; setTimeout(() => { tw(o.scale, 1.4, 360, { ease: 'outBack' }); tw(o.position, { y: 1.12 }, 360, { ease: 'out' }).then(() => tw(o.position, { y: 1.0 }, 300, { ease: 'in' })); }, i * 110); });
      await ctx.focusOn(f, { dist: 7 }); await sleep(500); },
    async vanity(f) { const m = node(f, 'SM_Vanity_mirror'); if (m && m.material && m.material.emissive) { const mt = m.material; mt.emissive.set(cfg.mirrorGlow || '#fff1dc'); tw(mt, { emissiveIntensity: 1.2 }, 300); setTimeout(() => tw(mt, { emissiveIntensity: 0.1 }, 900), 1200); } vanBoost = 1; setTimeout(() => { vanBoost = 0; }, 1500); await ctx.focusOn(f, { dist: 6 }); await sleep(350); },
    async crystal(f) { glowBall(f); await ctx.focusOn(f, { dist: 4.4 }); await sleep(900); },
    async easel(f) { const cv = node(f, 'SM_Easel_canvas'), bd = node(f, 'SM_Easel_board'); screenOn('easel', 6); [cv, bd].forEach((o) => { if (o) { o.scale.y = 0.02; tw(o.scale, { y: 1 }, 800, { ease: 'outBack' }); } }); await ctx.focusOn(f, { dist: 6.5 }); await sleep(600); },
    async mailbox(f) { const fl = node(f, 'SM_Mailbox_flag'); if (fl) { fl.rotation.z = -1.5; tw(fl.rotation, { z: 0 }, 500, { ease: 'outBack' }); } f.rest = () => fl && tw(fl.rotation, { z: -1.5 }, 500);
      const env2 = new T.Mesh(new T.BoxGeometry(0.22, 0.01, 0.15), mats2.paper()); env2.userData.noPick = true; const sp = wp(f, 0, 1.3, -0.22); env2.position.copy(sp); env2.scale.setScalar(0.01); root.add(env2);
      tw(env2.scale, 1, 250, { ease: 'out' }); tw(env2.position, [sp.x, sp.y + 0.55, sp.z - 0.1], 700, { ease: 'out' }); tw(env2.rotation, { y: 0.5, x: -0.4 }, 700, { ease: 'out' }); setTimeout(() => { tw(env2.scale, 0.01, 300); setTimeout(() => { root.remove(env2); env2.geometry.dispose(); }, 340); }, 1100);
      audio && audio.sfx('chime'); ctx.stat && ctx.stat('letters'); await ctx.focusOn(f, { dist: 6 }); await sleep(500); },
    async toybox(f) { const lid = node(f, 'SM_Toybox_lid'); lid && tw(lid.rotation, { x: -1.95 }, 600, { ease: 'out' }); f.rest = () => { lid && tw(lid.rotation, { x: 0 }, 500); f.toys && f.toys.forEach((o) => { o.visible = false; }); };
      if (!f.toys) { f.toys = []; const tm = await ld('toys'); ['SM_Toy_a', 'SM_Toy_b', 'SM_Toy_c'].forEach((n) => { const o = tm.getObjectByName(n); if (o) { const g = new T.Group(); g.add(o); g.visible = false; g.userData.noPick = true; g.scale.setScalar(1.8); f.mdl.add(g); f.toys.push(g); } }); }
      f.toys.forEach((g, i) => { g.visible = true; g.position.set(0, 0.45, 0); g.scale.setScalar(0.01); setTimeout(() => { tw(g.scale, 1.8, 250, { ease: 'out' }); const tx = (i - 1) * 0.42; tw(g.position, [tx * 0.5, 1.2, 0.0], 380, { ease: 'out' }).then(() => tw(g.position, [tx, 0.46, 0.22 * (i % 2 ? 1 : -1)], 520, { ease: 'in' })); tw(g.rotation, { y: 6.28 * (i + 1), x: 0.4 }, 900, { ease: 'out' }); }, 250 + i * 160); });
      audio && audio.sfx('plop'); await ctx.focusOn(f, { dist: 6 }); await sleep(900); },
    async petbed(f) { const lid = node(f, 'SM_Petbed_lid'); lid && tw(lid.rotation, { x: -1.0 }, 700, { ease: 'out' }); f.rest = () => { lid && tw(lid.rotation, { x: 0 }, 600); }; showPet(f); await ctx.focusOn(f, { dist: 6 }); await sleep(700); }
  };
  env.ACT = ACT;
  // 水晶球星塵
  const dustN = 70, dgeo = new T.BufferGeometry(), dpos = new Float32Array(dustN * 3), dseed = [];
  for (let i = 0; i < dustN; i++) { const a = Math.random() * 6.28, b = Math.acos(2 * Math.random() - 1), r = 0.1 + Math.random() * 0.1; dseed.push({ a, b, r, ph: Math.random() }); }
  dgeo.setAttribute('position', new T.BufferAttribute(dpos, 3));
  const star = new T.Points(dgeo, new T.PointsMaterial({ map: dotTex, color: cfg.starCol || '#cfe8ff', size: 0.03, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending })); star.frustumCulled = false; star.userData.noPick = true; star.visible = false;
  let ballT = -1;
  function glowBall(f) { ballT = 0; star.visible = true; f.group.add(star); star.position.set(0, 0.23, 0); star.scale.setScalar(1); audio && audio.sfx('chime'); }
  function stepBall(dt) {
    if (ballT < 0) return; ballT += dt; const k = ballT / 2.4; if (k >= 1) { ballT = -1; star.visible = false; star.material.opacity = 0; return; }
    const conv = Math.min(1, k * 1.5); const pa = dgeo.attributes.position;
    for (let i = 0; i < dustN; i++) { const s = dseed[i], rr = s.r * (1 - conv * 0.9) * (1 + Math.sin(ballT * 3 + i) * 0.1), a = s.a + ballT * (1.2 + s.ph); pa.setXYZ(i, Math.cos(a) * Math.sin(s.b) * rr * 1.1, Math.cos(s.b) * rr, Math.sin(a) * Math.sin(s.b) * rr * 1.1); }
    pa.needsUpdate = true; star.material.opacity = Math.sin(k * PI) * 0.95;
  }
  env.glowBall = glowBall;

  // —— 寵物（沿用 Pet 的資料；沒有寵物就不出現） —— //
  let petObj = null;
  const pd = ctx.pet.data && ctx.pet.data.pets && ctx.pet.data.pets.length ? (ctx.pet.data.pets.find((p) => p.id === ctx.pet.data.active) || ctx.pet.data.pets[0]) : null;
  if (pd && byId.petbed) {
    const pal = pd.pal || {}, pick = (...ks) => { for (const k of ks) if (typeof pal[k] === 'string' && /^#/.test(pal[k])) return pal[k]; const v = Object.values(pal).find((x) => typeof x === 'string' && /^#/.test(x)); return v || '#ffd6e6'; };
    const body = pick('body', 'main', 'a', 'c1', 'base'), g = new T.Group(); g.name = 'pet';
    const bm = W3D.mat.felt({ color: body, repeat: 3 });
    const b = new T.Mesh(new T.SphereGeometry(0.2, 24, 16), bm); b.scale.set(1, 0.9, 1); b.position.y = 0.18; g.add(b);
    for (const sx of [-1, 1]) { const ear = new T.Mesh(new T.ConeGeometry(0.07, 0.16, 12), bm); ear.position.set(sx * 0.12, 0.38, 0); ear.rotation.z = -sx * 0.25; g.add(ear); const eye = new T.Mesh(new T.SphereGeometry(0.026, 10, 8), new T.MeshStandardMaterial({ color: '#1a1030' })); eye.position.set(sx * 0.075, 0.23, 0.17); g.add(eye); const ch = new T.Mesh(new T.SphereGeometry(0.03, 10, 8), new T.MeshStandardMaterial({ color: '#ff9bb8', roughness: 0.9 })); ch.scale.set(1.2, 0.7, 0.5); ch.position.set(sx * 0.12, 0.17, 0.17); g.add(ch); }
    baker.bake(g, { flat: true });   // 身體＋耳朵、眼睛＋腮紅烘成一個 mesh
      g.scale.setScalar(1.3); g.visible = false; let petCast = false; g.traverse((o) => { o.userData.noPick = true; if (o.isMesh) { o.castShadow = !petCast; petCast = true; } }); root.add(g);
    petObj = { g, tx: 0, tz: 0, walking: false, name: pd.name || '寵物', phase: 0 };
    { const bh = byId.petbed.home; g.position.set(bh.x + 0.1, level(bh.x + 0.1, bh.z + 0.72), bh.z + 0.72); g.visible = true; }
  }
  function showPet(f) {
    if (!petObj) return; const g = petObj.g; const p = f.group.localToWorld(new T.Vector3(0, 0.15, -0.16)); g.position.copy(p); g.visible = true; g.scale.setScalar(0.01);
    tw(g.scale, 1.3, 450, { ease: 'outBack' }); tw(g.position, [p.x, p.y + 0.6, p.z + 0.2], 320, { ease: 'out' }).then(() => tw(g.position, [p.x, p.y + 0.12, p.z + 0.5], 380, { ease: 'in' }));
  }
  function stepPet(dt, t) {
    if (!petObj || !petObj.g.visible) return; const g = petObj.g;
    const gy = level(g.position.x, g.position.z);
    if (petObj.walking) { const dx = petObj.tx - g.position.x, dz = petObj.tz - g.position.z, d = Math.hypot(dx, dz); if (d < 0.08) { petObj.walking = false; } else { const v = Math.min(d, dt * 1.6); g.position.x += dx / d * v; g.position.z += dz / d * v; g.rotation.y = Math.atan2(dx, dz); petObj.phase += dt * 12; g.position.y = gy + Math.abs(Math.sin(petObj.phase)) * 0.14; } }
    else { g.position.y += (gy - g.position.y) * 0.2; g.scale.y = 1.3 * (1 + Math.sin(t * 2.2) * 0.02); }
  }

  // —— 專屬互動（房間自己的主角與家具動畫） —— //
  tr('before-setup');
  const extra = cfg.setup ? await cfg.setup(env) || {} : {};
  if (cfg.act) for (const k in cfg.act) { const fn = cfg.act[k]; if (byId[k]) { ACT[k] = (f) => fn(f, env); } }
  fu.forEach((f) => { if (ACT[f.id] && !f.actCustom) f.act = (c, ff) => ACT[f.id](ff); });
  if (extra.afterActs) extra.afterActs(ACT);
  tr('setup');

  // —— 裝修 —— //
  const dm = cfg.decorMats || {};
  function tweenColor(c, hex, quiet) { if (quiet) c.set(hex); else tw(c, hex, 450); }
  function applyDecor(rsx, quiet) {
    const pick = (list, id) => (list || []).find((x) => x.id === id) || (list || [])[0];
    const w = pick(cfg.decor.wall, rsx.wall), fl = pick(cfg.decor.floor, rsx.floor), fr = pick(cfg.decor.frame, rsx.frame);
    walls.forEach((x) => x.mdl.traverse((o) => {
      if (!o.isMesh || !o.material || !o.material.color) return;
      if (w && (dm.wall || []).indexOf(o.userData.mn) >= 0) tweenColor(o.material.color, w.css, quiet);
      if (fr && (dm.frame || []).indexOf(o.userData.mn) >= 0) tweenColor(o.material.color, fr.css, quiet);
    }));
    floor.traverse((o) => {
      if (!o.isMesh || !fl || (dm.floor || []).indexOf(o.userData.mn) < 0) return;
      if (fl.make) { if (o.userData.floorId !== fl.id) { o.material = fl._m || (fl._m = fl.make(W3D)); o.userData.floorId = fl.id; } }
      else if (o.material && o.material.color) tweenColor(o.material.color, fl.css, quiet);
    });
    if (extra.applyExtra) extra.applyExtra(rsx, quiet, (cfg.decor.extra || []).find((x) => x.id === rsx.extra) || (cfg.decor.extra || [])[0]);
    if (extra.onDecor) extra.onDecor(rsx, quiet, { w, fl, fr });
    if (!quiet) ctx.audio && ctx.audio.sfx('switch');
  }

  // —— 日夜・天氣 —— //
  const emis = []; fu.forEach((f) => { f.group.traverse((o) => { if (o.isMesh && o.userData.mn && /^emissive_/.test(o.userData.mn)) emis.push(o); }); });
  emis.forEach((o) => { if (o.material && o.material.emissiveIntensity != null) { const u = o.material.userData; if (u.ei0 == null) u.ei0 = o.material.emissiveIntensity; o.userData.ei0 = u.ei0; } });   // 原始亮度現在就記（同一支材質好幾件家具共用，等 update 才記會連乘成 0）
  const tmpC = new T.Color(), fogC = new T.Color(), fogN = new T.Color(FG.night), fogD = new T.Color(FG.day);
  const sunDay = new T.Color(LC.sunDay || '#ffffff'), sunNight = new T.Color(LC.sunNight || '#7c93ff');
  function update(dt, t, live, wx) {
    night = live.night; wxs = wx;
    const d = wx.dark, fl = wx.flash;
    L.sun.intensity = (lightBase.sun * (1 - night) + (LC.sunNightK == null ? 0.3 : LC.sunNightK) * night) * (1 - d * 0.7) * aw + fl * 4;
    L.sun.color.copy(sunDay).lerp(sunNight, night);
    L.fill.intensity = (lightBase.fill * (1 - night * (LC.fillNight == null ? 0.72 : LC.fillNight))) * (1 - d * 0.3) * (0.35 + 0.65 * aw) + fl * 1.2;
    L.spot.intensity = (lightBase.spot * (1 - night * 0.8)) * (1 - d * 0.6) * aw;
    const nb = (LC.nbDay == null ? 0.8 : LC.nbDay) + night * (LC.nbNight == null ? 1.2 : LC.nbNight);
    for (const k in pts) pts[k].intensity = lightBase[k] * nb * aw * (k === 'vanity' ? 1 + vanBoost * 3 : 1) * (extra.pointK ? extra.pointK(k) : 1);
    stage.scene.environmentIntensity = (cfg.envIntensity == null ? 0.8 : cfg.envIntensity) * (1 - night * (cfg.envNight == null ? 0.72 : cfg.envNight)) * (1 - d * 0.15);
    stage.exposure = ((cfg.exposure || 1.1) - night * (cfg.exposureNight == null ? 0.2 : cfg.exposureNight)) * (0.8 + 0.2 * aw) * (1 - d * 0.1);
    if (fog) { fogC.copy(fogD).lerp(fogN, night); if (outside && outside.fogColor) fogC.copy(outside.fogColor); fog.color.copy(fogC); fog.density = (FG.d + night * (FG.dn - FG.d) + wx.fog * 0.03) * (0.6 + 0.4 * aw); }
    emis.forEach((o) => { if (o.material && o.material.emissiveIntensity != null) { if (o.userData.ei0 == null) o.userData.ei0 = o.material.emissiveIntensity; o.material.emissiveIntensity = o.userData.ei0 * (0.7 + night * 1.0) * aw; } });
    // 減少動態效果（live.calm）：持續的擺動、漂浮、閃爍停在靜止姿勢——給房間的時間凍結在 0、窗外不前進；使用者觸發的互動（dt）照常
    calm = !!live.calm; const ta = calm ? 0 : t;
    outside && outside.update && outside.update(calm ? 0 : dt, ta, live, wx, aw);
    stepScreens(dt, t); stepPuffs(dt); stepBall(dt); stepPet(dt, ta);
    extra.update && extra.update(dt, ta, live, wx, aw, night, calm);
    const rf = byId.radio; if (rf && audio && audio.radioOn && !calm && !rf.dragging && !(cfg.noRadioShake)) rf.group.position.y = (rf.home.y || 0) + Math.abs(Math.sin(t * 9)) * 0.006;
    if (screens.phone && !scrOn.phone && frameMin !== (new Date().getMinutes())) { frameMin = new Date().getMinutes(); screens.phone.redraw(t); }
  }
  let frameMin = -1;
  if (byId.radio) byId.radio.actions = [{ id: 'play', n: '開關音樂', fn: () => { audio && audio.start(); const on = audio && audio.radio(); const s = screens.dial; if (s) { s.st.on = !!on; s.st.tune = on ? 0.64 : 0.35; s.redraw(0); } ctx.say(on ? (cfg.radioOn || '收音機：開') : '收音機已關'); extra.onRadio && extra.onRadio(on); ctx.stat && on && ctx.stat('radio'); } }, { id: 'next', n: '換一首', fn: () => { audio && audio.start(); const nm = audio && audio.nextTrack && audio.nextTrack(); if (nm) { if (audio.radioOn !== true) audio.radio(true); ctx.say('正在播放：' + nm); extra.onRadio && extra.onRadio(true); } } }];

  function reveal(v, instant) {
    const e = (x) => x * x * (3 - 2 * x), c0 = cfg.revealCenter || [2.75, 0.05];
    walls.forEach((w, i) => { w.intro = instant ? 1 : e(Math.min(1, Math.max(0, (v - 0.02 * i) / 0.5))); });
    arch.visible = v > 0.001; const fs = instant ? 1 : 0.4 + 0.6 * e(Math.min(1, v / 0.55)); floor.scale.set(fs, 1, fs); rug.visible = v > 0.35 || instant;
    fu.forEach((f) => {
      const hp = f.home || { x: 0, z: 0 }; const dn = Math.min(1, Math.hypot(hp.x - c0[0], hp.z - c0[1]) / 7), delay = 0.28 + 0.5 * dn, k = instant ? 1 : Math.min(1, Math.max(0, (v - delay) / 0.26));
      const easeBack = k >= 1 ? 1 : k <= 0 ? 0 : 1 + 1.7 * Math.pow(k - 1, 3) + 0.7 * Math.pow(k - 1, 2);
      const s = Math.max(0.0001, easeBack) * (f.def && f.def.scale ? f.def.scale : f.s || 1);
      f.group.scale.setScalar(s); f.group.visible = k > 0 || instant;
    });
    extra.reveal && extra.reveal(v, instant);
    if (outside && outside.vista) outside.vista.group.visible = instant || v > 0.25;   /* 牆還沒升起來之前，貼在牆外的風景板先不要露出來 */
  }

  const room = {
    furniture: fu, walls, supports: supportsAll, floor: floorPick, bounds: BOUNDS, skipped,
    /** 這個位置能不能放（房間自己的障礙）：平台邊緣／隔屏（cfg.blockAt）＋落地的靜態擺設。 */
    blockAt(x, z, hx, hz, f) { return !!((cfg.blockAt && cfg.blockAt(x, z, hx, hz, f)) || (occGrid && occGrid.hit(x, z, hx, hz))); },
    /** 混搭擺件進房：依材質家族合併（不留會動的零件），陰影重新分配（整間房仍最多 8 個投影物）。 */
    adopt(f, model, all) { baker.bake(model, { scope: 'furn', foldKinds: FOLD_FURN, deep: true }); model.traverse((o) => { if (o.isMesh) o.userData.fidRoot = f.id; }); shadowLite(all || fu); },
    decor: cfg.decor, update, applyDecor, reveal,
    awake(v) { aw = v; extra.awake && extra.awake(v); },
    setNight() { }, setWeather(name, quiet) { extra.setWeather && extra.setWeather(name, quiet); outside && outside.setWeather && outside.setWeather(name, quiet); },
    setRoof(on, quiet) { roofOn = on; if (quiet) { roof.visible = on; roof.position.y = 3.2; return; } if (on) { roof.visible = true; roof.position.y = 4.8; tw(roof.position, { y: 3.2 }, 800, { ease: 'out' }); } else tw(roof.position, { y: 4.8 }, 500, { ease: 'in' }).then(() => { if (!roofOn) roof.visible = false; }); },
    audio(a) { const winObj = fu.find((f) => f.id === 'window'); winObj && a.attach('window', winObj.group, {}); byId.radio && a.attach('radio', byId.radio.group, {}); const h = cfg.audioHero && byId[cfg.audioHero]; h && a.attach('hero', h.group, {}); extra.audio && extra.audio(a); },
    onQuality() { baker.requalify(); lightBudget(); extra.onQuality && extra.onQuality(); },
    levelAt: level,
    floorTap(p, c) {
      if (petObj && petObj.g.visible) { petObj.walking = true; petObj.tx = Math.max(-3.4, Math.min(3.4, p.x)); petObj.tz = Math.max(-2.7, Math.min(2.7, p.z)); audio && audio.sfx('tap'); }
      const ring = new T.Mesh(new T.RingGeometry(0.05, 0.08, 32), new T.MeshBasicMaterial({ color: cfg.ringCol || '#ffffff', transparent: true, opacity: 0.8, depthWrite: false })); ring.rotation.x = -PI / 2; ring.position.set(p.x, 0.03 + level(p.x, p.z), p.z); ring.userData.noPick = true; root.add(ring);
      tw(ring.scale, 9, 900, { ease: 'out' }); tw(ring.material, { opacity: 0 }, 900, { ease: 'out' }).then(() => { root.remove(ring); ring.geometry.dispose(); ring.material.dispose(); });
      extra.floorTap && extra.floorTap(p);
    },
    dispose() { outside && outside.dispose && outside.dispose(); extra.dispose && extra.dispose(); baker.dispose(); }
  };
  room.env = env; room.extra = extra; room.rig = { L, pts }; room.flat = (m) => baker.flat(m);
  tr('done');
  return room;
}
