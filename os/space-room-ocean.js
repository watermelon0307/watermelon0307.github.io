/* WARMTH 3D SPACE · 深海夢遊 Ocean Dream（對應開場主題「深藍夢境」abyss）。
   一間放在海底的玻璃微縮屋：深藍玻璃牆、海底觀景窗、珍珠與貝殼、漂浮水母。家具與建築是 Blender 做的 GLB（tools/blender/space/ocean → assets/models/space/ocean），
   材質由 space-mats.js 依名稱換成引擎材質。核心（space-core.js）只認這裡回傳的介面：
     default = { id, zh, en, palette, env, exposure, camera, build(ctx) → room }
     room = { furniture[], walls[], supports[], floor, bounds, decor, update(dt,t,live,weather), setNight, setWeather, setRoof, applyDecor, reveal(v), awake(v), audio(a), onQuality, floorTap, dispose }
     furniture＝{ id, name, kind:'floor'|'surface', fixed, group, footprint:[w,d], home:{x,y,z,ry}, app:{href,label,soon?}, tip, act(ctx,f), rest(ctx,f), actions:[{id,n,fn}] } */
import { oceanTable, makeScreen, CANON } from './space-mats.js';
import { buildSea, instanced } from './space-sea.js';
import { loadModel, createBaker, shadowLite, occupancy, mergeBoxes } from './space-merge.js';

const BASE = '../assets/models/space/ocean/';
import * as TX from './space-tex.js';
const PI = Math.PI, FOLD = new Set(['leather', 'paper', 'wax']), FOLD_FURN = new Set(['concrete', 'brass', 'brushedMetal']);
const WALLS = [
  { id: 'deep', name: '深海藍', css: '#1f4a82' }, { id: 'tide', name: '潮汐青', css: '#1c7f8c' }, { id: 'mist', name: '薄荷霧', css: '#4fae9c' },
  { id: 'coral', name: '珊瑚粉', css: '#c97b78' }, { id: 'dusk', name: '暮光紫', css: '#4a3a8e' }
];
const FLOORS = [
  { id: 'tide', name: '深潮石', css: '#6aa2d6' }, { id: 'pearl', name: '珍珠白', css: '#e3edf3' }, { id: 'dune', name: '沙丘', css: '#d8c49a' }, { id: 'kelp', name: '海草綠', css: '#5aa88c' }
];
const FRAMES = [
  { id: 'brass', name: '黃銅', css: '#e6c58a' }, { id: 'pearl', name: '珍珠', css: '#f1f5ff' }, { id: 'rose', name: '玫瑰金', css: '#e8a58c' }, { id: 'silver', name: '銀', css: '#d5dde8' }
];

