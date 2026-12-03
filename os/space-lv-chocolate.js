/* WARMTH 3D SPACE · 巧克力信屋的三個新樓層（第三輪）
   閣樓「信件閣樓」：粉色灰泥牆、可可色山牆屋頂與天窗（白天是粉橘色的天，夜裡看得到星星）；
                     寫字桌（信箱；抽屜真的會滑出去、撞到底回彈一下，羽毛筆會寫字）、紀念卡片盒（記憶館；卡片一張張扇開）、愛心吊燈、照片牆、書櫃、窗邊臥榻
   地下室「可可酒窖」：奶油色護牆板、三道拱門、可可棋盤格地磚；巧克力噴泉（點一下做一顆愛心巧克力，真的會掉到地上滾）、
                     可可酒桶架（龍頭打開，香氣冒出來）、三座收藏櫃（模型收藏）、可可寶箱（虹幣錢包）、扭蛋機、兩盞吊燈
   花園「糖果花園露台」：薄荷綠草地、粉紅柵欄、軟糖樹叢、拐杖糖路燈、馬卡龍踏石；月亮鞦韆（月汐；推一下自己盪到停）、
                     棒棒糖樹（搖一搖撒出糖粉）、甜點下午茶桌（料理）；房子正面是糖霜屋簷、拱窗
   模型：tools/blender/space/chocolate/levels.py（用 ../lvgen.py）→ assets/models/space/chocolate/lv_*.glb、px_*.glb；擺放 levels.json */
import { PI, sleep, places, hop, squish, flare, node, emitter, backdrop, stars, skyMat, skyTick } from './space-lv-kit.js';
import { build, spring } from './space-lv-std.js';
import * as TX from './space-tex.js';

const F = await places('chocolate');
/** 巧克力片屋頂：一格一格凸起的方塊（左上亮、右下暗的斜邊），canvas 畫一次全頁共用。 */
let BAR = null;
function chocBar(T) {
  if (!BAR) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#341608'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const x = i * 128 + 6, y = j * 128 + 6, s = 116, b = 15;
      g.fillStyle = '#80462a'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + s, y); g.lineTo(x + s - b, y + b); g.lineTo(x + b, y + b); g.lineTo(x + b, y + s - b); g.lineTo(x, y + s); g.fill();
      g.fillStyle = '#2a1006'; g.beginPath(); g.moveTo(x + s, y + s); g.lineTo(x, y + s); g.lineTo(x + b, y + s - b); g.lineTo(x + s - b, y + s - b); g.lineTo(x + s - b, y + b); g.lineTo(x + s, y); g.fill();
      const gr = g.createLinearGradient(x, y, x + s, y + s); gr.addColorStop(0, '#62301a'); gr.addColorStop(1, '#4c2212'); g.fillStyle = gr; g.fillRect(x + b, y + b, s - 2 * b, s - 2 * b);
      g.fillStyle = 'rgba(255,220,200,.10)'; g.fillRect(x + b + 6, y + b + 6, s - 2 * b - 30, 8);
    }
    BAR = new T.CanvasTexture(c); BAR.colorSpace = T.SRGBColorSpace; BAR.wrapS = BAR.wrapT = T.RepeatWrapping; BAR.anisotropy = 4;
  }
  const m = new T.MeshStandardMaterial({ map: BAR, roughness: 0.42, metalness: 0, envMapIntensity: 1.1 }); m.name = 'choc_bar'; m.userData.w3dKeep = true; return m;
}
let PF = null;
const MATS = (W3D, T) => ({
  choc_bar: () => chocBar(T),
  oak_blush: () => { PF = PF || TX.planks(T, W3D, { bands: 7, base: '#f6ece6', seed: 9, jitter: 0.06, seams: 2, knots: 3, dark: 0.75 }); return new T.MeshStandardMaterial({ color: '#f8dcd4', map: PF.map, bumpMap: PF.bump, bumpScale: 1.6, roughness: 0.6, roughnessMap: PF.rough, metalness: 0 }); },
  emissive_sky: () => skyMat(T, { dayTop: '#ee8cae', dayBot: '#fde2d6', nightTop: '#140818', nightBot: '#4a1e44' }),
  emissive_win: () => skyMat(T, { dayTop: '#f6a8c0', dayBot: '#fff0e2', nightTop: '#1c0a20', nightBot: '#5a2850' }),
  emissive_lit: { color: '#ffb070', intensity: 1.2 }, emissive_heart: { color: '#ff7a9c', intensity: 2.4 },
  plaster_pink: { color: '#f4c4ca' }, felt_mint: { color: '#a6dcc0', repeat: 6 }, lacquer_pink: { color: '#f2a2b6' },
  choc_dark: () => W3D.mat.lacquer({ color: '#4a2212' }), choc_milk: () => W3D.mat.lacquer({ color: '#8a4c2a' }),
  concrete_rock: { color: '#a08a7c' }, concrete_deep: { color: '#6e4c3e' }, ceramic_paper: { color: '#f8f2e4' },
  ceramic_ph0: { color: '#f4a8b8' }, ceramic_ph1: { color: '#a8e0c8' }, ceramic_ph2: { color: '#f6dc9a' }, ceramic_ph3: { color: '#c8b0e8' }, ceramic_ph4: { color: '#d04a6a' }
});
const WALL = [{ id: 'rose', name: '玫瑰粉', css: '#f4c4ca', set: { plaster_pink: '#f4c4ca' } }, { id: 'cream', name: '奶油', css: '#f6e6d6', set: { plaster_pink: '#f8e8da' } }, { id: 'mint', name: '薄荷', css: '#cfeadc', set: { plaster_pink: '#d4eee0' } }, { id: 'lilac', name: '丁香', css: '#e2d4f2', set: { plaster_pink: '#e6daf4' } }];
const FLOOR = [{ id: 'pink', name: '粉白木', css: '#f8dcd4', set: { oak_blush: '#f8dcd4' } }, { id: 'tea', name: '奶茶木', css: '#e2c49e', set: { oak_blush: '#e8c8a0' } }, { id: 'cocoa', name: '可可木', css: '#a06a4a', set: { oak_blush: '#a8705a' } }];
const FACTS = ['可可豆要先發酵、烘焙、研磨，才會變成巧克力。', '巧克力在 34 度左右融化，剛好比手心低一點。', '調溫過的巧克力，掰開時會「啪」一聲。', '白巧克力裡沒有可可固形物，只有可可脂。', '酒窖要涼、要暗，可可才不會起白霜。'];

