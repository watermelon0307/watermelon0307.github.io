/* WARMTH EATS 開箱與吃：撕開外賣袋封口貼紙 → 掀開透明餐蓋 → 一口一口吃。
   麵用夾的、湯用喝的、蛋糕從尖端吃、點哪裡就咬哪裡（看得到內餡）、小塊的一塊一塊拿、飲料戳膜後按住吸、攪拌讓分層混在一起。
   吃到哪裡存在餐點實例（warmth.eats.inv 的 st）裡，下次打開接著吃。 */
import { T, makeStage, buildDish, edible, MAT, lathe, superBox, mesh, disposeDeep } from './eats-3d.js';
import './eats-dishes.js';
import { TEX } from './eats-tex.js';
import { ITEM, REST, modelOf, SND } from './eats-data.js';
import * as S from './eats-store.js';
import { eat as chew, sfx } from './eats-sfx.js';

const GARNISH = new Set(['scallion', 'sesame', 'chili', 'sprinkles', 'shavings', 'drizzle', 'petals', 'lettuce', 'baran', 'lemon', 'mint', 'glow', 'sprouts']);
const SPOON = new Set(['pudding', 'jelly', 'scoop', 'snow', 'parfait', 'souffle', 'moonEgg', 'cone', 'creamTop', 'bibim', 'rice']);
const JIGGLE = new Set(['pudding', 'jelly', 'souffle', 'mochi', 'daifuku']);
const LIDDED = new Set(['bowl', 'plate', 'bento', 'pot', 'stone', 'board', 'tray']);

