/* ═══════════════════════════════════════════════════════════════════════════════════════════════
   WARMTH 3D ENGINE — os/w3d.js（three.js r187，原生 ES module，不需要打包）
   給圓桌會議、狼人殺、心象美術館、骰子大富翁共用：場景管理、畫質分級、材質庫、環境貼圖、攝影機、動畫狀態機、人物、物理、資源快取。
   活文件與自我測試：os/w3d-demo.html（材質牆／光學玻璃＋鏡面地板／人物／物理骰子，右上角有「自我測試」）。

   載入
     <script type="module" src="w3d.js"></script>             之後用 window.W3D；一般 script 可等 window 的 'w3d:ready' 事件
     import W3D from './w3d.js';  const T = W3D.T;             T＝three 本身（vendor/three/three.min.js，只含專案打包進去的那些類別）
   引擎自己的貼圖全部是程式畫的、內建的造型（人物、骰子、玻璃塊…）全部是程式建的，不載入任何外部網路資源；App 用 Blender 做的 GLB 放在站內，用 W3D.assets.model() 載入。
   物理用 vendor/rapier/rapier3d-compat.0.21.0.js（@dimforge/rapier3d-compat，wasm 內嵌；第一次呼叫 W3D.physics 才載入）。

   ── 畫質 ──────────────────────────────────────────────────────────────────────────────────────
   W3D.quality            讀／寫 'high'|'mid'|'low'|'auto'（存 localStorage 'warmth.3d.quality'）。寫入後所有 stage 自動套用。
   W3D.Q                  目前解析出來的設定（同一個物件，內容會更新）：
                          { tier, setting, pixelRatio(≤2), shadows, shadowSize, transmission, transmissionScale, envSize, reflect, reflectScale,
                            density(0…1，場景自己決定物件數量), aa, lights(建議的動態燈數上限), texSize, anisotropy }
                          高：陰影 2048、穿透材質全解析度、平面反射；中：陰影 1024、穿透半解析度、平面反射半解析度；
                          低：沒有陰影／穿透／平面反射，材質自動換成便宜版本，但仍然是完整的 3D 場景。
   W3D.onQuality(cb)      cb(Q, 之前的 tier)；回傳取消函式。 'auto' 依 CPU 核心數、記憶體、螢幕大小、GPU 名稱、是否軟體算圖判斷。
   W3D.reduced            prefers-reduced-motion（也可以寫入 true／false 強制、null 還原）。
   W3D.supported          能不能建立 WebGL2。不能時 W3D.stage() 會丟出 code 為 'W3D_NO_WEBGL' 的 Error（訊息是中文，可直接顯示）。
   W3D.gpu                { ok, renderer, soft, maxTex }

   ── 場景 W3D.stage(el, opts) ──────────────────────────────────────────────────────────────────
   opts：{ fov=40, near=0.1, far=200, bg:'#色碼', env:'gallery'…, envOptions, shadows, alpha（透明底）, preserve（保留繪圖緩衝）,
           exposure=1, fps（限制幀率）, aa, resolution（額外的解析度倍率）, fog:{color,near,far}|{color,density},
           controls:false | { minDist, maxDist, minPolar, maxPolar, minAzimuth, maxAzimuth, bounds:{min:[],max:[]}, rotate, zoom, pan, rotateSpeed, zoomSpeed, damping },
           autoStart=true, autoMaterials=true }
   畫布大小跟著 el 的 clientWidth／clientHeight（ResizeObserver），已處理 bridge.js 把頁面縮放的情況；ACES 色調映射、sRGB 輸出；
   分頁隱藏、元素捲出畫面、頁面被外殼收起（wos:park）時自動暫停。同一個 el 重複建立會先銷毀舊的。
   回傳 stage：
     .scene .camera .renderer .canvas .el .rig .clock{elapsed,delta,running} .time .dt .frame .stats{fps,calls,triangles,ms,geometries,textures}
     .timeScale             時間倍率（慢動作＝0.25）；所有 tween／人物／shader 時間一起變慢
     .add(fn(dt, t))        每幀更新；回傳取消函式
     .start() .stop() .resize() .render() .step(dt)          step＝手動推進一幀（測試、截圖前用）
     .on(type, cb)          手勢：'tap'|'hold'|'holdend'|'drag'|'pinch'|'wheel'|'down'|'up'|'hover'
                              事件物件：{ x, y（clientX／Y）, pointerType, button, shift, pick(objects) → 交點, stage }
                              drag 另有 { phase:'start'|'move'|'end', dx, dy, tx, ty, x0, y0, fromHold, capture() }——在 start 時呼叫 capture() 就不會轉動鏡頭（拖物件用）
                              pinch 另有 { phase, scale, total, dx, dy }
                            場景：'resize'(w,h)|'quality'(Q, 換掉的材質 Map)|'renderer'|'pause'|'resume'|'lost'|'restored'|'dispose'
                            回傳取消函式
     .pick(clientX, clientY, objects?, { all, recursive }) → 最近的交點 { object, point, distance, face, instanceId… } 或 null
                            （不可見的、標了 userData.noPick 的不算）
     .pointOnPlane(clientX, clientY, y=0) → Vector3|null     螢幕座標對到水平面上的點（拖曳用）
     .toScreen(world) → { x, y, visible }                    世界座標 → el 內的像素（直接拿來擺 HTML 標籤）
     .setEnv(name, { background, blur, intensity, rotation }) 換環境貼圖；.env 目前的名字
     .fog(color, near, far) | .fog(color, density) | .fog(null)
     .exposure              讀／寫曝光
     .capture(w, h, { transparent, type, quality }) → dataURL 高解析截圖，不受畫面大小限制（上限 4096）
     .remove(obj)           從場景拿掉並釋放；.clear() 清空場景
     .dispose()             釋放場景裡所有 geometry／material／texture／render target、renderer 與全部監聽；回傳釋放後的 { geometries, textures }
   畫質切換時：W3D.mat.* 做出來的材質會自動換成新畫質的版本（mesh.material 會是新物件；自己留了材質參考的請在
   stage.on('quality') 裡重抓，或在材質上設 userData.w3dKeep＝true 自己處理）；物件的 userData.onQuality(Q, stage) 會被呼叫。
   W3D.disposeTree(obj)   釋放任何一棵物件樹。   W3D.stages   目前活著的 stage（Set）。

   ── 攝影機 stage.rig（或 W3D.rig(camera, dom, opts) 單獨用）──────────────────────────────────
     單指拖曳旋轉、雙指／滾輪縮放、（pan:true 時）雙指或右鍵平移；有阻尼與範圍限制。轉場中使用者一拖就中斷。
     .set({ minDist, maxDist, minPolar, maxPolar, minAzimuth, maxAzimuth, bounds, rotate, zoom, pan, rotateSpeed, zoomSpeed, damping })
     .define(name, { pos:[x,y,z], look:[x,y,z], fov })    .shots（全部鏡頭）
     .shot(name, ms=900, { ease }) → Promise<true|false>    緩動 cubic-bezier(.22,1,.36,1)；reduced motion 時直接切；被中斷回 false
     .flyTo({ pos, look, fov }, ms) → Promise              .jump(pose) 立刻到位
     .follow(object3D, { offset:[x,y,z], lookAhead（秒）, lerp, heading:true（繞到移動方向後面）, ms, fov })   .unfollow()   .following
     .lock(bool)            鎖住使用者操作（轉場照常）     .enabled   整個關掉操作
     .pose() → { pos, look, fov, dist, polar, azimuth }
     .drift({ amp, speed }) 呼吸式的極輕微漂移；.drift(false) 關掉     .spin(弧度／秒) 自動慢轉     .shake(幅度, ms)
     .on('start'|'end'|'change'|'arrive'|'interrupt'|'shot'|'follow', cb)   .busy（轉場中）  .interacting   .target（Vector3）

   ── 材質 W3D.mat.xxx(params) → 新的 material（貼圖共用快取）────────────────────────────────────
   共同參數：color、repeat（數字或 [u,v]）、rotation、normal（法線強度倍率）、res（貼圖解析度）、cheap（true＝強制用低畫質版本），
   其餘任何 three 材質屬性都可以直接帶（例如 { roughness: 0.2, side: T.DoubleSide }）。貼圖 U 是橫紋方向、V 是木紋／刷紋的走向。
     木：walnut 胡桃木（清漆）｜darkWood 深色木｜oak 橡木
     金屬：brushedMetal 拉絲（各向異性）｜brass({polish}) 黃銅｜chrome 鉻｜gold｜silver｜copper｜iron 黑鐵
     織物皮革：leather｜velvet 絲絨（sheen 絨光）｜felt 毛氈
     石：blackStone({polish 0…1}) 黑石（可拋成鏡面）｜marble({tone:'white'|'black'|'green'|'cream'|'rose', polish})｜concrete 混凝土
     其他：paper 紙｜plaster 石膏｜ceramic 釉面陶瓷｜lacquer 烤漆｜plastic｜wax 蠟｜pearl 珍珠（隨視角轉色）
     玻璃：opticalGlass({ variant:'clear'|'dispersive'|'frosted'|'coated', tint, ior, thickness, dispersion, coating, coatingThickness, roughness, sparkle })
           clearGlass({tint}) 薄透明玻璃｜frostedGlass({tint, roughness}) 磨砂｜acrylic({tint}) 壓克力
           高／中畫質＝真正的穿透（折射、色散、厚度衰減、鍍膜虹彩）＋環境貼圖做的「內部閃光」；
           低畫質＝不做穿透，改用環境折射＋菲涅耳透明度的便宜版本，外觀仍像玻璃。
           玻璃請不要開 castShadow（實心的影子很假），改用 fx.caustics／fx.contactShadow。
     water({color, wave, speed}) 水面（法線會流動）｜emissive({color,intensity}) 自發光（乳白燈球感）｜hologram({color, lines, opacity}) 全息投影
   各向異性材質（brushedMetal／brass）用在曲面上，請先 W3D.geo.tangents(geometry)，高光才會順。
   W3D.preload(['walnut','leather',…], onProgress) → Promise   先把貼圖烘好（一幀一個），之後建場景就不會卡。
   W3D.tex：{ Noise(seed) → { perlin, fbm, worley }（都可平鋪）, bake(key, N, fn(u,v,o), { normal }) → { map, rough, normal }, ramp(stops), canvasTexture(canvas, opts) }
           想自己做一組可平鋪的 PBR 貼圖（棋盤格、地磚…）用 bake。

   ── 環境 W3D.env(name, renderer, { size, blur }) → PMREM 貼圖（同名快取）──────────────────────
     'gallery' 深藍黑展廳＋冷白燈帶（玻璃用）｜'studio' 攝影棚｜'warm-room' 暖色室內｜'night-city' 城市夜景｜'candle' 暗＋暖點光｜
     'underwater' 水下｜'neon' 霓虹。   W3D.env.define(name, (h) => { h.dome(top, mid, bottom); h.panel(color, 強度, pos, [寬,高], roll); h.disc(…) })   W3D.env.names()
     一般用 stage.setEnv(name) 就好。

   ── 燈光 W3D.light（陰影會跟著畫質開關、調整解析度）──────────────────────────────────────────
     key({ pos, target, color, intensity, area（陰影涵蓋半徑）, shadow:false })   spot({ pos, target, intensity（燭光，約 30–200）, angle, penumbra, distance })
       target 給了就會對準，不必另外把 light.target 加進場景；之後要移動目標，改完 light.target.position 請呼叫 light.target.updateMatrixWorld()。
     point({ pos, color, intensity, distance })   fill({ sky, ground, intensity })   ambient({ color, intensity })

   ── 幾何 W3D.geo ──────────────────────────────────────────────────────────────────────────────
     roundedBox(w, h, d, r, seg=4, { uv:'face'|'world', uvUnit })
     bevel(shape2D, depth, bevelSize, { segments, curve, center })      擠出＋倒角；shape2D＝T.Shape 或 [[x,y],…]
     shape.roundRect(w,h,r)／circle(r, hole)／poly(points)／arch(w, h, pointed)（哥德尖拱）／star(n, r1, r2)
     lathe([[半徑, 高度],…], seg, { smooth })     tube(points, radius, { closed, segments })     ring(r, tube)
     shard(seed, { size, thickness, facets, bevel, sides, aspect, taper })   不規則、有厚度、有切面與倒角的光學玻璃塊（每個 seed 不同；平面著色）
     convex([{ n:[x,y,z], d }…], bevel)           用一組平面切出任意凸多面體（寶石、晶體）
     scatter(geometry, material, [{ pos, rot, scale, color }…], { castShadow, receiveShadow }) → InstancedMesh
     merge(geometries, groups)   tangents(geometry)   planarUV(geometry, { axis, scale })   boxUV(geometry, scale)
     text(str, { size（一行的世界高度）, color, bg, pad, radius, weight, align, maxChars, stroke, lit, emissive, cutout, both }) → Mesh；mesh.userData.setText(str)
          both:true＝正反兩面都是正的字（桌牌、立牌，從背面看不會變鏡像）。
          半透明的東西（一般文字、光暈）會排在穿透玻璃之後畫，放在玻璃裡面／後面會被擋掉——那種字請用 cutout:true。

   ── 動畫 W3D.anim（由 stage 的時鐘驅動；stage 暫停就停；沒有 stage 時自己跑）──────────────────
     tween(target, to, ms, { ease, delay, onUpdate, onDone, force }) → 控制代碼 { cancel(), finish(), then… }（可 await，true＝跑完）
           to＝{ 屬性: 目標 }，目標可以是數字、顏色、[x,y,z]、Quaternion；target 本身是向量／顏色／四元數時可以直接給值：
           tween(mesh.position, [x,y,z], 800)、tween(mesh.scale, 1.2, 300)、tween(mat.color, '#fff', 300)。reduced motion 時直接到終點（force:true 例外）
     timeline().to(target, to, ms, { with:true（和上一段同時）, at:ms }).call(fn).wait(ms).play() → 可 await；.cancel()；.duration
     spring(value, { stiffness, damping, onUpdate }) → { value, target, set(v), settled }
     ease：outExpo（＝out，≈cubic-bezier(.22,1,.36,1)）、in、inOut、inOutSine、outCubic、outBack（克制的回彈）、linear、bezier(x1,y1,x2,y2)
     fsm({ initial, ctx, states:{ name:{ enter(ctx, payload, from), update(ctx, dt, t), exit(ctx, to) } }, onChange }) → { state, prev, time, go(name, payload), update(dt), is(name) }

   ── 人物 W3D.figure({ avatar, name, color, kind, finish, label }) → Object3D（加進場景後自動更新）────────
     kind:'bust' 風格化半身像（頭、頸、肩胸、底座＋胸前一枚有厚度的頭像徽章；finish:'plaster'|'resin'|'bronze'|'obsidian'）
     kind:'standee' 壓克力立牌（頭像印在裡面、邊緣有光、有底座）
     .setState('idle'|'listen'|'speak'|'think'|'nod'|'away')   發言時前傾＋底座光圈；nod 點完回原狀態；away 變暗低頭
     .lookAt(worldPos | null)   只轉頭（有角度上限、平滑）      .face(worldPos)   整個人轉向
     .setAvatar(url, name)      .setColor(c)      .state      .head      .eyeHeight      .update(dt)
     原點在底座底部、面向 +Z、高約 1.0（bust）／0.55（standee），可以直接 scale。不要 clone()（方法不會跟著複製）。
   W3D.assets.avatar(url, name, { size }) → CanvasTexture：站內路徑、相對路徑、data:、blob:、http(s) 都行；SVG 會先畫進 canvas；
     載入失敗或跨網域不給讀就維持「姓名首字」字標。texture.userData.ready 是 Promise<有沒有換成圖片>。

   ── 物理 const P = await W3D.physics({ gravity }) ─────────────────────────────────────────────
     P.addBox／addRoundBox／addBall／addCylinder({ size|radius|height, pos, rot|quat, type:'dynamic'|'fixed'|'kinematic', mesh, friction, restitution, density, mass, ccd, tag })
     P.addTrimesh({ geometry | mesh })   P.addGround({ y, size })   P.addWalls({ width, depth, height, y, center, roof })
       都回傳 { body, collider, mesh, type, tag, remove() }；有給 mesh 的會自動同步姿態
     P.step(dt)（固定步長累加＋同步）   P.sync()   P.remove(item)   P.onContact(cb({ a, b, speed, strength 0…1, time }))   P.dispose()
     P.record(fn, { maxSeconds }) → 預先模擬到靜止，錄下每一步：{ duration, settled, contacts, sample(i, t, pos, quat), play({ meshes, fix, speed, onContact, onDone }) }
     P.RAPIER／P.world 是原生的 Rapier 物件。
   W3D.dice
     .mesh({ size, color, pip, accent（1 點與 4 點的顏色）, radius, material, pipMaterial }) → 圓角骰子，點數是往裡凹的 3D 凹點
     .topFace(quaternion) → 朝上的點數      .orient(n, yaw) → 讓 n 點朝上的旋轉
     .throw(P, { count, size, from:[x,y,z], impulse:[vx,vy,vz], spin, seed, want:[n,…], keep }) →
        { results, landed, seed, duration, contacts, rest[], play(meshes, { speed, onContact, onDone }) → 可 await }
        結果先決定、動畫照著演：want 給定時物理軌跡完全不變，只把骰子外觀預先轉一個角度，落地朝上的就是指定點數。
        同一個 seed 在同一台裝置上可重現。丟之前要先 addGround／addWalls（骰子之間、與桌面圍欄都是真碰撞）。

   ── 資源 W3D.assets ───────────────────────────────────────────────────────────────────────────
     texture(key, makerFn)   canvasTex(key, w, h, draw(ctx, w, h), { data, repeat, mip })   avatar(url, name)
     model(url, { materials?, cache? }) → Promise<Object3D>   載入 GLB／glTF（靜態網格＋PBR 材質；不支援骨架、動畫、morph、Draco、KTX2）；
          回傳複製體（幾何與材質共用），同網址只下載一次。每個 mesh 預設 castShadow＝receiveShadow＝true；節點的 extras 在 node.userData.extras。
     applyMaterials(root, { 材質名稱或鍵: 參數 | material | (原材質, mesh) => material }, { cache }) → { root, materials: Map, unknown: [] }
          依材質名稱（W3D.mat 的鍵，或 鍵_變體：walnut、velvet_red、blackStone_trim…）把模型的預覽材質換成引擎材質；同名共用一個實例；
          鍵不認得又沒列出來的（例如 canvas_sign）保留原樣、記在 unknown。Blender 做的 GLB 就是這樣上材質：
            const table = await W3D.assets.model('../assets/models/x/table.glb', { materials: { walnut: { repeat: 1.5 }, velvet_red: { color: '#7a0f22' } } });
     dispose(key?)   sweep()   stats()   linger（所有 stage 銷毀後多久自動清空快取，預設 20000 毫秒）

   ── 效果 W3D.fx ───────────────────────────────────────────────────────────────────────────────
     mirrorFloor(size, { color, blur, strength, polish, shape:'circle' }) → 黑色鏡面地板（高／中：柔和的平面反射；低：高拋光＋環境反射）
        .setMirror({ strength, blur })；物件標 userData.noReflect＝true 就不會出現在倒影裡
     caustics(大小|Mesh, { color, scale, speed, intensity, chroma, radial }) → 加法混合的焦散光斑平面
     caustics(SpotLight, opts) → 把動態焦散貼圖設成 light.map（真的投在被照到的表面）；回傳 { texture, dispose() }
     lightShaft({ length, radius, top, color, intensity })（＝godray）體積光錐      dust(count, [寬,高,深]|半徑, { color, size, opacity }) 浮塵
     candle({ height, radius, body, color, wax, intensity, light }) → Group；.setLit(bool, ms)（點光數量受畫質限制）
     contactShadow(size, { opacity })      halo(color, size, opacity) 柔光暈

   ── 其他 ──────────────────────────────────────────────────────────────────────────────────────
     W3D.bus() → { on(type, fn)→off, once, off, emit, clear }        遊戲狀態 → 場景動畫
     W3D.audio.listener(camera, ctx?)／at(object3D, audioNode, { refDistance, maxDistance, out }) → { panner, dispose() }；.context()／.resume()
     W3D.gestures(dom, { filter, slop, holdMs })                      統一的指標手勢（stage 已內建）
     W3D.util { clamp, lerp, sstep, rng(seed), hashStr, v3, col }     W3D.font（中文字體堆疊）     W3D.time.value（共用的 shader 時間）
   ═══════════════════════════════════════════════════════════════════════════════════════════════ */
import * as T from '../vendor/three/three.min.js';
import { detectGPU } from './w3d-gpu.js';

const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const col = (c) => (c && c.isColor ? c.clone() : new T.Color(c == null ? 0xffffff : c));
const v3 = (p, out) => {
  out = out || new T.Vector3();
  if (!p) return out;
  if (p.isVector3) return out.copy(p);
  if (Array.isArray(p)) return out.set(p[0] || 0, p[1] || 0, p[2] || 0);
  return out.set(p.x || 0, p.y || 0, p.z || 0);
};
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
function rng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hashStr(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const warn = (...a) => { try { console.warn('[W3D]', ...a); } catch (e) { /* 略過 */ } };

const W3D = { T, version: '1.0.0' };
W3D.util = { clamp, lerp, sstep, rng, hashStr, v3, col, TAU };

/* ───────────────────────── 事件匯流排 ───────────────────────── */
function bus() {
  const m = new Map();
  const api = {
    on(type, fn) { if (!m.has(type)) m.set(type, new Set()); m.get(type).add(fn); return () => api.off(type, fn); },
    once(type, fn) { const off = api.on(type, (...a) => { off(); fn(...a); }); return off; },
    off(type, fn) { const s = m.get(type); if (s) { if (fn) s.delete(fn); else s.clear(); } },
    emit(type, ...a) { const s = m.get(type); if (!s || !s.size) return 0; [...s].forEach((fn) => fn(...a)); return s.size; },
    clear() { m.clear(); }
  };
  return api;
}
W3D.bus = bus;

/* ───────────────────────── 畫質分級 ───────────────────────── */
const QKEY = 'warmth.3d.quality';
const TIERS = {
  high: { tier: 'high', pixelRatio: 2, shadows: true, shadowSize: 2048, transmission: true, transmissionScale: 1, envSize: 256, reflect: true, reflectScale: 0.75, density: 1, aa: true, lights: 8, texSize: 512, anisotropy: 8 },
  mid: { tier: 'mid', pixelRatio: 1.5, shadows: true, shadowSize: 1024, transmission: true, transmissionScale: 0.5, envSize: 256, reflect: true, reflectScale: 0.5, density: 0.65, aa: true, lights: 5, texSize: 512, anisotropy: 4 },
  low: { tier: 'low', pixelRatio: 1.25, shadows: false, shadowSize: 512, transmission: false, transmissionScale: 0.5, envSize: 128, reflect: false, reflectScale: 0.5, density: 0.35, aa: false, lights: 3, texSize: 256, anisotropy: 2 }
};
const gpu = await detectGPU();
// 流暢優先（設定裡的開關，localStorage warmth.lowpower）
function lowPower() { try { return window.WarmthFluid?.policy.lowQuality || localStorage.getItem('warmth.lowpower') === '1'; } catch (e) { return false; } }
function detectTier() {
  if (lowPower()) return 'low';   // 流暢優先：自動畫質一律用省力的
  const g = gpu, nav = typeof navigator !== 'undefined' ? navigator : {};
  if (!g.ok || g.soft) return 'low';
  const cores = nav.hardwareConcurrency || 4, mem = nav.deviceMemory;
  let s = 0;
  s += cores >= 8 ? 2 : cores >= 6 ? 1 : 0;
  s += mem == null ? 1 : mem >= 8 ? 2 : mem >= 4 ? 1 : mem <= 2 ? -1 : 0;
  if (/Apple|Adreno \(TM\) [67]\d\d|Mali-G7\d|Mali-G[6-9]1\d|Immortalis|RTX|GTX|Radeon|Iris|Arc\b/i.test(g.renderer)) s += 1;
  if (/Mali-4|Mali-T|Adreno \(TM\) [2-5]\d\d|PowerVR|HD Graphics [2-5]\d{3}/i.test(g.renderer)) s -= 2;
  const sw = (typeof screen !== 'undefined' && Math.min(screen.width || 0, screen.height || 0)) || 0;
  // 平板（iPad 等）：螢幕大、像素多，又常常同時開著背景場景，自動畫質最高到 mid
  const tablet = nav.maxTouchPoints > 1 && sw >= 600 && sw <= 1100;
  if (tablet) return s >= 2 ? 'mid' : 'low';
  const phone = sw > 0 && sw < 600 || (nav.maxTouchPoints > 1 && sw < 900);
  if (phone) return s >= 4 ? 'high' : s >= 2 ? 'mid' : 'low';
  return s >= 3 ? 'high' : s >= 1 ? 'mid' : 'low';
}
let qSetting = 'auto';
try { const s = localStorage.getItem(QKEY); if (s === 'high' || s === 'mid' || s === 'low' || s === 'auto') qSetting = s; } catch (e) { /* 略過 */ }
const Q = {};
const qBus = bus();
function resolveQ() {
  const tier = qSetting === 'auto' ? detectTier() : qSetting;
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  Object.assign(Q, TIERS[tier], { setting: qSetting, dpr, pixelRatio: Math.min(2, dpr, TIERS[tier].pixelRatio) });
  if (Q.pixelRatio < 1) Q.pixelRatio = Math.min(1, dpr);
  return Q;
}
resolveQ();
Object.defineProperty(W3D, 'quality', {
  enumerable: true,
  get() { return qSetting; },
  set(v) {
    if (v !== 'high' && v !== 'mid' && v !== 'low' && v !== 'auto') return;
    const prev = Q.tier;
    qSetting = v;
    try { localStorage.setItem(QKEY, v); } catch (e) { /* 略過 */ }
    resolveQ();
    if (Q.tier !== prev) { stages.forEach((s) => s._applyQuality()); qBus.emit('q', Q, prev); assets.sweep(); }
    else qBus.emit('setting', Q);
  }
});
W3D.Q = Q;
// 別的畫面（設定）切了流暢優先或 3D 畫質：這一頁的場景跟著換
try {
  window.addEventListener('wos:fluid', () => {
    if (qSetting !== 'auto') return;
    const prev = Q.tier;
    resolveQ();
    if (Q.tier !== prev) { stages.forEach(st => st._applyQuality()); qBus.emit('q',Q,prev); assets.sweep(); }
  });
  window.addEventListener('storage', (e) => {
    if (e.key !== 'warmth.lowpower' && e.key !== QKEY) return;
    if (e.key === QKEY) { const v = e.newValue || 'auto'; if (v === 'high' || v === 'mid' || v === 'low' || v === 'auto') qSetting = v; }
    const prev = Q.tier;
    resolveQ();
    if (Q.tier !== prev) { stages.forEach((st) => st._applyQuality()); qBus.emit('q', Q, prev); assets.sweep(); }
    else qBus.emit('setting', Q);
  });
} catch (e) { /* 略過 */ }
W3D.onQuality = (cb) => qBus.on('q', cb);
W3D.tiers = TIERS;
const reduceMQ = (() => { try { return window.matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) { return null; } })();
let reduceOverride = null;
Object.defineProperty(W3D, 'reduced', { enumerable: true, get() { return reduceOverride != null ? reduceOverride : window.WarmthFluid?.policy.motion === false || !!(reduceMQ && reduceMQ.matches); }, set(v) { reduceOverride = v == null ? null : !!v; } });
Object.defineProperty(W3D, 'supported', { enumerable: true, get() { return gpu.ok; } });
Object.defineProperty(W3D, 'gpu', { enumerable: true, get() { return gpu; } });

const stages = new Set();
let frameId = 0;                            // 每畫一幀加一（鏡面地板用來確保一幀只反射一次）
const uTime = { value: 0 };                 // 所有會動的 shader 共用的時間
const tickers = new Set();                  // 會隨時間變化的材質／物件：fn(dt, t)
const autos = new Set();                    // 自動更新的物件（人物…）：stage 每幀更新自己場景裡的那些
W3D.time = uTime;

/* ───────────────────────── 資源快取 ───────────────────────── */
const cache = new Map();                    // key → texture／任何可 dispose 的東西
const models = new Map();                   // url → Promise<Object3D>
let lingerT = 0;
const assets = {
  linger: 20000,
  has: (key) => cache.has(key),
  get: (key) => cache.get(key),
  texture(key, maker) {
    let t = cache.get(key);
    if (!t) { t = maker(); if (t && t.userData) t.userData.w3dKey = key; cache.set(key, t); }
    return t;
  },
  canvasTex(key, w, h, draw, opts) {
    return assets.texture(key, () => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const r = draw(c.getContext('2d'), w, h, c);
      return canvasTexture(r && r.getContext ? r : c, opts);
    });
  },
  dispose(key) {
    const one = (k) => { const t = cache.get(k); if (t) { try { t.dispose && t.dispose(); } catch (e) { /* 略過 */ } cache.delete(k); } };
    if (key == null) { [...cache.keys()].forEach(one); models.clear(); bakeCache.clear(); return; }
    one(key); bakeCache.delete(key);
    [...cache.keys()].forEach((k) => { if (k.indexOf(key + '.') === 0) one(k); });
  },
  // 把目前沒有任何場景在用的快取貼圖放掉（畫質切換後舊尺寸的貼圖）
  sweep() {
    if (!stages.size) return;
    const used = new Set();
    stages.forEach((s) => s.scene.traverse((o) => eachMaterial(o, (m) => eachTexture(m, (t) => used.add(t.source)))));
    [...cache.entries()].forEach(([k, t]) => { if (t && t.isTexture && !t.userData.w3dPin && !used.has(t.source)) { t.dispose(); cache.delete(k); bakeCache.delete(k.replace(/\.(map|rough|normal)$/, '')); } });
  },
  stats() { return { textures: cache.size, models: models.size }; }
};
W3D.assets = assets;

