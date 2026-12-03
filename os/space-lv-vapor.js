/* WARMTH 3D SPACE · 蒸汽夢境的三個新樓層（第三輪）
   閣樓「玻璃穹頂閣樓」：薰衣草牆、珠光地板、整片虹彩玻璃拱頂（鉻色拱肋）；
                     希臘石膏像（戴墨鏡；點一下在台座上轉一圈＝旋轉藝術雕塑）、電漿球（摸一下閃電、整層燈光換一組顏色＝切換空間色彩）、盆栽棕櫚、霓虹環吊燈
   地下室「懸浮雕塑收藏室」：靛藍牆＋霓虹燈帶、珠光棋盤地；三顆繞著台座飄的鉻球（點一下轉快）、街機（小遊戲中心，螢幕會閃 PRESS START）、
                     三座收藏櫃、扭蛋機、兩盞霓虹環燈
   花園「霓虹雲上花園」：霓虹格線地面（夜裡發光）、雲朵柵欄、棕櫚、泳池（月汐，游泳圈會漂）、霓虹燈牌（點一下整個花園的霓虹換顏色）；
                     天上一顆有條紋的夕陽，泡泡慢慢往上飄
   模型：tools/blender/space/vapor/levels.py（用 ../lvgen.py）→ assets/models/space/vapor/lv_*.glb、px_*.glb；擺放 levels.json */
import { PI, sleep, places, flare, node, emitter, backdrop, stars, skyMat, skyTick, spriteTex } from './space-lv-kit.js';
import { build, spring } from './space-lv-std.js';

const F = await places('vapor');

