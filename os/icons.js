/* WARMTH Icon Engine — 圖示風格與導入圖片
   ------------------------------------------------------------
   每種風格是不同的「製作方式」，不是同一個圖示換顏色：
     立體渲染：軟陶公仔、透明果凍、珍珠陶瓷、Y2K 鍍鉻、幻彩鐳射、毛絨玩偶、液態玻璃
     向量描邊：玫瑰細線、霓虹燈管、雙色、黑白極簡
     插畫圖層：貼紙、手帳拼貼、布面刺繡、蠟筆手繪、黑粉地雷
     像素藝術：像素（把線稿重新點陣化）
     圖片圖示：使用者導入的照片／插畫（裁切成形狀或保留透明輪廓、可去背）
   每個圖示由「底座形狀 → 材質 → 主體 → 裝飾 → 陰影」分層組成，輸出成 SVG（data: 網址）。
   設定存 localStorage「warmth.icons」，圖片存 IndexedDB（warmth-os / icons），改動會廣播給其他畫面。
   ------------------------------------------------------------ */
(function () {
  'use strict';
  if (window.WarmthIcons) return;

  // ---------- App 清單（主體線稿取自設計稿主畫面） ----------
  var APPS = {
    travel: { n: '旅行', c: ['#F3D9BE', '#3E6C86'], d: 'M12 4a8 8 0 1 0 5.6 13.7M12 4c-2.3 2.3-3.4 4.9-3.4 8s1.1 5.7 3.4 8M4.3 9.3h8.4M4.3 14.7h9.2M12 4c1 1 1.8 2.1 2.4 3.2M20.5 6.2l-6.2 6.1 2 .8.8 2.1z' },
    forum: { n: 'ANGEL TALK', c: ['#C9B8FF', '#FF9AD5'], d: 'M12 3.4c3.2 0 5.8.7 5.8 1.6S15.2 6.6 12 6.6 6.2 5.9 6.2 5 8.8 3.4 12 3.4zM4.5 9.6h15v8.2h-8.4l-4.1 3v-3H4.5zM8.4 13.7h7.2' },
    closet: { n: '衣間', c: ['#FFE0B0', '#FFAFC6'], d: 'M12 8.2a2.2 2.2 0 1 1 2.2-2.2M12 8.2v1.9l8.6 5.7a1.3 1.3 0 0 1-.7 2.4H4.1a1.3 1.3 0 0 1-.7-2.4L12 10.1' },
    mood: { n: '心情日曆', c: ['#FFEC9E', '#FFB46B'], d: 'M5 6.5h14a1.5 1.5 0 0 1 1.5 1.5v10.5A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5V8A1.5 1.5 0 0 1 5 6.5zM3.5 11h17M8.5 4v4.5M15.5 4v4.5M12 13.6c1.4 0 2.4 1 2.4 2.2s-1 2.2-2.4 2.2-2.4-1-2.4-2.2 1-2.2 2.4-2.2z' },
    me: { n: '我的', c: ['#A8F0DC', '#6FB4FF'], d: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20.5a7.5 7.5 0 0 1 15 0' },
    chat: { n: '聊天', c: ['#8FD3FF', '#A68FFF'], d: 'M4 12a8 8 0 1 1 14 5.3L19 21l-4.2-1A8 8 0 0 1 4 12z' },
    moments: { n: '朋友圈', c: ['#FFE9A8', '#FF9FCF'], d: 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z' },
    phone: { n: '通信', k: '通訊 電話 短信 簡訊 撥號 聯絡人 SMS', c: ['#9BFFD6', '#2FD39A'], d: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z' },
    mail: { n: '信箱', c: ['#E4EEFF', '#8FBEFF'], d: 'M4 6h16v12H4zM4 7l8 6 8-6' },
    photos: { n: '相簿', c: ['#FFE9A8', '#FF9FCF'], d: 'M4 6.5h16v11H4zM4 15l4.5-4.5 4 4 2.5-2.5L20 17M15.5 9.5h.01' },
    music: { n: '音樂', c: ['#C9B8FF', '#FF9AD5'], d: 'M9 18.5V6l10-2v12.5M9 18.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z' },
    camera: { n: '相機', c: ['#E4EEFF', '#8FBEFF'], d: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z' },
    map: { n: '新霓地圖', c: ['#9BFFD6', '#2FD39A'], d: 'M9 4.5l-5 2v13l5-2 6 2 5-2v-13l-5 2zM9 4.5v13M15 6.5v13' },
    notes: { n: '備忘錄', c: ['#FFEC9E', '#FFB46B'], d: 'M6 3.5h12v17H6zM9 8h6M9 12h6M9 16h3.5' },
    wallet: { n: '錢包', c: ['#FFE0B0', '#FFAFC6'], d: 'M4 7.5h15a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5h11M15.5 13.5h2' },
    clock: { n: '時鐘', c: ['#8FD3FF', '#A68FFF'], d: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2' },
    cycle: { n: '月汐', c: ['#FFC2D4', '#B59CFF'], d: 'M15.5 3.5A8.5 8.5 0 1 0 20.5 15a7 7 0 0 1-5-11.5zM3.5 20q2.4-1.8 4.8 0t4.8 0 4.8 0' },
    sms: { n: '短信', c: ['#9BFFD6', '#2FD39A'], d: 'M4 6.5h16v10H9.5L5.5 20v-3.5H4zM8 10.5h8M8 13.5h5' },
    diary: { n: '手帳', c: ['#FFC2D4', '#B59CFF'], d: 'M6 3.5h11.5A1.5 1.5 0 0 1 19 5v14.5a1 1 0 0 1-1 1H6a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 6 3.5zM8 3.5v17M13.5 3.5v6.5l1.75-1.3L17 10V3.5' },
    cs: { n: '組件', c: ['#A8F0DC', '#6FB4FF'], d: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13.5v6M13.5 16.5h6' },
    kb: { n: '鍵盤', c: ['#A8F0DC', '#6FB4FF'], d: 'M3.5 7h17v10.5h-17zM7 10.4h.01M10.3 10.4h.01M13.7 10.4h.01M17 10.4h.01M7 14h10' },
    neon: { n: '新霓市', c: ['#7CF5FF', '#FF6FD8'], d: 'M3 20h18M5 20V10h4v10M9 20V5h5v15M14 20v-8h5v8M11 8h1M11 11h1M16.5 15h.01' },
    istudio: { n: 'Icon 工坊', c: ['#C9B8FF', '#FF9AD5'], d: 'M5.5 5.5h8a5 5 0 0 1 5 5v8h-8a5 5 0 0 1-5-5zM17.5 2.8l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z' },
    memory: { n: '記憶館', c: ['#E2EFFF', '#7FA3DA'], d: 'M6.6 12.8a5.4 5.4 0 1 0 10.8 0a5.4 5.4 0 1 0 -10.8 0M16.39 8.13A10.8 3.4 -20 1 1 5.64 12.05M19.6 2.6v2.8M18.2 4H21M4.2 4.4h.01M21.2 20.4h.01' },
    gallery: { n: '心象美術館', c: ['#F1E2C2', '#8FA9D8'], d: 'M12 3l1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6zM18.5 15.5l.7 2.3 2.3.7-2.3.7-.7 2.3-.7-2.3-2.3-.7 2.3-.7zM5.5 16l.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5L3.5 18l1.5-.5z' },
    debate: { n: '辯論社', c: ['#F2E6CC', '#B7A58A'], d: 'M12 3.5v17M5 7.5h14M7 7.5l-3 6.5a3 3 0 0 0 6 0zM17 7.5l-3 6.5a3 3 0 0 0 6 0zM8.5 20.5h7' },
    library: { n: '角色搜尋', c: ['#DCE6FF', '#9FB4F0'], d: 'M4 5.5h4.5v13H4zM10 5.5h4.5v13H10zM16.2 6.2l3.6-1 3.3 12.4-3.6 1zM5.5 9h1.5M11.5 9h1.5' },
    tycoon: { n: '餘溫大富翁', c: ['#FFE7A8', '#F2A65A'], d: 'M4 4h16v16H4zM4 9h16M9 4v16M15 9v11M12.5 13.5a1.5 1.5 0 1 0 0 .01' },
    embroidery: { n: '刺繡物語', c: ['#FFD3E2', '#C98FB8'], d: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 7.5v9M7.5 12h9M8.8 8.8l6.4 6.4M15.2 8.8l-6.4 6.4M19 3.5l1.5 1.5-5 5' },
    roundtable: { n: '圓桌會議', c: ['#E6EAF0', '#A9BDD8'], d: 'M12 8.5c4.7 0 8.5 1.6 8.5 3.5s-3.8 3.5-8.5 3.5S3.5 13.9 3.5 12s3.8-3.5 8.5-3.5zM12 3.5v2M4.5 6l1.3 1.3M19.5 6l-1.3 1.3M6 18.5h.01M12 19.5h.01M18 18.5h.01' },
    werewolf: { n: '狼人殺', c: ['#F1E2C2', '#9D5268'], d: 'M12 3.5a6 6 0 1 0 6 8.2 5 5 0 0 1-6-8.2zM6 18l2.5-2.5M18 18l-2.5-2.5M9 21h6' },
    wander: { n: '平行漫遊', c: ['#E6EBF1', '#5F7FA8'], d: 'M11 5.5a7.5 7.5 0 1 0 7.2 9.6M3.5 13H11M11 5.5c-2 2.2-3 4.7-3 7.5s1 5.3 3 7.5c1.2-1.3 2-2.7 2.5-4.2M17.5 3.2a3 3 0 0 1 3 3c0 2.1-3 4.8-3 4.8s-3-2.7-3-4.8a3 3 0 0 1 3-3zM17.5 6.2h.01' },
    weather: { n: '天氣瓶', c: ['#E3F0FA', '#6FA3CF'], d: 'M9.5 3.5h5M10 3.5v3.3a6.6 6.6 0 1 0 4 0V3.5M7.7 14.6c1.4-1 2.9-1 4.3 0s2.9 1 4.3 0' },
    paint: { n: '流光畫室', c: ['#FFE3D0', '#C77BA8'], d: 'M19.5 4.5c-2.6.4-6.3 3.4-9 7.2l2.3 2.3c3.8-2.7 6.8-6.4 6.7-9.5zM10.2 12.3c-1.8 0-3.3 1.4-3.4 3.2-.1 1.6-1 2.6-2.3 3 2.4 1.4 5.7 1 6.9-1.3.6-1.2.4-2.6-.3-3.6z' },
    store: { n: '餘溫商城', c: ['#F6EBD0', '#B8955A'], d: 'M5.5 8.5h13l-1 11.5h-11zM9 8.5V7a3 3 0 0 1 6 0v1.5M12 12.2l.8 1.7 1.8.3-1.3 1.2.3 1.8-1.6-.9-1.6.9.3-1.8-1.3-1.2 1.8-.3z' },
    buddy: { n: '遊戲搭子', c: ['#DDE8FF', '#8F7BFF'], d: 'M7 9.5h10a3.5 3.5 0 0 1 3.4 4.3l-.7 2.9a2 2 0 0 1-3.4.9L15 16H9l-1.3 1.6a2 2 0 0 1-3.4-.9l-.7-2.9A3.5 3.5 0 0 1 7 9.5zM8.5 11.8v2.4M7.3 13h2.4M15.5 12.6h.01M12 7.4c-.8-1.5-2.8-1-2.8 0 0 .8 1.3 1.4 2.8 2.1 1.5-.7 2.8-1.3 2.8-2.1 0-1-2-1.5-2.8 0z' },
    nocturne: { n: '琴譜', c: ['#DCE6F2', '#8FA9C6'], d: 'M8.7 17.6V7l8-2.2v10.6M8.7 17.6a2.6 2.1 0 1 1-5.2 0 2.6 2.1 0 0 1 5.2 0zM16.7 15.4a2.6 2.1 0 1 1-5.2 0 2.6 2.1 0 0 1 5.2 0zM3.5 7.5H6M3.5 11H6M19 7.5h1.5M19 11h1.5M19 14.5h1.5' },
    academy: { n: '語伴學院', c: ['#FFE0E8', '#E98AA6'], d: 'M3 9l9-5 9 5-9 5zM7 11.5V16c3 2 7 2 10 0v-4.5M21 9v5' },
    bluu: { n: 'Bluu.', c: ['#C5E6FF', '#5897CB'], d: 'M5 8c1-4 13-4 14 0l.7 5c.4 8-15.8 8-15.4 0zM5 8C2 8 .8 16 4.1 15M19 8c3 0 4.2 8 .9 7M9 11.5v.3M15 11.5v.3M10 15q2 2.2 4 0M12 15v-1' },
    chizu: { n: '芝芝 AI', c: ['#FFE9B0', '#E3A93C'], d: 'M6.2 11.2 5.6 6.4l3.3 1.9M17.8 11.2l.6-4.8-3.3 1.9M12 3.2 8.9 8.3h6.2zM12 8.2c-4.6 0-7.6 2.6-7.6 5.9 0 3.6 3.2 5.7 7.6 5.7s7.6-2.1 7.6-5.7c0-3.3-3-5.9-7.6-5.9zM9.2 13.4v.9M14.8 13.4v.9M10.8 16.2c.7.6 1.7.6 2.4 0' },
    games: { n: '遊戲', c: ['#D8CFF2', '#5E6FA8'], d: 'M4 7.5a2 2 0 0 1 2-2h7.5a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM7.2 8.7h.01M12.3 13.8h.01M9.75 11.25h.01M18.3 9.2l1.9.6a2 2 0 0 1 1.3 2.5l-2 6.3a2 2 0 0 1-2.5 1.3l-4.6-1.4' },
    timelab: { n: '時光研究所', c: ['#FBE3DC', '#6F8F6B'], d: 'M9.5 3.5h5M10.5 3.5v5.2L5.6 17a2.4 2.4 0 0 0 2.1 3.5h8.6a2.4 2.4 0 0 0 2.1-3.5l-4.9-8.3V3.5M7.7 13.5h8.6M12 15.4V17l1.3.9M18.5 2.8v3M17 4.3h3' },
    drawparty: { n: '傳話遊戲', c: ['#FDE3E8', '#D9826B'], d: 'M4.5 4h9a2 2 0 0 1 2 2v4.5a2 2 0 0 1-2 2H9.2L6 15.2v-2.7H4.5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM6.6 8.3h.01M9 8.3h.01M11.4 8.3h.01M19.4 9.6l1.9 1.9-7.6 7.6-2.7.8.8-2.7zM17.9 11.1l1.9 1.9' },
    hop: { n: '兔兔跳跳', c: ['#D9F5EA', '#F49AC1'], d: 'M12 9.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM10.1 9.9C8.7 8 8 5 8.9 3.9c1-1.1 2.6 1.6 2.6 5.7M13.9 9.9c1.4-1.9 2.1-4.9 1.2-6-1-1.1-2.6 1.6-2.6 5.7M10.4 13.6h.01M13.6 13.6h.01M11.2 15.6c.5.5 1.1.5 1.6 0M6.5 21h11' },
    anima: { n: '次元小窩', c: ['#B8E6C9', '#F5B8C8'], d: 'M4 11.2 12 4.8l8 6.4V20H4zM12 17.4l-2.5-2.4a1.6 1.6 0 0 1 2.5-2 1.6 1.6 0 0 1 2.5 2z' },
    farm: { n: '小小田園', c: ['#DFF0C2', '#7FB069'], d: 'M12 20.5v-8M12 12.5C12 8.5 9.5 6 5.5 6c0 4 2.5 6.5 6.5 6.5zM12 10.5c0-3 2-5 6.5-5 0 3.5-2.5 5-6.5 5zM5 20.5h14' },
    market: { n: '應用中心', c: ['#FFE3CE', '#F0935A'], d: 'M4 9.5 5.5 4.5h13L20 9.5M4 9.5c0 1.4 1.1 2.5 2.5 2.5S9 10.9 9 9.5c0 1.4 1.1 2.5 2.5 2.5h1c1.4 0 2.5-1.1 2.5-2.5 0 1.4 1.1 2.5 2.5 2.5S20 10.9 20 9.5M5.5 12v7.5h13V12M10 19.5v-4.5h4v4.5' },
    space: { n: '3D 房間', c: ['#CFF1FF', '#5FB4E6'], d: 'M3.5 10.2 12 4l8.5 6.2V19a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1zM9 20v-5.5h6V20M7.2 10.5h.01M16.8 10.5h.01' },
    gifts: { n: '禮物商城', c: ['#FFE0D6', '#E8806E'], d: 'M4.5 11h15v9h-15zM3.5 7.5h17V11h-17zM12 7.5V20M12 7.5C9.6 7.5 7.4 6.6 7.4 4.9 7.4 3.7 8.3 3 9.3 3 11 3 12 5.2 12 7.5zM12 7.5c2.4 0 4.6-.9 4.6-2.6 0-1.2-.9-1.9-1.9-1.9C13 3 12 5.2 12 7.5z' },
    couple: { n: '情侶空間', c: ['#FFD9E2', '#F27C9A'], d: 'M12 20.5C5 15.4 3.5 12 3.5 9a4.5 4.5 0 0 1 8.5-2 4.5 4.5 0 0 1 8.5 2c0 3-1.5 6.4-8.5 11.5z' },
    shadow: { n: '病嬌模式', c: ['#FFC4DA', '#B03A6A'], d: 'M12 20.5C5 15.4 3.5 12 3.5 9a4.5 4.5 0 0 1 8.5-2 4.5 4.5 0 0 1 8.5 2c0 3-1.5 6.4-8.5 11.5zM12 7l-1.5 4 3 1.5L12 17' },
    persona: { n: '人格調配', c: ['#FFE0F0', '#C98BE0'], d: 'M10 3h4v3.2c0 .6.3 1 .8 1.4A6.5 6.5 0 0 1 18 13v4.5a3.5 3.5 0 0 1-3.5 3.5h-5A3.5 3.5 0 0 1 6 17.5V13a6.5 6.5 0 0 1 3.2-5.4c.5-.4.8-.8.8-1.4zM6.5 14.5h11' },
    dream: { n: '夢境', c: ['#DAD5FF', '#8478E0'], d: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5zM16.8 3.6l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6zM13.2 8.8l.35.85.85.35-.85.35-.35.85-.35-.85-.85-.35.85-.35z' },
    angel: { n: 'ANGEL.NET', k: 'AEGEL NET AEGEL.NET ANGEL NET', c: ['#E5DCFF', '#A88BF0'], d: 'M8 4.3c0-.9 1.8-1.6 4-1.6s4 .7 4 1.6-1.8 1.6-4 1.6-4-.7-4-1.6zM5 8.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5V10A1.5 1.5 0 0 1 5 8.5zM7.5 12.5h5M7.5 15.8h3.5M16 16.6s-2.2-1.3-2.2-2.8a1.1 1.1 0 0 1 2.2-.4 1.1 1.1 0 0 1 2.2.4c0 1.5-2.2 2.8-2.2 2.8z' },
    identity: { n: '身分中心', c: ['#E2D6FF', '#8C9BFF'], d: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.3M18.5 14.2a6.5 6.5 0 0 1 3 5.8' },
    settings: { n: '我的', c: ['#A8F0DC', '#6FB4FF'], d: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 13.5l1.6 1.2-2 3.4-1.9-.7a7.6 7.6 0 0 1-2 1.2L14.8 21h-4l-.3-2a7.6 7.6 0 0 1-2-1.2l-1.9.7-2-3.4 1.6-1.2a7.4 7.4 0 0 1 0-2.4L4.6 10.3l2-3.4 1.9.7a7.6 7.6 0 0 1 2-1.2l.3-2h4l.3 2a7.6 7.6 0 0 1 2 1.2l1.9-.7 2 3.4-1.6 1.2a7.4 7.4 0 0 1 0 2.4z' }
  };
  var NAME2ID = {}; Object.keys(APPS).forEach(function (k) { NAME2ID[APPS[k].n] = k; }); NAME2ID['電話'] = NAME2ID['通訊'] = 'phone';   // 電話和短信合成「通信」，別處的示範畫面還用舊名字

  // ---------- 風格 ----------
  var STYLES = [
    { id: 'design', n: '設計稿原版', g: '原版', desc: '星夜玻璃，主畫面原本的樣子' },
    { id: 'clay', n: '軟陶公仔', g: '立體渲染', desc: '圓潤膨脹、柔軟陰影、手捏質感' },
    { id: 'jelly', n: '透明果凍', g: '立體渲染', desc: '半透明折射、晶瑩高光、小氣泡' },
    { id: 'pearl', n: '珍珠陶瓷', g: '立體渲染', desc: '奶油白釉面、珠光虹彩、金邊' },
    { id: 'plush', n: '毛絨玩偶', g: '立體渲染', desc: '絨毛邊緣、布料縫線、柔軟陰影' },
    { id: 'chrome', n: 'Y2K 鍍鉻', g: '立體渲染', desc: '銀色金屬、反射色帶、星光' },
    { id: 'holo', n: '幻彩鐳射', g: '立體渲染', desc: '虹彩光柵、斜向光澤、白色主體' },
    { id: 'glass', n: '液態玻璃', g: '立體渲染', desc: '透明折射、邊緣高光、冰藍柔光' },
    { id: 'line', n: '玫瑰細線', g: '向量描邊', desc: '無底座、細緻單線、小圓點' },
    { id: 'neon', n: '霓虹燈管', g: '向量描邊', desc: '暗底燈管、多層光暈' },
    { id: 'duo', n: '雙色', g: '向量描邊', desc: '淡色塊錯位疊印＋深色線' },
    { id: 'mono', n: '黑白極簡', g: '向量描邊', desc: '純黑白、精密線條' },
    { id: 'sticker', n: '貼紙', g: '插畫圖層', desc: '白邊裁切、彩色主體、微旋轉' },
    { id: 'paper', n: '手帳拼貼', g: '插畫圖層', desc: '牛皮紙、撕邊、紙膠帶、印章' },
    { id: 'stitch', n: '布面刺繡', g: '插畫圖層', desc: '布紋底、虛線縫邊、緞面繡線' },
    { id: 'crayon', n: '蠟筆手繪', g: '插畫圖層', desc: '粗糙筆觸、手繪抖動、紙紋' },
    { id: 'jirai', n: '黑粉地雷', g: '插畫圖層', desc: '黑絲絨、粉蕾絲、蝴蝶結與十字' },
    { id: 'pixel', n: '像素', g: '像素藝術', desc: '線稿重新點陣化、描黑邊' },
    { id: 'handdrawn', n: '手繪灰', g: '手繪套裝', desc: '黑白灰手繪塗鴉：短信、電話、聊天、時鐘換成插畫，其他 App 是同一張點點灰紙；主畫面時鐘自動換成粗襯線字。插畫：@沉沉默animals（經作者同意使用）', credit: '插畫：@沉沉默animals（經作者同意使用）' },
    { id: 'handdrawn2', n: '手繪灰（原創）', g: '手繪套裝', desc: '同一套黑白灰塗鴉，插畫換成餘溫自己畫的圓滾滾小饅頭和小星星' },
    { id: 'dandadan', n: '膽大黨', g: '膽大黨套裝', desc: '電藍、螢光黃綠、洋紅撞色；聊天、朋友圈、電話、信箱、短信、音樂、相簿、相機、備忘錄、時鐘換成官方圖，其他 App 是粗黑描邊＋網點的漫畫圖示', credit: '图标來源官方、@破嗝嗝' },
    { id: 'dandadan2', n: '怪奇霓虹（原創）', g: '膽大黨套裝', desc: '同一套粗黑描邊、網點、色差錯位的漫畫圖示，全部是餘溫自己畫的；配套背景是飛碟城市和斜切色帶' },
    { id: 'dream', n: '開場主題', g: '開場主題', desc: '跟著開場動畫的主題：深藍夢境、蒸汽夢境、冬日奇蹟之樹、巧克力情書、薔薇夜宴、紫晶之心的玻璃底座與細線圖示' }
  ];
  var SHAPES = [
    { id: 'squircle', n: '圓角方' }, { id: 'circle', n: '圓形' }, { id: 'square', n: '方形' }, { id: 'drop', n: '水滴' },
    { id: 'heart', n: '愛心' }, { id: 'star', n: '星形' }, { id: 'cloud', n: '雲朵' }, { id: 'blob', n: '不規則' }, { id: 'none', n: '無底座' }
  ];
  var DECOS = [
    { id: 'none', n: '無' }, { id: 'bow', n: '蝴蝶結' }, { id: 'pearl', n: '珍珠' }, { id: 'star', n: '星光' },
    { id: 'heart', n: '愛心' }, { id: 'crown', n: '皇冠' }, { id: 'cross', n: '十字' }
  ];
  var FRAMES = [
    { id: 'shape', n: '裁成形狀' }, { id: 'free', n: '保留輪廓' }
  ];
  var BORDERS = [
    { id: 'none', n: '無邊框' }, { id: 'white', n: '白邊貼紙' }, { id: 'glass', n: '玻璃圈' }, { id: 'lace', n: '蕾絲' }, { id: 'gold', n: '金邊' }
  ];
  var DEF = { v: 1, style: 'design', shape: 'squircle', color: '', scale: 1, gloss: 0.65, depth: 0.55, shadow: 0.5, deco: 'none', label: true, apps: {} };

  // ---------- 顏色 ----------
  function clamp(v, a, b) { v = +v; return isNaN(v) ? a : Math.max(a, Math.min(b, v)); }
  function hex2rgb(h) { h = String(h || '').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); var n = parseInt(h.slice(0, 6), 16); if (isNaN(n)) n = 0x8FB8FF; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgb2hex(r) { return '#' + r.map(function (v) { v = Math.round(clamp(v, 0, 255)).toString(16); return v.length < 2 ? '0' + v : v; }).join(''); }
  function rgb2hsl(r) {
    var R = r[0] / 255, G = r[1] / 255, B = r[2] / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), h = 0, s = 0, l = (mx + mn) / 2, d = mx - mn;
    if (d) { s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === R ? (G - B) / d + (G < B ? 6 : 0) : mx === G ? (B - R) / d + 2 : (R - G) / d + 4; h *= 60; }
    return [h, s * 100, l * 100];
  }
  function hsl(h, s, l, a) { h = ((h % 360) + 360) % 360; return a === undefined ? 'hsl(' + h.toFixed(1) + ',' + clamp(s, 0, 100).toFixed(1) + '%,' + clamp(l, 0, 100).toFixed(1) + '%)' : 'hsla(' + h.toFixed(1) + ',' + clamp(s, 0, 100).toFixed(1) + '%,' + clamp(l, 0, 100).toFixed(1) + '%,' + a + ')'; }
  /** 這個 App 在目前設定下的主色（色相、飽和） */
  function baseHue(app, cfg, per) {
    var c = (per && per.color) || cfg.color;
    var hx = c && /^#[0-9a-f]{6}$/i.test(c) ? c : app.c[1];
    return rgb2hsl(hex2rgb(hx));
  }

  // ---------- 形狀 ----------
  var R = 128;
  function f(n) { return Math.round(n * 100) / 100; }
  function squircle(cx, cy, r, n) {
    var pts = [], N = 72;
    for (var i = 0; i < N; i++) {
      var t = i / N * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
      pts.push(f(cx + r * Math.sign(c) * Math.pow(Math.abs(c), 2 / n)) + ' ' + f(cy + r * Math.sign(s) * Math.pow(Math.abs(s), 2 / n)));
    }
    return 'M' + pts.join('L') + 'Z';
  }
  function rrect(x, y, w, h, r) { var t = r[0], rt = r[1], b = r[2], l = r[3]; return 'M' + (x + t) + ' ' + y + 'H' + (x + w - rt) + 'Q' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + rt) + 'V' + (y + h - b) + 'Q' + (x + w) + ' ' + (y + h) + ' ' + (x + w - b) + ' ' + (y + h) + 'H' + (x + l) + 'Q' + x + ' ' + (y + h) + ' ' + x + ' ' + (y + h - l) + 'V' + (y + t) + 'Q' + x + ' ' + y + ' ' + (x + t) + ' ' + y + 'Z'; }
  function starPath(cx, cy, ro, ri, k) {
    var p = [];
    for (var i = 0; i < k * 2; i++) { var a = -Math.PI / 2 + i * Math.PI / k, r = i % 2 ? ri : ro; p.push(f(cx + r * Math.cos(a)) + ' ' + f(cy + r * Math.sin(a))); }
    return 'M' + p.join('L') + 'Z';
  }
  function shapeD(id, inset) {
    var i = inset || 10, w = R - i * 2, c = R / 2;
    switch (id) {
      case 'circle': return 'M' + c + ' ' + i + 'a' + (w / 2) + ' ' + (w / 2) + ' 0 1 1 0 ' + w + 'a' + (w / 2) + ' ' + (w / 2) + ' 0 1 1 0 ' + (-w) + 'Z';
      case 'square': return rrect(i, i, w, w, [w * 0.12, w * 0.12, w * 0.12, w * 0.12]);
      case 'drop': return rrect(i, i, w, w, [w * 0.5, w * 0.1, w * 0.5, w * 0.5]);
      case 'heart': { var s = w / 100, ox = i, oy = i + w * 0.04; return 'M' + f(ox + 50 * s) + ' ' + f(oy + 92 * s) + 'C' + f(ox + 18 * s) + ' ' + f(oy + 70 * s) + ' ' + f(ox + 2 * s) + ' ' + f(oy + 50 * s) + ' ' + f(ox + 2 * s) + ' ' + f(oy + 31 * s) + 'C' + f(ox + 2 * s) + ' ' + f(oy + 13 * s) + ' ' + f(ox + 16 * s) + ' ' + f(oy + 2 * s) + ' ' + f(ox + 31 * s) + ' ' + f(oy + 2 * s) + 'C' + f(ox + 41 * s) + ' ' + f(oy + 2 * s) + ' ' + f(ox + 47 * s) + ' ' + f(oy + 8 * s) + ' ' + f(ox + 50 * s) + ' ' + f(oy + 14 * s) + 'C' + f(ox + 53 * s) + ' ' + f(oy + 8 * s) + ' ' + f(ox + 59 * s) + ' ' + f(oy + 2 * s) + ' ' + f(ox + 69 * s) + ' ' + f(oy + 2 * s) + 'C' + f(ox + 84 * s) + ' ' + f(oy + 2 * s) + ' ' + f(ox + 98 * s) + ' ' + f(oy + 13 * s) + ' ' + f(ox + 98 * s) + ' ' + f(oy + 31 * s) + 'C' + f(ox + 98 * s) + ' ' + f(oy + 50 * s) + ' ' + f(ox + 82 * s) + ' ' + f(oy + 70 * s) + ' ' + f(ox + 50 * s) + ' ' + f(oy + 92 * s) + 'Z'; }
      case 'star': return starPath(c, c + 3, w * 0.54, w * 0.33, 5);
      case 'cloud': { var s2 = w / 100, x0 = i, y0 = i + 6 * s2; return 'M' + f(x0 + 24 * s2) + ' ' + f(y0 + 82 * s2) + 'C' + f(x0 + 6 * s2) + ' ' + f(y0 + 82 * s2) + ' ' + f(x0 + 0) + ' ' + f(y0 + 66 * s2) + ' ' + f(x0 + 6 * s2) + ' ' + f(y0 + 55 * s2) + 'C' + f(x0 + 0) + ' ' + f(y0 + 40 * s2) + ' ' + f(x0 + 12 * s2) + ' ' + f(y0 + 26 * s2) + ' ' + f(x0 + 28 * s2) + ' ' + f(y0 + 30 * s2) + 'C' + f(x0 + 32 * s2) + ' ' + f(y0 + 12 * s2) + ' ' + f(x0 + 54 * s2) + ' ' + f(y0 + 4 * s2) + ' ' + f(x0 + 68 * s2) + ' ' + f(y0 + 16 * s2) + 'C' + f(x0 + 84 * s2) + ' ' + f(y0 + 10 * s2) + ' ' + f(x0 + 100 * s2) + ' ' + f(y0 + 26 * s2) + ' ' + f(x0 + 94 * s2) + ' ' + f(y0 + 44 * s2) + 'C' + f(x0 + 104 * s2) + ' ' + f(y0 + 54 * s2) + ' ' + f(x0 + 100 * s2) + ' ' + f(y0 + 82 * s2) + ' ' + f(x0 + 78 * s2) + ' ' + f(y0 + 82 * s2) + 'Z'; }
      case 'blob': { var s3 = w / 100, x1 = i, y1 = i; return 'M' + f(x1 + 52 * s3) + ' ' + f(y1 + 2 * s3) + 'C' + f(x1 + 80 * s3) + ' ' + f(y1 + 0) + ' ' + f(x1 + 100 * s3) + ' ' + f(y1 + 22 * s3) + ' ' + f(x1 + 98 * s3) + ' ' + f(y1 + 50 * s3) + 'C' + f(x1 + 96 * s3) + ' ' + f(y1 + 78 * s3) + ' ' + f(x1 + 74 * s3) + ' ' + f(y1 + 100 * s3) + ' ' + f(x1 + 46 * s3) + ' ' + f(y1 + 98 * s3) + 'C' + f(x1 + 18 * s3) + ' ' + f(y1 + 96 * s3) + ' ' + f(x1 + 2 * s3) + ' ' + f(y1 + 76 * s3) + ' ' + f(x1 + 4 * s3) + ' ' + f(y1 + 48 * s3) + 'C' + f(x1 + 6 * s3) + ' ' + f(y1 + 20 * s3) + ' ' + f(x1 + 26 * s3) + ' ' + f(y1 + 4 * s3) + ' ' + f(x1 + 52 * s3) + ' ' + f(y1 + 2 * s3) + 'Z'; }
      case 'none': return '';
      default: return squircle(c, c, w / 2, 4.6);
    }
  }
  /** 像素風的階梯圓角方 */
  function pixelRect(x0, y0, n, cell) {
    var d = '', cut = [3, 1, 1];
    for (var r = 0; r < n; r++) {
      var a = r < cut.length ? cut[r] : (n - 1 - r < cut.length ? cut[n - 1 - r] : 0);
      d += 'M' + (x0 + a * cell) + ' ' + (y0 + r * cell) + 'h' + ((n - 2 * a) * cell) + 'v' + cell + 'h' + (-(n - 2 * a) * cell) + 'Z';
    }
    return d;
  }

  // ---------- 主體線稿 ----------
  function glyph(app, scale, attrs) {
    var s = 2.6 * clamp(scale, 0.6, 1.35);
    return '<g transform="translate(64 66) scale(' + f(s) + ') translate(-12 -12)"><path d="' + app.d + '" ' + attrs + '/></g>';
  }
  function glyphCenter(app, scale, attrs, dx, dy) {
    var s = 2.6 * clamp(scale, 0.6, 1.35);
    return '<g transform="translate(' + (64 + (dx || 0)) + ' ' + (66 + (dy || 0)) + ') scale(' + f(s) + ') translate(-12 -12)"><path d="' + app.d + '" ' + attrs + '/></g>';
  }

  // 像素化：把 24×24 線稿畫到 16×16 的格子
  var pixCache = {};
  function pixelGrid(app) {
    if (pixCache[app.d]) return pixCache[app.d];
    var N = 16, grid = [];
    try {
      var cv = document.createElement('canvas'); cv.width = N; cv.height = N;
      var g = cv.getContext('2d'); g.clearRect(0, 0, N, N);
      g.scale(N / 24, N / 24); g.lineWidth = 2.6; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#000';
      g.stroke(new Path2D(app.d));
      var data = g.getImageData(0, 0, N, N).data;
      for (var y = 0; y < N; y++) { grid.push([]); for (var x = 0; x < N; x++) grid[y].push(data[(y * N + x) * 4 + 3] > 92 ? 1 : 0); }
    } catch (e) { for (var yy = 0; yy < N; yy++) { grid.push([]); for (var xx = 0; xx < N; xx++) grid[yy].push(0); } }
    pixCache[app.d] = grid;
    return grid;
  }

  // ---------- 裝飾 ----------
  function deco(id, hue) {
    switch (id) {
      case 'bow': return '<g transform="translate(92 22) rotate(12)"><path d="M0 0C-10-12-24-10-24 0S-10 12 0 0Z" fill="' + hsl(hue + 330, 80, 78) + '" stroke="' + hsl(hue + 330, 55, 46) + '" stroke-width="1.6"/><path d="M0 0C10-12 24-10 24 0S10 12 0 0Z" fill="' + hsl(hue + 330, 80, 78) + '" stroke="' + hsl(hue + 330, 55, 46) + '" stroke-width="1.6"/><path d="M-2 2L-8 16M2 2L8 16" stroke="' + hsl(hue + 330, 55, 52) + '" stroke-width="3" stroke-linecap="round"/><circle r="5" fill="' + hsl(hue + 330, 70, 66) + '" stroke="' + hsl(hue + 330, 55, 46) + '" stroke-width="1.4"/><path d="M-16-3C-12-6-7-5-4-2" stroke="#fff" stroke-opacity=".7" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>';
      case 'pearl': return '<g>' + [0, 1, 2, 3, 4].map(function (k) { var x = 30 + k * 17, y = 112 - Math.sin(k / 4 * Math.PI) * 6; return '<circle cx="' + x + '" cy="' + f(y) + '" r="6" fill="url(#pearlG)"/><circle cx="' + (x - 2) + '" cy="' + f(y - 2) + '" r="1.8" fill="#fff"/>'; }).join('') + '</g>';
      case 'star': return '<g fill="#FFF6C8"><path d="M98 14l3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/><path d="M22 96l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" opacity=".85"/><circle cx="108" cy="44" r="2" opacity=".8"/></g>';
      case 'heart': return '<path transform="translate(88 12) scale(.32)" d="M50 92C18 70 2 50 2 31 2 13 16 2 31 2c10 0 16 6 19 12 3-6 9-12 19-12 15 0 29 11 29 29 0 19-16 39-48 61z" fill="' + hsl(hue + 340, 85, 72) + '" stroke="#fff" stroke-width="6"/>';
      case 'crown': return '<g transform="translate(64 14)"><path d="M-20 8L-24-10-10 0 0-14 10 0 24-10 20 8Z" fill="url(#goldG)" stroke="#9A6B1F" stroke-width="1.6" stroke-linejoin="round"/><circle cx="0" cy="-14" r="3" fill="#FFF3C4"/><circle cx="-24" cy="-10" r="2.6" fill="#FFF3C4"/><circle cx="24" cy="-10" r="2.6" fill="#FFF3C4"/></g>';
      case 'cross': return '<g transform="translate(100 96)"><path d="M0-14V14M-9-4H9" stroke="#C9CBD6" stroke-width="5" stroke-linecap="round"/><path d="M0-14V14M-9-4H9" stroke="#fff" stroke-opacity=".6" stroke-width="1.6" stroke-linecap="round"/><line x1="0" y1="-22" x2="0" y2="-14" stroke="#C9CBD6" stroke-width="1.4"/></g>';
      default: return '';
    }
  }
  var COMMON_DEFS = '<radialGradient id="pearlG" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#F3ECF4"/><stop offset="1" stop-color="#C9BFD6"/></radialGradient>' +
    '<linearGradient id="goldG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF0B3"/><stop offset=".5" stop-color="#E8B94B"/><stop offset="1" stop-color="#B07A22"/></linearGradient>';

  // ---------- 開場主題（和開場動畫同一套配色；主題存在 warmth.intro.settings，自動＝依節日） ----------
  var DREAM_PAL = {
    abyss: { silver: '214,230,250', sapphire: '40,121,223', azdeep: '8,27,82', abyss: '4,9,26', crystal: '240,246,255', azglow: '198,229,255', night: '1,2,8', azure: '115,184,255' },
    vapor: { silver: '243,226,240', sapphire: '196,128,190', azdeep: '66,44,100', abyss: '32,22,49', crystal: '255,244,250', azglow: '249,222,235', night: '24,14,38', azure: '240,184,218' },
    christmas: { silver: '241,234,222', sapphire: '168,138,82', azdeep: '64,52,34', abyss: '14,23,20', crystal: '252,248,240', azglow: '245,232,205', night: '5,7,11', azure: '214,190,140' },
    valentine: { silver: '246,237,224', sapphire: '128,43,64', azdeep: '98,40,56', abyss: '36,19,16', crystal: '255,250,244', azglow: '246,232,226', night: '18,9,8', azure: '233,200,197' },
    gothic: { silver: '231,223,218', sapphire: '128,28,53', azdeep: '72,16,31', abyss: '16,7,12', crystal: '246,240,236', azglow: '231,223,218', night: '6,4,7', azure: '180,76,99' },
    amethyst: { silver: '226,220,240', sapphire: '150,110,220', azdeep: '48,30,84', abyss: '18,13,30', crystal: '246,243,252', azglow: '222,206,250', night: '9,7,15', azure: '190,160,250' }
  };
  function dreamTheme() {
    var th = 'abyss';
    try { th = (JSON.parse(localStorage.getItem('warmth.intro.settings') || '{}') || {}).theme || 'abyss'; } catch (e) { th = 'abyss'; }
    if (th === 'auto') { var d = new Date(), m = d.getMonth() + 1, t = d.getDate(); th = (m === 11 && t >= 25) || m === 12 || (m === 1 && t <= 6) ? 'christmas' : m === 2 && t <= 15 ? 'valentine' : m === 10 && t >= 18 ? 'gothic' : 'vapor'; }
    return DREAM_PAL[th] ? th : 'abyss';
  }
  var rgba = function (c, a) { return 'rgba(' + c + ',' + a + ')'; };
  // 系統配色（localStorage warmth.ui.tone）是不是「夜」；auto＝跟著裝置的深色模式（和外殼、bridge.js 同一個判斷）
  // Snapshot the current palette once for each group of icons. Standalone
  // previews still resolve it on every call, including the system setting.
  function palette() {
    var k = '';
    try { k = localStorage.getItem('warmth.ui.tone') || ''; } catch (e) {}
    var night = k === 'night' || k === 'deep' || k === 'graphite';
    if (k === 'auto') {
      try { night = matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) {}
    }
    return { night: night, gray: k === 'graphite', deep: k === 'deep', ink: night ? null : TONE_INK[k] || null };
  }
  // 粉、薄荷是完整主題：圖示的細線與落影換成主題色（夜和其他色調照舊）
  var TONE_INK = { sakura: ['#A04A6C', '#C2336B'], mint: ['#33715F', '#1A7A63'], aero: ['#fff', '#005396', 199], lagoon: ['#fff', '#413398', 252] };
  function batch(cfg, imgs) {
    var tone = palette();
    return function (id) { return url(id, cfg, imgs, tone); };
  }

  // ---------- 手繪灰套裝：四個 App 用畫好的插畫（os/art/handdrawn/），其他 App 用同一張點點灰紙＋炭黑粗線 ----------
  // handdrawn＝作者 @沉沉默animals 同意使用的插畫（os/art/shenmo/）；handdrawn2＝餘溫自己畫的（os/art/handdrawn/）
  var HD_BASE = (function () { try { var s = document.currentScript && document.currentScript.src; return new URL('art/', s || location.href).href; } catch (e) { return 'art/'; } })();
  var HD_PACKS = {
    handdrawn: { dir: 'shenmo/', art: { sms: 'message.webp', phone: 'phone.webp', chat: 'chat.webp', clock: 'clock.webp' } },
    handdrawn2: { dir: 'handdrawn/', art: { sms: 'icon-messages.svg', phone: 'icon-phone.svg', chat: 'icon-chat.svg', clock: 'icon-clock.svg' } },
    // 膽大黨套裝：官方圖裁成頭像式圓角圖示（assets/dandadan/；署名「图标來源官方、@破嗝嗝」，見 THIRD_PARTY_NOTICES.md）；沒有對應圖的 App 用 DRAW.dandadan
    dandadan: { dir: '../../assets/dandadan/', art: { chat: 'icon-chat.webp', moments: 'icon-moments.webp', phone: 'icon-phone.webp', mail: 'icon-mail.webp', sms: 'icon-sms.webp', music: 'icon-music.webp', photos: 'icon-photos.webp', camera: 'icon-camera.webp', notes: 'icon-notes.webp', clock: 'icon-clock.webp' } }
  };
  // ---------- 膽大黨／怪奇霓虹：原創的漫畫圖示 ----------
  // 主題色：墨黑、電藍、螢光黃、萊姆、洋紅、紫、青、朱紅（每個 App 依名字固定挑一色）
  var DDD = { ink: '#0B0B14', pal: [['#2030FF', '#FFFFFF'], ['#FFE45C', '#0B0B14'], ['#C6FF3D', '#0B0B14'], ['#FF2E9A', '#FFFFFF'], ['#8A3CFF', '#FFFFFF'], ['#2CE6FF', '#0B0B14'], ['#FF4A2E', '#FFFFFF'], ['#FF9CC6', '#0B0B14']] };
  // 圓角方底板（稍微歪一點，像手剪的分格）
  var DDD_PLATE = 'M34 12H96Q118 12 117 34L115 92Q114 114 92 115L32 117Q11 117 11 95L12 33Q12 12 34 12Z';
  // 和插畫圖示同一個手繪底板（抖動的圓角方）
  var HD_PLATE = 'M90 11C93 12 95 12 97 13C99 13 101 14 103 16C105 17 107 18 108 20C110 21 111 23 112 25C114 27 115 29 115 31C116 33 116 35 116 38C116 41 116 47 116 51C116 55 116 60 116 64C116 68 116 73 116 77C116 81 116 87 116 90C116 93 115 95 115 97C114 99 113 101 112 103C111 105 110 107 108 108C107 110 105 111 103 112C101 113 99 114 97 114C94 115 93 115 90 115C87 115 81 115 77 115C73 115 68 115 64 115C60 115 55 115 51 115C47 115 41 116 38 116C35 116 33 116 31 116C29 115 27 114 25 113C22 112 20 111 19 109C17 108 16 106 14 104C13 102 12 99 12 97C11 95 11 93 11 90C11 87 11 81 11 77C12 73 12 68 12 64C12 60 12 55 12 51C12 47 12 41 12 38C12 35 13 34 13 31C14 29 15 27 16 25C17 24 19 22 20 20C22 19 24 17 25 16C27 15 29 14 31 13C34 13 35 12 38 12C41 12 47 12 51 12C55 11 60 11 64 11C68 11 73 11 77 11C81 11 87 11 90 11Z';

  // ---------- 各風格的繪製 ----------
  /** 每個函式回傳 { defs, body }；P = 參數；H = [色相, 飽和, 亮度] */
  var DRAW = {
    // 開場主題：圓角方形的玻璃底座＋細線圖示，不帶主題色、不發光（主題的顏色留給桌布本身）
    // 跟著系統配色：霧＝磨砂白玻璃、白色細邊、灰藍墨線；夜＝深色玻璃、霧白細線
    dream: function (app, P, H, shape) {
      var sd = shape || shapeD('squircle', 12), tone = P.tone || palette(), night = tone.night, ti = tone.ink;
      var defs = '<filter id="ds" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="' + (night ? 4 : 5) + '" stdDeviation="' + (night ? 5 : 7) + '" flood-color="' + (night ? '#000' : ti ? ti[1] : '#3C546E') + '" flood-opacity="' + (night ? 0.2 + 0.25 * P.shadow : 0.08 + 0.14 * P.shadow).toFixed(3) + '"/></filter>';
      // Gloss belongs to the generated default pack. Keep custom artwork untouched.
      if (ti && ti[2]) {
        var hue = ti[2] + ({ moments: -22, phone: -48, mail: 16, clock: 20, chat: 6 }[NAME2ID[app.n]] || 0);
        defs += '<radialGradient id="tide" cx=".5" cy="1" r=".98">' +
          '<stop stop-color="#fff"/><stop offset=".18" stop-color="' + hsl(hue - 14, 98, 70) + '"/>' +
          '<stop offset=".65" stop-color="' + hsl(hue, 95, 42) + '"/><stop offset="1" stop-color="' + hsl(hue, 90, 63) + '"/></radialGradient>' +
          '<linearGradient id="glint" x2="0" y2="1"><stop stop-color="white"/><stop offset="1" stop-color="white" stop-opacity=".12"/></linearGradient>' +
          '<clipPath id="lens"><path d="' + sd + '"/></clipPath>';
        return { defs: defs, body:
          '<path d="' + sd + '" filter="url(#ds)" fill="url(#tide)" stroke="white" stroke-width="2"/>' +
          '<g clip-path="url(#lens)"><ellipse cx="64" cy="32" rx="62" ry="33" fill="url(#glint)"/></g>' +
          glyph(app, P.scale * .92, 'fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"') };
      }
      var body = '<path d="' + sd + '" fill="' + (night ? (tone.gray ? 'rgba(42,43,46,.7)' : tone.deep ? 'rgba(22,29,41,.66)' : 'rgba(46,55,70,.7)') : 'rgba(255,255,255,.8)') + '" filter="url(#ds)"/>' +
        '<path d="' + sd + '" fill="none" stroke="' + (night ? (tone.gray ? 'rgba(232,233,237,.14)' : 'rgba(200,216,236,.14)') : 'rgba(255,255,255,.95)') + '" stroke-width="' + (night ? 1.4 : 2) + '"/>' +
        glyph(app, P.scale * 0.84, 'fill="none" stroke="' + (night ? (tone.gray ? '#E3E3E5' : tone.deep ? '#E6EBF2' : '#DDE3EB') : ti ? ti[0] : '#4F6680') + '" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"');
      return { defs: defs, body: body };
    },
    clay: function (app, P, H, shape) {
      var h = H[0], base = hsl(h, 62, 80), dark = hsl(h, 45, 58), light = hsl(h, 80, 93), ink = hsl(h, 50, 98);
      var dp = P.depth;
      var defs = '<radialGradient id="b" cx=".32" cy=".26" r=".95"><stop offset="0" stop-color="' + light + '"/><stop offset=".55" stop-color="' + base + '"/><stop offset="1" stop-color="' + dark + '"/></radialGradient>' +
        '<filter id="in" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur in="SourceAlpha" stdDeviation="' + (4 + 6 * dp) + '"/><feOffset dy="' + (-3 - 5 * dp) + '" dx="-2"/><feComposite in2="SourceAlpha" operator="arithmetic" k2="-1" k3="1" result="s"/><feFlood flood-color="' + hsl(h, 50, 40) + '" flood-opacity="' + (0.25 + 0.35 * dp) + '"/><feComposite in2="s" operator="in"/><feComposite in2="SourceGraphic" operator="over"/></filter>' +
        '<filter id="gl" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur in="SourceAlpha" stdDeviation="1.6"/><feOffset dy="2.4"/><feFlood flood-color="' + hsl(h, 55, 38) + '" flood-opacity=".45"/><feComposite operator="in" in2="SourceAlpha"/><feComposite in="SourceGraphic"/></filter>' +
        '<filter id="cs" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter>';
      var sd = shape || shapeD('squircle', 12);
      var body = '<ellipse cx="64" cy="118" rx="44" ry="6" fill="' + hsl(h, 40, 20) + '" opacity="' + (0.25 * P.shadow + 0.05) + '" filter="url(#cs)"/>' +
        '<path d="' + sd + '" fill="url(#b)" filter="url(#in)"/>' +
        '<path d="' + sd + '" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.5"/>' +
        '<ellipse cx="44" cy="34" rx="' + (16 + 6 * P.gloss) + '" ry="' + (9 + 3 * P.gloss) + '" fill="#fff" opacity="' + (0.25 + 0.5 * P.gloss) + '" transform="rotate(-24 44 34)"/>' +
        '<g filter="url(#gl)">' + glyph(app, P.scale, 'fill="none" stroke="' + ink + '" stroke-width="' + (2.6 + dp) + '" stroke-linecap="round" stroke-linejoin="round"') + '</g>';
      return { defs: defs, body: body };
    },
    jelly: function (app, P, H, shape) {
      var h = H[0], c1 = hsl(h, 92, 72, 0.88), c2 = hsl(h + 18, 88, 58, 0.92);
      var sd = shape || shapeD('squircle', 12);
      var defs = '<linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient>' +
        '<radialGradient id="core" cx=".5" cy=".62" r=".55"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
        '<filter id="soft"><feGaussianBlur stdDeviation="1.2"/></filter><filter id="glow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3"/></filter>' +
        '<clipPath id="cp"><path d="' + sd + '"/></clipPath>';
      var body = '<ellipse cx="64" cy="118" rx="40" ry="5" fill="' + hsl(h, 80, 50) + '" opacity="' + (0.35 * P.shadow) + '" filter="url(#glow)"/>' +
        '<path d="' + sd + '" fill="url(#b)"/>' +
        '<g clip-path="url(#cp)"><ellipse cx="64" cy="88" rx="56" ry="34" fill="url(#core)"/><path d="M8 84C40 70 88 100 122 80V128H8Z" fill="' + hsl(h + 20, 90, 45) + '" opacity=".22"/>' +
        '<circle cx="96" cy="92" r="4" fill="#fff" opacity=".55"/><circle cx="104" cy="80" r="2.4" fill="#fff" opacity=".5"/><circle cx="30" cy="96" r="3" fill="#fff" opacity=".4"/></g>' +
        '<path d="' + sd + '" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2.2"/>' +
        '<path d="M28 30C36 20 56 16 74 18" stroke="#fff" stroke-width="' + (5 + 4 * P.gloss) + '" stroke-linecap="round" fill="none" opacity="' + (0.4 + 0.5 * P.gloss) + '" filter="url(#soft)"/>' +
        '<g opacity=".95">' + glyph(app, P.scale, 'fill="none" stroke="' + hsl(h, 90, 98) + '" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" filter="url(#soft)"') + glyph(app, P.scale, 'fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"') + '</g>';
      return { defs: defs, body: body };
    },
    pearl: function (app, P, H, shape) {
      var h = H[0], sd = shape || shapeD('squircle', 12), ink = hsl(h, 42, 42);
      var defs = '<radialGradient id="b" cx=".3" cy=".25" r="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".6" stop-color="#F8F1EC"/><stop offset="1" stop-color="#E4D8D4"/></radialGradient>' +
        '<linearGradient id="iri" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFD6E8" stop-opacity=".7"/><stop offset=".35" stop-color="#D6F0FF" stop-opacity=".55"/><stop offset=".7" stop-color="#FFF2C9" stop-opacity=".6"/><stop offset="1" stop-color="#E5D6FF" stop-opacity=".7"/></linearGradient>' +
        '<filter id="ds" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="' + (2 + 4 * P.depth) + '" stdDeviation="' + (3 + 3 * P.shadow) + '" flood-color="#8D7A8A" flood-opacity=".35"/></filter>' + COMMON_DEFS;
      var body = '<path d="' + sd + '" fill="url(#b)" filter="url(#ds)"/><path d="' + sd + '" fill="url(#iri)" opacity="' + (0.4 + 0.5 * P.gloss) + '"/>' +
        '<path d="' + sd + '" fill="none" stroke="url(#goldG)" stroke-width="2.6"/>' +
        '<ellipse cx="46" cy="32" rx="22" ry="8" fill="#fff" opacity="' + (0.4 + 0.5 * P.gloss) + '" transform="rotate(-20 46 32)"/>' +
        glyph(app, P.scale, 'fill="none" stroke="#C9A04A" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"') +
        glyph(app, P.scale, 'fill="none" stroke="' + ink + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"');
      return { defs: defs, body: body };
    },
    plush: function (app, P, H, shape) {
      var h = H[0], sd = shape || shapeD('squircle', 14), base = hsl(h, 55, 82), dark = hsl(h, 40, 64);
      var defs = '<filter id="fur" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="' + (5 + 4 * P.depth) + '" xChannelSelector="R" yChannelSelector="G"/></filter>' +
        '<filter id="tex"><feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .22 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>' +
        '<radialGradient id="b" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="' + hsl(h, 70, 92) + '"/><stop offset=".6" stop-color="' + base + '"/><stop offset="1" stop-color="' + dark + '"/></radialGradient>' +
        '<filter id="cs"><feGaussianBlur stdDeviation="5"/></filter>';
      var body = '<ellipse cx="64" cy="117" rx="42" ry="6" fill="' + hsl(h, 30, 25) + '" opacity="' + (0.3 * P.shadow) + '" filter="url(#cs)"/>' +
        '<g filter="url(#fur)"><path d="' + sd + '" fill="url(#b)"/></g><path d="' + sd + '" fill="#fff" filter="url(#tex)" opacity=".8"/>' +
        '<path d="' + shapeD(P.shapeId === 'none' ? 'squircle' : P.shapeId, 22) + '" fill="none" stroke="' + hsl(h, 45, 55) + '" stroke-width="1.6" stroke-dasharray="4 3.2" opacity=".8"/>' +
        glyph(app, P.scale * 0.92, 'fill="none" stroke="' + hsl(h, 45, 36) + '" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round" opacity=".55"') +
        glyph(app, P.scale * 0.92, 'fill="none" stroke="' + hsl(h, 60, 98) + '" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"') +
        glyph(app, P.scale * 0.92, 'fill="none" stroke="' + hsl(h, 45, 50) + '" stroke-width=".6" stroke-dasharray="1.4 1.2" stroke-linecap="round" stroke-linejoin="round" opacity=".8"') +
        '<circle cx="40" cy="78" r="5" fill="' + hsl(h + 340, 80, 80) + '" opacity=".55"/><circle cx="88" cy="78" r="5" fill="' + hsl(h + 340, 80, 80) + '" opacity=".55"/>';
      return { defs: defs, body: body };
    },
    chrome: function (app, P, H, shape) {
      var sd = shape;
      var defs = '<linearGradient id="cr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".38" stop-color="#C7CCD9"/><stop offset=".5" stop-color="#5E6577"/><stop offset=".56" stop-color="#E9EEF8"/><stop offset=".8" stop-color="#9BA6BC"/><stop offset="1" stop-color="#F3F6FF"/></linearGradient>' +
        '<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2A2F45"/><stop offset=".5" stop-color="#121521"/><stop offset="1" stop-color="#383F5C"/></linearGradient>' +
        '<linearGradient id="rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#7C86A0"/><stop offset="1" stop-color="#E8EDF8"/></linearGradient>' +
        '<filter id="ds" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#000" flood-opacity=".55"/></filter>';
      var body = (sd ? '<path d="' + sd + '" fill="url(#bg)"/><path d="' + sd + '" fill="none" stroke="url(#rim)" stroke-width="3"/>' : '') +
        '<g filter="url(#ds)">' + glyph(app, P.scale, 'fill="none" stroke="#0B0D16" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round"') +
        glyph(app, P.scale, 'fill="none" stroke="url(#cr)" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"') + '</g>' +
        glyph(app, P.scale, 'fill="none" stroke="#fff" stroke-width=".9" stroke-linecap="round" stroke-linejoin="round" opacity="' + (0.4 + 0.5 * P.gloss) + '" transform="translate(-.3 -.35)"') +
        '<g fill="#fff"><path d="M100 18l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/><path d="M26 102l1.4 4 4 1.4-4 1.4-1.4 4-1.4-4-4-1.4 4-1.4z" opacity=".8"/></g>';
      return { defs: defs, body: body };
    },
    holo: function (app, P, H, shape) {
      var sd = shape || shapeD('squircle', 12);
      var defs = '<linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFC6EA"/><stop offset=".25" stop-color="#C8F4FF"/><stop offset=".5" stop-color="#FFF6C2"/><stop offset=".75" stop-color="#D9C8FF"/><stop offset="1" stop-color="#B5FFE6"/></linearGradient>' +
        '<pattern id="st" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="10" height="10" fill="none"/><rect width="4" height="10" fill="#fff" opacity=".28"/></pattern>' +
        '<filter id="ds"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#7A6A9A" flood-opacity="' + (0.25 + 0.3 * P.shadow) + '"/></filter><clipPath id="cp"><path d="' + sd + '"/></clipPath>';
      var body = '<path d="' + sd + '" fill="url(#b)" filter="url(#ds)"/><g clip-path="url(#cp)"><rect width="128" height="128" fill="url(#st)" opacity="' + (0.5 + 0.5 * P.gloss) + '"/><path d="M-10 40L60-10H90L-10 70Z" fill="#fff" opacity=".35"/></g>' +
        '<path d="' + sd + '" fill="none" stroke="#fff" stroke-width="2.4" opacity=".9"/>' +
        glyph(app, P.scale, 'fill="none" stroke="#4A3A78" stroke-width="5.4" stroke-linecap="round" stroke-linejoin="round" opacity=".85"') +
        glyph(app, P.scale, 'fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"');
      return { defs: defs, body: body };
    },
    glass: function (app, P, H, shape) {
      var h = H[0], sd = shape || shapeD('squircle', 12);
      var defs = '<linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".5" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#fff" stop-opacity=".24"/></linearGradient>' +
        '<radialGradient id="gw" cx=".5" cy=".78" r=".7"><stop offset="0" stop-color="' + hsl(h, 90, 70) + '" stop-opacity=".55"/><stop offset="1" stop-color="' + hsl(h, 90, 70) + '" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="gl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + hsl(h, 95, 85) + '"/><stop offset="1" stop-color="' + hsl(h + 30, 85, 70) + '"/></linearGradient>' +
        '<filter id="ds"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#000" flood-opacity="' + (0.25 + 0.3 * P.shadow) + '"/></filter>';
      var body = '<path d="' + sd + '" fill="' + hsl(h, 40, 28, 0.55) + '" filter="url(#ds)"/><path d="' + sd + '" fill="url(#gw)"/><path d="' + sd + '" fill="url(#b)"/>' +
        '<path d="' + sd + '" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.8"/>' +
        '<path d="M30 22C48 16 80 16 98 22" stroke="#fff" stroke-opacity="' + (0.3 + 0.5 * P.gloss) + '" stroke-width="3" stroke-linecap="round" fill="none"/>' +
        glyph(app, P.scale, 'fill="none" stroke="url(#gl)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"');
      return { defs: defs, body: body };
    },
    line: function (app, P, H, shape) {
      var h = H[0], ink = hsl(h, 45, 62);
      var body = (shape ? '<path d="' + shape + '" fill="' + hsl(h, 40, 97) + '" stroke="' + hsl(h, 35, 80) + '" stroke-width="1.2"/>' : '') +
        glyph(app, P.scale, 'fill="none" stroke="' + ink + '" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"') +
        '<circle cx="' + (shape ? 96 : 100) + '" cy="' + (shape ? 34 : 28) + '" r="3.2" fill="' + hsl(h + 330, 70, 70) + '"/>';
      return { defs: '', body: body };
    },
    neon: function (app, P, H, shape) {
      var h = H[0], c = hsl(h, 100, 62), sd = shape;
      var defs = '<filter id="g1" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="' + (3 + 3 * P.gloss) + '"/></filter><filter id="g2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.4"/></filter>' +
        '<pattern id="grid" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M12 0H0V12" fill="none" stroke="' + c + '" stroke-opacity=".12" stroke-width="1"/></pattern><clipPath id="cp"><path d="' + (sd || shapeD('squircle', 12)) + '"/></clipPath>';
      var body = (sd ? '<path d="' + sd + '" fill="#0A0B1A"/><g clip-path="url(#cp)"><rect width="128" height="128" fill="url(#grid)"/></g><path d="' + sd + '" fill="none" stroke="' + c + '" stroke-opacity=".5" stroke-width="1.6"/>' : '') +
        '<g filter="url(#g1)" opacity=".9">' + glyph(app, P.scale, 'fill="none" stroke="' + c + '" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"') + '</g>' +
        '<g filter="url(#g2)">' + glyph(app, P.scale, 'fill="none" stroke="' + c + '" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"') + '</g>' +
        glyph(app, P.scale, 'fill="none" stroke="#fff" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"');
      return { defs: defs, body: body };
    },
    duo: function (app, P, H, shape) {
      var h = H[0];
      var body = (shape ? '<path d="' + shape + '" fill="' + hsl(h, 70, 95) + '"/>' : '') +
        glyphCenter(app, P.scale, 'fill="' + hsl(h, 85, 78) + '" stroke="' + hsl(h, 85, 78) + '" stroke-width="2.4" stroke-linejoin="round" opacity=".85"', 4, 4) +
        glyph(app, P.scale, 'fill="none" stroke="' + hsl(h, 55, 32) + '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"');
      return { defs: '', body: body };
    },
    handdrawn: function (app, P) {
      var defs = '<pattern id="hdg" width="9" height="9" x="3" y="3" patternUnits="userSpaceOnUse"><rect width="9" height="9" fill="#ECECE9"/><circle cx="4.5" cy="4.5" r="1.15" fill="#CFCFCB"/></pattern>';
      var body = '<path d="' + HD_PLATE + '" fill="url(#hdg)"/>' +
        glyph(app, P.scale * 0.92, 'fill="none" stroke="#2B2B2B" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"') +
        '<path d="' + HD_PLATE + '" fill="none" stroke="#2B2B2B" stroke-width="3" stroke-linejoin="round"/>';
      return { defs: defs, body: body };
    },
    handdrawn2: function (app, P) { return DRAW.handdrawn(app, P); },
    // 膽大黨：平塗撞色底＋網點＋粗黑描邊＋右下硬陰影；主體是白／黑粗線，旁邊錯開一層青、一層洋紅（色差）
    dandadan: function (app, P) {
      var k = 0; for (var i = 0; i < app.n.length; i++) k = (k * 31 + app.n.charCodeAt(i)) % 997;
      var c = DDD.pal[k % DDD.pal.length], ink = DDD.ink;
      var defs = '<pattern id="ddot" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(20)"><circle cx="3.5" cy="3.5" r="1.5" fill="' + ink + '" opacity=".26"/></pattern>' +
        '<clipPath id="dcp"><path d="' + DDD_PLATE + '"/></clipPath>';
      var body = '<path d="' + DDD_PLATE + '" fill="' + ink + '" transform="translate(6 7)"/>' +
        '<path d="' + DDD_PLATE + '" fill="' + c[0] + '"/>' +
        '<g clip-path="url(#dcp)"><path d="M10 84L118 40V120H10Z" fill="url(#ddot)"/><path d="M8 30L52 8H8Z" fill="#fff" opacity=".35"/></g>' +
        '<g transform="translate(-2.2 -1.6)" opacity=".9">' + glyph(app, P.scale * 0.9, 'fill="none" stroke="#2CE6FF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"') + '</g>' +
        '<g transform="translate(2.2 1.6)" opacity=".9">' + glyph(app, P.scale * 0.9, 'fill="none" stroke="#FF2E9A" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"') + '</g>' +
        glyph(app, P.scale * 0.9, 'fill="none" stroke="' + ink + '" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"') +
        glyph(app, P.scale * 0.9, 'fill="none" stroke="' + (c[1] === ink ? '#FFFFFF' : c[1]) + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"') +
        '<path d="M100 22l2.6 6.4 6.4 2.6-6.4 2.6-2.6 6.4-2.6-6.4-6.4-2.6 6.4-2.6z" fill="#FFE45C" stroke="' + ink + '" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<path d="' + DDD_PLATE + '" fill="none" stroke="' + ink + '" stroke-width="5" stroke-linejoin="round"/>';
      return { defs: defs, body: body };
    },
    dandadan2: function (app, P) { return DRAW.dandadan(app, P); },
    mono: function (app, P, H, shape, dark) {
      var bg = dark ? '#0E0E10' : '#FAFAF7', ink = dark ? '#F4F4F2' : '#141416';
      var body = (shape ? '<path d="' + shape + '" fill="' + bg + '"/><path d="' + shape + '" fill="none" stroke="' + ink + '" stroke-opacity=".18" stroke-width="1.2"/>' : '') +
        glyph(app, P.scale, 'fill="none" stroke="' + (shape ? ink : '#fff') + '" stroke-width="1.6" stroke-linecap="square" stroke-linejoin="miter"');
      return { defs: '', body: body };
    },
    sticker: function (app, P, H) {
      var h = H[0], rot = ((app.d.length % 9) - 4) * 1.2;
      var defs = '<filter id="ds" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="1" dy="' + (2 + 3 * P.depth) + '" stdDeviation="' + (1.5 + 2 * P.shadow) + '" flood-color="#1B1530" flood-opacity=".35"/></filter>' +
        '<linearGradient id="fill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + hsl(h, 90, 76) + '"/><stop offset="1" stop-color="' + hsl(h + 30, 85, 62) + '"/></linearGradient>';
      var body = '<g transform="rotate(' + rot + ' 64 64)" filter="url(#ds)">' +
        glyph(app, P.scale * 1.08, 'fill="#fff" stroke="#fff" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"') +
        glyph(app, P.scale * 1.08, 'fill="url(#fill)" stroke="url(#fill)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"') +
        glyph(app, P.scale * 1.08, 'fill="none" stroke="' + hsl(h, 60, 30) + '" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"') +
        '<path d="M44 40l4-6" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/></g>';
      return { defs: defs, body: body };
    },
    paper: function (app, P, H) {
      var h = H[0], ink = hsl(h + 340, 55, 40);
      var defs = '<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="3" seed="5"/><feColorMatrix values="0 0 0 0 .45  0 0 0 0 .32  0 0 0 0 .2  0 0 0 .18 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>' +
        '<filter id="rough"><feTurbulence type="fractalNoise" baseFrequency=".08" numOctaves="2" seed="11"/><feDisplacementMap in="SourceGraphic" scale="3"/></filter>' +
        '<filter id="ink"><feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="1" seed="2" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.6"/></filter>' +
        '<filter id="ds"><feDropShadow dx="1.2" dy="2.4" stdDeviation="1.6" flood-color="#4A3424" flood-opacity="' + (0.2 + 0.3 * P.shadow) + '"/></filter>' +
        '<pattern id="tape" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="' + hsl(h + 330, 60, 84) + '"/><circle cx="4" cy="4" r="1.4" fill="#fff" opacity=".8"/></pattern>';
      var torn = 'M14 18L22 15 30 18 40 14 50 17 60 14 70 18 80 15 92 18 104 14 114 17 113 30 116 42 112 54 115 66 112 78 116 90 113 102 115 112 104 114 92 111 80 115 68 111 56 115 44 112 32 115 20 112 13 114 15 102 12 90 15 78 12 66 16 54 12 42 15 30Z';
      var body = '<g filter="url(#ds)"><path d="' + torn + '" fill="#F3E3C8" filter="url(#rough)"/></g><path d="' + torn + '" fill="#fff" filter="url(#grain)"/>' +
        '<g opacity=".88"><circle cx="64" cy="66" r="34" fill="none" stroke="' + ink + '" stroke-width="2" stroke-dasharray="2 3" filter="url(#ink)"/></g>' +
        '<g filter="url(#ink)">' + glyph(app, P.scale * 0.9, 'fill="none" stroke="' + ink + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"') + '</g>' +
        '<rect x="70" y="6" width="44" height="14" rx="1" fill="url(#tape)" opacity=".85" transform="rotate(28 92 13)"/>';
      return { defs: defs, body: body };
    },
    stitch: function (app, P, H, shape) {
      var h = H[0], sd = shape || shapeD('squircle', 12), fab = hsl(h, 38, 76), thread = hsl(h, 60, 34);
      var defs = '<pattern id="weave" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="' + fab + '"/><path d="M0 0H4M0 2H4" stroke="#fff" stroke-opacity=".18" stroke-width=".8"/><path d="M0 0V4M2 0V4" stroke="#000" stroke-opacity=".06" stroke-width=".8"/></pattern>' +
        '<filter id="ds"><feDropShadow dx="0" dy="' + (2 + 3 * P.depth) + '" stdDeviation="2.4" flood-color="#2A1E1A" flood-opacity="' + (0.25 + 0.3 * P.shadow) + '"/></filter>' +
        '<pattern id="satin" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="3" fill="' + hsl(h + 330, 62, 52) + '"/><rect width="1" height="3" fill="#fff" opacity=".4"/></pattern>';
      var body = '<path d="' + sd + '" fill="url(#weave)" filter="url(#ds)"/>' +
        '<path d="' + shapeD(P.shapeId === 'none' ? 'squircle' : P.shapeId, 19) + '" fill="none" stroke="' + thread + '" stroke-width="2" stroke-dasharray="5 3.4" stroke-linecap="round"/>' +
        glyph(app, P.scale * 0.92, 'fill="none" stroke="' + hsl(h, 50, 30) + '" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".35"') +
        glyph(app, P.scale * 0.92, 'fill="none" stroke="url(#satin)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"') +
        glyph(app, P.scale * 0.92, 'fill="none" stroke="' + thread + '" stroke-width=".7" stroke-dasharray="1.2 1.2" stroke-linecap="round" stroke-linejoin="round" opacity=".7"');
      return { defs: defs, body: body };
    },
    // 蠟筆：先用淡色斜斜塗一層，再用深色把線描一次。顆粒只留在邊緣，線要一眼看得清楚
    crayon: function (app, P, H, shape) {
      var h = H[0], soft = hsl(h, 60, 71), ink = hsl(h, 46, 27), sd = shape || shapeD('blob', 12);
      var rough = function (id, freq, amp, cut, seed) { return '<filter id="' + id + '" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="' + freq + '" numOctaves="2" seed="' + seed + '" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="' + amp + '" result="d"/><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="9" result="t"/><feColorMatrix in="t" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -3 ' + cut + '" result="m"/><feComposite in="d" in2="m" operator="in"/></filter>'; };
      var defs = rough('cr', '.35', 2.6, 2.35, 4) + rough('ci', '.5', 1.6, 2.7, 7) +
        '<pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)"><path d="M0 3.5H7" stroke="' + hsl(h, 52, 80) + '" stroke-width="2.6"/></pattern>';
      var body = '<path d="' + sd + '" fill="#FFFDF6"/><path d="' + sd + '" fill="url(#hatch)" opacity=".5" filter="url(#cr)"/>' +
        '<path d="' + sd + '" fill="none" stroke="' + hsl(h, 36, 52) + '" stroke-width="2.2" stroke-linejoin="round" filter="url(#ci)"/>' +
        '<g filter="url(#cr)">' + glyphCenter(app, P.scale, 'fill="none" stroke="' + soft + '" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"', 2.6, 2.4) + '</g>' +
        '<g filter="url(#ci)">' + glyph(app, P.scale, 'fill="none" stroke="' + ink + '" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"') + '</g>';
      return { defs: defs, body: body };
    },
    jirai: function (app, P, H, shape) {
      var sd = shape || shapeD('squircle', 16), pink = '#FF9FC8', deep = '#E25E9A';
      var lace = '';
      for (var i = 0; i < 28; i++) { var a = i / 28 * Math.PI * 2; lace += '<circle cx="' + f(64 + 55 * Math.cos(a)) + '" cy="' + f(64 + 55 * Math.sin(a)) + '" r="5.4" fill="#fff" stroke="#E9DDE6" stroke-width=".8"/><circle cx="' + f(64 + 55 * Math.cos(a)) + '" cy="' + f(64 + 55 * Math.sin(a)) + '" r="1.6" fill="#E9DDE6"/>'; }
      var defs = '<radialGradient id="vel" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="#3A2A36"/><stop offset="1" stop-color="#0D0A0F"/></radialGradient><filter id="ds"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000" flood-opacity=".5"/></filter>';
      var body = '<g filter="url(#ds)">' + lace + '<path d="' + sd + '" fill="url(#vel)"/></g><path d="' + sd + '" fill="none" stroke="' + pink + '" stroke-width="1.4" stroke-dasharray="2 2.6"/>' +
        glyph(app, P.scale * 0.92, 'fill="none" stroke="#000" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"') +
        glyph(app, P.scale * 0.92, 'fill="none" stroke="' + pink + '" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"') +
        '<g transform="translate(64 16)"><path d="M0 0C-8-9-19-8-19 0S-8 9 0 0ZM0 0C8-9 19-8 19 0S8 9 0 0Z" fill="#141016" stroke="' + deep + '" stroke-width="1.4"/><circle r="3.6" fill="' + deep + '"/><path d="M-2 2L-6 12M2 2L6 12" stroke="#141016" stroke-width="2.4" stroke-linecap="round"/></g>' +
        '<path d="M104 92V108M98 98H110" stroke="#D9D3E0" stroke-width="2.6" stroke-linecap="round"/>';
      return { defs: defs, body: body };
    },
    pixel: function (app, P, H) {
      var h = H[0], g = pixelGrid(app), N = 16, cell = 6.5, ox = 64 - N * cell / 2, oy = 64 - N * cell / 2;
      var bg = hsl(h, 45, 22), fg = hsl(h, 90, 78), ol = '#120F1C', hi = hsl(h, 95, 92);
      var rects = '', outline = '';
      for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
        if (g[y][x]) { rects += '<rect x="' + f(ox + x * cell) + '" y="' + f(oy + y * cell) + '" width="' + cell + '" height="' + cell + '"/>'; }
        else {
          var near = (g[y - 1] && g[y - 1][x]) || (g[y + 1] && g[y + 1][x]) || g[y][x - 1] || g[y][x + 1];
          if (near) outline += '<rect x="' + f(ox + x * cell) + '" y="' + f(oy + y * cell) + '" width="' + cell + '" height="' + cell + '"/>';
        }
      }
      var n2 = 18, c2 = 6.5, bx = 64 - n2 * c2 / 2;
      var body = '<path d="' + pixelRect(bx, bx + 2, n2, c2) + '" fill="#08070C" opacity="' + (0.35 + 0.4 * P.shadow) + '"/>' +
        '<path d="' + pixelRect(bx, bx - 1, n2, c2) + '" fill="' + bg + '"/>' +
        '<path d="' + pixelRect(bx + c2, bx - 1 + c2, n2 - 2, c2) + '" fill="' + hsl(h, 45, 28) + '"/>' +
        '<g fill="' + ol + '">' + outline + '</g><g fill="' + fg + '">' + rects + '</g>' +
        '<rect x="' + f(bx + c2 * 2) + '" y="' + f(bx - 1 + c2 * 1.2) + '" width="' + (c2 * 3) + '" height="' + c2 + '" fill="' + hi + '" opacity=".6"/>';
      return { defs: '', body: body };
    }
  };

  // ---------- 設定 ----------
  function readCfg() {
    var o = null;
    try { o = JSON.parse(localStorage.getItem('warmth.icons') || 'null'); } catch (e) { o = null; }
    return clean(o);
  }
  function clean(o) {
    var c = JSON.parse(JSON.stringify(DEF));
    if (!o || typeof o !== 'object') return c;
    if (STYLES.some(function (s) { return s.id === o.style; })) c.style = o.style;
    if (SHAPES.some(function (s) { return s.id === o.shape; })) c.shape = o.shape;
    if (DECOS.some(function (s) { return s.id === o.deco; })) c.deco = o.deco;
    c.color = typeof o.color === 'string' && /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : '';
    c.scale = clamp(o.scale === undefined ? 1 : o.scale, 0.6, 1.35);
    c.gloss = clamp(o.gloss === undefined ? DEF.gloss : o.gloss, 0, 1);
    c.depth = clamp(o.depth === undefined ? DEF.depth : o.depth, 0, 1);
    c.shadow = clamp(o.shadow === undefined ? DEF.shadow : o.shadow, 0, 1);
    c.label = o.label !== false;
    c.apps = {};
    if (o.apps && typeof o.apps === 'object') Object.keys(o.apps).forEach(function (k) {
      var a = o.apps[k]; if (!(APPS[k] || /^sc_[a-z]{2,20}$/.test(k)) || !a || typeof a !== 'object') return;   // sc_：桌面捷徑（desk.js），沒載入清單的頁面存設定時不要把它們洗掉
      var x = {};
      if (a.mode === 'image') x.mode = 'image';
      if (STYLES.some(function (s) { return s.id === a.style; })) x.style = a.style;
      if (typeof a.color === 'string' && /^#[0-9a-f]{6}$/i.test(a.color)) x.color = a.color;
      if (FRAMES.some(function (s) { return s.id === a.frame; })) x.frame = a.frame;
      if (BORDERS.some(function (s) { return s.id === a.border; })) x.border = a.border;
      if (typeof a.v === 'number') x.v = a.v;
      if (Object.keys(x).length) c.apps[k] = x;
    });
    return c;
  }
  var bc = null; try { bc = new BroadcastChannel('warmth-icons'); } catch (e) { bc = null; }
  function writeCfg(c) {
    c = clean(c);
    try { localStorage.setItem('warmth.icons', JSON.stringify(c)); } catch (e) { return false; }
    try { bc && bc.postMessage({ t: 'cfg' }); } catch (e) {}
    return true;
  }

  // ---------- 圖片（IndexedDB） ----------
  var dbp = null;
  function db() {
    if (dbp) return dbp;
    var opening = new Promise(function (res, rej) {
      try {
        var r = indexedDB.open('warmth-os', 1);
        r.onupgradeneeded = function () { var d = r.result; if (!d.objectStoreNames.contains('icons')) d.createObjectStore('icons'); };
        r.onsuccess = function () {
          var handle = r.result;
          var release = function () { if (dbp === opening) { dbp = null; imgCache = null; } };
          handle.onclose = release;
          handle.onversionchange = function () { release(); handle.close(); };
          res(handle);
        };
        r.onerror = function () { rej(r.error); };
      } catch (e) { rej(e); }
    });
    dbp = opening;
    opening.catch(function () { if (dbp === opening) dbp = null; });
    return opening;
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction('icons', mode), st = t.objectStore('icons'), out = fn(st);
        t.oncomplete = function () { res(out && out.result !== undefined ? out.result : undefined); };
        t.onabort = t.onerror = function () { rej(t.error); };
      });
    });
  }
  var imgCache = null;
  var images = {
    // The launcher needs only the pictures used by the current tiles. Keep
    // the full library, including unused artwork, available to Icon Studio.
    selected: function (ids) {
      var out = Object.create(null);
      if (!ids.length) return Promise.resolve(out);
      return tx('readonly', function (st) {
        ids.forEach(function (id) {
          var item = st.get(id);
          item.onsuccess = function () {
            if (typeof item.result === 'string') out[id] = item.result;
          };
        });
        return { result: out };
      });
    },
    all: function () {
      if (imgCache) return Promise.resolve(imgCache);
      return db().then(function (d) {
        return new Promise(function (res) {
          var out = {}, t = d.transaction('icons', 'readonly'), cur = t.objectStore('icons').openCursor();
          cur.onsuccess = function () { var c = cur.result; if (c) { out[c.key] = c.value; c.continue(); } };
          t.oncomplete = function () { imgCache = out; res(out); };
          t.onabort = t.onerror = function () { res({}); };
        });
      }).catch(function () { return {}; });
    },
    set: function (id, url) { return tx('readwrite', function (st) { return st.put(url, id); }).then(function () { if (imgCache) imgCache[id] = url; try { bc && bc.postMessage({ t: 'img' }); } catch (e) {} }); },
    del: function (id) { return tx('readwrite', function (st) { return st.delete(id); }).then(function () { if (imgCache) delete imgCache[id]; try { bc && bc.postMessage({ t: 'img' }); } catch (e) {} }); },
    reset: function () { imgCache = null; }
  };

  // ---------- 組合 ----------
  function borderSvg(id, sd, h) {
    switch (id) {
      case 'white': return '<path d="' + sd + '" fill="none" stroke="#fff" stroke-width="6"/>';
      case 'glass': return '<path d="' + sd + '" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3"/><path d="M30 22C48 16 80 16 98 22" stroke="#fff" stroke-opacity=".6" stroke-width="3" stroke-linecap="round" fill="none"/>';
      case 'gold': return '<path d="' + sd + '" fill="none" stroke="url(#goldG)" stroke-width="4"/>';
      case 'lace': { var l = ''; for (var i = 0; i < 26; i++) { var a = i / 26 * Math.PI * 2; l += '<circle cx="' + f(64 + 54 * Math.cos(a)) + '" cy="' + f(64 + 54 * Math.sin(a)) + '" r="4.6" fill="#fff" stroke="' + hsl(h, 30, 85) + '" stroke-width=".8"/>'; } return '<path d="' + sd + '" fill="none" stroke="#fff" stroke-width="3"/>' + l; }
      default: return '';
    }
  }
  function imageSvg(id, url, per, cfg) {
    var app = APPS[id], H = baseHue(app, cfg, per), frame = per.frame || 'shape', border = per.border || 'none';
    var hd = /^handdrawn/.test(per.style || cfg.style || '');   // 手繪灰：自己的圖也裁成同一個手繪底板、描同樣的炭黑邊
    var dd = /^dandadan/.test(per.style || cfg.style || '');    // 膽大黨：自己的圖也裁成同一個漫畫底板，粗黑邊＋硬陰影
    var sd = hd ? HD_PLATE : dd ? DDD_PLATE : shapeD(cfg.shape === 'none' ? 'squircle' : cfg.shape, 10);
    var defs = COMMON_DEFS + '<clipPath id="cp"><path d="' + sd + '"/></clipPath><filter id="ds" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000" flood-opacity="' + (0.2 + 0.35 * cfg.shadow) + '"/></filter>' +
      '<filter id="stk" x="-20%" y="-20%" width="140%" height="140%"><feMorphology in="SourceAlpha" operator="dilate" radius="5" result="d"/><feFlood flood-color="#fff"/><feComposite in2="d" operator="in" result="w"/><feDropShadow in="w" dx="0" dy="2.5" stdDeviation="2.5" flood-color="#000" flood-opacity=".35" result="ws"/><feMerge><feMergeNode in="ws"/><feMergeNode in="SourceGraphic"/></feMerge></filter>';
    var body;
    if (frame === 'free') {
      body = '<g filter="url(#' + (border === 'white' ? 'stk' : 'ds') + ')"><image href="' + url + '" x="6" y="6" width="116" height="116" preserveAspectRatio="xMidYMid meet"/></g>';
    } else {
      body = (dd ? '<path d="' + sd + '" fill="' + DDD.ink + '" transform="translate(6 7)"/><path d="' + sd + '" fill="#fff"/>' : '<g filter="url(#ds)"><path d="' + sd + '" fill="#fff"/></g>') + '<image href="' + url + '" x="10" y="10" width="108" height="108" preserveAspectRatio="xMidYMid slice" clip-path="url(#cp)"/>' + borderSvg(border, sd, H[0]) + (hd ? '<path d="' + sd + '" fill="none" stroke="#2B2B2B" stroke-width="3" stroke-linejoin="round"/>' : '') + (dd ? '<path d="' + sd + '" fill="none" stroke="' + DDD.ink + '" stroke-width="5" stroke-linejoin="round"/>' : '');
    }
    return { defs: defs, body: body };
  }
  /** 一個 App 圖示的 SVG 字串；回傳 '' 代表用設計稿原本的畫法 */
  function svg(id, cfg, imgs, tone) {
    var app = APPS[id];
    if (!app) return '';
    cfg = cfg || readCfg();
    var per = (cfg.apps && cfg.apps[id]) || {};
    var part = null;
    if (per.mode === 'image' && imgs && imgs[id]) part = imageSvg(id, imgs[id], per, cfg);
    else {
      var st = per.style || cfg.style;
      if (st === 'design' || !DRAW[st]) return '';
      var H = baseHue(app, cfg, per), shapeId = cfg.shape;
      var autoShape = { sticker: 'none', paper: 'none', pixel: 'none' }[st];
      var sd = autoShape ? '' : shapeD(shapeId === 'none' ? (st === 'line' || st === 'chrome' || st === 'neon' || st === 'mono' ? 'none' : 'squircle') : shapeId, 12);
      var P = { tone: tone, scale: cfg.scale, gloss: cfg.gloss, depth: cfg.depth, shadow: cfg.shadow, shapeId: shapeId };
      part = DRAW[st](app, P, H, sd, st === 'mono' && (cfg.color ? rgb2hsl(hex2rgb(cfg.color))[2] < 50 : true));
      part.defs = (part.defs || '') + COMMON_DEFS;
    }
    var H2 = baseHue(app, cfg, per);
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><defs>' + part.defs + '</defs>' + part.body + deco(cfg.deco, H2[0]) + '</svg>';
  }
  function url(id, cfg, imgs, tone) {
    cfg = cfg || readCfg();
    var per = (cfg.apps && cfg.apps[id]) || {};
    var pk = HD_PACKS[per.style || cfg.style];
    if (pk && pk.art[id] && !(per.mode === 'image' && imgs && imgs[id])) return HD_BASE + pk.dir + pk.art[id];
    var s = svg(id, cfg, imgs, tone);
    return s ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s) : '';
  }

  // ---------- 導入圖片：裁切、去背 ----------
  function loadImage(src) {
    return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error('讀不到這張圖片')); }; im.src = src; });
  }
  function fileToDataURL(file) {
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; r.readAsDataURL(file); });
  }
  /** 去背：從四周（以及使用者點的位置）往內，把背景色連成一片的區域變透明。
      背景色取自四周像素的幾個主要顏色（漸層、陰影也跟得上），邊緣做半透明並把背景色從邊緣像素裡扣掉，最後清掉零碎小點。
      opt.seeds＝[[u,v]…]（0–1，使用者點的位置）；opt.fit＝把主體放大置中 */
  function removeBackground(canvas, tolerance, opt) {
    opt = opt || {};
    var w = canvas.width, h = canvas.height, N = w * h, g = canvas.getContext('2d'), im = g.getImageData(0, 0, w, h), d = im.data;
    var tol = clamp(tolerance, 4, 120) * 1.15;
    function cd(r1, g1, b1, r2, g2, b2) {   // 「紅均」加權色差，接近人眼
      var rm = (r1 + r2) / 2, dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
      return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db) / 3;
    }
    // 1) 背景色盤：四周像素 + 使用者點的位置，做小型 k-means
    var pts = [], seeds = [];
    function addPt(i) { if (d[i * 4 + 3] > 16) pts.push([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]); }
    for (var x = 0; x < w; x += 2) { addPt(x); addPt((h - 1) * w + x); }
    for (var y = 0; y < h; y += 2) { addPt(y * w); addPt(y * w + w - 1); }
    (opt.seeds || []).forEach(function (sd) {
      var sx = clamp(Math.round(sd[0] * (w - 1)), 0, w - 1), sy = clamp(Math.round(sd[1] * (h - 1)), 0, h - 1), si = sy * w + sx;
      seeds.push(si);
      for (var k = 0; k < 12; k++) addPt(si);   // 使用者指定的顏色權重大一點
    });
    var cents = [];
    if (pts.length) {
      cents.push(pts[0].slice());
      while (cents.length < 4) {   // 最遠點初始化
        var far = -1, fi = -1;
        for (var p = 0; p < pts.length; p++) { var m = 1e9; for (var c = 0; c < cents.length; c++) m = Math.min(m, cd(pts[p][0], pts[p][1], pts[p][2], cents[c][0], cents[c][1], cents[c][2])); if (m > far) { far = m; fi = p; } }
        if (far < tol * 0.5) break;
        cents.push(pts[fi].slice());
      }
      for (var it = 0; it < 6; it++) {
        var acc = cents.map(function () { return [0, 0, 0, 0]; });
        for (var q = 0; q < pts.length; q++) {
          var bi = 0, bd = 1e9;
          for (var c2 = 0; c2 < cents.length; c2++) { var dd = cd(pts[q][0], pts[q][1], pts[q][2], cents[c2][0], cents[c2][1], cents[c2][2]); if (dd < bd) { bd = dd; bi = c2; } }
          acc[bi][0] += pts[q][0]; acc[bi][1] += pts[q][1]; acc[bi][2] += pts[q][2]; acc[bi][3]++;
        }
        cents = acc.filter(function (a) { return a[3] > pts.length * 0.04; }).map(function (a) { return [a[0] / a[3], a[1] / a[3], a[2] / a[3]]; });
        if (!cents.length) break;
      }
    }
    var pal = new Float32Array(N), near = new Uint8Array(N);
    for (var i = 0; i < N; i++) {
      if (d[i * 4 + 3] < 16) { pal[i] = 0; continue; }
      var best = 1e9, bk = 0;
      for (var k2 = 0; k2 < cents.length; k2++) { var e = cd(d[i * 4], d[i * 4 + 1], d[i * 4 + 2], cents[k2][0], cents[k2][1], cents[k2][2]); if (e < best) { best = e; bk = k2; } }
      pal[i] = cents.length ? best : 1e9; near[i] = bk;
    }
    // 2) 從四周與點選位置往內長：顏色接近背景色，或和相鄰的背景很像（跟得上漸層）
    var st = new Uint8Array(N), qu = new Int32Array(N), qh = 0, qt = 0;
    function seed(j) { if (!st[j] && pal[j] <= tol * 1.3) { st[j] = 2; qu[qt++] = j; } }
    for (var x2 = 0; x2 < w; x2++) { seed(x2); seed((h - 1) * w + x2); }
    for (var y2 = 0; y2 < h; y2++) { seed(y2 * w); seed(y2 * w + w - 1); }
    seeds.forEach(function (j) { if (!st[j]) { st[j] = 2; qu[qt++] = j; } });
    while (qh < qt) {
      var j = qu[qh++], jx = j % w;
      st[j] = 1;
      var nb = [jx > 0 ? j - 1 : -1, jx < w - 1 ? j + 1 : -1, j >= w ? j - w : -1, j < N - w ? j + w : -1];
      for (var t = 0; t < 4; t++) {
        var n = nb[t];
        if (n < 0 || st[n]) continue;
        var ok = pal[n] <= tol || (pal[n] <= tol * 1.9 && cd(d[j * 4], d[j * 4 + 1], d[j * 4 + 2], d[n * 4], d[n * 4 + 1], d[n * 4 + 2]) <= tol * 0.32);
        if (ok) { st[n] = 2; qu[qt++] = n; }
      }
    }
    for (var z = 0; z < N; z++) if (st[z] === 1) d[z * 4 + 3] = 0;
    // 3) 邊緣：靠近背景的像素依色差變半透明，並把背景色從顏色裡扣掉（不會有一圈白邊或黑邊）
    for (var v = 0; v < N; v++) {
      if (st[v] === 1 || d[v * 4 + 3] === 0) continue;
      var vx = v % w, edge = (vx > 0 && st[v - 1] === 1) || (vx < w - 1 && st[v + 1] === 1) || (v >= w && st[v - w] === 1) || (v < N - w && st[v + w] === 1);
      if (!edge || !cents.length) continue;
      var a = clamp((pal[v] - tol * 0.45) / (tol * 1.2), 0.12, 1);
      if (a >= 1) continue;
      var cb = cents[near[v]];
      for (var ch = 0; ch < 3; ch++) d[v * 4 + ch] = clamp(Math.round((d[v * 4 + ch] - (1 - a) * cb[ch]) / a), 0, 255);
      d[v * 4 + 3] = Math.round(d[v * 4 + 3] * a);
    }
    // 4) 清掉零碎的小點（連在一起不到 0.15% 面積的不透明區塊）
    var lab = new Int32Array(N), sizes = [0], minArea = Math.max(10, N * 0.0015);
    for (var u = 0; u < N; u++) {
      if (lab[u] || d[u * 4 + 3] < 24) continue;
      var id = sizes.length, cnt = 0; qh = 0; qt = 0; qu[qt++] = u; lab[u] = id;
      while (qh < qt) {
        var o = qu[qh++], ox = o % w; cnt++;
        var nn = [ox > 0 ? o - 1 : -1, ox < w - 1 ? o + 1 : -1, o >= w ? o - w : -1, o < N - w ? o + w : -1];
        for (var r = 0; r < 4; r++) { var m2 = nn[r]; if (m2 >= 0 && !lab[m2] && d[m2 * 4 + 3] >= 24) { lab[m2] = id; qu[qt++] = m2; } }
      }
      sizes.push(cnt);
    }
    for (var y3 = 0; y3 < N; y3++) if (lab[y3] && sizes[lab[y3]] < minArea) d[y3 * 4 + 3] = 0;
    g.putImageData(im, 0, 0);
    // 5) 主體放大置中（留一點邊）
    if (opt.fit) {
      var x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (var f2 = 0; f2 < N; f2++) if (d[f2 * 4 + 3] > 24) { var fx = f2 % w, fy = (f2 - fx) / w; if (fx < x0) x0 = fx; if (fx > x1) x1 = fx; if (fy < y0) y0 = fy; if (fy > y1) y1 = fy; }
      if (x1 > x0 && y1 > y0) {
        var bw = x1 - x0 + 1, bh = y1 - y0 + 1, room = w * 0.86, sc = Math.min(room / bw, room / bh, 3);
        if (sc > 1.04 || Math.abs((x0 + x1) / 2 - w / 2) > w * 0.04 || Math.abs((y0 + y1) / 2 - h / 2) > h * 0.04) {
          var tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h; tmp.getContext('2d').putImageData(im, 0, 0);
          g.clearRect(0, 0, w, h); g.imageSmoothingQuality = 'high';
          g.drawImage(tmp, x0, y0, bw, bh, (w - bw * sc) / 2, (h - bh * sc) / 2, bw * sc, bh * sc);
        }
      }
    }
    return canvas;
  }
  /** 依縮放與位移裁成正方形（size×size），可選去背，回傳 PNG data 網址 */
  function crop(img, opt) {
    var size = opt.size || 320, zoom = clamp(opt.zoom || 1, 1, 4), ox = clamp(opt.x || 0, -1, 1), oy = clamp(opt.y || 0, -1, 1);
    var cv = document.createElement('canvas'); cv.width = size; cv.height = size;
    var g = cv.getContext('2d'), side = Math.min(img.naturalWidth, img.naturalHeight) / zoom;
    var sx = (img.naturalWidth - side) / 2 + ox * (img.naturalWidth - side) / 2, sy = (img.naturalHeight - side) / 2 + oy * (img.naturalHeight - side) / 2;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, sx, sy, side, side, 0, 0, size, size);
    if (opt.removeBg) removeBackground(cv, opt.tolerance || 38, { seeds: opt.seeds, fit: opt.fit !== false });
    return cv.toDataURL('image/png');
  }

  // ---------- 對外 ----------
  var listeners = [];
  function onChange(fn) { listeners.push(fn); }
  function emit() { listeners.forEach(function (fn) { try { fn(); } catch (e) { console.warn(e); } }); }
  if (bc) bc.onmessage = function (ev) { if (ev.data && ev.data.t === 'img') images.reset(); emit(); };
  function usesTone() {
    var cfg = readCfg();
    return cfg.style === 'dream' || Object.keys(cfg.apps).some(function (id) { return cfg.apps[id].style === 'dream'; });
  }
  window.addEventListener('storage', function (e) { if (e.key === 'warmth.icons' || ((e.key === 'warmth.intro.settings' || e.key === 'warmth.ui.tone') && usesTone())) emit(); });
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { var k = ''; try { k = localStorage.getItem('warmth.ui.tone') || ''; } catch (e) { k = ''; } if (k === 'auto' && usesTone()) emit(); }); } catch (e) { /* 舊瀏覽器 */ }

  window.WarmthIcons = {
    APPS: APPS, NAME2ID: NAME2ID, STYLES: STYLES, SHAPES: SHAPES, DECOS: DECOS, FRAMES: FRAMES, BORDERS: BORDERS, DEFAULTS: DEF,
    load: readCfg, save: function (c) { var ok = writeCfg(c); emit(); return ok; }, clean: clean,
    images: images, svg: svg, url: url, batch: batch, shape: shapeD, HANDDRAWN: { base: HD_BASE, packs: HD_PACKS },
    loadImage: loadImage, fileToDataURL: fileToDataURL, crop: crop, removeBackground: removeBackground,
    onChange: onChange
  };
})();
