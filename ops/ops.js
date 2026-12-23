/* 餘溫 WARMTH｜官方營運管理後台 WARMTH ADMIN CONSOLE（/ops/，不在 App 裡、不會被搜尋引擎收錄）
 * 用管理金鑰（Supabase Secrets 的 WARMTH_ADMIN_TOKEN）登入；金鑰只存在這個分頁（sessionStorage），關掉就忘記。
 *
 * 版面 v2（2026-12）：左邊欄 13 個中心（ops-pages.js 的 GROUPS），窄螢幕（iPad 直拿、手機）收成抽屜；網址 #頁面 可以直接打開某一頁。
 *   原本的十個分區照舊在這個檔案，搬到對應的中心：總覽→營運中心／數據總覽、訪客→營運中心／訪客分析、聊天監控→營運中心／即時監控、
 *   試算工具→營運中心／成本分析、帳號與會員→使用者中心／帳號管理、角色審核→角色管理中心、收款與訂單→財務中心／訂單、
 *   贈送、公告→營銷中心、使用者回報→客服中心／問題回報。頁面代號沒變（#home、#visits、#money…），舊的書籤照樣打得開。
 *   新加的頁面在 ops/ops-pages.js（OpsPages）：有後端資料的讀真的資料，還沒接上的照實寫「規劃中」與需要什麼（docs/ops-v2-backend.md）。
 * 原本的十個分區
 *   總覽        今天的重點（完整句子）、等你處理的事（可以點過去）、訪客／收入／帳號的數字（每個都寫單位、期間、跟前一段比）、系統狀態
 *   訪客        ops/visits.js
 *   收款與訂單  等你核對的付款、全部訂單、收款碼、創作者商城（ops/finance.js 的營業總覽與手續費率）
 *   帳號與會員  帳號數、各等級會員、日卡、虹幣；送會員／虹幣／素材
 *   兌換碼      ops/ops-codes.js（OpsCodes）：產生一批兌換碼（紅利＝贈送虹幣），看使用紀錄、整批作廢
 *   贈送        ops/ops-gift.js（OpsGift）：送虹幣、會員、日卡給一位／全部／符合條件的使用者，看發放與領取
 *   使用者回報  錯誤回報與建議（看截圖與診斷資訊、回覆）
 *   聊天監控    ops/ops-monitor.js（OpsMonitor）：最近活躍的對話、安全提醒、被檢舉、存取紀錄（每次查看都留紀錄）
 *   角色審核    ops/ops-lib.js（OpsLib）
 *   好友檢舉    ops/ops-link.js（OpsLink）：真人好友系統的檢舉與帳號限制
 *   論壇審核    ops/ops-forum.js（OpsForum）：ANGEL TALK 玩家論壇被檢舉、審核中、已隱藏的貼文與留言
 *   劇本審核    ops/ops-scr.js（OpsScr）：劇本庫玩家上傳的 AI 互動劇本（審核中、被檢舉、已上架、被退回、已下架）
 *   市場審核    ops/ops-market.js（OpsMarket）：應用市場玩家上傳的 App、主題、狀態欄等（審核中、被檢舉、已上架、被退回、已下架）
 *   公告
 *   試算工具    會員成本試算、創作者商城分潤試算（只在這個分頁算，不連後端）
 *
 * 讀資料一律走 api()：15 秒沒回應就停（不會一直轉），失敗分成「沒設定後端位址／連不上／太久／金鑰不對／後端還沒有這個功能／後端出錯」，
 * 每一種都用 explain() 講是哪一種、接下來做什麼。其他檔案用 window.WarmthOpsUI 取同一套說法。
 * 沒有的數字就寫「讀不到」或「沒辦法比」，不填 0。
 */
