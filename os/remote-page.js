/* 「WARMTH Remote」面板（TA 與手機頁的第一個分頁）：她真的這台裝置
   資料與執行都在外殼的 yw-phone-tools.js（top.YWPhoneTools）；這裡只顯示與操作。單獨打開這一頁（不在外殼裡）時，自己載入同一份程式。
   照實寫：這台是什麼、每個工具現在可用／要先授權／這台做不到與原因；快速控制只有真的做得到才能按；
   沒有示範模式、沒有假的手機預覽。做不到的地方寫清楚要裝 App 版，或 iPhone 上怎麼用「捷徑」做。 */
(function () {
  'use strict';
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var TOP = (function () { try { return window.top && window.top.document ? window.top : window; } catch (e) { return window; } })();
  var p2 = function (n) { return ('0' + n).slice(-2); };
  function when(ts) { var d = new Date(ts), now = new Date(); return (d.toDateString() === now.toDateString() ? '' : (d.getMonth() + 1) + '/' + d.getDate() + ' ') + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  var CK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>', XX = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>';
  var IC = {
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.2 3.5h7.6a2.2 2.2 0 0 1 2.2 2.2v12.6a2.2 2.2 0 0 1-2.2 2.2H8.2A2.2 2.2 0 0 1 6 18.3V5.7a2.2 2.2 0 0 1 2.2-2.2zM10.5 6h3M11 18h2"/></svg>',
    globe: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM3.5 12h17M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5s-1.2 6.2-3.6 8.5M12 3.5C9.6 5.8 8.4 8.7 8.4 12s1.2 6.2 3.6 8.5"/></svg>',
    stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM9 9h6v6H9z"/></svg>',
    screen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 5.5h15v10h-15zM9 19.5h6M12 15.5v4"/></svg>',
    torch: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3.5h8v3l-2 3.2v10.8h-4V9.7L8 6.5zM8 6.5h8M12 12.5v2"/></svg>',
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.5 6v12L9 12zM6.5 6v12"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 6v12M15.5 6v12"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6v12L15 12zM17.5 6v12"/></svg>',
    vol: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 9.5h3l4-3.5v12l-4-3.5h-3zM15 9.2a4 4 0 0 1 0 5.6M17.6 6.8a7.5 7.5 0 0 1 0 10.4"/></svg>',
  };
  var STATE = { ready: ['可用', 'ok'], needs: ['需要授權', 'need'], no: ['這台做不到', 'no'] };
  var TASK_STATE = { running: '進行中', done: '做完了', stopped: '已停止', halted: '交給妳了', max: '到步數上限', timeout: '太久，已停' };
  var STEP_STATE = { checking: '檢查中', confirm: '等妳確認', running: '執行中', ok: '成功', fail: '沒成功', denied: '擋下', declined: '妳說不用', halt: '交給妳', stopped: '已停止' };
  var OSNAME = { ios: 'iPhone', android: 'Android', desktop: '電腦', harmony: '鴻蒙' };
  var BR = { safari: 'Safari', chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox', samsung: '三星網際網路', huawei: '華為瀏覽器', xiaomi: '小米瀏覽器', other: '瀏覽器' };

  var el = null, opts = {}, T = null, off = null, loading = null, st = {}, flash = '', flashT = 0, openRecipe = '';

  function tools() { try { if (TOP.YWPhoneTools) return TOP.YWPhoneTools; } catch (e) { /* 略過 */ } return window.YWPhoneTools || null; }
  function hostWin() { try { return TOP.YWPhoneTools ? TOP : window; } catch (e) { return window; } }
  function loadScript(src) { return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
  /** 不在外殼裡（單獨打開這一頁）：載入同一份偵測與工具程式，在這個分頁裡用 */
  function ensure() {
    if (tools()) return Promise.resolve(tools());
    if (loading) return loading;
    var chain = Promise.resolve();
    (window.YWDevice ? [] : ['../yw-device.js', '../yw-device-web.js']).concat(['../yw-phone-tools.js']).forEach(function (src) { chain = chain.then(function () { return loadScript(src); }); });
    loading = chain.then(function () { return tools(); }, function () { return null; });
    return loading;
  }
  function toast(t) { if (opts.toast) opts.toast(t); }
  function say(t) { flash = t; clearTimeout(flashT); flashT = setTimeout(function () { flash = ''; var f = el && el.querySelector('[data-rm-flash]'); if (f) f.textContent = ''; }, 9000); var f2 = el && el.querySelector('[data-rm-flash]'); if (f2) f2.textContent = t; }
  function sec(t, id) { return '<h3 class="sec"' + (id ? ' id="' + id + '"' : '') + '>' + esc(t) + '<b></b></h3>'; }
  function chip(s) { var x = STATE[s.state] || STATE.no; return '<span class="rm-chip ' + x[1] + '">' + x[0] + '</span>'; }
  function deviceLine(d) {
    var kind = d.os === 'ios' ? (d.device === 'tablet' ? 'iPad' : 'iPhone') : (OSNAME[d.os] || d.os);
    var ver = d.osVersion ? ' ' + (d.os === 'ios' ? 'iOS ' : d.os === 'android' ? '' : '') + d.osVersion : '';
    var how = d.native ? '餘溫 App 版' : d.standalone ? '加入主畫面的網頁版' : (BR[d.browser] || '瀏覽器') + ' 網頁版';
    return kind + ver + '・' + how;
  }
  function screenLive() { try { var S = hostWin().YWScreen; return !!(S && S.status && S.status.mode === 'live'); } catch (e) { return false; } }

  function link() { return opts.agent && opts.agent()?.link; }
  var offLink, pairing = false;
  function pairPanel() {
    var R = link();
    if (!R) return '<p class="note">從餘溫主畫面的設定開啟這一頁，就能配對另一台裝置。</p>';
    var s = R.state(), chars = (opts.chars && opts.chars()) || [];
    var button = function (k, name) { return '<button class="btn" type="button" data-rm="link-' + k + '">' + name + '</button>'; };
    var h = '<section class="rm-pair gc" aria-label="跨裝置配對"><h3>電腦與手機<span>' + (s.phase === 'active' ? '已配對' : '跨裝置') + '</span></h3>';
    if (s.phase === 'idle') {
      h += '<p>兩邊登入同一帳號與身分，保持餘溫在前景。在要執行動作的裝置取得配對碼，再用聊天的裝置連線。</p>';
      if (s.message) h += '<p role="status">' + esc(s.message) + '</p>';
      if (!pairing) h += '<div>' + button('receive', '在這台接收') + button('input', '連接另一台') + '</div>';
      else {
        if (chars.length) h += '<label>這次允許哪位角色提出請求<select data-peer-person><option value="">選擇角色</option>' +
          chars.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('') +
          '</select></label><label>另一台裝置顯示的配對碼<input data-peer-code type="text" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="characters" placeholder="26 碼英數字" maxlength="40"></label>';
        else h += '<p>請先新增聊天角色。</p>';
        h += '<div>' + button('back', '取消') + (chars.length ? button('join', '使用此角色配對') : '') + '</div>';
      }
    } else {
      if (s.phase === 'opening' || s.phase === 'joining') h += '<p role="status">' + (s.phase === 'opening' ? '正在確認登入和連線…' : '等待另一台裝置回應。若超過一分鐘，請核對配對碼和登入身分。') + '</p>';
      if (s.phase === 'waiting') h += '<p>在聊天裝置選「連接另一台」，輸入下方配對碼。請勿傳給別人或貼進聊天。</p><code data-peer-secret>' +
        esc(s.code.match(/.{1,5}/g).join(' ')) + '</code><p>配對碼到 ' + esc(when(s.deadline)) + ' 失效。</p>';
      if (s.phase === 'review' || s.phase === 'confirming') h += '<p>另一台裝置是 ' + esc(s.peer) + '，角色是「' + esc(s.actor) +
        '」。請核對兩邊的確認碼。</p><code data-peer-check>' + esc(s.check) + '</code><p>' +
        (s.phase === 'review' ? '只接受這位角色的請求。每個動作仍需在這台裝置按「允許一次」。' : '確認碼相同時，請在接收端同意配對。') + '</p>';
      if (s.phase === 'active') {
        h += '<p><b>' + esc(s.actor) + '</b>' + (s.side === 'sender' ? ' 可以向另一台' + esc(s.peer) + '提出請求。回到私聊，試試「請在另一台裝置開始 10 分鐘計時」。' :
          ' 可以從' + esc(s.peer) + '提出請求。你會先看到完整內容。') + '</p><p>' + esc(s.tools.join('、') || '目前沒有可用工具') +
          '</p><p role="status">' + (s.busy ? '正在處理請求 · ' : '') + '剩 ' + s.remaining + ' 次 · 到 ' + esc(when(s.deadline)) + ' 自動中斷</p>';
      }
      h += '<div>' + button('close', s.phase === 'review' ? '拒絕' : '中斷配對') + (s.phase === 'review' ? button('accept', '確認碼相同，配對') : '') + '</div>';
    }
    return h + '<small>限一位角色，15 分鐘內最多 8 次。每次兩端都要確認。內容經加密轉送，關閉餘溫即中斷。</small></section>';
  }

  function render() {
    if (!el) return;
    T = tools();
    if (!T) { el.innerHTML = '<div class="gc empty" style="margin-top:40px">WARMTH Remote 載入不了。請從餘溫主畫面的設定打開這一頁。</div>'; return; }
    var d = T.device, list = T.list, h = '';
    list.forEach(function (t) { st[t.id] = T.status(t.id); });
    var ready = list.filter(function (t) { return st[t.id].state === 'ready' && t.id !== 'task.stop'; });
    var needs = list.filter(function (t) { return st[t.id].state === 'needs'; });
    var nope = list.filter(function (t) { return st[t.id].state === 'no'; });
    var byApp = nope.filter(function (t) { return !d.native && (t.nativeOn || []).indexOf(d.os) >= 0; });
    var byCut = list.filter(function (t) { return st[t.id].recipe && st[t.id].via !== 'shortcut'; });
    var names = function (a) { return a.map(function (t) { return t.name; }).join('、'); };

    // 這台裝置
    h += '<section class="rm-hero"><h2>WARMTH Remote</h2>' +
      '<div class="rm-dev"><span class="rm-devic">' + (d.native || d.os === 'ios' || d.os === 'android' ? IC.phone : IC.globe) + '</span><span class="rm-devt"><b>' + esc(deviceLine(d)) + '</b>' +
      '<small><i class="rm-dot' + (d.native && !d.nativeReady ? ' off' : '') + '"></i>' + (d.native ? (d.nativeReady ? '已接上這台裝置的原生功能' : esc(d.nativeError || '正在接上原生功能…')) : '就是妳現在手上這一台・' + (d.online ? '有網路' : '沒有網路')) + '</small></span></div>';
    if (!T.stopped) h += pairPanel();
    if (T.awake) h += '<button type="button" class="btn" data-rm="wake-end">結束螢幕常亮</button>';
    h += '<p class="rm-say">這台裝置的角色權限獨立設定。' +
      '<button type="button" class="rm-link" data-rm="goto" data-v="rm-grants">選擇角色</button> · <button type="button" class="rm-link" data-rm="goto" data-v="rm-tools">管理工具</button></p>';
    if (!d.native) {
      h += '<p class="rm-say">現在使用<b>瀏覽器</b>。可以請角色下載一份讀書清單，或複製一段文字。支援項目依這台裝置的瀏覽器而定。</p>';
      h += '<ul class="rm-can">' +
        '<li class="ok"><b>不用安裝，現在就能用（' + ready.length + ' 項）</b><span>' + esc(names(ready) || '—') + '</span></li>' +
        (needs.length ? '<li class="need"><b>要先授權或設定（' + needs.length + ' 項）</b><span>' + esc(names(needs)) + '</span></li>' : '') +
        (byApp.length ? '<li class="app"><b>要裝' + (d.os === 'ios' ? ' iPhone／iPad 的' : d.os === 'android' ? ' Android 的' : '') + ' App 版才行（' + byApp.length + ' 項）</b><span>' + esc(names(byApp)) + '</span></li>' : '') +
        (byCut.length ? '<li class="cut"><b>可以用「捷徑」做（' + byCut.length + ' 項）</b><span>' + esc(names(byCut)) + '・<button type="button" class="rm-link" data-rm="goto" data-v="rm-cut">看步驟</button></span></li>' : '') +
        '</ul>';
      if (d.os === 'ios') h += '<p class="rm-install"><a class="btn" href="../ios/" target="_blank" rel="noopener">怎麼裝 iPhone／iPad 的 App 版</a><small>App 版不在 App Store：要用妳自己的 Apple ID 重新簽名才能裝（步驟在這一頁）。</small></p>';
      else if (d.os === 'android') h += '<p class="rm-install"><a class="btn" href="../android/" target="_blank" rel="noopener">怎麼裝 Android 的 App 版</a></p>';
      else h += '<p class="rm-install"><a class="btn" href="../ios/" target="_blank" rel="noopener">iPhone／iPad 的 App 版</a><a class="btn" href="../android/" target="_blank" rel="noopener">Android 的 App 版</a></p>';
    } else {
      h += '<p class="rm-say">這是 <b>App 版</b>：用' + (d.os === 'ios' ? ' iPhone 開放給 App 的功能' : ' Android 的正式權限') + '真的去做。' + (d.os === 'ios' ? 'iPhone 不讓任何 App 替妳在別的 App 裡點按、改系統音量或設「時鐘」的鬧鐘——那幾項可以用「捷徑」做。' : '這一版不替妳在別的 App 裡點按、打字。') + '</p>';
    }
    h += '</section>';

    // 停止
    if (T.stopped) h += '<div class="rm-stopped" role="status"><span>' + IC.stop + '</span><p><b>已停止所有操作</b>TA 的動作現在全部擋下。妳自己按下面的快速控制不受影響。</p><button type="button" class="btn" data-rm="resume">恢復</button></div>';
    else h += '<button type="button" class="rm-stop" data-rm="stop">' + IC.stop + '<span><b>停止所有操作</b><small>立刻中止 TA 正在做的事，之後的動作全部擋下，直到妳按恢復</small></span></button>';

    // 現在在做的事
    var tk = T.task;
    h += sec('現在在做的事');
    if (!tk) h += '<div class="gc empty">現在沒有進行中的操作。TA 提出動作時，這裡會一步一步列出來。</div>';
    else {
      h += '<div class="gc rm-task"><div class="rm-th"><b>' + esc(tk.byName || 'TA') + '</b><span class="rm-ts ' + esc(tk.state) + '">' + esc(TASK_STATE[tk.state] || tk.state) + '</span><em>第 ' + tk.steps.length + '／' + tk.max + ' 步</em></div>' +
        '<i class="rm-bar" aria-hidden="true"><b style="width:' + Math.round(tk.steps.length / tk.max * 100) + '%"></b></i><ol>' +
        tk.steps.map(function (s) { return '<li class="' + esc(s.state) + '"><b>' + esc(s.line) + '</b><span>' + esc(STEP_STATE[s.state] || s.state) + (s.text ? '：' + esc(s.text) : '') + '</span></li>'; }).join('') + '</ol>' +
        (tk.state !== 'running' && tk.reason ? '<p class="rm-tr">' + esc(tk.reason) + '</p>' : tk.waiting ? '<p class="rm-tr">結果已經交給 ' + esc(tk.byName || 'TA') + '，等 TA 決定下一步。</p>' : '') + '</div>';
    }

    // 快速控制
    h += sec('快速控制');
    h += '<p class="note" style="margin:-2px 6px 10px">這裡是妳自己按的，不用再確認；一樣回真的結果、記進紀錄。按不了的寫了原因。</p>';
    var q = function (id) { return st[id] || { state: 'no', reason: '' }; };
    var can = function (id) { var s = q(id); return s.state === 'ready' || (s.state === 'needs' && s.tryable); };
    var why = function (id) { var s = q(id); return s.state === 'ready' ? '' : s.reason; };
    var live = screenLive(), scr = q('screen.analyze');
    h += '<div class="gc rm-quick">';
    h += '<div class="rm-q"><span class="rm-qi">' + IC.screen + '</span><span class="rm-qt"><b>螢幕分享</b><small>' + esc(scr.state === 'ready' ? (live ? 'TA 正在看（畫面上一直有停止鍵）' : scr.reason) : scr.reason) + '</small></span>' +
      (live ? '<button type="button" class="btn" data-rm="scr-stop">停止</button>' : '<button type="button" class="btn" data-rm="scr-open"' + (scr.state === 'ready' ? '' : ' disabled') + '>打開</button>') + '</div>';
    var fl = q('system.flashlight');
    h += '<div class="rm-q"><span class="rm-qi">' + IC.torch + '</span><span class="rm-qt"><b>手電筒</b><small>' + esc(fl.via === 'shortcut' ? fl.reason : why('system.flashlight') || '直接開關') + (fl.recipe && fl.via !== 'shortcut' ? ' <button type="button" class="rm-link" data-rm="goto" data-v="rm-cut">用捷徑做</button>' : '') + '</small></span>' +
      (fl.via === 'shortcut' ? '<button type="button" class="btn" data-rm="run" data-tool="system.flashlight" data-on="開">切換</button>'
        : '<span class="rm-two"><button type="button" class="btn" data-rm="run" data-tool="system.flashlight" data-on="開"' + (can('system.flashlight') ? '' : ' disabled') + '>開</button><button type="button" class="btn" data-rm="run" data-tool="system.flashlight" data-on="關"' + (can('system.flashlight') ? '' : ' disabled') + '>關</button></span>') + '</div>';
    var md = q('media.play');
    h += '<div class="rm-q"><span class="rm-qi">' + IC.play + '</span><span class="rm-qt"><b>音樂</b><small>' + esc(md.reason || '') + '</small></span><span class="rm-two m">' +
      [['media.previous', IC.prev, '上一首'], ['media.play', IC.play, '播放'], ['media.pause', IC.pause, '暫停'], ['media.next', IC.next, '下一首']].map(function (x) { return '<button type="button" class="btn ic" data-rm="run" data-tool="' + x[0] + '" aria-label="' + x[2] + '"' + (can(x[0]) ? '' : ' disabled') + '>' + x[1] + '</button>'; }).join('') + '</span></div>';
    var vo = q('media.setVolume');
    h += '<div class="rm-q col"><span class="rm-qi">' + IC.vol + '</span><span class="rm-qt"><b>媒體音量</b><small>' + esc(vo.reason || '') + (vo.recipe && vo.via !== 'shortcut' ? ' <button type="button" class="rm-link" data-rm="goto" data-v="rm-cut">用捷徑做</button>' : '') + '</small></span>' +
      '<label class="rm-vol"><span class="sr">媒體音量</span><input type="range" min="0" max="100" step="5" value="50" data-rm-vol' + (can('media.setVolume') ? '' : ' disabled') + '><output>50%</output></label></div>';
    h += '</div><p class="rm-flash" data-rm-flash role="status" aria-live="polite">' + esc(flash) + '</p>';

    // 角色授權
    h += sec('誰可以操作這台裝置', 'rm-grants');
    var ag = opts.agent && opts.agent(), chars = (opts.chars && opts.chars()) || [];
    if (!ag) h += '<div class="gc empty">從餘溫主畫面的設定打開這一頁，才能授權角色。現在這一頁只有妳自己可以操作。</div>';
    else if (!chars.length) h += '<div class="gc empty">還沒有角色。建立角色之後就能在這裡授權。</div>';
    else {
      var S = ag.settings;
      h += '<div class="gc list">' + chars.map(function (c) {
        var on = !!(S.chars[c.id] && S.chars[c.id].device);
        return '<label class="rm-char"><span class="pn"><b>' + esc(c.name) + '</b><small class="' + (on ? 'on' : '') + '">' + (on ? '可以提出動作（每一步照下面的設定問妳）' : '未授權') + '</small></span><input type="checkbox" class="sw" data-rm-char="' + esc(c.id) + '" aria-label="允許 ' + esc(c.name) + ' 操作這台裝置"' + (on ? ' checked' : '') + '></label>';
      }).join('') + '</div>';
      h += '<p class="note">預設全部關閉。打開之後，TA 才會知道這台裝置現在真的能做哪些事；TA 一次只能提一個動作，做完拿到真的結果才決定下一步。碰到付款、驗證碼、密碼、登入、年齡確認、系統安全設定，一律停下來交給妳。</p>';
    }

    // 工具
    h += sec('工具', 'rm-tools');
    T.cats.forEach(function (c) {
      var rows = list.filter(function (t) { return t.cat === c[0]; });
      if (!rows.length) return;
      h += '<h4 class="rm-cat">' + esc(c[1]) + '</h4><div class="gc rm-tools">' + rows.map(function (t) {
        var s = st[t.id], set = T.setting(t.id), lock = t.risk === 'sensitive' || t.gesture;
        return '<div class="rm-tool"><div class="rm-tl"><b>' + esc(t.name) + '</b><code>' + esc(t.id) + '</code>' + chip(s) + '</div>' +
          (s.reason ? '<p>' + esc(s.reason) + '</p>' : '') +
          (t.id === 'task.stop' || s.state === 'no' ? '' : '<div class="rm-set"><span>' + (t.risk === 'read' ? '只讀' : t.risk === 'sensitive' ? '敏感：一定先問妳' : '會動到裝置') + '</span><select data-rm-set="' + esc(t.id) + '" aria-label="' + esc(t.name) + '：TA 提出時">' +
            '<option value="ask"' + (set === 'ask' ? ' selected' : '') + '>每次問我</option>' + (lock ? '' : '<option value="auto"' + (set === 'auto' ? ' selected' : '') + '>直接做</option>') + '<option value="off"' + (set === 'off' ? ' selected' : '') + '>關閉</option></select></div>') + '</div>';
      }).join('') + '</div>';
    });

    // 用捷徑做（iPhone／iPad）
    var cuts = list.filter(function (t) { return st[t.id].recipe; });
    if (cuts.length) {
      h += sec('用「捷徑」做', 'rm-cut');
      h += '<p class="note" style="margin:-2px 6px 10px">iPhone 不讓 App 或網頁做這幾件事，但妳自己建的捷徑可以。照步驟建一次、把開關打開，之後 TA（或上面的快速控制）就會請「捷徑」去做。<b>捷徑做完沒有，餘溫看不到</b>，所以結果會照實寫「看不到」。步驟裡的字以妳手機上的「捷徑」為準，不同 iOS 版本名稱會差一點。</p>';
      h += '<div class="gc rm-cuts">' + cuts.map(function (t) {
        var r = st[t.id].recipe;
        return '<details class="rm-cutd"' + (openRecipe === t.id ? ' open' : '') + ' data-rm-rec="' + esc(t.id) + '"><summary><span><b>' + esc(r.name) + '</b><small>' + esc(r.what) + '</small></span>' + (r.on ? '<span class="rm-chip ok">已建好</span>' : '') + '</summary><ol>' + r.steps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' +
          '<div class="rm-cuta"><a class="btn" href="shortcuts://">打開「捷徑」</a><label class="rm-cuts-sw"><input type="checkbox" class="sw" data-rm-cut="' + esc(t.id) + '"' + (r.on ? ' checked' : '') + '><span>我建好了</span></label></div></details>';
      }).join('') + '</div>';
    }

    // 可以打開的 App
    var D = null; try { D = hostWin().YWDevice; } catch (e) { D = null; }
    var apps = []; try { apps = D ? D.apps.catalog : []; } catch (e2) { apps = []; }
    if (apps.length && st['app.open'].state !== 'no') {
      h += sec('TA 可以提議打開的 App');
      h += '<div class="gc rm-apps">' + apps.map(function (a) { return '<button type="button" data-rm-app="' + esc(a.id) + '" aria-pressed="' + T.apps.allowed(a.id) + '">' + esc(a.name) + '</button>'; }).join('') + '</div>';
      h += '<p class="note">每次都要妳按「打開」才會開；打開之後那個 App 裡的事，餘溫看不到也碰不到。購物類預設不勾。</p>';
    }

    // 紀錄
    var log = T.log;
    h += sec('操作紀錄', 'rm-log');
    h += '<div class="gc plog">' + (log.length ? '<ul>' + log.slice(0, 40).map(function (x) {
      return '<li><time datetime="' + new Date(x.at).toISOString() + '">' + esc(when(x.at)) + '</time><p><b>' + esc(x.byName || 'TA') + '</b> ' + esc(x.line) + (x.text ? '<br><span class="rm-lt">' + esc(x.text) + '</span>' : '') + '</p><span class="st ' + (x.ok ? 'ok' : 'no') + '" aria-label="' + (x.ok ? '完成' : '沒有做成') + '">' + (x.ok ? CK : XX) + '</span></li>';
    }).join('') + '</ul>' : '<p class="empty">還沒有紀錄。</p>') + '</div>';
    if (log.length) h += '<p class="note">紀錄只存在這台裝置，最多 150 筆。</p><button type="button" class="pclear" data-rm="clear">清除紀錄</button>';

    // 這一版不做的
    h += sec('這一版不做的事');
    h += '<div class="gc rm-not"><p>TA 不會替你在其他 App 裡點按、滑動、打字或執行系統指令，也不會自行傳訊息、付款或刪除資料。跨裝置操作不會取得畫面、檔案或剪貼簿原有內容。</p></div>';

    var keep = el.querySelector('[data-rm-vol]'), kv = keep ? keep.value : null, sc = document.getElementById('main'), top0 = sc ? sc.scrollTop : 0;
    var previous = el.querySelector('[data-peer-code]')?.value, selected = el.querySelector('[data-peer-person]')?.value;
    el.innerHTML = h;
    if (previous && el.querySelector('[data-peer-code]')) el.querySelector('[data-peer-code]').value = previous;
    if (selected && el.querySelector('[data-peer-person]')) el.querySelector('[data-peer-person]').value = selected;
    if (kv != null) { var nv = el.querySelector('[data-rm-vol]'); if (nv) { nv.value = kv; nv.nextElementSibling.textContent = kv + '%'; } }
    if (sc) sc.scrollTop = top0;
  }

  function onClick(e) {
    var sm = e.target.closest && e.target.closest('.rm-cutd > summary');
    if (sm) { var dd = sm.parentNode; openRecipe = dd.open ? '' : dd.getAttribute('data-rm-rec'); }
    var t = e.target.closest && e.target.closest('[data-rm],[data-rm-app]');
    if (!t || !el.contains(t) || !T) return;
    var app = t.getAttribute('data-rm-app');
    if (app) { T.apps.set(app, t.getAttribute('aria-pressed') !== 'true'); return; }
    var a = t.getAttribute('data-rm');
    if (a === 'wake-end') { T.run('display.awake', {minutes: 0}).then(function (r) { toast(r.text); }); return; }
    if (a.indexOf('link-') === 0) {
      if (!e.isTrusted || !link()) return;
      if (a === 'link-input' || a === 'link-back') { pairing = a === 'link-input'; render(); }
      if (a === 'link-receive') link().begin();
      if (a === 'link-close') link().close();
      if (a === 'link-accept') link().accept();
      if (a === 'link-join') {
        var id = el.querySelector('[data-peer-person]').value, person = opts.chars().find(function (c) { return c.id === id; });
        var code = el.querySelector('[data-peer-code]').value;
        if (!person || code.replace(/[\s-]/g, '').length !== 26) { toast('請選擇角色並填入完整的配對碼'); return; }
        pairing = false;
        link().begin(code, person);
      }
      return;
    }
    if (a === 'stop') { T.stopAll('妳按了停止'); toast('已停止所有操作'); return; }
    if (a === 'resume') { T.resume(); toast('已恢復'); return; }
    if (a === 'clear') { if (window.confirm('要清除操作紀錄嗎？')) { T.clearLog(); toast('已清除紀錄'); } return; }
    if (a === 'goto') { var g = document.getElementById(t.getAttribute('data-v')), sc = document.getElementById('main'); if (g && sc) sc.scrollTop = g.offsetTop - 70; return; }
    if (a === 'scr-open' || a === 'scr-stop') {
      var D = null; try { D = hostWin().YWDevice; } catch (er) { D = null; }
      if (!D) return;
      (a === 'scr-open' ? D.screenSense.openPanel({}) : D.screenSense.stop('user')).then(function (r) { if (r && r.ok === false) say(r.text || '沒有成功'); render(); });
      return;
    }
    if (a === 'run') {
      var id = t.getAttribute('data-tool'), p = {};
      if (t.hasAttribute('data-on')) p.on = t.getAttribute('data-on');
      t.disabled = true;
      T.run(id, p).then(function (r) { say((r.ok ? '' : '沒有做成：') + (r.text || '')); render(); });
    }
  }
  function onChange(e) {
    var s = e.target;
    if (!el.contains(s) || !T) return;
    if (s.matches('[data-rm-vol]')) { T.run('media.setVolume', { level: s.value }).then(function (r) { say((r.ok ? '' : '沒有做成：') + (r.text || '')); }); return; }
    if (s.matches('[data-rm-set]')) { T.setTool(s.getAttribute('data-rm-set'), s.value); return; }
    if (s.matches('[data-rm-cut]')) { openRecipe = s.getAttribute('data-rm-cut'); T.shortcuts.set(openRecipe, s.checked); toast(s.checked ? '好，之後會請「捷徑」去做' : '已關閉'); return; }
    if (s.matches('[data-rm-char]')) { var ag = opts.agent && opts.agent(); if (ag) { var ok = ag.setPerm(s.getAttribute('data-rm-char'), 'device', s.checked); toast(!ok ? '無法儲存權限，請確認登入與儲存空間' : s.checked ? '已允許操作這台裝置' : '已關閉'); render(); } }
  }
  function onInput(e) { var s = e.target; if (s.matches && s.matches('[data-rm-vol]')) s.nextElementSibling.textContent = s.value + '%'; }

  function unmount() {
    if (offLink) { offLink(); offLink = null; }
    pairing = false;
    if (off) { try { off(); } catch (e) { /* 略過 */ } off = null; }
    if (el) { el.removeEventListener('click', onClick); el.removeEventListener('change', onChange); el.removeEventListener('input', onInput); }
    el = null;
  }
  /** mount(容器, { agent()→YWPhoneAgent, chars()→[{id,name}], toast(t) }) */
  function mount(node, o) {
    unmount();
    el = node; opts = o || {};
    el.innerHTML = '<p class="loading" role="status">讀取中…</p>';
    el.addEventListener('click', onClick); el.addEventListener('change', onChange); el.addEventListener('input', onInput);
    ensure().then(function (t) {
      if (el !== node) return;
      render();
      if (!t) return;
      var timer = 0;
      if (link()) offLink = link().on(render);
      off = t.on(function () { clearTimeout(timer); timer = setTimeout(function () { if (el === node) render(); }, 60); });
      t.refresh(true).then(function () { if (el === node) render(); });
    });
  }
  window.addEventListener('pagehide', unmount);
  window.YWRemotePage = { mount: mount, unmount: unmount, render: render };
})();
