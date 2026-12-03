/* WARMTH 3D SPACE · 聖誕小屋的三個新樓層（第三輪）
   閣樓「星空閣樓」：積雪的山牆屋頂、屋頂上一大扇天窗（白天是冬天的淡藍天，夜裡看得到星星在閃）；
                     望遠鏡（記憶館；長按「看星星」有流星劃過）、舊玩具箱（信箱；打開會彈出一隻小丑）、搖搖木馬（推一下自己搖到停）、星星吊燈、照片牆、書櫃、窗邊臥榻
   地下室「禮物倉庫」：直條松木板牆、編織地毯；一疊禮物（點一下被推倒、真的物理會滾會疊；長按「疊回去」）、雪橇（鈴鐺叮噹）、
                     三座收藏櫃（模型收藏）、雪橇木箱（虹幣錢包，金幣灑出來）、禮物扭蛋機、兩盞星星吊燈
   花園「雪地庭院」：一直在下小雪、白色木柵欄、掛燈的松樹（搖一下雪掉下來）、雪人（帽子會跳）、結冰的小池塘（月亮倒影＝月汐）、路燈；
                     房子正面有花圈、紅門、會冒煙的煙囪
   模型：tools/blender/space/christmas/levels.py（用 ../lvgen.py）→ assets/models/space/christmas/lv_*.glb、px_*.glb；擺放 levels.json */
import { PI, sleep, places, hop, squish, flare, node, emitter, backdrop, stars, snowfall, skyMat, skyTick } from './space-lv-kit.js';
import { build, spring, topple } from './space-lv-std.js';

const F = await places('christmas');
const MATS = (W3D, T) => ({
  emissive_sky: () => skyMat(T, { dayTop: '#7fb0e0', dayBot: '#dbe8f4', nightTop: '#070f2a', nightBot: '#1a2a56' }),
  emissive_win: () => skyMat(T, { dayTop: '#9cc4ea', dayBot: '#eef4fa', nightTop: '#0a1430', nightBot: '#24345e' }),
  emissive_lit: { color: '#ffa850', intensity: 1.15 }, emissive_star: { color: '#ffe9a8', intensity: 2.6 }, emissive_moon: { color: '#e8f0ff', intensity: 1.2 },
  lacquer_toyred: { color: '#b8242c' },
  ceramic_ph0: { color: '#e85a50' }, ceramic_ph1: { color: '#5a9a6a' }, ceramic_ph2: { color: '#f2d8b0' }, ceramic_ph3: { color: '#9ab8d8' }, ceramic_ph4: { color: '#c8a060' }
});
const STAR_FACTS = ['冬天的大三角：天狼星、南河三、參宿四。', '流星其實是比沙子還小的石頭，燒起來的那一下。', '北極星幾乎不動，所有的星星都繞著它轉。', '今晚的獵戶座腰帶，是三顆排成一直線的星。', '雪夜特別亮，因為雪把月光反射回天空。'];
const WALL = [{ id: 'pine', name: '原木', css: '#d6a06a', set: { oak_plank: '#d6a06a' } }, { id: 'white', name: '白漆木', css: '#f2ece2', set: { oak_plank: '#f4efe6' } }, { id: 'holly', name: '冬青綠', css: '#6a9a78', set: { oak_plank: '#8ab898' } }, { id: 'berry', name: '漿果紅', css: '#c86a5e', set: { oak_plank: '#e09080' } }];
const FLOOR = [{ id: 'oak', name: '橡木', css: '#c89a62', set: { oak_floor: '#c89a62', oak_pine: '#e0b27a' } }, { id: 'light', name: '淺橡木', css: '#e2c49a', set: { oak_floor: '#ecd4ae', oak_pine: '#f2dcb8' } }, { id: 'dark', name: '胡桃', css: '#8a5a3a', set: { oak_floor: '#9a6a46', oak_pine: '#b07a50' } }];