(function () {
  'use strict';
  var cfg = window.YOWEN_AUTH_CONFIG || {};
  var BASE = (sessionStorage.getItem('warmth.ops.base') || (cfg.supabaseUrl ? String(cfg.supabaseUrl).replace(/\/+$/, '') + '/functions/v1/llm' : '')).replace(/\/+$/, '');
  var view = document.getElementById('opview'), toastEl = document.getElementById('optoast');
  var TOKEN = sessionStorage.getItem('warmth.ops.token') || '';
  var TIMEOUT = 15000;   // 讀取最多等這麼久（毫秒）
  var P = window.OpsPages;
  var NAV = [];   // [代號, 左邊欄的名字]：全部的頁面，照左邊欄的順序
  P.groups.forEach(function (g) { g.p.forEach(function (x) { NAV.push(x); }); });
  function known(t) { return NAV.some(function (n) { return n[0] === t; }); }
  // 網址的 #頁面：直接用頁面代號；幾個好記的別名也接受
  var ALIAS = { overview: 'home', dashboard: 'home', orders: 'money', accounts: 'people', members: 'people', review: 'lib', monitor: 'chat', notices: 'notice', calc: 'tools' };
  function fromHash() { var h = ''; try { h = decodeURIComponent(String(location.hash || '').replace(/^#\/?/, '')).trim(); } catch (e) { return ''; } if (!h) return ''; h = ALIAS[h] || h; return known(h) ? h : ''; }
  var INTRO = {
    visits: '有多少人打開餘溫、從哪裡來、都看哪幾頁。一位訪客＝一台裝置，跟有沒有註冊帳號無關。',
    money: '使用者付的錢：等你核對的付款、所有訂單、你的收款碼。金額都是人民幣。',
    people: '註冊了多少帳號、有多少付費會員；也可以從這裡送會員、虹幣或素材給某個帳號。',
    feedback: '使用者從 App 的「意見回饋」送來的訊息。回覆之後，對方在「我的回報」看得到。',
    codes: '產生兌換碼：玩家在錢包「兌換碼」輸入就能領紅利（贈送虹幣）。可以一次產生一批一人一個的隨機碼，或自訂一個好記的活動碼。紅利不能提現、不能換成現金。',
    gift: '送虹幣、會員或日卡給使用者。對方下次打開餘溫會看到禮物卡，按「收下」才入帳，每份只能領一次。都是 App 裡的權益，不能換成現金。',
    chat: '使用者跟角色的聊天。為了安全與客服才看；只顯示使用者代號，不顯示信箱或手機。查看要不要留存取紀錄，在「安全與權限 → 操作日誌」切換。',
    lib: '玩家上傳到角色庫的角色。大部分會自動上架；戀愛向、像未成年、二創的要你看過才上架。',
    link: '真人好友、群聊、朋友圈、名片、坑單、提問箱的檢舉。可以移除內容、警告、暫停發言或停用；結果會通知雙方。',
    forum: 'ANGEL TALK 玩家論壇的貼文與留言。被 3 位玩家檢舉的會先自動隱藏；有附圖、有連結的貼文要你看過才公開。',
    scr: '玩家上傳到劇本庫的 AI 互動劇本。每本都要你看過才上架；被 3 位玩家檢舉的會先自動下架。',
    market: '應用市場玩家投稿的 App、主題、狀態欄、桌布、圖示包、聊天氣泡、跑團模組。每件都要你看過才上架；被 3 位玩家檢舉的會先自動下架。',
    notice: '發公告、活動、維護通知。使用者下次登入餘溫時會跳出來。',
    tools: '自己填數字算算看：會員方案划不划算、創作者商城分潤。只在這個畫面計算，不會讀也不會改站上的任何資料。AI 實際花了多少錢：後端還沒有記錄（見數據總覽的「今日 AI 成本」）。'
  };
  var S = { tab: 'home', msub: 'review', tsub: 'member', ost: '', fst: 'new', libn: 0, open: {}, drawer: false };
  try { var keep = sessionStorage.getItem('warmth.ops.tab'); if (keep && known(keep)) S.tab = keep; S.open = JSON.parse(sessionStorage.getItem('warmth.ops.groups') || '{}') || {}; } catch (e) { /* 沒有就從總覽開始 */ }
  if (fromHash()) S.tab = fromHash();
  // 總覽用的四份資料：每份各自記「讀取中／讀到了／失敗的原因」
  var D = { ping: null, stats: src(), visits: src(), lib: src(), paid: src(), at: 0 };
  function src() { return { v: null, err: null, wait: false }; }
  var CH = { alipay: '支付寶', wechat: '微信支付', stripe: '信用卡', tip_alipay: '支付寶打賞', tip_wechat: '微信打賞', manual: '手動', coins: '虹幣' };
  var ST = { pending: '還沒付', review: '等你核對', paid: '已開通', cancelled: '已取消' };
  var FK = { bug: '錯誤', idea: '建議', pay: '付款', other: '其他' };
  var FS = { new: '新的', seen: '已讀', doing: '處理中', done: '已解決', wontfix: '不處理' };
  var TIERS = [['lite', '晨曦'], ['plus', '微光'], ['twilight', '暮光'], ['premium', '星語'], ['pro', '星環'], ['infinity', '無垠']];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nf(n) { return Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  var tT = 0;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 4200); }
  function when(t) { if (!t) return ''; var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function hm(t) { var d = new Date(t); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }

  // ---------- 跟後端要資料：一定會結束（成功、失敗，或 15 秒逾時） ----------
  function fail(kind, msg, status) { var e = new Error(msg || kind); e.kind = kind; e.status = status || 0; return e; }
  // 營運的名字：看對話時寫進存取紀錄（標頭只能放英文字，所以先編碼）；名字只留在這個分頁
  function hdrs() { var h = { 'x-admin-token': TOKEN, 'content-type': 'application/json' }, n = sessionStorage.getItem('warmth.ops.name') || ''; if (n) h['x-admin-name'] = encodeURIComponent(n); return h; }
  function api(path, body) {
    if (!BASE) return Promise.reject(fail('nobase'));
    var ac = typeof AbortController === 'function' ? new AbortController() : null, timed = false;
    var timer = setTimeout(function () { timed = true; if (ac) ac.abort(); }, TIMEOUT);
    var late = new Promise(function (_, rej) { setTimeout(function () { rej(fail('timeout')); }, TIMEOUT + 50); });   // 連中止都不支援的舊瀏覽器也不會一直等
    var req = fetch(BASE + path, { method: body ? 'POST' : 'GET', headers: hdrs(), body: body ? JSON.stringify(body) : undefined, signal: ac ? ac.signal : undefined })
      .then(function (r) {
        return r.json().catch(function () { return null; }).then(function (j) {
          clearTimeout(timer);
          if (timed) throw fail('timeout');
          if (!r.ok) {
            var er = j && j.error, msg = (er && (er.message || (typeof er === 'string' ? er : ''))) || '', code = (j && j.code) || (er && er.code) || '';
            var kind = r.status === 403 ? 'auth' : (r.status === 404 && /沒有這個/.test(msg)) || code === 'not_ready' || code === 'no_tables' || /PGRST20[25]|Could not find the function/.test(msg) ? 'missing' : r.status === 404 && !msg ? 'missing' : r.status >= 500 ? 'server' : 'refused';
            var fe = fail(kind, msg, r.status); fe.body = j; throw fe;
          }
          if (j == null) throw fail('bad', '', r.status);
          return j;
        });
      }, function () { clearTimeout(timer); throw fail(timed ? 'timeout' : 'offline'); });
    return Promise.race([req, late]);
  }
  // 把失敗的原因講成人話：是哪一種、接下來做什麼
  function explain(e) {
    var k = (e && e.kind) || 'server', said = String((e && e.message) || '').replace(/[，,]\s*這句沒有扣點/, '');
    if (said === k) said = '';
    var secs = Math.round(TIMEOUT / 1000);
    var M = {
      nobase: { title: '這個網站還沒設定後端位址', what: '後台不知道要去哪裡拿資料。', next: '到登入畫面打開「進階：後端位址」填上；長期要請工程人員補在網站設定檔（yowen-auth-config.js）裡。', login: true },
      offline: { title: '連不上後端', what: '請求送不出去。可能是這台裝置現在沒有網路，也可能是後端位址填錯、後端沒有開。', next: '先確認網路，再按「再試一次」。還是不行就登出，到登入畫面的「進階：後端位址」檢查。', retry: true },
      timeout: { title: '讀取太久，先停下來了', what: '等了 ' + secs + ' 秒，後端都沒有回應。', next: '按「再試一次」。後端久沒人用會先睡著，第一次比較慢；連續好幾次都這樣，等一分鐘再試。', retry: true },
      auth: { title: '管理金鑰不對', what: '後端不認這把金鑰（打錯、貼到空白，或金鑰換過了）。', next: '按「重新輸入金鑰」。金鑰是當初在後端（Supabase → Edge Functions → Secrets）設定的那一串。', login: true },
      missing: { title: '後端還沒有這個功能', what: '網站這邊做好了，但後端還沒更新到有這項資料。', next: '到 GitHub → Actions →「後端部署（Supabase）」跑一次（functions 填 llm、migrations 選 apply），跑完回來按「再試一次」。', retry: true },
      server: { title: '後端出錯了', what: '後端收到請求，但處理的時候出了錯。', next: '按「再試一次」。一直這樣的話，到 Supabase → Edge Functions → llm → Logs 看錯誤紀錄，或把這個畫面截圖給工程人員。', retry: true },
      bad: { title: '回來的不是後端的資料', what: '連到了某個地方，但對方回的不是後台看得懂的內容。', next: '多半是後端位址填錯。登出後到登入畫面的「進階：後端位址」檢查。', retry: true },
      refused: { title: '後端沒有接受這個請求', what: '', next: '看下面後端回的話；不清楚的話截圖給工程人員。', retry: true }
    };
    var m = M[k] || M.server;
    return { kind: k, title: m.title, what: m.what, next: m.next, retry: !!m.retry, login: !!m.login, said: said };
  }
  // 讀取失敗的卡片：retryAttr 是「再試一次」按鈕要帶的屬性（例如 data-o="reload"）
  function stateHtml(e, retryAttr, what) {
    var x = explain(e);
    return '<section class="op-card op-state" role="alert" data-state="' + x.kind + '"><h2>' + (what ? esc(what) + '：' : '') + x.title + '</h2>' +
      (x.what ? '<p>' + x.what + '</p>' : '') + '<p><b>接下來：</b>' + x.next + '</p>' +
      (x.said ? '<p class="op-said">後端回的話：' + esc(x.said) + '</p>' : '') +
      '<div class="op-row">' + (x.retry && retryAttr ? '<button type="button" class="op-btn pri" ' + retryAttr + '>再試一次</button>' : '') +
      (x.login ? '<button type="button" class="op-btn' + (x.retry ? '' : ' pri') + '" data-o="relogin">' + (x.kind === 'auth' ? '重新輸入金鑰' : '回登入畫面') + '</button>' : '') + '</div></section>';
  }
  function loadingHtml(what) { return '<div class="op-wait" role="status"><i class="op-spin" aria-hidden="true"></i><span>' + esc(what || '讀取中') + '…</span><small>最多等 ' + Math.round(TIMEOUT / 1000) + ' 秒，沒回應會自己停下來</small></div>'; }
  function emptyHtml(msg, hint) { return '<div class="op-empty" data-state="empty"><b>' + esc(msg) + '</b>' + (hint ? '<span>' + esc(hint) + '</span>' : '') + '</div>'; }
  window.WarmthOpsUI = { explain: explain, state: stateHtml, loading: loadingHtml, empty: emptyHtml };
  function oops(e) { var x = explain(e); toast(x.kind === 'refused' && x.said ? x.said : x.title + (x.said && x.kind !== 'auth' ? '：' + x.said : '')); }
  function tabBox() { return document.getElementById('optab'); }
  function refocus(sel) { var el = sel && view.querySelector(sel); if (el) el.focus(); }

  // ---------- 登入 ----------
  function login(e) {
    document.querySelector('[data-o="logout"]').hidden = true; document.getElementById('opfresh').hidden = true; document.getElementById('opmenu').hidden = true; document.body.classList.remove('op-in-app');
    var x = e ? explain(e) : null;
    view.innerHTML = '<section class="op-card"><h1 class="op-h1">先輸入管理金鑰</h1><p>這是只有站長看得到的後台。金鑰就是當初在後端（Supabase）設定的那串管理密碼（設定名稱叫 WARMTH_ADMIN_TOKEN）。金鑰只留在這個分頁，關掉分頁就會忘記。</p>' +
      (BASE ? '' : '<p class="op-warn" role="alert">這個網站還沒設定後端位址，請先打開下面的「進階：後端位址」填上。</p>') +
      '<label class="op-lab" for="optok">管理金鑰</label><input class="op-in" id="optok" type="password" autocomplete="off" aria-describedby="oplogmsg">' +
      '<div id="oplogmsg" class="op-logmsg" role="alert">' + (x ? '<b>' + x.title + '</b>' + (x.what ? x.what : '') + '<span>' + x.next.replace('按「重新輸入金鑰」。', '') .replace('按「再試一次」', '再按一次「進入後台」') + '</span>' : '') + '</div>' +
      '<details class="op-adv"' + (BASE ? '' : ' open') + '><summary>進階：後端位址（通常不用改）</summary><label class="op-lab" for="opbase">後端位址</label><input class="op-in" id="opbase" value="' + esc(BASE) + '" inputmode="url" autocomplete="off"><p>這是後台去拿資料的地方。換過後端才需要改；改了只對這個分頁有效。</p></details>' +
      '<div class="op-row"><button type="button" class="op-btn pri" data-o="login">進入後台</button><button type="button" class="op-btn" data-o="calcOnly">不登入，只用試算工具</button></div></section>';
    document.getElementById('optok').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') doLogin(); });
  }
  function doLogin() {
    var tok = document.getElementById('optok').value.trim(), msg = document.getElementById('oplogmsg'), btn = view.querySelector('[data-o="login"]');
    var b = document.getElementById('opbase').value.trim().replace(/\/+$/, ''); if (b) { BASE = b; sessionStorage.setItem('warmth.ops.base', b); }
    if (!tok) { msg.innerHTML = '<b>還沒有輸入金鑰</b><span>把管理金鑰貼進上面那一格。</span>'; document.getElementById('optok').focus(); return; }
    TOKEN = tok; btn.disabled = true; msg.innerHTML = '<span class="op-inwait"><i class="op-spin" aria-hidden="true"></i>正在跟後端確認金鑰…（最多等 ' + Math.round(TIMEOUT / 1000) + ' 秒）</span>';
    api('/admin/ping').then(function (r) { sessionStorage.setItem('warmth.ops.token', TOKEN); D.ping = r; home(); }, function (e) { TOKEN = ''; login(e); var t = document.getElementById('optok'); if (t) t.focus(); });
  }

  // ---------- 登入後的框架：左邊欄（13 個中心）＋右邊內容；窄螢幕左邊欄收成抽屜 ----------
  function groupOf(t) { return (P.page[t] || {}).g || P.groups[0]; }
  function home() {
    document.querySelector('[data-o="logout"]').hidden = false; document.getElementById('opfresh').hidden = false; document.getElementById('opmenu').hidden = false; document.body.classList.add('op-in-app');
    S.open[groupOf(S.tab).id] = true;
    view.innerHTML = '<div class="op-shell"><aside class="op-side" id="opside" aria-label="後台選單"><nav class="op-nav" id="opnav" aria-label="後台分區">' + P.groups.map(function (g) {
      return '<div class="op-g" data-g="' + g.id + '"><button type="button" class="op-gh" data-o="grp" data-g="' + g.id + '" aria-expanded="false" aria-controls="opg-' + g.id + '"><span>' + g.n + '</span><i class="op-gn" hidden></i><em aria-hidden="true">›</em></button>' +
        '<div class="op-gl" id="opg-' + g.id + '">' + g.p.map(function (t) { var plan = P.planned.indexOf(t[0]) >= 0; return '<button type="button" data-o="tab" data-t="' + t[0] + '"' + (plan ? ' class="plan"' : '') + '><span>' + t[1] + '</span>' + (plan ? '<small>規劃中</small>' : '') + '<i hidden></i></button>'; }).join('') + '</div></div>';
    }).join('') + '</nav></aside><div class="op-scrim" data-o="menu-x" aria-hidden="true"></div><div class="op-main" id="optab"></div></div>';
    nav(); loadAll(); show();
  }
  // 只改標記，不重畫按鈕：用鍵盤切分區時焦點不會跑掉
  function nav() {
    var el = document.getElementById('opnav'); if (!el) return;
    var s = D.stats.v || {}, n = { money: s.review || 0, feedback: s.feedback_new || 0, lib: S.libn || 0 };
    Array.prototype.forEach.call(el.querySelectorAll('[data-o="tab"]'), function (b) {
      var t = b.getAttribute('data-t'), i = b.querySelector('i'), c = n[t] || 0, name = (NAV.filter(function (x) { return x[0] === t; })[0] || [])[1];
      if (S.tab === t) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      i.hidden = !c; i.textContent = c || '';
      b.setAttribute('aria-label', name + (P.planned.indexOf(t) >= 0 ? '（規劃中）' : '') + (c ? '，有 ' + c + ' 件等你處理' : ''));
    });
    P.groups.forEach(function (g) {
      var gb = el.querySelector('.op-g[data-g="' + g.id + '"]'); if (!gb) return;
      var open = !!S.open[g.id], h = gb.querySelector('.op-gh'), gi = h.querySelector('i'), sum = g.p.reduce(function (a, x) { return a + (n[x[0]] || 0); }, 0);
      h.setAttribute('aria-expanded', String(open)); gb.querySelector('.op-gl').hidden = !open;
      gb.classList.toggle('cur', groupOf(S.tab).id === g.id);
      gi.hidden = !sum || open; gi.textContent = sum || '';
      h.setAttribute('aria-label', g.n + (sum ? '，有 ' + sum + ' 件等你處理' : ''));
    });
  }
  function saveOpen() { try { sessionStorage.setItem('warmth.ops.groups', JSON.stringify(S.open)); } catch (e) { /* 存不了就算了 */ } }
  function drawer(on) {
    S.drawer = on; document.body.classList.toggle('op-drawer', on);
    var m = document.getElementById('opmenu'); if (m) m.setAttribute('aria-expanded', String(on));
    if (on) { var c = document.querySelector('#opnav [aria-current="page"]') || document.querySelector('#opnav button'); if (c) c.focus(); }
  }
  function go(tab, sub) {
    if (!known(tab)) tab = 'home';
    S.tab = tab; if (tab === 'money' && sub) S.msub = sub; if (tab === 'tools' && sub) S.tsub = sub;
    S.open[groupOf(tab).id] = true; saveOpen();
    try { sessionStorage.setItem('warmth.ops.tab', tab); } catch (e) { /* 存不了就算了 */ }
    if (String(location.hash).replace(/^#\/?/, '') !== tab) { try { window.history.replaceState(null, '', '#' + tab); } catch (e) { /* 沒關係 */ } }
    var wasDrawer = S.drawer; if (S.drawer) drawer(false);
    nav(); show(); window.scrollTo(0, 0);
    if (wasDrawer) { var h = view.querySelector('#optab .op-h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); } }
  }
  function head(t) { var p = P.page[t]; return '<header class="op-sec"><p class="op-crumb">' + p.g.n + ' ›</p><h1 class="op-h1">' + (P.title[t] || p.n) + '</h1><p>' + INTRO[t] + '</p></header>'; }
  // 給 ops-pages.js 的工具
  function pageHooks() {
    return { api: api, esc: esc, nf: nf, when: when, toast: toast, oops: oops, D: D, base: function () { return BASE; }, go: go, uiHooks: uiHooks, redraw: function () { if (S.tab === 'home') drawHome(); },
      finance: function (el, subs) { if (window.WarmthOpsFinance) window.WarmthOpsFinance.render(el, api, { subs: subs }); else el.innerHTML = emptyHtml('這一頁沒有載入', '重新整理網頁試試。'); } };
  }
  function show() {
    var t = S.tab, box = tabBox(); if (!box) return;
    box.onclick = null;
    if (t !== 'market' && window.OpsMarket && window.OpsMarket.stop) window.OpsMarket.stop();
    if (t !== 'chat' && window.OpsMonitor) window.OpsMonitor.stop();   // 離開聊天監控：停止自動更新
    P.stop();
    if (t === 'home') drawHome();
    else if (t === 'visits') { box.innerHTML = head(t) + '<div id="opsub"></div>'; if (window.WarmthOpsVisits) window.WarmthOpsVisits.render(document.getElementById('opsub'), api); else box.innerHTML += emptyHtml('訪客這一頁沒有載入', '重新整理網頁試試。'); }
    else if (t === 'money') money();
    else if (t === 'people') people();
    else if (t === 'feedback') feedback();
    else if (t === 'lib') { box.innerHTML = head(t) + '<div id="opsub"></div>'; if (window.OpsLib) window.OpsLib.show(document.getElementById('opsub'), { api: api, toast: toast, esc: esc, when: when, refresh: libCount, oops: oops }); }
    else if (t === 'forum') { box.innerHTML = head(t) + '<div id="opsub"></div>'; if (window.OpsForum) window.OpsForum.show(document.getElementById('opsub'), uiHooks()); else box.innerHTML += emptyHtml('論壇審核這一頁沒有載入', '重新整理網頁試試。'); }
    else if (t === 'link') { box.innerHTML = head(t) + '<div id="opsub"></div>'; if (window.OpsLink) window.OpsLink.show(document.getElementById('opsub'), uiHooks()); else box.innerHTML += emptyHtml('好友檢舉這一頁沒有載入', '重新整理網頁試試。'); }
    else if (t === 'scr') { box.innerHTML = head(t) + '<div id="opsub"></div>'; if (window.OpsScr) window.OpsScr.show(document.getElementById('opsub'), uiHooks()); else box.innerHTML += emptyHtml('劇本審核這一頁沒有載入', '重新整理網頁試試。'); }
    else if (t === 'market') { box.innerHTML = head(t) + '<div id="opsub"></div>'; if (window.OpsMarket) window.OpsMarket.show(document.getElementById('opsub'), uiHooks()); else box.innerHTML += emptyHtml('市場審核這一頁沒有載入', '重新整理網頁試試。'); }
    else if (t === 'codes') { box.innerHTML = head(t) + '<div id="opsub"></div>'; if (window.OpsCodes) window.OpsCodes.show(document.getElementById('opsub'), uiHooks()); else box.innerHTML += emptyHtml('兌換碼這一頁沒有載入', '重新整理網頁試試。'); }
    else if (t === 'gift') { box.innerHTML = head(t) + '<div id="opsub"></div>'; if (window.OpsGift) window.OpsGift.show(document.getElementById('opsub'), uiHooks()); else box.innerHTML += emptyHtml('贈送這一頁沒有載入', '重新整理網頁試試。'); }
    else if (t === 'chat') { box.innerHTML = head(t) + '<div id="opsub"></div>'; if (window.OpsMonitor) window.OpsMonitor.show(document.getElementById('opsub'), uiHooks()); else box.innerHTML += emptyHtml('聊天監控這一頁沒有載入', '重新整理網頁試試。'); }
    else if (t === 'notice') notices();
    else if (t === 'tools') tools(true);
    else P.render(t, box, pageHooks());
  }
  function uiHooks() { return { api: api, toast: toast, esc: esc, when: when, oops: oops, nf: nf, tiers: TIERS }; }
  function libCount(c) { if (c) { D.lib.v = c; D.lib.err = null; S.libn = (c.pending || 0) + (c.reported || 0); nav(); if (S.tab === 'home') drawHome(); } }

  // ---------- 總覽要的資料：四份各自讀，誰先好誰先畫 ----------
  function pull(key, path) {
    var s = D[key]; s.wait = true; s.err = null;
    return api(path).then(function (v) { s.v = v; s.wait = false; }, function (e) { s.wait = false; s.err = e; s.v = null; if (e.kind === 'auth') { logout(e); throw e; } })
      .then(function () { D.at = Date.now(); if (key === 'lib') S.libn = s.v ? (s.v.pending || 0) + (s.v.reported || 0) : 0; nav(); fresh(); if (S.tab === 'home') drawHome(); if (S.tab === 'people' && key === 'stats') people(); if (S.tab === 'money' && (key === 'stats' || key === 'paid')) moneyTiles(); }, function () { /* 已經回登入畫面 */ });
  }
  function loadAll() {
    pull('stats', '/admin/stats'); pull('visits', '/admin/visits?days=30'); pull('lib', '/admin/lib/counts'); pull('paid', '/admin/orders?status=paid&limit=200');
    P.checkServices(pageHooks());
    if (!D.ping) api('/admin/ping').then(function (r) { D.ping = r; if (S.tab === 'home') drawHome(); }, function () { /* 系統狀態那一格會寫讀不到 */ });
    fresh();
  }
  function fresh() {
    var el = document.getElementById('opfresh'); if (!el) return;
    var busy = D.stats.wait || D.visits.wait || D.lib.wait || D.paid.wait;
    el.querySelector('span').textContent = busy ? '更新中…' : D.at ? '更新於 ' + hm(D.at) : '重新整理';
    el.disabled = busy; el.setAttribute('aria-label', busy ? '正在更新資料' : '重新整理資料' + (D.at ? '（上次更新 ' + hm(D.at) + '）' : ''));
  }

  // ---------- 跟前一段比：一定寫出「多／少／一樣」，不只靠顏色 ----------
  function cmp(cur, prev, unit, than, o) {
    o = o || {};
    if (prev == null || cur == null) return '';
    var d = cur - prev, pct = prev > 0 ? Math.round(Math.abs(d) / prev * 100) : null, f = o.money ? function (n) { return '¥' + nf(n); } : function (n) { return nf(n) + unit; };
    if (Math.abs(d) < 0.005) return '<em class="op-cmp same">＝ 跟' + than + '一樣</em>';
    return '<em class="op-cmp ' + (d > 0 ? 'up' : 'down') + '">' + (d > 0 ? '▲ 比' + than + '多 ' : '▼ 比' + than + '少 ') + f(Math.abs(d)) + (pct != null ? '（' + (d > 0 ? '+' : '−') + pct + '%）' : '') + '</em>';
  }
  // 一格數字：名稱、數值＋單位、算的是哪段時間、跟前一段比、補一句說明
  function tile(o) {
    return '<div class="op-stat' + (o.hot ? ' hot' : '') + '"><small>' + o.label + '</small>' +
      (o.value == null ? '<b class="na">' + (o.wait ? '讀取中…' : '讀不到') + '</b>' : '<b>' + o.value + (o.unit ? '<u>' + o.unit + '</u>' : '') + '</b>') +
      (o.period ? '<span class="op-per">' + o.period + '</span>' : '') + (o.value != null && o.cmp ? o.cmp : '') + (o.note ? '<span class="op-note">' + o.note + '</span>' : '') + '</div>';
  }
  // 北京／台北時間的日期（跟後端算「今天」的方式一樣）
  function dayKey(t) { return new Date(new Date(t).getTime() + 8 * 3600e3).toISOString().slice(0, 10); }
  // 從「已開通的訂單」算昨天、前 30 天的收入（不含用虹幣買的）；訂單超過 200 筆就拿不齊，這時不比
  function revenue() {
    var p = D.paid.v; if (!p || !p.list) return null;
    var l = p.list, now = Date.now(), today = dayKey(now), yday = dayKey(now - 864e5), r = { full: l.length < 200, yesterday: 0, prev30: 0 };
    l.forEach(function (o) {
      if (o.status !== 'paid' || o.method === 'coins' || !o.paid_at) return;
      var t = new Date(o.paid_at).getTime(), a = Number(o.amount_cny) || 0;
      if (dayKey(t) === yday) r.yesterday += a;
      if (t < now - 30 * 864e5 && t >= now - 60 * 864e5) r.prev30 += a;
    });
    r.today = today; return r;
  }
  function week(v) {   // 近 7 天與再前 7 天，各自「平均每天幾位」
    var d = (v && v.daily) || []; if (d.length < 14) return null;
    var a = d.slice(-7), b = d.slice(-14, -7), sum = function (x) { return x.reduce(function (s, r) { return s + (Number(r.uv) || 0); }, 0); };
    return { cur: Math.round(sum(a) / 7 * 10) / 10, prev: Math.round(sum(b) / 7 * 10) / 10 };
  }
  function visitTiles() {
    var s = D.visits, v = s.v, w = week(v);
    return [
      tile({ label: '現在正在用', value: v ? nf(v.online) : null, unit: '台裝置', wait: s.wait, hot: v && v.online > 0, period: '最近 5 分鐘內打開過餘溫的', note: '按右上角「重新整理」才會更新' }),
      tile({ label: '今天的訪客', value: v ? nf(v.uv_today) : null, unit: '位', wait: s.wait, period: '今天 0 點到現在（台北時間）', cmp: v ? cmp(v.uv_today, v.uv_yesterday, ' 位', '昨天整天') : '', note: v ? '其中 ' + nf(v.new_today) + ' 位是第一次來；今天還沒過完' : '' }),
      tile({ label: '近 7 天的訪客', value: v ? nf(v.uv_7d) : null, unit: '位', wait: s.wait, period: '含今天的 7 天，同一位只算一次', cmp: w ? cmp(w.cur, w.prev, ' 位', '前 7 天平均每天') : '', note: w ? '平均每天 ' + nf(w.cur) + ' 位' : '' }),
      tile({ label: '近 30 天的訪客', value: v ? nf(v.uv_30d) : null, unit: '位', wait: s.wait, period: '含今天的 30 天，同一位只算一次', note: '後端沒有給再前 30 天，沒辦法比' })
    ].join('');
  }
  function revTiles() {
    var s = D.stats, v = s.v, r = revenue(), why = D.paid.wait ? '正在算前一段…' : D.paid.err ? '訂單明細讀不到，沒辦法跟前一段比' : r && !r.full ? '訂單超過 200 筆，這裡拿不齊，沒辦法跟前一段比' : '';
    return [
      tile({ label: '今天的收入', value: v ? '¥' + nf(v.revenue_today) : null, unit: '人民幣', wait: s.wait, period: '今天 0 點到現在（台北時間）', cmp: v && r && r.full ? cmp(Number(v.revenue_today) || 0, r.yesterday, '', '昨天整天', { money: true }) : '', note: (why ? why + '；' : '') + '只算已經確認收到的錢，不含用虹幣買的' }),
      tile({ label: '近 30 天的收入', value: v ? '¥' + nf(v.revenue_30d) : null, unit: '人民幣', wait: s.wait, period: '從 30 天前的這個時間到現在', cmp: v && r && r.full ? cmp(Number(v.revenue_30d) || 0, r.prev30, '', '再前 30 天', { money: true }) : '', note: why || '只算已經確認收到的錢' })
    ].join('');
  }
  function memberCount(m) { return Object.keys(m || {}).reduce(function (a, k) { return a + (Number(m[k]) || 0); }, 0); }
  function accountTiles() {
    var s = D.stats, v = s.v, m = v ? v.members || {} : null;
    var mem = m ? TIERS.map(function (t) { return m[t[0]] ? t[1] + ' ' + m[t[0]] + ' 位' : ''; }).filter(Boolean).join('、') : '';
    return [
      tile({ label: '註冊帳號', value: v ? nf(v.users) : null, unit: '個', wait: s.wait, period: '從開站累計到現在' }),
      tile({ label: '付費會員', value: v ? nf(memberCount(m)) : null, unit: '位', wait: s.wait, period: '現在還在有效期內的', note: v ? (mem || '目前沒有付費會員') : '' }),
      tile({ label: '有效的日卡', value: v ? nf(v.passes) : null, unit: '張', wait: s.wait, period: '現在還沒過期的', note: '日卡＝只買一天的會員' }),
      tile({ label: '使用者手上的虹幣', value: v ? nf(v.coins) : null, unit: '枚', wait: s.wait, period: '所有帳號現在的餘額加起來', note: '虹幣＝站內的點數，買來或送的都算' })
    ].join('');
  }

  // ---------- 總覽：今天的重點 ----------
  function todos() {
    var s = D.stats.v, c = D.lib.v, pay = D.ping && D.ping.pay, l = [];
    if (s && s.review) l.push({ n: s.review, text: '筆付款等你核對', hint: '對方說付好了，你確認收到才會開通', tab: 'money', sub: 'review' });
    if (s && s.feedback_new) l.push({ n: s.feedback_new, text: '則新的使用者回報還沒看', hint: '錯誤回報、付款問題、建議', tab: 'feedback' });
    if (c && c.reported) l.push({ n: c.reported, text: '個角色被檢舉，等你判斷', hint: '3 位不同玩家檢舉會先自動下架', tab: 'lib', lib: 'reported' });
    if (c && c.pending) l.push({ n: c.pending, text: '個角色等你審核', hint: '看過才會上架', tab: 'lib', lib: 'pending' });
    if (pay && !(pay.alipay || pay.wechat || pay.stripe || pay.tipAlipay || pay.tipWechat)) l.push({ n: '!', text: '現在沒有任何收款方式，使用者付不了錢', hint: '上傳收款碼就能開始收', tab: 'money', sub: 'tip' });
    return l;
  }
  var SRC = [['stats', '訂單、收入與帳號的數字', '/admin/stats'], ['visits', '訪客統計', '/admin/visits?days=30'], ['lib', '角色庫的審核數量', '/admin/lib/counts'], ['paid', '已開通的訂單明細（用來跟前一段比）', '/admin/orders?status=paid&limit=200']];
  function drawHome() {
    var box = tabBox(); if (!box || S.tab !== 'home') return;
    var st = D.stats, vi = D.visits, v = vi.v, s = st.v, r = revenue(), td = todos();
    var broken = SRC.filter(function (x) { return D[x[0]].err; }), waiting = SRC.some(function (x) { return D[x[0]].wait; });
    var today = v && v.today ? v.today : dayKey(Date.now()), dp = today.split('-');
    var lines = [];
    // 1. 訪客
    if (v) {
      var d = v.uv_today - v.uv_yesterday;
      lines.push(['訪客', (v.uv_today ? '今天到現在有 <b>' + nf(v.uv_today) + ' 位</b>訪客' + (v.new_today ? '，其中 ' + nf(v.new_today) + ' 位是第一次來' : '') : '今天到現在還沒有訪客') + '；昨天整天是 ' + nf(v.uv_yesterday) + ' 位，' +
        (d > 0 ? '今天已經<b>多了 ' + nf(d) + ' 位</b>。' : d < 0 ? '目前還少 ' + nf(-d) + ' 位（今天還沒過完）。' : '目前一樣多。') + (v.online ? '現在有 ' + nf(v.online) + ' 台裝置正在用。' : '現在沒有人正在用。'), 'visits']);
    } else lines.push(['訪客', vi.wait ? '訪客的數字讀取中…' : '<b>訪客的數字讀不到</b>（' + explain(vi.err).title + '），原因看下面「系統狀態」。', 'visits', !vi.wait]);
    // 2. 收入
    if (s) {
      lines.push(['收入', '今天確認收到 <b>¥' + nf(s.revenue_today) + '</b>' + (r && r.full ? '，昨天整天是 ¥' + nf(r.yesterday) : '') + '；近 30 天一共 ¥' + nf(s.revenue_30d) + (r && r.full ? '，' + (Number(s.revenue_30d) > r.prev30 ? '比再前 30 天的 ¥' + nf(r.prev30) + ' 多' : Number(s.revenue_30d) < r.prev30 ? '比再前 30 天的 ¥' + nf(r.prev30) + ' 少' : '跟再前 30 天一樣') : '') + '。金額是人民幣。', 'money']);
    } else lines.push(['收入', st.wait ? '收入的數字讀取中…' : '<b>收入的數字讀不到</b>（' + explain(st.err).title + '），原因看下面「系統狀態」。', 'money', !st.wait]);
    // 3. 帳號
    if (s) lines.push(['帳號', '到現在一共 <b>' + nf(s.users) + ' 個</b>註冊帳號，其中 ' + nf(memberCount(s.members)) + ' 位是付費會員。', 'people']);
    // 4. 有沒有東西壞掉
    lines.push(['系統', broken.length ? '<b>有 ' + broken.length + ' 項資料讀不到</b>：' + broken.map(function (x) { return x[1].replace(/（.*）/, ''); }).join('、') + '。處理方式寫在下面「系統狀態」。' : waiting ? '正在檢查各項資料…' : '各項資料都讀得到，沒有發現東西壞掉。', null, broken.length > 0]);

    box.innerHTML = P.homeTop(pageHooks()) +
      '<section class="op-card op-today" aria-labelledby="optoday"><header class="op-sec"><h2 class="op-h2 op-today-h" id="optoday">今天的重點</h2><p>' + Number(dp[1]) + ' 月 ' + Number(dp[2]) + ' 日（台北時間）· ' + (D.at ? '資料更新於 ' + hm(D.at) : '讀取中') + ' · 不會自己更新，要看最新的請按右上角「重新整理」</p></header>' +
      '<h2 class="op-h2">等你處理的事</h2>' +
      (td.length ? '<ul class="op-todo">' + td.map(function (t) { return '<li><button type="button" data-o="goto" data-t="' + t.tab + '"' + (t.sub ? ' data-s="' + t.sub + '"' : '') + (t.lib ? ' data-l="' + t.lib + '"' : '') + '><i>' + t.n + '</i><span><b>' + (t.n === '!' ? '' : t.n + ' ') + t.text + '</b><small>' + t.hint + '</small></span><em>去處理 →</em></button></li>'; }).join('') + '</ul>'
        : '<p class="op-calm">' + (st.wait || D.lib.wait ? '正在看有沒有等你處理的事…' : (st.err || D.lib.err) ? '有些資料讀不到，沒辦法確定有沒有等你處理的事（看下面「系統狀態」）。' : '✓ 現在沒有等你處理的事：沒有待核對的付款、沒有新回報、沒有待審核或被檢舉的角色。') + '</p>') +
      '<h2 class="op-h2">現在的狀況</h2><ul class="op-lines">' + lines.map(function (l) { return '<li' + (l[3] ? ' class="bad"' : '') + '><span class="op-k">' + (l[3] ? '⚠ ' : '') + l[0] + '</span><p>' + l[1] + '</p>' + (l[2] ? '<button type="button" class="op-more" data-o="goto" data-t="' + l[2] + '" aria-label="看' + l[0] + '的細節">看細節 →</button>' : '') + '</li>'; }).join('') + '</ul></section>' +
      '<section class="op-grp"><h2 class="op-h2">訪客<small>有多少人打開餘溫</small></h2><div class="op-stats">' + visitTiles() + '</div></section>' +
      '<section class="op-grp"><h2 class="op-h2">收入<small>使用者付的錢（人民幣）</small></h2><div class="op-stats two">' + revTiles() + '</div></section>' +
      '<section class="op-grp"><h2 class="op-h2">帳號與會員<small>只有「現在」的數字；後端沒有留每天的紀錄，沒辦法跟昨天比</small></h2><div class="op-stats">' + accountTiles() + '</div></section>' +
      health();
  }
  // 系統狀態：每一項都寫「正常／讀不到（原因＋怎麼辦）」，圖示＋文字
  function health() {
    var pay = D.ping && D.ping.pay, rows = [];
    rows.push(['ok', '後端連線與管理金鑰', '連得上，金鑰正確' + (D.ping && D.ping.v != null ? '（後端第 ' + esc(D.ping.v) + ' 版）' : '')]);
    SRC.forEach(function (x) {
      var s = D[x[0]], e = s.err ? explain(s.err) : null;
      rows.push([s.wait ? 'wait' : e ? 'bad' : s.v ? 'ok' : 'wait', x[1], s.wait ? '讀取中…' : e ? '<b>' + e.title + '</b>。' + e.what + e.next + (e.said ? '（後端回的話：' + esc(e.said) + '）' : '') : s.v ? '讀得到' : '還沒讀', e && e.retry ? x[0] : '']);
    });
    if (pay) {
      var on = [], off = [];
      [['alipay', '支付寶官方'], ['wechat', '微信支付官方'], ['stripe', '信用卡'], ['tipAlipay', '支付寶收款碼'], ['tipWechat', '微信收款碼']].forEach(function (p) { (pay[p[0]] ? on : off).push(p[1]); });
      rows.push([on.length ? 'ok' : 'bad', '收款方式', on.length ? '開著的：' + on.join('、') + (off.length ? '。還沒開的：' + off.join('、') : '') + '。' : '<b>一個都沒開</b>，使用者付不了錢。到「財務中心 → 訂單 → 你的收款碼」上傳你的收款碼就能開始收。']);
    } else rows.push(['wait', '收款方式', '後端沒有回報開了哪些收款方式。']);
    rows.push(['info', '創作者商城', '還沒接真的付款，所以不會有成交資料（在「財務中心 → 創作者分潤」）。']);
    var ICON = { ok: '✓', bad: '✕', wait: '…', info: 'i' }, WORD = { ok: '正常', bad: '有問題', wait: '等待中', info: '說明' };
    return '<section class="op-card op-health"><h2 class="op-h2">系統狀態<small>後台的每一份資料現在讀不讀得到</small></h2><ul>' + rows.map(function (r) {
      return '<li class="' + r[0] + '" data-health="' + r[0] + '"><i aria-hidden="true">' + ICON[r[0]] + '</i><div><b>' + r[1] + '<span>' + WORD[r[0]] + '</span></b><p>' + r[2] + '</p>' + (r[3] ? '<button type="button" class="op-btn" data-o="repull" data-k="' + r[3] + '">再試一次</button>' : '') + '</div></li>';
    }).join('') + '</ul></section>';
  }

  // ---------- 收款與訂單 ----------
  function chips(action, cur, list) { return '<div class="op-chips" role="group">' + list.map(function (c) { return '<button type="button" data-o="' + action + '" data-k="' + c[0] + '" aria-pressed="' + (cur === c[0]) + '">' + c[1] + (c[2] ? '<i>' + c[2] + '</i>' : '') + '</button>'; }).join('') + '</div>'; }
  function money() {
    var box = tabBox(), s = D.stats.v || {};
    box.innerHTML = head('money') + '<div class="op-stats two" id="opmoney">' + revTiles() + '</div>' +
      chips('msub', S.msub, [['review', '等你核對的付款', s.review], ['orders', '全部訂單'], ['tip', '你的收款碼'], ['market', '創作者商城']]) + '<div id="opsub"></div>';
    if (S.msub === 'tip') tip(); else if (S.msub === 'market') finance(['overview', 'rates']); else orders();
  }
  function moneyTiles() { var el = document.getElementById('opmoney'); if (el) el.innerHTML = revTiles(); var b = view.querySelector('[data-o="msub"][data-k="review"]'), n = (D.stats.v || {}).review; if (b) b.innerHTML = '等你核對的付款' + (n ? '<i>' + n + '</i>' : ''); }
  function finance(subs, noApi) { var box = document.getElementById('opsub'); if (!box) return; if (window.WarmthOpsFinance) window.WarmthOpsFinance.render(box, noApi ? null : api, { subs: subs }); else box.innerHTML = emptyHtml('這一頁沒有載入', '重新整理網頁試試。'); }
  function orders() {
    var box = document.getElementById('opsub'), rev = S.msub === 'review', st = rev ? 'review' : S.ost;
    box.innerHTML = (rev ? '<p class="op-tipline">這些人掃了你的收款碼、按了「我付好了」。到支付寶／微信的收款紀錄核對<b>金額</b>和<b>備註裡的訂單代碼</b>，對得上就按「確認收款」，對方馬上開通；沒收到就退回。</p>'
      : '<p class="op-tipline">最近的 80 筆訂單，新的在上面。</p>' + chips('ost', S.ost, [['', '全部'], ['review', '等你核對'], ['pending', '還沒付'], ['paid', '已開通'], ['cancelled', '已取消']])) +
      '<div id="oplist">' + loadingHtml('訂單讀取中') + '</div>';
    api('/admin/orders?status=' + encodeURIComponent(st) + '&limit=80').then(function (r) {
      var l = r.list || [], el = document.getElementById('oplist'); if (!el) return;
      el.innerHTML = l.length ? l.map(function (o) {
        var act = o.status === 'review' || o.status === 'pending';
        return '<article class="op-item"><header><span class="op-tag ' + esc(o.status) + '">' + (ST[o.status] || esc(o.status)) + '</span><b>' + esc(o.title) + '</b><span class="amt">¥' + nf(o.amount_cny) + '</span></header>' +
          '<div class="op-meta"><span>訂單代碼 <code>' + esc(o.code) + '</code></span><span>' + esc(CH[o.channel] || CH[o.method] || o.method || '') + '</span><span>' + esc(o.email || '（帳號已刪除）') + '</span><span>下單 ' + when(o.created_at) + '</span>' +
          (o.claimed_at ? '<span>說付好了 ' + when(o.claimed_at) + '</span>' : '') + (o.payer_note ? '<span>付款人：' + esc(o.payer_note) + '</span>' : '') + (o.paid_at ? '<span>開通 ' + when(o.paid_at) + '</span>' : '') + (o.note ? '<span>備註：' + esc(o.note) + '</span>' : '') + '</div>' +
          (act ? '<div class="op-row"><button type="button" class="op-btn ok" data-o="fulfill" data-c="' + esc(o.code) + '">確認收款，開通</button><button type="button" class="op-btn no" data-o="reject" data-c="' + esc(o.code) + '">沒收到，退回</button></div>' : '') + '</article>';
      }).join('') : rev ? emptyHtml('沒有等你核對的付款', '有人按了「我付好了」之後會出現在這裡。') : emptyHtml(st ? '這個分類沒有訂單' : '還沒有任何訂單', st ? '換一個分類看看，或按「全部」。' : '有人下單之後會出現在這裡。');
    }, function (e) { var el = document.getElementById('oplist'); if (el) el.innerHTML = stateHtml(e, 'data-o="reload"', '訂單讀不到'); });
  }

  // ---------- 帳號與會員 ----------
  function people() {
    var box = tabBox(), keepForm = document.getElementById('gmail'); if (keepForm && S.tab === 'people') { var t = document.getElementById('oppeople'); if (t) t.innerHTML = accountTiles(); return; }   // 數字更新時不要把填到一半的表單清掉
    box.innerHTML = head('people') + (D.stats.err ? stateHtml(D.stats.err, 'data-o="repull" data-k="stats"', '帳號的數字讀不到') : '') +
      '<p class="op-tipline">下面都是「現在」的數字。後端沒有留每天的紀錄，所以沒辦法告訴你比昨天多還是少。</p><div class="op-stats" id="oppeople">' + accountTiles() + '</div><div id="opsub"></div>';
    grant();
  }
  function grant() {
    var box = document.getElementById('opsub');
    box.innerHTML = '<section class="op-card"><h2>送會員、虹幣或素材</h2><p>送給某一個帳號（填他登入餘溫用的信箱）。例如補償、活動獎品、合作夥伴。送出就生效，沒辦法收回。</p>' +
      '<label class="op-lab" for="gmail">對方的帳號信箱</label><input class="op-in" id="gmail" type="email" autocomplete="off">' +
      '<label class="op-lab" for="gkind">送什麼</label><select class="op-sel" id="gkind"><option value="member">會員（填天數）</option><option value="coins">虹幣</option><option value="item">素材</option></select>' +
      '<div id="gmore"></div><label class="op-lab" for="gnote">備註（會記在紀錄裡）</label><input class="op-in" id="gnote" maxlength="100">' +
      '<div class="op-row"><button type="button" class="op-btn pri" data-o="grant">送出</button></div></section>';
    var k = document.getElementById('gkind'); k.addEventListener('change', more); more();
    GREF = '';
  }
  // 操作編號：同一次操作重送（按兩下、網路斷掉再按）後端只會送一次；送成功或換了要送的東西才換新的
  var GREF = '', GREF_FOR = '';
  function opRef() { try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) { /* 舊瀏覽器 */ } return 'op-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12); }
  function more() {
    var k = document.getElementById('gkind').value, el = document.getElementById('gmore');
    var tierSel = '<label class="op-lab" for="gtier">會員等級</label><select class="op-sel" id="gtier">' + TIERS.map(function (t) { return '<option value="' + t[0] + '">' + t[1] + '</option>'; }).join('') + '</select>';
    el.innerHTML = k === 'member' ? tierSel + '<label class="op-lab" for="gdays">幾天</label><input class="op-in" id="gdays" type="number" min="1" max="3650" value="30">'
      : k === 'pass' ? tierSel : k === 'coins' ? '<label class="op-lab" for="gcoins">幾枚虹幣</label><input class="op-in" id="gcoins" type="number" min="1" value="5000">'
      : '<label class="op-lab" for="gitem">素材編號（例如 brush-butter、furniture-rose）</label><input class="op-in" id="gitem">';
  }
  function doGrant(btn) {
    var k = document.getElementById('gkind').value, b = { email: document.getElementById('gmail').value.trim(), note: document.getElementById('gnote').value.trim() };
    if (!b.email) { toast('要填對方的帳號信箱'); document.getElementById('gmail').focus(); return; }
    if (k === 'member') { b.tier = document.getElementById('gtier').value; b.days = Number(document.getElementById('gdays').value) || 30; }
    else if (k === 'pass') b.pass = document.getElementById('gtier').value;
    else if (k === 'coins') b.coins = Number(document.getElementById('gcoins').value) || 0;
    else b.item = document.getElementById('gitem').value.trim();
    var key = JSON.stringify(b);
    if (!GREF || GREF_FOR !== key) { GREF = opRef(); GREF_FOR = key; }
    b.ref = GREF;
    btn.disabled = true;
    api('/admin/grant', b).then(function (r) { GREF = ''; toast(r && r.dup ? '這次操作之前已經送到了，沒有重複送' : '送出了，對方重新打開餘溫就會看到'); btn.disabled = false; pull('stats', '/admin/stats'); }, function (e) { oops(e); btn.disabled = false; });
  }

  // ---------- 試算工具 ----------
  // 會員成本的表跟 supabase/functions/llm/quota.ts 一樣（DAILY、PRICES.month、MONTH_DAYS）；只是試算，不讀資料庫、不改任何設定。
  var CT = [['free', '初見', 50, 0], ['lite', '晨曦', 100, 28], ['plus', '微光', 250, 48], ['twilight', '暮光', 350, 68], ['premium', '星語', 500, 98], ['pro', '星環', 1000, 168], ['infinity', '無垠', 2000, 298]];
  var CALC = { cost: 0.005, use: 30, fee: 0, target: 60 };
  function money2(n) { return (n < 0 ? '−¥' : '¥') + Math.abs(n).toFixed(2); }
  function calcRows() {
    var c = CALC.cost, u = CALC.use / 100, f = CALC.fee / 100, tg = CALC.target / 100;
    return CT.map(function (t) {
      var month = t[2] * 30, rev = t[3] * (1 - f), spend = month * u * c, left = rev - spend, rate = rev > 0 ? left / rev : null;
      var full = month * c, fullRate = rev > 0 ? (rev - full) / rev : null, cap = rev > 0 ? rev * (1 - tg) / month : null;
      return '<tr><td>' + t[1] + '</td><td>' + t[2].toLocaleString('en-US') + '</td><td>' + month.toLocaleString('en-US') + '</td><td>¥' + t[3] + '</td><td>' + money2(rev) + '</td><td>' + money2(spend) + '</td>' +
        '<td class="' + (left < 0 ? 'bad' : '') + '">' + money2(left) + (left < 0 ? ' ⚠' : '') + '</td><td class="' + (rate != null && rate < tg ? 'bad' : '') + '">' + (rate == null ? '不適用' : (rate * 100).toFixed(1) + '%' + (rate < tg ? ' ⚠' : '')) + '</td>' +
        '<td class="' + (fullRate != null && fullRate < tg ? 'bad' : '') + '">' + (fullRate == null ? '不適用' : (fullRate * 100).toFixed(1) + '%' + (fullRate < tg ? ' ⚠' : '')) + '</td><td>' + (cap == null ? '不適用' : '¥' + cap.toFixed(5)) + '</td></tr>';
    }).join('');
  }
  function capLine() { var inf = CT[CT.length - 1], cap = inf[3] * (1 - CALC.fee / 100) * (1 - CALC.target / 100) / (inf[2] * 30); return '最高等級「無垠」如果每天都用到上限，想留 ' + CALC.target + '% 的賺頭，每次對話的成本要低於 <b>¥' + cap.toFixed(5) + '</b>。'; }
  function tools(logged) {
    var box = tabBox();
    box.innerHTML = (logged ? '' : '<p class="op-row"><button type="button" class="op-btn" data-o="relogin">← 回登入畫面</button></p>') + head('tools') +
      chips('tsub', S.tsub, [['member', '會員方案划不划算'], ['creator', '創作者商城分潤']]) + '<div id="opsub"></div>';
    box.setAttribute('data-logged', logged ? '1' : '0');
    if (S.tsub === 'creator') finance(['calc'], !logged); else calc();
  }
  function calc() {
    var box = document.getElementById('opsub');
    var inp = function (k, lab, step, unit) { return '<label class="op-lab" for="oc' + k + '">' + lab + '</label><div class="op-unit"><input class="op-in" id="oc' + k + '" data-calc="' + k + '" type="number" min="0" step="' + step + '" value="' + CALC[k] + '"><span>' + unit + '</span></div>'; };
    box.innerHTML = '<section class="op-card"><h2>會員方案划不划算</h2><p>填你估計的成本，看每個會員等級收的月費夠不夠付對話的花費。這是試算，不是站上真實的數字。</p>' +
      inp('cost', '每回覆一次要花多少錢（付給 AI 模型的費用）', '0.0001', '元／次') + inp('use', '會員平均用掉每月額度的幾成', '1', '%') + inp('fee', '付款平台抽走幾成', '0.1', '%') + inp('target', '希望留下幾成賺頭（毛利率）', '1', '%') +
      '<p class="op-calc-hl" id="ocap">' + capLine() + '</p>' +
      '<div class="op-calc" tabindex="0" role="region" aria-label="各等級試算表（可以左右捲動）"><table><caption>各會員等級每月的收支（人民幣）</caption><thead><tr><th>等級</th><th>每天可聊<br>（次）</th><th>每月可聊<br>（次）</th><th>月費</th><th>實際收到</th><th>對話花費</th><th>剩下<br>（毛利）</th><th>剩幾成<br>（毛利率）</th><th>用到滿<br>剩幾成</th><th>每次成本<br>不能超過</th></tr></thead><tbody id="ocrows">' + calcRows() + '</tbody></table></div>' +
      '<p class="op-fine"><b>怎麼算的：</b>只算一般對話；每月＝每天 × 30；每次對話成本當作一樣（長回覆實際上會多扣次數）；所有等級的使用率當作一樣；實際收到＝月費 ×（1 − 平台抽成）。沒有算進去的：日卡、季費年費折扣、加購的對話包、用虹幣聊天、進階模型、語音／視訊、生圖、伺服器與人力、退款與稅。標 ⚠ 的紅字＝低於你設的賺頭。「初見」是免費等級，只有花費。</p></section>';
  }
  document.addEventListener('input', function (e) {
    var k = e.target && e.target.getAttribute && e.target.getAttribute('data-calc'); if (!k) return;
    var v = Number(e.target.value); if (!(v >= 0)) return;
    CALC[k] = v;
    var rows = document.getElementById('ocrows'); if (rows) rows.innerHTML = calcRows();
    var hl = document.getElementById('ocap'); if (hl) hl.innerHTML = capLine();
  });

  // ---------- 公告：發布後，使用者登入時會看到沒看過的 ----------
  var NT = [];
  function notices() {
    var box = tabBox();
    box.innerHTML = head('notice') + '<section class="op-card"><h2>發一則新的</h2><p>每次改版的更新內容會跟著程式自動出現，不用在這裡發；這裡發的是官方公告、活動、維護通知。</p>' +
      '<label class="op-lab" for="nkind">類型</label><select class="op-sel" id="nkind"><option value="notice">公告</option><option value="event">活動</option><option value="maint">維護</option><option value="update">版本更新</option></select>' +
      '<label class="op-lab" for="ntitle">標題</label><input class="op-in" id="ntitle" maxlength="60">' +
      '<label class="op-lab" for="nbody">內容</label><textarea class="op-ta" id="nbody" maxlength="3000" placeholder="一行一點，例如：・12/10 凌晨 2 點維護 30 分鐘"></textarea>' +
      '<label class="op-check"><input type="checkbox" id="npin"> 置頂（排在最上面）</label>' +
      '<div class="op-row"><button type="button" class="op-btn pri" data-o="nadd">發布</button></div></section><h2 class="op-h2">已經發過的</h2><div id="nlist">' + loadingHtml('公告讀取中') + '</div>';
    api('/admin/notices').then(function (r) { NT = r.list || []; drawNotices(); }, function (e) { var el = document.getElementById('nlist'); if (el) el.innerHTML = stateHtml(e, 'data-o="reload"', '公告讀不到'); });
  }
  function drawNotices() {
    var el = document.getElementById('nlist'); if (!el) return;
    el.innerHTML = NT.length ? NT.map(function (n, i) {
      return '<div class="op-item"><header><span class="op-tag ' + (n.hidden ? 'cancelled' : n.kind === 'maint' ? 'bug' : n.kind === 'event' ? 'paid' : 'review') + '">' + ({ notice: '公告', event: '活動', maint: '維護', update: '更新' }[n.kind] || esc(n.kind)) + '</span><b>' + esc(n.title) + '</b></header>' +
        '<div class="op-meta"><span>' + when(n.at) + ' 發布</span>' + (n.pin ? '<span>置頂中</span>' : '') + (n.hidden ? '<span>已下架（使用者看不到）</span>' : '<span>使用者看得到</span>') + '</div><div class="op-body">' + esc(n.body) + '</div>' +
        '<div class="op-row"><button type="button" class="op-btn" data-o="npin" data-i="' + i + '">' + (n.pin ? '取消置頂' : '置頂') + '</button><button type="button" class="op-btn" data-o="nhide" data-i="' + i + '">' + (n.hidden ? '重新上架' : '下架') + '</button><button type="button" class="op-btn no" data-o="ndel" data-i="' + i + '">刪除</button></div></div>';
    }).join('') : emptyHtml('還沒有發過公告', '在上面填好按「發布」。');
  }
  function saveNotices(msg) { return api('/admin/notices', { list: NT }).then(function (r) { NT = r.list || []; drawNotices(); toast(msg); }, function (e) { oops(e); }); }

  // ---------- 使用者回報 ----------
  // 回報附的版本（診斷資訊裡的 build＝網頁版本；App 版另有 app.build＝第幾版）：直接列在標題下面，不用打開診斷資訊找
  function ver(d) {
    if (!d || !d.build) return '';
    var a = d.app && d.app.build ? ' · ' + ({ android: 'Android', ios: 'iPhone' }[d.app.platform] || esc(d.app.platform || 'App')) + ' 第 ' + esc(d.app.build) + ' 版' : '';
    return '<span>版本：' + esc(d.build) + a + (d.channel === 'beta' ? ' · 內測' : '') + '</span>';
  }
  function feedback() {
    var box = tabBox(), s = D.stats.v || {};
    box.innerHTML = head('feedback') + chips('fst', S.fst, [['new', '新的（還沒看）', s.feedback_new], ['seen', '已讀'], ['doing', '處理中'], ['done', '已解決'], ['wontfix', '不處理'], ['', '全部']]) + '<div id="oplist">' + loadingHtml('回報讀取中') + '</div>';
    api('/admin/feedback?status=' + encodeURIComponent(S.fst) + '&limit=80').then(function (r) {
      var l = r.list || [], el = document.getElementById('oplist'); if (!el) return;
      el.innerHTML = l.length ? l.map(function (f) {
        return '<article class="op-item" id="fb' + f.id + '"><header><span class="op-tag ' + esc(f.kind) + '">' + (FK[f.kind] || esc(f.kind)) + '</span><b>' + esc(f.title || (f.body || '').slice(0, 30)) + '</b></header>' +
          '<div class="op-meta"><span>第 ' + f.id + ' 則</span><span>' + esc(f.email || '（沒有登入帳號）') + '</span>' + (f.contact ? '<span>聯絡方式：' + esc(f.contact) + '</span>' : '') + (f.page ? '<span>在哪個畫面：' + esc(f.page) + '</span>' : '') + ver(f.diag) + '<span>' + when(f.created_at) + '</span><span>' + (FS[f.status] || esc(f.status)) + '</span></div>' +
          '<div class="op-body">' + esc(f.body) + '</div>' +
          (f.has_shot ? '<div class="op-row"><button type="button" class="op-btn" data-o="shot" data-id="' + f.id + '">看對方附的截圖</button></div><div id="shot' + f.id + '"></div>' : '') +
          (f.diag ? '<details><summary>診斷資訊（給工程人員看的原始紀錄）</summary><pre>' + esc(JSON.stringify(f.diag, null, 2)) + '</pre></details>' : '') +
          (f.reply ? '<div class="op-reply">' + esc(f.reply) + '</div>' : '') +
          '<label class="op-lab" for="rp' + f.id + '">回覆（對方會在「我的回報」看到）</label><textarea class="op-ta" id="rp' + f.id + '">' + esc(f.reply || '') + '</textarea>' +
          '<div class="op-row"><label class="op-inl" for="st' + f.id + '">改成</label><select class="op-sel" id="st' + f.id + '" style="width:auto">' + Object.keys(FS).map(function (k) { return '<option value="' + k + '"' + (k === (f.status === 'new' ? 'seen' : f.status) ? ' selected' : '') + '>' + FS[k] + '</option>'; }).join('') + '</select><button type="button" class="op-btn pri" data-o="reply" data-id="' + f.id + '">儲存</button></div></article>';
      }).join('') : emptyHtml(S.fst === 'new' ? '沒有新的回報' : S.fst ? '這個分類沒有回報' : '還沒有人送過回報', S.fst === 'new' ? '都看過了。要找以前的，按上面的「已讀」或「全部」。' : S.fst ? '換一個分類看看。' : '使用者從 App 的「意見回饋」送出後會出現在這裡。');
    }, function (e) { var el = document.getElementById('oplist'); if (el) el.innerHTML = stateHtml(e, 'data-o="reload"', '回報讀不到'); });
  }

  // ---------- 收款碼 ----------
  var TIP = {};
  function tip() {
    var box = document.getElementById('opsub');
    box.innerHTML = '<section class="op-card"><h2>你的收款碼</h2><p>還沒有支付寶／微信的商家帳號時，使用者可以掃你的<b>個人收款碼</b>付款。上傳之後，餘溫的商城會出現「支付寶打賞」「微信打賞」。對方付完，要你在「等你核對的付款」確認後才會開通。</p>' +
      '<div id="tipstate"></div>' +
      '<div class="op-qr"><div class="op-qrbox"><b>支付寶收款碼</b><div id="qa"></div><label>上傳圖片<input type="file" accept="image/*" data-q="alipay" aria-label="上傳支付寶收款碼圖片"></label> <button type="button" class="op-btn no" data-o="qdel" data-k="alipay">移除</button></div>' +
      '<div class="op-qrbox"><b>微信收款碼</b><div id="qw"></div><label>上傳圖片<input type="file" accept="image/*" data-q="wechat" aria-label="上傳微信收款碼圖片"></label> <button type="button" class="op-btn no" data-o="qdel" data-k="wechat">移除</button></div></div>' +
      '<label class="op-lab" for="qname">收款人名稱（給使用者看的，例如工作室名字）</label><input class="op-in" id="qname" maxlength="30">' +
      '<div class="op-row"><button type="button" class="op-btn pri" data-o="qsave">儲存</button></div>' +
      '<p class="op-fine">個人收款碼本來是給個人轉帳用的，收款太多、太頻繁可能被支付寶／微信限制額度；量大了請申請商家帳號，改用官方付款。</p></section>';
    drawTip(true);
    api('/admin/tip').then(function (r) {
      TIP = Object.assign({}, r.tip || {});
      drawTip(); var n = document.getElementById('qname'); if (n) n.value = TIP.name || '';
    }, function (e) { var el = document.getElementById('tipstate'); if (el) el.innerHTML = stateHtml(e, 'data-o="reload"', '目前的收款碼讀不到'); drawTip(false, true); });
    Array.prototype.forEach.call(box.querySelectorAll('input[data-q]'), function (inp) { inp.addEventListener('change', function () { var f = inp.files && inp.files[0]; if (f) squeeze(f).then(function (u) { TIP[inp.getAttribute('data-q')] = u; drawTip(); toast('圖片放好了，按「儲存」才會生效'); }, function (e) { toast(e.message); }); }); });
  }
  function drawTip(wait, failed) {
    [['alipay', 'qa'], ['wechat', 'qw']].forEach(function (k) { var el = document.getElementById(k[1]); if (el) el.innerHTML = TIP[k[0]] && !wait ? '<img src="' + TIP[k[0]] + '" alt="目前的' + (k[0] === 'alipay' ? '支付寶' : '微信') + '收款碼">' : '<div class="none">' + (wait ? '讀取中…' : failed ? '讀不到' : '還沒有上傳') + '</div>'; });
  }
  // 收款碼縮到長邊 720，PNG 太大就改 JPEG
  function squeeze(file) {
    return new Promise(function (res, rej) {
      var img = new Image(), u = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, 720 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u);
        var out = c.toDataURL('image/png'); if (out.length > 650000) out = c.toDataURL('image/jpeg', 0.9);
        if (out.length > 690000) { rej(new Error('圖片太大，換一張小一點的')); return; }
        res(out);
      };
      img.onerror = function () { URL.revokeObjectURL(u); rej(new Error('這張圖讀不出來，換一張試試')); };
      img.src = u;
    });
  }

  function logout(e) { if (window.OpsMarket && window.OpsMarket.stop) window.OpsMarket.stop(); if (window.OpsMonitor) window.OpsMonitor.stop(true); P.reset(); drawer(false); TOKEN = ''; D.ping = null; D.at = 0; ['stats', 'visits', 'lib', 'paid'].forEach(function (k) { D[k] = src(); }); S.libn = 0; sessionStorage.removeItem('warmth.ops.token'); login(e); }
  document.getElementById('op').addEventListener('click', function (e) {
    var b = e.target.closest('[data-o]'); if (!b) return;
    var a = b.getAttribute('data-o');
    if (a === 'login') doLogin();
    else if (a === 'calcOnly') { view.innerHTML = '<div id="optab"></div>'; tools(false); }
    else if (a === 'logout') logout();
    else if (a === 'relogin') { if (TOKEN) logout(); else login(); }
    else if (a === 'refresh') { loadAll(); if (S.tab !== 'home') show(); }
    else if (a === 'reload') show();
    else if (a === 'repull') { var sk = SRC.filter(function (x) { return x[0] === b.getAttribute('data-k'); })[0]; if (sk) { pull(sk[0], sk[2]); if (S.tab === 'home') drawHome(); } }
    else if (a === 'tab') go(b.getAttribute('data-t'));
    else if (a === 'grp') { var gid = b.getAttribute('data-g'); S.open[gid] = !S.open[gid]; saveOpen(); nav(); }
    else if (a === 'menu') drawer(!S.drawer);
    else if (a === 'menu-x') { drawer(false); var mb = document.getElementById('opmenu'); if (mb) mb.focus(); }
    else if (P.click(a, b)) { /* 新頁面（ops-pages.js） */ }
    else if (a === 'goto') { var lt = b.getAttribute('data-l'); if (lt && window.OpsLib && window.OpsLib.open) window.OpsLib.open(lt); var ft = b.getAttribute('data-f'); if (ft && window.OpsForum) window.OpsForum.open(ft); var mt = b.getAttribute('data-mk'); if (mt && window.OpsMarket) window.OpsMarket.open(mt); var st2 = b.getAttribute('data-sc'); if (st2 && window.OpsScr) window.OpsScr.open(st2); go(b.getAttribute('data-t'), b.getAttribute('data-s')); var h = view.querySelector('#optab .op-h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); } }
    else if (a === 'msub') { S.msub = b.getAttribute('data-k'); money(); refocus('[data-o="msub"][data-k="' + S.msub + '"]'); }
    else if (a === 'tsub') { S.tsub = b.getAttribute('data-k'); tools(tabBox().getAttribute('data-logged') !== '0'); refocus('[data-o="tsub"][data-k="' + S.tsub + '"]'); }
    else if (a === 'ost') { S.ost = b.getAttribute('data-k'); orders(); refocus('[data-o="ost"][data-k="' + S.ost + '"]'); }
    else if (a === 'fst') { S.fst = b.getAttribute('data-k'); feedback(); refocus('[data-o="fst"][data-k="' + S.fst + '"]'); }
    else if (a === 'fulfill') {
      if (!window.confirm('確定收到這筆款項了？確認後會馬上開通，沒辦法收回。')) return;
      b.disabled = true;
      api('/admin/fulfill', { code: b.getAttribute('data-c'), note: '營運方確認收款' }).then(function (r) { toast(r.already ? '這筆早就開通了' : '開通了：' + (r.title || '')); loadAll(); orders(); }, function (er) { oops(er); b.disabled = false; });
    }
    else if (a === 'reject') {
      var why = window.prompt('退回的原因（對方會在訂單上看到）', '沒有收到這筆款項'); if (why === null) return;
      api('/admin/reject', { code: b.getAttribute('data-c'), note: why }).then(function () { toast('退回了'); loadAll(); orders(); }, function (er) { oops(er); });
    }
    else if (a === 'shot') { var id = b.getAttribute('data-id'); b.disabled = true; api('/admin/feedback/shot?id=' + id).then(function (r) { var el = document.getElementById('shot' + id); if (el) el.innerHTML = r.shot ? '<img class="op-shot" src="' + r.shot + '" alt="使用者附的截圖">' : '<p class="op-fine">這則回報的截圖已經不在了。</p>'; b.remove(); }, function (er) { oops(er); b.disabled = false; }); }
    else if (a === 'reply') {
      var fid = b.getAttribute('data-id');
      api('/admin/feedback/reply', { id: Number(fid), reply: document.getElementById('rp' + fid).value, status: document.getElementById('st' + fid).value }).then(function () { toast('存好了'); pull('stats', '/admin/stats'); }, function (er) { oops(er); });
    }
    else if (a === 'qsave') {
      var body = { alipay: TIP.alipay || null, wechat: TIP.wechat || null, name: (document.getElementById('qname') || {}).value || '' };
      api('/admin/tip', body).then(function () { toast('存好了，商城幾分鐘內就會出現打賞'); D.ping = null; loadAll(); }, function (er) { oops(er); });
    }
    else if (a === 'qdel') { TIP[b.getAttribute('data-k')] = null; drawTip(); toast('按「儲存」才會生效'); }
    else if (a === 'grant') doGrant(b);
    else if (window.OpsLib && window.OpsLib.click(a, b)) { /* 角色審核（ops-lib.js） */ }
    else if (window.OpsForum && window.OpsForum.click(a, b)) { /* 論壇審核（ops-forum.js） */ }
    else if (window.OpsLink && window.OpsLink.click(a, b)) { /* 好友檢舉（ops-link.js） */ }
    else if (window.OpsMarket && window.OpsMarket.click(a, b)) { /* 市場審核（ops-market.js） */ }
    else if (window.OpsScr && window.OpsScr.click(a, b)) { /* 劇本審核（ops-scr.js） */ }
    else if (window.OpsMonitor && window.OpsMonitor.click(a, b)) { /* 聊天監控（ops-monitor.js） */ }
    else if (window.OpsGift && window.OpsGift.click(a, b)) { /* 贈送（ops-gift.js） */ }
    else if (window.OpsCodes && window.OpsCodes.click(a, b)) { /* 兌換碼（ops-codes.js） */ }
    else if (a === 'nadd') {
      var nt = document.getElementById('ntitle').value.trim(); if (!nt) { toast('要有標題'); document.getElementById('ntitle').focus(); return; }
      NT.unshift({ kind: document.getElementById('nkind').value, title: nt, body: document.getElementById('nbody').value, pin: document.getElementById('npin').checked, at: new Date().toISOString() });
      saveNotices('發布了，使用者下次登入會看到').then(function () { var t1 = document.getElementById('ntitle'), t2 = document.getElementById('nbody'); if (t1) t1.value = ''; if (t2) t2.value = ''; });
    }
    else if (a === 'npin' || a === 'nhide' || a === 'ndel') {
      var ni = +b.getAttribute('data-i'); if (!NT[ni]) return;
      if (a === 'ndel') { if (!confirm('刪除「' + NT[ni].title + '」？刪掉就沒有了。')) return; NT.splice(ni, 1); } else if (a === 'npin') NT[ni].pin = !NT[ni].pin; else NT[ni].hidden = !NT[ni].hidden;
      saveNotices('更新了');
    }
  });

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S.drawer) { drawer(false); var mb = document.getElementById('opmenu'); if (mb) mb.focus(); } });
  window.addEventListener('hashchange', function () { var t = fromHash(); if (t && t !== S.tab && document.getElementById('opnav')) go(t); });

  // ---------- 一打開 ----------
  if (!TOKEN) { login(); return; }
  // 這個分頁之前登入過：先確認金鑰還能用。確認中有畫面、有逾時，失敗會回登入畫面並說原因
  view.innerHTML = loadingHtml('正在跟後端確認金鑰');
  api('/admin/ping').then(function (r) { D.ping = r; home(); }, function (e) { TOKEN = ''; sessionStorage.removeItem('warmth.ops.token'); login(e); });
})();
