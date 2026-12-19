/* 兔兔跳跳 HOP —— 資料（os/hop-data.js）
 *
 * 純資料，不碰畫面：圖示、模式與主題說明、收藏（造型、軌跡、落地特效、平台材質、背景音樂）的價格、
 * 成就、AI 夥伴的台詞（照人格，免費、不呼叫模型）、沒有角色時的來賓名單。瀏覽器是 window.HopData、Node 用 require。
 * 台詞全部是全年齡、短句；夥伴只說自己的反應，不替玩家說話。
 */
(function (G) {
  'use strict';

  // ───────── 圖示（24×24 線條） ─────────
  var ICON = {
    back: '<path d="M15 5l-7 7 7 7"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8"/>',
    pause: '<path d="M9 6v12M15 6v12"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
    star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.8z"/>',
    starF: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.8z" fill="currentColor"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
    heartF: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" fill="currentColor"/>',
    timer: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M9.5 2.8h5"/>',
    moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>',
    leaf: '<path d="M5 19c0-8 6-14 15-14 0 9-6 15-14 15"/><path d="M5 19l7-7"/>',
    flag: '<path d="M6 21V4M6 4h11l-2.5 4L17 12H6"/>',
    bolt: '<path d="M13 3L5 13.5h6L10 21l8.5-10.5h-6z"/>',
    party: '<path d="M4 20l5-12 7 7z"/><path d="M14 4v2M19 7l-1.5 1.5M20 12h-2M11.5 7.5c1-1 1-2.5 0-3.5"/>',
    relay: '<path d="M4 9h12l-3-3M20 15H8l3 3"/>',
    coop: '<circle cx="8.5" cy="8" r="3"/><circle cx="15.5" cy="8" r="3"/><path d="M3 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5M10 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5"/>',
    crown: '<path d="M4 18h16M5 18L3.5 7.5l5 4L12 5l3.5 6.5 5-4L19 18"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8.5 20h7M10 17h4"/>',
    candy: '<circle cx="12" cy="12" r="4.5"/><path d="M7.8 10.2L3.5 7.5v9l4.3-2.7M16.2 10.2l4.3-2.7v9l-4.3-2.7"/>',
    gift: '<path d="M4 10h16v4H4zM5.5 14v6.5h13V14M12 10v10.5M12 10c-1.5-4-6-4-5-1.5.6 1.5 5 1.5 5 1.5zm0 0c1.5-4 6-4 5-1.5-.6 1.5-5 1.5-5 1.5z"/>',
    share: '<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="M8.2 10.8l7.6-4M8.2 13.2l7.6 4"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4.5V11h-6.5"/>',
    home: '<path d="M4 11l8-7 8 7M6.5 9.5V20h11V9.5"/>',
    shirt: '<path d="M8 4l-4.5 3 2 4L8 10v10h8V10l2.5 1 2-4L16 4c-.5 2-2 3-4 3s-3.5-1-4-3z"/>',
    sparkle: '<path d="M12 3c.8 4.2 2.8 6.2 7 7-4.2.8-6.2 2.8-7 7-.8-4.2-2.8-6.2-7-7 4.2-.8 6.2-2.8 7-7zM19 16c.3 1.5 1 2.2 2.5 2.5-1.5.3-2.2 1-2.5 2.5-.3-1.5-1-2.2-2.5-2.5 1.5-.3 2.2-1 2.5-2.5z"/>',
    burst: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>',
    cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
    music: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    volume: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
    mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    chat: '<path d="M5 18.5l-1 3 3.5-1.5A8.5 8.5 0 1 0 5 18.5z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c0-4 3.4-6.5 7.5-6.5s7.5 2.5 7.5 6.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    fast: '<path d="M4 6l7 6-7 6zM13 6l7 6-7 6z"/>',
    skip: '<path d="M5 6l9 6-9 6zM18 6v12"/>',
    drop: '<path d="M12 3.5s6 6.5 6 10.5a6 6 0 0 1-12 0c0-4 6-10.5 6-10.5z"/>',
    swirl: '<path d="M12 12a2 2 0 1 1 2-2 4 4 0 1 1-4-4 6 6 0 1 1-6 6"/>',
    up: '<path d="M12 20V5M6 11l6-6 6 6"/>',
    palette: '<path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.4 0 2-1 1.5-2.2-.6-1.4.3-2.8 1.8-2.8h1.9a3.3 3.3 0 0 0 3.3-3.3c0-4.8-3.8-8.7-8.5-8.7z"/><circle cx="7.8" cy="11" r="1.1"/><circle cx="10.5" cy="7.3" r="1.1"/><circle cx="15" cy="7.8" r="1.1"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r="1.2"/><circle cx="15" cy="15" r="1.2"/><circle cx="15" cy="9" r="1.2"/><circle cx="9" cy="15" r="1.2"/>',
    robot: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4.5V8M9 13v.5M15 13v.5M3 12.5v3M21 12.5v3"/>',
    phone: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
    split: '<rect x="4" y="3.5" width="16" height="17" rx="2.5"/><path d="M4 12h16"/>',
    ghost: '<path d="M6 20V11a6 6 0 0 1 12 0v9l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5z"/><circle cx="10" cy="11" r=".9"/><circle cx="14" cy="11" r=".9"/>',
    medal: '<circle cx="12" cy="15" r="5"/><path d="M8.5 3.5h7L13.5 10h-3z"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    voice: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
    vibrate: '<rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4.5 8v8M19.5 8v8"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    paste: '<rect x="5" y="4.5" width="14" height="16" rx="2.5"/><path d="M9 4.5V3.5h6v1M9 11h6M9 15h4"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.7"/><circle cx="12" cy="17.2" r=".6" fill="currentColor"/>',
    spring: '<path d="M7 20h10M7 4h10M8 16.5l8-2.5M8 12l8-2.5M8 7.5l8-1.5"/>',
    ice: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M10 4.5l2 2 2-2M10 19.5l2-2 2 2"/>',
    portal: '<ellipse cx="12" cy="12" rx="5.5" ry="8.5"/><ellipse cx="12" cy="12" rx="2.5" ry="5"/>',
    move: '<path d="M4 12h16M7 9l-3 3 3 3M17 9l3 3-3 3"/>',
    bunny: '<path d="M8.5 10.5C7 7.5 6.8 3.5 8.2 3.2s2.6 3.6 2.6 6.8M15.5 10.5c1.5-3 1.7-7 .3-7.3s-2.6 3.6-2.6 6.8"/><ellipse cx="12" cy="15" rx="6.5" ry="5.5"/><circle cx="9.7" cy="14.3" r=".8" fill="currentColor"/><circle cx="14.3" cy="14.3" r=".8" fill="currentColor"/>'
  };
  function icon(n, cls) { return '<svg class="hop-i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (ICON[n] || '') + '</svg>'; }

  // ───────── 模式 ─────────
  var MODES = [
    { id: 'classic', zh: '經典', d: '掉下去就結束，挑戰最高分', ic: 'star', solo: true },
    { id: 'timed', zh: '限時 60 秒', d: '掉下去會回來，60 秒拚分數', ic: 'timer', solo: true },
    { id: 'dream', zh: '夢境', d: '每 12 格換一個世界，還有傳送門', ic: 'moon', solo: true },
    { id: 'casual', zh: '休閒', d: '不計分、會顯示落點，慢慢跳', ic: 'leaf', solo: true },
    { id: 'level', zh: '關卡', d: '300 關，六個章節，拿三顆星', ic: 'flag', solo: true },
    { id: 'race', zh: '雙人競速', d: '先跳到第 25 格的贏：AI、同一支手機或挑戰碼', ic: 'bolt' },
    { id: 'party', zh: '多人派對', d: '2～8 人輪流跳同一條路，比分數', ic: 'party' },
    { id: 'relay', zh: '接力', d: '一隊共用一隻，輪流跳，掉了就結束', ic: 'relay' },
    { id: 'coop', zh: '合作', d: '兩個人一起過關，共用三顆愛心', ic: 'coop' }
  ];
  var MODE = {}; MODES.forEach(function (m) { MODE[m.id] = m; });
  var THEMES = {
    sweet: { zh: '甜品王國', d: '蛋糕、馬卡龍、布丁、愛心糖', dark: false },
    star: { zh: '星空夢境', d: '雲朵、月亮、星星、行星', dark: true },
    neon: { zh: '霓虹都市', d: '屋頂、招牌、遊戲機、鼓', dark: true },
    sakura: { zh: '櫻花庭院', d: '木台、石頭、燈籠、小橋', dark: false },
    cat: { zh: '黑貓幻境', d: '書堆、高塔、魔法鍋、貓頭', dark: true },
    sea: { zh: '海底世界', d: '水母、貝殼、水晶、珊瑚', dark: false }
  };
  var SPECIAL_ZH = { spring: '彈簧：自動彈到下一格', music: '音樂盒：站 2 秒＋10', chest: '寶箱：＋5 和糖果', ice: '冰塊：落地會滑', move: '移動：抓時機', spin: '旋轉長板：看方向', portal: '傳送門：換世界＋5', rainbow: '彩虹：這一跳 ×2', hidden: '隱藏：蓄力時才看得到', goal: '終點' };

  // ───────── 收藏 ─────────
  // price 0＝一開始就有；need：要先達成的條件（成就 id）
  var SHOP = {
    skin: [
      { id: 'bunny', zh: '兔兔', price: 0 },
      { id: 'cat', zh: '黑貓', price: 80 },
      { id: 'bear', zh: '小熊', price: 80 },
      { id: 'jelly', zh: '水母', price: 120 },
      { id: 'ghost', zh: '小幽靈', price: 120 },
      { id: 'doll', zh: '布偶', price: 150 },
      { id: 'chibi', zh: '角色 Q 版', price: 0, chibi: true }
    ],
    trail: [
      { id: 'none', zh: '沒有', price: 0 },
      { id: 'stardust', zh: '星塵', price: 40 },
      { id: 'bubbles', zh: '泡泡', price: 40 },
      { id: 'petals', zh: '花瓣', price: 60 },
      { id: 'notes', zh: '音符', price: 60 },
      { id: 'hearts', zh: '愛心', price: 80 },
      { id: 'neon', zh: '霓虹', price: 100 },
      { id: 'rainbow', zh: '彩虹', price: 150 }
    ],
    land: [
      { id: 'none', zh: '沒有', price: 0 },
      { id: 'stars', zh: '星光', price: 40 },
      { id: 'petals', zh: '花瓣雨', price: 50 },
      { id: 'ripple', zh: '水波', price: 50 },
      { id: 'notes', zh: '音符', price: 60 },
      { id: 'hearts', zh: '愛心', price: 80 },
      { id: 'confetti', zh: '彩紙', price: 100 }
    ],
    look: [
      { id: 'soft', zh: '柔光', price: 0 },
      { id: 'jelly', zh: '果凍', price: 80 },
      { id: 'clay', zh: '黏土', price: 80 },
      { id: 'glass', zh: '玻璃', price: 120 }
    ],
    bgm: [
      { id: 'auto', zh: '跟著主題', price: 0 },
      { id: 'sweet', zh: '甜品圓舞', price: 0 },
      { id: 'star', zh: '星空搖籃', price: 0 },
      { id: 'neon', zh: '霓虹散步', price: 0 },
      { id: 'sakura', zh: '櫻花小徑', price: 0 },
      { id: 'cat', zh: '黑貓華爾滋', price: 0 },
      { id: 'sea', zh: '海底泡泡', price: 0 },
      { id: 'lullaby', zh: '晚安音樂盒', price: 50 },
      { id: 'lofi', zh: '午後鬆鬆', price: 60 },
      { id: 'chip', zh: '像素冒險', price: 80 },
      { id: 'off', zh: '安靜', price: 0 }
    ]
  };
  var SHOP_TABS = [
    { id: 'skin', zh: '造型', ic: 'shirt' }, { id: 'trail', zh: '軌跡', ic: 'sparkle' }, { id: 'land', zh: '落地特效', ic: 'burst' },
    { id: 'look', zh: '平台材質', ic: 'cube' }, { id: 'bgm', zh: '音樂', ic: 'music' }, { id: 'badge', zh: '徽章', ic: 'medal' }
  ];

  // ───────── 成就 ─────────
  // test(st)：st＝累計統計＋這一局（g）；每個成就只拿一次糖果
  var ACH = [
    { id: 'first', zh: '第一跳', d: '玩完第一局', candy: 10, test: function (s) { return s.games >= 1; } },
    { id: 'perfect', zh: '正中紅心', d: '第一次 Perfect', candy: 10, test: function (s) { return s.perfects >= 1; } },
    { id: 'combo5', zh: '五連星', d: '一局裡連續 5 次 Perfect', candy: 20, test: function (s) { return s.bestCombo >= 5; } },
    { id: 'combo10', zh: '十連星', d: '一局裡連續 10 次 Perfect', candy: 50, test: function (s) { return s.bestCombo >= 10; } },
    { id: 'c50', zh: '小有心得', d: '經典模式 50 分', candy: 15, test: function (s) { return (s.best.classic || 0) >= 50; } },
    { id: 'c100', zh: '彈跳達人', d: '經典模式 100 分', candy: 30, test: function (s) { return (s.best.classic || 0) >= 100; } },
    { id: 'c300', zh: '雲端之上', d: '經典模式 300 分', candy: 80, test: function (s) { return (s.best.classic || 0) >= 300; } },
    { id: 't80', zh: '分秒必爭', d: '限時模式 80 分', candy: 30, test: function (s) { return (s.best.timed || 0) >= 80; } },
    { id: 'd100', zh: '做了個好夢', d: '夢境模式 100 分', candy: 30, test: function (s) { return (s.best.dream || 0) >= 100; } },
    { id: 'chest10', zh: '尋寶小隊', d: '累計打開 10 個寶箱', candy: 20, test: function (s) { return s.chests >= 10; } },
    { id: 'music5', zh: '音樂盒聽眾', d: '在音樂盒上聽完 5 次', candy: 15, test: function (s) { return s.musics >= 5; } },
    { id: 'portal', zh: '穿越者', d: '穿過一次傳送門', candy: 15, test: function (s) { return s.portals >= 1; } },
    { id: 'spring10', zh: '彈簧愛好者', d: '累計踩 10 次彈簧', candy: 15, test: function (s) { return s.springs >= 10; } },
    { id: 'lv10', zh: '甜品學徒', d: '通過第 10 關', candy: 20, test: function (s) { return s.maxLevel >= 10; } },
    { id: 'lv50', zh: '甜品王國畢業', d: '通過第 50 關', candy: 60, test: function (s) { return s.maxLevel >= 50; } },
    { id: 'lv300', zh: '全部通關', d: '通過第 300 關', candy: 300, test: function (s) { return s.maxLevel >= 300; } },
    { id: 'star10', zh: '星星收集家', d: '10 關拿到三顆星', candy: 40, test: function (s) { return s.threeStars >= 10; } },
    { id: 'race', zh: '第一名', d: '贏一場雙人競速', candy: 20, test: function (s) { return s.raceWins >= 1; } },
    { id: 'ghost', zh: '超越幽靈', d: '贏過一個挑戰碼', candy: 30, test: function (s) { return s.ghostWins >= 1; } },
    { id: 'party8', zh: '熱鬧派對', d: '辦一場 8 個人的派對', candy: 30, test: function (s) { return s.party8 >= 1; } },
    { id: 'relay30', zh: '默契接力', d: '接力跳到 30 格', candy: 30, test: function (s) { return s.relayBest >= 30; } },
    { id: 'coop10', zh: '最佳拍檔', d: '合作通過 10 關', candy: 40, test: function (s) { return s.coopMax >= 10; } },
    { id: 'pal10', zh: '形影不離', d: '跟同一位夥伴玩 10 局', candy: 30, test: function (s) { return s.palMax >= 10; } },
    { id: 'jump1000', zh: '千跳萬跳', d: '累計跳 1000 次', candy: 50, test: function (s) { return s.jumps >= 1000; } },
    { id: 'themes', zh: '環遊六界', d: '六個主題都跳過', candy: 30, test: function (s) { return Object.keys(s.themes || {}).length >= 6; } },
    { id: 'collect10', zh: '收藏家', d: '擁有 10 件收藏', candy: 40, test: function (s) { return s.owned >= 10; } }
  ];

  // ───────── AI 夥伴的台詞（照人格） ─────────
  // 事件：start 開局、perfect、combo（{n}＝連擊數）、fall 掉下去、record 新紀錄、end 結束、skill 技能發動、chest、portal、goal 過關、
  //       spring、music、rivalWin／rivalLose（夥伴當對手時，夥伴贏／輸）、teamWin／teamLose（同隊）、idle（等很久）
  var LINES = {
    genki: {
      start: ['走吧走吧！一起跳！', '今天也要跳好多下！', '準備好了嗎？衝呀！', '我已經熱身好了！'],
      perfect: ['正中間！好厲害！', 'Perfect！再來一個！', '哇，超準的！', '就是這樣！'],
      combo: ['{n} 連！停不下來啦！', '{n} 連！你是天才吧！', '好帥！繼續繼續！'],
      fall: ['哎呀！沒關係沒關係！', '差一點點！下次一定行！', '摔得好響！再來！'],
      record: ['新紀錄！我們做到了！', '破紀錄啦！要擊掌！', '最高分！我好開心！'],
      end: ['好好玩！再來一局？', '跳得超棒的！', '我還想跟你玩！'],
      skill: ['我拉住你了！元氣加油！'],
      chest: ['寶箱！裡面有糖果耶！', '開到寶箱了！'],
      portal: ['哇，傳送門！去新的地方！'],
      goal: ['過關啦！', '到終點了！好棒！'],
      spring: ['咻——飛起來了！'],
      music: ['聽，音樂盒在唱歌！'],
      rivalWin: ['我贏啦！再比一場！', '嘿嘿，這次我比較快！'],
      rivalLose: ['輸了！你好強！', '下一場我一定贏回來！'],
      teamWin: ['我們好厲害！擊掌！', '成功了！太棒了！'],
      teamLose: ['沒關係！再一次！', '下一次一定行！'],
      idle: ['要跳了嗎？我等你喔！']
    },
    tsundere: {
      start: ['哼，陪你玩一下而已。', '別拖我後腿喔。', '勉強陪你跳幾下吧。'],
      perfect: ['…還、還不錯嘛。', '哼，運氣好而已。', '這種程度我也行。'],
      combo: ['{n} 連？…算你厲害一點點。', '別得意，繼續啊。'],
      fall: ['笨蛋，看準一點啦。', '真是的…再來一次。', '我才沒有替你緊張。'],
      record: ['新紀錄…好啦，你很強。', '哼，這次就誇你一下。'],
      end: ['下次我會比你厲害。', '…也沒有很無聊啦。', '明天還要再來喔，不是我想玩。'],
      skill: ['哼，換我認真了：分數加倍！'],
      chest: ['寶箱？分我一半。'],
      portal: ['傳送門…才不可怕呢。'],
      goal: ['終於到了，哼。'],
      spring: ['跳那麼高幹嘛啦！'],
      music: ['…這首曲子，還可以。'],
      rivalWin: ['哼哼，我贏了。再練練吧。', '早就說了我比較強。'],
      rivalLose: ['…這次算你贏。', '哼，下次不會讓你。'],
      teamWin: ['哼，有我在當然會贏。', '…合作得還行啦。'],
      teamLose: ['都是…都是平台太小了！', '再一次，這次給我認真點。'],
      idle: ['還不跳？我要先走囉。']
    },
    kuudere: {
      start: ['開始。', '嗯，跳吧。', '我在看。'],
      perfect: ['誤差很小。', '很準。', 'Perfect。'],
      combo: ['{n} 連。保持。', '節奏穩定。'],
      fall: ['力道多了一點。', '…掉了。', '下次少按一點。'],
      record: ['新紀錄。…恭喜。', '數字很好看。'],
      end: ['記住了。', '…再一局也可以。'],
      skill: ['計算完成，落點標給你。'],
      chest: ['寶箱。糖果不少。'],
      portal: ['空間轉移。有趣。'],
      goal: ['抵達。'],
      spring: ['彈力很高。'],
      music: ['…這首歌，還行。'],
      rivalWin: ['我贏了。', '照預測的結果。'],
      rivalLose: ['…你比我預測的強。', '這次是你。'],
      teamWin: ['合作成功。', '…配合得不錯。'],
      teamLose: ['再試一次。', '問題在第三跳。'],
      idle: ['…還在嗎。']
    },
    tennen: {
      start: ['欸？要開始了嗎？好～', '跳跳跳～', '我會努力不掉下去的～'],
      perfect: ['哇，剛剛好在中間耶～', '好厲害喔～', '咦，你怎麼做到的？'],
      combo: ['{n} 連了耶～我數到哪了？', '一直中間一直中間～'],
      fall: ['啊，掉下去了～沒事吧？', '欸嘿，我也常常掉～', '地板軟軟的，不痛喔～'],
      record: ['新紀錄！要吃蛋糕慶祝嗎？', '好多分喔～'],
      end: ['好好玩～下次還要～', '我好像有點暈了～'],
      skill: ['欸？晃一晃就站穩了～'],
      chest: ['糖果！可以吃嗎？'],
      portal: ['咦，這裡是哪裡？好漂亮～'],
      goal: ['到了到了～'],
      spring: ['彈～彈～'],
      music: ['音樂盒好好聽～想睡了～'],
      rivalWin: ['欸？我贏了？怎麼會～', '跳著跳著就到了～'],
      rivalLose: ['你好厲害喔～', '我又迷路了～'],
      teamWin: ['我們成功了耶～', '耶～一起過關～'],
      teamLose: ['沒關係～再一次～', '欸嘿，失敗了～'],
      idle: ['我在數雲朵～']
    },
    cool: {
      start: ['慢慢來，看準了再跳。', '準備好就開始吧。', '放輕鬆。'],
      perfect: ['漂亮。', '穩。', '抓得很好。'],
      combo: ['{n} 連，節奏不錯。', '保持這個感覺。'],
      fall: ['沒事，重新來。', '力道再收一點。', '別急，下一次就好。'],
      record: ['新紀錄，做得好。', '這分數值得記住。'],
      end: ['打得不錯。', '休息一下，或再來一局？'],
      skill: ['跟著節奏，連擊加分。'],
      chest: ['寶箱，收下吧。'],
      portal: ['換場景了，注意新平台。'],
      goal: ['完成。'],
      spring: ['借力。'],
      music: ['停一下，聽完再走。'],
      rivalWin: ['這次我先到。再一場？', '節奏贏了。'],
      rivalLose: ['你贏了，心服口服。', '很快，我追不上。'],
      teamWin: ['默契不錯。', '一起完成了。'],
      teamLose: ['調整一下，再挑戰。', '下一次會更好。'],
      idle: ['想好了再跳也行。']
    },
    gentle: {
      start: ['慢慢跳就好，我陪著你。', '今天也一起放鬆一下吧。', '準備好了就開始喔。'],
      perfect: ['好準，真厲害。', '剛剛那一下好漂亮。', '做得很好喔。'],
      combo: ['{n} 連了，好棒。', '好穩，我看得好開心。'],
      fall: ['沒關係，有我在。', '辛苦了，再試一次吧。', '不要緊，慢慢來。'],
      record: ['新紀錄！真的好棒。', '我就知道你可以。'],
      end: ['跟你一起玩好開心。', '累了就休息一下喔。'],
      skill: ['我幫你看著落點。'],
      chest: ['有糖果呢，收好喔。'],
      portal: ['新的地方，一起去看看吧。'],
      goal: ['到終點了，辛苦了。'],
      spring: ['抓緊囉～'],
      music: ['好溫柔的旋律。'],
      rivalWin: ['我先到了…要再一場嗎？', '剛剛好險喔。'],
      rivalLose: ['你好厲害，恭喜你。', '輸給你我很開心。'],
      teamWin: ['我們做到了！', '一起過關的感覺真好。'],
      teamLose: ['沒關係，下次一定可以。', '我們再試一次好不好？'],
      idle: ['不急，我等你。']
    }
  };
  // 反應貼圖（畫面上冒出來的小圖示）
  var REACT = { perfect: 'starF', combo: 'sparkle', fall: 'drop', record: 'crown', end: 'heartF', skill: 'bolt', chest: 'gift', portal: 'swirl', goal: 'flag', spring: 'up', music: 'music', rivalWin: 'crown', rivalLose: 'heartF', teamWin: 'heartF', teamLose: 'drop', start: 'sparkle', idle: 'chat' };
  // 陪玩口吻（給模型的 style）
  var STYLE = { genki: 'hype', tsundere: 'roast', kuudere: 'coach', tennen: 'gentle', cool: 'coach', gentle: 'gentle' };
  function line(per, ev, n, rnd) {
    var L = (LINES[per] || LINES.cool)[ev]; if (!L || !L.length) return '';
    var s = L[Math.floor((rnd || Math.random)() * L.length)];
    return s.replace('{n}', String(n == null ? '' : n));
  }

  // 沒有角色（或沒有連上餘溫）時的來賓
  var GUESTS = [['小鈴', 'genki'], ['緋櫻', 'tsundere'], ['霜語', 'kuudere'], ['棉花', 'tennen'], ['銀弦', 'cool'], ['青嵐', 'gentle'], ['琥珀', 'genki'], ['夜笛', 'cool'],
    ['白芷', 'gentle'], ['星瑠', 'tennen'], ['黑羽', 'tsundere'], ['雪見', 'kuudere'], ['糖糖', 'genki'], ['蒼岳', 'cool'], ['若葉', 'gentle'], ['零', 'kuudere']];
  var GUEST_SKIN = ['bunny', 'cat', 'bear', 'jelly', 'ghost', 'doll'];

  var API = { ICON: ICON, icon: icon, MODES: MODES, MODE: MODE, THEMES: THEMES, SPECIAL_ZH: SPECIAL_ZH, SHOP: SHOP, SHOP_TABS: SHOP_TABS, ACH: ACH, LINES: LINES, REACT: REACT, STYLE: STYLE, line: line, GUESTS: GUESTS, GUEST_SKIN: GUEST_SKIN };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else G.HopData = API;
})(typeof window !== 'undefined' ? window : this);
