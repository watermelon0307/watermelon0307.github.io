/* WARMTH 3D SPACE · 房間裡的寵物（第三輪）
   只讀「桌寵小屋」既有的資料（PetStore）：目前那隻精靈的種族（棉花兔／夜影貓／水晶龍）、形態部件（耳朵、尾巴、翅膀、光環）、
   配色、名字、性格、四項狀態；出門探險中（away）就不在家。不寫入任何資料、不做新的養成（不是桌寵）。
   有「自訂捏人」造型（os/PetMaker.html）時改成一張面向鏡頭的 2D 立牌（用 PetRig／PetLook 即時畫）；
   外形沿用桌寵引擎 PetRig.resolve 算出來的配色與部件，做成 3D 小公仔：整隻身體一個網格（頂點色）、眼睛一個（眨眼、睡覺閉眼）、
   會搖的尾巴與翅膀各一個、地上一片柔影——平常 3～5 個 draw call，不投影。
   同一隻寵物只在「目前這一層」：換樓層時跟過去（從門口、樓梯口走進來）。
   每幾秒依性格與狀態挑一件事：散步、探索家具（走到家具前面聞一聞、歪頭、冒問號）、玩（追著小球踢）、
   睡覺（窩在寵物窩／臥榻／寵物屋前，閉眼、冒 Z）、發呆（左右看、眨眼）。點地板＝走過去；點牠身邊＝摸摸頭（跳一下、冒愛心）。 */
import { emitter } from './space-lv-kit.js';

const PI = Math.PI;
// 性格 → 各種行為的加權
const PERS = {
  lively: { play: 3, walk: 1 }, chill: { sleep: 2, idle: 2 }, curious: { explore: 3 }, shy: { idle: 2, sleep: 1 }, tsun: { idle: 1, explore: 1 },
  foodie: { explore: 2 }, artsy: { explore: 1, idle: 1 }, scholar: { explore: 2, idle: 1 }, explorer: { explore: 3, walk: 1 }, tidy: { walk: 2 },
  dreamer: { sleep: 1, idle: 2 }, prank: { play: 2, walk: 1 }
};
const PAT = ['蹭蹭你的手', '開心地轉一圈', '眯起眼睛', '耳朵抖了抖', '尾巴搖個不停'];
// 沒有 PetRig 時的備用配色
const SP0 = {
  mimi: { body: '#FFF4F7', body2: '#FFD9E6', ear: '#FFF4F7', earIn: '#FFB0C9', eye: '#3A2540', iris: '#8C5BB5', blush: '#FF9DBA', paw: '#FFD3E2', tail: '#FFFFFF', accent: '#FF8FB8', glow: '#FFD1E5' },
  noir: { body: '#2B2545', body2: '#3D3566', ear: '#2B2545', earIn: '#7A68E0', eye: '#1A1328', iris: '#FFD36A', blush: '#B07CFF', paw: '#4B4280', tail: '#2B2545', accent: '#A68CFF', glow: '#8E7BFF' },
  lumi: { body: '#B9F0E8', body2: '#E8FFFB', ear: '#DDF7FF', earIn: '#9EE7FF', eye: '#183A4A', iris: '#2AB3D0', blush: '#FFAFC8', paw: '#9DE3D8', tail: '#A9E8DE', accent: '#B49CFF', glow: '#9FF3FF' }
};

/** 載入桌寵引擎（只拿 resolve 算配色與部件；載不到就用備用配色）。 */
function loadRig() {
  const one = (f, ok) => (ok() ? Promise.resolve() : new Promise((res) => {
    const s = document.createElement('script'); let done = false; const end = () => { if (!done) { done = true; res(); } };
    s.src = new URL('./' + f, import.meta.url).href; s.onload = end; s.onerror = end; document.head.appendChild(s); setTimeout(end, 5000);
  }));
  // pet-look.js：自訂捏人（有捏好的造型時改用 2D 小人立牌）
  return one('pet-rig.js', () => !!window.PetRig).then(() => one('pet-look.js', () => !!window.PetLook)).then(() => window.PetRig || null);
}
/** 這隻寵物穿著的自訂造型（沒有就 null）。 */
function lookOf(pd) { try { return window.PetStore && window.PetStore.lookOf && window.PetLook ? window.PetStore.lookOf(pd) : null; } catch (e) { return null; } }

/** 讀目前那隻寵物（沒有、或出門探險中 → null）。 */
function activePet(ctx) {
  let d = null; try { d = window.PetStore ? window.PetStore.load() : (ctx.pet && ctx.pet.data); } catch (e) { d = ctx.pet && ctx.pet.data; }
  if (!d || !Array.isArray(d.pets) || !d.pets.length) return null;
  const p = d.pets.find((x) => x.id === d.active) || d.pets[0];
  if (!p || (p.away && p.away > Date.now())) return null;
  return p;
}

