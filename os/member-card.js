/* 餘溫會員卡 WarmthCard
 * WarmthCard.html(o)            卡的 HTML（o：{ tier, name, no, until, via, limits, w, static }）
 * WarmthCard.mount(sceneEl)     讓卡動起來：拖曳轉、放開彈回、點一下翻面、手機傾斜跟著動；回傳 { flip(), destroy() }
 * WarmthCard.reveal(host, o)    開通後的揭曉動畫（卡翻著飛進來＋一道光），回傳 Promise（按「好」之後）
 * 卡上的編號是從帳號算出來的會員編號，不是付款卡號；這張卡只是會員憑證。
 */
(function () {
  'use strict';
  if (window.WarmthCard) return;
  var TIERS = {
    free: { zh: '初見', en: 'FREE' }, lite: { zh: '晨曦', en: 'LITE' }, plus: { zh: '微光', en: 'PLUS' }, twilight: { zh: '暮光', en: 'TWILIGHT' },
    premium: { zh: '星語', en: 'PREMIUM' }, pro: { zh: '星環', en: 'PRO' }, infinity: { zh: '無垠', en: 'INFINITY' }
  };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rng(seed) { var a = seed >>> 0 || 1; return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // 「餘溫」的火苗徽記（原創）
  var EMBLEM = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.2 2.8c2.9 3.3 5.3 6.2 5.3 10a5.5 5.5 0 0 1-11 0c0-2.4 1.1-4.3 2.6-5.6.2 2 1.2 3.3 2.6 3.9-.5-3.1.2-5.7.5-8.3z"/><path d="M12 21.2a2.4 2.4 0 0 1-2.4-2.4c0-1.5 1.2-2.6 2.4-4.1 1.2 1.5 2.4 2.6 2.4 4.1a2.4 2.4 0 0 1-2.4 2.4z" opacity=".45"/></svg>';

  // 每個等級的紋樣（SVG，原創）
  function art(tier) {
    var r = rng(tier.length * 97 + 13), s = '';
    if (tier === 'lite') {           // 晨曦：從左下升起的日弧
      for (var i = 0; i < 12; i++) s += '<circle cx="34" cy="206" r="' + (52 + i * 17) + '" fill="none" stroke="rgba(255,255,255,' + (0.42 - i * 0.025).toFixed(3) + ')" stroke-width="0.8"/>';
      s += '<defs><radialGradient id="mcsun" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFF6E4"/><stop offset=".6" stop-color="#FFD7A8" stop-opacity=".9"/><stop offset="1" stop-color="#FFD7A8" stop-opacity="0"/></radialGradient></defs><circle cx="236" cy="62" r="30" fill="url(#mcsun)"/>';
    } else if (tier === 'plus') {    // 微光：從右上灑下的光線與小星芒
      for (var j = 0; j < 16; j++) { var ang = Math.PI * (0.55 + j * 0.028); s += '<line x1="300" y1="-10" x2="' + (300 + Math.cos(ang) * 420).toFixed(1) + '" y2="' + (-10 + Math.sin(ang) * 420).toFixed(1) + '" stroke="rgba(255,255,255,' + (0.1 + r() * 0.22).toFixed(2) + ')" stroke-width="' + (0.5 + r() * 1.4).toFixed(1) + '"/>'; }
      [[58, 42, 6], [120, 128, 4], [212, 150, 5], [262, 96, 3.5], [30, 150, 3]].forEach(function (p) { s += '<path d="M' + p[0] + ' ' + (p[1] - p[2]) + 'L' + (p[0] + p[2] * .25) + ' ' + (p[1] - p[2] * .25) + 'L' + (p[0] + p[2]) + ' ' + p[1] + 'L' + (p[0] + p[2] * .25) + ' ' + (p[1] + p[2] * .25) + 'L' + p[0] + ' ' + (p[1] + p[2]) + 'L' + (p[0] - p[2] * .25) + ' ' + (p[1] + p[2] * .25) + 'L' + (p[0] - p[2]) + ' ' + p[1] + 'L' + (p[0] - p[2] * .25) + ' ' + (p[1] - p[2] * .25) + 'Z" fill="rgba(255,255,255,.85)"/>'; });
    } else if (tier === 'twilight') { // 暮光：沉到海平線的夕陽、水面的倒影、晚霞的雲線、最早亮起的長庚星（夕陽放在右邊字和字之間的空檔，不擋等級名稱）
      for (var t2 = 0; t2 < 14; t2++) s += '<circle cx="' + (120 + r() * 125).toFixed(1) + '" cy="' + (6 + r() * 60).toFixed(1) + '" r="' + (0.3 + r() * 0.7).toFixed(2) + '" fill="rgba(255,240,236,' + (0.22 + r() * 0.45).toFixed(2) + ')"/>';
      s += '<path d="M196 22L197.4 32.6L208 34L197.4 35.4L196 46L194.6 35.4L184 34L194.6 32.6Z" fill="#FFF6EE" opacity=".92"/><circle cx="196" cy="34" r="5" fill="rgba(255,246,238,.16)"/>';
      for (var c2 = 0; c2 < 4; c2++) s += '<path d="M' + (150 + c2 * 12) + ' ' + (84 + c2 * 9) + 'q38 -6 76 0t76 -2" fill="none" stroke="rgba(255,206,192,' + (0.3 - c2 * 0.05).toFixed(2) + ')" stroke-width=".7"/>';
      s += '<defs><radialGradient id="mcdusk" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFEBD6" stop-opacity=".95"/><stop offset=".45" stop-color="#FFB892" stop-opacity=".6"/><stop offset="1" stop-color="#FF9E86" stop-opacity="0"/></radialGradient>' +
        '<clipPath id="mcdsky"><rect x="0" y="0" width="300" height="141"/></clipPath></defs>';
      s += '<circle cx="236" cy="141" r="44" fill="url(#mcdusk)" clip-path="url(#mcdsky)"/><circle cx="236" cy="141" r="12" fill="rgba(255,231,210,.92)" clip-path="url(#mcdsky)"/>';
      s += '<line x1="-10" y1="141" x2="310" y2="141" stroke="rgba(255,236,222,.4)" stroke-width=".6"/>';
      [[144.2, 15, 0.34], [146.6, 9, 0.22]].forEach(function (w2) { s += '<line x1="' + (236 - w2[1]) + '" y1="' + w2[0] + '" x2="' + (236 + w2[1]) + '" y2="' + w2[0] + '" stroke="rgba(255,226,200,' + w2[2] + ')" stroke-width="1" stroke-linecap="round"/>'; });
    } else if (tier === 'premium') { // 星語：星座連線、新月、星塵
      for (var k = 0; k < 70; k++) s += '<circle cx="' + (r() * 300).toFixed(1) + '" cy="' + (r() * 189).toFixed(1) + '" r="' + (0.3 + r() * 0.8).toFixed(2) + '" fill="rgba(220,230,255,' + (0.25 + r() * 0.5).toFixed(2) + ')"/>';
      var st = [[150, 40], [178, 58], [206, 50], [226, 76], [214, 104], [246, 118], [268, 98]];
      s += '<polyline points="' + st.map(function (p) { return p.join(','); }).join(' ') + '" fill="none" stroke="rgba(200,215,255,.45)" stroke-width=".7"/>';
      st.forEach(function (p, i2) { s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (i2 % 3 === 0 ? 2.2 : 1.4) + '" fill="#EEF3FF"/>'; });
      s += '<path d="M268 30a16 16 0 1 0 12 26 12.5 12.5 0 1 1-12-26z" fill="rgba(238,243,255,.85)"/>';
    } else if (tier === 'pro') {     // 星環：傾斜的軌道與行星
      s += '<g transform="rotate(-18 214 96)">';
      for (var o = 0; o < 6; o++) s += '<ellipse cx="214" cy="96" rx="' + (128 - o * 17) + '" ry="' + (40 - o * 5.2) + '" fill="none" stroke="rgba(230,220,255,' + (0.18 + o * 0.06).toFixed(2) + ')" stroke-width="' + (o === 2 ? 1.4 : 0.7) + '"/>';
      s += '<circle cx="' + (214 + 128 * Math.cos(2.4)).toFixed(1) + '" cy="' + (96 + 40 * Math.sin(2.4)).toFixed(1) + '" r="3.2" fill="#FFF"/><circle cx="' + (214 + 77 * Math.cos(-0.6)).toFixed(1) + '" cy="' + (96 + 24 * Math.sin(-0.6)).toFixed(1) + '" r="2" fill="#E9DDFF"/></g>';
      s += '<defs><radialGradient id="mcpl" cx="35%" cy="30%" r="70%"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".45" stop-color="#C9B6FF"/><stop offset="1" stop-color="#4A2F9E"/></radialGradient></defs><circle cx="214" cy="96" r="19" fill="url(#mcpl)"/>';
    } else if (tier === 'infinity') { // 無垠：金色的扭索紋（像鈔票上的細線花紋）
      for (var q = 0; q < 26; q++) {
        var d = 'M-10 ' + (95).toFixed(1), amp = 26 + 30 * Math.sin(q * 0.24), ph = q * 0.23;
        for (var x = -10; x <= 310; x += 6) d += 'L' + x + ' ' + (95 + amp * Math.sin(x / 34 + ph) * Math.cos(x / 97 - ph * 0.5)).toFixed(1);
        s += '<path d="' + d + '" fill="none" stroke="rgba(233,215,174,' + (0.12 + (q % 5 === 0 ? 0.18 : 0.06)).toFixed(2) + ')" stroke-width="0.6"/>';
      }
      s += '<path d="M202 40c-7 0-11-4-11-8s4-8 11-8c8 0 14 16 22 16 7 0 11-4 11-8s-4-8-11-8c-8 0-14 16-22 16z" fill="none" stroke="rgba(233,215,174,.6)" stroke-width="1"/>';
    } else {                         // 初見：一條很淡的波
      s += '<path d="M-10 140C60 110 110 170 180 135S280 100 310 120" fill="none" stroke="rgba(60,80,120,.12)" stroke-width="18"/>';
    }
    return '<svg class="mc-art" viewBox="0 0 300 189" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + s + '</svg>';
  }
  function fmtNo(no) { no = String(no || '00000000'); return no.slice(0, 4) + ' ' + no.slice(4, 8); }
  function fmtDate(t) { if (!t) return '—'; var d = new Date(t); return ('0' + d.getDate()).slice(-2) + '·' + ('0' + (d.getMonth() + 1)).slice(-2) + '·' + String(d.getFullYear()).slice(2); }
  function html(o) {
    var tier = TIERS[o.tier] ? o.tier : 'free', T = TIERS[tier], L = o.limits || {}, w = o.w || 300;
    var until = tier === 'free' ? '—' : o.via === 'pass' ? '24H · ' + fmtDate(o.until) : fmtDate(o.until);
    var edges = ''; for (var i = 1; i <= 4; i++) edges += '<div class="mc-edge" style="transform:translateZ(-' + (i * 0.6).toFixed(1) + 'px)"></div>';
    var perks = [['基礎聊天', (L.chat || 30) + '/天'], ['進階聊天', L.adv || '—'], ['多角色', L.multi || '—'], ['記憶整理', L.memory || '—'], ['AI 生圖', L.image || '—'], ['去除廣告', L.noAds ? '✓' : '—']];
    return '<div class="mc-scene' + (o.float ? ' float' : '') + '" style="--w:' + w + 'px">' +
      '<div class="mc' + (o.static ? ' static' : '') + '" data-tier="' + tier + '" tabindex="' + (o.static ? '-1' : '0') + '" role="img" aria-label="' + esc(T.zh + ' ' + T.en + ' 會員卡' + (o.name ? '，' + o.name : '')) + '">' +
        '<div class="mc-slab">' + edges +
          '<div class="mc-face mc-front"><div class="mc-mat"></div>' + art(tier) + '<div class="mc-grain"></div><div class="mc-foil"></div>' +
            '<div class="mc-content mc-emboss"><div class="mc-top"><div class="mc-brand">WARMTH<small>MEMBER CARD</small></div><span class="mc-emblem">' + EMBLEM + '</span></div>' +
            '<div class="mc-tier"><b>' + T.zh + '</b><small>' + T.en + (tier === 'free' ? '' : ' MEMBER') + '</small></div>' +
            '<div class="mc-bottom"><div><small>MEMBER</small><b>' + esc(o.name || '餘溫的你') + '</b></div><div><small>No.</small><b>' + fmtNo(o.no) + '</b></div><div><small>' + (o.via === 'pass' ? 'PASS UNTIL' : 'VALID THRU') + '</small><b>' + until + '</b></div></div></div>' +
            '<div class="mc-glare"></div><div class="mc-sweep"></div></div>' +
          '<div class="mc-face mc-back"><div class="mc-mat"></div>' + art(tier) + '<div class="mc-grain"></div><div class="mc-band"></div><div class="mc-foil" style="opacity:calc(var(--foil) * .5)"></div>' +
            '<div class="mc-content mc-emboss"><div class="mc-perks">' + perks.map(function (p) { return '<span>' + p[0] + '<em>' + p[1] + '</em></span>'; }).join('') + '</div>' +
            '<div class="mc-sign"><i>' + esc(o.name || '') + '</i><span class="mc-emblem">' + EMBLEM + '</span></div>' +
            '<div class="mc-fine">《餘溫》會員憑證 · 不能用來付款 · 會員每天的額度以 App 內顯示為準</div></div>' +
            '<div class="mc-glare"></div></div>' +
        '</div></div><div class="mc-shadow"></div></div>';
  }

  // ---------- 互動 ----------
  function mount(scene) {
    var card = scene.querySelector('.mc'), slab = scene.querySelector('.mc-slab'), shadow = scene.querySelector('.mc-shadow');
    if (!card || card.classList.contains('static')) { idleTilt(scene); return { flip: function () {}, destroy: function () {} }; }
    var rx = 0, ry = 0, vx = 0, vy = 0, base = 0, drag = null, raf = 0, gx = 0, gy = 0, alive = true, last = 0;
    function apply() {
      slab.style.setProperty('--rx', rx.toFixed(2) + 'deg'); slab.style.setProperty('--ry', ry.toFixed(2) + 'deg');
      var face = (((ry % 360) + 360) % 360), front = face < 90 || face > 270, ny = Math.sin(ry * Math.PI / 180), nx = Math.sin(rx * Math.PI / 180);
      card.style.setProperty('--mx', (0.5 + (front ? 1 : -1) * ny * 0.9).toFixed(3));
      card.style.setProperty('--my', (0.35 - nx * 1.1).toFixed(3));
      if (shadow) { shadow.style.setProperty('--sx', (ny * 18).toFixed(1)); shadow.style.setProperty('--ss', (1 - Math.abs(ny) * 0.25).toFixed(3)); }
    }
    function loop(now) {
      if (!alive) return;
      var dt = Math.min(48, now - (last || now)); last = now;
      if (!drag) {
        // 彈回最近的一面（正面 base、背面 base+180），加上手機傾斜的偏移
        // 彈簧（有一點點回彈）：剛度 120、阻尼 14
        var tx = gx, ty = base + gy, h = dt / 1000;
        vx += ((tx - rx) * 120 - vx * 14) * h; vy += ((ty - ry) * 120 - vy * 14) * h;
        rx += vx * h; ry += vy * h;
      }
      apply();
      raf = requestAnimationFrame(loop);
    }
    function down(e) {
      if (e.button > 0) return;
      drag = { x: e.clientX, y: e.clientY, rx: rx, ry: ry, moved: 0, t: performance.now() };
      try { card.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
      askMotion();
    }
    function move(e) {
      if (!drag) { hover(e); return; }
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy));
      ry = drag.ry + dx * 0.55; rx = Math.max(-38, Math.min(38, drag.rx - dy * 0.35));
      apply();
    }
    function up() {
      if (!drag) return;
      var d = drag; drag = null;
      if (d.moved < 6) { flip(); return; }
      base = Math.round((ry - gy) / 180) * 180;                                // 轉過一半就停在另一面
      vx = 0; vy = 0;
    }
    function hover(e) {
      if (e.pointerType !== 'mouse') return;
      var r = card.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      gy = px * 16; gx = -py * 14;
    }
    function leave() { if (!drag) { gx = 0; gy = 0; } }
    function flip() { base += 180; }
    function key(e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } if (e.key === 'ArrowLeft') base -= 180; if (e.key === 'ArrowRight') base += 180; }
    var asked = false;
    function askMotion() {
      if (asked) return; asked = true;
      var DO = window.DeviceOrientationEvent;
      if (DO && typeof DO.requestPermission === 'function') DO.requestPermission().then(function (s) { if (s === 'granted') window.addEventListener('deviceorientation', orient); }, function () {});
    }
    function orient(e) { if (drag || e.beta == null) return; gx = Math.max(-14, Math.min(14, (e.beta - 45) * 0.35)); gy = Math.max(-16, Math.min(16, (e.gamma || 0) * 0.4)); }
    var DO0 = window.DeviceOrientationEvent;
    if (DO0 && typeof DO0.requestPermission !== 'function') window.addEventListener('deviceorientation', orient);
    card.addEventListener('pointerdown', down); card.addEventListener('pointermove', move);
    card.addEventListener('pointerup', up); card.addEventListener('pointercancel', up); card.addEventListener('pointerleave', leave);
    card.addEventListener('keydown', key);
    raf = requestAnimationFrame(loop);
    return {
      flip: flip,
      destroy: function () { alive = false; cancelAnimationFrame(raf); window.removeEventListener('deviceorientation', orient); }
    };
  }
  // 方案卡上的小卡：不能拖，但會微微擺動、滑鼠移過去會跟著斜
  function idleTilt(scene) {
    var slab = scene.querySelector('.mc-slab'), card = scene.querySelector('.mc');
    if (!slab) return;
    slab.style.setProperty('--rx', '8deg'); slab.style.setProperty('--ry', '-14deg');
    card.style.setProperty('--mx', '.25'); card.style.setProperty('--my', '.2');
    card.addEventListener('pointermove', function (e) {
      var r = card.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      slab.style.setProperty('--rx', (8 - py * 14).toFixed(1) + 'deg'); slab.style.setProperty('--ry', (-14 + px * 24).toFixed(1) + 'deg');
      card.style.setProperty('--mx', (0.5 + px).toFixed(2)); card.style.setProperty('--my', (0.35 + py).toFixed(2));
    });
    card.addEventListener('pointerleave', function () { slab.style.setProperty('--rx', '8deg'); slab.style.setProperty('--ry', '-14deg'); card.style.setProperty('--mx', '.25'); card.style.setProperty('--my', '.2'); });
  }
  // ---------- 揭曉 ----------
  function reveal(host, o) {
    return new Promise(function (res) {
      var T = TIERS[o.tier] || TIERS.free, wrap = document.createElement('div');
      wrap.className = 'mc-reveal';
      wrap.innerHTML = html(Object.assign({}, o, { w: o.w || 300 })) +
        '<div class="cap"><small>WELCOME</small><b>' + (o.via === 'pass' ? T.zh + ' 日卡開通了' : '歡迎成為' + T.zh + '會員') + '</b><p>' + esc(o.note || '點卡片可以翻面看權益') + '</p><button type="button">好</button></div>';
      host.appendChild(wrap);
      var card = wrap.querySelector('.mc'); card.classList.add('reveal');
      var ctl = mount(wrap.querySelector('.mc-scene'));
      setTimeout(function () {
        var r = wrap.querySelector('.mc-scene').getBoundingClientRect(), hr = host.getBoundingClientRect(), k = hr.width / (host.offsetWidth || hr.width);
        for (var i = 0; i < 14; i++) {
          var sp = document.createElement('i'); sp.className = 'mc-spark';
          var a = i / 14 * Math.PI * 2, dist = 120 + Math.random() * 70;
          sp.style.left = ((r.left - hr.left) / k + r.width / k / 2) + 'px'; sp.style.top = ((r.top - hr.top) / k + r.height / k / 2) + 'px';
          sp.style.setProperty('--x', (Math.cos(a) * dist) + 'px'); sp.style.setProperty('--y', (Math.sin(a) * dist * 0.7) + 'px');
          sp.style.animationDelay = (Math.random() * 0.25) + 's';
          wrap.appendChild(sp);
        }
      }, 1250);
      wrap.querySelector('.cap button').addEventListener('click', function () {
        ctl.destroy(); wrap.style.transition = 'opacity .3s'; wrap.style.opacity = '0';
        setTimeout(function () { wrap.remove(); res(); }, 320);
      });
    });
  }
  window.WarmthCard = { html: html, mount: mount, reveal: reveal, TIERS: TIERS };
})();
