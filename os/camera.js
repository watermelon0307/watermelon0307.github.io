/* 相機（Camera.html）：取景、八種濾鏡、日期浮印、拍立得白框。
   拍好的照片存在這台裝置（跟聊天的圖片放在一起），左下角縮圖點開可以傳給 TA、發朋友圈、存到手機。
   打不開鏡頭（沒有權限、沒有相機、App 內的瀏覽器）時，也可以從裝置選一張照片來套濾鏡。 */
(function () {
  'use strict';
  var W = window.WOS || null;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var ROLL = 'warmth.camera.roll', PREF = 'warmth.camera.pref', MAX = 60;
  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 略過 */ } }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // ---------- 濾鏡 ----------
  // css：取景時疊在畫面上的近似效果；p：拍下來時逐點調色——曝光 ex、對比 ct、飽和 sat、褪色 fade、
  // 暗部／亮部色調 sh／hi（0.5 是不偏）與強度 tone、黑白 mono、顆粒 grain、暗角 vig、漏光 leak、拍立得白框 frame
  var F = [
    { id: 'none', n: '原色', sw: 'linear-gradient(135deg,#8FB8FF,#FFB3D9)', css: 'none', p: {} },
    { id: 'polaroid', n: '拍立得', sw: 'linear-gradient(135deg,#F6E2B8,#E9A88F)', css: 'sepia(.22) saturate(1.05) contrast(.92) brightness(1.06)', p: { ex: 1.05, ct: 0.9, sat: 0.95, fade: 0.08, sh: [0.52, 0.5, 0.44], hi: [0.54, 0.51, 0.45], tone: 0.35, vig: 0.25, grain: 0.03, frame: true } },
    { id: 'warm', n: '暖底片', sw: 'linear-gradient(135deg,#FFC98A,#C86B4A)', css: 'sepia(.3) saturate(1.15) contrast(1.05) hue-rotate(-6deg)', p: { ex: 1.02, ct: 1.06, sat: 1.1, fade: 0.05, sh: [0.46, 0.52, 0.47], hi: [0.56, 0.51, 0.44], tone: 0.6, vig: 0.32, grain: 0.06, leak: true } },
    { id: 'cool', n: '冷底片', sw: 'linear-gradient(135deg,#9FD3FF,#5B6FB8)', css: 'saturate(.85) contrast(1.02) hue-rotate(12deg) brightness(1.02)', p: { ct: 1.02, sat: 0.85, fade: 0.1, sh: [0.44, 0.48, 0.58], hi: [0.5, 0.52, 0.55], tone: 0.6, vig: 0.25, grain: 0.05 } },
    { id: 'mono', n: '黑白', sw: 'linear-gradient(135deg,#F4F4F4,#2A2A2A)', css: 'grayscale(1) contrast(1.15)', p: { mono: true, ex: 1.02, ct: 1.18, vig: 0.35, grain: 0.07 } },
    { id: 'ccd', n: 'CCD', sw: 'linear-gradient(135deg,#A8F0FF,#FF9FCF)', css: 'saturate(1.35) contrast(1.08) brightness(1.08)', p: { ex: 1.08, ct: 1.08, sat: 1.3, sh: [0.45, 0.5, 0.56], hi: [0.53, 0.5, 0.5], tone: 0.5, grain: 0.045, vig: 0.18 }, stamp: true },
    { id: 'neon', n: '夜城霓虹', sw: 'linear-gradient(135deg,#41E8FF,#FF6FD8)', css: 'saturate(1.4) contrast(1.15) hue-rotate(-12deg)', p: { ct: 1.15, sat: 1.35, sh: [0.4, 0.48, 0.64], hi: [0.62, 0.44, 0.56], tone: 1, vig: 0.3, grain: 0.03 } },
    { id: 'over', n: '日系過曝', sw: 'linear-gradient(135deg,#FFFFFF,#BFE3E8)', css: 'brightness(1.18) contrast(.86) saturate(.9)', p: { ex: 1.16, ct: 0.85, sat: 0.88, fade: 0.12, sh: [0.47, 0.51, 0.52], hi: [0.5, 0.51, 0.52], tone: 0.5, grain: 0.02 } }
  ];
  var FID = {}; F.forEach(function (f) { FID[f.id] = f; });

  // ---------- 狀態 ----------
  var pref = lsGet(PREF, {}) || {};
  var S = { f: FID[pref.f] ? pref.f : 'none', stamp: !!pref.stamp, facing: pref.facing === 'user' ? 'user' : 'environment', mirror: false, stream: null, starting: false, hidden: false, pic: null, busy: false, idx: 0 };
  var roll = (lsGet(ROLL, []) || []).filter(function (x) { return x && typeof x.url === 'string'; });
  var root = $('#camroot'), view = $('#cm-view'), video = $('#cm-video'), picEl = $('#cm-pic'), msg = $('#cm-msg');
  var shotBtn = $('#cm-shot'), thumb = $('#cm-thumb'), flipBtn = $('#cm-flip'), dateBtn = $('#cm-date');
  var review = $('#cm-review'), sheet = $('#cm-sheet'), toastEl = $('#cm-toast');

  // ---------- 後端 ----------
  function hostFetch(u, o) { try { if (W && W.host && W.host.fetch) return Promise.resolve(W.host.fetch(u, o)); } catch (e) { /* 略過 */ } return fetch(u, o); }
  function api(path, opt) { if (W && W.api) return W.api(path, opt || {}); return Promise.reject(new Error('請從 WARMTH 手機的主畫面打開相機')); }
  function upload(blob, name) {
    var FD = FormData;
    try { if (window.top && window.top.FormData) FD = window.top.FormData; } catch (e) { FD = FormData; }
    var fd = new FD(); fd.append('file', blob, name || 'photo.jpg');
    return hostFetch('/api/upload', { method: 'POST', body: fd }).then(function (r) {
      return r.text().then(function (t) { var d = null; try { d = JSON.parse(t); } catch (e) { d = null; } if (!r.ok || !d || !d.url) throw new Error((d && d.error) || '照片沒有存起來'); return d.url; });
    });
  }
  var media = {};   // /uploads/… → 這個畫面能顯示的網址
  function imgURL(u, then) {
    u = String(u || '');
    if (!u) return '';
    if (!/^\/uploads\//.test(u)) return u;
    var e = media[u];
    if (e && e.url) return e.url;
    if (!e) {
      media[u] = { url: '', wait: [] };
      hostFetch(u).then(function (r) { if (!r || !r.ok) throw new Error('x'); return r.blob(); }).then(function (b) {
        var m = media[u]; m.url = URL.createObjectURL(b); m.blob = b; var w = m.wait; m.wait = []; w.forEach(function (f) { try { f(m.url); } catch (er) { /* 略過 */ } });
      }, function () { media[u] = { url: '', fail: true, wait: [] }; });
    }
    if (then && media[u].wait) media[u].wait.push(then);
    return '';
  }
  function blobOf(u) {
    var e = media[u];
    if (e && e.blob) return Promise.resolve(e.blob);
    if (!/^\/uploads\//.test(u)) return fetch(u).then(function (r) { return r.blob(); });
    return hostFetch(u).then(function (r) { if (!r || !r.ok) throw new Error('找不到這張照片'); return r.blob(); });
  }
  function bgOf(el, u) {
    var x = imgURL(u, function (url) { el.style.backgroundImage = 'url("' + url + '")'; });
    if (x) el.style.backgroundImage = 'url("' + x + '")';
  }

  // ---------- 小提示 ----------
  var toastT = 0;
  function toast(t, act) {
    toastEl.innerHTML = esc(t) + (act ? '<button type="button">' + esc(act.n) + '</button>' : '');
    if (act) toastEl.querySelector('button').onclick = function () { toastEl.classList.remove('on'); act.go(); };
    toastEl.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, act ? 4200 : 2400);
  }

  // ---------- 取景 ----------
  var ICON = {
    cam: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 11h11v9h-11zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>'
  };
  function showMsg(kind, err) {
    var h = '';
    if (kind === 'loading') h = '<i class="cm-spin" aria-hidden="true"></i><span>打開相機中…</span>';
    else if (kind === 'denied') h = '<span class="cm-big">' + ICON.lock + '</span><b>沒有相機權限</b><span>瀏覽器問要不要用相機時選「允許」。已經選了不允許的話：iPhone 到「設定 → App → Safari → 相機」改成「詢問」或「允許」，再按「再試一次」。</span><span style="display:flex;gap:8px"><button type="button" class="cm-btn" data-m="retry">再試一次</button><button type="button" class="cm-btn soft" data-m="pick">選一張照片</button></span>';
    else if (kind === 'nocam') h = '<span class="cm-big">' + ICON.cam + '</span><b>找不到相機</b><span>這台裝置或這個瀏覽器打不開鏡頭（App 內的瀏覽器常常不行）。可以從裝置選一張照片來套濾鏡。</span><button type="button" class="cm-btn" data-m="pick">選一張照片</button>';
    else h = '<span class="cm-big">' + ICON.cam + '</span><b>相機打不開</b><span>' + esc(err && err.message ? err.message : '可能有別的 App 正在用鏡頭') + '</span><span style="display:flex;gap:8px"><button type="button" class="cm-btn" data-m="retry">再試一次</button><button type="button" class="cm-btn soft" data-m="pick">選一張照片</button></span>';
    msg.innerHTML = h;
    msg.classList.add('on');
    shotBtn.disabled = kind !== 'loading' ? !S.pic : true;
  }
  function hideMsg() { msg.classList.remove('on'); msg.innerHTML = ''; shotBtn.disabled = false; }
  msg.addEventListener('click', function (e) {
    var b = e.target.closest('[data-m]');
    if (!b) return;
    if (b.getAttribute('data-m') === 'retry') start();
    else $('#cm-file').click();
  });
  function live() { return !!(S.stream && video.readyState >= 2 && video.videoWidth); }
  function stop() {
    if (S.stream) { S.stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { /* 略過 */ } }); S.stream = null; }
    try { video.srcObject = null; } catch (e) { /* 略過 */ }
  }
  function start() {
    if (S.hidden || S.pic) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { showMsg('nocam'); return; }
    if (S.starting) return;
    S.starting = true;
    stop();
    showMsg('loading');
    var want = S.facing;
    var tries = [
      { audio: false, video: { facingMode: { ideal: want }, width: { ideal: 1920 }, height: { ideal: 1440 } } },
      { audio: false, video: { facingMode: want } },
      { audio: false, video: true }
    ];
    var attempt = function (i) {
      return navigator.mediaDevices.getUserMedia(tries[i]).catch(function (e) {
        if (i < tries.length - 1 && e && (e.name === 'OverconstrainedError' || e.name === 'NotReadableError' || e.name === 'AbortError')) return attempt(i + 1);
        throw e;
      });
    };
    attempt(0).then(function (st) {
      S.starting = false;
      if (S.hidden || S.pic) { st.getTracks().forEach(function (t) { t.stop(); }); return; }
      S.stream = st;
      var tr = st.getVideoTracks()[0], set = tr && tr.getSettings ? tr.getSettings() : {};
      S.mirror = set.facingMode ? set.facingMode === 'user' : want === 'user';
      video.classList.toggle('mirror', S.mirror);
      video.srcObject = st;
      var go = function () { if (video.videoWidth) hideMsg(); };
      video.onloadeddata = go; video.onplaying = go;
      var p = video.play(); if (p && p.catch) p.catch(function () { /* 靜音的取景可以自己播；播不了也會在下一次點擊時再試 */ });
      setTimeout(go, 800);
    }, function (e) {
      S.starting = false;
      var n = e && e.name;
      showMsg(n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError' ? 'denied' : (n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError' ? 'nocam' : 'error'), e);
    });
  }
  // iPhone：沒有使用者點擊時取景偶爾不會開始播放，點一下畫面就接上
  view.addEventListener('click', function () { if (S.stream && video.paused) { var p = video.play(); if (p && p.catch) p.catch(function () {}); } });

  // ---------- 濾鏡列 ----------
  function paintFilters() {
    var box = $('#cm-filters');
    box.innerHTML = F.map(function (f) {
      return '<button type="button" class="cm-f" role="radio" data-f="' + f.id + '" aria-checked="' + (f.id === S.f) + '"><i style="background:' + f.sw + '"></i>' + esc(f.n) + '</button>';
    }).join('');
  }
  function applyFilter() {
    var f = FID[S.f] || F[0];
    video.style.filter = f.css === 'none' ? '' : f.css;
    picEl.style.filter = f.css === 'none' ? '' : f.css;
    view.classList.toggle('vig', !!f.p.vig);
    view.classList.toggle('leak', !!f.p.leak);
    view.classList.toggle('stamp', S.stamp);
    $('#cm-fname').textContent = f.n + (S.stamp ? ' · 日期' : '');
    dateBtn.setAttribute('aria-pressed', String(S.stamp));
    $('#cm-stamp').textContent = stampText(new Date());
    Array.prototype.forEach.call(document.querySelectorAll('.cm-f'), function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-f') === S.f)); });
  }
  function savePref() { lsSet(PREF, { f: S.f, stamp: S.stamp, facing: S.facing }); }
  $('#cm-filters').addEventListener('click', function (e) {
    var b = e.target.closest('[data-f]');
    if (!b) return;
    var f = FID[b.getAttribute('data-f')];
    if (!f) return;
    S.f = f.id;
    if (f.stamp && !pref.stampSet) S.stamp = true;   // CCD 配日期浮印（自己關過就不再自動打開）
    applyFilter(); savePref();
    try { b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } catch (er) { /* 略過 */ }
  });
  dateBtn.addEventListener('click', function () {
    S.stamp = !S.stamp; pref.stampSet = true;
    applyFilter(); lsSet(PREF, { f: S.f, stamp: S.stamp, facing: S.facing, stampSet: true });
    toast(S.stamp ? '日期浮印：開' : '日期浮印：關');
  });
  flipBtn.addEventListener('click', function () {
    if (S.pic) { S.pic = null; picEl.hidden = true; picEl.removeAttribute('src'); flipBtn.setAttribute('aria-label', '切換前後鏡頭'); start(); return; }
    S.facing = S.facing === 'user' ? 'environment' : 'user';
    savePref(); start();
  });
  $('#cm-back').addEventListener('click', function () { if (W && W.back) W.back(); else history.back(); });

  // ---------- 拍照 ----------
  function stampText(d) { return "'" + String(d.getFullYear()).slice(2) + ' ' + pad(d.getMonth() + 1) + ' ' + pad(d.getDate()); }
  function grade(x, w, h, p) {
    var has = p.mono || p.ex || p.ct || p.sat != null || p.fade || p.tone || p.grain;
    if (!has) return;
    var img;
    try { img = x.getImageData(0, 0, w, h); } catch (e) { return; }
    var d = img.data, ex = p.ex || 1, ct = p.ct || 1, sat = p.sat == null ? 1 : p.sat, fade = p.fade || 0, tone = p.tone || 0, grain = (p.grain || 0) * 255;
    var sh = p.sh || [0.5, 0.5, 0.5], hi = p.hi || [0.5, 0.5, 0.5];
    var lut = new Float32Array(256);
    for (var i = 0; i < 256; i++) lut[i] = (i / 255 * ex - 0.5) * ct + 0.5;   // 曝光＋對比先做成查表
    var sr = (sh[0] - 0.5) * tone, sg = (sh[1] - 0.5) * tone, sb = (sh[2] - 0.5) * tone, hr = (hi[0] - 0.5) * tone, hg = (hi[1] - 0.5) * tone, hb = (hi[2] - 0.5) * tone;
    var mono = !!p.mono, f1 = 1 - fade;
    for (var k = 0; k < d.length; k += 4) {
      var r = lut[d[k]], g = lut[d[k + 1]], b = lut[d[k + 2]];
      var l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (mono) { r = l; g = l; b = l; } else if (sat !== 1) { r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat; }
      if (tone) { var s1 = 1 - l; r += sr * s1 + hr * l; g += sg * s1 + hg * l; b += sb * s1 + hb * l; }
      if (fade) { r = fade + r * f1; g = fade + g * f1; b = fade + b * f1; }
      var n = grain ? (Math.random() - 0.5) * grain : 0;
      d[k] = r * 255 + n; d[k + 1] = g * 255 + n; d[k + 2] = b * 255 + n;   // 超出 0–255 會自己夾住
    }
    x.putImageData(img, 0, 0);
  }
  function vignette(x, w, h, a) {
    var g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.36, w / 2, h / 2, Math.sqrt(w * w + h * h) / 2);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,' + a + ')');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  }
  function leak(x, w, h) {
    x.save(); x.globalCompositeOperation = 'screen';
    var g = x.createRadialGradient(w, 0, 0, w, 0, w * 0.75); g.addColorStop(0, 'rgba(255,120,60,.5)'); g.addColorStop(1, 'rgba(255,120,60,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    var g2 = x.createRadialGradient(0, h, 0, 0, h, w * 0.6); g2.addColorStop(0, 'rgba(255,80,140,.22)'); g2.addColorStop(1, 'rgba(255,80,140,0)');
    x.fillStyle = g2; x.fillRect(0, 0, w, h);
    x.restore();
  }
  function drawStamp(x, w, h, t) {
    var fs = Math.round(w * 0.052), px = w - w * 0.05, py = h - w * 0.05;
    x.save(); x.font = '700 ' + fs + 'px "Courier New", ui-monospace, monospace'; x.textAlign = 'right'; x.textBaseline = 'alphabetic';
    x.shadowColor = 'rgba(255,120,30,.95)'; x.shadowBlur = fs * 0.4; x.fillStyle = '#FFA043'; x.fillText(t, px, py);
    x.shadowBlur = 0; x.fillStyle = 'rgba(255,228,196,.5)'; x.fillText(t, px, py);
    x.restore();
  }
  function polaroid(c, when) {
    var w = c.width, h = c.height, m = Math.round(w * 0.055), mb = Math.round(w * 0.22);
    var o = document.createElement('canvas'); o.width = w + m * 2; o.height = h + m + mb;
    var x = o.getContext('2d');
    var g = x.createLinearGradient(0, 0, 0, o.height); g.addColorStop(0, '#FBF8F1'); g.addColorStop(1, '#EFE9DD');
    x.fillStyle = g; x.fillRect(0, 0, o.width, o.height);
    x.drawImage(c, m, m);
    x.strokeStyle = 'rgba(0,0,0,.08)'; x.lineWidth = 2; x.strokeRect(m - 1, m - 1, w + 2, h + 2);
    x.font = 'italic 400 ' + Math.round(w * 0.042) + 'px Georgia, "Songti TC", serif'; x.fillStyle = 'rgba(70,60,50,.55)'; x.textAlign = 'right';
    x.fillText(when.getFullYear() + '.' + pad(when.getMonth() + 1) + '.' + pad(when.getDate()), o.width - m * 1.4, h + m + mb * 0.62);
    return o;
  }
  function flash() { var f = $('#cm-flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { /* 略過 */ } }
  function shoot() {
    if (S.busy) return;
    var src = S.pic ? picEl : (live() ? video : null);
    if (!src) { if (!S.stream) start(); toast('相機還沒準備好'); return; }
    var sw = src.videoWidth || src.naturalWidth, sh = src.videoHeight || src.naturalHeight;
    if (!sw || !sh) { toast('相機還沒準備好'); return; }
    S.busy = true; shotBtn.disabled = true;
    flash();
    var vr = view.getBoundingClientRect(), aspect = vr.width && vr.height ? vr.width / vr.height : 0.75;   // 畫面上看到的範圍就是拍下來的範圍
    var cw, ch;
    if (sw / sh > aspect) { ch = sh; cw = sh * aspect; } else { cw = sw; ch = sw / aspect; }
    var sx = (sw - cw) / 2, sy = (sh - ch) / 2, k = Math.min(1, 1080 / cw), ow = Math.round(cw * k), oh = Math.round(ch * k);
    var c = document.createElement('canvas'); c.width = ow; c.height = oh;
    var x = c.getContext('2d', { willReadFrequently: true });
    if (S.mirror && !S.pic) { x.translate(ow, 0); x.scale(-1, 1); }
    x.drawImage(src, sx, sy, cw, ch, 0, 0, ow, oh);
    x.setTransform(1, 0, 0, 1, 0, 0);
    var f = FID[S.f] || F[0], when = new Date(), stampOn = S.stamp;
    setTimeout(function () {   // 先讓閃光畫出來
      try {
        grade(x, ow, oh, f.p);
        if (f.p.leak) leak(x, ow, oh);
        if (f.p.vig) vignette(x, ow, oh, f.p.vig);
        if (stampOn) drawStamp(x, ow, oh, stampText(when));
      } catch (e) { /* 調色失敗就存原圖 */ }
      var out = f.p.frame ? polaroid(c, when) : c;
      out.toBlob(function (blob) {
        if (!blob) { done(); toast('拍照沒有成功，再試一次'); return; }
        keep(blob, f.id, when).then(done, function (e) { done(); toast(e && e.message ? e.message : '照片沒有存起來'); });
      }, 'image/jpeg', 0.9);
    }, 40);
    function done() { S.busy = false; shotBtn.disabled = false; }
  }
  function keep(blob, fid, when) {
    var local = URL.createObjectURL(blob);
    return upload(blob, 'photo-' + when.getTime() + '.jpg').then(function (u) {
      media[u] = { url: local, blob: blob, wait: [] };
      roll.unshift({ url: u, at: when.getTime(), f: fid });
      if (roll.length > MAX) roll.length = MAX;
      lsSet(ROLL, roll);
      paintThumb(true);
    }, function (e) {
      // 沒有後端（單獨打開這個頁面）：先留在這次的畫面裡
      var u = 'local:' + when.getTime();
      media[u] = { url: local, blob: blob, wait: [] };
      roll.unshift({ url: u, at: when.getTime(), f: fid, temp: true });
      paintThumb(true);
      if (!(W && W.live)) toast('從主畫面打開相機，照片才會存起來');
      else throw e;
    });
  }
  function shotURL(s, then) { if (/^local:/.test(s.url)) return (media[s.url] || {}).url || ''; return imgURL(s.url, then); }
  function paintThumb(pop) {
    var s = roll[0];
    thumb.disabled = !s;
    thumb.setAttribute('aria-label', s ? '看拍好的照片（' + roll.length + ' 張）' : '還沒有拍照');
    thumb.style.backgroundImage = '';
    if (s) { var u = shotURL(s, function (url) { thumb.style.backgroundImage = 'url("' + url + '")'; }); if (u) thumb.style.backgroundImage = 'url("' + u + '")'; }
    if (pop) { thumb.classList.remove('pop'); void thumb.offsetWidth; thumb.classList.add('pop'); }
  }
  shotBtn.addEventListener('click', shoot);
  document.addEventListener('keydown', function (e) {
    if ((e.key === ' ' || e.key === 'Enter') && e.target === document.body && review.hidden && sheet.hidden) { e.preventDefault(); shoot(); }
    if (e.key === 'Escape') { if (!sheet.hidden) closeSheet(); else if (!review.hidden) closeReview(); }
  });

  // ---------- 從裝置選照片 ----------
  // 先交給最上層的 os/see.js 轉成 JPEG（拿掉 EXIF、認得 HEIC；這台解不開就講真話），再套濾鏡
  function seeLib() {
    var T = window;
    try { if (window.top && window.top.document) T = window.top; } catch (e) { T = window; }
    if (T.WarmthSee) return Promise.resolve(T.WarmthSee);
    if (T.__wsLoad) return T.__wsLoad;
    T.__wsLoad = new Promise(function (res) {
      try {
        var s = T.document.createElement('script');
        s.src = new URL('see.js', location.href).href;
        s.onload = function () { res(T.WarmthSee || null); };
        s.onerror = function () { T.__wsLoad = null; res(null); };
        T.document.head.appendChild(s);
      } catch (e) { T.__wsLoad = null; res(null); }
    });
    return T.__wsLoad;
  }
  $('#cm-file').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f || (f.type && !/^image\//.test(f.type))) return;   // HEIC 有時候 type 是空的，交給轉檔判斷
    stop();
    seeLib().then(function (Sx) { return Sx ? Sx.prep(f, { purpose: 'doc' }) : { ok: true, blob: f }; }).then(function (r) {
      if (!r || !r.ok) { toast((r && r.text) || '這張照片打不開'); if (!S.pic && !S.hidden) start(); return; }
      var url = URL.createObjectURL(r.blob);
      picEl.onload = function () { S.pic = url; picEl.hidden = false; hideMsg(); flipBtn.setAttribute('aria-label', '回到相機'); toast('選好了：挑個濾鏡，按快門套用'); };
      picEl.onerror = function () { toast('這張照片打不開'); };
      picEl.src = url;
    });
  });

  // ---------- 看照片 ----------
  function when(t) { var d = new Date(t); return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function paintReview() {
    var s = roll[S.idx];
    if (!s) { closeReview(); return; }
    $('#cm-rwhen').textContent = when(s.at);
    $('#cm-rcount').textContent = (S.idx + 1) + ' / ' + roll.length + ((FID[s.f] && s.f !== 'none') ? ' · ' + FID[s.f].n : '');
    var img = $('#cm-img'), u = shotURL(s, function (url) { if (roll[S.idx] === s) img.src = url; });
    if (u) img.src = u; else img.removeAttribute('src');
    img.alt = '拍好的照片，' + when(s.at);
    var strip = $('#cm-strip');
    strip.innerHTML = roll.map(function (r, i) { return '<button type="button" data-i="' + i + '" aria-label="第 ' + (i + 1) + ' 張" aria-current="' + (i === S.idx) + '"></button>'; }).join('');
    Array.prototype.forEach.call(strip.children, function (b, i) { var x = shotURL(roll[i], function (url) { b.style.backgroundImage = 'url("' + url + '")'; }); if (x) b.style.backgroundImage = 'url("' + x + '")'; });
    var cur = strip.children[S.idx]; if (cur) try { cur.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) { /* 略過 */ }
  }
  function openReview(i) {
    if (!roll.length) return;
    S.idx = Math.max(0, Math.min(roll.length - 1, i || 0));
    review.hidden = false; paintReview();
    requestAnimationFrame(function () { review.classList.add('on'); });
    stop();   // 看照片時先關鏡頭（省電、相機燈熄掉）
  }
  function closeReview() { review.classList.remove('on'); setTimeout(function () { review.hidden = true; }, 240); paintThumb(); if (!S.pic && !S.hidden) start(); }
  thumb.addEventListener('click', function () { openReview(0); });
  review.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a],[data-i]');
    if (!b) return;
    if (b.hasAttribute('data-i')) { S.idx = Number(b.getAttribute('data-i')) || 0; paintReview(); return; }
    var a = b.getAttribute('data-a'), s = roll[S.idx];
    if (a === 'close') closeReview();
    else if (!s) return;
    else if (a === 'del') {
      roll.splice(S.idx, 1); lsSet(ROLL, roll.filter(function (r) { return !r.temp; }));
      toast('刪掉了');
      if (!roll.length) closeReview(); else { S.idx = Math.min(S.idx, roll.length - 1); paintReview(); }
    }
    else if (a === 'send') sendSheet(s);
    else if (a === 'post') toMoments(s);
    else if (a === 'save') saveShot(s);
  });
  // 左右滑換張
  (function () {
    var x0 = 0, y0 = 0, on = false, ph = $('.cm-photo');
    ph.addEventListener('pointerdown', function (e) { x0 = e.clientX; y0 = e.clientY; on = true; });
    ph.addEventListener('pointerup', function (e) {
      if (!on) return; on = false;
      var dx = e.clientX - x0, dy = e.clientY - y0;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) { var n = S.idx + (dx < 0 ? 1 : -1); if (n >= 0 && n < roll.length) { S.idx = n; paintReview(); } }
    });
    ph.addEventListener('pointercancel', function () { on = false; });
  })();

  // ---------- 下方面板 ----------
  function openSheet(html) {
    sheet.innerHTML = '<div class="in"><div class="grab" aria-hidden="true"></div>' + html + '</div>';
    sheet.hidden = false;
    requestAnimationFrame(function () { sheet.classList.add('on'); });
  }
  function closeSheet() { sheet.classList.remove('on'); setTimeout(function () { sheet.hidden = true; sheet.innerHTML = ''; }, 260); }
  sheet.addEventListener('click', function (e) { if (e.target === sheet) closeSheet(); });
  function needServer(s) {
    if (/^local:/.test(s.url) || !(W && W.live)) { toast('從 WARMTH 主畫面打開相機才能傳出去'); return true; }
    return false;
  }
  function sendSheet(s) {
    if (needServer(s)) return;
    openSheet('<h2 id="cm-sh-title">傳給誰</h2><p>照片會出現在你們的聊天裡，TA 看得到照片時會回你。</p>' +
      '<label class="cm-say"><span class="sr">想說的話</span><input id="cm-say" maxlength="300" autocomplete="off" enterkeyhint="done" placeholder="想說的話（可以不填）"></label>' +
      '<div class="cm-who" id="cm-who"><span style="grid-column:1/-1;color:#A3B0D4;font-size:13px">讀取聊天…</span></div>');
    // 鍵盤的「完成」：收起鍵盤，接著點下面的頭像傳出去（還沒選人，所以不叫「傳送」）
    var say0 = $('#cm-say');
    if (say0) say0.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); say0.blur(); } });
    Promise.all([api('/api/conversations'), api('/api/characters').catch(function () { return []; })]).then(function (rs) {
      var conv = (rs[0] || []).filter(function (c) { return c && c.type === 'direct' && c.members && c.members.length; });
      var chars = {}; (rs[1] || []).forEach(function (c) { if (c && c.id) chars[c.id] = c; });
      var box = $('#cm-who');
      if (!box) return;
      if (!conv.length) { box.innerHTML = '<span style="grid-column:1/-1;color:#A3B0D4;font-size:13px">還沒有可以聊天的角色。先到「角色創建」做一個吧。</span>'; return; }
      box.innerHTML = conv.map(function (c) {
        var ch = chars[c.members[0]] || {}, nm = c.settings && c.settings.branchOf ? (ch.name || '角色') + ' · ' + c.title : c.title || ch.name || '角色';
        return '<button type="button" data-c="' + esc(c.id) + '" data-n="' + esc(nm) + '"><i class="cm-av" data-av="' + esc(ch.avatar || '') + '">' + esc(String(nm).slice(0, 1)) + '</i><span>' + esc(nm) + '</span></button>';
      }).join('');
      Array.prototype.forEach.call(box.querySelectorAll('[data-av]'), function (el) {
        var a = el.getAttribute('data-av');
        if (!a || /^data:|^https?:|^\/(avatars|uploads)\//.test(a) === false) return;
        var put = function (u) { el.style.backgroundImage = 'url("' + u + '")'; el.classList.add('img'); };
        var u = imgURL(a, put); if (u) put(u);
      });
      box.addEventListener('click', function (e) {
        var b = e.target.closest('[data-c]');
        if (!b || b.disabled) return;
        b.disabled = true;
        var id = b.getAttribute('data-c'), nm = b.getAttribute('data-n'), say = String(($('#cm-say') || {}).value || '').trim().slice(0, 300);
        api('/api/conversations/' + encodeURIComponent(id) + '/messages', { method: 'POST', body: { image: s.url, text: say } }).then(function () {
          closeSheet();
          toast('傳給「' + nm + '」了', { n: '去聊天', go: function () { W.conversationIntent.send(id); if (W && W.go) W.go('Main'); } });
        }, function (er) { b.disabled = false; toast(er && er.message ? er.message : '沒有傳出去，再試一次'); });
      });
    }, function (er) { var box = $('#cm-who'); if (box) box.innerHTML = '<span style="grid-column:1/-1;color:#FFC98A;font-size:13px">' + esc(er && er.message ? er.message : '讀不到聊天') + '</span>'; });
  }
  // 發朋友圈：交給朋友圈自己的發文框（照片已經放好，可以寫字、選誰看得到再發表）
  function shrinkData(blob, max, q) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(blob), im = new Image();
      im.onload = function () {
        try {
          var k = Math.min(1, max / Math.max(im.naturalWidth || 1, im.naturalHeight || 1)), c = document.createElement('canvas');
          c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', q));
        } catch (e) { rej(e); }
      };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('這張照片讀不出來')); };
      im.src = u;
    });
  }
  function toMoments(s) {
    if (!(W && W.live)) { toast('從 WARMTH 主畫面打開相機才能發朋友圈'); return; }
    blobOf(s.url).then(function (blob) { return shrinkData(blob, 1000, 0.84); }).then(function (d) {
      try { sessionStorage.setItem('warmth.moments.compose', JSON.stringify({ imgs: [d], t: Date.now() })); } catch (e) { toast('照片太大，放不進朋友圈'); return; }
      W.go('Moments');
    }, function (e) { toast(e && e.message ? e.message : '這張照片讀不出來'); });
  }
  function saveShot(s) {
    blobOf(s.url).then(function (blob) {
      var d = new Date(s.at), name = 'warmth-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()) + '.jpg';
      var file = null; try { file = new File([blob], name, { type: 'image/jpeg' }); } catch (e) { file = null; }
      if (file && navigator.canShare && navigator.share) {
        var ok = false; try { ok = navigator.canShare({ files: [file] }); } catch (e) { ok = false; }
        if (ok) { navigator.share({ files: [file] }).catch(function (e) { if (!e || e.name !== 'AbortError') download(blob, name); }); return; }
      }
      download(blob, name);
    }, function (e) { toast(e && e.message ? e.message : '找不到這張照片'); });
  }
  function download(blob, name) {
    var a = document.createElement('a'), u = URL.createObjectURL(blob);
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    toast('照片下載好了');
  }

  // ---------- 收到背景就關鏡頭（相機燈熄掉），回來再打開 ----------
  function hide() { S.hidden = true; stop(); }
  function show() { if (!S.hidden) return; S.hidden = false; if (!S.pic && review.hidden) start(); }
  document.addEventListener('wos:hidden', hide);
  document.addEventListener('wos:shown', show);
  document.addEventListener('visibilitychange', function () { if (document.hidden) hide(); else show(); });
  window.addEventListener('pagehide', stop);
  // 被別的 App 蓋住（例如按了「去聊天」）也先關鏡頭，回到相機再打開
  setInterval(function () {
    var top = 'Camera';
    try { if (W && W.host && !W.nested) top = W.host.current; } catch (e) { top = 'Camera'; }
    if (top !== 'Camera') hide(); else if (!document.hidden) show();
  }, 1000);

  paintFilters(); applyFilter(); paintThumb(false);
  start();
  window.__camera = { S: S, roll: roll, shoot: shoot, F: F };   // 測試用
})();
