/* 餘溫・記憶館 — 3D 記憶核心與記憶星圖（WARMTH 3D ENGINE 版）
 *
 * core ：一顆真的光學玻璃球，裡面是一枚切面的「記憶的核」，外面套著三道會轉的銀色渾天儀環（Blender 建模）；
 *        每段記憶是一顆繞著核心的展品，材質就是它在記憶展廳裡的材質：
 *        光學水晶（雙尖晶柱）、植物琥珀（包著葉子的水滴）、虹彩玻璃（三稜鏡）、霧面玻璃（海玻璃）、透明膠卷（一格底片）、黑曜石（薄片）。
 * stars：記憶星圖「他記得的夜空」。展品飛出去之後收成一顆一顆星；每個分類是一顆主星（細十字的星標＋引線與名字），
 *        這一類的記憶繞著它排成幾道「還沒畫完的弧」（依時間順時針排，實線只畫到最新那一顆，缺口朝向星系中心）；
 *        正中央是一對互繞的雙星（兩個人）；背景是細小光點組成的旋臂與一層很淡的星雲；外圍一圈「相識之環」，認識一天多一顆珠子。
 *        底部是時間星盤（量的是兩個人相處的日子）：往回轉時星星熄回去、弧線收回去、相識之環跟著轉，整座星系微微倒轉、星塵變稀。
 *        記得清不清楚用「對焦」表現：親口確認的是銳利的星、推測的比較朦朧而且微微閃、等同意的是一個還沒點亮的細圈。
 *        點一顆星是兩段式：第一次＝選中（準星、其餘退暗、連出和它有關聯的幾顆），再點同一顆才打開詳情；點主星＝靠近那一系。
 *        進場時星盤自己從相識第一天轉到今天，星星照發生的先後亮起來；靜置時偶爾有一顆星慢慢亮起（他正想起）。
 *        從核心進星圖是同一個場景，不重新載入。
 * shelf：記憶展廳頂端的材質展台——六種材質各一顆，排成一排慢慢轉；被選到的那顆浮起來。只負責畫，點選由 memory.js 的按鈕處理。
 *        核心模式背後的光暈沿用原本的視覺編碼：顏色＝分類、大小＝重要程度、透明度＝確認程度、金色描邊＝收藏、虛線外圈＝推測、玻璃圈＝封存。
 *
 * 對外介面和舊版一樣（memory.js 不用管後面是哪一套）：
 *   MM3D.mount(el, 'shelf', { nodes: [], edges: [], sel: 目前選的材質|null }) → 'async'｜false（輕量版沒有展台）
 *   MM3D.mount(el, 'core'|'stars', { nodes:[{ id, mat, size, color, sure, gold, glass, cat, at }], edges:[[a, b, 權重]] },
 *              { pick(id), long(id), flick(±1), pinch(), first() }) → true（舊版已同步掛好）｜'async'（引擎版：自己會在第一幀算好之後拿掉佔位的光球）
 *     星圖另外會用到（都可以不給）：graph.days（相識第幾天）、節點的 hits；
 *     回呼 sel(id|null)（選中／取消選取）、time({ live, day, n, t })（星盤指的那一天）、muse(id|null)（他正想起哪一段）、touch()（任何觸碰）。
 *     星圖裡 pick(id) 只在「再點同一顆」時才呼叫。
 *   MM3D.unmount()   MM3D.fly()（新記憶飛進核心）   MM3D.backend → 'w3d'|'lite'|''
 *   MM3D.select(id|null)（星圖：選中或取消選取）   MM3D.calm(on)（記憶詳情開著時把幀率降下來）
 *
 * 場景是常駐的：memory.js 每次重畫都會換一個新的 #mstage，這裡只把同一塊畫布搬過去、資料沒變就什麼都不重建；
 * 離開 3D 的分區後暫停，45 秒沒回來才真的釋放。
 * 退路：引擎載不起來、沒有 WebGL2、模型載入失敗、或降了解析度還是跑不動 → 改用 memory-3d-lite.js（舊版的點與線）。
 * 模型：assets/models/memory/core.glb、specimens.glb（原始檔在 tools/blender/memory/models.py）。
 */
const TAU = Math.PI * 2;
const MODELS = new URL('../assets/models/memory/', import.meta.url).href;
const MAT_KEYS = ['crystal', 'amber', 'iris', 'fog', 'film', 'obsidian'];
const BG = '#0a101d', BG_STARS = '#05070E';      // 星圖的夜空要更黑，細線與星點才脆；核心模式的玻璃球需要一點底色可以折射
const IDLE_MS = 45000;

let W3D = null, T = null;
let rt = null;                 // 常駐的執行環境（引擎版）
let backend = '';              // ''（還沒決定）｜'w3d'｜'lite'
let seq = 0, last = null, idleT = 0, building = null;

/* ───────────────────────── 小工具 ───────────────────────── */
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
// 記憶的時間：數字照用、字串試著解析。解析不出來或早得不合理（超過 15 年前）的當成「沒有時間」（0）；寫在未來的夾回現在——
// 星盤的「今天」永遠是真的今天，不能被一段時間寫錯的記憶推走
const T_SPAN = 15 * 365 * 86400000;
function timeOf(v, now) { const t = typeof v === 'string' && isNaN(+v) ? Date.parse(v) : +v; return !(t > 0) || !isFinite(t) || t < now - T_SPAN ? 0 : t > now ? now : t; }
const sig = (g) => g.nodes.map((n) => [n.id, n.mat, n.size, n.color, n.gold ? 1 : 0, n.glass ? 1 : 0, n.sure == null ? 1 : n.sure, n.at || 0].join(',')).join(';') + '|' + g.edges.map((e) => e[0] + '-' + e[1]).join(',');

/* ───────────────────────── 版面 ───────────────────────── */
// 核心模式：記憶排在核心外面的三層殼上（越重要越靠近核心）；渾天儀的環掃過的範圍在半徑 1.5 以內，展品都在外面
function coreLayout(nodes) {
  const n = nodes.length;
  return nodes.map((nd, i) => {
    const r = rng(hash(nd.id)), imp = clamp(Math.round((nd.size - 0.5) / 0.17), 1, 5);
    const shell = 1.62 + (5 - imp) * 0.15 + r() * 0.14;
    const y = 1 - (i + 0.5) / Math.max(1, n) * 2, rad = Math.sqrt(1 - y * y), th = i * 2.39996 + r() * 0.4;
    return [Math.cos(th) * rad * shell, y * shell * 0.8, Math.sin(th) * rad * shell];
  });
}
// 星圖模式：一座星系。每個分類是一顆主星（「核心記憶」在正中央），這一類的記憶繞著主星排成幾道弧（越重要越靠內圈）。
// 星系躺在 XZ 平面上，鏡頭斜斜地往下看，所以軌道看起來是橢圓。座標是替直式手機排的：左右窄、前後深。
const CAT_POS = { core: [0, 0], interest: [0.98, -1.5], create: [-0.98, -2.85], daily: [-0.52, 2.0], talk: [-1.12, 0.75], pref: [0.38, 1.45] };
// 軌道是「還沒畫完的弧」：一圈只鋪 300°，缺口朝向星系中心；同一圈的記憶依時間順時針排，所以弧的盡頭就是最新的那一段
const ARC = TAU * 300 / 360, ARC_LEAD = 0.24, ARC_MIN = 0.7, STAR_SEP = 0.26;
// 一系排 n 顆、密度是 dens 時，最外圈的半徑
function sysRadius(n, center, dens) {
  const r0 = center ? 0.44 : 0.34, step = (center ? 0.2 : 0.17) * dens; let k = 0, used = 0;
  while (used < n) { used += Math.max(3, Math.floor(ARC * (r0 + step * k) / (STAR_SEP * dens))); k++; }
  return r0 + step * Math.max(0, k - 1);
}
// 到相識之環最近的距離（相識之環是一個橢圓，取樣就夠了）
function ringGap(x, z) { let d = Infinity; for (let i = 0; i < 72; i++) { const a = i / 72 * TAU; d = Math.min(d, Math.hypot(-Math.sin(a) * RING.rx - x, RING.cz + Math.cos(a) * RING.rz - z)); } return d; }
const DENS_MIN = 0.34;
function galaxyLayout(nodes) {
  const by = {}, sys = {}, P = new Array(nodes.length), DS = new Float32Array(nodes.length).fill(1);
  nodes.forEach((nd, i) => { (by[nd.cat] = by[nd.cat] || []).push(i); });
  const cats = Object.keys(by), pos = {}, d0 = {}, nat = {};
  let extra = 0;
  cats.forEach((cat) => {
    let c = CAT_POS[cat];
    if (!c) { const a = 0.9 + extra * 2.1; c = [Math.cos(a) * 1.15, Math.sin(a) * 2.6]; extra++; }      // 沒見過的分類：排在外圍
    // 一類的記憶很多時排得密一些（圈距與星距一起縮）
    const n = by[cat].length; pos[cat] = c; d0[cat] = n > 18 ? Math.max(0.68, Math.pow(18 / n, 0.3)) : 1; nat[cat] = sysRadius(n, cat === 'core', d0[cat]);
  });
  cats.forEach((cat) => {
    const c = pos[cat], center = cat === 'core';
    const ix = by[cat].slice().sort((a, b) => (nodes[b].size - nodes[a].size) || ((nodes[a].at || 0) - (nodes[b].at || 0)));
    // 這一系最多能長多大：不碰到隔壁的星系（隔壁小就多讓一些、兩邊都大就各佔一半），也不穿過外圍的相識之環。
    // 超過了就再排密一點、星也跟著小一點——自動記下的記憶大多落在同一類，幾十上百顆不能長到蓋住別人
    let cap = center ? 9 : ringGap(c[0], c[1]) - 0.1;
    cats.forEach((o) => { if (o === cat) return; const d = Math.hypot(pos[o][0] - c[0], pos[o][1] - c[1]); cap = Math.min(cap, d - Math.min(nat[o], d * 0.5) - 0.08); });
    let dens = d0[cat]; while (dens > DENS_MIN && sysRadius(ix.length, center, dens) > cap) dens -= 0.02;
    const r0 = center ? 0.44 : 0.34, step = (center ? 0.2 : 0.17) * dens, rings = [], ds = clamp(0.5 + 0.74 * dens, 0.74, 1);
    // 缺口的方向：各分類朝向星系中心（中間那對雙星）；核心自己就在中心，缺口朝鏡頭這一側——下一段會從「現在」這邊進來
    const gap = center ? Math.PI / 2 : Math.atan2(-c[1], -c[0]), a0 = gap + (TAU - ARC) / 2, r = rng(hash('sys' + cat));
    let k = 0, used = 0;
    while (used < ix.length) {
      const rad = r0 + step * k, cap2 = Math.max(3, Math.floor(ARC * rad / (STAR_SEP * dens))), take = Math.min(cap2, ix.length - used);
      const mem = ix.slice(used, used + take).sort((a, b) => ((nodes[a].at || 0) - (nodes[b].at || 0)) || (a - b));      // 這一圈的成員選好之後才依時間排
      // 每顆之間的角度照「排滿」時的間距，所以還沒排滿的那一圈後面會留一段空的弧；只有一兩顆時弧太短看不出是軌道，給一段最小的長度
      let dA = (ARC - ARC_LEAD) / (cap2 - 1), lead = ARC_LEAD;
      if (take === 1) lead = ARC_MIN; else if (dA * (take - 1) + lead < ARC_MIN) dA = (ARC_MIN - lead) / (take - 1);
      const ang = mem.map((ni, q) => a0 + lead + q * dA);
      mem.forEach((ni, q) => { P[ni] = [c[0] + Math.cos(ang[q]) * rad, (r() - 0.5) * 0.05, c[1] + Math.sin(ang[q]) * rad]; DS[ni] = ds; });
      rings.push({ r: rad, n: take, a0, ang, at: mem.map((ni) => nodes[ni].at || 0) });
      used += take; k++;
    }
    sys[cat] = { cat, c: new T.Vector3(c[0], 0, c[1]), rings, n: ix.length, color: nodes[ix[0]].color, R: rings.length ? rings[rings.length - 1].r : r0 };
  });
  return { P, sys, DS };
}

/* ───────────────────────── 星系：旋臂的光點與一層薄霧 ───────────────────────── */
// 旋臂是對數螺線。光點和星雲貼圖用同一條式子，薄霧才會剛好墊在光點最密的地方底下。
// 半徑從 1.1 起：中央留黑，那裡是雙星與核心記憶的位置
// 星系本身不自轉：旋臂的相位是照著各分類的位置排的（主臂從核心右後方出來、繞過右側、在最下面的星系與星盤之間掃過去；
// 很淡的副臂從左邊繞到上面），一轉就會壓到星系上。畫面的「活」留給少數幾顆星的閃爍與中央的雙星
const ARM = { r0: 1.1, r1: 3.8, a0: -0.96, pitch: 2.7 };
const armTh = (rad, main) => ARM.a0 + Math.log(rad / ARM.r0) * ARM.pitch + (main ? 0 : Math.PI);
const GX_COUNT = { low: 6000, mid: 12000, high: 20000 }, GX_SQUASH = 0.72;
// 主旋臂脊線上的幾個點（世界座標）：擺名字的時候盡量避開旋臂最亮的那一段
const ARM_N = 30, ARM_PTS = new Float32Array(ARM_N * 2);
for (let i = 0; i < ARM_N; i++) { const rad = ARM.r0 + (0.12 + 0.68 * i / (ARM_N - 1)) * (ARM.r1 - ARM.r0), th = armTh(rad, true); ARM_PTS[i * 2] = Math.cos(th) * rad * GX_SQUASH; ARM_PTS[i * 2 + 1] = Math.sin(th) * rad; }
function galaxyGeo(count) {
  const r = rng(4242), P = new Float32Array(count * 3), C = new Float32Array(count * 3), S = new Float32Array(count * 2);
  const gauss = () => { let v = 0; for (let k = 0; k < 4; k++) v += r(); return (v - 2) * 0.86; };
  const lap = () => { const u = r() - 0.5; return (u < 0 ? -1 : 1) * -Math.log(1 - 2 * Math.abs(u) + 1e-6) * 0.5; };      // 中間尖、尾巴長：外緣才會像羽毛一樣散開
  // 顏色跟著結構走：脊線冷白、外緣偏藍、盤面的散星更暗更藍；少數亮結帶一點暖或粉
  const RIDGE = [0.86, 0.91, 1.0], FEATHER = [0.58, 0.68, 0.94], KNOT = [0.8, 0.88, 1.0], WARM = [1.0, 0.88, 0.72], PINK = [0.97, 0.74, 0.85], DISC = [0.56, 0.63, 0.84];
  const span = ARM.r1 - ARM.r0, knots = [];
  for (let k = 0; k < 46; k++) knots.push({ main: k < 31, u: 0.06 + Math.pow(r(), 0.8) * 0.86, o: gauss() * 0.07, s: 0.028 + r() * 0.05, tint: r() < 0.2 ? PINK : r() < 0.4 ? WARM : null });
  for (let i = 0; i < count; i++) {
    const pick = r(); let x, y, z, w = 0.2 + 0.8 * Math.pow(r(), 2.4), col;      // 亮度是冪次分佈：多數暗、少數亮
    if (pick < 0.76) {
      let main = pick < 0.6, u = Math.pow(r(), main ? 0.85 : 1.1), o, along = 0, kn = null;
      if (r() < 0.3) { kn = knots[Math.floor(r() * knots.length)]; main = kn.main; u = kn.u; }
      const env = 0.3 + Math.sin(Math.PI * Math.pow(u, 0.75)), wid = 0.15 * env * (main ? 1 : 0.8);      // 寬度：中段最寬、兩端收尖
      let rad = ARM.r0 + u * span;
      if (kn) { o = kn.o * env + gauss() * kn.s; along = gauss() * kn.s * 2.6; w *= 0.95; col = kn.tint && r() < 0.45 ? kn.tint : KNOT; }
      else if (r() < 0.42) { o = gauss() * 0.028 * env; col = RIDGE; }                                     // 一條細而亮的脊線
      else {
        // 鬆散的外緣：大多往外側散開；往內側的要跳過脊線旁邊那一段，留出一道暗縫
        o = Math.abs(lap()) * wid; const k2 = Math.exp(-o / wid);
        if (r() < 0.24) o = -(0.42 * wid + o * 0.8);
        w *= 0.18 + 0.45 * k2; col = [FEATHER[0] + (RIDGE[0] - FEATHER[0]) * k2 * 0.6, FEATHER[1] + (RIDGE[1] - FEATHER[1]) * k2 * 0.6, FEATHER[2]];
      }
      const th = armTh(rad, main) + along / rad + gauss() * 0.012; rad += o;
      x = Math.cos(th) * rad; z = Math.sin(th) * rad; y = gauss() * (0.02 + 0.014 * rad);
      // 沿著旋臂有疏有密：兩組斜向的波紋相乘，亮的地方成團、暗的地方像被塵埃遮住
      if (Math.sin(th * 7.0 + rad * 2.3) * Math.sin(rad * 5.1 - th * 3.0) > 0.42) w *= 0.3;
      w *= (main ? 1 : 0.4) * clamp(u / 0.1, 0.25, 1) * (1 - 0.86 * clamp((u - 0.58) / 0.3, 0, 1));         // 副臂很淡；頭尾淡出（尾端要在畫面裡淡完，不要亮著被螢幕邊切掉）
    } else {
      const rad = 0.95 + Math.sqrt(r()) * 4.3, th = r() * TAU; x = Math.cos(th) * rad; z = Math.sin(th) * rad; y = gauss() * 0.32; w *= 0.42; col = DISC;
    }
    let size = 0.7 + Math.pow(r(), 8) * 2.2 + (r() < 0.008 ? 1.6 + r() * 1.2 : 0);
    if (pick >= 0.76 && r() < 0.02) { size = 2.2 + r() * 0.8; w = 1; col = r() < 0.3 ? WARM : RIDGE; }      // 盤面上零星幾顆亮星
    if (size > 2.6) w = Math.max(w, 0.85);                                                                    // 「大」和「亮」是同一批
    P.set([x, y, z], i * 3);
    C.set([col[0] * w * (0.94 + r() * 0.12), col[1] * w * (0.94 + r() * 0.12), col[2] * w * (0.94 + r() * 0.12)], i * 3);
    S[i * 2] = size; S[i * 2 + 1] = r();
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aC', new T.BufferAttribute(C, 3)); g.setAttribute('aS', new T.BufferAttribute(S, 2));
  return g;
}
// 顆數少的畫質每顆亮一點，旋臂才不會整條淡掉
const gxGain = (count) => 0.72 * Math.pow(GX_COUNT.high / count, 0.6);
function galaxyPoints(count) {
  const m = new T.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uPx: { value: 1 }, uK: { value: 0 }, uFocus: { value: 8.6 }, uFlash: { value: 0.955 }, uGain: { value: gxGain(count) }, uIn: { value: 1 }, uAge: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    // 點徑不讓它小於 2.4 個裝置像素：再小就是次像素，星系一轉就沙沙地閃；縮不下去的部分改成變暗（總亮度不變）。
    // 閃爍：全部只有 ±6% 的極慢起伏，另外約 4% 的星偶爾亮一下。比星系中心遠的稍暗、偏冷；
    // 比星系中心近的（掃過畫面下緣的那一段旋臂）也壓暗一些——不壓的話最靠近鏡頭的地方最亮，背景反而搶過記憶星
    // 進場（uIn 0→1）：星系從中心旋開——內圈先到、外圈後到，還沒展開的多捲一些。
    // 星盤回到過去（uAge 1→0）：星塵變稀，相識第一天只有薄薄一層——星塵是兩個人一天一天養出來的
    vertexShader: `attribute vec3 aC; attribute vec2 aS; uniform float uT, uPx, uK, uFocus, uFlash, uIn, uAge; varying vec3 vC; varying float vA;
void main(){ float rad = length( position.xz ), e = clamp( uIn * 1.5 - rad * 0.1, 0.0, 1.0 ); e = 1.0 - pow( 1.0 - e, 3.0 );
  float ang = ( 1.0 - e ) * ( 1.9 + 0.35 * rad ), cs = cos( ang ), sn = sin( ang );
  vec3 p = vec3( position.x * cs - position.z * sn, position.y, position.x * sn + position.z * cs ) * mix( 0.05, 1.0, e );
  vec4 mv = modelViewMatrix * vec4( p, 1.0 ); float dz = - mv.z;
  float s = aS.x * uPx * 1.1 * pow( 8.0 / dz, 0.6 );
  float h2 = fract( aS.y * 37.0 ), ph = aS.y * 251.3;
  float slow = 0.94 + 0.06 * sin( uT * ( 0.4 + h2 * 0.9 ) + ph );
  float fl = step( uFlash, aS.y ) * pow( max( 0.0, sin( uT * ( 0.5 + h2 * 0.9 ) + ph ) ), 12.0 );
  s *= 1.0 + fl * 0.9;
  float px = max( s, 2.4 ), far = clamp( ( dz - uFocus ) / uFocus, 0.0, 0.6 );
  vA = uK * ( s * s ) / ( px * px ) * ( slow + fl * 1.6 ) * ( 1.0 - far * 0.9 ) * ( 1.0 - 0.8 * clamp( ( uFocus - dz ) / uFocus, 0.0, 0.5 ) ) * smoothstep( 0.0, 0.25, e ) * smoothstep( aS.y - 0.05, aS.y + 0.05, 0.36 + 0.7 * uAge );
  vC = mix( aC, aC * vec3( 0.78, 0.86, 1.0 ), min( 1.0, far * 1.6 ) );
  gl_PointSize = px + 1.0; gl_Position = projectionMatrix * mv; }`,
    // 高斯輪廓；亮度只乘一次（alpha 固定給 1，加法混合不會再乘一次）
    fragmentShader: 'uniform float uGain; varying vec3 vC; varying float vA; void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float r2 = dot( q, q ); float a = exp( - r2 * 4.0 ) * ( 1.0 - smoothstep( 0.7, 1.0, r2 ) ); gl_FragColor = vec4( vC * a * vA * uGain, 1.0 ); }'
  });
  m.userData.w3dKeep = true;
  const pts = new T.Points(galaxyGeo(count), m); pts.name = 'mm:galaxy'; pts.frustumCulled = false; pts.renderOrder = 1; pts.userData.noPick = true;
  // 畫質切換：光點的數量跟著換（幾何重做一次，材質沿用）
  pts.userData.onQuality = () => { const n = GX_COUNT[W3D.Q.tier] || GX_COUNT.mid, old = pts.geometry; pts.geometry = galaxyGeo(n); m.uniforms.uGain.value = gxGain(n); old.dispose(); };
  return pts;
}
// 星雲：一張只烘一次的貼圖，躺在盤面上。用一顆顆大光點疊的話數量不夠會看得出圓斑，而且吃掉一倍多的全螢幕重繪
function nebulaMesh() {
  const N = 512, HALF = 4.9, tex = W3D.assets.canvasTex('mm-nebula5', N, N, (x) => {
    // 每一團都很淡（一團不到 1/255）：直接疊在 8-bit 的畫布上，紅與綠會被捨入成 0，疊出來比設定的顏色更藍、更像霓虹。
    // 所以先用浮點數累加，最後才一次寫進畫布（加一點點雜訊，暗部的漸層才不會出現一圈一圈的色階）
    const acc = new Float32Array(N * N * 3), r = rng(77), k = N / 2 / HALF;
    const blob = (px, py, rad, c, a) => {
      const x0 = Math.max(0, Math.floor(px - rad)), x1 = Math.min(N - 1, Math.ceil(px + rad)), y0 = Math.max(0, Math.floor(py - rad)), y1 = Math.min(N - 1, Math.ceil(py + rad));
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
        const d = Math.hypot(xx - px, yy - py) / rad; if (d >= 1) continue;
        const t = 1 - d, f = Math.pow(t * t * (3 - 2 * t), 1.4) * a, o = (yy * N + xx) * 3; acc[o] += c[0] * f; acc[o + 1] += c[1] * f; acc[o + 2] += c[2] * f;
      }
    };
    // 薄霧貼著旋臂的脊線，寬度只比光點的範圍多一點；沿途有濃有淡（和光點用同一組波紋），少數幾團帶一點紫。
    // 顏色是降過飽和的灰藍：它只是墊在細砂底下的一層氣，不是一條發光的色帶
    const BLUE = [88, 104, 176], VIOLET = [124, 110, 172], FAINT = [80, 90, 150];
    for (let i = 0; i < 2600; i++) {
      const main = r() < 0.72, u = Math.pow(r(), main ? 0.85 : 1.1), env = 0.3 + Math.sin(Math.PI * Math.pow(u, 0.75)), rad = ARM.r0 + u * (ARM.r1 - ARM.r0);
      const th = armTh(rad, main) + (r() - 0.5) * 0.06, o = rad + (r() - 0.4) * 0.3 * env, fade = clamp(u / 0.12, 0.2, 1) * (1 - 0.86 * clamp((u - 0.58) / 0.3, 0, 1));
      const dense = Math.sin(th * 7.0 + o * 2.3) * Math.sin(o * 5.1 - th * 3.0) > 0.42 ? 0.3 : 1;
      blob(N / 2 + Math.cos(th) * o * k, N / 2 + Math.sin(th) * o * k, (5 + r() * 13) * (0.6 + 0.5 * env), main ? (r() < 0.12 ? VIOLET : BLUE) : FAINT, 0.03 * fade * dense * (main ? 1 : 0.45));
    }
    const img = x.createImageData(N, N), px = img.data;
    for (let i = 0, o = 0; i < N * N; i++, o += 3) { px[i * 4] = acc[o] + r(); px[i * 4 + 1] = acc[o + 1] + r(); px[i * 4 + 2] = acc[o + 2] + r(); px[i * 4 + 3] = 255; }      // Uint8ClampedArray 自己會夾住；+r() 是抖動
    x.putImageData(img, 0, 0);
  }, { repeat: false });
  const m = new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }); m.userData.w3dKeep = true;
  const mesh = new T.Mesh(new T.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2), m); mesh.name = 'mm:nebula'; mesh.renderOrder = 0; mesh.frustumCulled = false; mesh.userData.noPick = true;
  return mesh;
}

