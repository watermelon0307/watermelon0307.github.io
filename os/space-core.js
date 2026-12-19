/* WARMTH 3D SPACE · 房間框架（所有主題房間共用）。
   職責：舞台與鏡頭、手勢（點擊／雙擊／長按／拖動）、HUD、家具→App 連動、裝修與存檔、天氣與日夜、拍照、空間音訊、開場銜接、房間切換。
   房間本身（建築、家具造型、材質、燈光、專屬互動）在 space-room-<id>.js，介面見該檔檔頭。 */
import W3D from './w3d.js';
import * as Store from './space-store.js';
import { toast, sheet, closeSheet, sheetOpen, svg } from './space-ui.js';
import { createWeather, WEATHER } from './space-fx.js';
import { createAudio } from './space-audio.js';
import { createPhoto } from './space-photo.js';
import * as Collect from './space-collect.js';
import { createThumbs } from './space-thumb.js';
import { loadModel, loadStat } from './space-merge.js';
import { createLife } from './space-life.js';
import { createLevels, LAYOUT } from './space-levels.js';

const T = W3D.T;
const $ = (s) => document.querySelector(s);
const sp = $('#sp'), q = new URLSearchParams(location.search);
const clamp = W3D.util.clamp, TAU = Math.PI * 2;
const ROOMS = {
  ocean: { zh: '深海夢遊', en: 'OCEAN DREAM', theme: 'abyss', ready: true, load: () => import('./space-room-ocean.js'), g: ['#0d3a78', '#02081c'], night: '#030a1a', ac: '127,227,255', note: '深藍玻璃、海底觀景窗、珍珠與水母' },
  vapor: { zh: '蒸汽夢境', en: 'VAPOR DREAM', theme: 'vapor', ready: true, load: () => import('./space-room-vapor.js'), g: ['#b58cff', '#2a1250'], night: '#0e0820', ac: '216,180,255', note: '虹彩玻璃、透明流體與懸浮雕塑' },
  christmas: { zh: '聖誕雪屋', en: 'CHRISTMAS CHALET', theme: 'christmas', ready: true, load: () => import('./space-room-christmas.js'), g: ['#c4382f', '#14301f'], night: '#07140e', ac: '255,196,120', note: '聖誕樹、壁爐、玻璃雪球與雪景窗' },
  valentine: { zh: '巧克力信屋', en: 'CHOCOLATE LETTERS', theme: 'valentine', ready: true, load: () => import('./space-room-chocolate.js'), g: ['#9a5a3c', '#2c1410'], night: '#1e0e0a', ac: '255,184,196', note: '可可棕、奶油粉、復古信件與緞帶' },
  gothic: { zh: '薔薇夜宴', en: 'ROSE NOCTURNE', theme: 'gothic', ready: true, load: () => import('./space-room-rose.js'), g: ['#8a1830', '#12060c'], night: '#0a0308', ac: '255,196,150', note: '酒紅絲絨、黑色大理石與玻璃薔薇' }
};
const host = (() => { try { return window.WOS && window.WOS.host; } catch (e) { return null; } })();
const touchDev = (() => { try { return (navigator.maxTouchPoints || 0) > 0 && matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } })();   // 手機與平板：不給「極致」（4096 陰影光兩張圖就 131 MB）
const S = Store.get();
const live = { night: 0, nightTarget: 0, weather: 'clear', mode: 'live', awake: 1 };
let stage, def, room, mainRoom = null, mainCam = null, levels = null, ctx, weather, life = null, audio = null, photo = null, roomId = (q.get('room') in ROOMS && ROOMS[q.get('room')].ready ? q.get('room') : S.room in ROOMS && ROOMS[S.room].ready ? S.room : 'ocean');
let furn = [], byId = new Map(), supports = [], floorMesh = null, selected = null, movingF = null, drag = null, lastTap = null, pendingOpen = 0, introRunning = false, introSkip = null;
let rs = null;                                   // 這個房間的存檔
const pet = { data: null };

const say = (m, ms) => toast(m, ms);
/** 累加互動統計；達標就解鎖收藏品（見 space-collect.js）。 */
function stat(name, n = 1) { const got = Collect.bump(name, n); got.forEach((c, i) => setTimeout(() => { say('解鎖收藏：' + c.name); audio && audio.sfx('chime'); }, 600 + i * 2400)); return got; }
const setMode = (m) => { live.mode = m; sp.dataset.mode = m; };
const reduced = () => W3D.reduced;

/* ───────────────────────── 啟動 ───────────────────────── */
/** 載入進度（夜色遮罩上的一圈弧線）：0–0.2 烘材質貼圖、0.2–0.8 模型與佈置、0.8–1 編譯 shader 與上傳貼圖。只往前走。 */
let progV = 0, progT = 0;
function progress(v, cap) {
  v = Math.max(progV, Math.min(1, v)); progV = v;
  const r = $('#spring'); if (r) r.style.strokeDashoffset = String(339.3 * (1 - v));
  if (cap) $('#spcap').textContent = cap;
}
const nextFrame = () => new Promise((r) => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(go); setTimeout(go, 80); });   // 分頁在背景時 rAF 不跑：80ms 保底
/** 建置前：把這間房會用到的引擎材質貼圖一幀烘一組（原本是建置時一口氣同步烘完，主執行緒卡 1–2 秒）。 */
async function prebake() {
  let tbl = null; try { tbl = def.matTable ? def.matTable(W3D, T) : null; } catch (e) { tbl = null; }
  if (!tbl) return;
  const kinds = []; for (const k in tbl) { const v = tbl[k], kind = k.split('_')[0]; if (v && typeof v === 'object' && !v.isMaterial && W3D.mat[kind] && kinds.indexOf(kind) < 0) kinds.push(kind); }
  ['felt', 'pearl', 'gold', 'paper'].forEach((k) => { if (kinds.indexOf(k) < 0) kinds.push(k); });
  try { await W3D.preload(kinds, (p) => progress(0.02 + p * 0.18)); } catch (e) { /* 略過：建置時會再烘 */ }
}
/** 第一幀之前：shader 先（非同步）編好、貼圖分幀上傳，遮罩拿掉時第一幀就不會卡。 */
async function warmGPU(scene, p0 = 0.82) {
  const r = stage.renderer;
  try { r.debug.checkShaderErrors = false; } catch (e) { /* 略過 */ }
  try { if (r.compileAsync) await Promise.race([r.compileAsync(scene || stage.scene, stage.camera), new Promise((res) => setTimeout(res, 6000))]); } catch (e) { console.warn('[space] compile', e); }
  progress(p0 + (1 - p0) * 0.45);
  const seen = new Set(), list = [];
  (scene || stage.scene).traverse((o) => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) for (const k in m) { const v = m[k]; if (v && v.isTexture && !v.isRenderTargetTexture && v.image && !seen.has(v)) { seen.add(v); list.push(v); } } });
  for (let i = 0; i < list.length; i++) { try { r.initTexture(list[i]); } catch (e) { /* 略過 */ } if (i % 3 === 2) { progress(p0 + (1 - p0) * (0.45 + 0.55 * i / list.length)); await nextFrame(); } }
  // 軟體算圖（沒有顯示卡）：遮罩還蓋著時先畫一張、等 GPU 編完 shader，遮罩拿掉時才不會整頁卡住（有顯示卡時馬上過）
  try { if (stage.warm) await stage.warm(); } catch (e) { /* 略過 */ }
  progress(1);
}
/** 夜色遮罩：淡出後整個藏起來（不再參與合成）；要蓋回來時先顯示再淡入。 */
let veilT = 0;
function veilOff() { const v = $('#spveil'); v.classList.add('off'); clearTimeout(veilT); veilT = setTimeout(() => { if (v.classList.contains('off')) v.hidden = true; }, 1700); }
function veilOn() { const v = $('#spveil'); clearTimeout(veilT); v.hidden = false; void v.offsetWidth; v.classList.remove('off'); }
async function boot() {
  if (q.get('q') && ['high', 'mid', 'low'].includes(q.get('q'))) W3D.quality = q.get('q');
  if (!W3D.supported) return fail('這台裝置打不開 3D', '房間需要 WebGL。可以回到桌面繼續使用全部 App。');
  setMode('intro');
  try { pet.data = window.PetStore ? window.PetStore.load() : null; } catch (e) { pet.data = null; }
  const mod = await ROOMS[roomId].load();
  def = mod.default; rs = Store.roomState(roomId); if (S.room !== roomId) { S.room = roomId; Store.save(true); }
  sp.dataset.room = roomId;
  theme(def.palette);
  $('#spen').textContent = ''; $('#spzh').textContent = def.zh; document.title = def.zh;

  stage = W3D.stage($('#spstage'), {
    fov: def.camera.fov, near: 0.2, far: 200, bg: def.palette.bg, env: def.env, exposure: def.exposure || 1, shadows: true,
    controls: { minDist: def.camera.minDist, maxDist: def.camera.maxDist, minPolar: 0.28, maxPolar: 1.36, pan: true, damping: 9, rotateSpeed: 0.9, zoomSpeed: 0.9, bounds: def.camera.bounds }
  });
  stage.stop();                                 // 建置期間先不畫（半成品每幀都要編譯新的 shader）
  progress(0.02, def.zh);
  { const notes = String(ROOMS[roomId].note || '').split('、'); let ni = 0; const sub = $('#spsub'); if (sub) { sub.textContent = notes[0] || ''; progT = setInterval(() => { ni = (ni + 1) % notes.length; sub.classList.add('sw'); setTimeout(() => { sub.textContent = notes[ni]; sub.classList.remove('sw'); }, 260); }, 1800); } }
  loadStat.onLoad = () => progress(0.2 + 0.6 * Math.min(1, loadStat.done / 34));
  await prebake();
  fitCamera();
  stage.rig.define('home', def.camera.home); stage.rig.jump(def.camera.home);
  if (stage.rig.drift) stage.rig.drift(reduced() ? false : { amp: 0.04, speed: 0.12 });
  audio = createAudio({ W3D, stage, theme: def.audioTheme || 'ocean' });
  const root = new T.Group(); root.name = 'room'; stage.scene.add(root);
  life = createLife({ W3D, stage, store: Store, S, audio: () => audio, sheetOpen, busy: () => introRunning || !!drag, explicitQ: !!q.get('q') && q.get('gov') !== '1', veil: () => { $('#spcap').textContent = def.zh; veilOn(); }, onRelease: () => dispose(true) });
  ctx = { poke: (ms) => life && life.poke(ms), life, openWeather: () => weatherSheet(), openRooms: () => roomsSheet(), W3D, T, stage, scene: stage.scene, root, store: Store, rs, live, audio, say, toast, sheet, closeSheet, pet, host, q, reduced, quality: W3D.Q, openApp, focusOn: focusFly, shot, stat, roomId, def, ROOMS };
  weather = createWeather({ T, W3D, stage, under: def.id === 'ocean', parent: stage.scene, tint: def.palette.rain, snowTint: def.palette.snow, center: [0, 5, 0], onThunder: () => { audio && audio.sfx('thunder'); } });
  weather.setHoles([[[-4.02, -0.3, -3.32], [4.02, 3.4, 3.32]]]);   // 雨雪不落進主屋裡（剖面看得到室內）
  ctx.weather = weather;
  ctx.collect = (tab) => collectSheet(tab); ctx.goLevel = (id) => (levels ? levels.go(id) : Promise.resolve()); ctx.physics = () => physFor(room); ctx.house = () => levels && levels.house();
  ctx.ambient = (v) => { const r = (mainRoom || room).rs; if (v === undefined) return r.amb !== false; r.amb = !!v; Store.save(); audio && audio.ambient(!!v); return r.amb; };
  room = await def.build(ctx); mainRoom = room; mainCam = def.camera; room.rs = rs; room.camera = def.camera;
  furn = room.furniture; byId = new Map(furn.map((f) => [f.id, f]));
  supports = room.supports || [];
  floorMesh = room.floor;
  sanitizeLayout();
  furn.forEach((f) => { f.group.userData.fid = f.id; f.group.traverse((o) => { o.userData.fidRoot = f.id; }); applyLayout(f); });
  await restoreMix();
  audio && room.audio && room.audio(audio);
  wireStage(); wireHUD();
  applyDecor(true);
  setTime(S.time, true); setWeather(S.weather, true); setRoof(S.roof, true);
  audio && audio.setMuted(!S.sound);
  stage.add((dt, t) => frame(dt, t));
  try { if (room.rig) levels = createLevels({ ctx, stage, W3D, T, def, roomId, main: room, useLevel, store: Store, say, audio: () => audio, setMode, poke: (ms) => life && life.poke(ms), fitPose, viewPose, hud: sp, cam: () => def.camera, onMode: levelMode }); } catch (e) { console.warn('[space] 樓層', e); levels = null; }
  // 房間大多時候是靜的：平常每秒畫 30 格就夠；轉鏡頭、鏡頭飛過去、拖家具、開場運鏡、互動動畫時 60，停手 2.5 秒再回 30；彈層開著 24（space-life.js）
  stage.on('resize', () => refit());
  stage.on('quality', (Qn, swap) => { fixVelvet(swap); room.onQuality && room.onQuality(); applyDecor(true); applyUltra(); });
  applyUltra();
  window.addEventListener('pagehide', (e) => { if (!e.persisted) dispose(); });
  progress(0.82);
  room.reveal && room.reveal(1, 1); room.awake && room.awake(1);   // 全部零件都在場的狀態下編譯 shader
  try { stage.scene.updateMatrixWorld(true); await warmGPU(); } catch (e) { console.warn('[space] warm', e); }
  clearInterval(progT); loadStat.onLoad = null;
  stage.start(); life.ready();
  window.__space = { levels, LAYOUT, stage, room, ctx, W3D, store: Store, state: S, furn, live, weather, audio: () => audio, setWeather, setTime, intro, openApp, shake: (id) => shakeF(byId.get(id)), fitPose, blocked: (id, x, z, ry) => { const f = byId.get(id); return f ? blocked(f, x, z, ry == null ? f.group.rotation.y : ry) : null; } };
  await intro();
  life.live();
  if (room.skipped && room.skipped.length) say('有 ' + room.skipped.length + ' 件家具沒有載到，重新整理後會再試一次', 4200);
}
/** 構圖：五間房用同一個規則——房子（def.camera.fit.box，預設是整個牆殼）水平置中、佔畫面寬度 fit.width（預設 78%）、垂直中心在 fit.cy。
    各房間只挑自己的方位與仰角（home 的 pos→look 方向），距離與注視點由這裡算，所以每一間的大小與位置一致。 */
