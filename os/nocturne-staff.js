/* 餘溫 WARMTH · 五線譜（os/nocturne-staff.js；window.WarmthStaff，依賴 os/nocturne.js）
   把譜畫成高低音譜表的 SVG：譜號、調號、拍號、音符、連桿、附點、臨時記號、休止符、小節線、強弱、歌詞。
   所有記號都是這裡自己畫的線條，不用樂譜字型，也不連外。顏色跟著 currentColor 與 --ns-on（正在彈的音）。
   render(score, 寬) → { html, systems:[{ from, to }] }；每個音有 data-b（小節）data-t（拍），light() 用它標出正在彈的。 */
(function () {
  'use strict';
  if (window.WarmthStaff) return;
  var SP = 8, TOP = 40, BASS = 96, H = 200, NC = function () { return window.WarmthNocturne; };
  var f1 = function (n) { return Math.round(n * 10) / 10; };
  // 每個譜表：最下面那條線的白鍵編號與 y
  var STAFF = { r: { base: 30, y: 32, mid: 34, sharps: [38, 35, 39, 36, 33, 37, 34], flats: [34, 37, 33, 36, 32, 35, 31] }, l: { base: 18, y: BASS + 32, mid: 22, sharps: [24, 21, 25, 22, 19, 23, 20], flats: [20, 23, 19, 22, 18, 21, 17] } };
  var yOf = function (h, step) { return TOP + STAFF[h].y - (step - STAFF[h].base) * SP / 2; };
  var P = function (d, w, x) { return '<path d="' + d + '" fill="none" stroke="currentColor" stroke-width="' + (w || 1.2) + '" stroke-linecap="round" stroke-linejoin="round"' + (x || '') + '/>'; };
  var g = function (x, y, inner) { return '<g transform="translate(' + f1(x) + ' ' + f1(y) + ')">' + inner + '</g>'; };
  // 高音譜號：原點在 G 線；低音譜號：原點在 F 線
  function treble(x, y) { return g(x, y, P('M1.6 4.6C-2.6 4.2-3.6-2.6.8-4.6 5.8-6.6 9.6-1.6 8.2 3.4 6.8 8.4-.2 9.8-4.4 6.2-9.4 1.8-7.6-6-2.6-12 1.8-17 6-21.4 5.6-27.6 5.4-31.4 3-33.6 1.2-31.2-1.6-27.6-1.2-21.8-.4-16.6L3.2 13.4C4 18.6-.6 21.2-3.4 19.2', 1.9) + '<circle cx="-2.6" cy="17.4" r="2.3" fill="currentColor"/>' + P('M-7.2-1.2C-7-5.4-4.4-9.4-1-13.4 2.6-17.6 5.8-21.8 5.7-27.4', 2.7)); }
  function bass(x, y) { return g(x, y, '<circle cx="-4.6" cy=".8" r="2.6" fill="currentColor"/>' + P('M-7-.4C-6.6-5-3-8.2 1-8 5.6-7.7 8-4 7.6.8 7 8-1 14.4-8 17.6', 2.1) + P('M5-6.2C7.4-3.8 7.9-1 7.4 2.2', 3) + '<circle cx="12.4" cy="-4" r="1.35" fill="currentColor"/><circle cx="12.4" cy="4" r="1.35" fill="currentColor"/>'); }
  function acc(a, x, y) {
    if (a > 0) return g(x, y, P('M-1.5-6.6V7.4M1.7-7.4V6.6', 1) + P('M-3.4-1.6L3.6-3.8M-3.4 3.8L3.6 1.6', 2.1));
    if (a < 0) return g(x, y, P('M-2-10V4.4C1.6 2.4 3.4.4 2.8-1.6 2.2-3.4-.6-2.8-2-.6', 1.3));
    return g(x, y, P('M-2-7.6V3.6L2.2 2.2M2.2 7.6V-3.6L-2-2.2', 1.3));
  }
  function rest(d, x, h) {
    var y = TOP + (h === 'r' ? 0 : BASS), b = d === 0.75 ? 0.5 : d === 1.5 ? 1 : d === 3 ? 2 : d, dot = d !== b ? '<circle cx="8.5" cy="12" r="1.3" fill="currentColor"/>' : '';
    if (b === 4) return g(x, y, '<rect x="-5" y="8" width="10" height="4" fill="currentColor"/>');
    if (b === 2) return g(x, y, '<rect x="-5" y="12" width="10" height="4" fill="currentColor"/>' + dot);
    if (b === 1) return g(x, y, P('M-2 5.5L3 12 0 16.4 3.4 21.6', 2.5) + P('M3.4 21.6C-.6 19.8-4.2 21.6-.4 26.2', 1.6) + dot);
    return g(x, y, '<circle cx="-2.4" cy="11.6" r="1.9" fill="currentColor"/>' + P('M-2.4 12.6C1 13.6 3 12.2 4.2 10L.6 ' + (b === 0.25 ? 30 : 24), 1.3) + (b === 0.25 ? '<circle cx="-4" cy="18.4" r="1.9" fill="currentColor"/>' + P('M-4 19.4C-.8 20.4 1.2 19 2.4 16.8', 1.3) : '') + dot);
  }
  function slots(b) {   // 這一小節有哪些起點（兩隻手合起來），每個起點要多寬
    var m = {}; ['r', 'l'].forEach(function (h) { var t = 0; b[h].forEach(function (n) { m[t] = Math.max(m[t] || 0, n.p.some(function (p) { return /[#b]/.test(p); }) ? 1 : 0); t = Math.round((t + n.d) * 100) / 100; }); });
    return Object.keys(m).map(Number).sort(function (a, c) { return a - c; }).map(function (t) { return { t: t, acc: m[t] }; });
  }
  function need(b, beats) { var s = slots(b), w = 14; s.forEach(function (x, i) { var d = (i + 1 < s.length ? s[i + 1].t : beats) - x.t; w += Math.max(14, 21 * Math.pow(d, 0.5)) + (x.acc ? 5 : 0); }); return Math.max(w, Array.from(b.w || '').length * 13 + 16, 64); }

  function drawBar(s, b, bi, x0, w, out, hands) {
    var N = NC(), sl = slots(b), base = need(b, s.beats) - 14, k = (w - 14) / base, X = {}, x = x0 + 12, deep = 0, deepX = 0;
    sl.forEach(function (q, i) { var d = (i + 1 < sl.length ? sl[i + 1].t : s.beats) - q.t; if (q.acc) x += 5 * Math.min(k, 1.4); X[q.t] = x; x += Math.max(14, 21 * Math.pow(d, 0.5)) * ((w - 14) / base); });
    hands.forEach(function (h) {
      var alt = {}, t = 0, items = b[h].map(function (n) { var it = { t: t, d: n.d, ps: n.p.map(N.pitch) }; t = Math.round((t + n.d) * 100) / 100; return it; }), S = STAFF[h];
      if (items.length && items.every(function (i) { return !i.ps.length; })) { out.push('<g class="nt" data-b="' + bi + '" data-t="-1">' + rest(4, x0 + w / 2, h) + '</g>'); return; }
      // 同一拍裡連續的短音用連桿接起來
      var groups = [], cur = null;
      items.forEach(function (it) { if (it.ps.length && it.d < 1) { if (cur && Math.floor(it.t + 1e-6) === cur.beat) cur.a.push(it); else groups.push(cur = { beat: Math.floor(it.t + 1e-6), a: [it] }); } else cur = null; });
      groups.forEach(function (G) { if (G.a.length < 2) return; var lo = 99, hi = 0; G.a.forEach(function (i) { i.g = G; lo = Math.min(lo, i.ps[0].step); hi = Math.max(hi, i.ps[i.ps.length - 1].step); }); G.up = (S.mid - lo) >= (hi - S.mid); });
      items.forEach(function (it) {
        var x = X[it.t], o = [];
        if (!it.ps.length) { out.push('<g class="nt" data-b="' + bi + '" data-t="' + it.t + '" data-h="' + h + '">' + rest(it.d, x, h) + '</g>'); return; }
        var lo = it.ps[0].step, hi = it.ps[it.ps.length - 1].step, up = it.g ? it.g.up : (S.mid - lo) >= (hi - S.mid), hollow = it.d >= 2, dot = it.d === 0.75 || it.d === 1.5 || it.d === 3, prev = -99, side = 0, nacc = 0;
        var heads = up ? it.ps : it.ps.slice().reverse();
        heads.forEach(function (p) {
          var y = yOf(h, p.step), sh = 0; if (Math.abs(p.step - prev) === 1 && !side) { sh = up ? 9 : -9; side = 1; } else side = 0; prev = p.step;
          var bot = STAFF[h].base, topS = bot + 8, L; for (L = bot - 2; L >= p.step; L -= 2) o.push('<line class="lg" x1="' + f1(x - 8 + sh) + '" x2="' + f1(x + 8 + sh) + '" y1="' + yOf(h, L) + '" y2="' + yOf(h, L) + '"/>'); for (L = topS + 2; L <= p.step; L += 2) o.push('<line class="lg" x1="' + f1(x - 8 + sh) + '" x2="' + f1(x + 8 + sh) + '" y1="' + yOf(h, L) + '" y2="' + yOf(h, L) + '"/>');
          o.push(it.d === 4 ? '<ellipse cx="' + f1(x + sh) + '" cy="' + y + '" rx="5.6" ry="3.7" fill="none" stroke="currentColor" stroke-width="2"/>' : '<ellipse cx="' + f1(x + sh) + '" cy="' + y + '" rx="4.9" ry="3.5" transform="rotate(-20 ' + f1(x + sh) + ' ' + y + ')" ' + (hollow ? 'fill="none" stroke="currentColor" stroke-width="1.7"' : 'fill="currentColor"') + '/>');
          var kk = p.step % 7, inKey = alt[p.step] != null ? alt[p.step] : keyAlt(s.fifths, kk); if (p.alt !== inKey) { o.push(acc(p.alt, x - 11.5 - nacc * 6 + Math.min(0, sh), y)); alt[p.step] = p.alt; nacc = (nacc + 1) % 2; }
          if (dot) o.push('<circle cx="' + f1(x + 9 + Math.max(0, sh)) + '" cy="' + ((p.step - bot) % 2 === 0 ? y - 4 : y) + '" r="1.4" fill="currentColor"/>');
        });
        if (it.d < 4) {
          var sx = up ? x + 4.4 : x - 4.4, y1 = yOf(h, up ? lo : hi), y2 = yOf(h, up ? hi : lo) + (up ? -27 : 27); it.sx = sx; it.y1 = y1; it.y2 = y2;
          if (!it.g) { o.push('<line x1="' + f1(sx) + '" x2="' + f1(sx) + '" y1="' + y1 + '" y2="' + y2 + '" class="st"/>'); for (var fl = 0; fl < (it.d < 1 ? (it.d === 0.25 ? 2 : 1) : 0); fl++) o.push(P('M' + f1(sx) + ' ' + (y2 + (up ? 6 : -6) * fl) + (up ? 'c1 6 8 7 5.4 16' : 'c1-6 8-7 5.4-16'), 1.7)); }
        }
        it.o = o; it.idx = out.length; out.push('');
      });
      groups.forEach(function (G) {
        if (G.a.length < 2) return; var a = G.a[0], z = G.a[G.a.length - 1], dir = G.up ? -1 : 1, dy = Math.max(-7, Math.min(7, z.y2 - a.y2)), line = function (x) { return a.y2 + dy * (x - a.sx) / Math.max(1, z.sx - a.sx); }, push = 0;
        G.a.forEach(function (i) { var over = (line(i.sx) - i.y2) * -dir; if (over > push) push = over; });   // 連桿太靠近音頭就往外推
        G.a.forEach(function (i, n) {
          var y = line(i.sx) + dir * push; if (h === 'r' && i.t < 1) { deep = Math.max(deep, y); deepX = i.sx; }   // 第一拍的連桿很低：強弱記號放到它右邊，不壓在一起
           i.o.push('<line x1="' + f1(i.sx) + '" x2="' + f1(i.sx) + '" y1="' + i.y1 + '" y2="' + f1(y) + '" class="st"/>');
          var nx = G.a[n + 1], bar = function (xa, xb, off) { var ya = line(xa) + dir * push - dir * off, yb = line(xb) + dir * push - dir * off; return '<path d="M' + f1(xa) + ' ' + f1(ya) + 'L' + f1(xb) + ' ' + f1(yb) + 'l0 ' + -3.6 * dir + 'L' + f1(xa) + ' ' + f1(ya - 3.6 * dir) + 'z" fill="currentColor"/>'; };
          if (nx) { i.o.push(bar(i.sx, nx.sx, 0)); if (i.d === 0.25 && nx.d === 0.25) i.o.push(bar(i.sx, nx.sx, 5.6)); }
          if (i.d === 0.25 && !(nx && nx.d === 0.25) && !(n && G.a[n - 1].d === 0.25)) i.o.push(bar(nx ? i.sx : i.sx - 6, nx ? i.sx + 6 : i.sx, 5.6));
        });
      });
      items.forEach(function (it) { if (it.o) out[it.idx] = '<g class="nt" data-b="' + bi + '" data-t="' + it.t + '" data-h="' + h + '" data-e="' + Math.round((it.t + it.d) * 100) / 100 + '">' + it.o.join('') + '</g>'; });
    });
    if (b.v) out.push('<text class="dy" x="' + f1(deep > TOP + 43 ? deepX + 11 : X[sl[0].t]) + '" y="' + (TOP + 55) + '" text-anchor="middle">' + b.v + '</text>');
  }
  function keyAlt(f, letter) { var sh = [3, 0, 4, 1, 5, 2, 6]; return f > 0 ? (sh.slice(0, f).indexOf(letter) >= 0 ? 1 : 0) : f < 0 ? (sh.slice().reverse().slice(0, -f).indexOf(letter) >= 0 ? -1 : 0) : 0; }

  function render(s, width, opt) {
    // opt.melody：只畫右手那一行（主畫面的小組件用）
    opt = opt || {}; var hands = opt.melody ? ['r'] : ['r', 'l'], offs = opt.melody ? [0] : [0, BASS], low = TOP + (opt.melody ? 0 : BASS) + 32, W = Math.max(280, Math.round(width)), nk = Math.abs(s.fifths), sys = [], i = 0, from = opt.from || 0, to = opt.to == null ? s.bars.length : opt.to, html = '';
    for (i = from; i < to;) {
      var first = sys.length === 0, x0 = 30 + nk * 7.2 + (first ? 20 : 6), room = W - x0 - 2, used = 0, a = i;
      while (i < to && i - a < (opt.per || (W > 900 ? 5 : 4))) { var n = need(s.bars[i], s.beats); if (i > a && used + n > room) break; used += n; i++; }
      sys.push({ from: a, to: i, x0: x0, used: used, room: room });
    }
    sys.forEach(function (S, si) {
      var out = [], y, x = S.x0, k = S.to === to && si && S.used < S.room * 0.6 ? 1.15 : S.room / S.used, xs = [], end;
      for (var b = S.from; b < S.to; b++) { var w = need(s.bars[b], s.beats) * k; xs.push([x, w]); drawBar(s, s.bars[b], b, x, w, out, hands); x += w; } end = x;
      var ln = ''; offs.forEach(function (o) { for (y = 0; y < 5; y++) ln += '<line class="sl" x1="4" x2="' + f1(end) + '" y1="' + (TOP + o + y * SP) + '" y2="' + (TOP + o + y * SP) + '"/>'; });
      var bl = '<line class="bl" x1="4" x2="4" y1="' + TOP + '" y2="' + low + '"/>' + (opt.melody ? '' : P('M1 ' + TOP + 'C-5 ' + (TOP + 30) + ' 3 ' + (TOP + 52) + '-4 ' + (TOP + 64) + 'C3 ' + (TOP + 76) + '-5 ' + (TOP + 98) + ' 1 ' + (TOP + 128), 2.2));
      xs.forEach(function (q, n) { var bx = f1(q[0] + q[1]), last = S.from + n === s.bars.length - 1; bl += '<line class="bl" x1="' + (last ? bx - 5 : bx) + '" x2="' + (last ? bx - 5 : bx) + '" y1="' + TOP + '" y2="' + low + '"/>' + (last ? '<rect x="' + (bx - 2.6) + '" y="' + TOP + '" width="2.8" height="' + (low - TOP) + '" fill="currentColor"/>' : ''); });
      var ks = ''; for (var q = 0; q < nk; q++) hands.forEach(function (h) { var st = (s.fifths > 0 ? STAFF[h].sharps : STAFF[h].flats)[q]; ks += acc(s.fifths > 0 ? 1 : -1, 33 + q * 7.2, yOf(h, st)); });
      if (!si) ks += offs.map(function (o) { return '<text class="ts" x="' + (40 + nk * 7.2) + '" y="' + (TOP + o + 15.4) + '">' + s.beats + '</text><text class="ts" x="' + (40 + nk * 7.2) + '" y="' + (TOP + o + 31.4) + '">4</text>'; }).join('');
      var ly = xs.map(function (q, n) { var b = s.bars[S.from + n]; return (b.w ? '<text class="ly" data-b="' + (S.from + n) + '" x="' + f1(q[0] + 8) + '" y="' + (TOP + 71) + '">' + esc(b.w) + '</text>' : ''); }).join('');
      var hit = xs.map(function (q, n) { return '<rect class="hb" data-b="' + (S.from + n) + '" x="' + f1(q[0]) + '" y="' + (TOP - 26) + '" width="' + f1(q[1]) + '" height="' + (BASS + 80) + '" rx="10"/>'; }).join('');
      html += '<svg class="ns" data-s="' + si + '" viewBox="-6 0 ' + (W + 8) + ' ' + H + '" width="100%" role="img" aria-label="第 ' + (S.from + 1) + ' 到 ' + S.to + ' 小節"><g>' + hit + ln + bl + treble(17, TOP + 24) + (opt.melody ? '' : bass(15, TOP + BASS + 8)) + ks + out.join('') + ly + '<text class="no" x="4" y="' + (TOP - 8) + '">' + (S.from + 1) + '</text></g></svg>';
    });
    return { html: html, systems: sys };
  }
  function esc(v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  /** 標出正在彈的：bar、beat；回傳目前那一行的 svg（沒換就 null） */
  function light(root, bar, beat) {
    var on = root.querySelectorAll('.nt.on,.ly.on,.hb.on'), i, L; for (i = 0; i < on.length; i++) on[i].classList.remove('on'); if (bar < 0) return null;
    L = root.querySelectorAll('[data-b="' + bar + '"]'); for (i = 0; i < L.length; i++) { var n = L[i]; if (!n.classList.contains('nt')) { n.classList.add('on'); continue; } var t = +n.getAttribute('data-t'), e = +n.getAttribute('data-e'); if (e && t <= beat + 0.02 && beat < e) n.classList.add('on'); }
    return L[0] ? L[0].closest('svg') : null;
  }
  var CSS = '.ns{display:block;overflow:visible;color:var(--wk-ink,#222)}.ns .sl{stroke:currentColor;stroke-width:.8;opacity:.42}.ns .bl{stroke:currentColor;stroke-width:1.1;opacity:.62}.ns .lg{stroke:currentColor;stroke-width:1}.ns .st{stroke:currentColor;stroke-width:1.2}.ns .ts{font:700 19px/1 Georgia,"Times New Roman",serif;text-anchor:middle;fill:currentColor}.ns .dy{font:italic 700 13px Georgia,serif;fill:currentColor;opacity:.75}.ns .ly{font:500 13px var(--wk-sans,system-ui);fill:var(--wk-ink-2,#555)}.ns .no{font:500 9.5px var(--wk-sans,system-ui);fill:var(--wk-ink-3,#888)}.ns .hb{fill:transparent}.ns .hb.on{fill:var(--wk-acc-soft,rgba(90,120,170,.12))}.ns .nt.on{color:var(--ns-on,var(--wk-acc,#4b73a5))}.ns .ly.on{fill:var(--ns-on,var(--wk-acc,#4b73a5));font-weight:700}';
  window.WarmthStaff = { render: render, light: light, CSS: CSS, H: H };
})();