function canvasTexture(canvas, opts) {
  opts = opts || {};
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = opts.data ? T.NoColorSpace : T.SRGBColorSpace;
  if (opts.repeat !== false) { t.wrapS = t.wrapT = T.RepeatWrapping; }
  t.anisotropy = opts.anisotropy || Q.anisotropy || 4;
  if (opts.mip === false) { t.generateMipmaps = false; t.minFilter = T.LinearFilter; }
  return t;
}
function eachMaterial(o, fn) { const m = o.material; if (!m) return; if (Array.isArray(m)) m.forEach(fn); else fn(m); }
function eachTexture(m, fn) {
  for (const k in m) { const v = m[k]; if (v && v.isTexture) fn(v, k); }
  if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k] && m.uniforms[k].value; if (v && v.isTexture) fn(v, k); }
}
// 釋放一個物件樹的所有 GPU 資源（快取裡的貼圖只放掉 GPU 那一份，圖還留著，下次用會自動重新上傳）
function disposeTree(root) {
  const seenG = new Set(), seenM = new Set(), seenT = new Set();
  root.traverse((o) => {
    if (o.userData && typeof o.userData.dispose === 'function') { try { o.userData.dispose(); } catch (e) { warn(e); } }
    if (o.geometry && !seenG.has(o.geometry)) { seenG.add(o.geometry); o.geometry.dispose(); }
    eachMaterial(o, (m) => { if (seenM.has(m)) return; seenM.add(m); eachTexture(m, (t) => { if (!seenT.has(t)) { seenT.add(t); t.dispose(); } }); m.dispose(); });
    if (o.isLight && o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
    if (o.isInstancedMesh) o.dispose();
    autos.delete(o);
  });
}
W3D.disposeTree = disposeTree;

/* ───────────────────────── 程序化貼圖：可平鋪的雜訊 ───────────────────────── */
function Noise(seed) {
  const r = rng(seed || 1), p = new Uint8Array(512);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0, t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i];
  const GX = [1, -1, 1, -1, 1.4142, -1.4142, 0, 0], GY = [1, 1, -1, -1, 0, 0, 1.4142, -1.4142];
  // 週期性 Perlin 雜訊：x 以 px 為週期、y 以 py 為週期（整數），回傳約 -1…1
  function perlin(x, y, px, py) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    let x0 = xi % px; if (x0 < 0) x0 += px;
    let y0 = yi % py; if (y0 < 0) y0 += py;
    const x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const a = p[p[x0 & 255] + (y0 & 255)] & 7, b = p[p[x1 & 255] + (y0 & 255)] & 7, c = p[p[x0 & 255] + (y1 & 255)] & 7, d = p[p[x1 & 255] + (y1 & 255)] & 7;
    const n00 = GX[a] * xf + GY[a] * yf, n10 = GX[b] * (xf - 1) + GY[b] * yf, n01 = GX[c] * xf + GY[c] * (yf - 1), n11 = GX[d] * (xf - 1) + GY[d] * (yf - 1);
    const top = n00 + (n10 - n00) * u, bot = n01 + (n11 - n01) * u;
    return (top + (bot - top) * v) * 0.7071;
  }
  function fbm(x, y, oct, px, py, gain) {
    let s = 0, a = 0.5, n = 0; gain = gain == null ? 0.5 : gain;
    for (let i = 0; i < oct; i++) { s += a * perlin(x, y, px, py); n += a; x *= 2; y *= 2; px *= 2; py *= 2; a *= gain; }
    return s / n;
  }
  // 週期性細胞雜訊：回傳 [最近距離, 次近距離, 細胞亂數]
  const W = [0, 0, 0];
  function worley(x, y, px, py) {
    const xi = Math.floor(x), yi = Math.floor(y);
    let f1 = 9, f2 = 9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      let cx = (xi + i) % px; if (cx < 0) cx += px;
      let cy = (yi + j) % py; if (cy < 0) cy += py;
      const h = p[p[cx & 255] + (cy & 255)], h2 = p[p[(cx + 73) & 255] + ((cy + 41) & 255)];
      const dx = xi + i + (h + 0.5) / 256 - x, dy = yi + j + (h2 + 0.5) / 256 - y, dd = dx * dx + dy * dy;
      if (dd < f1) { f2 = f1; f1 = dd; id = h; } else if (dd < f2) f2 = dd;
    }
    W[0] = Math.sqrt(f1); W[1] = Math.sqrt(f2); W[2] = id / 255; return W;
  }
  return { perlin, fbm, worley, rand: r };
}

// 逐像素烘出一組 PBR 貼圖。fn(u, v, o) 要寫入 o.r/o.g/o.b（sRGB 0…1）、o.h（高度 0…1）、o.rough（0…1）、可選 o.metal
const bakeCache = new Map();
function bake(key, N, fn, opts) {
  if (bakeCache.has(key)) return bakeCache.get(key);
  opts = opts || {};
  const H = new Float32Array(N * N), o = { r: 0, g: 0, b: 0, h: 0.5, rough: 0.5, metal: 0 };
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
  const cc = mk(), cr = mk(), cn = mk();
  const xc = cc.getContext('2d'), xr = cr.getContext('2d'), xn = cn.getContext('2d');
  const ic = xc.createImageData(N, N), ir = xr.createImageData(N, N), inn = xn.createImageData(N, N);
  const dc = ic.data, dr = ir.data, dn = inn.data;
  for (let j = 0, k = 0; j < N; j++) {
    const v = 1 - (j + 0.5) / N;
    for (let i = 0; i < N; i++, k++) {
      o.metal = 0; fn((i + 0.5) / N, v, o);
      const q = k * 4;
      dc[q] = clamp(o.r, 0, 1) * 255; dc[q + 1] = clamp(o.g, 0, 1) * 255; dc[q + 2] = clamp(o.b, 0, 1) * 255; dc[q + 3] = 255;
      dr[q] = 255; dr[q + 1] = clamp(o.rough, 0, 1) * 255; dr[q + 2] = clamp(o.metal, 0, 1) * 255; dr[q + 3] = 255;
      H[k] = o.h;
    }
  }
  const s = (opts.normal == null ? 1 : opts.normal) * N / 64;
  for (let j = 0, k = 0; j < N; j++) {
    const ju = (j + N - 1) % N, jd = (j + 1) % N;
    for (let i = 0; i < N; i++, k++) {
      const il = (i + N - 1) % N, ir2 = (i + 1) % N;
      const nx = -(H[j * N + ir2] - H[j * N + il]) * s, ny = (H[jd * N + i] - H[ju * N + i]) * s;
      const l = 1 / Math.sqrt(nx * nx + ny * ny + 1), q = k * 4;
      dn[q] = (nx * l * 0.5 + 0.5) * 255; dn[q + 1] = (ny * l * 0.5 + 0.5) * 255; dn[q + 2] = (l * 0.5 + 0.5) * 255; dn[q + 3] = 255;
    }
  }
  xc.putImageData(ic, 0, 0); xr.putImageData(ir, 0, 0); xn.putImageData(inn, 0, 0);
  const set = {
    map: assets.texture(key + '.map', () => canvasTexture(cc)),
    rough: assets.texture(key + '.rough', () => canvasTexture(cr, { data: true })),
    normal: assets.texture(key + '.normal', () => canvasTexture(cn, { data: true }))
  };
  bakeCache.set(key, set);
  return set;
}
const hex3 = (h) => { const c = new T.Color(h); return [c.r, c.g, c.b].map((x) => (x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055)); };
function ramp(stops) {                       // stops: [[t, '#hex'], …] → fn(t, o)
  const S = stops.map(([t, h]) => [t, hex3(h)]);
  return (t, o) => {
    let i = 0; while (i < S.length - 2 && t > S[i + 1][0]) i++;
    const a = S[i], b = S[i + 1], k = clamp((t - a[0]) / (b[0] - a[0] || 1), 0, 1);
    o.r = a[1][0] + (b[1][0] - a[1][0]) * k; o.g = a[1][1] + (b[1][1] - a[1][1]) * k; o.b = a[1][2] + (b[1][2] - a[1][2]) * k;
  };
}
W3D.tex = { Noise, bake, ramp, canvasTexture };

const texN = (res) => res || Q.texSize || 512;

const WOODS = {
  walnut: { seed: 11, rings: 4, warp: 0.26, ringPow: 2.0, base: 0.2, ringAmt: 0.5, streak: 0.42, fiber: 0.09, cloud: 0.4, poreT: 0.34, poreDark: 0.3, rough: 0.5, normal: 0.4, c: [[0, '#1d100a'], [0.3, '#3d2416'], [0.62, '#6a4326'], [1, '#96693e']] },
  dark: { seed: 23, rings: 6, warp: 0.18, ringPow: 1.6, base: 0.16, ringAmt: 0.36, streak: 0.6, fiber: 0.08, cloud: 0.3, poreT: 0.36, poreDark: 0.36, rough: 0.46, normal: 0.38, c: [[0, '#070504'], [0.4, '#1a110c'], [0.75, '#30201a'], [1, '#4a3324']] },
  oak: { seed: 37, rings: 5, warp: 0.2, ringPow: 2.6, base: 0.38, ringAmt: 0.42, streak: 0.34, fiber: 0.08, cloud: 0.28, poreT: 0.2, poreDark: 0.22, rough: 0.58, normal: 0.5, c: [[0, '#7a5530'], [0.35, '#a87c48'], [0.7, '#c9a26a'], [1, '#e2c591']] }
};
function woodSet(kind, res) {
  const P = WOODS[kind] || WOODS.walnut, N = texN(res);
  return bake('wood-' + kind + '-' + N, N, (() => {
    const nz = Noise(P.seed), rp = ramp(P.c);
    return (u, v, o) => {
      const w1 = nz.fbm(u * 2, v, 3, 2, 1), w2 = nz.perlin(u * 5 + 7.3, v * 2 + 1.7, 5, 2);
      const x = u + w1 * P.warp + w2 * P.warp * 0.22;
      let t = x * P.rings; t -= Math.floor(t);
      const ring = Math.pow(t, P.ringPow) * (1 - sstep(0.93, 1, t));
      const fiber = nz.perlin(u * 96, v * 3, 96, 3) * 0.6 + nz.perlin(u * 220 + 3.1, v * 7, 220, 7) * 0.4;
      const streak = nz.fbm(u * 13, v, 3, 13, 1);
      const cloud = nz.fbm(u * 2 + 3.3, v * 2 + 9.1, 3, 2, 2);
      const pn = nz.perlin(u * 150 + 0.5, v * 9, 150, 9);
      const pore = sstep(P.poreT, P.poreT + 0.25, pn) * (0.55 + 0.45 * ring);
      const k = clamp(P.base + ring * P.ringAmt + streak * P.streak + fiber * P.fiber + cloud * P.cloud, 0, 1);
      rp(k, o);
      const d = 1 - pore * P.poreDark;
      o.r *= d; o.g *= d; o.b *= d;
      o.h = 0.5 + fiber * 0.22 - pore * 0.5 + ring * 0.1;
      o.rough = P.rough + pore * 0.22 - ring * 0.06 + fiber * 0.05;
    };
  })(), { normal: P.normal });
}
function brushedSet(res) {
  const N = texN(res);
  return bake('brushed-' + N, N, (() => {
    const nz = Noise(5), rows = new Float32Array(N), rr = rng(77);
    for (let i = 0; i < N; i++) rows[i] = rr() - 0.5;
    return (u, v, o) => {
      const j = Math.min(N - 1, (v * N) | 0);
      const a = nz.perlin(u * 3, v * 180, 3, 180), b = nz.perlin(u * 5 + 1.7, v * 250, 5, 250), c = nz.perlin(u * 2 + 5.1, v * 96, 2, 96);
      const line = rows[j] * (0.55 + 0.45 * nz.perlin(u * 4 + 9.2, v * 40, 4, 40));
      const h = a * 0.4 + b * 0.32 + c * 0.2 + line * 0.3;
      const g = 0.93 + h * 0.07;
      o.r = o.g = o.b = g; o.h = 0.5 + h * 0.5; o.rough = 0.5 + h * 0.3; o.metal = 1;
    };
  })(), { normal: 0.5 });
}
function leatherSet(res) {
  const N = texN(res);
  return bake('leather-' + N, N, (() => {
    const nz = Noise(41);
    return (u, v, o) => {
      const wx = nz.perlin(u * 6, v * 6, 6, 6) * 0.35, wy = nz.perlin(u * 6 + 4.2, v * 6 + 1.3, 6, 6) * 0.35;
      let w = nz.worley(u * 52 + wx, v * 52 + wy, 52, 52);
      const c1 = sstep(0.0, 0.2, w[1] - w[0]), id = w[2], dome = 1 - w[0] * 0.9;
      w = nz.worley(u * 13 + wy * 0.8 + 3.7, v * 13 + wx * 0.8, 13, 13);
      const c2 = sstep(0.0, 0.08, w[1] - w[0]);
      const fine = nz.perlin(u * 128, v * 128, 128, 128), cloud = nz.fbm(u * 3, v * 3, 3, 3, 3);
      const h = c1 * (0.6 + dome * 0.3 + id * 0.1) * (0.82 + 0.18 * c2) + fine * 0.03;
      const g = 0.8 + c1 * 0.14 + cloud * 0.14 + (id - 0.5) * 0.05;
      o.r = o.g = o.b = clamp(g, 0, 1); o.h = h; o.rough = 0.62 - c1 * 0.2 + fine * 0.05 + (1 - c2) * 0.1;
    };
  })(), { normal: 0.42 });
}
function velvetSet(res) {
  const N = texN(res);
  return bake('velvet-' + N, N, (() => {
    const nz = Noise(53);
    return (u, v, o) => {
      const crush = nz.fbm(u * 3, v * 3, 4, 3, 3), pile = nz.perlin(u * 14 + crush * 2, v * 5, 14, 5);
      const fuzz = nz.perlin(u * 200, v * 200, 200, 200) * 0.6 + nz.perlin(u * 97 + 2.2, v * 131, 97, 131) * 0.4;
      const g = 0.8 + crush * 0.22 + pile * 0.07 + fuzz * 0.05;
      o.r = o.g = o.b = clamp(g, 0, 1); o.h = 0.5 + fuzz * 0.5 + crush * 0.2; o.rough = 0.9 + fuzz * 0.1;
    };
  })(), { normal: 0.35 });
}
function feltSet(res) {
  const N = texN(res);
  return bake('felt-' + N, N, (() => {
    const nz = Noise(61);
    return (u, v, o) => {
      const a = nz.perlin(u * 70, v * 18, 70, 18), b = nz.perlin(u * 16 + 3.3, v * 76, 16, 76), c = nz.perlin(u * 48 + v * 48, v * 48 - u * 48, 48, 48);
      const w = nz.worley(u * 60, v * 60, 60, 60), cloud = nz.fbm(u * 4, v * 4, 3, 4, 4);
      const fib = Math.abs(a) * 0.4 + Math.abs(b) * 0.4 + Math.abs(c) * 0.3;
      const g = 0.8 + fib * 0.22 + cloud * 0.1 - w[0] * 0.08;
      o.r = o.g = o.b = clamp(g, 0, 1); o.h = fib * 0.9 + (1 - w[0]) * 0.2; o.rough = 0.95;
    };
  })(), { normal: 0.6 });
}
function stoneSet(res) {
  const N = texN(res);
  return bake('blackstone-' + N, N, (() => {
    const nz = Noise(71), rp = ramp([[0, '#07080a'], [0.5, '#101216'], [0.8, '#1c1f26'], [1, '#3a3f4a']]);
    return (u, v, o) => {
      const cloud = nz.fbm(u * 3, v * 3, 5, 3, 3), warp = nz.fbm(u * 2 + 5.5, v * 2 + 2.2, 4, 2, 2);
      const vein = Math.pow(1 - Math.abs(Math.sin(PI * (u * 2 + v * 1 + warp * 1.5))), 26);
      const w = nz.worley(u * 90, v * 90, 90, 90), speck = (1 - sstep(0.02, 0.14, w[0])) * (w[2] > 0.72 ? 1 : 0);
      rp(clamp(0.38 + cloud * 0.7 + vein * 0.5 + speck * 0.6, 0, 1), o);
      o.h = 0.5 + cloud * 0.08 - vein * 0.05; o.rough = 0.5 + cloud * 0.35 + nz.perlin(u * 40, v * 40, 40, 40) * 0.1 - vein * 0.1;
    };
  })(), { normal: 0.12 });
}
const MARBLES = {
  white: { c: [[0, '#6f7480'], [0.3, '#b9bcc2'], [0.6, '#e4e3df'], [1, '#f6f4ee']], vein: -1 },
  black: { c: [[0, '#08090b'], [0.55, '#15171b'], [0.8, '#6b6a66'], [1, '#e9e2d0']], vein: 1 },
  green: { c: [[0, '#0b1f1a'], [0.5, '#17382f'], [0.8, '#5f8f7b'], [1, '#dcebe0']], vein: 1 },
  cream: { c: [[0, '#8b6f4d'], [0.35, '#cdb894'], [0.7, '#eadfc8'], [1, '#f6efe0']], vein: -1 },
  rose: { c: [[0, '#6e3c40'], [0.35, '#b98686'], [0.7, '#e6c9c2'], [1, '#f5e8e2']], vein: -1 }
};
function marbleSet(tone, res) {
  const P = MARBLES[tone] || MARBLES.white, N = texN(res);
  return bake('marble-' + tone + '-' + N, N, (() => {
    const nz = Noise(83 + hashStr(tone) % 97), rp = ramp(P.c);
    return (u, v, o) => {
      const w1 = nz.fbm(u * 2, v * 2, 5, 2, 2), w2 = nz.fbm(u * 4 + 7.7, v * 4 + 3.1, 4, 4, 4);
      const s1 = 1 - Math.abs(Math.sin(PI * (u * 2 + v + w1 * 2.2))), v1 = Math.pow(s1, 6) + Math.pow(s1, 2) * 0.16;
      const v2 = Math.pow(1 - Math.abs(Math.sin(PI * (u * 3 - v * 2 + w2 * 2.6 + 0.4))), 22) * 0.6;
      const v3b = Math.pow(1 - Math.abs(Math.sin(PI * (u * 5 + v * 4 + w1 * 3.5))), 40) * 0.35;
      const vein = clamp(v1 * (0.5 + w2) + v2 + v3b, 0, 1), cloud = nz.fbm(u * 3 + 1.1, v * 3, 4, 3, 3);
      const k = P.vein > 0 ? 0.3 + cloud * 0.35 + vein * 0.8 : 0.84 + cloud * 0.3 - vein * 0.95;
      rp(clamp(k, 0, 1), o);
      o.h = 0.5 - vein * 0.06; o.rough = 0.42 + cloud * 0.2 + vein * 0.12;
    };
  })(), { normal: 0.1 });
}
function concreteSet(res) {
  const N = texN(res);
  return bake('concrete-' + N, N, (() => {
    const nz = Noise(97);
    return (u, v, o) => {
      const cloud = nz.fbm(u * 3, v * 3, 5, 3, 3), stain = nz.fbm(u * 2 + 8.1, v * 5 + 2.2, 3, 2, 5);
      const grain = nz.perlin(u * 180, v * 180, 180, 180) * 0.6 + nz.perlin(u * 90 + 4.4, v * 90, 90, 90) * 0.4;
      const w = nz.worley(u * 38 + cloud * 2, v * 38 + stain * 2, 38, 38), pit = (1 - sstep(0.02, 0.05 + w[2] * 0.09, w[0])) * (w[2] > 0.8 ? 1 : 0);
      const g = 0.6 + cloud * 0.22 + stain * 0.1 + grain * 0.035 - pit * 0.2;
      o.r = g * 0.985; o.g = g; o.b = g * 1.015; o.h = 0.6 + grain * 0.12 + cloud * 0.1 - pit * 0.6; o.rough = 0.86 + grain * 0.08 - cloud * 0.1;
    };
  })(), { normal: 0.7 });
}
function paperSet(res) {
  const N = texN(res);
  return bake('paper-' + N, N, (() => {
    const nz = Noise(101);
    return (u, v, o) => {
      const fib = Math.abs(nz.perlin(u * 60, v * 14, 60, 14)) * 0.5 + Math.abs(nz.perlin(u * 12 + 3.1, v * 64, 12, 64)) * 0.5;
      const grain = nz.perlin(u * 160, v * 160, 160, 160), cloud = nz.fbm(u * 3, v * 3, 3, 3, 3);
      const g = 0.93 + cloud * 0.05 - fib * 0.05 + grain * 0.015;
      o.r = g; o.g = g * 0.985; o.b = g * 0.955; o.h = 0.5 + fib * 0.5 + grain * 0.25; o.rough = 0.92;
    };
  })(), { normal: 0.3 });
}
function waveSet(res) {
  const N = texN(res);
  return bake('waves-' + N, N, (() => {
    const nz = Noise(113);
    return (u, v, o) => {
      const a = nz.fbm(u * 4, v * 4, 4, 4, 4), b = nz.fbm(u * 7 + a * 0.8 + 2.1, v * 6 + 5.5, 3, 7, 6);
      o.r = o.g = o.b = 1; o.h = 0.5 + a * 0.6 + b * 0.35; o.rough = 0.06;
    };
  })(), { normal: 0.8 });
}

/* ───────────────────────── 材質庫 ───────────────────────── */
const KNOWN = new Set(['sparkle', 'color', 'repeat', 'rotation', 'res', 'tint', 'tone', 'polish', 'coating', 'coatingThickness', 'variant', 'intensity', 'normal', 'lines', 'speed', 'cheap', 'wave']);
const phys = (o) => new T.MeshPhysicalMaterial(o);
const std = (o) => new T.MeshStandardMaterial(o);
const cheap = (p) => (p && p.cheap != null ? !!p.cheap : Q.tier === 'low');
function tx(t, p, def) {
  const r = p && p.repeat != null ? (Array.isArray(p.repeat) ? p.repeat : [p.repeat, p.repeat]) : def || [1, 1];
  const rot = (p && p.rotation) || 0;
  if (r[0] === 1 && r[1] === 1 && !rot) return t;
  const c = t.clone(); c.repeat.set(r[0], r[1]); c.rotation = rot; c.center.set(0.5, 0.5); return c;
}
function done(kind, p, m, skip) {
  const rest = {};
  if (p) for (const k in p) if (!KNOWN.has(k) && !(skip && skip.indexOf(k) >= 0) && k in m && p[k] !== undefined) rest[k] = p[k];
  m.setValues(rest);
  m.name = 'w3d:' + kind; m.userData.w3d = { kind, params: p ? Object.assign({}, p) : {}, tier: Q.tier };
  return m;
}
function pbr(kind, p, set, o, def) {
  p = p || {};
  const lo = cheap(p), ns = (o.normalScale == null ? 1 : o.normalScale) * (p.normal == null ? 1 : p.normal);
  const base = { color: col(p.color || o.color || '#ffffff'), metalness: o.metalness || 0, roughness: o.roughness == null ? 1 : o.roughness, envMapIntensity: o.envMapIntensity == null ? 1 : o.envMapIntensity };
  if (set) {
    if (o.useMap !== false) base.map = tx(set.map, p, def);
    base.roughnessMap = tx(set.rough, p, def); base.normalMap = tx(set.normal, p, def);
  }
  let m;
  if (lo && o.low) { m = (o.low.physical ? phys : std)(Object.assign(base, o.low.values || {})); }
  else m = phys(Object.assign(base, o.extra || {}));
  if (m.normalMap) m.normalScale.set(ns, ns);
  return done(kind, p, m);
}
const M = {};
function woodMat(kind, name, p, o) {
  return pbr(name, p, woodSet(kind, p && p.res), {
    roughness: o.rough, normalScale: 0.6, extra: { clearcoat: o.coat, clearcoatRoughness: o.coatRough },
    low: { values: { roughness: o.rough * 0.72 } }
  }, [1, 1]);
}
// 胡桃木：巧克力色、看得到年輪與導管，表面一層清漆
M.walnut = (p) => woodMat('walnut', 'walnut', p, { rough: 0.95, coat: 0.7, coatRough: 0.16 });
// 深色木（黑檀／雞翅木感）
M.darkWood = (p) => woodMat('dark', 'darkWood', p, { rough: 0.85, coat: 0.85, coatRough: 0.12 });
// 橡木：淺色、紋理明顯、塗層較霧
M.oak = (p) => woodMat('oak', 'oak', p, { rough: 1, coat: 0.35, coatRough: 0.3 });
// 拉絲金屬：刷紋沿貼圖 U 方向；高光垂直於刷紋拉長
M.brushedMetal = (p) => pbr('brushedMetal', p, brushedSet(p && p.res), {
  color: '#c5c8ce', metalness: 1, roughness: 0.72, normalScale: 0.45, useMap: true,
  extra: { anisotropy: 0.8, anisotropyRotation: PI / 2 }, low: { values: {} }
}, [1, 1]);
M.brass = (p) => pbr('brass', p, brushedSet(p && p.res), {
  color: '#c8a257', metalness: 1, roughness: lerp(0.75, 0.42, clamp((p && p.polish) == null ? 0.6 : p.polish, 0, 1)), normalScale: 0.18, useMap: true,
  extra: { anisotropy: 0.35, anisotropyRotation: PI / 2 }, low: { values: {} }
}, [1, 1]);
M.chrome = (p) => done('chrome', p, std({ color: col((p && p.color) || '#eef1f5'), metalness: 1, roughness: 0.04, envMapIntensity: 1.15 }));
M.gold = (p) => done('gold', p, std({ color: col((p && p.color) || '#e3b65a'), metalness: 1, roughness: 0.16, envMapIntensity: 1.1 }));
M.silver = (p) => done('silver', p, std({ color: col((p && p.color) || '#dfe3e8'), metalness: 1, roughness: 0.2, envMapIntensity: 1.05 }));
M.copper = (p) => done('copper', p, std({ color: col((p && p.color) || '#c77b55'), metalness: 1, roughness: 0.24, envMapIntensity: 1.05 }));
// 黑鐵／槍灰色霧面金屬（鑄鐵燭台、家具腳）
M.iron = (p) => pbr('iron', p, concreteSet(p && p.res), { color: '#2b2d31', metalness: 0.9, roughness: 0.62, normalScale: 0.25, useMap: false, low: { values: {} } }, [2, 2]);
M.leather = (p) => pbr('leather', p, leatherSet(p && p.res), {
  color: '#3b2318', roughness: 0.8, normalScale: 0.85, extra: { sheen: 0.1, sheenRoughness: 0.55, sheenColor: col((p && p.color) || '#3b2318').lerp(new T.Color('#ffffff'), 0.25) },   // 絨光只留一點：太強的話平放的皮面在斜看時會泛白，和低畫質差太多
  low: { values: {} }
}, [2, 2]);
// 絲絨：靠 sheen 做絨光（低畫質也保留 sheen，絨光是它的辨識度）
M.velvet = (p) => {
  const c = col((p && p.color) || '#6e0c1e'), sh = c.clone().multiplyScalar(2.8).lerp(new T.Color('#ffffff'), 0.1);
  return pbr('velvet', Object.assign({}, p, { color: c.clone().multiplyScalar(0.4) }), velvetSet(p && p.res), {
    roughness: 1, normalScale: 0.5,
    extra: { sheen: 1, sheenRoughness: 0.3, sheenColor: sh },
    low: { physical: true, values: { sheen: 1, sheenRoughness: 0.3, sheenColor: sh } }
  }, [2, 2]);
};
M.felt = (p) => {
  const c = col((p && p.color) || '#1e5a3c');
  return pbr('felt', p, feltSet(p && p.res), {
    color: c, roughness: 1, normalScale: 0.7, extra: { sheen: 0.3, sheenRoughness: 0.85, sheenColor: c.clone().multiplyScalar(1.6).lerp(new T.Color('#ffffff'), 0.12) }, low: { values: {} }
  }, [3, 3]);
};
// 黑色石材：polish 0（霧面）…1（鏡面拋光）
M.blackStone = (p) => {
  const k = clamp((p && p.polish) == null ? 0.85 : p.polish, 0, 1);
  return pbr('blackStone', p, stoneSet(p && p.res), { roughness: lerp(1.15, 0.1, k), normalScale: lerp(0.5, 0.12, k), envMapIntensity: lerp(0.8, 1.15, k), low: { values: {} } }, [1, 1]);
};
M.marble = (p) => {
  const k = clamp((p && p.polish) == null ? 0.8 : p.polish, 0, 1);
  return pbr('marble', p, marbleSet((p && p.tone) || 'white', p && p.res), {
    roughness: lerp(1.5, 0.3, k), normalScale: 0.3, extra: { clearcoat: k * 0.6, clearcoatRoughness: 0.1 }, low: { values: { roughness: lerp(1.5, 0.22, k) } }
  }, [1, 1]);
};
M.concrete = (p) => pbr('concrete', p, concreteSet(p && p.res), { roughness: 1, normalScale: 0.9, low: { values: {} } }, [1, 1]);
M.paper = (p) => pbr('paper', Object.assign({ side: T.DoubleSide }, p), paperSet(p && p.res), { roughness: 1, normalScale: 0.5, low: { values: {} } }, [1, 1]);
// 石膏／霧面樹脂（半身像用）
M.plaster = (p) => pbr('plaster', p, paperSet(p && p.res), { color: '#e8e4dc', roughness: 0.9, normalScale: 0.35, useMap: false, extra: { sheen: 0.25, sheenRoughness: 0.8, sheenColor: new T.Color('#ffffff') }, low: { values: {} } }, [3, 3]);
M.ceramic = (p) => {
  const c = col((p && p.color) || '#f0ede6');
  return done('ceramic', p, cheap(p) ? std({ color: c, roughness: 0.16, metalness: 0, envMapIntensity: 1.1 })
    : phys({ color: c, roughness: 0.42, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1 }));
};
// 鋼琴烤漆／漆器
M.lacquer = (p) => {
  const c = col((p && p.color) || '#0b0b0e');
  return done('lacquer', p, cheap(p) ? std({ color: c, roughness: 0.07, metalness: 0, envMapIntensity: 1.2 })
    : phys({ color: c, roughness: 0.3, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.1 }));
};
M.plastic = (p) => done('plastic', p, std({ color: col((p && p.color) || '#d94f4f'), roughness: 0.36, metalness: 0 }));
M.wax = (p) => done('wax', p, cheap(p) ? std({ color: col((p && p.color) || '#efe4cc'), roughness: 0.55 })
  : phys({ color: col((p && p.color) || '#efe4cc'), roughness: 0.55, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new T.Color('#fff3da'), emissive: new T.Color('#3a1f08'), emissiveIntensity: 0.25 }));