// 正中央的雙星：星系的中心不是一個地方，是兩個人。一顆暖金、一顆月白，一直繞著彼此（距離不對應任何數值，不替關係打分數）
const BIN_R = 0.085;
function binaryStars() {
  const g = new T.BufferGeometry(), a = new T.Color('#F4E3BE'), b = new T.Color('#DCE6FF');
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([BIN_R, 0, 0, -BIN_R, 0, 0]), 3));
  g.setAttribute('aC', new T.BufferAttribute(new Float32Array([a.r, a.g, a.b, b.r, b.g, b.b]), 3));
  g.setAttribute('aS', new T.BufferAttribute(new Float32Array([1, 0.86]), 1));
  const m = new T.ShaderMaterial({
    uniforms: { uPx: { value: 1 }, uK: { value: 0 } }, transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending,
    vertexShader: 'attribute vec3 aC; attribute float aS; uniform float uPx, uK; varying vec3 vC; varying float vPx; void main(){ vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vPx = 34.0 * aS * uPx * pow( 8.6 / - mv.z, 0.55 ); gl_PointSize = vPx; vC = aC * uK; gl_Position = projectionMatrix * mv; }',
    // 和記憶星同一種畫法：一顆邊緣 1px 柔邊的小圓＋很緊的暈，只是帶著自己的顏色
    fragmentShader: 'varying vec3 vC; varying float vPx; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float d = length( p ), px = 2.0 / vPx; float core = 1.0 - smoothstep( 0.095 - px, 0.095 + px, d ); float glow = ( exp( - d * d * 34.0 ) * 0.75 + exp( - d * 6.0 ) * 0.16 ) * ( 1.0 - smoothstep( 0.6, 1.0, d ) ); gl_FragColor = vec4( vC * glow + mix( vC, vec3( 1.0 ), 0.7 ) * core * 1.15, 1.0 ); }'
  });
  m.userData.w3dKeep = true;
  const pts = new T.Points(g, m); pts.name = 'mm:binary'; pts.frustumCulled = false; pts.renderOrder = 5; pts.userData.noPick = true;
  return pts;
}

