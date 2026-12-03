/* WARMTH 3D SPACE · 薔薇夜宴的三個新樓層（第三輪）
   閣樓「月光閣樓」：酒紅錦緞壁紙、黑檀屋樑、魚鱗石板瓦屋頂，天窗裡看得到月亮與星星；
                     音樂盒（一起聽；蓋子掀開，薔薇在裡面轉、叮叮咚咚）、禮服人台（推一下晃到停）、月亮吊燈、舊信箱（翻閱書信）、照片牆、書櫃、窗邊臥榻
   地下室「古董收藏室」：黑檀護牆板、拱龕、黑白大理石棋盤地；落地大鐘（鐘擺一直在擺，點一下報時）、
                     古董地球儀（撥一下轉起來，慢慢停在一個城市）、三座收藏櫃（模型收藏）、古董寶箱、扭蛋機、兩盞鐵燭台吊燈
   花園「月下薔薇園」：深綠草地、開著薔薇的樹籬、石板小徑、哥德式路燈；三層石噴泉（月汐）、兩叢薔薇（點一下綻放，夜裡自己慢慢開）、
                     薔薇拱門（花瓣灑下來）；白天飄花瓣、夜裡有螢火蟲與月亮
   模型：tools/blender/space/rose/levels.py（用 ../lvgen.py）→ assets/models/space/rose/lv_*.glb、px_*.glb；擺放 levels.json */
import { PI, sleep, places, hop, squish, flare, node, emitter, backdrop, stars, spriteTex, skyMat, skyTick } from './space-lv-kit.js';
import { build, spring } from './space-lv-std.js';
import * as TX from './space-tex.js';

const F = await places('rose');

/** 魚鱗石板瓦：一排排半圓的瓦片（上亮下暗），canvas 畫一次全頁共用。 */
let SLATE = null, PF = null;
function slateMat(T) {
  if (!SLATE) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#1c1620'; g.fillRect(0, 0, 256, 256);
    const R = 32;
    for (let row = -1; row < 9; row++) for (let i = -1; i < 5; i++) {
      const x = i * 64 + (row % 2 ? 32 : 0) + 32, y = row * 32;
      const gr = g.createLinearGradient(0, y, 0, y + R * 1.6); gr.addColorStop(0, '#5a4c62'); gr.addColorStop(0.7, '#3a3042'); gr.addColorStop(1, '#2a222e');
      g.fillStyle = gr; g.beginPath(); g.moveTo(x - R, y); g.lineTo(x - R, y + R * 0.6); g.arc(x, y + R * 0.6, R, PI, 0, true); g.lineTo(x + R, y); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(10,6,12,.8)'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y + R * 0.6, R - 1, PI, 0, true); g.stroke();
      g.strokeStyle = 'rgba(200,180,220,.12)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y + R * 0.6, R - 5, PI * 0.95, PI * 0.6, true); g.stroke();
    }
    SLATE = new T.CanvasTexture(c); SLATE.colorSpace = T.SRGBColorSpace; SLATE.wrapS = SLATE.wrapT = T.RepeatWrapping; SLATE.anisotropy = 4;
  }
  const m = new T.MeshStandardMaterial({ map: SLATE, roughness: 0.55, metalness: 0.05, envMapIntensity: 1.0 }); m.name = 'slate_scale'; m.userData.w3dKeep = true; return m;
}
/** 古董地球儀的球面：羊皮紙色海洋、褐色陸地、經緯線。 */
function globeTex(T) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 256); bg.addColorStop(0, '#d8c8a0'); bg.addColorStop(0.5, '#e6d6ae'); bg.addColorStop(1, '#d4c29a'); g.fillStyle = bg; g.fillRect(0, 0, 512, 256);
  const land = [[70, 70, 46, 30], [100, 120, 30, 46], [140, 180, 24, 30], [250, 70, 60, 28], [270, 120, 36, 44], [300, 160, 18, 22], [360, 80, 70, 34], [400, 130, 30, 22], [430, 185, 36, 18], [250, 225, 120, 12]];
  g.fillStyle = '#9a6a3a';
  land.forEach(([x, y, rx, ry], i) => { g.beginPath(); for (let k = 0; k <= 24; k++) { const a = k / 24 * PI * 2, r = 1 + 0.25 * Math.sin(a * 3 + i) + 0.12 * Math.sin(a * 7 + i * 2); g.lineTo(x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r); } g.fill(); });
  g.strokeStyle = 'rgba(90,50,20,.35)'; g.lineWidth = 1;
  for (let k = 1; k < 8; k++) { g.beginPath(); g.moveTo(0, k * 32); g.lineTo(512, k * 32); g.stroke(); }
  for (let k = 0; k < 16; k++) { g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32, 256); g.stroke(); }
  g.strokeStyle = 'rgba(140,30,40,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 128); g.lineTo(512, 128); g.stroke();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}