M.pearl = (p) => {
  const c = col((p && p.color) || '#f4ece6');
  const m = phys({ color: c, roughness: 0.3, metalness: 0.45, iridescence: 1, iridescenceIOR: 1.55, iridescenceThicknessMinimum: 240, iridescenceThicknessMaximum: 460, sheen: cheap(p) ? 0 : 0.5, sheenRoughness: 0.4, sheenColor: new T.Color('#ffd3e2'), envMapIntensity: 1.35 });
  // 珠光：隨視角轉色的一層淡淡虹彩（粉→綠→藍），亮度跟著受光走，暗處不會自己發光
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{
        float pNV = clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
        vec3 pC = 0.5 + 0.5 * cos( 6.2831 * ( pNV * 1.25 + vec3( 0.02, 0.35, 0.68 ) ) );
        outgoingLight += pC * ( 0.12 + 0.88 * pow( 1.0 - pNV, 1.2 ) ) * 0.5 * clamp( dot( outgoingLight, vec3( 0.4 ) ), 0.0, 1.0 );
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'w3d-pearl';
  return done('pearl', p, m);
};
M.emissive = (p) => {
  const c = col((p && p.color) || '#ffd9a0');
  const m = std({ color: c.clone().multiplyScalar(0.12), roughness: 0.32, metalness: 0, emissive: c, emissiveIntensity: (p && p.intensity) == null ? 2 : p.intensity });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float eNV = clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 ); totalEmissiveRadiance *= mix( 0.42, 1.0, eNV * eNV ); }'); };
  m.customProgramCacheKey = () => 'w3d-emissive';
  return done('emissive', p, m);
};

/* 玻璃的「內部閃光」：真實的玻璃塊會在裡面多次折射、全反射，把四周的燈帶折進來；即時算圖做不到，
   這裡用環境貼圖近似——沿折射方向（三色各偏一點＝色散）取樣，再用每個切面各自的虛擬背面反彈一次。
   高／中畫質：疊在真正的穿透材質上（看得穿、又有晶體的光）；低畫質：不做穿透，用它＋菲涅耳透明度撐起玻璃感。 */
