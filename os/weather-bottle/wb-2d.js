/* WEATHER BOTTLE｜天氣瓶 — 2D 模式（os/weather-bottle/wb-2d.js，window.WB2D）
   沒有 WebGL、開了省電模式、或使用者選「2D」時用這個：同一份瓶身輪廓（wb-shapes.js）、同一組天氣數值（WBCore.lookFor），
   用 Canvas 2D 一筆一筆畫成插畫。介面和 3D 的瓶子一樣：size(w,h)、frame(ctx, look, S)、setSkin、setWorld、setDark、dispose。
   一樣不用任何表情符號或現成圖示：太陽、月相、雲、雨雪、彩虹都是畫出來的。 */
(function () {
  'use strict';
  var C = window.WBCore, SH = window.WBShapes;
  var clamp = C.clamp, lerp = C.lerp, sstep = C.sstep, TAU = Math.PI * 2;
  function css(c, a) { return 'rgba(' + Math.round(clamp(c[0], 0, 1) * 255) + ',' + Math.round(clamp(c[1], 0, 1) * 255) + ',' + Math.round(clamp(c[2], 0, 1) * 255) + ',' + (a == null ? 1 : clamp(a, 0, 1).toFixed(3)) + ')'; }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function hash(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  var H = C.rgb;
  var PAL = { grass: H('#7CC46A'), grass2: H('#5FAE5A'), sand: H('#E6D3A3'), trunk: H('#8A6248'), leaf: H('#4FA35A'), pine: H('#3E9163'), wall: H('#F6EBDD'), roof: H('#E8705F'), door: H('#9A6B4E'), win: H('#FFE2A0'),
    fur: H('#F4EEE6'), bear: H('#C99A6B'), tower: H('#B9C4D6'), tower2: H('#98A6BE'), flower: [H('#F7A8B8'), H('#FFD86B'), H('#C9A6F2'), H('#FFFFFF')] };

  function Bottle(o) {
    this.skin = ''; this.biome = o.biome || 'meadow'; this.residents = (o.residents || []).slice(); this.dark = !!o.dark;
    this.w = 2; this.h = 2; this.cover = 0; this.drops = []; this.flakes = []; this.bits = []; this.veil = null;
    this.setSkin(o.skin || 'classic');
  }
  Bottle.prototype = {
    setSkin: function (id) { this.skin = id; this.shape = SH.get(id); this.path = null; },
    setWorld: function (b, r) { this.biome = b || 'meadow'; this.residents = (r || []).slice(); },
    setDark: function (d) { this.dark = !!d; },
    size: function (w, h) { w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h)); if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.path = null; } },
    dispose: function () { this.veil = null; },
    fit: function () {
      var sh = this.shape, top = sh.top + 0.06, bot = sh.bottom - (sh.hangs ? 0.04 : 0.16);
      this.k = Math.min(this.w / (sh.rMax * 2.3), this.h / (top - bot)) * 0.97; this.cx = this.w / 2; this.cyw = (top + bot) / 2;
      var self = this, p = new Path2D(), P = sh.prof, i;
      p.moveTo(self.X(0), self.Y(P[0][1]));
      for (i = 0; i < P.length; i++) p.lineTo(self.X(P[i][0]), self.Y(P[i][1]));
      for (i = P.length - 1; i >= 0; i--) p.lineTo(self.X(-P[i][0]), self.Y(P[i][1]));
      p.closePath(); this.path = p;
    },
    X: function (x) { return this.cx + x * this.k; },
    Y: function (y) { return this.h / 2 - (y - this.cyw) * this.k; },
    frame: function (ctx, look, S) {
      if (!ctx) return true;
      if (!this.path) this.fit();
      var self = this, sh = this.shape, k = this.k, t = S.t || 0, dt = Math.min(0.1, S.dt || 0), calm = !!S.reduced, X = function (x) { return self.X(x); }, Y = function (y) { return self.Y(y); };
      var lightK = function (c, up) { var a = look.ambI * 0.78, l = look.lightI * (up == null ? 0.42 : up); return [c[0] * (look.amb[0] * a + look.light[0] * l), c[1] * (look.amb[1] * a + look.light[1] * l), c[2] * (look.amb[2] * a + look.light[2] * l)]; };
      var fogged = function (c) { return mix(c, look.fogc, clamp(look.fog * 0.45, 0, 0.8)); };
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, this.w, this.h); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      // 影子
      var g, by = Y(sh.bottom), br = sh.rIn(sh.bottom + 0.06) + 0.25;
      ctx.save(); ctx.translate(X(0), by + (sh.hangs ? 0.05 : 0.02) * k); ctx.scale(1, 0.16);
      g = ctx.createRadialGradient(0, 0, 0, 0, 0, br * k * 1.3); g.addColorStop(0, 'rgba(20,30,50,' + (this.dark ? 0.5 : 0.2) * (sh.hangs ? 0.5 : 1) + ')'); g.addColorStop(1, 'rgba(20,30,50,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, br * k * 1.3, 0, TAU); ctx.fill(); ctx.restore();
      // 沙漏的柱子在玻璃後面
      if (sh.cap === 'hourglass') this.hourglass(ctx, false);
      ctx.save(); ctx.clip(this.path);
      // 天空
      var yW = Y(sh.waterY), yT = Y(sh.skyTop), yF0 = Y(sh.fade[0]), yF1 = Y(sh.fade[1]);
      g = ctx.createLinearGradient(0, yW, 0, Math.min(yT, yF1));
      g.addColorStop(0, css(look.hor)); g.addColorStop(0.42, css(look.mid)); var fs = clamp((yW - yF0) / (yW - Math.min(yT, yF1)), 0.5, 0.98);
      g.addColorStop(Math.min(fs, 0.99), css(mix(look.mid, look.top, 0.9))); g.addColorStop(1, css(look.top, yF1 < yT ? 0 : 1));
      ctx.fillStyle = css(sh.tint, 0.1); ctx.fillRect(0, 0, this.w, this.h);
      ctx.fillStyle = g; ctx.fillRect(0, Math.min(yT, yF1), this.w, yW - Math.min(yT, yF1) + 1);
      var rS = sh.rIn(sh.sun[1]), el = clamp(look.sunEl, 4, 62) * Math.PI / 180, ys = lerp(sh.waterY + 0.12, sh.sun[1], clamp(Math.sin(el) / 0.82, 0, 1)), sx = X(look.sunX * 1.84 * sh.rIn(ys)), sy = Y(ys), R = clamp(rS / 0.85, 0.5, 1) * k, i, a;
      // 地平線的光
      if (look.glow > 0.02) { g = ctx.createLinearGradient(0, yW, 0, yW - 0.5 * k); g.addColorStop(0, css(look.sunc, 0.22 * look.glow)); g.addColorStop(1, css(look.sunc, 0)); ctx.fillStyle = g; ctx.fillRect(0, yW - 0.5 * k, this.w, 0.5 * k); }
      // 星星
      if (look.stars > 0.02) {
        for (i = 0; i < 70; i++) {
          var hx = hash(i) * 2 - 1, hy = hash(i + 100), yy = lerp(sh.waterY + 0.2, sh.skyTop, hy), tw = calm ? 0.8 : 0.6 + 0.4 * Math.sin(t * (0.8 + hash(i + 7) * 2) + i);
          ctx.fillStyle = 'rgba(232,240,255,' + (look.stars * tw * (0.4 + hash(i + 3) * 0.6)).toFixed(3) + ')';
          ctx.beginPath(); ctx.arc(X(hx * sh.rIn(yy)), Y(yy), (0.006 + hash(i + 50) * 0.01) * k, 0, TAU); ctx.fill();
        }
      }
      // 太陽
      if (look.sun + look.halo > 0.02) {
        g = ctx.createRadialGradient(sx, sy, 0, sx, sy, R * 0.7); g.addColorStop(0, css(look.sunc, 0.6 * look.halo)); g.addColorStop(0.3, css(look.sunc, 0.26 * look.halo)); g.addColorStop(1, css(look.sunc, 0));
        ctx.fillStyle = g; ctx.fillRect(0, 0, this.w, this.h);
        if (look.sun > 0.02) { ctx.fillStyle = css(mix(look.sunc, [1, 1, 1], 0.55), look.sun); ctx.beginPath(); ctx.arc(sx, sy, R * 0.125, 0, TAU); ctx.fill(); }
      }
      // 月亮（照月相）
      if (look.moon > 0.02) {
        var mx = X((sh.moon ? sh.moon[0] : 0.36) * 1.44 * (sh.moon ? sh.rIn(sh.moon[1]) : rS)), my = Y(sh.moon ? sh.moon[1] : sh.sun[1]), mr = R * 0.15, ph = look.moonPhase == null ? 0.5 : look.moonPhase, il = 0.5 - 0.5 * Math.cos(TAU * ph);
        g = ctx.createRadialGradient(mx, my, mr, mx, my, mr * 2.6); g.addColorStop(0, 'rgba(160,185,255,' + (0.3 * look.moon * il).toFixed(3) + ')'); g.addColorStop(1, 'rgba(160,185,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mx, my, mr * 2.6, 0, TAU); ctx.fill();
        ctx.fillStyle = css(mix(look.top, [0.2, 0.24, 0.36], 0.5), look.moon); ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill();
        // 亮的那一半：外緣半圓＋明暗交界的橢圓
        var wax = ph < 0.5, tx = Math.cos(TAU * ph);   // tx：交界橢圓的半寬（+1 新月 … -1 滿月）
        ctx.fillStyle = css([1, 0.97, 0.88], look.moon); ctx.beginPath();
        ctx.arc(mx, my, mr, -Math.PI / 2, Math.PI / 2, !wax);
        ctx.ellipse(mx, my, Math.abs(tx) * mr, mr, 0, Math.PI / 2, -Math.PI / 2, wax ? tx > 0 : tx < 0);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(190,180,160,' + (0.25 * look.moon * il).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(mx + (wax ? 0.3 : -0.3) * mr, my - 0.2 * mr, mr * 0.2, 0, TAU); ctx.fill();
      }
      // 彩虹
      if (look.rainbow > 0.02) {
        var midY = (sh.waterY + sh.skyTop) / 2, bR = sh.rIn(midY) * 1.03, bw = Math.min(0.16, bR * 0.17), bcx = X(-0.04 * sh.rIn(midY)), bcy = Y(sh.clouds[0] + 0.3 - bR), cols = ['255,92,92', '255,168,77', '255,235,107', '128,230,133', '102,189,255', '158,133,250'];
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, this.w, yW - 0.03 * k); ctx.clip(); ctx.lineWidth = bw * k / 6 + 0.6; ctx.lineCap = 'butt';
        for (i = 0; i < 6; i++) { ctx.strokeStyle = 'rgba(' + cols[i] + ',' + (0.5 * look.rainbow).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(bcx, bcy, (bR - bw * (i + 0.5) / 6) * k, Math.PI, TAU); ctx.stroke(); }
        ctx.restore(); ctx.lineCap = 'round';
      }
      // 流星、閃電
      if (S.met && S.met.p >= 0 && !calm) {
        var myy = lerp((sh.waterY + sh.skyTop) / 2, sh.skyTop - 0.1, S.met.y), hx0 = S.met.x * sh.rIn(myy) * 0.7 + Math.cos(S.met.ang) * S.met.p * 1.5 * R / k, hy0 = myy + Math.sin(S.met.ang) * S.met.p * 1.5 * R / k, fd = Math.sin(clamp(S.met.p, 0, 1) * Math.PI);
        g = ctx.createLinearGradient(X(hx0), Y(hy0), X(hx0 - Math.cos(S.met.ang) * 0.5 * R / k), Y(hy0 - Math.sin(S.met.ang) * 0.5 * R / k)); g.addColorStop(0, 'rgba(245,248,255,' + fd.toFixed(3) + ')'); g.addColorStop(1, 'rgba(245,248,255,0)');
        ctx.strokeStyle = g; ctx.lineWidth = Math.max(1, 0.014 * k); ctx.beginPath(); ctx.moveTo(X(hx0), Y(hy0)); ctx.lineTo(X(hx0 - Math.cos(S.met.ang) * 0.5 * R / k), Y(hy0 - Math.sin(S.met.ang) * 0.5 * R / k)); ctx.stroke();
      }
      if (S.flash > 0.01) { ctx.fillStyle = 'rgba(190,205,255,' + (S.flash * 0.3).toFixed(3) + ')'; ctx.fillRect(0, 0, this.w, yW); }
      if (S.bolt && S.boltA > 0.02) {
        ctx.strokeStyle = 'rgba(240,244,255,' + clamp(S.boltA, 0, 1).toFixed(3) + ')'; ctx.lineWidth = Math.max(1.2, 0.016 * k); ctx.shadowColor = 'rgba(200,215,255,0.9)'; ctx.shadowBlur = 0.06 * k; ctx.beginPath();
        for (i = 0; i < 8; i++) { var yb = lerp(sh.clouds[1], sh.waterY + 0.04, i / 7), xb = S.bolt[i] * sh.rIn(yb) * 0.8; if (i) ctx.lineTo(X(xb), Y(yb)); else ctx.moveTo(X(xb), Y(yb)); }
        ctx.stroke(); ctx.shadowBlur = 0;
      }
      // 雲（後面那幾朵先畫）
      var ca = clamp(look.cloud, 0, 1), TH = [0.06, 0.3, 0.52, 0.16, 0.7, 0.4, 0.82, 0.24, 0.6];
      var cloud = function (cxw, cyw, sc, al, tall) {
        var px = X(cxw), py = Y(cyw), s = sc * k, B = [[0, 0, 0.25], [0.23, -0.03, 0.19], [-0.23, -0.04, 0.18], [0.09, 0.1, 0.18], [-0.1, 0.08, 0.16], [0.4, -0.07, 0.12], [-0.4, -0.08, 0.11]], j;
        var gg = ctx.createLinearGradient(0, py - 0.3 * s * tall, 0, py + 0.12 * s); gg.addColorStop(0, css(fogged(look.ccol), al)); gg.addColorStop(0.55, css(fogged(mix(look.ccol, look.cshade, 0.25)), al)); gg.addColorStop(1, css(fogged(look.cshade), al));
        ctx.fillStyle = gg; ctx.beginPath();
        for (j = 0; j < B.length; j++) { ctx.moveTo(px + B[j][0] * s + B[j][2] * s, py - B[j][1] * s * tall); ctx.ellipse(px + B[j][0] * s, py - B[j][1] * s * tall, B[j][2] * s, B[j][2] * s * 0.82 * tall, 0, 0, TAU); }
        ctx.rect(px - 0.4 * s, py - 0.02 * s, 0.8 * s, 0.09 * s); ctx.fill();
      };
      if (ca > 0.8) { var dA = sstep(0.8, 0.96, ca), dy = sh.clouds[1] + 0.06, dr = sh.rIn(dy); for (i = 0; i < 4; i++) cloud((i - 1.5) * dr * 0.5 + Math.sin(t * 0.05 + i) * 0.03, dy + (i % 2) * 0.04, dr * 1.25, dA * 0.96, 0.8); }
      for (i = 0; i < 9; i++) {
        var layer = i % 3, yc = lerp(sh.clouds[0], sh.clouds[1], layer / 2) + ((i * 0.37) % 1 - 0.5) * 0.05, ri = sh.rIn(yc), sc = clamp(ri, 0.3, 1) * (0.42 + ((i * 0.61) % 1) * 0.26) * (1 + 0.36 * ca), al = sstep(TH[i] - 0.1, TH[i] + 0.07, ca) * 0.96;
        if (al < 0.02) continue;
        var ang = i * 2.4 + 0.6 + (calm ? 0 : t * (0.05 + layer * 0.03) * (i % 2 ? 1 : -0.6) * look.cspeed * (0.5 + look.wind)), orb = Math.max(0, Math.min(Math.max(0, ri - 0.46 * sc) * (0.34 + ((i * 0.53) % 1) * 0.6), ri - 0.5 * sc));
        cloud(Math.cos(ang) * orb, yc, sc, al, 1 + 0.55 * look.thunder);
      }
      // 水
      var wtop = lightK(mix(look.hor, look.mid, 0.4), 0.3), wbot = lightK(mix(look.mid, look.top, 0.5), 0.2);
      g = ctx.createLinearGradient(0, yW, 0, by); g.addColorStop(0, css(mix(wtop, [0.9, 0.95, 1], this.cover * 0.5), 0.92)); g.addColorStop(1, css(wbot, 0.95));
      ctx.fillStyle = g; ctx.fillRect(0, yW, this.w, by - yW + 2);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.35 * clamp(look.lightI, 0.3, 1)).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, 0.012 * k); ctx.beginPath(); ctx.moveTo(X(-sh.rIn(sh.waterY)), yW); ctx.lineTo(X(sh.rIn(sh.waterY)), yW); ctx.stroke();
      // 漣漪
      if (look.ripple > 0.1 && !calm) {
        ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = Math.max(0.8, 0.006 * k);
        for (i = 0; i < 5; i++) { var rp = (t * 0.7 + hash(i + 9)) % 1, rx = (hash(i + 20 + Math.floor(t * 0.7 + hash(i + 9))) * 2 - 1) * sh.rIn(sh.waterY) * 0.8; ctx.globalAlpha = (1 - rp) * look.ripple * 0.7; ctx.beginPath(); ctx.ellipse(X(rx), yW + (0.03 + hash(i) * 0.1) * k, rp * 0.09 * k, rp * 0.025 * k, 0, 0, TAU); ctx.stroke(); }
        ctx.globalAlpha = 1;
      }
      this.island(ctx, look, S, lightK, fogged);
      this.weather(ctx, look, S, dt, t, calm);
      // 霧
      if (look.fog > 0.02) {
        for (i = 0; i < 3; i++) { var fy = lerp(sh.waterY + 0.1, sh.skyTop - 0.3, i / 2) + Math.sin(t * 0.2 + i * 2) * (calm ? 0 : 0.04), fh = 0.5 * k; g = ctx.createLinearGradient(0, Y(fy) - fh, 0, Y(fy) + fh); g.addColorStop(0, css(look.fogc, 0)); g.addColorStop(0.5, css(look.fogc, 0.5 * look.fog)); g.addColorStop(1, css(look.fogc, 0)); ctx.fillStyle = g; ctx.fillRect(0, Y(fy) - fh, this.w, fh * 2); }
      }
      // 玻璃上的霧（可以擦）
      if (look.gfog > 0.02) this.fogVeil(ctx, look, S);
      // 水珠
      if (look.beads > 0.03) {
        var nb = Math.round(look.beads * 26);
        for (i = 0; i < nb; i++) { var byy = lerp(sh.waterY - 0.2, sh.skyTop - 0.1, hash(i + 300)), bxx = (hash(i + 400) * 2 - 1) * sh.rIn(byy) * 0.92, r0 = (0.012 + hash(i + 500) * 0.02) * k; ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.ellipse(X(bxx), Y(byy), r0, r0 * 1.2, 0, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(X(bxx) - r0 * 0.3, Y(byy) - r0 * 0.4, r0 * 0.28, 0, TAU); ctx.fill(); }
      }
      // 玻璃：顏色、邊緣、高光
      ctx.fillStyle = css(sh.tint, sh.tintA * 0.8); ctx.fillRect(0, 0, this.w, this.h);
      ctx.lineWidth = 0.1 * k; ctx.strokeStyle = this.dark ? 'rgba(4,8,18,0.42)' : 'rgba(84,104,132,0.26)'; ctx.stroke(this.path);
      ctx.lineWidth = 0.035 * k; ctx.strokeStyle = this.dark ? 'rgba(210,225,255,0.3)' : 'rgba(255,255,255,0.55)'; ctx.stroke(this.path);
      var hy1 = lerp(sh.waterY, sh.skyTop, 0.86), hy2 = lerp(sh.waterY, sh.skyTop, 0.42), hr1 = sh.rIn(hy1) * 0.7, hr2 = sh.rIn(hy2) * 0.86;
      g = ctx.createLinearGradient(0, Y(hy1), 0, Y(hy2)); g.addColorStop(0, 'rgba(255,255,255,0.62)'); g.addColorStop(1, 'rgba(255,255,255,0.05)');
      ctx.strokeStyle = g; ctx.lineWidth = 0.07 * k; ctx.beginPath(); ctx.moveTo(X(-hr1), Y(hy1)); ctx.quadraticCurveTo(X(-Math.max(hr1, hr2) * 1.06), Y((hy1 + hy2) / 2), X(-hr2), Y(hy2)); ctx.stroke();
      ctx.lineWidth = 0.02 * k; ctx.beginPath(); ctx.moveTo(X(-hr1 * 0.78), Y(hy1 - 0.03)); ctx.quadraticCurveTo(X(-Math.max(hr1, hr2) * 0.9), Y((hy1 + hy2) / 2), X(-hr2 * 0.86), Y(hy2 + 0.06)); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 0.03 * k; ctx.beginPath(); ctx.moveTo(X(sh.rIn(hy2) * 0.88), Y(hy2 + 0.1)); ctx.lineTo(X(sh.rIn(hy2 - 0.3) * 0.9), Y(hy2 - 0.3)); ctx.stroke();
      ctx.restore();
      // 輪廓最外面一條細線
      ctx.lineWidth = Math.max(1, 0.012 * k); ctx.strokeStyle = this.dark ? 'rgba(170,190,230,0.4)' : 'rgba(96,116,146,0.42)'; ctx.stroke(this.path);
      this.cap(ctx, look, S, t, calm);
      return true;
    },
    /* 小島和住客 */
    island: function (ctx, look, S, lightK, fogged) {
      var self = this, sh = this.shape, k = this.k, X = function (x) { return self.X(x); }, Y = function (y) { return self.Y(y); }, G = sh.ground, s = G.r / 0.72, yW = Y(sh.waterY), cover = clamp(S.cover || 0, 0, 1), i;
      var col = function (c, up) { return css(fogged(lightK(c, up))); }, snowC = function (c, f) { return mix(c, [0.92, 0.95, 1], cover * f); };
      // 沙岸、草丘
      ctx.fillStyle = col(snowC(PAL.sand, 0.9), 0.4); ctx.beginPath(); ctx.ellipse(X(0), yW + 0.01 * k, G.r * 1.04 * k, 0.07 * k * s, 0, 0, TAU); ctx.fill();
      var gtop = Y(G.y + 0.1 * s);
      var gr = ctx.createLinearGradient(0, gtop, 0, yW); gr.addColorStop(0, col(snowC(PAL.grass, 1), 0.5)); gr.addColorStop(1, col(snowC(PAL.grass2, 0.85), 0.25));
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(X(-G.r * 0.94), yW); ctx.bezierCurveTo(X(-G.r * 0.7), gtop - 0.02 * k, X(-G.r * 0.2), gtop - 0.05 * k * s, X(0.05 * s), gtop - 0.04 * k * s); ctx.bezierCurveTo(X(G.r * 0.4), gtop - 0.03 * k * s, X(G.r * 0.75), gtop + 0.02 * k, X(G.r * 0.94), yW); ctx.closePath(); ctx.fill();
      var gy = function (x) { var u = clamp(Math.abs(x) / (G.r * 0.94), 0, 1); return G.y + 0.13 * s * (1 - u * u * u) - 0.02 * s; };
      var round = function (x, sc) { var y0 = gy(x), w = 0.02 * sc; ctx.fillStyle = col(PAL.trunk, 0.3); ctx.fillRect(X(x - w), Y(y0 + 0.16 * sc), w * 2 * k, 0.17 * sc * k); ctx.fillStyle = col(snowC(PAL.leaf, 0.7), 0.46); ctx.beginPath(); ctx.arc(X(x), Y(y0 + 0.24 * sc), 0.1 * sc * k, 0, TAU); ctx.arc(X(x - 0.07 * sc), Y(y0 + 0.19 * sc), 0.075 * sc * k, 0, TAU); ctx.arc(X(x + 0.07 * sc), Y(y0 + 0.2 * sc), 0.07 * sc * k, 0, TAU); ctx.fill(); };
      var pine = function (x, sc) { var y0 = gy(x), j; ctx.fillStyle = col(PAL.trunk, 0.3); ctx.fillRect(X(x - 0.012 * sc), Y(y0 + 0.06 * sc), 0.024 * sc * k, 0.07 * sc * k); ctx.fillStyle = col(snowC(PAL.pine, 0.7), 0.44); for (j = 0; j < 3; j++) { var b = y0 + (0.05 + j * 0.085) * sc, w = (0.085 - j * 0.02) * sc; ctx.beginPath(); ctx.moveTo(X(x - w), Y(b)); ctx.lineTo(X(x + w), Y(b)); ctx.lineTo(X(x), Y(b + 0.14 * sc)); ctx.closePath(); ctx.fill(); } };
      var tower = function (x, w, h, c) { var y0 = gy(x) - 0.01, j, m; ctx.fillStyle = col(c, 0.4); ctx.fillRect(X(x - w / 2), Y(y0 + h), w * k, h * k); ctx.fillStyle = css(mix(lightK(PAL.tower2, 0.3), PAL.win, clamp(look.glow, 0, 1)), 0.9); for (j = 0; j < Math.floor(h / 0.05); j++) for (m = 0; m < 2; m++) if (hash(j * 7 + m + x * 50) > 0.35) ctx.fillRect(X(x - w * 0.28 + m * w * 0.36), Y(y0 + h - 0.03 - j * 0.05), w * 0.2 * k, 0.022 * k); };
      if (this.biome === 'city') { tower(-0.3 * s, 0.1 * s, 0.3 * s, PAL.tower); tower(-0.17 * s, 0.09 * s, 0.2 * s, PAL.tower2); tower(0.3 * s, 0.11 * s, 0.36 * s, PAL.tower); tower(0.44 * s, 0.08 * s, 0.17 * s, PAL.tower2); round(-0.48 * s, 0.6 * s); }
      else if (this.biome === 'forest') { pine(-0.46 * s, 1.2 * s); pine(-0.3 * s, 1.5 * s); round(-0.14 * s, 0.9 * s); pine(0.28 * s, 1.6 * s); pine(0.42 * s, 1.15 * s); pine(0.54 * s, 0.9 * s); }
      else { round(-0.33 * s, 1.05 * s); pine(0.33 * s, 1.25 * s); if (this.biome === 'garden') round(0.5 * s, 0.6 * s); }
      // 小屋
      if (this.residents.indexOf('house') >= 0) {
        var hx = 0.02 * s, hy = gy(hx) - 0.01, hw = 0.19 * s, hh = 0.11 * s;
        ctx.fillStyle = col(PAL.wall, 0.48); ctx.fillRect(X(hx - hw / 2), Y(hy + hh), hw * k, hh * k);
        ctx.fillStyle = col(snowC(PAL.roof, 0.85), 0.48); ctx.beginPath(); ctx.moveTo(X(hx - hw * 0.64), Y(hy + hh)); ctx.lineTo(X(hx + hw * 0.64), Y(hy + hh)); ctx.lineTo(X(hx + hw * 0.3), Y(hy + hh + 0.085 * s)); ctx.lineTo(X(hx - hw * 0.3), Y(hy + hh + 0.085 * s)); ctx.closePath(); ctx.fill();
        ctx.fillStyle = col(PAL.door, 0.4); ctx.fillRect(X(hx - hw * 0.34), Y(hy + hh * 0.62), hw * 0.2 * k, hh * 0.62 * k);
        ctx.fillStyle = css(mix(lightK(PAL.win, 0.4), [1, 0.88, 0.56], clamp(0.25 + look.glow, 0, 1))); ctx.fillRect(X(hx + hw * 0.08), Y(hy + hh * 0.72), hw * 0.26 * k, hh * 0.4 * k);
        if (look.glow > 0.5) { var wg = ctx.createRadialGradient(X(hx + hw * 0.2), Y(hy + hh * 0.5), 0, X(hx + hw * 0.2), Y(hy + hh * 0.5), 0.12 * k * s); wg.addColorStop(0, 'rgba(255,220,140,0.35)'); wg.addColorStop(1, 'rgba(255,220,140,0)'); ctx.fillStyle = wg; ctx.fillRect(X(hx - 0.2 * s), Y(hy + 0.3 * s), 0.5 * s * k, 0.4 * s * k); }
      }
      // 花
      var nf = this.biome === 'garden' ? 16 : this.biome === 'meadow' ? 6 : 0;
      for (i = 0; i < nf; i++) { var fx = (hash(i + 60) * 2 - 1) * G.r * 0.8, fy = gy(fx) - 0.02 - hash(i + 70) * 0.05 * s; ctx.fillStyle = col(snowC(PAL.flower[i % 4], 0.6), 0.5); ctx.beginPath(); ctx.arc(X(fx), Y(fy), 0.013 * k * s, 0, TAU); ctx.fill(); }
      var t = S.t || 0, calm = !!S.reduced;
      if (this.residents.indexOf('rabbit') >= 0) {
        var rx = -0.14 * s, ph = (t * 0.5) % 4, hop = !calm && ph < 0.9 ? Math.abs(Math.sin(ph / 0.9 * TAU)) * 0.04 * s : 0, ry = gy(rx) - 0.035 * s + hop;
        ctx.fillStyle = col(PAL.fur, 0.5); ctx.beginPath(); ctx.ellipse(X(rx), Y(ry + 0.03 * s), 0.036 * s * k, 0.03 * s * k, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(X(rx + 0.03 * s), Y(ry + 0.062 * s), 0.022 * s * k, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(X(rx + 0.022 * s), Y(ry + 0.1 * s), 0.007 * s * k, 0.024 * s * k, -0.15, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(X(rx + 0.038 * s), Y(ry + 0.1 * s), 0.007 * s * k, 0.024 * s * k, 0.15, 0, TAU); ctx.fill();
      }
      if (this.residents.indexOf('bear') >= 0) {
        var bx = 0.2 * s, byy = gy(bx) - 0.04 * s;
        ctx.fillStyle = col(PAL.bear, 0.48); ctx.beginPath(); ctx.ellipse(X(bx), Y(byy + 0.04 * s), 0.042 * s * k, 0.046 * s * k, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(X(bx), Y(byy + 0.1 * s), 0.034 * s * k, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(X(bx - 0.027 * s), Y(byy + 0.13 * s), 0.013 * s * k, 0, TAU); ctx.arc(X(bx + 0.027 * s), Y(byy + 0.13 * s), 0.013 * s * k, 0, TAU); ctx.fill();
        ctx.fillStyle = col(PAL.fur, 0.5); ctx.beginPath(); ctx.ellipse(X(bx), Y(byy + 0.092 * s), 0.014 * s * k, 0.011 * s * k, 0, 0, TAU); ctx.fill();
      }
      // 雪堆在岸邊
      if (cover > 0.05) { ctx.fillStyle = css(fogged(lightK([0.94, 0.96, 1], 0.5)), cover * 0.9); ctx.beginPath(); ctx.ellipse(X(0), yW + 0.012 * k, G.r * 1.06 * k, 0.035 * k * s, 0, 0, TAU); ctx.fill(); }
    },
    /* 雨、雪、葉子、沙塵 */
    weather: function (ctx, look, S, dt, t, calm) {
      var self = this, sh = this.shape, k = this.k, X = function (x) { return self.X(x); }, Y = function (y) { return self.Y(y); }, i, p, y0 = sh.waterY, y1 = sh.skyTop - 0.05;
      var need = function (L, n) { while (L.length < n) L.push({ x: hash(L.length * 3.1 + L.length) * 2 - 1, y: Math.random(), r: Math.random(), vx: 0, vy: 0 }); };
      var kick = S.kick && !calm ? S.kick : null;
      // 雨
      var nr = Math.round(clamp(look.rain, 0, 1) * (calm ? 14 : 46));
      if (nr > 0) {
        need(this.drops, 46); var slant = look.wind * 0.35 + (S.grav ? S.grav[0] * 0.5 : 0), len = lerp(0.06, 0.13, look.rain);
        ctx.strokeStyle = 'rgba(225,236,255,' + clamp(0.3 + look.rain * 0.3, 0, 0.7).toFixed(3) + ')'; ctx.lineWidth = Math.max(0.8, lerp(0.006, 0.009, look.rain) * k); ctx.beginPath();
        for (i = 0; i < nr; i++) { p = this.drops[i]; p.y -= dt * (1.1 + p.r * 0.6) * (calm ? 0.4 : 1); if (p.y < 0) { p.y += 1; p.x = Math.random() * 2 - 1; } var yy = lerp(y0, sh.clouds[1], p.y), xx = p.x * sh.rIn(yy) * 0.9 + slant * (1 - p.y) * 0.3; ctx.moveTo(X(xx), Y(yy)); ctx.lineTo(X(xx - slant * len), Y(yy + len)); }
        ctx.stroke();
      }
      var soft = function (L, n, amount, o) {
        var act = Math.round(clamp(amount, 0, 1) * n); if (act < 1) return;
        need(L, n);
        for (i = 0; i < act; i++) {
          p = L[i];
          if (kick) { p.vx += (kick[0] + (Math.random() - 0.5) * kick[2]) * 0.6; p.vy += (Math.abs(kick[1]) + kick[2] * Math.random()) * 0.5; }
          p.vx += (o.wx + Math.sin(t * (0.8 + p.r) + p.r * 20) * o.sway - p.vx) * 1.5 * dt; p.vy += (-o.fall * (0.6 + p.r * 0.8) - p.vy) * 1.5 * dt;
          p.x += p.vx * dt * (calm ? 0.3 : 1); p.y += p.vy * dt * (calm ? 0.3 : 1) / (y1 - y0);
          if (p.x > 1) p.x -= 2; if (p.x < -1) p.x += 2;
          if (p.y < 0) { if (o.wrap) { p.y += 1; p.x = Math.random() * 2 - 1; } else { p.y = 0; p.vy = Math.abs(p.vy) * 0.3; } } if (p.y > 1) { p.y = 1; p.vy = -Math.abs(p.vy) * 0.3; }
          var yy = lerp(y0, y1, p.y), xx = p.x * sh.rIn(yy) * 0.92; o.draw(X(xx), Y(yy), p, i);
        }
      };
      ctx.fillStyle = 'rgba(255,255,255,' + clamp(look.snow * 2, 0, 0.95).toFixed(3) + ')';
      soft(this.flakes, calm ? 26 : 70, look.snow, { wx: look.wind * 0.3, sway: 0.06, fall: 0.18, wrap: true, draw: function (px, py, q) { ctx.beginPath(); ctx.arc(px, py, (0.008 + q.r * 0.012) * k, 0, TAU); ctx.fill(); } });
      var LC = [C.rgb('#7CC46A'), C.rgb('#F0A85A'), C.rgb('#E8C45A')];
      soft(this.bits, 22, Math.max(look.leaves * 0.7, 0), { wx: 0.25 + look.wind * 0.5, sway: 0.3, fall: 0.02, wrap: true, draw: function (px, py, q, j) { ctx.fillStyle = css(LC[j % 3], clamp(look.leaves * 2, 0, 1)); ctx.save(); ctx.translate(px, py + Math.sin(t * 2 + q.r * 30) * 0.05 * k); ctx.rotate(t * (1 + q.r * 2) + q.r * 6); ctx.beginPath(); ctx.ellipse(0, 0, 0.022 * k, 0.01 * k, 0, 0, TAU); ctx.fill(); ctx.restore(); } });
      if (look.dust > 0.02) { ctx.fillStyle = 'rgba(255,236,180,' + (0.55 * look.dust).toFixed(3) + ')'; for (i = 0; i < 40; i++) { var dyy = lerp(y0 + 0.05, y1, hash(i + 800)), dxx = (((hash(i + 900) * 2 - 1) + (calm ? 0 : t * 0.04 * (0.5 + hash(i)))) % 1) * sh.rIn(dyy) * 0.92; ctx.beginPath(); ctx.arc(X(dxx), Y(dyy + Math.sin(t * 0.6 + i) * 0.02), (0.006 + hash(i + 950) * 0.008) * k, 0, TAU); ctx.fill(); } }
    },
    fogVeil: function (ctx, look, S) {
      var v = this.veil;
      if (!v || v.width !== this.w || v.height !== this.h) { v = this.veil = document.createElement('canvas'); v.width = this.w; v.height = this.h; }
      var x = v.getContext('2d'); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, v.width, v.height);
      x.fillStyle = this.dark ? 'rgba(170,184,214,' + (look.gfog * 0.62).toFixed(3) + ')' : 'rgba(244,248,255,' + (look.gfog * 0.7).toFixed(3) + ')'; x.fillRect(0, 0, v.width, v.height);
      if (S.mask) { x.globalCompositeOperation = 'destination-out'; x.drawImage(S.mask, 0, 0, v.width, v.height); }
      ctx.drawImage(v, 0, 0);
    },
    hourglass: function (ctx, front) {
      var self = this, sh = this.shape, k = this.k, X = function (x) { return self.X(x); }, Y = function (y) { return self.Y(y); }, wood = this.dark ? '#8A6A4C' : '#B58B62', brass = this.dark ? '#A8935E' : '#D4BD82', i;
      if (!front) { ctx.fillStyle = brass; for (i = -1; i <= 1; i += 2) ctx.fillRect(X(i * 0.72) - 0.02 * k, Y(1.24), 0.04 * k, 2.48 * k); return; }
      ctx.fillStyle = wood; [1.24, -1.34].forEach(function (y) { ctx.beginPath(); ctx.roundRect(X(-0.82), Y(y + 0.1), 1.64 * k, 0.1 * k, 0.03 * k); ctx.fill(); });
    },
    /* 瓶塞與吊飾 */
    cap: function (ctx, look, S, t, calm) {
      var self = this, sh = this.shape, k = this.k, nk = sh.neck, X = function (x) { return self.X(x); }, Y = function (y) { return self.Y(y); }, g, sw = calm ? 0 : Math.sin(t * 1.25) * (0.03 + look.wind * 0.1), D = this.dark ? 0.78 : 1;
      var sh2 = function (c) { return css([c[0] * D, c[1] * D, c[2] * D]); };
      if (sh.cap === 'cork' || sh.cap === 'wish') {
        var r = nk.r - 0.012, y0 = nk.top - 0.14, h = sh.cap === 'wish' ? 0.3 : 0.32;
        g = ctx.createLinearGradient(X(-r), 0, X(r), 0); g.addColorStop(0, sh2(H('#B48C62'))); g.addColorStop(0.35, sh2(H('#DDB98C'))); g.addColorStop(1, sh2(H('#A9815A')));
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(X(-r * 0.94), Y(y0)); ctx.lineTo(X(r * 0.94), Y(y0)); ctx.lineTo(X(r * 1.08), Y(y0 + h)); ctx.lineTo(X(-r * 1.08), Y(y0 + h)); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = sh2(H('#D9C6A0')); ctx.lineWidth = 0.03 * k; ctx.beginPath(); ctx.moveTo(X(-nk.r - 0.02), Y(nk.y - 0.035)); ctx.lineTo(X(nk.r + 0.02), Y(nk.y - 0.035)); ctx.stroke();
        // 吊牌／星星
        var ax = X(nk.r * 0.6), ay = Y(nk.y - 0.04), L = 0.3 * k;
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(-0.7 + sw); ctx.strokeStyle = sh2(H('#D9C6A0')); ctx.lineWidth = Math.max(1, 0.012 * k); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, L); ctx.stroke(); ctx.translate(0, L);
        if (sh.cap === 'cork') { ctx.fillStyle = sh2(H('#FBF6EA')); ctx.beginPath(); ctx.roundRect(-0.07 * k, 0, 0.14 * k, 0.17 * k, 0.012 * k); ctx.fill(); ctx.fillStyle = sh2(H('#CDBDA2')); ctx.fillRect(-0.045 * k, 0.07 * k, 0.09 * k, 0.01 * k); ctx.fillRect(-0.035 * k, 0.1 * k, 0.07 * k, 0.01 * k); }
        else { ctx.fillStyle = sh2(H('#F5D577')); ctx.beginPath(); for (var i = 0; i < 10; i++) { var a = i / 10 * TAU - Math.PI / 2, rr = (i % 2 ? 0.045 : 0.1) * k; ctx.lineTo(Math.cos(a) * rr, 0.09 * k + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); }
        ctx.restore();
      } else if (sh.cap === 'crystal') {
        ctx.fillStyle = sh2(H('#7C6AB0')); ctx.fillRect(X(-nk.r - 0.03), Y(nk.top + 0.07), (nk.r + 0.03) * 2 * k, 0.09 * k);
        var cy = nk.top + 0.26; g = ctx.createLinearGradient(X(-0.15), 0, X(0.15), 0); g.addColorStop(0, sh2(H('#EDE4FF'))); g.addColorStop(0.5, sh2(H('#CBB8FF'))); g.addColorStop(1, sh2(H('#9A86D8')));
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(X(0), Y(cy + 0.21)); ctx.lineTo(X(0.15), Y(cy)); ctx.lineTo(X(0), Y(cy - 0.19)); ctx.lineTo(X(-0.15), Y(cy)); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = Math.max(1, 0.01 * k); ctx.beginPath(); ctx.moveTo(X(0), Y(cy + 0.21)); ctx.lineTo(X(0), Y(cy - 0.19)); ctx.moveTo(X(-0.15), Y(cy)); ctx.lineTo(X(0.15), Y(cy)); ctx.stroke();
      } else if (sh.cap === 'bear') {
        var ly = nk.y + 0.02, cream = sh2(H('#F9EEDC'));
        ctx.fillStyle = cream; [-1, 1].forEach(function (s) { ctx.beginPath(); ctx.arc(X(s * 0.43), Y(ly + 0.4), 0.19 * k, 0, TAU); ctx.fill(); });
        ctx.fillStyle = sh2(H('#F6C9C0')); [-1, 1].forEach(function (s) { ctx.beginPath(); ctx.arc(X(s * 0.43), Y(ly + 0.4), 0.105 * k, 0, TAU); ctx.fill(); });
        ctx.fillStyle = cream; ctx.beginPath(); ctx.moveTo(X(-0.69), Y(ly - 0.03)); ctx.bezierCurveTo(X(-0.74), Y(ly + 0.3), X(-0.45), Y(ly + 0.43), X(0), Y(ly + 0.43)); ctx.bezierCurveTo(X(0.45), Y(ly + 0.43), X(0.74), Y(ly + 0.3), X(0.69), Y(ly - 0.03)); ctx.closePath(); ctx.fill();
        ctx.fillStyle = sh2(H('#EBD7B8')); ctx.fillRect(X(-0.7), Y(ly + 0.03), 1.4 * k, 0.045 * k);
        ctx.fillStyle = '#4A3A36'; ctx.beginPath(); ctx.arc(X(-0.2), Y(ly + 0.24), 0.03 * k, 0, TAU); ctx.arc(X(0.2), Y(ly + 0.24), 0.03 * k, 0, TAU); ctx.fill();
        ctx.fillStyle = sh2(H('#FFFAF0')); ctx.beginPath(); ctx.ellipse(X(0), Y(ly + 0.15), 0.1 * k, 0.07 * k, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#4A3A36'; ctx.beginPath(); ctx.ellipse(X(0), Y(ly + 0.17), 0.035 * k, 0.024 * k, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(247,196,192,0.8)'; ctx.beginPath(); ctx.ellipse(X(-0.36), Y(ly + 0.13), 0.05 * k, 0.032 * k, 0, 0, TAU); ctx.ellipse(X(0.36), Y(ly + 0.13), 0.05 * k, 0.032 * k, 0, 0, TAU); ctx.fill();
      } else if (sh.cap === 'furin') {
        ctx.strokeStyle = sh2(H('#D8574F')); ctx.lineWidth = Math.max(1, 0.016 * k); ctx.beginPath(); ctx.moveTo(X(0), Y(nk.top + 0.03)); ctx.lineTo(X(0), Y(nk.top + 0.38)); ctx.stroke(); ctx.fillStyle = sh2(H('#D8574F')); ctx.beginPath(); ctx.arc(X(0), Y(nk.top + 0.03), 0.065 * k, 0, TAU); ctx.fill();
        ctx.save(); ctx.translate(X(0), Y(-0.56)); ctx.rotate(sw * 1.6); ctx.strokeStyle = sh2(H('#E9E2D6')); ctx.lineWidth = Math.max(1, 0.012 * k); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 0.5 * k); ctx.stroke();
        ctx.fillStyle = 'rgba(214,236,246,0.9)'; ctx.beginPath(); ctx.arc(0, 0.2 * k, 0.045 * k, 0, TAU); ctx.fill();
        g = ctx.createLinearGradient(0, 0.5 * k, 0, 1.25 * k); g.addColorStop(0, sh2(H('#FCF8EE'))); g.addColorStop(1, sh2(H('#B8DBF2'))); ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-0.085 * k, 0.5 * k, 0.17 * k, 0.75 * k, 0.012 * k); ctx.fill();
        ctx.strokeStyle = sh2(H('#5C8FC7')); ctx.lineWidth = Math.max(1, 0.012 * k); ctx.beginPath(); ctx.moveTo(0, 0.64 * k); ctx.lineTo(0, 1.08 * k); ctx.stroke();
        ctx.restore();
      } else if (sh.cap === 'hourglass') this.hourglass(ctx, true);
    }
  };
  window.WB2D = { create: function (o) { return new Bottle(o || {}); } };
})();
