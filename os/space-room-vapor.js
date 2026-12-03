/* WARMTH 3D SPACE · 蒸汽夢境 Vapor Dream（對應開場主題「蒸汽夢境」vapor）。
   一間漂浮在霓虹格線上的虹彩玻璃亭：深靛紫的拱廊牆與鉻框、深色鏡面地板，後牆大拱窗前是錯層的「懸浮圓台」（玫瑰石檯面、圓弧虹彩玻璃隔屏、鉻環吊燈）；
   家具是珍珠白烤漆配鉻，每件各有一個重點色（珊瑚粉沙發、青綠衣櫃、桃色梳妝台、亮粉吧台…），窗外是粉紫薄荷的漸層天空與漂浮的珍珠球、鉻環。
   格局：門在後牆右側；左牆是展示櫃、電視、梳妝台；電腦桌是前面的中島；主角流體雕塑在右側圓台。
   家具與建築是 Blender 做的 GLB（tools/blender/space/vapor），組裝在 space-kit.js；這裡放材質、窗外、主角（流體雕塑、懸浮雕塑、稜鏡）與專屬互動：
   觸碰流體、旋轉雕塑、改變光線折射、切換空間色彩。介面同 space-room-ocean.js 檔頭。 */
import { buildRoom } from './space-kit.js';
import { makeSky, makeHalo, ring, drift, glow, dotMap } from './space-sky.js';
import * as TX from './space-tex.js';
import { vista } from './space-vista.js';

const PI = Math.PI;
const DECK = { x: 0, z: -1.75, r: 1.85, h: 0.2 };   // 懸浮圓台（和 tools/blender/space/vapor/arch.py 的 DCX／DCZ／DR／DH 同一組數字）
const WALLS = [
  { id: 'lilac', name: '暮光紫', css: '#3d2c96' }, { id: 'pearl', name: '珍珠白', css: '#d6ccec' }, { id: 'peach', name: '莓果', css: '#b83a78' }, { id: 'mint', name: '潟湖', css: '#1d7f86' }, { id: 'sky', name: '午夜藍', css: '#243a9a' }
];
const tiles = (pal, o = {}) => (W) => { const T = W.T, tx = TX.mirrorTiles(T, W, { pal }); const m = new T.MeshPhysicalMaterial({ map: tx.map, bumpMap: tx.bump, bumpScale: 0.4, roughness: 0.3, metalness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.14, envMapIntensity: 0.55, iridescence: 0.35, iridescenceIOR: 1.5, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 480, color: o.color || '#ffffff' }); m.userData.w3dKeep = true; return m; };
const FLOORS = [
  { id: 'pearl', name: '暮光鏡面', css: '#2a2078', make: tiles(['#30268a', '#150b48', '#b8a8ff']) },
  { id: 'rose', name: '玫瑰鏡面', css: '#c8508a', make: tiles(['#d86a9a', '#6a1e5a', '#ffd8ec']) },
  { id: 'mint', name: '潟湖鏡面', css: '#2a9a96', make: tiles(['#3ab0a8', '#0e3a5a', '#d0fff4']) },
  { id: 'mirror', name: '黑曜鏡面', css: '#14101e', make: tiles(['#2a2438', '#0a0814', '#b8b0e8']) }
];
const FRAMES = [
  { id: 'chrome', name: '鉻銀', css: '#eef1f5' }, { id: 'rose', name: '玫瑰金屬', css: '#f0b8c0' }, { id: 'champ', name: '香檳', css: '#e8d8b0' }, { id: 'sky', name: '冰藍', css: '#b8d8ff' }
];
const MOODS = [
  { id: 'candy', name: '糖果粉紫', css: '#d8a0ff', day: ['#a888e8', '#f0a8e0', '#ffe0f0'], night: ['#120a2a', '#2a1450', '#5a2a78'], halo: ['#f0c8f8', '#6a4a98'], fill: '#e8d0ff', fog: '#d8b8f0' },
  { id: 'mint', name: '薄荷汽水', css: '#80f0d0', day: ['#58c8d8', '#a8f0e0', '#f0fff4'], night: ['#082028', '#103a44', '#1a6a6a'], halo: ['#c0f8e8', '#3a8a80'], fill: '#c8fff0', fog: '#a0e8d8' },
  { id: 'sunset', name: '日落蜜桃', css: '#ffa080', day: ['#e87aa0', '#ffb090', '#fff0d0'], night: ['#240c20', '#4a1a38', '#8a3a50'], halo: ['#ffd0b0', '#9a5a70'], fill: '#ffe0d0', fog: '#f0b0a0' },
  { id: 'aurora', name: '極光', css: '#80c8ff', day: ['#6890f0', '#a8c8ff', '#f0e8ff'], night: ['#04081c', '#0c2050', '#1a5a7a'], halo: ['#b8d8ff', '#3a5a9a'], fill: '#d0e8ff', fog: '#a0c0f0' }
];