function glassPatch(m, o) {
  const U = { uGTint: { value: o.tint }, uGIor: { value: o.ior }, uGDisp: { value: o.disp }, uGBody: { value: o.body == null ? 1 : o.body }, uGThru: { value: o.thru || 0 }, uGBlur: { value: o.blur || 0 }, uGAlpha: { value: o.alpha ? 1 : 0 } };
  m.userData.glass = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uGTint; uniform float uGIor; uniform float uGDisp; uniform float uGBody; uniform float uGThru; uniform float uGBlur; uniform float uGAlpha;')
      .replace('#include <opaque_fragment>', `
      #ifdef ENVMAP_TYPE_PMREM
      {
        vec3 gV = normalize( vViewPosition );
        vec3 gN = normal * sign( dot( normal, gV ) + 1e-5 );
        float gF = pow( 1.0 - clamp( dot( gN, gV ), 0.0, 1.0 ), 3.0 );
        float gL = roughnessToMip( uGBlur );
        vec3 gB = normalize( gN + 0.5 * sin( gN.yzx * 6.0 + gN.zxy * 3.0 + 1.3 ) );
        vec3 r0 = refract( - gV, gN, 1.0 / ( uGIor - uGDisp ) ), r1 = refract( - gV, gN, 1.0 / uGIor ), r2 = refract( - gV, gN, 1.0 / ( uGIor + uGDisp ) );
        vec3 gI, gT;
        gI.r = textureLod( envMap, envMapRotation * transformDirectionByInverseViewMatrix( reflect( r0, gB ), viewMatrix ), gL ).r;
        gI.g = textureLod( envMap, envMapRotation * transformDirectionByInverseViewMatrix( reflect( r1, gB ), viewMatrix ), gL ).g;
        gI.b = textureLod( envMap, envMapRotation * transformDirectionByInverseViewMatrix( reflect( r2, gB ), viewMatrix ), gL ).b;
        outgoingLight += min( gI, vec3( 2.4 ) ) * uGTint * envMapIntensity * uGBody * ( 1.0 - gF );
        if ( uGThru > 0.0 ) {
          gT.r = textureLod( envMap, envMapRotation * transformDirectionByInverseViewMatrix( r0, viewMatrix ), gL ).r;
          gT.g = textureLod( envMap, envMapRotation * transformDirectionByInverseViewMatrix( r1, viewMatrix ), gL ).g;
          gT.b = textureLod( envMap, envMapRotation * transformDirectionByInverseViewMatrix( r2, viewMatrix ), gL ).b;
          outgoingLight += min( gT, vec3( 2.4 ) ) * uGTint * envMapIntensity * uGThru * ( 1.0 - gF );
        }
        if ( uGAlpha > 0.5 ) { diffuseColor.a = mix( diffuseColor.a, 1.0, gF ); outgoingLight /= max( diffuseColor.a, 0.1 ); }
      }
      #endif
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'w3d-glass';
  return m;
}
const GLASS_SKIP = ['dispersion', 'ior', 'thickness', 'roughness', 'transmission', 'attenuationColor', 'attenuationDistance'];
const GLASS_OWN = ['dispersion', 'ior', 'thickness', 'roughness'];
const GLASS_VAR = {
  clear: { dispersion: 0.1, coating: 0, roughness: 0 },
  dispersive: { dispersion: 1.6, coating: 0.1, roughness: 0 },
  frosted: { dispersion: 0, coating: 0, roughness: 0.42 },
  coated: { dispersion: 0.35, coating: 1, roughness: 0.01 }
};
// 光學玻璃。variant：'clear' 透明｜'dispersive' 色散｜'frosted' 磨砂｜'coated' 鍍膜
M.opticalGlass = (p) => {
  p = p || {};
  const V = GLASS_VAR[p.variant] || {}, pick = (k, d) => (p[k] != null ? p[k] : V[k] != null ? V[k] : d);
  const tint = col(p.tint || '#e6eeff'), ior = pick('ior', 1.62), thick = pick('thickness', 0.5), disp = pick('dispersion', 0.5), coat = pick('coating', 0.3), rough = pick('roughness', 0.015);
  const film = { iridescence: coat, iridescenceIOR: 1.55, iridescenceThicknessMinimum: 120, iridescenceThicknessMaximum: p.coatingThickness || 420 };
  let m;
  if (!cheap(p) && Q.transmission) {
    m = phys(Object.assign({
      color: 0xffffff, metalness: 0, roughness: rough, transmission: 1, ior, thickness: thick, dispersion: disp,
      attenuationColor: tint, attenuationDistance: 1.4, specularIntensity: 1, envMapIntensity: 1.5,
      side: Q.tier === 'high' ? T.DoubleSide : T.FrontSide
    }, film));
    glassPatch(m, { tint, ior, disp: 0.012 + disp * 0.05, body: pick('sparkle', rough > 0.2 ? 0.1 : 0.34), blur: rough });
  } else {
    m = phys(Object.assign({
      color: rough > 0.2 ? tint.clone().multiplyScalar(0.55) : tint.clone().multiplyScalar(0.04), metalness: 0, roughness: Math.max(0.03, rough), ior, transparent: true,
      opacity: rough > 0.2 ? 0.72 : 0.26, specularIntensity: 1, envMapIntensity: 1.5, side: T.FrontSide
    }, film));
    glassPatch(m, { tint, ior, disp: 0.012 + disp * 0.05, body: pick('sparkle', rough > 0.2 ? 0.08 : 0.3), thru: rough > 0.2 ? 0.2 : 0.3, blur: rough, alpha: true });
  }
  return done('opticalGlass', p, m, m.transmission ? GLASS_OWN : GLASS_SKIP);
};
M.frostedGlass = (p) => {
  p = p || {};
  const tint = col(p.tint || '#eef3f6'), rough = p.roughness == null ? 0.5 : p.roughness;
  let m;
  if (!cheap(p) && Q.transmission) m = phys({ color: 0xffffff, metalness: 0, roughness: rough, transmission: 1, ior: 1.47, thickness: 0.35, attenuationColor: tint, attenuationDistance: 1.2, envMapIntensity: 1.1 });
  else { m = phys({ color: tint.clone().multiplyScalar(0.55), metalness: 0, roughness: rough, transparent: true, opacity: 0.72, envMapIntensity: 1.1 }); glassPatch(m, { tint, ior: 1.47, disp: 0, body: 0.05, thru: 0.2, blur: rough, alpha: true }); }
  return done('frostedGlass', p, m, m.transmission ? ['roughness'] : GLASS_SKIP);
};
M.clearGlass = (p) => {
  p = p || {};
  const tint = col(p.tint || '#f2f8ff');
  let m;
  if (!cheap(p) && Q.transmission) m = phys({ color: 0xffffff, metalness: 0, roughness: 0, transmission: 1, ior: 1.5, thickness: 0.04, attenuationColor: tint, attenuationDistance: 0.6, envMapIntensity: 1.3 });
  else { m = phys({ color: tint.clone().multiplyScalar(0.03), metalness: 0, roughness: 0.03, transparent: true, opacity: 0.16, envMapIntensity: 1.5, depthWrite: false }); glassPatch(m, { tint, ior: 1.5, disp: 0, body: 0.04, thru: 0.1, blur: 0, alpha: true }); }
  return done('clearGlass', p, m, m.transmission ? null : GLASS_SKIP);
};
// 壓克力（立牌、透明棋子）：比玻璃薄、折射率低一點
M.acrylic = (p) => {
  p = p || {};
  const tint = col(p.tint || '#f4fbff');
  let m;
  if (!cheap(p) && Q.transmission) m = phys({ color: 0xffffff, metalness: 0, roughness: 0.02, transmission: 1, ior: 1.49, thickness: 0.12, attenuationColor: tint, attenuationDistance: 0.5, envMapIntensity: 1.4, clearcoat: 0.6, clearcoatRoughness: 0.03 });
  else { m = phys({ color: tint.clone().multiplyScalar(0.05), metalness: 0, roughness: 0.04, transparent: true, opacity: 0.22, envMapIntensity: 1.6, depthWrite: false }); glassPatch(m, { tint, ior: 1.49, disp: 0.004, body: 0.06, thru: 0.12, blur: 0, alpha: true }); }
  return done('acrylic', p, m, m.transmission ? null : GLASS_SKIP);
};
M.water = (p) => {
  p = p || {};
  const s = waveSet(p.res), nm = s.normal.clone(), rep = p.repeat != null ? (Array.isArray(p.repeat) ? p.repeat : [p.repeat, p.repeat]) : [2, 2];
  nm.repeat.set(rep[0], rep[1]);
  const m = phys({ color: col(p.color || '#0b3d52'), roughness: 0.07, metalness: 0, transparent: true, opacity: 0.86, normalMap: nm, envMapIntensity: 1.4, specularIntensity: 1 });
  const k = (p.wave == null ? 0.4 : p.wave); m.normalScale.set(k, k);
  const sp = p.speed == null ? 1 : p.speed;
  const tick = (dt, t) => { nm.offset.set(t * 0.012 * sp, t * 0.008 * sp); };
  tickers.add(tick); m.addEventListener('dispose', () => tickers.delete(tick));
  return done('water', p, m);
};
// 全息投影：掃描線＋邊緣光，加法混合
M.hologram = (p) => {
  p = p || {};
  const m = new T.ShaderMaterial({
    uniforms: { uColor: { value: col(p.color || '#6fe3ff') }, uTime, uOpacity: { value: p.opacity == null ? 1 : p.opacity }, uLines: { value: p.lines || 90 } },
    vertexShader: 'varying vec3 vN; varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; vN = normalize( mat3( modelMatrix ) * normal ); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uColor; uniform float uTime; uniform float uOpacity; uniform float uLines; varying vec3 vN; varying vec3 vW;
      void main(){
        vec3 V = normalize( cameraPosition - vW );
        float f = pow( 1.0 - abs( dot( normalize( vN ), V ) ), 2.2 );
        float scan = smoothstep( 0.3, 0.7, 0.5 + 0.5 * sin( vW.y * uLines - uTime * 2.4 ) );
        float sweep = smoothstep( 0.93, 1.0, sin( vW.y * 2.2 - uTime * 1.1 ) );
        float flick = 0.94 + 0.06 * sin( uTime * 31.0 ) * sin( uTime * 7.3 );
        float a = ( 0.07 + f * 0.85 + scan * 0.14 + sweep * 0.3 ) * uOpacity * flick;
        gl_FragColor = vec4( uColor * ( 0.55 + f * 1.3 + sweep * 0.9 ), a );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending
  });
  m.name = 'w3d:hologram'; m.userData.w3d = { kind: 'hologram', params: Object.assign({}, p) };
  return m;
};
W3D.mat = M;
/* 預先把材質要用的貼圖烘好（程序化貼圖第一次用到時要算一下，一組約數十到上百毫秒）。
   kinds＝材質名稱或 () => material 的陣列；一幀做一個，不會把畫面卡死。await W3D.preload(['walnut', 'leather'], (p) => 進度條(p)) */
W3D.preload = async (kinds, onProgress) => {
  for (let i = 0; i < kinds.length; i++) {
    const k = kinds[i], m = typeof k === 'function' ? k() : M[k] ? M[k]() : null;
    if (m && m.dispose) m.dispose();
    if (onProgress) onProgress((i + 1) / kinds.length, k);
    await new Promise((r) => setTimeout(r, 0));
  }
};

/* ───────────────────────── 環境貼圖（程序化 PMREM） ───────────────────────── */
const envDefs = {};
function envHelpers(sc) {
  const h = {
    scene: sc,
    dome(top, mid, bot, gain) {
      const g = gain || 1;
      const m = new T.Mesh(new T.SphereGeometry(40, 32, 16), new T.ShaderMaterial({
        side: T.BackSide, depthWrite: false,
        uniforms: { a: { value: col(top).multiplyScalar(g) }, b: { value: col(mid).multiplyScalar(g) }, c: { value: col(bot).multiplyScalar(g) } },
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: 'uniform vec3 a; uniform vec3 b; uniform vec3 c; varying vec3 vP; void main(){ float y = normalize( vP ).y; vec3 k = y > 0.0 ? mix( b, a, pow( y, 0.7 ) ) : mix( b, c, pow( - y, 0.6 ) ); gl_FragColor = vec4( k, 1.0 ); }'
      }));
      sc.add(m); return m;
    },
    // 發光板：pos 位置、size [寬, 高]、朝向原點；roll 讓長條轉個角度
    panel(color, intensity, pos, size, roll, look) {
      const m = new T.Mesh(new T.PlaneGeometry(size[0], size[1]), new T.MeshBasicMaterial({ color: col(color).multiplyScalar(intensity), side: T.DoubleSide }));
      m.position.set(pos[0], pos[1], pos[2]); m.lookAt(look ? look[0] : 0, look ? look[1] : 0, look ? look[2] : 0); if (roll) m.rotateZ(roll);
      sc.add(m); return m;
    },
    disc(color, intensity, pos, radius) {
      const m = new T.Mesh(new T.CircleGeometry(radius, 24), new T.MeshBasicMaterial({ color: col(color).multiplyScalar(intensity), side: T.DoubleSide }));
      m.position.set(pos[0], pos[1], pos[2]); m.lookAt(0, 0, 0); sc.add(m); return m;
    }
  };
  return h;
}
envDefs.gallery = (h) => {
  h.dome('#0a0f1e', '#111a30', '#030408');
  h.panel('#eef4ff', 16, [-2, 8.5, 1], [10, 0.5], 0.3);            // 頂上兩條冷白燈帶：玻璃的銳利高光
  h.panel('#e3ecff', 12, [3.5, 7.5, -3.5], [8, 0.36], -0.55);
  h.panel('#c9bcff', 8, [-8.5, 2.5, -3], [0.5, 7]);                // 左：銀紫立燈
  h.panel('#8fb8ff', 7, [8.5, 1.5, 3], [0.42, 8]);                 // 右：冷藍立燈
  h.panel('#c5d0e8', 1.5, [0, 9.6, 0], [11, 11]);                  // 大面積柔光：讓每個切面都吃得到一點亮度
  h.panel('#b3aedb', 0.8, [-9.4, 3, 2], [9, 7]);
  h.panel('#9db4d6', 0.7, [9.4, 3, -2], [9, 7]);
  h.panel('#33487e', 1.1, [0, 0.8, -9.5], [16, 2.4]);
  h.panel('#2c3a62', 0.6, [0, 3, 9.6], [14, 6]);
  h.panel('#ffe2bd', 3.2, [5, 3, 8], [1.1, 1.1]);
  h.panel('#05070c', 1, [0, -7, 0], [40, 40]);
};
envDefs.studio = (h) => {
  h.dome('#4c4f57', '#2b2d32', '#151619');
  h.panel('#ffffff', 5.5, [0, 9, 0], [9, 9]);
  h.panel('#fff4e6', 9, [-7, 5, 6], [6, 7]);
  h.panel('#dfeaff', 10, [8, 3, -5], [2, 9]);
  h.panel('#ffffff', 1.6, [7, 2, 7], [5, 5]);
  h.panel('#3c3d41', 1, [0, -7, 0], [40, 40]);
};
const warmRoom = envDefs['warm-room'] = (h) => {
  h.dome('#3d2817', '#26170d', '#160d07');
  h.panel('#a6c4ff', 5, [-9, 3, 0], [7, 6]);
  h.panel('#ffcb8f', 13, [0, 8.6, 0], [3, 3]);
  h.panel('#ffcb8f', 12, [4, 8, -4], [1.6, 1.6]);
  h.panel('#ffcb8f', 12, [-3, 8, 5], [1.6, 1.6]);
  h.panel('#ffb061', 12, [6, 0.5, 6], [1.2, 1.6]);
  h.panel('#6b4425', 1.2, [0, 3, -9.5], [16, 7]);
  h.panel('#3b2414', 1, [0, -7, 0], [40, 40]);
};
envDefs['night-city'] = (h) => {
  h.dome('#070b1c', '#18214a', '#04050b');
  h.panel('#5a2a7b', 1.3, [0, -0.6, -9.8], [22, 2.6]);
  h.panel('#23408f', 1.3, [9.8, -0.6, 0], [22, 2.6]);
  h.panel('#1f6f8f', 1.0, [0, -0.6, 9.8], [22, 2.6]);
  h.panel('#6b2a5f', 1.1, [-9.8, -0.6, 0], [22, 2.6]);
  h.disc('#dfe8ff', 9, [5, 8, -5], 0.8);
  h.panel('#ff3fb4', 9, [-6, 1.2, -7.5], [1.8, 0.4]);
  h.panel('#3fe0ff', 9, [7.5, 2, 5.5], [0.4, 1.8]);
  const r = rng(2024), N = 320, im = new T.InstancedMesh(new T.PlaneGeometry(0.16, 0.2), new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide }), N);
  const d = new T.Object3D(), c = new T.Color(), pal = ['#ffd9a0', '#ffe9c4', '#bfe0ff', '#ffc27a', '#9fd0ff'];
  let n = 0;
  for (let b = 0; b < 46 && n < N; b++) {
    const a = r() * TAU, w = 2 + ((r() * 3) | 0), hgt = 3 + ((r() * 9) | 0), rad = 9 + r() * 1.5, y0 = -2.6;
    for (let i = 0; i < w; i++) for (let j = 0; j < hgt; j++) {
      if (r() > 0.42 || n >= N) continue;
      const aa = a + (i - w / 2) * 0.03;
      d.position.set(Math.sin(aa) * rad, y0 + j * 0.34, Math.cos(aa) * rad); d.lookAt(0, d.position.y, 0); d.updateMatrix();
      im.setMatrixAt(n, d.matrix); c.set(pal[(r() * pal.length) | 0]).multiplyScalar(4 + r() * 9); im.setColorAt(n, c); n++;
    }
  }
  im.count = n; h.scene.add(im);
  h.panel('#05060c', 1, [0, -7, 0], [40, 40]);
};
envDefs.candle = (h) => {
  h.dome('#0d0806', '#080504', '#020101');
  [[6, 0.5, 5], [-7, 1.5, 3], [-3, 2.5, -8], [7, 3, -4], [1, -0.5, 9], [-8, 0, -4]].forEach((p, i) => h.panel('#ffb45e', 34 + i * 3, p, [0.45, 0.8]));
  h.panel('#56689a', 1.4, [-9, 5, -2], [0.6, 5]);
  h.panel('#2a140a', 1, [0, -6, 0], [30, 30]);
  h.panel('#3a1c0c', 0.6, [0, 9, 0], [12, 12]);
};
envDefs.underwater = (h) => {
  h.dome('#c9f6ff', '#0b5f86', '#021521', 1.3);
  h.panel('#e8fdff', 7, [1, 9, 2], [5, 3], 0.4);
  h.panel('#e8fdff', 5, [-4, 9, -3], [3, 4], -0.3);
  h.panel('#d0fbff', 6, [4, 8.5, -5], [2.4, 2]);
  h.panel('#aef0ff', 2.4, [3, 5, -8], [1, 9], 0.2);
  h.panel('#aef0ff', 2, [-7, 4, 5], [0.8, 8], -0.2);
  h.panel('#0a4b7a', 1.2, [9.5, 0, 0], [16, 10]);
  h.panel('#06324f', 1, [0, -7, 0], [40, 40]);
};
envDefs.neon = (h) => {
  h.dome('#140722', '#0a0414', '#020104');
  h.panel('#ff2bd0', 14, [-8.5, 3, -2], [0.7, 9]);
  h.panel('#21e6ff', 14, [8.5, 2, 2], [0.7, 9]);
  h.panel('#9d5cff', 10, [0, 8.5, -3], [10, 0.5]);
  h.panel('#ffe14a', 8, [3, 1, 9], [2, 0.4]);
  h.panel('#7c3cff', 1.2, [0, 9.6, 0], [9, 9]);
  h.panel('#1a0b2e', 1, [0, -7, 0], [40, 40]);
};
// 軟體算圖時，同一套固定暖光不必每次在主執行緒重跑 PMREM。
// 由 tools/perf-test/w3d-light.mjs 從上面的 warmRoom 烘焙，六面、六層 RGBA16F。
const roomKey = 'env.warm-room.v1';
const roomLevels = [256, 128, 64, 32, 16, 8];
let roomLoad;
async function loadRoom() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(new URL('./w3d-warm-room.bin', import.meta.url), { signal: controller.signal });
    if (!response.ok) return;
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    const buffer = await new Response(stream).arrayBuffer();
    if (buffer.byteLength !== roomLevels.reduce((n, size) => n + size * size * 6 * 8, 0)) return;
    const pixels = new Uint16Array(buffer);
    // 同色頻道逐像素還原差值，保持原來的半精度位元。
    for (let i = 4; i < pixels.length; i++) pixels[i] += pixels[i - 4];
    cache.set(roomKey, pixels);
  } catch { /* 弱網、離線或格式不支援時用原來的即時光照 */ }
  finally { clearTimeout(timer); }
}
env.prepareRoom = () => {
  if (!gpu.soft || Q.tier !== 'low' || cache.has(roomKey) || typeof DecompressionStream !== 'function') return;
  return roomLoad ||= loadRoom().finally(() => { roomLoad = null; });
};
function roomTexture(pixels) {
  let offset = 0;
  // three.js 的 CompressedCubeTexture 佈局包含第 0 層，讓 PMREM 取到正確的最高 LOD。
  // 打包版未匯出這個類別。用相同的六面描述，GPU 直接接收已解壓的 RGBA16F。
  const faces = Array.from({ length: 6 }, () => ({ width: roomLevels[0], height: roomLevels[0], mipmaps: [] }));
  for (const size of roomLevels) for (const face of faces) {
    const start = offset;
    offset += size * size * 4;
    face.mipmaps.push({ width: size, height: size, data: pixels.subarray(start, offset) });
  }
  const tex = new T.CubeTexture(faces);
  tex.isCompressedTexture = true;
  tex.isCompressedCubeTexture = true;
  tex.format = T.RGBAFormat;
  tex.userData.w3dBaked = true;
  tex.type = T.HalfFloatType;
  tex.colorSpace = T.LinearSRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.isPMREMTexture = true;
  tex.isRenderTargetTexture = true; // 資料讀自 render target，保留它的 X 軸方向。
  tex.needsUpdate = true;
  return tex;
}

const envCache = new WeakMap();             // renderer → Map(name@size:blur → texture)
function env(name, renderer, opts) {
  const def = envDefs[name]; if (!def) { warn('沒有這個環境：' + name); return null; }
  const size = opts?.size || Q.envSize || 256, blur = opts?.blur ?? 0.03;
  const key = name + '@' + size + ':' + blur;
  let map = envCache.get(renderer); if (!map) { map = new Map(); envCache.set(renderer, map); }
  if (map.has(key)) return map.get(key);
  const pixels = def === warmRoom && size === 128 && blur === 0.03 && cache.get(roomKey);
  let tex;
  if (pixels) tex = roomTexture(pixels);
  else {
    const sc = new T.Scene(); def(envHelpers(sc));
    const pm = new T.PMREMGenerator(renderer);
    const rt = pm.fromScene(sc, blur, 0.1, 100, { size });
    pm.dispose(); disposeTree(sc);
    tex = rt.texture; tex.userData.rt = rt;
  }
  tex.userData.w3dEnv = name; tex.name = 'w3d-env:' + name;
  map.set(key, tex);
  return tex;
}
env.define = (name, builder) => { envDefs[name] = builder; };
env.names = () => Object.keys(envDefs);
env.release = (renderer) => { const map = envCache.get(renderer); if (map) { map.forEach((t) => { if (t.userData.rt) t.userData.rt.dispose(); t.dispose(); }); map.clear(); } };
W3D.env = env;

/* ───────────────────────── 幾何／建模小工具 ───────────────────────── */
const G = {};
// 圓角方塊。seg＝圓角分段（預設 4）；opts.uv：'face'（每面 0…1，預設）｜'world'（依實際尺寸，貼圖密度一致，opts.uvUnit 為一張貼圖的邊長）
G.roundedBox = (w, h, d, r, seg, opts) => {
  w = w || 1; h = h || w; d = d || w; seg = seg == null ? 4 : Math.max(1, seg | 0); opts = opts || {};
  r = Math.max(0.0001, Math.min(r == null ? Math.min(w, h, d) * 0.1 : r, w / 2, h / 2, d / 2));
  const n = seg * 2 + 1, g = new T.BoxGeometry(1, 1, 1, n, n, n).toNonIndexed();
  const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv.array;
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r, hs = 0.5 / n, v = new T.Vector3();
  const perFace = P.length / 18, unit = opts.uvUnit || 1, world = opts.uv === 'world';
  for (let i = 0, j = 0; i < P.length; i += 3, j += 2) {
    const sx = Math.sign(P[i]), sy = Math.sign(P[i + 1]), sz = Math.sign(P[i + 2]);
    v.set(P[i] - sx * hs, P[i + 1] - sy * hs, P[i + 2] - sz * hs).normalize();
    const x = hx * sx + v.x * r, y = hy * sy + v.y * r, z = hz * sz + v.z * r;
    P[i] = x; P[i + 1] = y; P[i + 2] = z; N[i] = v.x; N[i + 1] = v.y; N[i + 2] = v.z;
    const f = Math.floor(i / 3 / perFace);       // 0 +x 1 -x 2 +y 3 -y 4 +z 5 -z
    let a, b, wa, wb;
    if (f === 0) { a = -z; b = y; wa = d; wb = h; } else if (f === 1) { a = z; b = y; wa = d; wb = h; }
    else if (f === 2) { a = x; b = -z; wa = w; wb = d; } else if (f === 3) { a = x; b = z; wa = w; wb = d; }
    else if (f === 4) { a = x; b = y; wa = w; wb = h; } else { a = -x; b = y; wa = w; wb = h; }
    if (world) { U[j] = a / unit; U[j + 1] = b / unit; } else { U[j] = a / wa + 0.5; U[j + 1] = b / wb + 0.5; }
  }
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
};
// 2D 外形小工具（給 bevel 用）
G.shape = {
  poly(points) { const s = new T.Shape(); points.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]))); s.closePath(); return s; },
  roundRect(w, h, r) {
    r = Math.min(r || 0, w / 2, h / 2); const x = -w / 2, y = -h / 2, s = new T.Shape();
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); if (r) s.absarc(x + w - r, y + r, r, -PI / 2, 0, false);
    s.lineTo(x + w, y + h - r); if (r) s.absarc(x + w - r, y + h - r, r, 0, PI / 2, false);
    s.lineTo(x + r, y + h); if (r) s.absarc(x + r, y + h - r, r, PI / 2, PI, false);
    s.lineTo(x, y + r); if (r) s.absarc(x + r, y + r, r, PI, PI * 1.5, false);
    return s;
  },
  circle(r, hole) { const s = new T.Shape(); s.absarc(0, 0, r, 0, TAU, false); if (hole) { const p = new T.Path(); p.absarc(0, 0, hole, 0, TAU, true); s.holes.push(p); } return s; },
  // 拱形（底在 y＝0）：pointed＝0 半圓拱、>0 哥德式尖拱
  arch(w, h, pointed) {
    const s = new T.Shape(), hw = w / 2, k = pointed == null ? 0.6 : pointed, rise = hw * (1 + k), base = Math.max(0, h - rise);
    s.moveTo(-hw, 0); s.lineTo(hw, 0); s.lineTo(hw, base);
    if (k <= 0) s.absarc(0, base, hw, 0, PI, false);
    else { s.quadraticCurveTo(hw, base + rise * 0.62, 0, base + rise); s.quadraticCurveTo(-hw, base + rise * 0.62, -hw, base); }
    s.lineTo(-hw, 0); return s;
  },
  star(points, r1, r2) { const pts = []; for (let i = 0; i < points * 2; i++) { const a = i / (points * 2) * TAU + PI / 2, r = i % 2 ? r2 : r1; pts.push([Math.cos(a) * r, Math.sin(a) * r]); } return G.shape.poly(pts); }
};
// 擠出＋倒角。shape2D：T.Shape 或 [[x,y],…]；深度沿 Z，預設置中
G.bevel = (shape2D, depth, bevelSize, opts) => {
  opts = opts || {};
  const shape = Array.isArray(shape2D) ? G.shape.poly(shape2D) : shape2D;
  const b = Math.max(0, bevelSize || 0), core = Math.max(0.0001, depth - b * 2);
  const g = new T.ExtrudeGeometry(shape, { depth: core, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: opts.inset === false ? 0 : -b, bevelSegments: opts.segments == null ? 3 : opts.segments, curveSegments: opts.curve == null ? 16 : opts.curve, steps: 1 });
  if (opts.center !== false) g.translate(0, 0, -core / 2);
  return g;
};
// 車削：profile＝[[半徑, 高度], …]（由下往上）。opts.smooth＝用曲線補點的數量
G.lathe = (profile, seg, opts) => {
  opts = opts || {};
  let pts = profile.map((p) => new T.Vector2(Math.max(0, p[0]), p[1]));
  if (opts.smooth) {
    const c = new T.CatmullRomCurve3(profile.map((p) => new T.Vector3(Math.max(0, p[0]), p[1], 0)), false, 'catmullrom', 0.5);
    pts = c.getPoints(opts.smooth).map((p) => new T.Vector2(Math.max(0, p.x), p.y));
  }
  return new T.LatheGeometry(pts, seg || 32);
};
G.tube = (points, radius, opts) => {
  opts = opts || {};
  const c = new T.CatmullRomCurve3(points.map((p) => v3(p)), !!opts.closed, 'catmullrom', opts.tension == null ? 0.5 : opts.tension);
  return new T.TubeGeometry(c, opts.segments || points.length * 8, radius || 0.02, opts.radial || 8, !!opts.closed);
};
G.ring = (r, tube, opts) => new T.TorusGeometry(r || 1, tube || 0.02, (opts && opts.radial) || 12, (opts && opts.segments) || 72);
// 大量重複物件：transforms＝[{ pos, rot:[x,y,z]|Quaternion, scale:n|[x,y,z], color }]
G.scatter = (geometry, material, transforms, opts) => {
  opts = opts || {};
  const im = new T.InstancedMesh(geometry, material, Math.max(1, transforms.length)), d = new T.Object3D(), c = new T.Color();
  transforms.forEach((t, i) => {
    v3(t.pos, d.position);
    if (t.rot && t.rot.isQuaternion) d.quaternion.copy(t.rot); else if (t.rot) d.rotation.set(t.rot[0] || 0, t.rot[1] || 0, t.rot[2] || 0); else d.rotation.set(0, 0, 0);
    if (Array.isArray(t.scale)) d.scale.set(t.scale[0], t.scale[1], t.scale[2]); else d.scale.setScalar(t.scale == null ? 1 : t.scale);
    d.updateMatrix(); im.setMatrixAt(i, d.matrix);
    if (t.color != null) im.setColorAt(i, c.set(t.color));
  });
  im.count = transforms.length; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.computeBoundingSphere(); im.castShadow = !!opts.castShadow; im.receiveShadow = !!opts.receiveShadow;
  return im;
};
G.merge = (geos, groups) => T.mergeGeometries(geos.filter(Boolean), !!groups);
/* 重新投影 UV，讓貼圖密度跟實際尺寸一致（車削做的桌面、擠出的牆板常需要）。
   planarUV(g, { axis:'y'|'x'|'z', scale })：沿某個軸正投影；boxUV(g, scale)：每個面依法線選最正對的軸投影（方盒貼法）。
   scale＝一張貼圖對應的世界長度。回傳同一個 geometry。 */
G.planarUV = (g, o) => {
  o = o || {}; const P = g.attributes.position, sc = 1 / (o.scale || 1), ax = o.axis || 'y', uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); uv[i * 2] = (ax === 'x' ? z : x) * sc; uv[i * 2 + 1] = (ax === 'y' ? -z : y) * sc; }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2)); return g;
};
G.boxUV = (g, scale) => {
  if (g.index) { const n = g.toNonIndexed(); g.setIndex(null); for (const k in n.attributes) g.setAttribute(k, n.attributes[k]); }
  const P = g.attributes.position, N = g.attributes.normal, sc = 1 / (scale || 1), uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i += 3) {
    const nx = Math.abs(N.getX(i) + N.getX(i + 1) + N.getX(i + 2)), ny = Math.abs(N.getY(i) + N.getY(i + 1) + N.getY(i + 2)), nz = Math.abs(N.getZ(i) + N.getZ(i + 1) + N.getZ(i + 2));
    for (let k = i; k < i + 3; k++) { const x = P.getX(k), y = P.getY(k), z = P.getZ(k); if (ny >= nx && ny >= nz) { uv[k * 2] = x * sc; uv[k * 2 + 1] = -z * sc; } else if (nx >= nz) { uv[k * 2] = z * sc; uv[k * 2 + 1] = y * sc; } else { uv[k * 2] = x * sc; uv[k * 2 + 1] = y * sc; } }
  }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2)); return g;
};
/* 幫 geometry 算切線（要有 uv 與 normal）。拉絲金屬這類各向異性材質用在曲面上時，有切線高光才會順；沒有的話會看到一格一格的面。
   有索引的直接算；沒索引的先把同位置同法線的頂點併起來算，再寫回去。回傳同一個 geometry。 */
G.tangents = (g) => {
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; if (!P || !N || !U) return g;
  const n = P.count, id = new Uint32Array(n), map = new Map(), acc = [];
  for (let i = 0; i < n; i++) { const k = Math.round(P.getX(i) * 1e4) + ',' + Math.round(P.getY(i) * 1e4) + ',' + Math.round(P.getZ(i) * 1e4) + '|' + Math.round(N.getX(i) * 100) + ',' + Math.round(N.getY(i) * 100) + ',' + Math.round(N.getZ(i) * 100); let j = map.get(k); if (j == null) { j = acc.length / 3; map.set(k, j); acc.push(0, 0, 0); } id[i] = j; }
  const idx = g.index ? g.index.array : null, tc = idx ? idx.length : n, e1 = new T.Vector3(), e2 = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), t = new T.Vector3(), nn = new T.Vector3();
  for (let f = 0; f < tc; f += 3) {
    const i0 = idx ? idx[f] : f, i1 = idx ? idx[f + 1] : f + 1, i2 = idx ? idx[f + 2] : f + 2;
    a.fromBufferAttribute(P, i0); b.fromBufferAttribute(P, i1); c.fromBufferAttribute(P, i2); e1.subVectors(b, a); e2.subVectors(c, a);
    const du1 = U.getX(i1) - U.getX(i0), dv1 = U.getY(i1) - U.getY(i0), du2 = U.getX(i2) - U.getX(i0), dv2 = U.getY(i2) - U.getY(i0), det = du1 * dv2 - du2 * dv1; if (Math.abs(det) < 1e-12) continue;
    t.copy(e1).multiplyScalar(dv2).addScaledVector(e2, -dv1).multiplyScalar(1 / det);
    [i0, i1, i2].forEach((i) => { const j = id[i] * 3; acc[j] += t.x; acc[j + 1] += t.y; acc[j + 2] += t.z; });
  }
  const out = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const j = id[i] * 3; nn.fromBufferAttribute(N, i); t.set(acc[j], acc[j + 1], acc[j + 2]); t.addScaledVector(nn, -nn.dot(t)); if (t.lengthSq() < 1e-12) t.set(1, 0, 0).addScaledVector(nn, -nn.x); t.normalize(); out[i * 4] = t.x; out[i * 4 + 1] = t.y; out[i * 4 + 2] = t.z; out[i * 4 + 3] = 1; }
  g.setAttribute('tangent', new T.BufferAttribute(out, 4));
  return g;
};

// ── 凸多面體切割（光學玻璃碎片用）──
function clipConvex(faces, n, d) {            // 留下 n·p ≤ d 的那一側
  const EPS = 1e-7, out = [], cap = [];
  let cut = false;
  for (let k = 0; k < faces.length; k++) {
    const f = faces[k], res = [];
    for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length], da = n.dot(a) - d, db = n.dot(b) - d;
      if (da <= EPS) { res.push(a); if (da >= -EPS) cap.push(a); } else cut = true;
      if ((da < -EPS && db > EPS) || (da > EPS && db < -EPS)) { const p = a.clone().lerp(b, da / (da - db)); res.push(p); cap.push(p); }
    }
    const clean = res.filter((p, i) => p.distanceToSquared(res[(i + 1) % res.length]) > 1e-12);
    if (clean.length >= 3) out.push(clean);
  }
  if (!cut) return faces;
  const uniq = [];
  cap.forEach((p) => { if (!uniq.some((q) => q.distanceToSquared(p) < 1e-10)) uniq.push(p); });
  if (uniq.length >= 3) {
    const c = new T.Vector3(); uniq.forEach((p) => c.add(p)); c.multiplyScalar(1 / uniq.length);
    const u = (Math.abs(n.x) < 0.9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0)).cross(n).normalize(), w = n.clone().cross(u), t = new T.Vector3();
    const ang = new Map(); uniq.forEach((p) => { t.copy(p).sub(c); ang.set(p, Math.atan2(t.dot(w), t.dot(u))); });
    uniq.sort((p, q) => ang.get(p) - ang.get(q));
    out.push(uniq);
  }
  return out;
}
function faceNormal(f, out) {
  out = out || new T.Vector3(); out.set(0, 0, 0);
  for (let i = 0; i < f.length; i++) { const a = f[i], b = f[(i + 1) % f.length]; out.x += (a.y - b.y) * (a.z + b.z); out.y += (a.z - b.z) * (a.x + b.x); out.z += (a.x - b.x) * (a.y + b.y); }
  return out.normalize();
}
function polyGeometry(faces, uvScale) {
  const pos = [], nor = [], uv = [], n = new T.Vector3(), u = new T.Vector3(), w = new T.Vector3();
  faces.forEach((f) => {
    faceNormal(f, n);
    u.copy(Math.abs(n.y) < 0.9 ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0)).cross(n).normalize(); w.copy(n).cross(u);
    for (let i = 1; i < f.length - 1; i++) [f[0], f[i], f[i + 1]].forEach((p) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(p.dot(u) * uvScale + 0.5, p.dot(w) * uvScale + 0.5); });
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
function boxFaces(s) {
  const v = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]].map((p) => new T.Vector3(p[0] * s, p[1] * s, p[2] * s));
  return [[4, 5, 6, 7], [1, 0, 3, 2], [5, 1, 2, 6], [0, 4, 7, 3], [7, 6, 2, 3], [0, 1, 5, 4]].map((f) => f.map((i) => v[i].clone()));
}
function bevelPlanes(faces, bevel) {
  const edges = new Map(), key = (p) => Math.round(p.x * 1e4) + ',' + Math.round(p.y * 1e4) + ',' + Math.round(p.z * 1e4), planes = [];
  faces.forEach((f) => {
    const n = faceNormal(f);
    for (let i = 0; i < f.length; i++) { const a = f[i], b = f[(i + 1) % f.length], ka = key(a), kb = key(b), k = ka < kb ? ka + '|' + kb : kb + '|' + ka; if (!edges.has(k)) edges.set(k, { a, ns: [] }); edges.get(k).ns.push(n); }
  });
  edges.forEach((e) => {
    if (e.ns.length < 2 || e.ns[0].dot(e.ns[1]) > 0.985) return;
    const n = e.ns[0].clone().add(e.ns[1]).normalize();
    planes.push({ n, d: n.dot(e.a) - bevel * Math.sqrt((1 - e.ns[0].dot(e.ns[1])) / 2 + 0.05) });
  });
  return planes;
}
/* 光學玻璃碎片：不規則、有厚度、有切面與倒角的凸多面體；每個 seed 形狀都不同。
   size＝外接半徑、thickness＝厚度、facets＝斜切面數量、bevel＝倒角寬、sides＝輪廓邊數、aspect＝拉長比例、taper＝上下面不平行的程度
   回傳的 geometry 是平面著色（每個切面一個法線），原點在形心；userData.faces 是切面數。 */
G.shard = (seed, opts) => {
  opts = opts || {};
  const r = rng((seed | 0) * 2654435761 + 97), size = opts.size || 1, th = opts.thickness == null ? size * 0.3 : opts.thickness;
  const sides = opts.sides || 5 + ((r() * 4) | 0), facets = opts.facets == null ? 3 : opts.facets, bevel = opts.bevel == null ? size * 0.025 : opts.bevel;
  const aspect = opts.aspect || 1 + r() * 0.9, taper = opts.taper == null ? 0.22 : opts.taper, phi = r() * TAU;
  let faces = boxFaces(size * 4);
  const n = new T.Vector3();
  // 上下兩面：不完全平行，做出楔形的厚度變化
  [1, -1].forEach((s) => { n.set((r() - 0.5) * taper, (r() - 0.5) * taper, s).normalize(); faces = clipConvex(faces, n.clone(), th / 2 * (0.75 + r() * 0.5)); });
  // 輪廓：一圈不等距、不等遠的側面
  for (let i = 0; i < sides; i++) {
    const a = (i + (r() - 0.5) * 0.7) / sides * TAU, e = Math.pow(Math.abs(Math.cos(a - phi)), 1.5);
    n.set(Math.cos(a), Math.sin(a), (r() - 0.5) * 0.5).normalize();
    faces = clipConvex(faces, n.clone(), size * lerp(1, aspect, e) / aspect * (0.62 + r() * 0.38));
  }
  // 斜切面：像寶石的刻面，從邊緣斜斜切進去
  for (let i = 0; i < facets; i++) {
    const a = r() * TAU, tilt = (25 + r() * 38) * PI / 180, s = r() < 0.5 ? 1 : -1, e = Math.pow(Math.abs(Math.cos(a - phi)), 1.5);
    n.set(Math.cos(a) * Math.cos(tilt), Math.sin(a) * Math.cos(tilt), Math.sin(tilt) * s).normalize();
    const rim = size * lerp(1, aspect, e) / aspect * (0.42 + r() * 0.3);
    faces = clipConvex(faces, n.clone(), n.x * Math.cos(a) * rim + n.y * Math.sin(a) * rim + n.z * s * th * 0.12);
  }
  if (bevel > 0) bevelPlanes(faces, bevel).forEach((p) => { faces = clipConvex(faces, p.n, p.d); });
  // 形心移到原點
  const c = new T.Vector3(); let cnt = 0;
  faces.forEach((f) => f.forEach((p) => { c.add(p); cnt++; })); c.multiplyScalar(1 / Math.max(1, cnt));
  const seen = new Set(); faces.forEach((f) => f.forEach((p) => { if (!seen.has(p)) { seen.add(p); p.sub(c); } }));
  const g = polyGeometry(faces, 0.5 / size);
  g.userData.faces = faces.length; g.userData.seed = seed;
  return g;
};
// 任意一組半空間 → 凸多面體（給想自己切寶石／晶體的人用）。planes＝[{ n:[x,y,z], d }]
G.convex = (planes, bevel, bound) => {
  let faces = boxFaces(bound || 10);
  planes.forEach((p) => { faces = clipConvex(faces, v3(p.n).normalize(), p.d); });
  if (bevel > 0) bevelPlanes(faces, bevel).forEach((p) => { faces = clipConvex(faces, p.n, p.d); });
  return polyGeometry(faces, 0.5);
};

const FONT = '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", "Heiti TC", system-ui, sans-serif';
W3D.font = FONT;
/* 貼在平面上的文字（中文可用）。回傳 Mesh；mesh.userData.setText(str) 可以改字。
   opts：size＝一行字的世界高度、color、bg、pad、radius、weight、font、align、maxChars（自動換行）、stroke、lit（true＝受光照的材質）、
        metal／rough（lit 時）、res（每行像素高，預設 96）、side、emissive、cutout（鏤空而不是半透明；放在玻璃裡面／後面的字用）、
        both（正反兩面都是正的字，從背面看不會變鏡像；立牌、桌牌用） */
G.text = (str, opts) => {
  opts = opts || {};
  const res = opts.res || 96, size = opts.size || 0.2, pad = (opts.pad == null ? 0.18 : opts.pad) * res;
  const c = document.createElement('canvas'), x = c.getContext('2d');
  const font = (opts.weight || 600) + ' ' + Math.round(res * 0.78) + 'px ' + (opts.font || FONT);
  const tex = canvasTexture(c, { repeat: false }); tex.anisotropy = 8;
  const CUT = 0.3;                            // 鏤空的門檻放低：字縮小時筆畫的平均透明度會掉，用 0.5 細筆畫會被吃掉、字變成空心的
  const cut = !!opts.cutout;                  // cutout：不走透明混合、改用鏤空（放在玻璃／壓克力裡面或後面的字要用這個，否則會被玻璃的深度擋掉）
  const mat = opts.lit
    ? new T.MeshStandardMaterial({ map: tex, transparent: !cut, roughness: opts.rough == null ? 0.6 : opts.rough, metalness: opts.metal || 0, side: opts.side || T.FrontSide, alphaTest: cut ? CUT : 0.02, alphaToCoverage: cut, emissive: col(opts.emissive || '#000000'), emissiveMap: opts.emissive ? tex : null })
    : new T.MeshBasicMaterial({ map: tex, transparent: !cut, alphaTest: cut ? CUT : 0, alphaToCoverage: cut, side: opts.side || T.FrontSide, toneMapped: false, depthWrite: cut });
  let geo = new T.PlaneGeometry(1, 1);
  if (opts.both) { const back = geo.clone().rotateY(PI), two = T.mergeGeometries([geo, back]); geo.dispose(); back.dispose(); geo = two; }   // 正反兩面各一片、都是正字
  const mesh = new T.Mesh(geo, mat);
  function draw(s) {
    s = String(s == null ? '' : s);
    let lines = s.split('\n');
    if (opts.maxChars) lines = lines.reduce((a, l) => { const ch = Array.from(l); for (let i = 0; i < ch.length || i === 0; i += opts.maxChars) a.push(ch.slice(i, i + opts.maxChars).join('')); return a; }, []);
    x.font = font;
    const tw = Math.max(1, ...lines.map((l) => x.measureText(l).width)), W = Math.ceil(tw + pad * 2), H = Math.ceil(lines.length * res + pad * 2);
    if (c.width !== W || c.height !== H) { if (mesh.userData.text != null) tex.dispose(); c.width = W; c.height = H; }
    x.clearRect(0, 0, W, H);
    if (opts.bg) { x.fillStyle = opts.bg; const rr = Math.min((opts.radius == null ? 0.25 : opts.radius) * res, W / 2, H / 2); x.beginPath(); x.moveTo(rr, 0); x.arcTo(W, 0, W, H, rr); x.arcTo(W, H, 0, H, rr); x.arcTo(0, H, 0, 0, rr); x.arcTo(0, 0, W, 0, rr); x.closePath(); x.fill(); }
    x.font = font; x.textBaseline = 'middle'; x.textAlign = opts.align || 'center';
    const ax = opts.align === 'left' ? pad : opts.align === 'right' ? W - pad : W / 2;
    lines.forEach((l, i) => {
      const y = pad + res * (i + 0.5) + res * 0.03;
      if (opts.stroke) { x.lineWidth = res * 0.09; x.strokeStyle = opts.stroke; x.lineJoin = 'round'; x.strokeText(l, ax, y); }
      x.fillStyle = opts.color || '#ffffff'; x.fillText(l, ax, y);
    });
    tex.needsUpdate = true;
    const wh = size * (H / res), ww = wh * (W / H);
    mesh.scale.set(ww, wh, 1); mesh.userData.width = ww; mesh.userData.height = wh; mesh.userData.text = s;
  }
  draw(str);
  mesh.userData.setText = draw;
  return mesh;
};
W3D.geo = G;

/* ───────────────────────── 動畫 ───────────────────────── */
function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  return (x) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) { const e = ((ax * t + bx) * t + cx) * t - x; if (Math.abs(e) < 1e-5) break; const d = (3 * ax * t + 2 * bx) * t + cx; if (Math.abs(d) < 1e-6) break; t = clamp(t - e / d, 0, 1); }
    return ((ay * t + by) * t + cy) * t;
  };
}
const ease = {
  linear: (t) => t,
  outExpo: bezier(0.22, 1, 0.36, 1),
  out: bezier(0.22, 1, 0.36, 1),
  in: bezier(0.55, 0, 0.85, 0.3),
  inOut: bezier(0.65, 0, 0.35, 1),
  inOutSine: (t) => 0.5 - 0.5 * Math.cos(PI * t),
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  outBack: (t) => { const c = 1.1; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  bezier
};
const tweens = new Set(), springs = new Set();
let animStamp = -1, animRaf = 0, animLast = 0;
function animTick(dt) {
  uTime.value += dt * (W3D.reduced ? 0.35 : 1);          // reduced motion：環境裡會動的 shader（焦散、浮塵、燭火）放慢
  tickers.forEach((f) => f(dt, uTime.value));
  tweens.forEach((h) => h._step(dt));
  springs.forEach((s) => s.update(dt));
}
function animLoop() {                         // 沒有任何 stage 時，動畫自己跑
  if (animRaf || stages.size || typeof requestAnimationFrame === 'undefined') return;
  animLast = 0;
  const loop = (ts) => {
    animRaf = 0; if (stages.size) return;
    const dt = animLast ? Math.min(0.1, (ts - animLast) / 1000) : 1 / 60; animLast = ts;
    animTick(dt);
    if (tweens.size || springs.size) animRaf = requestAnimationFrame(loop);
  };
  animRaf = requestAnimationFrame(loop);
}
function track(target, k, dst) {
  const cur = target[k];
  if (typeof cur === 'number') { const a = cur, b = +dst; return (p) => { target[k] = a + (b - a) * p; }; }
  if (cur && cur.isColor) { const a = cur.clone(), b = col(dst); return (p) => { cur.copy(a).lerp(b, p); }; }
  if (cur && cur.isQuaternion) { const a = cur.clone(), b = dst.isQuaternion ? dst.clone() : new T.Quaternion().setFromEuler(new T.Euler(dst[0] || 0, dst[1] || 0, dst[2] || 0)); return (p) => { cur.copy(a).slerp(b, p); }; }
  if (cur && typeof cur === 'object' && dst != null) {
    const d = Array.isArray(dst) ? { x: dst[0], y: dst[1], z: dst[2], w: dst[3] } : typeof dst === 'number' ? { x: dst, y: dst, z: dst } : dst, subs = [];
    for (const s in d) if (typeof cur[s] === 'number' && typeof d[s] === 'number') subs.push([s, cur[s], d[s]]);
    return (p) => { for (let i = 0; i < subs.length; i++) cur[subs[i][0]] = subs[i][1] + (subs[i][2] - subs[i][1]) * p; };
  }
  return null;
}
// 直接對一個向量／顏色／四元數下目標：tween(mesh.position, [x,y,z])、tween(mesh.scale, 1.2)、tween(mat.color, '#fff')、tween(mesh.quaternion, q)
function directTracks(target, to) {
  if (!target || to == null) return null;
  if (target.isColor && (typeof to === 'string' || typeof to === 'number' || to.isColor)) { const a = target.clone(), b = col(to); return [(p) => { target.copy(a).lerp(b, p); }]; }
  if (target.isQuaternion && (to.isQuaternion || Array.isArray(to))) {
    const a = target.clone(), b = to.isQuaternion ? to.clone() : to.length === 4 ? new T.Quaternion(to[0], to[1], to[2], to[3]).normalize() : new T.Quaternion().setFromEuler(new T.Euler(to[0] || 0, to[1] || 0, to[2] || 0));
    return [(p) => { target.copy(a).slerp(b, p); }];
  }
  const vec = typeof target.x === 'number' && typeof target.y === 'number';
  if (vec && (Array.isArray(to) || typeof to === 'number')) {
    const subs = [];
    ['x', 'y', 'z', 'w'].forEach((k, i) => { const v = Array.isArray(to) ? to[i] : to; if (typeof target[k] === 'number' && typeof v === 'number') subs.push([k, target[k], v]); });
    return [(p) => { for (let i = 0; i < subs.length; i++) target[subs[i][0]] = subs[i][1] + (subs[i][2] - subs[i][1]) * p; }];
  }
  return null;
}
/* tween(target, to, ms, { ease, delay, onUpdate, onDone, force })
   to＝{ 屬性: 目標值 }；值可以是數字、顏色（target 那格是 Color）、[x,y,z]／{x,y,z}（target 那格是 Vector3／Euler）、Quaternion。
   target 本身就是向量／顏色／四元數時，to 可以直接給值：tween(mesh.position, [x,y,z])、tween(mesh.scale, 1.2)、tween(mat.color, '#fff')、tween(mesh.quaternion, q)。
   起始值在真正開始那一刻才讀（delay 之後），所以同一個屬性可以排好幾段。回傳可 cancel()／finish()、也能 await 的控制代碼（結果 true＝跑完、false＝被取消）。
   reduced motion 時時間縮成 0（保留 delay）；force:true 表示這段動畫是必要資訊，不要縮。 */
function tween(target, to, ms, o) {
  o = o || {};
  const e = typeof o.ease === 'function' ? o.ease : ease[o.ease] || ease.outExpo;
  const dur = Math.max(0, (W3D.reduced && !o.force ? 0 : ms || 0) / 1000);
  let t = -(o.delay || 0) / 1000, tracks = null, state = 0, resolve;
  const promise = new Promise((r) => { resolve = r; });
  const end = (ok) => { if (state) return; state = ok ? 1 : 2; tweens.delete(h); h.done = ok; h.cancelled = !ok; if (ok && o.onDone) o.onDone(target); resolve(ok); };
  const apply = (p) => { if (!tracks) { tracks = directTracks(target, to) || Object.keys(to || {}).map((k) => track(target, k, to[k])).filter(Boolean); if (!tracks.length && to && typeof to === 'object' && Object.keys(to).length) warn('tween：目標上找不到可以補間的屬性', Object.keys(to).join(',')); } const v = e(p); for (let i = 0; i < tracks.length; i++) tracks[i](v); if (o.onUpdate) o.onUpdate(v, target); };
  const h = {
    target, done: false, cancelled: false, promise,
    cancel() { end(false); return h; },
    finish() { if (!state) { apply(1); end(true); } return h; },
    then(a, b) { return promise.then(a, b); },
    _step(dt) { if (state) return; t += dt; if (t < 0) return; const p = dur > 0 ? Math.min(1, t / dur) : 1; apply(p); if (p >= 1) end(true); }
  };
  tweens.add(h); animLoop();
  return h;
}
/* timeline()：.to(target, to, ms, opts)／.call(fn)／.wait(ms) 依序串接；opts.with:true 表示和上一段同時開始（平行）；opts.at:ms 指定絕對時間。
   .play() 開始（回傳自己，可 await）；.cancel() 全部取消；.duration 總長（毫秒）。 */
function timeline() {
  const steps = []; let cursor = 0, lastStart = 0, live = [], resolve, playing = false;
  const place = (ms, o) => { const start = o && o.at != null ? o.at : o && o.with ? lastStart : cursor; lastStart = start; cursor = Math.max(cursor, start + ms); return start; };
  const tl = {
    to(target, to, ms, o) { o = o || {}; const d = W3D.reduced && !o.force ? 0 : ms || 0; steps.push({ target, to, ms: d, o, start: place(d, o) }); return tl; },
    call(fn, o) { steps.push({ fn, start: place(0, o) }); return tl; },
    wait(ms) { cursor += W3D.reduced ? Math.min(ms, 60) : ms; lastStart = cursor; return tl; },
    get duration() { return cursor; },
    play() {
      if (playing) return tl; playing = true;
      tl.promise = new Promise((r) => { resolve = r; });
      live = steps.map((s) => (s.fn
        ? tween({}, {}, 0, { delay: s.start, force: true, onDone: s.fn })
        : tween(s.target, s.to, s.ms, Object.assign({}, s.o, { delay: s.start + (s.o.delay || 0), force: true }))));
      live.push(tween({}, {}, 0, { delay: cursor, force: true, onDone: () => { playing = false; resolve(true); } }));
      return tl;
    },
    cancel() { live.forEach((h) => h.cancel()); live = []; if (playing) { playing = false; resolve(false); } return tl; },
    then(a, b) { return (tl.promise || tl.play().promise).then(a, b); }
  };
  return tl;
}
/* spring(value, { stiffness, damping, mass, onUpdate })：有慣性的數值。set(v) 設目標、value 讀目前值；未靜止時由動畫時鐘自動更新。 */
function spring(value, o) {
  o = o || {};
  const s = {
    value: value || 0, target: value || 0, velocity: 0, stiffness: o.stiffness || 170, damping: o.damping || 26, mass: o.mass || 1, settled: true, onUpdate: o.onUpdate,
    set(v, hard) { s.target = v; if (hard || W3D.reduced) { s.value = v; s.velocity = 0; s.settled = true; springs.delete(s); if (s.onUpdate) s.onUpdate(s.value, s); } else { s.settled = false; springs.add(s); animLoop(); } return s; },
    update(dt) {
      if (s.settled) return s.value;
      let left = Math.min(dt, 0.1);
      while (left > 1e-6) { const h = Math.min(left, 1 / 120); left -= h; const a = (-s.stiffness * (s.value - s.target) - s.damping * s.velocity) / s.mass; s.velocity += a * h; s.value += s.velocity * h; }
      if (Math.abs(s.velocity) < 1e-3 && Math.abs(s.value - s.target) < 1e-4) { s.value = s.target; s.velocity = 0; s.settled = true; springs.delete(s); }
      if (s.onUpdate) s.onUpdate(s.value, s);
      return s.value;
    },
    stop() { s.settled = true; springs.delete(s); return s; }
  };
  return s;
}
/* fsm({ initial, ctx, states: { name: { enter(ctx, payload, from), update(ctx, dt, t), exit(ctx, to) } }, onChange })
   → { state, prev, time, ctx, go(name, payload), update(dt), is(name) }；ctx.fsm 指回狀態機本身。 */
function fsm(def) {
  const ctx = def.ctx || {};
  const m = {
    state: null, prev: null, time: 0, ctx, states: def.states || {},
    is: (n) => m.state === n,
    go(name, payload) {
      const next = m.states[name]; if (!next) { warn('fsm 沒有這個狀態：' + name); return m; }
      const from = m.state; if (from === name && !(payload && payload.force)) return m;
      if (from && m.states[from].exit) m.states[from].exit(ctx, name);
      m.prev = from; m.state = name; m.time = 0;
      if (next.enter) next.enter(ctx, payload, from);
      if (def.onChange) def.onChange(name, from, payload);
      return m;
    },
    update(dt) { m.time += dt; const s = m.states[m.state]; if (s && s.update) s.update(ctx, dt, m.time); return m; }
  };
  ctx.fsm = m;
  if (def.initial) m.go(def.initial);
  return m;
}
W3D.anim = { tween, timeline, spring, ease, fsm, bezier, get active() { return tweens.size + springs.size; }, killAll() { [...tweens].forEach((h) => h.cancel()); springs.clear(); } };

/* ───────────────────────── 指標手勢（點擊／長按／拖曳／雙指） ───────────────────────── */
function gestures(dom, o) {
  o = o || {};
  const B = bus(), P = new Map();
  let mode = null, first = null, holdT = 0, pinch = null, drag = null;
  const scl = () => { const r = dom.getBoundingClientRect(); return dom.offsetWidth ? r.width / dom.offsetWidth || 1 : 1; };
  const mk = (e, x) => Object.assign({ x: e.clientX, y: e.clientY, pointerType: e.pointerType || 'mouse', button: e.button || 0, shift: !!e.shiftKey, event: e }, x);
  const two = () => { const it = P.values(), a = it.next().value, b = it.next().value; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; };
  function emitDrag(phase, e, dx, dy) {
    const d = drag; if (!d) return;
    B.emit('drag', { phase, x: e.clientX, y: e.clientY, dx, dy, tx: e.clientX - d.x0, ty: e.clientY - d.y0, x0: d.x0, y0: d.y0, button: d.button, shift: d.shift, fromHold: d.fromHold, pointerType: e.pointerType || 'mouse', get captured() { return d.captured; }, capture() { d.captured = true; }, event: e });
  }
  function down(e) {
    if (o.filter && !o.filter(e)) return;
    if (e.pointerType === 'mouse' && e.button > 2) return;
    P.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { dom.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
    clearTimeout(holdT);
    if (P.size === 1) {
      mode = 'pending';
      first = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, button: e.button || 0, shift: !!e.shiftKey, e0: e };
      B.emit('down', mk(e));
      holdT = setTimeout(() => { if (mode === 'pending' && first) { mode = 'held'; B.emit('hold', mk(first.e0)); } }, o.holdMs || 480);
    } else if (P.size === 2) {
      if (mode === 'drag') { emitDrag('end', e, 0, 0); drag = null; }
      const t = two(); pinch = { d0: t.d, d: t.d, cx: t.cx, cy: t.cy }; mode = 'pinch';
      B.emit('pinch', { phase: 'start', scale: 1, total: 1, dx: 0, dy: 0, x: t.cx, y: t.cy, event: e });
    }
  }
  function move(e) {
    const p = P.get(e.pointerId);
    if (!p) { if (!P.size && (!o.filter || o.filter(e))) B.emit('hover', mk(e)); return; }
    p.x = e.clientX; p.y = e.clientY;
    if ((mode === 'pending' || mode === 'held') && first && e.pointerId === first.id) {
      const slop = (o.slop || 8) * scl() * (e.pointerType === 'mouse' ? 0.5 : 1);
      if (Math.hypot(p.x - first.x0, p.y - first.y0) > slop) {
        clearTimeout(holdT);
        drag = { captured: false, fromHold: mode === 'held', button: first.button, shift: first.shift, x0: first.x0, y0: first.y0 };
        mode = 'drag'; first.x = first.x0; first.y = first.y0;
        emitDrag('start', first.e0, 0, 0);
      }
    }
    if (mode === 'drag' && first && e.pointerId === first.id) { const dx = p.x - first.x, dy = p.y - first.y; first.x = p.x; first.y = p.y; emitDrag('move', e, dx, dy); }
    else if (mode === 'pinch' && P.size >= 2 && pinch) {
      const t = two();
      B.emit('pinch', { phase: 'move', scale: t.d / pinch.d, total: t.d / pinch.d0, dx: t.cx - pinch.cx, dy: t.cy - pinch.cy, x: t.cx, y: t.cy, event: e });
      pinch.d = t.d; pinch.cx = t.cx; pinch.cy = t.cy;
    }
  }
  function up(e) {
    if (!P.has(e.pointerId)) return;
    P.delete(e.pointerId);
    try { dom.releasePointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
    clearTimeout(holdT);
    const cancel = e.type === 'pointercancel';
    if (mode === 'pending' && !cancel) B.emit('tap', mk(e, { x: first.x0, y: first.y0 }));
    else if (mode === 'held') B.emit('holdend', mk(e));
    else if (mode === 'drag') { emitDrag('end', e, 0, 0); drag = null; }
    else if (mode === 'pinch' && P.size < 2) { B.emit('pinch', { phase: 'end', scale: 1, total: pinch ? pinch.d / pinch.d0 : 1, dx: 0, dy: 0, x: e.clientX, y: e.clientY, event: e }); pinch = null; mode = P.size ? 'spent' : null; }
    if (!P.size) { mode = null; first = null; }
    B.emit('up', mk(e));
  }
  function wheel(e) {
    if (o.filter && !o.filter(e)) return;
    if (e.cancelable) e.preventDefault();
    B.emit('wheel', { delta: e.deltaY * (e.deltaMode === 1 ? 16 : 1), x: e.clientX, y: e.clientY, ctrl: !!e.ctrlKey, event: e });
  }
  const menu = (e) => { if (!o.filter || o.filter(e)) e.preventDefault(); };
  dom.addEventListener('pointerdown', down); dom.addEventListener('pointermove', move); dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up);
  dom.addEventListener('wheel', wheel, { passive: false }); dom.addEventListener('contextmenu', menu);
  return {
    on: B.on, off: B.off, get active() { return P.size; }, get mode() { return mode; },
    dispose() {
      clearTimeout(holdT); P.clear(); B.clear(); mode = null;
      dom.removeEventListener('pointerdown', down); dom.removeEventListener('pointermove', move); dom.removeEventListener('pointerup', up); dom.removeEventListener('pointercancel', up);
      dom.removeEventListener('wheel', wheel); dom.removeEventListener('contextmenu', menu);
    }
  };
}
W3D.gestures = gestures;

/* ───────────────────────── 攝影機控制 ───────────────────────── */
const wrapPi = (a) => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };
function rig(camera, dom, o) {
  o = o || {};
  const own = !o.gestures, gs = o.gestures || gestures(dom), B = bus();
  const lim = { minDist: 0.3, maxDist: 200, minPolar: 0.02, maxPolar: PI - 0.02, minAzimuth: -Infinity, maxAzimuth: Infinity, bounds: null };
  const cfg = { rotate: true, zoom: true, pan: false, rotateSpeed: 1, zoomSpeed: 1, panSpeed: 1, damping: 9, collide: null };
  let colR = Infinity;   // collide 算出來的「這個方向最遠可以退到哪」（碰到東西就拉近，離開後慢慢放回去）
  const mkS = () => ({ target: new T.Vector3(), r: 5, phi: PI / 2.4, theta: 0, fov: camera.fov });
  const cp = (a, b) => { a.target.copy(b.target); a.r = b.r; a.phi = b.phi; a.theta = b.theta; a.fov = b.fov; return a; };
  const cur = mkS(), goal = mkS(), shots = {}, tmp = new T.Vector3(), tmp2 = new T.Vector3();
  let tr = null, locked = false, enabled = true, interacting = false, fol = null, time = 0, spin = 0, shake = null;
  const drift = { amp: 0, speed: 0.25 };
  const last = { x: NaN, y: NaN, z: NaN, tx: NaN, ty: NaN, tz: NaN, fov: NaN };
  function fromPose(p, out) {
    const look = v3(p.look || p.target || [0, 0, 0]), off = v3(p.pos || [0, 0, 5]).sub(look);
    out.target.copy(look); out.r = Math.max(1e-4, off.length()); out.phi = Math.acos(clamp(off.y / out.r, -1, 1)); out.theta = Math.atan2(off.x, off.z);
    out.fov = p.fov || out.fov || camera.fov; return out;
  }
  function limit() {
    const c = (v, lo, hi, now2) => clamp(v, Math.min(lo, now2), Math.max(hi, now2));
    goal.r = c(goal.r, lim.minDist, lim.maxDist, cur.r);
    goal.phi = c(goal.phi, lim.minPolar, lim.maxPolar, cur.phi);
    if (isFinite(lim.minAzimuth) || isFinite(lim.maxAzimuth)) goal.theta = c(goal.theta, lim.minAzimuth, lim.maxAzimuth, cur.theta);
    if (lim.bounds) { const b = lim.bounds; goal.target.set(clamp(goal.target.x, b.min[0], b.max[0]), clamp(goal.target.y, b.min[1], b.max[1]), clamp(goal.target.z, b.min[2], b.max[2])); }
  }
  function apply() {
    let th = cur.theta, ph = cur.phi;
    if (drift.amp && !W3D.reduced && !interacting) { th += Math.sin(time * drift.speed) * drift.amp; ph += Math.sin(time * drift.speed * 0.73 + 1.3) * drift.amp * 0.45; }
    ph = clamp(ph, 0.001, PI - 0.001);
    const sp = Math.sin(ph), r = Math.min(cur.r, colR);
    camera.position.set(cur.target.x + r * sp * Math.sin(th), cur.target.y + r * Math.cos(ph), cur.target.z + r * sp * Math.cos(th));
    if (shake) {
      shake.t += shake.dt; const k = 1 - shake.t / shake.dur;
      if (k <= 0) shake = null; else { const a = shake.amp * k * k; camera.position.x += Math.sin(shake.t * 91.7) * a; camera.position.y += Math.sin(shake.t * 113.3 + 1.7) * a; camera.position.z += Math.sin(shake.t * 77.1 + 4.2) * a * 0.6; }
    }
    camera.lookAt(cur.target);
    if (Math.abs(camera.fov - cur.fov) > 1e-3) { camera.fov = cur.fov; camera.updateProjectionMatrix(); }
    const p = camera.position, t = cur.target;
    if (Math.abs(p.x - last.x) + Math.abs(p.y - last.y) + Math.abs(p.z - last.z) + Math.abs(t.x - last.tx) + Math.abs(t.y - last.ty) + Math.abs(t.z - last.tz) + Math.abs(cur.fov - last.fov) > 1e-5) {
      last.x = p.x; last.y = p.y; last.z = p.z; last.tx = t.x; last.ty = t.y; last.tz = t.z; last.fov = cur.fov; B.emit('change', api);
    }
  }
  function interrupt() { if (tr) { const r = tr.res; cp(goal, cur); tr = null; r(false); B.emit('interrupt', api); } }
  function go(to, ms, opt) {
    if (tr) { const r = tr.res; tr = null; r(false); }
    if (!ms || W3D.reduced) { cp(cur, to); cp(goal, to); apply(); B.emit('arrive', api); return Promise.resolve(true); }
    const from = cp(mkS(), cur); to.theta = from.theta + wrapPi(to.theta - from.theta);
    return new Promise((res) => { tr = { from, to, t: 0, dur: ms / 1000, ease: (opt && (typeof opt.ease === 'function' ? opt.ease : ease[opt.ease])) || ease.outExpo, res, keepTarget: !!(opt && opt.keepTarget) }; });
  }
  function panBy(dx, dy, H) {
    const k = 2 * cur.r * Math.tan(cur.fov * PI / 360) / H * cfg.panSpeed;
    tmp.setFromMatrixColumn(camera.matrix, 0).multiplyScalar(-dx * k); tmp2.setFromMatrixColumn(camera.matrix, 1).multiplyScalar(dy * k);
    goal.target.add(tmp).add(tmp2);
  }
  const begin = () => { if (!interacting) { interacting = true; interrupt(); B.emit('start', api); } };
  const finish = () => { if (interacting) { interacting = false; B.emit('end', api); } };
  const offs = [
    gs.on('drag', (e) => {
      if (!enabled || locked) return;
      if (e.phase === 'start') return;
      if (e.captured) { finish(); return; }
      if (e.phase === 'end') { finish(); return; }
      begin();
      const H = dom.getBoundingClientRect().height || 1;
      if ((e.button === 2 || e.shift) && cfg.pan) panBy(e.dx, e.dy, H);
      else if (cfg.rotate) { goal.theta -= e.dx / H * PI * cfg.rotateSpeed; goal.phi -= e.dy / H * PI * cfg.rotateSpeed; }
      limit();
    }),
    gs.on('pinch', (e) => {
      if (!enabled || locked) return;
      if (e.phase === 'start') { begin(); return; }
      if (e.phase === 'end') { finish(); return; }
      if (cfg.zoom && e.scale > 0) goal.r /= e.scale;
      if (cfg.pan) panBy(e.dx, e.dy, dom.getBoundingClientRect().height || 1);
      limit();
    }),
    gs.on('wheel', (e) => {
      if (!enabled || locked || !cfg.zoom) return;
      interrupt(); goal.r *= Math.exp(clamp(e.delta, -240, 240) * 0.0012 * cfg.zoomSpeed); limit();
    })
  ];
  const api = {
    camera, target: cur.target, limits: lim, config: cfg, shots,
    get enabled() { return enabled; }, set enabled(v) { enabled = !!v; if (!enabled) finish(); },
    get locked() { return locked; }, get busy() { return !!tr; }, get interacting() { return interacting; },
    on: B.on, off: B.off,
    // 設定：limits（minDist／maxDist／minPolar／maxPolar／minAzimuth／maxAzimuth／bounds:{min:[],max:[]}）與操作（rotate／zoom／pan／rotateSpeed／zoomSpeed／damping）
    // collide：(target, dx, dy, dz, dist) => 這個方向最遠可以退多遠（鏡頭不穿牆用；dx,dy,dz 是從 target 指向鏡頭的單位向量）。設 null 取消
    set(opts) { if (!opts) return api; for (const k in opts) { if (k in lim) lim[k] = opts[k]; else if (k in cfg) cfg[k] = opts[k]; } return api; },
    define(name, pose) { shots[name] = pose; return api; },
    shot(name, ms, opt) { const p = shots[name]; if (!p) { warn('沒有這個鏡頭：' + name); return Promise.resolve(false); } api.current = name; B.emit('shot', name); return api.flyTo(p, ms == null ? 900 : ms, opt); },
    flyTo(pose, ms, opt) { return go(fromPose(pose, { target: new T.Vector3(), fov: pose.fov || goal.fov }), ms, opt); },
    jump(pose) { return api.flyTo(pose, 0); },
    pose() { apply(); return { pos: camera.position.toArray(), look: cur.target.toArray(), fov: cur.fov, dist: cur.r, polar: cur.phi, azimuth: cur.theta }; },
    lock(v) { locked = v !== false; if (locked) finish(); return api; },
    /* 跟隨物件：offset＝相機相對目標的位移、lookAhead＝往移動方向多看幾秒、lerp＝跟上的速度、heading:true＝相機繞到移動方向的後面、ms＝飛過去的時間 */
    follow(obj, f) {
      f = f || {};
      fol = { obj, lookAhead: f.lookAhead || 0, lerp: f.lerp || 5, heading: !!f.heading, last: null, vel: new T.Vector3() };
      const p = obj.getWorldPosition(new T.Vector3());
      if (f.offset) {
        const off = v3(f.offset), r = Math.max(1e-4, off.length());
        go({ target: p, r, phi: Math.acos(clamp(off.y / r, -1, 1)), theta: Math.atan2(off.x, off.z), fov: f.fov || goal.fov }, f.ms == null ? 700 : f.ms);
      } else goal.target.copy(p);
      B.emit('follow', obj); return api;
    },
    unfollow() { fol = null; return api; },
    get following() { return fol ? fol.obj : null; },
    // 呼吸式的極輕微漂移；drift(false) 關掉
    drift(d) { if (!d) drift.amp = 0; else { drift.amp = d.amp == null ? 0.012 : d.amp; drift.speed = d.speed == null ? 0.25 : d.speed; } return api; },
    // 自動慢轉（弧度／秒），使用者操作時暫停；spin(0) 停
    spin(v) { spin = v || 0; return api; },
    shake(amp, ms) { if (!W3D.reduced) shake = { amp: amp || 0.03, dur: (ms || 300) / 1000, t: 0, dt: 0 }; return api; },
    update(dt) {
      time += dt; if (shake) shake.dt = dt;
      if (fol && fol.obj) {
        fol.obj.getWorldPosition(tmp);
        if (fol.last && dt > 0) fol.vel.lerp(tmp2.copy(tmp).sub(fol.last).multiplyScalar(1 / dt), 0.2);
        fol.last = (fol.last || new T.Vector3()).copy(tmp);
        tmp.addScaledVector(fol.vel, fol.lookAhead);
        const k = 1 - Math.exp(-fol.lerp * dt);
        if (tr) tr.to.target.lerp(tmp, k); else goal.target.lerp(tmp, k);
        if (fol.heading && !interacting && !tr && fol.vel.lengthSq() > 1e-3) goal.theta += wrapPi(Math.atan2(-fol.vel.x, -fol.vel.z) - goal.theta) * (1 - Math.exp(-fol.lerp * 0.4 * dt));
      }
      if (tr) {
        tr.t += dt; const k = Math.min(1, tr.t / tr.dur), e = tr.ease(k), a = tr.from, b = tr.to;
        cur.target.copy(a.target).lerp(b.target, e); cur.r = lerp(a.r, b.r, e); cur.phi = lerp(a.phi, b.phi, e); cur.theta = lerp(a.theta, b.theta, e); cur.fov = lerp(a.fov, b.fov, e);
        cp(goal, cur);
        if (k >= 1) { const r = tr.res; tr = null; r(true); B.emit('arrive', api); }
      } else {
        if (spin && !interacting && !locked && !W3D.reduced) goal.theta += spin * dt;
        const a = 1 - Math.exp(-cfg.damping * dt);
        cur.target.lerp(goal.target, a); cur.r += (goal.r - cur.r) * a; cur.phi += (goal.phi - cur.phi) * a; cur.theta += (goal.theta - cur.theta) * a; cur.fov += (goal.fov - cur.fov) * a;
      }
      if (cfg.collide) { const sp = Math.sin(cur.phi), rc = cfg.collide(cur.target, sp * Math.sin(cur.theta), Math.cos(cur.phi), sp * Math.cos(cur.theta), cur.r); colR = !(rc < colR) && isFinite(colR) ? Math.min(rc, colR + (rc - colR) * (1 - Math.exp(-6 * dt))) : rc; } else colR = Infinity;
      apply();
    },
    dispose() { offs.forEach((f) => f()); if (own) gs.dispose(); B.clear(); if (tr) { const r = tr.res; tr = null; r(false); } }
  };
  api.set(o);
  fromPose({ pos: o.pos || camera.position.toArray(), look: o.look || o.target || [0, 0, 0], fov: o.fov || camera.fov }, cur); cp(goal, cur); apply();
  return api;
}
W3D.rig = rig;

/* ───────────────────────── 燈光小工具（陰影跟著畫質開關） ───────────────────────── */
function applyShadow(l) {
  const s = l.userData.w3dShadow; if (!s) return;
  l.castShadow = !!(s.on && Q.shadows);
  const size = Math.min(Q.shadowSize, s.size || 4096);
  if (l.shadow.mapSize.x !== size) { l.shadow.mapSize.set(size, size); if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } }
  l.shadow.bias = s.bias == null ? -0.0003 : s.bias; l.shadow.normalBias = s.normalBias == null ? 0.02 : s.normalBias; l.shadow.radius = s.soft == null ? 3 : s.soft;
  const c = l.shadow.camera;
  if (c.isOrthographicCamera) { const a = s.area || 6; c.left = -a; c.right = a; c.top = a; c.bottom = -a; c.near = 0.1; c.far = s.far || 60; }
  else { c.near = s.near || 0.2; c.far = s.far || 40; }
  c.updateProjectionMatrix();
}
const withShadow = (l, o) => { l.userData.w3dShadow = { on: o.shadow !== false, size: o.shadowSize, area: o.area, far: o.far, bias: o.bias, normalBias: o.normalBias, soft: o.soft }; applyShadow(l); return l; };
W3D.light = {
  // 主光（平行光）。area＝陰影涵蓋的半徑
  key(o) { o = o || {}; const l = new T.DirectionalLight(col(o.color || '#ffffff'), o.intensity == null ? 2.4 : o.intensity); v3(o.pos || [3, 6, 4], l.position); if (o.target) { v3(o.target, l.target.position); l.target.updateMatrixWorld(); } return withShadow(l, o); },
  // 聚光燈：intensity 是燭光（幾公尺的距離大約 30–200）
  spot(o) { o = o || {}; const l = new T.SpotLight(col(o.color || '#ffffff'), o.intensity == null ? 60 : o.intensity, o.distance || 0, o.angle == null ? 0.5 : o.angle, o.penumbra == null ? 0.6 : o.penumbra, o.decay == null ? 2 : o.decay); v3(o.pos || [0, 5, 0], l.position); if (o.target) { v3(o.target, l.target.position); l.target.updateMatrixWorld(); } return withShadow(l, o); },
  point(o) { o = o || {}; const l = new T.PointLight(col(o.color || '#ffd9a8'), o.intensity == null ? 12 : o.intensity, o.distance || 0, o.decay == null ? 2 : o.decay); v3(o.pos || [0, 2, 0], l.position); return withShadow(l, Object.assign({ shadow: false }, o)); },
  fill(o) { o = o || {}; return new T.HemisphereLight(col(o.sky || '#cfe0ff'), col(o.ground || '#2a2420'), o.intensity == null ? 0.5 : o.intensity); },
  ambient(o) { o = o || {}; return new T.AmbientLight(col(o.color || '#ffffff'), o.intensity == null ? 0.3 : o.intensity); },
  refresh: applyShadow
};

/* ───────────────────────── 場景管理 ───────────────────────── */
// 放掉一棵物件樹在 GPU 上的東西，但物件本身照舊可用（換 renderer 時用）
function releaseGPU(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    eachMaterial(o, (m) => { eachTexture(m, (t) => t.dispose()); m.dispose(); });
    if (o.isLight && o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
    if (o.userData && o.userData.targets) o.userData.targets.forEach((rt) => rt.dispose());
  });
}
function requalify(root, S) {
  const swap = new Map();
  root.traverse((ob) => {
    if (ob.isLight && ob.userData.w3dShadow) applyShadow(ob);
    if (ob.userData && typeof ob.userData.onQuality === 'function') ob.userData.onQuality(Q, S);
    if (!ob.material) return;
    const fix = (m) => {
      if (!m) return m;
      const k = m.userData && m.userData.w3d;
      if (!k || m.userData.w3dKeep || !M[k.kind] || (S && S.opts.autoMaterials === false)) { m.needsUpdate = true; return m; }
      if (!swap.has(m)) { const nm = M[k.kind](k.params); nm.visible = m.visible; swap.set(m, nm); }
      return swap.get(m);
    };
    ob.material = Array.isArray(ob.material) ? ob.material.map(fix) : fix(ob.material);
  });
  swap.forEach((nm, m) => { eachTexture(m, (t) => t.dispose()); m.dispose(); });
  return swap;
}
const STAGE_EVENTS = { resize: 1, quality: 1, renderer: 1, pause: 1, resume: 1, lost: 1, restored: 1, dispose: 1, materials: 1 };

function stage(el, o) {
  o = o || {};
  if (!el || !el.appendChild) throw new Error('W3D.stage：第一個參數要是放場景的容器元素');
  if (!W3D.supported) { const e = new Error('W3D.stage：這個瀏覽器或裝置無法建立 WebGL2，3D 場景沒辦法顯示'); e.code = 'W3D_NO_WEBGL'; throw e; }
  if (el.__w3dStage) { warn('同一個容器重複建立 stage，已先銷毀舊的'); el.__w3dStage.dispose(); }
  const B = bus(), updaters = new Set(), ray = new T.Raycaster(), ndc = new T.Vector2(), tmpV = new T.Vector3();
  let renderer = null, aaNow = false, raf = 0, started = false, inView = true, parked = false, lost = false, disposed = false, lastTs = 0;
  let envName = null, envOpts = null, cssScale = 1, fpsN = 0, fpsT = 0;
  /* 軟體算圖（沒有顯示卡，例如 SwiftShader）：第一次用到的 shader 要在 GPU 那邊現場編譯，畫面合成時主執行緒會一直等它（一等好幾秒，整頁叫不動）。
     所以一開始先把畫布藏起來：先只編 shader（連結 shader 時主執行緒也要等），交給 GPU 做完（fence，不卡主執行緒）再畫；
     有新 shader 的那一張畫完也一樣等 GPU 做完再畫下一張；沒有新 shader 了才顯示。畫布第一次顯示之前本來就是空的，看起來一樣。有顯示卡時什麼都不做。
     GPU 編好之後、畫之前，再一支一支先問好每支 shader 的資料：第一次用到 shader 時主執行緒要同步問 GPU，GPU 正忙（例如別的分頁也在編 shader）時一問就卡，
     全部擠在同一張畫面裡問會卡好幾秒，所以每支分開在不同的 task 問。 */
  const soft = gpu.soft;
  let warming = soft, warmSync = null, warmN = -1, warmC = true, warmT0 = now(), warmTimer = 0, warmWait = [], warmQ = null;
  const warmAsked = new WeakSet();

  function makeRenderer() {
    let r;
    aaNow = !!(Q.aa && o.aa !== false);
    try { r = new T.WebGLRenderer({ antialias: aaNow, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!o.preserve, stencil: false }); }
    catch (er) { const e = new Error('W3D.stage：無法建立 WebGL 繪圖環境（' + ((er && er.message) || er) + '）'); e.code = 'W3D_NO_WEBGL'; throw e; }
    r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = o.exposure == null ? 1 : o.exposure;
    r.shadowMap.type = T.PCFShadowMap; r.info.autoReset = false;
    r.setClearColor(0x000000, o.alpha ? 0 : 1);
    const c = r.domElement;
    c.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:block;touch-action:none;outline:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;';
    if (warming) c.style.visibility = 'hidden';
    c.addEventListener('webglcontextlost', onLost); c.addEventListener('webglcontextrestored', onRestored);
    return r;
  }
  function onLost(e) { e.preventDefault(); lost = true; B.emit('lost'); }
  function onRestored() { lost = false; if (envName) { env.release(renderer); S.setEnv(envName, envOpts); } B.emit('restored'); kick(); }

  renderer = makeRenderer();
  try { if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; } catch (e) { /* 略過 */ }
  el.insertBefore(renderer.domElement, el.firstChild);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(o.fov || 40, 1, o.near || 0.1, o.far || 200);
  camera.position.set(0, 1.5, 6);
  if (o.bg != null && !o.alpha) scene.background = col(o.bg);
  const gs = gestures(el, { filter: (e) => e.target === renderer.domElement });
  const ctl = o.controls === false ? { rotate: false, zoom: false, pan: false } : (o.controls || {});
  const rigApi = rig(camera, el, Object.assign({ gestures: gs }, ctl));
  if (o.controls === false) rigApi.enabled = false;

  const S = {
    el, scene, camera, rig: rigApi, opts: o, time: 0, frame: 0, timeScale: 1, fps: o.fps || 0,
    stats: { fps: 0, calls: 0, triangles: 0, ms: 0 },
    clock: { get elapsed() { return S.time; }, get delta() { return S.dt; }, get running() { return active(); } }, dt: 0,
    get renderer() { return renderer; }, get canvas() { return renderer.domElement; }, get running() { return active(); }, get disposed() { return disposed; },
    get width() { return el.clientWidth; }, get height() { return el.clientHeight; }, get scale() { return cssScale; },
    // 註冊每幀更新 fn(dt, t)；回傳取消函式
    add(fn) { updaters.add(fn); return () => updaters.delete(fn); },
    start() { started = true; kick(); return S; },
    stop() { started = false; if (raf) cancelAnimationFrame(raf); raf = 0; return S; },
    resize, render, step,
    /* 暖機：軟體算圖時，先把目前的場景畫在藏起來的畫布上，等 GPU 把新的 shader 編好、畫完（不卡主執行緒）才顯示；回傳 Promise。
       有顯示卡時馬上 resolve。會暫時藏起畫布，所以只在畫面被遮住（載入遮罩）或還沒顯示時用 */
    warm() {
      if (!soft || disposed) return Promise.resolve();
      return new Promise((res) => {
        warmWait.push(res);
        if (!warming) { warming = true; warmN = -1; warmC = true; warmT0 = now(); renderer.domElement.style.visibility = 'hidden'; }
        if (!warmSync && !warmQ) render();
      });
    },
    on(type, cb) {
      if (STAGE_EVENTS[type]) return B.on(type, cb);
      return gs.on(type, (e) => { e.pick = (objs, opt) => S.pick(e.x, e.y, objs, opt); e.stage = S; cb(e); });
    },
    // 用螢幕座標（clientX／clientY）點選場景：回傳最近的交點（{ object, point, distance, face, instanceId … }）或 null。已處理 bridge.js 的縮放
    pick(cx, cy, objects, opt) {
      const rc = renderer.domElement.getBoundingClientRect(); if (!rc.width || !rc.height) return null;
      ndc.set((cx - rc.left) / rc.width * 2 - 1, -((cy - rc.top) / rc.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const list = objects ? (Array.isArray(objects) ? objects : [objects]) : scene.children;
      const hits = ray.intersectObjects(list, !(opt && opt.recursive === false)).filter((h) => { for (let p = h.object; p; p = p.parent) if (!p.visible || (p.userData && p.userData.noPick)) return false; return true; });
      return opt && opt.all ? hits : hits[0] || null;
    },
    // 螢幕座標對到水平面 y＝h 上的點（拖曳物件、移動光源用）；沒交點回傳 null
    pointOnPlane(cx, cy, h, out) {
      const rc = renderer.domElement.getBoundingClientRect(); if (!rc.width) return null;
      ndc.set((cx - rc.left) / rc.width * 2 - 1, -((cy - rc.top) / rc.height) * 2 + 1); ray.setFromCamera(ndc, camera);
      const d = ray.ray.direction, og = ray.ray.origin, t = (( h || 0) - og.y) / d.y;
      if (!isFinite(t) || t < 0) return null;
      return (out || new T.Vector3()).copy(og).addScaledVector(d, t);
    },
    // 世界座標 → 容器內的像素座標（未縮放，直接拿來定位疊在上面的 HTML 標籤）
    toScreen(world) {
      tmpV.copy(world.isVector3 ? world : v3(world)).project(camera);
      return { x: (tmpV.x * 0.5 + 0.5) * el.clientWidth, y: (-tmpV.y * 0.5 + 0.5) * el.clientHeight, visible: tmpV.z > -1 && tmpV.z < 1 && Math.abs(tmpV.x) <= 1.05 && Math.abs(tmpV.y) <= 1.05 };
    },
    // 環境貼圖：setEnv(name, { background:true|false, blur, intensity, rotation })
    setEnv(name, opt) {
      envName = name; envOpts = opt || null;
      const tex = name ? env(name, renderer, opt) : null;
      scene.environment = tex;
      if (opt && opt.intensity != null) scene.environmentIntensity = opt.intensity;
      if (opt && opt.rotation != null) { scene.environmentRotation.y = opt.rotation; scene.backgroundRotation.y = opt.rotation; }
      if (opt && opt.background) { scene.background = tex; scene.backgroundBlurriness = opt.blur == null ? 0.35 : opt.blur; scene.backgroundIntensity = opt.backgroundIntensity == null ? 1 : opt.backgroundIntensity; }
      return tex;
    },
    get env() { return envName; },
    // 霧：fog(color, near, far) 線性；fog(color, density) 指數；fog(null) 關掉
    fog(color, a, b) { scene.fog = color == null ? null : b == null ? new T.FogExp2(col(color), a == null ? 0.03 : a) : new T.Fog(col(color), a, b); return S; },
    set exposure(v) { renderer.toneMappingExposure = v; o.exposure = v; }, get exposure() { return renderer.toneMappingExposure; },
    /* 高解析截圖：capture(w, h, { transparent, type, quality }) → dataURL。會暫時把畫布換成指定大小重畫一張，不受畫面大小限制（上限是 GPU 的貼圖大小） */
    capture(w, h, opt) {
      opt = opt || {};
      const cap = Math.min(renderer.capabilities.maxTextureSize || 4096, opt.max || 4096);
      w = Math.max(1, Math.round(w || el.clientWidth * 2)); h = Math.max(1, Math.round(h || el.clientHeight * 2));
      const k = Math.min(1, cap / Math.max(w, h)); w = Math.round(w * k); h = Math.round(h * k);
      const pr = renderer.getPixelRatio(), bg = scene.background, cc = renderer.getClearColor(new T.Color()), ca = renderer.getClearAlpha();
      let url = '';
      try {
        renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
        if (opt.transparent) { scene.background = null; renderer.setClearColor(0x000000, 0); }
        draw();
        url = renderer.domElement.toDataURL(opt.type || 'image/png', opt.quality);
      } finally {
        scene.background = bg; renderer.setClearColor(cc, ca); renderer.setPixelRatio(pr); resize(); draw();
      }
      return url;
    },
    // 把一棵物件樹從場景拿掉並釋放它的 GPU 資源
    remove(obj) { if (obj) { if (obj.parent) obj.parent.remove(obj); disposeTree(obj); } return S; },
    // 清空場景（保留 stage 與 renderer）
    clear() { [...scene.children].forEach((c) => { scene.remove(c); disposeTree(c); }); updaters.clear(); return S; },
    _applyQuality() {
      if (disposed) return;
      if (!!(Q.aa && o.aa !== false) !== aaNow) {
        const old = renderer; env.release(old); releaseGPU(scene);
        old.domElement.removeEventListener('webglcontextlost', onLost); old.domElement.removeEventListener('webglcontextrestored', onRestored);
        old.dispose(); old.forceContextLoss(); old.domElement.remove();
        renderer = makeRenderer(); el.insertBefore(renderer.domElement, el.firstChild);
        if (warmSync || warmQ) { warmSync = null; warmQ = null; clearTimeout(warmTimer); warmTimer = 0; }   // 換了 renderer：舊的 fence 不算了
        B.emit('renderer', renderer);
      }
      renderer.shadowMap.enabled = !!(Q.shadows && o.shadows !== false);
      renderer.transmissionResolutionScale = Q.transmissionScale;
      resize();
      if (envName) S.setEnv(envName, envOpts);
      const swap = requalify(scene, S);
      B.emit('quality', Q, swap);
      if (!active()) { try { render(); } catch (e) { /* 略過 */ } }
    },
    /* 釋放一切：停止迴圈、移除監聽、釋放場景裡所有 geometry／material／texture／render target 與 renderer。回傳釋放後 renderer.info.memory 的數字（應為 0） */
    dispose() {
      if (disposed) return null; disposed = true;
      clearTimeout(warmTimer); warmTimer = 0; warmSync = null; warmQ = null; warming = false;
      { const l = warmWait; warmWait = []; l.forEach((f) => f()); }
      B.emit('dispose');
      S.stop();
      try { ro && ro.disconnect(); io && io.disconnect(); } catch (e) { /* 略過 */ }
      document.removeEventListener('visibilitychange', onVis); window.removeEventListener('wos:park', onPark); window.removeEventListener('wos:unpark', onUnpark);
      document.removeEventListener('wos:covered', onCover); document.removeEventListener('wos:uncovered', onUncover);
      window.removeEventListener('resize', resize);
      rigApi.dispose(); gs.dispose(); updaters.clear();
      disposeTree(scene); scene.clear();
      scene.environment = null; scene.background = null; env.release(renderer);
      renderer.renderLists.dispose();
      const mem = { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures };
      renderer.domElement.removeEventListener('webglcontextlost', onLost); renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
      stages.delete(S); if (el.__w3dStage === S) el.__w3dStage = null;
      B.clear();
      clearTimeout(lingerT);
      if (!stages.size && assets.linger >= 0) lingerT = setTimeout(() => { if (!stages.size) assets.dispose(); }, assets.linger);
      return mem;
    }
  };

  function active() { return started && !disposed && !lost && !parked && !covered && inView && !document.hidden; }
  function kick() { if (active() && !raf) { lastTs = 0; raf = requestAnimationFrame(loop); B.emit('resume'); } }
  function loop(ts) {
    raf = 0;
    if (!active()) { B.emit('pause'); return; }
    raf = requestAnimationFrame(loop);
    const target = window.WarmthFluid?.policy.hz || 0;
    const cap = target && S.fps ? Math.min(target,S.fps) : target || S.fps;
    if (cap && lastTs && ts - lastTs < 1000 / cap - 2) return;
    const raw = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 1 / 60; lastTs = ts;
    fpsN++; fpsT += raw; if (fpsT >= 0.5) { S.stats.fps = Math.round(fpsN / fpsT); fpsN = 0; fpsT = 0; }
    step(raw * S.timeScale, ts);
  }
  // 手動推進一幀（測試、截圖前用）：step(dt)
  function step(dt, ts) {
    dt = dt == null ? 1 / 60 : dt;
    S.dt = dt; S.time += dt; S.frame++;
    const stamp = ts == null ? -S.frame : ts;
    if (animStamp !== stamp) { animStamp = stamp; animTick(dt); }
    rigApi.update(dt);
    updaters.forEach((fn) => fn(dt, S.time));
    autos.forEach((a) => { let r = a; while (r.parent) r = r.parent; if (r === scene) a.update(dt, S.time); });
    render();
  }
  function render() {
    if (warmSync || warmQ) return;              // 軟體算圖暖機中：GPU 還在做上一張（編 shader），或還在一支一支問 shader，這張先不畫
    if (warming && warmC) {                     // 這一輪的第一張：先只編 shader、不畫
      warmC = false;
      try { renderer.compile(scene, camera); } catch (e) { /* 略過 */ }
      if (warmFence()) return;
    }
    draw();
    if (warming) warmStep();
  }
  function draw() {
    const t0 = now();
    frameId++;
    renderer.info.reset();
    renderer.render(scene, camera);
    S.stats.calls = renderer.info.render.calls; S.stats.triangles = renderer.info.render.triangles; S.stats.ms = now() - t0;
    S.stats.geometries = renderer.info.memory.geometries; S.stats.textures = renderer.info.memory.textures;
  }
  // 暖機：這一張有新的 shader（programs 變多）就先藏著，放一個 fence 交給 GPU 做完再畫下一張；沒有新的了就顯示。最多等 20 秒
  function warmStep() {
    const n = (renderer.info.programs || []).length;
    if (n !== warmN && now() - warmT0 < 20000) { warmN = n; if (warmFence()) return; }
    warmEnd();
  }
  function warmFence() {
    const gl = renderer.getContext();
    try { warmSync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); } catch (e) { warmSync = null; }
    if (!warmSync) return false;
    clearTimeout(warmTimer); warmTimer = setTimeout(warmPoll, 32);
    return true;
  }
  // 不靠 rAF 輪詢：迴圈沒在跑（只手動畫一張）的場景也會畫下一張、顯示出來
  function warmPoll() {
    warmTimer = 0;
    if (!warmSync || disposed) return;
    const gl = renderer.getContext();
    let ok = true;
    try { ok = gl.getSyncParameter(warmSync, gl.SYNC_STATUS) === gl.SIGNALED; } catch (e) { ok = true; }
    if (!ok && now() - warmT0 < 20000) { warmTimer = setTimeout(warmPoll, 32); return; }
    try { gl.deleteSync(warmSync); } catch (e) { /* 略過 */ }
    warmSync = null;
    warmQ = [];
    for (const p of renderer.info.programs || []) {
      if (warmAsked.has(p)) continue;
      warmQ.push(() => { warmAsked.add(p); p.getUniforms(); p.getAttributes(); });
    }
    // 軟體繪圖第一次畫到貼圖才上傳，texSubImage2D 會等前面的繪製命令。
    // 只分批上傳會用到的靜態圖片，影片、算圖目標和動態資料仍由原本的 render 處理。
    if (warmN === -1) {
      const light = scene.environment;
      if (light?.userData.w3dBaked) {
        warmQ.push(() => { if (light === scene.environment) renderer.initTexture(light); });
      }
      const materials = new Set(), textures = new Set();
      scene.traverseVisible(obj => eachMaterial(obj, mat => {
        if (!mat || !mat.visible || materials.has(mat)) return;
        materials.add(mat);
        eachTexture(mat, texture => {
          if (textures.has(texture) || texture.isRenderTargetTexture || texture.isVideoTexture || texture.isDataTexture || texture.isDepthTexture) return;
          const img = texture.image;
          if (!img?.width || !img.height || img.complete === false) return;
          textures.add(texture);
          warmQ.push(() => {
            // 分批執行期間可能已跳過這個場景，不要把卸載的貼圖傳回 GPU。
            let root = obj;
            while (root.parent) root = root.parent;
            if (root === scene) renderer.initTexture(texture);
          });
        });
      }));
    }
    warmAsk();
  }
  // 每個 task 只查一支 shader 或上傳一張貼圖，讓輸入與 UI 更新可以穿插執行。
  function warmAsk() {
    warmTimer = 0;
    if (!warmQ || disposed) return;
    const prepare = warmQ.shift();
    if (prepare) {
      try { prepare(); } catch { /* 由正式繪製重試 */ }
      warmTimer = setTimeout(warmAsk, 0);
      return;
    }
    warmQ = null;
    if (!raf) render();
  }
  function warmEnd() {
    warming = false;
    renderer.domElement.style.visibility = '';
    const l = warmWait; warmWait = []; l.forEach((f) => f());
  }
  function resize() {
    if (disposed) return;
    const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
    const rc = el.getBoundingClientRect(); cssScale = el.offsetWidth && rc.width ? rc.width / el.offsetWidth : 1;
    const pr = clamp((window.devicePixelRatio || 1) * cssScale, 0.75, TIERS[Q.tier].pixelRatio) * (o.resolution || 1);
    renderer.setPixelRatio(Math.min(2, pr)); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    B.emit('resize', w, h);
  }
  const onVis = () => { if (!document.hidden) kick(); };
  const onPark = () => { parked = true; };
  const onUnpark = () => { parked = false; kick(); };
  // 被別的 App 整個蓋住（外殼 → bridge.js 的 wos:covered）：不畫；露出來接著畫
  let covered = document.documentElement.classList.contains('wos-covered');
  const onCover = () => { covered = true; };
  const onUncover = () => { covered = false; kick(); };
  document.addEventListener('visibilitychange', onVis); window.addEventListener('wos:park', onPark); window.addEventListener('wos:unpark', onUnpark);
  document.addEventListener('wos:covered', onCover); document.addEventListener('wos:uncovered', onUncover);
  window.addEventListener('resize', resize);
  let ro = null, io = null;
  if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(() => resize()); ro.observe(el); }
  if (typeof IntersectionObserver !== 'undefined') { io = new IntersectionObserver((en) => { inView = en[en.length - 1].isIntersecting; if (inView) kick(); }); io.observe(el); }

  renderer.shadowMap.enabled = !!(Q.shadows && o.shadows !== false);
  renderer.transmissionResolutionScale = Q.transmissionScale;
  resize();
  if (o.env) S.setEnv(o.env, o.envOptions);
  if (o.fog) S.fog(o.fog.color, o.fog.near == null ? o.fog.density : o.fog.near, o.fog.far);
  clearTimeout(lingerT);
  stages.add(S); el.__w3dStage = S;
  if (o.autoStart !== false) S.start();
  return S;
}
W3D.stage = stage;
W3D.stages = stages;

/* ───────────────────────── 效果小工具 ───────────────────────── */
const FX = {};
const softDot = () => assets.canvasTex('fx-softdot', 128, 128, (x) => {
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(0.6, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
}, { repeat: false });
const softShadow = () => assets.canvasTex('fx-contact', 128, 128, (x) => {
  const g = x.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.35, 'rgba(0,0,0,.72)'); g.addColorStop(0.7, 'rgba(0,0,0,.2)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
}, { repeat: false });

/* 黑色鏡面地板。size：邊長或 [寬, 深]；opts：{ color, blur 0…1, strength 0…1, polish, shape:'circle', repeat, exclude(obj)→true 就不反射 }
   高／中畫質：把場景對著地板鏡射再畫一次到貼圖，依粗糙度模糊後疊進石材（柔和、不搶戲）；低畫質：高拋光石材＋環境貼圖假反射。
   回傳 Mesh（法線朝 +Y，放在 y＝0）；mesh.setMirror({ strength, blur }) 可即時調整。標了 userData.noReflect 的物件不會出現在倒影裡。
   平面反射的做法參考 three.js 的 Reflector（MIT）。 */
FX.mirrorFloor = (size, o) => {
  o = o || {};
  const w = Array.isArray(size) ? size[0] : size || 20, d = Array.isArray(size) ? size[1] : size || 20;
  const geo = o.shape === 'circle' ? new T.CircleGeometry(w / 2, 72) : new T.PlaneGeometry(w, d);
  geo.rotateX(-PI / 2);
  const st = { strength: o.strength == null ? 0.5 : o.strength, blur: o.blur == null ? 0.35 : o.blur };
  const U = { tMirror: { value: null }, uMirrorM: { value: new T.Matrix4() }, uMirrorK: { value: st.strength }, uMirrorBlur: { value: st.blur } };
  const rt = new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, depthBuffer: true });
  U.tMirror.value = rt.texture;
  let reflecting = false;
  function material() {
    reflecting = !!(Q.reflect && o.reflect !== false);
    const m = M.blackStone({ polish: o.polish == null ? (reflecting ? 0.82 : 0.93) : o.polish, color: o.color, repeat: o.repeat || [Math.max(1, w / 5), Math.max(1, d / 5)] });
    m.userData.w3dKeep = true;
    if (!reflecting) { m.envMapIntensity *= 0.4; return m; }
    m.envMapIntensity *= 0.08;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uMirrorM; varying vec4 vMirrorCoord;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvMirrorCoord = uMirrorM * modelMatrix * vec4( transformed, 1.0 );');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tMirror; uniform float uMirrorK; uniform float uMirrorBlur; varying vec4 vMirrorCoord;')
        .replace('#include <opaque_fragment>', `
        {
          vec2 mUv = vMirrorCoord.xy / max( vMirrorCoord.w, 1e-5 );
          float mLod = uMirrorBlur * 3.6 + roughnessFactor * 5.0;
          vec2 mPx = ( 1.0 + mLod * 1.5 ) / vec2( textureSize( tMirror, 0 ) );
          vec3 mC = textureLod( tMirror, mUv, mLod ).rgb * 2.0;
          mC += textureLod( tMirror, mUv + vec2( mPx.x, mPx.y ), mLod ).rgb + textureLod( tMirror, mUv + vec2( - mPx.x, mPx.y ), mLod ).rgb;
          mC += textureLod( tMirror, mUv + vec2( mPx.x, - mPx.y ), mLod ).rgb + textureLod( tMirror, mUv + vec2( - mPx.x, - mPx.y ), mLod ).rgb;
          mC /= 6.0;
          float mNV = clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
          float mF = mix( 0.32, 1.0, pow( 1.0 - mNV, 3.0 ) );
          outgoingLight += min( mC, vec3( 6.0 ) ) * uMirrorK * mF * ( 1.0 - roughnessFactor * 0.9 );
        }
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'w3d-mirror-floor';
    return m;
  }
  const mesh = new T.Mesh(geo, material());
  mesh.receiveShadow = true; mesh.name = 'w3d:mirrorFloor';
  const vcam = new T.PerspectiveCamera(); vcam.userData.w3dMirrorCam = true;
  const plane = new T.Plane(), nrm = new T.Vector3(), mpos = new T.Vector3(), cpos = new T.Vector3(), rot = new T.Matrix4(), look = new T.Vector3(), view = new T.Vector3(), tgt = new T.Vector3(), clip = new T.Vector4(), q = new T.Vector4(), sz = new T.Vector2();
  let busy = false, lastFrame = -1;
  mesh.onBeforeRender = (renderer, scene, camera) => {
    if (!reflecting || busy || st.strength <= 0 || camera.userData.w3dMirrorCam) return;
    if (stages.size) { if (lastFrame === frameId) return; lastFrame = frameId; }
    mpos.setFromMatrixPosition(mesh.matrixWorld); cpos.setFromMatrixPosition(camera.matrixWorld);
    rot.extractRotation(mesh.matrixWorld); nrm.set(0, 1, 0).applyMatrix4(rot);
    view.subVectors(mpos, cpos); if (view.dot(nrm) > 0) return;
    view.reflect(nrm).negate().add(mpos);
    rot.extractRotation(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rot).add(cpos);
    tgt.subVectors(mpos, look).reflect(nrm).negate().add(mpos);
    vcam.position.copy(view); vcam.up.set(0, 1, 0).applyMatrix4(rot).reflect(nrm); vcam.lookAt(tgt);
    vcam.near = camera.near; vcam.far = camera.far; vcam.updateMatrixWorld(); vcam.projectionMatrix.copy(camera.projectionMatrix);
    U.uMirrorM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    plane.setFromNormalAndCoplanarPoint(nrm, mpos).applyMatrix4(vcam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const pm = vcam.projectionMatrix.elements;
    q.x = (Math.sign(clip.x) + pm[8]) / pm[0]; q.y = (Math.sign(clip.y) + pm[9]) / pm[5]; q.z = -1; q.w = (1 + pm[10]) / pm[14];
    clip.multiplyScalar(2 / clip.dot(q));
    pm[2] = clip.x; pm[6] = clip.y; pm[10] = clip.z + 1 - 0.003; pm[14] = clip.w;
    renderer.getDrawingBufferSize(sz);
    const k = Q.reflectScale || 0.5, rw = Math.max(64, Math.min(1536, Math.round(sz.x * k))), rh = Math.max(64, Math.min(1536, Math.round(sz.y * k)));
    if (rt.width !== rw || rt.height !== rh) rt.setSize(rw, rh);
    const hidden = [];
    scene.traverse((ob) => { if (ob.visible && ob !== mesh && ob.userData && (ob.userData.noReflect || (o.exclude && o.exclude(ob)))) { ob.visible = false; hidden.push(ob); } });
    const prevRT = renderer.getRenderTarget(), prevAuto = renderer.shadowMap.autoUpdate, prevTS = renderer.transmissionResolutionScale;
    busy = true; mesh.visible = false;
    renderer.shadowMap.autoUpdate = false; renderer.transmissionResolutionScale = prevTS * 0.5;
    renderer.setRenderTarget(rt); renderer.clear();
    renderer.render(scene, vcam);
    renderer.setRenderTarget(prevRT); renderer.shadowMap.autoUpdate = prevAuto; renderer.transmissionResolutionScale = prevTS;
    if (camera.viewport !== undefined) renderer.state.viewport(camera.viewport);
    mesh.visible = true; busy = false;
    for (let i = 0; i < hidden.length; i++) hidden[i].visible = true;
  };
  mesh.setMirror = (v) => { if (v.strength != null) U.uMirrorK.value = st.strength = v.strength; if (v.blur != null) U.uMirrorBlur.value = st.blur = v.blur; return mesh; };
  mesh.userData.targets = [rt];
  mesh.userData.onQuality = () => { const old = mesh.material; mesh.material = material(); eachTexture(old, (t) => { if (t !== rt.texture) t.dispose(); }); old.dispose(); };
  mesh.userData.dispose = () => rt.dispose();
  Object.defineProperty(mesh.userData, 'reflecting', { get: () => reflecting });
  return mesh;
};

// 焦散光斑的 GLSL：會流動的細胞紋——細胞邊界是細亮線、交會處特別亮，像水面或玻璃把光聚成的網狀光紋
const CAUSTIC_GLSL = `
  vec2 w3dH2( vec2 p ) { p = vec2( dot( p, vec2( 127.1, 311.7 ) ), dot( p, vec2( 269.5, 183.3 ) ) ); return fract( sin( p ) * 43758.5453 ); }
  vec2 w3dCell( vec2 p, float t ) {
    vec2 i = floor( p ), f = fract( p ); float f1 = 8.0, f2 = 8.0;
    for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
      vec2 g = vec2( float( x ), float( y ) ), o = w3dH2( i + g );
      o = 0.5 + 0.46 * sin( t + 6.2831 * o );
      float d = length( g + o - f );
      if ( d < f1 ) { f2 = f1; f1 = d; } else if ( d < f2 ) f2 = d;
    }
    return vec2( f1, f2 );
  }
  float w3dCaustic( vec2 p, float t ) {
    vec2 q = p + 0.3 * vec2( sin( p.y * 1.3 + t * 0.5 ), cos( p.x * 1.1 - t * 0.4 ) );
    vec2 a = w3dCell( q, t * 0.8 ), b = w3dCell( q * 0.57 + 7.1, t * 0.6 + 3.0 );
    float line = 1.0 - smoothstep( 0.0, 0.11, a.y - a.x );
    float node = pow( a.x * 1.3, 8.0 );
    float swell = 0.3 + 1.15 * pow( b.x, 1.6 );
    return ( line * line * 0.5 + node * 1.5 + pow( a.x * 1.25, 3.0 ) * 0.1 ) * swell;
  }`;
/* 程序化焦散。target：
   · 數字／[寬, 深]／Mesh → 回傳一片加法混合的光斑平面（放在地面或牆面上方一點點；給 Mesh 就照它的大小）
   · SpotLight → 把動態焦散貼圖設成 light.map，光斑會真的投在所有被照到的表面上；回傳 { texture, dispose() }
   opts：{ color, scale（紋路大小）, speed, intensity, chroma（色散偏移）, radial（邊緣淡出，預設 true）, size（貼圖解析度） } */
FX.caustics = (target, o) => {
  o = o || {};
  const speed = o.speed == null ? 1 : o.speed;
  const uni = { uTime, uSpeed: { value: speed }, uScale: { value: o.scale || 3 }, uColor: { value: col(o.color || '#bfe3ff') }, uK: { value: o.intensity == null ? 1 : o.intensity }, uChroma: { value: o.chroma == null ? 0.012 : o.chroma }, uRadial: { value: o.radial === false ? 0 : 1 } };
  const frag = (out) => `uniform float uTime; uniform float uSpeed; uniform float uScale; uniform vec3 uColor; uniform float uK; uniform float uChroma; uniform float uRadial; varying vec2 vUv;
    ${CAUSTIC_GLSL}
    void main(){
      vec2 p = ( vUv - 0.5 ) * uScale * 2.0; float t = uTime * uSpeed;
      vec3 c = vec3( w3dCaustic( p * ( 1.0 + uChroma ), t ), w3dCaustic( p, t ), w3dCaustic( p * ( 1.0 - uChroma ), t ) );
      float r = length( vUv - 0.5 ) * 2.0, m = mix( 1.0, smoothstep( 1.0, 0.25, r ), uRadial );
      ${out}
    }`;
  const vert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
  if (target && target.isLight) {
    const N = o.size || (Q.tier === 'low' ? 128 : 256);
    const rt = new T.WebGLRenderTarget(N, N, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter });
    const sc = new T.Scene(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: uni, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: frag('gl_FragColor = vec4( ( 0.45 + c * uK * 0.5 ) * uColor * m, 1.0 );'), depthTest: false, depthWrite: false }));
    quad.frustumCulled = false; sc.add(quad);
    // 掛一個看不見的小物件，借它的 onBeforeRender 每幀更新貼圖
    const hook = new T.Mesh(new T.PlaneGeometry(0.001, 0.001), new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }));
    hook.frustumCulled = false; hook.userData.noPick = true; hook.userData.noReflect = true; hook.name = 'w3d:causticsHook';
    let busy = false, lastT = -1;
    hook.onBeforeRender = (renderer, scene, camera) => {
      if (busy || lastT === uTime.value || camera.userData.w3dMirrorCam) return;
      lastT = uTime.value; busy = true;
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(prev);
      if (camera.viewport !== undefined) renderer.state.viewport(camera.viewport);
      busy = false;
    };
    hook.userData.targets = [rt];
    hook.userData.dispose = () => { rt.dispose(); quad.geometry.dispose(); quad.material.dispose(); if (target.map === rt.texture) target.map = null; };
    target.add(hook); target.map = rt.texture;
    return { texture: rt.texture, hook, uniforms: uni, dispose() { target.remove(hook); disposeTree(hook); } };
  }
  let geo;
  if (target && target.isMesh) geo = target.geometry.clone();
  else { const w = Array.isArray(target) ? target[0] : target || 6, d = Array.isArray(target) ? target[1] : target || 6; geo = new T.PlaneGeometry(w, d); geo.rotateX(-PI / 2); }
  const mesh = new T.Mesh(geo, new T.ShaderMaterial({
    uniforms: uni, vertexShader: vert,
    fragmentShader: frag('gl_FragColor = vec4( c * uColor * uK * m, 1.0 );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>'),
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  }));
  mesh.renderOrder = 2; mesh.userData.noPick = true; mesh.userData.noReflect = true; mesh.name = 'w3d:caustics';
  if (target && target.isMesh) { target.add(mesh); } else mesh.position.y = 0.004;
  mesh.userData.uniforms = uni;
  return mesh;
};
/* 體積光錐（便宜版）：加法混合的圓錐＋流動的光紋。原點在光源處，預設往 -Y 照。
   opts：{ length, radius（底部半徑）, top（頂部半徑）, color, intensity, edge（邊緣柔化）, speed } */
