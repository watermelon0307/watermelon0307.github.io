/* WARMTH 3D SPACE · 樓層共用小工具（第三輪）
   五間房子的閣樓、地下室、花園都用得到的東西：讀家具擺放表、家具的小動作（跳一下、壓扁、燈亮一下）、
   往上冒／往下飄的小粒子（泡泡、雪、星光、花瓣、熱氣）、沒有窗外景色的樓層用的漸層背景、
   信紙飄出來、書櫃抽一本書翻開、收藏櫃擺模型收藏、寶箱灑金幣與扭蛋機滾膠囊（Rapier 物理）。
   各房間的 os/space-lv-<房間>.js 從這裡拿，只寫自己的設計。 */
import * as Collect from './space-collect.js';

export const PI = Math.PI;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 讀 Blender 腳本寫出的擺放表 assets/models/space/<房間>/levels.json，回傳 F(層, 鍵, 其他設定) → 家具設定（沒有這件就是 null）。 */
export async function places(room) {
  const PL = await fetch(new URL('../assets/models/space/' + room + '/levels.json', import.meta.url)).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const F = (lv, key, o) => { const p = (PL[lv] || {})[key]; return p ? Object.assign({ id: key, glb: 'lv_' + lv + '_' + key, at: p.at, ry: p.ry || 0, footprint: p.fp, top: p.top, y: p.y }, o) : null; };
  F.raw = PL; return F;
}

/* —— 家具的小動作 —— */
export function hop(env, f, h = 0.08) {
  if (f._hop) return; f._hop = 1; const g = f.group, y0 = g.position.y;
  env.tw(g.position, { y: y0 + h }, 150, { ease: 'out' }).then(() => env.tw(g.position, { y: y0 }, 380, { ease: 'outBack' })).then(() => { f._hop = 0; });
}
export function squish(env, f, k = 0.06) {
  if (f._sq) return; f._sq = 1; const g = f.group, s = (f.def && f.def.scale) || 1;
  env.tw(g.scale, [s * (1 + k * 0.6), s * (1 - k), s * (1 + k * 0.6)], 110, { ease: 'out' }).then(() => env.tw(g.scale, [s, s, s], 520, { ease: 'outBack' })).then(() => { f._sq = 0; });
}
/** 第 i 盞點光源亮一下（k 倍），back 毫秒後回來。 */
export function flare(env, i, k, ms = 300, back = 1400) { const p = env.rigPos.pts[i]; if (!p) return; env.tw(p, { k }, ms, { ease: 'out' }); if (back) setTimeout(() => env.tw(p, { k: 1 }, 900, { ease: 'inOut' }), back); }
export const node = (f, n) => (f ? f.group.getObjectByName(n) : null);

