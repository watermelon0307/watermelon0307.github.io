/* 心象美術館 — 歷史心象 CHRONICLE（PART 08）
 *   8.1 時間回溯：24 小時／7 天／30 天／90 天／自訂日期範圍；舞台下方的時間軸（拖曳、播放、暫停），作品依歷史快照逐漸還原當時的形態。
 *       只用真的存下來的快照：拖到有紀錄的地方標「實際紀錄」，兩筆之間標「視覺插值」，中間缺紀錄標「資料缺口」，不重新捏造過往事件。
 *   8.2 心象日曆：每天一張小縮圖（每天第一次進館時順手拍），點一天看當日卡片：縮圖、前三項狀態、事件、當天收藏的作品。
 *   8.3 雙作品比較：選兩個時刻（昨天／今天、月初／月底、事件前後、自己用 A／B 標記），並列兩張縮圖＋數值差異、色彩差異、結構變化。
 *   8.4 延時藝術：把一段期間連成連續變形動畫（慢速、標準、循環），可匯出影片（MediaRecorder；瀏覽器不支援時如實說明）。
 * 掛法：IGX.over.chron；時間軸浮在舞台下方，不蓋住作品。只改呈現，不改數值。
 */
(function () {
  'use strict';
  var IGX = window.IGX, WS = window.WarmthState;
  if (!IGX || !WS || !IGX.archive) return;
  var S = IGX.S, esc = IGX.esc, fmt = IGX.fmt, toast = IGX.toast, DEFS = IGX.DEFS, HBY = IGX.HBY, H = IGX.hook, pad = IGX.pad, root = document.getElementById('igroot');

  var C = { range: 7, key: 21, from: 0, to: 0, A: null, B: null, speed: 'normal', loop: false };
  function span() { var now = Date.now(); return C.range === 'custom' && C.from && C.to ? { from: C.from, to: C.to } : { from: now - (C.range === 'custom' ? 7 : C.range) * 864e5, to: now }; }
  function maxGap(sp) { var d = (sp.to - sp.from) / 864e5; return d <= 2 ? 2 * 3600e3 : d <= 10 ? 12 * 3600e3 : 24 * 3600e3; }
  function rangeName() { return C.range === 'custom' ? '自訂' : ({ 1: '24 小時', 7: '7 天', 30: '30 天', 90: '90 天' })[C.range]; }
  function dayStart(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function dayKey(t) { return IGX.archive.dayKey(t); }
  function dstr(t) { var d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  // ---------- 時間軸頁 ----------
  function openChron() {
    var sp = span(), now = Date.now();
    var h = '<div class="ig-k">時間軸</div><div class="ig-h">' + esc(S.hideName ? '這位角色' : S.ch.name) + ' 的心象紀錄</div>' +
      '<div class="ig-row" style="margin-top:12px">' + [[1, '24 小時'], [7, '7 天'], [30, '30 天'], [90, '90 天'], ['custom', '自訂']].map(function (r) { return '<button class="ig-chip' + (C.range === r[0] ? ' on' : '') + '" data-g="cr2" data-v="' + r[0] + '" aria-pressed="' + (C.range === r[0]) + '">' + r[1] + '</button>'; }).join('') + '</div>' +
      (C.range === 'custom' ? '<div class="igk-dates"><label>起<input type="date" id="igk-from" value="' + dstr(sp.from) + '" max="' + dstr(now) + '"></label><label>迄<input type="date" id="igk-to" value="' + dstr(sp.to) + '" max="' + dstr(now) + '"></label><button class="ig-btn" data-g="cr-apply">套用</button></div>' : '') +
      '<div class="igs-btns" style="grid-template-columns:1fr 1fr"><button class="ig-btn pri" data-g="dk-open">回放這段期間</button><button class="ig-btn" data-g="cmp-open">比較兩個時刻</button></div>' +
      '<div class="ig-row" style="margin-top:12px">' + DEFS.map(function (d, i) { return i >= 21 || [0, 9, 13, 17].indexOf(i) >= 0 ? '<button class="ig-chip' + (C.key === i ? ' on' : '') + '" data-g="ck2" data-v="' + i + '">' + esc(d.zh) + '</button>' : ''; }).join('') + '<button class="ig-chip" data-g="ckmore">更多…</button></div>' +
      '<div class="ig-box"><h4 id="igchk">' + DEFS[C.key].en + ' · ' + esc(DEFS[C.key].zh) + '</h4><svg class="ig-chart" id="igcr" viewBox="0 0 340 120" preserveAspectRatio="none" style="height:150px"></svg><p class="ig-note" id="igcrn" style="margin-top:6px"></p></div>' +
      '<div class="ig-box"><h4>心象日曆（最近五週）</h4><div class="ig-cal igk-cal" id="igcal"></div><p class="ig-note" style="margin-top:8px">每一格是那天第一次進館時拍的縮圖；沒有縮圖的日子用最突出的狀態顏色。點一天看當日卡片。</p></div>' +
      '<p class="ig-note">只用真的存下來的快照。拖動時間軸時，每個位置都會標示是「實際紀錄」還是「視覺插值」；兩筆紀錄之間太久沒有資料的地方標成「資料缺口」，那段畫面只是視覺上的連接，不代表當時真的發生過。</p>';
    IGX.openSheet(h, '時間軸', true, { opaque: true });
    var from0 = Math.min(sp.from, dayStart(now) - 34 * 864e5);
    var owner = S.cid;
    WS.history(owner, from0, now + 1).then(function (hs) {
      if (owner !== S.cid) return;
      var inR = hs.filter(function (x) { return x.at >= sp.from && x.at <= sp.to; });
      IGX.chart(document.getElementById('igcr'), inR, C.key, sp.from, sp.to, maxGap(sp), DEFS[C.key].c);
      var n = document.getElementById('igcrn'); if (n) n.textContent = '這段時間有 ' + inR.length + ' 筆快照' + (inR.length ? '，最早 ' + fmt(inR[0].at) : '') + '。';
      IGX.archive.daily(owner).then(function (dl) { if (S.cid === owner) calendar(hs, dl); });
    });
  }
  var by = {};
  function calendar(hs, daily) {
    var box = document.getElementById('igcal'); if (!box) return;
    var d0 = new Date(); d0.setHours(0, 0, 0, 0); d0.setDate(d0.getDate() - d0.getDay() - 28); var start = d0;
    var bd = {}, thumbs = {}; by = {}; daily.forEach(function (x) { thumbs[x.day] = x; });
    hs.forEach(function (x) { var k = dayKey(x.at); (bd[k] = bd[k] || []).push(x); });
    var h = '日一二三四五六'.split('').map(function (c) { return '<span>' + c + '</span>'; }).join(''), todayK = dayKey(Date.now());
    for (var n = 0; n < 35; n++) {
      var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + n, 12), k = dayKey(d.getTime()), arr = bd[k];
      var lab = d.getDate() === 1 || n === 0 ? '<small>' + (d.getMonth() + 1) + '月</small>' + d.getDate() : d.getDate(), fut = k > todayK;
      if (arr) {
        var avg = DEFS.map(function (_, j) { return Math.round(arr.reduce(function (a, x) { return a + (x.v[j] || 0); }, 0) / arr.length); });
        by[k] = { v: avg, at: d.getTime(), n: arr.length, snaps: arr };
        var top = 0; for (var j = 1; j < 21; j++) if (avg[j] > avg[top]) top = j;
        var th = thumbs[k];
        h += '<button class="ig-day has igk-d' + (k === todayK ? ' today' : '') + '" data-g="cr-day" data-v="' + k + '" style="' + (th ? '' : 'background:' + DEFS[top].c + ';') + '" aria-label="' + (d.getMonth() + 1) + '月' + d.getDate() + '日，最突出的是' + DEFS[top].zh + '">' + (th ? '<img src="' + th.img + '" alt="">' : '') + '<i>' + lab + '</i></button>';
      } else h += '<span class="ig-day' + (k === todayK ? ' today' : '') + (fut ? ' fut' : '') + '">' + lab + '</span>';
    }
    box.innerHTML = h;
  }
  H.cr2 = function (b, v) { C.range = v === 'custom' ? 'custom' : +v; if (v === 'custom' && !C.from) { C.from = dayStart(Date.now()) - 14 * 864e5; C.to = Date.now(); } openChron(); };
  H['cr-apply'] = function () {
    var f = new Date((document.getElementById('igk-from').value || '') + 'T00:00:00').getTime(), t = new Date((document.getElementById('igk-to').value || '') + 'T23:59:59').getTime();
    if (!isFinite(f) || !isFinite(t)) { toast('日期格式不對'); return; }
    if (t < f) { toast('「迄」要晚於「起」'); return; }
    if (t - f > 366 * 864e5) { toast('範圍最多一年'); return; }
    C.from = f; C.to = Math.min(t, Date.now()); openChron();
  };
  H.ck2 = function (b, v) { C.key = +v; openChron(); };
  H['cr-day'] = function (b, v) {
    var k = +v, a = by[k]; if (!a) return;
    var d = new Date(a.at), ds = dayStart(a.at), de = ds + 864e5 - 1, top = a.v.map(function (x, i) { return i; }).filter(function (i) { return i < 21; }).sort(function (x, y) { return a.v[y] - a.v[x]; }).slice(0, 3);
    var why = {}; a.snaps.forEach(function (s) { if (s.why) why[s.why] = (why[s.why] || 0) + 1; });
    var owner=S.cid, masked=S.hideName;
    Promise.all([IGX.archive.daily(owner), IGX.archive.list()]).then(function (r) {
      if (S.cid!==owner || S.hideName!==masked || by[k]!==a || window.WOS?.isCurrentProfile?.()===false) return;
      var th = r[0].filter(function (x) { return x.day === k; })[0], favs = r[1].filter(function (x) { return x.cid === S.cid && dayKey(x.createdAt) === k; }), evs = WS.events(S.cid, ds, de);
      var h = '<div class="ig-k">當日卡片</div><div class="ig-h">' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日</div>' +
        '<div class="igk-day">' + (th ? '<img src="' + th.img + '" alt="這天第一次進館時的作品縮圖">' : '<div class="igk-nothumb">這天沒有拍縮圖</div>') + '<div><div class="igs-k">主要狀態（當日平均）</div>' + top.map(function (i) { return '<p><i style="background:' + DEFS[i].c + '"></i><b>' + esc(DEFS[i].zh) + '</b> ' + (a.v[i] / 100).toFixed(2) + '・' + WS.band(a.v[i]) + '</p>'; }).join('') + '<p class="ig-note" style="margin:6px 0 0">這天有 ' + a.n + ' 筆快照</p></div></div>' +
        '<div class="ig-box"><h4>事件摘要</h4><ul>' + (evs.length ? evs.map(function (e) { return '<li><span>' + esc(IGX.archive.labelFor(null,e.text)) + '</span><span style="font-family:var(--mono);font-size:11px">' + pad(new Date(e.at).getHours()) + ':' + pad(new Date(e.at).getMinutes()) + '</span></li>'; }).join('') : Object.keys(why).length ? Object.keys(why).map(function (w) { return '<li><span>' + esc(IGX.archive.labelFor(null,w)) + '</span><span>' + why[w] + ' 次</span></li>'; }).join('') : '<li>暫無摘要</li>') + '</ul></div>' +
        '<div class="ig-box"><h4>當天收藏的作品</h4><ul>' + (favs.length ? favs.map(function (x) { return '<li><span>' + esc(IGX.archive.noStr(x.no) + ' ' + (x.locked ? '（私密）' : IGX.archive.titleOf(x))) + '</span></li>'; }).join('') : '<li>這天沒有收藏</li>') + '</ul></div>' +
        '<div class="igs-btns"><button class="ig-btn pri" data-g="cr-show" data-v="' + k + '">用當天的平均值展出</button><button class="ig-btn" data-g="cr-dayplay" data-v="' + k + '">回放這一天</button><button class="ig-btn" data-g="cr-back">回到時間軸</button></div>';
      IGX.openSheet(h, '當日卡片', true, { opaque: true });
    });
  };
  H['cr-back'] = function () { openChron(); };
  H['cr-show'] = function (b, v) { var a = by[+v]; if (!a) return; S.view = { at: a.at, label: '當日平均' }; IGX.closeSheet(); IGX.show(Object.assign({}, S.snap, { values: a.v, at: a.at, dir: a.v.map(function () { return 'flat'; }) })); toast('用那天的平均值展出；點右上角的角色可以回到現在'); };
  H['cr-dayplay'] = function (b, v) { var a = by[+v]; if (!a) return; var ds = dayStart(a.at); C.range = 'custom'; C.from = ds; C.to = Math.min(ds + 864e5 - 1, Date.now()); IGX.closeSheet(); setTimeout(openDock, 320); };

  // ---------- 時間軸（舞台下方，不蓋住作品） ----------
  var D = null;
  function valuesAt(fr, t, gap) {
    var n = fr.length, i = 0; while (i < n && fr[i].at <= t) i++;
    var prev = fr[i - 1], next = fr[i], tol = Math.max(8 * 60e3, (D ? D.span : 864e5) / 200);
    if (!prev) return { v: next.v.slice(), kind: 'gap', note: '這之前沒有紀錄，沿用最早的一筆' };
    if (!next) return { v: prev.v.slice(), kind: Math.abs(t - prev.at) <= tol ? 'real' : 'gap', note: Math.abs(t - prev.at) <= tol ? '' : '這之後沒有紀錄，沿用最後的一筆' };
    var dp = t - prev.at, dn = next.at - t;
    if (dp <= tol) return { v: prev.v.slice(), kind: 'real', at: prev.at };
    if (dn <= tol) return { v: next.v.slice(), kind: 'real', at: next.at };
    var k = (t - prev.at) / (next.at - prev.at), v = prev.v.map(function (x, j) { return Math.round(x + ((next.v[j] || 0) - x) * k); });
    return { v: v, kind: next.at - prev.at > gap ? 'gap' : 'interp', note: next.at - prev.at > gap ? '這段時間（' + fmt(prev.at) + '–' + fmt(next.at) + '）沒有紀錄' : '' };
  }
  function openDock() {
    var sp = span();
    var owner = S.cid;
    WS.history(owner, sp.from, sp.to).then(function (fr) {
      if (owner !== S.cid) return;
      if (fr.length < 2) { toast('這段期間的快照不夠（至少要兩筆）；多聊一會兒、改天再來，或換一個範圍'); return; }
      closeDock(true);
      D = { fr: fr, from: sp.from, to: sp.to, span: sp.to - sp.from, gap: maxGap(sp), pos: 1, play: false, live: S.snap, raf: 0, last: 0, lastPaint: 0 };
      var el = document.createElement('div'); el.className = 'igd'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', '時間回放');
      el.innerHTML = '<div class="igd-top"><b>時間回放 · ' + rangeName() + '</b><span id="igd-lab"></span><button data-g="dk-close" aria-label="結束回放，回到現在"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
        '<canvas class="igd-trk" id="igd-trk" aria-hidden="true"></canvas><input type="range" id="igd-rng" min="0" max="1000" value="1000" aria-label="時間位置">' +
        '<div class="igd-st" id="igd-st" role="status" aria-live="polite"></div>' +
        '<div class="igd-ctl"><button data-g="dk-play" id="igd-play" aria-label="播放">播放</button><button data-g="dk-speed" id="igd-speed">標準</button><button data-g="dk-loop" id="igd-loop" aria-pressed="false">循環</button><button data-g="dk-a" aria-label="把目前位置設為比較的 A">A</button><button data-g="dk-b" aria-label="把目前位置設為比較的 B">B</button><button data-g="cmp-open">比較</button><button data-g="dk-video">影片</button></div>';
      root.appendChild(el); D.el = el;
      var rg = el.querySelector('#igd-rng'); rg.addEventListener('input', function () { D.play = false; paintPlay(); setPos(rg.value / 1000); });
      drawTrack(); paintPlay(); setPos(1);
      if (IGX.settings && IGX.A11Y.reduce) toast('已開啟減少動態：回放不會自動播放，用拖曳查看');
    });
  }
  function drawTrack() {
    var cv = document.getElementById('igd-trk'); if (!cv || !D) return;
    var w = cv.clientWidth || 358, h = 22, dpr = 2; cv.width = w * dpr; cv.height = h * dpr; var x = cv.getContext('2d'); x.scale(dpr, dpr);
    var X = function (t) { return (t - D.from) / D.span * (w - 2) + 1; };
    x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(0, h - 7, w, 1);
    for (var i = 1; i < D.fr.length; i++) { var a = D.fr[i - 1], b = D.fr[i]; if (b.at - a.at > D.gap) { x.fillStyle = 'rgba(255,255,255,.07)'; x.fillRect(X(a.at), 3, Math.max(1, X(b.at) - X(a.at)), h - 9); x.strokeStyle = 'rgba(255,255,255,.22)'; x.setLineDash([2, 3]); x.beginPath(); x.moveTo(X(a.at), h - 6.5); x.lineTo(X(b.at), h - 6.5); x.stroke(); x.setLineDash([]); } }
    var col = getComputedStyle(root).getPropertyValue('--acc') || '#95B9E7';
    D.fr.forEach(function (f) { x.fillStyle = col.trim(); x.fillRect(Math.round(X(f.at)), 4, 1.4, h - 10); });
    [['A', D.A], ['B', D.B]].forEach(function (m) { if (m[1] == null) return; var px = X(D.from + m[1] * D.span); x.fillStyle = '#E8D1A4'; x.fillRect(px - 0.5, 0, 1.5, h - 4); x.font = '600 9px monospace'; x.fillText(m[0], px + 3, 9); });
  }
  function setPos(p) {
    if (!D) return; D.pos = Math.max(0, Math.min(1, p)); var t = D.from + D.pos * D.span, r = valuesAt(D.fr, t, D.gap);
    var rg = document.getElementById('igd-rng'); if (rg && +rg.value !== Math.round(D.pos * 1000)) rg.value = Math.round(D.pos * 1000);
    var lab = { real: '實際紀錄', interp: '視覺插值', gap: '資料缺口' }[r.kind];
    D.kind = r.kind; D.t = t;
    var st = document.getElementById('igd-st'); if (st) { st.className = 'igd-st k-' + r.kind; st.textContent = fmt(t) + ' · ' + lab + (r.kind === 'real' ? '' : r.kind === 'interp' ? '：兩筆紀錄之間的過渡畫面，不是當時的紀錄' : '：' + (r.note || '沒有紀錄') + '，畫面只是視覺上的連接'); }
    S.snap = Object.assign({}, D.live, { values: r.v, at: t, dir: r.v.map(function () { return 'flat'; }) }); S.view = { at: t, label: lab };
    if (window.IG3D) window.IG3D.update(S.snap);
    var now = performance.now(); if (now - D.lastPaint > 250) { D.lastPaint = now; IGX.paint(); }
  }
  function paintPlay() { var b = document.getElementById('igd-play'); if (b) { b.textContent = D && D.play ? '暫停' : '播放'; b.setAttribute('aria-label', D && D.play ? '暫停' : '播放'); } var s = document.getElementById('igd-speed'); if (s && D) s.textContent = C.speed === 'slow' ? '慢速' : '標準'; var l = document.getElementById('igd-loop'); if (l) { l.classList.toggle('on', C.loop); l.setAttribute('aria-pressed', C.loop); } }
  function tick(ts) {
    if (!D || !D.play) return;
    var dt = D.last ? Math.min(0.1, (ts - D.last) / 1000) : 0; D.last = ts;
    var dur = C.speed === 'slow' ? 24 : 12, np = D.pos + dt / dur;
    if (np >= 1) { if (C.loop) np = 0; else { setPos(1); D.play = false; paintPlay(); if (D.onEnd) D.onEnd(); return; } }
    setPos(np); D.raf = requestAnimationFrame(tick);
  }
  function play(on) { if (!D) return; if (on && D.pos >= 1) D.pos = 0; D.play = on; D.last = 0; paintPlay(); if (on) D.raf = requestAnimationFrame(tick); }
  function closeDock(silent) {
    if (!D) return; cancelAnimationFrame(D.raf); var live = D.live, el = D.el; D = null; if (el) el.remove();
    S.view = null; if (!silent) { IGX.show(live); toast('回到現在'); }
  }
  IGX.hook.dock_off = function () { closeDock(true); };
  H['dk-open'] = function () { IGX.closeSheet(); setTimeout(openDock, 320); };
  H['dk-close'] = function () { closeDock(); };
  H['dk-play'] = function () { play(!(D && D.play)); };
  H['dk-speed'] = function () { C.speed = C.speed === 'slow' ? 'normal' : 'slow'; paintPlay(); toast(C.speed === 'slow' ? '慢速：一輪約 24 秒' : '標準：一輪約 12 秒'); };
  H['dk-loop'] = function () { C.loop = !C.loop; paintPlay(); };
  H['dk-a'] = function () { if (!D) return; D.A = D.pos; C.A = D.t; drawTrack(); toast('A：' + fmt(D.t)); };
  H['dk-b'] = function () { if (!D) return; D.B = D.pos; C.B = D.t; drawTrack(); toast('B：' + fmt(D.t)); };
  H['dk-video'] = function () {
    if (!D) return;
    var R = IGX.video.recorder(); if (R.err) { toast(R.err); return; }
    var fr = D.fr, from = D.from, span0 = D.span, gap = D.gap; play(false); setPos(0);
    var off = window.IG3D.onFrame(function (cvs) { if (!D) return; var lab = D.kind === 'real' ? '實際紀錄' : D.kind === 'interp' ? '視覺插值' : '資料缺口'; IGX.video.paintFrame(R, cvs, fmt(D.t) + ' · ' + lab + ' · 角色模擬參數'); });
    R.rec.onstop = function () { off(); var blob = new Blob(R.chunks, { type: R.ext === 'mp4' ? 'video/mp4' : 'video/webm' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '心象延時-' + HBY[S.hall].zh + '.' + R.ext; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500); toast('延時藝術已匯出（' + R.ext.toUpperCase() + '）'); };
    D.onEnd = function () { D.onEnd = null; setTimeout(function () { try { R.rec.stop(); } catch (e) { /* 略過 */ } }, 600); };
    R.rec.start(); toast('錄製延時藝術中…'); setTimeout(function () { play(true); }, 300);
  };

  // ---------- 雙作品比較 ----------
  function nearest(fr, t) { var best = fr[0]; fr.forEach(function (f) { if (Math.abs(f.at - t) < Math.abs(best.at - t)) best = f; }); return best; }
  function colorOf(v) { var idx = v.map(function (x, i) { return i; }).filter(function (i) { return i < 21; }).sort(function (a, b) { return v[b] - v[a]; }).slice(0, 3), r = 0, g = 0, b = 0, w = 0; idx.forEach(function (i) { var c = parseInt(DEFS[i].c.slice(1), 16), k = v[i]; r += (c >> 16) * k; g += ((c >> 8) & 255) * k; b += (c & 255) * k; w += k; }); w = w || 1; return { hex: '#' + [r / w, g / w, b / w].map(function (x) { return pad2(Math.round(x)); }).join(''), top: idx }; }
  function pad2(n) { return (n < 16 ? '0' : '') + n.toString(16); }
  H['cmp-open'] = function () {
    var sp = span(), now = Date.now();
    var h = '<div class="ig-k">雙作品比較</div><div class="ig-h">選兩個時刻</div><p class="ig-note" style="margin-top:6px">兩件作品用同一座展館、同一個視角並列；數值取自當時存下的快照（沒有紀錄的時刻會標明用的是最近的一筆）。</p>' +
      '<div class="igs-btns"><button class="ig-btn" data-g="cmp-run" data-v="yt">昨天 與 今天</button><button class="ig-btn" data-g="cmp-run" data-v="ms">這段期間的開頭 與 結尾</button><button class="ig-btn" data-g="cmp-run" data-v="ev">最近一次事件的前後</button>' + (C.A != null && C.B != null ? '<button class="ig-btn pri" data-g="cmp-run" data-v="ab">用時間軸的 A（' + fmt(C.A) + '）與 B（' + fmt(C.B) + '）</button>' : '<p class="ig-note" style="margin:0">也可以在時間軸上拖到想比的位置，按「設為 A」「設為 B」再來比較。</p>') + '</div>';
    if (D) closeDockKeep(); IGX.openSheet(h, '比較', true);
  };
  function closeDockKeep() { /* 比較時時間軸保持開著 */ }
  H['cmp-run'] = function (b, v) {
    var now = Date.now(), sp = span(), ds = dayStart(now);
    var from = Math.min(sp.from, ds - 2 * 864e5, now - 864e5 * 2);
    var wideFrom = v === 'ms' ? sp.from : Math.min(sp.from, ds - 3 * 864e5);
    var owner = S.cid;
    WS.history(owner, v === 'ms' ? sp.from : Math.min(wideFrom, ds - 3 * 864e5), now + 1).then(function (fr) {
      if (owner !== S.cid) return;
      if (fr.length < 2) { toast('快照不夠，沒辦法比較（至少要兩筆）'); return; }
      var ta, tb, la, lb;
      if (v === 'yt') { var ys = fr.filter(function (f) { return f.at >= ds - 864e5 && f.at < ds; }); var tds = fr.filter(function (f) { return f.at >= ds; }); if (!ys.length || !tds.length) { toast('昨天或今天沒有快照，請改用別的比較方式'); return; } ta = ys[ys.length - 1]; tb = tds[tds.length - 1]; la = '昨天'; lb = '今天'; }
      else if (v === 'ms') { var inR = fr.filter(function (f) { return f.at >= sp.from && f.at <= sp.to; }); if (inR.length < 2) { toast('這段期間的快照不夠'); return; } ta = inR[0]; tb = inR[inR.length - 1]; la = '開頭'; lb = '結尾'; }
      else if (v === 'ev') { var evs = WS.events(S.cid, 0, now); if (!evs.length) { toast('還沒有記錄過事件（聊天、稱讚、休息…）'); return; } var e = evs[evs.length - 1]; var before = fr.filter(function (f) { return f.at < e.at; }), after = fr.filter(function (f) { return f.at >= e.at; }); if (!before.length || !after.length) { toast('事件前後沒有快照可比'); return; } ta = before[before.length - 1]; tb = after[0]; la = '事件前'; lb = '事件後・' + IGX.archive.labelFor(null,e.text); }
      else { ta = nearest(fr, C.A); tb = nearest(fr, C.B); la = 'A'; lb = 'B'; }
      compare(ta, tb, la, lb, v === 'ab');
    });
  };
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function compare(a, b, la, lb, approx) {
    IGX.openSheet('<div class="ig-h">正在拍兩件作品…</div><p class="ig-note">用同一座展館、同一個視角各拍一張。</p>', '比較', true);
    var c = window.IG3D && window.IG3D.ctx(); if (!c) { IGX.closeSheet(); return; }
    var keepSnap = S.snap, keepAuto = c.state.auto, keepRy = c.state.ry, keepRx = c.state.rx, imgs = [];
    c.state.auto = false; c.state.ry = 0.45; c.state.rx = 0.18;
    var shoot = function (rec) {
      var s = Object.assign({}, keepSnap, { values: rec.v.slice(), at: rec.at, dir: rec.v.map(function () { return 'flat'; }) }); window.IG3D.update(s);
      return wait(1800).then(function () { var art = IGX.artCap(240, 300); if (!art || !art.getContext) return null; var cv = document.createElement('canvas'); cv.width = 240; cv.height = 300; var x = cv.getContext('2d'); IGX.paintBg(x, 240, 300); x.drawImage(art, 0, 0, 240, 300); return cv.toDataURL('image/jpeg', 0.8); });
    };
    shoot(a).then(function (i1) { imgs[0] = i1; return shoot(b); }).then(function (i2) {
      imgs[1] = i2; c.state.auto = keepAuto; c.state.ry = keepRy; c.state.rx = keepRx; window.IG3D.update(keepSnap);
      var va = a.v, vb = b.v, ca = colorOf(va), cb = colorOf(vb);
      var diffs = DEFS.map(function (d, i) { return { i: i, d: (vb[i] || 0) - (va[i] || 0) }; }).sort(function (x, y) { return Math.abs(y.d) - Math.abs(x.d); }).slice(0, 8);
      var st = vb[23] - va[23], ar = vb[22] - va[22], vl = vb[21] - va[21];
      var struct = [st >= 6 ? '排列更規律、對稱' : st <= -6 ? '排列更不規律、有位移' : '排列規律程度差不多', ar >= 6 ? '運動更快、更活躍' : ar <= -6 ? '運動更緩慢' : '運動速度差不多', vl >= 6 ? '展開幅度更大、色溫偏暖' : vl <= -6 ? '收斂一些、色溫偏冷' : '展開與色溫差不多'];
      var h = '<div class="ig-k">雙作品比較</div><div class="ig-h">' + esc(la) + ' ／ ' + esc(lb) + '</div>' +
        '<div class="igk-cmp">' + [[imgs[0], la, a, ca], [imgs[1], lb, b, cb]].map(function (p) { return '<figure><img src="' + p[0] + '" alt="' + esc(p[1]) + '的作品"><figcaption><b>' + esc(p[1]) + '</b><span>' + fmt(p[2].at) + '</span></figcaption></figure>'; }).join('') + '</div>' +
        (approx ? '<p class="ig-note">A、B 取最接近的存檔快照。</p>' : '') +
        '<div class="ig-box"><h4>數值差異（變化最大的八項）</h4><ul>' + diffs.map(function (x) { return '<li><span><i class="igk-dot" style="background:' + DEFS[x.i].c + '"></i>' + esc(DEFS[x.i].zh) + '</span><span style="font-family:var(--mono)">' + (va[x.i] / 100).toFixed(2) + ' → ' + (vb[x.i] / 100).toFixed(2) + '　' + (x.d > 0 ? '＋' : x.d < 0 ? '−' : '±') + Math.abs(x.d) + '</span></li>'; }).join('') + '</ul></div>' +
        '<div class="ig-box"><h4>色彩差異</h4><div class="igk-sw"><span style="background:' + ca.hex + '"></span><span>→</span><span style="background:' + cb.hex + '"></span><em>主色由「' + esc(DEFS[ca.top[0]].zh) + '」' + (ca.top[0] === cb.top[0] ? '維持' : '換成「' + esc(DEFS[cb.top[0]].zh) + '」') + '；愉悅度' + (vl > 0 ? '＋' : vl < 0 ? '−' : '±') + Math.abs(vl) + '</em></div></div>' +
        '<div class="ig-box"><h4>結構變化</h4><ul>' + struct.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul></div>' +
        '<p class="ig-note">' + esc(WS.NOTICE) + '</p><div class="igs-btns"><button class="ig-btn" data-g="close">關閉</button></div>';
      IGX.openSheet(h, '雙作品比較', true);
    }, function () { c.state.auto = keepAuto; IGX.closeSheet(); });
  }
  IGX.over.chron = openChron;
  IGX.chronicle = { openDock: openDock, closeDock: closeDock, valuesAt: valuesAt, compare: compare, state: function () { return D; }, C: C };
})();