let DM = null;
const MATS = (W3D, T) => ({
  slate_scale: () => slateMat(T),
  plaster_mauve: () => { DM = DM || TX.damask(T, W3D); DM.map.repeat.set(1.25, 1.25); DM.bump.repeat.copy(DM.map.repeat); const m = new T.MeshPhysicalMaterial({ color: '#b06878', map: DM.map, roughness: 0.72, metalness: 0, sheen: 0.45, sheenColor: new T.Color('#ffc0d0'), sheenRoughness: 0.55, bumpMap: DM.bump, bumpScale: 1.1 }); m.name = 'plaster_mauve'; return m; },
  walnut_rose: () => { PF = PF || TX.planks(T, W3D, { bands: 7, base: '#e0b494', seed: 11, jitter: 0.08, seams: 2, knots: 3, dark: 0.6 }); return new T.MeshStandardMaterial({ color: '#d8a080', map: PF.map, bumpMap: PF.bump, bumpScale: 1.6, roughness: 0.55, roughnessMap: PF.rough, metalness: 0 }); },
  walnut_dark: { color: '#8a5a40', repeat: 1.4 },
  emissive_sky: () => skyMat(T, { dayTop: '#4a2050', dayBot: '#e89080', nightTop: '#05030c', nightBot: '#26102e' }),
  emissive_win: () => skyMat(T, { dayTop: '#5a2a58', dayBot: '#f0a888', nightTop: '#08050f', nightBot: '#2e1434' }),
  emissive_moon: { color: '#eef0ff', intensity: 1.7 }, emissive_lit: { color: '#ffb25a', intensity: 1.3 },
  felt_moss: { color: '#78a86e', repeat: 6 }, felt_hedge: { color: '#4a7a52', repeat: 4 },
  concrete_gothic: { color: '#b0a4b6' }, concrete_path: { color: '#c6bec8' }, concrete_rock: { color: '#6e6470' }, concrete_deep: { color: '#463c46' },
  ceramic_rose: { color: '#c8203e' }, ceramic_ruby: { color: '#8a0c24' }, ceramic_blush: { color: '#f0a0b0' }, ceramic_paper: { color: '#f4eee0' },
  plastic_wine: { color: '#a01834' }, plastic_gold: { color: '#d6ad52' }, plastic_black: { color: '#201418' },
  water_pond: { color: '#7a9ac8' },
  ceramic_ph0: { color: '#c8203e' }, ceramic_ph1: { color: '#e8d6b0' }, ceramic_ph2: { color: '#3a2440' }, ceramic_ph3: { color: '#b89060' }, ceramic_ph4: { color: '#6a2448' }
});
const WALL = [{ id: 'wine', name: '酒紅錦緞', css: '#6a1830', set: { plaster_wine: '#520c22' } }, { id: 'night', name: '夜藍錦緞', css: '#2a2a5a', set: { plaster_wine: '#1e2250' } }, { id: 'moss', name: '墨綠錦緞', css: '#2a4a38', set: { plaster_wine: '#1a3a2a' } }, { id: 'ash', name: '灰紫', css: '#6a5a72', set: { plaster_wine: '#4a3a52' } }];
const WALL_A = [{ id: 'mauve', name: '乾燥玫瑰', css: '#b06878', set: { plaster_mauve: '#b06878' } }, { id: 'night', name: '月夜藍', css: '#5a6a9a', set: { plaster_mauve: '#5a6a9a' } }, { id: 'moss', name: '苔綠', css: '#5a8a6a', set: { plaster_mauve: '#5a8a6a' } }, { id: 'wine', name: '酒紅', css: '#7a2038', set: { plaster_mauve: '#7a2038' } }];
const FLOOR = [{ id: 'walnut', name: '胡桃木', css: '#d8a080', set: { walnut_rose: '#d8a080' } }, { id: 'ebony', name: '黑檀', css: '#5a3a30', set: { walnut_rose: '#6a4436' } }, { id: 'honey', name: '蜂蜜木', css: '#d8a870', set: { walnut_rose: '#e0b07a' } }];
const CITIES = ['巴黎', '布拉格', '維也納', '愛丁堡', '京都', '威尼斯', '里斯本', '伊斯坦堡', '聖彼得堡', '布達佩斯', '哥本哈根', '佛羅倫斯'];