/** 小丑從玩具箱彈出來（彈簧晃），f.rest 時縮回去。 */
function jackInBox(env, f) {
  const { T, W3D } = env; if (f._jack) return;
  const g = new T.Group(); g.userData.noPick = true; g.userData.noSnap = true;
  const coil = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.22, 10, 1, true), W3D.mat.chrome ? W3D.mat.chrome() : W3D.mat.ceramic({ color: '#ccc' })); coil.position.y = 0.11; g.add(coil);
  const head = new T.Mesh(new T.SphereGeometry(0.085, 18, 12), W3D.mat.ceramic({ color: '#f6e6d0' })); head.position.y = 0.28; g.add(head);
  const hat = new T.Mesh(new T.ConeGeometry(0.07, 0.16, 14), W3D.mat.ceramic({ color: '#2a9a4a' })); hat.position.y = 0.41; g.add(hat);
  const pom = new T.Mesh(new T.SphereGeometry(0.025, 8, 6), W3D.mat.ceramic({ color: '#d02a2a' })); pom.position.y = 0.5; g.add(pom);
  const nose = new T.Mesh(new T.SphereGeometry(0.022, 8, 6), W3D.mat.ceramic({ color: '#d02a2a' })); nose.position.set(0, 0.28, 0.08); g.add(nose);
  g.position.set(0.15, 0.36, 0.02); g.scale.setScalar(0.01); f.group.add(g); f._jack = g;
  const sp = spring(g, { axis: 'z', k: 55, c: 2.2, max: 0.6 }), sx = spring(g, { axis: 'x', k: 48, c: 2.4, max: 0.5 });
  const off = env.stage.add((dt) => { sp.update(dt); sx.update(dt); });
  setTimeout(() => { env.tw(g.scale, 1, 420, { ease: 'outBack' }); sp.kick(4.5); sx.kick(-2.5); env.audio && env.audio.sfx('plop'); }, 420);
  const rest0 = f.rest;
  f.rest = () => { rest0 && rest0(); env.tw(g.scale, 0.01, 300, { ease: 'in' }).then(() => { off(); f.group.remove(g); W3D.disposeTree && W3D.disposeTree(g); f._jack = null; }); };
}