/** 愛心形狀（給卡片上的蠟封、地下室做出來的巧克力）。 */
function heartGeo(T, s, d) {
  const sh = new T.Shape(); sh.moveTo(0, -s); sh.bezierCurveTo(-s * 1.15, -s * 0.15, -s * 0.85, s * 0.95, 0, s * 0.38); sh.bezierCurveTo(s * 0.85, s * 0.95, s * 1.15, -s * 0.15, 0, -s);
  const g = new T.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelSize: d * 0.35, bevelThickness: d * 0.35, bevelSegments: 2, curveSegments: 10 }); g.center(); return g;
}

/** 抽屜：被推一下就有速度，靠摩擦減速；撞到滑軌底會回彈一點，關到最後被磁扣吸進去（每幀 update(dt)）。 */
function drawer(env, m, o = {}) {
  const max = o.max || 0.24, z0 = m ? m.position.z : 0; let x = 0, v = 0, on = false;
  return {
    get open() { return on; },
    push(dir) { on = dir > 0; v = dir * (o.v || 1.75); env.ctx.poke && env.ctx.poke(1500); },
    update(dt) {
      if (!m || !dt) return;
      const mag = !on && x > 0 && x < 0.06 ? -6 : 0;   // 關到最後被磁扣吸進去
      if (v === 0 && mag === 0) return;
      let nv = v + mag * dt; const fr = (o.mu || 2.6) * dt;
      nv = Math.abs(nv) <= fr ? 0 : nv - Math.sign(nv) * fr; v = nv; x += v * dt;
      if (x > max) { x = max; if (v > 0.4 && env.audio) env.audio.sfx('tap'); v = -v * 0.28; }
      if (x < 0) { x = 0; if (v < -0.4 && env.audio) env.audio.sfx('tap'); v = v < -0.3 ? -v * 0.2 : 0; }
      m.position.z = z0 + x;
    }
  };
}