function fitPose(pose, fit, aspect) {
  const fov = pose.fov || def.camera.fov, tv = Math.tan(fov * Math.PI / 360), th = tv * aspect;
  const look = new T.Vector3(...pose.look), p0 = new T.Vector3(...pose.pos), dir = p0.clone().sub(look).normalize();
  const fwd = dir.clone().negate(), right = new T.Vector3().crossVectors(fwd, new T.Vector3(0, 1, 0)).normalize(), up = new T.Vector3().crossVectors(right, fwd);
  const b = fit.box || [[-3.97, 0, -3.27], [3.97, 3.2, 3.27]], cs = [];
  for (const x of [b[0][0], b[1][0]]) for (const y of [b[0][1], b[1][1]]) for (const z of [b[0][2], b[1][2]]) cs.push(new T.Vector3(x, y, z));
  let d = p0.distanceTo(look); const v = new T.Vector3(), cam = new T.Vector3();
  for (let it = 0; it < 14; it++) {
    cam.copy(look).addScaledVector(dir, d); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const c of cs) { v.copy(c).sub(cam); const z = v.dot(fwd), x = v.dot(right) / (z * th), y = v.dot(up) / (z * tv); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    d *= ((x1 - x0) / 2) / (fit.width || 0.78);
    look.addScaledVector(right, (x1 + x0) / 2 * d * th).addScaledVector(up, ((y1 + y0) / 2 - (fit.cy || 0)) * d * tv);
  }
  cam.copy(look).addScaledVector(dir, d);
  const t = (look.y - (fit.lookY == null ? 0.8 : fit.lookY)) / dir.y;      // 注視點沿視線滑回房間裡（畫面不變），才不會被鏡頭範圍夾住
  look.addScaledVector(dir, -t);
  return { pos: cam.toArray(), look: look.toArray(), fov, dist: cam.distanceTo(look) };
}
/** 房間自己挑的預設視角：view＝{ az 方位角, pol 與鉛直的夾角 }（度）。每一間的主角朝向不同，所以方位與俯仰各自挑；距離與置中仍由 fitPose 算。 */
function viewPose(v, fov) {
  const a = v.az * Math.PI / 180, ph = v.pol * Math.PI / 180, look = v.look || [0, 0.8, 0];
  return { pos: [look[0] + Math.sin(a) * Math.sin(ph) * 20, look[1] + Math.cos(ph) * 20, look[2] + Math.cos(a) * Math.sin(ph) * 20], look, fov };
}
function fitCamera() {
  const C = def.camera, fit = C.fit; if (fit === false) return;
  if (C.view && !C.home0) C.home0 = viewPose(C.view, C.fov);
  const asp = stage.camera.aspect || 390 / 844, f = Object.assign({ width: 0.78, cy: 0.04 }, fit || {}); fitAsp = asp;
  C.home = fitPose(C.home0 || (C.home0 = C.home), f, asp); C.homeDist = C.home.dist;
  if (C.deco) { const dp = fitPose(Object.assign({ fov: C.fov }, C.deco0 || (C.deco0 = C.deco)), Object.assign({}, f, { width: f.decoWidth || 0.9, cy: f.decoCy == null ? 0.34 : f.decoCy }), asp); C.deco = { pos: dp.pos, look: dp.look }; }
}
/** 畫面比例變了（Safari 工具列收合、轉向、分割畫面）：重算預設鏡頭；使用者沒在操作而且人就在預設位置時，順便移到新的構圖。 */
let fitAsp = 0;
function refit() {
  const asp = stage.camera.aspect; if (!asp || Math.abs(asp - fitAsp) < 0.004) return;
  const C = def.camera, old = C.home, pose = stage.rig.pose(), atHome = old && live.mode !== 'intro' && !stage.rig.interacting && Math.hypot(pose.pos[0] - old.pos[0], pose.pos[1] - old.pos[1], pose.pos[2] - old.pos[2]) < 0.6;
  fitCamera(); stage.rig.define('home', C.home);
  if (atHome) stage.rig.flyTo(C.home, reduced() ? 1 : 500).catch(() => {});
}
/** 引擎的 velvet 會把顏色乘 0.4 再存進參數，每次換畫質重建都再乘一次 → 越切越黑。這裡用原色重建。 */
function fixVelvet(swap) {
  if (!swap || !swap.forEach) return;
  swap.forEach((nw, old) => {
    const k = old && old.userData && old.userData.w3d; if (!k || k.kind !== 'velvet') return;
    const orig = (old.userData.w3dOrig ? old.userData.w3dOrig.clone() : new T.Color(k.params.color).multiplyScalar(2.5));
    const fresh = W3D.mat.velvet(Object.assign({}, k.params, { color: orig.clone() })); fresh.userData.w3dOrig = orig; fresh.name = nw.name;
    stage.scene.traverse((o) => { if (o.isMesh && o.material === nw) o.material = fresh; });
    nw.dispose();
  });
}
/** 「極致」：高畫質再加 4096 陰影與 16x 各向異性。 */
function applyUltra() {
  if (!stage || !S.ultra || W3D.Q.tier !== 'high' || touchDev) return;
  Object.assign(W3D.Q, { shadowSize: 4096, anisotropy: 16 });
  stage.scene.traverse((o) => { if (o.isLight && o.userData.w3dShadow) W3D.light.refresh(o); });
}
function setQuality(v) { if (v === 'ultra' && touchDev) v = 'high'; S.ultra = v === 'ultra'; if (life) life.state.auto = false; Store.save(); W3D.quality = v === 'ultra' ? 'high' : v; if (S.ultra) applyUltra(); }
function theme(p) {
  const st = sp.style; st.setProperty('--ac', p.ac); st.setProperty('--g1', p.g1); st.setProperty('--g2', p.g2); st.setProperty('--night', p.night);
  document.querySelector('meta[name=theme-color]').setAttribute('content', p.night);
  $('#spveil').style.background = /^[0-9a-f]{6}$/i.test(q.get('night') || '') ? '#' + q.get('night') : p.night;   // 從開場動畫直接接過來：遮罩用開場最後一格的夜色，接縫才看不出來
}
function fail(t, m, retry) {
  const f = $('#spfail'); f.hidden = false;
  f.innerHTML = `<div><b>${t}</b><p>${m}</p><div class="acts">${retry ? '<button class="pri" data-f="retry">再試一次</button>' : ''}<button data-f="home">回到桌面</button></div></div>`;
  f.onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; if (b.dataset.f === 'retry') { b.disabled = true; b.textContent = '載入中…'; location.reload(); } else back(); };
  veilOff();
}

