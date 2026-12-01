/* WARMTH 3D SPACE · 深海夢遊的房間外面：海底（沙地、珊瑚、礁石、海草）、光柱、浮游微粒、魚群與水母。
   房間像一個放在海底的玻璃微縮屋，從觀景窗與舷窗看出去就是這裡。珊瑚礁石魚群都是 InstancedMesh；魚群在 CPU 裡畫圈游。 */
const rngf = (s) => { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** 把一個載入好的模型（可能多個 mesh）做成一組 InstancedMesh。mats＝每份的 Matrix4；回傳 { group, metas:[InstancedMesh] }。 */
export function instanced(T, model, mats, colors) {
  const group = new T.Group(), ims = [];
  model.updateMatrixWorld(true);
  const m = new T.Matrix4();
  model.traverse((o) => {
    if (!o.isMesh) return;
    const im = new T.InstancedMesh(o.geometry, o.material, mats.length);
    mats.forEach((mm, i) => { m.multiplyMatrices(mm, o.matrixWorld); im.setMatrixAt(i, m); if (colors) im.setColorAt(i, colors[i % colors.length]); });
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = false; im.receiveShadow = false; im.frustumCulled = false; im.userData.base = o;
    group.add(im); ims.push(im);
  });
  return { group, ims };
}

export async function buildSea(ctx, ld, baker) {
  const { W3D, T } = ctx, Q = W3D.Q, R = rngf(4242), dens = Math.max(0.5, Q.density);
  const g = new T.Group(); g.name = 'sea'; g.userData.noPick = true; ctx.scene.add(g);
  const night = { v: 0 };

  // —— 背景漸層球 —— //
  const bgU = { uTop: { value: new T.Color('#2fb2dc') }, uMid: { value: new T.Color('#0b4a8c') }, uBot: { value: new T.Color('#021634') }, uFlash: { value: 0 } };
  const bg = new T.Mesh(new T.SphereGeometry(150, 32, 20), new T.ShaderMaterial({
    uniforms: bgU, side: T.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vW; void main(){ vW = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 uTop,uMid,uBot; uniform float uFlash; varying vec3 vW; void main(){ float h = vW.y; vec3 c = mix(uBot,uMid,smoothstep(-0.7,0.0,h)); c = mix(c,uTop,smoothstep(0.02,0.85,h)); c += uFlash*vec3(0.5,0.65,0.8)*smoothstep(-0.2,0.8,h); gl_FragColor = vec4(c,1.0); }'
  }));
  bg.renderOrder = -10; bg.userData.noPick = true; bg.userData.noReflect = true; g.add(bg);

  // —— 海底沙地 —— //
  const seg = Q.tier === 'low' ? 64 : 110, sg = new T.CircleGeometry(80, seg, 0, Math.PI * 2); sg.rotateX(-Math.PI / 2);
  const pa = sg.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i), z = pa.getZ(i), r = Math.hypot(x, z), flat = W3D.util.sstep(5.8, 11, r);
    pa.setY(i, -0.3 + flat * (Math.sin(x * 0.21 + 1.3) * 0.5 + Math.sin(z * 0.17) * 0.5 + Math.sin((x + z) * 0.4) * 0.22) * 0.55);
  }
  sg.computeVertexNormals();
  const sandMat = new T.MeshStandardMaterial({ color: '#1f4574', roughness: 0.96, metalness: 0 });
  const sand = new T.Mesh(sg, sandMat); sand.receiveShadow = true; sand.userData.noPick = true; g.add(sand);
  const caus = W3D.fx.caustics(60, { color: '#7fd0ff', scale: 36, speed: 0.5, intensity: 0.07 }); caus.position.y = -0.2; caus.userData.noPick = true; g.add(caus);

  // —— 珊瑚、礁石、貝扇 —— //
  const place = (n, rmin, rmax, sMin, sMax, tilt) => {
    const ms = [], q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), s = new T.Vector3(), m = new T.Matrix4();
    let guard = 0;
    while (ms.length < n && guard++ < n * 30) {
      const a = R() * Math.PI * 2, r = rmin + R() * (rmax - rmin), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.abs(x) < 5.4 && Math.abs(z) < 4.7) continue;
      const y = (() => { const rr = Math.hypot(x, z), fl = W3D.util.sstep(5.8, 11, rr); return -0.3 + fl * (Math.sin(x * 0.21 + 1.3) * 0.5 + Math.sin(z * 0.17) * 0.5 + Math.sin((x + z) * 0.4) * 0.22) * 0.55 - 0.04; })();
      const k = sMin + R() * (sMax - sMin); e.set((R() - 0.5) * tilt, R() * 6.28, (R() - 0.5) * tilt); q.setFromEuler(e); p.set(x, y, z); s.set(k, k * (0.85 + R() * 0.4), k);
      ms.push(m.clone().compose(p, q, s));
    }
    return ms;
  };
  const C = (h) => new T.Color(h);
  const decor = [
    ['coral_branch', place(Math.round(30 * dens), 5.5, 22, 1.2, 2.8, 0.3), [C('#ff7f73'), C('#ff9b8a'), C('#ff6fa0'), C('#ffb36b'), C('#e86ad0')]],
    ['coral_tube', place(Math.round(18 * dens), 5.5, 20, 1.3, 2.4, 0.2), [C('#2bb5ad'), C('#46d3c6'), C('#5aa8ff'), C('#9a7bff')]],
    ['coral_brain', place(Math.round(12 * dens), 5.5, 18, 1.4, 3, 0.1), [C('#e6d3ac'), C('#f0b79a'), C('#c9d98a')]],
    ['rock', place(Math.round(14 * dens), 6, 26, 1.6, 4.2, 0.2), [C('#4b6c8c'), C('#3d5a7a'), C('#587a9a')]],
    ['shellfan', place(Math.round(8 * dens), 5.5, 15, 1.4, 2.4, 0.1), [C('#ffffff'), C('#ffd9ec'), C('#d9ecff')]]
  ];
  const decorGroups = [];
  for (const [name, ms, cols] of decor) {
    if (!ms.length) continue;
    const mdl = await ld(name); const inst = instanced(T, mdl, ms, cols); inst.group.userData.noPick = true; g.add(inst.group); decorGroups.push(inst.group);
  }
  // 珊瑚、礁石、貝殼都不會動：壓成一個頂點色 mesh（五種各一個 draw call → 一個）
  if (baker && decorGroups.length) { const all = []; decorGroups.forEach((gr) => gr.children.forEach((c) => all.push(c))); const fm = baker.flatten(g, all, { name: 'reef', receive: false }); if (fm) { fm.frustumCulled = false; decorGroups.forEach((gr) => g.remove(gr)); decorGroups.length = 0; } }

  // —— 海草（會搖） —— //
  const kn = Math.round(80 * dens), kg = new T.PlaneGeometry(0.34, 3.2, 1, 7); kg.translate(0, 1.6, 0);
  const taper = kg.attributes.position; for (let i = 0; i < taper.count; i++) { const y = taper.getY(i) / 3.2; taper.setX(i, taper.getX(i) * (1 - y * 0.85)); }
  const kmat = new T.MeshStandardMaterial({ color: '#2a9d8f', roughness: 0.6, side: T.DoubleSide, emissive: '#0a3a40', emissiveIntensity: 0.5 });
  const kU = { value: 0 };
  kmat.onBeforeCompile = (sh) => { sh.uniforms.uKT = kU; sh.vertexShader = 'uniform float uKT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    float sw = position.y*position.y*0.045; float ph = instanceMatrix[3].x*0.6 + instanceMatrix[3].z*0.4;
    transformed.x += sin(uKT*1.25+ph+position.y*0.9)*sw; transformed.z += cos(uKT*0.9+ph*1.3+position.y*0.7)*sw*0.7;`); };
  const kelp = new T.InstancedMesh(kg, kmat, kn); kelp.frustumCulled = false; kelp.userData.noPick = true;
  { const q = new T.Quaternion(), e = new T.Euler(), m = new T.Matrix4(), p = new T.Vector3(), s = new T.Vector3(), col = new T.Color(); let i = 0, guard = 0;
    while (i < kn && guard++ < kn * 40) { const a = R() * 6.28, r = 5.4 + R() * 14, x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.abs(x) < 5.2 && Math.abs(z) < 4.6) continue;
      e.set(0, R() * 6.28, 0); q.setFromEuler(e); const k = 0.7 + R() * 1.4; p.set(x, -0.35, z); s.set(1, k, 1); m.compose(p, q, s); kelp.setMatrixAt(i, m); col.set(R() < 0.6 ? '#2a9d8f' : R() < 0.5 ? '#3fb27f' : '#1f7f8f'); kelp.setColorAt(i, col); i++; }
    kelp.count = i; }
  g.add(kelp);

  // —— 光柱與浮游微粒 —— //
  const shafts = [];
  const nSh = Q.tier === 'low' ? 2 : 3;
  for (let i = 0; i < nSh; i++) {
    const sh = W3D.fx.lightShaft({ length: 26, radius: 3.2 + R() * 2, top: 0.5, color: '#9fe0ff', intensity: 0.1 });
    const a = i / nSh * 6.28 + 0.6, r = 8 + R() * 6;
    sh.position.set(Math.cos(a) * r - 4, 20, Math.sin(a) * r - 6); sh.lookAt(sh.position.x + 4, 0, sh.position.z + 3); sh.rotateX(-Math.PI / 2); sh.userData.noPick = true; sh.userData.noReflect = true;
    sh.userData.ph = R() * 6; g.add(sh); shafts.push(sh);
  }
  const dust = W3D.fx.dust(Math.round(420 * dens), [44, 18, 44], { color: '#cfeaff', size: 0.045, opacity: 0.42 }); dust.position.set(0, 7, 0); dust.userData.noPick = true; g.add(dust);

  // —— 魚群 —— //
  const schools = [];
  const EXTRA = [5, 3, 4];                                      // 水族箱裡的魚也用同一組 InstancedMesh（少三組 draw call）
  let si = 0;
  for (const [name, n, rr, hh, sc] of [['fish_a', Math.round(16 * dens), [7.5, 17], [0.8, 6.5], [0.55, 1.0]], ['fish_b', Math.round(12 * dens), [8.5, 19], [1.2, 7.5], [0.7, 1.2]], ['fish_c', Math.round(10 * dens), [6.5, 15], [0.6, 5], [0.5, 0.9]]]) {
    const mdl = await ld(name), ms = []; for (let i = 0; i < n + EXTRA[si]; i++) { const z = new T.Matrix4(); z.makeScale(0.0001, 0.0001, 0.0001); ms.push(z); } si++;
    const inst = instanced(T, mdl, ms); inst.group.userData.noPick = true; g.add(inst.group);
    const ps = []; for (let i = 0; i < n; i++) ps.push({ r: rr[0] + R() * (rr[1] - rr[0]), y: hh[0] + R() * (hh[1] - hh[0]), w: (0.05 + R() * 0.1) * (R() < 0.5 ? -1 : 1), a: R() * 6.28, e: 0.7 + R() * 0.5, bob: 0.3 + R() * 0.9, bp: R() * 6, s: sc[0] + R() * (sc[1] - sc[0]), wig: R() * 6, cx: (R() - 0.5) * 4, cz: (R() - 0.5) * 4 });
    schools.push({ inst, ps, n });
  }
  const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _p = new T.Vector3(), _s = new T.Vector3();
  function swim(dt, t) {
    for (const sc of schools) {
      sc.ps.forEach((f, i) => {
        f.a += f.w * dt; const x = f.cx + Math.cos(f.a) * f.r, z = f.cz + Math.sin(f.a) * f.r * f.e, y = f.y + Math.sin(t * 0.3 + f.bp) * f.bob;
        const dx = -Math.sin(f.a) * f.r * Math.sign(f.w), dz = Math.cos(f.a) * f.r * f.e * Math.sign(f.w), psi = Math.atan2(-dz, dx) + Math.sin(t * 5 + f.wig) * 0.1;
        _e.set(Math.sin(t * 5 + f.wig) * 0.05, psi, Math.cos(t * 0.3 + f.bp) * 0.06); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(f.s, f.s, f.s); _m.compose(_p, _q, _s);
        sc.inst.ims.forEach((im) => { const o = im.userData.base; const mm = new T.Matrix4().multiplyMatrices(_m, o.matrixWorld); im.setMatrixAt(i, mm); });
      });
      sc.inst.ims.forEach((im) => { im.instanceMatrix.needsUpdate = true; });
    }
  }

  // —— 外面的大水母 —— //
  const jellies = [];
  for (let i = 0; i < (Q.tier === 'low' ? 1 : Q.tier === 'mid' ? 2 : 3); i++) {
    const mdl = await ld('jelly'), s = 1.4 + R() * 1.4, a = R() * 6.28, r = 7 + R() * 8;
    mdl.scale.setScalar(s); mdl.position.set(Math.cos(a) * r, 2.5 + R() * 5, Math.sin(a) * r - 3); mdl.userData.noPick = true; mdl.traverse((o) => { o.castShadow = false; }); g.add(mdl);
    jellies.push({ g: mdl, bell: mdl.getObjectByName('SM_Jelly_bell'), tent: mdl.getObjectByName('SM_Jelly_tentacles'), core: mdl.getObjectByName('SM_Jelly_core'), s, ph: R() * 6, a, r, w: 0.01 + R() * 0.02, y0: mdl.position.y });
  }
  const SKY = { day: { top: '#2aa3d4', mid: '#093f7c', bot: '#031a3c', fog: '#08356a' }, night: { top: '#0d2e60', mid: '#06173a', bot: '#020b1e', fog: '#05122c' } };
  const cT = new T.Color(), cM = new T.Color(), cB = new T.Color(), cF = new T.Color();
  return {
    group: g, caus, fogColor: cF, schools, jellies, bgU, decorGroups,
    update(dt, t, env, wx) {
      swim(dt, t); kU.value = t;
      const n = env.night, d = wx ? wx.dark : 0;
      cT.set(SKY.day.top).lerp(new T.Color(SKY.night.top), n).multiplyScalar(1 - d * 0.5); cM.set(SKY.day.mid).lerp(new T.Color(SKY.night.mid), n).multiplyScalar(1 - d * 0.45); cB.set(SKY.day.bot).lerp(new T.Color(SKY.night.bot), n);
      cF.set(SKY.day.fog).lerp(new T.Color(SKY.night.fog), n).multiplyScalar(1 - d * 0.5);
      bgU.uTop.value.copy(cT); bgU.uMid.value.copy(cM); bgU.uBot.value.copy(cB); bgU.uFlash.value = wx ? wx.flash * 0.7 : 0;
      shafts.forEach((s) => { s.visible = n < 0.9; const m = s.material; if (m && m.uniforms && m.uniforms.uK) m.uniforms.uK.value = 0.1 * (1 - n) * (1 - (wx ? wx.dark : 0)) * (0.75 + 0.25 * Math.sin(t * 0.4 + s.userData.ph)); });
      jellies.forEach((j) => { const p = Math.sin(t * 1.4 + j.ph); j.a += j.w * dt; j.g.position.x = Math.cos(j.a) * j.r; j.g.position.z = Math.sin(j.a) * j.r - 3; j.g.position.y = j.y0 + Math.sin(t * 0.35 + j.ph) * 1.2;
        if (j.bell) { j.bell.scale.set(1 - p * 0.07, 1 + p * 0.1, 1 - p * 0.07); } if (j.tent) { j.tent.rotation.z = Math.sin(t * 0.9 + j.ph) * 0.08; j.tent.rotation.x = Math.cos(t * 0.8 + j.ph) * 0.06; j.tent.scale.y = 1 + p * 0.06; } });
    },
    dispose() { ctx.scene.remove(g); W3D.disposeTree(g); }
  };
}