FX.lightShaft = (o) => {
  o = o || {};
  const len = o.length || 4, r1 = o.top == null ? 0.08 : o.top, r2 = o.radius || 1.2;
  const g = new T.CylinderGeometry(r1, r2, len, 40, 1, true); g.translate(0, -len / 2, 0);
  const m = new T.ShaderMaterial({
    uniforms: { uTime, uColor: { value: col(o.color || '#dfeaff') }, uK: { value: o.intensity == null ? 0.25 : o.intensity }, uEdge: { value: o.edge == null ? 3.2 : o.edge }, uSpeed: { value: o.speed == null ? 1 : o.speed } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vV = normalize( - mv.xyz ); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float uTime; uniform vec3 uColor; uniform float uK; uniform float uEdge; uniform float uSpeed; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){
        float facing = pow( abs( dot( normalize( vN ), normalize( vV ) ) ), uEdge );
        float along = pow( vUv.y, 1.3 ) * smoothstep( 0.0, 0.3, vUv.y ) * smoothstep( 1.0, 0.8, vUv.y );
        float a = vUv.x * 6.2831, t = uTime * uSpeed;
        float streak = 0.72 + 0.16 * sin( a * 7.0 + t * 0.35 ) + 0.12 * sin( a * 13.0 - t * 0.23 + vUv.y * 3.0 );
        gl_FragColor = vec4( uColor * uK * facing * along * streak, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending
  });
  const mesh = new T.Mesh(g, m); mesh.renderOrder = 3; mesh.userData.noPick = true; mesh.userData.noReflect = true; mesh.name = 'w3d:lightShaft';
  return mesh;
};
FX.godray = FX.lightShaft;
/* 浮塵：克制的、慢慢飄的微粒。count 會乘上畫質的 density；bounds：[寬, 高, 深]（以原點為中心）或半徑
   opts：{ color, size（世界單位）, opacity, speed, seed } */
FX.dust = (count, bounds, o) => {
  o = o || {};
  const n = Math.max(1, Math.round((count || 120) * (o.fixed ? 1 : Q.density))), r = rng(o.seed || 7);
  const P = new Float32Array(n * 3), A = new Float32Array(n), b = Array.isArray(bounds) ? bounds : null, rad = b ? 0 : bounds || 3;
  for (let i = 0; i < n; i++) {
    if (b) P.set([(r() - 0.5) * b[0], (r() - 0.5) * b[1], (r() - 0.5) * b[2]], i * 3);
    else { const u = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - u * u), q = rad * Math.cbrt(r()); P.set([s * Math.cos(a) * q, u * q, s * Math.sin(a) * q], i * 3); }
    A[i] = 0.35 + r() * 0.65;
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aS', new T.BufferAttribute(A, 1));
  const m = new T.ShaderMaterial({
    uniforms: { uTime, uColor: { value: col(o.color || '#dfe9ff') }, uSize: { value: o.size || 0.03 }, uPx: { value: 600 }, uK: { value: o.opacity == null ? 0.5 : o.opacity }, uSpeed: { value: o.speed == null ? 1 : o.speed } },
    vertexShader: `attribute float aS; uniform float uTime; uniform float uSize; uniform float uPx; uniform float uSpeed; varying float vA;
      void main(){ vec3 p = position; float t = uTime * uSpeed * 0.2 + aS * 40.0; p += vec3( sin( t * 0.7 + aS * 9.0 ), sin( t + aS * 5.0 ), cos( t * 0.6 + aS * 7.0 ) ) * 0.12;
        vec4 mv = modelViewMatrix * vec4( p, 1.0 ); vA = 0.4 + 0.6 * ( 0.5 + 0.5 * sin( uTime * uSpeed * 0.9 + aS * 30.0 ) );
        gl_PointSize = max( 1.0, uSize * aS * uPx * projectionMatrix[1][1] / - mv.z ); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uK; varying float vA;
      void main(){ float d = length( gl_PointCoord * 2.0 - 1.0 ); if ( d > 1.0 ) discard; gl_FragColor = vec4( uColor, smoothstep( 1.0, 0.0, d ) * vA * uK );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: T.AdditiveBlending
  });
  const pts = new T.Points(g, m), sz = new T.Vector2();
  pts.onBeforeRender = (renderer) => { renderer.getDrawingBufferSize(sz); m.uniforms.uPx.value = sz.y * 0.5; };
  pts.frustumCulled = false; pts.userData.noPick = true; pts.userData.noReflect = true; pts.name = 'w3d:dust';
  return pts;
};
// 柔光暈（燈泡、霓虹、燭火外圍）：加法混合的 Sprite
FX.halo = (color, size, opacity) => {
  const s = new T.Sprite(new T.SpriteMaterial({ map: softDot(), color: col(color || '#ffd9a0'), transparent: true, opacity: opacity == null ? 0.6 : opacity, depthWrite: false, blending: T.AdditiveBlending }));
  s.scale.setScalar(size || 0.5); s.userData.noPick = true; s.name = 'w3d:halo';
  return s;
};
/* 燭火：蠟燭本體（可關）＋火焰＋光暈＋閃爍的點光。點光的數量受畫質限制（超過的蠟燭只有火焰與光暈）。
   opts：{ height, radius, body:false 不要蠟燭本體, color（火焰色）, wax（蠟色）, intensity, light:false, seed }
   回傳 Group：.setLit(bool, ms) 點燃／熄滅、.lit、.flame、.light */
const candleSet = new Set();
function candleBudget() { let i = 0; const max = Math.max(1, (Q.lights || 3) - 2); candleSet.forEach((c) => { if (c.light) { c.light.visible = c.wantLight && i < max; if (c.wantLight) i++; } }); }
FX.candle = (o) => {
  o = o || {};
  const g = new T.Group(), h = o.height == null ? 0.22 : o.height, rad = o.radius || 0.028, ph = (o.seed == null ? Math.random() : o.seed) * 37.1, base = o.intensity == null ? 3.2 : o.intensity;
  g.name = 'w3d:candle';
  if (o.body !== false) {
    const wax = new T.Mesh(G.lathe([[0, 0], [rad, 0], [rad, h - 0.006], [rad * 0.82, h], [rad * 0.3, h - 0.008], [0, h - 0.01]], 20), M.wax({ color: o.wax }));
    wax.castShadow = true; g.add(wax);
    const wick = new T.Mesh(new T.CylinderGeometry(0.0022, 0.0022, 0.02, 6), new T.MeshStandardMaterial({ color: 0x15100c, roughness: 1 })); wick.position.y = h + 0.004; g.add(wick);
  }
  const fc = col(o.color || '#ffb14a');
  const flame = new T.Mesh(G.lathe([[0, 0], [0.0075, 0.006], [0.0105, 0.018], [0.008, 0.034], [0.0035, 0.052], [0, 0.066]], 14, { smooth: 18 }), new T.ShaderMaterial({
    uniforms: { uTime, uPh: { value: ph }, uColor: { value: fc }, uK: { value: 1 } },
    vertexShader: 'uniform float uTime; uniform float uPh; varying float vH; void main(){ vH = position.y / 0.066; vec3 p = position; float w = vH * vH; p.x += sin( uTime * 9.0 + uPh ) * 0.004 * w + sin( uTime * 23.0 + uPh * 2.0 ) * 0.0015 * w; p.z += cos( uTime * 7.3 + uPh ) * 0.003 * w; p.y *= 1.0 + sin( uTime * 13.0 + uPh ) * 0.06; gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1.0 ); }',
    fragmentShader: `uniform vec3 uColor; uniform float uK; varying float vH;
      void main(){ vec3 core = vec3( 1.0, 0.96, 0.82 ), blue = vec3( 0.25, 0.42, 1.0 );
        vec3 c = mix( blue * 0.9, core, smoothstep( 0.0, 0.22, vH ) ); c = mix( c, uColor, smoothstep( 0.35, 1.0, vH ) );
        float a = smoothstep( 0.0, 0.06, vH ) * ( 1.0 - smoothstep( 0.72, 1.0, vH ) ) ;
        gl_FragColor = vec4( c * 2.6 * uK, a * uK );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: T.AdditiveBlending
  }));
  flame.position.y = h + 0.008; flame.userData.noPick = true; g.add(flame);
  const halo = FX.halo(fc, 0.3, 0.42); halo.position.y = h + 0.04; g.add(halo);
  const c = { light: null, wantLight: o.light !== false };
  if (o.light !== false) { c.light = new T.PointLight(fc.clone().lerp(new T.Color('#ffd9a8'), 0.4), base, o.distance || 6, 2); c.light.position.y = h + 0.05; g.add(c.light); }
  let k = 1, tw = null;
  const tick = (dt, t) => {
    const f = 0.86 + 0.09 * Math.sin(t * 11 + ph) + 0.05 * Math.sin(t * 23.7 + ph * 2.3) + 0.04 * Math.sin(t * 3.1 + ph * 0.7);
    flame.material.uniforms.uK.value = k; flame.visible = k > 0.01;
    halo.material.opacity = 0.42 * k * f; halo.scale.setScalar(0.3 * (0.9 + 0.1 * f)); halo.visible = k > 0.01;
    if (c.light) c.light.intensity = base * k * (W3D.reduced ? 0.95 : f);
  };
  tickers.add(tick); candleSet.add(c); candleBudget();
  g.flame = flame; g.halo = halo; g.light = c.light; g.lit = true;
  g.setLit = (v, ms) => { g.lit = !!v; if (tw) tw.cancel(); const st = { k }; tw = tween(st, { k: v ? 1 : 0 }, ms == null ? 500 : ms, { ease: 'inOut', onUpdate: () => { k = st.k; } }); c.wantLight = !!v && o.light !== false; if (v) candleBudget(); else tw.then(() => candleBudget()); return g; };
  g.userData.onQuality = candleBudget;
  g.userData.dispose = () => { tickers.delete(tick); candleSet.delete(c); if (tw) tw.cancel(); candleBudget(); };
  return g;
};
/* 接觸陰影（給沒開陰影的畫質，或想要更柔的落地感）：一片柔邊的暗色貼圖，平貼在地上。
   size：直徑或 [寬, 深]；opts：{ opacity, color } */
FX.contactShadow = (size, o) => {
  o = o || {};
  const w = Array.isArray(size) ? size[0] : size || 1, d = Array.isArray(size) ? size[1] : size || 1;
  const g = new T.PlaneGeometry(1, 1); g.rotateX(-PI / 2);
  const m = new T.Mesh(g, new T.MeshBasicMaterial({ map: softShadow(), color: col(o.color || '#000000'), transparent: true, opacity: o.opacity == null ? 0.55 : o.opacity, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  m.scale.set(w, 1, d); m.position.y = 0.002; m.renderOrder = 1; m.userData.noPick = true; m.name = 'w3d:contactShadow';
  return m;
};
W3D.fx = FX;

/* ───────────────────────── 聲音（跟著物件位置的 WebAudio） ───────────────────────── */
const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
let actx = null;
W3D.audio = {
  get supported() { return !!AC; },
  // 共用的 AudioContext（第一次呼叫才建立；瀏覽器要求使用者互動後才出得了聲音，可在點擊時呼叫 resume()）
  context() { if (!AC) return null; if (!actx) { try { actx = new AC(); } catch (e) { actx = null; } } return actx; },
  resume() { const c = W3D.audio.context(); if (c && c.state === 'suspended') return c.resume().catch(() => {}); return Promise.resolve(); },
  // 讓「耳朵」跟著攝影機。回傳 { dispose() }；沒有 AudioContext 時什麼都不做
  listener(camera, ctx) {
    const c = ctx || W3D.audio.context(); if (!c || !camera) return { dispose() {} };
    const L = c.listener, p = new T.Vector3(), f = new T.Vector3(), u = new T.Vector3();
    const tick = () => {
      camera.getWorldPosition(p); camera.getWorldDirection(f); u.copy(camera.up).applyQuaternion(camera.quaternion);
      if (L.positionX) { const t = c.currentTime; L.positionX.setValueAtTime(p.x, t); L.positionY.setValueAtTime(p.y, t); L.positionZ.setValueAtTime(p.z, t); L.forwardX.setValueAtTime(f.x, t); L.forwardY.setValueAtTime(f.y, t); L.forwardZ.setValueAtTime(f.z, t); L.upX.setValueAtTime(u.x, t); L.upY.setValueAtTime(u.y, t); L.upZ.setValueAtTime(u.z, t); }
      else if (L.setPosition) { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); }
    };
    tickers.add(tick); tick();
    return { dispose() { tickers.delete(tick); } };
  },
  /* 把聲音掛在物件上：audioNode（任何 AudioNode，例如 GainNode、MediaElementSource）→ PannerNode → 輸出。
     opts：{ refDistance, maxDistance, rolloff, model:'HRTF'|'equalpower', out（接到哪個節點，預設 destination） }；回傳 { panner, dispose() } */
  at(object3D, audioNode, o) {
    o = o || {};
    if (!audioNode || !audioNode.context || !object3D) return { panner: null, dispose() {} };
    const c = audioNode.context; let pan;
    try { pan = c.createPanner(); } catch (e) { return { panner: null, dispose() {} }; }
    pan.panningModel = o.model || 'equalpower'; pan.distanceModel = 'inverse'; pan.refDistance = o.refDistance || 1.5; pan.maxDistance = o.maxDistance || 40; pan.rolloffFactor = o.rolloff == null ? 1 : o.rolloff;
    audioNode.connect(pan); pan.connect(o.out || c.destination);
    const p = new T.Vector3();
    const tick = () => { object3D.getWorldPosition(p); if (pan.positionX) { const t = c.currentTime; pan.positionX.setValueAtTime(p.x, t); pan.positionY.setValueAtTime(p.y, t); pan.positionZ.setValueAtTime(p.z, t); } else pan.setPosition(p.x, p.y, p.z); };
    tickers.add(tick); tick();
    return { panner: pan, dispose() { tickers.delete(tick); try { audioNode.disconnect(pan); pan.disconnect(); } catch (e) { /* 略過 */ } } };
  }
};

/* ───────────────────────── 頭像貼圖與模型載入 ───────────────────────── */
function loadImage(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    try { if (/^https?:/i.test(src) && new URL(src, location.href).origin !== location.origin) img.crossOrigin = 'anonymous'; } catch (e) { /* 略過 */ }
    img.decoding = 'async'; img.onload = () => res(img); img.onerror = () => rej(new Error('圖片載入失敗：' + String(src).slice(0, 80))); img.src = src;
  });
}
function drawMonogram(x, S, name) {
  const h = hashStr(name || '?') % 360, g = x.createLinearGradient(0, 0, S, S);
  g.addColorStop(0, 'hsl(' + h + ',34%,34%)'); g.addColorStop(1, 'hsl(' + ((h + 38) % 360) + ',40%,17%)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  const ch = Array.from(String(name || '?').trim() || '?')[0].toUpperCase();
  x.fillStyle = 'rgba(255,255,255,.93)'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 ' + Math.round(S * 0.5) + 'px ' + FONT;
  x.fillText(ch, S / 2, S / 2 + S * 0.03);
}
/* 頭像貼圖：先給姓名首字的字標，圖載好再換上（cover 裁切成正方形）。站內路徑、相對路徑、data:、blob:、http(s) 都可以；
   載入失敗或跨網域不給讀（會汙染畫布）就維持字標。回傳 CanvasTexture；texture.userData.ready 是 Promise<true|false>（有沒有換成圖片）。 */
assets.avatar = (url, name, o) => {
  const S = (o && o.size) || 256, key = 'avatar:' + (url || '') + '|' + (name || '') + '|' + S;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'); drawMonogram(x, S, name);
  const tex = canvasTexture(c, { repeat: false }); tex.userData.w3dKey = key; tex.userData.monogram = true;
  tex.userData.ready = !url ? Promise.resolve(false) : loadImage(url).then((img) => {
    const t = document.createElement('canvas'); t.width = t.height = S;
    const tx2 = t.getContext('2d'), w = img.naturalWidth || S, h = img.naturalHeight || S, k = Math.max(S / w, S / h);
    tx2.drawImage(img, (S - w * k) / 2, (S - h * k) / 2, w * k, h * k);
    tx2.getImageData(0, 0, 1, 1);             // 跨網域汙染時這裡會丟例外 → 維持字標
    x.clearRect(0, 0, S, S); x.drawImage(t, 0, 0); tex.needsUpdate = true; tex.userData.monogram = false;
    return true;
  }).catch(() => false);
  cache.set(key, tex);
  return tex;
};

/* 精簡的 glTF 2.0／GLB 載入器（靜態模型）：節點階層、網格（位置／法線／切線／UV／頂點色／索引）、PBR 材質與貼圖、
   KHR_materials_emissive_strength／transmission／ior／clearcoat。不支援骨架、動畫、morph、Draco、KTX2。 */
async function loadGLTF(url) {
  const base = new URL(url, location.href), res = await fetch(base);
  if (!res.ok) throw new Error('W3D.assets.model：模型載入失敗（HTTP ' + res.status + '）：' + url);
  const buf = await res.arrayBuffer(), dv = new DataView(buf);
  let json = null, bin = null;
  if (buf.byteLength >= 12 && dv.getUint32(0, true) === 0x46546c67) {
    for (let off = 12; off + 8 <= buf.byteLength;) { const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true), chunk = buf.slice(off + 8, off + 8 + len); if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(chunk)); else if (type === 0x004e4942) bin = chunk; off += 8 + len; }
  } else { try { json = JSON.parse(new TextDecoder().decode(buf)); } catch (e) { json = null; } }
  if (!json || !json.asset) throw new Error('W3D.assets.model：不是有效的 glTF／GLB：' + url);
  const buffers = await Promise.all((json.buffers || []).map((b) => (b.uri ? fetch(new URL(b.uri, base)).then((r) => r.arrayBuffer()) : Promise.resolve(bin))));
  const NUM = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, ARR = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const accessor = (i) => {
    const a = json.accessors[i], n = NUM[a.type] || 1, A = ARR[a.componentType] || Float32Array, out = new A(a.count * n);
    if (a.bufferView != null) {
      const v = json.bufferViews[a.bufferView], src = buffers[v.buffer], start = (v.byteOffset || 0) + (a.byteOffset || 0), stride = v.byteStride || n * A.BYTES_PER_ELEMENT;
      if (stride === n * A.BYTES_PER_ELEMENT) out.set(new A(src.slice(start, start + a.count * stride)));
      else { for (let k = 0; k < a.count; k++) out.set(new A(src.slice(start + k * stride, start + k * stride + n * A.BYTES_PER_ELEMENT)), k * n); }
    }
    return new T.BufferAttribute(out, n, !!a.normalized);
  };
  const images = await Promise.all((json.images || []).map(async (im) => {
    try {
      if (im.bufferView != null) { const v = json.bufferViews[im.bufferView], u = URL.createObjectURL(new Blob([new Uint8Array(buffers[v.buffer], v.byteOffset || 0, v.byteLength)], { type: im.mimeType || 'image/png' })); try { return await loadImage(u); } finally { URL.revokeObjectURL(u); } }
      return await loadImage(/^data:/.test(im.uri) ? im.uri : new URL(im.uri, base).href);
    } catch (e) { return null; }
  }));
  const WRAP = { 33071: T.ClampToEdgeWrapping, 33648: T.MirroredRepeatWrapping, 10497: T.RepeatWrapping }, texes = new Map();
  const tex = (info, srgb) => {
    if (!info || !json.textures || !json.textures[info.index]) return null;
    const key = info.index + (srgb ? 's' : 'l'); if (texes.has(key)) return texes.get(key);
    const td = json.textures[info.index], img = images[td.source]; if (!img) return null;
    const sm = (json.samplers && json.samplers[td.sampler]) || {}, t = new T.Texture(img);
    t.flipY = false; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.wrapS = WRAP[sm.wrapS] || T.RepeatWrapping; t.wrapT = WRAP[sm.wrapT] || T.RepeatWrapping; t.anisotropy = Q.anisotropy || 4; t.needsUpdate = true;
    texes.set(key, t); return t;
  };
  const mats = (json.materials || []).map((md) => {
    const p = md.pbrMetallicRoughness || {}, x = md.extensions || {}, bc = p.baseColorFactor || [1, 1, 1, 1], mr = tex(p.metallicRoughnessTexture, false);
    const v = {
      name: md.name || '', color: new T.Color(bc[0], bc[1], bc[2]), opacity: bc[3], metalness: p.metallicFactor == null ? 1 : p.metallicFactor, roughness: p.roughnessFactor == null ? 1 : p.roughnessFactor,
      map: tex(p.baseColorTexture, true), metalnessMap: mr, roughnessMap: mr, normalMap: tex(md.normalTexture, false), aoMap: tex(md.occlusionTexture, false),
      emissive: new T.Color().fromArray(md.emissiveFactor || [0, 0, 0]), emissiveMap: tex(md.emissiveTexture, true), emissiveIntensity: (x.KHR_materials_emissive_strength && x.KHR_materials_emissive_strength.emissiveStrength) || 1,
      side: md.doubleSided ? T.DoubleSide : T.FrontSide, transparent: md.alphaMode === 'BLEND', alphaTest: md.alphaMode === 'MASK' ? (md.alphaCutoff == null ? 0.5 : md.alphaCutoff) : 0
    };
    const tr = x.KHR_materials_transmission, cc = x.KHR_materials_clearcoat, io = x.KHR_materials_ior;
    if (!tr && !cc && !io) return new T.MeshStandardMaterial(v);
    if (tr && Q.transmission) v.transmission = tr.transmissionFactor || 0; else if (tr) { v.transparent = true; v.opacity = 0.4; }
    if (cc) { v.clearcoat = cc.clearcoatFactor || 0; v.clearcoatRoughness = cc.clearcoatRoughnessFactor || 0; }
    if (io) v.ior = io.ior || 1.5;
    return new T.MeshPhysicalMaterial(v);
  });
  const fallback = new T.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.6 });
  const ATTR = { POSITION: 'position', NORMAL: 'normal', TANGENT: 'tangent', TEXCOORD_0: 'uv', TEXCOORD_1: 'uv1', COLOR_0: 'color' };
  const meshes = (json.meshes || []).map((md) => {
    const parts = (md.primitives || []).filter((pr) => pr.mode == null || pr.mode === 4).map((pr) => {
      const g = new T.BufferGeometry();
      for (const k in pr.attributes) if (ATTR[k]) g.setAttribute(ATTR[k], accessor(pr.attributes[k]));
      if (pr.indices != null) g.setIndex(accessor(pr.indices));
      if (!g.attributes.normal) g.computeVertexNormals();
      const mat = pr.material != null ? mats[pr.material] : fallback;
      if (g.attributes.color && !mat.vertexColors) { mat.vertexColors = true; mat.needsUpdate = true; }
      const m = new T.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
    });
    if (parts.length === 1) { parts[0].name = md.name || ''; return parts[0]; }
    const grp = new T.Group(); grp.name = md.name || ''; parts.forEach((p) => grp.add(p)); return grp;
  });
  const nodes = (json.nodes || []).map((nd) => {
    const n = nd.mesh != null && meshes[nd.mesh] ? meshes[nd.mesh].clone() : new T.Object3D();
    n.name = nd.name || n.name || '';
    if (nd.matrix) { n.matrix.fromArray(nd.matrix); n.matrix.decompose(n.position, n.quaternion, n.scale); }
    else { if (nd.translation) n.position.fromArray(nd.translation); if (nd.rotation) n.quaternion.fromArray(nd.rotation); if (nd.scale) n.scale.fromArray(nd.scale); }
    if (nd.extras) n.userData.extras = nd.extras;
    return n;
  });
  (json.nodes || []).forEach((nd, i) => (nd.children || []).forEach((c) => nodes[c] && nodes[i].add(nodes[c])));
  const root = new T.Group(); root.name = (json.scenes && json.scenes[json.scene || 0] && json.scenes[json.scene || 0].name) || 'gltf';
  const sc = json.scenes && json.scenes[json.scene || 0];
  (sc ? sc.nodes : nodes.map((_, i) => i)).forEach((i) => nodes[i] && root.add(nodes[i]));
  root.userData.gltf = { asset: json.asset || {}, materials: mats.length, meshes: meshes.length };
  return root;
}
/* 載入 GLB／glTF 模型：回傳 Promise<Object3D>（每次給一份複製體，幾何與材質共用；同一個網址只下載一次）。
   opts.materials 有給的話順便做 applyMaterials(root, opts.materials, opts)。 */