/* ───────────────────────── 樓層 ───────────────────────── */
/** 換到某一層（space-levels.js 叫）：家具、承托面、地板、存檔、鏡頭設定都換成那一層的；第一次進來時把擺設、混搭、裝修套上去。 */
async function useLevel(L, first) {
  hideCard(); movingF = null; selected = null;
  if (L === mainRoom || L.lv === 'main') L = mainRoom;
  room = L; furn = L.furniture; byId = new Map(furn.map((f) => [f.id, f])); supports = L.supports || []; floorMesh = L.floor;
  rs = L.rs; ctx.rs = rs; def.camera = L === mainRoom ? mainCam : L.camera;
  if (first && L !== mainRoom) {
    sanitizeLayout();
    furn.forEach((f) => { f.group.userData.fid = f.id; f.group.traverse((o) => { o.userData.fidRoot = f.id; }); applyLayout(f); });
    await restoreMix(); applyDecor(true);
    audio && L.audio && L.audio(audio); L.setWeather && L.setWeather(S.weather, true); L.awake && L.awake(1);
  }
  fitCamera(); stage.rig.define('home', def.camera.home);
  title();
  if (window.__space) { window.__space.room = room; window.__space.furn = furn; }
}
function levelMode(m) {
  sp.dataset.house = m === 'house' ? '1' : '0'; const b = $('#spfloors'); b && b.setAttribute('aria-pressed', m === 'house' ? 'true' : 'false');
  if (m === 'house') { $('#spen').textContent = def.zh; $('#spzh').textContent = '整棟剖面'; } else title();
}
function title() { const lv0 = levels ? levels.cur : 'main', nm = LAYOUT[lv0] || LAYOUT.main; $('#spen').textContent = lv0 === 'main' ? '' : def.zh; $('#spzh').textContent = lv0 === 'main' ? def.zh : nm.zh; sp.dataset.level = lv0; }

/* ───────────────────────── 每幀 ───────────────────────── */
let lastRead = '', frameN = 0;
const _cam = new T.Vector3();
function frame(dt, t) {
  frameN++;
  weather.update(dt, t);
  // 日夜緩動
  live.night += (live.nightTarget - live.night) * (1 - Math.exp(-dt * 2.2));
  live.calm = reduced();                          // 減少動態效果：房間裡持續的擺動、漂浮、游動停在靜止姿勢（只留使用者觸發的互動）
  room.update && room.update(dt, t, live, weather.state);
  levels && levels.update(dt, t, live);
  // 面對鏡頭的牆降低（剖面屋的做法）：以這一層的中心算方向
  const p = stage.camera.position, rc = room.center || [0, 0, 0], px = p.x - rc[0], pz = p.z - rc[2];
  room.walls && room.walls.forEach((w) => {
    const len = Math.hypot(px, pz) || 1, d = (w.n[0] * px + w.n[1] * pz) / len;
    const vis = 1 - W3D.util.sstep(w.n[2] || 0.08, (w.n[2] || 0.08) + 0.5, d);
    if (w.roof) { w.cur = vis; const s = w.intro == null ? 1 : w.intro; w.group.scale.y = s; w.group.visible = vis > 0.5 && s > 0.01; return; }   // 屋頂的一半：朝鏡頭就整片藏起來（壓扁會蓋住地板）
    const hMin = 0.09, target = hMin + (1 - hMin) * vis;
    w.cur = w.cur == null ? target : w.cur + (target - w.cur) * (1 - Math.exp(-dt * 7));
    if (w.dress) { w.group.scale.y = w.intro == null ? 1 : w.intro; w.group.visible = w.cur > 0.55 && w.group.scale.y > 0.01; return; }   // 靠牆的擺設：不壓扁，牆降到一半就整組藏起來
    w.group.scale.y = w.cur * (w.intro == null ? 1 : w.intro);
    w.group.visible = w.group.scale.y > 0.002;
    if (!w.fixed) w.fixed = furn.filter((f) => f.wall === w);     // 門、窗看不見的點擊方塊跟著牆一起降（不會高出降下來的門）
    for (const f of w.fixed) f.group.scale.y = Math.max(0.02, w.group.scale.y);
    if (w.detail && w.detail.length) { const show = w.cur > 0.36; if (show !== w.detailOn) { w.detailOn = show; for (const o of w.detail) o.visible = show; } }
  });
  if (frameN % 3 === 0) readout();
  if (selected && selected.group && frameN % 2 === 0) placeCard();
}
function readout() {
  const pose = stage.rig.pose(), az = ((pose.azimuth * 180 / Math.PI) % 360 + 360) % 360, zoom = Math.round(def.camera.homeDist / pose.dist * 100);
  const s = String(Math.round(az)).padStart(3, '0') + '°' + '|' + zoom;
  if (s === lastRead) return; lastRead = s;
  $('#spang').textContent = String(Math.round(az)).padStart(3, '0') + '°'; $('#spzoom').textContent = zoom + '%';
}

/* ───────────────────────── 家具：版面、挑選、動作 ───────────────────────── */
const lvl = (x, z) => (room && room.levelAt ? room.levelAt(x, z) : 0);
/** 舊存檔：房間格局改版過（def.layoutV 不同）→ 內建家具回到新的預設位置（混搭擺件留著）；座標壞掉、跑出房間、放在已經不存在的家具上 → 回到預設。 */
function sanitizeLayout() {
  const B = room.bounds, lv = def.layoutV || 1; let dirty = false;
  if (!rs.layout || typeof rs.layout !== 'object' || Array.isArray(rs.layout)) { rs.layout = {}; dirty = true; }     // 存檔壞掉（layout 不是物件）→ 當成沒擺過
  if (rs.mix != null && !Array.isArray(rs.mix)) { rs.mix = []; dirty = true; }
  if ((rs.lv || 1) !== lv) { for (const id in rs.layout) if (id.indexOf('mix:') !== 0) { delete rs.layout[id]; dirty = true; } rs.lv = lv; dirty = true; }
  for (const id in rs.layout) {
    const L = rs.layout[id], f = byId.get(id); if (!f && id.indexOf('mix:') !== 0) { delete rs.layout[id]; dirty = true; continue; }
    let bad = !L || !Number.isFinite(L.x) || !Number.isFinite(L.z) || (L.y != null && !Number.isFinite(L.y)) || L.x < B.minX - 0.6 || L.x > B.maxX + 0.6 || L.z < B.minZ - 0.6 || L.z > B.maxZ + 0.6;
    if (!bad && L.on && !byId.has(L.on) && !(rs.mix || []).some((m) => m.id === L.on)) bad = true;
    if (bad) { delete rs.layout[id]; dirty = true; }
  }
  if (dirty) Store.save(true);
}
function applyLayout(f, anim) {
  const L = rs.layout[f.id] || f.home;
  const to = { x: L.x, y: f.kind === 'floor' ? lvl(L.x, L.z) : (L.y || 0), z: L.z };
  if (anim && !reduced()) { W3D.anim.tween(f.group.position, [to.x, to.y, to.z], 420, { ease: 'out' }); W3D.anim.tween(f.group.rotation, { y: L.ry || 0 }, 420, { ease: 'out' }); }
  else { f.group.position.set(to.x, to.y, to.z); f.group.rotation.y = L.ry || 0; }
  f.on = L.on || null;
}
function saveLayout(f) { levels && levels.dirty(); rs.layout[f.id] = { x: +f.group.position.x.toFixed(3), y: +f.group.position.y.toFixed(3), z: +f.group.position.z.toFixed(3), ry: +f.group.rotation.y.toFixed(4), on: f.on || null }; Store.save(); }
function fOf(obj) { while (obj) { if (obj.userData && obj.userData.fid) return byId.get(obj.userData.fid); obj = obj.parent; } return null; }
function pickF(e) {
  // 門、窗所在的牆朝鏡頭降下了：它們看不見的點擊方塊不參與（不然會搶走牆邊家具的點擊）
  const hit = stage.pick(e.x, e.y, furn.filter((f) => !(f.wall && f.wall.cur != null && f.wall.cur < 0.5)).map((f) => f.group), { recursive: true });
  if (!hit) return null; return fOf(hit.object);
}
let lastCard = null;
function activate(f) {
  clearTimeout(pendingOpen); pendingOpen = 0;
  audio && audio.start(); audio && audio.sfx('tap');
  showTag(f);
  const token = ++actToken, prev = stage.rig.pose();
  const pp = W3D.util.v3(prev.pos).toArray(), pl = W3D.util.v3(prev.look).toArray();
  const restore = () => { f.rest && f.rest(ctx, f); if (!stage.rig.interacting && f.act) stage.rig.flyTo({ pos: pp, look: pl }, reduced() ? 1 : 900).catch(() => {}); };
  Promise.resolve(f.act ? f.act(ctx, f) : null).then((r) => {
    if (token !== actToken) return;
    if (r === false) return;
    if (f.app && f.app.href) { pendingOpen = setTimeout(() => { pendingOpen = 0; openApp(f); setTimeout(restore, 900); }, f.app.delay == null ? 380 : f.app.delay); }
    else if (f.app && f.app.soon) { say((f.app.label || f.name) + '・準備中（長按可看說明）', 2200); setTimeout(restore, 2400); }   // 不跳說明卡蓋住家具的動畫
    else if (f.app) { openApp(f, restore); }
    else restore();
  }).catch((er) => console.warn('[space] act', f.id, er));
}
let actToken = 0;
export function openApp(f, after) {
  const a = f.app || f; if (!a) return;
  if (a.href) { audio && audio.sfx('open'); life && life.hold(1500); try { window.WOS && window.WOS.go ? window.WOS.go(a.href) : (location.href = a.href); } catch (e) { location.href = a.href; } return; }
  soon(f, after);
}
function soon(f, after) {
  const a = f.app || {};
  const s = sheet(`<div class="soon"><div class="orb"></div><h2>${a.label || f.name}</h2><p>${a.soon || '這個功能正在準備中，之後會從這件家具直接打開。'}</p><button class="btn ghost" data-close>知道了</button></div>`, { onClose: () => after && after() });
  s.el.querySelector('[data-close]').onclick = () => closeSheet();
}
function focusOn(f, opts = {}) { clearTimeout(pendingOpen); pendingOpen = 0; actToken++; return focusFly(f, opts); }
function focusFly(f, opts = {}) {
  const c = new T.Vector3(); new T.Box3().setFromObject(f.group).getCenter(c);
  const d = (opts.dist || f.focusDist || 5.2) * (opts.tight ? 1 : 1.5), pose = stage.rig.pose();
  const dir = new T.Vector3(Math.sin(pose.azimuth) * Math.cos(0.7), Math.sin(0.7), Math.cos(pose.azimuth) * Math.cos(0.7));
  const pos = c.clone().addScaledVector(dir, d);
  return stage.rig.flyTo({ pos: [pos.x, pos.y, pos.z], look: [c.x, c.y, c.z] }, reduced() ? 1 : 900);
}
function shot(name, ms) { return stage.rig.shot(name, ms == null ? 900 : ms); }