/* —— 外形：幾何體上頂點色，再按部位合併 —— */
function makeBody(T, W3D, R) {
  const P = R.P, pa = R.parts || {}, sp = R.sp, B = { core: [], eyes: [], tail: [], wings: [] };
  const M = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
  const add = (k, geo, hex, m) => {
    if (m) geo.applyMatrix4(m); const c = new T.Color(hex || '#ffffff'), n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } geo.setAttribute('color', new T.BufferAttribute(a, 3)); if (!geo.index) return; B[k].push(geo);
  };
  const S = (r, w = 20, h = 14) => new T.SphereGeometry(r, w, h);
  // 身體（圓圓一顆）、肚子、四隻腳、腮紅
  add('core', S(0.2, 30, 22), P.body, M(0, 0.2, 0, 1, 0.93, 0.96));
  add('core', S(0.14, 20, 14), P.body2, M(0, 0.16, 0.1, 1, 0.9, 0.55));
  for (const [x, z] of [[-0.09, 0.1], [0.09, 0.1], [-0.1, -0.08], [0.1, -0.08]]) add('core', S(0.048, 12, 8), P.paw, M(x, 0.03, z, 1, 0.62, 1.25));
  for (const sx of [-1, 1]) add('core', S(0.034, 12, 8), P.blush, M(sx * 0.118, 0.19, 0.152, 1.25, 0.62, 0.45, 0, sx * 0.62, 0));
  // 耳朵：兔＝長耳（stub 短、lop 垂）、貓＝三角耳、龍＝側鰭＋小角
  const ears = pa.ears || (sp === 'noir' ? 'cat' : sp === 'lumi' ? 'fin' : 'lop');
  for (const sx of [-1, 1]) {
    if (sp === 'noir' || /cat|cyber/.test(ears)) {
      const h = ears === 'catStub' ? 0.1 : 0.14;
      add('core', new T.ConeGeometry(0.075, h, 14), P.ear || P.body, M(sx * 0.105, 0.35 + h * 0.3, -0.01, 1, 1, 0.55, 0, 0, -sx * 0.38));
      add('core', new T.ConeGeometry(0.046, h * 0.66, 12), P.earIn, M(sx * 0.103, 0.345 + h * 0.26, 0.018, 1, 1, 0.4, 0, 0, -sx * 0.38));
    } else if (sp === 'lumi') {
      add('core', new T.ConeGeometry(0.05, 0.13, 12), P.ear || P.body, M(sx * 0.17, 0.3, -0.02, 1, 1, 0.45, 0, 0, -sx * 1.15));
      add('core', new T.ConeGeometry(0.026, 0.1, 10), P.accent, M(sx * 0.06, 0.385, -0.03, 1, 1, 1, -0.35, 0, -sx * 0.25));
    } else {
      const L = ears === 'stub' ? 0.09 : ears === 'lopLong' ? 0.25 : 0.2, droop = /lop/.test(ears), a = droop ? sx * -2.25 : sx * -0.22;
      const rx = sx * (droop ? 0.1 : 0.075), ry = droop ? 0.345 : 0.355, dx = -Math.sin(a), dy = Math.cos(a);
      add('core', new T.CapsuleGeometry(0.046, L, 6, 14), P.ear || P.body, M(rx + dx * (L / 2 + 0.03), ry + dy * (L / 2 + 0.03), droop ? -0.035 : -0.01, 1, 1, 0.55, 0, 0, a));
      add('core', new T.CapsuleGeometry(0.027, L * 0.78, 4, 12), P.earIn, M(rx + dx * (L / 2 + 0.03) + sx * (droop ? 0.012 : 0), ry + dy * (L / 2 + 0.03), droop ? -0.03 : 0.014, 1, 1, 0.4, 0, 0, a));
    }
  }
  if (pa.halo) add('core', new T.TorusGeometry(0.09, 0.012, 8, 28), P.glow || '#fff4c0', M(0, 0.5, -0.02, 1, 1, 1, PI / 2 - 0.2, 0, 0));
  // 眼睛（一起眨）：深色眼珠＋白色亮點；貓＝金色眼睛＋直瞳孔
  const eyeY = 0.235;
  for (const sx of [-1, 1]) {
    if (sp === 'noir') { add('eyes', S(0.037, 16, 12), P.iris, M(sx * 0.072, 0, 0.165, 0.9, 1.1, 0.5)); add('eyes', S(0.03, 12, 10), P.eye, M(sx * 0.072, 0, 0.178, 0.3, 1.0, 0.35)); }
    else add('eyes', S(0.036, 16, 12), P.eye, M(sx * 0.07, 0, 0.166, 0.88, 1.12, 0.5));
    add('eyes', S(0.011, 8, 6), '#ffffff', M(sx * 0.07 + 0.013, 0.014, 0.184));
  }
  // 尾巴（會搖）：兔＝棉花球、貓＝彎彎長尾（star 尾端一顆星）、龍＝錐形尾＋水晶
  const tail = pa.tail || (sp === 'noir' ? 'long' : sp === 'lumi' ? 'crystal' : 'puff');
  if (sp === 'noir' && !/puff|cream|cloud|jelly/.test(tail)) {
    const short = /stub|short/.test(tail), pts = short ? [[0, 0.02, 0], [0, 0.05, -0.08], [0, 0.11, -0.11]] : [[0, 0.02, 0], [0, 0.06, -0.1], [0, 0.18, -0.15], [0.03, 0.29, -0.12], [0.06, 0.33, -0.06]];
    add('tail', new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))), 24, 0.024, 8, false), P.tail || P.body);
    const e = pts[pts.length - 1]; add('tail', S(0.026, 10, 8), /star|neon|wave/.test(tail) ? P.accent : (P.tail || P.body), M(e[0], e[1], e[2]));
    if (/star/.test(tail)) add('tail', new T.ConeGeometry(0.04, 0.025, 5), P.glow || P.accent, M(e[0], e[1] + 0.03, e[2], 1, 1, 1, PI / 2, 0, 0));
  } else if (sp === 'lumi') {
    add('tail', new T.ConeGeometry(0.06, 0.26, 14), P.tail || P.body, M(0, 0.03, -0.11, 1, 1, 0.8, -PI / 2 - 0.35, 0, 0));
    for (let k = 0; k < 3; k++) add('tail', new T.ConeGeometry(0.018, 0.05, 6), P.accent, M(0, 0.07 - k * 0.02, -0.04 - k * 0.07, 1, 1, 1, -0.3, 0, 0));
  } else add('core', S(0.068, 16, 12), P.tail || '#ffffff', M(0, 0.13, -0.19));   // 圓尾巴（棉花球、奶油、雲）不搖，直接併進身體，省一個 draw call
  // 翅膀（有的才有）
  if (pa.wings || (sp === 'lumi' && (R.f && R.f.stage >= 3))) for (const sx of [-1, 1]) add('wings', S(0.11, 14, 10), P.glow || P.accent, M(sx * 0.11, 0.02, 0, 1, 0.62, 0.14, 0, sx * 0.55, sx * -0.5));
  const merge = (list) => (list.length ? (T.mergeGeometries ? T.mergeGeometries(list) : list[0]) : null);
  return { core: merge(B.core), eyes: merge(B.eyes), tail: merge(B.tail), wings: merge(B.wings), eyeY, float: !!pa.float };
}

