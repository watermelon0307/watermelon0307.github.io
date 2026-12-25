/* 「這台手機」頁（我的 › 帳號與安全 › 這台手機）
   資料都來自外殼：top.YWDevice（能力表、隱私開關、TA 讀過什麼）、top.YWPushSched（關著也收得到的排程、預覽、測試）、top.YWInbox（交給 TA）。
   這一頁照實寫：這台做得到什麼、要妳先開什麼、哪些做不到與替代做法；網頁控制不了手機本身。
   一張表：每一項能力自己帶開關（要先給系統權限的，開關換成「去打開」）；「全部暫停」單獨放在表的上面。
   Android App 版：看通知、回覆、今天用了多久、提醒放下手機、截圖，各有一個小面板（由下往上滑出來）。 */
(function () {
  'use strict';
  var W = window.WOS;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var top_ = function () { try { return window.top; } catch (e) { return null; } };
  var D = function () { var t = top_(); return (t && t.YWDevice) || null; };
  var S = function () { var t = top_(); return (t && t.YWPushSched) || null; };
  var IB = function () { var t = top_(); return (t && t.YWInbox) || null; };
  var GUIDE_ANDROID = '../android/', GUIDE_IOS = '../ios/';

  var GROUP = { yes: 'yes', setup: 'setup', partial: 'partial', planned: 'later', unknown: 'unk', no: 'no' };
  var GNAME = { yes: '現在就能用', setup: '要先設定', partial: '只做得到一部分', later: '這一版還沒做', unk: '還不確定，打開了才知道' };
  var KEY = { yes: '現在就能用', setup: '要先設定', partial: '只做得到一部分', later: '這一版還沒做', unk: '還不確定', no: '這台做不到' };
  var NEED = { notifications: '通知權限', install: '加入主畫面', login: '登入餘溫帳號', inbox: '捷徑通行碼', shortcuts: '「捷徑」App', notificationAccess: '通知存取權', restrictedSettings: '允許受限制的設定', usageAccess: '使用情況存取權', overlay: '顯示在其他應用程式上層', screenCapture: '螢幕錄製', batteryOptimization: '不限制耗電', broadcast: '螢幕廣播' };
  // 開關打開時 TA 能做到哪裡（同一列的第二行，名字就用能力本身的名字）
  var PROMISE = {
    'apps.open': 'TA 只能提議，每次都要妳按「打開」',
    'notifications.read': '只有妳勾的 App；只放在這支手機的記憶體',
    'notifications.reply': '送出前一定先給妳看過，妳按「送出」才送',
    'screen.capture': '只在妳叫 TA 看的那一次',
    'screen.watch': '妳開始才開始，隨時可以停',
    nudge: '用過頭時 TA 傳一則提醒',
    usage: '只送「哪個 App、幾分鐘」',
    overlay: '可以拖、可以關',
    inbox: '收件匣只存 72 小時，收下就刪',
  };
  // 螢幕感知那兩列沒有開關：說清楚由誰控制
  var SCR_PROMISE = {
    'screen.capture': '每次都由妳開始：先給妳看預覽、塗黑卡號和驗證碼，妳按傳送才傳',
    'screen.watch': '妳按開始才看，畫面上一直有「TA 正在看」和停止；全部暫停時也會停',
  };
  var PANEL = { 'notifications.read': ['notif', '選 App、看通知'], usage: ['usage', '看今天'], nudge: ['nudge', '設定提醒'] };
  var BR = { safari: 'Safari', chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox', samsung: '三星網際網路', huawei: '華為瀏覽器', xiaomi: '小米瀏覽器', other: '瀏覽器' };
  var BRAND = { huawei: '華為', xiaomi: '小米', oppo: 'OPPO', vivo: 'vivo', samsung: '三星', google: 'Pixel' };
  var ICON = {
    share: '<svg viewBox="0 0 24 24"><path d="M12 15V3.5M8 7.5l4-4 4 4M6.5 11H5.5v9.5h13V11h-1"/></svg>',
    add: '<svg viewBox="0 0 24 24"><path d="M4.5 4.5h15v15h-15zM12 8.5v7M8.5 12h7"/></svg>',
    dots: '<svg viewBox="0 0 24 24"><path d="M12 5.5h.01M12 12h.01M12 18.5h.01"/></svg>',
    menu: '<svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h14"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM8.3 12.2l2.5 2.5 4.9-5"/></svg>',
    android: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 9.5h11v8a1.5 1.5 0 0 1-1.5 1.5H8a1.5 1.5 0 0 1-1.5-1.5zM6.5 9a5.5 5.5 0 0 1 11 0M8 4.5l1.3 2M16 4.5l-1.3 2M10 7.2h.01M14 7.2h.01"/></svg>',
    apple: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.2 3.5h7.6a2.2 2.2 0 0 1 2.2 2.2v12.6a2.2 2.2 0 0 1-2.2 2.2H8.2A2.2 2.2 0 0 1 6 18.3V5.7a2.2 2.2 0 0 1 2.2-2.2zM10.5 6h3M11 18h2"/></svg>',
    globe: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM3.5 12h17M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5s-1.2 6.2-3.6 8.5M12 3.5C9.6 5.8 8.4 8.7 8.4 12s1.2 6.2 3.6 8.5"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6.5v11M15 6.5v11"/></svg>',
  };

  var toastT = 0, first = true, shortcutsOK = null, busy = false, nativeInfo = null, sampleName = '';
  function toast(t) { var el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('on'); }, 2800); }
  function sec(t, id) { return '<h3 class="sec"' + (id ? ' id="' + id + '"' : '') + '>' + esc(t) + '</h3>'; }
  function when(ts) { var d = new Date(ts), p = function (n) { return ('0' + n).slice(-2); }; return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
  function clock(ts) {
    var d = new Date(ts), now = new Date(), p = function (n) { return ('0' + n).slice(-2); };
    var day = d.toDateString() === now.toDateString() ? '今天' : new Date(now.getTime() + 864e5).toDateString() === d.toDateString() ? '明天' : (d.getMonth() + 1) + '/' + d.getDate();
    return day + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function groupOf(c) { return GROUP[c.level] || 'unk'; }
  /** 中英文之間空一格，中文跟中文之間不空：「iPhone 的 Safari」「電腦的 Chrome」「鴻蒙的華為瀏覽器」 */
  function joinOf(a, b) { return a + (/[A-Za-z0-9]$/.test(a) ? ' ' : '') + '的' + (/^[A-Za-z0-9]/.test(b) ? ' ' : '') + b; }
  function reduced() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }

  /* ---------- 這台叫什麼 ---------- */
  function inAppName(ua) {
    var M = [[/MicroMessenger/, '微信'], [/\bLine\//, 'LINE'], [/Instagram/, 'Instagram'], [/FBAN|FBAV/, 'Facebook'], [/aweme|BytedanceWebview/, '抖音'], [/XiaoHongShu|xhsdiscover/, '小紅書'], [/Weibo/, '微博'], [/\bQQ\//, 'QQ']];
    for (var i = 0; i < M.length; i++) if (M[i][0].test(String(ua || ''))) return M[i][1];
    return '';
  }
  function names(info) {
    var tab = info.device === 'tablet';
    var who = info.os === 'ios' ? (tab ? 'iPad' : 'iPhone') : info.os === 'android' ? (tab ? 'Android 平板' : 'Android') : info.os === 'harmony' ? '鴻蒙' : '電腦';
    var title;
    if (info.native) title = joinOf(who, 'App 版');
    else if (info.inApp) { var an = inAppName(info.ua) || 'App'; title = an + (/[A-Za-z]$/.test(an) ? ' ' : '') + '裡的網頁'; }
    else if (info.standalone) title = joinOf(who, info.os === 'harmony' ? '桌面版' : '主畫面版');
    else title = joinOf(who, BR[info.browser] || '瀏覽器');
    var ey = [];
    if (info.os === 'ios') ey.push((tab ? 'iPadOS ' : 'iOS ') + (info.osVersion ? String(info.osVersion) : ''));
    else if (info.os === 'android') ey.push('Android ' + (info.osVersion ? String(Math.floor(info.osVersion)) : ''));
    else if (info.os === 'harmony') ey.push('HarmonyOS NEXT');
    else ey.push('桌機');
    if (BRAND[info.brand] && info.os === 'android') ey.push(BRAND[info.brand]);
    if (info.inApp) ey.push(who);
    else if (!info.native && !info.standalone && info.os !== 'desktop') ey.push(BR[info.browser] || '瀏覽器');
    if (info.standalone && !info.native) ey.push('主畫面');
    return { title: title, eyebrow: ey.join(' · ').replace(/\s+·/g, ' ·') };
  }

  /* ---------- 主角：這台裝置（螢幕裡 14 個小燈） ---------- */
  function light(g, x, y, i) {
    var a = ' style="--i:' + i + '"';
    if (g === 'yes') return '<circle class="dv-l halo" cx="' + x + '" cy="' + y + '" r="6"' + a + '/><circle class="dv-l yes" cx="' + x + '" cy="' + y + '" r="3.6"' + a + '/>';
    if (g === 'setup') return '<circle class="dv-l setup" cx="' + x + '" cy="' + y + '" r="3.5"' + a + '/>';
    if (g === 'partial') return '<circle class="dv-l partial" cx="' + x + '" cy="' + y + '" r="3.5"' + a + '/><path class="dv-l half" d="M' + x + ' ' + (y - 2.4) + 'a2.4 2.4 0 0 0 0 4.8z"' + a + '/>';
    if (g === 'later') return '<circle class="dv-l later" cx="' + x + '" cy="' + y + '" r="3.3"' + a + '/>';
    if (g === 'unk') return '<circle class="dv-l unk" cx="' + x + '" cy="' + y + '" r="3.3"' + a + '/>';
    return '<circle class="dv-l no" cx="' + x + '" cy="' + y + '" r="1.5"' + a + '/>';
  }
  function glyph(g) { return '<svg viewBox="0 0 12 12" aria-hidden="true">' + light(g, 6, 6, 0) + '</svg>'; }
  function deviceSVG(info, list) {
    var tab = info.device === 'tablet', desk = info.os === 'desktop' && !info.native;
    var w = 112, h = 196, bx, by, bw, bh, r, cam;
    if (desk) { bx = 4; by = 46; bw = 104; bh = 72; r = 8; }
    else if (tab) { bx = 6; by = 26; bw = 100; bh = 140; r = 12; }
    else { bx = 13; by = 6; bw = 86; bh = 182; r = 19; }
    var inset = desk ? 5 : tab ? 6 : 5;
    var sx = bx + inset, sy = by + inset, sw = bw - inset * 2, sh = bh - inset * 2;
    if (desk) cam = '<path class="dv-edge" d="M' + (w / 2 - 14) + ' ' + (by + bh + 14) + 'h28M' + (w / 2) + ' ' + (by + bh) + 'v14"/>';
    else if (tab) cam = '<circle class="dv-cam" cx="' + (w / 2) + '" cy="' + (by + 3.2) + '" r="1.4"/>';
    else if (info.os === 'ios') cam = '<rect class="dv-cam" x="' + (w / 2 - 12) + '" y="' + (sy + 5) + '" width="24" height="7" rx="3.5"/>';
    else cam = '<circle class="dv-cam" cx="' + (w / 2) + '" cy="' + (sy + 8) + '" r="2.4"/>';
    var cols = desk ? 5 : 3, rows = Math.ceil(list.length / cols);
    var gx = desk ? 17 : tab ? 22 : 21, gy = desk ? 15 : tab ? 22 : 26;
    var x0 = w / 2 - gx * (cols - 1) / 2, y0 = sy + sh / 2 - gy * (rows - 1) / 2 + (desk ? 0 : 6);
    var lights = list.map(function (c, i) { return light(groupOf(c), +(x0 + (i % cols) * gx).toFixed(1), +(y0 + Math.floor(i / cols) * gy).toFixed(1), i); }).join('');
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(summaryText(list)) + '">' +
      '<defs><linearGradient id="dvGlass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="rgba(255,255,255,.16)"/><stop offset=".45" stop-color="rgba(255,255,255,.04)"/><stop offset="1" stop-color="rgba(150,175,245,.10)"/></linearGradient></defs>' +
      '<rect class="dv-body" x="' + bx + '" y="' + by + '" width="' + bw + '" height="' + bh + '" rx="' + r + '"/>' +
      '<rect class="dv-screen" x="' + sx + '" y="' + sy + '" width="' + sw + '" height="' + sh + '" rx="' + Math.max(3, r - inset) + '"/>' +
      '<path class="dv-edge" d="M' + (bx + 2.5) + ' ' + (by + r + 6) + 'V' + (by + bh * 0.42) + '"/>' + cam + '<g aria-hidden="true">' + lights + '</g></svg>';
  }
  function counts(list) { var n = { yes: 0, setup: 0, partial: 0, later: 0, unk: 0, no: 0 }; list.forEach(function (c) { n[groupOf(c)]++; }); return n; }
  function summaryText(list) { var n = counts(list); return '這台：能用 ' + n.yes + ' 項、要先設定 ' + n.setup + ' 項、部分 ' + n.partial + ' 項、這一版還沒做 ' + n.later + ' 項、還不確定 ' + n.unk + ' 項、做不到 ' + n.no + ' 項'; }
  function keyHTML(n) {
    return '<ul class="dv-key">' + ['yes', 'setup', 'partial', 'later', 'unk', 'no'].filter(function (g) { return n[g] || g === 'yes' || g === 'setup' || g === 'no'; })
      .map(function (g) { return '<li>' + glyph(g) + KEY[g] + '<b>' + n[g] + '</b></li>'; }).join('') + '</ul>';
  }

  /* ---------- 關著也收得到 ---------- */
  function iosSteps(info) {
    var where = info.device === 'tablet' ? '右上角' : '下方';
    return '<ol class="dv-steps">' +
      '<li>用 Safari 打開餘溫，按' + where + '的「分享」<i>' + ICON.share + '</i></li>' +
      '<li>往下滑，選「加入主畫面」<i>' + ICON.add + '</i>，按「加入」</li>' +
      '<li>從主畫面的「餘溫」打開，就是全螢幕、收得到通知的版本</li></ol>';
  }
  function pushHTML(info, caps, nst) {
    var c = caps.push, dev = D(), P = dev.privacy, sch = S();
    var granted = nst && nst.permission === 'granted';
    var sub = info.native ? granted : !!(nst && nst.channel === 'webpush');
    var on = P.chosen('push'), paused = P.paused;
    var preview = !!(sch && sch.preview);
    var nextItem = nst && nst.next;
    var who = nextItem && /^(.+?)\s?(傳了|打電話|有件事|提醒妳)/.exec(String(nextItem.body || ''));
    var nm = who ? who[1] : sampleName || '沈硯';
    var sample = sch ? sch.compose({ kind: 'message', name: nm }, preview) : { title: '餘溫', body: nm + '傳了一則訊息' };
    var h = '<div class="dv-push" id="push">';
    h += '<div class="dv-ban" aria-hidden="true"><img src="../icons/icon-96.png" alt="" width="38" height="38"><span class="bt"><b>' + esc(sample.title) + '</b><span>' + esc(sample.body) + '</span></span><time>現在</time></div>';
    h += '<p class="dv-cap">通知只會長這樣：不帶聊天內容</p>';
    var state = c.level === 'no' ? '這台做不到' : paused ? '全部暫停中' : c.unavailable ? '暫時無法連線' : c.reconnect ? '待連接' : sub && on ? '已開通' : sub ? '關著' : '要先設定';
    h += '<div class="dv-st"><h3>關著也收得到 TA 的訊息</h3><em class="' + (state === '已開通' ? 'yes' : '') + '">' + esc(state) + '</em></div>';
    h += '<p>' + (info.native ? '餘溫開著時，TA 會先排好接下來想找妳的時間，排成這支手機的通知；到點就跳，妳點開時 TA 才把話說出來。' : '餘溫開著時，TA 會先排好接下來想找妳的時間（最多 3 則）。到點跳通知，妳點開，TA 才把話說出來——所以通知上看不到內容。') + '</p>';
    if (c.level === 'no') {
      h += '<p class="dv-why">' + esc(c.note) + '</p><p class="dv-fine">沒有通知也沒關係：TA 想找妳的訊息，會在妳打開餘溫時補上。</p></div>';
      return h;
    }
    if (paused) return h + '<p class="dv-why">全部暫停中：通知不會跳，這台的推播也先收回了。恢復之後會自動重新開通。</p></div>';
    var needs = c.needs || [];
    if (!info.native && info.inApp) return h + '<p class="dv-why">在別的 App 裡面打開的網頁收不到通知：先照最上面的說明換到瀏覽器。</p></div>';
    if (!info.native && info.os === 'ios' && !info.standalone) {
      h += '<p class="dv-why">iPhone、iPad 要先把餘溫加入主畫面，從主畫面打開才收得到通知。</p>';
      return h + '<div class="dv-acts"><button type="button" class="btn p" data-act="jump" data-to="install">加入主畫面的步驟</button></div></div>';
    }
    if (needs.indexOf('login') >= 0 && !(nst && nst.loggedIn)) return h + '<p class="dv-why">要先登入餘溫帳號：通知要知道該送到誰的手機。</p></div>';
    if (nst && nst.permission === 'denied') {
      h += '<p class="dv-why">' + esc(c.note || '通知被關掉了') + '</p><div class="dv-acts"><button type="button" class="btn" data-act="recheck">我打開了，再檢查一次</button></div></div>';
      return h;
    }
    if (c.unavailable) h += '<p class="dv-why">' + esc(c.note) + '。這段期間，TA 的訊息會在妳打開餘溫時補上。</p>';
    if (!sub || c.reconnect) {
      var retry = !info.native && granted;
      h += '<div class="dv-acts"><button type="button" class="btn p" data-act="enable" data-retry="' + (retry ? '1' : '0') + '">' + (retry ? '重新連接推送' : '打開通知') + '</button></div>';
      h += '<p class="dv-fine">' + (retry ? '系統已允許通知。連接成功後，就能發送測試通知。' : '按了會跳系統的「允許通知」。之後隨時可以在這裡關掉。') + '</p></div>';
      return h;
    }
    h += '<div class="dv-swbox">';
    h += '<label class="dv-sw"><span><b>餘溫關著時跳通知</b><small>勿擾時段照「我的 › 通知與聲音 › 深夜勿擾」；叫醒電話照響</small></span><input type="checkbox" class="sw" data-push-on' + (on ? ' checked' : '') + '></label>';
    h += '<label class="dv-sw"><span><b>通知顯示預覽</b><small>只有妳自己設的提醒會帶上提醒的字；TA 的訊息一律只寫「傳了一則訊息」</small></span><input type="checkbox" class="sw" data-push-preview' + (preview ? ' checked' : '') + '></label>';
    h += '</div>';
    if (on) {
      if (nextItem && nextItem.at > Date.now()) h += '<p class="dv-next">下一則<b>' + esc(clock(nextItem.at)) + '</b>' + esc(nextItem.body) + '</p>';
      else if (nst && nst.syncedAt) h += '<p class="dv-next">接下來 24 小時沒有排到（TA 剛找過妳、晚安後的靜默時間，或妳把主動訊息關了）</p>';
    }
    h += '<div class="dv-acts"><button type="button" class="btn" data-act="test">送一則試試</button></div>';
    h += '<p class="dv-fine">' + (info.native ? '很久沒打開餘溫，就不會有新的通知（TA 要在餘溫開著時才排得上）。' : (info.os === 'android' ? '有些品牌會把瀏覽器的背景關掉，通知可能晚一點到。' : '') + '妳先找 TA 聊天的話，排好的那則就不用了。') + '</p>';
    return h + '</div>';
  }

  /* ---------- 能做的事（一張表：每一列自己帶開關） ---------- */
  function rowHTML(c, info) {
    var dev = D(), P = dev.privacy, g = groupOf(c), f = c.id, sub = '', needs = '', acts = [];
    sub = g === 'no' ? (c.note || '') : [c.how, c.note].filter(Boolean).join('。');
    // 截圖、一起看＝螢幕感知（聊天的「給 TA 看畫面」）：每次開始它自己問同意（App 版系統也會問），這裡不要權限、不放開關，只聽「全部暫停」
    var scr = (f === 'screen.capture' || f === 'screen.watch') && !!(dev.screenSense && dev.screenSense.own);
    var sys = info.native && !scr && g === 'setup' && c.needs && c.needs.length;   // 還要先給系統權限
    if (g === 'setup' && !scr && c.needs && c.needs.length) needs = '要先：' + c.needs.map(function (n) { return NEED[n] || n; }).join('、');
    if (f === 'install' && g !== 'yes' && g !== 'no') acts.push('<button type="button" class="go" data-act="jump" data-to="install">加入主畫面的步驟</button>');
    else if (f === 'push' && g !== 'no') acts.push('<button type="button" class="go" data-act="jump" data-to="push">' + (g === 'yes' ? '通知設定' : '開通') + '</button>');
    else if ((f === 'inbox' || f === 'shortcuts' || (info.os === 'ios' && (f === 'share.in' || f === 'nudge' || (f === 'screen.capture' && !info.native && !scr)))) && g !== 'no' && shortcutsOK) acts.push('<button type="button" class="go" data-act="shortcuts">' + (info.os === 'ios' ? '捷徑與收件匣' : '收件匣') + '</button>');
    else if (sys) acts.push('<button type="button" class="go" data-act="grant" data-need="' + esc(c.needs[0]) + '">去打開' + esc(NEED[c.needs[0]] ? '：' + NEED[c.needs[0]] : '') + '</button>');
    if (info.platform === 'android-native' && PANEL[f] && (g === 'yes' || g === 'partial')) acts.push('<button type="button" class="go" data-panel="' + PANEL[f][0] + '">' + PANEL[f][1] + '</button>');
    if (scr && f === 'screen.capture' && g !== 'no') acts.push('<button type="button" class="go" data-act="capture">給 TA 看畫面</button>');
    if (scr && f === 'screen.capture' && g !== 'no' && info.os === 'ios' && !info.native && shortcutsOK) acts.push('<button type="button" class="go" data-act="shortcuts">捷徑與收件匣</button>');
    var sw = '';
    if (PROMISE[f] && g !== 'no' && !sys && !scr) sw = '<input type="checkbox" class="sw" data-feat="' + esc(f) + '" aria-label="' + esc(c.name) + '"' + (P.chosen(f) ? ' checked' : '') + (P.paused ? ' disabled' : '') + '>';
    if (f === 'widget' && info.platform === 'ios-native' && g !== 'no') sw = '<input type="checkbox" class="sw" data-widget-line aria-label="小工具顯示 TA 說的話"' + (widgetLine ? ' checked' : '') + '>';
    var promise = scr && g !== 'no' ? (P.paused ? '全部暫停中：不能開始，恢復後才能用' : f === 'screen.watch' && !info.native && info.os !== 'desktop' ? '網頁只看得到妳自己送進來的截圖；傳之前一樣先給妳看預覽' : SCR_PROMISE[f]) : sw && PROMISE[f] ? PROMISE[f] : f === 'widget' && sw ? '打開才在小工具上顯示 TA 說的話；鎖定畫面那一格一律只寫「傳了一則訊息」' : '';
    return '<div class="dv-row' + (sw ? ' has-sw' : '') + '"><span class="t"><b>' + esc(c.name) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + (needs ? '<small class="nd">' + esc(needs) + '</small>' : '') +
      (promise ? '<small class="pv">' + esc(promise) + '</small>' : '') + (acts.length ? '<span class="ra">' + acts.join('') + '</span>' : '') + '</span>' + sw + '</div>';
  }
  function capsHTML(list, info) {
    var P = D().privacy, h = '', by = { yes: [], setup: [], partial: [], later: [], unk: [], no: [] };
    h += '<div class="dv-pause' + (P.paused ? ' on' : '') + '"><span class="ic">' + ICON.pause + '</span><span class="t"><b>全部暫停</b><small>' + (P.paused ? '現在全部停著：TA 什麼都不讀、通知也不跳' : '一鍵停掉下面每一項和通知，正在做的也會停') + '</small></span>' +
      '<input type="checkbox" class="sw" data-pause aria-label="全部暫停"' + (P.paused ? ' checked' : '') + '></div>';
    list.forEach(function (c) { by[groupOf(c)].push(c); });
    h += '<div class="dv-list' + (P.paused ? ' paused' : '') + '">';
    ['yes', 'setup', 'partial', 'later', 'unk'].forEach(function (g) {
      if (!by[g].length) return;
      h += '<div class="dv-gh">' + glyph(g) + esc(GNAME[g]) + '<span>' + by[g].length + '</span></div><div class="gc">' + by[g].map(function (c) { return rowHTML(c, info); }).join('') + '</div>';
    });
    if (by.no.length) {
      h += '<details class="dv-no"><summary>' + glyph('no') + '這台做不到的 ' + by.no.length + ' 件事，和替代做法' + ICON.chev.replace('<svg', '<svg class="chev"') + '</summary><div class="gc">' + by.no.map(function (c) { return rowHTML(c, info); }).join('') + '</div></details>';
    }
    return h + '</div>';
  }

  /* ---------- 安裝 ---------- */
  function installHTML(info) {
    var h = '<div class="dv-inst">';
    if (info.native) {
      var v = nativeInfo && nativeInfo.appVersion ? '版本 ' + esc(nativeInfo.appVersion) + (nativeInfo.build ? '（第 ' + esc(nativeInfo.build) + ' 次建置）' : '') : '';
      h += '<p class="ok">' + ICON.check + '這是 App 版' + (v ? '<span class="ver">' + v + '</span>' : '') + '</p><p>網站打包在 App 裡：網站有新功能、或看到「請更新 App」時，要裝新版 App（照下面「有新版時怎麼更新」）。</p>' +
        '<a class="lnk" href="' + (info.os === 'ios' ? GUIDE_IOS : GUIDE_ANDROID + '#download') + '" target="_blank" rel="noopener">有新版時怎麼更新</a>';
    }
    else if (info.standalone) h += '<p class="ok">' + ICON.check + '已經是從主畫面打開的版本</p><p>全螢幕、沒有網址列。網站更新了會在下方提示「重新整理」。</p>';
    else if (info.inApp) h += '<h4>先換到瀏覽器</h4><p>照最上面的說明，在瀏覽器打開餘溫之後，再回到這裡加入主畫面。</p>';
    else if (info.os === 'ios') h += '<h4>加入主畫面</h4>' + iosSteps(info) + (info.browser !== 'safari' ? '<p>iOS 16.4 以後，Chrome、Edge 的分享選單也有「加入主畫面」。</p>' : '') + '<div class="dv-acts"><button type="button" class="btn p" data-act="install">一步一步帶我做</button></div>';
    else if (info.os === 'android' && info.browser === 'huawei') h += '<h4>添加到桌面</h4><ol class="dv-steps"><li>點華為瀏覽器下方的「≡」<i>' + ICON.menu + '</i></li><li>選「添加到」→「桌面」</li><li>從桌面的「餘溫」打開</li></ol>';
    else if (info.os === 'android' && info.browser === 'samsung') h += '<h4>加入主螢幕</h4><ol class="dv-steps"><li>點下方的「≡」<i>' + ICON.menu + '</i></li><li>選「新增頁面至」→「主螢幕」</li><li>從主螢幕的「餘溫」打開</li></ol>';
    else if (info.os === 'android') h += '<h4>安裝到主畫面</h4><ol class="dv-steps"><li>點 Chrome 右上角「⋮」<i>' + ICON.dots + '</i></li><li>選「安裝應用程式」或「加到主畫面」</li><li>從主畫面的「餘溫」打開</li></ol><div class="dv-acts"><button type="button" class="btn p" data-act="install">安裝</button></div>';
    else if (info.os === 'harmony') h += '<h4>添加到桌面</h4><ol class="dv-steps"><li>點華為瀏覽器的選單「≡」<i>' + ICON.menu + '</i></li><li>選「添加到桌面」</li></ol><p>純鴻蒙（HarmonyOS NEXT）只能用網頁版；添加到桌面後是不是獨立視窗，要看瀏覽器版本。</p>';
    else h += '<h4>裝在電腦上</h4><p>Chrome、Edge 網址列右邊的「安裝」圖示；或用手機打開餘溫。</p><div class="dv-acts"><button type="button" class="btn" data-act="install">安裝</button></div>';
    h += '</div>';
    // App 版：連到兩個安裝說明頁（下載、一步一步裝、各權限怎麼開都在那裡）
    var apps = '';
    var androidOK = info.os === 'android' || info.os === 'desktop';
    if (androidOK && !info.native) apps += '<div class="dv-app">' + ICON.android + '<div><b>Android App 版</b><span>比網頁版多：幫妳打開別的 App、看妳勾的 App 的通知幫妳想回覆、截圖給 TA、一起看時 TA 的小泡泡浮在抖音上、用過頭提醒妳放下手機。' + (info.brand === 'huawei' ? '華為鴻蒙 4 以前裝得了（先把「純淨模式」關掉）。' : '') + '</span><a href="' + GUIDE_ANDROID + '" target="_blank" rel="noopener">Android 版怎麼裝</a></div></div>';
    if (info.os === 'harmony') apps += '<div class="dv-app">' + ICON.android + '<div><b>沒有 App 版</b><span>純鴻蒙（HarmonyOS NEXT）不能安裝 Android 的 APK，請用網頁版（添加到桌面）。</span></div></div>';
    if ((info.os === 'ios' || info.os === 'desktop') && !info.native) apps += '<div class="dv-app">' + ICON.apple + '<div><b>iPhone App 版</b><span>比網頁版多：分享選單裡的「給 TA 看」、「捷徑」裡的「問 TA」、螢幕廣播一起看、桌面小工具。iPhone 現在用免費的 SideStore／AltStore（每 7 天要重新簽一次）或 Mac 的 Xcode 安裝；TestFlight（Apple 開發者帳號一年 US$99）要等妳加入後我們一起接好。還沒決定之前，主畫面版就有大部分功能。</span><a href="' + GUIDE_IOS + '" target="_blank" rel="noopener">iPhone 版怎麼裝</a></div></div>';
    apps += '<div class="dv-app">' + ICON.globe + '<div><b>資料各存各的</b><span>App 版、主畫面版、瀏覽器版的角色和聊天不會自動同步。要搬：到「我的 → 資料與儲存 → 備份到檔案」，再到另一邊「從備份還原」。</span></div></div>';
    return h + '<div class="dv-apps">' + apps + '</div>';
  }

  /* ---------- 整頁 ---------- */
  // HEAD 不走離線快取。斷線時只向接管本頁的 worker 查詢已完整保存的公開檔案。
  // 沒有 worker 的原生 App 仍可從本機網站回覆 HEAD。
  var shortcutCheck = null;
  function localShortcuts(worker) {
    if (!worker || typeof MessageChannel === 'undefined') return Promise.resolve(false);
    return new Promise(function (resolve) {
      var channel = new MessageChannel();
      var timer = setTimeout(function () { finish(false); }, 1000);
      function finish(ok) {
        clearTimeout(timer);
        channel.port1.close();
        resolve(ok);
      }
      channel.port1.onmessage = function (e) { finish(e.data === true); };
      channel.port1.onmessageerror = function () { finish(false); };
      try { worker.postMessage({ type: 'yw-shortcuts-ready' }, [channel.port2]); }
      catch (e) { channel.port2.close(); finish(false); }
    }).catch(function () { return false; });
  }
  function checkShortcuts() {
    var worker = null;
    try { worker = navigator.serviceWorker && navigator.serviceWorker.controller; } catch (e) { /* 儲存受限 */ }
    if (worker && navigator.onLine === false) return localShortcuts(worker);
    // 此項探測不應讓裝置隱私開關一直等候。暫時失敗才退回本機，明確拒絕或下架則尊重伺服器。
    var control = typeof AbortController === 'function' ? new AbortController() : null;
    var timer;
    var timeout = new Promise(function (resolve) {
      timer = setTimeout(function () { resolve(null); if (control) control.abort(); }, 1500);
    });
    var request = Promise.resolve().then(function () {
      var opts = { method: 'HEAD', cache: 'no-store' };
      if (control) opts.signal = control.signal;
      return fetch('Shortcuts.html', opts);
    }).catch(function () { return null; });
    return Promise.race([request, timeout]).then(function (r) {
      clearTimeout(timer);
      return !r || r.status >= 500 ? localShortcuts(worker) : r.ok;
    });
  }
  function refreshShortcuts() {
    shortcutCheck = null;
    if (!document.hidden) later();
  }
  window.addEventListener('online', refreshShortcuts);
  window.addEventListener('offline', refreshShortcuts);
  try {
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('controllerchange', refreshShortcuts);
  } catch (e) { /* 儲存受限 */ }
  var widgetLine = false;
  function render() {
    var dev = D(), m = $('#main');
    if (!dev) { m.innerHTML = '<div class="gc dv-empty" style="margin-top:90px">請從 WARMTH OS 的設定打開這一頁。</div>'; return Promise.resolve(); }
    var info = dev.info;
    var extra = info.platform === 'android-native' ? dev.call('android.info', {}) : info.platform === 'ios-native' ? dev.call('ios.info', {}) : Promise.resolve(null);
    var wl = info.platform === 'ios-native' ? dev.call('widget.prefs', {}) : Promise.resolve(null);
    var probe = shortcutCheck || (shortcutCheck = checkShortcuts());
    return Promise.all([dev.capabilities({ fresh: true }), dev.notify.status().catch(function () { return null; }), probe, extra.catch(function () { return null; }), wl.catch(function () { return null; })]).then(function (res) {
      if (probe !== shortcutCheck) return;
      var caps = res[0], nst = res[1] && res[1].ok !== false ? res[1] : null;
      shortcutsOK = !!res[2];
      if (res[3] && res[3].ok) nativeInfo = res[3].info || null;
      widgetLine = !!(res[4] && res[4].ok && res[4].line);
      var list = dev.features.map(function (f) { return caps[f.id]; }).filter(Boolean);
      var nm = names(info), n = counts(list);
      var h = '<section class="dv-hero' + (first ? ' dv-in' : '') + '"><div class="dv-dev">' + deviceSVG(info, list) + '</div><div class="dv-id"><p class="ey">' + esc(nm.eyebrow) + '</p><h2>' + esc(nm.title) + '</h2>' + keyHTML(n) + '</div></section>';
      h += '<p class="dv-lead">' + (info.native ? 'App 版用的是系統正式給的權限：每一項都要妳自己打開，隨時可以關。' : '網頁控制不了手機本身。這一頁照實寫這台做得到什麼、要妳先開什麼；讀東西的功能預設都關著。') + '</p>';
      if (info.inApp) h += '<div class="dv-warn" role="note"><b>現在是在別的 App 裡面打開的網頁</b><p>這種網頁不能加入主畫面、也收不到通知。點右上角「⋯」→「在瀏覽器中打開」（iPhone 選 Safari）；找不到的話，複製網址貼到瀏覽器。</p><button type="button" class="btn" data-act="copy">複製網址</button></div>';
      h += sec('通知') + pushHTML(info, caps, nst);
      h += sec('能做的事') + capsHTML(list, info);
      h += sec('安裝成 App', 'install') + installHTML(info);
      if (shortcutsOK) h += sec(info.os === 'ios' ? '捷徑與收件匣' : '收件匣') + '<div class="gc"><button type="button" class="dv-link" data-act="shortcuts"><span class="t"><b>' + (info.os === 'ios' ? '捷徑與收件匣' : '收件匣') + '</b><small>' + (info.os === 'ios' ? (info.native ? '提醒放下手機、從別的 App 把東西丟給 TA' : '從別的 App 把截圖、連結丟給 TA；背面輕點截圖') : '從別的裝置把東西丟給 TA') + '</small></span>' + ICON.chev + '</button></div>';
      // WARMTH Remote：TA 真的操作這台裝置（工具清單、快速控制、停止所有操作）在「TA 與手機」頁
      h += sec('WARMTH Remote') + '<div class="gc"><button type="button" class="dv-link" data-act="remote"><span class="t"><b>WARMTH Remote</b><small>TA 可以在這台裝置上真的做哪些事、每一步怎麼問妳、操作紀錄、停止所有操作</small></span>' + ICON.chev + '</button></div>';
      var log = dev.privacy.entries();
      h += sec('TA 讀過什麼') + '<div class="gc">';
      if (!log.length) h += '<p class="dv-empty">近 7 天沒有。TA 看了通知、截圖、收件匣或使用時間，都會記在這裡（只存在這台裝置）。</p>';
      else h += '<ul class="dv-log">' + log.slice(0, 50).map(function (e) { return '<li><time>' + when(e.at) + (e.byName ? '　' + esc(e.byName) : '') + '</time>' + esc(e.what) + (e.preview ? '：' + esc(e.preview) : '') + '</li>'; }).join('') + '</ul>';
      h += '</div>' + (log.length ? '<div class="dv-foot"><button type="button" class="btn" data-act="clear">清除紀錄</button></div>' : '');
      var y = m.scrollTop;
      m.innerHTML = h;
      if (!first) m.scrollTop = y;
      if (first) {
        first = false;
        var hash = String(location.hash || '').slice(1);
        if (hash === 'install' || hash === 'push') setTimeout(function () { jump(hash, true); }, 60);
        if (/^(notif|usage|nudge)$/.test(hash) && info.platform === 'android-native') setTimeout(function () { openPanel(hash); }, 200);
      }
    }).catch(function (e) {
      m.innerHTML = '<div class="gc dv-empty" style="margin-top:90px">讀不到這台裝置的資料：' + esc((e && e.message) || e) + '</div>';
    });
  }
  var rT = 0;
  function later() { clearTimeout(rT); rT = setTimeout(function () { if (!busy && !Pn.open) render(); }, 250); }
  function jump(id, instant) {
    var el = document.getElementById(id), sc = $('#main');
    if (!el || !sc) return;
    var top = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 84;
    sc.scrollTo({ top: Math.max(0, top), behavior: instant || reduced() ? 'auto' : 'smooth' });
  }

  /* ============================================================
     Android App 版的小面板：看通知與回覆、今天用了多久、提醒放下手機
     ============================================================ */
  var Pn = { open: '', chars: null, apps: null, items: [], reply: null, sel: {}, nd: null, last: null };
  function chars() {
    if (Pn.chars) return Promise.resolve(Pn.chars);
    return W.api('/api/characters').then(function (r) { var l = (r && (r.characters || r)) || []; Pn.chars = (Array.isArray(l) ? l : []).filter(function (c) { return c && c.id && c.kind !== 'npc'; }); return Pn.chars; }).catch(function () { return []; });
  }
  function sheet() {
    var el = $('#dvsheet');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'dvsheet'; el.className = 'dv-sheet'; el.hidden = true;
    el.innerHTML = '<div class="dv-scrim" data-act="pclose"></div><section class="dv-pan" role="dialog" aria-modal="true" aria-labelledby="dvsh-t"><header><h3 id="dvsh-t"></h3><button type="button" class="x" data-act="pclose" aria-label="關上">' + ICON.x + '</button></header><div class="dv-pbody"></div></section>';
    $('#airoot').appendChild(el);
    return el;
  }
  var lastFocus = null;
  function openPanel(kind) {
    var el = sheet();
    Pn.open = kind; Pn.reply = null;
    lastFocus = document.activeElement;
    $('#dvsh-t').textContent = kind === 'notif' ? '看別的 App 的通知' : kind === 'usage' ? '今天用了多久' : '提醒妳放下手機';
    $('.dv-pbody', el).innerHTML = '<p class="dv-empty">讀取中…</p>';
    el.hidden = false;
    requestAnimationFrame(function () { el.classList.add('on'); try { $('.dv-pan .x', el).focus({ preventScroll: true }); } catch (e) { /* 略過 */ } });
    loadPanel();
  }
  function closePanel() {
    var el = $('#dvsheet'); if (!el || el.hidden) return;
    Pn.open = '';
    el.classList.remove('on');
    setTimeout(function () { if (!Pn.open) el.hidden = true; }, reduced() ? 0 : 320);
    try { if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
    later();
  }
  function body(h) { var b = $('#dvsheet .dv-pbody'); if (b) b.innerHTML = h; }
  function loadPanel() {
    var dev = D(), k = Pn.open;
    if (!dev || !k) return;
    if (k === 'notif') {
      Promise.all([dev.notifications.status(), dev.apps.list(), dev.privacy.enabled('notifications.read') ? dev.notifications.recent({ limit: 12, silent: true }) : Promise.resolve(null)]).then(function (r) {
        if (Pn.open !== 'notif') return;
        var st = r[0] && r[0].ok ? r[0] : { apps: [] }, apps = r[1] && r[1].ok ? r[1].apps.filter(function (a) { return a.installed; }) : [];
        Pn.apps = apps; Pn.sel = {}; (st.apps || []).forEach(function (id) { Pn.sel[id] = 1; });
        Pn.items = r[2] && r[2].ok ? r[2].items || [] : [];
        Pn.access = st.access;
        renderNotif();
      });
    } else if (k === 'usage') {
      (dev.privacy.enabled('usage') ? dev.usage.today({ limit: 12, silent: true }) : Promise.resolve(null)).then(function (r) { if (Pn.open !== 'usage') return; Pn.usage = r; renderUsage(); });
    } else if (k === 'nudge') {
      Promise.all([dev.apps.list(), dev.nudge.status(), chars()]).then(function (r) {
        if (Pn.open !== 'nudge') return;
        Pn.apps = r[0] && r[0].ok ? r[0].apps.filter(function (a) { return a.installed && (a.kind === 'video' || a.kind === 'social'); }) : [];
        var cur = r[1] && r[1].ok ? (r[1].rules || (r[1].rule ? [r[1].rule] : [])) : [];
        var ids = {}; cur.forEach(function (x) { ids[x.app] = 1; });
        if (!cur.length) Pn.apps.forEach(function (a) { if (a.id === 'douyin' || a.id === 'xhs') ids[a.id] = 1; });
        Pn.nd = { apps: ids, mins: cur[0] ? cur[0].afterMin : 45, who: cur[0] ? cur[0].characterId : (IB() && IB().to) || '', preview: !!(r[1] && r[1].preview), on: cur.length > 0 && dev.privacy.enabled('nudge') };
        if (!Pn.nd.who && r[2][0]) Pn.nd.who = r[2][0].id;
        renderNudge();
      });
    }
  }
  function offNote(f, name) {
    return '<div class="dv-pnote"><p>「' + name + '」還沒打開：打開之後才看得到。</p><button type="button" class="btn p" data-pon="' + f + '">打開「' + name + '」</button></div>';
  }
  function ago(ts) { var m = Math.round((Date.now() - ts) / 60000); return m < 1 ? '剛剛' : m < 60 ? m + ' 分鐘前' : Math.round(m / 60) + ' 小時前'; }
  function renderNotif() {
    var dev = D(), h = '';
    h += '<p class="lb">讓 TA 看哪些 App 的通知</p>';
    if (!Pn.apps || !Pn.apps.length) h += '<p class="dv-fine">這支手機上找不到清單裡的聊天、社群 App。</p>';
    else {
      var order = { chat: 0, social: 1, video: 2, music: 3, shop: 4 };
      var rank = function (a) { return a.kind in order ? order[a.kind] : 9; };
      h += '<div class="chips">' + Pn.apps.slice().sort(function (a, b) { return rank(a) - rank(b); }).map(function (a) { return '<button type="button" class="chip' + (Pn.sel[a.id] ? ' on' : '') + '" role="checkbox" aria-checked="' + !!Pn.sel[a.id] + '" data-napp="' + esc(a.id) + '">' + esc(a.name) + '</button>'; }).join('') + '</div>';
      h += '<div class="dv-acts"><button type="button" class="btn p" data-act="nsave">存好</button></div>';
      h += '<p class="dv-fine">只收妳勾的 App，預設一個都沒有。通知只放在這支手機的記憶體（最多 50 則、24 小時），TA 只在妳按「給 TA 看」時看到那一則。</p>';
    }
    h += '<p class="lb top">最近的通知</p>';
    if (!dev.privacy.enabled('notifications.read')) h += offNote('notifications.read', '看別的 App 的通知');
    else if (!Pn.items.length) h += '<p class="dv-fine">' + (Object.keys(Pn.sel).length ? '還沒有收到妳勾的 App 的通知。' : '先勾幾個 App、按「存好」。') + '</p>';
    else h += '<ul class="dv-nl">' + Pn.items.map(function (x, i) {
      var r = Pn.reply && Pn.reply.i === i ? Pn.reply : null;
      var li = '<li><p class="m"><b>' + esc(x.appName || x.app) + '</b>' + esc(ago(x.at)) + '</p><p class="tt">' + esc(x.title) + '</p><p class="tx">' + esc(x.text) + '</p>';
      if (r && r.step === 'edit') li += '<label class="dv-rl"><span>回給「' + esc(x.title) + '」</span><textarea rows="3" maxlength="500" data-rtext>' + esc(r.text || '') + '</textarea></label><div class="dv-acts"><button type="button" class="btn p" data-act="rcheck" data-i="' + i + '">先看一次</button><button type="button" class="btn" data-act="rcancel">算了</button></div>';
      else if (r && r.step === 'confirm') li += '<div class="dv-rc"><p>用 ' + esc(x.appName || x.app) + ' 回給「' + esc(x.title) + '」：</p><blockquote>' + esc(r.text) + '</blockquote><div class="dv-acts"><button type="button" class="btn p" data-act="rsend" data-i="' + i + '">送出</button><button type="button" class="btn" data-act="redit" data-i="' + i + '">再改改</button></div></div>';
      else li += '<div class="ra"><button type="button" class="go" data-act="nshow" data-i="' + i + '">給 TA 看</button>' + (x.canReply && dev.privacy.enabled('notifications.reply') ? '<button type="button" class="go" data-act="rstart" data-i="' + i + '">回覆</button>' : '') + '</div>';
      return li + '</li>';
    }).join('') + '</ul>';
    if (dev.privacy.enabled('notifications.read') && Pn.items.some(function (x) { return x.canReply; }) && !dev.privacy.enabled('notifications.reply')) h += '<p class="dv-fine">想在這裡回覆：打開「幫妳回覆通知」的開關。</p>';
    h += '<p class="dv-fine">「給 TA 看」會把那一則交給 TA，TA 在聊天裡幫妳想兩三種回法；要送出還是妳在這裡按，送前會先給妳看一次。沒有「回覆」按鈕的通知（例如微信）回不了。</p>';
    body(h);
  }
  function renderUsage() {
    var dev = D(), r = Pn.usage, h = '';
    if (!dev.privacy.enabled('usage')) h += offNote('usage', '知道妳今天用了多久');
    else if (!r || !r.ok) h += '<p class="dv-why">' + esc((r && r.text) || '讀不到使用時間') + '</p>' + (r && (r.code === 'denied' || r.code === 'need-setup') ? '<div class="dv-acts"><button type="button" class="btn p" data-act="grant" data-need="usageAccess">去打開：使用情況存取權</button></div>' : '');
    else if (!r.items.length) h += '<p class="dv-fine">今天還沒有紀錄。</p>';
    else {
      var max = Math.max.apply(null, r.items.map(function (x) { return x.minutes; }).concat([1]));
      h += '<ul class="dv-ul">' + r.items.slice(0, 10).map(function (x) { return '<li><span>' + esc(x.name) + '</span><i style="--w:' + Math.max(3, Math.round(x.minutes / max * 100)) + '%"></i><b>' + x.minutes + '<small> 分</small></b></li>'; }).join('') + '</ul>';
      h += '<div class="dv-acts"><button type="button" class="btn p" data-act="ushow">給 TA 看今天用了多久</button></div>';
    }
    h += '<p class="dv-fine">數字是這支手機自己算的前景時間。TA 只拿到「哪個 App、幾分鐘」，而且只在妳按「給 TA 看」的時候。</p>';
    body(h);
  }
  var MINS = [15, 30, 45, 60, 90];
  function renderNudge() {
    var dev = D(), n = Pn.nd, cs = Pn.chars || [], h = '';
    h += '<p class="lb">哪些 App</p>';
    if (!Pn.apps.length) h += '<p class="dv-fine">這支手機上找不到清單裡的影音、社群 App。</p>';
    else h += '<div class="chips">' + Pn.apps.map(function (a) { return '<button type="button" class="chip' + (n.apps[a.id] ? ' on' : '') + '" role="checkbox" aria-checked="' + !!n.apps[a.id] + '" data-ndapp="' + esc(a.id) + '">' + esc(a.name) + '</button>'; }).join('') + '</div>';
    h += '<p class="lb top">連續用多久提醒</p><div class="chips" role="radiogroup" aria-label="連續用多久提醒" data-wk-capsule="dv-mins" data-wk-capsule-on=":root:not([data-dream=vapor],[data-dream=christmas],[data-dream=valentine],[data-dream=gothic]) .on">' + MINS.map(function (m) { return '<button type="button" role="radio" class="chip' + (m === n.mins ? ' on' : '') + '" aria-checked="' + (m === n.mins) + '" data-ndmin="' + m + '">' + m + ' 分鐘</button>'; }).join('') + '</div>';
    h += '<p class="lb top">誰來提醒</p><div class="chips" role="radiogroup" aria-label="誰來提醒" data-wk-capsule="dv-who" data-wk-capsule-on=":root:not([data-dream=vapor],[data-dream=christmas],[data-dream=valentine],[data-dream=gothic]) .on">' + cs.slice(0, 8).map(function (c) { return '<button type="button" role="radio" class="chip' + (c.id === n.who ? ' on' : '') + '" aria-checked="' + (c.id === n.who) + '" data-ndwho="' + esc(c.id) + '">' + esc(c.name) + '</button>'; }).join('') + '</div>';
    var wn = (cs.filter(function (c) { return c.id === n.who; })[0] || {}).name || 'TA';
    h += '<label class="dv-sw"><span><b>通知帶上提醒的話</b><small>關著只寫「' + esc(wn) + '想跟妳說句話」，鎖定畫面看不到內容</small></span><input type="checkbox" class="sw" data-ndpv' + (n.preview ? ' checked' : '') + '></label>';
    h += '<div class="dv-acts"><button type="button" class="btn p" data-act="ndsave">' + (n.on ? '更新提醒' : '開始提醒') + '</button>' + (n.on ? '<button type="button" class="btn" data-act="ndoff">停止提醒</button>' : '') + '</div>';
    h += '<p class="dv-fine">大約每 15 分鐘看一次妳選的 App 連續用了多久，超過就跳一則提醒（同一個 App 45 分鐘內最多一次）。要先開「使用情況存取權」和通知；「小泡泡」開著的話改用泡泡。</p>';
    body(h);
  }
  /** 交給 TA：用聊天（跟收件匣同一個出口），交完打開那段聊天 */
  function handTo(item, log) {
    var ib = IB(), dev = D();
    if (!ib) { toast('要在 WARMTH OS 裡才交得出去'); return Promise.resolve(false); }
    return ib.handoff([item], { share: true, quiet: true }).then(function (ok) {
      if (!ok || ok.indexOf(item.id) < 0) { toast('沒有交出去，等一下再試'); return false; }
      if (log && dev) { log.by = item.ch ? item.ch.id : ''; log.byName = item.ch ? item.ch.name : ''; dev.privacy.log(log); }
      toast('交給 ' + (item.ch ? item.ch.name : 'TA') + ' 了');
      closePanel();
      var s = S(); if (s && s.open && item.conv) setTimeout(function () { s.open('/chat/' + item.conv); }, 350);
      return true;
    });
  }
  function nudgeLines() { return ['滑很久了，眼睛休息一下好不好？', '放下手機陪我說說話？', '時間差不多了，先停一下吧']; }
  function saveNudge(off) {
    var dev = D(), n = Pn.nd; if (!dev || !n) return;
    if (off) { dev.nudge.clear().then(function (r) { if (r.ok) { dev.privacy.set('nudge', false); n.on = false; toast('停止提醒了'); renderNudge(); } else toast(r.text); }); return; }
    var apps = Object.keys(n.apps).filter(function (k) { return n.apps[k]; });
    if (!apps.length) { toast('先選一個 App'); return; }
    var c = (Pn.chars || []).filter(function (x) { return x.id === n.who; })[0] || {};
    if (!dev.privacy.chosen('nudge')) dev.privacy.set('nudge', true);
    var ib = IB();
    Promise.resolve(ib && ib.target ? ib.target({ to: n.who }) : null).catch(function () { return null; }).then(function (tg) {
      var url = tg && tg.conv ? '/chat/' + tg.conv.id : '/';
      var rules = apps.map(function (a) { return { app: a, afterMin: n.mins, characterId: n.who, name: c.name || 'TA', lines: nudgeLines(), url: url }; });
      return dev.nudge.set({ rules: rules, preview: n.preview }).then(function (r) {
        if (!r.ok) { toast(r.text || '沒有存起來'); return; }
        n.on = true; toast('好了：連續用超過 ' + n.mins + ' 分鐘，' + (c.name || 'TA') + ' 會提醒妳'); renderNudge();
      });
    });
  }

  /* ---------- 互動 ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('button,[data-act]');
    if (!t || t.disabled) return;
    var act = t.getAttribute('data-act'), dev = D(), sch = S();
    if (act === 'back') { W.back(); return; }
    if (!dev) return;
    if (act === 'pclose') { closePanel(); return; }
    var pn = t.getAttribute('data-panel');
    if (pn) { openPanel(pn); return; }
    if (act === 'jump') { jump(t.getAttribute('data-to')); return; }
    if (act === 'install') { dev.permission.request('install').then(function (r) { if (r && r.ok === false && r.text) toast(r.text); }); return; }
    if (act === 'shortcuts') { W.go('Shortcuts.html', t); return; }
    if (act === 'remote') { W.go('PhoneAgent.html#remote', t); return; }
    if (act === 'copy') { copyURL(); return; }
    if (act === 'clear') { dev.privacy.clear(); toast('紀錄清掉了'); render(); return; }
    if (act === 'recheck') { shortcutCheck = null; render().then(function () { toast('重新檢查過了'); }); return; }
    if (act === 'grant') {
      var need = t.getAttribute('data-need');
      dev.permission.request(need).then(function (r) {
        if (r && r.ok === false && (r.code === 'unsupported' || r.code === 'pass' || r.code === 'need-setup')) return dev.permission.openSettings(need);
        return r;
      }).then(function (r) { if (r && r.ok === false && r.text) toast(r.text); later(); });
      return;
    }
    if (act === 'capture') {
      t.disabled = true;
      // 跟聊天加號裡的「給 TA 看畫面」同一個面板（螢幕感知）：開始讓 TA 看、預覽、塗黑後她按送出才傳（網頁版是選一張截圖）
      dev.screenSense.openPanel({}).then(function (r) {
        t.disabled = false;
        if (!r || !r.ok) { if (r && r.code !== 'cancel') toast((r && r.text) || '打不開「給 TA 看畫面」'); return; }
        if (r.image) handTo({ id: 'cap:' + Date.now(), kind: 'image', image: r.image, source: 'backtap', text: '' }, null);
      });
      return;
    }
    if (act === 'enable') {
      // 要在她點的這一下裡請系統問「允許通知」：直接呼叫，前面不等別的
      busy = true; t.disabled = true; t.textContent = t.dataset.retry === '1' ? '正在連接推送…' : '等系統問妳…';
      dev.notify.enable().then(function (r) {
        busy = false;
        if (r && r.ok) {
          dev.privacy.set('push', true);
          toast(r.channel === 'local' ? '通知打開了' : '通知打開了：TA 想找妳時會跳出來');
          if (sch) sch.run().then(later, later); else later();
          return;
        }
        if (r && r.code !== 'cancel') toast(r.text || '沒有打開');
        render();
      });
      return;
    }
    if (act === 'test') {
      t.disabled = true;
      var p = sch && !dev.info.native ? sch.test() : dev.notify.show({ title: '餘溫', body: '通知設定好了。TA 之後會在這裡找妳', tag: 'yw-test', url: '/' });
      Promise.resolve(p).then(function (r) { t.disabled = false; toast(r && r.ok !== false ? '送出去了，幾秒內會跳出來' : (r && r.text) || '沒有送出去'); });
      return;
    }
    // 面板裡
    var on = t.getAttribute('data-pon');
    if (on) { dev.privacy.set(on, true); loadPanel(); return; }
    var na = t.getAttribute('data-napp');
    if (na) { Pn.sel[na] = !Pn.sel[na]; t.classList.toggle('on', !!Pn.sel[na]); t.setAttribute('aria-checked', String(!!Pn.sel[na])); return; }
    if (act === 'nsave') {
      var ids = Object.keys(Pn.sel).filter(function (k) { return Pn.sel[k]; });
      dev.notifications.allow({ apps: ids }).then(function (r) {
        if (!r.ok) { toast(r.text || '沒有存起來'); return; }
        if (ids.length && !dev.privacy.chosen('notifications.read')) dev.privacy.set('notifications.read', true);
        toast(ids.length ? '好了：只收這 ' + ids.length + ' 個 App 的通知' : '一個都不收了');
        loadPanel();
      });
      return;
    }
    var ix = t.getAttribute('data-i'), item = ix != null ? Pn.items[+ix] : null;
    if (act === 'nshow' && item) {
      handTo({ id: 'nt:' + item.key, kind: 'message', from: item.title, text: item.text, app: item.app }, { feature: 'notifications.read', what: '看了一則通知（' + (item.appName || item.app) + '）', preview: (item.title + '：' + item.text).slice(0, 300) });
      return;
    }
    if (act === 'rstart' && item) { Pn.reply = { i: +ix, step: 'edit', text: '' }; renderNotif(); var ta = $('[data-rtext]'); if (ta) ta.focus(); return; }
    if (act === 'rcancel') { Pn.reply = null; renderNotif(); return; }
    if (act === 'rcheck' && item) { var v = ($('[data-rtext]') || {}).value || ''; if (!v.trim()) { toast('先寫要回的話'); return; } Pn.reply = { i: +ix, step: 'confirm', text: v.trim() }; renderNotif(); return; }
    if (act === 'redit' && item) { Pn.reply.step = 'edit'; renderNotif(); return; }
    if (act === 'rsend' && item && Pn.reply) {
      t.disabled = true;
      dev.notifications.reply({ key: item.key, text: Pn.reply.text, confirmed: true }).then(function (r) {
        if (!r.ok) { t.disabled = false; toast(r.text || '沒有送出去'); return; }
        toast('送出去了'); Pn.reply = null; loadPanel();
      });
      return;
    }
    if (act === 'ushow' && Pn.usage && Pn.usage.ok) {
      var txt = '我今天用手機的時間：' + Pn.usage.items.slice(0, 8).map(function (x) { return x.name + ' ' + x.minutes + ' 分鐘'; }).join('、') + '。你覺得呢？';
      handTo({ id: 'us:' + Date.now(), kind: 'text', text: txt }, { feature: 'usage', what: '看了今天的使用時間', preview: Pn.usage.logPreview || txt.slice(0, 300) });
      return;
    }
    var nda = t.getAttribute('data-ndapp');
    if (nda && Pn.nd) { Pn.nd.apps[nda] = !Pn.nd.apps[nda]; renderNudge(); return; }
    var ndm = t.getAttribute('data-ndmin');
    if (ndm && Pn.nd) { Pn.nd.mins = +ndm; renderNudge(); return; }
    var ndw = t.getAttribute('data-ndwho');
    if (ndw && Pn.nd) { Pn.nd.who = ndw; renderNudge(); return; }
    if (act === 'ndsave') { saveNudge(false); return; }
    if (act === 'ndoff') { saveNudge(true); return; }
  });
  document.addEventListener('change', function (e) {
    var t = e.target, dev = D(), sch = S();
    if (!dev || !t || t.type !== 'checkbox') return;
    if (t.hasAttribute('data-pause')) { dev.privacy.pauseAll(t.checked); toast(t.checked ? '全部暫停了，通知也不會跳' : '恢復了'); render(); return; }
    if (t.hasAttribute('data-push-on')) { dev.privacy.set('push', t.checked); toast(t.checked ? '餘溫關著時會跳通知' : '關掉了：這台的推播收回，排好的也清掉了'); if (sch) sch.run().then(later, later); return; }
    if (t.hasAttribute('data-push-preview')) { if (sch) sch.setPreview(t.checked).then(later, later); toast(t.checked ? '提醒會帶上妳設的字' : '通知不帶任何內容'); return; }
    if (t.hasAttribute('data-widget-line')) { dev.call('widget.prefs', { line: t.checked }).then(function () { toast(t.checked ? '小工具會顯示 TA 說的話（鎖定畫面那一格不會）' : '小工具只寫「傳了一則訊息」'); }); return; }
    if (t.hasAttribute('data-ndpv') && Pn.nd) { Pn.nd.preview = t.checked; return; }
    var f = t.getAttribute('data-feat');
    if (f) { dev.privacy.set(f, t.checked); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && Pn.open) { closePanel(); return; }
    if (e.key === 'Tab') {
      var r = $('#airoot'); if (r) r.setAttribute('data-kbd', '');
      // 面板開著：Tab 只在面板裡轉
      if (Pn.open) {
        var f = Array.prototype.slice.call(document.querySelectorAll('#dvsheet .dv-pan button, #dvsheet .dv-pan input, #dvsheet .dv-pan textarea')).filter(function (x) { return !x.disabled; });
        if (f.length) { var i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
      }
    }
  });
  function copyURL() {
    var u = 'https://watermelon0307.github.io/';
    try { u = window.top.location.origin + window.top.location.pathname; } catch (e) { /* 用預設網址 */ }
    var ok = function () { toast('網址複製好了，打開瀏覽器貼上'); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(u).then(ok, function () { toast(u); }); return; } } catch (e) { /* 略過 */ }
    toast(u);
  }
  document.addEventListener('pointerdown', function () { var r = $('#airoot'); if (r) r.removeAttribute('data-kbd'); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { later(); if (Pn.open) loadPanel(); } });
  // 外殼的 YWDevice 活得比這一頁久：離開時把聽眾拿掉
  var offs = [];
  try {
    var dv = D();
    if (dv && dv.on) {
      offs.push(dv.on('privacy', later), dv.on('log', later), dv.on('caps', later));
      offs.push(dv.on('notification', function () { if (Pn.open === 'notif' && !Pn.reply) loadPanel(); }));
    }
  } catch (e) { /* 略過 */ }
  window.addEventListener('pagehide', function () { offs.forEach(function (f) { try { f(); } catch (e) { /* 略過 */ } }); offs = []; });
  // 通知樣張用她最近聊過的角色名字
  try { var ib0 = IB(); if (ib0 && ib0.target) ib0.target({}).then(function (tg) { if (tg && tg.ch) { sampleName = tg.ch.name; later(); } }).catch(function () { /* 略過 */ }); } catch (e) { /* 略過 */ }
  window.__dv = { open: openPanel, close: closePanel, Pn: Pn };   // 測試用
  render();
})();