assets.model = (url, o) => {
  if (!models.has(url)) models.set(url, loadGLTF(url).catch((e) => { models.delete(url); throw e; }));
  return models.get(url).then((root) => { const c = root.clone(true); if (o && o.materials) assets.applyMaterials(c, o.materials, o); return c; });
};
/* 依「材質名稱」把模型的預覽材質換成引擎材質（Blender 管線的命名規則：名稱＝W3D.mat 的鍵，或 鍵_變體，例如 walnut、velvet_red、blackStone_trim）。
   table：{ 材質名稱或鍵: 參數物件 | material | (原材質, mesh) => material }。沒列到的用該鍵的預設參數；
   鍵不是 W3D.mat 有的（例如整張圖的 canvas_sign）又沒列在 table 裡的，保留原本的材質並記在 unknown。
   同名的材質共用一個實例；要讓好幾個模型共用，傳同一個 opts.cache（Map）。透明／穿透的零件自動關掉 castShadow。
   回傳 { root, materials: Map<名稱, material>, unknown: [名稱…] }；root.userData.unknownMaterials 也有同一份名單。 */
assets.applyMaterials = (root, table, o) => {
  table = table || {}; o = o || {};
  const made = o.cache || new Map(), unknown = [];
  const pick = (old, mesh) => {
    const name = old && old.name; if (!name || (old.userData && old.userData.w3d)) return old;
    if (made.has(name)) { const c = made.get(name), w = c && c.userData && c.userData.w3d; if (!(w && w.tier && w.tier !== Q.tier)) return c; }   // 快取裡的是切換畫質前做的 → 重做
    const key = name.split('_')[0], e = table[name] !== undefined ? table[name] : table[key];
    let m = old;
    if (typeof e === 'function') m = e(old, mesh) || old;
    else if (e && e.isMaterial) m = e;
    else if (typeof M[key] === 'function') m = M[key](e || {});
    else if (unknown.indexOf(name) < 0) unknown.push(name);
    made.set(name, m); return m;
  };
  root.traverse((ob) => {
    if (!ob.isMesh || !ob.material) return;
    ob.material = Array.isArray(ob.material) ? ob.material.map((m) => pick(m, ob)) : pick(ob.material, ob);
    eachMaterial(ob, (m) => { if (m.transmission > 0 || m.transparent) ob.castShadow = false; });
  });
  root.userData.unknownMaterials = unknown;
  return { root, materials: made, unknown };
};

