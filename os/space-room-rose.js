/* WARMTH 3D SPACE · 薔薇夜宴 Rose Nocturne（對應開場主題「薔薇夜宴」gothic）。
   深酒紅絲絨、黑色大理石、古董金、玻璃薔薇與雕花家具；窗外是紅色黃昏與月夜的哥德尖塔。家具與建築是 Blender 做的 GLB（tools/blender/space/rose → assets/models/space/rose），
   組裝在 space-kit.js；這裡只放這個房間的材質、窗外、主角（玻璃薔薇罩、燭台、留聲機、窗簾）與專屬互動。介面同 space-room-ocean.js 檔頭。 */
import { buildRoom } from './space-kit.js';
import { makeSky, makeHalo, ring, drift, glow, dotMap } from './space-sky.js';

const PI = Math.PI;
const WALLS = [
  { id: 'wine', name: '酒紅絲絨', css: '#6a1632' }, { id: 'noir', name: '黑玫瑰', css: '#2a1018' }, { id: 'plum', name: '暗紫', css: '#3d1a4a' }, { id: 'moss', name: '墨綠', css: '#153a2c' }, { id: 'ink', name: '午夜藍', css: '#14204a' }
];
const FLOORS = [
  { id: 'noir', name: '黑曜大理石', css: '#ffffff', make: (W) => W.mat.marble({ tone: 'black', polish: 0.9, repeat: [1.6, 1.3] }) },
  { id: 'ivory', name: '象牙白', css: '#f1e6d6', make: (W) => W.mat.marble({ tone: 'cream', polish: 0.85, repeat: [1.6, 1.3] }) },
  { id: 'rose', name: '玫瑰石', css: '#e6b7b8', make: (W) => W.mat.marble({ tone: 'rose', polish: 0.85, repeat: [1.6, 1.3] }) },
  { id: 'jade', name: '翡翠綠', css: '#7fbf9a', make: (W) => W.mat.marble({ tone: 'green', polish: 0.85, repeat: [1.6, 1.3] }) }
];
const FRAMES = [
  { id: 'gold', name: '古金', css: '#c9a24a' }, { id: 'rosegold', name: '玫瑰金', css: '#d99a86' }, { id: 'bronze', name: '青銅', css: '#8a6a3a' }, { id: 'silver', name: '古銀', css: '#cfd0d6' }
];
const MOODS = [
  { id: 'candle', name: '燭光', css: '#ffb870', fill: '#a04060', sun: '#ffd9b0', fog: '#1c0a12' },
  { id: 'moon', name: '月夜', css: '#8fa8ff', fill: '#4a5a9a', sun: '#a8c0ff', fog: '#0a0e22' },
  { id: 'blood', name: '血月', css: '#ff4a4a', fill: '#a01830', sun: '#ff9a8a', fog: '#2a0610' }
];