function petMat(T, W3D, R, part) {
  const lo = W3D.Q && W3D.Q.tier === 'low', m = R.mat || '', o = { vertexColors: true, roughness: 0.72, metalness: 0 };
  if (part === 'eyes') return new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0 });
  if (lo) return new T.MeshStandardMaterial(o);
  if (/crystal|pearl|glass|jelly|irid/.test(m)) Object.assign(o, { roughness: 0.3, clearcoat: 0.85, clearcoatRoughness: 0.18, iridescence: 0.45, iridescenceIOR: 1.35 });
  else if (/velvet/.test(m)) Object.assign(o, { roughness: 0.86, sheen: 1, sheenRoughness: 0.32, sheenColor: new T.Color((R.P && R.P.accent) || '#a68cff') });
  else Object.assign(o, { roughness: 0.8, sheen: 0.9, sheenRoughness: 0.45, sheenColor: new T.Color('#ffffff') });
  return new T.MeshPhysicalMaterial(o);
}

/** 小圖：Z（睡覺）、問號／音符／愛心泡泡（想事情） */
function glyphTex(T, ch, bubble) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  if (bubble) { g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(32, 28, 22, 0, 7); g.fill(); g.beginPath(); g.moveTo(22, 44); g.lineTo(18, 58); g.lineTo(34, 47); g.fill(); }
  g.font = 'bold ' + (bubble ? 28 : 40) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = bubble ? '#ff6a9a' : '#ffffff';
  if (!bubble) { g.strokeStyle = 'rgba(80,60,120,.55)'; g.lineWidth = 5; g.strokeText(ch, 32, 34); }
  g.fillText(ch, 32, bubble ? 29 : 34);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}

/** 睡覺的 z Z Z（由小到大斜著往上） */
function zzzTex(T) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  [[34, 98, 26], [62, 66, 36], [96, 30, 48]].forEach(([x, y, sz]) => { g.font = 'bold ' + sz + 'px sans-serif'; g.strokeStyle = 'rgba(80,60,120,.55)'; g.lineWidth = 6; g.strokeText('Z', x, y); g.fillStyle = '#ffffff'; g.fillText('Z', x, y); });
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}

/* —— 單例：寵物本人＋各樓層的「場地」 —— */
let PET = null, BOOT = null;
const HOSTS = {};