/** 霓虹格線地面：靛紫底＋粉紅／青色格線（線也畫進發光貼圖，夜裡亮起來）。一格貼圖＝2×2 格。 */
let GRID = null;
function gridMat(T) {
  if (!GRID) {
    const mk = (glow) => {
      const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
      if (glow) { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); } else { const gr = g.createLinearGradient(0, 0, 256, 256); gr.addColorStop(0, '#3a2478'); gr.addColorStop(1, '#2a1a62'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
      for (let k = 0; k <= 2; k++) {
        const p = k * 128; g.fillStyle = glow ? '#ff6ad5' : '#ff8ae0'; g.fillRect(p - 3, 0, 6, 256); g.fillStyle = glow ? '#6af0ff' : '#8af4ff'; g.fillRect(0, p - 3, 256, 6);
      }
      if (!glow) { g.fillStyle = 'rgba(255,255,255,.06)'; for (let i = 0; i < 40; i++) g.fillRect((i * 97) % 256, (i * 57) % 256, 2, 2); }
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t;
    };
    GRID = { map: mk(false), glow: mk(true) };
  }
  const m = new T.MeshStandardMaterial({ map: GRID.map, emissive: new T.Color('#ffffff'), emissiveMap: GRID.glow, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.1 });
  m.name = 'grid_neon'; m.userData.w3dKeep = true; return m;
}
/** 街機螢幕：夕陽＋格線＋閃爍的 PRESS START（每 0.5 秒重畫一次）。 */
function arcadeScreen(T) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 200; const g = c.getContext('2d'), tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
  let blink = 0, mode = 0;
  const draw = () => {
    const bg = g.createLinearGradient(0, 0, 0, 200); bg.addColorStop(0, '#1a0840'); bg.addColorStop(0.55, '#7a2a9a'); bg.addColorStop(0.56, '#200a40'); bg.addColorStop(1, '#100428'); g.fillStyle = bg; g.fillRect(0, 0, 256, 200);
    const sg = g.createLinearGradient(0, 40, 0, 110); sg.addColorStop(0, '#ffe46a'); sg.addColorStop(1, '#ff4fa0'); g.fillStyle = sg; g.beginPath(); g.arc(128, 110, 46, PI, 0); g.fill();
    g.fillStyle = '#7a2a9a'; for (let k = 0; k < 4; k++) g.fillRect(70, 88 + k * 6, 116, 2 + k * 0.6);
    g.strokeStyle = '#ff6ad5'; g.lineWidth = 1.5; for (let k = 0; k < 7; k++) { const y = 112 + k * k * 2.4; g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); } for (let k = -6; k <= 6; k++) { g.beginPath(); g.moveTo(128 + k * 10, 112); g.lineTo(128 + k * 60, 200); g.stroke(); }
    g.font = 'bold 22px monospace'; g.textAlign = 'center'; g.fillStyle = mode ? '#8af0ff' : (blink ? '#ffffff' : 'rgba(255,255,255,0)'); g.fillText(mode ? 'READY!' : 'PRESS START', 128, 160);
    tex.needsUpdate = true;
  };
  draw();
  const m = new T.MeshBasicMaterial({ map: tex, toneMapped: false }); m.name = 'emissive_screen'; m.userData.w3dKeep = true;
  m.userData.tick = (dt) => { m.userData.acc = (m.userData.acc || 0) + dt; if (m.userData.acc > 0.5) { m.userData.acc = 0; blink ^= 1; if (mode) mode--; draw(); } };
  m.userData.ready = () => { mode = 4; draw(); };
  arcadeScreen.last = m; return m;
}
/** 天上的條紋夕陽（白天）。 */
function vaporSun(env) {
  const { T, root, C } = env;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 20, 0, 236); gr.addColorStop(0, '#fff07a'); gr.addColorStop(0.5, '#ffa060'); gr.addColorStop(1, '#ff3c9c'); g.fillStyle = gr; g.beginPath(); g.arc(128, 128, 108, 0, PI * 2); g.fill();
  g.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 7; k++) { const y = 140 + k * 14 + k * k * 0.6; g.fillRect(0, y, 256, 2 + k * 1.3); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  const m = new T.Mesh(new T.PlaneGeometry(26, 26), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  m.position.set(C[0] + 6, C[1] + 9, C[2] - 70); m.lookAt(C[0], C[1] + 4, C[2] + 20); m.renderOrder = -8; m.userData.noPick = true; m.userData.noSnap = true; m.userData.facade = true; root.add(m);
  return { update(night) { const k = 1 - Math.min(1, Math.max(0, (night - 0.25) / 0.5)); m.material.opacity = k; m.visible = k > 0.01; } };
}

/* 一層的燈光換色（電漿球、霓虹燈牌）：幾組粉彩配色輪流 */
const HUES = [['#ffb8e0', '#a8f0ff', '#ffd0f0', '#ff8ad8', '#a8e8ff'], ['#a8f0ff', '#c8b0ff', '#8af0e0', '#a0c8ff', '#ffb8e0'], ['#ffe08a', '#ff9ab8', '#ffc8a0', '#ff8ad8', '#ffe0b0'], ['#c8b0ff', '#ff8ad8', '#e0c8ff', '#b090ff', '#8af0ff']];
const NEON = [['#ff6ad5', '#8af0ff'], ['#8af0ff', '#c8a0ff'], ['#ffe46a', '#ff4fa0'], ['#7aff9a', '#ff6ad5']];
const SAY = ['Ａ Ｅ Ｓ Ｔ Ｈ Ｅ Ｔ Ｉ Ｃ', 'ｓｕｎｓｅｔ ｄｒｅａｍ', '夢裡的光，是粉紅色的', 'ｍａｃｉｎｔｏｓｈ ｐｌｕｓ', '在雲上，慢慢轉'];

const MATS = (W3D, T) => ({
  plaster_lav: { color: '#cbb8f6' }, lacquer_house: { color: '#ffc4d6' }, ceramic_bust: { color: '#f6f2ee' }, ceramic_palm: { color: '#3ac8a0' }, ceramic_trunk: { color: '#c89a7a' }, ceramic_cloud: { color: '#fff2fb' }, ceramic_paper: { color: '#f8f4ff' },
  grid_neon: () => gridMat(T),
  acrylic_dome: () => {
    const lo = W3D.Q.tier === 'low';
    const m = lo ? new T.MeshStandardMaterial({ color: '#efe6ff', transparent: true, opacity: 0.22, roughness: 0.08, metalness: 0.2, side: T.DoubleSide, depthWrite: false })
      : new T.MeshPhysicalMaterial({ color: '#efe6ff', transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [180, 620], clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 2.2, side: T.DoubleSide, depthWrite: false });
    m.name = 'acrylic_dome'; m.userData.w3dKeep = true; return m;
  },
  water_pool: { color: '#7ae8f0' },
  emissive_screen: () => arcadeScreen(T), emissive_neon: { color: '#ff6ad5', intensity: 2.4 },
  emissive_sky: () => skyMat(T, { dayTop: '#ff9ec8', dayBot: '#c8f0ff', nightTop: '#0e0624', nightBot: '#3a1a6a' }),
  emissive_win: () => skyMat(T, { dayTop: '#ffb0d4', dayBot: '#d8f4ff', nightTop: '#120830', nightBot: '#4a2080' }),
  ceramic_ph0: { color: '#ff9ac8' }, ceramic_ph1: { color: '#8eeeda' }, ceramic_ph2: { color: '#86c2ff' }, ceramic_ph3: { color: '#ffc24a' }, ceramic_ph4: { color: '#b49cf6' }
});
const WALL = [{ id: 'lav', name: '薰衣草', css: '#cbb8f6', set: { plaster_lav: '#cbb8f6' } }, { id: 'pink', name: '粉紅', css: '#ffc4dc', set: { plaster_lav: '#ffc8de' } }, { id: 'mint', name: '薄荷', css: '#b8f0dc', set: { plaster_lav: '#bdf2de' } }, { id: 'sky', name: '天藍', css: '#b8dcff', set: { plaster_lav: '#bcdcff' } }];
const FLOOR = [{ id: 'pearl', name: '珠光', css: '#f4f0ff', set: { lacquer_pearl: '#f4f0ff' } }, { id: 'pink', name: '粉紅', css: '#ffd8ea', set: { lacquer_pearl: '#ffdcec' } }, { id: 'mint', name: '薄荷', css: '#d8fff0', set: { lacquer_pearl: '#dcfff2' } }];

/** 把某一層的點光源換成下一組顏色（補間），回傳組號。 */
function nextHue(env, st) {
  st.i = (st.i + 1) % HUES.length; const pal = HUES[st.i], T = env.T;
  env.rigPos.pts.forEach((p, i) => { if (!p || !p.color) return; const to = new T.Color(pal[i % pal.length]), from = p.color.clone(), s = { k: 0 }; env.tw(s, { k: 1 }, 900, { ease: 'inOut', onUpdate: () => p.color.copy(from).lerp(to, s.k) }); });
  env.ctx.stat && env.ctx.stat('hue'); return st.i;
}

const L = build({
  room: 'vapor', F, mats: MATS,
  N: {
    attic: { photos: '拍立得牆', trunk: '玻璃方塊箱', trunkTip: '箱蓋打開，一捲卡帶和一封信浮起來。打開信箱。', seat: '窗邊雲朵榻', seatSay: '躺在玻璃拱頂下，看雲慢慢飄', side: '珠光小几', lamp: '霓虹環吊燈', door: '閣樓的門', cover: '#ff6a8a', letter: { paper: '#f8f4ff', band: '#ff6ad5' } },
    cellar: { vit: ['收藏櫃・海與光', '收藏櫃・節慶', '收藏櫃・信與薔薇'], chest: '青色寶箱', gacha: '霓虹扭蛋機', clamp: '霓虹環燈', stairs: '珠光樓梯', capsules: [['#ff9ac8', '#f4f0ff'], ['#80f0d0', '#f4f0ff'], ['#8ac8ff', '#f4f0ff'], ['#ffc24a', '#f4f0ff']] },
    garden: { house: '雲上小屋', clock: '鉻色柱鐘', bench: '鉻框長椅', pethouse: '薄荷寵物屋', hatch: '地窖口' }
  },
  attic: {
    cfg: {
      name: '玻璃穹頂閣樓', ringCol: '#ffe0f4', mixHost: 'side',
      light: {
        fill: { sky: '#f0e0ff', ground: '#8a6ab8', d: 1.1, n: 0.5 },
        sun: { pos: [3, 14, 5], target: [0, 0, 0], color: '#fff0f8', colorN: '#a090ff', d: 2.6, n: 0.5, area: 5.6 },
        spot: { pos: [0.4, 12, -1.5], target: [0, 0, 0], color: '#ffe8f8', d: 3.4, n: 1.2, angle: 0.5 },
        pts: [{ pos: [0, 1.75, 0.1], color: '#ffb8e0', d: 1.6, n: 4.4, dist: 6.5 }, { pos: [2.1, 1.0, 0.75], color: '#a8f0ff', d: 1.4, n: 3.2, dist: 4.5 },
          { pos: [-0.35, 1.5, -1.5], color: '#ffd0f0', d: 1.2, n: 2.6, dist: 4.2 }, { pos: [-1.45, 1.2, 1.6], color: '#ff8ad8', d: 1.0, n: 2.8, dist: 3.8 }, { pos: [-2.5, 1.6, 1.05], color: '#a8e8ff', d: 0.9, n: 2.2, dist: 3.6 }],
        env: [0.95, 0.5], exp: [1.16, 1.1], fog: { day: '#f0d0e8', night: '#120a24', d: 0.006, n: 0.01 }, bg: ['#f8c8e0', '#120a24']
      },
      decor: { wall: WALL, floor: FLOOR }
    },
    extra: [
      F('attic', 'bust', { name: '希臘石膏像', tip: '點一下，石膏像在台座上慢慢轉一圈（戴著墨鏡）。',
        act: async (c, f, env) => { env.ex.spinBust && env.ex.spinBust(); env.audio && env.audio.sfx('chime'); c.say(SAY[Math.floor(Math.random() * SAY.length)], 2200); return false; } }),
      F('attic', 'plasma', { name: '電漿球', tip: '摸一下，閃電跟著指尖跳，整層的燈光換一組顏色。',
        act: async (c, f, env) => { env.ex.zap && env.ex.zap(); env.audio && env.audio.sfx('switch'); return false; } }),
      F('attic', 'palm', { name: '盆栽棕櫚', tip: '推一下，棕櫚葉晃一晃。',
        act: async (c, f, env) => { env.ex.swayPalm && env.ex.swayPalm(); env.audio && env.audio.sfx('whoosh'); return false; } })
    ],
    async setup(env, ex) {
      const { T, W3D, root, C, byId } = env;
      const bd = backdrop(env, { day: ['#ff9ec8', '#ffc8e0', '#c8f0ff'], night: ['#0a0420', '#2a1050', '#120830'], glow: '#ffe0f4', glowK: 0.14 });
      const st = stars(env, { n: 240, r: 80, color: '#ffe8ff' });
      const dz = W3D.fx.dust(50, [7, 2.4, 5.6], { color: '#ffe0f8', size: 0.03, opacity: 0.5 }); dz.position.set(C[0], C[1] + 1.4, C[2]); dz.userData.noPick = true; dz.userData.noSnap = true; root.add(dz);
      const head = node(byId.bust, 'bust_spin'), core = node(byId.plasma, 'plasma_bulb'), tree = node(byId.palm, 'tree_sway');
      // 電漿球：核心與光絲掛到球心的支點上（才會繞球心轉，不會甩出玻璃）；球心一團柔光（加法混色，摸的時候變大變亮）
      let glow = null, bulb = null;
      if (core) {
        const bb = new T.Box3(), tb = new T.Box3(); core.traverse((m) => { if (m.isMesh && m.geometry) { m.geometry.computeBoundingBox(); tb.copy(m.geometry.boundingBox); if (m !== core) tb.applyMatrix4(m.matrix); bb.union(tb); } });
        core.updateMatrix(); const c = bb.getCenter(new T.Vector3()).applyMatrix4(core.matrix);
        bulb = new T.Group(); bulb.name = 'plasma_pivot'; bulb.position.copy(c); core.parent.add(bulb); core.position.sub(c); bulb.add(core);
        glow = new T.Sprite(new T.SpriteMaterial({ map: spriteTex(T, 'snow'), color: '#ff7ad8', transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.75 }));
        glow.position.copy(c); glow.scale.setScalar(0.3); glow.userData.noPick = true; glow.userData.noSnap = true; glow.raycast = () => {}; core.parent && bulb.parent.add(glow);
      }
      const pz = spring(tree, { axis: 'z', k: 16, c: 1.2, max: 0.25 }), px = spring(tree, { axis: 'x', k: 14, c: 1.1, max: 0.2 });
      const hue = { i: 0 }; let zap = 0;
      return {
        spinBust() { if (!head || head._sp) return; head._sp = 1; env.tw(head.rotation, { y: head.rotation.y + PI * 2 }, 2000, { ease: 'inOut' }).then(() => { head._sp = 0; }); flare(env, 4, 2.6, 300, 1600); },
        zap() { zap = 1.6; nextHue(env, hue); flare(env, 3, 3.4, 150, 900); },
        swayPalm() { pz.kick(1.6); px.kick(-0.8); },
        update(dt, t, live, wx, aw, night, calm) {
          bd.update(night); st.update(night, t); skyTick(night, t); pz.update(dt); px.update(dt);
          if (bulb) {
            if (zap > 0) { zap -= dt; bulb.rotation.set(Math.sin(t * 37) * 0.6, t * 9, Math.cos(t * 29) * 0.6); const s = 1 + 0.12 * Math.sin(t * 61); bulb.scale.set(s, s, s); } else if (!calm) { bulb.rotation.y += dt * 0.6; }
            if (glow) { const k = zap > 0 ? 1.6 + 0.4 * Math.sin(t * 47) : 1 + (calm ? 0 : 0.12 * Math.sin(t * 3.1)); glow.scale.setScalar(0.3 * k); glow.material.opacity = Math.min(1, 0.55 + 0.25 * k) * (0.8 + night * 0.4); }
          }
        }
      };
    }
  },
  cellar: {
    cfg: {
      name: '懸浮雕塑收藏室', ringCol: '#e0d0ff',
      light: {
        fill: { sky: '#d8c8ff', ground: '#2a1a5a', d: 0.95, n: 0.62 },
        sun: { pos: [2.5, 12, 6], target: [0, 0, 0], color: '#f0e8ff', colorN: '#d0c0ff', d: 1.8, n: 1.1, area: 5.4 },
        spot: { pos: [-0.5, 10, 3], target: [0, 0, 0], color: '#ffe0f8', d: 2.4, n: 1.5, angle: 0.55 },
        pts: [{ pos: [-0.4, 1.9, -0.4], color: '#8af0ff', d: 4.0, n: 4.6, dist: 7 }, { pos: [0, 1.3, -1.95], color: '#ffb8e0', d: 2.2, n: 2.8, dist: 4.6 },
          { pos: [1.8, 1.9, -0.4], color: '#ff8ad8', d: 2.6, n: 3.2, dist: 5 }, { pos: [2.75, 1.5, -0.95], color: '#c8b0ff', d: 1.6, n: 2.4, dist: 3.8 }, { pos: [-0.55, 0.95, 0.75], color: '#ffd77a', d: 1.0, n: 1.4, dist: 3 }],
        env: [0.9, 0.65], exp: [1.2, 1.12], fog: { day: '#1a1036', night: '#0c0820', d: 0.008, n: 0.01 }, bg: ['#1a1036', '#0c0820']
      },
      decor: {
        wall: [{ id: 'indigo', name: '靛藍', css: '#3d2c96', set: { lacquer_wall: '#3d2c96' } }, { id: 'violet', name: '紫羅蘭', css: '#6a3ab0', set: { lacquer_wall: '#6a3ab0' } }, { id: 'teal', name: '深青', css: '#165a7a', set: { lacquer_wall: '#165a7a' } }],
        floor: [{ id: 'pearl', name: '珠光棋盤', css: '#f4f0ff', set: { lacquer_pearl: '#f4f0ff' } }, { id: 'pink', name: '粉紅棋盤', css: '#ffd0e8', set: { lacquer_pearl: '#ffd4ea' } }, { id: 'mint', name: '薄荷棋盤', css: '#c8f8e8', set: { lacquer_pearl: '#ccf8ea' } }]
      }
    },
    extra: [
      F('cellar', 'orbs', { name: '懸浮雕塑', tip: '三顆鉻球繞著台座飄。點一下，轉快一點。',
        act: async (c, f, env) => { env.ex.boost && env.ex.boost(); env.audio && env.audio.sfx('whoosh'); return false; } }),
      F('cellar', 'arcade', { name: '街機', app: { href: 'GameCreator.html', label: '小遊戲中心' }, tip: '螢幕閃 READY!，進入小遊戲中心。', focus: 4.8,
        act: async (c, f, env) => { env.ex.ready && env.ex.ready(); env.audio && env.audio.sfx('switch'); flare(env, 0, 2.6, 200, 1400); await c.focusOn(f, { dist: 4.8 }); await sleep(800); } })
    ],
    async setup(env, ex) {
      const { T, W3D, root, C, byId } = env;
      const bd = backdrop(env, { day: ['#2a1a5a', '#1a1036', '#0c0820'], night: ['#1e1244', '#140c2c', '#080616'], glow: '#ff6ad5', glowK: 0.2 });
      const dz = W3D.fx.dust(60, [7, 2.6, 5.6], { color: '#e0d0ff', size: 0.03, opacity: 0.5 }); dz.position.set(C[0], C[1] + 1.4, C[2]); dz.userData.noPick = true; dz.userData.noSnap = true; root.add(dz);
      const ob = byId.orbs, orbs = [0, 1, 2].map((i) => node(ob, 'orb' + i)).filter(Boolean);
      // 每顆球的中心（在父節點座標裡；只用幾何包圍盒，不靠還沒更新的世界矩陣）→ 繞台座軸的半徑與角度
      const home = orbs.map((o) => {
        const bb = new T.Box3(), tb = new T.Box3();
        o.traverse((m) => { if (!m.isMesh || !m.geometry) return; m.geometry.computeBoundingBox(); tb.copy(m.geometry.boundingBox); if (m !== o) tb.applyMatrix4(m.matrix); bb.union(tb); });
        o.updateMatrix(); const p = bb.getCenter(new T.Vector3()).applyMatrix4(o.matrix);
        return { r: Math.hypot(p.x, p.z), a: Math.atan2(p.z, p.x), base: o.position.clone(), p };
      });
      let spd = 0.35, ang = 0;
      const scr = arcadeScreen.last;
      return {
        boost() { spd = 3.2; },
        ready() { scr && scr.userData.ready && scr.userData.ready(); },
        update(dt, t, lv, wx, aw, night, calm) {
          bd.update(night); scr && scr.userData.tick && scr.userData.tick(dt);
          spd += (0.35 - spd) * Math.min(1, dt * 0.6); if (!calm) ang += spd * dt;
          orbs.forEach((o, i) => { const h = home[i], a = h.a + ang * (i % 2 ? -1 : 1) * (1 + i * 0.2); o.position.set(h.base.x + Math.cos(a) * h.r - h.p.x, h.base.y + (calm ? 0 : Math.sin(t * 1.3 + i * 2) * 0.05), h.base.z + Math.sin(a) * h.r - h.p.z); });
        }
      };
    }
  },
  garden: {
    cfg: {
      name: '霓虹雲上花園', ringCol: '#ffffff', mixHost: 'bench',
      light: {
        fill: { sky: '#ffe0f4', ground: '#6a4ab0', d: 1.2, n: 0.55 },
        sun: { pos: [4, 14, 6], target: [0, 0, 0], color: '#fff0e8', colorN: '#b090ff', d: 2.6, n: 0.7, area: 6.2 },
        spot: { pos: [1, 12, 3], target: [0, 0, 0], color: '#ffe8f8', d: 2.0, n: 1.0, angle: 0.62 },
        pts: [{ pos: [2.4, 0.8, 0.5], color: '#8af0ff', d: 0.4, n: 3.0, dist: 4 }, { pos: [-1.05, 1.3, -1.55], color: '#ffb8e0', d: 0.5, n: 4.0, dist: 5 },
          { pos: [-2.0, 2.2, -2.9], color: '#a8f0ff', d: 0.6, n: 3.4, dist: 5 }, { pos: [0.95, 1.3, -0.25], color: '#8af0ff', d: 0.4, n: 3.6, dist: 4.6 }, { pos: [1.35, 1.3, 1.95], color: '#ff6ad5', d: 0.4, n: 3.0, dist: 4 }],
        env: [0.95, 0.5], exp: [1.12, 1.12], fog: { day: '#ffd0e4', night: '#140a2a', d: 0.008, n: 0.012 }, bg: ['#ffc8e0', '#0e0624']
      },
      decor: {
        floor: [{ id: 'grid', name: '霓虹格線', css: '#3a2478', set: { grid_neon: '#ffffff' } }, { id: 'pink', name: '粉紅格線', css: '#ff9ac8', set: { grid_neon: '#ffb8d8' } }, { id: 'mint', name: '薄荷格線', css: '#8eeeda', set: { grid_neon: '#a8f8e0' } }],
        wall: [{ id: 'pink', name: '粉紅屋', css: '#ffc4d6', set: { lacquer_house: '#ffc4d6' } }, { id: 'mint', name: '薄荷屋', css: '#b8f0dc', set: { lacquer_house: '#b8f0dc' } }, { id: 'sky', name: '天藍屋', css: '#b8dcff', set: { lacquer_house: '#b8dcff' } }]
      }
    },
    extra: [
      F('garden', 'pool', { name: '泳池', app: { href: 'Cycle.dc.html', label: '月汐' }, tip: '水花濺起來，游泳圈漂一漂。打開月汐。', focus: 5.5,
        act: async (c, f, env) => { env.ex.splash && env.ex.splash(); flare(env, 0, 3.2, 300, 1800); env.audio && env.audio.sfx('feed'); await c.focusOn(f, { dist: 5.5 }); await sleep(700); } }),
      ...[0, 1].map((i) => F('garden', 'palm' + i, { name: '棕櫚樹', tip: '搖一下，棕櫚葉晃一晃。',
        act: async (c, f, env) => { env.ex.shake && env.ex.shake(i); env.audio && env.audio.sfx('whoosh'); return false; } })),
      F('garden', 'sign', { name: '霓虹燈牌', tip: '點一下，整個花園的霓虹換一組顏色。',
        act: async (c, f, env) => { env.ex.neon && env.ex.neon(); env.audio && env.audio.sfx('switch'); return false; } })
    ],
    async setup(env, ex) {
      const { T, W3D, root, C, byId, ctx } = env;
      byId.house && (byId.house.group.userData.facade = true);
      const bd = backdrop(env, { day: ['#ff9ec8', '#ffc8e0', '#c8f0ff'], night: ['#0a0420', '#2a1050', '#120830'], glow: '#ffe0f4', glowK: 0.16 });
      const st = stars(env, { n: 260, r: 80, color: '#ffe8ff' }), sun = vaporSun(env);
      const bub = emitter(env, root, [C[0], C[1] + 0.1, C[2]], { tex: 'bubble', color: '#ffe8ff', n: W3D.Q.tier === 'low' ? 10 : 20, size: 0.14, rate: 0.8, h: 3.4, spread: 7.5, speed: [0.15, 0.3], wob: 0.25, opacity: 0.7 });
      const palms = [0, 1].map((i) => { const tr = node(byId['palm' + i], 'tree_sway'); return tr ? { z: spring(tr, { axis: 'z', k: 9, c: 0.8, max: 0.16 }), x: spring(tr, { axis: 'x', k: 8, c: 0.7, max: 0.12 }) } : null; });
      const pool = byId.pool, ring = node(pool, 'float_ring'), wtr = node(pool, 'pool_water');
      const splash = pool ? emitter(env, pool.group, [-0.3, 0.15, -0.1], { tex: 'snow', color: '#e0faff', n: 24, size: 0.06, rate: 0, h: 0.7, spread: 0.5, speed: [0.6, 1.1], wob: 0.03 }) : null;
      const r0 = ring ? ring.position.clone() : null, rs = spring(ring, { axis: 'x', k: 10, c: 1.0, max: 0.3 });
      // 霓虹：花園裡所有用 emissive_neon／emissive_cyan 的材質一起換色
      const mats = []; root.traverse((o) => { if (o.isMesh && o.material && /emissive_(neon|cyan)/.test(o.material.name || '') && mats.indexOf(o.material) < 0) mats.push(o.material); });
      const neonSt = { i: 0 };
      return {
        splash() { splash && splash.burst(20); rs.kick(1.4); if (wtr) env.tw(wtr.scale, [1.03, 1, 1.03], 240, { ease: 'out' }).then(() => env.tw(wtr.scale, [1, 1, 1], 800, { ease: 'inOut' })); },
        shake(i) { const p = palms[i]; if (!p) return; p.z.kick(1.0); p.x.kick(-0.6); flare(env, i ? 3 : 1, 2.2, 200, 900); },
        neon() {
          neonSt.i = (neonSt.i + 1) % NEON.length; const pal = NEON[neonSt.i];
          // 發光材質：emissive＝顏色、底色＝顏色×0.12（跟 W3D.mat.emissive 一樣）
          mats.forEach((m) => { const to = new T.Color(/neon/.test(m.name) ? pal[0] : pal[1]); const a = m.emissive ? m.emissive.clone() : m.color.clone(), s = { k: 0 }, c = new T.Color(); env.tw(s, { k: 1 }, 700, { ease: 'inOut', onUpdate: () => { c.copy(a).lerp(to, s.k); if (m.emissive) { m.emissive.copy(c); m.color.copy(c).multiplyScalar(0.12); } else m.color.copy(c); } }); });
          const p = env.rigPos.pts[4]; if (p && p.color) p.color.set(pal[0]); flare(env, 4, 3, 150, 1000); ctx.stat && ctx.stat('hue');
        },
        update(dt, t, live, wx, aw, night, calm) {
          bd.update(night); st.update(night, t); sun.update(night);
          bub.update(dt, t, calm || (wx && (wx.rain > 0.3 || wx.snow > 0.3))); splash && splash.update(dt, t, calm);
          palms.forEach((p) => { if (p) { p.z.update(dt); p.x.update(dt); } }); rs.update(dt);
          if (ring && r0 && !calm) { ring.position.y = r0.y + Math.sin(t * 1.6) * 0.012; ring.rotation.y += dt * 0.15; }
        }
      };
    }
  }
});

export default L;