/** 紀念卡片盒：五張卡片從盒子裡升起、扇開；f.rest 時收回去。 */
function fanCards(env, f, mats) {
  const { T, W3D } = env; if (f._fan) return;
  const g = new T.Group(); g.userData.noPick = true; g.userData.noSnap = true; g.position.set(0, 0.46, 0.02); g.scale.setScalar(1.3); f.group.add(g); f._fan = g;
  const card = new T.BoxGeometry(0.15, 0.21, 0.006), seal = heartGeo(T, 0.032, 0.006), cards = [];
  mats.cards.forEach((mt, i) => { const m = new T.Mesh(card, mt); const h = new T.Mesh(seal, mats.seal); h.position.set(0, 0.035, 0.005); m.add(h); m.scale.setScalar(0.4); g.add(m); cards.push(m); });
  cards.forEach((m, i) => { const a = (i - 2) * 0.3; setTimeout(() => { env.tw(m.scale, 1, 420, { ease: 'outBack' }); env.tw(m.position, { x: Math.sin(a) * 0.24, y: 0.3 + Math.cos(a) * 0.1, z: -Math.abs(i - 2) * 0.015 }, 650, { ease: 'outBack' }); env.tw(m.rotation, { z: -a, x: -0.3 }, 650, { ease: 'out' }); }, 320 + i * 90); });
  const rest0 = f.rest;
  f.rest = () => { rest0 && rest0(); cards.forEach((m) => { env.tw(m.position, { x: 0, y: 0, z: 0 }, 380, { ease: 'in' }); env.tw(m.rotation, { z: 0, x: 0 }, 380); env.tw(m.scale, 0.4, 380); }); setTimeout(() => { f.group.remove(g); card.dispose(); seal.dispose(); f._fan = null; }, 420); };
}