/** 某一層登記自己的場地。h：{ root, ground(x,z)→y, bounds:{minX,maxX,minZ,maxZ}, furn()→家具陣列, bed（睡覺的家具）, bedY, entry:[x,z], say, audio, T, W3D, ctx } */
export async function petHost(id, h) {
  HOSTS[id] = h;
  if (!BOOT) BOOT = (async () => { const pd = activePet(h.ctx); if (!pd) return null; const rig = await loadRig(); PET = createPet(h.ctx, h.T, h.W3D, pd, rig); return PET; })();
  const p = await BOOT; if (p && HOSTS[id] === h && (!p.cur || id === 'main' || p.cur === id)) p.go(id, true);   // 主屋重蓋＝換了房間：寵物回主屋
  return p;
}
/** 換樓層：寵物跟過去。 */
export function petGo(id) { if (PET && HOSTS[id]) PET.go(id); }
/** 每一層的 update 都叫；只有寵物所在那一層會動牠。 */
export function petUpdate(id, dt, t, night, calm) { if (PET && PET.cur === id) PET.update(dt, t, night, calm); }
/** 點地板：點在寵物身邊＝摸摸頭（回傳 true），否則走過去。 */
export function petTap(id, p) { return !!(PET && PET.cur === id && PET.tap(p)); }
/** 寵物窩：從窩裡跳出來。 */
export function petPop(id, f) { if (PET && HOSTS[id]) { if (PET.cur !== id) PET.go(id, true); PET.pop(f); } }
export function petInfo() { return PET ? { cur: PET.cur, mode: PET.mode, name: PET.name, pos: PET.pos(), yaw: +PET.g.rotation.y.toFixed(2), look: PET.look } : null; }

