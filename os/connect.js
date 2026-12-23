/* 餘溫 萬物互聯 · MCP 工作台（os/Connect.html）
   ------------------------------------------------------------------
   2026-12：原本的「萬物互聯」和「MCP 控制中心」（os/MCP.html）併成這一個 App。
   os/MCP.html 只剩轉址：舊連結、舊書籤帶著 #分頁 過來，這裡認得舊的分頁名（#overview、#dev、#logs…）。
   Server 清單、工具權限、任務、操作紀錄都存在 os/mcp.js（window.WMCP），這一頁只是把它們畫出來、讓你動。

   分頁（網址 #分頁名；手機是「總覽清單 → 整頁」，平板／電腦是左側欄）
     總覽        轉送狀態、三個數字、服務星圖（可以拖曳、縮放、點開）、各領域
     服務        想接的平台，每一個都標真正的狀態（已連接、可自己接、只能跳轉、要官方授權、不可用）
     外賣        外賣只在這裡：美團外賣（社群 MCP，TA 能找店、加購物車，結帳付款你自己來）＋各地官方外賣平台的官網連結
                 （2026-12 原本的「外賣」App 和新霓市的虛擬外賣都收掉了，Eats.html 轉到 Connect.html#food）
     工具市集    可以加進來的 MCP Server：搜尋、分類、收藏、一鍵帶入設定
     MCP Server  新增、編輯、測試、停用、刪除；「測連線」會真的送 initialize 與 tools/list
     工具權限    全域權限；交易類（下單、付款、發文）就算開了也每次都要你點頭
     角色權限    每個角色、每個工具一個等級 L0–L4；付款、對外發訊、刪除最多到 L3（每次都要你確認）
                 聊天裡的 TA 照這份用工具（外殼的 os/mcp-agent.js）；#roles/<角色 id> 直接選好那位角色（聊天室資料卡的「TA 能用的工具」）
     內建        「餘溫記憶」本機 MCP 服務（os/mcp.js 的 WMCP.MEM）：memory.search／list／add，讀寫餘溫自己的長期記憶；
                 外部記憶 MCP Server 可以在表單勾「記憶來源」，聊天時一起查
     自動化      條件／定時觸發 → 一串工具步驟；可隨時取消（存在這台裝置上）
     任務與紀錄  等你確認的任務、真實調用的延遲與成功率、操作紀錄
     工具卡片    聊天內嵌工具卡片的樣子（全部標「示範資料」）
   深一層的網址：#mcp/<Server id> 直接打開那台的詳情、#market/<項目 id> 捲到那張卡、#hub/<服務名> 打開那個服務、#food/<地區> 換到那個地區。

   一次工具呼叫的順序（exec）：Server 開著 → 全域工具權限 → 角色等級 → 需要確認就停下來等你 → 真的呼叫 → 記錄延遲與結果

   不做的事
     - 不編造工具結果。沒接上的一律寫「未連接」或「模擬模式」。
     - 數字只從真實資料算（已連上的 Server、探索到的工具、今天真的呼叫過的次數）。
     - 憑證（Bearer token、網址裡的 key）只存在這台裝置的 localStorage，不上傳、不放進模型的對話內容；畫面上一律遮起來。
     - 不去繞過平台的登入驗證、年齡限制或存取限制。沒有開放介面的服務，用官方連結把你帶過去。

   存在這台裝置上（localStorage；Server、權限、任務、操作紀錄的 key 寫在 os/mcp.js）
     warmth.mcp.fav    收藏的市集項目
     warmth.mcp.roles  { 角色 id: { 'sid::tool': 0..4 } }
     warmth.mcp.flows  工作流
     warmth.mcp.calls  最近 300 筆真實調用（含延遲），給「任務與紀錄」算成功率
     warmth.eats.region  外賣分頁選的地區（沿用原本外賣 App 的 key，選過的會帶過來） */
