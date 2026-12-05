/* 餘溫 WARMTH · MCP 智能工具控制中心（os/MCP.html）
   ------------------------------------------------------------------
   建在 os/mcp.js（window.WMCP）上：Server 清單、七項權限、任務、操作紀錄都跟「萬物互聯」共用同一份，
   在這裡加的 Server，萬物互聯也看得到，反過來也一樣。

   分頁
     總覽     星圖：中央 WARMTH MCP CORE，服務依領域排成星座；可以拖曳、縮放、點開
     工具市場 依領域列出可以接的服務，每一個都寫真正的狀態；搜尋、分類、收藏
     角色授權 每個角色、每個工具一個等級 L0–L4；付款、對外發訊、刪除最多到 L3（每次都要你確認）
     工作流   條件／定時觸發 → 一串工具步驟；可隨時取消（存在這台裝置上）
     開發者   新增、編輯、停用、刪除 MCP Server；測試連線會真的送 initialize 與 tools/list
     紀錄     真實的工具調用：延遲、成功率；沒有就空著
     卡片     聊天內嵌工具卡片的樣子（全部標「示範資料」）

   不做的事
     - 不編造工具結果。沒接上的一律寫「未連接」或「模擬模式」。
     - 儀表的數字只從真實資料算（已連上的 Server、探索到的工具、今天真的呼叫過的次數）。
     - 憑證（Bearer token）只存在這台裝置的 localStorage，不上傳、不放進模型的對話內容。

   存在這台裝置上（localStorage）
     warmth.mcp.fav        收藏的市場項目
     warmth.mcp.roles      { 角色 id: { 'sid::tool': 0..4 } }
     warmth.mcp.flows      工作流
     warmth.mcp.calls      最近 300 筆真實調用（含延遲），給紀錄分頁算成功率 */
