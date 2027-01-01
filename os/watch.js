/* 一起看（Watch）
 * 貼上影片連結（YouTube、bilibili、抖音、直接的影片網址）或選手機裡的影片，和角色一起看、邊看邊聊。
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
 * B 站：播放器在別的網域，拿不到播放進度，所以計時是手動的（「開始看了」／暫停、點時間對時）。
 * 沒按也沒關係：點了播放器、在這裡說了話，或進來半分鐘左右，就當作開始了——TA 不會因為少按一下就整場不開口。
 * 短網址（b23.tv）、番劇、課程放不進來播：改用「陪看模式」——你在 B 站那邊看，這邊計時，TA 照樣跟著聊。
 *
 * 分寸（照「不冷場」的規則）：夜裡（23–06 點）間隔拉長、句子更輕；對方說「等一下／先別說話」就安靜五分鐘；
 * 每次帶給後端：這是第幾句、這次是短反應／小感想／小問題、對方多久沒出聲、是不是深夜、會不會被唸出來。
 * 你在放映廳說的話也走 watch_tick（帶 text）：後端先記一筆「播到哪、這一段的台詞」（離開就清掉），再交給一般聊天的流程，
 * 所以 TA 答得出「剛剛那句」，回覆也跟主動搭話一樣快。截圖給 TA 看則是先送 watch_mark，再照原本的方式傳圖。
 *
 * 本機：warmth.watch.hist（最近看過的，最多 12 筆）、warmth.watch.voice／talk／freq／look／ptalk（設定）、
 *      warmth.watch.bilisb（B 站播放器在這台裝置上要不要用另一種方式載入）、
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
  var S = { chars: [], ch: null, conv: null, room: null, mock: false, vision: false, voice: true, talk: true, freq: 'normal', look: true, ptalk: false, mode: 'wide', dm: true, mood: '' };

  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } }
  S.voice = lsGet('warmth.watch.voice', 'on') !== 'off';
  S.talk = lsGet('warmth.watch.talk', 'on') !== 'off';
  S.freq = { quiet: 'quiet', chatty: 'chatty' }[lsGet('warmth.watch.freq', 'normal')] || 'normal';
  S.look = lsGet('warmth.watch.look', 'on') !== 'off';
  S.ptalk = lsGet('warmth.watch.ptalk', 'off') === 'on';
  S.dm = lsGet('warmth.watch.dm', 'on') !== 'off';
  S.mode = lsGet('warmth.watch.mode', 'wide') === 'tall' ? 'tall' : 'wide';
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* 略過 */ } }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mmss(t) { t = Math.max(0, Math.floor(t || 0)); var h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s; }
  function hms(s) { var m = String(s || '').match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; }
  var toast = window.WOS.ui.notice(toastEl, 2800);
  var untoast = toast.hide;
  function isNight() { var h = window.__wt && typeof window.__wt.hour === 'number' ? window.__wt.hour : new Date().getHours(); return h >= 23 || h < 6; }   // __wt.hour：測試用
  function av(c) { var a = (c && c.avatar) || ''; return a.charAt(0) === '/' ? '..' + a : a; }
  function svg(d, cls) { return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : '') + '>' + d + '</svg>'; }
  function hist() { try { return JSON.parse(localStorage.getItem('warmth.watch.hist') || '[]') || []; } catch (e) { return []; } }
  function saveHist(it) { var h = hist().filter(function (x) { return x.url !== it.url || !it.url; }); h.unshift(it); lsSet('warmth.watch.hist', JSON.stringify(h.slice(0, 12))); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  var PAD = /iPad/.test(navigator.platform || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var IOS = PAD || /iPhone|iPod/i.test(navigator.userAgent || '');
  var MOBILE = PAD || /iPhone|iPod|Android/i.test(navigator.userAgent || '');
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
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    eye: '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><path d="M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"/>',
    clock: '<path d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16z"/><path d="M12 7.5V12l3 2"/>',
    adj: '<path d="M8 9.5l4-4 4 4M8 14.5l4 4 4-4"/>'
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
  // ---------- 抖音：用抖音官方的嵌入播放器（open.douyin.com/player/video?vid=…，和「一起刷抖音」同一個）----------
  // 認得：douyin.com/video/<id>、iesdouyin.com/share/video/<id>、網址裡的 modal_id=<id>，和分享出來的 v.douyin.com 短網址（請 b23 小函式代跟轉址）
  var DYPLAYER = 'https://open.douyin.com/player/video?vid=';
  function parseDy(u) {
    var x; try { x = new URL(u); } catch (e) { return null; }
    var host = x.hostname.toLowerCase(), path = x.pathname, m;
    if (!/(^|\.)(douyin\.com|iesdouyin\.com)$/.test(host) || /^live\./.test(host)) return null;
    var id = (m = path.match(/\/(?:share\/)?video\/(\d{15,21})(?!\d)/)) ? m[1] : (m = x.search.match(/[?&](?:modal_id|vid|aweme_id|item_id)=(\d{15,21})(?!\d)/)) ? m[1] : '';
    if (id) return { kind: 'dy', id: id, url: 'https://www.douyin.com/video/' + id, raw: u };
    if (host === 'v.douyin.com' && (m = path.match(/^\/([0-9A-Za-z_-]{4,})/))) return { kind: 'dy', sub: 'short', url: 'https://v.douyin.com/' + m[1] + '/', raw: u };
    return null;
  }
  function parse(raw) {
    raw = String(raw || '').replace(/[​‎‏﻿]/g, '').trim();
    if (!raw) return null;
    var m = raw.match(/https?:\/\/[^\s<>"'「」『』【】（），。、；：！？]+/i), found = m ? m[0] : '', url = found;
    if (!url) {
      m = raw.match(/(?:^|[\s】」』）:：])((?:[\w-]+\.)*(?:bilibili\.com|b23\.tv|bili2233\.cn|youtube\.com|youtube-nocookie\.com|youtu\.be|douyin\.com|iesdouyin\.com)\/[^\s<>"'「」『』【】（），。、；：！？]*)/i);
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
      else if (shortSite(url) === 'douyin' && (src = parseDy(url))) { /* 抖音影片 */ }
      else if (/^https?:\/\/\S+\.(mp4|webm|ogg|ogv|mov|m4v|m3u8)(\?\S*)?$/i.test(url)) src = { kind: 'video', src: url, url: url };
      else src = { kind: 'ext', url: url, host: (url.match(/^https?:\/\/([^\/?#]+)/i) || [])[1] || '', site: shortSite(url) || undefined };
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
    var sms = src.site || (src.kind === 'dy' ? 'douyin' : '');
    if (sms) { var sm = shareMeta(raw, found, sms); src.title = sm.title || undefined; if (sm.by) src.by = sm.by; }
    return src;
  }
  // ---------- 抖音、小紅書的分享文案 ----------
  // 抖音：「8.92 ZmQ:/ 07/15 x@G.vS 標題 #話題 https://v.douyin.com/xxxx/ 复制此链接，打开Dou音搜索，直接观看视频！」或「看看【某某的作品】標題」
  // 小紅書：「標題 http://xhslink.com/a/xxxx，复制本条信息，打开【小红书】App查看精彩内容！」或「【標題 - 作者 | 小红书 - 你的生活指南】」
  // 網頁讀不到影片本身（也不替她登入），只讀分享文案裡看得到的標題與作者。
  function shortSite(u) {
    var h = ''; try { h = new URL(u).hostname.toLowerCase(); } catch (e) { return ''; }
    if (/(^|\.)(douyin\.com|iesdouyin\.com|douyinvod\.com)$/.test(h)) return 'douyin';
    if (/(^|\.)(xhslink\.com|xiaohongshu\.com|xhscdn\.com)$/.test(h)) return 'xhs';
    return '';
  }
  function shareMeta(raw, found, site) {
    var t = String(raw || '').replace(found, ' '), by = '', m;
    if ((m = t.match(/【([^【】]{1,40}?)的作品】/))) { by = m[1]; t = t.replace(m[0], ' '); }
    if ((m = t.match(/【([^【】]+?)\s+-\s+([^【】|｜]+?)\s*[|｜]\s*小[红紅]书[^【】]*】/))) { t = m[1]; by = by || m[2]; }
    t = t.replace(/(复制|複製)(此|本条|本條)(链接|鏈接|連結|信息|訊息)[\s\S]*$/, '')
      .replace(/[，,]?\s*打[开開]\s*(Dou音|抖音)\s*搜索[\s\S]*$/i, '')
      .replace(/(复制|複製)?\s*打[开開]\s*(Dou音|抖音|【?小[红紅]书】?)\s*(App)?[，,]?\s*(看看)?/gi, ' ')
      .replace(/^\s*\d+(\.\d+)?\s+/, '').replace(/[A-Za-z0-9]{2,6}:\/\s*/g, ' ').replace(/\b\d{2}\/\d{2}\b/g, ' ').replace(/\b[\w]+@[\w]+\.[\w]+\b/g, ' ')
      .replace(/^[\s【】「」\-|｜,，。:：]+|[\s【】「」\-|｜,，。:：]+$/g, '').replace(/\s+/g, ' ').trim();
    var t0 = t; t = t.replace(/(?:^|\s)#\s*[^\s#]+/g, ' ').replace(/\s+/g, ' ').trim() || t0.replace(/#\s*/g, '').trim();   // 「#日落 #晚霞」這種話題標籤不算片名
    if (t.length > 60) t = t.slice(0, 60) + '…';
    return { title: t, by: by.trim().slice(0, 30), site: site };
  }
  function siteOf(src) {
    if (src.site === 'douyin' || src.kind === 'dy') return '抖音';
    if (src.site === 'xhs') return '小紅書';
    if (src.kind === 'yt') return 'YouTube 影片';
    if (src.kind === 'bili') return src.sub === 'live' ? 'bilibili 直播' : src.sub === 'bangumi' ? 'bilibili 番劇' : src.sub === 'paid' ? 'bilibili 課程' : 'bilibili 影片';
    return '';
  }
  // ---------- B 站短網址（b23.tv）→ 影片 ----------
  // 瀏覽器跟不了 b23.tv 的轉址（B 站沒開跨網域），所以請 Supabase 上的「b23」小函式代跟，只拿回最後的影片網址。
  // 解析過的記在這台裝置上，同一個短網址第二次就不用再問。函式還沒部署、連不到時，照舊用陪看模式並說明原因。
  var B23K = 'warmth.watch.b23', b23Pend = {};
  function b23Key(u) { var m = String(u || '').match(/^https?:\/\/(?:[\w-]+\.)?(b23\.tv|bili2233\.cn|v\.douyin\.com)\/([0-9A-Za-z_-]+)/i); return m ? m[1].toLowerCase() + '/' + m[2] : ''; }
  function b23Map() { try { return JSON.parse(localStorage.getItem(B23K) || '{}') || {}; } catch (e) { return {}; } }
  function fnOf(name) {
    if (window.__wt && window.__wt[name + 'Base']) return { url: window.__wt[name + 'Base'], key: 'test-key' };   // 測試用
    var a = null; try { a = window.top.YOWEN_AUTH_CONFIG; } catch (e) { a = null; }
    a = a || window.YOWEN_AUTH_CONFIG;
    return a && a.supabaseUrl ? { url: String(a.supabaseUrl).replace(/\/+$/, '') + '/functions/v1/' + name, key: String(a.supabasePublishableKey || a.supabaseAnonKey || '') } : null;
  }
  function b23Fn() { return fnOf('b23'); }

  // ---------- B 站影片的公開資料：簡介、CC 字幕、彈幕 ----------
  // 播放器裡的畫面讀不到，但 B 站公開的資料讀得到（Supabase 上的「bili」小函式代讀，不登入 B 站、只讀大家都看得到的）。
  // 有了這些，TA 知道這部片在講什麼、這一段在說什麼、大家在刷什麼。函式還沒部署時什麼都不做，照舊。
  var biliMemo = {};
  function biliVid(src) { return !!(src && src.kind === 'bili' && (src.bvid || src.aid) && src.sub !== 'live'); }
  function fetchBili(src) {
    if (!biliVid(src)) return Promise.resolve(null);
    var k = (src.bvid || 'av' + src.aid) + '/' + (src.p || 1);
    if (biliMemo[k]) return biliMemo[k];
    var f = fnOf('bili');
    if (!f || typeof fetch !== 'function') return Promise.resolve(null);
    var ctl = typeof AbortController === 'function' ? new AbortController() : null, tm = setTimeout(function () { if (ctl) ctl.abort(); }, 15000);
    var o = { credentials: 'omit' }; if (f.key) o.headers = { apikey: f.key }; if (ctl) o.signal = ctl.signal;
    var pr = fetch(f.url + '?' + (src.bvid ? 'bvid=' + encodeURIComponent(src.bvid) : 'aid=' + encodeURIComponent(src.aid)) + '&p=' + (src.p || 1), o)
      .then(function (r) { return r.ok ? r.json() : null; }, function () { return null; })
      .then(function (j) { clearTimeout(tm); if (!j || !j.title) { delete biliMemo[k]; return null; } return j; }, function () { clearTimeout(tm); delete biliMemo[k]; return null; });
    biliMemo[k] = pr;
    return pr;
  }
  // 拿到資料：補片名、記簡介、沒有自己的字幕就用 B 站的、記彈幕。quiet：開場前套用，不跳提示
  function applyBili(R, j, quiet) {
    if (!R || !j || R.info) return;
    R.info = j;
    var bits = [];
    if (j.owner) bits.push('UP 主「' + j.owner + '」');
    if (j.tname) bits.push('分區：' + j.tname);
    if (j.part) bits.push('這一 P：' + j.part);
    if (j.dur) bits.push('長度 ' + mmss(j.dur));
    var d = String(j.desc || '').replace(/\s+/g, ' ').trim().replace(/[。．.！!～~\s]+$/, '');
    if (d && d !== '-' && d !== j.title) bits.push('簡介：' + (d.length > 200 ? d.slice(0, 200) + '…' : d));
    R.infoText = (R.autoTitle && j.title ? '片名《' + j.title + '》，' : '') + bits.join('；');
    if (R.autoTitle && j.title) {
      R.autoTitle = false; R.title = j.title.slice(0, 80);
      if (!quiet) { head(); saveHist({ url: R.src.url || '', title: R.title, auto: 0, thumb: R.src.thumb || '', who: S.ch.name, at: Date.now() }); }
    }
    if (j.dur && !R.dur) R.dur = j.dur;
    var got = [];
    if ((!R.subs || !R.subs.length) && j.sub && j.sub.cues && j.sub.cues.length) { R.subs = j.sub.cues; R.subsFrom = j.sub.ai ? 'B 站自動字幕' : 'B 站字幕'; got.push(R.subsFrom); }
    if (j.dm && j.dm.length) { R.dm = j.dm; got.push(fmtN(j.dmTotal || j.dm.length) + ' 則彈幕'); }
    R.infoGot = ['簡介'].concat(got);
    if (!quiet) toast(S.ch.name + ' 讀到了這部片的' + R.infoGot.join('、'));
  }
  function fmtN(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  // 這一段的彈幕：最近 20 秒、重複刷的排前面（同一句被很多人刷＝大家的反應）
  function dmNear() {
    var R = S.room; if (!R || !R.dm || !R.dm.length || R.live) return '';
    var t = R.t, back = R.manual ? 30 : 20, cnt = {}, order = [], n = 0;
    var lo = 0, hi = R.dm.length;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (R.dm[mid][0] < t - back) lo = mid + 1; else hi = mid; }
    for (var i = lo; i < R.dm.length && R.dm[i][0] <= t + 1; i++) {
      var x = String(R.dm[i][1]).trim(), key = x.replace(/[\s!！?？~～。.,，]+/g, '').replace(/(.)\1{2,}/g, '$1$1');
      if (!key) continue; n++;
      if (!cnt[key]) { cnt[key] = { t: x, c: 0, at: i }; order.push(key); }
      cnt[key].c++;
    }
    if (!n) return '';
    order.sort(function (a, b) { return cnt[b].c - cnt[a].c || cnt[b].at - cnt[a].at; });
    var out = [], len = 0;
    for (var k2 = 0; k2 < order.length && out.length < 8; k2++) { var it = cnt[order[k2]], s2 = it.t.slice(0, 30) + (it.c > 2 ? '×' + it.c : ''); if (len + s2.length > 190) break; out.push(s2); len += s2.length + 1; }
    return (n >= 25 ? '（這段彈幕很多）' : '') + out.join('／');
  }

  var DYWHY = { gone: '這個短網址已經失效了', not_douyin: '這個短網址不是抖音的影片', unknown: '找不到這個短網址是哪一支', busy: '短網址解析得太頻繁，等一下再試' };
  var B23WHY = { gone: '這個短網址已經失效了', not_bili: '這個短網址不是 B 站的影片', unknown: '找不到這個短網址是哪一部', busy: '短網址解析得太頻繁，等一下再試' };
  // → Promise<{ src }>（解析成功，src 是完整的 bilibili 來源）或 { why }（沒解析出來的原因）；永遠不會 reject
  function resolveShort(src) {
    var k = b23Key(src && src.url);
    if (!k) return Promise.resolve({ why: '短網址放不進來播' });
    var dy = src.kind === 'dy';
    var to = function (u) {
      var s = dy ? parseDy(u) : parseBili(u, src.raw || '');
      if (!s || s.kind !== src.kind || s.sub === 'short') return { why: dy ? '找不到這個短網址是哪一支' : B23WHY.unknown };
      if (src.title) s.title = src.title;
      s.short = src.url;
      return { src: s };
    };
    var hit = b23Map()[k];
    if (hit && hit.u) return Promise.resolve(to(hit.u));
    if (b23Pend[k]) return b23Pend[k];
    var f = b23Fn();
    if (!f || typeof fetch !== 'function') return Promise.resolve({ why: '短網址暫時解析不出來' });
    var ctl = typeof AbortController === 'function' ? new AbortController() : null, tm = setTimeout(function () { if (ctl) ctl.abort(); }, 9000);
    var o = { credentials: 'omit' }; if (f.key) o.headers = { apikey: f.key }; if (ctl) o.signal = ctl.signal;
    var p = fetch(f.url + '?u=' + encodeURIComponent(src.url), o).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.ok && j && j.url) {
          var m = b23Map(); m[k] = { u: j.url, at: Date.now() };
          var ks = Object.keys(m); if (ks.length > 60) ks.sort(function (x, y) { return (m[x].at || 0) - (m[y].at || 0); }).slice(0, ks.length - 60).forEach(function (x) { delete m[x]; });
          lsSet(B23K, JSON.stringify(m));
          return to(j.url);
        }
        return { why: (j && (dy ? DYWHY[j.code] : B23WHY[j.code])) || '短網址暫時解析不出來' };
      });
    }, function () { return { why: '短網址暫時解析不出來' }; }).then(function (x) { clearTimeout(tm); delete b23Pend[k]; return x; });
    b23Pend[k] = p;
    return p;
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
      if (src.sub === 'short') return { ok: true, text: 'bilibili 短網址，正在找是哪一部…' };
      return { ok: true, text: 'bilibili 影片' + tail() };
    }
    if (src.kind === 'dy') return src.sub === 'short' ? { ok: true, text: '抖音短網址，正在找是哪一支…' } : { ok: true, text: '抖音影片' + (src.by ? '（' + src.by + '）' : '') };
    if (src.kind === 'ext' && /(?:^|\.)(douyin\.com|iesdouyin\.com)/i.test(src.host || ''))
      return { ok: false, text: '這個抖音網址不是一支影片（直播、圖文、主頁放不進來播），會用陪看模式' };
    if (src.kind === 'ext' && /(?:^|\.)(tiktok\.com|kuaishou\.com)/i.test(src.host || ''))
      return { ok: false, text: (/tiktok/i.test(src.host) ? 'TikTok' : '快手') + '不讓站外嵌入播放器，也要登入才看得到，放不進來播。可以在那邊開著看，這裡陪你聊' };
    if (src.site) return { ok: false, text: siteOf(src) + '的影片放不進來播，會用陪看模式：妳在' + siteOf(src) + '看，這邊陪妳聊' + (src.by ? '（' + src.by + '）' : '') };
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
  // 字幕檔的編碼：先看 BOM，再試 UTF-8；都不是就在 Big5 與 GB18030 之間挑「常用字比較多」的那個。
  // 解出來常用字太少＝多半是亂碼：回 null，寧可請使用者另存成 UTF-8，也不要把亂碼交給 TA。
  var COMMON = '的是不我你了這这在有人們们來来個个說说會会嗎吗麼么什沒没對对好要就也都還还那他她很到去想看知道可以';
  function cjkScore(t) {
    var cjk = 0, hit = 0, bad = 0;
    for (var i = 0; i < t.length; i++) {
      var c = t.charCodeAt(i);
      if (c === 0xFFFD) bad++;
      else if (c >= 0x4E00 && c <= 0x9FFF) { cjk++; if (COMMON.indexOf(t.charAt(i)) >= 0) hit++; }
      else if (c >= 0xE000 && c <= 0xF8FF) bad++;          // 私用區：解錯編碼的典型痕跡
    }
    return { cjk: cjk, hit: hit, bad: bad, rate: cjk ? hit / cjk : 0 };
  }
  function decodeSub(buf) {
    var b = new Uint8Array(buf), dec = function (enc, fatal) { try { return new TextDecoder(enc, { fatal: !!fatal }).decode(buf); } catch (e) { return null; } };
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) return dec('utf-16le');
    if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) return dec('utf-16be');
    var z0 = 0, z1 = 0, n = Math.min(b.length, 400);
    for (var i = 0; i + 1 < n; i += 2) { if (b[i] === 0) z0++; if (b[i + 1] === 0) z1++; }
    if (n >= 8 && z1 > n / 5 && z0 < n / 40) return dec('utf-16le');   // 沒有 BOM 的 UTF-16
    if (n >= 8 && z0 > n / 5 && z1 < n / 40) return dec('utf-16be');
    var u = dec('utf-8', true);
    if (u != null) return u;
    var tw = /^zh-(TW|HK|MO|Hant)/i.test(navigator.language || ''), best = null;
    (tw ? ['big5', 'gb18030'] : ['gb18030', 'big5']).forEach(function (enc) {
      var t = dec(enc, true); if (t == null) t = dec(enc);
      if (t == null) return;
      var sc = cjkScore(t); sc.text = t;
      sc.v = sc.rate - (sc.bad / Math.max(1, sc.cjk + sc.bad)) * 2;
      if (!best || sc.v > best.v + 0.02) best = sc;
    });
    if (!best) return null;
    if (best.cjk >= 6 && (best.rate < 0.05 || best.bad > best.cjk * 0.1)) return null;   // 有一堆漢字卻幾乎沒有常用字＝亂碼
    return best.text;
  }
  function readSubFile(file) {
    return file.arrayBuffer().then(function (buf) {
      var txt = decodeSub(buf);
      if (txt == null) { var er = new Error('enc'); er.enc = true; throw er; }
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
  var pickedFile = null, pickedList = [], pickedSubs = null, autoTitle = '', startSeq = 0;
  function setup() {
    stopRoom();
    startSeq++;                                                // 等待中的「開始」作廢
    root.classList.remove('room'); root.classList.remove('busy');
    if (kickEl) kickEl.textContent = '';
    if (whoEl) whoEl.textContent = '和 ' + (S.ch ? S.ch.name : 'TA') + ' 一起看';
    var nm = esc(S.ch ? S.ch.name : 'TA');
    var tall = S.mode === 'tall';
    var h = '<div class="wt-setup"><div class="wt-hero"><h1>今晚想一起看什麼？</h1><p>' +
      (tall ? '選幾支手機裡的短影片，和 ' + nm + ' 一支一支往下滑。' : '貼上連結，或選一部手機裡的影片，和 ' + nm + ' 邊看邊聊。') + '</p></div>';
    h += '<div class="wt-mode" role="radiogroup" aria-label="房型" data-wk-capsule="wt-mode" data-v="' + S.mode + '"><i class="th" aria-hidden="true"></i>' +
      [['wide', '一部片', '橫式'], ['tall', '短影片', '直式']].map(function (x) {
        return '<button type="button" role="radio" data-w="mode" data-m="' + x[0] + '" aria-checked="' + (S.mode === x[0]) + '"><b>' + x[1] + '</b><small>' + x[2] + '</small></button>';
      }).join('') + '</div>';
    h += '<div class="wt-field"><label for="wturl">' + (tall ? '直式影片連結' : '影片連結') + '</label><div class="wt-inwrap"><input id="wturl" type="text" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="YouTube、B 站、抖音的連結或分享文字" autocomplete="off">' +
      '<button type="button" class="wt-paste" data-w="paste">貼上</button></div><p class="wt-rec" id="wtrec" aria-live="polite" hidden></p></div>';
    h += '<div class="wt-or">或</div><button type="button" class="wt-file" data-w="file">' + svg(IC.film) + '<span id="wtfilen">' + (tall ? '選手機裡的短影片（可多選）' : '選手機裡的影片') + '</span></button><input id="wtfile" type="file" accept="video/*"' + (tall ? ' multiple' : '') + ' hidden>';
    h += '<div class="wt-field"><label for="wttitle">片名</label><input id="wttitle" maxlength="80" placeholder="YouTube 會自動抓片名"></div>';
    h += '<div class="wt-field"><label for="wtnote">想先跟 ' + nm + ' 說的話</label><textarea id="wtnote" maxlength="160" placeholder="不填也可以。例如：這是我最近很喜歡的樂團現場"></textarea></div>';
    if (!tall) h += '<button type="button" class="wt-sub" data-w="sub" id="wtsubb">' + svg(IC.sub) + '<span id="wtsubn">加字幕檔</span></button><input id="wtsubf" type="file" accept=".srt,.vtt,.ass,.ssa,text/vtt,application/x-subrip,text/plain" hidden>';
    h += '<button type="button" class="wt-go" data-w="start" id="wtgo">' + svg(IC.play) + '<span>' + (tall ? '開始一起刷' : '開始一起看') + '</span></button>';
    h += '<button type="button" class="wt-what" data-w="what" aria-expanded="false" aria-controls="wtwhat">' + nm + ' 看得到什麼' + svg(IC.chev) + '</button>' +
      '<div class="wt-fold" id="wtwhat"><p class="wt-note">片名、播到哪、你說的話；有字幕檔還讀得到台詞。YouTube、B 站和抖音的畫面看不到；手機裡的影片，開口前會先看一眼畫面（AI 模型要會看圖）。</p></div>';
    if (S.mock) h += '<p class="wt-note demo">示範模式：還沒設定 AI，' + nm + ' 的話會比較簡單。</p>';
    if (IOS) h += '<div class="wt-ios"><p class="wt-note">' + (PAD ? 'iPad 可以分割畫面：一邊開抖音、小紅書，一邊開這裡。看的時候用捷徑截圖，' + nm + ' 就看得到、說一句。' : '抖音、小紅書按「分享」→「複製連結」貼上來。看的時候用捷徑截圖，回來 ' + nm + ' 就看得到。') + '</p><button type="button" class="wt-link" data-w="shortcuts">捷徑怎麼建</button></div>';
    var hs = hist();
    if (hs.length) h += '<div class="wt-hist"><h3>最近看過</h3>' + hs.map(function (x, i) { return '<button type="button" class="wt-hi" data-w="again" data-i="' + i + '"><span class="th" style="' + (x.thumb ? 'background-image:url(' + esc(x.thumb) + ')' : '') + '">' + (x.thumb ? '' : svg(IC.play)) + '</span><span><b>' + esc(x.title || x.url || '影片') + '</b><small>和 ' + esc(x.who || '') + '，' + new Date(x.at).toLocaleDateString() + '</small></span></button>'; }).join('') + '</div>';
    h += '</div>';
    view.innerHTML = h;
    pickedFile = null; pickedSubs = null; autoTitle = '';
    var fi = document.getElementById('wtfile'), ti = document.getElementById('wttitle'), ui = document.getElementById('wturl');
    fi.addEventListener('change', function () {
      pickedList = Array.prototype.slice.call((fi.files || []), 0, 40);
      pickedFile = pickedList[0] || null;
      var many = pickedList.length > 1;
      document.getElementById('wtfilen').textContent = !pickedFile ? (tall ? '選手機裡的短影片（可多選）' : '選手機裡的影片')
        : many ? pickedList.length + ' 支短影片' : pickedFile.name;
      root.querySelector('.wt-file').classList.toggle('on', !!pickedFile);
      if (pickedFile && !many && (!ti.value || ti.value === autoTitle)) { autoTitle = pickedFile.name.replace(/\.[^.]+$/, ''); ti.value = autoTitle; }
      recog();
    });
    ui.addEventListener('input', recog);
    ui.addEventListener('paste', function () { setTimeout(recog, 0); });
    var sbf = document.getElementById('wtsubf');
    if (sbf) sbf.addEventListener('change', function () {
      var f = this.files && this.files[0]; if (!f) return;
      readSubFile(f).then(function (cues) {
        if (!cues.length) { toast('這個檔案裡沒有讀到字幕，支援 .srt、.vtt、.ass'); return; }
        pickedSubs = { name: f.name, cues: cues };
        document.getElementById('wtsubn').textContent = '字幕：' + f.name + '（' + cues.length + ' 句）';
        document.getElementById('wtsubb').classList.add('on');
      }, function (er) { toast(er && er.enc ? '字幕檔的編碼看不懂，請另存成 UTF-8 再加一次' : '字幕檔讀不出來'); });
    });
    if (extQ.length) { var q = extQ; extQ = []; q.forEach(extLink); }   // 分享進來的連結（畫面還沒好時先收著）
  }
  // 連結欄改變：告訴使用者認出了什麼、片名能帶就帶
  function recog() {
    var ui = document.getElementById('wturl'), ti = document.getElementById('wttitle'), el = document.getElementById('wtrec'); if (!ui || !el) return null;
    var raw = ui.value.trim(), src = raw ? parse(raw) : null, d = describe(src);
    if (!raw || pickedFile) { el.hidden = true; el.textContent = ''; }
    else {
      el.hidden = false; el.className = 'wt-rec' + (d ? (d.ok ? ' ok' : ' co') : ' no');
      el.innerHTML = svg(d ? (d.ok ? IC.ok : IC.ext) : IC.x) + '<span>' + esc(d ? d.text : '這看起來不是影片連結') + '</span>';
      if (src && (src.kind === 'bili' || src.kind === 'dy') && src.sub === 'short') resolveShort(src).then(function (x) {
        if (ui.value.trim() !== raw || pickedFile) return;      // 已經改貼別的了
        var d2 = x.src ? describe(x.src) : { ok: false, text: x.why + '，會用陪看模式。想放進來播，請貼' + (src.kind === 'dy' ? ' douyin.com/video/… ' : ' bilibili.com/video/BV… ') + '的完整網址' };
        el.className = 'wt-rec' + (d2.ok ? ' ok' : ' co');
        el.innerHTML = svg(d2.ok ? IC.ok : IC.ext) + '<span>' + esc(d2.text + (x.src && d2.ok ? '（短網址）' : '')) + '</span>';
      });
    }
    if (ti && !pickedFile) {
      if (src && src.title && src.kind !== 'yt' && (!ti.value || ti.value === autoTitle)) { autoTitle = src.title; ti.value = src.title; }
      else if (autoTitle && ti.value === autoTitle && !(src && src.title && src.kind !== 'yt')) { ti.value = ''; autoTitle = ''; }   // 換貼了別的連結：上一個自動帶的片名拿掉   // YouTube 自己抓得到片名，旁邊的字多半是你寫的話
      ti.placeholder = !src ? 'YouTube 會自動抓片名' : src.kind === 'yt' ? 'YouTube 會自動抓片名' : src.kind === 'bili' ? 'B 站抓不到片名，幫忙填一下' : src.kind === 'dy' ? '抖音抓不到片名，幫忙填一下' : '填了 ' + S.ch.name + ' 才知道在看什麼';
    }
    return src;
  }

  // ---------- 放映廳 ----------
  var PLACEHOLDER = { '抖音影片': 1, 'bilibili 影片': 1, 'bilibili 直播': 1, 'YouTube 影片': 1, '一部影片': 1, '這部影片': 1 };
  function startRoom(src, title, note, opt) {
    opt = opt || {};
    stopRoom();                                                // 不會同時開兩場
    startSeq++;
    root.classList.remove('busy');
    root.classList.add('room');
    untoast();
    var now = Date.now();
    var R = S.room = {
      sid: now.toString(36) + Math.random().toString(36).slice(2, 7),   // 這一場的編號：TA 的回覆帶著它回來，上一場晚到的回覆不會混進來
      src: src, title: title || '這部影片', autoTitle: !!opt.autoTitle || !title || !!PLACEHOLDER[title], note: note || '', by: opt.by || '', subs: opt.subs || null,
      t: src.kind === 'bili' ? (src.start || 0) : 0, dur: 0, live: src.kind === 'bili' && src.sub === 'live',
      playing: false, everPlayed: false, ended: false, endSent: false, since: now, pending: false, msgs: {},
      comp: src.kind === 'ext' || (src.kind === 'bili' && !src.embed) || (src.kind === 'dy' && !src.id), manual: src.kind === 'ext' || src.kind === 'bili' || src.kind === 'dy', extClock: 0,
      lastAct: now, gapMs: 9e9, holdUntil: 0, unanswered: 0, lastEvAt: 0, ev: null, pausedAt: 0, nearEnd: false, fails: 0, holdFail: false,
      prevT: -1, prevWall: 0, typedAt: 0, composing: false, lastUser: null, demoUsed: {}, ytVol: 100, blobs: [],
      n: 0, lastAskN: -9, userSent: 0, lastUserAt: 0, confirmed: false, hint: null, autoAt: now + 25000, screenAt: now, lastTick: now, hiddenAt: 0,
      shush: 0, markAt: 0, markKey: '', marked: false, noDuck: false, talkPause: false, noSb: lsGet('warmth.watch.bilisb', '') === 'off', reloads: 0,
      vert: !!opt.vert, q: opt.q || null, qi: 0, clips: 0
    };
    if (R.vert) root.classList.add('tall'); else root.classList.remove('tall');
    if (opt.info) applyBili(R, opt.info, true);                 // 開場前就拿到的 B 站資料：開場那句就用得到
    else if (biliVid(src)) fetchBili(src).then(function (j) { if (S.room === R && j) applyBili(R, j); });   // 晚到的：到了再補
    var h = '<div class="wt-screen" id="wtscreen"></div>' +
      (R.vert && R.q && R.q.length > 1 ? '<div class="wt-q" id="wtq"><button type="button" data-w="clip" data-d="-1" aria-label="上一支">' + svg(IC.up) + '</button><b id="wtqn"></b><button type="button" data-w="clip" data-d="1" aria-label="下一支">' + svg(IC.down) + '</button></div>' : '') +
      '<div class="wt-fail" id="wtfail"><div><span>播放器沒動？</span><button type="button" data-w="reload">重新載入</button><button type="button" data-w="comp">改成陪看</button></div></div>' +
      '<div class="wt-bar">' +
      '<button type="button" class="wt-man" data-w="manual" id="wtman" hidden></button>' +
      '<button type="button" class="wt-clock" data-w="sync" id="wtclockb"><span class="r"><i class="wt-live" id="wtlive"></i><b id="wtclock">0:00</b>' + svg(IC.adj, 'adj') + '</span><small id="wtstate">還沒開始</small></button>' +
      '<div class="wt-talk' + (S.talk ? '' : ' off') + '" id="wttalk"><button type="button" class="tg" data-w="talk" aria-pressed="' + S.talk + '" aria-label="' + esc(S.ch.name) + ' 主動搭話">' + svg(IC.talk) + '</button>' +
      '<button type="button" class="fq" data-w="freq" aria-haspopup="dialog" aria-label="搭話頻率"><span id="wtfq"></span>' + svg(IC.chev) + '</button></div>' +
      '<button type="button" class="wt-chip ic' + (S.voice ? ' on' : '') + '" data-w="voice" aria-pressed="' + S.voice + '" aria-label="' + esc(S.ch.name) + ' 的聲音">' + svg(IC.voice) + '</button></div>' +
      '<div class="wt-feedwrap"><div class="wt-feed" id="wtfeed" aria-live="polite"></div>' +
      '<button type="button" class="wt-new" data-w="tobottom" id="wtnew" hidden>' + svg(IC.down) + esc(S.ch.name) + ' 說了新的一句</button></div>' +
      '<div class="wt-input">' + (src.kind === 'file' ? '<button type="button" class="wt-mini" data-w="shot" aria-label="截一張給 ' + esc(S.ch.name) + ' 看">' + svg(IC.cam) + '</button>' : '') +
      (canMic() ? '<button type="button" class="wt-mini" data-w="mic" id="wtmic" aria-pressed="false" aria-label="用說的">' + svg(IC.mic) + '</button>' : '') +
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
    paintQ();
    saveHist({ url: src.url || '', title: R.title, auto: R.autoTitle ? 1 : 0, thumb: src.thumb || '', who: S.ch.name, at: now });
    action('watch_start', ctx({ note: R.note, demo: S.mock ? demoLine('start') : undefined }));
    syncClock();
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
    R.manual = R.comp || src.kind === 'bili' || src.kind === 'ext' || src.kind === 'dy';
    R.screenAt = Date.now();
    box.className = 'wt-screen' + (R.comp ? ' comp' : '') + (R.vert && !R.comp ? ' tall' : '') + (src.kind === 'dy' && !R.comp ? ' dy' : '');
    // 播放器還沒畫出來（或根本載不出來）時，底下墊著片名，不是一塊純黑
    var ph = '<div class="wt-ph" aria-hidden="true"><b>' + esc(R.autoTitle ? (siteOf(src) || '影片') : R.title) + '</b><small>播放器載入中…</small></div>';
    if (R.comp) {
      var bili = src.kind === 'bili', dyk = src.kind === 'dy', site = bili ? ' B 站' : src.kind === 'yt' ? ' YouTube ' : dyk || src.site ? siteOf(src) : '原本的網站';
      var why = R.compWhy || (dyk ? (src.sub === 'short' ? '短網址放不進來播' : '改成陪看了') : src.site ? siteOf(src) + '的影片放不進來播' : bili ? (src.sub === 'short' ? '短網址放不進來播' : src.sub === 'bangumi' ? '番劇有版權限制，不能站外播放' : src.sub === 'paid' ? '課程影片不能站外播放' : '改成陪看了') : src.kind === 'yt' ? '改成陪看了' : '這個網站的影片放不進來播');
      // 老實說：手機上跳去別的 App，這一頁就停住了，TA 說不了話
      // App 版正在分享畫面：Android 的 TA 用小泡泡浮在別的 App 上說；iPhone 的螢幕廣播看完回來一次說
      var andLive = R.extLive && DEV && DEV.platform === 'android-native', iosLive = R.extLive && DEV && DEV.platform === 'ios-native';
      var how = andLive ? '切去' + site + '也沒關係：' + esc(S.ch.name) + ' 開口前會看一眼畫面，用小泡泡跟妳說。'
        : iosLive ? '去' + site + '看吧：回到餘溫時，' + esc(S.ch.name) + ' 看一眼妳回來之前的畫面再說。'
        : PAD ? '在' + site + '打開來看，這邊照樣聊。用分割畫面或子母畫面，就能一邊播一邊聊。'
        : MOBILE ? '在' + site + '打開來看。離開這個畫面的時候 ' + esc(S.ch.name) + ' 說不了話，回來會接著聊。'
        : '在' + site + '打開來看，這邊照樣聊。';
      h = '<div class="wt-comp"><b>' + esc(why) + '</b><p>' + how + (bili && src.sub === 'short' ? '想放進來播，改貼 bilibili.com/video/BV… 的完整網址。' : dyk && src.sub === 'short' ? '想放進來播，改貼 douyin.com/video/… 的完整網址。' : '') + '</p><div class="acts">' +
        '<a class="wt-open" href="' + esc(src.url) + '" target="_blank" rel="noopener noreferrer" data-w="open">' + svg(IC.ext) + '在' + site + '打開</a>' +
        ((bili && src.embed) || (dyk && src.id) || src.kind === 'yt' ? '<button type="button" class="wt-link" data-w="embed">放回這裡播</button>' : '') +
        (S.nw ? '<button type="button" class="wt-link" data-w="nwatch" aria-pressed="' + !!R.extLive + '">' + (R.extLive ? '停止分享畫面' : '讓 ' + esc(S.ch.name) + ' 看著畫面') + '</button>' : '') + '</div></div>';
    } else if (src.kind === 'yt') {
      h = ph + '<iframe id="wtfr" src="https://www.youtube-nocookie.com/embed/' + esc(src.id) + '?enablejsapi=1&playsinline=1&rel=0' + (R.t > 1 ? '&start=' + Math.floor(R.t) : src.start ? '&start=' + src.start : '') + '&origin=' + encodeURIComponent(location.origin) +
        '" title="' + esc(R.title) + '" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>';
    } else if (src.kind === 'dy') {
      // 抖音官方嵌入播放器；sandbox 同 B 站：不讓它把整個 WARMTH 換成抖音 App 的下載頁
      h = ph + '<iframe id="wtfr" src="' + esc(DYPLAYER + encodeURIComponent(src.id) + '&autoplay=0') + '" title="' + esc(R.title) + '" scrolling="no" referrerpolicy="strict-origin-when-cross-origin"' +
        (R.noSb ? '' : ' sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"') +
        ' allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen></iframe>';
    } else if (src.kind === 'bili') {
      // sandbox：不給「換掉最上層頁面」的權限——手機版播放器想把人帶去 App 時，整個 WARMTH 才不會被換走。
      // 實機上如果就是它讓播放器不動，使用者按「重新載入」會改成不加 sandbox 再載一次（R.noSb）；那樣真的播得起來，離開時記住這台裝置之後都這樣載。
      h = ph + '<iframe id="wtfr" src="' + esc(biliEmbed(src, R.everPlayed ? R.t : 0)) + '" title="' + esc(R.title) + '" scrolling="no" referrerpolicy="strict-origin-when-cross-origin"' +
        (R.noSb ? '' : ' sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-presentation allow-orientation-lock allow-storage-access-by-user-activation"') +
        ' allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen webkitallowfullscreen></iframe>';
    } else {
      // 不加 crossorigin：多數影片主機沒開 CORS，加了反而整部播不出來
      // 直式房不用系統控制列（那條會壓在對話上），改成點畫面暫停／繼續，中間放一顆大的播放鍵
      h = '<video id="wtvid" src="' + esc(src.src) + '"' + (R.vert ? '' : ' controls') + ' playsinline webkit-playsinline preload="metadata"></video>' +
        (R.vert ? '<button type="button" class="wt-tap" id="wttap" data-w="tap" aria-label="暫停或繼續">' + svg(IC.play, 'big') + '</button>' : '');
    }
    box.innerHTML = h;
    if (!R.comp) box.insertAdjacentHTML('beforeend', '<div class="wt-dm" id="wtdm" aria-hidden="true"></div>');
    var man = document.getElementById('wtman'), cb = document.getElementById('wtclockb');
    if (man) { man.hidden = !R.manual; man.removeAttribute('data-k'); }
    if (cb) { cb.classList.toggle('man', R.manual && !R.live); cb.disabled = !R.manual || R.live; }   // 直播沒有「播到哪」，時鐘只算看了多久
    var fr0 = document.getElementById('wtfr');
    if (fr0) fr0.addEventListener('load', function () { if (S.room === R) box.classList.add('ld'); });
    if (!R.comp && src.kind === 'yt') {
      var fr = fr0, n = 0;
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
      var tapb = function () { var t = document.getElementById('wttap'); if (t) t.classList.toggle('on', vid.paused); };
      vid.addEventListener('play', function () { tapb(); if (R.talkPause) { R.talkPause = false; R.prevT = -1; return; } setPlaying(true); });
      vid.addEventListener('pause', function () { tapb(); if (R.talkPause) return; if (!vid.ended) setPlaying(false); });   // TA 開口時自己按的暫停不算「你暫停了」
      tapb();
      vid.addEventListener('ended', function () { onEnded(); });
      vid.addEventListener('error', function () {
        if (S.room !== R) return;
        if (src.kind === 'video') { R.comp = true; R.compWhy = '這個影片檔在這裡播不了'; renderScreen(); paint(); }
        else toast('這部影片的格式這台裝置播不了');
      });
    }
    if (R.vert && !R.comp && !R.swiped) { R.swiped = true; bindSwipe(box); }
    failRow();
  }
  /* ---------- 短影片：換下一支 ----------
     直式房的片源是一條佇列（手機裡選的幾支，或一個直接的影片網址）。
     上下滑、按鈕、播完都會換片；每換一支就重畫播放器、時間歸零，並讓 TA 對新的這支給一句短反應。
     滑到最後一支之後不會繞回開頭，會跟 TA 說「看完了」。 */
  function clipTo(i, how) {
    var R = S.room; if (!R || !R.vert || !R.q || !R.q.length) return false;
    i = Math.max(0, Math.min(R.q.length - 1, i));
    if (i === R.qi && how !== 'first') return false;
    var d = i - R.qi;
    R.qi = i; R.clips++;
    var it = R.q[i];
    R.src = it; R.title = it.name || ('第 ' + (i + 1) + ' 支'); R.autoTitle = !it.name;
    R.t = 0; R.dur = 0; R.prevT = -1; R.ended = false; R.nearEnd = false; R.endSent = false;
    R.ev = null; R.sawFrame = false; R.playing = false; R.pausedAt = 0;
    var dn = document.getElementById('wtdone'); if (dn) dn.remove();
    renderScreen(); head(); paintQ(); paint();
    var v = document.getElementById('wtvid');
    if (v) { v.play().then(null, function () { /* 瀏覽器不給自動播：使用者自己按 */ }); }
    if (how !== 'first' && S.talk) queueEv(d > 0 ? 'clip' : 'clip_back', 1600, true);
    touch();
    return true;
  }
  function paintQ() {
    var R = S.room, el = document.getElementById('wtqn'); if (!R || !el) return;
    setText(el, (R.qi + 1) + ' / ' + R.q.length);
    var up = document.querySelector('#wtq [data-d="-1"]'), dw = document.querySelector('#wtq [data-d="1"]');
    if (up) up.disabled = R.qi <= 0;
    if (dw) dw.disabled = R.qi >= R.q.length - 1;
  }
  // 上下滑：只在直式房的螢幕上吃手勢，橫向滑動（想拖進度）不算
  function bindSwipe(box) {
    var R = S.room; if (!R || !R.vert || !R.q || R.q.length < 2) return;
    var y0 = 0, x0 = 0, t0 = 0, on = false;
    box.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) { on = false; return; }
      on = true; y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = Date.now();
    }, { passive: true });
    box.addEventListener('touchend', function (e) {
      if (!on) return; on = false;
      var t = e.changedTouches && e.changedTouches[0]; if (!t) return;
      var dy = t.clientY - y0, dx = t.clientX - x0;
      if (Math.abs(dy) < 56 || Math.abs(dy) < Math.abs(dx) * 1.4 || Date.now() - t0 > 900) return;
      clipTo(S.room.qi + (dy < 0 ? 1 : -1), 'swipe');
    }, { passive: true });
    var wheelAt = 0;
    box.addEventListener('wheel', function (e) {
      if (Math.abs(e.deltaY) < 24) return;
      var now = Date.now(); if (now - wheelAt < 600) return;
      wheelAt = now;
      clipTo(S.room.qi + (e.deltaY > 0 ? 1 : -1), 'wheel');
    }, { passive: true });
  }
  // 播放器沒動的退路：出現在螢幕正下方（不會被對話捲走）；按過「開始看了」或點進播放器就收起
  function failRow() {
    var R = S.room, el = document.getElementById('wtfail'); if (!R || !el) return;
    var age = Date.now() - R.screenAt, k = R.src.kind;
    var on = !R.comp && !R.ended && age > 8000 && age < 90000 && ((k === 'bili' && !R.confirmed) || (k === 'dy' && !R.confirmed) || (k === 'yt' && !R.everPlayed && !R.ytReady));
    if (el.classList.contains('on') !== on) el.classList.toggle('on', on);
  }
  function setComp(on, why) {
    var R = S.room; if (!R) return;
    R.comp = !!on; R.compWhy = on ? (why || '') : '';
    if (on && R.src.kind === 'bili') { R.noSb = false; lsDel('warmth.watch.bilisb'); }   // 換了載入方式還是不行：別記住
    if (!R.everPlayed) R.autoAt = Date.now() + 25000;
    renderScreen(); paint();
  }
  // 「重新載入」：B 站第一次按會換一種方式載（不加 sandbox）
  function reloadPlayer() {
    var R = S.room; if (!R || R.comp) return;
    R.reloads++;
    if (R.src.kind === 'bili' || R.src.kind === 'dy') R.noSb = true;
    renderScreen(); paint();
  }

  // ---------- 進度與狀態 ----------
  function setText(el, t) { if (el && el.textContent !== t) el.textContent = t; }
  function paint() {
    var R = S.room; if (!R || !watchVisible) return;
    var now = Date.now(), hint = R.hint && now < R.hint.until && R.playing ? R.hint.text : '';
    var st = R.ended ? (R.manual ? '看完了' : '播完了') : !R.everPlayed ? '還沒開始' : R.playing ? (hint || S.ch.name + ' 在看') : '暫停中';
    setText(document.getElementById('wtclock'), mmss(R.t));
    setText(document.getElementById('wtstate'), st);
    var lv = document.getElementById('wtlive'); if (lv) lv.classList.toggle('on', R.playing);
    var m = document.getElementById('wtman');
    if (m && !m.hidden) {
      // 這顆不是播放鍵（影片不歸它管），是「我開始看了」：線框、有字，計時中縮成一顆暫停
      var k = R.playing ? 'on' : R.everPlayed ? 'paused' : 'idle';
      if (m.getAttribute('data-k') !== k) {
        m.setAttribute('data-k', k); m.className = 'wt-man ' + k;
        m.innerHTML = k === 'on' ? svg(IC.pause) : svg(IC.clock) + '<span>' + (k === 'idle' ? '開始看了' : '繼續看') + '</span>';
        m.setAttribute('aria-label', k === 'on' ? '暫停計時' : k === 'idle' ? '開始看了（開始計時）' : '繼續看（繼續計時）');
      }
    }
  }
  function setPlaying(on, quiet) {
    var R = S.room; if (!R) return;
    on = !!on;
    if (R.playing === on) { paint(); return; }
    var now = Date.now();
    R.playing = on;
    if (on) {
      if (!R.everPlayed) { R.everPlayed = true; R.firstPlayAt = now; R.lastAct = now; R.gapMs = gap(true); }
      else if (R.pausedAt && now - R.pausedAt > 45000 && !R.ended) queueEv('resume', 2500);
      if (R.ev && R.ev.type === 'pause') R.ev = null;
      R.holdUntil = Math.max(R.holdUntil, now + 8000);
      if (R.ended) { R.ended = false; R.nearEnd = false; }
      if (R.endSent) { R.endSent = false; var dn = document.getElementById('wtdone'); if (dn) dn.remove(); }   // 說了看完又接著看（或播完重播）：這一場繼續
      R.pausedAt = 0;
    } else {
      R.pausedAt = now;
      if (R.ev && R.ev.type === 'resume') R.ev = null;
      if (!quiet && !R.ended && R.t > 15) queueEv('pause', 6000);
    }
    R.prevT = -1;
    paint();
  }
  // how：btn＝按了「開始看了」、blur＝點進播放器、auto＝等了半分鐘、speak＝在這裡說了話、open＝按了「在 B 站打開」
  function manualSet(on, how) {
    var R = S.room; if (!R || !R.manual) return;
    var now = Date.now();
    R.extClock = on ? now : 0;
    if (how === 'btn' || how === 'blur') { R.confirmed = true; R.hint = null; }
    else if (on && how) R.hint = { text: '先當作開始了', until: now + 60000 };
    setPlaying(on);
    failRow();
  }
  function nudge(d) {
    var R = S.room; if (!R) return;
    R.t = d === 0 ? 0 : Math.max(0, R.t + d);
    if (R.playing) R.extClock = Date.now();
    R.hint = null;
    paint();
    var el = document.getElementById('wtsynct'); if (el) el.textContent = mmss(R.t);
  }
  function onEnded() {
    var R = S.room; if (!R || R.ended) return;
    if (R.vert && R.q && R.qi < R.q.length - 1) { clipTo(R.qi + 1, 'ended'); return; }   // 還有下一支：自己接下去
    R.ended = true; R.ev = null;
    setPlaying(false);
    if (S.talk && !R.endSent && !R.holdFail) finish();
  }
  // 這一頁停住了一陣子（切去別的 App、鎖螢幕、分頁被凍住）又回來
  function woke(gone, tHidden) {
    var R = S.room; if (!R || gone < 5000) return;
    var now = Date.now();
    R.prevT = -1; R.lastTick = now;
    R.holdUntil = Math.max(R.holdUntil, now + 6000);
    if (R.manual && R.playing) {
      if (!R.comp && MOBILE) {
        // 嵌在這裡的播放器：手機／平板切走時影片多半被系統暫停，這段時間不算進去（不然時鐘超前，TA 會講到還沒播的地方）
        if (tHidden != null) R.t = tHidden;
        R.extClock = now;
        if (gone > 30000) R.hint = { text: '時間不準就點這裡', until: now + 45000 };
      } else if (R.comp && gone > 45000 && S.freq !== 'quiet' && now >= R.shush) queueEv('return', 2500, true);   // 陪看：影片在另一邊照播，時間照算；回來了輕輕接一句
    }
    touch();
    paint();
  }
  // The system can cover this page without hiding the document. Let
  // the clock advance from elapsed time, not a live one-second repaint.
  var watchVisible=false, watchInbox=false;
  function syncClock() {
    var R=S.room;
    if (!R) return;
    if (!watchVisible) {
      clearInterval(R.loop);
      R.loop=0;
      if (!R.hiddenAt) { R.hiddenAt=Date.now(); R.tHidden=R.t; }
      return;
    }
    if (R.hiddenAt) {
      var now=Date.now(), gone=now-R.hiddenAt, at=R.tHidden;
      R.hiddenAt=0; R.tHidden=null;
      if (R.manual && R.playing && R.extClock) {
        R.t+=Math.max(0,now-R.extClock)/1000;
        R.extClock=now;
      }
      R.prevT=-1;
      R.lastTick=now;
      woke(gone,at);
      paint();
    }
    if (!R.loop) R.loop=setInterval(tick,1000);
  }
  function foreground(show) {
    watchVisible=!!show;
    if (!watchVisible) cancelMic();
    syncClock();
    syncInbox();
  }
  function tick() {
    var R = S.room; if (!R || !watchVisible) return;
    var now = Date.now(), dt = now - (R.lastTick || now);
    R.lastTick = now;
    if (dt > 5000 && !document.hidden) woke(dt, null);         // 沒收到 visibilitychange（計時器被凍住）也接得住
    if (R.manual && R.playing && R.extClock) { R.t += (now - R.extClock) / 1000; R.extClock = now; }
    // 安全網：手動計時的來源，進來半分鐘還沒開始，就當作開始了（不能因為少按一下，TA 就整場不開口）
    if (R.manual && !R.everPlayed && !R.ended && now >= R.autoAt && onTop() && !document.hidden && sheetWrap.hidden) manualSet(true, 'auto');
    paint(); failRow();
    if (!R.manual) {
      // 跳進度：時間跟牆上的鐘對不起來
      if (R.prevT >= 0 && R.everPlayed && !R.talkPause && now - R.firstPlayAt > 5000) {
        var exp = R.prevT + (R.playing ? (now - R.prevWall) / 1000 : 0), d = R.t - exp;
        if (Math.abs(d) > 20) queueEv(d > 0 ? 'forward' : 'back', 3000);
      }
      R.prevT = R.t; R.prevWall = now;
      if (!R.nearEnd && R.playing && R.dur >= 180 && R.dur - R.t <= Math.max(30, Math.min(90, R.dur * 0.06)) && R.dur - R.t > 6) { R.nearEnd = true; queueEv('near_end', 500, true); }
    }
    if (!S.talk || R.pending || R.holdFail || speaking() || userBusy() || R.endSent || !onTop() || document.hidden) return;
    if (R.ev && now >= R.ev.at) {
      var e = R.ev; R.ev = null;
      if ((e.type === 'pause' && R.playing) || (e.type !== 'pause' && e.type !== 'near_end' && !R.playing)) return;   // 情況已經變了
      if (e.type === 'near_end' && !R.playing) return;
      if (e.type !== 'near_end' && now < R.shush) return;      // 對方說了「先別說話」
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
    if (isNight()) k *= first ? 1.3 : 1.7;                    // 夜裡更少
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
      if (now < R.shush) return;                              // 對方說了「先別說話」
      if (isNight() && Math.random() < 0.5) return;           // 夜裡：不是每個動作都要有反應
    }
    R.ev = { type: type, at: now + delay };
  }
  // 一起看被別的畫面蓋住（例如點通知跳去別的 App）時先不開口
  function onTop() { try { var h = W.host; return !h || ((h.current || 'Watch') === 'Watch' && !h.legacy); } catch (e) { return true; } }
  function userBusy() {
    var R = S.room; if (!R) return false;
    var now = Date.now(), inp = document.getElementById('wtin');
    if (dictating) return true;                          // 正在用說的
    if (R.composing || now - R.typedAt < 5000) return true;   // 正在打字
    if (inp && document.activeElement === inp && inp.value.trim() && now - R.typedAt < 30000) return true;   // 打到一半還沒送
    return false;
  }
  // ---------- 看片的樣子 ----------
  // 從角色的標籤、性格描述裡認出一種看片的反應風格，當提示送給 TA（真正怎麼說還是看他自己的人設）。
  // 由具體往一般排，先中的算。認不出來就不送，不要硬塞一個。
  var MOOD = [
    [/偏執|佔有|控制欲|病嬌|偏执|占有/, '盯著你的反應看'],
    [/毒舌|吐槽|嘴砲|嘴炮|刻薄|傲嬌|傲娇|嘴賤/, '邊看邊吐槽'],
    [/害羞|內向|社恐|寡言|怕生|靦腆|内向/, '話少但靠得很近'],
    [/黏人|撒嬌|依賴|撒娇|愛討抱/, '一直要你注意他'],
    [/冷靜|理性|分析|推理|沉穩|高冷|聰明|冷静/, '愛挑細節講'],
    [/活潑|開朗|元氣|愛笑|熱情|中二|吵|聒噪|开朗/, '大驚小怪'],
    [/溫柔|體貼|治癒|溫暖|包容|溫順|温柔/, '輕聲附和']
  ];
  // 角色資料裡的標籤有時是陣列、有時是 { core: [...], contrast: '…' }：整棵攤平成字串再找
  function flat(v, out, dep) {
    if (v == null || dep > 3) return out;
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) v.forEach(function (x) { flat(x, out, dep + 1); });
    else if (typeof v === 'object') { for (var k in v) flat(v[k], out, dep + 1); }
    return out;
  }
  // 數值性格（0–100）：沒有寫在字裡的時候，用離中間最遠的那一項
  var MOODN = [['empathy', 1, '輕聲附和'], ['clingy', 1, '一直要你注意他'], ['rational', 1, '愛挑細節講'], ['humor', 1, '邊看邊吐槽'], ['candor', -1, '話少但靠得很近']];
  function moodOf(c) {
    var d = (c && c.data) || {};
    var t = flat([d.tags, d.tagline, d.speech, d.personality], [], 0).join(' ');
    for (var i = 0; i < MOOD.length; i++) if (MOOD[i][0].test(t)) return MOOD[i][1];
    var P = d.personality, best = '', bd = 12;
    if (P && typeof P === 'object' && !Array.isArray(P)) MOODN.forEach(function (x) {
      var v = Number(P[x[0]]); if (!isFinite(v)) return;
      var dev = (v - 50) * x[1];
      if (dev > bd) { bd = dev; best = x[2]; }
    });
    return best;
  }
  function voiceOn() { return !!S.voice && !!(window.speechSynthesis || (S.ch && S.ch.data && S.ch.data.voice && S.ch.data.voice.provider)); }
  function ctx(extra) {
    var R = S.room, b = { title: R.title, site: siteOf(R.src), fast: true, sid: R.sid };
    if (R.autoTitle) b.untitled = true;                       // 片名只是佔位字（B 站抓不到片名、使用者也沒填）：別讓 TA 拿它當片名聊
    if (R.by) b.by = R.by;
    if (R.dur > 0) b.dur = mmss(R.dur);
    if (!R.live && (R.everPlayed || R.t > 0)) b.at = mmss(R.t);
    if (isNight()) b.night = true;
    if (voiceOn()) b.voice = true;
    if (R.infoText) b.info = R.infoText;
    if (S.mood) b.mood = S.mood;
    if (R.vert) b.vert = true;
    var dm = dmNear(); if (dm) b.dm = dm;
    if (extra) for (var k in extra) if (extra[k] !== undefined && extra[k] !== '') b[k] = extra[k];
    return b;
  }
  // 這一句要怎麼說：短反應／小感想／小問題輪著來（問題最多三句一次；對方一直沒回就不問）
  function pickKind(ev) {
    var R = S.room;
    if (ev !== 'idle') return '';
    var canSee = !!subNear() || !!dmNear() || ((R.src.kind === 'file' || R.src.kind === 'video' || extFresh(R)) && S.look && S.vision && !S.mock);
    if (R.unanswered < 2 && R.n - R.lastAskN >= 3 && Math.random() < 0.45) { R.lastAskN = R.n; return 'ask'; }
    if (canSee && Math.random() < 0.4) return 'react';        // 看得到東西（字幕、畫面）才有短反應可言
    return 'thought';
  }
  function fire(ev) {
    var R = S.room; if (!R) return;
    var now = Date.now(), fresh = R.lastUser && !R.lastUser.used && now - R.lastUser.at < 150000;
    var body = ctx({ ev: ev === 'idle' ? '' : ev, desc: R.note, sub: subNear(), quiet: R.unanswered, said: fresh ? R.lastUser.text : '',
      n: R.n + 1, kind: pickKind(ev), mins: Math.floor((now - (R.lastUserAt || R.firstPlayAt || R.since)) / 60000) });
    if (S.mock) body.demo = demoLine(ev);
    if (fresh) R.lastUser.used = true;                        // 同一句話只提醒一次，不然會一直繞著它講
    R.unanswered++; R.firstDone = true; R.n++;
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
    if (R && R.extLive && DEV && S.look && S.vision && !S.mock) {   // App 版正在讓 TA 看螢幕（螢幕感知）：拿她回來之前那一張（塗黑過；排除名單、認不出卡號位置的那一眼略過）
      return DEV.call('screen.watch.frame', { characterId: S.ch && S.ch.id }).then(function (r) {
        var b = r && r.ok ? dataBlob(r.image) : null;
        return b ? upload(b).then(function (u) { return u || ''; }, function () { return ''; }) : '';
      }, function () { return ''; });
    }
    if (R && extFresh(R) && S.look && S.vision && !S.mock) {
      var b = dataBlob(R.ext.data); R.ext.used = true;
      return b ? upload(b).then(function (u) { return u || ''; }, function () { return ''; }) : Promise.resolve('');
    }
    if (!R || !v || (R.src.kind !== 'file' && R.src.kind !== 'video') || !S.look || !S.vision || S.mock || !v.videoWidth) return Promise.resolve('');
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
  // 示範模式（沒有 AI）：照情境挑一句現成的話。TA 看不到畫面、也看不到你，所以只說跟「一起看這件事」、片名、進度、你說過的話有關的句子，
  // 不說「剛剛那一下」「我看你都沒動」這種看到了才說得出口的話。片名只在開場講；同一個句型一場不重複。
  function demoLine(ev, text) {
    var R = S.room, un = R.autoTitle, t = '《' + R.title + '》', at = mmss(R.t);
    var lu = R.lastUser && Date.now() - R.lastUser.at < 150000 ? R.lastUser.text : '', said = String(text || lu || '').replace(/\s+/g, ' ').slice(0, 18);
    var mins = Math.floor(R.t / 60);
    var P = {
      start: un ? ['好啊，一起看\n這是什麼片？先跟我說一下', '來了來了\n這部是誰的影片？我想有個心理準備', '好，我坐你旁邊\n你怎麼會想看這個？']
        : [t + '？光看片名我就好奇了\n開始吧，我在你旁邊', '好啊，一起看' + t + '\n我先不猜，看了再說', t + '……你怎麼找到這部的？\n播吧，我準備好了'],
      idle: ['這樣一起看，比我自己看有意思多了', '我喜歡這樣，什麼都不用做，就坐在你旁邊', '你挑片的眼光，我想多認識一點', '有哪一段想跟我說的，隨時講，我在聽',
        '好久沒有這樣好好看完一部了', '看到喜歡的地方就戳我一下', '嗯……這樣很好', '想到什麼就說，不用整理成一句話'],
      ask: ['這部是別人推薦的，還是你自己逛到的？', '下次換我挑一部，你陪我看，好不好', '你平常都是一個人看這類的嗎？', '看完要不要跟我說你最喜歡哪裡？'],
      time: ['不知不覺看了 ' + mins + ' 分鐘了'],
      soft: ['不用回我，我只是想出個聲', '你專心看，我在旁邊', '嗯，我在'],
      said: ['你剛剛說「' + said + '」，我還在想這件事', '回到你說的「' + said + '」——我想聽你多說一點'],
      reply: ['「' + said + '」……嗯，我聽到了\n多跟我說一點', '你這樣一說，我更想知道後面了', '是喔——「' + said + '」\n我記著了', '嗯，我也是這樣想的'],
      pause: ['怎麼停了？', '暫停一下也好\n我等你，不急', '要去拿東西嗎？我等你'],
      resume: ['回來了？那我們繼續', '好，接著看'],
      'return': ['回來了？我在', '你回來了\n我們接著聊'],
      forward: ['欸，直接跳到 ' + at + '？', '跳這麼快，是想先看後面嗎'],
      back: ['要再看一次這段嗎？好啊', '倒回來了？那就再看一次'],
      near_end: ['快結束了……有點捨不得', '剩最後一點了\n看完跟我說你的感覺'],
      end: ['看完了\n謝謝你找我一起看，下次換我挑片，好不好', '結束了……\n這樣陪你看完一部，我很喜歡']
    };
    var key = P[ev] ? ev : 'idle';
    if (ev === 'idle') {
      if (said && !text && R.lastUser && !R.lastUser.used) key = 'said';
      else if (R.unanswered >= 2) key = 'soft';
      else if (mins >= 1 && !R.live && !R.demoUsed['time:0'] && Math.random() < 0.3) key = 'time';
      else if (R.n - R.lastAskN >= 3 && R.n > 0 && Math.random() < 0.4) { key = 'ask'; R.lastAskN = R.n; }
    }
    // 只說原文的角色（例如韓瑞俊）：示範台詞也說原文，附中文字幕（「原文 [[zh 字幕]]」，後端存訊息時會拆開）
    try { var NL = TOP.ywNL, nd = NL && NL.wdemo ? NL.wdemo(S.ch, key) : ''; if (nd) return nd; } catch (e) { /* 照舊用中文 */ }
    var idx = [];
    P[key].forEach(function (x, i) { if (!R.demoUsed[key + ':' + i]) idx.push(i); });
    if (!idx.length) { P[key].forEach(function (x, i) { delete R.demoUsed[key + ':' + i]; idx.push(i); }); }
    var pick = idx[Math.floor(Math.random() * idx.length)];
    R.demoUsed[key + ':' + pick] = 1;                         // 記句型的編號，不是整句字串（時間不同也算同一句）
    return P[key][pick];
  }
  // 連續失敗：不要一直打同一個壞掉的連線。原始錯誤訊息收在 title 裡，畫面上只說人話
  function failed(msg) {
    var R = S.room; if (!R) return;
    R.pending = false; showTyping(false); clearTimeout(R.pendT);
    R.fails++;
    R.lastAct = Date.now(); R.gapMs = Math.max(R.gapMs, 90000 * R.fails);
    var feed = document.getElementById('wtfeed'), raw = msg ? esc(String(msg).slice(0, 160)) : '';
    if (R.fails >= 3 && !R.holdFail) {
      R.holdFail = true;
      if (feed) { feed.insertAdjacentHTML('beforeend', '<div class="wt-sys err">AI 連線一直出錯，' + esc(S.ch.name) + ' 先不主動開口了。修好之後跟 ' + esc(S.ch.name) + ' 說句話就會恢復。<button type="button" data-w="ai">去檢查 AI 設定</button></div>'); scrollFeed(true); }
    } else if (!R.failShown && feed) {
      R.failShown = true;
      feed.insertAdjacentHTML('beforeend', '<div class="wt-sys err"' + (raw ? ' title="' + raw + '"' : '') + '>' + esc(S.ch.name) + ' 這句沒說出來，等等再試</div>'); scrollFeed(true);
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
    if (d.event === 'onError') {
      // 101／150＝上傳者不讓別的網站嵌入；100＝影片不存在或不公開；其他（2、5…）是參數或播放器的問題，重新載入可能就好
      var code = Number(info);
      if (code === 101 || code === 150) setComp(true, 'YouTube 不讓這部影片在別的網站播');
      else if (code === 100) setComp(true, '這部影片不存在，或沒有公開');
      else if (R.reloads < 1) { R.reloads++; toast('YouTube 播放器出錯了，重新載入一次'); renderScreen(); paint(); }
      else setComp(true, 'YouTube 播放器一直出錯');
    }
  });
  function ytState(s) {
    var R = S.room;
    if (R && R.talkPause) { if (s === 1) { R.talkPause = false; R.prevT = -1; } if (s === 1 || s === 2) return; }   // TA 開口時自己按的暫停／繼續，不算你按的
    if (s === 1) setPlaying(true); else if (s === 2) setPlaying(false); else if (s === 0) onEnded();
  }
  function ytCmd(func, args) { var fr = document.getElementById('wtfr'); if (!fr || !S.room || S.room.src.kind !== 'yt' || S.room.comp) return; try { fr.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: args || [] }), '*'); } catch (e) { /* 略過 */ } }
  // TA 說話時把影片壓低一點（能控制音量的來源：YouTube、手機裡的影片、影片檔；B 站的播放器控制不了）。
  // iPhone／iPad 的影片音量不能用程式改：設完讀回來，沒變就記下「這台壓不了」（R.noDuck），搭話面板會老實說，並給「開口時先暫停影片」。
  function canHold() { var R = S.room; return !!R && !R.comp && (R.src.kind === 'file' || R.src.kind === 'video' || R.src.kind === 'yt'); }
  function duck(on) {
    var R = S.room; if (!R || !!R.ducked === !!on) return;
    R.ducked = !!on;
    var v = document.getElementById('wtvid');
    if (S.ptalk && canHold()) {                                // 開口時先暫停影片，說完接著播
      if (on) {
        if (R.playing && !R.ended) {
          R.heldByTalk = true; R.talkPause = true;
          if (v) { try { v.pause(); } catch (e) { /* 略過 */ } } else ytCmd('pauseVideo');
        }
      } else if (R.heldByTalk) {
        R.heldByTalk = false;
        if (v) {
          var pr = null; try { pr = v.play(); } catch (e) { pr = null; }
          var bad = function () { if (S.room !== R) return; R.talkPause = false; setPlaying(false, true); toast('按一下影片繼續播'); };
          if (pr && pr.then) pr.then(function () { setTimeout(function () { R.talkPause = false; R.prevT = -1; }, 300); }, bad); else setTimeout(function () { R.talkPause = false; R.prevT = -1; }, 300);
        } else { ytCmd('playVideo'); setTimeout(function () { if (S.room === R) { R.talkPause = false; R.prevT = -1; } }, 1200); }
      }
      return;
    }
    ytCmd('setVolume', [on ? Math.round(Math.max(8, (R.ytVol || 100) * 0.3)) : (R.ytVol || 100)]);
    if (v) try {
      if (on) {
        R.vidVol = v.volume;
        var want = Math.max(0.05, v.volume * 0.3);
        v.volume = want;
        if (Math.abs(v.volume - want) > 0.02 && !v.muted && R.playing) duckFailed();   // 影片在播才算數（開場那兩句時還沒開播）
      } else if (typeof R.vidVol === 'number') v.volume = R.vidVol;
    } catch (e) { if (R.playing) duckFailed(); }
    else if (on && R.playing && R.src.kind === 'yt' && !R.comp && IOS) duckFailed();   // iPhone／iPad 的音量只有實體鍵，播放器不理音量指令
  }
  function duckFailed() {
    var R = S.room; if (!R || R.noDuck) return;
    R.noDuck = true;
    if (!canHold() || lsGet('warmth.watch.ducktip', '') === 'done') return;
    lsSet('warmth.watch.ducktip', 'done');                     // 只提一次：之後在搭話面板裡找得到
    var feed = document.getElementById('wtfeed'); if (!feed) return;
    var stick = nearBottom();
    feed.insertAdjacentHTML('beforeend', '<div class="wt-sys act">這台裝置沒辦法自動把影片壓小聲。<button type="button" data-w="ptalk-on">' + esc(S.ch.name) + ' 開口時先暫停影片</button></div>');
    keepTyping(feed); if (stick) scrollFeed(true);
  }
  // 點了 B 站播放器（焦點跑進 iframe）＝大概是按了播放：第一次幫忙開始計時，之後交給 ▶
  window.addEventListener('blur', function () {
    var R = S.room; if (!R || !R.manual || R.comp || R.confirmed) return;
    setTimeout(function () {
      var fr = document.getElementById('wtfr'); if (!fr || document.activeElement !== fr || S.room !== R) return;
      if (!R.everPlayed) manualSet(true, 'blur'); else if (!R.confirmed) { R.confirmed = true; R.hint = null; failRow(); paint(); }
    }, 0);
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
    if (text) R.lastUser = { text: text, at: Date.now(), used: false };
    R.unanswered = 0; R.fails = 0; R.holdFail = false; R.failShown = false;
    R.pending = true; touch(); showTyping(true);
    clearTimeout(R.pendT); R.pendT = setTimeout(function () { if (S.room === R && R.pending) { R.pending = false; showTyping(false); } }, 45000);
  }
  function convPath(tail) { return '/api/conversations/' + encodeURIComponent(S.conv.id) + '/' + tail; }
  // 你在這裡說話之前，先記一筆「播到哪、這一段的台詞」（不觸發回覆）。回你話走的是一般聊天那條路，沒有這一筆它不知道你在說哪一段。
  // 同一段 20 秒內不重記；離開或看完就清掉，不會留在聊天室。
  function mark() {
    var R = S.room; if (!R || !S.conv || S.mock) return Promise.resolve();
    var sub = subNear(), key = sub.slice(-40), now = Date.now();
    if (R.marked && now - R.markAt < 20000 && key === R.markKey) return Promise.resolve();
    R.marked = true; R.markAt = now; R.markKey = key;
    var b = ctx({ sub: sub, desc: R.note }); b.type = 'watch_mark';
    return W.api(convPath('action'), { body: b }).catch(function () { /* 記不成就照常送 */ });
  }
  function unmark(R) {
    if (!R || !R.marked || !S.conv) return;
    R.marked = false;
    W.api(convPath('action'), { body: { type: 'watch_mark', clear: true, sid: R.sid } }).catch(function () { /* 略過 */ });
  }
  // 「等一下／先別說話／我想專心看」：TA 安靜五分鐘（你說話 TA 還是會回）
  var SHUSH = /(等一下|等我一下|先別(說|講|吵)|先不要(說|講|吵)|別(說話|講話|吵)|不要(說話|講話|吵)|安靜(一下|點|一點)?|噓|專心看|閉嘴)/;
  function heard(t) {
    var R = S.room; if (!R) return;
    var now = Date.now();
    if (R.manual && !R.everPlayed && !R.ended) manualSet(true, 'speak');   // 都開口聊了，當然是在看了
    if (t && SHUSH.test(t)) {
      R.shush = now + 300000; R.holdUntil = Math.max(R.holdUntil, R.shush); R.ev = null;
      if (S.talk && !R.shushTold) { R.shushTold = true; sysLine(S.ch.name + ' 先安靜五分鐘'); }
    }
    if (t && R.autoTitle && !R.note && !R.userSent && t.length >= 2) R.note = t.slice(0, 80);   // 沒片名時，你的第一句話多半就在說這是什麼
    R.userSent++; R.lastUserAt = now;
  }
  function sysLine(text, cls) {
    var feed = document.getElementById('wtfeed'); if (!feed) return;
    var stick = nearBottom();
    feed.insertAdjacentHTML('beforeend', '<div class="wt-sys' + (cls ? ' ' + cls : '') + '">' + esc(text) + '</div>');
    keepTyping(feed); if (stick) scrollFeed(true);
  }
  function sendFail(R) { return function (e) { if (S.room !== R) return; R.pending = false; showTyping(false); toast(e && e.message ? e.message : '沒有送出'); }; }
  function sendText() {
    cancelMic();
    var R = S.room, inp = document.getElementById('wtin'); if (!R || !inp) return;
    var t = inp.value.trim(); if (!t) return;
    inp.value = ''; R.typedAt = 0;
    heard(t);
    userSpoke(t);
    if (S.tagged) {
      // 走一起看自己的那條路：後端先記一筆「播到哪、這一段的台詞」，再交給一般聊天（危機偵測、情緒、記憶照舊），回覆跟主動搭話一樣快。
      // 示範模式（沒有 AI）另外帶一句接得上的台詞，不然只會回跟片子無關的罐頭話。
      var b = ctx({ text: t, sub: subNear(), desc: R.note, demo: S.mock ? demoLine('reply', t) : undefined }); b.type = 'watch_tick';
      R.marked = true;
      if (S.mock) R.lastUser.used = true;                      // 已經接過這句了，下一次主動開口不要再複述一遍
      W.api(convPath('action'), { body: b }).catch(sendFail(R));
      return;
    }
    // 後端還是舊版（外殼還沒更新到）：照原本的路送
    mark().then(function () { return W.api(convPath('messages'), { body: { text: t, fast: true } }); }).catch(sendFail(R));
  }
  function nearBottom() { var f = document.getElementById('wtfeed'); return !f || f.scrollHeight - f.scrollTop - f.clientHeight < 90; }
  function scrollFeed(force) {
    var f = document.getElementById('wtfeed'); if (!f) return;
    if (force) { try { f.scrollTo({ top: f.scrollHeight, behavior: 'smooth' }); } catch (e) { f.scrollTop = f.scrollHeight; } newPill(false); }
  }
  function newPill(on) { var p = document.getElementById('wtnew'); if (p) p.hidden = !on; }
  // 模型偶爾會寫 markdown 或語氣標記：畫面上不顯示標記（表情符號、括號留著）
  function showText(t) {
    var o = String(t || '').replace(/\[\[[^\]]*\]\]/g, '').replace(/\[[A-Za-z][A-Za-z ,'-]{1,28}\]/g, '').replace(/<#[\d.]+#>/g, '')
      .replace(/(\*\*|__|~~|`)/g, '').replace(/(^|\n)\s{0,3}(?:[-*+>]|#{1,6})\s+/g, '$1').replace(/\*([^*\n]+)\*/g, '$1').replace(/[ \t]*\n[ \t]*/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/[ \t]{2,}/g, ' ').trim();
    return o || String(t || '').trim();
  }
  // 「模擬打錯字」的更正（*想）：不另外冒一顆泡泡，直接把上一顆裡的錯字改回來；還沒唸的話，唸的也是改好的
  var TYPO = { 再見: ['在見'], 已經: ['以經'], 因為: ['音為'], 所以: ['所已'], 應該: ['因該'], 時候: ['時後'], 覺得: ['覺的'], 知道: ['只道'], 可以: ['可已'], 晚安: ['碗安'], 一起: ['一器'], 現在: ['線在'], 喜歡: ['洗歡'], 真的: ['針的'], 等等: ['等登'], 明天: ['名天'], 在: ['再'], 再: ['在'], 的: ['得'], 得: ['的'], 做: ['作'], 那: ['哪'], 哪: ['那'], 嗎: ['馬'], 想: ['像'], 會: ['回'] };
  function unTypo(text, fix) {
    var right = String(fix || '').replace(/^\*/, '').trim(), wrongs = TYPO[right] || [];
    for (var i = 0; i < wrongs.length; i++) if (text.indexOf(wrongs[i]) >= 0) return text.replace(wrongs[i], right);
    return '';
  }
  function applyFix(fix) {
    var R = S.room, h = R && R.typoHold; if (!R) return;
    var el = h ? document.getElementById('wtm-' + h.id) : null, bb = el && el.querySelector('.b');
    var good = h ? unTypo(h.text, fix) : '';
    if (h) { clearTimeout(h.tm); R.typoHold = null; }
    if (good && bb) bb.textContent = showText(good);
    if (h && !h.said) say(h.id, good || h.text);
  }
  /* ---------- 彈幕 ----------
     TA 說的短句除了留在對話列，也從畫面右邊飄過去。長句子不飄（看不完），
     六條軌道輪著用、同一條要等上一句走掉一半才排進來，所以不會疊成一團。
     關掉動畫的人（prefers-reduced-motion）改成原地淡入淡出。 */
  var DML = 6, dmFree = [], dmSeq = 0;
  function dmReduce() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function danmaku(text) {
    var R = S.room; if (!S.dm || !R) return false;
    var box = document.getElementById('wtdm'); if (!box) return false;
    var t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!t || t.length > 24) return false;                   // 太長的就留在對話列裡
    var now = Date.now(), lane = -1, soonest = Infinity;
    for (var i = 0; i < DML; i++) { var f = dmFree[i] || 0; if (f <= now) { lane = i; break; } if (f < soonest) { soonest = f; lane = i; } }
    if ((dmFree[lane] || 0) > now + 1200) return false;      // 全部軌道都還在忙：這句就不飄了
    var red = dmReduce(), ms = red ? 3200 : Math.round(6200 + t.length * 170);
    dmFree[lane] = now + (red ? ms : Math.round(ms * 0.45));
    var el = document.createElement('b');
    el.className = 'wt-d' + (red ? ' still' : '');
    el.style.top = (4 + lane * 15) + '%';
    el.style.animationDuration = ms + 'ms';
    el.textContent = t;
    el.id = 'wtd-' + (++dmSeq);
    box.appendChild(el);
    var gone = function () { if (el.parentNode) el.parentNode.removeChild(el); };
    el.addEventListener('animationend', gone);
    setTimeout(gone, ms + 1500);                             // 動畫沒跑（分頁被凍住）也要清掉
    return true;
  }
  function addMsg(m) {
    var R = S.room, feed = document.getElementById('wtfeed'); if (!R || !feed) return;
    if (m.createdAt && m.createdAt < R.since - 3000) return;
    var meta = m.meta || {};
    if (meta.watchFrame || meta.watchMark) return;           // 給 TA 看的那一幕、「播到哪」的記號，不進對話
    var mine = m.sender === 'user', id = 'wtm-' + m.id, txt = String(m.content || '');
    if (!mine) {
      // 這則是哪一場的：一起看的回覆都帶著那一場的編號。上一場晚到的（換了連結重開、馬上又開一場）不顯示、不唸
      if (R.msgs[m.id] === 'skip') return;
      if (meta.watchSid) S.tagged = true;
      if (!R.msgs[m.id] && !document.getElementById(id) && (meta.watchSid ? meta.watchSid !== R.sid : (S.tagged && !R.userSent))) { R.msgs[m.id] = 'skip'; return; }
    }
    if (m.kind === 'system' && meta.error) { if (!R.msgs[m.id]) { R.msgs[m.id] = 1; failed(txt.replace(/^（|）$/g, '').replace(/^.*?：/, '')); } return; }
    if (m.kind === 'action') { if (!R.msgs[m.id]) { R.msgs[m.id] = 1; sysLine(txt); } return; }
    if (m.kind !== 'text' && m.kind !== 'voice' && m.kind !== 'image') return;
    if (!mine && m.sender !== S.ch.id) return;
    if (!mine && meta.fix) { if (!R.msgs[m.id]) { R.msgs[m.id] = 1; applyFix(txt); } return; }
    var body;
    if (m.kind === 'image') { var u = /^\/uploads\//.test(txt) ? txt : (meta.url || meta.image) || ''; var cap = meta.caption || meta.text || ''; body = (u ? '<img class="shot" ' + (u.charAt(0) === '/' ? 'data-u="' : 'src="') + esc(u) + '" alt="影片截圖">' : '') + esc(cap); }
    else body = esc(mine ? txt : showText(txt));
    if (!mine && m.kind !== 'image') body = nlWrap(body, meta);
    var el = document.getElementById(id), stick = mine || nearBottom();
    if (el) { var bb = el.querySelector('.b'); if (bb && bb.innerHTML !== body) bb.innerHTML = body; }
    else {
      // TA 開口：「正在想」的點點直接換成這顆泡泡（同一個位置長出來，不淡出、不位移）
      var tp = mine ? null : feed.querySelector('.wt-typing'), first = !!tp, saw = !mine && !!R.sawFrame;
      if (tp) tp.remove();
      if (saw) R.sawFrame = false;
      R.msgs[m.id] = 1;
      if (!mine && m.kind !== 'image') danmaku(showText(txt));
      feed.insertAdjacentHTML('beforeend', '<div class="wt-m' + (mine ? ' me' : first ? ' from' : '') + '" id="' + id + '">' + (mine ? '' : '<img src="' + esc(av(S.ch)) + '" alt="">') +
        '<div><div class="t"><span>' + (R.live || (!R.everPlayed && R.t < 1) ? '' : mmss(R.t)) + '</span>' + (saw ? svg(IC.eye, 'eye') + '<span class="sr">看了畫面</span>' : '') + (mine ? '' : '<i class="wt-wave" aria-hidden="true"><i></i><i></i><i></i></i>') + '</div><div class="b">' + body + '</div></div></div>');
    }
    keepTyping(feed);
    if (m.kind === 'image') loadShots(document.getElementById(id));
    if (stick) scrollFeed(true); else if (!mine) newPill(true);
    if (!mine) {
      if (!el) overlayLine(showText(txt));
      R.pending = false; R.fails = 0; clearTimeout(R.pendT);
      R.lastAct = Date.now();
      if (meta.typo && !VO.seen[m.id]) {
        // 這句有「打錯字」：等更正來了再唸（最多等兩秒半），不然唸出來的是錯字
        if (R.typoHold && !R.typoHold.said) { clearTimeout(R.typoHold.tm); say(R.typoHold.id, R.typoHold.text); }
        var hold = R.typoHold = { id: m.id, text: txt, said: false, tm: setTimeout(function () { if (S.room === R && !hold.said) { hold.said = true; say(hold.id, hold.text); } }, 2500) };
      } else say(m.id, txt);
    }
  }
  // 只說原文的角色：原文標上語言（字形、斷行用那個語言的），下面一行是中文字幕（跟聊天室一樣；「只看原文」的開關也一樣）
  var NLB = { ko: 'ko', ja: 'ja', en: 'en', yue: 'yue', fr: 'fr', es: 'es' };
  function nlCode() { try { var N = TOP.ywNL, n = N && N.of ? N.of(S.ch) : null; return n ? n.code : ''; } catch (e) { return ''; } }
  function subsHidden() { try { var o = JSON.parse(localStorage.getItem('warmth.subs.hide') || '{}'); return !!(o && S.ch && o[S.ch.id]); } catch (e) { return false; } }
  function nlWrap(body, meta) {
    var c = nlCode(); if (!c) return body;
    var sub = typeof meta.sub === 'string' && meta.sub && !subsHidden() ? '<span class="xs-sub" lang="zh-Hant-TW">' + esc(meta.sub) + '</span>' : '';
    return '<span class="xs-orig" lang="' + NLB[c] + '">' + body + '</span>' + sub;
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
    if (!on && t) { t.classList.add('out'); setTimeout(function () { t.remove(); }, 170); }   // 沒等到話（逾時、失敗）：留在原位淡掉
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
  // 要唸出來的字：標記、括號裡的動作、表情符號、markdown、網址都拿掉；時間碼換成唸得出來的說法（1:13 → 1 分 13 秒）
  function sayText(t) {
    return showText(t).replace(/https?:\/\/\S+/g, '').replace(/[（(][^）)]{0,40}[）)]/g, '')
      .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '')
      .replace(/(^|[^\d:])(?:(\d{1,2}):)?(\d{1,2}):([0-5]\d)(?![\d:])/g, function (all, pre, h, m, sec) { m = +m; sec = +sec; return pre + (h ? +h + ' 小時 ' : '') + (m ? m + ' 分' : '') + (sec || !m ? ' ' + sec + ' 秒' : '') ; })
      .replace(/\s+/g, ' ').trim().slice(0, 260);
  }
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
      var nb = { ko: 'ko-KR', ja: 'ja-JP', en: 'en-US', yue: 'zh-HK', fr: 'fr-FR', es: 'es-ES' }[nlCode()];
      u.lang = nb || v.language || 'zh-TW'; u.rate = +v.rate || 1; u.pitch = +v.pitch || 1;
      var vs = window.speechSynthesis.getVoices() || [], pick = vs.filter(function (x) { return x.name === v.browserVoice; })[0], N = null; if (pick) u.voice = pick;
      try { N = window.top.YWSay || null; } catch (e) { N = null; }
      if (N && N.fit) N.fit(u, { who: S.ch, voices: vs });   // 沒選裝置聲音：挑最自然、同性別的那個；數字、符號整理成念得出來的樣子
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
          if (S.room !== R) return null;
          heard(''); userSpoke('');
          return mark().then(function () { return W.api(convPath('messages'), { body: { text: '（一起看到 ' + mmss(R.t) + ' 的這一幕）', image: url, fast: true } }); });
        }).catch(function (e) { if (S.room !== R) return; R.pending = false; showTyping(false); toast(e && e.message ? e.message : '沒有傳出去'); });
      }, 'image/jpeg', 0.85);
    } catch (e) { toast('這部影片不允許截圖'); }
  }
  // 用說的
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, dictating = null;
  function cloudStt() { try { var Y = TOP.YWSTT; return Y && Y.use && Y.use() ? Y : null; } catch (e) { return null; } }
  function canMic() { return !!SR || !!cloudStt(); }
  // Only the input, room and recording that started recognition own its
  // result. An obsolete onend must never clear a later recording.
  function releaseMic(job,abort) {
    if (!job || job!==dictating) return;
    dictating=null;
    clearTimeout(job.timer);
    job.input.removeEventListener('input',cancelMic);
    job.input.removeEventListener('compositionstart',cancelMic);
    job.input.placeholder=job.placeholder;
    job.button.classList.remove('rec');
    job.button.setAttribute('aria-pressed','false');
    if (S.room===job.room) job.room.typedAt=Date.now()-3000;
    if (!abort) return;
    try {
      if (job.browser) job.browser.abort();
      if (job.cloud) {
        if (job.cloud.abort) job.cloud.abort();
        else job.cloud();
      }
    } catch (e) { /* late callbacks no longer own the input */ }
  }
  function cancelMic() { releaseMic(dictating,true); }
  function mic() {
    var button=document.getElementById('wtmic'), input=document.getElementById('wtin');
    if (!button || !input || !watchVisible || !S.room || S.room.composing) return;
    if (dictating) {
      if (dictating.finishing) return;
      dictating.finishing=true;
      try {
        if (dictating.browser) dictating.browser.stop();
        else dictating.cloud();
      } catch (e) { cancelMic(); }
      return;
    }
    var Y=cloudStt();
    if (!Y && !SR) { toast('這台裝置不能用語音輸入'); return; }
    var job=dictating={button:button,input:input,room:S.room,conv:S.conv,
      draft:input.value,placeholder:input.placeholder};
    function valid() {
      return job===dictating && watchVisible && !document.hidden && job.room===S.room &&
        job.conv===S.conv && W.isCurrentProfile?.()!==false &&
        input===document.getElementById('wtin') && input.value===job.draft;
    }
    function finish(text) {
      var current=valid();
      releaseMic(job,false);
      if (!current || !String(text||'').trim()) return;
      // A nonempty draft belongs to its author. Append as editable text,
      // without sending existing text along with a new transcription.
      input.value=job.draft+(job.draft && !/\s$/.test(job.draft)?' ':'')+text;
      if (!job.draft) sendText();
      else job.room.typedAt=Date.now();
    }
    function end() { releaseMic(job,false); }
    button.classList.add('rec');
    button.setAttribute('aria-pressed','true');
    input.addEventListener('input',cancelMic);
    input.addEventListener('compositionstart',cancelMic);
    job.timer=setTimeout(function () { releaseMic(job,true); },32000);
    try {
      if (Y) {
        job.cloud=Y.listen(finish,function () {},false);
        if (job.cloud?.idle) job.cloud.idle().then(end,end);
        return;
      }
      var rec=job.browser=new SR();
      rec.lang=lsGet('yw_asr_lang','zh-TW');
      rec.interimResults=true;
      rec.onresult=function (e) {
        if (!valid() || !e.results?.length) return;
        var text='';
        for (var i=0;i<e.results.length;i++) text+=e.results[i][0].transcript;
        if (e.results[e.results.length-1].isFinal) finish(text);
        else if (!job.draft) input.placeholder=text||job.placeholder;
      };
      rec.onend=end;
      rec.onerror=function (e) {
        if (!valid()) return;
        end();
        if (e && (e.error==='no-speech' || e.error==='aborted')) return;
        toast(e && (e.error==='not-allowed'||e.error==='service-not-allowed')?'麥克風沒有開放權限':'沒有聽清楚，再試一次');
      };
      rec.start();
    } catch (e) { releaseMic(job,true); toast('這台裝置不能用語音輸入'); }
  }

  // ---------- 看完 ----------
  function recentLines() {
    return Array.prototype.slice.call(document.querySelectorAll('#wtfeed .wt-m')).slice(-6).map(function (el) { return (el.classList.contains('me') ? '你：' : S.ch.name + '：') + el.querySelector('.b').textContent; }).join('／').slice(0, 200);
  }
  // 看完了：跟 TA 說一聲，留在放映廳聽 TA 的感想（會唸出來）；輸入列上方多一條「離開放映廳」
  function finish() {
    var R = S.room; if (!R || R.endSent) return;
    if (R.manual && R.playing) { R.extClock = 0; setPlaying(false, true); }   // 手動計時的：鐘停在這裡
    if (R.manual) R.ended = true;
    R.endSent = true; R.ev = null; R.marked = false;          // 後端收到 watch_end 會把「播到哪」的記號清掉
    paint();
    action('watch_end', ctx({ note: recentLines(), demo: S.mock ? demoLine('end') : undefined }));
    var inp = view.querySelector('.wt-input');
    if (inp && !document.getElementById('wtdone')) inp.insertAdjacentHTML('beforebegin', '<div class="wt-done" id="wtdone"><span>看完了</span><button type="button" data-w="exit">離開放映廳</button></div>');
  }
  // toChat＝回上一個畫面（聊過的話都在聊天室）；不然就留在一起看的準備畫面
  function exitRoom(toChat) {
    var R = S.room; if (!R) return;
    var cid = S.conv && S.conv.id;
    if (R.src.kind === 'bili' && R.noSb && !R.comp && R.confirmed) lsSet('warmth.watch.bilisb', 'off');   // 換了載入方式之後真的看了：這台裝置之後都這樣載
    unmark(R);
    stopRoom();
    if (!toChat) { setup(); return; }
    if (cid) W.conversationIntent.send(cid);
    toast('聊過的話都留在聊天室');
    setTimeout(function () { setup(); W.back(); }, 450);
  }
  function stopRoom() {
    var R = S.room; if (!R) return;
    clearInterval(R.loop); clearInterval(R.ytT); clearTimeout(R.pendT);
    if (R.typoHold) clearTimeout(R.typoHold.tm);
    S.room = null;
    root.classList.remove('tall');
    stopVoice();
    if (R.src.blobUrl) try { URL.revokeObjectURL(R.src.blobUrl); } catch (e) { /* 略過 */ }
    (R.q || []).forEach(function (x) { if (x.blobUrl) try { URL.revokeObjectURL(x.blobUrl); } catch (e) { /* 略過 */ } });
    if (R.vttUrl) try { URL.revokeObjectURL(R.vttUrl); } catch (e) { /* 略過 */ }
    (R.blobs || []).forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* 略過 */ } });
    VO.seen = {};
  }

  // ---------- 底部面板 ----------
  var sheetT = 0, sheetFrom = null;
  function openSheet(html, label) {
    clearTimeout(sheetT); untoast();
    if (sheetWrap.hidden) sheetFrom = document.activeElement;
    sheetWrap.hidden = false; sheetWrap.classList.remove('out');
    sheetWrap.innerHTML = '<div class="wt-dim" data-w="close"></div><div class="wt-sheet" role="dialog" aria-modal="true" aria-label="' + esc(label) + '">' + html + '</div>';
    var f = sheetWrap.querySelector('[data-first]') || sheetWrap.querySelector('button:not(.wt-dim)'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  function closeSheet() {
    if (sheetWrap.hidden || sheetWrap.classList.contains('out')) return;
    sheetWrap.classList.add('out');                            // 退場的 240ms 不擋後面的操作（.out 不吃點擊）
    clearTimeout(sheetT); sheetT = setTimeout(function () { sheetWrap.hidden = true; sheetWrap.classList.remove('out'); sheetWrap.innerHTML = ''; }, 240);
    var back = sheetFrom; sheetFrom = null;
    if (back && root.contains(back) && sheetWrap.contains(document.activeElement)) try { back.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  // Esc 關面板；Tab 圈在面板裡
  root.addEventListener('keydown', function (e) {
    if (sheetWrap.hidden || sheetWrap.classList.contains('out')) return;
    if (e.key === 'Escape') { e.preventDefault(); closeSheet(); return; }
    if (e.key !== 'Tab') return;
    var fs = Array.prototype.filter.call(sheetWrap.querySelectorAll('button:not([data-w="close"]):not([tabindex="-1"]), a[href], input'), function (x) { return !x.disabled && x.offsetParent !== null; });
    if (!fs.length) { e.preventDefault(); return; }
    var first = fs[0], last = fs[fs.length - 1], cur = document.activeElement;
    if (!sheetWrap.contains(cur)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && cur === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && cur === last) { e.preventDefault(); first.focus(); }
  });
  var FQ = { quiet: ['安靜', '幾分鐘才說一句，多半把時間留給片子；快結束和看完的時候會開口。'], normal: ['普通', '大約一兩分鐘說一句。'], chatty: ['話多', '半分鐘左右就想講點什麼，用的 AI 額度也比較多。'] };
  function paintTalk() {
    var w = document.getElementById('wttalk'); if (!w) return;
    w.classList.toggle('off', !S.talk);
    w.querySelector('.tg').setAttribute('aria-pressed', String(S.talk));
    setText(document.getElementById('wtfq'), S.talk ? FQ[S.freq][0] : '不主動');
  }
  function talkSheet() {
    var nm = esc(S.ch.name), R = S.room, canLook = !!R && (R.src.kind === 'file' || R.src.kind === 'video');
    var h = '<div class="wt-shead"><h3>' + nm + ' 多常開口</h3><button type="button" class="wt-sw" role="switch" data-w="talk" aria-checked="' + S.talk + '" aria-label="主動搭話"></button></div>' +
      '<div class="wt-seg' + (S.talk ? '' : ' dis') + '" role="radiogroup" aria-label="搭話頻率" data-wk-capsule="wt-freq" data-v="' + S.freq + '" id="wtseg"><i class="th" aria-hidden="true"></i>' +
      ['quiet', 'normal', 'chatty'].map(function (k) { return '<button type="button" role="radio" data-w="setfreq" data-f="' + k + '" aria-checked="' + (S.freq === k) + '"' + (S.freq === k ? ' data-first' : '') + '>' + FQ[k][0] + '</button>'; }).join('') + '</div>' +
      '<p class="wt-sdesc" id="wtsdesc"></p><p class="wt-sfoot">你在打字或說話的時候 ' + nm + ' 不會插嘴；一直沒回，' + nm + ' 會自己慢下來。</p>' +
      (R && R.infoGot ? '<p class="wt-sfoot">' + nm + ' 讀得到這部片的' + esc(R.infoGot.join('、')) + '（B 站公開的資料；播放器裡的畫面看不到）。</p>' : '') +
      voiceRow(nm) +
      '<button type="button" class="wt-row" role="switch" data-w="dm" aria-checked="' + S.dm + '"><span><b>' + nm + ' 的話飄過畫面</b><small>短句子會像彈幕一樣從畫面上飄過去，長的只留在下面的對話裡。</small></span><i class="wt-sw" aria-hidden="true"></i></button>' +
      (canLook ? '<button type="button" class="wt-row" role="switch" data-w="look" aria-checked="' + S.look + '"><span><b>開口前先看一眼畫面</b><small>' + (S.mock ? '示範模式看不到畫面，設定好 AI 之後才有用。' : S.vision ? '截一張現在的畫面給 ' + nm + ' 看，看完就刪，不會留在聊天室。' : '現在用的 AI 模型不會看圖，開了也看不到。') + '</small></span><i class="wt-sw" aria-hidden="true"></i></button>' : '');
    openSheet(h, '搭話設定');
    paintSheetTalk();
  }
  // TA 的聲音和影片的聲音：能暫停的來源給一個開關；B 站和陪看老實說調不了
  function voiceRow(nm) {
    var R = S.room; if (!R || !S.voice) return '';
    if (canHold()) return '<button type="button" class="wt-row" role="switch" data-w="ptalk" aria-checked="' + S.ptalk + '"><span><b>開口時先暫停影片</b><small>' +
      (R.noDuck || IOS ? '這台裝置的影片音量只能用實體鍵調，沒辦法自動壓小聲。開了這個，' + nm + ' 說完會接著播。' : '平常是 ' + nm + ' 說話時把影片壓小聲；開了就改成先暫停，說完接著播。') + '</small></span><i class="wt-sw" aria-hidden="true"></i></button>';
    return '<p class="wt-sline">' + (R.src.kind === 'bili' ? 'B 站' : R.src.kind === 'dy' ? '抖音' : '外面') + '播放器的音量這邊調不了。聽不清楚 ' + nm + ' 的時候，把影片調小聲一點。</p>';
  }
  function paintSheetTalk() {
    var seg = document.getElementById('wtseg'), d = document.getElementById('wtsdesc'); if (!seg || !d) return;
    seg.setAttribute('data-v', S.freq); seg.classList.toggle('dis', !S.talk);
    Array.prototype.forEach.call(seg.querySelectorAll('button'), function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-f') === S.freq)); b.tabIndex = S.talk ? 0 : -1; });
    var sw = sheetWrap.querySelector('.wt-shead .wt-sw'); if (sw) sw.setAttribute('aria-checked', String(S.talk));
    d.textContent = S.talk ? FQ[S.freq][1] : S.ch.name + ' 不會自己開口；你說話，' + S.ch.name + ' 還是會回。';
  }
  function unshush(R) { var now = Date.now(); if (R.shush > now) { R.shush = 0; R.holdUntil = Math.min(R.holdUntil, now + 3000); } }   // 自己動了搭話設定＝可以說話了
  function setTalk(on) {
    S.talk = !!on; lsSet('warmth.watch.talk', S.talk ? 'on' : 'off');
    var R = S.room;
    if (R) { R.ev = null; if (S.talk) { R.unanswered = 0; R.holdFail = false; R.fails = 0; unshush(R); R.lastAct = Math.max(R.lastAct, Date.now() - R.gapMs + 12000); } }
    paintTalk(); paintSheetTalk();
  }
  function setFreq(f) {
    if (!FQ[f]) return;
    S.freq = f; lsSet('warmth.watch.freq', f);
    if (!S.talk) setTalk(true);
    var R = S.room; if (R) { R.unanswered = 0; unshush(R); if (R.everPlayed) R.gapMs = gap(!R.firstDone); }
    paintTalk(); paintSheetTalk();
  }
  function syncSheet() {
    var R = S.room; if (!R || !R.manual) return;
    var bili = R.src.kind === 'bili' || R.src.kind === 'dy';
    var h = '<div class="wt-shead"><h3>對時</h3></div><p class="wt-sdesc">' + (R.src.kind === 'dy' ? '抖音的播放器' : bili ? 'B 站的播放器' : '外面的播放器') + '不會告訴我們播到哪裡。差太多的時候在這裡調，' + esc(S.ch.name) + ' 才跟得上。</p>' +
      '<div class="wt-sync"><button type="button" data-w="nudge" data-d="-60">−1 分</button><button type="button" data-w="nudge" data-d="-10">−10 秒</button><b id="wtsynct">' + mmss(R.t) + '</b><button type="button" data-w="nudge" data-d="10" data-first>+10 秒</button><button type="button" data-w="nudge" data-d="60">+1 分</button></div>' +
      '<div class="wt-srow"><button type="button" class="wt-link" data-w="nudge" data-d="0">從頭算起</button>' + (!R.comp && bili ? '<button type="button" class="wt-link" data-w="comp">播不出來？改成陪看</button>' : '') + '</div>';
    openSheet(h, '對時');
  }
  function leaveSheet() {
    var nm = esc(S.ch.name);
    openSheet('<div class="wt-shead"><h3>要走了嗎？</h3></div><p class="wt-sdesc">看完了就跟 ' + nm + ' 說一聲，聽聽 ' + nm + ' 的感想。聊過的話都留在聊天室。</p>' +
      '<div class="wt-sbtns"><button type="button" class="wt-btn" data-w="leave">先離開</button><button type="button" class="wt-btn p" data-w="finish" data-first>看完了</button></div>', '離開放映廳');
  }
  function pickChar() {
    if (S.room) { toast('看完再換人'); return; }
    openSheet('<div class="wt-shead"><h3>和誰一起看？</h3></div>' + S.chars.map(function (c) { return '<button type="button" class="wt-pick' + (S.ch && c.id === S.ch.id ? ' on' : '') + '" data-w="pick" data-id="' + esc(c.id) + '"><img src="' + esc(av(c)) + '" alt=""><b>' + esc(c.name) + '</b></button>'; }).join(''), '和誰一起看');
  }

  // ---------- 動作 ----------
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-w]'); if (!b || !root.contains(b)) return;
    var a = b.getAttribute('data-w'), R = S.room;
    if (a === 'back') { if (!sheetWrap.hidden) closeSheet(); else if (root.classList.contains('busy')) setup(); else if (R && R.endSent) exitRoom(true); else if (R) leaveSheet(); else W.back(); }
    else if (a === 'leave') { closeSheet(); exitRoom(false); }
    else if (a === 'finish') { closeSheet(); finish(); }
    else if (a === 'exit') exitRoom(true);
    else if (a === 'what') { var fo = document.getElementById('wtwhat'), op = !fo.classList.contains('on'); fo.classList.toggle('on', op); b.setAttribute('aria-expanded', String(op)); }
    else if (a === 'reload') reloadPlayer();
    else if (a === 'ai') { try { W.go('AI.html'); } catch (er) { toast('到「我的 → 連線與服務 → AI 設定」檢查'); } }
    else if (a === 'ptalk' || a === 'ptalk-on') {
      S.ptalk = a === 'ptalk-on' ? true : !S.ptalk; lsSet('warmth.watch.ptalk', S.ptalk ? 'on' : 'off');
      if (a === 'ptalk') b.setAttribute('aria-checked', String(S.ptalk)); else { var row = b.closest('.wt-sys'); if (row) row.textContent = S.ch.name + ' 開口時會先暫停影片，說完接著播'; }
      if (R && R.ducked) {                                     // 正在說話時切換：先把影片恢復原狀，下一句開始才用新的做法
        var pv = document.getElementById('wtvid');
        if (!S.ptalk) { S.ptalk = true; duck(false); S.ptalk = false; }
        else { if (pv && typeof R.vidVol === 'number') try { pv.volume = R.vidVol; } catch (er2) { /* 略過 */ } ytCmd('setVolume', [R.ytVol || 100]); R.ducked = false; }
      }
    }
    else if (a === 'mode') {
      var m = b.getAttribute('data-m') === 'tall' ? 'tall' : 'wide';
      if (m === S.mode) return;
      S.mode = m; lsSet('warmth.watch.mode', m);
      setup();
    }
    else if (a === 'file') document.getElementById('wtfile').click();
    else if (a === 'sub') { var sf = document.getElementById('wtsubf'); sf.value = ''; sf.click(); }
    else if (a === 'paste') {
      var ui = document.getElementById('wturl');
      var no = function () { ui.focus(); toast('長按輸入框就能貼上'); };
      try { navigator.clipboard.readText().then(function (t) { if (t && t.trim()) { ui.value = t.trim(); recog(); } else no(); }, no); } catch (er) { no(); }
    }
    else if (a === 'start') {
      if (root.classList.contains('busy')) return;
      var url = document.getElementById('wturl').value, title = document.getElementById('wttitle').value.trim(), note = document.getElementById('wtnote').value.trim();
      var src = null, queue = null, tall = S.mode === 'tall';
      if (pickedList.length) {
        // 選了幾支：做成一條佇列（直式房才一支接一支；橫式房只播第一支）
        queue = pickedList.map(function (f) { var u = URL.createObjectURL(f); return { kind: 'file', src: u, blobUrl: u, url: '', name: f.name.replace(/\.[^.]+$/, '') }; });
        src = queue[0];
      } else src = parse(url);
      if (!src) { toast(url.trim() ? '這看起來不是影片連結，再貼一次看看' : '貼上一個影片連結，或選一部手機裡的影片'); return; }
      if (!S.conv) { toast('還找不到和 ' + (S.ch ? S.ch.name : 'TA') + ' 的聊天室'); return; }
      var subs = pickedSubs ? pickedSubs.cues : null, seq = ++startSeq, short = (src.kind === 'bili' || src.kind === 'dy') && src.sub === 'short', shortWhy = '', wait = (src.kind === 'yt' && !title) || short || biliVid(src);
      if (wait) {                                              // 等 YouTube 回片名（最多 4 秒）或短網址解析：整個準備畫面先鎖住，按鈕說「準備中」
        root.classList.add('busy'); b.disabled = true;
        var lb = b.querySelector('span'); if (lb) lb.textContent = '準備中…';
      }
      (!wait ? Promise.resolve({}) : short ? resolveShort(src) : src.kind === 'yt' ? ytMeta(src.id) : Promise.resolve({})).then(function (d) {
        if (seq !== startSeq) return;                          // 這次「開始」已經作廢（離開了、或開了別場）
        if (short) { if (d && d.src) src = d.src; else shortWhy = (d && d.why) || ''; d = {}; }
        // B 站影片：等一下簡介與片名（最多 4 秒），開場那句才說得到內容；晚到的開場後再補
        return (biliVid(src) ? Promise.race([fetchBili(src), new Promise(function (ok) { setTimeout(function () { ok(null); }, 4000); })]) : Promise.resolve(null)).then(function (info) { return { d: d, info: info }; });
      }).then(function (x) {
        if (!x || seq !== startSeq) return;
        var d = x.d;
        pickedFile = null; pickedList = [];
        var t = title || (d && d.title) || (src.kind === 'yt' ? '' : src.title) || '';
        // 直式房：能真的在這裡播的（手機裡的檔、直接的影片網址）才排成佇列；放不進來播的照舊單支＋陪看
        var canQ = src.kind === 'file' || src.kind === 'video';
        var q = tall && canQ ? (queue || [{ kind: src.kind, src: src.src, blobUrl: src.blobUrl, url: src.url, name: t || '' }]) : null;
        if (q) { src = q[0]; if (!t && q[0].name) t = q[0].name; }
        startRoom(src, t || (src.kind === 'yt' ? 'YouTube 影片' : src.kind === 'bili' ? (src.sub === 'live' ? 'bilibili 直播' : 'bilibili 影片') : src.kind === 'dy' ? '抖音影片' : tall ? '一支短影片' : '一部影片'), note,
          { autoTitle: !t, by: (d && d.author_name) || src.by || '', subs: subs, info: x.info, vert: !!q, q: q });
        if (tall && !canQ) toast(describe(src) && !describe(src).ok ? '這個來源放不進來播，改成陪你聊' : '');
        if (shortWhy && S.room && S.room.src === src) { S.room.compWhy = shortWhy; renderScreen(); }
      });
    }
    else if (a === 'again') { if (root.classList.contains('busy')) return; var x = hist()[+b.getAttribute('data-i')]; if (!x) return; var s2 = parse(x.url); if (!s2) { toast('手機裡的影片要重新選一次'); return; } if (!S.conv) return; if ((s2.kind === 'bili' || s2.kind === 'dy') && s2.sub === 'short') { var sq = ++startSeq; resolveShort(s2).then(function (r2) { if (sq === startSeq) startRoom(r2.src || s2, x.title, '', { autoTitle: !!x.auto }); }); return; } startRoom(s2, x.title, '', { autoTitle: !!x.auto }); }
    else if (a === 'tap') {
      var tv = document.getElementById('wtvid');
      if (tv) { if (tv.paused) tv.play().then(null, function () { /* 瀏覽器不給播 */ }); else tv.pause(); }
    }
    else if (a === 'clip') { if (R) clipTo(R.qi + (+b.getAttribute('data-d') || 0), 'btn'); }
    else if (a === 'manual') { if (R) manualSet(!R.playing, 'btn'); }
    else if (a === 'sync') syncSheet();
    else if (a === 'nudge') nudge(+b.getAttribute('data-d'));
    else if (a === 'comp') { closeSheet(); setComp(true, '改成陪看了'); }
    else if (a === 'embed') setComp(false);
    else if (a === 'open') { if (R && R.manual && !R.everPlayed) manualSet(true, 'open'); }   // 連結自己會開；都去那邊看了，這邊就開始算
    else if (a === 'talk') setTalk(!S.talk);                  // 按鈕自己的圖示和「不主動」三個字就是回饋，不另外跳提示
    else if (a === 'freq') talkSheet();
    else if (a === 'setfreq') setFreq(b.getAttribute('data-f'));
    else if (a === 'dm') { S.dm = !S.dm; lsSet('warmth.watch.dm', S.dm ? 'on' : 'off'); b.setAttribute('aria-checked', String(S.dm)); if (!S.dm) { var db = document.getElementById('wtdm'); if (db) db.innerHTML = ''; dmFree = []; } }
    else if (a === 'look') { S.look = !S.look; lsSet('warmth.watch.look', S.look ? 'on' : 'off'); b.setAttribute('aria-checked', String(S.look)); }
    else if (a === 'voice') {
      S.voice = !S.voice; lsSet('warmth.watch.voice', S.voice ? 'on' : 'off');
      b.classList.toggle('on', S.voice); b.setAttribute('aria-pressed', String(S.voice));
      if (!S.voice) voStop();
    }
    else if (a === 'send') sendText();
    else if (a === 'shot') shot();
    else if (a === 'shortcuts') { try { W.go('Shortcuts.html'); } catch (e) { /* 略過 */ } }
    else if (a === 'nwatch') nativeWatch();
    else if (a === 'mic') mic();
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
    S.mood = moodOf(c);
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

  // ---------- 從別的地方來的東西：分享進來、捷徑收件匣、手機 App 的一起看（每個平台同一個入口） ----------
  // 頁面只認 YWDevice 的事件，不管是哪個平台送的：
  //   share（Android 分享選單、iPhone 分享擴充、網頁的分享目標）、inbox（捷徑收件匣，YWInbox.claim 先交給這裡）、watch（App 版正在分享畫面）。
  // 連結 → 填進連結欄（還沒開始時）；圖 → 開始一起看了就當作「這一幕」給 TA 看；其他的交回去用聊天交給 TA。
  var DEV = null, IBX = null, extUn = [], extQ = [], extTimer = 0;
  try { DEV = TOP.YWDevice || null; IBX = TOP.YWInbox || null; } catch (e) { DEV = null; IBX = null; }
  function extFresh(R) { return !!(R && R.ext && !R.ext.used && Date.now() - R.ext.at < 90000); }
  function dataBlob(d) {
    var m = /^data:([\w/+.-]+);base64,(.*)$/.exec(String(d || '')); if (!m) return null;
    try { var bin = atob(m[2]), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); var B = Blob; try { if (TOP.Blob) B = TOP.Blob; } catch (e) { B = Blob; } return new B([a], { type: m[1] }); } catch (e) { return null; }
  }
  var seenExt = {};
  function extKey(it) { return it.id ? 'i' + it.id : (it.kind || '') + '|' + (it.url || '') + '|' + String(it.text || '').slice(0, 40) + '|' + (it.at || ''); }
  // 一張圖：開始一起看了 → 跟「截一張給 TA 看」一樣（先記播到哪，再傳圖）
  function extShot(data, cap) {
    var R = S.room, b = dataBlob(data); if (!R || !b || !S.conv) return Promise.resolve(false);
    return upload(b).then(function (url) {
      if (S.room !== R) return false;
      heard(''); userSpoke('');
      return mark().then(function () { return W.api(convPath('messages'), { body: { text: cap || '（我現在畫面上的樣子）', image: url, fast: true } }); }).then(function () { return true; });
    }).catch(function (e) { if (S.room === R) { R.pending = false; showTyping(false); toast(e && e.message ? e.message : '沒有傳出去'); } return false; });
  }
  // 一個連結：還沒開始 → 填進連結欄並認出來
  function extLink(it) {
    if (S.room) return false;
    // 分享文案裡已經有那個網址了就不要再接一次（不然連結欄會整段重複）
    var raw = (it.url && it.text && it.text.indexOf(it.url) >= 0 ? it.text : [it.text, it.url].filter(Boolean).join(' ')).trim(); if (!raw || !parse(raw)) return false;
    var ui = document.getElementById('wturl'); if (!ui) { extQ.push(it); return true; }   // 準備畫面還沒畫好：畫好再填
    ui.value = raw; recog();
    var src = parse(raw);
    toast('收到' + (src && (src.site || src.kind === 'dy') ? siteOf(src) : '') + '的分享' + (src && src.title ? '：' + src.title.slice(0, 18) : ''));
    return true;
  }
  /** 給 YWInbox.claim / share 用：回傳處理掉的 */
  function extTake(items) {
    var done = [], wait = [];
    (items || []).forEach(function (it) {
      if (!it) return;
      var k = extKey(it); if (seenExt[k]) { if (it.id) done.push(it.id); return; }
      if (it.kind === 'image' && it.image && S.room) { seenExt[k] = 1; wait.push(extShot(it.image, it.source === 'broadcast' ? '（一起看的時候截到的畫面）' : it.source === 'backtap' || it.source === 'overlay' ? '（我現在畫面上的樣子）' : '（給你看這張）').then(function (ok) { if (ok && it.id) done.push(it.id); })); }
      else if ((it.kind === 'url' || it.kind === 'text') && extLink(it)) { seenExt[k] = 1; if (it.id) done.push(it.id); }
    });
    return Promise.all(wait).then(function () { return done; });
  }
  // 分享進來的（share 事件）由外殼統一收（yw-device-iphone.js 的 YWShareIn）：這一頁開著時經 YWInbox.claim 交給 extTake，其他用聊天交給 TA
  function onWatch(d) {
    var R = S.room; if (!d) return;
    if (d.type === 'frame' && d.image) { if (R) R.ext = { data: d.image, at: d.at || Date.now(), used: false }; return; }
    if (d.type === 'frames') return;   // iPhone 廣播的畫面也由外殼收（開著一起看就經 claim 回到這裡）
    if (d.type === 'line' && d.text && R) { sysLine((S.ch ? S.ch.name : 'TA') + '：' + String(d.text).slice(0, 200)); return; }
    if (d.type === 'state' && R && R.extLive !== !!d.running) { R.extLive = !!d.running; sysLine(d.running ? '手機開始分享畫面了，' + S.ch.name + ' 開口前會看一眼' : '手機停止分享畫面了'); if (R.comp) renderScreen(); }
  }
  // App 版正在分享畫面時（或這一頁在背景），TA 的話用小泡泡浮在別的 App 上（Android；開關在「這台手機」）
  function overlayLine(t) {
    var R = S.room; if (!DEV || !R || !t) return;
    if (DEV.platform !== 'android-native' || !(R.extLive || document.visibilityState === 'hidden')) return;
    try { DEV.overlay.show({ text: String(t).slice(0, 140), name: S.ch.name, avatar: av(S.ch), ttlSec: 12 }); } catch (e) { /* 略過 */ }
  }
  function syncInbox() {
    var next=watchVisible && !extOffDone;
    if (!IBX || next===watchInbox) return;
    watchInbox=next;
    // The shell owns consent, network recovery and the single shared
    // polling deadline. Older cached shells only have pull().
    if (IBX.watching) IBX.watching(next);
    else {
      clearInterval(extTimer);
      if (next) {
        IBX.pull();
        extTimer=setInterval(function () { if (watchVisible) IBX.pull(); },15000);
      }
    }
  }
  function extOn() {
    if (!extOffDone) return;
    extOffDone=false;
    nwCheck();
    if (DEV && DEV.on) extUn.push(DEV.on('watch',onWatch));
    // A link explicitly shared to this room should still go to the same
    // room. Pausing scheduled reads must not redirect it to a recent chat.
    if (IBX) extUn.push(IBX.claim(extTake));
    syncInbox();
  }
  // App 版（Android 螢幕錄製、iPhone 螢幕廣播）：陪看時讓 TA 隔一陣子看一眼畫面。網頁版沒有這個按鈕（做不到）
  function nwCheck() {
    S.nw = false;
    if (!DEV || !/-native$/.test(DEV.platform || '')) return;
    DEV.capability('screen.watch').then(function (c) { S.nw = !!(c && (c.level === 'yes' || c.level === 'setup')); if (S.room && S.room.comp) renderScreen(); }).catch(function () { /* 略過 */ });
  }
  function nativeWatch() {
    var R = S.room; if (!R || !DEV) return;
    if (R.extLive) { DEV.screen.watch.stop().then(function () { if (S.room === R) { R.extLive = false; renderScreen(); } }); return; }
    DEV.screen.watch.start({ intervalSec: 20, characterId: S.ch.id, name: S.ch.name }).then(function (r) {
      if (r && r.ok) { if (r.running && !R.extLive) onWatch({ type: 'state', running: true }); return; }
      if (r && r.code === 'cancel') return;
      toast((r && r.text) || '沒有開始');
      if (r && r.code === 'off') setTimeout(function () { try { W.go('Device.html'); } catch (e) { /* 略過 */ } }, 1600);
    });
  }
  var extOffDone = true;
  function extOff() { if (extOffDone) return; extOffDone = true; clearInterval(extTimer); extUn.forEach(function (f) { try { f(); } catch (e) { /* 略過 */ } }); extUn = []; }

  // ---------- 啟動 ----------
  if (!W || !W.live) { view.innerHTML = '<div class="wt-setup"><p class="wt-note">一起看要在 WARMTH OS 裡打開。</p></div>'; return; }
  Promise.all([W.api('/api/characters'), W.api('/api/providers').catch(function () { return null; })]).then(function (r) {
    S.chars = ((r[0] && (r[0].characters || r[0])) || []).filter(function (c) { return c && c.id && c.kind !== 'npc'; });
    S.prov = r[1] || null;
    S.mock = !!(r[1] && r[1].active && r[1].active.provider === 'mock');
    var want = null; try { want = sessionStorage.getItem('warmth.watch.char'); } catch (e) { /* 略過 */ }
    var c = S.chars.filter(function (x) { return x.id === want; })[0] || S.chars[0];
    if (!c) { view.innerHTML = '<div class="wt-setup"><p class="wt-note">還沒有角色。先到「角色搜尋」認識一位吧。</p></div>'; return; }
    setChar(c);
  });
  function stopVoice() {
    voStop();
    cancelMic();
  }
  function fallbackVisibility() { foreground(!document.hidden && onTop()); }
  if (W.onVisibility) W.onVisibility(foreground);
  else {
    document.addEventListener('visibilitychange',fallbackVisibility);
    fallbackVisibility();
  }
  function leaveWatch(event) {
    foreground(false);
    if (S.room && S.room.extLive && DEV) {
      try { DEV.screen.watch.stop(); } catch (e) { /* 略過 */ }
      S.room.extLive=false;
    }
    unmark(S.room);
    extOff();
    if (event.persisted) {
      // Keep the room and draft. Capture is never restarted on return.
      stopVoice();
      var player=document.getElementById('wtvid');
      if (player && !player.paused) player.pause();
    } else stopRoom();
  }
  window.addEventListener('pagehide',leaveWatch);
  window.addEventListener('wos:discard',leaveWatch);
  if (W.onOwnerChange) W.onOwnerChange(function () { leaveWatch({}); });
  window.addEventListener('pageshow',function (event) {
    if (!event.persisted || W.isCurrentProfile?.()===false) return;
    if (!W.onVisibility) fallbackVisibility();
    extOn();
  });
  extOn();
  // 一起看的時候，TA 的回覆就在畫面上，不用再跳通知
  window.__wosViewingConv = function () { return S.room && S.conv ? S.conv.id : null; };
  // 給測試用：看得到狀態、可以把下一次開口提前（不影響平常使用）
  window.__wt = { clipTo: clipTo, danmaku: danmaku, moodOf: moodOf, shareMeta: shareMeta, extTake: extTake, onWatch: onWatch, resolveShort: resolveShort, fetchBili: fetchBili, dmNear: dmNear, addMsg: addMsg, S: S, parse: parse, describe: describe, parseSubs: parseSubs, decodeSub: decodeSub, biliEmbed: biliEmbed, sayText: sayText, showText: showText, unTypo: unTypo, gap: gap, demoLine: demoLine, soon: function (ms) { var R = S.room; if (R) { R.lastAct = Date.now() - R.gapMs + (ms || 0); R.holdUntil = 0; } }, VO: VO };
})();