let tagT = 0;
function showTag(f) {
  const el = $('#sptag'); el.hidden = false; el.innerHTML = `<i></i>${f.app ? f.app.label || f.name : f.name}`;
  const c = new T.Vector3(); new T.Box3().setFromObject(f.group).getCenter(c); const top = new T.Box3().setFromObject(f.group).max.y;
  const s = stage.toScreen(new T.Vector3(c.x, top + 0.2, c.z));
  const w = el.offsetWidth || 90;
  el.style.setProperty('--x', clamp(s.x - w / 2, 8, 382 - w) + 'px'); el.style.setProperty('--y', clamp(s.y - 36, 84, 780) + 'px');
  requestAnimationFrame(() => el.classList.add('on'));
  clearTimeout(tagT); tagT = setTimeout(() => { el.classList.remove('on'); setTimeout(() => { el.hidden = true; }, 300); }, 1500);
}

/* —— 資訊卡（長按） —— */
/** deco＝裝修模式：家具直接拖就能移動，卡片只留一排小按鈕（旋轉、搖一搖、收回），不擋住房間。 */
function showCard(f, deco) {
  selected = f; const el = $('#spcard');
  const can = !f.fixed; el.classList.toggle('mini', !!deco);
  if (deco) el.innerHTML = `<h3>${f.name}</h3><div class="row"><button data-c="rot">旋轉</button><button data-c="shake">搖一搖</button>${(f.actions || []).filter((a) => a.id === 'rm').map((a) => `<button data-c="x:${a.id}">${a.n}</button>`).join('')}</div>`;
  else el.innerHTML = `<h3>${f.name}</h3><p>${f.tip || ''}</p><div class="row">${f.app ? `<button class="pri" data-c="open">${f.app.soon ? '查看' : '打開'}</button>` : ''}${(f.actions || []).map((a) => `<button data-c="x:${a.id}">${a.n}</button>`).join('')}${can ? '<button data-c="move">移動</button><button data-c="rot">旋轉</button><button data-c="shake">搖一搖</button>' : '<button data-c="focus">聚焦</button>'}</div>`;
  el.hidden = false; placeCard(); requestAnimationFrame(() => el.classList.add('on'));
  audio && audio.sfx('tap');
}
function placeCard() {
  const el = $('#spcard'); if (!selected || el.hidden) return;
  const b = new T.Box3().setFromObject(selected.group), c = new T.Vector3(); b.getCenter(c);
  const s = stage.toScreen(new T.Vector3(c.x, b.max.y + 0.15, c.z));
  const cw = el.offsetWidth || 214; el.style.setProperty('--x', clamp(s.x - cw / 2, 8, 390 - cw - 8) + 'px'); el.style.setProperty('--y', clamp(s.y - el.offsetHeight - 14, 106, 700) + 'px');
  el.style.left = '0px'; el.style.top = '0px';
}
function hideCard() { const el = $('#spcard'); el.classList.remove('on'); selected = null; setTimeout(() => { if (!selected) el.hidden = true; }, 320); }
$('#spcard').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || !selected) return; const f = selected; const c = b.dataset.c;
  if (c === 'open') { hideCard(); activate(f); }
  else if (c === 'move') { movingF = f; hideCard(); hint('拖動家具到想要的位置，點空白處完成'); }
  else if (c === 'rot') { rotateF(f, Math.PI / 2); }
  else if (c === 'shake') { hideCard(); shakeF(f); }
  else if (c === 'focus') { hideCard(); focusOn(f, { tight: true }); }
  else if (c.indexOf('x:') === 0) { const a = (f.actions || []).find((x) => 'x:' + x.id === c); if (a) { a.fn(ctx, f, b); b.textContent = (a.id === 'light' ? (b.textContent === '關燈' ? '開燈' : '關燈') : b.textContent); } }
});
function rotateF(f, a) { const r = f.group.rotation.y + a; W3D.anim.tween(f.group.rotation, { y: r }, 360, { ease: 'outBack' }); f.group.userData.ry = r; setTimeout(() => saveLayout(f), 380); audio && audio.sfx('switch'); }
let hintT = 0;
function hint(m, ms = 2600) { const h = $('#sphint'); h.textContent = m; h.classList.add('on'); clearTimeout(hintT); if (ms) hintT = setTimeout(() => h.classList.remove('on'), ms); }