const CFG = {
  id: 'gothic', dir: 'rose', glbs: ['rosedome', 'candelabra', 'curtain'],
  env: 'candle', envIntensity: 0.9, exposure: 1.12, exposureNight: 0.2, envIntensity: 0.55, envNight: 0.85, ringCol: '#ffd9a0', puffCol: '#ffd9b0', starCol: '#ffd9a0', mirrorGlow: '#ffe2c0',
  clothCols: ['#7a1230', '#1a1014', '#c9a24a', '#5a1d4a', '#b23a56', '#2a3a2c'], foodCols: ['#b23a56', '#f1e6d6', '#c9a24a', '#7a1230'],
  fog: { day: '#3a1018', night: '#0a0610', d: 0.011, dn: 0.008 },
  light: {
    fill: 1.0, sun: 2.0, spot: 18, sunDay: '#ffb98a', sunNight: '#7c8cff', sunNightK: 0.25, fillNight: 0.75, nbDay: 1.15, nbNight: 1.5,
    fillCfg: { sky: '#a03a58', ground: '#200c14', intensity: 1.0 }, sunCfg: { color: '#ffc9a0', intensity: 2.0 }, spotCfg: { color: '#ffcf9a', intensity: 26, angle: 0.5 },
    points: {
      candle: { pos: [-1.7, 1.9, 0.45], color: '#ffa850', intensity: 9, distance: 7.5, base: 11 },
      dome: { pos: [2.75, 1.7, 0.05], color: '#ff6a8a', intensity: 5, distance: 5.5, base: 7 },
      desk: { pos: [-3.0, 1.45, -0.6], color: '#ffc98a', intensity: 3, distance: 5, base: 4 },
      vanity: { pos: [-3.0, 1.5, 2.4], color: '#ffd9b0', intensity: 3, distance: 4.5, base: 3.6 },
      cab: { pos: [3.1, 2.0, -2.3], color: '#ffe0a0', intensity: 2.5, distance: 3.5, base: 3 }
    },
    prio: ['candle', 'dome', 'cab', 'vanity', 'desk']
  },
  decor: { wall: WALLS, floor: FLOORS, frame: FRAMES, extra: MOODS },
  decorMats: { wall: ['plaster_wine'], frame: ['gold_antique'], floor: ['marble_floor'] },
  screen: {
    name: '薔薇夜宴', bg: ['#3a0f1e', '#7a1a34', '#1a0810'], glow: '255,190,150', acc: ['#ffcf9a', '#ff8aa8', '#e6c46a', '#c9a7ff', '#9be7c8'], ink: '#ffe2c0', panel: 'rgba(30,8,16,.8)', bar: 'rgba(30,8,16,.6)',
    deskTag: '熱門話題 · 薔薇夜宴', posts: ['今晚的燭光特別溫柔', '誰在花園裡留下了一朵黑玫瑰？', '舞會的邀請函寄到了嗎', '留聲機又在放那首華爾茲'],
    tvTitle: '午夜歌劇  ·  薔薇夜宴', tvBg: ['#3a0f1e', '#1c0610', '#0a0206'], tvScene(g, w, h, t) {
      for (let i = 0; i < 3; i++) { const x = 120 + i * 200 + Math.sin(t * 0.8 + i) * 6; const gr = g.createRadialGradient(x, 120, 4, x, 140, 150); gr.addColorStop(0, 'rgba(255,200,130,.55)'); gr.addColorStop(1, 'rgba(255,200,130,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = '#f1e6d6'; g.fillRect(x - 5, 150, 10, 90); g.fillStyle = `rgba(255,${190 + Math.sin(t * 9 + i) * 30},90,.95)`; g.beginPath(); g.ellipse(x, 140 + Math.sin(t * 7 + i) * 1.5, 7, 15, 0, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,.05)'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1); },
    phoneBg: ['#7a1a34', '#3a0f1e', '#12060c'], phoneGlow: '255,170,140', phoneRows: [['TA', '今晚的月亮很紅，你呢？'], ['群聊', '[圖片] 燭台全部點亮了'], ['信箱', '收到一封燙金的邀請函']],
    consoleBg: '#12060c', dialName: '夜宴電台', dialBg: ['#e8d3a8', '#b8975a'], easelBg: ['#2a0f1e', '#7a1a34', '#1a0a14', '#0a0206'], easelTitle: 'Rose Nocturne · no.7',
    easelArt(g, w, h, t) { const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#1a0810'); bg.addColorStop(0.6, '#5a1226'); bg.addColorStop(1, '#12060c'); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = '#f3dcb0'; g.beginPath(); g.arc(w * 0.7, h * 0.26, 46, 0, 7); g.fill(); g.fillStyle = '#6a1230'; for (let i = 0; i < 7; i++) { const x = 70 + i * 52, y = h * 0.65 + Math.sin(i * 2) * 20; g.beginPath(); g.arc(x, y, 26 + (i % 3) * 6, 0, 7); g.fill(); g.fillStyle = i % 2 ? '#8a1a3a' : '#5a0f24'; } g.fillStyle = 'rgba(255,255,255,.35)'; g.font = 'italic 14px serif'; g.fillText('Rose Nocturne · no.7', 24, h - 20); }
  },
  mats(W3D, T) {
    const gold = (c) => () => W3D.mat.gold({ color: c });
    return {
      plaster_wine: { color: '#6a1632', repeat: [2.4, 1.7], normal: 0.55, roughness: 0.86 },
      darkWood_ebony: { color: '#3a2118', repeat: 1.2 }, walnut_dark: { color: '#6a3a24', repeat: 1.4 },
      velvet_wine: { color: '#7a1230', repeat: 5 }, velvet_rose: { color: '#b23a56', repeat: 5 }, velvet_black: { color: '#241418', repeat: 5 },
      gold_antique: gold('#d6ad52'), pearl_ivory: { color: '#f3e8d6' }, ceramic_bone: { color: '#ebdcc2' }, ceramic_leaf: { color: '#2f6a46' },
      marble_black: { tone: 'black', polish: 0.9, repeat: 1.2 }, marble_floor: { tone: 'black', polish: 0.9, repeat: [1.6, 1.3] }, blackStone_floor: { polish: 0.6, repeat: [4, 4] },
      lacquer_black: { color: '#0b0709' }, lacquer_wine: { color: '#7a1230' }, lacquer_gold: { color: '#d6ad52' },
      frostedGlass_smoke: { tint: '#6a4a52', roughness: 0.3, cheap: true }, felt_wine: { color: '#5a1226', repeat: 5 }, felt_rose: { color: '#b23a56', repeat: 5 },
      leather_black: { color: '#1a1014', repeat: 4 }, leather_wine: { color: '#7a1230', repeat: 4 },
      paper_aged: { color: '#e8d6b0', repeat: 3 }, wax: { color: '#f3e6cc' },
      emissive_warm: { color: '#ffd09a', intensity: 2.2 }, emissive_amber: { color: '#ffb25a', intensity: 2.4 },
      clearGlass: { tint: '#ffe8ee', cheap: true }, opticalGlass: { variant: 'clear', tint: '#ffe6ee', cheap: true }, iron: {}
    };
  },
  canon: { velvet_black: 'velvet_black', ceramic_bone: 'ceramic_bone' },
  names: { sofa: '切斯特沙發', coffee: '金腳茶几', chair: '尖拱轉椅', desk: '雕花書桌', wardrobe: '哥德衣櫃', cabinet: '玻璃展示櫃', tv: '歌劇電視', kitchen: '大理石吧台', vanity: '燭光梳妝台', vstool: '絲絨圓凳', easel: '畫架', mailbox: '金鑄郵筒', toybox: '寶箱', petbed: '玻璃罩寵物窩', cstool: '水晶球底座', radio: '留聲機', crystal: '水晶球' },
  tips: { radio: '轉動曲柄，唱片慢慢轉起來。點一下開關音樂。', tv: '尖拱的邊框裡，螢幕像一扇小窗亮起。', toybox: '雕花寶箱打開，小東西一件件彈出來。', crystal: '水晶球裡浮起星塵。占卜準備中。', petbed: '玻璃罩掀開，寵物探出頭。', vanity: '鏡子旁的燈泡一顆顆亮起。' },
  heroes: [
    { id: 'rosedome', glb: 'rosedome', name: '玻璃薔薇', kind: 'floor', fp: [1.7, 1.7], home: { x: 2.75, z: 0.05, ry: 0 }, tip: '玻璃罩裡的薔薇。點一下，花瓣一層層綻放。', focus: 7.5 },
    { id: 'candelabra', glb: 'candelabra', name: '五燭台', kind: 'floor', fp: [0.7, 0.7], home: { x: -1.7, z: 0.45, ry: 0 }, tip: '點一下，點燃蠟燭。長按可以一次全熄滅。', focus: 6.5 }
  ],
  drop: ['aquarium'],
  audioHero: 'candelabra',
  async outside({ ctx, W3D, T }) {
    const g = new T.Group(); g.name = 'outside'; g.userData.noPick = true; ctx.scene.add(g);
    const sky = makeSky(T, g, { day: ['#3a0f2e', '#a8324a', '#f2905c'], night: ['#03020a', '#120a1e', '#2a0f26'], stars: 1 });
    const halo = makeHalo(T, g, { inner: '#7a2a40', outer: '#12060c', radius: 46, y: -1.2 });
    const plinth = new T.Mesh(new T.CylinderGeometry(6.9, 7.1, 0.9, 64), W3D.mat.blackStone({ polish: 0.7 })); plinth.position.y = -0.8; plinth.userData.noPick = true; g.add(plinth);
    const prim = new T.Mesh(new T.TorusGeometry(6.95, 0.05, 8, 96), W3D.mat.gold({ color: '#d6ad52' })); prim.rotation.x = Math.PI / 2; prim.position.y = -0.36; prim.userData.noPick = true; g.add(prim);
    const moon = glow(T, g, { pos: [-26, 34, -90], size: 36, color: '#ffe9c8', opacity: 0.9 }), moonDisc = new T.Mesh(new T.CircleGeometry(5.2, 40), new T.MeshBasicMaterial({ color: '#fff0d6', fog: false })); moonDisc.position.set(-26, 34, -89); moonDisc.lookAt(0, 0, 0); moonDisc.userData.noPick = true; g.add(moonDisc);
    // 哥德尖塔與山牆剪影
    const spire = new T.BufferGeometry(); { const sh = new T.Shape(); sh.moveTo(-1, 0); sh.lineTo(-1, 6); sh.lineTo(-0.6, 6.2); sh.lineTo(0, 11); sh.lineTo(0.6, 6.2); sh.lineTo(1, 6); sh.lineTo(1, 0); spire.copy(new T.ExtrudeGeometry(sh, { depth: 1.6, bevelEnabled: false })); }
    const dark = new T.MeshStandardMaterial({ color: '#0d060c', roughness: 1 });
    const towers = ring(T, g, spire, dark, 26, { r0: 34, r1: 64, y: -0.5, s0: 0.8, s1: 2.2, sy: 1.0, seed: 11 });
    const hall = ring(T, g, new T.BoxGeometry(5, 4, 3), dark, 14, { r0: 26, r1: 50, y: 1.2, s0: 0.8, s1: 2.0, seed: 5 });
    const petals = drift(T, g, { count: Math.round(70 * Math.max(0.5, W3D.Q.density)), box: [14, 9, 8], center: [-0.9, 0, -8], map: dotMap(T, 'petal'), color: '#c8324e', size: 0.2, fall: 0.5, sway: 0.9, opacity: 0.85, seed: 8 });
    const fogDay = new T.Color('#3a1018'), fogNight = new T.Color('#0a0610'), fc = new T.Color();
    return {
      fogColor: new T.Color('#3a1018'),
      update(dt, t, live, wx) { sky.update(live.night, wx.flash, t); moon.material.opacity = 0.35 + 0.6 * live.night; moonDisc.material.color.set('#fff0d6').lerp(fogDay, 1 - (0.3 + 0.7 * live.night)); fc.copy(fogDay).lerp(fogNight, live.night); this.fogColor.copy(fc); petals.update(dt, t, 0.2); petals.pts.material.opacity = 0.85 * (1 - wx.rain * 0.7); halo.set(1 - live.night * 0.55, t); },
      dispose() { petals.dispose(); ctx.scene.remove(g); }
    };
  },
  async setup(env) {
    const { W3D, T, root, byId, ACT, tw, sleep, node, L, pts, ctx, ld, say, stat, audio, rs, puff, wp } = env, PI2 = Math.PI * 2;
    const dome = byId.rosedome, cand = byId.candelabra, gram = byId.radio;
    // —— 玻璃薔薇：五圈花瓣綻放／閉合 —— //
    const layers = [0, 1, 2, 3, 4].map((i) => node(dome, 'SM_Rose_l' + i));
    let bloom = rs.bloom ? 1 : 0, bloomT = bloom, glass = node(dome, 'SM_RoseDome_glass');
    const ez = (x) => x * x * (3 - 2 * x), cl = (x) => Math.max(0, Math.min(1, x));
    function applyBloom(k) {
      layers.forEach((l, i) => { if (!l) return; const ki = ez(cl(k * 1.5 - i * 0.14)), sxy = (0.5 + i * 0.07) + ki * (0.55 + i * 0.1), sz = 1.5 - ki * 0.85; l.scale.set(sxy, sxy, sz); l.rotation.x = 0; l.rotation.z = i * 0.4 + k * (0.3 + i * 0.1); });
    }
    applyBloom(bloom);
    // 飄落的花瓣
    const petalGeo = new T.CircleGeometry(0.055, 10); petalGeo.scale(1, 1.5, 1);
    const petalMat = W3D.mat.velvet({ color: '#a8203e', repeat: 2, side: T.DoubleSide }), fall = [];
    function shed(n = 7) {
      const base = wp(dome, 0, 1.55, 0);
      for (let i = 0; i < n; i++) { const m = new T.Mesh(petalGeo, petalMat); m.position.copy(base).add(new T.Vector3((Math.random() - 0.5) * 0.3, Math.random() * 0.1, (Math.random() - 0.5) * 0.3)); m.userData.noPick = true; m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3); root.add(m); fall.push({ m, vy: 0.2 + Math.random() * 0.2, ph: Math.random() * 6, life: 0, y0: wp(dome, 0, 0.72, 0).y + 0.02 }); }
    }
    ACT.rosedome = async (f) => {
      bloom = bloom > 0.5 ? 0 : 1; rs.bloom = !!bloom; ctx.store.save();
      audio && audio.sfx('chime'); tw(f.group.scale, 1.03, 160, { ease: 'out' }).then(() => tw(f.group.scale, 1, 420, { ease: 'outBack' }));
      if (bloom) { shed(9); stat('bloom'); ctx.say('薔薇綻放了'); }
      await ctx.focusOn(f, { dist: 7 }); await sleep(500);
    };
    // —— 燭台：點燃、搖曳 —— //
    const flameTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 84, 2, 32, 76, 50); gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.25, 'rgba(255,200,90,.95)'); gr.addColorStop(0.6, 'rgba(255,110,30,.5)'); gr.addColorStop(1, 'rgba(255,80,0,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(32, 4); g.bezierCurveTo(60, 60, 58, 100, 32, 122); g.bezierCurveTo(6, 100, 4, 60, 32, 4); g.fill(); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; })();
    const flames = [];
    for (let k = 0; k < 5; k++) { const so = node(cand, 'SOCKET_flame' + k); if (!so) continue; const sp = new T.Sprite(new T.SpriteMaterial({ map: flameTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 })); sp.userData.noPick = true; sp.scale.set(0.001, 0.001, 1); so.add(sp); flames.push({ sp, on: 0, tgt: 0, ph: k * 1.7 }); }
    let lit = rs.candles !== false;
    function setCandles(on, quiet) { lit = on; rs.candles = on; ctx.store.save(); flames.forEach((f, i) => { setTimeout(() => { f.tgt = on ? 1 : 0; }, quiet ? 0 : i * 140); }); if (!quiet) { audio && audio.sfx(on ? 'chime' : 'switch'); } if (on && !quiet) stat('candle'); }
    flames.forEach((f) => { f.tgt = lit ? 1 : 0; f.on = lit ? 1 : 0; });
    ACT.candelabra = async (f) => { setCandles(!lit); ctx.say(lit ? '燭火亮了' : '燭火熄了'); await ctx.focusOn(f, { dist: 6 }); await sleep(450); };
    cand.actions = [{ id: 'all', n: '全部熄滅', fn: () => setCandles(false) }, { id: 'lit', n: '全部點亮', fn: () => setCandles(true) }];
    // —— 留聲機：唱片轉動 —— //
    const rec = node(gram, 'SM_Radio_knob2'); let spin = 0;
    // —— 窗簾：拉開／拉上 —— //
    const cu = new T.Group(); cu.name = 'f:curtain'; cu.position.set(-0.9, 3.05, -2.86); root.add(cu);
    const cm = await ld('curtain'); cu.add(cm);
    const cL = cm.getObjectByName('SM_Curtain_L'), cR = cm.getObjectByName('SM_Curtain_R');
    let drawn = rs.curtain !== false ? 0.34 : 1, drawT = drawn;
    const cf = { id: 'curtain', name: '絲絨窗簾', kind: 'fixed', fixed: true, group: cu, footprint: [0, 0], home: { x: -0.9, y: 3.05, z: -2.86, ry: 0 }, tip: '點一下，拉開或拉上窗簾。', focusDist: 8, mdl: cm,
      act: async () => { drawT = drawT < 0.6 ? 1 : 0.34; rs.curtain = drawT < 0.6; ctx.store.save(); audio && audio.sfx('whoosh'); ctx.say(drawT < 0.6 ? '窗簾拉開了' : '窗簾拉上了'); stat('curtain'); return false; } };
    env.fu.push(cf); env.byId.curtain = cf;
    const sit = (k) => { if (cL) cL.scale.x = k; if (cR) cR.scale.x = k; };
    sit(drawn);
    // 長按資訊卡的「靠近看」
    let shedT = 0, mood = null;
    const moodC = { fill: new T.Color(), sun: new T.Color() };
    return {
      update(dt, t, live, wx, aw, night) {
        bloomT += (bloom - bloomT) * (1 - Math.exp(-dt * 2.2)); if (Math.abs(bloomT - bloom) > 0.002 || !dome._b) { applyBloom(bloomT); dome._b = 1; }
        // 薔薇微微呼吸、花瓣
        if (layers[0]) layers.forEach((l, i) => { if (l) l.position.z = 0; });
        shedT += dt; if (bloom && shedT > 5.5) { shedT = 0; shed(1); }
        for (let i = fall.length - 1; i >= 0; i--) { const p = fall[i]; p.life += dt; const y = p.m.position.y; p.m.position.y = Math.max(p.y0, y - p.vy * dt); p.m.position.x += Math.sin(t * 2 + p.ph) * dt * 0.1; p.m.rotation.x += dt * 1.4; p.m.rotation.z += dt * 0.9; if (p.m.position.y <= p.y0 + 0.001) { p.vy = 0; if (p.life > 7) { root.remove(p.m); fall.splice(i, 1); } } }
        // 燭火
        let sum = 0; flames.forEach((f) => { f.on += (f.tgt - f.on) * (1 - Math.exp(-dt * 6)); const fl = 0.85 + 0.15 * Math.sin(t * 13 + f.ph) * Math.sin(t * 7.3 + f.ph * 2); f.sp.material.opacity = Math.min(1, f.on * 1.2); f.sp.scale.set(0.12 * f.on * (0.9 + fl * 0.2), 0.24 * f.on * fl, 1); f.sp.position.y = 0.06 * f.on; sum += f.on; });
        pts.candle && (pts.candle.userData.k = sum / 5);
        // 唱片
        const on = audio && audio.radioOn; spin += ((on ? 3.6 : 0) - spin) * (1 - Math.exp(-dt * 2)); if (rec) rec.rotation.z += dt * spin;
        // 窗簾
        drawn += (drawT - drawn) * (1 - Math.exp(-dt * 3.2)); sit(Math.max(0.05, drawn)); if (cL) cL.rotation.z = Math.sin(t * 0.6) * 0.004 * (1 - drawn * 0.5);
        if (mood) { L.fill.color.lerp(moodC.fill, 0.05); }
      },
      pointK(k) { return k === 'candle' ? 0.1 + 0.9 * (pts.candle.userData.k || 0) * (0.93 + 0.07 * Math.sin(performance.now() / 90)) : k === 'dome' ? 0.5 + 0.5 * bloomT : 1; },
      applyExtra(rsx, quiet, m) { if (!m) return; mood = m; moodC.fill.set(m.fill); moodC.sun.set(m.sun); if (quiet) L.fill.color.copy(moodC.fill); env.L.sun.color.set(m.sun); },
      audio(a) { a.attach('hero', cand.group, {}); },
      reveal(v) { cu.visible = v > 0.5; }
    };
  }
};

export default {
  id: 'gothic', zh: '薔薇夜宴', en: 'ROSE NOCTURNE', ambLabel: '夜宴環境音', ambSub: '低頻風聲、遠方鐘聲與燭火輕響', audioTheme: 'gothic',
  palette: { bg: '#060407', night: '#060407', ac: '255,196,150', g1: '70,14,32', g2: '14,4,10', rain: '#e6c8d0', snow: '#f4e6ea' },
  env: 'candle', exposure: 1.05,
  camera: {
    fov: 44, minDist: 6.5, maxDist: 34, homeDist: 23.2,
    home: { pos: [8.9, 14.2, 16.8], look: [0.1, 1.0, 0.5], fov: 44 },
    deco: { pos: [3.6, 19.5, 15.8], look: [0, 0.2, 4.2] },
    bounds: { min: [-4, 0, -3.6], max: [4, 2.6, 3.6] },
    intro: { from: { pos: [2.6, 2.4, 1.2], look: [1.0, 1.3, -0.3], fov: 44 }, fromShort: { pos: [5.0, 11.0, 9.8], look: [0, 0.9, 0.3], fov: 44 } }
  },
  dir: 'rose', matTable: CFG.mats, canon: CFG.canon,
  build(ctx) { return buildRoom(ctx, CFG); }
};