/* ───────────────────────── 人物（低成本 3D） ───────────────────────── */
const FIG_STATES = ['idle', 'listen', 'speak', 'think', 'nod', 'away'];
function figure(o) {
  o = o || {};
  const kind = o.kind === 'standee' ? 'standee' : 'bust', name = o.name || '', accent = col(o.color || '#8fb6ff');
  const g = new T.Group(); g.name = 'w3d:figure:' + (name || kind);
  const ph = (hashStr(name || kind) % 1000) / 1000 * TAU, side = hashStr(name + '~') & 1 ? 1 : -1, tints = [];
  const keep = (m) => { m.userData.w3dKeep = true; tints.push({ m, base: m.color.clone() }); return m; };
  const avatarMat = new T.MeshStandardMaterial({ map: assets.avatar(o.avatar, name), roughness: 0.5, metalness: 0, emissive: new T.Color(0xffffff), emissiveIntensity: 0.34 });
  avatarMat.emissiveMap = avatarMat.map;
  const glowMat = new T.MeshStandardMaterial({ color: accent.clone().multiplyScalar(0.3), emissive: accent.clone(), emissiveIntensity: 0, roughness: 0.35, metalness: 0.5 });
  const shadow = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
  let head, body, torso = null, panel = null, headY = 0.6, maxYaw = 1.05, eyeY = 0.83;
  if (kind === 'bust') {
    const finish = o.finish || 'plaster';
    const bc = finish === 'plaster' ? new T.Color('#e9e5dd').lerp(accent, 0.2) : accent.clone();
    const bm = keep(finish === 'bronze' ? M.brass({ color: '#8f6c3d', polish: 0.35 }) : finish === 'resin' ? M.ceramic({ color: bc }) : finish === 'obsidian' ? M.lacquer({}) : M.plaster({ color: bc }));
    const plinth = shadow(new T.Mesh(G.lathe([[0, 0], [0.15, 0], [0.156, 0.008], [0.156, 0.03], [0.132, 0.044], [0.118, 0.07], [0.116, 0.1], [0, 0.1]], 36), keep(M.lacquer({ color: '#131318' })))); g.add(plinth);
    body = new T.Group(); body.position.y = 0.092; g.add(body);
    // 身體＝車削的肩胸＋脖子，合成一個 geometry；頭＝收了下巴的橢球＋一道鼻樑，也合成一個（每個人物的 draw call 才壓得低）
    const tg0 = G.lathe([[0.1, 0], [0.108, 0.012], [0.122, 0.05], [0.146, 0.11], [0.178, 0.18], [0.208, 0.25], [0.23, 0.31], [0.24, 0.355], [0.236, 0.392], [0.214, 0.428], [0.172, 0.458], [0.132, 0.48], [0.106, 0.5], [0.09, 0.522], [0.07, 0.536], [0.05, 0.545], [0.03, 0.548]], 40);
    const ng = new T.CylinderGeometry(0.052, 0.064, 0.12, 24, 1, true); ng.scale(1.1 / 1.26, 1, 0.94 / 0.74); ng.translate(0, 0.565, 0);
    const tgeo = T.mergeGeometries([tg0, ng]); tg0.dispose(); ng.dispose();
    if (finish === 'bronze') G.tangents(tgeo);               // 青銅是各向異性的拉絲金屬，沒有切線會看到一格一格的面
    torso = shadow(new T.Mesh(tgeo, bm));
    torso.scale.set(1.26, 1, 0.74); body.add(torso);
    head = new T.Group(); head.position.y = headY; body.add(head);
    const sg = new T.SphereGeometry(0.15, 32, 22), sp = sg.attributes.position;
    for (let i = 0; i < sp.count; i++) {                       // 下半收窄成下巴、後腦略飽滿
      const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i), t = clamp(-y / 0.15, 0, 1), k = t * t;
      sp.setXYZ(i, x * (0.86 - 0.2 * k), y * 1.08, z * (0.94 - 0.1 * k) + 0.012 * k + (z < 0 ? z * 0.06 : 0));
    }
    sg.computeVertexNormals(); sg.translate(0, 0.142, 0.01);
    const nz2 = new T.SphereGeometry(0.03, 14, 10); nz2.scale(0.46, 1.5, 1); nz2.translate(0, 0.128, 0.1265);
    const hgeo = T.mergeGeometries([sg, nz2]); sg.dispose(); nz2.dispose();
    if (finish === 'bronze') G.tangents(hgeo);
    const skull = shadow(new T.Mesh(hgeo, bm)); head.add(skull);
    // 胸前的頭像徽章（有厚度、金屬邊）
    const badge = new T.Group(); badge.position.set(0, 0.318, 0.166); badge.rotation.x = 0.14; body.add(badge);
    const rim = shadow(new T.Mesh(G.lathe([[0, -0.018], [0.08, -0.018], [0.083, -0.012], [0.083, 0.008], [0.0812, 0.0135], [0.0772, 0.0165], [0.0738, 0.015], [0.0726, 0.0128], [0, 0.0128]], 56), keep(new T.MeshStandardMaterial({ color: accent.clone().lerp(new T.Color('#f3e2b8'), 0.45), metalness: 1, roughness: 0.28 })))); rim.rotation.x = PI / 2; badge.add(rim);
    const face = new T.Mesh(new T.CircleGeometry(0.0726, 56), avatarMat); face.position.z = 0.0134; badge.add(face);
    g.badge = badge;
    const ring = new T.Mesh(new T.TorusGeometry(0.2, 0.005, 6, 56), glowMat); ring.rotation.x = PI / 2; ring.position.y = 0.006; g.add(ring);
    if (o.label) { const tag = G.text(name, { size: 0.036, color: '#f1ead8', weight: 500 }); tag.position.set(0, 0.019, 0.1575); g.add(tag); }
  } else {
    const W = o.width || 0.36, H = o.height || 0.5, TH = 0.03;
    maxYaw = 0.6; headY = 0.03 + H * 0.55; eyeY = 0.03 + H * 0.58;
    const base = shadow(new T.Mesh(G.roundedBox(W * 0.86, 0.03, 0.13, 0.012, 3), keep(M.lacquer({ color: '#131318' })))); base.position.y = 0.015; g.add(base);
    body = new T.Group(); body.position.y = 0.03; g.add(body); head = body;
    const mkAcrylic = () => { const m = M.acrylic({ tint: accent.clone().lerp(new T.Color('#ffffff'), 0.78) }); m.userData.w3dKeep = true; return m; };
    panel = shadow(new T.Mesh(G.bevel(G.shape.roundRect(W, H, 0.045), TH, 0.006, { curve: 10 }), mkAcrylic())); panel.position.y = H / 2 + 0.002; body.add(panel);
    panel.userData.onQuality = () => { const old = panel.material; panel.material = mkAcrylic(); old.dispose(); };
    const pw = Math.min(W, H) * 0.76, pg = new T.ShapeGeometry(G.shape.roundRect(pw, pw, pw * 0.1), 8), uv = pg.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / pw + 0.5, uv.getY(i) / pw + 0.5);
    const pg2 = T.mergeGeometries([pg, pg.clone().rotateY(PI)]); pg.dispose();
    const print = new T.Mesh(pg2, avatarMat); print.position.set(0, H * 0.58, 0); body.add(print);
    const fr = G.shape.roundRect(W - 0.004, H - 0.004, 0.043); fr.holes.push(new T.Path(G.shape.roundRect(W - 0.016, H - 0.016, 0.037).getPoints(10).reverse()));
    const frame = new T.Mesh(G.bevel(fr, TH * 0.42, 0, { curve: 10 }), glowMat); frame.position.y = H / 2 + 0.002; body.add(frame);
    glowMat.emissiveIntensity = 0.35; g.userData.glowBase = 0.35;
    if (name && o.label !== false) { const tag = G.text(name, { size: H * 0.085, color: '#ffffff', weight: 600, cutout: true, both: true }); tag.position.set(0, H * 0.17, 0); body.add(tag); g.label = tag; }
  }
  g.head = head; g.body = body; g.kind = kind; g.accent = accent; g.eyeHeight = eyeY;

  // ── 狀態機：每個狀態只負責給「目標姿態」，實際姿態平滑追上去 ──
  const st = { yaw: 0, pitch: 0, roll: 0, lean: 0, glow: 0, dim: 0 }, tg = { yaw: 0, pitch: 0, roll: 0, lean: 0, glow: 0, dim: 0 };
  const lk = { yaw: 0, pitch: 0, has: false }, tmp = new T.Vector3();
  let look = null, t = 0, lastDim = -1;
  const sway = (a) => (W3D.reduced ? 0 : a);
  const machine = fsm({
    initial: 'idle',
    states: {
      idle: { update(c, dt, s) { tg.yaw = (lk.has ? lk.yaw * 0.6 : 0) + sway(Math.sin(s * 0.31 + ph) * 0.07 + Math.sin(s * 0.13 + ph * 2) * 0.05); tg.pitch = (lk.has ? lk.pitch * 0.5 : 0) + sway(Math.sin(s * 0.23 + ph) * 0.02); tg.roll = 0; tg.lean = 0; tg.glow = 0; tg.dim = 0; } },
      listen: { update(c, dt, s) { const nodK = Math.max(0, Math.sin(s * 1.7 + ph)) ** 12; tg.yaw = lk.has ? lk.yaw : sway(Math.sin(s * 0.2 + ph) * 0.05); tg.pitch = (lk.has ? lk.pitch : 0) + 0.025 + sway(nodK * 0.06); tg.roll = 0.05 * side; tg.lean = 0.025; tg.glow = 0; tg.dim = 0; } },
      speak: { update(c, dt, s) { tg.yaw = (lk.has ? lk.yaw * 0.7 : 0) + sway(Math.sin(s * 0.9 + ph) * 0.13); tg.pitch = (lk.has ? lk.pitch * 0.6 : 0) - 0.02 + sway((Math.sin(s * 7.3 + ph) * 0.5 + Math.sin(s * 4.1 + 1) * 0.5) * 0.024); tg.roll = sway(Math.sin(s * 1.3 + ph) * 0.02); tg.lean = 0.07; tg.glow = 0.8 + sway(0.2 * Math.sin(s * 3.2)); tg.dim = 0; } },
      think: { update(c, dt, s) { tg.yaw = 0.3 * side + sway(Math.sin(s * 0.17 + ph) * 0.04); tg.pitch = -0.14; tg.roll = 0.085 * side; tg.lean = -0.012; tg.glow = 0.12; tg.dim = 0; } },
      nod: { update(c, dt, s) { const d = 0.95, e = clamp(s / d, 0, 1); tg.yaw = lk.has ? lk.yaw : 0; tg.pitch = 0.13 * Math.max(0, Math.sin(e * TAU * 2)) * (1 - e * 0.5); tg.roll = 0; tg.lean = 0.02; tg.glow = 0; tg.dim = 0; if (s >= d) c.fsm.go(c.back && c.back !== 'nod' ? c.back : 'idle'); } },
      away: { update() { tg.yaw = 0; tg.pitch = 0.2; tg.roll = 0; tg.lean = 0.01; tg.glow = 0; tg.dim = 1; } }
    }
  });
  Object.defineProperty(g, 'state', { get: () => machine.state });
  g.fsm = machine;
  // 切換狀態：'idle' 待機｜'listen' 聆聽｜'speak' 發言｜'think' 思考｜'nod' 點頭（點完回到原本的狀態）｜'away' 離席／淘汰
  g.setState = (s) => { if (FIG_STATES.indexOf(s) < 0) { warn('人物沒有這個狀態：' + s); return g; } if (s === 'nod') machine.ctx.back = machine.state; machine.go(s, { force: s === 'nod' }); return g; };
  // 只轉頭看向世界座標（有角度上限、平滑）；lookAt(null) 取消。要整個人轉向用 face(pos)
  g.lookAt = (x, y, z) => { if (x == null) { look = null; return g; } look = (look || new T.Vector3()); if (typeof x === 'number') look.set(x, y || 0, z || 0); else v3(x, look); return g; };
  g.face = (p) => { const w = v3(p, new T.Vector3()), s = g.getWorldPosition(new T.Vector3()); g.rotation.y = Math.atan2(w.x - s.x, w.z - s.z); return g; };
  g.setAvatar = (url, nm) => { const tx2 = assets.avatar(url, nm == null ? name : nm); avatarMat.map = tx2; avatarMat.emissiveMap = tx2; avatarMat.needsUpdate = true; return tx2.userData.ready; };
  g.setColor = (c) => { accent.set(c); glowMat.emissive.copy(accent); glowMat.color.copy(accent).multiplyScalar(0.3); return g; };
  g.update = (dt) => {
    t += dt;
    if (look) { tmp.copy(look); g.worldToLocal(tmp); tmp.y -= eyeY; lk.yaw = clamp(Math.atan2(tmp.x, tmp.z), -maxYaw, maxYaw); lk.pitch = clamp(-Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z)), -0.4, 0.45); lk.has = true; } else lk.has = false;
    machine.update(dt);
    const k = 1 - Math.exp(-(W3D.reduced ? 40 : 5.5) * dt);
    for (const key in st) st[key] += (tg[key] - st[key]) * k;
    const br = W3D.reduced ? 0 : Math.sin(t * 1.25 + ph);
    if (kind === 'bust') {
      head.rotation.set(st.pitch, st.yaw, st.roll, 'YXZ'); head.position.y = headY + br * 0.0022;
      body.rotation.x = st.lean; torso.scale.set(1.26 * (1 + br * 0.004), 1 + br * 0.005, 0.74 * (1 + br * 0.014));
    } else {
      body.rotation.set(st.lean * 0.8 + st.pitch * 0.4, st.yaw * 0.75, st.roll * 0.6, 'YXZ');
      body.position.y = 0.03 + (W3D.reduced ? 0 : st.glow * 0.004 * (1 + Math.sin(t * 6.2 + ph)));
    }
    glowMat.emissiveIntensity = (g.userData.glowBase || 0) * (1 - st.dim) + st.glow * 1.5;
    if (Math.abs(st.dim - lastDim) > 0.002) {
      lastDim = st.dim; const d = 1 - st.dim * 0.62;
      for (let i = 0; i < tints.length; i++) tints[i].m.color.copy(tints[i].base).multiplyScalar(d);
      avatarMat.color.setScalar(1 - st.dim * 0.7); avatarMat.emissiveIntensity = 0.34 * (1 - st.dim);
    }
  };
  g.userData.dispose = () => autos.delete(g);
  autos.add(g);
  g.update(0);
  return g;
}
figure.states = FIG_STATES;
W3D.figure = figure;

