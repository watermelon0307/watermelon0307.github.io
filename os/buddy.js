/* 遊戲搭子
 * 你玩遊戲，角色坐在旁邊陪你：看得到畫面（分享螢幕／遊戲視窗，或用手機鏡頭對著螢幕）、
 * 會自己開口（吐槽、喊聲、安慰、提醒）、你可以一直開著麥克風跟 TA 聊（連麥）、卡關時給提示、
 * 高光與翻車的時刻存成拍立得，留在這台裝置的「遊戲回憶」。
 *
 * 對話走同一個聊天室、同一份記憶：TA 自己開口用 game_tick，開場／結束各記一筆（game_start／game_end）；
 * 你在這裡說的話也走 game_tick（帶 text），後端先記一筆「在玩什麼、玩了多久」再交給一般聊天的流程（危機偵測、情緒、記憶照舊）。
 * 後端的處理在 index.html（找 ywGameV1）。
 *
 * 畫面：只有在 TA 開口前截一張小圖給 TA 看（用的模型要會看圖），看完就從後端刪掉，不會留在聊天室；
 * 只有「記一下」（你按的或自動的）才會把那一張存進這台裝置（IndexedDB warmth-buddy）。
 * 畫面有大變化（換場景、過場、開戰）時 TA 可能會接一句；畫面很久沒動（暫停、掛機）TA 就不吵你。
 *
 * 遊戲多半開在另一個視窗：這一頁被蓋住時瀏覽器會把計時器放慢，所以節拍用一個小 Worker 來打。
 *
 * 浮窗：Document Picture-in-Picture（Chrome／Edge 116+）開一個永遠在最上層的小窗，TA 的頭像、最新一句、連麥、求助、記一下都在上面；
 *      不支援的瀏覽器改用影片子母畫面（只能看，不能按）。
 * 讓隊友聽到 TA：把 TA 的聲音輸出到一個「虛擬音訊線」（VB-CABLE、BlackHole、Voicemeeter…），
 *      再在語音軟體裡把麥克風選成那條線的輸出端。網頁本身不能直接把聲音塞進麥克風，這是唯一做得到的方法；
 *      而且只有 TA 用語音服務（不是瀏覽器內建朗讀）時才送得過去。
 *
 * 本機：warmth.buddy.cfg（設定）、warmth.buddy.games（最近玩過的遊戲名）、sessionStorage warmth.buddy.char（和誰一起玩）、
 *      IndexedDB warmth-buddy（sessions、moments）。
 */
