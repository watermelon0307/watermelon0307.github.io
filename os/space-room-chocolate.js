/* WARMTH 3D SPACE · 巧克力信屋 Chocolate Letters（對應開場主題「巧克力情書」valentine）。
   可可棕與奶油粉的小屋：巧克力磚護牆、愛心窗、棋盤格地板、三層巧克力噴泉、緞帶禮物盒、復古信件。窗外是巧克力山丘與飄浮的愛心。
   家具與建築是 Blender 做的 GLB（tools/blender/space/chocolate），組裝在 space-kit.js；這裡放材質、窗外、主角與專屬互動：製作巧克力、包裝禮物、寫信寄信、收藏紀念卡片。介面同 space-room-ocean.js 檔頭。 */
import { buildRoom } from './space-kit.js';
import { makeSky, makeHalo, ring, drift, glow, dotMap } from './space-sky.js';
import * as TX from './space-tex.js';
import { vista } from './space-vista.js';

const PI = Math.PI;
const chk = (a, b) => `conic-gradient(${a} 25%, ${b} 0 50%, ${a} 0 75%, ${b} 0)`;
function checker(W, c1, c2) {
  const T = W.T, cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
  g.fillStyle = c1; g.fillRect(0, 0, 256, 256); g.fillStyle = c2; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128);
  g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 2; g.strokeRect(1, 1, 254, 254); g.strokeRect(1, 1, 128, 128); g.strokeRect(128, 128, 126, 126);
  const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.repeat.set(1, 1);
  const m = new T.MeshPhysicalMaterial({ map: t, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.18, metalness: 0 }); m.userData.w3dKeep = true; return m;
}
const WALLS = [
  { id: 'pink', name: '奶油粉', css: '#ecaebb' }, { id: 'vanilla', name: '香草奶油', css: '#f6e6c8' }, { id: 'mint', name: '薄荷牛奶', css: '#cfe8d8' }, { id: 'berry', name: '莓果', css: '#d98aa0' }, { id: 'milk', name: '可可牛奶', css: '#c89a7a' }
];
const FLOORS = [
  { id: 'cocoa', name: '可可棋盤', css: chk('#e6cfb4', '#5a3022'), make: (W) => checker(W, '#dcc2a2', '#5a3022') },
  { id: 'rose', name: '玫瑰棋盤', css: chk('#fdf1ec', '#e8a0b0'), make: (W) => checker(W, '#fdf1ec', '#e8a0b0') },
  { id: 'mint', name: '薄荷棋盤', css: chk('#fdf6e6', '#9ed4bc'), make: (W) => checker(W, '#fdf6e6', '#9ed4bc') },
  { id: 'night', name: '夜可可', css: chk('#8a5a44', '#2c1410'), make: (W) => checker(W, '#8a5a44', '#2c1410') }
];
const FRAMES = [
  { id: 'rose', name: '玫瑰金', css: '#e8a88c' }, { id: 'gold', name: '香檳金', css: '#e6c58a' }, { id: 'copper', name: '紅銅', css: '#c4784e' }, { id: 'cream', name: '奶油白', css: '#f4ece0' }
];
const MOODS = [
  { id: 'cream', name: '奶油粉', css: '#ffb8c4', fill: '#ffe0e4', sun: '#fff0e0' },
  { id: 'cocoa', name: '可可夜', css: '#b07a5a', fill: '#e0b090', sun: '#ffd0a0' },
  { id: 'berry', name: '莓果紅', css: '#e04a6a', fill: '#ffb0c0', sun: '#ffc8d0' }
];