/* ───────────────────────── 物理（Rapier，延遲載入） ───────────────────────── */
let rapierP = null;
function loadRapier() {
  if (!rapierP) rapierP = import(new URL('../vendor/rapier/rapier3d-compat.0.21.0.js', import.meta.url).href).then(async (m) => { const R = m.default || m; await R.init(); return R; }).catch((e) => { rapierP = null; throw e; });
  return rapierP;
}
const quatOf = (o) => {
  if (o.quat) return o.quat.isQuaternion ? o.quat : new T.Quaternion(o.quat[0], o.quat[1], o.quat[2], o.quat[3]);
  if (o.rot) return new T.Quaternion().setFromEuler(new T.Euler(o.rot[0] || 0, o.rot[1] || 0, o.rot[2] || 0));
  if (o.mesh && !o.pos) return o.mesh.quaternion;
  return new T.Quaternion();
};
async function physics(o) {
  o = o || {};
  const R = await loadRapier();
  const gv = o.gravity == null ? [0, -9.81, 0] : typeof o.gravity === 'number' ? [0, o.gravity, 0] : o.gravity;
  const world = new R.World({ x: gv[0], y: gv[1], z: gv[2] }), h = o.step || 1 / 60;
  world.timestep = h;
  const items = new Set(), byCol = new Map(), cbs = new Set(), eq = new R.EventQueue(true);
  let acc = 0, simT = 0, dead = false;
  function add(desc, p, defType) {
    p = p || {};
    const type = p.type || defType, pos = p.pos ? v3(p.pos) : p.mesh ? p.mesh.position.clone() : new T.Vector3(), q = quatOf(p);
    const bd = type === 'fixed' ? R.RigidBodyDesc.fixed() : type === 'kinematic' ? R.RigidBodyDesc.kinematicPositionBased() : R.RigidBodyDesc.dynamic();
    bd.setTranslation(pos.x, pos.y, pos.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    if (type === 'dynamic') { bd.setCanSleep(true); if (p.ccd) bd.setCcdEnabled(true); if (p.linearDamping != null) bd.setLinearDamping(p.linearDamping); if (p.angularDamping != null) bd.setAngularDamping(p.angularDamping); }
    const body = world.createRigidBody(bd);
    desc.setFriction(p.friction == null ? 0.6 : p.friction).setRestitution(p.restitution == null ? 0.25 : p.restitution).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS);
    if (p.density != null) desc.setDensity(p.density);
    if (p.mass != null) desc.setMass(p.mass);
    if (p.sensor) desc.setSensor(true);
    const collider = world.createCollider(desc, body);
    const it = { body, collider, mesh: p.mesh || null, type, tag: p.tag || null, pv: { x: 0, y: 0, z: 0 }, remove() { P.remove(it); } };
    items.add(it); byCol.set(collider.handle, it);
    if (it.mesh) syncOne(it);
    return it;
  }
  function syncOne(it) { const p = it.body.translation(), q = it.body.rotation(); it.mesh.position.set(p.x, p.y, p.z); it.mesh.quaternion.set(q.x, q.y, q.z, q.w); }
  const size3 = (s) => (Array.isArray(s) ? s : [s || 1, s || 1, s || 1]);
  function stepOnce(sink) {
    items.forEach((it) => { if (it.type === 'dynamic') { const v = it.body.linvel(); it.pv.x = v.x; it.pv.y = v.y; it.pv.z = v.z; } });
    world.step(eq); simT += h;
    eq.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      const a = byCol.get(h1), b = byCol.get(h2); if (!a || !b) return;
      let dv = 0;
      [a, b].forEach((it) => { if (it.type === 'dynamic') { const v = it.body.linvel(); dv = Math.max(dv, Math.hypot(v.x - it.pv.x, v.y - it.pv.y, v.z - it.pv.z)); } });
      const ev = { a, b, speed: dv, strength: clamp(dv / 5, 0, 1), time: simT };
      if (sink) sink.push(ev); else cbs.forEach((cb) => cb(ev));
    });
  }
  const P = {
    RAPIER: R, world, dt: h, items,
    get time() { return simT; },
    /* 共同參數：{ pos:[x,y,z], rot:[x,y,z]（尤拉角）或 quat, type:'dynamic'|'fixed'|'kinematic', mesh（自動同步姿態）, friction, restitution, density, mass, ccd, sensor, tag }
       都回傳 { body, collider, mesh, type, tag, remove() } */
    addBox(p) { const s = size3(p.size); return add(R.ColliderDesc.cuboid(s[0] / 2, s[1] / 2, s[2] / 2), p, 'dynamic'); },
    addRoundBox(p) { const s = size3(p.size), r = Math.min(p.radius == null ? Math.min(s[0], s[1], s[2]) * 0.1 : p.radius, s[0] / 2 - 1e-4, s[1] / 2 - 1e-4, s[2] / 2 - 1e-4); return add(R.ColliderDesc.roundCuboid(s[0] / 2 - r, s[1] / 2 - r, s[2] / 2 - r, r), p, 'dynamic'); },
    addBall(p) { return add(R.ColliderDesc.ball(p.radius || 0.5), p, 'dynamic'); },
    addCylinder(p) { return add(R.ColliderDesc.cylinder((p.height || 1) / 2, p.radius || 0.5), p, 'dynamic'); },
    // 任意形狀的靜態碰撞面：{ geometry } 或 { mesh }（會把 mesh 的世界矩陣烘進頂點）
    addTrimesh(p) {
      const m = p.mesh, geo = p.geometry || (m && m.geometry), src = geo.attributes.position, verts = new Float32Array(src.count * 3), v = new T.Vector3();
      if (m) m.updateWorldMatrix(true, false);
      for (let i = 0; i < src.count; i++) { v.fromBufferAttribute(src, i); if (m) v.applyMatrix4(m.matrixWorld); verts[i * 3] = v.x; verts[i * 3 + 1] = v.y; verts[i * 3 + 2] = v.z; }
      const idx = geo.index ? Uint32Array.from(geo.index.array) : Uint32Array.from({ length: src.count }, (_, i) => i);
      return add(R.ColliderDesc.trimesh(verts, idx), Object.assign({}, p, { mesh: null, pos: m ? [0, 0, 0] : p.pos, quat: m ? new T.Quaternion() : p.quat }), 'fixed');
    },
    // 地面：頂面在 y（預設 0）
    addGround(p) { p = p || {}; const s = p.size || 60, th = p.thickness || 1; return add(R.ColliderDesc.cuboid(s / 2, th / 2, s / 2), Object.assign({ friction: 0.7 }, p, { pos: [(p.center && p.center[0]) || 0, (p.y || 0) - th / 2, (p.center && p.center[1]) || 0] }), 'fixed'); },
    // 四面看不見的圍欄：{ width, depth, height, y, thickness, center:[x,z], roof:true 加蓋 }；回傳陣列
    addWalls(p) {
      p = p || {};
      const w = p.width || 2, d = p.depth || w, hh = p.height || 1.5, th = p.thickness || 0.3, y = (p.y || 0) + hh / 2, cx = (p.center && p.center[0]) || 0, cz = (p.center && p.center[1]) || 0, out = [];
      const mk = (sx, sy, sz, x, yy, z) => out.push(add(R.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2), Object.assign({ friction: 0.4, restitution: 0.3 }, p, { pos: [x, yy, z], mesh: null }), 'fixed'));
      mk(th, hh, d + th * 2, cx - w / 2 - th / 2, y, cz); mk(th, hh, d + th * 2, cx + w / 2 + th / 2, y, cz);
      mk(w + th * 2, hh, th, cx, y, cz - d / 2 - th / 2); mk(w + th * 2, hh, th, cx, y, cz + d / 2 + th / 2);
      if (p.roof) mk(w + th * 2, th, d + th * 2, cx, (p.y || 0) + hh + th / 2, cz);
      return out;
    },
    remove(it) { if (!it || !items.has(it)) return; items.delete(it); byCol.delete(it.collider.handle); world.removeRigidBody(it.body); },
    // 推進模擬（固定步長累加）並把姿態同步到 mesh；回傳這次走了幾步
    step(dt) {
      if (dead) return 0;
      acc += Math.min(dt == null ? h : dt, 0.1); let n = 0;
      while (acc >= h && n < 6) { stepOnce(null); acc -= h; n++; }
      if (n) P.sync();
      return n;
    },
    sync() { items.forEach((it) => { if (it.mesh && it.type !== 'fixed') syncOne(it); }); },
    // 碰撞開始時回呼 cb({ a, b, speed（撞擊造成的速度變化）, strength 0…1, time })；回傳取消函式
    onContact(cb) { cbs.add(cb); return () => cbs.delete(cb); },
    /* 預先模擬並錄下每一步的姿態：fn(physics) 裡放入物體（回傳要錄的物件陣列；不回傳就錄全部動態物體），跑到全部靜止或 maxSeconds。
       回傳 { dt, steps, duration, settled, items, pos[], quat[], contacts[], sample(i, t, outPos, outQuat), play({ meshes, fix, speed, onContact, onDone }) } */
    record(fn, ro) {
      ro = ro || {};
      const ret = fn ? fn(P) : null, list = Array.isArray(ret) ? ret : [...items].filter((it) => it.type === 'dynamic');
      const N = Math.ceil((ro.maxSeconds || 6) / h), need = ro.settleSteps || 18;
      const pos = list.map(() => new Float32Array((N + 1) * 3)), quat = list.map(() => new Float32Array((N + 1) * 4)), contacts = [], t0 = simT;
      const write = (k) => list.forEach((it, i) => { const p = it.body.translation(), q = it.body.rotation(); pos[i][k * 3] = p.x; pos[i][k * 3 + 1] = p.y; pos[i][k * 3 + 2] = p.z; quat[i][k * 4] = q.x; quat[i][k * 4 + 1] = q.y; quat[i][k * 4 + 2] = q.z; quat[i][k * 4 + 3] = q.w; });
      let steps = 0, still = 0; write(0);
      while (steps < N) {
        stepOnce(contacts); steps++; write(steps);
        let rest = true;
        for (let i = 0; i < list.length; i++) { const b = list[i].body; if (b.isSleeping()) continue; const v = b.linvel(), w = b.angvel(); if (v.x * v.x + v.y * v.y + v.z * v.z > 4e-4 || w.x * w.x + w.y * w.y + w.z * w.z > 2.5e-3) { rest = false; break; } }
        still = rest ? still + 1 : 0; if (still >= need) break;
      }
      contacts.forEach((c) => { c.time -= t0; });
      const qa = new T.Quaternion(), qb = new T.Quaternion();
      const rec = {
        dt: h, steps, duration: steps * h, settled: still >= need, items: list, pos, quat, contacts,
        sample(i, t, outP, outQ) {
          const f = clamp(t / h, 0, steps), k = Math.min(steps - 1 < 0 ? 0 : steps - 1, Math.floor(f)), u = steps ? f - k : 0, p = pos[i], q = quat[i];
          if (outP) outP.set(lerp(p[k * 3], p[k * 3 + 3] === undefined ? p[k * 3] : p[k * 3 + 3], u), lerp(p[k * 3 + 1], p[k * 3 + 4] === undefined ? p[k * 3 + 1] : p[k * 3 + 4], u), lerp(p[k * 3 + 2], p[k * 3 + 5] === undefined ? p[k * 3 + 2] : p[k * 3 + 5], u));
          if (outQ) { qa.set(q[k * 4], q[k * 4 + 1], q[k * 4 + 2], q[k * 4 + 3]); if (steps) qb.set(q[k * 4 + 4], q[k * 4 + 5], q[k * 4 + 6], q[k * 4 + 7]); else qb.copy(qa); outQ.copy(qa).slerp(qb, u); }
        },
        // 照錄好的軌跡播放（由動畫時鐘驅動）。fix[i]＝每個物體外觀上多乘的旋轉（骰子指定點數用）。回傳可 cancel()／finish()／await 的控制代碼
        play(po) {
          po = po || {};
          const meshes = po.meshes || list.map((it) => it.mesh), speed = po.speed || 1, fq = new T.Quaternion();
          let t = 0, ci = 0, state = 0, resolve;
          const promise = new Promise((r) => { resolve = r; });
          const pose = (tt) => meshes.forEach((m, i) => { if (!m) return; rec.sample(i, tt, m.position, fq); if (po.fix && po.fix[i]) fq.multiply(po.fix[i]); m.quaternion.copy(fq); });
          const end = (ok) => { if (state) return; state = 1; tickers.delete(tick); if (ok) { pose(rec.duration); if (po.onDone) po.onDone(rec); } resolve(ok); };
          const tick = (dt) => {
            t += dt * speed;
            while (ci < contacts.length && contacts[ci].time <= t) { if (po.onContact) po.onContact(contacts[ci]); ci++; }
            if (t >= rec.duration) end(true); else pose(t);
          };
          pose(0); tickers.add(tick); animLoop();
          const hd = { promise, get time() { return t; }, cancel() { end(false); return hd; }, finish() { end(true); return hd; }, then(a, b) { return promise.then(a, b); } };
          return hd;
        }
      };
      return rec;
    },
    dispose() { if (dead) return; dead = true; cbs.clear(); items.clear(); byCol.clear(); try { eq.free(); world.free(); } catch (e) { /* 略過 */ } }
  };
  return P;
}
W3D.physics = physics;

/* ───────────────────────── 骰子 ───────────────────────── */
const DN = { 1: [0, 1, 0], 2: [0, 0, 1], 3: [1, 0, 0], 4: [-1, 0, 0], 5: [0, 0, -1], 6: [0, -1, 0] };   // 各點數的面朝向（對面相加為 7，1-2-3 逆時針）
const DFACE = { 1: [[1, 0, 0], [0, 0, -1]], 6: [[1, 0, 0], [0, 0, 1]], 2: [[1, 0, 0], [0, 1, 0]], 5: [[-1, 0, 0], [0, 1, 0]], 3: [[0, 0, -1], [0, 1, 0]], 4: [[0, 0, 1], [0, 1, 0]] };
const DPIPS = { 1: [[0, 0]], 2: [[-1, 1], [1, -1]], 3: [[-1, 1], [0, 0], [1, -1]], 4: [[-1, 1], [1, 1], [-1, -1], [1, -1]], 5: [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]], 6: [[-1, 1], [-1, 0], [-1, -1], [1, 1], [1, 0], [1, -1]] };
const diceGeos = new Map();
function diceGeometry(s, r, pr, pd, accent) {
  const key = [s, r, pr, pd, accent ? 1 : 0].join(','); if (diceGeos.has(key)) return diceGeos.get(key);
  const hf = s / 2 - r, half = s / 2, SEG = 8, M2 = SEG * 2, RINGS = 3;
  // 1) 圓角方塊，挖掉六個面正中央的平面（改放有洞的面板）
  const box = G.roundedBox(s, s, s, r, 3), bp = box.attributes.position.array, bn = box.attributes.normal.array, bu = box.attributes.uv.array, kp = [], kn = [], ku = [];
  for (let i = 0, j = 0; i < bp.length; i += 9, j += 6) {
    let flat = true;
    for (let k = 0; k < 3; k++) { const a = i + k * 3; if (Math.max(Math.abs(bn[a]), Math.abs(bn[a + 1]), Math.abs(bn[a + 2])) < 0.99999) flat = false; }
    if (!flat) { for (let k = 0; k < 9; k++) { kp.push(bp[i + k]); kn.push(bn[i + k]); } for (let k = 0; k < 6; k++) ku.push(bu[j + k]); }
  }
  box.dispose();
  const mkGeo = (p, n, u) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); return g; };
  const bodyParts = [mkGeo(kp, kn, ku)], pipParts = [], accParts = [];
  const Rs = (pr * pr + pd * pd) / (2 * pd), zc = Rs - pd, amax = Math.asin(pr / Rs), spread = Math.min(hf - pr * 1.3, s * 0.27);
  // 2) 凹陷的點：球面的一小塊往面裡凹
  function dimple(cx, cy) {
    const p = [], n = [], u = [];
    const vert = (j, i) => { const a = j / RINGS * amax, rr = Rs * Math.sin(a), z = zc - Rs * Math.cos(a), th = i / M2 * TAU, x = rr * Math.cos(th), y = rr * Math.sin(th); p.push(cx + x, cy + y, z); n.push(-x / Rs, -y / Rs, (zc - z) / Rs); u.push(0.5 + x / pr * 0.5, 0.5 + y / pr * 0.5); };
    for (let j = 0; j < RINGS; j++) for (let i = 0; i < M2; i++) { vert(j, i); vert(j + 1, i); vert(j + 1, i + 1); if (j > 0) { vert(j, i); vert(j + 1, i + 1); vert(j, i + 1); } }
    return mkGeo(p, n, u);
  }
  const mat = new T.Matrix4(), ex = new T.Vector3(), ey = new T.Vector3(), ez = new T.Vector3();
  for (let f = 1; f <= 6; f++) {
    const pips = DPIPS[f].map((q) => [q[0] * spread, q[1] * spread]);
    const sh = new T.Shape(); sh.moveTo(-hf, -hf); sh.lineTo(hf, -hf); sh.lineTo(hf, hf); sh.lineTo(-hf, hf); sh.lineTo(-hf, -hf);
    pips.forEach((q) => { const hole = new T.Path(); hole.absarc(q[0], q[1], pr, 0, TAU, true); sh.holes.push(hole); });
    const plate = new T.ShapeGeometry(sh, SEG).toNonIndexed(), uv = plate.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / s + 0.5, uv.getY(i) / s + 0.5);
    ex.fromArray(DFACE[f][0]); ey.fromArray(DFACE[f][1]); ez.fromArray(DN[f]);
    mat.makeBasis(ex, ey, ez).setPosition(ez.x * half, ez.y * half, ez.z * half);
    plate.applyMatrix4(mat); bodyParts.push(plate);
    pips.forEach((q) => { const d = dimple(q[0], q[1]); d.applyMatrix4(mat); (accent && (f === 1 || f === 4) ? accParts : pipParts).push(d); });
  }
  const parts = [T.mergeGeometries(bodyParts), T.mergeGeometries(pipParts)]; if (accParts.length) parts.push(T.mergeGeometries(accParts));
  const geo = T.mergeGeometries(parts, true);
  bodyParts.concat(pipParts, accParts, parts).forEach((g) => g.dispose());
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  diceGeos.set(key, geo);
  return geo;
}
const dice = {
  faces: DN,
  // 讀朝上的點數（傳 Quaternion 或 {x,y,z,w}）
  topFace(q) { return dice.topInfo(q).face; },
  topInfo(q) { const v = new T.Vector3(), qq = q.isQuaternion ? q : new T.Quaternion(q.x, q.y, q.z, q.w); let face = 1, up = -2; for (let n = 1; n <= 6; n++) { v.fromArray(DN[n]).applyQuaternion(qq); if (v.y > up) { up = v.y; face = n; } } return { face, up }; },
  // 讓指定點數朝上的旋轉（靜態展示用）；yaw＝繞垂直軸再轉幾度
  orient(n, yaw) { const q = new T.Quaternion().setFromUnitVectors(new T.Vector3().fromArray(DN[n] || DN[1]), new T.Vector3(0, 1, 0)); return yaw ? new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw).multiply(q) : q; },
  /* 圓角骰子，點數是往裡凹的 3D 凹點（不是貼圖）。
     opts：{ size, color, pip（點的顏色）, accent（給了就把 1 點與 4 點改成這個顏色，例如紅色）, radius（圓角）, pipRadius, pipDepth, material, pipMaterial } */
  mesh(o) {
    o = o || {};
    const s = o.size || 0.16, r = o.radius == null ? s * 0.13 : o.radius, pr = o.pipRadius || s * 0.082, pd = o.pipDepth || pr * 0.45;
    const mats = [o.material || M.ceramic({ color: o.color || '#f3efe6' }), o.pipMaterial || M.lacquer({ color: o.pip || '#17171b' })];
    if (o.accent) mats.push(M.lacquer({ color: o.accent }));
    const m = new T.Mesh(diceGeometry(s, r, pr, pd, !!o.accent), mats);
    m.castShadow = true; m.receiveShadow = true; m.name = 'w3d:dice'; m.userData.dice = { size: s, radius: r };
    return m;
  },
  /* 擲骰：在 physics 世界裡丟出 count 顆骰子，預先模擬到靜止，回傳結果與可播放的軌跡（骰子之間、與桌面／圍欄都是真實碰撞）。
     opts：{ count, size, from:[x,y,z]（出手位置）, impulse:[vx,vy,vz]（出手速度，公尺／秒）或數字, spin, seed, want:[n,…]（指定結果）, restitution, friction, maxSeconds, keep }
     want 給定時：物理軌跡完全不變，只把骰子外觀預先轉一個角度，讓落地時朝上的剛好是指定點數。
     回傳 { results, landed, seed, attempts, duration, contacts, fix[], rest[]（最後姿態）, rec, play(meshes, { speed, onContact, onDone }) } */
  throw(P, o) {
    o = o || {};
    const want = Array.isArray(o.want) ? o.want.map((n) => clamp(Math.round(n), 1, 6)) : null, count = o.count || (want ? want.length : 2), size = o.size || 0.16;
    const seed = o.seed == null ? (Math.random() * 0x7fffffff) | 0 : o.seed | 0, from = v3(o.from || [0, 0.8, 0]);
    const imp = typeof o.impulse === 'number' ? [0, 0.2 * o.impulse, -o.impulse] : o.impulse || [0.4, 0.5, -2.2], spin = o.spin == null ? 16 : o.spin;
    let attempt = 0, rec, its, tops;
    for (;;) {
      const r = rng(seed + attempt * 7919);
      its = [];
      rec = P.record(() => {
        for (let i = 0; i < count; i++) {
          const u1 = r(), u2 = r() * TAU, u3 = r() * TAU, a = Math.sqrt(1 - u1), b = Math.sqrt(u1);
          const it = P.addRoundBox({
            size, radius: size * 0.13, type: 'dynamic', ccd: true, tag: 'die', restitution: o.restitution == null ? 0.36 : o.restitution, friction: o.friction == null ? 0.55 : o.friction, density: o.density == null ? 1.2 : o.density,
            pos: [from.x + (i - (count - 1) / 2) * size * 1.7 + (r() - 0.5) * size * 0.4, from.y + i * size * 0.35 + (r() - 0.5) * size * 0.4, from.z + (r() - 0.5) * size],
            quat: new T.Quaternion(a * Math.sin(u2), a * Math.cos(u2), b * Math.sin(u3), b * Math.cos(u3))
          });
          it.body.setLinvel({ x: imp[0] * (0.85 + r() * 0.3) + (r() - 0.5) * 0.5, y: imp[1] * (0.8 + r() * 0.4), z: imp[2] * (0.85 + r() * 0.3) + (r() - 0.5) * 0.5 }, true);
          it.body.setAngvel({ x: (r() - 0.5) * 2 * spin, y: (r() - 0.5) * 2 * spin, z: (r() - 0.5) * 2 * spin }, true);
          its.push(it);
        }
        return its;
      }, { maxSeconds: o.maxSeconds || 7 });
      tops = its.map((it) => dice.topInfo(it.body.rotation()));
      if ((rec.settled && tops.every((x) => x.up > 0.985)) || attempt >= 6) break;
      its.forEach((it) => P.remove(it)); attempt++;        // 沒停穩或斜靠著：換一組亂數重丟
    }
    const landed = tops.map((x) => x.face), results = want ? want.slice(0, count) : landed.slice();
    const fix = landed.map((n, i) => (want && want[i] != null ? new T.Quaternion().setFromUnitVectors(new T.Vector3().fromArray(DN[want[i]]), new T.Vector3().fromArray(DN[n])) : new T.Quaternion()));
    const rest = its.map((it, i) => { const p = it.body.translation(), q = it.body.rotation(); return { pos: [p.x, p.y, p.z], quat: new T.Quaternion(q.x, q.y, q.z, q.w).multiply(fix[i]) }; });
    if (!o.keep) its.forEach((it) => P.remove(it));
    return {
      results, landed, seed, attempts: attempt + 1, duration: rec.duration, settled: rec.settled, contacts: rec.contacts, fix, rest, rec, items: o.keep ? its : null,
      play(meshes, po) { return rec.play(Object.assign({}, po, { meshes, fix })); }
    };
  }
};
W3D.dice = dice;

W3D.ready = Promise.resolve(W3D);
if (typeof window !== 'undefined') {
  window.W3D = W3D;
  try { window.dispatchEvent(new Event('w3d:ready')); } catch (e) { /* 略過 */ }
}
export { W3D };
export default W3D;