(function () {
  'use strict';
  var W = window.WOS;
  var TOP = window; try { if (window.top && window.top.document) TOP = window.top; } catch (e) { TOP = window; }
  var root = document.getElementById('bdroot');
  var view = document.getElementById('bdview');
  var sheetWrap = document.getElementById('bdsheet');
  var toastEl = document.getElementById('bdtoast');
  var titleEl = document.getElementById('bdtitle');
  var kickEl = document.getElementById('bdkick');
  var memBtn = document.querySelector('.bd-mem');
  var memN = document.getElementById('bdmemn');

  var PAD = /iPad/.test(navigator.platform || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var MOBILE = PAD || /iPhone|iPod|Android/i.test(navigator.userAgent || '');
  var MD = navigator.mediaDevices || null;
  var CAN_SCREEN = !!(MD && MD.getDisplayMedia) && !MOBILE;
  var CAN_CAM = !!(MD && MD.getUserMedia);

  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function mmss(t) { t = Math.max(0, Math.floor(t || 0)); var h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s; }
  function av(c) { var a = (c && c.avatar) || ''; return a.charAt(0) === '/' ? '..' + a : a; }
  function svg(d, cls) { return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : '') + '>' + d + '</svg>'; }
  function isNight() { var h = new Date().getHours(); return h >= 23 || h < 6; }
  var tT = null;
  function toast(m, ms) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2600); }
  function dateStr(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes(); }

  var IC = {
    screen: '<path d="M3.5 5h17v11h-17zM9 20h6M12 16v4"/>',
    cam: '<path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"/>',
    chat: '<path d="M4.5 6h15v10h-8l-4 3.5V16h-3z"/><path d="M9 11h.01M12 11h.01M15 11h.01"/>',
    pad: '<path d="M7 9h10a3.5 3.5 0 0 1 3.4 4.3l-.7 2.9a2 2 0 0 1-3.4.9L15 15.5H9l-1.3 1.6a2 2 0 0 1-3.4-.9l-.7-2.9A3.5 3.5 0 0 1 7 9zM8.5 11.3v2.4M7.3 12.5h2.4M15.5 12h.01M17 13.5h.01"/>',
    mic: '<path d="M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v3.5"/>',
    send: '<path d="M4 12l16-7-6 16-2.5-6.5z"/>',
    help: '<path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.6M12 17h.01"/>',
    star: '<path d="M12 3.8l2.4 5.1 5.6.7-4.1 3.8 1 5.5-4.9-2.7-4.9 2.7 1-5.5L4 9.6l5.6-.7z"/>',
    oops: '<path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"/><path d="M8.5 9.5l2 1.5-2 1.5M15.5 9.5l-2 1.5 2 1.5M9 16.5c1.8-1.3 4.2-1.3 6 0"/>',
    pip: '<path d="M3.5 5.5h17v13h-17z"/><path d="M12.5 12h6v5h-6z"/>',
    gear: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><path d="M16 9.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4zM10 19.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z"/>',
    eye: '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><path d="M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    go: '<path d="M8 5.5v13l10.5-6.5z"/>',
    chev: '<path d="M9 5l7 7-7 7"/>',
    trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/>',
    down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    talk: '<path d="M4.5 6h15v10h-8l-4 3.5V16h-3z"/><path class="slash" d="M4 4l16 16"/>',
    // 搭子性格
    gentle: '<path d="M12 19.5s-7-4.3-7-9.2A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.3c0 4.9-7 9.2-7 9.2z"/>',
    roast: '<path d="M12 21c-3.6 0-6-2.4-6-5.6 0-3.4 3-5 3-8.4 2.2 1 3.4 3 3.4 4.8 1-.6 1.6-1.8 1.6-3 2.4 1.6 4 4 4 6.6 0 3.2-2.4 5.6-6 5.6z"/>',
    hype: '<path d="M4 10v4h3l5 4V6L7 10zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
    coach: '<path d="M12 3.5l7 3v5.2c0 4.3-3 7.6-7 8.8-4-1.2-7-4.5-7-8.8V6.5z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
    self: '<path d="M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
    // 頭像旁的表情小徽章
    e_cheer: '<path d="M12 3.8l2.4 5.1 5.6.7-4.1 3.8 1 5.5-4.9-2.7-4.9 2.7 1-5.5L4 9.6l5.6-.7z"/>',
    e_laugh: '<path d="M7 9.5l2 1-2 1M17 9.5l-2 1 2 1M7 14.5h10a5 5 0 0 1-10 0z"/>',
    e_shock: '<path d="M12 4v10M12 18.5h.01"/>',
    e_sad: '<path d="M12 4.5c2.5 3.4 4.5 6 4.5 8.6a4.5 4.5 0 0 1-9 0c0-2.6 2-5.2 4.5-8.6z"/>',
    e_think: '<path d="M7 12h.01M12 12h.01M17 12h.01"/>',
    e_smirk: '<path d="M7 10h3M14 9.5l3 1M8 15.5c2.5 1 5.5.6 8-1.5"/>'
  };

  // ---------- 設定 ----------
  var DEF = { voice: true, talk: true, freq: 'normal', style: 'gentle', level: 'nudge', look: true, auto: true, sink: '', both: true, src: CAN_SCREEN ? 'screen' : (CAN_CAM ? 'cam' : 'none') };
  var CFG = (function () { var o = {}; try { o = JSON.parse(lsGet('warmth.buddy.cfg', '{}')) || {}; } catch (e) { o = {}; } var c = {}; for (var k in DEF) c[k] = o[k] === undefined ? DEF[k] : o[k]; return c; })();
  if (CFG.src === 'screen' && !CAN_SCREEN) CFG.src = CAN_CAM ? 'cam' : 'none';
  if (CFG.src === 'cam' && !CAN_CAM) CFG.src = 'none';
  function saveCfg() { lsSet('warmth.buddy.cfg', JSON.stringify(CFG)); }
  var STYLES = [
    ['gentle', '溫柔陪玩', '輸了先安慰，贏了替你開心'],
    ['roast', '毒舌吐槽', '損友模式，好笑不刻薄'],
    ['hype', '熱血解說', '像實況一樣替你喊聲'],
    ['coach', '冷靜軍師', '看局勢、給具體建議'],
    ['self', '照 TA 本來的樣子', '不加陪玩風格，就是 TA']
  ];
  var LEVELS = [['nudge', '只給方向'], ['steps', '給下一步'], ['full', '直接講']];
  var FREQS = [['quiet', '安靜'], ['normal', '普通'], ['chatty', '話多']];
  function styleName(k) { for (var i = 0; i < STYLES.length; i++) if (STYLES[i][0] === k) return STYLES[i][1]; return ''; }
  function games() { try { return JSON.parse(lsGet('warmth.buddy.games', '[]')) || []; } catch (e) { return []; } }
  function saveGame(n) { if (!n) return; var g = games().filter(function (x) { return x !== n; }); g.unshift(n); lsSet('warmth.buddy.games', JSON.stringify(g.slice(0, 8))); }

  var S = { chars: [], ch: null, conv: null, prov: null, mock: false, vision: false, room: null, tagged: false, view: 'setup', pip: null };

  // ---------- 本機回憶（IndexedDB） ----------
  var DB = (function () {
    var p = null;
    function open() {
      if (p) return p;
      p = new Promise(function (res, rej) {
        if (!window.indexedDB) { rej(new Error('no idb')); return; }
        var r = indexedDB.open('warmth-buddy', 1);
        r.onupgradeneeded = function () {
          var d = r.result;
          if (!d.objectStoreNames.contains('sessions')) d.createObjectStore('sessions', { keyPath: 'id' });
          if (!d.objectStoreNames.contains('moments')) d.createObjectStore('moments', { keyPath: 'id' }).createIndex('sid', 'sid');
        };
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
      });
      return p;
    }
    function tx(store, mode, fn) {
      return open().then(function (d) {
        return new Promise(function (res, rej) {
          var t = d.transaction(store, mode), st = t.objectStore(store), out = fn(st);
          t.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); };
          t.onerror = function () { rej(t.error); };
        });
      });
    }
    return {
      put: function (store, o) { return tx(store, 'readwrite', function (s) { s.put(o); }).catch(function () { return null; }); },
      del: function (store, id) { return tx(store, 'readwrite', function (s) { s['delete'](id); }).catch(function () { return null; }); },
      all: function (store) { return tx(store, 'readonly', function (s) { return s.getAll(); }).catch(function () { return []; }); },
      get: function (store, id) { return tx(store, 'readonly', function (s) { return s.get(id); }).catch(function () { return null; }); }
    };
  })();
  function memCount() {
    DB.all('moments').then(function (l) {
      var n = (l || []).length;
      memN.hidden = !n; memN.textContent = n > 99 ? '99+' : String(n);
    });
  }

  // ---------- 角色與聊天室 ----------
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
      return W.api('/api/characters/' + encodeURIComponent(cid) + '/memories').then(function () { return W.api('/api/conversations'); }).then(pick);
    }).catch(function () { return null; });
  }
  function setChar(c) {
    if (!c) return Promise.resolve();
    S.ch = c;
    try { sessionStorage.setItem('warmth.buddy.char', c.id); } catch (e) { /* 略過 */ }
    S.vision = visionOf(c);
    return findConv(c.id).then(function (conv) { S.conv = conv; });
  }
  function hasTts() { var v = (S.ch && S.ch.data && S.ch.data.voice) || {}; return !!v.provider && v.provider !== 'browser'; }

  // ---------- 準備畫面 ----------
  function setup() {
    S.view = 'setup';
    root.classList.remove('room');
    kickEl.textContent = ''; titleEl.textContent = '遊戲搭子';
    var c = S.ch, nm = c ? c.name : 'TA', g = games();
    var why = CFG.src === 'screen' ? '按下開始後，瀏覽器會問你要分享哪個畫面：選<b>遊戲視窗</b>或<b>整個螢幕</b>。' + esc(nm) + ' 只在開口前看一眼小圖，看完就刪。'
      : CFG.src === 'cam' ? '把手機鏡頭對著電視或螢幕。' + esc(nm) + ' 只在開口前看一眼，看完就刪。' + (CAN_SCREEN ? '' : '<br>手機和平板的瀏覽器不能分享螢幕，所以用鏡頭。')
      : '不看畫面，只聊天。你可以跟 ' + esc(nm) + ' 說現在打到哪裡。';
    if (CFG.src !== 'none' && !S.vision && !S.mock) why += '<br><b>現在用的 AI 模型不會看圖</b>，' + esc(nm) + ' 只聽得到你說的話。';
    view.innerHTML = '<div class="bd-setup">' +
      '<div class="bd-hero"><h1>Play, <i>together.</i></h1><p>你玩，' + esc(nm) + ' 坐在旁邊。看得到畫面、會自己開口、可以一直連麥聊天；卡關時給提示，高光和翻車都替你記下來。</p></div>' +
      '<div class="bd-lab">和誰一起玩</div>' +
      '<div class="bd-who" role="group" aria-label="和誰一起玩">' + S.chars.map(function (x) {
        return '<button type="button" data-b="pick" data-id="' + esc(x.id) + '" aria-pressed="' + (c && x.id === c.id) + '"><span class="o"><img src="' + esc(av(x)) + '" alt="" loading="lazy"></span><span>' + esc(x.name) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="bd-lab">在玩什麼<em>可以不填</em></div>' +
      '<input class="bd-in" id="bdgame" maxlength="60" placeholder="遊戲名稱，例如：原神、艾爾登法環" autocomplete="off" value="' + esc(g[0] || '') + '">' +
      (g.length ? '<div class="bd-chips">' + g.slice(0, 6).map(function (x) { return '<button type="button" class="bd-chip" data-b="game" data-n="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>' : '') +
      '<div class="bd-lab">搭子性格</div>' +
      '<div class="bd-styles" role="group" aria-label="搭子性格">' + STYLES.map(function (s, i) {
        return '<button type="button" class="bd-sty' + (i === 4 ? ' wide' : '') + '" data-b="style" data-k="' + s[0] + '" aria-pressed="' + (CFG.style === s[0]) + '">' + svg(IC[s[0]]) + '<b>' + s[1] + '</b><small>' + s[2] + '</small></button>';
      }).join('') + '</div>' +
      '<div class="bd-lab">' + esc(nm) + ' 怎麼看畫面</div>' +
      '<div class="bd-seg" role="group" aria-label="看畫面的方式" data-wk-capsule="bd-view">' +
        '<button type="button" data-b="src" data-k="screen" aria-pressed="' + (CFG.src === 'screen') + '"' + (CAN_SCREEN ? '' : ' disabled') + '>' + svg(IC.screen) + '分享畫面</button>' +
        '<button type="button" data-b="src" data-k="cam" aria-pressed="' + (CFG.src === 'cam') + '"' + (CAN_CAM ? '' : ' disabled') + '>' + svg(IC.cam) + '鏡頭拍螢幕</button>' +
        '<button type="button" data-b="src" data-k="none" aria-pressed="' + (CFG.src === 'none') + '">' + svg(IC.chat) + '只聊天</button>' +
      '</div><p class="bd-why">' + why + '</p>' +
      '<button type="button" class="bd-go" data-b="start"' + (c && S.conv ? '' : ' disabled') + '>' + svg(IC.go) + '開始陪玩</button>' +
      (S.mock ? '<p class="bd-note demo">目前是示範模式（還沒設定 AI）：' + esc(nm) + ' 看不到畫面，會說現成的話。</p>' : '') +
      (c && !S.conv ? '<p class="bd-note">找不到和 ' + esc(nm) + ' 的聊天室，先去聊天跟 TA 說句話。</p>' : '') +
      '<button type="button" class="bd-arch" data-b="mem"><span class="stk" id="bdstk"><i></i><i></i><i></i></span><div><b>遊戲回憶</b><small id="bdarcs">一起玩過的每一場，高光和翻車都在這裡</small></div>' + svg(IC.chev) + '</button>' +
      '<p class="bd-note">建議戴耳機：遊戲聲音不會被當成你在說話。</p>' +
      '</div>';
    fillArchCard();
  }
  function fillArchCard() {
    Promise.all([DB.all('sessions'), DB.all('moments')]).then(function (r) {
      var ss = r[0] || [], ms = (r[1] || []).sort(function (a, b) { return b.at - a.at; });
      var el = document.getElementById('bdarcs'); if (!el) return;
      if (ss.length) el.textContent = '一起玩了 ' + ss.length + ' 場 · 高光 ' + ms.filter(function (m) { return m.kind === 'high'; }).length + ' · 翻車 ' + ms.filter(function (m) { return m.kind === 'oops'; }).length;
      var is = document.querySelectorAll('#bdstk i');
      ms.slice(0, 3).forEach(function (m, i) { if (m.img && is[2 - i]) { var u = URL.createObjectURL(m.img); blobs.push(u); is[2 - i].style.backgroundImage = 'url(' + u + ')'; } });
    });
  }
  var blobs = [];
  function freeBlobs() { blobs.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* 略過 */ } }); blobs = []; }

  // ---------- 畫面來源 ----------
  function getStream(kind) {
    if (kind === 'screen') {
      return MD.getDisplayMedia({ video: { frameRate: { ideal: 8, max: 15 }, width: { ideal: 1600 } }, audio: false, selfBrowserSurface: 'exclude', surfaceSwitching: 'include', preferCurrentTab: false });
    }
    if (kind === 'cam') return MD.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    return Promise.resolve(null);
  }
  function bindStream(R, st) {
    R.stream = st; R.track = st ? st.getVideoTracks()[0] : null;
    R.grabber = null;
    if (R.track && window.ImageCapture) try { R.grabber = new ImageCapture(R.track); } catch (e) { R.grabber = null; }
    if (R.track) R.track.addEventListener('ended', function () { if (S.room === R && R.stream === st) { R.stream = null; R.track = null; R.grabber = null; paintScreen(); sysLine('畫面分享停了，' + S.ch.name + ' 現在看不到畫面'); pipSync(); } });
    paintScreen();
  }
  function paintScreen() {
    var R = S.room, box = document.getElementById('bdscr'); if (!R || !box) return;
    var v = document.getElementById('bdvid'), bl = document.getElementById('bdblank'), pill = document.getElementById('bdpill');
    if (R.stream) {
      v.hidden = false; bl.hidden = true;
      if (v.srcObject !== R.stream) { v.srcObject = R.stream; var p = v.play(); if (p && p.catch) p.catch(function () { /* 略過 */ }); }
      pill.className = 'bd-pill'; pill.lastChild.textContent = R.kind === 'cam' ? 'CAMERA' : 'LIVE';
    } else {
      v.hidden = true; v.srcObject = null; bl.hidden = false;
      pill.className = 'bd-pill off'; pill.lastChild.textContent = R.kind === 'none' ? 'CHAT' : 'OFF';
      bl.innerHTML = '<i class="grid"></i><div><b>' + esc(R.game || 'Game on') + '</b><small>' + (R.ended ? '這一場結束了' : R.kind === 'none' ? esc(S.ch.name) + ' 看不到畫面，跟 TA 說說你打到哪了' : '現在沒有分享畫面') + '</small>' +
        (R.kind !== 'none' && !R.ended ? '<button type="button" data-b="reshare">' + (R.kind === 'cam' ? '打開鏡頭' : '分享畫面') + '</button>' : '') + '</div>';
    }
  }
  // 截一張：先用 ImageCapture（這一頁被蓋住時也拿得到最新的一格），不行再從 <video> 畫
  function frameSource() {
    var R = S.room; if (!R || !R.stream) return Promise.resolve(null);
    var v = document.getElementById('bdvid');
    if (R.grabber && R.track && R.track.readyState === 'live') {
      return R.grabber.grabFrame().then(function (bm) { return { img: bm, w: bm.width, h: bm.height, close: function () { try { bm.close(); } catch (e) { /* 略過 */ } } }; }, function () { return fromVid(); });
    }
    return Promise.resolve(fromVid());
    function fromVid() { return v && v.videoWidth ? { img: v, w: v.videoWidth, h: v.videoHeight, close: function () {} } : null; }
  }
  function snap(maxW, q) {
    return frameSource().then(function (f) {
      if (!f) return null;
      return new Promise(function (res) {
        try {
          var k = Math.min(1, maxW / f.w), c = document.createElement('canvas');
          c.width = Math.round(f.w * k); c.height = Math.round(f.h * k);
          c.getContext('2d').drawImage(f.img, 0, 0, c.width, c.height); f.close();
          c.toBlob(function (b) { res(b || null); }, 'image/jpeg', q || 0.75);
        } catch (e) { f.close(); res(null); }
      });
    });
  }
  // 畫面有沒有大變化：縮成 32×18 的灰階比一比
  var probeC = null;
  function probe() {
    var R = S.room; if (!R || !R.stream || R.probing) return;
    R.probing = true;
    frameSource().then(function (f) {
      R.probing = false;
      if (!f || S.room !== R) { if (f) f.close(); return; }
      try {
        if (!probeC) { probeC = document.createElement('canvas'); probeC.width = 32; probeC.height = 18; }
        var x = probeC.getContext('2d', { willReadFrequently: true }); x.drawImage(f.img, 0, 0, 32, 18); f.close();
        var d = x.getImageData(0, 0, 32, 18).data, g = new Uint8Array(576), i, sum = 0;
        for (i = 0; i < 576; i++) g[i] = (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 10;
        if (R.lastG) { for (i = 0; i < 576; i++) sum += Math.abs(g[i] - R.lastG[i]); }
        var diff = R.lastG ? sum / 576 : 0, now = Date.now();
        R.lastG = g;
        if (diff > 3) R.movedAt = now;                         // 有在動
        if (diff > 34 && now - R.sceneAt > 50000 && R.n > 0) { R.sceneAt = now; queueEv('scene', 2600); }
      } catch (e) { f.close(); }
    });
  }

  // ---------- 開始 ----------
  function start() {
    if (!S.ch || !S.conv) return;
    var gin = document.getElementById('bdgame'), game = gin ? gin.value.trim().slice(0, 60) : '';
    var btn = view.querySelector('.bd-go'); if (btn) btn.disabled = true;
    voUnlock();
    var kind = CFG.src;
    getStream(kind).then(function (st) { begin(game, kind, st); }, function (e) {
      if (btn) btn.disabled = false;
      var name = e && e.name;
      if (name === 'NotAllowedError' || name === 'AbortError') toast(kind === 'screen' ? '沒有分享畫面。可以再按一次，或改成「只聊天」' : '鏡頭沒有開放權限');
      else toast(kind === 'screen' ? '這個瀏覽器不能分享畫面' : '打不開鏡頭');
    });
  }
  function begin(game, kind, st) {
    saveGame(game);
    var now = Date.now();
    var R = S.room = {
      sid: 's' + now.toString(36) + Math.random().toString(36).slice(2, 6), game: game, kind: kind, since: now, n: 0, unanswered: 0, lastAskN: -9,
      pending: false, fails: 0, holdFail: false, failShown: false, lastAct: now, gapMs: gap(true), holdUntil: now + 4000, ev: null, lastEvAt: 0,
      shush: 0, typedAt: 0, lastUser: null, lastUserAt: 0, userSent: 0, msgs: {}, focus: '', movedAt: now, sceneAt: now, lastG: null,
      moments: [], momWait: null, lastShot: null, autoAt: 0, lines: [], ended: false, blobs: []
    };
    root.classList.add('room');
    S.view = 'room';
    renderRoom();
    bindStream(R, st);
    head();
    DB.put('sessions', { id: R.sid, game: game, charId: S.ch.id, charName: S.ch.name, avatar: S.ch.avatar || '', style: CFG.style, start: now, end: now, secs: 0, highs: 0, oops: 0, last: '' });
    startBeat();
    // 開場：先讓 TA 接住邀請（有畫面的話也先看一眼）
    R.pending = true; showTyping(true);
    var body = ctx({ demo: S.mock ? demo('start') : undefined });
    grab(R, body).then(function () { if (S.room === R) action('game_start', body); });
  }
  function head() {
    var R = S.room; if (!R || S.view !== 'room') return;
    titleEl.textContent = R.game ? R.game : '和 ' + S.ch.name + ' 一起玩';
    var mins = (Date.now() - R.since) / 1000;
    kickEl.innerHTML = '<span class="live">●</span> ' + esc(S.ch.name) + ' · ' + mmss(mins);
  }
  function renderRoom() {
    var c = S.ch;
    view.innerHTML = '<div class="bd-room">' +
      '<div class="bd-stage">' +
        '<div class="bd-screen" id="bdscr"><video id="bdvid" muted playsinline autoplay hidden></video><div class="bd-blank" id="bdblank"></div><i class="shade"></i><i class="scan"></i><i class="flash"></i>' +
          '<div class="bd-pill off" id="bdpill"><i></i><span>LIVE</span></div><div class="bd-eye" id="bdeye" title="' + esc(c.name) + ' 剛看了畫面">' + svg(IC.eye) + '</div>' +
          '<div class="bd-cap" id="bdcap"></div></div>' +
        '<button type="button" class="bd-orb" id="bdorb" data-b="poke" aria-label="' + esc(c.name) + '"><span class="body"><span class="ring"></span><span class="face"><img src="' + esc(av(c)) + '" alt=""></span><span class="gloss"></span></span><span class="emo" id="bdemo"></span><span class="fx" id="bdfx"></span></button>' +
      '</div>' +
      '<div class="bd-feedwrap"><div class="bd-feed" id="bdfeed" aria-live="polite"></div></div>' +
      '<div class="bd-live" id="bdlive"></div>' +
      '<div class="bd-acts">' +
        '<button type="button" class="bd-act help" data-b="help">' + svg(IC.help) + '卡關了</button>' +
        '<button type="button" class="bd-act hi" data-b="high">' + svg(IC.star) + '高光</button>' +
        '<button type="button" class="bd-act oops" data-b="oops">' + svg(IC.oops) + '翻車</button>' +
        '<button type="button" class="bd-act" data-b="pip" aria-pressed="false">' + svg(IC.pip) + '浮窗</button>' +
        '<button type="button" class="bd-act" data-b="set">' + svg(IC.gear) + '設定</button>' +
      '</div>' +
      '<div class="bd-bar">' +
        '<button type="button" class="bd-mic" id="bdmic" data-b="mic" aria-pressed="false" aria-label="連麥">' + svg(IC.mic) + '</button>' +
        '<div class="bd-inp"><input id="bdin" maxlength="300" placeholder="跟 ' + esc(c.name) + ' 說…（「怎麼過」會變成求助）" enterkeyhint="send" autocomplete="off"><button type="button" class="bd-send" data-b="send" aria-label="送出">' + svg(IC.send) + '</button></div>' +
      '</div></div>';
    var inp = document.getElementById('bdin');
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); sendText(); } });
    inp.addEventListener('input', function () { if (S.room) S.room.typedAt = Date.now(); });
    paintMic();
  }

  // ---------- 節拍（Worker：這一頁被蓋住時也照常打） ----------
  var beat = null, beatT = 0;
  function startBeat() {
    stopBeat();
    try {
      var u = URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},1000)'], { type: 'text/javascript' }));
      beat = new Worker(u); URL.revokeObjectURL(u);
      beat.onmessage = tick;
    } catch (e) { beat = null; beatT = setInterval(tick, 1000); }
  }
  function stopBeat() { if (beat) { try { beat.terminate(); } catch (e) { /* 略過 */ } beat = null; } clearInterval(beatT); beatT = 0; }
  var probeN = 0;
  function tick() {
    var R = S.room; if (!R || R.ended) return;
    var now = Date.now();
    head();
    if (R.stream && ++probeN % 2 === 0) probe();
    saveSession();
    if (!CFG.talk || R.pending || R.holdFail || speaking() || userBusy() || !onTop()) return;
    if (R.ev && now >= R.ev.at) {
      var e = R.ev; R.ev = null;
      if (now < R.shush && e.type === 'scene') return;
      fire(e.type); return;
    }
    if (R.stream && now - R.movedAt > 180000 && R.n > 1) return;   // 畫面三分鐘沒動（暫停、掛機、看攻略）：不吵
    if (now >= R.lastAct + R.gapMs && now >= R.holdUntil && now >= R.shush) fire('idle');
  }
  var saveAt = 0;
  function saveSession(force) {
    var R = S.room; if (!R) return;
    var now = Date.now(); if (!force && now - saveAt < 15000) return; saveAt = now;
    DB.put('sessions', { id: R.sid, game: R.game, charId: S.ch.id, charName: S.ch.name, avatar: S.ch.avatar || '', style: CFG.style, start: R.since, end: now, secs: Math.round((now - R.since) / 1000),
      highs: R.moments.filter(function (m) { return m.kind === 'high'; }).length, oops: R.moments.filter(function (m) { return m.kind === 'oops'; }).length, last: R.lastLine || '' });
  }
  function onTop() { try { var h = W.host; return !h || ((h.current || 'Buddy') === 'Buddy' && !h.legacy); } catch (e) { return true; } }
  function userBusy() {
    var R = S.room; if (!R) return false;
    var now = Date.now(), inp = document.getElementById('bdin');
    if (MIC.speaking) return true;                             // 連麥中而且正在講
    if (now - R.typedAt < 5000) return true;
    if (inp && document.activeElement === inp && inp.value.trim() && now - R.typedAt < 30000) return true;
    return false;
  }

  // ---------- 主動搭話 ----------
  var GAP = { quiet: [120, 200], normal: [45, 80], chatty: [22, 38] }, FIRST = { quiet: [50, 70], normal: [20, 30], chatty: [10, 16] }, BACK = [1, 1, 1.3, 1.7, 2.2, 3];
  function gap(first) {
    var R = S.room, r = (first ? FIRST : GAP)[CFG.freq] || GAP.normal;
    var a = (S.ch && S.ch.data && typeof S.ch.data.activeness === 'number') ? S.ch.data.activeness : 50;
    var k = (1.25 - Math.max(0, Math.min(100, a)) / 200) * (first ? 1 : BACK[Math.min(BACK.length - 1, R ? R.unanswered : 0)]);
    if (CFG.style === 'hype') k *= 0.8;                       // 熱血解說：話本來就比較多
    if (isNight()) k *= 1.4;
    return rnd(r[0], r[1]) * k * 1000;
  }
  function touch() { var R = S.room; if (!R) return; R.lastAct = Date.now(); R.gapMs = gap(R.n === 0); }
  function queueEv(type, delay, force) {
    var R = S.room; if (!R) return;
    var now = Date.now();
    if (!force) {
      if (CFG.freq === 'quiet' || !CFG.talk) return;
      if (now - R.lastEvAt < 60000) return;
      if (now < R.shush) return;
    }
    R.ev = { type: type, at: now + delay };
  }
  function canSee() { var R = S.room; return !!R && !!R.stream && CFG.look && S.vision && !S.mock; }
  function pickKind(ev) {
    var R = S.room;
    if (ev !== 'idle') return '';
    if (R.unanswered < 2 && R.n - R.lastAskN >= 3 && Math.random() < 0.35) { R.lastAskN = R.n; return 'ask'; }
    if (canSee() && Math.random() < (CFG.style === 'coach' ? 0.4 : 0.12)) return 'tip';
    if (canSee() && Math.random() < (CFG.style === 'hype' ? 0.55 : 0.4)) return 'react';
    return 'thought';
  }
  function ctx(extra) {
    var R = S.room, b = { game: R.game, style: CFG.style === 'self' ? '' : CFG.style, level: CFG.level, src: R.stream ? R.kind : '', fast: true, sid: R.sid, mins: Math.floor((Date.now() - R.since) / 60000) };
    if (R.focus) b.focus = R.focus;
    if (isNight()) b.night = true;
    if (voiceOn()) b.voice = true;
    if (extra) for (var k in extra) if (extra[k] !== undefined && extra[k] !== '') b[k] = extra[k];
    return b;
  }
  // 看一眼畫面：截小圖上傳，帶進這一次的請求；同一張（大一點的）留在手邊，給「自動記下」用
  function grab(R, body) {
    if (!canSee()) return Promise.resolve();
    return snap(640, 0.72).then(function (b) {
      if (!b || S.room !== R) return;
      R.lastShot = { blob: b, at: Date.now() };
      return upload(b).then(function (url) { if (url) { body.frame = url; lookFx(); } }, function () { /* 看不到就算了 */ });
    });
  }
  function lookFx() {
    var s = document.getElementById('bdscr'), e = document.getElementById('bdeye');
    if (s) { s.classList.remove('look'); void s.offsetWidth; s.classList.add('look'); }
    if (e) { e.classList.add('on'); clearTimeout(lookFx.t); lookFx.t = setTimeout(function () { e.classList.remove('on'); }, 6000); }
    if (S.room) S.room.sawFrame = true;
  }
  function upload(blob) {
    var FD = FormData; try { if (TOP.FormData) FD = TOP.FormData; } catch (e) { FD = FormData; }
    var fd = new FD(); fd.append('file', blob, 'frame.jpg');
    return W.host.fetch('/api/upload', { method: 'POST', body: fd }).then(function (r) { return r.json(); }).then(function (d) { if (!d || !d.url) throw new Error((d && d.error) || '上傳失敗'); return d.url; });
  }
  function fire(ev, extra) {
    var R = S.room; if (!R) return;
    var now = Date.now(), fresh = R.lastUser && !R.lastUser.used && now - R.lastUser.at < 150000;
    var body = ctx({ ev: ev === 'idle' ? '' : ev, quiet: R.unanswered, said: fresh ? R.lastUser.text : '', n: R.n + 1, kind: pickKind(ev) });
    if (extra) for (var k in extra) body[k] = extra[k];
    if (S.mock) body.demo = demo(ev === 'idle' ? (body.kind === 'ask' ? 'ask' : 'idle') : ev);
    if (fresh) R.lastUser.used = true;
    if (ev !== 'highlight' && ev !== 'blunder') R.unanswered++;
    R.n++;
    if (ev !== 'idle') R.lastEvAt = now;
    R.pending = true; R.lastAct = now; showTyping(true);
    (body.frame ? Promise.resolve() : grab(R, body)).then(function () { if (S.room === R) action('game_tick', body); });
  }
  function action(type, body) {
    var R = S.room; if (!R || !S.conv) return Promise.resolve();
    R.pending = true; R.lastAct = Date.now(); showTyping(true);
    clearTimeout(R.pendT); R.pendT = setTimeout(function () { if (S.room === R && R.pending) { R.pending = false; showTyping(false); } }, 45000);
    body.type = type;
    return W.api('/api/conversations/' + encodeURIComponent(S.conv.id) + '/action', { body: body }).catch(function (e) { if (S.room === R) failed(e && e.message); });
  }
  function failed(msg) {
    var R = S.room; if (!R) return;
    R.pending = false; showTyping(false); clearTimeout(R.pendT);
    R.fails++;
    R.lastAct = Date.now(); R.gapMs = Math.max(R.gapMs, 90000 * R.fails);
    if (R.fails >= 3 && !R.holdFail) { R.holdFail = true; sysLine('AI 連線一直出錯，' + S.ch.name + ' 先不主動開口了。修好之後跟 TA 說句話就會恢復。', 'err', '<button type="button" data-b="ai">去檢查 AI 設定</button>'); }
    else if (!R.failShown) { R.failShown = true; sysLine(S.ch.name + ' 這句沒說出來，等等再試', 'err', '', msg); }
  }

  // ---------- 你說的話 ----------
  // 卡關的說法：直接變成求助（照「提示程度」給）
  var STUCK = /(卡關|卡住了|怎麼過|過不去|打不過|過不了|怎麼打|怎麼解|怎麼走|去哪(裡)?找|找不到|攻略|提示一下|給點提示|怎麼辦啊|好難過不去)/;
  var SHUSH = /(先別(說|講|吵)|先不要(說|講|吵)|別(說話|講話|吵)|不要(說話|講話|吵)|安靜(一下|點|一點)?|噓|專心打|專心玩|閉嘴)/;
  var MARK_HI = /(記下來|記一下|截圖|存起來|這個要記|高光)/, MARK_OOPS = /(翻車了|記.*翻車|這波翻車)/;
  function heard(t) {
    var R = S.room; if (!R) return;
    var now = Date.now();
    if (t && SHUSH.test(t)) {
      R.shush = now + 300000; R.ev = null;
      if (!R.shushTold) { R.shushTold = true; sysLine(S.ch.name + ' 先安靜五分鐘（你說話 TA 還是會回）'); }
    }
    if (t && !R.focus && !R.game && t.length >= 2) R.focus = t.slice(0, 80);
    R.userSent++; R.lastUserAt = now;
  }
  function userSpoke(text) {
    var R = S.room; if (!R) return;
    if (text) R.lastUser = { text: text, at: Date.now(), used: false };
    R.unanswered = 0; R.fails = 0; R.holdFail = false; R.failShown = false;
    R.pending = true; touch(); showTyping(true);
  }
  function sendText(fromVoice) {
    var R = S.room, inp = document.getElementById('bdin'); if (!R) return;
    var t = (typeof fromVoice === 'string' ? fromVoice : (inp ? inp.value : '')).trim(); if (!t) return;
    if (inp && typeof fromVoice !== 'string') inp.value = '';
    R.typedAt = 0;
    heard(t);
    if (MARK_OOPS.test(t)) { addMine(t); markMoment('oops', false, t); return; }
    if (MARK_HI.test(t) && t.length <= 12) { addMine(t); markMoment('high', false, t); return; }
    if (STUCK.test(t)) { help(t); return; }
    userSpoke(t);
    var body = ctx({ text: t, demo: S.mock ? demo('reply', t) : undefined });
    if (S.mock) R.lastUser.used = true;
    grab(R, body).then(function () { if (S.room === R) action('game_tick', body); });
  }
  function addMine(t) { addMsg({ id: 'local' + Date.now(), sender: 'user', kind: 'text', content: t, createdAt: Date.now(), meta: {} }); }
  function help(text) {
    var R = S.room; if (!R) return;
    var inp = document.getElementById('bdin');
    if (!text && inp && inp.value.trim()) { text = inp.value.trim(); inp.value = ''; heard(text); }
    userSpoke(text || '');
    if (!text) sysLine('你按了「卡關了」· ' + (LEVELS.filter(function (l) { return l[0] === CFG.level; })[0] || LEVELS[0])[1]);
    var body = ctx({ hint: true, ev: 'stuck', text: text || '', demo: S.mock ? demo('hint') : undefined });
    R.hintNext = true;
    grab(R, body).then(function () { if (S.room === R) action('game_tick', body); });
  }

  // ---------- 記下一刻 ----------
  function markMoment(kind, auto, said, blob) {
    var R = S.room; if (!R) return;
    var scr = document.getElementById('bdscr');
    if (!auto && scr) { scr.classList.remove('snap'); void scr.offsetWidth; scr.classList.add('snap'); }
    (blob ? Promise.resolve(blob) : snap(1280, 0.85)).then(function (b) {
      if (S.room !== R) return;
      var m = { id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), sid: R.sid, game: R.game, charId: S.ch.id, charName: S.ch.name, kind: kind, auto: !!auto, at: Date.now(), t: Math.round((Date.now() - R.since) / 1000), img: b || null, line: auto ? (said || '') : '', said: auto ? '' : (said || '') };
      R.moments.push(m);
      DB.put('moments', m).then(function () { memCount(); });
      saveSession(true);
      var url = b ? URL.createObjectURL(b) : ''; if (url) R.blobs.push(url);
      sysLine((auto ? S.ch.name + ' 幫你記下了' : '記下了') + ' · ' + (kind === 'high' ? '高光時刻' : '翻車時刻'), 'mom' + (kind === 'oops' ? ' oops' : ''), url ? '<img src="' + url + '" alt="">' : '');
      flyPolaroid(url);
      if (auto) return;
      R.momWait = m.id;                                        // TA 接下來的那一句，就是這張拍立得的旁白
      R.lastEvAt = 0;
      if (b && canSee()) {
        // 已經有這一刻的大圖了：縮一張小的給 TA 看，不再另外截
        shrink(b).then(function (sb) { return sb ? upload(sb) : ''; }).then(function (u) { if (S.room === R) fire(kind === 'high' ? 'highlight' : 'blunder', u ? { frame: u } : null); if (u) lookFx(); }, function () { if (S.room === R) fire(kind === 'high' ? 'highlight' : 'blunder'); });
      } else fire(kind === 'high' ? 'highlight' : 'blunder');
    });
  }
  function shrink(b) {
    return new Promise(function (res) {
      var img = new Image(), u = URL.createObjectURL(b);
      img.onload = function () { try { var k = Math.min(1, 640 / img.naturalWidth), c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(function (x) { res(x); }, 'image/jpeg', 0.72); } catch (e) { res(null); } };
      img.onerror = function () { URL.revokeObjectURL(u); res(null); };
      img.src = u;
    });
  }
  function flyPolaroid(url) {
    var scr = document.getElementById('bdscr'); if (!scr || !memBtn) return;
    var rr = root.getBoundingClientRect(), a = scr.getBoundingClientRect(), b = memBtn.getBoundingClientRect(), k = rr.width / 390 || 1;
    var el = document.createElement('div'); el.className = 'bd-fly';
    el.innerHTML = '<i' + (url ? ' style="background-image:url(' + url + ')"' : '') + '></i>';
    el.style.left = ((a.left - rr.left) / k + 130) + 'px'; el.style.top = ((a.top - rr.top) / k + 60) + 'px';
    root.appendChild(el);
    requestAnimationFrame(function () {
      var dx = (b.left - a.left) / k - 130 - 26, dy = (b.top - a.top) / k - 60 - 18;
      el.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(14deg) scale(.28)'; el.style.opacity = '0.2';
    });
    setTimeout(function () { el.remove(); memBtn.classList.remove('pop'); void memBtn.offsetWidth; memBtn.classList.add('pop'); }, 820);
  }
  // TA 的反應很大、手邊又有剛剛那一刻的畫面：自動記下（三分鐘最多一次）
  function autoMoment(text, re) {
    var R = S.room; if (!R || !CFG.auto || !R.lastShot || R.n < 1 || Date.now() - R.since < 60000 || Date.now() - R.lastShot.at > 25000 || Date.now() - R.autoAt < 180000) return;   // 開場那一句不算
    var kind = '';
    if (re === 'cheer' && /(漂亮|好帥|太帥|太強|好強|神操作|神了|厲害|帥啊|帥爆|完美|穩|nice|讚啦|過了|贏了)/i.test(text)) kind = 'high';
    else if ((re === 'laugh' || re === 'shock' || re === 'sad') && /(翻車|死了|又死|掉下去|可惜|差一點|差一點點|完了|送頭|被秒|笑死)/.test(text)) kind = 'oops';
    if (!kind) return;
    R.autoAt = Date.now();
    var b = R.lastShot.blob; R.lastShot = null;
    markMoment(kind, true, text, b);
  }

  // ---------- 對話顯示 ----------
  function nearBottom() { var f = document.getElementById('bdfeed'); return !f || f.scrollHeight - f.scrollTop - f.clientHeight < 90; }
  function scrollFeed() { var f = document.getElementById('bdfeed'); if (f) f.scrollTop = f.scrollHeight; }
  function keepTyping(feed) { var t = feed.querySelector('.bd-typing:not(.out)'); if (t) feed.appendChild(t); var e = feed.querySelector('.bd-end'); if (e) feed.appendChild(e); }
  function sysLine(text, cls, extraHtml, title) {
    var feed = document.getElementById('bdfeed'); if (!feed) return;
    var stick = nearBottom();
    feed.insertAdjacentHTML('beforeend', '<div class="bd-sys' + (cls ? ' ' + cls : '') + '"' + (title ? ' title="' + esc(String(title).slice(0, 160)) + '"' : '') + '>' + (extraHtml && /^<img/.test(extraHtml) ? extraHtml : '') + '<span>' + esc(text) + '</span>' + (extraHtml && !/^<img/.test(extraHtml) ? extraHtml : '') + '</div>');
    keepTyping(feed); if (stick) scrollFeed();
  }
  function showTyping(on) {
    var feed = document.getElementById('bdfeed'); if (!feed) return;
    var t = feed.querySelector('.bd-typing:not(.out)');
    if (on && !t) { var stick = nearBottom(); feed.insertAdjacentHTML('beforeend', '<div class="bd-typing" role="status" aria-label="' + esc(S.ch.name) + ' 正在想"><img src="' + esc(av(S.ch)) + '" alt=""><span><i></i><i></i><i></i></span></div>'); if (stick) scrollFeed(); }
    if (!on && t) { t.classList.add('out'); setTimeout(function () { t.remove(); }, 170); }
  }
  function showText(t) { return String(t || '').replace(/\[\[[^\]]*\]\]/g, '').replace(/<\/?think>[\s\S]*?(<\/think>|$)/g, '').trim(); }
  function addMsg(m) {
    var R = S.room, feed = document.getElementById('bdfeed'); if (!R || !feed) return;
    if (m.createdAt && m.createdAt < R.since - 3000) return;
    var meta = m.meta || {};
    if (meta.gameFrame || meta.gameMark) return;
    var mine = m.sender === 'user', id = 'bdm-' + m.id, txt = String(m.content || '');
    if (!mine) {
      if (R.msgs[m.id] === 'skip') return;
      if (meta.gameSid) S.tagged = true;
      if (!R.msgs[m.id] && !document.getElementById(id) && meta.gameSid && meta.gameSid !== R.sid) { R.msgs[m.id] = 'skip'; return; }
    }
    if (m.kind === 'system' && meta.error) { if (!R.msgs[m.id]) { R.msgs[m.id] = 1; failed(txt.replace(/^（|）$/g, '').replace(/^.*?：/, '')); } return; }
    if (m.kind === 'action') { if (!R.msgs[m.id]) { R.msgs[m.id] = 1; if (!/^邀你一起玩|^一起玩完了/.test(txt)) sysLine(txt); } return; }
    if (m.kind !== 'text' && m.kind !== 'voice') return;
    if (!mine && m.sender !== S.ch.id) return;
    if (mine && R.msgs[m.id]) return;
    // 自己剛打的字已經先畫出來了（本機那一顆），後端回來的同一句不要再畫一次
    if (mine && !/^local/.test(m.id)) { var dup = feed.querySelector('.bd-m.me[data-local]'); if (dup && dup.querySelector('.b').textContent === txt) { dup.removeAttribute('data-local'); dup.id = id; R.msgs[m.id] = 1; return; } }
    var body = esc(mine ? txt : showText(txt));
    if (!body) return;
    var el = document.getElementById(id), stick = mine || nearBottom();
    if (el) { var bb = el.querySelector('.b'); if (bb && bb.innerHTML !== body) bb.innerHTML = body; }
    else {
      var tp = mine ? null : feed.querySelector('.bd-typing'); if (tp) tp.remove();
      var saw = !mine && !!R.sawFrame, hint = !mine && !!R.hintNext;
      if (saw) R.sawFrame = false;
      if (hint) R.hintNext = false;
      R.msgs[m.id] = 1;
      feed.insertAdjacentHTML('beforeend', '<div class="bd-m' + (mine ? ' me' : '') + '" id="' + id + '"' + (mine && /^local/.test(m.id) ? ' data-local="1"' : '') + '>' + (mine ? '' : '<img class="a" src="' + esc(av(S.ch)) + '" alt="">') +
        '<div><span class="t">' + mmss((Date.now() - R.since) / 1000) + (hint ? ' <span class="hint">· 提示</span>' : '') + (saw ? svg(IC.eye) : '') + '</span><div class="b">' + body + '</div></div></div>');
      if (!mine) {
        var line = showText(txt);
        R.lastLine = line; R.lines.push(S.ch.name + '：' + line);
        caption(line);
        var re = react(line);
        if (R.momWait) { var mid = R.momWait; R.momWait = null; attachLine(mid, line); }
        else autoMoment(line, re);
      } else R.lines.push('你：' + txt);
    }
    keepTyping(feed);
    if (stick) scrollFeed();
    if (!mine) {
      R.pending = false; R.fails = 0; clearTimeout(R.pendT);
      R.lastAct = Date.now();
      say(m.id, txt);
      pipSync();
    }
  }
  function attachLine(mid, line) {
    var R = S.room; if (!R) return;
    R.moments.forEach(function (m) { if (m.id === mid) { m.line = line; DB.put('moments', m); } });
  }
  function caption(line) {
    var c = document.getElementById('bdcap'); if (!c) return;
    c.classList.remove('on');
    setTimeout(function () { c.innerHTML = '<small>' + esc(S.ch.name) + '</small>' + esc(line); c.classList.add('on'); }, 120);
    clearTimeout(caption.t); caption.t = setTimeout(function () { c.classList.remove('on'); }, 9000 + line.length * 120);
  }
  if (W && W.on) W.on(function (ev) {
    if (!ev || !S.conv || !S.room) return;
    if ((ev.type === 'message' || ev.type === 'message_update') && ev.message && ev.message.conversationId === S.conv.id) addMsg(ev.message);
    if (ev.type === 'messages_removed' && ev.conversationId === S.conv.id) (ev.ids || []).forEach(function (id) { var el = document.getElementById('bdm-' + id); if (el) el.remove(); });
    if (ev.type === 'typing' && ev.conversationId === S.conv.id) {
      showTyping(!!ev.on || S.room.pending);
      if (!ev.on && !S.room.pending && !speaking()) touch();
    }
  });

  // ---------- TA 的動作回饋 ----------
  var RE = [
    ['laugh', /(哈哈|笑死|噗|嘻嘻|XD|www|lol|好好笑)/i],
    ['cheer', /(漂亮|好帥|太帥|太強|好強|厲害|神操作|神了|讚|過了|贏了|成功|恭喜|nice|好耶|耶！|完美|穩)/i],
    ['shock', /(欸+[！!]|哇+|天啊|蛤|嚇|不會吧|怎麼可能|什麼[！?？!]|！！|!!|小心)/],
    ['sad', /(可惜|差一點|沒關係|別難過|抱抱|辛苦|心疼|唉|下次一定|再來一次)/],
    ['think', /(？|\?|好像|也許|試試|要不要|建議|注意|我猜|先看看)/]
  ];
  function react(text) {
    var re = '';
    for (var i = 0; i < RE.length; i++) if (RE[i][1].test(text)) { re = RE[i][0]; break; }
    if (re === 'laugh' && CFG.style === 'roast') re = 'smirk';
    playReact(re || 'talk');
    return re;
  }
  function playReact(re) {
    var o = document.getElementById('bdorb'), emo = document.getElementById('bdemo'), fx = document.getElementById('bdfx');
    if (!o) return;
    o.className = o.className.replace(/\bre-\w+/g, '').trim();
    clearTimeout(playReact.t);
    if (re !== 'talk') {
      void o.offsetWidth; o.classList.add('re-' + re);
      if (emo && IC['e_' + re]) { emo.innerHTML = svg(IC['e_' + re]); emo.classList.add('on'); }
      burst(fx, re);
    }
    playReact.t = setTimeout(function () { o.className = o.className.replace(/\bre-\w+/g, '').trim(); if (emo) emo.classList.remove('on'); }, re === 'sad' || re === 'think' ? 3600 : 2400);
    pipReact(re);
  }
  function burst(fx, re) {
    if (!fx) return;
    fx.innerHTML = '';
    var n = { cheer: 8, laugh: 4, shock: 3, sad: 3, think: 3, smirk: 0 }[re] || 0;
    for (var i = 0; i < n; i++) {
      var el = document.createElement('i'), ang = (re === 'cheer' ? (i / n) * Math.PI * 2 : -Math.PI / 2 + (i - (n - 1) / 2) * 0.55), dist = re === 'cheer' ? rnd(52, 70) : rnd(50, 64);
      el.className = 'bd-fxi ' + ({ cheer: 'star', laugh: 'ha', shock: 'bang', sad: 'drop', think: 'dot' }[re]);
      if (re === 'laugh') el.textContent = '哈';
      if (re === 'shock') el.textContent = '!';
      el.style.setProperty('--x', Math.cos(ang) * dist + 'px');
      el.style.setProperty('--y', (re === 'sad' ? Math.abs(Math.sin(ang)) * 30 + 30 : Math.sin(ang) * dist) + 'px');
      el.style.setProperty('--r', rnd(-40, 40) + 'deg');
      el.style.animationDelay = (i * (re === 'think' ? 180 : 40)) + 'ms';
      fx.appendChild(el);
    }
    setTimeout(function () { if (fx) fx.innerHTML = ''; }, 1600);
  }

  // ---------- TA 的聲音 ----------
  var SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
  var VO = { el: null, el2: null, ok: false, warm: false, q: [], cur: null, seen: {} };
  function voUnlock() {
    try { if (TOP.YWAudioUnlock) TOP.YWAudioUnlock(); } catch (e) { /* 略過 */ }
    try {
      if (!VO.el) { VO.el = new Audio(); VO.el.preload = 'auto'; VO.el.setAttribute('playsinline', ''); }
      if (!VO.el2) { VO.el2 = new Audio(); VO.el2.preload = 'auto'; VO.el2.setAttribute('playsinline', ''); }
      if (!VO.ok && !VO.cur) {
        VO.el.src = SILENT; var p = VO.el.play();
        if (p && p.then) p.then(function () { VO.ok = true; }, function (e) { if (!e || e.name !== 'NotAllowedError') VO.ok = true; }); else VO.ok = true;
        VO.el2.src = SILENT; try { var p2 = VO.el2.play(); if (p2 && p2.catch) p2.catch(function () {}); } catch (e) { /* 略過 */ }
      }
      applySink();
    } catch (e) { /* 略過 */ }
    try { if (!VO.warm && window.speechSynthesis && window.SpeechSynthesisUtterance) { VO.warm = true; var u = new SpeechSynthesisUtterance(' '); u.volume = 0; window.speechSynthesis.speak(u); } } catch (e) { /* 略過 */ }
  }
  root.addEventListener('click', voUnlock, true);
  function voiceOn() { return !!CFG.voice && !!(window.speechSynthesis || hasTts()); }
  function speaking() { return !!VO.cur || VO.q.length > 0; }
  function sayText(t) {
    return showText(t).replace(/https?:\/\/\S+/g, '').replace(/[（(][^）)]{0,40}[）)]/g, '').replace(/\*[^*]{0,40}\*/g, '')
      .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 260);
  }
  function say(id, txt) {
    if (!CFG.voice || !S.room) return;
    var t = sayText(txt); if (!t) return;
    if (VO.seen[id]) { VO.q.forEach(function (it) { if (it.id === id && !it.started) it.text = t; }); return; }
    VO.seen[id] = 1;
    var it = { id: id, text: t, at: Date.now(), p: hasTts() ? tts(t) : null, started: false };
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
    if (Date.now() - it.at > 25000) { pump(); return; }       // 等太久的話不說了，畫面早就換了
    VO.cur = it;
    var done = false, fin = function () { if (done) return; done = true; markSay(it.id, false); if (VO.cur === it) VO.cur = null; pump(); };
    (it.p || Promise.resolve(null)).then(function (blob) {
      if (!S.room || !CFG.voice || VO.cur !== it) { fin(); return; }
      it.started = true; markSay(it.id, true); talking(true);
      if (blob) playBlob(blob, fin, function () { speakSys(it.text, fin); });
      else speakSys(it.text, fin);
    });
  }
  function talking(on) {
    var o = document.getElementById('bdorb'); if (o) o.classList.toggle('talk', !!on);
    try { if (TOP.YWSTT && TOP.YWSTT.playback) TOP.YWSTT.playback(!!on); } catch (e) { /* 略過 */ }   // TA 說話時連麥門檻提高，喇叭的回音不會被當成你
    pipTalk(on);
  }
  function voIdle() { talking(false); if (S.room && !S.room.pending) touch(); }
  function markSay(id, on) { var el = document.getElementById('bdm-' + id); if (el) el.classList.toggle('say', !!on); }
  function playBlob(blob, ok, bad) {
    var a = VO.el || (VO.el = new Audio()), url = URL.createObjectURL(blob), over = false, two = !!(CFG.sink && CFG.both && VO.el2);
    var end = function (f) { if (over) return; over = true; a.onended = a.onerror = null; clearTimeout(wd); if (two) try { VO.el2.pause(); } catch (e) { /* 略過 */ } setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) { /* 略過 */ } }, 1000); f(); };
    var wd = setTimeout(function () { end(ok); }, 45000);
    a.onended = function () { end(ok); };
    a.onerror = function () { end(bad); };
    try {
      a.pause(); a.src = url; var p = a.play(); if (p && p.catch) p.catch(function () { end(bad); });
      if (two) { VO.el2.pause(); VO.el2.src = url; var p2 = VO.el2.play(); if (p2 && p2.catch) p2.catch(function () {}); }   // 送進虛擬麥克風線的同時，自己耳機也聽得到
    } catch (e) { end(bad); }
  }
  function speakSys(text, done) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) { done(); return; }
    try {
      var v = (S.ch.data && S.ch.data.voice) || {}, u = new SpeechSynthesisUtterance(text), over = false;
      var end = function () { if (over) return; over = true; clearTimeout(wd); done(); };
      var wd = setTimeout(end, 5000 + text.length * 380);
      u.lang = v.language || 'zh-TW'; u.rate = (+v.rate || 1) * 1.05; u.pitch = +v.pitch || 1;
      var vs = window.speechSynthesis.getVoices() || [], pick = vs.filter(function (x) { return x.name === v.browserVoice; })[0], N = null; if (pick) u.voice = pick;
      try { N = window.top.YWSay || null; } catch (e) { N = null; }
      if (N && N.fit) N.fit(u, { who: S.ch, voices: vs });   // 沒選裝置聲音：挑最自然、同性別的那個；數字、符號整理成念得出來的樣子
      u.onend = u.onerror = end;
      VO.utt = u;
      window.speechSynthesis.speak(u);
    } catch (e) { done(); }
  }
  function voStop() {
    VO.q.length = 0;
    var it = VO.cur; VO.cur = null;
    if (it) markSay(it.id, false);
    try { if (VO.el) { VO.el.onended = VO.el.onerror = null; VO.el.pause(); } if (VO.el2) VO.el2.pause(); } catch (e) { /* 略過 */ }
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* 略過 */ }
    talking(false);
  }
  // 聲音送到哪個輸出裝置（虛擬音訊線）
  function applySink() {
    if (!VO.el || typeof VO.el.setSinkId !== 'function') return Promise.resolve(false);
    return VO.el.setSinkId(CFG.sink || '').then(function () { return true; }, function () {
      if (CFG.sink) { CFG.sink = ''; saveCfg(); toast('選的輸出裝置不能用，改回預設'); }
      return false;
    });
  }
  function outputs() {
    if (!MD || !MD.enumerateDevices) return Promise.resolve(null);
    var list = function () { return MD.enumerateDevices().then(function (d) { return d.filter(function (x) { return x.kind === 'audiooutput'; }); }); };
    return list().then(function (o) {
      if (o.length && o.some(function (x) { return x.label; })) return o;
      // 還沒給過麥克風權限時，瀏覽器不告訴我們裝置的名字：先要一次
      return MD.getUserMedia({ audio: true }).then(function (st) { st.getTracks().forEach(function (t) { t.stop(); }); return list(); }, function () { return o; });
    });
  }

  // ---------- 連麥 ----------
  var MIC = { on: false, stop: null, speaking: false, rec: null, restart: 0 };
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function stt() { try { var Y = TOP.YWSTT; return Y && Y.auto ? Y : null; } catch (e) { return null; } }
  function paintMic() {
    var b = document.getElementById('bdmic'); if (!b) return;
    b.classList.toggle('on', MIC.on); b.setAttribute('aria-pressed', String(MIC.on));
    b.setAttribute('aria-label', MIC.on ? '連麥中，按一下關掉' : '連麥');
    var o = document.getElementById('bdorb'); if (o) o.classList.toggle('hear', MIC.on && MIC.speaking);
    pipMic();
  }
  function live(t) { var el = document.getElementById('bdlive'); if (!el) return; el.textContent = t || ''; el.classList.toggle('on', !!t); }
  function micToggle() {
    if (MIC.on) { micOff(); toast('連麥關了'); return; }
    var Y = stt();
    var onFinal = function (t) {
      t = String(t || '').trim(); MIC.speaking = false; live(''); paintMic();
      if (!t || !S.room) return;
      if (speaking() && t.length <= 4) return;                 // TA 說話時的短雜音（多半是回音）
      if (speaking()) voStop();                                // 你一開口，TA 就讓你先說
      sendText(t);
    };
    var onInterim = function (t) { MIC.speaking = !!t; live(t ? '「' + t + '」' : ''); paintMic(); };
    if (Y && Y.canListen) {
      MIC.on = true;
      MIC.stop = Y.auto(onFinal, onInterim, true, { onError: function (code) { var h = ''; try { h = Y.hint ? Y.hint(code) : ''; } catch (e) { h = ''; } micOff(); toast(h || '麥克風用不了，改用打字吧', 4200); } });
    } else if (SR) {
      MIC.on = true;
      var run = function () {
        if (!MIC.on) return;
        try {
          var r = MIC.rec = new SR(); r.lang = lsGet('yw_asr_lang', 'zh-TW'); r.continuous = true; r.interimResults = true;
          r.onresult = function (e) { for (var i = e.resultIndex; i < e.results.length; i++) { var x = e.results[i]; if (x.isFinal) onFinal(x[0].transcript); else onInterim(x[0].transcript); } };
          r.onerror = function (e) { if (e && (e.error === 'not-allowed' || e.error === 'service-not-allowed')) { micOff(); toast('麥克風沒有開放權限'); } };
          r.onend = function () { if (MIC.on && MIC.rec === r) { MIC.restart = setTimeout(run, 250); } };
          r.start();
        } catch (e) { micOff(); toast('這台裝置不能用語音輸入'); }
      };
      run();
    } else { toast('這個瀏覽器不能用語音輸入'); return; }
    paintMic();
    toast('連麥中：直接說話就好。說「先別說話」TA 會安靜五分鐘', 3600);
  }
  function micOff() {
    MIC.on = false; MIC.speaking = false; clearTimeout(MIC.restart);
    if (MIC.stop) { try { MIC.stop(); } catch (e) { /* 略過 */ } MIC.stop = null; }
    if (MIC.rec) { var r = MIC.rec; MIC.rec = null; try { r.abort(); } catch (e) { /* 略過 */ } }
    live(''); paintMic();
  }

  // ---------- 浮窗（Document Picture-in-Picture） ----------
  var PIP_CSS = 'html,body{margin:0;height:100%;background:#0B1222;color:#E8EDF6;font:14px/1.5 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif;overflow:hidden;user-select:none}' +
    '.w{display:flex;flex-direction:column;height:100%;padding:12px;box-sizing:border-box;background:radial-gradient(90% 70% at 20% 0%,rgba(110,140,255,.25),transparent 70%),linear-gradient(180deg,#0E172C,#080D18)}' +
    '.h{display:flex;align-items:center;gap:12px;min-height:0;flex:1}' +
    '.o{position:relative;flex:none;width:72px;height:72px;border-radius:50%;padding:2px;background:conic-gradient(from 210deg,#AEC8F5,#B9A5FF,#FFAAD2,#CDB58A,#8FD9C0,#AEC8F5);animation:f 4.6s ease-in-out infinite}' +
    '.o img{width:100%;height:100%;border-radius:50%;object-fit:cover;display:block}' +
    '.o.t::after{content:"";position:absolute;inset:-5px;border-radius:50%;box-shadow:0 0 0 1.5px rgba(174,200,245,.8);animation:r 1.5s ease-out infinite}' +
    '.o.cheer{animation:j .7s cubic-bezier(.34,1.56,.64,1) 2}.o.laugh img,.o.smirk img{animation:wg .32s ease-in-out 5}.o.shock{animation:sk .42s 2}.o.sad img{transform:translateY(4px) rotate(-4deg);filter:saturate(.7)}.o.think img{transform:rotate(-9deg)}' +
    '@keyframes f{50%{transform:translateY(-3px)}}@keyframes r{0%{opacity:.9;transform:scale(.96)}100%{opacity:0;transform:scale(1.18)}}@keyframes j{40%{transform:translateY(-10px)}}@keyframes wg{25%{transform:rotate(-6deg)}75%{transform:rotate(6deg)}}@keyframes sk{25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}' +
    '.l{flex:1;min-width:0;max-height:100%;overflow:hidden}.n{font:500 10px "JetBrains Mono",monospace;letter-spacing:.2em;color:#9AAAC3}.s{margin-top:2px;font:500 14.5px/1.55 "Noto Serif TC",serif;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}' +
    '.b{display:flex;gap:6px;margin-top:10px}.b button{flex:1;height:36px;border:0;border-radius:12px;font:inherit;font-size:12px;color:#C8D3E6;background:rgba(255,255,255,.07);cursor:pointer;display:flex;align-items:center;justify-content:center;gap:5px}' +
    '.b button.on{color:#0B1A16;background:#8FD9C0}.b button.hi{color:#CDB58A}.b button.oo{color:#F0A39A}.b svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}';
  function pipToggle() {
    if (S.pip) { pipClose(); return; }
    var dp = null; try { dp = TOP.documentPictureInPicture || window.documentPictureInPicture || null; } catch (e) { dp = null; }
    if (dp && dp.requestWindow) {
      dp.requestWindow({ width: 340, height: 196 }).then(function (pw) { pipBuild(pw); }, function () { videoPip(); });
      return;
    }
    videoPip();
  }
  function pipBuild(pw) {
    var d = pw.document;
    var st = d.createElement('style'); st.textContent = PIP_CSS; d.head.appendChild(st);
    d.title = S.ch.name + ' · 遊戲搭子';
    d.body.innerHTML = '<div class="w"><div class="h"><div class="o" id="po"><img src="' + esc(new URL(av(S.ch), location.href).href) + '" alt=""></div><div class="l"><div class="n" id="pn"></div><div class="s" id="ps"></div></div></div>' +
      '<div class="b"><button id="pm">' + svg(IC.mic) + '連麥</button><button id="ph">' + svg(IC.help) + '卡關</button><button class="hi" id="pk">' + svg(IC.star) + '高光</button><button class="oo" id="pf">' + svg(IC.oops) + '翻車</button></div></div>';
    S.pip = { win: pw, doc: d, kind: 'doc' };
    d.getElementById('pm').onclick = function () { voUnlock(); micToggle(); };
    d.getElementById('ph').onclick = function () { help(''); };
    d.getElementById('pk').onclick = function () { markMoment('high', false); };
    d.getElementById('pf').onclick = function () { markMoment('oops', false); };
    pw.addEventListener('pagehide', function () { if (S.pip && S.pip.win === pw) { S.pip = null; pipBtn(); } });
    pipSync(); pipMic(); pipBtn();
  }
  function pipBtn() { var b = view.querySelector('[data-b="pip"]'); if (b) b.setAttribute('aria-pressed', String(!!S.pip)); }
  function pipClose() {
    var p = S.pip; S.pip = null; pipBtn();
    if (!p) return;
    if (p.kind === 'doc') try { p.win.close(); } catch (e) { /* 略過 */ }
    if (p.kind === 'vid') { clearInterval(p.t); try { if (document.pictureInPictureElement) document.exitPictureInPicture(); } catch (e) { /* 略過 */ } }
  }
  function pipSync() {
    var p = S.pip; if (!p || !S.room) return;
    if (p.kind === 'doc') {
      var n = p.doc.getElementById('pn'), s = p.doc.getElementById('ps');
      if (n) n.textContent = (S.ch.name + ' · ' + (S.room.game || 'GAME')).toUpperCase();
      if (s) s.textContent = S.room.lastLine || '我在，打吧。';
    }
  }
  function pipTalk(on) { var p = S.pip; if (p && p.kind === 'doc') { var o = p.doc.getElementById('po'); if (o) o.classList.toggle('t', !!on); } }
  function pipMic() { var p = S.pip; if (p && p.kind === 'doc') { var b = p.doc.getElementById('pm'); if (b) b.classList.toggle('on', MIC.on); } }
  function pipReact(re) {
    var p = S.pip; if (!p || p.kind !== 'doc') return;
    var o = p.doc.getElementById('po'); if (!o) return;
    o.className = 'o' + (VO.cur ? ' t' : '');
    if (re && re !== 'talk') { void o.offsetWidth; o.classList.add(re); setTimeout(function () { o.classList.remove(re); }, 2400); }
  }
  // 不支援 Document PiP：把頭像和最新一句畫在畫布上，用影片的子母畫面浮出來（只能看）
  function videoPip() {
    if (!document.pictureInPictureEnabled) { toast('這個瀏覽器不能開浮窗。用 Chrome 或 Edge 可以把 TA 浮在遊戲上面'); return; }
    var c = document.createElement('canvas'); c.width = 480; c.height = 200;
    var x = c.getContext('2d'), img = new Image(); img.src = av(S.ch);
    var v = document.createElement('video'); v.muted = true; v.playsInline = true;
    var draw = function () {
      var g = x.createLinearGradient(0, 0, 0, 200); g.addColorStop(0, '#0E172C'); g.addColorStop(1, '#080D18'); x.fillStyle = g; x.fillRect(0, 0, 480, 200);
      x.save(); x.beginPath(); x.arc(90, 100, 62, 0, Math.PI * 2); x.closePath(); x.clip();
      var bob = VO.cur ? Math.sin(Date.now() / 160) * 2 : 0;
      try { if (img.complete && img.naturalWidth) x.drawImage(img, 28, 38 + bob, 124, 124); } catch (e) { /* 略過 */ }
      x.restore();
      x.strokeStyle = VO.cur ? 'rgba(174,200,245,.95)' : 'rgba(174,200,245,.4)'; x.lineWidth = 3; x.beginPath(); x.arc(90, 100, 65, 0, Math.PI * 2); x.stroke();
      x.fillStyle = '#9AAAC3'; x.font = '500 13px monospace'; x.fillText((S.ch.name || '').toUpperCase(), 176, 52);
      x.fillStyle = '#E8EDF6'; x.font = '500 19px "Noto Serif TC", serif';
      var t = (S.room && S.room.lastLine) || '我在，打吧。', line = '', y = 84, i;
      for (i = 0; i < t.length && y < 190; i++) { var w = line + t.charAt(i); if (x.measureText(w).width > 284) { x.fillText(line, 176, y); line = t.charAt(i); y += 28; } else line = w; }
      if (y < 190) x.fillText(line, 176, y);
    };
    draw();
    v.srcObject = c.captureStream(8);
    v.play().then(function () { return v.requestPictureInPicture(); }).then(function () {
      S.pip = { kind: 'vid', v: v, t: setInterval(draw, 125) }; pipBtn();
      v.addEventListener('leavepictureinpicture', function () { if (S.pip && S.pip.v === v) { clearInterval(S.pip.t); S.pip = null; pipBtn(); } });
    }).catch(function () { toast('浮窗沒有打開'); });
  }

  // ---------- 示範模式（沒有 AI）：照情境挑一句現成的話（TA 看不到畫面，所以只說跟「一起玩」有關的話） ----------
  var DEMO_USED = {};
  function demo(ev, said) {
    var R = S.room, g = R && R.game ? '《' + R.game + '》' : '這款遊戲', s = String(said || '').replace(/\s+/g, ' ').slice(0, 16);
    var P = {
      start: [g + '？好啊，我坐你旁邊\n你打，我負責吵你', '來了來了\n今天打算玩多久？', g + '……我還不太懂，你邊玩邊教我'],
      idle: ['我在，專心打', '這樣看你玩，比我自己玩還緊張', '你手好快', '累了就停一下，我又不會跑', '有什麼想吐槽的跟我說'],
      ask: ['你玩這款多久了？', '你最喜歡這遊戲哪一點？', '等等打完要不要跟我說今天最帥的一下？'],
      scene: ['欸，換地方了？', '畫面變了，這是哪裡', '好，下一段'],
      hint: ['我看不到畫面……你跟我說卡在哪，我陪你一起想', '先別急，深呼吸。說說看現在要做什麼？'],
      highlight: ['記下來了！這一下很帥', '這個要收藏，等等再給我看一次'],
      blunder: ['哈……記下來了，以後拿出來笑', '沒事沒事，翻車也是回憶'],
      reply: ['「' + s + '」……嗯，我聽到了', '好，那就這樣打', '我懂，繼續'],
      end: ['今天辛苦了\n下次也找我一起玩，好不好', '打完了！你今天很努力']
    };
    var key = P[ev] ? ev : 'idle', idx = [];
    P[key].forEach(function (x, i) { if (!DEMO_USED[key + i]) idx.push(i); });
    if (!idx.length) { P[key].forEach(function (x, i) { delete DEMO_USED[key + i]; idx.push(i); }); }
    var pick = idx[Math.floor(Math.random() * idx.length)]; DEMO_USED[key + pick] = 1;
    return P[key][pick];
  }

  // ---------- 結束 ----------
  function finish() {
    var R = S.room; if (!R || R.ended) return;
    R.ended = true; R.ev = null;
    micOff(); pipClose();
    var hs = R.moments.filter(function (m) { return m.kind === 'high'; }), os = R.moments.filter(function (m) { return m.kind === 'oops'; });
    var momTxt = R.moments.slice(-5).map(function (m) { return (m.kind === 'high' ? '高光' : '翻車') + (m.line ? '（你當時說：' + m.line.slice(0, 30) + '）' : ''); }).join('；');
    action('game_end', ctx({ note: R.lines.slice(-6).join('／').slice(0, 300), moments: momTxt, demo: S.mock ? demo('end') : undefined }));
    stopStream(R);
    saveSession(true);
    var feed = document.getElementById('bdfeed');
    if (feed) {
      feed.insertAdjacentHTML('beforeend', '<div class="bd-end"><b>GG.</b><p>一起玩了 ' + mmss((Date.now() - R.since) / 1000) + ' · 高光 ' + hs.length + ' · 翻車 ' + os.length + '</p><div class="row"><button type="button" data-b="mem">看這場的回憶</button><button type="button" class="pri" data-b="leave">回到聊天室</button></div></div>');
      keepTyping(feed); scrollFeed();
    }
    var acts = view.querySelector('.bd-acts'); if (acts) acts.style.display = 'none';
    head();
  }
  function stopStream(R) { if (R && R.stream) { R.stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { /* 略過 */ } }); R.stream = null; R.track = null; R.grabber = null; paintScreen(); } }
  function stopRoom() {
    var R = S.room; if (!R) return;
    clearTimeout(R.pendT);
    stopBeat(); micOff(); voStop(); pipClose(); stopStream(R);
    (R.blobs || []).forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* 略過 */ } });
    if (!R.ended) saveSession(true);
    S.room = null; VO.seen = {};
  }
  function leave(toChat) {
    var cid = S.conv && S.conv.id;
    stopRoom();
    if (toChat && cid) { lsSet('warmth.openConv', JSON.stringify({ id: cid, t: Date.now() })); setTimeout(function () { setup(); W.back(); }, 300); return; }
    setup();
  }

  // ---------- 回憶 ----------
  var memFilter = 'all';
  function renderMem() {
    S.view = 'mem'; root.classList.remove('room');
    kickEl.textContent = ''; titleEl.textContent = '遊戲回憶';
    freeBlobs();
    Promise.all([DB.all('sessions'), DB.all('moments')]).then(function (r) {
      var ss = (r[0] || []).filter(function (s) { return s.secs >= 20 || (r[1] || []).some(function (m) { return m.sid === s.id; }); }).sort(function (a, b) { return b.start - a.start; });
      var ms = (r[1] || []).sort(function (a, b) { return a.at - b.at; });
      var secs = ss.reduce(function (a, s) { return a + (s.secs || 0); }, 0);
      var nh = ms.filter(function (m) { return m.kind === 'high'; }).length, no = ms.length - nh;
      var html = '<div class="bd-arc"><h1>Play <i>archive.</i></h1>' +
        '<div class="bd-stats"><div><b>' + ss.length + '</b><small>場</small></div><div><b>' + (secs >= 3600 ? (secs / 3600).toFixed(1) : Math.round(secs / 60)) + '</b><small>' + (secs >= 3600 ? '小時' : '分鐘') + '</small></div><div class="g"><b>' + nh + '</b><small>高光</small></div><div class="c"><b>' + no + '</b><small>翻車</small></div></div>' +
        '<div class="bd-filter" role="group" aria-label="篩選"><button type="button" data-b="mf" data-k="all" aria-pressed="' + (memFilter === 'all') + '">全部</button><button type="button" data-b="mf" data-k="high" aria-pressed="' + (memFilter === 'high') + '">高光</button><button type="button" data-b="mf" data-k="oops" aria-pressed="' + (memFilter === 'oops') + '">翻車</button></div>';
      var shown = 0;
      ss.forEach(function (s, si) {
        var mine = ms.filter(function (m) { return m.sid === s.id && (memFilter === 'all' || m.kind === memFilter); });
        if (memFilter !== 'all' && !mine.length) return;
        shown++;
        html += '<section class="bd-ses" style="animation-delay:' + Math.min(si, 6) * 50 + 'ms"><header><img src="' + esc(av({ avatar: s.avatar })) + '" alt=""><div><b>' + esc(s.game || '沒有名字的一場') + '</b><small>' + dateStr(s.start) + ' · ' + esc(s.charName || '') + ' · ' + mmss(s.secs) + (s.style && styleName(s.style) ? ' · ' + styleName(s.style) : '') + '</small></div><button type="button" class="x" data-b="delses" data-id="' + esc(s.id) + '" aria-label="刪除這一場">' + svg(IC.trash) + '</button></header>' +
          (s.last ? '<p class="last">' + esc(s.last.slice(0, 80)) + '</p>' : '') +
          (mine.length ? '<div class="bd-strip">' + mine.map(function (m, i) {
            var u = m.img ? URL.createObjectURL(m.img) : ''; if (u) blobs.push(u);
            return '<button type="button" class="bd-pol" data-b="mom" data-id="' + esc(m.id) + '" style="--rot:' + ((i % 3) - 1) * 2.2 + 'deg"><span class="ph"' + (u ? ' style="background-image:url(' + u + ')"' : '') + '></span><span class="tag' + (m.kind === 'oops' ? ' oops' : '') + (m.auto ? ' auto' : '') + '">' + (m.kind === 'high' ? '高光' : '翻車') + '</span><span class="cap">' + esc(m.line || m.said || mmss(m.t)) + '</span></button>';
          }).join('') + '</div>' : '') + '</section>';
      });
      if (!shown) html += '<div class="bd-empty"><b>Nothing yet.</b>' + (ss.length ? '這個分類還沒有。' : '一起玩的時候按「高光」或「翻車」，<br>那一刻就會變成一張拍立得留在這裡。') + '</div>';
      html += '</div>';
      if (S.room) {
        var rm = view.querySelector('.bd-room'); if (rm) rm.hidden = true;
        var w = view.querySelector('.bd-arcw'); if (!w) { w = document.createElement('div'); w.className = 'bd-arcw'; view.appendChild(w); }
        w.innerHTML = html;
      } else view.innerHTML = html;
    });
  }
  function openMoment(id) {
    DB.get('moments', id).then(function (m) {
      if (!m) return;
      var u = m.img ? URL.createObjectURL(m.img) : ''; if (u) blobs.push(u);
      openSheet('<div class="bd-grab"></div>' + (u ? '<img class="bd-big" src="' + u + '" alt="">' : '') +
        '<p class="bd-line">' + (m.line ? esc(m.charName) + '：' + esc(m.line) : m.said ? '你：' + esc(m.said) : '（這一刻沒有留下話）') + '</p>' +
        '<p class="bd-meta">' + (m.kind === 'high' ? '高光' : '翻車') + (m.auto ? ' · ' + esc(m.charName) + ' 幫你記的' : '') + ' · ' + esc(m.game || '') + ' · ' + dateStr(m.at) + ' · 第 ' + mmss(m.t) + '</p>' +
        '<div class="bd-btns">' + (u ? '<button type="button" data-b="dl" data-id="' + esc(m.id) + '">' + '存成圖片</button>' : '') + '<button type="button" class="danger" data-b="delmom" data-id="' + esc(m.id) + '">刪除</button></div>', '回憶');
    });
  }
  function download(id) {
    DB.get('moments', id).then(function (m) {
      if (!m || !m.img) return;
      var a = document.createElement('a'), u = URL.createObjectURL(m.img);
      a.href = u; a.download = (m.game || 'game') + '-' + (m.kind === 'high' ? '高光' : '翻車') + '-' + new Date(m.at).toISOString().slice(0, 10) + '.jpg';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 2000);
    });
  }

  // ---------- 底部面板 ----------
  var sheetT = 0;
  function openSheet(html, label) {
    clearTimeout(sheetT);
    sheetWrap.hidden = false; sheetWrap.classList.remove('out');
    sheetWrap.innerHTML = '<div class="bd-dim" data-b="close"></div><div class="bd-sheet" role="dialog" aria-modal="true" aria-label="' + esc(label) + '">' + html + '</div>';
  }
  function closeSheet() {
    if (sheetWrap.hidden) return;
    sheetWrap.classList.add('out');
    sheetT = setTimeout(function () { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; }, 230);
  }
  function sw(k, title, sub) { return '<button type="button" class="bd-row" role="switch" data-b="sw" data-k="' + k + '" aria-checked="' + !!CFG[k] + '"><span><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><i class="bd-sw" aria-hidden="true"></i></button>'; }
  function opts(k, list) { return '<div class="bd-opts" role="group">' + list.map(function (o) { return '<button type="button" data-b="opt" data-k="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (CFG[k] === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>'; }
  function settings() {
    var nm = esc(S.ch.name), tts = hasTts();
    openSheet('<div class="bd-grab"></div><h2>陪玩設定</h2><p class="s">隨時可以改，馬上生效。</p>' +
      '<h3>主動搭話</h3>' + opts('freq', FREQS) + sw('talk', nm + ' 會自己開口', '關掉的話，只有你說話時 TA 才回') +
      '<h3>搭子性格</h3>' + opts('style', STYLES.map(function (s) { return [s[0], s[1]]; })) +
      '<h3>卡關提示</h3>' + opts('level', LEVELS) + '<p class="s" style="margin-top:8px">說「怎麼過」「卡關了」或按「卡關了」都會變成求助。' + nm + ' 不確定的攻略會老實說，不會亂編。</p>' +
      '<h3>畫面與聲音</h3>' +
      sw('look', '開口前看一眼畫面', S.mock ? '示範模式看不到畫面' : S.vision ? '截一張小圖給 ' + nm + ' 看，看完就刪' : '現在用的 AI 模型不會看圖，開了也看不到') +
      sw('auto', '自動記下高光與翻車', nm + ' 反應很大的那一刻，自動存一張拍立得（三分鐘最多一次）') +
      sw('voice', '念出來', tts ? '用 ' + nm + ' 的聲音' : '用瀏覽器內建的朗讀') +
      '<h3>讓隊友也聽到 ' + nm + '</h3>' +
      '<select class="bd-sel" id="bdsink" aria-label="' + nm + ' 的聲音輸出到"><option value="">預設（只有你聽得到）</option></select>' +
      sw('both', '同時從我的耳機播', '送進虛擬線的同時，自己也聽得到') +
      '<div class="bd-tip">網頁不能直接把聲音塞進麥克風。做法是：裝一條<b>虛擬音訊線</b>（Windows 用 VB-CABLE、Mac 用 BlackHole），在上面選它的<b>輸入端</b>（例如 CABLE Input），再到 Discord／遊戲語音把<b>麥克風</b>選成它的輸出端（CABLE Output）。想同時讓隊友聽到你，用 Voicemeeter 把真麥克風和虛擬線混在一起。' +
      (tts ? '' : '<br><b>注意：</b>' + nm + ' 現在用的是瀏覽器內建朗讀，這種聲音送不過去。到「設定 → 聲音與通話」替 TA 挑一個雲端聲音才行。') + '</div>' +
      '<div class="bd-btns"><button type="button" data-b="close">好</button><button type="button" class="danger" data-b="end">結束這一場</button></div>', '陪玩設定');
    var sel = document.getElementById('bdsink');
    if (sel && VO.el && typeof VO.el.setSinkId === 'function') {
      outputs().then(function (list) {
        if (!list || !document.getElementById('bdsink')) return;
        list.filter(function (d) { return d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications'; }).forEach(function (d) {
          var o = document.createElement('option'); o.value = d.deviceId;
          o.textContent = (d.label || '輸出裝置') + (/cable|blackhole|voicemeeter|virtual|loopback|vb-audio/i.test(d.label) ? '　· 虛擬線' : '');
          if (d.deviceId === CFG.sink) o.selected = true;
          sel.appendChild(o);
        });
      });
      sel.addEventListener('change', function () { CFG.sink = sel.value; saveCfg(); voUnlock(); applySink().then(function (ok) { if (ok) toast(CFG.sink ? '之後 ' + S.ch.name + ' 的聲音會送到這裡' : '改回預設輸出'); }); });
    } else if (sel) { sel.disabled = true; sel.options[0].textContent = '這個瀏覽器不能選輸出裝置（用 Chrome 或 Edge）'; }
  }

  // ---------- 點擊 ----------
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-b]'); if (!b || !root.contains(b)) return;
    var a = b.getAttribute('data-b'), R = S.room;
    if (a === 'back') {
      if (S.view === 'mem') { closeSheet(); freeBlobs(); if (S.room) backToRoom(); else setup(); return; }
      if (R && !R.ended) { finish(); return; }
      if (R) { leave(true); return; }
      W.back(); return;
    }
    if (a === 'pick') { var c = S.chars.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0]; setChar(c).then(function () { var gv = (document.getElementById('bdgame') || {}).value; setup(); var gi = document.getElementById('bdgame'); if (gi && gv != null) gi.value = gv; }); return; }
    if (a === 'game') { var gi2 = document.getElementById('bdgame'); if (gi2) gi2.value = b.getAttribute('data-n'); return; }
    if (a === 'style' || a === 'src') {
      CFG[a] = b.getAttribute('data-k'); saveCfg();
      var gv2 = (document.getElementById('bdgame') || {}).value, sc = view.querySelector('.bd-setup'), y = sc ? sc.scrollTop : 0;
      setup(); var gi3 = document.getElementById('bdgame'); if (gi3 && gv2 != null) gi3.value = gv2; var sc2 = view.querySelector('.bd-setup'); if (sc2) sc2.scrollTop = y;
      return;
    }
    if (a === 'start') { start(); return; }
    if (a === 'mem') { closeSheet(); renderMem(); return; }
    if (a === 'mf') { memFilter = b.getAttribute('data-k'); renderMem(); return; }
    if (a === 'mom') { openMoment(b.getAttribute('data-id')); return; }
    if (a === 'dl') { download(b.getAttribute('data-id')); return; }
    if (a === 'delmom') { var id = b.getAttribute('data-id'); DB.del('moments', id).then(function () { closeSheet(); memCount(); renderMem(); toast('刪掉了'); }); return; }
    if (a === 'delses') {
      var sid = b.getAttribute('data-id');
      if (b.getAttribute('data-sure') !== '1') { b.setAttribute('data-sure', '1'); b.style.color = 'var(--coral)'; toast('再按一次，連同這場的拍立得一起刪掉'); setTimeout(function () { b.removeAttribute('data-sure'); b.style.color = ''; }, 3000); return; }
      DB.all('moments').then(function (ms) { return Promise.all(ms.filter(function (m) { return m.sid === sid; }).map(function (m) { return DB.del('moments', m.id); })); }).then(function () { return DB.del('sessions', sid); }).then(function () { memCount(); renderMem(); });
      return;
    }
    if (a === 'close') { closeSheet(); return; }
    if (a === 'ai') { try { W.go('AI.html'); } catch (er) { toast('到「設定 → AI 服務」檢查'); } return; }
    if (!R) return;
    if (a === 'send') sendText();
    else if (a === 'mic') micToggle();
    else if (a === 'help') help('');
    else if (a === 'high') markMoment('high', false);
    else if (a === 'oops') markMoment('oops', false);
    else if (a === 'pip') pipToggle();
    else if (a === 'set') settings();
    else if (a === 'poke') { if (!R.pending && !speaking() && !R.ended) { R.lastAct = 0; R.holdUntil = 0; R.shush = 0; fire('idle'); } }
    else if (a === 'reshare') { getStream(R.kind).then(function (st) { if (S.room === R) { bindStream(R, st); sysLine(S.ch.name + ' 又看得到畫面了'); } }, function () { toast('沒有分享'); }); }
    else if (a === 'sw') {
      var k = b.getAttribute('data-k'); CFG[k] = !CFG[k]; saveCfg(); b.setAttribute('aria-checked', String(CFG[k]));
      if (k === 'voice' && !CFG.voice) voStop();
      if (k === 'talk') { touch(); if (CFG.talk) R.shush = 0; }
    }
    else if (a === 'opt') {
      var k2 = b.getAttribute('data-k'); CFG[k2] = b.getAttribute('data-v'); saveCfg();
      Array.prototype.forEach.call(b.parentNode.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      if (k2 === 'freq') touch();
      if (k2 === 'style') saveSession(true);
    }
    else if (a === 'end') { closeSheet(); finish(); }
    else if (a === 'leave') leave(true);
  });
  function backToRoom() {
    var w = view.querySelector('.bd-arcw'); if (w) w.remove();
    var rm = view.querySelector('.bd-room'); if (rm) rm.hidden = false;
    S.view = 'room'; root.classList.add('room'); head();
    var R = S.room, v = document.getElementById('bdvid'); if (R && v && R.stream) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
    var f = document.getElementById('bdfeed'); if (f) f.scrollTop = f.scrollHeight;
  }

  document.addEventListener('keydown', function (e) {
    if (!S.room || S.room.ended || e.target && e.target.tagName === 'INPUT') return;
    if (e.altKey && (e.key === 'h' || e.key === 'H')) { e.preventDefault(); markMoment('high', false); }
  });
  window.addEventListener('pagehide', function () { var R = S.room; if (R && !R.ended && S.conv) W.api('/api/conversations/' + encodeURIComponent(S.conv.id) + '/action', { body: { type: 'game_mark', clear: true, sid: R.sid } }).catch(function () {}); stopRoom(); });
  window.__wosViewingConv = function () { return S.room && S.conv ? S.conv.id : null; };

  // ---------- 啟動 ----------
  if (!W || !W.live) { view.innerHTML = '<div class="bd-setup"><p class="bd-note">遊戲搭子要在 WARMTH OS 裡打開。</p></div>'; return; }
  memCount();
  Promise.all([W.api('/api/characters'), W.api('/api/providers').catch(function () { return null; })]).then(function (r) {
    S.chars = ((r[0] && (r[0].characters || r[0])) || []).filter(function (c) { return c && c.id && c.kind !== 'npc'; });
    S.prov = r[1] || null;
    S.mock = !!(r[1] && r[1].active && r[1].active.provider === 'mock');
    var want = null; try { want = sessionStorage.getItem('warmth.buddy.char'); } catch (e) { /* 略過 */ }
    var c = S.chars.filter(function (x) { return x.id === want; })[0] || S.chars[0];
    if (!c) { view.innerHTML = '<div class="bd-setup"><p class="bd-note">還沒有角色。先到「角色搜尋」認識一位吧。</p></div>'; return; }
    setChar(c).then(setup);
  }).catch(function () { view.innerHTML = '<div class="bd-setup"><p class="bd-note">讀不到角色，等一下再打開一次。</p></div>'; });

  // 給測試用
  window.__bd = { S: S, CFG: CFG, react: react, demo: demo, fire: fire, markMoment: markMoment, sendText: sendText, help: help, begin: begin, DB: DB, soon: function () { var R = S.room; if (R) { R.lastAct = 0; R.holdUntil = 0; } } };
})();