/* —— 小粒子：一個 Points，貼圖用 canvas 畫 —— */
const TEX = {};
export function spriteTex(T, kind = 'bubble') {
  if (TEX[kind]) return TEX[kind];
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
  if (kind === 'bubble') {
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 2; g.beginPath(); g.arc(16, 16, 11, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,255,255,.16)'; g.fill();
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(12, 11, 2.6, 0, 7); g.fill();
  } else if (kind === 'spark') {
    const r = g.createRadialGradient(16, 16, 0, 16, 16, 15); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 32, 32); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(15, 2, 2, 28); g.fillRect(2, 15, 28, 2);
  } else if (kind === 'petal') {
    g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(16, 16, 7, 12, 0.5, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(14, 13, 2, 6, 0.5, 0, 7); g.fill();
  } else if (kind === 'heart') {
    g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.moveTo(16, 27); g.bezierCurveTo(2, 17, 6, 4, 16, 11); g.bezierCurveTo(26, 4, 30, 17, 16, 27); g.fill();
  } else {   // snow／steam：柔邊圓點
    const r = g.createRadialGradient(16, 16, 0, 16, 16, 15); r.addColorStop(0, 'rgba(255,255,255,' + (kind === 'steam' ? '.55' : '1') + ')'); r.addColorStop(kind === 'steam' ? 0.2 : 0.45, 'rgba(255,255,255,' + (kind === 'steam' ? '.35' : '.8') + ')'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  }
  TEX[kind] = new T.CanvasTexture(c); return TEX[kind];
}
/** 往上冒（泡泡、熱氣、星光）或往下飄（雪、花瓣）的一小撮粒子：rate＝平常每秒幾顆，burst(n)＝一次一串。
    o：{ tex, color, n, size, rate, h（飄多高）, spread, fall（往下）, blend:'add', opacity, speed:[a,b], wob } */
export function emitter(env, parent, at, o = {}) {
  const { T } = env, N = o.n || 28, geo = new T.BufferGeometry(), pos = new Float32Array(N * 3), st = [];
  for (let i = 0; i < N; i++) { st.push({ y: -1, v: 0, x: 0, z: 0, w: Math.random() * 6 }); pos[i * 3 + 1] = -999; }
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  const mat = new T.PointsMaterial({ map: spriteTex(T, o.tex || 'bubble'), color: o.color || '#ffffff', size: o.size || 0.06, transparent: true, depthWrite: false, sizeAttenuation: true, opacity: o.opacity == null ? 0.9 : o.opacity });
  if (o.blend === 'add') mat.blending = T.AdditiveBlending;
  const pts = new T.Points(geo, mat);
  // 還沒生出來的粒子停在 y＝-999：給一個空的包圍盒，才不會把家具的範圍（鏡頭對焦、標籤、碰撞）撐到地底下
  geo.boundingBox = new T.Box3(); pts.raycast = () => {};
  pts.frustumCulled = false; pts.userData.noPick = true; pts.userData.noSnap = true; pts.position.set(at[0], at[1], at[2]); parent.add(pts);
  let acc = 0, k = 0; const H = o.h || 2.4, rate = o.rate == null ? 2.5 : o.rate, sp = o.spread || 0.12, v0 = o.speed || [0.35, 0.7], dn = o.fall ? -1 : 1, wob = o.wob == null ? 0.04 : o.wob;
  const spawn = () => { const s = st[k++ % N]; s.y = 0; s.v = v0[0] + Math.random() * (v0[1] - v0[0]); s.x = (Math.random() - 0.5) * sp; s.z = (Math.random() - 0.5) * sp; };
  return {
    pts,
    burst(n = 10) { for (let i = 0; i < n; i++) setTimeout(spawn, i * 45); },
    update(dt, t, calm) {
      if (!calm && rate) { acc += dt * rate; while (acc > 1) { acc -= 1; spawn(); } }
      const pa = geo.attributes.position;
      for (let i = 0; i < N; i++) {
        const s = st[i]; if (s.y < 0) continue;
        s.y += s.v * dt; if (!o.fall) s.v = Math.min(s.v + dt * 0.25, v0[1] * 1.3);
        if (s.y > H) { s.y = -1; pa.setXYZ(i, 0, -999, 0); continue; }
        pa.setXYZ(i, s.x + Math.sin(t * 2.4 + s.w + s.y * 2) * wob, dn * s.y, s.z + Math.cos(t * 2 + s.w) * wob * 0.75);
      }
      pa.needsUpdate = true;
    }
  };
}

/* —— 沒有窗外景色的樓層（地下室）用的漸層背景：上中下三色＋地平線一圈暖光，日夜兩組 —— */
export function backdrop(env, o) {
  const { T, root, C } = env;
  const cc = (a) => a.map((h) => new T.Color(h)), [dT, dM, dB] = cc(o.day), [nT, nM, nB] = cc(o.night || o.day);
  const U = { dT: { value: dT }, dM: { value: dM }, dB: { value: dB }, nT: { value: nT }, nM: { value: nM }, nB: { value: nB }, uN: { value: 0 }, uG: { value: new T.Color(o.glow || '#000000') }, uGk: { value: o.glowK == null ? 0.35 : o.glowK } };
  const m = new T.Mesh(new T.SphereGeometry(100, 32, 16), new T.ShaderMaterial({
    uniforms: U, side: T.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vW; void main(){ vW = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 dT,dM,dB,nT,nM,nB,uG; uniform float uN,uGk; varying vec3 vW;
      void main(){ float h = vW.y; vec3 c = mix(mix(dB,nB,uN), mix(dM,nM,uN), smoothstep(-0.7, 0.0, h)); c = mix(c, mix(dT,nT,uN), smoothstep(0.0, 0.85, h));
        c += uG * uGk * exp(-abs(h + 0.08) * 7.0); gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`
  }));
  m.renderOrder = -10; m.frustumCulled = false; m.name = 'lv:backdrop'; m.userData.noPick = true; m.userData.noSnap = true; m.userData.facade = true;
  m.position.set(C[0], C[1], C[2]); root.add(m);
  return { mesh: m, update(night) { U.uN.value = night; } };
}

/* —— 信箱：一封捲起來的信從箱子裡飄上來、轉一圈、消失 —— */
export function floatLetter(env, f, o = {}) {
  const { T, W3D, root } = env;
  const g = new T.Group(); g.userData.noPick = true; g.userData.noSnap = true;
  const paper = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.26, 16), W3D.mat.ceramic({ color: o.paper || '#f6efdf' })); paper.rotation.z = PI / 2; g.add(paper);
  const band = new T.Mesh(new T.TorusGeometry(0.038, 0.008, 6, 18), W3D.mat.ceramic({ color: o.band || '#f2766f' })); band.rotation.y = PI / 2; g.add(band);
  const p = f.group.localToWorld(new T.Vector3(0, o.y || 0.5, 0.05)); g.position.copy(p); g.scale.setScalar(0.01); root.add(g);
  env.tw(g.scale, 1, 400, { ease: 'outBack' }); env.tw(g.position, { y: p.y + 0.55 }, 1500, { ease: 'out' }); env.tw(g.rotation, { y: PI * 1.5 }, 1800, { ease: 'inOut' });
  setTimeout(() => env.tw(g.scale, 0.01, 450, { ease: 'in' }).then(() => { root.remove(g); W3D.disposeTree && W3D.disposeTree(g); }), 2300);
}

/* —— 書櫃：一本書滑出來、打開，書頁一張一張翻過去（每張頁子是彈簧：先快後慢、翻到底輕輕回彈） —— */
export function pullBook(env, f, o = {}) {
  const { T, W3D } = env;
  if (f.book) return;
  const at = o.at || [0.12, 0.78, 0.05], out = o.out || [0.42, 0.9];
  const g = new T.Group(); g.userData.noPick = true; g.userData.noSnap = true;
  const cover = (W3D.mat.leather || W3D.mat.ceramic)({ color: o.cover || '#ee6d62' }), page = W3D.mat.ceramic({ color: '#f7f1e3' }), ink = W3D.mat.ceramic({ color: o.ink || '#9aa7c0' });
  const L = new T.Group(), R = new T.Group(); g.add(L, R);
  const half = (grp, sx) => { const c = new T.Mesh(new T.BoxGeometry(0.15, 0.012, 0.22), cover); c.position.x = sx * 0.075; grp.add(c); const p = new T.Mesh(new T.BoxGeometry(0.14, 0.02, 0.21), page); p.position.set(sx * 0.072, 0.014, 0); grp.add(p); };
  half(L, -1); half(R, 1);
  // 會翻的幾張書頁（樞紐在書脊）：右邊翻到左邊
  const leaves = [], pg = new T.PlaneGeometry(0.135, 0.2); pg.translate(0.0675, 0, 0); pg.rotateX(-PI / 2);
  for (let i = 0; i < 5; i++) {
    const lf = new T.Group(); lf.position.y = 0.026 + i * 0.0012; const pm = new T.Mesh(pg, page); pm.material.side = T.DoubleSide; lf.add(pm);
    const ln = new T.Mesh(new T.PlaneGeometry(0.09, 0.006), ink); ln.rotation.x = -PI / 2; ln.position.set(0.07, 0.001, -0.05 + (i % 3) * 0.04); lf.add(ln);
    R.add(lf); leaves.push({ g: lf, a: 0, v: 0, goal: 0 });
  }
  L.rotation.z = -PI / 2 + 0.02; R.rotation.z = PI / 2 - 0.02;   // 闔起來（書背朝外）
  g.position.set(at[0], at[1], at[2]); f.group.add(g); f.book = g;
  let live = true;
  const tick = (dt) => {
    if (!live) return false;
    leaves.forEach((l) => { const acc = (l.goal - l.a) * 60 - l.v * 9; l.v += acc * dt; l.a += l.v * dt; if (l.a > PI - 0.02) { l.a = PI - 0.02; l.v *= -0.3; } l.g.rotation.z = l.a; });
  };
  const off = env.stage.add ? env.stage.add(tick) : null;
  env.tw(g.position, { z: out[0], y: out[1] }, 600, { ease: 'out' }).then(() => {
    env.tw(g.rotation, { x: -1.1 }, 500, { ease: 'inOut' }); env.tw(L.rotation, { z: -0.18 }, 650, { ease: 'out' }); env.tw(R.rotation, { z: 0.18 }, 650, { ease: 'out' });
    leaves.forEach((l, i) => setTimeout(() => { l.goal = PI - 0.04 - i * 0.012; env.audio && i % 2 === 0 && env.audio.sfx('tap'); }, 900 + i * 380));
  });
  f.rest = () => {
    leaves.forEach((l, i) => setTimeout(() => { l.goal = 0; }, i * 60));
    setTimeout(() => {
      env.tw(L.rotation, { z: -PI / 2 + 0.02 }, 400); env.tw(R.rotation, { z: PI / 2 - 0.02 }, 400); env.tw(g.rotation, { x: 0 }, 400);
      env.tw(g.position, { z: at[2], y: at[1] }, 600, { ease: 'inOut' }).then(() => { live = false; off && off(); f.group.remove(g); W3D.disposeTree && W3D.disposeTree(g); pg.dispose(); f.book = null; });
    }, 520);
  };
}

/* —— 收藏櫃：把模型收藏擺進三座櫃子（解鎖的上色、沒解鎖的是暗色剪影），每座櫃子烘成一個網格 —— */
export function showcase(env, o = {}) {
  const { T, W3D, byId, baker } = env, all = Collect.COLLECT;
  const ghost = new T.MeshStandardMaterial({ color: o.ghost || '#2a3446', roughness: 0.55, metalness: 0.25 });
  const ids = o.ids || ['vit0', 'vit1', 'vit2'], y0 = o.y0 == null ? 0.545 : o.y0, y1 = o.y1 == null ? 1.125 : o.y1;
  const SL = o.slots || [   // [櫃子, x, 層（0＝底座上、1＝層板上）, 縮放]
    [0, -0.19, 0, 0.84], [0, 0.19, 0, 0.84], [0, -0.19, 1, 0.84], [0, 0.19, 1, 0.84],
    [1, -0.19, 0, 0.84], [1, 0.19, 0, 0.84], [1, -0.255, 1, 0.68], [1, 0, 1, 0.68], [1, 0.255, 1, 0.68],
    [2, -0.19, 0, 0.84], [2, 0.19, 0, 0.84], [2, -0.19, 1, 0.84], [2, 0.19, 1, 0.84]
  ];
  const per = ids.map(() => []);
  all.forEach((it, i) => { const s = SL[i]; if (s && per[s[0]]) per[s[0]].push({ it, s }); });
  per.forEach((list, vi) => {
    const f = byId[ids[vi]]; if (!f || !list.length) return;
    const holder = new T.Group(); f.group.add(holder); const flat = [], keepT = [];
    list.forEach(({ it, s }) => {
      let p; try { p = Collect.buildProp(T, W3D, it.id); } catch (e) { return; }
      const ok = Collect.unlocked(it.id); p.position.set(s[1], s[2] ? y1 : y0, 0.0); p.scale.setScalar(s[3] * (o.scale || 1) * (ok ? 1 : 0.96)); holder.add(p);
      p.traverse((m) => { if (!m.isMesh) return; const mt = m.material; const clear = mt && (mt.transparent || mt.transmission > 0); if (!ok) { if (clear) m.visible = false; else m.material = ghost; } if (clear) { if (ok) keepT.push(m); } else flat.push(m); });
    });
    holder.updateMatrixWorld(true);
    const mats = new Set(); flat.forEach((m) => { if (m.material !== ghost) mats.add(m.material); });
    const fm = baker && flat.length ? baker.flatten(f.group, flat, { name: 'showcase' + vi }) : null;
    if (fm) fm.castShadow = false;
    mats.forEach((m) => { if (!keepT.some((x) => x.material === m)) m.dispose(); });
    keepT.forEach((m) => { m.castShadow = false; m.userData.noPick = true; });
    holder.traverse((m) => { if (m.isMesh && !m.visible) m.geometry && m.geometry.dispose(); });
  });
  ghost.dispose();
}

/* —— 寶箱打開：九枚金幣（Rapier 圓柱）往前灑出來、在地上滾，幾秒後淡掉 —— */
let coinGeo = null, coinMat = null;
export async function spillCoins(env, f, o = {}) {
  const { T, W3D, ctx, root } = env; let ph; try { ph = await ctx.physics(); } catch (e) { return; }
  coinGeo = coinGeo || new T.CylinderGeometry(0.045, 0.045, 0.012, 18); coinMat = coinMat || W3D.mat.gold({ color: '#f0c560' });
  const c = f.group.localToWorld(new T.Vector3(0, o.y || 0.62, 0.0)), fwd = new T.Vector3(0, 0, 1).applyQuaternion(f.group.quaternion), items = [];
  for (let i = 0; i < (o.n || 9); i++) {
    const m = new T.Mesh(o.geo || coinGeo, o.mat || coinMat); m.castShadow = true; m.userData.noPick = true; m.userData.noSnap = true; root.add(m);
    const b = ph.addCylinder({ radius: 0.045, height: 0.02, pos: [c.x + (Math.random() - 0.5) * 0.25, c.y + i * 0.025, c.z + (Math.random() - 0.5) * 0.15], rot: [Math.random() * 3, Math.random() * 3, 0], restitution: 0.3, friction: 0.55, density: 4, mesh: m, ccd: true });
    try { const sp = 0.8 + Math.random() * 1.1; b.body.setLinvel({ x: fwd.x * sp + (Math.random() - 0.5) * 0.9, y: 2.0 + Math.random() * 1.3, z: fwd.z * sp + (Math.random() - 0.5) * 0.9 }, true); b.body.setAngvel({ x: (Math.random() - 0.5) * 14, y: (Math.random() - 0.5) * 6, z: (Math.random() - 0.5) * 14 }, true); } catch (e) { /* 略過 */ }
    items.push({ m, b });
  }
  env.audio && env.audio.sfx('chime');
  setTimeout(() => items.forEach((it, i) => setTimeout(() => { env.tw(it.m.scale, 0.01, 380, { ease: 'in' }).then(() => { try { ph.remove(it.b); } catch (e) { /* 略過 */ } root.remove(it.m); }); }, i * 70)), 5600);
}

/* —— 扭蛋機：出口滾出一顆兩色膠囊（Rapier 球），停下來後打開、淡掉 —— */
export async function dropCapsule(env, f, o = {}) {
  const { T, W3D, ctx, root } = env; let ph; try { ph = await ctx.physics(); } catch (e) { return; }
  const pal = o.colors || [['#ff7f73', '#f7f2e6'], ['#7fd8ff', '#f7f2e6'], ['#ffc948', '#f7f2e6'], ['#c9a7ff', '#f7f2e6']], cols = pal[Math.floor(Math.random() * pal.length)];
  const g = new T.Group(); g.userData.noPick = true; g.userData.noSnap = true;
  const top = new T.Mesh(new T.SphereGeometry(0.065, 20, 10, 0, PI * 2, 0, PI / 2), (W3D.mat.plastic || W3D.mat.ceramic)({ color: cols[0] }));
  const bot = new T.Mesh(new T.SphereGeometry(0.065, 20, 10, 0, PI * 2, PI / 2, PI / 2), W3D.mat.ceramic({ color: cols[1] }));
  top.castShadow = bot.castShadow = true; g.add(top, bot); root.add(g);
  const ch = o.chute || [0, 0.2, 0.32], p = f.group.localToWorld(new T.Vector3(ch[0], ch[1], ch[2])), fwd = new T.Vector3(0, 0, 1).applyQuaternion(f.group.quaternion);
  const b = ph.addBall({ radius: 0.065, pos: [p.x, p.y, p.z], restitution: 0.45, friction: 0.4, density: 1.5, mesh: g });
  try { b.body.setLinvel({ x: fwd.x * 1.1, y: 0.4, z: fwd.z * 1.1 }, true); } catch (e) { /* 略過 */ }
  env.audio && env.audio.sfx('plop');
  setTimeout(() => { env.tw(top.position, { y: 0.09 }, 300, { ease: 'out' }); env.tw(top.rotation, { x: -0.8 }, 300, { ease: 'out' }); env.audio && env.audio.sfx('chime'); }, 2400);
  setTimeout(() => env.tw(g.scale, 0.01, 450, { ease: 'in' }).then(() => { try { ph.remove(b); } catch (e) { /* 略過 */ } root.remove(g); W3D.disposeTree && W3D.disposeTree(g); }), 4600);
}

/* —— 夜空的星星：一個 Points 撒在大球面上半部，夜裡才看得到、會閃 —— */
export function stars(env, o = {}) {
  const { T, root, C } = env, N = o.n || 260, R = o.r || 80, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const u = Math.random() * 2 * PI, v = 0.08 + Math.random() * 0.9, c = Math.sqrt(1 - v * v); pos[i * 3] = Math.cos(u) * c * R; pos[i * 3 + 1] = v * R; pos[i * 3 + 2] = Math.sin(u) * c * R; }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  const mat = new T.PointsMaterial({ map: spriteTex(T, 'snow'), color: o.color || '#fff6dd', size: o.size || 0.9, sizeAttenuation: true, transparent: true, depthWrite: false, opacity: 0, fog: false });
  const p = new T.Points(geo, mat); p.name = 'lv:stars'; p.renderOrder = -9; p.frustumCulled = false; p.userData.noPick = true; p.userData.noSnap = true; p.userData.facade = true; p.position.set(C[0], C[1], C[2]); root.add(p);
  return { pts: p, update(night, t) { const k = Math.max(0, (night - 0.35) / 0.65); mat.opacity = k * (0.75 + 0.25 * Math.sin(t * 1.3)); p.visible = k > 0.01; } };
}

/* —— 一直在下的雪（或花瓣）：box 範圍裡的點往下飄，掉到底再從上面出來 —— */
export function snowfall(env, o = {}) {
  const { T, root, C } = env, N = o.n || 220, B3 = o.box || [12, 7, 10], pos = new Float32Array(N * 3), sp = new Float32Array(N), ph = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * B3[0]; pos[i * 3 + 1] = Math.random() * B3[1]; pos[i * 3 + 2] = (Math.random() - 0.5) * B3[2]; sp[i] = 0.35 + Math.random() * 0.45; ph[i] = Math.random() * 6.28; }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  const op = o.opacity == null ? 0.9 : o.opacity;
  const mat = new T.PointsMaterial({ map: spriteTex(T, o.tex || 'snow'), color: o.color || '#ffffff', size: o.size || 0.07, sizeAttenuation: true, transparent: true, depthWrite: false, opacity: op });
  const p = new T.Points(geo, mat); p.name = 'lv:fall'; p.frustumCulled = false; p.userData.noPick = true; p.userData.noSnap = true; p.userData.facade = !!o.facade;
  p.position.set(C[0] + ((o.at && o.at[0]) || 0), C[1] + ((o.at && o.at[1]) || 0), C[2] + ((o.at && o.at[2]) || 0)); root.add(p);
  let rate = 1;
  return {
    pts: p, set rate(v) { rate = v; },
    update(dt, t, calm) {
      if (calm || !dt) return; const a = geo.attributes.position.array, k = dt * rate;
      for (let i = 0; i < N; i++) { let y = a[i * 3 + 1] - sp[i] * k; if (y < 0) y += B3[1]; a[i * 3 + 1] = y; a[i * 3] += Math.sin(t * 0.7 + ph[i]) * 0.12 * k; a[i * 3 + 2] += Math.cos(t * 0.5 + ph[i]) * 0.08 * k; }
      geo.attributes.position.needsUpdate = true; mat.opacity = op * Math.min(1, rate); p.visible = rate > 0.01;
    }
  };
}

/* —— 窗外／天窗的天空（白天淡藍漸層、夜裡深藍＋會閃的星星）；房間的 mats 用：emissive_sky: () => skyMat(T, …) —— */
export function skyMat(T, o = {}) {
  const U = { uN: { value: 0 }, uT: { value: 0 }, dA: { value: new T.Color(o.dayTop || '#8fc0ea') }, dB: { value: new T.Color(o.dayBot || '#e2eef8') }, nA: { value: new T.Color(o.nightTop || '#081230') }, nB: { value: new T.Color(o.nightBot || '#1c2c5a') }, uS: { value: o.stars == null ? 1 : o.stars } };
  const m = new T.ShaderMaterial({
    uniforms: U,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uN, uT, uS; uniform vec3 dA, dB, nA, nB; varying vec2 vU;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){ vec3 c = mix(mix(dB, dA, vU.y), mix(nB, nA, vU.y), uN);
        vec2 g = vU * vec2(26.0, 16.0), id = floor(g), f = fract(g) - 0.5; float r = h(id), s = 0.0;
        if (r > 0.86) { vec2 o = vec2(h(id + 3.1), h(id + 7.7)) - 0.5; float d = length(f - o * 0.6); s = smoothstep(0.09, 0.0, d) * (0.55 + 0.45 * sin(uT * (1.0 + r * 3.0) + r * 40.0)); }
        c += vec3(1.0, 0.95, 0.82) * s * uN * uS; gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`
  });
  m.userData.w3dKeep = true; (skyMat.all || (skyMat.all = new Set())).add(m);
  return m;
}
/** 每幀更新所有天空材質（夜晚、時間）。 */
export function skyTick(night, t) { if (skyMat.all) skyMat.all.forEach((m) => { m.uniforms.uN.value = night; m.uniforms.uT.value = t; }); }
