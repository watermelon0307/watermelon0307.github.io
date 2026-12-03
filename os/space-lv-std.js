/* WARMTH 3D SPACE · 標準樓層（第三輪；聖誕、巧克力、薔薇、蒸汽波共用）
   tools/blender/space/lvgen.py 蓋出來的三層樓，每層都有一樣的「標準家具」（節點名稱固定），這裡寫它們的互動：
     閣樓   photos 相簿｜trunk 信箱（蓋子打開，信飄出來）｜books 一起看書（抽一本書翻頁）｜seat 臥榻｜side 小燈開關｜lamp 吊燈｜door 回主屋
     地下室 vit0-2 模型收藏｜chest 虹幣錢包（金幣灑出來）｜gacha 扭蛋（膠囊滾出來）｜lamp0/1 吊燈會晃｜stairs 上花園
     花園   house 回主屋｜clock 時鐘｜bench 心情日曆｜pethouse 寵物小屋｜hatch 下地下室
   各房間的 os/space-lv-<房間>.js 呼叫 build(o) 拿到 { attic, cellar, garden }，再加上自己的招牌家具、燈光、配色、背景、setup。
   另外提供兩個「真的物理」小工具：spring（彈簧＋阻尼的擺動：木馬、雪人帽子、鈴鐺）、topple（一疊東西被推倒、長按疊回去：Rapier 剛體）。 */
import { PI, sleep, hop, squish, flare, node, floatLetter, pullBook, showcase, spillCoins, dropCapsule } from './space-lv-kit.js';

/** 彈簧擺動：被推一下（kick）就晃，之後依彈簧與阻尼自己停下來；每幀 update(dt)。 */
export function spring(obj, o = {}) {
  const ax = o.axis || 'z', k = o.k || 38, c = o.c || 2.6, a0 = obj ? obj.rotation[ax] : 0; let a = 0, v = 0;
  return {
    kick(imp) { v += imp; },
    update(dt) { if (!obj || !dt) return; if (Math.abs(a) < 1e-5 && Math.abs(v) < 1e-5) return; const acc = -k * a - c * v; v += acc * dt; a += v * dt; if (o.max) a = Math.max(-o.max, Math.min(o.max, a)); obj.rotation[ax] = a0 + a; },
    get a() { return a; }, get v() { return v; }
  };
}