/** 夜空裡的一輪月亮（柔邊圓＋光暈），夜裡才出來。 */
function moonDisc(env, at) {
  const { T, root, C } = env;
  const m = new T.Mesh(new T.PlaneGeometry(9, 9), new T.MeshBasicMaterial({ map: spriteTex(T, 'snow'), color: '#f2f0ff', transparent: true, opacity: 0, depthWrite: false, fog: false }));
  m.position.set(C[0] + at[0], C[1] + at[1], C[2] + at[2]); m.lookAt(C[0], C[1] + 2, C[2] + 20); m.renderOrder = -8; m.userData.noPick = true; m.userData.noSnap = true; m.userData.facade = true; root.add(m);
  return { update(night) { const k = Math.max(0, (night - 0.3) / 0.7); m.material.opacity = k * 0.95; m.visible = k > 0.01; } };
}

const L = build({
  room: 'rose', F, mats: MATS,
  N: {
    attic: { photos: '回憶照片牆', trunk: '舊信箱', trunkTip: '箱蓋打開，一綑用緞帶綁好的舊信浮起來。翻閱書信。', seat: '窗邊臥榻', seatSay: '窩在窗邊，看月亮慢慢移過天窗', side: '大理石小几', lamp: '月亮吊燈', door: '閣樓的門', cover: '#7a1230', letter: { paper: '#ecdcb8', band: '#b23a56' } },
    cellar: { vit: ['收藏櫃・海與光', '收藏櫃・節慶', '收藏櫃・信與薔薇'], chest: '古董寶箱', gacha: '黑金扭蛋機', clamp: '鐵燭台吊燈', stairs: '石階', capsules: [['#a01834', '#ebdcc2'], ['#d6ad52', '#ebdcc2'], ['#201418', '#ebdcc2']] },
    garden: { house: '薔薇宅邸', clock: '鐵鑄柱鐘', bench: '鐵花長椅', pethouse: '石砌寵物屋', hatch: '地窖口' }
  },
  attic: {
    cfg: {
      name: '月光閣樓', ringCol: '#ffd9e0', mixHost: 'side',
      light: {
        fill: { sky: '#ffe0e8', ground: '#5a3a3a', d: 1.05, n: 0.46 },
        sun: { pos: [3, 14, 5], target: [0, 0, 0], color: '#ffe0d0', colorN: '#8a90ff', d: 2.4, n: 0.5, area: 5.6 },
        spot: { pos: [0.4, 12, -1.5], target: [0, 0, 0], color: '#e0e6ff', d: 3.6, n: 1.4, angle: 0.5 },
        pts: [{ pos: [0, 1.75, 0.1], color: '#e4e8ff', d: 1.8, n: 4.4, dist: 6.5 }, { pos: [2.1, 1.0, 0.75], color: '#ffc890', d: 1.6, n: 3.6, dist: 4.5 },
          { pos: [-0.35, 1.5, -1.5], color: '#ffd0a0', d: 1.4, n: 3.0, dist: 4.2 }, { pos: [-2.5, 1.3, 1.05], color: '#ffb080', d: 1.2, n: 3.0, dist: 3.8 }, { pos: [-1.45, 1.4, 1.6], color: '#ffc0c8', d: 1.0, n: 2.4, dist: 3.6 }],
        env: [0.9, 0.5], exp: [1.34, 1.2], fog: { day: '#3a2030', night: '#0a0610', d: 0.006, n: 0.01 }, bg: ['#4a2a40', '#06040a']
      },
      decor: { wall: WALL_A, floor: FLOOR }
    },
    extra: [
      F('attic', 'musicbox', { name: '音樂盒', app: { href: 'Music.dc.html', label: '一起聽' }, tip: '蓋子掀開，薔薇在裡面轉，叮叮咚咚。一起聽音樂。', focus: 4.6,
        act: async (c, f, env) => { env.ex.playBox && env.ex.playBox(true); f.rest = () => env.ex.playBox && env.ex.playBox(false); await c.focusOn(f, { dist: 4.6 }); await sleep(1400); } }),
      F('attic', 'dress', { name: '禮服人台', tip: '推一下，裙擺晃一晃、慢慢停下來。',
        act: async (c, f, env) => { env.ex.sway && env.ex.sway(); env.audio && env.audio.sfx('whoosh'); c.say('這件是舞會那天穿的', 1800); return false; } })
    ],
    async setup(env, ex) {
      const { T, W3D, root, C, byId } = env;
      const bd = backdrop(env, { day: ['#3a1a3a', '#a04a5a', '#e08a78'], night: ['#03020a', '#140a1e', '#0a0610'], glow: '#ffb0a0', glowK: 0.12 });
      const st = stars(env, { n: 240, r: 80, color: '#fff4f0' }), mo = moonDisc(env, [-14, 30, -60]);
      const dz = W3D.fx.dust(50, [7, 2.4, 5.6], { color: '#ffe0d8', size: 0.03, opacity: 0.45 }); dz.position.set(C[0], C[1] + 1.4, C[2]); dz.userData.noPick = true; dz.userData.noSnap = true; root.add(dz);
      const mb = byId.musicbox, lid = node(mb, 'musicbox_lid'), rose = node(mb, 'musicbox_spin');
      const dr = node(byId.dress, 'dress_sway'), dz1 = spring(dr, { axis: 'z', k: 9, c: 0.9, max: 0.16 }), dx1 = spring(dr, { axis: 'x', k: 8, c: 0.8, max: 0.14 });
      let play = false, note = 0;
      return {
        playBox(on) {
          play = on; if (lid) env.tw(lid.rotation, { x: on ? -1.85 : 0 }, on ? 750 : 600, { ease: on ? 'outBack' : 'inOut' });
          if (on) { env.audio && env.audio.sfx('musicbox'); note = 2.3; flare(env, 3, 2.4, 300, 2200); }
        },
        sway() { dz1.kick(dz1.a > 0 ? -0.9 : 0.9); dx1.kick(0.5); },
        update(dt, t, live, wx, aw, night) {
          bd.update(night); st.update(night, t); mo.update(night); skyTick(night, t); dz1.update(dt); dx1.update(dt);
          if (rose && (play || note > 0)) { rose.rotation.y += dt * 2.2; }
          if (note > 0) note -= dt;
        }
      };
    }
  },
  cellar: {
    cfg: {
      name: '古董收藏室', ringCol: '#ffd9a0',
      light: {
        fill: { sky: '#ffd8c0', ground: '#3a1a18', d: 0.9, n: 0.55 },
        sun: { pos: [2.5, 12, 6], target: [0, 0, 0], color: '#ffe8d0', colorN: '#ffd0a0', d: 1.8, n: 1.0, area: 5.4 },
        spot: { pos: [-0.5, 10, 3], target: [0, 0, 0], color: '#ffe0c0', d: 2.3, n: 1.4, angle: 0.55 },
        pts: [{ pos: [-0.4, 1.9, -0.4], color: '#ffc080', d: 4.2, n: 4.8, dist: 7 }, { pos: [0, 1.3, -1.95], color: '#ffd090', d: 2.2, n: 2.8, dist: 4.6 },
          { pos: [1.8, 1.9, -0.4], color: '#ffc080', d: 2.6, n: 3.2, dist: 5 }, { pos: [2.75, 1.5, -0.95], color: '#ffc890', d: 1.5, n: 2.2, dist: 3.8 }, { pos: [-0.55, 0.95, 0.75], color: '#ffd77a', d: 1.0, n: 1.4, dist: 3 }],
        env: [0.85, 0.6], exp: [1.32, 1.2], fog: { day: '#24141a', night: '#100a0c', d: 0.008, n: 0.01 }, bg: ['#24141a', '#100a0c']
      },
      decor: {
        wall: WALL,
        floor: [{ id: 'checker', name: '黑白棋盤', css: '#d8ccb4', set: { marble_cream: '#d8ccb4' } }, { id: 'rose', name: '玫瑰棋盤', css: '#c89098', set: { marble_cream: '#d0a0a8' } }, { id: 'gold', name: '金黃棋盤', css: '#d8b878', set: { marble_cream: '#dcc080' } }]
      }
    },
    extra: [
      F('cellar', 'gclock', { name: '落地大鐘', tip: '點一下，大鐘報時；鐘擺一直在玻璃門後面擺。',
        act: async (c, f, env) => { env.ex.chime && env.ex.chime(); const d = new Date(); c.say('現在是 ' + d.getHours() + ' 點 ' + String(d.getMinutes()).padStart(2, '0') + ' 分', 2600); return false; } }),
      F('cellar', 'globe', { name: '古董地球儀', tip: '撥一下，地球儀轉起來，停在哪裡，就去那裡旅行。',
        act: async (c, f, env) => { env.ex.spinGlobe && env.ex.spinGlobe(); env.audio && env.audio.sfx('whoosh'); return false; } })
    ],
    async setup(env, ex) {
      const { T, W3D, root, C, byId, ctx } = env;
      const bd = backdrop(env, { day: ['#3a2026', '#24141a', '#100a0c'], night: ['#2a161c', '#1a0e12', '#0a0608'], glow: '#ffa060', glowK: 0.16 });
      const dz = W3D.fx.dust(60, [7, 2.6, 5.6], { color: '#ffe0c0', size: 0.03, opacity: 0.5 }); dz.position.set(C[0], C[1] + 1.4, C[2]); dz.userData.noPick = true; dz.userData.noSnap = true; root.add(dz);
      const pend = node(byId.gclock, 'gclock_pend'); let pa = 0.12, pv = 0;
      // 地球儀：球是這裡做的（有經緯線的羊皮紙貼圖），斜 23 度，繞自己的軸轉
      let ball = null, w = 0, stopSaid = true;
      if (byId.globe) {
        const tilt = new T.Group(); tilt.position.set(0, 0.95, 0); tilt.rotation.z = 0.4; byId.globe.group.add(tilt);
        ball = new T.Mesh(new T.SphereGeometry(0.32, 40, 24), new T.MeshStandardMaterial({ map: globeTex(T), roughness: 0.45, metalness: 0 })); ball.castShadow = true; tilt.add(ball);
      }
      return {
        chime() { env.audio && env.audio.sfx('bell'); pv += 0.25; flare(env, 0, 2.2, 300, 1800); },
        spinGlobe() { w = Math.min(14, w + 9); stopSaid = false; ctx.poke && ctx.poke(6000); },
        update(dt, t, lv, wx, aw, night, calm) {
          bd.update(night);
          if (pend) {   // 鐘擺：重力擺＋擒縱輪每次經過中間補一點能量，維持固定擺幅
            const acc = -9.4 * Math.sin(pa) - 0.35 * pv; const was = pa; pv += acc * dt; pa += pv * dt;
            if (!calm && Math.sign(was) !== Math.sign(pa)) { const sg = Math.sign(pv) || 1, v = Math.abs(pv); pv = sg * (v + (0.37 - v) * 0.5); }
            pend.rotation.z = pa;
          }
          if (ball && w > 0.01) { ball.rotation.y += w * dt; w *= Math.exp(-dt * 0.55); if (w < 0.25 && !stopSaid) { stopSaid = true; ctx.say && ctx.say('停在：' + CITIES[Math.floor(Math.random() * CITIES.length)], 2400); env.audio && env.audio.sfx('chime'); } }
        }
      };
    }
  },
  garden: {
    cfg: {
      name: '月下薔薇園', ringCol: '#ffffff', mixHost: 'bench',
      light: {
        fill: { sky: '#ffe4ec', ground: '#4a5a4a', d: 1.35, n: 0.62 },
        sun: { pos: [4, 14, 6], target: [0, 0, 0], color: '#ffe2d0', colorN: '#9aa8ff', d: 3.0, n: 0.95, area: 6.2 },
        spot: { pos: [1, 12, 3], target: [0, 0, 0], color: '#dfe6ff', d: 2.2, n: 1.1, angle: 0.62 },
        pts: [{ pos: [2.55, 1.0, 0.45], color: '#cfe0ff', d: 0.3, n: 2.8, dist: 3.8 }, { pos: [-1.05, 1.35, -1.55], color: '#ffb060', d: 0.5, n: 4.0, dist: 5 },
          { pos: [-2.0, 2.2, -2.9], color: '#ffc080', d: 0.6, n: 3.6, dist: 5 }, { pos: [0.95, 1.35, -0.25], color: '#ffb060', d: 0.4, n: 3.6, dist: 4.6 }, { pos: [1.35, 1.6, 1.95], color: '#ffc0d0', d: 0.3, n: 2.6, dist: 3.8 }],
        env: [1.05, 0.55], exp: [1.3, 1.24], fog: { day: '#c8a0b0', night: '#0a0812', d: 0.008, n: 0.012 }, bg: ['#d8a0a8', '#06040a']
      },
      decor: {
        floor: [{ id: 'moss', name: '青苔', css: '#3e6040', set: { felt_moss: '#78a86e' } }, { id: 'night', name: '夜色草地', css: '#2a3a40', set: { felt_moss: '#2e4448' } }, { id: 'meadow', name: '亮綠草地', css: '#5a8a50', set: { felt_moss: '#5e8a54' } }],
        wall: [{ id: 'hedge', name: '深綠樹籬', css: '#2c4c32', set: { felt_hedge: '#4a7a52' } }, { id: 'yew', name: '紫杉', css: '#3a5a2a', set: { felt_hedge: '#3a5a2a' } }, { id: 'night', name: '夜藍樹籬', css: '#24344a', set: { felt_hedge: '#24344a' } }]
      }
    },
    extra: [
      F('garden', 'fountain', { name: '三層石噴泉', app: { href: 'Cycle.dc.html', label: '月汐' }, tip: '水花濺起來，水面亮起月光。打開月汐。', focus: 5.5,
        act: async (c, f, env) => { env.ex.splash && env.ex.splash(); flare(env, 0, 3.4, 300, 2000); env.audio && env.audio.sfx('feed'); await c.focusOn(f, { dist: 5.5 }); await sleep(700); } }),
      ...[0, 1].map((i) => F('garden', 'rosebush' + i, { name: '薔薇叢', tip: '點一下，花苞一朵朵綻放，花瓣飄下來；夜裡它們也會自己慢慢開。',
        act: async (c, f, env) => { env.ex.bloom && env.ex.bloom(i); env.audio && env.audio.sfx('chime'); env.ctx.stat && env.ctx.stat('bloom'); return false; } })),
      F('garden', 'arbor', { name: '薔薇拱門', tip: '點一下，拱門上的花瓣灑下來。',
        act: async (c, f, env) => { env.ex.petals && env.ex.petals(); env.audio && env.audio.sfx('whoosh'); return false; } })
    ],
    async setup(env, ex) {
      const { T, W3D, root, C, byId } = env;
      byId.house && (byId.house.group.userData.facade = true);
      const bd = backdrop(env, { day: ['#4a2048', '#c06070', '#f0a888'], night: ['#02020a', '#120a1e', '#0a0612'], glow: '#ffc0b0', glowK: 0.14 });
      const st = stars(env, { n: 260, r: 80, color: '#fff4f0' }), mo = moonDisc(env, [16, 28, -58]);
      const drift = emitter(env, root, [C[0], C[1] + 3.2, C[2]], { tex: 'petal', color: '#e04060', n: W3D.Q.tier === 'low' ? 10 : 18, size: 0.09, rate: 0.7, h: 3.2, spread: 7.5, fall: true, speed: [0.2, 0.35], wob: 0.3, opacity: 0.85 });
      const flies = emitter(env, root, [C[0], C[1] + 0.25, C[2]], { tex: 'spark', color: '#ffd890', n: W3D.Q.tier === 'low' ? 10 : 22, size: 0.07, rate: 0, h: 1.6, spread: 7, speed: [0.08, 0.16], wob: 0.4, blend: 'add', opacity: 0.9 });
      const bushes = [0, 1].map((i) => { const f = byId['rosebush' + i], p = node(f, 'bush_petals' + i); if (!f || !p) return null; p.scale.setScalar(0.62); return { f, p, k: 0.62, hold: 0, fall: emitter(env, f.group, [0, 1.0, 0], { tex: 'petal', color: '#d02848', n: 24, size: 0.08, rate: 0, h: 1.0, spread: 1.0, fall: true, speed: [0.3, 0.6], wob: 0.12 }) }; });
      const ar = byId.arbor, arFall = ar ? emitter(env, ar.group, [0, 2.0, 0.09], { tex: 'petal', color: '#e04a68', n: 30, size: 0.08, rate: 0, h: 2.0, spread: 1.2, fall: true, speed: [0.3, 0.6], wob: 0.15 }) : null;
      const fo = byId.fountain, spray = fo ? emitter(env, fo.group, [0, 1.45, 0], { tex: 'snow', color: '#dce8ff', n: 30, size: 0.05, rate: 1.5, h: 0.5, spread: 0.12, speed: [0.5, 0.9], wob: 0.02, opacity: 0.75 }) : null;
      const wtr = node(fo, 'fountain_water'); let glow = 0, flyAcc = 0;
      return {
        splash() { spray && spray.burst(26); glow = 1; if (wtr) env.tw(wtr.scale, [1.04, 1, 1.04], 260, { ease: 'out' }).then(() => env.tw(wtr.scale, [1, 1, 1], 900, { ease: 'inOut' })); },
        bloom(i) { const b = bushes[i]; if (!b) return; b.hold = 14; env.tw(b.p.scale, 1, 900, { ease: 'outBack' }).then(() => { b.k = 1; }); b.fall.burst(16); flare(env, i ? 3 : 1, 2.2, 300, 1200); },
        petals() { arFall && arFall.burst(26); flare(env, 4, 2.6, 300, 1400); },
        update(dt, t, live, wx, aw, night, calm) {
          bd.update(night); st.update(night, t); mo.update(night);
          const wet = wx && (wx.rain > 0.3 || wx.snow > 0.3);
          drift.update(dt, t, calm || wet || night > 0.6); spray && spray.update(dt, t, calm);
          flyAcc += dt; if (!calm && night > 0.55 && !wet && flyAcc > 0.6) { flyAcc = 0; flies.burst(1); } flies.update(dt, t, true);
          arFall && arFall.update(dt, t, calm);
          bushes.forEach((b) => {   // 點過的花開著一陣子再慢慢收；夜裡自己慢慢開
            if (!b) return; b.fall.update(dt, t, calm); if (b.hold > 0) { b.hold -= dt; return; }
            const target = 0.62 + 0.38 * Math.max(0, Math.min(1, (night - 0.4) / 0.5)); b.k += (target - b.k) * Math.min(1, dt * 0.25); if (Math.abs(b.p.scale.x - b.k) > 0.002) b.p.scale.setScalar(b.k);
          });
          glow *= Math.exp(-dt * 0.6); const p = env.rigPos.pts[0]; if (p && !p._tw) p.k = 1 + glow * 1.4;
        }
      };
    }
  }
});

export default L;