// 相識之環：包住整座星系的一圈珠子，認識幾天就有幾顆。一年繞一圈，超過一年的往內再繞（像年輪，越早的越淡）；
// 留下記憶的那幾天比較大、比較亮（暖金），其餘很淡。還沒到的日子不畫——所以它和軌道一樣，是一道還沒畫完的弧。
// 它和星盤是同一組齒輪：指針正上方（最靠鏡頭的那一點）永遠是星盤指的那一天，往回轉時整圈珠子跟著滑過去，「未來」的熄掉
const RING = { rx: 1.66, rz: 3.42, cz: -0.28, max: 365 * 3 };
function dayRing(D, nodes) {
  const n = Math.min(D.days, RING.max), A = new Float32Array(n * 2), day1 = dayStart(D.t1);
  for (let i = 0; i < n; i++) A[i * 2] = i;
  nodes.forEach((nd) => { if (!nd.live || !(nd.when > 0)) return; const ago = Math.round((day1 - dayStart(nd.when)) / DAY); if (ago >= 0 && ago < n) A[ago * 2 + 1] += 1; });
  if (n > 0 && D.days <= RING.max) A[(n - 1) * 2 + 1] = Math.max(A[(n - 1) * 2 + 1], 1.5);      // 初見那天：就算什麼都還沒記下，也是亮的（相識超過三年時，環上最早的那顆不是初見，不點）
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aD', new T.BufferAttribute(A, 2));
  const m = new T.ShaderMaterial({
    uniforms: { uAgo: { value: 0 }, uPx: { value: 1 }, uK: { value: 0 }, uT: { value: 0 }, uFocus: { value: 8.6 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `attribute vec2 aD; uniform float uAgo, uPx, uK, uT, uFocus; varying vec3 vC; varying float vA;
void main(){ float rel = aD.x - uAgo, ph = rel * 6.2831853 / 365.0, sc = 1.0 - rel / 365.0 * 0.06;
  vec4 mv = modelViewMatrix * vec4( - sin( ph ) * ${RING.rx} * sc, 0.0, ${RING.cz} + cos( ph ) * ${RING.rz} * sc, 1.0 ); float dz = - mv.z;
  float mem = min( aD.y, 3.0 ), has = min( 1.0, aD.y ), here = exp( - rel * rel * 2.2 );
  float s = ( 1.25 + mem * 0.5 + here * ( 2.6 + 0.5 * sin( uT * 1.5 ) ) ) * uPx * pow( 8.6 / dz, 0.6 ), px = max( s, 2.4 );
  vA = uK * ( s * s ) / ( px * px ) * ( mix( 0.3, 0.82, has ) + here * 0.9 ) * smoothstep( - 0.7, 0.0, rel ) * ( 1.0 - 0.4 * clamp( rel / 365.0, 0.0, 2.0 ) ) * ( 1.0 - 0.5 * clamp( ( dz - uFocus ) / uFocus, 0.0, 0.6 ) );
  vC = mix( mix( vec3( 0.62, 0.7, 0.94 ), vec3( 0.98, 0.87, 0.66 ), has ), vec3( 1.0, 0.96, 0.86 ), here * 0.7 );
  gl_PointSize = px + 1.0; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'varying vec3 vC; varying float vA; void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float r2 = dot( q, q ); float a = exp( - r2 * 3.6 ) * ( 1.0 - smoothstep( 0.7, 1.0, r2 ) ); gl_FragColor = vec4( vC * a * vA, 1.0 ); }'
  });
  m.userData.w3dKeep = true;
  const pts = new T.Points(g, m); pts.name = 'mm:dayring'; pts.frustumCulled = false; pts.renderOrder = 2; pts.userData.noPick = true;
  return pts;
}

/* ───────────────────────── 光暈與記憶星 ───────────────────────── */
// 同一組點在兩個模式長得不一樣（uStar：0＝核心、1＝星圖）：
//   核心：展品背後一團柔光，沿用原本的視覺編碼（金色描邊＝收藏、虛線外圈＝推測、玻璃圈＝封存）。
//   星圖：一顆俐落的星。留下的記號只有四種——大小＝重要程度、對焦＝確認程度（aSure）、一道細金圈＝收藏、暗下去只剩一彎亮邊＝封存。
const PT_V = `attribute float aSize; attribute vec3 aColor; attribute float aAlpha; attribute float aRing; attribute float aHi; attribute float aIg; attribute float aVis; attribute float aSure; attribute float aSel; attribute float aLit;
uniform float uScale; uniform float uT; uniform float uStar; uniform float uMax; uniform float uFocus; uniform float uLive; uniform float uSel; uniform float uPx;
varying vec3 vC; varying float vA; varying float vR; varying float vH; varying float vIg; varying float vVis; varying float vSure; varying float vPx; varying float vTw; varying float vSp; varying float vSel; varying float vBig; varying float vDim;
void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0);
  float br = 1.0 + 0.08*sin(uT*0.9 + position.x*3.0 + position.y*2.0)*(1.0 - uStar);      // 核心的光暈有一點呼吸；星圖裡確認過的星是穩定的
  // 從對話推測的記憶微微閃，像隔著大氣看：兩個慢波相乘，幅度壓在三成以內
  float h = fract(sin(dot(position.xz, vec2(12.9898, 78.233)))*43758.5453), soft = step(0.25, aSure)*(1.0 - step(0.75, aSure));
  vTw = 1.0 + uStar*uLive*soft*0.28*sin(uT*(1.3 + h*1.1) + h*40.0)*sin(uT*0.47 + h*9.0);
  // 星圖裡星星的大小不完全照透視：拉近時星與星之間拉開，星本身只大一點（點光源本來就不會被放大成一團）
  float dz = -mv.z, persp = mix(1.0/dz, pow(8.6/dz, 0.55)/8.6, uStar);
  float s = aSize*br*(1.0 + aHi*mix(0.6, 0.25, uStar))*mix(1.0, 0.3 + 0.7*aVis, uStar)*uScale*persp;
  // 這顆的畫布有時要比星本身大：點亮的那一刻（往外擴的環）、被選中時（外面那圈準星，大小是固定的像素、不跟著星變）
  float want = s*(aIg > 0.0 ? 2.4 : 1.0); if(aSel > 0.0) want = max(want, uPx*46.0);
  gl_PointSize = min(want, uMax); vPx = gl_PointSize; vBig = gl_PointSize/max(s, 0.001);
  vC = aColor; vR = aRing; vH = aHi; vIg = aIg; vVis = aVis; vSure = aSure; vSel = aSel;
  vDim = mix(1.0, 0.42 + 0.58*aLit, uSel*uStar);                                            // 選中一顆時其餘的退暗；它自己和有關聯的幾顆保持亮
  vA = mix(aAlpha, clamp(1.3 + mv.z/uFocus*0.3, 0.7, 1.0), uStar);                           // 星圖：遠的稍暗
  vSp = smoothstep(1.1, 1.22, aSize);                                                       // 重要程度 4 以上才有星芒
  gl_Position = projectionMatrix*mv; }`;
const PT_F = `uniform float uGain; uniform float uStar; uniform float uT; uniform float uLive; uniform float uPx;
varying vec3 vC; varying float vA; varying float vR; varying float vH; varying float vIg; varying float vVis; varying float vSure; varying float vPx; varying float vTw; varying float vSp; varying float vSel; varying float vBig; varying float vDim;
void main(){ vec2 p = gl_PointCoord*2.0-1.0; float d = length(p); if(d>1.0) discard;
  float k0 = 1.0 - uStar;
  float halo = smoothstep(1.0, 0.0, d); halo = halo*halo*(0.42 + 0.5*vH)*uGain;
  vec3 col = vC*halo; float a = min(1.0, halo*vA*0.8);
  if(vR > 2.5){ float shell = smoothstep(0.07,0.0,abs(d-0.7)); col += mix(vec3(0.62,0.7,0.82), vC, 0.3)*shell; a = max(a, shell*0.7); }
  else if(vR > 1.5){ float ring = smoothstep(0.05,0.0,abs(d-0.88)); float ang = atan(p.y,p.x); float dash = step(0.0, sin(ang*9.0)); col += vec3(0.75,0.82,0.95)*ring*dash; a = max(a, ring*dash*0.85*vA); }
  else if(vR > 0.5){ float ring = smoothstep(0.05,0.0,abs(d-0.86)); col += vec3(0.86,0.75,0.55)*ring*1.5; a = max(a, ring); }
  col *= k0; a *= k0;
  if(uStar > 0.003){
    float big = vBig, pop = 1.0 + 0.7*sin(3.14159*vIg);
    vec2 q = p*big/pop; float dd = length(q), px = 2.0*big/(vPx*pop);                       // px＝一個裝置像素在 dd 座標裡多長：芯的邊、環的粗細都用它定寬，拉近也不會變粗
    float wait = 1.0 - step(0.25, vSure), soft = (1.0 - step(0.75, vSure))*(1.0 - wait), arch = step(2.5, vR);
    // 對焦：確認過的是一顆邊緣只有 1px 柔邊的白熱小點＋很緊的暈；推測的像沒對準焦——一團帶著分類色的霧：芯大、淡、邊是糊的，暈散開。
    // 兩端要拉得夠開：預設距離下芯只有一兩個像素，差一點點是看不出來的
    float rc = mix(0.09, 0.15, soft), edge = mix(px, rc*0.7, soft);
    float core = (1.0 - smoothstep(rc - edge, rc + edge, dd))*mix(1.0, 0.34, soft);
    float glow = mix(exp(-dd*dd*64.0)*0.7, exp(-dd*dd*11.0)*0.36, soft) + exp(-dd*7.0)*0.1;
    float sp = (exp(-abs(q.y)/(0.7*px) - abs(q.x)*3.6) + exp(-abs(q.x)/(0.7*px) - abs(q.y)*3.6))*(vSp*0.55 + vH*0.5)*(1.0 - soft*0.6);
    vec3 st = (mix(vec3(1.0), vC, 0.8)*(glow + sp*0.55)*1.1 + mix(vec3(1.0,0.99,0.96), vC, 0.45*soft)*core*1.5)*vTw*(1.0 + vH*0.8);
    // 等你同意：不畫芯與暈，只有一個還沒點亮的細圈，慢慢呼吸
    float wr = (1.0 - smoothstep(0.2*px, 1.3*px, abs(dd - 0.19)))*(0.55 + 0.25*uLive*sin(uT*1.6 + vC.b*17.0));
    st = mix(st, mix(vec3(1.0), vC, 0.55)*wr, wait);
    // 封存：整顆暗下去，只剩一道很淡的細圈，左上一彎是亮的（和遠處那顆暗的行星同一種受光）
    float body = 1.0 - smoothstep(0.2*px, 1.3*px, abs(dd - 0.13));
    st = mix(st, mix(vec3(0.66,0.73,0.86), vC, 0.3)*body*(0.14 + 0.66*smoothstep(-0.3, 0.9, dot(q/max(dd, 1e-4), vec2(-0.7071, -0.7071)))), arch);
    // 收藏：一道細金圈（收藏的都在核心那一系，圈太重會讀成一排靶心）。等你同意的只留它自己那一個細圈，不疊成雙圈
    float gold = step(0.5, vR)*(1.0 - step(1.5, vR))*(1.0 - smoothstep(0.1*px, 0.95*px, abs(dd - 0.24)))*(1.0 - wait);
    st += vec3(0.95,0.8,0.54)*gold*0.42;
    // 點亮（等你同意 → 保存）：一圈往外擴的細環
    if(vIg > 0.0){ float e = 1.0 - pow(1.0 - vIg, 3.0); float ring = (1.0 - smoothstep(0.3*px, 1.5*px, abs(dd - mix(0.2, 2.2, e)/pop)))*(1.0 - vIg); st = st*(1.0 + 0.9*sin(3.14159*vIg)) + mix(vec3(1.0), vC, 0.4)*ring*1.3; }
    st *= vDim;
    // 選中：一道由外往內收的四段弧準星（1px 細線，半徑固定 11.5px，慢慢轉）
    if(vSel > 0.0){ float e = 1.0 - pow(1.0 - vSel, 3.0), dpx = d*vPx*0.5, rr = uPx*mix(19.5, 11.5, e);
      float ang = atan(p.y, p.x) + uT*0.22*uLive + (1.0 - e)*1.4;
      float seg = smoothstep(0.42, 0.56, abs(sin(ang*2.0)));
      st += mix(vC, vec3(1.0), 0.6)*(1.0 - smoothstep(0.2*uPx, 0.2*uPx + 0.9, abs(dpx - rr)))*seg*e*0.8; }      // 線寬與亮度都比主星的環輕一階
    col += st*uStar*vA; a = mix(a, 1.0, uStar);                                              // 星圖裡亮度只乘一次（alpha 給 1）
  }
  float vis = mix(mix(0.05, 1.0, vVis), vVis, uStar);                                        // 星盤回到過去：還沒發生的整顆熄掉
  gl_FragColor = vec4(col*vis, a);
}`;
const DUST_F = `varying vec3 vC; varying float vA; varying float vR; varying float vH;
void main(){ vec2 p = gl_PointCoord*2.0-1.0; float d = length(p); if(d>1.0) discard; gl_FragColor = vec4(vC, smoothstep(1.0,0.0,d)*vA); }`;
function pointsMat(frag, overlay) {
  // overlay＝不做深度測試：光暈的中心在展品「裡面」，照深度畫的話整圈都會被展品自己擋掉
  const m = new T.ShaderMaterial({ uniforms: { uScale: { value: 400 }, uT: { value: 0 }, uGain: { value: 1 }, uStar: { value: 0 }, uMax: { value: 4096 }, uFocus: { value: 8.6 }, uLive: { value: 1 }, uSel: { value: 0 }, uPx: { value: 1 } }, vertexShader: PT_V, fragmentShader: frag || PT_F, transparent: true, depthWrite: false, depthTest: !overlay, blending: T.AdditiveBlending });
  m.userData.w3dKeep = true; return m;
}
function dustGeo(count, rMin, rMax, seed, size, alpha) {
  const r = rng(seed), P = new Float32Array(count * 3), C = new Float32Array(count * 3), S = new Float32Array(count), A = new Float32Array(count), Z = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const u = r() * 2 - 1, th = r() * TAU, rad = rMin + (rMax - rMin) * Math.pow(r(), 0.7), s = Math.sqrt(1 - u * u);
    P.set([rad * s * Math.cos(th), rad * u, rad * s * Math.sin(th)], i * 3);
    const w = 0.75 + r() * 0.25; C.set([0.82 * w, 0.88 * w, 1.0 * w], i * 3); S[i] = size * (0.4 + r()); A[i] = alpha * (0.4 + r() * 0.6);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aColor', new T.BufferAttribute(C, 3));
  g.setAttribute('aSize', new T.BufferAttribute(S, 1)); g.setAttribute('aAlpha', new T.BufferAttribute(A, 1));
  g.setAttribute('aRing', new T.BufferAttribute(Z, 1)); g.setAttribute('aHi', new T.BufferAttribute(Z.slice(), 1));
  g.setAttribute('aVis', new T.BufferAttribute(new Float32Array(count).fill(1), 1));
  return g;
}

/* ───────────────────────── 樣式與環境 ───────────────────────── */
function injectCss() {
  if (document.getElementById('mm3d-css')) return;
  const st = document.createElement('style'); st.id = 'mm3d-css';
  // 畫布是不透明的（玻璃要有東西可以折射），上下緣用遮罩淡出，接回頁面自己的星空
  st.textContent = '.mm3d-host{position:absolute;inset:0;opacity:0;transition:opacity .7s cubic-bezier(.22,1,.36,1)}.mm3d-host.on{opacity:1}' +
    '.mm3d-host canvas{display:block;width:100%!important;height:100%!important;touch-action:none}' +
    '.mm-core .mm3d-host{-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 20%,#000 74%,transparent 100%);mask-image:linear-gradient(180deg,transparent 0,#000 20%,#000 74%,transparent 100%)}' +
    '.mm-starsv .mm3d-host{-webkit-mask-image:linear-gradient(180deg,transparent 104px,#000 218px);mask-image:linear-gradient(180deg,transparent 104px,#000 218px)}' +      // 標題（含提示那一行）佔到約 206px：星與星標要在它下面才完全浮出來
    '.mm-shelf .mm3d-host{pointer-events:none;-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 24%,#000 64%,transparent 96%);mask-image:linear-gradient(180deg,transparent 0,#000 24%,#000 64%,transparent 96%)}' +
    '.mm-stage .mm-fallback{transition:opacity .6s}.mm-stage .mm-fallback.out{opacity:0}' +
    '@media (prefers-reduced-motion:reduce){.mm3d-host{transition:none}}';
  document.head.appendChild(st);
}
function defineEnv() {
  if (W3D.env.names().indexOf('mm-space') >= 0) return;
  // 深空裡的儀器：幾道細長的冷白燈帶（玻璃球邊緣的弧形高光）、一點暖光、一大片極弱的柔光（銀環才不會整個黑掉）
  W3D.env.define('mm-space', (h) => {
    h.dome('#0e1832', '#070b16', '#03050a');
    h.panel('#dfeaff', 15, [-3.5, 8.2, 2.5], [7.5, 0.3], 0.5);
    h.panel('#cfe0ff', 10, [5.5, 6.5, -4], [5.5, 0.24], -0.6);
    h.panel('#a9c2f2', 6, [-9, 1.5, -1], [0.34, 7]);
    h.panel('#ffd9a8', 7, [8.5, -1.5, 3], [0.3, 4.5]);
    h.panel('#9db4e2', 2.4, [0, 9.6, 0], [12, 12]);
    h.panel('#4a5f96', 1.7, [0, 2, -9.6], [16, 8]);
    h.panel('#3a4a7c', 1.5, [0, 1, 9.6], [16, 8]);
    h.panel('#52669c', 1.4, [-9.6, 0, 3], [8, 12]);
    h.panel('#04060c', 1, [0, -8, 0], [40, 40]);
  });
}

/* ───────────────────────── 建立常駐場景（只做一次） ───────────────────────── */
async function build(el) {
  const mod = await import('./w3d.js');
  W3D = mod.default; T = W3D.T;
  if (!W3D.supported) throw new Error('no webgl2');
  injectCss(); defineEnv();
  const host = document.createElement('div'); host.className = 'mm3d-host'; el.appendChild(host);
  let stage;
  try { stage = W3D.stage(host, { fov: 38, near: 0.1, far: 160, bg: BG, env: 'mm-space', shadows: false, controls: false, exposure: 1.04 }); }
  catch (e) { host.remove(); throw e; }
  const R = { stage, host, mode: '', cb: {}, nodes: [], edges: [], sig: '', meshes: [], pts: null, lines: null, tr: null, step: 0, hotUntil: 0, calm: false };
  try {
    const seedMat = new T.MeshPhysicalMaterial({ color: '#f0c486', emissive: '#ffb45c', emissiveIntensity: 0.85, roughness: 0.22, metalness: 0.2, flatShading: true, clearcoat: 1, clearcoatRoughness: 0.08 });
    seedMat.userData.w3dKeep = true;
    const [core, spec] = await Promise.all([
      W3D.assets.model(MODELS + 'core.glb', { materials: { silver: { roughness: 0.3 }, silver_tick: { color: '#59627a', roughness: 0.5 }, gold_seed: seedMat } }),
      W3D.assets.model(MODELS + 'specimens.glb')
    ]);
    if (stage.disposed) throw new Error('disposed');
    assemble(R, core, spec, seedMat);
  } catch (e) { try { stage.dispose(); } catch (e2) { /* 略過 */ } host.remove(); throw e; }
  gestures(R);
  stage.add((dt, t) => frame(R, dt, t));
  // WebGL context 被瀏覽器收走（同時開太多個 3D、手機在背景記憶體吃緊）：畫布會變成空白，慣性、進場、星盤的動畫全部停住。
  // 先把疊在上面的星標與星盤藏起來（不要浮在一片空白上）；四秒內沒有自己恢復就整個重建一次，再不行才退回輕量版
  stage.on('lost', () => { host.classList.add('lost'); clearTimeout(R.lostT); R.lostT = setTimeout(() => revive(R), 4000); });
  stage.on('quality', () => applyRes(R));                        // 畫質階換了：星圖多給的解析度要照新的階重算
  stage.on('restored', () => { clearTimeout(R.lostT); host.classList.remove('lost'); if (R.ovCam) R.ovCam.rx = NaN; R.boost(); });
  return R;
}

function assemble(R, core, spec, seedMat) {
  const scene = R.stage.scene;
  const world = new T.Group(); world.name = 'mm:world'; scene.add(world); R.world = world;
  // ── 核心儀器：玻璃球＋記憶的核＋三道萬向節的環。整組縮成 0.8，把外面的空間留給展品 ──
  const app = new T.Group(); app.name = 'mm:apparatus'; app.scale.setScalar(0.8); world.add(app); R.app = app;
  // 玻璃球是「薄殼」的折射率：太像實心玻璃的話，裡面那顆核會被放大到塞滿整顆球，看起來像一顆珍珠
  // depthWrite 關掉：球裡面的光粒、光暈是半透明的，要排在玻璃之後畫才看得到。
  // 穿透材質「看不到」其他穿透材質（three.js 的限制），所以玻璃再疊一點透明度：繞到球後面的玻璃展品才不會整顆消失
  const glassMat = () => {
    // 只畫正面、不開色散：這顆球佔的畫面最大，正反兩面＋色散（每個像素取樣三次）會讓整個場景慢一倍以上
    const m = W3D.mat.opticalGlass({ variant: 'clear', tint: '#dfeaff', thickness: 0.32, ior: 1.2, dispersion: 0, sparkle: 0.12, depthWrite: false, side: T.FrontSide });
    m.userData.w3dKeep = true;                                   // 畫質切換時自己重做（見下面的 onQuality），引擎不要自動換
    if (m.transmission > 0) { m.transparent = true; m.opacity = 0.8; }
    m.userData.mmOp = m.opacity;
    return m;
  };
  const glass = new T.Mesh(new T.SphereGeometry(1.18, 96, 64), glassMat()); glass.name = 'mm:glass'; glass.renderOrder = 2; app.add(glass); R.glass = glass;
  glass.userData.onQuality = () => { const old = glass.material; glass.material = glassMat(); old.dispose(); };
  // 邊緣一圈很淡的菲涅耳亮線：深色背景上玻璃球的輪廓才清楚
  const rimMat = new T.ShaderMaterial({
    uniforms: { uK: { value: 1 }, uC: { value: new T.Color('#bcd4ff') } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vV = normalize( - mv.xyz ); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uK; uniform vec3 uC; varying vec3 vN; varying vec3 vV; void main(){ float f = pow( 1.0 - max( dot( normalize( vN ), normalize( vV ) ), 0.0 ), 3.2 ); gl_FragColor = vec4( uC * f * 0.55 * uK, f * uK ); }'
  });
  rimMat.userData.w3dKeep = true;
  const rim = new T.Mesh(new T.SphereGeometry(1.185, 64, 40), rimMat); rim.name = 'mm:rim'; rim.renderOrder = 3; rim.userData.noPick = true; app.add(rim); R.rim = rim;
  const take = (name) => { const o = core.getObjectByName(name); if (!o) throw new Error('core.glb 少了 ' + name); return o; };
  const seed = take('seed'); seed.traverse((o) => { if (o.isMesh) { o.material = seedMat; o.castShadow = false; } }); app.add(seed); R.seed = seed; R.seedMat = seedMat;
  // 萬向節：外環固定一個傾角並慢慢進動；中環繞外環的軸銷（X）轉；內環繞中環的軸銷（Blender 的 Y＝這裡的 Z）轉
  const ro = take('ring_outer'), rm = take('ring_mid'), ri = take('ring_inner');
  [ro, rm, ri].forEach((o) => o.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; } }));
  ro.rotation.set(1.12, 0, 0.2); app.add(ro); ro.add(rm); rm.add(ri); rm.rotation.x = 0.9; ri.rotation.z = 1.1;
  R.rings = [ro, rm, ri];
  const glow = W3D.fx.halo('#ffd2a0', 2.3, 0.3); glow.renderOrder = 3; app.add(glow); R.glow = glow;
  const inner = new T.Points(dustGeo(Math.round(120 + 160 * W3D.Q.density), 0.42, 1.05, 7, 5.5, 0.6), pointsMat(DUST_F)); inner.name = 'mm:dust'; inner.renderOrder = 3; inner.frustumCulled = false; app.add(inner); R.inner = inner;
  const lamp = new T.PointLight('#ffc78a', 5, 7, 2); app.add(lamp); R.lamp = lamp;
  // ── 環境：遠方的星塵、兩盞燈 ──
  const far = new T.Points(dustGeo(Math.round(260 + 440 * W3D.Q.density), 9, 26, 3, 5, 0.55), pointsMat(DUST_F)); far.name = 'mm:far'; far.frustumCulled = false; scene.add(far); R.far = far;
  scene.add(W3D.light.key({ pos: [-4, 6, 5], color: '#dfeaff', intensity: 1.5, shadow: false }), W3D.light.fill({ sky: '#8fa8d8', ground: '#05070c', intensity: 0.35 }));
  // ── 六種展品：幾何來自 Blender，材質用引擎的（玻璃是真的穿透，低畫質自動換便宜版）──
  const geo = {};
  MAT_KEYS.concat('amber_leaf').forEach((k) => { const o = spec.getObjectByName('spec_' + k); if (!o) throw new Error('specimens.glb 少了 spec_' + k); let m = null; o.traverse((x) => { if (x.isMesh && !m) m = x; }); geo[k] = m.geometry; });
  R.geo = geo;
  R.mats = {
    // 展品都是封閉的實心形狀，只畫正面就夠；色散只留給三稜鏡
    crystal: () => W3D.mat.opticalGlass({ variant: 'clear', tint: '#e6f1ff', thickness: 0.5, ior: 1.52, dispersion: 0, emissive: '#9ec2ff', emissiveIntensity: 0.14, side: T.FrontSide }),
    amber: () => W3D.mat.opticalGlass({ variant: 'clear', tint: '#f2a035', thickness: 1.1, ior: 1.54, dispersion: 0, emissive: '#ff9a2e', emissiveIntensity: 0.3, side: T.FrontSide }),
    iris: () => W3D.mat.opticalGlass({ variant: 'coated', tint: '#f0e6ff', thickness: 0.6, ior: 1.6, emissive: '#c79cff', emissiveIntensity: 0.16, side: T.FrontSide }),
    fog: () => W3D.mat.frostedGlass({ tint: '#e6eef7', roughness: 0.62, emissive: '#aebfd6', emissiveIntensity: 0.3, side: T.FrontSide }),      // 霧面玻璃透過去是暗的背景，要自己帶一點乳白的亮度
    film: () => W3D.mat.opticalGlass({ variant: 'clear', tint: '#a8743f', thickness: 0.3, ior: 1.48, dispersion: 0, sparkle: 0.2, emissive: '#b97c40', emissiveIntensity: 0.14, side: T.FrontSide }),
    obsidian: () => W3D.mat.lacquer({ color: '#0d0e14' }),
    amber_leaf: () => { const m = new T.MeshStandardMaterial({ color: '#2b1d0c', roughness: 0.85, side: T.DoubleSide }); return m; }
  };
  R.layer = new T.Group(); R.layer.name = 'mm:nodes'; world.add(R.layer);
  // ── 星圖的佈景：粒子星系＋一層星雲、近處的星塵、正中央的雙星；一顆暗色的小行星掛在鏡頭上（不跟著星系轉）──
  R.deco = new T.Group(); R.deco.name = 'mm:deco'; R.deco.visible = false; world.add(R.deco);
  R.near = new T.Points(dustGeo(Math.round(120 + 200 * W3D.Q.density), 3.4, 9, 19, 3.0, 0.6), pointsMat(DUST_F)); R.near.frustumCulled = false; R.deco.add(R.near);
  // 直式手機左右窄：星系在 x 方向壓扁。壓扁的是外面這一層、裡面自己轉，所以不管轉到哪個角度旋臂都留在畫面裡
  R.gxWrap = new T.Group(); R.gxWrap.scale.set(GX_SQUASH, 1, 1); R.deco.add(R.gxWrap);
  R.galaxy = galaxyPoints(GX_COUNT[W3D.Q.tier] || GX_COUNT.mid); R.gxWrap.add(R.galaxy);
  R.nebula = nebulaMesh(); R.galaxy.add(R.nebula);
  R.binary = binaryStars(); R.deco.add(R.binary);
  scene.add(R.stage.camera);
  R.sky = new T.Group(); R.sky.name = 'mm:sky'; R.sky.visible = false; R.stage.camera.add(R.sky);
  // 行星：一顆暗的球，只有朝著星系中心的那一側有一彎受光面與一道邊緣光
  const planetTex = W3D.assets.canvasTex('mm-planet4', 256, 256, (x) => {
    x.clearRect(0, 0, 256, 256);
    // 球體：光從左上來（貼圖會轉到朝著星系中心），只有邊上一彎是亮的，其餘沉在比夜空稍亮一點的暗裡——要看得出是一顆球，不是一個洞
    let g = x.createRadialGradient(24, 24, 36, 24, 24, 236); g.addColorStop(0, '#8292c2'); g.addColorStop(0.2, '#48557f'); g.addColorStop(0.42, '#1a213a'); g.addColorStop(0.7, '#0b0f1c'); g.addColorStop(1, '#080b15');
    x.fillStyle = g; x.beginPath(); x.arc(128, 128, 120, 0, TAU); x.fill();
    g = x.createLinearGradient(20, 160, 170, 16); g.addColorStop(0, 'rgba(200,216,255,0)'); g.addColorStop(0.5, 'rgba(206,220,255,.9)'); g.addColorStop(1, 'rgba(200,216,255,0)');
    x.strokeStyle = g; x.lineWidth = 2; x.beginPath(); x.arc(128, 128, 119, Math.PI * 0.94, Math.PI * 1.66); x.stroke();
  }, { repeat: false });
  // [左右, 上下（畫面的比例，中心是 0）, 大小, 視差]：只留一顆小的，貼著左邊緣、避開各分類主星的位置
  R.planets = [[-0.9, 0.12, 0.13, 1.0]].map(([fx, fy, sc, par]) => {
    const sp = new T.Sprite(new T.SpriteMaterial({ map: planetTex, transparent: true, opacity: 0, depthWrite: false, depthTest: false })); sp.material.userData.w3dKeep = true;
    sp.userData = { fx, fy, sc, par, noPick: true }; sp.renderOrder = 0; R.sky.add(sp); return sp;
  });
  // ── 材質展台（記憶展廳用）：六種材質各一顆。pose＝擺出最好看的角度，外層慢慢自轉 ──
  const shelf = new T.Group(); shelf.name = 'mm:shelf'; shelf.visible = false; scene.add(shelf); R.shelf = shelf;
  const POSE = { crystal: [0.18, 0, 0.3], amber: [0.1, 0, -0.12], iris: [0.5, 0.5, 0.2], fog: [1.0, 0, 0.2], film: [1.45, 0, 0.12], obsidian: [1.05, 0.4, 0.1] };
  const HALO = { crystal: '#a9c8ff', amber: '#ffb45c', iris: '#c9a6ff', fog: '#b7c9de', film: '#d19a62', obsidian: '#8fa0c4' };
  R.shelfItems = MAT_KEYS.map((k) => {
    const g = new T.Group(), pose = new T.Group(); pose.rotation.set(POSE[k][0], POSE[k][1], POSE[k][2]); g.add(pose);
    pose.add(new T.Mesh(geo[k], R.mats[k]()));
    if (k === 'amber') pose.add(new T.Mesh(geo.amber_leaf, R.mats.amber_leaf()));
    const halo = W3D.fx.halo(HALO[k], 1.7, 0.2); halo.material.depthTest = false; halo.renderOrder = 4; g.add(halo);
    shelf.add(g);
    return { k, g, halo, s: 0, y: 0, a: 0 };
  });
  // 新記憶飛進來時用的那一顆
  const fly = new T.Mesh(geo.crystal, R.mats.crystal()); fly.visible = false; fly.scale.setScalar(0.26); scene.add(fly);
  const flyGlow = W3D.fx.halo('#ffe2b0', 0.9, 0.7); fly.add(flyGlow); R.flyMesh = fly;
  R.st = { rx: 0.18, ry: 0, vx: 0, vy: 0, dist: 8.2, minD: 6, maxD: 10, hi: -1, sel: -1, pulse: 0, fly: null, touched: false, k: 0, kTo: 0, enter: 0, tilted: false };
  R.tCut = Infinity; R.bg0 = new T.Color(BG); R.bg1 = new T.Color(BG_STARS); R.bgK = 0;
  R.cam = { fov: 38, y: 0.35, look: 0.1, wy: 0.35 };
}

/* ───────────────────────── 資料 → 展品 ───────────────────────── */
function setGraph(R, graph, mode, instant) {
  const old = new Map(R.nodes.map((n) => [n.id, n])), selId = R.st.sel >= 0 && R.nodes[R.st.sel] ? R.nodes[R.st.sel].id : null, now = Date.now();
  const gal = mode === 'core' ? null : galaxyLayout(graph.nodes.map((nd) => ({ cat: nd.cat || 'talk', size: nd.size || 1, at: timeOf(nd.at, now), color: new T.Color(nd.color || '#a1bfdf') })));
  const layout = gal ? gal.P : coreLayout(graph.nodes);
  R.sys = gal ? gal.sys : null; R.cats = graph.cats || R.cats || []; R.days = Math.min(+graph.days || 0, T_SPAN / DAY); R.builtDay = dayStart(now);
  const tmpQ = new T.Quaternion(), e3 = new T.Euler();
  R.nodes = graph.nodes.map((nd, i) => {
    const o = old.get(nd.id), r = rng(hash(nd.id) ^ 0x9e37), size = nd.size || 1;
    // sure＝記得多清楚：1 你確認或自己寫的、0.5 從對話推測、0 等你同意。核心模式的「虛線外圈」（推測而且不重要、或等同意）從它推回來
    const sure = nd.sure == null ? 1 : +nd.sure, vague = sure <= 0 || (sure < 1 && size <= 0.85);
    const n = {
      id: nd.id, mat: MAT_KEYS.indexOf(nd.mat) >= 0 ? nd.mat : nd.glass ? 'obsidian' : nd.gold ? 'amber' : vague ? 'fog' : 'crystal',
      size, color: new T.Color(nd.color || '#a1bfdf'), sure, alpha: sure >= 1 || nd.gold ? 1 : 0.72, ring: nd.glass ? 3 : nd.gold ? 1 : vague ? 2 : 0,
      live: !nd.glass && sure > 0,                                 // 算進「幾段記憶」的：不含封存與等你同意的（和標題的數字同一個算法）
      pos: o ? o.pos : new T.Vector3(), from: new T.Vector3(), to: new T.Vector3(layout[i][0], layout[i][1], layout[i][2]),
      k: o ? o.k : 0, k0: o ? o.k : 0, quat: o ? o.quat : tmpQ.setFromEuler(e3.set(r() * TAU, r() * TAU, r() * TAU)).clone(),
      axis: new T.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), spin: (0.12 + r() * 0.3) * (r() < 0.5 ? -1 : 1), delay: o ? 0 : 0.1 + (i % 28) / 27 * 0.35, hi: 0, im: null, at: 0,      // delay 最多 0.45 秒：過場結束時每一顆都要剛好飛到（再晚的會在最後一幀跳過去）
      cat: nd.cat || 'talk', when: timeOf(nd.at, now), ds: gal ? gal.DS[i] : 1, hits: +nd.hits || 0, mu: 0, vis: o ? o.vis : 1, on: true, fl: 0, sl: 0, lit: 0, lk: false,      // on＝星盤指的那一天它已經發生了；fl＝剛亮起來的那一下；sl＝被選中的程度；lit／lk＝和選中的那顆有關聯
      ig: o && o.sure <= 0 && sure > 0 && gal && !W3D.reduced ? 1e-4 : 0      // 剛被同意保存：在星圖上「點亮」一次（0＝沒有在播，其餘是進度 0…1）
    };
    n.from.copy(n.pos); return n;
  });
  // 星塵的濃淡跟著記憶的數量：只有一兩段記憶時，一顆星對著一整條亮帶會失衡（星塵是兩個人一天一天養出來的，二十幾段之後才是全亮）
  R.gxN = clamp(0.55 + 0.45 * R.nodes.filter((n) => n.live).length / 24, 0.55, 1);
  // 「同分類依時間相連」的星座線（第四個值 1）不畫：那件事軌道的弧自己說了
  R.edges = graph.edges.filter((e) => R.nodes[e[0]] && R.nodes[e[1]] && e[3] !== 1);
  // 每顆星和誰有關聯（權重高的在前）：選中一顆星時只畫它自己的那幾條線
  R.adj = R.nodes.map(() => []);
  R.edges.forEach((e) => { R.adj[e[0]].push([e[1], e[2] || 0]); R.adj[e[1]].push([e[0], e[2] || 0]); });
  // 同一天記下的幾段也算有關聯（那一夜的事）：內容相近的排前面，再來是同一天裡時間最近的
  const byDay = new Map(); R.nodes.forEach((n, i) => { if (!(n.when > 0)) return; const k = dayStart(n.when); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(i); });
  // 每顆只和同一天裡時間最近的幾段相連（前後各四段）：匯入的資料可能幾百段都在同一天，兩兩相連會算到卡住，而且畫的時候最多也只畫 MAXL 條
  const has = R.adj.map((a) => new Set(a.map((x) => x[0])));
  byDay.forEach((ix) => {
    if (ix.length < 2) return; ix.sort((a, b) => R.nodes[a].when - R.nodes[b].when);
    for (let p = 0; p < ix.length; p++) for (let q = Math.max(0, p - 4); q <= Math.min(ix.length - 1, p + 4); q++) {
      const i = ix[p], j = ix[q]; if (q === p || has[i].has(j)) continue;
      has[i].add(j); R.adj[i].push([j, 0.1 - Math.abs(R.nodes[i].when - R.nodes[j].when) / DAY * 0.1]);
    }
  });
  R.adj.forEach((a) => a.sort((x, y) => y[1] - x[1]));
  // 資料換了：選取跟著 id 走；那一段不在了就取消
  const sel = selId == null ? -1 : R.nodes.findIndex((n) => n.id === selId);
  R.st.sel = -1; R.st.hi = -1; R.museI = -1; if (R.muse) { R.muse.i = -1; R.muse.prev = -1; R.muse.last.length = 0; }
  R.sig = sig(graph);
  R.tr = { t: instant || W3D.reduced ? 1 : 0, dur: 1.25 };
  rebuild(R);
  // 資料重建一定是跟著頁面重畫來的（落款與展籤是新的 DOM）：選取接回去之後要再說一次，不然星是選中的、展籤卻不見了
  if (sel >= 0 && gal) select(R, sel, true);
  if (selId != null && R.cb.sel) R.cb.sel(R.st.sel >= 0 ? R.nodes[R.st.sel].id : null);
}
function clearLayer(R) {
  R.meshes.forEach((m) => { R.layer.remove(m); m.material.dispose(); m.dispose(); });
  R.meshes = [];
  [R.pts, R.lines, R.sysLines, R.dayRing].forEach((o) => { if (o) { if (o.parent) o.parent.remove(o); o.geometry.dispose(); o.material.dispose(); } });
  R.pts = null; R.lines = null; R.sysLines = null; R.dayRing = null;
}
function rebuild(R) {
  clearLayer(R);
  const n = R.nodes.length;
  if (!n) { buildOverlay(R); return; }                        // 一段記憶都沒有：星圖還是有雙星、主星的位置與星盤
  // 每種材質一個 InstancedMesh：幾百段記憶也只有七、八個 draw call
  const by = {}; R.nodes.forEach((nd, i) => { (by[nd.mat] = by[nd.mat] || []).push(i); });
  Object.keys(by).forEach((k) => {
    const add = (key) => { const im = new T.InstancedMesh(R.geo[key], R.mats[key](), by[k].length); im.name = 'mm:spec:' + key; im.frustumCulled = false; im.userData.idx = by[k]; im.userData.noPick = true; R.layer.add(im); R.meshes.push(im); return im; };
    const im = add(k); by[k].forEach((ni, slot) => { R.nodes[ni].im = im; R.nodes[ni].at = slot; });
    if (k === 'amber') add('amber_leaf');
  });
  // 光暈／記憶星：一個 Points
  const g = new T.BufferGeometry(), P = new Float32Array(n * 3), C = new Float32Array(n * 3), Sz = new Float32Array(n), A = new Float32Array(n), Rg = new Float32Array(n), Su = new Float32Array(n);
  R.nodes.forEach((nd, i) => { C.set([nd.color.r, nd.color.g, nd.color.b], i * 3); Sz[i] = nd.size * nd.ds; A[i] = nd.alpha; Rg[i] = nd.ring; Su[i] = nd.sure; });
  g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aColor', new T.BufferAttribute(C, 3)); g.setAttribute('aSize', new T.BufferAttribute(Sz, 1));
  g.setAttribute('aAlpha', new T.BufferAttribute(A, 1)); g.setAttribute('aRing', new T.BufferAttribute(Rg, 1)); g.setAttribute('aSure', new T.BufferAttribute(Su, 1));
  g.setAttribute('aHi', new T.BufferAttribute(new Float32Array(n), 1)); g.setAttribute('aIg', new T.BufferAttribute(new Float32Array(n), 1)); g.setAttribute('aVis', new T.BufferAttribute(new Float32Array(n).fill(1), 1));
  g.setAttribute('aSel', new T.BufferAttribute(new Float32Array(n), 1)); g.setAttribute('aLit', new T.BufferAttribute(new Float32Array(n), 1));
  R.pts = new T.Points(g, pointsMat(null, true)); R.pts.name = 'mm:halos'; R.pts.frustumCulled = false; R.pts.renderOrder = 4; R.layer.add(R.pts);
  if (R.sys && n > 1) {
    // 星圖一律建立（就算整份資料沒有內容相近的連線，同一天記下的幾段還是要連得起來）。
    // 關聯線平常不畫（在星系裡它只是雜訊）：只在選中一顆星時，把它自己的那幾條一條一條畫過去。
    // 幾何只配置一次（最多 MAXL 條、每條 SEG 小段），選中時才把位置與顏色寫進去
    const N = MAXL * SEG * 2, lg = new T.BufferGeometry(), AT = new Float32Array(N), AO = new Float32Array(N);
    for (let l = 0; l < MAXL; l++) for (let q = 0; q < SEG; q++) for (let v = 0; v < 2; v++) { const o = (l * SEG + q) * 2 + v; AT[o] = (q + v) / SEG; AO[o] = l; }
    lg.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 3), 3)); lg.setAttribute('aCol', new T.BufferAttribute(new Float32Array(N * 3), 3));
    lg.setAttribute('aT', new T.BufferAttribute(AT, 1)); lg.setAttribute('aOrd', new T.BufferAttribute(AO, 1)); lg.setDrawRange(0, 0);
    const lm = new T.ShaderMaterial({ uniforms: { uP: { value: 0 }, uK: { value: 0 } }, vertexShader: LINK_V, fragmentShader: LINK_F, transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending }); lm.userData.w3dKeep = true;
    lm.opacity = 0;                                                // 這一層的底亮度（跟著進星圖淡入），著色器的 uK＝它 × 選取的程度
    R.lines = new T.LineSegments(lg, lm); R.lines.name = 'mm:links'; R.lines.frustumCulled = false; R.lines.renderOrder = 3; R.lines.visible = false; R.lines.userData.noPick = true; R.layer.add(R.lines);
  }
  buildSystems(R); buildOverlay(R);
}
/* ───────────────────────── 星圖：軌道、主星標記與時間星盤 ───────────────────────── */
// 軌道是還沒畫完的弧：實線只畫到這一圈最新的那一顆，之後是幾乎看不見的細點線。
// 每個頂點帶著 aDay（這個角度對應距 t0 幾天；最新那顆之後填 FUTURE）與 aArc（沿弧的長度，點線用）；
// 星盤往回轉時只動一個 uniform（uCut＝星盤指的那一天），弧線就倒著收回去，筆尖微亮。不重建幾何
const FUTURE = 1e6;
const ORB_V = 'attribute vec3 aCol; attribute float aDay; attribute float aArc; varying vec3 vC; varying float vDay; varying float vArc; void main(){ vC = aCol; vDay = aDay; vArc = aArc; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
const ORB_F = `uniform float uCut; uniform float uK; varying vec3 vC; varying float vDay; varying float vArc;
void main(){ float on = step( vDay, uCut );
  float dots = step( 0.84, fract( vArc * 14.0 ) ) * 0.26;      // 還沒發生的那一段：稀而淡的細點，縮小了也不會連成一條線
  float head = on * ( 1.0 - smoothstep( 0.0, 6.0, uCut - vDay ) ) * step( uCut, 4.0e5 );
  gl_FragColor = vec4( vC * mix( dots, 1.0 + head * 2.2, on ) * uK, 1.0 ); }`;
function buildSystems(R) {
  if (!R.sys) return;
  const pos = [], col = [], day = [], arc = [], c = new T.Color(), white = new T.Color('#dfe8ff');
  const times = R.nodes.map((n) => n.when).filter((t) => t > 0); R.t0 = times.length ? Math.min.apply(null, times) : Date.now();
  const dayOf = (t) => (t > 0 ? (t - R.t0) / DAY : 0);
  const seg = (x0, z0, x1, z1, k0, k1, d0, d1, s0, s1) => { pos.push(x0, 0, z0, x1, 0, z1); col.push(c.r * k0, c.g * k0, c.b * k0, c.r * k1, c.g * k1, c.b * k1); day.push(d0, d1); arc.push(s0, s1); };
  Object.keys(R.sys).forEach((k) => {
    const sy = R.sys[k], cx = sy.c.x, cz = sy.c.z;
    sy.rings.forEach((rg, i) => {
      c.copy(white).lerp(sy.color, 0.25);                       // 只染一點分類色：顏色留給星標與引線
      const base = i ? 0.2 : 0.3, n = rg.ang.length, first = rg.ang[0], last = rg.ang[n - 1], end = rg.a0 + ARC, rad = rg.r;
      // 每 4° 一小段；每顆星的位置另外切一刀，「畫到哪一顆」的交界才會剛好落在星上
      const cuts = rg.ang.slice(); for (let a = rg.a0; a < end - 1e-4; a += 0.07) cuts.push(a); cuts.push(end); cuts.sort((a, b) => a - b);
      const dAt = (a) => {
        if (a <= first + 1e-6) return dayOf(rg.at[0]);
        for (let q = 1; q < n; q++) if (a <= rg.ang[q] + 1e-6) { const d0 = dayOf(rg.at[q - 1]), d1 = dayOf(rg.at[q]); return d0 + (d1 - d0) * (a - rg.ang[q - 1]) / (rg.ang[q] - rg.ang[q - 1]); }
        return FUTURE;
      };
      // 一筆畫出來的線：起筆從無到有，越接近最新的那一顆越實；最後那一小段再亮一點——筆尖停在最新的一段記憶上
      const kAt = (a) => base * clamp((a - rg.a0) / (first - rg.a0), 0, 1) * (0.35 + 0.65 * (a - rg.a0) / (last - rg.a0)) * (1 + 0.5 * clamp(1 - (last - a) / 0.2, 0, 1));
      for (let q = 1; q < cuts.length; q++) {
        const a = cuts[q - 1], b = cuts[q]; if (b - a < 1e-5) continue;
        const fut = (a + b) / 2 > last;
        seg(cx + Math.cos(a) * rad, cz + Math.sin(a) * rad, cx + Math.cos(b) * rad, cz + Math.sin(b) * rad, fut ? base : kAt(a), fut ? base : kAt(b), fut ? FUTURE : dAt(a), fut ? FUTURE : dAt(b), a * rad, b * rad);
      }
    });
    // 每顆主星自己的軌道：以星系中心（雙星）為圓心、穿過主星的一段弧，兩端淡出。它把各分類和中心連起來（取代從中心拉出去的放射線）
    if (k !== 'core') {
      const rad = Math.hypot(cx, cz), a0 = Math.atan2(cz, cx), span = clamp(2.0 / rad, 0.5, 1.3), N = 72, own = sy.R + 0.07;
      c.copy(white);
      const kO = (t) => { const a = a0 + (t - 0.5) * span, dx = Math.cos(a) * rad - cx, dz = Math.sin(a) * rad - cz; return Math.pow(Math.sin(Math.PI * t), 1.2) * 0.16 * clamp((Math.hypot(dx, dz) - own) / 0.16, 0, 1); };      // 進到這一系自己的軌道裡面就不畫，免得和弧打架
      for (let q = 0; q < N; q++) {
        const t0 = q / N, t1 = (q + 1) / N, b0 = a0 + (t0 - 0.5) * span, b1 = a0 + (t1 - 0.5) * span;
        seg(Math.cos(b0) * rad, Math.sin(b0) * rad, Math.cos(b1) * rad, Math.sin(b1) * rad, kO(t0), kO(t1), -1e4, -1e4, 0, 0);
      }
    }
  });
  if (!pos.length) return;
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aCol', new T.Float32BufferAttribute(col, 3));
  g.setAttribute('aDay', new T.Float32BufferAttribute(day, 1)); g.setAttribute('aArc', new T.Float32BufferAttribute(arc, 1));
  const lm = new T.ShaderMaterial({ uniforms: { uCut: { value: FUTURE * 0.5 }, uK: { value: 0 } }, vertexShader: ORB_V, fragmentShader: ORB_F, transparent: true, depthWrite: false, blending: T.AdditiveBlending }); lm.userData.w3dKeep = true;
  R.sysLines = new T.LineSegments(g, lm); R.sysLines.name = 'mm:orbits'; R.sysLines.frustumCulled = false; R.sysLines.renderOrder = 2; R.sysLines.userData.noPick = true; R.layer.add(R.sysLines);
}
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const MONTH_ZH = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'], YEAR_ZH = ['一', '兩', '三', '四', '五', '六', '七', '八', '九', '十'];
// 星盤：一顆明顯的圓頂。一天 0.45°（一個月約 71px 的弧長），畫面裡看得到前後約三個月
const DAY = 86400000, DEG_PER_DAY = 0.45, DIAL_R = 300, DIAL_TOP = 44, DIAL_H = 188, PTR_R = 3.6;
const dayStart = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const pad2 = (n) => (n < 10 ? '0' : '') + n;
// 疊在畫面上的那一層（DOM）：每顆主星的星標、引線與名字；底部的時間星盤。樣式在 memory-galaxy.css（.mm-gx…）
// 星標（.mk）跟著遠近縮放；名字（.lb）不縮放——文字被縮放會發糊，而且同一層級的名字不該忽大忽小
const SAFE = { top: 208, bottom: 158, side: 14 };                      // 名字可以放的範圍：標題（含提示那一行）下緣到星盤圓弧上方，左右各留 14px（和圖例鈕、「回到現在」同一條邊）
const SIGN = { right: 16, bottom: 162, w: 176, h: 62, card: 120 };              // 右下角的落款／展籤（位置與 memory-galaxy.css 的 .mm-gx-sign 一致）：名字要避開
const LB = { ux: 0.7, run: 12, gap: 6, name: 16, up: 30, down: 22, max: 104 };   // 引線：每往上（下）1px 往旁邊走 ux px，轉平之後再走 run px；圓點到名字留 gap
let gxUid = 0;
// 星標：極細的十字（中間亮、兩端淡出）、16 道放射短刻度、一圈實線、一圈細點、四個斜向小刻度、中間一顆小亮點。
// 核心記憶的星標中間留空：那裡是 3D 裡互繞的雙星
function markerSvg(core) {
  const id = 'mmgx' + (++gxUid), L = core ? 56 : 40, H = core ? 64 : 46, g = core ? 27 : 0;      // 十字只比外圈長一點：它是星標的一部分，不是橫過半個畫面的準線
  const grad = (ax, len) => '<linearGradient id="' + id + ax + '" gradientUnits="userSpaceOnUse" ' + (ax === 'x' ? 'x1="' + -len + '" y1="0" x2="' + len + '" y2="0"' : 'x1="0" y1="' + -len + '" x2="0" y2="' + len + '"') + '><stop offset="0" class="s0"/><stop offset=".34" class="s1"/><stop offset=".5" class="s2"/><stop offset=".66" class="s1"/><stop offset="1" class="s0"/></linearGradient>';
  const cross = g
    ? '<path class="cx" stroke="url(#' + id + 'x)" d="M' + -L + ' 0H' + -g + 'M' + g + ' 0H' + L + '"/><path class="cx" stroke="url(#' + id + 'y)" d="M0 ' + -H + 'V' + -g + 'M0 ' + g + 'V' + H + '"/>'
    : '<path class="cx" stroke="url(#' + id + 'x)" d="M' + -L + ' 0H' + L + '"/><path class="cx" stroke="url(#' + id + 'y)" d="M0 ' + -H + 'V' + H + '"/>';
  return '<svg class="rt" viewBox="-100 -100 200 200" width="200" height="200" aria-hidden="true"><defs>' + grad('x', L) + grad('y', H) + '</defs>' + cross +
    (core ? '<circle class="r1" r="15.5"/><circle class="r2 b" r="21.5"/><path class="dg" d="M18.6 18.6l3.2 3.2M-18.6 18.6l-3.2 3.2M18.6-18.6l3.2-3.2M-18.6-18.6l-3.2-3.2"/>'
      : '<circle class="tk" r="6.4"/><circle class="r1" r="9.6"/><circle class="r2" r="15"/><path class="dg" d="M12.9 12.9l3.2 3.2M-12.9 12.9l-3.2 3.2M12.9-12.9l3.2-3.2M-12.9-12.9l-3.2-3.2"/><circle class="dot" r="1.7"/>') + '</svg>';
}
function buildOverlay(R) {
  if (R.ov) { R.ov.remove(); R.ov = null; }
  R.anchors = []; R.ovOn = false; R.lbSettled = false;
  if (!R.sys) return;
  const ov = document.createElement('div'); ov.className = 'mm-gx'; R.ov = ov;
  const info = {}; (R.cats || []).forEach((c) => { info[c.k] = c; });
  const list = Object.keys(R.sys); if (list.indexOf('core') < 0) list.unshift('core');
  const white = new T.Color('#ffffff'), tc = new T.Color();
  list.forEach((k) => {
    const sy = R.sys[k], ci = info[k] || { zh: k, en: '' }, el = document.createElement('div'), core = k === 'core';
    // 顏色在這裡算好寫成變數（舊版 Safari 沒有 color-mix）：--c 分類色、--c2 線用的（往白偏一點）、--cg 光暈（帶透明度）
    if (sy) tc.copy(sy.color); else tc.set(ci.c || '#E8D1A4');
    const hex = tc.getHexString(), n = R.nodes.filter((x) => x.cat === k && x.live).length;
    el.className = 'mm-gx-a' + (core ? ' core' : '');
    el.style.setProperty('--c', '#' + hex); el.style.setProperty('--c2', '#' + tc.lerp(white, 0.22).getHexString()); el.style.setProperty('--cg', '#' + hex + '70');
    el.style.setProperty('--g', clamp(0.5 + n / 16, 0.5, 1).toFixed(2));      // 光暈跟著數量：只有一兩段的分類淡一些
    el.innerHTML = '<div class="mk">' + (core ? '' : '<i class="gl"></i>') + markerSvg(core) + '</div>' +
      (sy ? '<div class="lb"><svg class="ld" viewBox="-130 -130 260 260" width="260" height="260" aria-hidden="true"><path d="M0 0"/><circle r="1.6"/></svg><div class="tx"><b>' + esc(ci.zh) + '</b><span class="n">' + n + '</span>' + (ci.en ? '<em>' + esc(ci.en) + '</em>' : '') + '</div></div>' : '');
    ov.appendChild(el);
    const lb = el.querySelector('.lb');
    R.anchors.push({
      k, el, mk: el.firstChild, lb, ld: lb && lb.querySelector('path'), dot: lb && lb.querySelector('circle'), tx: lb && lb.querySelector('.tx'), nEl: el.querySelector('.n'),
      pos: sy ? sy.c : new T.Vector3(), rad: sy ? sy.R : 0, n, shown: n, want: n,
      x: 0, y: 0, sc: 1, rx: 0, ry: 0, lw: 0, lh: 0, q: -1, qTo: -1, oy: 0, swAt: 0, key: -1, tf: '', s3: '', op: '', x0: 0, y0: 0, x1: 0, y1: 0
    });
  });
  // 擺名字的順序：核心記憶先選位置，再來是數量多的
  R.lbOrder = R.anchors.map((a, i) => i).filter((i) => R.anchors[i].lb).sort((i, j) => (R.anchors[j].k === 'core') - (R.anchors[i].k === 'core') || R.anchors[j].n - R.anchors[i].n);
  R.ovCam = { rx: NaN, ry: 0, z: 0, wy: 0, fov: 0, w: 0, h: 0 };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (R.ov === ov) { R.anchors.forEach((a) => { a.lw = 0; }); R.ovCam.rx = NaN; R.lbSettled = false; } });      // 字型晚到：名字的寬度要重量，位置也重新自由選一次（不然會被用備用字型量出來的那一次鎖住）
  buildDial(R, ov);
  R.dayRing = dayRing(R.dial, R.nodes); R.deco.add(R.dayRing);
  // 資料重建時鏡頭可能還靠在某一系上：那一系還在就把退暗重新套上，不在了（換了資料）就回到全景
  const st = R.st; if (st.focusK && !R.sys[st.focusK]) { st.focusK = null; if (st.distBack) { st.dist = st.distBack; st.distBack = 0; } }
  applyFocus(R); ov.classList.toggle('sel', st.sel >= 0);
  R.host.appendChild(ov);
}
/* ───────────────────────── 時間星盤 ───────────────────────── */
// 星盤量的不是月份，是兩個人相處的日子：圓弧外側刻的是「初見」、第 100／200／300 天與週年，內側才是月曆。
// 往右轉＝回到過去：還沒發生的記憶熄掉、弧線收回去、相識之環跟著轉；轉回最右邊＝今天。
// 手感全部由 JS 推（frameDial）：放手有慣性、到頭有橡皮筋、靠近今天會被吸回去；記憶的小點經過指針時，指針的小圓環彈一下
const rubber = (x, max) => (1 - 1 / (x * 0.55 / max + 1)) * max;
function buildDial(R, ov) {
  const now = Date.now(), timed = R.nodes.filter((n) => n.live && n.when > 0).sort((a, b) => a.when - b.when);
  const t1 = now, first = timed.length ? timed[0].when : t1;      // 「今天」永遠是真的今天（記憶的時間在 setGraph 已經夾在現在以前）
  // 曆元＝初見那天的零點。相識天數由 memory.js 傳進來；沒有的話從第一段記憶算起
  const days = R.days > 0 ? R.days : Math.round((dayStart(t1) - dayStart(first)) / DAY) + 1, ep = dayStart(t1) - (days - 1) * DAY, t0 = Math.min(first, ep);
  const D = R.dial = { t0, t1, ep, days, t: clamp(R.tCut === Infinity ? t1 : R.tCut, t0, t1), times: timed.map((n) => n.when), who: [], mk: [], cur: 0, base: R.nodes.filter((n) => n.live && !(n.when > 0)).length,
    v: 0, over: 0, drag: null, anim: null, bounce: 0, rotS: '', key: '', rS: '', live: null };
  if (R.tCut !== Infinity && D.t >= t1 - DAY / 2) R.tCut = Infinity;
  const cy = DIAL_TOP + DIAL_R, f1 = (v) => v.toFixed(1);
  const pt = (deg, rad) => { const a = (deg - 90) * Math.PI / 180; return [195 + Math.cos(a) * rad, cy + Math.sin(a) * rad]; };
  const degOf = (t) => (t - t1) / DAY * DEG_PER_DAY, rotAt = (a, p) => ' transform="rotate(' + a.toFixed(2) + ' ' + f1(p[0]) + ' ' + f1(p[1]) + ')"';
  let ticks = '';
  // 月曆（圓弧內側）：月刻度、週刻度、很小的襯線中文月份；一月的下面用金色小字寫年份。今天之後的刻度淡一階
  const d0 = new Date(t0 - 95 * DAY), end = t1 + 95 * DAY;
  for (let d = new Date(d0.getFullYear(), d0.getMonth(), 1); d.getTime() < end; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    const a = degOf(d.getTime()), p1 = pt(a, DIAL_R), p2 = pt(a, DIAL_R - 7), pl = pt(a, DIAL_R - 51), m = d.getMonth(), ft = d.getTime() > t1 ? ' ft' : '';
    ticks += '<line class="mj' + ft + '" x1="' + f1(p1[0]) + '" y1="' + f1(p1[1]) + '" x2="' + f1(p2[0]) + '" y2="' + f1(p2[1]) + '"/>' +
      '<text class="' + (m ? 'mo' : 'yr') + ft + '" x="' + f1(pl[0]) + '" y="' + f1(pl[1]) + '"' + rotAt(a, pl) + '>' + (m ? MONTH_ZH[m] + '月' : d.getFullYear()) + '</text>';      // 一月的位置寫年份（金色小字）。月份帶「月」字：單一個「十」「二」「三」跟著刻度轉斜之後會讀成符號
    const dim = new Date(d.getFullYear(), m + 1, 0).getDate();
    for (let w = 1; w < 4; w++) { const aw = a + (dim * w / 4) * DEG_PER_DAY, q1 = pt(aw, DIAL_R), q2 = pt(aw, DIAL_R - 3.5); ticks += '<line class="wk' + (d.getTime() + dim * w / 4 * DAY > t1 ? ' ft' : '') + '" x1="' + f1(q1[0]) + '" y1="' + f1(q1[1]) + '" x2="' + f1(q2[0]) + '" y2="' + f1(q2[1]) + '"/>'; }
  }
  // 你們的日子（圓弧外側）：初見是一個小環＋兩個字；第 100／200／300 天與週年是一枚小菱形＋極小的字。還沒到的也刻著（淡一階）——走得到的位置
  const stone = (t, label, kind) => {
    if (t < t0 - 95 * DAY || t > end) return '';
    const a = degOf(t), p = pt(a, DIAL_R + 7.5), q = pt(a, DIAL_R + 18.5), ft = t > t1 ? ' ft' : '';
    return (kind === 'first' ? '<circle class="ms o" cx="' + f1(p[0]) + '" cy="' + f1(p[1]) + '" r="2.6"/>' : kind === 'tdy' ? '<circle class="ms n" cx="' + f1(p[0]) + '" cy="' + f1(p[1]) + '" r="1.5"/>'
      : '<path class="ms d' + ft + '" d="M0 -3.1L2.3 0L0 3.1L-2.3 0Z" transform="translate(' + f1(p[0]) + ' ' + f1(p[1]) + ') rotate(' + a.toFixed(2) + ')"/>') +
      '<text class="mt ' + kind + ft + '" x="' + f1(q[0]) + '" y="' + f1(q[1]) + '"' + rotAt(a, q) + '>' + label + '</text>';
  };
  let stones = stone(ep, '初見', 'first');
  for (let n = 100; n <= days + 220 && n < 365; n += 100) stones += stone(ep + (n - 1) * DAY, n, 'num');
  for (let y = 1; y <= 10; y++) { const d = new Date(ep); d.setFullYear(d.getFullYear() + y); if (d.getTime() > end) break; stones += stone(d.getTime(), YEAR_ZH[y - 1] + '年', 'yr'); }
  if (days > 1) stones += stone(t1, '今天', 'tdy');
  // 每段記憶在盤上是一顆小點：同兩天內的往內疊（最多四層），看得出哪段時間記得特別多，又不會連成一條線。
  // 一開始都當成「還沒發生」（ft），第一次 setT 會把指針之前的點亮——星盤在過去時重建，未來的小點才不會反而是亮的
  let marks = '', bk = -1, layer = 0;
  timed.forEach((n, i) => {
    // 兩天一格，從「今天」往回數，小點畫在那一格比較新的那一頭：指針停在今天時，最近兩天的記憶剛好是指針小圓環裡的那一顆
    // （從最早那天數過來的話，格子的邊界落在哪裡要看運氣——指針常常卡在兩顆中間，小圓環裡一左一右兩個點，像一個插座）
    const b = Math.floor((t1 - n.when) / (2 * DAY)); if (b === bk) layer++; else { bk = b; layer = 0; }
    D.who.push(n.cat);
    if (layer > 3) return;
    const q = pt(degOf(t1 - (b * 2 + 0.25) * DAY), DIAL_R - 13 - layer * 4.2); marks += '<circle class="mk ft" data-i="' + i + '" cx="' + f1(q[0]) + '" cy="' + f1(q[1]) + '" r=".95"/>';
  });
  const dial = document.createElement('div'); dial.className = 'mm-dial'; dial.setAttribute('role', 'slider'); dial.setAttribute('tabindex', '0'); dial.setAttribute('aria-label', '時間星盤');
  dial.setAttribute('aria-valuemin', '0'); dial.setAttribute('aria-valuemax', String(Math.round((t1 - t0) / DAY)));
  const gid = 'mmdl' + (++gxUid);
  dial.innerHTML = '<svg viewBox="0 0 390 ' + DIAL_H + '" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><defs><linearGradient id="' + gid + '" gradientUnits="userSpaceOnUse" x1="0" y1="' + DIAL_TOP + '" x2="0" y2="' + (DIAL_TOP + 42) + '"><stop offset="0" class="p0"/><stop offset="1" class="p1"/></linearGradient></defs>' +
    '<circle class="arc gl" cx="195" cy="' + cy + '" r="' + (DIAL_R + 2.5) + '"/><circle class="arc" cx="195" cy="' + cy + '" r="' + DIAL_R + '"/>' +
    '<circle class="arc in" cx="195" cy="' + cy + '" r="' + (DIAL_R - 34) + '"/><circle class="arc in2" cx="195" cy="' + cy + '" r="' + (DIAL_R - 37.5) + '"/>' +
    '<g class="rot">' + ticks + stones + marks + '</g>' +
    '<line class="ptr" stroke="url(#' + gid + ')" x1="195" y1="' + DIAL_TOP + '" x2="195.01" y2="' + (DIAL_TOP + 42) + '"/>' +
    // 指針的頭不是箭頭，是一大一小兩顆點：和正中央那對雙星、落款線尾的兩個圓點是同一對
    '<circle class="ptr-a" cx="193.3" cy="' + (DIAL_TOP - 30) + '" r="1.5"/><circle class="ptr-b" cx="197.4" cy="' + (DIAL_TOP - 30) + '" r="1"/>' +
    '<circle class="ptr-o" cx="195" cy="' + (DIAL_TOP + 13) + '" r="' + PTR_R + '"/></svg>' +
    '<i class="hit"></i><div class="read"><b></b><span></span></div>';      // .hit＝真正接手勢的範圍（只有圓弧以下那一段，上面的星星還是點得到）
  ov.appendChild(dial); R.dialEl = dial;
  // 「回到現在」放在星盤外面（和星盤同一層）：星盤左右有淡出的遮罩，放在裡面會被吃掉一截，和左下的圖例鈕就不對稱了
  const nowBtn = document.createElement('button'); nowBtn.className = 'now'; nowBtn.type = 'button'; nowBtn.tabIndex = -1; nowBtn.innerHTML = '回到現在<span aria-hidden="true">›</span>'; ov.appendChild(nowBtn);
  const rotEl = dial.querySelector('.rot'), rb = dial.querySelector('.read b'), rs = dial.querySelector('.read span'), ring = dial.querySelector('.ptr-o');
  dial.querySelectorAll('.mk').forEach((el) => { D.mk[+el.getAttribute('data-i')] = el; });
  const byCat = {}; R.anchors.forEach((a) => { byCat[a.k] = a; a.want = R.nodes.filter((n) => n.cat === a.k && n.live && !(n.when > 0)).length; });
  D.who = D.who.map((k) => byCat[k] || null);
  // src：0＝內部重畫（不彈）、1＝使用者或動畫在轉、2＝進場重播
  const setT = (t, src) => {
    t = t < D.t0 ? D.t0 : t > D.t1 ? D.t1 : t; D.t = t;
    const live = t >= D.t1 - DAY * 0.5, T = D.times; R.tCut = live ? Infinity : t;
    // 記憶的時間排好序，用一個游標前後移動：只處理這一次跨過的那幾段（不用每次把所有記憶掃一遍）
    let c = D.cur;
    while (c < T.length && (live || T[c] <= t)) { if (D.who[c]) D.who[c].want++; if (D.mk[c]) D.mk[c].classList.remove('ft'); c++; }
    while (c > 0 && !live && T[c - 1] > t) { c--; if (D.who[c]) D.who[c].want--; if (D.mk[c]) D.mk[c].classList.add('ft'); }
    if (c !== D.cur) { D.cur = c; if (src && !W3D.reduced) D.bounce = 1; }
    const rot = (-(t - D.t1) / DAY * DEG_PER_DAY + D.over).toFixed(2);
    if (rot !== D.rotS) { D.rotS = rot; rotEl.setAttribute('transform', 'rotate(' + rot + ' 195 ' + cy + ')'); }
    if (live !== D.live) { D.live = live; dial.classList.toggle('past', !live); ov.classList.toggle('past', !live); nowBtn.tabIndex = live ? -1 : 0; }
    // 讀數：文字有變才寫
    const dn = Math.floor((t - D.ep) / DAY) + 1, cnt = D.base + c, key = (live ? 'L' : 'P') + dn + '|' + cnt + '|' + Math.floor((t - dayStart(D.t0)) / DAY);
    if (key !== D.key) {
      D.key = key; const d = new Date(t), date = d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate());
      rb.textContent = live ? '今天 · 第 ' + dn + ' 天' : dn < 1 ? '初見之前' : '相識第 ' + dn + ' 天';
      rs.textContent = date + ' · ' + (live ? cnt + ' 段記憶' : '那時候有 ' + cnt + ' 段');
      dial.setAttribute('aria-valuenow', String(Math.round((t - D.t0) / DAY)));
      dial.setAttribute('aria-valuetext', (live ? '今天，相識第 ' + dn + ' 天' : (dn < 1 ? '初見之前' : '相識第 ' + dn + ' 天') + '，' + d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日') + '，' + (live ? '' : '那時候') + '有 ' + cnt + ' 段記憶');
      if (R.cb.time) R.cb.time({ live, day: dn, n: cnt, t });
    }
    if (src === 1 && R.boost) R.boost();
  };
  R.setTime = setT; setT(D.t, 0);
  // 有動畫地轉到某個時間（回到現在、鍵盤）。減少動態時直接到位
  const glide = (to) => {
    to = clamp(to, D.t0, D.t1); D.v = 0;
    if (W3D.reduced) { D.anim = null; setT(to, 1); return; }
    const deg = Math.abs(to - D.t) / DAY * DEG_PER_DAY; if (deg < 0.01) return;
    D.anim = { from: D.t, to, p: 0, dur: clamp(0.45 + deg * 0.009, 0.45, 1.1) }; R.boost();
  };
  D.glide = glide; D.ring = ring;
  const hist = { t: new Float64Array(8), x: new Float64Array(8), n: 0 };
  let lastTap = 0, tapX = 0;
  const maxDeg = () => (D.t1 - D.t0) / DAY * DEG_PER_DAY;
  dial.addEventListener('pointerdown', (e) => {
    // 接手勢的範圍是一個矩形，但星盤是圓頂：圓弧外面左右兩個角落看起來是夜空，就讓它還是夜空（不攔，事件冒泡給畫布——那裡的星點得到、拖了是轉星圖）
    const rc = dial.getBoundingClientRect(), k = (rc.width || 390) / 390;
    if (Math.hypot((e.clientX - rc.left) / k - 195, (e.clientY - rc.top) / k - cy) > DIAL_R + 8) return;
    if (R.endIntro) R.endIntro();
    D.drag = { x0: e.clientX, x: e.clientX, a0: -(D.t - D.t1) / DAY * DEG_PER_DAY + D.over, k, moved: false }; D.v = 0; D.anim = null; hist.n = 0;
    try { dial.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
    dial.classList.add('drag'); e.stopPropagation(); if (R.touch) R.touch();
  });
  dial.addEventListener('pointermove', (e) => {
    const g = D.drag; if (!g) return; e.stopPropagation();
    if (!g.moved && Math.abs(e.clientX - g.x0) < 4 * g.k) return; g.moved = true;
    const i = hist.n++ % 8; hist.t[i] = e.timeStamp; hist.x[i] = e.clientX;
    // 往右拖＝回到過去。超過盡頭的部分只讓刻度多轉一點點（橡皮筋），時間不動；也就沒有「要原路拖回來才會再動」的死區
    const a = g.a0 + (e.clientX - g.x0) / g.k / DIAL_R * 180 / Math.PI, mx = maxDeg();
    D.over = W3D.reduced ? 0 : a < 0 ? -rubber(-a, 7) : a > mx ? rubber(a - mx, 7) : 0;
    setT(D.t1 - clamp(a, 0, mx) / DEG_PER_DAY * DAY, 1);
  });
  const end2 = (e) => {
    const g = D.drag; if (!g) return; D.drag = null; dial.classList.remove('drag'); if (e) e.stopPropagation();
    if (e.type !== 'pointerup') { settle(D); return; }                    // 手勢被系統收走（pointercancel）或畫布被搬走（lostpointercapture）：不算一次點擊，也不甩
    if (!g.moved) {
      // 沒有拖：在過去時點讀數、或連點兩下＝回到現在
      const r = dial.getBoundingClientRect(), mid = Math.abs(e.clientX - (r.left + r.width / 2)) < 84 * g.k && e.clientY > r.bottom - 74 * g.k, dbl = e.timeStamp - lastTap < 320 && Math.abs(e.clientX - tapX) < 26 * g.k;
      lastTap = e.timeStamp; tapX = e.clientX;
      if ((mid || dbl) && !D.live) glide(D.t1);
      return;
    }
    // 放手的速度：最近 100ms 的位移；手指停住超過 70ms 才放開就不甩
    let v = 0; const n = Math.min(hist.n, 8);
    if (n > 1 && !W3D.reduced) {
      const li = (hist.n - 1) % 8; let fi = li;
      for (let q = 1; q < n; q++) { const j = (hist.n - 1 - q) % 8; if (hist.t[li] - hist.t[j] > 100) break; fi = j; }
      if (fi !== li && e.timeStamp - hist.t[li] < 70) v = (hist.x[li] - hist.x[fi]) / (hist.t[li] - hist.t[fi]) * 1000 / g.k / DIAL_R * 180 / Math.PI;
    }
    D.v = clamp(v, -220, 220); if (Math.abs(D.v) < 6) D.v = 0;
    if (!D.v) settle(D);
    R.boost();
  };
  dial.addEventListener('pointerup', end2); dial.addEventListener('pointercancel', end2); dial.addEventListener('lostpointercapture', end2);
  D.release = () => { if (D.drag) { D.drag = null; dial.classList.remove('drag'); } };
  // 按鈕在畫布上面：按下去的那一下不能冒泡給畫布，不然會被當成「點空白」（取消選取、離開聚焦的那一系），滑鼠的 click 也可能被畫布的 pointer capture 搶走
  nowBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (R.touch) R.touch(); });
  nowBtn.addEventListener('click', (e) => { e.stopPropagation(); glide(D.t1); });
  // 鍵盤：方向鍵 7 天、PageUp／PageDown 一個月、Home 最早、End 回到今天
  dial.addEventListener('keydown', (e) => {
    const k = e.key, step = k === 'ArrowLeft' || k === 'ArrowDown' ? -7 : k === 'ArrowRight' || k === 'ArrowUp' ? 7 : k === 'PageDown' ? -30 : k === 'PageUp' ? 30 : k === 'Home' ? -1e6 : k === 'End' ? 1e6 : 0;
    if (!step) return; e.preventDefault(); if (R.endIntro) R.endIntro();
    glide((D.anim ? D.anim.to : D.t) + step * (e.shiftKey && Math.abs(step) === 7 ? 1 / 7 : 1) * DAY);
  });
}
// 停下來的時候：離今天不到三天就吸回今天（不然會停在「差一點點是現在」的地方）
function settle(D) { if (!D.live && D.t1 - D.t < 3 * DAY && D.glide) D.glide(D.t1); }
// 每一幀推星盤：進場重播、有動畫的轉動、放手後的慣性、橡皮筋彈回、指針小圓環的彈跳
function frameDial(R, dt) {
  const D = R.dial; if (!D || !R.setTime) return;
  const I = R.intro;
  if (I) {
    // 進場：等展品飛到位，星盤自己從第一天轉到今天，指針經過哪一天、那天的星就亮起來
    I.t += dt;
    if (I.t >= I.wait) { const p = Math.min(1, (I.t - I.wait) / I.dur), e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; R.setTime(D.t0 + (D.t1 - D.t0) * e, 2); if (p >= 1) { R.intro = null; R.introSeen = true; if (R.ov) R.ov.classList.remove('intro'); } }
    R.boost();
  } else if (D.anim) {
    const a = D.anim; a.p = Math.min(1, a.p + dt / a.dur); R.setTime(a.from + (a.to - a.from) * (1 - Math.pow(1 - a.p, 4)), 1); if (a.p >= 1) D.anim = null;
  } else if (!D.drag) {
    if (D.over) { D.over *= Math.exp(-dt * 13); if (Math.abs(D.over) < 0.03) D.over = 0; R.setTime(D.t, 1); }
    if (D.v) {
      const t = D.t - D.v * dt / DEG_PER_DAY * DAY; D.v *= Math.exp(-2.4 * dt);
      if (t <= D.t0 || t >= D.t1 || Math.abs(D.v) < 1.2) D.v = 0;
      R.setTime(t, 1); if (!D.v) settle(D);
    }
  }
  if (D.bounce > 0) { D.bounce = D.bounce < 0.02 ? 0 : D.bounce * Math.exp(-dt * 11); const r = (PTR_R + 2.4 * D.bounce).toFixed(1); if (r !== D.rS) { D.rS = r; D.ring.setAttribute('r', r); } }
}
// 引線要拉多長：名字那一塊要落在這一系最外圈（畫面上是一個橢圓）的外面
function leaderOy(a, down) {
  const rx = a.rx + 6, ry = a.ry + 5, edge = down ? LB.name / 2 : a.lh - LB.name / 2;      // edge＝名字那一塊最靠近主星的邊，離引線的水平段多遠
  for (let oy = down ? LB.down : LB.up; oy < LB.max; oy += 2) {
    const x0 = oy * LB.ux + LB.run + LB.gap;
    if (x0 >= rx) return oy;
    const k = x0 / rx; if (oy - edge >= ry * Math.sqrt(1 - k * k) + 3) return oy;
  }
  return LB.max;
}
const overlap = (ax0, ay0, ax1, ay1, bx0, by0, bx1, by1) => Math.max(0, Math.min(ax1, bx1) - Math.max(ax0, bx0)) * Math.max(0, Math.min(ay1, by1) - Math.max(ay0, by0));
// 名字有四個候選位置（0 右上、1 左上、2 右下、3 左下）。依序替每顆主星挑代價最小的：不要壓到已經擺好的名字、別的星系，不要超出安全區；
// 換位有代價（不會來回跳），而且同一個名字兩次換位至少隔 0.45 秒
function placeLabels(R, w, h, now) {
  // loose＝進場的鏡頭還沒到位（從核心拉過來、從展廳直接切進來都算）：直接就位、換位不計代價。
  // 到位的那一幀再自由選最後一次，之後才開始計較——同一個視角不管從哪裡進來，名字擺出來要一樣
  const st = R.st, arrived = st.sk >= 0.985 && Math.abs(R.cam.fov - CAM_STARS.fov) < 0.08 && Math.abs(R.cam.wy - CAM_STARS.wy) < 0.005 && Math.abs(st.z - st.dist) < 0.05 && (st.tilted || Math.abs(st.rx - RX_HOME) < 0.01);
  const A = R.anchors, order = R.lbOrder, arm = R.armScr, loose = !R.lbSettled, zx0 = w - SIGN.right - SIGN.w, zy1 = h - SIGN.bottom, zy0 = zy1 - (R.st.sel >= 0 ? SIGN.card : SIGN.h);      // 右下角落款（選中時是展籤）佔的那一塊
  let pending = false;
  // 跑兩輪：第一輪照順序先擺一次（只看排在前面的），第二輪每個名字再對「其他所有名字」選一次——先擺的也能替後擺的讓位。第二輪才真的換位
  for (let pass = 0; pass < 2; pass++) for (let oi = 0; oi < order.length; oi++) {
    const a = A[order[oi]];
    if (!a.lw) { a.lw = a.tx.offsetWidth || 80; a.lh = a.tx.offsetHeight || 34; a.key = -1; }
    let best = 0, bc = Infinity, boy = LB.up, bx0 = 0, by0 = 0;
    for (let q = 0; q < 4; q++) {
      const sx = q & 1 ? -1 : 1, sy = q & 2 ? 1 : -1, oy = leaderOy(a, sy > 0);
      const tx = a.x + sx * (oy * LB.ux + LB.run + LB.gap), x0 = sx > 0 ? tx : tx - a.lw, x1 = x0 + a.lw, y0 = a.y + sy * oy - LB.name / 2, y1 = y0 + a.lh;
      let cost = (q === a.qTo || loose ? 0 : 600) + (sy > 0 ? 150 : 0);
      if (arm) for (let p = 0; p < ARM_N; p++) { const px = arm[p * 2], py = arm[p * 2 + 1]; if (px > x0 - 18 && px < x1 + 18 && py > y0 - 12 && py < y1 + 12) cost += 160; }      // 壓在旋臂的脊線上
      cost += 5 * (a.lw * a.lh - overlap(x0, y0, x1, y1, SAFE.side, SAFE.top, w - SAFE.side, h - SAFE.bottom)) + 2 * overlap(x0, y0, x1, y1, zx0 - 6, zy0 - 6, w, zy1);
      if (x0 < 3 || x1 > w - 3) cost += 2400;                     // 字會被螢幕邊切掉：不管換位的代價，一定要換
      // 別的名字：只要碰到（含留白）就比換位貴——寧可換邊也不要兩個名字連成一個詞
      for (let pj = 0; pj < order.length; pj++) { if (pj === oi || (pass === 0 && pj > oi)) continue; const b = A[order[pj]], ov = overlap(x0 - 12, y0 - 8, x1 + 12, y1 + 8, b.x0, b.y0, b.x1, b.y1); if (ov > 0) cost += 900 + 6 * ov; }
      for (let j = 0; j < A.length; j++) { const b = A[j]; if (b === a) continue; const bx = Math.max(b.rx, 20 * b.sc) + 3, by = Math.max(b.ry, 20 * b.sc) + 3; cost += 0.6 * overlap(x0, y0, x1, y1, b.x - bx, b.y - by, b.x + bx, b.y + by); }
      if (cost < bc) { bc = cost; best = q; boy = oy; bx0 = x0; by0 = y0; }
    }
    if (pass === 0) { a.oy = boy; a.x0 = bx0; a.y0 = by0; }      // 第一輪只是試擺：記下會佔哪一塊，給後面的名字參考
    else {
      if (a.q < 0 || (loose && best !== a.qTo)) { a.q = a.qTo = best; a.key = -1; a.lb.classList.remove('sw'); }      // 第一次、或構圖還沒定：直接就位
      else if (best !== a.qTo) { if (now - a.swAt > 450) { a.qTo = best; a.swAt = now; a.lb.classList.add('sw'); } else pending = true; }      // 剛換過位：先等一下，鏡頭停了也要記得回來換
      if (best === a.qTo) { a.oy = boy; a.x0 = bx0; a.y0 = by0; }
      else { const sx = a.qTo & 1 ? -1 : 1, sy = a.qTo & 2 ? 1 : -1; a.oy = leaderOy(a, sy > 0); const tx = a.x + sx * (a.oy * LB.ux + LB.run + LB.gap); a.x0 = sx > 0 ? tx : tx - a.lw; a.y0 = a.y + sy * a.oy - LB.name / 2; }
    }
    a.x1 = a.x0 + a.lw; a.y1 = a.y0 + a.lh;
    if (+a.op === 0) a.x0 = a.x1 = a.y0 = a.y1 = -9999;                                    // 整個標記已經淡出的（滑出畫面）不佔位置
  }
  if (arrived) R.lbSettled = true;
  R.lbPending = pending;
}
// 把名字與引線擺到第 q 個位置。引線從星標外緣斜出去再轉水平，小圓點在名字那一端
function applyLabel(a, q) {
  const key = q * 1e6 + a.oy * 1e3 + Math.round(a.sc * 100); if (key === a.key) return; a.key = key;
  const sx = q & 1 ? -1 : 1, sy = q & 2 ? 1 : -1, n = Math.hypot(LB.ux, 1), r0 = (a.k === 'core' ? 25 : 18.5) * a.sc;      // 從星標最外面那圈細點的外緣出發
  const p1x = sx * a.oy * LB.ux, p1y = sy * a.oy, p2x = p1x + sx * LB.run, tx = p2x + sx * LB.gap;
  a.ld.setAttribute('d', 'M' + (sx * r0 * LB.ux / n).toFixed(1) + ' ' + (sy * r0 / n).toFixed(1) + 'L' + p1x.toFixed(1) + ' ' + p1y + 'H' + p2x.toFixed(1));
  a.dot.setAttribute('cx', p2x.toFixed(1)); a.dot.setAttribute('cy', p1y);
  a.tx.style.transform = 'translate(' + (sx > 0 ? tx : tx - a.lw).toFixed(1) + 'px,' + (p1y - LB.name / 2) + 'px)';
  a.tx.style.textAlign = sx > 0 ? 'left' : 'right';
}
// 每一幀：主星標記跟著 3D 位置走。鏡頭沒動的幀什麼都不算、不寫 DOM
function frameOverlay(R, sk) {
  const ov = R.ov; if (!ov) return;
  const show = sk > 0.9; if (show !== R.ovOn) { R.ovOn = show; ov.classList.toggle('on', show); }      // 等鏡頭差不多到位才淡入：名字不會跟著鏡頭的過場換來換去
  if (sk < 0.05) return;
  const w = R.host.clientWidth || 1, h = R.host.clientHeight || 1, v = scratch().v, cam = R.stage.camera, st = R.st, O = R.ovCam, now = performance.now(), A = R.anchors;
  const ry = st.ry + (R.wind || 0), fx = R.world.position.x, fz = R.world.position.z;
  const moved = sk < 0.985 || !(O.rx === st.rx && O.ry === ry && O.z === st.z && O.wy === R.cam.wy && O.fov === R.cam.fov && O.w === w && O.h === h && O.fx === fx && O.fz === fz);
  if (moved) {
    O.fx = fx; O.fz = fz; O.rx = st.rx; O.ry = ry; O.z = st.z; O.wy = R.cam.wy; O.fov = R.cam.fov; O.w = w; O.h = h;
    cam.updateMatrixWorld(); R.world.updateMatrixWorld();      // 這一幀的鏡頭剛擺好、還沒畫：矩陣要先更新，投影出來的位置才會和畫面對上
    const dpr = Math.min(3, window.devicePixelRatio || 1), mw = R.world.matrixWorld;
    for (let i = 0; i < A.length; i++) {
      const a = A[i];
      v.copy(a.pos).applyMatrix4(mw); const dist = v.distanceTo(cam.position); v.project(cam);
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h, sc = clamp(7.6 / dist, 0.7, 1.04), behind = v.z > 1;
      a.x = x; a.y = y; a.sc = sc;
      // 這一系最外圈在畫面上佔多大（名字要避開）：往 x、z 各走一個半徑，看投影出來差多少
      // 兩個方向的投影要合起來算（平方和開根號）：只取大的那一個，星系轉 45° 時會少算三成，名字就貼到自己的星上
      v.set(a.pos.x + a.rad, 0, a.pos.z).applyMatrix4(mw).project(cam); const ax = (v.x * 0.5 + 0.5) * w - x, ay = (-v.y * 0.5 + 0.5) * h - y;
      v.set(a.pos.x, 0, a.pos.z + a.rad).applyMatrix4(mw).project(cam); a.rx = Math.hypot(ax, (v.x * 0.5 + 0.5) * w - x); a.ry = Math.hypot(ay, (-v.y * 0.5 + 0.5) * h - y);
      // 位置對齊到實體像素（細線才不會忽粗忽細）；主星滑出畫面、或進到標題／星盤的範圍時整個標記淡出
      const tf = 'translate3d(' + Math.round(x * dpr) / dpr + 'px,' + Math.round(y * dpr) / dpr + 'px,0)'; if (tf !== a.tf) { a.tf = tf; a.el.style.transform = tf; }
      const s3 = sc.toFixed(3); if (s3 !== a.s3) { a.s3 = s3; a.mk.style.transform = 'scale(' + s3 + ')'; }
      // 也不要壓在右下角的落款上（拉近、轉動之後主星可能滑到那裡）
      const inSign = clamp((x - (w - SIGN.right - SIGN.w - 30)) / 24, 0, 1) * (1 - clamp((h - SIGN.bottom - SIGN.h + 4 - y) / 28, 0, 1));
      const op = behind ? '0' : (clamp((x - 4) / 24, 0, 1) * clamp((w - 4 - x) / 24, 0, 1) * clamp((y - SAFE.top - 8) / 36, 0, 1) * clamp((h - SAFE.bottom + 12 - y) / 36, 0, 1) * (1 - inSign)).toFixed(2);
      if (op !== a.op) { a.op = op; a.el.style.opacity = op; }
    }
    const AS = R.armScr || (R.armScr = new Float32Array(ARM_N * 2));
    for (let i = 0; i < ARM_N; i++) { v.set(ARM_PTS[i * 2], 0, ARM_PTS[i * 2 + 1]).applyMatrix4(mw).project(cam); AS[i * 2] = v.z > 1 ? -9999 : (v.x * 0.5 + 0.5) * w; AS[i * 2 + 1] = (-v.y * 0.5 + 0.5) * h; }
    placeLabels(R, w, h, now);
  } else if (R.lbPending) placeLabels(R, w, h, now);      // 鏡頭停了，但還有名字在等換位
  for (let i = 0; i < A.length; i++) {
    const a = A[i];
    if (a.lb) {
      if (a.q !== a.qTo) { if (now - a.swAt >= 120) { a.q = a.qTo; applyLabel(a, a.q); a.lb.classList.remove('sw'); } }      // 換位：先淡出，120ms 後才換過去再淡入
      else if (moved) applyLabel(a, a.q);
    }
    if (a.nEl && a.want !== a.shown) { a.shown = a.want; a.nEl.textContent = a.want; a.el.classList.toggle('none', a.want === 0); }
  }
}

/* ───────────────────────── 選中一顆星：連出它的星座 ───────────────────────── */
// 兩段式的第一段：其餘的星退暗、它外面收進一圈準星、和它有關聯的幾顆保持亮，線一條一條畫過去（同一天的用直線，內容相近的用微微拱起的彎線）。
// 第二段（再點同一顆、或按展籤上的「展開」）才打開詳情——詳情一開就蓋住四分之三的星圖，不該是點錯一顆星的代價
const SEG = 14, MAXL = 6;
const LINK_V = 'attribute vec3 aCol; attribute float aT; attribute float aOrd; uniform float uP; varying vec3 vC; varying float vK; varying float vHead; void main(){ float k = clamp( ( uP - aOrd * 0.08 ) / 0.5, 0.0, 1.0 ); k = 1.0 - pow( 1.0 - k, 3.0 ); vK = k * 1.06 - aT; vHead = 1.0 - k; vC = aCol; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
const LINK_F = 'uniform float uK; varying vec3 vC; varying float vK; varying float vHead; void main(){ float on = smoothstep( 0.0, 0.05, vK ); float head = ( 1.0 - smoothstep( 0.0, 0.3, vK ) ) * vHead; gl_FragColor = vec4( vC * on * uK * ( 1.0 + head * 1.6 ), 1.0 ); }';
function writeLinks(R) {
  const i = R.st.sel, L = R.lines; R.linksAt = R.dial ? R.dial.cur : 0;
  for (let q = 0; q < R.nodes.length; q++) R.nodes[q].lk = false;
  if (i < 0) return;                                             // 取消選取：線留在原地跟著整層淡出，不用清
  const a = R.nodes[i]; a.lk = true;
  const P = L ? L.geometry.attributes.position.array : null, C = L ? L.geometry.attributes.aCol.array : null, adj = R.adj[i] || [], c = scratch().c, m = scratch().v;
  let n = 0;
  for (let q = 0; q < adj.length && n < MAXL; q++) {
    const b = R.nodes[adj[q][0]]; if (!b || b.when > R.tCut) continue;      // 星盤在過去時，還沒發生的那幾段不連
    b.lk = true;                                                            // 有關聯的那幾顆保持亮（就算線的幾何還沒有）
    if (!L) { n++; continue; }
    const ax = a.to.x, ay = a.to.y, az = a.to.z, bx = b.to.x, by = b.to.y, bz = b.to.z, dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1e-3;
    // 同一天的兩段：一條直線。內容相近的：往上拱一點、再往旁邊偏一點的彎線
    const same = a.when > 0 && b.when > 0 && dayStart(a.when) === dayStart(b.when), side = (hash(a.id + '~' + b.id) & 1 ? 1 : -1) * 0.14, lift = same ? 0 : 0.2 * len;
    const cx = (ax + bx) / 2 + (same ? 0 : -dz / len * side * len), cy = (ay + by) / 2 + lift, cz = (az + bz) / 2 + (same ? 0 : dx / len * side * len), w = 0.8 + 0.3 * adj[q][1];
    let px = ax, py = ay, pz = az;
    for (let k = 1; k <= SEG; k++) {
      const t = k / SEG, u = 1 - t, o = (n * SEG + k - 1) * 6;
      m.set(u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by, u * u * az + 2 * u * t * cz + t * t * bz);
      P[o] = px; P[o + 1] = py; P[o + 2] = pz; P[o + 3] = m.x; P[o + 4] = m.y; P[o + 5] = m.z; px = m.x; py = m.y; pz = m.z;
      for (let v = 0; v < 2; v++) { const tt = (k - 1 + v) / SEG; c.copy(a.color).lerp(b.color, tt).lerp(WHITE, 0.2); C[o + v * 3] = c.r * w; C[o + v * 3 + 1] = c.g * w; C[o + v * 3 + 2] = c.b * w; }
    }
    n++;
  }
  if (L) { L.geometry.attributes.position.needsUpdate = true; L.geometry.attributes.aCol.needsUpdate = true; L.geometry.setDrawRange(0, n * SEG * 2); }
}
// i＝節點的索引（-1 取消）。quiet＝不通知外面（資料重建時把選取接回去用）
function select(R, i, quiet) {
  const st = R.st; if (!(i >= 0 && R.nodes[i]) || R.mode !== 'stars') i = -1;
  if (i === st.sel) return;
  st.sel = i; if (i >= 0) R.selP = 0;
  writeLinks(R); R.boost(); if (R.ovCam) R.ovCam.rx = NaN;      // 展籤比落款高：名字重新選一次位置
  if (R.ov) R.ov.classList.toggle('sel', i >= 0);              // 選中時主星的星標也退一階：其餘的星都暗了，星標不該變成最搶眼的
  if (!quiet && R.cb.sel) R.cb.sel(i >= 0 ? R.nodes[i].id : null);
}

/* ───────────────────────── 每一幀 ───────────────────────── */
// 兩個模式的鏡頭。星圖的 wy（整座星系往上抬）讓星系中心落在畫面高度約 46%，下面留給星盤
const CAM_CORE = { fov: 38, y: 0.35, look: 0.1, wy: 0.35 }, CAM_STARS = { fov: 50, y: 0.2, look: 0.2, wy: 0.52 }, WIND_MAX = 0.34;
const _m = { ready: false };
let WHITE = null;
function scratch() { if (_m.ready) return _m; _m.mat = new T.Matrix4(); _m.q = new T.Quaternion(); _m.q2 = new T.Quaternion(); _m.s = new T.Vector3(); _m.v = new T.Vector3(); _m.size = new T.Vector2(); _m.c = new T.Color(); WHITE = new T.Color('#ffffff'); _m.ready = true; return _m; }
// 材質展台：鏡頭固定，六顆展品對齊下面那排按鈕（六等分、左右各留 14px）
function frameShelf(R, dt, t) {
  const cam = R.stage.camera, slow = W3D.reduced ? 0.15 : 1, k = 1 - Math.exp(-dt * 9), S = scratch();
  if (Math.abs(cam.fov - 26) > 0.01) { cam.fov = 26; cam.updateProjectionMatrix(); }
  if (R.bgK !== 0) { R.bgK = 0; R.stage.scene.background.copy(R.bg0); }      // 從星圖過來的話，把夜空換回原本的底色
  cam.position.set(0, 0.2, 7); cam.lookAt(0, -0.34, 0);            // 展品放在上半部，下面留給名稱與件數
  const w = Math.max(1, R.host.clientWidth), h = Math.max(1, R.host.clientHeight), unit = h / (2 * 7 * Math.tan(13 * Math.PI / 180)), dx = ((w - 28) / 6) / unit;
  R.shelfItems.forEach((it, i) => {
    const on = R.sel === it.k, dim = R.sel && !on;
    it.s += ((on ? 0.92 : dim ? 0.62 : 0.76) - it.s) * k; it.y += ((on ? 0.2 : 0.02) - it.y) * k; it.a += ((on ? 0.5 : dim ? 0.07 : 0.2) - it.a) * k;
    it.g.position.set((i - 2.5) * dx, it.y + (W3D.reduced ? 0 : Math.sin(t * 0.9 + i * 1.1) * 0.025), 0);
    // 扁的展品（膠卷、黑曜石）整圈轉的話有一半時間只看得到側邊，改成左右擺
    it.g.rotation.y = it.k === 'film' || it.k === 'obsidian' ? Math.sin(t * (on ? 0.9 : 0.5) * slow + i) * 0.75 : t * (on ? 0.7 : 0.32) * slow + i * 0.9;
    it.g.scale.setScalar(Math.max(1e-4, it.s));
    it.halo.material.opacity = it.a;
  });
  R.stage.renderer.getDrawingBufferSize(S.size);
  const px = S.size.y / h;
  R.far.material.uniforms.uT.value = t; R.far.material.uniforms.uScale.value = px * 6;
}
function frame(R, dt, t) {
  if (R.stage.fps === 0 && !R.calm && performance.now() > R.hotUntil) R.stage.fps = 30;
  if (R.mode === 'shelf') return frameShelf(R, dt, t);
  const st = R.st, S = scratch(), core = R.mode === 'core', slow = W3D.reduced ? 0.15 : 1;
  // 轉動：手放開之後慢慢回到自轉
  // 星圖不自轉（構圖是排好的，主星的名字也才不會一直換邊）；還沒被拖過的話，慢慢擺到俯瞰星系的角度
  if (!R.drag) {
    st.ry += (st.vy + (core ? 0.13 * slow : 0)) * dt; st.vy *= Math.exp(-3.8 * dt); if (Math.abs(st.vy) < 0.02) st.vy = 0;
    st.rx += st.vx * dt; st.vx *= Math.exp(-6 * dt);
    if (!core && st.tilted) { const lim = clamp(st.rx, RX_MIN, RX_MAX); if (lim !== st.rx) st.rx += (lim - st.rx) * (W3D.reduced ? 1 : 1 - Math.exp(-dt * 9)); }      // 橡皮筋彈回
  }
  if (!R.drag && !st.tilted) { const e0 = 1 - Math.exp(-dt * 2.4); st.rx += ((core ? 0.18 : RX_HOME) - st.rx) * e0; if (!core) { const near0 = Math.round(st.ry / TAU) * TAU; st.ry += (near0 - st.ry) * e0; } }
  // 上發條：星盤往回轉，整座星系跟著微微倒轉、星塵變稀（age 1＝今天、0＝最早的那一天）
  const D = core ? null : R.dial, back = D ? (D.t1 - D.t) / DAY : 0, kW = W3D.reduced ? 1 : 1 - Math.exp(-dt * 5);
  R.wind = (R.wind || 0) + ((R.intro ? 0 : WIND_MAX * (1 - Math.exp(-back / 80))) - (R.wind || 0)) * kW;      // 進場重播時不轉：名字一開始就照靜止的構圖擺好，旋開的感覺交給星塵
  if (R.age == null) R.age = 1;
  R.age += ((D && D.t1 > D.t0 ? (D.t - D.t0) / (D.t1 - D.t0) : 1) - R.age) * kW;
  R.world.rotation.set(st.rx, st.ry + R.wind, 0);
  // 靠近一系：鏡頭仍然看著原點，移的是整座星系——把那一系的中心搬到原本星系中心的位置
  const fs = !core && st.focusK && R.sys ? R.sys[st.focusK] : null, kF = W3D.reduced ? 1 : 1 - Math.exp(-dt * 4.6), F = st.foc || (st.foc = new T.Vector3());
  if (fs) F.lerp(fs.c, kF); else if (F.lengthSq() > 1e-8) F.multiplyScalar(1 - kF); else F.set(0, 0, 0);
  // 鏡頭：核心／星圖兩組設定之間平滑過去
  const C = R.cam, k = 1 - Math.exp(-dt * 4.2), tg = core ? CAM_CORE : CAM_STARS;
  C.fov += (tg.fov - C.fov) * k; C.y += (tg.y - C.y) * k; C.look += (tg.look - C.look) * k; C.wy += (tg.wy - C.wy) * k;
  const cam = R.stage.camera;
  st.z = st.z == null ? st.dist : st.z + (st.dist - st.z) * (1 - Math.exp(-dt * (st.pinching ? 24 : 7)));      // 雙指縮放時要跟手，其餘時候柔一點
  if (Math.abs(cam.fov - C.fov) > 0.01) { cam.fov = C.fov; cam.updateProjectionMatrix(); }
  cam.position.set(0, C.y, st.z); cam.lookAt(0, C.look, 0);
  S.v.copy(F).applyEuler(R.world.rotation); R.world.position.set(-S.v.x, C.wy - S.v.y, -S.v.z);
  // 核心儀器：只在核心模式出現（進星圖時縮回去）
  st.kTo = core ? 1 : 0; st.k += (st.kTo - st.k) * (1 - Math.exp(-dt * (core ? 3.2 : 5)));
  const ak = st.k < 0.004 ? 0 : st.k; R.app.visible = ak > 0;
  if (ak > 0) {
    const br = 1 + (W3D.reduced ? 0 : 0.02 * Math.sin(t * TAU / 8));
    R.app.scale.setScalar(0.8 * Math.max(0.002, ak));           // 進星圖時整組收成一個點
    R.glass.scale.setScalar(br + st.pulse * 0.07); R.glass.material.opacity = (R.glass.material.userData.mmOp || 0.8) * ak;
    R.seed.rotation.set(t * 0.11 * slow, t * 0.17 * slow, 0); R.seed.scale.setScalar(1 + st.pulse * 0.22);
    R.seedMat.emissiveIntensity = (0.85 + st.pulse * 1.8 + (W3D.reduced ? 0 : 0.08 * Math.sin(t * 1.3))) * ak;
    R.glow.material.opacity = (0.26 + st.pulse * 0.5) * ak; R.lamp.intensity = (5 + st.pulse * 9) * ak; R.rim.scale.copy(R.glass.scale); R.rim.material.uniforms.uK.value = ak * (1 + st.pulse);
    R.rings[0].rotation.y += dt * 0.05 * slow; R.rings[1].rotation.x += dt * 0.16 * slow; R.rings[2].rotation.z -= dt * 0.23 * slow;
    R.inner.rotation.y = t * 0.12 * slow; R.inner.rotation.x = Math.sin(t * 0.3) * 0.2 * slow;
    st.pulse *= Math.pow(0.03, dt);
  }
  if (!core) { frameDial(R, dt); frameMuse(R, dt); }
  // 展品：從舊位置飛到新位置（核心 ↔ 星圖、換資料、剛進場），各自慢慢翻轉
  const tr = R.tr, moving = tr && tr.t < 1;
  if (moving) tr.t = Math.min(1, tr.t + dt / tr.dur);
  st.sk = (st.sk || 0) + ((core ? 0 : 1) - (st.sk || 0)) * (1 - Math.exp(-dt * 3.2));        // 0＝核心、1＝星圖：展品收成星星的程度
  const count = R.nodes.length, base = core ? clamp(0.31 - count * 0.0012, 0.17, 0.31) : clamp(0.36 - count * 0.001, 0.2, 0.36), specK = Math.max(0, 1 - st.sk * 1.25);
  st.base = st.base == null ? base : st.base + (base - st.base) * k;
  const GA = R.pts ? R.pts.geometry.attributes : null, P = GA ? GA.position : null, H = GA ? GA.aHi : null, V = GA ? GA.aVis : null, G = GA ? GA.aIg : null, SL = GA ? GA.aSel : null, LT = GA ? GA.aLit : null;
  // 選中的那顆被星盤轉到「還沒發生」：取消選取。星盤有動的話，關聯線照新的時間重寫一次
  if (st.sel >= 0 && (core || !R.nodes[st.sel] || R.nodes[st.sel].when > R.tCut)) select(R, -1);
  else if (st.sel >= 0 && R.dial && R.linksAt !== R.dial.cur) writeLinks(R);
  const fcat = st.sel < 0 && !core ? st.focusK : null;      // 沒有選中任何一顆時，聚焦的那一系保持亮、其他分類退暗
  R.selK = (R.selK || 0) + ((st.sel >= 0 || fcat ? 1 : 0) - (R.selK || 0)) * (1 - Math.exp(-dt * 6)); if (R.selK < 0.002) R.selK = 0;
  const kHi = 1 - Math.exp(-dt * 12), kUp = 1 - Math.exp(-dt * (W3D.reduced ? 12 : 9)), kDown = 1 - Math.exp(-dt * (W3D.reduced ? 12 : 3.2)), kLit = 1 - Math.exp(-dt * 7);
  let lit = 0;
  for (let i = 0; i < count; i++) {
    const n = R.nodes[i];
    if (tr) { const e = ease((tr.t * tr.dur - n.delay) / Math.max(0.2, tr.dur - 0.45)); n.pos.lerpVectors(n.from, n.to, e); n.k = n.k0 + (1 - n.k0) * e; }
    n.hi += ((st.hi === i || st.sel === i ? 1 : 0) - n.hi) * kHi;
    // 星盤轉過它的那一天：亮起來的那一刻輕輕閃一下（一幀裡亮起太多顆時閃得小一點，免得整片發白）；熄掉是慢慢冷下去，不閃
    const on = core || !(n.when > R.tCut);
    if (on !== n.on) { n.on = on; if (on && !core && !W3D.reduced && st.sk > 0.5) n.fl = ++lit > 6 ? 0.5 : 1; }
    n.vis += ((on ? 1 : 0) - n.vis) * (on ? kUp : kDown);
    if (n.fl > 0) n.fl = n.fl < 0.02 ? 0 : n.fl * Math.exp(-dt * 4.5);
    n.sl = st.sel === i ? (W3D.reduced ? 1 : Math.min(1, n.sl + dt / 0.42)) : n.sl > 0 ? (n.sl < 0.02 ? 0 : n.sl * Math.exp(-dt * 9)) : 0;
    n.lit += ((n.lk || (fcat && n.cat === fcat) ? 1 : 0) - n.lit) * kLit;
    const mt = R.museI === i ? R.museK : 0; if (n.mu !== mt) n.mu = Math.abs(mt - n.mu) < 0.004 ? mt : n.mu + (mt - n.mu) * kHi;
    S.q.setFromAxisAngle(n.axis, t * n.spin * slow).multiply(n.quat);
    const sc = st.base * n.size * n.k * (1 + n.hi * 0.4) * (n.mat === 'film' ? 0.82 : 1) * specK;
    S.mat.compose(n.pos, S.q, S.s.setScalar(Math.max(1e-5, sc)));
    n.im.setMatrixAt(n.at, S.mat);
    if (n.ig > 0) { n.ig += dt / 0.9; if (n.ig >= 1) n.ig = 0; }                       // 點亮：0.9 秒
    if (P) { P.array[i * 3] = n.pos.x; P.array[i * 3 + 1] = n.pos.y; P.array[i * 3 + 2] = n.pos.z; H.array[i] = Math.max(n.hi, n.fl * 0.9, n.mu * 0.5); V.array[i] = n.vis; G.array[i] = n.ig; SL.array[i] = n.sl; LT.array[i] = n.lit; }
  }
  for (let i = 0; i < R.meshes.length; i++) {
    const im = R.meshes[i];
    if (im.name === 'mm:spec:amber_leaf') { const src = R.meshes[i - 1]; im.instanceMatrix.array.set(src.instanceMatrix.array); }
    im.instanceMatrix.needsUpdate = true; im.visible = specK > 0.002;                 // 星圖裡展品整個收掉：少掉全部的穿透材質，也省電
  }
  if (tr && tr.t >= 1 && !R.trDone) { R.trDone = true; R.nodes.forEach((n) => { n.from.copy(n.to); n.k0 = 1; }); }
  R.stage.renderer.getDrawingBufferSize(S.size);
  const px = S.size.y / Math.max(1, R.host.clientHeight);
  if (R.pts) {
    P.needsUpdate = true; H.needsUpdate = true; V.needsUpdate = true; G.needsUpdate = true; SL.needsUpdate = true; LT.needsUpdate = true;
    const u = R.pts.material.uniforms; u.uT.value = t; u.uPx.value = px; u.uSel.value = R.selK; u.uScale.value = px * (core ? 270 : 250) * (st.base / 0.3); u.uGain.value += ((core ? 1 : 0.9) - u.uGain.value) * k; u.uStar.value = st.sk; u.uFocus.value = st.z; u.uLive.value = W3D.reduced ? 0 : 1;
  }
  if (R.lines) {
    // 關聯線：平常整層不畫，選中一顆星時才把它自己的那幾條畫過去（uP＝選中之後過了幾秒；減少動態時直接畫完）
    const lu = R.lines.material.uniforms; R.lines.material.opacity = 0.3 * st.sk * st.sk;
    R.selP = W3D.reduced ? 9 : (R.selP || 0) + dt; lu.uP.value = R.selP; lu.uK.value = R.lines.material.opacity * R.selK * 3.4; R.lines.visible = R.selK > 0.01 && st.sk > 0.02;
  }
  // 星系、軌道、雙星與行星：只在星圖出現；夜空跟著變黑
  const deco = st.sk > 0.01; R.deco.visible = deco; R.sky.visible = deco; if (!deco) st.gin = 0;
  if (R.bgK !== st.sk) { R.bgK = st.sk; R.stage.scene.background.copy(R.bg0).lerp(R.bg1, st.sk); }
  if (R.sysLines) { R.sysLines.visible = deco; const ou = R.sysLines.material.uniforms; ou.uK.value = st.sk * st.sk; ou.uCut.value = R.tCut === Infinity ? FUTURE * 0.5 : (R.tCut - R.t0) / DAY; }
  if (deco) {
    const tt = W3D.reduced ? 0 : t, sk2 = st.sk * st.sk;                     // 減少動態：星系、雙星完全靜止
    R.near.material.uniforms.uT.value = t; R.near.material.uniforms.uScale.value = px * 6; R.near.material.uniforms.uMax.value = px * 13;
    const gu = R.galaxy.material.uniforms; gu.uT.value = tt; gu.uPx.value = px; gu.uK.value = sk2 * (1 - 0.32 * R.selK) * (R.gxN || 1); gu.uFocus.value = st.z; gu.uFlash.value = W3D.Q.tier === 'low' ? 2 : 0.955; gu.uAge.value = R.age;
    st.gin = W3D.reduced ? 1 : Math.min(1, (st.gin || 0) + dt / 2.0); gu.uIn.value = st.gin;
    if (R.dayRing) { const du = R.dayRing.material.uniforms; du.uAgo.value = back; du.uPx.value = px; du.uK.value = sk2 * (1 - 0.3 * R.selK); du.uT.value = tt; du.uFocus.value = st.z; R.dayRing.rotation.y = -R.wind; }
    R.nebula.material.opacity = 0.3 * sk2 * (R.gxN || 1) * (1 - 0.32 * R.selK) * (0.45 + 0.55 * R.age) * Math.min(1, st.gin * 1.4);
    const bu = R.binary.material.uniforms; bu.uPx.value = px; bu.uK.value = sk2; R.binary.rotation.y = tt * TAU / 60;      // 60 秒互繞一圈
    // 行星掛在鏡頭上：受光面朝著星系中心；拖曳時跟著動一點點（比星系慢很多），才有遠景的感覺
    const hh = Math.tan(cam.fov * Math.PI / 360) * 12, hw = hh * cam.aspect, cy = (C.wy - C.y) / Math.max(1, st.z) * 12;
    for (let i = 0; i < R.planets.length; i++) {
      const sp = R.planets[i], d = sp.userData, lim = hw - d.sc * 0.75 - 0.06, x = clamp(d.fx * hw - Math.sin(st.ry) * 0.5 * d.par, -lim, lim), y = d.fy * hh + (st.rx - 0.62) * 0.6 * d.par;      // 視差再大也留在畫面裡：被螢幕邊切成一小片會像壞掉的亮點
      sp.position.set(x, y, -12); sp.scale.setScalar(d.sc * 1.5); sp.material.opacity = st.sk; sp.material.rotation = Math.atan2(cy - y, -x) - Math.PI * 0.75;
    }
  }
  frameOverlay(R, st.sk);
  R.inner.material.uniforms.uT.value = t; R.inner.material.uniforms.uScale.value = px * 6;
  R.far.material.uniforms.uT.value = t; R.far.material.uniforms.uScale.value = px * 6; R.far.rotation.y = t * 0.004 * slow;
  // 新記憶飛進核心
  if (st.fly) {
    const f = st.fly, kk = Math.min(1, (t - f.t0) / 1.6), e2 = ease(kk);
    R.flyMesh.position.set(f.from.x * (1 - e2), f.from.y * (1 - e2) + Math.sin(kk * Math.PI) * 0.6 + C.wy * e2, f.from.z * (1 - e2));
    R.flyMesh.rotation.set(t * 2.1, t * 1.4, 0); R.flyMesh.scale.setScalar(0.26 * (1 - e2 * 0.7));
    if (kk >= 1) { R.flyMesh.visible = false; st.fly = null; st.pulse = 1; }
  }
  govern(R, dt);
}
// 跑不動的時候（只在畫質設成「自動」時）：先降解析度，再關掉核心裡的光粒，最後退回輕量版
function govern(R, dt) {
  if (W3D.quality !== 'auto' || R.step >= 3 || document.hidden) return;
  // 幀率是我們自己壓低的時候（記憶詳情開著只跑 12 幀）不能拿每幀的時間來判斷跑不跑得動，不然讀一段詳情就會被當成跑不動、一路退到輕量版
  if (R.calm || (R.stage.fps && R.stage.fps < 24)) { R.gt = 0; R.gn = 0; R.bad = 0; return; }
  R.gt = (R.gt || 0) + dt; R.gn = (R.gn || 0) + 1;
  if (R.gt < 2.5) return;
  const avg = R.gt / R.gn; R.gt = 0; R.gn = 0;
  if (!R.warm) { R.warm = true; return; }                        // 第一段包含編譯著色器，不算
  if (avg < 1 / 22) { R.bad = 0; return; }
  R.bad = (R.bad || 0) + 1; if (R.bad < 2) return;
  R.bad = 0;
  if (R.hiRes) { R.noHiRes = true; applyRes(R); return; }       // 星圖多給的那一點解析度先收回來，還是慢才往下降
  R.step++;
  if (R.step === 2) R.inner.visible = false;
  if (R.step < 3) applyRes(R); else setTimeout(() => toLite('slow'), 0);
}
// 畫布的解析度。跑不動時依 R.step 往下降（0.8、0.62）。
// 星圖在中階畫質多給一點（補到 2 倍像素）：展品全收掉了、沒有穿透材質，場景很便宜，而 1px 的星芯與軌道線在 1.5 倍像素下再被瀏覽器放大就糊了。
// 只在畫質是「自動」時這樣做（使用者自己選了畫質就照他的）；撐不住的話 govern() 會先把這一點收回去
function applyRes(R) {
  const hi = R.step === 0 && !R.noHiRes && R.mode === 'stars' && W3D.quality === 'auto' && W3D.Q.tier === 'mid';
  const want = R.step === 1 ? 0.8 : R.step >= 2 ? 0.62 : hi ? Math.max(1, Math.min(2, window.devicePixelRatio || 1) / W3D.Q.pixelRatio) : 1;
  R.hiRes = hi && want > 1;
  if ((R.stage.opts.resolution || 1) !== want) { R.stage.opts.resolution = want; R.stage.resize(); }
}
// context 收走之後沒有自己恢復：整個場景重建一次（和閒置釋放後再回來走同一條路）；同一次開頁再發生第二次就退回輕量版，不要一直重建
let lostN = 0;
function revive(R) {
  if (rt !== R) return;
  if (lostN++ < 1 && last && last.el && last.el.isConnected && R.host.parentNode) { const l = last; destroy(); mount(l.el, l.mode, l.graph, l.cb); }
  else toLite('lost');
}

/* ───────────────────────── 靜置時：他正想起 ───────────────────────── */
// 手放開七秒之後，星圖開始自己「想」：一顆星慢慢亮起來（只有點選高亮的一半、不用金色），落款換成「想起 · 日期」與那段記憶的頭一句；
// 停四秒淡回去，隔五到八秒換下一顆——六成的機率沿著關聯走到相鄰的那一顆，像思緒在散步。一碰螢幕立刻收掉。
// 只挑算數的記憶（n.live）：等你同意的與封存的絕對不會出現在這裡。減少動態時只換字、星不動
const MUSE = { wait: 7, rise: 1.4, hold: 4.2, fall: 1.8 };
function frameMuse(R, dt) {
  const st = R.st, D = R.dial, M = R.muse || (R.muse = { i: -1, prev: -1, t: 0, gap: MUSE.wait, last: [], said: false });
  const quiet = !R.drag && !R.intro && !R.calm && st.sel < 0 && !st.focusK && st.sk > 0.98 && D && D.live && !D.drag && !D.anim && !D.v;
  if (!quiet) { R.idle = 0; if (M.i >= 0) endMuse(R); return; }
  R.idle = (R.idle || 0) + dt;
  if (M.i < 0) {
    if (R.idle < M.gap) return;
    const i = pickMuse(R, M); R.idle = 0; if (i < 0) { M.gap = 30; return; }
    M.i = i; M.t = 0; M.said = true; M.last.push(i); if (M.last.length > 5) M.last.shift();
    R.museI = i; R.museK = 0; if (R.cb.muse) R.cb.muse(R.nodes[i].id);
    return;
  }
  M.t += dt; R.idle = 0;
  const up = clamp(M.t / MUSE.rise, 0, 1), down = clamp((M.t - MUSE.rise - MUSE.hold) / MUSE.fall, 0, 1);
  R.museK = W3D.reduced ? 0 : (1 - Math.pow(1 - up, 2)) * (1 - down * down * (3 - 2 * down));
  if (down > 0 && M.said) { M.said = false; if (R.cb.muse) R.cb.muse(null); }      // 開始暗下去的時候，字也換回落款
  if (down >= 1) { M.prev = M.i; M.i = -1; R.museI = -1; M.gap = 5 + Math.random() * 3; }
}
function endMuse(R) {
  const M = R.muse; if (!M || M.i < 0) return;
  M.prev = M.i; M.i = -1; R.museI = -1; M.gap = MUSE.wait; if (M.said) { M.said = false; if (R.cb.muse) R.cb.muse(null); }
}
function pickMuse(R, M) {
  const N = R.nodes, ok = (i) => N[i].live && N[i].vis > 0.5 && M.last.indexOf(i) < 0;
  if (M.prev >= 0 && N[M.prev] && Math.random() < 0.6) { const adj = R.adj[M.prev] || []; for (let q = 0; q < adj.length; q++) if (ok(adj[q][0])) return adj[q][0]; }
  // 被想起越多次、越重要的，越常被想到
  let tot = 0; for (let i = 0; i < N.length; i++) if (ok(i)) tot += (N[i].hits + 1) * N[i].size;
  let r = Math.random() * tot;
  for (let i = 0; i < N.length; i++) if (ok(i)) { r -= (N[i].hits + 1) * N[i].size; if (r <= 0) return i; }
  return -1;
}

/* ───────────────────────── 手勢 ───────────────────────── */
// 點到哪一顆：畫面上最近的那一顆。星圖裡熄掉的（星盤指的那一天還沒發生）不能點；兩顆疊在一起時前面的優先；門檻跟著外殼的縮放走
function nearest(R, cx, cy) {
  if (!R.nodes.length) return -1;
  const rect = R.host.getBoundingClientRect(), sx = rect.width / (R.host.clientWidth || rect.width), v = scratch().v, cam = R.stage.camera, stars = R.mode === 'stars', z0 = R.st.z || 8;
  let best = -1, bd = (stars ? clamp(26 * 8.6 / z0, 20, 30) : 32) * sx;
  R.world.updateMatrixWorld();
  for (let i = 0; i < R.nodes.length; i++) {
    const n = R.nodes[i]; if (stars && (n.when > R.tCut || n.vis < 0.4)) continue;
    v.copy(n.pos).applyMatrix4(R.world.matrixWorld); const dz = v.distanceTo(cam.position); v.project(cam);
    if (v.z > 1) continue;
    const x = rect.left + (v.x * 0.5 + 0.5) * rect.width, y = rect.top + (-v.y * 0.5 + 0.5) * rect.height, d = Math.hypot(x - cx, y - cy) + clamp((dz - z0) * 5, 0, 14) * sx - n.size * 3 * sx;   // 後面的讓前面的；大的星好點一些
    if (d < bd) { bd = d; best = i; }
  }
  R.hitD = best < 0 ? Infinity : bd / sx;      // 離得多近（CSS px）：和主星比誰近時要用
  return best;
}
// 星圖的俯角：0.28（幾乎平視）到 1.35（幾乎正上方），超出去的部分是橡皮筋，放手彈回來——轉不到側面與背面
const RX_MIN = 0.28, RX_MAX = 1.35, RX_HOME = 0.62, DIST_HOME = 8.6;
function gestures(R) {
  const dom = R.host, st = R.st, ptrs = new Map(), hist = { t: new Float64Array(8), x: new Float64Array(8), y: new Float64Array(8), n: 0 };
  let pinch0 = 0, longT = 0, pressT = 0, lastTap = 0, tapX = 0, tapY = 0;
  const hi = (i) => { st.hi = i; };
  // 有人在碰（或有動畫在跑）的時候全速畫，靜下來 2.6 秒後降回 30 幀。每幀都可能被呼叫，所以只記一個時間、不開計時器
  const boost = () => { R.hotUntil = performance.now() + 2600; if (!R.calm && R.stage.fps !== 0) R.stage.fps = 0; };
  R.boost = boost; R.focusOn = (k) => focusOn(R, k);
  // 畫布被搬到新的 #mstage（頁面重畫）或拿下來的時候，按著的手指會失去 pointer capture，放開的那一下不一定送得回來：
  // 留著的話之後每次單指都會被當成第二根手指（變成縮放、點不到星）。所以搬動時把手勢的狀態整個清掉
  R.resetGestures = () => {
    ptrs.clear(); R.drag = null; pinch0 = 0; clearTimeout(longT); clearTimeout(pressT);
    st.pinching = false; st.raw = 0; st.rxRaw = null; if (st.hi >= 0) st.hi = -1;
    st.dist = clamp(st.dist, st.minD, st.maxD); if (R.dial && R.dial.release) R.dial.release();
  };
  // 任何觸碰：進場重播立刻結束、靜置時的「他正想起」收掉、通知外面（收提示、關圖例）
  R.touch = () => { boost(); R.idle = 0; if (R.endIntro) R.endIntro(); endMuse(R); if (!st.touched) { st.touched = true; if (R.cb.first) R.cb.first(); } if (R.cb.touch) R.cb.touch(); };
  dom.addEventListener('pointerdown', (e) => {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); R.touch();
    try { dom.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
    clearTimeout(pressT);
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); R.drag = null; st.raw = st.dist; clearTimeout(longT); hi(-1); return; }      // 第二根手指：這是縮放，不是點選
    const rect = dom.getBoundingClientRect();
    R.drag = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), moved: false, w: rect.width || 390, h: rect.height || 844, slop: (e.pointerType === 'mouse' ? 4 : 9) * (rect.width / (dom.clientWidth || rect.width) || 1) };
    st.vx = 0; st.vy = 0; hist.n = 0;
    const i = nearest(R, e.clientX, e.clientY);
    if (i >= 0) {
      const id = R.nodes[i].id;
      if (R.mode === 'core') hi(i); else pressT = setTimeout(() => { if (R.drag && !R.drag.moved) hi(i); }, 90);      // 星圖：按住 90ms 才預亮，隨手一拖不會閃一下
      longT = setTimeout(() => { if (R.drag && !R.drag.moved) { R.drag.long = true; select(R, i); if (R.cb.long) R.cb.long(id); } }, 520);
    }
  });
  dom.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); boost();
    if (ptrs.size === 2 && pinch0) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), k = d / pinch0;
      if (R.mode === 'core') { if (k > 1.45) { pinch0 = 0; if (R.cb.pinch) R.cb.pinch(); return; } st.dist = clamp(st.dist / Math.pow(k, 0.6), st.minD, st.maxD); pinch0 = d; return; }
      // 星圖：跟手（手指張開兩倍就近兩倍）。超出範圍的部分是橡皮筋，放手彈回去
      st.raw = (st.raw || st.dist) / k; pinch0 = d; st.pinching = true;
      const lo = st.minD, hi2 = st.maxD, el = W3D.reduced ? 0 : 1;
      st.dist = st.raw < lo ? lo - rubber(lo - st.raw, 0.7) * el : st.raw > hi2 ? hi2 + rubber(st.raw - hi2, 1.2) * el : st.raw;
      return;
    }
    const d = R.drag; if (!d) return;
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) <= d.slop) return;
      d.moved = true; d.x = e.clientX; d.y = e.clientY; clearTimeout(longT); clearTimeout(pressT); if (st.hi >= 0) hi(-1);      // 過門檻的那一刻從這裡起算：不把門檻那幾 px 補上去，免得跳一下
      return;
    }
    const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY;
    const i = hist.n++ % 8; hist.t[i] = e.timeStamp; hist.x[i] = e.clientX; hist.y[i] = e.clientY;
    // 轉動量是畫面的比例：橫掃整個畫面寬＝半圈（外殼放大縮小都一樣）
    st.ry += dx / d.w * Math.PI; st.tilted = true;
    if (R.mode === 'core') st.rx = clamp(st.rx + dy / d.h * 5, -1.1, 1.3);
    else { st.rxRaw = (st.rxRaw == null ? st.rx : st.rxRaw) + dy / d.h * 3.2; const r = st.rxRaw, el = W3D.reduced ? 0 : 1; st.rx = r < RX_MIN ? RX_MIN - rubber(RX_MIN - r, 0.18) * el : r > RX_MAX ? RX_MAX + rubber(r - RX_MAX, 0.18) * el : r; }
  });
  const up = (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId); clearTimeout(longT); clearTimeout(pressT);
    if (st.pinching && ptrs.size < 2) { st.pinching = false; st.raw = 0; st.dist = clamp(st.dist, st.minD, st.maxD); }
    if (ptrs.size) return;
    pinch0 = 0;
    const d = R.drag; if (!d) return; R.drag = null; st.rxRaw = null;
    const dt = performance.now() - d.t0, dx = e.clientX - d.x0, dy = e.clientY - d.y0, stars = R.mode === 'stars';
    if (d.long || e.type !== 'pointerup') { hi(-1); return; }      // 手勢被系統收走（pointercancel、lostpointercapture）不算一次點擊
    if (!d.moved) {
      const i = nearest(R, e.clientX, e.clientY);
      if (!stars) { if (i >= 0) { hi(i); if (R.cb.pick) R.cb.pick(R.nodes[i].id); } else hi(-1); return; }
      hi(-1);
      // 星圖是兩段式：第一次點＝選中（展籤、準星、關聯線）；再點同一顆才打開詳情。點空白＝取消選取；連點兩下空白＝鏡頭回正
      // 主星的星標正中央被點到、而且比最近的那顆記憶星還近：靠近那一系（不然點主星會隨機選到它內圈的一顆）。點名字也一樣
      const a = hitAnchor(R, e.clientX, e.clientY);
      if (a && (i < 0 || R.hitA < R.hitD + 4)) { focusOn(R, st.focusK === a.k ? null : a.k); lastTap = 0; return; }
      if (i >= 0) { if (st.sel === i) { if (R.cb.pick) R.cb.pick(R.nodes[i].id); } else select(R, i); lastTap = 0; return; }
      const had = st.sel >= 0; select(R, -1);
      const dbl = e.timeStamp - lastTap < 320 && Math.hypot(e.clientX - tapX, e.clientY - tapY) < 26 * (d.w / 390);
      lastTap = e.timeStamp; tapX = e.clientX; tapY = e.clientY;
      if (dbl) { lastTap = 0; goHome(R); } else if (!had && st.focusK) focusOn(R, null);
      return;
    }
    // 放手的速度：最近 100ms 的位移（手指停住超過 70ms 才放開就不甩）。減少動態時不甩
    const n = Math.min(hist.n, 8);
    if (n > 1 && !W3D.reduced) {
      const li = (hist.n - 1) % 8; let fi = li;
      for (let q = 1; q < n; q++) { const j = (hist.n - 1 - q) % 8; if (hist.t[li] - hist.t[j] > 100) break; fi = j; }
      if (fi !== li && e.timeStamp - hist.t[li] < 70) { const k = 1000 / (hist.t[li] - hist.t[fi]); st.vy = clamp((hist.x[li] - hist.x[fi]) / d.w * Math.PI * k, -6, 6); st.vx = stars ? 0 : clamp((hist.y[li] - hist.y[fi]) / d.h * 5 * k, -3, 3); }
    }
    if (!stars && dt < 280 && Math.abs(dx) > 110 * (d.w / 390) && Math.abs(dy) < 50 * (d.w / 390)) { st.vy = 0; if (R.cb.flick) R.cb.flick(dx < 0 ? 1 : -1); }
  };
  dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up); dom.addEventListener('lostpointercapture', up);      // 正常放開之後也會收到 lostpointercapture，那時這根手指已經不在 ptrs 裡，up() 會直接略過
  dom.addEventListener('wheel', (e) => {
    e.preventDefault(); R.touch();
    st.dist = clamp(st.dist * (1 + e.deltaY * 0.001), st.minD, st.maxD);
    if (R.mode === 'core' && st.dist <= st.minD + 0.01 && e.deltaY < 0 && R.cb.pinch) R.cb.pinch();
  }, { passive: false });
}
// 鏡頭回正：俯角、方向、距離都回到預設的全景，也離開聚焦的那一系
function goHome(R) {
  const st = R.st; st.vx = 0; st.vy = 0; st.tilted = false; st.dist = DIST_HOME; st.ry = Math.atan2(Math.sin(st.ry), Math.cos(st.ry));      // 先把圈數拿掉，回正時走近的那一邊
  focusOn(R, null); if (W3D.reduced) { st.rx = RX_HOME; st.ry = 0; st.z = st.dist; } R.boost();
}
// 點到哪一顆主星（星標或它的名字）
function hitAnchor(R, cx, cy) {
  if (!R.anchors || !R.ovOn) return null;
  const rect = R.host.getBoundingClientRect(), sx = rect.width / (R.host.clientWidth || rect.width), x = (cx - rect.left) / sx, y = (cy - rect.top) / sx;
  for (let i = 0; i < R.anchors.length; i++) {
    const a = R.anchors[i]; if (!R.sys[a.k] || +a.op < 0.5) continue;
    const d = Math.hypot(a.x - x, a.y - y);
    if (d < 22) { R.hitA = d; return a; }
    if (a.lb && !a.el.classList.contains('mute') && x > a.x0 - 6 && x < a.x1 + 6 && y > a.y0 - 6 && y < a.y1 + 6) { R.hitA = Infinity; return a; }      // 名字：只有沒點到星的時候才算
  }
  return null;
}
// 靠近一系（k＝分類，null＝回到全景）。真正的移動在 frame() 裡
function focusOn(R, k) {
  const st = R.st; if (k && (!R.sys || !R.sys[k])) k = null;
  if ((st.focusK || null) === k) return;
  if (k) { if (!st.focusK) st.distBack = st.dist; st.dist = clamp((R.sys[k].R + 0.2) * 6.0 + 1.2, 4.4, 6.6); } else if (st.distBack) { st.dist = st.distBack; st.distBack = 0; }
  st.focusK = k; st.vy = 0; R.boost(); applyFocus(R);
}
// 把「靠近哪一系」寫到疊層上：其他分類的星標退後、名字收掉，星盤上其他分類的小點調暗。疊層重建之後也要再套一次
function applyFocus(R) {
  const k = R.st.focusK || null;
  if (R.ov) R.ov.classList.toggle('focus', !!k);
  if (R.anchors) R.anchors.forEach((a) => a.el.classList.toggle('mute', !!k && a.k !== k));
  const D = R.dial; if (D) for (let i = 0; i < D.mk.length; i++) if (D.mk[i]) D.mk[i].classList.toggle('dimc', !!k && !!D.who[i] && D.who[i].k !== k);      // 星盤留著，只把其他分類的小點調暗
}

/* ───────────────────────── 掛上去／拿下來 ───────────────────────── */
function attach(R, el, mode, graph, cb) {
  const first = !R.mode, modeChanged = R.mode !== mode;
  clearTimeout(idleT);                                             // 掛上去就代表在用：載入期間如果重畫過兩次，前一次留下的「45 秒後釋放」不能把正在用的場景收掉
  if (R.host.parentNode !== el) { R.resetGestures(); el.appendChild(R.host); R.st.touched = false; }      // 換了一個新的 #mstage＝頁面重畫過，提示文字也是新的
  R.cb = cb || {};
  // 換了一個人（graph.key＝角色）：星盤指的時間、靠近的那一系、選中的星都是上一位的，不能帶過來；星圖當成重新進場
  const keyChanged = graph.key != null && R.key != null && graph.key !== R.key; R.key = graph.key == null ? R.key : graph.key;
  if (keyChanged) { R.tCut = Infinity; R.st.sel = -1; R.st.focusK = null; R.st.distBack = 0; if (mode === 'stars') R.st.dist = clamp(R.st.dist, 6.6, R.st.maxD); }
  R.sel = graph.sel || null;
  const shelfMode = mode === 'shelf';
  R.world.visible = !shelfMode; R.shelf.visible = shelfMode; R.host.style.pointerEvents = shelfMode ? 'none' : '';
  if (mode !== 'stars' && R.ov) { R.ov.remove(); R.ov = null; R.anchors = []; }
  if (shelfMode) {
    R.sky.visible = false; R.deco.visible = false;               // 星圖的佈景（掛在鏡頭上的行星、星系）只在 frame() 裡開關，展台不走那裡，要自己收
    if (modeChanged) { R.mode = mode; R.shelfItems.forEach((it) => { it.s = 0; it.a = 0; }); }
    applyRes(R); R.stage.resize(); R.stage.start(); R.stage.fps = 30;
    requestAnimationFrame(() => requestAnimationFrame(() => R.host.classList.add('on')));
    return;
  }
  if (modeChanged) {
    const fromShelf = R.mode === 'shelf';
    R.mode = mode; const st = R.st;
    if (fromShelf) { st.z = null; R.tr = null; R.nodes.forEach((n) => { n.k = 0; }); st.sk = mode === 'core' ? 0 : 1; st.gin = 0; }       // 從展台回來：鏡頭直接就位，展品重新散開；「是不是星圖」也直接就位（不然看過星圖再從展廳回核心，會先看到一秒星系淡出）
    st.minD = mode === 'core' ? 6 : 3.4; st.maxD = mode === 'core' ? 10 : 12.5; st.dist = mode === 'core' ? 8.2 : DIST_HOME; st.hi = -1; st.touched = false; st.tilted = false; st.vx = 0; st.vy = 0; st.focusK = null; st.distBack = 0; st.raw = 0;
    R.tCut = Infinity;                                           // 每次進來都從今天開始（上一次停在過去的星盤不留著；減少動態時沒有進場重播，不重設的話一打開就是過去）
    if (first) { st.z = st.dist; st.k = mode === 'core' ? 0.2 : 0; const C = R.cam; if (mode !== 'core') { C.fov = CAM_STARS.fov; C.y = CAM_STARS.y; C.look = CAM_STARS.look; C.wy = CAM_STARS.wy; st.rx = RX_HOME; } }
  }
  const s2 = sig(graph);
  // 資料、相識天數變了要重建；頁面開著跨過午夜也要（星盤的「今天」是建盤那一刻的今天）
  if (modeChanged || s2 !== R.sig || Math.min(+graph.days || 0, T_SPAN / DAY) !== R.days || (mode === 'stars' && R.builtDay !== dayStart(Date.now()))) { R.trDone = false; setGraph(R, graph, mode, false); }
  else {
    for (let i = 0; i < R.nodes.length; i++) R.nodes[i].hits = +graph.nodes[i].hits || 0;      // 「被想起幾次」不影響版面，不用重建，抄過來就好
    if (mode === 'stars' && R.dial) { R.dial.key = ''; R.setTime(R.dial.t, 0); if (R.cb.sel) R.cb.sel(R.st.sel >= 0 ? R.nodes[R.st.sel].id : null); }      // 頁面重畫過（落款是新的 DOM）：把現在的時間與選取再說一次
  }
  applyRes(R);
  // 進場：星盤自己從相識第一天轉到今天，星星照發生的先後一顆顆亮起來。同一次開頁第二次進來只播短版；任何觸碰立刻結束；減少動態時直接到位
  const entered = modeChanged || keyChanged;
  if (entered) R.intro = null;
  if (entered && mode === 'stars' && R.dial && !W3D.reduced && R.dial.t1 > R.dial.t0 && R.dial.times.length) {
    R.intro = { t: 0, wait: first ? 0.3 : 0.85, dur: R.introSeen ? 0.9 : clamp(1.4 + R.dial.times.length * 0.03, 1.6, 2.4) };
    R.setTime(R.dial.t0, 0); R.nodes.forEach((n) => { if (n.when > R.tCut) { n.vis = 0; n.on = false; } });
  }
  if (R.ov) R.ov.classList.toggle('intro', !!R.intro);
  R.endIntro = () => { if (R.intro) { R.intro = null; R.introSeen = true; if (R.ov) R.ov.classList.remove('intro'); if (R.dial) R.setTime(R.dial.t1, 0); } };
  R.stage.resize(); R.stage.start(); R.boost();
  // 佔位的光球：等真的畫出一幀再淡掉
  const fb = el.querySelector('.mm-fallback');
  requestAnimationFrame(() => requestAnimationFrame(() => {
    R.host.classList.add('on');
    if (fb) { fb.classList.add('out'); setTimeout(() => { if (fb.parentNode) fb.remove(); }, 700); }
  }));
}
function mount(el, mode, graph, cb) {
  const my = ++seq; clearTimeout(idleT);
  last = { el, mode, graph, cb };
  if (backend === 'lite') return mode === 'shelf' ? false : liteMount(my);
  if (rt) { try { attach(rt, el, mode, graph, cb); return 'async'; } catch (e) { console.warn('[MM3D]', e); return toLite('attach') && 'async'; } }
  if (!building) building = build(el).then((R) => { rt = R; backend = 'w3d'; building = null; return R; }, (e) => { building = null; throw e; });
  building.then((R) => {
    if (my !== seq || !last || !last.el.isConnected) { parkSoon(); return; }
    attach(R, last.el, last.mode, last.graph, last.cb);
  }).catch((e) => { console.warn('[MM3D] 改用輕量版：', e && e.message); if (backend !== 'lite') toLite('build'); });
  return 'async';
}
function parkSoon() { clearTimeout(idleT); idleT = setTimeout(destroy, IDLE_MS); }
function unmount() {
  seq++;
  if (backend === 'lite') { if (window.MM3DLite) window.MM3DLite.unmount(); return; }
  if (!rt) return;
  rt.resetGestures(); rt.stage.stop(); rt.host.classList.remove('on');
  if (rt.host.parentNode) rt.host.parentNode.removeChild(rt.host);
  parkSoon();
}
function destroy() {
  if (!rt) return;
  const R = rt; rt = null; clearTimeout(R.lostT);
  if (R.ov) { R.ov.remove(); R.ov = null; }
  try { clearLayer(R); R.stage.dispose(); } catch (e) { /* 略過 */ }
  if (R.host.parentNode) R.host.parentNode.removeChild(R.host);
}
function fly() {
  if (backend === 'lite') { if (window.MM3DLite) window.MM3DLite.fly(); return; }
  const R = rt; if (!R || R.mode !== 'core') return;
  R.flyMesh.visible = true; R.st.fly = { t0: R.stage.time, from: new T.Vector3(3.2, 3.6, 1.5) }; R.boost();
}

/* ───────────────────────── 退路：輕量版 ───────────────────────── */
function toLite(why) {
  // 先把星圖那幾塊由 memory.js 管的介面收回原狀（展籤、「想起」、回到過去時改口的落款）：場景一拿掉就沒有人會再通知它們了
  if (rt && rt.cb) { const cb = rt.cb; try { if (cb.sel) cb.sel(null); if (cb.muse) cb.muse(null); if (cb.time) cb.time(null); } catch (e) { /* 略過 */ } }
  backend = 'lite'; destroy();
  try { document.documentElement.setAttribute('data-mm3d', 'lite:' + why); } catch (e) { /* 略過 */ }
  if (last && last.el && last.el.isConnected) liteMount(seq);
  return true;
}
function liteMount(my) {
  if (last && last.mode === 'shelf') { const sh = last.el.closest && last.el.closest('.mm-shelf'); if (sh) sh.classList.add('no3d'); return false; }   // 輕量版沒有材質展台：收成只剩文字按鈕
  const go = () => {
    if (my !== seq || !last || !last.el.isConnected || !window.MM3DLite) return false;
    const ok = window.MM3DLite.mount(last.el, last.mode, last.graph, last.cb);
    if (ok) { const fb = last.el.querySelector('.mm-fallback'); if (fb) fb.remove(); }
    return ok;
  };
  if (window.MM3DLite) return go() ? true : false;
  import('./memory-3d-lite.js').then(go, (e) => console.warn('[MM3D] 輕量版也載不起來', e));
  return 'async';
}

window.MM3D = {
  mount, unmount, fly,
  /** 星圖：選中某一段記憶（給 id），或取消選取（null）。記憶詳情關掉時 memory.js 會呼叫 select(null) */
  select(id) { const R = rt; if (!R || backend !== 'w3d') return; select(R, id == null ? -1 : R.nodes.findIndex((n) => n.id === id)); },
  /** 記憶詳情（抽屜）開著的時候把 3D 的幀率降下來；關掉再恢復 */
  calm(on) { const R = rt; if (!R || backend !== 'w3d') return; R.calm = !!on; R.gt = 0; R.gn = 0; R.bad = 0; if (on) R.stage.fps = 12; else { R.stage.fps = 30; R.boost(); } },
  get backend() { return backend; },
  /** 測試與除錯用：目前的場景 */
  get rt() { return rt; },
  /** 強制改用輕量版（測試退路用） */
  useLite() { toLite('forced'); }
};
window.dispatchEvent(new Event('mm3d-ready'));
