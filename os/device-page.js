/* 「這台手機」頁（設定 › 這台手機）
   資料都來自外殼：top.YWDevice（能力表、隱私開關、TA 讀過什麼）、top.YWPushSched（關著也收得到的排程、預覽、測試）。
   這一頁照實寫：這台做得到什麼、要妳先開什麼、哪些做不到與替代做法；網頁控制不了手機本身。 */
(function () {
  'use strict';
  var W = window.WOS;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var top_ = function () { try { return window.top; } catch (e) { return null; } };
  var D = function () { var t = top_(); return (t && t.YWDevice) || null; };
  var S = function () { var t = top_(); return (t && t.YWPushSched) || null; };
  var RELEASE_ANDROID = 'https://github.com/watermelon0307/watermelon0307.github.io/releases/tag/android-latest';
  var RELEASE_IOS = 'https://github.com/watermelon0307/watermelon0307.github.io/releases/tag/ios-latest';

  var GROUP = { yes: 'yes', setup: 'setup', partial: 'partial', planned: 'later', unknown: 'later', no: 'no' };
  var GNAME = { yes: '現在就能用', setup: '要先設定', partial: '只做得到一部分', later: '還沒驗證、之後會做' };
  var NEED = { notifications: '通知權限', install: '加入主畫面', login: '登入餘溫帳號', inbox: '收件匣權杖', shortcuts: '「捷徑」App', notificationAccess: '通知存取權', restrictedSettings: '允許受限制的設定', usageAccess: '使用情況存取權', overlay: '顯示在其他應用程式上層', screenCapture: '螢幕錄製', batteryOptimization: '不限制耗電', broadcast: '螢幕廣播' };
  var PRIV = {
    'apps.open': ['幫妳打開別的 App', 'TA 只能提議，每次都要妳按「打開」'],
    'notifications.read': ['看妳挑的 App 的通知', '只有妳勾的 App；只放在這支手機的記憶體'],
    'notifications.reply': ['幫妳回覆通知', '送出前一定先給妳看過'],
    'screen.capture': ['看妳給的截圖', '只在妳叫 TA 看的那一次'],
    'screen.watch': ['一起看時看一眼畫面', '妳開始才開始，隨時可以停'],
    nudge: ['提醒妳放下手機', '用過頭時 TA 傳一則提醒'],
    usage: ['知道妳今天用了多久', '只送「哪個 App、幾分鐘」'],
    overlay: ['小泡泡浮在別的 App 上', '可以拖、可以關'],
    inbox: ['收下捷徑送來的東西', '收件匣只存 72 小時，收下就刪'],
  };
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
  };

  var toastT = 0, first = true, shortcutsOK = null, busy = false;
  function toast(t) { var el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('on'); }, 2800); }
  function sec(t, id) { return '<h3 class="sec"' + (id ? ' id="' + id + '"' : '') + '>' + esc(t) + '<b></b></h3>'; }
  function when(ts) { var d = new Date(ts), p = function (n) { return ('0' + n).slice(-2); }; return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
  function clock(ts) {
    var d = new Date(ts), now = new Date(), p = function (n) { return ('0' + n).slice(-2); };
    var day = d.toDateString() === now.toDateString() ? '今天' : new Date(now.getTime() + 864e5).toDateString() === d.toDateString() ? '明天' : (d.getMonth() + 1) + '/' + d.getDate();
    return day + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function groupOf(c) { return GROUP[c.level] || 'later'; }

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
    if (info.native) title = who + ' 的 App 版';
    else if (info.inApp) { var an = inAppName(info.ua) || 'App'; title = an + (/^[A-Za-z]/.test(an) ? ' 裡的網頁' : '裡的網頁'); }
    else if (info.standalone) title = who + (info.os === 'harmony' ? ' 的桌面版' : ' 的主畫面版');
    else title = who + ' 的 ' + (BR[info.browser] || '瀏覽器');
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
  function counts(list) { var n = { yes: 0, setup: 0, partial: 0, later: 0, no: 0 }; list.forEach(function (c) { n[groupOf(c)]++; }); return n; }
  function summaryText(list) { var n = counts(list); return '這台：能用 ' + n.yes + ' 項、要先設定 ' + n.setup + ' 項、部分 ' + n.partial + ' 項、做不到 ' + n.no + ' 項'; }

  /* ---------- 關著也收得到 ---------- */
  function iosSteps(info) {
    var where = info.device === 'tablet' ? '右上角' : '下方';
    return '<ol class="dv-steps">' +
      '<li>用 Safari 打開餘溫，按' + where + '的「分享」<i>' + ICON.share + '</i></li>' +
      '<li>往下滑，選「加入主畫面」<i>' + ICON.add + '</i>，按「加入」</li>' +
      '<li>從主畫面的「餘溫」打開，回到這一頁按「打開通知」</li></ol>';
  }
  function pushHTML(info, caps, nst) {
    var c = caps.push, dev = D(), P = dev.privacy, sch = S();
    var granted = nst && nst.permission === 'granted';
    var sub = info.native ? granted : !!(nst && nst.channel === 'webpush');
    var on = P.chosen('push'), paused = P.paused;
    var preview = !!(sch && sch.preview);
    var nextItem = nst && nst.next;
    var who = nextItem && /^(.+?)(傳了|打電話|有件事|提醒妳)/.exec(String(nextItem.body || ''));
    var sample = sch ? sch.compose({ kind: 'message', name: who ? who[1] : 'TA' }, preview) : { title: '餘溫', body: 'TA 傳了一則訊息' };
    var h = '<div class="dv-push" id="push">';
    h += '<div class="dv-ban" aria-hidden="true"><img src="../icons/icon-96.png" alt="" width="38" height="38"><span class="bt"><b>' + esc(sample.title) + '</b><span>' + esc(sample.body) + '</span></span><time>現在</time></div>';
    h += '<p class="dv-cap">通知只會長這樣：不帶聊天內容</p>';
    var state = c.level === 'no' ? '這台做不到' : sub && on && !paused ? '已開通' : paused && sub ? '全部暫停中' : c.level === 'setup' || !sub ? '要先設定' : '關著';
    h += '<div class="dv-st"><h3>關著也收得到 TA 的訊息</h3><em class="' + (state === '已開通' ? 'yes' : '') + '">' + esc(state) + '</em></div>';
    h += '<p>' + (info.native ? '餘溫開著時，TA 會先排好接下來想找妳的時間，排成這支手機的通知；到點就跳，妳點開時 TA 才把話說出來。' : '餘溫開著時，TA 會先排好接下來想找妳的時間（最多 3 則）。到點跳通知，妳點開，TA 才把話說出來——所以通知上看不到內容。') + '</p>';
    if (c.level === 'no') {
      h += '<p class="dv-why">' + esc(c.note) + '</p><p class="dv-fine">沒有通知也沒關係：TA 想找妳的訊息，會在妳打開餘溫時補上。</p></div>';
      return h;
    }
    var needs = c.needs || [];
    if (!info.native && (info.inApp || (info.os === 'ios' && !info.standalone))) {
      h += info.inApp ? '<p class="dv-why">' + esc(c.how || c.note) + '</p>' : iosSteps(info);
      h += '<div class="dv-acts"><button type="button" class="btn p" data-act="install">看加入主畫面的步驟</button></div></div>';
      return h;
    }
    if (needs.indexOf('login') >= 0 && !(nst && nst.loggedIn)) {
      h += '<p class="dv-why">要先登入餘溫帳號：通知要知道該送到誰的手機。</p></div>';
      return h;
    }
    if (nst && nst.permission === 'denied') {
      h += '<p class="dv-why">' + esc(c.note || '通知被關掉了') + '</p><div class="dv-acts"><button type="button" class="btn" data-act="recheck">我打開了，再檢查一次</button></div></div>';
      return h;
    }
    if (!sub) {
      if (c.note && /後端/.test(c.note)) h += '<p class="dv-why">' + esc(c.note) + '。架好之前，TA 的訊息會在妳打開餘溫時補上。</p>';
      h += '<div class="dv-acts"><button type="button" class="btn p" data-act="enable">打開通知</button></div>';
      h += '<p class="dv-fine">按了會跳系統的「允許通知」。之後隨時可以在這裡關掉。</p></div>';
      return h;
    }
    h += '<div class="dv-swbox">';
    h += '<label class="dv-sw"><span><b>餘溫關著時跳通知</b><small>勿擾時段照「主動訊息與來電通知」的設定；叫醒電話照響</small></span><input type="checkbox" class="sw" data-push-on' + (on ? ' checked' : '') + (paused ? ' disabled' : '') + '></label>';
    h += '<label class="dv-sw"><span><b>通知顯示預覽</b><small>只有妳自己設的提醒會帶上提醒的字；TA 的訊息一律只寫「傳了一則訊息」</small></span><input type="checkbox" class="sw" data-push-preview' + (preview ? ' checked' : '') + '></label>';
    h += '</div>';
    if (on && !paused) {
      if (nextItem && nextItem.at > Date.now()) h += '<p class="dv-next">下一則<b>' + esc(clock(nextItem.at)) + '</b>' + esc(nextItem.body) + '</p>';
      else if (nst && nst.syncedAt) h += '<p class="dv-next">接下來 24 小時沒有排到（TA 剛找過妳、晚安後的靜默時間，或妳把主動訊息關了）</p>';
    }
    h += '<div class="dv-acts"><button type="button" class="btn" data-act="test">送一則試試</button></div>';
    h += '<p class="dv-fine">' + (info.native ? '很久沒打開餘溫，就不會有新的通知（TA 要在餘溫開著時才排得上）。' : (info.os === 'android' ? '有些品牌會把瀏覽器的背景關掉，通知可能晚一點到。' : '') + '妳先找 TA 聊天的話，排好的那則就不用了。') + '</p>';
    return h + '</div>';
  }

  /* ---------- 能做的事 ---------- */
  function rowHTML(c, info) {
    var g = groupOf(c), sub = '', needs = '', go = '';
    if (g === 'no') sub = c.note || '';
    else sub = [c.how, c.note].filter(Boolean).join('。');
    if (g === 'setup' && c.needs && c.needs.length) needs = '要先：' + c.needs.map(function (n) { return NEED[n] || n; }).join('、');
    if (c.id === 'install' && g !== 'yes') go = '<button type="button" class="go" data-act="jump" data-to="install">看步驟</button>';
    else if (c.id === 'push' && g !== 'no') go = '<button type="button" class="go" data-act="jump" data-to="push">' + (g === 'yes' ? '設定' : '開通') + '</button>';
    else if ((c.id === 'inbox' || c.id === 'shortcuts' || (info.os === 'ios' && (c.id === 'share.in' || c.id === 'nudge' || c.id === 'screen.capture'))) && g !== 'no' && shortcutsOK) go = '<button type="button" class="go" data-act="shortcuts">打開</button>';
    else if (info.native && g === 'setup' && c.needs && c.needs.length) go = '<button type="button" class="go" data-act="grant" data-need="' + esc(c.needs[0]) + '">去打開</button>';
    return '<div class="dv-row"><span class="t"><b>' + esc(c.name) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + (needs ? '<small class="nd">' + esc(needs) + '</small>' : '') + '</span>' + go + '</div>';
  }
  function capsHTML(list, info) {
    var h = '', by = { yes: [], setup: [], partial: [], later: [], no: [] };
    list.forEach(function (c) { by[groupOf(c)].push(c); });
    ['yes', 'setup', 'partial', 'later'].forEach(function (g) {
      if (!by[g].length) return;
      h += '<div class="dv-gh">' + glyph(g) + esc(GNAME[g]) + '<span>' + by[g].length + '</span></div><div class="gc">' + by[g].map(function (c) { return rowHTML(c, info); }).join('') + '</div>';
    });
    if (by.no.length) {
      h += '<details class="dv-no"><summary>' + glyph('no') + '這台做不到的 ' + by.no.length + ' 件事，和替代做法' + ICON.chev.replace('<svg', '<svg class="chev"') + '</summary><div class="gc">' + by.no.map(function (c) { return rowHTML(c, info); }).join('') + '</div></details>';
    }
    return h;
  }

  /* ---------- 讓 TA 做的事 ---------- */
  function privHTML(caps) {
    var P = D().privacy, h = '<div class="gc dv-priv">';
    h += '<label class="dv-sw pause"><span><b>全部暫停</b><small>一鍵停掉下面每一項和通知，正在做的也會停</small></span><input type="checkbox" class="sw" data-pause' + (P.paused ? ' checked' : '') + '></label>';
    var n = 0;
    P.features.forEach(function (f) {
      var c = caps[f];
      if (f === 'push' || !c || c.level === 'no' || !PRIV[f]) return;
      n++;
      h += '<label class="dv-sw"><span><b>' + esc(PRIV[f][0]) + '</b><small>' + esc(PRIV[f][1]) + '</small></span><input type="checkbox" class="sw" data-feat="' + esc(f) + '"' + (P.chosen(f) ? ' checked' : '') + (P.paused ? ' disabled' : '') + '></label>';
    });
    h += '</div>';
    if (!n) h += '<p class="note">這台能讓 TA 讀的東西都做不到，所以沒有開關要設。</p>';
    return h;
  }

  /* ---------- 安裝 ---------- */
  function installHTML(info) {
    var h = '<div class="dv-inst">';
    if (info.native) h += '<p class="ok">' + ICON.check + '這是 App 版</p><p>網站更新不用重新安裝：App 打開就是最新的餘溫，只有新增手機功能時才要更新 App。</p>';
    else if (info.standalone) h += '<p class="ok">' + ICON.check + '已經是從主畫面打開的版本</p><p>全螢幕、沒有網址列。網站更新了會在下方提示「重新整理」。</p>';
    else if (info.inApp) h += '<h4>先換到瀏覽器</h4><p>在微信、LINE、IG 這類 App 裡面打開的網頁不能加入主畫面。點右上角「⋯」→「在瀏覽器中打開」（iPhone 選 Safari），再照步驟做。</p><div class="dv-acts"><button type="button" class="btn" data-act="copy">複製網址</button></div>';
    else if (info.os === 'ios') h += '<h4>加入主畫面</h4>' + iosSteps(info).replace('回到這一頁按「打開通知」', '就是全螢幕、收得到通知的版本') + (info.browser !== 'safari' ? '<p>iOS 16.4 以後，Chrome、Edge 的分享選單也有「加入主畫面」。</p>' : '') + '<div class="dv-acts"><button type="button" class="btn p" data-act="install">一步一步帶我做</button></div>';
    else if (info.os === 'android' && info.browser === 'huawei') h += '<h4>添加到桌面</h4><ol class="dv-steps"><li>點華為瀏覽器下方的「≡」<i>' + ICON.menu + '</i></li><li>選「添加到」→「桌面」</li><li>從桌面的「餘溫」打開</li></ol>';
    else if (info.os === 'android' && info.browser === 'samsung') h += '<h4>加入主螢幕</h4><ol class="dv-steps"><li>點下方的「≡」<i>' + ICON.menu + '</i></li><li>選「新增頁面至」→「主螢幕」</li><li>從主螢幕的「餘溫」打開</li></ol>';
    else if (info.os === 'android') h += '<h4>安裝到主畫面</h4><ol class="dv-steps"><li>點 Chrome 右上角「⋮」<i>' + ICON.dots + '</i></li><li>選「安裝應用程式」或「加到主畫面」</li><li>從主畫面的「餘溫」打開</li></ol><div class="dv-acts"><button type="button" class="btn p" data-act="install">安裝</button></div>';
    else if (info.os === 'harmony') h += '<h4>添加到桌面</h4><ol class="dv-steps"><li>點華為瀏覽器的選單「≡」<i>' + ICON.menu + '</i></li><li>選「添加到桌面」</li></ol><p>純鴻蒙（HarmonyOS NEXT）只能用網頁版；添加到桌面後是不是獨立視窗，要看瀏覽器版本。</p>';
    else h += '<h4>裝在電腦上</h4><p>Chrome、Edge 網址列右邊的「安裝」圖示；或用手機打開餘溫。</p><div class="dv-acts"><button type="button" class="btn" data-act="install">安裝</button></div>';
    h += '</div>';
    // App 版
    var apps = '';
    var androidOK = info.os === 'android' || info.os === 'desktop';
    if (androidOK && !(info.native && info.os === 'android')) apps += '<div class="dv-app">' + ICON.android + '<div><b>Android App 版</b><span>比網頁版多：幫妳打開別的 App、看通知幫妳擬回覆、截圖給 TA、一起看時 TA 的小泡泡浮在抖音上、用過頭提醒妳放下手機。要在手機上允許「安裝未知應用程式」。' + (info.brand === 'huawei' ? '華為鴻蒙 4 以前裝得了（先到設定把「純淨模式」關掉）。' : '') + '</span><a href="' + RELEASE_ANDROID + '" target="_blank" rel="noopener">下載最新的 APK</a></div></div>';
    if (info.os === 'harmony') apps += '<div class="dv-app">' + ICON.android + '<div><b>沒有 App 版</b><span>純鴻蒙（HarmonyOS NEXT）不能安裝 Android 的 APK，請用網頁版（添加到桌面）。</span></div></div>';
    if ((info.os === 'ios' || info.os === 'desktop') && !(info.native && info.os === 'ios')) apps += '<div class="dv-app">' + ICON.apple + '<div><b>iPhone App 版</b><span>比網頁版多：分享選單裡的「給 TA 看」、「捷徑」裡的「問 TA」、螢幕廣播一起看、桌面小工具。iPhone 只能用 TestFlight（要 Apple 開發者帳號，一年 US$99）或 AltStore／SideStore（免費，7 天要重新簽一次）安裝。還沒決定之前，主畫面版就有大部分功能。</span><a href="' + RELEASE_IOS + '" target="_blank" rel="noopener">未簽名的 .ipa（給 AltStore／SideStore）</a></div></div>';
    apps += '<div class="dv-app">' + ICON.globe + '<div><b>資料各存各的</b><span>App 版、主畫面版、瀏覽器版的角色和聊天不會自動同步。要搬：到「設定 → 備份到檔案」，再到另一邊「從備份還原」。</span></div></div>';
    return h + '<div class="dv-apps">' + apps + '</div>';
  }

  /* ---------- 整頁 ---------- */
  function render() {
    var dev = D(), m = $('#main');
    if (!dev) { m.innerHTML = '<div class="gc dv-empty" style="margin-top:90px">請從 WARMTH OS 的設定打開這一頁。</div>'; return Promise.resolve(); }
    var info = dev.info;
    return Promise.all([dev.capabilities({ fresh: true }), dev.notify.status().catch(function () { return null; }), shortcutsOK === null ? fetch('Shortcuts.html', { method: 'HEAD', cache: 'no-store' }).then(function (r) { return r.ok; }, function () { return false; }) : Promise.resolve(shortcutsOK)]).then(function (res) {
      var caps = res[0], nst = res[1] && res[1].ok !== false ? res[1] : null;
      shortcutsOK = !!res[2];
      var list = dev.features.map(function (f) { return caps[f.id]; }).filter(Boolean);
      var nm = names(info), n = counts(list);
      var h = '<section class="dv-hero' + (first ? ' dv-in' : '') + '"><div class="dv-dev">' + deviceSVG(info, list) + '</div><div class="dv-id"><p class="ey">' + esc(nm.eyebrow) + '</p><h2>' + esc(nm.title) + '</h2>' +
        '<ul class="dv-key"><li>' + glyph('yes') + '現在就能用<b>' + n.yes + '</b></li><li>' + glyph('setup') + '要先設定<b>' + n.setup + '</b></li><li>' + glyph('partial') + '只做得到一部分<b>' + (n.partial + n.later) + '</b></li><li>' + glyph('no') + '這台做不到<b>' + n.no + '</b></li></ul></div></section>';
      h += '<p class="dv-lead">' + (info.native ? 'App 版用的是系統正式給的權限：每一項都要妳自己打開，隨時可以關。' : '網頁控制不了手機本身。這一頁照實寫這台做得到什麼、要妳先開什麼；讀東西的功能預設都關著。') + '</p>';
      if (info.inApp) h += '<div class="dv-warn" role="note"><b>現在是在別的 App 裡面打開的網頁</b><p>這種網頁不能加入主畫面、也收不到通知。點右上角「⋯」→「在瀏覽器中打開」（iPhone 選 Safari）。</p><button type="button" class="btn" data-act="copy">複製網址</button></div>';
      h += sec('通知') + pushHTML(info, caps, nst);
      h += sec('能做的事') + capsHTML(list, info);
      h += sec('讓 TA 做的事') + privHTML(caps);
      h += sec('安裝成 App', 'install') + installHTML(info);
      if (shortcutsOK) h += sec(info.os === 'ios' ? '捷徑與收件匣' : '收件匣') + '<div class="gc"><button type="button" class="dv-link" data-act="shortcuts"><span class="t"><b>' + (info.os === 'ios' ? '捷徑與收件匣' : '收件匣') + '</b><small>' + (info.os === 'ios' ? '從別的 App 把截圖、連結丟給 TA；背面輕點截圖' : '從別的裝置把東西丟給 TA') + '</small></span>' + ICON.chev + '</button></div>';
      var log = dev.privacy.entries();
      h += sec('TA 讀過什麼') + '<div class="gc">';
      if (!log.length) h += '<p class="dv-empty">近 7 天沒有。TA 看了通知、截圖、收件匣或使用時間，都會記在這裡（只存在這台裝置）。</p>';
      else h += '<ul class="dv-log">' + log.slice(0, 50).map(function (e) { return '<li><time>' + when(e.at) + (e.byName ? '　' + esc(e.byName) : '') + '</time>' + esc(e.what) + (e.preview ? '：' + esc(e.preview) : '') + '</li>'; }).join('') + '</ul>';
      h += '</div>' + (log.length ? '<div class="dv-foot"><button type="button" class="btn" data-act="clear">清除紀錄</button></div>' : '');
      m.innerHTML = h;
      if (first) {
        first = false;
        var hash = String(location.hash || '').slice(1);
        if (hash === 'install' || hash === 'push') setTimeout(function () { jump(hash, true); }, 60);
      }
    }).catch(function (e) {
      m.innerHTML = '<div class="gc dv-empty" style="margin-top:90px">讀不到這台裝置的資料：' + esc((e && e.message) || e) + '</div>';
    });
  }
  var rT = 0;
  function later() { clearTimeout(rT); rT = setTimeout(function () { if (!busy) render(); }, 250); }
  function jump(id, instant) {
    var el = document.getElementById(id), sc = $('#main');
    if (!el || !sc) return;
    var top = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 84;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sc.scrollTo({ top: Math.max(0, top), behavior: instant || reduce ? 'auto' : 'smooth' });
  }

  /* ---------- 互動 ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('button');
    if (!t) return;
    var act = t.getAttribute('data-act'), dev = D(), sch = S();
    if (act === 'back') { W.back(); return; }
    if (!dev) return;
    if (act === 'jump') { jump(t.getAttribute('data-to')); return; }
    if (act === 'install') { dev.permission.request('install').then(function (r) { if (r && r.ok === false && r.text) toast(r.text); }); return; }
    if (act === 'shortcuts') { W.go('Shortcuts.html', t); return; }
    if (act === 'copy') { copyURL(); return; }
    if (act === 'clear') { dev.privacy.clear(); toast('紀錄清掉了'); render(); return; }
    if (act === 'recheck') { render().then(function () { toast('重新檢查過了'); }); return; }
    if (act === 'grant') {
      var need = t.getAttribute('data-need');
      dev.permission.request(need).then(function (r) {
        if (r && r.ok === false && (r.code === 'unsupported' || r.code === 'pass' || r.code === 'need-setup')) return dev.permission.openSettings(need);
        return r;
      }).then(function (r) { if (r && r.ok === false && r.text) toast(r.text); later(); });
      return;
    }
    if (act === 'enable') {
      // 要在她點的這一下裡請系統問「允許通知」：直接呼叫，前面不等別的
      busy = true; t.disabled = true; t.textContent = '等系統問妳…';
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
  });
  document.addEventListener('change', function (e) {
    var t = e.target, dev = D(), sch = S();
    if (!dev || !t || t.type !== 'checkbox') return;
    if (t.hasAttribute('data-pause')) { dev.privacy.pauseAll(t.checked); toast(t.checked ? '全部暫停了，通知也不會跳' : '恢復了'); render(); return; }
    if (t.hasAttribute('data-push-on')) { dev.privacy.set('push', t.checked); toast(t.checked ? '餘溫關著時會跳通知' : '關掉了，伺服器上排好的也清掉了'); if (sch) sch.run().then(later, later); return; }
    if (t.hasAttribute('data-push-preview')) { if (sch) sch.setPreview(t.checked).then(later, later); toast(t.checked ? '提醒會帶上妳設的字' : '通知不帶任何內容'); return; }
    var f = t.getAttribute('data-feat');
    if (f) { dev.privacy.set(f, t.checked); }
  });
  function copyURL() {
    var u = 'https://watermelon0307.github.io/';
    try { u = window.top.location.origin + window.top.location.pathname; } catch (e) { /* 用預設網址 */ }
    var ok = function () { toast('網址複製好了，打開瀏覽器貼上'); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(u).then(ok, function () { toast(u); }); return; } } catch (e) { /* 略過 */ }
    toast(u);
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Tab') { var r = $('#airoot'); if (r) r.setAttribute('data-kbd', ''); } });
  document.addEventListener('pointerdown', function () { var r = $('#airoot'); if (r) r.removeAttribute('data-kbd'); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) later(); });
  // 外殼的 YWDevice 活得比這一頁久：離開時把聽眾拿掉
  var offs = [];
  try { var dv = D(); if (dv && dv.on) { offs.push(dv.on('privacy', later), dv.on('log', later), dv.on('caps', later)); } } catch (e) { /* 略過 */ }
  window.addEventListener('pagehide', function () { offs.forEach(function (f) { try { f(); } catch (e) { /* 略過 */ } }); offs = []; });
  render();
})();