const CFG = {
  id: 'valentine', dir: 'chocolate', glbs: ['choco', 'cards'],
  fx: { candy: /^(ceramic_(pink|mint|butter|berry)|plastic_(pink|mint|berry)|candy)/ },   // 第四輪：糖果的透光感（space-merge.js 的 uber）
  shell: {
    walls: [{ glb: 'shell_back', pos: [0, 0, -3.12], ry: 0, n: [0, -1], id: 'back' }, { glb: 'shell_front', pos: [0, 0.003, 3.12], ry: PI, n: [0, 1], id: 'front' },
      { glb: 'shell_left', pos: [-3.82, 0.003, 0], ry: PI / 2, n: [-1, 0], id: 'left' }, { glb: 'shell_right', pos: [3.82, 0.003, 0], ry: -PI / 2, n: [1, 0], id: 'right' }],
    floor: 'floor', rug: 'rug', rugAt: [-0.3, 0.012, -0.45], statics: [{ glb: 'deco' }],
    window: { pos: [-0.9, 1.95, -2.9], size: [2.2, 1.9] }, door: { pos: [-3.66, 1.05, 0.9], size: [0.3, 2.2, 1.2], wall: 'left', leaf: 'SM_WallC_door' }
  },
  env: 'warm-room', envIntensity: 0.7, exposure: 1.18, exposureNight: 0.3, envNight: 0.8, ringCol: '#ffe0e4', puffCol: '#ffd0dc', starCol: '#ffd0dc', mirrorGlow: '#ffe8ee', roofTint: '#ffe8ee', roofRib: '#e8a88c',
  clothCols: ['#e88aa0', '#6a3a2a', '#f6e8d6', '#c84a6a', '#9ed4bc', '#e6c58a'], foodCols: ['#c84a6a', '#fff', '#9ed4bc', '#e6c58a'],
  fog: { day: '#f0c0cc', night: '#2a1218', d: 0.012, dn: 0.01 },
  light: {
    fill: 0.8, sun: 1.8, spot: 14, sunDay: '#fff0e0', sunNight: '#ffb0a0', sunNightK: 0.3, fillNight: 0.7, nbDay: 0.9, nbNight: 0.9,
    fillCfg: { sky: '#ffe6ea', ground: '#6a3a2a', intensity: 0.7 }, sunCfg: { color: '#fff0e0', intensity: 1.8 }, spotCfg: { color: '#ffe8d8', intensity: 18, angle: 0.45 },
    points: {
      choco: { pos: [2.72, 1.7, -0.4], color: '#ff9a70', intensity: 5, distance: 6, base: 4.4 },
      desk: { pos: [2.2, 1.5, 1.6], color: '#ffd0b0', intensity: 3, distance: 5, base: 3 },
      counter: { pos: [1.3, 1.7, -2.0], color: '#ffe0c0', intensity: 3.5, distance: 4.5, base: 3.2 },
      vanity: { pos: [-3.0, 1.5, 2.4], color: '#ffd9c8', intensity: 3, distance: 4.5, base: 2.8 },
      cab: { pos: [3.1, 2.0, -2.3], color: '#ffe0d0', intensity: 2.5, distance: 3.5, base: 2.4 },
      sofa: { pos: [-0.9, 1.6, -1.8], color: '#ffc8d0', intensity: 3, distance: 5, base: 2.4 }
    },
    prio: ['choco', 'counter', 'sofa', 'cab', 'vanity', 'desk']
  },
  decor: { wall: WALLS, floor: FLOORS, frame: FRAMES, extra: MOODS },
  decorMats: { wall: ['plaster_cream'], frame: ['gold_rose'], floor: ['marble_checker'] },
  screen: {
    name: '巧克力信屋', bg: ['#6a3a2a', '#e88aa0', '#3a1a12'], glow: '255,220,220', acc: ['#ffc4d0', '#ffe0a0', '#b8e6d0', '#e0c0ff', '#ffb070'], ink: '#fff0e8', panel: 'rgba(58,26,18,.78)', bar: 'rgba(58,26,18,.6)',
    deskTag: '熱門話題 · 巧克力信屋', posts: ['今天的情書有人收到了嗎？', '巧克力噴泉剛好做了六顆', '誰想一起拆禮物？', '下午茶的蛋糕被偷吃了'],
    tvTitle: '情書朗讀  ·  午後的信', tvBg: ['#e88aa0', '#a8506a', '#3a1a22'], tvScene(g, w, h, t) {
      for (let i = 0; i < 14; i++) { const x = (i * 83 + t * 18) % w, y = h - ((t * 30 + i * 47) % h); g.fillStyle = `rgba(255,255,255,${0.3 + (i % 3) * 0.15})`; g.beginPath(); const s = 8 + (i % 4) * 3; g.moveTo(x, y + s / 2); g.bezierCurveTo(x - s, y - s / 3, x - s / 2, y - s, x, y - s / 3); g.bezierCurveTo(x + s / 2, y - s, x + s, y - s / 3, x, y + s / 2); g.fill(); }
      g.fillStyle = 'rgba(255,248,236,.92)'; g.fillRect(w / 2 - 120, 70, 240, 150); g.fillStyle = 'rgba(0,0,0,.2)'; for (let i = 0; i < 6; i++) g.fillRect(w / 2 - 98, 96 + i * 18, 196 - (i % 3) * 30, 3); g.fillStyle = '#c0304a'; g.beginPath(); g.arc(w / 2 + 86, 196, 14, 0, 7); g.fill(); },
    phoneBg: ['#e88aa0', '#a8506a', '#3a1a22'], phoneGlow: '255,210,220', phoneRows: [['TA', '寫了一封信給你，快去看看'], ['群聊', '[圖片] 巧克力做好了'], ['信箱', '收到一枚蠟封的信']],
    consoleBg: '#3a1a12', dialName: '情書電台', dialBg: ['#fbe6d8', '#e8b8a0'], easelBg: ['#fbd8dc', '#f6b8c4', '#e8a0b0', '#6a3a2a'], easelTitle: 'Chocolate Letters · no.7',
    easelArt(g, w, h, t) { const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#fbd8dc'); bg.addColorStop(0.55, '#f2a8b8'); bg.addColorStop(1, '#6a3a2a'); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.9)'; for (let k = 0; k < 4; k++) { const x = 80 + k * 90, y = h * 0.45 + (k % 2) * 40, s = 28 + k * 5; g.beginPath(); g.moveTo(x, y + s * 0.6); g.bezierCurveTo(x - s, y - s * 0.1, x - s * 0.5, y - s, x, y - s * 0.3); g.bezierCurveTo(x + s * 0.5, y - s, x + s, y - s * 0.1, x, y + s * 0.6); g.fill(); } g.fillStyle = '#4a2418'; g.fillRect(0, h * 0.78, w, h * 0.22); g.fillStyle = 'rgba(255,255,255,.4)'; g.font = 'italic 14px serif'; g.fillText('Chocolate Letters · no.7', 24, h - 20); }
  },
  mats(W3D, T) {
    return {
      plaster_cream: () => { const pp = TX.candyPaper(T, W3D); const m = new T.MeshStandardMaterial({ color: '#ecaebb', map: pp, roughness: 0.82, metalness: 0 }); m.name = 'plaster_cream'; return m; },
      art_rug_letters: () => new T.MeshStandardMaterial({ map: TX.rugLetters(T, W3D), roughness: 0.95, metalness: 0 }), art_menu: () => new T.MeshStandardMaterial({ map: TX.menuBoard(T, W3D), roughness: 0.9, metalness: 0 }),
      ceramic_leaf: { color: '#4f9a62' }, ceramic_lilac: { color: '#dcc4f2' }, darkWood_cocoa: { color: '#5a3022', repeat: 1.2 }, darkWood_milk: { color: '#8a5640', repeat: 1.2 }, oak_cream: { color: '#f6dcd4', repeat: 1.6 },
      velvet_cocoa: { color: '#6a3a2a', repeat: 5 }, velvet_pink: { color: '#e88aa0', repeat: 5 }, gold_rose: () => W3D.mat.gold({ color: '#e8a88c' }), pearl_cream: { color: '#fbeee6' },
      ceramic_pink: { color: '#f4a8b8' }, ceramic_mint: { color: '#bfe6d4' }, ceramic_cream: { color: '#fbeee0' }, ceramic_butter: { color: '#fbe6a0' }, ceramic_berry: { color: '#c84a6a' },
      marble_cream: { tone: 'cream', polish: 0.85, repeat: 1.2 }, marble_checker: () => checker({ T }, '#dcc2a2', '#5a3022'),
      lacquer_cocoa: { color: '#3a1a10' }, frostedGlass_pink: { tint: '#ffd0dc', roughness: 0.3, cheap: true }, emissive_pink: { color: '#ffb8c8', intensity: 2.2 }, emissive_warm: { color: '#ffd9a0', intensity: 2.2 },
      felt_cream: { color: '#f6e8d6', repeat: 5 }, felt_pink: { color: '#f0a0b4', repeat: 5 }, leather_cocoa: { color: '#5a3022', repeat: 4 }, leather_pink: { color: '#e88aa0', repeat: 4 },
      plastic_pink: { color: '#f08aa0' }, plastic_mint: { color: '#8ed4b8' }, plastic_berry: { color: '#c84a6a' }, paper_cream: { color: '#fff6ea', repeat: 3 }, iron: {},
      clearGlass: { tint: '#fff0f2', cheap: true }, opticalGlass: { variant: 'clear', tint: '#fff0f4', cheap: true }
    };
  },
  canon: {},
  names: { sofa: '軟包沙發', coffee: '小圓桌', chair: '圓背轉椅', desk: '電腦', wardrobe: '糖霜衣櫃', cabinet: '紀念卡片櫃', tv: '電視', kitchen: '烘焙廚房', vanity: '梳妝台', vstool: '圓凳', easel: '畫架', mailbox: '郵筒', toybox: '緞帶禮物盒', petbed: '蝴蝶結寵物窩', cstool: '水晶球底座', radio: '收音機', crystal: '水晶球', diary: '情書手帳' },
  tips: { cabinet: '點一下，櫃門打開，一張紀念卡片飛出來。', toybox: '點一下，禮物盒包好、蝴蝶結綁緊。打開刺繡物語（療癒 ASMR）。', diary: '翻開手帳，寫一封信，蠟封後飛向郵筒。', kitchen: '烤箱鍋蓋掀開，甜點跳出來。', mailbox: '旗子升起，信封彈出來。' },
  drop: ['aquarium'],
  heroes: [{ id: 'choco', glb: 'choco', name: '巧克力噴泉', kind: 'floor', fp: [1.8, 1.8], home: { x: 2.72, z: -0.4, ry: 0 }, tip: '點一下，淋下巧克力，做出一顆愛心巧克力。', focus: 8 }],
  // 格局（甜點店兼信件工坊）：烘焙廚房是後牆信件格下面的櫃台；電視在左牆的拱窗下；電腦桌是右前方的寫信中島（螢幕朝外）
  home: {
    sofa: { x: -1.02, z: -2.38 }, kitchen: { x: 1.32, z: -2.56, ry: 0 }, tv: { x: -3.12, z: -1.3, ry: PI / 2 }, desk: { x: 2.2, z: 1.72, ry: 0 }, chair: { x: 2.2, z: 2.48, ry: PI },
    coffee: { x: -0.75, z: -0.6 }, cstool: { x: 0.72, z: 0.15 }, easel: { x: -2.05, z: 1.55, ry: 0.5 }, toybox: { x: -0.95, z: 2.25, ry: 0.15 }, petbed: { x: 0.45, z: 1.95, ry: -0.25 }
  },
  scale: { kitchen: 0.98, tv: 0.9, wardrobe: 0.96, sofa: 0.96 },
  audioHero: 'choco',
  async outside({ ctx, W3D, T }) {
    const g = new T.Group(); g.name = 'outside'; g.userData.noPick = true; ctx.scene.add(g);
    const sky = makeSky(T, g, { day: ['#f8b8c8', '#fbd4d0', '#fff0e0'], night: ['#2a1228', '#4a2038', '#7a3a4a'], stars: 0.6 });
    const halo = makeHalo(T, g, { inner: '#f0b8c8', outer: '#8a4a5a', radius: 46, y: -1.2 });
    // 巧克力山丘（頂端是奶油糖霜）：圓錐＋頂點顏色
    const hill = new T.ConeGeometry(2.4, 5, 24, 4); { const pa = hill.attributes.position, col = new Float32Array(pa.count * 3), c1 = new T.Color('#5a3022'), c2 = new T.Color('#fff2e6'), c = new T.Color(); for (let i = 0; i < pa.count; i++) { const k = Math.max(0, Math.min(1, (pa.getY(i) + 2.5) / 5)), t = Math.max(0, (k - 0.6) / 0.4); c.copy(c1).lerp(c2, Math.pow(t, 0.6)); col.set([c.r, c.g, c.b], i * 3); } hill.setAttribute('color', new T.BufferAttribute(col, 3)); hill.translate(0, 2.5, 0); }
    const hills = ring(T, g, hill, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }), 90, { r0: 44, r1: 90, y: -2.0, s0: 0.9, s1: 2.2, sy: 1.1, seed: 33 });
    // 餐盤與糖霜地：整間信屋像擺在一只白瓷盤上的點心，盤外是粉紅糖霜地面、棒棒糖樹與軟糖叢
    const gtex = TX.mk(T, W3D, 512, 512, (c, w, h) => { const rg = TX.rng(31); const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#f9d6dc'); gr.addColorStop(1, '#f2b8c8'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 7; for (let k = 0; k < 7; k++) { c.beginPath(); for (let x = 0; x <= w; x += 8) { const y = k * 73.14 + 20 + Math.sin(x * 0.02454 + k) * 16; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
      const cols = ['#ff6a8a', '#6cd4b0', '#ffd060', '#a890ff', '#ffffff', '#ff9a4a']; for (let k = 0; k < 90; k++) { c.fillStyle = cols[k % cols.length]; c.save(); c.translate(rg() * w, rg() * h); c.rotate(rg() * 3.14); c.fillRect(-9, -2.6, 18, 5.2); c.restore(); }
      c.fillStyle = '#6a3a28'; for (let k = 0; k < 16; k++) { c.beginPath(); c.arc(rg() * w, rg() * h, 4 + rg() * 5, 0, 7); c.fill(); } });
    gtex.repeat.set(20, 20);
    const ground = new T.Mesh(new T.CircleGeometry(80, 64), new T.MeshStandardMaterial({ map: gtex, roughness: 0.5, metalness: 0 })); ground.rotation.x = -PI / 2; ground.position.y = -0.58; ground.userData.noPick = true; g.add(ground);
    { const pr = [[0.001, 0], [5.0, 0], [5.5, 0.05], [5.75, 0.15], [5.82, 0.22], [5.62, 0.23], [5.3, 0.14], [0.001, 0.12]].map((q) => new T.Vector2(q[0], q[1])), pg = new T.LatheGeometry(pr, 96), pa = pg.attributes.position;
      for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), z = pa.getZ(i), r = Math.hypot(x, z); if (r > 5.2) { const k = 1 + 0.014 * Math.cos(Math.atan2(z, x) * 36); pa.setX(i, x * k); pa.setZ(i, z * k); } } pg.computeVertexNormals();
      const plate = new T.Mesh(pg, W3D.mat.ceramic({ color: '#fff4ec' })); plate.position.y = -0.58; plate.userData.noPick = true; g.add(plate);
      const rim = new T.Mesh(new T.TorusGeometry(5.74, 0.04, 8, 120), W3D.mat.gold({ color: '#e8a88c' })); rim.rotation.x = PI / 2; rim.position.y = -0.36; rim.userData.noPick = true; g.add(rim); }
    { const stick = new T.CylinderGeometry(0.06, 0.06, 2.4, 6); stick.translate(0, 1.2, 0); const disc = new T.SphereGeometry(0.75, 14, 10); disc.scale(1, 1, 0.26); disc.translate(0, 2.45, 0);
      const o = { r0: 11, r1: 28, y: -0.58, s0: 0.7, s1: 1.5, seed: 23 };
      ring(T, g, stick, new T.MeshStandardMaterial({ color: '#fff6ee', roughness: 0.5 }), 34, o); ring(T, g, disc, new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 }), 34, Object.assign({ colors: ['#ff6a8a', '#6cd4b0', '#ffd060', '#a890ff', '#ff9a4a', '#ffffff'] }, o));
      const gd = new T.SphereGeometry(0.7, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2); ring(T, g, gd, new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 }), 60, { r0: 7.5, r1: 34, y: -0.58, s0: 0.5, s1: 1.4, seed: 71, colors: ['#ff8aa8', '#7ad8b8', '#ffd878', '#b8a0ff', '#ffb070'] }); }
    const hearts = drift(T, g, { count: Math.round(50 * Math.max(0.5, W3D.Q.density)), box: [16, 9, 10], center: [-0.9, 0, -9], map: dotMap(T, 'heart'), color: '#ff7a9a', size: 0.42, fall: -0.35, sway: 0.7, opacity: 0.8, seed: 12 });
    const sun = glow(T, g, { pos: [-20, 24, -85], size: 40, color: '#fff0d8', opacity: 0.8 });
    const vs = vista(T, W3D, g, { size: [1024, 640], panels: [{ pos: [0, 1.58, -3.27], w: 7.5, h: 3.1 }, { pos: [-3.97, 1.58, 0], ry: PI / 2, w: 6.2, h: 3.1 }], paintDay: (c, w, h) => TX.candyScape(c, w, h, false), paintNight: (c, w, h) => TX.candyScape(c, w, h, true) });
    const dayFog = new T.Color('#f0c0cc'), nightFog = new T.Color('#2a1218');
    return {
      vista: vs,
      fogColor: new T.Color('#f0c0cc'),
      update(dt, t, live, wx) { vs.update(live.night); sky.update(live.night, wx.flash, t); sun.material.opacity = 0.8 - 0.65 * live.night; halo.set(1 - live.night * 0.6, t); this.fogColor.copy(dayFog).lerp(nightFog, live.night); hearts.update(dt, t, 0.1); },
      dispose() { hearts.dispose(); vs.dispose(); ctx.scene.remove(g); }
    };
  },
  async setup(env) {
    const { W3D, T, root, byId, ACT, tw, sleep, node, L, pts, ctx, ld, say, stat, audio, rs, puff, wp, screens, dotTex } = env;
    const ch = byId.choco, toy = byId.toybox, cab = byId.cabinet, diary = byId.diary, mail = byId.mailbox;
    // —— 巧克力噴泉：淋下巧克力、托盤長出愛心巧克力 —— //
    const hearts = [0, 1, 2, 3, 4, 5].map((i) => node(ch, 'SM_Choc_' + i));
    let made = Math.min(6, rs.choc || 0), flow = 0, flowT = 0;
    hearts.forEach((h, i) => { if (h) h.scale.setScalar(i < made ? 1 : 0.0001); });
    const flowM = node(ch, 'SM_Choco_flow');
    const SP = 60, sgeo = new T.BufferGeometry(), spos = new Float32Array(SP * 3), sseed = [];
    for (let i = 0; i < SP; i++) { const tier = i % 3, a = Math.random() * 6.28; sseed.push({ tier, a, r: [0.5, 0.34, 0.2][tier], z0: [1.0, 1.42, 1.78][tier], ph: Math.random() }); }
    sgeo.setAttribute('position', new T.BufferAttribute(spos, 3));
    const drops = new T.Points(sgeo, new T.PointsMaterial({ map: dotTex, color: '#4a2210', size: 0.05, transparent: true, opacity: 0.95, depthWrite: false })); drops.frustumCulled = false; drops.userData.noPick = true; ch.mdl.add(drops);
    ACT.choco = async (f) => {
      audio && audio.sfx('plop'); flow = 1; flowT = 2.2; tw(f.group.scale, 1.015, 140, { ease: 'out' }).then(() => tw(f.group.scale, 1, 400, { ease: 'outBack' }));
      if (made >= 6) { hearts.forEach((h, i) => h && setTimeout(() => tw(h.scale, 0.0001, 260, { ease: 'in' }), i * 60)); made = 0; rs.choc = 0; ctx.store.save(); say('整盤巧克力被收進盒子了'); }
      else { const h = hearts[made]; made++; rs.choc = made; ctx.store.save(); setTimeout(() => { if (h) { h.scale.setScalar(0.01); tw(h.scale, 1, 450, { ease: 'outBack' }); } audio && audio.sfx('chime'); puff(wp(f, (hearts.indexOf(h) % 3 - 1) * 0.185, 1.2, -0.52), '#ffd0dc', 5, 0.5, 1.2, 0.18); }, 900); stat('choc'); say(made >= 6 ? '六顆愛心巧克力做好了' : '巧克力凝固中… ' + made + ' / 6'); }
      await ctx.focusOn(f, { dist: 8 }); await sleep(600);
    };
    // —— 禮物盒：包裝 —— //
    const baseT = ACT.toybox;
    ACT.toybox = async (f) => { const lid = node(f, 'SM_Toybox_lid'); setTimeout(() => { if (lid) { tw(lid.rotation, { x: 0 }, 420, { ease: 'out' }).then(() => { tw(lid.scale, 1.08, 140, { ease: 'out' }).then(() => tw(lid.scale, 1, 360, { ease: 'outBack' })); puff(wp(f, 0, 0.6, 0.2), '#ffd0dc', 8, 0.7, 1.4, 0.22); audio && audio.sfx('chime'); say('包好了，蝴蝶結綁緊'); stat('wrap'); }); } }, 1500); return baseT(f); };
    // —— 紀念卡片：從展示櫃飛出來 —— //
    const cardsM = await ld('cards'); let cn = 0;
    const baseC = ACT.cabinet;
    ACT.cabinet = async (f) => {
      const src = cardsM.getObjectByName('SM_Card_' + (cn % 3)); cn++;
      if (src) { const c = src.clone(true); c.traverse((o) => { o.userData.noPick = true; }); const g = new T.Group(); g.add(c); g.userData.noPick = true; const p0 = wp(f, 0, 1.2, -0.2); g.position.copy(p0); g.scale.setScalar(0.01); root.add(g);
        tw(g.scale, 2.6, 400, { ease: 'outBack' }); tw(g.position, [p0.x, p0.y + 0.5, p0.z + 1.1], 700, { ease: 'out' }); tw(g.rotation, { y: 0.6, x: -0.3 }, 900, { ease: 'out' });
        setTimeout(() => { tw(g.scale, 0.01, 350, { ease: 'in' }).then(() => { root.remove(g); }); }, 2600); }
      audio && audio.sfx('chime'); stat('cards'); say('收進一張紀念卡片'); return baseC(f);
    };
    // —— 手帳寫信 → 蠟封 → 飛向郵筒 —— //
    const baseD = ACT.diary;
    ACT.diary = async (f) => {
      const r = baseD(f);
      setTimeout(() => { const src = cardsM.getObjectByName('SM_Letter'); if (!src || !mail) return; const c = src.clone(true); c.traverse((o) => { o.userData.noPick = true; }); const g = new T.Group(); g.add(c); g.userData.noPick = true; const p0 = wp(f, 0, 0.3, 0), p1 = wp(mail, 0, 1.3, -0.22); g.position.copy(p0); g.scale.setScalar(0.01); root.add(g);
        tw(g.scale, 3, 300, { ease: 'outBack' }); tw(g.position, [p0.x, p0.y + 0.7, p0.z], 500, { ease: 'out' }).then(() => { audio && audio.sfx('whoosh'); return tw(g.position, [p1.x, p1.y, p1.z], 900, { ease: 'inOut' }); }).then(() => { tw(g.scale, 0.01, 200).then(() => root.remove(g)); const fl = node(mail, 'SM_Mailbox_flag'); if (fl) { fl.rotation.z = -1.5; tw(fl.rotation, { z: 0 }, 500, { ease: 'outBack' }); } say('信寄出去了'); stat('letters'); }); }, 900);
      return r;
    };
    // 糖霜光
    return {
      update(dt, t) {
        flowT = Math.max(0, flowT - dt); flow += ((flowT > 0 ? 1 : 0.0) - flow) * (1 - Math.exp(-dt * 4));
        const pa = sgeo.attributes.position; for (let i = 0; i < SP; i++) { const s = sseed[i], k = ((t * 0.9 + s.ph) % 1), x = Math.cos(s.a) * s.r, z = Math.sin(s.a) * s.r; pa.setXYZ(i, x, s.z0 + 0.04 - k * k * 0.42, z); } pa.needsUpdate = true; drops.material.opacity = 0.15 + 0.8 * flow;
        if (flowM && flowM.material && flowM.material.envMapIntensity != null) flowM.material.envMapIntensity = 1 + flow * 1.2;
      },
      pointK(k) { return k === 'choco' ? 0.7 + 0.5 * flow : 1; },
      applyExtra(rsx, quiet, m) { if (!m) return; L.fill.color.set(m.fill); L.sun.color.set(m.sun); },
      audio(a) { a.attach('hero', ch.group, {}); }
    };
  }
};

