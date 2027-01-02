/* 桌面目錄 WARMTH DESK（window.WarmthDesk）
   主畫面＝核心應用＋自己加的捷徑。「哪些東西可以放上桌面、怎麼分類、預設擺哪些」只寫在這裡，
   主畫面（Home.dc.html、desk/panel.mjs）、App 資料庫（home-library.js）、「我的 → 桌面與捷徑」、圖示工坊都讀這一份。
   捷徑的鍵是 sc_<名字>，點了直接打開那個功能頁。從桌面移除只是拿掉圖示，功能和資料都不會動。
   排版存在 warmth.home.layout { v:1, sc:VER, L:{pages,dock}, F, lib, fseq }；sc＝這份排版整理到第幾版（見 VER）。
   在 icons.js 之後載入：捷徑也登記成圖示引擎認得的 App，換圖示風格、單獨換圖示都能用。 */
(function () {
  'use strict';
  if (window.WarmthDesk) return;
  var KEY = 'warmth.home.layout', LABELS = 'warmth.home.labels.v1';

  // ---------- 預設桌面：只留核心應用 ----------
  var CORE = {
    pages: [['forum', 'closet', 'mood', 'me'], ['neon', 'travel', 'games', 'chizu', 'bluu', 'market']],
    dock: ['chat', 'moments', 'photos', 'music']
  };
  // 1＝核心應用＋捷徑；2＝聊天組合包改在應用中心取得，備忘錄、時鐘、相機、記憶館、天氣瓶改成捷徑。
  // 比 VER 舊的排版第一次打開時整理一次，之後自己從「＋」加回來的不受影響
  var VER = 2;
  // 第 1 版以前的預設排列：舊排版裡沒記到的 App 照舊補上，不會少掉原本看得到的圖示
  var WAS = ['forum', 'closet', 'mood', 'me', 'space', 'photos', 'music', 'cycle', 'neon', 'map', 'diary', 'anima',
    'games', 'gifts', 'chizu', 'market', 'academy', 'farm', 'travel', 'chat', 'moments'];
  var OFF = { 1: ['dream', 'persona', 'shadow', 'wallet', 'library', 'identity'], 2: ['notes', 'clock', 'camera', 'memory', 'weather'] };
  // 在應用中心取得了才能放上桌面。組合包一次取得好幾個，放上桌面時收成一個資料夾
  var MARKET = ['buddy', 'roundtable', 'paint', 'timelab'];
  var RETIRED = ['drawparty', 'hop', 'festival', 'sc_kitchen', 'sms', 'angel'];
  var PACKS = { talkpack: ['couple', 'mail', 'phone'] };

  // ---------- 功能捷徑（圖示線稿：Lucide，ISC） ----------
  // The desktop uses a 192 px derivative. Keep the original PNG for
  // older WebViews and the app's independent install icon.
  var bluuIcon = window.CSS?.supports?.('background-image', 'image-set(url("x.webp") type("image/webp"))')
    ? '../os/art/bluu-192.webp' : '../bluu/img/launcher-192.png';
  var BUILTIN = {
    bluu: { n: 'Bluu.', href: 'Bluu.html', g: 'gChat', c: ['#C5E6FF', '#5897CB'], k: '布嚕 布噜 Bluu. BLUU LIFE 生活助手 生活庫 萬物相機 健康 Health 小藍狗 3D 醫療聯絡簿 睡眠 經期 飲水 運動 食材 小屋 旅行 芝芝 日程 衣櫃 物流 包裹 家務 收納 記帳',
      img: bluuIcon, d: 'M5 8c1-4 13-4 14 0l.7 5c.4 8-15.8 8-15.4 0zM5 8C2 8 .8 16 4.1 15M19 8c3 0 4.2 8 .9 7M9 11.5v.3M15 11.5v.3M10 15q2 2.2 4 0M12 15v-1' },
  };
  var SC = {
    sc_ask: { n: '問芝芝', href: 'Chizu.html#/chat', g: 'gMood', c: ['#FFF0C4', '#E3A93C'], k: '芝芝 助手 對話 AI 提問',
      d: 'M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5M12 17h.01' },
    sc_today: { n: '芝芝今日', href: 'Chizu.html#/today', g: 'gMood', c: ['#FFF0C4', '#E3A93C'], k: '首頁 小工具 總覽',
      d: 'M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41' },
    sc_tasks: { n: '待辦', href: 'Chizu.html#/tasks', g: 'gMe', c: ['#D6F0E0', '#5FA88A'], k: '任務 清單 提醒',
      d: 'M13 5h8M13 12h8M13 19h8M3 17l2 2 4-4M3 7l2 2 4-4' },
    sc_calendar: { n: '日程', href: 'Chizu.html#/calendar', g: 'gChat', c: ['#DCE8FF', '#7C9BE0'], k: '行事曆 月曆 行程',
      d: 'M8 2v3M16 2v3M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2zM3 9h18M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01M16 17h.01' },
    sc_notes: { n: '筆記', href: 'Chizu.html#/notes', g: 'gMood', c: ['#FFF0C4', '#E0A95C'], k: '文件 記錄',
      d: 'M2 6h4M2 10h4M2 14h4M2 18h4M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-16a2 2 0 0 1 2 -2zM9.5 8h5M9.5 12H16M9.5 16H14' },
    sc_focus: { n: '專注番茄鐘', href: 'Chizu.html#/focus', g: 'gCloset', c: ['#FFE0D2', '#E58A6B'], k: '專注小島 番茄鐘 計時 白噪音 自習',
      d: 'M10 2h4M12 14L15 11M4 14a8 8 0 1 0 16 0a8 8 0 1 0 -16 0' },
    sc_habits: { n: '習慣島', href: 'Chizu.html#/habits', g: 'gMe', c: ['#DDF0D2', '#7DB46C'], k: 'Habitopia 打卡 習慣 島嶼',
      d: 'M13 8c0-2.76-2.46-5-5.5-5S2 5.24 2 8h2l1-1 1 1h4M13 7.14A5.82 5.82 0 0 1 16.5 6c3.04 0 5.5 2.24 5.5 5h-3l-1-1-1 1h-3M5.89 9.71c-2.15 2.15-2.3 5.47-.35 7.43l4.24-4.25.7-.7.71-.71 2.12-2.12c-1.95-1.96-5.27-1.8-7.42.35M11 15.5c.5 2.5-.17 4.5-1 6.5h4c2-5.5-.5-12-1-14' },
    sc_ledger: { n: '起司錢包', href: 'Chizu.html#/ledger', g: 'gMood', c: ['#FFE9A6', '#CC790B'], k: '收支管理 芝芝記帳 小金庫 起司钱包 芝芝记账 小金库 帳本 預算 訂閱 花費 資產 Cheese Wallet CHEESE MONEY CHIZHI MONEY',
      d: 'M3 11h3.75a2 2 0 0 1 1.6.8l.45.6a4 4 0 0 0 6.4 0l.45-.6a2 2 0 0 1 1.6-.8H21M3 7h18M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2z' },
    sc_cash: { n: '記一筆', href: 'Chizu.html#/ledger?new=out', g: 'gMood', c: ['#FFE9A6', '#CC790B'], k: '起司錢包 芝芝記帳 小金庫 起司钱包 芝芝记账 小金库 快速記帳 消費 记一笔 Quick entry CHEESE MONEY',
      d: 'M5 3h14v18l-3-2-4 2-4-2-3 2zM9 10h6M12 7v6' },
    sc_garden: { n: '芝芝花園', href: 'Chizu.html#/garden', g: 'gMood', c: ['#DFEED7', '#70A176'], k: '植物 盆栽 澆水 花盆 照護',
      d: 'M12 18v-6M4 5h2a6 6 0 0 1 6 6v1h-2a6 6 0 0 1-6-6zM20 3h-2a6 6 0 0 0-6 6v1h2a6 6 0 0 0 6-6zM4 17h16M6 17l1 4h10l1-4' },
    sc_pets: { n: 'Mofutopia', href: 'Chizu.html#/pets', g: 'gChat', c: ['#DCEEFF', '#7FB6E6'], k: '寵物 毛孩 貓 狗 照護 疫苗 餵食',
      d: 'M9 4a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M16 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M18 16a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045q-.64-2.065-2.7-2.705A3.5 3.5 0 0 1 5.5 10Z' },
    sc_health: { n: '健康管理', href: 'Chizu.html#/health', g: 'gCycle', c: ['#FFDDE2', '#E4798C'], k: '睡眠 運動 喝水 心情 體重',
      d: 'M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27' },
    sc_sticky: { n: '便利貼', href: 'Chizu.html#/sticky', g: 'gMood', c: ['#FFF3B8', '#D9B23C'], k: '便條 貼紙 牆',
      d: 'M21 9a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2zM15 3v5a1 1 0 0 0 1 1h5' },
    sc_flow: { n: '自動化', href: 'Chizu.html#/flow', g: 'gForum', c: ['#E6DEFF', '#8E7BD6'], k: '流程 Flow 排程 觸發',
      d: 'M5 3h4a2 2 0 0 1 2 2v4a2 2 0 0 1 -2 2h-4a2 2 0 0 1 -2 -2v-4a2 2 0 0 1 2 -2zM7 11v4a2 2 0 0 0 2 2h4M15 13h4a2 2 0 0 1 2 2v4a2 2 0 0 1 -2 2h-4a2 2 0 0 1 -2 -2v-4a2 2 0 0 1 2 -2z' },
    sc_manor: { n: '餘溫宅邸', href: 'Manor.html', g: 'gMood', c: ['#FFE5AD', '#C79A4A'], k: '3D 房間 地圖 初雪公寓 藍潮水庭 雨夜書閣 晴海花房 星月樂廳 音樂廳',
      d: 'M3 21V8l3-5 3 5v3h6V8l3-5 3 5v13H3ZM10 21v-4a2 2 0 0 1 4 0v4M3 8h6m6 0h6M12 2v5m-2-2h4' },
    sc_atlas: { n: '主題地圖', href: 'Atlas.html', g: 'gChat', c: ['#CFE4FA', '#5E93CC'], k: '3D 滑動 房間 樓層 開場 深海夢遊 蒸氣夢境 蒸汽夢境 聖誕雪屋 巧克力信屋 薔薇夜宴',
      d: 'M3 5.5 9 3l6 2.5L21 3v15.5L15 21l-6-2.5L3 21zM9 3v15.5M15 5.5V21' },
    sc_book: { n: '世界書', href: 'WorldBook.html', g: 'gForum', c: ['#E4DBFA', '#9C84D6'], k: 'World Book Studio 世界觀 詞條 創作',
      d: 'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20' },
    sc_stage: { n: '分鏡劇場', href: 'Stage.html', g: 'gCycle', c: ['#FFDDE8', '#C46C93'], k: '劇本 分鏡 場景 演出',
      d: 'M12.296 3.464l3.02 3.956M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3zM3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM6.18 5.276l3.1 3.899' },
    sc_widgets: { n: '小組件', href: 'Widgets.html', g: 'gMe', c: ['#D2ECEA', '#5F9E9B'], k: '小組件 小组件 桌面 Widgets ウィジェット 위젯 工作空間',
      d: 'M3 3H12V12H3ZM16 3H21V8H16ZM16 12H21V21H16ZM3 16H12V21H3Z' },
    sc_warmth: { n: '智能代理', href: 'Agent.html', g: 'gChat', c: ['#70DAC7', '#135C60'], k: 'WARMTH AGENT Link 餘溫互聯 智能代理 设备 巡檢 手機控制 代理人 工具 螢幕 AI',
      d: 'M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2' },
    sc_agent: { n: '任務中心', href: 'Flow.html#tasks', g: 'gChat', c: ['#DBE4FF', '#6D86D6'], k: 'WARMTH Agent 任务中心 代理 核准 Agent Flow Task Center 作業 タスク',
      d: 'M12 2L20 5V12Q20 18 12 22Q4 18 4 12V5ZM8 12L11 15L16 9' },
    sc_studio: { n: '界面工作室', href: 'Studio.dc.html', g: 'gForum', c: ['#EEDCFB', '#B07FD0'], k: '美化 主題 配色 桌布 圖示 字體 鍵盤',
      d: 'M4 20l1-5L15.5 4.5a2.1 2.1 0 0 1 3 0l1 1a2.1 2.1 0 0 1 0 3L9 19zM13.5 6.5l4 4M4 20l5-1' },
    sc_look: { n: '外觀與主題', href: 'Settings.dc.html#look', g: 'gForum', c: ['#EEDCFB', '#A884D2'], k: '設定 配色 明暗 壁紙 字體 動效',
      d: 'M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8zM13.5 6.5h.01M17.5 10.5h.01M6.5 12.5h.01M8.5 7.5h.01' },
    sc_sound: { n: '通知與聲音', href: 'Settings.dc.html#notify', g: 'gMood', c: ['#FFEBC2', '#D49B3F'], k: '設定 通知 鈴聲 震動 勿擾',
      d: 'M10.268 21a2 2 0 0 0 3.464 0M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326' },
    sc_link: { n: '連線與服務', href: 'Settings.dc.html#service', g: 'gPhone', c: ['#D3F0E4', '#4F9F83'], k: '設定 模型 API MCP 金鑰 診斷',
      d: 'M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6-2.3 2.3a2.4 2.4 0 0 0 0 3.4ZM2 22l3-3M7.5 13.5 10 11M10.5 16.5 13 14M18 3l-4 4h6l-4 4' },
    sc_data: { n: '資料與儲存', href: 'Settings.dc.html#device', g: 'gChat', c: ['#DCE4F2', '#6F8BB5'], k: '設定 備份 還原 雲端 匯出 匯入 快取',
      d: 'M10 16h.01M2.212 11.577a2 2 0 0 0-.212.896V18a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5.527a2 2 0 0 0-.212-.896L18.55 5.11A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11zM21.946 12.013H2.054M6 16h.01' },
    // 已經併進別的 App、但想直接打開的（名字和圖示跟著 icons.js）
    sc_shop: { of: 'store', href: 'Store.html', k: '商店 購物 主題 會員 家具' },
    sc_werewolf: { of: 'werewolf', href: 'Werewolf.html', k: '狼人殺 桌遊 派對' },
    sc_tycoon: { of: 'tycoon', href: 'Tycoon.html', k: '大富翁 桌遊' },
    sc_gallery: { of: 'gallery', href: 'Gallery.html', k: '美術館 心象 畫作 展覽' },
    sc_debate: { of: 'debate', href: 'Debate.html', k: '辯論 討論 題目' },
  };
  var GROUPS = [
    ['pick', '常加的', ['clock', 'camera', 'memory', 'weather', 'dream', 'persona', 'shadow', 'sc_focus', 'sc_ledger', 'sc_habits', 'sc_pets', 'farm', 'diary']],
    ['social', '聊天與陪伴', ['chat', 'moments', 'phone', 'mail', 'forum', 'couple', 'gifts', 'anima', 'memory', 'library', 'sc_book', 'roundtable', 'buddy']],
    ['life', '生活', ['me', 'bluu', 'closet', 'mood', 'cycle', 'photos', 'camera', 'music', 'weather', 'clock', 'wallet', 'sc_shop', 'timelab']],
    ['world', '探索與遊戲', ['neon', 'map', 'travel', 'space', 'sc_manor', 'sc_atlas', 'games', 'sc_werewolf', 'sc_tycoon']],
    ['create', '創作與學習', ['sc_stage', 'paint', 'sc_gallery', 'sc_debate', 'academy']],
    ['chizu', '芝芝', ['chizu', 'sc_ask', 'sc_today', 'sc_tasks', 'sc_calendar', 'sc_notes', 'notes', 'sc_ledger', 'sc_cash', 'sc_garden', 'sc_health', 'sc_sticky', 'sc_flow']],
    ['system', '系統', ['market', 'sc_studio', 'sc_look', 'sc_sound', 'sc_link', 'sc_data', 'sc_widgets', 'sc_warmth', 'sc_agent']]
  ];

  function parse(t) { try { return JSON.parse(t); } catch (e) { return null; } }
  function get(k) { try { return parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  function arr(a) { return Array.isArray(a) ? a : []; }
  var icons = window.WarmthIcons ? window.WarmthIcons.APPS : {};
  Object.keys(SC).forEach(function (id) {
    var a = SC[id], o = a.of && icons[a.of];
    if (o) { a.n = o.n; a.c = o.c; a.d = o.d; a.g = a.g || 'gMood'; }
    if (window.WarmthIcons && a.d && !icons[id]) { icons[id] = { n: a.n, c: a.c, d: a.d }; if (!window.WarmthIcons.NAME2ID[a.n]) window.WarmthIcons.NAME2ID[a.n] = id; }
  });

  /** 主畫面 A 表新增的內建 App 和功能捷徑（名字用改過的） */
  function app(id, snapshot) {
    var a = BUILTIN[id] || SC[id]; if (!a || !a.d) return null;
    var entry=snapshot?describe(id,a,snapshot.labels,snapshot.lang):item(id);
    if(!entry)return null;
    var c = parseInt(a.c[0].slice(1), 16);
    return { n: entry.n, k:entry.k, img: a.img || '', href: a.href, g: a.g, glow: 'rgba(' + (c >> 16) + ',' + ((c >> 8) & 255) + ',' + (c & 255) + ',.32)', d: a.d };
  }
  // 應用中心裡自己做的 App（勾了「放到主畫面」的）
  function mine(o) {
    if (!arguments.length) o=get('warmth.myapps');
    return arr(o && o.list).slice(0, 40).filter(function (m) { return m && m.home && /^[a-z0-9]{4,24}$/i.test(String(m.id || '')); }).map(function (m) {
      return { id: 'my_' + m.id, n: String(m.name || '我的 App').slice(0, 16), k: '我的 App 自訂', c: ['#DCE4FF', '#8C9BD6'], img: /^data:image\/png;base64,[a-z0-9+/=]+$/i.test(String(m.icon || '')) ? m.icon : '', d: 'M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z' };
    });
  }
  function find(id) { return BUILTIN[id] || SC[id] || icons[id] || (String(id).indexOf('my_') === 0 ? mine().filter(function (m) { return m.id === id; })[0] : null); }
  /** 名字與線稿：捷徑、內建 App、自己做的 App 都查得到（改過的名字優先；n0＝原本的名字） */
  // Only system labels have translations. Save files keep stable ids,
  // original keywords, and the user's own app and folder names.
  var names={
    closet:["衣間","衣间","衣装","옷장","Closet"],
    mood:["心情日曆","心情日历","気分日記","기분 일기","Mood"],
    me:["我的","我的","マイページ","마이","Me"],
    chat:["聊天","聊天","チャット","채팅","Chat"],
    moments:["朋友圈","朋友圈","タイムライン","소식","Feed"],
    phone:["通信","通信","連絡","연락","Calls"],
    mail:["信箱","信箱","手紙","편지함","Mail"],
    photos:["相簿","相册","写真","사진","Photos"],
    music:["音樂","音乐","音楽","음악","Music"],
    camera:["相機","相机","カメラ","카메라","Camera"],
    map:["新霓地圖","新霓地图","新霓マップ","신예 지도","Neon Map"],
    notes:["備忘錄","备忘录","メモ","메모","Memos"],
    wallet:["虹幣錢包","虹币钱包","ウォレット","지갑","Wallet"],
    clock:["時鐘","时钟","時計","시계","Clock"],
    cycle:["月汐","月汐","月汐","주기","Cycle"],
    diary:["手帳","手帐","手帳","다이어리","Journal"],
    neon:["新霓市","新霓市","新霓市","신예시","Neon City"],
    anima:["次元小窩","次元小窝","次元の家","작은 집","Anima"],
    memory:["記憶館","记忆馆","記憶館","기억관","Memory"],
    gallery:["心象美術館","心象美术馆","心象美術館","미술관","Gallery"],
    debate:["辯論社","辩论社","討論部","토론부","Debate"],
    library:["角色搜尋","角色搜索","キャラ検索","캐릭터 검색","Characters"],
    farm:["小小田園","小小田园","小さな農園","작은 농장","Farm"],
    roundtable:["圓桌會議","圆桌会议","円卓会議","원탁회의","Roundtable"],
    weather:["天氣瓶","天气瓶","天気の瓶","날씨병","Weather"],
    market:["應用中心","应用中心","アプリ","앱 센터","Apps"],
    space:["3D 房間","3D 房间","3D ルーム","3D 방","3D Room"],
    chizu:["芝芝 AI","芝芝 AI","チーズ AI","치즈 AI","CHIZU AI"],
    paint:["流光畫室","流光画室","アトリエ","그림방","Studio"],
    gifts:["禮物商城","礼物商城","ギフト","선물","Gifts"],
    store:["餘溫商城","余温商城","ストア","스토어","Store"],
    games:["遊戲","游戏","ゲーム","게임","Games"],
    travel:["旅行","旅行","旅行","여행","Travel"],
    academy:["語伴學院","语伴学院","語学","어학","Academy"],
    dream:["夢境","梦境","夢","꿈","Dreams"],
    buddy:["遊戲搭子","游戏搭子","ゲーム仲間","게임 친구","Playmate"],
    sc_manor:["餘溫宅邸","余温宅邸","餘溫の館","저택","Manor"],
    sc_atlas:["主題地圖","主题地图","テーマ地図","테마 지도","Themes"],
    sc_widgets:["小組件","小组件","ウィジェット","위젯","Widgets"]
  };
  function locale() {
    return window.WarmthI18n?.lang?.() || window.WarmthTone?.lang?.() || 'zh-Hant';
  }
  function languageIndex() {
    return Math.max(0,['zh-Hant','zh-Hans','ja','ko','en'].indexOf(locale()));
  }
  function title(id,original,lang) {
    return lang && Object.hasOwn(names,id) ? names[id][lang] || original : original;
  }
  function describe(id, a, l, lang) {
    if (RETIRED.indexOf(id) >= 0 || !a || !a.d) return null;
    var n = l && typeof l === 'object' && typeof l[id] === 'string' && l[id].trim();
    var label=title(id,a.n,lang);
    return { id:id, n:n?n.slice(0,20):label, n0:label, k:(a.k||'')+(label===a.n?'':' '+a.n),
      d:a.d, c:a.c, img:a.img||'' };
  }
  function item(id) { return describe(id,find(id),get(LABELS),languageIndex()); }

  // The selector can show forty installed apps, including all their PNGs.
  // Read the current profile's values once per search, and only parse a
  // changed list. The cache belongs to this one picker, never to the shell.
  function createLookup() {
    var source, custom;
    return function lookup(ids) {
      if (window.WOS?.isCurrentProfile?.()===false) { source=custom=null; return []; }
      var labels=get(LABELS), lang=languageIndex();
      if (ids.some(id=>id.startsWith('my_'))) {
        var text=null;
        try { text=localStorage.getItem('warmth.myapps'); } catch {}
        if (!custom || text!==source) {
          source=text;
          custom=new Map();
          for (const entry of mine(parse(text))) if (!custom.has(entry.id)) custom.set(entry.id,entry);
        }
      }
      return ids.map(id=>describe(id,id.startsWith('my_') ? custom.get(id) : find(id),labels,lang));
    };
  }
  /** 要先在應用中心取得的 App；got()＝已經取得的（組合包拆成裡面的 App） */
  function gated() { return Object.keys(PACKS).reduce(function (a, k) { return a.concat(PACKS[k]); }, MARKET); }
  function got() {
    var owned = arr(get('warmth.market.builtin'));
    return MARKET.concat(Object.keys(PACKS)).reduce(function (a, id) { return owned.indexOf(id) >= 0 ? a.concat(PACKS[id] || id) : a; }, []);
  }
  function unlocked(id) { return gated().indexOf(id) < 0 ? RETIRED.indexOf(id) < 0 : got().indexOf(id) >= 0; }
  // 只收起舊版預設放在桌面的瓶子和信箱。手動加回的元件有另外的 id。
  function visibleWidgets(list) {
    var open = unlocked('phone');
    return arr(list).filter(function (w) {
      if (!w || w.k === 'bottle' && w.id === 'w3' || w.k === 'mail' && w.id === 'w2') return false;
      return open || w.k !== 'mail' && w.k !== 'sms';
    });
  }
  /** 這份舊排版要收起來的 */
  function off(ver) { return Object.keys(OFF).reduce(function (a, v) { return +v > (+ver || 0) ? a.concat(OFF[v]) : a; }, RETIRED.slice()); }
  /** 比第 2 版舊的排版：組合包裡的 App 先離開原位（取得後收在一個資料夾）。
      舊預設的 Dock（聊天、朋友圈、電話、信箱）少掉的兩個，用相簿和音樂補上；自己排過 Dock 的不補 */
  function tidy(o) {
    if (!o.L) return o;
    // ANGEL.NET moved into chat. Migrate only its launcher, even in a renamed folder or dock.
    if (has(o, 'angel') || arr(o.lib).includes('angel')) {
      var clean = change(o, [], ['angel']);
      clean.lib = clean.lib.filter(function (id) { return id !== 'angel'; });
      Object.assign(o, clean);
    }
    if ((+o.sc || 0) >= 2) return o;
    var full = arr(o.L.dock).join() === 'chat,moments,phone,mail', out = function (id) { return !Object.keys(PACKS).some(function (k) { return PACKS[k].indexOf(id) >= 0; }); };
    o.L.pages = arr(o.L.pages).map(function (p) { return arr(p).filter(out); }); o.L.dock = arr(o.L.dock).filter(out); o.lib = arr(o.lib).filter(out);
    Object.keys(o.F || {}).forEach(function (k) { if (o.F[k]) o.F[k].apps = arr(o.F[k].apps).filter(out); });
    if (full) ['photos', 'music'].forEach(function (id) {
      if (!o.L.pages.some(function (p) { return p.indexOf(id) >= 0; })) return;
      o.L.pages = o.L.pages.map(function (p) { return p.filter(function (x) { return x !== id; }); });
      o.L.dock.push(id);
    });
    return o;
  }
  /** 這台裝置可以放上桌面的，照分類排好：[[鍵, 名稱, [id…]]…] */
  function groups() {
    var g = got(), lock = gated();
    return GROUPS.map(function (x) { return [x[0], x[1], x[2].filter(function (id) { return RETIRED.indexOf(id)<0 && !!find(id)?.d && (lock.indexOf(id) < 0 || g.indexOf(id) >= 0); })]; })
      .concat([['mine', '我的 App', mine().map(function (m) { return m.id; })]]).filter(function (x) { return x[2].length; });
  }

  // ---------- 排版（純函式：給什麼就算什麼，不碰畫面） ----------
  function has(lay, id) {
    return arr(lay.L.pages).some(function (p) { return arr(p).indexOf(id) >= 0; }) || arr(lay.L.dock).indexOf(id) >= 0 ||
      Object.keys(lay.F || {}).some(function (k) { return lay.F[k] && arr(lay.F[k].apps).indexOf(id) >= 0; });
  }
  function ids(lay) {
    var out = [];
    arr(lay.L.pages).concat([arr(lay.L.dock)]).forEach(function (p) { arr(p).forEach(function (x) { if (lay.F && lay.F[x]) out = out.concat(arr(lay.F[x].apps)); else out.push(x); }); });
    return out;
  }
  /** 拿掉 del、把 add 加到第 page 頁後面（沒給＝最後一頁）；資料夾剩一個就解散。回傳新的 { L, F, lib } */
  function change(lay, add, del, page) {
    var F = copy(lay.F || {}), pages = arr(lay.L.pages).map(function (p) { return arr(p).slice(); }), dock = arr(lay.L.dock).slice(), lib = arr(lay.lib).slice();
    arr(del).forEach(function (id) {
      var not = function (x) { return x !== id; };
      pages = pages.map(function (p) { return p.filter(not); }); dock = dock.filter(not);
      Object.keys(F).forEach(function (k) {
        if (!F[k] || arr(F[k].apps).indexOf(id) < 0) return;
        F[k].apps = F[k].apps.filter(not);
        if (F[k].apps.length > 1) return;
        var rest = F[k].apps, put = function (p) { return p.reduce(function (r, x) { return r.concat(x === k ? rest : [x]); }, []); };
        delete F[k]; pages = pages.map(put); dock = put(dock);
      });
      if (lib.indexOf(id) < 0 && !SC[id] && unlocked(id)) lib.push(id);
    });
    if (!pages.length) pages.push([]);
    var to = page == null ? pages.length - 1 : Math.max(0, Math.min(page, pages.length - 1));
    arr(add).filter(unlocked).forEach(function (id) {
      lib = lib.filter(function (x) { return x !== id; });
      if (!has({ L: { pages: pages, dock: dock }, F: F }, id)) pages[to].push(id);
    });
    return { L: { pages: pages, dock: dock }, F: F, lib: lib };
  }
  function stored() { var o = get(KEY); return o && o.v === 1 && o.L && Array.isArray(o.L.pages) && Array.isArray(o.L.dock) ? o : null; }

  // Count the glyphs a person can select, including a joined emoji or a
  // letter with combining marks. Bound unusually long combining sequences.
  var nameSegments;
  function* folderParts(value) {
    var text=String(value ?? '').slice(0,385).replace(/[\uD800-\uDFFF]/gu,'');
    if(nameSegments===undefined) {
      try { nameSegments=new Intl.Segmenter(undefined,{granularity:'grapheme'}); }
      catch (_) { nameSegments=null; }
    }
    var length=0, count=0;
    for (var item of (nameSegments ? nameSegments.segment(text) : text)) {
      var part=nameSegments ? item.segment : item;
      if(count===12 || length+part.length>384)break;
      yield part;
      length+=part.length;
      count++;
    }
  }
  function folderTitle(value) { return Array.from(folderParts(value)).join(''); }

  // A joined emoji takes about as much room as a single coloured glyph.
  // Its code unit count should not shrink a short title or its tap target.
  function folderUnits(value) {
    var width=0;
    for (var part of folderParts(value)) width+=/[\p{Extended_Pictographic}\p{Regional_Indicator}\uFE0F\u20E3]/u.test(part) ? 1.25 : 1;
    return width;
  }

  window.WarmthDesk = {
    MAX_PAGES: 64,
    folderTitle: folderTitle, folderUnits: folderUnits,
    KEY: KEY, VER: VER, CORE: CORE, WAS: WAS, PACKS: PACKS, SC: SC, RETIRED: RETIRED, unlocked: unlocked, visibleWidgets: visibleWidgets, gated: gated, got: got, off: off, tidy: tidy,
    app: app, shortcuts: function(){ var snap={labels:get(LABELS),lang:languageIndex()};return id=>app(id,snap); }, item: item, createLookup: createLookup, title:title, languageIndex:languageIndex, locale:locale, groups: groups, has: has, ids: ids, change: change, stored: stored, isShortcut: function (id) { return !!SC[id]; }
  };
})();