const L = build({
  room: 'chocolate', F, mats: MATS,
  N: {
    attic: { photos: '回憶照片牆', trunk: '紀念卡片盒', trunkTip: '盒蓋打開，紀念卡片一張張扇開。打開記憶館。', seat: '窗邊臥榻', seatSay: '窩在窗邊，等一封信', side: '小邊几', lamp: '愛心吊燈', door: '閣樓的門', cover: '#d04a6a', letter: { paper: '#fbe6ea', band: '#d04a6a' } },
    cellar: { vit: ['收藏櫃・海與光', '收藏櫃・節慶', '收藏櫃・信與薔薇'], chest: '可可寶箱', gacha: '糖果扭蛋機', clamp: '吊燈', stairs: '木樓梯', capsules: [['#f490b0', '#fbeee0'], ['#90e0c0', '#fbeee0'], ['#f6dc9a', '#fbeee0'], ['#c8b0e8', '#fbeee0']] },
    garden: { house: '巧克力信屋', clock: '可可柱鐘', bench: '玫瑰金長椅', pethouse: '粉紅寵物屋', hatch: '地窖口' }
  },
  attic: {
    cfg: {
      name: '信件閣樓', ringCol: '#ffe0e8', mixHost: 'side',
      light: {
        fill: { sky: '#ffe2ea', ground: '#7a4a3a', d: 0.85, n: 0.36 },
        sun: { pos: [3, 14, 5], target: [0, 0, 0], color: '#fff0e6', colorN: '#c890ff', d: 2.0, n: 0.3, area: 5.6 },
        spot: { pos: [0.4, 12, -1.5], target: [0, 0, 0], color: '#ffe6ee', d: 3.6, n: 0.8, angle: 0.5 },
        pts: [{ pos: [0, 1.75, 0.1], color: '#ffb4c6', d: 1.6, n: 4.4, dist: 6.5 }, { pos: [2.1, 1.0, 0.75], color: '#ffc98a', d: 1.4, n: 3.2, dist: 4.5 },
          { pos: [-0.35, 1.5, -1.5], color: '#ffd7c0', d: 1.2, n: 2.6, dist: 4.2 }, { pos: [-2.6, 1.5, 0.85], color: '#ffe0b0', d: 1.0, n: 2.6, dist: 4 }, { pos: [0.9, 1.2, 1.6], color: '#ffc8d0', d: 0.8, n: 1.8, dist: 3.6 }],
        env: [0.78, 0.4], exp: [1.12, 1.0], fog: { day: '#f0c8d0', night: '#1a0c1a', d: 0.006, n: 0.01 }, bg: ['#f4c4d0', '#140a16']
      },
      decor: { wall: WALL, floor: FLOOR }
    },
    over: { trunk: { app: { href: 'Memory.html', label: '記憶館' } } },
    extra: [
      F('attic', 'desk', { name: '寫字桌', app: { href: 'Letters.dc.html', label: '信箱' }, tip: '抽屜滑開（撞到底會回彈），羽毛筆寫起字來。打開信箱寫信；長按「開／關抽屜」。', focus: 5,
        act: async (c, f, env) => {
          env.ex.write && env.ex.write(); if (env.ex.dr && !env.ex.dr.open) env.ex.dr.push(1); env.audio && env.audio.sfx('open');
          f.rest = () => { env.ex.dr && env.ex.dr.open && env.ex.dr.push(-1); };
          await c.focusOn(f, { dist: 5 }); await sleep(900);
        },
        actions: [{ id: 'drawer', n: '開／關抽屜', fn: (c, f, env) => { const d = env.ex.dr; if (!d) return; d.push(d.open ? -1 : 1); c.say(d.open ? '抽屜裡是還沒寄出的卡片' : '抽屜關上了', 1600); } }] })
    ],
    async setup(env, ex) {
      const { T, W3D, root, C, byId } = env;
      const bd = backdrop(env, { day: ['#e88aa8', '#f8c4c8', '#fde0d4'], night: ['#0e0612', '#2a1030', '#140814'], glow: '#ffd0dc', glowK: 0.14 });
      const st = stars(env, { n: 220, r: 80, color: '#fff0f4' });
      const dz = W3D.fx.dust(50, [7, 2.4, 5.6], { color: '#ffe0e8', size: 0.03, opacity: 0.45 }); dz.position.set(C[0], C[1] + 1.4, C[2]); dz.userData.noPick = true; dz.userData.noSnap = true; root.add(dz);
      const desk = byId.desk, dr = drawer(env, node(desk, 'desk_drawer')), quill = node(desk, 'quill_hand');
      const q0 = quill ? { x: quill.rotation.x, z: quill.rotation.z, px: quill.position.x } : null; let write = 0;
      const mats = { cards: ['#f4a8b8', '#a8e0c8', '#f6dc9a', '#c8b0e8', '#fbeee0'].map((c) => W3D.mat.ceramic({ color: c })), seal: W3D.mat.lacquer({ color: '#c8304a' }) };
      return {
        dr,
        write() { write = 1.8; },
        trunkOpen(f) { fanCards(env, f, mats); env.ctx.stat && env.ctx.stat('cards'); },
        update(dt, t, live, wx, aw, night) {
          bd.update(night); st.update(night, t); skyTick(night, t); dr.update(dt);
          if (quill && q0) {
            if (write > 0) { write -= dt; const k = Math.min(1, write * 2); quill.rotation.z = q0.z + Math.sin(t * 15) * 0.1 * k; quill.rotation.x = q0.x + Math.sin(t * 9) * 0.07 * k; quill.position.x = q0.px + Math.sin(t * 2.6) * 0.025 * k; }
            else if (quill.rotation.z !== q0.z) { quill.rotation.z = q0.z; quill.rotation.x = q0.x; quill.position.x = q0.px; }
          }
        }
      };
    }
  },
  cellar: {
    cfg: {
      name: '可可酒窖', ringCol: '#ffe0c8',
      light: {
        fill: { sky: '#ffe4d4', ground: '#5a3424', d: 0.95, n: 0.55 },
        sun: { pos: [2.5, 12, 6], target: [0, 0, 0], color: '#ffece0', colorN: '#ffd2b0', d: 1.9, n: 1.05, area: 5.4 },
        spot: { pos: [-0.5, 10, 3], target: [0, 0, 0], color: '#ffe0c8', d: 2.4, n: 1.5, angle: 0.55 },
        pts: [{ pos: [-0.4, 1.9, -0.4], color: '#ffd0a0', d: 4.2, n: 4.8, dist: 7 }, { pos: [0, 1.3, -1.95], color: '#ffc8d4', d: 2.2, n: 2.8, dist: 4.6 },
          { pos: [1.8, 1.9, -0.4], color: '#ffd0a0', d: 2.6, n: 3.2, dist: 5 }, { pos: [2.75, 1.4, -0.95], color: '#ffb070', d: 1.6, n: 2.4, dist: 3.8 }, { pos: [-0.55, 0.95, 0.75], color: '#ffd77a', d: 1.0, n: 1.4, dist: 3 }],
        env: [0.8, 0.6], exp: [1.18, 1.08], fog: { day: '#2e1a14', night: '#160c0a', d: 0.008, n: 0.01 }, bg: ['#2e1a14', '#160c0a']
      },
      decor: {
        wall: [{ id: 'pink', name: '糖果粉', css: '#ecaebb', set: { plaster_cream: '#ecaebb' } }, { id: 'cream', name: '奶油', css: '#f4e2cc', set: { plaster_cream: '#f6e6d2' } }, { id: 'mint', name: '薄荷', css: '#cdebdc', set: { plaster_cream: '#d2eee0' } }],
        floor: [{ id: 'cream', name: '奶油格', css: '#f4ecdf', set: { marble_cream: '#f4ecdf' } }, { id: 'pink', name: '草莓格', css: '#f6d4dc', set: { marble_cream: '#f8d8e0' } }, { id: 'mint', name: '薄荷格', css: '#d8efe4', set: { marble_cream: '#dcf0e6' } }]
      }
    },
    extra: [
      F('cellar', 'fountain', { name: '巧克力噴泉', tip: '點一下，巧克力淋下來，做出一顆愛心巧克力（掉到地上會滾）。', focus: 5,
        act: async (c, f, env) => { env.ex.makeChoco && env.ex.makeChoco(f); env.audio && env.audio.sfx('feed'); flare(env, 3, 2.6, 250, 1400); return false; } }),
      F('cellar', 'racks', { name: '可可酒桶架', tip: '點一下，酒桶的龍頭打開，可可的香氣冒出來。',
        act: async (c, f, env) => { env.ex.aroma && env.ex.aroma(); squish(env, f, 0.02); env.audio && env.audio.sfx('plop'); c.say(FACTS[Math.floor(Math.random() * FACTS.length)], 3200); return false; } })
    ],
    async setup(env, ex) {
      const { T, W3D, root, C, byId, ctx } = env;
      const bd = backdrop(env, { day: ['#5a3424', '#3e2218', '#1e100a'], night: ['#3a2016', '#2a160e', '#140a06'], glow: '#ffb080', glowK: 0.18 });
      const dz = W3D.fx.dust(60, [7, 2.6, 5.6], { color: '#ffe0c0', size: 0.03, opacity: 0.5 }); dz.position.set(C[0], C[1] + 1.4, C[2]); dz.userData.noPick = true; dz.userData.noSnap = true; root.add(dz);
      const fo = byId.fountain, crown = node(fo, 'fountain_spin');
      const drip = fo ? emitter(env, fo.group, [0, 1.12, 0], { tex: 'snow', color: '#6a3018', n: 26, size: 0.06, rate: 3, h: 0.95, spread: 0.5, fall: true, speed: [0.6, 1.0], wob: 0.01, opacity: 0.85 }) : null;
      const rk = byId.racks, smell = rk ? emitter(env, rk.group, [0, 0.9, 0.3], { tex: 'steam', color: '#f4d8c0', n: 18, size: 0.32, rate: 0, h: 1.4, spread: 0.9, speed: [0.25, 0.45], wob: 0.12, opacity: 0.45 }) : null;
      let spin = 0; const live = [], cmat = { dark: W3D.mat.lacquer({ color: '#4a2212' }), milk: W3D.mat.lacquer({ color: '#8a4c2a' }), pink: W3D.mat.lacquer({ color: '#f2a2b6' }) };
      const geo = heartGeo(T, 0.075, 0.03);
      return {
        async makeChoco(f) {
          spin = 2.2; drip && drip.burst(16);
          let ph; try { ph = await ctx.physics(); } catch (e) { return; }
          await sleep(650);
          const keys = Object.keys(cmat), m = new T.Mesh(geo, cmat[keys[Math.floor(Math.random() * keys.length)]]); m.castShadow = true; m.userData.noPick = true; m.userData.noSnap = true; root.add(m);
          const p = f.group.localToWorld(new T.Vector3(0, 0.55, 0.62)), fw = new T.Vector3(0, 0, 1).applyQuaternion(f.group.quaternion), q = new T.Quaternion().setFromEuler(new T.Euler(-0.4, f.group.rotation.y, 0));
          m.scale.setScalar(0.2); env.tw(m.scale, 1, 300, { ease: 'outBack' });
          const b = ph.addBox({ size: [0.17, 0.15, 0.05], pos: [p.x, p.y, p.z], quat: q, mesh: m, friction: 0.55, restitution: 0.35, density: 1.3 });
          try { b.body.setLinvel({ x: fw.x * 0.9, y: 0.9, z: fw.z * 0.9 }, true); b.body.setAngvel({ x: (Math.random() - 0.5) * 6, y: (Math.random() - 0.5) * 4, z: (Math.random() - 0.5) * 6 }, true); } catch (e) { /* 略過 */ }
          live.push(m); ctx.stat && ctx.stat('choc'); ctx.say && ctx.say('做好一顆愛心巧克力', 1500);
          setTimeout(() => env.tw(m.scale, 0.01, 450, { ease: 'in' }).then(() => { try { ph.remove(b); } catch (e) { /* 略過 */ } root.remove(m); live.splice(live.indexOf(m), 1); }), 5200);
        },
        aroma() { smell && smell.burst(12); flare(env, 4, 2.2, 250, 1200); },
        update(dt, t, lv, wx, aw, night, calm) {
          bd.update(night); drip && drip.update(dt, t, calm); smell && smell.update(dt, t, calm);
          spin *= Math.exp(-dt * 0.9); if (crown) crown.rotation.y += dt * ((calm ? 0 : 0.4) + spin * 6);
        }
      };
    }
  },
  garden: {
    cfg: {
      name: '糖果花園露台', ringCol: '#ffffff', mixHost: 'table',
      light: {
        fill: { sky: '#ffe6ee', ground: '#b8dcc8', d: 1.0, n: 0.42 },
        sun: { pos: [4, 14, 6], target: [0, 0, 0], color: '#fff2e8', colorN: '#b090ff', d: 2.4, n: 0.36, area: 6.2 },
        spot: { pos: [1, 12, 3], target: [0, 0, 0], color: '#ffe8f0', d: 2.0, n: 0.7, angle: 0.62 },
        pts: [{ pos: [2.55, 1.4, 0.45], color: '#ffe8b0', d: 0.3, n: 3.2, dist: 4 }, { pos: [-0.81, 0.95, -1.55], color: '#ffc070', d: 0.5, n: 4.4, dist: 5.5 },
          { pos: [-2.0, 2.2, -2.9], color: '#ffd2a0', d: 0.6, n: 4.2, dist: 5.5 }, { pos: [1.19, 0.95, -0.25], color: '#ffc070', d: 0.4, n: 3.6, dist: 4.8 }, { pos: [1.3, 1.6, 1.9], color: '#ffc8d8', d: 0.3, n: 3.0, dist: 4 }],
        env: [0.85, 0.4], exp: [1.04, 1.06], fog: { day: '#f6dce0', night: '#1a0c1a', d: 0.008, n: 0.012 }, bg: ['#f6d0d8', '#120812']
      },
      decor: {
        floor: [{ id: 'mint', name: '薄荷草地', css: '#a6dcc0', set: { felt_mint: '#a6dcc0' } }, { id: 'pink', name: '草莓糖霜', css: '#f6c8d4', set: { felt_mint: '#f6ccd8' } }, { id: 'vanilla', name: '香草', css: '#f4e8d0', set: { felt_mint: '#f4e8d0' } }],
        wall: [{ id: 'pink', name: '粉紅柵欄', css: '#f2a2b6', set: { lacquer_pink: '#f2a2b6' } }, { id: 'white', name: '白柵欄', css: '#f6efe4', set: { lacquer_pink: '#f8f2ea' } }, { id: 'mint', name: '薄荷柵欄', css: '#a6dcc0', set: { lacquer_pink: '#a6dcc0' } }]
      }
    },
    extra: [
      F('garden', 'moon', { name: '月亮鞦韆', app: { href: 'Cycle.dc.html', label: '月汐' }, tip: '推一下，月亮鞦韆自己盪、慢慢停下來。打開月汐。', focus: 5.5,
        act: async (c, f, env) => { env.ex.swing && env.ex.swing(); flare(env, 0, 3.2, 300, 1800); env.audio && env.audio.sfx('whoosh'); await c.focusOn(f, { dist: 5.5 }); await sleep(900); } }),
      ...[0, 1].map((i) => F('garden', 'lolli' + i, { name: '棒棒糖樹', tip: '搖一下，棒棒糖晃一晃，撒下亮晶晶的糖粉。',
        act: async (c, f, env) => { env.ex.shake && env.ex.shake(i); env.audio && env.audio.sfx('chime'); return false; } })),
      F('garden', 'table', { name: '甜點下午茶桌', app: { href: 'Eats.html', label: '料理' }, tip: '馬卡龍跳一下，茶壺冒出熱氣。打開料理。', focus: 4.6,
        act: async (c, f, env) => { env.ex.tea && env.ex.tea(f); squish(env, f, 0.03); env.audio && env.audio.sfx('plop'); await c.focusOn(f, { dist: 4.6 }); await sleep(450); } })
    ],
    async setup(env, ex) {
      const { T, W3D, root, C, byId } = env;
      byId.house && (byId.house.group.userData.facade = true);
      const bd = backdrop(env, { day: ['#e894b0', '#f8c8cc', '#fbe2d4'], night: ['#0a0410', '#2a1030', '#120612'], glow: '#ffe0e8', glowK: 0.12 });
      const st = stars(env, { n: 240, r: 80, color: '#fff0f4' });
      const hearts = emitter(env, root, [C[0], C[1] + 0.2, C[2]], { tex: 'heart', color: '#ffb8c8', n: W3D.Q.tier === 'low' ? 10 : 18, size: 0.12, rate: 0.6, h: 3.2, spread: 7, speed: [0.12, 0.22], wob: 0.25, opacity: 0.55 });
      const sw = spring(node(byId.moon, 'moon_swing'), { axis: 'x', k: 5.5, c: 0.22, max: 0.55 });
      const shakes = [0, 1].map((i) => { const f = byId['lolli' + i]; if (!f) return null; const tr = node(f, 'tree_sway') || f.group.children[0]; return { sp: spring(tr, { axis: 'z', k: 22, c: 1.4, max: 0.22 }), sx: spring(tr, { axis: 'x', k: 20, c: 1.3, max: 0.18 }), dust: emitter(env, f.group, [0, 1.5, 0], { tex: 'spark', color: '#fff0f6', n: 24, size: 0.08, rate: 0, h: 1.4, spread: 0.9, fall: true, blend: 'add', speed: [0.4, 0.8], wob: 0.05 }) }; });
      const tb = byId.table, steam = tb ? emitter(env, tb.group, [0.12, 0.92, 0.05], { tex: 'steam', color: '#ffffff', n: 12, size: 0.22, rate: 0, h: 0.9, spread: 0.1, speed: [0.2, 0.35], wob: 0.08, opacity: 0.5 }) : null;
      return {
        swing() { sw.kick(Math.abs(sw.a) < 0.05 ? 1.1 : Math.sign(sw.v || 1) * 0.6); },
        shake(i) { const s = shakes[i]; if (!s) return; s.sp.kick(1.5); s.sx.kick(-0.9); s.dust.burst(20); flare(env, i ? 3 : 1, 2.2, 200, 900); },
        tea() { steam && steam.burst(10); },
        update(dt, t, live, wx, aw, night, calm) {
          bd.update(night); st.update(night, t); hearts.update(dt, t, calm || (wx && (wx.rain > 0.3 || wx.snow > 0.3)));
          sw.update(dt); shakes.forEach((s) => { if (s) { s.sp.update(dt); s.sx.update(dt); s.dust.update(dt, t, calm); } }); steam && steam.update(dt, t, calm);
        }
      };
    }
  }
});

export default L;
