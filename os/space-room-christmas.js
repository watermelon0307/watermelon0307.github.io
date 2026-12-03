/* WARMTH 3D SPACE · 聖誕雪屋 Christmas Chalet（對應開場主題「冬日奇蹟之樹」christmas）。
   原木小屋：大型聖誕樹、石砌壁爐（上面嵌著電視）、玻璃雪球、堆在樹下的禮物、雪夜森林的窗景。
   家具與建築是 Blender 做的 GLB（tools/blender/space/christmas），組裝在 space-kit.js；這裡放材質、窗外、主角與專屬互動：裝飾聖誕樹、拆禮物、搖晃雪球、做熱可可、聖誕音樂。介面同 space-room-ocean.js 檔頭。 */
import { buildRoom } from './space-kit.js';
import { makeSky, makeHalo, makeGround, ring, drift, glow, dotMap } from './space-sky.js';
import * as TX from './space-tex.js';

const PI = Math.PI;
const WALLS = [
  { id: 'pine', name: '松木', css: '#d6a06a' }, { id: 'birch', name: '白樺', css: '#ead6b0' }, { id: 'walnut', name: '胡桃', css: '#8a5a3a' }, { id: 'cedar', name: '雪松紅', css: '#b4603e' }, { id: 'frost', name: '霜灰', css: '#aab4bc' }
];
const FLOORS = [
  { id: 'oak', name: '橡木', css: '#c89a62' }, { id: 'dark', name: '深胡桃', css: '#7a4a2e' }, { id: 'ash', name: '白蠟木', css: '#e0c9a0' }, { id: 'pine', name: '松綠', css: '#6a8a64' }
];
const FRAMES = [
  { id: 'pine', name: '松木', css: '#d6a06a' }, { id: 'white', name: '雪白', css: '#f3f1ea' }, { id: 'red', name: '聖誕紅', css: '#b4202c' }, { id: 'green', name: '冷杉綠', css: '#2a6a46' }
];
const MOODS = [
  { id: 'hearth', name: '壁爐暖光', css: '#ffb060', fill: '#ffd9b0', sun: '#fff1d8' },
  { id: 'ice', name: '冰藍', css: '#9ec8ff', fill: '#b8d4ff', sun: '#e0eeff' },
  { id: 'aurora', name: '極光綠', css: '#7affc0', fill: '#a8ffd8', sun: '#e0fff0' }
];