/* ───────────────────────── 手勢 ───────────────────────── */
function halfExt(f, ry) { const w = (f.footprint || [0.6, 0.6])[0] / 2, d = (f.footprint || [0.6, 0.6])[1] / 2, c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)); return [c * w + s * d, s * w + c * d]; }
function blocked(f, x, z, ry) {
  const [hx, hz] = halfExt(f, ry), B = room.bounds;
  if (x - hx < B.minX || x + hx > B.maxX || z - hz < B.minZ || z + hz > B.maxZ) return true;
  if (f.kind === 'floor' && room.blockAt && room.blockAt(x, z, hx, hz, f)) return true;   // 房間自己的障礙：平台邊緣、隔屏、落地的靜態擺設
  for (const o of furn) {
    if (o === f || o.kind !== 'floor' || f.kind !== 'floor' || o.fixed && f.fixed) continue;
    const [ox, oz] = halfExt(o, o.group.rotation.y);
    if (Math.abs(o.group.position.x - x) < hx + ox - 0.04 && Math.abs(o.group.position.z - z) < hz + oz - 0.04) return true;
  }
  return false;
}
function wireStage() {
  stage.on('tap', (e) => {
    if (live.mode === 'photo' || introRunning) return;
    if (levels && (levels.mode === 'house' || levels.busy)) { levels.mode === 'house' && levels.tap(e); return; }
    audio && audio.start();
    const f = pickF(e);
    if (selected && (!f || f !== selected)) hideCard();
    if (movingF && f !== movingF) { movingF = null; hint('', 0); }
    if (live.mode === 'deco') { if (f) { pickDeco(f); } else pickDeco(null); return; }
    const now = performance.now();
    if (f) {
      if (lastTap && lastTap.f === f && now - lastTap.t < 360) { lastTap = null; showTag(f); focusOn(f, { tight: true }); return; }
      lastTap = { f, t: now }; activate(f);
    } else {
      lastTap = null; floorTap(e);
    }
  });
  stage.on('hold', (e) => {
    if (live.mode === 'photo' || introRunning || live.mode === 'deco' || live.mode === 'house') return;
    const f = pickF(e); if (!f) return; clearTimeout(pendingOpen); actToken++; showCard(f);
  });
  stage.on('drag', (e) => {
    if (e.phase === 'start') {
      drag = null;
      if (live.mode === 'photo' || introRunning || live.mode === 'house') return;
      const f = pickF(e); if (!f || f.fixed) return;
      if (!(live.mode === 'deco' || movingF === f)) return;
      e.capture(); clearTimeout(pendingOpen); actToken++; hideCard();
      const p0 = stage.pointOnPlane(e.x, e.y, f.kind === 'floor' ? (room.floorY || 0) : f.group.position.y) || f.group.position;
      drag = { f, off: new T.Vector3(f.group.position.x - p0.x, 0, f.group.position.z - p0.z), kids: furn.filter((k) => k.on === f.id).map((k) => ({ k, dx: k.group.position.x - f.group.position.x, dy: k.group.position.y - f.group.position.y, dz: k.group.position.z - f.group.position.z })), lift: 0, sx: 0, rev: 0, t0: 0, last: { x: e.x, y: e.y }, lv: lvl(f.group.position.x, f.group.position.z) };
      W3D.anim.tween(f.group.position, { y: f.group.position.y + 0.14 }, 160, { ease: 'out' });
      audio && audio.sfx('switch');
    } else if (e.phase === 'move' && drag) dragMove(e);
    else if (e.phase === 'end' && drag) dragEnd();
  });
  stage.rig.on('change', () => { if (selected) placeCard(); });
}
function dragMove(e) {
  const f = drag.f;
  { const dx = e.x - drag.last.x; if (Math.abs(dx) > 5) { const sg = Math.sign(dx), now = performance.now(); if (drag.sx && sg !== drag.sx) { if (now - drag.t0 > 1100) { drag.rev = 0; } drag.rev++; drag.t0 = drag.rev === 1 ? now : drag.t0; if (drag.rev >= 3) { drag.rev = 0; shakeF(f); } } drag.sx = sg; drag.last = { x: e.x, y: e.y }; } }
  if (f.kind === 'floor') {
    const p = stage.pointOnPlane(e.x, e.y, room.floorY || 0); if (!p) return;
    let nx = p.x + drag.off.x, nz = p.z + drag.off.z; const ry = f.group.rotation.y;
    if (rs.snap !== false) { nx = Math.round(nx * 20) / 20; nz = Math.round(nz * 20) / 20; }
    let ok = !blocked(f, nx, nz, ry), mx = nx, mz = nz;
    if (!ok) { if (!blocked(f, nx, f.group.position.z, ry)) { mz = f.group.position.z; ok = true; } else if (!blocked(f, f.group.position.x, nz, ry)) { mx = f.group.position.x; ok = true; } }
    if (!ok) { drag.bad = true; return; } drag.bad = false;
    const dx = mx - f.group.position.x, dz = mz - f.group.position.z;
    f.group.position.x = mx; f.group.position.z = mz;
    const lv = lvl(mx, mz), dy = lv - drag.lv; if (dy) { drag.lv = lv; f.group.position.y += dy; }     // 拖上／拖下平台
    drag.kids.forEach((o) => { o.k.group.position.x += dx; o.k.group.position.z += dz; o.k.group.position.y += dy; });
  } else {
    const hit = stage.pick(e.x, e.y, supports.concat(floorMesh ? [floorMesh] : []), { recursive: false });
    if (!hit) return;
    const own = hit.object.userData.owner || null;
    const [hx, hz] = halfExt(f, f.group.rotation.y);
    const B = room.bounds, x = clamp(hit.point.x, B.minX + hx, B.maxX - hx), z = clamp(hit.point.z, B.minZ + hz, B.maxZ - hz);
    const py = own ? hit.point.y : lvl(x, z) + 0.02;
    f.group.position.set(x, py + 0.14, z); f.on = own; drag.restY = py;
  }
}
function dragEnd() {
  const d = drag, f = d.f; drag = null;
  const L = rs.layout[f.id] || f.home;
  const rest = f.kind === 'floor' ? lvl(f.group.position.x, f.group.position.z) : (d.restY != null ? d.restY : (L.y || 0));
  W3D.anim.tween(f.group.position, { y: rest }, 280, { ease: 'outBack' });
  d.kids.forEach((o) => saveLayout(o.k));
  setTimeout(() => saveLayout(f), 320); audio && audio.sfx('plop');
  if (f.land) f.land(ctx, f);
}
/* 搖晃：家具抖一下、上面的小物跳起來，掉出幾顆珍珠（Rapier 物理：重力、彈跳、滾動，幾秒後淡出） */
let phys = null, pearls = [], shaking = 0;
/** 共用的物理世界（第一次用到才載 Rapier）；每一層第一次用到時加上那一層的地面與四面看不見的圍欄。 */
async function physFor(r) {
  if (!phys) { phys = await W3D.physics({ gravity: [0, -9.8, 0] }); stage.add((dt) => { phys.step(dt); }); }
  if (r && !r.physOn) { const B = r.bounds, cx = (B.minX + B.maxX) / 2, cz = (B.minZ + B.maxZ) / 2; r.physOn = true; phys.addGround({ y: (r.floorY || 0) + 0.02, size: 9, center: [cx, cz] }); phys.addWalls && phys.addWalls({ width: B.maxX - B.minX + 0.4, depth: B.maxZ - B.minZ + 0.4, height: 3, y: r.floorY || 0, center: [cx, cz], roof: false }); }
  return phys;
}
async function shakeF(f) {
  const now = performance.now(); if (now - shaking < 1400) return; shaking = now;
  audio && audio.sfx('plop');
  const g = f.group; W3D.anim.tween(g.rotation, { z: 0.12 }, 80, { ease: 'out' }).then(() => W3D.anim.tween(g.rotation, { z: -0.09 }, 110, { ease: 'inOut' })).then(() => W3D.anim.tween(g.rotation, { z: 0 }, 260, { ease: 'outBack' }));
  furn.filter((k) => k.on === f.id).forEach((k) => { const y0 = k.group.position.y; W3D.anim.tween(k.group.position, { y: y0 + 0.18 }, 130, { ease: 'out' }).then(() => W3D.anim.tween(k.group.position, { y: y0 }, 260, { ease: 'outBack' })); });
  if (f.shake) f.shake(ctx, f);
  try {
    await physFor(room);
    const base = new T.Vector3(); new T.Box3().setFromObject(f.group).getCenter(base);
    const top = new T.Box3().setFromObject(f.group).max.y;
    for (let i = 0; i < 6; i++) {
      const m = (def.shake && def.shake.make) ? def.shake.make(W3D, T) : new T.Mesh(new T.SphereGeometry(0.075, 20, 14), W3D.mat.pearl()); m.castShadow = true; m.userData.noPick = true; m.userData.noSnap = true; root0().add(m);
      const b = phys.addBall({ radius: 0.075, pos: [base.x + (Math.random() - 0.5) * 0.5, Math.min(top, (room.floorY || 0) + 1.4) + 0.1 + i * 0.05, base.z + (Math.random() - 0.5) * 0.5], restitution: 0.55, friction: 0.35, density: 1.2, mesh: m });
      try { b.body.setLinvel({ x: (Math.random() - 0.5) * 2, y: 1.2, z: (Math.random() - 0.5) * 2 }, true); } catch (er) { /* 略過 */ }
      pearls.push({ m, b, t: 0 });
    }
    setTimeout(() => { const gone = pearls.splice(0, 6); gone.forEach((p) => { W3D.anim.tween(p.m.scale, 0.01, 500, { ease: 'in' }).then(() => { try { phys.remove(p.b); } catch (er) { /* 略過 */ } root0().remove(p.m); p.m.geometry.dispose(); }); }); }, 4200);
    say((def.shake && def.shake.say) || '搖出了幾顆珍珠');
  } catch (er) { console.warn('[space] 物理載入失敗', er); }
}
const root0 = () => room.root || ctx.root;
function floorTap(e) {
  if (!floorMesh) return; const hit = stage.pick(e.x, e.y, [floorMesh], { recursive: false }); if (!hit) return;
  room.floorTap && room.floorTap(hit.point, ctx);
}

/* ───────────────────────── 裝修 ───────────────────────── */
let decoTab = 'wall';
function pickDeco(f) {
  if (!f || f.fixed) { selected = null; hideCard(); return; }
  audio && audio.sfx('tap'); showCard(f, true);
}
function openDeco(on) {
  const tray = $('#sptray');
  if (on) {
    hideCard(); setMode('deco'); $('#spdeco').setAttribute('aria-pressed', 'true');
    tray.hidden = false; renderTray(); requestAnimationFrame(() => tray.classList.add('on'));
    const dp = def.camera.deco || def.camera.home; stage.rig.shot && stage.rig.flyTo({ pos: dp.pos, look: dp.look }, reduced() ? 1 : 900);
  } else {
    setMode('live'); $('#spdeco').setAttribute('aria-pressed', 'false'); tray.classList.remove('on'); setTimeout(() => { tray.hidden = true; }, 500); hideCard(); hint('', 0);
    Store.save(true); say('房間已存好');
  }
}
function renderTray() {
  const tray = $('#sptray'), d = room.decor, tabs = Object.keys(d);
  const names = { wall: '牆面', floor: '地板', frame: '窗框', extra: '氛圍' };
  const list = d[decoTab] || [];
  tray.innerHTML = `<div class="hd"><b>自由裝修</b><span>拖動家具　來回快拖可以搖一搖</span></div>
  <div class="tabs" data-wk-capsule="sp-deco">${tabs.map((t) => `<button data-tab="${t}" class="${t === decoTab ? 'on' : ''}">${names[t] || t}</button>`).join('')}</div>
  <div class="sw">${list.map((o) => `<button data-id="${o.id}" class="${(rs[decoTab] || list[0].id) === o.id ? 'on' : ''}" aria-label="${o.name}"><i style="background:${o.css}"></i>${o.name}</button>`).join('')}</div>
  <div class="acts"><button data-do="reset">還原擺設</button><button data-do="mix">混搭</button><button class="pri" data-do="done">完成</button></div>`;
}
$('#sptray').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; audio && audio.sfx('tap');
  if (b.dataset.tab) { decoTab = b.dataset.tab; renderTray(); }
  else if (b.dataset.id) { rs[decoTab] = b.dataset.id; Store.save(); applyDecor(); renderTray(); }
  else if (b.dataset.do === 'done') openDeco(false);
  else if (b.dataset.do === 'mix') collectSheet('mix');
  else if (b.dataset.do === 'reset') {
    furn.forEach((f) => { delete rs.layout[f.id]; applyLayout(f, true); }); Store.save(); say('擺設已還原');
  }
});
function applyDecor(quiet) { room.applyDecor && room.applyDecor(rs, quiet); }