const CFG = {
  id: 'vapor', dir: 'vapor', glbs: ['fluid', 'sculpt'],
  shell: {
    walls: [{ glb: 'shell_back', pos: [0, 0, -3.12], ry: 0, n: [0, -1], id: 'back' }, { glb: 'shell_front', pos: [0, 0.003, 3.12], ry: PI, n: [0, 1], id: 'front' },
      { glb: 'shell_left', pos: [-3.82, 0.003, 0], ry: PI / 2, n: [-1, 0], id: 'left' }, { glb: 'shell_right', pos: [3.82, 0.003, 0], ry: -PI / 2, n: [1, 0], id: 'right' }],
    floor: 'floor', rug: 'rug', rugAt: [0, DECK.h + 0.006, -0.98], statics: [{ glb: 'deco' }],
    window: { pos: [0, 1.95, -2.9], size: [2.2, 2.0] }, door: { pos: [2.6, 1.05, -2.96], size: [1.2, 2.2, 0.3], wall: 'back', leaf: 'SM_WallC_door' }
  },
  levelAt: (x, z) => (Math.hypot(x - DECK.x, z - DECK.z) < DECK.r - 0.02 && z > -3.05 ? DECK.h : 0),
  /** 圓台邊緣：家具的佔地要嘛整個在台上、要嘛整個在台下（連踏階一起讓開），不能跨在邊上——跨著的話桌腳會插進檯面與隔屏。 */
  blockAt(x, z, hx, hz) {
    const dx = Math.abs(x - DECK.x), dz = Math.abs(z - DECK.z), far = Math.hypot(dx + hx, dz + hz), near = Math.hypot(Math.max(0, dx - hx), Math.max(0, dz - hz));
    return !(far <= DECK.r - 0.03 || near >= DECK.r + 0.12);
  },
  env: 'studio', envIntensity: 0.9, exposure: 1.06, exposureNight: 0.24, envNight: 0.75, ringCol: '#f0e0ff', puffCol: '#f0e0ff', starCol: '#f0e0ff', mirrorGlow: '#fff0ff', roofTint: '#f0e0ff', roofRib: '#eef1f5',
  clothCols: ['#d8a0ff', '#80f0d0', '#ffd0e0', '#a0c8ff', '#fff0c0', '#ffb0a0'], foodCols: ['#ff9ac8', '#fff', '#80f0d0', '#c8b0ff'],
  fog: { day: '#b890e8', night: '#140a2a', d: 0.008, dn: 0.008 },
  light: {
    fill: 0.8, sun: 1.65, spot: 16, sunDay: '#ffd8f0', sunNight: '#9a88ff', sunNightK: 0.35, fillNight: 0.6, nbDay: 1.0, nbNight: 1.4,
    fillCfg: { sky: '#d8c4ff', ground: '#3a2a78', intensity: 0.85 }, sunCfg: { color: '#ffd8f0', intensity: 1.9 }, spotCfg: { color: '#ffe0ff', intensity: 20, angle: 0.5 },
    points: {
      fluid: { pos: [2.8, 1.6, 0.2], color: '#ff9ae0', intensity: 5, distance: 6, base: 4.6 },
      halo: { pos: [0, 2.5, -1.6], color: '#ff8ad8', intensity: 5, distance: 6.5, base: 5.5 },
      neonL: { pos: [-3.3, 2.2, 0.0], color: '#ff7a5a', intensity: 5, distance: 6, base: 5.5 },
      prism: { pos: [0.3, 1.2, 0.7], color: '#9ae8ff', intensity: 3, distance: 4, base: 2.6 },
      lamp: { pos: [0.5, 1.75, -2.1], color: '#ffb0e8', intensity: 3, distance: 4.5, base: 3.2 },
      desk: { pos: [-1.2, 1.4, 1.7], color: '#c8e8ff', intensity: 3, distance: 4.5, base: 2.6 },
      vanity: { pos: [-3.0, 1.5, 1.9], color: '#ffd8c8', intensity: 3, distance: 4.5, base: 2.6 },
      cab: { pos: [-3.1, 2.0, -1.6], color: '#d0f0ff', intensity: 2.5, distance: 3.5, base: 2.2 },
      door: { pos: [2.6, 2.3, -2.5], color: '#8af0ff', intensity: 3, distance: 5, base: 3 }
    },
    prio: ['fluid', 'halo', 'neonL', 'prism', 'lamp', 'door', 'cab', 'vanity', 'desk']
  },
  decor: { wall: WALLS, floor: FLOORS, frame: FRAMES, extra: MOODS },
  decorMats: { wall: ['lacquer_wall'], frame: ['chrome'], floor: ['marble_pearl'] },
  screen: {
    name: '蒸汽夢境', bg: ['#6a48c8', '#e898d8', '#2a1a5a'], glow: '255,224,255', acc: ['#d8a0ff', '#80f0d0', '#ffd0e0', '#a0c8ff', '#fff0c0'], ink: '#f4ecff', panel: 'rgba(30,18,70,.72)', bar: 'rgba(30,18,70,.55)',
    deskTag: '熱門話題 · 蒸汽夢境', posts: ['今天的光折射出七種顏色', '流體雕塑又換了新顏色', '誰在玻璃屋頂上畫了彩虹？', '深夜的城市像一杯汽水'],
    tvTitle: '極光頻道  ·  蒸汽波', tvBg: ['#5a38c0', '#e078d0', '#1a1048'], tvScene(g, w, h, t) {
      for (let k = 0; k < 4; k++) { g.strokeStyle = `hsla(${(k * 60 + t * 30) % 360},90%,75%,.55)`; g.lineWidth = 16; g.beginPath(); for (let x = 0; x <= w; x += 16) { const y = 120 + k * 28 + Math.sin(x * 0.012 + t * 1.2 + k) * 34; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
      g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(w - 120, 90, 38, 0, 7); g.fill(); },
    phoneBg: ['#7a58d8', '#c070d0', '#2a1458'], phoneGlow: '230,200,255', phoneRows: [['TA', '今天的雲是粉紫色的'], ['群聊', '[圖片] 流體換新顏色了'], ['信箱', '收到一道彩虹']],
    consoleBg: '#1a1048', dialName: '蒸汽電台', dialBg: ['#f4e8ff', '#cfb8f0'], easelBg: ['#d8c8ff', '#f0b0e0', '#a8e0f0', '#3a2a7a'], easelTitle: 'Vapor Dream · no.7',
    easelArt(g, w, h, t) { const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#9a78f0'); bg.addColorStop(0.5, '#f0a8e0'); bg.addColorStop(1, '#a8f0e0'); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(w * 0.5, h * 0.4, 70, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 4; for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(w * 0.5, h * 0.4, 110 + k * 12, 34 + k * 6, 0.3 * k, 0, 7); g.stroke(); } g.fillStyle = 'rgba(255,255,255,.5)'; g.font = 'italic 14px serif'; g.fillText('Vapor Dream · no.7', 24, h - 20); }
  },
  mats(W3D, T) {
    return {
      lacquer_wall: { color: '#3d2c96' }, lacquer_pearl: { color: '#f4f0ff' }, lacquer_indigo: { color: '#1c1058', roughness: 0.25 }, darkWood_cocoa: { color: '#5a3b66', repeat: 1.2 }, emissive_cyan: { color: '#8af0ff', intensity: 2.4 },
      lacquer_teal: { color: '#16a39e' }, lacquer_mint: { color: '#8eeeda' }, lacquer_pink: { color: '#ff4f9c' }, lacquer_peach: { color: '#ffb294' }, lacquer_sky: { color: '#86c2ff' }, lacquer_coral: { color: '#ff6a8a' },
      velvet_coral: { color: '#ff5c86', repeat: 5 }, velvet_mint: { color: '#58dcbc', repeat: 5 }, plastic_teal: { color: '#1aa8a0' }, ceramic_teal: { color: '#1fb0ae' }, ceramic_sun: { color: '#ffc24a' },
      marble_deck: () => W3D.mat.marble({ tone: 'rose', polish: 0.92, repeat: 0.9, color: '#ffa8c6' }),
      acrylic_screen: () => { const m = new T.MeshPhysicalMaterial({ color: '#e6d6ff', roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.34, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 620, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 2.4, side: T.DoubleSide, depthWrite: false }); m.userData.w3dKeep = true; return m; },   // ↑ 圓弧隔屏：半透明的虹彩鍍膜玻璃
      frostedGlass_pink: { tint: '#ffc4e4', roughness: 0.3, cheap: true }, art_rug_vapor: () => new T.MeshStandardMaterial({ map: TX.rugVapor(T, W3D), roughness: 0.8, metalness: 0.05, emissive: new T.Color('#ffffff'), emissiveMap: null, emissiveIntensity: 0 }), lacquer_lilac: { color: '#b49cf6' }, velvet_lilac: { color: '#9a7cf2', repeat: 5 }, velvet_peach: { color: '#ffb0a8', repeat: 5 },
      chrome: () => W3D.mat.silver({ color: '#f2eaff' }), pearl: {}, pearl_sky: { color: '#cfe6ff' }, marble_white: { tone: 'white', polish: 0.9, repeat: 1.2 }, marble_pearl: () => FLOORS[0].make(W3D),
      frostedGlass_lilac: { tint: '#d8c8ff', roughness: 0.3, cheap: true }, opticalGlass_irid: { variant: 'coated', tint: '#f4e6ff', cheap: true }, opticalGlass: { variant: 'dispersive', tint: '#f4eaff', cheap: true },
      emissive_pink: { color: '#ffb8e0', intensity: 2.2 }, emissive_warm: { color: '#ffe0f0', intensity: 2.0 },
      felt_lilac: { color: '#d8c8ff', repeat: 5 }, felt_peach: { color: '#ffd0c0', repeat: 5 }, leather_pearl: { color: '#efe6ff', repeat: 4 }, leather_peach: { color: '#ffc8b8', repeat: 4 },
      plastic_pink: { color: '#ff9ac8' }, plastic_mint: { color: '#80f0d0' }, plastic_sky: { color: '#8ac8ff' }, paper_pearl: { color: '#f8f4ff', repeat: 3 },
      ceramic_pink: { color: '#ffc0d8' }, ceramic_mint: { color: '#b8f0dc' }, ceramic_lilac: { color: '#d0c0ff' }, ceramic_peach: { color: '#ffd0b8' }, ceramic_sky: { color: '#b8dcff' }, iron: {},
      blackStone_x: { color: '#1a1236', polish: 0.9 }
    };
  },
  canon: { ceramic_mint: 'plastic_mint', felt_peach: 'velvet_peach', felt_lilac: 'velvet_lilac', ceramic_lilac: 'velvet_lilac', plastic_pink: 'ceramic_pink', blackStone_x: 'lacquer_indigo', darkWood_cocoa: 'lacquer_indigo', leather_pearl: 'pearl', ceramic_sky: 'pearl_sky' },
  names: { sofa: '雲朵沙發', coffee: '鉻腳茶几', chair: '鉻環轉椅', desk: '電腦', wardrobe: '虹彩衣櫃', cabinet: '玻璃展示櫃', tv: '電視', kitchen: '汽水吧台', vanity: '梳妝台', vstool: '圓凳', easel: '畫架', mailbox: '郵筒', toybox: '玻璃方塊箱', petbed: '玻璃罩寵物窩', cstool: '稜鏡底座', radio: '收音機', crystal: '光譜稜鏡' },
  tips: { crystal: '點一下，光穿過稜鏡折出彩虹，改變房間的光。', radio: '點一下打開一起聽；長按可以開關蒸汽波、換下一首。', petbed: '玻璃罩升起，寵物探出頭。' },
  drop: ['aquarium'],
  heroes: [
    { id: 'fluid', glb: 'fluid', name: '流體雕塑', kind: 'floor', fp: [1.9, 1.9], home: { x: 2.8, z: 0.2, ry: 0 }, tip: '碗裡的虹彩流體。點一下觸碰它，漣漪會散開、顏色也跟著變。', focus: 8 },
    { id: 'sculpt', glb: 'sculpt', name: '懸浮雕塑', kind: 'floor', fp: [1.0, 1.0], home: { x: 1.3, z: 0.95, ry: 0 }, tip: '三個互鎖的鉻環。點一下，讓它們轉起來。', focus: 6.5 }
  ],
  // 格局：圓台上是沙發與茶几；門在後牆右側、郵筒在門邊；左牆由後往前是展示櫃、電視、梳妝台；電腦桌是前面的中島；吧台在右前
  home: {
    sofa: { x: 0, z: -2.42 }, coffee: { x: 0, z: -0.98 }, wardrobe: { x: -2.75, z: -2.67 }, mailbox: { x: 3.32, z: -2.5, ry: 0 },
    cabinet: { x: -3.4, z: -1.6, ry: PI / 2 }, tv: { x: -3.38, z: 0, ry: PI / 2 }, vanity: { x: -3.38, z: 1.9, ry: PI / 2 }, vstool: { x: -2.62, z: 1.9, ry: -PI / 2 },
    desk: { x: -1.2, z: 1.75, ry: 0 }, chair: { x: -1.2, z: 2.5, ry: PI }, easel: { x: -1.95, z: 0.35, ry: 0.5 }, toybox: { x: -0.6, z: 0.78, ry: 0.2 },
    petbed: { x: 0.25, z: 1.98, ry: -0.2 }, cstool: { x: 0.3, z: 0.72 }, kitchen: { x: 2.3, z: 2.15, ry: 0.3 }
  },
  scale: { tv: 0.92, wardrobe: 1.04, kitchen: 0.96, cabinet: 1.05 },
  // 同一套模型，每件家具自己的重點色（GLB 材質名 → 這個房間的材質）
  tint: {
    sofa: { velvet_lilac: 'velvet_coral', velvet_peach: 'velvet_mint', pearl_sky: 'pearl' }, vstool: { velvet_lilac: 'velvet_coral' }, cstool: { velvet_lilac: 'velvet_mint' }, chair: { velvet_peach: 'velvet_mint' },
    wardrobe: { lacquer_pearl: 'lacquer_teal', lacquer_lilac: 'lacquer_mint' }, tv: { lacquer_lilac: 'lacquer_pink' }, desk: { lacquer_lilac: 'lacquer_sky' },
    kitchen: { lacquer_pearl: 'lacquer_pink', lacquer_lilac: 'lacquer_pearl' }, vanity: { lacquer_pearl: 'lacquer_peach', lacquer_lilac: 'lacquer_pearl' },
    mailbox: { lacquer_lilac: 'lacquer_teal' }, fluid: { lacquer_lilac: 'lacquer_indigo' }, coffee: { frostedGlass_lilac: 'frostedGlass_pink' }, easel: { lacquer_lilac: 'lacquer_coral' },
    radio: { lacquer_pearl: 'lacquer_coral', lacquer_lilac: 'lacquer_pearl' }, toybox: { velvet_lilac: 'velvet_mint' }
  },
  audioHero: 'fluid',
  async outside({ ctx, W3D, T }) {
    const g = new T.Group(); g.name = 'outside'; g.userData.noPick = true; ctx.scene.add(g);
    const sky = makeSky(T, g, { day: ['#a888e8', '#f0a8e0', '#ffe0f0'], night: ['#120a2a', '#2a1450', '#5a2a78'], stars: 1, irid: 1 });
    const halo = makeHalo(T, g, { inner: '#f0c8f8', outer: '#6a4a98', radius: 46, y: -1.2, irid: 1 });
    const sun = glow(T, g, { pos: [-18, 30, -90], size: 44, color: '#fff0f8', opacity: 0.9, additive: true });
    const orbs = ring(T, g, new T.SphereGeometry(1, 24, 16), W3D.mat.pearl(), 36, { r0: 42, r1: 78, y: 1, yr: 24, s0: 0.9, s1: 3.4, seed: 41 });
    const rings = ring(T, g, new T.TorusGeometry(1.4, 0.07, 10, 40), W3D.mat.chrome(), 14, { r0: 42, r1: 78, y: 3, yr: 24, s0: 1.0, s1: 2.8, seed: 77 });
    rings.rotation.x = 0.5;
    const bubbles = drift(T, g, { count: Math.round(50 * Math.max(0.5, W3D.Q.density)), box: [18, 12, 10], center: [-0.9, 0, -9], map: dotMap(T, 'ring'), color: '#f4e0ff', size: 0.5, fall: -0.3, sway: 0.9, opacity: 0.7, additive: true, seed: 5 });
    const vs = vista(T, W3D, g, { size: [1024, 640], panels: [{ pos: [0, 1.58, -3.27], w: 7.5, h: 3.1 }, { pos: [-3.97, 1.58, 0], ry: PI / 2, w: 6.2, h: 3.1 }], paintDay: (c, w, h) => TX.vaporScape(c, w, h, false), paintNight: (c, w, h) => TX.vaporScape(c, w, h, true) });
    // 平台下方：霓虹格線地面（漂浮感）、柔影與近景漂浮的珍珠球／鉻環
    const gridTex = TX.mk(T, W3D, 512, 512, (c, w, h) => { const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#1c0e5a'); gr.addColorStop(1, '#321070'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(255,122,208,.85)'; c.lineWidth = 2.2; c.strokeRect(1.5, 1.5, w - 3, h - 3); c.strokeStyle = 'rgba(138,240,255,.35)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke(); });
    gridTex.repeat.set(64, 64);
    const gridMat = new T.MeshBasicMaterial({ map: gridTex, color: '#ffffff' });
    const grid = new T.Mesh(new T.CircleGeometry(95, 48), gridMat); grid.rotation.x = -PI / 2; grid.position.y = -2.2; grid.userData.noPick = true; g.add(grid);
    const blob = new T.Mesh(new T.PlaneGeometry(15, 13), new T.MeshBasicMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 6, 64, 64, 62); gr.addColorStop(0, 'rgba(10,0,40,.75)'); gr.addColorStop(1, 'rgba(10,0,40,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); const t = new T.CanvasTexture(c); return t; })(), transparent: true, depthWrite: false, fog: false }));
    blob.rotation.x = -PI / 2; blob.position.set(0, -2.15, 0); blob.userData.noPick = true; g.add(blob);
    const nearOrbs = ring(T, g, new T.SphereGeometry(1, 20, 14), W3D.mat.pearl(), 9, { r0: 6.5, r1: 11, y: -1.4, yr: 2.6, s0: 0.25, s1: 0.8, seed: 55 });
    const nearRings = ring(T, g, new T.TorusGeometry(1, 0.06, 10, 36), W3D.mat.chrome(), 6, { r0: 7, r1: 12, y: -1.0, yr: 3, s0: 0.5, s1: 1.1, seed: 67 });
    nearRings.rotation.x = 0.4;
    const cur = { dTop: new T.Color(), dMid: new T.Color(), dBot: new T.Color(), nTop: new T.Color(), nMid: new T.Color(), nBot: new T.Color(), hi: new T.Color(), ho: new T.Color(), fog: new T.Color() };
    const tgt = JSON.parse(JSON.stringify({ d: MOODS[0].day, n: MOODS[0].night, h: MOODS[0].halo, f: MOODS[0].fog }));
    const set = (m) => { tgt.d = m.day; tgt.n = m.night; tgt.h = m.halo; tgt.f = m.fog; };
    const tc = new T.Color(); let first = true;
    const dayFog = new T.Color('#d8b8f0'), nightFog = new T.Color('#140a2a');
    return {
      vista: vs,
      fogColor: new T.Color('#d8b8f0'), setMood(m, quiet) { set(m); if (quiet) first = true; },
      update(dt, t, live, wx) {
        const k = first ? 1 : 1 - Math.exp(-dt * 2.2); first = false;
        const lr = (c, h) => c.lerp(tc.set(h), k);
        lr(sky.u.dTop.value, tgt.d[0]); lr(sky.u.dMid.value, tgt.d[1]); lr(sky.u.dBot.value, tgt.d[2]); lr(sky.u.nTop.value, tgt.n[0]); lr(sky.u.nMid.value, tgt.n[1]); lr(sky.u.nBot.value, tgt.n[2]);
        lr(halo.u.cIn.value, tgt.h[0]); lr(halo.u.cOut.value, tgt.h[1]); lr(dayFog, tgt.f);
        vs.update(live.night); sky.update(live.night, wx.flash, t); halo.set(1 - live.night * 0.55, t); sun.material.opacity = 0.9 - 0.6 * live.night;
        orbs.rotation.y += dt * 0.01; rings.rotation.y += dt * 0.02; nearOrbs.rotation.y += dt * 0.03; nearRings.rotation.y -= dt * 0.04; gridMat.color.set('#ffffff').lerp(tc.set('#5a4a98'), live.night * 0.8); gridTex.offset.y = (t * 0.02) % 1; bubbles.update(dt, t, 0);
        this.fogColor.copy(dayFog).lerp(nightFog, live.night);
      },
      dispose() { bubbles.dispose(); vs.dispose(); ctx.scene.remove(g); }
    };
  },
  async setup(env) {
    const { W3D, T, root, byId, ACT, tw, sleep, node, L, pts, ctx, ld, say, stat, audio, rs, puff, wp, outside, dotTex } = env;
    const fl = byId.fluid, sc = byId.sculpt, pr = byId.crystal;
    // —— 流體：球體網格逐幀起伏（呼吸＋觸碰的漣漪），頂點顏色隨時間在粉紫薄荷間流動 —— //
    const NSEG = Q_SEG(W3D), fg = new T.SphereGeometry(0.58, NSEG, Math.round(NSEG * 0.7)), pa = fg.attributes.position, base = new Float32Array(pa.array), cols = new Float32Array(pa.count * 3);
    fg.setAttribute('color', new T.BufferAttribute(cols, 3));
    const fm = new T.MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.06, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessMinimum: 200, iridescenceThicknessMaximum: 520, envMapIntensity: 1.8 });
    const blob = new T.Mesh(fg, fm); blob.position.set(0, 1.12, 0); blob.userData.noPick = false; blob.castShadow = false; fl.mdl.add(blob);
    let amp = 0, ripple = [], hueShift = rs.hue || 0, tcol = new T.Color();
    function paintBlob(t) {
      for (let i = 0; i < pa.count; i++) {
        const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2], r = Math.hypot(x, y, z), ux = x / r, uy = y / r, uz = z / r;
        let d = 0.035 * Math.sin(ux * 5 + t * 1.4) * Math.sin(uz * 4 - t * 1.1) + 0.02 * Math.sin(uy * 7 + t * 1.9);
        for (const rp of ripple) { const dist = Math.hypot(ux - rp.x, uy - rp.y, uz - rp.z); d += rp.a * Math.sin(dist * 14 - rp.t * 9) * Math.exp(-dist * 2.2) * Math.max(0, 1 - rp.t * 0.45); }
        d += amp * 0.05 * Math.sin(uy * 9 + t * 8);
        const k = 1 + d / 0.58;
        pa.setXYZ(i, x * k, y * k * 0.78, z * k);
        const h = (hueShift + (uy * 0.18 + Math.atan2(uz, ux) / (2 * PI) * 0.5) + t * 0.03) % 1; tcol.setHSL((h + 1) % 1, 0.85, 0.66 + 0.08 * Math.sin(ux * 4 + t));
        cols[i * 3] = tcol.r; cols[i * 3 + 1] = tcol.g; cols[i * 3 + 2] = tcol.b;
      }
      pa.needsUpdate = true; fg.attributes.color.needsUpdate = true; fg.computeVertexNormals();
    }
    paintBlob(0);
    ACT.fluid = async (f) => {
      audio && audio.sfx('chime'); amp = 1; stat('fluid'); hueShift = (hueShift + 0.17) % 1; rs.hue = hueShift; ctx.store.save();
      ripple.push({ x: Math.random() - 0.5, y: 0.6, z: Math.random() - 0.5, t: 0, a: 0.06 }); { const r = ripple[ripple.length - 1], l = Math.hypot(r.x, r.y, r.z); r.x /= l; r.y /= l; r.z /= l; }
      puff(wp(f, 0, 1.5, 0), '#ffd8f8', 8, 0.7, 1.5, 0.26); tw(blob.scale, { x: 1.06, y: 0.9, z: 1.06 }, 140, { ease: 'out' }).then(() => tw(blob.scale, { x: 1, y: 1, z: 1 }, 600, { ease: 'outBack' }));
      await ctx.focusOn(f, { dist: 8 }); await sleep(600);
    };
    // —— 懸浮雕塑 —— //
    const rr = [node(sc, 'SM_Sculpt_r0'), node(sc, 'SM_Sculpt_r1'), node(sc, 'SM_Sculpt_r2')], orb = node(sc, 'SM_Sculpt_orb'); let spin = 0, spinT = 0;
    ACT.sculpt = async (f) => { audio && audio.sfx('chime'); spin = 1; spinT = 4; stat('sculpt'); puff(wp(f, 0, 1.4, 0), '#e8f0ff', 6, 0.7, 1.4, 0.24); await ctx.focusOn(f, { dist: 6.5 }); await sleep(700); };
    sc.mdl.position.y = 0.0;
    // —— 稜鏡：光折射成彩虹光束 —— //
    const beams = new T.Group(); beams.userData.noPick = true; pr.group.add(beams); const bm = [];
    for (let k = 0; k < 7; k++) { const m = new T.Mesh(new T.PlaneGeometry(1.6, 0.05), new T.MeshBasicMaterial({ color: new T.Color().setHSL(k / 7, 0.9, 0.62), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide })); m.position.set(0.8, 0.26, 0); const piv = new T.Group(); piv.add(m); piv.position.y = 0.26 + k * 0.012; beams.add(piv); bm.push({ piv, m, k }); }
    let beamK = 0, beamT = 0, beamAng = 0.3;
    ACT.crystal = async (f) => { beamT = 6; beamAng += 0.9; stat('prism'); audio && audio.sfx('chime'); env.glowBall(f); await ctx.focusOn(f, { dist: 4.4 }); await sleep(1100); };
    return {
      update(dt, t, live, wx, aw, night, calm) {
        amp += (0 - amp) * (1 - Math.exp(-dt * 1.6)); for (let i = ripple.length - 1; i >= 0; i--) { ripple[i].t += dt; if (ripple[i].t > 2.2) ripple.splice(i, 1); }
        // 減少動態效果：流體與鉻環平常不動，碰了才動一下
        if (calm) { if (amp > 0.01 || ripple.length || !blob.userData.posed) { blob.userData.posed = 1; paintBlob(t); } } else { if (Math.floor(t * 20) % 2 === 0) paintBlob(t); blob.rotation.y += dt * 0.12; }
        spinT = Math.max(0, spinT - dt); spin += ((spinT > 0 ? 1 : calm ? 0 : 0.18) - spin) * (1 - Math.exp(-dt * 1.5)); const ds = calm ? dt * Math.min(1, spin * 4) : dt;
        if (rr[0]) { rr[0].rotation.z += ds * 0.5 * (0.4 + spin * 2.2); rr[1] && (rr[1].rotation.x += ds * 0.42 * (0.4 + spin * 2.4)); rr[2] && (rr[2].rotation.y += ds * 0.6 * (0.4 + spin * 2.6)); }
        if (orb) { orb.rotation.y += ds * 0.4; orb.position.y = 0.04 * Math.sin(t * 1.2); const s = 1 + spin * 0.12; orb.scale.setScalar(s); }
        if (sc.mdl) sc.mdl.position.y = 0.05 * Math.sin(t * 0.9);
        beamT = Math.max(0, beamT - dt); beamK += ((beamT > 0 ? 1 : 0) - beamK) * (1 - Math.exp(-dt * 3));
        beams.visible = beamK > 0.01; bm.forEach((b) => { b.m.material.opacity = 0.55 * beamK; b.piv.rotation.z = beamAng * 0.0 + (b.k - 3) * 0.045; b.piv.rotation.y = beamAng + Math.sin(t * 0.5) * 0.1; });
        L.spot.color.setHSL((t * 0.02 + beamK * 0.1) % 1, 0.3 * beamK, 0.9);
      },
      pointK(k) { return k === 'fluid' ? 0.8 + 0.4 * amp : k === 'prism' ? 0.4 + 1.6 * beamK : 1; },
      applyExtra(rsx, quiet, m) { if (!m) return; L.fill.color.set(m.fill); outside && outside.setMood && outside.setMood(m, quiet); if (!quiet) stat('hue'); },
      audio(a) { a.attach('hero', fl.group, {}); }
    };
  }
};
function Q_SEG(W3D) { return W3D.Q.tier === 'low' ? 24 : W3D.Q.tier === 'mid' ? 32 : 40; }

export default {
  id: 'vapor', zh: '蒸汽夢境', en: 'VAPOR DREAM', ambLabel: '夢境環境音', ambSub: '柔和的和弦、玻璃般的叮咚與風', audioTheme: 'vapor',
  palette: { bg: '#180E26', night: '#180E26', ac: '216,180,255', g1: '70,40,120', g2: '16,8,40', rain: '#e8e0ff', snow: '#fcf4ff' },
  env: 'studio', exposure: 1.15, dir: 'vapor', matTable: CFG.mats, canon: CFG.canon, layoutV: 2,
  levels: () => import('./space-lv-vapor.js'),     // 玻璃穹頂閣樓、懸浮雕塑收藏室、霓虹雲上花園（第三輪）
  house: { sky: { day: ['#ff9ec8', '#ffc8e0', '#c8f0ff'], night: ['#0a0420', '#2a1050', '#120830'] }, fillSky: '#ffe8f8', fillGround: '#6a4ab0', bg: '#ffc8e0', bgN: '#0e0624', fog: '#ffd0e4', fogN: '#140a2a', mote: '#ffe0f8', az: -28, pol: 62 },
  shake: { say: '搖出了幾顆彩色泡泡', make: (W, T) => new T.Mesh(new T.SphereGeometry(0.075, 20, 14), W.mat.pearl({ color: '#ffe0f4' })) },
  camera: {
    fov: 44, minDist: 6.5, maxDist: 40, homeDist: 27,
    view: { az: -34, pol: 50 }, fit: { width: 1.0, cy: -0.02 },   // 預設視角：從左前看，後牆大拱窗與懸浮圓台在正中，流體雕塑在右
    home: { pos: [10.5, 21, 15.2], look: [0, 0.8, -0.2], fov: 44 },
    deco: { pos: [4.5, 23.4, 18.1], look: [0.1, 0.2, 4.2] },
    bounds: { min: [-4, 0, -3.6], max: [4, 2.6, 3.6] },
    intro: { from: { pos: [4.1, 3.2, 2.6], look: [2.8, 1.5, 0.2], fov: 44 }, fromShort: { pos: [5.0, 11.0, 9.8], look: [0, 0.9, 0.3], fov: 44 } }
  },
  build(ctx) { return buildRoom(ctx, CFG); }
};
