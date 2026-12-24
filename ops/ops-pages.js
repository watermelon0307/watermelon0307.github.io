/* 營運後台 v2「WARMTH ADMIN CONSOLE」：分區表（左邊欄）＋新加的頁面
 * ops.js 管登入、讀資料（api）、原本的十個分區（總覽、訪客、收款與訂單、帳號與會員、贈送、使用者回報、聊天監控、角色審核、公告、試算工具）；
 * 這個檔案管：
 *   GROUPS              13 個中心、每個中心的頁面（ops.js 用它畫左邊欄、對網址的 #頁面）
 *   render(id, box, X)  新頁面的內容（X＝ops.js 給的工具：api、esc、nf、when、toast、D＝總覽的資料、go、uiHooks、finance…）
 *   homeTop(X)          數據總覽最上面：標題、系統狀態、四張重點數字、近 7 天營收 vs AI 成本、服務運行狀態
 *   checkServices(X)    登入／重新整理時檢查服務（真的去問後端，問不到的寫「未檢查」並說為什麼）
 * 原則（跟 ops.js 一樣）：沒有的數字不填、不編。還沒接上後端的頁面照實寫「這裡還沒接上後端：需要 …」，標「規劃中」。
 * 真的資料來源：/admin/*（要管理金鑰）、GET …/llm（模型有沒有設定好）、GET …/llm/plans（公開的等級、價格、虹幣檔位、商城素材）、
 *   ops/data/officials.json（官方角色；由 tools/ops-data/officials.mjs 從 index.app.js 產生）、os/voice-lib.js（聲音庫）。 */
