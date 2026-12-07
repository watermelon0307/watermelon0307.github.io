/* 餘溫・平行漫遊 WANDER — 城市產生器（window.WanderCity；不依賴 three，node 也能跑：node tools/wander-test/run.js）
   WanderCity.build(城市資料, { season, detail, debug }) → {
     mesh:{ pos, nor, col, uv, mat, idx, n, ni }   整座靜態城市（一個網格）。mat＝[窗型, 亂數種子, 夜間亮燈類別, 樹的搖晃量]
     nodes, edges, sig                             導航圖（路口、門口、園內的岔路、月台）；route(a, b, opt) → 路線；legs(route) → 走在人行道上的一段段移動；
                                                   sig＝這張圖的簽名（存檔靠它發現圖改過，見 wander-sim.js 的 load）
     pois, poi[id]                                 地點：{ pos:[x,z], top, door（節點）, spots:[節點…], zoneRect… }
     lamps, glows, clocks, ferris, show, boats, labels   給 wander-3d.js 的動態物件參數（路燈光點、招牌光點、鐘面、摩天輪、樂園煙火的位置、渡輪航線）
     height:{ data, n, size }                      建築高度圖（3D 用它算環境遮蔽；heightAt(x,z) 可查）
     solid(x, y, z, pad)                           這一點在不在房子裡（街景鏡頭不穿牆用）；groundY(x,z)＝這裡的地面高度（觀景平台、橋面比路面高）
     dbg（debug:true 才有）                        { boxes, trees, props }：建築外框、樹、路邊小物的位置，給 tools/wander-test/qa.js 檢查穿模
     toPlan(x,z)／warp(px,pz)／districtAt(x,z)     世界座標 ↔ 平面座標、這一點屬於哪一區 }
   做法：全部在「平面座標」（街道是橫平豎直的格線）裡排好，輸出時每個點再過一次平滑彎曲（warp），所以街道會微微彎、街區不是正矩形。
   建築不是亂數立方體：每個街區依所在分區挑一種「街區類型」（圍合式街廓、里弄排屋、板樓、裙樓＋塔樓、花園洋房、外灘大樓…），
   地標另外有各自的造型函式（LM）。窗戶、夜間窗光、路面標線都在著色器裡畫（wander-3d.js），這裡只給每個面的格數與類別。
   互不穿插（12/03 第三輪）：方盒照地圖的局部變形歪成平行四邊形（frameAt／shearFrom），牆才會和兩個方向的街都平行；
   樹、路燈、路邊的小東西都先查建築外框與彼此的佔位才放（wallDist／claim）；門口和園內小徑不穿過別的房子（attach／分區的 hub、paths）。
   改了排法之後跑一次 node tools/wander-test/qa.js，九項都要是 0。 */
(function (root) {
  'use strict';
  var DATA = root.WanderData || (typeof require === 'function' ? require('./wander-data.js') : null);
  var TAU = Math.PI * 2;

  function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
  function rng(seed) { var a = (seed >>> 0) || 0x9e3779b9; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hash3(x, z, s) { var h = Math.imul(x | 0, 73856093) ^ Math.imul(z | 0, 19349663) ^ Math.imul(s | 0, 83492791); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; h = Math.imul(h, 3266489917); h ^= h >>> 16; return h >>> 0; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function shade(c, k) { return [clamp(c[0] * k, 0, 255), clamp(c[1] * k, 0, 255), clamp(c[2] * k, 0, 255)]; }
  function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

  // ---------- 網格 ----------
  function Mesh(cap) {
    this.cap = cap || 65536; this.n = 0; this.ni = 0; this.icap = this.cap * 2;
    this.pos = new Float32Array(this.cap * 3); this.nor = new Int8Array(this.cap * 3); this.col = new Uint8Array(this.cap * 3);
    this.uv = new Float32Array(this.cap * 2); this.mat = new Uint8Array(this.cap * 4); this.idx = new Uint32Array(this.icap);
  }
  Mesh.prototype.grow = function () {
    var c = this.cap * 2, s = this; function g(A, a, k) { var b = new A(c * k); b.set(a); return b; }
    s.pos = g(Float32Array, s.pos, 3); s.nor = g(Int8Array, s.nor, 3); s.col = g(Uint8Array, s.col, 3); s.uv = g(Float32Array, s.uv, 2); s.mat = g(Uint8Array, s.mat, 4); s.cap = c;
  };
  Mesh.prototype.v = function (x, y, z, nx, ny, nz, c, u, v, m) {
    if (this.n >= this.cap) this.grow();
    var i = this.n++, p = i * 3;
    this.pos[p] = x; this.pos[p + 1] = y; this.pos[p + 2] = z; this.nor[p] = nx * 127; this.nor[p + 1] = ny * 127; this.nor[p + 2] = nz * 127;
    this.col[p] = c[0]; this.col[p + 1] = c[1]; this.col[p + 2] = c[2]; this.uv[i * 2] = u; this.uv[i * 2 + 1] = v;
    p = i * 4; this.mat[p] = m[0]; this.mat[p + 1] = m[1]; this.mat[p + 2] = m[2]; this.mat[p + 3] = m[3];
    return i;
  };
  Mesh.prototype.t = function (a, b, c) {
    if (this.ni + 3 > this.icap) { var k = new Uint32Array(this.icap * 2); k.set(this.idx); this.idx = k; this.icap *= 2; }
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  };
  /* 四邊形：從外面看依序是 左下、右下、右上、左上（逆時針），法線自動算；u 橫向、v 直向 */
  Mesh.prototype.q = function (ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, c, u0, v0, u1, v1, m) {
    var ux = bx - ax, uy = by - ay, uz = bz - az, vx = dx - ax, vy = dy - ay, vz = dz - az;
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (l < 1e-9) { vx = cx - ax; vy = cy - ay; vz = cz - az; nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx; l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; }
    nx /= l; ny /= l; nz /= l;
    var i0 = this.v(ax, ay, az, nx, ny, nz, c, u0, v0, m), i1 = this.v(bx, by, bz, nx, ny, nz, c, u1, v0, m), i2 = this.v(cx, cy, cz, nx, ny, nz, c, u1, v1, m), i3 = this.v(dx, dy, dz, nx, ny, nz, c, u0, v1, m);
    this.t(i0, i1, i2); this.t(i0, i2, i3);
  };
  /* 同上，但給一個「朝外的方向」，繞錯邊會自動左右對調（造型複雜、懶得推繞向時用） */
  Mesh.prototype.qo = function (A, B, C, D, c, u0, v0, u1, v1, m, ox, oy, oz) {
    var ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2];
    if (Math.abs(vx) + Math.abs(vy) + Math.abs(vz) < 1e-9) { vx = C[0] - A[0]; vy = C[1] - A[1]; vz = C[2] - A[2]; }
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * ox + ny * oy + nz * oz >= 0) this.q(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2], D[0], D[1], D[2], c, u0, v0, u1, v1, m);
    else this.q(B[0], B[1], B[2], A[0], A[1], A[2], D[0], D[1], D[2], C[0], C[1], C[2], c, u1, v0, u0, v1, m);
  };

  // 窗型（著色器用）與每種窗型的樓高、開間
  var ST = { plain: 0, res: 1, office: 2, curtain: 3, hist: 4, shop: 5, lilong: 6, leaf: 7, road: 8, mark: 9, pave: 10, grass: 11, sign: 12, pond: 14, zebra: 15, roof: 16, tile: 17, stone: 18, brick: 19, palace: 20, redwall: 21, marble: 22, glaze: 23, bark: 24, screen: 25 };   // 16 平屋頂（uv 是公尺）17 瓦屋頂 18 石牆 19 胡同灰磚 20 殿身（紅柱槅扇彩畫）21 紅牆 22 漢白玉台基
  var FH = [3.2, 3.1, 3.7, 3.9, 4.4, 3.3, 3.2], BAY = [3.2, 3.2, 3.6, 1.7, 4.2, 3.2, 3.4];
  // 夜間亮燈類別：1 住宅 2 辦公 3 商業 4 地標洗牆光 5 地標彩光 6 招牌
  var CL = { none: 0, res: 1, office: 2, shop: 3, flood: 4, glow: 5, sign: 6, rainbow: 7 };

  function build(def, opts) {
    opts = opts || {};
    var PAL = DATA.PALETTE, SEA = DATA.SEASONS[opts.season || 'winter'] || DATA.SEASONS.winter, hs = def.hScale || 1, RW = def.roadW;
    if (def.evergreen && SEA.bare) SEA = DATA.SEASONS.summer;   // 四季常綠的城市（廣州）：秋冬的樹不變黃、不落葉
    var C = {}; Object.keys(PAL).forEach(function (k) { if (typeof PAL[k] === 'string') C[k] = hex(PAL[k]); });
    var ACC = PAL.accents.map(hex), TREEC = SEA.trees.map(hex), BLOS = SEA.blossom ? hex(SEA.blossom) : null;
    var WALLS = [C.wall, C.wall2, C.wall3, C.wall4], HIST = [C.historic, C.historic2, C.historic3, C.historic4];
    var M = new Mesh(1 << 17), lamps = [], glows = [], boxes = [] /* 建築外框，每 9 格一筆：x, z, cos, sin, 半寬, 半深, 牆頂, 底, 剪切 k */, clocks = [], labels = [], ferris = null, show = null, piers = {}, ELEV = [] /* 山丘：一個個 fn(平面 x, z)→地面高度（景山、北海的島） */;
    var marks = {}, imarks = {}, markN = 0, treeN = 0; function mark(k) { marks[k] = (marks[k] || 0) + M.n - markN; markN = M.n; imarks[k] = M.ni; }   // imarks＝各階段結束時的索引位置（地面最先畫，「3D 建築」圖層關掉時只畫到地面為止）
    var wq = def.warp, cr = Math.cos(wq.rot), sr = Math.sin(wq.rot), _w = [0, 0], _w2 = [0, 0];
    function W(x, z, o) {
      var X = x + wq.a1 * Math.sin(z / wq.l1 + wq.p1) + wq.a2 * Math.sin(z / wq.l2 + x / wq.m2 + wq.p2);
      var Z = z + wq.b1 * Math.sin(x / wq.n1 + wq.q1) + wq.b2 * Math.sin(x / wq.n2 - z / wq.o2 + wq.q2);
      o[0] = X * cr - Z * sr; o[1] = X * sr + Z * cr; return o;
    }
    function wp(x, z) { return W(x, z, [0, 0]); }
    function ang(x, z) { W(x - 2, z, _w); W(x + 2, z, _w2); var dx = _w2[0] - _w[0], dz = _w2[1] - _w[1], l = Math.sqrt(dx * dx + dz * dz) || 1; return [dx / l, dz / l]; }
    /* 平面上這一點的「局部變形」：ca,sa＝平面 x 軸在世界裡的方向；su＝x 方向的伸縮；sv＝z 方向的伸縮（量在 x 軸的垂直方向上）；k＝z 軸往 x 軸歪了多少（tan）。
       地圖的變形不是純旋轉：東西向和南北向的街並不完全垂直（人民廣場、南京路一帶差到十度）。方盒如果只跟著 x 軸轉，南北向的牆就會和街道夾一個角、牆角插進人行道甚至車道；
       所以 pbox／pfrust 蓋完之後會照 k 把自己歪成平行四邊形（shearFrom），牆才會同時和兩個方向的街平行，相鄰的量體也才接得起來 */
    function frameAt(x, z) {
      W(x - 2, z, _w); W(x + 2, z, _w2); var dx = (_w2[0] - _w[0]) / 4, dz = (_w2[1] - _w[1]) / 4, su = Math.sqrt(dx * dx + dz * dz) || 1, ca = dx / su, sa = dz / su;
      W(x, z - 2, _w); W(x, z + 2, _w2); var vx = (_w2[0] - _w[0]) / 4, vz = (_w2[1] - _w[1]) / 4, al = vx * ca + vz * sa, pe = -vx * sa + vz * ca; if (pe < 0.3) { pe = 1; al = 0; }
      return { ca: ca, sa: sa, su: su, sv: pe, k: al / pe };
    }
    /* v0 之後新加的頂點，以 (wx,wz) 為中心沿 a 方向剪切：每個點沿 a 移動「k × 它在垂直方向上離中心多遠」；法線跟著修 */
    function shearFrom(v0, wx, wz, a, k) {
      if (Math.abs(k) < 0.003) return;
      for (var i = v0; i < M.n; i++) {
        var p = i * 3, lz = -(M.pos[p] - wx) * a[1] + (M.pos[p + 2] - wz) * a[0]; M.pos[p] += k * lz * a[0]; M.pos[p + 2] += k * lz * a[1];
        var nx = M.nor[p] / 127, ny = M.nor[p + 1] / 127, nz = M.nor[p + 2] / 127, nu = nx * a[0] + nz * a[1], nv = -nx * a[1] + nz * a[0] - k * (nx * a[0] + nz * a[1]), gx = nu * a[0] - nv * a[1], gz = nu * a[1] + nv * a[0], l = Math.sqrt(gx * gx + ny * ny + gz * gz) || 1;
        M.nor[p] = gx / l * 127; M.nor[p + 1] = ny / l * 127; M.nor[p + 2] = gz / l * 127;
      }
    }
    /* 牆面朝外的方向：平面座標的 (ox,oz) → 世界（南北向的牆跟著剪切轉了一點） */
    function wallDir(px, pz, ox, oz) { var F = frameAt(px, pz), lu = ox, lv = oz - F.k * ox, l = Math.sqrt(lu * lu + lv * lv) || 1; lu /= l; lv /= l; return [F.ca * lu - F.sa * lv, F.sa * lu + F.ca * lv]; }
    function toPlan(x, z) {
      var X = x * cr + z * sr, Z = -x * sr + z * cr, px = X, pz = Z;
      for (var i = 0; i < 6; i++) {
        var nx = X - (wq.a1 * Math.sin(pz / wq.l1 + wq.p1) + wq.a2 * Math.sin(pz / wq.l2 + px / wq.m2 + wq.p2));
        var nz = Z - (wq.b1 * Math.sin(px / wq.n1 + wq.q1) + wq.b2 * Math.sin(px / wq.n2 - pz / wq.o2 + wq.q2));
        px = nx; pz = nz;
      }
      return [px, pz];
    }
    function m4(st, seed, cl, sway) { return [st | 0, seed | 0, cl | 0, sway | 0]; }
    var M0 = m4(0, 0, 0, 0), MTILE = m4(ST.tile, 0, 0, 0), MGLZ = m4(ST.glaze, 0, 0, 0);
    var DBG = opts.debug ? { trees: [], props: [] } : null;   // 檢查用（tools/wander-test/qa.js）：樹與街道小物的位置
    var DET = opts.detail == null ? 1 : +opts.detail;   // 細節量（1 全開、0 只留基本造型）：屋頂設備、路邊的車、老虎窗這些。只影響外觀，路網與地點完全一樣

    // ---------- 基本造型（世界座標）----------
    /* 方盒：中心、方向（ca,sa＝本地 x 軸）、半寬 hw（沿 x）、半深 hd（沿 z）。par＝女兒牆高（牆比屋頂高一點）。牆的 uv 是「開間數 × 樓層數」 */
    function wbox(cx, cz, ca, sa, hw, hd, y0, y1, par, cw, mw, crf, mr, bay, fh, noTop) {
      var ux = ca * hw, uz = sa * hw, vx = -sa * hd, vz = ca * hd;
      var x0 = cx - ux - vx, z0 = cz - uz - vz, x1 = cx + ux - vx, z1 = cz + uz - vz, x2 = cx + ux + vx, z2 = cz + uz + vz, x3 = cx - ux + vx, z3 = cz - uz + vz;
      var H = y1 - y0, nf = Math.max(1, Math.round(H / fh)), nu = Math.max(1, Math.round(2 * hw / bay)), nv = Math.max(1, Math.round(2 * hd / bay));
      var yt = y1 + par, vt = nf + (par ? 0.3 : 0);
      if (par) mw = [mw[0], mw[1], mw[2], Math.min(250, nf)];   // 有女兒牆：材質第四格放樓層數，shader 知道最上面那一截不開窗、畫壓頂
      M.q(x1, y0, z1, x0, y0, z0, x0, yt, z0, x1, yt, z1, cw, 0, 0, nu, vt, mw);
      M.q(x2, y0, z2, x1, y0, z1, x1, yt, z1, x2, yt, z2, cw, 0, 0, nv, vt, mw);
      M.q(x3, y0, z3, x2, y0, z2, x2, yt, z2, x3, yt, z3, cw, 0, 0, nu, vt, mw);
      M.q(x0, y0, z0, x3, y0, z3, x3, yt, z3, x0, yt, z0, cw, 0, 0, nv, vt, mw);
      if (!noTop) { if (mr[0] === ST.roof) M.q(x0, y1, z0, x3, y1, z3, x2, y1, z2, x1, y1, z1, crf, 0, 0, 2 * hd, 2 * hw, mr); else M.q(x0, y1, z0, x3, y1, z3, x2, y1, z2, x1, y1, z1, crf, 0, 0, 1, 1, mr); }
      if (par > 0.4 && hw > 2.4 && hd > 2.4 && !noTop && DET > 0) {   // 女兒牆的內側：從上面看屋頂是凹下去的一個淺盤
        var ci = [cw[0] * 0.9, cw[1] * 0.9, cw[2] * 0.9];
        M.q(x0, y1, z0, x1, y1, z1, x1, yt, z1, x0, yt, z0, ci, 0, 0, 1, 1, M0); M.q(x1, y1, z1, x2, y1, z2, x2, yt, z2, x1, yt, z1, ci, 0, 0, 1, 1, M0);
        M.q(x2, y1, z2, x3, y1, z3, x3, yt, z3, x2, yt, z2, ci, 0, 0, 1, 1, M0); M.q(x3, y1, z3, x0, y1, z0, x0, yt, z0, x3, yt, z3, ci, 0, 0, 1, 1, M0);
      }
    }
    /* 矩形 → 矩形的角錐台（塔樓收分、四坡屋頂、錐頂）。top＝要不要封頂 */
    function frust(cx, cz, ca, sa, hw0, hd0, y0, hw1, hd1, y1, c, m, bay, fh, top, ctop) {
      function P(hw, hd, sx, sz, y) { return [cx + ca * hw * sx - sa * hd * sz, y, cz + sa * hw * sx + ca * hd * sz]; }
      var S = [[-1, -1], [1, -1], [1, 1], [-1, 1]], nf = Math.max(1, Math.round((y1 - y0) / (fh || 3.6)));
      var out = [[sa, 0, -ca], [ca, 0, sa], [-sa, 0, ca], [-ca, 0, -sa]];
      for (var i = 0; i < 4; i++) {
        var a = S[i], b = S[(i + 1) % 4], len = (i % 2 === 0 ? hw0 : hd0) * 2, nu = Math.max(1, Math.round(len / (bay || 3.4))), o = out[i];
        M.qo(P(hw0, hd0, a[0], a[1], y0), P(hw0, hd0, b[0], b[1], y0), P(hw1, hd1, b[0], b[1], y1), P(hw1, hd1, a[0], a[1], y1), c, 0, 0, nu, nf, m, o[0], 0.35, o[2]);
      }
      if (top && hw1 > 0.05 && hd1 > 0.05) M.qo(P(hw1, hd1, -1, -1, y1), P(hw1, hd1, -1, 1, y1), P(hw1, hd1, 1, 1, y1), P(hw1, hd1, 1, -1, y1), ctop || c, 0, 0, 1, 1, M0, 0, 1, 0);
    }
    /* 雙坡屋頂（屋脊沿本地 x）。山牆三角用牆色 */
    function gable(cx, cz, ca, sa, hw, hd, y, rise, ov, crf, cw, mt) {
      var e = hd + ov, ye = y - ov * rise / hd, R0 = [cx - ca * hw, y + rise, cz - sa * hw], R1 = [cx + ca * hw, y + rise, cz + sa * hw];   // 簷口照屋面的斜率往下延伸：屋面剛好壓在牆頂上，簷下不會露縫
      var E0 = [cx - ca * hw + sa * e, ye, cz - sa * hw - ca * e], E1 = [cx + ca * hw + sa * e, ye, cz + sa * hw - ca * e];
      var E2 = [cx + ca * hw - sa * e, ye, cz + sa * hw + ca * e], E3 = [cx - ca * hw - sa * e, ye, cz - sa * hw + ca * e];
      M.qo(E1, E0, R0, R1, crf, 0, 0, 1, 1, mt || MTILE, sa, 1, -ca); M.qo(E3, E2, R1, R0, crf, 0, 0, 1, 1, mt || MTILE, -sa, 1, ca);
      var G0 = [cx - ca * hw + sa * hd, y, cz - sa * hw - ca * hd], G1 = [cx + ca * hw + sa * hd, y, cz + sa * hw - ca * hd], G2 = [cx + ca * hw - sa * hd, y, cz + sa * hw + ca * hd], G3 = [cx - ca * hw - sa * hd, y, cz - sa * hw + ca * hd];
      M.qo(G2, G1, R1, R1, cw, 0, 0, 1, 1, M0, ca, 0, sa); M.qo(G0, G3, R0, R0, cw, 0, 0, 1, 1, M0, -ca, 0, -sa);
    }
    /* 四坡屋頂（長邊當屋脊）＝角錐台收成一條線 */
    function hip(cx, cz, ca, sa, hw, hd, y, rise, ov, crf) {
      var ye = y - ov * rise / Math.min(hw, hd);
      if (hw >= hd) frust(cx, cz, ca, sa, hw + ov, hd + ov, ye, Math.max(0.05, hw - hd), 0.05, y + rise, crf, MTILE, 99, 99, false);
      else frust(cx, cz, ca, sa, hw + ov, hd + ov, ye, 0.05, Math.max(0.05, hd - hw), y + rise, crf, MTILE, 99, 99, false);
    }
    /* 中式重檐：下面一圈寬出簷，上面再收一個四坡頂 */
    function pagodaRoof(cx, cz, ca, sa, hw, hd, y, crf) {
      frust(cx, cz, ca, sa, hw + 2.1, hd + 2.1, y - 0.2, hw * 0.74, hd * 0.74, y + 1.25, crf, MTILE, 99, 99, false);
      hip(cx, cz, ca, sa, hw * 0.74, hd * 0.74, y + 1.25, Math.min(hw, hd) * 0.62 + 0.8, 0.5, shade(crf, 0.94));
    }
    /* 旋轉體：prof＝[[半徑, 高度],…]（由下往上），法線平滑。地標的球、圓頂、塔身、噴泉都用它 */
    function lathe(cx, cz, prof, seg, c, m, bay, fh) {
      for (var k = 0; k < prof.length - 1; k++) {
        var r0 = prof[k][0], y0 = prof[k][1], r1 = prof[k + 1][0], y1 = prof[k + 1][1], dr = r1 - r0, dy = y1 - y0, l = Math.sqrt(dr * dr + dy * dy) || 1, nr = dy / l, ny = -dr / l;
        var nb = Math.max(1, Math.round(TAU * Math.max(r0, r1) / (bay || 3.4))), nf = Math.max(1, Math.round(Math.abs(dy) / (fh || 3.6)));
        for (var s = 0; s < seg; s++) {
          var a0 = s / seg * TAU, a1 = (s + 1) / seg * TAU, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1), u0 = s / seg * nb, u1 = (s + 1) / seg * nb;
          var i0 = M.v(cx + r0 * c1, y0, cz + r0 * s1, nr * c1, ny, nr * s1, c, u1, 0, m), i1 = M.v(cx + r0 * c0, y0, cz + r0 * s0, nr * c0, ny, nr * s0, c, u0, 0, m);
          var i2 = M.v(cx + r1 * c0, y1, cz + r1 * s0, nr * c0, ny, nr * s0, c, u0, nf, m), i3 = M.v(cx + r1 * c1, y1, cz + r1 * s1, nr * c1, ny, nr * s1, c, u1, nf, m);
          M.t(i0, i1, i2); M.t(i0, i2, i3);
        }
      }
    }
    function sphereProf(r, cy, n) { var p = []; for (var i = 0; i <= n; i++) { var a = -Math.PI / 2 + Math.PI * i / n; p.push([Math.max(0.02, r * Math.cos(a)), cy + r * Math.sin(a)]); } return p; }
    function domeProf(r, y, n, squash) { var p = []; for (var i = 0; i <= n; i++) { var a = Math.PI / 2 * i / n; p.push([Math.max(0.02, r * Math.cos(a)), y + r * (squash || 1) * Math.sin(a)]); } return p; }
    /* 沿一條線段的細長方柱（橋的桁架、摩天輪支架、欄杆、燈桿） */
    function beam(ax, ay, az, bx, by, bz, t, c, m) {
      var dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= l; dy /= l; dz /= l;
      var ux = 0, uy = 1, uz = 0; if (Math.abs(dy) > 0.9) { ux = 1; uy = 0; }
      var sx = dy * uz - dz * uy, sy = dz * ux - dx * uz, sz = dx * uy - dy * ux, sl = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1; sx *= t / 2 / sl; sy *= t / 2 / sl; sz *= t / 2 / sl;
      var wx = sy * dz - sz * dy, wy = sz * dx - sx * dz, wz = sx * dy - sy * dx, wl = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1; wx *= t / 2 / wl; wy *= t / 2 / wl; wz *= t / 2 / wl;
      var O = [[sx + wx, sy + wy, sz + wz], [-sx + wx, -sy + wy, -sz + wz], [-sx - wx, -sy - wy, -sz - wz], [sx - wx, sy - wy, sz - wz]];
      for (var i = 0; i < 4; i++) {
        var p = O[i], q = O[(i + 1) % 4];
        M.qo([ax + p[0], ay + p[1], az + p[2]], [ax + q[0], ay + q[1], az + q[2]], [bx + q[0], by + q[1], bz + q[2]], [bx + p[0], by + p[1], bz + p[2]], c, 0, 0, 1, 1, m || M0, p[0] + q[0], p[1] + q[1], p[2] + q[2]);
      }
    }
    /* 凸多邊形柱（世界座標的點）：牆＋屋頂 */
    function prism(pts, y0, y1, cw, mw, crf, mr, bay, fh, noWall) {
      var n = pts.length, gx = 0, gz = 0, i; for (i = 0; i < n; i++) { gx += pts[i][0]; gz += pts[i][1]; } gx /= n; gz /= n;
      var nf = Math.max(1, Math.round((y1 - y0) / (fh || 3.2)));
      if (!noWall) for (i = 0; i < n; i++) {
        var a = pts[i], b = pts[(i + 1) % n], mx = (a[0] + b[0]) / 2 - gx, mz = (a[1] + b[1]) / 2 - gz, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        M.qo([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], cw, 0, 0, Math.max(1, Math.round(len / (bay || 3.2))), nf, mw, mx, 0, mz);
      }
      var ic = M.v(gx, y1, gz, 0, 1, 0, crf, 0.5, 0.5, mr), first = -1, prev = -1;
      var area = 0; for (i = 0; i < n; i++) { var p = pts[i], q2 = pts[(i + 1) % n]; area += p[0] * q2[1] - q2[0] * p[1]; }
      for (i = 0; i < n; i++) { var id = M.v(pts[i][0], y1, pts[i][1], 0, 1, 0, crf, 0, 0, mr); if (first < 0) first = id; if (prev >= 0) { if (area > 0) M.t(ic, id, prev); else M.t(ic, prev, id); } prev = id; }
      if (area > 0) M.t(ic, first, prev); else M.t(ic, prev, first);
    }
    /* 樹：共用頂點的低面數樹冠（平滑法線、越高搖越多）＋樹幹 */
    /* 老虎窗：里弄的斜屋頂上凸出來的小窗（屋脊沿本地 x）。材質第四格放 254＝這面牆沒有「一樓」（不畫門） */
    function dormers(cx, cz, ca, sa, L, D, y, rise, cw, seed, crf) {
      var n = Math.round((2 * L - 2) / 14); if (n < 1 || D < 2.6) return;
      var md = [ST.lilong, seed, CL.res, 254], step = (2 * L - 4) / n;
      for (var i = 0; i < n; i++) {
        var lx = -L + 2 + (i + 0.5) * step, sd = (hash3(Math.round(cx * 3) + i, Math.round(cz * 3), 31) & 1) ? 1 : -1, lz = sd * D * 0.5;
        wbox(cx + ca * lx - sa * lz, cz + sa * lx + ca * lz, ca, sa, 0.85, D * 0.29, y + rise * 0.2, y + rise * 0.2 + 1.3, 0, cw, md, [crf[0] * 0.94, crf[1] * 0.94, crf[2] * 0.94], M0, 9, 9);
      }
    }
    /* 樹：四角樹幹＋三圈六邊的樹冠（每個頂點的半徑略有不同，輪廓不是規則的菱形）。落葉的樹冠小而淡。
       tree() 只是先記下來；等房子全部蓋完，plantTrees() 再一棵棵檢查位置後才真的種（見「互不穿插」那一段） */
    var TQ = [];
    var TK = [], curKind = null, FLORA = def.flora || null;
    function tree(x, z, h, r, c, bare, ux, uz) { TQ.push(x, z, h, r, c, bare ? 1 : 0, ux || 0, uz || 0); TK.push(curKind); }   // ux,uz＝這棵樹可以沿著挪的方向（行道樹是街道的方向）
    function treeMesh(x, z, h, r, c, bare, kind) {
      if (kind === 'palm') { r = Math.min(r, 2.4); bare = false; }
      if (DBG) DBG.trees.push(x, z, h, bare ? r * 0.62 : r);
      treeN++; var tc = kind === 'bamboo' ? [150, 170, 120] : kind === 'palm' ? [158, 146, 128] : [150, 139, 126], th = kind === 'palm' ? h * 0.8 : kind === 'bamboo' ? h * 0.2 : h * 0.36, t = kind === 'palm' ? 0.2 : 0.16 + h * 0.012, i, k, seg = 6, base = M.n, hh = hash3(Math.round(x * 5), Math.round(z * 5), 97);
      var MB = m4(ST.bark, kind === 'plane' ? 1 : kind === 'palm' ? 2 : kind === 'bamboo' ? 3 : 0, 0, 0), TS = DET > 0.5 ? 5 : 4;
      if (kind === 'plane') tc = [186, 180, 160];
      for (i = 0; i < TS; i++) { var a = i / TS * TAU + 0.6, cx = Math.cos(a), sz = Math.sin(a); M.v(x + cx * t, 0, z + sz * t, cx, 0, sz, tc, 0, 0, MB); M.v(x + cx * t * 0.7, th + h * 0.1, z + sz * t * 0.7, cx, 0, sz, tc, 0, 1, MB); }
      for (i = 0; i < TS; i++) { var a0 = base + i * 2, a1 = base + ((i + 1) % TS) * 2; M.t(a1, a0, a0 + 1); M.t(a1, a0 + 1, a1 + 1); }
      if (DET > 0.5 && kind !== 'palm' && kind !== 'bamboo') { var fb = M.n, fr = t * 1.9; for (i = 0; i < TS; i++) { var af = i / TS * TAU + 0.6; M.v(x + Math.cos(af) * fr, 0, z + Math.sin(af) * fr, Math.cos(af) * 0.7, 0.7, Math.sin(af) * 0.7, shade(tc, 0.9), 0, 0, MB); M.v(x + Math.cos(af) * t * 0.98, 0.55, z + Math.sin(af) * t * 0.98, Math.cos(af), 0.2, Math.sin(af), tc, 0, 0.2, MB); }
        for (i = 0; i < TS; i++) { var f0 = fb + i * 2, f1 = fb + ((i + 1) % TS) * 2; M.t(f1, f0, f0 + 1); M.t(f1, f0 + 1, f1 + 1); } }   // 根部往外張
      if (kind === 'palm') {   // 棕櫚：細高的樹幹，頂上一圈往外垂的葉子
        var py = th + h * 0.1, nf = DET > 0.5 ? 8 : 6, pr0 = (x * 3.7 + z * 1.9) % TAU, pc = M.v(x, py + 0.5, z, 0, 1, 0, shade(c, 1.06), 0, 0, m4(ST.leaf, 0, 0, 60));
        var r0 = r; for (i = 0; i < nf; i++) { var pa = pr0 + i / nf * TAU, pcx = Math.cos(pa), psz = Math.sin(pa), wv = 0.42, lift = (i % 2) * 0.5, pq = 0; r = r0;
          if (BG) while (pq++ < 12 && r > 0.5 && (wallDist(x + pcx * r, z + psz * r, py - 2 - ROOFH, null) < CROWN_GAP || wallDist(x + pcx * r * 0.5 - psz * wv, z + psz * r * 0.5 + pcx * wv, py - ROOFH, null) < CROWN_GAP || wallDist(x + pcx * r * 0.5 + psz * wv, z + psz * r * 0.5 - pcx * wv, py - ROOFH, null) < CROWN_GAP)) { r *= 0.8; wv *= 0.8; }
          var m1 = M.v(x + pcx * r * 0.5 - psz * wv, py + 0.55 + lift, z + psz * r * 0.5 + pcx * wv, 0, 1, 0, c, 0, 0, m4(ST.leaf, 0, 0, 150)), m2 = M.v(x + pcx * r * 0.5 + psz * wv, py + 0.55 + lift, z + psz * r * 0.5 - pcx * wv, 0, 1, 0, c, 0, 0, m4(ST.leaf, 0, 0, 150)), tp = M.v(x + pcx * r, py - r * 0.42 + lift, z + psz * r, pcx * 0.5, 0.85, psz * 0.5, shade(c, 0.9), 0, 0, m4(ST.leaf, 0, 0, 255));
          M.t(pc, m1, m2); M.t(pc, m2, m1); M.t(m1, tp, m2); M.t(m1, m2, tp); }
        return;
      }
      if (bare) { r *= 0.62; c = mixc(c, [168, 160, 148], 0.7); }
      if (kind === 'bamboo') r *= 0.62; else if (kind === 'pine') r *= 0.82;
      var y0 = th * 0.85, ch = h - y0, rot = (x * 7.3 + z * 3.1) % TAU;
      var lo = bare || DET <= 0;   // 落葉的樹、或細節關掉時：兩圈五邊就好
      if (lo) seg = 5; else if (DET > 0.5 && r > 2.6) seg = 7;
      var RY = lo ? [0.42, 0.78] : [0.26, 0.54, 0.80], RR = lo ? [1, 0.66] : [0.74, 1, 0.66], RN = lo ? [-0.1, 0.6] : [-0.45, 0.05, 0.6], RS = lo ? [1, 1.05] : [0.9, 1, 1.07], SW = lo ? [150, 255] : [90, 160, 235], rings = [];
      if (!lo && DET > 0.5 && kind !== 'pine' && kind !== 'bamboo') { RY = [0.13, 0.38, 0.63, 0.85]; RR = [0.58, 0.95, 1, 0.68]; RN = [-0.62, -0.18, 0.22, 0.66]; RS = [0.86, 0.95, 1.02, 1.08]; SW = [80, 130, 190, 240]; }   // 高細節：四圈，樹冠比較圓、底是平的
      if (!lo && kind === 'willow') { RY = [-0.16, 0.2, 0.58, 0.84]; RR = [0.84, 1, 0.84, 0.5]; RN = [-0.15, 0.05, 0.4, 0.7]; RS = [0.84, 0.95, 1.03, 1.1]; SW = [255, 210, 130, 90]; }   // 柳樹：樹冠往下垂成一圈簾子，下襬最會晃
      else if (kind === 'pine') { RY = lo ? [0.08, 0.6] : [0.04, 0.4, 0.74]; RR = lo ? [1, 0.45] : [1, 0.62, 0.3]; RN = lo ? [0.2, 0.4] : [0.15, 0.3, 0.4]; }   // 松：圓錐
      else if (!lo && kind === 'banyan') { if (RY.length === 4) { RY = [0.14, 0.34, 0.56, 0.76]; RR = [0.7, 1, 1, 0.74]; } else { RY = [0.18, 0.44, 0.7]; RR = [0.86, 1, 0.84]; } }
      else if (!lo && kind === 'plane') { if (RY.length === 4) { RY = [0.2, 0.46, 0.68, 0.87]; RR = [0.5, 0.86, 1, 0.74]; } else { RY = [0.3, 0.6, 0.84]; RR = [0.7, 1, 0.82]; } }   // 梧桐（懸鈴木）：樹冠往上張開   // 榕樹：又寬又扁
      else if (!lo && kind === 'bamboo') { RY = [0.12, 0.5, 0.86]; RR = [0.7, 1, 0.55]; SW = [140, 210, 255]; }
      var NR = RY.length;
      var b0 = M.v(x, y0, z, 0, -1, 0, shade(c, 0.84), 0, 0, m4(ST.leaf, 0, 0, 50));
      var tight = BG && wallDist(x, z, y0 - ROOFH, null) < r * 1.2 + CROWN_GAP;   // 旁邊有牆：樹冠靠牆那一側往內收（像修剪過的行道樹），不插進牆裡
      for (k = 0; k < NR; k++) {
        rings.push(M.n); var mk = m4(ST.leaf, 0, 0, SW[k]), ck = shade(c, RS[k]);
        for (i = 0; i < seg; i++) {
          var a2 = rot + (i + (k % 2) * 0.5) / seg * TAU, jr = 0.86 + ((hh >>> ((i + k * 6) % 24)) & 7) / 7 * 0.26, rr = r * RR[k] * jr, ca2 = Math.cos(a2), sa2 = Math.sin(a2), nl = Math.sqrt(1 - RN[k] * RN[k]), vy = y0 + ch * (RY[k] + (((hh >>> (i + k)) & 3) - 1.5) * 0.02);
          if (tight) { var q = 0; while (q++ < 14 && rr > 0.3 && wallDist(x + ca2 * rr, z + sa2 * rr, vy - ROOFH, null) < CROWN_GAP) rr *= 0.86; }
          M.v(x + ca2 * rr, vy, z + sa2 * rr, ca2 * nl, RN[k], sa2 * nl, ck, 0, 0, mk);
        }
      }
      var top = M.v(x, h, z, 0, 1, 0, shade(c, 1.1), 0, 0, m4(ST.leaf, 0, 0, 255));
      for (i = 0; i < seg; i++) {
        var j = (i + 1) % seg;
        M.t(b0, rings[0] + i, rings[0] + j);
        for (k = 0; k + 1 < NR; k++) { M.t(rings[k] + j, rings[k] + i, rings[k + 1] + i); M.t(rings[k] + j, rings[k + 1] + i, rings[k + 1] + j); }
        M.t(rings[NR - 1] + j, rings[NR - 1] + i, top);
      }
      if (lo || tight || DET <= 0.5 || kind === 'pine' || kind === 'willow' || kind === 'bamboo') return;
      /* 側邊再長兩團小樹冠：輪廓不再是一顆球（旁邊有牆的行道樹不長，免得插進牆裡） */
      for (k = 0; k < 2; k++) {
        var la = rot + 1.1 + k * (2.2 + ((hh >>> (k * 5)) & 7) * 0.12), lr = r * (0.46 - k * 0.06), ld = r * 0.52, lx = x + Math.cos(la) * ld, lz = z + Math.sin(la) * ld, ly = y0 + ch * (kind === 'banyan' ? 0.36 : 0.4 + k * 0.16), lc = shade(c, k ? 1.05 : 0.93), lb = M.v(lx, ly - lr * 0.55, lz, 0, -1, 0, shade(lc, 0.86), 0, 0, m4(ST.leaf, 0, 0, 120)), l0 = M.n;
        for (i = 0; i < 5; i++) { var a3 = la + i / 5 * TAU; M.v(lx + Math.cos(a3) * lr, ly, lz + Math.sin(a3) * lr, Math.cos(a3), 0.1, Math.sin(a3), lc, 0, 0, m4(ST.leaf, 0, 0, 190)); }
        var lt = M.v(lx, ly + lr * 0.8, lz, 0, 1, 0, shade(lc, 1.08), 0, 0, m4(ST.leaf, 0, 0, 240));
        for (i = 0; i < 5; i++) { var j2 = (i + 1) % 5; M.t(lb, l0 + i, l0 + j2); M.t(l0 + j2, l0 + i, lt); }
      }
      if (kind === 'banyan') for (k = 0; k < 3; k++) { var ra = rot + k * 2.1, rx2 = x + Math.cos(ra) * r * 0.45, rz2 = z + Math.sin(ra) * r * 0.45, v0 = M.n, rc2 = [128, 116, 102];   // 氣根：從樹冠垂到地上的幾條細線
        M.v(rx2 - 0.05, 0, rz2, 0, 0, 1, rc2, 0, 0, M0); M.v(rx2 + 0.05, 0, rz2, 0, 0, 1, rc2, 0, 0, M0); M.v(rx2 + 0.05, y0 + ch * 0.3, rz2, 0, 0, 1, rc2, 0, 1, M0); M.v(rx2 - 0.05, y0 + ch * 0.3, rz2, 0, 0, 1, rc2, 0, 1, M0);
        M.t(v0, v0 + 1, v0 + 2); M.t(v0, v0 + 2, v0 + 3); M.t(v0, v0 + 2, v0 + 1); M.t(v0, v0 + 3, v0 + 2); }
    }

    // ---------- 平面座標的造型（輸出時過 warp）----------
    function pbox(x0, z0, x1, z1, y0, y1, o) {
      if (x1 - x0 < 0.2 || z1 - z0 < 0.2 || y1 - y0 < 0.02) return null;
      o = o || {};
      var cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; W(cx, cz, _w); var wx = _w[0], wz = _w[1], F = frameAt(cx, cz), a = [F.ca, F.sa], hw = (x1 - x0) / 2 * F.su, hd = (z1 - z0) / 2 * F.sv, v0 = M.n;
      var st = o.st || 0, fh = o.fh || FH[st] || 3.2, bay = o.bay || BAY[st] || 3.2, cw = o.c || C.wall, mw = m4(st, o.seed == null ? hash3(cx, cz, 7) & 255 : o.seed, o.cl || 0, 0);
      var nf = Math.max(1, Math.round((y1 - y0) / fh)), par = o.par ? 0.3 * (y1 - y0) / nf : 0, roof = o.roof || 'flat';
      var mr = roof === 'flat' && y1 > 2.6 && hw > 1.7 && hd > 1.7 ? m4(ST.roof, mw[1], 0, 0) : M0;
      wbox(wx, wz, a[0], a[1], hw, hd, y0, y1, roof === 'flat' ? par : 0, cw, mw, o.cr || C.roofFlat, mr, bay, fh, roof !== 'flat' || o.noTop);
      var top = y1;
      if (roof === 'gable') { var rise = o.rise || Math.min(hw, hd) * 0.55; if (hw >= hd) gable(wx, wz, a[0], a[1], hw, hd, y1, rise, 0.45, o.rc || C.roof, cw); else gable(wx, wz, -a[1], a[0], hd, hw, y1, rise, 0.45, o.rc || C.roof, cw); top += rise;
        if (st === ST.lilong && DET > 0.5) { if (hw >= hd) dormers(wx, wz, a[0], a[1], hw, hd, y1, rise, cw, mw[1], o.rc || C.roof); else dormers(wx, wz, -a[1], a[0], hd, hw, y1, rise, cw, mw[1], o.rc || C.roof); } }
      else if (roof === 'hip') { var rs = o.rise || Math.min(hw, hd) * 0.5; hip(wx, wz, a[0], a[1], hw, hd, y1, rs, 0.5, o.rc || C.roof); top += rs; }
      else if (roof === 'pagoda') { pagodaRoof(wx, wz, a[0], a[1], hw, hd, y1, o.rc || [142, 151, 156]); top += Math.min(hw, hd) * 0.62 + 2; }
      shearFrom(v0, wx, wz, a, F.k);
      if (!o.noMap && y1 > 2.5) boxes.push(wx, wz, a[0], a[1], hw, hd, y1, y0, F.k);
      return { x: wx, z: wz, ca: a[0], sa: a[1], top: top };
    }
    function pfrust(cx, cz, hw0, hd0, y0, hw1, hd1, y1, o, rot) {
      o = o || {}; W(cx, cz, _w); var wx = _w[0], wz = _w[1], F = frameAt(cx, cz), ca = F.ca, sa = F.sa, v0 = M.n, su = rot ? 1 : F.su, sv = rot ? 1 : F.sv;
      if (rot) { var c2 = Math.cos(rot), s2 = Math.sin(rot), t = ca * c2 - sa * s2; sa = ca * s2 + sa * c2; ca = t; }
      var st = o.st || 0; frust(wx, wz, ca, sa, hw0 * su, hd0 * sv, y0, hw1 * su, hd1 * sv, y1, o.c || C.wall, m4(st, o.seed || 0, o.cl || 0, 0), o.bay || BAY[st] || 3.4, o.fh || FH[st] || 3.6, o.top !== false, o.cr || C.roofFlat);
      if (!rot) shearFrom(v0, wx, wz, [F.ca, F.sa], F.k);   // 轉了角度的是獨立的小東西，不必跟街道對齊，就不歪了
      if (!o.noMap) boxes.push(wx, wz, ca, sa, (hw0 + hw1) / 2 * su, (hd0 + hd1) / 2 * sv, y1, y0, rot ? 0 : F.k);
    }
    function plathe(cx, cz, prof, seg, o) { o = o || {}; W(cx, cz, _w); var st = o.st || 0; lathe(_w[0], _w[1], prof, seg, o.c || C.wall, m4(st, o.seed || 0, o.cl || 0, 0), o.bay || BAY[st], o.fh || FH[st]); if (o.map) { var r = 0, y = 0, yb = 1e9; prof.forEach(function (p) { r = Math.max(r, p[0]); y = Math.max(y, p[1]); yb = Math.min(yb, p[1]); }); boxes.push(_w[0], _w[1], 1, 0, r * 0.8, r * 0.8, y, yb, 0); } }
    /* 不是矩形的量體（多邊形柱）：把平面多邊形切成幾條橫帶，各登記一個外框——只給高度圖與避讓用，不產生幾何。
       比起登記一個大外接矩形，這樣不會把旁邊的人行道和巷子也算成房子 */
    function polyBoxes(pp, top, step) {
      var z0 = 1e9, z1 = -1e9, i; pp.forEach(function (p) { z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); });
      function span(z) { var xs = []; for (var k = 0; k < pp.length; k++) { var a = pp[k], b = pp[(k + 1) % pp.length]; if ((a[1] <= z) !== (b[1] <= z)) xs.push(a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1])); } xs.sort(function (p, q) { return p - q; }); return xs.length >= 2 ? [xs[0], xs[xs.length - 1]] : null; }
      var n = Math.max(1, Math.round((z1 - z0) / (step || 5)));
      for (i = 0; i < n; i++) {
        var za = z0 + (z1 - z0) * i / n, zb = z0 + (z1 - z0) * (i + 1) / n, A = span(za + 0.05), Bm = span((za + zb) / 2), C2 = span(zb - 0.05); if (!A || !Bm || !C2) continue;
        var xa = Math.max(A[0], Bm[0], C2[0]), xb = Math.min(A[1], Bm[1], C2[1]); if (xb - xa < 1) continue;
        var cx = (xa + xb) / 2, cz = (za + zb) / 2; W(cx, cz, _w); var wx = _w[0], wz = _w[1], F = frameAt(cx, cz); boxes.push(wx, wz, F.ca, F.sa, (xb - xa) / 2 * F.su, (zb - za) / 2 * F.sv, top, 0, F.k);
      }
    }
    function pbeam(ax, ay, az, bx, by, bz, t, c, m) { var a = wp(ax, az), b = wp(bx, bz); beam(a[0], ay, a[1], b[0], by, b[1], t, c, m); }
    function pquad(x0, z0, x1, z1, y, c, m, uu, vv) { // 平面矩形（貼地的鋪面、水池、標線）
      var a = wp(x0, z0), b = wp(x0, z1), d = wp(x1, z0), e = wp(x1, z1);
      M.q(a[0], y, a[1], b[0], y, b[1], e[0], y, e[1], d[0], y, d[1], c, 0, 0, vv || 1, uu || 1, m || M0);
    }
    function pslab(x0, z0, x1, z1, h, c, m, kerb) {
      var pts = [wp(x0, z0), wp(x1, z0), wp(x1, z1), wp(x0, z1)]; prism(pts, 0, h, kerb || shade(c, 0.9), M0, c, m || m4(ST.pave, 0, 0, 0), 99, 99);
    }
    function pdisc(cx, cz, rx, rz, y, c, m, n, rot) { // 橢圓片（水池、花壇）
      var pts = [], i; for (i = 0; i < (n || 14); i++) { var a = i / (n || 14) * TAU, x = Math.cos(a) * rx, z = Math.sin(a) * rz; if (rot) { var t = x * Math.cos(rot) - z * Math.sin(rot); z = x * Math.sin(rot) + z * Math.cos(rot); x = t; } pts.push(wp(cx + x, cz + z)); }
      prism(pts, y - 0.01, y, c, M0, c, m || M0, 99, 99, true);
    }
    var SEAN = opts.season || 'spring', KINDC = { willow: [160, 186, 128], bamboo: [122, 166, 108], palm: [120, 160, 112], banyan: [112, 148, 108], sakura: SEAN === 'spring' ? [246, 206, 216] : SEAN === 'autumn' ? [196, 140, 100] : null, momiji: SEAN === 'autumn' ? [206, 84, 62] : null, cedar: [100, 130, 106], peach: SEAN === 'spring' ? [234, 180, 190] : null, maple: SEAN === 'autumn' ? [198, 98, 72] : null, ginkgo: SEAN === 'autumn' ? [228, 192, 86] : null };
    function ptree(px, pz, h, r, kind) {
      var hh = hash3(px * 3, pz * 3, 11), c = TREEC[hh % 3], bare = false;
      if (BLOS && kind !== 'pine' && (hh >>> 8) % 100 < SEA.blossomRate * 100) c = BLOS;
      if (kind !== 'pine' && (hh >>> 16) % 100 < SEA.bare * 100) bare = true;
      if (!kind && FLORA) kind = FLORA[(hh >>> 20) % FLORA.length];
      if (kind === 'cedar') { c = KINDC.cedar; kind = 'pine'; h *= 1.35; } else
      if (kind === 'pine') c = [138, 160, 140]; else if (KINDC[kind]) c = KINDC[kind];
      if (kind === 'palm' || kind === 'banyan' || kind === 'bamboo') bare = false;
      var k = 0.85 + ((hh >>> 4) % 100) / 100 * 0.32; W(px, pz, _w); curKind = kind || null; tree(_w[0], _w[1], kind === 'palm' ? Math.max(h, 8.5) * k : h * k, r * k, shade(c, 0.95 + ((hh >>> 12) % 10) / 100), bare); curKind = null;
    }
    function pole(x, z, y0, y1, t, c) { // 細桿（三角柱，省頂點）
      var P = []; for (var i = 0; i < 3; i++) { var a = i / 3 * TAU + 0.5; P.push([x + Math.cos(a) * t, z + Math.sin(a) * t]); }
      for (i = 0; i < 3; i++) { var A = P[i], B = P[(i + 1) % 3]; M.qo([A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], y1, B[1]], [A[0], y1, A[1]], c, 0, 0, 1, 1, M0, (A[0] + B[0]) / 2 - x, 0, (A[1] + B[1]) / 2 - z); }
    }
    /* 路燈的燈頭：上寬下窄的四面燈箱（入夜自己會亮）加一頂深色的尖帽。細節全開時才做；一盞 32 個頂點 */
    function lampHead(x, y, z, s) {
      if (DET < 0.75) return;
      frust(x, z, 1, 0, 0.12 * s, 0.12 * s, y, 0.19 * s, 0.19 * s, y + 0.42 * s, [244, 236, 214], m4(ST.sign, 0, CL.sign, 0), 99, 99, false);
      frust(x, z, 1, 0, 0.26 * s, 0.26 * s, y + 0.42 * s, 0.03, 0.03, y + 0.6 * s, [96, 102, 108], M0, 99, 99, false);
    }
    /* 燈桿：細桿＋底座（細節低時只有一根桿） */
    function lampPole(x, z, y0, y1) { var c = [104, 110, 116]; if (DET < 0.75) { pole(x, z, y0, y1, 0.09, c); return; } pole(x, z, y0, y0 + 0.85, 0.13, c); pole(x, z, y0 + 0.85, y1, 0.065, c); }
    function plamp(px, pz, h, kind) { W(px, pz, _w); LQ.push(_w[0], _w[1], h, kind || 0); }   // 先記下來，房子蓋完再放（placeLamps）
    function pglow(px, pz, y, color, size, cl) { W(px, pz, _w); glows.push(_w[0], y, _w[1], color[0], color[1], color[2], size, cl || 3); }
    function psign(px, pz, y, w, h, t, c, alongX) { pbox(alongX ? px - w / 2 : px - t / 2, alongX ? pz - t / 2 : pz - w / 2, alongX ? px + w / 2 : px + t / 2, alongX ? pz + t / 2 : pz + w / 2, y, y + h, { c: c, st: ST.sign, cl: CL.sign, noMap: true }); pglow(px, pz, y + h / 2, c, 5, 3); }
    function bench(px, pz, alongX) { pbox(alongX ? px - 0.9 : px - 0.25, alongX ? pz - 0.25 : pz - 0.9, alongX ? px + 0.9 : px + 0.25, alongX ? pz + 0.25 : pz + 0.9, 0.15, 0.62, { c: [150, 138, 122], noMap: true }); }
    function umbrella(px, pz, c) { plathe(px, pz, [[0.05, 0.15], [0.05, 2.2]], 4, { c: [150, 150, 150] }); plathe(px, pz, [[1.5, 2.15], [0.05, 2.75]], 8, { c: c }); plathe(px, pz, [[0.5, 0.15], [0.5, 0.8], [0.02, 0.8]], 6, { c: [222, 218, 210] }); }

    // ---------- 互不穿插：建築外框的索引、小東西的佔位 ----------
    /* 樹、路燈、車亭、單車這些都是「算出來的位置」，旁邊剛好有房子或別的東西就會插在一起。這裡提供：
       wallDist  到最近外牆的距離（負的＝在房子裡），可以只看比某個高度高的房子；ground＝只看落地的（懸空的量體不擋路）
       claim     一塊小矩形有沒有被佔走；沒有就登記下來（路燈、樹幹、長椅、花箱、車亭、單車都來登記）
       建築要全部蓋完才建索引（boxIndex，在街區、分區、橋之後），所以樹和分區裡的路燈都是先記下來、最後才放 */
    var BGC = 24, BG = null, NONE = [], _g = [0, 0], OCC = {}, OCS = 6, LQ = [], treeCut = 0, lampCut = 0;
    var SIDE = 1.75;   // 人走在離路緣多遠的地方（路燈 0.45、行道樹 0.7、牆大約在 2.5～3）；房子靠得太近的那一側會再往路緣收（edge.so）
    var ROOFH = 4.5, CROWN_GAP = 0.65, TRUNK_GAP = 1.0;   // 外框只記到牆頂，斜屋頂還會再高一截；樹冠離牆（含出簷）至少這麼遠；樹幹離牆至少這麼遠
    function boxIndex() { BG = {}; for (var b = 0; b < boxes.length; b += 9) { var x = boxes[b], z = boxes[b + 1], r = Math.hypot(boxes[b + 4] + Math.abs(boxes[b + 8]) * boxes[b + 5], boxes[b + 5]) + 7, i, j; for (i = Math.floor((x - r) / BGC); i <= Math.floor((x + r) / BGC); i++) for (j = Math.floor((z - r) / BGC); j <= Math.floor((z + r) / BGC); j++) { var k = i * 8191 + j; (BG[k] || (BG[k] = [])).push(b); } } }
    function boxesAt(x, z) { return BG[Math.floor(x / BGC) * 8191 + Math.floor(z / BGC)] || NONE; }
    var RG = null, RGC = 48;   // 街道的索引：樹不種在車道上，也不種在人走的那條線上
    function roadIndex() { RG = {}; edges.forEach(function (e, id) { if (e.dead || !WALK[e.type]) return; var A = nodes[e.a], B = nodes[e.b], n = Math.ceil(e.len / RGC) + 1, i, a, b; for (i = 0; i <= n; i++) { var ci = Math.floor((A.x + (B.x - A.x) * i / n) / RGC), cj = Math.floor((A.z + (B.z - A.z) * i / n) / RGC); for (a = ci - 1; a <= ci + 1; a++) for (b = cj - 1; b <= cj + 1; b++) { var k = a * 8191 + b, L = RG[k] || (RG[k] = []); if (L[L.length - 1] !== id) L.push(id); } } }); }
    /* 這一點在不在車道上（pad＝再往外算多少；null＝不看車道）；walk＝連人行道上人走的那條線（左右各 walk 公尺）也算 */
    function onRoad(x, z, pad, walk) {
      var L = RG[Math.floor(x / RGC) * 8191 + Math.floor(z / RGC)]; if (!L) return false;
      for (var i = 0; i < L.length; i++) {
        var e = edges[L[i]], A = nodes[e.a], B = nodes[e.b], dx = B.x - A.x, dz = B.z - A.z, len = e.len || 1, t = ((x - A.x) * dx + (z - A.z) * dz) / len, lat = ((z - A.z) * dx - (x - A.x) * dz) / len;
        if (t < -0.01 || t > len + 0.01) { if (e.type !== 'ped' && pad != null) { var tt = clamp(t, 0, len), qx = x - A.x - dx / len * tt, qz = z - A.z - dz / len * tt; if (qx * qx + qz * qz < (e.w / 2 + pad) * (e.w / 2 + pad)) return true; } continue; }
        if (e.type !== 'ped' && pad != null && Math.abs(lat) < e.w / 2 + pad) return true;
        if (walk && e.so) { var wl = e.type === 'ped' ? e.w * 0.2 : e.w / 2 + e.so[lat > 0 ? 1 : 0]; if (Math.abs(Math.abs(lat) - wl) < walk) return true; }
      }
      return false;
    }
    function boxSD(b, x, z, g) {   // 到一個外框的距離（裡面是負的）；g＝離開它的方向。外框是歪過的平行四邊形：先把點歪回去再當矩形量
      var dx = x - boxes[b], dz = z - boxes[b + 1], ca = boxes[b + 2], sa = boxes[b + 3], k = boxes[b + 8], lz = -dx * sa + dz * ca, lx = dx * ca + dz * sa - k * lz, ex = Math.abs(lx) - boxes[b + 4], ez = Math.abs(lz) - boxes[b + 5], d, gx, gz;
      if (ex > 0 || ez > 0) { var qx = Math.max(ex, 0), qz = Math.max(ez, 0); d = Math.sqrt(qx * qx + qz * qz) || 1e-6; gx = (lx < 0 ? -qx : qx) / d; gz = (lz < 0 ? -qz : qz) / d; }
      else if (ex > ez) { d = ex; gx = lx < 0 ? -1 : 1; gz = 0; } else { d = ez; gx = 0; gz = lz < 0 ? -1 : 1; }
      if (g) { gz -= k * gx; var gl = Math.sqrt(gx * gx + gz * gz) || 1; gx /= gl; gz /= gl; g[0] = gx * ca - gz * sa; g[1] = gx * sa + gz * ca; }
      return d;
    }
    function topAt(x, z) { var L = boxesAt(x, z), t = 0, i; for (i = 0; i < L.length; i++) if (boxSD(L[i], x, z, null) < 0 && boxes[L[i] + 6] > t) t = boxes[L[i] + 6]; return t; }   // 這一點上房子的頂（沒有房子是 0）
    function wallDist(x, z, minTop, g, ground) { var L = boxesAt(x, z), best = 99, i, gx = 0, gz = 0; for (i = 0; i < L.length; i++) { if (boxes[L[i] + 6] < minTop || (ground && boxes[L[i] + 7] > 2.6)) continue; var d = boxSD(L[i], x, z, _g); if (d < best) { best = d; gx = _g[0]; gz = _g[1]; } } if (g) { g[0] = gx; g[1] = gz; } return best; }
    function rectHit(ax, az, aca, asa, ahl, ahw, bx, bz, bca, bsa, bhl, bhw) {   // 兩個旋轉矩形有沒有重疊（分離軸）
      var dx = bx - ax, dz = bz - az, c = Math.abs(aca * bca + asa * bsa), s = Math.abs(aca * bsa - asa * bca);
      if (Math.abs(dx * aca + dz * asa) > ahl + bhl * c + bhw * s || Math.abs(-dx * asa + dz * aca) > ahw + bhl * s + bhw * c) return false;
      if (Math.abs(dx * bca + dz * bsa) > bhl + ahl * c + ahw * s || Math.abs(-dx * bsa + dz * bca) > bhw + ahl * s + ahw * c) return false;
      return true;
    }
    function occFree(x, z, ca, sa, hl, hw, pad) {
      var r = Math.sqrt(hl * hl + hw * hw) + 4, L = BG ? boxesAt(x, z) : NONE, i, j, k;
      if (L.length) { var nl = Math.max(1, Math.ceil(hl / 0.7)), nw = Math.max(1, Math.ceil(hw / 0.7)); for (i = -nl; i <= nl; i++) for (j = -nw; j <= nw; j++) if (wallDist(x + ca * hl * i / nl - sa * hw * j / nw, z + sa * hl * i / nl + ca * hw * j / nw, 0, null) < pad + 0.02) return false; }
      for (i = Math.floor((x - r) / OCS); i <= Math.floor((x + r) / OCS); i++) for (j = Math.floor((z - r) / OCS); j <= Math.floor((z + r) / OCS); j++) { var c = OCC[i * 8191 + j]; if (c) for (k = 0; k < c.length; k += 6) if (rectHit(x, z, ca, sa, hl, hw, c[k], c[k + 1], c[k + 2], c[k + 3], c[k + 4], c[k + 5])) return false; }
      return true;
    }
    function occAdd(x, z, ca, sa, hl, hw, what) { var k = Math.floor(x / OCS) * 8191 + Math.floor(z / OCS); (OCC[k] || (OCC[k] = [])).push(x, z, ca, sa, hl, hw); if (DBG) DBG.props.push(what, x, z, ca, sa, hl, hw); }
    function claim(x, z, ca, sa, hl, hw, pad, what) { if (!occFree(x, z, ca, sa, hl, hw, pad || 0)) return false; occAdd(x, z, ca, sa, hl, hw, what); return true; }
    /* 沿著一條線找空位：從 s 開始，往前後各挪幾次（每次 step），at(s) 回傳 [x, z]。找不到回傳 null */
    function findSpot(s, step, tries, smin, smax, at, ca, sa, hl, hw, pad, what) {
      for (var i = 0; i <= tries * 2; i++) {
        var t = s + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * step; if (t < smin || t > smax) continue; var p = at(t), a, b, blocked = false;
        for (a = -1; a <= 1 && !blocked; a++) for (b = -1; b <= 1; b += 2) if (onRoad(p[0] + ca * hl * a - sa * hw * b, p[1] + sa * hl * a + ca * hw * b, null, 0.1)) { blocked = true; break; }   // 不擋在人走的線上（可能是旁邊另一條街的）
        if (!blocked && claim(p[0], p[1], ca, sa, hl, hw, pad, what)) return { s: t, x: p[0], z: p[1] };
      }
      return null;
    }
    function lampNow(x, z, y, h, kind) { lampPole(x, z, y, y + h - 0.1); lampHead(x, y + h - 0.12, z, 1); lamps.push(x, y + h + 0.2, z, kind || 0); occAdd(x, z, 1, 0, 0.3, 0.3, 'lamp'); }
    function placeLamps() {   // 分區裡先記下來的路燈：在房子裡、貼著牆的不放
      for (var i = 0; i < LQ.length; i += 4) { if (wallDist(LQ[i], LQ[i + 1], 0, null) < 0.5 || !occFree(LQ[i], LQ[i + 1], 1, 0, 0.3, 0.3, 0)) { lampCut++; continue; } lampNow(LQ[i], LQ[i + 1], 0.15, LQ[i + 2] - 0.15, LQ[i + 3]); }
      LQ.length = 0;
    }
    function plantTrees() {
      var g = [0, 0], i, k, SL = [0, 1.4, -1.4, 2.8, -2.8];
      for (i = 0; i < TQ.length; i += 8) {
        var ux = TQ[i + 6], uz = TQ[i + 7], free = !ux && !uz;
        for (k = 0; k < 5; k++) {   // 原位不行就挪一點再試：行道樹沿著街道前後挪，其他的往四邊挪
          var x = TQ[i] + (free ? (k === 1 ? 1.3 : k === 2 ? -1.3 : 0) : ux * SL[k]), z = TQ[i + 1] + (free ? (k === 3 ? 1.3 : k === 4 ? -1.3 : 0) : uz * SL[k]), d = wallDist(x, z, 0, g);
          if (d < TRUNK_GAP) {   // 樹幹貼著牆、或種到房子裡了：往外挪一點；挪不出來就換下一個位置
            if (d < -0.25) continue;
            x += g[0] * (TRUNK_GAP + 0.12 - d); z += g[1] * (TRUNK_GAP + 0.12 - d);
            if (wallDist(x, z, 0, null) < TRUNK_GAP) continue;
          }
          if (onRoad(x, z, 0.25, 0.55)) continue;   // 不種在車道上、也不擋在人走的線上（分區裡撒的樹、被牆擠出來的樹都可能落到那裡）
          if (!claim(x, z, 1, 0, 0.42, 0.42, 0, 'tree')) continue;   // 不和另一棵樹、路燈、長椅疊在同一個位置
          if (!free && DET > 0) { var pu = ux * 0.8, pv = uz * 0.8, pc = [96, 86, 74], pm = m4(ST.grass, 0, 0, 0), p0 = M.v(x - pu + pv, 0.163, z - pv - pu, 0, 1, 0, pc, 0, 0, pm), p1 = M.v(x + pu + pv, 0.163, z + pv - pu, 0, 1, 0, pc, 1, 0, pm), p2 = M.v(x + pu - pv, 0.163, z + pv + pu, 0, 1, 0, pc, 1, 1, pm), p3 = M.v(x - pu - pv, 0.163, z - pv + pu, 0, 1, 0, pc, 0, 1, pm); M.t(p0, p1, p2); M.t(p0, p2, p3); M.t(p0, p2, p1); M.t(p0, p3, p2); }   // 行道樹的樹穴（一塊泥土）
          treeMesh(x, z, TQ[i + 2], TQ[i + 3], TQ[i + 4], TQ[i + 5], TK[i >> 3]); break;
        }
        if (k === 5) treeCut++;
      }
      TQ.length = 0; TK.length = 0;
    }

    // ---------- 水域 ----------
    function isWater(px, pz) {
      var f = def.fillet, t = def.tip;
      if (f && px > f.x && px < f.x + f.r && pz > f.z && pz < f.z + f.r) return Math.hypot(px - (f.x + f.r), pz - (f.z + f.r)) < f.r;
      if (t && px > t.x && px < t.x + t.r && pz > t.z && pz < t.z + t.r) return Math.hypot(px - (t.x + t.r), pz - (t.z + t.r)) > t.r;
      for (var i = 0; i < (def.water || []).length; i++) { var w = def.water[i]; if (px > w[0] && px < w[2] && pz > w[1] && pz < w[3]) return true; }
      return false;
    }

    // ---------- 分區查詢 ----------
    var zones = def.zones.map(function (z) { var o = {}; for (var k in z) o[k] = z[k]; o.pois = []; return o; }), zoneById = {};
    zones.forEach(function (z) { zoneById[z.id] = z; });
    function zoneAt(px, pz) { for (var i = 0; i < zones.length; i++) { var r = zones[i].rect; if (px > r[0] && px < r[2] && pz > r[1] && pz < r[3]) return zones[i]; } return null; }
    function insideMerged(px, pz) { var z = zoneAt(px, pz); return !!(z && !z.cells && !z.free); }
    function overAt(axis, v, mid) { for (var i = 0; i < def.over.length; i++) { var o = def.over[i]; if (o.axis === axis && o.at === v && mid >= o.from && mid <= o.to) return o; } return null; }
    function inList(list, axis, v, mid) { for (var i = 0; i < list.length; i++) { var o = list[i]; if (o.axis === axis && o.at === v && mid >= o.from && mid <= o.to) return true; } return false; }
    var lineIdx = { x: {}, z: {} };
    def.regions.forEach(function (rg) { rg.xs.forEach(function (l) { lineIdx.x[l.v] = l; }); rg.zs.forEach(function (l) { lineIdx.z[l.v] = l; }); });
    function lineCls(axis, v, mid) { var o = overAt(axis === 'x' ? 'x' : 'z', v, mid); if (o && o.cls) return o.cls; var l = lineIdx[axis][v]; return l ? l.cls : null; }
    function lineName(axis, v, mid) { var o = overAt(axis, v, mid); if (o && o.name) return o.name; var l = lineIdx[axis][v]; return l ? l.name : ''; }
    function halfW(axis, v, mid) { var c = lineCls(axis, v, mid); return c ? RW[c] / 2 : 0; }

    // ---------- 導航圖 ----------
    var nodes = [], edges = [], nodeKey = {};
    function node(px, pz, kind) {
      var k = Math.round(px * 10) + ',' + Math.round(pz * 10);
      if (nodeKey[k] != null) return nodeKey[k];
      var w = wp(px, pz); nodes.push({ id: nodes.length, px: px, pz: pz, x: w[0], z: w[1], e: [], maxW: 0, kind: kind || 'x' });
      return (nodeKey[k] = nodes.length - 1);
    }
    function edge(a, b, type, w, name, extra) {
      if (a === b) return null;
      var A = nodes[a], B = nodes[b], e = { id: edges.length, a: a, b: b, type: type, w: w || 0, name: name || '', len: Math.hypot(A.x - B.x, A.z - B.z) };
      if (extra) for (var k in extra) e[k] = extra[k];
      edges.push(e); A.e.push(e.id); B.e.push(e.id); if (w > A.maxW) A.maxW = w; if (w > B.maxW) B.maxW = w;
      return e;
    }
    var cells = [];
    def.regions.forEach(function (rg) {
      var xs = rg.xs, zs = rg.zs, grid = [], i, j;
      for (i = 0; i < xs.length; i++) { grid.push([]); for (j = 0; j < zs.length; j++) { var px = xs[i].v, pz = zs[j].v; grid[i].push(isWater(px, pz) || insideMerged(px, pz) ? -1 : node(px, pz)); } }
      for (i = 0; i < xs.length; i++) for (j = 0; j < zs.length; j++) {
        if (grid[i][j] < 0) continue;
        if (i + 1 < xs.length && grid[i + 1][j] >= 0) { var mx = (xs[i].v + xs[i + 1].v) / 2; if (!isWater(mx, zs[j].v) && !insideMerged(mx, zs[j].v)) { var zn = zoneAt(mx, zs[j].v), cl = zn && zn.cells ? 'ped' : lineCls('z', zs[j].v, mx); edge(grid[i][j], grid[i + 1][j], cl, RW[cl], lineName('z', zs[j].v, mx), { axis: 'z', at: zs[j].v }); } }
        if (j + 1 < zs.length && grid[i][j + 1] >= 0) { var mz = (zs[j].v + zs[j + 1].v) / 2; if (!isWater(xs[i].v, mz) && !insideMerged(xs[i].v, mz)) { var zn2 = zoneAt(xs[i].v, mz), cl2 = zn2 && zn2.cells ? 'ped' : lineCls('x', xs[i].v, mz); edge(grid[i][j], grid[i][j + 1], cl2, RW[cl2], lineName('x', xs[i].v, mz), { axis: 'x', at: xs[i].v }); } }
      }
      for (i = 0; i + 1 < xs.length; i++) for (j = 0; j + 1 < zs.length; j++) {
        var x0 = xs[i].v, x1 = xs[i + 1].v, z0 = zs[j].v, z1 = zs[j + 1].v, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        if (isWater(cx, cz)) continue;
        var zone = zoneAt(cx, cz);
        if (zone && !zone.cells) { if (!zone.free) zone.hasCells = true; continue; }
        var zc = zone && zone.cells;
        var P = { x0: x0 + (zc && zoneAt(x0 + 1, cz) && zoneAt(x0 - 1, cz) ? RW.ped / 2 : halfW('x', x0, cz)), x1: x1 - (zc && zoneAt(x1 + 1, cz) && zoneAt(x1 - 1, cz) ? RW.ped / 2 : halfW('x', x1, cz)), z0: z0 + (zc && zoneAt(cx, z0 + 1) && zoneAt(cx, z0 - 1) ? RW.ped / 2 : halfW('z', z0, cx)), z1: z1 - (zc && zoneAt(cx, z1 + 1) && zoneAt(cx, z1 - 1) ? RW.ped / 2 : halfW('z', z1, cx)) };
        if (isWater(x0 + 2, cz)) P.x0 = x0 + 4; if (isWater(x1 - 2, cz)) P.x1 = x1 - 4;
        cells.push({ x0: x0, z0: z0, x1: x1, z1: z1, P: P, zone: zone, pois: [], lines: { N: z0, S: z1, W: x0, E: x1 } });
      }
    });
    (def.links || []).forEach(function (l) {
      var a = nearestNode(l.a[0], l.a[1], true), b = nearestNode(l.b[0], l.b[1], true), t = l.type === 'bridge' ? 'st' : l.type;
      edge(a, b, t, RW[t] || 14, l.name, { bridge: l.type === 'bridge' });
    });
    function nearestNode(px, pz, plan, filter) {
      var best = -1, bd = 1e18;
      for (var i = 0; i < nodes.length; i++) { var n = nodes[i]; if (filter && !filter(n)) continue; var d = plan ? (n.px - px) * (n.px - px) + (n.pz - pz) * (n.pz - pz) : (n.x - px) * (n.x - px) + (n.z - pz) * (n.z - pz); if (d < bd) { bd = d; best = i; } }
      return best;
    }
    var WALK = { ave: 1, st: 1, lane: 1, ped: 1 };
    /* 世界座標的一段直線穿過多少公尺的房子（起點所在的那一棟不算——從店裡走出門） */
    /* 這一點在不在房子裡（pad＝離牆多近也算；高度要在量體的上下範圍內）。3D 那邊的街景鏡頭用它避免穿牆 */
    function solid(x, y, z, pad) { if (!BG) return false; var L = boxesAt(x, z), i; for (i = 0; i < L.length; i++) { var b = L[i]; if (y > boxes[b + 6] + 1.5 || y < boxes[b + 7] - 0.5) continue; if (boxSD(b, x, z, null) < (pad || 0)) return true; } return false; }
    function segBlocked(ax, az, bx, bz) {
      var len = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.ceil(len / 0.75)), i = 0, m = 0;
      while (i <= n && wallDist(ax + (bx - ax) * i / n, az + (bz - az) * i / n, 0, null, true) < -0.1) i++;
      for (; i <= n; i++) if (wallDist(ax + (bx - ax) * i / n, az + (bz - az) * i / n, 0, null, true) < -0.1) m++;
      return m * len / n;
    }
    /* 把一個平面上的點接到街道：在那條街上插一個節點，再拉一條「門口」邊。回傳門口節點。
       原則上接最近的街；但如果直線會穿過別的房子，就在附近幾條街、以及同一條街前後挪一點的位置裡，挑一條不穿房子的 */
    function attach(px, pz, kind) {
      var best = null, bd = 1e18, bt = 0, cand = [];
      for (var i = 0; i < edges.length; i++) {
        var e = edges[i]; if (!WALK[e.type] || e.dead) continue;
        var A = nodes[e.a], B = nodes[e.b], dx = B.px - A.px, dz = B.pz - A.pz, l2 = dx * dx + dz * dz || 1, t = clamp(((px - A.px) * dx + (pz - A.pz) * dz) / l2, 0, 1), qx = A.px + dx * t, qz = A.pz + dz * t, d = (qx - px) * (qx - px) + (qz - pz) * (qz - pz);
        if (d < bd) { bd = d; best = e; bt = t; }
        if (BG) cand.push([d, i, t]);
      }
      if (best && BG && bd > 9) {
        var w0 = wp(px, pz), lim = Math.pow(Math.sqrt(bd) * 2 + 60, 2), pick = null, pc = 1e18, OFF = [0, 14, -14, 28, -28], c, k2;
        cand.sort(function (a, b) { return a[0] - b[0]; });
        for (c = 0; c < cand.length && c < 10 && cand[c][0] <= lim; c++) {
          var ce = edges[cand[c][1]], cA = nodes[ce.a], cB = nodes[ce.b], cL = Math.hypot(cB.px - cA.px, cB.pz - cA.pz) || 1;
          for (k2 = 0; k2 < OFF.length; k2++) {
            var t2 = clamp(cand[c][2] + OFF[k2] / cL, 0, 1); if (k2 && Math.abs(t2 - cand[c][2]) < 1e-6) continue;
            var wx2 = cA.x + (cB.x - cA.x) * t2, wz2 = cA.z + (cB.z - cA.z) * t2, dist = Math.hypot(wx2 - w0[0], wz2 - w0[1]), bl = segBlocked(w0[0], w0[1], wx2, wz2), cost = dist + (bl > 0.5 ? 500 + bl * 20 : 0);
            if (cost < pc) { pc = cost; pick = [ce, t2, cA.px + (cB.px - cA.px) * t2, cA.pz + (cB.pz - cA.pz) * t2]; }
          }
          if (pc < 500 && c >= 2) break;   // 已經有不穿房子的接法，而且最近的三條街都看過了
        }
        if (pick) { best = pick[0]; bt = pick[1]; bd = (pick[2] - px) * (pick[2] - px) + (pick[3] - pz) * (pick[3] - pz); }
      }
      if (!best) return node(px, pz, kind);
      var A2 = nodes[best.a], B2 = nodes[best.b], L = Math.hypot(B2.px - A2.px, B2.pz - A2.pz), on;
      if (bt * L < 9) on = best.a; else if ((1 - bt) * L < 9) on = best.b;
      else {
        var nb = nodes.length; on = node(A2.px + (B2.px - A2.px) * bt, A2.pz + (B2.pz - A2.pz) * bt, 'm');
        if (nodes.length > nb) { nodes[on].x = A2.x + (B2.x - A2.x) * bt; nodes[on].z = A2.z + (B2.z - A2.z) * bt; }   // 新插的節點放在原本那條直線上：街道被切成兩段之後還是同一條線（人行道上的線、行道樹都是照原本那條線排的）
        if (on !== best.a && on !== best.b) { best.dead = true; A2.e.splice(A2.e.indexOf(best.id), 1); B2.e.splice(B2.e.indexOf(best.id), 1); var ex = { axis: best.axis, at: best.at, bridge: best.bridge, split: true, so: best.so }; edge(best.a, on, best.type, best.w, best.name, ex); edge(on, best.b, best.type, best.w, best.name, ex); }
      }
      var d0 = Math.sqrt(bd); if (d0 < 1.5) return on;
      var dn = node(px, pz, kind || 'd'); if (!nodes[dn].e.some(function (id) { var e2 = edges[id]; return !e2.dead && (e2.a === on || e2.b === on); })) edge(dn, on, 'door', 0, ''); return dn;
    }

    // ---------- 地點 ----------
    var pois = def.pois.map(function (p) { var o = {}; for (var k in p) o[k] = p[k]; return o; }), poiById = {};
    pois.forEach(function (p) { poiById[p.id] = p; });
    function cellAt(px, pz) { for (var i = 0; i < cells.length; i++) { var c = cells[i]; if (px > c.x0 && px < c.x1 && pz > c.z0 && pz < c.z1) return c; } return null; }
    var LOTW = { dept: 0, cafe: 13, dessert: 11, breakfast: 10, restaurant: 17, noodle: 11, tea: 12, bistro: 15, conv: 11, book: 15, record: 12, fashion: 13, stationery: 9, scent: 9, toy: 12, flower: 10, souvenir: 12, antique: 12, post: 13, stay: 18 };
    pois.forEach(function (p) {
      var w = LOTW[p.k]; if (!w) return;
      if (p.p && p.s) {       // 貼在某一側街邊的店面
        var q = { N: [0, 20], S: [0, -20], E: [-20, 0], W: [20, 0] }[p.s], c = cellAt(p.p[0] + q[0], p.p[1] + q[1]); if (!c) return;
        var P = c.P, d = 11, lot;
        if (p.s === 'S') lot = { x0: clamp(p.p[0] - w / 2, P.x0 + 3, P.x1 - 3 - w), z0: P.z1 - 3 - d, z1: P.z1 - 3 };
        else if (p.s === 'N') lot = { x0: clamp(p.p[0] - w / 2, P.x0 + 3, P.x1 - 3 - w), z0: P.z0 + 3, z1: P.z0 + 3 + d };
        else if (p.s === 'E') lot = { z0: clamp(p.p[1] - w / 2, P.z0 + 3, P.z1 - 3 - w), x0: P.x1 - 3 - d, x1: P.x1 - 3 };
        else lot = { z0: clamp(p.p[1] - w / 2, P.z0 + 3, P.z1 - 3 - w), x0: P.x0 + 3, x1: P.x0 + 3 + d };
        if (lot.x1 == null) lot.x1 = lot.x0 + w; if (lot.z1 == null) lot.z1 = lot.z0 + w;
        p.lot = lot; p.side = p.s; c.pois.push(p);
      } else if (p.lp && p.zone) {   // 分區裡指定位置的店
        var hw = w / 2, lot2 = { x0: p.lp[0] - hw, x1: p.lp[0] + hw, z0: p.lp[1] - 5.5, z1: p.lp[1] + 5.5 }, c2 = cellAt(p.lp[0], p.lp[1]);
        p.lot = lot2;
        if (c2) { var P2 = c2.P, dN = lot2.z0 - P2.z0, dS = P2.z1 - lot2.z1, dW = lot2.x0 - P2.x0, dE = P2.x1 - lot2.x1, mn = Math.min(dN, dS, dW, dE); p.side = mn === dN ? 'N' : mn === dS ? 'S' : mn === dW ? 'W' : 'E'; c2.pois.push(p); }
        else { p.side = 'W'; var zz = zoneById[p.zone]; if (zz) zz.pois.push(p); }
      }
    });
    pois.forEach(function (p) { if (p.zone && zoneById[p.zone] && zoneById[p.zone].pois.indexOf(p) < 0) zoneById[p.zone].pois.push(p); });

    function carve(r, res) { // 矩形減掉保留地
      var out = [r];
      res.forEach(function (h) {
        var nx = [];
        out.forEach(function (a) {
          if (h.x1 <= a.x0 || h.x0 >= a.x1 || h.z1 <= a.z0 || h.z0 >= a.z1) { nx.push(a); return; }
          if (h.z0 > a.z0) nx.push({ x0: a.x0, x1: a.x1, z0: a.z0, z1: h.z0 });
          if (h.z1 < a.z1) nx.push({ x0: a.x0, x1: a.x1, z0: h.z1, z1: a.z1 });
          var t = Math.max(a.z0, h.z0), b = Math.min(a.z1, h.z1);
          if (h.x0 > a.x0) nx.push({ x0: a.x0, x1: h.x0, z0: t, z1: b });
          if (h.x1 < a.x1) nx.push({ x0: h.x1, x1: a.x1, z0: t, z1: b });
        });
        out = nx;
      });
      return out.filter(function (a) { return a.x1 - a.x0 > 4.5 && a.z1 - a.z0 > 4.5; });
    }
    function grow(r, g) { return { x0: r.x0 - g, x1: r.x1 + g, z0: r.z0 - g, z1: r.z1 + g }; }
    function inset(r, g) { return { x0: r.x0 + g, x1: r.x1 - g, z0: r.z0 + g, z1: r.z1 - g }; }
    function ri(r, a, b) { return a + Math.floor(r() * (b - a + 1)); }
    function pick(r, arr) { return arr[Math.floor(r() * arr.length) % arr.length]; }

    // ---------- 一般建築 ----------
    function roofStuff(x0, z0, x1, z1, y, r) {
      var w = x1 - x0, d = z1 - z0; if (w < 13 || d < 13) return;
      var n = Math.floor(r() * 2.6);
      for (var i = 0; i < n; i++) { var bw = 2.6 + r() * 4, bd = 2.6 + r() * 3.4, bx = x0 + 1.8 + r() * (w - 3.6 - bw), bz = z0 + 1.8 + r() * (d - 3.6 - bd); pbox(bx, bz, bx + bw, bz + bd, y, y + 1.5 + r() * 2.4, { c: shade(C.roofFlat, 0.97), noMap: true }); }
    }
    /* 屋頂上的東西：樓梯間、一排冷氣外機、水塔或天窗、太陽能板。亂數用位置算，不佔用街廓那一串（所以開不開細節，城市的排列都一樣） */
    function roofDeco(x0, z0, x1, z1, y, st, fl) {
      var w = x1 - x0, d = z1 - z0; if (DET <= 0 || w < 8.5 || d < 8.5) return;
      var dr = rng(hash3(Math.round(x0 * 2), Math.round(z0 * 2), 4177)), k = dr(), n, bx, bz, bw, bd, g = [196, 199, 200];
      if (k < 0.5 * DET) { bw = 3 + dr() * 1.4; bd = 3.4 + dr() * 1.2; bx = x0 + 1.5 + dr() * (w - 3 - bw); bz = z0 + 1.5 + dr() * (d - 3 - bd); pbox(bx, bz, bx + bw, bz + bd, y, y + 2.5, { c: shade(C.wall, 0.97), noMap: true }); }   // 樓梯間
      if (dr() < 0.42 * DET) { n = 2 + Math.floor(dr() * 4); bw = n * 1.35; bx = x0 + 1.3 + dr() * Math.max(0.1, w - 2.6 - bw); bz = dr() < 0.5 ? z0 + 1.1 : z1 - 2.0; pbox(bx, bz, bx + bw, bz + 0.9, y, y + 0.95, { c: g, noMap: true }); }   // 冷氣外機
      k = dr();
      if (k < 0.12 * DET && (st === ST.res || st === ST.lilong)) { bx = x0 + 2 + dr() * (w - 6); bz = z0 + 2 + dr() * (d - 6); plathe(bx + 1.2, bz + 1.2, [[1.25, y + 0.9], [1.25, y + 2.9], [0.05, y + 3.3]], 6, { c: [188, 186, 180] }); pbox(bx + 0.3, bz + 0.3, bx + 2.1, bz + 2.1, y, y + 0.9, { c: [150, 152, 152], noMap: true }); }   // 水塔
      else if (k < 0.34 * DET && (st === ST.office || st === ST.curtain || st === ST.shop) && w > 14 && d > 14) { bw = Math.min(9, w * 0.4); bd = Math.min(6, d * 0.3); bx = x0 + (w - bw) / 2; bz = z0 + (d - bd) / 2; pbox(bx, bz, bx + bw, bz + bd, y, y + 0.55, { c: C.glass, noMap: true, cr: shade(C.glass, 1.04) }); }   // 天窗
      else if (k > 0.92 && w > 12 && d > 10) { bx = x0 + 2 + dr() * (w - 9); bz = z0 + 2 + dr() * (d - 6.5); pbox(bx, bz, bx + 6, bz + 3.6, y + 0.35, y + 0.5, { c: [92, 104, 122], noMap: true }); }   // 太陽能板
      if (fl > 16 && dr() < 0.5) { bx = x0 + w / 2; bz = z0 + d / 2; W(bx, bz, _w); pole(_w[0], _w[1], y, y + 7 + dr() * 6, 0.16, [150, 156, 160]); }   // 高樓的天線
      var kg = dr();
      if (kg < 0.11 * DET && fl >= 4 && fl < 16 && w > 13 && d > 13) {   // 屋頂花園：一塊草皮、幾叢灌木、一張棚架
        var gx0 = x0 + 2.2, gz0 = z0 + 2.2, gx1 = Math.min(x1 - 2.2, gx0 + 9.5), gz1 = Math.min(z1 - 2.2, gz0 + 7.5);
        pbox(gx0, gz0, gx1, gz1, y, y + 0.28, { c: [128, 164, 122], noMap: true, cr: [126, 164, 120] });
        for (n = 0; n < 3; n++) plathe(gx0 + 1.3 + dr() * Math.max(0.1, gx1 - gx0 - 2.6), gz0 + 1.2 + dr() * Math.max(0.1, gz1 - gz0 - 2.4), [[0.05, y + 0.28], [0.95, y + 0.8], [0.85, y + 1.5], [0.05, y + 2.1]], 6, { c: [108, 148, 106] });   // 灌木用一般材質（葉子材質會被當成樹冠去量穿牆）
        pbox(gx1 - 3.2, gz0 + 0.4, gx1 - 0.4, gz0 + 2.6, y + 2.3, y + 2.45, { c: [150, 118, 88], noMap: true });
      } else if (kg > 0.88 && fl > 24 && w > 20 && d > 20) {             // 停機坪：一個圓台，上面一個白色的 H
        bx = x0 + w / 2 + 3; bz = z0 + d / 2 + 3; plathe(bx, bz, [[6.2, y + 0.2], [6.2, y + 0.5], [0.05, y + 0.5]], 16, { c: [92, 98, 104] });
        pbox(bx - 1.7, bz - 2.1, bx - 1.1, bz + 2.1, y + 0.5, y + 0.56, { c: [236, 236, 230], noMap: true }); pbox(bx + 1.1, bz - 2.1, bx + 1.7, bz + 2.1, y + 0.5, y + 0.56, { c: [236, 236, 230], noMap: true }); pbox(bx - 1.1, bz - 0.3, bx + 1.1, bz + 0.3, y + 0.5, y + 0.56, { c: [236, 236, 230], noMap: true });
      }
    }
    /* 一棟一般樓房（平面矩形）：o.st 窗型、o.fl 樓層數、o.shop 一樓是店面 */
    function building(a, o, r) {
      var st = o.st || ST.res, fh = FH[st] || 3.2, H = o.fl * fh, cl = o.cl || (st === ST.office || st === ST.curtain ? CL.office : CL.res);
      if (o.shop && st === ST.res) { st = ST.shop; cl = CL.res; }
      var c = o.c || shade(pick(r, WALLS), 0.975 + r() * 0.05);
      pbox(a.x0, a.z0, a.x1, a.z1, 0.15, 0.15 + H, { st: st, cl: cl, c: c, par: o.roof ? 0 : 1, roof: o.roof, rc: o.rc, rise: o.rise, seed: Math.floor(r() * 256), cr: shade(C.roofFlat, 0.96 + r() * 0.06) });
      if (!o.roof) { roofStuff(a.x0, a.z0, a.x1, a.z1, 0.15 + H, r); roofDeco(a.x0, a.z0, a.x1, a.z1, 0.15 + H, st, o.fl); }
      if (o.face && st === ST.shop && DET > 0.5) {   // 臨街店面的遮陽棚：一間一間凸出來的小棚子，顏色各家不同（用自己的亂數，不動到房子原本的排法）
        var ar = rng(hash3(Math.round(a.x0 * 3), Math.round(a.z0 * 3), 733)), hor = o.face === 'N' || o.face === 'S', AL = hor ? a.x1 - a.x0 : a.z1 - a.z0, an = Math.max(1, Math.round(AL / 4.4)), ak, AWN = [[176, 72, 62], [70, 112, 92], [62, 88, 128], [206, 170, 90], [230, 226, 216], [150, 96, 70]], ac0 = AWN[Math.floor(ar() * AWN.length)];
        for (ak = 0; ak < an; ak++) { if (ar() < 0.38) continue; var u0 = ak / an * AL + 0.35, u1 = (ak + 1) / an * AL - 0.35, acc = ar() < 0.6 ? ac0 : AWN[Math.floor(ar() * AWN.length)], ao = { c: acc, noMap: true };
          if (o.face === 'N') pbox(a.x0 + u0, a.z0 - 1.1, a.x0 + u1, a.z0, 2.92, 3.16, ao); else if (o.face === 'S') pbox(a.x0 + u0, a.z1, a.x0 + u1, a.z1 + 1.1, 2.92, 3.16, ao); else if (o.face === 'W') pbox(a.x0 - 1.1, a.z0 + u0, a.x0, a.z0 + u1, 2.92, 3.16, ao); else pbox(a.x1, a.z0 + u0, a.x1 + 1.1, a.z0 + u1, 2.92, 3.16, ao); }
      }
      return H;
    }
    function splitRuns(a0, a1, lo, hi, r) { var out = [], p = a0; while (a1 - p > hi) { var l = lo + r() * (hi - lo); if (a1 - p - l < lo * 0.7) break; out.push([p, p + l]); p += l; } out.push([p, a1]); return out; }

    var G = {};
    /* 圍合式街廓：四邊沿街的連棟（一段一段高低、顏色略有不同），中間是天井 */
    G.perim = function (B, d, r, res, sides) {
      var w = B.x1 - B.x0, dp = B.z1 - B.z0, wd = 11.5 + r() * 2.5;
      if (w < wd * 3.1 || dp < wd * 3.1) return G.mid(B, d, r, res, sides);
      var f = ri(r, d.floors[0], d.floors[1]), office = r() < 0.3 && d.floors[1] >= 8;
      var wings = [['N', B.x0, B.z0, B.x1, B.z0 + wd, 1], ['S', B.x0, B.z1 - wd, B.x1, B.z1, 1], ['W', B.x0, B.z0 + wd, B.x0 + wd, B.z1 - wd, 0], ['E', B.x1 - wd, B.z0 + wd, B.x1, B.z1 - wd, 0]];
      wings.forEach(function (g) {
        var runs = g[5] ? splitRuns(g[1], g[3], 13, 30, r) : splitRuns(g[2], g[4], 13, 30, r), gap = r() < 0.16 ? Math.floor(r() * runs.length) : -1;
        runs.forEach(function (rn, k) {
          if (k === gap && runs.length > 2) return;
          var a = g[5] ? { x0: rn[0], x1: rn[1], z0: g[2], z1: g[4] } : { x0: g[1], x1: g[3], z0: rn[0], z1: rn[1] }, fl = Math.max(3, f + ri(r, -1, 1));
          carve(a, res).forEach(function (pc) { building(pc, { fl: fl, st: office ? ST.office : ST.res, shop: sides[g[0]], face: g[0] }, r); });
        });
      });
      var cy = inset(B, wd + 3);
      if (cy.x1 - cy.x0 > 10 && cy.z1 - cy.z0 > 10) {
        if (r() < 0.3) carve({ x0: cy.x0 + 2, x1: cy.x0 + 2 + Math.min(16, (cy.x1 - cy.x0) * 0.5), z0: cy.z0 + 2, z1: cy.z0 + 2 + Math.min(12, (cy.z1 - cy.z0) * 0.5) }, res).forEach(function (pc) { building(pc, { fl: ri(r, 2, 3) }, r); });
        var n = Math.floor((cy.x1 - cy.x0) * (cy.z1 - cy.z0) / 420 * (0.6 + r()));
        for (var i = 0; i < n; i++) ptree(cy.x1 - 3 - r() * (cy.x1 - cy.x0) * 0.5, cy.z1 - 3 - r() * (cy.z1 - cy.z0 - 6), 6 + r() * 3, 2.3 + r());
      }
    };
    /* 混合街廓：切成大小不一的基地，每塊一棟 */
    G.mid = function (B, d, r, res, sides) {
      var lots = [];
      (function cut(a, depth) {
        var w = a.x1 - a.x0, dp = a.z1 - a.z0;
        if ((w < 34 && dp < 34) || depth > 4 || (w < 22 && dp < 46) || (dp < 22 && w < 46)) { lots.push(a); return; }
        if (w > dp) { var s = a.x0 + w * (0.38 + r() * 0.24); cut({ x0: a.x0, x1: s - 0.6, z0: a.z0, z1: a.z1 }, depth + 1); cut({ x0: s + 0.6, x1: a.x1, z0: a.z0, z1: a.z1 }, depth + 1); }
        else { var s2 = a.z0 + dp * (0.38 + r() * 0.24); cut({ x0: a.x0, x1: a.x1, z0: a.z0, z1: s2 - 0.6 }, depth + 1); cut({ x0: a.x0, x1: a.x1, z0: s2 + 0.6, z1: a.z1 }, depth + 1); }
      })(B, 0);
      lots.forEach(function (a) {
        if (r() < 0.06) { ptree((a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2, 7, 3); return; }
        var fl = ri(r, d.floors[0], d.floors[1] + 2), st = r() < 0.35 ? ST.office : ST.res, edgeN = Math.abs(a.z0 - B.z0) < 1, edgeS = Math.abs(a.z1 - B.z1) < 1, edgeW = Math.abs(a.x0 - B.x0) < 1, edgeE = Math.abs(a.x1 - B.x1) < 1;
        var shop = (edgeN && sides.N) || (edgeS && sides.S) || (edgeW && sides.W) || (edgeE && sides.E);
        carve(a, res).forEach(function (pc) {
          var H = building(pc, { fl: fl, st: st, shop: shop }, r);
          if (r() < 0.18 && pc.x1 - pc.x0 > 16 && pc.z1 - pc.z0 > 16) { var t = inset(pc, 3 + r() * 2); pbox(t.x0, t.z0, t.x1, t.z1, 0.15 + H, 0.15 + H + ri(r, 2, 5) * FH[st], { st: st, cl: st === ST.office ? CL.office : CL.res, par: 1, seed: Math.floor(r() * 256) }); }
        });
      });
    };
    /* 里弄：沿街一圈店屋，裡面是一排排雙坡頂的排屋 */
    G.rows = function (B, d, r, res, sides, o) {
      o = o || {};
      var w = B.x1 - B.x0, dp = B.z1 - B.z0, alongX = w >= dp, ring = 8.5, I = B;
      var rcs = o.rc || [C.roof, shade(C.roof, 0.94), C.roofWarm, shade(C.roofWarm, 1.05)], wc = o.wall || [C.wall2, C.wall4, C.shikumen];
      if (w > 50 && dp > 50) {
        [['N', B.x0, B.z0, B.x1, B.z0 + ring, 1], ['S', B.x0, B.z1 - ring, B.x1, B.z1, 1], ['W', B.x0, B.z0 + ring + 1, B.x0 + ring, B.z1 - ring - 1, 0], ['E', B.x1 - ring, B.z0 + ring + 1, B.x1, B.z1 - ring - 1, 0]].forEach(function (g) {
          var runs = g[5] ? splitRuns(g[1], g[3], 14, 26, r) : splitRuns(g[2], g[4], 14, 26, r), gap = Math.floor(r() * runs.length);
          runs.forEach(function (rn, k) {
            if (k === gap) { rn = [rn[0] + 4.5, rn[1]]; }
            var a = g[5] ? { x0: rn[0], x1: rn[1] - 0.4, z0: g[2], z1: g[4] } : { x0: g[1], x1: g[3], z0: rn[0], z1: rn[1] - 0.4 };
            carve(a, res).forEach(function (pc) { building(pc, { fl: sides[g[0]] ? 3 : ri(r, 2, 3), st: ST.lilong, shop: false, cl: sides[g[0]] ? CL.shop : CL.res, c: shade(pick(r, wc), 0.97 + r() * 0.06), roof: 'gable', rc: pick(r, rcs), rise: 2.6 }, r); });
          });
        });
        I = inset(B, ring + 4);
      }
      var rowD = 8.6, lane = 4.2, a0 = alongX ? I.z0 : I.x0, a1 = alongX ? I.z1 : I.x1, n = Math.floor((a1 - a0 + lane) / (rowD + lane));
      if (n < 1) return;
      var pad = (a1 - a0 - (n * rowD + (n - 1) * lane)) / 2, rc = pick(r, rcs), wcol = pick(r, wc);
      for (var k = 0; k < n; k++) {
        var p0 = a0 + pad + k * (rowD + lane), runs = alongX ? splitRuns(I.x0, I.x1, 22, 44, r) : splitRuns(I.z0, I.z1, 22, 44, r);
        runs.forEach(function (rn) {
          var a = alongX ? { x0: rn[0], x1: rn[1] - 2.6, z0: p0, z1: p0 + rowD } : { x0: p0, x1: p0 + rowD, z0: rn[0], z1: rn[1] - 2.6 };
          carve(a, res).forEach(function (pc) { building(pc, { fl: r() < 0.3 ? 3 : 2, st: ST.lilong, c: shade(wcol, 0.97 + r() * 0.06), roof: 'gable', rc: shade(rc, 0.96 + r() * 0.08), rise: 2.4 }, r); });
        });
      }
    };
    /* 花園洋房：每塊地一棟四坡頂的小樓，院子裡有樹 */
    G.villas = function (B, d, r, res) {
      var plot = 25, nx = Math.max(1, Math.floor((B.x1 - B.x0) / plot)), nz = Math.max(1, Math.floor((B.z1 - B.z0) / plot)), sx = (B.x1 - B.x0) / nx, sz = (B.z1 - B.z0) / nz;
      var rcs = [[176, 156, 146], [165, 150, 142], C.roof, [158, 164, 160]];
      for (var i = 0; i < nx; i++) for (var j = 0; j < nz; j++) {
        var x = B.x0 + i * sx, z = B.z0 + j * sz, big = r() < 0.16, hw = (big ? 16 : 11 + r() * 3) / 2, hd = (big ? 13 : 9.5 + r() * 2.5) / 2, cx = x + sx / 2 + (r() - 0.5) * (sx - hw * 2 - 6), cz = z + sz / 2 + (r() - 0.5) * (sz - hd * 2 - 6);
        var a = { x0: cx - hw, x1: cx + hw, z0: cz - hd, z1: cz + hd }, rc = pick(r, rcs), wc = shade(pick(r, [C.wall4, C.wall2, C.historic4, [226, 221, 208]]), 0.98 + r() * 0.04);
        carve(a, res).forEach(function (pc) { building(pc, { fl: big ? 3 : ri(r, 2, 3), st: ST.lilong, c: wc, roof: 'hip', rc: rc, rise: 3 }, r); });
        var nt = 1 + Math.floor(r() * 3);
        for (var t = 0; t < nt; t++) { var tx = x + 2 + r() * (sx - 4), tz = z + 2 + r() * (sz - 4); if (tx > a.x0 - 2 && tx < a.x1 + 2 && tz > a.z0 - 2 && tz < a.z1 + 2) continue; if (res.some(function (h) { return tx > h.x0 - 1 && tx < h.x1 + 1 && tz > h.z0 - 1 && tz < h.z1 + 1; })) continue; ptree(tx, tz, 8 + r() * 4, 3 + r() * 1.4); }
      }
    };
    /* 板樓小區：一排排朝南的住宅樓，樓間有樹 */
    G.slabs = function (B, d, r, res) {
      var w = B.x1 - B.x0, dp = B.z1 - B.z0, fl = ri(r, 11, 24), H = fl * 3.0, sd = 13, gap = Math.max(20, H * 0.5), n = Math.max(1, Math.floor((dp + gap) / (sd + gap))), two = w > 96, len = two ? (w - 14) / 2 : Math.min(w - 4, 64);
      var pad = (dp - (n * sd + (n - 1) * gap)) / 2, wc = shade(pick(r, WALLS), 0.98 + r() * 0.04);
      for (var k = 0; k < n; k++) {
        var z = B.z0 + pad + k * (sd + gap);
        (two ? [B.x0 + 2, B.x1 - 2 - len] : [B.x0 + (w - len) / 2]).forEach(function (x) {
          carve({ x0: x, x1: x + len, z0: z, z1: z + sd }, res).forEach(function (pc) {
            pbox(pc.x0, pc.z0, pc.x1, pc.z1, 0.15, 0.15 + H, { st: ST.res, cl: CL.res, c: wc, par: 1, seed: Math.floor(r() * 256) });
            var l = pc.x1 - pc.x0; [0.25, 0.75].forEach(function (f) { pbox(pc.x0 + l * f - 2.2, pc.z0 + 3, pc.x0 + l * f + 2.2, pc.z0 + 8, 0.15 + H, 0.15 + H + 3, { c: wc, noMap: true }); });
          });
        });
        if (k < n - 1) for (var t = 0; t < w / 22; t++) ptree(B.x0 + 4 + r() * (w - 8), z + sd + 5 + r() * (gap - 10), 6 + r() * 3, 2.4 + r());
      }
    };
    /* 裙樓＋塔樓。陸家嘴（d.big）更高、玻璃幕牆更多 */
    G.tower = function (B, d, r, res, sides) {
      var w = B.x1 - B.x0, dp = B.z1 - B.z0, big = !!d.big, pf = ri(r, 3, 5), pH = pf * 4.5, P = inset(B, big ? 6 : 2);
      var curtain = r() < (big ? 0.72 : 0.42), st = curtain ? ST.curtain : ST.office, c = curtain ? shade(pick(r, [C.glass, C.glass2, [186, 196, 204]]), 0.97 + r() * 0.06) : shade(pick(r, WALLS), 0.97 + r() * 0.05);
      var solid = carve(P, res); solid.forEach(function (pc) { pbox(pc.x0, pc.z0, pc.x1, pc.z1, 0.15, 0.15 + pH, { st: ST.shop, cl: CL.shop, c: shade(pick(r, WALLS), 1), par: 1, seed: Math.floor(r() * 256) }); });
      if (!solid.length) return;
      var S = solid.reduce(function (a, b) { return (a.x1 - a.x0) * (a.z1 - a.z0) > (b.x1 - b.x0) * (b.z1 - b.z0) ? a : b; });
      var tw = clamp(Math.min(S.x1 - S.x0, S.z1 - S.z0) * (big ? 0.5 : 0.46), 20, big ? 52 : 40), td = tw * (0.78 + r() * 0.36);
      if (tw > S.x1 - S.x0 - 4 || td > S.z1 - S.z0 - 4) { td = Math.min(td, S.z1 - S.z0 - 4); tw = Math.min(tw, S.x1 - S.x0 - 4); if (tw < 12 || td < 12) return; }
      var cx = S.x0 + tw / 2 + 2 + r() * (S.x1 - S.x0 - tw - 4), cz = S.z0 + td / 2 + 2 + r() * (S.z1 - S.z0 - td - 4), fl = ri(r, d.tower[0], d.tower[1]), fh = FH[st], H = fl * fh, y0 = 0.15 + pH, shape = Math.floor(r() * (big ? 6 : 4)), seed = Math.floor(r() * 256), o = { st: st, cl: CL.office, c: c, seed: seed, par: 1 };
      if (shape === 0) { pbox(cx - tw / 2, cz - td / 2, cx + tw / 2, cz + td / 2, y0, y0 + H, o); roofStuff(cx - tw / 2, cz - td / 2, cx + tw / 2, cz + td / 2, y0 + H, r); }
      else if (shape === 1) { var k1 = 0.6 + r() * 0.12, k2 = 0.84 + r() * 0.06; pbox(cx - tw / 2, cz - td / 2, cx + tw / 2, cz + td / 2, y0, y0 + H * k1, o); pbox(cx - tw * 0.41, cz - td * 0.41, cx + tw * 0.41, cz + td * 0.41, y0 + H * k1, y0 + H * k2, o); pbox(cx - tw * 0.3, cz - td * 0.3, cx + tw * 0.3, cz + td * 0.3, y0 + H * k2, y0 + H, o); }
      else if (shape === 2) { pbox(cx - tw / 2, cz - td / 2, cx + tw / 2, cz + td / 2, y0, y0 + H * 0.9, o); pfrust(cx, cz, tw / 2, td / 2, y0 + H * 0.9, tw * 0.3, td * 0.3, y0 + H, { st: st, cl: CL.office, c: c, seed: seed }); }
      else if (shape === 3) { var g = tw * 0.14; pbox(cx - tw / 2, cz - td / 2, cx - g, cz + td / 2, y0, y0 + H, o); pbox(cx + g, cz - td / 2, cx + tw / 2, cz + td / 2, y0, y0 + H * (0.86 + r() * 0.1), o); pbox(cx - g, cz - td * 0.3, cx + g, cz + td * 0.3, y0, y0 + H * 0.8, { st: ST.curtain, cl: CL.office, c: C.glass2, seed: seed }); }
      else if (shape === 4) { pfrust(cx, cz, tw / 2, td / 2, y0, tw * 0.36, td * 0.36, y0 + H, { st: st, cl: CL.office, c: c, seed: seed }); }
      else { var R = tw / 2; plathe(cx, cz, [[R, y0], [R, y0 + H * 0.92], [R * 0.72, y0 + H], [0.05, y0 + H]], 16, { st: st, cl: CL.office, c: c, seed: seed, map: 1 }); }
      if (r() < 0.5) { W(cx, cz, _w); beam(_w[0], y0 + H, _w[1], _w[0], y0 + H + 8 + r() * 16, _w[1], 0.7, [150, 156, 160]); if (H > 120) pglow(cx, cz, y0 + H + 14, [255, 90, 80], -9, 5); }
      else if (H > 70) pglow(cx, cz, y0 + H + 2.2, [255, 80, 70], -6, 5);   // 樓頂的紅色航空燈（負的大小＝一明一滅）
      if (big) for (var t = 0; t < 6; t++) { var tx = B.x0 + 2 + r() * (w - 4), tz = r() < 0.5 ? B.z0 + 2.5 : B.z1 - 2.5; ptree(tx, tz, 6 + r() * 2, 2.2); }
    };
    G.green = function (B, d, r) { for (var i = 0; i < (B.x1 - B.x0) * (B.z1 - B.z0) / 160; i++) ptree(B.x0 + 3 + r() * (B.x1 - B.x0 - 6), B.z0 + 3 + r() * (B.z1 - B.z0 - 6), 6 + r() * 5, 2.4 + r() * 1.6); };
    /* 外灘萬國建築：石造大樓，檐口線、角樓、中央塔或馬薩式屋頂 */
    G.bund = function (B, d, r, res) {
      var runs = splitRuns(B.z0, B.z1, 42, 78, r);
      runs.forEach(function (rn) { carve({ x0: B.x0, x1: B.x1, z0: rn[0] + 1, z1: rn[1] - 1 }, res).forEach(function (a) { bundBuilding(a, r, Math.floor(r() * 4)); }); });
    };
    function bundBuilding(a, r, variant, o) {
      o = o || {};
      var c = o.c || shade(pick(r, HIST), 0.97 + r() * 0.05), fl = o.fl || ri(r, 6, 8), H = fl * FH[ST.hist], y0 = 0.15, seed = Math.floor(r() * 256), mo = { st: ST.hist, cl: CL.flood, c: c, seed: seed };
      var w = a.x1 - a.x0, dp = a.z1 - a.z0, cx = (a.x0 + a.x1) / 2, cz = (a.z0 + a.z1) / 2;
      pbox(a.x0, a.z0, a.x1, a.z1, y0, y0 + H, { st: ST.hist, cl: CL.flood, c: c, seed: seed, par: 1 });
      pbox(a.x0 - 0.5, a.z0 - 0.5, a.x1 + 0.5, a.z1 + 0.5, y0 + H - 1.4, y0 + H - 0.5, { c: shade(c, 1.04), noMap: true, noTop: false });
      pbox(a.x0 - 0.35, a.z0 - 0.35, a.x1 + 0.35, a.z1 + 0.35, y0, y0 + 1.1, { c: shade(c, 0.93), noMap: true });
      if (variant !== 2) roofStuff(a.x0 + 4, a.z0 + 4, a.x1 - 14, a.z1 - 4, y0 + H, r);
      var ex = a.x1 - 6, hd = Math.min(dp * 0.5 - 2, 9);
      if (variant === 0) { [[a.x1 - 5, a.z0 + 5], [a.x1 - 5, a.z1 - 5]].forEach(function (p) { pbox(p[0] - 4, p[1] - 4, p[0] + 4, p[1] + 4, y0 + H, y0 + H + 6, mo); plathe(p[0], p[1], domeProf(4.3, y0 + H + 6, 4, 1.2), 10, { c: shade(C.roof, 0.92) }); }); }
      else if (variant === 1) { pbox(ex - 7, cz - hd, ex + 5, cz + hd, y0 + H, y0 + H + 12, mo); pfrust(ex - 1, cz, 6.4, hd + 0.4, y0 + H + 12, 0.3, 0.3, y0 + H + 22, { c: shade(C.roof, 0.9), top: false, noMap: true }); }
      else if (variant === 2) { pfrust(cx, cz, w / 2 - 0.6, dp / 2 - 0.6, y0 + H, w / 2 - 4.5, dp / 2 - 4.5, y0 + H + 5.5, { c: shade(C.roof, 0.92), cr: shade(C.roof, 0.98), noMap: true }); }
      else { pbox(ex - 8, cz - hd, ex + 5, cz + hd, y0 + H, y0 + H + 9, mo); pbox(ex - 6, cz - hd * 0.7, ex + 3.5, cz + hd * 0.7, y0 + H + 9, y0 + H + 16, mo); pbox(ex - 4, cz - hd * 0.42, ex + 2, cz + hd * 0.42, y0 + H + 16, y0 + H + 21, mo); }
      return H;
    }
    /* 城隍廟老街：飛簷店樓 */
    G.bazaar = function (B, d, r, res, sides) {
      var wd = 12, rc = [138, 147, 152], wc = [C.historic4, [214, 203, 188], [206, 194, 180]];
      [['N', B.x0, B.z0, B.x1, B.z0 + wd, 1], ['S', B.x0, B.z1 - wd, B.x1, B.z1, 1], ['W', B.x0, B.z0 + wd + 2, B.x0 + wd, B.z1 - wd - 2, 0], ['E', B.x1 - wd, B.z0 + wd + 2, B.x1, B.z1 - wd - 2, 0]].forEach(function (g) {
        var runs = g[5] ? splitRuns(g[1], g[3], 15, 24, r) : splitRuns(g[2], g[4], 15, 24, r);
        runs.forEach(function (rn) {
          var a = g[5] ? { x0: rn[0], x1: rn[1] - 1.4, z0: g[2], z1: g[4] } : { x0: g[1], x1: g[3], z0: rn[0], z1: rn[1] - 1.4 };
          carve(a, res).forEach(function (pc) {
            var fl = ri(r, 2, 3), H = fl * 3.6; pbox(pc.x0, pc.z0, pc.x1, pc.z1, 0.15, 0.15 + H, { st: ST.shop, cl: CL.shop, c: shade(pick(r, wc), 0.98 + r() * 0.04), roof: 'pagoda', rc: shade(rc, 0.95 + r() * 0.1), seed: Math.floor(r() * 256) });
            var mx = (pc.x0 + pc.x1) / 2, mz = (pc.z0 + pc.z1) / 2; pglow(mx, mz, 0.15 + H - 0.4, [226, 132, 112], 6, 3);
          });
        });
      });
      var I = inset(B, wd + 6); if (I.x1 - I.x0 > 10 && I.z1 - I.z0 > 8) { var cx = (I.x0 + I.x1) / 2, cz = (I.z0 + I.z1) / 2; carve({ x0: cx - 5, x1: cx + 5, z0: cz - 4, z1: cz + 4 }, res).forEach(function (pc) { pbox(pc.x0, pc.z0, pc.x1, pc.z1, 0.15, 5.5, { st: ST.shop, cl: CL.shop, c: C.historic4, roof: 'pagoda' }); }); ptree(I.x0 + 2, I.z0 + 2, 7, 2.6); ptree(I.x1 - 2, I.z1 - 2, 7, 2.6); }
    };
    /* 新天地：石庫門排屋（青磚＋紅磚帶），巷子裡有陽傘座位 */
    G.xintiandi = function (B, d, r, res, sides) {
      G.rows(B, d, r, res, { N: 1, S: 1, W: 1, E: 1 }, { rc: [[150, 147, 143], [158, 152, 146], [143, 146, 148]], wall: [C.shikumen, [192, 184, 176], [199, 193, 186], C.brick] });
      for (var i = 0; i < 7; i++) umbrella(B.x0 - 2.2 + (r() < 0.5 ? 0 : B.x1 - B.x0 + 4.4), B.z0 + 8 + r() * (B.z1 - B.z0 - 16), pick(r, ACC));
    };
    /* 田子坊：很密的小房子與窄巷 */
    G.lanes = function (B, d, r, res) {
      var x, z, sx = 11.5, sz = 12.5;
      for (x = B.x0; x + 8 < B.x1; x += sx) for (z = B.z0; z + 8 < B.z1; z += sz) {
        if (r() < 0.07) { ptree(x + 4, z + 4, 6, 2.2); continue; }
        var a = { x0: x + r() * 0.8, x1: Math.min(B.x1, x + sx - 2.6 - r()), z0: z + r() * 0.8, z1: Math.min(B.z1, z + sz - 2.8 - r()) }, gab = r() < 0.6;
        carve(a, res).forEach(function (pc) {
          var H = building(pc, { fl: ri(r, 2, 3), st: ST.lilong, cl: CL.shop, c: shade(pick(r, [C.wall4, C.shikumen, C.brick, C.wall2]), 0.97 + r() * 0.06), roof: gab ? 'gable' : null, rc: pick(r, [C.roofWarm, C.roof, [150, 147, 143]]), rise: 2.2 }, r);
          if (r() < 0.5) psign(pc.x0 - 0.5, (pc.z0 + pc.z1) / 2, 3.2, 1.6, 0.9, 0.3, pick(r, ACC), false);
        });
      }
    };

    // ---------- 店面（地點的房子）----------
    /* 胡同街廓：一排一排的四合院。東西向的胡同把街廓切成幾排，每排是並肩的院子——北房（正房）、南房（倒座）、東西廂房圍著院子，
       灰磚牆、灰瓦人字頂，院裡一棵樹，東南角開一扇紅門。沿商店街的那一側改成一兩層的鋪面房 */
    G.hutong = function (B, d, r, res, sides) {
      var GW = [[152, 153, 152], [160, 160, 157], [146, 148, 149]], GR = [[112, 117, 122], [120, 124, 127], [106, 111, 117]], I = { x0: B.x0, x1: B.x1, z0: B.z0, z1: B.z1 }, ring = 8.6;
      ['N', 'S', 'W', 'E'].forEach(function (g) {
        if (!sides[g]) return;
        var ax = g === 'N' || g === 'S', a = g === 'N' ? { x0: B.x0, x1: B.x1, z0: B.z0, z1: B.z0 + ring } : g === 'S' ? { x0: B.x0, x1: B.x1, z0: B.z1 - ring, z1: B.z1 } : g === 'W' ? { x0: B.x0, x1: B.x0 + ring, z0: I.z0, z1: I.z1 } : { x0: B.x1 - ring, x1: B.x1, z0: I.z0, z1: I.z1 };
        (ax ? splitRuns(a.x0, a.x1, 9, 16, r) : splitRuns(a.z0, a.z1, 9, 16, r)).forEach(function (rn) {
          var pc0 = ax ? { x0: rn[0], x1: rn[1] - 0.3, z0: a.z0, z1: a.z1 } : { x0: a.x0, x1: a.x1, z0: rn[0], z1: rn[1] - 0.3 }, fl = ri(r, 1, 2), wc = shade(pick(r, GW), 0.98 + r() * 0.05), rc = pick(r, GR);
          carve(pc0, res).forEach(function (pc) { if (pc.x1 - pc.x0 < 4 || pc.z1 - pc.z0 < 4) return; building(pc, { fl: fl, st: ST.shop, cl: CL.shop, c: wc, roof: 'gable', rc: rc, rise: 2 }, r); });
        });
        if (g === 'N') I.z0 += ring + 3.4; else if (g === 'S') I.z1 -= ring + 3.4; else if (g === 'W') I.x0 += ring + 3.4; else I.x1 -= ring + 3.4;
      });
      var w = I.x1 - I.x0, dp = I.z1 - I.z0; if (w < 14 || dp < 14) return;
      var lane = 3.6, nRow = Math.max(1, Math.round((dp + lane) / (33 + lane))), rowD = (dp - (nRow - 1) * lane) / nRow, k;
      function yard(a) {
        var dd = a.z1 - a.z0, wc = shade(pick(r, GW), 0.98 + r() * 0.05), rc = pick(r, GR), hN = 3.5 + r() * 0.5, hS = 3, sd = Math.floor(r() * 256), big = dd >= 17 && a.x1 - a.x0 >= 15;
        var parts = !big ? [[a.x0, a.z0, a.x1, a.z1, hN]] : [[a.x0 + 0.4, a.z0, a.x1 - 0.4, a.z0 + 7.2, hN], [a.x0 + 0.4, a.z1 - 5.4, a.x1 - 4.4, a.z1, hS], [a.x0 + 0.4, a.z0 + 8.6, a.x0 + 5.6, a.z1 - 6.8, hS], [a.x1 - 5.6, a.z0 + 8.6, a.x1 - 0.4, a.z1 - 6.8, hS]];
        var one = r() < 0.5 ? 2 + Math.floor(r() * 2) : -1;   // 一半的院子只有一邊有廂房
        parts.forEach(function (q, qi) {
          if ((DET <= 0 && qi > 1) || qi === one) return;   // 細節關掉時只留正房和倒座
          carve({ x0: q[0], z0: q[1], x1: q[2], z1: q[3] }, res).forEach(function (pc) { if (pc.x1 - pc.x0 < 3 || pc.z1 - pc.z0 < 3) return; pbox(pc.x0, pc.z0, pc.x1, pc.z1, 0.15, 0.15 + q[4], { st: ST.brick, cl: CL.res, c: wc, roof: 'gable', rc: rc, rise: qi ? 1.7 : 2.2, seed: sd + qi }); });
        });
        if (!big || res.some(function (h) { return !(h.x1 <= a.x0 - 1 || h.x0 >= a.x1 + 1 || h.z1 <= a.z0 - 1 || h.z0 >= a.z1 + 1); })) return;
        if (DET > 0.5) {   // 門樓（小瓦頂）、紅門；有些人家門口掛燈籠、靠牆停一輛自行車、擺一盆花
          var hv = r(); pbox(a.x1 - 4.2, a.z1 - 0.9, a.x1 - 0.4, a.z1 - 0.3, 0.15, 2.9, hv < 0.42 ? { c: shade(wc, 0.95), noMap: true, roof: 'gable', rc: rc, rise: 0.7 } : { c: shade(wc, 0.95), noMap: true }); pbox(a.x1 - 3.2, a.z1 - 0.42, a.x1 - 1.5, a.z1 - 0.16, 0.2, 2.45, { c: [158, 68, 56], noMap: true });
          if (hv < 0.22) { pbox(a.x1 - 1.3, a.z1 - 0.2, a.x1 - 1, a.z1 + 0.1, 2.05, 2.5, { c: [198, 72, 58], noMap: true }); pglow(a.x1 - 1.15, a.z1 + 0.35, 2.3, [240, 124, 92], 3.4, 3); }
          if (hv > 0.16 && hv < 0.38) pbox(a.x1 - 7.2, a.z1 + 0.1, a.x1 - 5.56, a.z1 + 0.3, 0.2, 1.05, { c: [[92, 110, 132], [176, 96, 84], [70, 74, 80]][Math.floor(hv * 50) % 3], noMap: true });
          if (hv > 0.85) plathe(a.x1 - 4.7, a.z1 + 0.45, [[0.3, 0.15], [0.5, 0.7], [0.32, 1.2], [0.05, 1.35]], 5, { c: [128, 152, 126] });
        }
        if (DET > 0 && r() < 0.5) ptree((a.x0 + a.x1) / 2 + (r() - 0.5) * 1.6, (a.z0 + 8.6 + a.z1 - 6.8) / 2 + (r() - 0.5) * 2, 5.5 + r() * 2.5, 1.9 + r() * 0.7);
      }
      for (k = 0; k < nRow; k++) { var z0 = I.z0 + k * (rowD + lane); splitRuns(I.x0, I.x1, 20, 31, r).forEach(function (rn) { yard({ x0: rn[0], x1: rn[1] - 0.5, z0: z0, z1: z0 + rowD }); }); }
    };
    function poiBuilding(p, r, dk) {
      var a = p.lot, s = p.side || 'S', k = p.k, acc = ACC[hash3(a.x0, a.z0, 5) % ACC.length];
      var fl = k === 'stay' ? 3 : k === 'restaurant' || k === 'book' || k === 'bistro' ? 3 : 2, H = fl * 3.4;
      var DS = (def.districts[dk] || {}).shop || null;   // 這一區店面的樣子（北京的胡同：灰磚牆、灰瓦人字頂）；沒給就照上海的規則
      if (DS && DS.maxFl && fl > DS.maxFl) { fl = DS.maxFl; H = fl * 3.4; }
      var pitched = (DS ? !!DS.roof : (dk === 'french' || dk === 'wukang' || dk === 'oldtown' || dk === 'xintiandi' || dk === 'lanes')) && k !== 'conv';
      var wc = k === 'conv' ? [232, 232, 228] : DS && DS.wall ? DS.wall : dk === 'xintiandi' ? [203, 196, 188] : dk === 'bazaar' ? [220, 209, 193] : shade(C.wall4, 1.02);
      var b = pbox(a.x0, a.z0, a.x1, a.z1, 0.15, 0.15 + H, { st: ST.shop, cl: CL.shop, c: wc, par: 1, roof: dk === 'bazaar' ? 'pagoda' : pitched ? 'gable' : null, rc: DS && DS.roof ? DS.roof : dk === 'xintiandi' ? [150, 147, 143] : [165, 152, 144], rise: 2.6, seed: 200 + (hash3(a.x0, a.z0, 3) & 31) });
      var mx = (a.x0 + a.x1) / 2, mz = (a.z0 + a.z1) / 2, w = (s === 'N' || s === 'S') ? a.x1 - a.x0 : a.z1 - a.z0, door, out;
      if (s === 'S') { door = [mx, a.z1 + 2.2]; out = [0, 1]; pbox(a.x0 + 0.6, a.z1, a.x1 - 0.6, a.z1 + 1.5, 3.15, 3.4, { c: acc, noMap: true }); psign(a.x1 - 1.2, a.z1 + 0.7, 4.3, 1.3, 1.5, 0.3, acc, false); }
      else if (s === 'N') { door = [mx, a.z0 - 2.2]; out = [0, -1]; pbox(a.x0 + 0.6, a.z0 - 1.5, a.x1 - 0.6, a.z0, 3.15, 3.4, { c: acc, noMap: true }); psign(a.x1 - 1.2, a.z0 - 0.7, 4.3, 1.3, 1.5, 0.3, acc, false); }
      else if (s === 'E') { door = [a.x1 + 2.2, mz]; out = [1, 0]; pbox(a.x1, a.z0 + 0.6, a.x1 + 1.5, a.z1 - 0.6, 3.15, 3.4, { c: acc, noMap: true }); psign(a.x1 + 0.7, a.z1 - 1.2, 4.3, 1.3, 1.5, 0.3, acc, true); }
      else { door = [a.x0 - 2.2, mz]; out = [-1, 0]; pbox(a.x0 - 1.5, a.z0 + 0.6, a.x0, a.z1 - 0.6, 3.15, 3.4, { c: acc, noMap: true }); psign(a.x0 - 0.7, a.z1 - 1.2, 4.3, 1.3, 1.5, 0.3, acc, true); }
      if (k === 'conv') { pglow(door[0], door[1], 3.2, [236, 238, 232], 8, 6); }
      if (k === 'cafe' || k === 'bistro' || k === 'dessert' || k === 'tea') { var px = -out[1], pz = out[0]; [-0.28, 0.28].forEach(function (f) { umbrella(door[0] + px * w * f + out[0] * 0.6, door[1] + pz * w * f + out[1] * 0.6, acc); }); }
      if (k === 'flower') { for (var i = 0; i < 4; i++) { var fx = door[0] - out[1] * (i - 1.5) * 1.4 - out[0] * 1.2, fz = door[1] + out[0] * (i - 1.5) * 1.4 - out[1] * 1.2; plathe(fx, fz, [[0.45, 0.15], [0.5, 0.6], [0.02, 0.6]], 6, { c: [190, 178, 160] }); plathe(fx, fz, sphereProf(0.5, 1, 4), 6, { c: pick(r, [[214, 178, 186], [222, 206, 160], [176, 196, 168]]), st: ST.leaf }); } }
      if (k === 'stay') { ptree(mx, mz + (s === 'N' ? 8 : -8), 7, 2.6); pglow(door[0], door[1], 2.6, [236, 206, 150], 7, 6); }
      p.pp = [mx, mz]; p.doorP = door; p.top = b ? b.top : H;
    }

    // ====================================================================
    // 北京的造型元件：殿頂、殿、亭、紅牆、城門、山丘、宮院（上海沒用到；只有北京的分區產生器會叫）
    // ====================================================================
    var PALC = { red: [176, 78, 62], marble: [226, 224, 216], marbleTop: [212, 210, 202], dark: [72, 56, 52], grey: [150, 151, 149] };
    var BEAMC = [58, 104, 122], PLQG = [206, 168, 84], PLQB = [44, 64, 150];
    var TILE = { gold: [222, 172, 86], green: [112, 146, 122], blue: [58, 78, 136], grey: [112, 117, 122], teal: [104, 128, 122] };
    /* 冬天湖面結冰（def.freeze 的城市）：水面換成冰的顏色，不反光 */
    var ICE = !!def.freeze && (opts.season || 'winter') === 'winter', WATC = ICE ? [212, 221, 227] : [100, 130, 152], WATM = ICE ? M0 : m4(ST.pond, 0, 0, 0);
    /* 只登記外框（給避讓、高度圖、鏡頭用），不產生幾何：台基這類比 2.5 m 矮、或是手工拼出來的量體 */
    function mapBox(x0, z0, x1, z1, top, y0) { var cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = wp(cx, cz), F = frameAt(cx, cz); boxes.push(w[0], w[1], F.ca, F.sa, (x1 - x0) / 2 * F.su, (z1 - z0) / 2 * F.sv, top, y0 == null ? 0.15 : y0, F.k); }
    /* 中式殿頂（世界座標；hw≥hd 時屋脊沿 a 方向）：簷口出挑，屋面下緩上陡（兩段折線近似「反宇」的曲線）。
       預設是庑殿（四坡）；gab＝歇山（上半是人字頂）；正方形的平面自動變成攢尖頂、頂上一顆鎏金寶頂。回傳最高點 */
    function croof(cx, cz, ca, sa, hw, hd, y, c, o) {
      o = o || {};
      if (hd > hw + 0.01) return croof(cx, cz, -sa, ca, hd, hw, y, c, o);
      var ov = o.ov == null ? 2 : o.ov, rise = o.rise || (hd + ov) * 0.62 + 0.4, ye = y - 0.3, Lr = Math.max(0.05, hw - hd * (o.gab ? 0.42 : 0.8)), c2 = shade(c, 0.88);
      var mw = Lr + (hw + ov - Lr) * 0.46, md = (hd + ov) * 0.46, ym = ye + rise * 0.42, yt = ye + rise, kk = Math.max(0.7, Math.min(1.5, hw / 13));
      function Pt(lx, lz, yy) { return [cx + ca * lx - sa * lz, yy + 0.1, cz + sa * lx + ca * lz]; }
      frust(cx, cz, ca, sa, hw + ov, hd + ov, ye, mw, md, ym, c, MGLZ, 99, 99, false);
      if (o.gab) gable(cx, cz, ca, sa, mw, md, ym, rise * 0.58, 0, c, o.gc || c2, MGLZ);
      else frust(cx, cz, ca, sa, mw, md, ym, Lr, 0.05, yt, c, MGLZ, 99, 99, false);
      if (DET > 0.5 && hw >= 3.4 && !o.plain) {   // 垂脊、戧脊（末端翹起來當簷角）；大殿的戧脊上蹲一排走獸；簷下一圈斗拱的青綠色帶
        [-1, 1].forEach(function (s) { [-1, 1].forEach(function (t) {
          var a = Pt(s * (o.gab ? mw : Lr), 0, yt), b = Pt(s * mw, t * md, ym), e = Pt(s * (hw + ov + 0.5), t * (hd + ov + 0.5), ye + 0.62);
          beam(a[0], a[1], a[2], b[0], b[1], b[2], 0.26, c2, M0); beam(b[0], b[1], b[2], e[0], e[1], e[2], 0.26, c2, M0);
          if (hw >= 12) for (var q = 1; q <= 3; q++) { var f = 0.4 + q * 0.15, g = [b[0] + (e[0] - b[0]) * f, b[1] + (e[1] - b[1]) * f, b[2] + (e[2] - b[2]) * f]; wbox(g[0], g[2], ca, sa, 0.17 * kk, 0.17 * kk, g[1], g[1] + 0.6 * kk, 0, c2, M0, c2, M0, 99, 99); }
        }); });
        wbox(cx, cz, ca, sa, hw + ov * 0.42, hd + ov * 0.42, y - 0.5 - 0.4 * kk, y - 0.22, 0, BEAMC, M0, BEAMC, M0, 99, 99, true);
      }
      var rl = o.gab ? mw : Lr;
      if (rl > 0.6) {
        if (DET > 0) {   // 正脊；兩端的吻獸（往上翹、尾巴朝裡勾）
          wbox(cx, cz, ca, sa, rl, 0.24, yt - 0.25, yt + 0.42, 0, c2, M0, c2, M0, 99, 99);
          [-1, 1].forEach(function (s) {
            wbox(cx + ca * (rl - 0.3 * kk) * s, cz + sa * (rl - 0.3 * kk) * s, ca, sa, 0.46 * kk, 0.3, yt + 0.3, yt + 0.3 + 1.05 * kk, 0, c2, M0, c2, M0, 99, 99);
            if (DET > 0.5 && hw >= 7) wbox(cx + ca * (rl - 0.62 * kk) * s, cz + sa * (rl - 0.62 * kk) * s, ca, sa, 0.26 * kk, 0.26, yt + 0.3 + 0.8 * kk, yt + 0.3 + 1.6 * kk, 0, c2, M0, c2, M0, 99, 99);
          });
        }
        return yt + 1 + 0.8 * kk;
      }
      lathe(cx, cz, [[0.05, yt - 0.3], [0.5, yt + 0.2], [0.42, yt + 0.7], [0.05, yt + 1.2]], 6, [216, 184, 104], M0);
      return yt + 1.2;
    }
    /* 一座殿（平面座標）：台基（base＝[外擴, 高]，可無）＋牆身（紅柱、槅扇、簷下彩畫）＋殿頂。dbl＝重簷：下簷一圈，牆身往內收一點再蓋頂。
       mapY0＝外框從哪個高度算起（蓋在高台上的殿，外框要從地面算，人才不會從台基裡穿過去）。
       porch＝哪幾面是前廊（'s'、'ns'、'e'、'nsew'…）：那一面的牆往裡退，簷下一排獨立的紅柱、柱頭一道彩畫的額枋。open＝整座是敞開的門樓（只有柱子，人可以穿過去）。
       face＝正面朝哪（預設朝南）：正面簷下掛一塊藍底金框的匾，中間一扇開著的門 */
    function phall(x0, z0, x1, z1, y0, o) {
      o = o || {};
      var cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; W(cx, cz, _w); var wx = _w[0], wz = _w[1], F = frameAt(cx, cz), ca = F.ca, sa = F.sa, hw = (x1 - x0) / 2 * F.su, hd = (z1 - z0) / 2 * F.sv, v0 = M.n;
      var h = o.h || 5, rc = o.rc || TILE.gold, wc = o.c || PALC.red, yb = y0, bay = o.bay || 4, st = o.st == null ? ST.palace : o.st, cl = o.cl == null ? CL.flood : o.cl, ov = o.ov == null ? 2 : o.ov, top, k = 0.8;
      var pr = o.open ? (hw >= hd ? 'ns' : 'ew') : DET > 0 && o.porch ? o.porch : '', pd = pr ? Math.min(o.pd || 2.8, Math.min(hw, hd) * 0.42) : 0, face = o.face || (pr ? pr.charAt(0) : 's');
      var rS = pr.indexOf('s') >= 0 ? pd : 0, rN = pr.indexOf('n') >= 0 ? pd : 0, rE = pr.indexOf('e') >= 0 ? pd : 0, rW = pr.indexOf('w') >= 0 ? pd : 0;
      function L(lx, lz) { return [wx + ca * lx - sa * lz, wz + sa * lx + ca * lz]; }
      function lbox(lx0, lz0, lx1, lz1, ya, yc, c) { var q = L((lx0 + lx1) / 2, (lz0 + lz1) / 2); wbox(q[0], q[1], ca, sa, (lx1 - lx0) / 2, (lz1 - lz0) / 2, ya, yc, 0, c, M0, c, M0, 99, 99); }
      if (o.base) { wbox(wx, wz, ca, sa, hw + o.base[0], hd + o.base[0], yb, yb + o.base[1], 0, PALC.marble, m4(ST.marble, 0, 0, 0), PALC.marbleTop, M0, 2.4, o.base[1]); yb += o.base[1]; }
      var h1 = o.dbl ? h * 0.52 : h, wq = L((rW - rE) / 2, (rN - rS) / 2);
      if (!o.open) wbox(wq[0], wq[1], ca, sa, hw - (rW + rE) / 2, hd - (rN + rS) / 2, yb, yb + h1, 0, wc, m4(st, o.seed || 0, cl, 0), rc, M0, bay, o.dbl ? (o.fh || h1) : h, true);
      if (pr) {   // 前廊的柱子與額枋
        var nx = Math.max(1, Math.round(hw * 2 / bay)), nz = Math.max(1, Math.round(hd * 2 / bay)), i, q; if (o.open) { if (hw >= hd && nx % 2 === 0) nx++; if (hw < hd && nz % 2 === 0) nz++; }
        [['s', 1], ['n', -1]].forEach(function (e) { if (pr.indexOf(e[0]) < 0) return; var lz = e[1] * (hd - 0.45); for (i = 0; i <= nx; i++) { q = L(-hw + 0.45 + (hw * 2 - 0.9) * i / nx, lz); pole(q[0], q[1], yb, yb + h1 - 0.6, 0.36, wc); } lbox(-hw + 0.1, lz - 0.26, hw - 0.1, lz + 0.26, yb + h1 - 1, yb + h1, BEAMC); });
        [['e', 1], ['w', -1]].forEach(function (e) { if (pr.indexOf(e[0]) < 0) return; var lx = e[1] * (hw - 0.45); for (i = 0; i <= nz; i++) { q = L(lx, -hd + 0.45 + (hd * 2 - 0.9) * i / nz); pole(q[0], q[1], yb, yb + h1 - 0.6, 0.36, wc); } lbox(lx - 0.26, -hd + 0.1, lx + 0.26, hd - 0.1, yb + h1 - 1, yb + h1, BEAMC); });
      }
      if (o.dbl) {
        frust(wx, wz, ca, sa, hw + ov, hd + ov, yb + h1 - 0.3, hw * k, hd * k, yb + h1 + (hd * (1 - k) + ov) * 0.5, rc, MGLZ, 99, 99, false);
        wbox(wx, wz, ca, sa, hw * k, hd * k, yb + h1 + 0.4, yb + h, 0, wc, m4(st, st === ST.palace ? 7 : (o.seed || 0) + 1, cl, 0), rc, M0, bay, o.fh || h - h1 - 0.4, true);
        top = croof(wx, wz, ca, sa, hw * k, hd * k, yb + h, rc, { ov: ov, gab: o.gab, rise: o.rise, gc: wc });
      } else top = croof(wx, wz, ca, sa, hw, hd, yb + h, rc, { ov: ov, gab: o.gab, rise: o.rise, gc: wc });
      if (DET > 0.5 && st === ST.palace && !o.noPlq) {   // 匾額與開著的門
        var ns = face === 's' || face === 'n', sg = face === 's' || face === 'e' ? 1 : -1, HU = ns ? hw : hd, HV = ns ? hd : hw, rec = face === 's' ? rS : face === 'n' ? rN : face === 'e' ? rE : rW;
        var FB = function (u0, u1, v0b, v1b, ya, yc, c) { if (ns) lbox(u0, Math.min(sg * v0b, sg * v1b), u1, Math.max(sg * v0b, sg * v1b), ya, yc, c); else lbox(Math.min(sg * v0b, sg * v1b), u0, Math.max(sg * v0b, sg * v1b), u1, ya, yc, c); };
        if (HU >= 6) {
          var py1, ph, pv;
          if (o.dbl) { var sk = yb + h1 + (hd * (1 - k) + ov) * 0.5; py1 = yb + h - 0.1; ph = Math.min(2.1, py1 - sk + 0.25); pv = HV * k; }
          else { ph = Math.min(1.5, h * 0.25); py1 = yb + h - 0.28; pv = rec ? HV - 0.2 : HV; }
          if (ph >= 0.7) { FB(-ph * 0.37, ph * 0.37, pv, pv + 0.16, py1 - ph, py1, PLQG); FB(-ph * 0.29, ph * 0.29, pv + 0.1, pv + 0.22, py1 - ph * 0.92, py1 - ph * 0.08, PLQB); }
        }
        if (!o.open && HU >= 5) FB(-bay * 0.38, bay * 0.38, HV - rec - 0.05, HV - rec + 0.09, yb + 0.1, yb + h1 * 0.6, PALC.dark);
      }
      shearFrom(v0, wx, wz, [ca, sa], F.k);
      if (!o.noMap) boxes.push(wx, wz, ca, sa, hw + (o.base ? o.base[0] : 0), hd + (o.base ? o.base[0] : 0), yb + h, o.mapY0 == null ? y0 : o.mapY0, F.k);
      return { top: top, x: wx, z: wz };
    }
    /* 亭子（平面座標）：一圈紅柱＋一到三重簷的攢尖頂＋寶頂。n＝4 方亭、8 八角亭、16 圓亭；r＝半寬／半徑 */
    function ppav(px, pz, y0, r, o) {
      o = o || {}; var n = o.n || 4, tiers = o.tiers || 1, rc = o.rc || TILE.gold, hc = o.h || 3.2, w = wp(px, pz), F = frameAt(px, pz), ca = F.ca, sa = F.sa, y = y0, t, i, nc = n === 4 ? 4 : 8;
      if (o.base) { if (n === 4) wbox(w[0], w[1], ca, sa, r + 1, r + 1, y, y + o.base, 0, PALC.marble, m4(ST.marble, 0, 0, 0), PALC.marbleTop, M0, 2.4, o.base); else lathe(w[0], w[1], [[r + 1.1, y], [r + 1.1, y + o.base], [0.05, y + o.base]], Math.max(n, 12), PALC.marble, M0); y += o.base; }
      for (i = 0; i < nc; i++) { var a = (i + 0.5) / nc * TAU, dx = Math.cos(a) * r * (n === 4 ? 1.2 : 0.9), dz = Math.sin(a) * r * (n === 4 ? 1.2 : 0.9); pole(w[0] + ca * dx - sa * dz, w[1] + sa * dx + ca * dz, y, y + hc, 0.2, PALC.red); }
      y += hc;
      for (t = 0; t < tiers; t++) {
        var rr = r * (1 - 0.24 * t), last = t === tiers - 1, rise = last ? rr * 0.85 + 0.7 : 1.2, rin = last ? 0.05 : rr * 0.74, ro = rr + 1.1, rm = ro * 0.5 + rin * 0.5;
        if (n === 4) { frust(w[0], w[1], ca, sa, ro, ro, y - 0.25, rm, rm, y + rise * 0.38, rc, MGLZ, 99, 99, false); frust(w[0], w[1], ca, sa, rm, rm, y + rise * 0.38, rin, rin, y + rise, rc, MGLZ, 99, 99, false); }
        else lathe(w[0], w[1], [[ro, y - 0.25], [rm, y + rise * 0.38], [rin, y + rise]], n, rc, MGLZ);
        if (!last) { if (n === 4) wbox(w[0], w[1], ca, sa, rin, rin, y + rise * 0.5, y + rise + 1.3, 0, PALC.red, m4(ST.palace, 0, CL.flood, 0), rc, M0, 3, 1.3 + rise * 0.5, true); else lathe(w[0], w[1], [[rin, y + rise * 0.5], [rin, y + rise + 1.3]], n, PALC.red, m4(0, 0, CL.flood, 0)); y += rise + 1.3; } else y += rise;
      }
      lathe(w[0], w[1], [[0.05, y - 0.3], [0.5, y + 0.2], [0.42, y + 0.7], [0.05, y + 1.2]], 6, [216, 184, 104], M0);
      if (o.map !== false) boxes.push(w[0], w[1], ca, sa, r * 0.8, r * 0.8, y, y0, 0);
      return y + 1.2;
    }
    /* 牆（平面座標，只能是正東西或正南北向的一段）：紅牆、底下一圈石基；cap＝瓦頂的顏色（宮牆的黃瓦牆帽） */
    function pwall(x0, z0, x1, z1, h, t, o) {
      o = o || {}; var ax = Math.abs(x1 - x0) >= Math.abs(z1 - z0), a = ax ? [Math.min(x0, x1), z0 - t / 2, Math.max(x0, x1), z0 + t / 2] : [x0 - t / 2, Math.min(z0, z1), x0 + t / 2, Math.max(z0, z1)], y0 = o.y0 == null ? 0.15 : o.y0;
      if (a[2] - a[0] < 0.3 || a[3] - a[1] < 0.3) return;
      pbox(a[0], a[1], a[2], a[3], y0, y0 + h, { st: ST.redwall, c: o.c || PALC.red, cl: o.cl == null ? CL.flood : o.cl, fh: t >= 4 ? h / 2 : h, par: t >= 4 ? 1 : 0, bay: 3.2, cr: o.cr || [150, 150, 146], noMap: o.noMap });   // 厚的是城牆：牆頂兩側有女牆
      if (o.cap) pbox(a[0] - (ax ? 0 : 0.4), a[1] - (ax ? 0.4 : 0), a[2] + (ax ? 0 : 0.4), a[3] + (ax ? 0.4 : 0), y0 + h, y0 + h + 0.1, { c: o.cap, roof: 'gable', rc: o.cap, rise: 0.45 + t * 0.25, noMap: true });
    }
    function pceil(x0, z0, x1, z1, y, c) { var a = wp(x0, z0), b = wp(x1, z0), d = wp(x1, z1), e = wp(x0, z1); M.qo([a[0], y, a[1]], [b[0], y, b[1]], [d[0], y, d[1]], [e[0], y, e[1]], c, 0, 0, 1, 1, M0, 0, -1, 0); }
    /* 城門（平面座標）：城台分成門洞兩邊的兩塊（登記外框）加上門洞上方的一塊（不登記，人從底下走過去），台上一座城樓。
       ax＝門洞的方向（'z' 南北向、'x' 東西向）；pass＝門洞半寬；arches＝正面另外畫幾個裝飾的券門（離中心多遠）；hall＝城樓 { hw, hd, h, dbl, gab } */
    function pgate(cx, cz, hw, hd, hb, o) {
      o = o || {}; var ps = o.pass == null ? 3.6 : o.pass, az = o.ax !== 'x', red = o.c || PALC.red, ph = Math.min(hb - 1.8, 5.6), y0 = 0.15;
      function B(x0, z0, x1, z1, ya, yb, nm) { pbox(x0, z0, x1, z1, ya, yb, { st: ST.redwall, c: red, cl: CL.flood, fh: hb, bay: 3.2, cr: o.cr || [150, 150, 146], noMap: nm }); }
      if (az) { B(cx - hw, cz - hd, cx - ps, cz + hd, y0, y0 + hb); B(cx + ps, cz - hd, cx + hw, cz + hd, y0, y0 + hb); B(cx - ps, cz - hd, cx + ps, cz + hd, y0 + ph, y0 + hb, true); pceil(cx - ps, cz - hd, cx + ps, cz + hd, y0 + ph, PALC.dark); }
      else { B(cx - hw, cz - hd, cx + hw, cz - ps, y0, y0 + hb); B(cx - hw, cz + ps, cx + hw, cz + hd, y0, y0 + hb); B(cx - hw, cz - ps, cx + hw, cz + ps, y0 + ph, y0 + hb, true); pceil(cx - hw, cz - ps, cx + hw, cz + ps, y0 + ph, PALC.dark); }
      [-1, 1].forEach(function (s) {   // 券門：真的門洞補上圓拱，兩旁再畫幾個關著的券門
        (o.arches || []).forEach(function (d) { if (az) parch(cx + d, cz + s * hd, 2.3, y0, y0 + ph * 0.86, true, s, PALC.dark, M0, true); else parch(cx + s * hw, cz + d, 2.3, y0, y0 + ph * 0.86, false, s, PALC.dark, M0, true); });
        if (az) parch(cx, cz + s * hd, ps, y0, y0 + ph, true, s, red, m4(ST.redwall, 0, CL.flood, 0), false); else parch(cx + s * hw, cz, ps, y0, y0 + ph, false, s, red, m4(ST.redwall, 0, CL.flood, 0), false);
      });
      if (o.hall) {
        var H = o.hall; phall(cx - H.hw, cz - H.hd, cx + H.hw, cz + H.hd, y0 + hb, { h: H.h, dbl: H.dbl, gab: H.gab, rc: o.rc, c: H.c, st: H.st, noMap: true, bay: H.bay, fh: H.fh, face: H.face });
        [-1, -0.5, 0, 0.5, 1].forEach(function (k) { [-1, 1].forEach(function (s) { var lg = H.hw >= H.hd; pglow(cx + (lg ? k : s) * (H.hw + 1.6), cz + (lg ? s : k) * (H.hd + 1.6), y0 + hb + H.h + 0.3, [255, 214, 150], 2.6, 6); }); });   // 城樓簷口的輪廓燈
      }
    }
    /* 券門（平面座標）：在牆面上畫一個圓拱。axz＝牆面朝 ±z（拱沿 x 展開），sg＝朝外的方向。door＝整個填滿（關著的門洞）；否則只補拱頂兩側（真的門洞上緣） */
    function parch(px, pz, half, y0, yTop, axz, sg, c, m, door) {
      var n = 8, sp = yTop - half, i, d = wallDir(px, pz, axz ? 0 : sg, axz ? sg : 0), off = door ? 0.07 * sg : 0;
      function Q(u, y) { var w = axz ? wp(px + u, pz + off) : wp(px + off, pz + u); return [w[0], y, w[1]]; }
      if (door) M.qo(Q(-half, y0), Q(half, y0), Q(half, sp), Q(-half, sp), c, 0, 0, 1, 1, m, d[0], 0, d[1]);
      for (i = 0; i < n; i++) {
        var a0 = Math.PI * i / n, a1 = Math.PI * (i + 1) / n, u0 = half * Math.cos(a0), u1 = half * Math.cos(a1), v0 = sp + half * Math.sin(a0), v1 = sp + half * Math.sin(a1);
        if (door) M.qo(Q(0, sp), Q(u0, v0), Q(u1, v1), Q(u1, v1), c, 0, 0, 1, 1, m, d[0], 0, d[1]); else M.qo(Q(u0, v0), Q(u1, v1), Q(u1, yTop), Q(u0, yTop), c, 0, 0, 1, 1, m, d[0], 0, d[1]);
      }
    }
    /* 角樓：十字形平面、三重簷、十字脊（兩座歇山頂十字交叉，中間再升一層攢尖） */
    function ptower(px, pz, y0, rc) {
      phall(px - 6.5, pz - 3.4, px + 6.5, pz + 3.4, y0, { h: 3.2, gab: true, noMap: true, ov: 1.4, rc: rc });
      phall(px - 3.4, pz - 6.5, px + 3.4, pz + 6.5, y0, { h: 3.2, gab: true, noMap: true, ov: 1.4, rc: rc });
      phall(px - 3, pz - 3, px + 3, pz + 3, y0 + 4.4, { h: 2.6, noMap: true, ov: 1.7, rc: rc });
      [[-8, 0], [8, 0], [0, -8], [0, 8]].forEach(function (q) { pglow(px + q[0], pz + q[1], y0 + 3.4, [255, 214, 150], 2.6, 6); });
    }
    /* 沿折線的帶子（平面座標）：河、園路。yfn 有給就貼在坡面上 */
    function pstrip(pts, w, c, m, y, yfn) {
      var n = pts.length, L = [], Rr = [], i;
      for (i = 0; i < n; i++) {
        var a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.sqrt(dx * dx + dz * dz) || 1, nx = -dz / l * w / 2, nz = dx / l * w / 2;
        var p = wp(pts[i][0] + nx, pts[i][1] + nz), q = wp(pts[i][0] - nx, pts[i][1] - nz);
        L.push([p[0], (yfn ? yfn(pts[i][0] + nx, pts[i][1] + nz) : 0) + y, p[1]]); Rr.push([q[0], (yfn ? yfn(pts[i][0] - nx, pts[i][1] - nz) : 0) + y, q[1]]);
      }
      for (i = 0; i + 1 < n; i++) M.qo(L[i], Rr[i], Rr[i + 1], L[i + 1], c, 0, 0, 1, 1, m || M0, 0, 1, 0);
    }
    function densify(pts, step) { var o = [pts[0]], i, k; for (i = 0; i + 1 < pts.length; i++) { var a = pts[i], b = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (k = 1; k <= n; k++) o.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } return o; }
    /* 斜坡（踏跺簡化成一片斜面）：(x0…x1, z0) 高 ya → (x0…x1, z1) 高 yb，兩側補三角形 */
    function pramp(x0, z0, x1, z1, ya, yb, c, m) {
      var a = wp(x0, z0), b = wp(x1, z0), d = wp(x1, z1), e = wp(x0, z1), lo = Math.min(ya, yb);
      M.qo([a[0], ya, a[1]], [b[0], ya, b[1]], [d[0], yb, d[1]], [e[0], yb, e[1]], c, 0, 0, 1, 1, m || M0, 0, 1, 0);
      var o1 = wallDir((x0 + x1) / 2, (z0 + z1) / 2, -1, 0), o2 = wallDir((x0 + x1) / 2, (z0 + z1) / 2, 1, 0);
      M.qo([a[0], lo, a[1]], [e[0], lo, e[1]], [e[0], yb, e[1]], [a[0], ya, a[1]], shade(c, 0.94), 0, 0, 1, 1, M0, o1[0], 0, o1[1]); M.qo([b[0], lo, b[1]], [d[0], lo, d[1]], [d[0], yb, d[1]], [b[0], ya, b[1]], shade(c, 0.94), 0, 0, 1, 1, M0, o2[0], 0, o2[1]);
    }
    /* 山丘：fn(平面 x, z)→高度。在矩形範圍內切格子鋪成草坡，同一個 fn 登記到 ELEV，人站上去的高度和畫出來的坡面是同一個 */
    function phill(fn, x0, z0, x1, z1, step, c) {
      var nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step), i, j, idx = [], m = m4(ST.grass, 0, 0, 0), F = frameAt((x0 + x1) / 2, (z0 + z1) / 2);
      for (j = 0; j <= nz; j++) for (i = 0; i <= nx; i++) {
        var x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz, e = 1.5, gx = (fn(x + e, z) - fn(x - e, z)) / (2 * e), gz = (fn(x, z + e) - fn(x, z - e)) / (2 * e), l = Math.sqrt(gx * gx + 1 + gz * gz), w = wp(x, z);
        idx.push(M.v(w[0], 0.16 + fn(x, z), w[1], (-gx * F.ca + gz * F.sa) / l, 1 / l, (-gx * F.sa - gz * F.ca) / l, c, x / 7, z / 7, m));
      }
      for (j = 0; j < nz; j++) for (i = 0; i < nx; i++) { var a = idx[j * (nx + 1) + i], b = a + 1, d = idx[(j + 1) * (nx + 1) + i]; M.t(a, d, b); M.t(b, d, d + 1); }
      ELEV.push(function (px, pz) { return px > x0 && px < x1 && pz > z0 && pz < z1 ? fn(px, pz) : 0; });
    }
    /* 種在坡上的樹：直接蓋（不進行道樹的佇列），再整棵抬到坡面的高度 */
    function htree(px, pz, yb, h, r, kind) {
      var hh = hash3(px * 3, pz * 3, 11), c = kind === 'pine' ? [132, 154, 136] : KINDC[kind] || TREEC[hh % 3], bare = kind !== 'pine' && kind !== 'cedar' && (hh >>> 16) % 100 < SEA.bare * 100, w = wp(px, pz), v0 = M.n, i; if (kind === 'cedar') { kind = 'pine'; h *= 1.35; }
      treeMesh(w[0], w[1], h, r, shade(c, 0.95 + ((hh >>> 12) % 10) / 100), bare, kind);
      for (i = v0; i < M.n; i++) M.pos[i * 3 + 1] += yb;
    }
    /* 宮院：紅牆圍一圈（南面中間開門），北邊正殿、南邊門殿、寬的院子再加東西配殿，院裡一兩棵松。rc＝瓦的顏色；tall＝正殿做成重簷 */
    function pcomp(x0, z0, x1, z1, r, o) {
      o = o || {}; var w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, rc = o.rc || TILE.gold, mw = Math.min(w - 9, 30), md = Math.min(9.5, d * 0.24);
      if (w < 16 || d < 20) return;
      pwall(x0, z0, x1, z0, 3.6, 0.8, { cap: rc }); pwall(x0, z0, x0, z1, 3.6, 0.8, { cap: rc }); pwall(x1, z0, x1, z1, 3.6, 0.8, { cap: rc });
      pwall(x0, z1, cx - 4.4, z1, 3.6, 0.8, { cap: rc }); pwall(cx + 4.4, z1, x1, z1, 3.6, 0.8, { cap: rc });
      phall(cx - mw / 2, z0 + 2.6, cx + mw / 2, z0 + 2.6 + md, 0.15, { h: o.tall ? 6.2 : 4.3, gab: true, base: [1.1, 0.6], rc: rc, dbl: !!o.tall });
      phall(cx - 4, z1 - 4.4, cx + 4, z1 - 0.2, 0.15, { h: 3.1, gab: true, rc: rc, ov: 1.3 });
      if (w >= 30 && DET > 0) [-1, 1].forEach(function (s) { phall(cx + s * (w / 2 - 5.4) - 3.2, z0 + md + 7, cx + s * (w / 2 - 5.4) + 3.2, z1 - 8.5, 0.15, { h: 3.2, gab: true, rc: rc, ov: 1.3 }); });
      if (DET > 0.5) { ptree(cx - mw * 0.2, z0 + md + 8.5, 6.5, 2.1, 'pine'); if (r() < 0.6) ptree(cx + mw * 0.2, z0 + md + 8.5, 6, 2, 'pine'); }
    }

    // ---------- 地標 ----------
    var LM = {};
    function clockFace(px, pz, y, rr, ox, oz) { // 鐘面：淺色圓盤貼在牆外，指針由 3D 那邊每幀畫
      var w = wp(px, pz), a = wallDir(px, pz, ox, oz), nx = a[0], nz = a[1], tx = -nz, tz = nx, n = 18, MC = m4(0, 0, CL.flood, 0),   /* 鐘面跟牆一起被洗牆燈照亮（不自己發光，夜裡指針才看得見） */ ic = M.v(w[0], y, w[1], nx, 0, nz, [236, 231, 218], 0, 0, MC), prev = -1, first = -1;
      for (var i = 0; i < n; i++) { var an = i / n * TAU, id = M.v(w[0] + tx * Math.cos(an) * rr, y + Math.sin(an) * rr, w[1] + tz * Math.cos(an) * rr, nx, 0, nz, [236, 231, 218], 0, 0, MC); if (first < 0) first = id; if (prev >= 0) M.t(ic, id, prev); prev = id; }
      M.t(ic, first, prev);
      clocks.push({ x: w[0], y: y, z: w[1], nx: nx, nz: nz, r: rr });
    }
    LM.customs = function (P, r) {
      var a = inset(P, 3), c = HIST[0], cx = a.x1 - 13, cz = (a.z0 + a.z1) / 2, y0 = 0.15, H = 31, mo = { st: ST.hist, cl: CL.flood, c: c, seed: 41, par: 1 };
      bundBuilding(a, r, -1, { c: c, fl: 7 });
      pbox(cx - 9, cz - 9, cx + 9, cz + 9, y0 + H, y0 + 47, mo);
      pbox(cx - 9.6, cz - 9.6, cx + 9.6, cz + 9.6, y0 + 46, y0 + 47.2, { c: shade(c, 1.05), noMap: true });
      pbox(cx - 7.4, cz - 7.4, cx + 7.4, cz + 7.4, y0 + 47, y0 + 60, { st: ST.plain, cl: CL.flood, c: c });
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { clockFace(cx + d[0] * 7.65, cz + d[1] * 7.65, y0 + 53.5, 4.9, d[0], d[1]); });
      pbox(cx - 5.4, cz - 5.4, cx + 5.4, cz + 5.4, y0 + 60, y0 + 66, { st: ST.plain, cl: CL.flood, c: shade(c, 1.03) });
      pfrust(cx, cz, 5.8, 5.8, y0 + 66, 0.3, 0.3, y0 + 74, { c: shade(C.roof, 0.86), top: false, noMap: true });
      W(cx, cz, _w); beam(_w[0], y0 + 74, _w[1], _w[0], y0 + 84, _w[1], 0.35, [130, 134, 138]);
      for (var i = 0; i < 4; i++) pbox(a.x1 - 0.2, cz - 10 + i * 6.2, a.x1 + 1.4, cz - 8.4 + i * 6.2, y0, y0 + 15, { c: shade(c, 1.05), noMap: true });
      pglow(cx, cz, y0 + 54, [240, 206, 150], 22, 4);
      return { pos: [cx, cz], top: 84, clock: true };
    };
    LM.peace = function (P, r) {
      var a = inset(P, 3), c = HIST[1], cx = a.x1 - 11, cz = a.z1 - 13, y0 = 0.15;
      var H = bundBuilding(a, r, -1, { c: c, fl: 9 });
      pbox(cx - 8, cz - 8, cx + 8, cz + 8, y0 + H, y0 + H + 10, { st: ST.hist, cl: CL.flood, c: c, seed: 9 });
      pfrust(cx, cz, 8.4, 8.4, y0 + H + 10, 0.35, 0.35, y0 + H + 29, { c: [143, 165, 150], cl: CL.glow, st: ST.plain, top: false });
      pglow(cx, cz, y0 + H + 18, [150, 214, 180], 18, 5);
      return { pos: [cx, cz], top: H + 29 };
    };
    LM.hsbc = function (P, r) {
      var a = inset(P, 3), c = HIST[3], cx = (a.x0 + a.x1) / 2 + 6, cz = (a.z0 + a.z1) / 2, y0 = 0.15, H = bundBuilding(a, r, -1, { c: c, fl: 6 });
      plathe(cx, cz, [[10.5, y0 + H], [10.5, y0 + H + 5]], 18, { st: ST.hist, cl: CL.flood, c: c, map: 1 });
      plathe(cx, cz, domeProf(10.2, y0 + H + 5, 5, 0.92), 18, { c: shade(C.roof, 0.93), cl: CL.flood });
      plathe(cx, cz, [[1.6, y0 + H + 14.2], [1.6, y0 + H + 17], [0.05, y0 + H + 19]], 8, { c: shade(c, 1.04) });
      for (var i = 0; i < 6; i++) pbox(a.x1 - 0.1, cz - 13.5 + i * 5.2, a.x1 + 1.5, cz - 12 + i * 5.2, y0, y0 + 17, { c: shade(c, 1.05), noMap: true });
      pbox(a.x1 - 0.2, cz - 15, a.x1 + 1.9, cz + 15, y0 + 17, y0 + 19.2, { c: shade(c, 1.03), noMap: true });
      return { pos: [cx, cz], top: H + 19 };
    };
    LM.gallery = function (P, r) {
      var a = inset(P, 3), H = bundBuilding(a, r, 2, { c: HIST[2], fl: 5 }), t = inset(a, 7);
      pbox(t.x0, t.z0, t.x1, t.z1, 0.15 + H + 5.5, 0.15 + H + 14, { st: ST.curtain, cl: CL.office, c: C.glass, seed: 77 });
      return { pos: [(a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2], top: H + 14 };
    };
    LM.dept = function (P, r) {
      var a = inset(P, 3), c = shade(C.historic4, 1.02), y0 = 0.15, H = 8 * 4.1, cx = a.x1 - 11, cz = a.z0 + 11, mo = { st: ST.hist, cl: CL.flood, c: c, seed: 120 };
      pbox(a.x0, a.z0, a.x1, a.z1, y0, y0 + H, { st: ST.shop, cl: CL.shop, c: c, par: 1, seed: 120, fh: 4.1, bay: 4.2 });
      pbox(a.x0 - 0.5, a.z0 - 0.5, a.x1 + 0.5, a.z1 + 0.5, y0 + H - 1.2, y0 + H - 0.4, { c: shade(c, 1.04), noMap: true });
      pbox(cx - 8, cz - 8, cx + 8, cz + 8, y0 + H, y0 + H + 12, mo); pbox(cx - 6, cz - 6, cx + 6, cz + 6, y0 + H + 12, y0 + H + 21, mo); pbox(cx - 4, cz - 4, cx + 4, cz + 4, y0 + H + 21, y0 + H + 27, mo);
      W(cx, cz, _w); beam(_w[0], y0 + H + 27, _w[1], _w[0], y0 + H + 40, _w[1], 0.6, [150, 150, 146]);
      for (var i = 0; i < 5; i++) psign(a.x0 + 12 + i * 22, a.z0 - 0.9, 6 + (i % 2) * 5, 6, 3, 0.4, ACC[i % ACC.length], true);
      pglow(cx, cz, y0 + H + 30, [240, 200, 140], 20, 4);
      return { pos: [(a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2], top: H + 40 };
    };
    LM.wukang = function (P, r) {
      var a = inset(P, 5), c = C.brick, y0 = 0.15, H = 8 * 3.6, tip = [a.x1 - 6, a.z0 + 16], pp = [[a.x0 + 4, a.z1], [a.x1, a.z1], [a.x1, a.z0 + 30]], i;
      for (i = 0; i <= 5; i++) { var an = -0.1 - i / 5 * 2.2; pp.push([tip[0] + Math.cos(an) * 7, tip[1] + Math.sin(an) * 7]); }
      pp.push([a.x0 + 4, a.z1 - 36]);
      var pts = pp.map(function (p) { return wp(p[0], p[1]); });
      prism(pts, y0, y0 + H, c, m4(ST.shop, 60, CL.res, 0), shade(C.roofFlat, 0.98), M0, 3.3, 3.6);
      var big = pp.map(function (p) { var gx = a.x1 - 30, gz = a.z1 - 24, dx = p[0] - gx, dz = p[1] - gz, l = Math.hypot(dx, dz) || 1; return wp(p[0] + dx / l * 0.7, p[1] + dz / l * 0.7); });
      prism(big, y0 + H - 4.6, y0 + H - 3.8, shade(c, 1.07), M0, shade(c, 1.07), M0, 99, 99);
      prism(big, y0 + 6.6, y0 + 7.2, shade(c, 1.07), M0, shade(c, 1.07), M0, 99, 99);
      polyBoxes(pp, H);
      for (i = 0; i < 9; i++) ptree(a.x0 + 2 + r() * 40, a.z0 + 2 + r() * 20, 9 + r() * 3, 3.6);
      return { pos: [a.x1 - 30, a.z1 - 22], top: H, view: [a.x1 + 14, a.z0 + 2] };
    };
    LM.broadway = function (P, r) {
      var a = inset(P, 6), c = [181, 167, 154], cx = (a.x0 + a.x1) / 2, cz = a.z1 - 20, y0 = 0.15, mo = function (s) { return { st: ST.res, cl: CL.res, c: c, seed: s, par: 1 }; };
      pbox(cx - 36, cz - 11, cx + 36, cz + 11, y0, y0 + 30, mo(1)); pbox(cx - 25, cz - 11, cx + 25, cz + 11, y0 + 30, y0 + 44, mo(2)); pbox(cx - 15, cz - 10, cx + 15, cz + 10, y0 + 44, y0 + 56, mo(3)); pbox(cx - 7, cz - 7, cx + 7, cz + 7, y0 + 56, y0 + 61, mo(4));
      return { pos: [cx, cz], top: 61 };
    };
    LM.postoffice = function (P, r) {
      var a = inset(P, 5), b = { x0: a.x0 + 30, x1: a.x1, z0: a.z1 - 50, z1: a.z1 }, c = HIST[2], cx = b.x1 - 8, cz = b.z1 - 8, y0 = 0.15, H = bundBuilding(b, r, -1, { c: c, fl: 5 });
      pbox(cx - 5.5, cz - 5.5, cx + 5.5, cz + 5.5, y0 + H, y0 + H + 13, { st: ST.plain, cl: CL.flood, c: c });
      [[1, 0], [0, 1]].forEach(function (d) { clockFace(cx + d[0] * 5.7, cz + d[1] * 5.7, y0 + H + 8.5, 3.2, d[0], d[1]); });
      plathe(cx, cz, domeProf(5.6, y0 + H + 13, 4, 1.25), 12, { c: shade(C.roof, 0.9) });
      G.mid({ x0: a.x0, x1: a.x0 + 26, z0: a.z0, z1: a.z1 }, def.districts.hongkou, r, [], {}); G.mid({ x0: a.x0 + 30, x1: a.x1, z0: a.z0, z1: a.z1 - 56 }, def.districts.hongkou, r, [], {});
      return { pos: [cx, cz], top: H + 20 };
    };
    LM.aquarium = function (P, r) {
      var a = inset(P, 8), cx = (a.x0 + a.x1) / 2, cz = (a.z0 + a.z1) / 2;
      pbox(a.x0, a.z0, a.x1, a.z1, 0.15, 13, { c: [222, 224, 224], par: 1 });
      pfrust(cx, cz, 22, 22, 13, 0.4, 0.4, 34, { st: ST.curtain, cl: CL.glow, c: [92, 130, 156], top: false, seed: 5 });
      pglow(cx, cz, 22, [140, 200, 220], 20, 5);
      return { pos: [cx, cz], top: 34 };
    };
    LM.mall = function (P, r) {
      var a = inset(P, 5), cx = a.x0 + 26, cz = a.z0 + 26;
      pbox(a.x0 + 14, a.z0, a.x1, a.z1, 0.15, 29, { st: ST.shop, cl: CL.shop, c: C.wall4, par: 1, fh: 4.8, bay: 4.4, seed: 33 }); pbox(a.x0, a.z0 + 14, a.x0 + 14, a.z1, 0.15, 29, { st: ST.shop, cl: CL.shop, c: C.wall4, par: 1, fh: 4.8, bay: 4.4, seed: 34 });
      plathe(cx, cz, [[25, 0.15], [25, 33], [0.05, 33]], 20, { st: ST.curtain, cl: CL.shop, c: C.glass, seed: 12, map: 1 });
      roofStuff(a.x0 + 30, a.z0 + 30, a.x1 - 4, a.z1 - 4, 29, r);
      for (var i = 0; i < 4; i++) psign(a.x1 + 0.8, a.z0 + 16 + i * 22, 9, 9, 5, 0.5, ACC[(i + 2) % ACC.length], false);
      return { pos: [(a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2], top: 33 };
    };
    LM.twin = function (P, r) {
      var a = inset(P, 6), H = 250 * hs, o = { st: ST.curtain, cl: CL.office, c: shade(C.glass2, 1.02), par: 1 };
      pbox(a.x0, a.z0, a.x1, a.z1, 0.15, 22, { st: ST.shop, cl: CL.shop, c: C.wall4, par: 1, fh: 4.4 });
      [[a.x0 + 22, a.z0 + 24, 1], [a.x1 - 22, a.z1 - 24, 0.92]].forEach(function (t, i) { o.seed = 50 + i; pbox(t[0] - 16, t[1] - 16, t[0] + 16, t[1] + 16, 22, 22 + H * t[2] * 0.9, o); pfrust(t[0], t[1], 16, 16, 22 + H * t[2] * 0.9, 9, 9, 22 + H * t[2], { st: ST.curtain, cl: CL.office, c: o.c, seed: o.seed }); });
      return { pos: [(a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2], top: 22 + H };
    };
    LM.jinmao = function (P, r) {
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, H = 421 * hs, c = C.steel, tiers = [[0, 0.2, 24], [0.2, 0.36, 22], [0.36, 0.5, 20], [0.5, 0.62, 18], [0.62, 0.72, 16], [0.72, 0.8, 14], [0.8, 0.86, 12], [0.86, 0.91, 10]];
      pbox(cx - 34, cz - 30, cx + 34, cz + 30, 0.15, 20, { st: ST.shop, cl: CL.shop, c: C.wall4, par: 1, fh: 4.6 });
      tiers.forEach(function (t, i) { var y0 = Math.max(20, t[0] * H), y1 = t[1] * H, h = t[2]; pbox(cx - h, cz - h, cx + h, cz + h, y0, y1, { st: ST.office, cl: CL.office, c: c, seed: 90 + i, bay: 2.6 }); pbox(cx - h - 0.9, cz - h - 0.9, cx + h + 0.9, cz + h + 0.9, y1 - 1.5, y1, { c: shade(c, 0.9), noMap: true }); });
      pfrust(cx, cz, 10, 10, 0.91 * H, 3, 3, 0.96 * H, { st: ST.office, cl: CL.glow, c: c, top: true }); plathe(cx, cz, [[1.6, 0.96 * H], [0.25, H]], 6, { c: shade(c, 0.9) });
      pglow(cx, cz, 0.94 * H, [240, 214, 160], 26, 5);
      return { pos: [cx, cz], top: H };
    };
    LM.swfc = function (P, r) {
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, H = 492 * hs, c = shade(C.glass2, 0.98), rot = 0.6, o = { st: ST.curtain, cl: CL.office, c: c, seed: 21 };
      pbox(cx - 38, cz - 34, cx + 38, cz + 34, 0.15, 18, { st: ST.shop, cl: CL.shop, c: C.wall4, par: 1, fh: 4.6 });
      pfrust(cx, cz, 27, 27, 18, 27, 8.5, 0.8 * H, o, rot);
      var ca = Math.cos(rot), sa = Math.sin(rot); [-1, 1].forEach(function (s) { pfrust(cx + ca * 22 * s, cz + sa * 22 * s, 5, 8.5, 0.8 * H, 5, 6.6, 0.935 * H, o, rot); });
      pfrust(cx, cz, 27, 6.6, 0.935 * H, 27, 5.4, H, o, rot);
      pglow(cx, cz, 0.97 * H, [190, 220, 240], 24, 5);
      return { pos: [cx, cz], top: H };
    };
    LM.shtower = function (P, r) {
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, H = 632 * hs, w = wp(cx, cz), N = 12, c = shade(C.glass, 1.03), m = m4(ST.curtain, 66, CL.office, 0), y0 = 16;
      pbox(cx - 44, cz - 40, cx + 44, cz + 40, 0.15, y0, { st: ST.shop, cl: CL.shop, c: C.wall4, par: 1, fh: 4.6 });
      function ring(k) { var f = k / N, R = 40 - 17 * f, tw = f * 2.1, y = y0 + (H - y0) * f, p = []; for (var i = 0; i < 6; i++) { var a = tw + i / 6 * TAU, rr = i % 2 ? R * 0.74 : R; p.push([w[0] + Math.cos(a) * rr, y, w[1] + Math.sin(a) * rr]); } return p; }
      for (var k = 0; k < N; k++) { var A = ring(k), B2 = ring(k + 1); for (var i = 0; i < 6; i++) { var j = (i + 1) % 6; M.qo(A[i], A[j], B2[j], B2[i], c, 0, 0, 9, 10, m, (A[i][0] + A[j][0]) / 2 - w[0], 0.2, (A[i][2] + A[j][2]) / 2 - w[1]); } }
      var T = ring(N), ic = M.v(w[0], H + 6, w[1], 0, 1, 0, c, 0, 0, M0); for (var q = 0; q < 6; q++) { var a1 = T[q], a2 = T[(q + 1) % 6], i1 = M.v(a1[0], a1[1], a1[2], 0, 1, 0, c, 0, 0, M0), i2 = M.v(a2[0], a2[1], a2[2], 0, 1, 0, c, 0, 0, M0); M.t(ic, i2, i1); }
      boxes.push(w[0], w[1], 1, 0, 26, 26, H, 0, 0); pglow(cx, cz, H - 6, [200, 226, 240], 30, 5);
      return { pos: [cx, cz], top: H + 6 };
    };
    LM.pearl = function (px, pz) {
      var c = [200, 160, 184], g = [217, 217, 214], w = wp(px, pz), i, o = { c: c, cl: CL.glow, st: ST.plain };
      plathe(px, pz, [[36, 0.15], [34, 7], [0.05, 7]], 22, { c: g, map: 1 });
      for (i = 0; i < 3; i++) { var a = i / 3 * TAU + 0.5; beam(w[0] + Math.cos(a) * 30, 7, w[1] + Math.sin(a) * 30, w[0] + Math.cos(a) * 8, 60, w[1] + Math.sin(a) * 8, 5, g); beam(w[0] + Math.cos(a) * 7, 60, w[1] + Math.sin(a) * 7, w[0] + Math.cos(a) * 7, 178, w[1] + Math.sin(a) * 7, 4.6, g); }
      plathe(px, pz, sphereProf(24, 74, 8), 16, o); plathe(px, pz, sphereProf(20, 190, 8), 16, o); plathe(px, pz, [[3.2, 208], [3.2, 244]], 8, { c: g }); plathe(px, pz, sphereProf(7.5, 250, 6), 12, o);
      [108, 126, 144].forEach(function (y) { plathe(px, pz, sphereProf(5, y, 4), 8, o); });
      plathe(px, pz, [[1.7, 257], [0.9, 300], [0.25, 337]], 6, { c: [190, 180, 186] });
      boxes.push(w[0], w[1], 1, 0, 14, 14, 200, 0, 0);
      pglow(px, pz, 74, [240, 138, 200], 44, 5); pglow(px, pz, 190, [240, 138, 200], 38, 5); pglow(px, pz, 250, [236, 150, 214], 16, 5);   // 入夜是東方明珠招牌的粉紫色
      return { pos: [px, pz], top: 337 };
    };
    LM.museum = function (px, pz) {
      pbox(px - 36, pz - 36, px + 36, pz + 36, 0.15, 12, { c: [214, 206, 192], st: ST.hist, cl: CL.flood, par: 1, seed: 9, fh: 5.6, bay: 4.8 });
      /* 朝廣場（北面）的門廊：四根柱子撐一片簷、三級台階、深色的大門 */
      pbox(px - 11.5, pz - 38.9, px + 11.5, pz - 36, 9.3, 10.3, { c: [222, 215, 202], cr: [206, 200, 190], noMap: true });
      [-9.6, -3.4, 3.4, 9.6].forEach(function (ox) { pbox(px + ox - 0.5, pz - 38.5, px + ox + 0.5, pz - 37.5, 0.6, 9.3, { c: [226, 220, 208], noMap: true }); });
      pbox(px - 12, pz - 39.7, px + 12, pz - 36, 0.15, 0.3, { c: [206, 200, 190], noMap: true }); pbox(px - 11.7, pz - 39.3, px + 11.7, pz - 36, 0.3, 0.45, { c: [210, 204, 194], noMap: true }); pbox(px - 11.4, pz - 38.9, px + 11.4, pz - 36, 0.45, 0.6, { c: [214, 208, 198], noMap: true });
      pbox(px - 2.4, pz - 36.18, px + 2.4, pz - 36, 0.6, 6.4, { c: [70, 66, 64], noMap: true });
      plathe(px, pz, [[29, 12], [29, 22], [0.05, 22]], 26, { c: [222, 215, 202], cl: CL.flood, map: 1 });
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { pbox(px + d[0] * 30 - 2.4, pz + d[1] * 30 - 2.4, px + d[0] * 30 + 2.4, pz + d[1] * 30 + 2.4, 12, 25.5, { c: [214, 206, 192], noMap: true }); });
      return { top: 25 };
    };
    LM.theatre = function (px, pz) {
      pbox(px - 30, pz - 21, px + 30, pz + 21, 0.15, 24, { st: ST.curtain, cl: CL.shop, c: [200, 210, 216], seed: 8 });
      pfrust(px, pz, 30, 21, 24, 43, 30, 30, { c: [236, 236, 232], cr: [226, 226, 222], top: true, noMap: true });
      return { top: 30 };
    };
    LM.modelhall = function (px, pz) {
      pbox(px - 23, pz - 19, px + 23, pz + 19, 0.15, 21, { st: ST.office, cl: CL.shop, c: C.wall4, par: 1, seed: 16 });
      pbox(px - 27, pz - 23, px + 27, pz + 23, 24.2, 25, { c: [232, 232, 228], noMap: true });
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (d) { pbox(px + d[0] * 25 - 0.6, pz + d[1] * 21 - 0.6, px + d[0] * 25 + 0.6, pz + d[1] * 21 + 0.6, 0.15, 24.2, { c: [226, 226, 222], noMap: true }); pfrust(px + d[0] * 12, pz + d[1] * 10, 9, 8, 25, 0.3, 0.3, 30, { c: [236, 236, 232], top: false, noMap: true }); });
      return { top: 30 };
    };
    // ---------- 北京東邊的三座高樓 ----------
    /* 斜塔（平面座標）：底面矩形 b＝[x0,z0,x1,z1]@y0 → 頂面矩形 t@y1，四面玻璃帷幕 */
    function pskew(b, y0, t, y1, c, seed) {
      var B = [wp(b[0], b[1]), wp(b[2], b[1]), wp(b[2], b[3]), wp(b[0], b[3])], T2 = [wp(t[0], t[1]), wp(t[2], t[1]), wp(t[2], t[3]), wp(t[0], t[3])], m = m4(ST.curtain, seed, CL.office, 0), i, mx = (B[0][0] + B[2][0]) / 2, mz = (B[0][1] + B[2][1]) / 2;
      for (i = 0; i < 4; i++) { var j = (i + 1) % 4, len = Math.hypot(B[j][0] - B[i][0], B[j][1] - B[i][1]), nu = Math.max(1, Math.round(len / BAY[3])), nf = Math.max(1, Math.round((y1 - y0) / FH[3]));
        M.qo([B[i][0], y0, B[i][1]], [B[j][0], y0, B[j][1]], [T2[j][0], y1, T2[j][1]], [T2[i][0], y1, T2[i][1]], c, 0, 0, nu, nf, m, (B[i][0] + B[j][0]) / 2 - mx, 0, (B[i][1] + B[j][1]) / 2 - mz); }
      M.qo([T2[0][0], y1, T2[0][1]], [T2[3][0], y1, T2[3][1]], [T2[2][0], y1, T2[2][1]], [T2[1][0], y1, T2[1][1]], shade(c, 0.9), 0, 0, 1, 1, M0, 0, 1, 0);
    }
    /* 中國尊：方形平面、腰身收進去、頂上再放開（寬度照一條拋物線變化） */
    LM.zun = function (P, r) {
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, H = 528 * hs, n = 12, i, G = [176, 190, 202];
      function wAt(t) { return 27.4 * t * t - 29.9 * t + 27; }
      for (i = 0; i < n; i++) pfrust(cx, cz, wAt(i / n), wAt(i / n), 0.15 + H * i / n, wAt((i + 1) / n), wAt((i + 1) / n), 0.15 + H * (i + 1) / n, { st: ST.curtain, cl: CL.office, c: G, seed: 11, top: i === n - 1, noMap: true });
      pbox(cx - 20, cz - 20, cx + 20, cz + 20, 0.15 + H, 0.15 + H + 5, { st: ST.curtain, cl: CL.office, c: shade(G, 1.05), noMap: true, seed: 12 });
      mapBox(cx - 27, cz - 27, cx + 27, cz + 27, H);
      for (i = 0; i < 10; i++) { var a = i / 10 * TAU; ptree(cx + Math.cos(a) * 44, cz + Math.sin(a) * 40, 7, 2.5); }
      return { pos: [cx, cz], top: H + 5 };
    };
    /* 央視總部大樓：西南、東北兩座往內斜的塔，頂上由一個 L 形的懸挑接起來，底下再由另一個 L 形的裙樓接起來，成一個環 */
    LM.cctv = function (P, r) {
      var H = 234 * hs, G = [150, 158, 166], y1 = 0.15 + H, yo = 0.15 + H * 0.76, yp = 0.15 + H * 0.2;
      pskew([1444, -112, 1470, -86], 0.15, [1444, -128, 1470, -102], y1, G, 21); pskew([1490, -170, 1516, -144], 0.15, [1474, -170, 1500, -144], y1, G, 22);
      pbox(1444, -170, 1470, -122, yo, y1 + 0.3, { st: ST.curtain, cl: CL.office, c: G, seed: 23, noMap: true }); pbox(1470, -170, 1500, -144, yo, y1 + 0.3, { st: ST.curtain, cl: CL.office, c: G, seed: 24, noMap: true });
      pceil(1444, -170, 1470, -122, yo, shade(G, 0.7)); pceil(1470, -170, 1500, -144, yo, shade(G, 0.7));
      pbox(1470, -112, 1516, -86, 0.15, yp, { st: ST.curtain, cl: CL.office, c: G, seed: 25 }); pbox(1490, -144, 1516, -112, 0.15, yp, { st: ST.curtain, cl: CL.office, c: G, seed: 26 });
      mapBox(1444, -128, 1470, -86, H); mapBox(1474, -170, 1516, -144, H);
      return { pos: [1479, -128], top: H };
    };
    /* 國貿：最高的三期（方塔，往上略收）、一期二期兩棟茶色玻璃的板樓、底下的商場裙樓 */
    LM.guomao = function (P, r) {
      var H = 330 * hs, G = [172, 186, 198], BR = [166, 150, 130], i, n = 5;
      for (i = 0; i < n; i++) pfrust(1345, 240, 17 - i * 0.6, 17 - i * 0.6, 0.15 + H * i / n, 17 - (i + 1) * 0.6, 17 - (i + 1) * 0.6, 0.15 + H * (i + 1) / n, { st: ST.curtain, cl: CL.office, c: G, seed: 31, top: i === n - 1, noMap: true });
      pfrust(1345, 240, 12, 12, 0.15 + H, 9, 9, 0.15 + H + 9, { st: ST.curtain, cl: CL.office, c: shade(G, 1.06), seed: 32, noMap: true });
      mapBox(1328, 223, 1362, 257, H);
      pbox(1262, 204, 1300, 226, 0.15, 155 * hs, { st: ST.curtain, cl: CL.office, c: BR, seed: 33, par: 1 }); pbox(1262, 252, 1300, 274, 0.15, 150 * hs, { st: ST.curtain, cl: CL.office, c: BR, seed: 34, par: 1 });
      pbox(1304, 204, 1324, 276, 0.15, 14, { st: ST.shop, cl: CL.shop, c: [214, 212, 206], seed: 35, par: 1 });
      return { pos: [1345, 240], top: H + 9 };
    };
    function bridge(l) {
      var ax = l.a[0], z0 = Math.min(l.a[1], l.b[1]) + 6, z1 = Math.max(l.a[1], l.b[1]) - 6, hw = 9.5, c = [154, 163, 168];
      pbox(ax - hw, z0, ax + hw, z1, 0.02, 0.5, { c: C.road, noMap: true });
      if (l.lm === 'waibaidu') {
        var zm = (z0 + z1) / 2;
        [[z0 + 2, zm], [zm, z1 - 2]].forEach(function (sp) { [-hw + 0.6, hw - 0.6].forEach(function (ox) {
          var hgt = [0.5, 5.6, 7.6, 7.6, 5.6, 0.5], n = hgt.length - 1;
          for (var i = 0; i < n; i++) { var za = sp[0] + (sp[1] - sp[0]) * i / n, zb = sp[0] + (sp[1] - sp[0]) * (i + 1) / n; pbeam(ax + ox, hgt[i], za, ax + ox, hgt[i + 1], zb, 0.6, c); if (i > 0) pbeam(ax + ox, 0.5, za, ax + ox, hgt[i], za, 0.4, c); if (i > 0 && i < n - 1) pbeam(ax + ox, 0.5, za, ax + ox, hgt[i + 1], zb, 0.3, c); }
        }); [1, 2, 3, 4].forEach(function (i) { var za = sp[0] + (sp[1] - sp[0]) * i / 5; pbeam(ax - hw + 0.6, [0, 5.6, 7.6, 7.6, 5.6][i], za, ax + hw - 0.6, [0, 5.6, 7.6, 7.6, 5.6][i], za, 0.35, c); }); });
      } else { pbox(ax - hw, z0, ax - hw + 0.5, z1, 0.5, 1.5, { c: C.bank, noMap: true }); pbox(ax + hw - 0.5, z0, ax + hw, z1, 0.5, 1.5, { c: C.bank, noMap: true }); }
    }
    /* 橋上的東西（資料裡給 lit／lm:'cable' 才有）：兩側一排燈；斜張橋再加兩座 H 形橋塔和拉索 */
    function bridgeExtras(l) {
      var ax = l.a[0], z0 = Math.min(l.a[1], l.b[1]) + 6, z1 = Math.max(l.a[1], l.b[1]) - 6, hw = 9.5, zz, c = [226, 228, 230];
      if (l.lit) for (zz = z0 + 6; zz < z1; zz += 13) { pglow(ax - hw, zz, 2.4, [255, 220, 160], 3, 6); pglow(ax + hw, zz + 6, 2.4, [255, 220, 160], 3, 6); }
      if (l.lm === 'cable') [z0 + (z1 - z0) * 0.3, z0 + (z1 - z0) * 0.7].forEach(function (tz) {
        [-1, 1].forEach(function (s) { pbox(ax + s * (hw + 0.2) - 0.9, tz - 1.1, ax + s * (hw + 0.2) + 0.9, tz + 1.1, 0.5, 34, { c: c, noMap: true }); for (var k = 1; k <= (DET > 0 ? 5 : 2); k++) [-1, 1].forEach(function (d) { pbeam(ax + s * hw, 33 - k * 3.4, tz, ax + s * hw, 1.4, tz + d * k * (z1 - z0) * 0.058, 0.22, c); }); });
        pbox(ax - hw, tz - 0.8, ax + hw, tz + 0.8, 27, 28.6, { c: c, noMap: true });
      });
    }
    function pier(px, pz, dir, id) { // dir：+1 往東伸進江裡、-1 往西
      var x0 = dir > 0 ? px + 3 : px - 27, x1 = x0 + 24;
      pbox(x0, pz - 15, x1, pz + 15, -1.2, 0.2, { c: [176, 180, 182], noMap: true }); pbox(dir > 0 ? px - 1 : px - 3, pz - 2, dir > 0 ? px + 3 : px + 1, pz + 2, 0, 0.35, { c: [160, 164, 166], noMap: true });
      pbox(x0 + 3, pz - 12, x1 - 3, pz - 5, 0.2, 3.6, { c: [226, 226, 222], st: ST.shop, cl: CL.shop, noMap: true }); pbox(x0 + 2, pz - 13, x1 - 2, pz - 4, 3.6, 3.9, { c: [150, 164, 172], noMap: true });
      pglow((x0 + x1) / 2, pz - 8, 3, [236, 214, 170], 9, 6);
      piers[id] = { berth: wp(dir > 0 ? x1 + 9 : x0 - 9, pz), land: wp(px, pz) };
    }

    // ---------- 分區產生器 ----------
    var ZG = {};
    function scatterTrees(a, n, r, avoid, hmin, hmax) { for (var i = 0, k = 0; i < n && k < n * 4; k++) { var x = a.x0 + 2 + r() * (a.x1 - a.x0 - 4), z = a.z0 + 2 + r() * (a.z1 - a.z0 - 4); if (avoid && avoid(x, z)) continue; ptree(x, z, hmin + r() * (hmax - hmin), 2.4 + r() * 2.2, r() < 0.12 ? 'pine' : null); i++; } }
    ZG.park = function (z, P, r) {
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, shade(C.green, 1.0), m4(ST.grass, 0, 0, 0), shade(C.walk, 0.95));
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, w = P.x1 - P.x0, d = P.z1 - P.z0, ponds = [];
      pquad(cx - 2, P.z0, cx + 2, P.z1, 0.17, C.path); pquad(P.x0, cz - 2, P.x1, cz + 2, 0.17, C.path);
      var I = inset(P, Math.min(w, d) * 0.16); [[I.x0, I.z0, I.x1, I.z0 + 2.4], [I.x0, I.z1 - 2.4, I.x1, I.z1], [I.x0, I.z0, I.x0 + 2.4, I.z1], [I.x1 - 2.4, I.z0, I.x1, I.z1]].forEach(function (q) { pquad(q[0], q[1], q[2], q[3], 0.172, C.path); });
      for (var i = 0; i < (z.pond || 0); i++) { var px = cx + (i ? -1 : 1) * w * (0.2 + r() * 0.06), pz = cz + (i ? 1 : -1) * d * (0.18 + r() * 0.08), rx = w * (0.13 + r() * 0.05), rz = d * (0.11 + r() * 0.05); pdisc(px, pz, rx + 1.2, rz + 1.2, 0.18, C.path, null, 16, 0.4); pdisc(px, pz, rx, rz, 0.205, C.water, m4(ST.pond, 0, 0, 0), 16, 0.4); ponds.push([px, pz, rx + 3, rz + 3]); }
      var onPath = function (x, zz) { if (Math.abs(x - cx) < 4 || Math.abs(zz - cz) < 4) return true; if ((Math.abs(x - I.x0) < 4 || Math.abs(x - I.x1) < 4 || Math.abs(zz - I.z0) < 4 || Math.abs(zz - I.z1) < 4) && x > I.x0 - 3 && x < I.x1 + 3 && zz > I.z0 - 3 && zz < I.z1 + 3) return true; for (var k = 0; k < ponds.length; k++) { var p = ponds[k], dx = (x - p[0]) / p[2], dz = (zz - p[1]) / p[3]; if (dx * dx + dz * dz < 1.25) return true; } return false; };
      scatterTrees(P, w * d / 125 * (z.dense || 1), r, onPath, 6, 12);
      pbox(cx - 3.4, cz - 3.4, cx + 3.4, cz + 3.4, 0.15, 0.5, { c: C.plaza, noMap: true }); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) { pbox(cx + q[0] * 2.8 - 0.2, cz + q[1] * 2.8 - 0.2, cx + q[0] * 2.8 + 0.2, cz + q[1] * 2.8 + 0.2, 0.5, 3.4, { c: [196, 188, 176], noMap: true }); });
      W(cx, cz, _w); var pw = [_w[0], _w[1]], pF = frameAt(cx, cz), pv0 = M.n; hip(pw[0], pw[1], pF.ca, pF.sa, 3.6, 3.6, 3.4, 2.2, 0.8, shade(C.roof, 0.94)); shearFrom(pv0, pw[0], pw[1], [pF.ca, pF.sa], pF.k);
      for (var b = 0; b < 8; b++) { var t = b / 8; bench(I.x0 + 6 + t * (w * 0.6), I.z0 - 1.6, true); }
      [[I.x0, I.z0], [I.x1, I.z0], [I.x1, I.z1], [I.x0, I.z1], [cx, I.z0], [cx, I.z1], [I.x0, cz], [I.x1, cz]].forEach(function (q) { plamp(q[0] + 1.6, q[1] + 1.6, 4.2, 1); });
      return { pos: [cx + 6, cz + 6], spots: [[cx + 6, cz + 6], [I.x0 + 8, I.z0 + 1], [I.x1 - 8, I.z1 - 1], [cx - 10, I.z1 - 1]], gates: [[cx, P.z0], [cx, P.z1], [P.x0, cz], [P.x1, cz]] };
    };
    ZG.square = function (z, P, r) {
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, C.plaza, m4(ST.pave, 0, 0, 0));
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2;
      plathe(cx, cz - 6, [[15, 0.15], [15, 0.9], [14, 0.9], [14, 0.55], [0.05, 0.55]], 22, { c: [206, 204, 198] }); pdisc(cx, cz - 6, 13.8, 13.8, 0.6, C.water, m4(ST.pond, 0, 0, 0), 20);
      plathe(cx, cz - 6, [[1.4, 0.55], [1, 2.4], [2.6, 2.6], [0.05, 2.9]], 10, { c: [214, 212, 206] });
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) { var gx = cx + q[0] * 52, gz = cz + q[1] * 34; pquad(gx - 26, gz - 15, gx + 26, gz + 15, 0.17, C.green, m4(ST.grass, 0, 0, 0)); });
      poiById.museum.info = LM.museum(-840, 6); poiById.modelhall.info = LM.modelhall(-760, -110); LM.theatre(-924, -104);
      poiById.museum.doorP = [-840, 6 - 40.6]; poiById.modelhall.doorP = [-760, -88.5];   // 兩個館的門都朝廣場（從中心點走過去，不是從外面的街穿牆進去）
      pbox(-878, -138, -802, -118, 0.15, 36, { st: ST.office, cl: CL.office, c: C.wall4, par: 1, seed: 3 }); pbox(-856, -140, -824, -116, 36, 46, { st: ST.office, cl: CL.office, c: C.wall4, par: 1, seed: 4 });
      for (var i = 0; i < 26; i++) { var t = i / 25; ptree(P.x0 + 5, P.z0 + 6 + t * (P.z1 - P.z0 - 12), 8, 3); ptree(P.x1 - 5, P.z0 + 6 + t * (P.z1 - P.z0 - 12), 8, 3); }
      for (i = 0; i < 12; i++) if (Math.abs(cx - 60 + i * 11 + 840) > 13.5) plamp(cx - 60 + i * 11, cz + 16.2, 4.2, 1);   // 博物館北牆前的一排燈（博物館從 cz＋18 開始；門廊那一段不立）
      /* pos 是噴水池（標籤用）；人走的中心點 hub 在噴水池南邊的廣場上。南邊整面是博物館，所以只有東、西兩個門口（人民大道） */
      return { pos: [cx, cz - 6], hub: [cx, cz + 11.6], spots: [[cx, cz + 11.6], [cx - 20, cz + 6], [cx + 22, cz - 2]], gates: [[P.x1, cz], [P.x0, cz]] };
    };
    function railing(x0, z0, x1, z1, y) { // 沿一條線的欄杆（平面座標）
      var len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 10)), i, c = [164, 168, 170];
      for (i = 0; i <= n; i++) { var t = i / n; W(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, _w); pole(_w[0], _w[1], y, y + 1.25, 0.2, [150, 154, 156]); }
      var seg = Math.max(1, Math.round(len / 40)); for (i = 0; i < seg; i++) { pbeam(x0 + (x1 - x0) * i / seg, y + 1.08, z0 + (z1 - z0) * i / seg, x0 + (x1 - x0) * (i + 1) / seg, y + 1.08, z0 + (z1 - z0) * (i + 1) / seg, 0.14, c); pbeam(x0 + (x1 - x0) * i / seg, y + 0.55, z0 + (z1 - z0) * i / seg, x0 + (x1 - x0) * (i + 1) / seg, y + 0.55, z0 + (z1 - z0) * (i + 1) / seg, 0.09, c); }
    }
    ZG.bundprom = function (z, P, r) {
      var y = 1.3, x0 = 256, x1 = 300, zz, i, n;
      n = Math.round((P.z1 - P.z0) / 45); for (i = 0; i < n; i++) { var a = P.z0 + (P.z1 - P.z0) * i / n, b = P.z0 + (P.z1 - P.z0) * (i + 1) / n; pslab(x0, a, x1, b, y, C.plaza, m4(ST.pave, 0, 0, 0), shade(C.bank, 1.02)); }
      [-470, -330, -240, -150, -50, 60, 150, 240, 330, 430, 520].forEach(function (cz) { var p0 = wp(253, cz - 7), p1 = wp(253, cz + 7), p2 = wp(263, cz + 7), p3 = wp(263, cz - 7); M.qo([p0[0], 0.14, p0[1]], [p1[0], 0.14, p1[1]], [p2[0], y + 0.02, p2[1]], [p3[0], y + 0.02, p3[1]], shade(C.plaza, 0.97), 0, 0, 1, 1, m4(ST.pave, 0, 0, 0), 0, 1, 0); });
      railing(x1 - 0.7, P.z0 + 2, x1 - 0.7, P.z1 - 2, y);
      for (zz = P.z0 + 12; zz < P.z1 - 6; zz += 14) { if (Math.abs(zz - 150) < 20 || zz < -505) continue; var tw = wp(266.5, zz); pbox(265, zz - 1.5, 268, zz + 1.5, y, y + 0.55, { c: [198, 196, 190], noMap: true }); tree(tw[0], tw[1], 6.4 + (i++ % 3) * 0.5, 2.3, shade(TREEC[i % 3], 1), SEA.bare > 0.2 && i % 3 === 0); M.pos[(M.n - 1) * 3 + 1] += 0; }
      for (zz = P.z0 + 20; zz < P.z1 - 6; zz += 17) { W(293, zz, _w); var bw = _w; pbox(292.6, zz - 0.9, 293.2, zz + 0.9, y, y + 0.5, { c: [150, 138, 122], noMap: true }); }
      for (zz = P.z0 + 10; zz < P.z1; zz += 24) { W(262, zz, _w); var lx = _w[0], lz = _w[1]; pole(lx, lz, y, y + 5, 0.16, [120, 126, 130]); beam(lx - 0.7, y + 5, lz, lx + 0.7, y + 5, lz, 0.36, [226, 220, 204], m4(ST.sign, 0, CL.sign, 0)); lamps.push(lx, y + 5.3, lz, 1); }
      // 黃浦公園與紀念塔（北端）、陳毅廣場、信號塔
      for (i = 0; i < 16; i++) ptree(259 + r() * 30, -560 + r() * 44, 7 + r() * 4, 2.6 + r());
      [[0, 0], [2.6, 1.4], [-0.2, 2.9]].forEach(function (q) { pbox(277 + q[0], -532 + q[1], 278.2 + q[0], -528.4 + q[1], y, y + 26, { c: [214, 210, 202], noMap: true, cl: CL.flood }); });
      pbox(275, -334, 279, -330, y, y + 2.6, { c: [190, 184, 174], noMap: true }); pbox(276.2, -332.8, 277.8, -331.2, y + 2.6, y + 6.4, { c: [128, 132, 130], noMap: true });
      plathe(271, 152, [[3.6, y], [3.2, y + 8], [2.6, y + 24], [3.4, y + 24.4], [3.4, y + 26], [2.2, y + 26.2], [1.6, y + 30], [0.05, y + 31]], 12, { c: [216, 208, 196], cl: CL.flood }); W(271, 152, _w); beam(_w[0], y + 31, _w[1], _w[0], y + 42, _w[1], 0.3, [130, 134, 138]); beam(_w[0] - 3, y + 37, _w[1], _w[0] + 3, y + 37, _w[1], 0.2, [130, 134, 138]);
      pier(300, 150, 1, 'pierW'); pier(300, 520, 1, 'cruise');
      return { pos: [289, -60], y: y };
    };
    ZG.riverside = function (z, P, r) {
      var s = z.side, alongZ = (s === 'E' || s === 'W'), len = alongZ ? P.z1 - P.z0 : P.x1 - P.x0, n = Math.max(1, Math.round(len / 60)), i, res = z.pois.filter(function (p) { return p.lot; }).map(function (p) { return grow(p.lot, 2); });
      for (i = 0; i < n; i++) { var a = i / n, b = (i + 1) / n; if (alongZ) pslab(P.x0, P.z0 + len * a, P.x1, P.z0 + len * b, 0.15, C.plaza, m4(ST.pave, 0, 0, 0)); else pslab(P.x0 + len * a, P.z0, P.x0 + len * b, P.z1, 0.15, C.plaza, m4(ST.pave, 0, 0, 0)); }
      var we = s === 'E' ? P.x1 - 0.8 : s === 'W' ? P.x0 + 0.8 : s === 'N' ? P.z0 + 0.8 : P.z1 - 0.8, le = s === 'E' ? P.x0 + 5 : s === 'W' ? P.x1 - 5 : s === 'N' ? P.z1 - 5 : P.z0 + 5;
      if (alongZ) railing(we, P.z0 + 2, we, P.z1 - 2, 0.15); else railing(P.x0 + 2, we, P.x1 - 2, we, 0.15);
      for (var t = 8; t < len - 6; t += 11 + r() * 5) { var x = alongZ ? le : P.x0 + t, zz = alongZ ? P.z0 + t : le; if (res.some(function (h) { return x > h.x0 - 3 && x < h.x1 + 3 && zz > h.z0 - 3 && zz < h.z1 + 3; })) continue; if (alongZ && Math.abs(zz - 150) < 22) continue; if ((z.piers || []).some(function (q) { return Math.abs(x - q.at[0]) < 22; })) continue; ptree(x, zz, 6.5 + r() * 3, 2.6 + r()); if (r() < 0.4) plamp(alongZ ? (we + le) / 2 : x + 4, alongZ ? zz + 4 : (we + le) / 2, 4.4, 1); }
      z.pois.forEach(function (p) { if (p.lot) { p.side = s === 'W' ? 'E' : s === 'E' ? 'W' : s === 'N' ? 'S' : 'N'; poiBuilding(p, r, 'lujiazui'); } });
      if (z.id === 'pudongprom') pier(580, 150, -1, 'pierE');
      (z.piers || []).forEach(function (q) { pierZ(q.at[0], q.at[1], s === 'S' ? 1 : -1, q.id); });   // 東西向的江：碼頭寫在分區資料裡
      return null;
    };
    /* 豫園：白牆黛瓦圍起來的園子，只有北面一個門。進門是前庭與大堂；湖心亭茶樓在池子裡，九曲橋從西北岸走過去；假山在大堂東邊。
       人走的線（info.paths）：門 → 前庭 → 繞過大堂西側 → 園子中間的岔路口（hub）→ 九曲橋頭／假山前／池東岸。這幾條線上不擺亭子、石頭，也不種樹 */
    ZG.yugarden = function (z, P, r) {
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, shade(C.green, 1.02), m4(ST.grass, 0, 0, 0), shade(C.walk, 0.95));
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, wc = [232, 230, 224], tc = [124, 132, 138], i;
      // 白牆黛瓦的圍牆（北面中間留門）。牆算進建築外框：樹冠不會插進牆，路線也不會穿牆
      [[P.x0 + 1, P.z0 + 1, cx - 7, P.z0 + 1.7], [cx + 7, P.z0 + 1, P.x1 - 1, P.z0 + 1.7], [P.x0 + 1, P.z1 - 1.7, P.x1 - 1, P.z1 - 1], [P.x0 + 1, P.z0 + 1, P.x0 + 1.7, P.z1 - 1], [P.x1 - 1.7, P.z0 + 1, P.x1 - 1, P.z1 - 1]].forEach(function (q) { pbox(q[0], q[1], q[2], q[3], 0.15, 3.2, { c: wc }); pbox(q[0] - 0.3, q[1] - 0.3, q[2] + 0.3, q[3] + 0.3, 3.2, 3.6, { c: tc, noMap: true }); });
      pbox(cx - 7, P.z0 + 0.4, cx + 7, P.z0 + 3.4, 0.15, 5.2, { c: wc, roof: 'pagoda', rc: tc, noMap: true }); pquad(cx - 19, P.z0 + 3.4, cx + 13, P.z0 + 14, 0.17, C.path, m4(ST.pave, 0, 0, 0));
      // 池（兩個橢圓疊成不規則形）：湖心亭在池子偏西北的水面上
      var tea = poiById.tea, tp = tea.lp, px = tp[0] + 4, pz = tp[1] + 6;
      pdisc(px, pz, 36.4, 26.4, 0.174, C.path, m4(ST.pave, 0, 0, 0), 18, 0.3); pdisc(px - 22, pz + 14, 22.4, 16.4, 0.175, C.path, m4(ST.pave, 0, 0, 0), 14, -0.4);
      pdisc(px, pz, 34, 24, 0.2, C.water, m4(ST.pond, 0, 0, 0), 18, 0.3); pdisc(px - 22, pz + 14, 20, 14, 0.201, C.water, m4(ST.pond, 0, 0, 0), 14, -0.4);
      function inPond(x, zz, pad) { function el(ex, ez, rx, rz, rot) { var dx = x - ex, dz = zz - ez, c = Math.cos(rot), sn = Math.sin(rot), lx = dx * c + dz * sn, lz = -dx * sn + dz * c; return (lx * lx) / ((rx + pad) * (rx + pad)) + (lz * lz) / ((rz + pad) * (rz + pad)) < 1; } return el(px, pz, 34, 24, 0.3) || el(px - 22, pz + 14, 20, 14, -0.4); }
      // 湖心亭與九曲橋（橋板一折一折走在水面上，到西北岸）
      pbox(tp[0] - 6, tp[1] - 5, tp[0] + 6, tp[1] + 5, 0.15, 0.7, { c: [206, 200, 190], noMap: true });
      pbox(tp[0] - 5, tp[1] - 4, tp[0] + 5, tp[1] + 4, 0.7, 4.3, { c: [196, 170, 150], st: ST.shop, cl: CL.shop, roof: 'pagoda', rc: tc }); pbox(tp[0] - 3, tp[1] - 2.4, tp[0] + 3, tp[1] + 2.4, 6.6, 9, { c: [196, 170, 150], st: ST.lilong, cl: CL.shop, roof: 'pagoda', rc: tc });
      tea.pp = tp; tea.top = 12; var zig = [[tp[0] - 6, tp[1]], [tp[0] - 12, tp[1]], [tp[0] - 12, tp[1] - 6], [tp[0] - 18, tp[1] - 6], [tp[0] - 18, tp[1] - 12], [tp[0] - 24, tp[1] - 12], [tp[0] - 24, tp[1] - 18], [tp[0] - 31, tp[1] - 18]];
      for (i = 0; i + 1 < zig.length; i++) {
        var A = zig[i], B2 = zig[i + 1]; pbox(Math.min(A[0], B2[0]) - 1.3, Math.min(A[1], B2[1]) - 1.3, Math.max(A[0], B2[0]) + 1.3, Math.max(A[1], B2[1]) + 1.3, 0.15, 0.62, { c: [208, 202, 190], noMap: true });
        if (DET > 0 && inPond(B2[0], B2[1], -1)) [[-1, -1], [1, 1]].forEach(function (q) { plathe(B2[0] + q[0] * 1.15, B2[1] + q[1] * 1.15, [[0.14, 0.62], [0.14, 1.5], [0.02, 1.62]], 4, { c: [150, 132, 118] }); });   // 橋角的欄杆柱
      }
      var L = zig[zig.length - 1]; tea.doorP = zig[0];   // 茶樓的門在橋的這一頭：人沿著九曲橋一折一折走過去
      if (DET > 0) for (i = 0; i < 18; i++) {   // 荷葉：避開茶樓的平台與橋
        var lh = hash3(i * 7 + 3, i * 13 + 1, 77), la = (lh % 628) / 100, lr = 0.2 + ((lh >>> 10) % 65) / 100, lx = px + Math.cos(la) * 30 * lr, lz2 = pz + Math.sin(la) * 20 * lr;
        if (!inPond(lx, lz2, -2) || (lx > tp[0] - 34 && lx < tp[0] + 9 && lz2 > tp[1] - 22 && lz2 < tp[1] + 8)) continue;
        pdisc(lx, lz2, 0.9 + ((lh >>> 18) % 10) / 10, 0.9 + ((lh >>> 18) % 10) / 10, 0.23, [150, 178, 152], null, 7);
      }
      // 人走的線
      var G0 = [cx, P.z0], F1 = [cx, P.z0 + 8.5], F2 = [cx - 15, P.z0 + 10.5], HUB = [cx - 15, P.z0 + 36], S2 = [L[0] - 13, L[1] + 40], S3 = [cx + 40, P.z0 + 62], S4 = [P.x1 - 30, cz + 34];
      var paths = [[F1[0], F1[1], F2[0], F2[1]], [F2[0], F2[1], HUB[0], HUB[1]], [HUB[0], HUB[1], L[0], L[1]], [L[0], L[1], S2[0], S2[1]], [HUB[0], HUB[1], S3[0], S3[1]], [S3[0], S3[1], S4[0], S4[1]]];
      for (i = zig.length - 1; i > 0; i--) paths.push([zig[i][0], zig[i][1], zig[i - 1][0], zig[i - 1][1]]);
      paths.slice(0, 6).forEach(function (q) {   // 園路：沿著人走的線鋪 2.4 m 寬的石板，轉角補一個小圓（不然看起來像踩著草皮走）
        var dx = q[2] - q[0], dz = q[3] - q[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l * 1.2, nz = dx / l * 1.2, a = wp(q[0] - nx, q[1] - nz), b = wp(q[0] + nx, q[1] + nz), c = wp(q[2] + nx, q[3] + nz), d = wp(q[2] - nx, q[3] - nz);
        M.qo([a[0], 0.172, a[1]], [b[0], 0.172, b[1]], [c[0], 0.172, c[1]], [d[0], 0.172, d[1]], C.path, 0, 0, 1, Math.max(1, Math.round(l / 2.4)), m4(ST.pave, 0, 0, 0), 0, 1, 0);
      });
      [F2, HUB, L, S2, S3, S4].forEach(function (q) { pdisc(q[0], q[1], q === HUB ? 2.6 : 1.3, q === HUB ? 2.6 : 1.3, 0.1725, C.path, m4(ST.pave, 0, 0, 0), 12); });
      function onPath(x, zz, pad) { for (var k = 0; k < 6; k++) { var q = paths[k], dx = q[2] - q[0], dz = q[3] - q[1], t = clamp(((x - q[0]) * dx + (zz - q[1]) * dz) / (dx * dx + dz * dz), 0, 1), ex = x - q[0] - dx * t, ez = zz - q[1] - dz * t; if (ex * ex + ez * ez < pad * pad) return true; } return false; }
      // 亭、堂、假山、迴廊、樹
      [[P.x0 + 22, P.z0 + 26, 9, 7, 5.5], [P.x0 + 30, P.z1 - 30, 7, 6, 4.6], [P.x1 - 24, P.z0 + 24, 6, 6, 4.4], [P.x1 - 20, P.z1 - 22, 8, 6, 5], [cx - 47, cz + 36, 5, 5, 4], [cx + 2, P.z0 + 22, 11, 8, 6.2]].forEach(function (q) { pbox(q[0] - q[2], q[1] - q[3], q[0] + q[2], q[1] + q[3], 0.15, q[4], { c: [214, 198, 180], st: ST.lilong, cl: CL.shop, roof: 'pagoda', rc: tc }); });
      for (i = 0; i < 26; i++) {   // 假山：一顆顆有稜角、往上收的太湖石（大堂東邊、池子北岸）
        var rx = cx + 24 + r() * 30, rz = P.z0 + 30 + r() * 20, rs = 1.2 + r() * 2.6, rh = 1.5 + r() * 5, rc = shade([184, 182, 174], 0.92 + r() * 0.14), far = !onPath(rx, rz, rs * 1.15 + 1.6) && !inPond(rx, rz, rs * 1.15 + 1);
        if (far) plathe(rx, rz, [[rs * 1.15, 0.15], [rs * (0.78 + (i % 4) * 0.08), rh * 0.45], [rs * (0.34 + (i % 3) * 0.12), rh * 0.82], [0.05, rh]], 5 + (i % 3), { c: rc });
        if (far && DET > 0 && i % 2 && !onPath(rx + rs * 0.9, rz - rs * 0.5, rs * 0.6 + 1.2)) plathe(rx + rs * 0.9, rz - rs * 0.5, [[rs * 0.6, 0.15], [rs * 0.4, rh * 0.3], [0.05, rh * 0.5]], 5, { c: shade(rc, 0.96) });
      }
      pbox(P.x0 + 14, cz - 1.2, cx - 52, cz + 1.2, 0.15, 3, { c: [206, 190, 172], roof: 'gable', rc: tc, rise: 1.2, noMap: true });
      scatterTrees(inset(P, 5), 90, r, function (x, zz) { return inPond(x, zz, 3) || onPath(x, zz, 2.4) || (Math.abs(x - cx - 3) < 17 && zz < P.z0 + 15) || (x > cx + 20 && x < cx + 58 && zz > P.z0 + 26 && zz < P.z0 + 54) || (x > tp[0] - 34 && x < tp[0] + 9 && zz > tp[1] - 22 && zz < tp[1] + 8); }, 5, 10);
      return { pos: HUB, hub: HUB, spots: [L, S2, S3, S4], gates: [[G0[0], G0[1], F1[0], F1[1]]], paths: paths };
    };
    ZG.pearl = function (z, P, r) {
      var t = def.tip, ccx = t.x + t.r, ccz = t.z + t.r, i, n = 18, pts = [wp(ccx, ccz)];
      for (i = 0; i <= n; i++) { var a = Math.PI + i / n * Math.PI / 2; pts.push(wp(ccx + Math.cos(a) * (t.r - 0.5), ccz + Math.sin(a) * (t.r - 0.5))); }
      prism(pts, 0, 0.15, shade(C.plaza, 0.9), M0, shade(C.green, 1.02), m4(ST.grass, 0, 0, 0), 99, 99);
      for (i = 0; i < n; i++) { var a0 = Math.PI + i / n * Math.PI / 2, a1 = Math.PI + (i + 1) / n * Math.PI / 2, A = [ccx + Math.cos(a0) * (t.r - 12), ccz + Math.sin(a0) * (t.r - 12)], B2 = [ccx + Math.cos(a1) * (t.r - 12), ccz + Math.sin(a1) * (t.r - 12)], A2 = [ccx + Math.cos(a0) * (t.r - 1.5), ccz + Math.sin(a0) * (t.r - 1.5)], B3 = [ccx + Math.cos(a1) * (t.r - 1.5), ccz + Math.sin(a1) * (t.r - 1.5)];
        var p0 = wp(A[0], A[1]), p1 = wp(B2[0], B2[1]), p2 = wp(B3[0], B3[1]), p3 = wp(A2[0], A2[1]); M.qo([p0[0], 0.17, p0[1]], [p1[0], 0.17, p1[1]], [p2[0], 0.17, p2[1]], [p3[0], 0.17, p3[1]], C.plaza, 0, 0, 1, 1, m4(ST.pave, 0, 0, 0), 0, 1, 0);
        railing(A2[0], A2[1], B3[0], B3[1], 0.15); if (i % 2) ptree((A[0] * 1.25 - ccx * 0.25), (A[1] * 1.25 - ccz * 0.25) + 0, 7, 2.8); }
      var pr = LM.pearl(700, -404);
      pdisc(700, -404, 52, 52, 0.172, C.plaza, m4(ST.pave, 0, 0, 0), 24);
      for (i = 0; i < 70; i++) { var an = Math.PI + r() * Math.PI / 2, rr = 60 + r() * 120, x = ccx + Math.cos(an) * rr, zz = ccz + Math.sin(an) * rr; if (Math.hypot(x - 700, zz + 404) < 56 || rr > t.r - 14) continue; ptree(x, zz, 6 + r() * 5, 2.4 + r() * 1.6); }
      return { pos: [700, -404], top: pr.top, spots: [[742, -372], [668, -372], [722, -440]], gates: [[760, -364], [776, -420]] };
    };
    /* 雲雀樂園 —— 原創的童話樂園：北門進來是商店街，走到底是圓環廣場，再過一座石橋就是湖心島上的雲雀堡；
       西邊是旋轉木馬、熱氣球塔、樹籬迷宮和童話小鎮，東邊是咖啡杯、小雲霄飛車和飛椅，湖的東北岸是摩天輪。
       摩天輪的位置不能動（3D 那邊的轉輪與「摩天輪上」的照片靠它）；pos／spots／gates 改了的話導航圖的簽名會變，舊存檔讀進來時會自動重新定位。人會走的線：北門→圓環（x＝cx）、圓環往東西兩側的湖濱步道——這幾條線上不放東西。 */
    ZG.themepark = function (z, P, r) {
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, N = P.z0, hz = cz - 10, i, j, q;
      var PAVE = m4(ST.pave, 0, 0, 0), GRASS = m4(ST.grass, 0, 0, 0), POND = m4(ST.pond, 0, 0, 0), GR = shade(C.green, 1.03);
      var STN = [240, 233, 219], STD = [221, 213, 198], RF = [134, 166, 157], IVO = [240, 236, 227], WD = [170, 150, 128], DARK = [88, 80, 82], HEDGE = shade(C.green, 0.76), POLE = [132, 136, 138], WARM = [255, 224, 164];
      var PAS = [[236, 216, 208], [216, 226, 234], [234, 228, 202], [224, 214, 230], [212, 230, 220], [238, 224, 206]];          // 小店的牆
      var RFS = [RF, [203, 160, 150], [190, 174, 138], [172, 158, 188], [150, 170, 192], [206, 178, 150]];                       // 屋頂
      var FLW = [[228, 172, 182], [238, 216, 152], [200, 180, 222], [242, 238, 230], [230, 158, 140]];                           // 花
      var occ = [];   // 已經放了東西的地方（種樹時避開）：矩形 [x0,z0,x1,z1] 或橢圓 [cx,cz,rx,rz,1]
      function O(x0, z0, x1, z1) { occ.push([x0, z0, x1, z1]); }
      function OD(x, zz, rx, rz) { occ.push([x, zz, rx, rz || rx, 1]); }
      function taken(x, zz, pad) { for (var m = 0; m < occ.length; m++) { var o = occ[m]; if (o.length === 5) { var dx = (x - o[0]) / (o[2] + pad), dz = (zz - o[1]) / (o[3] + pad); if (dx * dx + dz * dz < 1) return true; } else if (x > o[0] - pad && x < o[2] + pad && zz > o[1] - pad && zz < o[3] + pad) return true; } return false; }
      /* 轉了角度的小方盒（平面座標；rot＝本地 x 軸相對平面 x 軸的角度） */
      function rb(px, pz, rot, hw, hd, y0, y1, c, st, cl) {
        W(px, pz, _w); var wx = _w[0], wz = _w[1], a = ang(px, pz), c2 = Math.cos(rot), s2 = Math.sin(rot);
        wbox(wx, wz, a[0] * c2 - a[1] * s2, a[0] * s2 + a[1] * c2, hw, hd, y0, y1, 0, c, m4(st || 0, hash3(px, pz, 5) & 255, cl || 0, 0), c, M0, 3.2, 3.2);
      }
      function ppole(px, pz, y0, y1, t, c) { W(px, pz, _w); pole(_w[0], _w[1], y0, y1, t, c || POLE); }
      function lampAt(px, pz, y, h) { W(px, pz, _w); lampNow(_w[0], _w[1], y, h, 1); }
      /* 像 lathe，但每一瓣換一個顏色、不做平滑（旋轉木馬與遮陽棚的條紋） */
      function stripes(px, pz, prof, seg, cols, rot) {
        W(px, pz, _w); var wx = _w[0], wz = _w[1];
        for (var k = 0; k + 1 < prof.length; k++) {
          var r0 = prof[k][0], y0 = prof[k][1], r1 = prof[k + 1][0], y1 = prof[k + 1][1], dr = r1 - r0, dy = y1 - y0, l = Math.sqrt(dr * dr + dy * dy) || 1, nr = dy / l, ny = -dr / l;
          for (var s = 0; s < seg; s++) {
            var a0 = (rot || 0) + s / seg * TAU, a1 = (rot || 0) + (s + 1) / seg * TAU, am = (a0 + a1) / 2, c = cols[s % cols.length];
            M.qo([wx + r0 * Math.cos(a1), y0, wz + r0 * Math.sin(a1)], [wx + r0 * Math.cos(a0), y0, wz + r0 * Math.sin(a0)], [wx + r1 * Math.cos(a0), y1, wz + r1 * Math.sin(a0)], [wx + r1 * Math.cos(a1), y1, wz + r1 * Math.sin(a1)], c, 0, 0, 1, 1, M0, nr * Math.cos(am), ny + 0.001, nr * Math.sin(am));
          }
        }
      }
      function cone(px, pz, rr, y, h, c, seg) { plathe(px, pz, [[rr + 0.85, y - 0.4], [rr * 0.5, y + h * 0.44], [0.05, y + h]], seg || 10, { c: c || RF, st: ST.tile }); }
      function flag(px, pz, y, h, c) { ppole(px, pz, y, y + h, 0.09, [150, 150, 146]); rb(px + 1.05, pz, 0, 1.0, 0.07, y + h - 1.25, y + h - 0.1, c); }
      function flowers(px, pz, rr, c1, c2, tree) {   // 花壇：外面一圈矮樹籬，裡面兩圈花，正中一株修成錐形的小樹
        plathe(px, pz, [[rr, 0.16], [rr, 0.62], [rr - 0.55, 0.62], [rr - 0.55, 0.3]], 14, { c: HEDGE, st: ST.grass });
        plathe(px, pz, [[rr - 0.55, 0.36], [rr * 0.5, 0.56], [0.05, 0.6]], 14, { c: c1, st: ST.grass }); if (c2) plathe(px, pz, [[rr * 0.5, 0.52], [rr * 0.2, 0.74], [0.05, 0.76]], 10, { c: c2, st: ST.grass });
        if (tree !== false) topiary(px, pz, Math.min(3.6, rr * 0.75)); OD(px, pz, rr + 0.5);
      }
      function topiary(px, pz, h) { plathe(px, pz, [[h * 0.2, 0.15], [h * 0.27, h * 0.28], [0.05, h]], 7, { c: shade(C.green, 0.8), st: ST.grass }); }
      function hedge(x0, z0, x1, z1, h) { pbox(x0, z0, x1, z1, 0.15, 0.15 + (h || 1.6), { c: HEDGE, cr: shade(HEDGE, 1.12), st: ST.grass, noMap: true }); }
      function kiosk(px, pz, n) {
        pbox(px - 2.4, pz - 1.8, px + 2.4, pz + 1.8, 0.15, 3.0, { c: PAS[n % PAS.length], st: ST.shop, cl: CL.shop, noMap: true, seed: 20 + n });
        stripes(px, pz, [[4.1, 2.8], [0.05, 4.7]], 8, [RFS[(n + 1) % RFS.length], IVO], Math.PI / 8); pglow(px, pz + 2.6, 2.4, WARM, 5, 6); OD(px, pz, 4.6);
        umbrella(px - 6.4, pz + 0.6, RFS[(n + 2) % RFS.length]); umbrella(px + 6.4, pz + 0.6, RFS[(n + 3) % RFS.length]); OD(px - 6.4, pz + 0.6, 2); OD(px + 6.4, pz + 0.6, 2);
      }
      function boat(px, pz, rot, c) { rb(px, pz, rot, 2.0, 0.78, 0.2, 0.7, c); rb(px, pz, rot, 1.55, 0.5, 0.7, 0.74, shade(c, 0.78)); rb(px + Math.cos(rot) * 2.3, pz + Math.sin(rot) * 2.3, rot, 0.45, 0.5, 0.2, 0.62, c); }

      /* 貼在牆外的拱形面（門洞）：寬 2×hw、直牆到 hs、拱頂到 ht（都從 y0 起算），n＝拱的分段 */
      function archFan(px, pz, y0, hw, hs, ht, ox, oz, c, n) {
        var w0 = wp(px, pz), a0 = wallDir(px, pz, ox, oz), nx = a0[0], nz = a0[1], tx = -nz, tz = nx, ic = M.v(w0[0], y0 + hs * 0.6, w0[1], nx, 0, nz, c, 0, 0, M0), prev = -1, first = -1, pts = [[hw, 0], [hw, hs]], m;
        for (m = 1; m < n; m++) { var an = m / n * Math.PI; pts.push([Math.cos(an) * hw, hs + Math.sin(an) * (ht - hs)]); }
        pts.push([-hw, hs], [-hw, 0]);
        pts.forEach(function (q) { var id = M.v(w0[0] + tx * q[0], y0 + q[1], w0[1] + tz * q[0], nx, 0, nz, c, 0, 0, M0); if (first < 0) first = id; if (prev >= 0) M.t(ic, id, prev); prev = id; });
        M.t(ic, first, prev);
      }
      function wdisc(px, pz, y, rr, ox, oz, c, n) {   // 貼在牆外的圓片（圓窗、徽章）
        var w0 = wp(px, pz), a0 = wallDir(px, pz, ox, oz), nx = a0[0], nz = a0[1], tx = -nz, tz = nx, ic = M.v(w0[0], y, w0[1], nx, 0, nz, c, 0, 0, M0), prev = -1, first = -1; n = n || 12;
        for (var m = 0; m < n; m++) { var an = m / n * TAU, id = M.v(w0[0] + tx * Math.cos(an) * rr, y + Math.sin(an) * rr, w0[1] + tz * Math.cos(an) * rr, nx, 0, nz, c, 0, 0, M0); if (first < 0) first = id; if (prev >= 0) M.t(ic, id, prev); prev = id; }
        M.t(ic, first, prev);
      }

      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, GR, GRASS, shade(C.walk, 0.95));

      // ---------- 湖、湖心島 ----------
      var lx = cx - 10, lz = cz + 77, LRX = 88, LRZ = 54, kx = cx, kz = cz + 73, RI = 36, Y0 = 1.5;
      pdisc(lx, lz, LRX + 3.2, LRZ + 3.2, 0.18, C.path, PAVE, 40); pdisc(cx - 70, cz + 103, 39.2, 27.2, 0.18, C.path, PAVE, 22, 0.35);
      pdisc(lx, lz, LRX, LRZ, 0.19, C.water, POND, 40); pdisc(cx - 70, cz + 103, 36, 24, 0.191, C.water, POND, 22, 0.35);
      OD(lx, lz, LRX + 4, LRZ + 4); OD(cx - 70, cz + 103, 42, 30);
      plathe(kx, kz, [[RI + 1.0, -1.4], [RI, Y0], [RI - 0.6, Y0]], 32, { c: STD, st: ST.stone });      // 石砌的護岸
      pdisc(kx, kz, RI - 0.5, RI - 0.5, Y0, GR, GRASS, 32);
      var bz0 = lz - LRZ * Math.sqrt(1 - Math.pow((cx - lx) / LRX, 2)) - 4.5, bz1 = kz - RI + 1.2, bw = 4.2;

      // ---------- 鋪面：入口廣場、商店街、圓環、湖濱步道、兩側的環路、城堡前的參道 ----------
      pquad(cx - 36, N, cx + 36, N + 34, 0.17, C.plaza, PAVE); O(cx - 36, N, cx + 36, N + 34);
      pquad(cx - 7.5, N + 34, cx + 7.5, hz - 14, 0.17, C.plaza, PAVE);
      pquad(P.x0, hz - 9, P.x1, hz + 11, 0.17, C.path, PAVE); O(P.x0, hz - 9, P.x1, hz + 11);
      pdisc(cx, hz, 20, 20, 0.19, C.plaza, PAVE, 28); pdisc(cx, hz, 13, 13, 0.21, shade(C.path, 0.94), PAVE, 24); pdisc(cx, hz, 11.6, 11.6, 0.23, C.plaza, PAVE, 24); pdisc(cx, hz, 3.4, 3.4, 0.25, shade(C.path, 0.94), PAVE, 12); OD(cx, hz, 21);   // 幾圈鋪面各差 2 cm（差太少的話遠看會閃）
      pquad(cx - 5, hz + 11, cx + 5, bz0 + 0.4, 0.17, C.plaza, PAVE); O(cx - 5, hz + 11, cx + 5, bz0 + 1);
      pquad(cx - 82, N + 20, cx - 77, hz - 9, 0.17, C.path, PAVE); pquad(cx - 77, N + 20, cx - 36, N + 25, 0.17, C.path, PAVE); O(cx - 82, N + 20, cx - 77, hz - 9); O(cx - 77, N + 20, cx - 36, N + 25);
      pquad(cx + 52, N + 20, cx + 57, hz - 9, 0.17, C.path, PAVE); pquad(cx + 36, N + 20, cx + 52, N + 25, 0.17, C.path, PAVE); O(cx + 52, N + 20, cx + 57, hz - 9); O(cx + 36, N + 20, cx + 52, N + 25);

      // ---------- 北門：兩座售票亭夾著門樓，門樓上有鐘 ----------
      [-1, 1].forEach(function (s) {
        pbox(cx + s * 15.5 - 7.5, N + 4.5, cx + s * 15.5 + 7.5, N + 11.5, 0.15, 6.2, { c: IVO, st: ST.shop, cl: CL.shop, roof: 'hip', rc: RF, rise: 3.4, seed: 3 + s });
        pbox(cx + s * 7.2 - 0.8, N + 6.2, cx + s * 7.2 + 0.8, N + 9.8, 0.15, 9.2, { c: STN, st: ST.stone, cl: CL.flood, cr: STD, noMap: true });
        cone(cx + s * 7.2, N + 8, 0.6, 12.2, 3.2, RF, 6);
        [3.1, 5.3].forEach(function (o) { pbox(cx + s * o - 0.25, N + 7.2, cx + s * o + 0.25, N + 8.8, 0.15, 1.15, { c: [176, 180, 182], noMap: true }); });   // 驗票閘門
        flag(cx + s * 13, N + 1.6, 0.15, 9.5, RFS[1 + (s > 0 ? 2 : 0)]); flag(cx + s * 20, N + 1.6, 0.15, 8.2, RFS[s > 0 ? 2 : 4]);
        flowers(cx + s * 19, N + 23, 6.2, FLW[s > 0 ? 0 : 1], FLW[3]); lampAt(cx + s * 9.5, N + 15, 0.15, 4.3); lampAt(cx + s * 30, N + 28, 0.15, 4.3);
        bench(cx + s * 27.5, N + 20, false);
      });
      pbox(cx - 8, N + 6.4, cx + 8, N + 9.6, 9.2, 12.2, { c: RFS[1], st: ST.sign, cl: CL.sign, roof: 'gable', rc: RF, rise: 2.2, noMap: true });
      pbox(cx - 1.9, N + 6.1, cx + 1.9, N + 9.9, 12.2, 16.4, { c: STN, st: ST.stone, cl: CL.flood, cr: STD, noMap: true }); pfrust(cx, N + 8, 2.5, 2.5, 16.2, 0.05, 0.05, 20.6, { c: RF, st: ST.tile, top: false, noMap: true });
      clockFace(cx, N + 6.05, 14.4, 1.35, 0, -1); clockFace(cx, N + 9.95, 14.4, 1.35, 0, 1); flag(cx, N + 8, 20.4, 3.4, RFS[1]);
      pglow(cx, N + 5.6, 10.6, WARM, 9, 6);

      // ---------- 商店街：兩排山牆朝街的小樓、路燈、盆樹、橫過街心的燈串 ----------
      (function () {
        var z0 = N + 37, lens = [11, 12.6, 10.6, 12.6, 11, 12.2], fl = [2, 3, 2, 2, 3, 2], zz = z0;
        for (i = 0; i < lens.length; i++) {
          [-1, 1].forEach(function (s) {
            var k = (i * 2 + (s > 0 ? 1 : 0)), f = fl[(i + (s > 0 ? 2 : 0)) % fl.length], H = 0.15 + f * 3.3, x0 = s > 0 ? cx + 8 : cx - 19.5;
            pbox(x0, zz, x0 + 11.5, zz + lens[i], 0.15, H, { c: PAS[k % PAS.length], st: ST.shop, cl: CL.shop, roof: 'gable', rc: RFS[(k * 5 + 1) % RFS.length], rise: f === 3 ? 3.4 : 3.9, seed: 40 + k * 7 });
            if (DET > 0 && (k % 3) === 0) pbox(x0 + 4.8, zz + 1.6, x0 + 5.9, zz + 2.7, H + 1.2, H + 5.0, { c: STD, cr: [150, 140, 132], noMap: true });   // 煙囪
            if (DET > 0.5) {   // 店門口的條紋遮陽棚（從牆上斜下來，正反兩面都畫——在街上抬頭看得到底面），前緣垂一條布邊
              var xw = cx + s * 8.02, xo = cx + s * 6.45, za = zz + 0.9, zb = zz + lens[i] - 0.9, ns = Math.max(3, Math.round((zb - za) / 1.15)), ac = FLW[(k * 2 + 1) % FLW.length], aw = [244, 240, 232], q;
              for (q = 0; q < ns; q++) {
                var a0 = wp(xw, za + (zb - za) * q / ns), a1 = wp(xw, za + (zb - za) * (q + 1) / ns), b1 = wp(xo, za + (zb - za) * (q + 1) / ns), b0 = wp(xo, za + (zb - za) * q / ns), col = q % 2 ? aw : ac;
                M.qo([a0[0], 3.3, a0[1]], [a1[0], 3.3, a1[1]], [b1[0], 2.72, b1[1]], [b0[0], 2.72, b0[1]], col, 0, 0, 1, 1, M0, 0, 1, 0); M.qo([a0[0], 3.28, a0[1]], [a1[0], 3.28, a1[1]], [b1[0], 2.7, b1[1]], [b0[0], 2.7, b0[1]], shade(col, 0.8), 0, 0, 1, 1, M0, 0, -1, 0);
              }
              var v0 = wp(xo, za), v1 = wp(xo, zb); M.qo([v0[0], 2.72, v0[1]], [v1[0], 2.72, v1[1]], [v1[0], 2.42, v1[1]], [v0[0], 2.42, v0[1]], ac, 0, 0, 1, 1, M0, -s, 0, 0); M.qo([v0[0], 2.72, v0[1]], [v1[0], 2.72, v1[1]], [v1[0], 2.42, v1[1]], [v0[0], 2.42, v0[1]], shade(ac, 0.82), 0, 0, 1, 1, M0, s, 0, 0);
            }
          });
          zz += lens[i];
        }
        O(cx - 20.5, z0 - 1, cx + 20.5, zz + 1);
        for (i = 0; i < 6; i++) {
          var lzz = z0 + 4 + i * 11.6;
          [-1, 1].forEach(function (s) { lampAt(cx + s * 6.5, lzz, 0.15, 4.3); if (DET > 0 && i < 5) { pbox(cx + s * 6.6 - 0.65, lzz + 5.2, cx + s * 6.6 + 0.65, lzz + 6.5, 0.15, 0.85, { c: STD, cr: HEDGE, noMap: true }); ptree(cx + s * 6.6, lzz + 5.85, 4.6, 1.5, 'pine'); } });   // 盆裡種的是常綠的（冬天不落葉）
          for (j = -2; j <= 2; j++) pglow(cx + j * 2.9, lzz + 2.9, 7.4 - (2 - Math.abs(j)) * 0.38, WARM, 2.6, 6);
          if (DET > 0.5 && i < 5) {   // 橫過街心的三角彩旗：一條微微下垂的線，掛二十一面小旗（正反兩面）
            var bz = lzz + 8.7, NF = 21, f2, pa = null;
            for (f2 = 0; f2 <= NF; f2++) { var u = f2 / NF, bx = cx - 7.9 + 15.8 * u, by = 8.6 - 1.0 * Math.sin(u * Math.PI), pw = wp(bx, bz); if (pa) { beam(pa[0], pa[1], pa[2], pw[0], by, pw[1], 0.03, [120, 112, 104]); var mx = (pa[0] + pw[0]) / 2, my = (pa[1] + by) / 2, mz = (pa[2] + pw[1]) / 2, fc = FLW[(f2 + i) % FLW.length], t0 = M.v(pa[0], pa[1], pa[2], 0, 0, 1, fc, 0, 0, M0), t1 = M.v(pw[0], by, pw[1], 0, 0, 1, fc, 0, 0, M0), t2 = M.v(mx, my - 0.62, mz, 0, 0, 1, fc, 0, 0, M0), t3 = M.v(pa[0], pa[1], pa[2], 0, 0, -1, fc, 0, 0, M0), t4 = M.v(pw[0], by, pw[1], 0, 0, -1, fc, 0, 0, M0), t5 = M.v(mx, my - 0.62, mz, 0, 0, -1, fc, 0, 0, M0); M.t(t0, t1, t2); M.t(t4, t3, t5); } pa = [pw[0], by, pw[1]]; }
          }
        }
      })();

      // ---------- 圓環廣場：四角的花壇、一圈路燈和長椅（正中央留空，那是人站的地方）----------
      for (i = 0; i < 4; i++) { var ha = Math.PI / 4 + i * Math.PI / 2; flowers(cx + Math.cos(ha) * 15.2, hz + Math.sin(ha) * 15.2, 3.5, FLW[i % 3], FLW[(i + 2) % 5]); }
      [[-9.5, -16.5], [9.5, -16.5], [-9.5, 16.5], [9.5, 16.5]].forEach(function (p) { lampAt(cx + p[0], hz + p[1], 0.15, 4.4); });   // 路燈避開人走的兩條軸線
      [-1, 1].forEach(function (s) { bench(cx + s * 8.5, hz - 17.4, true); });

      // ---------- 湖濱步道：朝湖的長椅、路燈、小攤 ----------
      for (i = 0; i < 17; i++) {
        var px = P.x0 + 14 + i * 14.8; if (Math.abs(px - cx) < 24) continue;
        if (i % 2) lampAt(px, hz + 9.6, 0.15, 4.4); else bench(px, hz + 9.8, true);
        if (i % 2 === 0) lampAt(px + 3, hz - 7.8, 0.15, 4.4);
      }
      [[-98, 0], [-31, 1], [29, 2], [77, 3], [117, 4]].forEach(function (kq) { kiosk(cx + kq[0], hz - 13.6, kq[1]); });

      // ---------- 城堡前的花園：參道兩側的花圃、噴水池、修剪成錐形的樹 ----------
      [-1, 1].forEach(function (s) {
        var x0 = cx + s * 7.5, x1 = cx + s * 17.5, a = Math.min(x0, x1), b = Math.max(x0, x1), fz0 = hz + 13.5, fz1 = bz0 - 2;
        [[a, fz0, b, fz0 + 0.6], [a, fz1 - 0.6, b, fz1], [a, fz0 + 0.6, a + 0.6, fz1 - 0.6], [b - 0.6, fz0 + 0.6, b, fz1 - 0.6]].forEach(function (h) { hedge(h[0], h[1], h[2], h[3], 0.55); });
        pquad(a + 0.6, fz0 + 0.6, b - 0.6, fz1 - 0.6, 0.176, FLW[s > 0 ? 2 : 0], GRASS); pquad(a + 2.1, fz0 + 2.1, b - 2.1, fz1 - 2.1, 0.18, shade(GR, 1.05), GRASS); O(a, fz0, b, fz1);
        plathe((a + b) / 2, (fz0 + fz1) / 2, [[2.0, 0.18], [1.3, 0.52], [0.05, 0.58]], 10, { c: FLW[s > 0 ? 1 : 4], st: ST.grass }); topiary((a + b) / 2, (fz0 + fz1) / 2, 2.6);
        for (j = 0; j < 4; j++) topiary(cx + s * 6.2, hz + 14 + j * 4.2, 3.4);
        var fx0 = cx + s * 27, fzz = hz + 21;
        plathe(fx0, fzz, [[4.3, 0.15], [4.3, 0.85], [3.8, 0.85], [3.8, 0.5], [0.05, 0.5]], 14, { c: STN }); pdisc(fx0, fzz, 3.75, 3.75, 0.66, C.water, POND, 14);
        plathe(fx0, fzz, [[0.55, 0.5], [0.38, 2.3], [1.4, 2.55], [1.4, 2.7], [0.05, 2.9]], 8, { c: STN }); OD(fx0, fzz, 5.2);
      });

      // ---------- 石橋 ----------
      (function () {
        var a = wp(cx - bw, bz0), b = wp(cx + bw, bz0), c2 = wp(cx + bw, bz0 + 6), d = wp(cx - bw, bz0 + 6);
        M.qo([a[0], 0.165, a[1]], [b[0], 0.165, b[1]], [c2[0], Y0 + 0.07, c2[1]], [d[0], Y0 + 0.07, d[1]], C.plaza, 0, 0, 1, 1, PAVE, 0, 1, 0);
        pbox(cx - bw, bz0 + 6, cx + bw, bz1, 0.95, Y0 + 0.07, { c: STD, cr: C.plaza, st: ST.stone, noMap: true });
        for (var pz = bz0 + 7.2; pz < bz1 - 1; pz += 4.6) pbox(cx - bw - 0.3, pz, cx + bw + 0.3, pz + 1.5, -1.2, 0.95, { c: STD, st: ST.stone, noMap: true });
        [-1, 1].forEach(function (s) {
          pbox(cx + s * bw - 0.3, bz0 + 0.4, cx + s * bw + 0.3, bz0 + 6, 0.15, Y0 + 0.5, { c: STN, st: ST.stone, noMap: true });
          pbox(cx + s * bw - 0.3, bz0 + 6, cx + s * bw + 0.3, bz1, 0.9, Y0 + 1.0, { c: STN, st: ST.stone, noMap: true });
          [bz0 + 6.3, bz1 - 0.6].forEach(function (pz, n) { pbox(cx + s * bw - 0.55, pz - 0.55, cx + s * bw + 0.55, pz + 0.55, 0.15, Y0 + 1.7, { c: STN, cr: STD, noMap: true }); if (n) lampAt(cx + s * bw, pz, Y0 + 1.7, 2.4); else plathe(cx + s * bw, pz, [[0.5, Y0 + 1.7], [0.05, Y0 + 2.6]], 6, { c: STD }); });
        });
        O(cx - bw - 1, bz0, cx + bw + 1, bz1);
      })();

      // ---------- 雲雀堡 ----------
      (function () {
        var W2 = 21, yw = Y0 + 8, zf = kz - W2 - 3.2;
        function mo(seed, o) { var m = { c: STN, st: ST.stone, cl: CL.flood, seed: seed, cr: STD }; if (o) for (var k2 in o) m[k2] = o[k2]; return m; }
        /* 城牆：牆身＋朝外那一側的雉堞 */
        function cwall(x0, z0, x1, z1, side, seed, e0, e1) {   // e0、e1：兩端各讓出多少不放雉堞（那裡是角塔或門樓，雉堞會插進塔身）
          pbox(x0, z0, x1, z1, Y0, yw, mo(seed));
          if (DET <= 0) return;
          var alongX = side === 'N' || side === 'S', len = alongX ? x1 - x0 : z1 - z0, n = Math.max(2, Math.round(len / 2.6)), s = len / n, t = 0.62, m, o = mo(seed, { noMap: true, cr: STN }), lo = (alongX ? x0 : z0) + (e0 || 0), hi = (alongX ? x1 : z1) - (e1 || 0);
          for (m = 0; m < n; m++) {
            var a = (alongX ? x0 : z0) + (m + 0.2) * s, b = a + s * 0.6; if (a < lo || b > hi) continue;
            if (side === 'N') pbox(a, z0, b, z0 + t, yw, yw + 1.05, o); else if (side === 'S') pbox(a, z1 - t, b, z1, yw, yw + 1.05, o); else if (side === 'W') pbox(x0, a, x0 + t, b, yw, yw + 1.05, o); else pbox(x1 - t, a, x1, b, yw, yw + 1.05, o);
          }
        }
        /* 圓塔：塔身微微收分，頂上一圈挑出去的牆垛 */
        function rtower(px, pz, rr, yt, teeth, seed) {
          plathe(px, pz, [[rr * 1.05, Y0 - 1.6], [rr, yt - 1.3], [rr + 0.6, yt - 0.5], [rr + 0.6, yt + 0.45], [rr - 0.05, yt + 0.45], [rr - 0.05, yt - 0.3], [0.05, yt - 0.3]], rr > 6 ? 16 : 12, { c: STN, st: ST.stone, cl: CL.flood, seed: seed, map: true });
          if (DET > 0) for (var m = 0; m < teeth; m++) { var an = (m + 0.5) / teeth * TAU; rb(px + Math.cos(an) * (rr + 0.27), pz + Math.sin(an) * (rr + 0.27), an + Math.PI / 2, Math.min(0.8, rr * 0.22), 0.33, yt + 0.45, yt + 1.45, STN, ST.stone, CL.flood); }
        }
        pquad(kx - W2, kz - W2, kx + W2, kz + W2, Y0 + 0.02, C.plaza, PAVE);
        pquad(kx - 4.2, kz - RI + 1, kx + 4.2, zf, Y0 + 0.02, C.plaza, PAVE);
        cwall(kx - W2, kz - W2 - 1.1, kx - 6.5, kz - W2 + 1.1, 'N', 11, 5.2, 1.9); cwall(kx + 6.5, kz - W2 - 1.1, kx + W2, kz - W2 + 1.1, 'N', 12, 1.9, 5.2);
        cwall(kx - W2, kz + W2 - 1.1, kx + W2, kz + W2 + 1.1, 'S', 13, 4.8, 5.6); cwall(kx - W2 - 1.1, kz - W2, kx - W2 + 1.1, kz + W2, 'W', 14, 5.2, 4.8); cwall(kx + W2 - 1.1, kz - W2, kx + W2 + 1.1, kz + W2, 'E', 15, 5.2, 5.6);
        // 四個角塔：三個尖頂、一個平頂
        rtower(kx - W2, kz - W2, 4.3, 20.5, 9, 21); cone(kx - W2, kz - W2, 4.0, 21.0, 9.2); flag(kx - W2, kz - W2, 29.6, 3.6, RFS[1]);
        rtower(kx + W2, kz - W2, 4.3, 17.5, 9, 22); cone(kx + W2, kz - W2, 4.0, 18.0, 8.2);
        rtower(kx - W2, kz + W2, 3.9, 15.5, 8, 23); cone(kx - W2, kz + W2, 3.6, 16.0, 7.2);
        rtower(kx + W2, kz + W2, 4.7, 16.5, 10, 24); plathe(kx + W2, kz + W2, [[2.3, 16.0], [2.3, 21.4], [2.8, 21.8]], 8, { c: STN, st: ST.stone, cl: CL.flood, seed: 25 }); cone(kx + W2, kz + W2, 2.4, 21.9, 5.4, RF, 8); flag(kx + W2, kz + W2, 27.0, 3.2, RFS[2]);
        // 門樓：拱門、鐘、兩個掛在牆角的小塔
        pbox(kx - 6.5, zf, kx + 6.5, kz - W2 + 3.8, Y0, 16.5, mo(31, { roof: 'hip', rc: RF, rise: 5.6 }));
        pbox(kx - 3.1, zf - 0.1, kx + 3.1, zf + 0.4, Y0, Y0 + 6.7, { c: IVO, st: ST.stone, cl: CL.flood, fh: 9, cr: IVO, noMap: true });
        archFan(kx, zf - 0.12, Y0 + 0.02, 2.3, 3.6, 5.9, 0, -1, DARK, 16);   // 拱門：一整片圓拱形的暗面（門洞）
        if (DET > 0) {   // 吊閘：半收在拱頂裡的鐵柵
          var IRON = [78, 80, 86], gx, gt;
          for (gx = -1.9; gx <= 1.91; gx += 0.475) { gt = 3.6 + 2.3 * Math.sqrt(Math.max(0, 1 - gx * gx / 5.29)) - 0.05; pbox(kx + gx - 0.05, zf - 0.2, kx + gx + 0.05, zf - 0.13, Y0 + 3.35, Y0 + gt, { c: IRON, noMap: true }); }
          [3.45, 4.5].forEach(function (gy) { var hw2 = 2.3 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, gy - 3.6) / 2.3, 2))) - 0.08; pbox(kx - hw2, zf - 0.21, kx + hw2, zf - 0.14, Y0 + gy, Y0 + gy + 0.1, { c: IRON, noMap: true }); });
        }
        clockFace(kx, zf - 0.06, Y0 + 10.4, 1.9, 0, -1);
        [-1, 1].forEach(function (s) { rb(kx + s * 4.5, zf - 0.1, 0, 0.62, 0.07, Y0 + 6.6, Y0 + 11.6, [204, 160, 152]); });                 // 鐘兩側的掛旗
        [-1, 1].forEach(function (s) { plathe(kx + s * 6.5, zf, [[0.25, 9.4], [1.6, 11.2], [1.6, 17.8]], 8, { c: STN, st: ST.stone, cl: CL.flood, seed: 33 }); cone(kx + s * 6.5, zf, 1.35, 17.9, 4.6, RF, 8); pglow(kx + s * 3.6, zf - 0.8, Y0 + 3.6, WARM, 3.6, 6); });
        // 大廳（門樓後面橫著的長屋）、東翼、南翼
        pbox(kx - 15, kz - 10, kx + 5, kz + 4, Y0, 19, { c: STN, st: ST.hist, cl: CL.flood, seed: 2, roof: 'gable', rc: RF, rise: 8.6 });
        pbox(kx + 4.6, kz - 14, kx + 19, kz - 3, Y0, 10.5, { c: STN, st: ST.hist, cl: CL.flood, seed: 2, roof: 'gable', rc: RF, rise: 4.6 });   // 東翼的西牆埋進大廳裡（兩棟之間不留縫）
        pbox(kx - 16.4, kz + 5, kx - 3, kz + 16.4, Y0, 12, { c: STN, st: ST.hist, cl: CL.flood, seed: 2, roof: 'hip', rc: RF, rise: 5.2 });       // 南翼離西南角塔 1.7 m 以上（屋簷不碰塔上的雉堞）
        if (DET > 0) {
          [kx - 11.2, kx - 5, kx + 1.2].forEach(function (x) {   // 大廳屋頂上的老虎窗（南北各三個）、牆外的扶壁
            [[kz - 10 + 2.2, -1], [kz + 4 - 2.2, 1]].forEach(function (q) { pbox(x - 0.95, q[0] - 1.25, x + 0.95, q[0] + 1.25, 20.6, 23.3, { c: STN, st: ST.hist, cl: CL.flood, seed: 7, roof: 'gable', rc: RF, rise: 0.95, noMap: true, bay: 1.9, fh: 2.7 }); });
          });
          [kx - 12.4, kx - 7.6, kx - 2.4, kx + 2.4].forEach(function (x) { pbox(x - 0.45, kz + 4, x + 0.45, kz + 4.85, Y0, 13.2, { c: STD, cr: STD, noMap: true }); pfrust(x, kz + 4.42, 0.45, 0.42, 13.2, 0.45, 0.04, 14.6, { c: STD, top: false, noMap: true }); });
        }
        rtower(kx + 5.5, kz - 10.5, 2.6, 24.5, 7, 34); cone(kx + 5.5, kz - 10.5, 2.3, 25.0, 7.0, RF, 8);
        [[kx - 15.07, -1], [kx + 5.07, 1]].forEach(function (g) { wdisc(g[0], kz - 3, 22.4, 2.0, g[1], 0, IVO, 14); wdisc(g[0] + g[1] * 0.04, kz - 3, 22.4, 1.55, g[1], 0, [126, 138, 158], 14); });
        if (DET > 0) [kx - 10.5, kx - 0.5].forEach(function (x) { pbox(x - 0.65, kz - 3.65, x + 0.65, kz - 2.35, 25.6, 30.2, { c: STD, cr: [150, 140, 132], noMap: true }); });
        // 圓形主堡：粗壯的塔身、一圈雉堞，上面再收一個小圓頂樓
        var ex = kx + 10.5, ez = kz + 9.5;
        rtower(ex, ez, 8, 33, 14, 35);
        plathe(ex, ez, [[4.8, 32.6], [4.8, 40.4], [5.5, 40.9]], 12, { c: STN, st: ST.stone, cl: CL.flood, seed: 36 }); cone(ex, ez, 5.0, 41.0, 10.2, RF, 12); flag(ex, ez, 51.0, 4.6, RFS[1]);
        pglow(ex, ez, 37.5, WARM, 13, 6);
        // 鐘塔：全堡最高的方塔，頂上是鏤空的鐘樓和四坡尖頂
        var tx = kx - 11.5, tz = kz + 11.5, th = 3.9;
        pbox(tx - th, tz - th, tx + th, tz + th, Y0, 46, mo(37));
        pbox(tx - th - 0.5, tz - th - 0.5, tx + th + 0.5, tz + th + 0.5, 46, 46.9, { c: IVO, cr: STD, noMap: true });
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (s) { pbox(tx + s[0] * 3.3 - 0.6, tz + s[1] * 3.3 - 0.6, tx + s[0] * 3.3 + 0.6, tz + s[1] * 3.3 + 0.6, 46.9, 52.4, { c: STN, st: ST.stone, cl: CL.flood, noMap: true }); });
        pbox(tx - th - 0.2, tz - th - 0.2, tx + th + 0.2, tz + th + 0.2, 52.4, 53.5, { c: IVO, cr: STD, noMap: true });
        plathe(tx, tz, [[1.5, 48.0], [1.05, 50.0], [0.3, 50.7], [0.05, 51.6]], 8, { c: [184, 158, 104] });                       // 鐘
        pfrust(tx, tz, th + 1.0, th + 1.0, 53.3, th - 0.6, th - 0.6, 56.2, { c: RF, st: ST.tile, top: false, noMap: true }); pfrust(tx, tz, th - 0.6, th - 0.6, 56.2, 0.05, 0.05, 67.5, { c: RF, st: ST.tile, top: false, noMap: true });
        flag(tx, tz, 67.3, 5.2, RFS[1]); clockFace(tx, tz - th - 0.06, 39.5, 2.5, 0, -1);
        pglow(tx, tz, 49.6, WARM, 17, 6); pglow(tx, tz, 69.5, [255, 236, 200], 6, 6);
        var sw = wp(kx, kz + 8); show = { x: sw[0], y: 102, z: sw[1], r: 58 };                                                     // 晚上八點的煙火從城堡後面升起（3D 那邊畫）
        // 島上、牆外的幾棵松
        [[-30, -8], [-31, 8], [30, -6], [31, 10], [-12, 31], [10, 32], [-22, -27], [23, -26]].forEach(function (p) { ptree(kx + p[0], kz + p[1], 8.5, 2.3, 'pine'); });
      })();

      // ---------- 摩天輪（輪子本身由 3D 那邊轉）＋上車的月台 ----------
      var fx = cx + 62, fz = cz + 20, R = 44, hub = R + 8, w = wp(fx, fz), a = ang(fx, fz);
      [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(function (s) { beam(w[0] + a[0] * 20 * s[0] - a[1] * 6 * s[1], 0.15, w[1] + a[1] * 20 * s[0] + a[0] * 6 * s[1], w[0] - a[1] * 2.2 * s[1], hub, w[1] + a[0] * 2.2 * s[1], 1.5, [226, 226, 222]); });
      ferris = { x: w[0], y: hub, z: w[1], r: R, ax: -a[1], az: a[0] };
      pbox(fx - 15, fz - 4.6, fx + 15, fz + 4.6, 0.15, 1.2, { c: IVO, cr: C.plaza, noMap: true }); pbox(fx - 4.5, fz - 8, fx + 4.5, fz - 4.6, 0.15, 0.68, { c: IVO, cr: C.plaza, noMap: true });
      pbox(fx - 13, fz - 13.5, fx - 6, fz - 9, 0.15, 3.1, { c: PAS[1], st: ST.shop, cl: CL.shop, roof: 'hip', rc: RFS[4], rise: 1.7, noMap: true, seed: 9 });
      O(fx - 23, fz - 14.5, fx + 23, fz + 8); lampAt(fx + 9, fz - 10, 0.15, 4.4); lampAt(fx - 18, fz - 6, 0.15, 4.4);

      // ---------- 旋轉木馬 ----------
      (function () {
        var mx = cx - 60, mz = cz - 36, c1 = [226, 176, 182], c2 = IVO;
        plathe(mx, mz, [[13.8, 0.15], [13.8, 0.78], [13.1, 0.78], [13.1, 0.98], [0.05, 0.98]], 20, { c: IVO });
        plathe(mx, mz, [[2.7, 0.98], [2.7, 5.5], [3.3, 5.9]], 10, { c: [228, 204, 170] });
        stripes(mx, mz, [[14.4, 4.7], [14.4, 5.7], [3.2, 9.3], [0.05, 11.4]], 16, [c1, c2]);
        plathe(mx, mz, [[0.9, 11.2], [0.9, 12.2], [0.05, 13.4]], 6, { c: [226, 196, 120] });
        for (i = 0; i < 12; i++) { var an = i / 12 * TAU, hx = mx + Math.cos(an) * 11.4, hz2 = mz + Math.sin(an) * 11.4, up = (i % 2) * 0.8; ppole(hx, hz2, 0.98, 5.5, 0.07, [226, 204, 150]); if (DET > 0) rb(hx, hz2, an + Math.PI / 2, 0.95, 0.3, 1.5 + up, 2.45 + up, i % 3 ? IVO : FLW[i % 5]); pglow(hx * 0.2 + (mx + Math.cos(an) * 14.2) * 0.8, hz2 * 0.2 + (mz + Math.sin(an) * 14.2) * 0.8, 5.0, WARM, 2.6, 6); }
        if (DET > 0) for (i = 0; i < 6; i++) { var an2 = (i + 0.5) / 6 * TAU, ix = mx + Math.cos(an2) * 7.2, iz = mz + Math.sin(an2) * 7.2; ppole(ix, iz, 0.98, 6.6, 0.07, [226, 204, 150]); rb(ix, iz, an2 + Math.PI / 2, 0.95, 0.3, 1.9 - (i % 2) * 0.5, 2.85 - (i % 2) * 0.5, i % 2 ? FLW[2] : IVO); }
        OD(mx, mz, 16);
      })();

      // ---------- 熱氣球塔：中間一根柱子，八顆氣球繞著轉 ----------
      (function () {
        var bx = cx - 50, bz = N + 52;
        plathe(bx, bz, [[11, 0.15], [11, 0.7], [0.05, 0.7]], 18, { c: IVO }); plathe(bx, bz, [[1.7, 0.7], [1.2, 13.5], [2.0, 14.2], [0.05, 16.4]], 8, { c: [226, 214, 196] });
        for (i = 0; i < 8; i++) {
          var an = i / 8 * TAU + 0.2, gx = bx + Math.cos(an) * 8, gz = bz + Math.sin(an) * 8, gy = 6.4 + (i % 3) * 1.5, c = [FLW[0], RFS[4], FLW[1], RFS[3], RFS[0], FLW[4], PAS[1], FLW[2]][i];
          plathe(gx, gz, [[0.35, gy - 2.0], [1.9, gy - 0.3], [2.2, gy + 0.9], [1.5, gy + 2.3], [0.05, gy + 2.8]], 8, { c: c });
          rb(gx, gz, an, 0.6, 0.6, gy - 3.6, gy - 2.7, WD); pbeam(bx + Math.cos(an) * 1.4, 14.0, bz + Math.sin(an) * 1.4, gx, gy + 2.7, gz, 0.14, [150, 150, 146]);
        }
        OD(bx, bz, 12.5); lampAt(bx + 12.5, bz + 7, 0.15, 4.3);
      })();

      // ---------- 樹籬迷宮 ----------
      (function () {
        var x0 = cx - 126, z0 = N + 8, x1 = cx - 88, z1 = N + 46, t = 1.25, gapSide = ['E', 'W', 'E', 'N'], k, g = 3.4;
        for (k = 0; k < 4; k++) {
          var d = k * 4.6, ax = x0 + d, az = z0 + d, bx = x1 - d, bz = z1 - d, mx = (ax + bx) / 2, mz = (az + bz) / 2, gs = gapSide[k];
          if (gs === 'N') { hedge(ax, az, mx - g / 2, az + t); hedge(mx + g / 2, az, bx, az + t); } else hedge(ax, az, bx, az + t);
          hedge(ax, bz - t, bx, bz);
          if (gs === 'W') { hedge(ax, az + t, ax + t, mz - g / 2); hedge(ax, mz + g / 2, ax + t, bz - t); } else hedge(ax, az + t, ax + t, bz - t);
          if (gs === 'E') { hedge(bx - t, az + t, bx, mz - g / 2); hedge(bx - t, mz + g / 2, bx, bz - t); } else hedge(bx - t, az + t, bx, bz - t);
        }
        topiary((x0 + x1) / 2, (z0 + z1) / 2, 4.2); O(x0 - 1, z0 - 1, x1 + 1, z1 + 1);
        pquad(x1, (z0 + z1) / 2 - 2, cx - 82, (z0 + z1) / 2 + 2, 0.17, C.path, PAVE); O(x1, (z0 + z1) / 2 - 2, cx - 82, (z0 + z1) / 2 + 2);
      })();

      // ---------- 童話小鎮：幾間屋頂很陡的小屋圍著一口井 ----------
      (function () {
        var L = [[-125, 59, -114, 68, 2, 0, 1], [-110, 58, -100, 67, 1, 2, 0], [-97, 60, -89, 70, 2, 4, 3], [-125, 97, -115, 108, 1, 3, 5], [-111, 100, -100, 110, 2, 1, 1], [-126, 75, -118, 89, 2, 5, 0]];
        L.forEach(function (c, n) {
          var H = 0.15 + c[4] * 3.3, hw = (c[2] - c[0]) / 2, hd = (c[3] - c[1]) / 2;
          pbox(cx + c[0], N + c[1], cx + c[2], N + c[3], 0.15, H, { c: PAS[c[5]], st: ST.shop, cl: CL.shop, roof: 'gable', rc: RFS[c[6]], rise: Math.min(hw, hd) * 1.25, seed: 60 + n * 5 });
          if (DET > 0) pbox(cx + c[0] + 1.2, N + c[1] + 1.2, cx + c[0] + 2.2, N + c[1] + 2.2, H + 1, H + Math.min(hw, hd) * 1.25 + 0.9, { c: STD, cr: [150, 140, 132], noMap: true });
          O(cx + c[0] - 1, N + c[1] - 1, cx + c[2] + 1, N + c[3] + 1);
        });
        var wx = cx - 106, wz = N + 84;
        pdisc(wx, wz, 9, 9, 0.172, C.path, PAVE, 16); OD(wx, wz, 9.5);
        plathe(wx, wz, [[1.6, 0.15], [1.6, 1.05], [1.15, 1.05], [1.15, 0.5], [0.05, 0.5]], 10, { c: STN, st: ST.stone });
        ppole(wx - 1.35, wz, 1.0, 3.0, 0.1, WD); ppole(wx + 1.35, wz, 1.0, 3.0, 0.1, WD); cone(wx, wz, 1.3, 3.0, 1.5, RFS[1], 6);
        pquad(cx - 88, N + 82, cx - 82, N + 86, 0.17, C.path, PAVE); O(cx - 97, N + 82, cx - 82, N + 86);
        lampAt(wx + 6, wz + 6, 0.15, 4.2); lampAt(wx - 6, wz - 5, 0.15, 4.2); bench(wx, wz + 6.5, true);
      })();

      // ---------- 咖啡杯：三個小轉盤、九只杯子，上面一頂條紋大傘 ----------
      (function () {
        var tx = cx + 38, tz = N + 96;
        plathe(tx, tz, [[11.6, 0.15], [11.6, 0.72], [0.05, 0.72]], 18, { c: PAS[3] });
        plathe(tx, tz, [[0.6, 0.72], [0.45, 7.2]], 6, { c: IVO }); stripes(tx, tz, [[7.4, 6.6], [7.4, 7.2], [0.05, 9.6]], 12, [RFS[3], IVO]);
        for (i = 0; i < 3; i++) {
          var an = i / 3 * TAU + 0.5, ux = tx + Math.cos(an) * 6.6, uz = tz + Math.sin(an) * 6.6;
          pdisc(ux, uz, 4.3, 4.3, 0.78, IVO, null, 12);
          if (DET > 0) for (j = 0; j < 3; j++) { var a2 = j / 3 * TAU + i, qx = ux + Math.cos(a2) * 2.5, qz = uz + Math.sin(a2) * 2.5; plathe(qx, qz, [[0.8, 0.78], [1.3, 1.9], [1.05, 1.9], [0.05, 1.05]], 7, { c: [FLW[0], RFS[4], FLW[1], FLW[2], RFS[0], FLW[4]][(i * 3 + j) % 6] }); }
        }
        OD(tx, tz, 13); lampAt(tx - 12.5, tz + 6, 0.15, 4.3);
      })();

      // ---------- 飛椅：傘蓋下一圈甩出去的椅子 ----------
      (function () {
        var sx = cx + 96, sz = N + 96;
        plathe(sx, sz, [[8.5, 0.15], [8.5, 0.6], [0.05, 0.6]], 16, { c: IVO }); plathe(sx, sz, [[1.6, 0.6], [1.15, 14.6]], 8, { c: [226, 214, 196] });
        stripes(sx, sz, [[9.6, 13.6], [9.6, 14.7], [3, 17.6], [0.05, 19.6]], 12, [RFS[1], IVO]); plathe(sx, sz, [[0.7, 19.4], [0.05, 21.2]], 6, { c: [226, 196, 120] });
        for (i = 0; i < 12; i++) { var an = i / 12 * TAU, c = Math.cos(an), s = Math.sin(an); pbeam(sx + c * 9.2, 13.7, sz + s * 9.2, sx + c * 12.6, 6.6, sz + s * 12.6, 0.1, [170, 170, 166]); if (DET > 0) rb(sx + c * 12.6, sz + s * 12.6, an, 0.45, 0.45, 5.9, 6.7, [FLW[0], RFS[4], FLW[1]][i % 3]); pglow(sx + c * 9.6, sz + s * 9.6, 13.4, WARM, 2.4, 6); }
        OD(sx, sz, 14);
      })();

      // ---------- 小雲霄飛車：一圈高低起伏的軌道 ----------
      (function () {
        var ox = cx + 92, oz = N + 38, A = 28, B = 23, n = DET > 0.5 ? 64 : 36, pts = [], TR = [214, 158, 148], SP = [234, 230, 222];
        var KEY = [[0, 2.3], [0.06, 2.3], [0.27, 17], [0.41, 4.2], [0.55, 11.5], [0.67, 3.6], [0.78, 7.6], [0.92, 2.3], [1, 2.3]];
        function hy(t) { for (var m = 0; m + 1 < KEY.length; m++) if (t <= KEY[m + 1][0]) { var u = (t - KEY[m][0]) / (KEY[m + 1][0] - KEY[m][0]); u = (1 - Math.cos(u * Math.PI)) / 2; return KEY[m][1] + (KEY[m + 1][1] - KEY[m][1]) * u; } return 2.3; }
        function pt(t) { var an = t * TAU + Math.PI / 2, s = Math.sin(an), c = Math.cos(an); return [ox + A * c * (1 + 0.14 * Math.cos(2 * an)), hy(t), oz + B * s * (1 - 0.28 * c * c * (s < 0 ? 1 : 0.15))]; }
        for (i = 0; i < n; i++) pts.push(pt(i / n));
        for (i = 0; i < n; i++) {
          var p0 = pts[i], p1 = pts[(i + 1) % n], dx = p1[0] - p0[0], dz = p1[2] - p0[2], l = Math.hypot(dx, dz) || 1, nx = -dz / l * 0.62, nz = dx / l * 0.62;
          pbeam(p0[0] + nx, p0[1], p0[2] + nz, p1[0] + nx, p1[1], p1[2] + nz, 0.3, TR); pbeam(p0[0] - nx, p0[1], p0[2] - nz, p1[0] - nx, p1[1], p1[2] - nz, 0.3, TR);
          if (i % 2 === 0) { pbeam(p0[0] + nx * 1.2, p0[1] - 0.12, p0[2] + nz * 1.2, p0[0] - nx * 1.2, p0[1] - 0.12, p0[2] - nz * 1.2, 0.22, SP); if (p0[1] > 2.8) pbeam(p0[0], 0.15, p0[2], p0[0], p0[1] - 0.2, p0[2], 0.4, SP); }
        }
        pbox(ox - 9, oz + B - 3.2, ox + 9, oz + B + 3.2, 0.15, 1.9, { c: IVO, cr: C.plaza, noMap: true });
        [[-8.4, -2.8], [8.4, -2.8], [8.4, 2.8], [-8.4, 2.8], [0, -2.8], [0, 2.8]].forEach(function (p) { ppole(ox + p[0], oz + B + p[1], 1.9, 5.6, 0.14, SP); });
        pbox(ox - 9.4, oz + B - 3.6, ox + 9.4, oz + B + 3.6, 5.6, 5.9, { c: IVO, roof: 'gable', rc: RFS[1], rise: 2.1, noMap: true });
        for (i = 0; i < 4; i++) { var t = 0.185 + i * 0.019, p = pt(t), p2 = pt(t + 0.004); rb(p[0], p[2], Math.atan2(p2[2] - p[2], p2[0] - p[0]), 1.25, 0.7, p[1] + 0.2, p[1] + 1.25, [FLW[4], FLW[1], RFS[4], FLW[0]][i]); }
        OD(ox, oz, A * 1.14 + 3, B + 5); O(ox - 11, oz + B - 5, ox + 11, oz + B + 5);
        pquad(cx + 57, oz + B - 1, ox - 9, oz + B + 3, 0.17, C.path, PAVE); O(cx + 57, oz + B - 1, ox - 9, oz + B + 3);
      })();

      // ---------- 湖：碼頭、船屋、小船、東岸的涼亭、環湖的路燈 ----------
      (function () {
        var dx0 = cx - 58, shore = lz - LRZ * Math.sqrt(1 - Math.pow((dx0 - lx) / LRX, 2));
        pbox(dx0 - 1.6, shore - 5, dx0 + 1.6, shore + 8.5, 0.15, 0.62, { c: WD, cr: WD, noMap: true });
        pbox(dx0 - 13, shore - 13, dx0 - 4, shore - 6, 0.15, 3.5, { c: PAS[4], st: ST.shop, cl: CL.shop, roof: 'gable', rc: RFS[4], rise: 2.3, noMap: true, seed: 77 }); O(dx0 - 14, shore - 14, dx0 + 3, shore - 3);
        [[dx0 + 4.2, shore + 5.5, 0.25, 0], [dx0 - 4.4, shore + 6.5, -0.2, 1], [cx - 50, kz - 4, 0.9, 2], [cx - 74, kz + 10, 2.2, 3], [cx + 46, kz + 30, 0.4, 4], [cx - 22, kz + 45, -0.5, 0], [cx - 76, kz + 34, 1.4, 1]].forEach(function (b) { boat(b[0], b[1], b[2], [IVO, FLW[0], RFS[4], FLW[1], RFS[0]][b[3]]); });
        var gx = cx + 104, gz = kz + 6;
        plathe(gx, gz, [[5.2, 0.15], [5.2, 0.7], [0.05, 0.7]], 8, { c: IVO }); for (i = 0; i < 8; i++) { var an = (i + 0.5) / 8 * TAU; ppole(gx + Math.cos(an) * 4.5, gz + Math.sin(an) * 4.5, 0.7, 3.7, 0.13, IVO); }
        stripes(gx, gz, [[5.9, 3.5], [0.05, 6.6]], 8, [RF, shade(RF, 1.08)]); plathe(gx, gz, [[0.35, 6.4], [0.05, 7.8]], 5, { c: [226, 196, 120] }); OD(gx, gz, 7); pglow(gx, gz, 3.0, WARM, 6, 6);
        for (i = 0; i < 24; i++) { var la = i / 24 * TAU, px = lx + Math.cos(la) * (LRX + 2.1), pz = lz + Math.sin(la) * (LRZ + 2.1); if (Math.abs(px - cx) < 46 && pz < lz) continue; if (Math.hypot(px - fx, pz - fz) < 26) continue; if (px < cx - 44 && pz > kz + 12) continue; lampAt(px, pz, 0.15, 4.2); }
        [[cx + 72, kz + 40], [cx + 86, kz + 28], [cx - 104, kz - 20], [cx + 112, kz - 22]].forEach(function (p, n) { flowers(p[0], p[1], 3.2, FLW[n % 5], FLW[(n + 3) % 5]); });
      })();

      // ---------- 外圈：樹籬圍牆（北門、東西兩個側門留缺口）、沿牆的樹 ----------
      (function () {
        var e = 1.6, t = 1.3, gz0 = hz - 11, gz1 = hz + 13, seg = function (x0, z0, x1, z1) { var alongX = (x1 - x0) > (z1 - z0), len = alongX ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(len / 46)); for (var m = 0; m < n; m++) { if (alongX) hedge(x0 + len * m / n, z0, x0 + len * (m + 1) / n, z1, 1.7); else hedge(x0, z0 + len * m / n, x1, z0 + len * (m + 1) / n, 1.7); } };
        seg(P.x0 + e, N + e, cx - 26, N + e + t); seg(cx + 26, N + e, P.x1 - e, N + e + t); seg(P.x0 + e, P.z1 - e - t, P.x1 - e, P.z1 - e);
        seg(P.x0 + e, N + e + t, P.x0 + e + t, gz0); seg(P.x0 + e, gz1, P.x0 + e + t, P.z1 - e - t); seg(P.x1 - e - t, N + e + t, P.x1 - e, gz0); seg(P.x1 - e - t, gz1, P.x1 - e, P.z1 - e - t);
        [P.x0 + e + 0.65, P.x1 - e - 0.65].forEach(function (x) { [gz0 - 0.9, gz1 + 0.9].forEach(function (zz) { pbox(x - 0.9, zz - 0.9, x + 0.9, zz + 0.9, 0.15, 3.6, { c: STN, st: ST.stone, cr: STD, noMap: true }); cone(x, zz, 0.7, 3.7, 1.9, RF, 6); }); });
        var step = DET > 0.5 ? 9.5 : 15, x, zz;
        for (x = P.x0 + 7; x < P.x1 - 5; x += step) { if (Math.abs(x - cx) > 30) ptree(x, N + 6 + ((x * 7) % 3), 8 + ((x * 3) % 4), 2.8); ptree(x, P.z1 - 6.5 - ((x * 5) % 3), 9 + ((x * 3) % 4), 3.0, (Math.round(x) % 4) ? null : 'pine'); }
        for (zz = N + 14; zz < P.z1 - 10; zz += step) { if (zz > gz0 - 5 && zz < gz1 + 5) continue; if (!taken(P.x0 + 6.5, zz, 2)) ptree(P.x0 + 6.5, zz, 8 + ((zz * 3) % 4), 2.8); if (!taken(P.x1 - 6.5, zz, 2)) ptree(P.x1 - 6.5, zz, 8 + ((zz * 3) % 4), 2.8); }
      })();
      scatterTrees(inset(P, 9), Math.round(70 + 60 * DET), r, function (x, zz) { return taken(x, zz, 3.2); }, 6, 11);
      return { pos: [cx, cz - 10], hub: [cx, cz - 10], spots: [[cx, cz - 10], [fx - 12, fz - 30], [cx - 60, cz - 16]], gates: [[cx, P.z0]] };
    };
    // ====================================================================
    // 廣州：騎樓街廓、花市、幾座地標
    // ====================================================================
    /* 騎樓街廓：沿街一圈三四層的鋪面樓，底層往內退成一條有柱子的走廊（騎樓），樓上蓋到街邊；街廓裡面是一排排舊樓 */
    /* 老字號鋪面（前門大街）：臨商店街的那幾面是一排兩層的木樓——底層店面退進去，前面一排紅柱、柱頭一道彩畫的額枋；二層是槅扇窗和簷下彩畫，灰筒瓦的屋頂；
       門楣上掛一塊黑底的匾，晚上亮。背街的那幾面和街區裡頭照樣是胡同院子 */
    G.laozihao = function (B, d, r, res, sides) {
      var dep = 10.5, hG = 3.9, I = { x0: B.x0, x1: B.x1, z0: B.z0, z1: B.z1 }, WC = [[150, 86, 66], [142, 92, 70], [158, 80, 62], [132, 98, 78]], any = false;
      ['N', 'S', 'W', 'E'].forEach(function (g) {
        if (!sides[g]) return; any = true;
        var ax = g === 'N' || g === 'S', fc = g.toLowerCase();
        (ax ? splitRuns(B.x0, B.x1, 11, 17, r) : splitRuns(I.z0, I.z1, 11, 17, r)).forEach(function (rn) {
          var a0 = rn[0], a1 = rn[1] - 0.3, f = ax ? { x0: a0, x1: a1, z0: g === 'N' ? B.z0 : B.z1 - dep, z1: g === 'N' ? B.z0 + dep : B.z1 } : { x0: g === 'W' ? B.x0 : B.x1 - dep, x1: g === 'W' ? B.x0 + dep : B.x1, z0: a0, z1: a1 };
          if (a1 - a0 < 6 || res.some(function (h) { return !(h.x1 <= f.x0 || h.x0 >= f.x1 || h.z1 <= f.z0 || h.z0 >= f.z1); })) return;
          var wc = shade(pick(r, WC), 0.97 + r() * 0.06), sd = Math.floor(r() * 256), hU = 3.2 + r() * 0.5, ar = 1.6;
          var gr = { x0: f.x0 + (g === 'W' ? ar : 0), x1: f.x1 - (g === 'E' ? ar : 0), z0: f.z0 + (g === 'N' ? ar : 0), z1: f.z1 - (g === 'S' ? ar : 0) };
          pbox(gr.x0, gr.z0, gr.x1, gr.z1, 0.15, 0.15 + hG, { st: ST.shop, cl: CL.shop, c: [214, 196, 168], seed: sd, noMap: true });
          phall(f.x0, f.z0, f.x1, f.z1, 0.15 + hG, { h: hU, gab: true, rc: pick(r, [TILE.grey, [120, 124, 127], [104, 110, 116]]), c: wc, noMap: true, ov: 1.1, bay: 3.1, face: fc, noPlq: true, rise: 2.6 });
          mapBox(f.x0, f.z0, f.x1, f.z1, 0.15 + hG + hU);
          var ex = g === 'W' ? f.x0 + 0.35 : g === 'E' ? f.x1 - 0.35 : 0, ez = g === 'N' ? f.z0 + 0.35 : g === 'S' ? f.z1 - 0.35 : 0, n = Math.max(1, Math.round((a1 - a0) / 3.6)), q, w, sg = g === 'N' || g === 'W' ? -1 : 1;
          for (q = 0; q <= n; q++) { var u = a0 + 0.35 + (a1 - a0 - 0.7) * q / n; w = ax ? wp(u, ez) : wp(ex, u); pole(w[0], w[1], 0.15, 0.15 + hG, 0.3, PALC.red); }
          if (ax) pbox(a0, ez - 0.3, a1, ez + 0.3, hG - 0.55, hG + 0.15, { c: BEAMC, noMap: true }); else pbox(ex - 0.3, a0, ex + 0.3, a1, hG - 0.55, hG + 0.15, { c: BEAMC, noMap: true });
          if (DET > 0.5) { var m = (a0 + a1) / 2, sc = [48, 42, 38];   // 匾：黑底，邊上一圈金
            if (ax) { pbox(m - 1.7, ez + sg * 0.32 - 0.08, m + 1.7, ez + sg * 0.32 + 0.08, hG + 0.2, hG + 1.15, { c: PLQG, noMap: true }); pbox(m - 1.5, ez + sg * 0.4 - 0.06, m + 1.5, ez + sg * 0.4 + 0.06, hG + 0.32, hG + 1.03, { c: sc, noMap: true }); if (sd % 3 < 2) pglow(m, ez + sg * 1.1, hG + 0.7, [246, 206, 150], 4.2, 6); }
            else { pbox(ex + sg * 0.32 - 0.08, m - 1.7, ex + sg * 0.32 + 0.08, m + 1.7, hG + 0.2, hG + 1.15, { c: PLQG, noMap: true }); pbox(ex + sg * 0.4 - 0.06, m - 1.5, ex + sg * 0.4 + 0.06, m + 1.5, hG + 0.32, hG + 1.03, { c: sc, noMap: true }); if (sd % 3 < 2) pglow(ex + sg * 1.1, m, hG + 0.7, [246, 206, 150], 4.2, 6); }
          }
        });
        if (g === 'N') I.z0 += dep + 3.4; else if (g === 'S') I.z1 -= dep + 3.4; else if (g === 'W') I.x0 += dep + 3.4; else I.x1 -= dep + 3.4;
      });
      if (!any) { G.hutong(B, d, r, res, sides); return; }
      if (I.x1 - I.x0 > 16 && I.z1 - I.z0 > 16) G.hutong(I, d, r, res, {});
    };
    /* 西關老屋（永慶坊那一帶）：窄巷裡兩三層的青磚屋，深色瓦頂；巷子上空掛紅燈籠（晚上亮），有的門口一盆綠 */
    G.yongqing = function (B, d, r, res) {
      var x, z, sx = 11.5, sz = 13, GB = [[126, 132, 136], [138, 141, 141], [118, 124, 130], [150, 148, 142]];
      for (x = B.x0; x + 8 < B.x1; x += sx) for (z = B.z0; z + 8 < B.z1; z += sz) {
        if (r() < 0.06) { ptree(x + 4, z + 4, 6.5, 2.4); continue; }
        var a = { x0: x + r() * 0.6, x1: Math.min(B.x1, x + sx - 2.8 - r() * 0.6), z0: z + r() * 0.6, z1: Math.min(B.z1, z + sz - 3 - r() * 0.6) }, lan = r();
        carve(a, res).forEach(function (pc) {
          if (pc.x1 - pc.x0 < 4 || pc.z1 - pc.z0 < 4) return;
          building(pc, { fl: ri(r, 2, 3), st: ST.brick, cl: CL.shop, c: shade(pick(r, GB), 0.97 + r() * 0.06), roof: 'gable', rc: pick(r, [[92, 98, 104], [104, 108, 112], [84, 90, 98]]), rise: 1.9 }, r);
          if (DET > 0.5 && lan < 0.55) { pbox(pc.x1 + 0.5, pc.z0 + 1.2, pc.x1 + 0.9, pc.z0 + 1.6, 3.1, 3.7, { c: [204, 70, 58], noMap: true }); pglow(pc.x1 + 0.7, pc.z0 + 1.4, 3.4, [244, 116, 88], 3.2, 3); }
          if (DET > 0.5 && lan > 0.8) plathe(pc.x0 + 0.6, pc.z1 + 0.7, [[0.3, 0.15], [0.45, 0.6], [0.3, 1.1], [0.05, 1.25]], 5, { c: [118, 150, 120] });
        });
      }
    };
    G.qilou = function (B, d, r, res, sides) {
      var PAL = [[232, 222, 200], [226, 206, 190], [214, 220, 210], [236, 228, 190], [222, 206, 204], [208, 216, 224]], dep = 10, arc = 2.8;
      ['N', 'S', 'W', 'E'].forEach(function (g) {
        var ax = g === 'N' || g === 'S';
        (ax ? splitRuns(B.x0 + dep, B.x1 - dep, 10, 18, r) : splitRuns(B.z0, B.z1, 10, 18, r)).forEach(function (rn) {
          var a0 = rn[0], a1 = rn[1] - 0.25, fl = ri(r, 3, 4), top = 0.15 + 3.8 + (fl - 1) * 3.3, c = shade(pick(r, PAL), 0.97 + r() * 0.06), sd = Math.floor(r() * 256);
          var f = ax ? { x0: a0, x1: a1, z0: g === 'N' ? B.z0 : B.z1 - dep, z1: g === 'N' ? B.z0 + dep : B.z1 } : { x0: g === 'W' ? B.x0 : B.x1 - dep, x1: g === 'W' ? B.x0 + dep : B.x1, z0: a0, z1: a1 };
          if (res.some(function (h) { return !(h.x1 <= f.x0 || h.x0 >= f.x1 || h.z1 <= f.z0 || h.z0 >= f.z1); })) return;
          var gr = { x0: f.x0 + (g === 'W' ? arc : 0), x1: f.x1 - (g === 'E' ? arc : 0), z0: f.z0 + (g === 'N' ? arc : 0), z1: f.z1 - (g === 'S' ? arc : 0) };
          if (!sides[g] && r() < 0.45) { pbox(f.x0, f.z0, f.x1, f.z1, 0.15, top, { st: ST.res, cl: CL.res, c: c, seed: sd, par: 1 }); return; }   // 不臨商店街的那幾面，有些就是普通的樓
          pbox(gr.x0, gr.z0, gr.x1, gr.z1, 0.15, 3.95, { st: ST.shop, cl: CL.shop, c: shade(c, 0.93), seed: sd, noMap: true });
          pbox(f.x0, f.z0, f.x1, f.z1, 3.95, top, { st: sd % 5 < 2 ? ST.hist : ST.res, cl: CL.res, c: c, seed: sd, par: 1, noMap: true }); mapBox(gr.x0, gr.z0, gr.x1, gr.z1, top);
          pceil(f.x0, f.z0, f.x1, f.z1, 3.95, shade(c, 0.8));
          var cols = [a0 + 0.3, a1 - 0.3], nm = DET > 0 ? Math.max(0, Math.round((a1 - a0) / 4.6) - 1) : 0, q; for (q = 1; q <= nm; q++) cols.push(a0 + 0.3 + (a1 - a0 - 0.6) * q / (nm + 1));   // 騎樓的柱子：兩端加中間每四公尺多一根
          cols.forEach(function (u) { var x = ax ? u : (g === 'W' ? f.x0 + 0.3 : f.x1 - 0.3), z = ax ? (g === 'N' ? f.z0 + 0.3 : f.z1 - 0.3) : u, w = wp(x, z), F = frameAt(x, z); wbox(w[0], w[1], F.ca, F.sa, 0.3, 0.3, 0.15, 3.95, 0, c, M0, c, M0, 99, 99, true); });
          if (DET > 0.5) {   // 樓頂正面的山花（一小段高起來的女兒牆）；臨商店街的掛一塊直招牌，晚上亮
            var m = (a0 + a1) / 2, hw2 = (a1 - a0) * 0.22, ox = g === 'W' ? f.x0 : g === 'E' ? f.x1 : 0, oz = g === 'N' ? f.z0 : g === 'S' ? f.z1 : 0, sg = g === 'N' || g === 'W' ? 1 : -1;
            if (ax) pbox(m - hw2, oz + (sg > 0 ? 0 : -0.5), m + hw2, oz + (sg > 0 ? 0.5 : 0), top, top + 1.5, { c: shade(c, 1.03), noMap: true }); else pbox(ox + (sg > 0 ? 0 : -0.5), m - hw2, ox + (sg > 0 ? 0.5 : 0), m + hw2, top, top + 1.5, { c: shade(c, 1.03), noMap: true });
            if (sides[g] && sd % 3 < 2) { var sc = ACC[sd % ACC.length], u2 = a0 + 1.6;
              if (ax) { pbox(u2 - 0.15, oz + (sg > 0 ? -1 : 0.1), u2 + 0.15, oz + (sg > 0 ? -0.1 : 1), 4.6, 7.8, { c: sc, noMap: true }); pglow(u2, oz - sg * 0.7, 6.2, sc, 4, 6); }
              else { pbox(ox + (sg > 0 ? -1 : 0.1), u2 - 0.15, ox + (sg > 0 ? -0.1 : 1), u2 + 0.15, 4.6, 7.8, { c: sc, noMap: true }); pglow(ox - sg * 0.7, u2, 6.2, sc, 4, 6); }
            }
          }
        });
      });
      var I = inset(B, dep + 2.5); if (I.x1 - I.x0 > 18 && I.z1 - I.z0 > 18) G.rows(I, d, r, res, {});
    };
    function pierZ(px, pz, dir, id) {   // 東西向的江用的碼頭：dir +1 往南伸進江裡、-1 往北
      var z0 = dir > 0 ? pz + 3 : pz - 27, z1 = z0 + 24;
      pbox(px - 15, z0, px + 15, z1, -1.2, 0.2, { c: [176, 180, 182], noMap: true }); pbox(px - 2, dir > 0 ? pz - 1 : pz - 3, px + 2, dir > 0 ? pz + 3 : pz + 1, 0, 0.35, { c: [160, 164, 166], noMap: true });
      pbox(px - 12, z0 + 3, px - 5, z1 - 3, 0.2, 3.6, { c: [226, 226, 222], st: ST.shop, cl: CL.shop, noMap: true }); pbox(px - 13, z0 + 2, px - 4, z1 - 2, 3.6, 3.9, { c: [150, 164, 172], noMap: true });
      pglow(px - 8, (z0 + z1) / 2, 3, [236, 214, 170], 9, 6);
      piers[id] = { berth: wp(px, dir > 0 ? z1 + 9 : z0 - 9), land: wp(px, pz) };
    }
    /* 花市：一進門是掛紅燈籠的門樓，裡面幾排花檔（紅白篷、一桌一桌的花），兩旁是桃花樹和年桔 */
    ZG.huashi = function (z, P, r) {
      var cx = (P.x0 + P.x1) / 2, FL = [[232, 150, 170], [214, 84, 80], [240, 206, 96], [236, 150, 84], [176, 146, 204], [240, 236, 228]], i, k, paths = [], rows = [0, 1, 2, 3, 4, 5, 6, 7].map(function (q) { return P.z0 + 14 + q * 13; }).filter(function (q) { return q < P.z1 - 26; });   // 一排排花檔，排與排之間是走道
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, C.plaza, m4(ST.pave, 0, 0, 0));
      [-1, 1].forEach(function (s) { plathe(cx + s * 7, P.z1 - 8, [[0.5, 0.15], [0.5, 0.9], [0.34, 0.9], [0.34, 7]], 6, { c: [176, 70, 60] }); pglow(cx + s * 4, P.z1 - 8, 5.2, [240, 112, 86], 4, 3); });
      pbox(cx - 8, P.z1 - 8.4, cx + 8, P.z1 - 7.6, 6, 7.2, { c: [176, 70, 60], noMap: true }); pbox(cx - 9, P.z1 - 9, cx + 9, P.z1 - 7, 7.2, 7.3, { c: [112, 146, 122], roof: 'gable', rc: [112, 146, 122], rise: 1.1, noMap: true });
      rows.forEach(function (zz, j) {
        for (k = 0; k < 2; k++) for (i = 0; i < 9; i++) { var x = (k ? cx + 6 : P.x0 + 8) + i * 5.4; if (x + 4.6 > (k ? P.x1 - 6 : cx - 6)) break;
          pbox(x, zz - 1.3, x + 4.6, zz + 1.3, 0.15, 0.8, { c: [176, 150, 122], noMap: true }); pquad(x + 0.2, zz - 1.1, x + 4.4, zz + 1.1, 0.95, FL[(i + j * 2 + k) % 6], M0); pquad(x + 0.6, zz - 0.5, x + 2.2, zz + 0.5, 1.12, FL[(i * 3 + j + 1) % 6], M0);
          if (DET > 0) { pbox(x - 0.2, zz - 1.7, x + 4.8, zz + 1.7, 2.5, 2.62, { c: (i + j) % 2 ? [226, 96, 84] : [240, 236, 228], noMap: true }); [[x, zz - 1.5], [x + 4.6, zz - 1.5], [x, zz + 1.5], [x + 4.6, zz + 1.5]].forEach(function (q) { var w = wp(q[0], q[1]); pole(w[0], w[1], 0.15, 2.5, 0.08, [150, 150, 150]); }); }
          if (i % 3 === 1) pglow(x + 2.3, zz, 2.2, [240, 170, 110], 4, 3);
        }
        mapBox(P.x0 + 8, zz - 1.3, cx - 6, zz + 1.3, 2.6); mapBox(cx + 6, zz - 1.3, P.x1 - 6, zz + 1.3, 2.6);
        if (j) paths.push([cx, rows[j - 1] + 6.5, cx, zz + 6.5]);
      });
      for (i = 0; i < 8; i++) [P.x0 + 4.6, P.x1 - 4.6].forEach(function (x, s) { var zz = P.z0 + 14 + i * 13; if (zz > P.z1 - 14) return; if (i % 2) plathe(x, zz, [[0.4, 0.15], [0.55, 0.7], [0.9, 1.3], [0.6, 2.1], [0.05, 2.4]], 6, { c: [236, 170, 84] }); else { var w = wp(x, zz); tree(w[0], w[1], 4.6, 1.9, [236, 172, 190], false); } });
      for (i = 0; i < 9; i++) { pglow(P.x0 + 10 + i * ((P.x1 - P.x0 - 20) / 8), P.z1 - 12, 4.6, [240, 112, 86], 3.4, 3); pglow(cx - 3, P.z0 + 14 + i * 11, 4.4, [240, 112, 86], 3, 3); pglow(cx + 3, P.z0 + 19 + i * 11, 4.4, [240, 112, 86], 3, 3); }   // 一串串紅燈籠
      if (DET > 0.5) rows.forEach(function (zz, j) { [P.x0 + 4.6, P.x1 - 4.6].forEach(function (x, s) { var pz = zz + 6.5; pquad(x - 1.6, pz - 3, x + 1.6, pz + 3, 0.5, FL[(j + s * 2) % 6], M0); pbox(x - 1.7, pz - 3.1, x + 1.7, pz + 3.1, 0.15, 0.45, { c: [176, 150, 122], noMap: true }); }); });   // 兩側靠邊的花床
      var hub = [cx, P.z1 - 16], last = rows.length ? rows[0] + 6.5 : P.z0 + 20; paths.push([cx, rows.length ? rows[rows.length - 1] + 6.5 : last, hub[0], hub[1]]);
      return { pos: [cx, (P.z0 + P.z1) / 2], top: 6, hub: hub, spots: [hub, [cx, last]], gates: [[cx, P.z1, hub[0], hub[1]]], paths: paths };
    };
    /* 廣州塔（小蠻腰）：兩頭寬、中間收腰的塔身，頂上一根天線；晚上塔身一圈一圈的彩燈 */
    LM.canton = function (P, r) {
      /* 廣州塔：底下一個橢圓、450 公尺高處另一個橢圓，兩個互相扭轉；24 根直鋼柱把它們連起來，腰身是扭出來的。
         外面套一圈圈橢圓環（越往上越斜，頂圈是斜的）和同一個方向的斜撐；裡面一根細的核心筒，上面掛幾段玻璃樓層；頂上是天線桅杆 */
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, H = 450 * hs, i, k, w0 = wp(cx, cz), WH = [232, 234, 236], NC = 24, NR = DET > 0.5 ? 30 : DET > 0 ? 14 : 0;
      var RB = [[236, 104, 112], [242, 164, 96], [238, 222, 120], [124, 208, 150], [112, 176, 232], [178, 132, 226]], A0 = 30, B0 = 26, A1 = 19, B1 = 16.5, TW = 1.9, ROT = 0.4, TILT = 0.27, MRB = m4(0, 0, CL.rainbow, 0);
      function cp(i, t) {
        var a = i / NC * TAU, b = a + TW, x0 = A0 * Math.cos(a), z0 = B0 * Math.sin(a), u = A1 * Math.cos(b), v = B1 * Math.sin(b), x1 = u * Math.cos(ROT) - v * Math.sin(ROT), z1 = u * Math.sin(ROT) + v * Math.cos(ROT);
        return [w0[0] + x0 + (x1 - x0) * t, 0.15 + (H + TILT * x1) * t, w0[1] + z0 + (z1 - z0) * t];
      }
      function rmin(t) { var m = 1e9; for (var q = 0; q < NC; q++) { var c = cp(q, t); m = Math.min(m, Math.hypot(c[0] - w0[0], c[2] - w0[1])); } return m; }
      for (i = 0; i < NC; i++) { var c0 = cp(i, 0), c1 = cp(i, 1); beam(c0[0], c0[1], c0[2], c1[0], c1[1], c1[2], 1.15, WH, MRB); }
      for (k = 1; k <= NR; k++) for (i = 0; i < NC; i++) {
        var t = k / NR, p0 = cp(i, t), p1 = cp(i + 1, t); beam(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], 0.55, WH, MRB);
        if (DET > 0.5) { var q0 = cp(i, (k - 1) / NR); beam(q0[0], q0[1], q0[2], p1[0], p1[1], p1[2], 0.42, WH, MRB); }
      }
      plathe(cx, cz, [[4.2, 0.15], [4.2, 0.15 + H * 0.99]], 12, { c: [212, 215, 218] });
      [[0, 0.055], [0.17, 0.235], [0.33, 0.375], [0.745, 0.80], [0.86, 0.975]].forEach(function (q, j) {
        var rr = Math.max(5.2, Math.min(rmin(q[0]), rmin(q[1])) * 0.78); plathe(cx, cz, [[rr, 0.15 + H * q[0]], [rr, 0.15 + H * q[1]], [0.05, 0.15 + H * q[1]]], 20, { st: ST.curtain, cl: CL.office, c: [176, 192, 206], seed: 41 + j });
      });
      plathe(cx, cz, [[rmin(0.98) * 0.9, 0.15 + H * 0.985], [rmin(0.98) * 0.9, 0.15 + H * 0.985 + 1.2], [0.05, 0.15 + H * 0.985 + 1.4]], 20, { c: [184, 190, 196] });
      var Y0 = 0.15 + H * 0.985, YT = 604 * hs, MS = [[3.2, 0], [2.6, 0.2], [1.7, 0.42], [1.2, 0.62], [0.75, 0.8], [0.4, 1]];
      for (i = 0; i < MS.length - 1; i++) plathe(cx, cz, [[MS[i][0], Y0 + (YT - Y0) * MS[i][1]], [MS[i + 1][0], Y0 + (YT - Y0) * MS[i + 1][1]]], 6, { c: i >= 2 && i % 2 === 0 ? [214, 96, 84] : [226, 228, 230] });
      if (DET > 0) [0.2, 0.42, 0.62].forEach(function (f) { plathe(cx, cz, [[3.4 - f * 2.2, Y0 + (YT - Y0) * f - 0.5], [3.4 - f * 2.2, Y0 + (YT - Y0) * f + 0.5]], 8, { c: [196, 200, 204] }); });
      for (k = 1; k <= 15; k++) for (i = 0; i < NC; i += 2) { var g = cp(i + (k % 2), k / 15.4); var gc = RB[Math.floor((i / NC + k / 15.4 * 1.6) * 6) % 6]; glows.push(g[0], g[1], g[2], gc[0], gc[1], gc[2], 7.5, 6); }
      pglow(cx, cz, YT, [232, 120, 110], 9, 5); pglow(cx, cz, Y0 + (YT - Y0) * 0.45, [214, 226, 250], 8, 6); mapBox(cx - 21, cz - 21, cx + 21, cz + 21, H);
      for (i = 0; i < 12; i++) { var b = i / 12 * TAU; ptree(cx + Math.cos(b) * 46, cz + Math.sin(b) * 46, 7, 2.6); }
      var tz = P.z0 + 9;   // 江邊的有軌電車：草地上兩道軌，一列三節的電車停在站上
      pquad(P.x0 + 6, tz - 2.6, P.x1 - 6, tz + 2.6, 0.17, shade(C.green, 1.04), m4(ST.grass, 0, 0, 0)); pquad(P.x0 + 6, tz - 0.9, P.x1 - 6, tz - 0.7, 0.19, [120, 124, 128], M0); pquad(P.x0 + 6, tz + 0.7, P.x1 - 6, tz + 0.9, 0.19, [120, 124, 128], M0);
      for (i = 0; i < 3; i++) { var tx = cx - 34 + i * 9.4; pbox(tx, tz - 1.25, tx + 9, tz + 1.25, 0.45, 1.3, { c: [70, 150, 150], noMap: true }); pbox(tx + 0.05, tz - 1.2, tx + 8.95, tz + 1.2, 1.3, 2.9, { st: ST.office, cl: CL.shop, c: [232, 236, 236], noMap: true, fh: 1.6, bay: 1.3 }); pbox(tx - 0.05, tz - 1.3, tx + 9.05, tz + 1.3, 2.9, 3.15, { c: [70, 150, 150], noMap: true }); }
      mapBox(cx - 34, tz - 1.3, cx - 6, tz + 1.3, 3.2); pbox(cx - 36, tz + 3.4, cx - 4, tz + 5.6, 0.15, 0.4, { c: C.plaza, noMap: true }); pbox(cx - 30, tz + 4.2, cx - 10, tz + 5.2, 2.7, 2.9, { c: [150, 164, 172], noMap: true }); [cx - 29, cx - 20, cx - 11].forEach(function (u) { var w = wp(u, tz + 4.7); pole(w[0], w[1], 0.4, 2.7, 0.1, [150, 156, 160]); });
      return { pos: [cx, cz], top: H + 6 };
    };
    /* 珠江新城的雙子塔：西塔是圓角、中段微鼓的玻璃塔；東塔是一節一節往上收的方塔 */
    LM.ifc = function (P, r) {
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, H = 438.6 * hs, prof = [], i;
      for (i = 0; i <= 10; i++) { var t = i / 10; prof.push([21 + 3.5 * Math.sin(Math.PI * Math.min(1, t / 0.7) ) * 0.9 - (t > 0.7 ? 14 * Math.pow((t - 0.7) / 0.3, 2) * 0.5 : 0), 0.15 + H * t]); }
      plathe(cx, cz, prof, 18, { st: ST.curtain, cl: CL.office, c: [98, 124, 148], seed: 43 }); plathe(cx, cz, [[14, 0.15 + H], [0.05, 0.15 + H + 2]], 18, { c: [104, 126, 146] });
      mapBox(cx - 20, cz - 20, cx + 20, cz + 20, H); return { pos: [cx, cz], top: H };
    };
    LM.ctf = function (P, r) {
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, H = 530 * hs, G = [206, 208, 206];
      [[0, 0.55, 23], [0.55, 0.78, 19], [0.78, 0.93, 15], [0.93, 1, 10]].forEach(function (q, j) { pbox(cx - q[2], cz - q[2], cx + q[2], cz + q[2], 0.15 + H * q[0], 0.15 + H * q[1], { st: ST.curtain, cl: CL.office, c: G, seed: 45 + j, noMap: true }); });
      mapBox(cx - 23, cz - 23, cx + 23, cz + 23, H); return { pos: [cx, cz], top: H };
    };
    /* 鎮海樓：越秀山上的五層紅樓，每層一圈綠瓦的簷 */
    LM.zhenhai = function (P, r) {
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, k, y = 0.15;
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, shade(C.green, 1.0), m4(ST.grass, 0, 0, 0), shade(C.walk, 0.95));
      pbox(cx - 20, cz - 12, cx + 20, cz + 12, 0.15, 2.2, { st: ST.stone, c: [156, 150, 144], cr: [170, 166, 160] }); y = 2.2;
      for (k = 0; k < 5; k++) { phall(cx - 15 + k * 1.1, cz - 8 + k * 0.7, cx + 15 - k * 1.1, cz + 8 - k * 0.7, y, { h: 3.4, rc: TILE.green, gab: k === 4, noMap: true, ov: 1.5, bay: 3.6, rise: k === 4 ? 0 : 2.4 }); y += 4.3; }
      plathe(cx + 38, cz + 24, [[3.2, 0.15], [2.6, 2.2], [1.6, 3.4], [1.9, 4.6], [1.1, 6.2], [0.5, 7.4], [0.05, 7.8]], 7, { c: [206, 202, 194], map: true }); [[-1.8, 0.6], [1.6, 1], [0.2, -1.8]].forEach(function (q) { plathe(cx + 38 + q[0] * 1.3, cz + 24 + q[1] * 1.3, [[0.9, 0.15], [0.8, 1.5], [0.5, 2.6], [0.05, 3]], 6, { c: [214, 210, 202] }); });   // 五羊石像（簡化成一大四小的石頭）
      scatterTrees(inset(P, 4), 16, r, function (x, zz) { return (Math.abs(x - cx) < 26 && Math.abs(zz - cz) < 20) || Math.hypot(x - cx - 38, zz - cz - 24) < 8; }, 7, 10);
      return { pos: [cx, cz], top: y + 4 };
    };
    /* 中山紀念堂：八角形的大堂、兩重藍琉璃瓦的頂，前面一座門廊；堂前是草坪 */
    LM.memorial = function (P, r) {
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2 - 8, BL = TILE.blue;
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, shade(C.green, 1.0), m4(ST.grass, 0, 0, 0), shade(C.walk, 0.95));
      plathe(cx, cz, [[29, 0.15], [29, 1.6], [0.05, 1.6]], 8, { c: PALC.marble }); plathe(cx, cz, [[25, 1.6], [25, 13]], 8, { st: ST.palace, c: PALC.red, cl: CL.flood, bay: 3.2, fh: 11.4 });
      plathe(cx, cz, [[30, 12.6], [21, 16.4], [14, 18.4]], 8, { c: BL, st: ST.tile }); plathe(cx, cz, [[14, 18], [14, 23]], 8, { c: [226, 220, 204], cl: CL.flood });
      plathe(cx, cz, [[18, 22.6], [9, 27.5], [1, 32]], 8, { c: BL, st: ST.tile }); plathe(cx, cz, [[1, 32], [1.5, 33.2], [0.05, 35]], 6, { c: [216, 184, 104] });
      phall(cx - 13, cz + 23, cx + 13, cz + 33, 1.6, { h: 7, rc: BL, gab: true, noMap: true, bay: 3.6 }); mapBox(cx - 24, cz - 24, cx + 24, cz + 34, 14);
      return { pos: [cx, cz], top: 35 };
    };
    /* 石室聖心大教堂：花崗石的哥德式教堂，朝南的正面一對尖塔 */
    LM.cathedral = function (P, r) {
      var cx = (P.x0 + P.x1) / 2, G = [158, 156, 150], SP = 58.5 * hs, zs = P.z1 - 8, zn = Math.max(P.z0 + 6, zs - 52);
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, C.plaza, m4(ST.pave, 0, 0, 0));
      pbox(cx - 10, zn, cx + 10, zs - 8, 0.15, 17, { st: ST.stone, c: G, roof: 'gable', rc: [112, 118, 124], rise: 9, cl: CL.flood });
      [-1, 1].forEach(function (s) { pbox(cx + s * 8.5 - 4.5, zs - 9, cx + s * 8.5 + 4.5, zs, 0.15, 27, { st: ST.stone, c: G, cl: CL.flood }); pfrust(cx + s * 8.5, zs - 4.5, 4.3, 4.3, 27, 0.05, 0.05, SP, { c: shade(G, 0.94), noMap: true, top: false }); });
      pbox(cx - 4, zs - 8.5, cx + 4, zs - 0.4, 0.15, 21, { st: ST.stone, c: G, roof: 'gable', rc: [112, 118, 124], rise: 4, cl: CL.flood });
      [-8.5, 0, 8.5].forEach(function (dx) { parch(cx + dx, zs - (dx ? 0 : 0.4), dx ? 1.6 : 2.2, 0.15, dx ? 5.2 : 6.6, true, 1, PALC.dark, M0, true); });   // 正面三個尖拱門
      var rw = wp(cx, zs - 0.33), rd = wallDir(cx, zs, 0, 1), k2; for (k2 = 0; k2 < 10; k2++) { var b0 = k2 / 10 * TAU, b1 = (k2 + 1) / 10 * TAU, W0 = wp(cx + Math.cos(b0) * 3, zs - 0.33), W1 = wp(cx + Math.cos(b1) * 3, zs - 0.33); M.qo([rw[0], 13.5, rw[1]], [W0[0], 13.5 + Math.sin(b0) * 3, W0[1]], [W1[0], 13.5 + Math.sin(b1) * 3, W1[1]], [W1[0], 13.5 + Math.sin(b1) * 3, W1[1]], k2 % 2 ? [150, 170, 196] : [196, 160, 150], 0, 0, 1, 1, m4(0, 0, CL.office, 0), rd[0], 0, rd[1]); }   // 玫瑰花窗
      if (DET > 0) for (k2 = 0; k2 < 5; k2++) [-1, 1].forEach(function (s) { var bz = zn + 4 + k2 * ((zs - 12 - zn) / 5); pbox(cx + s * 10 + (s > 0 ? 0 : -1.6), bz, cx + s * 10 + (s > 0 ? 1.6 : 0), bz + 1.4, 0.15, 12, { st: ST.stone, c: G, noMap: true }); });   // 兩側的扶壁
      [-1, 1].forEach(function (s) { ptree(cx + s * 30, zs - 20, 8, 2.8); ptree(cx + s * 44, zs - 6, 8, 2.8); });
      return { pos: [cx, (zn + zs) / 2], top: SP };
    };
    /* 陳家祠：三路三進、九堂六院的祠堂，灰磚牆、屋脊上滿是彩色的灰塑 */
    LM.chenci = function (P, r) {
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, i, k, GR = [150, 151, 149];
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, C.plaza, m4(ST.pave, 0, 0, 0));
      for (k = -1; k <= 1; k++) for (i = -1; i <= 1; i++) { var x = cx + i * 30, zz = cz + k * 24 - 4, w = i ? 11 : 13; phall(x - w, zz - 6, x + w, zz + 6, 0.15, { h: 5.2, st: ST.brick, c: GR, rc: TILE.grey, gab: true, base: [0.8, 0.5], ov: 1.2, bay: 3.2 }); if (DET > 0) pbox(x - w, zz - 0.3, x + w, zz + 0.3, 11.2, 12, { c: [[196, 150, 96], [112, 150, 150], [176, 96, 84]][(i + k + 3) % 3], noMap: true }); }
      [-1, 1].forEach(function (s) { pwall(cx + s * 46, cz - 36, cx + s * 46, cz + 32, 4, 0.8, { c: GR, cap: TILE.grey }); });
      return { pos: [cx, cz], top: 13 };
    };
    /* 粵海關舊樓（大鐘樓）：江邊的西式大樓，樓頂一座鐘塔，鐘面會走 */
    LM.gzcustoms = function (P, r) {
      var cx = (P.x0 + P.x1) / 2, zs = P.z1 - 6, BUF = [222, 214, 196];
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, C.plaza, m4(ST.pave, 0, 0, 0));
      pbox(cx - 26, zs - 30, cx + 26, zs, 0.15, 18, { st: ST.hist, c: BUF, cl: CL.flood, seed: 9, par: 1 }); pbox(cx - 6, zs - 13, cx + 6, zs - 1, 18, 29, { st: ST.hist, c: BUF, cl: CL.flood, seed: 10, noMap: true });
      plathe(cx, zs - 7, [[6.2, 29], [5.4, 31.5], [3.4, 34], [0.6, 35.5], [0.05, 38]], 12, { c: [150, 160, 162] });
      clockFace(cx, zs - 1, 25, 2.6, 0, 1); clockFace(cx - 6, zs - 7, 25, 2.6, -1, 0); clockFace(cx + 6, zs - 7, 25, 2.6, 1, 0);
      return { pos: [cx, zs - 15], top: 38 };
    };
    // ====================================================================
    // 深圳：科技園街廓、海濱公園、蓮花山、市民中心與幾座高樓
    // ====================================================================
    /* 科技園街廓：草坪上一到四棟玻璃帷幕的辦公樓，有的兩棟之間架一條空橋 */
    G.campus = function (B, d, r, res) {
      var GL = [[176, 196, 210], [198, 208, 216], [166, 186, 202], [216, 222, 226]], w = B.x1 - B.x0, dp = B.z1 - B.z0, nx = w > 96 ? 2 : 1, nz = dp > 96 ? 2 : 1, i, j, done = [], gap = 9, lw = (w - gap * (nx - 1)) / nx, ld = (dp - gap * (nz - 1)) / nz;
      pquad(B.x0, B.z0, B.x1, B.z1, 0.17, shade(C.green, 1.0), m4(ST.grass, 0, 0, 0));
      for (i = 0; i < nx; i++) for (j = 0; j < nz; j++) {
        var x0 = B.x0 + i * (lw + gap), z0 = B.z0 + j * (ld + gap), ax = r() < 0.5, bw = ax ? lw * (0.72 + r() * 0.2) : Math.min(lw * 0.52, 30), bd = ax ? Math.min(ld * 0.52, 30) : ld * (0.72 + r() * 0.2);
        var cx = x0 + lw / 2 + (r() - 0.5) * (lw - bw) * 0.5, cz = z0 + ld / 2 + (r() - 0.5) * (ld - bd) * 0.5, fl = ri(r, d.floors[0], d.floors[1]), c = shade(pick(r, GL), 0.97 + r() * 0.06), pc0 = { x0: cx - bw / 2, x1: cx + bw / 2, z0: cz - bd / 2, z1: cz + bd / 2 }, parts = carve(pc0, res);
        parts.forEach(function (pc) { if (pc.x1 - pc.x0 < 6 || pc.z1 - pc.z0 < 6) return; building(pc, { fl: fl, st: ST.curtain, cl: CL.office, c: c, par: 1 }, r); });
        if (parts.length === 1 && parts[0].x1 - parts[0].x0 > bw - 0.2 && parts[0].z1 - parts[0].z0 > bd - 0.2) done.push({ q: pc0, top: 0.15 + fl * FH[ST.curtain], c: c });
        if (DET > 0) [[x0 + 3, z0 + 3], [x0 + lw - 3, z0 + 3], [x0 + 3, z0 + ld - 3], [x0 + lw - 3, z0 + ld - 3]].forEach(function (q) { if (inRects(q[0], q[1], [[pc0.x0, pc0.z0, pc0.x1, pc0.z1]], 3.5) || res.some(function (h) { return q[0] > h.x0 - 3 && q[0] < h.x1 + 3 && q[1] > h.z0 - 3 && q[1] < h.z1 + 3; })) return; ptree(q[0], q[1], 6 + r() * 3, 2.4 + r()); });
      }
      if (done.length >= 2 && DET > 0 && r() < 0.7) {   // 空橋：兩棟在同一排、中間隔著空地才架
        var a = done[0].q, b = done[1].q, y = Math.min(done[0].top, done[1].top) * 0.55, zo0 = Math.max(a.z0, b.z0), zo1 = Math.min(a.z1, b.z1), xo0 = Math.max(a.x0, b.x0), xo1 = Math.min(a.x1, b.x1);
        if (y > 9 && zo1 - zo0 > 6 && b.x0 - a.x1 > 4) { pbox(a.x1, (zo0 + zo1) / 2 - 2, b.x0, (zo0 + zo1) / 2 + 2, y, y + 3.4, { st: ST.curtain, cl: CL.office, c: done[0].c, noMap: true }); pceil(a.x1, (zo0 + zo1) / 2 - 2, b.x0, (zo0 + zo1) / 2 + 2, y, shade(done[0].c, 0.75)); }
        else if (y > 9 && xo1 - xo0 > 6 && b.z0 - a.z1 > 4) { pbox((xo0 + xo1) / 2 - 2, a.z1, (xo0 + xo1) / 2 + 2, b.z0, y, y + 3.4, { st: ST.curtain, cl: CL.office, c: done[0].c, noMap: true }); pceil((xo0 + xo1) / 2 - 2, a.z1, (xo0 + xo1) / 2 + 2, b.z0, y, shade(done[0].c, 0.75)); }
      }
    };
    /* 海濱公園：沿著海的一長條——草坪和樹叢、一排椰子樹、紅色的自行車道、靠海的步道與欄杆，每隔一段有一座伸進海裡的觀景台 */
    ZG.baypark = function (z, P, r) {
      var n = Math.max(1, Math.round((P.x1 - P.x0) / 80)), i, zs = P.z1, x;
      for (i = 0; i < n; i++) { var a = P.x0 + (P.x1 - P.x0) * i / n, b = P.x0 + (P.x1 - P.x0) * (i + 1) / n; pslab(a, P.z0, b, P.z1, 0.15, shade(C.green, 1.0), m4(ST.grass, 0, 0, 0)); pquad(a, zs - 9, b, zs - 1.4, 0.17, C.plaza, m4(ST.pave, 0, 0, 0)); pquad(a, zs - 15.5, b, zs - 12, 0.17, [200, 130, 114], M0); }
      railing(P.x0 + 2, zs - 0.8, P.x1 - 2, zs - 0.8, 0.15);
      for (x = P.x0 + 10; x < P.x1 - 8; x += 14 + r() * 5) { ptree(x, zs - 10.4, 9.5 + r() * 2.5, 1.6); if (r() < 0.75) ptree(x + (r() - 0.5) * 8, P.z0 + 7 + r() * (zs - P.z0 - 30), 6.5 + r() * 3, 2.6 + r()); }
      for (x = P.x0 + 30; x < P.x1 - 20; x += 44) { plamp(x, zs - 4.6, 4.4, 1); if (Math.round(x / 44) % 2) bench(x + 9, zs - 3, true); }
      for (x = P.x0 + 220; x < P.x1 - 120; x += 430) {   // 觀景台
        pbox(x - 10, zs - 0.5, x + 10, zs + 15, -1.2, 0.2, { c: [202, 198, 190], noMap: true }); railing(x - 9.4, zs + 14.4, x + 9.4, zs + 14.4, 0.2); railing(x - 9.4, zs + 0.6, x - 9.4, zs + 14.4, 0.2); railing(x + 9.4, zs + 0.6, x + 9.4, zs + 14.4, 0.2);
        pbox(x - 6, zs + 4, x + 6, zs + 11, 3.3, 3.5, { c: [236, 236, 232], noMap: true }); [[-5.6, 4.4], [5.6, 4.4], [-5.6, 10.6], [5.6, 10.6]].forEach(function (q) { var w = wp(x + q[0], zs + q[1]); pole(w[0], w[1], 0.2, 3.3, 0.12, [200, 200, 200]); });
      }
      return null;
    };
    /* 蓮花山：城中心北邊的一座小山，草坡上滿是樹，一條之字形的路通到山頂的觀景平台（往南正對市民中心和高樓） */
    ZG.lianhua = function (z, P, r) {
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2 - 8, HH = 36, i;
      function fn(x, zz) { var dx = (x - cx) / 70, dz = (zz - cz) / 42; return Math.max(0, HH * Math.exp(-(dx * dx + dz * dz) / 2) - 1.2); }
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, shade(C.green, 1.0), m4(ST.grass, 0, 0, 0), shade(C.walk, 0.95));
      phill(fn, P.x0 + 4, P.z0 + 4, P.x1 - 4, P.z1 - 22, 7, shade(C.green, 0.98));
      var yt = 0.15 + fn(cx, cz), w = wp(cx, cz); lathe(w[0], w[1], [[12, yt - 2.2], [12, yt + 0.25], [0.05, yt + 0.25]], 20, PALC.marble, M0); ELEV.push(function (px, pz) { return Math.hypot(px - cx, pz - cz) < 12 ? yt + 0.1 : 0; });
      ppav(cx, cz - 5, yt + 0.25, 3.4, { n: 8, rc: TILE.teal, base: 0.5 });
      var up = [[cx, P.z1 - 12], [cx - 34, cz + 78], [cx + 30, cz + 52], [cx - 16, cz + 30], [cx, cz + 9]], paths = [[cx, cz + 9, cx + 6, cz + 9], [cx, cz + 9, cx - 6, cz + 9], [P.x0 + 14, P.z1 - 12, cx, P.z1 - 12], [cx, P.z1 - 12, P.x1 - 14, P.z1 - 12]];
      for (i = 0; i + 1 < up.length; i++) paths.push([up[i][0], up[i][1], up[i + 1][0], up[i + 1][1]]);
      pstrip(densify(up, 3), 2.8, C.path, null, 0.21, function (x, zz) { return Math.hypot(x - cx, zz - cz) < 12 ? yt + 0.1 - 0.15 : fn(x, zz); });
      for (i = 0; i < (DET > 0.5 ? 900 : DET > 0 ? 520 : 260); i++) { var x = P.x0 + 8 + r() * (P.x1 - P.x0 - 16), zz = P.z0 + 8 + r() * (P.z1 - P.z0 - 34); if (nearPath(x, zz, paths, 3.6) || Math.hypot(x - cx, zz - cz) < 15) continue; htree(x, zz, fn(x, zz), 6 + r() * 4, 2.3 + r() * 1.4, r() < 0.2 ? 'pine' : null); }
      treesAvoid({ x0: P.x0 + 6, z0: P.z1 - 20, x1: P.x1 - 6, z1: P.z1 - 5 }, 18, r, function (x, zz) { return nearPath(x, zz, paths, 4); }, null, 6, 9);
      return { pos: [cx, cz], top: yt + 8, hub: [cx, P.z1 - 12], spots: [[cx, cz + 9], [cx + 6, cz + 9], [cx - 6, cz + 9]], gates: [[cx, P.z1, cx, P.z1 - 12], [P.x0, P.z1 - 12, P.x0 + 14, P.z1 - 12], [P.x1, P.z1 - 12, P.x1 - 14, P.z1 - 12]], paths: paths };
    };
    /* 市民中心：一片像翅膀一樣中間低、兩翼拱起的大屋頂，底下中間一紅一黃兩座塔、兩翼是玻璃的辦公樓；北邊是書城和音樂廳，南邊是廣場 */
    ZG.civic = function (z, P, r) {
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2 - 6, L = 126, n = 28, i, RC = [188, 200, 214], hz = P.z1 - 14;
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, C.plaza, m4(ST.pave, 0, 0, 0));
      function ry(u) { return 15 + 9 * Math.sin(Math.PI * Math.min(1, Math.abs(u))) + 2.5 * Math.abs(u); }
      for (i = 0; i < n; i++) {
        var u0 = i / n * 2 - 1, u1 = (i + 1) / n * 2 - 1, xa = cx + u0 * L, xb = cx + u1 * L, ya = ry(u0), yb = ry(u1), A0 = wp(xa, cz - 24), A1 = wp(xa, cz + 24), B0 = wp(xb, cz - 24), B1 = wp(xb, cz + 24), dn = wallDir(cx, cz, 0, -1), ds = wallDir(cx, cz, 0, 1);
        M.qo([A0[0], ya, A0[1]], [A1[0], ya, A1[1]], [B1[0], yb, B1[1]], [B0[0], yb, B0[1]], RC, 0, 0, 1, 1, M0, 0, 1, 0);
        M.qo([A0[0], ya - 1, A0[1]], [A1[0], ya - 1, A1[1]], [B1[0], yb - 1, B1[1]], [B0[0], yb - 1, B0[1]], shade(RC, 0.72), 0, 0, 1, 1, M0, 0, -1, 0);
        M.qo([A0[0], ya - 1, A0[1]], [B0[0], yb - 1, B0[1]], [B0[0], yb, B0[1]], [A0[0], ya, A0[1]], shade(RC, 0.9), 0, 0, 1, 1, M0, dn[0], 0, dn[1]); M.qo([A1[0], ya - 1, A1[1]], [B1[0], yb - 1, B1[1]], [B1[0], yb, B1[1]], [A1[0], ya, A1[1]], shade(RC, 0.9), 0, 0, 1, 1, M0, ds[0], 0, ds[1]);
      }
      plathe(cx - 16, cz, [[9, 0.15], [9, 16.6]], 16, { c: [188, 86, 74], cl: CL.flood, map: true }); pbox(cx + 8, cz - 8, cx + 24, cz + 8, 0.15, 16.6, { c: [228, 198, 112], st: ST.office, cl: CL.office, seed: 3 });
      [-1, 1].forEach(function (s) { pbox(s > 0 ? cx + 34 : cx - 118, cz - 14, s > 0 ? cx + 118 : cx - 34, cz + 14, 0.15, 13, { st: ST.curtain, cl: CL.office, c: [202, 210, 216], seed: 5 + s }); pbox(s > 0 ? cx + 12 : cx - 110, P.z0 + 8, s > 0 ? cx + 110 : cx - 12, P.z0 + 38, 0.15, 11, { st: s > 0 ? ST.curtain : ST.shop, cl: s > 0 ? CL.office : CL.shop, c: s > 0 ? [206, 214, 220] : [226, 222, 212], seed: 8 + s, par: 1 }); });
      pdisc(cx, hz - 26, 12, 12, 0.18, shade(C.bank, 1.04), null, 20); pdisc(cx, hz - 26, 10.6, 10.6, 0.2, C.water, m4(ST.pond, 0, 0, 0), 20);
      var paths = [[cx - 70, hz - 8, cx, hz], [cx, hz, cx + 70, hz - 8]];
      for (i = 0; i < 9; i++) [-1, 1].forEach(function (s) { ptree(cx + s * (26 + i * 13), hz - 44, 7, 2.6); if (i % 3 === 0) plamp(cx + s * (22 + i * 13), hz - 12, 5, 1); });
      return { pos: [cx, cz], top: 30, hub: [cx, hz], spots: [[cx, hz], [cx - 70, hz - 8], [cx + 70, hz - 8]], gates: [[cx, P.z1, cx, hz], [P.x0, hz - 8, cx - 70, hz - 8], [P.x1, hz - 8, cx + 70, hz - 8]], paths: paths };
    };
    LM.pingan = function (P, r) {   // 平安金融中心：往上略收的方塔，頂上一座尖錐
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, H = 599 * hs, G = [178, 192, 204], n = 8, i;
      for (i = 0; i < n; i++) pfrust(cx, cz, 24 - i * 0.5, 24 - i * 0.5, 0.15 + H * 0.8 * i / n, 24 - (i + 1) * 0.5, 24 - (i + 1) * 0.5, 0.15 + H * 0.8 * (i + 1) / n, { st: ST.curtain, cl: CL.office, c: G, seed: 51, top: false, noMap: true });
      pfrust(cx, cz, 20, 20, 0.15 + H * 0.8, 6, 6, 0.15 + H * 0.93, { st: ST.curtain, cl: CL.office, c: shade(G, 1.05), seed: 52, noMap: true }); plathe(cx, cz, [[2.4, H * 0.93], [0.4, H]], 6, { c: [206, 210, 214] }); pglow(cx, cz, H, [232, 120, 110], 9, 5);
      if (DET > 0) [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) { pbeam(cx + q[0] * 24.2, 0.15, cz + q[1] * 24.2, cx + q[0] * 20.2, 0.15 + H * 0.8, cz + q[1] * 20.2, 1.6, [214, 216, 218]); });
      mapBox(cx - 24, cz - 24, cx + 24, cz + 24, H * 0.8); return { pos: [cx, cz], top: H };
    };
    LM.kk100 = function (P, r) {   // 京基 100：一片薄薄的板樓，頂端收成圓弧
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, H = 441.8 * hs, G = [172, 192, 208], i;
      pbox(cx - 20, cz - 12, cx + 20, cz + 12, 0.15, 0.15 + H * 0.88, { st: ST.curtain, cl: CL.office, c: G, seed: 53, noMap: true });
      for (i = 0; i < 5; i++) pfrust(cx, cz, 20, 12 * Math.cos(i / 5 * 1.45), 0.15 + H * (0.88 + 0.12 * Math.sin(i / 5 * 1.5708)), 20, 12 * Math.cos((i + 1) / 5 * 1.45), 0.15 + H * (0.88 + 0.12 * Math.sin((i + 1) / 5 * 1.5708)), { st: ST.curtain, cl: CL.office, c: G, seed: 54, top: i === 4, noMap: true });
      mapBox(cx - 20, cz - 12, cx + 20, cz + 12, H); return { pos: [cx, cz], top: H };
    };
    LM.diwang = function (P, r) {   // 地王大廈：綠色玻璃的板樓，兩端各一座圓筒，頂上一對桅杆
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, HR = 325 * hs, H = 384 * hs, G = [150, 188, 172];
      pbox(cx - 16, cz - 9, cx + 16, cz + 9, 0.15, 0.15 + HR, { st: ST.curtain, cl: CL.office, c: G, seed: 55, noMap: true });
      [-1, 1].forEach(function (s) { plathe(cx + s * 16, cz, [[8, 0.15], [8, HR + 6], [0.05, HR + 8]], 14, { st: ST.curtain, cl: CL.office, c: shade(G, 1.04) }); plathe(cx + s * 16, cz, [[1.1, HR + 8], [0.3, H]], 6, { c: [214, 216, 218] }); });
      mapBox(cx - 24, cz - 9, cx + 24, cz + 9, HR); return { pos: [cx, cz], top: H };
    };
    LM.chunsun = function (P, r) {   // 春筍：像一支筍的圓塔，往上慢慢收成尖
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, H = 392.5 * hs, prof = [[20, 0], [21.5, 0.25], [19.5, 0.6], [13, 0.84], [4, 0.96], [0.3, 1]].map(function (q) { return [q[0], 0.15 + H * q[1]]; }), i;
      plathe(cx, cz, prof, 24, { st: ST.curtain, cl: CL.office, c: [190, 202, 208], seed: 56 });
      if (DET > 0) for (i = 0; i < 12; i++) { var a = i / 12 * TAU, k; for (k = 0; k + 1 < prof.length; k++) pbeam(cx + Math.cos(a) * (prof[k][0] + 0.3), prof[k][1], cz + Math.sin(a) * (prof[k][0] + 0.3), cx + Math.cos(a) * (prof[k + 1][0] + 0.3), prof[k + 1][1], cz + Math.sin(a) * (prof[k + 1][0] + 0.3), 0.7, [226, 228, 230]); }
      mapBox(cx - 20, cz - 20, cx + 20, cz + 20, H * 0.8); return { pos: [cx, cz], top: H };
    };
    LM.tencent = function (P, r) {   // 濱海雙塔：一高一矮兩棟樓，中間三道空中連廊
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, HA = 248 * hs, HB = 194 * hs, G = [168, 186, 200];
      pbox(cx - 28, cz - 14, cx - 6, cz + 14, 0.15, 0.15 + HA, { st: ST.curtain, cl: CL.office, c: G, seed: 57, par: 1 }); pbox(cx + 6, cz - 14, cx + 28, cz + 14, 0.15, 0.15 + HB, { st: ST.curtain, cl: CL.office, c: G, seed: 58, par: 1 });
      [0.1, 0.42, 0.7].forEach(function (t, j) { var y = 0.15 + HB * t; pbox(cx - 6, cz - 9, cx + 6, cz + 9, y, y + 11, { st: ST.curtain, cl: CL.office, c: [[196, 150, 110], [150, 176, 150], [150, 170, 200]][j], seed: 59 + j, noMap: true }); pceil(cx - 6, cz - 9, cx + 6, cz + 9, y, shade(G, 0.7)); });
      return { pos: [cx, cz], top: HA };
    };
    LM.mingwah = function (P, r) {   // 海上世界：一艘停在水池裡的白色郵輪，四周是廣場
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, WH = [236, 236, 232], i;
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, C.plaza, m4(ST.pave, 0, 0, 0)); pdisc(cx, cz, 54, 20, 0.18, shade(C.bank, 1.04), null, 24); pdisc(cx, cz, 52, 18, 0.2, C.water, m4(ST.pond, 0, 0, 0), 24);
      prism([[cx - 45, cz], [cx - 32, cz - 7], [cx + 38, cz - 7], [cx + 45, cz - 4], [cx + 45, cz + 4], [cx + 38, cz + 7], [cx - 32, cz + 7]].map(function (q) { return wp(q[0], q[1]); }), 0.2, 6, WH, M0, [206, 202, 194], M0, 99, 99);
      pbox(cx - 24, cz - 5.4, cx + 28, cz + 5.4, 6, 11, { st: ST.office, cl: CL.shop, c: WH, seed: 61, noMap: true, fh: 2.5, bay: 2.2 }); pbox(cx - 12, cz - 4.4, cx + 14, cz + 4.4, 11, 13.6, { st: ST.office, cl: CL.shop, c: WH, seed: 62, noMap: true, fh: 2.6, bay: 2.2 });
      plathe(cx + 2, cz, [[2.4, 13.6], [2, 19.5], [0.05, 19.7]], 10, { c: [198, 92, 80] }); plathe(cx - 30, cz, [[0.25, 6], [0.12, 16]], 5, { c: [220, 220, 220] });
      mapBox(cx - 45, cz - 7, cx + 45, cz + 7, 11);
      for (i = 0; i < 10; i++) { var a = i / 10 * TAU; ptree(cx + Math.cos(a) * 60, cz + Math.sin(a) * 38, 7.5, 2.4); if (i % 2) plamp(cx + Math.cos(a + 0.3) * 58, cz + Math.sin(a + 0.3) * 30, 4.4, 1); }
      return { pos: [cx, cz], top: 20 };
    };
    LM.expo = function (P, r) {   // 會展中心：一座拱頂的大展館
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2;
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, C.plaza, m4(ST.pave, 0, 0, 0)); pbox(P.x0 + 8, P.z0 + 14, P.x1 - 8, P.z1 - 14, 0.15, 15, { st: ST.curtain, cl: CL.office, c: [208, 216, 222], seed: 63, roof: 'gable', rc: [178, 188, 198], rise: 8 });
      return { pos: [cx, cz], top: 24 };
    };
    // ====================================================================
    // 北京的分區（座標寫死在平面座標上，對應 wander-data.js beijing.zones 的矩形）
    // ====================================================================
    function treesAvoid(a, n, r, avoid, kind, hmin, hmax) { for (var i = 0, k = 0; i < n && k < n * 5; k++) { var x = a.x0 + 2 + r() * (a.x1 - a.x0 - 4), z = a.z0 + 2 + r() * (a.z1 - a.z0 - 4); if (avoid(x, z)) continue; ptree(x, z, hmin + r() * (hmax - hmin), 2.1 + r() * 1.6, typeof kind === 'function' ? kind(r) : kind); i++; } }
    function segDist(x, z, q) { var dx = q[2] - q[0], dz = q[3] - q[1], l2 = dx * dx + dz * dz || 1, t = clamp(((x - q[0]) * dx + (z - q[1]) * dz) / l2, 0, 1); return Math.hypot(x - q[0] - dx * t, z - q[1] - dz * t); }
    function nearPath(x, z, paths, d) { for (var i = 0; i < paths.length; i++) if (segDist(x, z, paths[i]) < d) return true; return false; }
    function inRects(x, z, rects, pad) { for (var i = 0; i < rects.length; i++) { var q = rects[i]; if (x > q[0] - pad && x < q[2] + pad && z > q[1] - pad && z < q[3] + pad) return true; } return false; }
    function inEll(x, z, e, pad) { var dx = x - e[0], dz = z - e[1], rot = e[4] || 0, lx = dx * Math.cos(rot) + dz * Math.sin(rot), lz = -dx * Math.sin(rot) + dz * Math.cos(rot); lx /= e[2] + pad; lz /= e[3] + pad; return lx * lx + lz * lz < 1; }
    /* 湖面上的小東西：冬天結冰時是冰車（幾張彩色的小冰椅），其他季節是帶篷的小木船。e＝湖的橢圓 [cx, cz, rx, rz, rot] */
    function lakeProps(e, n, r, skip) {
      if (DET <= 0.5) return;
      for (var i = 0, k = 0; i < n && k < n * 8; k++) {
        var a = r() * TAU, d = 0.25 + r() * 0.5, lx = Math.cos(a) * e[2] * d, lz = Math.sin(a) * e[3] * d, rot = e[4] || 0, x = e[0] + lx * Math.cos(rot) - lz * Math.sin(rot), z = e[1] + lx * Math.sin(rot) + lz * Math.cos(rot);
        if (skip && skip(x, z)) continue; i++;
        if (ICE) pbox(x - 0.3, z - 0.45, x + 0.3, z + 0.45, 0.2, 0.55, { c: [[196, 92, 84], [92, 128, 176], [222, 190, 96], [112, 160, 128]][i % 4], noMap: true });
        else { var ax = r() < 0.5; pbox(x - (ax ? 2 : 0.8), z - (ax ? 0.8 : 2), x + (ax ? 2 : 0.8), z + (ax ? 0.8 : 2), 0.2, 0.62, { c: [150, 114, 86], noMap: true }); pbox(x - (ax ? 1.2 : 0.7), z - (ax ? 0.7 : 1.2), x + (ax ? 1.2 : 0.7), z + (ax ? 0.7 : 1.2), 1.55, 1.68, { c: i % 2 ? [226, 214, 190] : [186, 96, 84], noMap: true }); }
      }
    }
    function rimBox(x0, z0, x1, z1) { pbox(x0, z0, x1, z1, 0.15, 0.95, { c: PALC.marble, noMap: true }); }
    function pathStrips(paths, w, c) { paths.forEach(function (q) { pstrip([[q[0], q[1]], [q[2], q[3]]], w, c || C.path, null, 0.18); }); }

    /* 故宮＋天安門。由南到北：金水橋、天安門、午門（凹字形城台、五鳳樓）、內金水河、太和門、三層台基上的太和殿／中和殿／保和殿、乾清門、
       後三宮、御花園、神武門；四周是護城河（筒子河）、城牆和四座角樓，兩側是一格一格紅牆圍起來的宮院。端門省略了。
       人走的線全在地面：從天安門的門洞進去，繞過太和門，沿三大殿台基的西側往北，穿過乾清門西邊的門，走後三宮西側的夾道，進御花園，從神武門出去 */
    ZG.palace = function (z, P, r) {
      var i, k, GT = TILE.gold, WH = 7.2, WT = 6, hT = 0.15 + 5.7, paths;
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, shade(C.plaza, 0.925), m4(ST.pave, 0, 0, 0));
      // 筒子河：北、西、東三面相連，南面兩段到午門的雙闕為止；岸邊一圈石欄，三座門前各一座石橋
      [[-285, -448, 285, -420], [-285, -420, -257, 190], [257, -420, 285, 190], [-257, 164, -66, 190], [66, 164, 257, 190]].forEach(function (q) { pquad(q[0], q[1], q[2], q[3], 0.2, WATC, WATM); });
      [[-285.6, -448.6, -7, -448], [7, -448.6, 285.6, -448], [-285.6, -448, -285, 70], [-285.6, 90, -285, 190.6], [285, -448, 285.6, 70], [285, 90, 285.6, 190.6], [-285.6, 190, -66, 190.6], [66, 190, 285.6, 190.6], [-66.6, 164, -66, 190], [66, 164, 66.6, 190],
        [-257, -420, -7, -419.4], [7, -420, 257, -419.4], [-257, -419.4, -256.4, 70], [-257, 90, -256.4, 164], [256.4, -419.4, 257, 70], [256.4, 90, 257, 164], [-257, 163.4, -66, 164], [66, 163.4, 257, 164]].forEach(function (q) { rimBox(q[0], q[1], q[2], q[3]); });
      pbox(-7, -448.6, 7, -419.4, 0.15, 0.27, { c: PALC.marble, noMap: true }); [-1, 1].forEach(function (s) { rimBox(s * 7 - 0.3, -448.6, s * 7 + 0.3, -419.4); pbox(s > 0 ? 256.4 : -285.6, 70, s > 0 ? 285.6 : -256.4, 90, 0.15, 0.27, { c: PALC.marble, noMap: true }); rimBox(s > 0 ? 256.4 : -285.6, 69.7, s > 0 ? 285.6 : -256.4, 70.3); rimBox(s > 0 ? 256.4 : -285.6, 89.7, s > 0 ? 285.6 : -256.4, 90.3); });
      for (k = -436; k < 184; k += 17) { if (k > 60 && k < 100) continue; ptree(-289, k, 7.5, 2.7); ptree(289, k + 6, 7.5, 2.7); if ((k + 436) % 51 === 0) { plamp(-287.6, k + 9, 4.2, 1); plamp(287.6, k + 14, 4.2, 1); } }
      // 城牆、角樓、四座門
      pwall(-249, -406, -22, -406, WH, WT); pwall(22, -406, 249, -406, WH, WT); pwall(-249, 153, -62, 153, WH, WT); pwall(62, 153, 249, 153, WH, WT);
      [-1, 1].forEach(function (s) { pwall(s * 246, -403, s * 246, 58, WH, WT); pwall(s * 246, 102, s * 246, 150, WH, WT); ptower(s * 246, -406, 0.15 + WH); ptower(s * 246, 153, 0.15 + WH); });
      pgate(0, -406, 22, 10, 8.4, { hall: { hw: 16, hd: 7, h: 5.6, dbl: true, face: 'n' }, arches: [-11, 11] });                                    // 神武門
      [-1, 1].forEach(function (s) { pgate(s * 246, 80, 10, 22, 8.2, { ax: 'x', hall: { hw: 7, hd: 16, h: 5.2, dbl: true }, arches: [-11, 11] }); });   // 西華門、東華門
      pgate(0, 153, 62, 13, 9, { hall: { hw: 30, hd: 9, h: 7.4, dbl: true, bay: 6.6 }, arches: [-17, 17, -34, 34] });                         // 午門正樓
      [-1, 1].forEach(function (s) {
        pbox(s > 0 ? 38 : -62, 166, s > 0 ? 62 : -38, 204, 0.15, 9.15, { st: ST.redwall, c: PALC.red, cl: CL.flood, fh: 9, cr: [150, 150, 146] });
        phall(s * 50 - 5.5, 154.5, s * 50 + 5.5, 165.5, 9.15, { h: 5.2, dbl: true, noMap: true, ov: 1.6 }); phall(s * 50 - 5.5, 191.5, s * 50 + 5.5, 202.5, 9.15, { h: 5.2, dbl: true, noMap: true, ov: 1.6 });
        phall(s * 50 - 4, 166.5, s * 50 + 4, 190.5, 9.15, { h: 3.2, gab: true, noMap: true, ov: 1.2 });
      });
      // 天安門：城台、城樓、兩側紅牆；門前的外金水河、五座金水橋、一對華表
      pgate(0, 238, 48, 12, 8.6, { hall: { hw: 33, hd: 8.5, h: 7.6, dbl: true, gab: true, bay: 6 }, arches: [-11.5, 11.5, -23, 23], pass: 3.8 });
      [-1, 1].forEach(function (s) { pwall(s * 48, 238, s * 289, 238, 6, 2.4, { cap: GT }); });
      pquad(-210, 258, 210, 265, 0.2, WATC, WATM); rimBox(-210, 257.4, -28, 258); rimBox(28, 257.4, 210, 258); rimBox(-210, 265, -28, 265.6); rimBox(28, 265, 210, 265.6);
      [0, -12, 12, -24, 24].forEach(function (x, j) { var w = j ? 2.4 : 3.6; pbox(x - w, 256.6, x + w, 266.4, 0.15, 0.27, { c: PALC.marble, noMap: true }); rimBox(x - w - 0.3, 256.6, x - w, 266.4); rimBox(x + w, 256.6, x + w + 0.3, 266.4); });
      [-1, 1].forEach(function (s) { plathe(s * 34, 272, [[1.1, 0.15], [1.1, 0.9], [0.5, 0.9], [0.42, 7.4], [0.7, 7.5], [0.7, 7.9], [0.05, 8.3]], 8, { c: [232, 230, 222] }); pbox(s * 34 - 1.5, 271.8, s * 34 + 1.5, 272.2, 6.3, 6.8, { c: [232, 230, 222], noMap: true }); for (var q = 0; q < 6; q++) plamp(s * (62 + q * 38), 277, 5, 1); });
      // 天安門後面兩側：西邊社稷壇、東邊太廟，柏樹林
      pbox(-181, 201, -159, 223, 0.15, 1.3, { st: ST.marble, c: PALC.marble, cr: [206, 188, 150], noMap: true }); mapBox(-181, 201, -159, 223, 2.6);
      phall(142, 204, 198, 220, 0.15, { h: 6.2, dbl: true, base: [2.6, 1.3] });
      treesAvoid({ x0: -284, z0: 194, x1: 284, z1: 234 }, 70, r, function (x, zz) { return Math.abs(x) < 70 || inRects(x, zz, [[-181, 201, -159, 223], [139, 201, 201, 223]], 5); }, 'pine', 6, 9);
      // 內金水河（一張弓的弧）與五座石橋；太和門
      var arc = []; for (i = -8; i <= 8; i++) arc.push([i * 11, 116 - 10 * (i / 10) * (i / 10)]);
      pstrip(arc, 6, WATC, WATM, 0.2);
      [0, -9, 9, -19, 19].forEach(function (x, j) { var zc = 116 - 10 * (x / 110) * (x / 110), w = j ? 2 : 2.8; pbox(x - w, zc - 4.6, x + w, zc + 4.6, 0.15, 0.27, { c: PALC.marble, noMap: true }); rimBox(x - w - 0.3, zc - 4.6, x - w, zc + 4.6); rimBox(x + w, zc - 4.6, x + w + 0.3, zc + 4.6); });
      phall(-28, 68, 28, 86, 0.15, { h: 6.4, dbl: true, gab: true, base: [5, 1.8], bay: 6, porch: 'ns', pd: 3 });
      [-1, 1].forEach(function (s) { phall(s * 46 - 7, 73, s * 46 + 7, 81, 0.15, { h: 4.2, gab: true, open: true, noMap: true, bay: 4.6, ov: 1.5 }); });   // 昭德門、貞度門：敞開的門樓，人從中間穿過去
      // 三層漢白玉台基（「土」字形，三塊不重疊）、南北兩面的御路斜坡、三大殿
      var TR = [[-56, -42, 56, 24, 1, 1], [-30, -86, 30, -42, -1, -1], [-44, -130, 44, -86, 1, 1]];
      for (k = 0; k < 3; k++) TR.forEach(function (q) { var g = (2 - k) * 3; pbox(q[0] - g, q[1] - g * q[4], q[2] + g, q[3] + g * q[5], 0.15 + k * 1.9, 0.15 + (k + 1) * 1.9, { st: ST.marble, c: PALC.marble, cr: PALC.marbleTop, fh: 1.9, bay: 2.4, noMap: true }); });
      mapBox(-62, -48, 62, 30, hT); mapBox(-36, -86, 36, -42, hT); mapBox(-50, -136, 50, -86, hT);
      pramp(-9, 24, 9, 39, hT, 0.15, PALC.marbleTop); pramp(-9, -130, 9, -145, hT, 0.15, PALC.marbleTop); mapBox(-9, 30, 9, 39, 2.6); mapBox(-9, -145, 9, -136, 2.6);
      phall(-32, -32, 32, -4, hT, { h: 9.2, dbl: true, bay: 5.4, mapY0: 0.15, porch: 's', pd: 3.4 });           // 太和殿
      phall(-9, -73, 9, -55, hT, { h: 5, ov: 2.2, mapY0: 0.15, bay: 3.6, porch: 'nsew', pd: 2.2 });               // 中和殿
      phall(-24, -120, 24, -98, hT, { h: 7.4, dbl: true, gab: true, mapY0: 0.15, bay: 5.4, porch: 's', pd: 3 });   // 保和殿
      // 太和殿廣場四面合圍：兩側的廊廡（朝廣場的一面是柱廊）、體仁閣／弘義閣、四角崇樓；南面太和門兩旁的牆，北面保和殿後的牆與後左門、後右門；
      // 午門到太和門之間兩側也是廊廡，中間各一座門（協和門、熙和門）
      [-1, 1].forEach(function (s) {
        var X = s * 88, fc = s > 0 ? 'w' : 'e', GA = { h: 3.6, gab: true, base: [0.8, 0.6], ov: 1.4, porch: fc, bay: 4.2, pd: 2.2, noPlq: true }, CT = { h: 5.4, dbl: true, base: [0.8, 0.6], ov: 1.5, noPlq: true };
        [[-124, -90], [-86, -42], [-38, 0], [24, 58], [87, 110], [130, 149]].forEach(function (q) { phall(X - 4, q[0], X + 4, q[1], 0.15, GA); });
        phall(X - 6.5, 2, X + 6.5, 22, 0.15, { h: 7, dbl: true, base: [1, 0.9], face: fc });
        phall(X - 5.5, 112, X + 5.5, 128, 0.15, { h: 5, gab: true, base: [1, 0.8], face: fc });
        phall(X - 5, 61, X + 5, 71, 0.15, CT); phall(X - 5, -138, X + 5, -128, 0.15, CT);
        pwall(s * 33, 77, s * 39, 77, 5, 1.2, { cap: GT }); pwall(s * 53, 77, s * 83, 77, 5, 1.2, { cap: GT });
        pwall(s * 50, -139, s * 60, -139, 4.4, 1.2, { cap: GT }); pwall(s * 70, -139, s * 83, -139, 4.4, 1.2, { cap: GT });
        phall(s * 65 - 5, -143, s * 65 + 5, -135, 0.15, { h: 4, gab: true, open: true, noMap: true, bay: 3.2, ov: 1.4 });
      });
      // 乾清門與隔開前朝、內廷的那道牆（兩邊各開一個門）；後三宮在一層台基上
      phall(-16, -170, 16, -156, 0.15, { h: 5, gab: true, base: [3, 1.2], porch: 'ns', pd: 2.4 });
      [[-243, -55], [-45, -19], [19, 45], [55, 243]].forEach(function (q) { pwall(q[0], -163, q[1], -163, 4.2, 1.2, { cap: GT }); });
      pbox(-30, -292, 30, -182, 0.15, 1.75, { st: ST.marble, c: PALC.marble, cr: PALC.marbleTop, fh: 1.6, bay: 2.4, noMap: true }); mapBox(-30, -292, 30, -182, 2.6);
      phall(-24, -214, 24, -194, 1.75, { h: 6.6, dbl: true, mapY0: 0.15, bay: 5.4, porch: 's', pd: 2.8 });       // 乾清宮
      phall(-8, -241, 8, -225, 1.75, { h: 4.2, mapY0: 0.15 });                             // 交泰殿
      phall(-22, -284, 22, -266, 1.75, { h: 6, dbl: true, gab: true, mapY0: 0.15, bay: 5 });   // 坤寧宮
      [[-243, -41], [-33, -8], [8, 33], [41, 243]].forEach(function (q) { pwall(q[0], -300, q[1], -300, 3.8, 1, { cap: GT }); });
      phall(-8, -304, 8, -296, 0.15, { h: 3.6, gab: true, ov: 1.3 });                       // 坤寧門
      // 御花園：欽安殿、千秋亭與萬春亭、浮碧亭與澄瑞亭、堆秀山上的御景亭，松柏
      phall(-12, -356, 12, -340, 0.15, { h: 5, dbl: true, base: [3, 1.2] });
      [-1, 1].forEach(function (s) { ppav(s * 62, -346, 0.15, 5, { n: 16, tiers: 2, base: 0.8 }); ppav(s * 62, -378, 0.15, 3.8, { n: 4, base: 0.6 }); });
      plathe(46, -386, [[8.5, 0.15], [7.2, 3], [5.2, 6], [3.4, 7.8], [0.05, 8.2]], 7, { c: [150, 150, 146], map: true }); ppav(46, -386, 7.9, 2.5, { n: 4, map: false });
      if (DET > 0.5) {   // 陳設：中軸線上的御路、太和殿前的銅缸與香爐、日晷與嘉量、幾對獅子
        [[190, 222], [92, 111], [121, 138], [39, 63], [-156, -145], [-420, -436]].forEach(function (q) { var za = Math.min(q[0], q[1]), zb = Math.max(q[0], q[1]); pquad(-1.8, za, 1.8, zb, 0.172, [206, 202, 192], m4(ST.pave, 0, 0, 0)); [-1, 1].forEach(function (sd) { pquad(sd * 4.4 - 0.5, za, sd * 4.4 + 0.5, zb, 0.172, [200, 197, 188], m4(ST.pave, 0, 0, 0)); }); });   // 御路：中間一道寬石板，兩旁各一道細石條
        [-30, -10, 10, 30, 50].forEach(function (zz) { [-68, 68].forEach(function (x) { plathe(x, zz, [[0.75, 0.15], [1, 0.75], [0.95, 1.15], [0.8, 1.2]], 8, { c: [124, 110, 86] }); }); });
        [[-20, 15], [20, 15], [-12, 19], [12, 19]].forEach(function (q) { plathe(q[0], q[1], [[0.5, hT], [0.7, hT + 0.8], [0.4, hT + 1.2], [0.6, hT + 1.5], [0.05, hT + 2.1]], 8, { c: [124, 110, 86] }); });
        ppav(-42, 8, hT, 1.2, { n: 4, h: 1.5, map: false }); ppav(42, 8, hT, 1.2, { n: 4, h: 1.5, map: false });
        [[18, 96], [12, -150.5], [9.5, 273.5]].forEach(function (q) { [-1, 1].forEach(function (sd) { pbox(sd * q[0] - 0.8, q[1] - 1.1, sd * q[0] + 0.8, q[1] + 1.1, 0.15, 1.4, { c: PALC.marble, noMap: true }); plathe(sd * q[0], q[1], [[0.7, 1.4], [0.85, 2.1], [0.55, 2.9], [0.05, 3.15]], 7, { c: [150, 136, 106] }); }); });
      }
      paths = [[0, 270, 0, 222], [0, 222, 0, 178], [0, 178, 0, 132], [0, 132, 0, 100], [0, 100, -46, 100], [-46, 100, -46, 60], [-46, 60, 0, 46], [0, 46, -65, 46], [-65, 46, -65, -150], [-65, -150, -50, -150], [-50, -150, 0, -150],
        [-50, -150, -50, -176], [-50, -176, -37, -184], [-37, -184, -37, -306], [-37, -306, -22, -322], [-22, -322, -22, -376], [-22, -376, 0, -392], [0, -392, 0, -436]];
      treesAvoid({ x0: -84, z0: -398, x1: 84, z1: -304 }, 34, r, function (x, zz) { return nearPath(x, zz, paths, 4) || inRects(x, zz, [[-15, -359, 15, -337], [-68, -352, -56, -340], [56, -352, 68, -340], [-66, -382, -58, -374], [58, -382, 66, -374], [37, -395, 55, -377], [-12, -402, 12, -394]], 4); }, 'pine', 6, 9);
      // 兩側的宮院：東西六宮、寧壽宮一帶、乾東西五所、前朝兩側的文華殿／武英殿（各區之間留紅牆夾道）
      function fill(x0, z0, x1, z1, cols, rows, o) { var gw = 6, w = (x1 - x0 - (cols - 1) * gw) / cols, d = (z1 - z0 - (rows - 1) * gw) / rows; for (var a = 0; a < cols; a++) for (var b = 0; b < rows; b++) pcomp(x0 + a * (w + gw), z0 + b * (d + gw), x0 + a * (w + gw) + w, z0 + b * (d + gw) + d, r, o); }
      [-1, 1].forEach(function (s) {
        function X(a, b) { return s > 0 ? [a, b] : [-b, -a]; }
        var q = X(44, 170); fill(q[0], -292, q[1], -182, 3, 2);
        q = X(180, 236); fill(q[0], -394, q[1], -172, 1, 4, { tall: s > 0 });
        q = X(70, 170); fill(q[0], -394, q[1], -308, 2, 1);
        q = X(100, 236); fill(q[0], -150, q[1], -62, 2, 1);
        q = X(100, 236); fill(q[0], -52, q[1], 18, 2, 1, { rc: s > 0 ? TILE.green : GT });
        q = X(100, 228); fill(q[0], 28, q[1], 128, 2, 1, { tall: true });
      });
      for (k = -390; k < 140; k += 22) { ptree(-253, k, 6.5, 2.3, 'pine'); ptree(253, k + 9, 6.5, 2.3, 'pine'); }
      return { pos: [0, 46], top: 27, hub: [0, 46], spots: [[0, 46], [0, -150], [0, -392]], gates: [[0, P.z1, 0, 270], [0, P.z0, 0, -436]], paths: paths };
    };

    /* 景山：東西一字排開的五座山峰、五座亭子，中間最高的萬春亭正對故宮。山是一片照高度函式鋪的草坡，人沿著之字形的小路走上去 */
    ZG.jingshan = function (z, P, r) {
      var PK = [[-150, 15], [-75, 20], [0, 30], [75, 20], [150, 15]], zc = -572, GT = TILE.gold, i;
      function fn(x, zz) { var h = 0; for (var k = 0; k < 5; k++) { var dx = (x - PK[k][0]) / 42, dz = (zz - zc) / 25; h += PK[k][1] * Math.exp(-(dx * dx + dz * dz) / 2); } return Math.max(0, h - 0.7); }
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, shade(C.green, 1.0), m4(ST.grass, 0, 0, 0), shade(C.walk, 0.95));
      pquad(P.x0, -500, P.x1, P.z1, 0.17, C.plaza, m4(ST.pave, 0, 0, 0));
      phill(fn, -286, -644, 286, -500, 6, shade(C.green, 0.98));
      var zs = P.z1 - 3.2, zn = P.z0 + 3.2;   // 牆退進來三公尺多：外面那一條是人行道
      pwall(P.x0 + 2.8, zs, -9, zs, 3.4, 0.8, { cap: GT }); pwall(9, zs, P.x1 - 2.8, zs, 3.4, 0.8, { cap: GT }); pwall(P.x0 + 2.8, zn, P.x1 - 2.8, zn, 3.4, 0.8, { cap: GT });
      [-1, 1].forEach(function (s) { var x = s > 0 ? P.x1 - 3.2 : P.x0 + 3.2; pwall(x, zn, x, -489, 3.4, 0.8, { cap: GT }); pwall(x, -475, x, zs, 3.4, 0.8, { cap: GT }); });
      phall(-13, -508, 13, -496, 0.15, { h: 5.6, dbl: true, base: [2, 1.2] });      // 綺望樓
      ppav(0, zc, 0.15 + fn(0, zc) - 0.5, 6.2, { n: 4, tiers: 3, h: 3.6, base: 0.9 });
      [-1, 1].forEach(function (s) { ppav(s * 75, zc, 0.15 + fn(s * 75, zc) - 0.4, 4.4, { n: 8, tiers: 2, rc: TILE.green, base: 0.7 }); ppav(s * 150, zc, 0.15 + fn(s * 150, zc) - 0.4, 4, { n: 16, tiers: 2, rc: TILE.blue, base: 0.7 }); });
      var up = [[0, -478], [-24, -486], [-24, -514], [-44, -536], [-14, -552], [0, -561.5]], paths = [[-280, -482, 0, -478], [0, -478, 280, -482], [0, -561.5, 6, -561.5], [0, -561.5, -6, -561.5]];
      for (i = 0; i + 1 < up.length; i++) paths.push([up[i][0], up[i][1], up[i + 1][0], up[i + 1][1]]);
      pstrip(densify(up, 3), 2.6, C.path, null, 0.21, fn);
      for (i = 0; i < (DET > 0.5 ? 760 : 420); i++) { var x = -278 + r() * 556, zz = -635 + r() * 131, h = fn(x, zz); if (nearPath(x, zz, paths, 3.6) || PK.some(function (p) { return Math.hypot(x - p[0], zz - zc) < (p[0] ? 8.5 : 11); }) || inRects(x, zz, [[-15, -510, 15, -494]], 4)) continue; htree(x, zz, h, 6 + r() * 4, 2.2 + r() * 1.4, r() < 0.42 ? 'pine' : null); }
      treesAvoid({ x0: P.x0 + 6, z0: -498, x1: P.x1 - 6, z1: P.z1 - 6 }, 26, r, function (x, zz) { return nearPath(x, zz, paths, 5) || inRects(x, zz, [[-15, -510, 15, -494]], 5); }, null, 6, 9);
      [[-12, -474], [12, -474], [-60, -480], [60, -480], [-140, -481], [140, -481], [-220, -482], [220, -482]].forEach(function (q) { plamp(q[0], q[1], 4.2, 1); });
      return { pos: [0, zc], top: fn(0, zc) + 15, hub: [0, -478], spots: [[0, -561.5], [6, -561.5], [-6, -561.5]], gates: [[0, P.z1, 0, -478], [P.x0, -482, -280, -482], [P.x1, -482, 280, -482]], paths: paths };
    };

    /* 北海公園：大湖、瓊華島與島頂的白塔、通往島上的永安橋、北岸的五龍亭。東岸一條沿湖的步道 */
    ZG.beihai = function (z, P, r) {
      var IX = -425, IZ = -330, L1 = [-470, -480, 124, 150], L2 = [-432, -318, 96, 72], IS = [IX, IZ, 50, 44], i, y0;
      function fn(x, zz) { var dx = (x - IX) / 20, dz = (zz - (IZ - 4)) / 18; return Math.max(0, 17 * Math.exp(-(dx * dx + dz * dz) / 2) - 1); }
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, shade(C.green, 1.0), m4(ST.grass, 0, 0, 0), shade(C.walk, 0.95));
      pdisc(L1[0], L1[1], L1[2] + 1.4, L1[3] + 1.4, 0.18, C.path, null, 30); pdisc(L2[0], L2[1], L2[2] + 1.4, L2[3] + 1.4, 0.181, C.path, null, 26);
      pdisc(L1[0], L1[1], L1[2], L1[3], 0.2, WATC, WATM, 30); pdisc(L2[0], L2[1], L2[2], L2[3], 0.202, WATC, WATM, 26);
      pdisc(IX, IZ, IS[2], IS[3], 0.24, shade(C.green, 0.98), m4(ST.grass, 0, 0, 0), 22);
      phill(fn, IX - 62, IZ - 62, IX + 62, IZ + 54, 5, shade(C.green, 0.98));
      // 白塔：方台、覆缽形塔身、十三天、鎏金塔剎
      y0 = 0.15 + fn(IX, IZ - 4) - 0.8; var dw = wp(IX, IZ - 4), F = frameAt(IX, IZ - 4), WHT = [234, 232, 226], K = 1.3;
      wbox(dw[0], dw[1], F.ca, F.sa, 6.6 * K, 6.6 * K, y0, y0 + 2.4 * K, 0, WHT, m4(ST.marble, 0, CL.flood, 0), WHT, M0, 2.4, 2.4 * K);
      lathe(dw[0], dw[1], [[5.4, 2.4], [6.1, 4], [5.7, 7], [3.9, 9.2], [2.3, 9.8], [2, 10], [1, 16], [2.1, 16.1], [2.1, 16.5], [0.45, 16.7]].map(function (q) { return [q[0] * K, y0 + q[1] * K]; }), 14, WHT, m4(0, 0, CL.flood, 0));
      lathe(dw[0], dw[1], [[0.45, 16.7], [0.6, 17.6], [0.05, 18.8]].map(function (q) { return [q[0] * K, y0 + q[1] * K]; }), 6, [216, 184, 104], M0); boxes.push(dw[0], dw[1], F.ca, F.sa, 6.6 * K, 6.6 * K, y0 + 16 * K, 0.15, 0);
      phall(IX - 9, IZ + 15, IX + 9, IZ + 23, 0.15 + fn(IX, IZ + 19) - 0.3, { h: 3.6, gab: true, ov: 1.4, mapY0: 0.15 });
      ppav(IX, IZ + 38, 0.24, 3, { n: 4 });
      pbox(IX - 3.2, -289, IX + 3.2, -243, 0.15, 0.3, { c: PALC.marble, noMap: true }); rimBox(IX - 3.5, -289, IX - 3.2, -243); rimBox(IX + 3.2, -289, IX + 3.5, -243);
      [[-520, -618, 1], [-495, -627, 1], [-470, -631, 2], [-445, -627, 1], [-420, -618, 1]].forEach(function (q) { ppav(q[0], q[1], 0.15, 3.3, { n: 4, tiers: q[2], base: 0.6 }); });
      lakeProps(L1, 9, r);
      var paths = [[IX, -226, IX, -243], [IX, -243, IX, -289], [IX, -226, -322, -226], [-322, -226, -322, -400], [-322, -400, -322, -470], [-322, -470, -322, -641], [-322, -641, -470, -641]];
      pathStrips(paths.filter(function (q) { return !(q[0] === IX && q[3] === -289); }), 3);
      function wet(x, zz, pad) { return (inEll(x, zz, L1, pad) || inEll(x, zz, L2, pad)) && !inEll(x, zz, IS, -pad); }
      treesAvoid(inset(P, 3.6), 150, r, function (x, zz) { return wet(x, zz, 4) || inEll(x, zz, IS, 2) || nearPath(x, zz, paths, 4) || (Math.abs(zz + 630) < 16 && x > -530 && x < -410); }, function (rr) { return rr() < 0.2 ? 'pine' : null; }, 6.5, 10);
      for (i = 0; i < 90; i++) { var a = r() * TAU, d = Math.sqrt(r()), x = IX + Math.cos(a) * d * 45, zz = IZ + Math.sin(a) * d * 39; if (Math.max(Math.abs(x - IX), Math.abs(zz - IZ + 4)) < 12.5 || (Math.abs(x - IX) < 12 && zz > IZ + 8)) continue; htree(x, zz, fn(x, zz) + 0.1, 5.5 + r() * 3, 2 + r(), r() < 0.5 ? 'pine' : null); }
      for (i = -236; i > -636; i -= 34) { plamp(-318.6, i, 4.2, 1); if ((i + 236) % 68 === 0) bench(-325.6, i - 12, false); }
      return { pos: [IX, IZ - 4], top: y0 + 23, hub: [IX, -226], spots: [[IX, -289], [-322, -400], [-470, -641]], gates: [[IX, P.z1, IX, -226], [P.x1, -470, -322, -470], [-470, P.z0, -470, -641]], paths: paths };
    };

    /* 什剎海：東南的前海、西北的後海，中間一條窄水道上架著銀錠橋。沿岸柳樹，後海南岸一排小樓；岸邊空地是胡同 */
    ZG.shichahai = function (z, P, r) {
      var Q = [-250, -880, 96, 64, 0.5], H = [-455, -1010, 128, 58, 0.35], CH = [-336, -946, 11, 28, 0], i;
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, C.walk, m4(ST.pave, 0, 0, 0));
      [Q, H, CH].forEach(function (e, j) { pdisc(e[0], e[1], e[2] + 1.3, e[3] + 1.3, 0.18 + j * 0.001, shade(C.bank, 1.04), null, 26, e[4]); });
      [Q, H, CH].forEach(function (e, j) { pdisc(e[0], e[1], e[2], e[3], 0.2 + j * 0.001, WATC, WATM, 26, e[4]); });
      pbox(-351, -949.5, -321, -942.5, 0.15, 0.3, { c: PALC.marble, noMap: true }); rimBox(-351, -949.8, -321, -949.5); rimBox(-351, -942.5, -321, -942.2);   // 銀錠橋
      lakeProps(Q, 8, r); lakeProps(H, 10, r);
      var paths = [[-148, -880, -176, -925], [-176, -925, -240, -962], [-240, -962, -300, -962], [-300, -962, -319, -946], [-319, -946, -353, -946], [-353, -946, -360, -938], [-360, -938, -400, -918], [-400, -918, -436, -918], [-436, -918, -470, -918],
        [-470, -918, -500, -950], [-500, -950, -560, -985], [-560, -985, -600, -985], [-250, -796, -148, -796], [-148, -796, -148, -880]];
      pathStrips(paths.filter(function (q) { return !(q[0] === -319 && q[2] === -353); }), 3, shade(C.plaza, 1.02));
      // 後海南岸的小酒館（地點）與一排臨水的小樓
      var bar = poiById.bar, res = [];
      if (bar && bar.lot) { bar.side = 'S'; poiBuilding(bar, r, 'shicha'); paths.push([bar.doorP[0], bar.doorP[1], -436, -918]); res.push(grow(bar.lot, 2)); }
      splitRuns(-524, -372, 9, 15, r).forEach(function (rn) { carve({ x0: rn[0], x1: rn[1] - 0.4, z0: -912, z1: -903.5 }, res).forEach(function (pc) { if (pc.x1 - pc.x0 < 4) return; building(pc, { fl: ri(r, 1, 2), st: ST.shop, cl: CL.shop, c: shade([156, 157, 155], 0.98 + r() * 0.05), roof: 'gable', rc: [114, 119, 124], rise: 2 }, r); pglow((pc.x0 + pc.x1) / 2, -913.2, 2.6, [236, 150, 110], 5, 6); }); });
      // 岸邊的空地：胡同
      [[-316, -1148, -140, -974], [-608, -1148, -352, -1092], [-608, -894, -356, -790]].forEach(function (b) { G.hutong({ x0: b[0], z0: b[1], x1: b[2], z1: b[3] }, def.districts.shicha, r, [], {}); });
      // 柳樹：沿著兩個湖的岸邊一圈
      [Q, H].forEach(function (e) { for (var a = 0; a < TAU; a += 0.115) { var lx = Math.cos(a) * (e[2] + 5), lz = Math.sin(a) * (e[3] + 5), x = e[0] + lx * Math.cos(e[4]) - lz * Math.sin(e[4]), zz = e[1] + lx * Math.sin(e[4]) + lz * Math.cos(e[4]); if (nearPath(x, zz, paths, 3.2) || inEll(x, zz, Q, 3) || inEll(x, zz, H, 3) || inEll(x, zz, CH, 5) || inRects(x, zz, [[-526, -914, -370, -902], [-445, -939, -427, -925]], 3) || x > P.x1 - 4 || x < P.x0 + 4 || zz < P.z0 + 4 || zz > P.z1 - 4) continue; ptree(x, zz, 7 + r() * 2, 2.6 + r() * 0.6); } });
      [[-160, -900], [-210, -946], [-270, -966], [-312, -954], [-362, -934], [-420, -921], [-486, -936], [-532, -970], [-582, -988], [-200, -799], [-150, -838]].forEach(function (q) { plamp(q[0], q[1], 4.2, 1); });
      return { pos: [-336, -946], top: 4, hub: [-148, -880], spots: [[-319, -946], [-353, -946], [-176, -925]], gates: [[P.x1, -880, -148, -880], [P.x0, -985, -600, -985], [-250, P.z1, -250, -796]], paths: paths };
    };

    /* 鐘鼓樓：北邊灰磚的鐘樓、南邊紅牆的鼓樓，中間一塊小廣場。鼓樓可以登上去（地點 drum），門開在城台南面 */
    ZG.belldrum = function (z, P, r) {
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, C.plaza, m4(ST.pave, 0, 0, 0));
      pgate(0, -1340, 13, 13, 12.5, { c: PALC.grey, hall: { hw: 9, hd: 9, h: 9.5, dbl: true, gab: true, c: [178, 178, 172], st: ST.redwall }, rc: TILE.grey });
      pgate(0, -1215, 19, 12, 12, { hall: { hw: 15.5, hd: 8.5, h: 11, dbl: true, gab: true, bay: 5 }, rc: TILE.grey, arches: [-9.5, 9.5] });
      var paths = [[0, -1190, -27, -1196], [-27, -1196, -27, -1236], [-27, -1236, 0, -1278], [0, -1278, 0, -1318], [0, -1318, -22, -1320], [-22, -1320, -22, -1368], [-22, -1368, 0, -1376]];
      treesAvoid(inset(P, 3.6), 44, r, function (x, zz) { return Math.abs(x) < 36 || nearPath(x, zz, paths, 4); }, null, 6.5, 9.5);
      [[-34, -1262], [34, -1262], [-34, -1296], [34, -1296]].forEach(function (q) { plamp(q[0], q[1], 4.2, 1); bench(q[0] + (q[0] > 0 ? 3 : -3), q[1] + 6, false); });
      if (poiById.drum) { poiById.drum.doorP = [0, -1190]; poiById.drum.pp = [0, -1215]; poiById.drum.top = 31; }
      return { pos: [0, -1278], top: 5, hub: [0, -1278], spots: [[0, -1278], [0, -1318], [-27, -1236]], gates: [[0, P.z1, 0, -1190], [0, P.z0, 0, -1376]], paths: paths };
    };

    /* 天安門廣場：旗桿、紀念碑、紀念堂，西邊大會堂、東邊博物館（柱廊），最南端是正陽門城樓 */
    ZG.tsquare = function (z, P, r) {
      var BUF = [228, 220, 198], i;
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, C.plaza, m4(ST.pave, 0, 0, 0));
      [-1, 1].forEach(function (s) { pquad(s > 0 ? 152 : -176, 348, s > 0 ? 176 : -152, 800, 0.17, C.green, m4(ST.grass, 0, 0, 0)); });
      pbox(-4, 330, 4, 338, 0.15, 0.9, { c: PALC.marble, noMap: true }); plathe(0, 334, [[0.32, 0.9], [0.16, 21], [0.05, 21.4]], 6, { c: [204, 204, 200] });
      if (DET > 0.5) {   // 鋪地的橫帶、紀念碑兩側的花壇
        for (i = 360; i < 800; i += 40) pquad(-150, i, 150, i + 1.2, 0.172, shade(C.plaza, 0.93), m4(ST.pave, 0, 0, 0));
        [-1, 1].forEach(function (s) { var x0 = s > 0 ? 52 : -112; pquad(x0, 498, x0 + 60, 542, 0.175, shade(C.green, 0.96), m4(ST.grass, 0, 0, 0)); pquad(x0 + 4, 502, x0 + 56, 538, 0.18, [214, 150, 146], M0); pquad(x0 + 14, 510, x0 + 46, 530, 0.185, [232, 204, 128], M0); });
      }
      // 紀念碑：兩層台座＋方尖碑
      pbox(-17, 503, 17, 537, 0.15, 1.6, { st: ST.marble, c: PALC.marble, cr: PALC.marbleTop, fh: 1.45, noMap: true }); pbox(-11, 509, 11, 531, 1.6, 3.2, { st: ST.marble, c: PALC.marble, cr: PALC.marbleTop, fh: 1.6, noMap: true }); mapBox(-17, 503, 17, 537, 3.2);
      pfrust(0, 520, 2.2, 3.5, 3.2, 1.7, 2.9, 26.6, { c: [226, 222, 212], cl: CL.flood, top: false }); pfrust(0, 520, 2.1, 3.3, 26.6, 0.05, 0.05, 29, { c: [214, 210, 200], noMap: true, top: false });
      // 紀念堂：方形柱廊、兩道簷
      pbox(-31, 637, 31, 699, 0.15, 2.4, { st: ST.marble, c: PALC.marble, cr: PALC.marbleTop, fh: 2.25, noMap: true }); mapBox(-31, 637, 31, 699, 3);
      pbox(-24, 644, 24, 692, 2.4, 19, { st: ST.hist, c: [228, 222, 206], cl: CL.flood, seed: 6 }); pbox(-26.5, 641.5, 26.5, 694.5, 19, 20.2, { c: [214, 180, 108], noMap: true }); pbox(-25.5, 642.5, 25.5, 693.5, 20.2, 21.2, { c: [228, 222, 206], noMap: true });
      // 西邊大會堂、東邊博物館：長條的主樓、中間高起一段、朝廣場那一面一排柱廊
      [-1, 1].forEach(function (s) {
        function X(a, b) { return s > 0 ? [a, b] : [-b, -a]; }
        var q = X(184, 284), h = s > 0 ? 18 : 20; pbox(q[0], 384, q[1], 632, 0.15, h, { st: ST.hist, c: BUF, cl: CL.flood, seed: 3 + s, par: 1 });
        q = X(198, 270); pbox(q[0], 452, q[1], 564, h, h + 6, { st: ST.hist, c: BUF, cl: CL.flood, seed: 5, par: 1 });
        q = X(170, 184); pbox(q[0], 456, q[1], 560, 0.15, 1.2, { st: ST.marble, c: PALC.marble, cr: PALC.marbleTop, fh: 1.05, noMap: true }); mapBox(q[0], 456, q[1], 560, 2.6);
        for (var k = 0; k < 12; k++) plathe(s * 179, 464 + k * 8, [[1, 1.2], [1, 15]], 8, { c: [234, 228, 210], cl: CL.flood });
        q = X(175, 186); pbox(q[0], 458, q[1], 558, 15, 17.6, { c: BUF, noMap: true, cl: CL.flood });
        for (k = 0; k < 9; k++) { ptree(s * 288, 392 + k * 28, 7, 2.4, 'pine'); plamp(s * 150, 356 + k * 54, 6, 1); }
      });
      // 正陽門：灰磚城台、重簷歇山的城樓；人從門洞走過去
      pgate(0, 842, 30, 13, 9.5, { c: PALC.grey, hall: { hw: 22, hd: 9, h: 10.5, dbl: true, gab: true, bay: 5 }, rc: TILE.teal, pass: 3.8 });
      var paths = [[0, 340, 0, 430], [0, 430, -45, 480], [-45, 480, -45, 575], [-45, 575, 0, 590], [-45, 575, -45, 620], [-45, 620, -45, 715], [-45, 715, 0, 760], [0, 760, 0, 870], [0, 430, 120, 470], [120, 470, 168, 508]];
      if (poiById.nmuseum) { poiById.nmuseum.doorP = [168, 508]; poiById.nmuseum.pp = [234, 508]; poiById.nmuseum.top = 26; }
      return { pos: [0, 430], top: 6, hub: [0, 430], spots: [[0, 430], [0, 590], [0, 760]], gates: [[0, P.z0, 0, 340], [0, P.z1, 0, 870]], paths: paths };
    };

    /* 箭樓與五牌樓：前門大街北口。灰磚城台上是開滿箭窗的磚樓；南邊是一座五開間的木牌樓，過了牌樓就是步行街 */
    ZG.qianmen = function (z, P, r) {
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, C.plaza, m4(ST.pave, 0, 0, 0));
      pgate(0, 950, 18, 10, 9, { c: PALC.grey, hall: { hw: 15, hd: 8, h: 12, dbl: true, gab: true, st: ST.stone, c: [152, 153, 151], bay: 2.4, fh: 2.6 }, rc: TILE.teal, arches: [-9, 9] });
      // 五牌樓：六根紅柱、藍綠彩畫的額枋、五頂小屋頂（中間最高）
      var X = [-12, -7.2, -2.4, 2.4, 7.2, 12], zz = 997;
      X.forEach(function (x) { plathe(x, zz, [[0.5, 0.15], [0.5, 0.9], [0.32, 0.9], [0.32, 8.4]], 6, { c: PALC.red }); });
      pbox(-12.6, zz - 0.3, 12.6, zz + 0.3, 5.6, 6.6, { c: [92, 122, 150], noMap: true }); pbox(-12.6, zz - 0.25, 12.6, zz + 0.25, 4.7, 5.1, { c: [108, 142, 124], noMap: true });
      for (var i = 0; i < 5; i++) { var w = wp((X[i] + X[i + 1]) / 2, zz), F = frameAt(0, zz), y = i === 2 ? 8.2 : i === 1 || i === 3 ? 7.4 : 6.8; wbox(w[0], w[1], F.ca, F.sa, 2.3, 0.3, 6.6, y, 0, [92, 122, 150], M0, [92, 122, 150], M0, 99, 99, true); croof(w[0], w[1], F.ca, F.sa, 2.5, 0.5, y, TILE.teal, { ov: 0.8, rise: 1.3 }); }
      // 一輛停著的鐺鐺車（老式有軌電車）、兩道軌；步行街上空一串串紅燈籠（晚上才亮）
      pquad(21.2, 938, 21.5, 990, 0.172, [96, 98, 102], M0); pquad(22.9, 938, 23.2, 990, 0.172, [96, 98, 102], M0);
      pbox(21, 958, 23.4, 968, 0.45, 1.25, { c: [146, 70, 60], noMap: true }); pbox(21.05, 958.1, 23.35, 967.9, 1.25, 2.75, { st: ST.office, cl: CL.shop, c: [228, 216, 192], noMap: true, fh: 1.5, bay: 1.2 }); pbox(20.9, 957.8, 23.5, 968.2, 2.75, 2.95, { c: [146, 70, 60], noMap: true }); mapBox(21, 958, 23.4, 968, 3);
      for (var lz = 1030; lz < 1385; lz += 13) { pglow(-5.2, lz, 5.6, [240, 112, 86], 3.2, 3); pglow(5.2, lz + 6, 5.6, [240, 112, 86], 3.2, 3); }
      for (var lx = 34; lx < 280; lx += 12) pglow(lx, 1120 + (lx % 24 ? 3.4 : -3.4), 4.8, [240, 112, 86], 3, 3);
      var paths = [[0, 925, -26, 932], [-26, 932, -26, 968], [-26, 968, 0, 975], [0, 975, 0, 990]];
      treesAvoid(inset(P, 3.6), 20, r, function (x, q) { return Math.abs(x) < 40 || q > 988; }, null, 6.5, 9);   // 樹離中間遠，不會碰到電車
      [[-36, 930], [36, 930], [-36, 972], [36, 972]].forEach(function (q) { plamp(q[0], q[1], 4.6, 1); });
      if (poiById.arrow) { poiById.arrow.pp = [0, 950]; poiById.arrow.top = 30; }
      return { pos: [0, 975], top: 4, hub: [0, 975], spots: [[0, 975], [-26, 968]], gates: [[0, P.z0, 0, 925], [0, P.z1, 0, 990]], paths: paths };
    };

    /* 湖心大劇院：橢圓形的湖中間一顆扁扁的蛋形殼（旋轉體再壓成橢圓）。入口在北岸 */
    ZG.ncpa = function (z, P, r) {
      var cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, A = 74, B = 50, HH = 30, i, L = [cx, cz, 128, 92];
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, shade(C.green, 1.0), m4(ST.grass, 0, 0, 0), shade(C.walk, 0.95));
      pdisc(cx, cz, L[2] + 1.6, L[3] + 1.6, 0.18, C.plaza, null, 30); pdisc(cx, cz, L[2], L[3], 0.2, WATC, WATM, 30);
      var v0 = M.n, w = wp(cx, cz), F = frameAt(cx, cz), prof = []; for (i = 0; i <= 7; i++) { var a = i / 7 * Math.PI / 2; prof.push([Math.max(0.03, Math.cos(a)), Math.sin(a)]); }
      lathe(w[0], w[1], prof, 30, [178, 186, 194], m4(ST.curtain, 7, CL.office, 0), 0.05, 0.075);
      for (i = v0; i < M.n; i++) {   // 單位半球 → 橢球：位置乘上三個半軸，法線除以它們再歸一
        var p = i * 3, dx = M.pos[p] - w[0], dz = M.pos[p + 2] - w[1], lx = dx * F.ca + dz * F.sa, lz = -dx * F.sa + dz * F.ca, nx = M.nor[p] / 127, ny = M.nor[p + 1] / 127, nz = M.nor[p + 2] / 127, mx = (nx * F.ca + nz * F.sa) / A, mz = (-nx * F.sa + nz * F.ca) / B, my = ny / HH, l = Math.sqrt(mx * mx + my * my + mz * mz) || 1;
        M.pos[p] = w[0] + F.ca * lx * A - F.sa * lz * B; M.pos[p + 2] = w[1] + F.sa * lx * A + F.ca * lz * B; M.pos[p + 1] = 0.2 + M.pos[p + 1] * HH;
        mx = lx / A; mz = lz / B; my = (M.pos[p + 1] - 0.2) / HH / HH; l = Math.sqrt(mx * mx + my * my + mz * mz) || 1;   // 橢球面的法線（平滑，不是一圈一圈的）
        M.nor[p] = (F.ca * mx - F.sa * mz) / l * 127; M.nor[p + 1] = my / l * 127; M.nor[p + 2] = (F.sa * mx + F.ca * mz) / l * 127;
      }
      mapBox(cx - 58, cz - 38, cx + 58, cz + 38, 26);
      var paths = [[cx, 324, cx - 30, 324], [cx, 324, -318, 324], [-318, 324, -318, 430]];
      pathStrips(paths, 3, C.plaza);
      treesAvoid(inset(P, 3.6), 120, r, function (x, zz) { return inEll(x, zz, L, 5) || nearPath(x, zz, paths, 4); }, null, 6.5, 10);
      [[cx - 14, 321], [cx + 14, 321], [-318, 360], [-318, 400]].forEach(function (q) { plamp(q[0] + 2.4, q[1], 4.4, 1); });
      if (poiById.ncpa) poiById.ncpa.doorP = [cx, 324];
      return { pos: [cx, cz], top: HH, hub: [cx, 324], spots: [[cx, 324], [cx - 30, 324], [-318, 430]], gates: [[cx, P.z0, cx, 324], [P.x1, 430, -318, 430]], paths: paths };
    };

    /* 天壇：柏樹林裡一條南北向的軸線——北邊是三層圓台上的祈年殿（三重藍瓦圓頂），中間一條甬道，往南是圓牆圍著的皇穹宇，最南是三層的圜丘 */
    ZG.tiantan = function (z, P, r) {
      var TX = 700, BL = TILE.blue, i, k, M_ = PALC.marble;
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, shade(C.green, 0.99), m4(ST.grass, 0, 0, 0), shade(C.walk, 0.95));
      // 祈年殿的院牆、三層圓台、殿身與三重圓頂
      pwall(646, 1030, 754, 1030, 3.2, 0.9, { cap: BL }); pwall(646, 1030, 646, 1134, 3.2, 0.9, { cap: BL }); pwall(754, 1030, 754, 1134, 3.2, 0.9, { cap: BL }); pwall(646, 1134, 693, 1134, 3.2, 0.9, { cap: BL }); pwall(707, 1134, 754, 1134, 3.2, 0.9, { cap: BL });
      pquad(646, 1030, 754, 1134, 0.17, C.plaza, m4(ST.pave, 0, 0, 0));
      [30, 26.5, 23].forEach(function (rr, j) { plathe(TX, 1082, [[rr, 0.15 + j * 1.6], [rr, 0.15 + (j + 1) * 1.6], [0.05, 0.15 + (j + 1) * 1.6]], 30, { c: M_, st: ST.marble, fh: 1.6, bay: 2.4 }); });
      mapBox(TX - 22, 1060, TX + 22, 1104, 5);
      var y = 4.95;
      plathe(TX, 1082, [[11, y], [11, y + 4.6]], 24, { c: PALC.red, st: ST.palace, cl: CL.flood, bay: 2.9, fh: 4.6 });
      plathe(TX, 1082, [[15.2, y + 4.2], [11.8, y + 5.7], [8.6, y + 6.7]], 24, { c: BL, st: ST.glaze });
      plathe(TX, 1082, [[8.6, y + 6.4], [8.6, y + 8.7]], 24, { c: PALC.red, st: ST.palace, seed: 7, cl: CL.flood, bay: 2.6, fh: 2.3 });
      plathe(TX, 1082, [[12.2, y + 8.4], [9.2, y + 9.7], [6.5, y + 10.6]], 24, { c: BL, st: ST.glaze });
      plathe(TX, 1082, [[6.5, y + 10.3], [6.5, y + 12.6]], 24, { c: PALC.red, st: ST.palace, seed: 7, cl: CL.flood, bay: 2.6, fh: 2.3 });
      plathe(TX, 1082, [[10.2, y + 12.3], [5.2, y + 15.4], [0.9, y + 18.6]], 24, { c: BL, st: ST.glaze });
      plathe(TX, 1082, [[0.9, y + 18.6], [1.5, y + 19.6], [1.1, y + 20.8], [0.05, y + 22]], 8, { c: [216, 184, 104] });
      mapBox(TX - 9, 1073, TX + 9, 1091, y + 18, 0.15);
      pbox(TX - 0.85, 1088.52, TX + 0.85, 1088.7, y + 10.7, y + 12.25, { c: PLQG, noMap: true }); pbox(TX - 0.62, 1088.66, TX + 0.62, 1088.78, y + 10.85, y + 12.1, { c: PLQB, noMap: true });   // 匾額
      pramp(TX - 4.5, 1104.6, TX + 4.5, 1113.4, 4.95, 0.15, PALC.marbleTop); pramp(TX - 4.5, 1059.4, TX + 4.5, 1050.6, 4.95, 0.15, PALC.marbleTop);   // 南北兩面上台基的台階
      // 甬道、皇穹宇（圓牆＋單簷圓殿）、圜丘（三層圓台、方牆）
      pquad(TX - 7, 1134, TX + 7, 1228, 0.18, C.plaza, m4(ST.pave, 0, 0, 0)); rimBox(TX - 7.5, 1136, TX - 7, 1228); rimBox(TX + 7, 1136, TX + 7.5, 1228);
      plathe(TX, 1250, [[20, 0.15], [20, 3.3]], 28, { c: PALC.red, st: ST.redwall, cl: CL.flood, fh: 3.15 }); plathe(TX, 1250, [[19.2, 3.3], [19.2, 0.15]], 28, { c: PALC.red }); plathe(TX, 1250, [[20.7, 3.2], [19.6, 3.9], [18.5, 3.2]], 28, { c: BL, st: ST.glaze });
      pdisc(TX, 1250, 19.2, 19.2, 0.17, C.plaza, m4(ST.pave, 0, 0, 0), 24); mapBox(TX - 19, 1231, TX + 19, 1269, 3.4);
      plathe(TX, 1250, [[10.5, 0.15], [10.5, 1.6], [0.05, 1.6]], 24, { c: M_, st: ST.marble, fh: 1.45 }); plathe(TX, 1250, [[7.5, 1.6], [7.5, 6.4]], 20, { c: PALC.red, st: ST.palace, cl: CL.flood, bay: 2.9, fh: 4.8 });
      plathe(TX, 1250, [[10.8, 6.1], [6, 8.5], [0.8, 11.3]], 20, { c: BL, st: ST.glaze }); plathe(TX, 1250, [[0.8, 11.3], [1.2, 12.1], [0.05, 13.3]], 8, { c: [216, 184, 104] });
      [24, 19, 14].forEach(function (rr, j) { plathe(TX, 1330, [[rr, 0.15 + j * 1.5], [rr, 0.15 + (j + 1) * 1.5], [0.05, 0.15 + (j + 1) * 1.5]], 30, { c: M_, st: ST.marble, fh: 1.5, bay: 2.4 }); });
      mapBox(TX - 17, 1313, TX + 17, 1347, 4.7);
      [[664, 1294, 694, 1294], [706, 1294, 736, 1294], [664, 1366, 694, 1366], [706, 1366, 736, 1366], [664, 1294, 664, 1366], [736, 1294, 736, 1366]].forEach(function (q) { pwall(q[0], q[1], q[2], q[3], 1.7, 0.8, { cap: BL, noMap: true }); });
      var paths = [[700, 1024, 636, 1024], [636, 1024, 636, 1146], [636, 1146, 700, 1146], [700, 1146, 700, 1124], [700, 1146, 700, 1222], [700, 1222, 672, 1228], [672, 1228, 672, 1284], [672, 1284, 700, 1284], [700, 1284, 700, 1300],
        [636, 1146, 636, 1200], [636, 1200, 330, 1200], [700, 1146, 764, 1146], [764, 1146, 764, 1200], [764, 1200, 930, 1200]];
      pathStrips(paths.filter(function (q) { return !(q[0] === 700 && q[2] === 700); }), 3.2);
      treesAvoid(inset(P, 3.6), DET > 0.5 ? 1050 : DET > 0 ? 560 : 300, r, function (x, zz) { return nearPath(x, zz, paths, 5) || inRects(x, zz, [[646, 1030, 754, 1134], [TX - 8, 1134, TX + 8, 1228], [TX - 21, 1229, TX + 21, 1271], [664, 1294, 736, 1366]], 5); }, function (rr) { return rr() < 0.78 ? 'pine' : null; }, 7, 11);
      [[700, 1140], [636, 1090], [636, 1180], [764, 1180], [480, 1200], [850, 1200], [672, 1256], [700, 1290]].forEach(function (q) { plamp(q[0] + 2.6, q[1] + 2.6, 4.4, 1); });
      return { pos: [TX, 1082], top: 27.5, hub: [700, 1146], spots: [[700, 1146], [700, 1124], [700, 1222], [700, 1300]], gates: [[700, P.z0, 700, 1024], [P.x0, 1200, 330, 1200], [P.x1, 1200, 930, 1200]], paths: paths };
    };

    /* 北京站：中間是有大拱窗的大廳，兩座鐘樓（頂上是重簷的黃瓦亭子、朝北的鐘面會走）夾著它，兩翼往東西伸出去；南邊是月台和列車 */
    ZG.station = function (z, P, r) {
      var cx = 961, BUF = [220, 208, 184], i;
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, C.plaza, m4(ST.pave, 0, 0, 0));
      pbox(cx - 44, 614, cx + 44, 700, 0.15, 21, { st: ST.hist, c: BUF, cl: CL.flood, seed: 2, roof: 'gable', rc: [150, 154, 158], rise: 4 });
      pbox(cx - 20, 613.7, cx + 20, 614.1, 3, 17.5, { st: ST.curtain, c: [178, 192, 202], cl: CL.office, noMap: true });
      [-1, 1].forEach(function (s) {
        var tx = cx + s * 54;
        pbox(tx - 8, 609, tx + 8, 625, 0.15, 30, { st: ST.hist, c: BUF, cl: CL.flood, seed: 4 }); phall(tx - 6.4, 610.6, tx + 6.4, 623.4, 30.15, { h: 4.6, dbl: true, noMap: true, ov: 1.6 });
        clockFace(tx, 609, 25.4, 3.3, 0, -1);
        pbox(s > 0 ? cx + 62 : cx - 118, 620, s > 0 ? cx + 118 : cx - 62, 696, 0.15, 14, { st: ST.hist, c: BUF, cl: CL.flood, seed: 5 + s, par: 1 });
        phall(cx + s * 110 - 6, 622, cx + s * 110 + 6, 634, 14.45, { h: 3.4, noMap: true, ov: 1.4 });
        for (i = 0; i < 5; i++) { ptree(cx + s * (70 + i * 11), 603, 7, 2.5); if (i % 2 === 0 && i < 4) plamp(cx + s * (30 + i * 24), 592, 5, 1); }
      });
      for (i = 0; i < 3; i++) {   // 月台雨棚、列車
        pbox(cx - 112, 712 + i * 20, cx + 112, 717 + i * 20, 4.6, 5.1, { c: [188, 192, 194], noMap: true }); pbox(cx - 112, 713.5 + i * 20, cx + 112, 715.5 + i * 20, 0.15, 0.9, { c: [176, 176, 172], noMap: true });
        pbox(cx - 100 + i * 14, 718.6 + i * 20, cx + 86 + i * 14, 721.8 + i * 20, 0.6, 4.3, { c: i === 1 ? [98, 130, 112] : [224, 226, 222], st: ST.office, cl: CL.office, noMap: true, fh: 3.7, bay: 2.2 });
      }
      mapBox(cx - 112, 706, cx + 112, 768, 5);
      var paths = [[cx, 580, cx - 30, 590], [cx - 30, 590, 850, 580]];
      return { pos: [cx, 657], top: 34, hub: [cx, 580], spots: [[cx, 580], [cx - 30, 590]], gates: [[cx, P.z0, cx, 580], [P.x0, 580, 850, 580]], paths: paths };
    };

    /* 雍和宮：紅牆圍著一條南北向的軸線，五進殿宇一進比一進高，最北的萬福閣兩旁各有一座配閣；兩側是長長的配殿，前院種銀杏 */
    ZG.lama = function (z, P, r) {
      var cx = 766, GT = TILE.gold, i;
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, shade(C.plaza, 0.98), m4(ST.pave, 0, 0, 0));
      var x0 = P.x0 + 3.2, x1 = P.x1 - 3.2, z0 = P.z0 + 3.2, z1 = P.z1 - 3.2;   // 牆退進來三公尺多：外面那一條是人行道
      pwall(x0, z0, x1, z0, 3.4, 0.8, { cap: GT }); pwall(x0, z0, x0, z1, 3.4, 0.8, { cap: GT }); pwall(x1, z0, x1, z1, 3.4, 0.8, { cap: GT }); pwall(x0, z1, cx - 6, z1, 3.4, 0.8, { cap: GT }); pwall(cx + 6, z1, x1, z1, 3.4, 0.8, { cap: GT });
      [[-1196, 9, 4, 3.6, 0], [-1232, 15, 6, 4.6, 0], [-1272, 19, 8, 6.6, 1], [-1312, 15, 6, 5, 0], [-1352, 17, 7.5, 9.6, 1]].forEach(function (q, j) { phall(cx - q[1], q[0] - q[2], cx + q[1], q[0] + q[2], 0.15, { h: q[3], dbl: !!q[4], gab: true, base: j ? [1.6, 0.8 + j * 0.15] : null, bay: 4.4 }); });
      [-1, 1].forEach(function (s) { phall(cx + s * 28 - 4.5, -1357, cx + s * 28 + 4.5, -1347, 0.15, { h: 6, dbl: true, base: [1, 0.9], ov: 1.5 }); phall(cx + s * 43 - 3.2, -1336, cx + s * 43 + 3.2, -1224, 0.15, { h: 3.2, gab: true, ov: 1.3, rc: TILE.green }); });
      plathe(cx, -1252, [[1.3, 0.15], [1.5, 0.8], [0.9, 1.3], [1.4, 1.9], [1.4, 2.3], [0.05, 3.1]], 8, { c: [128, 120, 104] });
      var paths = [[cx, -1180, 738, -1186], [738, -1186, 738, -1252], [738, -1252, 738, -1330]];
      for (i = 0; i < 4; i++) { ptree(cx - 14, -1176 - i * 9 + 3, 8, 2.6); ptree(cx + 14, -1176 - i * 9 + 3, 8, 2.6); }
      [[744, -1206], [788, -1206], [744, -1290], [788, -1290]].forEach(function (q) { ptree(q[0], q[1], 8.5, 2.6); });
      return { pos: [cx, -1272], top: 20, hub: [cx, -1180], spots: [[cx, -1180], [738, -1252], [738, -1330]], gates: [[cx, P.z1, cx, -1180]], paths: paths };
    };

    /* ───────── 通用的景區零件（新城市主要靠資料拼出來，不必每個景點都寫一個產生器） ───────── */
    /* 塔（平面座標）：n 層八角塔身，每層一圈出簷，頂上塔刹。o＝{ c 塔身色, rc 瓦色, fh 每層高, taper 每層收多少, st 牆面樣式, lit } */
    function ppagoda(px, pz, y0, r, n, o) {
      o = o || {}; var w = wp(px, pz), SG = o.seg || 8, fh = o.fh || r * 0.95, tp = o.taper == null ? 0.065 : o.taper, c = o.c || [222, 206, 176], rc = o.rc || TILE.grey, y = y0, i, rr = r;
      lathe(w[0], w[1], [[r + 1.6, y], [r + 1.6, y + 0.7], [0.05, y + 0.7]], SG, PALC.marble, M0); y += 0.7;
      for (i = 0; i < n; i++) {
        rr = r * (1 - tp * i); if (o.lean) { w = wp(px + o.lean[0] * i, pz + o.lean[1] * i); }
        lathe(w[0], w[1], [[rr, y], [rr, y + fh]], SG, c, m4(o.st == null ? ST.palace : o.st, i % 2, o.lit === false ? 0 : CL.flood, 0), rr * (SG === 4 ? 1.41 : 0.77), fh);
        lathe(w[0], w[1], [[rr + (1.5 + rr * 0.1) * (o.eave || 1), y + fh - 0.25 + (o.eave > 1 ? 0.35 : 0)], [rr + 0.5, y + fh + 0.45], [rr * (1 - tp) * 0.96, y + fh + 0.8]], SG, rc, MGLZ);
        if (DET > 0.5) for (var k = 0; k < 8; k++) { var a = (k + 0.5) / 8 * TAU; pglowW(w[0] + Math.cos(a) * (rr + 1.4), w[1] + Math.sin(a) * (rr + 1.4), y + fh - 0.5, [255, 214, 150], 2.2, 6); }
        y += fh + 0.55;
      }
      lathe(w[0], w[1], [[rr * 0.9, y - 0.2], [rr * 0.35, y + rr * 0.7], [0.3, y + rr * 0.9], [0.5, y + rr * 1.1], [0.2, y + rr * 1.5], [0.36, y + rr * 1.7], [0.05, y + rr * 2.4]], 8, o.sc || [196, 168, 96], M0);
      if (o.map !== false) boxes.push(w[0], w[1], 1, 0, r, r, y, y0, 0);
      return y + rr * 2.4;
    }
    function toriiAt(x, z, nx, nz, s, yb, c) {
      var hw = 3.1 * s, H = 5.4 * s, y = 0.15 + yb, t = 0.55 * s, wl = wp(x - nx * hw, z - nz * hw), wr = wp(x + nx * hw, z + nz * hw);
      pole(wl[0], wl[1], y, y + H, t * 0.5, c); pole(wr[0], wr[1], y, y + H, t * 0.5, c);
      pbeam(x - nx * hw * 1.36, y + H + 0.1 * s, z - nz * hw * 1.36, x + nx * hw * 1.36, y + H + 0.1 * s, z + nz * hw * 1.36, t * 1.05, c);
      pbeam(x - nx * hw * 1.42, y + H + 0.62 * s, z - nz * hw * 1.42, x + nx * hw * 1.42, y + H + 0.62 * s, z + nz * hw * 1.42, t * 0.55, [56, 54, 54]);
      pbeam(x - nx * hw * 1.12, y + H * 0.8, z - nz * hw * 1.12, x + nx * hw * 1.12, y + H * 0.8, z + nz * hw * 1.12, t * 0.7, c);
    }
    /* 跨在路上的門：鳥居（寬、高自己給），或中華街那種牌樓（兩根柱子、匾、兩層小屋頂）。ax＝路的走向 */
    function streetGate(g) {
      var alongX = g.ax === 'x', nx = alongX ? 0 : 1, nz = alongX ? 1 : 0, x = g.at[0], z = g.at[1], hw = (g.w || 9) / 2, H = g.h || 7, t, c, wl = wp(x - nx * hw, z - nz * hw), wr = wp(x + nx * hw, z + nz * hw);
      function bar(k, y, th, col) { pbeam(x - nx * hw * k, y, z - nz * hw * k, x + nx * hw * k, y, z + nz * hw * k, th, col); }
      function slab(k, y0, y1, col, dp) { pbox(alongX ? x - dp : x - hw * k, alongX ? z - hw * k : z - dp, alongX ? x + dp : x + hw * k, alongX ? z + hw * k : z + dp, y0, y1, { c: col, cr: col, noMap: true }); }
      if ((g.kind || g.t) !== 'pailou') { c = g.c || [206, 70, 52]; t = g.tk || Math.max(0.5, H * 0.075); pole(wl[0], wl[1], 0.15, H, t * 0.5, c); pole(wr[0], wr[1], 0.15, H, t * 0.5, c); bar(1.3, H + 0.1, t * 1.05, c); bar(1.36, H + 0.1 + t * 0.9, t * 0.55, [56, 54, 54]); bar(1.1, H * 0.8, t * 0.7, c); return; }
      c = g.c || [206, 60, 50]; var rc = g.rc || [222, 170, 60];
      pole(wl[0], wl[1], 0.15, H, 0.36, c); pole(wr[0], wr[1], 0.15, H, 0.36, c);
      bar(1.08, H - 0.5, 0.8, c); bar(0.72, H - 1.7, 1.2, g.pc || [44, 76, 140]); bar(1.0, H - 2.7, 0.5, [70, 150, 110]);
      slab(1.34, H + 0.1, H + 0.5, rc, 1.3); bar(0.5, H + 0.9, 0.9, c); slab(0.66, H + 1.3, H + 1.7, rc, 1.1); bar(0.7, H + 1.95, 0.3, [70, 150, 110]);
      pglow(x, z, H - 1.7, [255, 150, 100], 4.5, 6);
    }
    function pglowW(x, z, y, color, size, cl) { glows.push(x, y, z, color[0], color[1], color[2], size, cl || 3); }
    /* 石拱橋（平面座標，橋面是平的、人照走；兩側的欄板做成中間高的弧形，遠看是一座拱橋）。ax＝橋的走向 */
    function pbridge(cx, cz, len, w, ax, arc) {
      var hx = ax === 'x' ? len / 2 : w / 2, hz = ax === 'x' ? w / 2 : len / 2, i, n = 7;
      pbox(cx - hx, cz - hz, cx + hx, cz + hz, 0.15, 0.34, { c: PALC.marble, noMap: true });
      for (i = 0; i < n; i++) { var t0 = i / n, t1 = (i + 1) / n, tm = (t0 + t1) / 2, hh = 0.7 + (arc == null ? 1.1 : arc) * Math.sin(tm * Math.PI);
        [-1, 1].forEach(function (sd) { if (ax === 'x') pbox(cx - hx + len * t0, cz + sd * (hz + 0.15) - 0.15, cx - hx + len * t1, cz + sd * (hz + 0.15) + 0.15, 0.15, 0.34 + hh, { c: PALC.marble, noMap: true }); else pbox(cx + sd * (hx + 0.15) - 0.15, cz - hz + len * t0, cx + sd * (hx + 0.15) + 0.15, cz - hz + len * t1, 0.15, 0.34 + hh, { c: PALC.marble, noMap: true }); });
      }
      if (DET > 0.5) [-1, 1].forEach(function (sd) { if (ax === 'x') parch(cx, cz + sd * (hz + 0.31), len * 0.26, 0.2, 0.34 + (arc == null ? 1.1 : arc) * 0.8, true, sd, [70, 84, 92], M0, true); else parch(cx + sd * (hx + 0.31), cz, len * 0.26, 0.2, 0.34 + (arc == null ? 1.1 : arc) * 0.8, false, sd, [70, 84, 92], M0, true); });
    }
    /* 小船（平面座標）：木船身＋一頂篷。ax＝船頭朝 x 或 z；c＝篷的顏色 */
    function pboat(x, z, ax, c, big) {
      var L = big ? 5.2 : 3.2, Wd = big ? 1.5 : 0.9;
      pbox(x - (ax ? L : Wd), z - (ax ? Wd : L), x + (ax ? L : Wd), z + (ax ? Wd : L), 0.2, 0.62, { c: [124, 96, 72], noMap: true });
      pbox(x - (ax ? L * 0.55 : Wd * 0.9), z - (ax ? Wd * 0.9 : L * 0.55), x + (ax ? L * 0.55 : Wd * 0.9), z + (ax ? Wd * 0.9 : L * 0.55), big ? 1.9 : 1.5, big ? 2.1 : 1.64, { c: c || [72, 74, 78], noMap: true });
      if (DET > 0.5) [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { var w = wp(x + q[0] * (ax ? L * 0.5 : Wd * 0.8), z + q[1] * (ax ? Wd * 0.8 : L * 0.5)); pole(w[0], w[1], 0.6, big ? 1.9 : 1.5, 0.05, [110, 84, 62]); });
      if (big) pglow(x, z, 1.4, [246, 190, 120], 5, 6);
    }
    /* 江南民居：白牆黛瓦，兩頭的山牆高出屋面一截（馬頭牆）；臨商店街的一面底層是木鋪面。街區裡頭是一條條窄巷 */
    G.jiangnan = function (B, d, r, res, sides) {
      var WW = [[238, 236, 230], [232, 230, 222], [226, 226, 220]], RC = [[78, 82, 88], [88, 92, 96], [70, 74, 82]], I = { x0: B.x0, x1: B.x1, z0: B.z0, z1: B.z1 }, dep = 9.5;
      function house(pc, fl, shop, axx) {
        var rc = pick(r, RC), wc = shade(pick(r, WW), 0.98 + r() * 0.04), h = fl * 3.2 + 0.3, sd = Math.floor(r() * 256), long = pc.x1 - pc.x0 >= pc.z1 - pc.z0;
        if (shop) { pbox(pc.x0, pc.z0, pc.x1, pc.z1, 0.15, 3.5, { st: ST.shop, cl: CL.shop, c: [132, 98, 72], seed: sd, noMap: true }); pbox(pc.x0, pc.z0, pc.x1, pc.z1, 3.5, 0.15 + h + 2.4, { st: ST.lilong, cl: CL.res, c: wc, seed: sd, roof: 'gable', rc: rc, rise: 1.9, noMap: true }); mapBox(pc.x0, pc.z0, pc.x1, pc.z1, 0.15 + h + 2.4); h += 2.4; }
        else pbox(pc.x0, pc.z0, pc.x1, pc.z1, 0.15, 0.15 + h, { st: ST.lilong, cl: CL.res, c: wc, seed: sd, roof: 'gable', rc: rc, rise: 1.9 });
        if (DET > 0.5 && (sd & 1)) {   // 馬頭牆：兩頭各一片高出去的白牆，牆頂一道黑瓦
          var yt = 0.15 + h, e = 0.28;
          [0, 1].forEach(function (k) {
            var a = long ? [k ? pc.x1 - e : pc.x0, pc.z0 - 0.15, k ? pc.x1 : pc.x0 + e, pc.z1 + 0.15] : [pc.x0 - 0.15, k ? pc.z1 - e : pc.z0, pc.x1 + 0.15, k ? pc.z1 : pc.z0 + e];
            pbox(a[0], a[1], a[2], a[3], yt - 0.4, yt + 1.25, { c: wc, noMap: true });
            var m = long ? [a[0] - 0.08, (a[1] + a[3]) / 2 - (a[3] - a[1]) * 0.28, a[2] + 0.08, (a[1] + a[3]) / 2 + (a[3] - a[1]) * 0.28] : [(a[0] + a[2]) / 2 - (a[2] - a[0]) * 0.28, a[1] - 0.08, (a[0] + a[2]) / 2 + (a[2] - a[0]) * 0.28, a[3] + 0.08];
            pbox(m[0], m[1], m[2], m[3], yt + 1.25, yt + 2.3, { c: wc, noMap: true }); pbox(m[0] - 0.1, m[1] - 0.1, m[2] + 0.1, m[3] + 0.1, yt + 2.3, yt + 2.5, { c: rc, noMap: true });
          });
        }
        if (shop && DET > 0.5 && sd % 3 === 0) { var lx = axx ? (pc.x0 + pc.x1) / 2 : shop === 'W' ? pc.x0 - 0.6 : pc.x1 + 0.6, lz = axx ? (shop === 'N' ? pc.z0 - 0.6 : pc.z1 + 0.6) : (pc.z0 + pc.z1) / 2; pbox(lx - 0.22, lz - 0.22, lx + 0.22, lz + 0.22, 3.0, 3.6, { c: [204, 70, 58], noMap: true }); pglow(lx, lz, 3.3, [244, 116, 88], 3.2, 3); }
      }
      ['N', 'S', 'W', 'E'].forEach(function (g) {
        if (!sides[g]) return; var ax = g === 'N' || g === 'S';
        (ax ? splitRuns(B.x0, B.x1, 8, 14, r) : splitRuns(I.z0, I.z1, 8, 14, r)).forEach(function (rn) {
          var a0 = rn[0], a1 = rn[1] - 0.3, f = ax ? { x0: a0, x1: a1, z0: g === 'N' ? B.z0 : B.z1 - dep, z1: g === 'N' ? B.z0 + dep : B.z1 } : { x0: g === 'W' ? B.x0 : B.x1 - dep, x1: g === 'W' ? B.x0 + dep : B.x1, z0: a0, z1: a1 };
          carve(f, res).forEach(function (pc) { if (pc.x1 - pc.x0 < 4 || pc.z1 - pc.z0 < 4) return; house(pc, ri(r, 1, 2), g, ax); });
        });
        if (g === 'N') I.z0 += dep + 3; else if (g === 'S') I.z1 -= dep + 3; else if (g === 'W') I.x0 += dep + 3; else I.x1 -= dep + 3;
      });
      var x, z, sx = 13.5, sz = 12.5;
      for (x = I.x0; x + 8 < I.x1; x += sx) for (z = I.z0; z + 8 < I.z1; z += sz) {
        if (r() < 0.07) { ptree(x + 4, z + 4, 6.5, 2.4); continue; }
        var a = { x0: x + r() * 0.6, x1: Math.min(I.x1, x + sx - 2.6 - r() * 0.5), z0: z + r() * 0.6, z1: Math.min(I.z1, z + sz - 3 - r() * 0.5) };
        carve(a, res).forEach(function (pc) { if (pc.x1 - pc.x0 < 4 || pc.z1 - pc.z0 < 4) return; house(pc, ri(r, 1, 2), null, false); });
      }
    };
    /* 城中村的握手樓（深圳）：六到九層的窄樓一棟緊挨一棟，中間只留一兩公尺的巷子；底層多半是店，樓頂常加蓋一間鐵皮屋 */
    G.handshake = function (B, d, r, res, sides) {
      var HSC = [[226, 214, 196], [214, 222, 226], [232, 224, 206], [206, 214, 200], [236, 220, 214], [222, 226, 214]], sx = 11.6, sz = 13.4, x, z;
      for (x = B.x0; x + 8 < B.x1; x += sx) for (z = B.z0; z + 9 < B.z1; z += sz) {
        var a = { x0: x, x1: Math.min(B.x1, x + sx - 1.6 - r() * 0.8), z0: z, z1: Math.min(B.z1, z + sz - 1.6 - r() * 0.8) }, edge = x === B.x0 || z === B.z0 || x + sx * 2 > B.x1 + 8 || z + sz * 2 > B.z1 + 9;
        carve(a, res).forEach(function (pc) {
          if (pc.x1 - pc.x0 < 5 || pc.z1 - pc.z0 < 5) return;
          var H = building(pc, { fl: ri(r, d.floors[0], d.floors[1]), st: ST.res, shop: edge || r() < 0.5, c: shade(pick(r, HSC), 0.96 + r() * 0.06) }, r);
          if (r() < 0.3 && DET > 0) { var t = inset(pc, 1.2); pbox(t.x0, t.z0, t.x1, t.z1, 0.15 + H, 0.15 + H + 2.8, { st: ST.res, cl: CL.res, c: [206, 208, 204], seed: Math.floor(r() * 256), noMap: true, cr: [120, 140, 170] }); }
        });
      }
    };
    /* ───────── 日本的街區 ───────── */
    /* 雜居大樓：臨街一排又窄又高的小樓，一棟挨一棟，每棟側面掛一條直招牌（新宿、澀谷、道頓堀那種街景） */
    G.zakkyo = function (B, d, r, res, sides) {
      var dep = Math.min(17, (Math.min(B.x1 - B.x0, B.z1 - B.z0) - 5) / 2), I = inset(B, dep + 1.6), NC = [[236, 84, 84], [250, 190, 80], [90, 200, 230], [240, 120, 190], [120, 220, 150], [250, 240, 220], [250, 160, 70]];
      if (dep < 7) return G.mid(B, d, r, res, sides);
      ['N', 'S', 'W', 'E'].forEach(function (g) {
        var ax = g === 'N' || g === 'S';
        splitRuns(ax ? B.x0 : B.z0 + dep, ax ? B.x1 : B.z1 - dep, 6, 10.5, r).forEach(function (rn) {
          var a = ax ? { x0: rn[0], x1: rn[1] - 0.35, z0: g === 'N' ? B.z0 : B.z1 - dep, z1: g === 'N' ? B.z0 + dep : B.z1 } : { x0: g === 'W' ? B.x0 : B.x1 - dep, x1: g === 'W' ? B.x0 + dep : B.x1, z0: rn[0], z1: rn[1] - 0.35 };
          carve(a, res).forEach(function (pc) {
            if (pc.x1 - pc.x0 < 4 || pc.z1 - pc.z0 < 4) return;
            var k = r(), H = building(pc, { fl: ri(r, d.floors[0], d.floors[1]), st: k < 0.22 ? ST.curtain : k < 0.5 ? ST.office : ST.res, shop: true, face: g, c: shade(pick(r, WALLS), 0.95 + r() * 0.08) }, r);
            if (DET > 0 && (sides[g] || r() < 0.35)) { var sh = Math.min(H - 5.5, 3.5 + r() * 8); if (sh > 2.4) psign(ax ? pc.x1 - 0.55 : (g === 'W' ? pc.x0 - 0.8 : pc.x1 + 0.8), ax ? (g === 'N' ? pc.z0 - 0.8 : pc.z1 + 0.8) : pc.z1 - 0.55, 4.3 + r() * 1.5, 1.1, sh, 0.26, pick(r, NC), !ax); }
          });
        });
      });
      if (I.x1 - I.x0 > 9 && I.z1 - I.z0 > 9) carve(I, res).forEach(function (pc) { if (pc.x1 - pc.x0 > 7 && pc.z1 - pc.z0 > 7) building(inset(pc, 0.8), { fl: ri(r, 2, 4), st: ST.res }, r); });
    };
    /* 住宅區：兩層的獨棟小房子，灰黑或褐色的瓦屋頂，房子之間是很窄的巷子，巷子裡立著電線桿 */
    G.jphouse = function (B, d, r, res, sides) {
      var WW = d.wc || [[236, 232, 222], [222, 214, 200], [206, 200, 190], [240, 238, 232], [196, 186, 170], [214, 208, 216]], RC = d.rc || [[78, 82, 90], [96, 90, 86], [70, 84, 100], [120, 96, 84], [64, 66, 70]], sx = 12.6, sz = 12, x, z, prev;
      for (x = B.x0; x + 7 < B.x1; x += sx) { prev = null; for (z = B.z0; z + 7 < B.z1; z += sz) {
        var eN = z === B.z0, eS = z + sz * 2 > B.z1 + 7, eW = x === B.x0, eE = x + sx * 2 > B.x1 + 7, shop = (eN && sides.N) || (eS && sides.S) || (eW && sides.W) || (eE && sides.E);
        if (!shop && r() < 0.05) { ptree(x + 4.5, z + 4.5, 5.5, 2.2, r() < 0.5 ? 'sakura' : 'pine'); continue; }
        var a = { x0: x + (eW ? 0 : 0.4 + r() * 0.8), x1: Math.min(B.x1, x + sx - 2.6 - r() * 1.2), z0: z + (eN ? 0 : 0.4 + r() * 0.8), z1: Math.min(B.z1, z + sz - 2.8 - r()) };
        carve(a, res).forEach(function (pc) {
          if (pc.x1 - pc.x0 < 4.5 || pc.z1 - pc.z0 < 4.5) return;
          var k = r(), fl = shop ? ri(r, 2, 3) : k < 0.78 ? 2 : k < 0.9 ? 1 : 3;
          pbox(pc.x0, pc.z0, pc.x1, pc.z1, 0.15, 0.15 + fl * 2.9, { st: shop ? ST.shop : ST.res, cl: CL.res, c: shade(pick(r, WW), 0.96 + r() * 0.06), seed: Math.floor(r() * 256), roof: r() < 0.6 ? 'gable' : 'hip', rc: pick(r, RC), rise: 1.4 + r() * 0.9 });
        });
        if (DET > 0.5 && (Math.round((z - B.z0) / sz) & 1) && x + sx < B.x1 - 2) {   // 巷子裡的電線桿，兩根之間拉著線
          var w = wp(x + sx - 1.3, z + sz - 1.4); pole(w[0], w[1], 0.15, 8.2, 0.12, [128, 124, 118]); if (prev) { beam(prev[0], 7.7, prev[1], w[0], 7.7, w[1], 0.05, [52, 52, 54]); beam(prev[0], 7.0, prev[1], w[0], 7.0, w[1], 0.05, [52, 52, 54]); } prev = w;
        }
      } }
    };
    /* 町家：木格子門面的兩層町屋，屋脊順著街，灰瓦；臨街的掛暖簾和燈籠 */
    G.machiya = function (B, d, r, res, sides) {
      var WC = [[124, 96, 74], [150, 120, 96], [108, 86, 70], [226, 218, 200], [140, 108, 84]], RC = [[82, 86, 92], [70, 74, 82], [94, 96, 100]], I = { x0: B.x0, x1: B.x1, z0: B.z0, z1: B.z1 }, dep = 9.2;
      function house(pc, shop, g) {
        var sd = Math.floor(r() * 256), fl = r() < 0.85 ? 2 : 1, h = fl * 2.8 + 0.2;
        pbox(pc.x0, pc.z0, pc.x1, pc.z1, 0.15, 0.15 + h, { st: ST.shop, cl: shop ? CL.shop : CL.res, c: shade(pick(r, WC), 0.96 + r() * 0.06), seed: sd, roof: 'gable', rc: pick(r, RC), rise: 1.6 + r() * 0.5 });
        if (shop && DET > 0.5 && sd % 3 === 0) { var ax = g === 'N' || g === 'S', lx = ax ? (pc.x0 + pc.x1) / 2 : g === 'W' ? pc.x0 - 0.5 : pc.x1 + 0.5, lz = ax ? (g === 'N' ? pc.z0 - 0.5 : pc.z1 + 0.5) : (pc.z0 + pc.z1) / 2; pbox(lx - 0.2, lz - 0.2, lx + 0.2, lz + 0.2, 2.2, 2.9, { c: sd % 2 ? [226, 80, 62] : [240, 232, 210], noMap: true }); pglow(lx, lz, 2.5, sd % 2 ? [246, 120, 90] : [250, 226, 180], 2.8, 3); }
      }
      ['N', 'S', 'W', 'E'].forEach(function (g) {
        if (!sides[g]) return; var ax = g === 'N' || g === 'S';
        (ax ? splitRuns(B.x0, B.x1, 8.5, 12.5, r) : splitRuns(I.z0, I.z1, 8.5, 12.5, r)).forEach(function (rn) {
          var a0 = rn[0], a1 = rn[1] - 0.25, f = ax ? { x0: a0, x1: a1, z0: g === 'N' ? B.z0 : B.z1 - dep, z1: g === 'N' ? B.z0 + dep : B.z1 } : { x0: g === 'W' ? B.x0 : B.x1 - dep, x1: g === 'W' ? B.x0 + dep : B.x1, z0: a0, z1: a1 };
          carve(f, res).forEach(function (pc) { if (pc.x1 - pc.x0 < 4 || pc.z1 - pc.z0 < 4) return; house(pc, g, g); });
        });
        if (g === 'N') I.z0 += dep + 2.6; else if (g === 'S') I.z1 -= dep + 2.6; else if (g === 'W') I.x0 += dep + 2.6; else I.x1 -= dep + 2.6;
      });
      var x, z, sx = 13.4, sz = 11.6;
      for (x = I.x0; x + 8 < I.x1; x += sx) for (z = I.z0; z + 8 < I.z1; z += sz) {
        if (r() < 0.06) { ptree(x + 4, z + 4, 6, 2.3, r() < 0.5 ? 'momiji' : 'pine'); continue; }
        var a = { x0: x + r() * 0.5, x1: Math.min(I.x1, x + sx - 2.4 - r() * 0.5), z0: z + r() * 0.5, z1: Math.min(I.z1, z + sz - 2.8 - r() * 0.5) };
        carve(a, res).forEach(function (pc) { if (pc.x1 - pc.x0 < 4 || pc.z1 - pc.z0 < 4) return; house(pc, null, null); });
      }
    };
    /* 紅瓦老城（青島）：兩到四層的小樓，米黃／白牆、紅色的坡屋頂，樓與樓之間是院子和樹；臨商店街的一面底層是店面 */
    G.redroof = function (B, d, r, res, sides) {
      var WW = [[236, 222, 186], [228, 210, 170], [240, 234, 220], [222, 196, 150], [232, 226, 206]], RC = [[178, 88, 66], [190, 100, 72], [164, 80, 62], [184, 94, 78]], sx = 18.5, sz = 16.5, x, z;
      for (x = B.x0; x + 9 < B.x1; x += sx) for (z = B.z0; z + 9 < B.z1; z += sz) {
        var edgeN = z === B.z0, edgeS = z + sz * 2 > B.z1 + 9, edgeW = x === B.x0, edgeE = x + sx * 2 > B.x1 + 9, onEdge = edgeN || edgeS || edgeW || edgeE;
        if (!onEdge && r() < 0.22) { ptree(x + 6, z + 6, 7.5, 2.8); if (r() < 0.5) ptree(x + 11, z + 9, 6.5, 2.4, 'pine'); continue; }
        var a = { x0: x + (edgeW ? 0 : r() * 1.2), x1: Math.min(B.x1, x + sx - 3.2 - r()), z0: z + (edgeN ? 0 : r() * 1.2), z1: Math.min(B.z1, z + sz - 3.2 - r()) }, shop = (edgeN && sides.N) || (edgeS && sides.S) || (edgeW && sides.W) || (edgeE && sides.E);
        carve(a, res).forEach(function (pc) {
          if (pc.x1 - pc.x0 < 5 || pc.z1 - pc.z0 < 5) return;
          var fl = ri(r, d.floors[0], d.floors[1]), wc = shade(pick(r, WW), 0.97 + r() * 0.05), rc = pick(r, RC), sd = Math.floor(r() * 256), h = fl * 3.3;
          pbox(pc.x0, pc.z0, pc.x1, pc.z1, 0.15, 0.15 + h, { st: shop ? ST.shop : sd % 3 === 0 ? ST.hist : ST.res, cl: CL.res, c: wc, seed: sd, roof: 'gable', rc: rc, rise: 2.6 + r() * 1.2 });
          if (DET > 0.5 && sd % 4 === 1) { var tx = (pc.x0 + pc.x1) / 2, tz = (pc.z0 + pc.z1) / 2; pfrust(tx, tz, 1.6, 1.6, 0.15 + h + 1, 0.2, 0.2, 0.15 + h + 5.4, { c: rc, st: ST.tile }); }   // 屋頂上一個小尖塔
        });
      }
    };
    /* 景區（z.scene 是一份清單）：水、堤、橋、島、亭、殿、塔、牆、山、茶田、民居、假山、船，加上任意的方塊／旋轉體，全部用平面座標寫在資料裡。
       scene＝{ ground:'grass'|'plaza', items:[{ t, … }], paths:[[x0,z0,x1,z1]…], pw 路寬, hub, spots, gates:[['N'|'S'|'W'|'E', 沿邊的座標, 接到的 x, z]…], trees:{ n, kinds:[…], hmin, hmax }, lamps:[[x,z]…], pos, top } */
    var STN = { plain: 0, res: 1, office: 2, curtain: 3, hist: 4, shop: 5, lilong: 6, stone: 18, brick: 19, palace: 20, redwall: 21, marble: 22, glaze: 23, tile: 17, pave: 10, grass: 11 };
    var COLN = { red: PALC.red, yellow: [224, 190, 104], white: [238, 236, 230], grey: [150, 152, 150], dark: [72, 76, 82], wood: [132, 98, 72], stone: [176, 176, 170], marble: PALC.marble, brick: [168, 104, 84], cream: [232, 220, 196], glass: [150, 180, 204], gold: TILE.gold, green: TILE.green, blue: TILE.blue, teal: TILE.teal, tile: TILE.grey, black: [58, 62, 68], water: null };
    function colOf(c, dflt) { return c == null ? dflt : typeof c === 'string' ? (COLN[c] || dflt) : c; }
    function optOf(o) { o = o || {}; var q = {}; for (var k in o) q[k] = o[k]; if (typeof q.st === 'string') q.st = STN[q.st] || 0; if (typeof q.cl === 'string') q.cl = CL[q.cl] || 0; if (q.c != null) q.c = colOf(q.c); if (q.rc != null) q.rc = colOf(q.rc); if (q.cr != null) q.cr = colOf(q.cr); return q; }
    ZG.scene = function (z, P, r) {
      var S = z.scene || {}, paths = (S.paths || []).map(function (q) { return q.slice(); }), keepE = [], keepR = [], hills = [], late = [], i;
      function gy(x, zz) { var h = 0; hills.forEach(function (f) { h = Math.max(h, f(x, zz)); }); return h; }
      function blocked(x, zz, m) { if (nearPath(x, zz, paths, m == null ? 3.6 : m) || inRects(x, zz, keepR, 2)) return true; for (var k = 0; k < keepE.length; k++) if (inEll(x, zz, keepE[k], 3)) return true; return x < P.x0 + 4 || x > P.x1 - 4 || zz < P.z0 + 4 || zz > P.z1 - 4; }
      if (S.ground === 'plaza') pslab(P.x0, P.z0, P.x1, P.z1, 0.15, C.plaza, m4(ST.pave, 0, 0, 0)); else if (S.ground === 'walk') pslab(P.x0, P.z0, P.x1, P.z1, 0.15, C.walk, m4(ST.pave, 0, 0, 0)); else pslab(P.x0, P.z0, P.x1, P.z1, 0.15, shade(C.green, 1.0), m4(ST.grass, 0, 0, 0), shade(C.walk, 0.95));
      var IT = {
        lake: function (it) { var e = it.e.length < 5 ? it.e.concat([0]) : it.e; pdisc(e[0], e[1], e[2] + 1.4, e[3] + 1.4, 0.18, shade(C.bank, 1.04), null, 30, e[4]); pdisc(e[0], e[1], e[2], e[3], 0.2, WATC, WATM, 30, e[4]); keepE.push(e); if (it.boats) lakeProps(e, it.boats, r, function (x, zz) { return nearPath(x, zz, paths, 6) || inRects(x, zz, keepR, 4); });
          if (it.lamps) for (var a4 = 0.03; a4 < TAU; a4 += it.lamps) { var l4x = Math.cos(a4) * (e[2] + 9.5), l4z = Math.sin(a4) * (e[3] + 9.5), x4 = e[0] + l4x * Math.cos(e[4]) - l4z * Math.sin(e[4]), z4 = e[1] + l4x * Math.sin(e[4]) + l4z * Math.cos(e[4]); if (blocked(x4, z4, 2.2)) continue; plamp(x4, z4, 4.2, 1);
            if (DET > 0) { var b4x = Math.cos(a4 + it.lamps * 0.5) * (e[2] + 8.6), b4z = Math.sin(a4 + it.lamps * 0.5) * (e[3] + 8.6), x5 = e[0] + b4x * Math.cos(e[4]) - b4z * Math.sin(e[4]), z5 = e[1] + b4x * Math.sin(e[4]) + b4z * Math.cos(e[4]); if (!blocked(x5, z5, 2.4)) pbox(x5 - 0.9, z5 - 0.3, x5 + 0.9, z5 + 0.3, 0.2, 0.66, { c: [132, 104, 78], noMap: true }); } }
          if (it.willow !== false) for (var a = 0; a < TAU; a += (it.gap || 0.12)) { var lx = Math.cos(a) * (e[2] + 5), lz = Math.sin(a) * (e[3] + 5), x = e[0] + lx * Math.cos(e[4]) - lz * Math.sin(e[4]), zz = e[1] + lx * Math.sin(e[4]) + lz * Math.cos(e[4]); if (blocked(x, zz, 3.2)) continue; ptree(x, zz, 7 + r() * 2, 2.6 + r() * 0.6, (it.kinds || ['willow'])[Math.floor(a * 9) % (it.kinds || ['willow']).length]); } },
        water: function (it) { var q = it.q; pquad(q[0], q[1], q[2], q[3], 0.2, it.wc && !ICE ? it.wc : WATC, WATM); keepR.push(q); if (it.rim !== false) { if (it.ax === 'x') { rimBox(q[0], q[1] - 0.3, q[2], q[1]); rimBox(q[0], q[3], q[2], q[3] + 0.3); } else { rimBox(q[0] - 0.3, q[1], q[0], q[3]); rimBox(q[2], q[1], q[2] + 0.3, q[3]); } } },
        strip: function (it) { var wat = it.c === 'water'; pstrip(densify(it.pts, it.step || 6), it.w, wat ? WATC : colOf(it.c, C.path), wat ? WATM : it.pave ? m4(ST.pave, 0, 0, 0) : null, it.y == null ? (wat ? 0.2 : it.yg ? 0.24 : 0.19) : it.y, it.yg ? function (x, zz) { return gy(x, zz); } : undefined); },
        causeway: function (it) {   // 堤：一條高出水面的路，兩邊柳樹和桃樹交錯；人沿著它走
          pstrip(densify(it.pts, 6), it.w || 9, C.walk, m4(ST.pave, 0, 0, 0), 0.27); pstrip(densify(it.pts, 6), (it.w || 9) + 2.4, shade(C.bank, 1.02), null, 0.24);
          for (var k = 0; k + 1 < it.pts.length; k++) { var A = it.pts[k], B = it.pts[k + 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L; paths.push([A[0], A[1], B[0], B[1]]);
            for (var d = 5; d < L - 3; d += (it.gap || 9)) [-1, 1].forEach(function (sd) { var x = A[0] + ux * d - uz * sd * ((it.w || 9) / 2 - 1.1), zz = A[1] + uz * d + ux * sd * ((it.w || 9) / 2 - 1.1); if (inRects(x, zz, keepR, 1)) return; ptree(x, zz, 6.5 + r() * 1.5, 2.3, (Math.round(d / (it.gap || 9)) + (sd > 0 ? 1 : 0)) % 2 ? 'willow' : 'peach'); }); }
          (it.bridges || []).forEach(function (b) { pbridge(b[0], b[1], b[2] || 16, (it.w || 9) - 1, b[3] || 'x', b[4]); keepR.push([b[0] - 9, b[1] - 9, b[0] + 9, b[1] + 9]); }); },
        bridge: function (it) { pbridge(it.at[0], it.at[1], it.len || 14, it.w || 5, it.ax || 'x', it.arc); keepR.push([it.at[0] - (it.len || 14) / 2 - 1, it.at[1] - (it.len || 14) / 2 - 1, it.at[0] + (it.len || 14) / 2 + 1, it.at[1] + (it.len || 14) / 2 + 1]); },
        isle: function (it) { pdisc(it.at[0], it.at[1], it.r, it.rz || it.r, 0.25, shade(C.green, 1.0), m4(ST.grass, 0, 0, 0), 20); if (it.pav) ppav(it.at[0], it.at[1], 0.25, it.pr || 3.2, { n: it.pav, tiers: it.tiers || 1, rc: colOf(it.rc, TILE.grey), base: 0.5, map: false }); for (var k = 0; k < (it.trees == null ? 6 : it.trees); k++) { var a = k / (it.trees == null ? 6 : it.trees) * TAU + 0.4; ptree(it.at[0] + Math.cos(a) * it.r * 0.66, it.at[1] + Math.sin(a) * (it.rz || it.r) * 0.66, 6 + r() * 2, 2.3, it.kind || 'willow'); } },
        pav: function (it) { ppav(it.at[0], it.at[1], it.y === 'g' ? 0.15 + gy(it.at[0], it.at[1]) : it.y == null ? 0.15 : it.y, it.r || 3.2, { n: it.n || 4, tiers: it.tiers || 1, rc: colOf(it.rc, TILE.grey), base: it.base == null ? 0.5 : it.base, h: it.h, map: it.map }); keepR.push([it.at[0] - (it.r || 3.2) - 2, it.at[1] - (it.r || 3.2) - 2, it.at[0] + (it.r || 3.2) + 2, it.at[1] + (it.r || 3.2) + 2]); },
        hall: function (it) { var q = it.q, o = optOf(it.o); if (o.rc == null) o.rc = TILE.grey; phall(q[0], q[1], q[2], q[3], it.y === 'g' ? 0.15 + gy((q[0] + q[2]) / 2, (q[1] + q[3]) / 2) : it.y == null ? 0.15 : it.y, o); keepR.push([q[0] - 3, q[1] - 3, q[2] + 3, q[3] + 3]); },
        pagoda: function (it) { ppagoda(it.at[0], it.at[1], it.y === 'g' ? 0.15 + gy(it.at[0], it.at[1]) : it.y == null ? 0.15 : it.y, it.r || 5, it.n || 7, optOf(it.o)); keepR.push([it.at[0] - (it.r || 5) - 3, it.at[1] - (it.r || 5) - 3, it.at[0] + (it.r || 5) + 3, it.at[1] + (it.r || 5) + 3]); },
        wall: function (it) { var q = it.q; pwall(q[0], q[1], q[2], q[3], it.h || 3, it.w || 0.8, { c: colOf(it.c, [236, 234, 228]), cap: colOf(it.cap, [78, 82, 88]), cl: it.lit ? CL.flood : 0, noMap: it.noMap }); },
        hill: function (it) {   // 山：e＝[中心 x, z, 半徑 x, z, 高]；top＝山頂鋪一塊平台；trees＝樹的數量；tea＝一行一行的茶樹
          var e = it.e, fn = function (x, zz) { var dx = (x - e[0]) / (e[2] * 0.4), dz = (zz - e[1]) / (e[3] * 0.4); return Math.max(0, e[4] * Math.exp(-(dx * dx + dz * dz) / 2) * (0.87 + 0.13 * Math.sin(x * 0.067 + e[1] * 0.3) * Math.cos(zz * 0.058 + e[0] * 0.3)) - e[4] * 0.045); }, col = colOf(it.c, shade(C.green, it.tea ? 0.93 : 0.98)), k;
          phill(fn, e[0] - e[2], e[1] - e[3], e[0] + e[2], e[1] + e[3], it.step || 8, col); hills.push(function (x, zz) { return Math.abs(x - e[0]) < e[2] && Math.abs(zz - e[1]) < e[3] ? fn(x, zz) : 0; });
          if (it.top) { var yt = 0.15 + fn(e[0], e[1]), w = wp(e[0], e[1]); lathe(w[0], w[1], [[it.top, yt - 2.4], [it.top, yt + 0.25], [0.05, yt + 0.25]], 18, PALC.marble, M0); ELEV.push(function (px, pz) { return Math.hypot(px - e[0], pz - e[1]) < it.top ? yt + 0.1 : 0; }); hills.push(function (x, zz) { return Math.hypot(x - e[0], zz - e[1]) < it.top ? yt + 0.1 : 0; }); keepE.push([e[0], e[1], it.top, it.top, 0]); }
          if (it.up) { for (k = 0; k + 1 < it.up.length; k++) paths.push([it.up[k][0], it.up[k][1], it.up[k + 1][0], it.up[k + 1][1]]); pstrip(densify(it.up, 3), it.upw || 2.8, it.stairs ? PALC.marbleTop : C.path, null, 0.22, function (x, zz) { return gy(x, zz); }); }
          if (it.tea && DET > 0) for (var zz = e[1] - e[3] * 0.8; zz < e[1] + e[3] * 0.8; zz += (DET > 0.5 ? 6.5 : 11)) for (var x = e[0] - e[2] * 0.82; x < e[0] + e[2] * 0.82; x += 11) { var y0 = fn(x, zz), y1 = fn(x + 10, zz); if (y0 < 0.8 || y1 < 0.8 || nearPath(x + 5, zz, paths, 4) || inRects(x + 5, zz, keepR, 3)) continue; pbeam(x, 0.5 + y0, zz, x + 10, 0.5 + y1, zz, 1.5, [96, 138, 92]); }
          late.push(function () { for (var k2 = 0; k2 < (it.trees || 0) * (DET > 0.5 ? 1 : DET > 0 ? 0.6 : 0.35); k2++) { var tx = e[0] + (r() * 2 - 1) * e[2] * 0.9, tz = e[1] + (r() * 2 - 1) * e[3] * 0.9; if (fn(tx, tz) < 0.6 || blocked(tx, tz, 3.4)) continue; htree(tx, tz, gy(tx, tz), 6 + r() * 4, 2.3 + r() * 1.3, (it.kinds || [null, null, 'pine'])[k2 % (it.kinds || [0, 0, 0]).length]); } }); },   // 山上的樹等這個景區的東西都擺完再種，才避得開後面才放上去的塔和殿
        houses: function (it) { var q = it.q; G[it.typ || 'jiangnan']({ x0: q[0], z0: q[1], x1: q[2], z1: q[3] }, def.districts[it.d] || { floors: [1, 2], tower: [8, 10], typo: [] }, r, [], it.sides || {}); keepR.push(q); },
        rock: function (it) { for (var k = 0; k < (it.n || 3); k++) { var a = k * 2.4, d = k ? (it.r || 3) * 0.6 : 0, hh = (it.h || 4) * (1 - k * 0.22); plathe(it.at[0] + Math.cos(a) * d, it.at[1] + Math.sin(a) * d, [[(it.r || 3) * (1 - k * 0.2), 0.15], [(it.r || 3) * 0.8 * (1 - k * 0.2), hh * 0.5], [(it.r || 3) * 0.45, hh * 0.85], [0.05, hh]], 6, { c: [158, 160, 158] }); } keepR.push([it.at[0] - (it.r || 3) * 1.6, it.at[1] - (it.r || 3) * 1.6, it.at[0] + (it.r || 3) * 1.6, it.at[1] + (it.r || 3) * 1.6]); if (it.map) mapBox(it.at[0] - (it.r || 3), it.at[1] - (it.r || 3), it.at[0] + (it.r || 3), it.at[1] + (it.r || 3), it.h || 4); },
        boat: function (it) { pboat(it.at[0], it.at[1], it.ax === 'x', colOf(it.c, null), it.big); },
        box: function (it) { var q = it.q, o = optOf(it.o), g0 = it.yg ? gy((q[0] + q[2]) / 2, (q[1] + q[3]) / 2) : 0; pbox(q[0], q[1], q[2], q[3], (it.y0 == null ? 0.15 : it.y0) + g0, it.y1 + g0, o); if (it.keep !== false) keepR.push([q[0] - 2, q[1] - 2, q[2] + 2, q[3] + 2]); },
        lathe: function (it) { var o = optOf(it.o); plathe(it.at[0], it.at[1], it.prof, it.seg || 16, o); if (it.keep !== false) { var mr = 0; it.prof.forEach(function (p2) { mr = Math.max(mr, p2[0]); }); keepR.push([it.at[0] - mr - 2, it.at[1] - mr - 2, it.at[0] + mr + 2, it.at[1] + mr + 2]); } },
        frust: function (it) { pfrust(it.at[0], it.at[1], it.a[0], it.a[1], it.y0, it.b[0], it.b[1], it.y1, optOf(it.o), it.rot); },
        beam: function (it) { pbeam(it.a[0], it.a[1], it.a[2], it.b[0], it.b[1], it.b[2], it.w || 0.4, colOf(it.c, [226, 228, 230]), it.cl ? m4(0, 0, CL[it.cl] || 0, 0) : null); },
        disc: function (it) { pdisc(it.at[0], it.at[1], it.r, it.rz || it.r, it.y == null ? 0.19 : it.y, colOf(it.c, C.plaza), it.c === 'water' ? WATM : it.pave ? m4(ST.pave, 0, 0, 0) : null, it.seg || 22); if (it.c === 'water') { var c2 = WATC; pdisc(it.at[0], it.at[1], it.r, it.rz || it.r, 0.2, c2, WATM, it.seg || 22); keepE.push([it.at[0], it.at[1], it.r, it.rz || it.r, 0]); } },
        ramp: function (it) { var q = it.q; pramp(q[0], q[1], q[2], q[3], it.ya, it.yb, colOf(it.c, PALC.marbleTop), it.cl ? m4(0, 0, CL[it.cl] || 0, 0) : null); },   // cl＝斜面晚上會亮（夜間照明的滑雪坡）
        map: function (it) { var q = it.q; mapBox(q[0], q[1], q[2], q[3], it.top, it.y0); },
        glow: function (it) { pglow(it.at[0], it.at[1], it.y || 3, it.c || [246, 206, 150], it.size || 4, it.cl || 6); },
        tree: function (it) { if (it.y != null) { var n0 = DBG ? DBG.trees.length : 0; htree(it.at[0], it.at[1], it.y === 'g' ? gy(it.at[0], it.at[1]) : it.y, it.h || 7, it.r || 2.5, it.kind); if (DBG && it.y !== 'g') DBG.trees.length = n0; } else ptree(it.at[0], it.at[1], it.h || 7, it.r || 2.5, it.kind); },   // y＝種在平台或屋頂上（離地的高度）
        keep: function (it) { if (it.q) keepR.push(it.q); if (it.e) keepE.push(it.e); },   // 只登記「這裡不種樹」的範圍（q＝矩形、e＝橢圓），不產生幾何
        gate: function (it) { streetGate(it); },
        ropeway: function (it) {   // 纜車：兩條鋼索、幾個吊廂、幾根支柱（只是擺著，不會動）。a、b＝[x, y, z]；gy＝支柱腳下的地面高度（給城外的山用）
          var A = it.a, Bq = it.b, dx = Bq[0] - A[0], dz = Bq[2] - A[2], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, c = colOf(it.c, [226, 80, 62]), n = it.n || 4, k, sd;
          for (sd = -1; sd <= 1; sd += 2) pbeam(A[0] - uz * 1.3 * sd, A[1], A[2] + ux * 1.3 * sd, Bq[0] - uz * 1.3 * sd, Bq[1], Bq[2] + ux * 1.3 * sd, it.tk || 0.14, [70, 72, 78]);
          for (k = 0; k < n; k++) { var t = (k + 0.5) / n, s2 = k % 2 ? 1 : -1, x = A[0] + dx * t - uz * 1.3 * s2, zz = A[2] + dz * t + ux * 1.3 * s2, y = A[1] + (Bq[1] - A[1]) * t, cc = k % 3 === 0 ? [240, 240, 236] : c;
            var cs = it.cs || 1; pbox(x - cs, zz - cs, x + cs, zz + cs, y - 1.2 - cs * 2.2, y - 1.2, { c: cc, cr: [70, 72, 78], noMap: true }); pbeam(x, y, zz, x, y - 1.2, zz, 0.1, [70, 72, 78]); if (it.lit) pglow(x, zz, y - 2.3, [255, 236, 200], 2.4, 6); }
          var np = it.pylons == null ? Math.max(0, Math.round(L / 90) - 1) : it.pylons;
          for (k = 1; k <= np; k++) { var t2 = k / (np + 1), px = A[0] + dx * t2, pz = A[2] + dz * t2, py = A[1] + (Bq[1] - A[1]) * t2, w = wp(px, pz), g0 = it.gy ? it.gy(px, pz) : gy(px, pz); pole(w[0], w[1], 0.15 + g0, py, 0.3, [200, 204, 208]); pbeam(px - uz * 1.8, py, pz + ux * 1.8, px + uz * 1.8, py, pz - ux * 1.8, 0.3, [200, 204, 208]); } },
        row: function (it) { var A = it.a, B = it.b, L = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.max(1, Math.round(L / (it.gap || 9))); for (var k = 0; k <= n; k++) { var x = A[0] + (B[0] - A[0]) * k / n, zz = A[1] + (B[1] - A[1]) * k / n; if (it.lamp) plamp(x, zz, 4.4, 1); else if (it.bench) pbox(x - (it.bx ? 0.3 : 0.9), zz - (it.bx ? 0.9 : 0.3), x + (it.bx ? 0.3 : 0.9), zz + (it.bx ? 0.9 : 0.3), 0.18, 0.64, { c: [132, 104, 78], noMap: true }); else if (it.planter) { pbox(x - 1.3, zz - 1.3, x + 1.3, zz + 1.3, 0.15, 0.75, { c: [204, 200, 192], noMap: true }); pbox(x - 1.1, zz - 1.1, x + 1.1, zz + 1.1, 0.75, 1.25, { c: it.fc || [120, 160, 112], noMap: true }); } else if (it.vend) { var vc = [[236, 236, 232], [206, 70, 58], [70, 110, 170]][k % 3]; pbox(x - (it.bx ? 0.36 : 0.52), zz - (it.bx ? 0.52 : 0.36), x + (it.bx ? 0.36 : 0.52), zz + (it.bx ? 0.52 : 0.36), 0.15, 1.95, { c: vc, noMap: true }); pglow(x, zz, 1.3, [236, 244, 255], 2.4, 3); } else if (it.lantern) { plathe(x, zz, [[0.32, 0.15], [0.2, 0.5], [0.2, 1.1], [0.42, 1.2], [0.36, 1.6], [0.5, 1.7], [0.05, 2.05]], 6, { c: [176, 176, 170], noMap: true }); pglow(x, zz, 1.4, [246, 200, 140], 1.6, 6); } else ptree(x, zz, it.h || 7.5, it.r || 2.6, it.kind); } },
        lotus: function (it) { if (ICE) return; pdisc(it.at[0], it.at[1], it.r, it.rz || it.r, 0.215, [118, 158, 112], null, 14); if (DET > 0.5) for (var k = 0; k < 7; k++) { var a = k * 0.9, d = it.r * (0.2 + (k % 3) * 0.24); pbox(it.at[0] + Math.cos(a) * d - 0.3, it.at[1] + Math.sin(a) * d - 0.3, it.at[0] + Math.cos(a) * d + 0.3, it.at[1] + Math.sin(a) * d + 0.3, 0.22, 0.8, { c: [232, 170, 182], noMap: true }); } },
        wheel: function (it) {   // 摩天輪：ax＝輪面沿著 x 或 z；一圈輪框、輻條、吊艙，兩邊各一組 A 字腳
          var R = it.r || 40, n = it.n || 24, hy = R + 7 + (it.y0 || 0), X = it.at[0], Z = it.at[1], ax = it.ax === 'x', k, c = colOf(it.c, [232, 234, 236]), m = m4(0, 0, CL.rainbow, 0);
          function rp(a, rr, off) { var u = Math.cos(a) * rr; return ax ? [X + u, hy + Math.sin(a) * rr, Z + (off || 0)] : [X + (off || 0), hy + Math.sin(a) * rr, Z + u]; }
          for (k = 0; k < n; k++) { var a0 = k / n * TAU, a1 = (k + 1) / n * TAU;
            [-1.2, 1.2].forEach(function (off) { var A = rp(a0, R, off), B = rp(a1, R, off); pbeam(A[0], A[1], A[2], B[0], B[1], B[2], 0.7, c, m); });
            if (k % 2 === 0 || DET > 0.5) { var H0 = rp(a0, 2, 0), H1 = rp(a0, R, 0); pbeam(H0[0], H0[1], H0[2], H1[0], H1[1], H1[2], 0.28, c, m); }
            var G0 = rp(a0, R + 0.2, 0); pbox(G0[0] - 1.5, G0[2] - 1.5, G0[0] + 1.5, G0[2] + 1.5, G0[1] - 3.6, G0[1] - 0.6, { c: [[226, 120, 104], [240, 196, 110], [120, 170, 210], [236, 236, 232]][k % 4], st: ST.curtain, cl: CL.res, seed: k, noMap: true });
            if (DET > 0) pglow(G0[0], G0[2], G0[1], [255, 236, 200], 3.4, 7);
          }
          [-1, 1].forEach(function (sd) { [-1, 1].forEach(function (q) { var fx = ax ? X + q * R * 0.42 : X + sd * 7, fz = ax ? Z + sd * 7 : Z + q * R * 0.42; pbeam(fx, 0.15, fz, ax ? X : X + sd * 2.2, hy, ax ? Z + sd * 2.2 : Z, 1.5, c, null); }); });
          var hb = rp(0, 0, 0); pbox(hb[0] - 2.4, hb[2] - 2.4, hb[0] + 2.4, hb[2] + 2.4, hy - 2.4, hy + 2.4, { c: c, noMap: true });
          pbox(X - (ax ? 14 : 8), Z - (ax ? 8 : 14), X + (ax ? 14 : 8), Z + (ax ? 8 : 14), 0.15, 3.6, { st: ST.shop, cl: CL.shop, c: [228, 224, 216], seed: 4 });
          keepR.push([X - (ax ? R * 0.5 : 10), Z - (ax ? 10 : R * 0.5), X + (ax ? R * 0.5 : 10), Z + (ax ? 10 : R * 0.5)]); },
        deer: function (it) {   // 鹿：n 隻散在半徑 r 裡，有站著有趴著，幾隻公鹿有角；避開小徑和房子，站在坡上也可以
          var BR = [[156, 112, 78], [170, 126, 88], [140, 100, 70]], n = it.n || 6, k;
          for (k = 0; k < n; k++) { var a = k * 2.399 + (it.seed || 0), d = (it.r || 10) * Math.sqrt((k + 0.5) / n), x = it.at[0] + Math.cos(a) * d, zz = it.at[1] + Math.sin(a) * d;
            if (nearPath(x, zz, paths, 1.8) || inRects(x, zz, keepR, 1.2)) continue;
            var ax = k % 2 === 0, lie = k % 4 === 3, c = BR[k % 3], y0 = 0.15 + gy(x, zz) + (lie ? 0.05 : 0.58), L = 0.56, Wd = 0.2, sg = k % 3 === 0 ? 1 : -1;
            pbox(ax ? x - L : x - Wd, ax ? zz - Wd : zz - L, ax ? x + L : x + Wd, ax ? zz + Wd : zz + L, y0, y0 + 0.42, { c: c, cr: c, noMap: true });
            var hx = ax ? x + sg * (L + 0.08) : x, hz = ax ? zz : zz + sg * (L + 0.08); pbox(hx - 0.15, hz - 0.15, hx + 0.15, hz + 0.15, y0 + 0.3, y0 + 0.84, { c: c, cr: c, noMap: true });
            var tx = ax ? x - sg * (L + 0.02) : x, tz = ax ? zz : zz - sg * (L + 0.02); pbox(tx - 0.12, tz - 0.12, tx + 0.12, tz + 0.12, y0 + 0.14, y0 + 0.4, { c: [240, 236, 226], cr: [240, 236, 226], noMap: true });
            if (!lie) [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) { var lx = ax ? x + q[0] * (L - 0.1) : x + q[1] * 0.12, lz = ax ? zz + q[1] * 0.12 : zz + q[0] * (L - 0.1), w = wp(lx, lz); pole(w[0], w[1], y0 - 0.58, y0 + 0.02, 0.05, shade(c, 0.85)); });
            if (k % 5 === 0 && DET > 0) { pbeam(hx, y0 + 0.84, hz, hx + (ax ? 0 : 0.32), y0 + 1.3, hz + (ax ? 0.32 : 0), 0.05, [120, 100, 80]); pbeam(hx, y0 + 0.84, hz, hx - (ax ? 0 : 0.32), y0 + 1.3, hz - (ax ? 0.32 : 0), 0.05, [120, 100, 80]); } } },
        panda: function (it) {   // 熊貓（幾個簡單的黑白圓球）：n 隻散在半徑 r 裡，有的坐著有的趴著
          for (var k = 0; k < (it.n || 3); k++) { var a = k * 2.4 + 0.5, d = (it.r || 5) * (0.25 + 0.75 * ((k * 37) % 10) / 10), x = it.at[0] + Math.cos(a) * d, zz = it.at[1] + Math.sin(a) * d, lie = k % 3 === 2, W0 = [240, 240, 234], K0 = [44, 44, 46];
            plathe(x, zz, lie ? [[0.05, 0.2], [0.62, 0.3], [0.62, 0.62], [0.05, 0.78]] : [[0.05, 0.2], [0.52, 0.3], [0.56, 0.72], [0.34, 1.0], [0.05, 1.04]], 8, { c: W0, noMap: true });
            var hx = x + (lie ? 0.62 : 0), hy = lie ? 0.42 : 0.98; plathe(hx, zz, [[0.05, hy], [0.32, hy + 0.12], [0.33, hy + 0.36], [0.05, hy + 0.5]], 8, { c: W0, noMap: true });
            pbox(hx - 0.34, zz - 0.3, hx - 0.18, zz - 0.14, hy + 0.42, hy + 0.58, { c: K0, noMap: true }); pbox(hx - 0.34, zz + 0.14, hx - 0.18, zz + 0.3, hy + 0.42, hy + 0.58, { c: K0, noMap: true });
            pbox(x - 0.2, zz - 0.66, x + 0.2, zz - 0.46, 0.2, lie ? 0.5 : 0.8, { c: K0, noMap: true }); pbox(x - 0.2, zz + 0.46, x + 0.2, zz + 0.66, 0.2, lie ? 0.5 : 0.8, { c: K0, noMap: true });
            if (DET > 0.5) { pole(wp(x + 1.1, zz + 0.4)[0], wp(x + 1.1, zz + 0.4)[1], 0.15, 1.3, 0.03, [130, 170, 110]); pole(wp(x + 1.2, zz + 0.2)[0], wp(x + 1.2, zz + 0.2)[1], 0.15, 1.0, 0.03, [130, 170, 110]); } }
          keepR.push([it.at[0] - (it.r || 5) - 1, it.at[1] - (it.r || 5) - 1, it.at[0] + (it.r || 5) + 1, it.at[1] + (it.r || 5) + 1]); },
        tables: function (it) {   // 露天茶座：一格一格的小方桌、竹椅，隔幾桌一把傘
          var q = it.q, k = 0; for (var x = q[0] + 1.5; x < q[2] - 1; x += (it.gap || 3.4)) for (var zz = q[1] + 1.5; zz < q[3] - 1; zz += (it.gap || 3.4), k++) {
            pbox(x - 0.42, zz - 0.42, x + 0.42, zz + 0.42, 0.72, 0.8, { c: [150, 118, 88], noMap: true }); pbox(x - 0.06, zz - 0.06, x + 0.06, zz + 0.06, 0.15, 0.72, { c: [120, 96, 72], noMap: true });
            if (DET > 0) [[-0.85, 0], [0.85, 0], [0, -0.85], [0, 0.85]].forEach(function (c2, ci) { if ((k + ci) % 4 === 3) return; pbox(x + c2[0] - 0.22, zz + c2[1] - 0.22, x + c2[0] + 0.22, zz + c2[1] + 0.22, 0.15, 0.56, { c: [204, 178, 118], noMap: true }); });
            if (k % 3 === 0) { var w = wp(x + 0.6, zz + 0.6); pole(w[0], w[1], 0.15, 2.5, 0.04, [120, 110, 100]); plathe(x + 0.6, zz + 0.6, [[1.7, 2.2], [0.05, 2.7]], 8, { c: k % 2 ? [116, 160, 150] : [232, 222, 198], noMap: true }); }
          } keepR.push(q); },
        sail: function (it) {   // 帆船：白色船身、桅杆、一面三角帆
          var x = it.at[0], zz = it.at[1], ax = it.ax === 'x', L = it.big ? 5 : 3.4; pbox(x - (ax ? L : 0.9), zz - (ax ? 0.9 : L), x + (ax ? L : 0.9), zz + (ax ? 0.9 : L), it.y || 0.1, (it.y || 0.1) + 0.7, { c: [240, 240, 236], noMap: true });
          var w = wp(x, zz), H = it.big ? 11 : 7.5; pole(w[0], w[1], (it.y || 0.1) + 0.7, H, 0.07, [210, 212, 214]);
          if (it.sail !== false) { var sc = it.c || [246, 244, 238], y0 = (it.y || 0.1) + 1.6; pbeam(x + (ax ? L * 0.35 : 0), y0 + (H - y0) * 0.25, zz + (ax ? 0 : L * 0.35), x + (ax ? 0.2 : 0), y0 + (H - y0) * 0.5, zz + (ax ? 0 : 0.2), (H - y0) * 0.5, sc); } },
        dome: function (it) {   // 圓頂（半球）
          var R = it.r || 6, y = it.y == null ? 0.15 : it.y === 'g' ? 0.15 + gy(it.at[0], it.at[1]) : it.y, pr = [[R, y], [R, y + (it.drum || 3)]], k; for (k = 1; k <= 6; k++) { var a = k / 6 * Math.PI / 2; pr.push([Math.max(0.05, R * Math.cos(a)), y + (it.drum || 3) + R * Math.sin(a) * (it.sq || 1)]); }
          plathe(it.at[0], it.at[1], pr, it.seg || 14, optOf(it.o)); keepR.push([it.at[0] - R - 2, it.at[1] - R - 2, it.at[0] + R + 2, it.at[1] + R + 2]); },
        torii: function (it) { toriiAt(it.at[0], it.at[1], it.ax === 'x' ? 0 : 1, it.ax === 'x' ? 1 : 0, it.s || 1, it.y === 'g' ? gy(it.at[0], it.at[1]) : 0, colOf(it.c, [206, 70, 52])); },
        toriirow: function (it) {   // 千本鳥居：沿著一條線密密地排（a→b），可以排在山坡上
          var A = it.a, Bq = it.b, L = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]), ux = (Bq[0] - A[0]) / L, uz = (Bq[1] - A[1]) / L, n = Math.max(1, Math.round(L / (it.gap || 2.4))), k; if (DET <= 0) n = Math.ceil(n / 3); else if (DET <= 0.5) n = Math.ceil(n / 2);
          for (k = 0; k <= n; k++) { var x = A[0] + (Bq[0] - A[0]) * k / n, zz = A[1] + (Bq[1] - A[1]) * k / n; toriiAt(x, zz, -uz, ux, it.s || 0.62, gy(x, zz), [214, 78, 52]); } },
        tenshu: function (it) {   // 天守：石垣上一層一層往上收的白牆和灰瓦，最上面一條屋脊
          var x = it.at[0], zz = it.at[1], S0 = it.s || 22, n = it.n || 5, y = it.y === 'g' ? 0.15 + gy(x, zz) : it.y == null ? 0.15 : it.y, bh = it.base == null ? 9 : it.base, wc = colOf(it.c, [240, 240, 236]), rc = colOf(it.rc, [96, 102, 108]), hw = S0 * 0.6, hd = S0 * 0.5, k;
          pfrust(x, zz, hw + 5, hd + 5, y, hw + 0.8, hd + 0.8, y + bh, { c: [152, 148, 140], st: ST.stone }); y += bh;
          for (k = 0; k < n; k++) { var fh = 4.8 - k * 0.3, last = k === n - 1, nw = hw * 0.8, nd = hd * 0.8;
            pbox(x - hw, zz - hd, x + hw, zz + hd, y, y + fh, { c: wc, st: ST.plain, cl: CL.flood, noMap: true }); pbox(x - hw - 0.05, zz - hd - 0.05, x + hw + 0.05, zz + hd + 0.05, y + fh * 0.42, y + fh * 0.62, { c: [70, 72, 76], noMap: true });
            pfrust(x, zz, hw + 1.9, hd + 1.9, y + fh - 0.3, last ? hw * 0.96 : nw + 0.2, last ? 0.25 : nd + 0.2, y + fh + (last ? 3.6 : 1.7), { c: rc, st: ST.tile });
            y += fh + (last ? 3.6 : 1.4); hw = nw; hd = nd; }
          pbox(x - hw / 0.8 * 0.96 - 0.2, zz - 0.3, x - hw / 0.8 * 0.96 + 0.5, zz + 0.3, y - 0.2, y + 1.1, { c: [222, 180, 80], noMap: true }); pbox(x + hw / 0.8 * 0.96 - 0.5, zz - 0.3, x + hw / 0.8 * 0.96 + 0.2, zz + 0.3, y - 0.2, y + 1.1, { c: [222, 180, 80], noMap: true });
          mapBox(x - S0 * 0.6 - 5, zz - S0 * 0.5 - 5, x + S0 * 0.6 + 5, zz + S0 * 0.5 + 5, y); keepR.push([x - S0 * 0.6 - 7, zz - S0 * 0.5 - 7, x + S0 * 0.6 + 7, zz + S0 * 0.5 + 7]); },
        lattice: function (it) {   // 四腳鐵塔：四根斜柱往上收、一圈一圈的橫樑和斜撐、平台、桅杆。c／c2＝一段一段交替的塗裝
          var x = it.at[0], zz = it.at[1], H = it.h, B0 = it.w || H * 0.26, c1 = colOf(it.c, [226, 90, 60]), c2 = it.c2 ? colOf(it.c2) : c1, lv = it.levels || 8, fr = it.frac || 0.8, tk = it.tk || 1, m = it.lit === false ? null : m4(0, 0, CL.flood, 0), k;
          function hwAt(t) { return B0 / 2 * Math.pow(1 - t, it.curve || 1.7) + (it.top || 1.3) * t; }
          for (k = 0; k < lv; k++) { var t0 = k / lv * fr, t1 = (k + 1) / lv * fr, a = hwAt(t0 / fr * 0.999), b = hwAt(t1 / fr * 0.999), y0 = 0.15 + H * t0, y1 = 0.15 + H * t1, cc = k % 2 ? c2 : c1;
            [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q, i) { var n2 = [[1, -1], [1, 1], [-1, 1], [-1, -1]][i];
              pbeam(x + q[0] * a, y0, zz + q[1] * a, x + q[0] * b, y1, zz + q[1] * b, tk, cc, m); pbeam(x + q[0] * b, y1, zz + q[1] * b, x + n2[0] * b, y1, zz + n2[1] * b, tk * 0.6, cc, m);
              if (DET > 0) pbeam(x + q[0] * a, y0, zz + q[1] * a, x + n2[0] * b, y1, zz + n2[1] * b, tk * 0.4, cc, m); }); }
          (it.decks || []).forEach(function (dk) { var hw = hwAt(dk[0] / fr * 0.999) + (dk[2] == null ? 2 : dk[2]); pbox(x - hw, zz - hw, x + hw, zz + hw, 0.15 + H * dk[0], 0.15 + H * dk[0] + (dk[1] || 4), { c: [236, 236, 232], st: ST.curtain, cl: CL.office, seed: 3, noMap: true }); });
          pbeam(x, 0.15 + H * fr, zz, x, 0.15 + H, zz, (it.top || 1.3) * 1.3, c1, m); pglow(x, zz, 0.15 + H + 1, [255, 90, 80], -8, 5);
          if (it.glow !== false) for (k = 1; k <= 5; k++) pglow(x, zz, 0.15 + H * fr * k / 5.5, it.gc || [255, 170, 90], 9 + (5 - k) * 2, 6);
          pbox(x - 3, zz - 3, x + 3, zz + 3, 0.15, 5, { c: [226, 226, 222], st: ST.shop, cl: CL.shop }); keepR.push([x - B0 / 2 - 2, zz - B0 / 2 - 2, x + B0 / 2 + 2, zz + B0 / 2 + 2]); },
        rail: function (it) {   // 高架鐵道和一列電車（只是擺著，不會開）：a→b 要是正東西或正南北；人從橋下走過去
          var A = it.a, Bq = it.b, ax = Math.abs(Bq[0] - A[0]) > Math.abs(Bq[1] - A[1]), u0 = ax ? Math.min(A[0], Bq[0]) : Math.min(A[1], Bq[1]), u1 = ax ? Math.max(A[0], Bq[0]) : Math.max(A[1], Bq[1]), v = ax ? A[1] : A[0], y = it.y || 9, u, k, CC = { c: [176, 176, 172], noMap: true };
          function Q(a0, b0, a1, b1) { return ax ? [a0, b0, a1, b1] : [b0, a0, b1, a1]; }
          var q = Q(u0, v - 3.6, u1, v + 3.6); pbox(q[0], q[1], q[2], q[3], y - 1.1, y, CC);
          [-3.5, 3.5].forEach(function (o2) { var q2 = Q(u0, v + o2 - 0.12, u1, v + o2 + 0.12); pbox(q2[0], q2[1], q2[2], q2[3], y, y + 1.0, { c: [200, 200, 196], noMap: true }); });
          for (u = u0 + 8; u < u1 - 4; u += 26) { var q3 = Q(u - 0.9, v - 1.1, u + 0.9, v + 1.1); pbox(q3[0], q3[1], q3[2], q3[3], 0.15, y - 1.1, CC); }
          var n = it.cars || 6, t0 = u0 + (u1 - u0 - n * 20.4) * (it.pos == null ? 0.5 : it.pos), col = colOf(it.c, [150, 196, 110]);
          for (k = 0; k < n; k++) { var c0 = t0 + k * 20.4, q4 = Q(c0, v - 2.1 + (it.off || 0), c0 + 19.8, v - 2.1 + (it.off || 0) + 2.9), q5 = Q(c0 - 0.02, v - 2.14 + (it.off || 0), c0 + 19.82, v - 2.1 + (it.off || 0) + 2.94);
            pbox(q4[0], q4[1], q4[2], q4[3], y + 0.35, y + 3.5, { c: [226, 228, 230], st: ST.curtain, cl: CL.res, seed: k, fh: 3.2, bay: 2.2, noMap: true }); pbox(q5[0], q5[1], q5[2], q5[3], y + 0.6, y + 1.15, { c: col, noMap: true }); } },
        arcade: function (it) {   // 商店街的拱廊（只有骨架，看得到底下的人）：兩排柱子、每隔一段一道橫樑、頂上兩條縱樑
          var A = it.a, Bq = it.b, L = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]), ux = (Bq[0] - A[0]) / L, uz = (Bq[1] - A[1]) / L, hw = (it.w || 9) / 2, y = it.y || 8, c = colOf(it.c, [226, 228, 230]), k, n = Math.max(1, Math.round(L / 9));
          for (k = 0; k <= n; k++) { var x = A[0] + (Bq[0] - A[0]) * k / n, zz = A[1] + (Bq[1] - A[1]) * k / n, lx = x - uz * hw, lz = zz + ux * hw, rx = x + uz * hw, rz = zz - ux * hw, wl = wp(lx, lz), wr = wp(rx, rz);
            pole(wl[0], wl[1], 0.15, y, 0.14, c); pole(wr[0], wr[1], 0.15, y, 0.14, c); pbeam(lx, y, lz, x, y + 1.6, zz, 0.3, c); pbeam(x, y + 1.6, zz, rx, y, rz, 0.3, c);
            if (k % 2 === 0) pglow(x, zz, y - 0.6, [250, 236, 200], 4, 6); }
          pbeam(A[0], y + 1.6, A[1], Bq[0], y + 1.6, Bq[1], 0.3, c); pbeam(A[0] - uz * hw, y, A[1] + ux * hw, Bq[0] - uz * hw, y, Bq[1] + ux * hw, 0.3, c); pbeam(A[0] + uz * hw, y, A[1] - ux * hw, Bq[0] + uz * hw, y, Bq[1] - ux * hw, 0.3, c); },
        zebra: function (it) {   // 斑馬線：a→b 是人走的方向，一條一條白槓橫在路上
          var A = it.a, Bq = it.b, L = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]), ux = (Bq[0] - A[0]) / L, uz = (Bq[1] - A[1]) / L, hw = (it.w || 5) / 2, st = DET > 0.5 ? 1.1 : 2.2, t;
          for (t = 0.5; t < L - 0.3; t += st) { var x = A[0] + ux * t, zz = A[1] + uz * t; pstrip([[x - uz * hw, zz + ux * hw], [x + uz * hw, zz - ux * hw]], st * 0.5, [236, 236, 230], null, it.y || 0.17); } },
        sign: function (it) {   // scr＝樓面上的大螢幕（會換畫面），不然就是一塊招牌
          if (!it.scr) return psign(it.at[0], it.at[1], it.y || 8, it.w || 8, it.h || 4, 0.3, it.c || [236, 84, 84], it.ax !== 'z');
          var ax = it.ax !== 'z', w = it.w || 8, h = it.h || 4, y = it.y || 8, x = it.at[0], zz = it.at[1], c = colOf(it.c, [120, 200, 240]);
          pbox(ax ? x - w / 2 - 0.4 : x - 0.12, ax ? zz - 0.12 : zz - w / 2 - 0.4, ax ? x + w / 2 + 0.4 : x + 0.12, ax ? zz + 0.12 : zz + w / 2 + 0.4, y - 0.4, y + h + 0.4, { c: [40, 42, 46], noMap: true });
          pbox(ax ? x - w / 2 : x - 0.3, ax ? zz - 0.3 : zz - w / 2, ax ? x + w / 2 : x + 0.3, ax ? zz + 0.3 : zz + w / 2, y, y + h, { c: c, st: ST.screen, cl: CL.sign, noMap: true, seed: it.seed || Math.round(w + h + y) });
          pglow(x, zz, y + h / 2, c, Math.min(13, w * 0.45), 3); },
        lmglow: function (it) { for (var k = 0; k < (it.n || 6); k++) { var a = k / (it.n || 6) * TAU; pglow(it.at[0] + Math.cos(a) * it.r, it.at[1] + Math.sin(a) * it.r, it.y, it.c || [255, 214, 150], it.size || 3, 6); } }
      };
      (S.items || []).forEach(function (it) { if ((it.winter && !ICE) || (it.summer && ICE) || (it.season && it.season.indexOf(SEAN) < 0)) return; if (IT[it.t]) IT[it.t](it); }); late.forEach(function (f) { f(); });   // winter／summer：只在結冰的冬天／不結冰的季節才有；season：只在寫到的季節才有（'winter'、'summer autumn'…）
      if (S.pw !== 0) pathStrips(paths.filter(function (q) { return !q[4]; }).filter(function (q) { return gy(q[0], q[1]) < 0.3 && gy(q[2], q[3]) < 0.3; }), S.pw || 3, S.pc ? colOf(S.pc) : null);
      var TR = S.trees; if (TR && TR.n) treesAvoid(inset(P, 3.6), Math.round(TR.n * (DET > 0.5 ? 1 : DET > 0 ? 0.6 : 0.35)), r, function (x, zz) { return blocked(x, zz, 4) || gy(x, zz) > 0.3; }, TR.kinds ? function (rr) { return TR.kinds[Math.floor(rr() * TR.kinds.length)]; } : null, TR.hmin || 6.5, TR.hmax || 10);
      (S.lamps || []).forEach(function (q) { plamp(q[0], q[1], 4.4, 1); });
      var gates = (S.gates || []).map(function (g) { return g[0] === 'N' ? [g[1], P.z0, g[2], g[3]] : g[0] === 'S' ? [g[1], P.z1, g[2], g[3]] : g[0] === 'W' ? [P.x0, g[1], g[2], g[3]] : g[0] === 'E' ? [P.x1, g[1], g[2], g[3]] : g; });
      if (S.pw !== 0) pathStrips(gates.map(function (g) { return [g[0], g[1], g[2], g[3]]; }), S.pw || 3, S.pc ? colOf(S.pc) : null);
      return { pos: S.pos || [(P.x0 + P.x1) / 2, (P.z0 + P.z1) / 2], top: S.top || 6, hub: S.hub || [gates[0][2], gates[0][3]], spots: S.spots || [S.hub || [gates[0][2], gates[0][3]]], gates: gates, paths: paths };
    };
    ZG.lm = function (z, P, r) {
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, C.walk, m4(ST.pave, 0, 0, 0));
      var res = LM[z.lm](P, r) || {};
      return res;
    };

    // ---------- 地面、水岸 ----------
    /* 地面是一格一格的路面色方塊，挖掉水域（def.water 的矩形，加上可有可無的兩個圓角 fillet／tip）；岸壁照 def.banks 畫。
       沒有大河的城市（北京）water 是空的，湖與護城河由分區自己鋪在地面上 */
    (function ground() {
      var O = def.outer, t = def.tip, f = def.fillet, cut = {}, xs = [], zs = [], i, j, v;
      for (v = -O; v <= O; v += 100) { cut['x' + v] = 1; cut['z' + v] = 1; }
      (def.water || []).forEach(function (w) { [w[0], w[2]].forEach(function (x) { if (x > -O && x < O) cut['x' + x] = 1; }); [w[1], w[3]].forEach(function (z) { if (z > -O && z < O) cut['z' + z] = 1; }); });
      if (t) { cut['x' + (t.x + t.r)] = 1; cut['z' + (t.z + t.r)] = 1; } if (f) { cut['x' + (f.x + f.r)] = 1; cut['z' + (f.z + f.r)] = 1; }
      Object.keys(cut).forEach(function (k) { (k[0] === 'x' ? xs : zs).push(+k.slice(1)); }); xs.sort(function (a, b) { return a - b; }); zs.sort(function (a, b) { return a - b; });
      var mr = m4(ST.road, 0, 0, 0);
      for (i = 0; i + 1 < xs.length; i++) for (j = 0; j + 1 < zs.length; j++) {
        var cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
        if (t && cx > t.x && cx < t.x + t.r && cz > t.z && cz < t.z + t.r) continue;
        if (f && cx > f.x && cx < f.x + f.r && cz > f.z && cz < f.z + f.r) continue;
        if (isWater(cx, cz)) continue;
        pquad(xs[i], zs[j], xs[i + 1], zs[j + 1], 0, C.road, mr, (xs[i + 1] - xs[i]) / 4, (zs[j + 1] - zs[j]) / 4);
      }
      if (f) {   // 外彎補地：角點到圓弧的扇形（綠地）
        var n = 14, pts = [wp(f.x, f.z)]; for (i = 0; i <= n; i++) { var a = Math.PI + i / n * Math.PI / 2; pts.push(wp(f.x + f.r + Math.cos(a) * f.r, f.z + f.r + Math.sin(a) * f.r)); }
        var g0 = M.v(pts[0][0], 0, pts[0][1], 0, 1, 0, shade(C.green, 0.98), 0, 0, m4(ST.grass, 0, 0, 0)); for (i = 1; i + 1 < pts.length; i++) { var g1 = M.v(pts[i][0], 0, pts[i][1], 0, 1, 0, shade(C.green, 0.98), 0, 0, m4(ST.grass, 0, 0, 0)), g2 = M.v(pts[i + 1][0], 0, pts[i + 1][1], 0, 1, 0, shade(C.green, 0.98), 0, 0, m4(ST.grass, 0, 0, 0)); M.t(g0, g1, g2); M.t(g0, g2, g1); }
        var rr = rng(99); for (i = 0; i < 40; i++) { var an = Math.PI + rr() * Math.PI / 2, rd = f.r + 6 + rr() * (f.r * 0.38), tx = f.x + f.r + Math.cos(an) * rd, tz = f.z + f.r + Math.sin(an) * rd; if (tx > f.x + 4 && tz > f.z + 4) ptree(tx, tz, 7 + rr() * 4, 2.8); }
      }
      // 岸壁（兩面都畫，省得推繞向）。def.banks(O) 回傳幾條折線，點是 [x, z] 或 { arc: [圓心 x, z, 半徑, 起角, 終角, 分段] }
      function bank(pl) {
        for (var k = 0; k + 1 < pl.length; k++) {
          var A = pl[k], B = pl[k + 1], len = Math.hypot(B[0] - A[0], B[1] - A[1]), seg = Math.max(1, Math.round(len / 60));
          for (var s = 0; s < seg; s++) { var p = wp(A[0] + (B[0] - A[0]) * s / seg, A[1] + (B[1] - A[1]) * s / seg), q = wp(A[0] + (B[0] - A[0]) * (s + 1) / seg, A[1] + (B[1] - A[1]) * (s + 1) / seg); M.q(p[0], -2.4, p[1], q[0], -2.4, q[1], q[0], 0.01, q[1], p[0], 0.01, p[1], C.bank, 0, 0, 1, 1, M0); M.q(q[0], -2.4, q[1], p[0], -2.4, p[1], p[0], 0.01, p[1], q[0], 0.01, q[1], C.bank, 0, 0, 1, 1, M0); }
        }
      }
      (def.banks ? def.banks(O) : []).forEach(function (pl) { var o = []; pl.forEach(function (q) { if (q.arc) { var c = q.arc; for (var k = 0; k <= c[5]; k++) { var a = c[3] + (c[4] - c[3]) * k / c[5]; o.push([c[0] + Math.cos(a) * c[2], c[1] + Math.sin(a) * c[2]]); } } else o.push(q); }); bank(o); });
    })();

    mark('ground');
    // ---------- 街區 ----------
    function sidesOf(c) { return { N: inList(def.commercial, 'z', c.lines.N, (c.x0 + c.x1) / 2), S: inList(def.commercial, 'z', c.lines.S, (c.x0 + c.x1) / 2), W: inList(def.commercial, 'x', c.lines.W, (c.z0 + c.z1) / 2), E: inList(def.commercial, 'x', c.lines.E, (c.z0 + c.z1) / 2) }; }
    cells.forEach(function (c) {
      var P = c.P; if (P.x1 - P.x0 < 12 || P.z1 - P.z0 < 12) return;
      var cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2, dk = c.zone ? c.zone.type : def.district(cx, cz), d = def.districts[dk] || def.districts[def.fallbackDistrict || 'huangpu'], r = rng(hash3(c.x0, c.z0, def.seed));
      pslab(P.x0, P.z0, P.x1, P.z1, 0.15, dk === 'bazaar' || dk === 'xintiandi' || dk === 'lanes' ? shade(C.plaza, 0.98) : C.walk);
      var B = inset(P, 3), res = [];
      c.pois.forEach(function (p) {
        if (!p.lot) return; poiBuilding(p, r, dk); res.push(grow(p.lot, 1.2));
        /* 店門口到街上留一條弄堂（3.2 m 寬，別的房子不蓋在這裡）：店開在街廓裡面時，人是從弄堂口走進去的，不會穿過前排的房子 */
        var a = p.lot, sd = p.side || 'S', mx = (a.x0 + a.x1) / 2, mz = (a.z0 + a.z1) / 2;
        res.push(sd === 'S' ? { x0: mx - 1.6, x1: mx + 1.6, z0: a.z1, z1: B.z1 + 0.5 } : sd === 'N' ? { x0: mx - 1.6, x1: mx + 1.6, z0: B.z0 - 0.5, z1: a.z0 } : sd === 'E' ? { x0: a.x1, x1: B.x1 + 0.5, z0: mz - 1.6, z1: mz + 1.6 } : { x0: B.x0 - 0.5, x1: a.x0, z0: mz - 1.6, z1: mz + 1.6 });
      });
      pois.forEach(function (p) {   // 沒有自己房子的地點（像「田子坊」指的是一整片巷弄）落在街廓裡：留一個小天井，和一條通到最近那條街的弄堂
        if (p.lot || p.street || !p.lp || p.k === 'metro') return; var x = p.lp[0], z = p.lp[1]; if (x < B.x0 + 1 || x > B.x1 - 1 || z < B.z0 + 1 || z > B.z1 - 1) return;
        var dN = z - B.z0, dS = B.z1 - z, dW = x - B.x0, dE = B.x1 - x, mn = Math.min(dN, dS, dW, dE);
        res.push({ x0: x - 4.5, x1: x + 4.5, z0: z - 4.5, z1: z + 4.5 });
        res.push(mn === dS ? { x0: x - 1.6, x1: x + 1.6, z0: z, z1: B.z1 + 0.5 } : mn === dN ? { x0: x - 1.6, x1: x + 1.6, z0: B.z0 - 0.5, z1: z } : mn === dE ? { x0: x, x1: B.x1 + 0.5, z0: z - 1.6, z1: z + 1.6 } : { x0: B.x0 - 0.5, x1: x, z0: z - 1.6, z1: z + 1.6 });
      });
      var typ = dk;
      if (!G[dk]) { var x = r(), acc = 0; typ = d.typo[d.typo.length - 1][0]; for (var i = 0; i < d.typo.length; i++) { acc += d.typo[i][1]; if (x < acc) { typ = d.typo[i][0]; break; } } }
      c.typ = typ; c.dk = dk;
      G[typ](B, d, r, res, sidesOf(c));
    });
    mark('blocks');
    zones.forEach(function (z) {
      if (z.cells) return;
      var R = z.rect, r = rng(hash3(R[0], R[1], def.seed + 1)), P;
      if (z.free) P = { x0: R[0], z0: R[1], x1: R[2], z1: R[3] };
      else P = { x0: R[0] + halfW('x', R[0], (R[1] + R[3]) / 2), x1: R[2] - halfW('x', R[2], (R[1] + R[3]) / 2), z0: R[1] + halfW('z', R[1], (R[0] + R[2]) / 2), z1: R[3] - halfW('z', R[3], (R[0] + R[2]) / 2) };
      z.P = P; z.info = ZG[z.type] ? ZG[z.type](z, P, r) : null;
    });
    (def.links || []).forEach(function (l) { if (l.type === 'bridge') { bridge(l); if (l.lit || l.lm === 'cable') bridgeExtras(l); } });
    mark('zones');
    // 界外：低細節的街廓，讓城市一路延伸到霧裡
    (function outskirts() {
      var O = def.outer, b = def.bounds, s = 170, x, z, r = rng(4242), OH = def.outerHills || [];
      /* 城外的山（def.outerHills：[[中心 x, z, 半徑 x, z, 高, 樹的數量]]）：盆地城市四周的山，山腳下不蓋街廓 */
      function ohf(e) { return function (px, pz) { var dx = (px - e[0]) / (e[2] * 0.4), dz = (pz - e[1]) / (e[3] * 0.4); return Math.max(0, e[4] * Math.exp(-(dx * dx + dz * dz) / 2) * (0.85 + 0.15 * Math.sin(px * 0.011 + e[1] * 0.3) * Math.cos(pz * 0.013 + e[0] * 0.3)) - e[4] * 0.045); }; }
      function inOH(px, pz) { for (var k = 0; k < OH.length; k++) { var e = OH[k], dx = (px - e[0]) / e[2], dz = (pz - e[1]) / e[3]; if (dx * dx + dz * dz < 1.08) return true; } return false; }
      OH.forEach(function (e, k) {
        var fn = ohf(e), rr = rng(977 + k), n = Math.round((e[5] == null ? 260 : e[5]) * (DET > 0.5 ? 1 : DET > 0 ? 0.5 : 0.25)), kinds = def.outerTrees || ['cedar', null, 'pine', null], i;
        phill(fn, e[0] - e[2], e[1] - e[3], e[0] + e[2], e[1] + e[3], Math.max(30, Math.min(e[2], e[3]) / 12), shade(C.green, 0.9));
        for (i = 0; i < n; i++) { var tx = e[0] + (rr() * 2 - 1) * e[2] * 0.8, tz = e[1] + (rr() * 2 - 1) * e[3] * 0.8, y = fn(tx, tz); if (y < 3) continue; htree(tx, tz, y, 11 + rr() * 7, 4.5 + rr() * 2.5, kinds[i % kinds.length]); }
      });
      for (x = -O; x < O; x += s) for (z = -O; z < O; z += s) {
        var cx = x + s / 2, cz = z + s / 2; if (cx > b.x0 - 20 && cx < b.x1 + 20 && cz > b.z0 - 20 && cz < b.z1 + 20) continue;
        if (OH.length && inOH(cx, cz)) continue;
        if (isWater(x + 12, z + 12) || isWater(x + s - 12, z + s - 12) || isWater(x + 12, z + s - 12) || isWater(x + s - 12, z + 12) || isWater(cx, cz)) continue;
        pslab(x + 9, z + 9, x + s - 9, z + s - 9, 0.15, C.walk);
        var n = 2 + Math.floor(r() * 3);
        for (var i = 0; i < n; i++) { var w = 26 + r() * 60, d = 18 + r() * 40, bx = x + 14 + r() * (s - 28 - w), bz = z + 14 + r() * (s - 28 - d), fl = def.outerLow ? ri(r, 2, 5) : r() < 0.15 ? ri(r, 14, 30) : ri(r, 3, 9); pbox(bx, bz, bx + w, bz + d, 0.15, 0.15 + fl * 3.2, { st: ST.res, cl: CL.res, c: shade(pick(r, WALLS), 0.97 + r() * 0.05), seed: Math.floor(r() * 256), noMap: true }); }
      }
    })();

    mark('outskirts');
    // ---------- 街道：標線、斑馬線、行道樹、路燈 ----------
    boxIndex(); roadIndex(); placeLamps();   // 房子到這裡全部蓋完了：建外框與車道的索引，先放分區裡的路燈
    edges.forEach(function (e) {
      if (e.dead || !WALK[e.type] || e.type === 'door') return;
      var A = nodes[e.a], B = nodes[e.b], dx = B.x - A.x, dz = B.z - A.z, len = Math.hypot(dx, dz), hw = e.w / 2; if (len < 1) return;
      dx /= len; dz /= len; var nx = -dz, nz = dx;
      /* 兩側的人行道上人走在離路緣多遠（so[0]＝左、so[1]＝右）：預設 SIDE；哪一側的房子靠得太近，那一側就一格一格往路緣收，收到整段都離牆 0.4 以上 */
      e.so = e.bridge ? [0.4, 0.4] : [SIDE, SIDE];
      if (!e.bridge && e.type !== 'ped') [-1, 1].forEach(function (sd, si) {
        var o, s2, ok;   // 整段都量（之後門口會把這條街切成幾段，每一段的頭尾都可能是人走的地方）
        for (o = SIDE; o > -1.4; o -= 0.25) { ok = true; for (s2 = 0; s2 <= len + 1e-6; s2 += 1.25) if (wallDist(A.x + dx * s2 + nx * (hw + o) * sd, A.z + dz * s2 + nz * (hw + o) * sd, 0, null, true) < 0.4) { ok = false; break; } if (ok) break; }
        e.so[si] = o;
      });
      if (len < 20) return;
      var ta = A.maxW / 2 + 1.2, tb = B.maxW / 2 + 1.2, r = rng(hash3(A.px, A.pz, e.b + 17));
      function strip(off, w2, s0, s1, st, c, y, uu) { if (s1 - s0 < 2) return; var ax = A.x + dx * s0 + nx * off, az = A.z + dz * s0 + nz * off, bx = A.x + dx * s1 + nx * off, bz = A.z + dz * s1 + nz * off; M.qo([ax - nx * w2, y, az - nz * w2], [ax + nx * w2, y, az + nz * w2], [bx + nx * w2, y, bz + nz * w2], [bx - nx * w2, y, bz - nz * w2], c, 0, 0, uu || 1, (s1 - s0), m4(st, 0, 0, 0), 0, 1, 0); }
      var mk = [226, 226, 220];
      if (e.type === 'ped') strip(0, hw, 0, len, ST.pave, shade(C.plaza, 0.99), 0.035);
      else if (e.type === 'ave') { strip(-0.3, 0.14, ta + 5, len - tb - 5, ST.plain, mk, 0.03); strip(0.3, 0.14, ta + 5, len - tb - 5, ST.plain, mk, 0.03); strip(-hw * 0.5, 0.12, ta + 5, len - tb - 5, ST.mark, mk, 0.03); strip(hw * 0.5, 0.12, ta + 5, len - tb - 5, ST.mark, mk, 0.03); }
      else if (e.type === 'st') strip(0, 0.13, ta + 4, len - tb - 4, ST.mark, mk, 0.03);
      if ((e.type === 'ave' || e.type === 'st') && !e.bridge) { var zu = Math.max(3, Math.round((hw - 1) * 2 / 1.3)); if (A.e.length > 2) strip(0, hw - 1, ta, ta + 3.4, ST.zebra, mk, 0.032, zu); if (B.e.length > 2) strip(0, hw - 1, len - tb - 3.4, len - tb, ST.zebra, mk, 0.032, zu); }
      if (e.bridge) return;
      if (e.type !== 'ped' && DET > 0) [-1, 1].forEach(function (sd, si) {
        strip(sd * (hw + 0.11), 0.11, ta - 0.6, len - tb + 0.6, ST.plain, [198, 196, 190], 0.157);                                   // 路緣石
        if (e.type !== 'lane' && e.so[si] >= SIDE) strip(sd * (hw + 1.32), 0.15, ta + 1.5, len - tb - 1.5, ST.plain, [204, 176, 98], 0.158);   // 盲道（黃色導盲磚）
        if (e.type === 'ave') { strip(sd * (hw - 1.25), 1.0, ta + 4.6, len - tb - 4.6, ST.road, [178, 132, 120], 0.026); strip(sd * (hw - 2.36), 0.07, ta + 4.6, len - tb - 4.6, ST.plain, mk, 0.031); }   // 靠邊的自行車道（暗紅色）和白線
        else if (e.type === 'st') strip(sd * (hw - 0.55), 0.06, ta + 4.6, len - tb - 4.6, ST.plain, mk, 0.03);                         // 路邊線
      });
      if ((e.type === 'ave' || e.type === 'st') && DET > 0) { if (A.e.length > 2) M.qo([A.x + dx * (ta + 4.0) - nx * (hw - 1), 0.031, A.z + dz * (ta + 4.0) - nz * (hw - 1)], [A.x + dx * (ta + 4.0) + nx * (hw - 1), 0.031, A.z + dz * (ta + 4.0) + nz * (hw - 1)], [A.x + dx * (ta + 4.4) + nx * (hw - 1), 0.031, A.z + dz * (ta + 4.4) + nz * (hw - 1)], [A.x + dx * (ta + 4.4) - nx * (hw - 1), 0.031, A.z + dz * (ta + 4.4) - nz * (hw - 1)], mk, 0, 0, 1, 1, M0, 0, 1, 0);
        if (B.e.length > 2) M.qo([A.x + dx * (len - tb - 4.4) - nx * (hw - 1), 0.031, A.z + dz * (len - tb - 4.4) - nz * (hw - 1)], [A.x + dx * (len - tb - 4.4) + nx * (hw - 1), 0.031, A.z + dz * (len - tb - 4.4) + nz * (hw - 1)], [A.x + dx * (len - tb - 4.0) + nx * (hw - 1), 0.031, A.z + dz * (len - tb - 4.0) + nz * (hw - 1)], [A.x + dx * (len - tb - 4.0) - nx * (hw - 1), 0.031, A.z + dz * (len - tb - 4.0) - nz * (hw - 1)], mk, 0, 0, 1, 1, M0, 0, 1, 0); }   // 停止線
      var mid = e.axis === 'x' ? (A.pz + B.pz) / 2 : (A.px + B.px) / 2, leafy = e.axis && inList(def.leafy, e.axis, e.at, mid), dk = def.district((A.px + B.px) / 2, (A.pz + B.pz) / 2);
      var sp = leafy ? 10.5 : e.type === 'ave' ? 17 : e.type === 'ped' ? 25 : e.type === 'st' ? 23 : 0, skip = leafy ? 0.05 : e.type === 'st' ? 0.46 : 0.14, th = leafy ? 11.5 : e.type === 'ave' ? 8 : 6.6, tr = leafy ? 4.4 : e.type === 'ave' ? 2.9 : 2.3;
      if (dk === 'bund' || dk === 'lujiazui') skip += 0.2;
      /* 人行道的斷面（從路緣往房子）：0.45 路燈、0.7 行道樹、1.75 人走的線（SIDE）、2.5～3 牆。樹和路燈靠路緣一排，人走在靠房子那一側，不會穿過樹幹。
         步行街：中線是長椅與花箱，人走在兩側 0.2 路寬的地方，樹在更外面（0.69 半寬） */
      var off = e.type === 'ped' ? hw * 0.69 : hw + 0.7, s;
      if (sp) for (s = ta + 6; s < len - tb - 5; s += sp) [-1, 1].forEach(function (sd) {
        if (r() < skip) return;
        var ss = e.type === 'ped' ? s + (sd > 0 ? sp / 2 : 0) : s, px = A.x + dx * ss + nx * off * sd, pz = A.z + dz * ss + nz * off * sd, skipIt = ss > len - tb - 4 || (e.type !== 'ped' && e.so[sd > 0 ? 1 : 0] < 1.3);   // 超出這一段、或這一側人行道太窄（人只能貼著路緣走）就不種
        var hh = hash3(px, pz, 5), c = TREEC[hh % 3], bare = (hh >>> 16) % 100 < SEA.bare * 100; if (BLOS && (hh >>> 8) % 100 < SEA.blossomRate * 100) c = BLOS;
        var th2 = th * (0.86 + r() * 0.3), tr2 = tr * (0.86 + r() * 0.3), tc2 = shade(c, 0.95 + r() * 0.1); if (!skipIt) { curKind = FLORA ? FLORA[(hh >>> 20) % FLORA.length] : null; if (!curKind && leafy) curKind = 'plane'; if (curKind && KINDC[curKind]) tc2 = shade(KINDC[curKind], 0.95 + r() * 0.1); if (curKind === 'palm' || curKind === 'banyan') bare = false; tree(px, pz, curKind === 'palm' ? Math.max(th2, 8.5) : th2, tr2, tc2, bare, dx, dz); curKind = null; }
      });
      if (e.type !== 'lane' || leafy) { var ls = e.type === 'ped' ? 24 : 40, lh = e.type === 'ped' || e.type === 'lane' ? 4.6 : 6.6, k = 0; for (s = ta + 8; s < len - tb - 6; s += ls, k++) {
        var sd2 = k % 2 ? 1 : -1, lx = A.x + dx * s + nx * (hw + 0.45) * sd2, lz = A.z + dz * s + nz * (hw + 0.45) * sd2;
        if (wallDist(lx, lz, 0, null) < 0.5 || (e.type !== 'ped' && e.so[sd2 > 0 ? 1 : 0] < 1.1)) { lampCut++; continue; }   // 這個位置剛好有房子、或這一側窄到人只能貼著路緣走：不立這一盞
        if (e.type !== 'st') { if (!claim(lx, lz, 1, 0, 0.3, 0.3, 0, 'lamp')) { lampCut++; continue; } lampPole(lx, lz, 0.15, lh); if (e.type === 'ave' && DET >= 0.75) beam(lx, lh - 0.05, lz, lx - nx * 0.75 * sd2, lh + 0.02, lz - nz * 0.75 * sd2, 0.09, [104, 110, 116]); lampHead(lx - nx * (e.type === 'ave' ? 0.75 : 0) * sd2, lh - (e.type === 'ave' ? 0.42 : 0.1), lz - nz * (e.type === 'ave' ? 0.75 : 0) * sd2, e.type === 'ave' ? 1.25 : 1); }
        lamps.push(lx - nx * 0.6 * sd2, lh + 0.1, lz - nz * 0.6 * sd2, e.type === 'ped' ? 1 : 0);
      } }
      if (e.type === 'ped') for (s = ta + 14; s < len - tb - 8; s += 26) { var bx2 = A.x + dx * s, bz2 = A.z + dz * s; if (!claim(bx2, bz2, dx, dz, 0.9, 0.26, 0.2, 'bench')) continue; wbox(bx2, bz2, dx, dz, 0.9, 0.26, 0.04, 0.5, 0, [150, 138, 122], M0, [150, 138, 122], M0, 9, 9); }
    });
    /* 霓虹直招牌：def.neon 列出的街段，兩邊夠高的樓牆上每隔一段掛一塊垂直於牆的招牌，入夜會亮（上海南京路、廣州北京路那種一路掛過去的招牌） */
    (def.neon || []).forEach(function (nn) {
      var rr = rng(hash3(nn.at, nn.from, 77)), NC = [[236, 84, 84], [250, 190, 80], [90, 200, 230], [240, 120, 190], [120, 220, 150], [250, 240, 220], [236, 84, 84], [250, 160, 70]], t;
      for (t = nn.from + 6; t < nn.to - 4; t += (nn.gap || 6) + rr() * 6) [-1, 1].forEach(function (sd) {
        var u, hit = -1, tt = t + (sd > 0 ? 3 : 0);
        for (u = 3; u < 26; u += 0.5) { var w = nn.axis === 'z' ? wp(tt, nn.at + sd * u) : wp(nn.at + sd * u, tt); if (wallDist(w[0], w[1], nn.minTop || 9, null) < 0) { hit = u; break; } }
        if (hit < 0 || rr() < 0.2) return;
        var off = hit - 0.85, h = 2.6 + rr() * (nn.big ? 7 : 4.5), y = 4.3 + rr() * 2.4, c = NC[Math.floor(rr() * NC.length)];
        psign(nn.axis === 'z' ? tt : nn.at + sd * off, nn.axis === 'z' ? nn.at + sd * off : tt, y, 1.2, h, 0.26, c, nn.axis !== 'z');
        if (nn.big && rr() < 0.4) {   // 屋頂上的大看板：兩根腳架撐著一塊會亮的板子
          var wi = nn.axis === 'z' ? wp(tt, nn.at + sd * (hit + 2.4)) : wp(nn.at + sd * (hit + 2.4), tt), tp = topAt(wi[0], wi[1]);
          if (tp > 12 && tp < 80) { var bw = 7 + rr() * 5, bh = 3 + rr() * 1.6, bx = nn.axis === 'z' ? tt : nn.at + sd * (hit + 1.3), bz = nn.axis === 'z' ? nn.at + sd * (hit + 1.3) : tt;
            psign(bx, bz, tp + 2.2, bw, bh, 0.3, NC[Math.floor(rr() * NC.length)], nn.axis === 'z');
            [-0.36, 0.36].forEach(function (q) { var wq = nn.axis === 'z' ? wp(bx + bw * q, bz) : wp(bx, bz + bw * q); pole(wq[0], wq[1], tp, tp + 2.2, 0.12, [120, 124, 128]); }); }
        }
        if (nn.big && rr() < 0.3) { var w2 = 5 + rr() * 5, y2 = 9 + rr() * 6; psign(nn.axis === 'z' ? tt + 5 : nn.at + sd * (hit - 0.2), nn.axis === 'z' ? nn.at + sd * (hit - 0.2) : tt + 5, y2, w2, 2.4 + rr() * 1.6, 0.3, NC[Math.floor(rr() * NC.length)], nn.axis === 'z'); }   // 貼在牆上的橫幅大招牌
      });
    });
    plantTrees();   // 房子、路燈、長椅都定位了，樹最後種

    /* 路邊的東西（細節）：停在路邊的車、紅綠燈、公車亭、一排共享單車、步行街的花箱。
       全部用自己的亂數（位置算出來的），不佔用上面行道樹那一串，所以關掉細節時樹的位置不變 */
    if (DET > 0) (function furniture() {
      (def.gates || []).forEach(streetGate);   // 街上的鳥居、牌樓（def.gates：[{ t: 'torii'|'pailou', at, ax, w, h, c }]）
      (def.arcades || []).forEach(function (it) {   // 步行街上的拱廊骨架（def.arcades：[{ a, b, w, y, c, fest }]）；fest＝'summer' 之類：那個季節掛彩色的吊飾
        var A = it.a, Bq = it.b, L = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]), ux = (Bq[0] - A[0]) / L, uz = (Bq[1] - A[1]) / L, hw = (it.w || 10) / 2, y = it.y || 8.5, c = it.c || [226, 228, 230], k, n = Math.max(1, Math.round(L / 10));
        for (k = 0; k <= n; k++) { var x = A[0] + (Bq[0] - A[0]) * k / n, zz = A[1] + (Bq[1] - A[1]) * k / n, lx = x - uz * hw, lz = zz + ux * hw, rx = x + uz * hw, rz = zz - ux * hw, wl = wp(lx, lz), wr = wp(rx, rz);
          pole(wl[0], wl[1], 0.15, y, 0.14, c); pole(wr[0], wr[1], 0.15, y, 0.14, c); pbeam(lx, y, lz, x, y + 1.7, zz, 0.3, c); pbeam(x, y + 1.7, zz, rx, y, rz, 0.3, c);
          if (k % 2 === 0) pglow(x, zz, y - 0.4, [250, 236, 200], 4.5, 6); if (k % 3 === 1) { pbox(x - 0.2, zz - 0.2, x + 0.2, zz + 0.2, y - 1.6, y - 0.7, { c: k % 2 ? [226, 80, 62] : [240, 232, 210], noMap: true }); }
          if (it.fest && it.fest.indexOf(SEAN) >= 0 && k % 2 === 1) [-0.5, 0, 0.5].forEach(function (sd, si) {   // 一顆彩球底下垂著幾條長長的紙穗
            var FC = [[236, 96, 110], [250, 200, 80], [110, 190, 220], [150, 200, 120], [200, 140, 220]], cx = x - uz * hw * sd, cz = zz + ux * hw * sd, col = FC[(k + si) % 5], j;
            pbox(cx - 0.45, cz - 0.45, cx + 0.45, cz + 0.45, y - 1.5, y - 0.6, { c: col, cr: col, noMap: true });
            for (j = 0; j < 4; j++) pbeam(cx + (j % 2 ? 0.26 : -0.26), y - 1.5, cz + (j < 2 ? 0.26 : -0.26), cx + (j % 2 ? 0.26 : -0.26), y - 4.7, cz + (j < 2 ? 0.26 : -0.26), 0.16, FC[(k + si + j) % 5]); }); }
        pbeam(A[0], y + 1.7, A[1], Bq[0], y + 1.7, Bq[1], 0.3, c); pbeam(A[0] - uz * hw, y, A[1] + ux * hw, Bq[0] - uz * hw, y, Bq[1] + ux * hw, 0.3, c); pbeam(A[0] + uz * hw, y, A[1] - ux * hw, Bq[0] + uz * hw, y, Bq[1] - ux * hw, 0.3, c);
      });
      var CARC = [[228, 228, 224], [202, 205, 208], [78, 82, 90], [152, 160, 170], [178, 162, 152], [112, 130, 142], [216, 210, 198], [150, 60, 58]], BIKE = [[226, 196, 92], [110, 168, 196], [120, 184, 150]];
      function car(x, z, dx, dz, col) {   // 車身＋車廂（兩個盒子），沿著路的方向
        wbox(x, z, dx, dz, 2.1, 0.86, 0.24, 0.98, 0, col, M0, col, M0, 99, 99);
        wbox(x - dx * 0.2, z - dz * 0.2, dx, dz, 1.12, 0.76, 0.98, 1.5, 0, [84, 96, 108], M0, [col[0] * 0.94, col[1] * 0.94, col[2] * 0.94], M0, 99, 99);
      }
      edges.forEach(function (e) {
        if (e.dead || e.bridge || !WALK[e.type] || e.type === 'door') return;
        var A = nodes[e.a], B = nodes[e.b], dx = B.x - A.x, dz = B.z - A.z, len = Math.hypot(dx, dz); if (len < 46) return; dx /= len; dz /= len;
        var nx = -dz, nz = dx, hw = e.w / 2, ta = A.maxW / 2 + 10, tb = B.maxW / 2 + 10, r2 = rng(hash3(A.px + 3, A.pz - 7, e.b + 991)), s, sd, i;
        function at(o, sd) { return function (t) { return [A.x + dx * t + nx * o * sd, A.z + dz * t + nz * o * sd]; }; }
        if (e.type === 'st') for (sd = -1; sd <= 1; sd += 2) for (s = ta, i = 0; s < len - tb; s += 6.4) {   // 一般街道兩側的路邊停車（三三兩兩停在一起）
          if (r2() > (i ? 0.45 : 0.034) * DET) { i = 0; continue; } i = 1; var cc = CARC[Math.floor(r2() * r2() * CARC.length)], cp = at(hw - 1.3, sd)(s);
          if (claim(cp[0], cp[1], dx, dz, 2.1, 0.86, 0.3, 'car')) car(cp[0], cp[1], dx * sd, dz * sd, cc);
        }
        if (e.type === 'ave' && len > 150 && r2() < 0.75) {   // 大路上的公車亭：頂棚、兩根柱、背板、長椅、站牌
          sd = r2() < 0.5 ? 1 : -1; s = len * (0.35 + r2() * 0.3); var ac = ACC[Math.floor(r2() * ACC.length)];
          var sh = e.so[sd > 0 ? 1 : 0] < SIDE ? null : findSpot(s + 0.45, 3, 6, ta + 4, len - tb - 4, at(hw + 0.84, sd), dx, dz, 3.25, 0.8, 0.02, 'shelter');   // 車亭靠路緣這一排（樹、路燈也在這排，所以沿街找一段空的）；找不到就不設
          if (sh) { var bx = sh.x - dx * 0.45, bz = sh.z - dz * 0.45;
          wbox(bx, bz, dx, dz, 2.6, 0.8, 2.5, 2.66, 0, [222, 224, 224], M0, [206, 210, 212], M0, 99, 99);
          wbox(bx + nx * 0.7 * sd, bz + nz * 0.7 * sd, dx, dz, 2.5, 0.05, 0.5, 2.5, 0, [168, 186, 196], M0, [168, 186, 196], M0, 99, 99);
          [-2.3, 2.3].forEach(function (o) { pole(bx + dx * o - nx * 0.6 * sd, bz + dz * o - nz * 0.6 * sd, 0.15, 2.5, 0.07, [150, 154, 158]); });
          wbox(bx + nx * 0.35 * sd, bz + nz * 0.35 * sd, dx, dz, 1.5, 0.2, 0.15, 0.6, 0, [156, 146, 132], M0, [156, 146, 132], M0, 99, 99);
          pole(bx + dx * 3.4, bz + dz * 3.4, 0.15, 2.9, 0.06, [150, 154, 158]); wbox(bx + dx * 3.4, bz + dz * 3.4, dx, dz, 0.05, 0.28, 2.2, 2.95, 0, ac, m4(ST.sign, 0, CL.sign, 0), ac, M0, 99, 99); }
        }
        if ((e.type === 'st' || e.type === 'ped') && r2() < (e.type === 'ped' ? 0.9 : 0.15) * DET) {   // 人行道上的一排共享單車
          sd = r2() < 0.5 ? 1 : -1; s = ta + r2() * Math.max(1, len - ta - tb - 8); var off = e.type === 'ped' ? hw * 0.86 : hw + 0.8, n = 4 + Math.floor(r2() * 5), bc = BIKE[Math.floor(r2() * BIKE.length)], half = (n - 1) * 0.31;
          var bk = e.type !== 'ped' && e.so[sd > 0 ? 1 : 0] < SIDE ? null : findSpot(s + half, 2.2, 7, ta + 2 + half, len - tb - 2 - half, at(off, sd), dx, dz, half + 0.2, 0.84, 0.02, 'bikes');   // 一樣要避開樹和路燈
          for (i = 0; i < n; i++) { var bcol = r2() < 0.75 ? bc : BIKE[i % 3]; if (bk) wbox(bk.x + dx * (i * 0.62 - half), bk.z + dz * (i * 0.62 - half), nx, nz, 0.82, 0.045, 0.2, 1.05, 0, bcol, M0, [70, 74, 80], M0, 99, 99); }
        }
        if (e.type === 'ped') for (s = ta + 2; s < len - tb; s += 13) {   // 步行街中線兩側的花箱
          sd = (Math.round(s / 13) & 1) ? 1 : -1; var fx = A.x + dx * s + nx * hw * 0.12 * sd, fz = A.z + dz * s + nz * hw * 0.12 * sd;
          if (!claim(fx, fz, dx, dz, 1.3, 0.45, 0.1, 'planter')) continue;
          wbox(fx, fz, dx, dz, 1.3, 0.45, 0.04, 0.62, 0, [206, 202, 194], M0, [150, 172, 146], m4(ST.grass, 0, 0, 0), 99, 99);
        }
        if (def.poles && DET > 0 && (e.type === 'lane' || e.type === 'st') && !e.bridge && len > 34) {   // 日本的街道：巷子和小街的一側立著電線桿，桿與桿之間拉著線，有的掛變壓器
          var sdq = (hash3(Math.round(A.px), Math.round(A.pz), 5) & 1) ? 1 : -1, prevQ = null, pq, offq = e.type === 'lane' ? hw + 0.28 : hw + 0.4;
          for (pq = ta + 5; pq < len - tb - 3; pq += 27) {
            var qx = A.x + dx * pq + nx * offq * sdq, qz = A.z + dz * pq + nz * offq * sdq;
            if (wallDist(qx, qz, 0, null) < 0.45 || !claim(qx, qz, dx, dz, 0.2, 0.2, 0.1, 'pole')) { prevQ = null; continue; }
            pole(qx, qz, 0.15, 8.6, 0.13, [128, 124, 118]); beam(qx - nx * 0.8, 7.9, qz - nz * 0.8, qx + nx * 0.8, 7.9, qz + nz * 0.8, 0.12, [110, 108, 104]);
            if ((Math.round(pq / 27) % 3) === 1) wbox(qx - nx * 0.42 * sdq, qz - nz * 0.42 * sdq, dx, dz, 0.3, 0.26, 6.2, 7.1, 0, [150, 152, 150], M0, [150, 152, 150], M0, 99, 99);
            if (e.type === 'lane') glows.push(qx, 5.6, qz, 244, 222, 180, 3.4, 5);
            if (prevQ && DET > 0.5) { beam(prevQ[0] - nx * 0.7, 7.95, prevQ[1] - nz * 0.7, qx - nx * 0.7, 7.95, qz - nz * 0.7, 0.05, [52, 52, 54]); beam(prevQ[0] + nx * 0.7, 7.95, prevQ[1] + nz * 0.7, qx + nx * 0.7, 7.95, qz + nz * 0.7, 0.05, [52, 52, 54]); beam(prevQ[0], 7.2, prevQ[1], qx, 7.2, qz, 0.05, [52, 52, 54]); }
            prevQ = [qx, qz];
          }
        }
        /* 路緣那一排的小東西：垃圾桶、消防栓、配電箱、郵筒（跟樹和路燈一樣先佔位，不會疊在一起）；大道中央一條綠籬，隔一段一箱花 */
        if (DET > 0 && (e.type === 'ave' || e.type === 'st') && !e.bridge) {
          var rp = rng(hash3(Math.round(A.px) + 3, Math.round(A.pz) - 5, e.b + 91)), ps;
          for (ps = ta + 9 + rp() * 8; ps < len - tb - 8; ps += 15 + rp() * 16) {
            var sdp = rp() < 0.5 ? 1 : -1, kp = rp(); if (e.so[sdp > 0 ? 1 : 0] < SIDE) continue;
            var px0 = A.x + dx * ps + nx * (hw + 0.55) * sdp, pz0 = A.z + dz * ps + nz * (hw + 0.55) * sdp;
            if (kp < 0.42) { if (claim(px0, pz0, dx, dz, 0.3, 0.3, 0.15, 'bin')) wbox(px0, pz0, dx, dz, 0.24, 0.24, 0.15, 1.0, 0, kp < 0.2 ? [92, 124, 104] : [120, 124, 128], M0, [70, 74, 78], M0, 99, 99); }
            else if (kp < 0.62) { if (claim(px0, pz0, dx, dz, 0.25, 0.25, 0.15, 'hydrant')) { wbox(px0, pz0, dx, dz, 0.13, 0.13, 0.15, 0.78, 0, [196, 70, 58], M0, [196, 70, 58], M0, 99, 99); wbox(px0, pz0, dx, dz, 0.23, 0.08, 0.5, 0.64, 0, [196, 70, 58], M0, [196, 70, 58], M0, 99, 99); } }
            else if (kp < 0.86) { if (claim(px0, pz0, dx, dz, 0.6, 0.3, 0.15, 'cabinet')) wbox(px0, pz0, dx, dz, 0.5, 0.22, 0.15, 1.45, 0, [146, 158, 150], M0, [120, 130, 124], M0, 99, 99); }
            else if (def.poles) { if (claim(px0, pz0, dx, dz, 0.6, 0.42, 0.15, 'vend')) { wbox(px0, pz0, dx, dz, 0.52, 0.34, 0.15, 1.95, 0, [[236, 236, 232], [206, 70, 58], [70, 110, 170]][Math.floor(kp * 100) % 3], M0, [120, 124, 128], M0, 99, 99); glows.push(px0, 1.3, pz0, 236, 244, 255, 2.6, 3); } }   // 自動販賣機
            else if (claim(px0, pz0, dx, dz, 0.35, 0.3, 0.15, 'mailbox')) wbox(px0, pz0, dx, dz, 0.26, 0.2, 0.15, 1.25, 0, [70, 122, 92], M0, [60, 104, 80], M0, 99, 99);
          }
          if (e.type === 'ave' && len - ta - tb > 44) {
            var m0 = ta + 9, m1 = len - tb - 9, fs2, FLW = [[214, 112, 120], [230, 190, 96], [206, 140, 180]];
            var qa = [A.x + dx * (m0 - 0.4), A.z + dz * (m0 - 0.4)], qb = [A.x + dx * (m1 + 0.4), A.z + dz * (m1 + 0.4)]; M.qo([qa[0] - nx * 0.5, 0.05, qa[1] - nz * 0.5], [qa[0] + nx * 0.5, 0.05, qa[1] + nz * 0.5], [qb[0] + nx * 0.5, 0.05, qb[1] + nz * 0.5], [qb[0] - nx * 0.5, 0.05, qb[1] - nz * 0.5], [180, 178, 172], 0, 0, 1, 1, M0, 0, 1, 0);   // 綠籬底下的緣石
            beam(A.x + dx * m0, 0.38, A.z + dz * m0, A.x + dx * m1, 0.38, A.z + dz * m1, 0.64, [112, 150, 110], m4(ST.leaf, 0, 0, 14));
            if (DET > 0.5) for (fs2 = m0 + 5; fs2 < m1 - 3; fs2 += 11) wbox(A.x + dx * fs2, A.z + dz * fs2, dx, dz, 1.3, 0.36, 0.66, 0.84, 0, FLW[Math.round(fs2 / 11) % 3], m4(ST.leaf, 0, 0, 30), FLW[Math.round(fs2 / 11) % 3], m4(ST.leaf, 0, 0, 30), 99, 99);
          }
        }
      });
      nodes.forEach(function (n) {   // 紅綠燈：有三條以上車道交會的路口，對角兩支
        if (n.kind !== 'x') return; var k = 0, big = 0; n.e.forEach(function (id) { var e = edges[id]; if (e && !e.dead && !e.bridge && (e.type === 'ave' || e.type === 'st')) { k++; if (e.type === 'ave') big++; } }); if (k < 3 || !big) return;
        var o = n.maxW / 2 + 0.6;
        [[1, 1], [-1, -1]].concat(big >= 3 ? [[1, -1], [-1, 1]] : []).forEach(function (q, qi) {
          var w = wp(n.px + q[0] * o, n.pz + q[1] * o), c0 = wp(n.px, n.pz), ux = c0[0] - w[0], uz = c0[1] - w[1], ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
          if (!claim(w[0], w[1], 1, 0, 0.3, 0.3, 0.2, 'signal')) return;
          pole(w[0], w[1], 0.15, 4.2, 0.09, [96, 102, 108]);
          wbox(w[0], w[1], ux, uz, 0.2, 0.2, 4.2, 5.2, 0, [58, 62, 66], M0, [58, 62, 66], M0, 99, 99);
          glows.push(w[0] + ux * 0.3, 4.6 + (qi & 1) * 0.3, w[1] + uz * 0.3, (qi & 1) ? 110 : 236, (qi & 1) ? 220 : 96, (qi & 1) ? 150 : 84, 3.2, 6);
        });
      });
    })();

    mark('streets');
    // ---------- 分區裡的路：中心點、園內小徑、門口 ----------
    /* 分區產生器回傳的 info：pos（地點的位置，標籤用）、hub（人走的中心點；沒給就用 pos）、
       gates（門口：[x, z]，或 [x, z, 園內接到哪一點的 x, z]）、paths（園內小徑，一段一段 [x0, z0, x1, z1]，手工排的，繞開亭子池子）、
       spots（可以站的點：有 hub 的分區會接到中心點——除非 paths 已經把它接好了；沒有 hub 的照舊接到最近的街上） */
    zones.forEach(function (z) {
      var info = z.info; if (!info || z.cells) return;
      (info.paths || []).forEach(function (q) { var a = node(q[0], q[1], 'w'), b = node(q[2], q[3], 'w'); edge(a, b, 'path', 0, ''); });
      if (!info.gates) return;
      var hp = info.hub || info.pos, c = node(hp[0], hp[1], 'p');
      info.gates.forEach(function (g) { var gn = attach(g[0], g[1], 'g'), to = g.length > 3 ? node(g[2], g[3], 'w') : c; if (gn !== to) edge(to, gn, 'path', 0, ''); });
    });
    // ---------- 地點的位置、門口、可以站的點 ----------
    pois.forEach(function (p) {
      var z = p.zone ? zoneById[p.zone] : null, info = z ? z.info : null, pp = p.pp || p.lp || null, door = p.doorP || null;
      if (!pp && info && info.pos) pp = info.pos;
      if (!pp && z) pp = [(z.rect[0] + z.rect[2]) / 2, (z.rect[1] + z.rect[3]) / 2];
      if (!pp) pp = p.p || [0, 0];
      if (info && info.top && !p.top) p.top = info.top;
      if (p.info && p.info.top) p.top = p.info.top;
      p.pp = pp; var w = wp(pp[0], pp[1]); p.pos = [w[0], w[1]]; p.top = p.top || 3;
      var hub = info && info.hub && z && !z.cells ? node(info.hub[0], info.hub[1], 'p') : -1;   // 有「中心點」的分區（廣場、園子、樂園）：裡面的門口和可以站的點都接到中心點，再從分區的門出去，不直接穿過園區接到外面的街上
      if (!door && info && info.gates && !p.lot) { var bd = 1e9; info.gates.forEach(function (g) { var d = Math.hypot(g[0] - pp[0], g[1] - pp[1]); if (d < bd) { bd = d; door = g; } }); }
      if (p.k === 'metro') { var mn = nearestNode(pp[0], pp[1], true); p.door = mn; plathe(pp[0] + 9, pp[1] + 9, [[0.5, 0.15], [0.5, 4.4]], 6, { c: [120, 126, 130] }); pbox(pp[0] + 6, pp[1] + 7, pp[0] + 12, pp[1] + 11, 2.9, 3.2, { c: [206, 210, 212], noMap: true }); pglow(pp[0] + 9, pp[1] + 9, 4.6, [200, 226, 200], 7, 6); }
      else if (hub >= 0 && p.doorP) { p.door = node(door[0], door[1], 'd'); if (p.door !== hub && !nodes[p.door].e.length) edge(p.door, hub, 'path', 0, p.n); }
      else p.door = attach((door || pp)[0], (door || pp)[1], 'd');
      var spots = p.spots || (info && !p.lot && info.spots) || null;
      if (p.street) { spots = []; var A = p.street[0], B = p.street[1], L = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.max(2, Math.round(L / 90)); for (var i = 0; i <= n; i++) spots.push([A[0] + (B[0] - A[0]) * i / n, A[1] + (B[1] - A[1]) * i / n]); }
      p.spotN = [];
      var viaHub = hub >= 0 && info && spots === info.spots;
      if (spots) { var prev = -1; spots.forEach(function (s) { var sn; if (viaHub) { sn = node(s[0], s[1], 's'); if (sn !== hub && !nodes[sn].e.length) edge(sn, hub, 'path', 0, p.n); } else sn = attach(s[0], s[1], 's'); p.spotN.push(sn); if (prev >= 0 && prev !== sn && !viaHub && (p.k === 'view' || p.k === 'park') && segBlocked(nodes[prev].x, nodes[prev].z, nodes[sn].x, nodes[sn].z) < 0.5 && !nodes[prev].e.some(function (id) { var e = edges[id]; return (e.a === sn || e.b === sn) && !e.dead; })) edge(prev, sn, 'path', 0, p.n); prev = sn; }); }
      p.district = def.districts[def.district(pp[0], pp[1])].name;
      labels.push({ id: p.id, x: w[0], y: p.top + 4, z: w[1], k: p.k });
    });
    // 輪渡與地鐵
    var fy = def.ferry; if (fy && poiById[fy.a] && poiById[fy.b]) edge(poiById[fy.a].door, poiById[fy.b].door, 'ferry', 0, '輪渡');
    var metroLines = [];
    (def.metro || []).forEach(function (ln) {
      var prev = -1, pts = [];
      ln.stops.forEach(function (id) { var p = poiById[id]; if (!p) return; var pl = node(p.pp[0] + 0.3 * (metroLines.length + 1), p.pp[1] + 0.3, 'plat'); nodes[pl].line = ln.id; edge(p.door, pl, 'board', 0, ln.name, { line: ln.id }); if (prev >= 0) edge(prev, pl, 'metro', 0, ln.name, { line: ln.id }); prev = pl; pts.push([p.pos[0], p.pos[1]]); });
      metroLines.push({ id: ln.id, name: ln.name, color: ln.color, pts: pts });
    });

    // ---------- 高度圖（環境遮蔽、標籤高度）----------
    var HN = 1024, HS = 3900, hmap = new Uint8Array(HN * HN), cell = HS / HN;
    for (var bi = 0; bi < boxes.length; bi += 9) {
      var bx = boxes[bi], bz = boxes[bi + 1], ca = boxes[bi + 2], sa = boxes[bi + 3], hw = boxes[bi + 4], hd = boxes[bi + 5], bk = boxes[bi + 8], top = Math.min(255, Math.round(boxes[bi + 6] * 2)), hwx = hw + Math.abs(bk) * hd, ext = Math.abs(ca) * hwx + Math.abs(sa) * hd + 1, exz = Math.abs(sa) * hwx + Math.abs(ca) * hd + 1;
      var i0 = Math.max(0, Math.floor((bx - ext + HS / 2) / cell)), i1 = Math.min(HN - 1, Math.ceil((bx + ext + HS / 2) / cell)), j0 = Math.max(0, Math.floor((bz - exz + HS / 2) / cell)), j1 = Math.min(HN - 1, Math.ceil((bz + exz + HS / 2) / cell));
      for (var jj = j0; jj <= j1; jj++) for (var ii = i0; ii <= i1; ii++) { var wx = (ii + 0.5) * cell - HS / 2 - bx, wz = (jj + 0.5) * cell - HS / 2 - bz, lz = -wx * sa + wz * ca, lx = wx * ca + wz * sa - bk * lz; if (Math.abs(lx) <= hw + 0.4 && Math.abs(lz) <= hd + 0.4) { var id = jj * HN + ii; if (hmap[id] < top) hmap[id] = top; } }
    }
    if (ELEV.length) for (var hj = 0; hj < HN; hj++) for (var hi = 0; hi < HN; hi++) { var hp = toPlan((hi + 0.5) * cell - HS / 2, (hj + 0.5) * cell - HS / 2), he = 0; for (var hk = 0; hk < ELEV.length; hk++) he = Math.max(he, ELEV[hk](hp[0], hp[1])); if (he > 0.3) { var hid = hj * HN + hi, hv = Math.min(255, Math.round(he * 2)); if (hmap[hid] < hv) hmap[hid] = hv; } }
    function heightAt(x, z) { var i = Math.floor((x + HS / 2) / cell), j = Math.floor((z + HS / 2) / cell); if (i < 0 || j < 0 || i >= HN || j >= HN) return 0; return hmap[j * HN + i] / 2; }

    // ---------- 路線 ----------
    var SPEED = { walk: 1.28, ferry: 4.2, metro: 13 };
    function eTime(e) { if (e.type === 'ferry') return e.len / SPEED.ferry + 300; if (e.type === 'metro') return e.len / SPEED.metro + 45; if (e.type === 'board') return 170; return e.len / SPEED.walk; }
    /* A*：a、b 是節點；opt.noMetro／noFerry。回傳 { nodes:[…], edges:[…], time（秒）, dist（公尺，步行的部分）, modes:{ walk, metro, ferry } } */
    function route(a, b, opt) {
      opt = opt || {};
      if (a === b) return { nodes: [a], edges: [], time: 0, dist: 0, modes: {} };
      var N = nodes.length, g = new Float64Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), via = new Int32Array(N).fill(-1), open = [a], inOpen = new Uint8Array(N), done = new Uint8Array(N), T = nodes[b];
      g[a] = 0; inOpen[a] = 1;
      function hfn(i) { return Math.hypot(nodes[i].x - T.x, nodes[i].z - T.z) / SPEED.metro; }
      while (open.length) {
        var bi2 = 0, bf = Infinity; for (var k = 0; k < open.length; k++) { var f = g[open[k]] + hfn(open[k]); if (f < bf) { bf = f; bi2 = k; } }
        var cur = open[bi2]; open[bi2] = open[open.length - 1]; open.pop(); inOpen[cur] = 0; done[cur] = 1;
        if (cur === b) break;
        var es = nodes[cur].e;
        for (var q = 0; q < es.length; q++) {
          var e = edges[es[q]]; if (e.dead) continue; if (opt.noMetro && (e.type === 'metro' || e.type === 'board')) continue; if (opt.noFerry && e.type === 'ferry') continue;
          var nb = e.a === cur ? e.b : e.a; if (done[nb]) continue;
          var ng = g[cur] + eTime(e); if (ng < g[nb]) { g[nb] = ng; from[nb] = cur; via[nb] = e.id; if (!inOpen[nb]) { open.push(nb); inOpen[nb] = 1; } }
        }
      }
      if (from[b] < 0) return null;
      var ns = [], esO = [], c = b, dist = 0, modes = {}; while (c !== a) { ns.push(c); esO.push(via[c]); var e2 = edges[via[c]]; if (e2.type === 'metro' || e2.type === 'board') modes.metro = 1; else if (e2.type === 'ferry') modes.ferry = 1; else { modes.walk = 1; dist += e2.len; } c = from[c]; } ns.push(a); ns.reverse(); esO.reverse();
      return { nodes: ns, edges: esO, time: g[b], dist: dist, modes: modes };
    }
    /* 把路線變成一段一段的移動：[{ type, a:[x,z], b:[x,z], len, t（秒）, name, line }]。走路的段落走在人行道上：
       預設靠右；前後接著門口時改走門口那一側（不必為了進門橫越馬路），門口那一段直接從人行道接過去，不繞到路中間 */
    function legs(rt) {
      var out = [], n = rt.edges.length, i, side = [], pa = [], pb = [];
      for (i = 0; i < n; i++) {
        var e0 = edges[rt.edges[i]], q = null; side.push(1); if (!WALK[e0.type]) continue;
        if (i + 1 < n && edges[rt.edges[i + 1]].type === 'door') q = nodes[rt.nodes[i + 2]]; else if (i > 0 && edges[rt.edges[i - 1]].type === 'door') q = nodes[rt.nodes[i - 1]];
        if (q) { var A0 = nodes[rt.nodes[i]], B0 = nodes[rt.nodes[i + 1]]; side[i] = (B0.x - A0.x) * (q.z - A0.z) - (B0.z - A0.z) * (q.x - A0.x) >= 0 ? 1 : -1; }
      }
      for (i = 0; i < n; i++) {
        var e = edges[rt.edges[i]], A = nodes[rt.nodes[i]], B = nodes[rt.nodes[i + 1]], ax = A.x, az = A.z, bx2 = B.x, bz2 = B.z, len = e.len;
        if (WALK[e.type] && len > 1) {
          var dx = (bx2 - ax) / len, dz = (bz2 - az) / len, so = e.so ? e.so[side[i] * (rt.nodes[i] === e.a ? 1 : -1) > 0 ? 1 : 0] : SIDE;
          var off = (e.type === 'ped' ? e.w * 0.2 : e.w / 2 + so) * side[i], nx = -dz * off, nz = dx * off, ta = Math.min(len * 0.4, A.maxW / 2 + SIDE), tb = Math.min(len * 0.4, B.maxW / 2 + SIDE);
          ax += dx * ta + nx; az += dz * ta + nz; bx2 -= dx * tb - nx; bz2 -= dz * tb - nz;
        }
        pa.push([ax, az]); pb.push([bx2, bz2]);
      }
      for (i = 0; i < n; i++) if (edges[rt.edges[i]].type === 'door') { if (i > 0 && WALK[edges[rt.edges[i - 1]].type]) pa[i] = pb[i - 1]; if (i + 1 < n && WALK[edges[rt.edges[i + 1]].type]) pb[i] = pa[i + 1]; }
      for (i = 0; i < n; i++) {
        e = edges[rt.edges[i]]; ax = pa[i][0]; az = pa[i][1]; bx2 = pb[i][0]; bz2 = pb[i][1];
        if (out.length) { var L = out[out.length - 1]; if (Math.hypot(L.b[0] - ax, L.b[1] - az) > 0.3) { var jl = Math.hypot(L.b[0] - ax, L.b[1] - az); out.push({ type: 'walk', a: [L.b[0], L.b[1]], b: [ax, az], len: jl, t: jl / SPEED.walk, name: '' }); } }
        var l2 = Math.hypot(bx2 - ax, bz2 - az), ty = e.type === 'ferry' ? 'ferry' : e.type === 'metro' ? 'metro' : e.type === 'board' ? 'board' : 'walk';
        out.push({ type: ty, a: [ax, az], b: [bx2, bz2], len: l2, t: ty === 'walk' ? l2 / SPEED.walk : eTime(e), name: e.name, line: e.line, etype: e.type });
      }
      return out;
    }
    var bp = zoneById.bundprom ? zoneById.bundprom.rect : null;
    /* 這一點的地面高度（外灘的觀景平台比馬路高） */
    var decks = (def.links || []).filter(function (l) { return l.type === 'bridge'; }).map(function (l) { return [l.a[0] - 9.5, Math.min(l.a[1], l.b[1]) + 6, l.a[0] + 9.5, Math.max(l.a[1], l.b[1]) - 6]; });   // 橋面（比路面高，人和軌跡要畫在橋面上，不是橋板底下）
    function groundY(x, z) {
      var p = toPlan(x, z), i; if (bp && p[0] > bp[0] + 6 && p[0] < bp[2] + 1 && p[1] > bp[1] && p[1] < bp[3]) return 1.3;
      for (i = 0; i < decks.length; i++) if (p[0] > decks[i][0] && p[0] < decks[i][2] && p[1] > decks[i][1] && p[1] < decks[i][3]) return 0.5;
      var y = 0.15; for (i = 0; i < ELEV.length; i++) { var e = ELEV[i](p[0], p[1]); if (e + 0.15 > y) y = e + 0.15; }
      return y;
    }
    function districtAt(x, z) { var p = toPlan(x, z); return def.districts[def.district(p[0], p[1])].name; }
    function nearestPoi(x, z, maxD) { var best = null, bd = maxD || 1e9; pois.forEach(function (p) { var d = Math.hypot(p.pos[0] - x, p.pos[1] - z); if (d < bd) { bd = d; best = p; } }); return best; }

    var river = (def.riverPath || []).map(function (p) { return wp(p[0], p[1]); });
    /* 導航圖的簽名：節點的位置與邊的接法算出來的一個數。存檔裡記著節點編號，圖一改（多一個門口、換一條接法）編號就全變了，
       模擬讀檔時比對這個簽名，不一樣就把每一隊重新掛到最近的節點上（wander-sim.js 的 load） */
    var sigH = 2166136261; function sigAdd(v) { sigH = Math.imul(sigH ^ (v | 0), 16777619) >>> 0; }
    nodes.forEach(function (n) { sigAdd(Math.round(n.x * 4)); sigAdd(Math.round(n.z * 4)); sigAdd(n.kind.charCodeAt(0)); });
    edges.forEach(function (e) { if (e.dead) return; sigAdd(e.a); sigAdd(e.b); sigAdd(e.type.charCodeAt(0)); });
    var sig = 'g' + nodes.length + '-' + sigH.toString(36);
    return {
      def: def, season: opts.season || 'winter', mesh: M, nodes: nodes, edges: edges, sig: sig, pois: pois, poi: poiById, zones: zones,
      ice: ICE, lamps: new Float32Array(lamps), glows: new Float32Array(glows), clocks: clocks, ferris: ferris, show: show, piers: piers, labels: labels, river: river, metro: metroLines,
      dbg: DBG ? (DBG.boxes = boxes, DBG) : null,
      height: { data: hmap, n: HN, size: HS }, heightAt: heightAt, solid: solid, groundY: groundY, warp: wp, toPlan: toPlan, districtAt: districtAt, nearestPoi: nearestPoi,
      nearestNode: function (x, z, f) { return nearestNode(x, z, false, f); }, route: route, legs: legs, speed: SPEED,
      stats: { marks: marks, imarks: imarks, trees: treeN, verts: M.n, tris: M.ni / 3, nodes: nodes.length, edges: edges.filter(function (e) { return !e.dead; }).length, pois: pois.length, lamps: lamps.length / 4, boxes: boxes.length / 9, cells: cells.length }
    };
  }

  var api = { build: build, ST: ST, CL: CL, rng: rng, hash3: hash3 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.WanderCity = api;
})(typeof window !== 'undefined' ? window : globalThis);
