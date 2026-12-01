/* WARMTH 3D SPACE · 蒸汽夢境 Vapor Dream（對應開場主題「蒸汽夢境」vapor）。
   一間虹彩玻璃亭：玻璃牆與鉻框、珍珠白烤漆與絲絨、拋光地板；窗外是粉紫薄荷的漸層天空與漂浮的珍珠球、鉻環。
   家具與建築是 Blender 做的 GLB（tools/blender/space/vapor），組裝在 space-kit.js；這裡放材質、窗外、主角（流體雕塑、懸浮雕塑、稜鏡）與專屬互動：
   觸碰流體、旋轉雕塑、改變光線折射、切換空間色彩。介面同 space-room-ocean.js 檔頭。 */
import { buildRoom } from './space-kit.js';
import { makeSky, makeHalo, ring, drift, glow, dotMap } from './space-sky.js';

const PI = Math.PI;
const WALLS = [
  { id: 'lilac', name: '薰衣草', css: '#a994e0' }, { id: 'pearl', name: '珍珠白', css: '#e6e0f2' }, { id: 'peach', name: '蜜桃', css: '#f0aca8' }, { id: 'mint', name: '薄荷', css: '#8edcc2' }, { id: 'sky', name: '天空', css: '#98c0f0' }
];
const FLOORS = [
  { id: 'pearl', name: '暮光珍珠', css: '#9c8cd2', make: (W) => W.mat.marble({ tone: 'white', polish: 0.95, repeat: [1.6, 1.3], color: '#9c8cd2' }) },
  { id: 'rose', name: '玫瑰石', css: '#f0c0d0', make: (W) => W.mat.marble({ tone: 'rose', polish: 0.95, repeat: [1.6, 1.3] }) },
  { id: 'mint', name: '薄荷石', css: '#a8e0c8', make: (W) => W.mat.marble({ tone: 'green', polish: 0.95, repeat: [1.6, 1.3] }) },
  { id: 'mirror', name: '鏡面黑', css: '#20202a', make: (W) => W.mat.blackStone({ polish: 1, repeat: [4, 4] }) }
];
const FRAMES = [
  { id: 'chrome', name: '鉻銀', css: '#eef1f5' }, { id: 'rose', name: '玫瑰金屬', css: '#f0b8c0' }, { id: 'champ', name: '香檳', css: '#e8d8b0' }, { id: 'sky', name: '冰藍', css: '#b8d8ff' }
];
const MOODS = [
  { id: 'candy', name: '糖果粉紫', css: '#d8a0ff', day: ['#a888e8', '#f0a8e0', '#ffe0f0'], night: ['#120a2a', '#2a1450', '#5a2a78'], halo: ['#f0c8f8', '#6a4a98'], fill: '#e8d0ff', fog: '#d8b8f0' },
  { id: 'mint', name: '薄荷汽水', css: '#80f0d0', day: ['#58c8d8', '#a8f0e0', '#f0fff4'], night: ['#082028', '#103a44', '#1a6a6a'], halo: ['#c0f8e8', '#3a8a80'], fill: '#c8fff0', fog: '#a0e8d8' },
  { id: 'sunset', name: '日落蜜桃', css: '#ffa080', day: ['#e87aa0', '#ffb090', '#fff0d0'], night: ['#240c20', '#4a1a38', '#8a3a50'], halo: ['#ffd0b0', '#9a5a70'], fill: '#ffe0d0', fog: '#f0b0a0' },
  { id: 'aurora', name: '極光', css: '#80c8ff', day: ['#6890f0', '#a8c8ff', '#f0e8ff'], night: ['#04081c', '#0c2050', '#1a5a7a'], halo: ['#b8d8ff', '#3a5a9a'], fill: '#d0e8ff', fog: '#a0c0f0' }
];