/** 推倒一疊東西：names 這幾個節點變成 Rapier 剛體（盒子），往 dir 推；再叫一次 restack() 用補間疊回原位。 */
export async function topple(env, f, names, o = {}) {
  const { T, root, ctx } = env; let ph; try { ph = await ctx.physics(); } catch (e) { return null; }
  if (f._pile) { f._pile.items.forEach((it, i) => { try { it.b.body.wakeUp(); it.b.body.applyImpulse({ x: (Math.random() - 0.5) * 0.4, y: 0.6 + i * 0.05, z: (Math.random() - 0.5) * 0.4 }, true); } catch (e) { /* 略過 */ } }); return f._pile; }
  const items = [], v = new T.Vector3(), fixed = [];
  (o.floor || []).forEach((p) => { fixed.push(ph.addBox(Object.assign({ type: 'fixed' }, p))); });
  names.forEach((n, i) => {
    const m = node(f, n); if (!m) return;
    m.updateWorldMatrix(true, true); const inv = new T.Matrix4().copy(m.matrixWorld).invert(), bb = new T.Box3(), tb = new T.Box3(), mm = new T.Matrix4();
    m.traverse((x) => { if (x.isMesh && x.geometry) { x.geometry.computeBoundingBox(); tb.copy(x.geometry.boundingBox).applyMatrix4(mm.multiplyMatrices(inv, x.matrixWorld)); bb.union(tb); } });
    if (bb.isEmpty()) return;
    const sz = bb.getSize(new T.Vector3()).multiply(m.getWorldScale(v)), cen = m.localToWorld(bb.getCenter(new T.Vector3())), q = m.getWorldQuaternion(new T.Quaternion());
    const home = { parent: m.parent, pos: m.position.clone(), quat: m.quaternion.clone() };
    const holder = new T.Group(); holder.position.copy(cen); holder.quaternion.copy(q); root.add(holder); holder.updateMatrixWorld(true); holder.attach(m);
    const b = ph.addBox({ size: [Math.max(0.04, sz.x), Math.max(0.04, sz.y), Math.max(0.04, sz.z)], pos: [cen.x, cen.y, cen.z], quat: q, mesh: holder, friction: 0.7, restitution: 0.15, density: o.density || 0.6 });
    items.push({ m, b, holder, home });
  });
  const dir = o.dir || [0, 0, 1];
  items.forEach((it, i) => { try { const k = (o.push || 1.2) * (0.6 + i / Math.max(1, items.length)); it.b.body.applyImpulse({ x: dir[0] * k * 0.12, y: 0.05, z: dir[2] * k * 0.12 }, true); it.b.body.applyTorqueImpulse({ x: (Math.random() - 0.5) * 0.02, y: (Math.random() - 0.5) * 0.02, z: (Math.random() - 0.5) * 0.02 }, true); } catch (e) { /* 略過 */ } });
  const pile = {
    items,
    restack() {
      if (!f._pile) return; f._pile = null;
      items.forEach((it, i) => {
        try { ph.remove(it.b); } catch (e) { /* 略過 */ }
        const par = it.home.parent; par.updateWorldMatrix(true, false);
        par.attach(it.m); root.remove(it.holder);
        setTimeout(() => { env.tw(it.m.position, [it.home.pos.x, it.home.pos.y, it.home.pos.z], 520, { ease: 'outBack' }); const q0 = it.m.quaternion.clone(), q1 = it.home.quat, s = { k: 0 }; env.tw(s, { k: 1 }, 520, { ease: 'inOut', onUpdate: () => it.m.quaternion.copy(q0).slerp(q1, s.k) }); }, i * 90);
      });
      fixed.forEach((x) => { try { ph.remove(x); } catch (e) { /* 略過 */ } });
    }
  };
  f._pile = pile; return pile;
}

const APP = {
  photos: { href: 'Photos.dc.html', label: '相簿' }, trunk: { href: 'Letters.dc.html', label: '信箱' }, books: { href: 'Read.html', label: '一起看書' }, scope: { href: 'Memory.html', label: '記憶館' },
  chest: { href: 'Wallet.dc.html', label: '虹幣錢包', delay: 1200 }, gacha: { href: 'Gashapon.html', label: '扭蛋', delay: 1500 }, vit: { label: '模型收藏' },
  clock: { href: 'Clock.dc.html', label: '時鐘' }, bench: { href: 'Mood.dc.html', label: '心情日曆' }, pethouse: { href: 'Pet.html', label: '寵物小屋' }, cycle: { href: 'Cycle.dc.html', label: '月汐' }
};
export { APP };

