/* 一起看 WATCH TOGETHER
 * 貼上影片連結（YouTube、bilibili、直接的影片網址）或選手機裡的影片，和角色一起看、邊看邊聊。
 *
 * 聊天走真的對話（同一個聊天室、同一份記憶）：你說的話是一般訊息；TA 自己開口用 watch_tick，
 * 開始／看完各記一筆（watch_start／watch_end）。後端對這三個動作的處理在 index.html（找 ywWatchV2）。
 *
 * 主動搭話：播放中 TA 會自己找話聊。間隔有隨機感，依「搭話頻率」（安靜／普通／話多）和角色的主動度調整；
 * 暫停、繼續、跳進度、快結束、播完都會有反應。分寸：你在打字或說話時不插嘴、TA 自己還在說時不疊話、
 * 連續幾句沒被回應就把間隔拉長；左邊那顆泡泡一鍵關掉。
 *
 * TA 知道的：片名、作者、播到哪、全長、你開播前說的話、你剛說的話、字幕檔（有加的話，TA 讀得到這一段的台詞）；
 * 手機裡的影片在 TA 開口前會截一張畫面（用的模型會看圖才有用，看完就刪，不會留在聊天室）。
 * 串流影片（YouTube、B 站）的畫面 TA 看不到。
 *
 * B 站：播放器在別的網域，拿不到播放進度，所以計時是手動的（▶ 開始／暫停、點時間對時）。
 * 短網址（b23.tv）、番劇、課程放不進來播：改用「陪看模式」——你在 B 站那邊看，這邊計時，TA 照樣跟著聊。
 *
 * 本機：warmth.watch.hist（最近看過的，最多 12 筆）、warmth.watch.voice／talk／freq／look（設定）、
 *      sessionStorage warmth.watch.char（和誰一起看）。
 */