/* ───────────────────────── 日夜・天氣・屋頂 ───────────────────────── */
function autoNight() { const h = new Date().getHours(); return h < 6 || h >= 18 ? 1 : 0; }
function setTime(mode, quiet) {
  S.time = mode; Store.save();
  const n = mode === 'night' ? 1 : mode === 'day' ? 0 : autoNight();
  live.nightTarget = n; if (quiet) live.night = n;
  const night = n > 0.5, b = $('#sptime');
  b.setAttribute('aria-pressed', night ? 'true' : 'false'); b.setAttribute('aria-label', night ? '切換為日間' : '切換為夜間');
  $('#sptimeic').innerHTML = night ? '<path d="M20 14.2A8.2 8.2 0 1 1 9.8 4a6.6 6.6 0 0 0 10.2 10.2z"/>' : '<circle cx="12" cy="12" r="4.2"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M5.6 18.4l1.6-1.6M16.8 7.2l1.6-1.6"/>';
  room && room.setNight && room.setNight(n, quiet);
}
function setWeather(name, quiet) {
  S.weather = name; Store.save(); live.weather = name; weather.set(name); $('#spwic').innerHTML = svg(name === 'clear' ? 'fair' : name).replace(/^<svg[^>]*>|<\/svg>$/g, '');
  room && room.setWeather && room.setWeather(name, quiet);
  if (!quiet) { say('天氣：' + wxName(name)); audio && audio.sfx(name === 'storm' ? 'whoosh' : 'switch'); }
}
function setRoof(on, quiet) {
  S.roof = !!on; Store.save(); $('#sproof').setAttribute('aria-pressed', on ? 'true' : 'false');
  room && room.setRoof && room.setRoof(!!on, quiet); if (!quiet) say(on ? '透明屋頂：開' : '透明屋頂：關');
}
const WXT = {
  ocean: { sub: '窗外的海水、光柱與房裡的燈會一起改變。', n: { clear: '澄澈', rain: '氣泡', snow: '海雪', storm: '暗流', fog: '濁霧' } },
  vapor: { sub: '玻璃牆外的天色、漂浮的光與房裡的色溫會一起改變。', n: { clear: '晴朗', rain: '細雨', snow: '星塵', storm: '雷雨', fog: '薄霧' } },
  christmas: { sub: '窗外的雪景與壁爐的火光會一起改變。', n: { clear: '晴朗', rain: '冬雨', snow: '大雪', storm: '暴風雪', fog: '雪霧' } },
  valentine: { sub: '窗外的巧克力山丘與房裡的暖光會一起改變。', n: { clear: '晴朗', rain: '糖雨', snow: '糖霜', storm: '雷雨', fog: '甜霧' } },
  gothic: { sub: '窗外的黃昏與月色、燭火的影子會一起改變。', n: { clear: '晴朗', rain: '夜雨', snow: '飄雪', storm: '雷雨', fog: '濃霧' } }
};
const wxName = (k) => { const t = WXT[roomId]; return (t && t.n[k]) || (WEATHER.find((x) => x[0] === k) || [k, k])[1]; };
function weatherSheet() {
  if (live.mode === 'deco') openDeco(false);
  const cur = S.weather, tm = S.time, t = WXT[roomId] || WXT.ocean;
  const s = sheet(`<h2>天氣與時間</h2><p class="sub">${t.sub}</p>
    <div class="chips" data-wk-capsule="sp-wx">${WEATHER.map(([k]) => `<button data-w="${k}" class="${cur === k ? 'on' : ''}" aria-label="${wxName(k)}">${svg(k === 'clear' ? 'fair' : k)}${wxName(k)}</button>`).join('')}</div>
    <div class="seg" data-wk-capsule="sp-tm"><button data-t="day" class="${tm === 'day' ? 'on' : ''}">日間</button><button data-t="auto" class="${tm === 'auto' ? 'on' : ''}">跟著時間</button><button data-t="night" class="${tm === 'night' ? 'on' : ''}">夜間</button></div>`);
  let closeT = 0;
  s.el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; audio && audio.start();
    if (b.dataset.w) { setWeather(b.dataset.w); s.el.querySelectorAll('[data-w]').forEach((x) => x.classList.toggle('on', x === b)); }
    if (b.dataset.t) { setTime(b.dataset.t); s.el.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('on', x === b)); }
    clearTimeout(closeT); closeT = setTimeout(() => closeSheet(), 900);   // 選完自動收起，才看得到效果
  });
}
/** 樓層小圖示：一棟房子（屋頂＝閣樓、屋身＝主屋、地面＝花園、地底＝地下室），這一層塗滿。 */
function floorIcon(id) {
  const P = { attic: '<path d="M5 13.5 17 5l12 8.5z"/>', main: '<rect x="7.5" y="13.5" width="19" height="8.5" rx="1"/>', garden: '<path d="M2.5 24h29v2.4h-29z"/><path d="M28 24c0-2.6 1.2-4.2 2.6-5M28 24c-.4-2-1.6-3.2-3-3.6"/>', cellar: '<rect x="9" y="28" width="16" height="5" rx="1"/>' };
  return '<svg viewBox="0 0 34 35" aria-hidden="true">' + Object.keys(P).map((k) => `<g class="${k === id ? 'on' : ''}">${P[k]}</g>`).join('') + '</svg>';
}
function roomsSheet() {
  const ids = Object.keys(ROOMS), cur = roomId, nm = levels ? levels.names() : {}, lv0 = levels ? levels.cur : 'main';
  const fl = levels ? `<p class="lbl">這棟房子</p><div class="floorsel">${['attic', 'main', 'garden', 'cellar'].map((id, i) => `<button data-lv="${id}" class="${id === lv0 ? 'cur' : ''}" style="--i:${i}">${floorIcon(id)}<b>${LAYOUT[id].zh}</b><small>${id === 'main' ? def.zh : nm[id] || ''}</small></button>`).join('')}</div>
    <button class="btn ghost" data-lv="house">看整棟剖面</button><p class="lbl">切換房間</p>` : '';
  const s = sheet(`<h2>${levels ? '樓層與房間' : '切換房間'}</h2><p class="sub">${levels ? '點一層樓飛過去；房間每間各自存檔，天氣與時間共用。' : '五個開場對應五個房間。擺設每間各自存檔，天氣與時間五間共用。'}</p>${fl}
    <button class="btn ghost" data-atlas>3D 主題地圖 · 左右滑動</button>
    <div class="rooms">${ids.map((id, i) => { const r = ROOMS[id]; return `<button class="room ${id === cur ? 'cur' : ''}" data-r="${id}" ${r.ready ? '' : 'disabled'} style="--i:${i};background:linear-gradient(150deg, ${r.g[0]}, ${r.g[1]})"><em>${id === cur ? '目前' : r.ready ? '前往' : '即將開放'}</em><b>${r.zh}</b><span>${r.note}</span></button>`; }).join('')}</div>`);
  s.el.addEventListener('click', (e) => {
    if (e.target.closest('[data-atlas]')) { closeSheet(); Store.save(true); window.WOS.go('Atlas.html?room=' + roomId); return; }
    const lb = e.target.closest('[data-lv]'); if (lb && levels) { closeSheet(); audio && audio.sfx('whoosh'); const id = lb.dataset.lv; setTimeout(() => { id === 'house' ? levels.house() : levels.go(id); }, 260); return; }
    const b = e.target.closest('[data-r]'); if (!b || b.disabled) return; if (b.dataset.r === cur) { closeSheet(); return; } switchRoom(b.dataset.r); });
}
/** 換房間：夜色先蓋住這一間，存好目前的狀態，再載入另一間（每間房各自存檔；到了新房間播短版甦醒）。 */
function switchRoom(id) {
  const r = ROOMS[id]; if (!r || !r.ready) return;
  closeSheet(); Store.save(true); S.room = id; Store.save(true);
  const veil = $('#spveil'); veil.style.background = r.night; sp.style.setProperty('--ac', r.ac); $('#spcap').textContent = r.zh; progV = 0; progress(0); veilOn(); audio && audio.sfx('whoosh');
  setTimeout(() => { location.replace('Space.html?room=' + id + (q.get('q') ? '&q=' + q.get('q') : '')); }, reduced() ? 60 : 720);
}
function moreSheet() {
  const sw = (id, on) => `<span class="sw2 ${on ? 'on' : ''}" data-sw="${id}" role="switch" aria-checked="${on}"></span>`;
  const row = (id, t, sub, on) => `<button class="li" data-row="${id}"><span class="t"><b>${t}</b><small>${sub}</small></span>${sw(id, on)}</button>`;
  const s = sheet(`<h2>房間設定</h2><p class="sub">${def.zh} · 擺設、天氣與時間都存在這台裝置。</p>
    <div class="list">
      ${row('sound', '空間音訊', def.soundSub || (roomId === 'ocean' ? '靠近水族箱、收音機、窗戶時聲音會變大' : '靠近收音機、窗戶與主角家具時聲音會變大'), S.sound)}
      ${row('amb', def.ambLabel || '深海環境音', def.ambSub || '低頻水流、氣泡與遠方鯨歌', ctx.ambient())}
      ${row('start', '開機後先進房間', '播完開場動畫，直接進這個房間', S.start === 'room')}
    </div>
    <p class="lbl">畫質</p>
    <div class="seg" id="spq" data-wk-capsule="sp-q"><button data-q="auto">自動</button><button data-q="ultra">極致</button><button data-q="high">高</button><button data-q="mid">中</button><button data-q="low">低</button></div>
    <button class="btn ghost" data-do="intro" style="margin-top:14px">重播甦醒動畫</button>
    ${host&&window.top.YWVoyage?'<button class="btn ghost" data-do="voyage">帶房間主題章到旅途手帳</button>':''}
    <button class="btn ghost" data-do="home">回到手機桌面</button>`);
  const mark = () => s.el.querySelectorAll('#spq button').forEach((b) => b.classList.toggle('on', b.dataset.q === (S.ultra && W3D.quality === 'high' ? 'ultra' : W3D.quality)));
  mark();
  s.el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.q) { setQuality(b.dataset.q); mark(); say('畫質：' + b.textContent); return; }
    if (b.dataset.do === 'voyage') {
      if (window.top.YWVoyage?.present(window)) closeSheet();
      else say('請等房間載入後再試一次');
      return;
    }
    if (b.dataset.do === 'home') { closeSheet(); setTimeout(() => back(), 200); return; }
    if (b.dataset.do === 'intro') { closeSheet(); if (levels && levels.cur !== 'main') { levels.go('main').then(() => setTimeout(() => intro('short', true), 300)); return; } setTimeout(() => intro('short', true), 450); return; }
    const id = b.dataset.row; if (!id) return; const sw2 = b.querySelector('.sw2'); const on = !sw2.classList.contains('on'); sw2.classList.toggle('on', on); sw2.setAttribute('aria-checked', on);
    audio && audio.start();
    if (id === 'sound') { S.sound = on; Store.save(); audio && audio.setMuted(!on); }
    if (id === 'amb') ctx.ambient(on);
    if (id === 'start') { S.start = on ? 'room' : 'phone'; Store.save(true); say(on ? '之後開機會直接進入房間' : '之後開機先到手機桌面'); }
  });
}
function back() { try { if (window.WOS) { window.WOS.back(); return; } } catch (e) { /* 略過 */ } history.length > 1 ? history.back() : (location.href = 'Home.dc.html'); }

