/* 聊天 · Liquid UI（液態玻璃・夜色為底）
   開關在「聊天主題」最上面。開了之後：
   - 消息頁換成液態排版：帳號膠囊、大頭像＋斜體標題、快捷圖示、音樂卡、兩顆分組膠囊、Chat／Group／Star／Friend／Unread、
     頭像膠囊、玻璃列表、問候卡；底欄變成兩張「網頁卡」膠囊（左邊三個分頁、右邊是我）
   - 夜色桌布：城市夜色、沙丘月夜、雨夜窗景、月光海面（程式畫的），或自己的照片（存進這台裝置的資料庫，備份會帶走）
   - 玻璃：深邃（霧面、比較暗）或通透（清透、看得到更多桌布）；玻璃上有慢慢流動的光
   - Duo 開合景深：上下緣一層一層漸進模糊、滑動時卡片往後退成多層景深、滑快時畫面虛實流轉、換分頁時像折疊屏打開
   - 聊天室也可以一起換：桌布、玻璃氣泡
   設定存在 localStorage「warmth.wx.lq」。 */
(function () {
  'use strict';
  if (window.WXL) return;
  var KEY = 'warmth.wx.lq';
  var DEF = { on: false, wall: 'city', tone: 'deep', duo: true, k: 2, chat: true, flow: true, photo: '', title: 'WeChat' };
  var WALLS = [['city', '城市夜色', 'City night'], ['dune', '沙丘月夜', 'Moon dune'], ['rain', '雨夜窗景', 'Rainy glass'], ['sea', '月光海面', 'Moon sea']];
  var REDUCE = false;
  try { REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { REDUCE = false; }

  function get() {
    var o = null; try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { o = null; }
    o = o && typeof o === 'object' ? o : {};
    var c = {};
    Object.keys(DEF).forEach(function (k) { c[k] = o[k] === undefined ? DEF[k] : o[k]; });
    c.on = c.on === true; c.duo = c.duo !== false; c.chat = c.chat !== false; c.flow = c.flow !== false;
    c.k = Math.max(1, Math.min(3, +c.k || 2));
    c.tone = c.tone === 'clear' ? 'clear' : 'deep';
    if (c.wall !== 'photo' && !WALLS.some(function (w) { return w[0] === c.wall; })) c.wall = 'city';
    if (c.wall === 'photo' && !/^\/uploads\/[\w.-]+$/.test(c.photo || '')) c.wall = 'city';
    c.title = String(c.title || 'WeChat').slice(0, 16);
    return c;
  }
  function set(p) {
    var c = Object.assign(get(), p || {});
    try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { return false; }
    try { window.dispatchEvent(new CustomEvent('wxl:change', { detail: c })); } catch (e) { /* 略過 */ }
    return true;
  }

  // ---------- 夜色桌布（程式畫的，不用外部圖片）：每次畫出來的樣子固定 ----------
  function rng(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
  function grain(g, w, h, a, R) {
    var n = Math.floor(w * h / 90);
    for (var i = 0; i < n; i++) { var v = R() > 0.5 ? 255 : 0; g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + (a * R()).toFixed(3) + ')'; g.fillRect(R() * w, R() * h, 1, 1); }
  }
  function soft(g, x, y, r, col) { var rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2); }
  var PAINT = {
    city: function (g, w, h) {
      var R = rng(20261129), sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#03060C'); sky.addColorStop(0.42, '#0A1322'); sky.addColorStop(0.62, '#182338'); sky.addColorStop(0.78, '#0B111D'); sky.addColorStop(1, '#05070C');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      soft(g, w * 0.55, h * 0.6, w * 0.9, 'rgba(70,96,140,.28)');
      soft(g, w * 0.2, h * 0.66, w * 0.5, 'rgba(255,190,130,.08)');
      var base = h * 0.72;
      function tower(x, tw, th, col, lit, warm) {
        g.fillStyle = col; g.fillRect(x, base - th, tw, th + h * 0.02);
        g.fillStyle = 'rgba(160,190,230,.05)'; g.fillRect(x, base - th, Math.max(1, tw * 0.08), th);
        var cw = Math.max(2, tw / Math.round(tw / 7)), rh = 8;
        for (var yy = base - th + 10; yy < base - 4; yy += rh) for (var xx = x + 3; xx < x + tw - 4; xx += cw) {
          if (R() > lit) continue;
          var a = 0.35 + R() * 0.6;
          g.fillStyle = warm && R() > 0.35 ? 'rgba(255,214,160,' + a + ')' : 'rgba(170,205,255,' + (a * 0.8) + ')';
          g.fillRect(xx, yy, Math.max(1.5, cw * 0.45), 3);
        }
      }
      for (var i = 0; i < 26; i++) { var tw = w * (0.05 + R() * 0.08); tower(R() * w - tw / 2, tw, h * (0.08 + R() * 0.16), '#0B1220', 0.08, true); }
      for (var j = 0; j < 12; j++) { var tw2 = w * (0.09 + R() * 0.11); tower(R() * w - tw2 / 2, tw2, h * (0.2 + R() * 0.26), '#070C17', 0.16, j % 3 === 0); }
      // 中間那棟最高的塔：細長尖頂、紅色航空燈
      var cx = w * 0.56, ct = h * 0.56;
      g.fillStyle = '#060A14'; g.beginPath(); g.moveTo(cx - w * 0.06, base); g.lineTo(cx - w * 0.045, base - ct * 0.7); g.lineTo(cx - w * 0.02, base - ct * 0.9); g.lineTo(cx, base - ct); g.lineTo(cx + w * 0.02, base - ct * 0.9); g.lineTo(cx + w * 0.045, base - ct * 0.7); g.lineTo(cx + w * 0.06, base); g.closePath(); g.fill();
      for (var k = 0; k < 140; k++) { g.fillStyle = 'rgba(180,210,255,' + (0.2 + R() * 0.5) + ')'; g.fillRect(cx - w * 0.04 + R() * w * 0.08, base - ct * 0.66 + R() * ct * 0.62, 2, 2.5); }
      g.fillStyle = '#FF4A4A'; g.fillRect(cx - 1, base - ct - 10, 2, 10); soft(g, cx, base - ct - 10, 16, 'rgba(255,70,70,.6)');
      // 霧和地面的倒影
      var fog = g.createLinearGradient(0, base - h * 0.12, 0, base + h * 0.04);
      fog.addColorStop(0, 'rgba(120,150,200,0)'); fog.addColorStop(0.7, 'rgba(120,150,200,.16)'); fog.addColorStop(1, 'rgba(40,50,70,.4)');
      g.fillStyle = fog; g.fillRect(0, base - h * 0.12, w, h * 0.16);
      var gr = g.createLinearGradient(0, base, 0, h); gr.addColorStop(0, '#0A0F19'); gr.addColorStop(1, '#030407');
      g.fillStyle = gr; g.fillRect(0, base, w, h - base);
      for (var m = 0; m < 90; m++) {
        var rx = R() * w, warm = R() > 0.5, ln = h * (0.04 + R() * 0.14);
        var rgd = g.createLinearGradient(0, base, 0, base + ln);
        rgd.addColorStop(0, warm ? 'rgba(255,200,140,.32)' : 'rgba(150,190,255,.26)'); rgd.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = rgd; g.fillRect(rx, base, 1.6 + R() * 2.4, ln);
      }
      grain(g, w, h, 0.05, R);
    },
    dune: function (g, w, h) {
      var R = rng(16091600), sky = g.createLinearGradient(0, 0, 0, h * 0.5);
      sky.addColorStop(0, '#05070B'); sky.addColorStop(1, '#1A1F29');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 260; i++) { g.fillStyle = 'rgba(230,236,255,' + (0.15 + R() * 0.6) + ')'; var s = R() < 0.06 ? 2 : 1; g.fillRect(R() * w, R() * h * 0.42, s, s); }
      soft(g, w * 0.78, h * 0.12, w * 0.42, 'rgba(200,210,235,.16)');
      g.fillStyle = '#E8ECF6'; g.beginPath(); g.arc(w * 0.78, h * 0.12, w * 0.045, 0, Math.PI * 2); g.fill();
      // 沙丘：一層一層往前，越前面越亮；上面有風吹出來的波紋
      var layers = [[0.42, '#151A23', '#232A36'], [0.5, '#1A2029', '#2E3542'], [0.6, '#1E242E', '#3B4351'], [0.72, '#232A35', '#4A5262']];
      layers.forEach(function (L, li) {
        var y0 = h * L[0], amp = h * (0.03 + li * 0.012), ph = R() * 6;
        g.beginPath(); g.moveTo(0, h);
        for (var x = 0; x <= w; x += 6) g.lineTo(x, y0 + Math.sin(x / w * 3.1 + ph) * amp + Math.sin(x / w * 7.3 + ph * 2) * amp * 0.3);
        g.lineTo(w, h); g.closePath();
        var gd = g.createLinearGradient(0, y0 - amp, 0, h); gd.addColorStop(0, L[2]); gd.addColorStop(1, L[1]);
        g.fillStyle = gd; g.fill();
        g.save(); g.clip();
        for (var r = 0; r < 70 + li * 30; r++) {
          var ry = y0 + R() * (h - y0), rl = w * (0.2 + R() * 0.5), rx = R() * w - rl / 2, a = 0.05 + R() * 0.12;
          g.strokeStyle = 'rgba(220,228,245,' + a + ')'; g.lineWidth = 1 + R() * 1.4;
          g.beginPath();
          for (var t = 0; t <= 1.0001; t += 0.05) { var xx = rx + rl * t, yy = ry + Math.sin(t * 6.3 + ry * 0.05) * (3 + li * 2); if (t === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy); }
          g.stroke();
          g.strokeStyle = 'rgba(0,0,0,' + (a * 1.4) + ')'; g.beginPath();
          for (var t2 = 0; t2 <= 1.0001; t2 += 0.05) { var x2 = rx + rl * t2, y2 = ry + 3 + Math.sin(t2 * 6.3 + ry * 0.05) * (3 + li * 2); if (t2 === 0) g.moveTo(x2, y2); else g.lineTo(x2, y2); }
          g.stroke();
        }
        g.restore();
      });
      // 棕櫚樹剪影
      function palm(x, y, s) {
        g.strokeStyle = '#05070A'; g.lineWidth = s * 0.06; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + s * 0.18, y - s * 0.55, x + s * 0.08, y - s); g.stroke();
        var tx = x + s * 0.08, ty = y - s;
        g.fillStyle = '#05070A';
        for (var f = 0; f < 7; f++) {
          var an = -Math.PI + f * Math.PI / 6 + (R() - 0.5) * 0.3, L = s * (0.42 + R() * 0.2);
          g.beginPath(); g.moveTo(tx, ty);
          g.quadraticCurveTo(tx + Math.cos(an) * L * 0.6, ty + Math.sin(an) * L * 0.6 - s * 0.12, tx + Math.cos(an) * L, ty + Math.sin(an) * L + s * 0.12);
          g.quadraticCurveTo(tx + Math.cos(an) * L * 0.55, ty + Math.sin(an) * L * 0.55 - s * 0.05, tx, ty);
          g.fill();
        }
      }
      palm(w * 0.12, h * 0.52, h * 0.2); palm(w * 0.3, h * 0.5, h * 0.13); palm(w * 0.86, h * 0.54, h * 0.24); palm(w * 0.66, h * 0.47, h * 0.1);
      grain(g, w, h, 0.06, R);
    },
    rain: function (g, w, h) {
      var R = rng(7331), bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#060810'); bg.addColorStop(0.5, '#0D1220'); bg.addColorStop(1, '#05060B');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      // 散景：先畫在小畫布再放大＝自然的模糊
      var sm = document.createElement('canvas'); sm.width = Math.round(w / 8); sm.height = Math.round(h / 8);
      var s = sm.getContext('2d'), cols = ['255,190,120', '255,120,150', '120,180,255', '160,255,220', '255,230,170'];
      for (var i = 0; i < 70; i++) { var c = cols[Math.floor(R() * cols.length)], x = R() * sm.width, y = sm.height * (0.25 + R() * 0.7), r = 2 + R() * 9; var rg = s.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, 'rgba(' + c + ',' + (0.25 + R() * 0.45) + ')'); rg.addColorStop(0.7, 'rgba(' + c + ',.08)'); rg.addColorStop(1, 'rgba(' + c + ',0)'); s.fillStyle = rg; s.beginPath(); s.arc(x, y, r, 0, Math.PI * 2); s.fill(); }
      g.imageSmoothingEnabled = true; g.drawImage(sm, 0, 0, w, h);
      // 雨滴與流下來的水痕
      for (var d = 0; d < 520; d++) {
        var dx = R() * w, dy = R() * h, dr = 1 + R() * 3.2;
        g.fillStyle = 'rgba(200,220,255,' + (0.05 + R() * 0.12) + ')'; g.beginPath(); g.arc(dx, dy, dr, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,255,255,' + (0.1 + R() * 0.2) + ')'; g.beginPath(); g.arc(dx - dr * 0.3, dy - dr * 0.3, dr * 0.35, 0, Math.PI * 2); g.fill();
      }
      for (var t = 0; t < 40; t++) { var tx = R() * w, ty = R() * h * 0.6, tl = h * (0.08 + R() * 0.25), gr = g.createLinearGradient(0, ty, 0, ty + tl); gr.addColorStop(0, 'rgba(210,225,255,.16)'); gr.addColorStop(1, 'rgba(210,225,255,0)'); g.fillStyle = gr; g.fillRect(tx, ty, 1.5 + R() * 2, tl); }
      grain(g, w, h, 0.05, R);
    },
    sea: function (g, w, h) {
      var R = rng(424242), sky = g.createLinearGradient(0, 0, 0, h * 0.58);
      sky.addColorStop(0, '#04060C'); sky.addColorStop(1, '#141C2C');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 220; i++) { g.fillStyle = 'rgba(225,232,255,' + (0.12 + R() * 0.55) + ')'; g.fillRect(R() * w, R() * h * 0.5, 1, 1); }
      var mx = w * 0.5, my = h * 0.24;
      soft(g, mx, my, w * 0.6, 'rgba(190,205,240,.14)');
      g.fillStyle = '#EEF2FB'; g.beginPath(); g.arc(mx, my, w * 0.09, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(160,170,195,.25)'; g.beginPath(); g.arc(mx + w * 0.03, my - w * 0.02, w * 0.02, 0, Math.PI * 2); g.arc(mx - w * 0.03, my + w * 0.025, w * 0.014, 0, Math.PI * 2); g.fill();
      var hz = h * 0.58, sea = g.createLinearGradient(0, hz, 0, h); sea.addColorStop(0, '#0E1524'); sea.addColorStop(1, '#03050A');
      g.fillStyle = sea; g.fillRect(0, hz, w, h - hz);
      for (var y = hz; y < h; y += 3 + (y - hz) * 0.02) {
        var spread = w * (0.05 + (y - hz) / (h - hz) * 0.4), n = 3 + Math.floor(R() * 4);
        for (var k = 0; k < n; k++) { var sx = mx + (R() - 0.5) * spread * 2, sl = 6 + R() * spread * 0.4; g.fillStyle = 'rgba(230,236,255,' + (0.18 + R() * 0.5) * (1 - (y - hz) / (h - hz) * 0.6) + ')'; g.fillRect(sx - sl / 2, y, sl, 1.3); }
        g.fillStyle = 'rgba(120,140,180,.05)'; g.fillRect(0, y, w, 1);
      }
      grain(g, w, h, 0.05, R);
    }
  };
  var cache = {};
  function wallURL(kind) {
    if (cache[kind]) return Promise.resolve(cache[kind]);
    return new Promise(function (res) {
      var w = 780, h = 1688, c = document.createElement('canvas'); c.width = w; c.height = h;
      var g = c.getContext('2d');
      try { (PAINT[kind] || PAINT.city)(g, w, h); } catch (e) { g.fillStyle = '#05070C'; g.fillRect(0, 0, w, h); }
      // 模糊版（滑快時交叉淡入）：縮小再放大
      var b = document.createElement('canvas'); b.width = 98; b.height = 211;
      b.getContext('2d').drawImage(c, 0, 0, b.width, b.height);
      var done = 0, out = {};
      var fin = function () { if (++done === 2) { cache[kind] = out; res(out); } };
      c.toBlob(function (bl) { out.sharp = bl ? URL.createObjectURL(bl) : c.toDataURL('image/jpeg', 0.84); fin(); }, 'image/jpeg', 0.86);
      b.toBlob(function (bl) { out.blur = bl ? URL.createObjectURL(bl) : b.toDataURL('image/jpeg', 0.8); fin(); }, 'image/jpeg', 0.8);
    });
  }
  function photoURL(host, url) {
    if (cache['p:' + url]) return Promise.resolve(cache['p:' + url]);
    return Promise.resolve(host && host.fetch ? host.fetch(url) : fetch(url)).then(function (r) { if (!r || !r.ok) throw new Error('HTTP'); return r.blob(); }).then(function (bl) {
      var sharp = URL.createObjectURL(bl);
      return new Promise(function (res) {
        var im = new Image();
        im.onload = function () {
          var b = document.createElement('canvas'); b.width = 98; b.height = Math.max(1, Math.round(98 * im.naturalHeight / Math.max(1, im.naturalWidth)));
          b.getContext('2d').drawImage(im, 0, 0, b.width, b.height);
          b.toBlob(function (bb) { var o = { sharp: sharp, blur: bb ? URL.createObjectURL(bb) : sharp }; cache['p:' + url] = o; res(o); }, 'image/jpeg', 0.8);
        };
        im.onerror = function () { res({ sharp: sharp, blur: sharp }); };
        im.src = sharp;
      });
    });
  }

  // ============================================================
  // 接到聊天 App（wx.js 把畫面需要的東西交給這裡）
  // ============================================================
  function attach(x) {
    var esc = x.esc, svg = x.svg, I = x.I, inst = x.inst, host = x.host, W = x.W;
    var STAR = 'warmth.wx.star';
    var ltab = 'chat', wallTok = 0, applied = '';
    function stars() { try { var a = JSON.parse(localStorage.getItem(STAR) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
    function toggleStar(k) { var a = stars(), i = a.indexOf(k); if (i >= 0) a.splice(i, 1); else a.unshift(k); try { localStorage.setItem(STAR, JSON.stringify(a.slice(0, 60))); } catch (e) { /* 略過 */ } return i < 0; }
    var IC = {
      verified: 'M12 2.5l2.2 1.6 2.7-.1.9 2.6 2.2 1.6-.8 2.6.8 2.6-2.2 1.6-.9 2.6-2.7-.1L12 21.5l-2.2-1.6-2.7.1-.9-2.6L4 15.8l.8-2.6L4 10.6l2.2-1.6.9-2.6 2.7.1z',
      tick: 'M8.5 12.2l2.4 2.4 4.6-4.8', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6',
      chat: 'M4 6.5h16v10H9.5L5.5 20v-3.5H4z', phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',
      video: 'M3.5 7h11v10h-11zM14.5 10.5l6-3.5v10l-6-3.5', mail: 'M3.5 5.5h17v13h-17zM3.5 6.5l8.5 6.5 8.5-6.5', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2',
      plus: 'M12 5v14M5 12h14', star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z', brush: 'M4 20c3 0 4-1.5 4-3.5a2.5 2.5 0 0 0-2.5-2.5C3.5 14 4 17 4 20zM8.5 13.5L19 3l2 2-10.5 10.5'
    };
    function on() { return get().on && !(window.WCS && window.WCS.get() !== 'warmth'); }   // 選了別的聊天排版（chat-styles.js）時，Liquid 先讓開
    function key() { var c = get(); return [c.on, c.wall, c.photo, c.tone, c.duo, c.k, c.flow].join('|'); }

    // ---------- 桌布與玻璃 ----------
    function els() { return Object.keys(x.panes).map(function (k) { return x.panes[k]; }).concat([x.nav, x.floor, x.sheet]); }
    function blurLayer() {
      var b = x.floor.querySelector('.lq-blur');
      if (!b) { b = document.createElement('i'); b.className = 'lq-blur'; b.setAttribute('aria-hidden', 'true'); x.floor.appendChild(b); }
      return b;
    }
    function tone() {
      var c = get(), k = key();
      els().forEach(function (el) {
        el.classList.add('wx-lq'); el.classList.toggle('lq-clear', c.tone === 'clear'); el.classList.toggle('lq-flow', c.flow && !REDUCE);
        el.classList.toggle('lq-duo', c.duo && !REDUCE); el.setAttribute('data-lqk', String(c.k));
        el.classList.remove('lt');
      });
      document.documentElement.classList.toggle('wx-lqchat', c.chat && ((inst.state || {}).look || {}).pk === 'wxt_lq');
      navLiquid(true);
      if (applied === k) return;
      applied = k;
      var tok = ++wallTok;
      var pr = c.wall === 'photo' ? photoURL(host, c.photo).catch(function () { return wallURL('city'); }) : wallURL(c.wall);
      pr.then(function (u) {
        if (tok !== wallTok) return;
        var dim = c.tone === 'clear' ? 'linear-gradient(180deg, rgba(0,0,0,.28), rgba(0,0,0,.06) 38%, rgba(0,0,0,.42))' : 'linear-gradient(180deg, rgba(2,4,10,.5), rgba(2,4,10,.22) 40%, rgba(2,4,10,.62))';
        x.floor.style.setProperty('--lq-wall', 'url("' + u.sharp + '")');
        x.floor.style.setProperty('--lq-dim', dim);
        blurLayer().style.backgroundImage = 'url("' + u.blur + '")';
        document.documentElement.style.setProperty('--lq-wall', 'url("' + u.sharp + '")');
        document.documentElement.style.setProperty('--lq-wallb', 'url("' + u.blur + '")');
      });
    }
    function off() {
      applied = ''; wallTok++;
      els().forEach(function (el) { el.classList.remove('wx-lq', 'lq-clear', 'lq-flow', 'lq-duo'); el.removeAttribute('data-lqk'); });
      document.documentElement.classList.remove('wx-lqchat');
      navLiquid(false);
      var b = x.floor.querySelector('.lq-blur'); if (b) b.remove();
    }
    // 底欄：兩張「網頁卡」膠囊（左：消息、通訊錄、發現；右：我＋頭像）
    function navLiquid(want) {
      var nav = x.nav, has = !!nav.querySelector('.lq-cap');
      if (want && !has) {
        var L = document.createElement('div'), R = document.createElement('div');
        L.className = 'lq-cap lq-capL'; R.className = 'lq-cap lq-capR';
        ['inbox', 'hub', 'contacts', 'discover'].forEach(function (k) { var b = nav.querySelector('[data-wx-tab="' + k + '"]'); if (b) L.appendChild(b); });
        var mb = nav.querySelector('[data-wx-tab="me"]');
        if (mb) { R.appendChild(mb); var av = document.createElement('span'); av.className = 'lq-meav'; av.innerHTML = x.avatar(x.me.name, x.me.av, 'xs'); R.appendChild(av); }
        nav.appendChild(L); nav.appendChild(R); nav.classList.add('lq-nav');
      } else if (!want && has) {
        ['inbox', 'hub', 'contacts', 'discover', 'me'].forEach(function (k) { var b = nav.querySelector('[data-wx-tab="' + k + '"]'); if (b) nav.appendChild(b); });
        Array.prototype.forEach.call(nav.querySelectorAll('.lq-cap'), function (c) { c.remove(); });
        nav.classList.remove('lq-nav');
      }
      if (want) { var a = nav.querySelector('.lq-meav'); if (a) a.innerHTML = x.avatar(x.me.name, x.me.av, 'xs'); }
    }

    // ---------- 消息頁 ----------
    function greet() {
      var d = new Date(), h = d.getHours(), W7 = '日一二三四五六';
      var g = h >= 5 && h < 11 ? 'Good Morning' : h < 17 && h >= 11 ? 'Good Afternoon' : h < 22 && h >= 17 ? 'Good Evening' : 'Good Night';
      return { g: 'Hi! ' + g + '!', d: '週' + W7[d.getDay()] + '　' + d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日' };
    }
    function head() {
      return '<div class="lq-top"><button type="button" class="lq-ib lq-home lq-glass" data-wx="home" aria-label="回主畫面">' + svg(I.back) + '</button>' +
        '<button type="button" class="lq-acct lq-glass" data-wx="tab" data-t="me" aria-label="我：' + esc(x.me.name) + '">' + x.avatar(x.me.name, x.me.av, 'xs') +
        '<b>' + esc(x.me.name) + '</b><svg class="lq-vf" viewBox="0 0 24 24" aria-hidden="true"><path class="o" d="' + IC.verified + '"/><path class="t" d="' + IC.tick + '"/></svg></button>' +
        '<span class="sp"></span><button type="button" class="lq-ib" data-wx="lq-search" aria-label="搜尋角色、聊天記錄">' + svg('M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20') + '</button>' +
        '<button type="button" class="lq-ib" data-wx="themes" aria-label="Liquid UI 與聊天主題">' + svg(IC.brush) + '</button>' +
        '<button type="button" class="lq-ib" data-wx="tab" data-t="me" aria-label="我">' + svg(IC.user) + '</button></div>';
    }
    function capsule(list, label, act, extra) {
      return '<button type="button" class="lq-pill lq-glass" ' + act + ' aria-label="' + esc(label) + '"><span class="stk">' + list.slice(0, 3).map(function (c) { return x.avatar(c.name, c.avatar, 'xs'); }).join('') + '</span><b>' + esc(label) + '</b>' + (extra || '') + '</button>';
    }
    function rowL(c) {
      var p = x.preview(c), st = stars().indexOf(c.key) >= 0;
      return '<button type="button" class="lq-row lq-glass lq-d" data-wx="open" data-k="' + esc(c.key) + '" data-lq-star="' + esc(c.key) + '">' + x.avatar(c.name, c.avatar) +
        '<span class="tx"><b><span>' + esc(c.name) + (x.label?.(c) || '') + (st ? '<i class="lq-st" aria-label="星標">★</i>' : '') + '</span><small>' + esc(x.ago(c.ts)) + '</small></b><small' + (p.ty ? ' class="ty"' : '') + '>' + esc(p.t) + '</small></span>' +
        (c.unread ? '<span class="wx-badge">' + c.unread + '</span>' : '') + '</button>';
    }
    function music() {
      var m = x.musicState();
      if (!m) return '';
      var s = m.st.song;
      if (!s) return '<button type="button" class="lq-music lq-glass lq-d" data-wx="m-open"><span class="cv">' + svg(I.music) + '</span><span class="t"><b>' + (m.configured ? '還沒有播放的歌曲' : '和 TA 一起聽歌') + '</b><small>' + (m.configured ? '點一下打開播放器' : '連上網易雲播放器') + '</small></span></button>';
      var frac = m.st.duration ? Math.min(1, m.st.at / m.st.duration) : 0, caps = m.caps, art = s.artwork || s.cover || s.picUrl || '';
      return '<div class="lq-music lq-glass lq-d"><button type="button" class="cv" data-wx="m-open" aria-label="打開播放器"' + (art ? ' style="background-image:url(&quot;' + esc(art) + '&quot;)"' : '') + '>' + (art ? '' : svg(I.music)) + '</button>' +
        '<span class="t"><b>' + esc(s.name) + '</b><small>' + esc(s.artist || '') + '</small><i class="pg"><i style="width:' + (frac * 100).toFixed(1) + '%"></i></i></span>' +
        '<span class="ct">' + (caps.indexOf('prev') >= 0 ? '<button type="button" data-wx="m-prev" aria-label="上一首">' + svg(x.PREV, true) + '</button>' : '') +
        (caps.indexOf('toggle') >= 0 ? '<button type="button" data-wx="m-toggle" aria-label="' + (m.st.playing ? '暫停' : '播放') + '">' + svg(m.st.playing ? x.PAUSE : x.PLAY, true) + '</button>' : '') +
        (caps.indexOf('next') >= 0 ? '<button type="button" data-wx="m-next" aria-label="下一首">' + svg(x.NEXT, true) + '</button>' : '') + '</span></div>';
    }
    function inbox() {
      var c = get(), list = x.inboxConvs?.() || x.convs(), unread = list.filter(function (v) { return v.unread; }), st = stars();
      var groups = list.filter(function (v) { return v.isGroup; }), friends = list.filter(function (v) { return v.remote && !v.isGroup; }), starred = list.filter(function (v) { return st.indexOf(v.key) >= 0; });
      var gr = greet(), h = '';
      h += '<div class="lq-hero lq-d"><span class="ring">' + x.avatar(x.me.name, x.me.av, 'xl') + '</span><b class="lq-title">' + esc(c.title || 'WeChat') + '</b>' +
        '<span class="lq-icons"><button type="button" data-wx="lq-jump" aria-label="聊天列表">' + svg(IC.chat) + '</button><button type="button" data-wx="lq-call" aria-label="打電話">' + svg(IC.phone) + '</button>' +
        '<button type="button" data-wx="lq-video" aria-label="視訊">' + svg(IC.video) + '</button><button type="button" data-wx="go" data-p="Letters" aria-label="信箱">' + svg(IC.mail) + '</button></span></div>';
      h += music();
      if (list.length) {
        h += '<div class="lq-caps lq-d">' + capsule(list.slice(0, 3), list[0].name, 'data-wx="open" data-k="' + esc(list[0].key) + '"') +
          (list[1] ? capsule(list.slice(1, 4), list[1].name, 'data-wx="open" data-k="' + esc(list[1].key) + '"') : '') + '</div>';
      }
      var TABS = [['chat', 'Chat', '全部', list], ['group', 'Group', '群組', groups], ['star', 'Star', '星標', starred], ['friend', 'Friend', '好友', friends], ['unread', 'Unread', '未讀', unread]];
      h += '<div class="lq-tabs lq-d" role="tablist" aria-label="篩選">' + TABS.map(function (t) {
        var n = t[0] === 'unread' ? unread.reduce(function (a, v) { return a + v.unread; }, 0) : t[3].length;
        return '<button type="button" role="tab" data-wx="lq-tab" data-f="' + t[0] + '" aria-selected="' + (ltab === t[0]) + '" aria-label="' + t[2] + '">' + t[1] + (n ? '<sup>' + n + '</sup>' : '') + '</button>';
      }).join('') + '</div>';
      var stacks = [];
      if (list.length) stacks.push(['最近', list.slice(0, 4), 'data-wx="lq-tab" data-f="chat"']);
      if (unread.length) stacks.push(['未讀', unread.slice(0, 4), 'data-wx="lq-tab" data-f="unread"']);
      if (starred.length) stacks.push(['星標', starred.slice(0, 4), 'data-wx="lq-tab" data-f="star"']);
      if (groups.length) stacks.push(['群組', groups.slice(0, 4), 'data-wx="lq-tab" data-f="group"']);
      h += '<div class="lq-stacks ns lq-d">' + stacks.map(function (g) { return '<button type="button" class="lq-stack lq-glass" ' + g[2] + ' aria-label="' + g[0] + '：' + g[1].length + ' 位"><span class="stk">' + g[1].map(function (v) { return x.avatar(v.name, v.avatar, 'xs'); }).join('') + '</span></button>'; }).join('') +
        '<button type="button" class="lq-stack lq-add lq-glass" data-wx="go" data-p="Create.html" aria-label="新增角色">' + svg(IC.plus) + '</button></div>';
      var shown = ltab === 'group' ? groups : ltab === 'star' ? starred : ltab === 'friend' ? friends : ltab === 'unread' ? unread : list;
      var empty = { group: '還沒有群組', star: '按住一段聊天就能加星標', friend: '還沒有好友', unread: '都看過了', chat: '還沒有對話。角色傳訊息來就會出現在這裡。' }[ltab];
      if (x.friends) { h+=x.friends.controls(x.getFilter()); shown=x.friends.select(shown,x.getFilter()); }
      h += '<div class="lq-list">' + (x.friends ? x.friends.rows(shown,rowL) : shown.length ? shown.map(rowL).join('') : '<div class="lq-empty lq-glass lq-d">' + empty + '</div>') + '</div>';
      h += '<div class="lq-hi lq-glass lq-d"><span class="ic">' + svg(IC.clock) + '</span><span class="t"><b>' + esc(gr.g) + '</b><small>' + esc(gr.d) + '</small></span><i class="dots" aria-hidden="true"><i></i><i></i></i></div>';
      return h;
    }

    // ---------- 設定（在「聊天主題」最上面） ----------
    function chip(act, v, lab, onv) { return '<button type="button" class="lq-chip" data-wx="' + act + '" data-p="' + v + '" aria-pressed="' + (onv === v) + '">' + lab + '</button>'; }
    function sw(act, title, sub, onv) { return '<button type="button" class="wxt-sw" data-wx="' + act + '" role="switch" aria-checked="' + !!onv + '"><span><b>' + title + '</b><small>' + sub + '</small></span><i aria-hidden="true"></i></button>'; }
    function gallery() {
      var c = get();
      var h = '<section class="lq-set" aria-label="Liquid UI"><div class="lq-set-hd"><b>Liquid UI</b><small>液態玻璃・夜色為底</small></div>' +
        sw('th-lq-on', 'Liquid UI', c.on ? '消息、通訊錄、發現、我換成液態玻璃' : '開了之後換成夜色桌布、液態分組和網頁卡底欄', c.on);
      if (c.on) {
        h += '<div class="lq-row2"><span>桌布</span><div class="lq-chips">' + WALLS.map(function (w) { return chip('th-lq-wall', w[0], w[1], c.wall); }).join('') + chip('th-lq-wall', 'photo', c.photo ? '我的照片' : '用照片…', c.wall) + '</div></div>' +
          '<div class="lq-row2"><span>玻璃</span><div class="lq-chips">' + chip('th-lq-tone', 'deep', '深邃', c.tone) + chip('th-lq-tone', 'clear', '通透', c.tone) + '</div></div>' +
          sw('th-lq-duo', 'Duo 開合景深', '上下緣漸進模糊、滑動時多層卡片透視、換分頁像折疊屏打開', c.duo) +
          (c.duo ? '<div class="lq-row2"><span>強度</span><div class="lq-chips">' + chip('th-lq-k', '1', '輕', String(c.k)) + chip('th-lq-k', '2', '中', String(c.k)) + chip('th-lq-k', '3', '強', String(c.k)) + '</div></div>' : '') +
          sw('th-lq-flow', '液態流動', '玻璃上的光慢慢流過去', c.flow) +
          sw('th-lq-chat', '聊天室也變液態', '同一張桌布、玻璃氣泡', c.chat) +
          '<div class="lq-row2"><button type="button" class="lq-play" data-wx="th-lq-play">預覽一遍開合景深</button>' + (c.photo ? '<button type="button" class="lq-play ghost" data-wx="th-lq-photo">換一張照片</button>' : '') + '</div>';
      }
      return h + '</section>';
    }
    function pickPhoto() {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.style.display = 'none';
      inp.onchange = function () {
        var f = inp.files && inp.files[0]; inp.remove(); if (!f) return;
        var url = URL.createObjectURL(f), im = new Image();
        im.onload = function () {
          var k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement('canvas');
          cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
          cv.toBlob(function (bl) {
            if (!bl) { W.toast('這張照片讀不出來'); return; }
            var TOP = window; try { if (window.top && window.top.FormData) TOP = window.top; } catch (e) { TOP = window; }
            var fd = new TOP.FormData(); fd.append('file', bl, 'wallpaper.jpg');
            W.toast('桌布上傳中…');
            host.fetch('/api/upload', { method: 'POST', body: fd }).then(function (r) { return r.json(); }).then(function (d) {
              if (!d || !d.url) throw new Error((d && d.error) || '上傳沒有成功');
              set({ wall: 'photo', photo: d.url }); x.refresh();
              W.toast('換好了：照片存在這台裝置，備份也會帶走');
            }).catch(function (e) { W.toast(e && e.message ? e.message : '上傳沒有成功'); });
          }, 'image/jpeg', 0.86);
        };
        im.onerror = function () { URL.revokeObjectURL(url); W.toast('這張照片讀不出來（HEIC 請先轉成 JPG）'); };
        im.src = url;
      };
      document.body.appendChild(inp); inp.click();
    }
    function act(a, b) {
      var c = get(), v = b ? b.getAttribute('data-p') : '';
      if (a === 'th-lq-on') { set({ on: !c.on }); x.chatTheme(!c.on && c.chat); return true; }
      if (a === 'th-lq-wall') { if (v === 'photo' && !c.photo) { pickPhoto(); return false; } set({ wall: v }); return true; }
      if (a === 'th-lq-photo') { pickPhoto(); return false; }
      if (a === 'th-lq-tone') { set({ tone: v }); return true; }
      if (a === 'th-lq-duo') { set({ duo: !c.duo }); return true; }
      if (a === 'th-lq-k') { set({ k: +v }); return true; }
      if (a === 'th-lq-flow') { set({ flow: !c.flow }); return true; }
      if (a === 'th-lq-chat') { set({ chat: !c.chat }); x.chatTheme(c.on && !c.chat); return true; }
      if (a === 'th-lq-play') { x.closeSheet(); setTimeout(function () { fold(x.panes[x.getTab()], true); }, 280); return false; }
      return false;
    }
    // 消息頁上的動作
    function inAct(a, b) {
      if (a === 'lq-tab') { ltab = b.getAttribute('data-f') || 'chat'; x.paint(true); var l = x.panes.inbox.querySelector('.lq-list'); if (l) l.scrollIntoView({ block: 'nearest', behavior: REDUCE ? 'auto' : 'smooth' }); return true; }
      if (a === 'lq-search') { var P = x.panes.inbox, onq = !P.classList.contains('lq-q'); P.classList.toggle('lq-q', onq); var qi = P.querySelector('#wx-q'); if (onq && qi) setTimeout(function () { qi.focus(); }, 30); else if (qi && qi.value) { qi.value = ''; qi.dispatchEvent(new Event('input')); } return true; }
      if (a === 'lq-jump') { var l2 = x.panes.inbox.querySelector('.lq-tabs'); if (l2) l2.scrollIntoView({ block: 'start', behavior: REDUCE ? 'auto' : 'smooth' }); return true; }
      if (a === 'lq-call' || a === 'lq-video') { var L = x.convs(); if (!L.length) { W.toast('還沒有可以打給的人'); return true; } inst.openChat(L[0].key); W.toast('在聊天室右上角就能打給 ' + L[0].name); return true; }
      return false;
    }
    // 按住一段聊天：加星標／取消（有「管理對話」wx-manage.js 時，按住改開它的選單，星標在選單裡）
    var lpT = 0, lpK = '', lpHit = false;
    x.layer.addEventListener('pointerdown', function (e) {
      if (window.WXM) return;
      var r = e.target.closest && e.target.closest('[data-lq-star]'); if (!r || !on()) return;
      lpK = r.getAttribute('data-lq-star'); lpHit = false; clearTimeout(lpT);
      lpT = setTimeout(function () { lpHit = true; var now = toggleStar(lpK); W.toast(now ? '加上星標' : '拿掉星標'); try { navigator.vibrate && navigator.vibrate(10); } catch (er) { /* 略過 */ } x.paint(true); }, 520);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { x.layer.addEventListener(t, function () { clearTimeout(lpT); }, true); });
    x.layer.addEventListener('click', function (e) { if (lpHit && e.target.closest && e.target.closest('[data-lq-star]')) { e.stopPropagation(); e.preventDefault(); lpHit = false; } }, true);

    // ---------- Duo：上下緣漸進模糊（一層一層）＋滑動時多層景深＋滑快時虛實流轉 ----------
    function edges(pane) {
      if (pane.querySelector(':scope > .lq-pb')) return;
      pane.insertAdjacentHTML('beforeend', '<div class="lq-pb top" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div class="lq-pb bot" aria-hidden="true"><i></i><i></i><i></i><i></i></div>');
    }
    var bound = new WeakSet();
    function depth(sc) {
      if (bound.has(sc)) return;
      bound.add(sc);
      var raf = 0, lastY = sc.scrollTop, lastT = performance.now(), vel = 0, vT = 0;
      function frame() {
        raf = 0;
        var pane = sc.parentElement;
        if (!pane.classList.contains('lq-duo') || !pane.classList.contains('on')) return;
        var c = get(), K = [0, 0.6, 1, 1.5][c.k], vh = sc.clientHeight, sr = sc.getBoundingClientRect(), s = sr.height / (vh || 1) || 1;
        var items = sc.querySelectorAll('.lq-d');
        for (var i = 0; i < items.length; i++) {
          var el = items[i], r = el.getBoundingClientRect(), top = (r.top - sr.top) / s, hh = r.height / s;
          var mid = top + hh / 2, edgeTop = 92, edgeBot = vh - 150;
          var e = 0, dir = 0;
          if (mid < edgeTop) { e = Math.min(1, (edgeTop - mid) / (edgeTop + hh * 0.5)); dir = -1; }
          else if (mid > edgeBot) { e = Math.min(1, (mid - edgeBot) / (vh - edgeBot + hh * 0.5)); dir = 1; }
          e *= K;
          if (e <= 0.001) { if (el.__lq) { el.style.transform = ''; el.style.opacity = ''; el.__lq = 0; } continue; }
          el.__lq = 1;
          el.style.transform = 'perspective(900px) translate3d(0,' + (dir * -e * 10).toFixed(1) + 'px,' + (-e * 90).toFixed(1) + 'px) rotateX(' + (dir * -e * 16).toFixed(2) + 'deg) scale(' + (1 - e * 0.05).toFixed(4) + ')';
          el.style.opacity = String(Math.max(0.25, 1 - e * 0.55).toFixed(3));
        }
        // 滑快時：模糊的桌布浮上來、上下緣的模糊加厚
        var v = Math.min(1, Math.abs(vel) / 2.4) * K;
        pane.style.setProperty('--lq-top', Math.min(1, sc.scrollTop / 90).toFixed(3));   // 上緣的模糊：捲下去才出現，頂端的按鈕不會糊掉
        x.floor.style.setProperty('--lq-v', v.toFixed(3));
        pane.style.setProperty('--lq-v', v.toFixed(3));
      }
      function kick() { if (!raf) raf = requestAnimationFrame(frame); }
      sc.addEventListener('scroll', function () {
        var now = performance.now(), dt = Math.max(8, now - lastT), y = sc.scrollTop;
        vel = vel * 0.6 + ((y - lastY) / dt) * 0.4; lastY = y; lastT = now;
        clearTimeout(vT); vT = setTimeout(function () { vel = 0; kick(); }, 140);
        kick();
      }, { passive: true });
      sc.__lqKick = kick;
      kick();
    }
    function after(k, el) {
      if (!on()) return;
      var pane = x.panes[k], sc = pane && pane.firstChild;
      if (!sc) return;
      edges(pane);
      if (k !== 'inbox') Array.prototype.forEach.call(sc.querySelectorAll('.wx-glass, .wx-row, .wx-cgrp > *, .wx-tile'), function (n) { n.classList.add('lq-d'); });
      depth(sc);
      if (sc.__lqKick) sc.__lqKick();
    }
    // ---------- 折疊屏打開：卡片一層一層從後面翻上來、模糊變清楚 ----------
    function fold(pane, loud) {
      if (!pane || REDUCE || !get().duo) return;
      var sc = pane.firstChild, items = Array.prototype.slice.call(sc.querySelectorAll('.lq-d')).filter(function (el) { var r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).slice(0, 14);
      var b = x.floor.querySelector('.lq-blur');
      if (b) b.animate([{ opacity: 1 }, { opacity: 0 }], { duration: loud ? 900 : 620, easing: 'cubic-bezier(.3,.7,.2,1)' });
      sc.animate([{ transform: 'perspective(1100px) rotateY(' + (loud ? -14 : -7) + 'deg) scale(.94)', opacity: 0.5 }, { transform: 'none', opacity: 1 }], { duration: loud ? 820 : 520, easing: 'cubic-bezier(.2,.85,.2,1)' });
      items.forEach(function (el, i) {
        el.animate([{ transform: 'perspective(900px) translate3d(0,26px,-140px) rotateX(18deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: loud ? 760 : 520, delay: i * (loud ? 55 : 32), easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' });
      });
    }
    return { on: on, key: key, tone: tone, off: off, head: head, inbox: inbox, gallery: gallery, act: act, inAct: inAct, after: after, fold: fold, nav: navLiquid, starOf: function (k) { return stars().indexOf(k) >= 0; }, toggleStar: toggleStar };
  }

  window.WXL = { KEY: KEY, WALLS: WALLS, get: get, set: set, wallURL: wallURL, photoURL: photoURL, REDUCE: REDUCE, attach: attach };
})();