/** 標準家具（n＝名稱、tip＝說明；o.light＝這件家具要亮一下的點光源編號）。 */
const STD = {
  attic: (F, N) => [
    F('attic', 'photos', { name: N.photos || '回憶照片牆', app: APP.photos, tip: N.photosTip || '燈串亮起來，照片輕輕晃。打開相簿。', focus: 6,
      act: async (c, f, env) => { flare(env, 2, 3.2, 260, 1500); squish(env, f, 0.03); env.audio && env.audio.sfx('chime'); await c.focusOn(f, { dist: 6 }); await sleep(250); } }),
    F('attic', 'trunk', { name: N.trunk || '回憶箱', app: APP.trunk, tip: N.trunkTip || '箱蓋打開，一封信浮起來。打開信箱。', focus: 5,
      act: async (c, f, env) => {
        const lid = node(f, 'trunk_lid'); lid && env.tw(lid.rotation, { x: -1.75 }, 700, { ease: 'out' }); env.audio && env.audio.sfx('open');
        f.rest = () => lid && env.tw(lid.rotation, { x: 0 }, 600, { ease: 'inOut' });
        env.ex.trunkOpen && env.ex.trunkOpen(f); floatLetter(env, f, N.letter || {}); await c.focusOn(f, { dist: 5 }); await sleep(500);
      } }),
    F('attic', 'books', { name: N.books || '書櫃', app: APP.books, tip: '一本書滑出來，一頁一頁翻開。一起看書。', focus: 6,
      act: async (c, f, env) => { pullBook(env, f, { at: [0.12, 0.62, 0.05], out: [0.42, 0.78], cover: N.cover }); env.audio && env.audio.sfx('tap'); await c.focusOn(f, { dist: 6 }); await sleep(550); } }),
    F('attic', 'seat', { name: N.seat || '窗邊臥榻', tip: N.seatTip || '窗下的臥榻，靠墊軟軟的。',
      act: async (c, f, env) => { squish(env, f, 0.05); env.audio && env.audio.sfx('plop'); c.say(N.seatSay || '窩在窗邊，看外面', 2200); return false; } }),
    F('attic', 'side', { name: N.side || '小邊几', tip: '小燈：點一下開關。',
      act: async (c, f, env) => { const on = !(c.rs.lamp === false); c.rs.lamp = !on; c.store.save(); env.tw(env.rigPos.pts[1] || {}, { k: on ? 0.12 : 1 }, 500, { ease: 'inOut' }); env.audio && env.audio.sfx('switch'); c.say(on ? '小燈：關' : '小燈：開', 1200); return false; } }),
    F('attic', 'lamp', { name: N.lamp || '吊燈', kind: 'fixed', fixed: true, noShadow: true, tip: '點一下，吊燈晃一晃、亮一下。',
      act: async (c, f, env) => { f.amp = 0.3; flare(env, 0, 2.4, 300, 1300); env.audio && env.audio.sfx('chime'); return false; } }),
    F('attic', 'door', { name: N.door || '閣樓的門', kind: 'fixed', fixed: true, tip: '外面是螺旋梯，下去就是主屋。',
      act: async (c, f, env) => {
        const leaf = node(f, 'door'); leaf && env.tw(leaf.rotation, { y: 1.35 }, 650, { ease: 'out' }); env.audio && env.audio.sfx('door'); await sleep(620);
        c.goLevel('main'); setTimeout(() => leaf && env.tw(leaf.rotation, { y: 0 }, 600), 1600); return false;
      } })
  ],
  cellar: (F, N) => [
    ...[0, 1, 2].map((i) => F('cellar', 'vit' + i, { name: (N.vit || ['收藏櫃・一', '收藏櫃・二', '收藏櫃・三'])[i], app: APP.vit, tip: '櫃門打開：解鎖的收藏在裡面發光，沒解鎖的是剪影。打開模型收藏。', focus: 5,
      act: async (c, f, env) => {
        const d = node(f, 'vit' + i + '_door'); d && env.tw(d.rotation, { y: -1.7 }, 700, { ease: 'out' }); env.audio && env.audio.sfx('open'); flare(env, 1, 2.4, 300, 1800);
        f.rest = () => d && env.tw(d.rotation, { y: 0 }, 600, { ease: 'inOut' });
        await c.focusOn(f, { dist: 5 }); await sleep(700); c.collect('col'); return false;
      } })),
    F('cellar', 'chest', { name: N.chest || '寶箱', app: APP.chest, tip: '箱蓋掀開，金幣灑出來。打開虹幣錢包。', focus: 5,
      act: async (c, f, env) => {
        const lid = node(f, 'treasure_lid'); lid && env.tw(lid.rotation, { x: -1.6 }, 600, { ease: 'out' }); env.audio && env.audio.sfx('open'); flare(env, 4, 3, 250, 1600);
        f.rest = () => lid && env.tw(lid.rotation, { x: 0 }, 600, { ease: 'inOut' });
        spillCoins(env, f); await c.focusOn(f, { dist: 5 }); await sleep(400);
      } }),
    F('cellar', 'gacha', { name: N.gacha || '扭蛋機', app: APP.gacha, tip: '轉一下旋鈕，滾出一顆膠囊。打開扭蛋。', focus: 4.6,
      act: async (c, f, env) => {
        const k = node(f, 'gacha_knob'); k && env.tw(k.rotation, { z: k.rotation.z - PI * 2 }, 900, { ease: 'inOut' }); env.audio && env.audio.sfx('switch'); squish(env, f, 0.03);
        setTimeout(() => dropCapsule(env, f, { colors: N.capsules }), 800); await c.focusOn(f, { dist: 4.6 }); await sleep(300);
      } }),
    F('cellar', 'lamp0', { name: N.clamp || '吊燈', kind: 'fixed', fixed: true, noShadow: true, tip: '點一下，吊燈會晃。', act: async (c, f, env) => { f.amp = 0.32; flare(env, 0, 1.8, 200, 900); env.audio && env.audio.sfx('chime'); return false; } }),
    F('cellar', 'lamp1', { name: N.clamp || '吊燈', kind: 'fixed', fixed: true, noShadow: true, tip: '點一下，吊燈會晃。', act: async (c, f, env) => { f.amp = 0.32; flare(env, 2, 1.8, 200, 900); env.audio && env.audio.sfx('chime'); return false; } }),
    F('cellar', 'stairs', { name: N.stairs || '樓梯', kind: 'fixed', fixed: true, tip: '爬上去，從地窖口回到花園。', act: async (c, f, env) => { env.audio && env.audio.sfx('door'); c.goLevel('garden'); return false; } })
  ],
  garden: (F, N) => [
    F('garden', 'house', { name: N.house || '主屋', kind: 'fixed', fixed: true, noShadow: true, tip: '點門回主屋。', focus: 9,
      act: async (c, f, env) => { env.audio && env.audio.sfx('door'); c.goLevel('main'); return false; } }),
    F('garden', 'clock', { name: N.clock || '庭院鐘', app: APP.clock, tip: '指針轉兩圈，停在現在的時間。打開時鐘。', focus: 4.4,
      act: async (c, f, env) => { env.ex.spinClock && env.ex.spinClock(); env.audio && env.audio.sfx('switch'); await c.focusOn(f, { dist: 4.4 }); await sleep(700); } }),
    F('garden', 'bench', { name: N.bench || '長椅', app: APP.bench, tip: '坐一下，記下今天的心情。', focus: 5.5,
      act: async (c, f, env) => { squish(env, f, 0.04); env.audio && env.audio.sfx('plop'); await c.focusOn(f, { dist: 5.5 }); await sleep(300); } }),
    F('garden', 'pethouse', { name: N.pethouse || '寵物屋', app: APP.pethouse, tip: '小屋晃一下，寵物從門口探出頭。', focus: 5,
      act: async (c, f, env) => { hop(env, f, 0.1); env.audio && env.audio.sfx('plop'); await c.focusOn(f, { dist: 5 }); await sleep(300); } }),
    F('garden', 'hatch', { name: N.hatch || '地窖口', kind: 'fixed', fixed: true, tip: '打開地窖口，走下去。',
      act: async (c, f, env) => { const lid = node(f, 'ghatch_lid'); lid && env.tw(lid.rotation, { x: -1.65 }, 650, { ease: 'out' }); env.audio && env.audio.sfx('door'); await sleep(650); c.goLevel('cellar'); setTimeout(() => lid && env.tw(lid.rotation, { x: 0 }, 600), 1800); return false; } })
  ]
};