/* ───────────────────────── HUD ───────────────────────── */
function wireHUD() {
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-act]'); if (!b || !sp.contains(b)) return;
    audio && audio.start();
    const a = b.dataset.act;
    if (a === 'back') { audio && audio.sfx('tap'); back(); }
    else if (a === 'reset') { if (live.mode === 'house') return; shot('home', reduced() ? 1 : 1000); audio && audio.sfx('whoosh'); }
    else if (a === 'time') { const n = live.nightTarget > 0.5 ? 'day' : 'night'; setTime(n); audio && audio.sfx('switch'); say(n === 'night' ? '夜間' : '日間'); }
    else if (a === 'roof') setRoof(!S.roof);
    else if (a === 'deco') openDeco(live.mode !== 'deco');
    else if (a === 'photo') openPhoto();
    else if (a === 'more') moreSheet();
    else if (a === 'collect') collectSheet();
    else if (a === 'weather') weatherSheet();
    else if (a === 'rooms') roomsSheet();
    else if (a === 'floors') { if (live.mode === 'deco') openDeco(false); if (live.mode === 'photo') closePhoto(); hideCard(); levels ? levels.toggle() : say('樓層準備中'); audio && audio.sfx('whoosh'); }
    else if (a === 'skip' && introSkip) introSkip();
  });
  document.addEventListener('pointerdown', () => { audio && audio.start(); }, { once: true, capture: true });
  document.addEventListener('wos:hidden', () => { audio && audio.setMuted(true); });
  document.addEventListener('wos:shown', () => {
    audio && audio.setMuted(!S.sound);
    if (weather && live.weather !== S.weather) setWeather(S.weather, true);
    if (room) setTime(S.time, true);
  });
  sp.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (sheetOpen()) closeSheet(); else if (live.mode === 'deco') openDeco(false); else if (live.mode === 'photo') closePhoto(); else if (live.mode === 'house' && levels) levels.exitHouse(); } });
}

/* ───────────────────────── 拍照 ───────────────────────── */
function openPhoto() {
  hideCard(); if (live.mode === 'deco') openDeco(false);
  setMode('photo'); photo = photo || createPhoto({ ctx, sp, audio: () => audio, say, onClose: closePhoto, def });
  photo.open();
}
function closePhoto() { setMode('live'); photo && photo.close(); }

/* ───────────────────────── 開場銜接 ───────────────────────── */
/** 操作提示只在第一次進 3D 房間時出現一次（之後換房間、重進都不再跳）。 */
function firstHint() { if (S.hinted) return; S.hinted = 1; Store.save(true); hint('拖曳旋轉　雙指縮放　點家具互動', 4200); }
async function intro(force, replay) {
  // warmGPU has already drawn this scene from the home camera. A second
  // camera warm-up can take seconds on a software renderer. Keep the first
  // frame there unless the user explicitly requests a cinematic or replay.
  const soft = W3D.gpu?.soft && W3D.Q.tier === 'low';
  const mode = force || q.get('intro') || (reduced() || soft ? 'none' : 'short');
  const veil = $('#spveil'), skip = $('#spskip');
  const ease = (a) => a;
  if (mode === 'none' || reduced()) { room.reveal && room.reveal(1, 1); veilOff(); setMode('live'); firstHint(); return; }
  introRunning = true; setMode('intro'); const full = mode === 'full';
  let done = false; const timers = [];
  const wait = (ms) => new Promise((r) => { const h = setTimeout(r, ms); timers.push(h); });
  const finish = () => {
    if (done) return; done = true; introRunning = false; timers.forEach(clearTimeout); skip.hidden = true; introSkip = null;
    room.reveal && room.reveal(1, 1); room.awake && room.awake(1); veilOff(); stage.rig.lock(false);
    stage.rig.flyTo(def.camera.home, 600).catch(() => {}); setMode('live'); audio && audio.start();
    firstHint();
  };
  introSkip = finish; skip.hidden = !full;
  if (replay) veilOn();
  stage.rig.lock(true);
  const I = def.camera.intro; stage.rig.jump(full ? I.from : I.fromShort);
  room.reveal && room.reveal(0, 0); room.awake && room.awake(0);
  stage.step && stage.step(0.016); stage.render && stage.render();
  // 軟體算圖：開場第一格（牆與家具收起來的樣子）也先等 GPU 畫好再拿掉遮罩（有顯示卡時馬上過）
  try { if (stage.warm) await stage.warm(); } catch (e) { /* 略過 */ }
  if (done) return;
  await wait(full ? 350 : 120); if (done) return;
  veilOff();                                                     // 夜色淡出，露出特寫
  if (full) {
    await wait(700); if (done) return;
    // 03–06：場景展開（牆升起、家具由近到遠長出來）
    const rev = { v: 0 }; W3D.anim.tween(rev, { v: 1 }, 2600, { ease: 'inOut', onUpdate: () => room.reveal && room.reveal(rev.v, 0), force: true });
    await wait(1500); if (done) return;
    // 06–08：鏡頭拉遠到預設角度
    stage.rig.flyTo(def.camera.home, 2300).catch(() => {});
    await wait(2200); if (done) return;
    // 08–10：甦醒（燈亮、水母浮起、環境音）
    audio && audio.start(); const aw = { v: 0 }; W3D.anim.tween(aw, { v: 1 }, 2000, { ease: 'out', onUpdate: () => room.awake && room.awake(aw.v), force: true });
    await wait(1700);
  } else {
    const rev = { v: 0 }; W3D.anim.tween(rev, { v: 1 }, 1100, { ease: 'out', onUpdate: () => room.reveal && room.reveal(rev.v, 0), force: true });
    stage.rig.flyTo(def.camera.home, 1500).catch(() => {});
    const aw = { v: 0 }; W3D.anim.tween(aw, { v: 1 }, 1400, { ease: 'out', onUpdate: () => room.awake && room.awake(aw.v), force: true });
    await wait(1400);
  }
  finish();
}

