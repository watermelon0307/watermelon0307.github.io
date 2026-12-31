/* 餘溫・記憶館 — 首頁最上面的海岸線，和「最近想起的」
 *
 * 海岸線沒有名字：每一段還在的記憶是沙灘上的一粒星砂。越右邊越新，越大越重要，顏色是分類，金色是你收藏的。
 * 點一下（或按左右鍵）停在一粒上，下面看得到是哪一段，再點「打開」。
 * 沙和星砂只在資料變動時畫一次，之後每格只補海水和少數幾粒的閃光；離開畫面、蓋住或開了「減少動態」就停。
 *
 * 「最近想起的」讀聊天時留下的紀錄（/api/characters/:id/recalls）：點一個時間，看那一句想起了哪幾條、為什麼，
 * 可以標「過時了」「跟這句無關」（和聊天裡的是同一份標記）。
 */
(function () {
  'use strict';
  var MM = window.MM; if (!MM || !MM.VIEWS) return;
  var S = MM.S, esc = MM.esc, H = 150, TOP = 0.42;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const still=()=>reduced.matches || window.WarmthFluid?.policy?.motion===false;
  let visible=!document.hidden;
  var sh = null, picked = { cid: null, id: null };

  // ---------- 海岸線 ----------
  function rnd(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
  function hash(t) { var h = 2166136261; for (var i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); h = Math.imul(h ^ h >>> 15, 2246822507); return (h ^ h >>> 13) >>> 1 || 1; }
  function light() { var c = document.documentElement.classList; return c.contains('wk') && !c.contains('wk-night'); }
  function line(x, w, t) { var u = x / w; return H * TOP + 10 * Math.sin(u * 2.9 + 0.7) + 4 * Math.sin(u * 7.3 + 2) + 3.2 * Math.sin(t * 0.55 + u * 2.2); }
  // 白天的沙很亮，同一個分類換成比較深的顏色
  var DAY = { core: '#B58A3A', interest: '#3E6DB4', create: '#A3589F', daily: '#3A9182', talk: '#5B8FBF', pref: '#C25D78' };

  function html() {
    var n = S.active.length;
    return '<section class="mm-shore" id="mshore"><div class="sea" id="mshore-c"' + (n ? ' role="slider" tabindex="0" aria-label="海岸線上的記憶，左右鍵移動，Enter 打開" aria-valuemin="1" aria-valuemax="' + n + '"' : '') + '><canvas aria-hidden="true"></canvas></div><div class="cap" id="mshore-t"></div></section>';
  }
  function caption() {
    var el = document.getElementById('mshore-t'), box = document.getElementById('mshore-c'); if (!el) return;
    var g = sh && sh.sel;
    if (!g) {
      el.innerHTML = '<p>' + (S.active.length ? '一粒星砂是一段記憶，點一粒看看' : '沙灘上還沒有星砂，記住第一件事就會有') + '</p>';
      if (S.active.length) { box.setAttribute('aria-valuenow', S.active.length); box.setAttribute('aria-valuetext', '還沒選'); }
      return;
    }
    var m = g.m, t = m.title || m.content;
    el.innerHTML = '<p><small>' + new Date(m.createdAt).getFullYear() + '.' + MM.fmtD(m.createdAt) + (m.pinned ? ' · 收藏' : '') + '</small><b>' + esc(t) + '</b></p><button class="mm-btn pri" data-m="mem" data-id="' + esc(m.id) + '">打開</button>';
    box.setAttribute('aria-valuenow', g.index + 1);
    box.setAttribute('aria-valuetext', (t.length > 60 ? t.slice(0, 60) + '…' : t) + '，' + MM.fmtFull(m.createdAt));
  }
  function lay(w) {
    var list = S.active.slice().sort(function (a, b) { return a.createdAt - b.createdAt; }), n = list.length, pad = 16;
    var t0 = n ? list[0].createdAt : 0, span = n > 1 ? list[n - 1].createdAt - t0 : 0, k = n > 900 ? 0.6 : n > 300 ? 0.78 : 1;
    return list.map(function (m, i) {
      var r = rnd(hash(String(m.id))), rank = n > 1 ? i / (n - 1) : 0.5, time = span ? (m.createdAt - t0) / span : rank;
      // 時間為主，擠在同一天的用先後順序攤開
      var x = pad + (w - pad * 2) * Math.min(1, Math.max(0, time * 0.35 + rank * 0.65 + (r() - 0.5) * 0.03));
      var y0 = line(x, w, 0) + 17, y = y0 + (H - 12 - y0) * (0.06 + 0.94 * r());
      return { index:i, m: m, x: x, y: y, r: (1.1 + (m.importance || 3) * 0.5) * k, k: MM.category(m), p: r() * 6.28, gold: !!m.pinned };
    });
  }
  function grain(g, q, day, a) {
    var c = day ? (q.gold ? '#B4791A' : DAY[q.k] || DAY.daily) : q.gold ? '#F0CB82' : (MM.CAT[q.k] || { c: '#AEC8F5' }).c, r = q.r;
    if (!day && (q.gold || r > 3)) { var gl = g.createRadialGradient(q.x, q.y, 0, q.x, q.y, r * 3.4); gl.addColorStop(0, c); gl.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 0.32 * a; g.fillStyle = gl; g.fillRect(q.x - r * 3.4, q.y - r * 3.4, r * 6.8, r * 6.8); }
    // 星砂：四個圓鈍的角
    g.globalAlpha = a; g.fillStyle = c; g.beginPath();
    for (var i = 0; i < 8; i++) { var an = q.p + i * Math.PI / 4, d = i % 2 ? r * 0.62 : r * 1.28; g[i ? 'lineTo' : 'moveTo'](q.x + Math.cos(an) * d, q.y + Math.sin(an) * d); }
    g.closePath(); g.lineJoin = 'round'; g.lineWidth = r * 0.5; g.strokeStyle = c; g.stroke(); g.fill();
    g.globalAlpha = 1;
  }
  function paintSand() {
    const c=sh.back,w=sh.w,day=sh.day;
    let g;
    try { g=c.getContext('2d'); } catch {}
    if (!g) { sh.el.remove(); stop(); return; }
    c.width = w * sh.d; c.height = H * sh.d; g.scale(sh.d, sh.d);
    var s = g.createLinearGradient(0, H * TOP - 10, 0, H);
    (day ? [[0, '#D9CDB8'], [0.3, '#EADFCB'], [1, '#F2EADB']] : [[0, '#1B2236'], [0.35, '#262A3B'], [1, '#1A1C2A']]).forEach(function (x) { s.addColorStop(x[0], x[1]); });
    g.fillStyle = s; g.fillRect(0, 0, w, H);
    var r = rnd(4711);
    for (var i = 0; i < w * 1.6; i++) { g.fillStyle = day ? 'rgba(130,104,66,' + (0.1 + r() * 0.16) + ')' : 'rgba(214,205,190,' + (0.05 + r() * 0.12) + ')'; g.fillRect(r() * w, H * TOP + r() * H * (1 - TOP), 0.9, 0.9); }
    sh.grains.forEach(function (q) { grain(g, q, day, q.m.importance <= 2 && !q.gold ? 0.72 : 1); });
  }
  function wave(g, w, t, dy, h) {
    g.beginPath(); g.moveTo(0, 0);
    for (var x = 0; x <= w + 6; x += 6) g.lineTo(x, line(x, w, t) + dy + 1.6 * Math.sin(x * 0.09 + t * 0.9 + h));
    g.lineTo(w + 6, 0); g.closePath();
  }
  function paint(t) {
    var g = sh.g, w = sh.w, day = sh.day;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(sh.back, 0, 0); g.setTransform(sh.d, 0, 0, sh.d, 0, 0);
    // 打濕的沙、淺水、深水、浪邊
    wave(g, w, t - 1.4, 12, 2); g.fillStyle = day ? 'rgba(150,132,104,.26)' : 'rgba(9,14,28,.42)'; g.fill();
    wave(g, w, t, 5, 1); g.fillStyle = day ? 'rgba(196,221,232,.78)' : 'rgba(58,92,142,.55)'; g.fill();
    var s = g.createLinearGradient(0, 0, 0, H * TOP + 12); s.addColorStop(0, day ? '#A9C8DB' : '#0B1530'); s.addColorStop(1, day ? '#CFE3EC' : '#27477A');
    wave(g, w, t, -2, 0); g.fillStyle = s; g.fill();
    g.lineWidth = 1.6; g.strokeStyle = day ? 'rgba(255,255,255,.95)' : 'rgba(226,239,255,.62)'; g.beginPath();
    for (var x = 0; x <= w + 6; x += 6) g[x ? 'lineTo' : 'moveTo'](x, line(x, w, t) + 5 + 1.6 * Math.sin(x * 0.09 + t * 0.9 + 1)); g.stroke();
    // 水面的光
    g.fillStyle = day ? 'rgba(255,255,255,.6)' : 'rgba(200,220,255,.34)';
    for (var i = 0; i < 16; i++) { var lx = (i * 97 + 31) % w, ly = 9 + (i * 41) % (H * TOP - 24), lw = 7 + (i * 13) % 20; g.globalAlpha = 0.25 + 0.75 * Math.abs(Math.sin(t * 0.4 + i)); g.fillRect(lx - lw / 2, ly, lw, 1); }
    g.globalAlpha = 1;
    sh.shine.forEach(function (q) {
      var a = Math.pow(Math.max(0, Math.sin(t * 0.8 + q.p)), 6); if (a < 0.05) return;
      g.globalAlpha = a; g.strokeStyle = day ? '#FFFFFF' : '#FFFDF4'; g.lineWidth = 0.9; g.beginPath();
      g.moveTo(q.x - q.r * 2.2, q.y); g.lineTo(q.x + q.r * 2.2, q.y); g.moveTo(q.x, q.y - q.r * 2.2); g.lineTo(q.x, q.y + q.r * 2.2); g.stroke();
    });
    g.globalAlpha = 1;
    if (sh.sel) { var z = sh.sel; g.strokeStyle = day ? '#2F5D93' : '#FFFFFF'; g.lineWidth = 1.6; g.beginPath(); g.arc(z.x, z.y, Math.max(8, z.r + 5), 0, 6.283); g.stroke(); }
  }
  function live() { return sh && sh.el.isConnected; }
  function cancelDrag() {
    const down=sh.down;
    if (!down) return;
    sh.down=null;
    if (down.raf) cancelAnimationFrame(down.raf);
    try {
      if (sh.box.hasPointerCapture(down.id)) sh.box.releasePointerCapture(down.id);
    } catch {}
  }
  function pause() {
    if (!sh) return;
    clearTimeout(sh.timer);
    cancelAnimationFrame(sh.raf);
    sh.timer=sh.raf=sh.next=0;
    cancelDrag();
  }
  function stop() {
    if (!sh) return;
    pause();
    sh.io?.disconnect();
    sh.ro?.disconnect();
    sh.back.width=sh.back.height=0;
    sh=null;
  }
  function allowed() {
    return live() && visible && sh.seen && !document.hidden && sh.w>0 &&
      document.getElementById('msheet')?.hidden!==false &&
      !document.documentElement.matches('.wos-parked,.wos-covered');
  }
  function loop(ts) {
    if (!sh) return;
    sh.raf=0;
    if (!live()) { stop(); return; }
    if (!allowed()) return;
    const quiet=still();
    if (quiet && sh.drawn) return;
    paint(sh.t0+ts/1000);
    sh.drawn=true;
    if (quiet) return;
    // The waves have a 20 fps budget. Keep the phase across frames without
    // asking a 120 Hz screen for six callbacks to draw one frame.
    const scene=sh;
    sh.next=Math.max(sh.next || ts,ts-40)+50;
    sh.timer=setTimeout(()=>{
      if (scene!==sh) return;
      sh.timer=0;
      if (allowed()) sh.raf=requestAnimationFrame(loop);
    },Math.max(0,sh.next-performance.now()-8));
  }
  function wake() {
    if (!allowed() || still() && sh.drawn) return;
    clearTimeout(sh.timer);
    sh.timer=sh.next=0;
    if (!sh.raf) sh.raf=requestAnimationFrame(loop);
  }
  function fit() {
    if (!visible || !live()) return;
    var w = Math.round(sh.box.clientWidth); if (!w) return;
    var day = light(); if (w === sh.w && day === sh.day) return;
    sh.w = w; sh.day = day; sh.cv.width = w * sh.d; sh.cv.height = H * sh.d;
    var id = sh.sel ? sh.sel.m.id : picked.cid === S.cid ? picked.id : null;
    sh.grains = lay(w); sh.sel = sh.grains.filter(function (q) { return q.m.id === id; })[0] || null;
    sh.shine = sh.grains.filter(function (q) { return q.gold || q.m.importance >= 4; }).slice(-36);
    paintSand();
    if (sh) { sh.drawn=false; caption(); wake(); }
  }
  function choose(q) { if (!sh || !q || sh.sel===q) return; sh.drawn=false; sh.sel = q; picked = { cid: S.cid, id: q.m.id }; caption(); wake(); }
  function near(e, max) {
    const b=sh.box.getBoundingClientRect();
    if (!b.width || !b.height) return null;
    const x=(e.clientX-b.left)*sh.w/b.width,y=(e.clientY-b.top)*H/b.height;
    let best=null,bd=max*max;
    sh.grains.forEach(function (q) { var d = (q.x - x) * (q.x - x) + (q.y - y) * (q.y - y); if (d < bd) { bd = d; best = q; } });
    return best;
  }
  function mount() {
    stop();
    // Text history stays usable even when the device has exhausted its
    // canvas budget or the optional coastal illustration cannot be drawn.
    loadRecalls();
    var el = document.getElementById('mshore'), box = document.getElementById('mshore-c'); if (!el) return;
    const cv=box.querySelector('canvas');
    let g;
    try { g=cv?.getContext('2d'); } catch {}
    if (!g) { el.remove(); return; }
    sh = { el: el, box: box, cv: cv, g: g, back: document.createElement('canvas'), d: Math.min(2, window.devicePixelRatio || 1) < 1.5 ? 1.5 : 2, w: 0, day: null, grains: [], shine: [], sel: null, raf: 0, next: 0, timer: 0, t0: 3, seen: true };
    const scene=sh;
    function lost() {
      if (sh!==scene) return;
      el.remove();
      stop();
    }
    cv.addEventListener('contextlost',lost);
    sh.back.addEventListener('contextlost',lost);
    fit();
    if (scene!==sh) return;
    if (window.IntersectionObserver) {
      sh.io=new IntersectionObserver(entries=>{
        if (sh!==scene) return;
        sh.seen=entries[entries.length-1].isIntersecting;
        if (sh.seen) wake(); else pause();
      });
      sh.io.observe(box);
    }
    if (window.ResizeObserver) {
      sh.ro=new ResizeObserver(()=>{ if (scene===sh) fit(); });
      sh.ro.observe(box);
    }
    box.addEventListener('pointerdown',e=>{
      if (scene!==sh || !visible || !e.isPrimary || e.button!==0) return;
      cancelDrag();
      sh.down={id:e.pointerId,x:e.clientX,y:e.clientY};
    });
    box.addEventListener('pointermove',e=>{
      if (scene!==sh || sh.down?.id!==e.pointerId) return;
      const down=sh.down;
      if (!down.drag) {
        const dx=Math.abs(e.clientX-down.x), dy=Math.abs(e.clientY-down.y);
        if (Math.max(dx,dy)<=8) return;
        if (dy>=dx) { sh.down=null; return; }
        down.drag=true;
        try { box.setPointerCapture(e.pointerId); } catch {}
      }
      // High-rate pens can deliver several samples per frame. Resolve one
      // hit and draw one caption. Release uses the final contact immediately.
      down.clientX=e.clientX;
      down.clientY=e.clientY;
      if (!down.raf) down.raf=requestAnimationFrame(()=>{
        if (scene!==sh || sh.down!==down) return;
        down.raf=0;
        choose(near(down,40));
      });
    });
    box.addEventListener('pointerup',e=>{
      if (scene!==sh || sh.down?.id!==e.pointerId) return;
      const down=sh.down;
      cancelDrag();
      if (down.drag || Math.hypot(e.clientX-down.x,e.clientY-down.y)<=8) choose(near(e,down.drag?40:30));
    });
    for (const type of ['pointercancel','lostpointercapture']) box.addEventListener(type,e=>{
      if (sh===scene && sh.down?.id===e.pointerId) cancelDrag();
    });
    box.addEventListener('keydown', function (e) {
      if (scene!==sh || !sh.grains.length) return;
      var i = sh.sel ? sh.sel.index : sh.grains.length, n = sh.grains.length;
      var to = { ArrowLeft: i - 1, ArrowDown: i - 1, ArrowRight: i + 1, ArrowUp: i + 1, Home: 0, End: n - 1, PageUp: i + 10, PageDown: i - 10 }[e.key];
      if (to !== undefined) { e.preventDefault(); choose(sh.grains[Math.max(0, Math.min(n - 1, to))]); }
      else if ((e.key === 'Enter' || e.key === ' ') && sh.sel) { e.preventDefault(); MM.openMem(sh.sel.m.id); }
    });
  }

  // ---------- 最近想起的 ----------
  let rc={},pending=null;
  function when(t) {
    var d = new Date(t), n = new Date(), day = function (x) { return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); }, k = Math.round((day(n) - day(d)) / 864e5);
    var hm = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    return (k === 0 ? '今天' : k === 1 ? '昨天' : (d.getFullYear() === n.getFullYear() ? '' : d.getFullYear() + '/') + (d.getMonth() + 1) + '/' + d.getDate()) + ' ' + hm;
  }
  function body() {
    var name = esc(S.ch ? S.ch.name : 'TA');
    if (!permitted() || !matches(rc) || (!rc.list && !rc.err)) return '<p class="mm-rcn">讀取中…</p>';
    if (rc.err) return '<p class="mm-rcn">暫時讀不到。<button class="mm-link" data-m="rc-again">再試一次</button></p>';
    if (!rc.list.length) return '<p class="mm-rcn">' + (rc.on ? '還沒有紀錄。' + name + ' 聊天時想起了什麼，會照時間留在這裡。' : '聊天設定裡的「思路」關著，所以沒有留下想起了什麼的紀錄；' + name + ' 還是會想起來。') + '</p>';
    return '<div class="mm-rcs">' + rc.list.map(function (r) {
      return '<button class="mm-rcb" data-m="rc-open" data-v="' + esc(r.id) + '"><b>' + esc(when(r.at)) + '</b><small>想起 ' + r.items.length + ' 條</small></button>';
    }).join('') + '</div>' + (rc.on ? '' : '<p class="mm-rcn">「思路」已經關掉，新的不會再留下。</p>');
  }
  function recalls() { return '<div class="mm-secthead"><h2>最近想起的</h2></div><div class="mm-rc" id="mrc">' + body() + '</div>'; }
  function fill() { var el = document.getElementById('mrc'); if (el) el.innerHTML = body(); }
  function permitted() {
    return !S.revoked && !!S.cid && S.ch?.id===S.cid &&
      S.owner===window.WOS?.draftOwner?.() && window.WOS?.isCurrentProfile?.()!==false;
  }
  function matches(record) {
    return record && record.cid===S.cid && record.version===S.hallVersion;
  }
  function cancelRead() {
    if (!pending) return;
    const job=pending;
    pending=null;
    clearTimeout(job.timer);
    job.controller.abort();
  }
  function leave() {
    cancelRead();
    stop();
  }
  function reset() {
    leave();
    rc={};
    picked={cid:null,id:null};
  }
  function loadRecalls() {
    if (!visible || !permitted() || S.view!=='core' || S.error || S.loading || !document.getElementById('mrc')) return;
    if (matches(pending)) return;
    cancelRead();
    if (matches(rc) && (rc.err || rc.list && performance.now()-rc.at<30000)) return;
    const job=pending={cid:S.cid,version:S.hallVersion,controller:new AbortController()};
    rc={cid:job.cid,version:job.version};
    fill();
    function settle(data) {
      if (pending!==job) return;
      clearTimeout(job.timer);
      pending=null;
      if (!visible || !permitted() || !matches(job) || S.view!=='core') return;
      const rows=data?.list;
      if (!Array.isArray(rows)) rc.err=true;
      else {
        rc.list=rows.filter(row=>row && Array.isArray(row.items) && row.items.length);
        rc.on=data.on!==false;
        rc.at=performance.now();
      }
      fill();
    }
    // An old adapter can complete after abort. Do not let it replace a
    // newer result, repopulate a hidden view or suppress the retry control.
    job.timer=setTimeout(()=>{
      settle(null);
      job.controller.abort();
    },20000);
    try {
      MM.api('/api/characters/'+encodeURIComponent(job.cid)+'/recalls',{signal:job.controller.signal})
        .then(settle,()=>settle(null));
    } catch { settle(null); }
  }
  // 用那一輪的編號找，不用順序：打開的時候剛好多了一輪，也不會標到別條
  function sheet(id) {
    if (!permitted() || rc.cid!==S.cid) return;
    var r = (rc.list || []).filter(function (x) { return x.id === id; })[0]; if (!r) return;
    MM.openSheet('<div class="mm-sk">' + esc(when(r.at)) + '</div><p class="mm-st">' + esc(S.ch.name) + ' 想起了 ' + r.items.length + ' 條</p>' + (r.said ? '<p class="mm-rcsaid">你那時說：「' + esc(r.said) + '」</p>' : '') +
      '<ul class="mm-rcl">' + r.items.map(function (x, n) {
        var m = x.memoryId && MM.byId(x.memoryId), here = m && MM.status(m) !== 'history', key = ' data-id="' + esc(r.id) + '" data-v="' + n;
        return '<li>' + (x.title ? '<b>' + esc(x.title) + '</b>' : '') + '<p>' + esc(x.text) + '</p><small>' + (x.why ? '為什麼想起：' + esc(x.why) : '這一筆比較早，沒有留下原因') + '</small>' +
          (x.mark ? '<div class="mk"><span class="mm-tag arch">' + (x.mark === 'stale' ? '過時了' : '跟這句無關') + '</span><em>' + (x.mark === 'stale' ? '已經收回，不會再提' : '七天內先不主動想起') + '</em><button class="mm-btn" data-m="rc-undo"' + key + '">復原</button></div>'
            : !x.memoryId ? '<div class="mk"><em>' + esc(S.ch.name) + ' 的記憶館裡沒有這一條，所以不能在這裡標</em></div>'
            : '<div class="mk"><button class="mm-btn" data-m="rc-stale"' + key + '">過時了</button><button class="mm-btn" data-m="rc-miss"' + key + '">跟這句無關</button>' + (here ? '<button class="mm-btn" data-m="mem" data-id="' + esc(m.id) + '">看這段記憶</button>' : '') + '</div>') + '</li>';
      }).join('') + '</ul><p class="mm-scopehint">過時了：收回這條記憶，' + esc(S.ch.name) + ' 不會再提，在封存庫拿得回來。跟這句無關：記憶留著，七天內先不主動想起。</p>', '那時想起的記憶');
    MM.setCtx({ recall: r.id });
  }
  function mark(b, verdict) {
    var id = b.getAttribute('data-id'), r = (rc.list || []).filter(function (x) { return x.id === id; })[0], x = r && r.items[+b.getAttribute('data-v')], cid = S.cid; if (!x || b.disabled) return;
    const here=()=>permitted() && S.cid===cid && b.isConnected && MM.ctx().recall===r.id;
    const row=b.closest('li');
    function saving(on){
      row?.setAttribute('aria-busy',String(on));
      for (const action of row?.querySelectorAll('button[data-id]')||[b]) action.disabled=on;
    }
    if (!x.memoryId || !here()) return;
    saving(true);
    MM.api('/api/messages/' + encodeURIComponent(r.id) + '/mem-mark', {
      body: { text:x.text, verdict, previous:x.mark, memoryId:x.memoryId, characterId:cid }
    }).then(function (a) {
      if (!here()) return;
      x.mark = (a && a.mark) || ''; MM.toast(verdict === 'undo' ? '復原了' : verdict === 'stale' ? '收回了，不會再提' : '記下了，先不主動想起');
      if (MM.ctx().recall === r.id) sheet(r.id);
      MM.reload();
    }, function (e) { if (here()) { saving(false); MM.toast('沒有標成功' + (e && e.message ? '：' + e.message : '')); } });
  }
  function act(a, b) {
    if (a === 'rc-open') sheet(b.getAttribute('data-v'));
    else if (a === 'rc-again') { rc.err = false; fill(); loadRecalls(); }
    else if (a === 'rc-stale' || a === 'rc-miss' || a === 'rc-undo') mark(b, a.slice(3));
    else return false;
    return true;
  }
  function visibility(show) {
    visible=show;
    if (!show) {
      pause();
      cancelRead();
      return;
    }
    if (!permitted() || S.view!=='core' || S.loading || S.error) return;
    if (live()) { fit(); wake(); }
    loadRecalls();
  }
  if (window.WOS?.onVisibility) window.WOS.onVisibility(visibility);
  else document.addEventListener('visibilitychange',()=>visibility(!document.hidden));
  document.addEventListener('mm:sheet',()=>{
    if (document.getElementById('msheet')?.hidden===false) pause();
    else wake();
  });
  window.addEventListener('wos:discard',reset);
  window.addEventListener('wos:fluid',wake);
  reduced.addEventListener?.('change',wake);
  new MutationObserver(fit).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  window.MMShore = { leave, reset, html: html, mount: mount, recalls: recalls, act: act, grains: function () { return sh ? sh.grains.map(function (q) { return { id: q.m.id, x: q.x, y: q.y }; }) : []; } };
  // WebKit can finish the account-scoped read before this script arrives.
  // Complete the two slots in place so a selection, form or 3D stage survives.
  var shoreSlot = document.getElementById('mm-wait-shore');
  var recallSlot = document.getElementById('mm-wait-recalls');
  if (shoreSlot && recallSlot && S.view==='core' && !S.revoked && !S.error &&
      S.ch && S.owner===window.WOS?.draftOwner?.() && window.WOS?.isCurrentProfile?.()!==false) {
    shoreSlot.outerHTML = html();
    recallSlot.outerHTML = recalls();
    mount();
  }
})();
