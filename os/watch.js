/* 一起看 WATCH TOGETHER
 * 貼上影片連結（YouTube、bilibili、直接的影片網址）或選手機裡的影片，和角色一起看、邊看邊聊。
 * 聊天走真的對話（同一個聊天室、同一份記憶）：你說的話是一般訊息；播放中安靜一段時間，
 * 會用 watch_tick 讓 TA 自然地開口；開始／看完各記一筆（watch_start／watch_end）。
 * TA 看不到串流影片的畫面——只知道片名、你的描述和你說的話；手機裡的影片可以「截一張給 TA 看」（模型支援看圖時 TA 真的看得到那一幕）。
 * 本機：warmth.watch.hist（最近看過的，最多 12 筆）、sessionStorage warmth.watch.char（和誰一起看）。
 */
(function () {
  'use strict';
  var W = window.WOS;
  var root = document.getElementById('wtroot');
  var view = document.getElementById('wtview');
  var sheetWrap = document.getElementById('wtsheet');
  var toastEl = document.getElementById('wttoast');
  var S = { chars: [], ch: null, conv: null, room: null, mock: false, voice: true };
  try { S.voice = localStorage.getItem('warmth.watch.voice') !== 'off'; } catch (e) { /* 略過 */ }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mmss(t) { t = Math.max(0, Math.floor(t || 0)); var h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s; }
  var tT = null;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 2600); }
  function av(c) { var a = (c && c.avatar) || ''; return a.charAt(0) === '/' ? '..' + a : a; }
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; }
  function hist() { try { return JSON.parse(localStorage.getItem('warmth.watch.hist') || '[]') || []; } catch (e) { return []; } }
  function saveHist(it) { var h = hist().filter(function (x) { return x.url !== it.url || !it.url; }); h.unshift(it); try { localStorage.setItem('warmth.watch.hist', JSON.stringify(h.slice(0, 12))); } catch (e) { /* 略過 */ } }

  // ---------- 解析連結 ----------
  function parse(url) {
    url = String(url || '').trim();
    var m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/);
    if (m) { var st = (url.match(/[?&]t=(\d+)/) || [])[1]; return { kind: 'yt', id: m[1], url: url, start: st ? +st : 0, thumb: 'https://i.ytimg.com/vi/' + m[1] + '/mqdefault.jpg' }; }
    m = url.match(/bilibili\.com\/video\/(BV[\w]+)/i);
    if (m) return { kind: 'bili', id: m[1], url: url };
    if (/^https?:\/\/\S+\.(mp4|webm|ogg|ogv|mov|m4v)(\?\S*)?$/i.test(url)) return { kind: 'video', src: url, url: url };
    if (/^https?:\/\/\S+$/i.test(url)) return { kind: 'ext', url: url };
    return null;
  }
  function ytTitle(id) {
    var ctl = window.AbortController ? new AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, 4000);
    return fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id), ctl ? { signal: ctl.signal } : {})
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { clearTimeout(t); return d && d.title ? d.title : ''; }, function () { clearTimeout(t); return ''; });
  }

  // ---------- 準備畫面 ----------
  var pickedFile = null;
  function setup() {
    stopRoom();
    var h = '<div class="wt-setup"><div class="wt-hero"><h1>Watch it <i>together</i>.</h1><p>貼上影片連結，或選一部手機裡的影片，和 ' + esc(S.ch ? S.ch.name : 'TA') + ' 一起看、邊看邊聊。TA 會在你說話時回你，安靜太久也會自己開口。</p></div>';
    h += '<label class="wt-field"><span>LINK · 影片連結</span><input id="wturl" type="url" inputmode="url" placeholder="YouTube、bilibili 或 .mp4 影片網址" autocomplete="off"></label>';
    h += '<div class="wt-or">或</div><button class="wt-file" data-w="file">' + svg('<path d="M4 6.5h16v11H4zM10 9.5v5l4.5-2.5z"/>') + '<span id="wtfilen">選手機裡的影片</span></button><input id="wtfile" type="file" accept="video/*" hidden>';
    h += '<label class="wt-field"><span>TITLE · 片名（可以不填）</span><input id="wttitle" maxlength="80" placeholder="YouTube 會自動抓片名"></label>';
    h += '<label class="wt-field"><span>NOTE · 想先跟 TA 說的話</span><textarea id="wtnote" maxlength="160" placeholder="例如：這是我最近很喜歡的樂團現場，第二首超好聽"></textarea></label>';
    h += '<button class="wt-go" data-w="start">' + svg('<path d="M8 5.5v13l10.5-6.5z"/>') + '開始一起看</button>';
    h += '<p class="wt-note">TA 看不到串流影片的畫面，只能從片名、你的描述和你說的話一起聊；手機裡的影片可以「截一張給 TA 看」，用的 AI 模型會看圖時，TA 就真的看得到那一幕。' + (S.mock ? '<br>現在是示範模式（還沒設定 AI），TA 的回覆會比較簡單。' : '') + '</p>';
    var hs = hist();
    if (hs.length) h += '<div class="wt-hist"><h3>Recently</h3>' + hs.map(function (x, i) { return '<button class="wt-hi" data-w="again" data-i="' + i + '"><span class="th" style="' + (x.thumb ? 'background-image:url(' + esc(x.thumb) + ')' : '') + '">' + (x.thumb ? '' : svg('<path d="M8 5.5v13l10.5-6.5z"/>')) + '</span><span><b>' + esc(x.title || x.url || '影片') + '</b><small>和 ' + esc(x.who || '') + ' · ' + new Date(x.at).toLocaleDateString() + '</small></span></button>'; }).join('') + '</div>';
    h += '</div>';
    view.innerHTML = h;
    var fi = document.getElementById('wtfile');
    fi.addEventListener('change', function () { pickedFile = fi.files && fi.files[0] || null; document.getElementById('wtfilen').textContent = pickedFile ? pickedFile.name : '選手機裡的影片'; if (pickedFile && !document.getElementById('wttitle').value) document.getElementById('wttitle').value = pickedFile.name.replace(/\.[^.]+$/, ''); });
  }

  // ---------- 放映廳 ----------
  function startRoom(src, title, note) {
    var R = S.room = { src: src, title: title || '這部影片', note: note || '', t: 0, playing: false, since: Date.now(), lastTalk: Date.now(), nextGap: gap(), pending: false, msgs: {}, extClock: null, spoke: 0 };
    var scr = '';
    if (src.kind === 'yt') scr = '<iframe id="wtfr" src="https://www.youtube-nocookie.com/embed/' + esc(src.id) + '?enablejsapi=1&playsinline=1&rel=0' + (src.start ? '&start=' + src.start : '') + '&origin=' + encodeURIComponent(location.origin) + '" title="' + esc(R.title) + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>';
    else if (src.kind === 'bili') scr = '<iframe id="wtfr" src="https://player.bilibili.com/player.html?bvid=' + esc(src.id) + '&autoplay=0&high_quality=1" title="' + esc(R.title) + '" allow="autoplay; fullscreen" allowfullscreen></iframe>';
    else if (src.kind === 'video' || src.kind === 'file') scr = '<video id="wtvid" src="' + esc(src.src) + '" controls playsinline preload="metadata"' + (src.kind === 'video' ? ' crossorigin="anonymous"' : '') + '></video>';
    else scr = '<div class="wt-ext">' + svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5"/>') + '<b>這個網站不能放進來播</b><p>請在別的地方打開影片，這裡負責一起聊。<br>開始播放時按下面的「播放中」，TA 就知道你們看到哪了。</p></div>';
    var manual = src.kind === 'bili' || src.kind === 'ext';
    var h = '<div class="wt-screen">' + scr + '</div>' +
      '<div class="wt-bar"><span class="tt"><b>' + esc(R.title) + '</b><small><i class="wt-live" id="wtlive"></i><span id="wtclock">0:00</span> · <span id="wtstate">還沒開始</span></small></span>' +
      (manual ? '<button class="wt-chip" data-w="manual" id="wtman">' + svg('<path d="M8 5.5v13l10.5-6.5z"/>') + '播放中</button>' : '') +
      '<button class="wt-chip' + (S.voice ? ' on' : '') + '" data-w="voice" aria-pressed="' + S.voice + '" aria-label="TA 的聲音">' + svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6"/>') + '</button>' +
      '<button class="wt-chip" data-w="end">看完了</button></div>' +
      '<div class="wt-feed" id="wtfeed" aria-live="polite"><div class="wt-sys">和 ' + esc(S.ch.name) + ' 一起看《' + esc(R.title) + '》</div></div>' +
      '<div class="wt-input">' + (src.kind === 'file' ? '<button class="wt-mini" data-w="shot" aria-label="截一張給 TA 看">' + svg('<path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"/>') + '</button>' : '') +
      (SR ? '<button class="wt-mini" data-w="mic" id="wtmic" aria-label="用說的">' + svg('<path d="M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v3.5"/>') + '</button>' : '') +
      '<input id="wtin" maxlength="300" placeholder="邊看邊聊…" autocomplete="off" enterkeyhint="send"><button class="wt-send" data-w="send" aria-label="送出">' + svg('<path d="M4 12l16-7-6 16-2.5-6.5z"/>') + '</button></div>';
    view.innerHTML = h;
    document.getElementById('wtin').addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); sendText(); } });
    if (src.kind === 'yt') {
      var fr = document.getElementById('wtfr');
      fr.addEventListener('load', function () { try { fr.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'wt', channel: 'widget' }), '*'); } catch (e) { /* 略過 */ } });
    }
    var vid = document.getElementById('wtvid');
    if (vid) {
      vid.addEventListener('timeupdate', function () { R.t = vid.currentTime; paint(); });
      vid.addEventListener('play', function () { setPlaying(true); });
      vid.addEventListener('pause', function () { setPlaying(false); });
      vid.addEventListener('ended', function () { setPlaying(false); });
    }
    saveHist({ url: src.url || '', title: R.title, thumb: src.thumb || '', who: S.ch.name, at: Date.now() });
    action('watch_start', { note: R.note });
    R.loop = setInterval(tick, 2000);
  }
  function gap() { var a = (S.ch && S.ch.data && typeof S.ch.data.activeness === 'number') ? S.ch.data.activeness : 50; return (130 - a * 0.6) * 1000 * (0.8 + Math.random() * 0.4); }
  function setPlaying(on) { var R = S.room; if (!R) return; R.playing = on; if (on) R.lastTalk = Math.max(R.lastTalk, Date.now() - 20000); paint(); }
  function paint() {
    var R = S.room; if (!R) return;
    var c = document.getElementById('wtclock'), st = document.getElementById('wtstate'), lv = document.getElementById('wtlive');
    if (c) c.textContent = mmss(R.t); if (st) st.textContent = R.playing ? (S.ch.name + ' 在看') : '暫停'; if (lv) lv.classList.toggle('on', R.playing);
    var m = document.getElementById('wtman'); if (m) { m.classList.toggle('on', R.playing); m.lastChild.textContent = R.playing ? '播放中' : '已暫停'; }
  }
  function tick() {
    var R = S.room; if (!R) return;
    if (R.extClock && R.playing) { R.t += (Date.now() - R.extClock) / 1000; R.extClock = Date.now(); paint(); }
    if (!R.playing || R.pending) return;
    if (Date.now() - R.lastTalk < R.nextGap) return;
    R.nextGap = gap();
    action('watch_tick', { at: mmss(R.t), note: R.lastUser && Date.now() - R.lastUser.at < 90000 ? R.lastUser.text : '' });
  }
  // YouTube 播放器回報時間與狀態
  window.addEventListener('message', function (e) {
    var R = S.room; if (!R || R.src.kind !== 'yt' || !/youtube(-nocookie)?\.com$/.test(String(e.origin).replace(/^https?:\/\/(www\.)?/, ''))) return;
    var d = null; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (er) { return; }
    if (!d) return;
    var info = d.info;
    if (d.event === 'infoDelivery' && info) { if (typeof info.currentTime === 'number') R.t = info.currentTime; if (typeof info.playerState === 'number') R.playing = info.playerState === 1; paint(); }
    if (d.event === 'onStateChange') { R.playing = info === 1; paint(); }
  });
  function ytCmd(func, args) { var fr = document.getElementById('wtfr'); if (!fr || !S.room || S.room.src.kind !== 'yt') return; try { fr.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: args || [] }), '*'); } catch (e) { /* 略過 */ } }
  function duck(on) { ytCmd('setVolume', [on ? 25 : 100]); var v = document.getElementById('wtvid'); if (v) v.volume = on ? 0.25 : 1; }

  // ---------- 對話 ----------
  function action(type, extra) {
    var R = S.room; if (!R || !S.conv) return Promise.resolve();
    R.pending = true; R.lastTalk = Date.now(); showTyping(true);
    clearTimeout(R.pendT); R.pendT = setTimeout(function () { R.pending = false; showTyping(false); }, 40000);
    return W.api('/api/conversations/' + encodeURIComponent(S.conv.id) + '/action', { body: Object.assign({ type: type, title: R.title }, extra || {}) }).catch(function (e) { R.pending = false; showTyping(false); toast(e && e.message ? e.message : '沒有傳出去'); });
  }
  function sendText() {
    var R = S.room, inp = document.getElementById('wtin'); if (!R || !inp) return;
    var t = inp.value.trim(); if (!t) return;
    inp.value = '';
    R.lastUser = { text: t, at: Date.now() }; R.lastTalk = Date.now(); R.pending = true; showTyping(true);
    clearTimeout(R.pendT); R.pendT = setTimeout(function () { R.pending = false; showTyping(false); }, 40000);
    var withTime = R.playing || R.t > 1 ? t : t;
    W.api('/api/conversations/' + encodeURIComponent(S.conv.id) + '/messages', { body: { text: withTime } }).catch(function (e) { R.pending = false; showTyping(false); toast(e && e.message ? e.message : '沒有送出'); });
  }
  function addMsg(m) {
    var R = S.room, feed = document.getElementById('wtfeed'); if (!R || !feed) return;
    if (m.createdAt && m.createdAt < R.since - 3000) return;
    var mine = m.sender === 'user', id = 'wtm-' + m.id, txt = String(m.content || '');
    if (m.kind === 'action') { if (!R.msgs[m.id]) { R.msgs[m.id] = 1; feed.insertAdjacentHTML('beforeend', '<div class="wt-sys">' + esc(txt) + '</div>'); } return; }
    if (m.kind !== 'text' && m.kind !== 'voice' && m.kind !== 'image') return;
    if (!mine && m.sender !== S.ch.id) return;
    var body;
    if (m.kind === 'image') { var u = /^\/uploads\//.test(txt) ? txt : (m.meta && (m.meta.url || m.meta.image)) || ''; var cap = (m.meta && (m.meta.caption || m.meta.text)) || ''; body = (u ? '<img class="shot" src="' + esc(u.charAt(0) === '/' ? '..' + u : u) + '" alt="影片截圖">' : '') + esc(cap); }
    else body = esc(txt);
    var el = document.getElementById(id);
    var html = '<div class="wt-m' + (mine ? ' me' : '') + '" id="' + id + '">' + (mine ? '' : '<img src="' + esc(av(S.ch)) + '" alt="">') + '<div><div class="t">' + mmss(R.t) + '</div><div class="b">' + body + '</div></div></div>';
    if (el) el.outerHTML = html; else feed.insertAdjacentHTML('beforeend', html);
    var typing = feed.querySelector('.wt-typing'); if (typing) feed.appendChild(typing);
    feed.scrollTop = feed.scrollHeight;
    if (!mine) { R.pending = false; R.lastTalk = Date.now(); showTyping(false); clearTimeout(R.pendT); speakLater(m.id, txt); }
  }
  function showTyping(on) {
    var feed = document.getElementById('wtfeed'); if (!feed) return;
    var t = feed.querySelector('.wt-typing');
    if (on && !t) { feed.insertAdjacentHTML('beforeend', '<div class="wt-typing" aria-label="' + esc(S.ch.name) + ' 正在輸入"><i></i><i></i><i></i></div>'); feed.scrollTop = feed.scrollHeight; }
    if (!on && t) t.remove();
  }
  // 串流中的訊息會一直更新：停下來 1.2 秒才念
  var speakT = {};
  function speakLater(id, txt) {
    if (!S.voice || !window.speechSynthesis) return;
    clearTimeout(speakT[id]);
    speakT[id] = setTimeout(function () { speak(txt); }, 1200);
  }
  function speak(txt) {
    var R = S.room; if (!R || !txt) return;
    try {
      var v = (S.ch.data && S.ch.data.voice) || {}, u = new SpeechSynthesisUtterance(txt.replace(/[（(][^）)]*[）)]/g, '').slice(0, 220));
      u.lang = v.language || 'zh-TW'; u.rate = v.rate || 1; u.pitch = v.pitch || 1;
      u.onstart = function () { duck(true); }; u.onend = u.onerror = function () { duck(false); };
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) { /* 略過 */ }
  }
  if (W && W.on) W.on(function (ev) {
    if (!ev || !S.conv || !S.room) return;
    if ((ev.type === 'message' || ev.type === 'message_update') && ev.message && ev.message.conversationId === S.conv.id) addMsg(ev.message);
    if (ev.type === 'typing' && ev.conversationId === S.conv.id) showTyping(!!ev.on || S.room.pending);
  });

  // 截一張給 TA 看（手機裡的影片）
  function shot() {
    var v = document.getElementById('wtvid'), R = S.room; if (!v || !R) return;
    try {
      var c = document.createElement('canvas'), w = v.videoWidth || 640, h = v.videoHeight || 360, k = Math.min(1, 960 / w);
      c.width = Math.round(w * k); c.height = Math.round(h * k);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      c.toBlob(function (b) {
        if (!b) { toast('這一幕截不下來'); return; }
        var FD = FormData; try { if (window.top && window.top.FormData) FD = window.top.FormData; } catch (e) { FD = FormData; }
        var fd = new FD(); fd.append('file', b, 'frame.jpg');
        W.host.fetch('/api/upload', { method: 'POST', body: fd }).then(function (r) { return r.json(); }).then(function (d) {
          if (!d || !d.url) throw new Error(d && d.error || '上傳失敗');
          R.pending = true; R.lastTalk = Date.now(); showTyping(true);
          return W.api('/api/conversations/' + encodeURIComponent(S.conv.id) + '/messages', { body: { text: '（一起看到 ' + mmss(R.t) + ' 的這一幕）', image: d.url } });
        }).catch(function (e) { toast(e && e.message ? e.message : '沒有傳出去'); });
      }, 'image/jpeg', 0.85);
    } catch (e) { toast('這部影片不允許截圖'); }
  }
  // 用說的
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null;
  function mic() {
    var b = document.getElementById('wtmic'); if (!SR || !b) return;
    if (rec) { try { rec.stop(); } catch (e) { /* 略過 */ } return; }
    try {
      rec = new SR(); rec.lang = 'zh-TW'; rec.interimResults = true;
      rec.onresult = function (e) { var t = ''; for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; document.getElementById('wtin').value = t; if (e.results[e.results.length - 1].isFinal) sendText(); };
      rec.onend = function () { rec = null; b.classList.remove('rec'); };
      rec.onerror = function (e) { toast(e && e.error === 'not-allowed' ? '麥克風沒有開放權限' : '沒有聽清楚，再試一次'); };
      b.classList.add('rec'); rec.start();
    } catch (e) { rec = null; toast('這台裝置不能用語音輸入'); }
  }
  function endRoom() {
    var R = S.room; if (!R) return;
    var lines = Array.prototype.slice.call(document.querySelectorAll('#wtfeed .wt-m')).slice(-6).map(function (el) { return (el.classList.contains('me') ? '你：' : S.ch.name + '：') + el.querySelector('.b').textContent; }).join('／');
    action('watch_end', { note: lines.slice(0, 160) }).then(function () {
      stopRoom(); setup();
      try { localStorage.setItem('warmth.openConv', JSON.stringify({ id: S.conv.id, t: Date.now() })); } catch (e) { /* 略過 */ }
      toast('看完了，回到聊天室繼續聊');
      setTimeout(function () { W.back(); }, 600);
    });
  }
  function stopRoom() { var R = S.room; if (!R) return; clearInterval(R.loop); clearTimeout(R.pendT); try { speechSynthesis.cancel(); } catch (e) { /* 略過 */ } if (R.src.blobUrl) URL.revokeObjectURL(R.src.blobUrl); S.room = null; }

  // ---------- 動作 ----------
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-w]'); if (!b || !root.contains(b)) return;
    var a = b.getAttribute('data-w');
    if (a === 'back') { if (!sheetWrap.hidden) closeSheet(); else if (S.room) { if (confirm('結束一起看？')) setup(); } else W.back(); }
    else if (a === 'file') document.getElementById('wtfile').click();
    else if (a === 'start') {
      var url = document.getElementById('wturl').value, title = document.getElementById('wttitle').value.trim(), note = document.getElementById('wtnote').value.trim();
      var src = null;
      if (pickedFile) { var bu = URL.createObjectURL(pickedFile); src = { kind: 'file', src: bu, blobUrl: bu, url: '' }; }
      else src = parse(url);
      if (!src) { toast('貼上一個影片連結，或選一部手機裡的影片'); return; }
      if (!S.conv) { toast('還找不到和 TA 的聊天室'); return; }
      b.disabled = true;
      (src.kind === 'yt' && !title ? ytTitle(src.id) : Promise.resolve(title)).then(function (t) { pickedFile = null; startRoom(src, t || title || (src.kind === 'yt' ? 'YouTube 影片' : src.kind === 'bili' ? 'bilibili 影片' : '一部影片'), note); });
    }
    else if (a === 'again') { var x = hist()[+b.getAttribute('data-i')]; if (!x) return; var s2 = parse(x.url); if (!s2) { toast('手機裡的影片要重新選一次'); return; } startRoom(s2, x.title, ''); }
    else if (a === 'manual') { var R = S.room; if (!R) return; R.playing = !R.playing; R.extClock = R.playing ? Date.now() : null; setPlaying(R.playing); }
    else if (a === 'voice') { S.voice = !S.voice; try { localStorage.setItem('warmth.watch.voice', S.voice ? 'on' : 'off'); } catch (er) { /* 略過 */ } b.classList.toggle('on', S.voice); b.setAttribute('aria-pressed', String(S.voice)); if (!S.voice) try { speechSynthesis.cancel(); duck(false); } catch (er) { /* 略過 */ } toast(S.voice ? '會念出 TA 說的話' : '只顯示文字'); }
    else if (a === 'send') sendText();
    else if (a === 'shot') shot();
    else if (a === 'mic') mic();
    else if (a === 'end') endRoom();
    else if (a === 'who') pickChar();
    else if (a === 'pick') { closeSheet(); setChar(S.chars.filter(function (c) { return c.id === b.getAttribute('data-id'); })[0]); }
    else if (a === 'close') closeSheet();
  });
  function pickChar() {
    if (S.room) { toast('看完再換人'); return; }
    sheetWrap.hidden = false;
    sheetWrap.innerHTML = '<div class="wt-dim" data-w="close"></div><div class="wt-sheet" role="dialog" aria-modal="true" aria-label="和誰一起看"><h3>和誰一起看？</h3>' + S.chars.map(function (c) { return '<button class="wt-pick' + (S.ch && c.id === S.ch.id ? ' on' : '') + '" data-w="pick" data-id="' + esc(c.id) + '"><img src="' + esc(av(c)) + '" alt=""><b>' + esc(c.name) + '</b></button>'; }).join('') + '</div>';
  }
  function closeSheet() { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; }
  function setChar(c) {
    if (!c) return Promise.resolve();
    S.ch = c;
    try { sessionStorage.setItem('warmth.watch.char', c.id); } catch (e) { /* 略過 */ }
    document.getElementById('wtwho').textContent = '和 ' + c.name + ' 一起看';
    document.getElementById('wtav').src = av(c);
    return findConv(c.id).then(function (conv) { S.conv = conv; setup(); });
  }
  function findConv(cid) {
    var pick = function (r) { var l = (r && (r.conversations || r)) || []; return (Array.isArray(l) ? l : []).filter(function (x) { return x.type === 'direct' && (x.members || []).indexOf(cid) >= 0; })[0] || null; };
    return W.api('/api/conversations').then(function (r) {
      var c = pick(r); if (c) return c;
      // 還沒有聊天室：讀一次記憶會順便建立
      return W.api('/api/characters/' + encodeURIComponent(cid) + '/memories').then(function () { return W.api('/api/conversations'); }).then(pick);
    }).catch(function () { return null; });
  }

  // ---------- 啟動 ----------
  if (!W || !W.live) { view.innerHTML = '<div class="wt-setup"><p class="wt-note">一起看要在 WARMTH OS 裡打開。</p></div>'; return; }
  Promise.all([W.api('/api/characters'), W.api('/api/providers').catch(function () { return null; })]).then(function (r) {
    S.chars = ((r[0] && (r[0].characters || r[0])) || []).filter(function (c) { return c && c.id && c.kind !== 'npc'; });
    S.mock = !!(r[1] && r[1].active && r[1].active.provider === 'mock');
    var want = null; try { want = sessionStorage.getItem('warmth.watch.char'); } catch (e) { /* 略過 */ }
    var c = S.chars.filter(function (x) { return x.id === want; })[0] || S.chars[0];
    if (!c) { view.innerHTML = '<div class="wt-setup"><p class="wt-note">還沒有角色。先去角色庫認識一位吧。</p></div>'; return; }
    setChar(c);
  });
  window.addEventListener('pagehide', stopRoom);
  // 一起看的時候，TA 的回覆就在畫面上，不用再跳通知
  window.__wosViewingConv = function () { return S.room && S.conv ? S.conv.id : null; };
})();