const L = build({
  room: 'christmas', F, mats: MATS,
  N: {
    attic: { photos: '回憶照片牆', trunk: '舊玩具箱', trunkTip: '箱蓋打開，彈出一隻小丑，一封舊信浮起來。打開信箱。', seat: '窗邊臥榻', seatSay: '窩在窗邊，看雪一片一片下', side: '小邊几', lamp: '星星吊燈', door: '閣樓的門', cover: '#a8202c', letter: { band: '#c8202e' } },
    cellar: { vit: ['收藏櫃・海與光', '收藏櫃・節慶', '收藏櫃・信與薔薇'], chest: '雪橇木箱', gacha: '禮物扭蛋機', clamp: '星星吊燈', stairs: '木樓梯', capsules: [['#d02a2a', '#f6f0e0'], ['#2a9a4a', '#f6f0e0'], ['#e8b85a', '#f6f0e0']] },
    garden: { house: '聖誕小屋', clock: '雪地柱鐘', bench: '木長椅', pethouse: '紅色狗屋', hatch: '地窖口' }
  },
  attic: {
    cfg: {
      name: '星空閣樓', ringCol: '#fff1d8', mixHost: 'side',
      light: {
        fill: { sky: '#d6e4ff', ground: '#6a4a30', d: 0.85, n: 0.34 },
        sun: { pos: [3, 14, 5], target: [0, 0, 0], color: '#fff3e0', colorN: '#8098ff', d: 2.0, n: 0.32, area: 5.6 },
        spot: { pos: [0.4, 12, -1.5], target: [0, 0, 0], color: '#e6f0ff', d: 3.8, n: 0.9, angle: 0.5 },
        pts: [{ pos: [0, 1.75, 0.1], color: '#ffd890', d: 1.8, n: 4.6, dist: 6.5 }, { pos: [2.1, 1.0, 0.75], color: '#ffc98a', d: 1.4, n: 3.2, dist: 4.5 },
          { pos: [-0.35, 1.5, -1.5], color: '#ffd7a0', d: 1.2, n: 2.6, dist: 4.2 }, { pos: [-2.8, 1.6, -0.2], color: '#ffe0b0', d: 0.8, n: 1.8, dist: 4 }, { pos: [0.9, 1.2, 1.6], color: '#ffd0a0', d: 0.8, n: 1.8, dist: 3.6 }],
        env: [0.78, 0.4], exp: [1.12, 1.0], fog: { day: '#9cb8d8', night: '#0a1226', d: 0.006, n: 0.01 }, bg: ['#9cc0e4', '#060b1c']
      },
      decor: { wall: WALL, floor: FLOOR }
    },
    extra: [
      F('attic', 'scope', { name: '望遠鏡', app: { href: 'Memory.html', label: '記憶館' }, tip: '鏡筒轉向天窗。打開記憶館；長按「看星星」，會有流星劃過。', focus: 5,
        act: async (c, f, env) => {
          const s = node(f, 'scope'); if (s) { const y0 = s.userData.y0 == null ? (s.userData.y0 = s.rotation.y) : s.userData.y0; env.tw(s.rotation, { y: y0 - 0.7, x: 0.2 }, 900, { ease: 'inOut' }); f.rest = () => env.tw(s.rotation, { y: y0, x: 0 }, 900, { ease: 'inOut' }); }
          env.audio && env.audio.sfx('whoosh'); await c.focusOn(f, { dist: 5 }); await sleep(450);
        },
        actions: [{ id: 'stars', n: '看星星', fn: (c, f, env) => { env.ex.shoot && env.ex.shoot(); env.audio && env.audio.sfx('chime'); c.say(STAR_FACTS[Math.floor(Math.random() * STAR_FACTS.length)], 3600); } }] }),
      F('attic', 'horse', { name: '搖搖木馬', tip: '推一下，木馬自己前後搖，慢慢停下來。',
        act: async (c, f, env) => { env.ex.rock && env.ex.rock(); env.audio && env.audio.sfx('tap'); return false; } })
    ],
    async setup(env, ex) {
      const { T, W3D, root, C, byId } = env;
      const bd = backdrop(env, { day: ['#4d82bd', '#9dbfe0', '#b9cde0'], night: ['#03081a', '#0e1838', '#070c1a'], glow: '#ffffff', glowK: 0.1 });
      const st = stars(env, { n: 240, r: 80 }), sn = snowfall(env, { n: W3D.Q.tier === 'low' ? 90 : 170, box: [16, 9, 14], at: [0, -1, 0], facade: true, size: 0.08 });
      const dz = W3D.fx.dust(50, [7, 2.4, 5.6], { color: '#ffe9d0', size: 0.03, opacity: 0.45 }); dz.position.set(C[0], C[1] + 1.4, C[2]); dz.userData.noPick = true; dz.userData.noSnap = true; root.add(dz);
      const horse = node(byId.horse, 'horse_rock'), rock = spring(horse, { axis: 'z', k: 14, c: 0.9, max: 0.42 });
      // 流星：一條細長的亮線從天窗的一角劃過去
      let shoot = null;
      const ex2 = {
        rock() { rock.kick(rock.a > 0 ? -1.6 : 1.6); },
        trunkOpen(f) { jackInBox(env, f); },
        shoot() {
          if (shoot) return; const g = new T.Mesh(new T.PlaneGeometry(1.6, 0.03), new T.MeshBasicMaterial({ color: '#fff6d8', transparent: true, opacity: 0, depthWrite: false, fog: false }));
          g.userData.noPick = true; g.position.set(C[0] - 3, C[1] + 7.5, C[2] - 6); g.rotation.z = -0.35; root.add(g); shoot = g;
          env.tw(g.material, { opacity: 1 }, 200).then(() => env.tw(g.position, { x: C[0] + 4, y: C[1] + 5.2 }, 900, { ease: 'in' })).then(() => env.tw(g.material, { opacity: 0 }, 250)).then(() => { root.remove(g); g.geometry.dispose(); g.material.dispose(); shoot = null; });
        },
        update(dt, t, live, wx, aw, night, calm) { bd.update(night); st.update(night, t); skyTick(night, t); sn.rate = wx ? Math.max(0, 1 - (wx.rain || 0) * 1.4) : 1; sn.update(dt, t, calm); rock.update(dt); }
      };
      return ex2;
    }
  },
  cellar: {
    cfg: {
      name: '禮物倉庫', ringCol: '#ffe0b0',
      light: {
        fill: { sky: '#ffe6c4', ground: '#5a3a22', d: 0.95, n: 0.55 },
        sun: { pos: [2.5, 12, 6], target: [0, 0, 0], color: '#ffeccc', colorN: '#ffd2a0', d: 1.9, n: 1.05, area: 5.4 },
        spot: { pos: [-0.5, 10, 3], target: [0, 0, 0], color: '#ffe0b0', d: 2.4, n: 1.5, angle: 0.55 },
        pts: [{ pos: [-0.4, 1.9, -0.4], color: '#ffd890', d: 4.2, n: 4.8, dist: 7 }, { pos: [0, 1.3, -1.95], color: '#ffe0a8', d: 2.2, n: 2.8, dist: 4.6 },
          { pos: [1.8, 1.9, -0.4], color: '#ffd890', d: 2.6, n: 3.2, dist: 5 }, { pos: [-2.3, 1.2, -1.9], color: '#ffb870', d: 1.4, n: 1.8, dist: 3.6 }, { pos: [-0.55, 0.95, 0.75], color: '#ffd77a', d: 1.0, n: 1.4, dist: 3 }],
        env: [0.8, 0.6], exp: [1.18, 1.08], fog: { day: '#2a1c12', night: '#140c08', d: 0.008, n: 0.01 }, bg: ['#2a1c12', '#140c08']
      },
      decor: { wall: WALL, floor: FLOOR }
    },
    extra: [
      F('cellar', 'gifts', { name: '一疊禮物', tip: '點一下，最上面的禮物被推倒、滾下來（真的物理）；長按「疊回去」。',
        act: async (c, f, env) => { env.audio && env.audio.sfx('whoosh'); await topple(env, f, ['gift_5', 'gift_4', 'gift_3', 'gift_2', 'gift_1', 'gift_0'], { dir: [0.35, 0, 1], push: 1.4, floor: [] }); c.stat && c.stat('gifts'); return false; },
        actions: [{ id: 'restack', n: '疊回去', fn: (c, f, env) => { if (f._pile) { f._pile.restack(); env.audio && env.audio.sfx('chime'); c.say('禮物疊回去了', 1400); } else c.say('禮物本來就疊得好好的', 1400); } }] }),
      F('cellar', 'sled', { name: '雪橇', tip: '點一下，雪橇往前滑一下，鈴鐺叮噹響。',
        act: async (c, f, env) => { env.ex.jingle && env.ex.jingle(f); env.audio && env.audio.sfx('chime'); return false; } })
    ],
    async setup(env, ex) {
      const { T, W3D, root, C, byId } = env;
      const bd = backdrop(env, { day: ['#6a4a32', '#4a3222', '#24180f'], night: ['#3a281a', '#2a1c12', '#140d08'], glow: '#ffb070', glowK: 0.18 });
      const dz = W3D.fx.dust(60, [7, 2.6, 5.6], { color: '#ffe0b0', size: 0.03, opacity: 0.5 }); dz.position.set(C[0], C[1] + 1.4, C[2]); dz.userData.noPick = true; dz.userData.noSnap = true; root.add(dz);
      const bells = node(byId.sled, 'sled_bells'), bs = spring(bells, { axis: 'x', k: 60, c: 1.6, max: 0.6 });
      return {
        jingle(f) { bs.kick(5); const g = f.group, z0 = g.position.z, x0 = g.position.x, a = g.rotation.y; if (f._slide) return; f._slide = 1; env.tw(g.position, { x: x0 + Math.sin(a) * 0.18, z: z0 + Math.cos(a) * 0.18 }, 380, { ease: 'out' }).then(() => env.tw(g.position, { x: x0, z: z0 }, 700, { ease: 'inOut' })).then(() => { f._slide = 0; }); },
        update(dt, t, live, wx, aw, night) { bd.update(night); bs.update(dt); }
      };
    }
  },
  garden: {
    cfg: {
      name: '雪地庭院', ringCol: '#ffffff', mixHost: 'bench',
      light: {
        fill: { sky: '#dfeaff', ground: '#c8d4e4', d: 1.0, n: 0.3 },
        sun: { pos: [4, 14, 6], target: [0, 0, 0], color: '#fff6ea', colorN: '#8aa0ff', d: 2.4, n: 0.4, area: 6.2 },
        spot: { pos: [1, 12, 3], target: [0, 0, 0], color: '#e8f0ff', d: 2.2, n: 0.8, angle: 0.62 },
        pts: [{ pos: [2.55, 0.6, 0.45], color: '#cfe0ff', d: 0.3, n: 2.2, dist: 3.4 }, { pos: [-1.05, 1.5, -1.55], color: '#ffc070', d: 0.5, n: 3.4, dist: 5 },
          { pos: [-2.0, 2.2, -2.9], color: '#ffd2a0', d: 0.6, n: 3.2, dist: 5 }, { pos: [0.95, 1.5, -0.25], color: '#ffc070', d: 0.4, n: 2.6, dist: 4.2 }, { pos: [3.45, 1.3, -1.35], color: '#ffd27a', d: 0.3, n: 2.2, dist: 3.5 }],
        env: [0.85, 0.32], exp: [1.02, 0.98], fog: { day: '#cfdcec', night: '#0a1226', d: 0.008, n: 0.012 }, bg: ['#bcd2ea', '#060b1c']
      },
      decor: {
        floor: [{ id: 'snow', name: '新雪', css: '#f2f7ff', set: { snow_cap: '#f2f7ff' } }, { id: 'moon', name: '月光藍', css: '#dce8fa', set: { snow_cap: '#dce8fa' } }, { id: 'rose', name: '晨光粉', css: '#f8e8ee', set: { snow_cap: '#fbecf0' } }],
        wall: WALL
      }
    },
    extra: [
      F('garden', 'pond', { name: '結冰的小池塘', app: { href: 'Cycle.dc.html', label: '月汐' }, tip: '冰面亮起來，月亮的倒影慢慢變圓。打開月汐。', focus: 5,
        act: async (c, f, env) => { env.ex.glowPond && env.ex.glowPond(); flare(env, 0, 3.5, 400, 2200); env.audio && env.audio.sfx('chime'); await c.focusOn(f, { dist: 5 }); await sleep(600); } }),
      F('garden', 'snowman', { name: '雪人', tip: '點一下，雪人晃一晃、帽子跳起來。',
        act: async (c, f, env) => { env.ex.poke && env.ex.poke(f); env.audio && env.audio.sfx('plop'); return false; } }),
      ...[0, 1].map((i) => F('garden', 'pine' + i, { name: '掛燈的松樹', tip: '搖一下，樹上的雪掉下來，燈閃一閃。',
        act: async (c, f, env) => { env.ex.shake && env.ex.shake(i, f); env.audio && env.audio.sfx('whoosh'); return false; } }))
    ],
    async setup(env, ex) {
      const { T, W3D, root, C, byId } = env;
      byId.house && (byId.house.group.userData.facade = true);
      const bd = backdrop(env, { day: ['#4f86c2', '#b2cbe4', '#7d93ab'], night: ['#02061a', '#0f1a3c', '#060a18'], glow: '#ffffff', glowK: 0.12 });
      const st = stars(env, { n: 260, r: 80 }), sn = snowfall(env, { n: W3D.Q.tier === 'low' ? 110 : 220, box: [11, 7, 8], at: [0, 0, 0], size: 0.075 });
      // 煙囪的煙、池塘的亮點、松樹掉下來的雪
      const hs = byId.house ? byId.house.group : root;
      const smoke = emitter(env, hs, [2.4, 5.95, -5.82], { tex: 'steam', color: '#e8eef6', n: 18, size: 0.5, rate: 1.2, h: 2.6, spread: 0.2, speed: [0.25, 0.4], wob: 0.15, opacity: 0.5 });
      const pond = byId.pond, moon = node(pond, 'pond_moon'), spark = pond ? emitter(env, pond.group, [0.15, 0.08, -0.08], { tex: 'spark', color: '#eaf2ff', n: 16, size: 0.09, rate: 0, h: 0.6, spread: 0.6, blend: 'add', speed: [0.15, 0.3] }) : null;
      const shakes = [0, 1].map((i) => { const f = byId['pine' + i]; if (!f) return null; const tr = f.group.children[0]; return { f, sp: spring(tr, { axis: 'z', k: 30, c: 2.2, max: 0.18 }), sx: spring(tr, { axis: 'x', k: 26, c: 2.0, max: 0.14 }), fall: emitter(env, f.group, [0, 1.6, 0], { tex: 'snow', n: 30, size: 0.07, rate: 0, h: 1.5, spread: 1.2, fall: true, speed: [0.6, 1.1], wob: 0.06 }) }; });
      const sm = byId.snowman, hat = node(sm, 'snowman_hat'), body = sm && sm.group.children[0];
      const hs1 = spring(hat, { axis: 'z', k: 40, c: 2.4, max: 0.5 }), bw = spring(body, { axis: 'x', k: 34, c: 2.8, max: 0.12 });
      const puff = sm ? emitter(env, sm.group, [0, 0.3, 0], { tex: 'snow', n: 20, size: 0.08, rate: 0, h: 0.8, spread: 0.7, speed: [0.3, 0.6] }) : null;
      let glow = 0;
      return {
        glowPond() { glow = 1; spark && spark.burst(14); if (moon) env.tw(moon.scale, [1.35, 1, 1.35], 500, { ease: 'outBack' }).then(() => env.tw(moon.scale, [1, 1, 1], 1600, { ease: 'inOut' })); },
        poke(f) { hs1.kick(3.2); bw.kick(1.4); puff && puff.burst(12); if (hat && !hat._up) { hat._up = 1; const y0 = hat.position.y; env.tw(hat.position, { y: y0 + 0.16 }, 200, { ease: 'out' }).then(() => env.tw(hat.position, { y: y0 }, 420, { ease: 'outBack' })).then(() => { hat._up = 0; }); } },
        shake(i) { const s = shakes[i]; if (!s) return; s.sp.kick(1.6); s.sx.kick(-1.0); s.fall.burst(24); flare(env, 4, 2.4, 200, 900); },
        update(dt, t, live, wx, aw, night, calm) {
          bd.update(night); st.update(night, t); sn.rate = wx ? Math.max(0, 1 - (wx.rain || 0) * 1.4) * (1 - (wx.snow || 0) * 0.5) : 1; sn.update(dt, t, calm);
          smoke.update(dt, t, calm); spark && spark.update(dt, t, calm); shakes.forEach((s) => { if (s) { s.sp.update(dt); s.sx.update(dt); s.fall.update(dt, t, calm); } }); hs1.update(dt); bw.update(dt); puff && puff.update(dt, t, calm);
          glow *= Math.exp(-dt * 0.5); const p = env.rigPos.pts[0]; if (p && !p._tw) p.k = 1 + glow * 1.5;
        }
      };
    }
  }
});

export default L;