/* ───────────────────────── 主題混搭與模型收藏 ───────────────────────── */
const mixSrc = new Map();
async function mixSource(theme) {
  if (mixSrc.has(theme)) return mixSrc.get(theme);
  const d = theme === roomId ? def : (await ROOMS[theme].load()).default;
  const src = { d, table: d.matTable ? d.matTable(W3D, T) : {}, cache: new Map() }; mixSrc.set(theme, src); return src;
}
async function loadMixModel(theme, item) {
  const src = await mixSource(theme), canon = src.d.canon || {};
  const m = await loadModel(W3D, '../assets/models/space/' + src.d.dir + '/' + item.glb + '.glb');
  m.traverse((o) => { if (o.isMesh && o.material) { if (canon[o.material.name]) o.material.name = canon[o.material.name]; o.userData.mn = o.material.name; } });
  W3D.assets.applyMaterials(m, src.table, { cache: src.cache });
  m.traverse((o) => { if (o.isMesh) o.castShadow = item.kind !== 'surface'; });
  return m;
}
/** 混搭擺件放進房間前：依材質家族合併成幾個 mesh（和內建家具同一套機制），陰影交給房間重新分配（整間房仍然最多 8 個投影物）。 */
function adoptMix(f, model) { try { room.adopt && room.adopt(f, model, furn); } catch (e) { console.warn('[space] adopt', f.id, e); } }
function freeSpot(f) {
  // 整間房掃一遍（每 0.2 公尺一格），從房間中間偏前往外找第一個放得下的位置
  const B = room.bounds, [hx, hz] = halfExt(f, 0), cands = [];
  const rc = room.center || [0, 0, 0];
  for (let x = B.minX + hx; x <= B.maxX - hx + 1e-6; x += 0.2) for (let z = B.minZ + hz; z <= B.maxZ - hz + 1e-6; z += 0.2) cands.push([+x.toFixed(2), +z.toFixed(2), Math.hypot(x - rc[0] - 0.2, (z - rc[2] - 0.8) * 1.3)]);
  cands.sort((a, b) => a[2] - b[2]);
  for (const c of cands) if (!blocked(f, c[0], c[1], 0)) return { x: c[0], z: c[1] };
  // 房間已經擺滿：至少不要跨在平台邊上或插進靜態擺設裡（會和別的家具疊在一起，再拖開就好）
  for (const c of cands) if (!(room.blockAt && room.blockAt(c[0], c[1], hx, hz, f))) return { x: c[0], z: c[1] };
  return { x: rc[0], z: rc[2] };
}
async function spawnMix(rec, fresh) {
  const isCol = rec.theme === 'collect', item = isCol ? Collect.COLLECT.find((c) => c.id === rec.item) : (Collect.MIX[rec.theme] || []).find((x) => x.id === rec.item);
  if (!item) return null;
  const g = new T.Group(); g.name = 'f:' + rec.id;
  let mixModel = null;
  if (isCol) { g.add(Collect.buildProp(T, W3D, item.id)); }
  else { mixModel = await loadMixModel(rec.theme, item); g.add(mixModel); }
  const sc = isCol ? 2.2 : item.scale || 0.6, kind = isCol ? 'surface' : item.kind || 'floor';
  g.scale.setScalar(sc); root0().add(g);
  const fp = isCol ? item.fp * 1.2 : (item.fp || [0.8, 0.8]);
  const f = { id: rec.id, name: item.name, kind, group: g, footprint: Array.isArray(fp) ? fp : [fp, fp], home: { x: 0, y: 0, z: 0, ry: 0 }, tip: item.tip || (isCol ? item.hint + '，解鎖的收藏品。' : '從' + Collect.THEME_NAME[rec.theme] + '搬來的擺件。'), mix: true, def: { scale: sc }, theme: rec.theme };
  const coffee = byId.get(room.mixHost || 'coffee');
  if (kind === 'surface' && coffee) { const k = (rs.mix || []).findIndex((m) => m.id === rec.id); f.home = { x: coffee.group.position.x + (k % 3 - 1) * 0.28, z: coffee.group.position.z + 0.28 * (Math.floor(k / 3) % 2 ? 1 : -1), y: (coffee.topY || 0.44) + lvl(coffee.group.position.x, coffee.group.position.z), ry: 0, on: 'coffee' }; }
  else { const sp = freeSpot(f); f.home = { x: sp.x, y: room.floorY || 0, z: sp.z, ry: 0 }; }
  f.act = async (c, ff) => { audio && audio.sfx('chime'); const y0 = ff.group.position.y; await W3D.anim.tween(ff.group.position, { y: y0 + 0.16 }, 180, { ease: 'out' }); W3D.anim.tween(ff.group.position, { y: y0 }, 420, { ease: 'outBack' }); stat('mix'); say(ff.name); return false; };
  f.actions = [{ id: 'rm', n: '收回', fn: () => removeMix(f) }];
  f.group.userData.fid = f.id; f.group.traverse((o) => { o.userData.fidRoot = f.id; });
  furn.push(f); byId.set(f.id, f);
  if (mixModel) adoptMix(f, mixModel);
  applyLayout(f);
  if (fresh) { g.scale.setScalar(0.01); W3D.anim.tween(g.scale, sc, 500, { ease: 'outBack' }); saveLayout(f); }
  return f;
}
async function addMix(theme, itemId) {
  rs.mix = rs.mix || []; const rec = { id: 'mix:' + theme + ':' + itemId + ':' + Date.now().toString(36), theme, item: itemId };
  rs.mix.push(rec); Store.save();
  const f = await spawnMix(rec, true); if (!f) { rs.mix.pop(); return; }
  audio && audio.sfx('plop'); say('已放進房間：' + f.name); stat('mix');
}
function removeMix(f) {
  hideCard(); rs.mix = (rs.mix || []).filter((m) => m.id !== f.id); delete rs.layout[f.id]; Store.save();
  W3D.anim.tween(f.group.scale, 0.01, 260, { ease: 'in' }).then(() => { f.group.parent && f.group.parent.remove(f.group); W3D.disposeTree && W3D.disposeTree(f.group); });
  const i = furn.indexOf(f); if (i >= 0) furn.splice(i, 1); byId.delete(f.id); say('已收回：' + f.name); audio && audio.sfx('switch');
}
async function restoreMix() { for (const rec of (rs.mix || []).slice()) { try { await spawnMix(rec, false); } catch (e) { console.warn('[space] mix', rec.id, e); } } }

let thumbs = null;
function collectSheet(tab = 'mix') {
  thumbs = thumbs || createThumbs({ T, stage });
  const st = Collect.stats(), all = Collect.COLLECT, got = all.filter((c) => Collect.unlocked(c.id)).length;
  const themeCss = (t) => `linear-gradient(150deg, ${Collect.THEME_CSS[t][0]}, ${Collect.THEME_CSS[t][1]})`;
  const mixHtml = () => Object.keys(Collect.MIX).map((t, ti) => `<div class="mixgrp" style="--i:${ti};--bg:${themeCss(t)}"><div class="mh"><i></i><b>${Collect.THEME_NAME[t]}</b>${t === roomId ? '<em>這間</em>' : ''}</div>
    <div class="mgrid">${Collect.MIX[t].map((it) => `<button class="mtile" data-mix="${t}:${it.id}" data-th="mix:${t}:${it.id}"><span class="th"><img alt="" hidden></span><b>${it.name}</b><small>放進房間</small></button>`).join('')}</div></div>`).join('');
  const colHtml = () => `<div class="cgrid">${all.map((c, i) => { const n = Math.min(c.n, st[c.stat] || 0), ok = Collect.unlocked(c.id), pct = Math.round(n / c.n * 100);
    return `<div class="citem ${ok ? 'ok' : ''}" style="--i:${i};--bg:${themeCss(c.theme)}"><div class="cv" data-th="col:${c.id}"><img alt="" hidden><em>${c.kind === 'festive' ? '節慶' : '特殊'}</em></div><b>${ok ? c.name : '？？？'}</b><small>${ok ? Collect.THEME_NAME[c.theme] : c.hint}</small>
      ${ok ? `<button data-col="${c.id}">擺放</button>` : `<div class="pg"><i style="width:${pct}%"></i></div><span>${n} / ${c.n}</span>`}</div>`; }).join('')}</div>`;
  const s = sheet(`<h2>收藏與混搭</h2><p class="sub">五個主題的家具可以互相擺放；互動累積到次數，會解鎖特殊家具與節慶擺件。</p>
    <div class="seg" id="spct" data-wk-capsule="sp-ct"><button data-t="mix" class="${tab === 'mix' ? 'on' : ''}">混搭擺設</button><button data-t="col" class="${tab === 'col' ? 'on' : ''}">模型收藏 ${got}/${all.length}</button></div><div class="pane" id="sppane">${tab === 'mix' ? mixHtml() : colHtml()}</div>`, { cls: 'collect' });
  const pane = s.el.querySelector('#sppane');
  let gen = 0;
  const fillThumbs = async () => {
    const my = ++gen;
    for (const el of pane.querySelectorAll('[data-th]')) {
      if (my !== gen || !pane.isConnected) return;
      const [kind, a, b] = el.dataset.th.split(':'), img = el.querySelector('img'); if (!img) continue;
      const url = await thumbs.get(el.dataset.th, async () => {
        if (kind === 'col') return Collect.buildProp(T, W3D, a);
        const it = Collect.MIX[a].find((x) => x.id === b); return loadMixModel(a, it);
      });
      if (my !== gen || !url) continue; img.src = url; img.hidden = false; requestAnimationFrame(() => img.classList.add('on'));
    }
  };
  s.el.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return; audio && audio.start();
    if (b.dataset.t) { s.el.querySelectorAll('#spct button').forEach((x) => x.classList.toggle('on', x === b)); pane.classList.remove('in'); void pane.offsetWidth; pane.innerHTML = b.dataset.t === 'mix' ? mixHtml() : colHtml(); pane.classList.add('in'); audio && audio.sfx('tap'); fillThumbs(); }
    else if (b.dataset.mix) { const [t, id] = b.dataset.mix.split(':'); b.disabled = true; b.querySelector('small').textContent = '載入中…'; closeSheet(); await addMix(t, id); }
    else if (b.dataset.col) { closeSheet(); await addMix('collect', b.dataset.col); }
  });
  pane.classList.add('in'); setTimeout(fillThumbs, 350);
}

function dispose(keepLife) {
  try { if (!keepLife) life && life.dispose(); } catch (e) { /* 略過 */ }
  try { levels && levels.dispose(); } catch (e) { /* 略過 */ }
  try { audio && audio.dispose(); weather && weather.dispose(); (mainRoom || room) && (mainRoom || room).dispose && (mainRoom || room).dispose(); phys && phys.dispose && phys.dispose(); stage && stage.dispose(); } catch (e) { /* 略過 */ }
}

boot().catch((er) => {
  console.error('[space] boot', er);
  const net = loadStat.failed > 0 || !navigator.onLine || /fetch|network|load|HTTP|import|module|abort/i.test((er && (er.name + ' ' + er.message)) || '');
  if (net) fail('房間還沒載完', '有幾個模型沒有抓到，多半是網路不穩。已經抓到的會留著，再試一次通常就好。', true);
  else fail('房間打不開', '這間房間在佈置的時候出了問題。可以再試一次，或先回到桌面。', true);
});