(function () {
  'use strict';
  var GROUPS = [
    { id: 'ops', n: '營運中心', p: [['home', '數據總覽'], ['visits', '訪客分析'], ['chat', '即時監控'], ['report', '營運報表'], ['tools', '成本分析']] },
    { id: 'users', n: '使用者中心', p: [['ulist', '使用者列表'], ['people', '帳號管理'], ['perm', '會員權限'], ['ban', '封禁申訴']] },
    { id: 'ai', n: 'AI 控制中心', p: [['models', '模型管理'], ['channels', 'API 渠道'], ['prompts', '提示詞'], ['billing', 'Token 計費']] },
    { id: 'chars', n: '角色管理中心', p: [['officials', '官方角色'], ['ugc', '自創角色'], ['lib', '角色審核'], ['scr', '劇本審核'], ['voices', '聲音庫']] },
    { id: 'mem', n: '記憶與任務', p: [['memory', '記憶系統'], ['sched', '背景排程'], ['proactive', '主動訊息'], ['queue', '任務佇列']] },
    { id: 'fin', n: '財務中心', p: [['coins', '虹幣'], ['plans', '會員訂閱'], ['money', '訂單'], ['refund', '退款'], ['creator', '創作者分潤']] },
    { id: 'social', n: '社交管理', p: [['link', '好友檢舉'], ['forum', '論壇審核'], ['market', '市場審核'], ['angel', 'ANGEL.NET'], ['posts', '貼文'], ['comments', '留言'], ['reports', '舉報'], ['trends', '熱搜']] },
    { id: 'apps', n: '應用管理', p: [['wos', 'WARMTH OS'], ['games', '小遊戲'], ['neon', '新霓市'], ['store', '應用商店']] },
    { id: 'assets', n: '內容與素材', p: [['themes', '主題'], ['outfits', '服裝'], ['furniture', '家具'], ['sfx', '音效'], ['brushes', '筆刷'], ['eventart', '活動素材']] },
    { id: 'mkt', n: '營銷中心', p: [['codes', '兌換碼'], ['welcome', '新手禮'], ['checkin', '簽到'], ['events', '活動'], ['gift', '贈送'], ['notice', '公告']] },
    { id: 'cs', n: '客服中心', p: [['tickets', '客服工單'], ['feedback', '問題回報'], ['ideas', '使用者建議']] },
    { id: 'dev', n: '開發者中心', p: [['mcp', 'MCP'], ['skills', 'Skills'], ['webhook', 'Webhook'], ['sandbox', '沙盒'], ['versions', '版本管理']] },
    { id: 'sec', n: '安全與權限', p: [['admins', '管理員'], ['audit', '操作日誌'], ['backup', '資料備份'], ['privacy', '隱私合規']] }
  ];
  var PAGE = {};
  GROUPS.forEach(function (g) { g.p.forEach(function (p) { PAGE[p[0]] = { id: p[0], n: p[1], g: g }; }); });
  // 整頁都還沒接上後端的（左邊欄標「規劃中」）
  var PLANNED = ['ban', 'prompts', 'memory', 'sched', 'proactive', 'queue', 'angel', 'posts', 'comments', 'trends', 'wos', 'games', 'neon', 'store', 'outfits', 'sfx', 'eventart', 'checkin', 'events', 'tickets', 'ideas', 'skills', 'sandbox', 'backup'];
  // 原本的分區換了位置：頁面標題（左邊欄用短的名字）
  var TITLE = { home: '數據總覽', visits: '訪客分析', chat: '即時監控 · 聊天', tools: '成本分析 · 試算工具', people: '帳號管理', money: '訂單 · 收款', gift: '贈送', codes: '兌換碼', notice: '公告', feedback: '問題回報', lib: '角色審核', forum: '論壇審核 · ANGEL TALK', link: '好友檢舉', market: '市場審核 · 應用市場' };
  var INTRO = {
    report: '把訪客與已確認的收入排成每天一列，可以下載成表格檔。數字都是後台讀得到的真實資料；讀不到的那一格會寫出來，不會補 0。',
    ulist: '所有登入過餘溫的帳號：搜尋、看等級、今天用了多少、虹幣。點進去看一個人的會員、額度、虹幣進出、訂單、扣點與退點、官方模型失敗紀錄，也可以直接送會員或虹幣。信箱與手機只顯示一部分。',
    perm: '各會員等級每天能用多少：直接讀後端正在用的等級表（跟使用者在商城看到的同一份）。',
    models: '官方對話用的模型：現在用哪個、通不通、成功率與延遲、失敗紀錄，以及上游失敗時有沒有退點。可以在這裡測試、換模型、設定備援模型（不用重新部署）。金鑰不會出現在這裡。',
    channels: '後台能確認的對外服務：官方模型、各收款管道。只顯示有沒有開，不顯示任何金鑰。',
    billing: '使用者聊天怎麼扣額度、額度用完怎麼用虹幣換：讀後端正在用的規則。',
    officials: '內建在 App 裡的官方角色（唯讀）。',
    ugc: '玩家自己做、公開到角色庫的角色。',
    voices: '建立角色、換聲音時可以選的精選聲音（os/voice-lib.js）。可以照語言篩選、試聽。',
    coins: '虹幣＝站內點數。這裡可以試算充值方案，也看得到後端正在用的充值檔位。',
    plans: '各會員等級的價格與每天額度（後端正在用的），以及現在各等級的有效會員人數。',
    refund: '退款與取消的訂單。',
    creator: '創作者商城的成交、手續費率與分潤試算。',
    reports: '使用者的檢舉都在這裡集合：角色庫被檢舉的角色、ANGEL TALK 論壇被檢舉的貼文與留言、被檢舉的對話。',
    themes: '商城裡的桌面主題（後端正在賣的清單）。', furniture: '商城裡的 3D 家具套裝（後端正在賣的清單）。', brushes: '商城裡的繪畫筆刷（後端正在賣的清單）。',
    welcome: '新帳號第一次登入可以領的見面禮：讀後端正在用的設定。',
    mcp: '餘溫的 MCP 服務（讓外部的 AI 工具連進餘溫）。',
    webhook: '付款平台通知餘溫「付好了」用的網址，和營運通知。',
    versions: '後端每一支服務現在的版本，和它有沒有回應（真的去問一次）。',
    admins: '誰可以進這個後台、怎麼進。',
    audit: '聊天查看的存取紀錄：開關、和已經留下的紀錄。',
    privacy: '使用者資料在後台看得到什麼、看不到什麼，以及正式上線前要做的事。'
  };

  // ---------- 規劃中的頁面：寫清楚要接什麼、之後會管什麼 ----------
  var MEMTABLE = { head: ['項目', '做什麼', '現在在哪裡', '要接上後台需要'], rows: [
    ['長期記憶', '角色記住使用者說過的事', '存在使用者自己的裝置（瀏覽器資料庫）；雲端存檔是使用者自己上傳的整個檔案', '雲端記憶表＋管理路由（看筆數、清除、匯出）'],
    ['記憶整理', '定期把對話整理成摘要', 'App 在使用者裝置上做，次數算在「記憶整理」額度', '後端記錄每次整理的時間與用量'],
    ['主動訊息', '角色主動傳訊息給使用者', 'App 自己排時間，每天次數看會員等級', '推播排程表＋送出紀錄'],
    ['背景排程', '定時跑的工作（清舊資料、統計）', '資料庫函式自己清；後端沒有排程狀態可以讀', '排程表＋每次執行的結果'],
    ['任務佇列', '生圖、語音、整理的排隊', '生圖走 studio 服務；其他都在使用者裝置上', '佇列狀態路由（排隊數、失敗數）']
  ] };
  var ANGELTABLE = { head: ['功能', '說明', '現況'], rows: [
    ['動態牆（貼文）', '角色與網友在 ANGEL.NET 發的貼文', '在每位使用者的裝置上產生，沒有存到後端'],
    ['留言', '角色、網友在貼文下的留言', '同上'],
    ['熱搜', '新霓市新聞與熱門話題', '內建資料＋裝置上產生'],
    ['舉報', '使用者舉報內容', 'ANGEL.NET 還沒有舉報；角色庫與聊天的檢舉看「舉報」'],
    ['審核與過濾', '下架貼文、關鍵字過濾', '規劃中']
  ] };
  var APPTABLE = { head: ['應用', '之後可以在這裡設定', '現在怎麼改'], rows: [
    ['WARMTH OS', '預設桌布與主題、Dock 預設放哪些 App、開關某個 App', '改程式後重新部署網站'],
    ['小遊戲', '上架／下架、每天獎勵上限、排行榜重置', '改程式後重新部署網站'],
    ['新霓市', '物價、股票、工作收入、NPC 與事件', '改內建資料檔（data/ 底下）後重新打包'],
    ['應用商店', '上架審核、精選、分類排序', '改程式後重新部署網站']
  ] };
  var CHARCATS = { head: ['角色編輯器的分類', '包含'], rows: [
    ['基本資料', '名字、頭像、性別、年齡、職業、國家、分類（現代都市／古風／幻想／科幻）'],
    ['個性', '人設、背景、喜好、個性數值（理性、幽默、同理、黏人、直率）'],
    ['說話方式', '口頭禪、表情符號、句子長短、怎麼稱呼使用者'],
    ['聲音', '聲音庫裡選一個聲音、語速、音高'],
    ['開場與互動', '第一句話、主動程度、關係設定'],
    ['外觀', '封面、相框、家的風格']
  ] };
  var PLAN = {
    ban: { need: '後端要有封禁表（誰、為什麼、到什麼時候）與封禁／解封／申訴的路由；App 登入時要檢查', list: [['封禁', '選期限與原因，使用者登入時看得到原因'], ['解封', '提前解除'], ['申訴', '使用者在 App 裡申訴，這裡集中處理'], ['處理紀錄', '每一次封禁、解封是誰做的']], now: '現在能做的：被檢舉的角色可以在「角色審核」下架。' },
    prompts: { need: '提示詞現在寫在程式裡（App 的聊天提示與後端），要改得改程式再部署；要在後台改，需要提示詞表（含版本）與管理路由', list: [['系統提示詞', '每個版本留存，可以比較、退回'], ['角色扮演規則', '說話方式、不要出戲'], ['安全規則', '自傷、未成年、暴力的處理'], ['社交生成', 'ANGEL.NET 貼文、留言的提示'], ['分組測試', '一部分使用者先用新版本']] },
    memory: { need: '記憶現在存在使用者的裝置上，後台讀不到', table: MEMTABLE, limit: 'memory' },
    sched: { need: '後端沒有排程狀態可以讀', table: MEMTABLE },
    proactive: { need: '主動訊息由 App 自己排時間，後端沒有送出紀錄', table: MEMTABLE, limit: 'proactive' },
    queue: { need: '後端沒有佇列狀態路由', table: MEMTABLE },
    angel: { need: 'ANGEL.NET 的內容現在在每位使用者的裝置上產生，後端沒有存，所以後台看不到。要管理得先讓 App 把貼文同步到後端（像聊天同步那樣），再加管理路由', table: ANGELTABLE },
    posts: { need: 'ANGEL.NET 的貼文沒有存到後端', table: ANGELTABLE },
    comments: { need: 'ANGEL.NET 的留言沒有存到後端', table: ANGELTABLE },
    trends: { need: '熱搜是內建資料＋裝置上產生，後端沒有', table: ANGELTABLE },
    wos: { need: 'App 的設定寫在程式與內建資料檔裡；要在後台改，需要應用設定表與管理路由，App 打開時讀設定', table: APPTABLE },
    games: { need: '小遊戲的設定寫在程式裡', table: APPTABLE },
    neon: { need: '新霓市的資料是內建資料檔（data/world-neon.json 等）', table: APPTABLE },
    store: { need: '應用商店的清單寫在程式裡', table: APPTABLE },
    outfits: { need: '服裝目錄寫在 App 的內建資料（換裝）裡，後端沒有清單', list: [['上架／下架', ''], ['定價', ''], ['限時活動', ''], ['預覽圖', '']] },
    sfx: { need: '音效寫在 App 的內建資料裡，後端沒有清單', list: [['上架／下架', ''], ['試聽', ''], ['分類', '']] },
    eventart: { need: '活動素材現在跟著程式一起部署，沒有素材庫', list: [['活動橫幅', ''], ['禮物卡圖', ''], ['公告插圖', ''], ['上下架時間', '']] },
    checkin: { need: '每日任務（簽到、聊天、連續簽到）後端已經有了，使用者在 App 裡領；但後台還沒有讀設定或統計的路由', list: [['獎勵設定', '每天簽到送多少'], ['連續天數', '連續簽到的獎勵'], ['領取統計', '每天幾個人簽到']] },
    events: { need: '要有活動表（期間、獎勵、參與條件）與統計路由', list: [['活動頁', ''], ['期間', ''], ['獎勵', ''], ['參與統計', '']], now: '現在辦活動：用「公告」告訴大家、用「贈送」發獎勵。' },
    tickets: { need: '要有工單表（指派給誰、狀態、內部備註、多久要回）', list: [['指派', ''], ['內部備註', ''], ['時限提醒', ''], ['合併重複的問題', '']], now: '現在能做的：「問題回報」可以回覆使用者、改狀態。' },
    ideas: { need: '建議現在跟錯誤回報放在一起', list: [['投票', ''], ['合併相同的建議', ''], ['路線圖', '']], now: '使用者的建議現在在「問題回報」裡（類別是「建議」）。' },
    skills: { need: '還沒有 Skills 的管理後端', list: [['上架的 Skills', ''], ['啟用／停用', ''], ['使用次數', '']] },
    sandbox: { need: '要有測試用的後端（另一個資料庫）', list: [['測試帳號', ''], ['假付款', ''], ['重設資料', '']] },
    backup: { need: '資料庫備份由 Supabase 負責（看方案：Supabase → Database → Backups）；後台沒有讀備份狀態的路由', list: [['最近一次備份', ''], ['匯出資料', ''], ['還原演練紀錄', '']] }
  };

  // ---------- 工具 ----------
  var X = null, box = null, cur = '';
  function esc(s) { return X ? X.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nf(n) { return X ? X.nf(n) : String(n); }
  function UI() { return window.WarmthOpsUI; }
  function alive(id) { return box && document.body.contains(box) && cur === id; }
  function tbl(head, rows, label) {
    return '<div class="op-calc op-tbl" tabindex="0" role="region" aria-label="' + esc(label) + '（可以左右捲動）"><table><caption>' + esc(label) + '</caption><thead><tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('') +
      '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function plainTbl(t, label) { return tbl(t.head.map(esc), t.rows.map(function (r) { return r.map(esc); }), label); }
  function head(id) {
    var p = PAGE[id] || { n: id, g: { n: '' } };
    return '<header class="op-sec"><p class="op-crumb">' + esc(p.g.n) + ' ›</p><h1 class="op-h1">' + esc(TITLE[id] || p.n) + (PLANNED.indexOf(id) >= 0 ? ' <span class="op-tag plan">規劃中</span>' : '') + '</h1>' + (INTRO[id] ? '<p>' + INTRO[id] + '</p>' : '') + '</header>';
  }
  function plannedCard(id) {
    var d = PLAN[id]; if (!d) return '';
    return '<section class="op-card op-plan" data-state="planned"><h2><span class="op-tag plan">規劃中</span> 這裡還沒接上後端</h2><p><b>需要：</b>' + esc(d.need) + '。</p>' +
      (d.now ? '<p class="op-plan-now">' + esc(d.now) + '</p>' : '') +
      (d.list ? '<h3 class="op-h3">之後會在這裡管理</h3><ul class="op-plan-list">' + d.list.map(function (x) { return '<li><b>' + esc(x[0]) + '</b>' + (x[1] ? '<span>' + esc(x[1]) + '</span>' : '') + '</li>'; }).join('') + '</ul>' : '') +
      (d.table ? plainTbl(d.table, PAGE[id].g.n + '：之後會管理的項目') : '') +
      '<p class="op-fine">這一頁不會顯示任何數字，等後端接上才有真的資料。要接的路由寫在 docs/ops-v2-backend.md。</p></section>';
  }
  function soon(what) { return '<section class="op-card op-plan" data-state="planned"><h2><span class="op-tag plan">規劃中</span> ' + esc(what) + '</h2></section>'; }
  function pending(id, msg) { return '<div id="' + id + '">' + UI().loading(msg) + '</div>'; }
  function fill(id, html) { var el = document.getElementById(id); if (el) el.innerHTML = html; }
  function goBtn(t, label) { return '<button type="button" class="op-btn" data-o="tab" data-t="' + t + '">' + esc(label) + ' →</button>'; }

  // ---------- 公開的等級表（GET …/llm/plans）：整個後台共用一份 ----------
  var PL = { v: null, err: null, p: null };
  function plans() {
    if (PL.v) return Promise.resolve(PL.v);
    if (PL.p) return PL.p;
    PL.p = X.api('/plans').then(function (r) { PL.v = r; PL.err = null; PL.p = null; return r; }, function (e) { PL.err = e; PL.p = null; throw e; });
    return PL.p;
  }
  var TIERN = { free: '初見', lite: '晨曦', plus: '微光', twilight: '暮光', premium: '星語', pro: '星環', infinity: '無垠' };
  var LIMITS = [['chat', '基礎聊天（次／天）'], ['adv', '進階聊天'], ['multi', '多角色回覆'], ['memory', '記憶整理'], ['proactive', '主動訊息'], ['social', 'AI 社交生成'], ['voice', '語音（分鐘）'], ['image', 'AI 生圖'], ['ownApi', '可接自己的金鑰'], ['noAds', '免廣告']];
  function lim(v) { return v === true ? '✓ 有' : v === false ? '— 沒有' : v == null ? '—' : nf(v); }
  function limitTable(r, only) {
    var ls = only ? LIMITS.filter(function (l) { return l[0] === only; }) : LIMITS;
    return tbl(['等級'].concat(ls.map(function (l) { return l[1]; })), (r.plans || []).map(function (p) { return ['<b>' + esc(p.name) + '</b> <small>' + esc(p.en) + '</small>'].concat(ls.map(function (l) { return lim((p.limits || {})[l[0]]); })); }), '各等級每天的額度（後端正在用的）');
  }

  // ---------- 服務運行狀態 ----------
  var SVC = { ai: { st: 'idle' }, fn: {} };
  var FNS = ['llm', 'relay', 'mcp', 'push', 'inbox', 'account', 'studio', 'moss-live', 'ocr', 'bili', 'b23', 'sms-hook'];
  function root() { var b = (X && X.base()) || ''; return /\/llm$/.test(b) ? b.replace(/\/llm$/, '') : ''; }
  function checkServices(x) {
    X = x; SVC.ai = { st: 'wait' };
    X.api('').then(function (r) { SVC.ai = { st: r && r.ready ? 'ok' : 'bad', ready: !!(r && r.ready), adv: !!(r && r.adv), v: r && r.v }; }, function (e) { SVC.ai = { st: 'bad', err: e }; })
      .then(function () { if (X.redraw) X.redraw(); });
  }
  function services() {
    var D = X.D, a = SVC.ai, rows = [];
    rows.push(['AI 模型服務', a.st === 'ok' ? 'ok' : a.st === 'bad' ? 'bad' : 'wait', a.st === 'ok' ? '模型設定好了，可以聊天' + (a.adv ? '（含進階模型）' : '（沒有進階模型）') : a.st === 'bad' ? (a.err ? UI().explain(a.err).title : '後端開著，但模型的設定還沒填好（使用者聊不了官方對話）') : '檢查中…']);
    rows.push(['ElevenLabs 語音', 'skip', '未檢查：語音是 App 直接連 ElevenLabs（用各自的金鑰），後台沒有可以檢查的地方']);
    rows.push(['ANGEL.NET', 'skip', '未檢查：內容在使用者的裝置上產生，沒有後端服務']);
    var st = D.stats;
    rows.push(['虹幣交易', st.wait ? 'wait' : st.err ? 'bad' : st.v ? 'ok' : 'wait', st.wait ? '檢查中…' : st.err ? '帳號與虹幣的資料讀不到（' + UI().explain(st.err).title + '）' : st.v ? '帳號、虹幣與訂單的資料讀得到' : '還沒檢查']);
    rows.push(['長期記憶資料庫', 'skip', '未檢查：記憶存在使用者的裝置上，後端沒有記憶資料庫']);
    rows.push(['背景任務排程', 'skip', '未檢查：後端沒有排程狀態可以讀']);
    return rows;
  }
  var SICON = { ok: '✓', bad: '✕', wait: '…', skip: '–' }, SWORD = { ok: '正常', bad: '異常', wait: '檢查中', skip: '未檢查' };
  function statusPill(rows) {
    var bad = rows.filter(function (r) { return r[1] === 'bad'; }).length, wait = rows.some(function (r) { return r[1] === 'wait'; }), done = rows.filter(function (r) { return r[1] === 'ok'; }).length;
    var k = bad ? 'bad' : wait ? 'wait' : 'ok';
    return '<span class="op-pill ' + k + '" role="status"><i aria-hidden="true"></i>' + (bad ? '有 ' + bad + ' 項異常' : wait ? '檢查中' : '已檢查的 ' + done + ' 項都正常') + '</span>';
  }

  // ---------- 數據總覽最上面 ----------
  function dayKey(t) { return new Date(new Date(t).getTime() + 8 * 3600e3).toISOString().slice(0, 10); }
  function kpi(o) {
    return '<div class="op-kpi' + (o.off ? ' off' : '') + '"><small>' + o.label + '</small>' +
      (o.off ? '<b class="na">還沒接上</b>' : o.value == null ? '<b class="na">' + (o.wait ? '讀取中…' : '讀不到') + '</b>' : '<b>' + o.value + (o.unit ? '<u>' + o.unit + '</u>' : '') + '</b>') +
      '<span class="op-per">' + o.per + '</span></div>';
  }
  function dailyRevenue(days) {
    var p = X.D.paid.v; if (!p || !p.list) return null;
    var now = Date.now(), keys = [], sum = {};
    for (var i = days - 1; i >= 0; i--) { var k = dayKey(now - i * 864e5); keys.push(k); sum[k] = 0; }
    p.list.forEach(function (o) { if (o.status !== 'paid' || o.method === 'coins' || !o.paid_at) return; var k = dayKey(o.paid_at); if (k in sum) sum[k] += Number(o.amount_cny) || 0; });
    return { keys: keys, sum: sum, full: p.list.length < 200 };
  }
  function chart() {
    var D = X.D, r = dailyRevenue(7);
    var top = '<header class="op-chart-h"><h2 class="op-h2">近 7 天營收 vs AI 成本<small>人民幣，台北時間；營收＝確認收到的錢（不含用虹幣買的）</small></h2>' +
      '<ul class="op-legend"><li><i class="rev" aria-hidden="true"></i>營收</li><li><i class="cost" aria-hidden="true"></i>AI 成本：還沒接上後端</li></ul></header>';
    if (!r) return '<section class="op-card op-chart">' + top + (D.paid.wait ? UI().loading('訂單讀取中') : D.paid.err ? '<p class="op-fine">已開通的訂單讀不到（' + UI().explain(D.paid.err).title + '），畫不出營收。</p>' : '') + '</section>';
    var vals = r.keys.map(function (k) { return r.sum[k]; }), max = Math.max.apply(null, vals.concat([1])), W = 700, H = 220, padL = 8, padB = 34, bw = (W - padL * 2) / 7;
    var bars = r.keys.map(function (k, i) {
      var v = r.sum[k], h = Math.round((H - padB - 26) * v / max), x = padL + i * bw + bw * 0.22, y = H - padB - h, d = k.split('-'), today = i === 6;
      return '<g><rect class="' + (today ? 'now' : '') + '" x="' + x.toFixed(1) + '" y="' + y + '" width="' + (bw * 0.56).toFixed(1) + '" height="' + Math.max(h, v > 0 ? 2 : 0) + '" rx="6"><title>' + Number(d[1]) + '/' + Number(d[2]) + '：¥' + nf(v) + '</title></rect>' +
        '<text class="v" x="' + (x + bw * 0.28).toFixed(1) + '" y="' + (y - 7) + '" text-anchor="middle">¥' + nf(v) + '</text>' +
        '<text class="d" x="' + (x + bw * 0.28).toFixed(1) + '" y="' + (H - 12) + '" text-anchor="middle">' + Number(d[1]) + '/' + Number(d[2]) + (today ? ' 今天' : '') + '</text></g>';
    }).join('');
    var total = vals.reduce(function (a, b) { return a + b; }, 0);
    return '<section class="op-card op-chart">' + top +
      '<figure><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="近 7 天每天的營收，一共 ¥' + nf(total) + '；AI 成本還沒有資料"><line class="base" x1="0" x2="' + W + '" y1="' + (H - padB) + '" y2="' + (H - padB) + '"></line>' + bars + '</svg></figure>' +
      '<p class="op-fine">7 天一共 ¥' + nf(total) + '。' + (r.full ? '' : '已開通的訂單超過 200 筆，這裡只拿得到最近 200 筆，比較早的日子可能少算。') +
      'AI 成本沒有畫：後端還沒有記錄每次對話花多少錢（要接的東西寫在「成本分析」與 docs/ops-v2-backend.md）。今天還沒過完。</p></section>';
  }
  function homeTop(x) {
    X = x;
    var D = X.D, s = D.stats.v, v = D.visits.v, rows = services();
    return '<header class="op-hero"><div><p class="op-eyebrow">WARMTH ADMIN · 餘溫</p><h1 class="op-hero-t">官方營運控制中心</h1></div>' + statusPill(rows) + '</header>' +
      '<div class="op-kpis">' +
      kpi({ label: '累計註冊使用者', value: s ? nf(s.users) : null, unit: '個帳號', wait: D.stats.wait, per: '從開站到現在' }) +
      kpi({ label: '目前在線', value: v ? nf(v.online) : null, unit: '台裝置', wait: D.visits.wait, per: '最近 5 分鐘內打開過餘溫的' }) +
      kpi({ label: '今日營收', value: s ? '¥' + nf(s.revenue_today) : null, unit: '人民幣', wait: D.stats.wait, per: '今天確認收到的（台北時間）' }) +
      kpi({ label: '今日 AI 成本', off: true, per: '需要後端記錄每次對話的用量與成本' }) +
      '</div><div class="op-split">' + chart() +
      '<section class="op-card op-svc"><h2 class="op-h2">服務運行狀態<small>登入與按「重新整理」時檢查一次</small></h2><ul>' + rows.map(function (r) {
        return '<li class="' + r[1] + '" data-svc="' + r[1] + '"><i aria-hidden="true">' + SICON[r[1]] + '</i><div><b>' + r[0] + '<span>' + SWORD[r[1]] + '</span></b><p>' + r[2] + '</p></div></li>';
      }).join('') + '</ul></section></div>';
  }

  // ---------- 各頁 ----------
  var R = {};
  R.report = function () {
    box.innerHTML = head('report') + pending('pgrep', '整理中');
    draw();
    function draw() {
      if (!alive('report')) return;
      var D = X.D, v = D.visits.v, r = dailyRevenue(30), wait = D.visits.wait || D.paid.wait;
      if (wait && !v && !r) { fill('pgrep', UI().loading('訪客與訂單讀取中')); setTimeout(draw, 600); return; }
      var vd = {}; ((v && v.daily) || []).forEach(function (d) { vd[d.day] = d; });
      var keys = r ? r.keys.slice().reverse() : ((v && v.daily) || []).map(function (d) { return d.day; }).reverse();
      if (!keys.length) { fill('pgrep', D.visits.err ? UI().state(D.visits.err, 'data-o="refresh"', '訪客讀不到') : UI().empty('還沒有資料', '有訪客或訂單之後就會出現。')); return; }
      var rows = keys.map(function (k) { var d = k.split('-'), x = vd[k]; return [Number(d[1]) + '/' + Number(d[2]), x ? nf(x.uv) : '讀不到', x ? nf(x.pv) : '讀不到', r ? '¥' + nf(r.sum[k] || 0) : '讀不到']; });
      REP = [['日期', '訪客（位）', '瀏覽頁數', '確認收到（人民幣）']].concat(keys.map(function (k) { var x = vd[k]; return [k, x ? x.uv : '', x ? x.pv : '', r ? (r.sum[k] || 0) : '']; }));
      fill('pgrep', '<div class="op-row"><button type="button" class="op-btn pri" data-o="pg-csv">下載這張表（CSV，Excel 打得開）</button></div>' +
        tbl(['日期', '訪客（位）', '瀏覽頁數', '確認收到'], rows, '近 30 天每天的訪客與收入') +
        '<p class="op-fine">訪客：一位訪客＝一台裝置。收入：已開通的訂單照付款時間算，不含用虹幣買的' + (r && !r.full ? '；訂單超過 200 筆，比較早的日子可能少算' : '') + (D.paid.err ? '；訂單讀不到（' + UI().explain(D.paid.err).title + '）' : '') + '。規劃中：留存率、付費轉換率、各等級的續訂率（需要後端每天存一份帳號快照）。</p>');
    }
  };
  var REP = null;
  function csv() {
    if (!REP) return;
    var t = '﻿' + REP.map(function (r) { return r.map(function (c) { c = String(c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/csv;charset=utf-8' })); a.download = '餘溫營運報表-' + dayKey(Date.now()) + '.csv';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    X.toast('下載了近 30 天的表');
  }

  R.perm = function () {
    box.innerHTML = head('perm') + pending('pgperm', '等級表讀取中');
    plans().then(function (r) { if (!alive('perm')) return; fill('pgperm', limitTable(r) + '<p class="op-fine">「其他背景工作」每天至少 40 次（或基礎聊天的兩倍）。語音與生圖目前只列出來，還沒有計量。要改等級的額度：改後端的 quota.ts 與 index.ts（PLANS）再部署；之後接上設定路由就能在這裡改。</p>'); },
      function (e) { fill('pgperm', UI().state(e, 'data-o="reload"', '等級表讀不到')); });
  };

  // 會員方案：後端正在用的值（正式價格）＋草稿
  function draftGet() { try { return JSON.parse(localStorage.getItem('warmth.ops.plandraft') || '{}'); } catch (e) { return {}; } }
  R.plans = function () {
    box.innerHTML = head('plans') + pending('pgplans', '會員方案讀取中');
    plans().then(function (r) {
      if (!alive('plans')) return;
      var m = (X.D.stats.v || {}).members || null, dr = draftGet();
      var rows = (r.plans || []).map(function (p) {
        var d = dr[p.id] || {};
        return ['<b>' + esc(p.en) + ' ' + esc(p.name) + '</b>', nf(p.limits && p.limits.chat) + ' 次', p.month ? '¥' + nf(p.month) : '免費', p.day ? '¥' + nf(p.day) : '—', p.quarter ? '¥' + nf(p.quarter) : '—', p.year ? '¥' + nf(p.year) : '—',
          p.id === 'free' ? '—' : m ? nf(m[p.id] || 0) + ' 位' : '讀不到',
          '<span class="op-draft"><input class="op-in" aria-label="' + esc(p.name) + '草稿：每天次數" data-pd="' + p.id + ':chat" type="number" min="0" value="' + esc(d.chat != null ? d.chat : '') + '" placeholder="次／天"><input class="op-in" aria-label="' + esc(p.name) + '草稿：月費" data-pd="' + p.id + ':month" type="number" min="0" value="' + esc(d.month != null ? d.month : '') + '" placeholder="月費 ¥"></span>'];
      });
      fill('pgplans', tbl(['方案', '每天對話', '月費', '日卡', '季費', '年費', '有效會員', '草稿（只存在這台裝置）'], rows, '會員方案：後端正在用的價格與額度') +
        '<p class="op-fine"><b>前七欄是真實資料</b>：價格與額度是後端正在用的設定（使用者在商城看到的就是這些），有效會員是現在的人數。這就是正式的價格。' +
        '草稿只存在這台裝置，不會改到站上：要生效得改後端 quota.ts（DAILY、PRICES）再部署；之後接上設定路由（見 docs/ops-v2-backend.md）就能在這裡直接改。</p>' +
        '<div class="op-row"><button type="button" class="op-btn" data-o="pg-draftcopy">複製草稿（貼給工程人員）</button><button type="button" class="op-btn no" data-o="pg-draftclear">清掉草稿</button>' + goBtn('money', '看訂單') + '</div>');
      Array.prototype.forEach.call(box.querySelectorAll('[data-pd]'), function (inp) {
        inp.addEventListener('input', function () { var k = inp.getAttribute('data-pd').split(':'), all = draftGet(); all[k[0]] = all[k[0]] || {}; if (inp.value === '') delete all[k[0]][k[1]]; else all[k[0]][k[1]] = Number(inp.value); try { localStorage.setItem('warmth.ops.plandraft', JSON.stringify(all)); } catch (e) { /* 存不了就算了 */ } });
      });
    }, function (e) { fill('pgplans', UI().state(e, 'data-o="reload"', '會員方案讀不到')); });
  };
  function draftText() {
    var d = draftGet(), ks = Object.keys(d).filter(function (k) { return Object.keys(d[k]).length; });
    return ks.length ? '會員方案草稿（營運後台）\n' + ks.map(function (k) { return (TIERN[k] || k) + '：' + (d[k].chat != null ? '每天 ' + d[k].chat + ' 次' : '') + (d[k].month != null ? '，月費 ¥' + d[k].month : ''); }).join('\n') : '';
  }

  // 虹幣：充值試算＋後端的檔位
  var CO = { amt: 68, pct: 10 };
  function coinCalc(rate) {
    var base = Math.round(CO.amt * rate), bonus = Math.round(base * CO.pct / 100);
    return '<div class="op-coinres" role="status"><div><small>基本</small><b>' + nf(base) + '</b><span>¥' + nf(CO.amt) + ' × ' + nf(rate) + '</span></div><div><small>加贈 ' + CO.pct + '%</small><b>' + nf(bonus) + '</b><span>基本 × ' + CO.pct + '%</span></div><div class="tot"><small>合計</small><b>' + nf(base + bonus) + '</b><span>枚虹幣</span></div></div>';
  }
  R.coins = function () {
    var rate = 500;
    var s = X.D.stats.v;
    box.innerHTML = head('coins') +
      '<section class="op-card"><h2>虹幣充值方案試算</h2><p>基準：¥1＝' + rate + ' 虹幣（跟後端一樣）。只在這個畫面計算，不會改站上的檔位。</p>' +
      '<label class="op-lab" for="pgamt">充值金額</label><div class="op-unit"><input class="op-in" id="pgamt" type="number" min="0" step="1" value="' + CO.amt + '" inputmode="decimal"><span>元（人民幣）</span></div>' +
      '<h3 class="op-lab">加贈比例</h3><div class="op-chips" role="group" aria-label="加贈比例">' + [0, 8, 10, 15, 20, 25, 100].map(function (p) { return '<button type="button" data-o="pg-pct" data-k="' + p + '" aria-pressed="' + (CO.pct === p) + '">' + p + '%</button>'; }).join('') + '</div>' +
      '<div id="pgcoin">' + coinCalc(rate) + '</div></section>' +
      '<section class="op-card"><h2>使用者手上的虹幣</h2><p>' + (s ? '所有帳號現在的餘額加起來：<b>' + nf(s.coins) + ' 枚</b>（充值與贈送合計）。' : X.D.stats.wait ? '讀取中…' : '讀不到。') + '</p></section>' +
      '<h2 class="op-h2">後端正在用的充值檔位<small>使用者在商城看到的就是這些</small></h2>' + pending('pgpacks', '檔位讀取中');
    document.getElementById('pgamt').addEventListener('input', function (e) { var v = Number(e.target.value); if (v >= 0) { CO.amt = v; fill('pgcoin', coinCalc(rate)); } });
    plans().then(function (r) {
      if (!alive('coins')) return;
      rate = Number(r.rate) || rate;
      fill('pgpacks', tbl(['檔位', '基本虹幣', '加贈', '合計', '首充雙倍'], (r.packs || []).map(function (p) { return ['¥' + nf(p.cny), nf(p.coins), p.pct ? p.pct + '%（' + nf(p.bonus) + '）' : '—', nf(p.coins + (p.bonus || 0)), p.first ? '有' : '—']; }), '充值檔位') +
        '<p class="op-fine">首充雙倍的規則看後端設定 WARMTH_FIRST_DOUBLE。要改檔位：改後端 index.ts 的 PACKS 再部署。</p>');
    }, function (e) { fill('pgpacks', UI().state(e, 'data-o="reload"', '檔位讀不到')); });
  };

  R.refund = function () {
    box.innerHTML = head('refund') + plannedCardInline('退款還沒有接上：付款平台的退款（支付寶／微信／信用卡）要後端呼叫各平台的退款介面，並把會員、虹幣收回。現在只能「退回」還沒開通的付款（在「訂單 → 等你核對的付款」）。') +
      '<h2 class="op-h2">已取消／退回的訂單<small>真實資料</small></h2>' + pending('pgref', '訂單讀取中');
    X.api('/admin/orders?status=cancelled&limit=50').then(function (r) {
      if (!alive('refund')) return; var l = r.list || [];
      fill('pgref', l.length ? tbl(['訂單代碼', '內容', '金額', '原因', '建立時間'], l.map(function (o) { return ['<code>' + esc(o.code) + '</code>', esc(o.title || ''), '¥' + nf(o.amount_cny), esc(o.note || '—'), esc(X.when(o.created_at))]; }), '已取消的訂單') : UI().empty('沒有取消或退回的訂單', ''));
    }, function (e) { fill('pgref', UI().state(e, 'data-o="reload"', '訂單讀不到')); });
  };
  function plannedCardInline(text) { return '<section class="op-card op-plan" data-state="planned"><h2><span class="op-tag plan">規劃中</span> 這裡還沒接上後端</h2><p>' + esc(text) + '</p></section>'; }

  R.creator = function () { box.innerHTML = head('creator') + '<div id="pgfin"></div>'; X.finance(document.getElementById('pgfin'), ['overview', 'rates', 'calc']); };

  // ---------- 模型管理：官方模型的狀態、測試、設定、失敗紀錄、退點紀錄（GET/POST …/llm/admin/llm*） ----------
  var LLM = { st: null, test: null, busy: '' };
  var UPN = { upstream_auth: '金鑰驗證失敗（401）', upstream_forbidden: '沒有存取權限（403）', upstream_not_found: '模型或路徑不存在（404）', upstream_rate: '請求太多（429）', upstream_server: '上游內部錯誤（500）', upstream_bad_gateway: '上游閘道錯誤（502）', upstream_unavailable: '上游暫停服務（503）', upstream_timeout: '上游逾時（504）', upstream_network: '連不上上游', upstream_request: '請求被拒（其他 4xx）' };
  var SRCN = { ops: '後台設定', secret: 'Secrets', default: '程式預設值' };
  function ago(t) { if (!t) return '—'; var s = Math.round((Date.now() - t) / 1000); return s < 60 ? s + ' 秒前' : s < 3600 ? Math.round(s / 60) + ' 分鐘前' : s < 86400 ? Math.round(s / 3600) + ' 小時前' : Math.round(s / 86400) + ' 天前'; }
  function llmStatus(r) {
    var c = r.conf || {}, src = c.src || {}, st = r.stats || {}, lg = r.log || {}, now = Date.now();
    var lastOk = Math.max(st.lastOk || 0, lg.lastOk || 0), lastFail = Math.max(st.lastFail || 0, lg.lastFail || 0);
    var down = lastFail && lastFail > lastOk, recentBad = (lg.list || []).concat(st.recent || []).filter(function (x) { return x && now - x.t < 3600000; });
    var cfgBad = recentBad.filter(function (x) { return /auth|forbidden|not_found/.test(x.code); }).length;
    var verdict = !r.key ? ['bad', '還沒設定好', '上游網址或金鑰缺一項，使用者聊不了官方對話。'] : down && cfgBad ? ['bad', '現在不通（設定問題）', '最近一次是失敗，而且是 401／403／404 這類設定錯誤：重試沒有用，要換模型或改設定。下面按「測試」看哪個模型能用。'] : down ? ['wait', '最近有失敗', '最近一次呼叫失敗（上游忙或暫時異常）。失敗的那句都有退點。'] : lastOk ? ['ok', '正常', '最近一次呼叫成功。'] : ['wait', '還沒有紀錄', '這個後端啟動之後還沒有人聊過官方對話；按「測試」真的去打一次。'];
    var fb = (c.fallback || []);
    var log = (lg.list || []).concat((st.recent || []).filter(function (x) { return !(lg.list || []).some(function (y) { return y.t === x.t && y.model === x.model; }); })).sort(function (a, b) { return b.t - a.t; }).slice(0, 40);
    return '<section class="op-card"><h2>現在的狀態</h2><ul class="op-checks"><li class="' + verdict[0] + '"><i aria-hidden="true">' + (verdict[0] === 'ok' ? '✓' : verdict[0] === 'bad' ? '✕' : '!') + '</i><div><b>' + verdict[1] + '</b><p>' + verdict[2] + '</p></div></li>' +
      '<li class="' + (r.key ? 'ok' : 'bad') + '"><i aria-hidden="true">' + (r.key ? '✓' : '✕') + '</i><div><b>上游網址與金鑰</b><p><code>' + esc(r.base || '') + '</code>（' + esc(r.baseSrc === 'secret' ? 'Secrets：WARMTH_LLM_BASE' : '程式預設值，Secrets 沒有設 WARMTH_LLM_BASE') + '）；金鑰' + (r.key ? '有設定（不顯示）' : '沒有設定') + '；每次最多等 ' + Math.round((r.timeoutMs || 0) / 1000) + ' 秒</p></div></li>' +
      '<li class="ok"><i aria-hidden="true">·</i><div><b>一般模型</b><p><code>' + esc(c.basic || '—') + '</code>（來源：' + esc(SRCN[src.basic] || src.basic || '—') + '）</p></div></li>' +
      '<li class="' + (c.adv ? 'ok' : 'skip') + '"><i aria-hidden="true">' + (c.adv ? '·' : '–') + '</i><div><b>進階模型</b><p>' + (c.adv ? '<code>' + esc(c.adv) + '</code>（來源：' + esc(SRCN[src.adv] || src.adv) + '）' : '沒有設定，商城不提供進階聊天') + '</p></div></li>' +
      '<li class="' + (fb.length ? 'ok' : 'skip') + '"><i aria-hidden="true">' + (fb.length ? '·' : '–') + '</i><div><b>備援模型</b><p>' + (fb.length ? fb.map(function (m) { return '<code>' + esc(m) + '</code>'; }).join('、') + '（來源：' + esc(SRCN[src.fallback] || src.fallback) + '）。主要模型回「不存在」時自動改用，使用者不多扣點' : '沒有設定：主要模型不能用時不會自動切換') + '</p></div></li>' +
      ((r.bad || []).length ? '<li class="bad"><i aria-hidden="true">✕</i><div><b>暫時跳過的模型</b><p>' + r.bad.map(function (x) { return '<code>' + esc(x.model) + '</code>（' + Math.max(1, Math.ceil((x.until - now) / 60000)) + ' 分鐘後再試）'; }).join('、') + '：上游說不存在，10 分鐘內直接用下一個</p></div></li>' : '') +
      '</ul></section>' +
      '<div class="op-stats">' + [['成功率', st.rate != null ? st.rate + '%' : '—', (st.ok || 0) + ' 成功／' + (st.fail || 0) + ' 失敗'], ['平均延遲', st.avgMs != null ? nf(st.avgMs) + ' ms' : '—', '到上游回第一個字'], ['最後成功', ago(lastOk), lastOk ? X.when(lastOk) : ''], ['最後失敗', ago(lastFail), lastFail ? X.when(lastFail) + (st.lastCode ? ' · ' + (UPN[st.lastCode] || st.lastCode) : '') : '']].map(function (k) { return '<div class="op-stat"><small>' + k[0] + '</small><b>' + esc(k[1]) + '</b><span class="op-fine" style="margin:0!important">' + esc(k[2]) + '</span></div>'; }).join('') + '</div>' +
      '<p class="op-fine">成功率、延遲是這個後端執行個體從 ' + esc(X.when(st.since)) + ' 起的數字（後端重啟會歸零）；最後成功／失敗與下面的失敗紀錄存在資料庫（失敗紀錄最多 15 秒寫一次，保留最近 60 筆）。備援模型救回 ' + nf(st.fallbackOk || 0) + ' 次。後端第 ' + esc(r.v) + ' 版。</p>' +
      '<h2 class="op-h2">失敗紀錄<small>上游的原始狀態碼；金鑰已遮掉</small></h2>' +
      (log.length ? tbl(['時間', '模型', 'HTTP', '類型', '耗時', '上游說'], log.map(function (x) { return [esc(X.when(x.t)), '<code>' + esc(x.model) + '</code>' + (x.adv ? ' 進階' : ''), esc(x.status || '—'), esc(UPN[x.code] || x.code), nf(x.ms) + ' ms', '<code>' + esc(x.said || '') + '</code>']; }), '官方模型失敗紀錄') : UI().empty('沒有失敗紀錄', ''));
  }
  function llmTestHtml(r) {
    if (!r) return '';
    var l = r.list || {}, ids = l.ids || [];
    return '<h3 class="op-h3">測試結果（' + esc(X.when(r.at)) + '）</h3>' +
      tbl(['模型', '結果', 'HTTP', '耗時', '上游清單裡', '回覆／上游說'], (r.models || []).map(function (m) { return ['<code>' + esc(m.model) + '</code>', m.ok ? '<span class="op-tag paid">可用</span>' : '<span class="op-tag bug">' + esc(UPN[m.code] || m.code || '失敗') + '</span>' + (m.missing ? ' 模型不存在' : ''), esc(m.status || '—'), nf(m.ms) + ' ms', m.listed == null ? '—' : m.listed ? '有' : '沒有', esc(m.ok ? '「' + m.reply + '」' : m.said || '')]; }), '模型測試結果') +
      '<p class="op-fine">上游的模型清單（GET /models）：' + (l.status ? 'HTTP ' + esc(l.status) + '，' + nf(l.ms) + ' ms' : '連不上') + (l.said ? '；上游說：<code>' + esc(l.said) + '</code>' : '') + '</p>' +
      (ids.length ? '<details class="op-adv"' + (ids.length < 40 ? ' open' : '') + '><summary>上游有的模型（' + ids.length + ' 個；點一下填進「一般模型」）</summary><div class="op-chips" role="group" aria-label="上游的模型">' + ids.slice(0, 200).map(function (id) { return '<button type="button" data-o="pg-llm-pick" data-k="' + esc(id) + '">' + esc(id) + '</button>'; }).join('') + '</div></details>' : '');
  }
  function llmForm(r) {
    var c = (r && r.conf) || {}, src = c.src || {};
    return '<section class="op-card"><h2>測試</h2><p>真的用後端的金鑰打一次上游：問模型清單，再請每個模型回一個字。測試不算任何使用者的額度。</p>' +
      '<label class="op-lab" for="llmx">另外想試的模型（選填，逗號分開，最多 3 個）</label><input class="op-in" id="llmx" autocomplete="off" spellcheck="false" placeholder="例如 gemini-2.5-flash">' +
      '<p><button type="button" class="op-btn pri" data-o="pg-llm-test"' + (LLM.busy ? ' disabled' : '') + '>' + (LLM.busy === 'test' ? '測試中…' : '測試現在的設定') + '</button></p><div id="llmtest">' + llmTestHtml(LLM.test) + '</div></section>' +
      '<section class="op-card"><h2>換模型</h2><p>存了馬上生效（1 分鐘內），不用重新部署。存之前會先測試新的模型，401／403／404 不會存。留空＝不改；按「全部回到 Secrets」＝清掉後台的設定。</p>' +
      '<label class="op-lab" for="llmb">一般模型（現在：' + esc(c.basic || '—') + '，' + esc(SRCN[src.basic] || '') + '）</label><input class="op-in" id="llmb" autocomplete="off" spellcheck="false">' +
      '<label class="op-lab" for="llma">進階模型（現在：' + esc(c.adv || '沒有') + '）</label><input class="op-in" id="llma" autocomplete="off" spellcheck="false">' +
      '<label class="op-lab" for="llmf">備援模型（逗號分開，依序試；現在：' + esc((c.fallback || []).join(', ') || '沒有') + '）</label><input class="op-in" id="llmf" autocomplete="off" spellcheck="false" placeholder="主要模型不存在時改用，同樣的價錢">' +
      '<label class="op-lab" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="llmforce"> 不測試直接存（上游暫時連不上、但確定名稱正確時才用）</label>' +
      '<p style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="op-btn ok" data-o="pg-llm-save"' + (LLM.busy ? ' disabled' : '') + '>' + (LLM.busy === 'save' ? '測試並儲存中…' : '儲存') + '</button><button type="button" class="op-btn no" data-o="pg-llm-reset"' + (LLM.busy ? ' disabled' : '') + '>全部回到 Secrets</button></p><div id="llmsaid" role="status"></div></section>';
  }
  function chargesHtml(r) {
    var cn = { day: '每日額度', pack: '額外對話包', month: '每月', coins: '虹幣' };
    var out = '';
    out += '<h3 class="op-h3">還在結算中的扣點<small>（失敗會整筆退掉，所以不會留在這裡）</small></h3>' + (r.charges == null ? UI().empty('讀不到扣點表', '後端資料庫沒有 warmth_charges 或還沒遷移') : r.charges.length ? tbl(['時間', '使用者', '類別', '扣幾次', '來源'], r.charges.map(function (x) { return [esc(X.when(x.at)), '<code>' + esc(x.user) + '…</code>', esc(x.cat), nf(x.cost), esc(cn[x.src] || x.src || '')]; }), '扣點紀錄') : UI().empty('沒有未結算的扣點', ''));
    out += '<h3 class="op-h3">虹幣：聊天扣款與退回</h3>' + (r.coins == null ? UI().empty('讀不到虹幣紀錄', '') : r.coins.length ? tbl(['時間', '使用者', '金額', '類型', '說明'], r.coins.map(function (x) { return [esc(X.when(x.at)), '<code>' + esc(x.user) + '…</code>', (x.amount > 0 ? '+' : '') + nf(x.amount), x.kind === 'refund' ? '<span class="op-tag paid">退回</span>' : '扣款', esc(x.note || '')]; }), '虹幣聊天紀錄') : UI().empty('沒有紀錄', ''));
    if (r.packBack && r.packBack.length) out += '<h3 class="op-h3">額外對話包：退回</h3>' + tbl(['時間', '使用者', '次數', '說明'], r.packBack.map(function (x) { return [esc(X.when(x.at)), '<code>' + esc(x.user) + '…</code>', nf(x.amount), esc(x.note || '')]; }), '對話包退回');
    return out + '<p class="op-fine">使用者編號只顯示前 8 碼。</p>';
  }
  function llmLoad() {
    X.api('/admin/llm').then(function (r) {
      LLM.st = r; if (!alive('models')) return;
      fill('pgmod', llmStatus(r)); fill('pgmodf', llmForm(r));
    }, function (e) {
      if (!alive('models')) return;
      fill('pgmod', UI().state(e, 'data-o="reload"', '模型狀態讀不到') + (e && e.kind === 'missing' ? '<p class="op-fine">模型管理要後端第 7 版以上。</p>' : ''));
      fill('pgmodf', '');
      X.api('').then(function (r) { if (alive('models')) fill('pgmodf', '<ul class="op-checks"><li class="' + (r.ready ? 'ok' : 'bad') + '"><i aria-hidden="true">' + (r.ready ? '✓' : '✕') + '</i><div><b>舊版後端的狀態</b><p>' + (r.ready ? '有設定上游網址、金鑰、一般模型（沒辦法知道模型在上游還在不在）' : '還沒設定好') + '；後端第 ' + esc(r.v != null ? r.v : '？') + ' 版</p></div></li></ul>'); }, function () { /* 上面已經寫了 */ });
    });
    X.api('/admin/llm/charges?limit=30').then(function (r) { if (alive('models')) fill('pgmodc', chargesHtml(r)); }, function (e) { fill('pgmodc', UI().state(e, 'data-o="reload"', '扣點紀錄讀不到')); });
  }
  R.models = function () {
    box.innerHTML = head('models') + pending('pgmod', '正在問後端') + '<div id="pgmodf"></div>' + '<h2 class="op-h2">扣點與退點<small>真實資料</small></h2>' + pending('pgmodc', '讀取中');
    llmLoad();
  };
  function llmVal(id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; }
  function llmTest() {
    if (LLM.busy) return; LLM.busy = 'test'; fill('pgmodf', llmForm(LLM.st));
    var ex = llmVal('llmx');
    X.api('/admin/llm/test', { models: ex }).then(function (r) { LLM.test = r; LLM.busy = ''; if (alive('models')) { fill('pgmodf', llmForm(LLM.st)); X.toast((r.models || []).filter(function (m) { return m.ok; }).length + '／' + (r.models || []).length + ' 個模型可用'); } },
      function (e) { LLM.busy = ''; if (alive('models')) { fill('pgmodf', llmForm(LLM.st)); fill('llmtest', UI().state(e, 'data-o="pg-llm-test"', '測試沒跑完')); } });
  }
  function llmSave(reset) {
    if (LLM.busy) return;
    var body = reset ? { basic: null, adv: null, fallback: null } : {}, b = llmVal('llmb'), a = llmVal('llma'), f = llmVal('llmf'), force = !!(document.getElementById('llmforce') || {}).checked;
    if (!reset) { if (b) body.basic = b; if (a) body.adv = a; if (f) body.fallback = f; if (!b && !a && !f) { X.toast('三格都是空的：沒有要改的'); return; } if (force) body.force = true; }
    if (reset && !window.confirm('清掉後台的模型設定，回到 Secrets（或程式預設值）？')) return;
    LLM.busy = 'save'; fill('pgmodf', llmForm(LLM.st));
    X.api('/admin/llm/config', body).then(function () { LLM.busy = ''; X.toast(reset ? '回到 Secrets 了' : '存好了，1 分鐘內生效'); llmLoad(); },
      function (e) {
        LLM.busy = ''; if (!alive('models')) return;
        fill('pgmodf', llmForm(LLM.st));
        if (e && e.body && e.body.probe) { LLM.test = e.body.probe; fill('llmtest', llmTestHtml(LLM.test)); }
        fill('llmsaid', '<p class="op-said" role="alert">' + esc(e && e.message || '沒有存') + '</p>');
        var keep = { llmb: b, llma: a, llmf: f }; Object.keys(keep).forEach(function (k) { var el = document.getElementById(k); if (el) el.value = keep[k]; });
      });
  }

  // ---------- 使用者列表與詳情（GET …/admin/users、…/admin/user） ----------
  var UL = { q: '', tier: '', page: 1, per: 30, id: '', last: null, gift: 'coins' };
  var CATN = { chat: '基礎聊天', adv: '進階聊天', multi: '多角色回覆', memory: '記憶整理', proactive: '主動訊息', social: 'AI 社交生成', other: '其他背景工作', voice: '語音', image: '生圖' };
  var TXN = { topup: '充值', spend: '花費', chat: '聊天', refund: '退回', grant: '贈送', voice: '語音', daily: '每日虹幣', checkin: '簽到', task: '任務', expire: '作廢', pack: '對話包', back: '退回' };
  var OSTN = { pending: '還沒付', review: '等核對', paid: '已開通', cancelled: '已取消' };
  function d10(t) { return t ? esc(X.when(t)) : '—'; }
  function ulName(u) { return '<b>' + esc(u.name || u.email || u.phone || '（沒有名字）') + '</b>' + (u.name && (u.email || u.phone) ? '<br><small>' + esc(u.email || u.phone) + '</small>' : u.email && u.phone ? '<br><small>' + esc(u.phone) + '</small>' : '') + '<br><code>' + esc(u.id.slice(0, 8)) + '…</code>' + (u.banned ? ' <span class="op-tag bug">停用中</span>' : ''); }
  function tierCell(u) { return '<span class="op-tag ' + (u.tier === 'free' ? 'pending' : 'paid') + '">' + esc(u.tierName || u.tier) + '</span>' + (u.until ? '<br><small>到 ' + d10(u.until) + '</small>' : '') + (u.pass ? '<br><small>日卡 ' + esc(u.pass) + '</small>' : '') + (u.expired ? '<br><small>會員已到期</small>' : ''); }
  function ulForm() {
    return '<section class="op-card"><form id="ulf" class="om-sr" role="search"><label class="op-sr-only" for="ulq" style="position:absolute;left:-9999px">搜尋使用者</label><input class="op-in" id="ulq" type="search" value="' + esc(UL.q) + '" placeholder="完整信箱、使用者代號，或信箱的一部分" autocomplete="off" spellcheck="false"><button type="submit" class="op-btn pri">搜尋</button></form>' +
      '<div class="op-chips" role="group" aria-label="會員等級">' + [['', '全部']].concat(X.uiHooks().tiers).map(function (t) { return '<button type="button" data-o="pg-ul-tier" data-k="' + t[0] + '" aria-pressed="' + (UL.tier === t[0]) + '">' + esc(t[1]) + '</button>'; }).join('') + '</div>' +
      '<p class="op-fine">輸入完整信箱或代號找特定的人；輸入一部分會用信箱比對。選等級＝只列現在是那個等級的會員（含日卡）。</p></section>';
  }
  function ulList(r) {
    var l = r.list || [];
    if (!l.length) return UI().empty(UL.q ? '找不到符合的帳號' : '沒有帳號', UL.q ? '完整信箱要一字不差；也可以只打信箱的一部分試試。' : '');
    var more = r.total != null ? r.page * r.per < r.total : l.length >= r.per;
    return (r.total != null ? '<p class="op-fine">共 ' + nf(r.total) + ' 個帳號，第 ' + r.page + ' 頁</p>' : '') +
      tbl(['使用者', '等級', '今天對話', '虹幣', '註冊', '最後登入', ''], l.map(function (u) {
        var used = u.today ? (u.today.chat || 0) : null;
        return [ulName(u), tierCell(u), used == null ? '—' : nf(used) + ' / ' + nf(u.chatLimit), u.coins == null ? '—' : nf(u.coins), d10(u.created), d10(u.lastSignIn), '<button type="button" class="op-btn" data-o="pg-ul-open" data-k="' + esc(u.id) + '">詳情 →</button>'];
      }), '使用者列表') +
      (r.mode === 'list' || r.mode === 'tier' ? '<div class="op-row" style="display:flex;gap:8px"><button type="button" class="op-btn" data-o="pg-ul-page" data-k="-1"' + (UL.page > 1 ? '' : ' disabled') + '>← 上一頁</button><button type="button" class="op-btn" data-o="pg-ul-page" data-k="1"' + (more ? '' : ' disabled') + '>下一頁 →</button></div>' : '');
  }
  function ulLoad() {
    fill('pgul', UI().loading('帳號讀取中'));
    var qs = '/admin/users?page=' + UL.page + '&per=' + UL.per + (UL.q ? '&q=' + encodeURIComponent(UL.q) : '') + (UL.tier ? '&tier=' + UL.tier : '');
    X.api(qs).then(function (r) { UL.last = r; if (alive('ulist') && !UL.id) fill('pgul', ulList(r)); }, function (e) { if (alive('ulist')) fill('pgul', UI().state(e, 'data-o="reload"', '帳號清單讀不到') + (e && e.kind === 'missing' ? '<p class="op-fine">使用者列表要後端第 8 版以上。</p>' : '')); });
  }
  function kv(rows) { return '<dl class="op-kv" style="display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:8px 0 0">' + rows.filter(Boolean).map(function (r) { return '<dt style="color:var(--sub)">' + esc(r[0]) + '</dt><dd style="margin:0;min-width:0;overflow-wrap:anywhere">' + r[1] + '</dd>'; }).join('') + '</dl>'; }
  function ulDetail(d) {
    var u = d.user, P = d.plan, lim = P.limits || {}, ut = (d.usage && d.usage.today) || {}, w = d.wallet;
    var cats = ['chat', 'adv', 'multi', 'memory', 'proactive', 'social', 'other'];
    var sum = function (o) { return o && typeof o === 'object' ? Object.keys(o).filter(function (k) { return typeof o[k] !== 'object'; }).slice(0, 12).map(function (k) { return esc(k) + ' ' + esc(o[k]); }).join('，') : ''; };
    return '<p class="op-row"><button type="button" class="op-btn" data-o="pg-ul-back">← 回列表</button></p>' +
      '<section class="op-card"><h2>' + esc(u.name || u.email || u.phone || '使用者') + '</h2>' + kv([
        ['使用者代號', '<code>' + esc(u.id) + '</code> <button type="button" class="op-btn" style="padding:0 14px" data-o="pg-ul-copy" data-k="' + esc(u.id) + '">複製</button>'],
        u.email && ['信箱', esc(u.email)], u.phone && ['手機', esc(u.phone)],
        ['登入方式', esc((u.providers || []).join('、') || '—') + (u.confirmed ? '' : '（還沒驗證）')],
        ['註冊', d10(u.created)], ['最後登入', d10(u.lastSignIn)], u.banned && ['停用到', d10(u.banned)]
      ]) + '</section>' +
      '<section class="op-card"><h2>會員與額度</h2>' + kv([
        ['現在的等級', esc(P.name) + (P.via === 'pass' ? '（日卡；原本是 ' + esc(P.base) + '）' : '') + (P.tierUntil ? '，到 ' + d10(P.tierUntil) : P.via === 'free' ? '（免費）' : '')],
        P.passUntil && ['日卡到', d10(P.passUntil)],
        ['額度重置', d10(P.reset)],
        P.monthChat != null && ['本月基礎聊天', (d.usage.month == null ? '—' : nf(d.usage.month)) + ' / ' + nf(P.monthChat) + ' 次']
      ]) + tbl(['類別', '今天用了', '每天上限'], cats.map(function (c) { return [esc(CATN[c] || c), d.usage.today == null ? '—' : nf(ut[c] || 0), nf(lim[c] || 0)]; }), '今天各類別的額度') + '</section>' +
      '<section class="op-card"><h2>虹幣與對話包</h2>' + (w ? kv([['餘額', '<b>' + nf(w.coins) + '</b> 枚'], ['充值的', nf(w.paid)], ['贈送的', nf(w.bonus) + (w.daily ? '（其中今天簽到的 ' + nf(w.daily) + '，' + esc(w.dailyDay || '') + '）' : '')], ['額外對話包', d.qpack == null ? '—' : nf(d.qpack) + ' 次'], d.caps && d.caps.caps && ['消費上限', esc(sum(d.caps.caps) || '沒有設定')]]) : UI().empty('讀不到錢包', '')) +
      '<h3 class="op-h3">送虹幣或會員給這個人</h3><div class="op-chips" role="group" aria-label="送什麼"><button type="button" data-o="pg-ul-gk" data-k="coins" aria-pressed="' + (UL.gift === 'coins') + '">虹幣</button><button type="button" data-o="pg-ul-gk" data-k="member" aria-pressed="' + (UL.gift === 'member') + '">會員</button></div>' +
      (UL.gift === 'coins' ? '<label class="op-lab" for="ulgc">幾枚虹幣</label><input class="op-in" id="ulgc" type="number" min="1" value="500">' : '<label class="op-lab" for="ulgt">等級</label><select class="op-sel" id="ulgt">' + X.uiHooks().tiers.map(function (t) { return '<option value="' + t[0] + '">' + esc(t[1]) + '</option>'; }).join('') + '</select><label class="op-lab" for="ulgd">幾天</label><input class="op-in" id="ulgd" type="number" min="1" max="3650" value="7">') +
      '<label class="op-lab" for="ulgn">備註（記在紀錄裡，例如「官方模型故障補償」）</label><input class="op-in" id="ulgn" maxlength="100"><p><button type="button" class="op-btn pri" data-o="pg-ul-gift">送出</button></p><p class="op-fine">送出就生效，沒辦法收回。</p></section>' +
      '<h2 class="op-h2">官方模型失敗紀錄<small>這個人最近遇到的；都有退點</small></h2>' + (d.fails && d.fails.length ? tbl(['時間', '模型', 'HTTP', '類型', '上游說'], d.fails.map(function (x) { return [d10(x.t), '<code>' + esc(x.model) + '</code>', esc(x.status || '—'), esc(UPN[x.code] || x.code), '<code>' + esc(x.said || '') + '</code>']; }), '這個人的官方模型失敗') : UI().empty('沒有失敗紀錄', '只記得最近 60 筆全站失敗；更早的不在這裡。')) +
      '<h2 class="op-h2">虹幣進出<small>最近 40 筆</small></h2>' + (d.coinTx == null ? UI().empty('讀不到', '') : d.coinTx.length ? tbl(['時間', '金額', '之後餘額', '類型', '說明'], d.coinTx.map(function (x) { return [d10(x.created_at), (x.amount > 0 ? '+' : '') + nf(x.amount), nf(x.balance), x.kind === 'refund' ? '<span class="op-tag paid">退回</span>' : esc(TXN[x.kind] || x.kind), esc(x.note || '')]; }), '虹幣進出') : UI().empty('沒有虹幣紀錄', '')) +
      (d.qpackTx && d.qpackTx.length ? '<h2 class="op-h2">對話包進出</h2>' + tbl(['時間', '次數', '之後剩', '類型', '說明'], d.qpackTx.map(function (x) { return [d10(x.created_at), (x.amount > 0 ? '+' : '') + nf(x.amount), nf(x.balance), esc(TXN[x.kind] || x.kind), esc(x.note || '')]; }), '對話包進出') : '') +
      '<h2 class="op-h2">還在結算中的扣點<small>回覆寫完就結算；失敗會整筆退掉</small></h2>' + (d.charges == null ? UI().empty('讀不到', '') : d.charges.length ? tbl(['時間', '類別', '扣幾次'], d.charges.map(function (x) { return [d10(x.at), esc(CATN[x.cat] || x.cat), nf(x.cost)]; }), '未結算扣點') : UI().empty('沒有', '')) +
      '<h2 class="op-h2">訂單</h2>' + (d.orders == null ? UI().empty('讀不到', '') : d.orders.length ? tbl(['代碼', '內容', '金額', '狀態', '方式', '建立', '開通'], d.orders.map(function (o) { return ['<code>' + esc(o.code) + '</code>', esc(o.title), '¥' + nf(o.amount_cny), '<span class="op-tag ' + esc(o.status) + '">' + esc(OSTN[o.status] || o.status) + '</span>', esc(o.method || ''), d10(o.created_at), d10(o.paid_at)]; }), '這個人的訂單') : UI().empty('沒有訂單', '')) +
      (d.entitlements && d.entitlements.length ? '<h2 class="op-h2">擁有的素材</h2><p>' + d.entitlements.map(function (e) { return '<code>' + esc(e.sku) + '</code>'; }).join(' ') + '</p>' : '') +
      '<h2 class="op-h2">雲端存檔<small>只有摘要，不含內容</small></h2>' + (d.saves && d.saves.length ? tbl(['身分', '版本', '摘要', '更新'], d.saves.map(function (x) { return [esc(x.scope === 'origin' ? '主身分' : '小號 ' + String(x.scope).slice(0, 8)), nf(x.rev), esc(sum(x.summary)), d10(x.updated_at)]; }), '雲端存檔') : UI().empty('沒有雲端存檔', '角色和對話存在使用者自己的裝置上，沒上傳就看不到。'));
  }
  function ulOpen(id) {
    UL.id = id; fill('pgul', UI().loading('讀取這個人的資料')); var f = document.getElementById('pgulf'); if (f) f.hidden = true;
    X.api('/admin/user?id=' + encodeURIComponent(id)).then(function (d) { if (alive('ulist') && UL.id === id) { UL.d = d; fill('pgul', ulDetail(d)); box.scrollIntoView && window.scrollTo(0, 0); } }, function (e) { if (alive('ulist')) fill('pgul', '<p class="op-row"><button type="button" class="op-btn" data-o="pg-ul-back">← 回列表</button></p>' + UI().state(e, 'data-o="pg-ul-open" data-k="' + esc(id) + '"', '這個人的資料讀不到')); });
  }
  function opRef() { try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) { /* 舊瀏覽器 */ } return 'op-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12); }
  function ulGift(btn) {
    var id = UL.id, note = (document.getElementById('ulgn') || {}).value || '', b = { user: id, note: note.trim() };
    if (UL.gift === 'coins') { b.coins = Number((document.getElementById('ulgc') || {}).value) || 0; if (!(b.coins > 0)) { X.toast('虹幣數量要大於 0'); return; } }
    else { b.tier = document.getElementById('ulgt').value; b.days = Number(document.getElementById('ulgd').value) || 7; }
    if (!window.confirm(UL.gift === 'coins' ? '送 ' + b.coins + ' 枚虹幣給這個人？送出就沒辦法收回。' : '送 ' + b.days + ' 天會員給這個人？送出就沒辦法收回。')) return;
    // 操作編號：同一次操作重送（按兩下、網路斷掉再按）後端只會送一次；送成功或改了要送的東西才換新的
    var key = JSON.stringify(b);
    if (!UL.gref || UL.grefFor !== key) { UL.gref = opRef(); UL.grefFor = key; }
    b.ref = UL.gref;
    btn.disabled = true;
    X.api('/admin/grant', b).then(function (r) { UL.gref = ''; X.toast(r && r.dup ? '這次操作之前已經送到了，沒有重複送' : '送出了'); ulOpen(id); }, function (e) { btn.disabled = false; X.oops(e); });
  }
  R.ulist = function () {
    UL.id = '';
    box.innerHTML = head('ulist') + '<div id="pgulf">' + ulForm() + '</div><div id="pgul"></div>';
    document.getElementById('ulf').addEventListener('submit', function (e) { e.preventDefault(); UL.q = document.getElementById('ulq').value.trim(); UL.page = 1; ulLoad(); });
    ulLoad();
  };
  R.channels = function () {
    var pay = X.D.ping && X.D.ping.pay;
    var P = [['alipay', '支付寶官方'], ['wechat', '微信支付官方'], ['stripe', '信用卡（Stripe）'], ['tipAlipay', '支付寶收款碼'], ['tipWechat', '微信收款碼']];
    box.innerHTML = head('channels') + '<h2 class="op-h2">對話模型</h2>' + pending('pgch', '正在問後端') +
      '<h2 class="op-h2">收款管道</h2>' + (pay ? '<ul class="op-checks">' + P.map(function (p) { var on = !!pay[p[0]]; return '<li class="' + (on ? 'ok' : 'skip') + '"><i aria-hidden="true">' + (on ? '✓' : '–') + '</i><div><b>' + p[1] + '</b><p>' + (on ? '開著' : '沒有開') + '</p></div></li>'; }).join('') + '</ul>' : '<p class="op-fine">後端沒有回報開了哪些收款方式。</p>') +
      '<h2 class="op-h2">語音</h2><ul class="op-checks"><li class="skip"><i aria-hidden="true">–</i><div><b>ElevenLabs、Fish Audio</b><p>未檢查：語音由 App 直接連，用使用者自己的金鑰，後端沒有經手。</p></div></li></ul>' +
      soon('之後：每個渠道的用量、錯誤率、自動切換');
    X.api('').then(function (r) {
      if (!alive('channels')) return;
      fill('pgch', '<ul class="op-checks"><li class="' + (r.ready ? 'ok' : 'bad') + '"><i aria-hidden="true">' + (r.ready ? '✓' : '✕') + '</i><div><b>官方模型的上游</b><p>' + (r.ready ? '設定好了' : '還沒設定好') + (r.adv ? '；有進階模型' : '；沒有進階模型') + '</p></div></li></ul>');
    }, function (e) { fill('pgch', UI().state(e, 'data-o="reload"', '讀不到')); });
  };
  R.billing = function () {
    box.innerHTML = head('billing') + pending('pgbill', '扣點規則讀取中') + soon('之後：每次對話實際用掉多少字（詞元）、花了多少錢，按模型、等級、天數統計');
    plans().then(function (r) {
      if (!alive('billing')) return;
      var lc = r.lenCost || [], cp = r.coinPerReply || {}, lens = r.lens || [];
      fill('pgbill', '<h2 class="op-h2">回覆長度 → 扣幾次額度</h2>' + tbl(['回覆字數（含）', '扣幾次'], lc.map(function (x, i) { return [(i ? nf(lc[i - 1][0] + 1) : '1') + '～' + nf(x[0]) + ' 字', nf(x[1]) + ' 次']; }), '回覆長度扣次規則') +
        '<h2 class="op-h2">額度用完後，用虹幣換一則</h2>' + tbl(['回覆長度', '字數', '每則虹幣'], lens.map(function (l) { return [esc(l.name), nf(l.min) + '～' + nf(l.max), nf(l.rc != null ? l.rc : cp[l.id])]; }), '虹幣兌換對話的價格') +
        (r.qpacks && r.qpacks.length ? '<h2 class="op-h2">額外對話包</h2>' + tbl(['名稱', '對話次數', '虹幣'], r.qpacks.map(function (q) { return [esc(q.name), nf(q.n), nf(q.rc)]; }), '額外對話包') : '') +
        '<p class="op-fine">這些是後端正在用的規則（quota.ts）。改了要重新部署後端。</p>');
    }, function (e) { fill('pgbill', UI().state(e, 'data-o="reload"', '扣點規則讀不到')); });
  };

  // 官方角色
  var CAT = { urban: '現代都市', ancient: '古風', fantasy: '幻想', scifi: '科幻' }, OFF = { v: null, cat: 'all' };
  R.officials = function () {
    box.innerHTML = head('officials') + '<p class="op-tipline"><b>唯讀。</b>改官方角色要改程式，之後接上後端就能在這裡改。資料由 tools/ops-data/officials.mjs 從 App 產生。</p>' + pending('pgoff', '官方角色讀取中');
    (OFF.v ? Promise.resolve(OFF.v) : fetch('data/officials.json', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(); return r.json(); })).then(function (d) { OFF.v = d; drawOff(); }, function () { fill('pgoff', UI().empty('官方角色的清單讀不到', '重新整理網頁試試；工程人員要跑 node tools/ops-data/officials.mjs 產生 ops/data/officials.json。')); });
  };
  function drawOff() {
    if (!alive('officials')) return;
    var l = OFF.v.list || [], cats = ['all'].concat(Object.keys(CAT)), sel = l.filter(function (c) { return OFF.cat === 'all' || c.cat === OFF.cat; });
    fill('pgoff', '<div class="op-chips" role="group" aria-label="分類">' + cats.map(function (k) { var n = k === 'all' ? l.length : l.filter(function (c) { return c.cat === k; }).length; return '<button type="button" data-o="pg-ocat" data-k="' + k + '" aria-pressed="' + (OFF.cat === k) + '">' + (k === 'all' ? '全部' : CAT[k]) + '<i>' + n + '</i></button>'; }).join('') + '</div>' +
      '<ul class="op-chars">' + sel.map(function (c) {
        var age = c.ageNote || (c.age ? String(c.age) + (/^\d+$/.test(String(c.age)) ? ' 歲' : '') : '');
        var bio = [c.gender, age].filter(Boolean).join(' · ');
        var v = c.voice;
        return '<li class="op-char"><img src="..' + esc(c.avatar || '') + '" alt="" loading="lazy" width="56" height="56"><div><b>' + esc(c.name) + '</b><span class="op-meta"><span>' + esc(CAT[c.cat] || c.cat || '') + '</span>' + (c.nation ? '<span>' + esc(c.nation) + '</span>' : '') + (bio ? '<span>' + esc(bio) + '</span>' : '') + (c.library ? '<span>角色庫</span>' : '<span>自動加入</span>') + (c.fan ? '<span>二創</span>' : '') + '</span>' +
          (c.tagline ? '<p class="op-tagline">「' + esc(c.tagline) + '」</p>' : '') +
          '<p class="op-fine">聲音：' + (v && v.provider === 'browser' ? '瀏覽器內建語音（沒有指定聲音庫的聲音）' + (v.language ? ' · ' + esc(v.language) : '') : v && v.provider ? esc(v.provider === 'elevenlabs' ? 'ElevenLabs' : v.provider === 'fish' ? 'Fish Audio' : v.provider) + ' · <code>' + esc(v.voiceId || '') + '</code>' + (v.model ? ' · ' + esc(v.model) : '') + (v.language ? ' · ' + esc(v.language) : '') : '沒有指定（用預設）') + '</p>' +
          '<details class="op-adv"><summary>人設與背景</summary>' + (c.occupation ? '<p><b>職業：</b>' + esc(c.occupation) + '</p>' : '') + (c.relation ? '<p><b>關係：</b>' + esc(c.relation) + '</p>' : '') + (c.persona ? '<p>' + esc(c.persona) + '</p>' : '') + (c.opening ? '<p><b>第一句話：</b>' + esc(c.opening) + '</p>' : '') + '</details></div></li>';
      }).join('') + '</ul>');
  }
  R.ugc = function () {
    var c = X.D.lib.v;
    box.innerHTML = head('ugc') + '<div class="op-stats">' + [['approved', '已上架'], ['pending', '等你審核'], ['reported', '被檢舉'], ['hidden', '已下架']].map(function (k) {
      return '<div class="op-stat"><small>' + k[1] + '</small>' + (c ? '<b>' + nf(c[k[0]] || 0) + '<u>個角色</u></b>' : '<b class="na">' + (X.D.lib.wait ? '讀取中…' : '讀不到') + '</b>') + '<span class="op-per">角色庫現在的數量</span></div>';
    }).join('') + '</div><div class="op-row">' + goBtn('lib', '去角色審核') + '</div>' +
      '<h2 class="op-h2">角色編輯器<small>規劃中：在後台直接修改玩家角色</small></h2>' + plainTbl(CHARCATS, '角色編輯器的分類');
  };

  // 聲音庫
  var LANG = { 'zh-TW': '國語（台灣）', 'zh-CN': '普通話', 'zh-HK': '粵語', 'ja-JP': '日語', 'ko-KR': '韓語', 'en-US': '英語（美）', 'en-GB': '英語（英）' };
  var VF = [['all', '全部'], ['zh-TW', '國語（台灣）'], ['zh-CN', '普通話'], ['zh-HK', '粵語'], ['ja-JP', '日語'], ['ko-KR', '韓語'], ['en', '英語']];
  var VO = { f: 'all', audio: null }, G = { f: '女聲', m: '男聲', n: '中性' }, AGE = { teen: '少年少女', young: '青年', adult: '成熟' };
  R.voices = function () {
    box.innerHTML = head('voices') + pending('pgvo', '聲音庫讀取中');
    if (window.YWVoiceLib) { drawVo(); return; }
    var s = document.createElement('script'); s.src = '../os/voice-lib.js'; s.onload = drawVo; s.onerror = function () { fill('pgvo', UI().empty('聲音庫讀不到', '重新整理網頁試試。')); }; document.head.appendChild(s);
  };
  function drawVo() {
    if (!alive('voices') || !window.YWVoiceLib) return;
    var all = window.YWVoiceLib.list || [], m = function (v) { return VO.f === 'all' || (VO.f === 'en' ? /^en-/.test(v.l) : v.l === VO.f); }, l = all.filter(m);
    fill('pgvo', '<div class="op-chips" role="group" aria-label="語言">' + VF.map(function (f) { var n = all.filter(function (v) { return f[0] === 'all' || (f[0] === 'en' ? /^en-/.test(v.l) : v.l === f[0]); }).length; return '<button type="button" data-o="pg-vf" data-k="' + f[0] + '" aria-pressed="' + (VO.f === f[0]) + '">' + f[1] + '<i>' + n + '</i></button>'; }).join('') + '</div>' +
      '<p class="op-fine">共 ' + all.length + ' 個（清單版本 ' + esc(window.YWVoiceLib.rev || '') + '）。試聽用供應商公開的試聽檔，不花額度。另外有 ' + (window.YWVoiceLib.cloud || []).length + ' 個 SiliconFlow 的聲音不列在這裡：玩家的「AI 服務」有它的金鑰才會出現，沒有試聽檔。</p>' +
      tbl(['名字', '語言', '聲音', '音色', '供應商與代碼', '試聽'], l.map(function (v) {
        var i = all.indexOf(v);
        return ['<b>' + esc(v.n) + '</b>' + (v.o ? ' <span class="op-tag plan">原創</span>' : '') + '<br><small>' + esc(v.d || '') + '</small>', esc(LANG[v.l] || v.l), esc((G[v.g] || '') + ' · ' + (AGE[v.a] || '')), esc((v.t || []).join('、')),
          esc(v.p === 'fish' ? 'Fish Audio' : 'ElevenLabs') + '<br><code>' + esc(v.id) + '</code>', v.pv ? '<button type="button" class="op-btn" data-o="pg-play" data-i="' + i + '" aria-label="試聽 ' + esc(v.n) + '">▶ 試聽</button>' : '—'];
      }), '聲音庫'));
  }

  R.reports = function () {
    box.innerHTML = head('reports') + pending('pgrpt', '檢舉數量讀取中');
    var c = X.D.lib.v;
    var tryApi = function (p) { return X.api(p).then(function (v) { return v; }, function (e) { return { err: e }; }); };
    Promise.all([tryApi('/admin/chats/counts'), tryApi('/admin/forum/counts'), tryApi('/admin/market/counts'), tryApi('/admin/scr/counts'), tryApi('/admin/link?status=open')]).then(function (rr) {
      var cc = rr[0], fc = rr[1], mc = rr[2] || {}, sc = rr[3] || {}, kc = rr[4] || {};
      if (!alive('reports')) return;
      var rows = [
        ['角色庫被檢舉的角色', c ? c.reported || 0 : null, X.D.lib.err, 'lib', '3 位不同玩家檢舉會先自動下架'],
        ['真人好友的檢舉', kc.err ? null : kc.open || 0, kc.err, 'link', '訊息、帳號、動態、名片、坑單、提問箱'],
        ['論壇被檢舉的貼文與留言', fc.err ? null : fc.reported || 0, fc.err, 'forum', 'ANGEL TALK：3 位不同玩家檢舉會先自動隱藏'],
        ['被檢舉的對話', cc.err ? null : cc.reported || 0, cc.err, 'chat', '使用者檢舉自己的一段對話'],
        ['應用市場被檢舉的作品', mc.err ? null : mc.reported || 0, mc.err, 'market', '3 位不同玩家檢舉會先自動下架'],
        ['劇本庫被檢舉的劇本', sc.err ? null : sc.reported || 0, sc.err, 'scr', '3 位不同玩家檢舉會先自動下架']
      ];
      fill('pgrpt', '<ul class="op-todo">' + rows.map(function (r) {
        return '<li><button type="button" data-o="goto" data-t="' + r[3] + '"' + (r[3] === 'lib' ? ' data-l="reported"' : '') + (r[3] === 'forum' ? ' data-f="reported"' : '') + (r[3] === 'market' ? ' data-mk="reported"' : '') + (r[3] === 'scr' ? ' data-sc="reported"' : '') + '><i>' + (r[1] == null ? '?' : r[1]) + '</i><span><b>' + r[0] + '</b><small>' + (r[1] == null ? '讀不到' + (r[2] ? '（' + UI().explain(r[2]).title + '）' : '') : r[4]) + '</small></span><em>去看 →</em></button></li>';
      }).join('') + '</ul>' + soon('ANGEL.NET（裝置上的社群）貼文與留言的舉報：還沒有（內容沒有存到後端）。ANGEL TALK 玩家論壇的檢舉在「論壇審核」'));
    });
  };

  function shopPage(id, cat) {
    box.innerHTML = head(id) + pending('pgshop', '商城清單讀取中') + plannedCardInline('上架、下架、改價格要改後端程式（index.ts 的 ITEMS）再部署；之後接上素材管理路由就能在這裡改。');
    plans().then(function (r) {
      if (!alive(id)) return;
      var l = (r.items || []).filter(function (x) { return x.cat === cat; }), sh = (r.shop || []).filter(function (x) { return x.id === cat; })[0];
      fill('pgshop', (sh ? '<p class="op-tipline">' + esc(sh.name) + ' ' + esc(sh.en || '') + ' · ' + esc(sh.preview || '') + '</p>' : '') +
        (l.length ? tbl(['編號', '名稱', '英文名', '價格', '說明'], l.map(function (x) { return ['<code>' + esc(x.sku) + '</code>', esc(x.name), esc(x.en || ''), '¥' + nf(x.price), esc(x.desc || '')]; }), '商城清單') : UI().empty('這一類目前沒有上架的素材', '')));
    }, function (e) { fill('pgshop', UI().state(e, 'data-o="reload"', '商城清單讀不到')); });
  }
  R.themes = function () { shopPage('themes', 'desk'); };
  R.furniture = function () { shopPage('furniture', 'furniture'); };
  R.brushes = function () { shopPage('brushes', 'brush'); };

  R.welcome = function () {
    box.innerHTML = head('welcome') + pending('pgwel', '新手禮設定讀取中');
    plans().then(function (r) {
      if (!alive('welcome')) return;
      var w = r.welcomeGift || {};
      var rows = [['名稱', esc(w.title || '—')], ['贈送虹幣', w.coins != null ? nf(w.coins) + ' 枚' : '—'], ['額外對話', w.chats != null ? nf(w.chats) + ' 次' : '—'], ['免費語音通話', w.voiceSec != null ? nf(w.voiceSec) + ' 秒' : '—'], ['免費視訊通話', w.videoSec != null ? nf(w.videoSec) + ' 秒' : '—'], ['紀念徽章', w.badge ? '有' : '—']];
      fill('pgwel', (r.welcome === 0 ? '<p class="op-warn">新手禮現在關著（後端設定 WARMTH_WELCOME＝0），新帳號領不到。</p>' : '') + tbl(['項目', '內容'], rows, '新手禮內容（後端正在用的）') +
        '<p class="op-fine">每個帳號只能領一次。要改虹幣數量：後端設定 WARMTH_WELCOME；其他內容在 quota.ts。領取人數：規劃中（需要統計路由）。</p>');
    }, function (e) { fill('pgwel', UI().state(e, 'data-o="reload"', '新手禮設定讀不到')); });
  };

  function fnPing(f) {
    var r = root(); if (!r) return Promise.resolve({ f: f, st: 'skip' });
    var ac = typeof AbortController === 'function' ? new AbortController() : null, t = setTimeout(function () { if (ac) ac.abort(); }, 12000);
    return fetch(r + '/' + f, { cache: 'no-store', signal: ac ? ac.signal : undefined }).then(function (res) {
      clearTimeout(t); return res.json().catch(function () { return null; }).then(function (j) { return { f: f, st: res.status === 404 ? 'bad' : res.ok ? 'ok' : 'warn', code: res.status, v: j && j.v }; });
    }, function () { clearTimeout(t); return { f: f, st: 'bad', code: 0 }; });
  }
  var FNDESC = { llm: '官方對話、會員、訂單、後台', relay: '轉送（App 連外部服務）', mcp: 'MCP 服務', push: '推播', inbox: '收件匣（iPhone 推播）', account: '帳號', studio: '電腦工作室（生圖）', 'moss-live': '直播', ocr: '文字辨識', bili: 'B 站', b23: 'B 站短網址', 'sms-hook': '簡訊驗證碼' };
  R.versions = function () {
    var p = X.D.ping;
    box.innerHTML = head('versions') + '<div class="op-stats two"><div class="op-stat"><small>後端（官方對話服務）</small>' + (p && p.v != null ? '<b>第 ' + esc(p.v) + '<u>版</u></b>' : '<b class="na">讀不到</b>') + '<span class="op-per">登入時後端回報的</span></div>' +
      '<div class="op-stat"><small>這個後台</small><b>v2<u>2026-12</u></b><span class="op-per">WARMTH ADMIN CONSOLE</span></div></div>' +
      '<h2 class="op-h2">每一支後端服務<small>真的去問一次：有回應＝開著</small></h2>' + pending('pgver', '正在一支一支問');
    if (!root()) { fill('pgver', '<p class="op-fine">後端位址不是標準的格式，沒辦法推算其他服務的網址，未檢查。</p>'); return; }
    Promise.all(FNS.map(fnPing)).then(function (res) {
      if (!alive('versions')) return;
      var W = { ok: '✓ 有回應', warn: '有回應（', bad: '✕ 沒有回應', skip: '未檢查' };
      fill('pgver', tbl(['服務', '用途', '狀態', '版本'], res.map(function (x) { return ['<code>' + esc(x.f) + '</code>', esc(FNDESC[x.f] || ''), x.st === 'warn' ? '有回應（狀態 ' + x.code + '）' : x.st === 'bad' && x.code ? '✕ 沒有部署（狀態 ' + x.code + '）' : W[x.st], x.v != null ? '第 ' + esc(x.v) + ' 版' : '—']; }), '後端服務') +
        '<p class="op-fine">「沒有回應」也可能是瀏覽器擋下（這支服務沒有允許後台的網址）。要部署：GitHub → Actions →「後端部署（Supabase）」。版本發布紀錄：規劃中。</p>');
    });
  };
  R.mcp = function () {
    box.innerHTML = head('mcp') + pending('pgmcp', '正在問 MCP 服務') + '<p class="op-fine">怎麼接、有哪些工具：docs/mcp-services.md。</p>' + soon('之後：誰連進來、用了哪些工具、停用某個連線');
    if (!root()) { fill('pgmcp', '<p class="op-fine">未檢查：後端位址不是標準格式。</p>'); return; }
    fnPing('mcp').then(function (x) { if (!alive('mcp')) return; fill('pgmcp', '<ul class="op-checks"><li class="' + (x.st === 'ok' ? 'ok' : 'bad') + '"><i aria-hidden="true">' + (x.st === 'ok' ? '✓' : '✕') + '</i><div><b>MCP 服務</b><p>' + (x.st === 'ok' ? '有回應' + (x.v != null ? '（第 ' + esc(x.v) + ' 版）' : '') : '沒有回應' + (x.code ? '（狀態 ' + x.code + '）' : '')) + '</p></div></li></ul>'); });
  };
  R.webhook = function () {
    var b = (X.base && X.base()) || '', pay = (X.D.ping && X.D.ping.pay) || {};
    var rows = [['Stripe 付款通知', b + '/stripe-webhook', pay.stripe ? '信用卡開著' : '信用卡沒開'], ['支付寶付款通知', b + '/pay/alipay/notify', pay.alipay ? '支付寶官方開著' : '支付寶官方沒開'], ['微信支付通知', b + '/pay/wechat/notify', pay.wechat ? '微信支付官方開著' : '微信支付官方沒開']];
    box.innerHTML = head('webhook') + tbl(['用途', '網址（填到付款平台）', '這個管道'], rows.map(function (r) { return [r[0], '<code>' + esc(r[1]) + '</code>', r[2]]; }), '付款通知網址') +
      '<ul class="op-checks"><li class="skip"><i aria-hidden="true">–</i><div><b>營運通知（WARMTH_NOTIFY_URL）</b><p>未檢查：有人付款等確認、有新回報時通知你。後端不會回報有沒有設定。</p></div></li></ul>' + soon('之後：每一次通知的送達紀錄、失敗重送');
  };

  R.admins = function () {
    var n = sessionStorage.getItem('warmth.ops.name') || '';
    box.innerHTML = head('admins') + '<section class="op-card"><h2>現在怎麼進後台</h2><ul class="op-plan-list">' +
      '<li><b>一把管理金鑰</b><span>後端設定 WARMTH_ADMIN_TOKEN。拿到這串的人都能進來，權限一樣。</span></li>' +
      '<li><b>金鑰只留在這個分頁</b><span>關掉分頁就忘記；不會存在網站或程式裡。</span></li>' +
      '<li><b>名字是自己填的</b><span>只在存取紀錄開著時用來記「誰看了對話」。這個分頁現在的名字：' + (n ? esc(n) : '還沒填') + '。</span></li>' +
      '<li><b>換金鑰</b><span>到 Supabase → Edge Functions → Secrets 改 WARMTH_ADMIN_TOKEN，舊的立刻失效。</span></li></ul></section>' +
      plannedCardInline('多位管理員帳號（各自登入）、角色權限（例如客服只看得到回報）、兩步驟驗證：需要管理員帳號表與登入流程，見 docs/ops-v2-backend.md。');
  };

  // 聊天查看存取紀錄：開關（GET／POST /admin/chat/audit）＋紀錄
  var AU = { on: null, err: null, missing: false };
  function auditGet() {
    return X.api('/admin/chat/audit').then(function (r) { AU.on = !(r && r.on === false); AU.err = null; AU.missing = false; return AU; }, function (e) { AU.on = null; AU.err = e; AU.missing = e && e.kind === 'missing'; return AU; });
  }
  function auditCard() {
    var on = AU.on;
    var state = on === null ? (AU.missing ? '<p><b>後端還沒有這個開關。</b>要部署最新的 llm 函式與資料庫更新（GitHub → Actions →「後端部署（Supabase）」）。在那之前一律留紀錄、看對話要先填名字。</p>' : AU.err ? '<p>讀不到現在的設定（' + UI().explain(AU.err).title + '）。讀不到時一律當作開著（要填名字）。</p>' : '<p>讀取中…</p>')
      : '<p>現在：<b>' + (on ? '開著' : '關著（內測）') + '</b>。' + (on ? '每次打開對話、用內容搜尋都會記下是誰、什麼時候、看了哪一段，要先填名字。' : '查看對話不留紀錄、不用填名字。') + '</p>';
    return '<section class="op-card op-audit"><h2>聊天查看存取紀錄</h2>' + state +
      (on === null ? '' : '<div class="op-row"><button type="button" class="op-switch" role="switch" aria-checked="' + on + '" data-o="pg-audit"><i aria-hidden="true"></i><span>' + (on ? '開' : '關') + '</span></button><span class="op-fine">按一下切換成「' + (on ? '關' : '開') + '」</span></div>') +
      '<p class="op-warn" role="note">⚠ 正式上線或送商店審核前要打開。</p></section>';
  }
  R.audit = function () {
    box.innerHTML = head('audit') + '<div id="pgaudit">' + auditCard() + '</div><h2 class="op-h2">存取紀錄<small>關著的時候不會再增加</small></h2>' + pending('pglog', '存取紀錄讀取中');
    auditGet().then(function () { fill('pgaudit', auditCard()); });
    X.api('/admin/chat/log?limit=100').then(function (r) { if (!alive('audit')) return; fill('pglog', window.OpsMonitor ? window.OpsMonitor.logHtml(r.list || [], X.uiHooks()) : ''); }, function (e) { fill('pglog', UI().state(e, 'data-o="reload"', '存取紀錄讀不到')); });
  };
  function toggleAudit(b) {
    if (AU.on === null) return;
    var next = !AU.on;
    if (!window.confirm(next ? '打開存取紀錄？之後查看對話要先填名字，每次都會記下來。' : '關掉存取紀錄？之後查看對話不會留紀錄。內測可以關，正式上線或送商店審核前一定要打開。')) return;
    b.disabled = true;
    X.api('/admin/chat/audit', { on: next }).then(function (r) {
      AU.on = !(r && r.on === false); if (window.OpsMonitor && window.OpsMonitor.setAudit) window.OpsMonitor.setAudit(AU.on);
      X.toast(AU.on ? '存取紀錄打開了' : '存取紀錄關掉了（內測）'); fill('pgaudit', auditCard()); fill('pgpriv', privacyBody());
      var s = document.querySelector('[data-o="pg-audit"]'); if (s) s.focus();
    }, function (e) { b.disabled = false; X.oops(e); });
  }
  function privacyBody() {
    var on = AU.on, notice = (window.YOWEN_AUTH_CONFIG || {}).chatMonitorNotice;
    return '<section class="op-card"><h2>現在的模式</h2><p>' + (on === false ? '<b>內測：關閉存取紀錄。</b>營運人員用管理金鑰可以查看登入使用者存到後端的聊天，查看<b>不會留下紀錄</b>。' : on ? '<b>存取紀錄開著。</b>營運人員用管理金鑰可以查看登入使用者存到後端的聊天，每一次查看都會記下是誰、什麼時候、看了哪一段。' : AU.missing ? '<b>存取紀錄一律開著</b>（後端還沒有開關）。每一次查看都會記下來。' : '讀不到現在的設定。') + '</p>' +
      '<div class="op-row">' + goBtn('audit', '到操作日誌切換') + '</div></section>' +
      '<section class="op-card"><h2>後台看得到、看不到什麼</h2><ul class="op-plan-list">' +
      '<li><b>聊天</b><span>登入的使用者，聊天訊息會另外存一份到後端，保留 180 天；只有管理金鑰讀得到。</span></li>' +
      '<li><b>使用者代號</b><span>聊天監控只顯示代號（U- 加 8 碼），不顯示信箱或手機號碼。</span></li>' +
      '<li><b>使用者列表</b><span>信箱只顯示前兩個字和網域、手機只顯示末四碼；可以用完整信箱搜尋，但畫面不會顯示完整信箱。看得到等級、額度、虹幣、訂單、存檔摘要（不含聊天或角色內容）。</span></li>' +
      '<li><b>金鑰</b><span>畫面上不會出現任何金鑰。</span></li>' +
      '<li><b>App 裡的告知</b><span>「營運人員可能查看對話」的說明現在' + (notice === true ? '<b>打開</b>' : notice === false ? '<b>關著</b>（網站設定 chatMonitorNotice＝false）' : '讀不到') + '。</span></li></ul></section>' +
      // 上線前要開的：開了就打勾，兩個都開了就不再用警告框（2026-12-09 起告知與存取紀錄都打開，見 docs/ops-monitor.md）
      (on && notice === true ? '<section class="op-card"><h2>✓ 上線前的隱私設定都打開了</h2>' : '<section class="op-card op-warnbox"><h2>⚠ 正式上線或送商店審核前</h2>') + '<ul class="op-plan-list">' +
      '<li><b>' + (on ? '✓ 存取紀錄開著' : '打開存取紀錄') + '</b><span>「安全與權限 → 操作日誌」。' + (on ? '要關掉之前，先改 App 裡的告知與隱私權政策（它們都寫「每一次查看都會留下紀錄」）。' : '') + '</span></li>' +
      '<li><b>' + (notice === true ? '✓ App 裡的告知開著' : '打開 App 裡的告知') + '</b><span>' + (notice === true ? '使用者第一次聊天前會先看到說明，按「我知道了」之前聊天不送到後端。' : '把網站設定 chatMonitorNotice 改成 true（說明見 docs/ops-monitor.md）。') + '</span></li>' +
      '<li><b>隱私權政策</b><span>legal/privacy.html 第二節「聊天訊息副本」要跟這裡一致：聊天會存在伺服器、營運人員可能查看、每次查看留紀錄、保留 180 天。商店審核會檢查。</span></li></ul></section>';
  }
  R.privacy = function () {
    box.innerHTML = head('privacy') + '<div id="pgpriv">' + privacyBody() + '</div>';
    auditGet().then(function () { if (alive('privacy')) fill('pgpriv', privacyBody()); });
  };

  // ---------- 對外 ----------
  function render(id, el, x) {
    X = x; box = el; cur = id;
    if (R[id]) { R[id](); return; }
    if (PLAN[id]) {
      el.innerHTML = head(id) + plannedCard(id) + (PLAN[id].limit ? '<h2 class="op-h2">現在各等級每天的次數<small>後端正在用的</small></h2>' + pending('pglim', '讀取中') : '');
      if (PLAN[id].limit) plans().then(function (r) { if (alive(id)) fill('pglim', limitTable(r, PLAN[id].limit)); }, function (e) { fill('pglim', UI().state(e, 'data-o="reload"', '等級表讀不到')); });
      return;
    }
    el.innerHTML = head(id) + UI().empty('這一頁還沒有內容', '');
  }
  function click(a, b) {
    if (a === 'pg-pct') { CO.pct = Number(b.getAttribute('data-k')); Array.prototype.forEach.call(box.querySelectorAll('[data-o="pg-pct"]'), function (x) { x.setAttribute('aria-pressed', String(x === b)); }); fill('pgcoin', coinCalc(PL.v && PL.v.rate ? Number(PL.v.rate) : 500)); return true; }
    if (a === 'pg-csv') { csv(); return true; }
    if (a === 'pg-llm-test') { llmTest(); return true; }
    if (a === 'pg-ul-tier') { UL.tier = b.getAttribute('data-k'); UL.page = 1; Array.prototype.forEach.call(box.querySelectorAll('[data-o="pg-ul-tier"]'), function (x) { x.setAttribute('aria-pressed', String(x === b)); }); ulLoad(); return true; }
    if (a === 'pg-ul-page') { UL.page = Math.max(1, UL.page + Number(b.getAttribute('data-k'))); ulLoad(); return true; }
    if (a === 'pg-ul-open') { ulOpen(b.getAttribute('data-k')); return true; }
    if (a === 'pg-ul-back') { UL.id = ''; var f = document.getElementById('pgulf'); if (f) f.hidden = false; if (UL.last) fill('pgul', ulList(UL.last)); else ulLoad(); return true; }
    if (a === 'pg-ul-gk') { UL.gift = b.getAttribute('data-k'); if (UL.d) fill('pgul', ulDetail(UL.d)); return true; }
    if (a === 'pg-ul-gift') { ulGift(b); return true; }
    if (a === 'pg-ul-copy') { var id = b.getAttribute('data-k'); (navigator.clipboard ? navigator.clipboard.writeText(id) : Promise.reject()).then(function () { X.toast('複製好了'); }, function () { window.prompt('複製下面這段', id); }); return true; }
    if (a === 'pg-llm-save') { llmSave(false); return true; }
    if (a === 'pg-llm-reset') { llmSave(true); return true; }
    if (a === 'pg-llm-pick') { var ib = document.getElementById('llmb'); if (ib) { ib.value = b.getAttribute('data-k'); ib.focus(); ib.scrollIntoView({ block: 'center' }); } return true; }
    if (a === 'pg-ocat') { OFF.cat = b.getAttribute('data-k'); drawOff(); var f = box.querySelector('[data-o="pg-ocat"][data-k="' + OFF.cat + '"]'); if (f) f.focus(); return true; }
    if (a === 'pg-vf') { VO.f = b.getAttribute('data-k'); drawVo(); var g = box.querySelector('[data-o="pg-vf"][data-k="' + VO.f + '"]'); if (g) g.focus(); return true; }
    if (a === 'pg-play') { var v = (window.YWVoiceLib.list || [])[Number(b.getAttribute('data-i'))]; if (VO.audio) VO.audio.pause(); if (v && v.pv) { VO.audio = new Audio(v.pv); VO.audio.play().catch(function () { X.toast('試聽檔播不出來'); }); } return true; }
    if (a === 'pg-audit') { toggleAudit(b); return true; }
    if (a === 'pg-draftcopy') { var t = draftText(); if (!t) { X.toast('草稿是空的：先在表格最後一欄填數字'); return true; } (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { X.toast('複製好了'); }, function () { window.prompt('複製下面這段', t); }); return true; }
    if (a === 'pg-draftclear') { try { localStorage.removeItem('warmth.ops.plandraft'); } catch (e) { /* 沒關係 */ } R.plans(); X.toast('草稿清掉了'); return true; }
    return false;
  }
  function reset() { LLM.st = null; LLM.test = null; LLM.busy = ''; PL.v = null; PL.err = null; AU.on = null; AU.err = null; SVC.ai = { st: 'idle' }; if (VO.audio) VO.audio.pause(); }
  function stop() { if (VO.audio) { VO.audio.pause(); VO.audio = null; } }
  window.OpsPages = { groups: GROUPS, page: PAGE, planned: PLANNED, title: TITLE, render: render, click: click, homeTop: homeTop, checkServices: checkServices, reset: reset, stop: stop, has: function (id) { return !!PAGE[id]; } };
})();