const CFG = {
  id: 'vapor', dir: 'vapor', glbs: ['fluid', 'sculpt'],
  env: 'studio', envIntensity: 0.85, exposure: 0.98, exposureNight: 0.2, envNight: 0.8, ringCol: '#f0e0ff', puffCol: '#f0e0ff', starCol: '#f0e0ff', mirrorGlow: '#fff0ff', roofTint: '#f0e0ff', roofRib: '#eef1f5',
  clothCols: ['#d8a0ff', '#80f0d0', '#ffd0e0', '#a0c8ff', '#fff0c0', '#ffb0a0'], foodCols: ['#ff9ac8', '#fff', '#80f0d0', '#c8b0ff'],
  fog: { day: '#d8b8f0', night: '#140a2a', d: 0.008, dn: 0.008 },
  light: {
    fill: 0.75, sun: 1.8, spot: 14, sunDay: '#fff0f8', sunNight: '#9a88ff', sunNightK: 0.3, fillNight: 0.7, nbDay: 0.9, nbNight: 1.0,
    fillCfg: { sky: '#e0d0ff', ground: '#6a5a98', intensity: 0.75 }, sunCfg: { color: '#fff4ff', intensity: 1.8 }, spotCfg: { color: '#ffe8ff', intensity: 20, angle: 0.5 },
    points: {
      fluid: { pos: [2.75, 1.6, 0.05], color: '#ff9ae0', intensity: 5, distance: 6, base: 4.6 },
      prism: { pos: [0.9, 1.2, 0.35], color: '#9ae8ff', intensity: 3, distance: 4, base: 2.6 },
      desk: { pos: [-3.0, 1.45, -0.6], color: '#e0d0ff', intensity: 3, distance: 5, base: 3 },
      vanity: { pos: [-3.0, 1.5, 2.4], color: '#ffd8f0', intensity: 3, distance: 4.5, base: 2.8 },
      cab: { pos: [3.1, 2.0, -2.3], color: '#d0f0ff', intensity: 2.5, distance: 3.5, base: 2.4 }
    },
    prio: ['fluid', 'prism', 'cab', 'vanity', 'desk']
  },
  decor: { wall: WALLS, floor: FLOORS, frame: FRAMES, extra: MOODS },
  decorMats: { wall: ['lacquer_pearl'], frame: ['chrome'], floor: ['marble_pearl'] },
  screen: {
    name: '蒸汽夢境', bg: ['#6a48c8', '#e898d8', '#2a1a5a'], glow: '255,224,255', acc: ['#d8a0ff', '#80f0d0', '#ffd0e0', '#a0c8ff', '#fff0c0'], ink: '#f4ecff', panel: 'rgba(30,18,70,.72)', bar: 'rgba(30,18,70,.55)',
    deskTag: '熱門話題 · 蒸汽夢境', posts: ['今天的光折射出七種顏色', '流體雕塑又換了新顏色', '誰在玻璃屋頂上畫了彩虹？', '深夜的城市像一杯汽水'],
    tvTitle: '極光頻道  ·  蒸汽波', tvBg: ['#5a38c0', '#e078d0', '#1a1048'], tvScene(g, w, h, t) {
      for (let k = 0; k < 4; k++) { g.strokeStyle = `hsla(${(k * 60 + t * 30) % 360},90%,75%,.55)`; g.lineWidth = 16; g.beginPath(); for (let x = 0; x <= w; x += 16) { const y = 120 + k * 28 + Math.sin(x * 0.012 + t * 1.2 + k) * 34; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
      g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(w - 120, 90, 38, 0, 7); g.fill(); },
    phoneBg: ['#7a58d8', '#c070d0', '#2a1458'], phoneGlow: '230,200,255', phoneRows: [['TA', '今天的雲是粉紫色的'], ['群聊', '[圖片] 流體換新顏色了'], ['信箱', '收到一道彩虹']],
    consoleBg: '#1a1048', dialName: '蒸汽電台', dialBg: ['#f4e8ff', '#cfb8f0'], easelBg: ['#d8c8ff', '#f0b0e0', '#a8e0f0', '#3a2a7a'], easelTitle: 'Vapor Dream · no.7',
    easelArt(g, w, h, t) { const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#9a78f0'); bg.addColorStop(0.5, '#f0a8e0'); bg.addColorStop(1, '#a8f0e0'); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(w * 0.5, h * 0.4, 70, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 4; for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(w * 0.5, h * 0.4, 110 + k * 12, 34 + k * 6, 0.3 * k, 0, 7); g.stroke(); } g.fillStyle = 'rgba(255,255,255,.5)'; g.font = 'italic 14px serif'; g.fillText('Vapor Dream · no.7', 24, h - 20); }
  },
  mats(W3D, T) {
    return {
      lacquer_pearl: { color: '#a994e0' }, lacquer_lilac: { color: '#cbb8f0' }, velvet_lilac: { color: '#b7a0f0', repeat: 5 }, velvet_peach: { color: '#ffb8c8', repeat: 5 },
      chrome: () => W3D.mat.silver({ color: '#f2eaff' }), pearl: {}, pearl_sky: { color: '#cfe6ff' }, marble_white: { tone: 'white', polish: 0.9, repeat: 1.2 }, marble_pearl: { tone: 'white', polish: 0.95, repeat: [1.6, 1.3], color: '#9c8cd2' },
      frostedGlass_lilac: { tint: '#d8c8ff', roughness: 0.3, cheap: true }, opticalGlass_irid: { variant: 'coated', tint: '#f4e6ff', cheap: true }, opticalGlass: { variant: 'dispersive', tint: '#f4eaff', cheap: true },
      emissive_pink: { color: '#ffb8e0', intensity: 2.2 }, emissive_warm: { color: '#ffe0f0', intensity: 2.0 },
      felt_lilac: { color: '#d8c8ff', repeat: 5 }, felt_peach: { color: '#ffd0c0', repeat: 5 }, leather_pearl: { color: '#efe6ff', repeat: 4 }, leather_peach: { color: '#ffc8b8', repeat: 4 },
      plastic_pink: { color: '#ff9ac8' }, plastic_mint: { color: '#80f0d0' }, plastic_sky: { color: '#8ac8ff' }, paper_pearl: { color: '#f8f4ff', repeat: 3 },
      ceramic_pink: { color: '#ffc0d8' }, ceramic_mint: { color: '#b8f0dc' }, ceramic_lilac: { color: '#d0c0ff' }, ceramic_peach: { color: '#ffd0b8' }, ceramic_sky: { color: '#b8dcff' }, iron: {},
      blackStone_x: {}
    };
  },
  canon: {},
  names: { sofa: '雲朵沙發', coffee: '鉻腳茶几', chair: '鉻環轉椅', desk: '電腦', wardrobe: '虹彩衣櫃', cabinet: '玻璃展示櫃', tv: '電視', kitchen: '汽水吧台', vanity: '梳妝台', vstool: '圓凳', easel: '畫架', mailbox: '郵筒', toybox: '玻璃方塊箱', petbed: '玻璃罩寵物窩', cstool: '稜鏡底座', radio: '收音機', crystal: '光譜稜鏡' },
  tips: { crystal: '點一下，光穿過稜鏡折出彩虹，改變房間的光。', radio: '點一下開關蒸汽波；長按可以換下一首。', petbed: '玻璃罩升起，寵物探出頭。' },
  drop: ['aquarium'],
  heroes: [
    { id: 'fluid', glb: 'fluid', name: '流體雕塑', kind: 'floor', fp: [1.9, 1.9], home: { x: 2.75, z: 0.05, ry: 0 }, tip: '碗裡的虹彩流體。點一下觸碰它，漣漪會散開、顏色也跟著變。', focus: 8 },
    { id: 'sculpt', glb: 'sculpt', name: '懸浮雕塑', kind: 'floor', fp: [1.0, 1.0], home: { x: -1.7, z: 0.45, ry: 0 }, tip: '三個互鎖的鉻環。點一下，讓它們轉起來。', focus: 6.5 }
  ],
  audioHero: 'fluid',
  async outside({ ctx, W3D, T }) {
    const g = new T.Group(); g.name = 'outside'; g.userData.noPick = true; ctx.scene.add(g);
    const sky = makeSky(T, g, { day: ['#a888e8', '#f0a8e0', '#ffe0f0'], night: ['#120a2a', '#2a1450', '#5a2a78'], stars: 1, irid: 1 });
    const halo = makeHalo(T, g, { inner: '#f0c8f8', outer: '#6a4a98', radius: 46, y: -1.2, irid: 1 });
    const sun = glow(T, g, { pos: [-18, 30, -90], size: 44, color: '#fff0f8', opacity: 0.9, additive: true });
    const orbs = ring(T, g, new T.SphereGeometry(1, 24, 16), W3D.mat.pearl(), 36, { r0: 16, r1: 58, y: 1, yr: 22, s0: 0.6, s1: 2.6, seed: 41 });
    const rings = ring(T, g, new T.TorusGeometry(1.4, 0.07, 10, 40), W3D.mat.chrome(), 14, { r0: 20, r1: 60, y: 3, yr: 22, s0: 0.8, s1: 2.2, seed: 77 });
    rings.rotation.x = 0.5;
    const bubbles = drift(T, g, { count: Math.round(50 * Math.max(0.5, W3D.Q.density)), box: [18, 12, 10], center: [-0.9, 0, -9], map: dotMap(T, 'ring'), color: '#f4e0ff', size: 0.5, fall: -0.3, sway: 0.9, opacity: 0.7, additive: true, seed: 5 });
    const cur = { dTop: new T.Color(), dMid: new T.Color(), dBot: new T.Color(), nTop: new T.Color(), nMid: new T.Color(), nBot: new T.Color(), hi: new T.Color(), ho: new T.Color(), fog: new T.Color() };
    const tgt = JSON.parse(JSON.stringify({ d: MOODS[0].day, n: MOODS[0].night, h: MOODS[0].halo, f: MOODS[0].fog }));
    const set = (m) => { tgt.d = m.day; tgt.n = m.night; tgt.h = m.halo; tgt.f = m.fog; };
    const tc = new T.Color(); let first = true;
    const dayFog = new T.Color('#d8b8f0'), nightFog = new T.Color('#140a2a');
    return {
      fogColor: new T.Color('#d8b8f0'), setMood(m, quiet) { set(m); if (quiet) first = true; },
      update(dt, t, live, wx) {
        const k = first ? 1 : 1 - Math.exp(-dt * 2.2); first = false;
        const lr = (c, h) => c.lerp(tc.set(h), k);
        lr(sky.u.dTop.value, tgt.d[0]); lr(sky.u.dMid.value, tgt.d[1]); lr(sky.u.dBot.value, tgt.d[2]); lr(sky.u.nTop.value, tgt.n[0]); lr(sky.u.nMid.value, tgt.n[1]); lr(sky.u.nBot.value, tgt.n[2]);
        lr(halo.u.cIn.value, tgt.h[0]); lr(halo.u.cOut.value, tgt.h[1]); lr(dayFog, tgt.f);
        sky.update(live.night, wx.flash, t); halo.set(1 - live.night * 0.55, t); sun.material.opacity = 0.9 - 0.6 * live.night;
        orbs.rotation.y += dt * 0.01; rings.rotation.y += dt * 0.02; bubbles.update(dt, t, 0);
        this.fogColor.copy(dayFog).lerp(nightFog, live.night);
      },
      dispose() { bubbles.dispose(); ctx.scene.remove(g); }
    };
  },
  async setup(env) {
    const { W3D, T, root, byId, ACT, tw, sleep, node, L, pts, ctx, ld, say, stat, audio, rs, puff, wp, outside, dotTex } = env;
    const fl = byId.fluid, sc = byId.sculpt, pr = byId.crystal;
    // —— 流體：球體網格逐幀起伏（呼吸＋觸碰的漣漪），頂點顏色隨時間在粉紫薄荷間流動 —— //
    const NSEG = Q_SEG(W3D), fg = new T.SphereGeometry(0.58, NSEG, Math.round(NSEG * 0.7)), pa = fg.attributes.position, base = new Float32Array(pa.array), cols = new Float32Array(pa.count * 3);
    fg.setAttribute('color', new T.BufferAttribute(cols, 3));
    const fm = new T.MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.06, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessMinimum: 200, iridescenceThicknessMaximum: 520, envMapIntensity: 1.8 });
    const blob = new T.Mesh(fg, fm); blob.position.set(0, 1.12, 0); blob.userData.noPick = false; blob.castShadow = false; fl.mdl.add(blob);
    let amp = 0, ripple = [], hueShift = rs.hue || 0, tcol = new T.Color();
    function paintBlob(t) {
      for (let i = 0; i < pa.count; i++) {
        const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2], r = Math.hypot(x, y, z), ux = x / r, uy = y / r, uz = z / r;
        let d = 0.035 * Math.sin(ux * 5 + t * 1.4) * Math.sin(uz * 4 - t * 1.1) + 0.02 * Math.sin(uy * 7 + t * 1.9);
        for (const rp of ripple) { const dist = Math.hypot(ux - rp.x, uy - rp.y, uz - rp.z); d += rp.a * Math.sin(dist * 14 - rp.t * 9) * Math.exp(-dist * 2.2) * Math.max(0, 1 - rp.t * 0.45); }
        d += amp * 0.05 * Math.sin(uy * 9 + t * 8);
        const k = 1 + d / 0.58;
        pa.setXYZ(i, x * k, y * k * 0.78, z * k);
        const h = (hueShift + (uy * 0.18 + Math.atan2(uz, ux) / (2 * PI) * 0.5) + t * 0.03) % 1; tcol.setHSL((h + 1) % 1, 0.85, 0.66 + 0.08 * Math.sin(ux * 4 + t));
        cols[i * 3] = tcol.r; cols[i * 3 + 1] = tcol.g; cols[i * 3 + 2] = tcol.b;
      }
      pa.needsUpdate = true; fg.attributes.color.needsUpdate = true; fg.computeVertexNormals();
    }
    paintBlob(0);
    ACT.fluid = async (f) => {
      audio && audio.sfx('chime'); amp = 1; stat('fluid'); hueShift = (hueShift + 0.17) % 1; rs.hue = hueShift; ctx.store.save();
      ripple.push({ x: Math.random() - 0.5, y: 0.6, z: Math.random() - 0.5, t: 0, a: 0.06 }); { const r = ripple[ripple.length - 1], l = Math.hypot(r.x, r.y, r.z); r.x /= l; r.y /= l; r.z /= l; }
      puff(wp(f, 0, 1.5, 0), '#ffd8f8', 8, 0.7, 1.5, 0.26); tw(blob.scale, { x: 1.06, y: 0.9, z: 1.06 }, 140, { ease: 'out' }).then(() => tw(blob.scale, { x: 1, y: 1, z: 1 }, 600, { ease: 'outBack' }));
      await ctx.focusOn(f, { dist: 8 }); await sleep(600);
    };
    // —— 懸浮雕塑 —— //
    const rr = [node(sc, 'SM_Sculpt_r0'), node(sc, 'SM_Sculpt_r1'), node(sc, 'SM_Sculpt_r2')], orb = node(sc, 'SM_Sculpt_orb'); let spin = 0, spinT = 0;
    ACT.sculpt = async (f) => { audio && audio.sfx('chime'); spin = 1; spinT = 4; stat('sculpt'); puff(wp(f, 0, 1.4, 0), '#e8f0ff', 6, 0.7, 1.4, 0.24); await ctx.focusOn(f, { dist: 6.5 }); await sleep(700); };
    sc.mdl.position.y = 0.0;
    // —— 稜鏡：光折射成彩虹光束 —— //
    const beams = new T.Group(); beams.userData.noPick = true; pr.group.add(beams); const bm = [];
    for (let k = 0; k < 7; k++) { const m = new T.Mesh(new T.PlaneGeometry(1.6, 0.05), new T.MeshBasicMaterial({ color: new T.Color().setHSL(k / 7, 0.9, 0.62), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide })); m.position.set(0.8, 0.26, 0); const piv = new T.Group(); piv.add(m); piv.position.y = 0.26 + k * 0.012; beams.add(piv); bm.push({ piv, m, k }); }
    let beamK = 0, beamT = 0, beamAng = 0.3;
    ACT.crystal = async (f) => { beamT = 6; beamAng += 0.9; stat('prism'); audio && audio.sfx('chime'); env.glowBall(f); await ctx.focusOn(f, { dist: 4.4 }); await sleep(1100); };
    return {
      update(dt, t, live, wx, aw, night) {
        amp += (0 - amp) * (1 - Math.exp(-dt * 1.6)); for (let i = ripple.length - 1; i >= 0; i--) { ripple[i].t += dt; if (ripple[i].t > 2.2) ripple.splice(i, 1); }
        if (Math.floor(t * 20) % 2 === 0) paintBlob(t); blob.rotation.y += dt * 0.12;
        spinT = Math.max(0, spinT - dt); spin += ((spinT > 0 ? 1 : 0.18) - spin) * (1 - Math.exp(-dt * 1.5));
        if (rr[0]) { rr[0].rotation.z += dt * 0.5 * (0.4 + spin * 2.2); rr[1] && (rr[1].rotation.x += dt * 0.42 * (0.4 + spin * 2.4)); rr[2] && (rr[2].rotation.y += dt * 0.6 * (0.4 + spin * 2.6)); }
        if (orb) { orb.rotation.y += dt * 0.4; orb.position.y = 0.04 * Math.sin(t * 1.2); const s = 1 + spin * 0.12; orb.scale.setScalar(s); }
        if (sc.mdl) sc.mdl.position.y = 0.05 * Math.sin(t * 0.9);
        beamT = Math.max(0, beamT - dt); beamK += ((beamT > 0 ? 1 : 0) - beamK) * (1 - Math.exp(-dt * 3));
        beams.visible = beamK > 0.01; bm.forEach((b) => { b.m.material.opacity = 0.55 * beamK; b.piv.rotation.z = beamAng * 0.0 + (b.k - 3) * 0.045; b.piv.rotation.y = beamAng + Math.sin(t * 0.5) * 0.1; });
        L.spot.color.setHSL((t * 0.02 + beamK * 0.1) % 1, 0.3 * beamK, 0.9);
      },
      pointK(k) { return k === 'fluid' ? 0.8 + 0.4 * amp : k === 'prism' ? 0.4 + 1.6 * beamK : 1; },
      applyExtra(rsx, quiet, m) { if (!m) return; L.fill.color.set(m.fill); outside && outside.setMood && outside.setMood(m, quiet); if (!quiet) stat('hue'); },
      audio(a) { a.attach('hero', fl.group, {}); }
    };
  }
};
function Q_SEG(W3D) { return W3D.Q.tier === 'low' ? 24 : W3D.Q.tier === 'mid' ? 32 : 40; }