const CFG = {
  id: 'christmas', dir: 'christmas', glbs: ['tree', 'gifts'],
  roofGable: { half: 3.9, eave: 2.9, ridge: 4.5 },
  shell: {
    walls: [{ glb: 'shell_back', pos: [0, 0, -3.12], ry: 0, n: [0, -1], id: 'back' }, { glb: 'shell_front', pos: [0, 0.003, 3.12], ry: PI, n: [0, 1], id: 'front' },
      { glb: 'shell_left', pos: [-3.82, 0.003, 0], ry: PI / 2, n: [-1, 0], id: 'left' }, { glb: 'shell_right', pos: [3.82, 0.003, 0], ry: -PI / 2, n: [1, 0], id: 'right' }],
    floor: 'floor', rug: 'rug', rugAt: [-0.2, 0.012, -0.1], statics: [{ glb: 'deco' }],
    window: { pos: [-0.9, 1.9, -2.9], size: [2.2, 1.7] }, door: { pos: [-3.66, 1.05, 0.9], size: [0.3, 2.2, 1.2], wall: 'left', leaf: 'SM_WallC_door' }
  },
  env: 'warm-room', envIntensity: 0.7, exposure: 0.98, exposureNight: 0.15, envNight: 0.8, ringCol: '#fff1d8', puffCol: '#ffffff', starCol: '#ffffff', mirrorGlow: '#fff1dc', roofTint: '#e0f0ff', roofRib: '#e8c070',
  clothCols: ['#b4202c', '#2a6a46', '#f3ead2', '#e8b85a', '#6a8ac8', '#d86a3a'], foodCols: ['#c8202e', '#fff', '#2a9a4a', '#e8b85a'],
  fog: { day: '#8aa8c4', night: '#0a1428', d: 0.012, dn: 0.01 },
  light: {
    fill: 0.8, sun: 1.9, spot: 14, sunDay: '#fff1d8', sunNight: '#8aa4ff', sunNightK: 0.3, fillNight: 0.72, nbDay: 0.9, nbNight: 0.9,
    fillCfg: { sky: '#dfe9ff', ground: '#4a3020', intensity: 0.9 }, sunCfg: { color: '#fff1d8', intensity: 2.4 }, spotCfg: { color: '#fff1d8', intensity: 18, angle: 0.45 },
    points: {
      fire: { pos: [1.5, 0.7, -2.2], color: '#ff8a3a', intensity: 7, distance: 7, base: 6 },
      tree: { pos: [1.0, 2.5, 2.3], color: '#ffd27a', intensity: 7, distance: 7, base: 7 },
      desk: { pos: [-3.0, 1.45, 2.1], color: '#ffd9a0', intensity: 3, distance: 5, base: 3 },
      vanity: { pos: [-3.0, 1.5, -1.4], color: '#ffe0b0', intensity: 3, distance: 4.5, base: 2.8 },
      cab: { pos: [3.1, 2.0, -2.3], color: '#fff0c0', intensity: 2.5, distance: 3.5, base: 2.2 }
    },
    prio: ['fire', 'tree', 'cab', 'vanity', 'desk']
  },
  decor: { wall: WALLS, floor: FLOORS, frame: FRAMES, extra: MOODS },
  decorMats: { wall: ['oak_plank'], frame: ['oak_pine'], floor: ['oak_floor'] },
  screen: {
    name: '聖誕雪屋', bg: ['#1c4a34', '#a8202c', '#14301f'], glow: '255,240,200', acc: ['#ffd27a', '#ff8a8a', '#9be7c8', '#c9d8ff', '#ffb870'], ink: '#fff1d8', panel: 'rgba(14,40,28,.8)', bar: 'rgba(14,40,28,.6)',
    deskTag: '熱門話題 · 聖誕雪屋', posts: ['誰把聖誕樹的星星點亮了？', '今年的薑餅屋烤得超成功', '雪下得好大，來我家喝熱可可', '平安夜一起聽鐘聲吧'],
    tvTitle: '壁爐特輯  ·  平安夜', tvBg: ['#2a0e08', '#5a1a0c', '#12060a'], tvScene(g, w, h, t) {
      for (let i = 0; i < 40; i++) { const x = (i * 97 + t * 14 * (1 + (i % 3) * 0.3)) % w, y = (i * 53 + t * 38 * (0.6 + (i % 4) * 0.2)) % h; g.fillStyle = `rgba(255,255,255,${0.35 + (i % 4) * 0.12})`; g.beginPath(); g.arc(x, y, 1.6 + (i % 3), 0, 7); g.fill(); }
      for (let k = 0; k < 5; k++) { const x = w / 2 + (k - 2) * 34, hh = 90 + Math.sin(t * 6 + k * 2) * 24 + (k === 2 ? 40 : 0); const gr = g.createLinearGradient(0, h - 90, 0, h - 90 - hh); gr.addColorStop(0, 'rgba(255,90,20,.95)'); gr.addColorStop(0.6, 'rgba(255,190,60,.8)'); gr.addColorStop(1, 'rgba(255,240,160,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(x - 20, h - 90); g.quadraticCurveTo(x - 14, h - 90 - hh * 0.6, x + Math.sin(t * 5 + k) * 6, h - 90 - hh); g.quadraticCurveTo(x + 14, h - 90 - hh * 0.6, x + 20, h - 90); g.fill(); } },
    phoneBg: ['#2a6a46', '#14402a', '#0a2016'], phoneGlow: '255,230,170', phoneRows: [['TA', '外面下雪了，你那裡呢？'], ['群聊', '[圖片] 聖誕樹點亮了'], ['信箱', '收到一張聖誕卡片']],
    consoleBg: '#12301f', dialName: '聖誕電台', dialBg: ['#f3e2b8', '#d8b878'], easelBg: ['#cfe6f6', '#eaf4fb', '#f3f6f8', '#aec6d6'], easelTitle: 'Christmas Chalet · no.7',
    easelArt(g, w, h) { const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#0e2038'); bg.addColorStop(0.6, '#2a4a6a'); bg.addColorStop(1, '#e8f0f6'); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; for (let i = 0; i < 50; i++) { g.beginPath(); g.arc((i * 83) % w, (i * 47) % (h * 0.8), 1 + (i % 3), 0, 7); g.fill(); } g.fillStyle = '#1c5a34'; for (let k = 0; k < 4; k++) { const x = 90 + k * 90, y = h - 120 - (k % 2) * 30; g.beginPath(); g.moveTo(x, y - 140); g.lineTo(x - 50, y); g.lineTo(x + 50, y); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x, y - 140); g.lineTo(x - 22, y - 90); g.lineTo(x + 22, y - 90); g.fill(); g.fillStyle = '#1c5a34'; } g.fillStyle = 'rgba(0,0,0,.35)'; g.font = 'italic 14px serif'; g.fillText('Christmas Chalet · no.7', 24, h - 20); }
  },
  mats(W3D, T) {
    const pw = TX.planks(T, W3D, { bands: 6, base: '#f2e8da', seed: 3, jitter: 0.07, knots: 3 }), pf = TX.planks(T, W3D, { bands: 7, base: '#f4ead8', seed: 9, jitter: 0.09, seams: 2, knots: 4 }), pp = TX.planks(T, W3D, { bands: 4, base: '#f6ecda', seed: 5, jitter: 0.05, knots: 2 }), pb = TX.planks(T, W3D, { bands: 3, base: '#e8d6c0', seed: 7, jitter: 0.12, knots: 5, dark: 0.7 });
    const st = TX.stones(T, W3D, { rows: 5 });
    const plank = (t, color, rough, bs) => () => new T.MeshStandardMaterial({ color, map: t.map, bumpMap: t.bump, bumpScale: bs, roughness: rough, roughnessMap: t.rough, metalness: 0 });
    return {
      oak_plank: plank(pw, '#d6a06a', 0.82, 1.6), oak_pine: plank(pp, '#e0b27a', 0.7, 1.0), walnut_beam: plank(pb, '#6a4026', 0.75, 1.4), oak_floor: plank(pf, '#c89a62', 0.55, 1.8), concrete_stone: { color: '#9a958e', repeat: 2 },
      stone_hearth: () => new T.MeshStandardMaterial({ color: '#b8b0a4', map: st.map, bumpMap: st.bump, bumpScale: 3, roughness: 0.9 }),
      snow_cap: () => new T.MeshStandardMaterial({ color: '#f2f7ff', roughness: 0.82, emissive: new T.Color('#4a5a7a'), emissiveIntensity: 0.12 }),
      ice_clear: () => new T.MeshPhysicalMaterial({ color: '#d8ecff', roughness: 0.08, metalness: 0, transparent: true, opacity: 0.62, clearcoat: 1, envMapIntensity: 1.8 }),
      pine_green: () => W3D.mat.felt({ color: '#2a6a40', repeat: 4 }), felt_green: { color: '#1f6a3a', repeat: 5 }, ribbon_gold: () => W3D.mat.gold({ color: '#e8b85a' }), ceramic_orange: { color: '#e8742a' }, wax_cream: { color: '#f3e6cc' },
      art_rug_knit: () => new T.MeshStandardMaterial({ map: TX.knitRug(T, W3D), roughness: 0.96, metalness: 0 }),
      velvet_red: { color: '#b01a30', repeat: 5 }, velvet_green: { color: '#1f6a42', repeat: 5 },
      gold_warm: () => W3D.mat.gold({ color: '#e8b85a' }), copper: () => W3D.mat.copper(),
      ceramic_snow: { color: '#f8fbff' }, ceramic_ice: { color: '#d4e8f8' }, ceramic_red: { color: '#c8202e' }, ceramic_green: { color: '#1f7a4a' }, ceramic_cream: { color: '#f3ead2' }, ceramic_gold: { color: '#e8b85a' },
      lacquer_pine: { color: '#12402e' }, frostedGlass_ice: { tint: '#cfe8ff', roughness: 0.3, cheap: true },
      felt_cream: { color: '#f1e6cc', repeat: 5 }, felt_red: { color: '#b8202c', repeat: 5 }, felt_pine: { color: '#1f6a3a', repeat: 4 },
      leather_brown: { color: '#6a3a22', repeat: 4 }, leather_red: { color: '#a8202c', repeat: 4 }, paper_kraft: { color: '#e0c494', repeat: 3 },
      plastic_red: { color: '#d02a2a' }, plastic_green: { color: '#2a9a4a' }, plastic_gold: { color: '#e8b85a' },
      marble_white: { tone: 'white', polish: 0.8, repeat: 1.2, color: '#f4f6f8' }, iron: {},
      emissive_warm: { color: '#ffd9a0', intensity: 2.2 }, emissive_fire: { color: '#ff7a2a', intensity: 2.8 },
      clearGlass: { tint: '#e8f4ff', cheap: true }, opticalGlass: { variant: 'clear', tint: '#eef6ff', cheap: true }
    };
  },
  canon: {},
  names: { sofa: '木框絨布沙發', coffee: '圓茶几', chair: '木條轉椅', desk: '電腦', wardrobe: '松木衣櫃', cabinet: '展示櫃', tv: '壁爐', kitchen: '熱可可廚房', vanity: '梳妝台', vstool: '圓凳', easel: '畫架', mailbox: '郵筒', toybox: '禮物盒', petbed: '寵物小木屋', cstool: '雪球底座', radio: '聖誕收音機', crystal: '玻璃雪球' },
  tips: { tv: '壁爐的火在跳動，上面的電視可以一起看影音。長按可以添柴。', kitchen: '鍋子掀開，熱可可冒出香氣。', crystal: '點一下搖晃雪球，雪花慢慢落下。', radio: '點一下打開一起聽；長按可以開關聖誕音樂、換下一首。', toybox: '緞帶蓋子掀開，小東西彈出來、落地晃一晃。打開刺繡物語（療癒 ASMR）。', petbed: '小木屋的屋頂掀開，寵物探出頭。' },
  // 格局（山屋）：聖誕樹在右前角、禮物堆在樹旁；熱可可廚房貼著右牆、靠近壁爐；梳妝台換到左牆窗邊，電腦桌在門的另一側
  home: { coffee: { x: 0.2, z: -0.5 }, cstool: { x: -0.2, z: 1.0 }, toybox: { x: -1.5, z: 2.3, ry: 0.1 }, petbed: { x: -0.25, z: 2.0, ry: 0.2 }, easel: { x: -1.95, z: 0.55, ry: 0.4 },
    kitchen: { x: 3.2, z: -0.85, ry: -PI / 2 }, vanity: { x: -3.38, z: -1.4 }, vstool: { x: -2.62, z: -1.4 }, desk: { x: -3.3, z: 2.13 }, chair: { x: -2.42, z: 2.13 } },
  scale: { desk: 0.9, sofa: 1.05, wardrobe: 0.97, kitchen: 0.96 },
  drop: ['aquarium', 'tv'],
  heroes: [
    { id: 'tree', glb: 'tree', name: '聖誕樹', kind: 'floor', fp: [1.9, 1.9], home: { x: 2.42, z: 1.5, ry: 0 }, tip: '點一下裝飾聖誕樹：掛球、點燈、加星星。', focus: 8.5 },
    { id: 'gifts', glb: 'gifts', name: '禮物堆', kind: 'floor', fp: [1.0, 1.0], home: { x: 0.92, z: 1.3, ry: 0 }, tip: '點一下，拆開一個禮物。', focus: 6.5 },
    { id: 'tv', glb: 'tv_console', name: '壁爐', kind: 'floor', fp: [2.3, 0.9], home: { x: 1.5, z: -2.5, ry: 0 }, app: { href: 'Watch.html', label: '一起看' }, tip: '壁爐的火在跳動，上面的電視可以一起看影音。', top: { w: 1.9, d: 0.4, y: 1.42, cz: -0.12 }, focus: 8 }
  ],
  at: { console: [0.72, 0, 0], camera: [-0.72, 0, 0] },
  audioHero: 'tv',
  async outside({ ctx, W3D, T, baker }) {
    const g = new T.Group(); g.name = 'outside'; g.userData.noPick = true; ctx.scene.add(g);
    const sky = makeSky(T, g, { day: ['#5a92c4', '#8ab4d6', '#b8d0e2'], night: ['#040816', '#0a1a3a', '#1a3050'], stars: 1.2 });
    const halo = makeHalo(T, g, { inner: '#a9c4dc', outer: '#3e5a78', radius: 46, y: -1.2 });
    const snowMat = new T.MeshStandardMaterial({ color: '#a3b8da', roughness: 0.95 });
    const ground = makeGround(T, g, { radius: 80, y: -0.36, flat: 7.4, amp: 1.6, material: snowMat });
    { const ge = ground.geometry, pa = ge.attributes.position, ca = new Float32Array(pa.count * 3), c0 = new T.Color('#ffffff'), c1 = new T.Color('#5b78ac'), c = new T.Color();   // 雪地：中心亮、遠處漸漸沉進藍色
      for (let i = 0; i < pa.count; i++) { const r = Math.hypot(pa.getX(i), pa.getZ(i)), k = Math.min(1, Math.max(0, (r - 8) / 52)); c.copy(c0).lerp(c1, k * k * (3 - 2 * k)); ca.set([c.r, c.g, c.b], i * 3); }
      ge.setAttribute('color', new T.BufferAttribute(ca, 3)); snowMat.vertexColors = true; snowMat.needsUpdate = true; }
    const moon = glow(T, g, { pos: [30, 36, -85], size: 30, color: '#e8f0ff', opacity: 0.8 });
    // 雪松林：兩層圓錐疊成一棵，InstancedMesh（一個 draw call）
    const pineGeo = (() => { const a = new T.ConeGeometry(1.6, 3.4, 9), b = new T.ConeGeometry(1.2, 2.8, 9); b.translate(0, 2.0, 0); a.translate(0, 1.7, 0); return T.mergeGeometries ? T.mergeGeometries([a, b]) : a; })();
    const pines = ring(T, g, pineGeo, new T.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }), 150, { r0: 9.6, r1: 46, y: -0.45, s0: 0.4, s1: 1.0, sy: 1.2, seed: 21, colors: ['#173a2c', '#1f4a38', '#12302a', '#2a5a44'] });
    // —— 小屋四周的雪堆、踏石小徑、路燈、木柵欄（讓房子像坐在一片有設計的雪地上） —— //
    const R0 = ((seed) => { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; })(33);
    const lumpMat = new T.MeshStandardMaterial({ color: '#f4f8ff', roughness: 0.85, emissive: new T.Color('#3a4a6a'), emissiveIntensity: 0.12 });
    const lumpPos = []; for (let i = 0; i < 20; i++) { const x = -4.3 + i * 0.44; lumpPos.push([x, -3.42], [x, 3.42]); } for (let i = 0; i < 15; i++) { const z = -3.2 + i * 0.44; lumpPos.push([-4.18, z], [4.18, z]); }
    const lumps = new T.InstancedMesh(new T.SphereGeometry(1, 14, 9), lumpMat, lumpPos.length), mm = new T.Matrix4(), qq = new T.Quaternion(), ee = new T.Euler(), pp = new T.Vector3(), ss = new T.Vector3();
    lumpPos.forEach(([x, z], i) => { const k = 0.8 + R0() * 0.7; pp.set(x + (R0() - 0.5) * 0.2, -0.3 + R0() * 0.05, z + (R0() - 0.5) * 0.2); ss.set(0.42 * k, 0.17 + R0() * 0.12, 0.42 * k); ee.set(0, R0() * 6, 0); qq.setFromEuler(ee); mm.compose(pp, qq, ss); lumps.setMatrixAt(i, mm); });
    lumps.userData.noPick = true; lumps.castShadow = false; g.add(lumps);
    const stoneMat = new T.MeshStandardMaterial({ color: '#8a93a3', roughness: 0.9 }), stones = new T.InstancedMesh(new T.CylinderGeometry(0.36, 0.4, 0.08, 12), stoneMat, 8);
    for (let i = 0; i < 8; i++) { const a = i / 7; pp.set(-4.9 - a * 3.4 + Math.sin(a * 3) * 0.2, -0.32, 0.9 + a * a * 3.6 + Math.sin(a * 6) * 0.15); ss.set(1 + R0() * 0.3, 1, 0.75 + R0() * 0.3); ee.set(0, R0() * 3, 0); qq.setFromEuler(ee); mm.compose(pp, qq, ss); stones.setMatrixAt(i, mm); }
    stones.userData.noPick = true; g.add(stones);
    const iron = new T.MeshStandardMaterial({ color: '#1a1f2a', roughness: 0.5, metalness: 0.6 }), lampG = new T.Group(); lampG.position.set(-5.3, -0.36, -0.3); lampG.userData.noPick = true; g.add(lampG);
    { const pole = new T.Mesh(new T.CylinderGeometry(0.05, 0.08, 2.2, 10), iron); pole.position.y = 1.1; lampG.add(pole); const cap = new T.Mesh(new T.ConeGeometry(0.2, 0.2, 4), iron); cap.position.y = 2.65; cap.rotation.y = Math.PI / 4; lampG.add(cap);
      const bulb = new T.Mesh(new T.BoxGeometry(0.22, 0.34, 0.22), new T.MeshStandardMaterial({ color: '#ffe2a0', emissive: new T.Color('#ffc060'), emissiveIntensity: 2.2 })); bulb.position.y = 2.4; lampG.add(bulb); lampG.userData.bulb = bulb; }
    const lampGlow = glow(T, g, { pos: [-5.3, 2.05, -0.3], size: 2.6, color: '#ffc870', opacity: 0.3 });
    const fenceMat = new T.MeshStandardMaterial({ color: '#7a5a3e', roughness: 0.85 }), fence = new T.InstancedMesh(new T.BoxGeometry(0.12, 0.9, 0.08), fenceMat, 26);
    for (let i = 0; i < 26; i++) { const x = -9 + i * 0.5; pp.set(x, 0.08, -7.6 + Math.sin(i * 0.4) * 0.2); ss.set(1, 0.85 + R0() * 0.3, 1); ee.set(0, 0, (R0() - 0.5) * 0.1); qq.setFromEuler(ee); mm.compose(pp, qq, ss); fence.setMatrixAt(i, mm); }
    const rail = new T.Mesh(new T.BoxGeometry(13, 0.08, 0.06), fenceMat); rail.position.set(-2.5, 0.35, -7.6); fence.userData.noPick = rail.userData.noPick = true; g.add(fence, rail);
    // 前院（鏡頭下方那片雪地）：雪橇與禮物、雪人、幾棵積雪的小樅樹——全部和雪堆柵欄一起壓成一個 mesh
    const yard = [], ym = (c, r = 0.85, m = 0) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), put = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); g.add(o); yard.push(o); return o; };
    { const Y0 = -0.34, wood = ym('#8a5a36'), woodD = ym('#5a3a22'), red = ym('#c8202e', 0.5), green = ym('#1f7a4a', 0.5), gold = ym('#e8b85a', 0.3, 0.8), snow = ym('#f6f9ff', 0.8), fir = ym('#1c4a36', 0.95), coal = ym('#1a1f2a', 0.6), carrot = ym('#e8742a', 0.6);
      // 雪橇（朝右前方）
      const sx0 = -2.4, sz0 = 6.3, sr = 0.5;
      for (const k of [-1, 1]) { put(new T.BoxGeometry(1.7, 0.06, 0.07), woodD, sx0 + Math.sin(sr) * k * 0.32, Y0 + 0.06, sz0 + Math.cos(sr) * k * 0.32, 0, sr, 0); put(new T.TorusGeometry(0.16, 0.035, 6, 10, Math.PI), woodD, sx0 + Math.sin(sr) * k * 0.32 + Math.cos(sr) * 0.85, Y0 + 0.2, sz0 + Math.cos(sr) * k * 0.32 - Math.sin(sr) * 0.85, 0, sr, -Math.PI / 2); }
      for (let i = 0; i < 5; i++) put(new T.BoxGeometry(1.3, 0.035, 0.11), wood, sx0 + Math.sin(sr) * (i - 2) * 0.15, Y0 + 0.27, sz0 + Math.cos(sr) * (i - 2) * 0.15, 0, sr, 0);
      for (const k of [-0.5, 0.45]) for (const q of [-1, 1]) put(new T.BoxGeometry(0.05, 0.2, 0.05), woodD, sx0 + Math.cos(sr) * k + Math.sin(sr) * q * 0.32, Y0 + 0.16, sz0 - Math.sin(sr) * k + Math.cos(sr) * q * 0.32);
      [[-0.25, 0.36, red, gold], [0.28, 0.3, green, gold], [0.02, 0.24, snow, red]].forEach(([k, sz1, c, rb], i) => { const bx = sx0 + Math.cos(sr) * k, bz = sz0 - Math.sin(sr) * k; put(new T.BoxGeometry(sz1, sz1 * 0.8, sz1), c, bx, Y0 + 0.29 + sz1 * 0.4 + (i === 2 ? 0.3 : 0), bz, 0, sr + i * 0.4, 0); put(new T.BoxGeometry(sz1 + 0.012, sz1 * 0.8 + 0.012, 0.05), rb, bx, Y0 + 0.29 + sz1 * 0.4 + (i === 2 ? 0.3 : 0), bz, 0, sr + i * 0.4, 0); });
      // 雪人
      const mx = 4.3, mz = 5.2; put(new T.SphereGeometry(0.42, 16, 12), snow, mx, Y0 + 0.36, mz); put(new T.SphereGeometry(0.3, 16, 12), snow, mx, Y0 + 0.92, mz); put(new T.SphereGeometry(0.21, 16, 12), snow, mx, Y0 + 1.34, mz);
      put(new T.CylinderGeometry(0.2, 0.2, 0.03, 14), coal, mx, Y0 + 1.5, mz); put(new T.CylinderGeometry(0.13, 0.14, 0.24, 14), coal, mx, Y0 + 1.63, mz); put(new T.TorusGeometry(0.2, 0.05, 6, 14), red, mx, Y0 + 1.14, mz, Math.PI / 2);
      put(new T.ConeGeometry(0.035, 0.2, 8), carrot, mx + 0.11, Y0 + 1.35, mz + 0.2, Math.PI / 2, 0, -0.5); for (const e of [-1, 1]) put(new T.SphereGeometry(0.025, 6, 5), coal, mx + 0.05 + e * 0.07, Y0 + 1.42, mz + 0.17 - e * 0.04);
      for (const e of [-1, 1]) put(new T.CylinderGeometry(0.012, 0.016, 0.5, 5), woodD, mx + e * 0.4, Y0 + 1.0, mz, 0, 0, e * -1.0);
      // 積雪的小樅樹
      [[6.4, 3.4, 1.0], [-5.9, 5.2, 1.25], [1.2, 8.2, 0.9], [-7.4, 1.6, 0.85]].forEach(([x, z, k]) => { put(new T.CylinderGeometry(0.07 * k, 0.09 * k, 0.4 * k, 6), woodD, x, Y0 + 0.2 * k, z); for (let i = 0; i < 3; i++) { const r = (0.62 - i * 0.16) * k, h = (0.75 - i * 0.08) * k, y = Y0 + (0.6 + i * 0.5) * k; put(new T.ConeGeometry(r, h, 9), fir, x, y, z, 0, i); put(new T.ConeGeometry(r * 0.72, h * 0.5, 9), snow, x, y + h * 0.27, z, 0, i + 0.3); } });
    }
    baker.flatten(g, [lumps, stones, fence, rail].concat(yard, lampG.children.filter((o) => o !== lampG.userData.bulb)), { name: 'yard' });   // 雪堆、踏石、柵欄、燈柱：壓成一個 mesh（一個 draw call）
    const snowfall = drift(T, g, { count: Math.round(220 * Math.max(0.5, W3D.Q.density)), box: [34, 18, 30], center: [0, 0, -4], map: dotMap(T, 'dot'), color: '#fff', size: 0.16, fall: 1.1, sway: 0.7, opacity: 0.9, seed: 4 });
    const dayFog = new T.Color('#9cbde6'), nightFog = new T.Color('#0a1428'), cl = new T.Color();
    return {
      fogColor: new T.Color('#9cbde6'),
      update(dt, t, live, wx) { sky.update(live.night, wx.flash, t); moon.material.opacity = 0.1 + 0.8 * live.night; lampGlow.material.opacity = 0.12 + 0.6 * live.night; lampG.userData.bulb.material.emissiveIntensity = 0.8 + 2.4 * live.night; halo.set(1 - live.night * 0.7, t); cl.set('#a4c4f0').lerp(new T.Color('#3a5a96'), live.night * 0.9); snowMat.color.copy(cl); this.fogColor.copy(dayFog).lerp(nightFog, live.night); snowfall.amount = 0.5 + 0.5 * wx.snow; snowfall.update(dt, t, wx.rain * 2); },
      dispose() { snowfall.dispose(); ctx.scene.remove(g); }
    };
  },
  async setup(env) {
    const { W3D, T, root, byId, ACT, tw, sleep, node, L, pts, ctx, ld, say, stat, audio, rs, puff, wp, screens } = env;
    const treeF = byId.tree, fire = byId.tv, gifts = byId.gifts, globe = byId.crystal, kit = byId.kitchen;
    // —— 聖誕樹：三段裝飾（掛球 → 點燈 → 星星＋緞帶） —— //
    const tmdl = treeF.mdl, socks = []; for (let i = 0; i < 60; i++) { const so = node(treeF, 'SOCKET_ornament' + i); if (!so) break; socks.push(so.position.clone()); }
    const ballGeo = new T.SphereGeometry(0.07, 14, 10), ballMat = W3D.mat.ceramic({ color: '#ffffff' });
    const balls = new T.InstancedMesh(ballGeo, ballMat, Math.max(1, socks.length)), BC = ['#c8202e', '#e8b85a', '#2a6ac8', '#f3ead2', '#c82a8a'].map((c) => new T.Color(c)), m4 = new T.Matrix4(), v3 = new T.Vector3(), q = new T.Quaternion();
    socks.forEach((p, i) => { balls.setColorAt(i, BC[i % BC.length]); }); balls.frustumCulled = false; balls.userData.noPick = true; tmdl.add(balls);
    const ballK = socks.map(() => 0);
    // 燈串：沿樹螺旋（three.js 是 Y 朝上；原本寫成 Z 朝上，燈串橫著伸出樹外）
    const NL = 70, lpos = [];
    for (let i = 0; i < NL; i++) { const k = i / NL, a = k * PI * 2 * 5.5, r = 1.45 * (1 - k * 0.88) * 0.92, h = 0.78 + k * 2.4; lpos.push(new T.Vector3(Math.cos(a) * r, h, Math.sin(a) * r)); }
    // 小燈＋光暈合成一個 Points（每顆是一個亮心加一圈暖光的小光點，顏色逐顆閃）：比「一顆顆小球」省一個 draw call，夜裡樹也不會只剩幾個小色點
    const glowGeo = new T.BufferGeometry(), lcol = new Float32Array(NL * 3).fill(1); glowGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(lpos.flatMap((p) => [p.x * 1.03, p.y, p.z * 1.03])), 3)); glowGeo.setAttribute('color', new T.BufferAttribute(lcol, 3));
    const lightsG = new T.Points(glowGeo, new T.PointsMaterial({ map: env.dotTex, size: 0.24, vertexColors: true, transparent: true, opacity: 1, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true }));
    lightsG.frustumCulled = false; lightsG.userData.noPick = true; lightsG.visible = false; tmdl.add(lightsG);
    // 枝葉：夜裡留一點自己的綠（材質是這棵樹專用的一份，不影響別的毛氈）
    const leafMats = new Set();
    const markLeaves = () => { leafMats.clear(); tmdl.traverse((o) => { if (!o.isMesh || !o.material || !o.material.emissive || !/^(pine|felt_green)/.test(o.userData.mn || '')) return; if (!o.material.userData.treeLeaf) { o.material = o.material.clone(); o.material.userData.treeLeaf = true; o.material.userData.w3dKeep = true; } o.material.emissive.set('#1f5c36'); leafMats.add(o.material); }); };
    markLeaves();
    const garland = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(lpos.map((p) => p.clone().multiplyScalar(0.98))), 160, 0.016, 5, false), W3D.mat.gold({ color: '#e8b85a' })); garland.visible = false; garland.userData.noPick = true; tmdl.add(garland);
    const star = node(treeF, 'SM_Tree_star'); let stage3 = rs.tree == null ? 2 : rs.tree, shown = [0, 0, 0];   // 預設掛好球與燈串，第一次點是「掛上緞帶與星星、完成」，不是收掉
    function paintTree(k, quiet) {
      if (k >= 1) balls.visible = true; if (k >= 2) lightsG.visible = true; if (k >= 3) garland.visible = true;
      if (quiet) { ballK.fill(k >= 1 ? 1 : 0); lightsG.visible = k >= 2; garland.visible = k >= 3; balls.visible = k >= 1; }
    }
    paintTree(stage3, true);
    ACT.tree = async (f) => {
      stage3 = stage3 >= 3 ? 0 : stage3 + 1; rs.tree = stage3; ctx.store.save(); audio && audio.sfx(stage3 ? 'chime' : 'switch');
      if (stage3 === 0) { ballK.forEach((_, i) => { setTimeout(() => { ballK[i] = 0; }, i * 25); }); lightsG.visible = false; garland.visible = false; say('把裝飾收起來了'); }
      else { if (stage3 === 1) { balls.visible = true; ballK.forEach((_, i) => { setTimeout(() => { ballK[i] = 0.001; }, i * 45); }); say('掛上聖誕球'); } if (stage3 === 2) { lightsG.visible = true; say('點亮燈串'); } if (stage3 === 3) { garland.visible = true; say('金色緞帶與星星完成了'); stat('tree'); puff(wp(f, 0, 3.3, 0), '#ffe9a0', 10, 0.8, 1.6, 0.34); } }
      tw(f.group.scale, 1.02, 150, { ease: 'out' }).then(() => tw(f.group.scale, 1, 400, { ease: 'outBack' }));
      await ctx.focusOn(f, { dist: 8.5 }); await sleep(500);
    };
    // —— 壁爐 —— //
    const flame = node(fire, 'SM_Fire'); let flare = 0;
    fire.actions = [{ id: 'log', n: '添柴', fn: () => { flare = 1; audio && audio.sfx('plop'); puff(wp(fire, 0, 0.5, -0.1), '#ffb060', 7, 1.0, 1.4, 0.22); say('火更旺了'); stat('fire'); } }];
    const baseTv = ACT.tv; ACT.tv = async (f) => { flare = 0.8; return baseTv(f); };
    // —— 禮物：拆開一個 —— //
    const gl = [0, 1, 2, 3].map((i) => ({ box: node(gifts, 'SM_Gift_' + i), lid: node(gifts, 'SM_Gift_' + i + '_lid'), open: false, item: null }));
    const mkItem = (i) => { const g2 = new T.Group(); const gold = W3D.mat.gold({ color: '#ffcf4a' });
      if (i === 0) { const sh = new T.Shape(); for (let k = 0; k < 10; k++) { const a = PI / 2 + PI * k / 5, r = k % 2 ? 0.05 : 0.12; (k ? sh.lineTo : sh.moveTo).call(sh, Math.cos(a) * r, Math.sin(a) * r); } g2.add(new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008 }), gold)); }
      else if (i === 1) { g2.add(new T.Mesh(new T.SphereGeometry(0.09, 20, 14), W3D.mat.ceramic({ color: '#c8202e' }))); const c = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.03, 12), gold); c.position.y = 0.1; g2.add(c); }
      else if (i === 2) { const b = new T.Mesh(new T.SphereGeometry(0.09, 16, 12), W3D.mat.felt({ color: '#a8703a', repeat: 2 })); g2.add(b); const h = new T.Mesh(new T.SphereGeometry(0.065, 16, 12), W3D.mat.felt({ color: '#a8703a', repeat: 2 })); h.position.set(0, 0.13, 0.02); g2.add(h); for (const s of [-1, 1]) { const e = new T.Mesh(new T.SphereGeometry(0.025, 8, 6), W3D.mat.felt({ color: '#a8703a', repeat: 2 })); e.position.set(s * 0.05, 0.19, 0); g2.add(e); } }
      else { g2.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0, 0, 0), new T.Vector3(0, 0.16, 0), new T.Vector3(0.05, 0.22, 0), new T.Vector3(0.1, 0.17, 0)]), 20, 0.015, 8), W3D.mat.ceramic({ color: '#e82a2a' }))); }
      g2.userData.noPick = true; g2.visible = false; return g2; };
    gl.forEach((o, i) => { if (!o.box) return; o.item = mkItem(i); const b = new T.Box3().setFromObject(o.box); o.top = b.max.y; o.cx = (b.max.x + b.min.x) / 2; o.cz = (b.max.z + b.min.z) / 2; });
    let gi = 0;
    ACT.gifts = async (f) => {
      const o = gl[gi % 4]; gi++; if (!o.lid) return;
      const open = !o.open; o.open = open; audio && audio.sfx('chime');
      const lid = o.lid; tw(lid.rotation, { x: open ? -1.6 : 0 }, 500, { ease: 'out' });
      if (open) {
        stat('gift'); const it = o.item; f.mdl.add(it); it.visible = true; it.scale.setScalar(0.01); it.position.set(o.cx, o.top, o.cz);
        tw(it.scale, 1.5, 350, { ease: 'outBack' }); tw(it.position, { y: o.top + 0.45 }, 500, { ease: 'out' }); tw(it.rotation, { y: 6.28 }, 1200, { ease: 'out' });
        puff(wp(f, o.cx, o.top + 0.3, o.cz), '#ffe9a0', 8, 0.7, 1.4, 0.22);
        setTimeout(() => { tw(it.scale, 0.01, 300, { ease: 'in' }).then(() => { it.visible = false; }); tw(lid.rotation, { x: 0 }, 500, { ease: 'out' }); o.open = false; }, 3000);
      }
      await ctx.focusOn(f, { dist: 6.5 }); await sleep(700);
    };
    // —— 玻璃雪球：搖一搖 —— //
    const SN = 90, sgeo = new T.BufferGeometry(), spos = new Float32Array(SN * 3), sseed = [];
    for (let i = 0; i < SN; i++) { const a = Math.random() * 6.28, b = Math.acos(2 * Math.random() - 1), r = 0.02 + Math.random() * 0.09; sseed.push({ a, b, r, v: 0.3 + Math.random() * 0.5, y: (Math.random() - 0.5) * 0.2 }); }
    sgeo.setAttribute('position', new T.BufferAttribute(spos, 3));
    const snowPts = new T.Points(sgeo, new T.PointsMaterial({ map: dotMap(T), color: '#ffffff', size: 0.026, transparent: true, opacity: 0.95, depthWrite: false })); snowPts.frustumCulled = false; snowPts.userData.noPick = true; globe.group.add(snowPts);
    let shake = 0;
    function shakeGlobe() { shake = 1; audio && audio.sfx('chime'); stat('globe'); tw(globe.group.rotation, { z: 0.14 }, 100, { ease: 'out' }).then(() => tw(globe.group.rotation, { z: -0.1 }, 130, { ease: 'inOut' })).then(() => tw(globe.group.rotation, { z: 0 }, 300, { ease: 'outBack' })); }
    ACT.crystal = async (f) => { shakeGlobe(); await ctx.focusOn(f, { dist: 4.4 }); await sleep(1400); };
    globe.shake = () => shakeGlobe();
    // —— 熱可可 —— //
    const mugG = new T.Group(); mugG.visible = false; mugG.userData.noPick = true; kit.mdl.add(mugG);
    { const mug = new T.Mesh(new T.LatheGeometry([[0, 0], [0.07, 0], [0.075, 0.01], [0.078, 0.12], [0.07, 0.125], [0.066, 0.115], [0.064, 0.02], [0, 0.015]].map((p) => new T.Vector2(p[0], p[1])), 28), W3D.mat.ceramic({ color: '#c8202e' })); mugG.add(mug);
      const handle = new T.Mesh(new T.TorusGeometry(0.04, 0.009, 8, 16, PI), W3D.mat.ceramic({ color: '#c8202e' })); handle.position.set(0.075, 0.07, 0); handle.rotation.z = -PI / 2; mugG.add(handle);
      const co = new T.Mesh(new T.CircleGeometry(0.063, 24), W3D.mat.ceramic({ color: '#4a2412' })); co.rotation.x = -PI / 2; co.position.y = 0.108; mugG.add(co);
      for (let i = 0; i < 3; i++) { const mm = new T.Mesh(new T.BoxGeometry(0.03, 0.03, 0.03), W3D.mat.felt({ color: '#fffaf0', repeat: 1 })); mm.position.set(-0.025 + i * 0.025, 0.124, (i % 2) * 0.02 - 0.01); mm.rotation.y = i; mugG.add(mm); } }
    mugG.scale.setScalar(2.2); mugG.position.set(-1.0, 0.98, 0.05);
    const baseK = ACT.kitchen; let mugT = 0;
    ACT.kitchen = async (f) => { mugG.visible = true; mugG.scale.setScalar(0.01); tw(mugG.scale, 2.2, 400, { ease: 'outBack' }); puff(wp(f, -1.0, 1.4, 0.05), '#ffffff', 8, 0.9, 1.8, 0.24); stat('cocoa'); say('熱可可好了'); clearTimeout(mugT); mugT = setTimeout(() => tw(mugG.scale, 0.01, 300, { ease: 'in' }).then(() => { mugG.visible = false; }), 6500); return baseK(f); };
    // 火焰餘燼
    const embers = drift(T, root, { count: 24, box: [1.1, 1.4, 0.3], center: [1.5, 0.3, -2.4], map: dotMap(T), color: '#ffa04a', size: 0.06, fall: -0.5, sway: 0.2, opacity: 0.9, additive: true, seed: 9 });
    let twk = 0;
    return {
      update(dt, t, live, wx, aw, night, calm) {
        // 火（減少動態效果：火焰、燈串、雪球裡的雪停住；搖雪球時照樣飄）
        flare += (0 - flare) * (1 - Math.exp(-dt * 0.8)); if (flame) { const fl = 0.95 + 0.15 * Math.sin(t * 9) + 0.08 * Math.sin(t * 17 + 1); flame.scale.set(1 + 0.06 * Math.sin(t * 7), fl * (1 + flare * 0.5), 1 + 0.06 * Math.cos(t * 8)); if (flame.material.emissiveIntensity != null) flame.material.emissiveIntensity = 2.2 + flare * 2 + Math.sin(t * 11) * 0.4; }
        embers.update(calm ? 0 : dt, t, 0);
        // 掛球彈出
        let ch = false; for (let i = 0; i < ballK.length; i++) { const tgt = stage3 >= 1 ? 1 : 0, cur = ballK[i]; if (cur > 0 && cur < 1 && stage3 >= 1) { ballK[i] = Math.min(1, cur + dt * 3.2); ch = true; } else if (stage3 === 0 && cur > 0) { ballK[i] = Math.max(0, cur - dt * 4); ch = true; } }
        if (ch || !balls._init) { balls._init = 1; socks.forEach((p, i) => { const k = ballK[i], s = Math.max(0.001, k < 1 ? 1 + Math.pow(k - 1, 3) * 2.0 + 0.4 * Math.sin(k * PI) * 0.5 : 1) * (k > 0 ? 1 : 0.001); m4.compose(v3.copy(p), q, new T.Vector3(s, s, s)); balls.setMatrixAt(i, m4); }); balls.instanceMatrix.needsUpdate = true; }
        // 燈串閃爍
        if (lightsG.visible) { lightsG.material.opacity = (0.6 + 0.4 * night) * aw; lightsG.material.size = 0.2 + 0.16 * night; }
        leafMats.forEach((m) => { m.emissiveIntensity = (0.1 + 0.6 * night) * aw; });
        if (lightsG.visible && (!calm || !lightsG.userData.posed)) { lightsG.userData.posed = 1; twk += calm ? 0 : dt; const col = new T.Color(); for (let i = 0; i < NL; i++) { const ph = Math.sin(twk * 3 + i * 0.9) * 0.5 + 0.5; col.setHSL(((i % 5) * 0.17 + 0.02) % 1, 0.9, 0.42 + ph * 0.3); lcol[i * 3] = col.r; lcol[i * 3 + 1] = col.g; lcol[i * 3 + 2] = col.b; } glowGeo.attributes.color.needsUpdate = true; }
        if (star && star.material && star.material.emissiveIntensity != null) star.material.emissiveIntensity = (stage3 >= 3 ? 3 : 1.2) * (0.85 + 0.15 * Math.sin(t * 3)) * (0.7 + night * 0.9);
        // 雪球
        shake += (0 - shake) * (1 - Math.exp(-dt * 0.9)); if (calm && shake < 0.02) dt = 0; { const pa = sgeo.attributes.position; for (let i = 0; i < SN; i++) { const s = sseed[i]; s.y -= dt * 0.05 * s.v * (1 - shake * 0.6); const rr = s.r; if (s.y < -0.1) s.y += 0.28; const ang = s.a + t * 0.4 + shake * Math.sin(t * 6 + i) * 3; pa.setXYZ(i, Math.cos(ang) * rr * (1 + shake * 0.9) * Math.sin(s.b), 0.26 + s.y + shake * Math.sin(t * 4 + i) * 0.05, Math.sin(ang) * rr * (1 + shake * 0.9) * Math.sin(s.b)); } pa.needsUpdate = true; snowPts.material.opacity = 0.7 + shake * 0.3; }
      },
      pointK(k) { return k === 'fire' ? (0.75 + (env.calm ? 0 : 0.25 * Math.sin(performance.now() / 120)) + flare * 0.6) : k === 'tree' ? (stage3 >= 2 ? 1.2 : 0.55) : 1; },
      applyExtra(rsx, quiet, m) { if (!m) return; L.fill.color.set(m.fill); L.sun.color.set(m.sun); },
      audio(a) { a.attach('hero', fire.group, {}); },
      onQuality() { markLeaves(); },
      dispose() { embers.dispose(); glowGeo.dispose(); lightsG.material.dispose(); }
    };
  }
};