/** 標準的 setup：吊燈會晃、地下室收藏櫃擺收藏、花園時鐘指著現在；回傳的 ex 可以再加東西。 */
function stdSetup(level, env, L) {
  const { T, W3D, root, C, byId } = env, ex = {};
  const lamps = (level === 'cellar' ? ['lamp0', 'lamp1'] : level === 'attic' ? ['lamp'] : []).map((id, i) => {
    const f = byId[id]; if (!f) return null; const m = f.group.children[0]; if (!m) return null;
    const top = level === 'attic' ? (L.lampTop == null ? 1.6 : L.lampTop) : 0.9, piv = new T.Group(); piv.position.y = top; f.group.add(piv); m.position.y -= top; piv.add(m); f.amp = 0; return { f, piv, ph: i * 1.7 };
  }).filter(Boolean);
  if (level === 'cellar') showcase(env);
  let hand = null, spin = 0, last = 0;
  if (level === 'garden') hand = node(byId.clock, 'clock_hand');
  const now = () => { const d = new Date(); return -(((d.getHours() % 12) + d.getMinutes() / 60) / 12) * PI * 2; };
  if (hand) hand.rotation.z = now();
  if (env.ctx.rs.lamp === false && env.rigPos.pts[1]) env.rigPos.pts[1].k = 0.12;
  Object.assign(ex, {
    spinClock() { spin = 1; if (hand) env.tw(hand.rotation, { z: now() - PI * 4 }, 1600, { ease: 'inOut' }).then(() => { spin = 0; }); },
    update(dt, t, live, wx, aw, night, calm) {
      lamps.forEach((l) => { l.f.amp *= Math.exp(-dt * 0.8); const a = (calm ? 0 : 0.02) + l.f.amp; l.piv.rotation.z = a * Math.sin(t * 2.1 + l.ph); l.piv.rotation.x = a * 0.45 * Math.cos(t * 2.1 + l.ph * 1.3); });
      if (hand && !spin && t - last > 20) { last = t; hand.rotation.z = now(); }
    }
  });
  return ex;
}