function createPet(ctx, T, W3D, pd, rig) {
  let R = null; try { R = rig && rig.resolve ? rig.resolve({ sp: pd.sp, form: pd.form, pal: pd.pal || {}, mat: pd.mat || null }) : null; } catch (e) { R = null; }
  if (!R) R = { P: Object.assign({}, SP0[pd.sp] || SP0.mimi, pd.pal || {}), parts: {}, mat: pd.sp === 'noir' ? 'velvet' : pd.sp === 'lumi' ? 'iridcrystal' : 'cotton', scale: 1, sp: pd.sp || 'mimi', f: { stage: pd.stage || 1 } };
  const name = pd.name || '寵物', pers = PERS[pd.pers] || {}, st = pd.st || {};
  const body = makeBody(T, W3D, R), K = 1.25 * (R.scale || 1);
  const g = new T.Group(); g.name = 'pet'; g.scale.setScalar(K);
  const rigG = new T.Group(); g.add(rigG);
  const mk = (geo, part, y) => { if (!geo) return null; const m = new T.Mesh(geo, petMat(T, W3D, R, part)); m.material.userData.w3dKeep = true; m.position.y = y || 0; m.userData.noPick = true; m.raycast = () => {}; rigG.add(m); return m; };
  // 自訂捏人：用桌寵引擎畫成一張面向鏡頭的立牌（會眨眼、走路擺手、睡覺閉眼、開心揮手），不做 3D 網格
  const look = rig && rig.draw ? lookOf(pd) : null;
  let spr = null, sprG = null, sprTex = null, sprT = 0, sprFace = 1;
  if (look) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; sprG = cv.getContext('2d');
    sprTex = new T.CanvasTexture(cv); sprTex.colorSpace = T.SRGBColorSpace;
    spr = new T.Sprite(new T.SpriteMaterial({ map: sprTex, transparent: true, alphaTest: 0.08 }));
    spr.center.set(0.5, 64 / 512); spr.scale.set(1.0, 1.0, 1); spr.userData.noPick = true; spr.raycast = () => {}; rigG.add(spr);
    spr.material.userData.w3dKeep = true;
    // 往哪邊走：跟鏡頭的右方比，決定小人臉朝左或朝右
    spr.onBeforeRender = (r, sc, cam) => { const e = cam.matrixWorld.elements, d = Math.sin(S.yaw) * e[0] + Math.cos(S.yaw) * e[2]; if (Math.abs(d) > 0.25) sprFace = d >= 0 ? 1 : -1; };
  }
  const core = look ? null : mk(body.core, 'core'), eyes = look ? null : mk(body.eyes, 'eyes', body.eyeY), tail = look ? null : mk(body.tail, 'tail', 0.13), wings = look ? null : mk(body.wings, 'wings', 0.3);
  if (tail) tail.position.z = -0.17; if (wings) wings.position.z = -0.12;
  // 地上的柔影
  const sc = document.createElement('canvas'); sc.width = sc.height = 64; const sg = sc.getContext('2d'), gr = sg.createRadialGradient(32, 32, 0, 32, 32, 31); gr.addColorStop(0, 'rgba(20,10,30,.55)'); gr.addColorStop(1, 'rgba(20,10,30,0)'); sg.fillStyle = gr; sg.fillRect(0, 0, 64, 64);
  const shadow = new T.Mesh(new T.PlaneGeometry(0.62, 0.62), new T.MeshBasicMaterial({ map: new T.CanvasTexture(sc), transparent: true, depthWrite: false, opacity: 0.8 }));
  shadow.rotation.x = -PI / 2; shadow.position.y = 0.006; shadow.userData.noPick = true; shadow.raycast = () => {}; shadow.renderOrder = 1; g.add(shadow);
  // 想事情的泡泡、睡覺的 Z、愛心
  const bubT = { '?': glyphTex(T, '?', true), '♪': glyphTex(T, '♪', true), '♡': glyphTex(T, '♡', true), '!': glyphTex(T, '!', true) };
  const bub = new T.Sprite(new T.SpriteMaterial({ map: bubT['?'], transparent: true, depthWrite: false })); bub.scale.setScalar(0.2); bub.position.set(0.16, 0.62, 0); bub.visible = false; bub.userData.noPick = true; bub.raycast = () => {}; g.add(bub);
  const zz = new T.Sprite(new T.SpriteMaterial({ map: zzzTex(T), transparent: true, depthWrite: false, opacity: 0 })); zz.visible = false; zz.userData.noPick = true; zz.raycast = () => {}; g.add(zz);   // 一張圖畫三個 Z（一個 draw call）
  const env = { T };
  const hearts = emitter(env, g, [0, 0.45, 0], { tex: 'heart', color: '#ff7aa8', n: 10, size: 0.09, rate: 0, h: 0.6, spread: 0.3, speed: [0.5, 0.9], wob: 0.06 }); hearts.pts.visible = false;
  // 玩具球
  const ball = new T.Mesh(new T.SphereGeometry(0.06, 18, 12), new T.MeshStandardMaterial({ color: R.P.accent || '#ff8fb8', roughness: 0.35 })); ball.visible = false; ball.userData.noPick = true; ball.raycast = () => {};
  const B = { x: 0, z: 0, vx: 0, vz: 0, kicks: 0 };

  const S = { mode: 'idle', t: 0, dur: 2, path: [], tx: 0, tz: 0, yaw: 0, phase: 0, blink: 3, happy: 0, f: null, bubT: 0, hop: 0, last: '', heartT: 0 };
  const love = (n) => { hearts.pts.visible = true; hearts.burst(n); S.heartT = 2.6; };
  let H = null, night = 0;
  const speed = pd.pers === 'lively' ? 1.15 : pd.pers === 'chill' || pd.pers === 'dreamer' ? 0.7 : 0.9;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const inB = (x, z, m = 0.25) => { const b = H.bounds; return x > b.minX + m && x < b.maxX - m && z > b.minZ + m && z < b.maxZ - m; };
  // 家具的地面矩形（旋轉後的半寬）
  // 吊在天花板上的燈（y 高）不擋路；固定的大件（主屋、樓梯、門）用實際的包圍盒（佔地欄位對它們不準），算一次存起來，搬動了才重算
  const bx3 = new T.Box3();
  const rects = (skip) => (H.furn() || []).filter((f) => f && f !== skip && f.group && f.group.parent && f.kind !== 'surface' && f.footprint && (f.fixed || f.footprint[0] > 0.05) && !(f.def && f.def.y > 0.5)).map((f) => {
    const gp = f.group.position, ry = f.group.rotation.y, c0 = f._petR;
    const sc = f.group.scale.x; if (c0 && c0.px === gp.x && c0.pz === gp.z && c0.ry === ry && c0.sc === sc) return c0.r;
    let r;
    if (f.fixed) { bx3.setFromObject(f.group); if (bx3.isEmpty() || !isFinite(bx3.min.x)) return null; r = { f, x: (bx3.min.x + bx3.max.x) / 2, z: (bx3.min.z + bx3.max.z) / 2, hx: (bx3.max.x - bx3.min.x) / 2 + 0.12, hz: (bx3.max.z - bx3.min.z) / 2 + 0.12 }; }
    else { const w = f.footprint[0] / 2, d = f.footprint[1] / 2, c = Math.abs(Math.cos(ry)), sn = Math.abs(Math.sin(ry)), k = f.group.scale.x || 1; r = { f, x: gp.x, z: gp.z, hx: (c * w + sn * d) * k + 0.16, hz: (sn * w + c * d) * k + 0.16 }; }
    f._petR = { px: gp.x, pz: gp.z, ry, sc, r }; return r;
  }).filter(Boolean);
  const blocked = (x, z, rs) => rs.some((r) => Math.abs(x - r.x) < r.hx && Math.abs(z - r.z) < r.hz);
  const clear = (x0, z0, x1, z1, rs) => { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.2); for (let i = 1; i <= n; i++) { const k = i / n; if (blocked(x0 + (x1 - x0) * k, z0 + (z1 - z0) * k, rs)) return false; } return true; };
  /** 找路：直線不通就試一個側邊的轉折點。 */
  function route(x, z, skip) {
    const all = rects(skip), x0 = g.position.x, z0 = g.position.z;
    if (!inB(x, z, 0.2) || blocked(x, z, all)) return null;
    const rs = all.filter((r) => !(Math.abs(x0 - r.x) < r.hx && Math.abs(z0 - r.z) < r.hz));   // 已經站在某件家具的範圍裡（被擺上來的家具圍住）：先讓牠走出來
    if (clear(x0, z0, x, z, rs)) return [[x, z]];
    for (const s of [1, -1, 1.8, -1.8]) {
      const mx = (x0 + x) / 2, mz = (z0 + z) / 2, dx = x - x0, dz = z - z0, L = Math.hypot(dx, dz) || 1, wx = mx - dz / L * s, wz = mz + dx / L * s;
      if (inB(wx, wz, 0.2) && !blocked(wx, wz, rs) && clear(x0, z0, wx, wz, rs) && clear(wx, wz, x, z, rs)) return [[wx, wz], [x, z]];
    }
    return null;
  }
  const say = (t, ms) => { try { H.say && H.say(t, ms || 1600); } catch (e) { /* 略過 */ } };
  const think = (ch, sec) => { bub.material.map = bubT[ch] || bubT['?']; bub.visible = true; S.bubT = sec || 1.8; };
  const ground = (x, z) => (H.ground ? H.ground(x, z) : 0);

  function setMode(m, dur) { S.last = S.mode; S.mode = m; S.t = 0; S.dur = dur || 3; }
  function pickNext() {
    const en = st.energy == null ? 80 : st.energy, mo = st.mood == null ? 80 : st.mood;
    const w = { walk: 3, explore: 3, play: 2, sleep: 0.8, idle: 2 };
    for (const k in pers) w[k] += pers[k];
    if (en < 35) w.sleep += 6; w.sleep += night * 4; if (mo > 70) w.play += 1; if (mo < 40) w.idle += 2;
    if (S.last === 'sleep') w.sleep = 0; if (S.last === 'play') w.play *= 0.3;
    let sum = 0; for (const k in w) sum += w[k]; let r = Math.random() * sum, pick = 'idle';
    for (const k in w) { r -= w[k]; if (r <= 0) { pick = k; break; } }
    if (pick === 'walk') { for (let i = 0; i < 8; i++) { const b = H.bounds, p = route(rnd(b.minX + 0.4, b.maxX - 0.4), rnd(b.minZ + 0.4, b.maxZ - 0.4)); if (p) { S.path = p; setMode('walk', 12); return; } } }
    if (pick === 'explore') {
      const list = rects().filter((r) => !r.f.fixed && !/door|window|stairs|hatch|lamp/.test(r.f.id));
      for (let i = 0; i < 6 && list.length; i++) {
        const r = list[Math.floor(Math.random() * list.length)], ry = r.f.group.rotation.y;
        for (const a of [0, PI / 2, -PI / 2, PI]) {
          const dx = Math.sin(ry + a), dz = Math.cos(ry + a), reach = (Math.abs(Math.cos(a)) > 0.5 ? r.f.footprint[1] : r.f.footprint[0]) / 2 * (r.f.group.scale.x || 1) + 0.34;
          const p = route(r.x + dx * reach, r.z + dz * reach); if (p) { S.path = p; S.f = r; setMode('explore', 14); return; }
        }
      }
    }
    if (pick === 'play' && !W3D.reduced) {
      for (let i = 0; i < 6; i++) { const a = rnd(0, PI * 2), x = g.position.x + Math.cos(a) * 1.0, z = g.position.z + Math.sin(a) * 1.0; if (inB(x, z, 0.4) && !blocked(x, z, rects())) { B.x = x; B.z = z; B.vx = B.vz = 0; B.kicks = 0; H.root.add(ball); ball.visible = true; ball.scale.setScalar(0.01); ball.position.set(x, ground(x, z) + 0.06, z); setMode('play', 16); think('♪', 1.4); return; } }
    }
    if (pick === 'sleep') {
      const bf = H.bed, bp = bf ? [bf.group.position.x, bf.group.position.z] : null;
      if (bf && H.bedIn) { S.path = route(bp[0] + Math.sin(bf.group.rotation.y) * 0.9, bp[1] + Math.cos(bf.group.rotation.y) * 0.9) || []; S.f = { f: bf, x: bp[0], z: bp[1] }; setMode('tobed', 14); return; }
      if (bf) { const ry = bf.group.rotation.y, reach = bf.footprint[1] / 2 * (bf.group.scale.x || 1) + 0.36, p = route(bp[0] + Math.sin(ry) * reach, bp[1] + Math.cos(ry) * reach); if (p) { S.path = p; setMode('tobed', 14); return; } }
      setMode('sleep', rnd(14, 26)); return;
    }
    setMode('idle', rnd(2.5, 5));
  }

  /** 沿著路徑走；走到了回傳 true。 */
  function walk(dt, sp) {
    const tgt = S.path[0]; if (!tgt) return true;
    const dx = tgt[0] - g.position.x, dz = tgt[1] - g.position.z, d = Math.hypot(dx, dz);
    if (d < 0.05) { S.path.shift(); return !S.path.length; }
    const v = Math.min(d, dt * (sp || speed)); g.position.x += dx / d * v; g.position.z += dz / d * v; turn(Math.atan2(dx, dz), dt, 7); S.phase += dt * 12; return false;
  }
  function turn(a, dt, k) { let d = a - S.yaw; while (d > PI) d -= 2 * PI; while (d < -PI) d += 2 * PI; S.yaw += d * Math.min(1, dt * (k || 5)); g.rotation.y = S.yaw; }

  const api = {
    g, cur: null, name, look: !!look, get mode() { return S.mode; },
    pos() { return [+g.position.x.toFixed(2), +g.position.y.toFixed(2), +g.position.z.toFixed(2)]; },
    go(id, quiet) {
      const h = HOSTS[id]; if (!h) return; H = h; api.cur = id; h.root.add(g); ball.visible = false; if (ball.parent) ball.parent.remove(ball);
      let e = h.entry || [(h.bounds.minX + h.bounds.maxX) / 2, (h.bounds.minZ + h.bounds.maxZ) / 2];
      { const rs = rects(); if (!inB(e[0], e[1], 0.25) || blocked(e[0], e[1], rs)) { let best = null; for (let r = 0.3; r < 3 && !best; r += 0.3) for (let k = 0; k < 12 && !best; k++) { const a = k / 12 * PI * 2, x = e[0] + Math.cos(a) * r, z = e[1] + Math.sin(a) * r; if (inB(x, z, 0.3) && !blocked(x, z, rs)) best = [x, z]; } if (best) e = best; } }
      g.position.set(e[0], ground(e[0], e[1]), e[1]); S.yaw = Math.atan2(((h.bounds.minX + h.bounds.maxX) / 2) - e[0], ((h.bounds.minZ + h.bounds.maxZ) / 2) - e[1]); g.rotation.y = S.yaw;
      S.path = []; setMode('idle', quiet ? 0.5 : 1.2); rigG.scale.set(1, 1, 1);
    },
    pop(f) {
      const p = f.group.position, ry = f.group.rotation.y; g.position.set(p.x, ground(p.x, p.z) + 0.1, p.z); S.yaw = ry; g.rotation.y = ry;
      S.path = [[p.x + Math.sin(ry) * 0.85, p.z + Math.cos(ry) * 0.85]]; S.hop = 0.5; setMode('walk', 6); think('!', 1.2); love(5);
    },
    tap(p) {
      const d = Math.hypot(p.x - g.position.x, p.z - g.position.z);
      if (d < 0.5) {
        S.happy = 1.4; S.hop = 0.45; think('♡', 1.6); love(8); H.audio && H.audio.sfx('plop');
        if (S.mode === 'sleep') { say(name + '醒來了，揉揉眼睛', 1600); } else say(name + PAT[Math.floor(Math.random() * PAT.length)], 1500);
        setMode('idle', 2.2); return true;
      }
      const r = route(p.x, p.z) || (inB(p.x, p.z, 0.2) ? [[p.x, p.z]] : null);
      if (r) { S.path = r; setMode('goto', 10); }
      return false;
    },
    update(dt, t, nt, calm) {
      if (!H || !dt) return; night = nt || 0; S.t += dt;
      const gy = ground(g.position.x, g.position.z) + (body.float ? 0.12 + Math.sin(t * 2) * 0.03 : 0);
      let moving = false, lean = 0, sq = 1, eyeK = 1, wag = 0.12, flap = 0;
      if (calm && S.mode !== 'goto') { if (S.mode !== 'sleep' && S.mode !== 'idle') { ball.visible = false; setMode('idle', 999); } }
      switch (S.mode) {
        case 'walk': case 'goto': moving = !walk(dt); if (!moving) setMode('idle', rnd(1.5, 3.5)); wag = 0.3; break;
        case 'explore':
          if (S.path.length) { moving = !walk(dt); if (!moving) { S.t = 0; think(Math.random() < 0.7 ? '?' : '♪', 2); } wag = 0.3; }
          else { turn(Math.atan2(S.f.x - g.position.x, S.f.z - g.position.z), dt, 4); lean = 0.24 + 0.06 * Math.sin(t * 14); if (S.t > 1.2 && S.t < 1.25) S.hop = 0.3; if (S.t > 3.2) setMode('idle', 2); }
          break;
        case 'play': {
          ball.scale.setScalar(Math.min(1, ball.scale.x + dt * 4));
          const dx = B.x - g.position.x, dz = B.z - g.position.z, d = Math.hypot(dx, dz);
          if (d > 0.24) { S.path = [[B.x - dx / d * 0.2, B.z - dz / d * 0.2]]; moving = !walk(dt, speed * 1.35); }
          else if (Math.hypot(B.vx, B.vz) < 0.2) {
            if (B.kicks >= 3 || S.t > 14) { ball.visible = false; setMode('idle', 2.5); think('♡', 1.4); break; }
            const a = Math.atan2(dz, dx) + rnd(-0.8, 0.8), k = rnd(1.4, 2.2); B.vx = Math.cos(a) * k; B.vz = Math.sin(a) * k; B.kicks++; S.hop = 0.35; H.audio && H.audio.sfx('tap');
          }
          // 球：滾、摩擦、撞到牆或家具就彈回來
          const nx = B.x + B.vx * dt, nz = B.z + B.vz * dt, rs = rects();
          if (!inB(nx, B.z, 0.15) || blocked(nx, B.z, rs)) B.vx *= -0.6; else B.x = nx;
          if (!inB(B.x, nz, 0.15) || blocked(B.x, nz, rs)) B.vz *= -0.6; else B.z = nz;
          const fr = Math.exp(-dt * 1.6); B.vx *= fr; B.vz *= fr;
          ball.position.set(B.x, ground(B.x, B.z) + 0.06, B.z); ball.rotation.x += B.vz * dt / 0.06; ball.rotation.z -= B.vx * dt / 0.06;
          wag = 0.5; flap = 1; break;
        }
        case 'tobed': moving = !walk(dt); if (!moving) { if (H.bedIn && S.f) { const p = S.f.f.group.position; g.position.set(p.x, g.position.y, p.z); S.hop = 0.4; } setMode('sleep', rnd(16, 28)); } break;
        case 'sleep': sq = 0.8; eyeK = 0.1; wag = 0.03; if (S.t > S.dur && !calm) setMode('idle', 2); break;
        default: if (!calm) { g.rotation.y = S.yaw + Math.sin(S.t * 1.1) * 0.45 * Math.min(1, S.t); } if (S.t > S.dur && !calm) pickNext();
      }
      // 身體：走路一跳一跳、探索往前傾、睡覺扁扁的、跳一下（hop）
      if (S.hop > 0) S.hop = Math.max(0, S.hop - dt);
      const hopY = S.hop > 0 ? Math.sin((1 - S.hop / 0.45) * PI) * 0.12 : 0;
      const bob = moving && !calm ? Math.abs(Math.sin(S.phase)) * 0.05 : 0;
      const bedLift = S.mode === 'sleep' && H.bedIn && S.f ? (H.bedY || 0.1) : 0;
      g.position.y += (gy + bedLift - g.position.y) * Math.min(1, dt * 10);
      rigG.position.y = bob + hopY;
      const br = calm ? 0 : Math.sin(t * (S.mode === 'sleep' ? 1.4 : 2.4)) * 0.025;
      const sy = sq * (1 + br) * (moving ? 1 + Math.cos(S.phase * 2) * 0.04 : 1), sxz = 1 / Math.sqrt(sy);
      rigG.scale.set(sxz, sy, sxz); rigG.rotation.x += (lean + (moving ? 0.06 : 0) - rigG.rotation.x) * Math.min(1, dt * 8);
      // 眼睛：眨眼、睡覺閉著
      S.blink -= dt; if (S.blink < 0) S.blink = rnd(2.4, 5.2);
      const bl = S.blink < 0.12 ? 0.12 : 1; if (eyes) eyes.scale.y += (eyeK * bl - eyes.scale.y) * Math.min(1, dt * 20);
      if (S.happy > 0) { S.happy -= dt; wag = 0.7; }
      if (tail) tail.rotation.y = calm ? 0 : Math.sin(t * (S.happy > 0 ? 16 : 8)) * wag;
      if (wings) { const f2 = flap || (moving ? 0.6 : 0.15); wings.scale.x = 1 + (calm ? 0 : Math.sin(t * 11) * 0.18 * f2); }
      // 泡泡、Z、愛心
      if (S.bubT > 0) { S.bubT -= dt; bub.material.opacity = Math.min(1, S.bubT * 3); if (S.bubT <= 0) bub.visible = false; }
      const zOn = S.mode === 'sleep' && !calm;
      if (!zOn) zz.visible = false; else { const ph = (t * 0.32) % 1; zz.visible = true; zz.position.set(0.16 + ph * 0.08, 0.56 + ph * 0.26, 0); zz.scale.setScalar(0.26 + ph * 0.06); zz.material.opacity = Math.min(1, Math.sin(ph * PI) * 1.4) * 0.95; }
      if (hearts.pts.visible) { hearts.update(dt, t, false); S.heartT -= dt; if (S.heartT <= 0) hearts.pts.visible = false; }
      shadow.material.opacity = 0.8 - Math.min(0.5, (g.position.y - gy) * 2 + hopY * 2);
      // 立牌：一秒重畫 24 次
      if (spr && (sprT += dt) >= 1 / 24) {
        sprT = 0;
        const sleep = S.mode === 'sleep', happy = S.happy > 0, sniff = S.mode === 'explore' && !S.path.length;
        const pose = { facing: sprFace, shadow: 0, blink: S.blink < 0.12 ? 1 : 0, eyes: sleep ? 'sleep' : happy || S.mode === 'play' ? 'happy' : sniff ? 'wide' : 'open',
          mouth: sleep ? 'flat' : happy ? 'open' : sniff ? 'o' : 'smile', mouthOpen: happy ? 0.6 : 0, blush: happy ? 1.1 : 0.6, lookX: sniff ? 0.8 : 0,
          feet: moving && !calm ? S.phase / (PI * 2) : 0, pawL: happy ? 'rest' : moving ? 'swing' : 'rest', pawR: happy ? 'wave' : moving ? 'swing' : 'rest', tail: wag * 30, wing: flap ? t * 2 : 0 };
        sprG.setTransform(1, 0, 0, 1, 0, 0); sprG.clearRect(0, 0, 256, 256); sprG.setTransform(0.5, 0, 0, 0.5, 0, 0);
        try { rig.draw(sprG, { sp: pd.sp, form: pd.form, pal: pd.pal || {}, look }, pose, calm ? 0.6 : t, { noShadow: true }); } catch (e) { /* 畫壞一格就跳過 */ }
        sprTex.needsUpdate = true;
      }
    }
  };
  return api;
}