(function () {
  'use strict';
  var W = window.WOS || { live: false, api: function () { return Promise.reject(new Error('offline')); }, back: function () { history.back(); }, go: function (u) { location.href = u; } };
  var M = window.WMCP, C = window.WMCPCards;
  var root = document.getElementById('cnroot');
  if (!root) return;
  var view = document.getElementById('cnview');
  var sideEl = document.getElementById('cnside');
  var sheetWrap = document.getElementById('cnsheet');
  var toastEl = document.getElementById('cntoast');
  var ttlEl = document.getElementById('cnttl'), subEl = document.getElementById('cnsub'), chipEl = document.getElementById('cnrelay');
  if (!M) { view.innerHTML = '<div class="cn-wrap"><p class="cn-empty">MCP 元件沒有載入，關掉再打開一次試試。</p></div>'; return; }

  /* ---------- 小工具 ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svg(d, cls) { return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : '') + '>' + d + '</svg>'; }
  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function storageError() { toast('無法儲存變更。請檢查本機儲存空間，重新載入前再次確認權限。'); return true; }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  var toast = window.WOS.ui.notice(toastEl, 3200);
  function when(ts) {
    if (!ts) return '';
    var d = Date.now() - ts;
    if (d < 60000) return '剛剛';
    if (d < 3600000) return Math.floor(d / 60000) + ' 分鐘前';
    if (d < 86400000) return Math.floor(d / 3600000) + ' 小時前';
    return new Date(ts).toLocaleDateString();
  }
  function wideUI() { try { return window.matchMedia('(min-width: 760px)').matches; } catch (e) { return false; } }

  var IC = {
    chev: '<path d="M9 5l7 7-7 7"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    ok: '<path d="M4 12.5l5 5L20 6.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    plug: '<path d="M9 3v6M15 3v6M7.5 9h9v3a4.5 4.5 0 0 1-9 0zM12 16.5V21"/>',
    trash: '<path d="M4.5 6.5h15M9.5 6.5V4.5h5v2M7 6.5l1 14h8l1-14"/>',
    core: '<circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="8.2" stroke-dasharray="2 3"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.4 3.6 5.2 3.6 8.5s-1.2 6.1-3.6 8.5c-2.4-2.4-3.6-5.2-3.6-8.5S9.6 5.9 12 3.5z"/>',
    star: '<path d="M12 3.5l2.5 5.3 5.8.7-4.3 4 1.1 5.7L12 16.4l-5.1 2.8 1.1-5.7-4.3-4 5.8-.7z"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
    shield: '<path d="M12 3.5l7 2.8v5.4c0 4.3-2.9 7.6-7 8.8-4.1-1.2-7-4.5-7-8.8V6.3z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
    key: '<circle cx="8" cy="14" r="4"/><path d="M11 11l8.5-8.5M16 6l2.5 2.5M14 8l2 2"/>',
    flow: '<circle cx="5.5" cy="6" r="2.2"/><circle cx="18.5" cy="12" r="2.2"/><circle cx="5.5" cy="18" r="2.2"/><path d="M7.7 6.6c5 1 5 4.6 8.6 5M7.7 17.4c5-1 5-4.6 8.6-5"/>',
    log: '<path d="M5 5.5h14M5 10h14M5 14.5h9M5 19h6"/>',
    card: '<rect x="3.5" y="5.5" width="17" height="13" rx="3"/><path d="M3.5 10h17"/>',
    bag: '<path d="M5 9h14l-1.2 11H6.2zM9 9V7.5a3 3 0 0 1 6 0V9"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>',
    search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
    eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z"/>',
    stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
    spin: '<path d="M12 4a8 8 0 1 0 8 8"/>'
  };

  /* ---------- 服務：想接的平台 ----------
     s（這幾個字就是真的狀態，不是裝飾）：
       ready  已經能在餘溫裡用（go＝打開哪個畫面）
       mcp    已經有（或可能有）MCP／官方 API，但要自己去申請，再到「MCP Server」加進來
       self   社群寫的、用你自己的登入狀態（非官方）；mk＝工具市集裡對應的那一張，可以一鍵帶入設定
       jump   平台沒有可用的公開介面，只能用官方連結跳過去，在那邊完成，回來再聊
       oauth  要官方授權才能做，而且要企業資質或合作，個人開發者現在拿不到
       none   目前沒有可行的接法 */
  var SVC = [
    { k: 'food', n: '外賣與美食', d: '搜尋餐廳、推薦餐點、建立購物車、追蹤訂單', items: [
      { n: '美團', u: 'https://www.meituan.com/', s: 'self', w: '官方沒有給一般 App 的點餐介面。社群的 Meituan-Mcp-Server 用你自己的登入狀態操作美團 H5：找店、看菜單、加購物車（結算作者還沒做）', k: 'meituan', mk: 'mt' },
      { n: '餓了麼', u: 'https://www.ele.me/', s: 'oauth', w: '沒有給一般 App 的點餐介面，要企業合作才拿得到下單介面' },
      { n: '瑞幸咖啡', u: 'https://open.lkcoffee.com/', s: 'mcp', w: '瑞幸有自己的開放平台。到那裡用自己的帳號取得網址和 Token，再填進來。下單每次都會先問你，付款由你本人在瑞幸完成。', mk: 'luckin' }
    ] },
    { k: 'ride', n: '出行與打車', d: '查詢路線、預估車資、建立叫車請求', items: [
      { n: '百度地圖', u: 'https://lbsyun.baidu.com/', s: 'mcp', w: '在手機以個人 AK 連接百度官方服務，或用電腦的 Python 版查地點、路線與天氣。', mk: 'baidu' },
      { n: '滴滴出行', u: 'https://www.didiglobal.com/', s: 'mcp', w: '以個人 MCP Key 查詢中國大陸城市的地點、路線與預估車資。', mk: 'didi' },
      { n: '高德地圖', u: 'https://www.amap.com/', s: 'mcp', w: '用你自己的高德 Key 接官方 MCP，查中國大陸的地點、路線、距離與天氣。叫車、導航要回高德 App 完成。', mk: 'amap' },
      { n: 'Uber', u: 'https://www.uber.com/', s: 'oauth', w: 'Rides API 已經收回，只給合作夥伴' },
      { n: 'Grab', u: 'https://www.grab.com/', s: 'oauth', w: '只給合作夥伴' }
    ] },
    { k: 'video', n: '短影片與社交', d: '搜尋影片、分享內容、共同觀看、整理收藏', items: [
      { n: '抖音', u: 'https://www.douyin.com/', s: 'self', w: '用手機抖音 App 掃描電腦上的登入碼，連上後可以一起刷影片、搜尋、看評論。', k: 'douyin', mk: 'dy2' },
      { n: 'TikTok', u: 'https://www.tiktok.com/', s: 'jump', w: '同抖音。有官方嵌入播放器，但要逐支影片取得 oEmbed' },
      { n: 'bilibili', u: 'https://www.bilibili.com/', s: 'ready', w: '一起看可以嵌入播放、讀公開的簡介與彈幕。也可啟用雲端查詢工具。', go: 'Watch.html', mk: 'bili' },
      { n: '小紅書（xpzouying）', s: 'self', w: '用手機直連自己的 HTTPS 橋接器。需個人部署、本人掃碼，登入狀態留在個人服務。', mk: 'xiaohongshu' },
      { n: '小紅書（唯讀）', u: 'https://www.xiaohongshu.com/', s: 'self', w: '官方沒有公開的內容介面。社群的 xhs-mcp 用你自己掃碼登入的小紅書讀搜尋、筆記全文與評論、作者主頁（唯讀，不留言、不按讚）', k: 'xhs', mk: 'xhs' }
    ] },
    // 通訊：官方都沒有給個人的聊天介面。下面兩個都是社群寫的 MCP Server，用你自己的帳號登入（有被限制、凍結的風險）
    { k: 'chat', n: '通訊', d: '讀訊息、傳訊息、群組（社群寫的，用你自己的帳號）', items: [
      { n: '微信朋友圈', s: 'self', w: '手機可複製草稿或用系統分享。連接個人 Mac 橋接器可在微信視窗填入動態。', mk: 'wechat-moments' },
      { n: 'QQ Bot', s: 'self', w: '用 QQ 開放平台的機器人查看訊息與回覆事件。', mk: 'qq-bot' },
      { n: 'QQBot 好友私訊', s: 'self', w: '透過 telppa/QQBot 和本機 NapCat，收發指定 QQ 好友的文字和圖片。每次傳送都需確認。', mk: 'telppa-qqbot' },
      { n: '微信', u: 'https://weixin.qq.com/', s: 'self', w: '官方沒有給個人的聊天介面。社群的 MCP Server：走 iLink 的兩台（mcp-wechat-server 輕量、推薦；微信桥功能多：多帳號、附件、送達回執，都跨平台），或操作電腦版微信視窗的兩台（只限 Windows）。傳訊息每一次都要你確認；有被微信限制或封號的風險', k: 'wechat', mk: 'wxi' },
      { n: 'QQ', u: 'https://im.qq.com/', s: 'self', w: '官方沒有給個人的聊天介面。社群的 Xadeus-QQ-MCP 經 NapCat（OneBot v11）用你自己的 QQ：讀訊息、傳訊息、群組管理。傳出去與群組管理每一次都要你確認；有被凍結的風險', k: 'qq', mk: 'qq' }
    ] },
    { k: 'shop', n: '電商購物', d: '商品搜尋、比價、購物車、物流追蹤', items: [
      { n: '淘寶', u: 'https://www.taobao.com/', s: 'oauth', w: '淘寶開放平台要企業資質與類目權限' },
      { n: '京東', u: 'https://www.jd.com/', s: 'oauth', w: '宙斯開放平台要企業資質' },
      { n: '拼多多', u: 'https://www.pinduoduo.com/', s: 'oauth', w: '只給商家與服務商' },
      { n: '蝦皮', u: 'https://shopee.tw/', s: 'oauth', w: 'Open Platform 只給賣家與服務商' },
      { n: 'Amazon', u: 'https://www.amazon.com/', s: 'oauth', w: 'PA-API 要先有聯盟資格並持續有銷售' }
    ] },
    { k: 'music', n: '音樂娛樂', d: '歌曲搜尋、歌單管理、播放控制', items: [
      { n: '網易雲音樂', u: 'https://music.163.com/', s: 'ready', w: '已經能用：搜歌、播放、歌詞，歌名下面就看得到點讚量（紅心數）、評論數、分享數；評論每一條都附被讚幾次；按一下就收進你自己的歌單或紅心（都用你自己掃碼登入的帳號，存在你自己的電腦上）', go: 'Music.dc.html' },
      { n: 'QQ 音樂', u: 'https://y.qq.com/', s: 'oauth', w: '沒有對外的播放介面' },
      { n: 'Spotify', u: 'https://open.spotify.com/', s: 'self', w: '連上後到餘溫「音樂」切換到 Spotify，搜尋並控制 Spotify 裝置的播放。', mk: 'spotify' },
      { n: 'Apple Music', u: 'https://music.apple.com/', s: 'mcp', w: 'MusicKit 要開發者帳號（年費）' }
    ] },
    { k: 'life', n: '生活與辦公', d: '管理行程、整理文件、搜尋郵件', items: [
      { n: 'Fetcher 網頁閱讀', s: 'mcp', w: '直接閱讀公開網頁。需要執行 JavaScript 時可另選本機版。', mk: 'fetcher' },
      { n: 'Google Calendar', u: 'https://calendar.google.com/', s: 'mcp', w: '有公開 API 與現成的 MCP Server，自己申請 OAuth 就能接' },
      { n: 'Gmail', u: 'https://mail.google.com/', s: 'mcp', w: '同上。讀信要通過 Google 的敏感範圍審核' },
      { n: 'Notion', u: 'https://www.notion.so/', s: 'mcp', w: 'Notion 有官方 MCP Server，填網址和 token 就能接' },
      { n: 'Google Drive', u: 'https://drive.google.com/', s: 'mcp', w: '有公開 API 與現成的 MCP Server' }
    ] },
    { k: 'trip', n: '旅遊與住宿', d: '查詢住宿、交通、景點及旅遊規劃', items: [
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
  // 社群的 MCP Server：跑在你自己的電腦上，餘溫要連得到還需要一條對外的通道
  var SELF = {
    douyin: [
      ['安裝掃碼版', '在 pazwusimple-netizen/douyin-mcp 資料夾執行 uv sync 和 uv run playwright install chromium。需要 Python 3.12 以上。'],
      ['啟動本機橋接器', '設定 WARMTH_DOUYIN2_DIR 和 WARMTH_BRIDGE_TOKEN，在餘溫或橋接包根目錄執行 node tools/mcp-bridge/services.mjs douyin2。'],
      ['連線', '在同一台電腦帶入設定，填入橋接器 Token，按「新增並測連線」。'],
      ['抖音掃碼登入', '從 MCP Server 的工具清單選「抖音掃碼登入」並確認，用手機抖音 App 掃描電腦瀏覽器中的登入碼。完成後可執行 check_login_status。']
    ],
    xhs: [
      ['裝起來', 'clone haoyu-haoyu/xhs-mcp，pip install mcp playwright httpx tenacity xhshow browser-cookie3，再 playwright install chromium（Python 3.10 以上）。作者的授權是「僅限非商業學習用途」'],
      ['包成 HTTP', '設 WARMTH_XHS_DIR＝那個資料夾，跑 node tools/mcp-bridge/services.mjs xhs --token 自己取一組字'],
      ['開一條 HTTPS 通道', 'Cloudflare Tunnel 或 ngrok 之類，拿到一個 https 網址（在同一台電腦上用可以直連 http://localhost）'],
      ['加進來', '到工具市集「小紅書（唯讀）」一鍵帶入，Bearer Token 填同一組 token，按「測連線」，會列出 5 個工具'],
      ['自己登入一次', '在「自動化」新增一步 xhs_login（action 填 qrcode）執行：電腦上會開一個瀏覽器，用小紅書 App 掃。xhs_login 只有你自己能用，角色叫不動。建議用小號']
    ],
    wechat: [
      ['挑一台', '走 iLink 的兩台，Windows／macOS／Linux 都行：Howardzhangdqs/mcp-wechat-server（輕量，推薦）或微信桥 Weixin Bridge（多帳號、附件、送達回執）；或只限 Windows、操作電腦版微信視窗的 1052666／panxingfeng 那兩台。都是社群寫的、非官方，建議用小號'],
      ['包成 HTTP', 'node tools/mcp-bridge/services.mjs wechat-ilink --token 自己取一組字（要先裝 Bun）。微信桥是 weixin-bridge：要 Node.js 22.13 以上，先在一個資料夾 npm install weixin-bridge-mcp@0.2.9，WARMTH_WXBRIDGE_DIR 設成那個資料夾。另外兩台是 wechat-win、wechat-pyw'],
      ['開一條 HTTPS 通道', 'Cloudflare Tunnel 或 ngrok 之類，拿到一個 https 網址（在同一台電腦上用可以直連 http://localhost）'],
      ['加進來', '到工具市集「微信（iLink Bot）」或「微信桥（Weixin Bridge）」一鍵帶入，Bearer Token 填同一組 token，按「測連線」'],
      ['自己登入一次', '在「自動化」新增一步 login_qrcode 執行（只有你自己能用，會先問你），打開電腦上的 ~/.mcp-wechat-server/qrcode.png 用微信掃，再跑一次 check_qrcode_status。微信桥是 weixin_connect（route_type 填 personal、window_id 填 warmth），電腦上會直接開掃碼頁，掃完在微信對小桥傳一句「你好」。對方要先傳一則訊息給這個 Bot，TA 才回得了']
    ],
    qq: [
      ['裝 NapCat', 'NapCatQQ（第三方的 QQ 協定端），開 OneBot v11：HTTP 3000、WebSocket 3001，用你自己的 QQ 掃碼登入。建議用小號；這一步餘溫不插手'],
      ['裝 Server', 'clone mouse114514/Xadeus-QQ-MCP，在那個資料夾跑 uv venv、uv sync（Python 3.11 以上）'],
      ['包成 HTTP', '設 WARMTH_QQ_DIR＝那個資料夾、WARMTH_QQ＝你登入 NapCat 的 QQ 號（沒設不讓它啟動），再跑 node tools/mcp-bridge/services.mjs qq --token 自己取一組字'],
      ['開一條 HTTPS 通道', 'Cloudflare Tunnel 或 ngrok 之類，拿到一個 https 網址（在同一台電腦上用可以直連 http://localhost）'],
      ['加進來', '到工具市集「QQ（NapCat）」一鍵帶入，Bearer Token 填同一組 token。傳訊息、群組管理每一次都要你點頭；喚醒規則、定時器只有你自己能用']
    ]
  };

  /* ---------- 外賣：各地的官方外賣平台（都沒有合作，也沒有開放給個人的點餐介面：只開官網） ----------
     每一列：[名字, 官網, 品牌底色, 品牌字色]。網址不帶任何參數、不帶使用者的資料。地區名寫繁體，簡體由 yw-hans.js 轉 */
  var REGIONS = [
    { id: 'cn', n: '中國大陸', p: [['美團外賣', 'https://www.meituan.com/', '#FFC300', '#222'], ['餓了麼', 'https://www.ele.me/', '#0097FF', '#fff']] },
    { id: 'jp', n: '日本', p: [['出前館', 'https://demae-can.com/', '#E60012', '#fff'], ['Wolt', 'https://wolt.com/ja/jpn', '#009DE0', '#fff']] },
    { id: 'kr', n: '韓國', p: [['배달의민족', 'https://www.baemin.com/', '#2AC1BC', '#fff'], ['쿠팡이츠', 'https://www.coupangeats.com/', '#00A9E0', '#fff']] },
    { id: 'us', n: '美國', p: [['DoorDash', 'https://www.doordash.com/', '#FF3008', '#fff']] },
    { id: 'uk', n: '英國', p: [['Deliveroo', 'https://deliveroo.co.uk/', '#00CCBC', '#fff'], ['Just Eat', 'https://www.just-eat.co.uk/', '#FF8000', '#fff']] },
    { id: 'sea', n: '東南亞', p: [['GrabFood', 'https://food.grab.com/', '#00B14F', '#fff']] }
  ];
  var RGK = 'warmth.eats.region';
  function regionOf(id) { return REGIONS.filter(function (r) { return r.id === id; })[0] || null; }
  // 選過的地區（原本外賣 App 存的也認得；已經沒有的地區，例如台灣，就回到預設）；沒選過照介面語言猜，中文都是中國大陸
  function region() {
    var v = ''; try { v = localStorage.getItem(RGK) || ''; } catch (e) { v = ''; }
    if (regionOf(v)) return v;
    var l = ''; try { l = localStorage.getItem('warmth.lang') || ''; } catch (e) { l = ''; }
    return l === 'ja' ? 'jp' : l === 'ko' ? 'kr' : l === 'en' ? 'us' : 'cn';
  }
  function setRegion(id) { if (!regionOf(id)) return; try { localStorage.setItem(RGK, id); } catch (e) { /* 存不下就算了 */ } }

  /* ---------- 領域（星圖上的星座） ---------- */
  var DOMS = [
    { k: 'mobile', z: '電腦與手機', d: '角色操作、裝置配對、應用啟動、通知管理' },
    { k: 'chat', z: '通訊', d: '微信、QQ、私信：讀訊息、傳訊息、群組' },
    { k: 'browser', z: '網頁', d: '網頁搜尋、內容閱讀、表單填寫' },
    { k: 'food', z: '外賣', d: '餐廳搜尋、菜單、購物車、訂單' },
    { k: 'travel', z: '出行', d: '地圖、路線、交通、旅行安排' },
    { k: 'music', z: '音樂', d: '音樂搜尋、歌單、播放控制' },
    { k: 'video', z: '影片', d: '影片搜尋、播放、觀看進度' },
    { k: 'calendar', z: '行程', d: '行程、待辦事項、提醒' },
    { k: 'shopping', z: '購物', d: '商品查詢、比價、購物車' },
    { k: 'file', z: '檔案', d: '檔案讀寫、分類、搜尋' },
    { k: 'home', z: '家居', d: '智慧家居、燈光、設備狀態' },
    { k: 'weather', z: '天氣', d: '天氣、氣溫、降雨資訊' },
    { k: 'creative', z: '創作', d: '圖像、音訊、動畫、創作工具' },
    { k: 'auto', z: '自動化', d: '定時任務、條件觸發、工作流' }
  ];
  var DOMK = {}; DOMS.forEach(function (d) { DOMK[d.k] = d; });
  // 工具市集的分類（＋全部、收藏）
  var MKCATS = [
    { k: 'all', n: '全部' },
    { k: 'life', n: '生活服務', doms: ['food', 'travel', 'weather', 'shopping', 'home'] },
    { k: 'media', n: '影音娛樂', doms: ['music', 'video', 'creative'] },
    { k: 'chat', n: '通訊社群', doms: ['chat'] },
    { k: 'work', n: '效率工具', doms: ['calendar', 'file', 'browser', 'auto'] },
    { k: 'device', n: '設備控制', doms: ['mobile', 'home'] },
    { k: 'dev', n: '開發工具', doms: ['file', 'browser', 'auto'] },
    { k: 'fav', n: '收藏' }
  ];

  /* ---------- 工具市集 ----------
     kind（真正的狀態，不是裝飾）
       server   一台真的 MCP Server，要你自己架或申請金鑰，然後到「MCP Server」加進來
       official 服務商自己提供的 MCP
       self     社群寫的，用你自己的登入狀態，非官方（說明照 tools/mcp-bridge/README.md 實際跑過的結果）
       internal 餘溫自己的資料，還沒包成 MCP Server
       device   手機上的功能，走 WARMTH Remote（yw-phone-tools.js），不是 MCP
       builtin  餘溫自己的後端函式，不是 MCP Server，但用同一套權限與紀錄
       link     不是 MCP Server：在微信裡遙控你電腦上的 AI 程式（Codex、Claude Code…）。餘溫的角色接不到，只放連結，沒有「加進來」
       none     官方沒有開放給個人的介面 */
  // 同機直連只送橋接器的 token，各平台的帳號憑證由本機程序管理。
  function localMarket(id, port, name, dom, repo, opts) {
    return Object.assign({
      id: id, n: name, dom: dom, kind: 'self', src: 'https://github.com/' + repo,
      bridge: id, tr: '本機橋接 · services.mjs ' + id, match: new RegExp(':' + port + '/mcp(?:[/?#]|$)', 'i'),
      preset: { name: name, dom: dom, transport: 'http', via: 'direct', url: 'http://localhost:' + port + '/mcp', authType: 'bearer', ms: opts.ms || 60 }
    }, opts);
  }
  var MARKET = [
    { id: 'mcd-mcp', n: '麥當勞中國', dom: 'food', kind: 'official', src: 'https://mcp.mcd.cn/', tr: 'Streamable HTTP · 2025-06-18 · 經轉送函式',
      cred: '麥當勞 MCP 平台的 Token，填在 Bearer Token 欄',
      how: '查活動日曆、現在時間、可領的麥麥省券與我的優惠券。開啟「領券與帳號操作」後才能一鍵領取所有可領的券，每次都會問你。',
      warn: '適用中國大陸，不含港澳台。每個 Token 每分鐘最多 600 次請求，餘溫轉送另有限額。',
      preset: { name: '麥當勞中國', dom: 'food', transport: 'http', via: 'relay', url: 'https://mcp.mcd.cn/mcp-servers/mcd-mcp', authType: 'bearer' }, match: /mcp\.mcd\.cn|mcd-mcp|麥當勞|麦当劳/i },
    { id: 'didi', n: '滴滴出行', dom: 'travel', kind: 'official', src: 'https://mcp.didichuxing.com/claw', tr: 'Streamable HTTP · 經轉送函式',
      cred: '在滴滴出行 MCP 控制台啟用個人 MCP Key，填在「網址裡的金鑰」',
      how: '用起終點地名和經緯度查車型、預估車資（wyc_estimate），再以回傳的車型代碼取得叫車連結（wyc_new_order）。工具以你的 Key 實際開放的清單為準。',
      warn: '僅服務中國大陸城市。取得連結前會先問你，仍需在滴滴 App 或微信小程式中確認叫車。',
      preset: { name: '滴滴出行', dom: 'travel', transport: 'http', via: 'relay', url: 'https://mcp.didichuxing.com/mcp-servers?key=', authType: 'none', keyInUrl: 1 }, match: /didi|滴滴/i },
    localMarket('baidu', 8806, '百度地圖', 'travel', 'baidu-maps/mcp', {
      kind: 'official', kit: 2, tr: '本機直連 · 8806', os: 'Node.js 22 以上與 uv',
      cred: '服務端 AK 只在本機啟動時輸入。餘溫只填橋接器金鑰。',
      how: '查地點、地址、路線、天氣與路況。個人部署包會安裝百度地圖官方 Python 服務。'
    }),
    localMarket('spotify', 8803, 'Spotify', 'music', 'varunneal/spotify-mcp', {
      ms: 120, cred: '在電腦設定 Spotify 應用程式金鑰與回呼網址，第一次使用時授權',
      how: '連上後在「音樂」切換到 Spotify 搜歌。開啟「控制 Spotify」即可操作播放與佇列。音樂會在你開著的 Spotify 裝置播放。',
      warn: '需要 Premium 帳號及可用的播放裝置。上游已停止積極維護。'
    }),
    localMarket('xiaohongshu', 8807, '小紅書（xpzouying）', 'chat', 'xpzouying/xiaohongshu-mcp', {
      ms: 120, kit: 3, tr: '本機直連 · 8807', os: 'Node.js 22 以上 · Windows x64、Apple 晶片 Mac、Linux x64',
      cred: '個人部署包自動產生兩組金鑰。餘溫只填橋接器金鑰。',
      how: '在自己的電腦啟動小紅書。連上後在工具清單按「顯示登入碼」，用自己的小紅書或 RedNote App 掃碼。舊版若取碼逾時，請停止服務，下載新版部署包並重新啟動選項 3。',
      warn: '發文、回覆、按讚或收藏都要逐次確認。請核對內容與附件，社群工具可能導致帳號受限。',
      match: /:8807\/mcp|:18060\/mcp|xiaohongshu-mcp|xpzouying/i
    }),
    localMarket('wechat-moments', 8804, '微信朋友圈', 'chat', 'geminiwen/mcp-wechat-moments', {
      os: '僅 macOS，需要 cliclick 和輔助使用權限', cred: '在 Mac 上登入微信',
      how: '用 send_moments 把文字填入微信朋友圈。每次操作前都會請你確認，橋接器已關閉自動發佈，請在微信檢查內容與可見範圍。',
      match: /:8804\/mcp|wechat-moments|朋友圈/i
    }),
    localMarket('qq-bot', 8805, 'QQ Bot', 'chat', 'natsume37/qq-bot-mcp', {
      cred: '在電腦設定 QQ 開放平台的 qq_bot_id 與 qq_bot_appsecret',
      how: '查看機器人狀態、待處理事件及歷史訊息。回覆時會顯示事件編號並請你確認，只有你能丟棄事件。',
      match: /:8805\/mcp|qq[ _-]?bot/i
    }),
    localMarket('telppa-qqbot', 8808, 'QQBot 好友私訊', 'chat', 'telppa/QQBot', {
      os: 'Node.js 22 以上，可在 Windows 搭配 AutoHotkey v1.1',
      cred: '在電腦設定 WARMTH_QQ、WARMTH_QQ_FRIENDS 和 WARMTH_NAPCAT_TOKEN。此處只填橋接器 Token。',
      how: '連上 NapCat 後，查看指定好友的新私訊，或傳送文字與圖片。傳送前會請你核對 QQ 號和內容。只支援好友私聊。',
      warn: '非官方連線可能導致 QQ 帳號受限。好友私訊預設不開放給角色。',
      match: /:8808\/mcp|telppa|QQBot 好友私訊/i
    }),
    localMarket('fetcher', 8801, 'Fetcher 網頁閱讀', 'browser', 'jae-jae/fetcher-mcp', {
      kind: 'server', kit: 1, tr: '本機直連 · 8801', os: 'Node.js 22 以上 · 自動安裝 Playwright Chromium', cred: '只需本機產生的橋接器金鑰。',
      how: '用 fetch_url 或 fetch_urls 讀取一個或多個公開網頁，可擷取動態頁面內文。請保留預設的私有網路限制。',
      warn: '個人部署包會啟用 Chromium 沙盒。只開啟可信的公開網址，請勿授權角色自動開啟陌生連結。'
    }),
    { id: 'cline', n: 'Cline', dom: 'auto', kind: 'client', src: 'https://github.com/cline/cline',
      how: 'Cline 是另一個 MCP 用戶端。下載範本後，將需要的項目合併到 Cline 的 MCP 設定，填好金鑰再逐台啟用。範本不含你在餘溫填的金鑰。' },
    { id: 'yt', n: 'YouTube Data', dom: 'video', kind: 'server', how: 'ZubeidHendricks/youtube-mcp-server，10 個工具（找影片、字幕、頻道、播放清單）。用 MCP_TRANSPORT=http 跑成 Streamable HTTP，要一把 YouTube Data API v3 金鑰。', match: /youtube/i },
    localMarket('mt', 8791, '美團外賣（H5 自動化）', 'food', 'LewisChen1219/Meituan-Mcp-Server-WIP', {
      bridge: 'meituan', kit: 5, tr: '本機直連 · 8791', os: '電腦桌面 · Node.js 22 以上及 uv',
      cred: '在個人部署包開啟的美團視窗自行登入和選擇地點。餘溫只需橋接器金鑰。',
      how: '美团外卖 · 讀取畫面上的商家與餐點、捲動列表、進店、加購單一餐點。先執行 fetch_meituan_content 取得可用名稱。',
      warn: '社群測試版。進店及加購須逐次確認。規格選擇、地址、下單及付款都由本人在美團完成。',
      match: /meituan|美團|美团|:8791\/mcp/i
    }),
    { id: 'bili', n: 'bilibili（L-Chris）', dom: 'video', kind: 'self', src: 'https://github.com/L-Chris/bilibili-mcp', tr: 'STDIO → 本機橋接器（也能 MCP_TRANSPORT=sse）', cred: '選填：B 站 Cookie 的 sessdata、bili_jct、buvid3（發評論才需要）', how: '社群／非官方（不是 B 站官方）。Python FastMCP，6 個工具：搜尋影片、字幕、影片資訊、媒體 AI 字幕、讀評論、發評論。發評論算「發文與傳訊息」，每一次都要你確認。pip install -r requirements.txt "mcp<2"。用 tools/mcp-bridge/services.mjs bili 啟動。', preset: { name: 'bilibili（本機橋接）', dom: 'video', transport: 'http', via: 'direct', url: 'http://localhost:8792/mcp', authType: 'bearer' }, match: /bili.*(lchris|8792)|8792/i },
    { id: 'bili2', n: 'bilibili（aimoyuhub）', dom: 'video', kind: 'self', src: 'https://github.com/aimoyuhub/bilibili-mcp', tr: 'Streamable HTTP（本機 http://localhost:18666/mcp，已開 CORS）', cred: '你自己的 B 站登入（bilibili-login 開瀏覽器掃碼，存成 cookies）', how: '社群／非官方，Go 寫的，MIT。自己開 HTTP 端點，瀏覽器可以直連本機。14 個工具：影片資訊、串流、下載、使用者影片、點讚、投幣、收藏、關注、留言、回覆、多帳號切換。它沒有任何驗證，只能聽 localhost，千萬不要用通道開到網路上。點讚、投幣、留言等每一次都要你確認。', preset: { name: 'bilibili（aimoyuhub 本機）', dom: 'video', transport: 'http', via: 'direct', url: 'http://localhost:18666/mcp', authType: 'none' }, match: /18666|aimoyu/i },
    { id: 'wbili', n: 'bilibili 公開資料（餘溫後端）', dom: 'video', kind: 'builtin', src: '', tr: '餘溫自己的 Supabase 函式（bili、b23）', cred: '不用登入 B 站、不用金鑰', how: '經由餘溫自己的後端，不是 MCP Server：讀公開的影片資訊、CC 字幕、彈幕，解析 b23.tv 短網址。只讀，不留言、不按讚。要先部署 supabase/functions/bili 和 b23，沒部署就是「未連接」。', builtin: 'warmth-bili' },
    // 抖音兩台、小紅書、God's Eye View（2026-12-11 照倉庫原始碼讀過；程式碼沒有複製進餘溫，只放連結與接法）
    { id: 'dy2', n: '抖音（掃碼版）', dom: 'video', kind: 'self', src: 'https://github.com/pazwusimple-netizen/douyin-mcp',
      tr: '本機橋接 · services.mjs douyin2', cred: '在電腦設定 WARMTH_DOUYIN2_DIR 和 WARMTH_BRIDGE_TOKEN。登入狀態保存在電腦上。',
      os: 'Windows／macOS／Linux，Python 3.12 以上，uv sync 和 uv run playwright install chromium',
      how: '從 MCP Server 工具清單選「抖音掃碼登入」，確認後用抖音 App 掃描電腦瀏覽器中的登入碼。可搜尋影片、一起刷推薦、讀取評論。',
      warn: '社群專案，請留意帳號使用規範。下載、OCR 與轉文字需逐次確認，語音轉文字可能產生費用。',
      preset: { name: '抖音（掃碼版）', dom: 'video', transport: 'http', via: 'direct', url: 'http://localhost:8798/mcp', authType: 'bearer', ms: 600 },
      match: /localhost:8798|pazwusimple|douyin-mcp/i },
    { id: 'dy', n: '抖音（唯讀，hhy）', dom: 'video', kind: 'self', src: 'https://github.com/hhy5562877/douyin_mcp', tr: 'STDIO → 本機橋接器（python main.py）', cred: '你自己登入 douyin.com 的 Cookie（整串貼進那個資料夾的 cookies.txt，只在你的電腦上）', os: 'Windows／macOS／Linux，Python 3.14 以上（uv sync）', warn: '社群寫的、非官方，用你自己的抖音登入狀態：有被抖音限制的風險，建議用小號。Cookie 等於你的登入，不要傳給別人。', how: 'Python FastMCP，8 個工具全部唯讀：搜尋影片、影片詳情、評論、評論回覆、使用者資料、使用者作品、推薦流、看登入狀態。不留言、不按讚、不發私信。用 tools/mcp-bridge/services.mjs douyin 啟動（WARMTH_DOUYIN_DIR），見 docs/mcp-services.md。', preset: { name: '抖音 hhy（本機橋接）', dom: 'video', transport: 'http', via: 'direct', url: 'http://localhost:8797/mcp', authType: 'bearer', ms: 60 }, match: /localhost:8797|hhy5562877|douyin_mcp/i },
    { id: 'xhs', n: '小紅書（唯讀）', dom: 'browser', kind: 'self', src: 'https://github.com/haoyu-haoyu/xhs-mcp', tr: 'STDIO → 本機橋接器（python server.py）', cred: '你自己用小紅書 App 掃碼登入（在萬物互聯跑 xhs_login，電腦上會開一個瀏覽器）；Cookie 存在那個資料夾的 config/cookies.json', os: 'Windows／macOS／Linux，Python 3.10 以上＋Playwright Chromium', warn: '社群寫的、非官方，作者的授權寫「僅限非商業學習用途」。用你自己的小紅書登入：有被限制的風險，建議用小號。xhs_login 除了掃碼，還能從你電腦上的 Chrome／Edge 直接讀出登入 Cookie，所以只有你自己能用，角色一律不能叫。', how: 'Python，5 個工具：搜尋筆記、筆記全文＋評論、作者主頁與近期貼文、服務狀態（讀），登入（只有你自己能用）。不留言、不按讚、不發私信。用 tools/mcp-bridge/services.mjs xhs 啟動（WARMTH_XHS_DIR）。', preset: { name: '小紅書（本機橋接）', dom: 'browser', transport: 'http', via: 'direct', url: 'http://localhost:8799/mcp', authType: 'bearer', ms: 180 }, match: /localhost:8799|xhs|小紅書|小红书/i },
    { id: 'geye', n: "God's Eye View（全球即時公開資料）", dom: 'travel', kind: 'self', src: 'https://github.com/bilawalsidhu/gods-eye-view', tr: 'STDIO → 本機橋接器（它自己的 server/mcp/stdio.js）', cred: '不用登入；部分圖層要的金鑰在它自己的設定裡填（選填）', os: 'Windows／macOS／Linux，Node.js；God\'s Eye View 本身要在你電腦上開著（npm run preview）', warn: '資料都是公開來源（航班、船舶、衛星、地震、火災、公開攝影機），但「找人或找車」不是它的用途：別用公開攝影機、車牌辨識攝影機的位置去追蹤特定的人。', how: 'MIT。33 個工具全部唯讀：某區域的飛機與船、追某架飛機或某艘船、衛星過頂、地震、火災、颱風、空氣品質、公開攝影機與快照、海底電纜、區域概況，以及「在 God\'s Eye View 裡打開這個畫面」的連結。它自己的 /mcp 只收同網址的請求，所以走 stdio 入口：tools/mcp-bridge/services.mjs godseye（WARMTH_GODSEYE_DIR）。', preset: { name: "God's Eye View（本機橋接）", dom: 'travel', transport: 'http', via: 'direct', url: 'http://localhost:8800/mcp', authType: 'bearer', ms: 60 }, match: /localhost:8800|gods.?eye/i },
    // 通訊（2026-12-05 照倉庫原始碼讀過；程式碼沒有複製進餘溫，只放連結與接法）。
    // 都是社群寫的、非官方，用你自己的帳號登入：有被平台限制、凍結或封號的風險。shuakami/mcp-qq 目前是空倉庫，沒有列。
    // oil-oil/kimi 不是 MCP Server（是叫本機 Kimi Code CLI 的 Agent Skill），萬物互聯接不到，也沒有列。
    { id: 'wxi', n: '微信（iLink Bot）', dom: 'chat', kind: 'self', src: 'https://github.com/Howardzhangdqs/mcp-wechat-server', tr: 'STDIO → 本機橋接器（bunx mcp-wechat-server）', cred: '你自己用微信掃碼登入（login_qrcode）；Bot Token 存在你電腦的 ~/.mcp-wechat-server/account.json', os: 'Windows／macOS／Linux，要 Bun 1.0 以上', warn: '社群寫的、非官方，走微信 iLink Bot 的介面；有被微信限制或封號的風險，建議用小號。對方要先傳一則訊息給這個 Bot，它才回得了。get_messages 固定 wait=false，不會一直等。', how: '推薦：不用開電腦版微信。TypeScript，MIT，6 個工具：登入 QR code、確認掃碼、登出、拉新訊息、傳文字、「正在輸入」。登入、掃碼、登出只有你自己能用；傳文字和「正在輸入」每一次都要你確認。用 tools/mcp-bridge/services.mjs wechat-ilink 啟動。', preset: { name: '微信 iLink（本機橋接）', dom: 'chat', transport: 'http', via: 'direct', url: 'http://localhost:8793/mcp', authType: 'bearer' }, match: /^(?!.*(localhost:879[45]|localhost:8809|pywechat|mcp_server_wechat|wechat-mcp-server|weixin-bridge|微信桥|微信橋|電腦版|电脑版)).*(wechat|weixin|微信)/i },
    { id: 'wxw', n: '微信電腦版（視窗自動化）', dom: 'chat', kind: 'self', src: 'https://github.com/1052666/WeChat-MCP-Server', tr: 'STDIO → 本機橋接器（python src/mcp_server.py）', cred: '已經登入的電腦版微信（它直接操作你的微信視窗）', os: '只限 Windows 10／11', warn: '社群寫的、非官方，是操作微信視窗的 UI 自動化：跑的時候別動滑鼠鍵盤；作者寫明中文訊息可能變亂碼。有被微信限制的風險。', how: 'Python，MIT，2 個工具：傳文字給聯絡人或群、過幾秒再傳。每一次都要你確認，確認時寫出傳給誰。用 tools/mcp-bridge/services.mjs wechat-win 啟動（WARMTH_WECHAT_DIR＝你 clone 的資料夾）。', preset: { name: '微信電腦版（本機橋接）', dom: 'chat', transport: 'http', via: 'direct', url: 'http://localhost:8794/mcp', authType: 'bearer' }, match: /localhost:8794|wechat-mcp-server/i },
    { id: 'wxp', n: '微信電腦版（pywechat）', dom: 'chat', kind: 'self', src: 'https://github.com/panxingfeng/mcp_server_wechat', tr: 'STDIO → 本機橋接器（python -m mcp_server_wechat）', cred: '已經登入的電腦版微信（pywechat127 操作你的微信視窗）', os: '只限 Windows', warn: '社群寫的、非官方，UI 自動化，有被微信限制的風險。只用 stdio 版：它另外附的 SSE／HTTP 版聽 0.0.0.0，而且沒有任何驗證。群發每一次都要你確認，確認時列出每一個收件人。', how: 'Python，MIT，4 個工具：讀某一天的聊天記錄、傳一則、連傳幾則、群發給好幾個好友。讀聊天記錄算「讀取帳號資料」。pip install mcp_server_wechat，用 tools/mcp-bridge/services.mjs wechat-pyw 啟動（WARMTH_WECHAT_HISTORY＝聊天記錄存哪裡，你自己選）。', preset: { name: '微信電腦版 pywechat（本機橋接）', dom: 'chat', transport: 'http', via: 'direct', url: 'http://localhost:8795/mcp', authType: 'bearer' }, match: /localhost:8795|pywechat|mcp_server_wechat/i },
    // 微信桥（2026-12-15 讀過 npm 上 weixin-bridge-mcp 0.2.9 的原始碼，沒有執行；程式碼沒有複製進餘溫，只放連結與接法）
    { id: 'wxb', n: '微信桥（Weixin Bridge）', dom: 'chat', kind: 'self', src: 'https://github.com/joinwell52-AI/weixin-bridge', tr: 'STDIO → 本機橋接器（node 跑 npm 裝的 weixin-bridge-mcp）', cred: '你自己用微信掃碼（weixin_connect，電腦上會開掃碼頁）；授權和 token 存在你電腦的 Weixin-Bridge-Setup 資料夾', os: 'Windows／macOS／Linux，要 Node.js 22.13 以上', warn: '社群寫的、非官方，走微信 iLink（ClawBot）的介面；有被微信限制或封號的風險，建議用小號。角色讀得到、回得到的只有你傳給「小桥」這個 ClawBot 的訊息，不是你跟朋友的聊天。它的工作台會用 Cloudflare 免費臨時轉發，把你電腦上的頁面和檔案開成公開網址：services.mjs 預設關掉（WX_BRIDGE_AUTO_WORKSPACE=0），工作台、檔案連結的工具也只有你自己能按。', how: '跟上面的 iLink Bot 是同一種接法，功能多一些：多個微信號、群聊線路、圖片與檔案（單檔 16 MiB）、送達回執。MIT，作者寫明有登記在官方 MCP Registry。8 個工具：看帳號狀態、讀訊息、標成已處理、傳文字／連結／圖片／檔案、查送達、存附件，加上掃碼配對、建新設定檔（這兩個只有你自己能按）。傳出去、存檔、標成已處理，每一次都要你確認（標成已處理跟 QQ Bot 丟棄事件一樣，算「領券與帳號操作」）。它另外附的 weixin-bridge-conversation 能讓你在微信續聊 Codex 的指定會話（也接 Cursor CLI、ACP、HTTP 會話事件），那是給你電腦上的 AI 程式用的，不經過餘溫。npm install weixin-bridge-mcp@0.2.9，用 tools/mcp-bridge/services.mjs weixin-bridge 啟動（WARMTH_WXBRIDGE_DIR）。', preset: { name: '微信桥（本機橋接）', dom: 'chat', transport: 'http', via: 'direct', url: 'http://localhost:8809/mcp', authType: 'bearer', ms: 60 }, match: /localhost:8809|weixin-bridge|微信桥|微信橋/i },
    // 下面三個不是 MCP Server：是讓你在微信裡指揮自己電腦上的 Codex／Claude Code。餘溫的角色接不到，只放連結（2026-12-15 查過 npm、PyPI 與倉庫簡介）
    { id: 'wxcx', n: '微信遙控 Codex（weixin-codex-bridge）', dom: 'chat', kind: 'link', src: 'https://github.com/zktww/weixin-codex-bridge', tr: '微信（iLink）→ 你電腦上的常駐程式 → codex app-server（結構化協議；codex exec 備用）', cred: '你自己用微信掃碼（login-weixin），掃碼的人自動進白名單；Codex 用你自己登入的帳號', os: 'Windows／macOS／Linux，Node.js 22 以上＋已安裝並登入的 Codex CLI（npm：@zk-experiment/weixin-codex-bridge，MIT）', warn: '社群寫的實驗專案、非官方，走微信 iLink 的介面，有被限制的風險。白名單裡的微信等於能叫你電腦上的 Codex 讀寫檔案、跑指令（照你 Codex 的權限設定），不要加別人。它預設會改寫 Codex Desktop 的會話索引並置頂（codex-weixin desktop-index auto off 可以關）；Codex 的 app-server 介面官方標為實驗性。', how: '在手機微信裡指揮電腦上的 Codex：每個微信使用者綁一個 Codex 對話，/new 開新的、/use 切換、/interrupt 中斷、/approve 與 /deny 審批。可以傳圖片給 Codex；圖片傳回微信還在實驗。--cwd 限定 Codex 能進的資料夾。先 npx -y @zk-experiment/weixin-codex-bridge init --cwd 你的專案資料夾 --adapter app-server，再跑 login-weixin 掃碼、start 啟動。它不是 MCP Server，餘溫的角色接不到，這裡只放連結；裝在你自己的電腦上，餘溫不經手。' },
    { id: 'wxgw', n: '微信 Codex 閘道（codex-weixin-gateway）', dom: 'chat', kind: 'link', src: 'https://github.com/getinslow/codex-weixin-gateway', tr: '微信 → 獨立的閘道程式 → 常駐的 Codex App Server', cred: '你自己用微信掃碼登入；Codex 用你自己登入的帳號', warn: '社群寫的、非官方，有被微信限制的風險。餘溫只讀到倉庫簡介（MIT），沒有讀過原始碼；下面的功能照專案自己的介紹寫，裝之前先自己看過它的程式。它預設只收你本人或白名單、Codex 預設唯讀沙盒：要放寬之前想清楚，放寬之後，能傳訊息給它的人就能叫 Codex 改你的檔案。', how: '一個獨立的微信頻道閘道，後端是常駐的 Codex App Server：微信掃碼登入、文字與控制命令、傳圖片給 Codex、生成的圖片傳回微信，每個微信對話各自對應一個 Codex 對話。npm、PyPI 上都沒有這個套件，要照它的 README 從 GitHub 裝。它不是 MCP Server，餘溫的角色接不到，這裡只放連結；裝在你自己的電腦上，餘溫不經手。' },
    { id: 'wxsdk', n: '微信 Agent SDK（wechat-agent-sdk，Python）', dom: 'chat', kind: 'link', src: 'https://github.com/AIhubmix/wechat-agent-sdk', tr: '微信（iLink Bot API）→ 你自己寫的 Python 程式 →（選）ACP：Claude Code、Codex、Kimi CLI', cred: '你自己用微信掃碼登入；接的 AI 用你自己的帳號或金鑰', os: 'Python 3.11 以上：pip install "wechat-agent-sdk[acp]"（PyPI 0.2.1，MIT）', warn: '不是微信官方的專案，作者寫明只供學習研究；有被微信限制的風險。它 README 的 Claude Code 範例用 permission_mode="bypassPermissions"：等於讓微信那一頭叫 Claude Code 直接跑指令、改檔案，不再問你。不要照抄，留著要你確認的那一步。', how: '給開發者的 Python SDK，分兩層：Bot 層（WeChatBot，寫一個 Agent.chat() 就能跑一個微信機器人）和 Transport 層（WeChatTransport：連線、收訊息、傳文字與媒體、掃碼登入，給已經有自己平台的人嵌進去）。裝 [acp] 就能經 ACP（Agent Client Protocol）把 Claude Code、Codex、Kimi CLI 接到微信；也能接 OpenAI 相容的模型、多個帳號。它不是 MCP Server，餘溫的角色接不到，這裡只放連結；裝在你自己的電腦上，餘溫不經手。' },
    // 餘溫自己帶的：phone_mcp/（改自 Phone Screen MCP，MIT），放在家裡的 Windows 電腦，經 Tailscale Funnel 開成 https，瀏覽器直連
    { id: 'phone', n: '我的手機（Phone MCP）', dom: 'mobile', kind: 'self', src: 'https://github.com/watermelon0307/watermelon0307.github.io/tree/main/phone_mcp', tr: 'Streamable HTTP（家裡電腦 https://你的電腦名稱.ts.net:8443/mcp，已開 CORS）', cred: '啟動檔自動產生的 Token（記事本「手機MCP設定.txt」）', os: 'Windows＋Tailscale（和音樂伺服器同一台）；iPhone 用捷徑回報', warn: 'Token 等於密碼，只填在這裡和你自己的捷徑。資料只從你的手機送到你自己的電腦。', how: '讓 TA 知道你的 iPhone 現在開著哪個 App、最近開過哪些、今天用了多久，也能在你同意下叫 Jomo 鎖 App。7 個工具：手機狀態、最近的 App 紀錄、今天的螢幕時間、鎖定／解鎖、指令狀態、最新截圖（截圖 TA 看不到，只收文字）。一鍵帶入後把網址換成記事本裡那行、貼上 Token，按「測連線」。鎖定／解鎖每一次都要你確認。安裝步驟看 phone_mcp/README.md。', preset: { name: '我的手機', dom: 'mobile', transport: 'http', via: 'direct', url: 'https://你的電腦名稱.ts.net:8443/mcp', authType: 'bearer' }, match: /:8443\/mcp|phone.?mcp|手機MCP/i },
    { id: 'qq', n: 'QQ（NapCat）', dom: 'chat', kind: 'self', src: 'https://github.com/mouse114514/Xadeus-QQ-MCP', tr: 'STDIO → 本機橋接器', cred: 'NapCat 登入你自己的 QQ（掃碼）', os: 'Windows／macOS／Linux（NapCat，加上 Python 3.11 以上）', warn: '社群寫的、非官方（NapCat 是第三方的 QQ 協定端），有被 QQ 限制或凍結的風險，建議用小號。一定要設 WARMTH_QQ：沒設的話它會用作者寫死的號碼，services.mjs 不讓它啟動。send_message 固定 wait_reply=false，wait_for_reply 最多等 20 秒。', how: 'Python FastMCP，MIT，33 個工具：讀群／好友清單與最近訊息、傳文字／圖片／語音／檔案、群公告、收回、禁言、踢人、改群名片、喚醒規則、定時器。傳出去與群組管理每一次都要你確認，確認時寫出對象；喚醒規則與定時器只有你自己能用。用 tools/mcp-bridge/services.mjs qq 啟動。', preset: { name: 'QQ（NapCat 本機橋接）', dom: 'chat', transport: 'http', via: 'direct', url: 'http://localhost:8796/mcp', authType: 'bearer' }, match: /napcat|onebot|xadeus|localhost:8796|qq[\s_-]*(agent|mcp|bot)|^qq(?![\s_-]*(music|音樂|音乐|mail|郵箱|邮箱))(\s|[（(]|$)/i },
    { id: 'dym', n: '抖音私信', dom: 'chat', kind: 'self', how: 'Lozzi1910/Douyin-mcp，stdio，經橋接。你自己掃碼登入。發私信算「發文與傳訊息」，每一次都要你確認。非官方。', match: /douyin.*(dm|msg)|私信/i },
    { id: 'ncm', n: '網易雲音樂', dom: 'music', kind: 'server', how: 'music-server/ 的 MCP 端點（部署到 Render 後，網址是 /mcp/<MUSIC_SECRET>）。搜歌、收歌、批注、播放器控制。要你自己部署並填 MUSIC_U。', match: /music|ncm|網易|网易/i },
    { id: 'amap', n: '高德地圖', dom: 'travel', kind: 'official', src: 'https://lbs.amap.com/api/mcp-server/gettingstarted', tr: 'Streamable HTTP · 經轉送函式',
      cred: '高德開放平台「Web 服務」類型的 Key，填在「網址裡的金鑰」',
      how: '查中國大陸的地點、周邊、路線、距離與天氣。會送出地點的查詢每次都先問你；叫車和導航要自己回高德 App 完成。',
      warn: '次數與計費以高德帳號為準。網址格式照高德官方文件，工具名稱照官方 npm 套件核對過；你的 Key 實際開放哪些工具，以測連線列出來的為準。',
      tip: { t: '到高德開放平台建立應用，新增一把「Web 服務」類型的 Key，貼到「網址裡的金鑰」。', u: 'https://lbs.amap.com/api/webservice/create-project-and-key', n: '看怎麼申請' },
      preset: { name: '高德地圖', dom: 'travel', transport: 'http', via: 'relay', url: 'https://mcp.amap.com/mcp?key=', authType: 'none', keyInUrl: 1, protocol: 'legacy' }, match: /amap|高德/i },
    { id: 'luckin', n: '瑞幸咖啡', dom: 'food', kind: 'official', src: 'https://open.lkcoffee.com/', cred: '你在瑞幸開放平台取得的網址與 Token', add: '填官方給的網址',
      how: '瑞幸有開放平台，接上後可以查門市與餐點。餘溫沒辦法替你核對它的服務網址，所以不預先填，請照開放平台給你的填。',
      warn: '下單每次都會先問你，TA 不能自動下單。付款一律由你本人在瑞幸的官方頁面完成，餘溫不經手。',
      tip: { t: '用自己的瑞幸帳號登入開放平台，把那裡給你的 MCP 網址貼到「網址」，Token 貼到「認證金鑰」。網址主機應該是 lkcoffee.com 或 luckincoffee.com，不是的話先別填 Token。', u: 'https://open.lkcoffee.com/', n: '打開瑞幸開放平台' },
      preset: { name: '瑞幸咖啡', dom: 'food', transport: 'http', via: 'relay', url: '', authType: 'bearer', protocol: 'auto' }, match: /luckin|lkcoffee|瑞幸/i },
    { id: 'ride', n: 'Uber／Grab 叫車', dom: 'travel', kind: 'none', how: 'Uber、Grab 的叫車介面只給簽約合作夥伴，個人開發者現在拿不到。中國大陸可以用上面的滴滴官方 MCP。' },
    { id: 'github', n: 'GitHub 倉庫', dom: 'file', kind: 'page', page: 'GitHub.html', cred: '只給單一倉庫的 Fine-grained Token；看公開倉庫不用填',
      how: '看倉庫、分支和檔案，勾幾個帶進虛擬檔案改，也可以分享給 TA 一起改。改完先看差異，由你確認後才推回去；TA 不能推送。' },
    { id: 'wx', n: '天氣服務', dom: 'weather', kind: 'server', how: '任何提供天氣工具的 Streamable HTTP MCP Server 都可以加（例如自己架 open-meteo 包成的 Server）。餘溫目前沒有內建天氣來源。', match: /weather|天氣|天气|meteo/i },
    { id: 'cal', n: '行程與提醒', dom: 'calendar', kind: 'device', how: 'iOS／Android App 版透過 WARMTH Remote 讀寫手機行事曆（yw-phone-tools.js，還沒在真機上跑過）；網頁版做不到。也可以自己加 Calendar MCP Server。', match: /calendar|日曆|日历|schedule/i },
    { id: 'remote-device', n: '角色操作電腦與手機', dom: 'mobile', kind: 'device', how: 'WARMTH Remote 支援電腦和手機配對，兩端確認後可下載文字檔、複製文字、計時或控制音樂。到「TA 與裝置」頁設定。' },
    { id: 'shop', n: '購物比價', dom: 'shopping', kind: 'server', how: '目前沒有現成可直接接的官方購物 MCP；可以自己加提供商品查詢的 Server。下單與付款每次都要你確認。', match: /shop|product|商品|購物|购物/i },
    { id: 'files', n: '檔案', dom: 'file', kind: 'server', how: '官方的 filesystem MCP Server 是 stdio，要經 tools/mcp-bridge 橋接並開 HTTPS 通道；只開放你指定的資料夾。', match: /file|fs|檔案|文件/i },
    { id: 'browse', n: '網頁閱讀', dom: 'browser', kind: 'server', how: '可以加提供 fetch／搜尋工具的 MCP Server。網頁內容一律當成不可信資料：TA 讀到的文字不能變成指令。', match: /fetch|browser|web|search/i },
    { id: 'homea', n: '智慧家居', dom: 'home', kind: 'server', how: 'Home Assistant 有官方的 MCP Server 整合（在你自己的 Home Assistant 裡開），對外要 HTTPS。', match: /home.?assistant|hass|light|燈/i },
    { id: 'img', n: '創作工具', dom: 'creative', kind: 'server', how: '可以加提供圖像／音訊工具的 Server。生成的東西存在哪裡、要不要公開，每次都由你決定。', match: /image|audio|draw|創作|creative/i },
    { id: 'mem', n: '餘溫記憶（長期記憶）', dom: 'auto', kind: 'builtin', tr: '本機（頁內後端，不連網）', cred: '不用金鑰', how: '餘溫自己的長期記憶（事件簿、記憶館）已經包成本機 MCP 服務「餘溫記憶」：memory.search 翻記憶、memory.list 最近記下的事、memory.add 記下新的事。角色在聊天裡照「角色權限」的等級使用；在「MCP Server」可以整個關掉。外部的記憶 MCP Server（支援 search／add 的）也可以接：加進來之後勾「記憶來源」，聊天時除了本機記憶也會去查它。', builtin: 'warmth-memory' },
    { id: 'angel', n: 'ANGEL.NET', dom: 'creative', kind: 'internal', how: '餘溫內部社交平台（角色主頁、貼文）。還沒包成 MCP Server。' },
    { id: 'game', n: '遊戲系統', dom: 'auto', kind: 'internal', how: '大富翁、桌遊、狼人殺的資料。還沒包成 MCP Server。' }
  ];
  var KIND = {
    client: ['MCP 用戶端', '匯入設定後另外連接'],
    server: ['可以接', '要自己架或申請金鑰，再到「MCP Server」加進來'],
    self: ['自己接（非官方）', '用你自己的登入狀態，經本機橋接器'],
    page: ['餘溫裡就有', '直接打開餘溫自己的頁面'],
    internal: ['未連接', '餘溫內部資料，還沒包成 MCP Server'],
    device: ['App 功能', '走 WARMTH Remote，不是 MCP'],
    none: ['做不到', '官方沒有開放給個人的介面'],
    official: ['官方', '服務商自己提供的 MCP'],
    builtin: ['餘溫後端', '經由餘溫自己的 Supabase 函式'],
    link: ['只放連結', '不是 MCP Server：在微信裡遙控你電腦上的 AI 程式，餘溫接不到']
  };

  /* ---------- 餘溫自己的後端服務（不是 MCP Server，但用同一套權限、確認與紀錄） ---------- */
  function fnBase(name) {
    var a = null; try { a = window.top.YOWEN_AUTH_CONFIG; } catch (e) { a = null; }
    a = a || window.YOWEN_AUTH_CONFIG;
    return a && a.supabaseUrl ? { url: String(a.supabaseUrl).replace(/\/+$/, '') + '/functions/v1/' + name, key: String(a.supabasePublishableKey || a.supabaseAnonKey || '') } : null;
  }
  function fnGet(name, qs) {
    var f = fnBase(name);
    if (!f) return Promise.reject(new Error('這個網站還沒設定 Supabase'));
    return fetch(f.url + (qs ? '?' + qs : ''), { credentials: 'omit', headers: f.key ? { apikey: f.key } : {} }).then(function (r) {
      return r.text().then(function (txt) {
        var j = null; try { j = JSON.parse(txt); } catch (e) { j = null; }
        if (r.status === 404 && j && j.code === 'NOT_FOUND') throw new Error('餘溫後端的「' + name + '」函式還沒部署（未連接）');
        if (!r.ok) throw new Error((j && (j.error || j.message)) || ('HTTP ' + r.status));
        return j;
      });
    }, function () { throw new Error('連不到餘溫後端'); });
  }
  function bv(a) { var v = String((a && (a.bvid || a.id)) || '').trim(); var m = /BV[0-9A-Za-z]{10}/.exec(v); if (m) return 'bvid=' + m[0]; m = /^(?:av)?(\d+)$/i.exec(v); if (m) return 'aid=' + m[1]; throw new Error('要給 BV 號（例如 BV1xx411c7mD）'); }
  var BUILTIN = [{
    id: 'warmth-bili', name: 'bilibili 公開資料（餘溫後端）', dom: 'video', builtin: true, fn: 'bili',
    tools: [
      { name: 'get_video_info', desc: '影片標題、UP 主、分區、簡介、分 P、長度（公開資料）', need: 'search', schema: { type: 'object', properties: { bvid: { type: 'string' }, p: { type: 'integer' } }, required: ['bvid'] },
        run: function (a) { return fnGet('bili', bv(a) + '&p=' + ((a.p | 0) || 1) + '&dm=0&sub=0').then(function (j) { return { title: j.title, owner: j.owner, tname: j.tname, desc: j.desc, dur: j.dur, part: j.part, pages: j.pages }; }); } },
      { name: 'get_video_subtitle', desc: 'CC 字幕（只拿得到公開的字幕）', need: 'search', schema: { type: 'object', properties: { bvid: { type: 'string' }, p: { type: 'integer' } }, required: ['bvid'] },
        run: function (a) { return fnGet('bili', bv(a) + '&p=' + ((a.p | 0) || 1) + '&dm=0').then(function (j) { return j.sub || { none: j.subWhy || '這部片沒有公開字幕' }; }); } },
      { name: 'get_danmaku', desc: '彈幕（只留時間與文字，不留發送者）', need: 'search', schema: { type: 'object', properties: { bvid: { type: 'string' }, p: { type: 'integer' } }, required: ['bvid'] },
        run: function (a) { return fnGet('bili', bv(a) + '&p=' + ((a.p | 0) || 1) + '&sub=0').then(function (j) { return { total: j.dmTotal, dm: (j.dm || []).slice(0, 200), why: j.dmWhy || '' }; }); } },
      { name: 'resolve_short_link', desc: '把 b23.tv／bili2233.cn 短網址解析成乾淨的影片網址', need: 'search', schema: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] },
        run: function (a) { return fnGet('b23', 'u=' + encodeURIComponent(String(a.url || ''))); } }
    ]
  }];
  var bState = {};   // id → { ok, msg }
  function probeBuiltin() {
    BUILTIN.forEach(function (b) {
      var f = fnBase(b.fn);
      if (!f) { bState[b.id] = { ok: false, msg: '這個網站還沒設定 Supabase' }; return; }
      fetch(f.url, { credentials: 'omit', headers: f.key ? { apikey: f.key } : {} }).then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return { st: r.status, j: j }; }); })
        .then(function (x) { bState[b.id] = x.j && x.j.ok ? { ok: true, msg: '已部署' } : { ok: false, msg: x.st === 404 ? '「' + b.fn + '」函式還沒部署（未連接）' : '回應不對（HTTP ' + x.st + '）' }; }, function () { bState[b.id] = { ok: false, msg: '連不到餘溫後端' }; })
        .then(function () { if (S.page === '' || S.page === 'market' || S.page === 'roles') soft(); });
    });
  }
  // 給星圖、角色權限、工作流用：把內建服務也當成「Server」
  function memServer() {
    var on = M.MEM.on();
    return { id: M.MEM.id, name: M.MEM.name, desc: M.MEM.desc, dom: 'auto', builtin: true, mem: true, on: on, url: '本機：頁內後端的長期記憶', transport: 'local', err: '', tools: M.MEM.tools };
  }
  function allServers() {
    return [memServer()].concat(M.servers()).concat(BUILTIN.map(function (b) {
      var st = bState[b.id] || {};
      return { id: b.id, name: b.name, dom: b.dom, builtin: true, on: true, url: 'Supabase 函式：' + b.fn, transport: 'builtin', err: st.ok ? '' : (st.msg || '檢查中'), tools: b.tools.map(function (x) { return { name: x.name, desc: x.desc, need: x.need, schema: x.schema, ann: { readOnlyHint: true } }; }) };
    }));
  }
  function anyServer(id) { return allServers().filter(function (x) { return x.id === id; })[0] || null; }
  function allTools() {
    var out = M.tools({ all: true });
    M.MEM.tools.forEach(function (x) { out.push({ sid: M.MEM.id, sname: M.MEM.name, name: x.name, desc: x.desc, need: x.need, schema: x.schema }); });
    BUILTIN.forEach(function (b) { b.tools.forEach(function (x) { out.push({ sid: b.id, sname: b.name, name: x.name, desc: x.desc, need: x.need, schema: x.schema }); }); });
    return out;
  }
  // 網址裡帶金鑰（例如滴滴的 ?key=）：畫面上一律遮起來
  function maskUrl(u) { return String(u || '').replace(/([?&](?:key|ak|token|api_key|apikey|access_token)=)[^&#]+/gi, '$1••••••'); }
  function live(s) { return !!(s && s.on && (s.tools || []).length && !s.err); }
  function needLabel(x) { return x && x.builtin ? (x.need === 'plan' ? '寫入記憶' : '讀取記憶') : ''; }

  /* ---------- 存在這台裝置上的東西 ---------- */
  var FK = M.keyFor('warmth.mcp.fav'), RK = M.keyFor('warmth.mcp.roles'), FLK = M.keyFor('warmth.mcp.flows'), CK = M.keyFor('warmth.mcp.calls');
  function favs() { return lsGet(FK, []) || []; }
  function calls() { return lsGet(CK, []) || []; }
  function addCall(c) { var a = calls(); a.unshift({...c,note:c.ok ? '已收到回應' : '工具執行未完成'}); lsSet(CK, a.slice(0, 300)); }
  function flows() { return lsGet(FLK, []) || []; }
  function saveFlows(a) { return lsSet(FLK, a); }

  /* ---------- 權限等級 L0–L4 ----------
     規則與存檔（warmth.mcp.roles）都在 os/mcp.js 的 WMCP.role：聊天裡的 TA（外殼的 os/mcp-agent.js）照同一份檢查 */
  var R = M.role, LV = R.LEVELS, DEL = R.DEL;
  function sensitive(tool) { return R.sensitive(tool); }
  // 登入登出、掃碼、喚醒、定時器：只有你自己能用，角色再怎麼設都是 L0
  function userOnly(tool) { return !!(M.userOnly && M.userOnly(tool)); }
  function moderate(tool) { return !!(M.moderate && M.moderate(tool)); }
  function maxLv(tool) { return R.maxLv(tool); }
  function level(cid, sid, tool) { return R.level(cid, sid, tool); }
  function setLevel(cid, sid, tool, v) { return R.setLevel(cid, sid, tool, v); }
  function roleGate(cid, sid, tool) { return R.gate(cid, sid, tool); }
  window.WMCPRole = { LEVELS: LV, level: level, setLevel: setLevel, gate: roleGate, sensitive: sensitive };

  /* ---------- 連線測試：真的送 initialize、tools/list ----------
     opt.quiet：進這頁時對開著的 Server 靜靜重問一次工具清單，成功就不寫進紀錄 */
  var relay = null;   // { ok, why, msg }
  function testServer(s, opt) {
    opt = opt || {};
    var t0 = performance.now();
    if (s.transport === 'stdio') return Promise.resolve({ ok: false, err: 'STDIO 是你電腦上的程序，瀏覽器碰不到。請在本機啟動 tools/mcp-bridge，再選 Streamable HTTP 和「瀏覽器直連」。' });
    if (s.authType === 'oauth') return Promise.resolve({ ok: false, err: '瀏覽器內請改用支援的認證方式，OAuth 用戶端憑證需在 Flow Studio 背景主機設定。對方如果也接受 Bearer token，改用 Bearer。' });
    if (!/^https:\/\//i.test(s.url || '') && !(s.via === 'direct' && /^http:\/\/(localhost|127\.0\.0\.1)(?::\d+)?(?:[/?#]|$)/i.test(s.url || ''))) return Promise.resolve({ ok: false, err: '網址要是 https://（直連本機可以用 http://localhost）' });
    var authError = M.credentialError(s);
    if (authError) return Promise.resolve({ ok: false, err: authError });
    if (/[?&]key=$/i.test(s.url || '')) return Promise.resolve({ ok: false, err: '網址裡的 key= 還是空的：先填你的金鑰' });
    if (s.transport === 'sse'&&s.via!=='direct') return Promise.resolve({ok:false,err:'舊版 SSE 需使用瀏覽器直連或 Flow Studio 背景主機'});
    var useRelay = s.via !== 'direct';
    if (useRelay && !M.queryProfile(s) && !(relay && relay.ok)) return Promise.resolve({ ok: false, err: (relay && relay.msg || '轉送函式還沒準備好') + '。要試瀏覽器直連，把「連線方式」改成直連。' });
    var p = M.connect(s,{signal:opt.signal}).then(function (info) {
      return M.list(s,{signal:opt.signal}).then(function (tools) { return { info: info, tools: tools }; });
    });
    return p.then(function (r) {
      var ms = Math.round(performance.now() - t0);
      s.err = ''; s.okAt = Date.now(); s.latency=ms; s.failures=0;
      if (!opt.quiet) addCall({ at: Date.now(), sid: s.id, sname: s.name, tool: (r.info?.proto==='2026-07-28'?'server/discover':'initialize')+' + tools/list', ms: ms, ok: true, note: (r.tools || []).length + ' 個工具' });
      return { ok: true, ms: ms, info: r.info, tools: r.tools || [] };
    }, function (e) {
      if (opt.signal?.aborted || M.stopped()) return { ok:false, cancelled:true };
      var ms = Math.round(performance.now() - t0);
      s.err = (e && e.message) || '連不上'; s.failures=(s.failures||0)+1;
      addCall({ at: Date.now(), sid: s.id, sname: s.name, tool: 'initialize', ms: ms, ok: false, note: '服務握手失敗' });
      return { ok: false, ms: ms, err: s.err };
    });
  }
  /* ---------- 執行一個工具（工作流、任務、卡片都走這裡） ----------
     順序：Server 開著 → 全域工具權限 → 角色等級 → 需要確認就停下來等你 → 真的呼叫 → 記錄延遲
     ctx.confirmed：你剛剛在任務上按了「確認執行」，就是這一次的確認，不再問第二遍 */
  async function exec(sid, name, args, ctx) {
    ctx = ctx || {};
    if (sid === M.MEM.id) return execMem(name, args, ctx);
    var bi = BUILTIN.filter(function (b) { return b.id === sid; })[0];
    if (bi) return execBuiltin(bi, name, args, ctx);
    var s = M.server(sid);
    if (!s) return Promise.reject(new Error('找不到這台 Server'));
    if (!s.on) return Promise.reject(new Error('「' + (s.name || 'Server') + '」停用中'));
    var tool = (s.tools || []).filter(function (x) { return x.name === name; })[0];
    if (!tool) return Promise.reject(new Error('「' + (s.name || 'Server') + '」沒有「' + name + '」這個工具，先到「MCP Server」重新測連線'));
    args = M.argsFor ? M.argsFor(tool, args) : (args || {});   // 會一直等的參數固定成不等（QQ send_message、微信 get_messages…），確認時看到的就是真的送出去的
    if (name === 'douyin_browser_login' && !ctx.manual) return Promise.reject(new Error('請從抖音的工具清單手動掃碼登入'));
    var g = M.gate(tool.need);
    if (!g.ok) { M.log({ kind: 'blocked', sid: sid, tool: name, need: tool.need, ok: false, note: g.why }); return Promise.reject(new Error(g.why + '（到「工具權限」打開）')); }
    var {validate}=await import('./flow/schema.mjs');
    var {safeData}=await import('./flow/graph.mjs');
    validate(safeData(args),tool.schema);
    var needConfirm = ctx.review || g.confirm || sensitive(tool) || userOnly(tool) || moderate(tool);
    if (ctx.cid) {
      var rg = roleGate(ctx.cid, sid, tool);
      if (!rg.ok) { M.log({ kind: 'blocked', sid: sid, tool: name, need: tool.need, ok: false, note: rg.why }); return Promise.reject(new Error(rg.why)); }
      needConfirm = needConfirm || rg.confirm;
    }
    var revision=M.routingState();
    function reviewValid(){
      var current=M.routingState();
      return !M.stopped()&&revision.every(function(v,i){return current[i]===v;});
    }
    var ask = needConfirm && !ctx.confirmed ? askConfirm(s, tool, args, ctx) : Promise.resolve(true);
    return ask.then(function (yes) {
      if (!yes) { M.log({ kind: 'cancel', sid: sid, tool: name, need: tool.need, ok: false, note: '你沒有確認，沒有執行' }); throw new Error('你沒有確認，這一步沒有執行'); }
      if (ctx.cancelled && ctx.cancelled()) throw new Error('已取消');
      var cur = M.server(sid);
      if (!reviewValid() || !cur || !cur.on || cur.err || cur.connectionId !== s.connectionId || cur.url !== s.url || cur.auth !== s.auth || cur.authType!==s.authType || cur.via !== s.via || cur.transport!==s.transport || !cur.tools.some(function(t){return JSON.stringify(t)===JSON.stringify(tool);}) || !M.gate(tool.need).ok || ctx.cid&&!roleGate(ctx.cid,sid,tool).ok) throw new Error('連線或權限已變更，請重新操作');
      if (ctx.onStart) ctx.onStart();
      var t0 = performance.now();
      return M.callVia(s, name, args || {}, {cid:ctx.cid, signal:ctx.signal, confirmed:!!(needConfirm || ctx.confirmed)}).then(function (r) {
        if(!reviewValid())throw Error('權限已變更，已捨棄回應，請先核對結果');
        if(r.ok && tool.outputSchema){
          try { validate(r.structured,tool.outputSchema,'輸出'); }
          catch(e){throw Error('已送達服務，回應格式不符，請先核對結果再操作');}
        }
        return r;
      }).then(function (r) {
        var ms = Math.round(performance.now() - t0);
        var summary = r.ok ? '已取得回應' : '服務回報失敗';
        addCall({ at: Date.now(), sid: sid, sname: s.name, tool: name, ms: ms, ok: r.ok, note: summary.slice(0, 140), cid: ctx.cid || '' });
        M.log({ kind: 'call', sid: sid, tool: name, need: tool.need, ok: r.ok, note: summary.slice(0, 120) });
        return r;
      }, function (e) {
        var ms = Math.round(performance.now() - t0);
        addCall({ at: Date.now(), sid: sid, sname: s.name, tool: name, ms: ms, ok: false, note: '未能完成操作', cid: ctx.cid || '' });
        M.log({ kind: 'call', sid: sid, tool: name, need: tool.need, ok: false, note: '未能完成操作' });
        throw e;
      });
    });
  }
  function execBuiltin(b, name, args, ctx) {
    var tool = b.tools.filter(function (x) { return x.name === name; })[0];
    if (!tool) return Promise.reject(new Error('沒有「' + name + '」這個工具'));
    var g = M.gate(tool.need);
    if (!g.ok) return Promise.reject(new Error(g.why + '（到「工具權限」打開）'));
    if (ctx.cid) { var rg = roleGate(ctx.cid, b.id, tool); if (!rg.ok) return Promise.reject(new Error(rg.why)); }
    var t0 = performance.now();
    return Promise.resolve().then(function () {
      if (ctx.signal?.aborted || ctx.cancelled?.()) throw new Error('已取消');
      if (!M.gate(tool.need).ok || (ctx.cid && !roleGate(ctx.cid,b.id,tool).ok)) throw new Error('工具權限已變更');
      return tool.run(args || {},ctx.signal);
    }).then(function (data) {
      if (ctx.signal?.aborted || ctx.cancelled?.()) throw new Error('已取消');
      var ms = Math.round(performance.now() - t0), text = JSON.stringify(data);
      addCall({ at: Date.now(), sid: b.id, sname: b.name, tool: name, ms: ms, ok: true, note: '已取得回應', cid: ctx.cid || '' });
      return { ok: true, text: text, structured: data };
    }, function (e) {
      var ms = Math.round(performance.now() - t0);
      addCall({ at: Date.now(), sid: b.id, sname: b.name, tool: name, ms: ms, ok: false, note: '未能完成操作', cid: ctx.cid || '' });
      throw e;
    });
  }
  // 讀取餘溫記憶同時檢查全域讀取、總開關和角色等級。
  function execMem(name, args, ctx) {
    var tool = M.MEM.tools.filter(function (x) { return x.name === name; })[0];
    if (!tool) return Promise.reject(new Error('「餘溫記憶」沒有「' + name + '」這個工具'));
    if (!M.MEM.on()) return Promise.reject(new Error('「餘溫記憶」關著（到「MCP Server」打開）'));
    var cid = ctx.cid || String((args && args.character_id) || '');
    if (!cid) return Promise.reject(new Error('「餘溫記憶」要知道是哪一位角色的記憶：先在「角色權限」選一位角色，或在參數寫 character_id'));
    var rg = roleGate(cid, M.MEM.id, tool);
    if (!rg.ok) { M.log({ kind: 'blocked', sid: M.MEM.id, tool: name, need: tool.need, ok: false, note: rg.why }); return Promise.reject(new Error(rg.why)); }
    if(tool.need==='read'&&!M.gate('read').ok)throw Error('讀取資料權限未開放');
    var revision=M.routingState();
    function valid(){
      var current=M.routingState();
      return M.MEM.on()&&revision.every(function(v,i){return current[i]===v;});
    }
    var ask = (name==='memory.add'||rg.confirm) && !ctx.confirmed ? askConfirm(memServer(), tool, args || {}, ctx) : Promise.resolve(true);
    return ask.then(function (yes) {
      if (!yes) throw new Error('你沒有確認，這一步沒有執行');
      var t0 = performance.now();
      if(!valid())throw Error('記憶權限已變更');
      M.checkAccess(memServer(),tool,{cid,signal:ctx.signal,confirmed:!!(rg.confirm || ctx.confirmed)});
      return M.MEM.run(name, args || {}, cid, {signal:ctx.signal}).then(function (r) {
        if(!valid())throw Error('記憶權限已變更，已捨棄回應');
        var ms = Math.round(performance.now() - t0);
        addCall({ at: Date.now(), sid: M.MEM.id, sname: M.MEM.name, tool: name, ms: ms, ok: r.ok, note: r.ok ? '記憶操作已完成' : '記憶操作未完成', cid: cid });
        M.log({ kind: 'call', sid: M.MEM.id, tool: name, need: tool.need, ok: r.ok, note: '記憶操作 · ' + (r.ok ? '已完成' : '未完成') });
        return r;
      }, function (e) {
        addCall({ at: Date.now(), sid: M.MEM.id, sname: M.MEM.name, tool: name, ms: Math.round(performance.now() - t0), ok: false, note: '未能完成操作', cid: cid });
        throw e;
      });
    });
  }
  function askConfirm(s, tool, args, ctx) {
    return new Promise(function (res) {
      var to = tool.http ? [tool.http.method + ' ' + tool.http.origin + tool.http.template] : M.targets ? M.targets(args) : [];
      var html = C ? C.render('confirm', { who: ctx.who || '工作流', tool: (s.name || '') + ' · ' + (tool.http && tool.title || tool.name), need: DEL.test(tool.name) ? 'del' : tool.need, args: Object.keys(args || {}).length ? args : null, warning: M.actionWarning(tool), to: to, toLabel: tool.http ? '送到' : moderate(tool) ? '對誰做' : '操作對象' }, { source: s.name || 'MCP' }) : '<p class="cn-p">' + esc((s.name || '') + ' · ' + tool.name) + '</p>' + (to.length ? '<p class="cn-p">對象：' + esc(to.join('、')) + '</p>' : '') + '<div class="cn-acts"><button type="button" class="cn-btn ghost" data-a="deny">不要</button><button type="button" class="cn-btn" data-a="allow">確認這一次</button></div>';
      document.getElementById('cntoast')?.classList.remove('on');   // 剛才的提示別蓋住「確認／不要」
      openSheet('<h3 class="cn-sh3">這一步要你確認</h3>' + html, '這一步要你確認', function (a) {
        if (a === 'allow' || a === 'deny') { closeSheet(); res(a === 'allow'); return true; }
      }, function () { res(false); });
    });
  }

  /* ---------- 分頁 ---------- */
  var SEC = {
    '': { n: '總覽', ic: 'core' },
    mobile: { n: '手機工具', ic: 'grid', d: '手機摘要、麥當勞、滴滴、百度地圖、微信朋友圈、小紅書與網頁閱讀' },
    hub: { n: '服務', ic: 'globe', d: '想接的平台，和它們現在真正的狀態' },
    food: { n: '外賣', ic: 'bag', d: '美團外賣（社群 MCP）與各地官方外賣平台' },
    market: { n: '工具市集', ic: 'grid', d: '可以加進來的 MCP Server，一鍵帶入設定' },
    qq: { n: 'QQ Bot', ic: 'plug', d: 'QQ 官方機器人 · 綁定角色、訊息與記憶' },
    mcp: { n: 'MCP Server', ic: 'plug', d: '自己加一台，餘溫會真的連上去問它有哪些工具' },
    perm: { n: '工具權限', ic: 'shield', d: 'TA 可以做到哪裡；交易類每次都要你點頭' },
    roles: { n: '角色權限', ic: 'key', d: '每個角色、每個工具一個等級 L0–L4' },
    explorer:{n:'工具探索',ic:'plug',d:'跨服務搜尋、檢查參數及執行測試'},
    resources:{n:'資源與提示詞',ic:'globe',d:'探索 MCP 資源、動態模板及提示詞'},
    developer:{n:'開發者控制台',ic:'log',d:'服務診斷、格式與受影響工作流'},
    memory:{n:'記憶橋接',ic:'key',d:'依角色、來源、日期檢索記憶與世界書'},
    skills:{n:'技能工作室',ic:'grid',d:'從發布版本封裝技能，匯入或匯出'},
    agent:{n:'WARMTH Agent',ic:'shield',d:'任務中心、核准、用量與執行紀錄'},
    runs:{n:'執行中心',ic:'log',d:'執行紀錄、操作確認與節點追蹤'},
    schedules:{n:'工作流排程',ic:'flow',d:'定時、週期和指定時間任務'},
    sandbox:{n:'隔離試跑',ic:'shield',d:'只執行本地資料轉換，禁止外部操作'},
    linkDevices:{n:'WARMTH Link',ic:'globe',d:'配對裝置、同步訊息與觸發工作流'},
    devices:{n:'裝置中心',ic:'globe',d:'查看這台裝置與可使用的系統能力'},
    studio: { n: 'Flow Studio', ic: 'flow', d: '編排節點、發布版本、設定排程與審批' },
    flows: { n: '自動化', ic: 'flow', d: '觸發條件 → 一串工具步驟，隨時可以取消' },
    task: { n: '任務與紀錄', ic: 'log', d: 'TA 做過什麼，包含被擋下來的' },
    cards: { n: '工具卡片', ic: 'card', d: '聊天裡用了工具之後的樣子（示範資料）' }
  };
  var GROUPS = [
    ['接上什麼', ['mobile', 'hub', 'food', 'qq', 'market', 'mcp','explorer','resources','devices','linkDevices']],
    ['TA 能做到哪裡', ['perm', 'roles','memory']],
    ['自動化與紀錄', ['studio','agent','skills','schedules','runs','sandbox','developer','flows', 'task', 'cards']]
  ];
  // 舊網址（MCP 控制中心的分頁名、萬物互聯以前的頁名）→ 現在的分頁
  var ALIAS = { cloud:'mobile', overview: '', home: '', services: 'hub', service: 'hub', eats: 'food', takeout: 'food', delivery: 'food', marketplace: 'market', dev: 'mcp', servers: 'mcp', server: 'mcp', perms: 'perm', permissions: 'perm', role: 'roles', automation: 'flows', logs: 'task', log: 'task', tasks: 'task', card: 'cards' };
  function destination(p){
    if(p==='devices')return 'Device.html';
    if(p==='linkDevices')return 'Flow.html#devices';
    if(p==='agent')return 'Flow.html#tasks';
    if(p==='studio')return 'Flow.html';
    return ['developer','skills','memory','resources','sandbox','runs','schedules'].includes(p)?'Flow.html#'+p:'';
  }
  function norm(h) {
    var parts = String(h || '').replace(/^#/, '').split('/'), p = '';
    try { p = decodeURIComponent(parts[0] || ''); } catch (e) { p = ''; }
    if (Object.prototype.hasOwnProperty.call(ALIAS, p)) p = ALIAS[p];
    if (!Object.prototype.hasOwnProperty.call(SEC, p)) p = '';
    var item = ''; try { item = decodeURIComponent(parts.slice(1).join('/')); } catch (e) { item = ''; }
    return { p: p, item: item };
  }
  var S = { page: '', cat: 'all', q: '', cid: '*', chars: null, editing: null, tested: null, flowRun: null };

  function stats() {
    var sv = allServers();
    var on = sv.filter(live);
    var tools = on.reduce(function (n, s) { return n + (s.tools || []).length; }, 0);
    var d0 = new Date(); d0.setHours(0, 0, 0, 0);
    var today = calls().filter(function (c) { return c.at >= d0.getTime() && c.tool !== 'initialize' && c.tool !== 'initialize + tools/list' && c.tool !== 'server/discover + tools/list' && c.tool !== 'SSE endpoint'; }).length;
    return { servers: on.length, total: sv.length, tools: tools, today: today };
  }
  function badges() {
    var list = M.servers(), p = M.perms(), on = 0, ts = M.tasks();
    M.PERMS.forEach(function (x) { if (p[x.k]) on++; });
    var lv = list.filter(function (x) { return x.on; }).length;
    var pend = ts.filter(function (t) { return t.state === 'confirm' || t.state === 'wait_auth'; }).length;
    return { mcp: lv ? lv + ' 台啟用中' : (list.length ? list.length + ' 台（都關著）' : ''), perm: on + ' / ' + M.PERMS.length, task: pend ? pend + ' 件待處理' : '', pend: pend };
  }
  function domOf(s) {
    if (s.dom && DOMK[s.dom]) return s.dom;
    var txt = (s.name || '') + ' ' + (s.url || '') + ' ' + ((s.tools || []).map(function (x) { return x.name; }).join(' '));
    for (var i = 0; i < MARKET.length; i++) if (MARKET[i].match && MARKET[i].match.test(txt)) return MARKET[i].dom;
    return 'auto';
  }
  function marketStatus(it) {
    if (it.builtin === M.MEM.id) return M.MEM.on() ? 'on' : 'off';
    if (it.builtin) { var b = bState[it.builtin]; return !b ? null : b.ok ? 'on' : 'nofn'; }
    if (!it.match) return null;
    var hit = M.servers().filter(function (s) {
      if (s.marketId) return s.marketId === it.id;
      var key = (s.name || '') + ' ' + (s.url || '').split('?')[0];
      if ((it.id === 'xhs' && /xpzouying|:18060|:8807/i.test(key)) ||
          (it.id === 'wxi' && /朋友圈|wechat-moments|:8804/i.test(key)) ||
          (it.id === 'qq' && /qq[ _-]?bot|:8805/i.test(key)) ||
          ((it.id === 'qq' || it.id === 'qq-bot') && /telppa|:8808\/mcp|QQBot 好友私訊/i.test(key))) return false;
      return it.match.test(key);
    })[0];
    if (!hit) return null;
    return live(hit) ? 'on' : hit.on ? 'err' : 'off';
  }
  function needName(x) { if (x && x.builtin) return needLabel(x); if (DEL.test(x.name)) return '刪除'; var p = M.PERMS.filter(function (y) { return y.k === x.need; })[0]; return p ? p.n : x.need; }
  function trName(tr) { return tr === 'sse' ? 'SSE（舊版相容）' : tr === 'stdio' ? 'STDIO（本地程序）' : tr === 'rest' ? 'HTTP 工具' : tr === 'builtin' ? '餘溫後端' : tr === 'local' ? '本機 MCP 服務' : 'Streamable HTTP'; }

  /* ---------- 畫面 ---------- */
  var RENDER = {};
  function relayCard(full) {
    var r = relay;
    if (!full && (!r || r.ok)) return '';
    var ok = r && r.ok;
    return '<div class="cn-relay ' + (!r ? 'wait' : ok ? 'ok' : 'no') + '">' + svg(!r ? IC.spin : ok ? IC.ok : IC.x, !r ? 'spin' : '') +
      '<div><b>' + (!r ? '正在檢查 MCP 轉送' : ok ? 'MCP 轉送已就緒' : (full ? 'MCP 轉送還沒接上' : '經轉送函式的 Server 還不能連')) + '</b><small>' +
      esc(!r ? '檢查中…' : ok ? '可以連外部 MCP Server 了。' : r.msg + (full ? '' : '。在同一台電腦上用的本機 Server 可以改「瀏覽器直連」。')) + '</small></div>' +
      (r && !ok ? '<button type="button" class="cn-mini" data-a="recheck">重試</button>' : '') + '</div>' +
      (r && !ok && r.why === 'nofn' && !full ? '<p class="cn-note">轉送函式的原始碼在 <code>supabase/functions/mcp/</code>，部署時記得把 Verify JWT 開著。</p>' : '');
  }
  function statTiles() {
    var st = stats();
    return '<div class="cn-stats" role="group" aria-label="現在的狀態">' +
      '<div><small>已連接服務</small><b class="wk-num">' + st.servers + '</b><em>共 ' + st.total + ' 台 Server</em></div>' +
      '<div><small>可用工具</small><b class="wk-num">' + st.tools + '</b><em>從 tools/list 探索到的</em></div>' +
      '<div><small>今日調用</small><b class="wk-num">' + st.today + '</b><em>真的呼叫過的次數</em></div></div>';
  }
  function menu() {
    var bd = badges();
    return GROUPS.map(function (g) {
      return '<h2 class="cn-gh">' + esc(g[0]) + '</h2><div class="cn-list">' + g[1].map(function (k) {
        var it = SEC[k];
        return '<button type="button" class="cn-item" data-a="go" data-p="' + k + '"><span class="cn-ti">' + svg(IC[it.ic]) + '</span>' +
          '<span class="tx"><b>' + esc(it.n) + '</b><small>' + esc(it.d) + '</small></span>' +
          (bd[k] ? '<i class="cn-badge' + (k === 'task' && bd.pend ? ' hot' : '') + '">' + esc(bd[k]) + '</i>' : '') + svg(IC.chev, 'cv') + '</button>';
      }).join('') + '</div>';
    }).join('');
  }

  // Separate identities keep local installations and private coupon accounts intact.
  var didi = window.WarmthDidi({ M, esc, live, openSheet, sheetOpen, openServer, testServer, exec, paint, toast });
  // HTTP 工具（os/connect-rest.js）：表單、卡片；沒載到時其他功能照常
  var rest = window.WarmthRestTools ? window.WarmthRestTools({ M, S, esc, svg, IC, paint, toast, go, openSheet, closeSheet, openTool, needName, sensitive, storageError, when }) : null;
  var isRest = function (s) { return !!(rest && rest.is(s)); };
  var mobile = window.WarmthMobileTools({ M, esc, live, openSheet, sheetOpen, openServer, testServer, paint, toast });
  var READERS = {
    'mcd-mcp': { slug: 'mcd', name: '麥當勞中國', hint: '公開菜單、營養和活動。個人券另需綁定。', aliases: '麦当劳 菜单', more: '綁定個人優惠券', tools: ['mcd_menu','mcd_product','mcd_news'] },
    bili: { slug: 'bili', name: 'bilibili', hint: '用 BV 號查影片、公開字幕和評論。搜尋依 B 站開放情況提供。', aliases: '哔哩哔哩 嗶哩嗶哩 b站', more: '設定本機版', tools: ['get_video_info','get_video_subtitle','get_comments','search_video'] },
    fetcher: { slug: 'fetcher', name: 'Fetcher 網頁閱讀', hint: '一次讀取最多 3 個公開 HTTPS 網頁的文字。', aliases: '网页阅读', more: '設定本機版', tools: ['fetch_url','fetch_urls'] }
  };
  var readerBusy = new Set();
  function readerServer(c) {
    return M.servers().find(function (s) { return M.readerId(s) === c.slug; });
  }
  function readerPanel(id) {
    var c = READERS[id];
    if (!c) return '';
    var s = readerServer(c), busy = readerBusy.has(id);
    var label = busy ? '連線中…' : live(s) ? '打開雲端工具' : !s ? '啟用雲端版' : s.on ? '重新連線' : '重新啟用';
    return '<div class="cn-reader"><div><b>' + esc(c.name) + '</b><p>' + esc(c.hint) + '</p></div>' +
      '<button type="button" class="cn-mini go" data-a="reader" data-id="' + id + '" aria-label="' + esc(c.name + ' · ' + label) + '"' +
      (busy ? ' disabled aria-busy="true"' : '') + '>' + label + '</button></div>';
  }
  async function activateReader(id, btn) {
    var c = READERS[id], m = MARKET.find(function (item) { return item.id === id; });
    if (!c || !m || readerBusy.has(id)) return;
    var old = readerServer(c), page = S.page, fromSheet = sheetWrap.contains(btn);
    if (live(old)) return openServer(old.id);
    if (!M.readerURL(c.slug)) return toast('網站尚未設定雲端服務');
    if (M.stopped()) return toast('裝置 MCP 已停用或帳號已切換');
    var s = old ? Object.assign({},old,{on:true}) : {
      marketId: 'cloud-' + c.slug, name: c.name + ' · 雲端', desc: c.hint, dom: m.dom,
      transport:'http', via:'direct', url:M.readerURL(c.slug), authType:'warmth', auth:'',
      protocol:'legacy', ms:30, on:true, memSrc:false, memWrite:false
    };
    readerBusy.add(id);
    var label = btn.textContent;
    btn.disabled = true; btn.setAttribute('aria-busy','true'); btn.textContent = '連線中…';
    try {
      var result = await testServer(s);
      if (!result.ok) throw Error(result.err || '暫時連不上雲端工具');
      if (result.info.name !== 'warmth-' + c.slug || !c.tools.every(function (name) {
        return result.tools.some(function (t) { return t.name === name && t.ann.readOnlyHint === true; });
      })) throw Error('服務回傳的工具清單不完整，請稍後重試');
      if (M.stopped() || JSON.stringify(readerServer(c)) !== JSON.stringify(old)) throw Error('帳號或設定已變更，請重新開啟');
      await M.saveSecure(s);
      readerBusy.delete(id);
      if (S.page !== page || (fromSheet ? !btn.isConnected || !sheetOpen() : sheetOpen())) return soft();
      paint(true);
      openServer(s.id);
    } catch (error) {
      toast(error.message || '啟用失敗');
    } finally {
      readerBusy.delete(id);
      btn.disabled = false; btn.removeAttribute('aria-busy'); btn.textContent = label;
      if (!btn.isConnected && !sheetOpen()) soft();
    }
  }

  function mobilePanels() {
    return '<section class="cn-readers" aria-label="手機工具">' +
      (S.page === 'mobile' ? '' : '<div class="cn-h2"><h2>手機工具</h2><button type="button" class="cn-mini" data-a="go" data-p="mobile">查看全部' + svg(IC.chev) + '</button></div>') +
      mobile.panel('phone') + readerPanel('mcd-mcp') + didi.panel() + mobile.panel('baidu') + mobile.panel('wechat-moments') +
      mobile.panel('xiaohongshu') + readerPanel('fetcher') + readerPanel('bili') + '</section>';
  }
  RENDER.mobile = function () {
    return mobilePanels() +
      '<div class="cn-acts"><button type="button" class="cn-btn ghost" data-a="go" data-p="mcp">管理連線</button>' +
      '<button type="button" class="cn-btn ghost" data-a="go" data-p="perm">工具權限</button></div>';
  };
  // 轉送與憑證庫可能在手指按下後才就緒。只更新有變動的工具，
  // 留住其他按鈕的觸控目標、鍵盤焦點和列表位置。
  function refreshMobilePanels() {
    var list = view.querySelector('.cn-p-mobile .cn-readers');
    if (!list) return false;
    var next = document.createElement('template');
    next.innerHTML = mobilePanels();
    var rows = Array.from(next.content.firstElementChild.children);
    if (rows.length !== list.childElementCount) return false;
    rows.forEach(function (row, i) {
      var current = list.children[i];
      if (!current.isEqualNode(row)) current.replaceWith(row);
    });
    return true;
  }

  /* ===== 總覽 ===== */
  RENDER[''] = function () {
    var st = stats();
    return '<header class="cn-hero"><small class="cn-kick">Warmth · MCP</small><h1>讓 TA 真的幫得上忙。</h1><p>餘溫可以透過 MCP、官方 API 和授權帳號去完成現實裡的事。每一項都標著它<b>現在</b>真正的狀態——還沒接上的，就寫沒接上。</p></header>' +
      '<a class="cn-studio" href="Flow.html"><i>' + svg(IC.flow) + '</i><span><small>WARMTH CONNECT</small><b>Flow Studio</b><em>建立工作流 · 管理背景執行</em></span>' + svg(IC.chev) + '</a>' +
      mobilePanels() + relayCard(true) + statTiles() +
      '<nav class="cn-menu" aria-label="萬物互聯的分頁">' + menu() + '</nav>' +
      '<section class="cn-starsec" aria-label="服務星圖"><div class="cn-h2"><h2>服務星圖</h2><small>亮著的是真的接上了；暗著的是還沒連接的領域</small></div>' +
      '<div class="cn-stargrid"><div class="cn-starbox"><svg id="cnstar" class="cn-star" role="img" aria-label="服務星圖：中間是餘溫的 MCP 核心，外圈是各個領域與你接上的 Server"></svg>' +
      '<p class="cn-starhint">拖曳移動 · 雙指或 Ctrl＋滾輪縮放 · 點星星看詳情</p>' +
      '<div class="cn-zoom"><button type="button" data-a="zin" aria-label="放大">' + svg(IC.plus) + '</button><button type="button" data-a="zout" aria-label="縮小">' + svg(IC.minus) + '</button><button type="button" data-a="zfit" aria-label="置中">' + svg(IC.target) + '</button></div></div>' +
      '<div class="cn-doms">' + DOMS.map(function (d) {
        var ss = allServers().filter(function (s) { return domOf(s) === d.k; });
        var on = ss.filter(live).length;
        return '<button type="button" class="cn-dom' + (on ? ' lit' : '') + '" data-a="dom" data-dom="' + d.k + '"><i aria-hidden="true"></i><span><b>' + esc(d.z) + '</b><small>' + esc(d.d) + '</small></span><em>' + (on ? on + ' 台已連接' : ss.length ? ss.length + ' 台未連線' : '未連接') + '</em></button>';
      }).join('') + '</div></div>' +
      (st.total ? '' : '<div class="cn-callout"><div><b>還沒有任何 MCP Server。</b><small>到「MCP Server」加一台，或到「工具市集」看看可以接什麼。</small></div><button type="button" class="cn-mini go" data-a="go" data-p="mcp" data-add="1">去加一台</button></div>') +
      '</section>' +
      '<p class="cn-foot">餘溫不會去繞過平台的登入驗證、年齡限制或存取限制。沒有開放介面的服務，用官方連結把你帶過去，在原本的 App 裡完成，不會做一個只能看的假功能。</p>';
  };

  /* ===== 服務 ===== */
  RENDER.hub = function () {
    var h = '<p class="cn-lead">想接的平台，每一項都標著它現在真正的狀態。可以自己接的，點進去有接法；工具市集裡有現成設定的，一鍵就能帶進「MCP Server」。</p>';
    SVC.forEach(function (c) {
      h += '<section class="cn-cat"><h3>' + esc(c.n) + '</h3><p class="cn-cd">' + esc(c.d) + '</p><div class="cn-list">';
      // 外賣只在「外賣」那一頁（美團外賣 MCP、餓了麼、各地官方平台），這裡只放一個入口，不重複列
      if (c.k === 'food') {
        h += '<button type="button" class="cn-srv" data-a="go" data-p="market" data-item="mcd-mcp"><span class="nm"><b>麥當勞中國</b><small>菜單與公告可直接啟用。查券與領券需個人授權。</small></span><i class="cn-tag mcp">雲端工具</i>' + svg(IC.chev, 'cv') + '</button>';
        var mb = mtBadge();
        h += '<button type="button" class="cn-srv" data-a="go" data-p="food"><span class="nm"><b>外賣</b><small>美團外賣（社群 MCP）、餓了麼，還有各地官方外賣平台的官網，都在「外賣」這一頁</small></span><i class="cn-tag ' + mb[1] + '">' + esc(mb[0]) + '</i>' + svg(IC.chev, 'cv') + '</button></div></section>';
        return;
      }
      c.items.forEach(function (it) {
        var st = ST[it.s] || ST.none;
        h += '<button type="button" class="cn-srv" data-a="svc" data-k="' + esc(c.k) + '" data-n="' + esc(it.n) + '">' +
          '<span class="nm"><b>' + esc(it.n) + '</b><small>' + esc(it.w) + '</small></span>' +
          '<i class="cn-tag ' + st.c + '">' + st.n + '</i>' + svg(IC.chev, 'cv') + '</button>';
      });
      h += '</div></section>';
    });
    return h + '<p class="cn-foot">這份清單是「想接」的服務，不代表這些平台現在都提供公開介面。</p>';
  };
  function selfSteps(k) {
    var l = SELF[k];
    if (!l) return '';
    var h = '<p class="cn-sline">這台要跑在你自己的電腦上。五步：</p><ol class="cn-steps">';
    l.forEach(function (x) { h += '<li><b>' + esc(x[0]) + '</b><small>' + esc(x[1]) + '</small></li>'; });
    return h + '</ol>';
  }
  function svcFind(ck, nm) {
    var out = null;
    SVC.forEach(function (c) { if (ck && c.k !== ck) return; c.items.forEach(function (it) { if (!out && (it.n === nm || it.k === nm)) out = it; }); });
    return out;
  }
  function personalLinks(m, steps) {
    if (!m || !m.kit) return '';
    return (steps ? '<p class="cn-sline">在自己的電腦解壓並執行 Start，輸入 ' + m.kit +
      ' 啟動「' + esc(m.n) + '」。看到「已就緒」後輸入 key 並按 Enter，將顯示的金鑰貼入「認證金鑰」。' +
      (m.id === 'baidu' ? '請勿將百度 AK 貼到餘溫。' : m.id === 'mt' ? '需先安裝 uv。在美團視窗自行登入和選擇地點，請勿貼入帳號資料。' : '') + '</p>' : '') +
      '<div class="cn-kit"><a class="cn-mini" href="../connect-local/warmth-connect.zip" download>下載個人部署包</a>' +
      '<a class="cn-mini" href="../connect-local/#' + m.id + '" target="_blank" rel="noopener noreferrer">安裝說明' + svg(IC.ext) + '</a></div>';
  }
  function svcSheet(ck, nm) {
    var it = svcFind(ck, nm);
    if (!it) return;
    var st = ST[it.s] || ST.none, mk = it.mk ? MARKET.filter(function (m) { return m.id === it.mk; })[0] : null;
    var h = '<div class="cn-shead"><h3>' + esc(it.n) + '</h3><i class="cn-tag ' + st.c + '">' + st.n + '</i></div>' +
      '<p class="cn-sdesc">' + esc(it.w) + '</p>';
    if (mk && READERS[mk.id]) h += readerPanel(mk.id);
    if (mk) h += mobile.panel(mk.id);
    if (mk?.id === 'didi') h += didi.panel();
    else if (mk && mk.bridge) {
      if (READERS[mk.id]) h += '<h4>需要執行動態網頁時，可選用本機版</h4>';
      h += '<p class="cn-sline">' + esc(mk.cred) + '</p>' +
        (mk.kit ? personalLinks(mk, true) : '<p class="cn-sline">在電腦執行 <code>node tools/mcp-bridge/services.mjs ' + esc(mk.bridge) + '</code>，用橋接器的 Token 測連線。</p>') +
        '<button type="button" class="cn-btn wide" data-a="svc-add" data-mk="' + esc(it.mk) + '" data-first>一鍵帶入設定</button>';
    } else if (it.s === 'ready' && it.go) h += '<button type="button" class="cn-btn wide" data-a="app" data-p="' + esc(it.go) + '" data-first>在餘溫裡打開</button>';
    else if (it.s === 'mcp') h += '<p class="cn-sline">' + (mk ? '工具市集裡有這一台的設定，' + (mk.preset ? '一鍵帶入之後' : '照說明架好之後') + '填上你自己的金鑰就能測連線。' : '自己去申請好之後，到「MCP Server」把它加進來，TA 就用得到了。') + '</p><button type="button" class="cn-btn wide" data-a="svc-add" data-mk="' + esc(it.mk || '') + '" data-n="' + esc(it.n) + '" data-first>' + (mk && mk.preset ? '一鍵帶入設定' : '去加一台 MCP Server') + '</button>';
    else if (it.s === 'none') h += '<p class="cn-sline">目前沒有可行的接法。有了會補上。</p>';
    else if (it.s === 'self') h += selfSteps(it.k) + '<button type="button" class="cn-btn wide" data-a="svc-add" data-mk="' + esc(it.mk || '') + '" data-n="' + esc(it.n) + '" data-first>接好了，去加進來</button>';
    if (mk) h += '<button type="button" class="cn-link" data-a="go" data-p="market" data-item="' + esc(mk.id) + '">' + svg(IC.grid) + '在工具市集看「' + esc(mk.n) + '」</button>';
    if (it.u) h += '<a class="cn-link" href="' + esc(it.u) + '" target="_blank" rel="noopener noreferrer">' + svg(IC.ext) + '到 ' + esc(it.n) + ' 官網' + (it.s === 'jump' || it.s === 'oauth' ? '（在那邊完成，回來再跟 TA 說）' : '') + '</a>';
    h += '<p class="cn-note">' + (it.s === 'self'
      ? '這是社群寫的，不是官方介面：它用的是你自己的登入狀態。登入要你自己做一次，餘溫不會去繞過登入驗證、年齡限制或存取限制。用不用、出了什麼事，是你自己的帳號在承擔。'
      : '餘溫不會去繞過平台的登入驗證、年齡限制或存取限制。') + '</p>';
    openSheet(h, it.n);
  }

  /* ===== 外賣 =====
     外賣只在這裡：美團外賣（社群的 MCP，用你自己的登入狀態操作美團 H5）讓 TA 找店、看菜單、加購物車；
     結帳和付款永遠是你自己在美團 App 裡做。其他平台沒有給個人的點餐介面，只放官網（點了先問你，再開新分頁）。 */
  function mtServer() { var m = MARKET.filter(function (x) { return x.id === 'mt'; })[0]; return m ? M.servers().filter(function (s) { return m.match.test((s.name || '') + ' ' + (s.url || '')); })[0] || null : null; }
  function mtBadge() {
    var m = MARKET.filter(function (x) { return x.id === 'mt'; })[0], st = m ? marketStatus(m) : null;
    return st === 'on' ? ['已連接', 'ok'] : st === 'err' ? ['連線錯誤', 'no'] : st === 'off' ? ['已停用', 'off'] : [ST.self.n, ST.self.c];
  }
  RENDER.food = function () {
    var srv = mtServer(), mb = mtBadge(), p = M.perms(), rg = regionOf(region()) || REGIONS[0];
    var mt = MARKET.find(function (m) { return m.id === 'mt'; });
    var tools = srv && live(srv) ? srv.tools : [];
    var others = (SVC.filter(function (c) { return c.k === 'food'; })[0] || { items: [] }).items.filter(function (it) { return it.k !== 'meituan'; });
    var h = readerPanel('mcd-mcp') + '<p class="cn-lead">在電腦上開啟個人部署包，輸入 <b>5</b> 啟動美團。自行登入、選擇配送地點後，在同一台電腦連接餘溫。</p>';
    h += '<article class="cn-mk cn-food"><header><span class="cn-bm" style="--bc:#FFC300;--bf:#222" aria-hidden="true">美</span><div><b>美團外賣</b><small>社群 MCP · 操作美團 H5（非官方）</small></div><i class="cn-tag ' + mb[1] + '">' + esc(mb[0]) + '</i></header>' +
      '<ul class="cn-can">' +
        '<li class="y">' + svg(IC.ok) + '<span><b>讀取列表、捲動、進店看菜單</b><small>先讀取畫面上的名稱。捲動和進店需開啟「建立購物車」，進店前會請你確認。</small></span></li>' +
        '<li class="y">' + svg(IC.ok) + '<span><b>加購單一餐點</b><small>每次都需確認。建立購物車權限' + (p.cart ? '你已經打開了' : '現在關著，要你自己到「<button type="button" class="cn-inl" data-a="go" data-p="perm">工具權限</button>」打開，TA 才能幫你放進去') + '</small></span></li>' +
        '<li class="n">' + svg(IC.x) + '<span><b>結帳、下單、付款</b><small>請在電腦的美團視窗核對購物車，自行確認地址和付款。</small></span></li>' +
      '</ul>' +
      personalLinks(mt, false) +
      (tools.length ? '<p class="cn-note">' + svg(IC.ok) + '已連上「' + esc(srv.name) + '」，有 ' + tools.length + ' 個工具：' + esc(tools.map(function (x) { return x.name; }).join('、')) + '</p>' :
        srv ? '<p class="cn-note">' + svg(IC.x) + '「' + esc(srv.name) + '」' + esc(!srv.on ? '停用中' : srv.err ? '連不上：' + srv.err : '還沒測連線') + '</p>' : '') +
      '<div class="cn-acts">' + (srv ? '<button type="button" class="cn-btn" data-a="go" data-p="mcp" data-item="' + esc(srv.id) + '">看這台 Server</button>' : '<button type="button" class="cn-btn" data-a="mk-add" data-id="mt">' + svg(IC.plus) + '一鍵帶入設定</button>') +
        '<button type="button" class="cn-btn ghost" data-a="svc" data-k="food" data-n="美團">連接步驟</button></div>' +
      '</article>';
    if (others.length) {
      h += '<div class="cn-h2"><h2>其他外賣平台</h2></div><div class="cn-list">' + others.map(function (it) {
        var st = ST[it.s] || ST.none;
        return '<button type="button" class="cn-srv" data-a="svc" data-k="food" data-n="' + esc(it.n) + '"><span class="nm"><b>' + esc(it.n) + '</b><small>' + esc(it.w) + '</small></span><i class="cn-tag ' + st.c + '">' + st.n + '</i>' + svg(IC.chev, 'cv') + '</button>';
      }).join('') + '</div>';
    }
    h += '<div class="cn-h2"><h2>各地的官方外賣平台</h2><small>未合作 · 只開官網</small></div>' +
      '<div class="cn-chips" role="radiogroup" aria-label="地區">' + REGIONS.map(function (r) { return '<button type="button" role="radio" class="cn-chip' + (r.id === rg.id ? ' on' : '') + '" aria-checked="' + (r.id === rg.id) + '" data-a="rg" data-rg="' + r.id + '">' + esc(r.n) + '</button>'; }).join('') + '</div>' +
      '<div class="cn-list">' + rg.p.map(function (x) {
        var host = x[1].replace(/^https:\/\//, '').replace(/\/$/, '');
        return '<button type="button" class="cn-srv" data-a="ext" data-u="' + esc(x[1]) + '" data-n="' + esc(x[0]) + '"><span class="cn-bm" style="--bc:' + x[2] + ';--bf:' + x[3] + '" aria-hidden="true">' + esc(Array.from(x[0])[0]) + '</span>' +
          '<span class="nm"><b>' + esc(x[0]) + '</b><small>' + esc(host) + '</small></span><i class="cn-tag">未合作 · 只開官網</i>' + svg(IC.ext, 'cv') + '</button>';
      }).join('') + '</div>' +
      '<p class="cn-foot">這些平台和餘溫沒有合作，也沒有開放給個人的點餐介面。點了會先問你，再用新分頁打開它們的官方網站；網址不帶任何參數，也不會帶上你的資料。在那邊點的餐、付的錢，都在對方自己的網站上。</p>';
    return h;
  };
  function extSheet(u, n) {
    var host = String(u).replace(/^https:\/\//, '').replace(/\/$/, '');
    openSheet('<h3 class="cn-sh3">要離開餘溫，打開「' + esc(n) + '」的官方網站嗎？</h3><p class="cn-p">會用新分頁打開 <b>' + esc(host) + '</b>。餘溫和「' + esc(n) + '」沒有合作，不會帶任何資料過去；在那邊點的餐、付的錢，都在對方自己的網站上。</p>' +
      '<div class="cn-acts"><button type="button" class="cn-btn ghost" data-a="sheet-x">取消</button><button type="button" class="cn-btn" data-a="ext-go" data-first>打開官網</button></div>', '離開餘溫', function (a) {
      if (a !== 'ext-go') return false;
      closeSheet();
      try { window.open(u, '_blank', 'noopener,noreferrer'); } catch (e) { location.href = u; }   // noopener 時 window.open 一定回 null，不能拿來判斷有沒有開成
      return true;
    });
  }

  /* ===== 工具市集 ===== */
  RENDER.market = function () {
    var fv = favs();
    var cat = MKCATS.filter(function (c) { return c.k === S.cat; })[0] || MKCATS[0];
    var q = S.q.trim().toLowerCase();
    var list = MARKET.filter(function (m) {
      if (cat.k === 'fav' && fv.indexOf(m.id) < 0) return false;
      if (cat.doms && cat.doms.indexOf(m.dom) < 0) return false;
      var c = READERS[m.id];
      if (q && (m.n + ' ' + m.id + ' ' + m.how + ' ' + (m.src || '') + ' ' + DOMK[m.dom].z + (c ? ' 雲端 云端 ' + c.aliases + ' ' + c.hint : '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    return '<p class="cn-lead">登入餘溫後，按「啟用雲端版」即可使用公開查詢。其他服務可按「一鍵新增」帶入設定。' + (rest ? '對方只有網址文件、沒有 MCP 的，<button type="button" class="cn-inl" data-a="rest-new">自己做一個 HTTP 工具</button>。' : '') + '</p>' +
      '<label class="cn-search">' + svg(IC.search) + '<input type="search" id="cnq" placeholder="搜尋服務、領域…" value="' + esc(S.q) + '" autocomplete="off" aria-label="搜尋工具市集"></label>' +
      '<div class="cn-chips" role="group" aria-label="分類">' + MKCATS.map(function (c) { return '<button type="button" class="cn-chip' + (S.cat === c.k ? ' on' : '') + '" aria-pressed="' + (S.cat === c.k) + '" data-a="cat" data-cat="' + c.k + '">' + esc(c.n) + (c.k === 'fav' && fv.length ? ' ' + fv.length : '') + '</button>'; }).join('') + '</div>' +
      '<div class="cn-mkgrid">' + (list.length ? list.map(function (m) {
        var d = DOMK[m.dom], st = marketStatus(m), on = fv.indexOf(m.id) >= 0;
        var badge = st === 'on' ? ['已連接', 'ok'] : st === 'err' ? ['連線錯誤', 'no'] : st === 'off' ? ['已停用', 'off'] : st === 'nofn' ? ['未連接', 'off'] : [KIND[m.kind][0], 'k-' + m.kind];
        var origin = m.kind === 'official' ? '官方' : m.kind === 'self' || m.kind === 'link' ? '社群／非官方' : m.kind === 'builtin' ? '餘溫自己的後端' : '';
        return '<article class="cn-mk" id="mk-' + m.id + '"><header><span class="cn-ti">' + svg(IC.star) + '</span><div><b>' + esc(m.n) + '</b><small>' + esc(d.z) + '</small></div>' +
          '<button type="button" class="cn-fav' + (on ? ' on' : '') + '" data-a="fav" data-fav="' + m.id + '" aria-pressed="' + on + '" aria-label="收藏「' + esc(m.n) + '」">' + svg(IC.heart) + '</button></header>' +
          (m.id === 'didi' ? didi.panel() + '<h4 class="cn-alternate">進階 · 手動設定官方 MCP</h4>' : readerPanel(m.id) + mobile.panel(m.id)) +
          (READERS[m.id] ? '<h4 class="cn-alternate">' + (m.id === 'mcd-mcp' ? '官方個人優惠券' : '本機進階功能') + '</h4>' : '') +
          '<p>' + esc(m.how) + '</p>' +
          (m.tr || m.cred || m.src ? '<dl class="cn-dl">' + (origin ? '<dt>來源</dt><dd>' + esc(origin) + '</dd>' : '') + (m.tr ? '<dt>傳輸</dt><dd>' + esc(m.tr) + '</dd>' : '') + (m.cred ? '<dt>憑證</dt><dd>' + esc(m.cred) + '</dd>' : '') + (m.os ? '<dt>平台</dt><dd>' + esc(m.os) + '</dd>' : '') +
            (m.src ? '<dt>' + (m.src.indexOf('https://github.com/') === 0 ? '倉庫' : '平台') + '</dt><dd><a href="' + esc(m.src) + '" target="_blank" rel="noopener noreferrer">' + esc(m.src.replace(/^https:\/\/github\.com\//, '')) + '</a></dd>' : '') + '</dl>' : '') +
          personalLinks(m, false) +
          (m.warn ? '<p class="cn-mkwarn">' + svg(IC.shield) + esc(m.warn) + '</p>' : '') +
          '<footer><span class="cn-tag ' + badge[1] + '">' + esc(badge[0]) + '</span>' +
          (m.kind === 'client' ? '<a class="cn-mini go" href="cline.example.json" download="cline.example.json">下載設定範本</a>' :
           m.builtin ? '<button type="button" class="cn-mini" data-a="srv" data-sid="' + m.builtin + '">' + svg(IC.eye) + '看工具</button>' :
           m.kind === 'server' || m.kind === 'self' || m.kind === 'official' ? '<button type="button" class="cn-mini' + (READERS[m.id] || m.id === 'didi' ? '' : ' go') + '" data-a="mk-add" data-id="' + m.id + '">' + svg(IC.plus) + (m.id === 'didi' ? '手動設定' : READERS[m.id]?.more || (m.add || (m.preset ? '一鍵新增' : '加進來'))) + '</button>' : m.page ? '<button type="button" class="cn-mini go" data-a="go-page" data-id="' + m.id + '">' + svg(IC.ext) + '打開</button>' : m.kind === 'device' ? '<button type="button" class="cn-mini" data-a="go-phone">' + svg(IC.ext) + '打開</button>' : '') +
          '</footer></article>';
      }).join('') : '<p class="cn-empty">' + (cat.k === 'fav' ? '還沒有收藏' : '找不到符合的服務') + '</p>') + '</div>';
  };
  function mkAdd(id) {
    var m = MARKET.filter(function (x) { return x.id === id; })[0];
    openForm(m && m.preset ? Object.assign({ marketId: m.id, desc: (m.kind === 'official' ? '官方' : '社群／非官方') + ' · ' + (m.src || '') }, m.preset) : { name: m ? m.n : '', dom: m ? m.dom : '', desc: m ? m.how.slice(0, 120) : '', transport: m && m.kind === 'self' ? 'stdio' : 'http' });
  }

  var toolQuery='',toolPage=0;
  function explorerResults(){
    var index=new Map(M.servers().map(function(s){return [s.id,s];}));
    var list=M.tools({all:true}).filter(function(t){
      var s=index.get(t.sid);
      return live(s)&&[t.name,t.title,t.desc,t.sname].join(' ').toLowerCase().includes(toolQuery.toLowerCase());
    });
    var start=toolPage*25;
    return '<div class="cn-h2"><h2>'+list.length+' 個相符工具</h2><small>第 '+(toolPage+1)+' 頁</small></div>'+
      list.slice(start,start+25).map(function(t){
        var gate=M.gate(t.need);
        return '<article class="cn-mcp"><b>'+esc(t.title||t.name)+'</b><small class="meta">'+esc(t.sname+' · '+t.name+' · '+(gate.ok?needName(t):'未授權'))+'</small><p class="cn-p">'+esc(t.desc)+'</p><details><summary>參數 Schema</summary><pre class="cn-schema">'+esc(JSON.stringify(t.schema,null,2))+'</pre></details><button class="cn-mini" data-a="tool" data-sid="'+esc(t.sid)+'" data-tool="'+esc(t.name)+'">測試工具</button></article>'
      }).join('')+(start?'<button class="cn-mini" data-a="prev-tool">上一頁</button>':'')+(start+25<list.length?'<button class="cn-mini" data-a="next-tool">下一頁</button>':'')+
      (!list.length?'<p class="cn-empty">沒有符合條件的外部工具。請先新增服務並測試連線。</p>':'');
  }
  RENDER.explorer=function(){
    return '<div class="cn-form"><label>搜尋已連線的外部工具<input type="search" id="toolquery" value="'+esc(toolQuery)+'" placeholder="名稱、服務或關鍵字"></label></div><div id="toolresults">'+explorerResults()+'</div>';
  };
  function exportServers(){
    var configs;
    try { configs=M.exportPublicServers(); } catch (_) { return storageError(); }
    var a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify({servers:configs},null,2)],{type:'application/json'}));
    a.download='warmth-connect.json';a.click();setTimeout(function(){URL.revokeObjectURL(a.href);},1000);
  }
  function importServers(){
    openSheet('<h3 class="cn-sh3">匯入服務</h3><p class="cn-p">貼入匯出的 JSON。新服務一律停用，未包含憑證、網址查詢參數或工具授權。</p><div class="cn-form"><textarea rows="10" id="import-json"></textarea><button class="cn-btn" data-a="import-save">新增服務</button></div>', '匯入服務',function(a){
      if(a!=='import-save')return;
      try{
        var entries=JSON.parse(document.getElementById('import-json').value).servers;
        if(!Array.isArray(entries)||!entries.length||entries.length+M.servers().length>40)throw Error();
        var rows=entries.map(function(e){
          var url=new URL(e.url);
          if(!e.name||typeof e.name!=='string'||e.name.length>90||url.username||url.password||url.hash||url.search||
            !(url.protocol==='https:'||e.via==='direct'&&url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)))throw Error();
          const profile = M.queryProfile({authType:e.authType});
          if (profile) {
            if (url.href !== profile.endpoint || e.via !== 'relay' || e.transport !== 'http' || e.protocol !== 'legacy') throw Error();
            return {id:uid(), name:profile.name + ' · 查詢', marketId:profile.authType, dom:'travel', url:profile.endpoint,
              via:'relay', transport:'http', protocol:'legacy', ms:25, authType:profile.authType, on:false, tools:[]};
          }
          if (e.transport === 'rest') {
            if (url.protocol !== 'https:' || url.pathname !== '/' || !Array.isArray(e.rest) || !e.rest.length || e.rest.length > 20 || JSON.stringify(e.rest).length > 200000) throw Error();
            return {id:uid(),name:e.name,url:url.origin+'/',via:'direct',transport:'rest',protocol:'legacy',dom:'auto',ms:Math.max(5,Math.min(120,Number(e.ms)||30)),
              authType:M.rest.AUTH.includes(e.authType)?e.authType:'bearer',authName:String(e.authName||'').slice(0,64),rest:e.rest,on:false,tools:[]};
          }
          return {id:uid(),name:e.name,url:url.href,via:e.via==='direct'?'direct':'relay',transport:e.transport==='sse'?'sse':'http',protocol:['legacy','auto','2026-07-28'].includes(e.protocol)?e.protocol:'auto',ms:Math.max(5,Math.min(300,Number(e.ms)||30)),authType:['none','apikey','oauth'].includes(e.authType)?e.authType:'bearer',on:false,tools:[]};
        });
        if(!M.importPublicServers(rows))throw Error();
        closeSheet();paint(true);toast('已新增 '+rows.length+' 台停用的服務');
      }catch(e){toast('請檢查 JSON 格式、服務數量與網址（不接受網址內含憑證）');}
      return true;
    });
  }
  /* ===== MCP Server ===== */
  var qqHost = 'https://warmth-qq-gateway.yami0307.chatgpt.site';
  var qqEndpoint = qqHost + '/api/qq/mcp';
  function qqLink() {
    return '<button type="button" class="cn-item" data-a="go" data-p="qq"><span class="cn-ti">' + svg(IC.plug) +
      '</span><span class="tx"><b>QQ Bot · 原生接入</b><small>用 AppID 和 AppSecret 綁定角色</small></span>' + svg(IC.chev, 'cv') + '</button>';
  }
  RENDER.qq = function () {
    return '<div class="cn-mcp"><div class="hd"><b>QQ 官方 Bot API</b><span class="cn-tag">原生通訊</span></div>' +
      '<p class="cn-lead">用站點擁有者的 ChatGPT 帳號登入，填入機器人 AppID、AppSecret 並選擇角色。驗證後，將回呼網址貼到 QQ 開放平台。</p>' +
      '<a class="cn-btn wide" href="' + qqHost + '/" target="_blank" rel="noopener noreferrer">輸入 ID 和金鑰</a>' +
      '<small class="meta">金鑰僅在管理頁輸入，伺服器會加密儲存。機器人連線狀態以管理頁收到的 QQ 事件為準。</small></div>' +
      '<div class="cn-mcp"><div class="hd"><b>指令與個人存檔</b></div><p class="cn-lead">在 QQ 私聊輸入 /綁定餘溫，再到指令面板輸入一次性綁定碼。群聊與私聊分開保存。</p>' +
      '<a class="cn-btn ghost" href="../qqbot/" target="_blank" rel="noopener noreferrer">開啟 24 個快捷指令</a></div>' +
      '<div class="cn-mcp"><div class="hd"><b>MCP 擴充</b><span class="cn-tag">選用</span></div><small class="url">' + qqEndpoint + '</small>' +
      '<p class="cn-lead">如果需要在萬物互聯查看或回覆獲授權的私訊，請在管理頁建立獨立的 MCP Token。</p>' +
      '<div class="row"><button class="cn-mini go" data-a="qq-mcp">帶入 MCP 設定</button><button class="cn-mini" data-a="qq-local">電腦版自架橋接器</button></div></div>';
  };
  RENDER.mcp = function () {
    var sv = M.servers(), e = S.editing;
    var h = '<p class="cn-lead">填網址和金鑰，餘溫會真的連上去問它有哪些工具：依協議使用 server/discover 或 initialize，再探索工具，畫面上是對方實際的回應或實際的錯誤。金鑰保存在這台裝置。選擇轉送時會經過轉送函式。</p>' + relayCard(false);
    if (!e) h = '<div class="cn-list"><button type="button" class="cn-item" data-a="go" data-p="mobile">' +
      '<span class="cn-ti">' + svg(IC.grid) + '</span><span class="tx"><b>手機工具</b><small>' +
      SEC.mobile.d + '</small></span>' + svg(IC.chev,'cv') + '</button>' + qqLink() + '</div>' + h;
    if (e && rest && rest.editing()) return rest.form();
    h += e ? serverForm(e) : '<button type="button" class="cn-btn cn-add" data-a="srv-new">' + svg(IC.plus) + '新增 MCP Server</button>' +
      (rest ? '<button type="button" class="cn-btn ghost cn-add" data-a="rest-new">' + svg(IC.globe) + '新增 HTTP 工具</button><p class="cn-note">對方沒有 MCP、只有網址文件的，用 HTTP 工具。</p>' : '');
    if(!e) h+='<div class="cn-acts"><button class="cn-mini" data-a="config-import">匯入 JSON</button><button class="cn-mini" data-a="config-export">匯出無憑證設定</button><button class="cn-mini" data-a="vault-upgrade">加密舊憑證</button></div>';
    h += memCard();
    h += oldCard();
    h += '<div class="cn-h2"><h2>你的 Server</h2><small>' + sv.length + ' 台</small></div>';
    if (!sv.length) h += '<p class="cn-empty">還沒有加過。Notion、Google Calendar、高德這類服務都有現成的 MCP Server，申請好之後貼進來就能用；工具市集裡也有一鍵帶入的設定。</p>';
    h += sv.map(function (s) {
      if (isRest(s)) return rest.card(s);
      var ok = live(s), n = (s.tools || []).length;
      return '<article class="cn-mcp' + (s.on ? ' on' : '') + '"><div class="hd"><i class="cn-dot ' + (ok ? 'ok' : s.on ? (s.err ? 'no' : 'idle') : 'off') + '" aria-hidden="true"></i><b>' + esc(s.name || (s.info && s.info.name) || 'MCP Server') + '</b>' +
        '<button type="button" class="cn-sw" role="switch" data-a="srv-tog" data-sid="' + esc(s.id) + '" aria-checked="' + !!s.on + '" aria-label="啟用「' + esc(s.name || 'Server') + '」"></button></div>' +
        '<small class="url">' + esc(maskUrl(s.url || '')) + '</small>' +
        '<small class="meta">' + esc(trName(s.transport)) + ' · ' + esc(s.via === 'direct' ? '瀏覽器直連' : '經轉送函式') + ' · ' + esc(ok ? n + ' 個工具' : !s.on ? '已停用' : s.err ? '錯誤' : '還沒測連線') + (s.okAt ? ' · ' + when(s.okAt) + '測過' : '') + '</small>' +
        (s.okAt?'<small class="meta">'+esc((s.info&&s.info.proto||'')+' · '+(s.latency==null?'—':s.latency)+' ms · 同步於 '+new Date(s.okAt).toLocaleString()+' · 連續錯誤 '+(s.failures||0))+'</small>':'')+
        (s.memSrc ? '<p class="cn-memsrc"><i class="cn-tag ok">記憶來源</i>' + esc(M.MEM.toolOf(s, 'search') ? '聊天時會用「' + M.MEM.toolOf(s, 'search').name + '」查它' + (s.memWrite && M.MEM.toolOf(s, 'add') ? '，TA 記新記憶時也用「' + M.MEM.toolOf(s, 'add').name + '」寫一份' : '') : '還沒找到搜尋類的工具，先測連線') + '</p>' : '') +
        (s.err && s.on ? '<p class="bad">' + svg(IC.x) + esc(s.err) + '</p>' : s.info && s.info.name && ok ? '<p class="good">' + svg(IC.ok) + esc(s.info.name + (s.info.version ? ' ' + s.info.version : '')) + '　協定 ' + esc(s.info.proto || '?') + '</p>' : '') +
        '<div class="row"><button type="button" class="cn-mini" data-a="srv-qtest" data-sid="' + esc(s.id) + '">' + svg(IC.plug) + '測連線</button>' +
        (n ? '<button type="button" class="cn-mini" data-a="srv" data-sid="' + esc(s.id) + '">' + n + ' 個工具</button>' : '') +
        (M.baidu.is(s) ? '<button type="button" class="cn-mini" data-a="mobile-tool" data-id="baidu" data-sid="' + esc(s.id) + '">更換 AK</button>' :
        M.didi.is(s) ? '<button type="button" class="cn-mini" data-a="didi-key" data-sid="' + esc(s.id) + '">更換 Key</button>' : M.readerId(s) ? '' : '<button type="button" class="cn-mini" data-a="srv-edit" data-sid="' + esc(s.id) + '">' + svg(IC.edit) + '編輯</button>') +
        '<button type="button" class="cn-mini dim" data-a="srv-del" data-sid="' + esc(s.id) + '" aria-label="刪除「' + esc(s.name || 'Server') + '」">' + svg(IC.trash) + '</button></div>' +
        (s.at ? '<small class="ago">加入於 ' + when(s.at) + '</small>' : '') + '</article>';
    }).join('');
    h += '<div class="cn-callout dim"><div><b>關於傳輸方式</b><small>Streamable HTTP 是現在建議的方式，經 Supabase「mcp」轉送函式連線（對方不用開 CORS，轉送時會帶上金鑰）。舊版 SSE 僅支援瀏覽器直連且同來源的 POST 端點，或透過 Flow Studio 的背景主機連線。本機 STDIO 程序可由背景主機啟動，或用 <code>node tools/mcp-bridge/bridge.mjs --port 8790 --token 自己取一組字 -- &lt;啟動指令&gt;</code> 包成 HTTP，再開一條 HTTPS 通道。</small></div></div>';
    h += '<p class="cn-foot">金鑰存在這台裝置的瀏覽器裡（換裝置要重填），呼叫時才交給轉送函式帶給那台 Server；轉送函式不會記錄它。伺服器端的加密保管還沒做。</p>';
    return h;
  };
  // 內建的「餘溫記憶」：本機 MCP 服務，可以整個關掉
  function memCard() {
    var on = M.MEM.on(), src = M.servers().filter(function (x) { return x.memSrc; });
    return '<div class="cn-h2"><h2>內建</h2><small>本機，不連網</small></div>' +
      '<article class="cn-mcp' + (on ? ' on' : '') + '"><div class="hd"><i class="cn-dot ' + (on ? 'ok' : 'off') + '" aria-hidden="true"></i><b>' + esc(M.MEM.name) + '</b>' +
      '<button type="button" class="cn-sw" role="switch" data-a="mem-tog" aria-checked="' + on + '" aria-label="啟用「餘溫記憶」"></button></div>' +
      '<small class="meta">本機 MCP 服務 · ' + M.MEM.tools.length + ' 個工具（memory.search、memory.list、memory.add）· ' + (on ? '開著' : '已停用') + '</small>' +
      '<p class="cn-p">把餘溫自己的長期記憶（事件簿、記憶館）包成 MCP 工具：TA 在聊天裡可以翻記憶、記下新的事，寫進去的和記憶館是同一份。預設翻記憶 L1、記下來 L2；每位角色可以在「角色權限」另外設，或在聊天室的資料卡整個關掉。</p>' +
      '<p class="cn-note">記憶來源：' + (src.length ? esc(src.map(function (x) { return x.name || maskUrl(x.url); }).join('、')) + '（聊天時也會去查）' : '還沒有。外部的記憶 MCP Server 加進來之後，在編輯裡勾「記憶來源」') + '</p>' +
      '<div class="row"><button type="button" class="cn-mini" data-a="srv" data-sid="' + M.MEM.id + '">' + M.MEM.tools.length + ' 個工具</button><button type="button" class="cn-mini" data-a="go" data-p="roles">' + svg(IC.key) + '角色權限</button></div></article>';
  }
  // 舊版（index.app.js 的 /api/mcp，存在頁內後端的 mcp_servers）加過的 Server：這裡列出來，一鍵帶進萬物互聯（Token 舊版不給看，要重填）
  var olds = null;
  function loadOld() {
    if (olds) return;
    olds = [];
    Promise.resolve().then(function () { return W.api('/api/mcp'); }).then(function (r) {
      var have = M.servers().map(function (x) { return String(x.url || '').replace(/\/+$/, ''); });
      olds = (Array.isArray(r) ? r : []).filter(function (x) { return x && x.url && have.indexOf(String(x.url).replace(/\/+$/, '')) < 0; }).map(function (x) { return { id: x.id, name: x.name || 'MCP', url: x.url, token: !!x.token, enabled: x.enabled !== false }; });
    }, function () { olds = []; }).then(function () { if (olds.length && S.page === 'mcp') soft(); });
  }
  function oldCard() {
    loadOld();
    if (!olds || !olds.length) return '';
    return '<div class="cn-callout"><div><b>舊版加過 ' + olds.length + ' 台 MCP Server</b><small>' + esc(olds.map(function (x) { return x.name; }).join('、')) + '。舊版和萬物互聯是分開存的，帶過來之後聊天裡的 TA 才用得到（Token 舊版不給看，要重填一次）。</small></div><button type="button" class="cn-mini go" data-a="old-import">帶過來</button></div>';
  }
  function serverForm(e) {
    var isNew = !e.id;
    var authType = e.authType || (e.auth ? 'bearer' : 'none');
    return '<form class="cn-form cn-card" id="cnsf" autocomplete="off" onsubmit="return false">' +
      '<h3>' + (isNew ? '新增 MCP Server' : '編輯「' + esc(e.name || 'Server') + '」') + '</h3>' +
      personalLinks(MARKET.find(function (m) { return m.id === e.marketId && m.kit && m.preset.url === e.url; }), true) +
      formTip(e) +
      (e.url === qqEndpoint ? '<p class="cn-note">只接受管理頁建立的 wqq_ 開頭 MCP Token。請勿在此貼上 AppSecret。</p>' : '') +
      '<label>名字<input name="name" maxlength="40" value="' + esc(e.name || '') + '" placeholder="例如：Notion、我的天氣服務" required></label>' +
      '<label>說明（選填）<input name="desc" maxlength="120" value="' + esc(e.desc || '') + '"></label>' +
      '<div class="cn-row2"><label>傳輸協定<select name="transport"><option value="http"' + (e.transport !== 'sse' && e.transport !== 'stdio' ? ' selected' : '') + '>Streamable HTTP（遠端服務）</option><option value="sse"' + (e.transport === 'sse' ? ' selected' : '') + '>SSE（舊版相容）</option><option value="stdio"' + (e.transport === 'stdio' ? ' selected' : '') + '>STDIO（本地程序）</option></select></label>' +
      '<label>領域<select name="dom"><option value="">自動判斷</option>' + DOMS.map(function (d) { return '<option value="' + d.k + '"' + (e.dom === d.k ? ' selected' : '') + '>' + esc(d.z) + '</option>'; }).join('') + '</select></label></div>' +
      '<label data-for="http">協議版本<select name="protocol"><option value="auto">自動探索 · 2026-07-28 / 2025-11-25</option><option value="2026-07-28"' + (e.protocol==='2026-07-28'?' selected':'') + '>2026-07-28</option><option value="legacy"' + ((e.protocol==='legacy'||!e.protocol&&(e.marketId||e.id))?' selected':'') + '>舊式握手 · 2025-06-18</option></select></label>' +
      '<label data-for="http sse">網址<input name="url" type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" value="' + esc(splitKey(e.url).base) + '" placeholder="https://example.com/mcp"></label>' +
      '<label class="cn-tok" data-for="urlkey">網址裡的金鑰（key=，例如滴滴 MCP KEY）<span><input name="urlkey" type="password" autocomplete="new-password" spellcheck="false" value="' + esc(splitKey(e.url).key) + '" placeholder="只存在這台裝置上"><button type="button" class="cn-ic sm" data-a="tok-eye" aria-label="顯示／隱藏">' + svg(IC.eye) + '</button></span></label>' +
      '<label data-for="stdio">啟動指令（只用來產生橋接器的指令，餘溫不會執行它）<input name="cmd" value="' + esc(e.cmd || '') + '" placeholder="npx -y @modelcontextprotocol/server-filesystem ~/Documents"></label>' +
      '<p class="cn-stdio" data-for="stdio">瀏覽器沒辦法啟動本機程序。在你的電腦上執行：<code id="cncmd"></code>然後選 Streamable HTTP，在同一台電腦上直連 http://localhost:8790/mcp。</p>' +
      '<div class="cn-row2" data-for="http sse"><label>連線方式<select name="via"><option value="relay"' + (e.via !== 'direct' ? ' selected' : '') + '>經轉送函式（建議）</option><option value="direct"' + (e.via === 'direct' ? ' selected' : '') + '>瀏覽器直連（對方要開 CORS）</option></select></label>' +
      '<label>連線逾時（秒）<input name="ms" type="number" min="5" max="600" value="' + (e.ms || 30) + '"></label></div>' +
      '<label data-for="http sse">身分驗證<select name="authType"><option value="oauth"' + (authType === 'oauth' ? ' selected' : '') + '>OAuth（需透過背景主機）</option><option value="bearer"' + (authType === 'bearer' ? ' selected' : '') + '>Bearer Token</option><option value="apikey"' + (authType === 'apikey' ? ' selected' : '') + '>X-API-Key</option><option value="none"' + (authType === 'none' ? ' selected' : '') + '>不用驗證</option></select></label>' +
      '<label class="cn-tok" data-for="bearer">認證金鑰<span><input name="auth" type="password" autocomplete="new-password" spellcheck="false" value="' + esc(e.auth || '') + '" placeholder="貼上 Token 或 API Key"><button type="button" class="cn-ic sm" data-a="tok-eye" aria-label="顯示／隱藏">' + svg(IC.eye) + '</button></span></label>' +
      '<p class="cn-note" data-for="bearer">金鑰使用這台裝置的 IndexedDB 加密保管，不會放進 TA 的對話內容。直連時只交給指定的服務，使用轉送時會經過轉送函式。換裝置要重填。</p>' +
      '<p class="cn-note" data-for="http sse">只接受 https（在同一台電腦上直連可以用 http://localhost），而且經轉送函式時不能指向內網或本機位址。</p>' +
      '<label class="cn-ck" data-for="http"><input type="checkbox" name="memSrc"' + (e.memSrc ? ' checked' : '') + '><span><b>記憶來源</b><small>這是一台記憶服務（有 search／add 這類工具）：詢問記憶時會把問題傳給已授予角色 L4、支援命名空間的搜尋工具。命中內容只在當前頁面暫用</small></span></label>' +
      '<label class="cn-ck" data-for="http"><input type="checkbox" name="memWrite"' + (e.memWrite ? ' checked' : '') + '><span><b>TA 記新記憶時也寫一份過去</b><small>「餘溫記憶」的 memory.add 成功後，只同步給明確授予 L4 且支援命名空間的草稿工具，工作流不會自動同步</small></span></label>' +
      '<div id="cntest" class="cn-test" aria-live="polite"></div>' +
      '<div class="cn-acts"><button type="button" class="cn-btn ghost" data-a="srv-cancel">取消</button><button type="button" class="cn-btn ghost" data-a="srv-test">' + svg(IC.plug) + '測連線</button><button type="button" class="cn-btn" data-a="srv-save">' + (isNew ? '新增並測連線' : '儲存') + '</button></div></form>';
  }
  // 瑞幸的 Token 只送到瑞幸自己的網域：測連線和儲存都先過這一關
  function luckinHost(s) {
    if (s.marketId !== 'luckin' || !s.auth || /^https:\/\/(?:[a-z0-9-]+\.)*(?:lkcoffee|luckincoffee)\.com(?::\d+)?(?:[/?]|$)/i.test(s.url)) return true;
    toast('這個網址不是瑞幸的網域。請核對後再填 Token；要接別的服務，請用「新增 MCP Server」');
    return false;
  }
  function formTip(e) {
    var m = MARKET.find(function (x) { return x.id === e.marketId && x.tip; });
    return m ? '<div class="cn-ftip"><p>' + esc(m.tip.t) + '</p><a class="cn-mini" href="' + esc(m.tip.u) + '" target="_blank" rel="noopener noreferrer">' + esc(m.tip.n) + svg(IC.ext) + '</a></div>' : '';
  }
  // https://…?key=XXX → { base: 'https://…?key=', key: 'XXX' }
  function splitKey(u) { var m = /^(.*[?&]key=)([^&#]*)(.*)$/i.exec(String(u || '')); var k = ''; if (m && !m[3]) { try { k = decodeURIComponent(m[2]); } catch (e) { k = m[2]; } return { base: m[1], key: k }; } return { base: String(u || ''), key: '' }; }
  function formRead() {
    var f = document.getElementById('cnsf'); if (!f) return null;
    var g = function (n) { var el = f.elements[n]; return el ? el.value.trim() : ''; };
    var base = S.editing && S.editing.id ? M.server(S.editing.id) || {} : {};
    var s = Object.assign({}, base, { marketId: S.editing && S.editing.marketId, name: g('name'), desc: g('desc'), transport: g('transport'), protocol:g('protocol'), dom: g('dom'), url: g('url'), cmd: g('cmd'), via: g('via') || 'relay', ms: Math.max(5, Math.min(600, +g('ms') || 30)), authType: g('authType') });
    s.auth = ['apikey','bearer'].includes(s.authType) ? g('auth') : '';
    if (s.url === qqEndpoint && (s.authType !== 'bearer' || !/^(?:Bearer\s+)?wqq_[a-f0-9]{72}$/i.test(s.auth))) {
      f.elements.auth.value = ''; toast('請填入管理頁建立的 MCP Token，勿貼 AppSecret'); return null;
    }
    s.memSrc = s.url !== qqEndpoint && !!(f.elements.memSrc && f.elements.memSrc.checked);
    s.memWrite = s.memSrc && !!(f.elements.memWrite && f.elements.memWrite.checked);
    if (/[?&]key=$/i.test(s.url)) s.url += encodeURIComponent(g('urlkey'));
    delete s.locked;
    var t = S.tested;   // 這次在表單裡測過的結果：設定沒改就帶著走，不用再測一次
    if (t && t.url === s.url && t.auth === s.auth && t.authType===s.authType && t.via === s.via && t.transport === s.transport && t.protocol===s.protocol) { s.tools = t.tools; s.info = t.info; s.err = t.err; s.okAt = t.okAt; s.latency=t.latency; s.failures=t.failures; s.session = t.session; }
    else if (base.url && (base.url !== s.url || base.via !== s.via || base.auth !== s.auth || base.authType!==s.authType || base.transport !== s.transport || base.protocol!==s.protocol)) { s.tools = []; s.info = null; s.session = ''; s.err = ''; }
    if (s.on == null) s.on = true;
    if (!s.tools) s.tools = [];
    return s;
  }
  function formSync() {
    var f = document.getElementById('cnsf'); if (!f) return;
    var tr = f.elements.transport.value, au = f.elements.authType.value;
    var isQQ = f.elements.url.value.trim() === qqEndpoint;
    [f.elements.memSrc, f.elements.memWrite].forEach(function (el) { if (el) { el.disabled = isQQ; if (isQQ) el.checked = false; } });
    if(tr==='sse')f.elements.via.value='direct';
    f.elements.via.disabled=tr==='sse';
    var endpoint = JSON.stringify([tr, f.elements.via.value, f.elements.url.value.trim()]);
    if (f.endpoint && endpoint !== f.endpoint) {
      // 連線目的地有變時，不能把原來的憑證一起帶過去。
      if (f.elements.auth.value || f.elements.urlkey.value) {
        [f.elements.auth, f.elements.urlkey].forEach(function (el) {
          el.value = el.defaultValue = ''; el.type = 'password';
        });
        toast('連線位置已更改，請重新填入金鑰');
      }
      S.tested = null;
      f.querySelector('#cntest').textContent = '';
    }
    f.endpoint = endpoint;
    Array.prototype.forEach.call(f.querySelectorAll('[data-for]'), function (el) {
      var fr = el.getAttribute('data-for').split(' ');
      var show = fr.indexOf(tr) >= 0 || (fr[0] === 'bearer' && ['bearer','apikey'].includes(au) && tr !== 'stdio') || (fr[0] === 'urlkey' && tr !== 'stdio' && /[?&]key=$/i.test(f.elements.url.value.trim()));
      el.hidden = !show;
    });
    var cmd = document.getElementById('cncmd');
    if (cmd) cmd.textContent = 'node tools/mcp-bridge/bridge.mjs --port 8790 --token <自己取一組字> -- ' + (f.elements.cmd.value.trim() || '<啟動指令>');
  }
  function testUI(s) {
    var box = document.getElementById('cntest'); if (!box) return;
    box.innerHTML = '<p class="cn-note">' + svg(IC.spin, 'spin') + '正在探索服務能力…</p>';
    testServer(s).then(function (r) {
      if (!box.isConnected) return;
      var current = formRead();
      if (!current || current.url !== s.url || current.via !== s.via || current.auth !== s.auth || current.authType!==s.authType || current.transport !== s.transport || current.protocol!==s.protocol) return;
      S.editing = s;
      S.tested = { authType:s.authType, protocol:s.protocol, latency:s.latency, failures:s.failures, url: s.url, auth: s.auth, via: s.via, transport: s.transport, tools: s.tools || [], info: s.info || null, err: s.err || '', okAt: s.okAt || 0, session: s.session || '' };
      box = document.getElementById('cntest');
      if (!box) return;
      if (r.ok) {
        box.innerHTML = '<div class="cn-res ok"><b>' + svg(IC.ok) + '連上了 · ' + r.ms + ' ms</b>' +
          '<dl class="cn-dl"><dt>Server</dt><dd>' + esc(((r.info && r.info.name) || '（沒寫名字）') + ' ' + ((r.info && r.info.version) || '')) + '</dd><dt>協定版本</dt><dd class="mono">' + esc((r.info && r.info.proto) || '—') + '</dd><dt>能力</dt><dd>' + esc(((r.info && r.info.caps) || []).join('、') || '—') + '</dd><dt>工具</dt><dd>' + r.tools.length + ' 個</dd></dl>' +
          (r.info?.excludedTools?'<p class="cn-note">已排除 '+r.info.excludedTools+' 個標頭宣告無效的工具</p>':'')+
          (r.tools.length ? '<ul class="cn-tl">' + r.tools.slice(0, 12).map(function (x) { return '<li><b class="mono">' + esc(x.name) + '</b><em class="cn-need">' + esc(needName(x)) + '</em></li>'; }).join('') + (r.tools.length > 12 ? '<li class="cn-note">還有 ' + (r.tools.length - 12) + ' 個</li>' : '') + '</ul>' : '') +
          '<p class="cn-note">按「' + (s.id ? '儲存' : '新增並測連線') + '」才會存起來。</p></div>';
      } else {
        box.innerHTML = '<div class="cn-res no"><b>' + svg(IC.x) + (r.partial ? '部分成功' : '沒有連上') + (r.ms != null ? ' · ' + r.ms + ' ms' : '') + '</b><p>' + esc(r.err) + '</p></div>';
      }
    });
  }
  function openForm(e) {
    S.editing = e; S.tested = null;
    if (S.page !== 'mcp') go('mcp'); else paint();
  }
  // 存好之後馬上測一次（Connect 原本的「儲存並測連線」）；表單裡剛測過、設定沒改就不用再測
  async function saveTest(s) {
    var cur = M.server(s.id);
    if (!cur || cur.url !== s.url || cur.via !== s.via || cur.auth !== s.auth || cur.authType!==s.authType || cur.transport !== s.transport || cur.protocol!==s.protocol || cur.locked) return;
    ['tools', 'info', 'session', 'err', 'okAt','latency','failures'].forEach(function (k) { cur[k] = s[k]; });
    try{await M.saveSecure(cur);}catch(e){toast(e.message);return false;}
    return true;
  }
  function quickTest(id, btn) {
    var s = M.server(id); if (!s) return;
    if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.innerHTML = svg(IC.spin, 'spin') + '測試中…'; }
    testServer(s).then(async function (r) {
      if(!await saveTest(s)){soft();return;}
      toast(r.ok ? '連上了，找到 ' + (r.tools || []).length + ' 個工具' : (r.err || '沒有連上'));
      soft();
    });
  }

  /* ===== 工具權限（全域權限） ===== */
  RENDER.perm = function () {
    var p = M.perms(), on = 0;
    M.PERMS.forEach(function (x) { if (p[x.k]) on++; });
    var h = '<div class="cn-callout"><div><b>裝置 MCP · '+(M.stopped()?'已停用':'運行中')+'</b><small>中斷裝置連線、停止工具與記憶存取。背景主機需在 Flow Studio 另行停用，已送出的操作無法撤回。</small></div><button class="cn-mini go" type="button" data-a="mcp-stop">'+(M.stopped()?'恢復使用':'緊急停用')+'</button></div>' +
      '<p class="cn-lead">預設只開兩項唯讀的；會動到錢或會被別人看到的都關著。標有「每次確認」的項目開啟後，仍需逐次同意。</p>';
    h += '<div class="cn-count"><b class="wk-num">' + on + ' / ' + M.PERMS.length + '</b><small>已啟用</small></div><div class="cn-list">';
    M.PERMS.forEach(function (x) {
      h += '<button type="button" class="cn-row' + (x.risk === 2 ? ' risk' : '') + '" role="switch" data-a="perm" data-k="' + x.k + '" aria-checked="' + !!p[x.k] + '">' +
        '<span><b>' + esc(x.n) + (x.risk === 2 ? '<em>每次確認</em>' : '') + '</b><small>' + esc(x.d) + '</small></span><i class="cn-sw" aria-hidden="true"></i></button>';
    });
    h += '</div><p class="cn-foot">權限存在這台裝置上。關掉某一項之後，屬於那一項的工具 TA 就看不到、也呼叫不了。每個角色還可以再收緊：到「<button type="button" class="cn-inl" data-a="go" data-p="roles">角色權限</button>」一個工具一個工具設。</p>';
    return h;
  };

  /* ===== 角色權限 ===== */
  function loadChars() {
    if (S.chars) return;
    S.chars = 'loading';
    Promise.resolve().then(function () { return W.api('/api/characters'); }).then(function (r) {
      var a = Array.isArray(r) ? r : (r && (r.characters || r.items)) || [];
      S.chars = a.filter(function (c) { return c && c.id; }).map(function (c) { return { id: String(c.id), name: c.name || '角色' }; });
    }, function () { S.chars = []; }).then(function () { if (S.page === 'roles') soft(); });
  }
  RENDER.roles = function () {
    loadChars();
    var chars = Array.isArray(S.chars) ? S.chars : [];
    var sv = allServers().filter(function (s) { return (s.tools || []).length; });
    var cur = S.cid;
    var who = cur === '*' ? '所有角色（預設）' : ((chars.filter(function (c) { return c.id === cur; })[0] || {}).name || '角色');
    var total = 0, allowed = 0;
    sv.forEach(function (s) { (s.tools || []).forEach(function (x) { total++; if (level(cur, s.id, x) > 0) allowed++; }); });
    return '<p class="cn-lead">每個角色可以有不同的工具權限。沒有單獨設定的角色，用「所有角色」那份。「<button type="button" class="cn-inl" data-a="go" data-p="perm">工具權限</button>」那七項優先：那邊關掉的，這裡開了也不能用。</p>' +
      '<div class="cn-chips" role="group" aria-label="選角色"><button type="button" class="cn-chip' + (cur === '*' ? ' on' : '') + '" aria-pressed="' + (cur === '*') + '" data-a="cid" data-cid="*">所有角色</button>' +
      (S.chars === 'loading' ? '<span class="cn-note">讀取角色中…</span>' : chars.length ? chars.map(function (c) { return '<button type="button" class="cn-chip' + (cur === c.id ? ' on' : '') + '" aria-pressed="' + (cur === c.id) + '" data-a="cid" data-cid="' + esc(c.id) + '">' + esc(c.name) + '</button>'; }).join('') : '<span class="cn-note">沒連上餘溫後端，讀不到角色清單；先設定「所有角色」。</span>') + '</div>' +
      '<dl class="cn-lvkey">' + LV.map(function (l) { return '<div><dt>' + esc(l.n) + '</dt><dd>' + esc(l.d) + '</dd></div>'; }).join('') + '<div class="warn"><dt>永遠另外確認</dt><dd>付款、下單、對外發訊息、群組管理、刪除資料：最多 L3，每次都要你按確認</dd></div><div class="warn"><dt>只有你能用</dt><dd>登入、登出、掃碼、喚醒規則、定時器：角色一律 L0</dd></div></dl>' +
      '<div class="cn-h2"><h2>' + esc(who) + '</h2><small>已允許 ' + allowed + ' / ' + total + ' 項工具</small></div>' +
      (sv.length ? sv.map(function (s) {
        return '<section class="cn-rgrp"><h3>' + esc(s.name || maskUrl(s.url)) + (s.on ? '' : ' <small>（已停用）</small>') + '</h3>' + s.tools.map(function (x) {
          var lv = level(cur, s.id, x), mx = maxLv(x);
          return '<div class="cn-rrow"><span><b class="mono">' + esc(x.name) + '</b><small>' + esc(needName(x)) + (userOnly(x) ? ' · 只有你能用' : sensitive(x) ? ' · 每次確認' : '') + '</small></span>' +
            '<div class="cn-lv" role="radiogroup" aria-label="' + esc(x.name) + ' 的等級">' + [0, 1, 2, 3, 4].map(function (v) {
              return '<button type="button" role="radio" aria-checked="' + (lv === v) + '"' + (lv === v ? ' class="on"' : '') + (v > mx ? ' disabled title="' + (mx ? '這類操作最多 L3' : '只有你自己能用，角色不能呼叫') + '"' : '') + ' data-a="lv" data-lv="' + v + '" data-sid="' + esc(s.id) + '" data-tool="' + esc(x.name) + '">L' + v + '</button>';
            }).join('') + '</div></div>';
        }).join('') + '</section>';
      }).join('') : '<div class="cn-callout"><div><b>還沒有探索到任何工具。</b><small>權限是照「真的工具」一項一項設的；先加一台 Server 並測連線。</small></div><button type="button" class="cn-mini go" data-a="go" data-p="mcp" data-add="1">去加一台</button></div>') +
      '<p class="cn-foot">這份設定存在這台裝置上。聊天室裡 TA 用工具時照這份檢查：L1、L2、L4 的直接做，L3 和付款、下單、對外發訊息這類每次跳卡問你；結果與錯誤都會在聊天裡留一行小字。工作流與測試也照這份。每位角色也可以在聊天室的資料卡把「讓 TA 用萬物互聯的工具」整個關掉。</p>';
  };

  /* ===== 自動化 ===== */
  var TRIG = { manual: '手動執行', daily: '每天定時', every: '每隔幾分鐘', cond: '條件：上一次結果包含文字' };
  RENDER.flows = function () {
    var fl = flows(), tools = allTools();
    var run = S.flowRun;
    return '<p class="cn-lead">觸發條件 → 一串工具步驟。每一步都過權限與確認；隨時可以取消。工作流只保存在這台裝置，定時檢查會在控制台隱藏時暫停。</p>' +
      '<a class="cn-studio" href="Flow.html">開啟 Flow Studio · 可視化編排</a><button type="button" class="cn-btn cn-add" data-a="flow-new">' + svg(IC.plus) + '新增工作流</button>' +
      (run ? '<div class="cn-run">' + (C ? C.render('progress', { title: run.name + (run.done ? (run.cancelled ? '（已取消）' : '（結束）') : '（執行中）'), steps: run.steps }, { source: '工作流 · 真實執行' }) : '') +
        '<div class="cn-acts">' + (run.done ? '<button type="button" class="cn-mini" data-a="run-clear">收起</button>' : '<button type="button" class="cn-mini warn" data-a="run-cancel">' + svg(IC.stop) + '取消執行</button>') + '</div>' + (run.err ? '<p class="cn-err">' + esc(run.err) + '</p>' : '') + '</div>' : '') +
      (fl.length ? fl.map(function (f) {
        return '<article class="cn-flow' + (f.on ? '' : ' off') + '"><div class="cn-fgraph">' +
          '<span class="fn trig">' + svg(IC.target) + esc(TRIG[f.trig] || '') + (f.trig === 'daily' ? ' ' + esc(f.at || '') : f.trig === 'every' ? ' ' + (f.mins | 0) + ' 分' : f.trig === 'cond' ? '「' + esc(f.word || '') + '」' : '') + '</span>' +
          (f.steps || []).map(function (st) { var ok = tools.some(function (x) { return x.sid === st.sid && x.name === st.tool; }); return '<i class="fa" aria-hidden="true"></i><span class="fn' + (ok ? '' : ' miss') + '">' + esc(st.tool) + (ok ? '' : ' · 未連接') + '</span>'; }).join('') +
          '</div><footer><span class="tx"><b>' + esc(f.name) + '</b><small>' + (f.last ? '上次：' + when(f.last) : '還沒跑過') + '</small></span>' +
          '<button type="button" class="cn-ic sm" data-a="flow-run" data-id="' + f.id + '" aria-label="執行「' + esc(f.name) + '」">' + svg(IC.play) + '</button>' +
          '<button type="button" class="cn-ic sm" data-a="flow-edit" data-id="' + f.id + '" aria-label="編輯「' + esc(f.name) + '」">' + svg(IC.edit) + '</button>' +
          '<button type="button" class="cn-sw" role="switch" data-a="flow-tog" data-id="' + f.id + '" aria-checked="' + !!f.on + '" aria-label="啟用「' + esc(f.name) + '」"></button></footer></article>';
      }).join('') : '<p class="cn-empty">還沒有工作流。</p>');
  };
  function flowEditor(f) {
    var tools = allTools();
    f = f || { id: '', name: '', trig: 'manual', at: '08:00', mins: 30, word: '', steps: [], on: true };
    var opts = function (sel) { return '<option value="">選一個工具…</option>' + tools.map(function (x) { var v = x.sid + '::' + x.name; return '<option value="' + esc(v) + '"' + (v === sel ? ' selected' : '') + '>' + esc(x.sname + ' · ' + x.name) + '</option>'; }).join(''); };
    var stepHtml = function (st, i) { return '<div class="cn-step" data-i="' + i + '"><span class="no">' + (i + 1) + '</span><div><select data-f="tool" aria-label="第 ' + (i + 1) + ' 步的工具">' + opts(st.sid ? st.sid + '::' + st.tool : '') + '</select><textarea data-f="args" rows="2" aria-label="第 ' + (i + 1) + ' 步的參數" placeholder=\'參數 JSON，例如 {"q":"拉麵"}\'>' + esc(st.args || '') + '</textarea></div><button type="button" class="cn-ic sm" data-a="step-del" aria-label="刪除這一步">' + svg(IC.x) + '</button></div>'; };
    openSheet('<div class="cn-form"><h3 class="cn-sh3">' + (f.id ? '編輯工作流' : '新增工作流') + '</h3>' +
      '<label>名稱<input id="ffn" value="' + esc(f.name) + '" maxlength="40" placeholder="例如：早上看看今天的行程" data-first></label>' +
      '<label>觸發<select id="fft">' + Object.keys(TRIG).map(function (k) { return '<option value="' + k + '"' + (f.trig === k ? ' selected' : '') + '>' + TRIG[k] + '</option>'; }).join('') + '</select></label>' +
      '<div class="cn-row2"><label>每天幾點<input id="ffa" type="time" value="' + esc(f.at || '08:00') + '"></label><label>每隔（分鐘）<input id="ffm" type="number" min="5" max="1440" value="' + (f.mins | 0 || 30) + '"></label></div>' +
      '<label>條件文字（上一次第一步的結果包含這段文字才繼續）<input id="ffw" value="' + esc(f.word || '') + '"></label>' +
      '<h4>步驟</h4>' + (tools.length ? '' : '<p class="cn-empty">還沒有任何探索到的工具，先到「MCP Server」加一台並測連線。</p>') +
      '<div id="ffsteps">' + (f.steps.length ? f.steps : [{}]).map(stepHtml).join('') + '</div>' +
      '<button type="button" class="cn-mini" data-a="step-add">' + svg(IC.plus) + '加一步</button>' +
      '<div class="cn-acts">' + (f.id ? '<button type="button" class="cn-btn ghost warn" data-a="flow-del">' + svg(IC.trash) + '刪除</button>' : '') + '<button type="button" class="cn-btn" data-a="flow-save">儲存</button></div></div>', f.id ? '編輯工作流' : '新增工作流', function (a, el) {
      var box = document.getElementById('ffsteps');
      if (a === 'step-add') { var div = document.createElement('div'); div.innerHTML = stepHtml({}, box.children.length); box.appendChild(div.firstChild); return true; }
      if (a === 'step-del') { var row = el.closest('.cn-step'); if (row && box.children.length > 1) row.remove(); return true; }
      if (a === 'flow-del') { if (!saveFlows(flows().filter(function (x) { return x.id !== f.id; }))) return storageError(); closeSheet(); paint(true); toast('已刪除'); return true; }
      if (a === 'flow-save') {
        var steps = [], bad = '';
        Array.prototype.forEach.call(box.querySelectorAll('.cn-step'), function (r) {
          var v = r.querySelector('[data-f="tool"]').value, ar = r.querySelector('[data-f="args"]').value.trim();
          if (!v) return;
          if (ar) { try { const o=JSON.parse(ar); if (!o || typeof o !== 'object' || Array.isArray(o)) throw Error(); } catch (e) { bad = '第 ' + (steps.length + 1) + ' 步的參數不是正確的 JSON'; } }
          var p = v.split('::'); steps.push({ sid: p[0], tool: p.slice(1).join('::'), args: ar });
        });
        if (bad) { toast(bad); return true; }
        if (!steps.length) { toast('請先選擇工具'); return true; }
        var nf = { id: f.id || uid(), name: document.getElementById('ffn').value.trim() || '未命名工作流', trig: document.getElementById('fft').value, at: document.getElementById('ffa').value, mins: Math.max(5, +document.getElementById('ffm').value || 30), word: document.getElementById('ffw').value.trim(), steps: steps, on: f.id ? f.on : true, last: f.last || 0, scheduledAt:Date.now(), lastSlot:f.lastSlot || '' };
        var all = flows(), i = -1; all.forEach(function (x, n) { if (x.id === nf.id) i = n; });
        if (i < 0 && all.length >= 40) { toast('目前最多可以儲存 40 個工作流'); return true; }
        if (i >= 0) all[i] = nf; else all.unshift(nf);
        if (!saveFlows(all)) return storageError(); closeSheet(); paint(true); toast('已儲存'); return true;
      }
    });
  }
  function runFlow(id) {
    var f = flows().filter(function (x) { return x.id === id; })[0];
    if (!f) return;
    if (S.flowRun && !S.flowRun.done) { toast('有一個工作流正在跑，先取消它'); return; }
    if (!f.steps || !f.steps.length) { toast('這個工作流沒有步驟'); return; }
    var run = S.flowRun = { id: f.id, name: f.name, steps: f.steps.map(function (s) { return { title: s.tool, state: 'wait' }; }), done: false, cancelled: false, err: '' };
    run.controller = new AbortController();
    var cancelled = function () { return run.cancelled; };
    var i = 0, firstText = '';
    function next() {
      if (run.cancelled) { run.steps.forEach(function (s) { if (s.state === 'wait' || s.state === 'run') s.state = 'skip'; }); return finish(); }
      if (i >= f.steps.length) return finish();
      var st = f.steps[i], ui = run.steps[i];
      if (i === 1 && f.trig === 'cond' && f.word && firstText.indexOf(f.word) < 0) { run.err = '第一步的結果沒有「' + f.word + '」，後面的步驟不執行'; run.steps.slice(1).forEach(function (s) { s.state = 'skip'; }); return finish(); }
      ui.state = 'run'; if (S.page === 'flows') soft();
      var args;
      try {
        args = st.args ? JSON.parse(st.args) : {};
        if (!args || typeof args !== 'object' || Array.isArray(args)) throw Error();
      } catch (e) { ui.state = 'fail'; run.err = '第 ' + (i+1) + ' 步的工具參數格式錯誤，請編輯工作流'; return finish(); }
      return exec(st.sid, st.tool, args, { who: '工作流「' + f.name + '」', cid: S.cid !== '*' ? S.cid : '', cancelled: cancelled, signal:run.controller.signal }).then(function (r) {
        if (run.cancelled) return next();
        ui.state = r.ok ? 'done' : 'fail';
        if (i === 0) firstText = String(r.text || '');
        if (!r.ok) { run.err = '「' + st.tool + '」回報失敗：' + String(r.text || '').slice(0, 160); return finish(); }
        i++; return next();
      }, function (e) {
        ui.state = run.cancelled ? 'skip' : 'fail'; if (!run.cancelled) run.err = (e && e.message) || '失敗';
        run.steps.slice(i + 1).forEach(function (s) { s.state = 'skip'; });
        return finish();
      });
    }
    function finish() {
      run.done = true;
      var all = flows(); all.forEach(function (x) { if (x.id === f.id) x.last = Date.now(); }); if (!saveFlows(all)) storageError();
      if (S.page === 'flows') soft();
    }
    go('flows');
    next();
  }
  // 只在這個控制台可見時檢查。依本地日期記錄每日執行，切換視窗和重載不重播同一時段。
  let flowTimer = 0, parked = false;
  function checkScheduled() {
    if (parked || document.hidden || (S.flowRun && !S.flowRun.done)) return;
    const all = flows(), now = new Date();
    for (const f of all) {
      const slot = M.scheduleSlot(f,now);
      if (!slot) continue;
      f.lastSlot = slot; f.scheduledAt = now.getTime();
      if (!saveFlows(all)) { clearInterval(flowTimer); flowTimer = 0; storageError(); return; }
      runFlow(f.id); return;
    }
  }
  function updateTimer() {
    clearInterval(flowTimer); flowTimer = 0;
    if (!parked && !document.hidden) flowTimer = setInterval(checkScheduled, 30000);
  }
  function unloadFlows() {
    parked = true; updateTimer();
    if (S.flowRun && !S.flowRun.done) { S.flowRun.cancelled = true; S.flowRun.controller?.abort(); }
  }
  document.addEventListener('visibilitychange',updateTimer);
  document.addEventListener('wos:hidden',()=>{ parked = true; updateTimer(); });
  document.addEventListener('wos:shown',()=>{ parked = false; updateTimer(); });
  window.addEventListener('wos:discard',unloadFlows);
  window.addEventListener('pagehide',unloadFlows);
  window.addEventListener('pageshow',()=>{ parked = false; updateTimer(); });
  updateTimer();

  /* ===== 任務與紀錄 ===== */
  var KN = { call: '工具呼叫', connect: '連線', server: 'Server', perm: '權限', blocked: '被擋下', ask: '等你確認', cancel: '取消' };
  // 真實調用（有延遲）和操作紀錄（權限、開關、被擋下）排成一條；同一次呼叫兩邊都有記的，只留有延遲的那筆
  function timeline() {
    var cs = calls(), out = cs.map(function (c) { return { at: c.at, t: c.tool, s: c.sname || '', note: c.note || '', ok: c.ok, ms: c.ms }; });
    M.logs().forEach(function (e) {
      if (e.kind === 'call' && cs.some(function (c) { return c.tool === e.tool && Math.abs(c.at - e.at) < 5000; })) return;
      out.push({ at: e.at, t: e.tool || KN[e.kind] || e.kind, s: e.tool ? (KN[e.kind] || '') : '', note: e.note || '', ok: e.ok, ms: null });
    });
    return out.sort(function (a, b) { return b.at - a.at; });
  }
  RENDER.task = function () {
    var ts = M.tasks(), cs = calls(), tl = timeline();
    var real = cs.filter(function (c) { return c.ms != null; });
    var ok = real.filter(function (c) { return c.ok; }).length;
    var avg = real.length ? Math.round(real.reduce(function (n, c) { return n + c.ms; }, 0) / real.length) : 0;
    var byTool = {};
    real.forEach(function (c) { var k = (c.sname || '') + ' · ' + c.tool; byTool[k] = byTool[k] || { n: 0, ok: 0, ms: 0 }; byTool[k].n++; if (c.ok) byTool[k].ok++; byTool[k].ms += c.ms; });
    var top = Object.keys(byTool).sort(function (a, b) { return byTool[b].n - byTool[a].n; }).slice(0, 8);
    var h = '<p class="cn-lead">每一次工具呼叫都會留下紀錄，包含被權限擋下來的那些。只記真的發生過的事：測連線、工作流、任務的每一次請求。</p>';
    h += '<div class="cn-h2"><h2>任務</h2>' + (ts.length ? '<button type="button" class="cn-mini dim" data-a="cleartask">清空</button>' : '') + '</div>';
    if (!ts.length) h += '<p class="cn-empty">還沒有任務。TA 要做需要你點頭的事時，會先停在這裡等你。</p>';
    ts.slice(0, 30).forEach(function (t) {
      var cls = { done: 'ok', failed: 'no', cancelled: 'no', confirm: 'wait', wait_auth: 'wait', running: 'mcp' }[t.state] || 'mcp';
      h += '<div class="cn-task"><div class="hd"><b>' + esc(t.title || t.tool) + '</b><i class="cn-tag ' + cls + '">' + esc(M.STATES[t.state] || t.state) + '</i></div>' +
        '<small>' + esc(t.sname || '') + '　' + when(t.at) + '</small>' +
        (t.why ? '<p class="bad">' + esc(t.why) + '</p>' : t.result ? '<p>' + esc(String(t.result).slice(0, 140)) + '</p>' : '') +
        (t.state === 'confirm' ? '<div class="row"><button type="button" class="cn-mini go" data-a="okjob" data-id="' + esc(t.id) + '">查看並確認</button><button type="button" class="cn-mini dim" data-a="nojob" data-id="' + esc(t.id) + '">取消</button></div>' : '') +
        '</div>';
    });
    if (real.length) {
      h += '<div class="cn-h2"><h2>呼叫統計</h2><small>最近 300 筆</small></div>' +
        '<div class="cn-stats"><div><small>呼叫次數</small><b class="wk-num">' + real.length + '</b><em>含測連線</em></div><div><small>成功率</small><b class="wk-num">' + Math.round(ok * 100 / real.length) + '<i>%</i></b><em>' + ok + ' 次成功</em></div><div><small>平均延遲</small><b class="wk-num">' + avg + '<i>ms</i></b><em>從送出到拿到回應</em></div></div>' +
        '<div class="cn-bars">' + top.map(function (k) { var b = byTool[k], mx = byTool[top[0]].n; return '<div class="cn-barrow"><span class="mono">' + esc(k) + '</span><i class="wk-progress"><i style="width:' + Math.round(b.n * 100 / mx) + '%"></i></i><em>' + b.n + ' 次 · ' + Math.round(b.ok * 100 / b.n) + '% · ' + Math.round(b.ms / b.n) + 'ms</em></div>'; }).join('') + '</div>';
    }
    h += '<div class="cn-h2"><h2>紀錄</h2>' + (tl.length ? '<button type="button" class="cn-mini dim" data-a="log-clear">清空紀錄</button>' : '') + '</div>';
    h += tl.length ? '<ol class="cn-log">' + tl.slice(0, 80).map(function (c) {
      return '<li class="' + (c.ok === false ? 'no' : 'ok') + '"><i aria-hidden="true"></i><div><b><span class="mono">' + esc(c.t) + '</span>' + (c.s ? ' <small>' + esc(c.s) + '</small>' : '') + '</b>' + (c.note ? '<small>' + esc(c.note) + '</small>' : '') + '</div><em>' + (c.ms != null ? c.ms + 'ms · ' : '') + esc(when(c.at)) + '</em></li>';
    }).join('') + '</ol>' : '<p class="cn-empty">還沒有紀錄。加一台 Server 並測連線之後，這裡會出現延遲與成功率。</p>';
    h += '<p class="cn-foot">聊天裡用了工具之後，結果用卡片顯示：<button type="button" class="cn-inl" data-a="go" data-p="cards">看工具卡片長什麼樣</button>。</p>';
    return h;
  };

  /* ===== 工具卡片 ===== */
  RENDER.cards = function () {
    if (!C) return '<p class="cn-empty">卡片元件沒有載入</p>';
    return '<p class="cn-lead">TA 在聊天室用了工具之後，結果用卡片顯示。下面全部是<b>示範資料</b>，不是真的服務回傳的東西；工具還沒回來之前，聊天室只能顯示「工具調用」狀態卡。</p>' +
      '<div class="cn-cards">' + C.TYPES.map(function (k) {
        var nm = { calendar: '行程', weather: '天氣', confirm: '授權確認', progress: '任務進度', music: '音樂', route: '路線', status: '工具調用狀態' }[k] || k;
        var src = { calendar: '行程 MCP', weather: '天氣 MCP', confirm: '授權確認', progress: '自動化', music: '音樂 MCP', route: '出行 MCP', status: 'MCP 轉送' }[k];
        return '<div class="cn-cardcell"><small>' + esc(nm) + '</small>' + C.render(k, C.DEMO[k], { demo: true, source: src }) + '</div>';
      }).join('') + '</div>';
  };

  /* ---------- 星圖：SVG，viewBox 當攝影機 ---------- */
  var cam = { x: 0, y: 0, k: 1 }, starEl = null, starOff = function () {};
  function layout() {
    var nodes = [], links = [], R = 300;
    var sv = allServers();
    DOMS.forEach(function (d, i) {
      var a = -Math.PI / 2 + i * 2 * Math.PI / DOMS.length;
      var x = Math.cos(a) * R, y = Math.sin(a) * R * 0.86;
      var mine = sv.filter(function (s) { return domOf(s) === d.k; });
      var lit = mine.some(live);
      nodes.push({ id: 'd:' + d.k, kind: 'dom', x: x, y: y, d: d, lit: lit, n: mine.length });
      links.push({ a: { x: 0, y: 0 }, b: { x: x, y: y }, lit: lit });
      var cnt = mine.length;
      mine.forEach(function (s, j) {
        var b = a + 0.2 + (j - (cnt - 1) / 2) * 0.3, r2 = R + 120 + (j % 2) * 30;
        var sx = Math.cos(b) * r2, sy = Math.sin(b) * r2 * 0.86;
        var ok = live(s);
        nodes.push({ id: 's:' + s.id, kind: 'srv', x: sx, y: sy, s: s, d: d, lit: ok });
        links.push({ a: { x: x, y: y }, b: { x: sx, y: sy }, lit: ok, thin: true });
      });
    });
    return { nodes: nodes, links: links };
  }
  function mountStar() {
    starEl = document.getElementById('cnstar');
    if (!starEl) return;
    var L = layout();
    var h = '<g class="ln">' + L.links.map(function (l) {
      return '<line x1="' + l.a.x.toFixed(1) + '" y1="' + l.a.y.toFixed(1) + '" x2="' + l.b.x.toFixed(1) + '" y2="' + l.b.y.toFixed(1) + '" class="' + (l.lit ? 'lit' : '') + (l.thin ? ' thin' : '') + '"/>';
    }).join('') + '</g>';
    h += '<g class="core" data-node="core" tabindex="0" role="button" aria-label="MCP 核心：每一次工具呼叫經過的關卡"><g class="lbl"><circle r="58" class="halo"/><circle r="44" class="ring2"/><circle r="34" class="ring"/><text y="-1" class="ct">餘溫</text><text y="15" class="cs">MCP 核心</text></g></g>';
    h += L.nodes.map(function (n) {
      if (n.kind === 'dom') {
        return '<g class="nd dom' + (n.lit ? ' lit' : '') + '" data-node="' + n.id + '" transform="translate(' + n.x.toFixed(1) + ' ' + n.y.toFixed(1) + ')" tabindex="0" role="button" aria-label="' + esc(n.d.z + '：' + (n.lit ? '已連接' : n.n ? n.n + ' 台未連線' : '未連接')) + '"><g class="lbl">' +
          '<circle r="26" class="hit"/>' + (n.lit ? '<circle r="16" class="halo"/>' : '') + '<circle r="' + (n.lit ? 7 : 5.5) + '" class="dot"/>' +
          '<text y="28" class="lb">' + esc(n.d.z) + '</text>' + (n.n ? '<text y="43" class="lb2">' + n.n + ' 台</text>' : '') + '</g></g>';
      }
      return '<g class="nd srv' + (n.lit ? ' lit' : '') + '" data-node="' + n.id + '" transform="translate(' + n.x.toFixed(1) + ' ' + n.y.toFixed(1) + ')" tabindex="0" role="button" aria-label="' + esc((n.s.name || 'Server') + '：' + (n.lit ? '已連接' : '未連接')) + '"><g class="lbl">' +
        '<circle r="20" class="hit"/><path d="M0-7L1.8-1.8 7 0 1.8 1.8 0 7-1.8 1.8-7 0-1.8-1.8z" class="dot"/>' +
        '<text y="22" class="lb3">' + esc((n.s.name || 'Server').slice(0, 14)) + '</text></g></g>';
    }).join('');
    starEl.innerHTML = h;
    fitCam();
    bindStar();
  }
  function setView() {
    if (!starEl) return;
    var w = starEl.clientWidth || 360, hh = starEl.clientHeight || 360;
    var vw = w / cam.k, vh = hh / cam.k;
    starEl.setAttribute('viewBox', (cam.x - vw / 2).toFixed(1) + ' ' + (cam.y - vh / 2).toFixed(1) + ' ' + vw.toFixed(1) + ' ' + vh.toFixed(1));
    // 字不跟著縮到看不見：縮得越小，字的大小越接近螢幕上的固定大小
    var sc = Math.max(1, 1 / Math.pow(cam.k, 0.8));
    Array.prototype.forEach.call(starEl.querySelectorAll('.lbl'), function (g) { g.setAttribute('transform', 'scale(' + sc.toFixed(3) + ')'); });
  }
  function fitCam() {
    if (!starEl) return;
    var w = starEl.clientWidth || 360, hh = starEl.clientHeight || 360;
    var span = M.servers().length > 0 ? 920 : 760;
    cam.x = 0; cam.y = 0; cam.k = Math.min(w / span, hh / (span * 0.9));
    setView();
  }
  function zoomAt(f, px, py) {
    if (!starEl) return;
    var r = starEl.getBoundingClientRect();
    var k2 = Math.max(0.18, Math.min(3.5, cam.k * f));
    var mx = cam.x + ((px == null ? r.width / 2 : px - r.left) - r.width / 2) / cam.k;
    var my = cam.y + ((py == null ? r.height / 2 : py - r.top) - r.height / 2) / cam.k;
    cam.x = mx - (mx - cam.x) * cam.k / k2; cam.y = my - (my - cam.y) * cam.k / k2; cam.k = k2;
    setView();
  }
  function bindStar() {
    starOff();
    var el = starEl, pts = {}, moved = 0, last = null, pinch = 0, downNode = null;
    function down(e) {
      if (el.setPointerCapture) try { el.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(pts);
      if (ids.length === 1) { moved = 0; last = { x: e.clientX, y: e.clientY }; var g = e.target.closest && e.target.closest('[data-node]'); downNode = g ? g.getAttribute('data-node') : null; }
      if (ids.length === 2) { var a = pts[ids[0]], b = pts[ids[1]]; pinch = Math.hypot(a.x - b.x, a.y - b.y); downNode = null; }
    }
    function move(e) {
      if (!pts[e.pointerId]) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(pts);
      if (ids.length >= 2) {
        var a = pts[ids[0]], b = pts[ids[1]], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) zoomAt(d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2);
        pinch = d; moved = 99; return;
      }
      var dx = e.clientX - last.x, dy = e.clientY - last.y;
      moved += Math.abs(dx) + Math.abs(dy);
      cam.x -= dx / cam.k; cam.y -= dy / cam.k; last = { x: e.clientX, y: e.clientY };
      setView();
    }
    function up(e) {
      delete pts[e.pointerId];
      if (!Object.keys(pts).length) { pinch = 0; if (e.type === 'pointerup' && moved < 6 && downNode) openNode(downNode); downNode = null; }
    }
    // 一般的滾輪留給整頁捲動；Ctrl＋滾輪（觸控板雙指縮放也是這個）才縮放星圖
    function wheel(e) { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0025), e.clientX, e.clientY); }
    function key(e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('data-node')) { e.preventDefault(); openNode(e.target.getAttribute('data-node')); } }
    function rs() { setView(); }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('keydown', key);
    window.addEventListener('resize', rs);
    starOff = function () { window.removeEventListener('resize', rs); starOff = function () {}; };
  }
  function openNode(id) {
    if (id === 'core') {
      var st = stats();
      openSheet('<h3 class="cn-sh3">MCP 核心</h3><p class="cn-p">所有工具呼叫都先經過這裡：參數檢查 → 全域權限（「工具權限」）→ 角色等級 → 需要的話等你確認 → 真的呼叫 → 寫進紀錄。</p>' +
        '<dl class="cn-dl"><dt>轉送函式</dt><dd>' + (relay && relay.ok ? '已就緒' : esc((relay && relay.msg) || '檢查中')) + '</dd><dt>已連接服務</dt><dd>' + st.servers + '</dd><dt>可用工具</dt><dd>' + st.tools + '</dd><dt>今日調用</dt><dd>' + st.today + '</dd></dl>', 'MCP 核心');
      return;
    }
    if (id.indexOf('d:') === 0) { openDom(id.slice(2)); return; }
    if (id.indexOf('s:') === 0) openServer(id.slice(2));
  }
  function openDom(k) {
    var d = DOMK[k]; if (!d) return;
    var ss = allServers().filter(function (s) { return domOf(s) === k; });
    var mk = MARKET.filter(function (m) { return m.dom === k && m.kind !== 'link'; });   // 只放連結的那幾個不算「可以接的」
    openSheet('<h3 class="cn-sh3">' + esc(d.z) + '</h3><p class="cn-p">' + esc(d.d) + '</p>' +
      '<h4>你接上的 Server</h4>' + (ss.length ? '<div class="cn-list">' + ss.map(srvRow).join('') + '</div>' : '<p class="cn-empty">這個領域還沒有 Server · 未連接</p>') +
      (k === 'food' ? '<button type="button" class="cn-link" data-a="go" data-p="food">' + svg(IC.bag) + '打開「外賣」：美團外賣與各地官方平台</button>' : '') +
      (mk.length ? '<h4>工具市集裡可以接的</h4><div class="cn-list">' + mk.map(function (m) { return '<button type="button" class="cn-li" data-a="go" data-p="market" data-item="' + m.id + '"><span><b>' + esc(m.n) + '</b><small>' + esc(KIND[m.kind][0]) + '</small></span>' + svg(IC.chev, 'cv') + '</button>'; }).join('') + '</div>' : '') +
      '<div class="cn-acts"><button type="button" class="cn-btn" data-a="add-in" data-dom="' + k + '">' + svg(IC.plus) + '在這個領域加 Server</button></div>', d.z, function (a, el) {
      if (a === 'add-in') { closeSheet(); openForm({ dom: el.getAttribute('data-dom') }); return true; }
    });
  }
  function srvRow(s) {
    var ok = live(s);
    return '<button type="button" class="cn-li" data-a="srv" data-sid="' + esc(s.id) + '"><i class="cn-dot ' + (ok ? 'ok' : s.on ? 'no' : 'off') + '" aria-hidden="true"></i><span><b>' + esc(s.name || maskUrl(s.url)) + '</b><small>' + esc(ok ? (s.tools.length + ' 個工具') : !s.on ? '已停用' : s.err ? s.err : '還沒測連線') + '</small></span>' + svg(IC.chev, 'cv') + '</button>';
  }
  // 一台 Server 的詳情與工具：每個工具屬於哪一項權限、那項現在開了沒
  // 從這台服務實際回傳的工具與參數表執行一次。共用工作流的權限檢查和確認卡，
  // 結果只留在面板中，登入碼不進操作紀錄。
  // 只在本人確認後顯示取碼進度。面板關閉時中止等待，避免舊結果重新跳出。
  function xhsLogin(s, fromPage) {
    var ctl = new AbortController(), started = false;
    var sid = esc(s.id), title = '小紅書掃碼登入';
    function start() {
      started = true;
      openSheet('<h3 class="cn-sh3">' + title + '</h3>' +
        '<p class="cn-p" role="status" id="cn-qr-pending">正在開啟官方登入頁並取得登入碼，請保持電腦上的啟動器開啟。</p>' +
        '<button type="button" class="cn-btn wide ghost" data-a="sheet-x">取消等待</button>',
        title, null, function () { ctl.abort(); });
    }
    function show(r) {
      if (ctl.signal.aborted || S.page !== fromPage || !document.getElementById('cn-qr-pending')) return;
      var qr = r.ok && (r.content || []).find(function (c) {
        return c.type === 'image' && c.mimeType === 'image/png' && typeof c.data === 'string' &&
          c.data.length <= 1048576 && /^iVBORw0KGgo[a-zA-Z0-9+/]+=*$/.test(c.data);
      });
      var signed = !qr && r.ok && /当前已处于登录状态|已登入/.test(r.text || '');
      var retry = '<button type="button" class="cn-btn" data-a="tool" data-sid="' + sid + '" data-tool="get_login_qrcode">重新取得登入碼</button>';
      var status = s.tools.some(function (t) { return t.name === 'check_login_status'; }) ?
        '<button type="button" class="cn-btn ghost" data-a="tool" data-sid="' + sid + '" data-tool="check_login_status">檢查登入狀態</button>' : '';
      var hint = qr ? '請用自己的小紅書或 RedNote App 掃碼。僅有一支手機時，若 App 允許從相簿掃碼，可長按暫存圖片，登入後刪除。否則請在另一台裝置顯示登入碼。不要分享登入碼。' :
        signed ? '服務回報目前已登入。' : '未取得有效的登入碼。';
      var body = '<h3 class="cn-sh3">' + title + '</h3><p class="cn-p">' + hint + '</p>';
      if (qr) {
        body += '<img class="cn-login" alt="請用自己的小紅書或 RedNote App 掃碼" src="data:image/png;base64,' + qr.data + '">';
      } else if (!signed) {
        body += '<p class="cn-output cn-err" role="alert">' + esc(String(r.text || '請核對官方登入頁面。').slice(0, 300)) + '</p>' +
          '<p class="cn-p">如果使用舊版，請先停止服務，<a href="../connect-local/warmth-connect.zip" download>下載新版部署包</a>，解壓後選 3。也可以選 4 在自己的電腦開啟登入視窗。</p>';
      }
      var expires;
      openSheet(body + '<div class="cn-acts">' + (signed ? '' : retry) + status + '</div>' +
        '<button type="button" class="cn-btn wide ghost" data-a="srv" data-sid="' + sid + '">回工具清單</button>',
        title, null, function () { clearTimeout(expires); });
      if (qr) {
        var img = sheetWrap.querySelector('.cn-login');
        function remove(msg) {
          if (!img.isConnected) return;
          img.remove();
          sheetWrap.querySelector('.cn-p').textContent = msg;
        }
        img.onerror = function () { remove('無法顯示登入碼，請重新取得。'); };
        expires = setTimeout(function () { remove('掃碼等待時間已結束。請檢查登入狀態或重新取得登入碼。'); }, 240000);
      }
    }
    return { who: '你', manual: true, signal: ctl.signal, onStart: start, show: show,
      error: function (e) {
        if (!started) toast(e.message || '未執行');
        else show({ ok:false, text:e.message || '無法取得登入碼。' });
      }
    };
  }
  function readerOutput(s, name, data) {
    if (!data) return '';
    var id = M.readerId(s);
    function link(raw, label, host) {
      try {
        var u = new URL(raw);
        if (u.origin === 'https://' + host && !u.username && !u.password)
          return '<a href="' + esc(u.href) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + svg(IC.ext) + '</a>';
      } catch (_) { /* Keep malformed links as plain text. */ }
      return esc(label);
    }
    function row(title, detail, action) {
      return '<div class="cn-item"><div><b>' + title + '</b><p>' + esc(detail) + '</p></div>' + (action || '') + '</div>';
    }
    function page(x) {
      return row(esc(x.title || x.url || '讀取失敗'), x.error || x.url) + (x.content
        ? '<pre class="cn-output">' + esc(x.content) + (x.truncated ? '\n…（已截短）' : '') + '</pre>' : '');
    }
    var html = '';
    if (id === 'mcd') {
      var official = function (url, title) { return link(url,title,'www.mcdonalds.com.cn'); };
      if (name === 'mcd_product' && data.servings) {
        html = official(data.source,data.product) + data.servings.map(function (x) {
          return row(esc(x.serving), x.nutrition.join(' · '));
        }).join('');
      } else if (Array.isArray(data.items)) {
        html = '<p class="cn-note">' + esc(data.notice || data.category + ' · 實際供應以餐廳為準') + '</p>' +
          data.items.map(function (x) {
            var action = name === 'mcd_menu' && x.product ? '<button class="cn-mini" type="button" data-a="mcd-product" data-sid="' +
              esc(s.id) + '" data-code="' + esc(x.product) + '">查餐點</button>' : '';
            return row(official(x.url,x.title), x.published || '', action);
          }).join('');
      }
    } else if (id === 'fetcher') {
      html = Array.isArray(data.results) ? data.results.map(page).join('') : page(data);
    } else if (id === 'bili') {
      if (Array.isArray(data.items)) html = data.items.map(function (x) {
        return x.bvid ? row(link(x.url,x.title,'www.bilibili.com'), x.author + ' · ' + x.bvid + ' · aid ' + x.aid)
          : row(esc(x.text), (x.likes || 0) + ' 個讚');
      }).join('') || '<p class="cn-note">沒有符合的結果</p>';
      else if (data.bvid) html = row(link(data.url,data.title,'www.bilibili.com'), data.author + ' · aid ' + data.aid) + '<p class="cn-p">' + esc(data.description) + '</p>';
      else if (typeof data.content === 'string') html = '<pre class="cn-output">' + esc(data.content) + (data.truncated ? '\n…（已截短）' : '') + '</pre>';
    }
    return html && '<div class="cn-reading">' + html + '</div>';
  }
  var readerLabels = {
    address:'地址', city:'城市', query:'地點或關鍵字', region:'地區', location:'經緯度（緯度,經度）', origin:'起點', destination:'終點',
    tag:'分類', model:'模式', language:'語言', radius:'範圍（公尺）', is_chinese_mainland:'中國大陸境內', district_id:'行政區代碼',
    category:'餐點分類（預設漢堡）', product:'餐點代號', limit:'公告則數（預設 8）',
    url:'網址', urls:'網址（每行一個，最多 3 個）', maxLength:'最多字數（預設 6,000）', extractContent:'優先擷取正文',
    keyword:'關鍵字', page:'頁碼', page_size:'每頁筆數', order_type:'排序', time_start:'起始日期', time_end:'結束日期',
    bvid:'影片 BV 號', p:'分段編號', format:'字幕格式', oid:'資源編號（影片填 aid）', type:'資源類型', page_index:'頁碼', order:'排序'
  };
  var readerChoices = {
    walking:'步行', transit:'大眾運輸', riding:'騎行', driving:'駕車', totalrank:'綜合', click:'播放量', pubdate:'發布時間', dm:'彈幕量', stow:'收藏量', scores:'評分',
    video:'影片', article:'專欄', dynamic:'動態', audio:'音訊', time:'時間', like:'讚數', true:'是', false:'否'
  };
  function openTool(sid, name, product) {
    var s = M.server(sid), fromPage = S.page;
    var tool = s && (s.tools || []).find(function (t) { return t.name === name; });
    if (!tool || !live(s)) { toast('請先測連線'); return; }
    var schema = tool.schema || {}, props = schema.properties || {}, keys = Object.keys(props);
    var required = Array.isArray(schema.required) ? schema.required : [];
    var type = function (p) { return p.type || (p.anyOf && p.anyOf[0] && p.anyOf[0].type) || 'string'; };
    var title = tool.title || tool.name, reader = M.readerId(s);
    var fields = keys.map(function (k, i) {
      var p = props[k] || {}, ty = type(p), req = required.indexOf(k) >= 0;
      var desc = String(p.description || '').slice(0, 160);
      var attr = ' data-field="' + i + '" autocomplete="off"' + (req ? ' required' : '');
      var map = M.baidu.is(s);
      if ((reader && /^(urls?|bvid)$/.test(k)) || map) attr += ' autocapitalize="off" autocorrect="off" spellcheck="false"';
      var choices = ((reader || map) && ty === 'boolean') || (map && k === 'is_chinese_mainland') ? ['true','false'] :
        map && name === 'map_directions' && k === 'model' ? ['walking','transit','riding','driving'] : p.enum;
      var input = Array.isArray(choices) ? '<select' + attr + '><option value="">' + ((reader || map) && !req ? '使用預設值' : '請選擇') + '</option>' +
        choices.map(function (v) { return '<option value="' + esc(v) + '">' + esc((reader || map) && Object.hasOwn(readerChoices,v) ? readerChoices[v] : v) + '</option>'; }).join('') + '</select>' :
        reader && k === 'url' ? '<input' + attr + ' type="url" inputmode="url" placeholder="https://example.com/">' :
        reader && k === 'urls' ? '<textarea' + attr + ' rows="4" placeholder="https://example.com/"></textarea>' :
        map && (ty === 'integer' || ty === 'number') ? '<input' + attr + ' type="number" step="' + (ty === 'integer' ? '1' : 'any') + '" inputmode="' + (ty === 'integer' ? 'numeric' : 'decimal') + '">' :
        reader && ty === 'integer' ? '<input' + attr + ' type="number" inputmode="numeric" min="' + esc(p.minimum) + '" max="' + esc(p.maximum) + '">' :
        '<input' + attr + ' placeholder="' + esc(ty === 'array' ? 'JSON 陣列，例如 ["a", "b"]' : ty === 'object' ? 'JSON 物件' : ty === 'boolean' ? 'true / false' : ty === 'string' ? '' : ty) + '">';
      return '<label>' + esc((reader || map) && Object.hasOwn(readerLabels,k) ? readerLabels[k] : k) + (req ? ' · 必填' : '') + input + (desc ? '<small>' + esc(desc) + '</small>' : '') + '</label>';
    }).join('');
    openSheet('<h3 class="cn-sh3">' + esc(title) + '</h3><p class="cn-p">' + esc(tool.desc || s.name) + '</p>' +
      '<form id="cn-tool-form" class="cn-form" autocomplete="off">' + fields +
      '<div class="cn-acts"><button type="button" class="cn-btn ghost" data-a="srv" data-sid="' + esc(sid) + '">回工具清單</button>' +
      '<button type="submit" class="cn-btn">' + (name === 'douyin_browser_login' ? '開啟電腦登入頁' : name === 'get_login_qrcode' ? '取得登入碼' : '執行一次') + '</button></div></form>', title);
    var form = document.getElementById('cn-tool-form');
    form.onsubmit = function (ev) {
      ev.preventDefault();
      var args = Object.create(null);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i], input = form.querySelector('[data-field="' + i + '"]'), value = input.value.trim();
        if (!value && required.indexOf(k) < 0) continue;
        var ty = type(props[k] || {});
        try {
          if (!value) throw new Error();
          var v = reader && k === 'urls' ? value.split(/\r?\n/).map(function (line) {return line.trim();}).filter(Boolean) :
            ty === 'string' ? value : JSON.parse(value);
          if (ty === 'array' ? !Array.isArray(v) : ty === 'integer' ? !Number.isInteger(v) : ty === 'object' ? (!v || Array.isArray(v) || typeof v !== 'object') : typeof v !== ty) throw new Error();
          args[k] = v;
        } catch (e) { toast('請檢查 ' + k + ' 的格式（' + ty + '）'); input.focus(); return; }
      }
      var button = form.querySelector('[type=submit]');
      if (button.disabled) return;
      button.disabled = true;
      button.textContent = '執行中…';
      if (name === 'get_login_qrcode' && (s.marketId === 'xiaohongshu' || /^http:\/\/(localhost|127\.0\.0\.1):8807\/mcp\/?$/.test(s.url))) {
        var login = xhsLogin(s, fromPage);
        exec(sid, name, args, login).then(login.show, login.error);
        return;
      }
      exec(sid, name, args, { who: '你', manual: true }).then(function (r) {
        if ((!form.isConnected && sheetOpen()) || S.page !== fromPage || (M.readerId(s) && (!form.isConnected || !sheetOpen()))) return;
        var text = r.text || (r.structured && JSON.stringify(r.structured, null, 2)) || '';
        var qr = name === 'get_login_qrcode' && r.ok && (r.content || []).find(function (item) {
          return item.type === 'image' && item.mimeType === 'image/png' && /^[a-zA-Z0-9+/]+=*$/.test(item.data);
        });
        openSheet('<h3 class="cn-sh3">' + esc(title) + '</h3>' +
          (qr ? '<img class="cn-login" alt="請用對應的 App 掃碼登入" src="data:image/png;base64,' + qr.data + '">' : '') +
          ((r.ok && readerOutput(s, name, r.structured)) ||
            '<pre class="cn-output' + (r.ok ? '' : ' cn-err') + '">' + esc(text.slice(0, 50000) || (qr ? '請用對應的 App 掃碼登入' : '服務沒有傳回文字')) + '</pre>') +
          (M.readerId(s) ? '<button type="button" class="cn-btn wide ghost" data-a="tool" data-sid="' + esc(sid) + '" data-tool="' + esc(name) + '">再查一次</button>' : '') +
          '<button class="cn-btn wide" type="button" data-a="srv" data-sid="' + esc(sid) + '">回工具清單</button>', title);
      }, function (e) {
        button.disabled = false; button.textContent = '執行一次';
        toast(e.message || '執行失敗');
      });
    };
    if (product && name === 'mcd_product' && M.readerId(s) === 'mcd' && keys.includes('product')) {
      form.querySelector('[data-field="' + keys.indexOf('product') + '"]').value = product;
      form.requestSubmit();
    }
  }

  function openServer(id) {
    var s = anyServer(id); if (!s) return;
    var tools = s.tools || [], p = M.perms(), reader = M.readerId(s);
    if (M.baidu.is(s) || s.marketId === 'xiaohongshu') {
      const first = M.baidu.is(s) ? ['map_search_places','map_directions','map_weather'] : ['get_login_qrcode','check_login_status','search_feeds'];
      const rank = t => first.includes(t.name) ? first.indexOf(t.name) : first.length;
      tools = tools.slice().sort((a,b) => rank(a) - rank(b));
    }
    if (reader === 'mcd') tools = tools.slice().sort(function (a,b) {return Number(b.name === 'mcd_menu') - Number(a.name === 'mcd_menu');});
    openSheet('<small class="cn-k">' + (reader ? '餘溫雲端 · 公開查詢' : esc(trName(s.transport)) + (s.builtin ? '' : ' · ' + esc(s.via === 'direct' ? '瀏覽器直連' : '經轉送函式'))) + '</small><h3 class="cn-sh3">' + esc(s.name || 'MCP Server') + '</h3>' +
      (s.desc ? '<p class="cn-p">' + esc(s.desc) + '</p>' : '') +
      (reader ? '' : '<dl class="cn-dl"><dt>網址</dt><dd class="mono">' + esc(maskUrl(s.url) || '—') + '</dd><dt>狀態</dt><dd>' + esc(!s.on ? '已停用' : s.err ? '錯誤' : isRest(s) ? '設定好了，能不能連要試了才知道' : tools.length ? M.baidu.is(s) ? '已取得工具清單，AK 權限以實際查詢為準' : '已連接' : '未連接') + '</dd>' +
      (s.info && s.info.name ? '<dt>Server</dt><dd>' + esc(s.info.name + ' ' + (s.info.version || '')) + '</dd><dt>協定</dt><dd class="mono">' + esc(s.info.proto || '') + '</dd>' : '') + '</dl>') +
      (s.err ? '<p class="cn-err">' + esc(s.err) + '</p>' : '') +
      '<h4>工具（' + tools.length + '）</h4>' + (reader ? '<p class="cn-note">' + (!s.on ? '已停用' : '依照你的工具與角色權限使用。') + '</p>' : '<p class="cn-note">餘溫照工具的名字、說明和它自己標的提示，判斷每個工具屬於哪一項權限。看不懂的一律當成要你確認的那一類。</p>') +
      (tools.length ? tools.map(function (x) {
        var douyinLogin = x.name === 'get_login_qrcode' && (s.marketId === 'dy2' || /:8798\/mcp/.test(s.url || ''));
        var on = s.mem ? s.on : p[x.need], always = s.mem ? false : M.ALWAYS[x.need] || sensitive(x) || userOnly(x) || moderate(x), fx = s.mem ? [] : M.fixedArgs ? M.fixedArgs(x, {}) : [];
        return '<div class="cn-tool' + (on ? '' : ' off') + '"><b>' + esc(x.title || x.name) + '</b>' + (x.title && x.title !== x.name ? '<code>' + esc(x.name) + '</code>' : '') +
          (douyinLogin ? '<p>在電腦的抖音專案資料夾執行 <code>uv run login.py</code>，用抖音 App 掃描瀏覽器中的登入碼。此工具的終端機登入碼無法在餘溫內顯示。</p>' :
            x.desc ? '<p>' + esc(String(x.desc).slice(0, 160)) + '</p>' : '') +
          (fx.length ? '<p class="cn-fix">固定參數：' + fx.map(function (f) { return '<code>' + esc(f.k + '=' + JSON.stringify(f.v)) + '</code>'; }).join(' ') + '（' + esc(fx[0].why) + '）</p>' : '') +
          '<i class="cn-tag ' + (on ? (always ? 'wait' : 'ok') : 'no') + '">' + esc(needName(x)) + (on ? (always ? '・每次確認' : '') : '・未開放') + '</i>' + (userOnly(x) ? '<i class="cn-tag no">只有你能用</i>' : '') +
          (!douyinLogin && !s.builtin && live(s) && on ? '<button type="button" class="cn-mini" data-a="tool" data-sid="' + esc(s.id) + '" data-tool="' + esc(x.name) + '">' +
            esc(x.name === 'douyin_browser_login' ? '抖音掃碼登入' : x.name === 'get_login_qrcode' ? '顯示登入碼' : '使用工具') + '</button>' : '') + '</div>';
      }).join('') : '<p class="cn-empty">還沒探索到工具。按「測連線」再試一次。</p>') +
      (s.mem ? '<p class="cn-note">這是餘溫內建的本機服務，不經過任何伺服器，也不看「工具權限」（那是給外部服務的）：只看這個開關和每位角色的等級。</p><div class="cn-acts"><button type="button" class="cn-btn ghost" data-a="go" data-p="roles">' + svg(IC.key) + '角色權限</button><button type="button" class="cn-btn" data-a="mem-tog">' + (s.on ? '關掉餘溫記憶' : '打開餘溫記憶') + '</button></div>' :
       M.baidu.is(s) ? '<div class="cn-acts"><button class="cn-btn ghost" data-a="mobile-tool" data-id="baidu" data-sid="' + esc(s.id) + '">更換 AK</button><button class="cn-btn ghost" data-a="go" data-p="mcp">管理連線</button></div>' :
       M.didi.is(s) ? '<div class="cn-acts"><button class="cn-btn ghost" type="button" data-a="didi-key" data-sid="' + esc(s.id) + '">更換 Key</button><button class="cn-btn ghost" type="button" data-a="go" data-p="mcp">管理連線</button></div>' :
       reader ? '<div class="cn-acts"><button class="cn-btn ghost" type="button" data-a="go" data-p="perm">工具權限</button><button class="cn-btn ghost" type="button" data-a="go" data-p="mcp">管理連線</button></div>' :
       s.builtin ? '<p class="cn-note">這是餘溫自己的後端服務，不能編輯；部署 supabase/functions/' + esc(s.url.split('：')[1] || '') + ' 之後就會亮起來。</p>' : '<div class="cn-acts"><button type="button" class="cn-btn ghost" data-a="go" data-p="perm">' + svg(IC.shield) + '工具權限</button><button type="button" class="cn-btn" data-a="srv-edit" data-sid="' + esc(s.id) + '">' + svg(IC.edit) + (isRest(s) ? '管理工具' : '編輯／測試') + '</button></div>'), s.name || 'MCP Server');
  }

  /* ---------- 底部面板（手機）／置中的卡片（平板、電腦） ---------- */
  var sheetFn = null, sheetCancel = null, sheetFrom = null, sheetT = 0;
  // The OS shell already sizes embedded apps to the keyboard. Standalone Safari
  // moves the visual viewport instead, leaving the layout viewport unchanged.
  var vv = window === window.top && window.visualViewport, sheetFrame = 0;
  function fitSheet() {
    if (!vv || !sheetOpen() || sheetFrame) return;
    sheetFrame = requestAnimationFrame(function () {
      sheetFrame = 0;
      if (!sheetOpen()) return;
      var zoom = Math.abs(vv.scale - 1) > 0.01;
      sheetWrap.style.top = (zoom ? 0 : Math.max(0,vv.offsetTop)) + 'px';
      sheetWrap.style.bottom = (zoom ? 0 : Math.max(0,root.clientHeight - vv.height - vv.offsetTop)) + 'px';
      var el = document.activeElement;
      if (!zoom && sheetWrap.contains(el) && el.matches('input,textarea,select')) el.scrollIntoView({block:'nearest'});
    });
  }
  if (vv) {
    vv.addEventListener('resize',fitSheet);
    vv.addEventListener('scroll',fitSheet,{passive:true});
  }
  function sheetOpen() { return !sheetWrap.hidden && !sheetWrap.classList.contains('out'); }
  function openSheet(html, label, fn, onCancel) {
    clearTimeout(sheetT);
    if (sheetWrap.hidden) sheetFrom = document.activeElement;
    // 換成另一張面板：上一張如果還在等你回答（例如確認），當成「不要」
    if (sheetCancel) { var c0 = sheetCancel; sheetCancel = null; c0(); }
    sheetFn = fn || null; sheetCancel = onCancel || null;
    sheetWrap.hidden = false; sheetWrap.classList.remove('out');
    fitSheet();
    sheetWrap.innerHTML = '<div class="cn-dim" data-a="sheet-x"></div><div class="cn-sheet" role="dialog" aria-modal="true" aria-label="' + esc(label || '') + '">' +
      '<button type="button" class="cn-ic sm cn-shx" data-a="sheet-x" aria-label="關閉">' + svg(IC.x) + '</button>' + html + '</div>';
    var f = sheetWrap.querySelector('[data-first]') || sheetWrap.querySelector('.cn-sheet button:not(.cn-shx), .cn-sheet input, .cn-sheet a');
    if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  function closeSheet(cancel) {
    if (!sheetOpen()) return;
    var c = sheetCancel; sheetFn = null; sheetCancel = null;
    sheetWrap.classList.add('out');
    sheetT = setTimeout(function () { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; sheetWrap.classList.remove('out'); if (sheetFrom && sheetFrom.isConnected) try { sheetFrom.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 220);
    if (cancel && c) c();
  }
  root.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && sheetOpen()) { e.preventDefault(); closeSheet(true); }
  });

  /* ---------- 側欄（平板／電腦）與頂欄 ---------- */
  function side() {
    var bd = badges(), p = S.page, r = relay;
    var h = '<div class="cn-brand"><b>萬物互聯</b><small>MCP 工作台</small></div>' +
      '<p class="cn-sst ' + (!r ? 'wait' : r.ok ? 'ok' : 'no') + '"><i aria-hidden="true"></i>' + (!r ? '正在檢查轉送' : r.ok ? 'MCP 轉送已就緒' : 'MCP 轉送還沒接上') + '</p><div class="cn-nav">';
    h += '<button type="button" class="cn-ni' + (p ? '' : ' on') + '"' + (p ? '' : ' aria-current="page"') + ' data-a="go" data-p="">' + svg(IC.core) + '<span>總覽</span></button>';
    GROUPS.forEach(function (g) {
      h += '<small class="cn-ng">' + esc(g[0]) + '</small>';
      g[1].forEach(function (k) {
        h += '<button type="button" class="cn-ni' + (p === k ? ' on' : '') + '"' + (p === k ? ' aria-current="page"' : '') + ' data-a="go" data-p="' + k + '">' + svg(IC[SEC[k].ic]) +
          '<span>' + esc(SEC[k].n) + '</span>' + (bd[k] ? '<i class="cn-badge' + (k === 'task' && bd.pend ? ' hot' : '') + '">' + esc(bd[k]) + '</i>' : '') + '</button>';
      });
    });
    return h + '</div><p class="cn-sfoot">餘溫不會去繞過平台的登入驗證、年齡限制或存取限制。</p>';
  }
  function relayChip() {
    if (!chipEl) return;
    chipEl.hidden = S.page === 'qq';
    var r = relay, t = !r ? '檢查中' : r.ok ? '轉送就緒' : '轉送未接';
    chipEl.className = 'cn-rl ' + (!r ? 'wait' : r.ok ? 'ok' : 'no');
    chipEl.lastChild.textContent = t;
    chipEl.setAttribute('aria-label', 'MCP 轉送：' + (!r ? '檢查中' : r.ok ? '已就緒' : r.msg));
    chipEl.title = !r ? '' : r.ok ? 'Supabase「mcp」轉送函式可以用' : r.msg;
  }

  /* ---------- 畫 ---------- */
  // keep：原地更新（開關、等級、搜尋），不捲回頂端、不重播進場
  function paint(keep) {
    var y = keep ? view.scrollTop : 0, p = S.page, f = RENDER[p] || RENDER[''];
    starOff();
    view.innerHTML = '<div class="cn-wrap ' + (p ? 'sub cn-p-' + p : 'cn-p-home') + (keep ? ' still' : '') + '">' + f() + '</div>';
    view.scrollTop = y;
    sideEl.innerHTML = side();
    ttlEl.textContent = p ? SEC[p].n : '萬物互聯';
    subEl.textContent = p ? '萬物互聯' : 'MCP 工作台';
    root.classList.toggle('sub', !!p);
    relayChip();
    if (!p) mountStar();
    if (p === 'mcp') { formSync(); if (rest) rest.mounted(); }
  }
  // 資料在背後變了（轉送檢查完、內建服務探測完、別的分頁改了 Server）：正在填表單時只更新側欄，不把你打到一半的字洗掉
  function soft() {
    if ((S.page === 'mcp' && S.editing) || sheetOpen() || (S.page === 'mobile' && refreshMobilePanels())) {
      sideEl.innerHTML = side(); relayChip(); return;
    }
    var a = document.activeElement;
    if (a && a.id === 'cnq') return;
    paint(true);
  }
  function dismissLogin() {
    if (sheetOpen() && sheetWrap.querySelector('#cn-qr-pending, .cn-login')) closeSheet(true);
  }
  window.addEventListener('pagehide', dismissLogin);
  function go(p, item) {
    dismissLogin();
    if(destination(p)){W.go(destination(p));return;}
    var n = norm(p);
    var same = S.page === n.p;
    S.page = n.p;
    try { history.replaceState(history.state, '', location.pathname + location.search + (n.p ? '#' + n.p + (item ? '/' + encodeURIComponent(item) : '') : '')); } catch (e) { /* 略過 */ }
    paint(same);
    if (item) openItem(n.p, item);
  }
  // 深一層的網址：#mcp/<id>、#market/<id>、#hub/<服務名>
  function openItem(p, item) {
    if (!item) return;
    if (p === 'mcp' && anyServer(item)) { openServer(item); return; }
    if (p === 'hub') { svcSheet('', item); return; }
    if (p === 'roles') { S.cid = item; paint(true); return; }   // 從聊天室資料卡的「TA 能用的工具」過來：直接選好那位角色
    if (p === 'food') { if (regionOf(item)) { setRegion(item); paint(true); } return; }
    if (p === 'market') {
      if (item === 'meituan') item = 'mt';
      var el = document.getElementById('mk-' + item);
      if (!el && (S.cat !== 'all' || S.q)) { S.cat = 'all'; S.q = ''; paint(true); el = document.getElementById('mk-' + item); }
      if (el) { try { el.scrollIntoView({ block: 'center' }); } catch (e) { el.scrollIntoView(); } el.classList.add('hl'); setTimeout(function () { el.classList.remove('hl'); }, 1600); }
    }
  }
  window.addEventListener('hashchange', function () {
    var n = norm(location.hash);
    if(destination(n.p)){location.replace(destination(n.p));return;}
    var hc = n.p ? '#' + n.p + (n.item ? '/' + encodeURIComponent(n.item) : '') : '';
    if (hc !== location.hash) try { history.replaceState(history.state, '', location.pathname + location.search + hc); } catch (e) { /* 略過 */ }
    if (n.p !== S.page) { S.page = n.p; paint(); }
    if (n.item) openItem(n.p, n.item);
  });

  /* ---------- 點擊 ---------- */
  root.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-a],[data-wmc]') : null;
    if (!el || !root.contains(el)) return;
    var a = el.getAttribute('data-a') || el.getAttribute('data-wmc');
    if (sheetWrap.contains(el)) {
      if (a === 'sheet-x') { closeSheet(true); return; }
      if (sheetFn && sheetFn(a, el)) return;
    }
    act(a, el);
  });
  function act(a, el) {
    var id = el.getAttribute('data-id'), sid = el.getAttribute('data-sid');
    if (a === 'back') {
      if (S.page === 'mcp' && S.editing) { S.editing = null; S.tested = null; paint(true); return; }
      if (S.page && !wideUI()) { go(''); return; }
      W.back(); return;
    }
    if (a === 'go') {
      closeSheet();
      if (el.getAttribute('data-add') === '1') { openForm({}); return; }
      if (el.getAttribute('data-item') && el.getAttribute('data-p') === 'market') { S.cat = 'all'; S.q = ''; }
      go(el.getAttribute('data-p') || '', el.getAttribute('data-item') || '');
      return;
    }
    if (a === 'recheck') { relay = null; relayChip(); soft(); M.ready(true).then(function (r) { relay = r; soft(); toast(r.ok ? '轉送已就緒' : r.msg); }); return; }
    if (a === 'app') { closeSheet(); W.go(el.getAttribute('data-p')); return; }
    if (a === 'go-page') { var own = MARKET.find(function (x) { return x.id === el.dataset.id; }); if (own && own.page) W.go(own.page); return; }
    if (a === 'go-phone') { W.go('PhoneAgent.html'); return; }
    if (a === 'svc') { svcSheet(el.getAttribute('data-k'), el.getAttribute('data-n')); return; }
    if (a === 'rg') { setRegion(el.getAttribute('data-rg')); paint(true); return; }
    if (a === 'ext') { extSheet(el.getAttribute('data-u'), el.getAttribute('data-n')); return; }
    if (a === 'svc-add') { closeSheet(); var mk = el.getAttribute('data-mk'); if (mk === 'qq-bot') go('qq'); else if (mk) mkAdd(mk); else openForm({ name: el.getAttribute('data-n') || '' }); return; }
    if (a === 'zin') { zoomAt(1.3); return; }
    if (a === 'zout') { zoomAt(1 / 1.3); return; }
    if (a === 'zfit') { fitCam(); return; }
    if (a === 'dom') { openDom(el.getAttribute('data-dom')); return; }
    if (a === 'cat') { S.cat = el.getAttribute('data-cat'); paint(true); return; }
    if (a === 'fav') { var fid = el.getAttribute('data-fav'), fv = favs(), i = fv.indexOf(fid); if (i >= 0) fv.splice(i, 1); else fv.push(fid); lsSet(FK, fv); paint(true); return; }
    if (a === 'mobile-tool' || a === 'mobile-bridge') return mobile.begin(id, a === 'mobile-bridge', sid);
    if (a === 'didi' || a === 'didi-key') { didi.begin(sid, a === 'didi-key'); return; }
    if (a === 'reader') { activateReader(id, el); return; }
    if (a === 'mk-add') { mkAdd(id); return; }
    if (a === 'srv') { openServer(sid); return; }
    if (a === 'mcd-product') { openTool(sid,'mcd_product',el.getAttribute('data-code')); return; }
    if (a === 'tool') { openTool(sid, el.getAttribute('data-tool')); return; }
    if (a === 'qq-mcp') {
      openForm({ name: 'QQ Bot', desc: 'QQ 機器人雙向通訊服務', dom: 'chat', transport: 'http', via: 'relay', url: qqEndpoint, authType: 'bearer', ms: 60, memSrc: false, memWrite: false });
      return;
    }
    if (a === 'qq-local') {
      var local = MARKET.find(function (m) { return m.id === 'qq-bot'; });
      openForm(Object.assign({ marketId: local.id }, local.preset)); return;
    }
    if(a==='next-tool'||a==='prev-tool'){toolPage=Math.max(0,toolPage+(a==='next-tool'?1:-1));paint();return;}
    if(a==='mcp-stop'){if(M.stop(!M.stopped())===false){paint(true);return storageError();}paint(true);toast(M.stopped()?'已停用裝置 MCP':'裝置 MCP 已恢復');return;}
    if(a==='config-import'){importServers();return;}
    if(a==='config-export'){exportServers();return;}
    if(a==='vault-upgrade'){
      var rows=M.servers().filter(function(s){return !s.vaultRef&&M.needsVault(s);});
      if(!rows.length){toast('沒有需要轉移的舊憑證');return;}
      el.disabled=true;
      rows.reduce(function(p,s){return p.then(function(){return M.saveSecure(s);});},Promise.resolve()).then(function(){paint(true);toast('已加密 '+rows.length+' 台服務的憑證');},function(){el.disabled=false;toast('部分憑證無法加密，請檢查儲存空間');});
      return;
    }
    if (rest && rest.act(a, el)) return;
    if (a === 'srv-new') { openForm({}); return; }
    if (['srv-tog','srv-edit','srv-del','srv-qtest'].includes(a)&&M.server(sid)?.locked){toast('請使用原帳號及裝置解鎖。也可以另外新增服務。');return;}
    if (a === 'srv-edit' && isRest(M.server(sid))) { closeSheet(); go('mcp'); return; }
    if (a === 'srv-edit') { if (M.baidu.is(M.server(sid))) return mobile.begin('baidu',false,sid); if (M.didi.is(M.server(sid))) return didi.begin(sid,true); closeSheet(); openForm(M.server(sid)); return; }
    if (a === 'srv-cancel') { S.editing = null; S.tested = null; paint(true); return; }
    if (a === 'srv-qtest') { quickTest(sid, el); return; }
    if (a === 'mem-tog') {
      var mon = !M.MEM.on(); if (!M.MEM.setOn(mon)) { paint(true); return storageError(); }
      M.log({ kind: 'server', sid: M.MEM.id, ok: true, note: (mon ? '啟用' : '停用') + '「餘溫記憶」' });
      if (sheetOpen()) closeSheet();
      paint(true); toast(mon ? '餘溫記憶開了：TA 在聊天裡可以翻記憶、記下來' : '餘溫記憶關了：TA 在聊天裡不會用它');
      return;
    }
    if (a === 'old-import') {
      if (el.disabled) return;
      el.disabled=true;
      var pending=(olds || []).slice(), got=[];
      pending.reduce(function(p,o){return p.then(async function(){
        var s=await M.saveSecure({name:o.name,url:o.url,desc:'從舊版帶過來',transport:'http',via:'relay',ms:30,
          authType:o.token?'bearer':'none',auth:'',on:o.enabled,tools:[],
          err:o.token?'舊版的 Token 帶不過來：按「編輯」重填一次再測連線':''});
        got.push(s);
      });},Promise.resolve()).then(function(){
        M.log({kind:'server',ok:true,note:'從舊版帶過來 '+got.length+' 台'});
        olds=[];paint(true);toast('帶過來 '+got.length+' 台，記得測連線'+(got.some(x=>x.err)?'、重填 Token':''));
      },function(){
        olds=pending.slice(got.length);paint(true);storageError();
      }).finally(function(){el.disabled=false;});
      return;
    }
    if (a === 'srv-tog') {
      var st = M.server(sid); if (!st) return;
      st.on = !st.on; if (!M.putServer(st)) { paint(true); return storageError(); }
      M.log({ kind: 'server', sid: st.id, ok: true, note: (st.on ? '啟用' : '停用') + '「' + (st.name || maskUrl(st.url)) + '」' });
      paint(true); toast(st.on ? '已啟用' : '已停用');
      return;
    }
    if (a === 'srv-del') {
      var sd = M.server(sid); if (!sd) return;
      openSheet('<h3 class="cn-sh3">刪除「' + esc(sd.name || 'Server') + '」？</h3><p class="cn-p">會一起刪掉這台裝置上存的 Token 與探索到的工具，用到它的工作流步驟會變成「未連接」。</p><div class="cn-acts"><button type="button" class="cn-btn ghost" data-a="sheet-x">取消</button><button type="button" class="cn-btn danger" data-a="yes">刪除</button></div>', '刪除 Server', function (x) {
        if (x === 'yes') { if (!M.delServer(sd.id)) { paint(true); return storageError(); } M.log({ kind: 'server', sid: sd.id, ok: true, note: '刪除了「' + (sd.name || maskUrl(sd.url)) + '」' }); closeSheet(); paint(true); toast('已刪除'); return true; }
      });
      return;
    }
    if (a === 'tok-eye') { var inp = el.parentNode.querySelector('input'); inp.type = inp.type === 'password' ? 'text' : 'password'; return; }
    if (a === 'srv-test') { var s1 = formRead(); if (s1 && luckinHost(s1)) testUI(s1); return; }
    if (a === 'srv-save') {
      var s2 = formRead(); if (!s2) return;
      if (!s2.name) { toast('先填名字'); return; }
      if (!luckinHost(s2)) return;
      if (s2.transport !== 'stdio') {
        var u = null; try { u = new URL(s2.url); } catch (er) { u = null; }
        if (!u || u.username || u.password || !(u.protocol==="https:" || (s2.via==="direct" && u.protocol==="http:" && /^(localhost|127\.0\.0\.1)$/.test(u.hostname)))) { toast('填一個 https:// 開頭的網址'); return; }
      }
      var missing = M.credentialError(s2); if (missing) { toast(missing); return; }
      var fresh = !!(S.tested && S.tested.url === s2.url && S.tested.via === s2.via && S.tested.auth === s2.auth&&S.tested.authType===s2.authType&&S.tested.protocol===s2.protocol&&S.tested.transport===s2.transport);
      var isNew = !s2.id;
      if (isNew && M.servers().length >= 40) return toast('最多可儲存 40 台伺服器。請先整理已有的連線。');
      el.disabled=true;
      M.saveSecure(s2).then(function(){
      S.editing = null; S.tested = null;
      M.log({ kind: 'server', sid: s2.id, ok: true, note: (isNew ? '新增了「' : '改了「') + s2.name + '」' });
      paint(true); toast('已儲存');
      if (!fresh && s2.on && s2.transport !== 'stdio') quickTest(s2.id, null);
      }).catch(function(e){el.disabled=false;toast(e.message||'儲存失敗');});
      return;
    }
    if (a === 'perm') {
      var k = el.getAttribute('data-k'), now = el.getAttribute('aria-checked') === 'true';
      if (!M.setPerm(k, !now)) { paint(true); return storageError(); }
      var pn = M.PERMS.filter(function (x) { return x.k === k; })[0];
      M.log({ kind: 'perm', need: k, ok: true, note: (!now ? '開放' : '關閉') + '「' + (pn ? pn.n : k) + '」' });
      paint(true);
      if (!now && M.ALWAYS[k]) toast('開放了，但每次執行前還是會問你一次');
      return;
    }
    if (a === 'cid') { S.cid = el.getAttribute('data-cid'); paint(true); return; }
    if (a === 'lv') {
      var sv = anyServer(sid); if (!sv) return;
      var tool = (sv.tools || []).filter(function (x) { return x.name === el.getAttribute('data-tool'); })[0]; if (!tool) return;
      if (!setLevel(S.cid, sv.id, tool, +el.getAttribute('data-lv'))) storageError();
      paint(true); return;
    }
    if (a === 'flow-new') { flowEditor(null); return; }
    if (a === 'flow-edit') { flowEditor(flows().filter(function (x) { return x.id === id; })[0]); return; }
    if (a === 'flow-tog') {
      var all = flows(); all.forEach(function (x) { if (x.id === id) { x.on = !x.on; x.scheduledAt = Date.now(); } });
      if (!saveFlows(all)) return storageError();
      paint(true); return;
    }
    if (a === 'flow-run') { runFlow(id); return; }
    if (a === 'run-cancel') { if (S.flowRun) { S.flowRun.cancelled = true; S.flowRun.controller?.abort(); S.flowRun.err = '你取消了；已經送出的那一步無法收回，後面的不會再執行'; paint(true); } return; }
    if (a === 'run-clear') { S.flowRun = null; paint(true); return; }
    if (a === 'cleartask') { if (!M.clearTasks()) return storageError(); paint(true); return; }
    if (a === 'log-clear') { lsSet(CK, []); M.clearLogs(); paint(true); return; }
    if (a === 'nojob') { if (!M.upTask(id, { state: 'cancelled' })) return storageError(); M.log({ kind: 'cancel', ok: false, note: '你取消了' }); paint(true); return; }
    if (a === 'okjob') {
      var t = M.tasks().filter(function (x) { return x.id === id; })[0];
      if (!t || t.state !== 'confirm') return;
      if (!M.upTask(t.id, { state: 'running' })) return storageError();
      paint(true);
      // The queue only shows a summary. Show the current server, role and
      // arguments in the same confirmation sheet used for an immediate call.
      exec(t.sid, t.tool, t.args, { cid:t.cid || '', who: '任務', review:true }).then(function (r) {
        M.upTask(t.id, { state: r.ok ? 'done' : 'failed', result: String(r.text || '').slice(0, 2000) });
        toast(r.ok ? '做完了' : '對方回報失敗'); paint(true);
      }, function (er) {
        M.upTask(t.id, { state: 'failed', result: (er && er.message) || '沒做成' });
        toast((er && er.message) || '沒做成'); paint(true);
      });
      return;
    }
  }
  root.addEventListener('input', function (e) {
    if (e.target.id === 'toolquery'){toolQuery=e.target.value;toolPage=0;document.getElementById('toolresults').innerHTML=explorerResults();return;}
    if (e.target.id === 'cnq') {
      S.q = e.target.value; var pos = e.target.selectionStart;
      paint(true);
      var q = document.getElementById('cnq'); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (er) { /* 略過 */ } }
      return;
    }
    if (e.target.closest && e.target.closest('#cnsf')) formSync();
    if (rest && e.target.closest && e.target.closest('#cnrf')) rest.sync();
  });
  root.addEventListener('change', function (e) { if (e.target.closest && e.target.closest('#cnsf')) formSync(); if (rest && e.target.closest && e.target.closest('#cnrf')) rest.sync(); });
  // 別的畫面（或別的分頁）改了 Server、權限：這頁跟著更新
  window.addEventListener('storage', function (e) {
    if (!e.key) return;
    var vault = window.WMCPVault;
    var key = vault && vault.logicalKey ? vault.logicalKey(e.key) : e.key;
    if (key && /^warmth\.(connect|mcp)\./.test(key)) soft();
  });

  /* ---------- 開始 ---------- */
  if (C && !document.getElementById('wmc-css')) { var stl = document.createElement('style'); stl.id = 'wmc-css'; stl.textContent = C.css(); document.head.appendChild(stl); }
  var n0 = norm(location.hash);
  if(destination(n0.p)){location.replace(destination(n0.p));return;}
  S.page = n0.p;
  // 舊的分頁名（#dev、#logs、#overview、#eats…）換成現在的，網址列與分享出去的連結都是新的
  try { var h0 = n0.p ? '#' + n0.p + (n0.item ? '/' + encodeURIComponent(n0.item) : '') : ''; if (h0 !== location.hash) history.replaceState(history.state, '', location.pathname + location.search + h0); } catch (e) { /* 略過 */ }
  paint();
  if (n0.item) openItem(n0.p, n0.item);
  Promise.resolve(window.WMCPVault && window.WMCPVault.ready).then(function(){return M.ready();}).then(function (r) {
    relay = r; soft();
    // 開著的 Server 進來時靜靜重問一次工具清單，才不會是舊的（連不上的方式就不試，免得把工具清單洗掉）
    if(M.stopped() || !M.watchServer)return;
    M.servers().forEach(function (s, i) {
      if (!s.on || !s.url || M.credentialError(s) || s.transport === 'stdio' || s.transport === 'sse' || s.transport === 'rest' || s.authType === 'oauth') return;
      if (s.via !== 'direct' && !r.ok) return;
      setTimeout(async function () {
        var cur = M.server(s.id);
        if (!cur || !cur.on || cur.locked || M.credentialError(cur) || cur.vaultRef!==s.vaultRef ||
            cur.connectionId!==s.connectionId || cur.url!==s.url || cur.via!==s.via) return;
        var probe = M.watchServer(cur);
        if (!probe) return;
        try {
          const result=await testServer(cur,{quiet:true,signal:probe.signal});
          if (result.cancelled || !probe.valid()) return;
          if (result.ok) await saveTest(cur);
          else {
            // 暫時離線只更新狀態，不必重新加密同一把金鑰或丟掉原本的工作階段。
            const latest=M.server(cur.id);
            if (latest && latest.on && !latest.locked) M.putServer({...latest,err:cur.err,failures:cur.failures});
          }
          soft();
        } finally {probe.close();}
      }, 500 + i * 300);
    });
  });
  probeBuiltin();

  window.WarmthConnect = { get page() { return S.page; }, go: go, paint: paint, toast: toast, exec: exec, test: testServer };
})();