export function mountEat(host, x, cb = {}) {
  const it = S.itemOf(x), rest = REST[it.r] || { c1: '#7C6CFF', c2: '#FFE38A', c3: '#FFFFFF', en: 'DRINK LAB', s: '調飲實驗室' };
  const cv = document.createElement('canvas'); cv.className = 'eat-cv'; host.appendChild(cv);
  const st = makeStage(cv, { keep: true, shadow: 1024, shadowOp: 0.22 });
  const sv = Object.assign({ bites: {}, gone: [] }, x.st || {});
  const mOf = () => (it.custom ? JSON.parse(JSON.stringify(it.m)) : modelOf(it, x.sel));
  const m0 = mOf(), dl = (m0.L || []).find((l) => l[0] === 'drink'), isCup = m0.c === 'cup';
  const nd0 = (() => { const n = (m0.L || []).find((l) => l[0] === 'noodles'); return n ? (n[1].n || 16) : 0; })();
  const level0 = dl ? (dl[1].level == null ? 0.9 : dl[1].level) : 0;
  const ice0 = dl && dl[1].ice ? dl[1].ice.n : 0;
  let root = null, bag = null, lid = null, units = [], phase = x.unboxed ? (x.opened ? 'eat' : 'lid') : 'bag', alive = true, framed = false, saveT = 0, holdT = 0, tw = [], steam = null, W = 1, H = 1;
  if (isCup && phase === 'lid') phase = 'eat';

  // ---------------------------------------------------------------- 建模（每次狀態改變就照狀態重建）
  function stateOf() {
    const ice = x.place === 'fridge' ? ice0 : S.iceLeft(x, ice0);
    return { tip: sv.tip || 0, level: sv.level == null ? level0 : sv.level, mix: sv.mix, pierced: !!sv.pierced, ice: ice0 ? Math.min(ice, sv.ice == null ? ice0 : sv.ice) : undefined, balls: sv.balls };
  }
  function build() {
    if (root) { st.root.remove(root); disposeDeep(root); }
    const m = mOf(), cp = {};
    if (m.c === 'bowl' && sv.broth != null) cp.fill = Math.max(0.2, ((m.cp && m.cp.fill) || 0.8) * sv.broth);
    root = buildDish({ id: x.iid, m }, { state: stateOf(), cp, mods: (L) => L.map((l) => l[0] === 'noodles' && sv.noodles != null ? [l[0], Object.assign({}, l[1], { n: Math.max(0, sv.noodles) })] : l) });
    if (m.s) root.scale.setScalar(m.s);
    st.root.add(root);
    units = [];
    root.children.forEach((o) => {
      if (o.name === 'container') return;
      if (o.name === 'drink') { units.push({ key: 'drink', kind: 'drink', obj: o }); return; }
      const k = o.userData.k; if (!k) return;
      if (GARNISH.has(k)) { o.userData.garnish = 1; return; }
      const key = 'L' + o.userData.layer;
      if (k === 'noodles') { if (sv.noodles === 0) o.visible = false; units.push({ key, kind: 'noodles', obj: o, k }); return; }
      if (k === 'broth') { units.push({ key, kind: 'broth', obj: o, k }); return; }
      if (k === 'slice') { units.push({ key, kind: 'slice', obj: o, k }); return; }
      if (o.userData.pieces) { o.children.forEach((c, ci) => { if (c.userData.nofood) return; const pk = key + ':' + ci; if (sv.gone.includes(pk)) { c.visible = false; } units.push({ key: pk, kind: 'piece', obj: c, k }); }); return; }
      let inst = false; o.traverse((q) => { if (q.isInstancedMesh) inst = true; });
      if (sv.gone.includes(key)) o.visible = false;
      units.push({ key, kind: inst ? 'whole' : 'bite', obj: o, k });
    });
    // 咬痕：存在單元自己的座標，套到每個網格的幾何座標
    units.forEach((u) => { if (u.kind !== 'bite' && u.kind !== 'piece') return; const L = sv.bites[u.key]; if (!L || !L.length) return; applyBites(u, L); });
    if (bag) bag.visible = phase === 'bag';
    root.visible = phase !== 'bag';
    if (!framed) { st.orbit.theta = 0.5; st.orbit.phi = isCup ? 1.2 : 0.95; st.frame(phase === 'bag' && bag ? bag : root, 1.25); framed = true; }
    if (cb.progress) cb.progress(pct());
  }
  function prep(u) {
    if (u.ready) return; u.ready = 1;
    u.obj.traverse((q) => { if (!q.isMesh || q.isInstancedMesh) return; const ins = u.obj.userData.inside || (q.parent && q.parent.userData.inside) || '#F4E2C0'; q.material = Array.isArray(q.material) ? q.material.map((mm) => edible(mm.clone(), ins)) : edible(q.material.clone(), ins); });
  }
  function applyBites(u, L) {
    prep(u);
    const wp = new T.Vector3(), us = u.obj.getWorldScale(new T.Vector3()).x;
    u.obj.updateMatrixWorld(true);
    u.obj.traverse((q) => { if (!q.isMesh || q.isInstancedMesh) return; const mats = Array.isArray(q.material) ? q.material : [q.material]; const qs = q.getWorldScale(new T.Vector3()).x || 1;
      mats.forEach((mm) => { const U = mm.userData.eat; if (!U) return; U.uBiteN.value = Math.min(10, L.length); L.slice(-10).forEach((b, i) => { wp.set(b[0], b[1], b[2]); u.obj.localToWorld(wp); q.worldToLocal(wp); U.uBites.value[i].set(wp.x, wp.y, wp.z, b[3] * us / qs); }); }); });
  }

  // ---------------------------------------------------------------- 外賣袋與餐蓋
  function makeBag() {
    const pk = S.packOf(it.r, x.pack), front = MAT.paper('#fff', TEX.print(Object.assign({}, pk, { size: pk.size || 80 }))), kraft = MAT.paper('#D9BF94', TEX.noise('#DCC398', '#C9AA7A', 6, 3, 2));
    const g = new T.Group(), w = 3.2, h = 3.4, d = 2.0;
    const body = mesh(new T.BoxGeometry(w, h, d), [kraft, kraft, kraft, kraft, front, front]); body.position.y = h / 2; g.add(body);
    const fold = mesh(new T.BoxGeometry(w, 0.7, d * 0.5), kraft); fold.position.set(0, h + 0.1, d * 0.12); fold.rotation.x = 0.9; g.add(fold); g.userData.fold = fold;
    const seal = mesh(new T.CylinderGeometry(0.42, 0.42, 0.02, 40), [MAT.paper(rest.c2), MAT.paper('#fff', TEX.print({ bg: rest.c1, mark: rest.en.split(' ')[0], ink: rest.c3 === '#FFFFFF' ? '#FFFFFF' : rest.c2, size: 48, sub: '' })), MAT.paper(rest.c2)]);
    seal.rotation.x = Math.PI / 2; seal.position.set(0, h - 0.1, d / 2 + 0.03); seal.name = 'seal'; g.add(seal);
    const tag = mesh(new T.PlaneGeometry(1.5, 0.5), MAT.paper('#fff', TEX.print({ bg: '#FFFFFF', mark: '虛擬外賣', ink: '#2F2420', size: 40, sub: '#' + x.iid.slice(-5) }))); tag.position.set(0.6, 0.65, d / 2 + 0.01); g.add(tag);
    return g;
  }
  function makeLid() {
    const box = new T.Box3().setFromObject(root), sz = box.getSize(new T.Vector3()), r = Math.max(sz.x, sz.z) * 0.55, h = Math.max(0.9, sz.y * 1.05);
    const l = mesh(lathe([[r, 0], [r * 1.02, 0.08], [r * 0.98, h * 0.35], [r * 0.8, h * 0.8], [r * 0.4, h * 1.02], [0, h * 1.06]], 48), MAT.glass('#F4FAFF', 0.2)); l.renderOrder = 6; l.castShadow = false; l.position.y = box.min.y; l.name = 'lid';
    return l;
  }
  { const r0 = host.getBoundingClientRect(); st.resize(Math.max(1, r0.width), Math.max(1, r0.height)); }
  if (phase === 'bag') { bag = makeBag(); st.root.add(bag); }
  build();
  if (phase === 'lid' && LIDDED.has(m0.c)) { lid = makeLid(); st.root.add(lid); } else if (phase === 'lid') phase = 'eat';

  // ---------------------------------------------------------------- 熱氣
  function makeSteam() {
    const tex = new T.CanvasTexture((() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c; })());
    const grp = new T.Group(); for (let i = 0; i < 9; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 })); s.userData.ph = i / 9; s.scale.setScalar(1.2); grp.add(s); } return grp;
  }
  function steamOn() { const t = S.tempNow(x); if (t > 42 && !steam) { steam = makeSteam(); st.root.add(steam); } if (t <= 42 && steam) { st.root.remove(steam); steam = null; } }
  steamOn();

  // ---------------------------------------------------------------- 進度
  function uProg(u) {
    if (u.kind === 'piece' || u.kind === 'whole') return sv.gone.includes(u.key) ? 1 : 0;
    if (u.kind === 'bite') return sv.gone.includes(u.key) ? 1 : Math.min(0.9, ((sv.bites[u.key] || []).length) / 6);
    if (u.kind === 'noodles') return nd0 ? 1 - Math.max(0, sv.noodles == null ? nd0 : sv.noodles) / nd0 : 1;
    if (u.kind === 'broth') return sv.broth == null ? 0 : Math.min(1, (1 - sv.broth) / 0.75);
    if (u.kind === 'slice') return Math.min(1, (sv.tip || 0) / 1.55);
    if (u.kind === 'drink') return level0 ? 1 - Math.max(0, sv.level == null ? level0 : sv.level) / level0 : 1;
    return 0;
  }
  function pct() { if (!units.length) return 1; return units.reduce((a, u) => a + uProg(u), 0) / units.length; }
  function save() { clearTimeout(saveT); saveT = setTimeout(() => { const p = pct(); x.st = sv; x.pct = p; S.saveInst(x.iid, { st: sv, pct: p, opened: phase === 'eat' ? 1 : x.opened || 0, unboxed: phase !== 'bag' ? 1 : 0 }); }, 300); }
  function after() { if (cb.progress) cb.progress(pct()); save(); if (pct() >= 0.985 && !sv.done) { sv.done = 1; save(); setTimeout(() => cb.done && cb.done(), 500); } }
  function firstBite() { if (!sv.noted) { sv.noted = 1; S.noteEaten(x.id, x.sel, it.custom ? { n: it.n, m: it.m } : null); } }

  // ---------------------------------------------------------------- 動作
  const anim = (dur, fn, end) => tw.push({ t0: performance.now(), dur, fn, end });
  function tearBag() {
    if (!bag) return; sfx.tear(); const fold = bag.userData.fold, seal = bag.getObjectByName('seal');
    anim(260, (k) => { seal.scale.setScalar(1 - k); }, () => { sfx.rustle(); });
    anim(900, (k) => { fold.rotation.x = 0.9 - 1.9 * k; bag.position.y = -k * k * 4; bag.traverse((q) => { if (q.material) (Array.isArray(q.material) ? q.material : [q.material]).forEach((mm) => { mm.transparent = true; mm.opacity = 1 - k; }); }); },
      () => { st.root.remove(bag); disposeDeep(bag); bag = null; phase = LIDDED.has(m0.c) && !isCup ? 'lid' : 'eat'; root.visible = true; anim(420, (k) => root.scale.setScalar((m0.s || 1) * (0.85 + 0.15 * k)), () => root.scale.setScalar(m0.s || 1)); if (phase === 'lid') { lid = makeLid(); st.root.add(lid); } st.frame(root, 1.18); save(); if (cb.phase) cb.phase(phase); });
  }
  function popLid() { if (!lid) return; sfx.pop(); const l = lid; lid = null; anim(650, (k) => { l.position.y += 0.12; l.rotation.z = k * 0.6; l.material.opacity = 0.2 * (1 - k); }, () => { st.root.remove(l); disposeDeep(l); }); phase = 'eat'; save(); if (cb.phase) cb.phase(phase); }
  function piece(u) {
    const o = u.obj, p0 = o.position.clone(), s0 = o.scale.clone(); chew(SND[u.k] || 'soft'); firstBite();
    sv.gone.push(u.key); anim(420, (k) => { o.position.y = p0.y + k * 1.2; o.scale.copy(s0).multiplyScalar(1 - k * 0.9); }, () => { o.visible = false; o.position.copy(p0); o.scale.copy(s0); });
    after();
  }
  function bite(u, hit) {
    firstBite();
    if (JIGGLE.has(u.k)) wobble(u.obj);
    const L = sv.bites[u.key] || (sv.bites[u.key] = []);
    const box = new T.Box3().setFromObject(u.obj), rad = box.getBoundingSphere(new T.Sphere()).radius;
    const lp = u.obj.worldToLocal(hit.point.clone()), us = u.obj.getWorldScale(new T.Vector3()).x || 1, r = Math.max(0.16, rad * (SPOON.has(u.k) ? 0.32 : 0.28)) / us;
    L.push([+lp.x.toFixed(3), +lp.y.toFixed(3), +lp.z.toFixed(3), +r.toFixed(3)]);
    chew(SND[u.k] || (SPOON.has(u.k) ? 'soft' : 'soft')); if (SPOON.has(u.k)) sfx.clink();
    if (L.length >= 8) { sv.gone.push(u.key); anim(300, (k) => u.obj.scale.setScalar(1 - k * 0.98), () => { u.obj.visible = false; }); }
    else applyBites(u, L);
    after();
  }
  function wobble(o) { const s0 = o.scale.clone(); chew('jiggle'); anim(700, (k) => { const w = Math.sin(k * Math.PI * 5) * (1 - k) * 0.12; o.scale.set(s0.x * (1 + w * 0.5), s0.y * (1 - w), s0.z * (1 + w * 0.5)); }, () => o.scale.copy(s0)); }
  function noodles(u) {
    const o = u.obj, y0 = o.position.y; firstBite(); sfx.clink();
    anim(380, (k) => { o.position.y = y0 + Math.sin(k * Math.PI / 2) * 1.6; }, () => { chew('slurp'); sv.noodles = Math.max(0, (sv.noodles == null ? nd0 : sv.noodles) - 4); anim(260, (k) => { o.position.y = y0 + (1 - k) * 1.6; }, () => { build(); after(); }); });
  }
  function sipBroth() { firstBite(); sfx.clink(); chew('sip'); sv.broth = Math.max(0.25, (sv.broth == null ? 1 : sv.broth) - 0.12); build(); after(); }
  function cake() { firstBite(); chew('soft'); sfx.clink(); sv.tip = Math.min(1.56, (sv.tip || 0) + 0.26); if (sv.tip >= 1.55) { const u = units.find((q) => q.kind === 'slice'); if (u) sv.gone.push(u.key); } build(); after(); }
  function sip(amount = 0.06) {
    const d = dl && dl[1]; if (!d) return;
    if (d.lid === 'film' && !sv.pierced) { sv.pierced = 1; sfx.pierce(); build(); save(); return; }
    firstBite(); const lv = sv.level == null ? level0 : sv.level; if (lv <= 0.02) return;
    sv.level = Math.max(0, +(lv - amount).toFixed(3)); chew('sip');
    const bl = d.balls || (d.pearls ? [d.pearls] : []); if (bl.length && Math.random() < 0.6) { sv.balls = (sv.balls || bl.map((b) => b.n)).map((n, i) => Math.max(0, n - (i === 0 ? 2 : 1))); }
    if (sv.level < 0.15 && ice0) sv.ice = Math.min(sv.ice == null ? ice0 : sv.ice, Math.ceil(ice0 * sv.level / 0.15));
    build(); after();
  }
  function stir() { if (!dl) return; sv.mix = Math.min(1, (sv.mix == null ? (dl[1].mix || 0.15) : sv.mix) + 0.3); if (ice0) sfx.ice(); else sfx.stir(); const d = root.getObjectByName('drink'); if (d) wobble(d); setTimeout(() => { build(); save(); }, 360); }

  // ---------------------------------------------------------------- 指標：拖曳旋轉、點一下吃、按住吸
  const ray = new T.Raycaster(), pt = new T.Vector2(); let down = null, moved = 0;
  function pick(e) {
    const r = cv.getBoundingClientRect(); pt.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(pt, st.cam);
    if (phase === 'bag' && bag) { const h = ray.intersectObject(bag, true)[0]; return h ? { bag: true } : null; }
    if (phase === 'lid' && lid) { const h = ray.intersectObject(lid, true)[0]; return h ? { lid: true } : { lid: true }; }
    const vis = []; units.forEach((u) => { if (u.obj.visible && !sv.gone.includes(u.key)) vis.push(u.obj); });
    const hits = ray.intersectObjects(vis, true).filter((h) => h.object.visible && !(h.object.material && h.object.material.opacity === 0));
    for (const h of hits) { const u = units.find((q) => { let n = h.object; while (n) { if (n === q.obj) return true; n = n.parent; } return false; }); if (u) return { u, h }; }
    if (isCup) { const c = ray.intersectObject(root, true)[0]; if (c) return { u: units.find((q) => q.kind === 'drink'), h: c }; }
    return null;
  }
  function act(p) {
    if (!p) return;
    if (p.bag) return tearBag();
    if (p.lid) return popLid();
    const u = p.u; if (!u) return;
    if (u.kind === 'piece' || u.kind === 'whole') return piece(u);
    if (u.kind === 'noodles') return noodles(u);
    if (u.kind === 'broth') return sipBroth();
    if (u.kind === 'slice') return cake();
    if (u.kind === 'drink') return sip();
    return bite(u, p.h);
  }
  cv.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, th: st.orbit.theta, ph: st.orbit.phi, t: Date.now() }; moved = 0; cv.setPointerCapture(e.pointerId);
    if (isCup && phase === 'eat') { const p = pick(e); if (p && p.u && p.u.kind === 'drink' && (sv.pierced || !(dl && dl[1].lid === 'film'))) { clearInterval(holdT); holdT = setInterval(() => { if (moved < 8) sip(0.035); }, 260); } } });
  cv.addEventListener('pointermove', (e) => { if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; moved = Math.max(moved, Math.hypot(dx, dy)); if (moved > 8) { clearInterval(holdT); st.orbit.theta = down.th - dx * 0.008; st.orbit.phi = Math.max(0.35, Math.min(1.45, down.ph - dy * 0.006)); } });
  const up = (e) => { if (!down) return; const quick = Date.now() - down.t < 450; clearInterval(holdT); if (moved < 8 && quick) act(pick(e)); down = null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { clearInterval(holdT); down = null; });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); st.orbit.dist = Math.max(4, Math.min(40, st.orbit.dist * (e.deltaY > 0 ? 1.08 : 0.93))); }, { passive: false });

  // ---------------------------------------------------------------- 畫面迴圈
  function resize() { const r = host.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height); st.resize(W, H); cv.style.width = W + 'px'; cv.style.height = H + 'px'; }
  const ro = new ResizeObserver(resize); ro.observe(host); resize();
  let raf = 0, lastT = performance.now();
  function loop(now) {
    if (!alive) return; raf = requestAnimationFrame(loop);
    tw = tw.filter((a) => { const k = Math.min(1, (now - a.t0) / a.dur); a.fn(k); if (k >= 1) { if (a.end) a.end(); return false; } return true; });
    if (steam && root) { const box = new T.Box3().setFromObject(root), c = box.getCenter(new T.Vector3()); steam.children.forEach((s, i) => { const ph = ((now / 2600) + s.userData.ph) % 1; s.position.set(c.x + Math.sin(i * 2.1 + ph * 3) * 0.5, box.max.y + ph * 2.2, c.z + Math.cos(i * 1.7) * 0.4); s.material.opacity = Math.sin(ph * Math.PI) * 0.5; s.scale.setScalar(0.8 + ph * 1.4); }); }
    const fl = root && root.getObjectByName('flame'); if (fl) fl.scale.set(1, 1.7 + Math.sin(now / 90) * 0.25, 1);
    if (!down && !tw.length && phase !== 'bag' && cb.autoSpin) st.orbit.theta += (now - lastT) * 0.00008;
    lastT = now; st.render();
  }
  raf = requestAnimationFrame(loop);
  const tempT = setInterval(steamOn, 15000);

  return {
    get phase() { return phase; }, pct, isCup, hasStir: !!dl,
    next() { if (phase === 'bag') return tearBag(); if (phase === 'lid') return popLid(); const u = units.find((q) => uProg(q) < 0.98 && q.obj.visible); if (!u) return; if (u.kind === 'drink') return sip(); if (u.kind === 'noodles') return noodles(u); if (u.kind === 'broth') return sipBroth(); if (u.kind === 'slice') return cake(); if (u.kind === 'piece' || u.kind === 'whole') return piece(u); const c = new T.Box3().setFromObject(u.obj).getCenter(new T.Vector3()), top = new T.Box3().setFromObject(u.obj).max.y; return bite(u, { point: new T.Vector3(c.x, top - 0.05, c.z) }); },
    sip: () => sip(0.08), stir,
    photo() { sfx.shutter(); st.render(); return new Promise((res) => cv.toBlob((b) => res(b), 'image/png')); },
    reset() { st.orbit.theta = 0.5; st.orbit.phi = isCup ? 1.2 : 0.95; st.frame(root, 1.18); },
    dispose() { alive = false; cancelAnimationFrame(raf); clearInterval(holdT); clearInterval(tempT); ro.disconnect(); clearTimeout(saveT); const p = pct(); S.saveInst(x.iid, { st: sv, pct: p, opened: phase === 'eat' ? 1 : x.opened || 0, unboxed: phase !== 'bag' ? 1 : 0 }); st.dispose(); cv.remove(); }
  };
}