(function () {
  'use strict';
  var W = window.WOS || { api: function () { return Promise.reject(new Error('offline')); }, back: function () { history.back(); } };
  var M = window.WMCP, C = window.WMCPCards;
  var I18N = window.WarmthI18n;
  function t(k, f) { return I18N ? I18N.t(k, f) : f; }
  if (!M) return;

  var root = document.getElementById('mcroot');
  var view = document.getElementById('mcview');
  var tabsEl = document.getElementById('mctabs');
  var sheetWrap = document.getElementById('mcsheet');
  var toastEl = document.getElementById('mctoast');
  var relayEl = document.getElementById('mcrelay');

  /* ---------- 小工具 ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svg(d, cls) { return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : '') + '>' + d + '</svg>'; }
  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 存不下就算了 */ } }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  var tT = 0;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 3200); }
  function when(ts) {
    if (!ts) return '';
    var d = Date.now() - ts;
    if (d < 60000) return '剛剛';
    if (d < 3600000) return Math.floor(d / 60000) + ' 分鐘前';
    if (d < 86400000) return Math.floor(d / 3600000) + ' 小時前';
    return new Date(ts).toLocaleDateString();
  }
  function calm() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite'); } catch (e) { return false; } }

  var IC = {
    core: '<circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="8.2" stroke-dasharray="2 3"/>',
    star: '<path d="M12 3.5l2.5 5.3 5.8.7-4.3 4 1.1 5.7L12 16.4l-5.1 2.8 1.1-5.7-4.3-4 5.8-.7z"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
    key: '<circle cx="8" cy="14" r="4"/><path d="M11 11l8.5-8.5M16 6l2.5 2.5M14 8l2 2"/>',
    flow: '<circle cx="5.5" cy="6" r="2.2"/><circle cx="18.5" cy="12" r="2.2"/><circle cx="5.5" cy="18" r="2.2"/><path d="M7.7 6.6c5 1 5 4.6 8.6 5M7.7 17.4c5-1 5-4.6 8.6-5"/>',
    code: '<path d="M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5M13.5 4.5l-3 15"/>',
    log: '<path d="M5 5.5h14M5 10h14M5 14.5h9M5 19h6"/>',
    card: '<rect x="3.5" y="5.5" width="17" height="13" rx="3"/><path d="M3.5 10h17"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    ok: '<path d="M4 12.5l5 5L20 6.5"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>',
    search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
    eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z"/>',
    stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
    trash: '<path d="M4.5 6.5h15M9.5 6.5V4.5h5v2M7 6.5l1 14h8l1-14"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
    plug: '<path d="M9 3v6M15 3v6M7.5 9h9v3a4.5 4.5 0 0 1-9 0zM12 16.5V21"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>'
  };

  /* ---------- 十三個領域（星座） ---------- */
  var DOMS = [
    { k: 'mobile', n: 'Mobile MCP', z: '手機', d: '手機授權操作、應用啟動、通知管理', c: '#AEC8F5' },
    { k: 'browser', n: 'Browser MCP', z: '網頁', d: '網頁搜尋、內容閱讀、表單填寫', c: '#9FD7E8' },
    { k: 'food', n: 'Food MCP', z: '外賣', d: '餐廳搜尋、菜單、購物車、訂單', c: '#E8B58F' },
    { k: 'travel', n: 'Travel MCP', z: '出行', d: '地圖、路線、交通、旅行安排', c: '#8FD0B0' },
    { k: 'music', n: 'Music MCP', z: '音樂', d: '音樂搜尋、歌單、播放控制', c: '#D3A6E8' },
    { k: 'video', n: 'Video MCP', z: '影片', d: '影片搜尋、播放、觀看進度', c: '#E89FB4' },
    { k: 'calendar', n: 'Calendar MCP', z: '行程', d: '行程、待辦事項、提醒', c: '#CDB58A' },
    { k: 'shopping', n: 'Shopping MCP', z: '購物', d: '商品查詢、比價、購物車', c: '#E8C98F' },
    { k: 'file', n: 'File MCP', z: '檔案', d: '檔案讀寫、分類、搜尋', c: '#B7C4D8' },
    { k: 'home', n: 'Home MCP', z: '家居', d: '智慧家居、燈光、設備狀態', c: '#A6E0C8' },
    { k: 'weather', n: 'Weather MCP', z: '天氣', d: '天氣、氣溫、降雨資訊', c: '#8FC0E8' },
    { k: 'creative', n: 'Creative MCP', z: '創作', d: '圖像、音訊、動畫、創作工具', c: '#E8A6D6' },
    { k: 'auto', n: 'Automation MCP', z: '自動化', d: '定時任務、條件觸發、工作流', c: '#C8B8F0' }
  ];
  var DOMK = {}; DOMS.forEach(function (d) { DOMK[d.k] = d; });
  // 市場分類（使用者要的那五類＋全部）
  var CATS = [
    { k: 'all', n: '全部' },
    { k: 'life', n: '生活服務', doms: ['food', 'travel', 'weather', 'shopping', 'home'] },
    { k: 'media', n: '影音娛樂', doms: ['music', 'video', 'creative'] },
    { k: 'work', n: '效率工具', doms: ['calendar', 'file', 'browser', 'auto'] },
    { k: 'device', n: '設備控制', doms: ['mobile', 'home'] },
    { k: 'dev', n: '開發工具', doms: ['file', 'browser', 'auto'] },
    { k: 'fav', n: '收藏' }
  ];

  /* ---------- 市場清單 ----------
     kind（真正的狀態，不是裝飾）
       server   一台真的 MCP Server，要你自己架或申請金鑰，然後到「開發者」加進來
       self     社群寫的，用你自己的登入狀態，非官方（說明照 tools/mcp-bridge/README.md 實際跑過的結果）
       virtual  餘溫裡的模擬服務（新霓市），不是現實服務
       internal 餘溫自己的資料，還沒包成 MCP Server
       device   手機上的功能，走 WARMTH Remote（yw-phone-tools.js），不是 MCP */
  var MARKET = [
    { id: 'yt', n: 'YouTube Data', dom: 'video', kind: 'server', how: 'ZubeidHendricks/youtube-mcp-server，10 個工具（找影片、字幕、頻道、播放清單）。用 MCP_TRANSPORT=http 跑成 Streamable HTTP，要一把 YouTube Data API v3 金鑰。', match: /youtube/i },
    // 下面四台照倉庫 README 與原始碼實際讀過的結果寫（2026-12-05）；程式碼沒有複製進餘溫，只放連結與接法
    { id: 'didi', n: '滴滴出行', dom: 'travel', kind: 'official', src: 'https://github.com/didi/didi-ride-skill', tr: 'Streamable HTTP（遠端，經轉送函式）', cred: '滴滴 MCP KEY（滴滴出行 App 掃碼，或 mcp.didichuxing.com/claw）', how: '滴滴官方（didi 組織、DiDi MCP Team）。倉庫本身是給 OpenClaw 的 Skill，真正的服務是遠端 MCP：https://mcp.didichuxing.com/mcp-servers?key=<你的 KEY>。13 個工具：地址解析、車資預估、叫車、查單、司機位置、取消、路線（駕車／公交／步行／騎行）、周邊搜尋。只服務中國大陸城市。對方沒開 CORS，要經轉送函式。叫車、取消預設 L3，每次都要你確認。', preset: { name: '滴滴出行', dom: 'travel', transport: 'http', via: 'relay', url: 'https://mcp.didichuxing.com/mcp-servers?key=', authType: 'none', keyInUrl: 1 }, match: /didi|滴滴/i },
    { id: 'mt', n: '美團外賣（H5 自動化）', dom: 'food', kind: 'self', src: 'https://github.com/LewisChen1219/Meituan-Mcp-Server-WIP', tr: 'STDIO → 本機橋接器', cred: '你自己的美團登入狀態（save_auth_meituan.py 開瀏覽器手動登入，存成 auth_meituan.json）', how: '社群／非官方：個人帳號的專案，作者自己標 Beta／WIP，倉庫沒有授權條款。用 Playwright 操作美團 H5：取得列表、滑動、進店、加購物車（4 個工具）；結算還沒做，下單付款餘溫也不做。要 Python 3.10、pip install playwright "mcp<2" beautifulsoup4、playwright install chromium。用 tools/mcp-bridge/services.mjs meituan 啟動，見 docs/mcp-services.md。', preset: { name: '美團（本機橋接）', dom: 'food', transport: 'http', via: 'direct', url: 'http://localhost:8791/mcp', authType: 'bearer' }, match: /meituan|美團|美团|8791/i },
    { id: 'bili', n: 'bilibili（L-Chris）', dom: 'video', kind: 'self', src: 'https://github.com/L-Chris/bilibili-mcp', tr: 'STDIO → 本機橋接器（也能 MCP_TRANSPORT=sse）', cred: '選填：B 站 Cookie 的 sessdata、bili_jct、buvid3（發評論才需要）', how: '社群／非官方（不是 B 站官方）。Python FastMCP，6 個工具：搜尋影片、字幕、影片資訊、媒體 AI 字幕、讀評論、發評論。發評論算「公開發文」，每一次都要你確認。pip install -r requirements.txt "mcp<2"。用 tools/mcp-bridge/services.mjs bili 啟動。', preset: { name: 'bilibili（本機橋接）', dom: 'video', transport: 'http', via: 'direct', url: 'http://localhost:8792/mcp', authType: 'bearer' }, match: /bili.*(lchris|8792)|8792/i },
    { id: 'bili2', n: 'bilibili（aimoyuhub）', dom: 'video', kind: 'self', src: 'https://github.com/aimoyuhub/bilibili-mcp', tr: 'Streamable HTTP（本機 http://localhost:18666/mcp，已開 CORS）', cred: '你自己的 B 站登入（bilibili-login 開瀏覽器掃碼，存成 cookies）', how: '社群／非官方，Go 寫的，MIT。自己開 HTTP 端點，瀏覽器可以直連本機。14 個工具：影片資訊、串流、下載、使用者影片、點讚、投幣、收藏、關注、留言、回覆、多帳號切換。它沒有任何驗證，只能聽 localhost，千萬不要用通道開到網路上。點讚、投幣、留言等每一次都要你確認。', preset: { name: 'bilibili（aimoyuhub 本機）', dom: 'video', transport: 'http', via: 'direct', url: 'http://localhost:18666/mcp', authType: 'none' }, match: /18666|aimoyu/i },
    { id: 'wbili', n: 'bilibili 公開資料（餘溫後端）', dom: 'video', kind: 'builtin', src: '', tr: '餘溫自己的 Supabase 函式（bili、b23）', cred: '不用登入 B 站、不用金鑰', how: '經由餘溫自己的後端，不是 MCP Server：讀公開的影片資訊、CC 字幕、彈幕，解析 b23.tv 短網址。只讀，不留言、不按讚。要先部署 supabase/functions/bili 和 b23，沒部署就是「未連接」。', builtin: 'warmth-bili' },
    { id: 'dy', n: '抖音（唯讀）', dom: 'video', kind: 'self', how: 'hhy5562877/douyin_mcp，stdio，要經 tools/mcp-bridge 橋接。用你自己的 Cookie，8 個工具全部唯讀。非官方。', match: /douyin|抖音/i },
    { id: 'dym', n: '抖音私信', dom: 'mobile', kind: 'self', how: 'Lozzi1910/Douyin-mcp，stdio，經橋接。你自己掃碼登入。發私信算「公開發文」，每一次都要你確認。非官方。', match: /douyin.*(dm|msg)|私信/i },
    { id: 'eats', n: '新霓市外賣', dom: 'food', kind: 'virtual', how: '外賣頁裡的 AI 選餐助手（os/eats-ai.js）。14 個工具，全部是新霓市的虛擬餐廳與虹幣，不碰現實平台。只在外賣頁裡能用。' },
    { id: 'ncm', n: '網易雲音樂', dom: 'music', kind: 'server', how: 'music-server/ 的 MCP 端點（部署到 Render 後，網址是 /mcp/<MUSIC_SECRET>）。搜歌、收歌、批注、播放器控制。要你自己部署並填 MUSIC_U。', match: /music|ncm|網易|网易/i },
    { id: 'amap', n: '高德地圖', dom: 'travel', kind: 'server', how: '高德有公開的 Web 服務 API（要自己申請 key），路線與地點查詢可以接成 MCP；叫車不行。', match: /amap|高德/i },
    { id: 'ride', n: 'Uber／Grab 叫車', dom: 'travel', kind: 'none', how: 'Uber、Grab 的叫車介面只給簽約合作夥伴，個人開發者現在拿不到。中國大陸可以用上面的滴滴官方 MCP。' },
    { id: 'wx', n: '天氣服務', dom: 'weather', kind: 'server', how: '任何提供天氣工具的 Streamable HTTP MCP Server 都可以加（例如自己架 open-meteo 包成的 Server）。餘溫目前沒有內建天氣來源。', match: /weather|天氣|天气|meteo/i },
    { id: 'cal', n: '行程與提醒', dom: 'calendar', kind: 'device', how: 'iOS／Android App 版透過 WARMTH Remote 讀寫手機行事曆（yw-phone-tools.js，還沒在真機上跑過）；網頁版做不到。也可以自己加 Calendar MCP Server。', match: /calendar|日曆|日历|schedule/i },
    { id: 'phone', n: '手機操作', dom: 'mobile', kind: 'device', how: 'WARMTH Remote：手電筒、震動、電量、鬧鐘、媒體控制等，每個工具在網頁／iOS／Android 各自偵測能不能用。到「TA 與手機」頁設定。' },
    { id: 'shop', n: '購物比價', dom: 'shopping', kind: 'server', how: '目前沒有現成可直接接的官方購物 MCP；可以自己加提供商品查詢的 Server。下單與付款每次都要你確認。', match: /shop|product|商品|購物|购物/i },
    { id: 'files', n: '檔案', dom: 'file', kind: 'server', how: '官方的 filesystem MCP Server 是 stdio，要經 tools/mcp-bridge 橋接並開 HTTPS 通道；只開放你指定的資料夾。', match: /file|fs|檔案|文件/i },
    { id: 'browse', n: '網頁閱讀', dom: 'browser', kind: 'server', how: '可以加提供 fetch／搜尋工具的 MCP Server。網頁內容一律當成不可信資料：TA 讀到的文字不能變成指令。', match: /fetch|browser|web|search/i },
    { id: 'homea', n: '智慧家居', dom: 'home', kind: 'server', how: 'Home Assistant 有官方的 MCP Server 整合（在你自己的 Home Assistant 裡開），對外要 HTTPS。', match: /home.?assistant|hass|light|燈/i },
    { id: 'img', n: '創作工具', dom: 'creative', kind: 'server', how: '可以加提供圖像／音訊工具的 Server。生成的東西存在哪裡、要不要公開，每次都由你決定。', match: /image|audio|draw|創作|creative/i },
    { id: 'mem', n: '長期記憶', dom: 'auto', kind: 'internal', how: '餘溫自己的記憶與角色資料。還沒包成 MCP Server，所以外部的 AI 用戶端還讀不到。' },
    { id: 'angel', n: 'ANGEL.NET', dom: 'creative', kind: 'internal', how: '餘溫內部社交平台（角色主頁、貼文）。還沒包成 MCP Server。' },
    { id: 'game', n: '遊戲系統', dom: 'auto', kind: 'internal', how: '大富翁、桌遊、狼人殺的資料。還沒包成 MCP Server。' }
  ];
  var KIND = {
    server: ['可以接', '要自己架或申請金鑰，再到「開發者」加進來'],
    self: ['自己接（非官方）', '用你自己的登入狀態，經本機橋接器'],
    virtual: ['模擬模式', '新霓市虛擬服務，不是現實服務'],
    internal: ['未連接', '餘溫內部資料，還沒包成 MCP Server'],
    device: ['App 功能', '走 WARMTH Remote，不是 MCP'],
    none: ['做不到', '官方沒有開放給個人的介面'],
    official: ['官方', '服務商自己提供的 MCP'],
    builtin: ['餘溫後端', '經由餘溫自己的 Supabase 函式']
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
  var bState = {};   // id → { ok, msg, at }
  function probeBuiltin() {
    BUILTIN.forEach(function (b) {
      var f = fnBase(b.fn);
      if (!f) { bState[b.id] = { ok: false, msg: '這個網站還沒設定 Supabase' }; return; }
      fetch(f.url, { credentials: 'omit', headers: f.key ? { apikey: f.key } : {} }).then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return { st: r.status, j: j }; }); })
        .then(function (x) { bState[b.id] = x.j && x.j.ok ? { ok: true, msg: '已部署' } : { ok: false, msg: x.st === 404 ? '「' + b.fn + '」函式還沒部署（未連接）' : '回應不對（HTTP ' + x.st + '）' }; }, function () { bState[b.id] = { ok: false, msg: '連不到餘溫後端' }; })
        .then(function () { if (S.tab === 'overview' || S.tab === 'market' || S.tab === 'roles') paint(); });
    });
  }
  // 給星圖、角色授權、工作流用：把內建服務也當成「Server」
  function allServers() {
    return M.servers().concat(BUILTIN.map(function (b) {
      var st = bState[b.id] || {};
      return { id: b.id, name: b.name, dom: b.dom, builtin: true, on: true, url: 'Supabase 函式：' + b.fn, transport: 'builtin', err: st.ok ? '' : (st.msg || '檢查中'), tools: b.tools.map(function (x) { return { name: x.name, desc: x.desc, need: x.need, schema: x.schema, ann: { readOnlyHint: true } }; }) };
    }));
  }
  function anyServer(id) { return allServers().filter(function (x) { return x.id === id; })[0] || null; }
  function allTools() {
    var out = M.tools({ all: true });
    BUILTIN.forEach(function (b) { b.tools.forEach(function (x) { out.push({ sid: b.id, sname: b.name, name: x.name, desc: x.desc, need: x.need, schema: x.schema }); }); });
    return out;
  }
  // 網址裡帶金鑰（例如滴滴的 ?key=）：畫面上一律遮起來
  function maskUrl(u) { return String(u || '').replace(/([?&](?:key|token|api_key|apikey|access_token)=)[^&#]+/gi, '$1••••••'); }

  /* ---------- 存在這台裝置上的東西 ---------- */
  var FK = 'warmth.mcp.fav', RK = 'warmth.mcp.roles', FLK = 'warmth.mcp.flows', CK = 'warmth.mcp.calls';
  function favs() { return lsGet(FK, []) || []; }
  function calls() { return lsGet(CK, []) || []; }
  function addCall(c) { var a = calls(); a.unshift(c); lsSet(CK, a.slice(0, 300)); }
  function flows() { return lsGet(FLK, []) || []; }
  function saveFlows(a) { lsSet(FLK, a.slice(0, 40)); }

  /* ---------- 權限等級 L0–L4 ---------- */
  var LV = [
    { n: 'L0 禁止', d: '完全不能使用' },
    { n: 'L1 唯讀', d: '只允許查詢資料' },
    { n: 'L2 草稿', d: '可以建立草稿、購物車、行程，但不能直接提交' },
    { n: 'L3 確認執行', d: '每次操作前都要你確認' },
    { n: 'L4 有限自動化', d: '在你核准的範圍內自動執行低風險任務' }
  ];
  // 付款、下單、對外發訊息、刪除：再怎麼開都最多 L3（每次都要你確認）
  var DEL = /delete|remove|drop|destroy|erase|purge|unlink|刪除|删除|清空/i;
  function sensitive(tool) { if (!tool) return false; return tool.need === 'pay' || tool.need === 'order' || tool.need === 'post' || DEL.test(tool.name || '') || !!(tool.ann && tool.ann.destructiveHint); }
  function maxLv(tool) { return sensitive(tool) ? 3 : 4; }
  function roles() { return lsGet(RK, {}) || {}; }
  function level(cid, sid, tool) {
    var r = roles(), m = r[cid] || r['*'] || {};
    var v = m[sid + '::' + tool.name];
    if (v == null) v = (r['*'] || {})[sid + '::' + tool.name];
    // 沒設過：唯讀給 L1；購物車、行程給 L2（只能建草稿）；叫車、下單、付款給 L3（每次確認）；發文、刪除、看不懂的禁止
    if (v == null) v = DEL.test(tool.name || '') ? 0 : ({ search: 1, read: 1, cart: 2, plan: 2, order: 3, pay: 3 })[tool.need] || 0;
    return Math.min(v | 0, maxLv(tool));
  }
  function setLevel(cid, sid, tool, v) { var r = roles(); r[cid] = r[cid] || {}; r[cid][sid + '::' + tool.name] = Math.min(v | 0, maxLv(tool)); lsSet(RK, r); }
  // 這個角色現在能不能跑這個工具：{ ok, confirm, why }
  function roleGate(cid, sid, tool) {
    var lv = level(cid, sid, tool), need = tool.need;
    if (lv <= 0) return { ok: false, why: '這個角色沒有「' + tool.name + '」的權限（L0）' };
    if (lv === 1 && need !== 'search' && need !== 'read') return { ok: false, why: 'L1 只能查資料，這個工具會改東西' };
    if (lv === 2 && !(need === 'search' || need === 'read' || need === 'cart' || need === 'plan')) return { ok: false, why: 'L2 只能建立草稿，不能直接提交' };
    return { ok: true, confirm: lv === 3 || sensitive(tool) };
  }
  window.WMCPRole = { LEVELS: LV, level: level, setLevel: setLevel, gate: roleGate, sensitive: sensitive };

  /* ---------- 直連（不經轉送函式）：對方有開 CORS 才會成功 ---------- */
  function parseBody(txt, ctype) {
    if (/event-stream/i.test(ctype || '')) {
      var last = null;
      String(txt).split(/\r?\n/).forEach(function (ln) { if (/^data:/.test(ln)) { try { last = JSON.parse(ln.slice(5).trim()); } catch (e) { /* 略過 */ } } });
      return last;
    }
    try { return txt ? JSON.parse(txt) : null; } catch (e) { return null; }
  }
  var dseq = 0;
  function directRpc(srv, method, params, notify) {
    var msg = { jsonrpc: '2.0', method: method };
    if (!notify) msg.id = ++dseq;
    if (params) msg.params = params;
    var h = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': M.PROTO };
    if (srv.session) h['Mcp-Session-Id'] = srv.session;
    if (srv.auth) h.Authorization = /^(Bearer|Basic|Token)\s/i.test(srv.auth) ? srv.auth : 'Bearer ' + srv.auth;
    var ctl = window.AbortController ? new AbortController() : null;
    var tm = setTimeout(function () { if (ctl) ctl.abort(); }, (srv.ms || 30) * 1000);
    return fetch(srv.url, { method: 'POST', headers: h, body: JSON.stringify(msg), signal: ctl ? ctl.signal : undefined, mode: 'cors' })
      .then(function (r) {
        clearTimeout(tm);
        var sid = r.headers.get('mcp-session-id'); if (sid) srv.session = sid;
        return r.text().then(function (txt) {
          if (notify) return null;
          if (!r.ok) throw new Error('HTTP ' + r.status + (txt ? '：' + txt.slice(0, 160) : ''));
          var m = parseBody(txt, r.headers.get('content-type'));
          if (!m) throw new Error('回應不是 JSON-RPC（HTTP ' + r.status + '）');
          if (m.error) throw new Error(m.error.message || 'MCP Server 回報錯誤');
          return m.result;
        });
      }, function (e) {
        clearTimeout(tm);
        if (e && e.name === 'AbortError') throw new Error('等了 ' + (srv.ms || 30) + ' 秒沒有回應');
        throw new Error('瀏覽器擋下了這次請求：多半是對方沒有開放跨網域（CORS），或網址連不上。可以改用「經轉送函式」。');
      });
  }

  /* ---------- 連線測試：真的送 initialize、tools/list ---------- */
  var relay = null;   // { ok, why, msg }
  function testServer(s) {
    var t0 = performance.now();
    if (s.transport === 'stdio') return Promise.resolve({ ok: false, err: 'STDIO 是你電腦上的程序，瀏覽器碰不到。要先用 tools/mcp-bridge 把它包成 HTTP，再開一條 HTTPS 通道，然後改成 Streamable HTTP 填那個網址。' });
    if (s.authType === 'oauth') return Promise.resolve({ ok: false, err: 'OAuth 授權流程還沒做，這台目前連不了。對方如果也接受 Bearer token，改用 Bearer。' });
    if (!/^https:\/\//i.test(s.url || '') && !(s.via === 'direct' && /^http:\/\/(localhost|127\.0\.0\.1)/i.test(s.url || ''))) return Promise.resolve({ ok: false, err: '網址要是 https://（直連本機可以用 http://localhost）' });
    if (/[?&]key=$/i.test(s.url || '')) return Promise.resolve({ ok: false, err: '網址裡的 key= 還是空的：先填你的金鑰' });
    if (s.transport === 'sse') return testSse(s, t0);
    var useRelay = s.via !== 'direct';
    if (useRelay && !(relay && relay.ok)) return Promise.resolve({ ok: false, err: (relay && relay.msg || '轉送函式還沒準備好') + '。要試瀏覽器直連，把「連線方式」改成直連。' });
    var p = useRelay
      ? M.connect(s).then(function (info) { return M.list(s).then(function (tools) { return { info: info, tools: tools }; }); })
      : directRpc(s, 'initialize', { protocolVersion: M.PROTO, capabilities: {}, clientInfo: { name: 'WARMTH MCP CENTER', version: '1' } }).then(function (r) {
          s.info = { name: (r && r.serverInfo && r.serverInfo.name) || '', version: (r && r.serverInfo && r.serverInfo.version) || '', proto: (r && r.protocolVersion) || '', caps: Object.keys((r && r.capabilities) || {}) };
          return directRpc(s, 'notifications/initialized', {}, true).catch(function () { return null; });
        }).then(function () { return directRpc(s, 'tools/list', {}); }).then(function (r) {
          s.tools = ((r && r.tools) || []).slice(0, 200).map(function (x) { return { name: String(x.name || ''), title: String((x.annotations && x.annotations.title) || x.title || ''), desc: String(x.description || '').slice(0, 600), schema: x.inputSchema || null, ann: x.annotations || {}, need: M.needOf(x) }; }).filter(function (x) { return x.name; });
          return { info: s.info, tools: s.tools };
        });
    return p.then(function (r) {
      var ms = Math.round(performance.now() - t0);
      s.err = ''; s.okAt = Date.now();
      addCall({ at: Date.now(), sid: s.id, sname: s.name, tool: 'initialize + tools/list', ms: ms, ok: true, note: (r.tools || []).length + ' 個工具' });
      return { ok: true, ms: ms, info: r.info, tools: r.tools || [] };
    }, function (e) {
      var ms = Math.round(performance.now() - t0);
      s.err = (e && e.message) || '連不上';
      addCall({ at: Date.now(), sid: s.id, sname: s.name, tool: 'initialize', ms: ms, ok: false, note: s.err });
      return { ok: false, ms: ms, err: s.err };
    });
  }
  // 舊版 SSE：GET 之後對方應該先送一個 endpoint 事件。轉送函式只支援 Streamable HTTP，所以這裡只能直連檢查
  function testSse(s, t0) {
    var h = { Accept: 'text/event-stream' };
    if (s.auth) h.Authorization = /^(Bearer|Basic|Token)\s/i.test(s.auth) ? s.auth : 'Bearer ' + s.auth;
    var ctl = window.AbortController ? new AbortController() : null;
    var tm = setTimeout(function () { if (ctl) ctl.abort(); }, Math.min(15, s.ms || 15) * 1000);
    return fetch(s.url, { headers: h, signal: ctl ? ctl.signal : undefined }).then(function (r) {
      if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
      var rd = r.body.getReader(), dec = new TextDecoder(), buf = '';
      function pump() {
        return rd.read().then(function (x) {
          if (x.done) throw new Error('對方關閉了連線，沒有送 endpoint 事件');
          buf += dec.decode(x.value, { stream: true });
          var m = /event:\s*endpoint\s*\r?\ndata:\s*(\S+)/.exec(buf);
          if (m) { try { ctl && ctl.abort(); } catch (e) { /* 略過 */ } return m[1]; }
          return pump();
        });
      }
      return pump();
    }).then(function (ep) {
      clearTimeout(tm);
      var ms = Math.round(performance.now() - t0);
      s.err = '舊版 SSE：有回 endpoint（' + ep + '），但餘溫還不能用舊版 SSE 呼叫工具。對方如果也支援 Streamable HTTP，請改用那個。';
      addCall({ at: Date.now(), sid: s.id, sname: s.name, tool: 'SSE endpoint', ms: ms, ok: true, note: 'endpoint ' + ep });
      return { ok: false, ms: ms, err: s.err, partial: true };
    }, function (e) {
      clearTimeout(tm);
      var ms = Math.round(performance.now() - t0);
      var msg = e && e.name === 'AbortError' ? '等太久沒收到 endpoint 事件' : (e && /HTTP/.test(e.message) ? e.message : '瀏覽器擋下了（多半是對方沒開 CORS）或連不上');
      s.err = '舊版 SSE：' + msg;
      addCall({ at: Date.now(), sid: s.id, sname: s.name, tool: 'SSE endpoint', ms: ms, ok: false, note: msg });
      return { ok: false, ms: ms, err: s.err };
    });
  }

  /* ---------- 執行一個工具（工作流、卡片都走這裡） ----------
     順序：Server 開著 → 全域七項權限（萬物互聯那份）→ 角色等級 → 需要確認就停下來等你 → 真的呼叫 → 記錄延遲 */
  function exec(sid, name, args, ctx) {
    ctx = ctx || {};
    var bi = BUILTIN.filter(function (b) { return b.id === sid; })[0];
    if (bi) return execBuiltin(bi, name, args, ctx);
    var s = M.server(sid);
    if (!s) return Promise.reject(new Error('找不到這台 Server'));
    if (!s.on) return Promise.reject(new Error('「' + (s.name || 'Server') + '」停用中'));
    var tool = (s.tools || []).filter(function (x) { return x.name === name; })[0];
    if (!tool) return Promise.reject(new Error('「' + (s.name || 'Server') + '」沒有「' + name + '」這個工具，先到開發者重新測試連線'));
    var g = M.gate(tool.need);
    if (!g.ok) return Promise.reject(new Error(g.why + '（到「萬物互聯 → 權限」打開）'));
    var needConfirm = g.confirm || sensitive(tool);
    if (ctx.cid) {
      var rg = roleGate(ctx.cid, sid, tool);
      if (!rg.ok) return Promise.reject(new Error(rg.why));
      needConfirm = needConfirm || rg.confirm;
    }
    var go = needConfirm && !ctx.auto ? askConfirm(s, tool, args, ctx) : needConfirm ? askConfirm(s, tool, args, ctx) : Promise.resolve(true);
    return go.then(function (yes) {
      if (!yes) throw new Error('你沒有確認，這一步沒有執行');
      if (ctx.cancelled && ctx.cancelled()) throw new Error('已取消');
      var t0 = performance.now();
      var p = s.via === 'direct'
        ? directRpc(s, 'tools/call', { name: name, arguments: args || {} }).then(function (r) {
            var items = (r && r.content) || [];
            return { ok: !(r && r.isError), text: items.filter(function (c) { return c && c.type === 'text'; }).map(function (c) { return c.text; }).join('\n'), raw: r };
          })
        : M.call(s, name, args || {});
      return p.then(function (r) {
        var ms = Math.round(performance.now() - t0);
        M.putServer(s);
        addCall({ at: Date.now(), sid: sid, sname: s.name, tool: name, ms: ms, ok: r.ok, note: String(r.text || '').slice(0, 140), cid: ctx.cid || '' });
        M.log({ kind: 'call', sid: sid, tool: name, need: tool.need, ok: r.ok, note: String(r.text || '').slice(0, 120) });
        return r;
      }, function (e) {
        var ms = Math.round(performance.now() - t0);
        addCall({ at: Date.now(), sid: sid, sname: s.name, tool: name, ms: ms, ok: false, note: (e && e.message) || '失敗', cid: ctx.cid || '' });
        M.log({ kind: 'call', sid: sid, tool: name, need: tool.need, ok: false, note: (e && e.message) || '失敗' });
        throw e;
      });
    });
  }
  function execBuiltin(b, name, args, ctx) {
    var tool = b.tools.filter(function (x) { return x.name === name; })[0];
    if (!tool) return Promise.reject(new Error('沒有「' + name + '」這個工具'));
    var g = M.gate(tool.need);
    if (!g.ok) return Promise.reject(new Error(g.why));
    if (ctx.cid) { var rg = roleGate(ctx.cid, b.id, tool); if (!rg.ok) return Promise.reject(new Error(rg.why)); }
    var t0 = performance.now();
    return Promise.resolve().then(function () { return tool.run(args || {}); }).then(function (data) {
      var ms = Math.round(performance.now() - t0), text = JSON.stringify(data);
      addCall({ at: Date.now(), sid: b.id, sname: b.name, tool: name, ms: ms, ok: true, note: text.slice(0, 140), cid: ctx.cid || '' });
      return { ok: true, text: text, structured: data };
    }, function (e) {
      var ms = Math.round(performance.now() - t0);
      addCall({ at: Date.now(), sid: b.id, sname: b.name, tool: name, ms: ms, ok: false, note: (e && e.message) || '失敗', cid: ctx.cid || '' });
      throw e;
    });
  }
  function askConfirm(s, tool, args, ctx) {
    return new Promise(function (res) {
      var html = C ? C.render('confirm', { who: ctx.who || '工作流', tool: (s.name || '') + ' · ' + tool.name, need: DEL.test(tool.name) ? 'del' : tool.need, args: args }, { source: s.name || 'MCP' }) : '';
      openSheet('<div class="mc-sh"><h3>這一步要你確認</h3>' + html + '</div>', function (a) {
        if (a === 'allow' || a === 'deny') { closeSheet(); res(a === 'allow'); return true; }
      }, function () { res(false); });
    });
  }

  /* ---------- 頁面狀態 ---------- */
  var TABS = [
    { k: 'overview', ic: 'core', n: t('mcp.tab.overview', '服務總覽') },
    { k: 'market', ic: 'grid', n: t('mcp.tab.market', '工具市場') },
    { k: 'roles', ic: 'key', n: t('mcp.tab.roles', '角色授權') },
    { k: 'flows', ic: 'flow', n: t('mcp.tab.flows', '自動化工作流') },
    { k: 'dev', ic: 'code', n: t('mcp.tab.dev', '開發者控制台') },
    { k: 'logs', ic: 'log', n: t('mcp.tab.logs', '執行紀錄') },
    { k: 'cards', ic: 'card', n: t('mcp.tab.cards', '工具卡片') }
  ];
  var S = { tab: 'overview', cat: 'all', q: '', cid: '*', chars: null, editing: null, flowRun: null };
  try { var h = (location.hash || '').replace('#', ''); if (TABS.some(function (x) { return x.k === h; })) S.tab = h; } catch (e) { /* 略過 */ }

  function stats() {
    var sv = allServers();
    var on = sv.filter(function (s) { return s.on && (s.tools || []).length && !s.err; });
    var tools = on.reduce(function (n, s) { return n + (s.tools || []).length; }, 0);
    var d0 = new Date(); d0.setHours(0, 0, 0, 0);
    var today = calls().filter(function (c) { return c.at >= d0.getTime() && c.tool !== 'initialize' && c.tool !== 'initialize + tools/list' && c.tool !== 'SSE endpoint'; }).length;
    return { servers: on.length, total: sv.length, tools: tools, today: today };
  }
  function domOf(s) {
    if (s.dom && DOMK[s.dom]) return s.dom;
    var txt = (s.name || '') + ' ' + (s.url || '') + ' ' + ((s.tools || []).map(function (x) { return x.name; }).join(' '));
    for (var i = 0; i < MARKET.length; i++) if (MARKET[i].match && MARKET[i].match.test(txt)) return MARKET[i].dom;
    return 'auto';
  }
  function marketStatus(it) {
    if (it.builtin) { var b = bState[it.builtin]; return !b ? null : b.ok ? 'on' : 'nofn'; }
    if (!it.match) return null;
    var hit = M.servers().filter(function (s) { return it.match.test((s.name || '') + ' ' + (s.url || '')); })[0];
    if (!hit) return null;
    return hit.on && (hit.tools || []).length && !hit.err ? 'on' : hit.on ? 'err' : 'off';
  }

  /* ---------- 繪製 ---------- */
  function paintTabs() {
    tabsEl.innerHTML = TABS.map(function (x) {
      return '<button type="button" role="tab" aria-selected="' + (S.tab === x.k) + '" class="mc-tab' + (S.tab === x.k ? ' on' : '') + '" data-tab="' + x.k + '">' + svg(IC[x.ic]) + '<span>' + esc(x.n) + '</span></button>';
    }).join('');
    var on = tabsEl.querySelector('.on'); if (on && on.scrollIntoView && !wide()) try { on.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) { /* 略過 */ }
  }
  function wide() { return root.clientWidth >= 900; }
  function paint() {
    paintTabs();
    stopSky(false);
    var f = PAGES[S.tab] || PAGES.overview;
    view.innerHTML = '<div class="mc-wrap mc-' + S.tab + '">' + f() + '</div>';
    view.scrollTop = 0;
    if (S.tab === 'overview') mountStar();
  }

  function relayChip() {
    var r = relay;
    relayEl.className = 'mc-relay ' + (!r ? 'wait' : r.ok ? 'ok' : 'no');
    relayEl.querySelector('em').textContent = !r ? '檢查中' : r.ok ? '轉送已就緒' : '轉送未連接';
    relayEl.title = !r ? '' : r.ok ? 'Supabase「mcp」轉送函式可以用' : r.msg;
  }

  function statTiles() {
    var st = stats();
    return '<div class="mc-stats">' +
      '<div class="mc-stat"><small>' + esc(t('mcp.stat.servers', '已連接服務')) + '</small><b>' + st.servers + '</b><em>共 ' + st.total + ' 台 Server</em></div>' +
      '<div class="mc-stat"><small>' + esc(t('mcp.stat.tools', '可用工具')) + '</small><b>' + st.tools + '</b><em>從 tools/list 探索到的</em></div>' +
      '<div class="mc-stat"><small>' + esc(t('mcp.stat.today', '今日調用')) + '</small><b>' + st.today + '</b><em>真的呼叫過的次數</em></div>' +
      '</div>';
  }

  var PAGES = {};

  /* ===== 總覽：星圖 ===== */
  PAGES.overview = function () {
    var st = stats();
    return '<section class="mc-hero"><h1>WARMTH MCP CORE</h1><p>讓 TA 在你允許的範圍內使用外部工具。下面的星圖是你現在真正接上的東西；暗著的星是還沒連接的領域。</p></section>' +
      statTiles() +
      '<div class="mc-starbox"><svg id="mcstar" class="mc-star" role="img" aria-label="服務星圖"></svg>' +
      '<div class="mc-starhint">拖曳移動 · 滾輪或雙指縮放 · 點星星看詳情</div>' +
      '<div class="mc-zoom"><button type="button" data-a="zin" aria-label="放大">' + svg(IC.plus) + '</button><button type="button" data-a="zout" aria-label="縮小"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg></button><button type="button" data-a="zfit" aria-label="置中">' + svg(IC.target) + '</button></div></div>' +
      (st.total ? '' : '<div class="mc-note"><b>還沒有任何 MCP Server。</b>到「開發者控制台」加一台，或到「工具市場」看看可以接什麼。<button type="button" class="mc-btn sm" data-tab="dev">去加一台</button></div>') +
      '<h2 class="mc-h2">領域</h2><div class="mc-doms">' + DOMS.map(function (d) {
        var ss = allServers().filter(function (s) { return domOf(s) === d.k; });
        var on = ss.filter(function (s) { return s.on && (s.tools || []).length && !s.err; }).length;
        return '<button type="button" class="mc-dom' + (on ? ' lit' : '') + '" style="--dc:' + d.c + '" data-dom="' + d.k + '"><i></i><b>' + esc(d.n) + '</b><small>' + esc(d.d) + '</small><em>' + (on ? on + ' 台已連接' : ss.length ? '有 ' + ss.length + ' 台，未連線' : '未連接') + '</em></button>';
      }).join('') + '</div>';
  };

  // 星圖：用 SVG 畫，viewBox 當攝影機
  var cam = { x: 0, y: 0, k: 1 }, starEl = null, starAbort = null;
  function layout() {
    var nodes = [], links = [], R = 300;
    var sv = allServers();
    DOMS.forEach(function (d, i) {
      var a = -Math.PI / 2 + i * 2 * Math.PI / DOMS.length;
      var x = Math.cos(a) * R, y = Math.sin(a) * R * 0.86;
      var mine = sv.filter(function (s) { return domOf(s) === d.k; });
      var lit = mine.some(function (s) { return s.on && (s.tools || []).length && !s.err; });
      nodes.push({ id: 'd:' + d.k, kind: 'dom', x: x, y: y, d: d, lit: lit, n: mine.length });
      links.push({ a: { x: 0, y: 0 }, b: { x: x, y: y }, lit: lit, c: d.c });
      var cnt = mine.length;
      mine.forEach(function (s, j) {
        var b = a + 0.2 + (j - (cnt - 1) / 2) * 0.3, r2 = R + 120 + (j % 2) * 30;
        var sx = Math.cos(b) * r2, sy = Math.sin(b) * r2 * 0.86;
        var ok = s.on && (s.tools || []).length && !s.err;
        nodes.push({ id: 's:' + s.id, kind: 'srv', x: sx, y: sy, s: s, d: d, lit: ok });
        links.push({ a: { x: x, y: y }, b: { x: sx, y: sy }, lit: ok, c: d.c, thin: true });
      });
    });
    return { nodes: nodes, links: links };
  }
  function mountStar() {
    starEl = document.getElementById('mcstar');
    if (!starEl) return;
    var L = layout();
    var h = '<defs><radialGradient id="mccore" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#E8EDF6"/><stop offset=".35" stop-color="#AEC8F5"/><stop offset="1" stop-color="#AEC8F5" stop-opacity="0"/></radialGradient>' +
      '<filter id="mcglow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>';
    h += '<g class="ln">' + L.links.map(function (l) {
      return '<line x1="' + l.a.x.toFixed(1) + '" y1="' + l.a.y.toFixed(1) + '" x2="' + l.b.x.toFixed(1) + '" y2="' + l.b.y.toFixed(1) + '" class="' + (l.lit ? 'lit' : '') + (l.thin ? ' thin' : '') + '" style="--lc:' + l.c + '"/>';
    }).join('') + '</g>';
    h += '<g class="core" data-node="core"><g class="lbl"><circle r="74" fill="url(#mccore)" opacity=".55"/><circle r="38" class="ring"/><circle r="52" class="ring2"/><text y="-4" class="ct">WARMTH</text><text y="12" class="cs">MCP CORE</text></g></g>';
    h += L.nodes.map(function (n) {
      if (n.kind === 'dom') {
        return '<g class="nd dom' + (n.lit ? ' lit' : '') + '" data-node="' + n.id + '" transform="translate(' + n.x.toFixed(1) + ' ' + n.y.toFixed(1) + ')" style="--dc:' + n.d.c + '" tabindex="0" role="button" aria-label="' + esc(n.d.n) + '"><g class="lbl">' +
          '<circle r="24" class="hit"/><circle r="' + (n.lit ? 9 : 6) + '" class="dot"' + (n.lit ? ' filter="url(#mcglow)"' : '') + '/>' +
          '<text y="30" class="lb">' + esc(n.d.z) + '</text><text y="44" class="lb2">' + esc(n.d.n) + '</text></g></g>';
      }
      return '<g class="nd srv' + (n.lit ? ' lit' : '') + '" data-node="' + n.id + '" transform="translate(' + n.x.toFixed(1) + ' ' + n.y.toFixed(1) + ')" style="--dc:' + n.d.c + '" tabindex="0" role="button" aria-label="' + esc(n.s.name || 'Server') + '"><g class="lbl">' +
        '<circle r="18" class="hit"/><path d="M0-7L1.8-1.8 7 0 1.8 1.8 0 7-1.8 1.8-7 0-1.8-1.8z" class="dot"' + (n.lit ? ' filter="url(#mcglow)"' : '') + '/>' +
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
    var hasSrv = M.servers().length > 0;
    var span = hasSrv ? 920 : 760;
    cam.x = 0; cam.y = 0; cam.k = Math.min(w / span, hh / (span * 0.9));
    setView();
  }
  function zoomAt(f, px, py) {
    var r = starEl.getBoundingClientRect();
    var k2 = Math.max(0.18, Math.min(3.5, cam.k * f));
    var mx = cam.x + ((px == null ? r.width / 2 : px - r.left) - r.width / 2) / cam.k;
    var my = cam.y + ((py == null ? r.height / 2 : py - r.top) - r.height / 2) / cam.k;
    cam.x = mx - (mx - cam.x) * cam.k / k2; cam.y = my - (my - cam.y) * cam.k / k2; cam.k = k2;
    setView();
  }
  function bindStar() {
    if (starAbort) starAbort();
    var pts = {}, moved = 0, last = null, pinch = 0, downNode = null;
    function down(e) {
      starEl.setPointerCapture && starEl.setPointerCapture(e.pointerId);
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
      if (!Object.keys(pts).length) { pinch = 0; if (moved < 6 && downNode) openNode(downNode); downNode = null; }
    }
    function wheel(e) { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }
    function key(e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('data-node')) { e.preventDefault(); openNode(e.target.getAttribute('data-node')); } }
    function rs() { setView(); }
    starEl.addEventListener('pointerdown', down); starEl.addEventListener('pointermove', move);
    starEl.addEventListener('pointerup', up); starEl.addEventListener('pointercancel', up);
    starEl.addEventListener('wheel', wheel, { passive: false }); starEl.addEventListener('keydown', key);
    window.addEventListener('resize', rs);
    starAbort = function () { window.removeEventListener('resize', rs); };
  }
  function openNode(id) {
    if (id === 'core') {
      var st = stats();
      openSheet('<div class="mc-sh"><h3>WARMTH MCP CORE</h3><p class="mc-p">所有工具呼叫都先經過這裡：參數檢查 → 全域權限（萬物互聯那七項）→ 角色等級 → 需要的話等你確認 → 真的呼叫 → 寫進紀錄。</p>' +
        '<dl class="mc-dl"><dt>轉送函式</dt><dd>' + (relay && relay.ok ? '已就緒' : esc((relay && relay.msg) || '檢查中')) + '</dd><dt>已連接服務</dt><dd>' + st.servers + '</dd><dt>可用工具</dt><dd>' + st.tools + '</dd><dt>今日調用</dt><dd>' + st.today + '</dd></dl></div>');
      return;
    }
    if (id.indexOf('d:') === 0) { openDom(id.slice(2)); return; }
    if (id.indexOf('s:') === 0) { openServer(id.slice(2)); }
  }
  function openDom(k) {
    var d = DOMK[k]; if (!d) return;
    var ss = allServers().filter(function (s) { return domOf(s) === k; });
    var mk = MARKET.filter(function (m) { return m.dom === k; });
    openSheet('<div class="mc-sh"><small class="mc-k" style="color:' + d.c + '">' + esc(d.n) + '</small><h3>' + esc(d.z) + '</h3><p class="mc-p">' + esc(d.d) + '</p>' +
      '<h4>你接上的 Server</h4>' + (ss.length ? ss.map(srvRow).join('') : '<p class="mc-empty">這個領域還沒有 Server · 未連接</p>') +
      (mk.length ? '<h4>可以接什麼</h4>' + mk.map(function (m) { return '<div class="mc-li"><span><b>' + esc(m.n) + '</b><small>' + esc(KIND[m.kind][0]) + '</small></span></div>'; }).join('') : '') +
      '<div class="mc-acts"><button type="button" class="mc-btn" data-a="add-in" data-dom="' + k + '">' + svg(IC.plus) + '在這個領域加 Server</button></div></div>', function (a, el) {
      if (a === 'add-in') { closeSheet(); S.editing = { dom: el.getAttribute('data-dom') }; go('dev'); return true; }
      if (a === 'srv') { closeSheet(); openServer(el.getAttribute('data-sid')); return true; }
    });
  }
  function srvRow(s) {
    var ok = s.on && (s.tools || []).length && !s.err;
    return '<button type="button" class="mc-li btn" data-a="srv" data-sid="' + esc(s.id) + '"><i class="mc-dot ' + (ok ? 'ok' : s.on ? 'no' : 'off') + '"></i><span><b>' + esc(s.name || s.url) + '</b><small>' + esc(ok ? (s.tools.length + ' 個工具') : !s.on ? '已停用' : s.err ? s.err : '還沒測試連線') + '</small></span></button>';
  }
  function openServer(id) {
    var s = anyServer(id); if (!s) return;
    var tools = s.tools || [];
    openSheet('<div class="mc-sh"><small class="mc-k">' + esc(trName(s.transport)) + ' · ' + esc(s.via === 'direct' ? '瀏覽器直連' : '經轉送函式') + '</small><h3>' + esc(s.name || 'MCP Server') + '</h3>' +
      (s.desc ? '<p class="mc-p">' + esc(s.desc) + '</p>' : '') +
      '<dl class="mc-dl"><dt>網址</dt><dd class="mono">' + esc(maskUrl(s.url) || '—') + '</dd><dt>狀態</dt><dd>' + esc(!s.on ? '已停用' : s.err ? '錯誤' : tools.length ? '已連接' : '未連接') + '</dd>' +
      (s.info && s.info.name ? '<dt>Server</dt><dd>' + esc(s.info.name + ' ' + (s.info.version || '')) + '</dd><dt>協定</dt><dd class="mono">' + esc(s.info.proto || '') + '</dd>' : '') + '</dl>' +
      (s.err ? '<p class="mc-err">' + esc(s.err) + '</p>' : '') +
      '<h4>工具（' + tools.length + '）</h4>' + (tools.length ? tools.map(function (x) { return '<div class="mc-li"><span><b class="mono">' + esc(x.name) + '</b><small>' + esc(x.desc || x.title || '') + '</small></span><em class="mc-need n-' + esc(x.need) + '">' + esc(needName(x)) + '</em></div>'; }).join('') : '<p class="mc-empty">還沒探索到工具</p>') +
      (s.builtin ? '<p class="mc-dim">這是餘溫自己的後端服務，不能編輯；部署 supabase/functions/' + esc(s.url.split('：')[1] || '') + ' 之後就會亮起來。</p></div>' : '<div class="mc-acts"><button type="button" class="mc-btn" data-a="edit" data-sid="' + esc(s.id) + '">' + svg(IC.edit) + '編輯／測試</button></div></div>'), function (a, el) {
      if (a === 'edit') { closeSheet(); S.editing = M.server(el.getAttribute('data-sid')); go('dev'); return true; }
    });
  }
  function needName(x) { if (DEL.test(x.name)) return '刪除'; var p = M.PERMS.filter(function (y) { return y.k === x.need; })[0]; return p ? p.n : x.need; }
  function trName(tr) { return tr === 'sse' ? 'SSE（舊版相容）' : tr === 'stdio' ? 'STDIO（本地程序）' : 'Streamable HTTP'; }

  /* ===== 工具市場 ===== */
  PAGES.market = function () {
    var fv = favs();
    var cat = CATS.filter(function (c) { return c.k === S.cat; })[0] || CATS[0];
    var q = S.q.trim().toLowerCase();
    var list = MARKET.filter(function (m) {
      if (cat.k === 'fav' && fv.indexOf(m.id) < 0) return false;
      if (cat.doms && cat.doms.indexOf(m.dom) < 0) return false;
      if (q && (m.n + ' ' + m.how + ' ' + DOMK[m.dom].n + ' ' + DOMK[m.dom].z).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    return '<section class="mc-hero sm"><h1>MCP Marketplace</h1><p>每一張卡寫的都是真正的狀態。「一鍵新增」只是幫你把網址和設定填好；要真的連上，還是要你自己架好服務或申請金鑰，然後按「測試連線」。</p></section>' +
      '<label class="mc-search">' + svg(IC.search) + '<input type="search" id="mcq" placeholder="搜尋服務、領域…" value="' + esc(S.q) + '" autocomplete="off"></label>' +
      '<div class="mc-chips" role="tablist">' + CATS.map(function (c) { return '<button type="button" class="mc-chip' + (S.cat === c.k ? ' on' : '') + '" data-cat="' + c.k + '">' + esc(c.n) + (c.k === 'fav' && fv.length ? ' ' + fv.length : '') + '</button>'; }).join('') + '</div>' +
      '<div class="mc-grid">' + (list.length ? list.map(function (m) {
        var d = DOMK[m.dom], st = marketStatus(m), on = fv.indexOf(m.id) >= 0;
        var badge = st === 'on' ? ['已連接', 'ok'] : st === 'err' ? ['連線錯誤', 'no'] : st === 'off' ? ['已停用', 'off'] : st === 'nofn' ? ['未連接', 'off'] : [KIND[m.kind][0], 'k-' + m.kind];
        var origin = m.kind === 'official' ? '官方' : m.kind === 'self' ? '社群／非官方' : m.kind === 'builtin' ? '餘溫自己的後端' : '';
        return '<article class="mc-mk" style="--dc:' + d.c + '"><header><span class="mc-mki">' + svg(IC.star) + '</span><div><b>' + esc(m.n) + '</b><small>' + esc(d.z) + ' · ' + esc(d.n) + '</small></div>' +
          '<button type="button" class="mc-fav' + (on ? ' on' : '') + '" data-fav="' + m.id + '" aria-pressed="' + on + '" aria-label="收藏">' + svg(IC.heart) + '</button></header>' +
          '<p>' + esc(m.how) + '</p>' +
          (m.tr || m.cred || m.src ? '<dl class="mc-mkd">' + (origin ? '<dt>來源</dt><dd>' + esc(origin) + '</dd>' : '') + (m.tr ? '<dt>傳輸</dt><dd>' + esc(m.tr) + '</dd>' : '') + (m.cred ? '<dt>憑證</dt><dd>' + esc(m.cred) + '</dd>' : '') +
            (m.src ? '<dt>倉庫</dt><dd><a href="' + esc(m.src) + '" target="_blank" rel="noopener noreferrer">' + esc(m.src.replace(/^https:\/\/github\.com\//, '')) + '</a></dd>' : '') + '</dl>' : '') +
          '<footer><span class="mc-badge ' + badge[1] + '">' + esc(badge[0]) + '</span>' +
          (m.builtin ? '<button type="button" class="mc-btn sm ghost" data-a="srv" data-sid="' + m.builtin + '">' + svg(IC.eye) + '看工具</button>' :
           m.kind === 'server' || m.kind === 'self' || m.kind === 'official' ? '<button type="button" class="mc-btn sm" data-a="mk-add" data-id="' + m.id + '">' + svg(IC.plus) + (m.preset ? '一鍵新增' : '加進來') + '</button>' : m.kind === 'device' ? '<button type="button" class="mc-btn sm ghost" data-a="go-phone">' + svg(IC.ext) + '打開</button>' : '') +
          '</footer></article>';
      }).join('') : '<p class="mc-empty">' + (cat.k === 'fav' ? '還沒有收藏' : '找不到符合的服務') + '</p>') + '</div>';
  };

  /* ===== 角色授權 ===== */
  function loadChars() {
    if (S.chars) return;
    S.chars = 'loading';
    Promise.resolve().then(function () { return W.api('/api/characters'); }).then(function (r) {
      var a = Array.isArray(r) ? r : (r && (r.characters || r.items)) || [];
      S.chars = a.filter(function (c) { return c && c.id; }).map(function (c) { return { id: String(c.id), name: c.name || '角色', avatar: c.avatar || c.avatarUrl || '' }; });
    }, function () { S.chars = []; }).then(function () { if (S.tab === 'roles') paint(); });
  }
  PAGES.roles = function () {
    loadChars();
    var chars = Array.isArray(S.chars) ? S.chars : [];
    var sv = allServers().filter(function (s) { return (s.tools || []).length; });
    var cur = S.cid;
    var who = cur === '*' ? '所有角色（預設）' : ((chars.filter(function (c) { return c.id === cur; })[0] || {}).name || '角色');
    var total = 0, allowed = 0;
    sv.forEach(function (s) { (s.tools || []).forEach(function (x) { total++; if (level(cur, s.id, x) > 0) allowed++; }); });
    return '<section class="mc-hero sm"><h1>角色專屬權限</h1><p>每個角色可以有不同的工具權限。沒有單獨設定的角色，用「所有角色」那份。全域的七項權限（萬物互聯）優先：那邊關掉的，這裡開了也不能用。</p></section>' +
      '<div class="mc-who">' + '<button type="button" class="mc-chip' + (cur === '*' ? ' on' : '') + '" data-cid="*">所有角色</button>' +
      (S.chars === 'loading' ? '<span class="mc-dim">讀取角色中…</span>' : chars.length ? chars.map(function (c) { return '<button type="button" class="mc-chip' + (cur === c.id ? ' on' : '') + '" data-cid="' + esc(c.id) + '">' + esc(c.name) + '</button>'; }).join('') : '<span class="mc-dim">沒連上餘溫後端，讀不到角色清單；先設定「所有角色」。</span>') + '</div>' +
      '<div class="mc-lvkey">' + LV.map(function (l) { return '<span><b>' + esc(l.n) + '</b>' + esc(l.d) + '</span>'; }).join('') + '<span class="warn"><b>永遠另外確認</b>付款、下單、對外發訊息、刪除資料：最多 L3，每次都要你按確認</span></div>' +
      '<h2 class="mc-h2">' + esc(who) + ' <small>已允許 ' + allowed + ' / ' + total + ' 項工具權限</small></h2>' +
      (sv.length ? sv.map(function (s) {
        return '<div class="mc-rgrp"><h4>' + esc(s.name || s.url) + (s.on ? '' : ' <small>（已停用）</small>') + '</h4>' + s.tools.map(function (x) {
          var lv = level(cur, s.id, x), mx = maxLv(x);
          return '<div class="mc-rrow"><span><b class="mono">' + esc(x.name) + '</b><small>' + esc(needName(x)) + (sensitive(x) ? ' · 每次確認' : '') + '</small></span>' +
            '<div class="mc-seg" role="radiogroup" aria-label="' + esc(x.name) + '">' + [0, 1, 2, 3, 4].map(function (v) {
              return '<button type="button" role="radio" aria-checked="' + (lv === v) + '" class="' + (lv === v ? 'on lv' + v : '') + '"' + (v > mx ? ' disabled title="這類操作最多 L3"' : '') + ' data-lv="' + v + '" data-sid="' + esc(s.id) + '" data-tool="' + esc(x.name) + '">L' + v + '</button>';
            }).join('') + '</div></div>';
        }).join('') + '</div>';
      }).join('') : '<div class="mc-note"><b>還沒有探索到任何工具。</b>權限是照「真的工具」一項一項設的；先到開發者控制台加一台 Server 並測試連線。<button type="button" class="mc-btn sm" data-tab="dev">去加一台</button></div>') +
      '<p class="mc-dim">這份設定存在這台裝置上。聊天室裡 TA 用工具時要照這份檢查——那一段還沒接進聊天，目前工作流與測試會用到。</p>';
  };

  /* ===== 自動化工作流 ===== */
  var TRIG = { manual: '手動執行', daily: '每天定時', every: '每隔幾分鐘', cond: '條件：上一次結果包含文字' };
  PAGES.flows = function () {
    var fl = flows(), tools = allTools();
    var run = S.flowRun;
    return '<section class="mc-hero sm"><h1>Automation</h1><p>觸發條件 → 一串工具步驟。每一步都過權限與確認；隨時可以取消。定時觸發只有在這個頁面開著時才會跑（還沒有雲端排程）。</p></section>' +
      '<div class="mc-acts top"><button type="button" class="mc-btn" data-a="flow-new">' + svg(IC.plus) + '新增工作流</button></div>' +
      (run ? '<div class="mc-run">' + (C ? C.render('progress', { title: run.name + (run.done ? (run.cancelled ? '（已取消）' : '（結束）') : '（執行中）'), steps: run.steps }, { source: '工作流 · 真實執行' }) : '') +
        (run.done ? '<button type="button" class="mc-btn sm ghost" data-a="run-clear">收起</button>' : '<button type="button" class="mc-btn sm warn" data-a="run-cancel">' + svg(IC.stop) + '取消執行</button>') + (run.err ? '<p class="mc-err">' + esc(run.err) + '</p>' : '') + '</div>' : '') +
      (fl.length ? fl.map(function (f) {
        return '<article class="mc-flow' + (f.on ? '' : ' off') + '"><div class="mc-fgraph">' +
          '<span class="fn trig">' + svg(IC.target) + esc(TRIG[f.trig] || '') + (f.trig === 'daily' ? ' ' + esc(f.at || '') : f.trig === 'every' ? ' ' + (f.mins | 0) + ' 分' : f.trig === 'cond' ? '「' + esc(f.word || '') + '」' : '') + '</span>' +
          (f.steps || []).map(function (st) { var ok = tools.some(function (x) { return x.sid === st.sid && x.name === st.tool; }); return '<i class="fa"></i><span class="fn' + (ok ? '' : ' miss') + '">' + esc(st.tool) + (ok ? '' : ' · 未連接') + '</span>'; }).join('') +
          '</div><footer><b>' + esc(f.name) + '</b><span class="mc-dim">' + (f.last ? '上次：' + when(f.last) : '還沒跑過') + '</span>' +
          '<button type="button" class="mc-ic sm" data-a="flow-run" data-id="' + f.id + '" aria-label="執行">' + svg(IC.play) + '</button>' +
          '<button type="button" class="mc-ic sm" data-a="flow-edit" data-id="' + f.id + '" aria-label="編輯">' + svg(IC.edit) + '</button>' +
          '<button type="button" class="mc-switch' + (f.on ? ' on' : '') + '" data-a="flow-tog" data-id="' + f.id + '" aria-pressed="' + !!f.on + '" aria-label="啟用"><i></i></button></footer></article>';
      }).join('') : '<p class="mc-empty">還沒有工作流</p>');
  };
  function flowEditor(f) {
    var tools = allTools();
    f = f || { id: '', name: '', trig: 'manual', at: '08:00', mins: 30, word: '', steps: [], on: true };
    var opts = function (sel) { return '<option value="">選一個工具…</option>' + tools.map(function (x) { var v = x.sid + '::' + x.name; return '<option value="' + esc(v) + '"' + (v === sel ? ' selected' : '') + '>' + esc(x.sname + ' · ' + x.name) + '</option>'; }).join(''); };
    var stepHtml = function (st, i) { return '<div class="mc-step" data-i="' + i + '"><span class="no">' + (i + 1) + '</span><div><select data-f="tool">' + opts(st.sid ? st.sid + '::' + st.tool : '') + '</select><textarea data-f="args" rows="2" placeholder=\'參數 JSON，例如 {"q":"拉麵"}\'>' + esc(st.args || '') + '</textarea></div><button type="button" class="mc-ic sm" data-a="step-del" aria-label="刪除這一步">' + svg(IC.x) + '</button></div>'; };
    openSheet('<div class="mc-sh mc-form"><h3>' + (f.id ? '編輯工作流' : '新增工作流') + '</h3>' +
      '<label>名稱<input id="ffn" value="' + esc(f.name) + '" maxlength="40" placeholder="例如：早上看看今天的行程"></label>' +
      '<label>觸發<select id="fft">' + Object.keys(TRIG).map(function (k) { return '<option value="' + k + '"' + (f.trig === k ? ' selected' : '') + '>' + TRIG[k] + '</option>'; }).join('') + '</select></label>' +
      '<div class="mc-row"><label>每天幾點<input id="ffa" type="time" value="' + esc(f.at || '08:00') + '"></label><label>每隔（分鐘）<input id="ffm" type="number" min="5" max="1440" value="' + (f.mins | 0 || 30) + '"></label></div>' +
      '<label>條件文字（上一次第一步的結果包含這段文字才繼續）<input id="ffw" value="' + esc(f.word || '') + '"></label>' +
      '<h4>步驟</h4>' + (tools.length ? '' : '<p class="mc-empty">還沒有任何探索到的工具，先到開發者控制台加 Server。</p>') +
      '<div id="ffsteps">' + (f.steps.length ? f.steps : [{}]).map(stepHtml).join('') + '</div>' +
      '<button type="button" class="mc-btn sm ghost" data-a="step-add">' + svg(IC.plus) + '加一步</button>' +
      '<div class="mc-acts">' + (f.id ? '<button type="button" class="mc-btn ghost warn" data-a="flow-del">' + svg(IC.trash) + '刪除</button>' : '') + '<button type="button" class="mc-btn" data-a="flow-save">儲存</button></div></div>', function (a, el) {
      var box = document.getElementById('ffsteps');
      if (a === 'step-add') { var div = document.createElement('div'); div.innerHTML = stepHtml({}, box.children.length); box.appendChild(div.firstChild); return true; }
      if (a === 'step-del') { var row = el.closest('.mc-step'); if (row && box.children.length > 1) row.remove(); return true; }
      if (a === 'flow-del') { saveFlows(flows().filter(function (x) { return x.id !== f.id; })); closeSheet(); paint(); toast('已刪除'); return true; }
      if (a === 'flow-save') {
        var steps = [], bad = '';
        Array.prototype.forEach.call(box.querySelectorAll('.mc-step'), function (r) {
          var v = r.querySelector('[data-f="tool"]').value, ar = r.querySelector('[data-f="args"]').value.trim();
          if (!v) return;
          if (ar) { try { JSON.parse(ar); } catch (e) { bad = '第 ' + (steps.length + 1) + ' 步的參數不是正確的 JSON'; } }
          var p = v.split('::'); steps.push({ sid: p[0], tool: p.slice(1).join('::'), args: ar });
        });
        if (bad) { toast(bad); return true; }
        var nf = { id: f.id || uid(), name: document.getElementById('ffn').value.trim() || '未命名工作流', trig: document.getElementById('fft').value, at: document.getElementById('ffa').value, mins: Math.max(5, +document.getElementById('ffm').value || 30), word: document.getElementById('ffw').value.trim(), steps: steps, on: f.id ? f.on : true, last: f.last || 0 };
        var all = flows(), i = -1; all.forEach(function (x, n) { if (x.id === nf.id) i = n; });
        if (i >= 0) all[i] = nf; else all.unshift(nf);
        saveFlows(all); closeSheet(); paint(); toast('已儲存'); return true;
      }
    });
  }
  function runFlow(id) {
    var f = flows().filter(function (x) { return x.id === id; })[0];
    if (!f) return;
    if (S.flowRun && !S.flowRun.done) { toast('有一個工作流正在跑，先取消它'); return; }
    if (!f.steps || !f.steps.length) { toast('這個工作流沒有步驟'); return; }
    var run = S.flowRun = { id: f.id, name: f.name, steps: f.steps.map(function (s) { return { title: s.tool, state: 'wait' }; }), done: false, cancelled: false, err: '' };
    var cancelled = function () { return run.cancelled; };
    var i = 0, firstText = '';
    function next() {
      if (run.cancelled) { run.steps.forEach(function (s) { if (s.state === 'wait' || s.state === 'run') s.state = 'skip'; }); return finish(); }
      if (i >= f.steps.length) return finish();
      var st = f.steps[i], ui = run.steps[i];
      if (i === 1 && f.trig === 'cond' && f.word && firstText.indexOf(f.word) < 0) { run.err = '第一步的結果沒有「' + f.word + '」，後面的步驟不執行'; run.steps.slice(1).forEach(function (s) { s.state = 'skip'; }); return finish(); }
      ui.state = 'run'; if (S.tab === 'flows') paint();
      var args = {}; try { args = st.args ? JSON.parse(st.args) : {}; } catch (e) { args = {}; }
      return exec(st.sid, st.tool, args, { who: '工作流「' + f.name + '」', cid: S.cid !== '*' ? S.cid : '', cancelled: cancelled }).then(function (r) {
        ui.state = r.ok ? 'done' : 'fail';
        if (i === 0) firstText = String(r.text || '');
        if (!r.ok) { run.err = '「' + st.tool + '」回報失敗：' + String(r.text || '').slice(0, 160); return finish(); }
        i++; return next();
      }, function (e) {
        ui.state = run.cancelled ? 'skip' : 'fail'; run.err = (e && e.message) || '失敗';
        run.steps.slice(i + 1).forEach(function (s) { s.state = 'skip'; });
        return finish();
      });
    }
    function finish() {
      run.done = true;
      var all = flows(); all.forEach(function (x) { if (x.id === f.id) x.last = Date.now(); }); saveFlows(all);
      if (S.tab === 'flows') paint();
    }
    go('flows');
    next();
  }
  // 定時觸發：只在這頁開著時跑；每 30 秒看一次
  var lastTick = {};
  setInterval(function () {
    var now = new Date(), hm = ('0' + now.getHours()).slice(-2) + ':' + ('0' + now.getMinutes()).slice(-2);
    flows().forEach(function (f) {
      if (!f.on || S.flowRun && !S.flowRun.done) return;
      if (f.trig === 'daily' && f.at === hm && lastTick[f.id] !== hm) { lastTick[f.id] = hm; runFlow(f.id); }
      if (f.trig === 'every' && Date.now() - (f.last || 0) >= (f.mins | 0 || 30) * 60000 && f.last) runFlow(f.id);
    });
  }, 30000);

  /* ===== 開發者控制台 ===== */
  PAGES.dev = function () {
    var sv = M.servers();
    var e = S.editing;
    return '<section class="mc-hero sm"><h1>Developer Console</h1><p>加入、編輯、停用、刪除 MCP Server。「測試連線」會真的送 initialize 與 tools/list，畫面上是對方實際的回應或實際的錯誤。</p></section>' +
      (e ? serverForm(e) : '<div class="mc-acts top"><button type="button" class="mc-btn" data-a="srv-new">' + svg(IC.plus) + '新增 MCP Server</button></div>') +
      '<h2 class="mc-h2">Server（' + sv.length + '）</h2>' +
      (sv.length ? sv.map(function (s) {
        var ok = s.on && (s.tools || []).length && !s.err;
        return '<article class="mc-srv' + (s.on ? '' : ' off') + '"><i class="mc-dot ' + (ok ? 'ok' : s.on ? 'no' : 'off') + '"></i><div><b>' + esc(s.name || 'MCP Server') + '</b><small class="mono">' + esc(s.url || '') + '</small>' +
          '<small>' + esc(trName(s.transport)) + ' · ' + esc(s.via === 'direct' ? '直連' : '轉送') + ' · ' + esc(ok ? s.tools.length + ' 個工具' : !s.on ? '已停用' : s.err ? '錯誤' : '未連接') + (s.okAt ? ' · ' + when(s.okAt) + '測過' : '') + '</small>' +
          (s.err && s.on ? '<p class="mc-err">' + esc(s.err) + '</p>' : '') + '</div>' +
          '<div class="mc-srvact"><button type="button" class="mc-switch' + (s.on ? ' on' : '') + '" data-a="srv-tog" data-sid="' + esc(s.id) + '" aria-pressed="' + !!s.on + '" aria-label="啟用"><i></i></button>' +
          '<button type="button" class="mc-ic sm" data-a="srv-edit" data-sid="' + esc(s.id) + '" aria-label="編輯">' + svg(IC.edit) + '</button>' +
          '<button type="button" class="mc-ic sm" data-a="srv-del" data-sid="' + esc(s.id) + '" aria-label="刪除">' + svg(IC.trash) + '</button></div></article>';
      }).join('') : '<p class="mc-empty">還沒有 Server</p>') +
      '<div class="mc-note dim"><b>關於傳輸方式</b>Streamable HTTP 是現在建議的方式，經 Supabase「mcp」轉送函式連線（對方不用開 CORS，金鑰不經過餘溫自己的伺服器）。舊版 SSE 目前只能檢查連得上，還不能呼叫工具。STDIO 是你電腦上的程序，瀏覽器碰不到，要用 <code>node tools/mcp-bridge/bridge.mjs --port 8790 --token 自己取一組字 -- &lt;啟動指令&gt;</code> 包成 HTTP，再開一條 HTTPS 通道。</div>';
  };
  function serverForm(e) {
    var isNew = !e.id;
    var authType = e.authType || (e.auth ? 'bearer' : 'none');
    return '<form class="mc-form mc-card" id="mcsf" autocomplete="off" onsubmit="return false">' +
      '<h3>' + (isNew ? '新增 MCP Server' : '編輯 ' + esc(e.name || 'Server')) + '</h3>' +
      '<label>伺服器名稱<input name="name" maxlength="40" value="' + esc(e.name || '') + '" placeholder="例如：我的天氣服務" required></label>' +
      '<label>伺服器描述<input name="desc" maxlength="120" value="' + esc(e.desc || '') + '"></label>' +
      '<div class="mc-row"><label>傳輸協定<select name="transport"><option value="http"' + (e.transport !== 'sse' && e.transport !== 'stdio' ? ' selected' : '') + '>Streamable HTTP（遠端服務）</option><option value="sse"' + (e.transport === 'sse' ? ' selected' : '') + '>SSE（舊版相容）</option><option value="stdio"' + (e.transport === 'stdio' ? ' selected' : '') + '>STDIO（本地程序）</option></select></label>' +
      '<label>領域<select name="dom"><option value="">自動判斷</option>' + DOMS.map(function (d) { return '<option value="' + d.k + '"' + (e.dom === d.k ? ' selected' : '') + '>' + esc(d.z + ' · ' + d.n) + '</option>'; }).join('') + '</select></label></div>' +
      '<label data-for="http sse">Server URL<input name="url" type="url" inputmode="url" value="' + esc(splitKey(e.url).base) + '" placeholder="https://example.com/mcp"></label>' +
      '<label class="mc-tok" data-for="urlkey">網址裡的金鑰（key=，例如滴滴 MCP KEY）<span><input name="urlkey" type="password" autocomplete="new-password" spellcheck="false" value="' + esc(splitKey(e.url).key) + '" placeholder="只存在這台裝置上"><button type="button" class="mc-ic sm" data-a="tok-eye" aria-label="顯示／隱藏">' + svg(IC.eye) + '</button></span></label>' +
      '<label data-for="stdio">啟動指令（只用來產生橋接器的指令，餘溫不會執行它）<input name="cmd" value="' + esc(e.cmd || '') + '" placeholder="npx -y @modelcontextprotocol/server-filesystem ~/Documents"></label>' +
      '<p class="mc-stdio" data-for="stdio">瀏覽器沒辦法啟動本機程序。在你的電腦上執行：<code id="mccmd"></code>然後開一條 HTTPS 通道（Cloudflare Tunnel、ngrok），把那個網址改用 Streamable HTTP 加進來。</p>' +
      '<div class="mc-row" data-for="http sse"><label>連線方式<select name="via"><option value="relay"' + (e.via !== 'direct' ? ' selected' : '') + '>經轉送函式（建議）</option><option value="direct"' + (e.via === 'direct' ? ' selected' : '') + '>瀏覽器直連（對方要開 CORS）</option></select></label>' +
      '<label>連線逾時（秒）<input name="ms" type="number" min="5" max="120" value="' + (e.ms || 30) + '"></label></div>' +
      '<label data-for="http sse">身份驗證<select name="authType"><option value="oauth"' + (authType === 'oauth' ? ' selected' : '') + '>OAuth 授權（還沒做）</option><option value="bearer"' + (authType === 'bearer' ? ' selected' : '') + '>Bearer Token</option><option value="none"' + (authType === 'none' ? ' selected' : '') + '>無身份驗證</option></select></label>' +
      '<label class="mc-tok" data-for="bearer">Bearer Token<span><input name="auth" type="password" autocomplete="new-password" spellcheck="false" value="' + esc(e.auth || '') + '" placeholder="只存在這台裝置上"><button type="button" class="mc-ic sm" data-a="tok-eye" aria-label="顯示／隱藏">' + svg(IC.eye) + '</button></span></label>' +
      '<p class="mc-dim" data-for="bearer">Token 只存在這台裝置的瀏覽器裡（localStorage），不會上傳到餘溫，也不會放進 TA 的對話內容。呼叫時才交給轉送函式帶給對方，轉送函式不記錄它。換裝置要重填。</p>' +
      '<div id="mctest" class="mc-test" aria-live="polite"></div>' +
      '<div class="mc-acts"><button type="button" class="mc-btn ghost" data-a="srv-cancel">取消</button><button type="button" class="mc-btn ghost" data-a="srv-test">' + svg(IC.plug) + '測試連線</button><button type="button" class="mc-btn" data-a="srv-save">' + (isNew ? '新增伺服器' : '儲存') + '</button></div></form>';
  }
  // https://…?key=XXX → { base: 'https://…?key=', key: 'XXX' }
  function splitKey(u) { var m = /^(.*[?&]key=)([^&#]*)(.*)$/i.exec(String(u || '')); return m && !m[3] ? { base: m[1], key: decodeURIComponent(m[2]) } : { base: String(u || ''), key: '' }; }
  function formRead() {
    var f = document.getElementById('mcsf'); if (!f) return null;
    var g = function (n) { var el = f.elements[n]; return el ? el.value.trim() : ''; };
    var base = S.editing && S.editing.id ? M.server(S.editing.id) || {} : {};
    var s = Object.assign({}, base, { name: g('name'), desc: g('desc'), transport: g('transport'), dom: g('dom'), url: g('url'), cmd: g('cmd'), via: g('via') || 'relay', ms: Math.max(5, Math.min(120, +g('ms') || 30)), authType: g('authType') });
    s.auth = s.authType === 'bearer' ? g('auth') : '';
    if (/[?&]key=$/i.test(s.url)) s.url += encodeURIComponent(g('urlkey'));
    if (base.url && base.url !== s.url) { s.tools = []; s.info = null; s.session = ''; }
    if (s.on == null) s.on = true;
    return s;
  }
  function formSync() {
    var f = document.getElementById('mcsf'); if (!f) return;
    var tr = f.elements.transport.value, au = f.elements.authType.value;
    Array.prototype.forEach.call(f.querySelectorAll('[data-for]'), function (el) {
      var fr = el.getAttribute('data-for').split(' ');
      var show = fr.indexOf(tr) >= 0 || (fr[0] === 'bearer' && au === 'bearer' && tr !== 'stdio') || (fr[0] === 'urlkey' && tr !== 'stdio' && /[?&]key=$/i.test(f.elements.url.value.trim()));
      el.hidden = !show;
    });
    var cmd = document.getElementById('mccmd');
    if (cmd) cmd.textContent = 'node tools/mcp-bridge/bridge.mjs --port 8790 --token <自己取一組字> -- ' + (f.elements.cmd.value.trim() || '<啟動指令>');
  }
  function testUI(s) {
    var box = document.getElementById('mctest'); if (!box) return;
    box.innerHTML = '<p class="mc-dim">' + svg('<path d="M12 4a8 8 0 1 0 8 8"/>', 'spin') + '正在送 initialize…</p>';
    testServer(s).then(function (r) {
      if (!document.getElementById('mctest')) return;
      if (r.ok) {
        box.innerHTML = '<div class="mc-res ok"><b>' + svg(IC.ok) + '連上了 · ' + r.ms + ' ms</b>' +
          '<dl class="mc-dl"><dt>Server</dt><dd>' + esc(((r.info && r.info.name) || '（沒寫名字）') + ' ' + ((r.info && r.info.version) || '')) + '</dd><dt>協定版本</dt><dd class="mono">' + esc((r.info && r.info.proto) || '—') + '</dd><dt>能力</dt><dd>' + esc(((r.info && r.info.caps) || []).join('、') || '—') + '</dd><dt>工具</dt><dd>' + r.tools.length + ' 個</dd></dl>' +
          (r.tools.length ? '<ul class="mc-tl">' + r.tools.slice(0, 12).map(function (x) { return '<li><b class="mono">' + esc(x.name) + '</b><em class="mc-need n-' + esc(x.need) + '">' + esc(needName(x)) + '</em></li>'; }).join('') + (r.tools.length > 12 ? '<li class="mc-dim">還有 ' + (r.tools.length - 12) + ' 個</li>' : '') + '</ul>' : '') + '</div>';
      } else {
        box.innerHTML = '<div class="mc-res no"><b>' + svg(IC.x) + (r.partial ? '部分成功' : '沒有連上') + (r.ms != null ? ' · ' + r.ms + ' ms' : '') + '</b><p>' + esc(r.err) + '</p></div>';
      }
      if (s.id) { M.putServer(s); }
      S.editing = s;
    });
  }

  /* ===== 執行紀錄 ===== */
  PAGES.logs = function () {
    var cs = calls(), lg = M.logs();
    var real = cs.filter(function (c) { return c.ms != null; });
    var ok = real.filter(function (c) { return c.ok; }).length;
    var avg = real.length ? Math.round(real.reduce(function (n, c) { return n + c.ms; }, 0) / real.length) : 0;
    var byTool = {};
    real.forEach(function (c) { var k = (c.sname || '') + ' · ' + c.tool; byTool[k] = byTool[k] || { n: 0, ok: 0, ms: 0 }; byTool[k].n++; if (c.ok) byTool[k].ok++; byTool[k].ms += c.ms; });
    var top = Object.keys(byTool).sort(function (a, b) { return byTool[b].n - byTool[a].n; }).slice(0, 8);
    return '<section class="mc-hero sm"><h1>Execution Log</h1><p>只記真的發生過的呼叫：測試連線、工作流、工具卡片的每一次請求。</p></section>' +
      (real.length ? '<div class="mc-stats"><div class="mc-stat"><small>呼叫次數</small><b>' + real.length + '</b><em>最近 300 筆</em></div><div class="mc-stat"><small>成功率</small><b>' + Math.round(ok * 100 / real.length) + '<i>%</i></b><em>' + ok + ' 次成功</em></div><div class="mc-stat"><small>平均延遲</small><b>' + avg + '<i>ms</i></b><em>從送出到拿到回應</em></div></div>' +
        '<h2 class="mc-h2">工具使用統計</h2><div class="mc-bars">' + top.map(function (k) { var b = byTool[k], mx = byTool[top[0]].n; return '<div class="mc-barrow"><span class="mono">' + esc(k) + '</span><i><b style="width:' + Math.round(b.n * 100 / mx) + '%"></b></i><em>' + b.n + ' 次 · ' + Math.round(b.ok * 100 / b.n) + '% · ' + Math.round(b.ms / b.n) + 'ms</em></div>'; }).join('') + '</div>'
        : '<div class="mc-note"><b>還沒有任何真實的呼叫。</b>加一台 Server 並測試連線之後，這裡會出現延遲與成功率。</div>') +
      '<div class="mc-acts top"><h2 class="mc-h2">最近</h2>' + (cs.length ? '<button type="button" class="mc-btn sm ghost" data-a="log-clear">清除紀錄</button>' : '') + '</div>' +
      (cs.length ? '<ol class="mc-log">' + cs.slice(0, 60).map(function (c) {
        return '<li class="' + (c.ok ? 'ok' : 'no') + '"><i></i><div><b><span class="mono">' + esc(c.tool) + '</span> <small>' + esc(c.sname || '') + '</small></b><small>' + esc(c.note || '') + '</small></div><em>' + (c.ms != null ? c.ms + 'ms · ' : '') + esc(when(c.at)) + '</em></li>';
      }).join('') + '</ol>' : '<p class="mc-empty">空的</p>') +
      (lg.length ? '<h2 class="mc-h2">萬物互聯的操作紀錄</h2><ol class="mc-log">' + lg.slice(0, 20).map(function (c) { return '<li class="' + (c.ok ? 'ok' : 'no') + '"><i></i><div><b class="mono">' + esc(c.tool || c.kind) + '</b><small>' + esc(c.note || '') + '</small></div><em>' + esc(when(c.at)) + '</em></li>'; }).join('') + '</ol>' : '');
  };

  /* ===== 工具卡片 ===== */
  PAGES.cards = function () {
    if (!C) return '<p class="mc-empty">卡片元件沒有載入</p>';
    return '<section class="mc-hero sm"><h1>Chat Tool Cards</h1><p>TA 在聊天室用了工具之後，結果用卡片顯示。下面全部是<b>示範資料</b>，不是真的服務回傳的東西；工具還沒回來之前，聊天室只能顯示「工具調用」狀態卡。</p></section>' +
      '<div class="mc-cards">' + C.TYPES.map(function (k) {
        var src = { calendar: 'Calendar MCP', weather: 'Weather MCP', confirm: '授權確認', progress: 'Automation MCP', music: 'Music MCP', route: 'Travel MCP', status: 'MCP Gateway' }[k];
        return '<div class="mc-cardcell"><small class="mc-k">' + esc(k) + '</small>' + C.render(k, C.DEMO[k], { demo: true, source: src }) + '</div>';
      }).join('') + '</div>';
  };

  /* ---------- 底部抽屜 ---------- */
  var sheetFn = null, sheetCancel = null;
  function openSheet(html, fn, onCancel) {
    sheetFn = fn || null; sheetCancel = onCancel || null;
    sheetWrap.innerHTML = '<div class="mc-scrim" data-a="sheet-x"></div><div class="mc-sheet" role="dialog" aria-modal="true"><button type="button" class="mc-ic sm mc-shx" data-a="sheet-x" aria-label="關閉">' + svg(IC.x) + '</button>' + html + '</div>';
    sheetWrap.hidden = false;
    requestAnimationFrame(function () { sheetWrap.classList.add('on'); });
  }
  function closeSheet(cancel) {
    var c = sheetCancel; sheetFn = null; sheetCancel = null;
    sheetWrap.classList.remove('on');
    setTimeout(function () { if (!sheetWrap.classList.contains('on')) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; } }, 260);
    if (cancel && c) c();
  }
  sheetWrap.addEventListener('click', function (e) {
    var el = e.target.closest('[data-a],[data-wmc]'); if (!el) return;
    var a = el.getAttribute('data-a') || el.getAttribute('data-wmc');
    if (a === 'sheet-x') { closeSheet(true); return; }
    if (sheetFn) sheetFn(a, el);
  });

  /* ---------- 星空背景 ---------- */
  var sky = document.getElementById('mcsky'), skyRaf = 0, stars = [];
  function sizeSky() {
    var dpr = Math.min(2, window.devicePixelRatio || 1), w = root.clientWidth, h = root.clientHeight;
    sky.width = w * dpr; sky.height = h * dpr; sky.style.width = w + 'px'; sky.style.height = h + 'px';
    var n = Math.round(w * h / 5200); stars = [];
    for (var i = 0; i < n; i++) stars.push({ x: Math.random() * w, y: Math.random() * h, r: Math.random() * 1.1 + 0.2, p: Math.random() * 6.28, s: 0.4 + Math.random() * 1.2 });
    drawSky(0);
  }
  function drawSky(ts) {
    var ctx = sky.getContext('2d'), dpr = sky.width / Math.max(1, root.clientWidth);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, sky.width, sky.height);
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i], a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(s.p + ts / 1000 * s.s));
      ctx.globalAlpha = a; ctx.fillStyle = i % 7 ? '#E8EDF6' : '#AEC8F5';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  var lastSky = 0;
  function loopSky(ts) { skyRaf = requestAnimationFrame(loopSky); if (ts - lastSky < 66) return; lastSky = ts; drawSky(ts); }
  function stopSky() { /* 星空一直在；這裡留給之後切頁時暫停 */ }
  function startSky() { if (skyRaf || calm()) return; skyRaf = requestAnimationFrame(loopSky); }
  document.addEventListener('visibilitychange', function () { if (document.hidden) { cancelAnimationFrame(skyRaf); skyRaf = 0; } else startSky(); });

  /* ---------- 事件 ---------- */
  function go(tab) { S.tab = tab; try { history.replaceState(null, '', '#' + tab); } catch (e) { /* 略過 */ } paint(); }
  root.addEventListener('click', function (e) {
    if (sheetWrap.contains(e.target)) return;
    var el = e.target.closest('[data-tab],[data-a],[data-cat],[data-fav],[data-cid],[data-lv],[data-dom]'); if (!el) return;
    if (el.hasAttribute('data-tab')) { if (el.getAttribute('data-tab') === 'dev' && !S.editing && el.closest('.mc-note')) S.editing = {}; go(el.getAttribute('data-tab')); return; }
    if (el.hasAttribute('data-cat')) { S.cat = el.getAttribute('data-cat'); paint(); return; }
    if (el.hasAttribute('data-fav')) { var id = el.getAttribute('data-fav'), fv = favs(), i = fv.indexOf(id); if (i >= 0) fv.splice(i, 1); else fv.push(id); lsSet(FK, fv); paint(); return; }
    if (el.hasAttribute('data-cid')) { S.cid = el.getAttribute('data-cid'); paint(); return; }
    if (el.hasAttribute('data-lv')) {
      var s = anyServer(el.getAttribute('data-sid')); if (!s) return;
      var tool = (s.tools || []).filter(function (x) { return x.name === el.getAttribute('data-tool'); })[0]; if (!tool) return;
      setLevel(S.cid, s.id, tool, +el.getAttribute('data-lv')); paint(); return;
    }
    if (el.hasAttribute('data-dom') && !el.hasAttribute('data-a')) { openDom(el.getAttribute('data-dom')); return; }
    var a = el.getAttribute('data-a');
    if (a === 'back') { if (S.editing && S.tab === 'dev') { S.editing = null; paint(); return; } W.back(); return; }
    if (a === 'zin') { zoomAt(1.3); return; }
    if (a === 'zout') { zoomAt(1 / 1.3); return; }
    if (a === 'zfit') { fitCam(); return; }
    if (a === 'mk-add') {
      var m = MARKET.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
      S.editing = m && m.preset ? Object.assign({ desc: (m.kind === 'official' ? '官方' : '社群／非官方') + ' · ' + (m.src || '') }, m.preset) : { name: m ? m.n : '', dom: m ? m.dom : '', desc: m ? m.how.slice(0, 120) : '', transport: m && m.kind === 'self' ? 'stdio' : 'http' };
      go('dev'); return;
    }
    if (a === 'go-phone') { try { W.go ? W.go('PhoneAgent.html') : (location.href = 'PhoneAgent.html'); } catch (er) { location.href = 'PhoneAgent.html'; } return; }
    if (a === 'srv') { openServer(el.getAttribute('data-sid')); return; }
    if (a === 'srv-new') { S.editing = {}; paint(); return; }
    if (a === 'srv-edit') { S.editing = M.server(el.getAttribute('data-sid')); paint(); return; }
    if (a === 'srv-cancel') { S.editing = null; paint(); return; }
    if (a === 'srv-del') {
      var sd = M.server(el.getAttribute('data-sid'));
      openSheet('<div class="mc-sh"><h3>刪除「' + esc(sd && sd.name || 'Server') + '」？</h3><p class="mc-p">會一起刪掉這台裝置上存的 Token 與探索到的工具；萬物互聯那邊也會不見。</p><div class="mc-acts"><button type="button" class="mc-btn ghost" data-a="sheet-x">取消</button><button type="button" class="mc-btn warn" data-a="yes">刪除</button></div></div>', function (x) {
        if (x === 'yes') { M.delServer(sd.id); closeSheet(); paint(); toast('已刪除'); }
      });
      return;
    }
    if (a === 'srv-tog') { var st = M.server(el.getAttribute('data-sid')); if (st) { st.on = !st.on; M.putServer(st); paint(); } return; }
    if (a === 'tok-eye') { var inp = el.parentNode.querySelector('input'); inp.type = inp.type === 'password' ? 'text' : 'password'; return; }
    if (a === 'srv-test') { var s1 = formRead(); if (!s1) return; testUI(s1); return; }
    if (a === 'srv-save') {
      var s2 = formRead(); if (!s2) return;
      if (!s2.name) { toast('先填伺服器名稱'); return; }
      if (s2.transport !== 'stdio' && !/^https?:\/\//i.test(s2.url)) { toast('填一個 https:// 開頭的網址'); return; }
      if (S.editing && S.editing.tools && !s2.tools) s2.tools = S.editing.tools;
      if (S.editing && S.editing.info && !s2.info) s2.info = S.editing.info;
      M.putServer(s2); S.editing = null; paint(); toast('已儲存');
      M.log({ kind: 'connect', sid: s2.id, ok: true, note: '在 MCP 控制中心儲存' });
      return;
    }
    if (a === 'flow-new') { flowEditor(null); return; }
    if (a === 'flow-edit') { flowEditor(flows().filter(function (x) { return x.id === el.getAttribute('data-id'); })[0]); return; }
    if (a === 'flow-tog') { var all = flows(); all.forEach(function (x) { if (x.id === el.getAttribute('data-id')) x.on = !x.on; }); saveFlows(all); paint(); return; }
    if (a === 'flow-run') { runFlow(el.getAttribute('data-id')); return; }
    if (a === 'run-cancel') { if (S.flowRun) { S.flowRun.cancelled = true; S.flowRun.err = '你取消了；已經送出的那一步無法收回，後面的不會再執行'; paint(); } return; }
    if (a === 'run-clear') { S.flowRun = null; paint(); return; }
    if (a === 'log-clear') { lsSet(CK, []); paint(); return; }
  });
  root.addEventListener('input', function (e) {
    if (e.target.id === 'mcq') { S.q = e.target.value; var pos = e.target.selectionStart; paint(); var q = document.getElementById('mcq'); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (er) { /* 略過 */ } } }
    if (e.target.closest && e.target.closest('#mcsf')) formSync();
  });
  root.addEventListener('change', function (e) { if (e.target.closest && e.target.closest('#mcsf')) formSync(); });
  document.addEventListener('warmth:lang', function () { TABS.forEach(function (x) { x.n = t('mcp.tab.' + x.k, x.n); }); document.getElementById('mcttl').textContent = t('mcp.title', '智能工具控制中心'); paint(); });

  // 從別的頁（萬物互聯）改了 Server，這頁跟著更新
  window.addEventListener('storage', function (e) { if (e.key && /^warmth\.(connect|mcp)\./.test(e.key) && !sheetWrap.classList.contains('on') && !S.editing) paint(); });

  /* ---------- 開始 ---------- */
  if (C && !document.getElementById('wmc-css')) { var st = document.createElement('style'); st.id = 'wmc-css'; st.textContent = C.css(); document.head.appendChild(st); }
  document.getElementById('mcttl').textContent = t('mcp.title', '智能工具控制中心');
  var _paint = paint;
  paint = function () { _paint(); if (S.tab === 'dev') formSync(); };
  sizeSky(); startSky();
  window.addEventListener('resize', function () { sizeSky(); });
  paint();
  M.ready().then(function (r) { relay = r; relayChip(); if (S.tab === 'overview') paint(); });
  probeBuiltin();
  relayChip();
})();
