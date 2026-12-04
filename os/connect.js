/* 餘溫 萬物互聯 · 連接中心
   ------------------------------------------------------------------
   手機螢幕小，所以不放 Tab 欄：第一層是一張清單，點進去是一整頁，左上角退回來。
     服務   想接的第三方服務清單，每一個都標真正的狀態（可連、只能跳轉、要官方授權、不可用）
     MCP    自己加 MCP Server：填網址與金鑰、測連線、探索工具、開關、刪除
     權限   七項權限的開關；交易類（下單、付款、發文）就算開了也每次都要你點頭
     任務   任務中心與操作紀錄

   這一頁不會假裝任何事。沒部署轉送函式就說沒部署；平台沒開介面就說只能跳過去。 */
(function () {
  'use strict';
  var W = window.WOS, M = window.WMCP;
  var root = document.getElementById('cnroot');
  var view = document.getElementById('cnview');
  var sheetWrap = document.getElementById('cnsheet');
  var toastEl = document.getElementById('cntoast');
  var S = { page: '', relay: null, busy: false };   // page: '' 是第一層清單

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var tT = 0;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 3000); }
  function svg(d, cls) { return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : '') + '>' + d + '</svg>'; }
  function when(t) {
    if (!t) return '';
    var d = Date.now() - t;
    if (d < 60000) return '剛剛';
    if (d < 3600000) return Math.floor(d / 60000) + ' 分鐘前';
    if (d < 86400000) return Math.floor(d / 3600000) + ' 小時前';
    return new Date(t).toLocaleDateString();
  }
  var IC = {
    chev: '<path d="M9 5l7 7-7 7"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    ok: '<path d="M4 12.5l5 5L20 6.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    plug: '<path d="M9 3v6M15 3v6M7.5 9h9v3a4.5 4.5 0 0 1-9 0zM12 16.5V21"/>',
    trash: '<path d="M4.5 6.5h15M9.5 6.5V4.5h5v2M7 6.5l1 14h8l1-14"/>',
    spin: '<path d="M12 4a8 8 0 1 0 8 8"/>'
  };

  /* ---------- 服務清單 ----------
     state 的意思（這四個字就是真的狀態，不是裝飾）：
       jump   平台沒有可用的公開介面，只能用官方連結跳過去，在那邊完成，回來再聊
       mcp    已經有（或可能有）MCP／官方 API，但要自己去申請、再到「MCP」分頁加進來
       oauth  要官方 OAuth 授權才能做，而且要企業資質或合作，個人開發者現在拿不到
       none   目前沒有可行的接法 */
  var CATS = [
    { k: 'food', n: '外賣與美食', mod: 'WARMTH FOOD', d: '搜尋餐廳、推薦餐點、建立購物車、追蹤訂單', items: [
      { n: '美團', u: 'https://www.meituan.com/', s: 'self', w: '官方沒有給一般 App 的點餐介面。社群的 Meituan-Mcp-Server 用你自己的登入狀態操作美團 H5：找店、看菜單、加購物車（結算作者還沒做）', k: 'meituan' },
      { n: '餓了麼', u: 'https://www.ele.me/', s: 'oauth', w: '同上，要企業合作才拿得到下單介面' },
      { n: 'Uber Eats', u: 'https://www.ubereats.com/', s: 'oauth', w: 'Eats Marketplace API 只給餐廳與合作商' },
      { n: 'foodpanda', u: 'https://www.foodpanda.com/', s: 'jump', w: '沒有公開的點餐介面' }
    ] },
    { k: 'ride', n: '出行與打車', mod: 'WARMTH GO', d: '查詢路線、預估車資、建立叫車請求', items: [
      { n: '滴滴出行', u: 'https://www.didiglobal.com/', s: 'oauth', w: '開放平台要企業簽約' },
      { n: '高德地圖', u: 'https://www.amap.com/', s: 'mcp', w: '高德有公開的 Web 服務 API（要自己申請 key），路線與地點查詢可以接；叫車不行' },
      { n: 'Uber', u: 'https://www.uber.com/', s: 'oauth', w: 'Rides API 已經收回，只給合作夥伴' },
      { n: 'Grab', u: 'https://www.grab.com/', s: 'oauth', w: '只給合作夥伴' }
    ] },
    { k: 'video', n: '短影片與社交', mod: 'WARMTH WATCH', d: '搜尋影片、分享內容、共同觀看、整理收藏', items: [
      { n: '抖音', u: 'https://www.douyin.com/', s: 'self', w: '官方 MCP 只開給企業。社群的 douyin_mcp 用你自己的 Cookie 讀搜尋、影片、評論、推薦流；Douyin-mcp 用你自己掃碼登入的瀏覽器讀私信、發私信', k: 'douyin' },
      { n: 'TikTok', u: 'https://www.tiktok.com/', s: 'jump', w: '同抖音。有官方嵌入播放器，但要逐支影片取得 oEmbed' },
      { n: 'bilibili', u: 'https://www.bilibili.com/', s: 'ready', w: '已經能用：一起看可以嵌入播放、讀公開的簡介與彈幕', go: 'Watch.html' },
      { n: '小紅書', u: 'https://www.xiaohongshu.com/', s: 'jump', w: '沒有公開的內容介面' }
    ] },
    { k: 'shop', n: '電商購物', mod: 'WARMTH SHOP', d: '商品搜尋、比價、購物車、物流追蹤', items: [
      { n: '淘寶', u: 'https://www.taobao.com/', s: 'oauth', w: '淘寶開放平台要企業資質與類目權限' },
      { n: '京東', u: 'https://www.jd.com/', s: 'oauth', w: '宙斯開放平台要企業資質' },
      { n: '拼多多', u: 'https://www.pinduoduo.com/', s: 'oauth', w: '只給商家與服務商' },
      { n: '蝦皮', u: 'https://shopee.tw/', s: 'oauth', w: 'Open Platform 只給賣家與服務商' },
      { n: 'Amazon', u: 'https://www.amazon.com/', s: 'oauth', w: 'PA-API 要先有聯盟資格並持續有銷售' }
    ] },
    { k: 'music', n: '音樂娛樂', mod: 'WARMTH MUSIC', d: '歌曲搜尋、歌單管理、播放控制', items: [
      { n: '網易雲音樂', u: 'https://music.163.com/', s: 'ready', w: '已經能用：搜歌、播放、歌詞，歌名下面就看得到點讚量（紅心數）、評論數、分享數；評論每一條都附被讚幾次；按一下就收進你自己的歌單或紅心（都用你自己掃碼登入的帳號，存在你自己的電腦上）', go: 'Music.dc.html' },
      { n: 'QQ 音樂', u: 'https://y.qq.com/', s: 'oauth', w: '沒有對外的播放介面' },
      { n: 'Spotify', u: 'https://open.spotify.com/', s: 'mcp', w: 'Web API 可以搜尋與管理歌單；播放要 Premium 帳號，而且要自己申請 App' },
      { n: 'Apple Music', u: 'https://music.apple.com/', s: 'mcp', w: 'MusicKit 要開發者帳號（年費）' }
    ] },
    { k: 'life', n: '生活與辦公', mod: 'WARMTH MAIL / CALENDAR / FILES', d: '管理行程、整理文件、搜尋郵件', items: [
      { n: 'Google Calendar', u: 'https://calendar.google.com/', s: 'mcp', w: '有公開 API 與現成的 MCP Server，自己申請 OAuth 就能接' },
      { n: 'Gmail', u: 'https://mail.google.com/', s: 'mcp', w: '同上。讀信要通過 Google 的敏感範圍審核' },
      { n: 'Notion', u: 'https://www.notion.so/', s: 'mcp', w: 'Notion 有官方 MCP Server，填網址和 token 就能接' },
      { n: 'Google Drive', u: 'https://drive.google.com/', s: 'mcp', w: '有公開 API 與現成的 MCP Server' }
    ] },
    { k: 'trip', n: '旅遊與住宿', mod: 'WARMTH TRAVEL', d: '查詢住宿、交通、景點及旅遊規劃', items: [
      { n: '攜程', u: 'https://www.ctrip.com/', s: 'oauth', w: '只給合作方' },
      { n: 'Trip.com', u: 'https://www.trip.com/', s: 'oauth', w: '只給合作方' },
      { n: 'Booking.com', u: 'https://www.booking.com/', s: 'oauth', w: 'Demand API 要申請並簽約' },
      { n: 'Airbnb', u: 'https://www.airbnb.com/', s: 'none', w: '已經沒有對外的公開 API' }
    ] }
  ];
  var ST = {
    ready: { n: '已連接', c: 'ok' },
    mcp: { n: '可自己接', c: 'mcp' },
    jump: { n: '只能跳轉', c: 'jump' },
    oauth: { n: '需要官方授權', c: 'wait' },
    self: { n: '自己接（非官方）', c: 'self' },
    none: { n: '服務不可用', c: 'no' }
  };

  /* ---------- 第一層：一張清單 ---------- */
  var PAGES = {
    cap: { n: '能力中心', kick: 'CAPABILITIES', d: 'TA 現在真的做得到哪些事：每一項在這台裝置上的狀態' },
    hub: { n: '服務', kick: 'SERVICES', d: '想接的第三方服務，和它們現在真正的狀態' },
    mcp: { n: 'MCP Server', kick: 'MCP', d: '自己加一台，餘溫會真的連上去問它有哪些工具' },
    perm: { n: '工具權限', kick: 'PERMISSIONS', d: 'TA 可以做到哪裡；交易類每次都要你點頭' },
    task: { n: '任務與紀錄', kick: 'ACTIVITY', d: 'TA 做過什麼，包含被擋下來的' }
  };
  function home() {
    var r = S.relay, list = M.servers(), p = M.perms(), on = 0, ts = M.tasks();
    M.PERMS.forEach(function (x) { if (p[x.k]) on++; });
    var live = list.filter(function (x) { return x.on; }).length;
    var pend = ts.filter(function (t) { return t.state === 'confirm' || t.state === 'wait_auth'; }).length;
    var h = '<div class="cn-hero"><h1>讓 TA 真的幫得上忙。</h1><p>餘溫可以透過 MCP、官方 API 和授權帳號去完成現實裡的事。每一項都標著它<b>現在</b>真正的狀態——還沒接上的，就寫沒接上。</p></div>';
    var cls = r && r.ok ? 'ok' : 'no';
    h += '<div class="cn-relay ' + cls + '">' + svg(r && r.ok ? IC.ok : IC.x) +
      '<div><b>' + (r && r.ok ? 'MCP 轉送已就緒' : 'MCP 轉送還沒接上') + '</b><small>' +
      esc(r && r.ok ? '可以連外部 MCP Server 了。' : (r ? r.msg : '檢查中…')) + '</small></div>' +
      (r && !r.ok ? '<button type="button" class="cn-mini" data-c="recheck">重試</button>' : '') + '</div>';
    var badge = { hub: '', mcp: live ? live + ' 台啟用中' : (list.length ? list.length + ' 台（都關著）' : ''), perm: on + ' / ' + M.PERMS.length, task: pend ? pend + ' 件待處理' : (ts.length ? ts.length + ' 筆' : '') };
    h += '<div class="cn-list">';
    ['cap', 'hub', 'mcp', 'perm', 'task'].forEach(function (k) {
      var it = PAGES[k];
      h += '<button type="button" class="cn-item" data-c="go" data-p="' + k + '">' +
        '<span><b>' + esc(it.n) + '</b><small>' + esc(it.d) + '</small></span>' +
        (badge[k] ? '<i class="cn-badge' + (k === 'task' && pend ? ' hot' : '') + '">' + esc(badge[k]) + '</i>' : '') +
        svg(IC.chev, 'cv') + '</button>';
    });
    h += '</div>';
    h += '<p class="cn-foot">餘溫不會去繞過平台的登入驗證、年齡限制或存取限制。沒有開放介面的服務，用官方連結把你帶過去，在原本的 App 裡完成，不會做一個只能看的假功能。</p>';
    return h;
  }

  /* ---------- 能力中心：TA 現在真的做得到哪些事 ----------
     s：ok 可以用｜set 要先設定／授權｜jump 只能帶你過去｜todo 還沒做｜no 這個平台不開放
     t：對應 yw-phone-tools.js 的工具；有的話用這台裝置現場偵測的結果蓋過 s（不寫死） */
  var CAP_ST = { ok: ['可以用', 'ok'], set: ['要先設定', 'wait'], jump: ['只能帶你過去', 'jump'], todo: ['還沒做', 'no'], no: ['系統不開放', 'no'] };
  var CAP = [
    { n: '手機控制中心', e: 'PHONE', items: [
      { n: '開啟應用程式', t: 'app.open', go: 'PhoneAgent.html', w: 'iPhone 用網址或捷徑打開；Android App 版直接打開' },
      { n: '截圖、畫面辨識', t: 'screen.analyze', go: 'PhoneAgent.html', w: '你分享畫面或截圖給 TA 看，TA 讀字、翻譯、解釋' },
      { n: '音量調整', s: 'no', w: 'iPhone 不讓網頁和一般 App 改系統音量；音樂播放器裡的音量可以調' },
      { n: '授權操作', s: 'no', w: '替你在別的 App 裡點、滑、打字：iPhone 不開放；Android 版暫緩（見 GUI Agent 第二階段）' },
      { n: '自動化捷徑', t: 'shortcut', go: 'Shortcuts.html', w: '照步驟建好 iPhone 捷徑，TA 就能叫它做事' }
    ] },
    { n: '網路與瀏覽器', e: 'WEB', items: [
      { n: '瀏覽網頁', t: 'app.openPage', w: '在新分頁打開 https 網頁' },
      { n: '翻譯', t: 'screen.translate', go: 'PhoneAgent.html', w: '翻譯你分享的畫面' },
      { n: '網頁搜尋', s: 'todo', w: '要接一個搜尋 API（例如 Brave、Tavily），需要金鑰' },
      { n: '讀取文章、資料整理', s: 'todo', w: '跟網頁搜尋一起做：抓公開網頁的正文，再整理重點' }
    ] },
    { n: '生活', e: 'LIFE', items: [
      { n: '地圖導航', t: 'navigation.open', go: 'PhoneAgent.html', w: '打開地圖 App 帶你去；路線在地圖 App 裡看' },
      { n: '外賣查詢', s: 'set', go: '@hub', w: '平台沒有公開點餐介面；美團可以用社群 MCP 在你自己的電腦上接' },
      { n: '叫車', s: 'jump', go: '@hub', w: '滴滴、Uber 的介面只給企業；只能帶你去它們的 App' },
      { n: '天氣查詢', s: 'todo', w: '主畫面的天氣是「新霓市」的劇情天氣，不是真實天氣' },
      { n: '購物清單', s: 'todo', w: '' }
    ] },
    { n: '影音', e: 'MEDIA', items: [
      { n: 'B站、共同觀看', s: 'ok', go: 'Watch.html', w: '一起看：嵌入播放、讀公開簡介與彈幕，TA 陪你看、發彈幕' },
      { n: '音樂播放、播放清單', s: 'ok', go: 'Music.dc.html', w: '網易雲：搜歌、播放、歌詞、歌單（要家裡那台音樂伺服器開著）' },
      { n: '系統音樂控制', t: 'media.play', go: 'PhoneAgent.html', w: '播放、暫停、切歌；iPhone 走捷徑' },
      { n: '抖音', s: 'set', w: '官方抖音 CLI：可以讀你的作品和收藏；官方播放器能嵌入播放。還在接，要你掃碼授權' },
      { n: '影片資訊', s: 'ok', go: 'Watch.html', w: '貼 B站、YouTube 連結就讀得到標題與簡介' }
    ] },
    { n: '時間與排程', e: 'TIME', items: [
      { n: '新增行事曆', t: 'calendar.create', go: 'PhoneAgent.html', w: '建一個行事曆活動，你按確認才加' },
      { n: '查看日程、查空閒', s: 'todo', w: 'iPhone 要 App 版的 EventKit；或接 Google 日曆' },
      { n: '提醒事項', s: 'todo', w: 'iPhone 要 App 版的 EventKit' },
      { n: '鬧鐘、計時', t: 'alarm.create', go: 'PhoneAgent.html', w: '設系統鬧鐘或開始計時' },
      { n: '背景事件', s: 'todo', w: 'iOS BackgroundTasks／Android WorkManager，要 App 版' },
      { n: '角色日程', s: 'ok', w: '每個角色都有自己的作息，主畫面看得到 TA 現在在做什麼' }
    ] }
  ];
  var CORE = [
    { n: '郵箱', d: '查看收件箱、讀取郵件、撰寫草稿', s: 'set', w: '草稿可以（擬好交給郵件 App，你自己按送出）；讀信要接 Gmail 並通過 Google 審核' },
    { n: '日曆', d: '查看日程、新增日程、查詢空閒時間', s: 'set', w: '新增可以；查看與空閒還沒做' },
    { n: '天氣', d: '即時天氣、未來預報', s: 'todo', w: '還沒接真實天氣' },
    { n: '網頁', d: '搜尋、讀取網頁、整理資訊', s: 'set', w: '能開網頁；搜尋與整理還沒做' },
    { n: '音樂', d: '搜尋歌曲、播放、暫停、切歌', s: 'ok', w: '網易雲已經接好', go: 'Music.dc.html' },
    { n: '影片', d: '搜尋影片、共同觀看', s: 'ok', w: '共同觀看可以；站內搜尋還沒做', go: 'Watch.html' },
    { n: '手機', d: '啟動 App、執行已授權捷徑', s: 'ok', w: '開 App 與捷徑都要你先授權', go: 'Shortcuts.html' },
    { n: '外賣', d: '查詢餐廳、菜單、建立待確認訂單', s: 'set', w: '只有社群 MCP 可以接；下單付款永遠在外賣 App 裡你自己完成', go: '@hub' }
  ];
  var PLAT = [
    ['啟動應用', 'Intent', 'URL Scheme／捷徑', 'app.open'],
    ['畫面讀取', '授權截圖', '系統允許的分享方式', 'screen.analyze'],
    ['UI 操作', '受限且明確授權的操作', 'App Intents 等受限方式', ''],
    ['音樂控制', 'MediaSession', '系統媒體介面', 'media.play'],
    ['提醒事項', '原生 API', 'EventKit', ''],
    ['檔案管理', '授權目錄', 'Files／Document Picker', 'file.select'],
    ['背景任務', 'WorkManager', 'BackgroundTasks', ''],
    ['外賣、叫車', '官方 API／Deep Link', '官方 API／Deep Link', '']
  ];
  function capTools() { try { var T = window.top.YWPhoneTools; if (T) return T; } catch (e) { /* 略過 */ } return window.YWPhoneTools || null; }
  // 這台裝置現場的狀態：有對應工具就問工具；沒有就用清單上的
  function capState(it) {
    var T = capTools();
    if (it.t === 'shortcut') {
      if (!T) return ['set', ''];
      var d = T.device;
      return d.os === 'ios' ? ['set', '到「捷徑與收件匣」照步驟建好'] : ['no', '捷徑是 iPhone／iPad 的功能'];
    }
    if (it.t) {
      if (!T) return ['set', ''];
      var r = T.status(it.t) || {};
      return [r.state === 'ready' ? 'ok' : r.state === 'needs' ? 'set' : 'no', r.reason || ''];
    }
    return [it.s || 'todo', ''];
  }
  function capTag(k) { var x = CAP_ST[k] || CAP_ST.todo; return '<i class="cn-tag ' + x[1] + '">' + x[0] + '</i>'; }
  function capTab() {
    var T = capTools(), dv = T ? T.device : null, cnt = { ok: 0, set: 0, other: 0 };
    var rows = '';
    CAP.forEach(function (c) {
      rows += '<section class="cn-cat"><h3>' + esc(c.n) + ' <small>' + esc(c.e) + '</small></h3>';
      c.items.forEach(function (it) {
        var st = capState(it), k = st[0], why = st[1] || it.w;
        if (k === 'ok') cnt.ok++; else if (k === 'set') cnt.set++; else cnt.other++;
        var tgt = it.go ? (it.go === '@hub' ? ' data-c="go" data-p="hub"' : ' data-c="app" data-p="' + esc(it.go) + '"') : '';
        rows += '<' + (tgt ? 'button type="button"' : 'div') + ' class="cn-srv"' + tgt + '><span class="nm"><b>' + esc(it.n) + '</b>' + (why ? '<small>' + esc(why) + '</small>' : '') + '</span>' + capTag(k) + (tgt ? svg(IC.chev, 'cv') : '') + '</' + (tgt ? 'button' : 'div') + '>';
      });
      rows += '</section>';
    });
    var h = '<p class="cn-lead">' + (!T ? '從餘溫主畫面打開這一頁，才看得到手機相關功能在這台裝置上的即時狀態。' : '') + (dv ? '這台是' + esc(dv.os === 'ios' ? 'iPhone／iPad' : dv.os === 'android' ? 'Android' : '電腦') + (dv.native ? ' 的 App 版' : ' 的瀏覽器') + '。' : '') +
      '下面每一項都是 TA <b>現在</b>真的做得到的程度：可以用 ' + cnt.ok + ' 項、要先設定 ' + cnt.set + ' 項、其他 ' + cnt.other + ' 項還不行。做不到的就寫做不到。</p>';
    h += '<section class="cn-cat"><h3>八個核心服務 <small>CORE</small></h3><div class="cn-core">' + CORE.map(function (c) {
      var tgt = c.go ? (c.go === '@hub' ? ' data-c="go" data-p="hub"' : ' data-c="app" data-p="' + esc(c.go) + '"') : '';
      return '<' + (tgt ? 'button type="button"' : 'div') + ' class="cn-cc"' + tgt + '><span class="hd"><b>' + esc(c.n) + '</b>' + capTag(c.s) + '</span><small>' + esc(c.d) + '</small><em>' + esc(c.w) + '</em></' + (tgt ? 'button' : 'div') + '>';
    }).join('') + '</div></section>';
    h += rows;
    h += '<section class="cn-cat"><h3>兩個平台怎麼做 <small>ANDROID · iOS</small></h3><div class="cn-plat"><div class="r h"><span>能力</span><span>Android</span><span>iOS</span><span>這台</span></div>' + PLAT.map(function (r) {
      var k = r[3] ? capState({ t: r[3] })[0] : (r[0] === 'UI 操作' ? 'no' : 'todo');
      return '<div class="r"><span><b>' + esc(r[0]) + '</b></span><span>' + esc(r[1]) + '</span><span>' + esc(r[2]) + '</span><span>' + capTag(k) + '</span></div>';
    }).join('') + '</div></section>';
    h += '<p class="cn-foot">付款、驗證碼、密碼、年齡確認一律交給你自己。TA 不會繞過任何平台的登入、驗證或存取限制。</p>';
    return h;
  }

  /* ---------- 服務 ---------- */
  function hub() {
    var h = '<p class="cn-lead">下面每一項都標著它現在真正的狀態。</p>';
    CATS.forEach(function (c) {
      h += '<section class="cn-cat"><h3>' + esc(c.n) + '</h3><p class="cn-cd">' + esc(c.d) + '</p>';
      c.items.forEach(function (it) {
        var st = ST[it.s] || ST.none;
        h += '<button type="button" class="cn-srv" data-c="srv" data-k="' + esc(c.k) + '" data-n="' + esc(it.n) + '">' +
          '<span class="nm"><b>' + esc(it.n) + '</b><small>' + esc(it.w) + '</small></span>' +
          '<i class="cn-tag ' + st.c + '">' + st.n + '</i>' + svg(IC.chev, 'cv') + '</button>';
      });
      h += '</section>';
    });
    h += '<p class="cn-foot">這份清單是「想接」的服務，不代表這些平台現在都提供公開介面。</p>';
    return h;
  }
  // 社群的 MCP Server：跑在你自己的電腦上，餘溫要連得到還需要一條對外的通道
  var SELF = {
    douyin: [
      ['裝起來', 'hhy5562877/douyin_mcp（讀搜尋、影片、評論、推薦流，8 個工具）或 Lozzi1910/Douyin-mcp（讀私信、發私信，4 個工具）'],
      ['自己登入一次', '前者要把你自己的抖音 Cookie 存成 cookies.txt；後者第一次啟動會叫你用手機掃碼。這一步餘溫不插手'],
      ['包成 HTTP', '它們都是 stdio 的，瀏覽器碰不到：用 tools/mcp-bridge/bridge.mjs 包起來，記得加 --token'],
      ['開一條 HTTPS 通道', 'Cloudflare Tunnel 或 ngrok 之類，拿到一個 https 網址'],
      ['加進來', '把那個網址和 token 填進「MCP Server」。發私信屬於「公開發文」，每一次都還是要你點頭']
    ],
    meituan: [
      ['裝起來', 'LewisChen1219/Meituan-Mcp-Server-WIP（找店、滑動、進店、加購物車，4 個工具）。作者自己標 Beta，結算還沒做'],
      ['自己登入一次', '跑 save_auth_meituan.py，在它開的瀏覽器裡自己登入美團，存成 auth_meituan.json。這一步餘溫不插手'],
      ['包成 HTTP', 'stdio 的，用 tools/mcp-bridge/bridge.mjs 包起來，記得加 --token'],
      ['開一條 HTTPS 通道', 'Cloudflare Tunnel 或 ngrok 之類，拿到一個 https 網址'],
      ['加進來', '填進「MCP Server」。加購物車算「建立購物車」，要你自己打開那項權限；真的下單、付款永遠是你在美團 App 裡自己完成']
    ]
  };
  function selfSteps(k) {
    var l = SELF[k];
    if (!l) return '';
    var h = '<p class="cn-sline">這台要跑在你自己的電腦上。五步：</p><ol class="cn-steps">';
    l.forEach(function (x) { h += '<li><b>' + esc(x[0]) + '</b><small>' + esc(x[1]) + '</small></li>'; });
    return h + '</ol>';
  }

  function srvSheet(ck, nm) {
    var c = CATS.filter(function (x) { return x.k === ck; })[0];
    var it = c && c.items.filter(function (x) { return x.n === nm; })[0];
    if (!it) return;
    var st = ST[it.s] || ST.none;
    var h = '<div class="cn-shead"><h3>' + esc(it.n) + '</h3><i class="cn-tag ' + st.c + '">' + st.n + '</i></div>' +
      '<p class="cn-sdesc">' + esc(it.w) + '</p>';
    if (it.s === 'ready' && it.go) h += '<button type="button" class="cn-go" data-c="app" data-p="' + esc(it.go) + '">在餘溫裡打開</button>';
    else if (it.s === 'mcp') h += '<p class="cn-sline">自己去申請好之後，到「MCP」分頁把 Server 加進來，TA 就用得到了。</p><button type="button" class="cn-go" data-c="go" data-p="mcp" data-first>去加一台 MCP Server</button>';
    else if (it.s === 'none') h += '<p class="cn-sline">目前沒有可行的接法。有了會補上。</p>';
    else if (it.s === 'self') h += selfSteps(it.k) + '<button type="button" class="cn-go" data-c="go" data-p="mcp" data-first>接好了，去加進來</button>';
    if (it.u) h += '<a class="cn-link" href="' + esc(it.u) + '" target="_blank" rel="noopener noreferrer">' + svg(IC.ext) + '到 ' + esc(it.n) + ' 官網' + (it.s === 'jump' || it.s === 'oauth' ? '（在那邊完成，回來再跟 TA 說）' : '') + '</a>';
    h += '<p class="cn-note">' + (it.s === 'self'
      ? '這是社群寫的，不是官方介面：它用的是你自己的登入狀態。登入要你自己做一次，餘溫不會去繞過登入驗證、年齡限制或存取限制。用不用、出了什麼事，是你自己的帳號在承擔。'
      : '餘溫不會去繞過平台的登入驗證、年齡限制或存取限制。') + '</p>';
    openSheet(h, it.n);
  }

  /* ---------- MCP 分頁 ---------- */
  function mcpTab() {
    var list = M.servers(), r = S.relay, h = '';
    h += '<p class="cn-lead">填網址和金鑰，餘溫會真的連上去問它有哪些工具。金鑰只存在這台裝置上，不會上傳到餘溫的伺服器。</p>';
    if (r && !r.ok) h += '<div class="cn-relay no">' + svg(IC.x) + '<div><b>還不能連</b><small>' + esc(r.msg) + '</small></div><button type="button" class="cn-mini" data-c="recheck">重試</button></div>' +
      (r.why === 'nofn' ? '<p class="cn-note">轉送函式的原始碼在 <code>supabase/functions/mcp/</code>，部署時記得把 Verify JWT 開著。</p>' : '');
    h += '<button type="button" class="cn-add" data-c="new">' + svg(IC.plus) + '新增 MCP Server</button>';
    if (!list.length) h += '<p class="cn-empty">還沒有加過。Notion、Google Calendar、高德這類服務都有現成的 MCP Server，申請好之後貼進來就能用。</p>';
    list.forEach(function (s) {
      var n = (s.tools || []).length;
      h += '<div class="cn-mcp' + (s.on ? ' on' : '') + '">' +
        '<div class="hd"><b>' + esc(s.name || (s.info && s.info.name) || 'MCP Server') + '</b>' +
        '<button type="button" class="cn-sw" role="switch" data-c="toggle" data-id="' + esc(s.id) + '" aria-checked="' + !!s.on + '" aria-label="啟用"></button></div>' +
        '<small class="url">' + esc(s.url) + '</small>' +
        (s.err ? '<p class="bad">' + svg(IC.x) + esc(s.err) + '</p>'
          : s.info ? '<p class="good">' + svg(IC.ok) + esc((s.info.name || '已連上') + (s.info.version ? ' ' + s.info.version : '')) + '　協定 ' + esc(s.info.proto || '?') + '</p>' : '') +
        '<div class="row">' +
        '<button type="button" class="cn-mini" data-c="test" data-id="' + esc(s.id) + '">測連線</button>' +
        (n ? '<button type="button" class="cn-mini" data-c="tools" data-id="' + esc(s.id) + '">' + n + ' 個工具</button>' : '') +
        '<button type="button" class="cn-mini" data-c="edit" data-id="' + esc(s.id) + '">編輯</button>' +
        '<button type="button" class="cn-mini dim" data-c="del" data-id="' + esc(s.id) + '">' + svg(IC.trash) + '</button>' +
        '</div>' + (s.at ? '<small class="ago">加入於 ' + when(s.at) + '</small>' : '') + '</div>';
    });
    h += '<p class="cn-foot">金鑰存在這台裝置的瀏覽器裡（換裝置要重填），呼叫時才交給轉送函式帶給那台 Server；轉送函式不會記錄它。伺服器端的加密保管還沒做。</p>';
    return h;
  }
  function editSheet(id) {
    var s = id ? M.server(id) : null;
    var h = '<div class="cn-shead"><h3>' + (s ? '編輯' : '新增') + ' MCP Server</h3></div>' +
      '<div class="cn-field"><label for="cnname">名字</label><input id="cnname" maxlength="40" placeholder="例如：Notion" value="' + esc(s ? s.name : '') + '" data-first></div>' +
      '<div class="cn-field"><label for="cnurl">網址（Streamable HTTP，要 https）</label><input id="cnurl" type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://mcp.example.com/mcp" value="' + esc(s ? s.url : '') + '"></div>' +
      '<div class="cn-field"><label for="cnauth">金鑰（選填）</label><input id="cnauth" type="password" autocomplete="off" placeholder="貼上 token，會自動加 Bearer" value="' + esc(s ? s.auth : '') + '"></div>' +
      '<p class="cn-note">只接受 https，而且不能指向內網或本機位址。</p>' +
      '<button type="button" class="cn-go" data-c="save" data-id="' + esc(id || '') + '">儲存並測連線</button>';
    openSheet(h, s ? '編輯 MCP Server' : '新增 MCP Server');
  }
  function toolsSheet(id) {
    var s = M.server(id); if (!s) return;
    var p = M.perms();
    var h = '<div class="cn-shead"><h3>' + esc(s.name || 'MCP') + ' 的工具</h3></div>' +
      '<p class="cn-sdesc">餘溫照工具的名字、說明和它自己標的提示，判斷每個工具屬於哪一項權限。看不懂的一律當成要你確認的那一類。</p>';
    (s.tools || []).forEach(function (t) {
      var it = M.PERMS.filter(function (x) { return x.k === t.need; })[0];
      var on = p[t.need];
      h += '<div class="cn-tool' + (on ? '' : ' off') + '"><b>' + esc(t.title || t.name) + '</b><code>' + esc(t.name) + '</code>' +
        (t.desc ? '<p>' + esc(t.desc.slice(0, 160)) + '</p>' : '') +
        '<i class="cn-tag ' + (on ? (M.ALWAYS[t.need] ? 'wait' : 'ok') : 'no') + '">' + esc(it ? it.n : t.need) + (on ? (M.ALWAYS[t.need] ? '・每次確認' : '') : '・未開放') + '</i></div>';
    });
    if (!(s.tools || []).length) h += '<p class="cn-empty">還沒探索到工具。按「測連線」再試一次。</p>';
    openSheet(h, '工具');
  }

  /* ---------- 權限分頁 ---------- */
  function permTab() {
    var p = M.perms(), on = 0;
    M.PERMS.forEach(function (x) { if (p[x.k]) on++; });
    var h = '<p class="cn-lead">預設只開兩項唯讀的；會動到錢或會被別人看到的都關著。交易類的三項就算打開，每一次還是要你點頭才會送出去。</p>';
    h += '<div class="cn-count"><b>' + on + ' / ' + M.PERMS.length + '</b><small>已啟用</small></div>';
    M.PERMS.forEach(function (x) {
      h += '<button type="button" class="cn-row' + (x.risk === 2 ? ' risk' : '') + '" role="switch" data-c="perm" data-k="' + x.k + '" aria-checked="' + !!p[x.k] + '">' +
        '<span><b>' + esc(x.n) + '</b><small>' + esc(x.d) + '</small></span><i class="cn-sw" aria-hidden="true"></i></button>';
    });
    h += '<p class="cn-foot">權限存在這台裝置上。關掉某一項之後，屬於那一項的工具 TA 就看不到、也呼叫不了。</p>';
    return h;
  }

  /* ---------- 任務分頁 ---------- */
  function taskTab() {
    var ts = M.tasks(), lg = M.logs();
    var h = '<p class="cn-lead">每一次工具呼叫都會留下紀錄，包含被權限擋下來的那些。</p>';
    h += '<div class="cn-seg"><h3>任務</h3>' + (ts.length ? '<button type="button" class="cn-mini dim" data-c="cleartask">清空</button>' : '') + '</div>';
    if (!ts.length) h += '<p class="cn-empty">還沒有任務。</p>';
    ts.slice(0, 30).forEach(function (t) {
      var cls = { done: 'ok', failed: 'no', cancelled: 'no', confirm: 'wait', wait_auth: 'wait', running: 'mcp' }[t.state] || 'mcp';
      h += '<div class="cn-task"><div class="hd"><b>' + esc(t.title || t.tool) + '</b><i class="cn-tag ' + cls + '">' + esc(M.STATES[t.state] || t.state) + '</i></div>' +
        '<small>' + esc(t.sname || '') + '　' + when(t.at) + '</small>' +
        (t.why ? '<p class="bad">' + esc(t.why) + '</p>' : t.result ? '<p>' + esc(String(t.result).slice(0, 140)) + '</p>' : '') +
        (t.state === 'confirm' ? '<div class="row"><button type="button" class="cn-mini go" data-c="okjob" data-id="' + esc(t.id) + '">確認執行</button><button type="button" class="cn-mini dim" data-c="nojob" data-id="' + esc(t.id) + '">取消</button></div>' : '') +
        '</div>';
    });
    h += '<div class="cn-seg"><h3>操作紀錄</h3>' + (lg.length ? '<button type="button" class="cn-mini dim" data-c="clearlog">清空</button>' : '') + '</div>';
    if (!lg.length) h += '<p class="cn-empty">還沒有紀錄。</p>';
    lg.slice(0, 40).forEach(function (e) {
      h += '<div class="cn-log' + (e.ok ? '' : ' bad') + '"><b>' + esc(e.tool || e.kind) + '</b><small>' + when(e.at) + '</small><p>' + esc(e.note || '') + '</p></div>';
    });
    return h;
  }

  /* ---------- 畫面 ---------- */
  // 平板／電腦：左邊是側欄，右邊是內容（手機上側欄藏起來，照舊是清單→整頁）
  function badges() {
    var list = M.servers(), p = M.perms(), on = 0, ts = M.tasks();
    M.PERMS.forEach(function (x) { if (p[x.k]) on++; });
    var live = list.filter(function (x) { return x.on; }).length;
    var pend = ts.filter(function (t) { return t.state === 'confirm' || t.state === 'wait_auth'; }).length;
    return {
      hub: '', mcp: live ? live + ' 台啟用中' : (list.length ? list.length + ' 台（都關著）' : ''),
      perm: on + ' / ' + M.PERMS.length, task: pend ? pend + ' 件待處理' : (ts.length ? ts.length + ' 筆' : ''),
      pend: pend
    };
  }
  function wideUI() { try { return window.matchMedia('(min-width: 760px)').matches; } catch (e) { return false; } }
  function side() {
    var bd = badges(), p = S.page;
    var h = '<div class="cn-brand"><b>萬物互聯</b></div><div class="cn-nav">';
    h += '<button type="button" class="cn-ni' + (p ? '' : ' on') + '" data-c="go" data-p=""><span>總覽</span></button>';
    ['cap', 'hub', 'mcp', 'perm', 'task'].forEach(function (k) {
      h += '<button type="button" class="cn-ni' + (p === k ? ' on' : '') + '" data-c="go" data-p="' + k + '">' +
        '<span>' + esc(PAGES[k].n) + '</span>' +
        (bd[k] ? '<i class="cn-badge' + (k === 'task' && bd.pend ? ' hot' : '') + '">' + esc(bd[k]) + '</i>' : '') + '</button>';
    });
    h += '</div><p class="cn-sfoot">餘溫不會去繞過平台的登入驗證、年齡限制或存取限制。</p>';
    return h;
  }
  function paint(keep) {
    var y = keep ? view.scrollTop : 0, p = S.page;
    var body = !p ? home() : p === 'cap' ? capTab() : p === 'hub' ? hub() : p === 'mcp' ? mcpTab() : p === 'perm' ? permTab() : taskTab();
    view.innerHTML = '<div class="cn-wrap' + (p ? ' sub' : '') + '">' + body + '</div>';
    view.scrollTop = y;
    var sd = document.getElementById('cnside');
    if (sd) sd.innerHTML = side();
    var it = PAGES[p];
    document.getElementById('cnttl').textContent = it ? it.n : '萬物互聯';
    root.classList.toggle('sub', !!p);
  }
  function go(t) { t = t || ''; if (S.page === t) return; S.page = t; paint(); }

  /* ---------- 底部面板 ---------- */
  var sheetFrom = null, sheetT = 0;
  function openSheet(html, label) {
    clearTimeout(sheetT);
    if (sheetWrap.hidden) sheetFrom = document.activeElement;
    sheetWrap.hidden = false; sheetWrap.classList.remove('out');
    sheetWrap.innerHTML = '<div class="cn-dim" data-c="close"></div><div class="cn-sheet" role="dialog" aria-modal="true" aria-label="' + esc(label) + '">' + html + '</div>';
    var f = sheetWrap.querySelector('[data-first]') || sheetWrap.querySelector('button:not(.cn-dim), input');
    if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  function closeSheet() {
    if (sheetWrap.hidden || sheetWrap.classList.contains('out')) return;
    sheetWrap.classList.add('out');
    sheetT = setTimeout(function () { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; sheetWrap.classList.remove('out'); if (sheetFrom && sheetFrom.isConnected) try { sheetFrom.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 240);
  }
  root.addEventListener('keydown', function (e) {
    if (sheetWrap.hidden || sheetWrap.classList.contains('out')) return;
    if (e.key === 'Escape') { e.preventDefault(); closeSheet(); }
  });

  /* ---------- 連一台 Server ---------- */
  function test(id, quiet) {
    var s = M.server(id); if (!s) return Promise.resolve(false);
    if (S.busy) return Promise.resolve(false);
    S.busy = true; root.classList.add('busy');
    if (!quiet) toast('連線中…');
    return M.connect(s).then(function () { return M.list(s); }).then(function (ts) {
      s.err = ''; M.putServer(s);
      M.log({ kind: 'connect', sid: s.id, ok: true, note: '探索到 ' + ts.length + ' 個工具' });
      if (!quiet) toast('連上了，找到 ' + ts.length + ' 個工具');
      return true;
    }, function (e) {
      s.err = (e && e.message) || '連不上'; s.tools = []; s.info = null; M.putServer(s);
      M.log({ kind: 'connect', sid: s.id, ok: false, note: s.err });
      if (!quiet) toast(s.err);
      return false;
    }).then(function (r) {
      S.busy = false; root.classList.remove('busy');
      paint();
      return r;
    });
  }

  /* ---------- 點擊 ---------- */
  root.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-c]') : null;
    if (!b) return;
    var a = b.getAttribute('data-c');
    if (a === 'back') { if (S.page && !wideUI()) { go(''); return; } W.back(); return; }
    if (a === 'close') { closeSheet(); return; }
    if (a === 'go') { closeSheet(); go(b.getAttribute('data-p')); return; }
    if (a === 'recheck') { S.relay = null; M.ready(true).then(function (r) { S.relay = r; paint(); toast(r.ok ? '轉送已就緒' : r.msg); }); return; }
    if (a === 'srv') { srvSheet(b.getAttribute('data-k'), b.getAttribute('data-n')); return; }
    if (a === 'app') { closeSheet(); W.go(b.getAttribute('data-p')); return; }
    if (a === 'new') { editSheet(''); return; }
    if (a === 'edit') { editSheet(b.getAttribute('data-id')); return; }
    if (a === 'tools') { toolsSheet(b.getAttribute('data-id')); return; }
    if (a === 'toggle') {
      var s1 = M.server(b.getAttribute('data-id'));
      if (!s1) return;
      s1.on = !s1.on; M.putServer(s1);
      M.log({ kind: 'server', sid: s1.id, ok: true, note: s1.on ? '啟用' : '停用' });
      paint(); toast(s1.on ? '已啟用' : '已停用');
      return;
    }
    if (a === 'del') {
      var s2 = M.server(b.getAttribute('data-id')); if (!s2) return;
      if (b.getAttribute('data-sure') !== '1') { b.setAttribute('data-sure', '1'); b.classList.add('sure'); b.textContent = '再按一次刪除'; return; }
      M.delServer(s2.id); M.log({ kind: 'server', sid: s2.id, ok: true, note: '刪除了 ' + (s2.name || s2.url) });
      paint(); toast('刪掉了');
      return;
    }
    if (a === 'save') {
      var id = b.getAttribute('data-id');
      var nm = document.getElementById('cnname').value.trim();
      var url = document.getElementById('cnurl').value.trim();
      var au = document.getElementById('cnauth').value.trim();
      if (!url) { toast('要填網址'); return; }
      var u;
      try { u = new URL(url); } catch (er) { toast('看不懂這個網址'); return; }
      if (u.protocol !== 'https:') { toast('網址要用 https'); return; }
      var s3 = (id && M.server(id)) || { on: true, tools: [] };
      s3.name = nm || u.hostname; s3.url = u.href; s3.auth = au; s3.err = '';
      if (!id) s3.on = true;
      M.putServer(s3);
      closeSheet(); paint();
      test(s3.id);
      return;
    }
    if (a === 'test') { test(b.getAttribute('data-id')); return; }
    if (a === 'perm') {
      var k = b.getAttribute('data-k'), now = b.getAttribute('aria-checked') === 'true';
      M.setPerm(k, !now);
      M.log({ kind: 'perm', need: k, ok: true, note: (!now ? '開放' : '關閉') + '「' + k + '」' });
      paint();
      if (!now && M.ALWAYS[k]) toast('開放了，但每次執行前還是會問你一次');
      return;
    }
    if (a === 'cleartask') { M.clearTasks(); paint(); return; }
    if (a === 'clearlog') { M.clearLogs(); paint(); return; }
    if (a === 'nojob') { M.upTask(b.getAttribute('data-id'), { state: 'cancelled' }); M.log({ kind: 'cancel', ok: false, note: '你取消了' }); paint(); return; }
    if (a === 'okjob') {
      var t = M.tasks().filter(function (x) { return x.id === b.getAttribute('data-id'); })[0];
      if (!t) return;
      M.upTask(t.id, { state: 'running' });
      paint();
      M.run(t.sid, t.tool, t.args, { confirmed: true }).then(function () { toast('做完了'); paint(); }, function (er) { toast((er && er.message) || '沒做成'); paint(); });
      return;
    }
  });

  /* ---------- 啟動 ---------- */
  if (!W || !W.live) { view.innerHTML = '<div class="cn-wrap"><p class="cn-empty">萬物互聯要在 WARMTH OS 裡打開。</p></div>'; return; }
  paint();
  M.ready().then(function (r) { S.relay = r; if (!S.page || S.page === 'mcp') paint(true); });
  // 開著的 Server 進來時靜靜對一次，工具清單才不會是舊的
  M.servers().forEach(function (s) { if (s.on && s.url) setTimeout(function () { test(s.id, true); }, 600); });

  window.WarmthConnect = { get page() { return S.page; }, go: go, test: test, paint: paint, toast: toast };
})();