export default {
  id: 'ocean', zh: '深海夢遊', en: 'OCEAN DREAM',
  palette: { bg: '#06183a', night: '#020816', ac: '127,227,255', g1: '14,42,88', g2: '3,11,32', rain: '#8ec8ea', snow: '#cfe8ff' },
  env: 'underwater', exposure: 1.1, dir: 'ocean', matTable: (W3D) => oceanTable(W3D), canon: CANON, audioTheme: 'ocean',
  levels: () => import('./space-lv-ocean.js'),     // 閣樓、地下收藏室、花園（第三輪）
  house: { sky: { day: ['#36b4e0', '#0c4d8e', '#04203f'], night: ['#0d2e60', '#06173a', '#020b1e'] }, fillSky: '#c4ecff', fillGround: '#24304a', bg: '#0c4d8e', bgN: '#04112a', fog: '#0b3a6e', fogN: '#04112a', mote: '#cfeaff', az: -28, pol: 62 },
  camera: {
    fov: 44, minDist: 6.5, maxDist: 40, homeDist: 27,
    view: { az: -20, pol: 53 }, fit: { width: 0.84 },   // 預設視角：正對後牆的玻璃觀景艙，水族箱在右前
    home: { pos: [10.5, 21, 15.2], look: [0, 0.8, -0.2], fov: 44 },
    deco: { pos: [4.5, 23.4, 18.1], look: [0.1, 0.2, 4.2] },
    bounds: { min: [-4, 0, -3.6], max: [4, 2.6, 3.6] },
    intro: { from: { pos: [4.5, 2.7, 2.3], look: [2.75, 1.45, 0.05], fov: 44 }, fromShort: { pos: [5.0, 11.0, 9.8], look: [0, 0.9, 0.3], fov: 44 } }
  },

  async build(ctx) {
    const { W3D, T, stage, root, rs, audio } = ctx, Q = W3D.Q, tw = W3D.anim.tween, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    // 先同時把所有模型抓下來（之後 ld() 拿到的是同一個 Promise），不用一件一件排隊等
    ['shell_back', 'shell_front', 'shell_left', 'shell_right', 'floor', 'rug', 'deco', 'sofa', 'coffee_table', 'desk', 'chair', 'wardrobe', 'cabinet', 'tv_console', 'vanity', 'stool', 'kitchen', 'aquarium', 'phone', 'diary', 'radio', 'crystal', 'wallet', 'camera', 'console', 'easel', 'mailbox', 'toybox', 'petbed', 'fish_a', 'fish_b', 'fish_c', 'jelly', 'coral_branch', 'coral_tube', 'coral_brain', 'shellfan', 'rock'].forEach((n) => { W3D.assets.model(BASE + n + '.glb').catch(() => {}); });
    const table = oceanTable(W3D), matCache = new Map(), wallCache = new Map(), floorCache = new Map();
    const screens = {};
    const rad = (d) => d * PI / 180;
    // —— 模型載入：先記下原始材質名，再換成引擎材質；canvas_* 的面換成自己畫的螢幕 —— //
    // 同一個節點底下、用同一個材質的零件合併成一個 mesh（不動的零件；會開合、會轉的零件名稱含這些字就不合併）
    const KEEP = /(door|lid|flap|cover|knob|lens|cart|screen|flag|bell|core|tentacle|glass|canvas|board|mirror|lamp|toy)/i;   // toy：玩具箱裡的三個玩具要各自彈出來
    const baker = createBaker(W3D), keepArch = new Set(['plaster_navy', 'brass', 'marble_floor']);   // 裝修會換色的材質不併進共用材質
    async function ld(name, cache, merge = true, bakeOpts) {
      const t0 = performance.now();
      const m = await loadModel(W3D, BASE + name + '.glb'); const t1 = performance.now();
      m.traverse((o) => { if (o.isMesh && o.material) { if (CANON[o.material.name]) o.material.name = CANON[o.material.name]; o.userData.mn = o.material.name; } });
      W3D.assets.applyMaterials(m, table, { cache: cache || matCache });
      if (merge) { const arch = cache === wallCache || cache === floorCache; baker.bake(m, Object.assign({ noMerge: KEEP, keep: arch ? keepArch : undefined, scope: arch ? 'arch' : 'furn', foldKinds: arch ? FOLD : FOLD_FURN, deep: arch }, bakeOpts || {})); }
      m.traverse((o) => {
        if (!o.isMesh) return;
        if (o.userData.mn && o.userData.mn.indexOf('canvas_') === 0) {
          const kind = /DeskPc/.test(o.name) ? 'desk' : /Tv/.test(o.name) ? 'tv' : /Phone/.test(o.name) ? 'phone' : /Console/.test(o.name) ? 'console' : /Radio/.test(o.name) ? 'dial' : /Easel/.test(o.name) ? 'easel' : null;
          if (kind) { screens[kind] = screens[kind] || makeScreen(T, kind); o.material = screens[kind].mat; o.castShadow = false; o.userData.screen = kind; }
        }
      });
      if (ctx.q.get('trace')) console.log('[space] ld', name, 'load', Math.round(t1 - t0), 'mats', Math.round(performance.now() - t1));
      return m;
    }
    const T0 = performance.now(), tr = (m) => { if (ctx.q.get('trace')) console.log('[space]', m, Math.round(performance.now() - T0)); };
    tr('mats');
    const sea = await buildSea(ctx, (n) => ld(n), baker); tr('sea');

    stage.setEnv('underwater', { intensity: 0.8 });
    stage.fog('#08356a', 0.012); const fog = stage.scene.fog;
    // —— 燈光 —— //
    const L = {};
    L.fill = W3D.light.fill({ sky: '#7fc4ff', ground: '#10285a', intensity: 0.7 }); root.add(L.fill);
    L.sun = W3D.light.key({ pos: [5, 15, 7], target: [0, 0, 0], color: '#cfeaff', intensity: 2.4, area: 7.2 }); root.add(L.sun, L.sun.target);
    L.spot = W3D.light.spot({ pos: [1.5, 13, 5], target: [0, 0, 0], intensity: 22, angle: 0.4, penumbra: 0.95, color: '#a8e2ff', far: 30, shadow: false });
    root.add(L.spot, L.spot.target);
    let spotCaus = null; try { spotCaus = W3D.fx.caustics(L.spot, { color: '#d0f0ff', scale: 4, speed: 0.55, intensity: 0.1 }); } catch (e) { spotCaus = null; }
    const pts = {
      tank: W3D.light.point({ pos: [2.75, 1.6, 0.05], color: '#6fe6ff', intensity: 7, distance: 7 }),
      desk: W3D.light.point({ pos: [-3.0, 1.45, -0.6], color: '#ffc98a', intensity: 3, distance: 5 }),
      vanity: W3D.light.point({ pos: [-3.0, 1.5, 2.4], color: '#ffd9b0', intensity: 3, distance: 4.5 }),
      jelly: W3D.light.point({ pos: [-2.3, 2.6, -1.7], color: '#ff9ede', intensity: 5, distance: 6 }),
      cab: W3D.light.point({ pos: [3.1, 2.0, -2.3], color: '#b8f2ff', intensity: 2.5, distance: 3.5 })
    };
    Object.values(pts).forEach((p) => root.add(p));
    const lightBase = { fill: 0.8, sun: 2.0, spot: 5.5, tank: 4, desk: 2.2, vanity: 2.2, jelly: 3.5, cab: 1.8 };
    function lightBudget() { const n = W3D.Q.lights; ['cab', 'vanity', 'desk', 'jelly', 'tank'].forEach((k, i) => { pts[k].visible = i >= 5 - (n >= 8 ? 5 : n >= 5 ? 4 : 2); }); }
    lightBudget();

    // —— 房間建築 —— //
    tr('lights');
    const arch = new T.Group(); arch.name = 'arch'; root.add(arch);
    const walls = [];
    async function wall(glb, pos, ry, n, id) {
      const m = await ld(glb, wallCache); const g = new T.Group(); g.add(m); g.position.set(pos[0], pos[1], pos[2]); g.rotation.y = ry; g.userData.noPick = true; g.name = 'wall:' + id; arch.add(g);
      m.traverse((o) => { if (o.isMesh) { o.userData.noPick = true; if (o.userData.mn === 'clearGlass') o.castShadow = false; } });
      const detail = []; m.traverse((o) => { if (o.isMesh && !keepArch.has(o.userData.mn) && !/door|hatch/i.test(o.name + (o.parent ? o.parent.name : ''))) detail.push(o); });
      const w = { group: g, n: [n[0], n[1], 0.1], id, mdl: m, detail }; walls.push(w); return w;
    }
    const wb = await wall('shell_back', [0, 0, -3.12], 0, [0, -1], 'back');
    // 觀景艙的黃銅肋骨凸在後牆外面：和牆上的銅框是同一個 mesh，牆降下時（整面壓扁）會被壓成一片躺平的扇形。
    // 把牆外側的那一段拆成另一個 mesh（同一支材質，裝修換框色照樣跟著變），列進「牆降下就藏起來」的細節。
    { wb.group.updateMatrixWorld(true); const v = new T.Vector3();
      wb.mdl.traverse((o) => {
        if (!o.isMesh || o.userData.mn !== 'brass' || o.userData.podSplit || !o.geometry.index) return; o.userData.podSplit = true;
        const g = o.geometry, ix = g.index, P = g.attributes.position, zOut = new Uint8Array(P.count), keep = [], out = [];
        for (let i = 0; i < P.count; i++) zOut[i] = v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).z < -3.34 ? 1 : 0;
        for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2); (zOut[a] && zOut[b] && zOut[c] ? out : keep).push(a, b, c); }
        if (!out.length || !keep.length) return;
        const g2 = g.clone(); g2.setIndex(out); const g1 = g.clone(); g1.setIndex(keep); o.geometry = g1;   // 幾何是快取共用的，不直接改原本那一份
        const pod = new T.Mesh(g2, o.material); pod.name = 'SM_WallBack_podribs'; pod.userData = Object.assign({}, o.userData); pod.castShadow = false; pod.receiveShadow = o.receiveShadow;
        pod.position.copy(o.position); pod.quaternion.copy(o.quaternion); pod.scale.copy(o.scale); o.userData.podMate = pod;
      });
      wb.mdl.traverse((o) => { if (o.userData.podMate) { o.parent.add(o.userData.podMate); wb.detail.push(o.userData.podMate); delete o.userData.podMate; } }); }
    await wall('shell_front', [0, 0.003, 3.12], PI, [0, 1], 'front');
    const wl = await wall('shell_left', [-3.82, 0.003, 0], PI / 2, [-1, 0], 'left');
    await wall('shell_right', [3.82, 0.003, 0], -PI / 2, [1, 0], 'right');
    // 地板、地毯、靜態擺設都不會動：放進同一個群組再跨模型合併
    const floor = new T.Group(); floor.name = 'ground'; arch.add(floor);
    floor.add(await ld('floor', wallCache, false)); const decoM = await ld('deco', wallCache, false), decoRaw = decoM.clone(true); floor.add(decoM);   // decoRaw：合併前留一份，之後量「哪些地板被擺設佔住」
    const rug = await ld('rug', wallCache, false); rug.position.set(-0.3, 0.012, -0.55); floor.add(rug);
    floor.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = false; o.userData.noPick = true; } });
    baker.bake(floor, { noMerge: KEEP, keep: keepArch, scope: 'arch', foldKinds: FOLD, deep: true });
    const floorCaus = W3D.fx.caustics(7.4, { color: '#8fdcff', scale: 6, speed: 0.6, intensity: 0.08 }); floorCaus.position.y = 0.014; floorCaus.scale.set(1, 1, 0.82); floorCaus.userData.noPick = true; arch.add(floorCaus);
    const floorPick = new T.Mesh(new T.PlaneGeometry(7.4, 6), new T.MeshBasicMaterial({ visible: false })); floorPick.rotation.x = -PI / 2; floorPick.position.y = 0.02; root.add(floorPick);
    // 透明屋頂（玻璃＋銅骨）：預設不顯示，HUD 的屋頂鈕打開
    const roof = new T.Group(); roof.position.y = 3.2; roof.visible = false; roof.userData.noPick = true; arch.add(roof);
    { const tint = new T.Color('#bfe6ff');
      const gl = new T.Mesh(new T.BoxGeometry(7.6, 0.03, 6.3), new T.MeshPhysicalMaterial({ color: tint, roughness: 0.06, transparent: true, opacity: 0.2, envMapIntensity: 1.6, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false, side: T.DoubleSide, forceSinglePass: true })); gl.userData.noPick = true; gl.renderOrder = 4; roof.add(gl);
      const rib = new T.MeshStandardMaterial({ color: '#d9c48c', metalness: 0.5, roughness: 0.35, emissive: new T.Color('#d9c48c'), emissiveIntensity: 0.3 });
      const bars = [], bar = (w, h, d, x, z) => bars.push({ size: [w, h, d], pos: [x, 0.03, z] });
      bar(7.7, 0.06, 0.06, 0, 3.15); bar(7.7, 0.06, 0.06, 0, -3.15); bar(0.06, 0.06, 6.3, 3.8, 0); bar(0.06, 0.06, 6.3, -3.8, 0); bar(0.04, 0.05, 6.3, 0, 0); bar(7.6, 0.04, 0.04, 0, 0); bar(0.03, 0.04, 6.3, -1.9, 0); bar(0.03, 0.04, 6.3, 1.9, 0);
      roof.add(mergeBoxes(T, bars, rib)); }   // 樑併成一個 mesh

    { const dz = W3D.fx.dust(Math.round(160 * Math.max(0.5, Q.density)), [7, 3.4, 5.8], { color: '#c8ecff', size: 0.032, opacity: 0.5 }); dz.position.set(0, 1.7, 0); dz.userData.noPick = true; root.add(dz); }
    tr('arch');
    // —— 家具定義 —— //
    const fu = [], byId = {};
    const rel = (p, lx, ly, lz) => { const c = Math.cos(p.ry || 0), s = Math.sin(p.ry || 0); return { x: p.x + lx * c + lz * s, y: ly, z: p.z - lx * s + lz * c }; };
    const D = [
      { id: 'sofa', glb: 'sofa', name: '貝殼沙發', kind: 'floor', fp: [2.05, 0.95], home: { x: -0.9, z: -2.38, ry: 0 }, tip: '扇貝椅背的絲絨沙發，坐在觀景窗下面看魚。', top: { w: 1.3, d: 0.7, y: 0.6, cx: 0, cz: -0.04 } },
      { id: 'coffee', glb: 'coffee_table', name: '玻璃茶几', kind: 'floor', fp: [1.15, 1.15], home: { x: -0.6, z: -0.72, ry: 0 }, tip: '磨砂青玻璃桌面，放日記和收音機剛好。', top: { r: 0.5, y: 0.44 } },
      { id: 'chair', glb: 'chair', name: '貝殼轉椅', kind: 'floor', fp: [0.6, 0.6], home: { x: -2.4, z: -1.15, ry: -PI / 2 }, tip: '珊瑚色絲絨坐墊。' },
      { id: 'desk', glb: 'desk', name: '電腦', kind: 'floor', fp: [1.66, 0.82], home: { x: -3.29, z: -1.15, ry: PI / 2 }, app: { href: 'Forum.dc.html', label: 'ANGEL.NET' }, tip: '點一下開機，進入 ANGEL.NET。', top: { w: 1.5, d: 0.7, y: 0.76 }, focus: 6 },
      { id: 'wardrobe', glb: 'wardrobe', name: '衣櫃', kind: 'floor', fp: [1.62, 0.68], home: { x: -2.85, z: -2.67, ry: 0 }, app: { href: 'Closet.dc.html', label: '智慧衣櫥' }, tip: '櫃門打開，衣架滑出來。進入智慧衣櫥。', focus: 7 },
      { id: 'cabinet', glb: 'cabinet', name: '展示櫃', kind: 'floor', fp: [1.15, 0.5], home: { x: 3.12, z: -2.72, ry: 0 }, app: { href: 'Favorites.html', label: '收藏' }, tip: '玻璃櫃門打開，裡面是你收藏的東西。', focus: 7 },
      { id: 'tv', glb: 'tv_console', name: '電視', kind: 'floor', fp: [1.98, 0.55], home: { x: 1.48, z: -2.62, ry: 0 }, app: { href: 'Watch.html', label: '一起看' }, tip: '螢幕亮起，一起看影音。', top: { w: 1.9, d: 0.48, y: 0.55 }, focus: 7 },
      { id: 'kitchen', glb: 'kitchen', name: '廚房', kind: 'floor', fp: [2.4, 0.75], home: { x: 2.4, z: 2.0, ry: 0.5 }, app: { href: 'Eats.html', label: '料理' }, tip: '鍋蓋掀開、食材跳出來。', top: { w: 2.2, d: 0.6, y: 0.97 }, focus: 7 },
      { id: 'vanity', glb: 'vanity', name: '梳妝台', kind: 'floor', fp: [1.16, 0.58], home: { x: -3.38, z: 2.35, ry: PI / 2 }, app: { href: 'Studio.dc.html', label: '外觀編輯' }, tip: '鏡子亮起，換個外觀。', top: { w: 1.1, d: 0.5, y: 0.77 }, focus: 6 },
      { id: 'vstool', glb: 'stool', name: '貝殼圓凳', kind: 'floor', fp: [0.5, 0.5], home: { x: -2.62, z: 2.35, ry: -PI / 2 }, tip: '梳妝台的圓凳。' },
      { id: 'aquarium', glb: 'aquarium', name: '水族箱', kind: 'floor', fp: [1.7, 1.7], home: { x: 2.75, z: 0.05, ry: 0 }, tip: '點一下餵魚。長按可以切換水族箱燈光。', focus: 7.5 },
      { id: 'easel', glb: 'easel', name: '畫架', kind: 'floor', fp: [1.0, 0.9], home: { x: -2.0, z: 1.5, ry: 0.5 }, app: { label: '繪畫工作室', soon: '畫架上的畫布會展開，之後可以在這裡畫畫、存進相簿。' }, tip: '畫布展開。繪畫工作室準備中。', focus: 6.5 },
      { id: 'mailbox', glb: 'mailbox', name: '郵筒', kind: 'floor', fp: [0.5, 0.5], home: { x: -3.42, z: 0.0, ry: PI / 2 }, app: { href: 'Letters.dc.html', label: '信件與通知' }, tip: '旗子升起、信封彈出來。', focus: 6 },
      { id: 'toybox', glb: 'toybox', name: '玩具箱', kind: 'floor', fp: [0.95, 0.62], home: { x: -0.9, z: 2.2, ry: 0.2 }, app: { label: 'ASMR 解壓', soon: '打開箱蓋，玩具會一個一個彈出來。ASMR 解壓正在準備，之後從這裡進入。' }, tip: '箱蓋掀開，玩具彈出。ASMR 解壓準備中。', focus: 6 },
      { id: 'petbed', glb: 'petbed', name: '寵物窩', kind: 'floor', fp: [1.2, 1.2], home: { x: 0.5, z: 1.85, ry: -0.3 }, app: { href: 'Pet.html', label: '寵物小屋' }, tip: '貝殼蓋打開，寵物探出頭。', focus: 6 },
      { id: 'cstool', glb: 'stool', name: '水晶球底座', kind: 'floor', fp: [0.7, 0.7], scale: 1.4, home: { x: 0.9, z: 0.35, ry: 0 }, tip: '放水晶球的圓凳。', top: { r: 0.3, y: 0.66 } }
    ];
    const S = [   // 桌面小物：parent＋相對位置（放大是微縮模型的誇張比例）
      { id: 'phone', glb: 'phone', name: '手機', on: 'desk', at: [0.5, 0.0, -0.12], ry: 0.3, scale: 2.6, app: { href: 'Main.dc.html', label: '聊天與通訊錄' }, tip: '螢幕亮起，鏡頭推近。打開聊天。', focus: 4.4 },
      { id: 'diary', glb: 'diary', name: '日記本', on: 'coffee', at: [-0.2, 0, 0.05], ry: 0.5, scale: 2.4, app: { href: 'Diary.dc.html', label: '電子手帳' }, tip: '封面翻開，書頁翻動。打開手帳。', focus: 4.2 },
      { id: 'radio', glb: 'radio', name: '收音機', on: 'coffee', at: [0.2, 0, -0.1], ry: -0.4, scale: 1.4, app: { href: 'Music.dc.html', label: '一起聽' }, tip: '旋鈕轉動、喇叭震動。一起聽音樂。', focus: 4.2 },
      { id: 'console', glb: 'console', name: '遊戲機', on: 'tv', at: [0.72, 0, 0.0], ry: 0.5, scale: 2.4, app: { href: 'GameCreator.html', label: '小遊戲中心' }, tip: '卡帶插入、開機動畫。', focus: 4.6 },
      { id: 'camera', glb: 'camera', name: '相機', on: 'tv', at: [-0.72, 0, 0.02], ry: 0.2, scale: 2.8, app: { href: 'Camera.html', label: 'CCD 與拍貼' }, tip: '鏡頭伸出來。打開相機。', focus: 4.4 },
      { id: 'wallet', glb: 'wallet', name: '錢包', on: 'vanity', at: [0.3, 0, -0.1], ry: 0.4, scale: 2.2, app: { href: 'Ledger.html', label: '歲序簿' }, tip: '錢包展開，露出硬幣。打開記帳。', focus: 4.2 },
      { id: 'crystal', glb: 'crystal', name: '水晶球', on: 'cstool', at: [0, 0, 0], ry: 0, scale: 1.5, app: { label: '占卜', soon: '水晶球發光、星塵聚合。占卜系統準備中，之後從這裡進入。' }, tip: '發光、星塵聚合。占卜準備中。', focus: 4.4 }
    ];
    const supportsAll = [];
    const resolve = (d) => {
      if (!d.on) return d.home;
      const p = byId[d.on]; const pr = p.home; const o = rel(pr, d.at[0], 0, d.at[2]); return { x: o.x, z: o.z, y: p.topY || 0, ry: (pr.ry || 0) + d.ry, on: d.on };
    };
    const skipped = [], MUST = new Set(['aquarium', 'radio', 'petbed', 'coffee', 'vanity']);   // 沒載到的家具跳過、房間照開；互動寫死要用到的這幾件缺了就整間重試
    for (const d of D) {
      let m; try { m = await ld(d.glb); } catch (e) { if (MUST.has(d.id)) throw e; console.warn('[space] 家具沒載到', d.id, e); skipped.push(d.id); continue; }
      const g = new T.Group(); g.name = 'f:' + d.id; g.add(m); g.scale.setScalar(d.scale || 1); root.add(g);
      const f = { id: d.id, name: d.name, kind: d.kind, fixed: !!d.fixed, group: g, footprint: d.fp, home: d.home, app: d.app, tip: d.tip, focusDist: d.focus, mdl: m, def: d };
      if (d.top) {
        const geo = d.top.r ? new T.CircleGeometry(d.top.r, 20) : new T.PlaneGeometry(d.top.w, d.top.d);
        const sup = new T.Mesh(geo, new T.MeshBasicMaterial({ visible: false })); sup.rotation.x = -PI / 2; sup.position.set(d.top.cx || 0, d.top.y / (d.scale || 1), d.top.cz || 0); sup.userData.owner = d.id; sup.userData.noReflect = true; g.add(sup); supportsAll.push(sup); f.topY = d.top.y;
      }
      byId[d.id] = f; fu.push(f);
    }
    for (const d of S) {
      if (!byId[d.on]) { skipped.push(d.id); continue; }
      let m; try { m = await ld(d.glb, null, true, { flat: true }); } catch (e) { if (MUST.has(d.id)) throw e; console.warn('[space] 小物沒載到', d.id, e); skipped.push(d.id); continue; }
      const g = new T.Group(); g.name = 'f:' + d.id; g.add(m); g.scale.setScalar(d.scale); root.add(g);
      const f = { id: d.id, name: d.name, kind: 'surface', group: g, footprint: [0.4 * d.scale / 2.4, 0.4 * d.scale / 2.4], home: null, app: d.app, tip: d.tip, focusDist: d.focus, mdl: m, def: d };
      f.home = resolve(d); byId[d.id] = f; fu.push(f);
      m.traverse((o) => { if (o.isMesh && o.userData.screen) o.userData.sup = true; });
    }

    // 陰影只留給大件家具（小物件與牆不投影，陰影那一趟的 draw call 少很多）
    shadowLite(T, fu, KEEP);
    walls.forEach((w) => w.mdl.traverse((o) => { if (o.isMesh) o.castShadow = false; }));
    floor.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    rug.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    tr('furniture');
    // —— 固定物：觀景窗、門、漂浮水母 —— //
    const win = new T.Group(); win.name = 'f:window'; root.add(win);
    { const pm = new T.Mesh(new T.PlaneGeometry(2.8, 2.4), new T.MeshBasicMaterial({ visible: false })); pm.position.set(-0.85, 1.75, -3.0); win.add(pm); }
    fu.push({ id: 'window', name: '海底觀景窗', kind: 'fixed', fixed: true, group: win, footprint: [0, 0], home: { x: 0, y: 0, z: 0, ry: 0 }, tip: '點一下，換天氣與時間。', focusDist: 9, act: async () => { ctx.openWeather && ctx.openWeather(); return false; } });
    const doorG = new T.Group(); doorG.name = 'f:door'; root.add(doorG);
    { const pm = new T.Mesh(new T.BoxGeometry(0.3, 2.2, 1.2), new T.MeshBasicMaterial({ visible: false })); pm.position.set(-3.66, 1.05, 0.9); doorG.add(pm); }
    const doorLeaf = wl.mdl.getObjectByName('SM_WallC_door');
    fu.push({ id: 'door', name: '門', kind: 'fixed', fixed: true, group: doorG, footprint: [0, 0], home: { x: 0, y: 0, z: 0, ry: 0 }, tip: '點一下，去別的主題房間。', focusDist: 8,
      act: async () => { if (doorLeaf) { tw(doorLeaf.rotation, { y: 1.5 }, 700, { ease: 'out' }); audio && audio.sfx('door'); await sleep(750); } ctx.openRooms && ctx.openRooms(); if (doorLeaf) setTimeout(() => tw(doorLeaf.rotation, { y: 0 }, 600, { ease: 'out' }), 1400); return false; } });
    const jellyFx = [];
    for (let i = 0; i < 3; i++) {
      const g = new T.Group(); g.name = 'f:jelly' + i; const m = await ld('jelly'); g.add(m); m.traverse((o) => { if (o.isMesh) o.castShadow = false; });   /* 會發光的水母不投影（原本三顆發光的核各佔陰影那一趟一個 draw call） */ const s = [0.62, 0.5, 0.55][i]; g.scale.setScalar(s); root.add(g);
      const hp = [[-2.3, 2.75, -1.7], [0.9, 2.85, -1.9], [3.1, 2.8, 0.4]][i]; g.position.set(...hp);
      { const hl = W3D.fx.halo(['#ff9ede', '#9ee8ff', '#ffb8f0'][i], 2.4, 0.42); hl.position.set(0, 0.1, 0); hl.userData.noPick = true; g.add(hl); }
      const j = { id: 'jelly' + i, name: ['水母燈', '小水母', '粉紅水母'][i], kind: 'fixed', fixed: true, group: g, footprint: [0, 0], home: { x: hp[0], y: hp[1], z: hp[2], ry: 0 }, tip: '漂浮的水母燈，點一下它會亮起來、往上游一小段。', focusDist: 5, ph: i * 2.1, s,
        bell: m.getObjectByName('SM_Jelly_bell'), tent: m.getObjectByName('SM_Jelly_tentacles'), core: m.getObjectByName('SM_Jelly_core'), glow: 0, base: hp.slice(),
        act: async (c, f) => { f.glow = 1; tw(f.group.position, [f.base[0], f.base[1] + 0.5, f.base[2]], 700, { ease: 'out' }); audio && audio.sfx('chime'); setTimeout(() => tw(f.group.position, [f.base[0], f.base[1], f.base[2]], 1800, { ease: 'inOut' }), 900); return false; } };
      fu.push(j); jellyFx.push(j); byId[j.id] = j;
    }
    // 讓 fixed 物件在每幀可以浮動

    // 套用家具初始（把 surface 的 y 設到支撐面）
    fu.forEach((f) => { if (f.kind === 'surface') { f.home = resolve(f.def); } });

    tr('fixed');
    // —— 水族箱：水、魚、餵食 —— //
    const tankF = byId.aquarium, tank = new T.Group(); tank.name = 'tank'; tankF.group.add(tank);
    const water = new T.Mesh(new T.CylinderGeometry(0.71, 0.71, 1.62, 40, 1, true), new T.MeshPhysicalMaterial({ color: '#4cc6e8', transparent: true, opacity: 0.18, roughness: 0.1, side: T.DoubleSide, depthWrite: false }));
    water.position.y = 1.43; water.userData.noPick = true; water.renderOrder = 4; tank.add(water);
    const surf = new T.Mesh(new T.CircleGeometry(0.71, 40), new T.MeshBasicMaterial({ color: '#bff3ff', transparent: true, opacity: 0.22, depthWrite: false })); surf.rotation.x = -PI / 2; surf.position.y = 2.24; surf.userData.noPick = true; tank.add(surf);
    const tankFish = [];
    for (const [si, n, sc] of [[0, 5, 0.2], [1, 3, 0.22], [2, 4, 0.18]]) {
      const R = W3D.util.rng(si * 77 + n);
      const ps = []; for (let i = 0; i < n; i++) ps.push({ a: R() * 6.28, w: (0.5 + R() * 0.5) * (R() < 0.5 ? -1 : 1), r: 0.18 + R() * 0.32, y: 1.0 + R() * 1.0, bp: R() * 6, s: sc * (0.85 + R() * 0.3), x: 0, z: 0, yy: 1.4, psi: 0, wig: R() * 6 });
      tankFish.push({ si, ps, n, base: sea.schools[si].n });
    }
    // 金色小魚（餵魚 10 次解鎖的收藏）
    let goldFish = null;
    async function addGold() { if (goldFish) return; const mdl = await ld('fish_c'); mdl.traverse((o) => { if (o.isMesh) { o.material = W3D.mat.gold({ polish: 0.9 }); } }); goldFish = { g: mdl, a: 0, y: 1.7 }; mdl.scale.setScalar(0.24); tank.add(mdl); }
    if (rs.fed >= 10) addGold();
    const foodGeo = new T.SphereGeometry(0.022, 8, 6), foodMat = new T.MeshStandardMaterial({ color: '#ffd98a', emissive: '#ff9a3c', emissiveIntensity: 0.6 });
    const foods = []; for (let i = 0; i < 16; i++) { const m = new T.Mesh(foodGeo, foodMat); m.visible = false; m.userData.noPick = true; tank.add(m); foods.push({ m, vy: 0, live: false }); }
    const bubbleN = 26, bubGeo = new T.BufferGeometry(), bp = new Float32Array(bubbleN * 3), bseed = [];
    for (let i = 0; i < bubbleN; i++) { bseed.push({ x: (Math.random() - 0.5) * 0.4, z: (Math.random() - 0.5) * 0.4, y: Math.random() * 1.6, v: 0.18 + Math.random() * 0.25 }); }
    bubGeo.setAttribute('position', new T.BufferAttribute(bp, 3));
    const bubDot = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2; g.beginPath(); g.arc(16, 16, 11, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,255,255,.18)'; g.fill(); const t = new T.CanvasTexture(c); return t; })();
    const bubbles = new T.Points(bubGeo, new T.PointsMaterial({ map: bubDot, size: 0.07, transparent: true, depthWrite: false, sizeAttenuation: true })); bubbles.frustumCulled = false; bubbles.userData.noPick = true; tank.add(bubbles);
    const lampMesh = tankF.mdl.getObjectByName('SM_Aquarium_lamp');
    let tankLight = rs.light !== false, tankLightK = tankLight ? 1 : 0;
    function feed() {
      audio && audio.start(); audio && audio.sfx('feed');
      let n = 0; foods.forEach((f) => { if (n < 7 && !f.live) { f.live = true; f.m.visible = true; f.m.position.set((Math.random() - 0.5) * 0.4, 2.25, (Math.random() - 0.5) * 0.4); f.vy = 0; n++; } });
      rs.fed = (rs.fed || 0) + 1; ctx.store.save(); ctx.stat && ctx.stat('fed');
      if (rs.fed === 10) { ctx.store.unlock('gold_fish'); addGold().then(() => ctx.say('解鎖收藏：金色小魚')); }
      else if (rs.fed % 3 === 0) ctx.say('魚兒吃得很開心');
    }
    tankF.act = async (c, f) => { feed(); tw(tankF.group.scale, [1.015, 0.985, 1.015], 120, { ease: 'out' }); setTimeout(() => tw(tankF.group.scale, [1, 1, 1], 380, { ease: 'outBack' }), 130); return false; };
    tankF.actions = [{ id: 'light', n: tankLight ? '關燈' : '開燈', fn: (c, f, btn) => { tankLight = !tankLight; rs.light = tankLight; ctx.store.save(); audio && audio.sfx('switch'); ctx.say(tankLight ? '水族箱燈光：開' : '水族箱燈光：關'); } }, { id: 'feed', n: '餵魚', fn: () => feed() }];
    // 點生物：說明（觀察海洋生物）
    const FACTS = ['小丑魚：住在海葵裡，身上的白帶像兩條圍巾。', '藍倒吊：尾巴是亮黃色，游起來像一條小彗星。', '蝴蝶魚：圓圓的身體，喜歡在珊瑚間繞圈。', '水母：沒有大腦，卻會隨著脈動慢慢往上游。'];
    function stepTank(dt, t) {
      tankFish.forEach((sc, si) => {
        sc.ps.forEach((f, i) => {
          f.a += f.w * dt; let tx = Math.cos(f.a) * f.r, tz = Math.sin(f.a) * f.r, ty = f.y + Math.sin(t * 0.7 + f.bp) * 0.12, boost = 1;
          let near = null, nd = 9; foods.forEach((fd) => { if (fd.live) { const d = fd.m.position.distanceTo(new T.Vector3(f.x, f.yy, f.z)); if (d < nd) { nd = d; near = fd; } } });
          if (near && nd < 1.2) { tx = near.m.position.x; tz = near.m.position.z; ty = near.m.position.y; boost = 2.6; if (nd < 0.09) { near.live = false; near.m.visible = false; audio && audio.sfx('plop'); } }
          const k = 1 - Math.exp(-dt * 1.8 * boost), px = f.x, pz = f.z;
          f.x += (tx - f.x) * k; f.z += (tz - f.z) * k; f.yy += (ty - f.yy) * k;
          const lim = 0.58; const rr = Math.hypot(f.x, f.z); if (rr > lim) { f.x *= lim / rr; f.z *= lim / rr; }
          const dx = f.x - px, dz = f.z - pz; if (dx * dx + dz * dz > 1e-8) f.psi += (Math.atan2(-dz, dx) - f.psi + (Math.abs(Math.atan2(-dz, dx) - f.psi) > PI ? (Math.atan2(-dz, dx) > f.psi ? -2 * PI : 2 * PI) : 0)) * 0.18;
          const m = new T.Matrix4().compose(new T.Vector3(f.x, f.yy, f.z), new T.Quaternion().setFromEuler(new T.Euler(0, f.psi + Math.sin(t * 7 + f.wig) * 0.13, Math.sin(t * 2 + f.wig) * 0.05)), new T.Vector3(f.s, f.s, f.s));
          m.premultiply(tank.matrixWorld);
          sea.schools[sc.si].inst.ims.forEach((im) => { im.setMatrixAt(sc.base + i, new T.Matrix4().multiplyMatrices(m, im.userData.base.matrixWorld)); });
        });
      });
      foods.forEach((fd) => { if (!fd.live) return; fd.vy = Math.min(fd.vy + dt * 0.6, 0.18); fd.m.position.y -= fd.vy * dt * 2; if (fd.m.position.y < 0.78) { fd.live = false; fd.m.visible = false; } });
      const pa = bubGeo.attributes.position; for (let i = 0; i < bubbleN; i++) { const b = bseed[i]; b.y += b.v * dt; if (b.y > 1.62) { b.y = 0; b.x = (Math.random() - 0.5) * 0.4; b.z = (Math.random() - 0.5) * 0.4; } pa.setXYZ(i, b.x + Math.sin(t * 2 + i) * 0.03, 0.78 + b.y, b.z); } pa.needsUpdate = true;
      if (goldFish) { goldFish.a += dt * 0.7; goldFish.g.position.set(Math.cos(goldFish.a) * 0.42, 1.7 + Math.sin(t) * 0.1, Math.sin(goldFish.a) * 0.42); goldFish.g.rotation.y = -goldFish.a - PI / 2 + Math.sin(t * 7) * 0.12; }
    }

    tr('tank');
    // —— 螢幕開關 —— //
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

    // —— 各家具的互動動畫 —— //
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

    const ACT = {
      async desk(f) { f.rest = () => {}; const s = screens.desk; s.st.t = 0; screenOn('desk', 16); s.redraw(0); tw(f.group.position, { y: 0.05 }, 150, { ease: 'out' }).then(() => tw(f.group.position, { y: 0 }, 320, { ease: 'outBack' })); await ctx.focusOn(f, { dist: 6 }); await sleep(250); },
      async phone(f) { screenOn('phone', 16); screens.phone.redraw(0); pop(f, 0.16); await ctx.focusOn(f, { dist: 4.4 }); await sleep(250); },
      async diary(f) { const c = node(f, 'SM_Diary_cover'); c && tw(c.rotation, { z: 2.75 }, 700, { ease: 'out' }); f.rest = () => c && tw(c.rotation, { z: 0 }, 500, { ease: 'out' }); await ctx.focusOn(f, { dist: 4.2 }); await sleep(450); },
      async radio(f) { const k1 = node(f, 'SM_Radio_knob1'), k2 = node(f, 'SM_Radio_knob2'); k1 && tw(k1.rotation, { z: -2.2 }, 520, { ease: 'out' }); k2 && tw(k2.rotation, { z: 1.5 }, 700, { ease: 'out' });
        const s = screens.dial; if (s) { s.st.on = true; s.st.tune = 0.64; s.redraw(0); }
        tw(f.group.scale, [1.06, 1.06, 1.06], 130, { ease: 'out' }).then(() => tw(f.group.scale, [1, 1, 1], 380, { ease: 'outBack' })); f.group.scale.set(1.4, 1.4, 1.4);
        f.rest = () => { k1 && tw(k1.rotation, { z: 0 }, 500); k2 && tw(k2.rotation, { z: 0 }, 500); if (s) { s.st.on = !!(audio && audio.radioOn); s.st.tune = 0.35; s.redraw(0); } };
        await ctx.focusOn(f, { dist: 4.2 }); await sleep(350); },
      async console(f) { const c = node(f, 'SM_Console_cart'); screenOn('console', 16); c && tw(c.position, { y: 0.088 }, 380, { ease: 'in' }); pop(f, 0.05); await ctx.focusOn(f, { dist: 4.6 }); await sleep(300); f.rest = () => c && tw(c.position, { y: 0.125 }, 300); },
      async camera(f) { const l = node(f, 'SM_Camera_lens'); l && tw(l.position, { z: 0.05 }, 280, { ease: 'out' }).then(() => { l && tw(l.position, { z: 0 }, 500, { ease: 'out' }); }); const fl = new T.PointLight('#ffffff', 40, 8); fl.position.copy(wp(f, 0, 0.1, 0.2)); root.add(fl); setTimeout(() => { root.remove(fl); }, 140); audio && audio.sfx('shutter'); await ctx.focusOn(f, { dist: 4.4 }); await sleep(200); },
      async wardrobe(f) { const dl = node(f, 'SM_Wardrobe_doorL'), dr = node(f, 'SM_Wardrobe_doorR'); dl && tw(dl.rotation, { y: -1.9 }, 700, { ease: 'out' }); dr && tw(dr.rotation, { y: 1.9 }, 700, { ease: 'out' }); f.rest = () => { dl && tw(dl.rotation, { y: 0 }, 600); dr && tw(dr.rotation, { y: 0 }, 600); f.cloth && f.cloth.forEach((c) => tw(c.position, { x: c.userData.x0 }, 400)); };
        if (!f.cloth) { f.cloth = []; const cols = ['#ff8e84', '#4fd1c5', '#f6e7c8', '#5a8cff', '#c9a7ff', '#ffd27a'];
          const geo = [0, 1].map((k) => { const sh = new T.Shape(); if (k === 0) { sh.moveTo(-0.07, 0); [[-0.17, -0.04], [-0.21, -0.22], [-0.15, -0.25], [-0.12, -0.14], [-0.12, -0.62], [0.12, -0.62], [0.12, -0.14], [0.15, -0.25], [0.21, -0.22], [0.17, -0.04], [0.07, 0]].forEach((q) => sh.lineTo(q[0], q[1])); } else { sh.moveTo(-0.06, 0); [[-0.1, -0.05], [-0.09, -0.3], [-0.21, -0.74], [0.21, -0.74], [0.09, -0.3], [0.1, -0.05], [0.06, 0]].forEach((q) => sh.lineTo(q[0], q[1])); } return new T.ShapeGeometry(sh); });
          for (let i = 0; i < 6; i++) { const sh = new T.Mesh(geo[i % 2], new T.MeshStandardMaterial({ color: cols[i], roughness: 0.85, side: T.DoubleSide })); const so = node(f, 'SOCKET_hanger' + i); const p = so ? so.position.clone() : new T.Vector3(-0.6 + i * 0.24, 2.04, 0); sh.position.set(p.x, p.y, p.z); sh.rotation.y = (i % 2 ? -1 : 1) * 0.12; sh.userData.x0 = sh.position.x; sh.userData.noPick = true; f.mdl.add(sh); f.cloth.push(sh); } }
        f.cloth.forEach((c, i) => { setTimeout(() => tw(c.position, { x: c.userData.x0 + 0.06 }, 300, { ease: 'out' }).then(() => tw(c.position, { x: c.userData.x0 - 0.04 }, 400, { ease: 'inOut' })), i * 90); });
        await ctx.focusOn(f, { dist: 7 }); await sleep(450); },
      async cabinet(f) { const d = node(f, 'SM_Cabinet_door'); d && tw(d.rotation, { y: -1.9 }, 700, { ease: 'out' }); f.rest = () => d && tw(d.rotation, { y: 0 }, 600); puff(wp(f, 0, 1.2, 0.1), '#b8f2ff', 6, 0.4, 1.4, 0.2); await ctx.focusOn(f, { dist: 7 }); await sleep(450); },
      async tv(f) { screenOn('tv', 16); screens.tv.redraw(0); await ctx.focusOn(f, { dist: 7 }); await sleep(300); },
      async kitchen(f) { const lid = node(f, 'SM_Kitchen_lid'); if (lid) { lid.userData.y0 = lid.userData.y0 == null ? lid.position.y : lid.userData.y0; tw(lid.position, { y: lid.userData.y0 + 0.22 }, 380, { ease: 'out' }); tw(lid.rotation, { z: 0.35 }, 380, { ease: 'out' }); } puff(wp(f, 0.45, 1.25, 0.02), '#ffffff', 10, 1.0, 1.8, 0.3); f.rest = () => { if (lid) { tw(lid.rotation, { z: 0 }, 400); tw(lid.position, { y: lid.userData.y0 }, 400); } f.food && f.food.forEach((o) => { o.visible = false; }); };
        if (!f.food) { f.food = []; const mk = (g, m, x, z) => { const o = new T.Mesh(g, m); o.position.set(x, 0.97, z); o.visible = false; o.userData.noPick = true; f.mdl.add(o); f.food.push(o); }; mk(new T.SphereGeometry(0.06, 14, 10), W3D.mat.ceramic({ color: '#ff7f73' }), -0.1, -0.05); mk(new T.SphereGeometry(0.05, 14, 10), W3D.mat.pearl(), 0.05, 0.05); mk(new T.ConeGeometry(0.05, 0.14, 10), W3D.mat.ceramic({ color: '#2bb5ad' }), 0.2, -0.02); mk(new T.TorusGeometry(0.05, 0.02, 8, 16), W3D.mat.gold(), -0.3, 0.05); }
        f.food.forEach((o, i) => { o.visible = true; o.scale.setScalar(0.01); o.position.y = 0.97; setTimeout(() => { tw(o.scale, 1.4, 360, { ease: 'outBack' }); tw(o.position, { y: 1.12 }, 360, { ease: 'out' }).then(() => tw(o.position, { y: 1.0 }, 300, { ease: 'in' })); }, i * 110); });
        await ctx.focusOn(f, { dist: 7 }); await sleep(500); },
      async vanity(f) { const m = node(f, 'SM_Vanity_mirror'); if (m && m.material) { const mt = m.material; if (mt.emissive) { tw(mt, { emissiveIntensity: 1.2 }, 300); mt.emissive.set('#fff1dc'); setTimeout(() => tw(mt, { emissiveIntensity: 0.1 }, 900), 1200); } } pts.vanity.intensity = 14 * (lightBase.vanity / 3); setTimeout(() => { vanBoost = 0; }, 1500); vanBoost = 1; await ctx.focusOn(f, { dist: 6 }); await sleep(350); },
      async crystal(f) { glowBall(f); await ctx.focusOn(f, { dist: 4.4 }); await sleep(900); },
      async easel(f) { const cv = node(f, 'SM_Easel_canvas'), bd = node(f, 'SM_Easel_board'); screenOn('easel', 6); [cv, bd].forEach((o) => { if (o) { o.scale.y = 0.02; tw(o.scale, { y: 1 }, 800, { ease: 'outBack' }); } }); await ctx.focusOn(f, { dist: 6.5 }); await sleep(600); },
      async mailbox(f) { const fl = node(f, 'SM_Mailbox_flag'); if (fl) { fl.rotation.z = -1.5; tw(fl.rotation, { z: 0 }, 500, { ease: 'outBack' }); } f.rest = () => fl && tw(fl.rotation, { z: -1.5 }, 500);
        const env = new T.Mesh(new T.BoxGeometry(0.22, 0.01, 0.15), W3D.mat.paper({ color: '#fffdf2' })); env.userData.noPick = true; const sp = wp(f, 0, 1.3, -0.22); env.position.copy(sp); env.scale.setScalar(0.01); root.add(env);
        tw(env.scale, 1, 250, { ease: 'out' }); tw(env.position, [sp.x, sp.y + 0.55, sp.z - 0.1], 700, { ease: 'out' }); tw(env.rotation, { y: 0.5, x: -0.4 }, 700, { ease: 'out' }); setTimeout(() => { tw(env.scale, 0.01, 300); setTimeout(() => { root.remove(env); env.geometry.dispose(); }, 340); }, 1100);
        audio && audio.sfx('chime'); await ctx.focusOn(f, { dist: 6 }); await sleep(500); },
      async toybox(f) { const lid = node(f, 'SM_Toybox_lid'); lid && tw(lid.rotation, { x: -1.95 }, 600, { ease: 'out' }); f.rest = () => { lid && tw(lid.rotation, { x: 0 }, 500); f.toys && f.toys.forEach((o) => { o.visible = false; }); };
        if (!f.toys) { f.toys = []; const tm = await ld('toys'); ['SM_Toy_whale', 'SM_Toy_star', 'SM_Toy_shell'].forEach((n) => { const o = tm.getObjectByName(n); if (o) { const g = new T.Group(); g.add(o); g.visible = false; g.userData.noPick = true; g.scale.setScalar(1.8); f.mdl.add(g); f.toys.push(g); } }); }
        f.toys.forEach((g, i) => { g.visible = true; g.position.set(0, 0.45, 0); g.scale.setScalar(0.01); setTimeout(() => { tw(g.scale, 1.8, 250, { ease: 'out' }); const tx = (i - 1) * 0.42; tw(g.position, [tx * 0.5, 1.2, 0.0], 380, { ease: 'out' }).then(() => tw(g.position, [tx, 0.46, 0.22 * (i % 2 ? 1 : -1)], 520, { ease: 'in' })); tw(g.rotation, { y: 6.28 * (i + 1), x: 0.4 }, 900, { ease: 'out' }); }, 250 + i * 160); });
        audio && audio.sfx('plop'); await ctx.focusOn(f, { dist: 6 }); await sleep(900); },
      async petbed(f) { const lid = node(f, 'SM_Petbed_lid'); lid && tw(lid.rotation, { x: -1.0 }, 700, { ease: 'out' }); f.rest = () => { lid && tw(lid.rotation, { x: 0 }, 600); }; showPet(f); await ctx.focusOn(f, { dist: 6 }); await sleep(700); }
    };
    let vanBoost = 0;
    fu.forEach((f) => { if (ACT[f.id]) f.act = (c, ff) => ACT[f.id](ff); });

    // 水晶球星塵
    const dustN = 70, dgeo = new T.BufferGeometry(), dpos = new Float32Array(dustN * 3), dseed = [];
    for (let i = 0; i < dustN; i++) { const a = Math.random() * 6.28, b = Math.acos(2 * Math.random() - 1), r = 0.1 + Math.random() * 0.1; dseed.push({ a, b, r, ph: Math.random() }); }
    dgeo.setAttribute('position', new T.BufferAttribute(dpos, 3));
    const star = new T.Points(dgeo, new T.PointsMaterial({ map: dotTex, color: '#cfe8ff', size: 0.03, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending })); star.frustumCulled = false; star.userData.noPick = true; star.visible = false;
    let ballT = -1, ballF = null;
    function glowBall(f) { ballF = f; ballT = 0; star.visible = true; f.group.add(star); star.position.set(0, 0.23, 0); star.scale.setScalar(1); audio && audio.sfx('chime'); }
    function stepBall(dt) {
      if (ballT < 0) return; ballT += dt; const k = ballT / 2.4; if (k >= 1) { ballT = -1; star.visible = false; star.material.opacity = 0; return; }
      const conv = Math.min(1, k * 1.5); const pa = dgeo.attributes.position;
      for (let i = 0; i < dustN; i++) { const s = dseed[i], rr = s.r * (1 - conv * 0.9) * (1 + Math.sin(ballT * 3 + i) * 0.1), a = s.a + ballT * (1.2 + s.ph); pa.setXYZ(i, Math.cos(a) * Math.sin(s.b) * rr * 1.1, Math.cos(s.b) * rr, Math.sin(a) * Math.sin(s.b) * rr * 1.1); }
      pa.needsUpdate = true; star.material.opacity = Math.sin(k * PI) * 0.95;
    }

    // —— 寵物（沿用 Pet 的資料；沒有寵物就不出現） —— //
    let petObj = null;
    const pd = ctx.pet.data && ctx.pet.data.pets && ctx.pet.data.pets.length ? (ctx.pet.data.pets.find((p) => p.id === ctx.pet.data.active) || ctx.pet.data.pets[0]) : null;
    if (pd) {
      const pal = pd.pal || {}, pick = (...ks) => { for (const k of ks) if (typeof pal[k] === 'string' && /^#/.test(pal[k])) return pal[k]; const v = Object.values(pal).find((x) => typeof x === 'string' && /^#/.test(x)); return v || '#ffd6e6'; };
      const body = pick('body', 'main', 'a', 'c1', 'base'), g = new T.Group(); g.name = 'pet';
      const bm = W3D.mat.felt({ color: body, repeat: 3 });
      const b = new T.Mesh(new T.SphereGeometry(0.2, 24, 16), bm); b.scale.set(1, 0.9, 1); b.position.y = 0.18; g.add(b);
      for (const sx of [-1, 1]) { const ear = new T.Mesh(new T.ConeGeometry(0.07, 0.16, 12), bm); ear.position.set(sx * 0.12, 0.38, 0); ear.rotation.z = -sx * 0.25; g.add(ear); const eye = new T.Mesh(new T.SphereGeometry(0.026, 10, 8), new T.MeshStandardMaterial({ color: '#1a1030' })); eye.position.set(sx * 0.075, 0.23, 0.17); g.add(eye); const ch = new T.Mesh(new T.SphereGeometry(0.03, 10, 8), new T.MeshStandardMaterial({ color: '#ff9bb8', roughness: 0.9 })); ch.scale.set(1.2, 0.7, 0.5); ch.position.set(sx * 0.12, 0.17, 0.17); g.add(ch); }
      baker.bake(g, { flat: true });   // 身體＋耳朵、眼睛＋腮紅烘成一個 mesh
      g.scale.setScalar(1.3); g.visible = false; let petCast = false; g.traverse((o) => { o.userData.noPick = true; if (o.isMesh) { o.castShadow = !petCast; petCast = true; } }); root.add(g);
      petObj = { g, tx: 0, tz: 0, walking: false, name: pd.name || '寵物', phase: 0 };
      { const bh = byId.petbed.home; g.position.set(bh.x + 0.1, 0, bh.z + 0.95); g.visible = true; }
    }
    function showPet(f) {
      if (!petObj) return; const g = petObj.g; const p = f.group.localToWorld(new T.Vector3(0, 0.15, 0.1)); g.position.copy(p); g.visible = true; g.scale.setScalar(0.01);
      tw(g.scale, 1.3, 450, { ease: 'outBack' }); tw(g.position, [p.x, p.y + 0.6, p.z + 0.2], 320, { ease: 'out' }).then(() => tw(g.position, [p.x, p.y + 0.12, p.z + 0.5], 380, { ease: 'in' })); petObj.home = [p.x, p.y + 0.12, p.z + 0.5];
      setTimeout(() => { if (petObj && !petObj.walking) petObj.g.visible = true; }, 800);
    }
    function stepPet(dt, t) {
      if (!petObj || !petObj.g.visible) return; const g = petObj.g;
      if (petObj.walking) { const dx = petObj.tx - g.position.x, dz = petObj.tz - g.position.z, d = Math.hypot(dx, dz); if (d < 0.08) { petObj.walking = false; } else { const v = Math.min(d, dt * 1.6); g.position.x += dx / d * v; g.position.z += dz / d * v; g.rotation.y = Math.atan2(dx, dz); petObj.phase += dt * 12; g.position.y = 0.0 + Math.abs(Math.sin(petObj.phase)) * 0.14; } }
      else { g.position.y += (0 - g.position.y) * 0.2; g.scale.y = 1.3 * (1 + Math.sin(t * 2.2) * 0.02); }
    }

    // —— 裝修 —— //
    function applyDecor(rsx, quiet) {
      const w = WALLS.find((x) => x.id === rsx.wall) || WALLS[0], fl = FLOORS.find((x) => x.id === rsx.floor) || FLOORS[0], fr = FRAMES.find((x) => x.id === rsx.frame) || FRAMES[0];
      const set = (cache, name, col) => { const m = cache.get(name); if (m && m.color) { if (quiet) m.color.set(col); else tw(m.color, col, 450); } };
      walls.forEach((x) => x.mdl.traverse((o) => { if (o.isMesh && o.userData.mn === 'plaster_navy' && o.material && o.material.color) { const c = o.material.color; if (quiet) c.set(w.css); else tw(c, w.css, 450); } if (o.isMesh && o.userData.mn === 'brass' && o.material && o.material.color) { const c = o.material.color; if (quiet) c.set(fr.css); else tw(c, fr.css, 450); } }));
      floor.traverse((o) => { if (o.isMesh && o.userData.mn === 'marble_floor' && o.material && o.material.color) { const c = o.material.color; if (quiet) c.set(fl.css); else tw(c, fl.css, 450); } });
      if (!quiet) ctx.audio && ctx.audio.sfx('switch');
    }

    // —— 日夜・天氣 —— //
    let aw = 1, night = 0, wxs = null, roofOn = false;
    const emis = []; fu.forEach((f) => { f.group.traverse((o) => { if (o.isMesh && o.userData.mn && /^emissive_/.test(o.userData.mn)) emis.push(o); }); });
    emis.forEach((o) => { if (o.material && o.material.emissiveIntensity != null) { const u = o.material.userData; if (u.ei0 == null) u.ei0 = o.material.emissiveIntensity; o.userData.ei0 = u.ei0; } });   // 原始亮度現在就記（同一支材質好幾件共用，等 update 才記會連乘）
    const tmpC = new T.Color();
    const B0 = { minX: -3.58, maxX: 3.58, minZ: -2.88, maxZ: 2.88 }; let occ = null;
    try { occ = occupancy(T, [decoRaw], B0, fu.filter((f) => f.kind === 'floor' && f.home).map((f) => { const w = f.footprint[0] / 2, d = f.footprint[1] / 2, c = Math.abs(Math.cos(f.home.ry || 0)), sn = Math.abs(Math.sin(f.home.ry || 0)); return { x: f.home.x, z: f.home.z, hx: c * w + sn * d, hz: sn * w + c * d }; })); } catch (e) { occ = null; }
    function update(dt, t, live, wx) {
      night = live.night; wxs = wx;
      const calm = !!live.calm, tr0 = t; if (calm) t = 0;     // 減少動態效果：魚、水母、氣泡、焦散停在靜止姿勢（餵魚時魚照樣游過去吃）
      const d = wx.dark, fl = wx.flash;
      L.sun.intensity = (lightBase.sun * (1 - night) + 0.3 * night) * (1 - d * 0.7) * aw + fl * 4;
      L.sun.color.set('#cfeaff').lerp(tmpC.set('#7c93ff'), night);
      L.fill.intensity = (lightBase.fill * (1 - night * 0.72)) * (1 - d * 0.3) * (0.35 + 0.65 * aw) + fl * 1.2;
      L.spot.intensity = (lightBase.spot * (1 - night * 0.8)) * (1 - d * 0.6) * aw;
      const nb = 0.8 + night * 1.2;
      pts.tank.intensity = lightBase.tank * (tankLightK * 0.85 + 0.15) * nb * aw;
      pts.desk.intensity = lightBase.desk * nb * aw * (1 + (scrOn.desk ? 0.3 : 0)); pts.vanity.intensity = lightBase.vanity * (nb + vanBoost * 3) * aw; pts.jelly.intensity = lightBase.jelly * nb * aw * (1 + jellyFx[0].glow * 2); pts.cab.intensity = lightBase.cab * nb * aw;
      stage.scene.environmentIntensity = 0.8 * (1 - night * 0.7) * (1 - d * 0.15);
      stage.exposure = (1.1 - night * 0.2) * (0.8 + 0.2 * aw) * (1 - d * 0.1);
      const fogD = (0.012 + night * 0.006 + wx.fog * 0.03) * (0.6 + 0.4 * aw);
      if (fog) { fog.color.copy(sea.fogColor); fog.density = fogD; }
      tankLightK += ((tankLight ? 1 : 0) - tankLightK) * (1 - Math.exp(-dt * 4));
      if (lampMesh && lampMesh.material && lampMesh.material.emissiveIntensity != null) lampMesh.material.emissiveIntensity = 2.6 * tankLightK;
      water.material.opacity = 0.1 + 0.1 * tankLightK;
      emis.forEach((o) => { if (o.material && o.material.emissiveIntensity != null && o.userData.mn !== 'emissive_aqua') { o.material.emissiveIntensity = (o.userData.ei0 == null ? (o.userData.ei0 = o.material.emissiveIntensity) : o.userData.ei0) * (0.7 + night * 1.0) * aw; } });
      { const k = (1 - night * 0.88) * (1 - d * 0.65); if (sea.caus.material.uniforms) sea.caus.material.uniforms.uK.value = 0.07 * k; if (floorCaus.material.uniforms) floorCaus.material.uniforms.uK.value = 0.065 * k; if (spotCaus && spotCaus.uniforms) spotCaus.uniforms.uK.value = 0.12 * k * aw; }
      sea.update(calm ? 0 : dt, t, live, wx);
      stepTank(calm && !foods.some((fd) => fd.live) ? 0 : dt, t);   // dt＝0：魚停在原位，但矩陣照算（水族箱被拖走時魚要跟著）
      stepScreens(dt, tr0); stepPuffs(dt); stepBall(dt); stepPet(dt, t);
      // 水母：脈動、浮動、發光
      jellyFx.forEach((j, i) => { const p = Math.sin(t * 1.6 + j.ph); j.glow = Math.max(0, j.glow - dt * 0.5);
        if (j.bell) j.bell.scale.set(1 - p * 0.06, 1 + p * 0.1, 1 - p * 0.06); if (j.tent) { j.tent.rotation.z = Math.sin(t * 0.9 + j.ph) * 0.1; j.tent.rotation.x = Math.cos(t * 0.8 + j.ph) * 0.08; j.tent.scale.y = 1 + p * 0.08; }
        if (j.core && j.core.material && j.core.material.emissiveIntensity != null) j.core.material.emissiveIntensity = (1.6 + night * 1.4 + j.glow * 3) * aw;
        if (!j.hold) j.group.position.y = j.base[1] + Math.sin(t * 0.5 + j.ph) * 0.12 * aw; if (!calm) j.group.rotation.y += dt * 0.15; });
      // 收音機震動
      const rf = byId.radio; if (rf && audio && audio.radioOn && !calm) { rf.group.position.y = (rf.home.y || 0) + Math.abs(Math.sin(t * 9)) * 0.006; } else if (rf && !rf.dragging) { /* 落地 */ }
      if (screens.dial && audio && audio.radioOn) { /* 頻道指針保持 */ }
      // 手機鎖屏的時間每分鐘更新
      if (screens.phone && !scrOn.phone && frameMin !== (new Date().getMinutes())) { frameMin = new Date().getMinutes(); screens.phone.redraw(t); }
    }
    let frameMin = -1;
    byId.radio.actions = [{ id: 'play', n: '開關音樂', fn: () => { audio && audio.start(); const on = audio && audio.radio(); const s = screens.dial; if (s) { s.st.on = !!on; s.st.tune = on ? 0.64 : 0.35; s.redraw(0); } ctx.say(on ? '收音機：深海電台' : '收音機已關'); } }];

    function reveal(v, instant) {
      const e = (x) => x * x * (3 - 2 * x);
      walls.forEach((w, i) => { w.intro = instant ? 1 : e(Math.min(1, Math.max(0, (v - 0.02 * i) / 0.5))); });
      arch.visible = v > 0.001; const fs = instant ? 1 : 0.4 + 0.6 * e(Math.min(1, v / 0.55)); floor.scale.set(fs, 1, fs); rug.visible = v > 0.35 || instant;
      fu.forEach((f) => {
        const hp = f.home || { x: 0, z: 0 }; const dn = Math.min(1, Math.hypot(hp.x - 2.75, hp.z - 0.05) / 7), delay = 0.28 + 0.5 * dn, k = instant ? 1 : Math.min(1, Math.max(0, (v - delay) / 0.26));
        const base = f.def && f.def.scale ? f.def.scale : f.kind === 'fixed' && f.id.indexOf('jelly') === 0 ? f.s : 1;
        const o = k >= 1 ? 1 : k <= 0 ? 0.0001 : 1 + Math.pow(k - 1, 3) * 2.2 + Math.pow(k - 1, 2) * 1.2 * 0;
        const easeBack = k >= 1 ? 1 : k <= 0 ? 0 : 1 + 1.7 * Math.pow(k - 1, 3) + 0.7 * Math.pow(k - 1, 2);
        const s = Math.max(0.0001, easeBack) * (f.def && f.def.scale ? f.def.scale : f.s || 1);
        f.group.scale.setScalar(s); f.group.visible = k > 0 || instant;
      });
    }

    const room = {
      furniture: fu, walls, supports: supportsAll, floor: floorPick, bounds: B0, skipped,
      blockAt(x, z, hx, hz) { return !!(occ && occ.hit(x, z, hx, hz)); },
      adopt(f, model, all) { baker.bake(model, { scope: 'furn', foldKinds: FOLD_FURN, deep: true }); model.traverse((o) => { if (o.isMesh) o.userData.fidRoot = f.id; }); shadowLite(T, all || fu, KEEP); },
      decor: { wall: WALLS, floor: FLOORS, frame: FRAMES },
      update, applyDecor, reveal,
      awake(v) { aw = v; },
      setNight(n) { /* 由 update 逐幀緩動 */ },
      setWeather(name) { },
      setRoof(on, quiet) { roofOn = on; if (quiet) { roof.visible = on; roof.position.y = 3.2; return; } if (on) { roof.visible = true; roof.position.y = 4.8; tw(roof.position, { y: 3.2 }, 800, { ease: 'out' }); } else tw(roof.position, { y: 4.8 }, 500, { ease: 'in' }).then(() => { if (!roofOn) roof.visible = false; }); },
      audio(a) { a.attach('tank', tankF.group, {}); const winObj = fu.find((f) => f.id === 'window'); winObj && a.attach('window', winObj.group, {}); a.attach('radio', byId.radio.group, {}); },
      onQuality() { baker.requalify(); lightBudget(); },
      floorTap(p, c) { if (petObj && petObj.g.visible) { petObj.walking = true; petObj.tx = Math.max(-3.4, Math.min(3.4, p.x)); petObj.tz = Math.max(-2.7, Math.min(2.7, p.z)); audio && audio.sfx('tap'); }
        const ring = new T.Mesh(new T.RingGeometry(0.05, 0.08, 32), new T.MeshBasicMaterial({ color: '#bff3ff', transparent: true, opacity: 0.8, depthWrite: false })); ring.rotation.x = -PI / 2; ring.position.set(p.x, 0.03, p.z); ring.userData.noPick = true; root.add(ring);
        tw(ring.scale, 9, 900, { ease: 'out' }); tw(ring.material, { opacity: 0 }, 900, { ease: 'out' }).then(() => { root.remove(ring); ring.geometry.dispose(); ring.material.dispose(); }); },
      dispose() { sea.dispose(); baker.dispose(); }
    };
    tr('done');
    room.setObjects = { ACT, byId, screens, pts, L, sea, foods, tankF, feed, petObj };
    room.rig = { L, pts }; room.flat = (m) => baker.flat(m);
    return room;
  }
};