export default {
  id: 'vapor', zh: '蒸汽夢境', en: 'VAPOR DREAM', ambLabel: '夢境環境音', ambSub: '柔和的和弦、玻璃般的叮咚與風', audioTheme: 'vapor',
  palette: { bg: '#180E26', night: '#180E26', ac: '216,180,255', g1: '70,40,120', g2: '16,8,40', rain: '#e8e0ff', snow: '#fcf4ff' },
  env: 'studio', exposure: 1.15, dir: 'vapor', matTable: CFG.mats, canon: CFG.canon,
  shake: { say: '搖出了幾顆彩色泡泡', make: (W, T) => new T.Mesh(new T.SphereGeometry(0.075, 20, 14), W.mat.pearl({ color: '#ffe0f4' })) },
  camera: {
    fov: 44, minDist: 6.5, maxDist: 34, homeDist: 23.2,
    home: { pos: [8.9, 14.2, 16.8], look: [0.1, 1.0, 0.5], fov: 44 },
    deco: { pos: [3.6, 19.5, 15.8], look: [0, 0.2, 4.2] },
    bounds: { min: [-4, 0, -3.6], max: [4, 2.6, 3.6] },
    intro: { from: { pos: [4.0, 3.2, 2.4], look: [2.75, 1.5, 0.05], fov: 44 }, fromShort: { pos: [5.0, 11.0, 9.8], look: [0, 0.9, 0.3], fov: 44 } }
  },
  build(ctx) { return buildRoom(ctx, CFG); }
};