export default {
  id: 'valentine', zh: '巧克力信屋', en: 'CHOCOLATE LETTERS', ambLabel: '信屋環境音', ambSub: '巧克力冒泡、午後的風與音樂盒', audioTheme: 'valentine',
  palette: { bg: '#120908', night: '#120908', ac: '255,184,196', g1: '90,44,40', g2: '30,14,12', rain: '#f4d4dc', snow: '#fff4f4' },
  env: 'warm-room', exposure: 1.2, dir: 'chocolate', fx: CFG.fx, matTable: CFG.mats, canon: CFG.canon, layoutV: 2,
  levels: () => import('./space-lv-chocolate.js'),     // 信件閣樓、可可酒窖、糖果花園露台（第三輪）
  house: { sky: { day: ['#f2a8bc', '#fbd4d4', '#fff0e4'], night: ['#140818', '#2e1430', '#0e0610'] }, fillSky: '#ffe4ec', fillGround: '#8a5a4a', bg: '#f6d4d8', bgN: '#0e0610', fog: '#f6d4d8', fogN: '#160a14', mote: '#ffd6e0', az: -28, pol: 62 },
  shake: { say: '搖出了幾顆巧克力球', make: (W, T) => new T.Mesh(new T.SphereGeometry(0.07, 16, 12), W.mat.lacquer({ color: '#4a2412' })) },
  camera: {
    fov: 44, minDist: 6.5, maxDist: 40, homeDist: 27,
    view: { az: 38, pol: 49 }, fit: { width: 1.0, cy: -0.02 },   // 預設視角：從右前看，後牆的信件格與櫃台、左牆的遮陽篷都入鏡
    home: { pos: [10.5, 21, 15.2], look: [0, 0.8, -0.2], fov: 44 },
    deco: { pos: [4.5, 23.4, 18.1], look: [0.1, 0.2, 4.2] },
    bounds: { min: [-4, 0, -3.6], max: [4, 2.6, 3.6] },
    intro: { from: { pos: [4.2, 3.0, 1.4], look: [2.72, 1.6, -0.4], fov: 44 }, fromShort: { pos: [5.0, 11.0, 9.8], look: [0, 0.9, 0.3], fov: 44 } }
  },
  build(ctx) { return buildRoom(ctx, CFG); }
};