/** 組出三層樓的設定。o：{ room, F, mats, names:{attic,cellar,garden}, N（標準家具的名字與說明）, attic:{…cfg, extra:[家具], setup(env, ex)}, cellar:{…}, garden:{…} } */
export function build(o) {
  const out = {};
  ['attic', 'cellar', 'garden'].forEach((lv) => {
    const L = o[lv] || {}, N = Object.assign({}, (o.N || {})[lv] || {});
    const base = STD[lv](o.F, N).filter(Boolean), skip = new Set(L.skip || []);
    const cfg = Object.assign({
      walls: lv === 'garden' ? {} : Object.assign({ back: [0, -1], front: [0, 1, 0.1], left: [-1, 0, 0.18], right: [1, 0, 0.18] }, lv === 'attic' ? { roofb: [0, -1, -0.35], rooff: [0, 1, -0.35] } : {}),
      bounds: lv === 'garden' ? { minX: -3.95, maxX: 3.95, minZ: -2.9, maxZ: 3.05 } : lv === 'attic' ? { minX: -3.62, maxX: 3.7, minZ: -2.95, maxZ: 2.95 } : { minX: -3.6, maxX: 3.66, minZ: -2.85, maxZ: 2.85 },
      camera: { view: { az: lv === 'garden' ? -30 : -38, pol: lv === 'garden' ? 47 : 48 }, lookY: lv === 'garden' ? 0.6 : 0.9 },   // 等角微縮模型的角度（第四輪）
      shell: 'lv_' + lv, casters: 6, mats: o.mats, glow: (o.F && o.F.raw && o.F.raw[lv] && o.F.raw[lv]._glow) || [], dressBlock: (o.F && o.F.raw && o.F.raw[lv] && o.F.raw[lv]._block) || [], weatherY: lv === 'garden' ? 0 : lv === 'attic' ? 3.4 : null, facade: lv === 'garden'
    }, L.cfg || {});
    cfg.furniture = base.filter((f) => !skip.has(f.id)).map((f) => (L.over && L.over[f.id] ? Object.assign(f, L.over[f.id]) : f)).concat((L.extra || []).filter(Boolean));
    cfg.setup = async (env) => {
      const ex = stdSetup(lv, env, L); env.ex = ex;
      if (L.setup) { const ex2 = await L.setup(env, ex); if (ex2 && ex2 !== ex) { const u1 = ex.update, u2 = ex2.update; Object.assign(ex, ex2); if (u2) ex.update = (...a) => { u1(...a); u2(...a); }; } }
      return ex;
    };
    out[lv] = cfg;
  });
  return out;
}