(function () {
  'use strict';
  var W = window.WOS;
  var TOP = window; try { if (window.top && window.top.document) TOP = window.top; } catch (e) { TOP = window; }
  var root = document.getElementById('wtroot');
  var view = document.getElementById('wtview');
  var sheetWrap = document.getElementById('wtsheet');
  var toastEl = document.getElementById('wttoast');
  var whoEl = document.getElementById('wtwho');
  var kickEl = document.querySelector('.wt-tt small');
  var avBtn = document.querySelector('.wt-av');
  var S = { chars: [], ch: null, conv: null, room: null, mock: false, vision: false, voice: true, talk: true, freq: 'normal', look: true };

  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } }
  S.voice = lsGet('warmth.watch.voice', 'on') !== 'off';
  S.talk = lsGet('warmth.watch.talk', 'on') !== 'off';
  S.freq = { quiet: 'quiet', chatty: 'chatty' }[lsGet('warmth.watch.freq', 'normal')] || 'normal';
  S.look = lsGet('warmth.watch.look', 'on') !== 'off';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mmss(t) { t = Math.max(0, Math.floor(t || 0)); var h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s; }
  function hms(s) { var m = String(s || '').match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; }
  var tT = null;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 2800); }
  function av(c) { var a = (c && c.avatar) || ''; return a.charAt(0) === '/' ? '..' + a : a; }
  function svg(d, cls) { return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : '') + '>' + d + '</svg>'; }
  function hist() { try { return JSON.parse(localStorage.getItem('warmth.watch.hist') || '[]') || []; } catch (e) { return []; } }
  function saveHist(it) { var h = hist().filter(function (x) { return x.url !== it.url || !it.url; }); h.unshift(it); lsSet('warmth.watch.hist', JSON.stringify(h.slice(0, 12))); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  var PAD = /iPad/.test(navigator.platform || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var IC = {
    play: '<path d="M8 5.5v13l10.5-6.5z"/>',
    pause: '<path d="M8 5.5v13M16 5.5v13"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5"/>',
    talk: '<path d="M4.5 6h15v10h-8l-4 3.5V16h-3z"/><path class="dots" d="M9 11h.01M12 11h.01M15 11h.01"/><path class="slash" d="M4 4l16 16"/>',
    chev: '<path d="M7 10l5 5 5-5"/>',
    voice: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path class="wv" d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/><path class="slash" d="M15 9.5l5 5M20 9.5l-5 5"/>',
    cam: '<path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"/>',
    mic: '<path d="M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v3.5"/>',
    send: '<path d="M4 12l16-7-6 16-2.5-6.5z"/>',
    film: '<path d="M4 6.5h16v11H4zM10 9.5v5l4.5-2.5z"/>',
    sub: '<path d="M4 6.5h16v11H4zM7.5 11h4M13.5 11h3M7.5 14h2M11.5 14h5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    eye: '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><path d="M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"/>'
  };

  // ---------- 解析連結（貼完整網址、手機版、短網址、av／BV 號，或整段分享文字都可以） ----------
  function cleanTitle(s) {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    var w = s.match(/^【([\s\S]+)】$/);
    if (w) { var d = 0, ok = true; for (var i = 0; i < w[1].length; i++) { var c = w[1].charAt(i); if (c === '【') d++; else if (c === '】' && --d < 0) { ok = false; break; } } if (ok && d === 0) s = w[1].trim(); }
    s = s.replace(/[\s\-_|｜]*(哔哩哔哩|嗶哩嗶哩)(\s*[_\-]?\s*bilibili)?\s*$/i, '').replace(/\s*[-|｜]\s*YouTube\s*$/i, '').trim();
    return s.length >= 2 ? s.slice(0, 80) : '';
  }
  function parseBili(u, raw) {
    var host = ((u.match(/^https?:\/\/([^\/?#]+)/i) || [])[1] || '').toLowerCase();
    var path = u.replace(/^https?:\/\/[^\/?#]+/i, '');
    var q = function (k) { var m = path.match(new RegExp('[?&]' + k + '=([^&#]+)', 'i')); try { return m ? decodeURIComponent(m[1]) : ''; } catch (e) { return ''; } };
    var o = { kind: 'bili', sub: 'video', raw: u, p: Math.max(1, parseInt(q('p') || q('page'), 10) || 1), start: 0 };
    var t = q('t');
    o.start = t ? (/^[\d.]+$/.test(t) ? Math.floor(+t) : hms(t)) : (q('start_progress') ? Math.floor(+q('start_progress') / 1000) || 0 : 0);
    var m;
    if (/(^|\.)(b23\.tv|bili2233\.cn)$/.test(host)) {
      if ((m = path.match(/^\/(bv[0-9A-Za-z]{10})(?![0-9A-Za-z])/i))) o.bvid = 'BV' + m[1].slice(2);
      else if ((m = path.match(/^\/av(\d+)/i))) o.aid = m[1];
      else if ((m = path.match(/^\/(ep|ss)(\d+)/i))) { o.sub = 'bangumi'; o.url = 'https://www.bilibili.com/bangumi/play/' + m[1].toLowerCase() + m[2]; }
      else if (/^\/[0-9A-Za-z]/.test(path)) { o.sub = 'short'; o.url = u.replace(/[?#].*$/, ''); }
      else return { kind: 'ext', url: u };
    } else if (host === 'live.bilibili.com') {
      if ((m = path.match(/^\/(?:h5\/|blanc\/)?(\d+)/))) { o.sub = 'live'; o.room = m[1]; o.url = 'https://live.bilibili.com/' + m[1]; }
      else return { kind: 'ext', url: u };
    } else {
      if ((m = path.match(/\/bangumi\/play\/(ep|ss)(\d+)/i))) { o.sub = 'bangumi'; o.url = 'https://www.bilibili.com/bangumi/play/' + m[1].toLowerCase() + m[2]; }
      else if ((m = path.match(/\/bangumi\/media\/(md\d+)/i))) { o.sub = 'bangumi'; o.url = 'https://www.bilibili.com/bangumi/media/' + m[1].toLowerCase(); }
      else if (/\/cheese\/play\//i.test(path)) { o.sub = 'paid'; o.url = u.replace(/[?#].*$/, ''); }
      else if ((m = path.match(/\/video\/(bv[0-9A-Za-z]{10})(?![0-9A-Za-z])/i)) || (m = path.match(/[?&]bvid=(bv[0-9A-Za-z]{10})(?![0-9A-Za-z])/i))) o.bvid = 'BV' + m[1].slice(2);
      else if ((m = path.match(/\/video\/av(\d+)/i)) || (m = path.match(/[?&]aid=(\d+)/i))) o.aid = m[1];
      else return { kind: 'ext', url: u };
    }
    if (o.bvid || o.aid) {
      var qs = []; if (o.p > 1) qs.push('p=' + o.p); if (o.start) qs.push('t=' + o.start);
      o.url = 'https://www.bilibili.com/video/' + (o.bvid || 'av' + o.aid) + '/' + (qs.length ? '?' + qs.join('&') : '');
    }
    o.embed = !!(o.bvid || o.aid || o.sub === 'live');
    return o;
  }
  function parse(raw) {
    raw = String(raw || '').replace(/[​‎‏﻿]/g, '').trim();
    if (!raw) return null;
    var m = raw.match(/https?:\/\/[^\s<>"'「」『』【】（）]+/i), found = m ? m[0] : '', url = found;
    if (!url) {
      m = raw.match(/(?:^|[\s】」』）:：])((?:[\w-]+\.)*(?:bilibili\.com|b23\.tv|bili2233\.cn|youtube\.com|youtube-nocookie\.com|youtu\.be)\/[^\s<>"'「」『』【】（）]*)/i);
      if (m) { found = m[1]; url = 'https://' + found; }
    }
    var src = null;
    if (url) {
      url = url.replace(/[，。、！？；：,;!]+$/, '').replace(/\.+$/, '');
      var y = url.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/|v\/)|youtu\.be\/)([\w-]{11})/i);
      if (y) {
        var st = (url.match(/[?&#](?:t|start|time_continue)=([0-9hms]+)/i) || [])[1] || '';
        src = { kind: 'yt', id: y[1], url: 'https://www.youtube.com/watch?v=' + y[1], start: /^\d+$/.test(st) ? +st : hms(st), thumb: 'https://i.ytimg.com/vi/' + y[1] + '/mqdefault.jpg' };
      } else if (/^https?:\/\/(?:[\w-]+\.)*(?:bilibili\.com|b23\.tv|bili2233\.cn)(?:[\/?#]|$)/i.test(url)) src = parseBili(url, raw);
      else if (/^https?:\/\/\S+\.(mp4|webm|ogg|ogv|mov|m4v|m3u8)(\?\S*)?$/i.test(url)) src = { kind: 'video', src: url, url: url };
      else src = { kind: 'ext', url: url };
    } else {
      // 只貼了號碼：BV1xx…／av170001
      var b = raw.match(/(?:^|[^0-9A-Za-z])(bv[0-9A-Za-z]{10})(?![0-9A-Za-z])/i) || raw.match(/^(bv[0-9A-Za-z]{10})$/i), a = raw.match(/^av(\d{1,12})$/i);
      if (b) { found = b[1]; src = parseBili('https://www.bilibili.com/video/BV' + b[1].slice(2), raw); }
      else if (a) { found = raw; src = parseBili('https://www.bilibili.com/video/av' + a[1], raw); }
    }
    if (!src) return null;
    var i = raw.indexOf(found), before = i > 0 ? raw.slice(0, i) : '', after = i >= 0 ? raw.slice(i + found.length) : '';
    var title = cleanTitle(before) || cleanTitle(after.replace(/^[\s,，。]+/, ''));
    if (title && !/^https?:/i.test(title)) src.title = title;
    return src;
  }
  function siteOf(src) {
    if (src.kind === 'yt') return 'YouTube 影片';
    if (src.kind === 'bili') return src.sub === 'live' ? 'bilibili 直播' : src.sub === 'bangumi' ? 'bilibili 番劇' : src.sub === 'paid' ? 'bilibili 課程' : 'bilibili 影片';
    return '';
  }
  // 貼上之後告訴使用者認出了什麼（{ ok: 放得進來播, text }）
  function describe(src) {
    if (!src) return null;
    var tail = function () { return (src.p > 1 ? '，第 ' + src.p + ' P' : '') + (src.start ? '，從 ' + mmss(src.start) + ' 開始' : ''); };
    if (src.kind === 'yt') return { ok: true, text: 'YouTube 影片' + (src.start ? '，從 ' + mmss(src.start) + ' 開始' : '') };
    if (src.kind === 'video') return { ok: true, text: '影片檔，直接在這裡播' };
    if (src.kind === 'bili') {
      if (src.sub === 'live') return { ok: true, text: 'bilibili 直播間 ' + src.room };
      if (src.sub === 'bangumi') return { ok: false, text: 'bilibili 番劇有版權限制，不能放進來播，會用陪看模式' };
      if (src.sub === 'paid') return { ok: false, text: 'bilibili 課程不能放進來播，會用陪看模式' };
      if (src.sub === 'short') return { ok: false, text: 'bilibili 短網址認不出是哪一部，會用陪看模式。想放進來播，請貼 bilibili.com/video/BV… 的完整網址' };
      return { ok: true, text: 'bilibili 影片' + tail() };
    }
    return { ok: false, text: '這個網站的影片放不進來播，會用陪看模式' };
  }
  function biliEmbed(src, at) {
    if (src.sub === 'live') return 'https://www.bilibili.com/blackboard/live/live-activity-player.html?cid=' + encodeURIComponent(src.room) + '&quality=0';
    var t = Math.floor(at || src.start || 0);
    return 'https://player.bilibili.com/player.html?isOutside=true&' + (src.bvid ? 'bvid=' + encodeURIComponent(src.bvid) : 'aid=' + encodeURIComponent(src.aid)) +
      '&p=' + src.p + '&page=' + src.p + '&autoplay=0&high_quality=1' + (t > 0 ? '&t=' + t : '');
  }
  function ytMeta(id) {
    var ctl = window.AbortController ? new AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, 4000);
    return fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id), ctl ? { signal: ctl.signal } : {})
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { clearTimeout(t); return d || {}; }, function () { clearTimeout(t); return {}; });
  }

  // ---------- 字幕檔（.srt／.vtt／.ass）：TA 讀得到「這一段」的台詞 ----------
  function tsec(s) { var m = String(s).trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/); return m ? (+m[1] || 0) * 3600 + (+m[2]) * 60 + (+m[3]) + (m[4] ? +('0.' + m[4]) : 0) : NaN; }
  function parseSubs(text) {
    text = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
    var cues = [], strip = function (s) { return s.replace(/\{[^}]*\}/g, '').replace(/<[^>]+>/g, '').replace(/\\[Nnh]/g, ' ').replace(/\s+/g, ' ').trim(); };
    if (/^\s*\[Script Info\]|\nDialogue:/i.test(text)) {
      text.split('\n').forEach(function (ln) {
        var m = ln.match(/^Dialogue:\s*[^,]*,([^,]+),([^,]+),(?:[^,]*,){6}(.*)$/);
        if (m) { var s = tsec(m[1]), e = tsec(m[2]), tx = strip(m[3]); if (!isNaN(s) && tx) cues.push({ s: s, e: isNaN(e) ? s + 3 : e, t: tx }); }
      });
    } else {
      text.split(/\n{2,}/).forEach(function (blk) {
        var ls = blk.split('\n'), i = 0;
        for (; i < ls.length; i++) if (ls[i].indexOf('-->') >= 0) break;
        if (i >= ls.length) return;
        var tm = ls[i].split('-->'), s = tsec(tm[0]), e = tsec((tm[1] || '').trim().split(/\s+/)[0]), tx = strip(ls.slice(i + 1).join(' '));
        if (!isNaN(s) && tx) cues.push({ s: s, e: isNaN(e) ? s + 3 : e, t: tx });
      });
    }
    return cues.sort(function (a, b) { return a.s - b.s; });
  }
  function readSubFile(file) {
    return file.arrayBuffer().then(function (buf) {
      var txt = '';
      try { txt = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
      catch (e) { try { txt = new TextDecoder('gb18030').decode(buf); } catch (e2) { txt = new TextDecoder('utf-8').decode(buf); } }
      if (/[龥一-鿿]/.test(txt) === false && /�/.test(txt)) { try { txt = new TextDecoder('big5').decode(buf); } catch (e3) { /* 略過 */ } }
      return parseSubs(txt);
    });
  }
  function subsVtt(cues) {
    var f = function (t) { var h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = (t % 60).toFixed(3); return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; };
    return 'WEBVTT\n\n' + cues.map(function (c) { return f(c.s) + ' --> ' + f(Math.max(c.e, c.s + 0.5)) + '\n' + c.t; }).join('\n\n');
  }
  // 這一段的台詞：最近半分鐘（手動計時不準，範圍放寬）
  function subNear() {
    var R = S.room; if (!R || !R.subs || !R.subs.length || R.live) return '';
    var back = R.manual ? 45 : 28, out = [];
    for (var i = 0; i < R.subs.length; i++) { var c = R.subs[i]; if (c.s > R.t + 2) break; if (c.e >= R.t - back) out.push(c.t); }
    var s = out.join('／');
    return s.length > 340 ? s.slice(s.length - 340) : s;
  }

  // ---------- 準備畫面 ----------
  var pickedFile = null, pickedSubs = null, autoTitle = '';
  function setup() {
    stopRoom();
    root.classList.remove('room');
    if (kickEl) kickEl.textContent = 'WATCH TOGETHER';
    if (whoEl) whoEl.textContent = '和 ' + (S.ch ? S.ch.name : 'TA') + ' 一起看';
    var nm = esc(S.ch ? S.ch.name : 'TA');
    var h = '<div class="wt-setup"><div class="wt-hero"><h1>Watch it <i>together</i>.</h1><p>貼上影片連結，或選一部手機裡的影片，和 ' + nm + ' 一起看。看的時候 ' + nm + ' 會自己找話聊，你說話也會接。</p></div>';
    h += '<div class="wt-field"><label for="wturl">LINK · 影片連結</label><div class="wt-inwrap"><input id="wturl" type="text" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="貼上連結，或整段分享文字" autocomplete="off">' +
      '<button type="button" class="wt-paste" data-w="paste">貼上</button></div><p class="wt-rec" id="wtrec" aria-live="polite" hidden></p></div>';
    h += '<div class="wt-or">或</div><button type="button" class="wt-file" data-w="file">' + svg(IC.film) + '<span id="wtfilen">選手機裡的影片</span></button><input id="wtfile" type="file" accept="video/*" hidden>';
    h += '<div class="wt-field"><label for="wttitle">TITLE · 片名</label><input id="wttitle" maxlength="80" placeholder="YouTube 會自動抓片名"></div>';
    h += '<div class="wt-field"><label for="wtnote">NOTE · 想先跟 ' + nm + ' 說的話（可以不填）</label><textarea id="wtnote" maxlength="160" placeholder="例如：這是我最近很喜歡的樂團現場，第二首超好聽"></textarea></div>';
    h += '<button type="button" class="wt-sub" data-w="sub" id="wtsubb">' + svg(IC.sub) + '<span id="wtsubn">加上字幕檔，' + nm + ' 就知道演到哪（可以不加）</span></button><input id="wtsubf" type="file" accept=".srt,.vtt,.ass,.ssa,text/vtt,application/x-subrip,text/plain" hidden>';
    h += '<button type="button" class="wt-go" data-w="start">' + svg(IC.play) + '開始一起看</button>';
    h += '<p class="wt-note">' + nm + ' 知道片名、播到哪和你說的話，有字幕檔還讀得到台詞。YouTube 和 B 站的畫面 ' + nm + ' 看不到；手機裡的影片，開口前會先看一眼畫面（AI 模型要會看圖）。' + (S.mock ? '<br>現在是示範模式（還沒設定 AI），' + nm + ' 的話會比較簡單。' : '') + '</p>';
    var hs = hist();
    if (hs.length) h += '<div class="wt-hist"><h3>Recently</h3>' + hs.map(function (x, i) { return '<button type="button" class="wt-hi" data-w="again" data-i="' + i + '"><span class="th" style="' + (x.thumb ? 'background-image:url(' + esc(x.thumb) + ')' : '') + '">' + (x.thumb ? '' : svg(IC.play)) + '</span><span><b>' + esc(x.title || x.url || '影片') + '</b><small>和 ' + esc(x.who || '') + '，' + new Date(x.at).toLocaleDateString() + '</small></span></button>'; }).join('') + '</div>';
    h += '</div>';
    view.innerHTML = h;
    pickedFile = null; pickedSubs = null; autoTitle = '';
    var fi = document.getElementById('wtfile'), ti = document.getElementById('wttitle'), ui = document.getElementById('wturl');
    fi.addEventListener('change', function () {
      pickedFile = fi.files && fi.files[0] || null;
      document.getElementById('wtfilen').textContent = pickedFile ? pickedFile.name : '選手機裡的影片';
      root.querySelector('.wt-file').classList.toggle('on', !!pickedFile);
      if (pickedFile && (!ti.value || ti.value === autoTitle)) { autoTitle = pickedFile.name.replace(/\.[^.]+$/, ''); ti.value = autoTitle; }
      recog();
    });
    ui.addEventListener('input', recog);
    ui.addEventListener('paste', function () { setTimeout(recog, 0); });
    document.getElementById('wtsubf').addEventListener('change', function () {
      var f = this.files && this.files[0]; if (!f) return;
      readSubFile(f).then(function (cues) {
        if (!cues.length) { toast('這個檔案裡沒有讀到字幕，支援 .srt、.vtt、.ass'); return; }
        pickedSubs = { name: f.name, cues: cues };
        document.getElementById('wtsubn').textContent = '字幕：' + f.name + '（' + cues.length + ' 句）';
        document.getElementById('wtsubb').classList.add('on');
      }, function () { toast('字幕檔讀不出來'); });
    });
  }
  // 連結欄改變：告訴使用者認出了什麼、片名能帶就帶
  function recog() {
    var ui = document.getElementById('wturl'), ti = document.getElementById('wttitle'), el = document.getElementById('wtrec'); if (!ui || !el) return null;
    var raw = ui.value.trim(), src = raw ? parse(raw) : null, d = describe(src);
    if (!raw || pickedFile) { el.hidden = true; el.textContent = ''; }
    else {
      el.hidden = false; el.className = 'wt-rec' + (d ? (d.ok ? ' ok' : ' co') : ' no');
      el.innerHTML = svg(d ? (d.ok ? IC.ok : IC.ext) : IC.x) + '<span>' + esc(d ? d.text : '這看起來不是影片連結') + '</span>';
    }
    if (ti && !pickedFile) {
      if (src && src.title && src.kind !== 'yt' && (!ti.value || ti.value === autoTitle)) { autoTitle = src.title; ti.value = src.title; }   // YouTube 自己抓得到片名，旁邊的字多半是你寫的話
      ti.placeholder = !src ? 'YouTube 會自動抓片名' : src.kind === 'yt' ? 'YouTube 會自動抓片名' : src.kind === 'bili' ? 'B 站抓不到片名，填了 ' + S.ch.name + ' 才知道在看什麼' : '填了 ' + S.ch.name + ' 才知道在看什麼';
    }
    return src;
  }

  // ---------- 放映廳 ----------
  function startRoom(src, title, note, opt) {
    opt = opt || {};
    root.classList.add('room');
    var now = Date.now();
    var R = S.room = {
      src: src, title: title || '這部影片', autoTitle: !!opt.autoTitle, note: note || '', by: opt.by || '', subs: opt.subs || null,
      t: src.kind === 'bili' ? (src.start || 0) : 0, dur: 0, live: src.kind === 'bili' && src.sub === 'live',
      playing: false, everPlayed: false, ended: false, endSent: false, since: now, pending: false, msgs: {},
      comp: src.kind === 'ext' || (src.kind === 'bili' && !src.embed), manual: src.kind === 'ext' || src.kind === 'bili', extClock: 0,
      lastAct: now, gapMs: 9e9, holdUntil: 0, unanswered: 0, lastEvAt: 0, ev: null, pausedAt: 0, nearEnd: false, fails: 0, holdFail: false,
      prevT: -1, prevWall: 0, typedAt: 0, composing: false, lastUser: null, demoUsed: {}, ytVol: 100, blobs: []
    };
    var h = '<div class="wt-screen" id="wtscreen"></div>' +
      '<div class="wt-bar">' +
      '<button type="button" class="wt-play" data-w="manual" id="wtman" aria-label="開始計時" hidden>' + svg(IC.play) + '</button>' +
      '<button type="button" class="wt-clock" data-w="sync" id="wtclockb"><span class="r"><i class="wt-live" id="wtlive"></i><b id="wtclock">0:00</b><em class="adj">對時</em></span><small id="wtstate">還沒開始</small></button>' +
      '<div class="wt-talk' + (S.talk ? '' : ' off') + '" id="wttalk"><button type="button" class="tg" data-w="talk" aria-pressed="' + S.talk + '" aria-label="' + esc(S.ch.name) + ' 主動搭話">' + svg(IC.talk) + '</button>' +
      '<button type="button" class="fq" data-w="freq" aria-haspopup="dialog" aria-label="搭話頻率"><span id="wtfq"></span>' + svg(IC.chev) + '</button></div>' +
      '<button type="button" class="wt-chip ic' + (S.voice ? ' on' : '') + '" data-w="voice" aria-pressed="' + S.voice + '" aria-label="' + esc(S.ch.name) + ' 的聲音">' + svg(IC.voice) + '</button>' +
      '<button type="button" class="wt-chip" data-w="end" id="wtend">看完了</button></div>' +
      '<div class="wt-feedwrap"><div class="wt-feed" id="wtfeed" aria-live="polite"></div>' +
      '<button type="button" class="wt-new" data-w="tobottom" id="wtnew" hidden>' + svg(IC.down) + esc(S.ch.name) + ' 說了新的一句</button></div>' +
      '<div class="wt-input">' + (src.kind === 'file' ? '<button type="button" class="wt-mini" data-w="shot" aria-label="截一張給 ' + esc(S.ch.name) + ' 看">' + svg(IC.cam) + '</button>' : '') +
      (canMic() ? '<button type="button" class="wt-mini" data-w="mic" id="wtmic" aria-label="用說的">' + svg(IC.mic) + '</button>' : '') +
      '<input id="wtin" maxlength="300" placeholder="邊看邊聊…" autocomplete="off" enterkeyhint="send"><button type="button" class="wt-send" data-w="send" aria-label="送出">' + svg(IC.send) + '</button></div>';
    view.innerHTML = h;
    head();
    paintTalk();
    var inp = document.getElementById('wtin');
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); sendText(); } });
    inp.addEventListener('input', function () { R.typedAt = Date.now(); });
    inp.addEventListener('compositionstart', function () { R.composing = true; R.typedAt = Date.now(); });
    inp.addEventListener('compositionend', function () { R.composing = false; R.typedAt = Date.now(); });
    document.getElementById('wtfeed').addEventListener('scroll', function () { if (nearBottom()) newPill(false); }, { passive: true });
    renderScreen();
    if (src.kind === 'bili' && !R.comp) tip(R.live ? 'B 站的播放器不會回報狀態。開始看的時候按一下左邊的 ▶，' + S.ch.name + ' 才知道你們在看了。' : 'B 站的播放器不會回報進度。開始播的時候按一下左邊的 ▶，' + S.ch.name + ' 才知道你們看到哪。', '播不出來？改成陪看', 'comp');
    saveHist({ url: src.url || '', title: R.title, thumb: src.thumb || '', who: S.ch.name, at: now });
    action('watch_start', ctx({ note: R.note, demo: S.mock ? demoLine('start') : undefined }));
    R.loop = setInterval(tick, 1000);
    paint();
  }
  function head() {
    var R = S.room; if (!R) return;
    if (kickEl) kickEl.textContent = '和 ' + S.ch.name + ' 一起看';
    if (whoEl) whoEl.textContent = R.title;
  }
  // 螢幕：播放器，或陪看模式的卡片
  function renderScreen() {
    var R = S.room, box = document.getElementById('wtscreen'); if (!R || !box) return;
    var src = R.src, h = '';
    R.manual = R.comp || src.kind === 'bili' || src.kind === 'ext';
    box.className = 'wt-screen' + (R.comp ? ' comp' : '');
    if (R.comp) {
      var bili = src.kind === 'bili', site = bili ? ' B 站' : src.kind === 'yt' ? ' YouTube ' : '原本的網站';
      var why = R.compWhy || (bili ? (src.sub === 'short' ? '短網址放不進來播' : src.sub === 'bangumi' ? '番劇有版權限制，不能站外播放' : src.sub === 'paid' ? '課程影片不能站外播放' : '改成陪看了') : src.kind === 'yt' ? '改成陪看了' : '這個網站的影片放不進來播');
      h = '<div class="wt-comp"><b>' + esc(why) + '</b><p>在' + site + '打開來看，這邊按 ▶，' + esc(S.ch.name) + ' 就跟著你看。' +
        (bili && src.sub === 'short' ? '想放進來播，改貼 bilibili.com/video/BV… 的完整網址。' : PAD ? '用分割畫面或子母畫面，就能一邊播一邊聊。' : '') + '</p><div class="acts">' +
        '<a class="wt-open" href="' + esc(src.url) + '" target="_blank" rel="noopener noreferrer" data-w="open">' + svg(IC.ext) + '在' + site + '打開</a>' +
        ((bili && src.embed) || src.kind === 'yt' ? '<button type="button" class="wt-link" data-w="embed">放回這裡播</button>' : '') + '</div></div>';
    } else if (src.kind === 'yt') {
      h = '<iframe id="wtfr" src="https://www.youtube-nocookie.com/embed/' + esc(src.id) + '?enablejsapi=1&playsinline=1&rel=0' + (R.t > 1 ? '&start=' + Math.floor(R.t) : src.start ? '&start=' + src.start : '') + '&origin=' + encodeURIComponent(location.origin) +
        '" title="' + esc(R.title) + '" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>';
    } else if (src.kind === 'bili') {
      // sandbox：不給「換掉最上層頁面」的權限——手機版播放器想把人帶去 App 時，整個 WARMTH 才不會被換走
      h = '<iframe id="wtfr" src="' + esc(biliEmbed(src, R.everPlayed ? R.t : 0)) + '" title="' + esc(R.title) + '" scrolling="no" referrerpolicy="strict-origin-when-cross-origin"' +
        ' sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-presentation allow-orientation-lock allow-storage-access-by-user-activation"' +
        ' allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen webkitallowfullscreen></iframe>';
    } else {
      h = '<video id="wtvid" src="' + esc(src.src) + '" controls playsinline webkit-playsinline preload="metadata"></video>';   // 不加 crossorigin：多數影片主機沒開 CORS，加了反而整部播不出來
    }
    box.innerHTML = h;
    var man = document.getElementById('wtman'), cb = document.getElementById('wtclockb');
    if (man) man.hidden = !R.manual;
    if (cb) { cb.classList.toggle('man', R.manual && !R.live); cb.disabled = !R.manual || R.live; }   // 直播沒有「播到哪」，時鐘只算看了多久
    if (!R.comp && src.kind === 'yt') {
      var fr = document.getElementById('wtfr'), n = 0;
      R.ytReady = false;
      clearInterval(R.ytT);
      var hello = function () { try { fr.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'wt', channel: 'widget' }), '*'); } catch (e) { /* 略過 */ } };
      fr.addEventListener('load', function () { hello(); clearInterval(R.ytT); R.ytT = setInterval(function () { if (R.ytReady || ++n > 24 || S.room !== R) { clearInterval(R.ytT); return; } hello(); }, 500); });
    }
    var vid = document.getElementById('wtvid');
    if (vid) {
      if (R.subs && R.subs.length) try {
        var tr = document.createElement('track'); tr.kind = 'subtitles'; tr.label = '字幕'; tr.srclang = 'zh'; tr.default = true;
        R.vttUrl = URL.createObjectURL(new Blob([subsVtt(R.subs)], { type: 'text/vtt' })); tr.src = R.vttUrl; vid.appendChild(tr);
      } catch (e) { /* 略過 */ }
      vid.addEventListener('timeupdate', function () { R.t = vid.currentTime; });
      vid.addEventListener('durationchange', function () { if (isFinite(vid.duration)) R.dur = vid.duration; });
      vid.addEventListener('play', function () { setPlaying(true); });
      vid.addEventListener('pause', function () { if (!vid.ended) setPlaying(false); });
      vid.addEventListener('ended', function () { onEnded(); });
      vid.addEventListener('error', function () {
        if (S.room !== R) return;
        if (src.kind === 'video') { R.comp = true; R.compWhy = '這個影片檔在這裡播不了'; renderScreen(); paint(); }
        else toast('這部影片的格式這台裝置播不了');
      });
    }
  }
  function tip(text, btn, act) {
    var feed = document.getElementById('wtfeed'); if (!feed) return;
    var old = document.getElementById('wttip'); if (old) old.remove();
    feed.insertAdjacentHTML('beforeend', '<div class="wt-tip" id="wttip"><p>' + esc(text) + '</p>' + (btn ? '<button type="button" data-w="' + act + '">' + esc(btn) + '</button>' : '') + '</div>');
    scrollFeed(true);
  }
  function setComp(on, why) {
    var R = S.room; if (!R) return;
    R.comp = !!on; R.compWhy = on ? (why || '') : '';
    var t = document.getElementById('wttip'); if (t) t.remove();
    renderScreen(); paint();
    if (!on && R.src.kind === 'bili') tip('放回來了。開始播的時候按一下左邊的 ▶，' + S.ch.name + ' 才知道你們看到哪。', '播不出來？改成陪看', 'comp');
  }

  // ---------- 進度與狀態 ----------
  function setText(el, t) { if (el && el.textContent !== t) el.textContent = t; }
  function paint() {
    var R = S.room; if (!R) return;
    var st = !R.everPlayed ? (R.manual ? (R.live ? '開始看了按 ▶' : '開播後按 ▶') : '還沒開始') : R.playing ? S.ch.name + ' 在看' : R.ended ? '播完了' : '暫停中';
    setText(document.getElementById('wtclock'), mmss(R.t));
    setText(document.getElementById('wtstate'), st);
    var lv = document.getElementById('wtlive'); if (lv) lv.classList.toggle('on', R.playing);
    var m = document.getElementById('wtman');
    if (m && !m.hidden) {
      var k = R.playing ? 'on' : R.everPlayed ? 'paused' : 'idle';
      if (m.getAttribute('data-k') !== k) { m.setAttribute('data-k', k); m.className = 'wt-play ' + k; m.innerHTML = svg(R.playing ? IC.pause : IC.play); m.setAttribute('aria-label', R.playing ? '暫停計時' : R.everPlayed ? '繼續計時' : '開始計時'); }
    }
  }
  function setPlaying(on) {
    var R = S.room; if (!R) return;
    on = !!on;
    if (R.playing === on) { paint(); return; }
    var now = Date.now();
    R.playing = on;
    if (on) {
      if (!R.everPlayed) { R.everPlayed = true; R.firstPlayAt = now; R.lastAct = now; R.gapMs = gap(true); var tp = document.getElementById('wttip'); if (tp && R.src.kind === 'bili') tp.classList.add('dim'); }
      else if (R.pausedAt && now - R.pausedAt > 45000 && !R.ended) queueEv('resume', 2500);
      if (R.ev && R.ev.type === 'pause') R.ev = null;
      R.holdUntil = Math.max(R.holdUntil, now + 8000);
      if (R.ended) { R.ended = false; R.nearEnd = false; if (R.endSent) { R.endSent = false; var eb = document.getElementById('wtend'); if (eb) eb.textContent = '看完了'; } }   // 播完又重播
      R.pausedAt = 0;
    } else {
      R.pausedAt = now;
      if (R.ev && R.ev.type === 'resume') R.ev = null;
      if (!R.ended && R.t > 15) queueEv('pause', 6000);
    }
    R.prevT = -1;
    paint();
  }
  function manualSet(on) {
    var R = S.room; if (!R || !R.manual) return;
    R.extClock = on ? Date.now() : 0;
    setPlaying(on);
  }
  function nudge(d) {
    var R = S.room; if (!R) return;
    R.t = d === 0 ? 0 : Math.max(0, R.t + d);
    if (R.playing) R.extClock = Date.now();
    paint();
    var el = document.getElementById('wtsynct'); if (el) el.textContent = mmss(R.t);
  }
  function onEnded() {
    var R = S.room; if (!R || R.ended) return;
    R.ended = true; R.ev = null;
    setPlaying(false);
    if (S.talk && !R.endSent && !R.holdFail) finish(true);
  }
  function tick() {
    var R = S.room; if (!R) return;
    var now = Date.now();
    if (R.manual && R.playing && R.extClock) { R.t += (now - R.extClock) / 1000; R.extClock = now; }
    paint();
    if (!R.manual) {
      // 跳進度：時間跟牆上的鐘對不起來
      if (R.prevT >= 0 && R.everPlayed && now - R.firstPlayAt > 5000) {
        var exp = R.prevT + (R.playing ? (now - R.prevWall) / 1000 : 0), d = R.t - exp;
        if (Math.abs(d) > 20) queueEv(d > 0 ? 'forward' : 'back', 3000);
      }
      R.prevT = R.t; R.prevWall = now;
      if (!R.nearEnd && R.playing && R.dur >= 180 && R.dur - R.t <= Math.max(30, Math.min(90, R.dur * 0.06)) && R.dur - R.t > 6) { R.nearEnd = true; queueEv('near_end', 500, true); }
    }
    if (!S.talk || R.pending || R.holdFail || speaking() || userBusy() || R.endSent || !onTop()) return;
    if (R.ev && now >= R.ev.at) {
      var e = R.ev; R.ev = null;
      if ((e.type === 'pause' && R.playing) || (e.type !== 'pause' && e.type !== 'near_end' && !R.playing)) return;   // 情況已經變了
      if (e.type === 'near_end' && !R.playing) return;
      fire(e.type); return;
    }
    if (R.playing && now >= R.lastAct + R.gapMs && now >= R.holdUntil) fire('idle');
  }

  // ---------- 主動搭話 ----------
  var GAP = { quiet: [150, 240], normal: [50, 90], chatty: [24, 42] }, FIRST = { quiet: [60, 90], normal: [20, 32], chatty: [10, 18] }, BACK = [1, 1, 1.25, 1.6, 2.1, 2.8];
  // 兩句之間要安靜多久（毫秒）：頻率 × 角色的主動度 × 沒被回應時的退讓，再加一點隨機
  function gap(first) {
    var R = S.room, r = (first ? FIRST : GAP)[S.freq] || GAP.normal;
    var a = (S.ch && S.ch.data && typeof S.ch.data.activeness === 'number') ? S.ch.data.activeness : 50;
    var k = (1.25 - Math.max(0, Math.min(100, a)) / 200) * (first ? 1 : BACK[Math.min(BACK.length - 1, R ? R.unanswered : 0)]);
    return rnd(r[0], r[1]) * k * 1000;
  }
  function touch() { var R = S.room; if (!R) return; R.lastAct = Date.now(); R.gapMs = R.everPlayed ? gap(!R.firstDone) : 9e9; }
  function queueEv(type, delay, force) {
    var R = S.room; if (!R) return;
    var now = Date.now();
    if (!force) {
      if (S.freq === 'quiet') return;                         // 安靜：只在快結束、播完時開口
      if (now - R.lastEvAt < 120000) return;                  // 剛反應過，不要每個動作都講
      if (R.ev && R.ev.type === 'near_end') return;
    }
    R.ev = { type: type, at: now + delay };
  }
  // 一起看被別的畫面蓋住（例如點通知跳去別的 App）時先不開口
  function onTop() { try { var h = W.host; return !h || ((h.current || 'Watch') === 'Watch' && !h.legacy); } catch (e) { return true; } }
  function userBusy() {
    var R = S.room; if (!R) return false;
    var now = Date.now(), inp = document.getElementById('wtin');
    if (rec || sttStop) return true;                          // 正在用說的
    if (R.composing || now - R.typedAt < 5000) return true;   // 正在打字
    if (inp && document.activeElement === inp && inp.value.trim() && now - R.typedAt < 30000) return true;   // 打到一半還沒送
    return false;
  }
  function ctx(extra) {
    var R = S.room, b = { title: R.title, site: siteOf(R.src), fast: true };
    if (R.by) b.by = R.by;
    if (R.dur > 0) b.dur = mmss(R.dur);
    if (!R.live && (R.everPlayed || R.t > 0)) b.at = mmss(R.t);
    if (extra) for (var k in extra) if (extra[k] !== undefined && extra[k] !== '') b[k] = extra[k];
    return b;
  }
  function fire(ev) {
    var R = S.room; if (!R) return;
    var now = Date.now();
    var body = ctx({ ev: ev === 'idle' ? '' : ev, desc: R.note, sub: subNear(), quiet: R.unanswered, said: R.lastUser && now - R.lastUser.at < 150000 ? R.lastUser.text : '' });
    if (S.mock) body.demo = demoLine(ev);
    R.unanswered++; R.firstDone = true;
    if (ev !== 'idle') R.lastEvAt = now;
    R.pending = true; R.lastAct = now;
    grabFrame().then(function (url) {
      if (S.room !== R) return;
      if (url) { body.frame = url; R.sawFrame = true; }
      action('watch_tick', body);
    });
  }
  // TA 開口前看一眼畫面（只有手機裡的影片、模型會看圖、設定開著）
  function grabFrame() {
    var R = S.room, v = document.getElementById('wtvid');
    if (!R || !v || R.src.kind !== 'file' || !S.look || !S.vision || S.mock || !v.videoWidth) return Promise.resolve('');
    return new Promise(function (res) {
      var done = false, out = function (u) { if (!done) { done = true; res(u || ''); } };
      setTimeout(out, 4000);
      try {
        var c = document.createElement('canvas'), k = Math.min(1, 512 / v.videoWidth);
        c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        c.toBlob(function (b) {
          if (!b) { out(''); return; }
          upload(b).then(out, function () { out(''); });
        }, 'image/jpeg', 0.72);
      } catch (e) { out(''); }
    });
  }
  function upload(blob) {
    var FD = FormData; try { if (TOP.FormData) FD = TOP.FormData; } catch (e) { FD = FormData; }
    var fd = new FD(); fd.append('file', blob, 'frame.jpg');
    return W.host.fetch('/api/upload', { method: 'POST', body: fd }).then(function (r) { return r.json(); }).then(function (d) { if (!d || !d.url) throw new Error((d && d.error) || '上傳失敗'); return d.url; });
  }
  // 示範模式（沒有 AI）：照情境挑一句現成的話，至少跟片名、進度、你剛說的話有關
  function demoLine(ev) {
    var R = S.room, t = '《' + R.title + '》', at = mmss(R.t), said = R.lastUser && Date.now() - R.lastUser.at < 150000 ? R.lastUser.text.slice(0, 18) : '';
    var P = {
      start: [t + '？光看片名我就好奇了\n開始吧，我在你旁邊', '好啊，一起看' + t + '\n我先猜，這部會讓你看到忘記時間', t + '……你怎麼找到這部的？\n播吧，我準備好了'],
      idle: ['看到 ' + at + ' 了，目前為止你最喜歡哪一段？', '我發現你看' + t + '的時候特別安靜', '這裡我想再看一次，等等可以倒回去嗎', at + ' 這一段的節奏我很喜歡', '你覺得接下來會怎麼發展？我先不猜', '看' + t + '讓我想到，我們好像很久沒有這樣一起坐著了', '剛剛那一下你有注意到嗎', '要不要喝點水？我看你都沒動', '這部比我想的還耐看'],
      said: ['你剛剛說「' + said + '」，我還在想這件事', '回到你說的「' + said + '」——看到這裡我有點懂了'],
      pause: ['怎麼停了？要去倒水嗎', '暫停一下也好，剛剛那段你覺得怎麼樣', '我等你，不急'],
      resume: ['回來了？那我們繼續', '好，接著看'],
      forward: ['欸，直接跳到 ' + at + '？中間那段你看過了嗎', '跳這麼快，是想先看結局嗎'],
      back: ['要再看一次這段嗎？我也想', '倒回來了，剛剛那裡確實值得再看'],
      near_end: ['快結束了……有點捨不得', '剩最後一點了，你猜結尾會怎麼收'],
      end: ['看完了。' + t + '比我想的還好看\n下次換我挑片，好不好', '結束了……' + t + '的後勁有點強\n謝謝你找我一起看']
    };
    var key = ev === 'idle' && said && !R.demoUsed['said:' + said] ? 'said' : (P[ev] ? ev : 'idle');
    if (key === 'said') R.demoUsed['said:' + said] = 1;
    var pool = P[key].filter(function (x) { return !R.demoUsed[x]; });
    if (!pool.length) { P[key].forEach(function (x) { delete R.demoUsed[x]; }); pool = P[key]; }
    var line = pool[Math.floor(Math.random() * pool.length)];
    R.demoUsed[line] = 1;
    return line;
  }
  // 連續失敗：不要一直打同一個壞掉的連線
  function failed(msg) {
    var R = S.room; if (!R) return;
    R.pending = false; showTyping(false); clearTimeout(R.pendT);
    R.fails++;
    R.lastAct = Date.now(); R.gapMs = Math.max(R.gapMs, 90000 * R.fails);
    var feed = document.getElementById('wtfeed');
    if (R.fails >= 3 && !R.holdFail) {
      R.holdFail = true;
      if (feed) { feed.insertAdjacentHTML('beforeend', '<div class="wt-sys err">AI 連線連續出錯，' + esc(S.ch.name) + ' 先不主動開口了。到「AI 與語音」檢查設定，修好後跟 ' + esc(S.ch.name) + ' 說句話就會恢復。</div>'); scrollFeed(true); }
    } else if (R.fails === 1 && feed) {
      feed.insertAdjacentHTML('beforeend', '<div class="wt-sys err">' + esc(S.ch.name) + ' 這句沒說出來' + (msg ? '：' + esc(String(msg).slice(0, 80)) : '') + '</div>'); scrollFeed(true);
    }
  }

  // YouTube 播放器回報時間與狀態
  window.addEventListener('message', function (e) {
    var R = S.room; if (!R || R.src.kind !== 'yt' || R.comp || !/^https:\/\/(www\.)?youtube(-nocookie)?\.com$/.test(String(e.origin))) return;
    var d = null; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (er) { return; }
    if (!d) return;
    var info = d.info;
    if (!R.ytReady) { R.ytReady = true; ytCmd('addEventListener', ['onStateChange']); ytCmd('addEventListener', ['onError']); }
    if ((d.event === 'infoDelivery' || d.event === 'initialDelivery') && info) {
      if (typeof info.currentTime === 'number') R.t = info.currentTime;
      if (typeof info.duration === 'number' && info.duration > 0) R.dur = info.duration;
      if (typeof info.volume === 'number' && !R.ducked) R.ytVol = info.volume;
      if (info.videoData) {
        if (info.videoData.author && !R.by) R.by = String(info.videoData.author).slice(0, 40);
        if (info.videoData.title && R.autoTitle) { R.autoTitle = false; R.title = String(info.videoData.title).slice(0, 80); head(); saveHist({ url: R.src.url, title: R.title, thumb: R.src.thumb || '', who: S.ch.name, at: Date.now() }); }
      }
      if (typeof info.playerState === 'number') ytState(info.playerState);
    }
    if (d.event === 'onStateChange' && typeof info === 'number') ytState(info);
    if (d.event === 'onError') { R.comp = true; R.compWhy = 'YouTube 不讓這部影片在別的網站播'; renderScreen(); paint(); }
  });
  function ytState(s) { if (s === 1) setPlaying(true); else if (s === 2) setPlaying(false); else if (s === 0) onEnded(); }
  function ytCmd(func, args) { var fr = document.getElementById('wtfr'); if (!fr || !S.room || S.room.src.kind !== 'yt' || S.room.comp) return; try { fr.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: args || [] }), '*'); } catch (e) { /* 略過 */ } }
  // TA 說話時把影片壓低一點（能控制音量的來源：YouTube、手機裡的影片、影片檔；B 站的播放器控制不了）
  function duck(on) {
    var R = S.room; if (!R || !!R.ducked === !!on) return;
    R.ducked = !!on;
    ytCmd('setVolume', [on ? Math.round(Math.max(8, (R.ytVol || 100) * 0.3)) : (R.ytVol || 100)]);
    var v = document.getElementById('wtvid');
    if (v) try { if (on) { R.vidVol = v.volume; v.volume = Math.max(0.05, v.volume * 0.3); } else if (typeof R.vidVol === 'number') v.volume = R.vidVol; } catch (e) { /* iPhone 的音量只能用實體鍵 */ }
  }
  // 點了 B 站播放器（焦點跑進 iframe）＝大概是按了播放：第一次幫忙開始計時，之後交給 ▶
  window.addEventListener('blur', function () {
    var R = S.room; if (!R || !R.manual || R.comp || R.everPlayed) return;
    setTimeout(function () { var fr = document.getElementById('wtfr'); if (fr && document.activeElement === fr && S.room === R && !R.everPlayed) manualSet(true); }, 0);
  });

  // ---------- 對話 ----------
  function action(type, body) {
    var R = S.room; if (!R || !S.conv) return Promise.resolve();
    R.pending = true; R.lastAct = Date.now(); showTyping(true);
    clearTimeout(R.pendT); R.pendT = setTimeout(function () { if (S.room === R && R.pending) { R.pending = false; showTyping(false); } }, 45000);
    body = body || ctx();
    body.type = type;
    return W.api('/api/conversations/' + encodeURIComponent(S.conv.id) + '/action', { body: body }).catch(function (e) { if (S.room === R) failed(e && e.message); });
  }
  function userSpoke(text) {
    var R = S.room; if (!R) return;
    if (text) R.lastUser = { text: text, at: Date.now() };
    R.unanswered = 0; R.fails = 0; R.holdFail = false;
    R.pending = true; touch(); showTyping(true);
    clearTimeout(R.pendT); R.pendT = setTimeout(function () { if (S.room === R && R.pending) { R.pending = false; showTyping(false); } }, 45000);
  }
  function sendText() {
    var R = S.room, inp = document.getElementById('wtin'); if (!R || !inp) return;
    var t = inp.value.trim(); if (!t) return;
    inp.value = ''; R.typedAt = 0;
    userSpoke(t);
    W.api('/api/conversations/' + encodeURIComponent(S.conv.id) + '/messages', { body: { text: t, fast: true } }).catch(function (e) { R.pending = false; showTyping(false); toast(e && e.message ? e.message : '沒有送出'); });
  }
  function nearBottom() { var f = document.getElementById('wtfeed'); return !f || f.scrollHeight - f.scrollTop - f.clientHeight < 90; }
  function scrollFeed(force) {
    var f = document.getElementById('wtfeed'); if (!f) return;
    if (force) { try { f.scrollTo({ top: f.scrollHeight, behavior: 'smooth' }); } catch (e) { f.scrollTop = f.scrollHeight; } newPill(false); }
  }
  function newPill(on) { var p = document.getElementById('wtnew'); if (p) p.hidden = !on; }
  function addMsg(m) {
    var R = S.room, feed = document.getElementById('wtfeed'); if (!R || !feed) return;
    if (m.createdAt && m.createdAt < R.since - 3000) return;
    if (m.meta && m.meta.watchFrame) return;                 // 給 TA 看的那一幕，不進對話
    var mine = m.sender === 'user', id = 'wtm-' + m.id, txt = String(m.content || '');
    if (m.kind === 'system' && m.meta && m.meta.error) { if (!R.msgs[m.id]) { R.msgs[m.id] = 1; failed(txt.replace(/^（|）$/g, '').replace(/^.*?：/, '')); } return; }
    if (m.kind === 'action') { if (!R.msgs[m.id]) { R.msgs[m.id] = 1; var stick0 = nearBottom(); feed.insertAdjacentHTML('beforeend', '<div class="wt-sys">' + esc(txt) + '</div>'); keepTyping(feed); if (stick0) scrollFeed(true); } return; }
    if (m.kind !== 'text' && m.kind !== 'voice' && m.kind !== 'image') return;
    if (!mine && m.sender !== S.ch.id) return;
    var body;
    if (m.kind === 'image') { var u = /^\/uploads\//.test(txt) ? txt : (m.meta && (m.meta.url || m.meta.image)) || ''; var cap = (m.meta && (m.meta.caption || m.meta.text)) || ''; body = (u ? '<img class="shot" ' + (u.charAt(0) === '/' ? 'data-u="' : 'src="') + esc(u) + '" alt="影片截圖">' : '') + esc(cap); }
    else body = esc(txt);
    var el = document.getElementById(id), stick = mine || nearBottom();
    if (el) { var bb = el.querySelector('.b'); if (bb && bb.innerHTML !== body) bb.innerHTML = body; }
    else {
      var first = !mine && !!feed.querySelector('.wt-typing:not(.out)'), saw = !mine && !!R.sawFrame;
      if (saw) R.sawFrame = false;
      feed.insertAdjacentHTML('beforeend', '<div class="wt-m' + (mine ? ' me' : first ? ' from' : '') + '" id="' + id + '">' + (mine ? '' : '<img src="' + esc(av(S.ch)) + '" alt="">') +
        '<div><div class="t"><span>' + (R.live || (!R.everPlayed && R.t < 1) ? '' : mmss(R.t)) + '</span>' + (saw ? svg(IC.eye, 'eye') + '<span class="sr">看了畫面</span>' : '') + (mine ? '' : '<i class="wt-wave" aria-hidden="true"><i></i><i></i><i></i></i>') + '</div><div class="b">' + body + '</div></div></div>');
    }
    keepTyping(feed);
    if (m.kind === 'image') loadShots(document.getElementById(id));
    if (stick) scrollFeed(true); else if (!mine) newPill(true);
    if (!mine) {
      R.pending = false; R.fails = 0; clearTimeout(R.pendT); showTyping(false);
      R.lastAct = Date.now();
      if (!(m.meta && m.meta.fix)) say(m.id, txt);
    }
  }
  // /uploads/… 的圖要經過外殼裡的後端才拿得到（直接放進 <img> 會破圖）
  function loadShots(el) {
    if (!el) return;
    Array.prototype.forEach.call(el.querySelectorAll('img[data-u]'), function (img) {
      var u = img.getAttribute('data-u'); img.removeAttribute('data-u');
      W.host.fetch(u).then(function (r) { return r.ok ? r.blob() : null; }).then(function (b) {
        if (!b || !S.room) return;
        var o = URL.createObjectURL(b); S.room.blobs.push(o); img.src = o;
      }).catch(function () { /* 留著替代文字 */ });
    });
  }
  function keepTyping(feed) { var t = feed.querySelector('.wt-typing:not(.out)'); if (t) feed.appendChild(t); }
  function showTyping(on) {
    var feed = document.getElementById('wtfeed'); if (!feed) return;
    var t = feed.querySelector('.wt-typing:not(.out)');
    if (on && !t) {
      var stick = nearBottom();
      feed.insertAdjacentHTML('beforeend', '<div class="wt-typing" role="status" aria-label="' + esc(S.ch.name) + ' 正在想要說什麼"><img src="' + esc(av(S.ch)) + '" alt=""><span><i></i><i></i><i></i></span></div>');
      if (stick) scrollFeed(true);
    }
    if (!on && t) { t.classList.add('out'); setTimeout(function () { t.remove(); }, 180); }
  }
  function removeMsgs(ids) { (ids || []).forEach(function (id) { var el = document.getElementById('wtm-' + id); if (el) el.remove(); }); }
  if (W && W.on) W.on(function (ev) {
    if (!ev || !S.conv || !S.room) return;
    if ((ev.type === 'message' || ev.type === 'message_update') && ev.message && ev.message.conversationId === S.conv.id) addMsg(ev.message);
    if (ev.type === 'messages_removed' && ev.conversationId === S.conv.id) removeMsgs(ev.ids);
    if (ev.type === 'typing' && ev.conversationId === S.conv.id) {
      showTyping(!!ev.on || S.room.pending);
      if (!ev.on && !S.room.pending && !speaking()) touch();   // TA 這一輪說完了：從現在開始算下一次的間隔
    }
  });

  // ---------- TA 的聲音 ----------
  // iPhone／iPad：語音合成要等幾秒，等完才新建播放器會被系統擋掉。所以在「開始一起看」那次點擊裡先解鎖同一個播放器，之後一直用它。
  var SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
  var VO = { el: null, ok: false, warm: false, q: [], cur: null, seen: {} };
  function voUnlock() {
    try { if (TOP.YWAudioUnlock) TOP.YWAudioUnlock(); } catch (e) { /* 略過 */ }
    try {
      if (!VO.el) { VO.el = new Audio(); VO.el.preload = 'auto'; VO.el.setAttribute('playsinline', ''); }
      if (!VO.ok && !VO.cur) {
        VO.el.src = SILENT;
        var p = VO.el.play();
        if (p && p.then) p.then(function () { VO.ok = true; }, function (e) { if (!e || e.name !== 'NotAllowedError') VO.ok = true; });
        else VO.ok = true;
      }
    } catch (e) { /* 略過 */ }
    try {
      if (!VO.warm && window.speechSynthesis && window.SpeechSynthesisUtterance) { VO.warm = true; var u = new SpeechSynthesisUtterance(' '); u.volume = 0; window.speechSynthesis.speak(u); }
    } catch (e) { /* 略過 */ }
  }
  root.addEventListener('click', voUnlock, true);
  function speaking() { return !!VO.cur || VO.q.length > 0; }
  function sayText(t) { return String(t || '').replace(/\[\[[^\]]*\]\]/g, '').replace(/[（(][^）)]{0,40}[）)]/g, '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 260); }
  function say(id, txt) {
    if (!S.voice || !S.room) return;
    var t = sayText(txt); if (!t) return;
    if (VO.seen[id]) { VO.q.forEach(function (it) { if (it.id === id && !it.started) it.text = t; }); return; }
    VO.seen[id] = 1;
    var it = { id: id, text: t, at: Date.now(), p: null, started: false };
    var vo = (S.ch.data && S.ch.data.voice) || {};
    if (vo.provider && vo.provider !== 'browser') it.p = tts(t);
    VO.q.push(it);
    pump();
  }
  function tts(text) {
    var ctl = window.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (ctl) ctl.abort(); }, 15000);
    return W.host.fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text, characterId: S.ch.id }), signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.status === 200 ? r.blob() : null; }).then(function (b) { clearTimeout(tm); return b && b.size > 64 ? b : null; }, function () { clearTimeout(tm); return null; });
  }
  function pump() {
    if (VO.cur) return;
    var it = VO.q.shift();
    if (!it) { voIdle(); return; }
    if (Date.now() - it.at > 30000) { pump(); return; }       // 等太久的話不說了，免得對不上畫面
    VO.cur = it;
    var done = false, fin = function () { if (done) return; done = true; markSay(it.id, false); if (VO.cur === it) VO.cur = null; pump(); };
    (it.p || Promise.resolve(null)).then(function (blob) {
      if (!S.room || !S.voice || VO.cur !== it) { fin(); return; }
      it.started = true; markSay(it.id, true); duck(true);
      if (avBtn) avBtn.classList.add('say');
      if (blob) playBlob(blob, fin, function () { speakSys(it.text, fin); });
      else speakSys(it.text, fin);
    });
  }
  function voIdle() {
    duck(false);
    if (avBtn) avBtn.classList.remove('say');
    if (S.room && !S.room.pending) touch();                   // 說完了才開始算下一次的間隔
  }
  function markSay(id, on) { var el = document.getElementById('wtm-' + id); if (el) el.classList.toggle('say', !!on); }
  function playBlob(blob, ok, bad) {
    var a = VO.el || (VO.el = new Audio()), url = URL.createObjectURL(blob), over = false;
    var end = function (f) { if (over) return; over = true; a.onended = a.onerror = null; clearTimeout(wd); try { URL.revokeObjectURL(url); } catch (e) { /* 略過 */ } f(); };
    var wd = setTimeout(function () { end(ok); }, 45000);
    a.onended = function () { end(ok); };
    a.onerror = function () { end(bad); };
    try { a.pause(); a.src = url; var p = a.play(); if (p && p.catch) p.catch(function () { end(bad); }); } catch (e) { end(bad); }
  }
  function speakSys(text, done) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) { done(); return; }
    try {
      var v = (S.ch.data && S.ch.data.voice) || {}, u = new SpeechSynthesisUtterance(text), over = false;
      var end = function () { if (over) return; over = true; clearTimeout(wd); done(); };
      var wd = setTimeout(end, 5000 + text.length * 380);
      u.lang = v.language || 'zh-TW'; u.rate = +v.rate || 1; u.pitch = +v.pitch || 1;
      var pick = (window.speechSynthesis.getVoices() || []).filter(function (x) { return x.name === v.browserVoice; })[0]; if (pick) u.voice = pick;
      u.onend = u.onerror = end;
      VO.utt = u;   // 留著，不然有些瀏覽器唸到一半就被回收、收不到結束事件
      window.speechSynthesis.speak(u);
    } catch (e) { done(); }
  }
  function voStop() {
    VO.q.length = 0;
    var it = VO.cur; VO.cur = null;
    if (it) markSay(it.id, false);
    try { if (VO.el) { VO.el.onended = VO.el.onerror = null; VO.el.pause(); } } catch (e) { /* 略過 */ }
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* 略過 */ }
    if (S.room) duck(false);
    if (avBtn) avBtn.classList.remove('say');
  }

  // 截一張給 TA 看（手機裡的影片）
  function shot() {
    var v = document.getElementById('wtvid'), R = S.room; if (!v || !R) return;
    try {
      var c = document.createElement('canvas'), w = v.videoWidth || 640, h = v.videoHeight || 360, k = Math.min(1, 960 / w);
      c.width = Math.round(w * k); c.height = Math.round(h * k);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      c.toBlob(function (b) {
        if (!b) { toast('這一幕截不下來'); return; }
        upload(b).then(function (url) {
          userSpoke('');
          return W.api('/api/conversations/' + encodeURIComponent(S.conv.id) + '/messages', { body: { text: '（一起看到 ' + mmss(R.t) + ' 的這一幕）', image: url, fast: true } });
        }).catch(function (e) { R.pending = false; showTyping(false); toast(e && e.message ? e.message : '沒有傳出去'); });
      }, 'image/jpeg', 0.85);
    } catch (e) { toast('這部影片不允許截圖'); }
  }
  // 用說的
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null, sttStop = null;
  function cloudStt() { try { var Y = TOP.YWSTT; return Y && Y.use && Y.use() ? Y : null; } catch (e) { return null; } }
  function canMic() { return !!SR || !!cloudStt(); }
  function micOff() { var b = document.getElementById('wtmic'); if (b) b.classList.remove('rec'); rec = null; sttStop = null; if (S.room) S.room.typedAt = Date.now() - 3000; }
  function mic() {
    var b = document.getElementById('wtmic'), inp = document.getElementById('wtin'); if (!b || !inp) return;
    if (rec) { try { rec.stop(); } catch (e) { /* 略過 */ } return; }
    if (sttStop) { try { sttStop(); } catch (e) { /* 略過 */ } micOff(); return; }
    var Y = cloudStt();
    if (Y) {
      b.classList.add('rec');
      try { sttStop = Y.listen(function (t) { micOff(); if (t && document.getElementById('wtin')) { document.getElementById('wtin').value = t; sendText(); } }, function () {}, false); }
      catch (e) { micOff(); toast('這台裝置不能用語音輸入'); }
      setTimeout(function () { if (sttStop) { try { sttStop(); } catch (e) { /* 略過 */ } micOff(); } }, 32000);
      return;
    }
    if (!SR) { toast('這台裝置不能用語音輸入'); return; }
    try {
      rec = new SR(); rec.lang = lsGet('yw_asr_lang', 'zh-TW'); rec.interimResults = true;
      rec.onresult = function (e) { var t = ''; for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; var x = document.getElementById('wtin'); if (!x) return; x.value = t; if (e.results[e.results.length - 1].isFinal) sendText(); };
      rec.onend = micOff;
      rec.onerror = function (e) { if (e && (e.error === 'no-speech' || e.error === 'aborted')) return; toast(e && (e.error === 'not-allowed' || e.error === 'service-not-allowed') ? '麥克風沒有開放權限' : '沒有聽清楚，再試一次'); };
      b.classList.add('rec'); rec.start();
    } catch (e) { micOff(); toast('這台裝置不能用語音輸入'); }
  }

  // ---------- 看完 ----------
  function recentLines() {
    return Array.prototype.slice.call(document.querySelectorAll('#wtfeed .wt-m')).slice(-6).map(function (el) { return (el.classList.contains('me') ? '你：' : S.ch.name + '：') + el.querySelector('.b').textContent; }).join('／').slice(0, 200);
  }
  // stay＝影片自己播完，留在放映廳聽 TA 說完；不然就是按了「看完了」，回聊天室
  function finish(stay) {
    var R = S.room; if (!R) return Promise.resolve();
    var p = Promise.resolve();
    if (!R.endSent) {
      R.endSent = true; R.ev = null;
      p = action('watch_end', ctx({ note: recentLines(), demo: S.mock ? demoLine('end') : undefined }));
      var eb = document.getElementById('wtend'); if (eb) eb.textContent = '回聊天室';
    }
    if (stay) return p;
    return p.then(function () {
      var cid = S.conv.id;
      stopRoom(); setup();
      lsSet('warmth.openConv', JSON.stringify({ id: cid, t: Date.now() }));
      toast('回到聊天室繼續聊');
      setTimeout(function () { W.back(); }, 600);
    });
  }
  function stopRoom() {
    var R = S.room; if (!R) return;
    clearInterval(R.loop); clearInterval(R.ytT); clearTimeout(R.pendT);
    S.room = null;
    voStop();
    if (rec) try { rec.abort(); } catch (e) { /* 略過 */ }
    if (sttStop) try { sttStop(); } catch (e) { /* 略過 */ }
    rec = null; sttStop = null;
    if (R.src.blobUrl) try { URL.revokeObjectURL(R.src.blobUrl); } catch (e) { /* 略過 */ }
    if (R.vttUrl) try { URL.revokeObjectURL(R.vttUrl); } catch (e) { /* 略過 */ }
    (R.blobs || []).forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* 略過 */ } });
    VO.seen = {};
  }

  // ---------- 底部面板 ----------
  var sheetT = 0;
  function openSheet(html, label) {
    clearTimeout(sheetT);
    sheetWrap.hidden = false; sheetWrap.classList.remove('out');
    sheetWrap.innerHTML = '<div class="wt-dim" data-w="close"></div><div class="wt-sheet" role="dialog" aria-modal="true" aria-label="' + esc(label) + '"><i class="grab" aria-hidden="true"></i>' + html + '</div>';
    var f = sheetWrap.querySelector('[data-first]') || sheetWrap.querySelector('button'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  function closeSheet() {
    if (sheetWrap.hidden) return;
    sheetWrap.classList.add('out');
    clearTimeout(sheetT); sheetT = setTimeout(function () { sheetWrap.hidden = true; sheetWrap.classList.remove('out'); sheetWrap.innerHTML = ''; }, 240);
  }
  var FQ = { quiet: ['安靜', '幾分鐘才說一句，多半把時間留給片子；快結束和看完的時候會開口。'], normal: ['普通', '大約一兩分鐘說一句。'], chatty: ['話多', '半分鐘左右就想講點什麼，用的 AI 額度也比較多。'] };
  function paintTalk() {
    var w = document.getElementById('wttalk'); if (!w) return;
    w.classList.toggle('off', !S.talk);
    w.querySelector('.tg').setAttribute('aria-pressed', String(S.talk));
    setText(document.getElementById('wtfq'), S.talk ? FQ[S.freq][0] : '不主動');
  }
  function talkSheet() {
    var nm = esc(S.ch.name), R = S.room, canLook = !!R && R.src.kind === 'file';
    var h = '<div class="wt-shead"><h3>' + nm + ' 多常開口</h3><button type="button" class="wt-sw" role="switch" data-w="talk" aria-checked="' + S.talk + '" aria-label="主動搭話"></button></div>' +
      '<div class="wt-seg' + (S.talk ? '' : ' dis') + '" role="radiogroup" aria-label="搭話頻率" data-v="' + S.freq + '" id="wtseg"><i class="th" aria-hidden="true"></i>' +
      ['quiet', 'normal', 'chatty'].map(function (k) { return '<button type="button" role="radio" data-w="setfreq" data-f="' + k + '" aria-checked="' + (S.freq === k) + '"' + (S.freq === k ? ' data-first' : '') + '>' + FQ[k][0] + '</button>'; }).join('') + '</div>' +
      '<p class="wt-sdesc" id="wtsdesc"></p><p class="wt-sfoot">你在打字或說話的時候 ' + nm + ' 不會插嘴；一直沒回，' + nm + ' 會自己慢下來。</p>' +
      (canLook ? '<button type="button" class="wt-row" role="switch" data-w="look" aria-checked="' + S.look + '"><span><b>開口前先看一眼畫面</b><small>' + (S.mock ? '示範模式看不到畫面，設定好 AI 之後才有用。' : S.vision ? '截一張現在的畫面給 ' + nm + ' 看，看完就刪，不會留在聊天室。' : '現在用的 AI 模型不會看圖，開了也看不到。') + '</small></span><i class="wt-sw" aria-hidden="true"></i></button>' : '');
    openSheet(h, '搭話設定');
    paintSheetTalk();
  }
  function paintSheetTalk() {
    var seg = document.getElementById('wtseg'), d = document.getElementById('wtsdesc'); if (!seg || !d) return;
    seg.setAttribute('data-v', S.freq); seg.classList.toggle('dis', !S.talk);
    Array.prototype.forEach.call(seg.querySelectorAll('button'), function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-f') === S.freq)); b.tabIndex = S.talk ? 0 : -1; });
    var sw = sheetWrap.querySelector('.wt-shead .wt-sw'); if (sw) sw.setAttribute('aria-checked', String(S.talk));
    d.textContent = S.talk ? FQ[S.freq][1] : S.ch.name + ' 不會自己開口；你說話，' + S.ch.name + ' 還是會回。';
  }
  function setTalk(on) {
    S.talk = !!on; lsSet('warmth.watch.talk', S.talk ? 'on' : 'off');
    var R = S.room;
    if (R) { R.ev = null; if (S.talk) { R.unanswered = 0; R.holdFail = false; R.fails = 0; R.lastAct = Math.max(R.lastAct, Date.now() - R.gapMs + 12000); } }
    paintTalk(); paintSheetTalk();
  }
  function setFreq(f) {
    if (!FQ[f]) return;
    S.freq = f; lsSet('warmth.watch.freq', f);
    if (!S.talk) setTalk(true);
    var R = S.room; if (R) { R.unanswered = 0; if (R.everPlayed) R.gapMs = gap(!R.firstDone); }
    paintTalk(); paintSheetTalk();
  }
  function syncSheet() {
    var R = S.room; if (!R || !R.manual) return;
    var bili = R.src.kind === 'bili';
    var h = '<div class="wt-shead"><h3>對時</h3></div><p class="wt-sdesc">' + (bili ? 'B 站的播放器' : '外面的播放器') + '不會告訴我們播到哪裡。差太多的時候在這裡調，' + esc(S.ch.name) + ' 才跟得上。</p>' +
      '<div class="wt-sync"><button type="button" data-w="nudge" data-d="-60">−1 分</button><button type="button" data-w="nudge" data-d="-10">−10 秒</button><b id="wtsynct">' + mmss(R.t) + '</b><button type="button" data-w="nudge" data-d="10" data-first>+10 秒</button><button type="button" data-w="nudge" data-d="60">+1 分</button></div>' +
      '<div class="wt-srow"><button type="button" class="wt-link" data-w="nudge" data-d="0">從頭算起</button>' + (!R.comp && bili ? '<button type="button" class="wt-link" data-w="comp">播不出來？改成陪看</button>' : '') + '</div>';
    openSheet(h, '對時');
  }
  function leaveSheet() {
    openSheet('<div class="wt-shead"><h3>要離開放映廳嗎？</h3></div><p class="wt-sdesc">現在離開，這次一起看就停在這裡，聊過的話都還在聊天室。</p><div class="wt-sbtns"><button type="button" class="wt-btn" data-w="close" data-first>留下來</button><button type="button" class="wt-btn p" data-w="leave">離開</button></div>', '離開放映廳');
  }
  function pickChar() {
    if (S.room) { toast('看完再換人'); return; }
    openSheet('<div class="wt-shead"><h3>和誰一起看？</h3></div>' + S.chars.map(function (c) { return '<button type="button" class="wt-pick' + (S.ch && c.id === S.ch.id ? ' on' : '') + '" data-w="pick" data-id="' + esc(c.id) + '"><img src="' + esc(av(c)) + '" alt=""><b>' + esc(c.name) + '</b></button>'; }).join(''), '和誰一起看');
  }

  // ---------- 動作 ----------
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-w]'); if (!b || !root.contains(b)) return;
    var a = b.getAttribute('data-w'), R = S.room;
    if (a === 'back') { if (!sheetWrap.hidden) closeSheet(); else if (R) leaveSheet(); else W.back(); }
    else if (a === 'leave') { closeSheet(); setup(); }
    else if (a === 'file') document.getElementById('wtfile').click();
    else if (a === 'sub') { var sf = document.getElementById('wtsubf'); sf.value = ''; sf.click(); }
    else if (a === 'paste') {
      var ui = document.getElementById('wturl');
      var no = function () { ui.focus(); toast('長按輸入框就能貼上'); };
      try { navigator.clipboard.readText().then(function (t) { if (t && t.trim()) { ui.value = t.trim(); recog(); } else no(); }, no); } catch (er) { no(); }
    }
    else if (a === 'start') {
      var url = document.getElementById('wturl').value, title = document.getElementById('wttitle').value.trim(), note = document.getElementById('wtnote').value.trim();
      var src = null;
      if (pickedFile) { var bu = URL.createObjectURL(pickedFile); src = { kind: 'file', src: bu, blobUrl: bu, url: '' }; }
      else src = parse(url);
      if (!src) { toast(url.trim() ? '這看起來不是影片連結，再貼一次看看' : '貼上一個影片連結，或選一部手機裡的影片'); return; }
      if (!S.conv) { toast('還找不到和 ' + (S.ch ? S.ch.name : 'TA') + ' 的聊天室'); return; }
      b.disabled = true;
      var subs = pickedSubs ? pickedSubs.cues : null;
      (src.kind === 'yt' && !title ? ytMeta(src.id) : Promise.resolve({})).then(function (d) {
        pickedFile = null;
        var t = title || (d && d.title) || (src.kind === 'yt' ? '' : src.title) || '';
        startRoom(src, t || (src.kind === 'yt' ? 'YouTube 影片' : src.kind === 'bili' ? (src.sub === 'live' ? 'bilibili 直播' : 'bilibili 影片') : '一部影片'), note, { autoTitle: !t, by: (d && d.author_name) || '', subs: subs });
      });
    }
    else if (a === 'again') { var x = hist()[+b.getAttribute('data-i')]; if (!x) return; var s2 = parse(x.url); if (!s2) { toast('手機裡的影片要重新選一次'); return; } if (!S.conv) return; startRoom(s2, x.title, '', {}); }
    else if (a === 'manual') { if (R) manualSet(!R.playing); }
    else if (a === 'sync') syncSheet();
    else if (a === 'nudge') nudge(+b.getAttribute('data-d'));
    else if (a === 'comp') { closeSheet(); setComp(true, '改成陪看了'); }
    else if (a === 'embed') setComp(false);
    else if (a === 'open') { /* 連結自己會開；回來之後按 ▶ */ }
    else if (a === 'talk') { setTalk(!S.talk); if (!b.classList.contains('wt-sw')) toast(S.talk ? S.ch.name + ' 會自己找話聊' : S.ch.name + ' 先不主動開口'); }
    else if (a === 'freq') talkSheet();
    else if (a === 'setfreq') setFreq(b.getAttribute('data-f'));
    else if (a === 'look') { S.look = !S.look; lsSet('warmth.watch.look', S.look ? 'on' : 'off'); b.setAttribute('aria-checked', String(S.look)); }
    else if (a === 'voice') {
      S.voice = !S.voice; lsSet('warmth.watch.voice', S.voice ? 'on' : 'off');
      b.classList.toggle('on', S.voice); b.setAttribute('aria-pressed', String(S.voice));
      if (!S.voice) voStop();
      toast(S.voice ? '會唸出 ' + S.ch.name + ' 說的話' : '只顯示文字');
    }
    else if (a === 'send') sendText();
    else if (a === 'shot') shot();
    else if (a === 'mic') mic();
    else if (a === 'end') { if (R) { b.disabled = true; finish(false); } }
    else if (a === 'tobottom') scrollFeed(true);
    else if (a === 'who') pickChar();
    else if (a === 'pick') { closeSheet(); setChar(S.chars.filter(function (c) { return c.id === b.getAttribute('data-id'); })[0]); }
    else if (a === 'close') closeSheet();
  });
  function setChar(c) {
    if (!c) return Promise.resolve();
    S.ch = c;
    try { sessionStorage.setItem('warmth.watch.char', c.id); } catch (e) { /* 略過 */ }
    document.getElementById('wtav').src = av(c);
    S.vision = visionOf(c);
    return findConv(c.id).then(function (conv) { S.conv = conv; setup(); });
  }
  // 這個角色用的模型會不會看圖（供應商設定裡沒有特別關掉就當作會）
  function visionOf(c) {
    if (S.mock || !S.prov) return false;
    var list = S.prov.providers || [], want = (c && c.data && c.data.model && c.data.model.providerId) || S.prov.defaultId;
    var p = list.filter(function (x) { return x.id === want; })[0] || list.filter(function (x) { return x.id === S.prov.defaultId; })[0];
    return !!p && p.vision !== false;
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
    S.prov = r[1] || null;
    S.mock = !!(r[1] && r[1].active && r[1].active.provider === 'mock');
    var want = null; try { want = sessionStorage.getItem('warmth.watch.char'); } catch (e) { /* 略過 */ }
    var c = S.chars.filter(function (x) { return x.id === want; })[0] || S.chars[0];
    if (!c) { view.innerHTML = '<div class="wt-setup"><p class="wt-note">還沒有角色。先去角色庫認識一位吧。</p></div>'; return; }
    setChar(c);
  });
  window.addEventListener('pagehide', stopRoom);
  // 一起看的時候，TA 的回覆就在畫面上，不用再跳通知
  window.__wosViewingConv = function () { return S.room && S.conv ? S.conv.id : null; };
  // 給測試用：看得到狀態、可以把下一次開口提前（不影響平常使用）
  window.__wt = { S: S, parse: parse, describe: describe, parseSubs: parseSubs, biliEmbed: biliEmbed, soon: function (ms) { var R = S.room; if (R) { R.lastAct = Date.now() - R.gapMs + (ms || 0); R.holdUntil = 0; } }, VO: VO };
})();