export default {
  id: 'christmas', zh: '聖誕雪屋', en: 'CHRISTMAS CHALET', ambLabel: '雪屋環境音', ambSub: '壁爐的劈啪聲、窗外的風雪與遠方的雪橇鈴', soundSub: '靠近壁爐、收音機、窗戶時聲音會變大', audioTheme: 'christmas',
  palette: { bg: '#0a1a14', night: '#05070B', ac: '255,196,120', g1: '40,70,48', g2: '8,24,16', rain: '#d8e8f4', snow: '#ffffff' },
  env: 'warm-room', exposure: 1.15, dir: 'christmas', matTable: CFG.mats, canon: CFG.canon, layoutV: 2,
  levels: () => import('./space-lv-christmas.js'),     // 星空閣樓、禮物倉庫、雪地庭院（第三輪）
  house: { sky: { day: ['#8cb8e2', '#d4e4f2', '#eef3f8'], night: ['#0a1430', '#16244a', '#060b1a'] }, fillSky: '#e6eeff', fillGround: '#8a96a8', bg: '#c4d8ec', bgN: '#060b1a', fog: '#c4d8ec', fogN: '#0a1226', mote: '#ffffff', az: -28, pol: 62 },
  shake: { say: '搖落了幾顆雪球', make: (W, T) => new T.Mesh(new T.SphereGeometry(0.07, 16, 12), W.mat.ceramic({ color: '#fbfdff' })) },
  camera: {
    fov: 44, minDist: 6.5, maxDist: 40, homeDist: 27,
    view: { az: -34, pol: 50 }, fit: { width: 1.0, cy: -0.02 },   // 預設視角：從左前看，石砌壁爐在正中、聖誕樹在右前
    home: { pos: [10.5, 21, 15.2], look: [0, 0.8, -0.2], fov: 44 },
    deco: { pos: [4.5, 23.4, 18.1], look: [0.1, 0.2, 4.2] },
    bounds: { min: [-4, 0, -3.6], max: [4, 2.6, 3.6] },
    intro: { from: { pos: [3.9, 3.4, 3.6], look: [2.42, 1.7, 1.5], fov: 44 }, fromShort: { pos: [5.0, 11.0, 9.8], look: [0, 0.9, 0.3], fov: 44 } }
  },
  build(ctx) { return buildRoom(ctx, CFG); }
};
